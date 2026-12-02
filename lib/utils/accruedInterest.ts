/**
 * A bond's accrued interest (2026-11-23). Who buys between two coupon dates pays the seller the
 * interest accrued so far and then receives the WHOLE coupon; who sells receives it. The broker
 * settles it with the trade, so the trade moves the account by it — and it is interest, not
 * capital: the price of carry never sees it. In Dividendi it is a row of its own, negative when
 * paid, so the bond's income is the coupon minus what was paid for it.
 * SDK-free: plain values in, documents out.
 */
import type { Asset, BondDetails } from '@/types/assets';
import type { AssetTransaction } from '@/types/assetTransactions';
import { MONTH_NAMES } from '@/lib/constants/months';
import { effectiveBondNominal } from '@/lib/utils/bondPricing';
import { roundToCents } from '@/lib/utils/cents';
import {
  calculateCouponPerShare,
  getApplicableCouponRate,
  getFollowingCouponDate,
  isSingleCouponAtMaturity,
  resolveInflationIndexation,
} from '@/lib/utils/couponUtils';
import { getItalyDateIso, toDate } from '@/lib/utils/dateHelpers';
import { settlementDayIso } from '@/lib/utils/dividendEntitlement';
import { ACCRUED_DIVIDEND_TYPE, ACCRUED_LABELS, signedAccrued } from '@/lib/utils/accruedRows';

export {
  ACCRUED_DIVIDEND_LOCKED,
  ACCRUED_DIVIDEND_TYPE,
  ACCRUED_LABELS,
  ACCRUED_UNLINKED_DELETE_ONLY,
  accruedEditBlock,
  accruedInterestOf,
  accruedRowId,
  dividendRowTypeLabel,
  isAccruedRow,
  isTradeOwnedDividend,
  signedAccrued,
} from '@/lib/utils/accruedRows';

/** The coupons' rule (`dividendProcessor.ts`): the instrument's rate when it has one, else this. */
export const ACCRUED_DEFAULT_TAX_RATE = 26;

const toDay = (iso: string) => Date.parse(`${iso}T00:00:00Z`) / 86_400_000;

/** The coupon period a day falls in: from the last coupon date (or the issue) to the next one. */
export function couponPeriodAround(
  details: Pick<BondDetails, 'issueDate' | 'maturityDate' | 'couponFrequency'>,
  dayIso: string
): { startIso: string; endIso: string; end: Date } | null {
  if (isSingleCouponAtMaturity(details.couponFrequency)) return null;
  // In the browser a bond's dates are Firestore Timestamps: every reader converts them.
  const maturity = toDate(details.maturityDate);
  let start = toDate(details.issueDate);
  // 1.200 periods is a century of monthly coupons: a guard, never reached.
  for (let guard = 0; guard < 1200; guard++) {
    const end = getFollowingCouponDate(start, details.couponFrequency, maturity);
    if (!end) return null;
    const startIso = getItalyDateIso(start);
    const endIso = getItalyDateIso(end);
    if (dayIso < endIso) return startIso <= dayIso ? { startIso, endIso, end } : null;
    start = end;
  }
  return null;
}

export interface AccruedProposal {
  /** Euro, net of `taxRate`. */
  amount: number;
  days: number;
  periodDays: number;
  /** The rate applied, in percent: the instrument's, else `ACCRUED_DEFAULT_TAX_RATE`. */
  taxRate: number;
}

/**
 * The amount the form proposes: the period's coupon on the quantity, for the days from the last
 * coupon to the value date. Null when the app cannot tell — not a bond in euro, no coupon data, an
 * inflation-linked bond (its coupon is not known in advance), a single coupon at maturity, a
 * zero-coupon bond, or nothing accrued yet.
 */
export function proposeAccruedInterest(
  asset: Pick<Asset, 'type' | 'currency' | 'taxRate' | 'bondDetails'>,
  quantity: number,
  tradeDayIso: string
): AccruedProposal | null {
  const details = asset.bondDetails;
  if (asset.type !== 'bond' || !details || !(quantity > 0)) return null;
  if ((asset.currency ?? 'EUR').toUpperCase() !== 'EUR') return null;
  if (resolveInflationIndexation(details) !== null) return null;
  const valueDayIso = settlementDayIso(tradeDayIso);
  const period = couponPeriodAround(details, valueDayIso);
  if (!period) return null;

  const rate = getApplicableCouponRate(period.end, toDate(details.issueDate), details.couponRate, details.couponRateSchedule);
  const perUnit = calculateCouponPerShare(rate, effectiveBondNominal(details.nominalValue), details.couponFrequency);
  const periodDays = toDay(period.endIso) - toDay(period.startIso);
  const days = toDay(valueDayIso) - toDay(period.startIso);
  if (!(perUnit > 0) || periodDays <= 0 || days <= 0) return null;

  const gross = perUnit * quantity * (days / periodDays);
  const taxRate = asset.taxRate && asset.taxRate > 0 ? asset.taxRate : ACCRUED_DEFAULT_TAX_RATE;
  const amount = roundToCents(gross * (1 - taxRate / 100));
  return amount > 0 ? { amount, days, periodDays, taxRate } : null;
}

/** «12 giorni su 182, al netto del 12,5%» — the line under the proposed field. */
export function describeAccruedProposal(proposal: AccruedProposal): string {
  const rate = proposal.taxRate.toLocaleString('it-IT');
  return `Proposto: ${proposal.days} giorni su ${proposal.periodDays}, al netto del ${rate}%. Correggilo con la cifra dell'estratto.`;
}

/** A rateo on a trade of a month already over writes its rows in that month (owner, 2026-11-23): the form says so. */
export function describeAccruedPastMonth(tradeDayIso: string, todayIso: string): string | null {
  if (tradeDayIso.slice(0, 7) >= todayIso.slice(0, 7)) return null;
  const [year, month] = tradeDayIso.split('-').map(Number);
  return `Il rateo scrive una riga in ${MONTH_NAMES[month - 1].toLowerCase()} ${year}: Cashflow e Dividendi di quel mese cambiano.`;
}


/** The Dividendi row of a trade's accrued interest. */
export function buildAccruedDividendDoc(input: {
  userId: string;
  trade: Pick<AssetTransaction, 'id' | 'assetId' | 'type' | 'date' | 'quantity' | 'accruedInterestEur'>;
  asset: { ticker: string; name: string; isin?: string };
  /** The Cashflow row written with it, when there is one. */
  expenseId?: string;
  now: Date;
}): Record<string, unknown> {
  const signed = signedAccrued(input.trade);
  return {
    userId: input.userId,
    assetId: input.trade.assetId,
    assetTicker: input.asset.ticker,
    assetName: input.asset.name,
    ...(input.asset.isin ? { assetIsin: input.asset.isin } : {}),
    exDate: input.trade.date,
    paymentDate: input.trade.date,
    dividendPerShare: input.trade.quantity > 0 ? signed / input.trade.quantity : 0,
    quantity: input.trade.quantity,
    grossAmount: signed,
    taxAmount: 0,
    netAmount: signed,
    currency: 'EUR',
    dividendType: ACCRUED_DIVIDEND_TYPE,
    notes: input.trade.type === 'buy' ? "Rateo pagato all'acquisto" : 'Rateo incassato alla vendita',
    isAutoGenerated: true,
    sourceTradeId: input.trade.id,
    ...(input.expenseId ? { expenseId: input.expenseId } : {}),
    createdAt: input.now,
    updatedAt: input.now,
  };
}

/** The Cashflow row: an income of the dividend category, signed, on the trade's date, with NO account. */
export function buildAccruedExpenseDoc(input: {
  userId: string;
  trade: Pick<AssetTransaction, 'id' | 'type' | 'date' | 'accruedInterestEur'>;
  assetLabel: string;
  category: { categoryId: string; categoryName: string; subCategoryId?: string; subCategoryName?: string };
  /** The person the row is of in the Divisione: the fee row's rule (`tradeFeeOwner`). */
  personalMemberId?: string;
  now: Date;
}): Record<string, unknown> {
  const { category } = input;
  return {
    userId: input.userId,
    type: 'income',
    categoryId: category.categoryId,
    categoryName: category.categoryName,
    ...(category.subCategoryId ? { subCategoryId: category.subCategoryId } : {}),
    ...(category.subCategoryName ? { subCategoryName: category.subCategoryName } : {}),
    amount: signedAccrued(input.trade),
    currency: 'EUR',
    date: input.trade.date,
    notes: accruedRowNote(input.trade.type, input.assetLabel),
    isRecurring: false,
    accruedOfTradeId: input.trade.id,
    ...(input.personalMemberId ? { personalMemberId: input.personalMemberId } : {}),
    createdAt: input.now,
    updatedAt: input.now,
  };
}

export function accruedRowNote(type: AssetTransaction['type'], assetLabel: string): string {
  return `${ACCRUED_LABELS[type === 'buy' ? 'buy' : 'sell']} — ${assetLabel}`;
}
