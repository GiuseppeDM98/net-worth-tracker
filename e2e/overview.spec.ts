/**
 * The Panoramica at 1440 after the phone composition (2026-10-11): the page of before,
 * plus three declared additions — the year's euro in brackets after its percentage, the calendar
 * as a caption under the figures that contain it, a zero printed without a sign — and the
 * `order-*` utilities gone. No row trigger in the grid, the strip and «Il resto della pagina» not
 * shown, no «Il perché», the chips and the «Mercato:» digest in THE tile, the sentence whole in
 * ONE `<p>`. The overview response is patched on the wire (`e2e/overviewFixture.ts`), nothing is
 * written.
 *
 * Seen red on 2026-10-11 with `useCompactLayout` answering `true` at every width (seven triggers
 * in the grid, the strip visible, the sentence in a `div`) and with the caption gated on
 * `sections.compact` (no «già in calendario» at 1440).
 */

import { test, expect } from '@playwright/test';
import { BASE_EXPENSE_STATS, openOverview, patchOverview } from './overviewFixture';
import { removeDailyArchive, seedDailyArchive } from './dailyArchiveFixture';
import { atRest } from './atRest';

test('is the page of every width at 1440: no rows, no strip, the chips and the digest, one paragraph with the calendar under the figures', async ({ page }) => {
  await patchOverview(page);
  await openOverview(page);

  await expect(page.locator('main [id$="-trigger"]')).toHaveCount(0);
  await expect(page.getByRole('list', { name: 'Le cifre del verdetto' })).toBeHidden();
  await expect(page.getByRole('heading', { level: 2, name: 'Il resto della pagina' })).toBeHidden();
  await expect(page.getByRole('button', { name: /^Il perché/ })).toHaveCount(0);

  const verdict = page.getByRole('region', { name: 'Verdetto del mese' });
  const paragraphs = verdict.locator('p');
  await expect(paragraphs).toHaveCount(1);
  await expect(paragraphs).toContainText(/Il patrimonio vale 190\.000,00\s?€: \+3000,00\s?€ \(\+1,60%\) su \p{Ll}+, \+15,00% da inizio anno \(\+25\.000,00\s?€\)\./u);
  await expect(paragraphs).toContainText(/dal mercato/);

  // THE tile keeps every block at 1440.
  const theTile = page.getByRole('region', { name: 'Patrimonio' });
  await expect(theTile.getByText('questo mese')).toBeVisible();
  await expect(theTile.getByText('da inizio anno')).toBeVisible();
  await expect(theTile.getByText('Mercato:')).toBeVisible();

  // The calendar under the figures that contain it, at this width too (The Scheduled-Is-Not-Spent Rule).
  const cashflow = page.getByRole('region', { name: /^Cashflow/ });
  await expect(cashflow).toContainText(/di cui 350\s?€ già in calendario, entro il \d{2}/);
  const expenses = page.getByRole('region', { name: 'Spese per categoria' });
  await expect(expenses).toContainText(/di cui 350\s?€ già in calendario/);
  await expect(page.getByRole('region', { name: 'Entrate per categoria' })).not.toContainText('già in calendario');

  // No `order-*` left in the grid.
  expect(
    await page.evaluate(() =>
      [...document.querySelector('main')!.querySelectorAll('*')].flatMap((el) => [...el.classList]).filter((name) => /^(?:[a-z-]+:)*order-/.test(name)),
    ),
  ).toEqual([]);
});

test('prints a zero variation without a sign, at 1440 too', async ({ page }) => {
  await patchOverview(page, { variations: { monthly: { value: -0.004, percentage: 0 }, yearly: { value: 0, percentage: 0 } } });
  await openOverview(page);
  const paragraph = page.getByRole('region', { name: 'Verdetto del mese' }).locator('p');
  await expect(paragraph).toContainText(/: 0,00\s?€ \(0,00%\) su \p{Ll}+, 0,00% da inizio anno \(0,00\s?€\)\./u);
  await expect(paragraph).not.toContainText(/[+−-]0,00/);
});

// The narrowest Costi (beside Obiettivi, two columns of twelve) and the tallest Cashflow (a caption and a change under a
// figure). Seen red on 2026-12-30 with the two costs in a fixed two-column grid (a cost of five digits ran past the
// tile's padding, one of four by 14px) and with the Cashflow's figures flush on the divider.
test('keeps the costs inside their tile and the month figures off the divider, beside a goal', async ({ page }) => {
  await patchOverview(page, {
    metrics: { portfolioTER: 0.25, annualPortfolioCost: 12000, annualStampDuty: 400 },
    flags: { hasTERTracking: true, hasStampDuty: true },
    goalProgressList: [{ goalId: 'fenicottero', goalName: 'Fenicottero', goalColor: '#888888', currentValue: 5000, targetAmount: 10000, progressPercentage: 50 }],
    expenseStats: {
      ...BASE_EXPENSE_STATS,
      currentMonth: { income: 4000, expenses: 12000, net: -8000, expensesScheduled: 350, incomeScheduled: 0 },
      delta: { income: 0, expenses: 242.86, net: -1700 },
    },
  });
  await openOverview(page);
  await expect(page.getByRole('region', { name: /^Obiettiv/ })).toBeVisible();
  const overflows = await page.getByRole('region', { name: 'Costi' }).evaluate((tile) => {
    const right = (node: Node) => { const range = document.createRange(); range.selectNodeContents(node); return range.getBoundingClientRect().right; };
    const limit = tile.getBoundingClientRect().right - parseFloat(getComputedStyle(tile).paddingRight);
    return [...tile.querySelectorAll('p')].filter((p) => right(p) > limit + 1).map((p) => p.textContent);
  });
  expect(overflows).toEqual([]);
  // A cost of three digits stays beside the TER, and on its line, though its label takes two there.
  const tops = await page.getByRole('region', { name: 'Costi' }).evaluate((tile) => {
    const labels = [...tile.querySelectorAll('p')];
    const figure = (label: string) => labels.find((p) => p.textContent === label)!.nextElementSibling as HTMLElement;
    figure('Costo annuo').textContent = '340\u00a0€';
    return [figure('TER medio'), figure('Costo annuo')].map((p) => Math.round(p.getBoundingClientRect().top));
  });
  expect(tops[0]).toBe(tops[1]);
  const gap = await page.getByRole('region', { name: /^Cashflow/ }).evaluate((tile) => {
    const divider = [...tile.querySelectorAll('p')].find((p) => p.textContent === 'Spese a fine mese')!.parentElement!;
    const figures = divider.previousElementSibling!;
    const bottoms = [...figures.querySelectorAll('p')].map((p) => p.getBoundingClientRect().bottom);
    return divider.getBoundingClientRect().top - Math.max(...bottoms);
  });
  expect(gap).toBeGreaterThanOrEqual(12);
});

// The savings floor (owner, 2026-11-12): 3 € in and 500 € out so far, a salary of 2600 € still in
// the calendar — the lived part is said in signed euros, then how the calendar closes the month,
// never «−16567% delle entrate finora». Seen red on 2026-11-14 with the no-income/deficit branch of
// `describeSavedSoFar` removed.
test('says a deficit beyond the savings floor in euros, with how the calendar closes the month', async ({ page }) => {
  await patchOverview(page, {
    expenseStats: {
      ...BASE_EXPENSE_STATS,
      currentMonth: { income: 2603, expenses: 500, net: 2103, expensesScheduled: 0, incomeScheduled: 2600 },
    },
  });
  await openOverview(page);
  const paragraph = page.getByRole('region', { name: 'Verdetto del mese' }).locator('p');
  await expect(paragraph).toContainText(
    /Finora hai messo da parte −497\s?€: le spese superano le entrate; con il calendario \(2600\s?€ di entrate\) il mese chiude all'81%/,
  );
  await expect(paragraph).not.toContainText('delle entrate finora');
});

// The hero's «3M» on the days of the archive (2026-11-30): 25 Italian days ending today, planted on the
// emulator and removed after; the overview's months stay patched on the wire (three points). Seen red with
// `dailySparkline` answering null whatever the points.
test.describe('the hero on «3M» draws the archive’s days', () => {
  test.beforeAll(async () => {
    await seedDailyArchive(25);
  });

  test.afterAll(async () => {
    await removeDailyArchive(25);
  });

  test('a point a day on «3M», its hover names a day; the months on «1A»', async ({ page }) => {
    await patchOverview(page);
    await openOverview(page);
    const hero = page.getByRole('region', { name: 'Patrimonio' });
    const line = hero.locator('svg[preserveAspectRatio="none"] path[fill="none"]');
    // A monotone path is `M` then one `C` per point after the first.
    const segments = async () => ((await line.getAttribute('d')) ?? '').split('C').length - 1;

    await expect.poll(segments).toBeLessThan(20);
    await hero.getByRole('radio', { name: '3M' }).click();
    await expect.poll(segments, { timeout: 30_000 }).toBeGreaterThan(20);

    const plot = hero.locator('svg[preserveAspectRatio="none"] + div');
    const box = (await plot.boundingBox())!;
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await expect(hero.getByRole('status').locator('span').first()).toHaveText(/^\d{1,2} [A-Z][a-z]{2}$/);

    await hero.getByRole('radio', { name: '1A' }).click();
    await expect.poll(segments).toBe(2);
  });
});

// An account with nothing recorded (2026-12-14, DESIGN.md → The Absence-Has-Three-Names Rule): the verdict, THE tile
// and the Cashflow tile say «nothing recorded» instead of 0,00 €; a payload without the five flags (an older summary,
// a restored cache) renders as before; an instrument created and never bought keeps its measured zero. Seen red on
// 2026-12-14 with `nothingRecorded` passed to the verdict only, with an absent `hasExpenses` read as false, and with
// `nothingRecorded` derived from `instrumentHeldCount`.
test.describe('an account with nothing recorded', () => {
  const EMPTY_MONTH = {
    ...BASE_EXPENSE_STATS,
    currentMonth: { income: 0, expenses: 0, net: 0, expensesScheduled: 0, incomeScheduled: 0 },
    previousMonth: { income: 0, expenses: 0, net: 0 },
    delta: { income: 0, expenses: 0, net: 0 },
    topExpenseCategories: [],
    topIncomeCategories: [],
  };
  const scenario = (flags: Record<string, unknown>) => ({
    metrics: { totalValue: 0 },
    variations: { monthly: null, yearly: null },
    expenseStats: EMPTY_MONTH,
    flags,
  });
  const ZERO = /0,00\s?€/;

  test('account senza strumenti: the three tiles say nothing was recorded, with no 0,00 €', async ({ page }) => {
    await patchOverview(page, scenario({ assetCount: 0, assetDocCount: 0, instrumentDocCount: 0, instrumentHeldCount: 0, snapshotCount: 0, hasExpenses: false }));
    await openOverview(page);

    const verdict = page.getByRole('region', { name: 'Verdetto del mese' });
    await expect(verdict).toContainText('Non hai ancora registrato nessuno strumento.');
    await expect(verdict).not.toContainText(ZERO);
    const theTile = page.getByRole('region', { name: 'Patrimonio' });
    await expect(theTile).toContainText('Nessuno strumento registrato.');
    await expect(theTile).not.toContainText(ZERO);
    const cashflow = page.getByRole('region', { name: /^Cashflow/ });
    await expect(cashflow).toContainText('Nessun movimento registrato.');
    await expect(cashflow).not.toContainText(/0\s?€/);
  });

  test('payload senza i nuovi flag: the page of before, the measured zeros', async ({ page }) => {
    await patchOverview(page, scenario({ assetCount: 0 }), { dropFlags: true });
    await openOverview(page);

    await expect(page.getByRole('region', { name: 'Verdetto del mese' }).locator('p')).toContainText(/Il patrimonio vale 0,00\s?€\./);
    await expect(page.getByRole('region', { name: 'Patrimonio' })).not.toContainText('Nessuno strumento registrato.');
    const cashflow = page.getByRole('region', { name: /^Cashflow/ });
    await expect(cashflow).not.toContainText('Nessun movimento registrato.');
    await expect(cashflow.getByText(/^0\s?€$/)).toHaveCount(3);
  });

  test('creato, mai comprato: the measured zero of an instrument at quantity 0', async ({ page }) => {
    await patchOverview(page, scenario({ assetCount: 0, assetDocCount: 1, instrumentDocCount: 1, instrumentHeldCount: 0, snapshotCount: 0, hasExpenses: false }));
    await openOverview(page);

    await expect(page.getByRole('region', { name: 'Verdetto del mese' }).locator('p')).toContainText(/Il patrimonio vale 0,00\s?€\./);
    const theTile = page.getByRole('region', { name: 'Patrimonio' });
    await expect(theTile).not.toContainText('Nessuno strumento registrato.');
    await expect(theTile).toContainText(ZERO);
  });
});

// «Primi passi» at 1440 (2026-12, doc/guide/primi-passi.md): seven columns on the grid's first row beside THE tile,
// which spans three rows while the tile shows, the rest of the grid one row lower and no empty cell beside THE tile.
// The flags are written whole: `patchOverview` merges onto the base account's, whose steps are all done. Seen red with
// the cell on `desktop:col-span-12` (the tile pushed under THE tile, seven empty columns beside it).
test('«Primi passi» sits beside THE tile on the first row, the rest of the grid one row lower', async ({ page }) => {
  await patchOverview(page, {
    flags: { assetCount: 0, assetDocCount: 0, instrumentDocCount: 0, instrumentHeldCount: 0, snapshotCount: 0, hasExpenses: false },
  });
  await openOverview(page);

  const theTile = page.locator('#panoramica-patrimonio');
  const primiPassi = page.getByRole('region', { name: 'Primi passi' });
  await expect(primiPassi).toBeVisible();
  await expect(primiPassi.getByRole('link', { name: 'Comincia' })).toBeVisible();
  // The grid's entrance cascade moves each cell a few pixels for its first second, the later cells later: the boxes
  // are read with the whole page at rest. Waiting on THE tile and the tile alone read Composizione mid-cascade, 13 px
  // high, on `next dev` (2026-12-15).
  await atRest(page);
  const [lead, tile, sintesi, composizione] = await Promise.all([
    theTile.boundingBox(),
    primiPassi.boundingBox(),
    page.getByRole('region', { name: 'Sintesi patrimoniale' }).boundingBox(),
    page.getByRole('region', { name: 'Composizione', exact: true }).boundingBox(),
  ]);
  expect(lead && tile && sintesi && composizione).toBeTruthy();
  expect(tile!.x, 'right of THE tile').toBeGreaterThan(lead!.x + lead!.width);
  expect(Math.abs(tile!.y - lead!.y), 'top-aligned with THE tile').toBeLessThanOrEqual(1);
  expect(sintesi!.y, 'Sintesi under the tile').toBeGreaterThan(tile!.y + tile!.height);
  expect(lead!.y + lead!.height, 'no empty cell beside THE tile').toBeGreaterThanOrEqual(composizione!.y + composizione!.height - 1);
});
