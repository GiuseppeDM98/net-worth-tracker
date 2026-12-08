import 'server-only';
import { adminDb } from '@/lib/firebase/admin';
import { removeUndefinedDeep } from '@/lib/utils/firestoreData';
import { mapAllocationAdviceData } from '@/lib/utils/allocationAdviceDocument';
import type { AllocationAdviceDocument } from '@/types/allocationAdvice';

/**
 * The Consulente's ONE document per account, `allocationAdvice/{userId}` (2026-10-20):
 * written with the Admin SDK only — here by the run and the «applied» route; deleted whole, with its
 * archive, by the ops scripts `consulente:reset` and `mirror:remove` (2026-11-08) —; read by the client
 * through `lib/services/allocationAdviceService.ts` under the rules (`read: canAccess`,
 * `write: false`). Dates travel as Timestamps and come back as Dates field by field
 * (`mapAllocationAdviceData`), never through JSON (AGENTS.md § Caching).
 *
 * The archive `allocationAdvice/{userId}/history/{createdAt ISO}` (2026-11-08): the document a
 * new path replaces, copied whole when it has a report, before the new one is written. Admin
 * only, both ways (`rules: read, write: false`): the Consulente reads the last
 * `ALLOCATION_ADVICE_HISTORY_LIMIT` for the interview and the strategy; no page shows it yet.
 *
 * The path's context `allocationAdvice/{userId}/work/context` (2026-12-08): the text both halves of the
 * strategy read, written once by the diagnosis and kept for the path's life — the proposal, a «Riprova», the
 * supervisor and its correction read the bytes the diagnosis read. Admin only: no rule names it, so the
 * rules' closing `match /{document=**}` refuses every client. Off the main document on purpose — the page
 * reads that one, and the context is the whole portfolio in words. The ops scripts' `recursiveDelete` takes it.
 * It carries the path it belongs to (`pathCreatedAt`, the document's `createdAt`): one document per account, so a
 * save that failed leaves the context of the path BEFORE in its place, and the reader must be able to tell.
 */

const COLLECTION = 'allocationAdvice';
const HISTORY = 'history';
const WORK = 'work';
const CONTEXT_DOC = 'context';

export async function getAllocationAdviceAdmin(userId: string): Promise<AllocationAdviceDocument | null> {
  const snap = await adminDb.collection(COLLECTION).doc(userId).get();
  if (!snap.exists) return null;
  const data = snap.data();
  return data ? mapAllocationAdviceData(userId, data) : null;
}

/** Writes the path's context, replacing the one of the path before. */
export async function saveAdviceContextAdmin(userId: string, text: string, pathCreatedAt: Date): Promise<void> {
  await adminDb.collection(COLLECTION).doc(userId).collection(WORK).doc(CONTEXT_DOC).set({ text, pathCreatedAt, savedAt: new Date() });
}

/**
 * The saved context with the path it was written for; null when there is none (a path of before 2026-12-08).
 * The caller compares `pathCreatedAt` with its document: the text may be the one of the path before.
 */
export async function readAdviceContextAdmin(userId: string): Promise<{ text: string; pathCreatedAt: Date | null } | null> {
  const snap = await adminDb.collection(COLLECTION).doc(userId).collection(WORK).doc(CONTEXT_DOC).get();
  const data = snap.exists ? snap.data() : undefined;
  const text = data?.text;
  if (typeof text !== 'string' || text === '') return null;
  const at: unknown = data?.pathCreatedAt;
  const pathCreatedAt = at instanceof Date ? at : at && typeof (at as { toDate?: unknown }).toDate === 'function' ? (at as { toDate: () => Date }).toDate() : null;
  return { text, pathCreatedAt };
}

/** Replaces the document whole — a run starts from its answers and nothing of the last run survives. */
export async function setAllocationAdviceAdmin(document: AllocationAdviceDocument): Promise<void> {
  await adminDb
    .collection(COLLECTION)
    .doc(document.userId)
    .set(removeUndefinedDeep({ ...document, updatedAt: new Date() }));
}

/** Copies a finished document into the archive, keyed by its creation instant: the same path archived twice overwrites itself. */
export async function archiveAllocationAdviceAdmin(document: AllocationAdviceDocument): Promise<void> {
  await adminDb
    .collection(COLLECTION)
    .doc(document.userId)
    .collection(HISTORY)
    .doc(document.createdAt.toISOString())
    .set(removeUndefinedDeep({ ...document, archivedAt: new Date() }));
}

/** The archived paths, the most recent first, at most `limit`. */
export async function listAllocationAdviceHistoryAdmin(userId: string, limit: number): Promise<AllocationAdviceDocument[]> {
  const snap = await adminDb.collection(COLLECTION).doc(userId).collection(HISTORY).orderBy('createdAt', 'desc').limit(limit).get();
  return snap.docs.map((doc) => mapAllocationAdviceData(userId, doc.data()));
}

/**
 * Replaces the fields present in `patch` on the document, each WHOLE; the others stay. `update`, not a
 * merging `set` (2026-12-08): a merge goes field by field inside a map, so a report rewritten without an
 * optional field of its proposal (the outflows a revision removed) kept the old one in the store while the
 * run's own copy had lost it. Every caller writes whole parts — a stage's result, a status object — after
 * the document exists. `keepUpdatedAt` (the operating plan, 2026-11-19; the supervisor, 2026-12-08) skips the
 * `updatedAt` stamp: the page compares it to «Rifai il percorso» and to the browser's draft, and a plan
 * landing late must not bring a hidden report back.
 *
 * The document is one per ACCOUNT, and a path may be replaced while a request of the one before is still working
 * (2026-12-08: a stream that drops leaves the server going, «Ricomincia» is always on the page). `pathCreatedAt`
 * names the path the write belongs to and `onlyIf` what must still hold on the document as the store has it —
 * both read in ONE transaction with the write. Resolves false, writing nothing, when the document is gone, is
 * another path's, or `onlyIf` says no: the caller stops there, and nothing of a path lands on another.
 */
export async function patchAllocationAdviceAdmin(
  userId: string,
  patch: Partial<AllocationAdviceDocument>,
  options: { keepUpdatedAt?: boolean; pathCreatedAt?: Date; onlyIf?: (live: AllocationAdviceDocument) => boolean } = {}
): Promise<boolean> {
  const ref = adminDb.collection(COLLECTION).doc(userId);
  const data = removeUndefinedDeep(options.keepUpdatedAt ? { ...patch } : { ...patch, updatedAt: new Date() });
  const { pathCreatedAt, onlyIf } = options;
  if (!pathCreatedAt && !onlyIf) {
    await ref.update(data);
    return true;
  }
  return adminDb.runTransaction(async (transaction) => {
    const snap = await transaction.get(ref);
    const stored = snap.exists ? snap.data() : undefined;
    if (!stored) return false;
    const live = mapAllocationAdviceData(userId, stored);
    if (pathCreatedAt && live.createdAt.getTime() !== pathCreatedAt.getTime()) return false;
    if (onlyIf && !onlyIf(live)) return false;
    transaction.update(ref, data);
    return true;
  });
}
