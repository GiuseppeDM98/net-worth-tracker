/**
 * Patrimonio › Andamento at 1440 (2026-11-29) — what only a browser proves: the tab opened from the tab bar (no link in Strumenti since 2026-11-30)
 * lands on `?tab=andamento` with ONE panel in the DOM; the base seed's Bitcoin, 2%
 * lower in the previous month's own snapshot (scripts/seedEmulator.ts), reads «+2,0» in the current
 * month's column and the flat BTP «0,0»; the bank account is not listed; the house says it has no
 * market price; «Valore €» colours Bitcoin's gain net of the trades (owner, 2026-11-29); the matrix
 * scrolls inside its own region with the first column held; «Storico» ends on «Da sempre» and stays
 * in the URL across a reload, with the tab.
 *
 * Seen red on 2026-11-29 with `getInitialTab` always answering `'posizioni'`.
 */

import { test, expect, type Locator, type Page } from '@playwright/test';
import { removeDailyArchive, seedDailyArchive } from './dailyArchiveFixture';

test.setTimeout(120_000);

/** The seed dates its snapshots on the machine's month: the current month's column is that one. */
const CURRENT_MONTH = new Date().getMonth() + 1;

function matrixOf(page: Page): Locator {
  return page.getByRole('region', { name: /Matrice di Andamento/ });
}

/** The row of the matrix whose name button reads `name`. */
function rowOf(matrix: Locator, name: string): Locator {
  return matrix.locator('tbody tr').filter({ has: matrix.page().getByRole('button', { name: new RegExp(`^${name}`) }) });
}

/** The block of the month `month` in a row (the twelve `td > span` after the name). */
function cellOf(row: Locator, month: number): Locator {
  return row.locator('td > span').nth(month - 1);
}

test('Andamento from the tab bar: the month, the two measures, the scroll and the reload — 1440', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/dashboard/assets', { waitUntil: 'load' });
  // The way in is the tab bar (the link in Strumenti was withdrawn on 2026-11-30, the owner).
  await page.getByRole('tab', { name: /Andamento/ }).click({ timeout: 90_000 });

  await expect(page).toHaveURL(/\?tab=andamento/);
  await expect(page.getByRole('tab', { name: /Andamento/ })).toHaveAttribute('aria-selected', 'true');
  const matrix = matrixOf(page);
  await expect(matrix).toBeVisible({ timeout: 60_000 });
  await expect(page.locator('[role="tabpanel"]')).toHaveCount(1);

  // «Prezzo %»: Bitcoin up 2%, the BTP flat, the account not listed, the house a sentence.
  await expect(cellOf(rowOf(matrix, 'Bitcoin'), CURRENT_MONTH)).toHaveText('+2,0');
  await expect(cellOf(rowOf(matrix, 'BTP Valore 2030'), CURRENT_MONTH)).toHaveText('0,0');
  await expect(matrix.getByRole('button', { name: /^Bitcoin/ })).toBeVisible();
  await expect(matrix.getByRole('button', { name: /^Conto Corrente/ })).toHaveCount(0);
  await expect(rowOf(matrix, 'Abitazione principale')).toContainText('Senza prezzo di mercato');

  // The region scrolls inside its wrapper, and the instrument column stays where it was.
  const nameCell = rowOf(matrix, 'Bitcoin').locator('th');
  const before = (await nameCell.boundingBox())!.x;
  const scroll = await matrix.evaluate((el) => {
    const room = el.scrollWidth - el.clientWidth;
    el.scrollLeft = room;
    return { room, left: el.scrollLeft };
  });
  expect(scroll.room, 'the matrix is wider than its region').toBeGreaterThan(0);
  expect(scroll.left).toBeGreaterThan(0);
  await expect.poll(async () => Math.round((await nameCell.boundingBox())!.x)).toBe(Math.round(before));
  await matrix.evaluate((el) => {
    el.scrollLeft = 0;
  });

  // «Valore €»: the gain net of the month's trades, on the heat scale like the price.
  await page.getByRole('radio', { name: 'Valore €' }).click();
  const bitcoinValue = cellOf(rowOf(matrix, 'Bitcoin'), CURRENT_MONTH);
  await expect(bitcoinValue).toHaveText(/^\+/);
  // The sentence first: until the trades are read the change is gross, and its cell plain by design.
  await expect(page.getByText(/Al netto di acquisti e vendite/)).toBeVisible();
  expect(await bitcoinValue.evaluate((el) => (el as HTMLElement).style.backgroundColor)).not.toBe('');

  // «Storico»: every month with a snapshot, the end column «Da sempre», the choice in the URL.
  await page.getByRole('combobox', { name: 'Anno' }).filter({ visible: true }).first().click();
  await page.getByRole('option', { name: 'Storico' }).click();
  await expect(page).toHaveURL(/[?&]anno=storico/);
  await expect(matrix.getByRole('columnheader', { name: /^Da sempre/ })).toBeVisible();

  await page.reload({ waitUntil: 'load' });
  await expect(page).toHaveURL(/\?tab=andamento&anno=storico/);
  await expect(matrixOf(page).getByRole('columnheader', { name: /^Da sempre/ })).toBeVisible({ timeout: 60_000 });
});

/**
 * The seeded pension fund (`scripts/seedPensionE2E.mts`: 28.000 → 28.150 in February with no
 * contribution, a July jump of exactly the 821,01 € recorded that month) read net of its contributions:
 * a percent in February, «valore non aggiornato» in July; Strumenti has no «Andamento» link.
 * Seen red with the contributions never read by the tab.
 */
test('the pension fund is read net of its contributions, and Strumenti has no link — 1440', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/dashboard/assets', { waitUntil: 'load' });
  await expect(page.locator('section#strumenti').getByRole('button', { name: 'Andamento', exact: true })).toHaveCount(0, { timeout: 90_000 });

  await page.goto('/dashboard/assets?tab=andamento&anno=2026', { waitUntil: 'load' });
  const matrix = matrixOf(page);
  await expect(matrix).toBeVisible({ timeout: 90_000 });
  const fund = rowOf(matrix, 'Fondo Pensione E2E');
  await expect(cellOf(fund, 2)).toHaveText('+0,5', { timeout: 30_000 });
  await expect(cellOf(fund, 7)).toContainText('valore non aggiornato');
});

/**
 * «Classi» at 1440: the seeded classes, a «→» in the YTD, nothing coloured; then 25 daily rows
 * planted through the emulator's REST (the client SDK reads the archive, `page.route` cannot stub it) make
 * the selected instrument's line daily. Seen red with `chooseLine` always monthly.
 */
test.describe('Classi and the daily line — 1440', () => {
  test.afterAll(async () => {
    await removeDailyArchive();
  });

  test('«Classi» is neutral, and 25 planted days make the line daily', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/dashboard/assets?tab=andamento', { waitUntil: 'load' });
    await page.getByRole('radio', { name: 'Classi' }).click({ timeout: 90_000 });
    const classes = page.getByRole('region', { name: /Matrice delle classi/ });
    await expect(classes).toBeVisible();
    await expect(classes.locator('[data-class-end]').filter({ hasText: '→' }).first()).toBeVisible();
    const coloured = await classes.evaluate((el) =>
      [...el.querySelectorAll<HTMLElement>('*')].filter((node) => node.style.backgroundColor !== '' || /text-positive|text-destructive/.test(node.className.toString())).length,
    );
    expect(coloured, 'no cell with a fill or a metric colour').toBe(0);

    await page.getByRole('radio', { name: 'Strumenti' }).click();
    await seedDailyArchive();
    await page.reload({ waitUntil: 'load' });
    await expect(page.locator('[data-line-caption]')).toContainText('Giornaliero dal', { timeout: 60_000 });
  });
});
