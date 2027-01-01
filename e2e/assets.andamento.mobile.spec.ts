/**
 * Patrimonio › Andamento at 390 (2026-11-29): THE tile is a list of rows that open in place — never
 * the table. A closed row prints two figures (the month and the YTD); an opened one shows its twelve
 * months in a 4 × 3 grid and the line; the strip under the verdict has two cells; nothing pushes the
 * page sideways and every target is at least 44 px. «Storico» opens a row as one titled block per
 * year (owner, 2026-11-29), every cell inside one.
 *
 * Seen red on 2026-11-29 with the grid of an opened row at 6 × 2 and a fixed width (it overflows).
 */

import { test, expect } from '@playwright/test';
import { HISTORY_ROW, openAndamentoHistory, plantAndamentoHistory, removeAndamentoHistory } from './andamentoHistoryFixture';
import { expectNoOverflow } from './tabletLayout';

test.setTimeout(120_000);
test.use({ contextOptions: { reducedMotion: 'reduce' } });

const TOUCH_FLOOR = 44;

test('the rows open inside THE tile, two figures closed, twelve months and the line open — 390', async ({ page }) => {
  await page.goto('/dashboard/assets?tab=andamento', { waitUntil: 'load' });
  const list = page.getByRole('list', { name: 'Strumenti, mese per mese' });
  await expect(list).toBeVisible({ timeout: 90_000 });
  await expect(page.getByRole('region', { name: /Matrice di Andamento/ })).toHaveCount(0);

  await expect(page.getByRole('list', { name: 'Le cifre del verdetto' }).getByRole('listitem')).toHaveCount(2);

  const bitcoin = list.locator('li[data-andamento-row="seed-btc"]');
  const toggle = bitcoin.getByRole('button').first();
  await expect(toggle).toHaveAttribute('aria-expanded', 'false');
  await expect(toggle.locator('[data-closed-figure]')).toHaveCount(2);
  await expect(toggle).toContainText('+2,0');

  await toggle.click();
  await expect(toggle).toHaveAttribute('aria-expanded', 'true');
  await expect(bitcoin.locator('[data-andamento-cell]')).toHaveCount(12);
  await expect(bitcoin.getByRole('img', { name: /Prezzo unitario di Bitcoin/ })).toBeVisible();

  await expectNoOverflow(page);

  const targets = [
    ...(await list.locator(':scope > li > button').all()),
    ...(await page.getByRole('radio').filter({ visible: true }).all()),
    page.getByRole('combobox', { name: 'Anno' }).filter({ visible: true }).first(),
  ];
  for (const target of targets) {
    const box = await target.boundingBox();
    expect(box, 'a target on screen').not.toBeNull();
    expect(box!.height, (await target.textContent()) ?? '').toBeGreaterThanOrEqual(TOUCH_FLOOR);
  }
});

test('«Storico» opens a row as one titled block per year, four columns each, nothing sideways — 390', async ({ page }) => {
  await page.goto('/dashboard/assets?tab=andamento&anno=storico', { waitUntil: 'load' });
  const list = page.getByRole('list', { name: 'Strumenti, mese per mese' });
  await expect(list).toBeVisible({ timeout: 90_000 });

  const bitcoin = list.locator('li[data-andamento-row="seed-btc"]');
  await bitcoin.getByRole('button').first().click();
  const blocks = bitcoin.locator('[data-andamento-year]');
  expect(await blocks.count()).toBeGreaterThanOrEqual(1);
  await expect(blocks.first()).toContainText(String(new Date(new Date().getFullYear(), new Date().getMonth() - 1, 1).getFullYear()));
  // At least the seed's two snapshots, and every cell inside a year's block.
  const cells = await bitcoin.locator('[data-andamento-cell]').count();
  expect(cells).toBeGreaterThanOrEqual(2);
  await expect(blocks.locator('[data-andamento-cell]')).toHaveCount(cells);

  await expectNoOverflow(page);
});

/** «Classi» below `desktop:`: rows that open, two figures closed, twelve cells and a line open. Seen red with the grid at 6 × 2 overflowing. */
test('«Classi»: a closed row shows two figures, opens to twelve cells and a line, nothing sideways — 390', async ({ page }) => {
  await page.goto('/dashboard/assets?tab=andamento', { waitUntil: 'load' });
  await page.getByRole('radio', { name: 'Classi' }).click({ timeout: 90_000 });
  const list = page.getByRole('list', { name: 'Classi, mese per mese' });
  await expect(list).toBeVisible();
  await expect(page.getByRole('region', { name: /Matrice delle classi/ })).toHaveCount(0);

  const first = list.locator('li[data-andamento-class-row]').first();
  const toggle = first.getByRole('button').first();
  await expect(toggle.locator('[data-closed-figure]')).toHaveCount(2);
  await toggle.click();
  await expect(toggle).toHaveAttribute('aria-expanded', 'true');
  await expect(first.locator('[data-andamento-cell]')).toHaveCount(12);
  await expect(first.getByRole('img', { name: /(Peso|Valore) di / })).toBeVisible();
  await expectNoOverflow(page);
});

/** The button names what it holds, and the «Migliore» cell opens it. Seen red on 2026-12-24 with `restLabel` dropped from the builder. */
test('«Il perché · il migliore e il peggiore» is closed, and the «Migliore» cell opens it — 390', async ({ page }) => {
  await page.goto('/dashboard/assets?tab=andamento', { waitUntil: 'load' });
  const perche = page.getByRole('button', { name: 'Il perché · il migliore e il peggiore' });
  await expect(perche).toHaveAttribute('aria-expanded', 'false', { timeout: 90_000 });
  await expect(page.getByText(/Il migliore: /)).toBeHidden();

  await page.getByRole('list', { name: 'Le cifre del verdetto' }).getByRole('button', { name: /^Migliore/ }).click();
  await expect(perche).toHaveAttribute('aria-expanded', 'true');
  await expect(page.getByText(/Il migliore: /)).toBeVisible();
});

/** The days on «Storico» in an opened row (owner, 2027-01-01): titled by the period, the squares under their months. Seen red with the row titled by its window. */
test.describe('The archive on «Storico» and on 2026 — 390', () => {
  test.beforeAll(plantAndamentoHistory);
  test.afterAll(removeAndamentoHistory);

  for (const { period, title, days } of [
    { period: 'storico', title: 'Storico', days: 64 },
    { period: '2026', title: '2026', days: 49 },
  ]) {
    test(`${title}: the opened row has its days, its switch and its title, nothing sideways`, async ({ page }) => {
      await openAndamentoHistory(page, period);
      const row = page.locator(`li[data-andamento-row="${HISTORY_ROW.alfa}"]`);
      await row.getByRole('button').first().click({ timeout: 90_000 });
      await expect(row.locator('[data-line-caption]')).toContainText('Mensile fino a ott 2026, giornaliero dal 12 nov 2026');
      await expect(row.locator('p', { hasText: new RegExp(`^${title}$`) }).last()).toBeVisible();
      await expect(row.locator('[data-day]')).toHaveCount(days);
      const choice = await row.getByRole('radio', { name: 'Mensile' }).boundingBox();
      expect(choice!.height).toBeGreaterThanOrEqual(TOUCH_FLOOR);
      await expectNoOverflow(page);
    });
  }
});
