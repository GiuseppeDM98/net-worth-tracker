/**
 * Balances moved by a sum decided BEFORE the transaction: a new row, a new contribution, a value moved by hand.
 *
 * Firestore's client repeats a transaction whose answer was lost, and cannot tell it from one that was refused: a sum
 * added to a balance would be added twice (2026-12-30). A repetition therefore asks first whether the write is already
 * there: a new row or a new contribution by its own document (`isWritten`), a move no document tells by the instant of
 * the save left on the accounts (`newStamp`, `hasLanded`) — which another write on the same accounts, in those seconds,
 * would cover. An edit and a deletion need neither: they work out the sum from the rows they read again.
 */
import { doc, runTransaction, Timestamp, type DocumentData, type DocumentReference, type Transaction } from 'firebase/firestore';
import { db } from '@/lib/firebase/config';
import { invalidateDashboardOverviewSummary } from '@/lib/services/dashboardOverviewInvalidation';
import { readStillThere } from '@/lib/services/readStillThere';
import { userFacingError } from '@/lib/utils/userFacingError';
import { netBalanceEffects, type BalanceEffect } from '@/lib/utils/cashSettlement';
import { roundToCents } from '@/lib/utils/cents';

const ASSETS_COLLECTION = 'assets';

/** The instant of one save, told apart from any other by its microseconds: two saves can fall in the same millisecond. */
function newStamp(): Timestamp {
  const now = Date.now();
  return new Timestamp(Math.floor(now / 1000), (now % 1000) * 1e6 + Math.floor(Math.random() * 1000) * 1000);
}

/** The accounts, funds and loans as the transaction reads them. The rules refuse the read of one that is gone: the caller leaves it out (accountPresence.ts). */
export async function readAssetsIn(tx: Transaction, ids: Iterable<string>): Promise<Map<string, DocumentData>> {
  const snapshots = await Promise.all([...new Set(ids)].map((id) => tx.get(doc(db, ASSETS_COLLECTION, id))));
  return new Map(snapshots.flatMap((snapshot) => (snapshot.exists() ? [[snapshot.id, snapshot.data()] as const] : [])));
}

/** The document of this very save is on the server: its answer was lost, and the client is running the transaction again. */
export async function isWritten(ref: DocumentReference, ownerId: string): Promise<boolean> {
  return (await readStillThere(ref.parent.id, ownerId, [ref.id])).length > 0;
}

const ANSWER_LOST_MESSAGE = 'La connessione è caduta mentre salvavo: guarda se la registrazione c’è già, prima di riprovare.';

/** A new document whose write got no answer to the end may be there all the same: pressing again would write a second one. */
export async function unlessAnswerLost<T>(write: Promise<T>): Promise<T> {
  try {
    return await write;
  } catch (error) {
    const { code } = (error ?? {}) as { code?: unknown };
    throw code === 'unavailable' || code === 'deadline-exceeded' ? userFacingError(ANSWER_LOST_MESSAGE) : error;
  }
}

/** The same for a write that no document tells: the accounts carry its instant. */
function hasLanded(assets: ReadonlyMap<string, DocumentData>, stamp: Timestamp): boolean {
  return [...assets.values()].some(({ updatedAt }) => updatedAt?.seconds === stamp.seconds && updatedAt?.nanoseconds === stamp.nanoseconds);
}

/** Adds each effect to its account. One write per account: the effects come netted (`netBalanceEffects`). */
export function writeBalances(tx: Transaction, assets: ReadonlyMap<string, DocumentData>, effects: readonly BalanceEffect[], updatedAt: Date | Timestamp): void {
  for (const { assetId, delta } of effects) {
    const asset = assets.get(assetId);
    if (asset) tx.update(doc(db, ASSETS_COLLECTION, assetId), { quantity: roundToCents((asset.quantity as number) + delta), updatedAt });
  }
}

/**
 * Moves the given balances alone, in one transaction: what no row says (lib/services/realEstateOperationService.ts — a
 * house revalued, a mortgage's excess, a loan paid off with a sale).
 */
export async function moveBalances(deltas: readonly { assetId: string; signedDelta: number }[]): Promise<void> {
  const effects = netBalanceEffects(deltas.map(({ assetId, signedDelta }) => ({ assetId, delta: signedDelta })));
  if (effects.length === 0) return;
  const stamp = newStamp();
  let userId: string | undefined;
  try {
    await runTransaction(db, async (tx) => {
      const assets = await readAssetsIn(tx, effects.map(({ assetId }) => assetId));
      userId = [...assets.values()][0]?.userId as string | undefined;
      if (!hasLanded(assets, stamp)) writeBalances(tx, assets, effects, stamp);
    });
  } finally {
    // Also when it fails: the answer may have been lost, not the write.
    if (userId) await invalidateDashboardOverviewSummary(userId, 'asset_balances_moved');
  }
}
