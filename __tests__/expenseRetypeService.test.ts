/**
 * The write of a block re-type (lib/services/expenseRetypeService.ts): rows, accounts and loans in ONE transaction, on
 * what the rows hold in it. The figures are counted on the documents an in-memory Firestore is left with.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { resetFakeFirestore, store, transaction } from './fixtures/fakeFirestore';

const invalidate = vi.hoisted(() => vi.fn());
vi.mock('@/lib/firebase/config', () => ({ db: {} }));
vi.mock('@/lib/services/dashboardOverviewInvalidation', () => ({ invalidateDashboardOverviewSummary: invalidate }));
vi.mock('firebase/firestore', async () => ({ ...(await import('./fixtures/fakeFirestore')).fakeFirestore }));

import * as firestore from 'firebase/firestore';
import { previewExpensesRetype, retypeExpenses } from '@/lib/services/expenseRetypeService';
import { TransferBoundaryError } from '@/lib/services/expenseService';

const PAST = new Date(2026, 4, 10, 12);
const source = { userId: 'owner', categoryId: 'cat-1' };
const row = () => store.get('expenses/r1')!;
const quantity = (id: string) => store.get(`assets/${id}`)?.quantity;
const picture = () => JSON.stringify([...store]);

beforeEach(() => {
  resetFakeFirestore();
  invalidate.mockReset();
  store.set('expenses/r1', { userId: 'owner', categoryId: 'cat-1', type: 'debt', amount: -500, date: { toDate: () => PAST }, linkedCashAssetId: 'conto', debtAssetId: 'mutuo', debtPrincipalRepaid: 400, debtInterestPaid: 100 });
  store.set('assets/conto', { userId: 'owner', name: 'Conto Prova', type: 'cash', quantity: 1000.1 });
  store.set('assets/mutuo', { userId: 'owner', name: 'Mutuo Prova', type: 'loan', quantity: 9600 });
});

describe('retypeExpenses', () => {
  it('should write the row, the account and the loan in one commit, then invalidate the summary', async () => {
    expect(await retypeExpenses(source, 'income', 'expense_category_type_changed')).toBe(1);

    expect(row()).toMatchObject({ type: 'income', amount: 500, categoryId: 'cat-1' });
    expect(row()).not.toHaveProperty('debtAssetId');
    expect(row()).not.toHaveProperty('debtPrincipalRepaid');
    expect([quantity('conto'), quantity('mutuo'), transaction.committed]).toEqual([2000.1, 10000, 1]);
    expect(invalidate).toHaveBeenCalledWith('owner', 'expense_category_type_changed');
  });

  // Mutation: the plan drawn on the rows read before the transaction — the account at 3000,10, the loan at 10400.
  it('should move the accounts once when the answer is lost and the client runs the transaction again', async () => {
    transaction.losesAnswer = true;
    await retypeExpenses(source, 'income', 'x');
    expect([row().amount, quantity('conto'), quantity('mutuo')]).toEqual([500, 2000.1, 10000]);
  });

  // Same mutation: the row back to 500, the account at 1900,10.
  it('should turn the sum another window had just written', async () => {
    transaction.beforeRead = () => {
      Object.assign(row(), { type: 'fixed', amount: -600, debtAssetId: undefined, debtPrincipalRepaid: undefined });
      store.get('assets/conto')!.quantity = 900.1;
    };
    await retypeExpenses(source, 'income', 'x');
    expect([row().amount, quantity('conto')]).toEqual([600, 2100.1]);
  });

  // Mutation: the accounts of the second reading not compared — the row turned, its new account left where it was.
  it('should start over when a row has just been given another account', async () => {
    store.set('assets/altro', { userId: 'owner', type: 'cash', quantity: 0 });
    let isFirst = true;
    transaction.beforeRead = () => {
      if (isFirst) {
        row().linkedCashAssetId = 'altro';
        store.get('assets/conto')!.quantity = 1500.1;
        store.get('assets/altro')!.quantity = -500;
      }
      isFirst = false;
    };
    await retypeExpenses(source, 'income', 'x');
    expect([quantity('conto'), quantity('altro')]).toEqual([1500.1, 500]);
  });

  it('should move the rows to the destination, the subcategory cleared when there is none', async () => {
    await retypeExpenses(source, 'debt', 'expense_category_moved', { categoryId: 'cat-2', categoryName: 'Svago' });

    expect(row()).toMatchObject({ categoryId: 'cat-2', categoryName: 'Svago', subCategoryId: null, subCategoryName: null });
    // The type did not change: the loan keeps its repayment and the account its debit.
    expect([quantity('conto'), quantity('mutuo')]).toEqual([1000.1, 9600]);
  });

  it('should still turn the rows when their account no longer exists', async () => {
    store.delete('assets/conto');
    await retypeExpenses(source, 'income', 'x');
    expect(row()).toMatchObject({ type: 'income' });
    expect([quantity('conto'), quantity('mutuo')]).toEqual([undefined, 10000]);
  });

  it('should write nothing when an account could not be read: a failure is not an absence', async () => {
    const before = picture();
    vi.spyOn(firestore, 'getDoc').mockRejectedValueOnce(Object.assign(new Error('offline'), { code: 'unavailable' }));
    await expect(retypeExpenses(source, 'income', 'x')).rejects.toThrow('offline');
    expect(picture()).toBe(before);
  });

  it('should mark the summaries stale also when the write fails: the answer may have been lost', async () => {
    transaction.refuse = true;
    await expect(retypeExpenses(source, 'income', 'x')).rejects.toThrow('refused');
    expect(invalidate).toHaveBeenCalledWith('owner', 'x');
  });

  it('should refuse the transfer boundary and write nothing', async () => {
    const before = picture();
    await expect(retypeExpenses(source, 'transfer', 'x')).rejects.toBeInstanceOf(TransferBoundaryError);
    expect(picture()).toBe(before);
  });

  it('should write and invalidate nothing without rows', async () => {
    store.delete('expenses/r1');
    expect(await retypeExpenses(source, 'transfer', 'x')).toBe(0);
    expect(invalidate).not.toHaveBeenCalled();
  });
});

describe('previewExpensesRetype', () => {
  it('should announce the figures the save will move, without writing', async () => {
    const before = picture();
    const text = (await previewExpensesRetype(source, 'income')).replace(/\u00a0/g, ' ');

    expect(text).toContain('Conto Prova +1000,00 €');
    expect(text).toContain('Mutuo Prova +400,00 €');
    expect(picture()).toBe(before);
  });
});
