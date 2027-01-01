/**
 * Patrimonio › Andamento on a tablet (2026-11-29), at 768 and 1024 × 768 (the project runs both):
 * the list of rows that open, as at 390 — no table below `desktop:` — and the 4 × 3 grid of an
 * opened row stays inside `main`.
 *
 * Seen red on 2026-11-29 with the grid of an opened row at a fixed width.
 */

import { test, expect } from '@playwright/test';
import { HISTORY_ROW, openAndamentoHistory, plantAndamentoHistory, removeAndamentoHistory } from './andamentoHistoryFixture';
import { expectNoOverflow, isLandscape } from './tabletLayout';

test.setTimeout(120_000);
test.use({ contextOptions: { reducedMotion: 'reduce' } });

test('the list of rows that open, the twelve months in a 4 × 3 grid, nothing sideways', async ({ page }) => {
  await page.goto('/dashboard/assets?tab=andamento', { waitUntil: 'load' });
  const list = page.getByRole('list', { name: 'Strumenti, mese per mese' });
  await expect(list, isLandscape(page) ? 'landscape' : '768').toBeVisible({ timeout: 90_000 });
  await expect(page.getByRole('region', { name: /Matrice di Andamento/ })).toHaveCount(0);

  const toggle = list.locator('li[data-andamento-row="seed-btc"]').getByRole('button').first();
  await toggle.click();
  const cells = list.locator('li[data-andamento-row="seed-btc"] [data-andamento-cell]');
  await expect(cells).toHaveCount(12);
  // Four columns: the first and the fifth month start a row each.
  const [first, fifth] = await Promise.all([cells.nth(0).boundingBox(), cells.nth(4).boundingBox()]);
  expect(Math.round(fifth!.x)).toBe(Math.round(first!.x));
  expect(fifth!.y).toBeGreaterThan(first!.y);

  await expectNoOverflow(page);
});

/** «Classi» on a tablet: the list of rows, no table; an opened row stays inside `main`. Seen red with the grid at a fixed width. */
test('«Classi»: the list of rows, no table, an opened row with nothing sideways', async ({ page }) => {
  await page.goto('/dashboard/assets?tab=andamento', { waitUntil: 'load' });
  await page.getByRole('radio', { name: 'Classi' }).click({ timeout: 90_000 });
  const list = page.getByRole('list', { name: 'Classi, mese per mese' });
  await expect(list, isLandscape(page) ? 'landscape' : '768').toBeVisible();
  await expect(page.getByRole('region', { name: /Matrice delle classi/ })).toHaveCount(0);

  const first = list.locator('li[data-andamento-class-row]').first();
  await first.getByRole('button').first().click();
  await expect(first.locator('[data-andamento-cell]')).toHaveCount(12);
  await expectNoOverflow(page);
});

/** The days on «Storico» on a tablet, in an opened row (owner, 2027-01-01). Seen red with the squares built for the current year only. */
test.describe('The archive on «Storico» — tablet', () => {
  test.beforeAll(plantAndamentoHistory);
  test.afterAll(removeAndamentoHistory);

  test('the opened row joins months and days, with the squares and the switch, nothing sideways', async ({ page }) => {
    await openAndamentoHistory(page, 'storico');
    const row = page.locator(`li[data-andamento-row="${HISTORY_ROW.alfa}"]`);
    await row.getByRole('button').first().click({ timeout: 90_000 });
    await expect(row.locator('[data-line-caption]')).toContainText('Mensile fino a ott 2026, giornaliero dal 12 nov 2026');
    await expect(row.locator('[data-day]')).toHaveCount(64);
    await expect(row.getByRole('radio', { name: 'Giornaliero' })).toHaveAttribute('aria-checked', 'true');
    await expectNoOverflow(page);
  });
});
