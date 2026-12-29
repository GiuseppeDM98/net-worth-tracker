/**
 * The public DEMO account, written (2026-12-07): what `scripts/demoAccount.ts` builds, with the day's
 * quotes, in place of whatever the demo uid held.
 *
 *   npm run demo:seed:emulator            # the local emulators: creates the account if missing, writes
 *   npm run demo:seed                     # PRODUCTION, dry run: reads the demo uid's rows, prints the plan
 *   npm run demo:seed -- --write          # PRODUCTION, the write — only after the dry run was read
 *
 * A LOCAL COMMAND, never a route: it runs with the service account of `.env.local` and nothing online
 * can start it.
 *
 * WHICH ACCOUNT. In production the uid is `NEXT_PUBLIC_DEMO_USER_ID` and nothing else: the script stops
 * unless Firebase Auth has that uid AND its email is `NEXT_PUBLIC_DEMO_EMAIL` — two facts of the
 * environment that must agree before a row is touched. It never creates a production user. Every
 * query is `where('userId', '==', uid)` or a document keyed by the uid: no other account is read.
 * On the emulators the same uid is used when `.env.local` has one (so the app's demo strip and
 * «Prova la demo» work on `dev:emulator`), else `demo-account`.
 *
 * WHAT IT REPLACES. Every row of the account in `USER_COLLECTIONS` and every per-account document of
 * `scripts/mirrorCollections.ts` — except `users/{uid}` (kept as it is, created when missing: the crons
 * loop on it), `userPreferences/{uid}` (the theme a visitor's browser would not write anyway) and
 * `account-access/{uid}`. The caches (`performance-cache`, `dashboardOverviewSummaries`, `storicoSummaries`) are
 * deleted and recomputed by the app; the Hall of Fame is recomputed here, because its route refuses the demo.
 *
 * THE IDS ARE GLOBAL. The rows are written under ids of their own (`demo-vall`, `demo-exp-2026-11-affitto`),
 * not under the uid, so that a second run overwrites the first. Before anything is deleted or written —
 * in a dry run too — the seed reads the `userId` field, and that field only, of every document it would
 * write: one that exists under ANOTHER account stops it. Nothing else of any other account is read.
 *
 * THE CLAIM, AND THE HOUR. `demo: true` on the user's token is what `firestore.rules` and
 * `assertNotDemo` read (doc/guide/account-condiviso-demo.md). The password of the demo is public: a
 * visitor signed in BEFORE the claim holds a token without it for up to an hour, and the rules read the
 * token. So in production the first `--write` only CLOSES THE DOOR — it sets the claim, revokes the
 * refresh tokens, writes no row and says when to come back; a `--write` an hour later finds every live
 * token carrying the claim and replaces the data, re-reading the rows at that moment. The emulators have
 * no visitors: one run does both. A run that dies half way leaves an account already read-only.
 *
 * Nothing is printed of a credential, and the uid and the email only masked.
 */
import { DEMO_DOOR_MS, DEMO_INSTRUMENTS, buildDemoAccount, readDemoDoor, type DemoAccount, type DemoQuote } from './demoAccount';
import { PER_USER_DOCS, PER_USER_MONTH_DOCS, TOUR_ONLY_DOCS, USER_COLLECTIONS } from './mirrorCollections';

const flags = new Set(process.argv.slice(2));
const PRODUCTION = flags.has('--production');
const WRITE = flags.has('--write');
const EMULATOR = Boolean(process.env.FIRESTORE_EMULATOR_HOST);

/** Per-account documents the seed leaves as they are. */
const KEPT_DOCS = ['users', 'userPreferences', 'account-access'];
const WIPED_DOCS = [...PER_USER_DOCS, ...PER_USER_MONTH_DOCS, ...TOUR_ONLY_DOCS].filter((name) => !KEPT_DOCS.includes(name));

const EMULATOR_FALLBACK = { uid: 'demo-account', email: 'demo@example.com', password: 'test1234' };

const mask = (text: string) => (text.length <= 6 ? '•••' : `${text.slice(0, 3)}…${text.slice(-2)}`);
const maskEmail = (email: string) => {
  const [local, domain] = email.split('@');
  return `${local.slice(0, 2)}…@${domain ?? ''}`;
};
const euro = (value: number) => value.toLocaleString('it-IT', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 });

type Row = { id: string; data: Record<string, unknown> };

/** The day's quotes by instrument key: Yahoo for the listed funds and the stock, Borsa Italiana for the BTPs. */
async function readQuotes(): Promise<{ quotes: Record<string, DemoQuote>; missing: string[] }> {
  const { getMultipleQuotes } = await import('@/lib/services/yahooFinanceService');
  const { getBondPriceByIsin } = await import('@/lib/services/borsaItalianaBondScraperService');
  const quotes: Record<string, DemoQuote> = {};
  const missing: string[] = [];

  const listed = DEMO_INSTRUMENTS.filter((instrument) => !instrument.bond);
  const answers = await getMultipleQuotes(listed.map((instrument) => instrument.ticker));
  for (const instrument of listed) {
    const answer = answers.get(instrument.ticker);
    if (!answer || answer.price === null) { missing.push(instrument.ticker); continue; }
    // The demo's ledger is in euro: a quote in another currency is the wrong line of the fund, and the
    // daily price job would mark the instrument from its first run.
    if (answer.currency !== 'EUR') throw new Error(`${instrument.ticker} quotes in ${answer.currency}: the demo's instruments are the EUR lines.`);
    quotes[instrument.key] = { price: answer.price, ...(answer.name ? { name: answer.name } : {}), ...(answer.quotedAt ? { quotedAt: new Date(answer.quotedAt) } : {}) };
  }
  for (const instrument of DEMO_INSTRUMENTS.filter((item) => item.bond)) {
    const answer = await getBondPriceByIsin(instrument.isin);
    if (answer.price === null) { missing.push(instrument.isin); continue; }
    quotes[instrument.key] = { price: answer.price, quotedAt: answer.lastUpdate ?? new Date() };
  }
  return { quotes, missing };
}

function describeAccount(account: DemoAccount) {
  const assets = account.assets.map((row) => row.data as { name: string; ticker: string; type: string; assetClass: string; quantity: number; currentPrice: number });
  const value = (asset: (typeof assets)[number]) => asset.quantity * asset.currentPrice;
  const total = assets.reduce((sum, asset) => sum + value(asset), 0);
  const byClass = new Map<string, number>();
  for (const asset of assets) byClass.set(asset.assetClass, (byClass.get(asset.assetClass) ?? 0) + value(asset));
  console.info(`\nWHAT WOULD BE WRITTEN — ${euro(total)} in ${assets.length} rows of Patrimonio (money, before the exposure of the 90/60 fund):`);
  for (const [assetClass, amount] of byClass) console.info(`  ${assetClass.padEnd(16)} ${euro(amount).padStart(12)}  ${((amount / total) * 100).toFixed(1).padStart(5)}%`);
  console.info('');
  for (const asset of assets) console.info(`  ${asset.ticker.padEnd(14)} ${String(asset.quantity).padStart(8)} × ${String(asset.currentPrice).padStart(10)} = ${euro(value(asset)).padStart(11)}  ${asset.name}`);
  const months = account.snapshots.map((row) => row.id.split('-').slice(-2).join('-'));
  console.info(`\n  assets ${account.assets.length} · assetTransactions ${account.trades.length} · expenseCategories ${account.categories.length} · expenses ${account.expenses.length} · dividends ${account.dividends.length} (the BTPs' coupons, one to come each) · monthly-snapshots ${account.snapshots.length} (${months[0]} → ${months.at(-1)})`);
  console.info('  assetAllocationTargets (the plan, as exposure) · assetTransactionsMeta · hall-of-fame (recomputed) · the claim demo:true');
}

async function main() {
  const emulatorVariables = () => ['FIRESTORE_EMULATOR_HOST', 'FIREBASE_AUTH_EMULATOR_HOST'].filter((name) => process.env[name]);
  if (PRODUCTION && emulatorVariables().length > 0) throw new Error(`--production with ${emulatorVariables().join(' and ')} set: pick one.`);
  if (!PRODUCTION && !EMULATOR) throw new Error('usage: npm run demo:seed:emulator | npm run demo:seed [-- --write]');

  // `@next/env` is CJS: under a dynamic import its API may sit on `default` or on the namespace itself.
  const nextEnvModule = (await import('@next/env')) as { default?: { loadEnvConfig(dir: string): unknown }; loadEnvConfig?(dir: string): unknown };
  (nextEnvModule.default ?? nextEnvModule).loadEnvConfig!(process.cwd());
  // `.env.local` must not turn a production run into an emulator one, nor the reverse.
  // Either one: the Auth emulator alone would send the account's check and its claim to the emulator and the rows to production.
  if (PRODUCTION && emulatorVariables().length > 0) throw new Error(`.env.local sets ${emulatorVariables().join(' and ')}: refusing a production run.`);
  if (EMULATOR && !process.env.FIREBASE_AUTH_EMULATOR_HOST) throw new Error('FIRESTORE_EMULATOR_HOST without FIREBASE_AUTH_EMULATOR_HOST: use npm run demo:seed:emulator.');

  const envUid = process.env.NEXT_PUBLIC_DEMO_USER_ID?.trim();
  const envEmail = process.env.NEXT_PUBLIC_DEMO_EMAIL?.trim();
  if (PRODUCTION) {
    if (!envUid || !envEmail) throw new Error('NEXT_PUBLIC_DEMO_USER_ID and NEXT_PUBLIC_DEMO_EMAIL must both be in .env.local.');
    const hasCredentials = Boolean(process.env.FIREBASE_SERVICE_ACCOUNT_KEY?.trim()) || Boolean(process.env.FIREBASE_ADMIN_PROJECT_ID && process.env.FIREBASE_ADMIN_CLIENT_EMAIL && process.env.FIREBASE_ADMIN_PRIVATE_KEY);
    if (!hasCredentials) throw new Error('No service account in .env.local (FIREBASE_SERVICE_ACCOUNT_KEY or FIREBASE_ADMIN_*).');
  }
  const uid = envUid || EMULATOR_FALLBACK.uid;
  const email = envEmail || EMULATOR_FALLBACK.email;

  // After the environment: the module picks the emulators or the credentials when it is first read.
  const { adminAuth, adminDb: db } = await import('@/lib/firebase/admin');

  console.info(`TARGET — ${PRODUCTION ? 'PRODUCTION' : 'the local emulators'} · account ${mask(uid)} (${maskEmail(email)}) · ${WRITE ? 'WRITE' : 'dry run: nothing is written'}`);

  // ── The account ──
  let claims: Record<string, unknown> = {};
  let tokensValidAfterTime: string | undefined;
  try {
    const user = await adminAuth.getUser(uid);
    if (PRODUCTION && user.email?.toLowerCase() !== email.toLowerCase()) throw new Error('The Auth user of NEXT_PUBLIC_DEMO_USER_ID does not carry NEXT_PUBLIC_DEMO_EMAIL: refusing to touch it.');
    claims = user.customClaims ?? {};
    tokensValidAfterTime = user.tokensValidAfterTime;
  } catch (error) {
    if ((error as { code?: string }).code !== 'auth/user-not-found') throw error;
    if (PRODUCTION) throw new Error('No Auth user with NEXT_PUBLIC_DEMO_USER_ID: the seed never creates a production account.');
    if (WRITE) {
      await adminAuth.createUser({ uid, email, password: process.env.NEXT_PUBLIC_DEMO_PASSWORD || EMULATOR_FALLBACK.password, displayName: 'Demo' });
      console.info('created the emulator account');
    }
  }

  // ── What is there ──
  console.info('\nWHAT IS THERE NOW (and would be deleted):');
  const existing = new Map<string, FirebaseFirestore.QueryDocumentSnapshot[]>();
  for (const name of USER_COLLECTIONS) {
    const snap = await db.collection(name).where('userId', '==', uid).get();
    existing.set(name, snap.docs);
    console.info(`  ${name.padEnd(22)} ${String(snap.size).padStart(5)} rows`);
  }
  const presentDocs: string[] = [];
  for (const name of WIPED_DOCS) {
    const ref = db.collection(name).doc(uid);
    const [doc, children] = await Promise.all([ref.get(), ref.listCollections()]);
    if (doc.exists || children.length > 0) presentDocs.push(name);
  }
  console.info(`  per-account documents: ${presentDocs.length > 0 ? presentDocs.join(', ') : 'none'}`);
  const keptDocs: string[] = [];
  for (const name of KEPT_DOCS) if ((await db.collection(name).doc(uid).get()).exists) keptDocs.push(name);
  console.info(`  kept as they are: ${keptDocs.length > 0 ? keptDocs.join(', ') : 'none there'}${keptDocs.includes('users') ? '' : ' — users/{uid} would be created'}`);
  console.info(`  token claims: ${Object.keys(claims).length > 0 ? Object.keys(claims).join(', ') : 'none'} → demo: true`);
  // The door (scripts/demoAccount.ts → readDemoDoor): may a visitor's token still write past the rules?
  const door = readDemoDoor({ production: PRODUCTION, hasClaim: claims.demo === true, tokensValidAfterTime, now: new Date() });
  if (PRODUCTION) {
    console.info(
      door.state === 'closed'
        ? '  the door is closed: every live token carries the claim'
        : door.state === 'closing'
          ? `  the claim is set, but a token minted before it can live until ${door.until.toLocaleTimeString('it-IT')}: a write waits for then`
          : '  the claim is NOT set yet: the first --write sets it and writes nothing else; the data an hour later'
    );
  }

  // ── What would be written ──
  const { quotes, missing } = await readQuotes();
  if (missing.length > 0) {
    console.warn(`\nNO QUOTE TODAY for ${missing.join(', ')}: the reference price of 2026-12-07 would stand in.`);
    if (PRODUCTION && WRITE) throw new Error('A production write wants every quote of the day: run it again when the sources answer.');
  }
  const account = buildDemoAccount({ uid, email, now: new Date(), quotes });
  describeAccount(account);

  // ── The ids are global: a row of another account under one of them would be overwritten ──
  const rowsToWrite: Array<[string, Row[]]> = [
    ['expenseCategories', account.categories],
    ['assets', account.assets],
    ['assetTransactions', account.trades],
    ['expenses', account.expenses],
    ['dividends', account.dividends],
    ['monthly-snapshots', account.snapshots],
  ];
  const foreign: string[] = [];
  for (const [name, rows] of rowsToWrite) {
    for (let start = 0; start < rows.length; start += 300) {
      const refs = rows.slice(start, start + 300).map((row) => db.collection(name).doc(row.id));
      // The owner's field alone: nothing else of a row that is not the demo's is read.
      const docs = await db.getAll(...refs, { fieldMask: ['userId'] });
      for (const doc of docs) if (doc.exists && doc.get('userId') !== uid) foreign.push(`${name}/${mask(doc.id)}`);
    }
  }
  if (foreign.length > 0) {
    throw new Error(`${foreign.length} of the ids the seed writes exist under ANOTHER account (${foreign.slice(0, 3).join(', ')}): nothing was deleted or written.`);
  }
  console.info('\n  none of the ids to write belongs to another account');

  if (!WRITE) {
    console.info(`\nDry run: nothing was written. ${PRODUCTION ? 'npm run demo:seed -- --write' : 'Add --write'} to do it.`);
    return;
  }

  // ── The write: read-only on the server first, then the rows ──
  if (door.state === 'closing') {
    throw new Error(`The claim is set, but a visitor's token minted before it can still write until ${door.until.toLocaleTimeString('it-IT')}: run the write again after that. Nothing was written.`);
  }
  if (door.state === 'open') {
    // Revoke, THEN the claim: a run that dies between the two leaves no claim, and the next one starts here again.
    await adminAuth.revokeRefreshTokens(uid);
    await adminAuth.setCustomUserClaims(uid, { ...claims, registered: true, demo: true });
    const until = new Date(Date.now() + DEMO_DOOR_MS);
    console.info(`\nset the claim demo:true and revoked the refresh tokens. NO ROW WAS WRITTEN: a visitor already signed in can write until ${until.toLocaleTimeString('it-IT')}.`);
    console.info('Run npm run demo:seed -- --write again after that time (with firestore.rules deployed) to replace the data.');
    return;
  }
  await adminAuth.setCustomUserClaims(uid, { ...claims, registered: true, demo: true });
  console.info('\nset the claim demo:true');

  const { removeUndefinedDeep } = await import('@/lib/utils/firestoreData');
  for (const name of existing.keys()) {
    // Read again, now: the list printed above is minutes old by the time the quotes have answered.
    const { docs } = await db.collection(name).where('userId', '==', uid).get();
    let batch = db.batch();
    let pending = 0;
    for (const doc of docs) {
      // A thread's messages are a subcollection, and a delete does not cascade.
      if (name === 'assistantThreads') { await db.recursiveDelete(doc.ref); continue; }
      batch.delete(doc.ref);
      if (++pending % 400 === 0) { await batch.commit(); batch = db.batch(); }
    }
    await batch.commit();
  }
  // recursiveDelete: budgetHistory/{uid} and dailySnapshots/{uid} hold only their months.
  for (const name of WIPED_DOCS) await db.recursiveDelete(db.collection(name).doc(uid));
  console.info('removed what was there');

  const writeRows = async (name: string, rows: Row[]) => {
    let batch = db.batch();
    let pending = 0;
    for (const row of rows) {
      batch.set(db.collection(name).doc(row.id), removeUndefinedDeep(row.data) as Record<string, unknown>);
      if (++pending % 400 === 0) { await batch.commit(); batch = db.batch(); }
    }
    await batch.commit();
    console.info(`wrote ${name}: ${rows.length}`);
  };
  await writeRows('expenseCategories', account.categories);
  await writeRows('assets', account.assets);
  await writeRows('assetTransactions', account.trades);
  await writeRows('expenses', account.expenses);
  await writeRows('monthly-snapshots', account.snapshots);
  await writeRows('dividends', account.dividends);
  await db.collection('assetAllocationTargets').doc(uid).set(removeUndefinedDeep(account.settings) as Record<string, unknown>);
  await db.collection('assetTransactionsMeta').doc(uid).set(removeUndefinedDeep(account.ledgerMeta) as Record<string, unknown>);
  if (!keptDocs.includes('users')) await db.collection('users').doc(uid).set(account.user);
  console.info('wrote assetAllocationTargets, assetTransactionsMeta');

  const { updateHallOfFame } = await import('@/lib/services/hallOfFameService.server');
  await updateHallOfFame(uid);
  console.info('recomputed the Hall of Fame');
  console.info(`\nDone. ${PRODUCTION ? 'The claim reaches a signed-in browser at its next token refresh (within the hour).' : `Sign in on dev:emulator as ${maskEmail(email)}.`}`);
}

try {
  await main();
  process.exit(0);
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
}
