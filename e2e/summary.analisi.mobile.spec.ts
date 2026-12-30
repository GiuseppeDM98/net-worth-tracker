/**
 * Analisi at 390 while its reads are on their way: the strip's figures are there, as text — the rows a cell opens
 * do not exist yet — and become buttons, with the same figures, when the rows land (2026-12-29).
 *
 * Seen red with the summary stage's strip given its `onOpen` (buttons while held).
 */
import { test, expect } from '@playwright/test';
import { atRest } from './atRest';
import { dropAnalisiSummary, expectHeldFirstScreen, holdReads, verdictOf } from './analisiSummary';

test.setTimeout(120_000);
test.beforeEach(() => dropAnalisiSummary());

test('the strip is read before it can be pressed, with the same figures, and «Il perché» stays open', async ({ page }) => {
  const release = await holdReads(page);
  await page.goto('/dashboard/analisi');
  await expectHeldFirstScreen(page);
  const strip = page.getByRole('list', { name: 'Le cifre del verdetto' });
  await expect(strip.getByRole('listitem')).toHaveCount(2);
  await expect(strip.getByRole('button')).toHaveCount(0);
  const perche = verdictOf(page).getByRole('button', { name: /^Il perché/ });
  await perche.click();
  await expect(perche).toHaveAttribute('aria-expanded', 'true');
  await atRest(strip);
  const held = await strip.innerText();
  expect(held).toMatch(/2000[\s ]*€[\s\S]*1220[\s ]*€/);
  const box = await strip.boundingBox();

  await release();
  await expect(strip.getByRole('button')).toHaveCount(2, { timeout: 60_000 });
  await atRest(page.locator('main'));
  // The accessible «, apre …» is `sr-only`, one pixel wide, but printed for `innerText`.
  expect((await strip.innerText()).replace(/\n?, apre [^\n]*/g, '')).toBe(held);
  expect(await strip.boundingBox()).toEqual(box);
  await expect(perche).toHaveAttribute('aria-expanded', 'true');
});
