import { beforeEach, describe, expect, it, vi } from 'vitest';
import { resetFakeFirestore, store, transaction } from './fixtures/fakeFirestore';

/** The deletion of cashflow rows: the figures are counted on the documents an in-memory Firestore is left with. */
const invalidate = vi.hoisted(() => vi.fn());
vi.mock('@/lib/firebase/config', () => ({ db: {} }));
vi.mock('@/lib/services/dashboardOverviewInvalidation', () => ({ invalidateDashboardOverviewSummary: invalidate }));
vi.mock('@/lib/services/accountPresence', async (original) => ({ ...(await original<object>()), goneAccountIds: (await import('./fixtures/fakeFirestore')).goneFromStore }));
vi.mock('firebase/firestore', async () => (await import('./fixtures/fakeFirestore')).fakeFirestore);

import { deleteRowsGivingBack } from '@/lib/services/expenseDeleteService';

const OWNER = 'user-1';
const plant = (id: string, row: Record<string, unknown> = {}) =>
  store.set(`expenses/${id}`, { userId: OWNER, type: 'variable', amount: -40, linkedCashAssetId: 'acc', ...row });
const balance = (id: string) => store.get(`assets/${id}`)!.quantity;
const rowIds = () => [...store.keys()].filter((path) => path.startsWith('expenses/')).map((path) => path.slice(9));
const remove = (...ids: string[]) => deleteRowsGivingBack(OWNER, ids.map((id) => ({ id })));

beforeEach(() => {
  resetFakeFirestore();
  invalidate.mockClear();
  store.set('assets/acc', { userId: OWNER, type: 'cash', quantity: 960 });
  store.set('assets/other', { userId: OWNER, type: 'cash', quantity: 500 });
});

describe('one row', () => {
  it('gives its account back what it moved, and marks the summaries stale', async () => {
    plant('row');
    await remove('row');
    expect(balance('acc')).toBe(1000);
    expect(rowIds()).toEqual([]);
    // The defect this service was written for: the balances in a transaction of their own, and the rows after them.
    expect(transaction.committed).toBe(1);
    expect(invalidate).toHaveBeenCalledWith(OWNER, 'expense_deleted');
  });

  it('leaves everything as it was when it is refused, and gives the money back once at the next attempt', async () => {
    plant('row');
    transaction.refuse = true;
    await expect(remove('row')).rejects.toThrow('refused');
    expect([balance('acc'), rowIds()]).toEqual([960, ['row']]);
    transaction.refuse = false;
    await remove('row');
    expect(balance('acc')).toBe(1000);
  });

  // Two windows in the same instant: the other one lands between this one's reads and its transaction.
  it('gives nothing back when another window deletes it first', async () => {
    plant('row');
    transaction.beforeRead = () => {
      if (store.delete('expenses/row')) store.get('assets/acc')!.quantity = 1000;
    };
    await remove('row');
    expect(balance('acc')).toBe(1000);
  });

  // Mutation: the row read before the transaction given back (990).
  it('gives back what it holds at that moment', async () => {
    plant('row');
    transaction.beforeRead = () => {
      plant('row', { amount: -50 });
      store.get('assets/acc')!.quantity = 950;
    };
    await remove('row');
    expect(balance('acc')).toBe(1000);
  });

  it('gives back both accounts of a transfer, nothing for a row still waiting for its date, nothing to an account that is gone', async () => {
    plant('transfer', { type: 'transfer', amount: 100, transferCashAssetId: 'other' });
    plant('waiting', { balancePending: true });
    plant('orphan', { linkedCashAssetId: 'never' });
    await remove('transfer', 'waiting', 'orphan');
    expect([balance('acc'), balance('other')]).toEqual([1060, 400]);
    expect(rowIds()).toEqual([]);
  });
});

describe('its fee', () => {
  it('goes with it, given back too, also when it was added a moment before', async () => {
    plant('row');
    let isFirst = true;
    transaction.beforeRead = () => {
      if (!isFirst) return;
      isFirst = false;
      plant('row', { transferFeeExpenseId: 'fee' });
      plant('fee', { amount: -2, feeOfTransferId: 'row' });
      store.get('assets/acc')!.quantity = 958;
    };
    await remove('row');
    expect(balance('acc')).toBe(1000);
    expect(rowIds()).toEqual([]);
  });

  it('deleted alone leaves its row, no longer pointing at it', async () => {
    plant('row', { transferFeeExpenseId: 'fee' });
    plant('fee', { amount: -2, feeOfTransferId: 'row' });
    await remove('fee');
    expect(balance('acc')).toBe(962);
    expect(store.get('expenses/row')).not.toHaveProperty('transferFeeExpenseId');
  });

  it('deleted alone leaves its row pointing at another fee', async () => {
    plant('row', { transferFeeExpenseId: 'fee' });
    plant('fee', { amount: -2, feeOfTransferId: 'row' });
    plant('double', { amount: -2, feeOfTransferId: 'row' });
    await remove('double');
    expect(store.get('expenses/row')).toMatchObject({ transferFeeExpenseId: 'fee' });
  });

  it('deleted alone when its row is already gone is just deleted', async () => {
    plant('fee', { amount: -2, feeOfTransferId: 'gone' });
    await remove('fee');
    expect([balance('acc'), rowIds()]).toEqual([962, []]);
  });
});

it('gives a loan back the principal its rows repaid, and nothing to one that is gone', async () => {
  store.set('assets/loan', { userId: OWNER, type: 'loan', quantity: 9000 });
  plant('one', { type: 'debt', amount: -520, debtAssetId: 'loan', debtPrincipalRepaid: 500 });
  plant('two', { type: 'debt', amount: -520, debtAssetId: 'loan', debtPrincipalRepaid: 500 });
  plant('lost', { type: 'debt', amount: -520, debtAssetId: 'never', debtPrincipalRepaid: 500 });
  await remove('one', 'two', 'lost');
  expect([balance('loan'), balance('acc')]).toEqual([10000, 2520]);
});

describe('a series longer than one transaction', () => {
  const ids = Array.from({ length: 201 }, (_, index) => `r${index}`);

  // The second transaction is refused: 200 rows gone and given back, one left with its money. Mutation: the balances of all of them first.
  it('stays consistent when it stops half way, and the next attempt finishes it', async () => {
    for (const id of ids) plant(id, { amount: -1 });
    store.get('assets/acc')!.quantity = 799;
    transaction.beforeRead = () => (transaction.refuse = transaction.committed === 1);
    await expect(remove(...ids)).rejects.toThrow('refused');
    expect([balance('acc'), rowIds()]).toEqual([999, ['r200']]);
    expect(invalidate).toHaveBeenCalledOnce();
    transaction.beforeRead = () => (transaction.refuse = false);
    await remove(...ids);
    expect([balance('acc'), rowIds()]).toEqual([1000, []]);
  });
});

describe('the transfer of a pension contribution', () => {
  const RECORDED = new Date(2026, 5, 15, 12);
  const at = (date: Date) => ({ toDate: () => date });
  beforeEach(() => {
    store.set('assets/fund', { userId: OWNER, type: 'pensionFund', quantity: 11500 });
    store.set('pensionContributions/c1', { userId: OWNER, assetId: 'fund', source: 'voluntary', amount: 1500, sourceCashAssetId: 'acc', linkedExpenseId: 't1', createdAt: at(RECORDED) });
    plant('t1', { type: 'transfer', amount: 1500, transferCashAssetId: 'fund' });
  });

  it('gives back both legs when the fund took the sum', async () => {
    await remove('t1');
    expect([balance('acc'), balance('fund')]).toEqual([2460, 10000]);
  });

  // The rule Previdenza has had since 2026-12-04, here since 2026-12-30. Mutation: the contribution not asked — the fund at 10000.
  it.each([
    ['already held it', () => Object.assign(store.get('pensionContributions/c1')!, { alreadyInValue: true })],
    ['was typed since', () => Object.assign(store.get('assets/fund')!, { lastPriceUpdate: at(new Date(2026, 6, 1, 12)) })],
    ['is typed in that very instant', () => (transaction.beforeRead = () => Object.assign(store.get('assets/fund')!, { lastPriceUpdate: at(new Date(2026, 6, 1, 12)) }))],
  ])('leaves alone a fund whose value %s, and gives the account back', async (_case, prepare) => {
    prepare();
    await remove('t1');
    expect([balance('acc'), balance('fund')]).toEqual([2460, 11500]);
  });

  it('gives back the other rows deleted with it whole', async () => {
    Object.assign(store.get('pensionContributions/c1')!, { alreadyInValue: true });
    plant('t2', { type: 'transfer', amount: 100, transferCashAssetId: 'fund' });
    await remove('t1', 't2');
    expect([balance('acc'), balance('fund')]).toEqual([2560, 11400]);
  });
});
