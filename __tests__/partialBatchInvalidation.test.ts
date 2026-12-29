/**
 * A write of several batches that fails half way has already moved the accounts' figures: the page summaries go
 * stale all the same, and the failure is still said. The series of expenses, a renamed sub-category, the move of
 * a house's debt into a loan. A series refused half way is also taken back, each occurrence in the batch of its
 * fee. Seen red with each invalidation taken out of its `finally`, without the take-back, and with the fees
 * written after every occurrence.
 */
import { beforeEach, expect, it, vi } from 'vitest';

const { order, state } = vi.hoisted(() => ({ order: [] as string[], state: { made: 0, rows: [] as unknown[], sets: [] as unknown[][] } }));
vi.mock('@/lib/firebase/config', () => ({ db: {} }));
vi.mock('firebase/firestore', async (original) => ({
  ...(await original<typeof import('firebase/firestore')>()),
  collection: vi.fn(),
  doc: vi.fn(() => ({ id: 'new' })),
  query: vi.fn(),
  where: vi.fn(),
  getDocs: vi.fn(async () => ({ empty: false, size: state.rows.length, docs: state.rows })),
  getDocsFromServer: vi.fn(async () => ({ docs: state.rows })),
  getDocFromServer: vi.fn(async () => ({ exists: () => true, data: () => HOUSE })),
  deleteField: vi.fn(),
  // The first batch lands, the second is refused.
  writeBatch: vi.fn(() => {
    const sets: unknown[] = [];
    let kind = 'batch';
    return {
      set: vi.fn((_ref: unknown, data: unknown) => void sets.push(data)),
      update: vi.fn(),
      delete: vi.fn(() => void (kind = 'removed')),
      commit: async () => {
        if (state.made++ === 1) throw new Error('refused');
        order.push(kind);
        if (sets.length) state.sets.push(sets);
      },
    };
  }),
}));
vi.mock('@/lib/services/assetService', () => ({ createAsset: vi.fn(async () => 'loan') }));
vi.mock('@/lib/services/dashboardOverviewInvalidation', () => ({
  invalidateDashboardOverviewSummary: vi.fn(async (userId: string, reason: string) => void order.push(`${userId} ${reason}`)),
}));

import { createExpense, createExpenseSettledOnDate, deleteInstallmentExpenses, deleteRecurringExpenses } from '@/lib/services/expenseService';
import { migratePropertyDebtsToLoans } from '@/lib/services/loanMigration';
import { applyAssetSubCategoryPatches } from '@/lib/services/subCategoryRenameService';
import type { Asset } from '@/types/assets';
import type { ExpenseFormData } from '@/types/expenses';
import type { ExpenseFee } from '@/lib/services/expenseService';

const HOUSE = { type: 'realestate', name: 'Casa', currency: 'EUR', outstandingDebt: 100_000, debtInterestRate: 2 };
const row = () => ({ id: 'r', ref: {}, data: () => ({}) });

beforeEach(() => {
  order.length = 0;
  state.made = 0;
  state.sets = [];
  state.rows = Array.from({ length: 451 }, row);
  vi.spyOn(console, 'error').mockImplementation(() => {});
});

const FORM = { type: 'variable', categoryId: 'c1', amount: 451, currency: 'EUR', date: new Date(2026, 0, 10, 12) };

it.each([
  ['a series of instalments deleted', 'expense_deleted', () => deleteInstallmentExpenses('u1', 'p')],
  ['a recurring series deleted', 'expense_deleted', () => deleteRecurringExpenses('u1', 'p')],
  ['a renamed sub-category', 'renamed', () => applyAssetSubCategoryPatches('u1', (assets) => assets.map(({ id }) => ({ assetId: id, subCategory: 'Nuova' })) as never, 'renamed')],
  ['the debt of a house moved into a loan', 'loan_migration', () => migratePropertyDebtsToLoans('u1', [{ id: 'home', ...HOUSE } as unknown as Asset])],
])('marks the summaries stale after a half-done write: %s', async (_name, reason, write) => {
  await expect(write()).rejects.toThrow();
  expect(order[0]).toMatch(/^(batch|removed)$/);
  expect(order.slice(1)).toEqual([`u1 ${reason}`]);
});

const FEE = { amount: 1, category: { categoryId: 'fee', categoryName: 'Commissioni', type: 'variable' }, notes: '' } as unknown as ExpenseFee;
it.each([
  ['instalments', () => createExpense('u1', { ...FORM, isInstallment: true, installmentCount: 451, installmentMode: 'auto', installmentTotalAmount: 451 } as unknown as ExpenseFormData, 'Spesa')],
  ['a recurring series with its fees', () => createExpenseSettledOnDate('u1', { ...FORM, isRecurring: true, recurringFrequency: 'monthly', recurringCount: 360 } as unknown as ExpenseFormData, 'Spesa', undefined, new Date(2026, 0, 10, 12), FEE)],
])('takes back the first batch of a series refused half way: %s', async (_name, write) => {
  await expect(write()).rejects.toThrow();
  expect(order).toEqual(['batch', 'removed', 'u1 expense_created']);
});

it('writes each occurrence in the batch of its own fee', async () => {
  state.made = 2;
  await createExpenseSettledOnDate('u1', { ...FORM, isRecurring: true, recurringFrequency: 'monthly', recurringCount: 360 } as unknown as ExpenseFormData, 'Spesa', undefined, new Date(2026, 0, 10, 12), FEE);
  expect(state.sets.map((sets) => sets.length)).toEqual([450, 270]);
  for (const sets of state.sets) expect(sets.filter((data) => (data as { categoryId: string }).categoryId === 'fee')).toHaveLength(sets.length / 2);
});
