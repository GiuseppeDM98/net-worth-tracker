/**
 * The write of a block re-type (lib/services/expenseRetypeService.ts): rows, accounts and loans in
 * ONE transaction, and the Panoramica's summary invalidated after it.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';

type Data = Record<string, unknown>;
const { store, writes, calls, refuse } = vi.hoisted(() => ({
  store: { rows: [] as { id: string; data: Record<string, unknown> }[], assets: {} as Record<string, Record<string, unknown>> },
  writes: {} as Record<string, Record<string, unknown>>,
  calls: [] as string[],
  refuse: { code: null as string | null },
}));

vi.mock('@/lib/firebase/config', () => ({ db: {} }));
vi.mock('@/lib/services/dashboardOverviewInvalidation', () => ({
  invalidateDashboardOverviewSummary: vi.fn(async (ownerId: string, reason: string) => void calls.push(`invalidate:${ownerId}:${reason}`)),
}));
vi.mock('firebase/firestore', () => {
  const snapOf = (ref: { id: string }) => ({ id: ref.id, ref, exists: () => ref.id in store.assets, data: () => store.assets[ref.id] });
  return {
    collection: vi.fn(),
    doc: (_db: unknown, name: string, id: string) => ({ name, id }),
    query: (...args: unknown[]) => args,
    where: (field: string, _op: string, value: unknown) => ({ field, value }),
    deleteField: () => '__deleted__',
    getDocs: vi.fn(async () => ({ docs: store.rows.map(({ id, data }) => ({ id, data: () => data })) })),
    getDoc: vi.fn(async (ref: { id: string }) => {
      // What the rules do with a document that is not there.
      if (refuse.code || !(ref.id in store.assets)) throw Object.assign(new Error('refused'), { code: refuse.code ?? 'permission-denied' });
      return snapOf(ref);
    }),
    runTransaction: async (_db: unknown, run: (tx: unknown) => Promise<void>) => {
      const pending: [string, Data][] = [];
      await run({
        get: async (ref: { id: string }) => snapOf(ref),
        update: (ref: { name: string; id: string }, data: Data) => void pending.push([`${ref.name}/${ref.id}`, data]),
      });
      for (const [path, data] of pending) writes[path] = data;
      calls.push('commit');
    },
  };
});

import { previewExpensesRetype, retypeExpenses } from '@/lib/services/expenseRetypeService';
import { TransferBoundaryError } from '@/lib/services/expenseService';

const PAST = new Date(2026, 4, 10, 12);
const source = { userId: 'owner', categoryId: 'cat-1' };

beforeEach(() => {
  for (const key of Object.keys(writes)) delete writes[key];
  calls.length = 0;
  refuse.code = null;
  store.rows = [{ id: 'r1', data: { type: 'debt', amount: -500, date: PAST, linkedCashAssetId: 'conto', debtAssetId: 'mutuo', debtPrincipalRepaid: 400, debtInterestPaid: 100 } }];
  store.assets = {
    conto: { name: 'Conto Prova', type: 'cash', quantity: 1000.1 },
    mutuo: { name: 'Mutuo Prova', type: 'loan', quantity: 9600 },
  };
});

describe('retypeExpenses', () => {
  it('should write the row, the account and the loan in one commit, then invalidate the summary', async () => {
    expect(await retypeExpenses(source, 'income', 'expense_category_type_changed')).toBe(1);

    expect(writes['expenses/r1']).toMatchObject({ type: 'income', amount: 500, debtAssetId: '__deleted__', debtPrincipalRepaid: '__deleted__' });
    expect(writes['expenses/r1']).not.toHaveProperty('categoryId');
    expect(writes['assets/conto']).toMatchObject({ quantity: 2000.1 });
    expect(writes['assets/mutuo']).toMatchObject({ quantity: 10000 });
    expect(calls).toEqual(['commit', 'invalidate:owner:expense_category_type_changed']);
  });

  it('should move the rows to the destination, the subcategory cleared when there is none', async () => {
    await retypeExpenses(source, 'debt', 'expense_category_moved', { categoryId: 'cat-2', categoryName: 'Svago' });

    expect(writes['expenses/r1']).toMatchObject({ categoryId: 'cat-2', categoryName: 'Svago', subCategoryId: null, subCategoryName: null });
    // The type did not change: the loan keeps its repayment and the account its debit.
    expect(Object.keys(writes)).toEqual(['expenses/r1']);
  });

  it('should still turn the rows when their account no longer exists', async () => {
    delete store.assets.conto;
    await retypeExpenses(source, 'income', 'x');

    expect(writes['expenses/r1']).toMatchObject({ type: 'income' });
    expect(writes['assets/conto']).toBeUndefined();
    expect(writes['assets/mutuo']).toBeDefined();
  });

  it('should write nothing when an account could not be read: a failure is not an absence', async () => {
    refuse.code = 'unavailable';

    await expect(retypeExpenses(source, 'income', 'x')).rejects.toThrow('refused');
    expect(writes).toEqual({});
  });

  it('should refuse the transfer boundary and write nothing', async () => {
    await expect(retypeExpenses(source, 'transfer', 'x')).rejects.toBeInstanceOf(TransferBoundaryError);
    expect(writes).toEqual({});
  });

  it('should write and invalidate nothing without rows', async () => {
    store.rows = [];
    expect(await retypeExpenses(source, 'transfer', 'x')).toBe(0);
    expect(calls).toEqual([]);
  });
});

describe('previewExpensesRetype', () => {
  it('should announce the figures the save will move, without writing', async () => {
    const text = (await previewExpensesRetype(source, 'income')).replace(/ /g, ' ');

    expect(text).toContain('Conto Prova +1000,00 €');
    expect(text).toContain('Mutuo Prova +400,00 €');
    expect(writes).toEqual({});
  });
});
