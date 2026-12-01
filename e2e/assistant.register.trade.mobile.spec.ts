/**
 * Assistente › Registra at 390px: the trade card (2026-11-30, doc/guide/assistente-registra.md).
 *
 * WHY IT EXISTS: what only a layout engine knows — the card, with its price field open (a price said
 * in another currency than the instrument's), stays inside `main`, and its button and field are
 * thumb targets.
 *
 * The stream is ALWAYS faked and the quote and the rate are routed (`e2e/assistantRegister.ts`).
 */

import { test, expect } from '@playwright/test';
import {
  ACCOUNT_ID, ALFA_ID, card, expectDecoyUntouched, installFakeStream, openAssistant, plantFixture, removeFixture,
  resetFixture, routeQuotesAndRates, send, tradeBlock,
} from './assistantRegister';
import { atRest } from './atRest';

test.beforeAll(async () => {
  await plantFixture();
});
test.beforeEach(async () => {
  await resetFixture();
});
test.afterAll(async () => {
  await expectDecoyUntouched();
  await removeFixture();
});

// E3. Seen red with the card's head row without `min-w-0` and the long name unbroken.
test('the trade card and its price field fit the phone, and the targets are 44px', async ({ page }) => {
  test.setTimeout(120_000);
  await routeQuotesAndRates(page);
  await installFakeStream(
    page,
    () => `Ti propongo questo acquisto.\n\n${tradeBlock({ kind: 'buy', assetId: ALFA_ID, quantity: 4, pricePerUnit: 55, priceCurrency: 'USD', accountId: ACCOUNT_ID, note: 'Ordine al meglio del mattino sul mercato telematico azionario' })}`,
  );
  await openAssistant(page);
  await send(page, 'ho comprato 4 Alfa a 55 dollari');

  const proposed = card(page, 'trade:0');
  const field = proposed.getByLabel('Prezzo per unità in EUR');
  await expect(field).toBeVisible({ timeout: 30_000 });
  await atRest(page);

  const cardBox = (await proposed.boundingBox())!;
  for (const target of [proposed.getByRole('button', { name: 'Conferma' }), proposed.getByRole('button', { name: 'Ignora' }), field]) {
    const box = (await target.boundingBox())!;
    expect(box.height, 'a thumb target').toBeGreaterThanOrEqual(43.5);
    expect(box.x + box.width, 'inside the card').toBeLessThanOrEqual(cardBox.x + cardBox.width + 1);
  }

  // The repo's overflow guard, with the card on screen (as e2e/assistant.register.mobile.spec.ts).
  const measurement = await page.evaluate(() => {
    const main = document.querySelector('main');
    if (!main) throw new Error('no <main> in the dashboard shell');
    const limit = main.getBoundingClientRect().left + main.clientWidth;
    const offenders = Array.from(main.querySelectorAll('*'))
      .filter((el) => !el.closest('.sr-only') && !el.closest('.overflow-x-auto'))
      .filter((el) => {
        const rect = el.getBoundingClientRect();
        return (rect.width > 0 || rect.height > 0) && rect.right > limit + 1;
      })
      .map((el) => `<${el.tagName.toLowerCase()} class="${el.getAttribute('class') ?? ''}">`)
      .slice(0, 5);
    return { scrollWidth: main.scrollWidth, clientWidth: main.clientWidth, offenders };
  });
  expect(measurement.offenders, `elements past the right edge of main (${measurement.clientWidth}px)`).toEqual([]);
  expect(measurement.scrollWidth).toBe(measurement.clientWidth);

  await field.fill('50');
  await expect(proposed.getByRole('button', { name: 'Conferma' })).toBeEnabled();
});
