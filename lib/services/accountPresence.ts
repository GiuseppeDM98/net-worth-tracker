/**
 * Which accounts a write is about to move are still there (owner, 2026-12-27).
 *
 * The rules refuse to READ a document that does not exist, so a balance write on a deleted account fails whole, after
 * the row it belongs to was written: a new row stayed with no balance moved, and a row of a deleted account could not
 * be deleted. A list of the owner's assets is readable, so it is asked before anything is written. Loans are assets too.
 * Asked of the SERVER: a cached list can lack a live account, and a delete would then give nothing back to it; offline
 * the read fails and nothing is written.
 */
import { collection, getDocsFromServer, query, where } from 'firebase/firestore';
import { db } from '@/lib/firebase/config';
import { userFacingError } from '@/lib/utils/userFacingError';

export const GONE_ACCOUNT_MESSAGE = 'Il conto scelto non c’è più: scegline un altro.';
export const GONE_LOAN_MESSAGE = 'Il mutuo o prestito scelto non c’è più: scegline un altro, o nessuno.';

/** The ids among `ids` that are not an asset of `ownerId` any more; no read when there is none to ask about. */
export async function goneAccountIds(ownerId: string, ids: ReadonlyArray<string | null | undefined>): Promise<Set<string>> {
  const asked = ids.filter((id): id is string => !!id);
  if (asked.length === 0) return new Set();
  const snapshot = await getDocsFromServer(query(collection(db, 'assets'), where('userId', '==', ownerId)));
  const present = new Set(snapshot.docs.map((doc) => doc.id));
  return new Set(asked.filter((id) => !present.has(id)));
}

/** Refuses, in the product's words, before a row is written on an account that is gone. */
export async function assertAccountsPresent(ownerId: string, ids: ReadonlyArray<string | null | undefined>, message = GONE_ACCOUNT_MESSAGE): Promise<void> {
  if ((await goneAccountIds(ownerId, ids)).size > 0) throw userFacingError(message);
}
