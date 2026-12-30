import { beforeEach, describe, expect, it, vi } from 'vitest';
import { resetFakeFirestore, store, transaction } from './fixtures/fakeFirestore';

/**
 * Recording and editing a pension contribution: the record, its transfer in Cashflow and the balances in one transaction.
 * The figures are counted on the documents an in-memory Firestore is left with. The deletion: pensionContributionDelete.test.ts.
 */
const invalidate = vi.hoisted(() => vi.fn());
const category = vi.hoisted(() => ({ name: 'Trasferimenti' }));
vi.mock('@/lib/firebase/config', () => ({ db: {} }));
vi.mock('@/lib/services/dashboardOverviewInvalidation', () => ({ invalidateDashboardOverviewSummary: invalidate }));
vi.mock('@/lib/services/accountPresence', async (original) => ({ ...(await original<object>()), goneAccountIds: (await import('./fixtures/fakeFirestore')).goneFromStore }));
vi.mock('@/lib/services/expenseCategoryService', () => ({ ensureTransferCategory: async () => 'category-transfer', getCategoryById: async () => category }));
vi.mock('firebase/firestore', async () => (await import('./fixtures/fakeFirestore')).fakeFirestore);
vi.mock('@/lib/services/assetService', () => ({
  // As the rules answer: a deleted account cannot even be read.
  getAssetById: async (id: string) => {
    if (!store.has(`assets/${id}`)) throw new Error('permission-denied');
    return { id, ...store.get(`assets/${id}`) };
  },
}));

import { getPensionContributions } from '@/lib/services/pensionContributionReads';
import { recordPensionContribution, updatePensionContribution, type PensionContributionInput } from '@/lib/services/pensionContributionService';
import type { PensionContribution } from '@/types/pension';

const OWNER = 'user-1';
const RECORDED = new Date(2026, 5, 15, 12);
const LATER = new Date(2026, 6, 20, 12);
const at = (date: Date) => ({ toDate: () => date });

const balances = () => ['acc', 'other', 'fund'].map((id) => store.get(`assets/${id}`)?.quantity);
const all = (collection: string) => [...store].filter(([path]) => path.startsWith(`${collection}/`)).map(([path, data]) => ({ id: path.split('/')[1], ...data }) as Record<string, unknown>);
const input = (overrides: Partial<PensionContributionInput> = {}): PensionContributionInput => ({ assetId: 'fund', source: 'tfr', amount: 1500, date: RECORDED, taxYear: 2026, ...overrides });
const voluntary = (overrides: Partial<PensionContributionInput> = {}) => input({ source: 'voluntary', sourceCashAssetId: 'acc', ...overrides });
const record = (values: PensionContributionInput) => recordPensionContribution(OWNER, values);
const entry = () => store.get('expenses/t1')!;
const held = () => store.get('pensionContributions/c1')!;

beforeEach(() => {
  resetFakeFirestore();
  invalidate.mockReset();
  category.name = 'Trasferimenti';
  store.set('assets/acc', { userId: OWNER, type: 'cash', assetClass: 'cash', quantity: 1000 });
  store.set('assets/other', { userId: OWNER, type: 'cash', assetClass: 'cash', quantity: 1000 });
  store.set('assets/fund', { userId: OWNER, name: 'Fondo Prova', type: 'pensionFund', quantity: 10000, currentPrice: 1 });
});

describe('recordPensionContribution', () => {
  it('should credit the fund alone for a TFR or an employer contribution, with no row in Cashflow', async () => {
    const id = await record(input());
    expect(balances()).toEqual([1000, 1000, 11500]);
    expect(store.get(`pensionContributions/${id}`)).toMatchObject({ userId: OWNER, assetId: 'fund', source: 'tfr', amount: 1500, taxYear: 2026, deductible: false });
    // TFR never transits an account, so neither link is persisted.
    expect(store.get(`pensionContributions/${id}`)).not.toHaveProperty('linkedExpenseId');
    expect(store.get(`pensionContributions/${id}`)).not.toHaveProperty('sourceCashAssetId');
    await record(input({ source: 'employer', amount: 800 }));
    expect(balances()).toEqual([1000, 1000, 12300]);
    expect(all('pensionContributions')[1]).toMatchObject({ deductible: true });
    expect(all('expenses')).toEqual([]);
    expect(invalidate).toHaveBeenCalledWith(OWNER, 'pension_contribution_recorded');
  });

  it('should move account and fund for a voluntary one, and write its transfer under the category’s name of today', async () => {
    category.name = 'Giroconti';
    await record(voluntary({ amount: 500 }));
    expect([balances(), transaction.committed]).toEqual([[500, 1000, 10500], 1]);
    const [transfer] = all('expenses');
    expect(transfer).toMatchObject({ type: 'transfer', categoryId: 'category-transfer', categoryName: 'Giroconti', amount: 500, currency: 'EUR', linkedCashAssetId: 'acc', transferCashAssetId: 'fund' });
    expect(transfer).not.toHaveProperty('balancePending');
    expect(all('pensionContributions')[0]).toMatchObject({ deductible: true, linkedExpenseId: transfer.id, sourceCashAssetId: 'acc' });
  });

  it('should credit the fund alone for a voluntary one withheld from payroll', async () => {
    await record(voluntary({ sourceCashAssetId: undefined }));
    expect([balances(), all('expenses')]).toEqual([[1000, 1000, 11500], []]);
  });

  it('should leave alone a fund that already held it, and still debit the account', async () => {
    await record(input({ alreadyInValue: true }));
    await record(voluntary({ alreadyInValue: true }));
    expect(balances()).toEqual([-500, 1000, 10000]);
    expect(all('pensionContributions').every((contribution) => contribution.alreadyInValue)).toBe(true);
  });

  it('should default the tax year to the payment’s, and honour one across the year end', async () => {
    await record(input({ date: new Date(2025, 11, 31, 12), taxYear: undefined }));
    await record(input({ date: new Date(2027, 0, 10, 12), taxYear: 2026 }));
    expect(all('pensionContributions').map((contribution) => contribution.taxYear)).toEqual([2025, 2026]);
  });

  // It was four writes, each with its own way back.
  it('should leave nothing behind when it is refused', async () => {
    transaction.refuse = true;
    await expect(record(voluntary())).rejects.toThrow('refused');
    expect([balances(), all('expenses'), all('pensionContributions')]).toEqual([[1000, 1000, 10000], [], []]);
    expect(invalidate).toHaveBeenCalledTimes(1);
  });

  // Mutation: the record not looked for — the fund credited twice.
  it('should move once when the answer is lost and the client runs the transaction again', async () => {
    transaction.losesAnswer = true;
    await record(voluntary());
    expect(balances()).toEqual([-500, 1000, 11500]);
    expect([all('expenses').length, all('pensionContributions').length]).toEqual([1, 1]);
  });

  it('should say to look before pressing again when nobody ever answers', async () => {
    transaction.refuse = true;
    transaction.failure = Object.assign(new Error('offline'), { code: 'unavailable' });
    await expect(record(voluntary())).rejects.toThrow('guarda se la registrazione c’è già');
  });

  it.each([
    ['no amount', input({ amount: 0 }), 'positive number'],
    ['a negative amount', input({ amount: -100 }), 'positive number'],
    ['an amount that is no number', input({ amount: Number.NaN }), 'positive number'],
    ['an unknown source', input({ source: 'bonus' as never }), 'Unknown pension contribution source'],
    ['a tax year far from the payment', voluntary({ taxYear: 2024 }), 'not plausible'],
  ])('should refuse %s, writing nothing', async (_case, values, message) => {
    await expect(record(values)).rejects.toThrow(message);
    expect(transaction.committed).toBe(0);
  });

  it.each([
    ['a fund whose value is in its unit price', { quantity: 1, currentPrice: 29800 }, /prezzo unitario di 29800 invece di 1/],
    ['an asset that is no pension fund', { type: 'etf' }, /Fondo Pensione/],
  ])('should refuse %s: the sum would multiply it', async (_case, fund, message) => {
    Object.assign(store.get('assets/fund')!, fund);
    await expect(record(input())).rejects.toThrow(message);
    expect(transaction.committed).toBe(0);
  });

  // assetClass can be user-set apart from the type: only a real cash asset is a bank account.
  it.each([['an ETF', { type: 'etf', assetClass: 'equity' }], ['a money-market ETF classed as cash', { type: 'etf', assetClass: 'cash' }]])(
    'should refuse %s as the account it comes from: its shares would be debited',
    async (_case, origin) => {
      Object.assign(store.get('assets/acc')!, origin);
      await expect(record(voluntary())).rejects.toThrow('must come from a cash account');
      expect(transaction.committed).toBe(0);
    }
  );
});

describe('updatePensionContribution', () => {
  /** A contribution as recorded, beside the transfer it wrote when it is a voluntary one. Returns the record on screen. */
  function plant(values: Record<string, unknown> = {}, transfer?: Record<string, unknown>): PensionContribution {
    const data = { userId: OWNER, assetId: 'fund', source: 'tfr', amount: 1500, taxYear: 2026, date: at(RECORDED), createdAt: at(RECORDED), ...values };
    store.set('pensionContributions/c1', data);
    if (transfer) store.set('expenses/t1', { userId: OWNER, type: 'transfer', amount: 1500, date: at(RECORDED), linkedCashAssetId: 'acc', transferCashAssetId: 'fund', ...transfer });
    return { ...data, id: 'c1', date: RECORDED, createdAt: RECORDED } as unknown as PensionContribution;
  }
  const plantVoluntary = (transfer: Record<string, unknown> = {}, values: Record<string, unknown> = {}) =>
    plant({ source: 'voluntary', sourceCashAssetId: 'acc', linkedExpenseId: 't1', ...values }, transfer);

  it('should move the fund by the difference, and keep the month its value moved', async () => {
    await updatePensionContribution(plant(), input({ amount: 1800 }));
    expect(balances()).toEqual([1000, 1000, 10300]);
    expect(held()).toMatchObject({ amount: 1800 });
    expect((held().createdAt as { toDate: () => Date }).toDate()).toEqual(RECORDED);
    expect(invalidate).toHaveBeenCalledWith(OWNER, 'pension_contribution_updated');
  });

  it('should take the transfer of a voluntary one along, in one write', async () => {
    await updatePensionContribution(plantVoluntary(), voluntary({ amount: 1600, sourceCashAssetId: 'other' }));
    expect([balances(), transaction.committed]).toEqual([[2500, -600, 10100], 1]);
    expect(entry()).toMatchObject({ amount: 1600, linkedCashAssetId: 'other', transferCashAssetId: 'fund' });
    expect(held()).toMatchObject({ linkedExpenseId: 't1', sourceCashAssetId: 'other' });
  });

  // It was two writes: the balances, then the records. A tab closed in between moved them again at the next «Salva».
  it('should leave everything as it was when it is refused, and the next one is a first one', async () => {
    const onScreen = plantVoluntary();
    const before = JSON.stringify([...store]);
    transaction.refuse = true;
    await expect(updatePensionContribution(onScreen, voluntary({ amount: 1600 }))).rejects.toThrow('refused');
    expect(JSON.stringify([...store])).toBe(before);
    expect(invalidate).toHaveBeenCalledWith(OWNER, 'pension_contribution_updated');
    transaction.refuse = false;
    await updatePensionContribution(onScreen, voluntary({ amount: 1600 }));
    expect(balances()).toEqual([900, 1000, 10100]);
  });

  // Mutation: the transaction on what was read before it — the difference moved twice; with a new transfer, two rows.
  it.each([
    ['the sum', () => plantVoluntary(), voluntary({ amount: 1600 }), [900, 1000, 10100], 1],
    ['an account added', () => plant(), voluntary(), [-500, 1000, 10000], 1],
    ['an account left', () => plantVoluntary(), input(), [2500, 1000, 10000], 0],
  ])('should move once when the answer is lost: %s', async (_case, planted, values, expected, transfers) => {
    const onScreen = planted();
    transaction.losesAnswer = true;
    await updatePensionContribution(onScreen, values);
    expect([balances(), all('expenses').length]).toEqual([expected, transfers]);
  });

  it('should leave the fund alone once its value was typed, and still move the account', async () => {
    store.get('assets/fund')!.lastPriceUpdate = LATER;
    await updatePensionContribution(plantVoluntary(), voluntary({ amount: 1600 }));
    expect(balances()).toEqual([900, 1000, 10000]);
  });

  // Mutation: the fund read before the transaction — the statement's value pushed up by 100.
  it('should leave alone a value typed up to the very moment of the save', async () => {
    transaction.beforeRead = () => Object.assign(store.get('assets/fund')!, { quantity: 12000, lastPriceUpdate: LATER });
    await updatePensionContribution(plantVoluntary(), voluntary({ amount: 1600 }));
    expect(balances()).toEqual([900, 1000, 12000]);
  });

  // Put off from Cashflow, the transfer had given both legs back. Mutation: the date of the recording alone asked — the fund at 10000.
  it('should pay a fund whose value was typed while its transfer waited', async () => {
    store.get('assets/fund')!.lastPriceUpdate = LATER;
    await updatePensionContribution(plantVoluntary({ balancePending: true }), voluntary());
    expect(balances()).toEqual([-500, 1000, 11500]);
    expect(entry()).toHaveProperty('settledAt');
  });

  it('should pay the fund when the box is unticked', async () => {
    await updatePensionContribution(plantVoluntary({ fundValueKept: true }, { alreadyInValue: true }), voluntary());
    expect(balances()).toEqual([1000, 1000, 11500]);
    expect(entry()).not.toHaveProperty('fundValueKept');
  });

  it('should give the sum back to the fund when the box is ticked', async () => {
    await updatePensionContribution(plant(), input({ alreadyInValue: true }));
    expect(balances()).toEqual([1000, 1000, 8500]);
    expect(held()).toMatchObject({ alreadyInValue: true });
  });

  // Edited from Cashflow (balances included), unknown to the contribution. Mutation: the record's own sum given back.
  it('should give back what the transfer holds now, not what the contribution remembers', async () => {
    await updatePensionContribution(plantVoluntary({ amount: 1700 }), voluntary({ amount: 1600 }));
    expect(balances()).toEqual([1100, 1000, 9900]);
  });

  // Mutation: the record on screen given back (the fund 100 € too high).
  it('should give back what the record holds now, when another window edited it', async () => {
    const onScreen = plant();
    held().amount = 1600;
    await updatePensionContribution(onScreen, input({ amount: 1700 }));
    expect(balances()).toEqual([1000, 1000, 10100]);
  });

  it('should refuse, moving nothing, a contribution or a transfer deleted elsewhere', async () => {
    const onScreen = plantVoluntary();
    store.delete('expenses/t1');
    await expect(updatePensionContribution(onScreen, voluntary())).rejects.toThrow('stato eliminato dal Cashflow');
    store.delete('pensionContributions/c1');
    await expect(updatePensionContribution(onScreen, voluntary())).rejects.toThrow('Il versamento non c’è più');
    expect(transaction.committed).toBe(0);
  });

  // Mutation: the type left as it is — a later deletion reads the positive amount as an income.
  it('should make the entry a transfer again when Cashflow had re-typed it, and give its loan back what it had repaid', async () => {
    store.set('assets/loan', { userId: OWNER, type: 'loan', quantity: 5000 });
    await updatePensionContribution(plantVoluntary({ type: 'debt', amount: -1500, transferCashAssetId: undefined, debtAssetId: 'loan', debtPrincipalRepaid: 1400 }), voluntary({ amount: 1600 }));
    expect([balances(), store.get('assets/loan')!.quantity]).toEqual([[900, 1000, 11600], 6400]);
    expect(entry()).toMatchObject({ type: 'transfer', categoryId: 'category-transfer', categoryName: 'Trasferimenti', amount: 1600 });
    expect(entry()).not.toHaveProperty('debtAssetId');
    expect(entry()).not.toHaveProperty('debtPrincipalRepaid');
  });

  it('should delete the transfer when the contribution stops coming from an account, and write it when it starts to', async () => {
    await updatePensionContribution(plantVoluntary(), input());
    expect([balances(), all('expenses')]).toEqual([[2500, 1000, 10000], []]);
    expect(held()).not.toHaveProperty('linkedExpenseId');
    await updatePensionContribution({ id: 'c1', userId: OWNER } as PensionContribution, voluntary());
    expect(balances()).toEqual([1000, 1000, 10000]);
    expect(held()).toMatchObject({ linkedExpenseId: all('expenses')[0].id, deductible: true });
  });

  // The fee Cashflow added to the transfer. Mutations: left out of the edit — still debited on the first account; left behind, orphan.
  it('should take the fee of its transfer along: onto the new account, or away with the transfer', async () => {
    store.set('expenses/f1', { userId: OWNER, type: 'variable', amount: -2, date: at(RECORDED), linkedCashAssetId: 'acc', feeOfTransferId: 't1' });
    const onScreen = plantVoluntary({ transferFeeExpenseId: 'f1' });
    await updatePensionContribution(onScreen, voluntary({ sourceCashAssetId: 'other', date: LATER }));
    expect(balances()).toEqual([2502, -502, 10000]);
    expect((store.get('expenses/f1')!.date as { toDate: () => Date }).toDate()).toEqual(LATER);
    await updatePensionContribution(onScreen, input());
    expect([balances(), all('expenses')]).toEqual([[2502, 1000, 10000], []]);
  });

  it('should refuse an account newly chosen that is gone, and keep the one it had', async () => {
    await expect(updatePensionContribution(plantVoluntary(), voluntary({ sourceCashAssetId: 'never' }))).rejects.toThrow('Il conto scelto non c’è più');
    store.delete('assets/acc');
    await updatePensionContribution(plantVoluntary(), voluntary({ amount: 1600 }));
    expect(balances()).toEqual([undefined, 1000, 10100]);
  });

  it('should refuse an account that is not cash before moving anything', async () => {
    store.get('assets/other')!.type = 'etf';
    await expect(updatePensionContribution(plant(), voluntary({ sourceCashAssetId: 'other' }))).rejects.toThrow('must come from a cash account');
    expect(transaction.committed).toBe(0);
  });
});

describe('getPensionContributions', () => {
  it('should read one owner’s, or one fund’s, newest first', async () => {
    const plant = (id: string, date: Date, values: Record<string, unknown> = {}) => store.set(`pensionContributions/${id}`, { userId: OWNER, assetId: 'fund', source: 'tfr', amount: 1, date: at(date), createdAt: at(date), ...values });
    plant('old', new Date(2025, 0, 10, 12));
    plant('recent', RECORDED);
    plant('elsewhere', LATER, { assetId: 'fund-2' });
    plant('stranger', LATER, { userId: 'user-2' });
    expect((await getPensionContributions(OWNER)).map(({ id }) => id)).toEqual(['elsewhere', 'recent', 'old']);
    expect((await getPensionContributions(OWNER, 'fund')).map(({ id }) => id)).toEqual(['recent', 'old']);
  });
});
