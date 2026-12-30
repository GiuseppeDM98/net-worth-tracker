/**
 * The edit of ONE cashflow row, with everything it moves — its fee row, the balances of its accounts, the debt of its
 * loan — in ONE Firestore transaction (2026-12-29).
 *
 * They were separate writes: a save refused between two of them left the row rewritten and the account where it was, and
 * the next «Salva» could write the fee a second time. Written together, a refused save has changed nothing, and the
 * next one is a first one.
 *
 * What is given back is what the row and its fee hold NOW, read inside the transaction, never what the form opened on:
 * another window may have changed them since, and the balances already follow that change. The transfer of a pension
 * contribution leaves alone a fund whose value is the statement's (lib/services/contributionTransfers.ts).
 */
import { collection, deleteField, doc, runTransaction, Timestamp, type Transaction } from 'firebase/firestore';
import { db } from '@/lib/firebase/config';
import { GONE_ACCOUNT_MESSAGE, GONE_LOAN_MESSAGE, goneAccountIds } from '@/lib/services/accountPresence';
import { readAssetsIn } from '@/lib/services/balanceMoves';
import { contributionsOfTransfers, keepsFundValue, readContributionsIn } from '@/lib/services/contributionTransfers';
import { invalidateDashboardOverviewSummary } from '@/lib/services/dashboardOverviewInvalidation';
import { debtEditWrites } from '@/lib/services/debtRepaymentService';
import { GONE_ROW_MESSAGE, readRowsStillThere } from '@/lib/services/readStillThere';
import { MovedOnError, startingOver } from '@/lib/services/startingOver';
import { buildSingleExpenseDoc } from '@/lib/services/expenseRowDocs';
import { expenseFromSnapshot, getFeeOf } from '@/lib/services/expenseService';
import { appliedBalanceEffectsOf, editBalanceEffects, netBalanceEffects, reverseBalanceEffects, type BalanceEffect } from '@/lib/utils/cashSettlement';
import { roundToCents } from '@/lib/utils/cents';
import { buildExpenseFeeFormData, planExpenseFee, type ExpenseFeeCategory } from '@/lib/utils/expenseFee';
import { removeUndefinedDeep } from '@/lib/utils/firestoreData';
import { planDebtEdit } from '@/lib/utils/mortgageRepayment';
import { userFacingError } from '@/lib/utils/userFacingError';
import type { Expense } from '@/types/expenses';

const EXPENSES_COLLECTION = 'expenses';
const ASSETS_COLLECTION = 'assets';

/** The row as edited, as far as its accounts and its loan are concerned; the amount already signed by its type. */
export type EditedRow = Pick<Expense, 'type' | 'amount' | 'currency' | 'linkedCashAssetId' | 'transferCashAssetId' | 'debtAssetId' | 'isDebtPayoff'> & { date: Date };

export interface EditedFee {
  /** What the form asks for: a positive amount, or null for none. */
  requested: number | null;
  /** The field was left as it opened: whatever the fee has become elsewhere since, it stays. */
  isUntouched: boolean;
  /** Where a new fee lands; null when Impostazioni names no category. */
  category: ExpenseFeeCategory | null;
  notes: string;
}

export interface ExpenseEdit {
  after: EditedRow;
  /** The other fields of the document, as `updateDoc` takes them (a `deleteField()` clears one). */
  fields: Record<string, unknown>;
  fee: EditedFee;
}

export interface SavedEdit {
  feeExpenseId: string | null;
  /** The row waits for its date: its balances move then. */
  isPending: boolean;
}

/**
 * What the save does to the fee row, planned before any write (a transaction reads first): the effects on the accounts,
 * the id the row must point at, and the write itself. The fee follows its parent's date and account; its category and
 * note are its own, never touched by an edit. A delete gives back only what was applied.
 */
function planFeeWrite(
  ownerId: string,
  parentId: string,
  parent: EditedRow,
  held: Expense | null,
  fee: EditedFee,
  now: Date
): { effects: BalanceEffect[]; feeExpenseId: string | null; write: (tx: Transaction) => void } {
  const plan = planExpenseFee(held, fee.isUntouched ? (held ? Math.abs(held.amount) : null) : fee.requested);
  if (plan.kind === 'create') {
    // The form disables the field without a category: reaching here without one is a bug in the caller, refused
    // rather than written into a category the owner never chose.
    if (!fee.category) throw new Error('A new fee needs the fee category from Impostazioni');
    const { data, row } = buildSingleExpenseDoc(
      ownerId,
      { ...buildExpenseFeeFormData(parent, plan.amount, fee.category, fee.notes), feeOfTransferId: parentId },
      fee.category.categoryName,
      fee.category.subCategoryName,
      now,
      new Date()
    );
    const ref = doc(collection(db, EXPENSES_COLLECTION));
    return { effects: appliedBalanceEffectsOf(row), feeExpenseId: ref.id, write: (tx) => void tx.set(ref, data) };
  }
  if (plan.kind === 'none' || !held) return { effects: [], feeExpenseId: null, write: () => {} };
  const ref = doc(db, EXPENSES_COLLECTION, held.id);
  if (plan.kind === 'delete') {
    return { effects: reverseBalanceEffects(appliedBalanceEffectsOf(held)), feeExpenseId: null, write: (tx) => void tx.delete(ref) };
  }
  const after = { type: held.type, amount: -plan.amount, date: parent.date, linkedCashAssetId: parent.linkedCashAssetId };
  const settlement = editBalanceEffects(held, after, now);
  return {
    effects: settlement.effects,
    feeExpenseId: held.id,
    write: (tx) =>
      void tx.update(ref, {
        amount: after.amount,
        date: Timestamp.fromDate(parent.date),
        currency: parent.currency,
        linkedCashAssetId: parent.linkedCashAssetId ?? deleteField(),
        balancePending: settlement.pending ? true : deleteField(),
        updatedAt: new Date(),
      }),
  };
}

/**
 * Save the edit of a row (`editOnce`), starting over when it moved on between the first read and the transaction
 * (lib/services/startingOver.ts): the fee is found by a query, and a row deleted in between is named by the new read.
 */
export async function saveExpenseEdit(ownerId: string, rowId: string, edit: ExpenseEdit, now: Date): Promise<SavedEdit> {
  try {
    return await startingOver(() => editOnce(ownerId, rowId, edit, now));
  } finally {
    // Also when it fails: the answer may have been lost, not the save.
    await invalidateDashboardOverviewSummary(ownerId, 'expense_updated');
  }
}

/**
 * One attempt. Refuses, in the product's words and before writing, a row deleted meanwhile and an account or
 * a loan it NEWLY names that is gone; a deleted one it already named keeps its name and moves nothing, or the row could
 * never be corrected (accountPresence.ts).
 */
async function editOnce(ownerId: string, rowId: string, edit: ExpenseEdit, now: Date): Promise<SavedEdit> {
  const { after, fields, fee } = edit;
  const [found] = await readRowsStillThere(ownerId, [{ id: rowId }]);
  if (!found) throw userFacingError(GONE_ROW_MESSAGE);
  const foundFee = await getFeeOf(found);
  // Also of a row that another window had re-typed and this save makes a transfer again.
  const contributions = await contributionsOfTransfers(ownerId, [{ id: rowId, type: after.type === 'transfer' ? 'transfer' : found.type }]);

  const namedBefore = [found.linkedCashAssetId, found.transferCashAssetId];
  const gone = await goneAccountIds(ownerId, [...namedBefore, after.linkedCashAssetId, after.transferCashAssetId, foundFee?.linkedCashAssetId, found.debtAssetId, after.debtAssetId, ...contributions.map(({ assetId }) => assetId)]);
  const isNewGone = (id: string | undefined, before: Array<string | undefined>) => !!id && gone.has(id) && !before.includes(id);
  if ([after.linkedCashAssetId, after.transferCashAssetId].some((id) => isNewGone(id, namedBefore))) throw userFacingError(GONE_ACCOUNT_MESSAGE);
  if (isNewGone(after.debtAssetId, [found.debtAssetId])) throw userFacingError(GONE_LOAN_MESSAGE);

  const rowRef = doc(db, EXPENSES_COLLECTION, rowId);
  return runTransaction(db, async (tx): Promise<SavedEdit> => {
    // ALL reads before ANY write (Firestore transactions).
    const rowSnapshot = await tx.get(rowRef);
    const held = expenseFromSnapshot(rowSnapshot);
    if (held.transferFeeExpenseId !== found.transferFeeExpenseId) throw new MovedOnError();
    const feeSnapshot = foundFee ? await tx.get(doc(db, EXPENSES_COLLECTION, foundFee.id)) : null;
    const heldFee = feeSnapshot && expenseFromSnapshot(feeSnapshot);

    const contributionsHeld = await readContributionsIn(tx, contributions);
    const assets = await readAssetsIn(tx, contributionsHeld.flatMap(({ assetId }) => (gone.has(assetId) ? [] : [assetId])));
    const keptFundIds = new Set(contributionsHeld.flatMap((contribution) => (keepsFundValue(contribution, assets, held) ? [contribution.assetId] : [])));

    const settlement = editBalanceEffects(held, after, now);
    const feePlan = planFeeWrite(ownerId, rowId, after, heldFee, fee, now);
    const effects = netBalanceEffects([...settlement.effects, ...feePlan.effects]).filter(
      ({ assetId }) => !gone.has(assetId) && !keptFundIds.has(assetId)
    );

    // The loan: what the row had repaid given back, the edited row split again on today's debt if it has happened. A
    // deleted loan is left alone: the same one keeps the row's split, another one starts without giving back.
    const keepsGoneLoan = !!after.debtAssetId && gone.has(after.debtAssetId);
    const debtBefore = held.debtAssetId && gone.has(held.debtAssetId) ? { ...held, debtAssetId: undefined } : held;
    const debtPlan = keepsGoneLoan ? null : planDebtEdit(debtBefore, after, now);

    const assetIds = new Set([...effects.map((effect) => effect.assetId), ...(debtPlan?.giveBack ? [debtPlan.giveBack.assetId] : []), ...(debtPlan?.applyNow && after.debtAssetId ? [after.debtAssetId] : [])]);
    for (const [id, data] of await readAssetsIn(tx, [...assetIds].filter((id) => !assets.has(id)))) assets.set(id, data);
    const debt = debtPlan ? debtEditWrites(debtPlan, debtBefore, after, assets) : { rowFields: {}, assetUpdates: [] };

    feePlan.write(tx);
    tx.update(
      rowRef,
      removeUndefinedDeep({
        ...fields,
        type: after.type,
        amount: after.amount,
        currency: after.currency,
        date: Timestamp.fromDate(after.date),
        linkedCashAssetId: after.linkedCashAssetId ?? null,
        transferCashAssetId: after.transferCashAssetId ?? null,
        debtAssetId: after.debtAssetId ?? deleteField(),
        isDebtPayoff: after.isDebtPayoff ? true : deleteField(),
        // The row's new date decides: still to come → it waits (the server settles it on the day), today or past →
        // it moves its accounts here.
        balancePending: settlement.pending,
        fundValueKept: !!after.transferCashAssetId && keptFundIds.has(after.transferCashAssetId) ? true : deleteField(),
        // A transfer that waited moves its accounts here instead of on its day.
        ...(settlement.pending ? { settledAt: deleteField() } : held.balancePending && after.type === 'transfer' ? { settledAt: now } : {}),
        transferFeeExpenseId: feePlan.feeExpenseId ?? deleteField(),
        ...debt.rowFields,
        updatedAt: new Date(),
      })
    );
    for (const { assetId, delta } of effects) {
      const asset = assets.get(assetId);
      if (asset) tx.update(doc(db, ASSETS_COLLECTION, assetId), { quantity: roundToCents((asset.quantity as number) + delta), updatedAt: new Date() });
    }
    for (const { assetId, update } of debt.assetUpdates) tx.update(doc(db, ASSETS_COLLECTION, assetId), update);

    return { feeExpenseId: feePlan.feeExpenseId, isPending: settlement.pending };
  });
}
