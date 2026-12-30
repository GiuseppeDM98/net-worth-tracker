/**
 * A write of several batches that fails half way has already moved the accounts' figures: the page summaries go
 * stale all the same, and the failure is still said. A renamed sub-category, the move of
 * a house's debt into a loan. Seen red with each invalidation taken out of its `finally`. A new series:
 * expenseCreateService.test.ts.
 */
import { beforeEach, expect, it, vi } from 'vitest';

const { order, state } = vi.hoisted(() => ({ order: [] as string[], state: { made: 0, rows: [] as unknown[] } }));
vi.mock('@/lib/firebase/config', () => ({ db: {} }));
vi.mock('firebase/firestore', async (original) => ({
  ...(await original<typeof import('firebase/firestore')>()),
  collection: vi.fn(),
  doc: vi.fn(() => ({ id: 'new' })),
  query: vi.fn(),
  where: vi.fn(),
  getDocs: vi.fn(async () => ({ empty: false, size: state.rows.length, docs: state.rows })),
  getDocsFromServer: vi.fn(async () => ({ docs: state.rows })),
  getDocFromServer: vi.fn(async () => ({ id: 'home', exists: () => true, data: () => HOUSE })),
  deleteField: vi.fn(),
  deleteDoc: vi.fn(),
  // The first batch lands, the second is refused.
  writeBatch: vi.fn(() => {
    let kind = 'batch';
    return {
      set: vi.fn(),
      update: vi.fn(),
      delete: vi.fn(() => void (kind = 'removed')),
      commit: async () => {
        if (state.made++ === 1) throw new Error('refused');
        order.push(kind);
      },
    };
  }),
}));
vi.mock('@/lib/services/assetService', () => ({ createAsset: vi.fn(async () => 'loan') }));
vi.mock('@/lib/services/dashboardOverviewInvalidation', () => ({
  invalidateDashboardOverviewSummary: vi.fn(async (userId: string, reason: string) => void order.push(`${userId} ${reason}`)),
}));

import { migratePropertyDebtsToLoans } from '@/lib/services/loanMigration';
import { applyAssetSubCategoryPatches } from '@/lib/services/subCategoryRenameService';
import type { Asset } from '@/types/assets';

const HOUSE = { type: 'realestate', name: 'Casa', currency: 'EUR', outstandingDebt: 100_000, debtInterestRate: 2 };
const row = () => ({ id: 'r', ref: {}, data: () => ({}) });

beforeEach(() => {
  order.length = 0;
  state.made = 0;
  state.rows = Array.from({ length: 451 }, row);
  vi.spyOn(console, 'error').mockImplementation(() => {});
});

it.each([
  ['a renamed sub-category', 'renamed', () => applyAssetSubCategoryPatches('u1', (assets) => assets.map(({ id }) => ({ assetId: id, subCategory: 'Nuova' })) as never, 'renamed')],
  ['the debt of a house moved into a loan', 'loan_migration', () => migratePropertyDebtsToLoans('u1', [{ id: 'home', ...HOUSE } as unknown as Asset])],
])('marks the summaries stale after a half-done write: %s', async (_name, reason, write) => {
  await expect(write()).rejects.toThrow();
  expect(order[0]).toMatch(/^(batch|removed)$/);
  expect(order.slice(1)).toEqual([`u1 ${reason}`]);
});
