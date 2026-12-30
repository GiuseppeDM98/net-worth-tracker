/**
 * Documents as the server holds them NOW, the ones already gone left out. Read before a balance is given back: what is on
 * screen can have been edited or deleted in another window, its balance with it (2026-12-29).
 *
 * One document at a time: the rules refuse a read of a document that is not there, and a query on the ids with it. A
 * refusal means «gone» only while the account can still be read; an access taken away is a failure, not a deletion.
 *
 * A module apart from the readers of the pages: only the writes that give a balance back load it.
 */
import { collection, doc, getDocFromServer, getDocsFromServer, limit, query, where, type DocumentSnapshot } from 'firebase/firestore';
import { db } from '@/lib/firebase/config';
import { expenseFromSnapshot } from '@/lib/services/expenseService';
import type { Expense } from '@/types/expenses';

export const isRefused = (error: unknown): boolean => (error as { code?: unknown } | null)?.code === 'permission-denied';

export async function readStillThere(collectionName: string, userId: string, ids: readonly string[]): Promise<DocumentSnapshot[]> {
  const snapshots = await Promise.all(
    ids.map((id) =>
      getDocFromServer(doc(db, collectionName, id)).catch((error: unknown) => {
        if (isRefused(error)) return null;
        throw error;
      })
    )
  );
  if (snapshots.includes(null)) await getDocsFromServer(query(collection(db, collectionName), where('userId', '==', userId), limit(1)));
  return snapshots.filter((snapshot): snapshot is DocumentSnapshot => !!snapshot?.exists());
}

/**
 * The given rows as the server holds them NOW, the ones already gone left out. Read before a balance is given back: a
 * list on screen can show a row that another window has deleted, and giving back what it had applied again took the
 * account further off at every press (2026-12-29); one edited since gives back what it holds, not what was on screen.
 */
export async function readRowsStillThere(userId: string, rows: ReadonlyArray<{ id: string }>): Promise<Expense[]> {
  return (await readStillThere('expenses', userId, rows.map((row) => row.id))).map(expenseFromSnapshot);
}

/** Said when a row being edited was deleted in another window: nothing is written, no balance moves. */
export const GONE_ROW_MESSAGE = 'La voce non c’è più: è stata eliminata da un’altra finestra.';
