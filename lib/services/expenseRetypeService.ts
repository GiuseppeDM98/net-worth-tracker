/**
 * Commits what lib/utils/expenseRetype.ts decides: the rows of a category (or of one of its
 * subcategories) re-typed in block, the accounts they had moved and the loans they had repaid.
 *
 * Rows, accounts and loans go in ONE transaction, so a network failure can never leave the rows
 * turned and the balances not. Read here, outside `expenseService`, because only a category's save
 * needs it: the pages that list expenses do not carry it.
 *
 * Crossing the transfer boundary stays refused while rows exist (TransferBoundaryError): each of
 * those rows touches two accounts, and only the form can say which.
 */

import { collection, deleteField, doc, getDoc, query, runTransaction, where, type DocumentData, type DocumentSnapshot, type Timestamp } from 'firebase/firestore';
import { db } from '@/lib/firebase/config';
import { readAssetsIn } from '@/lib/services/balanceMoves';
import { readList } from '@/lib/services/readList';
import { MovedOnError, startingOver } from '@/lib/services/startingOver';
import { invalidateDashboardOverviewSummary } from '@/lib/services/dashboardOverviewInvalidation';
import { TransferBoundaryError } from '@/lib/services/expenseService';
import { roundToCents } from '@/lib/utils/cents';
import { describeExpensesRetype, planExpensesRetype, REMOVED, type RetypePlan, type RetypeRow } from '@/lib/utils/expenseRetype';
import { crossesTransferBoundary } from '@/lib/utils/expenseTypeTransition';
import { debtBalanceField, loanDebtOf, type DebtAssetFields } from '@/lib/utils/mortgageRepayment';
import type { ExpenseType } from '@/types/expenses';

/** Which rows: a whole category, or one of its subcategories. */
export interface RetypeSource {
  userId: string;
  categoryId: string;
  subCategoryId?: string;
}

/** Where the rows go; absent = they stay in their category, which changes type. */
export interface RetypeDestination {
  categoryId: string;
  categoryName: string;
  subCategoryId?: string;
  subCategoryName?: string;
}

async function readRows({ userId, categoryId, subCategoryId }: RetypeSource): Promise<RetypeRow[]> {
  const snapshot = await readList(
    query(
      collection(db, 'expenses'),
      where('userId', '==', userId),
      where('categoryId', '==', categoryId),
      ...(subCategoryId ? [where('subCategoryId', '==', subCategoryId)] : []),
    ),
    { readInParts: true },
  );
  return snapshot.docs.map(rowFromSnapshot);
}

function rowFromSnapshot(row: DocumentSnapshot): RetypeRow {
  const data = row.data() as DocumentData;
  const date = data.date as Timestamp | Date;
  return { ...data, id: row.id, date: date instanceof Date ? date : date.toDate() } as RetypeRow;
}

/**
 * An account or a loan, or null when it no longer exists: the rules refuse a read of a missing
 * document instead of answering it as absent. Any other failure is thrown, never read as «missing»:
 * it would leave the balance behind.
 */
async function readAsset(id: string): Promise<DocumentData | null> {
  try {
    const snap = await getDoc(doc(db, 'assets', id));
    return snap.exists() ? snap.data() : null;
  } catch (error) {
    if ((error as { code?: string }).code === 'permission-denied') return null;
    throw error;
  }
}

const assetIdsOf = (plan: RetypePlan) => [...new Set([...plan.accounts.map(({ assetId }) => assetId), ...plan.loans.keys()])];

/** The plan of a re-type, refused across the transfer boundary when there are rows to turn. */
function planOrRefuse(rows: RetypeRow[], newType: ExpenseType, now: Date): RetypePlan {
  if (rows.some((row) => crossesTransferBoundary(row.type, newType))) throw new TransferBoundaryError();
  return planExpensesRetype(rows, newType, now);
}

/** The notice shown before the save: the same plan, with the names of what it moves. */
export async function previewExpensesRetype(source: RetypeSource, newType: ExpenseType): Promise<string> {
  const plan = planOrRefuse(await readRows(source), newType, new Date());
  const names = new Map<string, string>();
  await Promise.all(
    assetIdsOf(plan).map(async (id) => {
      const asset = await readAsset(id);
      if (asset) names.set(id, asset.name as string);
    }),
  );
  return describeExpensesRetype(plan, (id) => names.get(id));
}

/**
 * Re-type the rows of `source` to `newType`, moving them to `destination` when there is one.
 * Returns how many rows were written.
 *
 * The plan is drawn on the rows as the TRANSACTION holds them (2026-12-30): drawn on the first read, it moved the
 * accounts twice when an answer was lost and the client ran the transaction again, and wrote back an amount another
 * window had just changed. A row already turned is left alone, so a repetition moves nothing.
 */
export async function retypeExpenses(
  source: RetypeSource,
  newType: ExpenseType,
  reason: string,
  destination?: RetypeDestination,
): Promise<number> {
  let written = 0;
  try {
    written = await startingOver(async () => {
      const rows = await readRows(source);
      written = rows.length;
      if (rows.length > 0) await retypeOnce(rows, newType, destination);
      return rows.length;
    });
  } finally {
    // Also when it fails: the answer may have been lost, not the write.
    if (written > 0) await invalidateDashboardOverviewSummary(source.userId, reason);
  }
  return written;
}

async function retypeOnce(found: RetypeRow[], newType: ExpenseType, destination?: RetypeDestination): Promise<void> {
  const now = new Date();
  const planned = planOrRefuse(found, newType, now);

  const place: Record<string, unknown> = destination
    ? {
        categoryId: destination.categoryId,
        categoryName: destination.categoryName,
        subCategoryId: destination.subCategoryName ? destination.subCategoryId : null,
        subCategoryName: destination.subCategoryName ?? null,
      }
    : {};
  // Left out BEFORE the transaction: one refused read inside it would stop the whole save.
  const existing = (await Promise.all(assetIdsOf(planned).map(async (id) => ((await readAsset(id)) ? [id] : [])))).flat();

  await runTransaction(db, async (tx) => {
    const rows = (await Promise.all(found.map((row) => tx.get(doc(db, 'expenses', row.id))))).map(rowFromSnapshot);
    const plan = planOrRefuse(rows, newType, now);
    // An account another window has just given to a row: whether it is still there has to be asked first.
    if (assetIdsOf(plan).some((id) => !assetIdsOf(planned).includes(id))) throw new MovedOnError();
    for (const [assetId, data] of await readAssetsIn(tx, existing)) {
      const fields = data as DebtAssetFields;
      const delta = plan.accounts.find((account) => account.assetId === assetId)?.delta;
      const givenBack = plan.loans.get(assetId);
      if (delta === undefined && givenBack === undefined) continue;
      tx.update(doc(db, 'assets', assetId), {
        ...(delta !== undefined ? { quantity: roundToCents(fields.quantity + delta) } : {}),
        ...(givenBack !== undefined ? { [debtBalanceField(fields)]: roundToCents(loanDebtOf(fields).debt + givenBack) } : {}),
        updatedAt: new Date(),
      });
    }
    for (const row of rows) {
      const changes = Object.entries(plan.updates.get(row.id) ?? {}).map(([field, value]) => [field, value === REMOVED ? deleteField() : value]);
      tx.update(doc(db, 'expenses', row.id), { ...place, ...Object.fromEntries(changes), updatedAt: new Date() });
    }
  });
}
