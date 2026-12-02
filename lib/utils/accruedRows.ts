/**
 * The light half of a bond's accrued interest (2026-12-01): the amount a trade carries, the rows' id,
 * labels and locks — what the cashflow, Dividendi and the ledger's settlement read on every page.
 * The proposal and the rows' documents, with the coupon math they need, live in `accruedInterest.ts`,
 * which re-exports all of this: a shared chunk that imports from here carries none of the coupon math.
 * SDK-free.
 */
import type { AssetTransaction } from '@/types/assetTransactions';
import type { Dividend } from '@/types/dividend';
import type { Expense } from '@/types/expenses';
import { dividendTypeLabels } from '@/lib/constants/dividendTypes';
import { roundToCents } from '@/lib/utils/cents';

export const ACCRUED_DIVIDEND_TYPE = 'accrued';

/** The id of the Dividendi row and of the Cashflow row of a trade's accrued interest. */
export function accruedRowId(tradeId: string): string {
  return `accrued_${tradeId}`;
}

/** What a stored trade carries: a positive euro amount on a purchase or a sale, else nothing. */
export function accruedInterestOf(trade: Pick<AssetTransaction, 'type' | 'accruedInterestEur'> | null | undefined): number {
  if (!trade || trade.type === 'adjustment') return 0;
  const amount = trade.accruedInterestEur ?? 0;
  return amount > 0 ? roundToCents(amount) : 0;
}

/** Signed as money: paid at a purchase (negative), received at a sale (positive). */
export function signedAccrued(trade: Pick<AssetTransaction, 'type' | 'accruedInterestEur'>): number {
  const amount = accruedInterestOf(trade);
  return trade.type === 'buy' ? -amount : amount;
}

/** The Cashflow row of a rateo still tied to its trade: no edit and no delete in Cashflow. */
export function isAccruedRow(row: Pick<Expense, 'accruedOfTradeId'>): boolean {
  return !!row.accruedOfTradeId;
}

/**
 * A Dividendi record of a rateo still tied to its trade: the dividend API refuses to change it and
 * the page offers no «Modifica» / «Elimina». One unlinked by a bulk delete is a record like any other.
 */
export function isTradeOwnedDividend(dividend: Pick<Dividend, 'dividendType' | 'sourceTradeId'>): boolean {
  return dividend.dividendType === ACCRUED_DIVIDEND_TYPE && !!dividend.sourceTradeId;
}

/** What a trade-owned record says in place of «Modifica» and «Elimina», and the API's 409. */
export const ACCRUED_DIVIDEND_LOCKED = 'Segue la sua operazione: si modifica da Patrimonio › Movimenti';

/**
 * What an unlinked rateo says in place of «Modifica» (owner, 2026-12-02): the trade that fixed its
 * amount and date is gone, so nothing is left to correct — and the form could not save a negative
 * net with a type it does not offer.
 */
export const ACCRUED_UNLINKED_DELETE_ONLY = 'Rateo di un’operazione non più nel registro: si può solo eliminare';

/** The sentence a rateo record shows in place of «Modifica»; null for any other record. */
export function accruedEditBlock(dividend: Pick<Dividend, 'dividendType' | 'sourceTradeId'>): string | null {
  if (dividend.dividendType !== ACCRUED_DIVIDEND_TYPE) return null;
  return isTradeOwnedDividend(dividend) ? ACCRUED_DIVIDEND_LOCKED : ACCRUED_UNLINKED_DELETE_ONLY;
}

/** A record's type as Dividendi prints it: «Rateo pagato» / «Rateo incassato» by its sign, else the type's label. */
export function dividendRowTypeLabel(dividend: Pick<Dividend, 'dividendType' | 'netAmount'>): string {
  if (dividend.dividendType !== ACCRUED_DIVIDEND_TYPE) return dividendTypeLabels[dividend.dividendType];
  return ACCRUED_LABELS[dividend.netAmount < 0 ? 'buy' : 'sell'];
}

export const ACCRUED_LABELS = {
  buy: 'Rateo pagato',
  sell: 'Rateo incassato',
} as const;
