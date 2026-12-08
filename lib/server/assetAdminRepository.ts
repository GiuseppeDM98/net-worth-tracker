import type { DocumentData } from 'firebase-admin/firestore';
import { adminDb } from '@/lib/firebase/admin';
import { Asset, MonthlySnapshot } from '@/types/assets';
import { toDate } from '@/lib/utils/dateHelpers';
import { ASSET_TRANSACTIONS_COLLECTION, type AssetTransaction } from '@/types/assetTransactions';
import type { PensionContribution } from '@/types/pension';

/** A stored asset doc in the domain shape (Timestamp → Date at the boundary). */
export function mapAssetDoc(id: string, data: DocumentData): Asset {
  return {
    id,
    ...data,
    lastPriceUpdate: data.lastPriceUpdate?.toDate() || new Date(),
    lastQuoteAt: data.lastQuoteAt?.toDate(),
    createdAt: data.createdAt?.toDate() || new Date(),
    updatedAt: data.updatedAt?.toDate() || new Date(),
    holdingStartDate: data.holdingStartDate?.toDate(),
  } as Asset;
}

/**
 * Fetch all assets for a user using Firebase Admin SDK (server-side only).
 *
 * Required in API routes because assetService.ts uses the client SDK which
 * is not available in server contexts.
 */
export async function getUserAssetsAdmin(userId: string): Promise<Asset[]> {
  try {
    const querySnapshot = await adminDb
      .collection('assets')
      .where('userId', '==', userId)
      .get();

    return querySnapshot.docs.map((doc) => mapAssetDoc(doc.id, doc.data()));
  } catch (error) {
    console.error('[getUserAssetsAdmin] Error fetching assets:', error);
    throw new Error('Failed to fetch assets');
  }
}

/**
 * Fetch all monthly snapshots for a user using Firebase Admin SDK (server-side only).
 *
 * Mirrors getUserSnapshots (client SDK) for use in API routes. No ordering is applied —
 * the only consumer (deriveHoldingStartDates) sorts in memory — so this avoids depending on a
 * composite Firestore index.
 */
export async function getUserSnapshotsAdmin(userId: string): Promise<MonthlySnapshot[]> {
  try {
    const querySnapshot = await adminDb
      .collection('monthly-snapshots')
      .where('userId', '==', userId)
      .get();

    return querySnapshot.docs.map(doc => ({
      ...doc.data(),
      createdAt: doc.data().createdAt?.toDate() || new Date(),
    })) as MonthlySnapshot[];
  } catch (error) {
    console.error('[getUserSnapshotsAdmin] Error fetching snapshots:', error);
    throw new Error('Failed to fetch snapshots');
  }
}

/**
 * A stored trade doc in the domain shape. Read-only mirror of the Timestamp→Date conversion in
 * assetTransactionUseCase.ts (docToAssetTransaction) — duplicated rather than imported: that module
 * already imports getUserAssetsAdmin from this file, so importing back would create a cycle.
 */
function mapAssetTransactionDoc(id: string, data: DocumentData): AssetTransaction {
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
    note: data.note,
    feesNative: data.feesNative,
    settledTotalEur: data.settledTotalEur,
    fxRate: data.fxRate,
    fxSource: data.fxSource,
    createdAt: toDate(data.createdAt),
    updatedAt: toDate(data.updatedAt),
  } as AssetTransaction;
}

/** Fetch every trade-ledger transaction for a user using the Admin SDK (server-side only). */
export async function getAssetTransactionsAdmin(userId: string): Promise<AssetTransaction[]> {
  try {
    const querySnapshot = await adminDb
      .collection(ASSET_TRANSACTIONS_COLLECTION)
      .where('userId', '==', userId)
      .get();

    return querySnapshot.docs.map((doc) => mapAssetTransactionDoc(doc.id, doc.data()));
  } catch (error) {
    console.error('[getAssetTransactionsAdmin] Error fetching asset transactions:', error);
    throw new Error('Failed to fetch asset transactions');
  }
}

/**
 * The trades of ONE asset (server-side only): two equalities, no composite index — the query the
 * ledger's commit already runs inside its transaction.
 */
export async function getAssetTransactionsForAssetAdmin(userId: string, assetId: string): Promise<AssetTransaction[]> {
  try {
    const querySnapshot = await adminDb
      .collection(ASSET_TRANSACTIONS_COLLECTION)
      .where('userId', '==', userId)
      .where('assetId', '==', assetId)
      .get();

    return querySnapshot.docs.map((doc) => mapAssetTransactionDoc(doc.id, doc.data()));
  } catch (error) {
    console.error('[getAssetTransactionsForAssetAdmin] Error fetching asset transactions:', error);
    throw new Error('Failed to fetch asset transactions');
  }
}

/**
 * The owner's pension contributions (server-side only) — for the Panoramica's digest, which splits
 * a fund's growth into contributions and return, and for the periodic email, which names them
 * beside the market. The collection name is a literal on purpose: `pensionContributionService`
 * exports the constant but top-level-imports the CLIENT Firebase SDK (the same trap as goalService
 * — doc/guide/panoramica.md § Panoramica and Dashboard Data Isolation).
 */
export async function getPensionContributionsAdmin(userId: string): Promise<PensionContribution[]> {
  const snapshot = await adminDb.collection('pensionContributions').where('userId', '==', userId).get();
  return snapshot.docs.map((doc) => {
    const data = doc.data();
    return {
      id: doc.id,
      ...data,
      date: toDate(data.date),
      createdAt: data.createdAt ? toDate(data.createdAt) : undefined,
    };
  }) as PensionContribution[];
}
