import type { AssetType } from './assets';
import type { TradeFxSource } from '@/lib/utils/tradeFx';

/**
 * Firestore collection names for the trade ledger. Kept in this Firebase-free module so the
 * client service (client SDK reads) and the server use case (Admin SDK writes) resolve them from
 * a single source.
 */
export const ASSET_TRANSACTIONS_COLLECTION = 'assetTransactions';
export const ASSET_TRANSACTIONS_META_COLLECTION = 'assetTransactionsMeta';

/**
 * Asset types that are managed through the trade ledger.
 * cash (balance-as-quantity), realestate (estimated value) and pensionFund (statement value, fed by
 * `pensionContributions`) are deliberately excluded: their "quantity" is not the result of trading
 * operations.
 */
const LEDGER_ASSET_TYPES = ['stock', 'etf', 'bond', 'crypto', 'commodity'] as const satisfies readonly AssetType[];

/** True when `type` is managed through the trade ledger (its quantity/PMC are replay-derived). */
export function isLedgerAssetType(type: AssetType): boolean {
  return (LEDGER_ASSET_TYPES as readonly AssetType[]).includes(type);
}

// WARNING (checklist comment): adding a value here requires updating, in lock-step:
//   - the replay switch in lib/utils/assetTransactionUtils.ts (replayTransactions)
//   - the zod schema in lib/server/validation.ts (assetTransactionTypeSchema)
//   - the type chips/labels in components/assets/TransactionDialog.tsx
export type AssetTransactionType = 'buy' | 'sell' | 'adjustment';

/**
 * One trade in the asset ledger.
 *
 * Semantics by type:
 * - buy:        quantity = units bought (> 0); pricePerUnit = paid price per unit.
 * - sell:       quantity = units sold (> 0);  pricePerUnit = sale price per unit.
 * - adjustment: ABSOLUTE RESET — quantity = new total quantity (>= 0),
 *               pricePerUnit = new PMC. No realized P&L, no cash settlement.
 *
 * Currency convention: pricePerUnit follows the SAME unit basis as Asset.averageCost
 * today (native currency; for Borsa Italiana bonds the already-converted EUR-per-unit
 * value). priceEur is the per-unit EUR value at trade date (== pricePerUnit
 * for EUR-denominated assets).
 */
export interface AssetTransaction {
  id: string;
  userId: string;            // data owner (ownerId), same scoping as every data collection
  assetId: string;
  type: AssetTransactionType;
  date: Date;                // execution date; any past date up to today (Italy) — a migrated asset's
                             // trades cannot precede its baseline (replay: BASELINE_NOT_FIRST)
  quantity: number;
  pricePerUnit: number;      // native currency per unit (>= 0)
  priceEur: number;          // EUR per unit at trade date (>= 0); == pricePerUnit for EUR assets
  fees?: number;             // total EUR commissions (>= 0). Never in the PMC; in the fiscal basis; a
                             // spending row when the trade names one (feeExpenseId). buy: debited with
                             // the cash; sell: subtracted from proceeds; adjustment: not allowed
  linkedCashAssetId?: string; // optional settlement cash asset (buy debits, sell credits)
  // The cashflow row the fees were written to (lib/utils/tradeFeeExpense.ts), when a fee category
  // was set. Server-owned: the form never sends it. Absent on trades saved before 2026-11-12.
  feeExpenseId?: string;
  // SELL only: the capital-gains tax the broker withheld at the sale, EUR (>= 0), typed from the
  // statement over a prefilled estimate. It lowers what the settlement account receives and
  // replaces the estimate in the period readings (periodSales); realized P&L and XIRR stay
  // gross of it. Absent on every sell recorded before 2026-09-20 — those read the estimate.
  withheldTaxEur?: number;
  // A bond's accrued interest settled with the trade, EUR (> 0): paid on a buy, received on a sell;
  // never in the PMC (lib/utils/accruedInterest.ts). Absent on trades saved before 2026-12-01.
  accruedInterestEur?: number;
  isBaseline?: boolean;     // migration-created opening position; always type 'buy'
  // BTP€i only: the indexation coefficient the Borsa Italiana quote was multiplied by to reach
  // pricePerUnit (quote/100 × nominal × coefficient). Metadata for the edit form's back-conversion;
  // the replay never reads it.
  indexationCoefficient?: number;
  note?: string;
  // Foreign-currency instruments only (2026-11-23).
  feesNative?: number;        // the fee as the broker charged it, in the instrument's currency; `fees` is its euro value
  settledTotalEur?: number;   // the statement's euro total: buy = debited, fee included; sell = credited net of the fee, before withheldTaxEur
  fxRate?: number;            // euro per ONE unit of the instrument's currency used for priceEur and fees
  fxSource?: TradeFxSource;   // where fxRate came from
  createdAt: Date;
  updatedAt: Date;
}

/** Create/update payload (client → API). System fields are stamped server-side. */
export interface AssetTransactionFormData {
  assetId: string;
  type: AssetTransactionType;
  date: Date;
  quantity: number;
  pricePerUnit: number;
  fees?: number;
  linkedCashAssetId?: string;
  withheldTaxEur?: number;
  // A bond in euro only: the accrued interest the statement shows. `null` on an edit removes it.
  accruedInterestEur?: number | null;
  indexationCoefficient?: number;
  note?: string;
  // A foreign instrument only: the fee in its currency and the statement's euro total.
  feesNative?: number;
  settledTotalEur?: number;
  // priceEur is NOT part of the form: the server resolves it, so the client
  // can never write an inconsistent FX value.
}

/**
 * An edit's payload: an absent key means «keep», and `null` REMOVES a foreign-currency field (JSON
 * cannot carry an explicit undefined).
 */
export type AssetTransactionUpdateData = Omit<Partial<AssetTransactionFormData>, 'feesNative' | 'settledTotalEur'> & {
  feesNative?: number | null;
  settledTotalEur?: number | null;
};

/** Per-user ledger metadata (doc id == userId). */
export interface AssetTransactionsMeta {
  userId: string;
  migratedAt: Date;
  baselineDate: Date;        // start-of-day (Italy) of migration day: the date of every baseline BUY.
                             // NOT a floor for trade dates since 2026-09-13 (an asset without a
                             // baseline accepts any past date)
  migratedAssetCount: number;
  // One-shot signal for backfillAverageCostEur (assetTransactionUseCase.ts): every ledger asset's
  // averageCostEur is derivable from trades that already carry a correct per-trade priceEur, so the
  // backfill only needs to run once, after migration, to project it onto pre-existing asset docs.
  // Absent until the backfill has run for this owner. Superseded 2026-11-12 by averageCostEurFeeFreeAt.
  averageCostEurBackfilledAt?: Date;
  // The one-shot re-projection of 2026-11-12: the PMC lost the fees and the fiscal cost was born, so
  // every ledger asset's `averageCostEur` and `fiscalAverageCostEur` are rewritten once. Absent until it ran.
  averageCostEurFeeFreeAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}
