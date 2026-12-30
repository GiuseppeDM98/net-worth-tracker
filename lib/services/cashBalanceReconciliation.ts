/**
 * Cash Balance Reconciliation Service
 *
 * Moves cash balances when expenses are created (an edit and a deletion write their own, with the rows: expenseEditService.ts, expenseDeleteService.ts), always in ONE Firestore
 * transaction per save so a network failure cannot leave half of a transfer written. WHICH
 * rows move an account, and when, is decided by the pure rule in lib/utils/cashSettlement.ts
 * (a linked row moves it on its own date); this module only commits the effects.
 */

import { updateCashAssetBalancesAtomic } from '@/lib/services/assetService';
import { netBalanceEffects, type BalanceEffect } from '@/lib/utils/cashSettlement';

// ─── Types ────────────────────────────────────────────────────────────────────

export interface TransferCreateParams {
  originId?: string;
  destId?: string;
  amount: number;
}

export interface TransferDeleteParams {
  originId?: string;
  destId?: string;
  amount: number;
}

// ─── Reconciliation Functions ─────────────────────────────────────────────────

/**
 * Aggregate per-asset deltas (old and new sides may share an account), drop the
 * ones that cancel out, and commit the rest in a single Firestore transaction.
 * Returns true if any balance was written.
 */
async function commitNetDeltas(entries: Array<[id: string | undefined, delta: number]>): Promise<boolean> {
  const deltas = new Map<string, number>();
  for (const [id, delta] of entries) {
    if (!id) continue;
    deltas.set(id, (deltas.get(id) ?? 0) + delta);
  }

  const updates = Array.from(deltas.entries())
    .filter(([, signedDelta]) => Math.abs(signedDelta) > 0.001)
    .map(([assetId, signedDelta]) => ({ assetId, signedDelta }));
  if (updates.length === 0) return false;

  await updateCashAssetBalancesAtomic(updates);
  return true;
}

/**
 * Apply cash balance changes when creating a transfer.
 * Origin debit and destination credit execute atomically.
 */
export async function reconcileTransferCreate(params: TransferCreateParams): Promise<boolean> {
  const { originId, destId, amount } = params;

  const updates: { assetId: string; signedDelta: number }[] = [];
  if (originId) updates.push({ assetId: originId, signedDelta: -amount });
  if (destId) updates.push({ assetId: destId, signedDelta: amount });

  if (updates.length === 0) return false;

  await updateCashAssetBalancesAtomic(updates);
  return true;
}

/**
 * Apply a list of balance effects (lib/utils/cashSettlement.ts) in ONE transaction, netted per
 * account. For a write that moves accounts apart from its row (a creation, a contribution's edit; not the edit nor the deletion of a row): the effects already say
 * which rows move now and which wait for their date. Returns true if any balance was written.
 */
export async function applyBalanceEffects(effects: BalanceEffect[]): Promise<boolean> {
  return commitNetDeltas(netBalanceEffects(effects).map(({ assetId, delta }) => [assetId, delta]));
}

/**
 * Reverse cash balance changes when deleting a transfer.
 * Origin credit and destination debit execute atomically.
 */
export async function reconcileTransferDelete(params: TransferDeleteParams): Promise<boolean> {
  const { originId, destId, amount } = params;

  const updates: { assetId: string; signedDelta: number }[] = [];
  if (originId) updates.push({ assetId: originId, signedDelta: +amount });
  if (destId) updates.push({ assetId: destId, signedDelta: -amount });

  if (updates.length === 0) return false;

  await updateCashAssetBalancesAtomic(updates);
  return true;
}
