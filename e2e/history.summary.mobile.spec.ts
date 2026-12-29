/**
 * Storico at 390 while its reads are on their way: the strip's figures are there, as text — the sections a cell
 * opens do not exist yet — and become buttons, with the same figures, when the reads land. Base account.
 *
 * Seen red with the summary stage's strip given its `onOpen` (buttons while held).
 */
import { test, expect } from '@playwright/test';
import { atRest } from './atRest';
import { dropStoricoSummary, holdReads } from './storicoSummary';

test.setTimeout(120_000);

test('the strip is read before it can be pressed, with the same figures', async ({ page }) => {
  await dropStoricoSummary('test-user-1');
  const release = await holdReads(page);
  await page.goto('/dashboard/history');
  const strip = page.getByRole('list', { name: 'Le cifre del verdetto' });
  await expect(strip).toBeVisible({ timeout: 60_000 });
  await expect(strip.getByRole('listitem')).toHaveCount(2);
  await expect(strip.getByRole('button')).toHaveCount(0);
  await atRest(strip);
  const held = await strip.innerText();
  expect(held).toMatch(/\d[\s ]*€/);
  const box = await strip.boundingBox();

  await release();
  await expect(strip.getByRole('button')).toHaveCount(2, { timeout: 60_000 });
  await atRest(page.locator('main'));
  // The accessible «, apre …» is `sr-only`, one pixel wide, but printed for `innerText`.
  expect((await strip.innerText()).replace(/\n?, apre [^\n]*/g, '')).toBe(held);
  expect(await strip.boundingBox()).toEqual(box);
});
