/**
 * Client read of the daily archive the snapshot route writes to
 * dailySnapshots/{userId}/months/{YYYY-MM} (lib/server/dailySnapshotStore.ts).
 *
 * A month is one `getDoc` by its key rather than a query, as `getBudgetHistory` does: the documents have
 * deterministic ids, and a month never written must read as «absent», not as a permission error —
 * the rule reads the uid from the path, never from `resource.data`.
 */

import { collection, doc, documentId, getDoc, limit, orderBy, query, type DocumentSnapshot } from 'firebase/firestore';
import { db } from '@/lib/firebase/config';
import { readList } from '@/lib/services/readList';
import {
  DAILY_SNAPSHOTS_COLLECTION,
  DAILY_SNAPSHOTS_SUBCOLLECTION,
  type DailySnapshotMonth,
} from '@/lib/utils/dailySnapshot';

function readMonth(userId: string, monthKey: string): Promise<DocumentSnapshot> {
  return getDoc(doc(db, DAILY_SNAPSHOTS_COLLECTION, userId, DAILY_SNAPSHOTS_SUBCOLLECTION, monthKey));
}

/** `updatedAt`, the document's only Timestamp, is dropped: the rows carry their own instant. */
function toMonth(snap: DocumentSnapshot): DailySnapshotMonth | null {
  if (!snap.exists()) return null;
  const data = snap.data();
  return { userId: data.userId, month: data.month, days: data.days ?? {} };
}

/**
 * The key of the archive's first month, or null when nothing was ever written: where a read of the whole archive
 * starts, so that no month before it is asked for. The ids are `YYYY-MM`, so their order is the calendar's. The browser's
 * own copy is refused (`readInParts`): it holds the months some page read, and its first would pass for the archive's.
 */
export async function getFirstDailySnapshotMonth(userId: string): Promise<string | null> {
  const months = collection(db, DAILY_SNAPSHOTS_COLLECTION, userId, DAILY_SNAPSHOTS_SUBCOLLECTION);
  const first = await readList(query(months, orderBy(documentId()), limit(1)), { readInParts: true });
  return first.docs[0]?.id ?? null;
}

/** One month, or null when it was never written. */
export async function getDailySnapshotMonth(userId: string, monthKey: string): Promise<DailySnapshotMonth | null> {
  return toMonth(await readMonth(userId, monthKey));
}
