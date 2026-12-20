/**
 * Derivation engine for the asset trade ledger (pure, tested).
 *
 * This module is the mathematical core of the "Registro operazioni asset" feature: it folds an
 * asset's BUY/SELL/ADJUSTMENT transactions into a position state (quantity, PMC, cost basis,
 * realized P&L, holding start) and derives the money-weighted metrics (XIRR, total return,
 * invested capital) on top of that state.
 *
 * Design constraints (repo conventions — do not break):
 *   - ZERO Firebase imports. Types only, plus the Italian calendar of dateHelpers (itself pure). The
 *     tests import this module without mocking @/lib/firebase/config — same posture as
 *     allocationUtils.ts. Keeping the money math here (not in the service layer) is a system
 *     invariant of the ledger design.
 *   - TIME IS INJECTED. Any function needing "now" takes it as an explicit Date parameter.
 *
 * Two invariants govern the PMC math and MUST be preserved:
 *   #2 Neither PMC carries a fee (2026-11-12). The native PMC (`averageCost`) is the weighted
 *      average of native trade prices, the EUR one (`costBasisEur / quantity`) the same at
 *      trade-date FX; every capital GAIN stands on them. The fees live in three other places: the
 *      fiscal basis (`fiscalCostBasisEur`, purchase fees included — every tax estimate's), the
 *      money that moved (`investedEur` / `divestedEur`, the XIRR flows) and `feesEur`, so every
 *      RETURN is net of them. A fee is a spending row of its own (lib/utils/tradeFeeExpense.ts).
 *   #4 The migration baseline NEVER produces a holdingStartDate (see §holdingStartDate below).
 */

import type { AssetTransaction } from '@/types/assetTransactions';
import { getItalyDateIso, getItalyMonth, getItalyYear } from '@/lib/utils/dateHelpers';
import { roundToCents } from '@/lib/utils/cents';
import { accruedInterestOf } from '@/lib/utils/accruedRows';

/** Float-dust tolerance: quantities within this of a boundary are treated as the boundary. */
export const EPSILON = 1e-9;

/**
 * `DD/MM/YYYY` of the Italian calendar day, for a user-facing message. A baseline is dated to
 * start-of-day Italy, which is the previous evening in UTC: formatting it in the server's zone
 * would name the wrong day on Vercel.
 */
function formatItalyDay(date: Date): string {
  const [year, month, day] = getItalyDateIso(date).split('-');
  return `${day}/${month}/${year}`;
}

/** Milliseconds in one day; used for the day-exact XIRR discounting. */
const MS_PER_DAY = 24 * 60 * 60 * 1000;

// ---------------------------------------------------------------------------
// Errors
// ---------------------------------------------------------------------------

/**
 * A transaction sequence that cannot represent a valid position history.
 * `userMessage` is Italian and user-displayable — the Admin API route forwards it verbatim in the
 * 422 body, so it must never contain internal detail.
 */
export class LedgerValidationError extends Error {
  code: 'SELL_EXCEEDS_HOLDING' | 'NEGATIVE_INPUT' | 'BASELINE_NOT_FIRST';
  userMessage: string;
  transactionId?: string;

  constructor(
    code: 'SELL_EXCEEDS_HOLDING' | 'NEGATIVE_INPUT' | 'BASELINE_NOT_FIRST',
    userMessage: string,
    transactionId?: string,
  ) {
    super(userMessage);
    this.name = 'LedgerValidationError';
    this.code = code;
    this.userMessage = userMessage;
    this.transactionId = transactionId;
    // Restore the prototype chain so `instanceof LedgerValidationError` holds after transpilation
    // to older targets (well-known TS gotcha when extending built-in Error).
    Object.setPrototypeOf(this, LedgerValidationError.prototype);
  }
}

// ---------------------------------------------------------------------------
// Ordering
// ---------------------------------------------------------------------------

/**
 * Rank of a transaction WITHIN a single date. Baseline first (it is the opening position), then
 * buy → sell → adjustment. The buy-before-sell rule matters: a same-day buy+sell of a brand-new
 * asset is only valid if the buy is applied first, otherwise the sell would over-sell an empty
 * position and the whole sequence would be wrongly rejected.
 */
function sameDateRank(t: AssetTransaction): number {
  if (t.isBaseline === true) return -1;
  switch (t.type) {
    case 'buy':
      return 0;
    case 'sell':
      return 1;
    case 'adjustment':
      return 2;
  }
}

/**
 * Sort transactions into deterministic replay order: date, then same-date type rank, then
 * createdAt, then id as a final total-order tie-break. Returns a new array; the input is not
 * mutated. Every other function in this module sorts internally via this helper — callers may
 * pass transactions in any order.
 */
export function sortTransactionsForReplay(transactions: AssetTransaction[]): AssetTransaction[] {
  return [...transactions].sort((a, b) => {
    const dateDiff = a.date.getTime() - b.date.getTime();
    if (dateDiff !== 0) return dateDiff;

    const rankDiff = sameDateRank(a) - sameDateRank(b);
    if (rankDiff !== 0) return rankDiff;

    const createdDiff = a.createdAt.getTime() - b.createdAt.getTime();
    if (createdDiff !== 0) return createdDiff;

    return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
  });
}

// ---------------------------------------------------------------------------
// Splits
// ---------------------------------------------------------------------------

/** What an adjustment that was a split did, and the units a photo shows without it and with it. */
export interface SplitReading {
  factor: number;
  before: number[];
  after: number[];
}

/** A trade as the market readings take it. `isCarried`: dated before the two valuations it is handed to. */
export type LedgerTrade = AssetTransaction & { split?: SplitReading; isCarried?: boolean };

export const isSplit = (trade: LedgerTrade) => trade.split !== undefined;

/** How far from the old cost a split may land. */
const SPLIT_COST_TOLERANCE = 0.01;
/** 11 for 10, the smallest split read as one: under it an adjustment is a count put right. */
const SPLIT_MIN_FACTOR = 1.1;
/** The PMC must move too: units added at the same PMC are a correction, however small the PMC. */
const SPLIT_MIN_PMC_MOVE = 1.05;
const magnitude = (factor: number) => Math.max(factor, 1 / factor) + EPSILON;

/**
 * The factor of a split, undefined for a correction. Both are typed as a «Rettifica»; what tells them
 * apart is the COST: a split multiplies the units and divides the PMC by the same factor, a correction
 * changes what was paid. An instrument with no unit before the adjustment has nothing to split.
 */
function splitFactorOf(before: { quantity: number; cost: number }, after: AssetTransaction): number | undefined {
  if (!(before.quantity > EPSILON) || !(before.cost > 0) || !(after.quantity > 0) || !(after.pricePerUnit > 0)) return undefined;
  const pmcFactor = before.cost / before.quantity / after.pricePerUnit;
  // A reverse split of shares pays in cash the fraction of a new one it cannot give: 105, 1 for 10, leave 10.
  const merged = Math.round(1 / pmcFactor);
  const lost = before.quantity / merged - after.quantity;
  const isWhole = Number.isInteger(before.quantity) && Number.isInteger(after.quantity);
  if (isWhole && merged >= 2 && Math.abs(1 / pmcFactor / merged - 1) <= SPLIT_COST_TOLERANCE && lost >= 0 && lost < 1) return 1 / merged;

  const factor = after.quantity / before.quantity;
  if (magnitude(factor) < SPLIT_MIN_FACTOR || magnitude(pmcFactor) < SPLIT_MIN_PMC_MOVE) return undefined;
  const exactPmc = before.cost / after.quantity;
  const isSameCost = Math.abs(after.pricePerUnit - exactPmc) <= SPLIT_COST_TOLERANCE * exactPmc;
  return isSameCost || Math.abs(after.pricePerUnit - roundToCents(exactPmc)) <= EPSILON ? factor : undefined;
}

/**
 * The units one instrument's photo may show without the split at `position` and with it: the ledger's
 * steps in the split's month up to it, then from it to the end of the next month, where a late trade may land.
 */
function unitsAround(trades: readonly AssetTransaction[], units: readonly number[], position: number): Pick<SplitReading, 'before' | 'after'> {
  const monthOf = (trade: AssetTransaction) => getItalyYear(trade.date) * 12 + getItalyMonth(trade.date);
  const month = monthOf(trades[position]);
  const start = trades.findIndex((trade) => monthOf(trade) === month);
  const last = trades.findLastIndex((trade) => monthOf(trade) <= month + 1);
  return { before: [units[start - 1] ?? 0, ...units.slice(start, position)], after: units.slice(position, last + 1) };
}

/** The ledger with its splits named (`splitFactorOf`); pass the WHOLE ledger, the position before each is read from it. */
export function withSplitFactors(transactions: AssetTransaction[]): LedgerTrade[] {
  const byAsset = new Map<string, { trades: AssetTransaction[]; units: number[]; cost: number }>();
  const splits = new Map<AssetTransaction, { factor: number; position: number }>();
  const ordered = sortTransactionsForReplay(transactions);
  for (const trade of ordered) {
    const ledger = byAsset.get(trade.assetId) ?? { trades: [], units: [], cost: 0 };
    byAsset.set(trade.assetId, ledger);
    const quantity = ledger.units[ledger.units.length - 1] ?? 0;
    const traded = trade.quantity * trade.pricePerUnit;
    const factor = trade.type === 'adjustment' ? splitFactorOf({ quantity, cost: ledger.cost }, trade) : undefined;
    if (factor !== undefined) splits.set(trade, { factor, position: ledger.trades.length });
    ledger.trades.push(trade);
    if (trade.type === 'buy') {
      ledger.units.push(quantity + trade.quantity);
      ledger.cost += traded;
    } else if (trade.type === 'sell') {
      ledger.units.push(quantity - trade.quantity);
      ledger.cost = quantity > 0 ? ledger.cost * (1 - trade.quantity / quantity) : 0;
    } else {
      ledger.units.push(trade.quantity);
      ledger.cost = traded;
    }
  }
  return ordered.map((trade) => {
    const split = splits.get(trade);
    if (!split) return trade;
    const { trades, units } = byAsset.get(trade.assetId)!;
    return { ...trade, split: { factor: split.factor, ...unitsAround(trades, units, split.position) } };
  });
}

// ---------------------------------------------------------------------------
// Position replay
// ---------------------------------------------------------------------------

export interface LedgerPositionState {
  quantity: number;
  averageCost: number | undefined;      // native PMC; undefined only before any transaction
  costBasisEur: number;                 // EUR cost of the OPEN position, no fee (2026-11-12)
  averageCostEur: number | undefined;   // costBasisEur / quantity, no fee; undefined when quantity === 0
  /** The open position's cost, purchase fees INCLUDED: every tax estimate's basis. */
  fiscalCostBasisEur: number;
  fiscalAverageCostEur: number | undefined; // fiscalCostBasisEur / quantity; undefined when quantity === 0
  /** Σ every buy's and sell's fees: what a return is net of. */
  feesEur: number;
  realizedPnlEur: number;               // cumulative since baseline, no fee (2026-11-12)
  realizedByYear: Record<number, number>; // fiscal year (getItalyYear of sell date) → EUR
  investedEur: number;                  // Σ buy (quantity·priceEur + fees), baseline included
  divestedEur: number;                  // Σ sell (quantity·priceEur − fees)
  holdingStartDate: Date | undefined;   // see §holdingStartDate — undefined means "do not overwrite"
}

/** Reject negative primitive inputs early (defense in depth; zod also guards the write path). */
function assertNonNegative(t: AssetTransaction): void {
  if (t.quantity < 0 || t.pricePerUnit < 0 || t.priceEur < 0 || (t.fees ?? 0) < 0) {
    throw new LedgerValidationError(
      'NEGATIVE_INPUT',
      'Quantità, prezzo e commissioni non possono essere negativi.',
      t.id,
    );
  }
}

/**
 * Per-transaction side effect of a replay. Emitted for EVERY transaction (baseline, buy, sell,
 * adjustment) so a caller can index by id with no holes; the optional fields are populated ONLY
 * for a `sell`.
 */
export interface LedgerTransactionEffect {
  transactionId: string;
  /** Sell only: quantity × (sale price − the fee-free EUR PMC); the sale's fee is a row of its own. */
  realizedPnlEur?: number;
  /** Sell only: quantity × averageCostEur at the instant of the sale. The % denominator. */
  soldCostBasisEur?: number;
  /** Sell only: the fee-free EUR PMC at the instant of the sale (costBasisEur / quantity before it). */
  averageCostEurAtTrade?: number;
  /**
   * Sell only: the FISCAL gain — the sale's gross minus its fee minus the fiscal cost of the units
   * sold (purchase fees included). Both fees deducted (owner, 2026-11-12): it sits below what a
   * broker that ignores commissions withholds by fees × rate, and the «Tasse trattenute» the owner
   * types wins sale by sale. It feeds the tax ESTIMATE only (lib/utils/saleTax.ts).
   */
  taxableGainEur?: number;
}

/**
 * Replay an asset's full transaction list into its current position state, alongside the
 * per-transaction effects (realized P&L, sold cost basis, PMC-at-trade — sell only).
 *
 * Deterministic fold over the sorted sequence. Throws LedgerValidationError on any invalid history
 * (over-sell, negative input, a transaction dated before the baseline) — this is also the route's
 * pre-write validation: editing or deleting a mid-history trade re-runs the whole replay, so a
 * later over-sell is caught even though the edited trade itself looks fine.
 *
 * §holdingStartDate — set to the transaction date whenever quantity moves from <= 0 to > 0 AND the
 * transaction is NOT the baseline. Rationale (invariant #4, do not "simplify" away): the baseline
 * freezes a position whose real holding began long before migration day. computeDividendYieldMetrics
 * (lib/utils/yieldOnCost.ts) and the total-return calc in app/api/dividends/stats/route.ts drop
 * every dividend paid before Asset.holdingStartDate; stamping the migration date here would silently
 * zero out YOC for the whole existing portfolio. `holdingStartDate: undefined` in the result means
 * "leave the asset doc's existing value untouched" — the write path must never deleteField() it.
 */
export function replayTransactionsWithEffects(
  transactions: AssetTransaction[],
): { state: LedgerPositionState; effects: LedgerTransactionEffect[] } {
  const sorted = sortTransactionsForReplay(transactions);

  // A baseline is the opening position: nothing may precede it. After sorting it can only be at
  // index 0 (the baseline outranks same-day trades); anywhere else means an earlier-dated trade
  // slipped in. Since 2026-09-13 this is the ONLY floor a trade date has — an asset without a
  // baseline accepts any past date — so the message names the day the user has to respect.
  const baselineIndex = sorted.findIndex((t) => t.isBaseline === true);
  if (baselineIndex > 0) {
    throw new LedgerValidationError(
      'BASELINE_NOT_FIRST',
      `Su questo asset le operazioni partono dalla posizione iniziale del ${formatItalyDay(sorted[baselineIndex].date)}: una data precedente non è registrabile.`,
      sorted[baselineIndex].id,
    );
  }

  const state: LedgerPositionState = {
    quantity: 0,
    averageCost: undefined,
    costBasisEur: 0,
    averageCostEur: undefined,
    fiscalCostBasisEur: 0,
    fiscalAverageCostEur: undefined,
    feesEur: 0,
    realizedPnlEur: 0,
    realizedByYear: {},
    investedEur: 0,
    divestedEur: 0,
    holdingStartDate: undefined,
  };
  const effects: LedgerTransactionEffect[] = [];

  for (const t of sorted) {
    assertNonNegative(t);
    const prevQuantity = state.quantity;
    const effect: LedgerTransactionEffect = { transactionId: t.id };

    switch (t.type) {
      case 'buy': {
        // Native PMC is a weighted average of native prices, fees EXCLUDED (invariant #2).
        // (prevAverageCost is treated as 0 when the previous quantity was 0.)
        const prevAverageCost = state.averageCost ?? 0;
        const newQuantity = prevQuantity + t.quantity;
        state.averageCost =
          newQuantity > 0
            ? (prevQuantity * prevAverageCost + t.quantity * t.pricePerUnit) / newQuantity
            : prevAverageCost;
        state.quantity = newQuantity;

        // The PMC stands on price × quantity alone (owner, 2026-11-12): the fee is a spending row of its own
        // (lib/utils/tradeFeeExpense.ts). The fiscal basis keeps it — every tax estimate reads that one.
        const fees = t.fees ?? 0;
        const addedCostEur = t.quantity * t.priceEur;
        state.costBasisEur += addedCostEur;
        state.fiscalCostBasisEur += addedCostEur + fees;
        state.investedEur += addedCostEur + fees;
        state.feesEur += fees;
        break;
      }

      case 'sell': {
        if (t.quantity > state.quantity + EPSILON) {
          throw new LedgerValidationError(
            'SELL_EXCEEDS_HOLDING',
            'La vendita supera la quantità posseduta a quella data.',
            t.id,
          );
        }
        // Both EUR averages as of this instant (before reducing the position).
        const averageCostEur = state.quantity > 0 ? state.costBasisEur / state.quantity : 0;
        const fiscalAverageCostEur = state.quantity > 0 ? state.fiscalCostBasisEur / state.quantity : 0;
        const fees = t.fees ?? 0;
        const grossEur = t.quantity * t.priceEur;
        const soldCostBasis = t.quantity * averageCostEur;
        const soldFiscalCost = t.quantity * fiscalAverageCostEur;
        const realized = grossEur - soldCostBasis; // fee-free: the fee is a row (owner, 2026-11-12)

        state.realizedPnlEur += realized;
        const year = getItalyYear(t.date);
        state.realizedByYear[year] = (state.realizedByYear[year] ?? 0) + realized;
        state.costBasisEur -= soldCostBasis;
        state.fiscalCostBasisEur -= soldFiscalCost;
        state.divestedEur += grossEur - fees;
        state.feesEur += fees;
        state.quantity -= t.quantity;
        // Native averageCost is UNCHANGED — selling never moves the PMC (regime amministrato).

        effect.realizedPnlEur = realized;
        effect.soldCostBasisEur = soldCostBasis;
        effect.averageCostEurAtTrade = averageCostEur;
        effect.taxableGainEur = grossEur - fees - soldFiscalCost; // the fiscal gain: both fees deducted (owner, 2026-11-12)

        // Clamp float dust when the position closes; keep the last native PMC (harmless at qty 0,
        // and every consumer filters on quantity > 0).
        if (state.quantity <= EPSILON) {
          state.quantity = 0;
          state.costBasisEur = 0;
          state.fiscalCostBasisEur = 0;
        }
        break;
      }

      case 'adjustment': {
        // Absolute reset: new quantity + new PMC from this date onward. Splits and corrections.
        // No realized P&L, no cash movement, no fees.
        state.quantity = t.quantity;
        state.averageCost = t.pricePerUnit;
        state.costBasisEur = t.quantity * t.priceEur;
        state.fiscalCostBasisEur = state.costBasisEur;
        break;
      }
    }

    // Shared holding-start rule (applies to buy and adjustment alike; never to the baseline).
    if (prevQuantity <= 0 && state.quantity > 0 && t.isBaseline !== true) {
      state.holdingStartDate = t.date;
    }

    effects.push(effect);
  }

  state.averageCostEur = state.quantity > 0 ? state.costBasisEur / state.quantity : undefined;
  state.fiscalAverageCostEur = state.quantity > 0 ? state.fiscalCostBasisEur / state.quantity : undefined;
  return { state, effects };
}

/** Wrapper kept for the many callers that only need the final position state. */
export function replayTransactions(transactions: AssetTransaction[]): LedgerPositionState {
  return replayTransactionsWithEffects(transactions).state;
}

// ---------------------------------------------------------------------------
// Asset-doc projection
// ---------------------------------------------------------------------------

/**
 * Project the replay result into the exact fields written back to assets/{assetId}. Single tested
 * source of truth for the write path. `averageCost`/`averageCostEur: undefined` can only occur for
 * an empty sequence (the route never writes in that case) or, for the two EUR averages alone, when
 * the position just closed (quantity 0 — see the clamp in replayTransactionsWithEffects, harmless
 * since every G/P consumer filters on quantity > 0 first); `holdingStartDate: undefined` means "do
 * not write" (see §holdingStartDate). `averageCostEur` is the fee-free PMC every G/P reads,
 * `fiscalAverageCostEur` the cost with purchase fees every tax estimate reads (lib/utils/costBasisEur.ts).
 */
export function buildDerivedAssetFields(state: LedgerPositionState): {
  quantity: number;
  averageCost: number | undefined;
  averageCostEur: number | undefined;
  fiscalAverageCostEur: number | undefined;
  holdingStartDate: Date | undefined;
} {
  return {
    quantity: state.quantity,
    averageCost: state.averageCost,
    averageCostEur: state.averageCostEur,
    fiscalAverageCostEur: state.fiscalAverageCostEur,
    holdingStartDate: state.holdingStartDate,
  };
}

// ---------------------------------------------------------------------------
// Cash settlement
// ---------------------------------------------------------------------------

/**
 * Signed EUR delta to apply to the linked cash asset's balance for ONE transaction.
 *   buy  → −(quantity·priceEur + fees + rateo)                    (cash debited)
 *   sell → +(quantity·priceEur − fees − withheldTaxEur + rateo)   (cash credited)
 *   adjustment, or no linkedCashAssetId → 0
 *
 * A sell credits what the broker actually paid out: in regime amministrato the capital-gains tax
 * leaves the proceeds the day of the sale, and crediting the gross left the owner to lower the
 * account by hand — a movement every verdict then read as «altre variazioni» (2026-09-20).
 * Rounded to the cent, because that is what reaches a bank account (lib/utils/cents.ts); the
 * rounding is sign-symmetric, so a reversal cancels its application exactly.
 *
 * Pure so edit/delete flows can net reversal = −computeCashDelta(old) with
 * application = computeCashDelta(new) into a single per-cash-asset delta.
 */
export function computeCashDelta(t: AssetTransaction): number {
  if (!t.linkedCashAssetId || t.type === 'adjustment') return 0;
  const fees = t.fees ?? 0;
  // A bond's accrued interest is settled with the trade: paid by who buys, received by who sells.
  const accrued = accruedInterestOf(t);
  if (t.type === 'buy') return roundToCents(-(t.quantity * t.priceEur + fees + accrued));
  return roundToCents(t.quantity * t.priceEur - fees - (t.withheldTaxEur ?? 0) + accrued); // sell
}

// ---------------------------------------------------------------------------
// XIRR (money-weighted, date-exact)
// ---------------------------------------------------------------------------

export interface XirrFlow {
  date: Date;
  amountEur: number;
}

/**
 * Build the dated EUR cash-flow series for an asset's XIRR, sorted ascending by date.
 *
 *   buy        → −(quantity·priceEur + fees) at t.date   (baseline included — the opening outlay)
 *   sell       → +(quantity·priceEur − fees) at t.date
 *   adjustment → NO flow. Splits are value-neutral, so a quantity-correcting adjustment slightly
 *                distorts XIRR — accepted v1 limitation.
 *   dividend   → +amountEur at its payment date (the CALLER scopes dividends to
 *                paymentDate >= first ledger date AND >= holdingStartDate, and passes NET EUR).
 *   terminal   → +currentValueEur at `now`, ONLY if the current quantity > 0 (a closed position's
 *                last real flow is its final sell).
 */
export function buildXirrFlows(input: {
  transactions: AssetTransaction[];
  dividendsNetEur: { date: Date; amountEur: number }[];
  currentValueEur: number;
  now: Date;
}): XirrFlow[] {
  const flows: XirrFlow[] = [];

  for (const t of input.transactions) {
    if (t.type === 'buy') {
      flows.push({ date: t.date, amountEur: -(t.quantity * t.priceEur + (t.fees ?? 0)) });
    } else if (t.type === 'sell') {
      flows.push({ date: t.date, amountEur: t.quantity * t.priceEur - (t.fees ?? 0) });
    }
    // adjustment → intentionally no flow
  }

  for (const dividend of input.dividendsNetEur) {
    flows.push({ date: dividend.date, amountEur: dividend.amountEur });
  }

  // Only an open position has a terminal (mark-to-market) inflow.
  const state = replayTransactions(input.transactions);
  if (state.quantity > 0) {
    flows.push({ date: input.now, amountEur: input.currentValueEur });
  }

  flows.sort((a, b) => a.date.getTime() - b.date.getTime());
  return flows;
}

/**
 * The shortest holding a money-weighted return may be ANNUALISED over, in days. The same floor
 * Rendimenti applies to the portfolio (below six months the hero is the period return): a
 * position opened 47 days ago compounded to a year reads «+4388%», a figure nobody can use.
 */
export const MIN_ANNUALIZABLE_DAYS = 180;

/**
 * How many days the ledger covers — the earliest real flow (a buy or a sell, the baseline
 * included since it opens the position) to `now`. Null with no flow at all.
 */
export function ledgerSpanDays(transactions: AssetTransaction[], now: Date): number | null {
  const times = transactions.filter((t) => t.type !== 'adjustment').map((t) => t.date.getTime());
  if (times.length === 0) return null;
  return (now.getTime() - Math.min(...times)) / MS_PER_DAY;
}

/**
 * Internal net-present-value of a flow series at annual rate `r`, discounting each flow by the
 * actual day count since the earliest flow: NPV(r) = Σ amount_i / (1 + r)^(days_i / 365).
 */
function computeNpv(amounts: number[], years: number[], r: number): number {
  let sum = 0;
  for (let i = 0; i < amounts.length; i++) {
    sum += amounts[i] / Math.pow(1 + r, years[i]);
  }
  return sum;
}

/** Analytic derivative of computeNpv with respect to `r` (for Newton–Raphson). */
function computeNpvDerivative(amounts: number[], years: number[], r: number): number {
  let sum = 0;
  for (let i = 0; i < amounts.length; i++) {
    sum += amounts[i] * -years[i] * Math.pow(1 + r, -years[i] - 1);
  }
  return sum;
}

/** Bisection fallback on [−0.9999, 10]; null when the bracket shows no sign change. */
function solveXirrByBisection(amounts: number[], years: number[]): number | null {
  let lo = -0.9999;
  let hi = 10;
  let fLo = computeNpv(amounts, years, lo);
  let fHi = computeNpv(amounts, years, hi);
  if (!isFinite(fLo) || !isFinite(fHi)) return null;
  if (Math.abs(fLo) < 1e-7) return lo;
  if (Math.abs(fHi) < 1e-7) return hi;
  if (fLo * fHi > 0) return null; // no root bracketed

  for (let iter = 0; iter < 200; iter++) {
    const mid = (lo + hi) / 2;
    const fMid = computeNpv(amounts, years, mid);
    if (Math.abs(fMid) < 1e-7 || (hi - lo) / 2 < EPSILON) return mid;
    if (fLo * fMid < 0) {
      hi = mid;
      fHi = fMid;
    } else {
      lo = mid;
      fLo = fMid;
    }
  }
  return (lo + hi) / 2;
}

/**
 * Solve the money-weighted internal rate of return for a dated flow series.
 *
 * The result is the ANNUALIZED rate as a FRACTION (e.g. 0.10 == 10%/yr); multiply by 100 for
 * display. Stated explicitly to prevent the ×100 drift bugs the repo has seen with TWR. The UI
 * renders `null` as "–", never 0.
 *
 * Newton–Raphson from r₀ = 0.1 (max 100 iterations, tolerance 1e-7); on non-convergence, a near-zero
 * derivative, or a step leaving the valid domain, it falls back to bisection on [−0.9999, 10].
 * Returns null when: fewer than 2 flows, all flows the same sign, total span < 1 day, or the
 * bisection bracket shows no sign change.
 *
 * This is deliberately SEPARATE from calculateIRR in performanceService.ts, which is
 * monthly-bucketed and snapshot-based. Both are kept; they answer different questions.
 */
export function computeAssetXirr(flows: XirrFlow[]): number | null {
  if (flows.length < 2) return null;

  const hasPositive = flows.some((f) => f.amountEur > 0);
  const hasNegative = flows.some((f) => f.amountEur < 0);
  if (!hasPositive || !hasNegative) return null; // no sign change → no root

  const times = flows.map((f) => f.date.getTime());
  const t0 = Math.min(...times);
  const tEnd = Math.max(...times);
  if ((tEnd - t0) / MS_PER_DAY < 1) return null; // span shorter than a day is not annualizable

  const amounts = flows.map((f) => f.amountEur);
  const years = flows.map((f) => (f.date.getTime() - t0) / MS_PER_DAY / 365);

  // Newton–Raphson.
  let r = 0.1;
  let converged = false;
  for (let iter = 0; iter < 100; iter++) {
    const value = computeNpv(amounts, years, r);
    if (Math.abs(value) < 1e-7) {
      converged = true;
      break;
    }
    const derivative = computeNpvDerivative(amounts, years, r);
    if (!isFinite(derivative) || Math.abs(derivative) < 1e-12) break; // flat → bisection
    const next = r - value / derivative;
    if (!isFinite(next) || next <= -0.9999 || next > 1e6) break; // left the domain → bisection
    if (Math.abs(next - r) < 1e-10) {
      r = next;
      converged = Math.abs(computeNpv(amounts, years, r)) < 1e-7;
      break;
    }
    r = next;
  }
  if (converged) return r;

  return solveXirrByBisection(amounts, years);
}

// ---------------------------------------------------------------------------
// Per-asset total return
// ---------------------------------------------------------------------------

export interface AssetTotalReturn {
  investedEur: number;          // state.investedEur (denominator)
  realizedPnlEur: number;
  unrealizedPnlEur: number;     // currentValueEur − state.costBasisEur (0 when closed), fee-free
  dividendsNetEur: number;      // same scoped set used for XIRR
  feesEur: number;              // Σ every trade's fees (state.feesEur)
  totalReturnEur: number;       // realized + unrealized + dividends − fees: net, like the XIRR
  totalReturnPct: number | null; // totalReturnEur / investedEur; null when investedEur === 0
  isClosed: boolean;            // quantity === 0 with a non-empty ledger
}

/**
 * Ledger-based total return for one asset, including closed positions and partial sells, with BOTH
 * sides of the ratio in EUR. Replaces the static price-vs-PMC `totalReturnAssets` figure (which
 * excludes sold positions and mixes native price with EUR dividends).
 */
export function computeAssetTotalReturn(
  state: LedgerPositionState,
  currentValueEur: number,
  dividendsNetEur: number,
): AssetTotalReturn {
  const unrealizedPnlEur = state.quantity > 0 ? currentValueEur - state.costBasisEur : 0;
  // A RETURN is net of every fee, like the XIRR's flows; the gains above it are fee-free (owner, 2026-11-12).
  const totalReturnEur = state.realizedPnlEur + unrealizedPnlEur + dividendsNetEur - state.feesEur;
  const totalReturnPct = state.investedEur === 0 ? null : totalReturnEur / state.investedEur;
  const isClosed = state.quantity === 0 && (state.investedEur > 0 || state.divestedEur > 0);

  return {
    investedEur: state.investedEur,
    realizedPnlEur: state.realizedPnlEur,
    unrealizedPnlEur,
    dividendsNetEur,
    feesEur: state.feesEur,
    totalReturnEur,
    totalReturnPct,
    isClosed,
  };
}

// ---------------------------------------------------------------------------
// Invested capital (Rendimenti)
// ---------------------------------------------------------------------------

/**
 * Net capital invested through the ledger within [start, end] (INCLUSIVE), across all assets.
 *
 *   investedEur = Σ buy  (quantity·priceEur + fees)   with start <= date <= end
 *   divestedEur = Σ sell (quantity·priceEur − fees)
 *   netInvestedEur = investedEur − divestedEur
 *
 * Baselines and adjustments move no money and are ignored. Until 2026-09-20 a baseline counted
 * as a buy («capital in play»), and the one surface that reads this function printed it as money
 * spent: a migration run in July put 174.106 € of opening positions inside a year-to-date window
 * and Rendimenti said «Hai investito 134.988 € dal registro» on an account that had bought
 * 49.089 € and sold 53.436 €. The boundary flows (lib/utils/portfolioFlows.ts) never counted it.
 */
export function computeInvestedCapital(
  transactions: AssetTransaction[],
  start: Date,
  end: Date,
): { investedEur: number; divestedEur: number; netInvestedEur: number } {
  const startMs = start.getTime();
  const endMs = end.getTime();
  let investedEur = 0;
  let divestedEur = 0;

  for (const t of transactions) {
    const ms = t.date.getTime();
    if (ms < startMs || ms > endMs) continue;
    if (t.type === 'buy') {
      // A migration baseline is an opening position, not a purchase.
      if (t.isBaseline) continue;
      investedEur += t.quantity * t.priceEur + (t.fees ?? 0);
    } else if (t.type === 'sell') {
      divestedEur += t.quantity * t.priceEur - (t.fees ?? 0);
    }
    // adjustment → ignored (no money movement)
  }

  return { investedEur, divestedEur, netInvestedEur: investedEur - divestedEur };
}

// ---------------------------------------------------------------------------
// Realized P&L by fiscal year, across assets (Rendimenti)
// ---------------------------------------------------------------------------

/** Realized P&L per fiscal year, plus how many assets could not be replayed. */
export interface RealizedGainsAggregate {
  byYear: Record<number, number>;
  /**
   * Assets whose replay threw and were left out of the totals. This is a TAX figure: a total that
   * is quietly short by one position is worse than no total, so the count reaches the UI instead of
   * dying in a silent catch.
   */
  skippedAssets: number;
}

/**
 * Sum of realized P&L (EUR) per fiscal year, across every asset's own replay.
 *
 * `replayTransactions` replays ONE asset's position, so the input must be grouped by `assetId`
 * BEFORE folding — realized P&L is PMC-dependent per position, and folding transactions from
 * different assets together would silently cross-contaminate their cost bases.
 */
export function aggregateRealizedByYear(transactions: AssetTransaction[]): RealizedGainsAggregate {
  const byAsset = new Map<string, AssetTransaction[]>();
  transactions.forEach((t) => {
    const arr = byAsset.get(t.assetId) ?? [];
    arr.push(t);
    byAsset.set(t.assetId, arr);
  });

  const byYear: Record<number, number> = {};
  let skippedAssets = 0;

  byAsset.forEach((assetTransactions, assetId) => {
    try {
      const { realizedByYear } = replayTransactions(assetTransactions);
      Object.entries(realizedByYear).forEach(([year, amount]) => {
        byYear[Number(year)] = (byYear[Number(year)] ?? 0) + amount;
      });
    } catch (error) {
      // A per-asset sequence is server-validated at write time, so this should not happen; when it
      // does, one asset must not take down the whole card — but the total is now incomplete and
      // both the console and the card have to say so.
      skippedAssets += 1;
      console.warn('Realized gains: skipping an asset whose ledger replay failed', {
        assetId,
        transactionCount: assetTransactions.length,
        operation: 'aggregateRealizedByYear',
        error: error instanceof Error ? error.message : String(error),
      });
    }
  });

  return { byYear, skippedAssets };
}
