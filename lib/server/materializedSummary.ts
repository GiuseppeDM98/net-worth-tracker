import { after } from 'next/server';
import { adminDb } from '@/lib/firebase/admin';
import type { PageSummaryKind } from '@/lib/services/pageSummaryKinds';
import { getItalyDateIso, toDate } from '@/lib/utils/dateHelpers';

/**
 * A page summary: what the server computes for a page's first screen and keeps in one document per
 * owner, whatever the page (`PageSummaryKind`). This module owns when a stored one may be served, how a
 * recomputed one is written and how a mutation marks them all stale; what a payload holds is each
 * page's service (doc/guide/panoramica.md § The materialized summary).
 */

type StoredDate = FirebaseFirestore.Timestamp | Date | string;

export interface StoredPageSummary<Payload> {
  userId: string;
  payload: Payload;
  updatedAt: StoredDate;
  computedAt: StoredDate;
  sourceVersion: number;
  invalidatedAt?: StoredDate | null;
  lastInvalidationReason?: string | null;
  debug?: Record<string, number>;
}

export function normalizeSummaryDate(value: unknown): Date {
  return toDate(value as Parameters<typeof toDate>[0]);
}

/**
 * Whether the stored summary must be recomputed at `now`: no payload, another source version, an
 * invalidation since it was computed, computed on an earlier Italian day, or older than the kind's TTL.
 *
 * The day test is the one no invalidation can replace: the payload reads «today» (which month is
 * current and previous, the month-end projection, what is still scheduled), and nothing writes
 * when midnight passes — a summary computed at 23:50 is yesterday's at 00:10.
 */
export function isPageSummaryStale(summary: StoredPageSummary<unknown>, kind: PageSummaryKind, now: Date): boolean {
  if (!summary.payload || !summary.computedAt) return true;
  if (summary.sourceVersion !== kind.sourceVersion) return true;
  if (summary.invalidatedAt) return true;
  const computedAt = normalizeSummaryDate(summary.computedAt);
  if (getItalyDateIso(computedAt) !== getItalyDateIso(now)) return true;
  return now.getTime() - computedAt.getTime() > kind.ttlMs;
}

/** The stored summary and the write time of the read that found it (the precondition of the rewrite). */
export async function readPageSummary<Payload>(
  kind: PageSummaryKind,
  userId: string
): Promise<{ summary: StoredPageSummary<Payload> | null; readUpdateTime: FirebaseFirestore.Timestamp | null }> {
  const doc = await adminDb.collection(kind.collection).doc(userId).get();
  if (!doc.exists) return { summary: null, readUpdateTime: null };
  return {
    summary: (doc.data() as StoredPageSummary<Payload> | undefined) ?? null,
    readUpdateTime: doc.updateTime ?? null,
  };
}

/** gRPC codes of a precondition the summary write lost: something wrote the document after our read. */
const LOST_WRITE_RACE_CODES = new Set([6 /* ALREADY_EXISTS */, 9 /* FAILED_PRECONDITION */]);

/**
 * Persists the recomputed summary AFTER the response is sent (`after()` keeps the function alive until
 * the write settles), so the write is no longer part of the wait.
 *
 * Only if nothing touched the document since the read that found it stale: an invalidation landing
 * while we were reading would otherwise be overwritten by `invalidatedAt: null`, and with a summary
 * fresh for the whole day that would hide the mutation for hours. `lastUpdateTime` (an existing
 * document) and `create` (a missing one) make Firestore refuse the write in that case; the next read
 * then recomputes.
 */
export function persistPageSummaryAfterResponse<Payload>(
  kind: PageSummaryKind,
  userId: string,
  summaryDoc: StoredPageSummary<Payload>,
  readUpdateTime: FirebaseFirestore.Timestamp | null
): void {
  after(async () => {
    const summaryRef = adminDb.collection(kind.collection).doc(userId);
    try {
      if (readUpdateTime) {
        await summaryRef.update({ ...summaryDoc }, { lastUpdateTime: readUpdateTime });
      } else {
        await summaryRef.create(summaryDoc);
      }
    } catch (error) {
      const code = (error as { code?: unknown } | null)?.code;
      if (typeof code === 'number' && LOST_WRITE_RACE_CODES.has(code)) {
        console.info(`[${kind.label}] Summary changed during the recompute, not persisted:`, userId);
        return;
      }
      console.warn(`[${kind.label}] Failed to persist materialized summary:`, error);
    }
  });
}

/** Marks every page summary of the owner stale. Never throws: a failed mark is logged, the write stands. */
export async function markPageSummariesStale(
  kinds: readonly PageSummaryKind[],
  userId: string,
  reason: string
): Promise<void> {
  await Promise.all(
    kinds.map(async (kind) => {
      try {
        await adminDb
          .collection(kind.collection)
          .doc(userId)
          .set(
            { userId, sourceVersion: kind.sourceVersion, invalidatedAt: new Date(), lastInvalidationReason: reason },
            { merge: true }
          );
      } catch (error) {
        console.warn(`[${kind.label}] Failed to mark summary stale:`, error);
      }
    })
  );
}
