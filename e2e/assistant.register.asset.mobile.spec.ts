/**
 * Assistente › Registra at 390px: the asset card (DATI-17, doc/guide/assistente-registra.md).
 *
 * WHY IT EXISTS: what only a layout engine knows — the card of a property with its mortgage, a long
 * name and a long reason, stays inside `main`, and its buttons are thumb targets.
 *
 * The stream is ALWAYS faked (`e2e/assistantRegister.ts`); the card is never confirmed here.
 */

import { test, expect } from '@playwright/test';
import {
  assetBlock, card, expectDecoyUntouched, installFakeStream, openAssistant, plantFixture, removeFixture, resetFixture, send,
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

// E2. Seen red with a fixed min-width on the card.
test('the asset card fits the phone, and the targets are 44px', async ({ page }) => {
  test.setTimeout(120_000);
  await installFakeStream(
    page,
    () => `Ti propongo l'immobile con il suo mutuo.\n\n${assetBlock({
      kind: 'realestate', name: 'Appartamento al mare di Lungomare Settentrionale', amount: 250000,
      mortgage: { name: 'Mutuo Appartamento al mare di Lungomare Settentrionale', residualDebt: 90000, ratePct: 2.5 },
      reason: 'Né l\'immobile né il mutuo sono fra i tuoi conti e immobili: li creo entrambi, il mutuo collegato alla casa.',
    })}`,
  );
  await openAssistant(page);
  await send(page, 'aggiungi l\'appartamento al mare con il suo mutuo');

  const proposed = card(page, 'asset:0');
  const confirm = proposed.getByRole('button', { name: 'Conferma' });
  await expect(confirm).toBeEnabled({ timeout: 30_000 });
  await atRest(page);

  const cardBox = (await proposed.boundingBox())!;
  for (const target of [confirm, proposed.getByRole('button', { name: 'Ignora' })]) {
    const box = (await target.boundingBox())!;
    expect(box.height, 'a thumb target').toBeGreaterThanOrEqual(43.5);
    expect(box.x + box.width, 'inside the card').toBeLessThanOrEqual(cardBox.x + cardBox.width + 1);
  }

  // The repo's overflow guard, with the card on screen (as e2e/assistant.register.trade.mobile.spec.ts).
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
});
