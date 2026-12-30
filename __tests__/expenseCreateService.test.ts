import { beforeEach, describe, expect, it, vi } from 'vitest';
import { resetFakeFirestore, store, transaction } from './fixtures/fakeFirestore';

/** New cashflow rows with what they move: the figures are counted on the documents an in-memory Firestore is left with. */
const invalidate = vi.hoisted(() => vi.fn());
vi.mock('@/lib/firebase/config', () => ({ db: {} }));
vi.mock('@/lib/services/dashboardOverviewInvalidation', () => ({ invalidateDashboardOverviewSummary: invalidate }));
vi.mock('@/lib/services/accountPresence', async (original) => {
  const { goneFromStore } = await import('./fixtures/fakeFirestore');
  return { ...(await original<object>()), goneAccountIds: goneFromStore, assertAccountsPresent: async (owner: string, ids: string[]) => { if ((await goneFromStore(owner, ids)).size > 0) throw new Error('gone'); } };
});
vi.mock('firebase/firestore', async () => (await import('./fixtures/fakeFirestore')).fakeFirestore);

import { createExpenseSettledOnDate } from '@/lib/services/expenseCreateService';
import type { ExpenseFee } from '@/lib/services/expenseRowDocs';
import type { ExpenseFormData } from '@/types/expenses';

const OWNER = 'user-1';
const NOW = new Date(2026, 6, 15, 12);
const FEE = { amount: 1, category: { categoryId: 'bank', categoryName: 'Banca', type: 'variable' }, notes: '' } as ExpenseFee;
const form = (overrides: Partial<ExpenseFormData> = {}) => ({ type: 'variable', categoryId: 'c1', amount: 40, currency: 'EUR', date: NOW, linkedCashAssetId: 'acc', ...overrides }) as ExpenseFormData;
const create = (overrides: Partial<ExpenseFormData> = {}, fee?: ExpenseFee) => createExpenseSettledOnDate(OWNER, form(overrides), 'Casa', undefined, NOW, fee);
const balance = (id: string) => store.get(`assets/${id}`)!.quantity;
const rows = () => [...store.keys()].filter((path) => path.startsWith('expenses/')).map((path) => store.get(path)!);
const monthly = (count: number, from: Date) => ({ date: from, isRecurring: true, recurringFrequency: 'monthly' as const, recurringCount: count, recurringDay: 15 });

beforeEach(() => {
  resetFakeFirestore();
  invalidate.mockReset();
  vi.spyOn(console, 'error').mockImplementation(() => {});
  store.set('assets/acc', { userId: OWNER, type: 'cash', quantity: 1000 });
  store.set('assets/house', { userId: OWNER, type: 'realestate', quantity: 500 });
  store.set('assets/loan', { userId: OWNER, type: 'loan', quantity: 10000 });
});

describe('a new row', () => {
  it('should move its account, its fee with it, in one write', async () => {
    const { ids, hasMoved } = await create({}, FEE);
    expect([balance('acc'), hasMoved, transaction.committed]).toEqual([959, true, 1]);
    expect(store.get(`expenses/${ids[0]}`)).toMatchObject({ amount: -40, transferFeeExpenseId: ids[1] });
    expect(invalidate).toHaveBeenCalledWith(OWNER, 'expense_created');
  });

  it('should move both legs of a transfer', async () => {
    await create({ type: 'transfer', transferCashAssetId: 'house' });
    expect([balance('acc'), balance('house')]).toEqual([960, 540]);
  });

  it('should repay its loan, and carry what it repaid', async () => {
    await create({ type: 'debt', amount: 500, debtAssetId: 'loan' });
    expect([balance('acc'), balance('loan')]).toEqual([500, 9500]);
    expect(rows()[0]).toMatchObject({ debtPrincipalRepaid: 500, debtInterestPaid: 0 });
  });

  it('should move nothing with no account, or before its day', async () => {
    expect((await create({ linkedCashAssetId: undefined })).hasMoved).toBe(false);
    expect((await create({ date: new Date(2026, 7, 15, 12) })).hasMoved).toBe(false);
    expect(balance('acc')).toBe(1000);
    expect(rows().map((row) => row.balancePending)).toEqual([undefined, true]);
  });

  // The defect this service was written for: the row in a write of its own, left behind as applied.
  it('should leave nothing behind when it is refused', async () => {
    transaction.refuse = true;
    await expect(create({ type: 'debt', debtAssetId: 'loan' }, FEE)).rejects.toThrow();
    expect([rows().length, balance('acc'), balance('loan')]).toEqual([0, 1000, 10000]);
    expect(invalidate).toHaveBeenCalledTimes(1);
  });

  // Mutation: the row not looked for — the account at 918, the loan repaid twice. In the second case also with the instant
  // of the save looked for on the account: the other writer covers it.
  it.each([
    ['at once', () => {}, 959],
    ['after another writer on the same account', () => Object.assign(store.get('assets/acc')!, { quantity: 949, updatedAt: null }), 949],
  ])('should move once when the answer is lost and the client runs the transaction again %s', async (_case, meanwhile, expected) => {
    Object.assign(transaction, { losesAnswer: true, meanwhile });
    await create({ type: 'debt', debtAssetId: 'loan' }, FEE);
    expect([rows().length, balance('acc'), balance('loan')]).toEqual([2, expected, 9960]);
  });

  // Mutation: the SDK's failure handed on — «Riprova», and a second row.
  it('should say to look before pressing again when nobody ever answers', async () => {
    Object.assign(transaction, { refuse: true, failure: Object.assign(new Error('offline'), { code: 'unavailable' }) });
    await expect(create()).rejects.toThrow('guarda se la registrazione c’è già');
  });
});

describe('a new series', () => {
  it('should move the rows already happened, the loan in date order, and leave the others waiting', async () => {
    store.get('assets/loan')!.debtInterestRate = 12;
    await create({ type: 'debt', amount: 200, debtAssetId: 'loan', ...monthly(4, new Date(2026, 4, 15, 12)) });
    expect(rows().map((row) => row.balancePending ?? false)).toEqual([false, false, false, true]);
    // 1% a month of interest: 100 on 10000, 99 on 9900, 97,99 on 9799.
    expect(rows().map((row) => row.debtPrincipalRepaid)).toEqual([100, 101, 102.01, undefined]);
    expect([balance('acc'), balance('loan')]).toEqual([400, 9696.99]);
  });

  // 720 documents, two writes, both with rows already happened.
  it('should move every row of a series that takes two writes, each beside its fee', async () => {
    await create(monthly(360, new Date(1996, 6, 15, 12)), FEE);
    expect(transaction.committed).toBe(2);
    expect(rows()).toHaveLength(720);
    expect(balance('acc')).toBe(1000 - 360 * 41);
  });

  // Mutations: the take-back left out; the refused write left out of it.
  it('should take back rows and balances when the second write is refused', async () => {
    transaction.refuse = 2;
    await expect(create(monthly(360, new Date(1996, 6, 15, 12)), FEE)).rejects.toThrow();
    expect([rows().length, balance('acc')]).toEqual([0, 1000]);
  });
});
