/**
 * Assistente › Registra: a property with its mortgage proposed as an ```asset-proposal card (DATI-17,
 * doc/guide/assistente-registra.md § Conti, immobili, fondi pensione e prestiti), at 1440 on the base account.
 *
 * WHY IT EXISTS: what only the real documents prove — «Conferma» creates the property FIRST and then
 * the loan that finances it (`financedAssetId`), so Patrimonio lists the property and the loan as
 * «mutuo su Casa Beta»; a reload on `?thread=` reads the outcome back from the message.
 *
 * The stream is ALWAYS faked (`e2e/assistantRegister.ts`): no request reaches the model. A card creates
 * its assets with a new id at every run, so `removeCreatedAssets` clears them before each test and at the end.
 */

import { test, expect } from '@playwright/test';
import {
  THREAD_ID, admin, assetBlock, card, expectDecoyUntouched, installFakeStream, openAssistant, outcomeSaved, plantFixture,
  removeCreatedAssets, removeFixture, resetFixture, send, UID,
} from './assistantRegister';

const HOUSE = 'Casa Beta';
const LOAN = 'Mutuo Casa Beta';

test.beforeAll(async () => {
  await plantFixture();
});
test.beforeEach(async () => {
  await resetFixture();
  await removeCreatedAssets([HOUSE, LOAN]);
});
test.afterAll(async () => {
  await removeCreatedAssets([HOUSE, LOAN]);
  await resetFixture();
  await expectDecoyUntouched();
  await removeFixture();
});

async function assetNamed(name: string) {
  const db = await admin();
  const snap = await db.collection('assets').where('userId', '==', UID).get();
  return snap.docs.filter((doc) => doc.data().name === name);
}

// E1. Seen red with the mortgage written without `financedAssetId` (the row reads «prestito», never «mutuo su Casa Beta»).
test('a property with its mortgage: «Conferma» creates both, Patrimonio lists the property and its mortgage, a reload reads «creato»', async ({ page }) => {
  test.setTimeout(180_000);
  await installFakeStream(
    page,
    () => `Ti propongo l'immobile con il suo mutuo.\n\n${assetBlock({
      kind: 'realestate', name: HOUSE, amount: 300000, isPrimaryResidence: true,
      mortgage: { name: LOAN, residualDebt: 120000, ratePct: 3 },
    })}`,
  );
  await openAssistant(page);
  await send(page, 'aggiungi la casa Beta, vale 300.000 euro, mutuo residuo 120.000 al 3%');

  const proposed = card(page, 'asset:0');
  await expect(proposed).toContainText(`Immobile · ${HOUSE}`);
  const confirm = proposed.getByRole('button', { name: 'Conferma' });
  await expect(confirm).toBeEnabled({ timeout: 30_000 });
  const saved = outcomeSaved(page);
  await confirm.click();
  await expect(proposed.getByText('creato', { exact: true })).toBeVisible({ timeout: 30_000 });
  expect((await saved).ok()).toBe(true);

  const [house] = await assetNamed(HOUSE);
  const loans = await assetNamed(LOAN);
  expect(house.data()).toMatchObject({ type: 'realestate', quantity: 300000, isPrimaryResidence: true });
  expect(loans).toHaveLength(1);
  expect(loans[0].data()).toMatchObject({ type: 'loan', quantity: 120000, financedAssetId: house.id });

  // The card's caches: Patrimonio, opened in the same session, already holds both.
  await proposed.getByRole('link', { name: 'apri in Patrimonio' }).click();
  await page.waitForURL(/\/dashboard\/assets/, { timeout: 60_000 });
  // The «Mutuo» tile waits for the first linked instalment (app/dashboard/assets/page.tsx): a loan just created has
  // none, so the link is proven by the loan's row in Strumenti (owner's choice, 2026-12-01).
  await expect(page.getByRole('row').filter({ hasText: HOUSE }).first()).toBeVisible({ timeout: 90_000 });
  await expect(page.getByRole('rowheader', { name: new RegExp(`^${LOAN} mutuo su ${HOUSE} · TAN 3%$`) })).toBeVisible();

  // A reload on the thread: the outcome is read back from the message, never the buttons.
  await openAssistant(page, `?thread=${THREAD_ID}`);
  const reloaded = card(page, 'asset:0');
  await expect(reloaded.getByText('creato', { exact: true })).toBeVisible({ timeout: 60_000 });
  await expect(reloaded.getByRole('button')).toHaveCount(0);
  // Once: the reload created nothing more.
  expect(await assetNamed(HOUSE)).toHaveLength(1);
  expect(await assetNamed(LOAN)).toHaveLength(1);
});
