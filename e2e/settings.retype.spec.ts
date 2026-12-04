/**
 * Impostazioni › Spese — a category that changes type moves what its rows had moved (owner, 2026-12-04).
 *
 * What only a browser (and the emulator, with its rules) can prove: the notice names the rows, the
 * account and the loan BEFORE the save, «Salva» waits for it, and the save then moves exactly those
 * figures, in Firestore. The arithmetic belongs to Vitest (`expenseRetype.test.ts`).
 *
 * Base seed (`test@example.com`): a loan, a category and two rows of decoy names, planted and
 * removed here; the account `seed-cash` is put back as it was.
 *
 * REGRESSION GUARD, seen red on 2026-12-04 with the accounts and the loans left out of the
 * transaction.
 */
import { test, expect, type Page } from '@playwright/test';
import { pointAdminAtEmulator } from './emulator';

pointAdminAtEmulator();

const UID = 'test-user-1';
const CASH_ID = 'seed-cash';
const LOAN_ID = 'e2e-retype-loan';
const CATEGORY_ID = 'e2e-retype-category';
const CATEGORY_NAME = 'Prestito Nibbio';
const TARGET_ID = 'e2e-retype-target';
const ROWS = ['e2e-retype-row-1', 'e2e-retype-row-2'];

test.describe.configure({ mode: 'serial', timeout: 120_000 });

async function admin() {
  const { initializeApp, getApps } = await import('firebase-admin/app');
  const { getFirestore } = await import('firebase-admin/firestore');
  const app = getApps()[0] ?? initializeApp({ projectId: process.env.GCLOUD_PROJECT });
  return getFirestore(app);
}

const quantityOf = async (id: string) => (await (await admin()).collection('assets').doc(id).get()).data()!.quantity as number;
const rowOf = async (id: string) => (await (await admin()).collection('expenses').doc(id).get()).data()!;

let cashStart = 0;

test.beforeAll(async () => {
  const db = await admin();
  cashStart = await quantityOf(CASH_ID);
  const now = new Date();
  await db.collection('assets').doc(LOAN_ID).set({
    userId: UID, ticker: '', name: 'Debito Nibbio', type: 'loan', assetClass: 'cash', currency: 'EUR', quantity: 9_000, currentPrice: 1,
    isLiquid: false, autoUpdatePrice: false, stampDutyExempt: true, allocationRole: 'excluded', lastPriceUpdate: now, createdAt: now, updatedAt: now,
  });
  for (const [id, name, type] of [[CATEGORY_ID, CATEGORY_NAME, 'debt'], [TARGET_ID, 'Rimborsi Nibbio', 'income']]) {
    await db.collection('expenseCategories').doc(id).set({ userId: UID, name, type, subCategories: [], createdAt: now, updatedAt: now });
  }
  for (const [index, id] of ROWS.entries()) {
    await db.collection('expenses').doc(id).set({
      userId: UID, type: 'debt', categoryId: CATEGORY_ID, categoryName: CATEGORY_NAME, amount: -300, currency: 'EUR',
      // Two past months, whatever the day of the run.
      date: new Date(now.getFullYear(), now.getMonth() - 1 - index, 10, 12), notes: 'Rata Nibbio',
      linkedCashAssetId: CASH_ID, debtAssetId: LOAN_ID, debtPrincipalRepaid: 250, debtInterestPaid: 50, createdAt: now, updatedAt: now,
    });
  }
});

test.afterAll(async () => {
  const db = await admin();
  for (const id of ROWS) await db.collection('expenses').doc(id).delete();
  for (const id of [CATEGORY_ID, TARGET_ID]) await db.collection('expenseCategories').doc(id).delete();
  await db.collection('assets').doc(LOAN_ID).delete();
  await db.collection('assets').doc(CASH_ID).update({ quantity: cashStart });
});

async function openSpese(page: Page) {
  await page.goto('/dashboard/settings?tab=spese', { waitUntil: 'load' });
  await expect(page.getByRole('button', { name: `Modifica ${CATEGORY_NAME}`, exact: true })).toBeVisible({ timeout: 60_000 });
}

test('a debt category turned into a necessary expense gives the loan its principal back, and says so first', async ({ page }) => {
  await openSpese(page);
  await page.getByRole('button', { name: `Modifica ${CATEGORY_NAME}`, exact: true }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('combobox', { name: 'Tipo di voce' }).click();
  await page.getByRole('option', { name: /^Spese Necessarie/ }).click();

  const notice = dialog.getByRole('status').filter({ hasText: 'movimenti cambiano tipo' });
  await expect(notice).toContainText(/2 movimenti cambiano tipo\. Debito che torna da pagare.*Debito Nibbio \+500,00[\s ]€\./);
  await expect(notice).not.toContainText('Saldi che si muovono');
  await dialog.getByRole('button', { name: 'Salva Modifiche' }).click();
  await expect(dialog).toBeHidden({ timeout: 30_000 });

  expect(await quantityOf(LOAN_ID)).toBe(9_500);
  expect(await quantityOf(CASH_ID)).toBe(cashStart);
  for (const id of ROWS) {
    const row = await rowOf(id);
    expect(row).toMatchObject({ type: 'fixed', amount: -300, linkedCashAssetId: CASH_ID });
    expect(row.debtAssetId ?? row.debtPrincipalRepaid ?? row.debtInterestPaid).toBeUndefined();
  }
});

test('its movements moved to an income category turn their sign, and the account with them', async ({ page }) => {
  await openSpese(page);
  await page.getByRole('button', { name: new RegExp(`^Sposta .*${CATEGORY_NAME}`) }).click();
  const dialog = page.getByRole('dialog');
  await dialog.locator('#move-category-combobox').fill('Rimborsi Nibbio');
  await dialog.getByRole('button', { name: /Rimborsi Nibbio/ }).click();

  await expect(dialog.getByRole('status').filter({ hasText: 'movimenti cambiano tipo' })).toContainText(/Saldi che si muovono al salvataggio: .* \+1200,00[\s ]€/);
  await dialog.getByRole('button', { name: 'Sposta 2 movimenti' }).click();
  await expect(dialog).toBeHidden({ timeout: 30_000 });

  for (const id of ROWS) expect(await rowOf(id)).toMatchObject({ type: 'income', amount: 300, categoryId: TARGET_ID, categoryName: 'Rimborsi Nibbio' });
  expect(await quantityOf(CASH_ID)).toBeCloseTo(cashStart + 1200, 2);
  expect(await quantityOf(LOAN_ID)).toBe(9_500);
});
