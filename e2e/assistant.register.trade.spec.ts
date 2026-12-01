/**
 * Assistente › Registra: a purchase proposed as a ```trade-proposal card (2026-11-30,
 * doc/guide/assistente-registra.md § Operazioni sui titoli), at 1440 on the base account.
 *
 * WHY IT EXISTS: what only the real routes and documents prove — «Conferma» posts the trade through
 * the server's use case (the position derived from the ledger, the account moved), the card's
 * caches show it in Patrimonio's «Movimenti», a reload on `?thread=` reads the outcome back; and a
 * NEW instrument is created EMPTY, then bought once, never created with the bought quantity.
 *
 * The stream is ALWAYS faked and the quote and the rate are routed (`e2e/assistantRegister.ts`): no
 * request reaches the model, Yahoo or Frankfurter.
 */

import { test, expect } from '@playwright/test';
import {
  ACCOUNT_ID, ACCOUNT_START, ALFA_ID, ALFA_START, THREAD_ID, admin, card, createdInstruments, expectDecoyUntouched,
  installFakeStream, openAssistant, plantFixture, quantityOf, removeFixture, resetFixture, routeQuotesAndRates, send,
  outcomeSaved, tradeBlock, writtenTrades,
} from './assistantRegister';

test.beforeAll(async () => {
  await plantFixture();
});
test.beforeEach(async () => {
  await resetFixture();
});
test.afterAll(async () => {
  await resetFixture();
  await expectDecoyUntouched();
  await removeFixture();
});

// E1. Seen red with the card not invalidating the trade caches (the row kept the 10 units it was read with).
test('a buy on a held instrument: «Conferma» posts the trade, Movimenti shows it, the account moved, a reload reads «registrata»', async ({ page }) => {
  test.setTimeout(180_000);
  await routeQuotesAndRates(page);
  await installFakeStream(
    page,
    () => `Ti propongo questo acquisto.\n\n${tradeBlock({ kind: 'buy', assetId: ALFA_ID, quantity: 4, pricePerUnit: 50, accountId: ACCOUNT_ID })}`,
  );
  await openAssistant(page);
  await send(page, 'ho comprato 4 azioni Alfa a 50 euro dal conto principale');

  const proposed = card(page, 'trade:0');
  await expect(proposed).toContainText('Acquisto · Azione Alfa');
  await expect(proposed).toContainText(/Totale\s200,00\sEUR/);
  const saved = outcomeSaved(page);
  await proposed.getByRole('button', { name: 'Conferma' }).click();
  await expect(proposed.getByText('registrata')).toBeVisible({ timeout: 30_000 });
  expect((await saved).ok()).toBe(true);

  const db = await admin();
  const trades = await writtenTrades(db);
  expect(trades).toHaveLength(1);
  expect(trades[0].data()).toMatchObject({ assetId: ALFA_ID, type: 'buy', quantity: 4, linkedCashAssetId: ACCOUNT_ID });
  expect(await quantityOf(db, ALFA_ID)).toBeCloseTo(ALFA_START + 4, 6);
  expect(await quantityOf(db, ACCOUNT_ID)).toBeCloseTo(ACCOUNT_START - 200, 2);

  // The card's own caches: Patrimonio, opened in the same session, already holds the trade.
  await proposed.getByRole('link', { name: 'apri in Patrimonio' }).click();
  await page.waitForURL(/\/dashboard\/assets/, { timeout: 60_000 });
  const row = page.getByRole('row').filter({ hasText: 'Azione Alfa' }).first();
  await expect(row).toBeVisible({ timeout: 90_000 });
  // The value the cache shows: 14 units at 50, never the 10 the Assistente's read held before.
  await expect(row).toContainText('700,00');
  await row.getByRole('button', { name: 'Movimenti di Azione Alfa' }).click();
  await expect(page.getByRole('dialog', { name: 'Movimenti' })).toContainText(/200,00/, { timeout: 30_000 });

  // A reload on the thread: the outcome is read back from the message, never the buttons.
  await openAssistant(page, `?thread=${THREAD_ID}`);
  const reloaded = card(page, 'trade:0');
  await expect(reloaded.getByText('registrata')).toBeVisible({ timeout: 60_000 });
  await expect(reloaded.getByRole('button')).toHaveCount(0);
});

// E2. Seen red with the trade posted twice. The spec's mutation (`createAsset` with the bought quantity) leaves no
// trace: the use case rewrites the quantity from a full replay of the ledger.
test('a new instrument: the quote is routed, «Conferma» creates it empty and buys it once', async ({ page }) => {
  test.setTimeout(180_000);
  await routeQuotesAndRates(page, { 'E2EDELTA.MI': { price: 21, currency: 'EUR' } });
  await installFakeStream(
    page,
    () => `Azione Delta non è fra i tuoi strumenti: la creo.\n\n${tradeBlock({
      kind: 'buy', newInstrument: { type: 'stock', ticker: 'E2EDELTA.MI', name: 'Azione Delta', currency: 'EUR' },
      quantity: 3, pricePerUnit: 20, accountId: ACCOUNT_ID, reason: 'Azione Delta non è nel blocco STRUMENTI.',
    })}`,
  );
  await openAssistant(page);
  await send(page, 'ho comprato 3 azioni Delta a 20 euro');

  const proposed = card(page, 'trade:0');
  await expect(proposed).toContainText('Nuovo strumento · Azione');
  const confirm = proposed.getByRole('button', { name: 'Conferma' });
  await expect(confirm).toBeEnabled({ timeout: 30_000 });
  const saved = outcomeSaved(page);
  await confirm.click();
  await expect(proposed.getByText('registrata')).toBeVisible({ timeout: 30_000 });
  expect((await saved).ok()).toBe(true);

  const db = await admin();
  const created = await createdInstruments(db);
  expect(created).toHaveLength(1);
  expect(created[0].data()).toMatchObject({ ticker: 'E2EDELTA.MI', name: 'Azione Delta', currency: 'EUR', quantity: 3 });
  const trades = await writtenTrades(db);
  expect(trades).toHaveLength(1);
  expect(trades[0].data()).toMatchObject({ assetId: created[0].id, type: 'buy', quantity: 3 });

  await page.goto('/dashboard/assets', { waitUntil: 'load' });
  await expect(page.getByRole('row').filter({ hasText: 'Azione Delta' }).first()).toBeVisible({ timeout: 90_000 });
});
