/**
 * The yearly PDF measures the year as Rendimenti does (2026-12-04): December is the starting valuation, January the first
 * measured month. Until then the report received the year's snapshots alone and opened in February. Invented figures.
 * Seen red with `context.snapshots` handed to the performance and to the year-over-year rows, and with «ALL» on a past year.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { MonthlySnapshot } from '@/types/assets';
import type { PDFDataContext, SectionSelection } from '@/types/pdf';

const ledger = vi.hoisted(() => ({ expenses: [] as unknown[] }));

vi.mock('@/lib/firebase/config', () => ({ auth: { currentUser: null }, db: {} }));
vi.mock('@/lib/services/assetAllocationService', async (original) => ({
  ...(await original<typeof import('@/lib/services/assetAllocationService')>()),
  getSettings: async () => null,
}));
vi.mock('@/lib/services/pensionContributionReads', () => ({ getPensionContributions: async () => [] }));
vi.mock('@/lib/services/assetTransactionService', () => ({ getAssetTransactions: async () => [] }));
vi.mock('@/lib/services/expenseService', async (original) => ({
  ...(await original<typeof import('@/lib/services/expenseService')>()),
  getAllExpenses: async () => [...ledger.expenses],
  getExpensesByDateRange: async () => [],
}));
vi.mock('@/lib/services/performanceYieldsService', () => ({ fetchPerformanceYields: async () => ({}) }));

import { fetchPDFData } from '@/lib/services/pdfDataService';
import { filterSnapshotsByTime } from '@/lib/utils/pdfTimeFilters';

const snapshot = (year: number, month: number, totalNetWorth: number) =>
  ({ userId: 'u-1', year, month, totalNetWorth, liquidNetWorth: totalNetWorth, illiquidNetWorth: 0, byAssetClass: {}, byAsset: [] }) as unknown as MonthlySnapshot;

// 2024-11 → 2026-04: 10.000 € growing by 100 € a month.
const ALL = Array.from({ length: 18 }, (_, i) => {
  const date = new Date(2024, 10 + i, 1);
  return snapshot(date.getFullYear(), date.getMonth() + 1, 10000 + i * 100);
});
const SECTIONS = { portfolio: false, allocation: false, history: true, cashflow: false, performance: true, fire: false, summary: false } as SectionSelection;

const report = (timeFilter: 'yearly' | 'total', year?: number, all = ALL) =>
  fetchPDFData(
    'u-1',
    { userId: 'u-1', userName: 'Prova', generatedAt: new Date(), snapshots: filterSnapshotsByTime(all, timeFilter, year), allSnapshots: all, assets: [], allocationTargets: {} } as PDFDataContext,
    SECTIONS,
    timeFilter,
    year
  );

describe('the window of the yearly PDF', () => {
  beforeEach(() => void vi.useFakeTimers({ now: new Date(2026, 3, 20, 12), toFake: ['Date'] }));
  afterEach(() => void vi.useRealTimers());

  it('the current year opens on December and measures from January, like «YTD»', async () => {
    const { performance, history } = await report('yearly', 2026);
    expect(performance?.metrics).toMatchObject({ timePeriod: 'YTD', numberOfMonths: 4, startNetWorth: 11300, endNetWorth: 11700 });
    expect(performance?.periodLabel).toBe('YTD 2026');
    expect(history?.yoyComparison).toEqual([expect.objectContaining({ year: 2026, startValue: 11300, endValue: 11700 })]);
    // The rows printed stay the year's own.
    expect(history?.netWorthEvolution).toHaveLength(4);
  });

  it('a past year is its twelve months, with nothing of the year after', async () => {
    const { performance, history } = await report('yearly', 2025);
    expect(performance?.metrics).toMatchObject({ numberOfMonths: 12, startNetWorth: 10100, endNetWorth: 11300 });
    expect(performance?.periodLabel).toBe('Anno 2025');
    expect(history?.yoyComparison).toEqual([expect.objectContaining({ year: 2025, startValue: 10100 })]);
  });

  it('with no December recorded the year opens on its first snapshot', async () => {
    const { performance } = await report('yearly', 2026, ALL.filter((s) => s.year === 2026));
    expect(performance?.metrics).toMatchObject({ numberOfMonths: 3, startNetWorth: 11400 });
  });

  it('the whole history is untouched', async () => {
    const { performance } = await report('total');
    expect(performance?.metrics).toMatchObject({ timePeriod: 'ALL', numberOfMonths: 17, startNetWorth: 10000 });
  });
});

describe('two reports in one visit', () => {
  // The list lived in a module variable until 2026-12-29: the second report missed what was entered after the first.
  it('reads the expenses again for each report', async () => {
    const context = { snapshots: [], allSnapshots: [], assets: [], allocationTargets: {}, generatedAt: new Date(2026, 3, 15, 12) } as unknown as PDFDataContext;
    const sections = { cashflow: true, summary: true } as unknown as SectionSelection;
    const countOf = async () => (await fetchPDFData('u-1', context, sections, 'total')).summary?.dataCompleteness.expenseCount;
    expect(await countOf()).toBe(0);
    ledger.expenses.push({ id: 'e1', type: 'variable', amount: -10, date: new Date(2026, 2, 10, 12), categoryId: 'c', categoryName: 'Ornitorinchi' });
    expect(await countOf()).toBe(1);
    ledger.expenses.length = 0;
  });

  // Three instalments, one paid, one of today, one of thirty years on. Invented.
  it('stops the cashflow at the day of the report', async () => {
    const row = (id: string, date: Date) => ({ id, type: 'debt', amount: -100, date, categoryId: 'c', categoryName: 'Mutuo Ornitorinco' });
    ledger.expenses.push(row('a', new Date(2026, 2, 15, 12)), row('b', new Date(2026, 3, 15, 20)), row('c', new Date(2056, 3, 15, 12)));
    const context = { snapshots: [], allSnapshots: [], assets: [], allocationTargets: {}, generatedAt: new Date(2026, 3, 15, 9) } as unknown as PDFDataContext;
    const { cashflow, summary } = await fetchPDFData('u-1', context, { cashflow: true, summary: true } as unknown as SectionSelection, 'total');
    expect(cashflow).toMatchObject({ totalExpenses: 200, numberOfMonthsTracked: 2, scheduledCount: 1 });
    expect(summary?.dataCompleteness.expenseCount).toBe(2);
    ledger.expenses.length = 0;
  });
});
