/**
 * Analisi's summary stage on the two tablet widths (the projects `tablet` and `tablet-landscape`, on the base account:
 * they ignore `analisi.`, hence this file's name): the answer sits where the page leaves it — both columns at 768, the
 * left one in landscape with the placeholders in ONE card on its right, each on a row of its own — and nothing moves
 * when the rows land (2026-12-29).
 *
 * Seen red with `PLACEHOLDER_COLUMN_CLASS` dropped (landscape: two placeholders side by side and a hole).
 */
import { test, expect } from '@playwright/test';
import { atRest } from './atRest';
import { classificaOf, dropAnalisiSummary, expectHeldFirstScreen, holdReads, waitOf } from './analisiSummary';

test.setTimeout(120_000);

test('the answer keeps its place from the server’s figures to the page', async ({ page }) => {
  await dropAnalisiSummary('test-user-1');
  const release = await holdReads(page);
  await page.goto('/dashboard/analisi');
  await expectHeldFirstScreen(page);
  const classifica = classificaOf(page);
  await atRest(classifica);
  const held = (await classifica.boundingBox())!;
  const placeholders = (await waitOf(page).boundingBox())!;

  if (page.viewportSize()!.width === 1024) {
    expect(placeholders.x).toBeGreaterThan(held.x + held.width);
    const lefts = await waitOf(page).locator('[data-tile]').evaluateAll((tiles) => tiles.map((tile) => Math.round(tile.getBoundingClientRect().left)));
    expect(lefts).toHaveLength(3);
    expect(new Set(lefts).size).toBe(1);
  } else {
    expect(placeholders.y).toBeGreaterThan(held.y + held.height);
  }

  await release();
  await expect(waitOf(page)).toHaveCount(0, { timeout: 60_000 });
  await atRest(page.locator('main'));
  const settled = (await classifica.boundingBox())!;
  expect([settled.x, settled.y, settled.width]).toEqual([held.x, held.y, held.width]);
});
