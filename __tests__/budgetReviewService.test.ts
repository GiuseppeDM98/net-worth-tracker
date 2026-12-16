/**
 * Tests for lib/server/budgetReviewService.ts — the yearly review's input read with Admin, and the mark
 * that a year was reviewed. The readers are mocked: what is asserted is the window asked for (two
 * Italian years), that a missing history never fails the review, and the shape of the merge.
 * Seen red on 2026-12-16 with the window read from 1 January of the reviewed year itself.
 */

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fromZonedTime } from 'date-fns-tz';
import type { BudgetConfig, BudgetHistoryRecord, BudgetItem } from '@/types/budget';

const fetchBudgetConfig = vi.fn<(uid: string) => Promise<BudgetConfig | null>>();
const fetchExpenseCategories = vi.fn<(uid: string) => Promise<never[]>>().mockResolvedValue([]);
const fetchExpenses = vi.fn<(uid: string, start: Date, end: Date) => Promise<never[]>>().mockResolvedValue([]);
const readBudgetHistoryYear = vi.fn<(uid: string, year: number) => Promise<BudgetHistoryRecord[]>>();
const setMock = vi.fn<(data: unknown, options: unknown) => Promise<void>>().mockResolvedValue(undefined);
const docPaths: string[] = [];

vi.mock('server-only', () => ({}));
vi.mock('@/lib/services/assistantMonthContextService', () => ({
  fetchBudgetConfig: (uid: string) => fetchBudgetConfig(uid),
  fetchExpenseCategories: (uid: string) => fetchExpenseCategories(uid),
  fetchExpenses: (uid: string, start: Date, end: Date) => fetchExpenses(uid, start, end),
}));
vi.mock('@/lib/server/budgetHistoryService', () => ({
  readBudgetHistoryYear: (uid: string, year: number) => readBudgetHistoryYear(uid, year),
}));
vi.mock('@/lib/firebase/admin', () => ({
  adminDb: {
    collection: (name: string) => ({
      doc: (id: string) => {
        docPaths.push(`${name}/${id}`);
        return { set: (data: unknown, options: unknown) => setMock(data, options) };
      },
    }),
  },
}));

import { fetchBudgetReviewInput, markBudgetReviewed } from '@/lib/server/budgetReviewService';

const food: BudgetItem = { id: 'food', kind: 'expense', scope: 'category', period: 'monthly', categoryId: 'c-food', categoryName: 'Spesa', amount: 400, order: 0 };
const CONFIG: BudgetConfig = { userId: 'u', items: [food], overallMonthlyAmount: 2500, updatedAt: new Date(2026, 11, 1, 12) };

beforeEach(() => {
  fetchBudgetConfig.mockReset();
  readBudgetHistoryYear.mockReset();
  fetchExpenses.mockClear();
  setMock.mockClear();
  docPaths.length = 0;
});

describe('fetchBudgetReviewInput', () => {
  it('asks the rows from the Italian midnight of 1 January of the year before to the last millisecond of the year', async () => {
    fetchBudgetConfig.mockResolvedValue(CONFIG);
    readBudgetHistoryYear.mockResolvedValue([]);
    await fetchBudgetReviewInput('u', 2026);
    const [uid, start, end] = fetchExpenses.mock.calls[0];
    expect(uid).toBe('u');
    expect(start.toISOString()).toBe(fromZonedTime('2025-01-01T00:00:00.000', 'Europe/Rome').toISOString());
    expect(end.toISOString()).toBe(fromZonedTime('2026-12-31T23:59:59.999', 'Europe/Rome').toISOString());
  });

  it('names the items the history saw at another amount', async () => {
    fetchBudgetConfig.mockResolvedValue(CONFIG);
    readBudgetHistoryYear.mockResolvedValue([
      { userId: 'u', month: '2026-09', items: [{ ...food, amount: 300 }], alertsEnabled: true, alertThresholds: [50], capturedAt: new Date(2026, 8, 30, 12) },
    ]);
    const input = await fetchBudgetReviewInput('u', 2026);
    expect(readBudgetHistoryYear).toHaveBeenCalledWith('u', 2026);
    expect(input.changedItemIds).toEqual(new Set(['food']));
  });

  it('gives an empty set of changed items, and the input all the same, when the history read fails', async () => {
    fetchBudgetConfig.mockResolvedValue(CONFIG);
    readBudgetHistoryYear.mockRejectedValue(new Error('unavailable'));
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const input = await fetchBudgetReviewInput('u', 2026);
    errorSpy.mockRestore();
    expect(input.year).toBe(2026);
    expect(input.config).toBe(CONFIG);
    expect(input.changedItemIds.size).toBe(0);
  });

  it('passes a missing configuration as null', async () => {
    fetchBudgetConfig.mockResolvedValue(null);
    readBudgetHistoryYear.mockResolvedValue([]);
    const input = await fetchBudgetReviewInput('u', 2026);
    expect(input.config).toBeNull();
    expect(input.changedItemIds.size).toBe(0);
  });
});

describe('markBudgetReviewed', () => {
  it('merges the reviewed year into budgets/{uid}, leaving the items alone', async () => {
    await markBudgetReviewed('u', 2026);
    expect(docPaths).toEqual(['budgets/u']);
    const [data, options] = setMock.mock.calls[0] as [Record<string, unknown>, unknown];
    expect(options).toEqual({ merge: true });
    expect(Object.keys(data).sort()).toEqual(['reviewedYear', 'updatedAt', 'userId']);
    expect(data).toMatchObject({ userId: 'u', reviewedYear: 2026 });
    expect(data.updatedAt).toBeInstanceOf(Date);
  });
});
