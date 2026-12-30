import {
  collection,
  doc,
  getDoc,
  addDoc,
  setDoc,
  updateDoc,
  query,
  where,
  deleteField,
  runTransaction,
  arrayUnion,
  type QueryDocumentSnapshot,
} from 'firebase/firestore';
import { db } from '@/lib/firebase/config';
import { readList } from '@/lib/services/readList';
import { removeUndefinedDeep as removeUndefinedFields } from '@/lib/utils/firestoreData';
import { authenticatedFetch } from '@/lib/utils/authFetch';
import { roundToCents } from '@/lib/utils/cents';
import { suggestIsLiquid } from '@/lib/utils/assetLiquidity';
import { costBasisPerUnitEur, fiscalCostPerUnitEur, unitPriceEur } from '@/lib/utils/costBasisEur';
import { CHECKING_ACCOUNT_STAMP_DUTY_EUR, CHECKING_ACCOUNT_STAMP_DUTY_THRESHOLD_EUR } from '@/lib/constants/stampDuty';
import { invalidateDashboardOverviewSummary } from '@/lib/services/dashboardOverviewInvalidation';
import { AllocationRole, Asset, AssetFormData, BondDetails, isLoanAsset } from '@/types/assets';
import { quoteStampFields, type QuoteStamp } from '@/lib/utils/quoteStamp';
import type { ScheduledAssetEffect } from '@/lib/utils/scheduledAssetEffects';

const ASSETS_COLLECTION = 'assets';

function getErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/**
 * Define asset class ordering priority
 * Order: Azioni → Obbligazioni → Commodities → Real Estate → Cash → Crypto → Trend Following → Carry
 *
 * A class absent from this map sorts last (`|| 999` in getAllAssets), which is how trendFollowing
 * and carry were pushed to the bottom of the Strumenti list regardless of their weight.
 */
export const ASSET_CLASS_ORDER: Record<string, number> = {
  equity: 1,
  bonds: 2,
  commodity: 3,
  realestate: 4,
  cash: 5,
  crypto: 6,
  trendFollowing: 7,
  carry: 8,
};

/** Asset documents as the app reads them: dates converted, sorted by class, then by name. */
export function assetsFromDocs(docs: QueryDocumentSnapshot[]): Asset[] {
  const assets = docs.map(doc => ({
    id: doc.id,
    ...doc.data(),
    lastPriceUpdate: doc.data().lastPriceUpdate?.toDate() || new Date(),
    lastQuoteAt: doc.data().lastQuoteAt?.toDate(),
    createdAt: doc.data().createdAt?.toDate() || new Date(),
    updatedAt: doc.data().updatedAt?.toDate() || new Date(),
    holdingStartDate: doc.data().holdingStartDate?.toDate(),
  })) as Asset[];

  return assets.sort((a, b) => {
    const orderA = ASSET_CLASS_ORDER[a.assetClass] || 999;
    const orderB = ASSET_CLASS_ORDER[b.assetClass] || 999;
    return orderA !== orderB ? orderA - orderB : a.name.localeCompare(b.name);
  });
}

/**
 * Get all assets for a specific user
 * Assets are sorted by asset class (equity, bonds, realestate, crypto, commodity, cash)
 * and then by name within each class. `answeredOnly`: the server's list or a failure, never this browser's
 * copy — for a write that decides on it (an account deleted elsewhere must not look alive).
 */
export async function getAllAssets(userId: string, { answeredOnly = false } = {}): Promise<Asset[]> {
  try {
    const assetsRef = collection(db, ASSETS_COLLECTION);
    const q = query(
      assetsRef,
      where('userId', '==', userId)
    );

    const querySnapshot = await readList(q, { readInParts: answeredOnly });

    return assetsFromDocs(querySnapshot.docs);
  } catch (error) {
    console.error('Failed to fetch assets', {
      userId,
      operation: 'getAllAssets',
      error: getErrorMessage(error),
    });
    throw new Error(`Failed to fetch assets for user ${userId}`, { cause: error });
  }
}

/**
 * Get a single asset by ID
 */
export async function getAssetById(assetId: string): Promise<Asset | null> {
  try {
    const assetRef = doc(db, ASSETS_COLLECTION, assetId);
    const assetDoc = await getDoc(assetRef);

    if (!assetDoc.exists()) {
      return null;
    }

    return {
      id: assetDoc.id,
      ...assetDoc.data(),
      lastPriceUpdate: assetDoc.data().lastPriceUpdate?.toDate() || new Date(),
      lastQuoteAt: assetDoc.data().lastQuoteAt?.toDate(),
      createdAt: assetDoc.data().createdAt?.toDate() || new Date(),
      updatedAt: assetDoc.data().updatedAt?.toDate() || new Date(),
      holdingStartDate: assetDoc.data().holdingStartDate?.toDate(),
    } as Asset;
  } catch (error) {
    console.error('Failed to fetch asset', {
      assetId,
      operation: 'getAssetById',
      error: getErrorMessage(error),
    });
    throw new Error(`Failed to fetch asset ${assetId}`, { cause: error });
  }
}

/**
 * Create a new asset
 * If ISIN exists and we have historical dividends with that ISIN, reuse the existing assetId
 * to maintain continuity with historical dividend data — only when that asset was DELETED: while it
 * still exists the create is refused, because the write would replace its quantity, its price and its
 * details with the new form's (2026-12-04).
 */
export async function createAsset(
  userId: string,
  assetData: AssetFormData,
  /** The quote the form fetched for this create: a refused one marks the new row from its first render. */
  quoteStamp?: QuoteStamp | null
): Promise<string> {
  // Before the try: a refusal is a sentence for the form, and the catch below wraps what it meets.
  const assetId = assetData.isin?.trim()
    ? await (await import('@/lib/services/isinContinuity')).resolveAssetIdOfIsin(userId, assetData.isin)
    : null;

  try {
    const now = new Date();
    const assetsRef = collection(db, ASSETS_COLLECTION);

    // Remove undefined fields to prevent Firebase errors
    const cleanedData = removeUndefinedFields({
      ...assetData,
      userId,
      lastPriceUpdate: now,
      createdAt: now,
      updatedAt: now,
      // ISIN reuse means this instrument already had dividends — it was held before and is being
      // rebought. Stamp the start of the new holding so YOC ignores the previous holding's
      // dividends. A genuinely new instrument (assetId === null) leaves this undefined (stripped).
      holdingStartDate: assetId ? now : undefined,
      // Nothing to remove on a new document: an absent field is stripped with the other undefineds.
      ...quoteStampFields(quoteStamp, undefined),
    });

    if (assetId) {
      // Reuse existing ID
      const assetRef = doc(db, ASSETS_COLLECTION, assetId);
      await setDoc(assetRef, cleanedData);
      await invalidateDashboardOverviewSummary(userId, 'asset_created');
      return assetId;
    } else {
      // Generate new ID
      const docRef = await addDoc(assetsRef, cleanedData);
      await invalidateDashboardOverviewSummary(userId, 'asset_created');
      return docRef.id;
    }
  } catch (error) {
    console.error('Failed to create asset', {
      userId,
      operation: 'createAsset',
      assetName: assetData.name,
      assetClass: assetData.assetClass,
      error: getErrorMessage(error),
    });
    throw new Error(`Failed to create asset for user ${userId}`, { cause: error });
  }
}

/**
 * Update an existing asset
 *
 * Cost-basis fields (averageCost, taxRate) are nullable: when the user disables
 * cost basis tracking the form sends undefined for these fields. We must translate
 * undefined → deleteField() so Firestore actually removes the old values instead of
 * leaving them in place (removeUndefinedFields would just omit them, keeping stale data).
 */
export async function updateAsset(
  assetId: string,
  updates: Partial<AssetFormData>
): Promise<void> {
  try {
    const assetRef = doc(db, ASSETS_COLLECTION, assetId);
    const existingAsset = await getDoc(assetRef);

    // Remove undefined fields to prevent Firebase errors, then explicitly delete
    // cost-basis fields that the caller cleared (undefined → deleteField sentinel).
    const cleanedUpdates: Record<string, unknown> = removeUndefinedFields({
      ...updates,
      updatedAt: new Date(),
    });

    if (updates.averageCost === undefined) cleanedUpdates.averageCost = deleteField();
    if (updates.taxRate === undefined) cleanedUpdates.taxRate = deleteField();
    // leverageRatio is user-clearable (empty = no leverage). Only clear it when the caller
    // actually sends the key undefined (the form always does) — the `in` check protects partial
    // callers (e.g. a price update) from wiping it. See AssetDialog leverage input.
    if ('leverageRatio' in updates && updates.leverageRatio === undefined) {
      cleanedUpdates.leverageRatio = deleteField();
    }
    // displayTicker is user-clearable (empty alias → fall back to ticker). The only real caller
    // is AssetDialog with a complete formData, so a bare undefined check is safe here (same
    // reasoning as averageCost/taxRate above, unlike leverageRatio's `in` guard).
    if (updates.displayTicker === undefined) cleanedUpdates.displayTicker = deleteField();
    // subCategory is optional and user-clearable («Nessuna» in AssetDialog). The `in` guard keeps a
    // partial caller — a price refresh, a ledger replay — from wiping a classification it never sent.
    if ('subCategory' in updates && updates.subCategory === undefined) {
      cleanedUpdates.subCategory = deleteField();
    }

    // The legacy property debt, a loan's TAN and the property it finances are user-clearable (an
    // emptied TAN, «Nessun immobile»; the form always sends `outstandingDebt` undefined, so a
    // property saved after the migration sheds the legacy field). The `in` guard keeps a partial
    // caller — a price refresh — from wiping a field it never sent; the linked instalments move a
    // loan's principal through their own transaction (debtRepaymentService).
    if ('outstandingDebt' in updates && updates.outstandingDebt === undefined) {
      cleanedUpdates.outstandingDebt = deleteField();
    }
    if ('debtInterestRate' in updates && updates.debtInterestRate === undefined) {
      cleanedUpdates.debtInterestRate = deleteField();
    }
    if ('financedAssetId' in updates && updates.financedAssetId === undefined) {
      cleanedUpdates.financedAssetId = deleteField();
    }

    // dividendCashAssetId is user-clearable («Predefinito» in AssetDialog). The `in` guard keeps a
    // partial caller — a price refresh — from wiping an account it never sent.
    if ('dividendCashAssetId' in updates && updates.dividendCashAssetId === undefined) {
      cleanedUpdates.dividendCashAssetId = deleteField();
    }
    // ownerMemberId is user-clearable («In comune» in AssetDialog; absent means shared,
    // lib/utils/assetOwnership.ts). Same `in` guard: a partial caller never un-owns an asset.
    if ('ownerMemberId' in updates && updates.ownerMemberId === undefined) {
      cleanedUpdates.ownerMemberId = deleteField();
    }
    // ownerShares (the quotas by person) — cleared when the form sends none typed, same guard.
    if ('ownerShares' in updates && updates.ownerShares === undefined) {
      cleanedUpdates.ownerShares = deleteField();
    }

    // Rebuy on the same doc: quantity goes from 0 (sold but kept) back to > 0. Stamp the new
    // holding start so YOC ignores the previous holding's dividends (mirrors the ISIN-reuse path
    // in createAsset). Adding to an existing position (DCA, previous quantity > 0) is NOT a restart.
    const previousQuantity = existingAsset.data()?.quantity ?? 0;
    if (previousQuantity <= 0 && typeof updates.quantity === 'number' && updates.quantity > 0) {
      cleanedUpdates.holdingStartDate = new Date();
    }
    // A fund's value typed by hand IS its statement: the same stamp as «Aggiorna valore» (2026-12-04).
    if (updates.type === 'pensionFund' && typeof updates.quantity === 'number' && updates.quantity !== previousQuantity) {
      cleanedUpdates.lastPriceUpdate = new Date();
    }

    await updateDoc(assetRef, cleanedUpdates);

    const userId = existingAsset.data()?.userId;
    if (userId) {
      await invalidateDashboardOverviewSummary(userId, 'asset_updated');
    }
  } catch (error) {
    console.error('Failed to update asset', {
      assetId,
      operation: 'updateAsset',
      updateKeys: Object.keys(updates),
      error: getErrorMessage(error),
    });
    throw new Error(`Failed to update asset ${assetId}`, { cause: error });
  }
}

/** AssetFormData minus the ledger-derived fields (quantity, averageCost) — see types/assetTransactions.ts. */
export type AssetMetadataFormData = Omit<AssetFormData, 'quantity' | 'averageCost'>;

/**
 * Update an asset WITHOUT touching the ledger-derived fields.
 *
 * For LEDGER_ASSET_TYPES (stock/etf/bond/crypto/commodity) `quantity`/`averageCost` are derived by
 * replaying `assetTransactions` and rewritten by the trade Admin API — they must NOT be written from
 * a metadata edit. This is the AssetDialog (edit mode) path for ledger assets: `updateAsset`
 * translates an ABSENT `averageCost` into `deleteField()`, so calling it once the dialog stops
 * sending quantity/averageCost would wipe the PMC on every metadata save. `updateAsset` is unchanged and still
 * used for cash/realestate.
 *
 * `taxRate`/`displayTicker`/`subCategory` keep the same undefined→deleteField() clearing as
 * `updateAsset` (the form always sends the key, undefined when cleared). quantity/averageCost/holdingStartDate are
 * structurally absent from the payload type, so the ledger-derived fields can never be cleared by
 * a metadata edit.
 */
export async function updateAssetMetadata(
  assetId: string,
  updates: Partial<AssetMetadataFormData>,
  /** The quote the form fetched for this save, when it fetched one (lib/utils/quoteStamp.ts). */
  quoteStamp?: QuoteStamp | null
): Promise<void> {
  try {
    const assetRef = doc(db, ASSETS_COLLECTION, assetId);
    const existingAsset = await getDoc(assetRef);

    const cleanedUpdates: Record<string, unknown> = removeUndefinedFields({
      ...updates,
      updatedAt: new Date(),
    });

    if (updates.taxRate === undefined) cleanedUpdates.taxRate = deleteField();
    // leverageRatio is a metadata field for ledger types (etf) — clearable, same rule as updateAsset.
    if ('leverageRatio' in updates && updates.leverageRatio === undefined) {
      cleanedUpdates.leverageRatio = deleteField();
    }
    // displayTicker is a metadata field too — clearable, same rule as updateAsset.
    if (updates.displayTicker === undefined) cleanedUpdates.displayTicker = deleteField();
    // subCategory too — every ledger type (stock/etf/bond/crypto/commodity) edits through here, and
    // those are exactly the classes that carry subcategories. Same `in` guard as updateAsset.
    if ('subCategory' in updates && updates.subCategory === undefined) {
      cleanedUpdates.subCategory = deleteField();
    }
    // dividendCashAssetId is user-clearable («Predefinito» in AssetDialog). The `in` guard keeps a
    // partial caller — a price refresh — from wiping an account it never sent.
    if ('dividendCashAssetId' in updates && updates.dividendCashAssetId === undefined) {
      cleanedUpdates.dividendCashAssetId = deleteField();
    }
    // ownerMemberId («In comune» = absent) — clearable here too, every ledger type edits through this path.
    if ('ownerMemberId' in updates && updates.ownerMemberId === undefined) {
      cleanedUpdates.ownerMemberId = deleteField();
    }
    if ('ownerShares' in updates && updates.ownerShares === undefined) {
      cleanedUpdates.ownerShares = deleteField();
    }
    Object.assign(cleanedUpdates, quoteStampFields(quoteStamp, deleteField()));

    await updateDoc(assetRef, cleanedUpdates);

    const userId = existingAsset.data()?.userId;
    if (userId) {
      await invalidateDashboardOverviewSummary(userId, 'asset_updated');
    }
  } catch (error) {
    console.error('Failed to update asset metadata', {
      assetId,
      operation: 'updateAssetMetadata',
      updateKeys: Object.keys(updates),
      error: getErrorMessage(error),
    });
    throw new Error(`Failed to update asset metadata ${assetId}`, { cause: error });
  }
}

/**
 * Updates ONLY an asset's `allocationRole` (and updatedAt) — the Consulente's «Applica»
 * (2026-10-20). Why a dedicated path: `updateAsset` and `updateAssetMetadata` read an absent
 * `taxRate`/`displayTicker` in their partial as a request to DELETE those fields, so a role
 * change through them would strip the instrument of its tax rate. The role is the one field
 * this write touches; the allocation and the overview reread.
 */
export async function updateAssetAllocationRole(assetId: string, allocationRole: AllocationRole): Promise<void> {
  try {
    const assetRef = doc(db, ASSETS_COLLECTION, assetId);
    const existingAsset = await getDoc(assetRef);
    await updateDoc(assetRef, { allocationRole, updatedAt: new Date() });
    const userId = existingAsset.data()?.userId;
    if (userId) {
      await invalidateDashboardOverviewSummary(userId, 'asset_updated');
    }
  } catch (error) {
    console.error('Failed to update asset allocation role', {
      assetId,
      operation: 'updateAssetAllocationRole',
      error: getErrorMessage(error),
    });
    throw new Error(`Failed to update asset allocation role ${assetId}`, { cause: error });
  }
}

/**
 * Updates ONLY a bond's bondDetails (and updatedAt).
 *
 * Why a dedicated path instead of updateAsset: updateAsset treats an absent
 * averageCost/taxRate in its partial as a request to DELETE those fields
 * (undefined → deleteField()). A focused bondDetails update — e.g. the user
 * announcing an inflation rate from the Dividendi tab — must not touch cost basis.
 * updateDoc replaces the whole bondDetails map, so the caller must pass the
 * COMPLETE bondDetails (existing fields + the change), never a partial.
 */
export async function updateAssetBondDetails(assetId: string, bondDetails: BondDetails): Promise<void> {
  try {
    const assetRef = doc(db, ASSETS_COLLECTION, assetId);
    await updateDoc(assetRef, { bondDetails, updatedAt: new Date() });
  } catch (error) {
    console.error('Failed to update bond details', {
      assetId,
      operation: 'updateAssetBondDetails',
      error: getErrorMessage(error),
    });
    throw new Error(`Failed to update bond details for asset ${assetId}`, { cause: error });
  }
}

/**
 * Update a cash asset's balance by applying a signed delta.
 *
 * Used when a cashflow transaction is created, edited, or deleted to keep
 * the linked cash asset's balance in sync.
 *
 * Formula: newPrice = (currentPrice * quantity + signedDelta) / quantity
 * Works correctly for any quantity (typically 1 for simple bank accounts).
 * No clamping: allows negative values (overdraft scenario).
 *
 * @param assetId - ID of the cash asset to update
 * @param signedDelta - Amount to add (positive = increase, negative = decrease)
 */
export async function updateCashAssetBalance(assetId: string, signedDelta: number): Promise<void> {
  try {
    const asset = await getAssetById(assetId);
    if (!asset) {
      // Asset may have been deleted — keep the expense flow non-blocking but make the fallback explicit.
      console.warn('Skipping cash asset balance update because linked asset was not found', {
        assetId,
        operation: 'updateCashAssetBalance',
        signedDelta,
      });
      return;
    }

    // For cash assets, treat quantity as the direct balance (e.g., €8000 balance = quantity 8000)
    const newQuantity = roundToCents(asset.quantity + signedDelta);
    const assetRef = doc(db, ASSETS_COLLECTION, assetId);
    await updateDoc(assetRef, {
      quantity: newQuantity,
      updatedAt: new Date(),
    });
    await invalidateDashboardOverviewSummary(asset.userId, 'cash_asset_balance_updated');
  } catch (error) {
    console.error('Failed to update cash asset balance', {
      assetId,
      operation: 'updateCashAssetBalance',
      signedDelta,
      error: getErrorMessage(error),
    });
    throw new Error(`Failed to update cash asset balance for ${assetId}`, { cause: error });
  }
}

/**
 * Atomically update cash asset balances for multiple assets in a single Firestore transaction.
 * Use this instead of multiple sequential updateCashAssetBalance calls to prevent
 * partial-update corruption on network failure.
 */
export async function updateCashAssetBalancesAtomic(
  updates: { assetId: string; signedDelta: number }[]
): Promise<void> {
  // Aggregate deltas per asset so a single ref is never read/written twice in the
  // same transaction (e.g. a self-transfer where origin === destination nets to 0).
  const aggregated = new Map<string, number>();
  for (const { assetId, signedDelta } of updates) {
    aggregated.set(assetId, (aggregated.get(assetId) ?? 0) + signedDelta);
  }
  const validUpdates = Array.from(aggregated.entries())
    .map(([assetId, signedDelta]) => ({ assetId, signedDelta }))
    .filter(u => u.signedDelta !== 0);
  if (validUpdates.length === 0) return;

  let userId: string | undefined;

  await runTransaction(db, async (tx) => {
    // Firestore transactions require ALL reads before ANY writes, so we read every
    // asset first and only then issue the updates.
    const refs = validUpdates.map(u => ({ ...u, ref: doc(db, ASSETS_COLLECTION, u.assetId) }));
    const reads = [];
    for (const r of refs) {
      reads.push({ ...r, snap: await tx.get(r.ref) });
    }
    for (const { assetId, signedDelta, ref, snap } of reads) {
      if (!snap.exists()) {
        console.warn('Skipping balance update: asset not found', { assetId });
        continue;
      }
      const data = snap.data();
      if (!userId) userId = data.userId as string;
      tx.update(ref, {
        quantity: roundToCents((data.quantity as number) + signedDelta),
        updatedAt: new Date(),
      });
    }
  });

  if (userId) {
    await invalidateDashboardOverviewSummary(userId, 'cash_asset_balance_updated');
  }
}

/**
 * Leaves an effect waiting on a property for its day (lib/utils/scheduledAssetEffects.ts): the
 * server applies it beside the rows in calendar. `arrayUnion`, so two steps of one run never
 * overwrite each other.
 */
export async function scheduleAssetEffect(anchorAssetId: string, effect: ScheduledAssetEffect): Promise<void> {
  await updateDoc(doc(db, ASSETS_COLLECTION, anchorAssetId), { scheduledEffects: arrayUnion(removeUndefinedFields(effect)), updatedAt: new Date() });
}

/**
 * The server refused to delete an asset that has operations in the Registro (409
 * `has-ledger-operations`, 2026-11-23): `operations` is the count of the owner's own rows. A typed error
 * so the UI can say why instead of printing a generic failure.
 */
export class AssetDeleteRefusedError extends Error {
  readonly code = 'has-ledger-operations';
  constructor(readonly operations: number) {
    super('Asset has ledger operations');
  }
}

/**
 * Delete an asset and its future dividends
 * Only deletes dividends with ex-date > today to preserve historical data
 * Uses API endpoint to leverage Admin SDK and bypass Firestore Security Rules
 *
 * @throws AssetDeleteRefusedError when the asset has operations of the owner's in the ledger
 */
export async function deleteAsset(assetId: string, userId: string): Promise<void> {
  try {
    const response = await authenticatedFetch(`/api/assets/${assetId}`, {
      method: 'DELETE',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ userId }),
    });

    let responseBody: unknown = null;
    try {
      responseBody = await response.json();
    } catch (error) {
      console.error('Failed to parse delete asset response body', {
        userId,
        assetId,
        operation: 'deleteAsset',
        status: response.status,
        error: getErrorMessage(error),
      });
      throw new Error(`Failed to parse delete asset response for ${assetId}`, { cause: error });
    }

    if (!response.ok) {
      if (
        response.status === 409 &&
        typeof responseBody === 'object' &&
        responseBody !== null &&
        'code' in responseBody &&
        responseBody.code === 'has-ledger-operations'
      ) {
        const operations = 'operations' in responseBody && typeof responseBody.operations === 'number' ? responseBody.operations : 0;
        throw new AssetDeleteRefusedError(operations);
      }

      const apiError =
        typeof responseBody === 'object' &&
        responseBody !== null &&
        'error' in responseBody &&
        typeof responseBody.error === 'string'
          ? responseBody.error
          : 'Failed to delete asset';

      throw new Error(apiError);
    }

    const deletedFutureDividends =
      typeof responseBody === 'object' &&
      responseBody !== null &&
      'deletedFutureDividends' in responseBody &&
      typeof responseBody.deletedFutureDividends === 'number'
        ? responseBody.deletedFutureDividends
        : null;

    console.log('Asset deleted successfully', {
      userId,
      assetId,
      deletedFutureDividends,
    });
  } catch (error) {
    // A refusal is an answer, not a failure: it reaches the UI untouched.
    if (error instanceof AssetDeleteRefusedError) throw error;
    console.error('Failed to delete asset', {
      userId,
      assetId,
      operation: 'deleteAsset',
      error: getErrorMessage(error),
    });
    throw new Error(`Failed to delete asset ${assetId}`, { cause: error });
  }
}

/**
 * Calculate total value of an asset — the ONE definition of an asset's EUR value.
 *
 * A `loan` (types/assets.ts → LOAN_ASSET_TYPE) is a liability: its `quantity` is the outstanding
 * principal and its value is MINUS that, so every sum over assets subtracts it by itself. The
 * snapshot route stores the same figure in `byAsset.totalValue`, where a unit value of −1
 * (`totalValue / quantity`) keeps the price/quantity attribution exact (snapshotAssetBreakdown.ts).
 *
 * LEGACY: a property that still carries `outstandingDebt` (a document the migration of
 * lib/services/loanMigration.ts has not reached — the demo account) is netted here as it was
 * until 2026-10-10, floored at 0 for an underwater mortgage.
 *
 * @param asset - Asset to calculate value for
 * @returns Total asset value (quantity × price; negative for a loan)
 */
export function calculateAssetValue(asset: Asset): number {
  // The unit price in EUR (`unitPriceEur`, costBasisEur.ts): the pre-converted currentPriceEur
  // stored by the price updater for a foreign asset — no FX call at read time — else the native
  // price with the GBp guard. Per unit there, so the sale simulation and the yields share it.
  const baseValue = asset.quantity * unitPriceEur(asset);

  // `|| 0` so a repaid loan is 0, never −0 (an `Object.is` equality and a «−0 €» print).
  if (isLoanAsset(asset)) return -baseValue || 0;

  if (asset.assetClass === 'realestate' && asset.outstandingDebt) {
    return Math.max(0, baseValue - asset.outstandingDebt);
  }

  return baseValue;
}

/**
 * Calculate total portfolio value from assets
 */
export function calculateTotalValue(assets: Asset[]): number {
  return assets.reduce((total, asset) => total + calculateAssetValue(asset), 0);
}

/**
 * Calculate liquid net worth (assets that can be quickly converted to cash)
 *
 * Liquidity determination:
 * - If isLiquid field is explicitly defined, use that value (allows user override)
 * - Otherwise fall back to suggestIsLiquid (type realestate / pensionFund / Private Equity
 *   are illiquid) for documents saved before the field existed
 *
 * The isLiquid override takes precedence because users may have unique situations
 * (e.g., illiquid bonds, liquid real estate like REITs).
 *
 * @param assets - All user assets
 * @returns Total value of liquid assets
 */
export function calculateLiquidNetWorth(assets: Asset[]): number {
  return assets
    .filter(asset => {
      // If isLiquid is explicitly defined, use that value (user override)
      if (asset.isLiquid !== undefined) {
        return asset.isLiquid === true;
      }
      // Legacy fallback for documents saved before the field existed — the same
      // predicate as the AssetDialog default (see lib/utils/assetLiquidity.ts).
      return suggestIsLiquid(asset.type, asset.subCategory, asset.financedAssetId);
    })
    .reduce((total, asset) => total + calculateAssetValue(asset), 0);
}

/**
 * Calculate illiquid net worth (assets that cannot be quickly converted to cash)
 *
 * See calculateLiquidNetWorth() for liquidity determination logic.
 *
 * @param assets - All user assets
 * @returns Total value of illiquid assets
 */
export function calculateIlliquidNetWorth(assets: Asset[]): number {
  return assets
    .filter(asset => {
      // If isLiquid is explicitly defined, use that value (user override)
      if (asset.isLiquid !== undefined) {
        return asset.isLiquid === false;
      }
      // Legacy fallback — exact complement of calculateLiquidNetWorth's, so the
      // two totals always partition the whole portfolio.
      return !suggestIsLiquid(asset.type, asset.subCategory, asset.financedAssetId);
    })
    .reduce((total, asset) => total + calculateAssetValue(asset), 0);
}

/**
 * Calculate FIRE-eligible net worth (conditionally excludes primary residences)
 *
 * FIRE calculations MAY exclude primary residences because:
 * - You need somewhere to live (not available for withdrawal)
 * - Selling your primary home doesn't contribute to retirement income
 * - Aligns with standard FIRE methodology (only count assets that generate income/can be liquidated)
 *
 * However, some users prefer to include primary residence equity in their FIRE number,
 * especially if they plan to downsize or relocate in retirement.
 *
 * Includes ALL other assets:
 * - Liquid assets (stocks, bonds, cash)
 * - Illiquid assets (except optionally primary residence real estate)
 * - Investment properties (rental income = FIRE-eligible)
 *
 * @param assets - All user assets
 * @param includePrimaryResidence - If true, include primary residences; if false, exclude them (default: false)
 * @returns Total value of FIRE-eligible assets
 */
/**
 * Whether the FIRE number leaves an asset out: a primary residence when the setting keeps it
 * out, and the loan that finances it (2026-10-10) — the house out and its mortgage in would
 * charge the FIRE net worth with a debt on a thing it does not count. The ONE predicate behind
 * `filterFireEligibleAssets` and the two liquid/illiquid halves below.
 */
function isFireExcluded(asset: Asset, assets: Asset[], includePrimaryResidence: boolean): boolean {
  if (includePrimaryResidence) return false;
  const isExcludedHome = (candidate: Asset) => candidate.assetClass === 'realestate' && candidate.isPrimaryResidence === true;
  if (isExcludedHome(asset)) return true;
  if (isLoanAsset(asset) && asset.financedAssetId) {
    const financed = assets.find((candidate) => candidate.id === asset.financedAssetId);
    return financed !== undefined && isExcludedHome(financed);
  }
  return false;
}

/**
 * The assets the FIRE number runs on: everything but a primary residence, when the setting
 * keeps it out, and the loan on it. ONE filter, shared by the net worth below and by the tax
 * profile of the withdrawals (`resolvePortfolioTaxProfile`), so the basis and the value are read
 * on the same set.
 */
export function filterFireEligibleAssets(assets: Asset[], includePrimaryResidence: boolean = false): Asset[] {
  return assets.filter((asset) => !isFireExcluded(asset, assets, includePrimaryResidence));
}

export function calculateFIRENetWorth(assets: Asset[], includePrimaryResidence: boolean = false): number {
  return filterFireEligibleAssets(assets, includePrimaryResidence).reduce((total, asset) => total + calculateAssetValue(asset), 0);
}

/**
 * Calculate liquid FIRE-eligible net worth.
 *
 * Combines the liquidity filter (same logic as calculateLiquidNetWorth) with
 * the primary-residence exclusion (same logic as calculateFIRENetWorth).
 *
 * Invariant: calculateLiquidFIRENetWorth + calculateIlliquidFIRENetWorth === calculateFIRENetWorth
 * for any given (assets, includePrimaryResidence) pair.
 */
export function calculateLiquidFIRENetWorth(assets: Asset[], includePrimaryResidence: boolean = false): number {
  return assets
    .filter(asset => {
      if (isFireExcluded(asset, assets, includePrimaryResidence)) return false;
      if (asset.isLiquid !== undefined) return asset.isLiquid === true;
      return asset.assetClass !== 'realestate' && asset.subCategory !== 'Private Equity';
    })
    .reduce((total, asset) => total + calculateAssetValue(asset), 0);
}

/**
 * Calculate illiquid FIRE-eligible net worth.
 *
 * Combines the illiquidity filter (same logic as calculateIlliquidNetWorth) with
 * the primary-residence exclusion (same logic as calculateFIRENetWorth).
 *
 * Invariant: calculateLiquidFIRENetWorth + calculateIlliquidFIRENetWorth === calculateFIRENetWorth
 * for any given (assets, includePrimaryResidence) pair.
 */
export function calculateIlliquidFIRENetWorth(assets: Asset[], includePrimaryResidence: boolean = false): number {
  return assets
    .filter(asset => {
      if (isFireExcluded(asset, assets, includePrimaryResidence)) return false;
      if (asset.isLiquid !== undefined) return asset.isLiquid === false;
      return asset.assetClass === 'realestate' || asset.subCategory === 'Private Equity';
    })
    .reduce((total, asset) => total + calculateAssetValue(asset), 0);
}

/**
 * One position's unrealized gain in EUR: the value (EUR) minus quantity × the fee-free EUR PMC
 * (`costBasisPerUnitEur`) — the same subtraction `computeUnrealizedGain`
 * (patrimonioSummary) makes for the table, so the overview's total, the estimated taxes and the
 * PDF print the figure the Patrimonio page shows (pinned by __tests__/assetService.test.ts).
 *
 * Zero where there is nothing to measure: a cash account (its balance is not invested capital), a
 * pension fund (a leftover `averageCost` from a type conversion is not a PMC, and its exit
 * taxation is another regime), a closed position, or a foreign asset the ledger has not projected
 * a EUR PMC for yet — never a dollar PMC against a euro value.
 */
export function calculateUnrealizedGains(asset: Asset): number {
  if (asset.quantity <= 0 || asset.type === 'pensionFund') return 0;
  if (asset.type === 'cash' && asset.assetClass === 'cash') return 0;
  const basisPerUnit = costBasisPerUnitEur(asset);
  if (basisPerUnit === undefined) return 0;
  return calculateAssetValue(asset) - asset.quantity * basisPerUnit;
}

/**
 * The gain a tax is estimated on: the value minus quantity × the FISCAL cost, purchase fees
 * included (`fiscalCostPerUnitEur`, owner 2026-11-12), with the guards of
 * `calculateUnrealizedGains` — which stays on the PMC, the figure the table prints.
 */
function fiscalUnrealizedGain(asset: Asset): number {
  if (asset.quantity <= 0 || asset.type === 'pensionFund') return 0;
  if (asset.type === 'cash' && asset.assetClass === 'cash') return 0;
  const basisPerUnit = fiscalCostPerUnitEur(asset);
  if (basisPerUnit === undefined) return 0;
  return calculateAssetValue(asset) - asset.quantity * basisPerUnit;
}

/**
 * Calculate estimated taxes on unrealized gains for a single asset, on the fiscal cost.
 * Returns 0 if taxRate is not set or gains are negative/zero
 */
function calculateEstimatedTaxes(asset: Asset): number {
  const gains = fiscalUnrealizedGain(asset);

  if (gains <= 0 || !asset.taxRate || asset.taxRate <= 0) {
    return 0;
  }

  return gains * (asset.taxRate / 100);
}

/**
 * Calculate total unrealized gains for portfolio
 */
export function calculateTotalUnrealizedGains(assets: Asset[]): number {
  return assets.reduce((total, asset) => total + calculateUnrealizedGains(asset), 0);
}

/**
 * Calculate total estimated taxes for portfolio
 */
export function calculateTotalEstimatedTaxes(assets: Asset[]): number {
  return assets.reduce((total, asset) => total + calculateEstimatedTaxes(asset), 0);
}

/**
 * Calculate estimated taxes only for liquid assets
 * Used to calculate net liquid net worth
 */
export function calculateLiquidEstimatedTaxes(assets: Asset[]): number {
  return assets
    .filter(asset => {
      // Use same logic as calculateLiquidNetWorth
      if (asset.isLiquid !== undefined) {
        return asset.isLiquid === true;
      }
      // Legacy logic for backwards compatibility
      return (
        asset.assetClass !== 'realestate' &&
        asset.subCategory !== 'Private Equity'
      );
    })
    .reduce((total, asset) => total + calculateEstimatedTaxes(asset), 0);
}

/**
 * Calculate net total (portfolio value after estimated taxes on unrealized gains)
 */
export function calculateNetTotal(assets: Asset[]): number {
  const grossTotal = calculateTotalValue(assets);
  const estimatedTaxes = calculateTotalEstimatedTaxes(assets);
  return grossTotal - estimatedTaxes;
}

/**
 * Calculate portfolio weighted average TER (Total Expense Ratio)
 * Formula: TER_portfolio = (TER_asset1 × Value_asset1 + TER_asset2 × Value_asset2 + ...) / Total_portfolio_value
 * Only includes assets that have a TER value
 * Returns 0 if no assets have TER
 */
export function calculatePortfolioWeightedTER(assets: Asset[]): number {
  // Filter assets that have TER defined
  const assetsWithTER = assets.filter(
    asset => asset.totalExpenseRatio !== undefined && asset.totalExpenseRatio > 0
  );

  if (assetsWithTER.length === 0) {
    return 0;
  }

  // Calculate weighted sum of TER
  const weightedTERSum = assetsWithTER.reduce((sum, asset) => {
    const assetValue = calculateAssetValue(asset);
    const ter = asset.totalExpenseRatio || 0;
    return sum + (ter * assetValue);
  }, 0);

  // Calculate total value of assets with TER
  const totalValueWithTER = assetsWithTER.reduce(
    (sum, asset) => sum + calculateAssetValue(asset),
    0
  );

  if (totalValueWithTER === 0) {
    return 0;
  }

  return weightedTERSum / totalValueWithTER;
}

/**
 * Calculate annual portfolio cost based on TER
 * Formula: Annual_cost = Total_portfolio_value × (TER_portfolio / 100)
 * Returns 0 if no assets have TER
 */
export function calculateAnnualPortfolioCost(assets: Asset[]): number {
  const portfolioTER = calculatePortfolioWeightedTER(assets);

  if (portfolioTER === 0) {
    return 0;
  }

  // Calculate total value of assets with TER
  const assetsWithTER = assets.filter(
    asset => asset.totalExpenseRatio !== undefined && asset.totalExpenseRatio > 0
  );

  const totalValueWithTER = assetsWithTER.reduce(
    (sum, asset) => sum + calculateAssetValue(asset),
    0
  );

  return totalValueWithTER * (portfolioTER / 100);
}

/**
 * Calculate annual stamp duty (imposta di bollo) on the portfolio.
 * Excluded: sold assets (quantity=0) and assets with stampDutyExempt=true.
 * For checking accounts (cash with the specified subCategory): a FLAT 34,20 € a year, only when
 * the balance is strictly above 5.000 € (`lib/constants/stampDuty.ts`) — never the proportional
 * rate, which is the securities' rule. Until 2026-09-24 the account paid `balance × rate`, the
 * comment above it said the flat rule, and the test pinned the wrong figure. The threshold is
 * read on today's balance; the law reads the year's average balance, which the app does not keep.
 */
export function calculateStampDuty(
  assets: Asset[],
  stampDutyRate: number,
  checkingAccountSubCategory?: string
): number {
  return assets
    .filter(a => a.quantity > 0)
    .filter(a => !a.stampDutyExempt)
    .reduce((total, asset) => {
      const value = calculateAssetValue(asset);
      // Conti correnti: the flat-fee rule (34,20€ above 5.000€) is a checking-account tax rule,
      // not a "cash-class asset" one — a money-market ETF (e.g. XEON) can carry `assetClass: 'cash'`
      // for allocation purposes while remaining a security for tax purposes (0,2% like any other
      // instrument). Strict convention: `type === 'cash' && assetClass === 'cash'` (spec
      // 6-asset-class-selection.md decision 4; same rule as the cash-account pickers in AGENTS.md's
      // 2026-07-26 hardening note).
      if (
        asset.type === 'cash' &&
        asset.assetClass === 'cash' &&
        checkingAccountSubCategory &&
        asset.subCategory === checkingAccountSubCategory
      ) {
        return value > CHECKING_ACCOUNT_STAMP_DUTY_THRESHOLD_EUR ? total + CHECKING_ACCOUNT_STAMP_DUTY_EUR : total;
      }
      return total + value * (stampDutyRate / 100);
    }, 0);
}
