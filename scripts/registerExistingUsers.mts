/**
 * Marks the accounts that existed before the claim `registered` (2026-12-25): without it `firestore.rules` and
 * the private routes refuse a token (lib/server/registration.ts). The order of the upgrade is SETUP.md → Step 5c.
 *
 *   npm run users:register                             # PRODUCTION: lists the accounts, writes nothing
 *   npm run users:register -- --write <uid> <uid> …    # PRODUCTION: marks the accounts named, and no other
 *   npm run users:register:emulator -- --write <uid>   # the local emulators
 *
 * IT DECIDES NOTHING. Before this change anybody could make an Auth user, write their own `users/{uid}`, claim an address
 * of the list with a password of theirs, or share an account of theirs with another user of theirs: no fact of the
 * list proves that an account is known. So it prints the facts and whoever runs it names the accounts. A uid
 * that is not there stops it before anything is written.
 *
 * It keeps the other claims, writes no document, deletes and signs out nobody. A LOCAL COMMAND, never a route. The
 * addresses are masked, `--full` prints them whole.
 */
const args = process.argv.slice(2);
const PRODUCTION = args.includes('--production');
const WRITE = args.includes('--write');
const FULL = args.includes('--full');
// PowerShell may split a comma-separated argument: both forms are read.
const NAMED = new Set(args.filter((arg) => !arg.startsWith('--')).flatMap((arg) => arg.split(',')).filter(Boolean));

const maskEmail = (email: string) => {
  const [local, domain] = email.split('@');
  return `${local.slice(0, 2)}…@${domain ?? ''}`;
};
const addressOf = (email: string | undefined) => (!email ? 'no address' : FULL ? email : maskEmail(email));
const day = (moment: string | null | undefined) => (moment ? new Date(moment).toLocaleDateString('it-IT') : 'never');

async function main() {
  const unknownFlag = args.find((arg) => arg.startsWith('--') && !['--production', '--write', '--full'].includes(arg));
  if (unknownFlag) throw new Error(`Unknown option ${unknownFlag}.`);
  if (WRITE !== NAMED.size > 0) throw new Error('Name the accounts to mark: npm run users:register -- --write <uid> <uid> …');
  const emulators = () => ['FIRESTORE_EMULATOR_HOST', 'FIREBASE_AUTH_EMULATOR_HOST'].filter((name) => process.env[name]).length;
  if (emulators() !== (PRODUCTION ? 0 : 2)) throw new Error('Run it through npm run users:register or npm run users:register:emulator.');
  if (PRODUCTION) {
    const nextEnv = (await import('@next/env')) as { default?: { loadEnvConfig(dir: string): unknown }; loadEnvConfig?(dir: string): unknown };
    (nextEnv.default ?? nextEnv).loadEnvConfig!(process.cwd());
    // One of them alone would read one database and write the claims to the other.
    if (emulators() > 0) throw new Error('.env.local names an emulator: refusing a production run.');
  }
  // After the environment: the module picks the emulators or the credentials when it is first read.
  const { default: app, adminAuth, adminDb } = await import('@/lib/firebase/admin');
  if (PRODUCTION && app.options.projectId === 'build-placeholder') throw new Error('No service account in .env.local.');
  console.info(`TARGET — ${PRODUCTION ? 'PRODUCTION' : 'the local emulators'} · ${WRITE ? 'WRITE' : 'nothing is written'}\n`);

  const users: Awaited<ReturnType<typeof adminAuth.listUsers>>['users'] = [];
  let pageToken: string | undefined;
  do {
    const page = await adminAuth.listUsers(1000, pageToken);
    users.push(...page.users);
    pageToken = page.pageToken;
  } while (pageToken);
  const emailOf = new Map(users.map((user) => [user.uid, user.email]));

  const missing = [...NAMED].filter((uid) => !emailOf.has(uid));
  if (missing.length > 0) throw new Error(`No user ${missing.join(', ')}: nothing was written.`);
  for (const user of users.filter(({ uid }) => NAMED.has(uid))) {
    await adminAuth.setCustomUserClaims(user.uid, { ...user.customClaims, registered: true });
  }

  const listed = new Set((process.env.REGISTRATION_WHITELIST ?? '').split(',').map((email) => email.trim().toLowerCase()).filter(Boolean));
  const records = new Set((await adminDb.collection('users').listDocuments()).map(({ id }) => id));
  const ownersOf = new Map<string, string[]>();
  for (const grant of (await adminDb.collection('account-access').get()).docs) {
    for (const uid of (grant.data().memberUids ?? []) as string[]) {
      ownersOf.set(uid, [...(ownersOf.get(uid) ?? []), addressOf(emailOf.get(grant.id))]);
    }
  }

  for (const user of users) {
    const isMarked = user.customClaims?.registered === true || NAMED.has(user.uid);
    const owners = ownersOf.get(user.uid);
    const facts = [
      records.has(user.uid) ? 'has a record' : 'no record',
      listed.has((user.email ?? '').toLowerCase()) ? 'on the list' : 'NOT on the list',
      user.emailVerified ? 'address verified' : 'address not verified',
      owners && `member of the account of ${owners.join(', ')}`,
      user.uid === process.env.NEXT_PUBLIC_DEMO_USER_ID && 'the demo',
    ].filter(Boolean);
    console.info(`${isMarked ? 'MARKED ' : 'NOT    '}${user.uid}  ${addressOf(user.email)}  created ${day(user.metadata.creationTime)}, last sign-in ${day(user.metadata.lastSignInTime)}  ${facts.join(', ')}`);
  }
  for (const uid of records) {
    if (!emailOf.has(uid)) console.info(`NO USER ${uid}  a record with no user in Authentication`);
  }

  if (WRITE) console.info(`\n${NAMED.size} marked. Next step of SETUP.md → Step 5c after ${new Date(Date.now() + 60 * 60 * 1000).toLocaleTimeString('it-IT')}.`);
}

main().then(() => process.exit(0), (error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
