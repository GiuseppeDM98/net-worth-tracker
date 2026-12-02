/**
 * Tests for lib/utils/accruedInterest.ts — a bond's accrued interest: the amount the trade form
 * proposes (days to the value date over the coupon period, net of the instrument's rate), the
 * past-month warning, and the two rows a trade writes. An invented «BTP Alfa 4%», semi-annual, on
 * round dates; date fixtures at noon.
 */
import { describe, it, expect } from 'vitest';
import type { Asset, BondDetails } from '@/types/assets';
import {
  ACCRUED_DEFAULT_TAX_RATE,
  accruedInterestOf,
  accruedRowId,
  buildAccruedDividendDoc,
  buildAccruedExpenseDoc,
  describeAccruedPastMonth,
  describeAccruedProposal,
  proposeAccruedInterest,
  signedAccrued,
} from '@/lib/utils/accruedInterest';

const noon = (iso: string) => new Date(`${iso}T12:00:00Z`);

// Issued 1 March 2025: coupons on 1 September and 1 March, maturity 1 March 2030.
const DETAILS: BondDetails = {
  couponRate: 4,
  couponFrequency: 'semiannual',
  issueDate: noon('2025-03-01'),
  maturityDate: noon('2030-03-01'),
};

type BondAsset = Pick<Asset, 'type' | 'currency' | 'taxRate' | 'bondDetails'>;
const bond = (over: Partial<BondAsset> = {}, details: Partial<BondDetails> = {}): BondAsset => ({
  type: 'bond',
  currency: 'EUR',
  taxRate: 12.5,
  bondDetails: { ...DETAILS, ...details },
  ...over,
});

// 4% a year on a nominal of 1, two coupons: 0,02 € per unit per period; 10.000 units → 200 € a period.
const netOf = (days: number, periodDays: number, rate: number) =>
  Math.round(200 * (days / periodDays) * (1 - rate / 100) * 100) / 100;

describe('proposeAccruedInterest — the value date, the period, the tax', () => {
  // Red with the trade date in place of the value date.
  it('counts the days from the last coupon to the value date (a Tuesday trade settles on Thursday), net of 12,5%', () => {
    // 2026-03-10 is a Tuesday: value date Thursday 12 March; period 1 March → 1 September, 184 days.
    const proposal = proposeAccruedInterest(bond(), 10_000, '2026-03-10');
    expect(proposal).toEqual({ amount: netOf(11, 184, 12.5), days: 11, periodDays: 184, taxRate: 12.5 });
    expect(proposal?.amount).toBe(10.46);
  });

  // Red without `toDate` on the bond's dates.
  it('reads the dates of a bond as the browser hands them, Firestore Timestamps', () => {
    const asTimestamp = (date: Date) => ({ toDate: () => date }) as unknown as Date;
    const proposal = proposeAccruedInterest(
      bond({}, { issueDate: asTimestamp(noon('2025-03-01')), maturityDate: asTimestamp(noon('2030-03-01')) }),
      10_000,
      '2026-03-10'
    );
    expect(proposal?.amount).toBe(10.46);
  });

  it('prints its reading in Italian', () => {
    expect(describeAccruedProposal({ amount: 10.46, days: 11, periodDays: 184, taxRate: 12.5 })).toBe(
      "Proposto: 11 giorni su 184, al netto del 12,5%. Correggilo con la cifra dell'estratto."
    );
  });
});

describe('proposeAccruedInterest — weekends and the coupon date', () => {
  // Red when the weekend counts as working days.
  it('settles a Friday trade on the Tuesday after', () => {
    // Friday 13 March → Tuesday 17 March: 16 days accrued.
    expect(proposeAccruedInterest(bond(), 10_000, '2026-03-13')?.days).toBe(16);
  });

  it('restarts the days from a coupon the value date has passed', () => {
    // Monday 31 August settles on Wednesday 2 September, one day into the next period (181 days).
    const proposal = proposeAccruedInterest(bond(), 10_000, '2026-08-31');
    expect(proposal).toMatchObject({ days: 1, periodDays: 181 });
  });

  it('proposes nothing when the value date falls ON a coupon date', () => {
    // Friday 28 August settles on Tuesday 1 September, the coupon's day: nothing accrued.
    expect(proposeAccruedInterest(bond(), 10_000, '2026-08-28')).toBeNull();
  });
});

describe('proposeAccruedInterest — when the app cannot tell', () => {
  // Red on the three inflation-linked rows when a BTP Italia is proposed on.
  it.each([
    ['a share', bond({ type: 'stock' })],
    ['a bond in dollars', bond({ currency: 'USD' })],
    ['a BTP Italia', bond({}, { inflationIndexation: 'italia' })],
    ['a BTP€i', bond({}, { inflationIndexation: 'euro' })],
    ['a legacy inflation-linked flag', bond({}, { isInflationLinked: true })],
    ['a single coupon at maturity', bond({}, { couponFrequency: 'maturity' })],
    ['a zero-coupon bond', bond({}, { couponRate: 0 })],
    ['a bond with no details', bond({ bondDetails: undefined })],
  ])('proposes nothing for %s', (_label, asset) => {
    expect(proposeAccruedInterest(asset, 10_000, '2026-03-10')).toBeNull();
  });

  it('proposes nothing for no quantity, nor after the maturity', () => {
    expect(proposeAccruedInterest(bond(), 0, '2026-03-10')).toBeNull();
    expect(proposeAccruedInterest(bond(), 10_000, '2030-06-10')).toBeNull();
  });

  it('nets a bond with no tax rate of 26%, the coupons rule', () => {
    const proposal = proposeAccruedInterest(bond({ taxRate: undefined }), 10_000, '2026-03-10');
    expect(ACCRUED_DEFAULT_TAX_RATE).toBe(26);
    expect(proposal).toMatchObject({ taxRate: 26, amount: netOf(11, 184, 26) });
  });
});

describe('a step-up bond, and the two rows', () => {
  it('takes the tier of the period whose coupon closes it', () => {
    const stepUp = bond({}, { couponRate: 2, couponRateSchedule: [{ yearFrom: 1, yearTo: 1, rate: 2 }, { yearFrom: 2, yearTo: 5, rate: 6 }] });
    // The period that closes on 1 March 2026 is still the first bond-year: 2%.
    const first = proposeAccruedInterest(stepUp, 10_000, '2026-02-24');
    // The one that closes on 1 September 2026 is the second: 6%.
    const second = proposeAccruedInterest(stepUp, 10_000, '2026-03-10');
    expect(first).toMatchObject({ days: 178, periodDays: 181 });
    expect(first?.amount).toBe(Math.round(100 * (178 / 181) * 0.875 * 100) / 100);
    expect(second?.amount).toBe(Math.round(300 * (11 / 184) * 0.875 * 100) / 100);
  });

  const buy = { id: 't-1', assetId: 'bond-1', type: 'buy' as const, date: noon('2026-03-10'), quantity: 10_000, accruedInterestEur: 60 };
  const now = noon('2026-03-10');

  // Red when a purchase is signed positive.
  it('writes a purchase as money paid: negative, of type accrued, tied to its trade', () => {
    const dividend = buildAccruedDividendDoc({ userId: 'u-1', trade: buy, asset: { ticker: 'ALFA', name: 'BTP Alfa 4%', isin: 'IT0000000001' }, expenseId: 'accrued_t-1', now });
    expect(dividend).toMatchObject({
      grossAmount: -60, taxAmount: 0, netAmount: -60, dividendPerShare: -0.006, dividendType: 'accrued',
      sourceTradeId: 't-1', expenseId: 'accrued_t-1', isAutoGenerated: true, exDate: buy.date, paymentDate: buy.date,
      assetIsin: 'IT0000000001', currency: 'EUR',
    });
    const expense = buildAccruedExpenseDoc({
      userId: 'u-1', trade: buy, assetLabel: 'ALFA', now, personalMemberId: 'm-1',
      category: { categoryId: 'cat-div', categoryName: 'Dividendi' },
    });
    expect(expense).toMatchObject({ type: 'income', amount: -60, accruedOfTradeId: 't-1', personalMemberId: 'm-1', notes: 'Rateo pagato — ALFA', date: buy.date });
    expect(expense).not.toHaveProperty('linkedCashAssetId');
    expect(accruedRowId('t-1')).toBe('accrued_t-1');
  });

  it('writes a sale as money received, and leaves the member and the expense out when not given', () => {
    const sell = { ...buy, type: 'sell' as const };
    expect(buildAccruedDividendDoc({ userId: 'u-1', trade: sell, asset: { ticker: 'ALFA', name: 'BTP Alfa 4%' }, now })).toMatchObject({ netAmount: 60, notes: 'Rateo incassato alla vendita' });
    expect(buildAccruedDividendDoc({ userId: 'u-1', trade: sell, asset: { ticker: 'ALFA', name: 'BTP Alfa 4%' }, now })).not.toHaveProperty('expenseId');
    const expense = buildAccruedExpenseDoc({ userId: 'u-1', trade: sell, assetLabel: 'ALFA', now, category: { categoryId: 'cat-div', categoryName: 'Dividendi' } });
    expect(expense).toMatchObject({ amount: 60, notes: 'Rateo incassato — ALFA' });
    expect(expense).not.toHaveProperty('personalMemberId');
  });

  it('reads no rateo on an adjustment, nor a zero or negative one, and rounds to the cent', () => {
    expect(accruedInterestOf({ type: 'adjustment', accruedInterestEur: 60 })).toBe(0);
    expect(accruedInterestOf({ type: 'buy', accruedInterestEur: 0 })).toBe(0);
    expect(accruedInterestOf({ type: 'buy', accruedInterestEur: -5 })).toBe(0);
    expect(accruedInterestOf(undefined)).toBe(0);
    expect(signedAccrued({ type: 'buy', accruedInterestEur: 12.345 })).toBe(-12.35);
  });
});

describe('describeAccruedPastMonth — a rateo typed on a month already over', () => {
  it('names the month the rows land in', () => {
    expect(describeAccruedPastMonth('2026-09-30', '2026-11-23')).toBe(
      'Il rateo scrive una riga in settembre 2026: Cashflow e Dividendi di quel mese cambiano.'
    );
  });

  // Red when the days are compared, not the months.
  it('says nothing for a trade of this month, even of an earlier day, nor of a later one', () => {
    expect(describeAccruedPastMonth('2026-11-01', '2026-11-23')).toBeNull();
    expect(describeAccruedPastMonth('2026-12-01', '2026-11-23')).toBeNull();
  });
});
