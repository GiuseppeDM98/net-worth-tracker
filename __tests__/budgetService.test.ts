/**
 * Tests for lib/services/budgetService.ts — the client reader and writer of budgets/{userId}.
 * The save is a whole-document replace, so a field the payload omits is erased: what is
 * asserted here is that the reviewed year travels both ways, and only as a number.
 * Seen red on 2026-12-16 with the payload's `reviewedYear` line dropped.
 */

import { beforeEach, describe, expect, it, vi } from 'vitest';

const setDocMock = vi.fn();
let storedData: Record<string, unknown> | null = null;

vi.mock('@/lib/firebase/config', () => ({ db: {} }));
vi.mock('firebase/firestore', () => ({
  doc: (_db: unknown, collection: string, id: string) => ({ path: `${collection}/${id}` }),
  getDoc: () => Promise.resolve({ exists: () => storedData !== null, data: () => storedData }),
  setDoc: (...args: unknown[]) => {
    setDocMock(...args);
    return Promise.resolve();
  },
}));

import { getBudgetConfig, saveBudgetConfig } from '@/lib/services/budgetService';
import type { BudgetItem } from '@/types/budget';

const ITEM: BudgetItem = { id: 'b1', kind: 'expense', scope: 'category', period: 'monthly', categoryId: 'c1', categoryName: 'Spesa', amount: 400, order: 0 };

describe('budgetService — reviewedYear', () => {
  beforeEach(() => {
    setDocMock.mockReset();
    storedData = null;
  });

  it('should send reviewedYear in the payload when it is set', async () => {
    await saveBudgetConfig('u', [ITEM], { overallMonthlyAmount: 2500, reviewedYear: 2026 });
    const [ref, payload] = setDocMock.mock.calls[0] as [{ path: string }, Record<string, unknown>];
    expect(ref.path).toBe('budgets/u');
    expect(payload.reviewedYear).toBe(2026);
    expect(payload.overallMonthlyAmount).toBe(2500);
  });

  it('should leave the key out of the payload when reviewedYear is not set', async () => {
    await saveBudgetConfig('u', [ITEM], { overallMonthlyAmount: 2500 });
    const payload = setDocMock.mock.calls[0][1] as Record<string, unknown>;
    expect('reviewedYear' in payload).toBe(false);
  });

  it('should read reviewedYear as a number', async () => {
    storedData = { userId: 'u', items: [ITEM], reviewedYear: 2026, updatedAt: new Date(2026, 0, 10, 12) };
    expect((await getBudgetConfig('u'))?.reviewedYear).toBe(2026);
  });

  it('should read a reviewedYear that is not a number as absent', async () => {
    storedData = { userId: 'u', items: [ITEM], reviewedYear: '2026', updatedAt: new Date(2026, 0, 10, 12) };
    const config = await getBudgetConfig('u');
    expect(config?.reviewedYear).toBeUndefined();
    expect(config?.items).toHaveLength(1);
  });
});
