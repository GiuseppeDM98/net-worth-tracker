import { beforeEach, describe, expect, it, vi } from 'vitest';
import { resetFakeFirestore, store, transaction } from './fixtures/fakeFirestore';

/**
 * Deleting a pension contribution: the record, its transfer and the balances in one transaction. The figures are counted
 * on the documents an in-memory Firestore is left with; the recording and the edit are pensionContributionService.test.ts's.
 */
vi.mock('@/lib/firebase/config', () => ({ db: {} }));
const invalidate = vi.hoisted(() => vi.fn());
vi.mock('@/lib/services/dashboardOverviewInvalidation', () => ({ invalidateDashboardOverviewSummary: invalidate }));
vi.mock('@/lib/services/accountPresence', async (original) => ({ ...(await original<object>()), goneAccountIds: (await import('./fixtures/fakeFirestore')).goneFromStore }));
vi.mock('firebase/firestore', async () => (await import('./fixtures/fakeFirestore')).fakeFirestore);
vi.mock('@/lib/services/assetService', () => ({
  getAssetById: async (id: string) => store.get(`assets/${id}`) ?? null,
}));

import { deletePensionContribution } from '@/lib/services/pensionContributionService';
import type { PensionContribution } from '@/types/pension';

const OWNER = 'user-1';
const RECORDED = new Date(2026, 5, 15, 12);
const at = (date: Date) => ({ toDate: () => date });

/** A contribution as recorded, the transfer it wrote beside it when it is a voluntary one. Returns the record on screen. */
function plant(record: Record<string, unknown>, transfer?: Record<string, unknown>): PensionContribution {
  const data = { userId: OWNER, assetId: 'fund', amount: 1500, taxYear: 2026, date: at(RECORDED), createdAt: at(RECORDED), ...record };
  store.set('pensionContributions/c1', data);
  if (transfer) store.set('expenses/t1', { userId: OWNER, type: 'transfer', amount: 1500, linkedCashAssetId: 'acc', transferCashAssetId: 'fund', ...transfer });
  return { ...data, id: 'c1', date: RECORDED, createdAt: RECORDED } as unknown as PensionContribution;
}
const VOLUNTARY = { source: 'voluntary', sourceCashAssetId: 'acc', linkedExpenseId: 't1' };
const balances = () => ['acc', 'other', 'fund'].map((id) => store.get(`assets/${id}`)?.quantity);
const isLeft = (path: string) => store.has(path);

beforeEach(() => {
  resetFakeFirestore();
  invalidate.mockReset();
  store.set('assets/acc', { userId: OWNER, type: 'cash', quantity: 1000 });
  store.set('assets/other', { userId: OWNER, type: 'cash', quantity: 1000 });
  store.set('assets/fund', { userId: OWNER, type: 'pensionFund', quantity: 11500, currentPrice: 1 });
});

describe('what goes back', () => {
  it('should take a TFR contribution off the fund', async () => {
    await deletePensionContribution(plant({ source: 'tfr' }));
    expect(balances()).toEqual([1000, 1000, 10000]);
    expect(isLeft('pensionContributions/c1')).toBe(false);
  });

  it('should undo the transfer of a voluntary one, the entry with it', async () => {
    await deletePensionContribution(plant(VOLUNTARY, {}));
    expect(balances()).toEqual([2500, 1000, 10000]);
    expect(isLeft('expenses/t1')).toBe(false);
  });

  it('should move the fund alone for a voluntary one that names no account', async () => {
    await deletePensionContribution(plant({ source: 'voluntary' }));
    expect(balances()).toEqual([1000, 1000, 10000]);
  });

  it.each([
    ['its value already held it', { alreadyInValue: true }, {}],
    ['its value was typed after the recording', {}, { lastPriceUpdate: new Date(2026, 6, 20) }],
  ])('should leave the fund alone when %s, and still credit the account back', async (_case, record, fund) => {
    Object.assign(store.get('assets/fund')!, fund);
    await deletePensionContribution(plant({ ...VOLUNTARY, ...record }, {}));
    expect(balances()).toEqual([2500, 1000, 11500]);
  });

  // Mutation: the deleted account asked too — the rules refuse, and the record can never be deleted.
  it('should give the other leg back alone when the account, or the fund, was deleted', async () => {
    store.delete('assets/acc');
    await deletePensionContribution(plant(VOLUNTARY, {}));
    expect(balances()).toEqual([undefined, 1000, 10000]);
    store.delete('assets/fund');
    await deletePensionContribution(plant({ source: 'tfr' }));
    expect(isLeft('pensionContributions/c1')).toBe(false);
  });
});

describe('a transfer Cashflow has touched since', () => {
  // Mutation: the contribution's own 1500 € given back.
  it.each([
    ['another sum', { amount: 1600 }, [2600, 1000, 9900]],
    ['another account', { linkedCashAssetId: 'other' }, [1000, 2500, 10000]],
    ['another destination', { transferCashAssetId: 'other' }, [2500, -500, 11500]],
    ['a day still to come', { balancePending: true }, [1000, 1000, 11500]],
  ])('should give back what it holds now: %s', async (_case, transfer, expected) => {
    await deletePensionContribution(plant(VOLUNTARY, transfer));
    expect(balances()).toEqual(expected);
  });

  it('should give nothing back when it is gone, and still delete the record', async () => {
    await deletePensionContribution(plant(VOLUNTARY));
    expect(balances()).toEqual([1000, 1000, 11500]);
    expect(isLeft('pensionContributions/c1')).toBe(false);
  });

  it('should take the fee added to it along, and give a loan back what it had repaid', async () => {
    store.set('assets/loan', { userId: OWNER, type: 'loan', quantity: 5000 });
    store.set('expenses/f1', { userId: OWNER, type: 'variable', amount: -1, linkedCashAssetId: 'acc', feeOfTransferId: 't1' });
    await deletePensionContribution(
      plant(VOLUNTARY, { type: 'debt', amount: -1500, transferCashAssetId: undefined, debtAssetId: 'loan', debtPrincipalRepaid: 1400, transferFeeExpenseId: 'f1' })
    );
    expect(balances()).toEqual([2501, 1000, 11500]);
    expect(store.get('assets/loan')!.quantity).toBe(6400);
    expect(isLeft('expenses/f1')).toBe(false);
  });
});

describe('one transaction', () => {
  it('should give everything back once when the answer is lost', async () => {
    transaction.losesAnswer = true;
    await deletePensionContribution(plant(VOLUNTARY, {}));
    expect(balances()).toEqual([2500, 1000, 10000]);
  });

  // Mutation: the fund read before the transaction.
  it('should leave alone a value typed up to the very moment', async () => {
    transaction.beforeRead = () => Object.assign(store.get('assets/fund')!, { quantity: 12000, lastPriceUpdate: at(new Date(2026, 6, 20)) });
    await deletePensionContribution(plant(VOLUNTARY, {}));
    expect(balances()).toEqual([2500, 1000, 12000]);
  });

  it('should change nothing when it is refused, and give everything back once at the next attempt', async () => {
    const onScreen = plant(VOLUNTARY, {});
    transaction.refuse = true;
    await expect(deletePensionContribution(onScreen)).rejects.toThrow('refused');
    expect(balances()).toEqual([1000, 1000, 11500]);
    expect([isLeft('pensionContributions/c1'), isLeft('expenses/t1')]).toEqual([true, true]);
    expect(invalidate).toHaveBeenCalledWith(OWNER, 'pension_contribution_deleted');
    transaction.refuse = false;
    await deletePensionContribution(onScreen);
    expect(balances()).toEqual([2500, 1000, 10000]);
    expect(transaction.committed).toBe(1);
  });

  it('should do nothing when another window deleted it, before or in the same instant', async () => {
    const onScreen = plant({ source: 'tfr' });
    transaction.beforeRead = () => {
      if (store.delete('pensionContributions/c1')) store.get('assets/fund')!.quantity = 10000;
    };
    await deletePensionContribution(onScreen);
    await deletePensionContribution(onScreen);
    expect(balances()).toEqual([1000, 1000, 10000]);
  });

  // Mutation: the record read before the transaction given back (the fund at 9900 + 100).
  it('should give back what another window had just made of it', async () => {
    const onScreen = plant({ source: 'tfr' });
    transaction.beforeRead = () => {
      Object.assign(store.get('pensionContributions/c1')!, { amount: 1600 });
      store.get('assets/fund')!.quantity = 11600;
    };
    await deletePensionContribution(onScreen);
    expect(balances()).toEqual([1000, 1000, 10000]);
  });
});
