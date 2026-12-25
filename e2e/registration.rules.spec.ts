/**
 * A Firebase user who is not registered can read and write nothing, on the emulators (2026-12-25).
 *
 * Auth creates a user for whoever calls its public endpoint, so the account here is made that way, around the app:
 * the rules refuse it its own documents, a private route refuses its token, and /api/auth/register opens both. Seen
 * red with `isAuthenticated()` of `firestore.rules` back to `request.auth != null`. The refusal of an address
 * off the list is in `__tests__/registrationRoute.test.ts`: the test servers have no list
 * (`dev:e2e`, scripts/e2eBuild.mjs).
 */
import { expect, test } from '@playwright/test';
import { AUTH_EMULATOR_HOST, FIRESTORE_DOCUMENTS } from './emulator';

const AUTH = `http://${AUTH_EMULATOR_HOST}/identitytoolkit.googleapis.com/v1`;
const ADMIN = { Authorization: 'Bearer owner' };
const EMAIL = 'registration-rules-e2e@example.com';

async function credentials(endpoint: 'signUp' | 'signInWithPassword') {
  const res = await fetch(`${AUTH}/accounts:${endpoint}?key=fake`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: EMAIL, password: 'test1234', returnSecureToken: true }),
  });
  const body = (await res.json()) as { localId: string; idToken: string };
  return { ok: res.ok, uid: body.localId, idToken: body.idToken };
}

const deleteAccount = (idToken: string) => fetch(`${AUTH}/accounts:delete?key=fake`, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ idToken }),
});

const preferencesOf = (session: { uid: string; idToken: string }) => ({
  read: () => fetch(`${FIRESTORE_DOCUMENTS}/userPreferences/${session.uid}`, { headers: { Authorization: `Bearer ${session.idToken}` } }),
  write: () => fetch(`${FIRESTORE_DOCUMENTS}/userPreferences/${session.uid}`, {
    method: 'PATCH',
    headers: { Authorization: `Bearer ${session.idToken}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ fields: { colorTheme: { stringValue: 'default' } } }),
  }),
});

test('an Auth user made around the app has nothing until the server registers them', async ({ request }) => {
  let session = await credentials('signUp');
  // A run that died left the account, perhaps registered.
  if (!session.ok) {
    await deleteAccount((await credentials('signInWithPassword')).idToken);
    session = await credentials('signUp');
  }
  const authorization = () => ({ Authorization: `Bearer ${session.idToken}` });

  try {
    expect((await preferencesOf(session).read()).status).toBe(403);
    expect((await preferencesOf(session).write()).status).toBe(403);
    expect((await request.get('/api/account/members', { headers: authorization() })).status()).toBe(403);

    expect((await request.post('/api/auth/register', { headers: authorization(), data: { displayName: 'Bradipo' } })).status()).toBe(200);
    // The token of before does not carry the claim.
    expect((await preferencesOf(session).write()).status).toBe(403);
    session = await credentials('signInWithPassword');

    expect((await preferencesOf(session).write()).status).toBe(200);
    expect((await request.get('/api/account/members', { headers: authorization() })).status()).toBe(200);
    const targets = await fetch(`${FIRESTORE_DOCUMENTS}/assetAllocationTargets/${session.uid}`, { headers: authorization() });
    expect(targets.status).toBe(200);
  } finally {
    for (const collection of ['userPreferences', 'users', 'assetAllocationTargets']) {
      await fetch(`${FIRESTORE_DOCUMENTS}/${collection}/${session.uid}`, { method: 'DELETE', headers: ADMIN });
    }
    await deleteAccount(session.idToken);
  }
});
