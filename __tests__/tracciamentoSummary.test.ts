/**
 * Tests for lib/utils/tracciamentoSummary.ts — every number the Cashflow › Tracciamento
 * page shows that is not a raw expense: the period totals, the previous-period delta, the
 * anchored month series behind the two charts, the savings history, the category ranking
 * with its residual and the movements count. Pure: no React, no Firebase.
 *
 * Classification is ALWAYS by `type`, never by the sign of `amount` (doc/guide/cashflow.md § Expense
 * Sign Convention): every fixture carries an explicit type, and one income row is negative
 * on purpose (a reversal) to prove the rule.
 */

import { describe, expect, it } from 'vitest';
import { fromZonedTime } from 'date-fns-tz';
import type { Expense } from '@/types/expenses';
import type { Period } from '@/lib/utils/period';
import { endOfMonthBound } from '@/lib/utils/dateHelpers';
import { cachedFormatCurrencyEUR, formatEuroMinus } from '@/lib/utils/formatters';
import { narrativeToText } from '@/lib/utils/narrative';
import { formatStripFigure, liftedBlocks, validateStrip, type StripFigure } from '@/lib/utils/verdictStrip';
import {
  FEED_PAGE_SIZE,
  TRACKING_REST_ID,
  TRACKING_SECTION_IDS,
  TRACKING_TRIO_BLOCK,
  growFeedWindow,
  selectTracciamentoStrip,
  type PeriodCashflowTotals,
  buildTrailingMonthFlows,
  comparedDaysOfPreviousMonth,
  computePeriodDelta,
  currentComparisonWindow,
  filterExpensesByPeriod,
  isScheduledRow,
  previousComparisonWindow,
  previousPeriod,
  rankCategories,
  resolveAnchorMonth,
  resolveFlowWindow,
  resolvePeriodCalendar,
  settleTotals,
  splitSpendingAtDate,
  summarizeMovements,
  summarizePeriodCashflow,
  summarizeSavingsHistory,
  summarizeScheduled,
} from '@/lib/utils/tracciamentoSummary';
import type { MonthFlow } from '@/lib/utils/tracciamentoSummary';
import { readSavings } from '@/lib/utils/savingsRate';

function makeExpense(overrides: Partial<Expense> & { amount: number; date: Date }): Expense {
  return {
    id: crypto.randomUUID(),
    userId: 'u1',
    type: 'variable',
    categoryId: 'cat-var',
    categoryName: 'Spesa',
    currency: 'EUR',
    ...overrides,
    createdAt: overrides.date,
    updatedAt: overrides.date,
  } as Expense;
}

/** Noon on the 15th: twelve hours clear of any DST edge, in every timezone the suite runs in. */
const d = (year: number, month: number, day = 15, hour = 12) => new Date(year, month - 1, day, hour);

/**
 * An instant named by its ITALIAN wall clock, for the cases that sit next to midnight: the rule
 * under test reads the Italian calendar day, so a fixture built from the process zone's clock
 * (`new Date(y, m, d, 23, 59)`) is the 23rd in Rome whenever the suite runs in UTC (2026-10-08).
 */
const italy = (iso: string) => fromZonedTime(iso, 'Europe/Rome');

const AUGUST: Period = { kind: 'month', year: 2026, month: 8 };
const NOW = d(2026, 8, 22);

const AUGUST_ROWS: Expense[] = [
  makeExpense({ type: 'income', amount: 4200, categoryId: 'cat-salary', categoryName: 'Stipendio', date: d(2026, 8, 3) }),
  makeExpense({ type: 'income', amount: 650, categoryId: 'cat-div', categoryName: 'Dividendi', date: d(2026, 8, 15) }),
  makeExpense({ type: 'fixed', amount: -1150, categoryId: 'cat-home', categoryName: 'Casa', date: d(2026, 8, 1) }),
  makeExpense({ type: 'variable', amount: -520, categoryId: 'cat-food', categoryName: 'Alimentari', date: d(2026, 8, 10) }),
  makeExpense({ type: 'variable', amount: -310, categoryId: 'cat-transport', categoryName: 'Trasporti', date: d(2026, 8, 12) }),
  makeExpense({ type: 'variable', amount: -265, categoryId: 'cat-rest', categoryName: 'Ristoranti', date: d(2026, 8, 20) }),
  makeExpense({ type: 'debt', amount: -180, categoryId: 'cat-health', categoryName: 'Salute', date: d(2026, 8, 19) }),
  makeExpense({ type: 'variable', amount: -300, categoryId: 'cat-other', categoryName: 'Tempo libero', date: d(2026, 8, 21) }),
  makeExpense({ type: 'variable', amount: -185, categoryId: 'cat-other2', categoryName: 'Regali', date: d(2026, 8, 21) }),
  // Net-zero between two accounts: never income, never spending, still a movement.
  makeExpense({ type: 'transfer', amount: 1200, categoryId: 'cat-transfer', categoryName: 'Trasferimento', date: d(2026, 8, 19) }),
  makeExpense({ type: 'transfer', amount: 300, categoryId: 'cat-transfer', categoryName: 'Trasferimento', date: d(2026, 8, 6) }),
];

describe('summarizePeriodCashflow', () => {
  it('should sum income and spending by type, transfers excluded, with rate and coverage', () => {
    const totals = summarizePeriodCashflow(AUGUST_ROWS);

    expect(totals.income).toBe(4850);
    expect(totals.expenses).toBe(2910);
    expect(totals.net).toBe(1940);
    expect(totals.savingsRate).toBeCloseTo(40, 5);
    expect(totals.coverageRatio).toBeCloseTo(1.6667, 3);
    expect(totals.transferCount).toBe(2);
  });

  it('should classify by type, not by sign: a negative income row lowers income, a positive spending row raises spending', () => {
    const totals = summarizePeriodCashflow([
      makeExpense({ type: 'income', amount: 1000, date: d(2026, 8) }),
      makeExpense({ type: 'income', amount: -100, date: d(2026, 8) }),
      makeExpense({ type: 'variable', amount: 50, date: d(2026, 8) }),
      makeExpense({ type: 'variable', amount: -400, date: d(2026, 8) }),
    ]);

    expect(totals.income).toBe(900);
    expect(totals.expenses).toBe(450);
  });

  it('should return a null rate without income and a null coverage without spending or without income', () => {
    const spendingOnly = summarizePeriodCashflow([makeExpense({ type: 'fixed', amount: -10, date: d(2026, 8) })]);
    expect(spendingOnly.savingsRate).toBeNull();
    // A ratio with a zero numerator says nothing: null, not 0.
    expect(spendingOnly.coverageRatio).toBeNull();
    expect(summarizePeriodCashflow([makeExpense({ type: 'income', amount: 10, date: d(2026, 8) })]).coverageRatio).toBeNull();
    expect(summarizePeriodCashflow([])).toEqual({ income: 0, expenses: 0, net: 0, savingsRate: null, coverageRatio: null, transferCount: 0 });
  });
});

describe('filterExpensesByPeriod', () => {
  it('should keep the rows inside the month, both ends inclusive, and drop the neighbours', () => {
    const rows = [
      makeExpense({ amount: -1, date: new Date(2026, 6, 31, 23, 59) }),
      makeExpense({ amount: -2, date: new Date(2026, 7, 1, 0, 0) }),
      makeExpense({ amount: -3, date: new Date(2026, 7, 31, 23, 30) }),
      makeExpense({ amount: -4, date: new Date(2026, 8, 1, 0, 0) }),
    ];

    expect(filterExpensesByPeriod(rows, AUGUST).map((e) => e.amount)).toEqual([-2, -3]);
  });

  it('should keep a year still running WHOLE — an instalment due in October is part of «il 2026»', () => {
    const rows = [
      makeExpense({ amount: -1, date: d(2026, 1) }),
      makeExpense({ amount: -2, date: new Date(2026, 7, 31, 23, 30) }),
      makeExpense({ amount: -3, date: d(2026, 9) }),
      makeExpense({ amount: -4, date: d(2026, 12) }),
      makeExpense({ amount: -5, date: d(2027, 1) }),
    ];
    expect(filterExpensesByPeriod(rows, { kind: 'year', year: 2026 }).map((e) => e.amount)).toEqual([-1, -2, -3, -4]);
    // A closed year keeps all twelve months, as it always did.
    expect(filterExpensesByPeriod(rows.map((e) => ({ ...e, date: new Date(2025, e.date.getMonth(), 15, 12) })), { kind: 'year', year: 2025 })).toHaveLength(5);
  });
});

describe('splitSpendingAtDate', () => {
  it('should separate what is booked up to today from what is already scheduled', () => {
    const rows = [
      makeExpense({ type: 'fixed', amount: -800, date: d(2026, 8, 1) }),
      makeExpense({ type: 'variable', amount: -200, date: d(2026, 8, 22, 9) }),
      makeExpense({ type: 'debt', amount: -300, date: d(2026, 8, 27) }),
      makeExpense({ type: 'income', amount: 4000, date: d(2026, 8, 27) }),
      makeExpense({ type: 'transfer', amount: 500, date: d(2026, 8, 27) }),
    ];
    expect(splitSpendingAtDate(rows, NOW)).toEqual({ spentToDate: 1000, scheduled: 300 });
  });
});

describe('previousPeriod', () => {
  it('should step a month back and wrap January into the previous December', () => {
    expect(previousPeriod(AUGUST, NOW)).toEqual({ kind: 'month', year: 2026, month: 7 });
    expect(previousPeriod({ kind: 'month', year: 2026, month: 1 }, NOW)).toEqual({ kind: 'month', year: 2025, month: 12 });
  });

  it('should step a closed year back and refuse a custom range — a same-length window is a guess', () => {
    expect(previousPeriod({ kind: 'year', year: 2025 }, NOW)).toEqual({ kind: 'year', year: 2024 });
    expect(previousPeriod({ kind: 'custom', from: d(2026, 3, 1), to: d(2026, 5, 20) }, NOW)).toBeNull();
  });

  it('should compare a year still running with the same months of the previous year', () => {
    const previous = previousPeriod({ kind: 'year', year: 2026 }, NOW);
    expect(previous?.kind).toBe('custom');
    if (previous?.kind !== 'custom') throw new Error('expected a custom range');
    expect(previous.from).toEqual(new Date(2025, 0, 1));
    expect(previous.to).toEqual(new Date(2025, 7, 31));
  });
});

describe('computePeriodDelta', () => {
  it('should measure each side against the previous period and return null on a zero base', () => {
    const current = summarizePeriodCashflow(AUGUST_ROWS);
    const previous = { income: 4700, expenses: 3110, net: 1590, savingsRate: 33.8, coverageRatio: 1.51, transferCount: 0 };

    const delta = computePeriodDelta(current, previous);

    expect(delta.income).toBeCloseTo(3.19, 2);
    expect(delta.expenses).toBeCloseTo(-6.43, 2);
    expect(computePeriodDelta(current, { ...previous, income: 0 }).income).toBeNull();
    expect(computePeriodDelta(current, { ...previous, expenses: 0 }).expenses).toBeNull();
  });
});

describe('resolveAnchorMonth and resolveFlowWindow', () => {
  it('should anchor a month on itself and look back the trailing count', () => {
    expect(resolveAnchorMonth(AUGUST, NOW)).toEqual({ year: 2026, month: 8 });
    expect(resolveFlowWindow(AUGUST, NOW)).toEqual({ endYear: 2026, endMonth: 8, count: 6 });
  });

  it('should span every year in full — the chart of a period draws the whole period', () => {
    expect(resolveFlowWindow({ kind: 'year', year: 2026 }, NOW)).toEqual({ endYear: 2026, endMonth: 12, count: 12 });
    expect(resolveFlowWindow({ kind: 'year', year: 2024 }, NOW)).toEqual({ endYear: 2024, endMonth: 12, count: 12 });
    // The savings history keeps its own anchor: today's month, never December.
    expect(resolveAnchorMonth({ kind: 'year', year: 2026 }, NOW)).toEqual({ year: 2026, month: 8 });
  });

  it('should mark as scheduled only the months that have not started', () => {
    const flows = buildTrailingMonthFlows([], 2026, 12, 12, NOW);
    expect(flows.filter((f) => f.scheduled).map((f) => f.month)).toEqual([9, 10, 11, 12]);
    // Without a clock nothing is marked: a window entirely in the past needs no mark.
    expect(buildTrailingMonthFlows([], 2026, 12, 12).some((f) => f.scheduled)).toBe(false);
  });

  it('should anchor a custom range on the month of its last day', () => {
    const custom: Period = { kind: 'custom', from: d(2026, 2, 10), to: d(2026, 5, 20) };
    expect(resolveAnchorMonth(custom, NOW)).toEqual({ year: 2026, month: 5 });
    expect(resolveFlowWindow(custom, NOW)).toEqual({ endYear: 2026, endMonth: 5, count: 6 });
  });
});

describe('buildTrailingMonthFlows', () => {
  it('should build a gap-free series ending at the anchor, oldest first, with a rate per month', () => {
    const rows = [
      makeExpense({ type: 'income', amount: 4900, date: d(2026, 4) }),
      makeExpense({ type: 'variable', amount: -2740, date: d(2026, 4) }),
      // May has income only; June has nothing; July has spending only.
      makeExpense({ type: 'income', amount: 1000, date: d(2026, 5) }),
      makeExpense({ type: 'fixed', amount: -800, date: d(2026, 7) }),
      makeExpense({ type: 'transfer', amount: 500, date: d(2026, 7) }),
      ...AUGUST_ROWS,
      // Outside the window on both sides.
      makeExpense({ type: 'income', amount: 99, date: d(2026, 2) }),
      makeExpense({ type: 'income', amount: 99, date: d(2026, 9) }),
    ];

    const flows = buildTrailingMonthFlows(rows, 2026, 8, 6);

    expect(flows.map((f) => f.key)).toEqual(['2026-03', '2026-04', '2026-05', '2026-06', '2026-07', '2026-08']);
    expect(flows.map((f) => f.label)).toEqual(['Mar', 'Apr', 'Mag', 'Giu', 'Lug', 'Ago']);
    expect(flows[1]).toMatchObject({ year: 2026, month: 4, income: 4900, expenses: 2740, net: 2160 });
    expect(flows[1].savingsRate).toBeCloseTo(44.08, 2);
    expect(flows[2].savingsRate).toBe(100);
    expect(flows[3]).toMatchObject({ income: 0, expenses: 0, savingsRate: null });
    // Spending without income: the transfer never counts, the rate has no denominator.
    expect(flows[4]).toMatchObject({ income: 0, expenses: 800, savingsRate: null, reading: { kind: 'no-income', spending: 800 } });
    expect(flows[5]).toMatchObject({ income: 4850, expenses: 2910 });
  });

  it('should wrap across the year boundary', () => {
    const flows = buildTrailingMonthFlows([], 2026, 2, 4);
    expect(flows.map((f) => f.key)).toEqual(['2025-11', '2025-12', '2026-01', '2026-02']);
  });
});

describe('summarizeSavingsHistory', () => {
  /** A month of `income` and `expenses`, its reading derived as `buildTrailingMonthFlows` derives it. */
  const month = (n: number, income: number, expenses: number, year = 2026): MonthFlow => {
    const reading = readSavings(income, expenses);
    return {
      key: `${year}-${String(n).padStart(2, '0')}`,
      year,
      month: n,
      label: 'x',
      income,
      expenses,
      net: income - expenses,
      savingsRate: reading.kind === 'rate' ? reading.rate : null,
      reading,
      scheduled: false,
    };
  };
  /** A month of 100 € of income saving `rate`%, or without any movement for `null`. */
  const flow = (n: number, savingsRate: number | null) => (savingsRate === null ? month(n, 0, 0) : month(n, 100, 100 - savingsRate));

  it('should average only the measured months and name the best and the worst', () => {
    const history = summarizeSavingsHistory([flow(1, 35), flow(2, null), flow(3, 29), flow(4, 44), flow(5, -8)], NOW);

    expect(history.measuredCount).toBe(4);
    expect(history.closedCount).toBe(5);
    expect(history.ongoing).toBeNull();
    expect(history.average).toBeCloseTo(25, 5);
    expect(history.best?.month).toBe(4);
    expect(history.worst?.month).toBe(5);
    expect(history.deficitMonths.map((m) => m.month)).toEqual([5]);
  });

  it('should draw the running month but never rank it', () => {
    // August 2026 is today's month: its salary is in and most of its spending is not.
    const history = summarizeSavingsHistory([flow(6, 30), flow(7, 34), flow(8, 90)], NOW);

    expect(history.ongoing?.month).toBe(8);
    expect(history.closedCount).toBe(2);
    expect(history.measuredCount).toBe(2);
    expect(history.average).toBeCloseTo(32, 5);
    expect(history.best?.month).toBe(7);
    expect(history.months).toHaveLength(3);
  });

  // The savings floor (owner, 2026-11-12): 3 € in and 500 € out is a deficit in euros, not −16.567%.
  it('should leave a month below the floor out of the average, the best and the worst, and keep it in the footer (H1)', () => {
    const history = summarizeSavingsHistory([month(1, 1000, 500), month(2, 3, 500), month(3, 2000, 1500)], NOW);
    expect(history.rankedCount).toBe(2);
    expect(history.measuredCount).toBe(3);
    expect(history.average).toBeCloseTo(((500 + 500) / 3000) * 100, 5);
    expect(history.best?.month).toBe(1);
    expect(history.worst?.month).toBe(3);
    expect(history.deficitMonths.map((m) => m.month)).toEqual([2]);
  });

  it('should keep a footer when every closed month is below the floor or without income (H2)', () => {
    const history = summarizeSavingsHistory([month(1, 3, 500), month(2, 3, 400), month(3, 0, 300)], NOW);
    expect(history.rankedCount).toBe(0);
    expect(history.average).toBeNull();
    expect(history.best).toBeNull();
    expect(history.deficitMonths.map((m) => m.month)).toEqual([1, 2, 3]);
    expect(history.measuredCount).toBe(2);
  });

  it('should weigh the average by income, Σ savings / Σ income (H3)', () => {
    // 50% of 1000 € and 25% of 4000 €: 1500 / 5000 = 30%, where the mean of the rates is 37,5%.
    const history = summarizeSavingsHistory([month(1, 1000, 500), month(2, 4000, 3000)], NOW);
    expect(history.average).toBeCloseTo(30, 5);
  });

  it('should judge no month after today: out of every ranking and of the footer (H5)', () => {
    // A window anchored two months ahead of August 2026, September and October holding instalments only.
    const rows = [
      makeExpense({ type: 'income', amount: 2000, date: d(2026, 7) }),
      makeExpense({ amount: -1500, date: d(2026, 7) }),
      makeExpense({ type: 'fixed', amount: -400, date: d(2026, 9) }),
      makeExpense({ type: 'fixed', amount: -400, date: d(2026, 10) }),
    ];
    const history = summarizeSavingsHistory(buildTrailingMonthFlows(rows, 2026, 10, 12, NOW), NOW);
    expect(history.futureMonths.map((m) => m.key)).toEqual(['2026-09', '2026-10']);
    expect(history.deficitMonths).toEqual([]);
    expect(history.closedCount).toBe(9);
    expect(history.ongoing?.key).toBe('2026-08');
  });

  it('should return an empty history when no month has income', () => {
    expect(summarizeSavingsHistory([flow(1, null), flow(2, null)], NOW)).toMatchObject({
      average: null,
      best: null,
      worst: null,
      deficitMonths: [],
      measuredCount: 0,
    });
  });
});

describe('rankCategories', () => {
  it('should rank spending categories by id, cap the list and close it with the residual', () => {
    const ranking = rankCategories(AUGUST_ROWS, 'expenses', 5);

    expect(ranking.total).toBe(2910);
    expect(ranking.rows.map((r) => r.category)).toEqual(['Casa', 'Alimentari', 'Trasporti', 'Tempo libero', 'Ristoranti']);
    expect(ranking.rows[0]).toMatchObject({ categoryKey: 'cat-home', amount: 1150 });
    expect(ranking.rows[0].percentage).toBeCloseTo(39.52, 2);
    // 180 + 185 did not make the cut: the residual is what makes the list add up.
    expect(ranking.remainder?.amount).toBe(365);
    expect(ranking.remainder?.percentage).toBeCloseTo(12.54, 2);
  });

  it('should rank income by category with no residual when every category is shown', () => {
    const ranking = rankCategories(AUGUST_ROWS, 'income');

    expect(ranking.total).toBe(4850);
    expect(ranking.rows.map((r) => [r.category, r.amount])).toEqual([
      ['Stipendio', 4200],
      ['Dividendi', 650],
    ]);
    expect(ranking.remainder).toBeNull();
  });

  it('should keep two same-named categories apart and qualify their labels by type', () => {
    const rows = [
      makeExpense({ type: 'fixed', amount: -900, categoryId: 'cat-home-fixed', categoryName: 'Casa', date: d(2026, 8) }),
      makeExpense({ type: 'variable', amount: -100, categoryId: 'cat-home-var', categoryName: 'Casa', date: d(2026, 8) }),
    ];

    const ranking = rankCategories(rows, 'expenses');

    expect(ranking.rows.map((r) => r.category)).toEqual(['Casa (Spese Necessarie)', 'Casa (Spese Non Necessarie)']);
  });

  it('should return an empty ranking with no rows of that kind', () => {
    expect(rankCategories([], 'expenses')).toEqual({ rows: [], total: 0, remainder: null });
  });

  it('should leave a net-negative category out of the shares — a reversal is not a source', () => {
    const rows = [
      makeExpense({ type: 'income', amount: 3000, categoryId: 'cat-salary', categoryName: 'Stipendio', date: d(2026, 8) }),
      makeExpense({ type: 'income', amount: -500, categoryId: 'cat-refund', categoryName: 'Storno', date: d(2026, 8) }),
    ];
    const ranking = rankCategories(rows, 'income');
    expect(ranking.rows.map((r) => [r.category, r.percentage])).toEqual([['Stipendio', 100]]);
    expect(ranking.total).toBe(3000);
    expect(ranking.remainder).toBeNull();
  });
});

describe('summarizeMovements', () => {
  it('should count every row by type and name the largest by absolute amount', () => {
    const summary = summarizeMovements(AUGUST_ROWS, NOW);

    expect(summary).toMatchObject({ count: 11, expenseCount: 7, incomeCount: 2, transferCount: 2 });
    expect(summary.largest).toEqual({ label: 'Stipendio', amount: 4200, type: 'income' });
  });

  it('should sum each type the way the page does: spending as a magnitude, income signed, transfers as moved', () => {
    const summary = summarizeMovements(AUGUST_ROWS, NOW);

    expect(summary.expenseTotal).toBe(2910);
    expect(summary.incomeTotal).toBe(4850);
    expect(summary.transferTotal).toBe(1500);
  });

  it('should classify the totals by type, not by sign: a positive spending row still raises the spending total', () => {
    const summary = summarizeMovements(
      [
        makeExpense({ type: 'income', amount: 1000, date: d(2026, 8) }),
        makeExpense({ type: 'income', amount: -100, date: d(2026, 8) }),
        makeExpense({ type: 'variable', amount: 50, date: d(2026, 8) }),
        makeExpense({ type: 'variable', amount: -400, date: d(2026, 8) }),
      ],
      NOW,
    );

    expect(summary.incomeTotal).toBe(900);
    expect(summary.expenseTotal).toBe(450);
  });

  it('should total spending exactly as the period tile does (summarizePeriodCashflow)', () => {
    // Two implementations of «quanto ho speso» would drift; the tile and the inventory must agree.
    const rows = [
      ...AUGUST_ROWS,
      makeExpense({ type: 'variable', amount: 30, date: d(2026, 8) }), // a positive spending row
      makeExpense({ type: 'income', amount: -50, date: d(2026, 8) }), // a reversal of income
    ];
    const movements = summarizeMovements(rows, NOW);
    const period = summarizePeriodCashflow(rows);
    expect(movements.expenseTotal).toBeCloseTo(period.expenses, 6);
    expect(movements.incomeTotal).toBeCloseTo(period.income, 6);
  });

  it('should count a transfer as the amount MOVED whatever its sign', () => {
    const summary = summarizeMovements(
      [
        makeExpense({ type: 'transfer', amount: -300, date: d(2026, 8) }),
        makeExpense({ type: 'transfer', amount: 200, date: d(2026, 8) }),
      ],
      NOW,
    );
    expect(summary.transferTotal).toBe(500);
  });

  it('should keep a scheduled row inside its type total AND inside the calendar subset', () => {
    const summary = summarizeMovements(
      [
        makeExpense({ type: 'fixed', amount: -100, date: d(2026, 8) }),
        makeExpense({ type: 'fixed', amount: -406, date: new Date(2026, 8, 28, 12) }), // after NOW
      ],
      NOW,
    );
    expect(summary.expenseTotal).toBe(506);
    expect(summary.scheduled).toEqual({ count: 1, total: 406 });
  });

  it('should sum the rows it is handed: a search on one note is its own total', () => {
    // One recurring note used as an implicit subcategory. The list is already filtered by the
    // toolbar — summarizeMovements only totals what it receives.
    const summary = summarizeMovements(
      [
        makeExpense({ type: 'variable', amount: -1.2, categoryName: 'Bar', notes: 'caffè', date: d(2026, 3) }),
        makeExpense({ type: 'variable', amount: -1.2, categoryName: 'Bar', notes: 'caffè', date: d(2026, 5) }),
        makeExpense({ type: 'variable', amount: -2.6, categoryName: 'Bar', notes: 'caffè', date: d(2026, 8) }),
      ],
      NOW,
    );

    expect(summary).toMatchObject({ count: 3, expenseCount: 3, incomeCount: 0, transferCount: 0 });
    expect(summary.expenseTotal).toBeCloseTo(5, 5);
    expect(summary.largest).toEqual({ label: 'caffè', amount: 2.6, type: 'variable' });
  });

  it('should label the largest by its note when there is one', () => {
    const summary = summarizeMovements(
      [makeExpense({ type: 'fixed', amount: -820, categoryName: 'Casa', notes: 'Rata mutuo ', date: d(2026, 8) })],
      NOW,
    );

    expect(summary.largest).toEqual({ label: 'Rata mutuo', amount: 820, type: 'fixed' });
  });

  it('should count the rows dated after today apart, across every type', () => {
    const summary = summarizeMovements(
      [
        makeExpense({ type: 'variable', amount: -100, date: d(2026, 8, 20) }),
        makeExpense({ type: 'variable', amount: -203.18, date: d(2026, 9, 28) }),
        makeExpense({ type: 'variable', amount: -203.18, date: d(2026, 10, 28) }),
        // A scheduled income is as unspent as a scheduled instalment: the split is by date only.
        makeExpense({ type: 'income', amount: 500, date: d(2026, 12, 1) }),
      ],
      NOW,
    );

    expect(summary.scheduled).toEqual({ count: 3, total: 906.36 });
    // The largest is still the largest, scheduled or not — the list holds it either way.
    expect(summary.largest).toMatchObject({ amount: 500 });
  });

  it('should report no scheduled rows for a period entirely in the past', () => {
    expect(summarizeMovements(AUGUST_ROWS, d(2026, 12, 31)).scheduled).toEqual({ count: 0, total: 0 });
  });

  it('should report nothing on an empty list', () => {
    expect(summarizeMovements([], NOW)).toEqual({
      count: 0,
      expenseCount: 0,
      incomeCount: 0,
      transferCount: 0,
      expenseTotal: 0,
      incomeTotal: 0,
      transferTotal: 0,
      largest: null,
      scheduled: { count: 0, total: 0 },
    });
  });
});

describe('currentComparisonWindow', () => {
  it('should scope a running year to the months the previous year can match', () => {
    const window = currentComparisonWindow({ kind: 'year', year: 2026 }, NOW);
    expect(window).toEqual({ kind: 'custom', from: new Date(2026, 0, 1), to: endOfMonthBound(2026, 8) });

    // Both sides of the delta now cover January → August, one year apart.
    const previous = previousPeriod({ kind: 'year', year: 2026 }, NOW);
    expect(previous).toEqual({ kind: 'custom', from: new Date(2025, 0, 1), to: new Date(2025, 8, 0) });
  });

  it('should be the period itself for a closed month and a closed year, and null for a custom range', () => {
    const july: Period = { kind: 'month', year: 2026, month: 7 };
    expect(currentComparisonWindow(july, NOW)).toEqual(july);
    expect(previousComparisonWindow(july, NOW)).toEqual({ kind: 'month', year: 2026, month: 6 });
    expect(currentComparisonWindow({ kind: 'year', year: 2024 }, NOW)).toEqual({ kind: 'year', year: 2024 });
    // Null exactly where previousPeriod is null: nothing to scope against.
    const custom: Period = { kind: 'custom', from: d(2026, 2), to: d(2026, 5) };
    expect(currentComparisonWindow(custom, NOW)).toBeNull();
    expect(previousComparisonWindow(custom, NOW)).toBeNull();
    expect(previousPeriod(custom, NOW)).toBeNull();
  });

  it('should compare the month in progress with the same days of the previous month', () => {
    // NOW is 22 August: 1–22 August against 1–22 July, never against the whole of July.
    expect(currentComparisonWindow(AUGUST, NOW)).toEqual({ kind: 'custom', from: new Date(2026, 7, 1), to: new Date(2026, 7, 22) });
    expect(previousComparisonWindow(AUGUST, NOW)).toEqual({ kind: 'custom', from: new Date(2026, 6, 1), to: new Date(2026, 6, 22) });
    expect(comparedDaysOfPreviousMonth(AUGUST, NOW)).toBe(22);
    // The projection's reference is untouched: last month WHOLE.
    expect(previousPeriod(AUGUST, NOW)).toEqual({ kind: 'month', year: 2026, month: 7 });

    // The 31st of October has no 31st of September to match: the previous window clamps to the 30th.
    const october: Period = { kind: 'month', year: 2026, month: 10 };
    const halloween = d(2026, 10, 31);
    expect(previousComparisonWindow(october, halloween)).toEqual({ kind: 'custom', from: new Date(2026, 8, 1), to: new Date(2026, 8, 30) });
    expect(comparedDaysOfPreviousMonth(october, halloween)).toBe(30);
    // January in progress reaches back into the previous year.
    expect(previousComparisonWindow({ kind: 'month', year: 2027, month: 1 }, d(2027, 1, 9))).toEqual({ kind: 'custom', from: new Date(2026, 11, 1), to: new Date(2026, 11, 9) });

    // A month not yet begun has nothing lived to compare.
    const november: Period = { kind: 'month', year: 2026, month: 11 };
    expect(currentComparisonWindow(november, NOW)).toBeNull();
    expect(previousComparisonWindow(november, NOW)).toBeNull();
    expect(comparedDaysOfPreviousMonth(november, NOW)).toBeNull();
    expect(comparedDaysOfPreviousMonth({ kind: 'year', year: 2026 }, NOW)).toBeNull();
  });

  it('should slice the two windows to the same days, both ends inclusive', () => {
    const rows = [
      makeExpense({ amount: -10, date: d(2026, 7, 5) }),
      makeExpense({ amount: -20, date: new Date(2026, 6, 22, 23, 30) }), // the 22nd of July, late evening: in
      makeExpense({ amount: -40, date: d(2026, 7, 28) }), // after the 22nd: out
      makeExpense({ amount: -100, date: d(2026, 8, 3) }),
      makeExpense({ amount: -200, date: d(2026, 8, 22) }),
      makeExpense({ amount: -400, date: d(2026, 8, 29) }), // a scheduled instalment: out of the lived window
    ];
    const current = summarizePeriodCashflow(filterExpensesByPeriod(rows, currentComparisonWindow(AUGUST, NOW)!));
    const previous = summarizePeriodCashflow(filterExpensesByPeriod(rows, previousComparisonWindow(AUGUST, NOW)!));
    expect(current.expenses).toBe(300);
    expect(previous.expenses).toBe(30);
  });
});

describe('settleTotals', () => {
  it('should take the scheduled slice out of the totals and re-derive rate and coverage', () => {
    const totals = summarizePeriodCashflow([
      makeExpense({ type: 'income', amount: 2758, date: d(2026, 9, 15) }),
      makeExpense({ type: 'income', amount: 302, date: d(2026, 9, 2) }),
      makeExpense({ amount: -656, date: d(2026, 9, 10) }),
      makeExpense({ amount: -1297, date: d(2026, 9, 30) }),
      makeExpense({ type: 'transfer', amount: 100, date: d(2026, 9, 3) }),
    ]);
    const settled = settleTotals(totals, { count: 3, expenses: 1297, income: 2758, throughMonth: 9 });
    // 302 € in, 656 € out: −117% is below the savings floor, so no rate (2026-11-12).
    expect(settled).toEqual({ income: 302, expenses: 656, net: -354, savingsRate: null, coverageRatio: 302 / 656, transferCount: 1 });
    // Nothing scheduled → the totals themselves.
    expect(settleTotals(totals, { count: 0, expenses: 0, income: 0, throughMonth: null })).toEqual(totals);
    // The lived part can be empty while the period is not: null rate, no coverage.
    expect(settleTotals(totals, { count: 5, expenses: 1953, income: 3060, throughMonth: 9 })).toMatchObject({ income: 0, expenses: 0, savingsRate: null, coverageRatio: null });
  });
});

describe('the ytd period', () => {
  const YTD: Period = { kind: 'ytd', year: 2026, throughMonth: 8 };

  it('should compare against the same months a year earlier, in the same shape', () => {
    expect(previousPeriod(YTD, NOW)).toEqual({ kind: 'ytd', year: 2025, throughMonth: 8 });
    // It already stops at today's month, so it IS its own comparable window.
    expect(currentComparisonWindow(YTD, NOW)).toEqual(YTD);
  });

  it('should anchor on its last month and draw exactly its own months', () => {
    expect(resolveAnchorMonth(YTD, NOW)).toEqual({ year: 2026, month: 8 });
    expect(resolveFlowWindow(YTD, NOW)).toEqual({ endYear: 2026, endMonth: 8, count: 8 });
  });

  it('should slice January to the end of its last month, dropping what a whole year would keep', () => {
    const rows = [
      makeExpense({ amount: -1, date: d(2026, 1) }),
      makeExpense({ amount: -2, date: new Date(2026, 7, 31, 23, 30) }),
      makeExpense({ amount: -3, date: d(2026, 9) }),
      makeExpense({ amount: -4, date: d(2026, 12) }),
    ];
    expect(filterExpensesByPeriod(rows, YTD).map((e) => e.amount)).toEqual([-1, -2]);
    // The whole year keeps all four — the two periods must differ, that is the point.
    expect(filterExpensesByPeriod(rows, { kind: 'year', year: 2026 })).toHaveLength(4);
  });

  it('should have nothing scheduled by construction', () => {
    const rows = [makeExpense({ amount: -3, date: d(2026, 9) }), makeExpense({ amount: -1, date: d(2026, 1) })];
    expect(summarizeScheduled(filterExpensesByPeriod(rows, YTD), NOW).count).toBe(0);
  });
});

describe('summarizeScheduled', () => {
  const ROWS = [
    makeExpense({ type: 'variable', amount: -100, date: d(2026, 8, 20) }),
    makeExpense({ type: 'variable', amount: -203.18, date: d(2026, 9, 28) }),
    makeExpense({ type: 'variable', amount: -203.18, date: d(2026, 10, 28) }),
    makeExpense({ type: 'income', amount: 500, date: d(2026, 12, 1) }),
    // A transfer is net-zero: counted as a row, never as a flow.
    makeExpense({ type: 'transfer', amount: 300, date: d(2026, 11, 5) }),
  ];

  it('should split the period at today, keeping spending and income apart', () => {
    expect(summarizeScheduled(ROWS, NOW)).toEqual({ count: 4, expenses: 406.36, income: 500, throughMonth: 12 });
  });

  it('should report an empty slice when nothing is ahead', () => {
    expect(summarizeScheduled(ROWS, d(2026, 12, 31))).toEqual({ count: 0, expenses: 0, income: 0, throughMonth: null });
  });
});

describe('isScheduledRow', () => {
  it('should call a row scheduled only when it is dated on a later DAY than now', () => {
    expect(isScheduledRow(makeExpense({ amount: -1, date: d(2026, 9, 28) }), NOW)).toBe(true);
    expect(isScheduledRow(makeExpense({ amount: -1, date: d(2026, 8, 20) }), NOW)).toBe(false);
    // Now itself has happened.
    expect(isScheduledRow(makeExpense({ amount: -1, date: NOW }), NOW)).toBe(false);
  });

  it('should not call a row scheduled when it is dated TODAY at a later hour', () => {
    // The fixtures in this file all sit at noon by convention, which is exactly what hid this:
    // a row saved from the dialog carries its creation TIME, and the page's `now` is frozen at
    // mount — so a spesa recorded at 18:42 was «in calendario» until the next reload.
    expect(isScheduledRow(makeExpense({ amount: -1, date: d(2026, 8, 22, 18) }), NOW)).toBe(false);
    expect(isScheduledRow(makeExpense({ amount: -1, date: italy('2026-08-22T23:59:59') }), NOW)).toBe(false);
    // A CSV import lands at noon, so the morning is the mirror case: still today, still booked.
    expect(isScheduledRow(makeExpense({ amount: -1, date: d(2026, 8, 22) }), d(2026, 8, 22, 7))).toBe(false);
    // Tomorrow at midnight (Italian) is the first instant that IS scheduled.
    expect(isScheduledRow(makeExpense({ amount: -1, date: italy('2026-08-23T00:00:00') }), NOW)).toBe(true);
  });

  it('should split today into what is booked, never into what is scheduled', () => {
    // The projection divides by the days elapsed, today included, so today's spending has to be
    // on the paced side of the split or the month-end figure understates it.
    const rows = [
      makeExpense({ type: 'variable', amount: -40, date: d(2026, 8, 22, 19) }),
      makeExpense({ type: 'variable', amount: -60, date: d(2026, 8, 27) }),
    ];
    expect(splitSpendingAtDate(rows, NOW)).toEqual({ spentToDate: 40, scheduled: 60 });
  });
});

describe('resolvePeriodCalendar', () => {
  it('should expose the day and the length of the month only for the current month', () => {
    expect(resolvePeriodCalendar(AUGUST, NOW)).toEqual({ dayOfMonth: 22, daysInMonth: 31 });
    expect(resolvePeriodCalendar({ kind: 'month', year: 2026, month: 7 }, NOW)).toBeNull();
    expect(resolvePeriodCalendar({ kind: 'year', year: 2026 }, NOW)).toBeNull();
  });
});

/**
 * The phone's strip (since 2026-10-12): the trio of THE tile lifted whole. The identity below is
 * the one `CashflowKpiTrio` prints — the compact euro, the «−» U+2212 of the trio on a negative
 * net — so the cell and the KPI it hides can never disagree. Seen red on 2026-10-12 with the
 * strip formatting the three figures with two decimals (`formatCurrency(…, 'EUR', 2)`: «4850,00 €»
 * against the trio's «4850 €»), and with `[]` returned only when BOTH were zero AND transfers were
 * absent (the zero case below).
 */
describe('selectTracciamentoStrip', () => {
  /** Node's Intl writes a narrow no-break space before «€»: both sides read it as a plain one. */
  const plain = (text: string) => text.replace(/[  ]/g, ' ');
  const cellText = (figure: StripFigure) => plain(narrativeToText([formatStripFigure(figure)!]));
  /**
   * What `CashflowKpiTrio` prints for each of the three values — the net through the SAME
   * formatter the tile calls (`formatEuroMinus`, since 2026-10-12): a copy of the tile's formula
   * here would stay green after the tile changed.
   */
  const trioEuro = (value: number) => plain(cachedFormatCurrencyEUR(value, true));
  const trioNet = (net: number) => plain(formatEuroMinus(net));
  const totals = (income: number, expenses: number): PeriodCashflowTotals => ({
    income,
    expenses,
    net: income - expenses,
    savingsRate: income > 0 ? ((income - expenses) / income) * 100 : null,
    coverageRatio: expenses > 0 ? income / expenses : null,
    transferCount: 0,
  });
  const KNOWN = [...Object.values(TRACKING_SECTION_IDS), TRACKING_REST_ID];

  it('should read three cells that open the three rows, lift the trio and pass the strip rules', () => {
    const strip = selectTracciamentoStrip({ totals: totals(4850, 2910) });
    expect(strip.map((figure) => figure.label)).toEqual(['Entrate', 'Spese', 'Risparmio']);
    expect(strip.map((figure) => figure.opens)).toEqual([TRACKING_SECTION_IDS.entrate, TRACKING_SECTION_IDS.spese, TRACKING_SECTION_IDS.risparmio]);
    expect(validateStrip(strip, KNOWN)).toEqual([]);
    expect(liftedBlocks(strip, TRACKING_SECTION_IDS.periodo)).toEqual([TRACKING_TRIO_BLOCK, TRACKING_TRIO_BLOCK, TRACKING_TRIO_BLOCK]);
  });

  it('should print each cell as the trio prints its KPI — positive, negative with the U+2212, zero unsigned', () => {
    const positive = selectTracciamentoStrip({ totals: totals(4850, 2910) });
    expect(cellText(positive[0])).toBe(trioEuro(4850));
    expect(cellText(positive[1])).toBe(trioEuro(2910));
    expect(cellText(positive[2])).toBe(trioNet(1940));
    expect(formatStripFigure(positive[0])!.sign).toBe('positive');
    expect(formatStripFigure(positive[1])!.sign).toBe('negative');
    expect(formatStripFigure(positive[2])!.sign).toBeUndefined();

    const deficit = selectTracciamentoStrip({ totals: totals(302, 656) });
    expect(cellText(deficit[2])).toBe(trioNet(-354));
    expect(cellText(deficit[2])).toMatch(/^−/);

    const balanced = selectTracciamentoStrip({ totals: totals(1200, 1200) });
    expect(cellText(balanced[2])).toBe(trioNet(0));
    expect(cellText(balanced[2])).not.toMatch(/[−+-]/);

    // A net that PRINTS as zero takes no sign either (the printed-zero rule, 2026-10-10): «0 €» in the
    // cell and in the trio. Seen red on 2026-10-12, in the spec's retirement: the trio decided its «−» on the
    // value and printed «−0 €» for −0,3 against the cell's «0 €».
    const nearZero = selectTracciamentoStrip({ totals: totals(1000, 1000.3) });
    expect(cellText(nearZero[2])).toBe('0 €');
    expect(cellText(nearZero[2])).toBe(trioNet(-0.3));
  });

  it('should print an income below zero with its minus, in the loss colour, also with no spending', () => {
    const [income] = selectTracciamentoStrip({ totals: totals(-510, 0) });
    expect(formatStripFigure(income)!.sign).toBe('negative');
    expect(cellText(income)).toBe(trioNet(-510));
  });

  it('should not colour a side that is zero, and lift nothing for a cell without a figure', () => {
    const noIncome = selectTracciamentoStrip({ totals: totals(0, 656) });
    expect(formatStripFigure(noIncome[0])!.sign).toBeUndefined();
    expect(cellText(noIncome[0])).toBe(trioEuro(0));
    expect(formatStripFigure(noIncome[1])!.sign).toBe('negative');
  });

  it('should be no strip at all with nothing in and nothing out — transfers or not (2026-10-12)', () => {
    expect(selectTracciamentoStrip({ totals: totals(0, 0) })).toEqual([]);
    expect(selectTracciamentoStrip({ totals: { ...totals(0, 0), transferCount: 2 } })).toEqual([]);
  });
});

/**
 * «Carica altri» after a save from the «+» (2026-10-12): the feed widens its window in the render
 * to reach the saved row, so the next page counts from what is SHOWN. Seen red the same day, in
 * the spec's retirement, with the page counted from the stored window (`stored + page`: the row at
 * index 50 showed 51 rows and the press left 40).
 */
describe('growFeedWindow', () => {
  it('adds a page to the stored window when nothing widened it', () => {
    expect(growFeedWindow({ stored: 20, shown: 20 })).toBe(20 + FEED_PAGE_SIZE);
    expect(growFeedWindow({ stored: 40, shown: 40, page: 10 })).toBe(50);
  });

  it('never goes below what the feed shows: a saved row past the window starts the next page from there', () => {
    expect(growFeedWindow({ stored: 20, shown: 51 })).toBe(51 + FEED_PAGE_SIZE);
    expect(growFeedWindow({ stored: 20, shown: 51 })).toBeGreaterThanOrEqual(51);
  });
});
