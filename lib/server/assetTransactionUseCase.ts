import 'server-only';
import { FieldValue } from 'firebase-admin/firestore';
import type { Transaction, DocumentData, DocumentReference, DocumentSnapshot } from 'firebase-admin/firestore';
import { adminDb } from '@/lib/firebase/admin';
import {
  replayTransactions,
  buildDerivedAssetFields,
  computeCashDelta,
} from '@/lib/utils/assetTransactionUtils';
import {
  resolveTradePriceEur,
  resolveBaselinePriceEur,
  resolveEcbRateToEur,
  TradeFxUnavailableError,
} from '@/lib/server/tradeFxService';
import { TradeFxError, describeTotalOff, resolveTradeFx, type TradeFxSource } from '@/lib/utils/tradeFx';
import { getUserAssetsAdmin, mapAssetDoc } from '@/lib/server/assetAdminRepository';
import { reconcileAnnouncedDividendsForAsset } from '@/lib/server/dividendEntitlementService';
import type { AnnouncedDividendsOutcome } from '@/lib/utils/dividendEntitlement';
import { invalidateDashboardOverviewSummaryServer } from '@/lib/services/dashboardOverviewInvalidation.server';
import { removeUndefinedDeep } from '@/lib/utils/firestoreData';
import { toDate, getItalyDateIso, getItalyDayBoundsUtc } from '@/lib/utils/dateHelpers';
import { nextPremiumQuantity, premiumDetailsOf, premiumEntitledQuantity } from '@/lib/utils/bondPremium';
import { stripFloatNoise } from '@/lib/utils/floatNoise';
import { roundToCents } from '@/lib/utils/cents';
import { normalizeExpenseFee, resolveExpenseFeeCategory, type ExpenseFeeCategory } from '@/lib/utils/expenseFee';
import { buildTradeFeeExpenseDoc, describeTradeFeeNote, planTradeFee, tradeFeeOwner } from '@/lib/utils/tradeFeeExpense';
import {
  accruedInterestOf,
  accruedRowId,
  accruedRowNote,
  buildAccruedDividendDoc,
  buildAccruedExpenseDoc,
  signedAccrued,
} from '@/lib/utils/accruedInterest';
import { dividendIncomeCategoryFrom, type DividendIncomeCategory } from '@/lib/server/dividendUseCase';
import type { ExpenseCategory } from '@/types/expenses';
import {
  ASSET_TRANSACTIONS_COLLECTION,
  ASSET_TRANSACTIONS_META_COLLECTION,
  isLedgerAssetType,
  type AssetTransaction,
  type AssetTransactionFormData,
  type AssetTransactionType,
  type AssetTransactionUpdateData,
} from '@/types/assetTransactions';
import type { Asset, AssetType } from '@/types/assets';

/**
 * Server-side orchestration for the asset trade ledger (Registro operazioni asset).
 *
 * DESIGN: every trade mutation atomically
 * (1) writes the trade doc, (2) rewrites the derived fields on assets/{assetId} from a FULL replay
 * of the asset's trades, and (3) optionally moves a linked cash asset's balance. Step (2) depends
 * on a QUERY of all the asset's trades — only the Admin SDK can run a query inside a transaction —
 * which is why writes are Admin-API-only. This module is the use case (the dividendUseCase.ts
 * precedent): route handlers do auth+validate+delegate, the money-math lives in the pure engine
 * (assetTransactionUtils.ts), and this glue holds the atomic write.
 *
 * The engine's `replayTransactions` doubles as pre-write validation: it throws LedgerValidationError
 * on any invalid history (over-sell, negative input, mis-ordered baseline), which the route forwards
 * as a 422. Editing/deleting a mid-history trade re-runs the whole replay, so a later over-sell is
 * caught even though the edited row itself looks fine.
 *
 * CONCURRENCY (2026-11-12): every write decides inside its own transaction. What a plan was
 * prepared on outside it — the trade's version, the asset's type, the settlement account, the
 * migration's «done» signal — is re-read and re-checked inside, so a late or concurrent caller
 * changes nothing it did not see. Only the asset's CURRENCY stays read in prepare: `priceEur` is a
 * network call and cannot run inside the transaction.
 *
 * A TRADE'S FEE (2026-11-12) is a spending row written by the same transaction as its trade
 * (lib/utils/tradeFeeExpense.ts): the plan — create, move, delete or nothing — is decided in the
 * commit on the stored trade, the fee category and the named row, all read there.
 *
 * A BOND'S ACCRUED INTEREST (2026-12-01) is settled with the trade (computeCashDelta) and written as
 * two rows of its own in the same transaction, `accrued_{tradeId}` in Dividendi and in Cashflow
 * (lib/utils/accruedInterest.ts): the bond, its currency and the dividend category are read there.
 *
 * A BOND'S FINAL PREMIUM (2026-11-23) is owed on `bondDetails.finalPremiumQuantity` units: a trade
 * stores the missing count and lowers a stored one, never raises it (lib/utils/bondPremium.ts),
 * decided in the transaction on the asset it read and written by dotted path.
 *
 * THE ANNOUNCED DIVIDENDS (2026-11-23) follow every committed trade: after the transaction, outside
 * it, the asset's automatic records still to be paid are re-read against the ledger
 * (reconcileAnnouncedSafely). Not serialized with the commit — two trades on one asset within the
 * same second can leave the earlier verdict written last; the next trade and the cron correct it.
 */

const ASSETS_COLLECTION = 'assets';
const EXPENSES_COLLECTION = 'expenses';

/**
 * A semantic failure that needs Firestore context (meta missing, wrong asset type, a future
 * date, baseline protection). Carries the HTTP status and an Italian, user-displayable message the
 * route forwards verbatim — mirrors the engine's LedgerValidationError for the pure-math failures.
 */
export class TradeUseCaseError extends Error {
  status: number;
  userMessage: string;

  constructor(status: number, userMessage: string) {
    super(userMessage);
    this.name = 'TradeUseCaseError';
    this.status = status;
    this.userMessage = userMessage;
    Object.setPrototypeOf(this, TradeUseCaseError.prototype);
  }
}

export interface TradeMutationResult {
  transactionId: string;
  derived: { quantity: number; averageCost: number | undefined; averageCostEur: number | undefined };
  /** Realized P&L of THIS operation (present only for sells) — lets the UI toast without refetch. */
  realizedPnlEur?: number;
  /**
   * What became of the trade's fee in the cashflow: `'written'` (a row created or moved),
   * `'refused'` (a row was due but the fee category the settings name is gone — the toast says so,
   * owner 2026-11-12), `'none'` otherwise (no fee, a fee saved before fees became rows, a delete).
   */
  feeRow: TradeFeeRowOutcome;
  /**
   * The automatic dividends still to be paid that this trade moved (2026-11-23): rewritten on the
   * quantity held at their ex-date, or deleted at 0. Zeros when nothing moved or when the
   * reconciliation failed — it runs after the commit and never fails the trade.
   */
  announcedDividends: AnnouncedDividendsOutcome;
  /**
   * The stored trade's euro price per unit and euro fee (2026-11-23): what the server resolved, so a
   * caller files the real amount and never its own estimate (Accumulo). Zeros on a delete.
   */
  priceEur: number;
  feesEur: number;
  /** The units a bond's final premium is owed on after this trade, and how many it lost: present only when they fell (2026-11-23). */
  premium?: PremiumOutcome;
}

export interface PremiumOutcome {
  entitled: number;
  lost: number;
}

export type TradeFeeRowOutcome = 'written' | 'none' | 'refused';

export type MigrationResult =
  | { alreadyMigrated: true }
  | { alreadyMigrated?: false; migratedAssetCount: number; baselineDate: Date };

// ---------------------------------------------------------------------------
// Firestore <-> domain converters
// ---------------------------------------------------------------------------

/** Read a stored trade doc into the domain shape, normalizing Timestamp → Date at the boundary. */
function docToAssetTransaction(id: string, data: DocumentData): AssetTransaction {
  return {
    id,
    userId: data.userId,
    assetId: data.assetId,
    type: data.type,
    date: toDate(data.date),
    quantity: data.quantity,
    pricePerUnit: data.pricePerUnit,
    priceEur: data.priceEur,
    fees: data.fees,
    linkedCashAssetId: data.linkedCashAssetId,
    feeExpenseId: data.feeExpenseId,
    withheldTaxEur: data.withheldTaxEur,
    accruedInterestEur: data.accruedInterestEur,
    isBaseline: data.isBaseline,
    indexationCoefficient: data.indexationCoefficient,
    note: data.note,
    feesNative: data.feesNative,
    settledTotalEur: data.settledTotalEur,
    fxRate: data.fxRate,
    fxSource: data.fxSource,
    createdAt: toDate(data.createdAt),
    updatedAt: toDate(data.updatedAt),
  };
}

/** Doc payload for a NEW trade (set). Optional undefined fields are stripped (no delete needed). */
function buildTradeSetDocData(t: AssetTransaction): Record<string, unknown> {
  return removeUndefinedDeep({
    userId: t.userId,
    assetId: t.assetId,
    type: t.type,
    date: t.date,
    quantity: t.quantity,
    pricePerUnit: t.pricePerUnit,
    priceEur: t.priceEur,
    fees: t.fees,
    linkedCashAssetId: t.linkedCashAssetId,
    feeExpenseId: t.feeExpenseId,
    withheldTaxEur: t.withheldTaxEur,
    accruedInterestEur: t.accruedInterestEur,
    isBaseline: t.isBaseline,
    indexationCoefficient: t.indexationCoefficient,
    note: t.note,
    feesNative: t.feesNative,
    settledTotalEur: t.settledTotalEur,
    fxRate: t.fxRate,
    fxSource: t.fxSource,
    createdAt: t.createdAt,
    updatedAt: t.updatedAt,
  });
}

/**
 * Doc payload for an EDIT (update). Optional fields that were cleared must be REMOVED, not left
 * stale: updateDoc leaves absent fields intact, so an undefined value would keep the old one (the
 * Firestore optional-field-deletion trap). userId/assetId/isBaseline/createdAt are immutable.
 */
function buildTradeUpdateDocData(t: AssetTransaction): Record<string, unknown> {
  return {
    type: t.type,
    date: t.date,
    quantity: t.quantity,
    pricePerUnit: t.pricePerUnit,
    priceEur: t.priceEur,
    fees: t.fees ?? FieldValue.delete(),
    linkedCashAssetId: t.linkedCashAssetId ?? FieldValue.delete(),
    feeExpenseId: t.feeExpenseId ?? FieldValue.delete(),
    withheldTaxEur: t.withheldTaxEur ?? FieldValue.delete(),
    accruedInterestEur: t.accruedInterestEur ?? FieldValue.delete(),
    indexationCoefficient: t.indexationCoefficient ?? FieldValue.delete(),
    note: t.note ?? FieldValue.delete(),
    feesNative: t.feesNative ?? FieldValue.delete(),
    settledTotalEur: t.settledTotalEur ?? FieldValue.delete(),
    fxRate: t.fxRate ?? FieldValue.delete(),
    fxSource: t.fxSource ?? FieldValue.delete(),
    updatedAt: t.updatedAt,
  };
}

// ---------------------------------------------------------------------------
// Semantic validation (needs Firestore data — kept out of zod)
// ---------------------------------------------------------------------------

/** Whether the account's trade ledger was initialised (its meta document exists): Registra's STRUMENTI block reads it too. */
export async function isLedgerInitialized(ownerId: string): Promise<boolean> {
  const snap = await adminDb.collection(ASSET_TRANSACTIONS_META_COLLECTION).doc(ownerId).get();
  return snap.exists;
}

async function assertLedgerInitialized(ownerId: string): Promise<void> {
  if (!(await isLedgerInitialized(ownerId))) {
    // The UI triggers migration before showing any trade affordance, so this is a safety net.
    throw new TradeUseCaseError(409, 'Registro operazioni non ancora inizializzato.');
  }
}

async function getLedgerAssetCurrencyOrThrow(ownerId: string, assetId: string): Promise<string> {
  const snap = await adminDb.collection(ASSETS_COLLECTION).doc(assetId).get();
  const data = snap.exists ? snap.data() : undefined;
  if (!data || data.userId !== ownerId) {
    throw new TradeUseCaseError(404, 'Asset non trovato.');
  }
  if (!isLedgerAssetType(data.type as AssetType)) {
    throw new TradeUseCaseError(422, 'Questo tipo di asset non usa il registro operazioni.');
  }
  return (data.currency as string) ?? 'EUR';
}

async function getOwnedTradeOrThrow(ownerId: string, transactionId: string): Promise<AssetTransaction> {
  const snap = await adminDb.collection(ASSET_TRANSACTIONS_COLLECTION).doc(transactionId).get();
  if (!snap.exists || snap.data()?.userId !== ownerId) {
    throw new TradeUseCaseError(404, 'Operazione non trovata.');
  }
  return docToAssetTransaction(snap.id, snap.data() as DocumentData);
}

async function assertCashSettlementAsset(ownerId: string, cashAssetId: string): Promise<void> {
  const snap = await adminDb.collection(ASSETS_COLLECTION).doc(cashAssetId).get();
  const data = snap.exists ? snap.data() : undefined;
  if (!data || data.userId !== ownerId || data.assetClass !== 'cash' || data.type !== 'cash') {
    throw new TradeUseCaseError(422, 'Il conto di regolamento selezionato non è valido.');
  }
  // The app values a cash account one to one in euro, so a trade settled on a foreign one would add a
  // euro delta to a dollar balance (owner, 2026-11-23: cash accounts are in euro only).
  if (((data.currency as string | undefined) ?? 'EUR').toUpperCase() !== 'EUR') {
    throw new TradeUseCaseError(422, 'Il conto di regolamento deve essere in euro.');
  }
}

/**
 * date <= end of today (Italy day bounds — never setHours on Vercel). The future is the ONLY
 * global bound: a trade may carry any past date, so a user records today the shares bought two
 * years ago with their real date (2026-09-13). The one floor left is per asset — a migrated
 * asset's baseline, enforced by the replay's `BASELINE_NOT_FIRST` — and the Rendimenti flows read
 * an instrument's first appearance as its entry (`portfolioFlows.ts` § THE ENTRY MONTH).
 */
function assertDateNotInFuture(date: Date): void {
  const { end } = getItalyDayBoundsUtc();
  if (date.getTime() > end.getTime()) {
    throw new TradeUseCaseError(422, 'La data non può essere nel futuro.');
  }
}

/** Baseline is the frozen opening position: only quantity/pricePerUnit/note may change. */
function assertBaselineEditableFields(updates: AssetTransactionUpdateData): void {
  if (
    updates.type !== undefined ||
    updates.date !== undefined ||
    updates.fees !== undefined ||
    updates.linkedCashAssetId !== undefined ||
    updates.withheldTaxEur !== undefined ||
    // A baseline is the opening position, not a purchase with a statement: no rateo.
    updates.accruedInterestEur !== undefined
  ) {
    throw new TradeUseCaseError(
      400,
      'Della posizione iniziale puoi modificare solo quantità, prezzo e nota.'
    );
  }
}

// ---------------------------------------------------------------------------
// Prepared mutation (everything network-bound is resolved BEFORE the transaction)
// ---------------------------------------------------------------------------

interface PreparedMutation {
  ownerId: string;
  assetId: string;
  op: 'set' | 'update' | 'delete';
  tradeRef: DocumentReference;
  /**
   * The new/edited trade (in-memory, with id) used in the replay sequence. Absent for delete. Its
   * `feeExpenseId` is settled in the commit, where the fee plan is decided.
   */
  newTransaction?: AssetTransaction;
  /**
   * The id a NEW fee row takes. Drawn here because a transaction retries its closure, and a
   * retried closure must not mint a second id; never written on a delete (its plan is `delete` or `none`).
   */
  newFeeRefId: string;
  /** Id of the trade replaced (edit) or removed (delete). Absent for create. */
  targetTransactionId?: string;
  /** `updatedAt` of the trade the plan was prepared on, in ms; absent for create. */
  preparedOnUpdatedAt?: number;
  /** Reversal of old + application of new, aggregated per cash-asset docId (self-edit nets). */
  cashDeltaByDocId: Map<string, number>;
  /** Trade type whose result drives the response (new type for create/edit, old type for delete). */
  affectedType: AssetTransactionType;
  invalidationReason: string;
}

/** Add sign·computeCashDelta(t) to the per-docId map (sign −1 reverses an old version, +1 applies). */
function addCashDelta(map: Map<string, number>, t: AssetTransaction, sign: 1 | -1): void {
  if (!t.linkedCashAssetId) return;
  const delta = sign * computeCashDelta(t); // 0 for adjustments — nothing to settle
  if (delta === 0) return;
  map.set(t.linkedCashAssetId, (map.get(t.linkedCashAssetId) ?? 0) + delta);
}

// ---------------------------------------------------------------------------
// A trade in a foreign currency (2026-11-23; the pure rules in lib/utils/tradeFx.ts)
// ---------------------------------------------------------------------------

function isEurCurrency(currency: string): boolean {
  return currency.toUpperCase() === 'EUR';
}

/** The values a foreign trade is resolved on: a create's, or an edit's MERGED ones. */
interface ForeignTradeInput {
  type: AssetTransactionType;
  date: Date;
  quantity: number;
  pricePerUnit: number;
  feesNative?: number;
  /** A euro fee saved before 2026-11-23 (or sent by an older client): kept, and inside a euro total. */
  legacyFeesEur?: number;
  settledTotalEur?: number;
}

/** The euro side the trade stores: price, euro fee, the two inputs as typed, the rate and its source. */
interface ForeignTradeFields {
  priceEur: number;
  fees?: number;
  feesNative?: number;
  settledTotalEur?: number;
  fxRate: number;
  fxSource: TradeFxSource;
}

function fxSourceOf(isLatest: boolean): TradeFxSource {
  return isLatest ? 'ecb-latest' : 'ecb';
}

/** A refusal of the pure resolution, in the words the trade form shows. */
function mapTradeFxError(error: unknown, currency: string): never {
  if (!(error instanceof TradeFxError)) throw error;
  if (error.code === 'no-rate') throw new TradeFxUnavailableError(currency);
  if (error.code === 'total-off') throw new TradeUseCaseError(422, describeTotalOff(currency, error.ecbRate!));
  throw new TradeUseCaseError(422, 'Il totale in euro non si può convertire: controlla quantità, prezzo e commissione.');
}

/**
 * The euro side of a foreign trade. The day's ECB rate is read for every trade, a euro total
 * included: it is the 25% guard's reference, and without the total it IS the conversion. Network:
 * called in prepare, never inside the transaction.
 */
async function resolveForeignTrade(currency: string, trade: ForeignTradeInput): Promise<ForeignTradeFields> {
  const ecb = await resolveEcbRateToEur(currency, trade.date);
  if (trade.type === 'adjustment') {
    // An absolute reset moves no money: no fee, no total — the new PMC at the day's rate.
    if (!ecb) throw new TradeFxUnavailableError(currency);
    return { priceEur: trade.pricePerUnit * ecb.rate, fxRate: ecb.rate, fxSource: fxSourceOf(ecb.isLatest) };
  }
  let resolution: ReturnType<typeof resolveTradeFx>;
  try {
    resolution = resolveTradeFx({
      type: trade.type,
      quantity: trade.quantity,
      pricePerUnit: trade.pricePerUnit,
      feesNative: trade.feesNative ?? 0,
      legacyFeesEur: trade.legacyFeesEur,
      settledTotalEur: trade.settledTotalEur,
      ecb,
    });
  } catch (error) {
    mapTradeFxError(error, currency);
  }
  return {
    priceEur: resolution.priceEur,
    fees: resolution.feesEur > 0 ? resolution.feesEur : undefined,
    feesNative: trade.feesNative !== undefined && trade.feesNative > 0 ? trade.feesNative : undefined,
    settledTotalEur: trade.settledTotalEur,
    fxRate: resolution.fxRate,
    fxSource: resolution.fxSource,
  };
}

async function prepareCreate(
  ownerId: string,
  data: AssetTransactionFormData
): Promise<PreparedMutation> {
  await assertLedgerInitialized(ownerId);
  const currency = await getLedgerAssetCurrencyOrThrow(ownerId, data.assetId);
  const isEur = isEurCurrency(currency);
  if (isEur && (data.feesNative !== undefined || data.settledTotalEur !== undefined)) {
    throw new TradeUseCaseError(422, 'Commissione in valuta e totale in euro valgono solo per uno strumento in valuta.');
  }
  assertDateNotInFuture(data.date);
  if (data.linkedCashAssetId) await assertCashSettlementAsset(ownerId, data.linkedCashAssetId);

  // The euro side resolved here (network) — never inside the Firestore transaction. A euro fee sent
  // for a foreign instrument (an older client) is kept as it is.
  const fx: Omit<ForeignTradeFields, 'fxRate' | 'fxSource'> & Partial<ForeignTradeFields> = isEur
    ? { priceEur: await resolveTradePriceEur(currency, data.pricePerUnit, data.date), fees: data.fees }
    : await resolveForeignTrade(currency, {
        type: data.type,
        date: data.date,
        quantity: data.quantity,
        pricePerUnit: data.pricePerUnit,
        feesNative: data.feesNative,
        legacyFeesEur: data.fees,
        settledTotalEur: data.settledTotalEur,
      });

  const tradeRef = adminDb.collection(ASSET_TRANSACTIONS_COLLECTION).doc();
  const now = new Date();
  const newTransaction: AssetTransaction = {
    id: tradeRef.id,
    userId: ownerId,
    assetId: data.assetId,
    type: data.type,
    date: data.date,
    quantity: data.quantity,
    pricePerUnit: data.pricePerUnit,
    priceEur: fx.priceEur,
    fees: fx.fees,
    linkedCashAssetId: data.linkedCashAssetId,
    withheldTaxEur: data.type === 'sell' ? data.withheldTaxEur : undefined,
    // Kept above zero on a buy or a sell; the commit decides whether the asset may carry it.
    accruedInterestEur:
      data.type !== 'adjustment' && (data.accruedInterestEur ?? 0) > 0 ? data.accruedInterestEur! : undefined,
    indexationCoefficient: data.indexationCoefficient,
    note: data.note,
    feesNative: fx.feesNative,
    settledTotalEur: fx.settledTotalEur,
    fxRate: fx.fxRate,
    fxSource: fx.fxSource,
    createdAt: now,
    updatedAt: now,
  };

  const cashDeltaByDocId = new Map<string, number>();
  addCashDelta(cashDeltaByDocId, newTransaction, 1);

  return {
    ownerId,
    assetId: data.assetId,
    op: 'set',
    tradeRef,
    newTransaction,
    newFeeRefId: adminDb.collection(EXPENSES_COLLECTION).doc().id,
    cashDeltaByDocId,
    affectedType: newTransaction.type,
    invalidationReason: 'asset_transaction_created',
  };
}

/** An edit's merged values, before its euro side is settled. */
interface MergedTrade {
  type: AssetTransactionType;
  date: Date;
  quantity: number;
  pricePerUnit: number;
  fees?: number;
  feesNative?: number;
  settledTotalEur?: number;
}

type EuroSide = Pick<AssetTransaction, 'priceEur' | 'fees' | 'feesNative' | 'settledTotalEur' | 'fxRate' | 'fxSource'>;

const NO_FOREIGN_FIELDS = { feesNative: undefined, settledTotalEur: undefined, fxRate: undefined, fxSource: undefined };

/**
 * The euro side of an edited trade. EUR: as before, the price re-resolved when the update carries a
 * price or a date. A migration's opening position: its price converted at its own date when it
 * changes, and none of the four foreign fields (its euro price is the migration's). A foreign trade:
 * the rate is resolved again only when a merged value DIFFERS from the stored trade's — the form sends
 * every field at every save, so «is in the update» would read a rate at each one — and otherwise
 * the stored price, fee, rate and source are kept.
 */
async function resolveEditedEuroSide(
  currency: string,
  oldTrade: AssetTransaction,
  merged: MergedTrade,
  updates: AssetTransactionUpdateData
): Promise<EuroSide> {
  if (isEurCurrency(currency)) {
    const priceEur =
      updates.pricePerUnit !== undefined || updates.date !== undefined
        ? await resolveTradePriceEur(currency, merged.pricePerUnit, merged.date)
        : oldTrade.priceEur;
    return { priceEur, fees: merged.fees, ...NO_FOREIGN_FIELDS };
  }

  if (oldTrade.isBaseline) {
    if (merged.pricePerUnit === oldTrade.pricePerUnit) return { priceEur: oldTrade.priceEur, fees: merged.fees, ...NO_FOREIGN_FIELDS };
    const ecb = await resolveEcbRateToEur(currency, oldTrade.date);
    if (!ecb) throw new TradeFxUnavailableError(currency);
    return { priceEur: merged.pricePerUnit * ecb.rate, fees: merged.fees, ...NO_FOREIGN_FIELDS };
  }

  const changed =
    merged.type !== oldTrade.type ||
    merged.date.getTime() !== oldTrade.date.getTime() ||
    merged.quantity !== oldTrade.quantity ||
    merged.pricePerUnit !== oldTrade.pricePerUnit ||
    merged.feesNative !== oldTrade.feesNative ||
    merged.fees !== oldTrade.fees ||
    merged.settledTotalEur !== oldTrade.settledTotalEur;
  if (!changed) {
    return {
      priceEur: oldTrade.priceEur, fees: oldTrade.fees, feesNative: oldTrade.feesNative,
      settledTotalEur: oldTrade.settledTotalEur, fxRate: oldTrade.fxRate, fxSource: oldTrade.fxSource,
    };
  }

  // A native fee replaces a euro one. The stored `fees` is a LEGACY euro fee only on a trade that
  // has no native fee: beside one it is that fee's conversion, and is resolved again from it.
  const legacyFeesEur =
    merged.feesNative !== undefined || (updates.fees === undefined && oldTrade.feesNative !== undefined)
      ? undefined
      : merged.fees;
  const resolved = await resolveForeignTrade(currency, {
    type: merged.type,
    date: merged.date,
    quantity: merged.quantity,
    pricePerUnit: merged.pricePerUnit,
    feesNative: merged.feesNative,
    legacyFeesEur,
    settledTotalEur: merged.settledTotalEur,
  });
  return {
    priceEur: resolved.priceEur, fees: resolved.fees, feesNative: resolved.feesNative,
    settledTotalEur: resolved.settledTotalEur, fxRate: resolved.fxRate, fxSource: resolved.fxSource,
  };
}

/**
 * `expectedUpdatedAt` is the version the client's form was drawn from (absent from an older client:
 * the server's own read is then the version). Either way the commit refuses a trade changed since.
 */
async function prepareEdit(
  ownerId: string,
  transactionId: string,
  updates: AssetTransactionUpdateData,
  expectedUpdatedAt?: Date
): Promise<PreparedMutation> {
  const oldTrade = await getOwnedTradeOrThrow(ownerId, transactionId);
  await assertLedgerInitialized(ownerId);
  const currency = await getLedgerAssetCurrencyOrThrow(ownerId, oldTrade.assetId);
  const isEur = isEurCurrency(currency);
  if (isEur && (typeof updates.feesNative === 'number' || typeof updates.settledTotalEur === 'number')) {
    throw new TradeUseCaseError(422, 'Commissione in valuta e totale in euro valgono solo per uno strumento in valuta.');
  }

  if (oldTrade.isBaseline) assertBaselineEditableFields(updates);

  // Merge: an absent key means "keep the old value" (JSON cannot carry an explicit undefined).
  const mergedType = updates.type ?? oldTrade.type;
  const mergedDate = updates.date ?? oldTrade.date;
  const mergedQuantity = updates.quantity ?? oldTrade.quantity;
  const mergedPricePerUnit = updates.pricePerUnit ?? oldTrade.pricePerUnit;
  const isAdjustment = mergedType === 'adjustment';
  // An absolute reset carries neither fees nor a cash settlement — normalize on a type change.
  const mergedFees = isAdjustment ? undefined : updates.fees !== undefined ? updates.fees : oldTrade.fees;
  const mergedLinkedCash = isAdjustment
    ? undefined
    : updates.linkedCashAssetId !== undefined
      ? updates.linkedCashAssetId
      : oldTrade.linkedCashAssetId;
  // The withheld tax belongs to a sale: a trade that stops being one drops it. A typed 0 is a
  // value (a gain offset by past losses), not an absence — it must not fall back to the old one.
  const mergedWithheldTax =
    mergedType !== 'sell'
      ? undefined
      : updates.withheldTaxEur !== undefined
        ? updates.withheldTaxEur
        : oldTrade.withheldTaxEur;
  // null = the form cleared it; undefined = this update does not speak of it.
  const mergedAccrued =
    mergedType === 'adjustment' || updates.accruedInterestEur === null
      ? undefined
      : updates.accruedInterestEur ?? oldTrade.accruedInterestEur;
  const mergedNote = updates.note !== undefined ? updates.note : oldTrade.note;
  // The coefficient travels with the price it scaled: a price update carries its own (or none).
  const mergedIndexationCoefficient =
    updates.pricePerUnit !== undefined ? updates.indexationCoefficient : oldTrade.indexationCoefficient;

  // A foreign trade's two inputs: `null` removes one, an absent key keeps it; an adjustment has neither.
  const mergedFeesNative = isAdjustment
    ? undefined
    : updates.feesNative !== undefined ? updates.feesNative ?? undefined : oldTrade.feesNative;
  const mergedSettledTotal = isAdjustment
    ? undefined
    : updates.settledTotalEur !== undefined ? updates.settledTotalEur ?? undefined : oldTrade.settledTotalEur;

  assertDateNotInFuture(mergedDate);
  // The account's currency is checked only when the trade CHOOSES it: a trade already settled on a
  // foreign account stays editable in everything else (owner, 2026-11-23). The commit re-checks that
  // every touched account is still a cash account.
  if (updates.linkedCashAssetId !== undefined && mergedLinkedCash && mergedLinkedCash !== oldTrade.linkedCashAssetId) {
    await assertCashSettlementAsset(ownerId, mergedLinkedCash);
  }

  const euroSide = await resolveEditedEuroSide(currency, oldTrade, {
    type: mergedType,
    date: mergedDate,
    quantity: mergedQuantity,
    pricePerUnit: mergedPricePerUnit,
    fees: mergedFees,
    feesNative: mergedFeesNative,
    settledTotalEur: mergedSettledTotal,
  }, updates);

  const newTransaction: AssetTransaction = {
    ...oldTrade,
    type: mergedType,
    date: mergedDate,
    quantity: mergedQuantity,
    pricePerUnit: mergedPricePerUnit,
    ...euroSide,
    linkedCashAssetId: mergedLinkedCash,
    withheldTaxEur: mergedWithheldTax,
    accruedInterestEur: mergedAccrued,
    indexationCoefficient: mergedIndexationCoefficient,
    note: mergedNote,
    updatedAt: new Date(),
  };

  const cashDeltaByDocId = new Map<string, number>();
  addCashDelta(cashDeltaByDocId, oldTrade, -1); // reverse the previous settlement
  addCashDelta(cashDeltaByDocId, newTransaction, 1); // apply the new one (nets if unchanged)

  return {
    ownerId,
    assetId: oldTrade.assetId,
    op: 'update',
    tradeRef: adminDb.collection(ASSET_TRANSACTIONS_COLLECTION).doc(transactionId),
    newTransaction,
    newFeeRefId: adminDb.collection(EXPENSES_COLLECTION).doc().id,
    targetTransactionId: transactionId,
    preparedOnUpdatedAt: (expectedUpdatedAt ?? oldTrade.updatedAt).getTime(),
    cashDeltaByDocId,
    affectedType: newTransaction.type,
    invalidationReason: 'asset_transaction_updated',
  };
}

/** `expectedUpdatedAt`: the version the row's delete button was drawn from (see prepareEdit). */
async function prepareDelete(
  ownerId: string,
  transactionId: string,
  expectedUpdatedAt?: Date
): Promise<PreparedMutation> {
  const oldTrade = await getOwnedTradeOrThrow(ownerId, transactionId);
  if (oldTrade.isBaseline) {
    throw new TradeUseCaseError(400, 'La posizione iniziale non può essere eliminata.');
  }

  const cashDeltaByDocId = new Map<string, number>();
  addCashDelta(cashDeltaByDocId, oldTrade, -1); // reverse its settlement

  return {
    ownerId,
    assetId: oldTrade.assetId,
    op: 'delete',
    tradeRef: adminDb.collection(ASSET_TRANSACTIONS_COLLECTION).doc(transactionId),
    newFeeRefId: adminDb.collection(EXPENSES_COLLECTION).doc().id,
    targetTransactionId: transactionId,
    preparedOnUpdatedAt: (expectedUpdatedAt ?? oldTrade.updatedAt).getTime(),
    cashDeltaByDocId,
    affectedType: oldTrade.type,
    invalidationReason: 'asset_transaction_deleted',
  };
}

// ---------------------------------------------------------------------------
// Atomic commit (ALL reads before ANY writes — AGENTS.md runTransaction)
// ---------------------------------------------------------------------------

/**
 * The trade a plan was prepared on must still be the stored one when the transaction commits.
 * `existing` is the in-transaction read of the asset's trades, so the comparison is on locked
 * data. A missing row is a 404 (deleted meanwhile); a different `updatedAt` is a 409.
 */
function assertTradeUnchanged(existing: AssetTransaction[], plan: PreparedMutation): void {
  if (plan.op === 'set') return;
  const stored = existing.find((t) => t.id === plan.targetTransactionId);
  if (!stored) throw new TradeUseCaseError(404, 'Operazione non trovata.');
  if (stored.updatedAt.getTime() !== plan.preparedOnUpdatedAt) {
    throw new TradeUseCaseError(409, "L'operazione è cambiata nel frattempo: riapri e riprova.");
  }
}

/** The settlement accounts read in the transaction must still be cash accounts (a missing one is skipped at write). */
function assertSettlementAccountsStillCash(
  cashReads: { ref: DocumentReference; snap: DocumentSnapshot }[],
  cashDeltaByDocId: Map<string, number>
): void {
  for (const { ref, snap } of cashReads) {
    if ((cashDeltaByDocId.get(ref.id) ?? 0) === 0 || !snap.exists) continue;
    const data = snap.data();
    if (data?.assetClass !== 'cash' || data?.type !== 'cash') {
      throw new TradeUseCaseError(422, 'Il conto di regolamento selezionato non è valido.');
    }
  }
}

/**
 * The fee category a NEW row lands in, from the two documents the transaction read: null unless
 * the settings name a category whose document exists and is the owner's.
 */
function feeCategoryFrom(
  ownerId: string,
  settingsSnap: DocumentSnapshot | undefined,
  categorySnap: DocumentSnapshot | undefined
): ExpenseFeeCategory | null {
  const data = categorySnap?.exists ? categorySnap.data() : undefined;
  if (!categorySnap || !data || data.userId !== ownerId) return null;
  const category = { ...(data as Omit<ExpenseCategory, 'id'>), id: categorySnap.id, subCategories: data.subCategories ?? [] };
  return resolveExpenseFeeCategory([category as ExpenseCategory], settingsSnap?.data());
}

/** A rateo is a bond's, in euro (2026-12-01): checked on the asset the transaction read. */
function assertAccruedAllowed(assetData: DocumentData | undefined): void {
  const currency = ((assetData?.currency as string | undefined) ?? 'EUR').toUpperCase();
  if (assetData?.type !== 'bond' || currency !== 'EUR') {
    throw new TradeUseCaseError(422, 'Il rateo riguarda solo le obbligazioni in euro.');
  }
}

/**
 * The dividend category the rateo's Cashflow row lands in, from the documents the transaction
 * read: null when the settings name none, or the category is gone or is not the owner's.
 */
function accruedCategoryFrom(
  ownerId: string,
  settingsSnap: DocumentSnapshot | undefined,
  categoryId: string | undefined,
  categorySnap: DocumentSnapshot | undefined
): DividendIncomeCategory | null {
  const data = categorySnap?.exists ? categorySnap.data() : undefined;
  if (!categoryId || !data || data.userId !== ownerId) return null;
  return dividendIncomeCategoryFrom(settingsSnap?.data(), categoryId, data as Pick<ExpenseCategory, 'name' | 'subCategories'>);
}

interface CommitOutcome {
  derived: { quantity: number; averageCost: number | undefined; averageCostEur: number | undefined };
  realizedDelta?: number;
  feeRow: TradeFeeRowOutcome;
  premium?: PremiumOutcome;
}

/**
 * What a mutation does to the units a bond's final premium is owed on (2026-11-23): the count to
 * store (undefined = leave the field alone) and, when the entitled units fell, what the answer says.
 * `asset` is the document the transaction read: anything but a premium bond gets neither.
 */
function planPremium(
  asset: Asset,
  quantityAfter: number,
  isNewTrade: boolean,
  tradeDate: Date
): { storedCount?: number; premium?: PremiumOutcome } {
  const details = premiumDetailsOf(asset);
  if (!details) return {};
  const quantityBefore = asset.quantity ?? 0;
  const storedCount = nextPremiumQuantity({
    details, quantityBefore, quantityAfter, isNewTrade, tradeDayIso: getItalyDateIso(tradeDate),
  });
  if (storedCount === undefined) return {};
  const lost = stripFloatNoise(premiumEntitledQuantity(quantityBefore, details) - storedCount);
  return { storedCount, ...(lost > 1e-9 ? { premium: { entitled: storedCount, lost } } : {}) };
}

async function commitTradeMutation(plan: PreparedMutation): Promise<CommitOutcome> {
  let outcome: CommitOutcome | undefined;

  await adminDb.runTransaction(async (tx: Transaction) => {
    // ── READS ────────────────────────────────────────────────────────────────
    // r1: every existing trade of the asset (equality-only query — no composite index).
    const tradesQuery = adminDb
      .collection(ASSET_TRANSACTIONS_COLLECTION)
      .where('userId', '==', plan.ownerId)
      .where('assetId', '==', plan.assetId);
    const existingSnap = await tx.get(tradesQuery);

    // r2: the asset doc (locks it for the transaction; confirms it still exists).
    const assetRef = adminDb.collection(ASSETS_COLLECTION).doc(plan.assetId);
    const assetSnap = await tx.get(assetRef);

    // r3: every cash asset touched by the aggregated deltas.
    const cashReads: { ref: DocumentReference; snap: DocumentSnapshot }[] = [];
    for (const docId of plan.cashDeltaByDocId.keys()) {
      const ref = adminDb.collection(ASSETS_COLLECTION).doc(docId);
      cashReads.push({ ref, snap: await tx.get(ref) });
    }

    const existing = existingSnap.docs.map((d) => docToAssetTransaction(d.id, d.data())); // a pure map
    const expenses = adminDb.collection(EXPENSES_COLLECTION);
    // r4-r5: where a NEW fee row would land — read only when the new version carries a fee. The
    // settings are ONE document and also name the dividend category the rateo's row lands in.
    const wantsFee = normalizeExpenseFee(plan.newTransaction?.fees) !== null;
    const wantsAccrued = accruedInterestOf(plan.newTransaction) > 0;
    const settingsRef = adminDb.collection('assetAllocationTargets').doc(plan.ownerId);
    const settingsSnap = wantsFee || wantsAccrued ? await tx.get(settingsRef) : undefined;
    const feeCategoryId = wantsFee ? (settingsSnap?.data()?.transferFeeCategoryId as string | undefined) : undefined;
    const categoryRef = feeCategoryId ? adminDb.collection('expenseCategories').doc(feeCategoryId) : undefined;
    const categorySnap = categoryRef ? await tx.get(categoryRef) : undefined;
    // r5b: the dividend category, only for a trade that carries a rateo.
    const dividendCategoryId = wantsAccrued
      ? (settingsSnap?.data()?.dividendIncomeCategoryId as string | undefined)
      : undefined;
    const dividendCategorySnap = dividendCategoryId
      ? await tx.get(adminDb.collection('expenseCategories').doc(dividendCategoryId))
      : undefined;
    // r6: the fee row the STORED trade names (an edit or a delete).
    const stored = plan.targetTransactionId ? existing.find((t) => t.id === plan.targetTransactionId) : undefined;
    const storedFeeRef = stored?.feeExpenseId ? expenses.doc(stored.feeExpenseId) : undefined;
    const storedFeeSnap = storedFeeRef ? await tx.get(storedFeeRef) : undefined;
    // r7: the rateo's Cashflow row of the STORED trade, only when it carried one.
    const hadAccrued = accruedInterestOf(stored) > 0;
    const accruedId = accruedRowId(plan.tradeRef.id);
    const accruedExpenseRef = expenses.doc(accruedId);
    const storedAccruedSnap = hadAccrued ? await tx.get(accruedExpenseRef) : undefined;

    // ── COMPUTE (pure) ─────────────────────────────────────────────────────────
    // The checks of what prepare read outside, above the replay: a 404/409/422 must win over a
    // replay error on a stale sequence. assertTradeUnchanged stays FIRST, so every later decision
    // stands on a checked trade.
    assertTradeUnchanged(existing, plan);
    if (!assetSnap.exists) throw new TradeUseCaseError(404, 'Asset non trovato.');
    if (!isLedgerAssetType(assetSnap.data()?.type as AssetType)) {
      throw new TradeUseCaseError(422, 'Questo tipo di asset non usa il registro operazioni.');
    }
    if (wantsAccrued) assertAccruedAllowed(assetSnap.data());
    assertSettlementAccountsStillCash(cashReads, plan.cashDeltaByDocId);
    const accruedCategory = accruedCategoryFrom(plan.ownerId, settingsSnap, dividendCategoryId, dividendCategorySnap);

    // The fee plan stands on `stored`, checked just above — never on prepare's copy.
    const feeCategory = feeCategoryFrom(plan.ownerId, settingsSnap, categorySnap);
    const feeFacts = {
      fees: plan.newTransaction?.fees, stored,
      storedRowExists: !!storedFeeSnap?.exists, canCreate: feeCategory !== null,
    };
    const feePlan = planTradeFee(feeFacts);
    const feeRef = storedFeeRef ?? expenses.doc(plan.newFeeRefId);
    const keepsRow = feePlan.kind === 'create' || feePlan.kind === 'update';
    // A named row that is gone keeps its id while no category can re-create it: the next save with one writes it there.
    const keepsLink = feePlan.kind === 'none' && !!stored?.feeExpenseId
      && normalizeExpenseFee(plan.newTransaction?.fees) !== null;
    const tradeToWrite = plan.newTransaction
      && { ...plan.newTransaction, feeExpenseId: keepsRow || keepsLink ? feeRef.id : undefined };
    // «Refused»: a row was due and the category the settings name is gone (decided in this transaction).
    const feeRow: TradeFeeRowOutcome = keepsRow
      ? 'written'
      : feeCategoryId && planTradeFee({ ...feeFacts, canCreate: true }).kind === 'create' ? 'refused' : 'none';

    const newSequence = buildNewSequence(existing, { ...plan, newTransaction: tradeToWrite });

    // replayTransactions throws LedgerValidationError (→ 422) on any invalid history.
    const newState = replayTransactions(newSequence);
    const derived = buildDerivedAssetFields(newState);

    // Realized P&L of THIS operation = cumulative(new) − cumulative(old). Best-effort: if the
    // pre-existing history is somehow invalid, skip the figure rather than fail the mutation.
    let realizedDelta: number | undefined;
    try {
      const oldState = replayTransactions(existing);
      realizedDelta = newState.realizedPnlEur - oldState.realizedPnlEur;
    } catch {
      realizedDelta = undefined;
    }

    // The new date of a create or an edit, the stored one of a delete.
    const { storedCount, premium } = planPremium(
      assetSnap.data() as Asset, derived.quantity, plan.op === 'set', (tradeToWrite ?? stored!).date
    );

    // ── WRITES ───────────────────────────────────────────────────────────────
    // w1: the trade doc.
    if (plan.op === 'set') {
      tx.set(plan.tradeRef, buildTradeSetDocData(tradeToWrite!));
    } else if (plan.op === 'update') {
      tx.update(plan.tradeRef, buildTradeUpdateDocData(tradeToWrite!));
    } else {
      tx.delete(plan.tradeRef);
    }

    // w2: derived asset fields. NEVER deleteField() holdingStartDate — undefined means "leave
    // untouched"; removeUndefinedDeep drops the undefined key so the
    // stored value survives. Written directly, NOT via updateAsset (whose undefined→deleteField()
    // for averageCost is exactly the trap we avoid). Same "leave untouched at qty 0" posture for
    // averageCostEur and fiscalAverageCostEur as for averageCost — see buildDerivedAssetFields.
    // The premium's count goes by dotted path: the other bond fields are never rewritten.
    tx.update(
      assetRef,
      removeUndefinedDeep({
        quantity: derived.quantity,
        averageCost: derived.averageCost,
        averageCostEur: derived.averageCostEur,
        fiscalAverageCostEur: derived.fiscalAverageCostEur,
        updatedAt: new Date(),
        ...(derived.holdingStartDate !== undefined ? { holdingStartDate: derived.holdingStartDate } : {}),
        ...(storedCount !== undefined ? { 'bondDetails.finalPremiumQuantity': storedCount } : {}),
      })
    );

    // w3: cash settlements (skip zero and missing accounts, like updateCashAssetBalancesAtomic).
    for (const { ref, snap } of cashReads) {
      const delta = plan.cashDeltaByDocId.get(ref.id) ?? 0;
      if (delta === 0) continue;
      if (!snap.exists) {
        console.warn('[assetTransactionUseCase] Skipping cash settlement: asset not found', { assetId: ref.id });
        continue;
      }
      const currentQuantity = (snap.data()?.quantity as number) ?? 0;
      tx.update(ref, { quantity: roundToCents(currentQuantity + delta), updatedAt: new Date() });
    }

    // w4: the fee row, with its trade or not at all. It moves no account: the settlement already debited it.
    if (feePlan.kind === 'delete') tx.delete(feeRef);
    else if (feePlan.kind === 'update') {
      // Never the row's member: one the owner set by hand in its form survives a later edit of the trade.
      tx.update(feeRef, { amount: -feePlan.amount, date: tradeToWrite!.date, updatedAt: new Date() });
    } else if (feePlan.kind === 'create') {
      const assetData = assetSnap.data();
      const label = (assetData?.ticker as string | undefined) || (assetData?.name as string | undefined);
      const cashData = cashReads.find(({ ref }) => ref.id === tradeToWrite!.linkedCashAssetId)?.snap.data();
      tx.set(feeRef, buildTradeFeeExpenseDoc({
        userId: plan.ownerId, tradeId: plan.tradeRef.id, amount: feePlan.amount, date: tradeToWrite!.date,
        category: feeCategory!, notes: describeTradeFeeNote(tradeToWrite!.type, label), now: new Date(),
        personalMemberId: tradeFeeOwner(assetData as Pick<Asset, 'ownerMemberId' | 'ownerShares'> | undefined, cashData as Pick<Asset, 'ownerMemberId' | 'ownerShares'> | undefined),
      }));
    }

    // w5: the accrued-interest rows, with their trade or not at all. They move no account: the settlement did.
    const accruedDividendRef = adminDb.collection('dividends').doc(accruedId);
    const accruedRowExists = !!storedAccruedSnap?.exists;
    if (!wantsAccrued) {
      // A trade that never had one has no row: nothing to delete, nothing written.
      if (hadAccrued) {
        tx.delete(accruedDividendRef);
        if (accruedRowExists) tx.delete(accruedExpenseRef);
      }
    } else {
      const assetData = assetSnap.data();
      const label = (assetData?.ticker as string | undefined) || (assetData?.name as string | undefined) || '';
      // A row that exists follows its trade even with the category unset since, where it was written.
      const withExpense = accruedCategory !== null || accruedRowExists;
      tx.set(accruedDividendRef, buildAccruedDividendDoc({
        userId: plan.ownerId, trade: tradeToWrite!, now: new Date(),
        asset: { ticker: (assetData?.ticker as string) ?? '', name: (assetData?.name as string) ?? '', isin: assetData?.isin as string | undefined },
        expenseId: withExpense ? accruedId : undefined,
      }));
      if (accruedCategory !== null) {
        const cashData = cashReads.find(({ ref }) => ref.id === tradeToWrite!.linkedCashAssetId)?.snap.data();
        tx.set(accruedExpenseRef, buildAccruedExpenseDoc({
          userId: plan.ownerId, trade: tradeToWrite!, assetLabel: label, category: accruedCategory, now: new Date(),
          personalMemberId: tradeFeeOwner(assetData as Pick<Asset, 'ownerMemberId' | 'ownerShares'> | undefined, cashData as Pick<Asset, 'ownerMemberId' | 'ownerShares'> | undefined),
        }));
      } else if (accruedRowExists) {
        tx.update(accruedExpenseRef, { amount: signedAccrued(tradeToWrite!), date: tradeToWrite!.date, notes: accruedRowNote(tradeToWrite!.type, label), updatedAt: new Date() });
      }
    }

    outcome = {
      derived: { quantity: derived.quantity, averageCost: derived.averageCost, averageCostEur: derived.averageCostEur },
      realizedDelta,
      feeRow,
      premium,
    };
  });

  if (!outcome) {
    throw new Error('Trade mutation transaction produced no result');
  }

  // After commit: the hero total and asset table both change when a settlement moves cash.
  await invalidateDashboardOverviewSummaryServer(plan.ownerId, plan.invalidationReason);
  return outcome;
}

/** Splice the mutation into the existing trade list: append (create), replace (edit), drop (delete). */
function buildNewSequence(existing: AssetTransaction[], plan: PreparedMutation): AssetTransaction[] {
  if (plan.op === 'set') {
    return [...existing, plan.newTransaction!];
  }
  if (plan.op === 'update') {
    return existing.map((t) => (t.id === plan.targetTransactionId ? plan.newTransaction! : t));
  }
  return existing.filter((t) => t.id !== plan.targetTransactionId);
}

function buildResult(
  plan: PreparedMutation,
  commit: CommitOutcome,
  announcedDividends: AnnouncedDividendsOutcome
): TradeMutationResult {
  const includeRealized = plan.affectedType === 'sell' && commit.realizedDelta !== undefined;
  return {
    transactionId: plan.tradeRef.id,
    derived: commit.derived,
    ...(includeRealized ? { realizedPnlEur: commit.realizedDelta } : {}),
    feeRow: commit.feeRow,
    announcedDividends,
    priceEur: plan.newTransaction?.priceEur ?? 0,
    feesEur: plan.newTransaction?.fees ?? 0,
    ...(commit.premium ? { premium: commit.premium } : {}),
  };
}

/**
 * The asset's pending dividends follow the committed ledger (lib/server/dividendEntitlementService.ts).
 * Outside the transaction on purpose: a dividend is a forecast, the commit already holds many
 * collections, and the cron's payment-day pass re-applies the same verdict — so a failure here is
 * logged and answered as zeros, never as a failed trade the owner would record twice.
 */
async function reconcileAnnouncedSafely(ownerId: string, assetId: string): Promise<AnnouncedDividendsOutcome> {
  try {
    return await reconcileAnnouncedDividendsForAsset(ownerId, assetId);
  } catch (error) {
    console.error('[assetTransactionUseCase] Announced-dividend reconciliation failed', { assetId, error });
    return { updated: 0, deleted: 0 };
  }
}

// ---------------------------------------------------------------------------
// Public use-case API
// ---------------------------------------------------------------------------

export async function createAssetTransaction(
  ownerId: string,
  data: AssetTransactionFormData
): Promise<TradeMutationResult> {
  const plan = await prepareCreate(ownerId, data);
  const commit = await commitTradeMutation(plan);
  const announcedDividends = await reconcileAnnouncedSafely(plan.ownerId, plan.assetId);
  return buildResult(plan, commit, announcedDividends);
}

/** `expectedUpdatedAt`: the version the form was drawn from; a trade changed since is a 409. */
export async function updateAssetTransaction(
  ownerId: string,
  transactionId: string,
  updates: AssetTransactionUpdateData,
  expectedUpdatedAt?: Date
): Promise<TradeMutationResult> {
  const plan = await prepareEdit(ownerId, transactionId, updates, expectedUpdatedAt);
  const commit = await commitTradeMutation(plan);
  const announcedDividends = await reconcileAnnouncedSafely(plan.ownerId, plan.assetId);
  return buildResult(plan, commit, announcedDividends);
}

/** `expectedUpdatedAt`: the version the delete button was drawn from; a trade changed since is a 409. */
export async function deleteAssetTransaction(
  ownerId: string,
  transactionId: string,
  expectedUpdatedAt?: Date
): Promise<TradeMutationResult> {
  const plan = await prepareDelete(ownerId, transactionId, expectedUpdatedAt);
  const commit = await commitTradeMutation(plan);
  const announcedDividends = await reconcileAnnouncedSafely(plan.ownerId, plan.assetId);
  return buildResult(plan, commit, announcedDividends);
}

/**
 * Delete EVERY trade for one asset, no replay — the ledger-orphan fix for converting a ledger asset
 * (stock/etf/bond/crypto/commodity) to `pensionFund`. The asset is about to leave the ledger
 * for good: `pensionFund` is not a
 * LEDGER_ASSET_TYPE, so the caller's metadata write already stopped deriving quantity/PMC from these
 * trades. Left in place, they would still be summed by ledger consumers keyed on `assetId` alone
 * (e.g. Rendimenti "Capitale investito") even though the asset itself no longer looks like a ledger
 * position — a silent, hard-to-diagnose overcount. One transaction (an asset's history is well under
 * Firestore's 500-write cap — a few writes per trade, its fee and rateo rows included), so a trade committed meanwhile cannot
 * survive as the orphan this exists to remove.
 *
 * Not exposed for any other use case: a still-ledger asset must never lose its trades this way (use
 * `deleteAssetTransaction` for a single trade, which re-validates the replay). It does not refuse a
 * still-ledger asset itself: its one caller flips the type first.
 *
 * Its fee rows stay as plain spending: the money left (2026-11-12). Each row a deleted trade names
 * loses `feeOfTradeId`, so Cashflow no longer locks it and the owner can delete it there. The two
 * rows of a bond's accrued interest stay the same way (owner, 2026-11-23): unlinked, they are a
 * plain income row and a plain Dividendi record.
 */
export async function deleteAllAssetTransactionsForAsset(
  ownerId: string,
  assetId: string
): Promise<number> {
  return adminDb.runTransaction(async (tx: Transaction) => {
    const snap = await tx.get(
      adminDb.collection(ASSET_TRANSACTIONS_COLLECTION).where('userId', '==', ownerId).where('assetId', '==', assetId)
    );
    // Reading the asset locks it against a trade commit, which reads and writes the same doc.
    await tx.get(adminDb.collection(ASSETS_COLLECTION).doc(assetId));
    const feeRefs = snap.docs
      .map((doc) => doc.data().feeExpenseId as string | undefined)
      .filter((id): id is string => !!id)
      .map((id) => adminDb.collection(EXPENSES_COLLECTION).doc(id));
    const feeSnaps = [];
    for (const ref of feeRefs) feeSnaps.push({ ref, snap: await tx.get(ref) });
    // The rateo's two rows, read only for a trade that carried one.
    const accruedReads = [];
    for (const doc of snap.docs) {
      if (accruedInterestOf(docToAssetTransaction(doc.id, doc.data())) <= 0) continue;
      const id = accruedRowId(doc.id);
      const expenseRef = adminDb.collection(EXPENSES_COLLECTION).doc(id);
      const dividendRef = adminDb.collection('dividends').doc(id);
      accruedReads.push({ expenseRef, dividendRef, expenseSnap: await tx.get(expenseRef), dividendSnap: await tx.get(dividendRef) });
    }

    for (const doc of snap.docs) tx.delete(doc.ref);
    for (const { ref, snap: feeSnap } of feeSnaps) {
      if (feeSnap.exists) tx.update(ref, { feeOfTradeId: FieldValue.delete(), updatedAt: new Date() });
    }
    for (const { expenseRef, dividendRef, expenseSnap, dividendSnap } of accruedReads) {
      if (expenseSnap.exists) tx.update(expenseRef, { accruedOfTradeId: FieldValue.delete(), updatedAt: new Date() });
      if (dividendSnap.exists) tx.update(dividendRef, { sourceTradeId: FieldValue.delete(), updatedAt: new Date() });
    }
    return snap.docs.length;
  });
}

// ---------------------------------------------------------------------------
// Migration (idempotent, per-user, server-side)
// ---------------------------------------------------------------------------

const MIGRATION_MAX_ATTEMPTS = 3;
/** A self-imposed guard that keeps the one transaction small; no account of this app is near it. */
const MIGRATION_MAX_BASELINES = 450;

/** Thrown inside the migration's transaction when the assets moved since the price pre-read. */
class MigrationInputsChangedError extends Error {}

/** What a baseline's EUR price is resolved from: the transaction re-checks it on locked data. */
const baselineInputOf = (asset: Asset) => `${asset.currency ?? 'EUR'}|${asset.averageCost ?? asset.currentPrice}`;

/**
 * One-shot migration: every ledger asset with quantity > 0 gets ONE baseline BUY freezing the
 * position held at migration time. Idempotent — the meta doc is read INSIDE the transaction that
 * writes it; a baseline that exists is never rewritten (2026-11-12). Two callers serialize on the
 * meta document both read: the late one finds it and writes nothing.
 *
 * The EUR prices are a network call, so they are resolved BEFORE the transaction, keyed by what
 * each was resolved from (`baselineInputOf`); an asset that appeared or changed currency/price
 * meanwhile fails the check and the whole migration retries, at most three times (the third
 * failure reaches the route as a 500, and the page's next visit retries).
 *
 * Does NOT touch the asset docs: quantity/PMC are identical by construction and holdingStartDate
 * must not move (invariant #4).
 */
export async function migrateAssetLedger(ownerId: string): Promise<MigrationResult> {
  const metaRef = adminDb.collection(ASSET_TRANSACTIONS_META_COLLECTION).doc(ownerId);
  // Fast path, outside any transaction: the common case costs one read.
  if ((await metaRef.get()).exists) return { alreadyMigrated: true };

  for (let attempt = 1; attempt <= MIGRATION_MAX_ATTEMPTS; attempt++) {
    const priceEurByAsset = await resolveBaselinePrices(ownerId);
    try {
      return await commitMigration(ownerId, metaRef, priceEurByAsset);
    } catch (error) {
      if (!(error instanceof MigrationInputsChangedError) || attempt === MIGRATION_MAX_ATTEMPTS) throw error;
    }
  }
  throw new Error('Ledger migration did not complete'); // unreachable: the loop returns or throws
}

/** Network BEFORE the transaction: one EUR price per ledger asset, keyed by what it was resolved from. */
async function resolveBaselinePrices(
  ownerId: string
): Promise<Map<string, { input: string; priceEur: number }>> {
  const preRead = (await getUserAssetsAdmin(ownerId)).filter((a) => isLedgerAssetType(a.type) && a.quantity > 0);
  if (preRead.length > MIGRATION_MAX_BASELINES) {
    throw new TradeUseCaseError(422, 'Troppi strumenti per inizializzare il registro in una volta: contatta il supporto.');
  }
  const priceEurByAsset = new Map<string, { input: string; priceEur: number }>();
  for (const asset of preRead) {
    priceEurByAsset.set(asset.id, { input: baselineInputOf(asset), priceEur: await resolveBaselinePriceEur(asset) });
  }
  return priceEurByAsset;
}

/** The migration's one transaction: decide on locked data, create the missing baselines, then the meta. */
function commitMigration(
  ownerId: string,
  metaRef: DocumentReference,
  priceEurByAsset: Map<string, { input: string; priceEur: number }>
): Promise<MigrationResult> {
  // Start-of-day Italy of migration day: the date of every baseline BUY (and, through the replay,
  // the floor of the migrated assets' trades only — an asset without a baseline accepts any past
  // date since 2026-09-13).
  const { start: baselineDate } = getItalyDayBoundsUtc();
  const now = new Date();

  return adminDb.runTransaction(async (tx: Transaction): Promise<MigrationResult> => {
    // ── READS ──
    if ((await tx.get(metaRef)).exists) return { alreadyMigrated: true };
    const assetsSnap = await tx.get(adminDb.collection(ASSETS_COLLECTION).where('userId', '==', ownerId));
    const baselinesSnap = await tx.get(
      adminDb.collection(ASSET_TRANSACTIONS_COLLECTION).where('userId', '==', ownerId).where('isBaseline', '==', true)
    );

    // ── COMPUTE ──
    // A baseline already there (another migration, or a crashed run of the old batch) is never rewritten.
    const alreadyBaselined = new Set(baselinesSnap.docs.map((d) => d.data().assetId as string));
    const ledgerAssets = assetsSnap.docs
      .map((d) => mapAssetDoc(d.id, d.data()))
      .filter((a) => isLedgerAssetType(a.type) && a.quantity > 0 && !alreadyBaselined.has(a.id));
    for (const asset of ledgerAssets) {
      if (priceEurByAsset.get(asset.id)?.input !== baselineInputOf(asset)) throw new MigrationInputsChangedError();
    }

    // ── WRITES ──
    for (const asset of ledgerAssets) {
      tx.create(
        adminDb.collection(ASSET_TRANSACTIONS_COLLECTION).doc(`baseline-${asset.id}`),
        removeUndefinedDeep({
          userId: ownerId,
          assetId: asset.id,
          type: 'buy' as const,
          isBaseline: true,
          date: baselineDate,
          quantity: asset.quantity,
          // No PMC → the position starts at market; returns are then measured from today (user decision).
          pricePerUnit: asset.averageCost ?? asset.currentPrice,
          priceEur: priceEurByAsset.get(asset.id)!.priceEur,
          note: 'Posizione iniziale (migrazione registro operazioni)',
          createdAt: now,
          updatedAt: now,
        })
      );
    }
    // The meta LAST and created, never set: its presence is the «done» signal and nobody rewrites it.
    tx.create(
      metaRef,
      removeUndefinedDeep({
        userId: ownerId,
        migratedAt: now,
        baselineDate,
        migratedAssetCount: ledgerAssets.length,
        createdAt: now,
        updatedAt: now,
      })
    );
    return { migratedAssetCount: ledgerAssets.length, baselineDate };
  });
}

// ---------------------------------------------------------------------------
// averageCostEur backfill (idempotent, per-user, server-side)
// ---------------------------------------------------------------------------

export type AverageCostEurBackfillResult =
  | { alreadyBackfilled: true }
  | { alreadyBackfilled?: false; recomputedAssetCount: number; skippedAssetCount: number };

/**
 * One-shot re-projection of the two EUR PMCs onto ledger asset docs. No new FX lookups: every
 * trade has carried a correct trade-date `priceEur` since the ledger shipped (including the
 * migration baseline — resolveBaselinePriceEur), so this is a pure re-projection of data already in
 * `assetTransactions` via buildDerivedAssetFields, exactly what every trade mutation already writes
 * going forward (commitTradeMutation). Writes ONLY `averageCostEur` and `fiscalAverageCostEur`:
 * quantity and the native PMC are already the replay's (every mutation rewrites them), and a
 * backfill that also rewrote them could move a figure the owner did not ask to move. Never
 * holdingStartDate (invariant #4). Re-run once on 2026-11-12: the PMC lost the fees and the fiscal
 * cost was born, so an account backfilled before (`averageCostEurBackfilledAt`) runs it again.
 *
 * Idempotent — `averageCostEurFeeFreeAt` on the ledger meta doc is the "done" signal. Requires the
 * meta doc to already exist (ledger migration must have run first, and the caller is expected to have
 * awaited migrateAssetLedger before this): with no meta doc yet there is nothing to backfill, and this
 * returns a no-op WITHOUT creating one, so it can never be mistaken by migrateAssetLedger for
 * "already migrated".
 *
 * One asset's failure (a ledger the replay rejects, a write that errors) is logged and counted in
 * `skippedAssetCount`, never fatal: the other assets get their field, the done-signal is still
 * written — that asset keeps whatever G/P it had, and its next trade mutation projects the field
 * the normal way. Re-running on every visit for a ledger that is broken anyway would cost a full
 * ledger read per page load and fix nothing.
 */
export async function backfillAverageCostEur(ownerId: string): Promise<AverageCostEurBackfillResult> {
  const metaRef = adminDb.collection(ASSET_TRANSACTIONS_META_COLLECTION).doc(ownerId);
  const metaSnap = await metaRef.get();
  if (!metaSnap.exists || metaSnap.data()?.averageCostEurFeeFreeAt) {
    return { alreadyBackfilled: true };
  }

  const assets = await getUserAssetsAdmin(ownerId);
  const ledgerAssets = assets.filter((a) => isLedgerAssetType(a.type) && a.quantity > 0);

  let recomputedAssetCount = 0;
  let skippedAssetCount = 0;
  for (const asset of ledgerAssets) {
    try {
      // Trades and asset read in ONE transaction: a trade mutation committed meanwhile is either
      // in this replay or serialized after it, never overwritten by a stale value (2026-11-12).
      const assetRef = adminDb.collection(ASSETS_COLLECTION).doc(asset.id);
      const wrote = await adminDb.runTransaction(async (tx: Transaction) => {
        const tradesSnap = await tx.get(
          adminDb.collection(ASSET_TRANSACTIONS_COLLECTION).where('userId', '==', ownerId).where('assetId', '==', asset.id)
        );
        const assetSnap = await tx.get(assetRef);
        if (tradesSnap.empty || !assetSnap.exists) return false;
        const trades = tradesSnap.docs.map((d) => docToAssetTransaction(d.id, d.data() as DocumentData));
        const { averageCostEur, fiscalAverageCostEur } = buildDerivedAssetFields(replayTransactions(trades));
        if (averageCostEur === undefined) return false; // a closed position: nothing to stand a G/P on
        tx.update(assetRef, removeUndefinedDeep({ averageCostEur, fiscalAverageCostEur, updatedAt: new Date() }));
        return true;
      });
      if (wrote) recomputedAssetCount += 1;
    } catch (error) {
      skippedAssetCount += 1;
      console.error(`[backfillAverageCostEur] asset ${asset.id} skipped:`, error);
    }
  }

  await metaRef.update({ averageCostEurFeeFreeAt: new Date(), updatedAt: new Date() });

  // Every G/P and estimated tax of the overview payload reads the two PMCs (dashboardOverviewService).
  if (recomputedAssetCount > 0) {
    await invalidateDashboardOverviewSummaryServer(ownerId, 'average_cost_eur_backfilled');
  }

  return { recomputedAssetCount, skippedAssetCount };
}
