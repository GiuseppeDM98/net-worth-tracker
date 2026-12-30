import { collection, Timestamp } from 'firebase/firestore';
import { db } from '@/lib/firebase/config';
import { readList } from '@/lib/services/readList';
import { authenticatedFetch } from '@/lib/utils/authFetch';
import type { MonthNote } from '@/types/monthNote';

const toDate = (value: unknown): Date | undefined => (value instanceof Timestamp ? value.toDate() : undefined);

/** Every note of the account, removed ones included (the view drops them): one read of `monthNotes/{uid}/months`. */
export async function getMonthNotes(ownerId: string, { answeredOnly = false } = {}): Promise<MonthNote[]> {
  const snapshot = await readList(collection(db, 'monthNotes', ownerId, 'months'), { readInParts: answeredOnly });
  return snapshot.docs.map((doc) => {
    const data = doc.data();
    return { ...(data as MonthNote), writtenAt: toDate(data.writtenAt) ?? new Date(0), editedAt: toDate(data.editedAt), removedAt: toDate(data.removedAt) };
  });
}

/** The dialog stays closed to every other gesture while a write is in flight: a request that never answers must end. */
const WRITE_TIMEOUT_MS = 20_000;

/** A request that got no answer, as the code `describeWriteError` reads. `fetch` throws a bare TypeError with no network. */
function toAnswerless(error: unknown): unknown {
  const authCode = String((error as { code?: unknown } | null)?.code);
  const code =
    error instanceof DOMException && error.name === 'TimeoutError' ? 'deadline-exceeded'
    : error instanceof TypeError || authCode === 'auth/network-request-failed' ? 'unavailable'
    // The token could not be renewed: the session was revoked, and Firebase Auth signs out by itself.
    : ['auth/user-token-expired', 'auth/user-disabled'].includes(authCode) ? 'unauthenticated'
    : null;
  return code ? Object.assign(new Error(`month note: ${code}`), { code }) : error;
}

/** Whether a failed write may have landed all the same: yes, unless it was refused. */
export function mayHaveLanded(error: unknown): boolean {
  const code = (error as { code?: unknown } | null)?.code;
  return !['not-found', 'unauthenticated', 'permission-denied', 'invalid-argument'].includes(String(code));
}

async function send(method: 'PATCH' | 'DELETE' | 'POST', ownerId: string, periodKey: string, body: Record<string, unknown> = {}): Promise<void> {
  const response = await authenticatedFetch(`/api/month-notes/${periodKey}`, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ userId: ownerId, ...body }),
    signal: AbortSignal.timeout(WRITE_TIMEOUT_MS),
  }).catch((error: unknown) => {
    throw toAnswerless(error);
  });
  if (response.ok) return;
  // The status as the code `describeWriteError` reads: the dialog prints WRITE_ERROR_TEXT's sentence, no new words.
  const code =
    response.status === 404 ? 'not-found'
    : response.status === 401 ? 'unauthenticated'
    : response.status === 403 ? 'permission-denied'
    : response.status === 400 ? 'invalid-argument'
    : undefined;
  throw Object.assign(new Error(`month note ${method} failed: ${response.status}`), { code });
}

export const saveMonthNoteEdit = (ownerId: string, periodKey: string, text: string) => send('PATCH', ownerId, periodKey, { text });
export const removeMonthNote = (ownerId: string, periodKey: string) => send('DELETE', ownerId, periodKey);
export const restoreMonthNote = (ownerId: string, periodKey: string) => send('POST', ownerId, periodKey);
