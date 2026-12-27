/**
 * The FIRE page's cashflow figures computed IN MEMORY from the account's whole expense list
 * (2026-09-29): `selectExpensesBetween` is the twin of `getExpensesByDateRange` (both
 * ends included, the same instants), `computeAnnualCashflowData` the twin of the retired `getAnnualCashflowData`, and `buildFIREData`
 * the twin of the retired `getFIREData` (the snapshot window: eleven months before the first
 * snapshot to the end of the last). Pinned so a page reading `useExpenses` prints what the
 * range queries printed.
 */
import { describe, it, expect, vi } from 'vitest';
import { fromZonedTime } from 'date-fns-tz';

vi.mock('@/lib/firebase/config', () => ({ db: {} }));
vi.mock('firebase/firestore', () => ({}));

import type { Expense } from '@/types/expenses';
import type { MonthlySnapshot } from '@/types/assets';
import { buildFIREData, computeAnnualCashflowData, selectExpensesBetween } from '@/lib/services/fireService';

const NOW = new Date(2026, 8, 29, 12); // 29 September 2026, noon

function row(partial: Partial<Expense> & { date: Date; amount: number; type: Expense['type'] }): Expense {
  return {
    id: `${partial.date.getTime()}-${partial.amount}`,
    userId: 'owner',
    categoryId: partial.type === 'income' ? 'stipendio' : 'spesa',
    categoryName: partial.type === 'income' ? 'Stipendio' : 'Spesa',
    description: '',
    createdAt: partial.date,
    updatedAt: partial.date,
    ...partial,
  } as Expense;
}

const snapshot = (year: number, month: number, totalNetWorth: number): MonthlySnapshot =>
  ({ id: `owner-${year}-${month}`, userId: 'owner', year, month, totalNetWorth, liquidNetWorth: totalNetWorth, illiquidNetWorth: 0, createdAt: new Date(year, month - 1, 28) } as unknown as MonthlySnapshot);

describe('selectExpensesBetween', () => {
  it('keeps both ends of the range, like the Firestore query (>= start, <= end)', () => {
    const start = new Date(2025, 0, 1);
    const end = new Date(2025, 11, 31, 23, 59, 59, 999);
    const rows = [
      row({ date: new Date(2024, 11, 31, 23, 59, 59, 999), amount: -1, type: 'variable' }), // one ms before: out
      row({ date: start, amount: -2, type: 'variable' }), // the first instant: in
      row({ date: end, amount: -3, type: 'variable' }), // the last instant: in
      row({ date: new Date(2026, 0, 1), amount: -4, type: 'variable' }), // the next year: out
    ];
    expect(selectExpensesBetween(rows, start, end).map((r) => r.amount)).toEqual([-2, -3]);
  });
});

describe('computeAnnualCashflowData', () => {
  const months = (year: number, from: number, to: number, spent: number, extra: Partial<Expense> = {}) =>
    Array.from({ length: to - from + 1 }, (_, i) => row({ date: new Date(year, from - 1 + i, 5, 12), amount: -spent, type: 'variable', ...extra }));
  const income = (year: number, month: number, amount: number) => row({ date: new Date(year, month - 1, 27, 12), amount, type: 'income' });

  it('reads last year as it is when every month has spending, whatever this one holds', () => {
    const rows = [...months(2025, 1, 12, 1500), income(2025, 3, 30_000), ...months(2026, 1, 9, 9000)];
    const data = computeAnnualCashflowData(rows, NOW);
    expect(data).toMatchObject({ wholeYear: 2025, months: 12, annualExpensesFromCashflow: 18_000, annualIncome: 30_000, annualSavings: 12_000 });
    expect(data.incomeSources.map((s) => s.categoryId)).toEqual(['stipendio']);
    // A first spending late in January: the account may go on from before.
    const late = [row({ date: new Date(2025, 0, 28, 12), amount: -1500, type: 'variable' }), ...months(2025, 2, 12, 1500)];
    expect(computeAnnualCashflowData(late, NOW)).toMatchObject({ wholeYear: 2025, annualExpensesFromCashflow: 18_000 });
  });

  it('clamps the savings at zero in a year that spent more than it earned', () => {
    expect(computeAnnualCashflowData([...months(2025, 1, 12, 1500), income(2025, 3, 100)], NOW).annualSavings).toBe(0);
  });

  it('brings one month to twelve, never reads it as a year', () => {
    const data = computeAnnualCashflowData([...months(2025, 12, 12, 2500), income(2025, 12, 3000)], new Date(2026, 0, 20, 12));
    expect(data).toMatchObject({ wholeYear: null, months: 1, annualExpensesFromCashflow: 30_000, annualIncome: 36_000, annualSavings: 6000 });
  });

  it('runs across the two years: the longer sample dilutes a one-off', () => {
    // December holds a thirteenth salary; January to March are plain.
    const rows = [...months(2025, 12, 12, 1500), income(2025, 12, 4000), ...months(2026, 1, 3, 1500), ...[1, 2, 3].map((m) => income(2026, m, 2000))];
    const data = computeAnnualCashflowData(rows, new Date(2026, 3, 20, 12));
    expect(data).toMatchObject({ wholeYear: null, months: 4, annualExpensesFromCashflow: 18_000, annualIncome: 30_000 });
  });

  it('keeps the last twelve recorded months', () => {
    // From August 2025 to August 2026, thirteen closed months: the first leaves.
    const data = computeAnnualCashflowData([...months(2025, 8, 8, 9999), ...months(2025, 9, 12, 1000), ...months(2026, 1, 9, 2000)], NOW);
    expect(data).toMatchObject({ wholeYear: null, months: 12, annualExpensesFromCashflow: 4 * 1000 + 8 * 2000 });
  });

  it('leaves out the open month and a row after now', () => {
    const rows = [...months(2026, 1, 8, 100), ...months(2026, 9, 9, 700), ...months(2026, 11, 11, 900)];
    expect(computeAnnualCashflowData(rows, NOW)).toMatchObject({ months: 8, annualExpensesFromCashflow: 1200 });
  });

  it('counts the open month when it is all there is', () => {
    const scheduled = row({ date: new Date(2026, 8, 30, 12), amount: -500, type: 'variable' }); // tomorrow
    expect(computeAnnualCashflowData([...months(2026, 9, 9, 1000), scheduled], NOW)).toMatchObject({ months: 1, annualExpensesFromCashflow: 12_000 });
  });

  it('does not fall on the 1st of a month, before its spending is in', () => {
    const rows = [...months(2025, 12, 12, 2500), ...months(2026, 1, 1, 2500)];
    for (const day of [new Date(2026, 0, 31, 12), new Date(2026, 1, 1, 12), new Date(2026, 2, 1, 12)]) {
      expect(computeAnnualCashflowData(rows, day).annualExpensesFromCashflow).toBeCloseTo(30_000, 6);
    }
  });

  it('leaves a month nobody recorded out of the count, with its income', () => {
    const rows = [...months(2025, 3, 5, 2000), income(2025, 8, 5000), ...months(2025, 11, 12, 2500), ...months(2026, 1, 1, 2500)];
    expect(computeAnnualCashflowData(rows, new Date(2026, 1, 20, 12))).toMatchObject({ months: 6, annualExpensesFromCashflow: 27_000, annualIncome: 0 });
  });

  it('does not take for a recorded month one that holds only what the app dates back', () => {
    const december = [...months(2025, 12, 12, 600)];
    const dividend = income(2025, 1, 80);
    const fee = row({ date: new Date(2025, 1, 14, 12), amount: -5, type: 'variable', feeOfTradeId: 'trade' });
    const rent = months(2025, 1, 12, 900, { type: 'fixed', isRecurring: true, recurringParentId: 'rent', createdAt: new Date(2025, 11, 5, 12) });
    const loan = months(2025, 1, 12, 100, { type: 'debt', isInstallment: true, installmentParentId: 'loan', createdAt: new Date(2025, 11, 5, 12) });
    const rentFees = months(2025, 1, 12, 1, { isRecurring: false, feeOfTransferId: 'rent' });
    // The rent, its fee and the loan count in the month that was recorded: 1601 a month.
    const data = computeAnnualCashflowData([dividend, fee, ...rentFees, ...rent, ...loan, ...december], new Date(2026, 0, 20, 12));
    expect(data).toMatchObject({ wholeYear: null, months: 1, annualExpensesFromCashflow: 19_212, annualIncome: 0 });
  });

  it('lets a series written in time fill up to three quiet months of last year, not a year nobody recorded', () => {
    const rent = months(2025, 1, 12, 1200, { type: 'fixed', isRecurring: true, recurringParentId: 'rent', createdAt: new Date(2024, 11, 20, 12) });
    const data = computeAnnualCashflowData([...rent, ...months(2025, 1, 7, 500), ...months(2025, 11, 12, 500)], new Date(2026, 0, 20, 12));
    expect(data).toMatchObject({ wholeYear: 2025, months: 12, annualExpensesFromCashflow: 12 * 1200 + 9 * 500 });
    const four = computeAnnualCashflowData([...rent, ...months(2025, 1, 6, 500), ...months(2025, 11, 12, 500)], new Date(2026, 0, 20, 12));
    expect(four).toMatchObject({ wholeYear: null, months: 8, annualExpensesFromCashflow: 1700 * 12 });
    // An account born in April that enters its rent from January: those three months were not recorded.
    const backdated = rent.map((occurrence) => ({ ...occurrence, createdAt: new Date(2025, 3, 2, 12) }));
    const april = computeAnnualCashflowData([...backdated, ...months(2025, 4, 12, 500)], new Date(2026, 0, 20, 12));
    expect(april).toMatchObject({ wholeYear: null, months: 9, annualExpensesFromCashflow: 1700 * 12 });
    const december = computeAnnualCashflowData([...rent, ...months(2025, 12, 12, 1700)], new Date(2026, 0, 20, 12));
    expect(december).toMatchObject({ wholeYear: null, months: 1, annualExpensesFromCashflow: 2900 * 12 });
  });

  it('measures an account of series alone on its series, one of income alone on its income', () => {
    const rent = months(2026, 1, 9, 900, { type: 'fixed', isRecurring: true, recurringParentId: 'rent' });
    expect(computeAnnualCashflowData(rent, NOW)).toMatchObject({ months: 8, annualExpensesFromCashflow: 10_800 });
    expect(computeAnnualCashflowData([income(2026, 7, 2000), income(2026, 8, 2000)], NOW)).toMatchObject({ months: 1, annualIncome: 24_000, annualExpensesFromCashflow: 0 });
    // Income in December, spending from January: the spending says which months were recorded.
    expect(computeAnnualCashflowData([income(2025, 12, 2000), ...months(2026, 1, 1, 2500)], new Date(2026, 0, 20, 12))).toMatchObject({ months: 1, annualExpensesFromCashflow: 30_000, annualIncome: 0 });
  });

  it('does not take the last days of the month an account is born in for a whole month', () => {
    const born = row({ date: new Date(2025, 11, 28, 12), amount: -60, type: 'variable' });
    const [first, second] = [row({ date: new Date(2026, 0, 5, 12), amount: -1500, type: 'variable' }), row({ date: new Date(2026, 0, 18, 12), amount: -1000, type: 'variable' })];
    // No whole month yet: December's days and January's so far are one month.
    expect(computeAnnualCashflowData([born, first], new Date(2026, 0, 10, 12))).toMatchObject({ months: 1, annualExpensesFromCashflow: 1560 * 12 });
    expect(computeAnnualCashflowData([born, first, second], new Date(2026, 1, 1, 12))).toMatchObject({ months: 1, annualExpensesFromCashflow: 30_000 });
    // The window opens in January of last year: a late first spending there may go on from before.
    const january = [row({ date: new Date(2025, 0, 28, 12), amount: -1000, type: 'variable' }), ...months(2025, 2, 3, 1000)];
    expect(computeAnnualCashflowData(january, new Date(2026, 0, 20, 12))).toMatchObject({ months: 3, annualExpensesFromCashflow: 12_000 });
    // By the 10th the month counts, on the 11th it does not.
    const eleventh = row({ date: new Date(2025, 11, 11, 12), amount: -1500, type: 'variable' });
    expect(computeAnnualCashflowData([eleventh, first, second], new Date(2026, 1, 1, 12))).toMatchObject({ months: 1, annualExpensesFromCashflow: 30_000 });
    const half = row({ date: new Date(2025, 11, 10, 12), amount: -1500, type: 'variable' });
    expect(computeAnnualCashflowData([half, first, second], new Date(2026, 1, 1, 12))).toMatchObject({ months: 2, annualExpensesFromCashflow: 24_000 });
  });

  it('counts by its days a stretch longer than a month without one whole month in it', () => {
    // 16 December to 31 January: 47 days, a month and a half.
    const rows = [row({ date: new Date(2025, 11, 16, 12), amount: -1550, type: 'variable' }), row({ date: new Date(2026, 0, 31, 12), amount: -3150, type: 'variable' })];
    const data = computeAnnualCashflowData(rows, new Date(2026, 0, 31, 18));
    expect(data.months).toBe(1);
    expect(data.annualExpensesFromCashflow).toBeCloseTo((4700 / 47) * 365, 6);
  });

  it('takes the higher spending of the two readings: a stray row by hand does not silence the series', () => {
    const december = new Date(2026, 11, 27, 12);
    const bills = (from: number) => months(2026, from, 12, 1800, { type: 'fixed', isRecurring: true, recurringParentId: 'bills' });
    // March by hand, then series from September: March and three closed months of series.
    expect(computeAnnualCashflowData([...months(2026, 3, 3, 40), ...bills(9)], december)).toMatchObject({ months: 4, annualExpensesFromCashflow: (40 + 3 * 1800) * 3 });
    // A trial in August, then series alone in the open month.
    const trial = row({ date: new Date(2026, 7, 15, 12), amount: -60, type: 'variable' });
    expect(computeAnnualCashflowData([trial, ...bills(12)], december)).toMatchObject({ months: 1, annualExpensesFromCashflow: 21_600 });
  });

  it('does not take up a month late after a gap for a whole one', () => {
    const november = [28, 29, 30].map((day) => row({ date: new Date(2026, 10, day, 12), amount: -50, type: 'variable' }));
    const rows = [row({ date: new Date(2026, 7, 15, 12), amount: -60, type: 'variable' }), ...november, ...months(2026, 12, 12, 2350)];
    expect(computeAnnualCashflowData(rows, new Date(2026, 11, 27, 12))).toMatchObject({ months: 1, annualExpensesFromCashflow: 30_000 });
    // The same for a lone January at the start of the window.
    const january = row({ date: new Date(2025, 0, 15, 12), amount: -60, type: 'variable' });
    expect(computeAnnualCashflowData([january, ...months(2026, 12, 12, 2500)], new Date(2026, 11, 27, 12))).toMatchObject({ months: 1, annualExpensesFromCashflow: 30_000 });
  });

  it('does not call whole a last year of series entered this January', () => {
    const rent = [...months(2025, 1, 12, 1200, { type: 'fixed', isRecurring: true, createdAt: new Date(2026, 0, 10, 12) }), ...months(2026, 1, 1, 1200, { type: 'fixed', isRecurring: true, createdAt: new Date(2026, 0, 10, 12) })];
    expect(computeAnnualCashflowData(rent, new Date(2026, 0, 20, 12))).toMatchObject({ wholeYear: null, months: 1, annualExpensesFromCashflow: 14_400 });
    const inTime = months(2025, 1, 12, 1200, { type: 'fixed', isRecurring: true });
    expect(computeAnnualCashflowData(inTime, new Date(2026, 0, 20, 12))).toMatchObject({ wholeYear: 2025, annualExpensesFromCashflow: 14_400 });
  });

  it('leaves out a lone late row before a gap: the open month stands alone', () => {
    const december = [row({ date: new Date(2026, 11, 3, 12), amount: -1000, type: 'variable' }), row({ date: new Date(2026, 11, 20, 12), amount: -1500, type: 'variable' })];
    for (const trial of [new Date(2026, 7, 15, 12), new Date(2025, 2, 20, 12)]) {
      const data = computeAnnualCashflowData([row({ date: trial, amount: -60, type: 'variable' }), ...december], new Date(2026, 11, 27, 12));
      expect(data).toMatchObject({ months: 1, annualExpensesFromCashflow: 30_000 });
    }
  });

  it('stays on the months it has when nothing has been spent since', () => {
    expect(computeAnnualCashflowData(months(2025, 12, 12, 2500), NOW)).toMatchObject({ months: 1, annualExpensesFromCashflow: 30_000 });
  });

  it('reads the month on the Italian clock: midnight of the 1st of January is January', () => {
    const midnight = row({ date: fromZonedTime('2026-01-01T00:00:00', 'Europe/Rome'), amount: -500, type: 'variable' });
    expect(computeAnnualCashflowData([...months(2025, 12, 12, 2500), midnight], new Date(2026, 1, 20, 12))).toMatchObject({ months: 2, annualExpensesFromCashflow: 18_000 });
  });

  it('is empty when neither year has a row', () => {
    expect(computeAnnualCashflowData([], NOW)).toEqual({ annualSavings: 0, annualIncome: 0, annualExpensesFromCashflow: 0, wholeYear: null, months: 0, incomeSources: [] });
  });
});

describe('buildFIREData', () => {
  it('reads the chart and the runway off the whole list, the metrics off the projection\'s own base', () => {
    // Twelve monthly snapshots, August 2025 → July 2026: the runway starts at the twelfth.
    const snapshots = Array.from({ length: 12 }, (_, i) => {
      const date = new Date(2025, 7 + i, 1);
      return snapshot(date.getFullYear(), date.getMonth() + 1, 100_000 + i * 1000);
    });
    const rows = [
      row({ date: new Date(2025, 2, 10), amount: -1, type: 'variable' }), // March 2025: in no point, before the runway's window
      // The last day of July 2026 by the ITALIAN clock (the month is read in Rome; built from the
      // process zone this row was August when the suite ran in UTC, 2026-10-08): the last snapshot's month.
      row({ date: fromZonedTime('2026-07-31T23:59:00', 'Europe/Rome'), amount: -1000, type: 'variable' }),
      row({ date: new Date(2026, 7, 1), amount: -1000, type: 'variable' }), // August 2026: after the last snapshot, in no point
    ];
    const data = buildFIREData(snapshots, rows, 111_000, 4, false, NOW);
    expect(data.chartData).toHaveLength(12);
    expect(Math.abs(data.chartData[11].expenses)).toBe(1000);
    expect(data.runwayData).toHaveLength(1);
    expect(data.runwayData[0].trailing12mExpenses).toBe(1000);
    expect(data.metrics.annualExpenses).toBe(computeAnnualCashflowData(rows, NOW).annualExpensesFromCashflow);
  });

  it('answers with no history and null runway when there is no snapshot', () => {
    const data = buildFIREData([], [], 50_000, 4, false, NOW);
    expect(data.chartData).toEqual([]);
    expect(data.runwayData).toEqual([]);
    expect(data.runwaySummary.targetYearsOfExpenses).toBe(25);
  });
});
