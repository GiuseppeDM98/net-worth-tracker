/**
 * Storico's summary stage on the two tablet widths (the projects `tablet` and `landscape`): the answer sits where
 * the page leaves it — both columns at 768, the left one in landscape with the placeholders on its right, inside
 * ONE card with a hairline between them — and nothing moves when the reads land (2026-12-29).
 *
 * Seen red with `PLACEHOLDER_GROUP_CLASS` dropped (landscape: no hairline between two placeholders).
 */
import { test, expect } from '@playwright/test';
import { atRest } from './atRest';
import { dropStoricoSummary, holdReads } from './storicoSummary';

test.setTimeout(120_000);

test('the answer keeps its place from the server’s figures to the page', async ({ page }) => {
  await dropStoricoSummary('test-user-1');
  const release = await holdReads(page);
  await page.goto('/dashboard/history');
  const evoluzione = page.getByRole('region', { name: 'Evoluzione del patrimonio' });
  await expect(evoluzione.locator('.recharts-area-curve').first()).toBeVisible({ timeout: 60_000 });
  await atRest(evoluzione);
  const wait = page.locator('main').getByRole('status', { name: 'Caricamento' });
  const held = (await evoluzione.boundingBox())!;
  const placeholders = (await wait.boundingBox())!;

  if (page.viewportSize()!.width === 1024) {
    expect(placeholders.x).toBeGreaterThan(held.x + held.width);
    const edges = await wait.locator('[data-tile]').evaluateAll((tiles) => tiles.map((tile) => [getComputedStyle(tile).borderTopWidth, getComputedStyle(tile.parentElement!).borderTopWidth, getComputedStyle(tile.parentElement!).borderBottomWidth]));
    expect(edges.map(([own]) => own)).toEqual(['0px', '0px']);
    // One line between the two, whichever side of the pair `divide-y` draws it on.
    expect(edges.flatMap(([, top, bottom]) => [top, bottom]).filter((width) => width !== '0px')).toHaveLength(1);
  } else {
    expect(placeholders.y).toBeGreaterThan(held.y + held.height);
  }

  await release();
  await expect(wait).toHaveCount(0, { timeout: 60_000 });
  await atRest(page.locator('main'));
  const settled = (await evoluzione.boundingBox())!;
  expect([settled.x, settled.y, settled.width]).toEqual([held.x, held.y, held.width]);
});
