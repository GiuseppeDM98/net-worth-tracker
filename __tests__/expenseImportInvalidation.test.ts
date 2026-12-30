/**
 * An import writes in batches of 400, and so does «Annulla import». When one batch of an import is refused the
 * rows of the others are taken back, so a second press never writes them twice; when they cannot be, the error
 * carries the batch to undo. The page summaries go stale after the LAST batch has ended.
 * Seen red without the take-back, with the original error in place of ImportInterruptedError, with the undo's
 * invalidation out of its `finally` and with `Promise.all` in place of `settleAll`.
 */
import { beforeEach, expect, it, vi } from 'vitest';

const { order, refused } = vi.hoisted(() => ({ order: [] as string[], refused: { batches: [] as number[], made: 0 } }));
/** The fields a row has been given since the import, by its position. */
const linked = vi.hoisted((): Record<number, Record<string, string>> => ({}));
const giveBack = vi.hoisted(() => vi.fn(async (_owner: string, rows: { id: string }[]) => void order.push(`given back ${rows.map((row) => row.id)}`)));
vi.mock('@/lib/services/expenseDeleteService', () => ({ deleteRowsGivingBack: giveBack }));
vi.mock('@/lib/firebase/config', () => ({ db: {} }));
vi.mock('firebase/firestore', () => ({
  collection: vi.fn(),
  doc: vi.fn(),
  query: vi.fn(),
  where: vi.fn(),
  Timestamp: { fromDate: (date: Date) => date },
  getDocs: vi.fn(async () => ({ empty: false, size: 401, docs: Array.from({ length: 401 }, (_, index) => ({ id: `r${index}`, ref: 'r', data: () => linked[index] ?? {} })) })),
  // The batches named in `refused` (by the order they are made) fail at once, the others land a little later.
  writeBatch: vi.fn(() => {
    const index = refused.made++;
    let kind = '';
    return {
      set: vi.fn(() => void (kind = 'written')),
      delete: vi.fn(() => void (kind = 'removed')),
      commit: async () => {
        if (refused.batches.includes(index)) throw new Error('refused');
        await new Promise((resolve) => setTimeout(resolve, 5));
        order.push(kind);
      },
    };
  }),
}));
vi.mock('@/lib/services/expenseCategoryService', () => ({ createCategory: vi.fn(), newSubCategoryId: vi.fn(), updateCategory: vi.fn() }));
vi.mock('@/lib/services/dashboardOverviewInvalidation', () => ({
  invalidateDashboardOverviewSummary: vi.fn(async (userId: string, reason: string) => void order.push(`${userId} ${reason}`)),
}));

import { commitImportPlan, deleteExpensesByImportBatch, ImportInterruptedError } from '@/lib/services/expenseImportService';
import type { ExpenseCategory } from '@/types/expenses';
import type { ImportPlan } from '@/types/expenseImport';

beforeEach(() => {
  order.length = 0;
  for (const index of Object.keys(linked)) delete linked[Number(index)];
  refused.batches = [];
  refused.made = 0;
});

const CATEGORY = { id: 'c1', name: 'Spesa', type: 'variable', subCategories: [], createdAt: new Date(2026, 0, 10, 12) } as unknown as ExpenseCategory;
const ROWS = Array.from({ length: 401 }, () => ({ categoryId: 'c1', categoryName: 'Spesa', type: 'variable', amount: 10, currency: 'EUR', date: new Date(2026, 5, 10, 12) }));
const PLAN = { categoriesToCreate: [], subCategoriesToCreate: [], validRows: ROWS } as unknown as ImportPlan;
const commit = () => commitImportPlan('u1', PLAN, [CATEGORY]);

it('writes every row and marks the summaries once', async () => {
  await expect(commit()).resolves.toMatchObject({ created: 401 });
  expect(order).toEqual(['written', 'written', 'u1 expense_created']);
});

it('takes back the rows of a half-written import, and says the failure', async () => {
  refused.batches = [0];
  await expect(commit()).rejects.toThrow('refused');
  expect(order).toEqual(['written', 'removed', 'removed', 'u1 expense_deleted']);
});

it('removes nothing when nothing was written', async () => {
  refused.batches = [0, 1];
  await expect(commit()).rejects.toThrow('refused');
  expect(order).toEqual([]);
});

it('hands back the batch when its rows cannot be taken back', async () => {
  refused.batches = [1, 2, 3];
  const failure = await commit().catch((error: unknown) => error);
  expect(failure).toBeInstanceOf(ImportInterruptedError);
  expect((failure as ImportInterruptedError).batch).toMatchObject({ created: 400, importBatchId: expect.any(String) });
  expect(order.at(-1)).toBe('u1 expense_created');
});

// A row given an account, a loan or a fee after the import. Mutation: deleted with the others — the account stays where it moved it.
it('gives back what the rows have moved since, before the others go', async () => {
  Object.assign(linked, { 0: { linkedCashAssetId: 'acc' }, 3: { debtAssetId: 'loan' }, 5: { transferFeeExpenseId: 'f' } });
  expect(await deleteExpensesByImportBatch('u1', 'b1')).toBe(401);
  expect(order).toEqual(['given back r0,r3,r5', 'removed', 'u1 expense_deleted']);
});

it('marks the summaries after a half-done «Annulla import»', async () => {
  refused.batches = [0];
  await expect(deleteExpensesByImportBatch('u1', 'b1')).rejects.toThrow('refused');
  expect(order).toEqual(['removed', 'u1 expense_deleted']);
});
