import { beforeEach, describe, expect, it, vi } from 'vitest';
import { resetFakeFirestore, store, transaction } from './fixtures/fakeFirestore';

/** The edit of a cashflow row: the figures are counted on the documents an in-memory Firestore is left with. */
vi.mock('@/lib/firebase/config', () => ({ db: {} }));
const invalidate = vi.hoisted(() => vi.fn());
vi.mock('@/lib/services/dashboardOverviewInvalidation', () => ({ invalidateDashboardOverviewSummary: invalidate }));
vi.mock('@/lib/services/accountPresence', async (original) => ({ ...(await original<object>()), goneAccountIds: (await import('./fixtures/fakeFirestore')).goneFromStore }));
vi.mock('firebase/firestore', async () => (await import('./fixtures/fakeFirestore')).fakeFirestore);

import { balanceEffectsOf, type SettlementRow } from '@/lib/utils/cashSettlement';
import { deleteRowsGivingBack } from '@/lib/services/expenseDeleteService';
import { saveExpenseEdit, type EditedFee, type EditedRow } from '@/lib/services/expenseEditService';

const OWNER = 'user-1';
const NOW = new Date('2026-07-15T12:00:00+02:00');
const TODAY = new Date('2026-07-15T12:00:00+02:00');
const NEXT_MONTH = new Date('2026-08-15T12:00:00+02:00');
const FEE_CATEGORY = { type: 'variable' as const, categoryId: 'bank', categoryName: 'Banca' };

const at = (date: Date) => ({ toDate: () => date });
const plant = (id: string, row: Record<string, unknown>) => store.set(`expenses/${id}`, { userId: OWNER, currency: 'EUR', date: at(TODAY), ...row });
const held = (id: string) => store.get(`expenses/${id}`);
const balance = (id: string) => store.get(`assets/${id}`)!.quantity;
const feesOf = (id: string) => [...store.values()].filter((row) => row.feeOfTransferId === id);

function save(after: Partial<EditedRow>, fee: Partial<EditedFee> = {}) {
  return saveExpenseEdit(
    OWNER,
    'row',
    {
      after: { type: 'variable', amount: -60, currency: 'EUR', date: TODAY, linkedCashAssetId: 'acc', ...after },
      fields: { notes: 'Bolletta' },
      fee: { requested: null, isUntouched: true, category: FEE_CATEGORY, notes: 'Commissione', ...fee },
    },
    NOW
  );
}

beforeEach(() => {
  resetFakeFirestore();
  invalidate.mockReset();
  store.set('assets/acc', { userId: OWNER, type: 'cash', quantity: 960 });
  store.set('assets/other', { userId: OWNER, type: 'cash', quantity: 500 });
  plant('row', { type: 'variable', amount: -40, linkedCashAssetId: 'acc' });
});

describe('the row and its accounts', () => {
  it('moves once when the answer is lost and the client runs the transaction again', async () => {
    transaction.losesAnswer = true;
    await save({}, { requested: 2, isUntouched: false });
    expect(balance('acc')).toBe(938);
    expect(feesOf('row')).toHaveLength(1);
  });

  it('moves the difference, and writes the row', async () => {
    expect(await save({})).toEqual({ feeExpenseId: null, isPending: false });
    expect(held('row')).toMatchObject({ amount: -60, notes: 'Bolletta', balancePending: false });
    expect(balance('acc')).toBe(940);
  });

  it('gives one account back and debits the other', async () => {
    await save({ linkedCashAssetId: 'other' });
    expect([balance('acc'), balance('other')]).toEqual([1000, 440]);
  });

  it('waits when the row is put off to a day still to come, and moves nothing when it already waited', async () => {
    expect((await save({ date: NEXT_MONTH })).isPending).toBe(true);
    expect(balance('acc')).toBe(1000);
    await save({ date: NEXT_MONTH, amount: -80 });
    expect(balance('acc')).toBe(1000);
  });

  // Mutation: the row read before the transaction given back (930 instead of 940).
  it('gives back what another window wrote up to the very moment of the save', async () => {
    transaction.beforeRead = () => {
      plant('row', { type: 'variable', amount: -50, linkedCashAssetId: 'acc' });
      store.get('assets/acc')!.quantity = 950;
    };
    await save({});
    expect(balance('acc')).toBe(940);
  });

  it('leaves everything as it was when the save is refused, and the next one is a first one', async () => {
    const before = JSON.stringify([...store]);
    transaction.refuse = true;
    await expect(save({}, { requested: 2, isUntouched: false })).rejects.toThrow('refused');
    expect(JSON.stringify([...store])).toBe(before);
    // The answer may have been lost, not the save. Mutation: the summaries marked stale after a success alone.
    expect(invalidate).toHaveBeenCalledWith(OWNER, 'expense_updated');
    transaction.refuse = false;
    await save({}, { requested: 2, isUntouched: false });
    expect(balance('acc')).toBe(938);
    expect(feesOf('row')).toHaveLength(1);
  });

  it('refuses a row that is gone and an account newly chosen that is gone; the one it had stays, still', async () => {
    await expect(save({ linkedCashAssetId: 'never' })).rejects.toThrow('Il conto scelto non c’è più');
    store.delete('assets/acc');
    await save({ amount: -70 });
    expect(held('row')).toMatchObject({ amount: -70, linkedCashAssetId: 'acc' });
    store.delete('expenses/row');
    await expect(save({})).rejects.toThrow('La voce non c’è più');
  });
});

describe('the fee', () => {
  beforeEach(() => {
    plant('row', { type: 'variable', amount: -40, linkedCashAssetId: 'acc', transferFeeExpenseId: 'fee' });
    plant('fee', { type: 'variable', amount: -2, linkedCashAssetId: 'acc', feeOfTransferId: 'row', categoryName: 'Mia' });
    store.get('assets/acc')!.quantity = 958;
  });

  it('follows its row onto another account, its category its own', async () => {
    await save({ linkedCashAssetId: 'other' }, { requested: 3, isUntouched: false });
    expect([balance('acc'), balance('other')]).toEqual([1000, 437]);
    expect(held('fee')).toMatchObject({ amount: -3, linkedCashAssetId: 'other', categoryName: 'Mia' });
  });

  it('is deleted, and given back, when its field is cleared', async () => {
    expect((await save({}, { requested: null, isUntouched: false })).feeExpenseId).toBeNull();
    expect(held('fee')).toBeUndefined();
    expect(held('row')).not.toHaveProperty('transferFeeExpenseId');
    expect(balance('acc')).toBe(940);
  });

  // Added elsewhere while the form was open on none. Mutation: the empty field read as «no fee», the fee deleted.
  it('stays when the field was not touched', async () => {
    await save({}, { requested: null, isUntouched: true });
    expect(held('fee')).toMatchObject({ amount: -2 });
    expect(balance('acc')).toBe(938);
  });
});

describe('a row that moves on while it is saved', () => {
  const twoWindows = (plantOther: () => void) => {
    let isFirst = true;
    transaction.beforeRead = () => {
      if (isFirst) plantOther();
      isFirst = false;
    };
  };

  // The other window's save, or this one's whose answer was lost. Mutation: the pointer not compared — two fees, the account at 936.
  it('never writes the fee twice', async () => {
    twoWindows(() => {
      plant('row', { type: 'variable', amount: -60, linkedCashAssetId: 'acc', transferFeeExpenseId: 'fee' });
      plant('fee', { type: 'variable', amount: -2, linkedCashAssetId: 'acc', feeOfTransferId: 'row' });
      store.get('assets/acc')!.quantity = 938;
    });
    await save({}, { requested: 2, isUntouched: false });
    expect(feesOf('row')).toHaveLength(1);
    expect(held('row')).toMatchObject({ transferFeeExpenseId: 'fee' });
    expect(balance('acc')).toBe(938);
  });

  // Mutation: the refusal of the rules handed to the reader as it is.
  it('says the row is gone when it goes in between', async () => {
    twoWindows(() => store.delete('expenses/row'));
    await expect(save({})).rejects.toThrow('La voce non c’è più');
  });
});

describe('the loan', () => {
  beforeEach(() => {
    store.set('assets/loan', { userId: OWNER, type: 'loan', quantity: 9500 });
    plant('row', { type: 'debt', amount: -500, linkedCashAssetId: 'acc', debtAssetId: 'loan', debtPrincipalRepaid: 500, debtInterestPaid: 0 });
  });

  it('is split again on the debt given back, in the same write', async () => {
    await save({ type: 'debt', amount: -600, debtAssetId: 'loan' });
    expect(balance('loan')).toBe(9400);
    expect(held('row')).toMatchObject({ debtPrincipalRepaid: 600, debtAssetId: 'loan' });
    expect(balance('acc')).toBe(860);
  });

  it('is left alone by an edit that repays the same, and gets it back when the row leaves it', async () => {
    await save({ type: 'debt', amount: -500, debtAssetId: 'loan' });
    expect(balance('loan')).toBe(9500);
    expect(held('row')).toMatchObject({ debtPrincipalRepaid: 500 });
    await save({ type: 'fixed', amount: -500 });
    expect(balance('loan')).toBe(10000);
    expect(held('row')).not.toHaveProperty('debtPrincipalRepaid');
  });

  it('keeps the split of a loan that is gone', async () => {
    store.delete('assets/loan');
    await save({ type: 'debt', amount: -600, debtAssetId: 'loan' });
    expect(held('row')).toMatchObject({ amount: -600, debtAssetId: 'loan', debtPrincipalRepaid: 500 });
  });
});

describe('the transfer of a pension contribution', () => {
  const RECORDED = new Date('2026-06-15T12:00:00+02:00');
  const transfer = (after: Partial<EditedRow>) => save({ type: 'transfer', amount: 1500, transferCashAssetId: 'fund', ...after });
  beforeEach(() => {
    store.set('assets/fund', { userId: OWNER, type: 'pensionFund', quantity: 11500, lastPriceUpdate: at(TODAY) });
    store.set('pensionContributions/c1', { userId: OWNER, assetId: 'fund', source: 'voluntary', amount: 1500, sourceCashAssetId: 'acc', linkedExpenseId: 'row', createdAt: at(RECORDED) });
    plant('row', { type: 'transfer', amount: 1500, linkedCashAssetId: 'acc', transferCashAssetId: 'fund' });
  });

  // Mutation: the contribution not asked — the fund at 11600, and at 10000.
  it('leaves alone a fund whose value was typed since, whatever becomes of the transfer', async () => {
    await transfer({ amount: 1600 });
    expect([balance('acc'), balance('fund')]).toEqual([860, 11500]);
    await transfer({ amount: 1600, transferCashAssetId: 'other' });
    expect([balance('acc'), balance('other'), balance('fund')]).toEqual([860, 2100, 11500]);
  });

  // Put off, then settled on its day (serverCashSettlement.test.ts): the fund that kept its value must not take the sum then.
  // Mutation: the mark not written — the fund at 13000 on the day.
  it('marks the fund that kept its value when it is put off, and leaves it alone when it moves again', async () => {
    await transfer({ date: NEXT_MONTH });
    expect([balance('acc'), balance('fund')]).toEqual([2460, 11500]);
    expect(held('row')).toMatchObject({ balancePending: true, fundValueKept: true });
    expect(balanceEffectsOf(held('row') as unknown as SettlementRow)).toEqual([{ assetId: 'acc', delta: -1500 }]);
    await transfer({ date: TODAY });
    expect([balance('acc'), balance('fund')]).toEqual([960, 11500]);
    // And the deletion after it: the mark stays, or the fund would give back what it never took.
    await deleteRowsGivingBack(OWNER, [{ id: 'row' }]);
    expect([balance('acc'), balance('fund')]).toEqual([2460, 11500]);
  });

  // The value typed while the money had not left yet: it does not hold it. Mutation: the date of the recording alone asked —
  // the fund at 10500 for good. Then a statement after the day the money left holds it.
  it('credits a fund whose value was typed while the transfer waited, and gives it back until the next statement', async () => {
    delete store.get('assets/fund')!.lastPriceUpdate;
    await transfer({ date: NEXT_MONTH });
    Object.assign(store.get('assets/fund')!, { quantity: 10500, lastPriceUpdate: at(new Date('2026-07-15T10:00:00+02:00')) });
    await transfer({ date: NEXT_MONTH });
    expect(held('row')).not.toHaveProperty('fundValueKept');
    await transfer({ date: TODAY });
    expect([balance('acc'), balance('fund')]).toEqual([960, 12000]);
    await transfer({ amount: 1600 });
    expect(balance('fund')).toBe(12100);
    store.get('assets/fund')!.lastPriceUpdate = at(new Date('2026-07-16T10:00:00+02:00'));
    await deleteRowsGivingBack(OWNER, [{ id: 'row' }]);
    expect([balance('acc'), balance('fund')]).toEqual([2460, 12100]);
  });

  // Re-typed in another window, saved from a form still open on the transfer. Mutation: the row found alone asked — the fund at 13000.
  it('does not pay again a fund that keeps its value when the row is made a transfer again', async () => {
    plant('row', { type: 'variable', amount: -1500, linkedCashAssetId: 'acc' });
    await transfer({});
    expect([balance('acc'), balance('fund')]).toEqual([960, 11500]);
  });

  it('puts off whole a transfer whose fund took the sum', async () => {
    delete store.get('assets/fund')!.lastPriceUpdate;
    await transfer({ date: NEXT_MONTH });
    expect([balance('acc'), balance('fund')]).toEqual([2460, 10000]);
    expect(held('row')).not.toHaveProperty('fundValueKept');
  });

  it('moves the fund that did take the sum', async () => {
    delete store.get('assets/fund')!.lastPriceUpdate;
    await transfer({ amount: 1600 });
    expect([balance('acc'), balance('fund')]).toEqual([860, 11600]);
  });
});
