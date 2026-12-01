/**
 * The ledger's meta document, read alone: the Assistente's register reads (`RegisterRefsContext`)
 * need it in their first load, and `assetTransactionService` would bring the replay with it.
 * Re-exported by `assetTransactionService`.
 */
import { doc, getDoc } from 'firebase/firestore';
import { db } from '@/lib/firebase/config';
import { toDate } from '@/lib/utils/dateHelpers';
import { ASSET_TRANSACTIONS_META_COLLECTION, type AssetTransactionsMeta } from '@/types/assetTransactions';

/** The per-user ledger metadata doc, or null when migration has not run yet. */
export async function getAssetLedgerMeta(ownerId: string): Promise<AssetTransactionsMeta | null> {
  const snapshot = await getDoc(doc(db, ASSET_TRANSACTIONS_META_COLLECTION, ownerId));
  if (!snapshot.exists()) return null;

  const data = snapshot.data() as Record<string, unknown>;
  return {
    userId: data.userId as string,
    migratedAt: toDate(data.migratedAt as never),
    baselineDate: toDate(data.baselineDate as never),
    migratedAssetCount: data.migratedAssetCount as number,
    averageCostEurBackfilledAt:
      data.averageCostEurBackfilledAt !== undefined ? toDate(data.averageCostEurBackfilledAt as never) : undefined,
    averageCostEurFeeFreeAt:
      data.averageCostEurFeeFreeAt !== undefined ? toDate(data.averageCostEurFeeFreeAt as never) : undefined,
    createdAt: toDate(data.createdAt as never),
    updatedAt: toDate(data.updatedAt as never),
  };
}
