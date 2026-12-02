/**
 * Patrimonio · Registro operazioni — a bond's accrued interest (2026-12-01,
 * lib/utils/accruedInterest.ts). Desktop 1440.
 *
 * What only a browser can prove: buying a bond in euro with a rateo of 60 debits the settlement
 * account by price + rateo and writes the rateo twice, both on the trade's date and both tied to it —
 * a negative «Rateo pagato» in Dividendi that offers neither «Modifica» nor «Elimina», and an income
 * row of −60 in the dividend category in Tracciamento whose «Modifica» is refused; deleting the trade
 * takes the three effects away. Every outcome is asserted on Firestore (Admin SDK) where it is data.
 * Red with `computeCashDelta` blind to the rateo (the account stops at 10.000).
 * The plan of each save belongs to Vitest (__tests__/{accruedInterest,assetTransactionWriteTx}.test.ts).
 *
 * Plants its own bond «BTP Alfa 4%» (EUR, no ISIN — the price typed in euro — 4% semi-annual, nominal
 * 1), account «Fenicottero Obbligazioni» and income category, names the category in the settings as
 * the dividends' and RESTORES the whole settings document it read; removes everything it and the
 * app created (the coupon the purchase schedules too).
 */

import { test, expect, type Page } from '@playwright/test';
import { pointAdminAtEmulator } from './emulator';

pointAdminAtEmulator();

const UID = 'test-user-1';
const BOND_ID = 'e2e-accrued-btp-alfa';
const BOND_NAME = 'BTP Alfa 4%';
const TICKER = 'BTPALFA';
const ACCOUNT_ID = 'e2e-accrued-fenicottero';
const ACCOUNT_NAME = 'Fenicottero Obbligazioni';
const INCOME_CATEGORY_ID = 'e2e-accrued-dividend-income';
const ROW_NOTE = `Rateo pagato — ${TICKER}`;
const LOCKED = 'Segue la sua operazione: si modifica da Patrimonio › Movimenti';
const ROW_LOCKED = 'Rateo di un’operazione del registro: importo e data li tiene l’operazione, in Patrimonio.';

test.describe.configure({ mode: 'serial' });
test.setTimeout(240_000);

async function admin() {
  const { initializeApp, getApps } = await import('firebase-admin/app');
  const { getFirestore } = await import('firebase-admin/firestore');
  const app = getApps()[0] ?? initializeApp({ projectId: process.env.GCLOUD_PROJECT });
  return getFirestore(app);
}

let savedSettings: FirebaseFirestore.DocumentData | undefined;
let plantedMeta = false;

async function accruedDividends(db: FirebaseFirestore.Firestore) {
  const rows = await db.collection('dividends').where('userId', '==', UID).where('assetId', '==', BOND_ID).get();
  return rows.docs.map((d) => ({ id: d.id, ...d.data() }) as { id: string; dividendType: string; netAmount: number; sourceTradeId?: string; paymentDate: FirebaseFirestore.Timestamp })
    .filter((d) => d.dividendType === 'accrued');
}

async function incomeRows(db: FirebaseFirestore.Firestore) {
  const rows = await db.collection('expenses').where('userId', '==', UID).where('categoryId', '==', INCOME_CATEGORY_ID).get();
  return rows.docs.map((d) => ({ id: d.id, ...d.data() }) as { id: string; amount: number; accruedOfTradeId?: string; linkedCashAssetId?: string; date: FirebaseFirestore.Timestamp });
}

async function remove(db: FirebaseFirestore.Firestore) {
  const trades = await db.collection('assetTransactions').where('userId', '==', UID).where('assetId', '==', BOND_ID).get();
  for (const trade of trades.docs) await trade.ref.delete();
  const dividends = await db.collection('dividends').where('userId', '==', UID).where('assetId', '==', BOND_ID).get();
  for (const dividend of dividends.docs) await dividend.ref.delete();
  for (const row of await incomeRows(db)) await db.collection('expenses').doc(row.id).delete();
  await db.collection('assets').doc(BOND_ID).delete();
  await db.collection('assets').doc(ACCOUNT_ID).delete();
  await db.collection('expenseCategories').doc(INCOME_CATEGORY_ID).delete();
}

test.beforeAll(async () => {
  const db = await admin();
  await remove(db);
  const settingsRef = db.collection('assetAllocationTargets').doc(UID);
  savedSettings = (await settingsRef.get()).data();
  const metaRef = db.collection('assetTransactionsMeta').doc(UID);
  const now = new Date();
  if (!(await metaRef.get()).exists) {
    plantedMeta = true;
    await metaRef.set({ userId: UID, migratedAt: now, baselineDate: new Date(2025, 0, 1), migratedAssetCount: 0, createdAt: now, updatedAt: now });
  }
  await db.collection('assets').doc(BOND_ID).set({
    userId: UID, ticker: TICKER, name: BOND_NAME, type: 'bond', assetClass: 'bonds', currency: 'EUR',
    quantity: 0, currentPrice: 1, isLiquid: true, autoUpdatePrice: false, taxRate: 12.5, allocationRole: 'tradable',
    bondDetails: {
      couponRate: 4, couponFrequency: 'semiannual', nominalValue: 1,
      issueDate: new Date('2025-03-01T12:00:00Z'), maturityDate: new Date('2030-03-01T12:00:00Z'),
    },
    createdAt: now, updatedAt: now, lastPriceUpdate: now,
  });
  await db.collection('assets').doc(ACCOUNT_ID).set({
    userId: UID, ticker: '', name: ACCOUNT_NAME, type: 'cash', assetClass: 'cash', currency: 'EUR',
    quantity: 20000, currentPrice: 1, isLiquid: true, autoUpdatePrice: false, createdAt: now, updatedAt: now, lastPriceUpdate: now,
  });
  await db.collection('expenseCategories').doc(INCOME_CATEGORY_ID).set({
    userId: UID, name: 'Cedole Alfa', type: 'income', subCategories: [], createdAt: now, updatedAt: now,
  });
  await settingsRef.set({ dividendIncomeCategoryId: INCOME_CATEGORY_ID }, { merge: true });
});

test.afterAll(async () => {
  const db = await admin();
  await remove(db);
  const settingsRef = db.collection('assetAllocationTargets').doc(UID);
  if (savedSettings) await settingsRef.set(savedSettings);
  else await settingsRef.delete();
  if (plantedMeta) await db.collection('assetTransactionsMeta').doc(UID).delete();
});

async function openPatrimonio(page: Page) {
  await page.goto('/dashboard/assets', { waitUntil: 'load' });
  const row = page.getByRole('row').filter({ hasText: BOND_NAME }).first();
  await expect(row).toBeVisible({ timeout: 90_000 });
  return row;
}

test('a bond bought with its rateo: the account pays it, Dividendi and Cashflow record it locked, the delete takes it away', async ({ page }) => {
  const db = await admin();

  // ── 1. A buy of 10.000 at 1 € with a rateo of 60 on «Fenicottero Obbligazioni» ──
  let row = await openPatrimonio(page);
  await row.getByRole('button', { name: `Registra operazione su ${BOND_NAME}` }).click();
  const dialog = page.getByRole('dialog');
  await dialog.locator('#trade-quantity').fill('10000');
  await dialog.locator('#trade-price').fill('1');
  await expect(dialog.getByLabel(/^Rateo pagato \(€\)/)).toBeVisible();
  await dialog.locator('#trade-accrued').fill('60');
  await dialog.getByRole('combobox', { name: 'Conto di regolamento' }).click();
  await page.getByRole('option', { name: ACCOUNT_NAME }).click();
  await expect(dialog.getByText('10.060,00 €')).toBeVisible();
  await dialog.getByRole('button', { name: 'Registra operazione' }).click();
  await expect(dialog).toBeHidden({ timeout: 60_000 });

  const [buy] = (await db.collection('assetTransactions').where('userId', '==', UID).where('assetId', '==', BOND_ID).get()).docs;
  expect(buy.data()).toMatchObject({ type: 'buy', quantity: 10000, accruedInterestEur: 60 });
  // Price + rateo leave the account once; the PMC stands on the price alone.
  expect((await db.collection('assets').doc(ACCOUNT_ID).get()).data()?.quantity).toBe(9940);
  expect((await db.collection('assets').doc(BOND_ID).get()).data()).toMatchObject({ averageCostEur: 1 });
  const records = await accruedDividends(db);
  expect(records).toEqual([expect.objectContaining({ id: `accrued_${buy.id}`, netAmount: -60, sourceTradeId: buy.id })]);
  const rows = await incomeRows(db);
  expect(rows).toEqual([expect.objectContaining({ id: `accrued_${buy.id}`, amount: -60, accruedOfTradeId: buy.id })]);
  expect(rows[0].linkedCashAssetId).toBeUndefined();
  const tradeMs = (buy.data().date as FirebaseFirestore.Timestamp).toMillis();
  expect([records[0].paymentDate.toMillis(), rows[0].date.toMillis()]).toEqual([tradeMs, tradeMs]);

  // ── 2. Dividendi: «Rateo pagato», negative, the trade's line in place of both actions ──
  await page.goto('/dashboard/cashflow?tab=dividends');
  const pagamenti = page.getByRole('region', { name: 'Pagamenti' });
  await expect(pagamenti).toBeVisible({ timeout: 90_000 });
  const record = pagamenti.getByRole('row').filter({ hasText: 'Rateo pagato' });
  await expect(record).toHaveCount(1);
  await expect(record).toContainText(/-60,00/);
  await expect(record.getByText(LOCKED)).toBeVisible();
  await expect(record.getByRole('button', { name: /^Modifica/ })).toHaveCount(0);
  await expect(record.getByRole('button', { name: /^Elimina/ })).toHaveCount(0);

  // ── 3. Tracciamento: the income row of −60, its «Modifica» and «Elimina» refused ──
  await page.goto('/dashboard/cashflow', { waitUntil: 'load' });
  const movimenti = page.getByRole('region', { name: 'Movimenti' });
  await movimenti.waitFor({ timeout: 60_000 });
  await movimenti.getByRole('tab', { name: 'Tabella' }).click();
  const table = movimenti.getByRole('table');
  // Money paid, not received (2026-12-02): «−60,00 €» in the table.
  await expect(table.getByRole('row').filter({ hasText: ROW_NOTE })).toContainText('−60,00');
  const edit = table.getByRole('button', { name: `Modifica ${ROW_NOTE} — ${ROW_LOCKED}` });
  await expect(edit).toBeDisabled();
  await expect(edit).toHaveAttribute('title', ROW_LOCKED);
  await expect(table.getByRole('button', { name: `Elimina ${ROW_NOTE} — Si elimina con la sua operazione, in Patrimonio` })).toBeDisabled();

  // ── 4. «Movimenti» names it; the trade deleted, its three effects leave with it ──
  row = await openPatrimonio(page);
  await row.getByRole('button', { name: `Movimenti di ${BOND_NAME}` }).click();
  const movements = page.getByRole('dialog', { name: 'Movimenti' });
  await expect(movements.getByText('Rateo pagato 60,00 €').first()).toBeVisible();
  await movements.getByRole('button', { name: 'Elimina operazione' }).first().click();
  await movements.getByRole('button', { name: /^Premi di nuovo per |^Di nuovo: / }).first().click();
  await expect.poll(async () => (await accruedDividends(db)).length, { timeout: 30_000 }).toBe(0);
  expect(await incomeRows(db)).toEqual([]);
  expect((await db.collection('assets').doc(ACCOUNT_ID).get()).data()?.quantity).toBe(20000);
});
