/**
 * The yearly budget review's invite at 390, on the base account (2026-12-17,
 * doc/guide/revisione-budget.md § Gli inviti).
 *
 * WHY IT EXISTS: what only a layout engine knows on a phone — the tile is never on Cashflow › Budget's first
 * screen (The First-Screen Rule: it sits after the rest, not among the sections), scrolled to it crosses no edge
 * and its two buttons are thumb targets; a tap on «Inizia la revisione» sends the one request; the review's cards
 * do not push the Assistente sideways.
 *
 * Clock, plant and fake stream of e2e/assistant.budget-review.spec.ts (its first test). Mutation seen red (2026-12-17): the
 * tile moved before the tab's sections, onto the first screen.
 */

import { test, expect, type Page } from '@playwright/test';
import {
  card, installFakeStream, plantFixture, plantReviewBudgets, removeFixture, removeReviewBudgets, resetFixture, reviewAnswer,
} from './assistantRegister';
import { atRest } from './atRest';

const IN_WINDOW = new Date('2026-01-15T12:00:00+01:00');

test.beforeAll(async () => {
  await plantFixture();
});
test.beforeEach(async () => {
  await resetFixture();
  await plantReviewBudgets();
});
test.afterEach(async () => {
  await removeReviewBudgets();
});
test.afterAll(async () => {
  await removeFixture();
});

/** The repo's overflow guard (as e2e/assistant.register.mobile.spec.ts): every box inside `main`'s right edge. */
async function overflowOffenders(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const main = document.querySelector('main');
    if (!main) throw new Error('no <main> in the dashboard shell');
    const limit = main.getBoundingClientRect().left + main.clientWidth;
    return Array.from(main.querySelectorAll('*'))
      .filter((el) => !el.closest('.sr-only') && !el.closest('.overflow-x-auto'))
      .filter((el) => {
        const rect = el.getBoundingClientRect();
        return (rect.width > 0 || rect.height > 0) && rect.right > limit + 1;
      })
      .map((el) => `${el.tagName.toLowerCase()}.${String(el.className).slice(0, 60)}`);
  });
}

test('off the first screen, inside the edges, thumb targets; a tap sends the one request', async ({ page }) => {
  test.setTimeout(180_000);
  await page.clock.setFixedTime(IN_WINDOW);
  const recorder = await installFakeStream(page, () => reviewAnswer());
  await page.goto('/dashboard/cashflow?tab=budget');
  const tile = page.getByRole('region', { name: 'Revisione dei budget' });
  await expect(tile).toBeAttached({ timeout: 60_000 });
  await atRest(page);
  await expect(tile, 'the first screen holds no invite').not.toBeInViewport();

  await tile.scrollIntoViewIfNeeded();
  await atRest(page);
  for (const name of ['Inizia la revisione', 'Non ora']) {
    const box = (await tile.getByRole(name === 'Non ora' ? 'button' : 'link', { name }).boundingBox())!;
    expect(box.height, `«${name}» is a thumb target`).toBeGreaterThanOrEqual(43.5);
  }
  const offenders = await overflowOffenders(page);
  expect(offenders, offenders.join(' | ')).toHaveLength(0);

  await tile.getByRole('link', { name: 'Inizia la revisione' }).click();
  await expect(card(page, 'budget:1')).toBeVisible({ timeout: 60_000 });
  expect(recorder.requests).toHaveLength(1);
  expect(recorder.requests[0].route?.intent).toBe('budget_review');
  await atRest(page);
  const afterCards = await overflowOffenders(page);
  expect(afterCards, afterCards.join(' | ')).toHaveLength(0);
});
