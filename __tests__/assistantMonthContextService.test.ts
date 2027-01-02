/**
 * Unit tests for buildAssistantMonthContext
 *
 * The service uses Firebase Admin SDK, so we mock adminDb.collection()
 * following the same pattern as dashboardOverviewService.test.ts.
 * All assertions verify bundle shape, data quality flags, cashflow
 * aggregation, and allocation change computation.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// adminDb mock must be hoisted before the service is imported
const {
  snapshotsGetMock,
  expensesGetMock,
  settingsDocGetMock,
  assetsGetMock,
  goalDocGetMock,
  expenseWhereCalls,
  budgetDocGetMock,
  getDashboardOverviewMock,
  pensionGetMock,
  isLedgerInitializedMock,
} = vi.hoisted(() => ({
  isLedgerInitializedMock: vi.fn(() => Promise.resolve(true)),
  pensionGetMock: vi.fn(() => Promise.resolve({ docs: [] as unknown[] })),
  budgetDocGetMock: vi.fn(),
  getDashboardOverviewMock: vi.fn(),
  snapshotsGetMock: vi.fn(),
  expensesGetMock: vi.fn(),
  settingsDocGetMock: vi.fn(),
  assetsGetMock: vi.fn(),
  goalDocGetMock: vi.fn(),
  // Every .where() the expenses query receives, in call order. The date range is the
  // only proof of which window a period builder actually queried — the get() mock
  // returns the same docs whatever the bounds are.
  expenseWhereCalls: [] as Array<{ field: string; op: string; value: unknown }>,
}));

vi.mock('@/lib/firebase/admin', () => ({
  adminDb: {
    collection: vi.fn((name: string) => {
      if (name === 'monthly-snapshots') {
        return {
          where: vi.fn().mockReturnThis(),
          orderBy: vi.fn().mockReturnThis(),
          get: snapshotsGetMock,
        };
      }
      if (name === 'expenses') {
        const chain: Record<string, unknown> = {
          where: vi.fn((field: string, op: string, value: unknown) => {
            expenseWhereCalls.push({ field, op, value });
            return chain;
          }),
          orderBy: vi.fn(() => chain),
          get: expensesGetMock,
        };
        return chain;
      }
      if (name === 'assetAllocationTargets') {
        return {
          doc: vi.fn(() => ({ get: settingsDocGetMock })),
        };
      }
      if (name === 'assets') {
        return {
          where: vi.fn().mockReturnThis(),
          get: assetsGetMock,
        };
      }
      if (name === 'pensionContributions') {
        return { where: vi.fn().mockReturnThis(), get: pensionGetMock };
      }
      if (name === 'budgets') {
        return { doc: vi.fn(() => ({ get: budgetDocGetMock })) };
      }
      if (name === 'goalBasedInvesting') {
        return {
          doc: vi.fn(() => ({ get: goalDocGetMock })),
        };
      }
      return { where: vi.fn().mockReturnThis(), get: vi.fn().mockResolvedValue({ docs: [] }) };
    }),
  },
}));

// firebase/config is imported transitively via dateHelpers (and now via goalMath →
// assetService) — mock to avoid real init.
vi.mock('@/lib/firebase/config', () => ({ auth: { currentUser: null }, db: {} }));
vi.mock('server-only', () => ({}));
// The Panoramica's summary, read by the Registra inputs alone: its own suite covers it.
vi.mock('@/lib/services/dashboardOverviewService', () => ({ getDashboardOverview: getDashboardOverviewMock }));
// Whether the trade ledger exists, read by the Registra inputs alone (its meta document).
vi.mock('@/lib/server/assetTransactionUseCase', () => ({ isLedgerInitialized: isLedgerInitializedMock }));

import {
  buildAssistantHistoryContext,
  buildAssistantMonthContext,
  buildAssistantPeriodRangeContext,
  buildAssistantTodayContext,
  buildAssistantYearContext,
  buildAssistantYtdContext,
  fetchCashflowBlockInputs,
  fetchRegisterInputs,
  fetchSettings,
} from '@/lib/services/assistantMonthContextService';
import { calculateAssetValue } from '@/lib/services/assetService';
import { getItalyDateIso, getItalyMonthBoundsUtc } from '@/lib/utils/dateHelpers';
import { MonthlySnapshot } from '@/types/assets';
import { Expense } from '@/types/expenses';

// ─── Helpers ────────────────────────────────────────────────────────────────

function makeSnapshotDoc(
  year: number,
  month: number,
  totalNetWorth: number,
  byAssetClass: Record<string, number> = {},
  isDummy?: boolean
) {
  const snapshot: Partial<MonthlySnapshot> = {
    userId: 'user1',
    year,
    month,
    isDummy,
    totalNetWorth,
    liquidNetWorth: totalNetWorth,
    illiquidNetWorth: 0,
    byAssetClass,
    byAsset: [],
    assetAllocation: {},
    createdAt: new Date(year, month - 1, 28),
  };
  return { data: () => snapshot };
}

/**
 * Builds an expense doc.
 *
 * `type` is an explicit field on `overrides`, never derived from the sign of `amount`:
 * deriving it would bake the assumption under test (the aggregator classifies by type,
 * not by sign) into the fixture, so a regression could never fail here. It defaults to
 * income for positive amounts purely so the older tests below keep reading naturally.
 */
function makeExpenseDoc(
  amount: number,
  categoryId: string,
  date: Date = new Date(2025, 0, 15),
  overrides: Partial<Expense> = {}
) {
  const expense: Partial<Expense> = {
    id: `exp-${Math.random()}`,
    userId: 'user1',
    type: amount > 0 ? 'income' : 'variable',
    categoryId,
    categoryName: categoryId,
    amount,
    currency: 'EUR',
    date,
    createdAt: date,
    updatedAt: date,
    ...overrides,
  };
  return { id: expense.id, data: () => expense };
}

function mockSnapshots(docs: ReturnType<typeof makeSnapshotDoc>[]) {
  snapshotsGetMock.mockResolvedValue({ docs });
}

function mockExpenses(docs: ReturnType<typeof makeExpenseDoc>[]) {
  expensesGetMock.mockResolvedValue({ docs });
}

function mockSettings(
  dividendIncomeCategoryId?: string,
  extra: Record<string, unknown> = {}
) {
  settingsDocGetMock.mockResolvedValue({
    exists: true,
    data: () => ({ dividendIncomeCategoryId, ...extra }),
  });
}

/** An asset doc as fetchAssets reads it: value = quantity × currentPrice. */
function makeAssetDoc(id: string, assetClass: string, value: number) {
  return {
    id,
    data: () => ({
      userId: 'user1',
      name: id,
      type: 'etf',
      assetClass,
      currency: 'EUR',
      quantity: 1,
      currentPrice: value,
    }),
  };
}

function mockAssets(docs: ReturnType<typeof makeAssetDoc>[]) {
  assetsGetMock.mockResolvedValue({ docs });
}

function mockGoalData(data: unknown | null) {
  goalDocGetMock.mockResolvedValue(
    data === null ? { exists: false } : { exists: true, data: () => data }
  );
}

// ─── Test suite ─────────────────────────────────────────────────────────────

describe('buildAssistantMonthContext', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockSettings(undefined);
    mockAssets([]);
    mockGoalData(null);
  });

  // ── Missing snapshot ──────────────────────────────────────────────────────

  it('returns null snapshots and hasSnapshot=false when no snapshot exists for the month', async () => {
    mockSnapshots([]);
    mockExpenses([]);

    const bundle = await buildAssistantMonthContext('user1', { year: 2025, month: 1 });

    expect(bundle.currentSnapshot).toBeNull();
    expect(bundle.previousSnapshot).toBeNull();
    expect(bundle.dataQuality.hasSnapshot).toBe(false);
    expect(bundle.dataQuality.hasPreviousBaseline).toBe(false);
  });

  it('adds a data quality note when there is no snapshot and no cashflow', async () => {
    mockSnapshots([]);
    mockExpenses([]);

    const bundle = await buildAssistantMonthContext('user1', { year: 2025, month: 1 });

    expect(bundle.dataQuality.notes.some((n) => n.includes('Nessun dato'))).toBe(true);
  });

  // ── Single snapshot (no previous baseline) ───────────────────────────────

  it('handles a single snapshot with no previous baseline', async () => {
    mockSnapshots([makeSnapshotDoc(2025, 3, 100_000)]);
    mockExpenses([]);

    const bundle = await buildAssistantMonthContext('user1', { year: 2025, month: 3 });

    expect(bundle.currentSnapshot?.totalNetWorth).toBe(100_000);
    expect(bundle.previousSnapshot).toBeNull();
    expect(bundle.dataQuality.hasPreviousBaseline).toBe(false);
    // Delta cannot be computed without baseline
    expect(bundle.netWorth.delta).toBeNull();
    expect(bundle.netWorth.deltaPct).toBeNull();
    // Data quality should note the missing baseline
    expect(bundle.dataQuality.notes.some((n) => n.includes('delta percentuale'))).toBe(true);
  });

  // ── Month without cashflow ────────────────────────────────────────────────

  it('returns zero cashflow values when no transactions exist for the month', async () => {
    mockSnapshots([makeSnapshotDoc(2025, 2, 90_000), makeSnapshotDoc(2025, 3, 100_000)]);
    mockExpenses([]);

    const bundle = await buildAssistantMonthContext('user1', { year: 2025, month: 3 });

    expect(bundle.cashflow.totalIncome).toBe(0);
    expect(bundle.cashflow.totalExpenses).toBe(0);
    expect(bundle.cashflow.totalDividends).toBe(0);
    expect(bundle.cashflow.netCashFlow).toBe(0);
    expect(bundle.cashflow.transactionCount).toBe(0);
    expect(bundle.dataQuality.hasCashflowData).toBe(false);
  });

  // ── Month with only dividends ─────────────────────────────────────────────

  it('separates dividends from other income using dividendIncomeCategoryId', async () => {
    mockSettings('cat-div');
    mockSnapshots([makeSnapshotDoc(2025, 2, 100_000), makeSnapshotDoc(2025, 3, 110_000)]);
    mockExpenses([
      makeExpenseDoc(500, 'cat-div'),     // dividend income
      makeExpenseDoc(200, 'cat-div'),     // another dividend
      makeExpenseDoc(1000, 'cat-salary'), // regular income
      makeExpenseDoc(-300, 'cat-rent'),   // expense
    ]);

    const bundle = await buildAssistantMonthContext('user1', { year: 2025, month: 3 });

    expect(bundle.cashflow.totalDividends).toBe(700);
    expect(bundle.cashflow.totalIncome).toBe(1000);
    expect(bundle.cashflow.totalExpenses).toBeCloseTo(-300);
    expect(bundle.cashflow.netCashFlow).toBeCloseTo(700 + 1000 - 300);
    expect(bundle.cashflow.transactionCount).toBe(4);
    expect(bundle.cashflow.expenseTransactionCount).toBe(1);
  });

  // ── Breakdown granularity ─────────────────────────────────────────────────

  it('exposes every category with its subcategories, not just the top five', async () => {
    mockSnapshots([makeSnapshotDoc(2025, 3, 100_000)]);
    mockExpenses([
      makeExpenseDoc(-1180, 'cat-casa', new Date(2025, 2, 5), {
        type: 'fixed',
        categoryName: 'Casa',
        subCategoryId: 'sub-luce',
        subCategoryName: 'Elettricità',
      }),
      makeExpenseDoc(-390, 'cat-casa', new Date(2025, 2, 12), {
        type: 'fixed',
        categoryName: 'Casa',
        subCategoryId: 'sub-bon',
        subCategoryName: 'Bonifica',
      }),
      // Five other categories, each smaller than Casa: under the old top-5 cap the
      // sixth would have vanished from the bundle entirely.
      ...['A', 'B', 'C', 'D', 'E'].map((name, i) =>
        makeExpenseDoc(-(100 + i), `cat-${name}`, new Date(2025, 2, 20), {
          type: 'variable',
          categoryName: name,
        })
      ),
    ]);

    const bundle = await buildAssistantMonthContext('user1', { year: 2025, month: 3 });

    expect(bundle.expensesByCategory).toHaveLength(6);
    const casa = bundle.expensesByCategory.find((c) => c.categoryName === 'Casa');
    expect(casa?.total).toBeCloseTo(-1570);
    expect(casa?.subCategories.map((s) => s.subCategoryName)).toEqual(['Elettricità', 'Bonifica']);
  });

  it('counts a refund booked on a spending category as spending, not income', async () => {
    mockSnapshots([makeSnapshotDoc(2025, 3, 100_000)]);
    mockExpenses([
      makeExpenseDoc(-200, 'cat-cibo', new Date(2025, 2, 5), { type: 'variable' }),
      makeExpenseDoc(50, 'cat-cibo', new Date(2025, 2, 6), { type: 'variable' }), // refund
    ]);

    const bundle = await buildAssistantMonthContext('user1', { year: 2025, month: 3 });

    expect(bundle.cashflow.totalIncome).toBe(0);
    expect(bundle.cashflow.totalExpenses).toBeCloseTo(-250);
  });

  it('adds a data quality note when most spending carries no subcategory', async () => {
    mockSnapshots([makeSnapshotDoc(2025, 3, 100_000)]);
    mockExpenses([
      makeExpenseDoc(-900, 'cat-casa', new Date(2025, 2, 5), { type: 'fixed' }),
      makeExpenseDoc(-100, 'cat-casa', new Date(2025, 2, 6), {
        type: 'fixed',
        subCategoryId: 'sub-luce',
        subCategoryName: 'Elettricità',
      }),
    ]);

    const bundle = await buildAssistantMonthContext('user1', { year: 2025, month: 3 });

    expect(bundle.dataQuality.notes.some((n) => n.includes('sottocategoria assegnata'))).toBe(true);
  });

  it('keeps at most five individual expenses for a month', async () => {
    mockSnapshots([makeSnapshotDoc(2025, 3, 100_000)]);
    mockExpenses(
      Array.from({ length: 8 }, (_, i) =>
        makeExpenseDoc(-(100 + i), 'cat-cibo', new Date(2025, 2, i + 1), { type: 'variable' })
      )
    );

    const bundle = await buildAssistantMonthContext('user1', { year: 2025, month: 3 });

    expect(bundle.topIndividualExpenses).toHaveLength(5);
  });

  // ── Dummy snapshot exclusion ──────────────────────────────────────────────

  it('excludes dummy snapshots from the context', async () => {
    // isDummy=true for March, real snapshot for February
    mockSnapshots([
      makeSnapshotDoc(2025, 2, 90_000),
      makeSnapshotDoc(2025, 3, 999_999, {}, true), // isDummy
    ]);
    mockExpenses([]);

    const bundle = await buildAssistantMonthContext('user1', { year: 2025, month: 3 });

    // The dummy snapshot for March must not be treated as the current snapshot
    expect(bundle.currentSnapshot).toBeNull();
    // February real snapshot must be found as previous
    expect(bundle.previousSnapshot?.totalNetWorth).toBe(90_000);
  });

  // ── Net worth delta ───────────────────────────────────────────────────────

  it('computes correct net worth delta and percentage when both snapshots exist', async () => {
    mockSnapshots([makeSnapshotDoc(2025, 2, 100_000), makeSnapshotDoc(2025, 3, 110_000)]);
    mockExpenses([]);

    const bundle = await buildAssistantMonthContext('user1', { year: 2025, month: 3 });

    expect(bundle.netWorth.start).toBe(100_000);
    expect(bundle.netWorth.end).toBe(110_000);
    expect(bundle.netWorth.delta).toBe(10_000);
    expect(bundle.netWorth.deltaPct).toBeCloseTo(10);
  });

  it('handles negative delta correctly', async () => {
    mockSnapshots([makeSnapshotDoc(2024, 12, 100_000), makeSnapshotDoc(2025, 1, 80_000)]);
    mockExpenses([]);

    const bundle = await buildAssistantMonthContext('user1', { year: 2025, month: 1 });

    expect(bundle.netWorth.delta).toBe(-20_000);
    expect(bundle.netWorth.deltaPct).toBeCloseTo(-20);
  });

  it.each([['of 0 €', 0, 5_000], ['below zero', -1_000, 6_000]])('gives the change with no percentage from a snapshot %s', async (_case, before, delta) => {
    mockSnapshots([makeSnapshotDoc(2024, 12, before), makeSnapshotDoc(2025, 1, 5_000)]);
    mockExpenses([]);

    const bundle = await buildAssistantMonthContext('user1', { year: 2025, month: 1 });

    expect(bundle.netWorth).toEqual({ start: before, end: 5_000, delta, deltaPct: null });
  });

  // ── January → December previous month ────────────────────────────────────

  it('resolves previous month correctly for January (wraps to December of prior year)', async () => {
    mockSnapshots([makeSnapshotDoc(2024, 12, 90_000), makeSnapshotDoc(2025, 1, 95_000)]);
    mockExpenses([]);

    const bundle = await buildAssistantMonthContext('user1', { year: 2025, month: 1 });

    expect(bundle.previousSnapshot?.year).toBe(2024);
    expect(bundle.previousSnapshot?.month).toBe(12);
    expect(bundle.netWorth.start).toBe(90_000);
  });

  // ── Allocation changes ────────────────────────────────────────────────────

  it('computes allocation changes sorted by absolute change descending, capped at 5', async () => {
    const prevByClass = { Azioni: 50_000, Obbligazioni: 30_000, Cash: 20_000 };
    const currByClass = {
      Azioni: 70_000,       // +20k
      Obbligazioni: 28_000, // -2k
      Cash: 15_000,         // -5k
      Crypto: 5_000,        // new (+5k)
      Immobili: 10_000,     // new (+10k)
    };
    mockSnapshots([
      makeSnapshotDoc(2025, 2, 100_000, prevByClass),
      makeSnapshotDoc(2025, 3, 128_000, currByClass),
    ]);
    mockExpenses([]);

    const bundle = await buildAssistantMonthContext('user1', { year: 2025, month: 3 });

    expect(bundle.allocationChanges.length).toBeLessThanOrEqual(5);
    // Top change should be Azioni (+20k)
    expect(bundle.allocationChanges[0].assetClass).toBe('Azioni');
    expect(bundle.allocationChanges[0].absoluteChange).toBe(20_000);
    // Changes should be in descending absolute order
    const abs = bundle.allocationChanges.map((c) => Math.abs(c.absoluteChange!));
    for (let i = 0; i < abs.length - 1; i++) {
      expect(abs[i]).toBeGreaterThanOrEqual(abs[i + 1]);
    }
  });

  it('sets previousValue to null for asset classes that did not exist in the previous snapshot', async () => {
    mockSnapshots([
      makeSnapshotDoc(2025, 2, 100_000, { Azioni: 100_000 }),
      makeSnapshotDoc(2025, 3, 110_000, { Azioni: 100_000, Crypto: 10_000 }),
    ]);
    mockExpenses([]);

    const bundle = await buildAssistantMonthContext('user1', { year: 2025, month: 3 });

    const cryptoChange = bundle.allocationChanges.find((c) => c.assetClass === 'Crypto');
    expect(cryptoChange).toBeDefined();
    expect(cryptoChange!.previousValue).toBeNull();
    expect(cryptoChange!.absoluteChange).toBe(10_000);
  });

  // ── Month boundary: end date covers full last day ─────────────────────────

  it('queries the ITALIAN calendar month, not the process zone\'s (the 1st at Italian midnight is in)', async () => {
    mockSnapshots([]);
    mockExpenses([]);
    expenseWhereCalls.length = 0;

    await buildAssistantMonthContext('user1', { year: 2025, month: 3 });

    // March 2025 in Italy: CET (+01:00) on the 1st, CEST (+02:00) on the 31st. Read as ISO
    // instants so the assertion holds under TZ=UTC and TZ=Europe/Rome alike. Until 2026-10-20 the
    // window was `new Date(2025, 2, 1)` — UTC midnight on Vercel — and a row the form dated
    // «1 marzo» (stored 2025-02-28T23:00:00Z) was filed under February.
    const [start, end] = queriedExpenseBounds();
    expect(start.toISOString()).toBe('2025-02-28T23:00:00.000Z');
    expect(end.toISOString()).toBe('2025-03-31T21:59:59.999Z');
  });

  it('end date is the last millisecond of February 29 in a leap year, in Italy', async () => {
    mockSnapshots([]);
    mockExpenses([]);
    expenseWhereCalls.length = 0;

    await buildAssistantMonthContext('user1', { year: 2024, month: 2 });

    const [, end] = queriedExpenseBounds();
    expect(end.toISOString()).toBe('2024-02-29T22:59:59.999Z');
  });
});

/** The two `date` bounds the last expenses query carried, as Dates, start first. */
function queriedExpenseBounds(): [Date, Date] {
  const bounds = expenseWhereCalls
    .filter((call) => call.field === 'date')
    .map((call) => (call.value as { toDate: () => Date }).toDate());
  expect(bounds).toHaveLength(2);
  return [bounds[0], bounds[1]];
}

// ─── Arbitrary month-window builder (quarters, semesters, and the email periods) ──

describe('buildAssistantPeriodRangeContext', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    expenseWhereCalls.length = 0;
    mockSettings(undefined);
    mockAssets([]);
    mockGoalData(null);
  });

  const Q3_2026 = { year: 2026, startMonth: 7, endMonth: 9, label: 'Q3 2026' };

  it('queries exactly the window months (Q3 = 1 July → 30 September 23:59:59)', async () => {
    mockSnapshots([]);
    mockExpenses([]);

    await buildAssistantPeriodRangeContext('user1', Q3_2026);

    // Italian calendar bounds (CEST, +02:00), as ISO instants so the suite reads the same under
    // TZ=UTC: 1 July 00:00 Rome → 30 September 23:59:59.999 Rome.
    const [start, end] = queriedExpenseBounds();
    expect(start.toISOString()).toBe('2026-06-30T22:00:00.000Z');
    expect(end.toISOString()).toBe('2026-09-30T21:59:59.999Z');
  });

  it('takes the closing snapshot of the window and the one before it opens as the baseline', async () => {
    mockSnapshots([
      makeSnapshotDoc(2026, 6, 180_000), // baseline: month before the window opens
      makeSnapshotDoc(2026, 7, 185_000),
      makeSnapshotDoc(2026, 8, 190_000),
      makeSnapshotDoc(2026, 9, 200_000), // closing snapshot of the window
    ]);
    mockExpenses([]);

    const bundle = await buildAssistantPeriodRangeContext('user1', Q3_2026);

    expect(bundle.previousSnapshot?.month).toBe(6);
    expect(bundle.currentSnapshot?.month).toBe(9);
    expect(bundle.netWorth.start).toBe(180_000);
    expect(bundle.netWorth.end).toBe(200_000);
    expect(bundle.netWorth.delta).toBe(20_000);
    expect(bundle.netWorth.deltaPct).toBeCloseTo(11.11, 2);
  });

  it('crosses the year boundary for a window that opens in January', async () => {
    mockSnapshots([makeSnapshotDoc(2025, 12, 100_000), makeSnapshotDoc(2026, 3, 120_000)]);
    mockExpenses([]);

    const bundle = await buildAssistantPeriodRangeContext('user1', {
      year: 2026,
      startMonth: 1,
      endMonth: 3,
      label: 'Q1 2026',
    });

    expect(bundle.previousSnapshot?.year).toBe(2025);
    expect(bundle.previousSnapshot?.month).toBe(12);
    expect(bundle.netWorth.delta).toBe(20_000);
  });

  it('reconciles structurally: the category totals sum to the stated total', async () => {
    mockSnapshots([makeSnapshotDoc(2026, 9, 200_000)]);
    mockExpenses([
      makeExpenseDoc(-1200, 'cat-casa', new Date(2026, 6, 3), {
        type: 'fixed',
        categoryName: 'Casa',
        subCategoryId: 'sub-affitto',
        subCategoryName: 'Affitto',
      }),
      makeExpenseDoc(-450, 'cat-cibo', new Date(2026, 7, 11), { type: 'variable', categoryName: 'Cibo' }),
      makeExpenseDoc(-90, 'cat-cibo', new Date(2026, 8, 21), { type: 'variable', categoryName: 'Cibo' }),
      makeExpenseDoc(2500, 'cat-stipendio', new Date(2026, 7, 27), {
        type: 'income',
        categoryName: 'Stipendio',
      }),
      // A transfer must stay out of every figure, counts included.
      makeExpenseDoc(500, 'cat-giro', new Date(2026, 8, 2), { type: 'transfer', categoryName: 'Giroconto' }),
    ]);

    const bundle = await buildAssistantPeriodRangeContext('user1', Q3_2026);

    const categorySum = bundle.expensesByCategory.reduce((sum, c) => sum + c.total, 0);
    expect(categorySum).toBeCloseTo(bundle.cashflow.totalExpenses);
    expect(bundle.cashflow.totalExpenses).toBeCloseTo(-1740);
    expect(bundle.cashflow.totalIncome).toBe(2500);
    expect(bundle.cashflow.transactionCount).toBe(4);
    expect(bundle.cashflow.expenseTransactionCount).toBe(3);
  });

  it('declares the window in the data quality notes, so every figure can name it', async () => {
    mockSnapshots([makeSnapshotDoc(2026, 6, 180_000), makeSnapshotDoc(2026, 9, 200_000)]);
    mockExpenses([]);

    const bundle = await buildAssistantPeriodRangeContext('user1', Q3_2026);

    expect(bundle.dataQuality.notes[0]).toContain('Q3 2026');
    expect(bundle.dataQuality.notes[0]).toContain('Luglio');
    expect(bundle.dataQuality.notes[0]).toContain('Settembre');
  });

  it('names the window months that have no snapshot', async () => {
    // August is missing: the window's intermediate patrimony is not observable.
    mockSnapshots([
      makeSnapshotDoc(2026, 6, 180_000),
      makeSnapshotDoc(2026, 7, 185_000),
      makeSnapshotDoc(2026, 9, 200_000),
    ]);
    mockExpenses([]);

    const bundle = await buildAssistantPeriodRangeContext('user1', Q3_2026);

    const note = bundle.dataQuality.notes.find((n) => n.includes('Agosto'));
    expect(note).toBeDefined();
    expect(note).toContain('snapshot');
  });

  it('notes the missing baseline instead of reporting a delta from zero', async () => {
    mockSnapshots([makeSnapshotDoc(2026, 9, 200_000)]);
    mockExpenses([]);

    const bundle = await buildAssistantPeriodRangeContext('user1', Q3_2026);

    expect(bundle.dataQuality.hasPreviousBaseline).toBe(false);
    expect(bundle.netWorth.start).toBeNull();
    expect(bundle.netWorth.delta).toBeNull();
    expect(bundle.dataQuality.notes.some((n) => n.includes('non calcolabile'))).toBe(true);
  });

  it('excludes dummy snapshots from both ends of the window', async () => {
    mockSnapshots([
      makeSnapshotDoc(2026, 6, 180_000),
      makeSnapshotDoc(2026, 9, 999_999, {}, true), // isDummy
    ]);
    mockExpenses([]);

    const bundle = await buildAssistantPeriodRangeContext('user1', Q3_2026);

    expect(bundle.currentSnapshot).toBeNull();
    expect(bundle.dataQuality.hasSnapshot).toBe(false);
  });

  it('keeps a single month window equivalent to the monthly builder', async () => {
    const snapshots = [makeSnapshotDoc(2026, 6, 180_000), makeSnapshotDoc(2026, 7, 185_000)];
    const expenses = [
      makeExpenseDoc(-300, 'cat-cibo', new Date(2026, 6, 4), { type: 'variable', categoryName: 'Cibo' }),
    ];
    mockSnapshots(snapshots);
    mockExpenses(expenses);
    const monthly = await buildAssistantMonthContext('user1', { year: 2026, month: 7 });

    mockSnapshots(snapshots);
    mockExpenses(expenses);
    const range = await buildAssistantPeriodRangeContext('user1', {
      year: 2026,
      startMonth: 7,
      endMonth: 7,
      label: 'Luglio 2026',
    });

    expect(range.netWorth).toEqual(monthly.netWorth);
    expect(range.cashflow).toEqual(monthly.cashflow);
    expect(range.expensesByCategory).toEqual(monthly.expensesByCategory);
    expect(range.selector).toEqual(monthly.selector);
  });

  it('rejects a window that is not a valid month range', async () => {
    mockSnapshots([]);
    mockExpenses([]);

    await expect(
      buildAssistantPeriodRangeContext('user1', { year: 2026, startMonth: 9, endMonth: 7, label: 'X' })
    ).rejects.toThrow();
    await expect(
      buildAssistantPeriodRangeContext('user1', { year: 2026, startMonth: 0, endMonth: 3, label: 'X' })
    ).rejects.toThrow();
  });
});

describe('buildAssistantYearContext', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockSettings(undefined);
    mockAssets([]);
    mockGoalData(null);
  });

  it('keeps more individual expenses than a month does, since the window is twelve times longer', async () => {
    mockSnapshots([makeSnapshotDoc(2025, 12, 100_000)]);
    mockExpenses(
      Array.from({ length: 20 }, (_, i) =>
        makeExpenseDoc(-(100 + i), 'cat-cibo', new Date(2025, i % 12, 5), { type: 'variable' })
      )
    );

    const bundle = await buildAssistantYearContext('user1', 2025);

    expect(bundle.topIndividualExpenses).toHaveLength(10);
  });
});

// ─── Goal-Based Investing block ──────────────────────────────────────────────

// ── The portfolio of today, for a free question with no period (2026-10-20) ─────────────
describe('buildAssistantTodayContext', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('returns the portfolio, the goals and the targets from the documents of today, reading no expenses or snapshots', async () => {
    mockSettings(undefined, { goalBasedInvestingEnabled: true, targets: { equity: 60, bonds: 40 } });
    mockAssets([makeAssetDoc('asset1', 'equity', 10_000)]);
    mockGoalData({
      goals: [{ id: 'casa', name: 'Casa', priority: 'alta', color: '#3B82F6', createdAt: new Date(2025, 0, 1), updatedAt: new Date(2025, 0, 1) }],
      assignments: [{ goalId: 'casa', assetId: 'asset1', percentage: 50 }],
    });

    const context = await buildAssistantTodayContext('user1');

    expect(context.portfolio.holdings.map((h) => h.name)).toEqual(['asset1']);
    expect(context.portfolio.holdings[0]).toMatchObject({ goalAssignedPct: 50, goalFreeEur: 5000 });
    expect(context.portfolio.goalCoverage).toEqual({ totalEur: 10_000, assignedEur: 5000, freeEur: 5000 });
    expect(context.goals?.items.map((g) => g.id)).toEqual(['casa']);
    expect(context.targetAllocationSource).toBe('manual');
    expect(expensesGetMock).not.toHaveBeenCalled();
    expect(snapshotsGetMock).not.toHaveBeenCalled();
  });
});

describe('goals block', () => {
  // asset1 is €10.000 of equity; the goal below has all of it assigned.
  const GOAL_ASSETS = [makeAssetDoc('asset1', 'equity', 10_000)];

  const CASA_GOAL = {
    id: 'casa',
    name: 'Acquisto Casa',
    targetAmount: 100_000,
    targetDate: '2032-06-01',
    priority: 'alta',
    color: '#3B82F6',
    monthlyContribution: 500,
    recommendedAllocation: { bonds: 70, equity: 30 },
    createdAt: new Date(2025, 0, 1),
    updatedAt: new Date(2025, 0, 1),
  };

  const CASA_DOC = {
    goals: [CASA_GOAL],
    assignments: [{ goalId: 'casa', assetId: 'asset1', percentage: 100 }],
  };

  beforeEach(() => {
    vi.clearAllMocks();
    mockSettings(undefined);
    mockAssets(GOAL_ASSETS);
    mockGoalData(null);
    mockSnapshots([makeSnapshotDoc(2025, 3, 100_000, { equity: 100_000 })]);
    mockExpenses([]);
  });

  it('reports goals as null when the feature is disabled, even with a goal document', async () => {
    mockSettings(undefined, { goalBasedInvestingEnabled: false });
    mockGoalData(CASA_DOC);

    const bundle = await buildAssistantMonthContext('user1', { year: 2025, month: 3 });

    expect(bundle.goals).toBeNull();
  });

  it('reports goals as null when the user has no goal document', async () => {
    mockSettings(undefined, { goalBasedInvestingEnabled: true });
    mockGoalData(null);

    const bundle = await buildAssistantMonthContext('user1', { year: 2025, month: 3 });

    expect(bundle.goals).toBeNull();
  });

  it('reports an enabled feature with no goals as an empty list, not as null', async () => {
    mockSettings(undefined, { goalBasedInvestingEnabled: true });
    mockGoalData({ goals: [], assignments: [] });

    const bundle = await buildAssistantMonthContext('user1', { year: 2025, month: 3 });

    expect(bundle.goals).toEqual({
      enabled: true,
      goalDrivenAllocationEnabled: false,
      items: [],
    });
  });

  it('carries each goal with its assigned value and trajectory verdict', async () => {
    mockSettings(undefined, { goalBasedInvestingEnabled: true });
    mockGoalData(CASA_DOC);

    const bundle = await buildAssistantMonthContext('user1', { year: 2025, month: 3 });

    expect(bundle.goals?.items).toHaveLength(1);
    expect(bundle.goals?.items[0]).toMatchObject({
      name: 'Acquisto Casa',
      targetAmount: 100_000,
      targetDateIso: '2032-06-01',
      priority: 'alta',
      currentValue: 10_000,
      monthlyContribution: 500,
      recommendedAllocation: { bonds: 70, equity: 30 },
    });
    // €500/month against a €90.000 gap does not get there — the point of the verdict.
    expect(bundle.goals?.items[0].verdict).toBe('offTrack');
  });

  it('carries the required pace and the projected value for a dated goal', async () => {
    mockSettings(undefined, { goalBasedInvestingEnabled: true });
    mockGoalData(CASA_DOC);

    const bundle = await buildAssistantMonthContext('user1', { year: 2025, month: 3 });

    const item = bundle.goals!.items[0];
    // The three travel together: a required pace without the return it assumes is a
    // number the reader cannot audit.
    expect(item.requiredMonthlyContribution).toBeGreaterThan(500);
    expect(item.projectedValueAtDeadline).toBeGreaterThan(10_000);
    // bonds 70 / equity 30 → 0.7×2.5 + 0.3×7 = 3.85%
    expect(item.assumedAnnualReturn).toBeCloseTo(3.85, 2);
  });

  // The page's figures: Barca, 12.000 € of 20.000, 200 € a month at 4%, seen on 24 December 2026, lands in
  // August 2029 (32 months). Seen red on 2026-12-24 with a divided gap, which says April 2030.
  describe('the arrival the page prints', () => {
    const itemOf = async (extra: Record<string, unknown>, value = 12_000) => {
      mockSettings(undefined, { goalBasedInvestingEnabled: true });
      mockAssets([makeAssetDoc('asset1', 'equity', value)]);
      mockGoalData({
        goals: [{ id: 'barca', name: 'Barca', priority: 'media', color: '#3B82F6', targetAmount: 20_000, ...extra }],
        assignments: [{ goalId: 'barca', assetId: 'asset1', percentage: 100 }],
      });
      return (await buildAssistantMonthContext('user1', { year: 2025, month: 3 })).goals!.items[0];
    };

    beforeEach(() => {
      vi.useFakeTimers({ toFake: ['Date'] });
      vi.setSystemTime(new Date('2026-12-24T11:00:00.000Z'));
    });
    afterEach(() => {
      vi.useRealTimers();
    });

    it('stands in place of a pace once the deadline has gone by', async () => {
      const item = await itemOf({ targetDate: '2026-06-30', monthlyContribution: 200 });
      expect(item).toMatchObject({ verdict: 'offTrack', deadlinePassed: true, projectedArrival: { date: { year: 2029, month: 8 }, monthsLate: 38 }, assumedAnnualReturn: 4 });
      expect(item).not.toHaveProperty('requiredMonthlyContribution');
      expect(item).not.toHaveProperty('projectedValueAtDeadline');
    });

    it('says a deadline has gone by a few euro from the target too', async () => {
      const item = await itemOf({ targetDate: '2026-06-30' }, 19_985);
      expect(item).toMatchObject({ verdict: 'offTrack', deadlinePassed: true, projectedArrival: { date: { year: 2027, month: 1 }, monthsLate: 7 } });
    });

    it('travels beside the pace of a deadline ahead, and alone without a deadline', async () => {
      const ahead = await itemOf({ targetDate: '2028-06-30', monthlyContribution: 200 });
      expect(ahead).toMatchObject({ projectedArrival: { date: { year: 2029, month: 8 }, monthsLate: 14 } });
      expect(ahead.requiredMonthlyContribution).toBeGreaterThan(200);
      expect(ahead).not.toHaveProperty('deadlinePassed');
      expect((await itemOf({ monthlyContribution: 200 })).projectedArrival).toEqual({ date: { year: 2029, month: 8 }, monthsLate: null });
    });

    it('is null for a goal its pace never reaches, absent for one reached', async () => {
      expect((await itemOf({ recommendedAllocation: {} }, 0)).projectedArrival).toEqual({ date: null, monthsLate: null });
      const reached = await itemOf({ targetDate: '2026-06-30' }, 20_000);
      expect(reached.verdict).toBe('reached');
      for (const field of ['projectedArrival', 'requiredMonthlyContribution', 'projectedValueAtDeadline', 'deadlinePassed']) expect(reached).not.toHaveProperty(field);
    });
  });

  it('leaves the trajectory numbers out of a goal that has nothing to project', async () => {
    // No deadline means no annuity to solve: the fields must be absent, not zero.
    mockSettings(undefined, { goalBasedInvestingEnabled: true });
    mockGoalData({
      goals: [
        {
          id: 'senza-data',
          name: 'Senza scadenza',
          targetAmount: 50_000,
          priority: 'media',
          color: '#EF4444',
        },
      ],
      assignments: [],
    });

    const bundle = await buildAssistantMonthContext('user1', { year: 2025, month: 3 });

    const item = bundle.goals!.items[0];
    expect(item).not.toHaveProperty('requiredMonthlyContribution');
    expect(item).not.toHaveProperty('projectedValueAtDeadline');
    // Nothing assigned and nothing paid in: no arrival either, and it is said.
    expect(item.projectedArrival).toEqual({ date: null, monthsLate: null });
    expect(item.verdict).toBe('noDeadline');
  });

  it('omits the optional goal fields that are unset rather than carrying undefined', async () => {
    mockSettings(undefined, { goalBasedInvestingEnabled: true });
    mockGoalData({
      goals: [{ id: 'aperto', name: 'Fondo libero', priority: 'bassa', color: '#64748B' }],
      assignments: [],
    });

    const bundle = await buildAssistantMonthContext('user1', { year: 2025, month: 3 });

    const item = bundle.goals!.items[0];
    expect(item).not.toHaveProperty('targetAmount');
    expect(item).not.toHaveProperty('targetDateIso');
    expect(item.verdict).toBe('noTarget');
  });

  // ── Target allocation source ───────────────────────────────────────────────

  it('keeps the manual targets and says so when goal-driven allocation is off', async () => {
    mockSettings(undefined, {
      goalBasedInvestingEnabled: true,
      goalDrivenAllocationEnabled: false,
      targets: { equity: { targetPercentage: 60 }, bonds: { targetPercentage: 40 } },
    });
    mockGoalData(CASA_DOC);

    const bundle = await buildAssistantMonthContext('user1', { year: 2025, month: 3 });

    expect(bundle.targetAllocationSource).toBe('manual');
    expect(bundle.targetAllocation?.equity.targetPercentage).toBe(60);
  });

  it('replaces the manual targets with the goal-derived ones when the flag is on', async () => {
    mockSettings(undefined, {
      goalBasedInvestingEnabled: true,
      goalDrivenAllocationEnabled: true,
      targets: { equity: { targetPercentage: 60 }, bonds: { targetPercentage: 40 } },
    });
    mockGoalData(CASA_DOC);

    const bundle = await buildAssistantMonthContext('user1', { year: 2025, month: 3 });

    // The single goal's own mix, not the manual 60/40.
    expect(bundle.targetAllocationSource).toBe('goal_driven');
    expect(bundle.targetAllocation?.bonds.targetPercentage).toBe(70);
    expect(bundle.targetAllocation?.equity.targetPercentage).toBe(30);
  });

  it('preserves the user sub-targets underneath a goal-derived class target', async () => {
    mockSettings(undefined, {
      goalBasedInvestingEnabled: true,
      goalDrivenAllocationEnabled: true,
      targets: {
        equity: { targetPercentage: 60, subTargets: { 'Azioni USA': 70 } },
      },
    });
    mockGoalData(CASA_DOC);

    const bundle = await buildAssistantMonthContext('user1', { year: 2025, month: 3 });

    expect(bundle.targetAllocation?.equity).toEqual({
      targetPercentage: 30,
      subTargets: { 'Azioni USA': 70 },
    });
  });

  it('falls back to the manual targets when the goals derive nothing', async () => {
    // An open-ended goal has no gap to weight, so the derivation returns null and the
    // page keeps showing the manual targets — the bundle must agree with it.
    mockSettings(undefined, {
      goalBasedInvestingEnabled: true,
      goalDrivenAllocationEnabled: true,
      targets: { equity: { targetPercentage: 60 } },
    });
    mockGoalData({
      goals: [{ id: 'aperto', name: 'Fondo libero', priority: 'bassa', color: '#64748B' }],
      assignments: [],
    });

    const bundle = await buildAssistantMonthContext('user1', { year: 2025, month: 3 });

    expect(bundle.targetAllocationSource).toBe('manual');
    expect(bundle.targetAllocation?.equity.targetPercentage).toBe(60);
  });

  it('builds the same goals block for a year period', async () => {
    mockSettings(undefined, { goalBasedInvestingEnabled: true });
    mockGoalData(CASA_DOC);
    mockSnapshots([makeSnapshotDoc(2025, 12, 100_000, { equity: 100_000 })]);

    const bundle = await buildAssistantYearContext('user1', 2025);

    expect(bundle.goals?.items[0].name).toBe('Acquisto Casa');
    expect(bundle.goals?.items[0].currentValue).toBe(10_000);
  });
});

// ─── The CASHFLOW 12 MESI block's inputs (2026-11) ─────────────────────────────────────

describe('fetchCashflowBlockInputs', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockSettings('div-cat', { defaultDebitCashAssetId: 'acc-debit', defaultCreditCashAssetId: 'acc-credit', cashflowHistoryStartYear: 2025 });
    mockAssets([makeAssetDoc('acc-debit', 'cash', 1000)]);
    mockExpenses([makeExpenseDoc(-50, 'svago', new Date('2026-05-10T10:00:00Z'), { type: 'variable' })]);
    expenseWhereCalls.length = 0;
  });

  it.each([
    // now, today in Rome, last month of the read (the first is the whole history since 2026-11-07)
    ['2026-11-15T10:00:00Z', '2026-11-15', [2027, 11]],
    ['2026-01-15T10:00:00Z', '2026-01-15', [2027, 1]],
    // 23:30 UTC on 31 October is already 1 November in Rome: the current month is November.
    ['2026-10-31T23:30:00Z', '2026-11-01', [2027, 11]],
  ] as const)('at %s reads ONE window of expenses: the whole history to an Italian end', async (nowIso, todayIso, [ly, lm]) => {
    const result = await fetchCashflowBlockInputs('user1', new Date(nowIso));

    expect(expensesGetMock).toHaveBeenCalledTimes(1);
    const [start, end] = queriedExpenseBounds();
    expect(start.toISOString()).toBe('1970-01-01T00:00:00.000Z');
    expect(end.toISOString()).toBe(getItalyMonthBoundsUtc(ly, lm).end.toISOString());
    expect(expenseWhereCalls.find((call) => call.field === 'userId')?.value).toBe('user1');
    expect(result.todayIso).toBe(todayIso);
    expect(result.expenses).toHaveLength(1);
    expect(result.assets.map((a) => a.id)).toEqual(['acc-debit']);
    expect(result.settings).toMatchObject({
      dividendIncomeCategoryId: 'div-cat',
      cashflowHistoryStartYear: 2025,
      defaultDebitCashAssetId: 'acc-debit',
      defaultCreditCashAssetId: 'acc-credit',
    });
    expect(result.assetValueOf).toBe(calculateAssetValue);
  });
});

// ─── The Registra mode's inputs (2026-11) ──────────────────────────────────────────────

describe('fetchRegisterInputs', () => {
  const STATS = { currentMonth: { income: 2000, expenses: 1500, net: 500 }, previousMonth: { income: 0, expenses: 0, net: 0 } };

  beforeEach(() => {
    vi.clearAllMocks();
    mockSettings(undefined, { defaultDebitCashAssetId: 'acc-debit', costCentersEnabled: true, expenseSplitEnabled: false });
    mockAssets([makeAssetDoc('acc-debit', 'cash', 1000)]);
    mockExpenses([makeExpenseDoc(-50, 'svago', new Date('2026-10-10T10:00:00Z'), { type: 'variable' })]);
    expenseWhereCalls.length = 0;
    getDashboardOverviewMock.mockResolvedValue({ expenseStats: STATS });
    budgetDocGetMock.mockResolvedValue({ exists: false, data: () => undefined });
  });

  it.each([
    // now, the window's first Italian month, the Italian day it ends on
    ['2026-11-01T10:00:00Z', [2025, 12], '2026-11-01'],
    ['2026-01-15T10:00:00Z', [2025, 2], '2026-01-15'],
    // 23:30 UTC on 31 October is already 1 November in Rome.
    ['2026-10-31T23:30:00Z', [2025, 12], '2026-11-01'],
  ] as const)('at %s reads ONE window of expenses: eleven Italian months back to the end of the Italian today', async (nowIso, [fy, fm], todayIso) => {
    const now = new Date(nowIso);
    const result = await fetchRegisterInputs('user1', now);

    expect(expensesGetMock).toHaveBeenCalledTimes(1);
    const [start, end] = queriedExpenseBounds();
    expect(start.toISOString()).toBe(getItalyMonthBoundsUtc(fy, fm).start.toISOString());
    expect(getItalyDateIso(end)).toBe(todayIso);
    expect(getItalyDateIso(new Date(end.getTime() + 1))).not.toBe(todayIso);
    expect(expenseWhereCalls.find((call) => call.field === 'userId')?.value).toBe('user1');
    expect(result.now).toBe(now);
    expect(result.ledgerReady).toBe(true);
    expect(isLedgerInitializedMock).toHaveBeenCalledWith('user1');
    expect(result.recentExpenses).toHaveLength(1);
    expect(result.settings).toMatchObject({ defaultDebitCashAssetId: 'acc-debit', costCentersEnabled: true, expenseSplitEnabled: false });
    expect(result.assetValueOf).toBe(calculateAssetValue);
  });

  it('hands the month the Panoramica’s summary of the same instant, and «no budget» for a missing document', async () => {
    const now = new Date('2026-11-01T10:00:00Z');
    const result = await fetchRegisterInputs('user1', now);
    expect(getDashboardOverviewMock).toHaveBeenCalledWith('user1', { now });
    expect(result.month).toEqual({ stats: STATS, budget: null, budgetFailed: false });
  });

  it('back-fills a legacy budget item as the Budget tab reads it', async () => {
    budgetDocGetMock.mockResolvedValue({
      exists: true,
      data: () => ({ items: [{ id: 'b1', scope: 'category', categoryId: 'cibo', monthlyAmount: 600, order: 0 }], updatedAt: new Date('2026-10-01T10:00:00Z') }),
    });
    const result = await fetchRegisterInputs('user1', new Date('2026-11-01T10:00:00Z'));
    expect(result.month?.budget?.items[0]).toMatchObject({ id: 'b1', amount: 600, period: 'monthly', kind: 'expense' });
  });

  it('still resolves when the summary read rejects: stats null, never a failed stream', async () => {
    getDashboardOverviewMock.mockRejectedValue(new Error('overview failed'));
    const result = await fetchRegisterInputs('user1', new Date('2026-11-01T10:00:00Z'));
    expect(result.month).toEqual({ stats: null, budget: null, budgetFailed: false });
    expect(result.categories).toBeDefined();
  });

  it('still resolves when the budget read rejects, and says so', async () => {
    budgetDocGetMock.mockRejectedValue(new Error('budget failed'));
    const result = await fetchRegisterInputs('user1', new Date('2026-11-01T10:00:00Z'));
    expect(result.month).toMatchObject({ stats: STATS, budget: null, budgetFailed: true });
  });

  it('rejects when a core read does: without the rows no proposal can be made', async () => {
    expensesGetMock.mockRejectedValue(new Error('expenses failed'));
    await expect(fetchRegisterInputs('user1', new Date('2026-11-01T10:00:00Z'))).rejects.toThrow('expenses failed');
  });
});

// Each period builder hands its months to the portfolio block, so a fund's contributions are read by
// the month they moved its value (owner, 2026-11-16: September's contributions recorded on 13 October).
describe('the pension contributions of the period', () => {
  const FUND = { id: 'fund', data: () => ({ userId: 'user1', name: 'Fondo Esempio', type: 'pensionFund', assetClass: 'bonds', currency: 'EUR', quantity: 1, currentPrice: 20_000 }) };
  const CONTRIBUTION = {
    id: 'c1',
    data: () => ({ userId: 'user1', assetId: 'fund', source: 'tfr', amount: 700, taxYear: 2026, deductible: false, date: new Date('2026-09-30T10:00:00.000Z'), createdAt: new Date('2026-10-13T10:00:00.000Z') }),
  };

  beforeEach(() => {
    vi.clearAllMocks();
    mockSettings(undefined);
    mockAssets([FUND] as never);
    mockGoalData(null);
    mockSnapshots([]);
    mockExpenses([]);
    pensionGetMock.mockResolvedValue({ docs: [CONTRIBUTION] });
  });

  it('should read the month by the month the contributions were recorded', async () => {
    const october = await buildAssistantMonthContext('user1', { year: 2026, month: 10 });
    expect(october.portfolio.pension[0].paidInPeriod).toMatchObject({ label: 'ottobre 2026', total: 700 });
    const september = await buildAssistantMonthContext('user1', { year: 2026, month: 9 });
    expect(september.portfolio.pension[0].paidInPeriod).toMatchObject({ label: 'settembre 2026', total: 0 });
  });

  it('should give the year, the window and the history their own months', async () => {
    expect((await buildAssistantYearContext('user1', 2025)).portfolio.pension[0].paidInPeriod).toMatchObject({ label: 'tutto il 2025', total: 0 });
    const q3 = await buildAssistantPeriodRangeContext('user1', { year: 2026, startMonth: 7, endMonth: 9, label: 'Q3 2026' });
    expect(q3.portfolio.pension[0].paidInPeriod).toMatchObject({ label: 'luglio–settembre 2026', total: 0 });
    const q4 = await buildAssistantPeriodRangeContext('user1', { year: 2026, startMonth: 10, endMonth: 12, label: 'Q4 2026' });
    expect(q4.portfolio.pension[0].paidInPeriod).toMatchObject({ label: 'ottobre–dicembre 2026', total: 700 });
    // A contribution recorded in 2025 belongs to the history, not to the running year.
    pensionGetMock.mockResolvedValue({ docs: [CONTRIBUTION, { id: 'c0', data: () => ({ userId: 'user1', assetId: 'fund', source: 'voluntary', amount: 300, taxYear: 2025, deductible: true, date: new Date('2025-06-30T10:00:00.000Z'), createdAt: new Date('2025-07-10T10:00:00.000Z') }) }] });
    expect((await buildAssistantHistoryContext('user1', 2020)).portfolio.pension[0].paidInPeriod).toMatchObject({ label: 'tutta la storia (dal 2020)', total: 1000 });
  });

  it('should name a year by its months while it runs, whole once it is closed', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    try {
      for (const [now, label, total] of [['2026-11-16', 'gennaio–novembre 2026', 700], ['2026-01-20', 'gennaio 2026', 0], ['2027-01-20', 'tutto il 2026', 700]] as const) {
        vi.setSystemTime(new Date(`${now}T10:00:00.000Z`));
        expect((await buildAssistantYearContext('user1', 2026)).portfolio.pension[0].paidInPeriod, now).toMatchObject({ label, total });
      }
    } finally {
      vi.useRealTimers();
    }
  });

  it('should read the running year from January to the Italian month of today', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-11-16T10:00:00.000Z'));
    try {
      expect((await buildAssistantYtdContext('user1')).portfolio.pension[0].paidInPeriod).toMatchObject({ label: 'gennaio–novembre 2026', total: 700 });
      // In January the running year is one month, never «gennaio–gennaio».
      vi.setSystemTime(new Date('2027-01-20T10:00:00.000Z'));
      expect((await buildAssistantYtdContext('user1')).portfolio.pension[0].paidInPeriod).toMatchObject({ label: 'gennaio 2027', total: 0 });
      // The same for a history that begins this year.
      expect((await buildAssistantHistoryContext('user1', 2027)).dataQuality.notes[0]).toContain('da 2027 ad oggi (1 anno).');
      expect((await buildAssistantHistoryContext('user1', 2026)).dataQuality.notes[0]).toContain('da 2026 ad oggi (2 anni).');
    } finally {
      vi.useRealTimers();
    }
  });

  it('should carry no period on the portfolio of today', async () => {
    expect((await buildAssistantTodayContext('user1')).portfolio.pension[0].paidInPeriod).toBeNull();
  });
});

// Every analysis carries the change of its period split as Storico's Driver splits it.
describe('the split of the change in the analysis bundle', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockSettings(undefined);
    mockAssets([]);
    mockGoalData(null);
    mockExpenses([]);
    pensionGetMock.mockResolvedValue({ docs: [] });
  });

  it('should split the month from the snapshot before it', async () => {
    mockSnapshots([makeSnapshotDoc(2026, 9, 10_000), makeSnapshotDoc(2026, 10, 10_500)]);
    const bundle = await buildAssistantMonthContext('user1', { year: 2026, month: 10 });
    expect(bundle.netWorthDrivers).toMatchObject({ from: { year: 2026, month: 9 }, to: { year: 2026, month: 10 }, total: 500 });
  });

  it('should split the year from the December before it, across its months', async () => {
    mockSnapshots([makeSnapshotDoc(2025, 12, 9_000), makeSnapshotDoc(2026, 1, 9_500), makeSnapshotDoc(2026, 2, 10_000)]);
    const bundle = await buildAssistantYearContext('user1', 2026);
    expect(bundle.netWorthDrivers).toMatchObject({ from: { year: 2025, month: 12 }, to: { year: 2026, month: 2 }, total: 1000 });
  });

  it('should name the contributions recorded in the month, from the first month the fund is tracked', async () => {
    const fundSnapshot = (month: number, value: number) => ({
      data: () => ({ userId: 'user1', year: 2026, month, totalNetWorth: value, liquidNetWorth: 0, illiquidNetWorth: value, byAssetClass: {}, assetAllocation: {},
        byAsset: [{ assetId: 'fund', ticker: 'fund', name: 'Fondo Esempio', quantity: value, price: 1, totalValue: value }], createdAt: new Date(2026, month - 1, 28) }),
    });
    mockSnapshots([fundSnapshot(9, 20_000), fundSnapshot(10, 20_700)] as never);
    mockAssets([{ id: 'fund', data: () => ({ userId: 'user1', name: 'Fondo Esempio', type: 'pensionFund', assetClass: 'bonds', currency: 'EUR', quantity: 20_700, currentPrice: 1 }) }] as never);
    pensionGetMock.mockResolvedValue({ docs: [{ id: 'c1', data: () => ({ userId: 'user1', assetId: 'fund', source: 'tfr', amount: 700, taxYear: 2026, deductible: false, date: new Date('2026-09-30T10:00:00.000Z'), createdAt: new Date('2026-10-13T10:00:00.000Z') }) }] });
    const bundle = await buildAssistantMonthContext('user1', { year: 2026, month: 10 });
    expect(bundle.netWorthDrivers).toMatchObject({ total: 700, pensionContributions: 700 });
  });

  // The field left out of `fetchSettings`: the fund is read from its first contribution, and Storico from the stored month.
  it("should start the pension funds' return at the stored month, as Storico does", async () => {
    mockSettings(undefined, { pensionReturnStartMonth: '2026-11' });
    expect((await fetchSettings('user1'))?.pensionReturnStartMonth).toBe('2026-11');
  });

  // Red on 2026-12-23: the only snapshot was both ends, and the model read «Variazione assoluta: 0 €».
  it('should not measure a history of one snapshot against itself', async () => {
    mockSnapshots([makeSnapshotDoc(2025, 12, 9_000), makeSnapshotDoc(2026, 1, 9_500, { equity: 9_500 })]);
    const alone = await buildAssistantHistoryContext('user1', 2026);
    expect(alone.netWorth).toEqual({ start: null, end: 9_500, delta: null, deltaPct: null });
    expect(alone.netWorthDrivers).toBeNull();
    expect(alone.allocationChanges).toEqual([{ assetClass: 'equity', previousValue: null, currentValue: 9_500, absoluteChange: null, percentagePointsChange: null, pension: null }]);
    expect(alone.dataQuality.hasPreviousBaseline).toBe(false);
    expect(alone.dataQuality.notes).toContain('Nessuno snapshot precedente nel periodo: variazione non calcolabile.');

    // Two snapshots of the same value are a measured zero, and stay one.
    mockSnapshots([makeSnapshotDoc(2026, 1, 9_500), makeSnapshotDoc(2026, 2, 9_500)]);
    const flat = await buildAssistantHistoryContext('user1', 2026);
    expect(flat.netWorth).toMatchObject({ start: 9_500, end: 9_500, delta: 0 });
    expect(flat.dataQuality.notes).not.toContain('Nessuno snapshot precedente nel periodo: variazione non calcolabile.');
  });

  it('should carry none without the snapshot before the period, and rank the classes by value', async () => {
    mockSnapshots([makeSnapshotDoc(2026, 10, 10_500, { cash: 500, equity: 10_000 })]);
    const bundle = await buildAssistantMonthContext('user1', { year: 2026, month: 10 });
    expect(bundle.netWorthDrivers).toBeNull();
    expect(bundle.allocationChanges.map((c) => [c.assetClass, c.absoluteChange])).toEqual([['equity', null], ['cash', null]]);
  });
});

// Each class names what the pension funds did in it (owner, 2026-11-16: Azioni and Obbligazioni rose,
// but the pension funds count in those classes and the assistant could not tell contributions from return).
describe('the pension funds in the change by class', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockSettings(undefined);
    mockGoalData(null);
    mockExpenses([]);
  });

  it('should carry, per class, the funds change from the snapshots and the contributions split by composition', async () => {
    const snapshot = (month: number, equity: number, bonds: number, pensionEquity: number, pensionBonds: number) => ({
      data: () => ({ userId: 'user1', year: 2026, month, totalNetWorth: equity + bonds, liquidNetWorth: 0, illiquidNetWorth: 0, byAsset: [], assetAllocation: {},
        byAssetClass: { equity, bonds }, pension: { totalValue: pensionEquity + pensionBonds, byAssetClass: { equity: pensionEquity, bonds: pensionBonds } },
        createdAt: new Date(2026, month - 1, 28) }),
    });
    mockSnapshots([snapshot(9, 50_000, 30_000, 12_000, 8_000), snapshot(10, 51_000, 31_000, 12_700, 8_500)] as never);
    mockAssets([{ id: 'fund', data: () => ({ userId: 'user1', name: 'Fondo Esempio', type: 'pensionFund', assetClass: 'equity', currency: 'EUR', quantity: 1, currentPrice: 21_200,
      composition: [{ assetClass: 'equity', percentage: 60 }, { assetClass: 'bonds', percentage: 40 }] }) }] as never);
    pensionGetMock.mockResolvedValue({ docs: [{ id: 'c1', data: () => ({ userId: 'user1', assetId: 'fund', source: 'tfr', amount: 1000, taxYear: 2026, deductible: false, date: new Date('2026-09-30T10:00:00.000Z'), createdAt: new Date('2026-10-13T10:00:00.000Z') }) }] });

    const bundle = await buildAssistantMonthContext('user1', { year: 2026, month: 10 });
    const byClass = Object.fromEntries(bundle.allocationChanges.map((c) => [c.assetClass, c.pension]));
    expect(byClass.equity).toEqual({ change: 700, paidIn: 600 });
    expect(byClass.bonds).toEqual({ change: 500, paidIn: 400 });
  });

  it('should say nothing of the funds when a snapshot does not record them', async () => {
    mockSnapshots([makeSnapshotDoc(2026, 9, 80_000, { equity: 50_000 }), makeSnapshotDoc(2026, 10, 81_000, { equity: 51_000 })]);
    mockAssets([]);
    pensionGetMock.mockResolvedValue({ docs: [] });
    const bundle = await buildAssistantMonthContext('user1', { year: 2026, month: 10 });
    expect(bundle.allocationChanges[0].pension).toBeNull();
  });
});
