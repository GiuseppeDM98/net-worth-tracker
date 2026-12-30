/**
 * The deletion of cashflow rows with everything they give back — the balances of their accounts, the debt of their loans —
 * in ONE Firestore transaction (2026-12-29).
 *
 * The balances used to be given back first and the rows deleted after: a tab closed or a network lost in between left the
 * rows in place, and the next attempt gave the money back AGAIN; so did two windows deleting the same row in the same
 * instant. Written together, a refused deletion has changed nothing, and the second of two windows finds nothing to do.
 *
 * What is given back is what each row holds inside the transaction. A row's fee goes with it (lib/utils/expenseFee.ts); a
 * fee deleted alone is unlinked from its row. The transfer of a pension contribution leaves alone a fund whose value is
 * the statement's (lib/services/contributionTransfers.ts). A row waiting for its date moved nothing and gives nothing back, and an
 * account or a loan deleted since gets nothing (lib/services/accountPresence.ts).
 */
import { deleteField, doc, runTransaction, type DocumentData, type DocumentSnapshot } from 'firebase/firestore';
import { db } from '@/lib/firebase/config';
import { goneAccountIds } from '@/lib/services/accountPresence';
import { readAssetsIn } from '@/lib/services/balanceMoves';
import { contributionsOfTransfers, keepsFundValue, readContributionsIn } from '@/lib/services/contributionTransfers';
import { invalidateDashboardOverviewSummary } from '@/lib/services/dashboardOverviewInvalidation';
import { debtGiveBackWrites } from '@/lib/services/debtRepaymentService';
import { expenseFromSnapshot, getFeesOf } from '@/lib/services/expenseService';
import { readRowsStillThere } from '@/lib/services/readStillThere';
import { MovedOnError, startingOver } from '@/lib/services/startingOver';
import { appliedBalanceEffectsOf, netBalanceEffects, reverseBalanceEffects, type BalanceEffect } from '@/lib/utils/cashSettlement';
import { roundToCents } from '@/lib/utils/cents';
import { debtGivenBackBy } from '@/lib/utils/mortgageRepayment';
import type { Expense } from '@/types/expenses';

const EXPENSES_COLLECTION = 'expenses';
const ASSETS_COLLECTION = 'assets';

/**
 * Rows per transaction, each with its fee: up to twice as many documents, under Firestore's 500 operations with the
 * accounts. A longer series is several transactions, each whole: one refused leaves the rows it had, and the account
 * where those rows say.
 */
const ROWS_PER_TRANSACTION = 200;

/** A document of another collection that goes with the rows: a pension contribution with its transfer. */
export interface DeletedRecord {
  collection: string;
  id: string;
  /** What the record and its rows have moved, on what the transaction holds; it replaces the rows' own effects. */
  movedBy: (record: DocumentSnapshot, rows: Expense[], assets: ReadonlyMap<string, DocumentData>) => BalanceEffect[];
  /** The accounts `movedBy` can name beside the rows' own: it finds them in `assets`, but for the ones gone. */
  assetIds: string[];
}

/**
 * Delete the rows — one, or a whole series — and give back what they moved. One already gone gave everything back where it
 * was deleted: it is left out.
 */
export async function deleteRowsGivingBack(ownerId: string, rows: ReadonlyArray<Pick<Expense, 'id'>>): Promise<void> {
  try {
    for (let start = 0; start < rows.length; start += ROWS_PER_TRANSACTION) {
      const chunk = rows.slice(start, start + ROWS_PER_TRANSACTION);
      await startingOver(() => deleteOnce(ownerId, chunk));
    }
  } finally {
    // Also when a later transaction fails: the earlier ones are already in the pages' figures.
    await invalidateDashboardOverviewSummary(ownerId, 'expense_deleted');
  }
}

/** One transaction: the rows still there, their fees and, when there is one, the record they belong to. */
export async function deleteOnce(ownerId: string, asked: ReadonlyArray<Pick<Expense, 'id'>>, record?: DeletedRecord): Promise<void> {
  const found = await readRowsStillThere(ownerId, asked);
  if (found.length === 0 && !record) return;
  const askedIds = new Set(found.map((row) => row.id));
  const rows = [...found, ...(await getFeesOf(ownerId, found)).filter((fee) => !askedIds.has(fee.id))];
  const ids = new Set(rows.map((row) => row.id));
  const parentIds = [...new Set(rows.flatMap((row) => (row.feeOfTransferId && !ids.has(row.feeOfTransferId) ? [row.feeOfTransferId] : [])))];
  // Only a row that points at what is deleted is unlinked: one with two fees keeps the other.
  const parents = (await readRowsStillThere(ownerId, parentIds.map((id) => ({ id })))).filter((parent) => ids.has(String(parent.transferFeeExpenseId)));
  // The record is a contribution itself, and says what its transfer moved.
  const contributions = record ? [] : await contributionsOfTransfers(ownerId, rows);
  const fundIds = [...contributions.map(({ assetId }) => assetId), ...(record?.assetIds ?? [])];
  const gone = await goneAccountIds(ownerId, [...rows.flatMap((row) => [row.linkedCashAssetId, row.transferCashAssetId, row.debtAssetId]), ...fundIds]);

  await runTransaction(db, async (tx) => {
    // ALL reads before ANY write (Firestore transactions).
    const held = await Promise.all(rows.map(async (row) => expenseFromSnapshot(await tx.get(doc(db, EXPENSES_COLLECTION, row.id)))));
    // A row that took a fee, or lost it, since it was read: the fee has to be read too.
    if (held.some((row, index) => row.transferFeeExpenseId !== rows[index].transferFeeExpenseId)) throw new MovedOnError();
    for (const parent of parents) await tx.get(doc(db, EXPENSES_COLLECTION, parent.id));
    const recordRef = record && doc(db, record.collection, record.id);
    const recordHeld = recordRef && (await tx.get(recordRef));

    const contributionsHeld = await readContributionsIn(tx, contributions);
    const assets = await readAssetsIn(tx, fundIds.filter((id) => !gone.has(id)));

    const movedByRow = (row: Expense): BalanceEffect[] => {
      const contribution = contributionsHeld.find(({ linkedExpenseId }) => linkedExpenseId === row.id);
      const moved = appliedBalanceEffectsOf(row);
      return contribution && keepsFundValue(contribution, assets, row) ? moved.filter(({ assetId }) => assetId !== contribution.assetId) : moved;
    };
    const moved = record && recordHeld ? record.movedBy(recordHeld, held, assets) : held.flatMap(movedByRow);
    const effects = netBalanceEffects(reverseBalanceEffects(moved)).filter((effect) => !gone.has(effect.assetId));
    const givenBack = new Map([...debtGivenBackBy(held)].filter(([assetId]) => !gone.has(assetId)));

    const others = [...effects.map((effect) => effect.assetId), ...givenBack.keys()].filter((id) => !assets.has(id));
    for (const [id, data] of await readAssetsIn(tx, others)) assets.set(id, data);

    for (const { assetId, delta } of effects) {
      const asset = assets.get(assetId);
      if (asset) tx.update(doc(db, ASSETS_COLLECTION, assetId), { quantity: roundToCents((asset.quantity as number) + delta), updatedAt: new Date() });
    }
    for (const { assetId, update } of debtGiveBackWrites(givenBack, assets)) tx.update(doc(db, ASSETS_COLLECTION, assetId), update);
    for (const row of held) tx.delete(doc(db, EXPENSES_COLLECTION, row.id));
    for (const parent of parents) tx.update(doc(db, EXPENSES_COLLECTION, parent.id), { transferFeeExpenseId: deleteField(), updatedAt: new Date() });
    if (recordRef) tx.delete(recordRef);
  });
}
