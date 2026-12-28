/**
 * Cashflow — a row on an account deleted elsewhere (owner, 2026-12-27). The form keeps the account list it read, and
 * the rules refuse to read a document that is not there, so the balance write failed AFTER the row was written: the
 * row stayed, no balance moved, and saving again wrote it twice. Now nothing is written and the form says why.
 *
 * Plants its own accounts and removes them with its rows; the base seed's balances are not touched.
 */
import { test, expect, type Page } from '@playwright/test';
import { pointAdminAtEmulator } from './emulator';

pointAdminAtEmulator();

const UID = 'test-user-1';
const KEPT_ID = 'e2e-gone-kept';
const KEPT_NAME = 'Conto Airone';
const GONE_ID = 'e2e-gone-deleted';
const GONE_NAME = 'Conto Lontra';
const NOTE = 'Giro Lontra';
const START = 500;
const REFUSAL = 'Il conto scelto non c’è più: scegline un altro.';

// Each test plants afresh: a red one must not hide the next.
test.beforeEach(cleanUp);

async function admin() {
  const { initializeApp, getApps } = await import('firebase-admin/app');
  const { getFirestore } = await import('firebase-admin/firestore');
  const app = getApps()[0] ?? initializeApp({ projectId: process.env.GCLOUD_PROJECT });
  return getFirestore(app);
}

async function plantAccount(id: string, name: string) {
  const db = await admin();
  const now = new Date();
  await db.collection('assets').doc(id).set({
    userId: UID, ticker: 'CASH', name, type: 'cash', assetClass: 'cash', currency: 'EUR', quantity: START, currentPrice: 1,
    subCategory: 'Conto Corrente', lastPriceUpdate: now, createdAt: now, updatedAt: now,
  });
}

async function plantedRows() {
  const db = await admin();
  return (await db.collection('expenses').where('userId', '==', UID).where('notes', '==', NOTE).get()).docs;
}

async function cleanUp() {
  const db = await admin();
  for (const row of await plantedRows()) await row.ref.delete();
  await db.collection('assets').doc(KEPT_ID).delete();
  await db.collection('assets').doc(GONE_ID).delete();
}

test.beforeAll(cleanUp);
test.afterAll(cleanUp);

/** A transfer from the account about to disappear onto the one that stays, filled and not saved. */
async function fillTransfer(page: Page) {
  await page.goto('/dashboard/cashflow', { waitUntil: 'load' });
  await page.getByRole('region', { name: 'Movimenti' }).waitFor({ timeout: 60_000 });
  await page.evaluate(() => window.dispatchEvent(new CustomEvent('cashflow:add-expense')));
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('radio', { name: /^Trasferimento/ }).click();
  await dialog.locator('#amount').fill('12.34');
  await dialog.locator('#notes').fill(NOTE);
  await dialog.locator('#linkedCashAssetId').click();
  await page.getByRole('option', { name: new RegExp(`^${GONE_NAME}`) }).click();
  await dialog.locator('#transferCashAssetId').click();
  await page.getByRole('option', { name: new RegExp(`^${KEPT_NAME}`) }).click();
  return dialog;
}

test('a new row on an account deleted meanwhile writes nothing and says why', async ({ page }) => {
  await plantAccount(KEPT_ID, KEPT_NAME);
  await plantAccount(GONE_ID, GONE_NAME);
  const dialog = await fillTransfer(page);
  const db = await admin();
  await db.collection('assets').doc(GONE_ID).delete();

  await dialog.locator('button[type=submit]').click();
  await expect(dialog.getByText(REFUSAL)).toBeVisible({ timeout: 30_000 });
  expect(await plantedRows()).toHaveLength(0);
  expect((await db.collection('assets').doc(KEPT_ID).get()).data()!.quantity).toBe(START);
});

test('a saved row moved onto an account deleted meanwhile is left as it was', async ({ page }) => {
  await plantAccount(KEPT_ID, KEPT_NAME);
  await plantAccount(GONE_ID, GONE_NAME);
  const dialog = await fillTransfer(page);
  // Saved first the other way round, from the account that stays.
  await dialog.locator('#linkedCashAssetId').click();
  await page.getByRole('option', { name: /^Conto Corrente/ }).click();
  await dialog.locator('button[type=submit]').click();
  await expect(dialog).toBeHidden({ timeout: 30_000 });
  const before = (await plantedRows())[0].data();

  const movimenti = page.getByRole('region', { name: 'Movimenti' });
  await movimenti.getByRole('tab', { name: 'Tabella' }).click();
  await movimenti.getByRole('table').getByRole('button', { name: `Modifica ${NOTE}`, exact: true }).click();
  const edit = page.getByRole('dialog');
  await edit.locator('#linkedCashAssetId').click();
  await page.getByRole('option', { name: new RegExp(`^${GONE_NAME}`) }).click();
  const db = await admin();
  await db.collection('assets').doc(GONE_ID).delete();

  await edit.locator('button[type=submit]').click();
  await expect(edit.getByText(REFUSAL)).toBeVisible({ timeout: 30_000 });
  const rows = await plantedRows();
  expect(rows).toHaveLength(1);
  expect(rows[0].data().linkedCashAssetId).toBe(before.linkedCashAssetId);
  // Give the base seed's account its money back.
  await db.collection('assets').doc(before.linkedCashAssetId).update({ quantity: (await db.collection('assets').doc(before.linkedCashAssetId).get()).data()!.quantity + 12.34 });
});

// The form opened AFTER the deletion: the saved account is in no list, and the row must still be correctable.
test('the amount of a transfer on a deleted account can still be corrected, moving the other account only', async ({ page }) => {
  await plantAccount(KEPT_ID, KEPT_NAME);
  await plantAccount(GONE_ID, GONE_NAME);
  const dialog = await fillTransfer(page);
  await dialog.locator('button[type=submit]').click();
  await expect(dialog).toBeHidden({ timeout: 30_000 });
  const db = await admin();
  await db.collection('assets').doc(GONE_ID).delete();

  await page.reload({ waitUntil: 'load' });
  const movimenti = page.getByRole('region', { name: 'Movimenti' });
  await movimenti.waitFor({ timeout: 60_000 });
  await movimenti.getByRole('tab', { name: 'Tabella' }).click();
  await movimenti.getByRole('table').getByRole('button', { name: `Modifica ${NOTE}`, exact: true }).click();
  const edit = page.getByRole('dialog');
  await edit.locator('#amount').fill('20');
  await edit.locator('button[type=submit]').click();
  await expect(edit).toBeHidden({ timeout: 30_000 });
  const row = (await plantedRows())[0].data();
  expect([row.amount, row.linkedCashAssetId]).toEqual([20, GONE_ID]);
  expect((await db.collection('assets').doc(KEPT_ID).get()).data()!.quantity).toBe(START + 20);
});

// The rows of a deleted account stay in Cashflow, and giving their balance back was refused: they could not be deleted.
test('a row whose account was deleted can still be deleted, and the other account gets its money back', async ({ page }) => {
  await cleanUp();
  await plantAccount(KEPT_ID, KEPT_NAME);
  await plantAccount(GONE_ID, GONE_NAME);
  const dialog = await fillTransfer(page);
  await dialog.locator('button[type=submit]').click();
  await expect(dialog).toBeHidden({ timeout: 30_000 });
  const db = await admin();
  await db.collection('assets').doc(GONE_ID).delete();

  const movimenti = page.getByRole('region', { name: 'Movimenti' });
  await movimenti.getByRole('tab', { name: 'Tabella' }).click();
  const table = movimenti.getByRole('table');
  await table.getByRole('button', { name: `Elimina ${NOTE}`, exact: true }).click();
  await table.getByRole('button', { name: `Premi di nuovo per eliminare ${NOTE}`, exact: true }).click();
  await expect.poll(async () => (await plantedRows()).length, { timeout: 30_000 }).toBe(0);
  expect((await db.collection('assets').doc(KEPT_ID).get()).data()!.quantity).toBe(START);
});
