import 'server-only';

import type { UserRecord } from 'firebase-admin/auth';
import { adminAuth, adminDb } from '@/lib/firebase/admin';
import { isRegistrationAllowed } from '@/lib/server/registrationPolicy';
import { getDefaultTargets } from '@/lib/utils/defaultTargets';

/**
 * The registration of an Auth user, decided and written on the server (2026-12-25).
 *
 * Firebase Auth creates a user for whoever asks — the Google popup, or its public endpoint — so existing in
 * Auth proves nothing. Registered means carrying the custom claim `registered`: `requireFirebaseAuth`
 * (lib/server/apiAuth.ts) and `firestore.rules` refuse a token without it.
 */

/**
 * How long an Auth user counts as just created. Only one of these is deleted when refused: an older one may be a
 * real account nobody has marked yet.
 */
const NEW_FOR_MS = 24 * 60 * 60 * 1000;

const userRef = (uid: string) => adminDb.collection('users').doc(uid);

/**
 * Marks a user as registered, keeping the claims they have (`demo`). A token carries it from its next mint.
 */
async function markRegistered(user: Pick<UserRecord, 'uid' | 'customClaims'>): Promise<void> {
  await adminAuth.setCustomUserClaims(user.uid, { ...user.customClaims, registered: true });
}

function nullWhenGone(error: unknown): null {
  if ((error as { code?: string }).code === 'auth/user-not-found') return null;
  throw error;
}

/** Writes `users/{uid}` and the default allocation (60% equity, 40% bonds) together, keeping what is there. */
async function writeRecord(user: UserRecord, displayName: string): Promise<void> {
  const targetsRef = adminDb.collection('assetAllocationTargets').doc(user.uid);
  await adminDb.runTransaction(async (transaction) => {
    const [record, targets] = await transaction.getAll(userRef(user.uid), targetsRef);
    const now = new Date();
    if (!record.exists) transaction.set(record.ref, { email: user.email ?? null, displayName, createdAt: now });
    if (!targets.exists) transaction.set(targetsRef, { userId: user.uid, targets: getDefaultTargets(), updatedAt: now });
  });
}

/**
 * Registers a signed-in user, or refuses them. Can be repeated: the claim is written last, so a call that
 * died half-way is finished by the next one.
 *
 * The list decides for everybody without the claim, a document of theirs or not: until the new rules are deployed
 * anybody can write their own `users/{uid}`. Accounts from before the claim are marked by
 * scripts/registerExistingUsers.mts, one by one, by who knows them.
 *
 * @returns whether they are registered. A refused user just created, with no document, is deleted from Auth.
 */
export async function registerUser(uid: string, displayName: string): Promise<boolean> {
  // Another tab may have been refused first, and the user deleted.
  const user = await adminAuth.getUser(uid).catch(nullWhenGone);
  if (!user) return false;
  if (user.customClaims?.registered === true) return true;

  if (!isRegistrationAllowed((user.email ?? '').toLowerCase())) {
    const isNew = Date.now() - Date.parse(user.metadata.creationTime) < NEW_FOR_MS;
    if (isNew && !(await userRef(uid).get()).exists) await adminAuth.deleteUser(uid).catch(nullWhenGone);
    return false;
  }

  await writeRecord(user, displayName || user.displayName || '');
  await markRegistered(user);
  return true;
}
