/**
 * The read of the `pensionContributions` collection, apart from its writes
 * (`pensionContributionService.ts`): Rendimenti, Storico, Andamento and the PDF read it and never write.
 *
 * QUERY SHAPE — no composite index. Equality filters only (`userId`, optionally `assetId`) with NO
 * `orderBy`; the ordering is applied in memory. A profile records ~12–24 contributions a year, so
 * sorting client-side is free, and it keeps `firestore.indexes.json` untouched. Same reasoning as
 * `getAssetTransactions` / `getUserSnapshotsAdmin`.
 */

import { collection, query, where } from 'firebase/firestore';
import { db } from '@/lib/firebase/config';
import { readList } from '@/lib/services/readList';
import { toDate } from '@/lib/utils/dateHelpers';
import type { ContributionSource, PensionContribution } from '@/types/pension';

export const PENSION_CONTRIBUTIONS_COLLECTION = 'pensionContributions';

/** Convert a Firestore contribution doc into the domain shape (Timestamp → Date at the boundary). */
export function docToPensionContribution(id: string, data: Record<string, unknown>): PensionContribution {
  return {
    id,
    userId: data.userId as string,
    assetId: data.assetId as string,
    source: data.source as ContributionSource,
    amount: data.amount as number,
    date: toDate(data.date as never),
    taxYear: data.taxYear as number,
    deductible: data.deductible as boolean,
    notes: data.notes as string | undefined,
    linkedExpenseId: data.linkedExpenseId as string | undefined,
    sourceCashAssetId: data.sourceCashAssetId as string | undefined,
    alreadyInValue: data.alreadyInValue as boolean | undefined,
    createdAt: toDate(data.createdAt as never),
  };
}

/**
 * All pension contributions for an owner, newest first, optionally scoped to one fund asset.
 *
 * Sorting happens in memory (see the module note on the query shape). Ties on `date` fall back to
 * `createdAt` so two contributions entered for the same day keep a stable, insertion-ordered display.
 */
export async function getPensionContributions(
  ownerId: string,
  assetId?: string
): Promise<PensionContribution[]> {
  const constraints = [where('userId', '==', ownerId)];
  if (assetId) constraints.push(where('assetId', '==', assetId));

  const snapshot = await readList(
    query(collection(db, PENSION_CONTRIBUTIONS_COLLECTION), ...constraints),
    { readInParts: true }
  );

  return snapshot.docs
    .map((snap) => docToPensionContribution(snap.id, snap.data() as Record<string, unknown>))
    .sort(
      (a, b) => b.date.getTime() - a.date.getTime() || b.createdAt.getTime() - a.createdAt.getTime()
    );
}
