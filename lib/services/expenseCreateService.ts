/**
 * New cashflow rows — one, an instalment plan, a recurring series, each with its fee — written TOGETHER with what the
 * rows already happened move: the balances of their accounts, the debt of their loans (2026-12-30).
 *
 * They were three writes: a tab closed after the first left a row that counted as applied on an account that had not
 * moved, and deleting it gave back money never taken.
 *
 * A row whose date is still to come moves nothing here: it is written `balancePending` and the server settles it on the
 * day (lib/utils/cashSettlement.ts, lib/server/cashSettlement.ts).
 */
import { doc, runTransaction, writeBatch } from 'firebase/firestore';
import { db } from '@/lib/firebase/config';
import { assertAccountsPresent, GONE_LOAN_MESSAGE } from '@/lib/services/accountPresence';
import { isWritten, readAssetsIn, unlessAnswerLost, writeBalances } from '@/lib/services/balanceMoves';
import { debtRepaymentWrites } from '@/lib/services/debtRepaymentService';
import { deleteRowsGivingBack } from '@/lib/services/expenseDeleteService';
import { writeExpenseRows, type ExpenseFee, type NewExpenseDoc } from '@/lib/services/expenseRowDocs';
import { appliedBalanceEffectsOf, netBalanceEffects, repaysDebt } from '@/lib/utils/cashSettlement';
import type { Expense, ExpenseFormData } from '@/types/expenses';

/**
 * Documents per write, under Firestore's 500 operations with room for the accounts and the loan: a series of 360
 * instalments with a fee each is 720 documents. Even, so a row and its fee, side by side, never part.
 */
const DOCUMENTS_PER_WRITE = 450;

/**
 * Create an expense of any shape whose linked account(s) move ON THE ROWS' OWN DATES: every occurrence of a series
 * carries the account, the ones already happened move it now and the others on their day.
 *
 * `ids` lists the parents first, then the fees. `parents` (2026-10-12) are the parent rows as written, the fees excluded,
 * so the form can hand the first one to its host before the refetch lands (`ExpenseDialog.onSuccess(saved)`).
 * `hasMoved` says whether an account or a loan did.
 */
export async function createExpenseSettledOnDate(
  userId: string,
  expenseData: ExpenseFormData,
  categoryName: string,
  subCategoryName: string | undefined,
  now: Date,
  fee?: ExpenseFee
): Promise<{ ids: string[]; parents: Expense[]; hasMoved: boolean }> {
  await assertAccountsPresent(userId, [expenseData.linkedCashAssetId, expenseData.transferCashAssetId]);
  await assertAccountsPresent(userId, [expenseData.debtAssetId], GONE_LOAN_MESSAGE);
  let hasMoved = false;
  const { ids, parents } = await writeExpenseRows(userId, expenseData, categoryName, subCategoryName, now, fee, async (docs) => {
    hasMoved = await commitWithBalances(userId, docs);
  });
  return { ids, parents, hasMoved };
}

/**
 * All or nothing (2026-12-29): when a later write of a long series is refused, the rows already written are deleted
 * again and give back what they had moved. The refused write is among them: its answer may have been lost, not its rows.
 */
async function commitWithBalances(ownerId: string, docs: readonly NewExpenseDoc[]): Promise<boolean> {
  let hasMoved = false;
  for (let start = 0; start < docs.length; start += DOCUMENTS_PER_WRITE) {
    const end = start + DOCUMENTS_PER_WRITE;
    try {
      if (await commitOnce(ownerId, docs.slice(start, end))) hasMoved = true;
    } catch (error) {
      // The first failure is the one to say, whatever happens to the clean-up.
      if (start > 0) await deleteRowsGivingBack(ownerId, docs.slice(0, end).map(({ ref }) => ref)).catch((cleanup) => console.error('Half-written series not taken back:', cleanup));
      throw error;
    }
  }
  return hasMoved;
}

/** One write, whole or not at all: the documents, their accounts, their loans in date order. Returns whether a balance moved. */
async function commitOnce(ownerId: string, docs: readonly NewExpenseDoc[]): Promise<boolean> {
  const effects = netBalanceEffects(docs.flatMap(({ row }) => appliedBalanceEffectsOf(row)));
  const debtRows = docs.filter(({ row }) => repaysDebt(row) && !row.balancePending).map(({ ref, row }) => ({ ...row, id: ref.id }));
  const assetIds = [...effects.map(({ assetId }) => assetId), ...debtRows.map((row) => row.debtAssetId!)];
  if (assetIds.length === 0) {
    const batch = writeBatch(db);
    for (const { ref, data } of docs) batch.set(ref, data);
    await batch.commit();
    return false;
  }

  let hasRun = false;
  await unlessAnswerLost(
    runTransaction(db, async (tx) => {
      const assets = await readAssetsIn(tx, assetIds);
      // After the accounts: written in between, they changed under this attempt, which is refused and runs again.
      if (hasRun && (await isWritten(docs[0].ref, ownerId))) return;
      hasRun = true;
      const now = new Date();
      const debt = debtRepaymentWrites(debtRows, assets);
      for (const { ref, data } of docs) tx.set(ref, { ...data, ...debt.rowFields.get(ref.id) });
      writeBalances(tx, assets, effects, now);
      for (const { assetId, update } of debt.assetUpdates) tx.update(doc(db, 'assets', assetId), update);
    })
  );
  return true;
}
