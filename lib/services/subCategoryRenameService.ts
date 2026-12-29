/**
 * Sub-category rename — commits the plan of lib/utils/subCategoryRename.ts: the instruments filed under
 * a sub-category's old name take the new one, after «Salva» has written the targets (2026-12-07).
 *
 * Client SDK: every document is the owner's (`firestore.rules`), read with the `userId` the rules need
 * and from the SERVER — the list in React Query's cache may be the restored one, and a rename decided
 * on a stale `subCategory` would write over a classification changed since. One batch (chunked under
 * Firestore's 500 operations): an account's instruments are tens, and a half-applied rename would
 * leave one sleeve under two names.
 *
 * Only `subCategory` and `composition` are written, with `updatedAt`: nothing the ledger derives.
 * The server-owned page summaries are marked stale here; the caller invalidates the client queries.
 */

import { collection, doc, getDocsFromServer, query, where, writeBatch } from 'firebase/firestore';
import { db } from '@/lib/firebase/config';
import { invalidateDashboardOverviewSummary } from '@/lib/services/dashboardOverviewInvalidation';
import { planSubCategoryRename, type SubCategoryRename, type SubCategoryRenamePatch } from '@/lib/utils/subCategoryRename';
import type { Asset } from '@/types/assets';

const ASSETS_COLLECTION = 'assets';
const WRITES_PER_BATCH = 450;

/**
 * Write the sub-categories `plan` decides on the owner's instruments AS THE SERVER HOLDS THEM.
 *
 * The plan is a pure function of that reading: Impostazioni's rename (`planSubCategoryRename`) and the legs
 * the Consulente's «Applica» names (`planLegNames`, 2026-12-07). A plan that throws writes nothing.
 * `reason` marks the page summaries stale.
 *
 * @returns how many instruments were written (0 when the plan has no patch: nothing is written)
 */
export async function applyAssetSubCategoryPatches(ownerId: string, plan: (assets: Asset[]) => SubCategoryRenamePatch[], reason: string): Promise<number> {
  const snapshot = await getDocsFromServer(query(collection(db, ASSETS_COLLECTION), where('userId', '==', ownerId)));
  const assets = snapshot.docs.map((document) => ({ ...(document.data() as Omit<Asset, 'id'>), id: document.id }));
  const patches = plan(assets);
  if (patches.length === 0) return 0;

  const updatedAt = new Date();
  try {
    for (let start = 0; start < patches.length; start += WRITES_PER_BATCH) {
      const batch = writeBatch(db);
      for (const { assetId, ...fields } of patches.slice(start, start + WRITES_PER_BATCH)) {
        batch.update(doc(db, ASSETS_COLLECTION, assetId), { ...fields, updatedAt });
      }
      await batch.commit();
    }
  } finally {
    // Also when a later batch fails: the earlier ones are already in the pages' figures.
    await invalidateDashboardOverviewSummary(ownerId, reason);
  }
  return patches.length;
}

/**
 * Move the owner's instruments from each renamed sub-category to its new name.
 *
 * @returns how many instruments were written (0 when none carried an old name: nothing is written)
 */
export async function applySubCategoryRenames(ownerId: string, renames: readonly SubCategoryRename[]): Promise<number> {
  if (renames.length === 0) return 0;
  return applyAssetSubCategoryPatches(ownerId, (assets) => planSubCategoryRename(assets, renames), 'sub_category_renamed');
}
