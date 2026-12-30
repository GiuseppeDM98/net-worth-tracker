import { getDoc, getDocs, type DocumentData, type DocumentReference, type DocumentSnapshot, type Query, type QuerySnapshot } from 'firebase/firestore';

/** The server did not answer, and what this browser holds cannot stand for the list. */
export class UnansweredReadError extends Error {
  constructor() {
    super('The server did not answer, and this browser holds no complete copy of the list');
    this.name = 'UnansweredReadError';
  }
}

/** Whether a read failed because nobody answered it, also behind the messages of the services it went through (`cause`). */
export function isUnansweredRead(error: unknown): boolean {
  for (let cause = error; cause instanceof Error; cause = cause.cause) if (cause instanceof UnansweredReadError) return true;
  return false;
}

/**
 * The one door to a list of Firestore, for a page to draw or for a write to go through: what the server did not
 * answer is never passed off as the list (DESIGN.md → The Absence-Has-Three-Names Rule).
 *
 * After about ten seconds without the server `getDocs` resolves from the browser's own copy. On a browser that
 * never read those rows the copy is EMPTY, and a page told an account full of rows that it had none
 * (2026-12-29): refused, always. A copy that holds rows is served, unless `readInParts` — a collection read
 * somewhere by window, by account or by category, whose copy may hold a part of the list and gives no sign of
 * it: after a visit to Cashflow, Analisi compared this year with two months of the last and printed «+212%». A read whose
 * rows are about to be rewritten or counted passes it always, or the write would reach a part of them.
 */
export async function readList<T = DocumentData>(listQuery: Query<T>, { readInParts = false } = {}): Promise<QuerySnapshot<T>> {
  const snapshot = await getDocs(listQuery);
  if (snapshot.metadata?.fromCache && (readInParts || snapshot.docs.length === 0)) throw new UnansweredReadError();
  return snapshot;
}

/**
 * One document, for a page that may already hold it (`answeredOnly`, lib/query/keepHeldList.ts): the browser's own copy,
 * or the SDK giving up offline, is then no answer. With nothing in hand the copy is served, as it always was.
 */
export async function readDocument(ref: DocumentReference, { answeredOnly = false } = {}): Promise<DocumentSnapshot> {
  if (!answeredOnly) return getDoc(ref);
  const snapshot = await getDoc(ref).catch((error: unknown) => {
    if ((error as { code?: unknown } | null)?.code === 'unavailable') throw new UnansweredReadError();
    throw error;
  });
  if (snapshot.metadata?.fromCache) throw new UnansweredReadError();
  return snapshot;
}
