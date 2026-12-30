/**
 * Previdenza › Versamenti — a recorded contribution is corrected in its form (owner, 2026-12-04).
 *
 * What only a browser can prove: the form opens on the saved row, says which balances the save moves,
 * and the save moves them in Firestore; «Il valore del fondo lo comprende già» gives the value back and
 * the row says «già nel valore»; a value typed after the recording stays. The rules belong to Vitest
 * (`pensionContributionService.test.ts`, `pensionContributionForm.test.ts`).
 *
 * Base seed (`test@example.com`): a second fund «Fondo Nibbio» with one contribution, removed in `afterAll`
 * (the page's other specs read the figures of the first).
 * REGRESSION GUARD, seen red on 2026-12-04 with `updatePensionContribution` writing the record alone.
 */
import { test, expect, type Page } from '@playwright/test';
import { pointAdminAtEmulator } from './emulator';

pointAdminAtEmulator();

const UID = 'test-user-1';
const CASH_ID = 'seed-cash';
const FUND_ID = 'e2e-pension-nibbio';
const ROW_ID = 'e2e-contribution-nibbio';

test.describe.configure({ mode: 'serial', timeout: 120_000 });

async function admin() {
  const { initializeApp, getApps } = await import('firebase-admin/app');
  const { getFirestore } = await import('firebase-admin/firestore');
  const app = getApps()[0] ?? initializeApp({ projectId: process.env.GCLOUD_PROJECT });
  return getFirestore(app);
}
const quantityOf = async (id: string) => (await (await admin()).collection('assets').doc(id).get()).data()!.quantity as number;
const rowOf = async () => (await (await admin()).collection('pensionContributions').doc(ROW_ID).get()).data()!;

let cashStart = 0;

test.beforeAll(async () => {
  const db = await admin();
  cashStart = await quantityOf(CASH_ID);
  const recorded = new Date(Date.now() - 60_000);
  await db.collection('assets').doc(FUND_ID).set({
    userId: UID, ticker: '', name: 'Fondo Nibbio', type: 'pensionFund', assetClass: 'equity', currency: 'EUR', quantity: 5_000, currentPrice: 1,
    isLiquid: false, autoUpdatePrice: false, allocationRole: 'excluded', lastPriceUpdate: new Date(2026, 0, 10), createdAt: recorded, updatedAt: recorded,
  });
  await db.collection('pensionContributions').doc(ROW_ID).set({
    userId: UID, assetId: FUND_ID, source: 'voluntary', amount: 200, date: recorded, taxYear: recorded.getFullYear(), sourceCashAssetId: CASH_ID,
    notes: 'Versamento Nibbio', createdAt: recorded, updatedAt: recorded,
  });
});

test.afterAll(async () => {
  const db = await admin();
  await db.collection('pensionContributions').doc(ROW_ID).delete();
  await db.collection('assets').doc(FUND_ID).delete();
  await db.collection('assets').doc(CASH_ID).update({ quantity: cashStart });
});

async function openRow(page: Page) {
  await page.goto('/dashboard/pension', { waitUntil: 'load' });
  const row = page.getByRole('row').filter({ hasText: 'Fondo Nibbio' }).filter({ visible: true });
  await expect(row).toBeVisible({ timeout: 60_000 });
  await row.getByRole('button', { name: /^Modifica versamento volontario/ }).click();
  const dialog = page.getByRole('dialog', { name: 'Modifica il versamento' });
  await expect(dialog).toBeVisible();
  return { row, dialog };
}

test('the amount corrected moves the fund and the account by the difference', async ({ page }) => {
  const { dialog } = await openRow(page);
  await expect(dialog.locator('input[name="amount"]')).toHaveValue('200');
  await dialog.locator('input[name="amount"]').fill('250');
  await expect(dialog).toContainText(/il valore di Fondo Nibbio sale di 50,00[\s ]€ e il saldo di .* scende di 50,00[\s ]€|il saldo di .* scende di 50,00[\s ]€ e il valore di Fondo Nibbio sale di 50,00[\s ]€/);
  await dialog.getByRole('button', { name: 'Salva modifiche' }).click();
  await expect(dialog).toBeHidden({ timeout: 30_000 });

  expect(await quantityOf(FUND_ID)).toBe(5_050);
  expect(await quantityOf(CASH_ID)).toBeCloseTo(cashStart - 50, 2);
  expect(await rowOf()).toMatchObject({ amount: 250, notes: 'Versamento Nibbio' });
});

test('«Il valore del fondo lo comprende già» gives the value back, explains itself, and the row says it', async ({ page }) => {
  const { dialog, row } = await openRow(page);
  const box = dialog.getByRole('checkbox', { name: 'Il valore del fondo lo comprende già' });
  await expect(dialog).toContainText('Spuntala per un versamento passato che è già dentro il valore che vedi');
  await box.click();
  await expect(dialog).toContainText('Il versamento conta nel mese della sua data');
  await dialog.getByRole('button', { name: 'Salva modifiche' }).click();
  await expect(dialog).toBeHidden({ timeout: 30_000 });

  expect(await quantityOf(FUND_ID)).toBe(4_800);
  expect(await rowOf()).toMatchObject({ alreadyInValue: true });
  await expect(row).toContainText('già nel valore');
});

test('a value typed after the recording stays, and the form says it before the save', async ({ page }) => {
  const db = await admin();
  await db.collection('pensionContributions').doc(ROW_ID).update({ alreadyInValue: false });
  await db.collection('assets').doc(FUND_ID).update({ quantity: 5_300, lastPriceUpdate: new Date() });
  const cashBefore = await quantityOf(CASH_ID);

  const { dialog } = await openRow(page);
  await dialog.locator('input[name="amount"]').fill('300');
  await expect(dialog).toContainText(/Il valore di Fondo Nibbio resta quello che hai aggiornato il/);
  await dialog.getByRole('button', { name: 'Salva modifiche' }).click();
  await expect(dialog).toBeHidden({ timeout: 30_000 });

  expect(await quantityOf(FUND_ID)).toBe(5_300);
  expect(await quantityOf(CASH_ID)).toBeCloseTo(cashBefore - 50, 2);
});

async function openMovimenti(page: Page) {
  await page.goto('/dashboard/cashflow', { waitUntil: 'load' });
  const movimenti = page.getByRole('region', { name: 'Movimenti' });
  await movimenti.waitFor({ timeout: 60_000 });
  await movimenti.getByRole('tab', { name: 'Tabella' }).click();
  return movimenti;
}

// The form has no pension fund among its destinations: does it keep the one the row has?
test('its transfer corrected from Cashflow moves the account and leaves the value typed since', async ({ page }) => {
  const cashBefore = await quantityOf(CASH_ID);
  const movimenti = await openMovimenti(page);
  await movimenti.getByRole('button', { name: 'Modifica Versamento Nibbio', exact: true }).click();
  const dialog = page.getByRole('dialog');
  await dialog.locator('#amount').fill('320');
  await dialog.locator('button[type=submit]').click();
  await expect(dialog).toBeHidden({ timeout: 30_000 });
  expect(await quantityOf(FUND_ID)).toBe(5_300);
  expect(await quantityOf(CASH_ID)).toBeCloseTo(cashBefore - 20, 2);
});

// The same rule from the other page (2026-12-30): the transfer's row names the fund, not whose its value is. Seen red with the
// contribution not looked for (lib/services/contributionTransfers.ts): the fund at 5.000.
test('its transfer deleted from Cashflow gives the account back and leaves the value typed since', async ({ page }) => {
  const cashBefore = await quantityOf(CASH_ID);
  const movimenti = await openMovimenti(page);
  await movimenti.getByRole('button', { name: 'Elimina Versamento Nibbio', exact: true }).click();
  await expect(movimenti.getByText('se il suo valore non lo comprendeva già e non è stato aggiornato dopo', { exact: false })).toBeVisible();
  await movimenti.getByRole('button', { name: 'Premi di nuovo per eliminare Versamento Nibbio', exact: true }).click();
  await expect(page.getByText('Voce eliminata con successo')).toBeVisible({ timeout: 30_000 });

  expect(await quantityOf(FUND_ID)).toBe(5_300);
  expect(await quantityOf(CASH_ID)).toBeCloseTo(cashBefore + 320, 2);
});
