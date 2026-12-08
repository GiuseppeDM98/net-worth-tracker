/**
 * The demo account is read-only, on the emulators (2026-12-07).
 *
 * `__tests__/firestoreRulesDemo.test.ts` reads the SOURCE of `firestore.rules` and `__tests__/demoGuard.test.ts`
 * the source of the routes; what only the emulators can say lives here:
 *  - the RULE as Firestore evaluates it — a token carrying the custom claim `demo` reads its account and
 *    writes nothing (create, update, delete, its own preferences), while the SAME account without the claim
 *    writes. Seen red with `isDemo()` returning false.
 *  - the ROUTE — an Admin handler answers the claimed token 403 «Non disponibile in demo».
 *
 * One account of its own (`demo-rules-e2e@example.com`, created and deleted here): first plain, then with
 * the claim set as the seed script sets it on the real demo user. Nothing of the shared seed is touched;
 * no page is opened.
 */

import { expect, test } from '@playwright/test';
import { AUTH_EMULATOR_HOST, BASE_PROJECT_ID, FIRESTORE_DOCUMENTS } from './emulator';

const FIRESTORE = FIRESTORE_DOCUMENTS;
const AUTH = `http://${AUTH_EMULATOR_HOST}/identitytoolkit.googleapis.com/v1`;
const ADMIN = { Authorization: 'Bearer owner', 'Content-Type': 'application/json' };
const PASSWORD = 'test1234';
const EMAIL = 'demo-rules-e2e@example.com';
const CATEGORY = 'expenseCategories/demo-rules-e2e-category';

type Session = { uid: string; idToken: string };

async function credentials(endpoint: 'signUp' | 'signInWithPassword'): Promise<Session | null> {
  const res = await fetch(`${AUTH}/accounts:${endpoint}?key=fake`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: EMAIL, password: PASSWORD, returnSecureToken: true }),
  });
  if (!res.ok) return null;
  const body = (await res.json()) as { localId: string; idToken: string };
  return { uid: body.localId, idToken: body.idToken };
}

/** A fresh token: a claim reaches a token only when it is minted again. */
async function signIn(): Promise<Session> {
  const session = await credentials('signInWithPassword');
  expect(session, 'sign-in').not.toBeNull();
  return session as Session;
}

/** The claims of the account, as the Admin SDK's `setCustomUserClaims` writes them. */
async function setClaims(uid: string, claims: Record<string, unknown>): Promise<void> {
  const res = await fetch(`${AUTH}/projects/${BASE_PROJECT_ID}/accounts:update`, {
    method: 'POST',
    headers: ADMIN,
    body: JSON.stringify({ localId: uid, customAttributes: JSON.stringify(claims) }),
  });
  expect(res.ok, `set claims: ${res.status}`).toBe(true);
}

const asUser = (idToken: string) => ({ Authorization: `Bearer ${idToken}`, 'Content-Type': 'application/json' });

/** A category of the account, written as an end user: create when absent, update when present. */
function writeCategory(session: Session, name: string): Promise<Response> {
  return fetch(`${FIRESTORE}/${CATEGORY}`, {
    method: 'PATCH',
    headers: asUser(session.idToken),
    body: JSON.stringify({ fields: { userId: { stringValue: session.uid }, name: { stringValue: name }, type: { stringValue: 'variable' } } }),
  });
}

test.describe('the demo account is read-only', () => {
  let account: Session;

  test.beforeAll(async () => {
    // A run that died before its `afterAll` left the account behind, perhaps with the claim on.
    account = (await credentials('signUp')) ?? (await signIn());
    await setClaims(account.uid, {});
    account = await signIn();
  });

  test.afterAll(async () => {
    await fetch(`${FIRESTORE}/${CATEGORY}`, { method: 'DELETE', headers: ADMIN });
    await fetch(`${FIRESTORE}/userPreferences/${account.uid}`, { method: 'DELETE', headers: ADMIN });
    await fetch(`${AUTH}/accounts:delete?key=fake`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ idToken: account.idToken }),
    });
  });

  test('without the claim the account writes; with it, it reads and writes nothing', async ({ request }) => {
    // The control: the rule is not simply closed to everyone.
    expect((await writeCategory(account, 'Alfa')).status).toBe(200);

    await setClaims(account.uid, { demo: true });
    const demo = await signIn();
    account = demo;

    // It reads its own account…
    expect((await fetch(`${FIRESTORE}/${CATEGORY}`, { headers: asUser(demo.idToken) })).status).toBe(200);
    // …and writes nothing: an update, a delete, a create, its own preferences.
    expect((await writeCategory(demo, 'Beta')).status).toBe(403);
    expect((await fetch(`${FIRESTORE}/${CATEGORY}`, { method: 'DELETE', headers: asUser(demo.idToken) })).status).toBe(403);
    const created = await fetch(`${FIRESTORE}/expenseCategories/demo-rules-e2e-second`, {
      method: 'PATCH',
      headers: asUser(demo.idToken),
      body: JSON.stringify({ fields: { userId: { stringValue: demo.uid }, name: { stringValue: 'Gamma' } } }),
    });
    expect(created.status).toBe(403);
    const preferences = await fetch(`${FIRESTORE}/userPreferences/${demo.uid}`, {
      method: 'PATCH',
      headers: asUser(demo.idToken),
      body: JSON.stringify({ fields: { colorTheme: { stringValue: 'default' } } }),
    });
    expect(preferences.status).toBe(403);

    // The category is the one the plain account wrote.
    const kept = (await (await fetch(`${FIRESTORE}/${CATEGORY}`, { headers: ADMIN })).json()) as { fields: { name: { stringValue: string } } };
    expect(kept.fields.name.stringValue).toBe('Alfa');

    // An Admin route goes around the rules: it refuses the claim itself.
    const response = await request.post('/api/goals', {
      headers: { Authorization: `Bearer ${demo.idToken}` },
      data: { userId: demo.uid, ownerId: demo.uid },
    });
    expect(response.status()).toBe(403);
    expect(await response.json()).toMatchObject({ error: 'Non disponibile in demo' });
  });
});
