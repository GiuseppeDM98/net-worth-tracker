/**
 * The first steps' path, walked by a brand-new account on the emulators (2026-12-15, doc/guide/primi-passi.md).
 *
 * The seeded accounts all have data, so the path would open on its done card: the spec makes an account of its
 * own through the Auth emulator's REST API (Auth is shared by the workers, so the email carries the worker's
 * index) and writes, as an Admin and before the first sign-in, the two documents registration writes
 * (`lib/server/registration.ts`): `users/{uid}` and the allocation settings with the starting 60/40
 * targets, which `e2e/` cannot import from `lib/` and so repeats here. The sign-in passes the list
 * (off on the test servers), finds them and only adds the claim `registered`. Every document of the account and the
 * account itself go in `afterAll`, and also in `beforeAll`, for a run that died before its cleanup.
 *
 * Seen red by skipping the refresh when a dialog closes: the first screen stays «Da fare» after the account is
 * created, and «Fatto.» never comes.
 *
 * The Panoramica's «Primi passi» tile (2026-12) is walked by a SECOND throwaway account, made and removed the same
 * way, never the one the path completes: the tile, «Comincia» onto the path, back, «Nascondi», the focus on the
 * verdict, a reload, and the choice on the viewer's own `userPreferences` document. Seen red, one at a time, with
 * the choice written to `localStorage` instead (the document never carried it) and with the focus call dropped.
 */

import { expect, test, type Page } from '@playwright/test';
import { AUTH_EMULATOR_HOST, FIRESTORE_DOCUMENTS, WORKER_INDEX } from './emulator';

const FIRESTORE = FIRESTORE_DOCUMENTS;
const AUTH = `http://${AUTH_EMULATOR_HOST}/identitytoolkit.googleapis.com/v1`;
const ADMIN = { Authorization: 'Bearer owner', 'Content-Type': 'application/json' };
const EMAIL = `primi-passi-e2e-${WORKER_INDEX}@example.com`;
const PASSWORD = 'test1234';

/** `getDefaultTargets()` of lib/services/assetAllocationService.ts, as registration stores it. */
const STARTING_TARGETS = {
  equity: { targetPercentage: 60, subCategoryConfig: { enabled: false, categories: [] } },
  bonds: { targetPercentage: 40, subCategoryConfig: { enabled: false, categories: ['Government Bonds', 'Corporate Bonds'] } },
  crypto: { targetPercentage: 0, subCategoryConfig: { enabled: false, categories: ['Bitcoin', 'Altcoins'] } },
  realestate: { targetPercentage: 0, subCategoryConfig: { enabled: false, categories: ['REIT', 'Direct Property'] } },
  cash: { targetPercentage: 0, useFixedAmount: false, fixedAmount: 0, subCategoryConfig: { enabled: false, categories: [] } },
  commodity: { targetPercentage: 0, subCategoryConfig: { enabled: false, categories: ['Gold', 'Other Commodities'] } },
  trendFollowing: { targetPercentage: 0, subCategoryConfig: { enabled: false, categories: [] } },
  carry: { targetPercentage: 0, subCategoryConfig: { enabled: false, categories: [] } },
};

type Session = { uid: string; idToken: string };
type Value = Record<string, unknown>;

/** A plain value as Firestore's REST API wants it. */
function toValue(value: unknown): Value {
  if (value === null) return { nullValue: null };
  if (value instanceof Date) return { timestampValue: value.toISOString() };
  if (Array.isArray(value)) return { arrayValue: { values: value.map(toValue) } };
  if (typeof value === 'boolean') return { booleanValue: value };
  if (typeof value === 'number') return Number.isInteger(value) ? { integerValue: String(value) } : { doubleValue: value };
  if (typeof value === 'string') return { stringValue: value };
  return { mapValue: { fields: toFields(value as Record<string, unknown>) } };
}

function toFields(record: Record<string, unknown>): Record<string, Value> {
  return Object.fromEntries(Object.entries(record).map(([key, value]) => [key, toValue(value)]));
}

async function writeDoc(path: string, data: Record<string, unknown>): Promise<void> {
  const res = await fetch(`${FIRESTORE}/${path}`, { method: 'PATCH', headers: ADMIN, body: JSON.stringify({ fields: toFields(data) }) });
  expect(res.ok, `write ${path}: ${res.status}`).toBe(true);
}

async function credentials(endpoint: 'signUp' | 'signInWithPassword', email = EMAIL): Promise<Session | null> {
  const res = await fetch(`${AUTH}/accounts:${endpoint}?key=fake`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password: PASSWORD, returnSecureToken: true }),
  });
  if (!res.ok) return null;
  const body = (await res.json()) as { localId: string; idToken: string };
  return { uid: body.localId, idToken: body.idToken };
}

/** The ids of the subcollections under `path` ('' for the root). */
async function collectionIds(path: string): Promise<string[]> {
  const res = await fetch(`${FIRESTORE}${path ? `/${path}` : ''}:listCollectionIds`, { method: 'POST', headers: ADMIN, body: JSON.stringify({ pageSize: 300 }) });
  if (!res.ok) return [];
  return ((await res.json()) as { collectionIds?: string[] }).collectionIds ?? [];
}

/** Deletes a document and everything under it; a missing one is no error. */
async function deleteTree(path: string): Promise<void> {
  for (const id of await collectionIds(path)) {
    const res = await fetch(`${FIRESTORE}/${path}/${id}?pageSize=300&showMissing=true`, { headers: ADMIN });
    const docs = ((await res.json()) as { documents?: Array<{ name: string }> }).documents ?? [];
    for (const doc of docs) await deleteTree(`${path}/${id}/${doc.name.split('/').pop()}`);
  }
  await fetch(`${FIRESTORE}/${path}`, { method: 'DELETE', headers: ADMIN });
}

/** Every document of the account: those keyed by its uid and those that name it in `userId`, in any root collection. */
async function purge(uid: string): Promise<void> {
  for (const collection of await collectionIds('')) {
    await deleteTree(`${collection}/${uid}`);
    const res = await fetch(`${FIRESTORE}:runQuery`, {
      method: 'POST',
      headers: ADMIN,
      body: JSON.stringify({
        structuredQuery: {
          from: [{ collectionId: collection }],
          where: { fieldFilter: { field: { fieldPath: 'userId' }, op: 'EQUAL', value: { stringValue: uid } } },
        },
      }),
    });
    if (!res.ok) continue;
    const rows = (await res.json()) as Array<{ document?: { name: string } }>;
    for (const row of rows) {
      if (row.document) await deleteTree(`${collection}/${row.document.name.split('/').pop()}`);
    }
  }
}

async function signIn(page: Page, email = EMAIL): Promise<void> {
  await page.goto('/login');
  await page.locator('#email').fill(email);
  await page.locator('#password').fill(PASSWORD);
  await page.getByRole('button', { name: 'Accedi', exact: true }).click();
  await page.waitForURL(/\/dashboard/, { timeout: 30_000 });
}

const stepCard = (page: Page, position: number, theme: string) => page.getByRole('region', { name: `Passo ${position} di 3: ${theme}` });

test.describe('the first steps, walked by a new account', () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  let account: Session;

  test.beforeAll(async () => {
    account = (await credentials('signUp')) ?? ((await credentials('signInWithPassword')) as Session);
    expect(account, 'the throwaway account').toBeTruthy();
    await purge(account.uid);
    const now = new Date();
    await writeDoc(`users/${account.uid}`, { email: EMAIL, displayName: '', createdAt: now });
    await writeDoc(`assetAllocationTargets/${account.uid}`, { userId: account.uid, targets: STARTING_TARGETS, updatedAt: now });
  });

  test.afterAll(async () => {
    await purge(account.uid);
    await fetch(`${AUTH}/accounts:delete?key=fake`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ idToken: account.idToken }),
    });
  });

  test('an account, an expense and a snapshot lead to the done card with the 60/40 line', async ({ page }) => {
    test.setTimeout(180_000);
    await signIn(page);
    await page.goto('/dashboard/primi-passi');

    // Screen 1: the door waits on the ledger's meta, then opens the instrument's form.
    const first = stepCard(page, 1, 'lo strumento');
    await expect(first).toBeVisible({ timeout: 45_000 });
    await expect(first).toContainText('Cosa possiedi oggi?');
    const door = first.getByRole('button', { name: 'Aggiungi il primo strumento' });
    await expect(door).toBeEnabled({ timeout: 30_000 });
    await door.click();

    const assetDialog = page.getByRole('dialog');
    await assetDialog.getByRole('radio', { name: /^Liquidità/ }).click();
    await assetDialog.locator('#name').fill('Conto Prova');
    await assetDialog.locator('#quantity').fill('1000');
    await assetDialog.getByRole('button', { name: 'Crea strumento' }).click();
    await expect(assetDialog).toBeHidden({ timeout: 30_000 });

    // The same screen reads «Fatto.» once the refreshed payload marks the step done.
    await expect(first).toContainText('Fatto.', { timeout: 30_000 });
    await first.getByRole('button', { name: 'Avanti' }).click();

    // Screen 2: an expense of 10 €, its category created while it is written.
    const second = stepCard(page, 2, 'la voce');
    await expect(second).toBeVisible();
    await second.getByRole('button', { name: 'Aggiungi la prima voce' }).click();
    const expenseDialog = page.getByRole('dialog').filter({ hasText: 'Nuova voce' });
    await expenseDialog.getByRole('radio', { name: /^Spesa non necessaria/ }).click();
    await expenseDialog.locator('#amount').fill('10');
    await expenseDialog.locator('#categoryId').click();
    await expenseDialog.locator('#categoryId').fill('Prova');
    await page.getByRole('button', { name: 'Aggiungi categoria "Prova"' }).click();
    const categoryDialog = page.getByRole('dialog').filter({ hasText: 'Nuova categoria' });
    await categoryDialog.getByRole('button', { name: 'Crea Categoria' }).click();
    await expect(categoryDialog).toBeHidden({ timeout: 30_000 });
    // The form selects the category it has just created: no second pick before saving.
    await expect(expenseDialog.locator('#categoryId')).toHaveValue('Prova', { timeout: 15_000 });
    await expenseDialog.getByRole('button', { name: 'Crea voce' }).click();
    await expect(expenseDialog).toBeHidden({ timeout: 30_000 });

    await expect(second).toContainText('Fatto.', { timeout: 30_000 });
    await second.getByRole('button', { name: 'Avanti' }).click();

    // Screen 3: the snapshot, with one press.
    const third = stepCard(page, 3, 'lo snapshot');
    await expect(third).toBeVisible();
    await third.getByRole('button', { name: 'Salva lo snapshot' }).click();

    // The done card, with the starting targets' line: the account never changed them.
    const done = page.getByRole('region', { name: 'Primi passi' });
    await expect(done).toContainText('I primi passi sono fatti.', { timeout: 45_000 });
    await expect(done).toContainText('L\'allocazione parte da 60% azioni e 40% obbligazioni finché non la cambi.');
    await expect(done.getByRole('link', { name: 'Vai alla Panoramica' })).toHaveAttribute('href', '/dashboard');
  });
});

test.describe('the Panoramica\'s «Primi passi» tile, hidden by a new account', () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  const TILE_EMAIL = `primi-passi-tile-e2e-${WORKER_INDEX}@example.com`;
  let account: Session;

  test.beforeAll(async () => {
    account = (await credentials('signUp', TILE_EMAIL)) ?? ((await credentials('signInWithPassword', TILE_EMAIL)) as Session);
    expect(account, 'the throwaway account').toBeTruthy();
    await purge(account.uid);
    const now = new Date();
    await writeDoc(`users/${account.uid}`, { email: TILE_EMAIL, displayName: '', createdAt: now });
    await writeDoc(`assetAllocationTargets/${account.uid}`, { userId: account.uid, targets: STARTING_TARGETS, updatedAt: now });
  });

  test.afterAll(async () => {
    await purge(account.uid);
    await fetch(`${AUTH}/accounts:delete?key=fake`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ idToken: account.idToken }),
    });
  });

  test('«Comincia» opens the path; «Nascondi» hides the tile for good, the focus on the verdict, the choice on the viewer\'s document', async ({ page }) => {
    test.setTimeout(120_000);
    await signIn(page, TILE_EMAIL);
    await page.goto('/dashboard');
    const tile = page.getByRole('region', { name: 'Primi passi' });
    await expect(tile).toBeVisible({ timeout: 45_000 });

    await tile.getByRole('link', { name: 'Comincia' }).click();
    await page.waitForURL(/\/dashboard\/primi-passi$/);
    await expect(stepCard(page, 1, 'lo strumento')).toBeVisible({ timeout: 45_000 });
    await page.goBack();
    await page.waitForURL(/\/dashboard$/);
    await expect(tile).toBeVisible({ timeout: 45_000 });

    await tile.getByRole('button', { name: 'Nascondi' }).click();
    await expect(tile).toHaveCount(0);
    await expect.poll(() => page.evaluate(() => document.activeElement?.id)).toBe('panoramica-verdetto');

    await page.reload();
    // THE tile, which is the page's: the verdict is already in the HTML, on a stage that never draws «Primi passi».
    await page.getByRole('region', { name: 'Patrimonio', exact: true }).waitFor({ timeout: 45_000 });
    await expect(page.getByRole('region', { name: 'Primi passi' })).toHaveCount(0);

    const res = await fetch(`${FIRESTORE}/userPreferences/${account.uid}`, { headers: ADMIN });
    expect(res.ok, 'the viewer\'s preferences document').toBe(true);
    const stored = (await res.json()) as { fields?: { primiPassiHidden?: { booleanValue?: boolean } } };
    expect(stored.fields?.primiPassiHidden?.booleanValue).toBe(true);
  });
});

test.describe('the pages that only READ what a new account lacks point at the page that owns it', () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  const LINKS_EMAIL = `primi-passi-link-e2e-${WORKER_INDEX}@example.com`;
  let account: Session;

  test.beforeAll(async () => {
    account = (await credentials('signUp', LINKS_EMAIL)) ?? ((await credentials('signInWithPassword', LINKS_EMAIL)) as Session);
    expect(account, 'the throwaway account').toBeTruthy();
    await purge(account.uid);
    const now = new Date();
    await writeDoc(`users/${account.uid}`, { email: LINKS_EMAIL, displayName: '', createdAt: now });
    await writeDoc(`assetAllocationTargets/${account.uid}`, { userId: account.uid, targets: STARTING_TARGETS, updatedAt: now });
  });

  test.afterAll(async () => {
    await purge(account.uid);
    await fetch(`${AUTH}/accounts:delete?key=fake`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ idToken: account.idToken }),
    });
  });

  // Seen red by pointing Allocazione's link to `/dashboard/allocation`: the landing assertion fails.
  for (const { path, link, landing } of [
    { path: '/dashboard/performance', link: 'Apri lo Storico', landing: '/dashboard/history' },
    { path: '/dashboard/hall-of-fame', link: 'Apri lo Storico', landing: '/dashboard/history' },
    { path: '/dashboard/allocation', link: 'Apri Patrimonio', landing: '/dashboard/assets' },
  ]) {
    test(`${path} offers «${link}» and it lands on ${landing}`, async ({ page }) => {
      test.setTimeout(120_000);
      await signIn(page, LINKS_EMAIL);
      await page.goto(path);
      const door = page.getByRole('link', { name: link, exact: true });
      await expect(door).toBeVisible({ timeout: 45_000 });
      await expect(door).toHaveCount(1);
      await door.click();
      await page.waitForURL(new RegExp(`${landing}$`), { timeout: 30_000 });
    });
  }
});
