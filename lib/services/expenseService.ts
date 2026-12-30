/**
 * Expense Service
 *
 * Manages expense tracking for budgeting and cashflow analysis.
 *
 * Features:
 * - Reading the rows: whole, by window, by series, their fees. What writes them is apart, so that a page that only
 *   reads does not load it: expenseRowDocs.ts, expense{Create,Edit,Delete,Retype}Service.ts
 * - Linking a series to an account or a loan
 * - Monthly summaries and statistics with month-over-month comparison
 * - Category and subcategory management integration
 *
 * Amount sign convention:
 * - Expenses (fixed, variable, debt): stored as negative values
 * - Income: stored as positive values
 * - Transfers: stored as positive values (direction encoded by origin/destination asset IDs)
 * This allows simple summing for net cashflow calculations.
 */

import {
  collection,
  doc,
  query,
  where,
  Timestamp,
  orderBy,
  limit,
  writeBatch,
  type DocumentSnapshot
} from 'firebase/firestore';
import { db } from '@/lib/firebase/config';
import { readList } from '@/lib/services/readList';
import { assertAccountsPresent, GONE_LOAN_MESSAGE } from '@/lib/services/accountPresence';
import { removeUndefinedDeep as removeUndefinedFields } from '@/lib/utils/firestoreData';
import { invalidateDashboardOverviewSummary } from '@/lib/services/dashboardOverviewInvalidation';
import { selectLinkableOccurrences } from '@/lib/utils/cashSettlement';
import { selectDebtLinkableOccurrences } from '@/lib/utils/mortgageRepayment';
import {
  Expense,
  ExpenseType
} from '@/types/expenses';

const EXPENSES_COLLECTION = 'expenses';

/**
 * Raised by the batch re-typing path (lib/services/expenseRetypeService.ts) when a move would cross the
 * transfer boundary with linked expenses: each of those rows touches two cash
 * accounts, so no batch reconciliation of balances is possible. Carries a
 * user-facing message the dialogs surface as-is.
 */
export class TransferBoundaryError extends Error {
  constructor() {
    super(
      'Impossibile convertire in blocco da o verso Trasferimento: ogni voce tocca due conti e i saldi non sarebbero riconciliabili. Modifica le singole voci dal Cashflow.'
    );
    this.name = 'TransferBoundaryError';
  }
}

/**
 * Get all expenses for a specific user
 */
export async function getAllExpenses(userId: string): Promise<Expense[]> {
  try {
    const expensesRef = collection(db, EXPENSES_COLLECTION);
    const q = query(
      expensesRef,
      where('userId', '==', userId),
      orderBy('date', 'desc')
    );

    const querySnapshot = await readList(q, { readInParts: true });

    const expenses = querySnapshot.docs.map(doc => ({
      id: doc.id,
      ...doc.data(),
      date: doc.data().date?.toDate() || new Date(),
      createdAt: doc.data().createdAt?.toDate() || new Date(),
      updatedAt: doc.data().updatedAt?.toDate() || new Date(),
    })) as Expense[];

    return expenses;
  } catch (error) {
    console.error('Error getting expenses:', error);
    throw new Error('Failed to fetch expenses', { cause: error });
  }
}

/** The dates of the oldest and of the newest expense of an account. */
export interface ExpenseDateBounds {
  oldest: Date;
  newest: Date;
}

/**
 * The dates of the oldest and of the newest expense — two one-document reads on the
 * `(userId, date)` indexes — or null for an account with no expense at all.
 *
 * What a page that reads a WINDOW of the collection (lib/utils/expenseWindows.ts) still needs
 * to know about the rest of it: which years its period picker can offer, and whether an empty
 * window is an empty period or an empty account.
 */
export async function getExpenseDateBounds(userId: string): Promise<ExpenseDateBounds | null> {
  try {
    const expensesRef = collection(db, EXPENSES_COLLECTION);
    // The `userId` filter is what the rules need on a list, at any size (AGENTS.md § Firestore Queries and the Rules).
    const readEdge = (direction: 'asc' | 'desc') =>
      readList(query(expensesRef, where('userId', '==', userId), orderBy('date', direction), limit(1)), { readInParts: true });
    const [oldest, newest] = await Promise.all([readEdge('asc'), readEdge('desc')]);

    const oldestDate: Date | undefined = oldest.docs[0]?.data().date?.toDate();
    const newestDate: Date | undefined = newest.docs[0]?.data().date?.toDate();
    if (!oldestDate || !newestDate) return null;
    return { oldest: oldestDate, newest: newestDate };
  } catch (error) {
    console.error('Error getting expense date bounds:', error);
    throw new Error('Failed to fetch expense date bounds', { cause: error });
  }
}

/**
 * Get expenses in a date range, both ends included.
 *
 * The reader behind every page that shows a window of the collection (`useExpensesInRange`);
 * the bounds come from lib/utils/expenseWindows.ts, never from `Date.UTC`.
 */
export async function getExpensesByDateRange(
  userId: string,
  startDate: Date,
  endDate: Date
): Promise<Expense[]> {
  try {
    const expensesRef = collection(db, EXPENSES_COLLECTION);
    const q = query(
      expensesRef,
      where('userId', '==', userId),
      where('date', '>=', Timestamp.fromDate(startDate)),
      where('date', '<=', Timestamp.fromDate(endDate)),
      orderBy('date', 'desc')
    );

    const querySnapshot = await readList(q, { readInParts: true });

    const expenses = querySnapshot.docs.map(doc => ({
      id: doc.id,
      ...doc.data(),
      date: doc.data().date?.toDate() || new Date(),
      createdAt: doc.data().createdAt?.toDate() || new Date(),
      updatedAt: doc.data().updatedAt?.toDate() || new Date(),
    })) as Expense[];

    return expenses;
  } catch (error) {
    console.error('Error getting expenses by date range:', error);
    throw new Error('Failed to fetch expenses by date range', { cause: error });
  }
}

/** A stored expense document as the app reads it: Timestamps converted to Dates. */
export function expenseFromSnapshot(snapshot: DocumentSnapshot): Expense {
  const data = snapshot.data()!;
  return {
    id: snapshot.id,
    ...data,
    date: data.date?.toDate() || new Date(),
    createdAt: data.createdAt?.toDate() || new Date(),
    updatedAt: data.updatedAt?.toDate() || new Date(),
  } as Expense;
}

/**
 * The fee row a row created (lib/utils/expenseFee.ts), as stored, or null — the row has no fee,
 * or the fee it points at is gone: deleted by hand, or by a save the list on screen has not read
 * yet (a reload paints the list the persisted cache restored, which can still carry the pointer).
 * Read before an edit (the form shows its amount); a deletion reads the fees of all its rows (`getFeesOf`).
 *
 * By QUERY on the fee's own back-pointer (`feeOfTransferId`), never by `getDoc` on the parent's
 * pointer (2026-11-26): the rule reads `resource.data.userId`, and of a document that is gone there
 * is no `resource` — the get is `permission-denied`, not «not found». The edit form then called the
 * fee unread and kept «Commissione» disabled at every reopening (the row still pointed at nothing).
 * A query that matches no document is an empty answer; and it finds the fee the row has NOW when
 * the pointer in hand is a stale one. Among several (never written by the app), the pointed one.
 */
export async function getFeeOf(expense: Pick<Expense, 'id' | 'userId' | 'transferFeeExpenseId'>): Promise<Expense | null> {
  if (!expense.transferFeeExpenseId) return null;
  const snapshot = await readList(
    query(collection(db, EXPENSES_COLLECTION), where('userId', '==', expense.userId), where('feeOfTransferId', '==', expense.id)),
    { readInParts: true },
  );
  const fee = snapshot.docs.find((docSnapshot) => docSnapshot.id === expense.transferFeeExpenseId) ?? snapshot.docs[0];
  return fee ? expenseFromSnapshot(fee) : null;
}

/**
 * The fee rows of the given rows (a whole series), as stored: ONE `in` query per 30 parents
 * (`chunkForInQuery`), with the `userId` the rules need. A deletion takes them with their rows
 * (lib/services/expenseDeleteService.ts).
 */
export async function getFeesOf(userId: string, rows: Pick<Expense, 'id' | 'transferFeeExpenseId'>[]): Promise<Expense[]> {
  const parentIds = rows.filter((row) => !!row.transferFeeExpenseId).map((row) => row.id);
  if (parentIds.length === 0) return [];
  const perChunk = await Promise.all(
    chunkForInQuery(parentIds).map(async (ids) => {
      const snapshot = await readList(query(collection(db, EXPENSES_COLLECTION), where('userId', '==', userId), where('feeOfTransferId', 'in', ids)), { readInParts: true });
      return snapshot.docs.map((docSnapshot) => expenseFromSnapshot(docSnapshot));
    })
  );
  return perChunk.flat();
}

/**
 * Calculate total income for a period
 */
export function calculateTotalIncome(expenses: Expense[]): number {
  return expenses
    .filter(expense => expense.type === 'income')
    .reduce((total, expense) => total + expense.amount, 0);
}

/** Expense types that count as real spending (excludes income and transfers). */
export const COUNTABLE_EXPENSE_TYPES: ExpenseType[] = ['fixed', 'variable', 'debt'];

/** Returns true if the expense is a real spending entry (not income or transfer). */
export function isCountableExpense(e: Expense): boolean {
  return COUNTABLE_EXPENSE_TYPES.includes(e.type);
}

/**
 * Calculate total expenses for a period.
 * Only counts real spending types (fixed, variable, debt) — excludes income and transfers.
 */
export function calculateTotalExpenses(expenses: Expense[]): number {
  return expenses
    .filter(isCountableExpense)
    .reduce((total, expense) => total + Math.abs(expense.amount), 0);
}

/**
 * Calculate net balance (income - expenses)
 */
export function calculateNetBalance(expenses: Expense[]): number {
  return calculateTotalIncome(expenses) - calculateTotalExpenses(expenses);
}

/**
 * Count expenses associated with a category
 */
export async function getExpenseCountByCategoryId(
  categoryId: string,
  userId: string
): Promise<number> {
  try {
    const expensesRef = collection(db, EXPENSES_COLLECTION);
    const q = query(
      expensesRef,
      where('userId', '==', userId),
      where('categoryId', '==', categoryId)
    );

    const querySnapshot = await readList(q, { readInParts: true });
    return querySnapshot.size;
  } catch (error) {
    console.error('Error counting expenses by category:', error);
    throw new Error('Failed to count expenses by category');
  }
}

/**
 * Count expenses associated with a subcategory
 */
export async function getExpenseCountBySubCategoryId(
  categoryId: string,
  subCategoryId: string,
  userId: string
): Promise<number> {
  try {
    const expensesRef = collection(db, EXPENSES_COLLECTION);
    const q = query(
      expensesRef,
      where('userId', '==', userId),
      where('categoryId', '==', categoryId),
      where('subCategoryId', '==', subCategoryId)
    );

    const querySnapshot = await readList(q, { readInParts: true });
    return querySnapshot.size;
  } catch (error) {
    console.error('Error counting expenses by subcategory:', error);
    throw new Error('Failed to count expenses by subcategory');
  }
}

/**
 * Update all expenses when a category name changes
 */
export async function updateExpensesCategoryName(
  categoryId: string,
  newCategoryName: string,
  userId: string
): Promise<void> {
  try {
    const expensesRef = collection(db, EXPENSES_COLLECTION);
    const q = query(
      expensesRef,
      where('userId', '==', userId),
      where('categoryId', '==', categoryId)
    );

    const querySnapshot = await readList(q, { readInParts: true });

    if (querySnapshot.empty) {
      return; // No expenses to update
    }

    const batch = writeBatch(db);

    querySnapshot.docs.forEach(docSnapshot => {
      batch.update(docSnapshot.ref, {
        categoryName: newCategoryName,
        updatedAt: new Date(),
      });
    });

    await batch.commit();
    // The Panoramica prints category names from the rows: a renamed category is a changed input.
    await invalidateDashboardOverviewSummary(userId, 'expense_category_renamed');
  } catch (error) {
    console.error('Error updating expenses category name:', error);
    throw new Error('Failed to update expenses category name');
  }
}


/**
 * Reassign all expenses from one category to another
 */
export async function reassignExpensesCategory(
  oldCategoryId: string,
  newCategoryId: string,
  newCategoryName: string,
  userId: string,
  newSubCategoryId?: string,
  newSubCategoryName?: string
): Promise<number> {
  try {
    const expensesRef = collection(db, EXPENSES_COLLECTION);
    const q = query(
      expensesRef,
      where('userId', '==', userId),
      where('categoryId', '==', oldCategoryId)
    );

    const querySnapshot = await readList(q, { readInParts: true });

    if (querySnapshot.empty) {
      return 0; // No expenses to reassign
    }

    const batch = writeBatch(db);
    let count = 0;

    querySnapshot.docs.forEach(docSnapshot => {
      const updates: Record<string, unknown> = {
        categoryId: newCategoryId,
        categoryName: newCategoryName,
        updatedAt: new Date(),
      };

      // If new subcategory is provided, update it; otherwise clear it
      if (newSubCategoryId && newSubCategoryName) {
        updates.subCategoryId = newSubCategoryId;
        updates.subCategoryName = newSubCategoryName;
      } else {
        updates.subCategoryId = null;
        updates.subCategoryName = null;
      }

      batch.update(docSnapshot.ref, removeUndefinedFields(updates));
      count++;
    });

    await batch.commit();
    await invalidateDashboardOverviewSummary(userId, 'expense_category_reassigned');
    return count;
  } catch (error) {
    console.error('Error reassigning expenses category:', error);
    throw new Error('Failed to reassign expenses category');
  }
}

/**
 * Clear category assignment from expenses when category is deleted without reassignment
 */
export async function clearExpensesCategoryAssignment(
  categoryId: string,
  userId: string
): Promise<number> {
  try {
    const expensesRef = collection(db, EXPENSES_COLLECTION);
    const q = query(
      expensesRef,
      where('userId', '==', userId),
      where('categoryId', '==', categoryId)
    );

    const querySnapshot = await readList(q, { readInParts: true });

    if (querySnapshot.empty) {
      return 0; // No expenses to update
    }

    const batch = writeBatch(db);
    let count = 0;

    querySnapshot.docs.forEach(docSnapshot => {
      const updates: Record<string, unknown> = {
        categoryId: 'uncategorized',
        categoryName: 'Uncategorized',
        subCategoryId: null,
        subCategoryName: null,
        updatedAt: new Date(),
      };

      batch.update(docSnapshot.ref, removeUndefinedFields(updates));
      count++;
    });

    await batch.commit();
    await invalidateDashboardOverviewSummary(userId, 'expense_category_cleared');
    return count;
  } catch (error) {
    console.error('Error clearing expenses category assignment:', error);
    throw new Error('Failed to clear expenses category assignment');
  }
}

/**
 * Reassign all expenses from one subcategory to another (or to no subcategory)
 */
export async function reassignExpensesSubCategory(
  categoryId: string,
  oldSubCategoryId: string,
  userId: string,
  newSubCategoryId?: string,
  newSubCategoryName?: string
): Promise<number> {
  try {
    const expensesRef = collection(db, EXPENSES_COLLECTION);
    const q = query(
      expensesRef,
      where('userId', '==', userId),
      where('categoryId', '==', categoryId),
      where('subCategoryId', '==', oldSubCategoryId)
    );

    const querySnapshot = await readList(q, { readInParts: true });

    if (querySnapshot.empty) {
      return 0; // No expenses to reassign
    }

    const batch = writeBatch(db);
    let count = 0;

    querySnapshot.docs.forEach(docSnapshot => {
      const updates: Record<string, unknown> = {
        updatedAt: new Date(),
      };

      // If new subcategory is provided, update it; otherwise clear it
      if (newSubCategoryId && newSubCategoryName) {
        updates.subCategoryId = newSubCategoryId;
        updates.subCategoryName = newSubCategoryName;
      } else {
        updates.subCategoryId = null;
        updates.subCategoryName = null;
      }

      batch.update(docSnapshot.ref, removeUndefinedFields(updates));
      count++;
    });

    await batch.commit();
    await invalidateDashboardOverviewSummary(userId, 'expenses_subcategory_reassigned');
    return count;
  } catch (error) {
    console.error('Error reassigning expenses subcategory:', error);
    throw new Error('Failed to reassign expenses subcategory');
  }
}

/**
 * Fetch all expenses in a recurring series by parent ID.
 *
 * Used before deleting a series to identify which entries had a linked cash asset
 * so the asset balance can be reversed before deletion.
 *
 * @param userId - Owner of the series
 * @param recurringParentId - The shared parent ID of the recurring series
 *
 * SCOPED BY userId, and it has to be: `firestore.rules` guards `expenses` with
 * `canAccess(resource.data.userId)`, and Firestore refuses a LIST whose constraints do not
 * already guarantee the rule holds. A query on the parent id alone comes back
 * `permission-denied` at any result size (verified on the emulator), so the series would read
 * as empty and the delete would silently do nothing.
 */
export async function getExpensesByRecurringParentId(
  userId: string,
  recurringParentId: string
): Promise<Expense[]> {
  try {
    const expensesRef = collection(db, EXPENSES_COLLECTION);
    const q = query(
      expensesRef,
      where('userId', '==', userId),
      where('recurringParentId', '==', recurringParentId)
    );
    const snapshot = await readList(q, { readInParts: true });

    return snapshot.docs.map(doc => ({
      id: doc.id,
      ...doc.data(),
      date: doc.data().date?.toDate() || new Date(),
      createdAt: doc.data().createdAt?.toDate() || new Date(),
      updatedAt: doc.data().updatedAt?.toDate() || new Date(),
    })) as Expense[];
  } catch (error) {
    console.error('Error fetching recurring series expenses:', error);
    throw new Error('Failed to fetch recurring series expenses');
  }
}

/**
 * Fetch all expenses in an installment series by parent ID.
 *
 * Used before deleting a series to identify which entries had a linked cash asset
 * so the asset balance can be reversed before deletion.
 *
 * @param userId - Owner of the series
 * @param installmentParentId - The shared parent ID of the installment series
 *
 * SCOPED BY userId, and it has to be: `firestore.rules` guards `expenses` with
 * `canAccess(resource.data.userId)`, and Firestore refuses a LIST whose constraints do not
 * already guarantee the rule holds. A query on the parent id alone comes back
 * `permission-denied` at any result size (verified on the emulator), so the series would read
 * as empty and the delete would silently do nothing.
 */
export async function getExpensesByInstallmentParentId(
  userId: string,
  installmentParentId: string
): Promise<Expense[]> {
  try {
    const expensesRef = collection(db, EXPENSES_COLLECTION);
    const q = query(
      expensesRef,
      where('userId', '==', userId),
      where('installmentParentId', '==', installmentParentId)
    );
    const snapshot = await readList(q, { readInParts: true });

    return snapshot.docs.map(doc => ({
      id: doc.id,
      ...doc.data(),
      date: doc.data().date?.toDate() || new Date(),
      createdAt: doc.data().createdAt?.toDate() || new Date(),
      updatedAt: doc.data().updatedAt?.toDate() || new Date(),
    })) as Expense[];
  } catch (error) {
    console.error('Error fetching installment series expenses:', error);
    throw new Error('Failed to fetch installment series expenses');
  }
}

/**
 * The rows of the series a row belongs to (an instalment plan or a recurring series), or just
 * the row itself when it belongs to none.
 */
export async function getSeriesOf(userId: string, expense: Expense): Promise<Expense[]> {
  if (expense.isInstallment && expense.installmentParentId) return getExpensesByInstallmentParentId(userId, expense.installmentParentId);
  if (expense.isRecurring && expense.recurringParentId) return getExpensesByRecurringParentId(userId, expense.recurringParentId);
  return [expense];
}

/**
 * «Collega la serie»: link the occurrences of `expense`'s series that are still to come (and have
 * not moved an account) to `cashAssetId`, each waiting for its own date — the server settles it on
 * the day (lib/server/cashSettlement.ts). Occurrences already happened are left as they are
 * (`selectLinkableOccurrences`). One batch: a series is capped under 500 rows. Returns how many
 * occurrences were linked.
 */
export async function linkSeriesToCashAccount(userId: string, expense: Expense, cashAssetId: string, now: Date): Promise<number> {
  const linkable = selectLinkableOccurrences(await getSeriesOf(userId, expense), now);
  if (linkable.length === 0) return 0;
  await assertAccountsPresent(userId, [cashAssetId]);
  const batch = writeBatch(db);
  for (const row of linkable) {
    batch.update(doc(db, EXPENSES_COLLECTION, row.id), { linkedCashAssetId: cashAssetId, balancePending: true, updatedAt: new Date() });
  }
  await batch.commit();
  await invalidateDashboardOverviewSummary(userId, 'expense_updated');
  return linkable.length;
}

/**
 * «Collega la serie a un immobile» (owner, 2026-10-21): every occurrence of `expense`'s series, past
 * and to come, takes `propertyAssetId` — «Legata all'immobile», which moves no balance, so the past is
 * linked too and the whole series reads the same. A sale in Patrimonio › Compravendita then proposes to
 * stop it. One batch: a series is capped under 500 rows. Returns how many occurrences were linked.
 */
export async function linkSeriesToProperty(userId: string, expense: Expense, propertyAssetId: string): Promise<number> {
  const rows = await getSeriesOf(userId, expense);
  if (rows.length === 0) return 0;
  const batch = writeBatch(db);
  for (const row of rows) {
    batch.update(doc(db, EXPENSES_COLLECTION, row.id), { propertyAssetId, updatedAt: new Date() });
  }
  await batch.commit();
  return rows.length;
}

/** Firestore's ceiling on the values of one `in` filter. */
export const FIRESTORE_IN_LIMIT = 30;

/** Split ids into the chunks one `in` filter accepts (30): 31 ids are two queries. */
export function chunkForInQuery<T>(ids: readonly T[], limit: number = FIRESTORE_IN_LIMIT): T[][] {
  const chunks: T[][] = [];
  for (let start = 0; start < ids.length; start += limit) chunks.push(ids.slice(start, start + limit));
  return chunks;
}

/**
 * The instalments linked to the given properties (`debtAssetId`), for Patrimonio's «Mutuo» tile
 * (lib/utils/mortgageSummary.ts). ONE query for every property (2026-09-29 — it used to be
 * one per property): `userId`, which `firestore.rules` needs on every list, and `debtAssetId in
 * [...]`; two `.where()` calls, so no composite index is involved. Firestore takes at most 30
 * values in an `in` filter, so past that the ids go in chunks of 30, read in parallel.
 */
export async function getMortgageInstalments(userId: string, propertyIds: string[]): Promise<Expense[]> {
  const perChunk = await Promise.all(
    chunkForInQuery(propertyIds).map(async (ids) => {
      const snapshot = await readList(query(collection(db, EXPENSES_COLLECTION), where('userId', '==', userId), where('debtAssetId', 'in', ids)), { readInParts: true });
      return snapshot.docs.map((docSnapshot) => expenseFromSnapshot(docSnapshot));
    })
  );
  return perChunk.flat();
}

/**
 * «Collega la serie al mutuo»: link the occurrences of `expense`'s series still to come to the
 * property `debtAssetId`, each repaying its principal on its own date (lib/utils/mortgageRepayment.ts,
 * settled by the server like an account). The past is never touched: the debt typed on the property
 * already reflects it. Returns how many occurrences were linked.
 */
export async function linkSeriesToDebt(userId: string, expense: Expense, debtAssetId: string, now: Date): Promise<number> {
  const linkable = selectDebtLinkableOccurrences(await getSeriesOf(userId, expense), now);
  if (linkable.length === 0) return 0;
  await assertAccountsPresent(userId, [debtAssetId], GONE_LOAN_MESSAGE);
  const batch = writeBatch(db);
  for (const row of linkable) {
    batch.update(doc(db, EXPENSES_COLLECTION, row.id), { debtAssetId, balancePending: true, updatedAt: new Date() });
  }
  await batch.commit();
  await invalidateDashboardOverviewSummary(userId, 'expense_updated');
  return linkable.length;
}
