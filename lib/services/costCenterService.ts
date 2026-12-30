/**
 * COST CENTER SERVICE
 *
 * CRUD operations for cost centers and helpers to query associated expenses.
 *
 * DESIGN DECISION — flat collection vs subcollection:
 * We use a top-level `costCenters` collection keyed by auto-ID (same pattern as `expenses`
 * and `expenseCategories`). Each document carries a `userId` field for ownership checks and
 * for the "list all cost centers for a user" query. Firestore's compound query
 * (where userId == uid + orderBy createdAt) requires a composite index — we create it
 * lazily when Firestore logs the index URL.
 *
 * DENORMALIZATION:
 * When a cost center is renamed, callers must invoke `renameCostCenter()` which bulk-updates
 * all expenses in that cost center. This avoids expensive join queries at read time.
 * WARNING: If you add new places that store costCenterName, update `renameCostCenter` too.
 */

import {
  collection,
  query,
  where,
  orderBy,
  addDoc,
  updateDoc,
  deleteDoc,
  doc,
  serverTimestamp,
  writeBatch,
} from 'firebase/firestore';
import { db } from '@/lib/firebase/config';
import { readList } from '@/lib/services/readList';
import { CostCenter, CostCenterFormData } from '@/types/costCenters';
import type { CenterAssignment } from '@/lib/utils/costCenterLinking';
import { Expense } from '@/types/expenses';
import { toDate } from '@/lib/utils/dateHelpers';

const COST_CENTERS = 'costCenters';
const EXPENSES = 'expenses';

// --- Converters ---

function docToCostCenter(id: string, data: Record<string, unknown>): CostCenter {
  // budgetAmount/budgetPeriod are optional and absent on pre-feature documents.
  // archivedAt is null for active centers; we normalize Firestore null → undefined-ish
  // by keeping it null so the lifecycle helper can treat it as "not archived".
  const budgetAmount = data.budgetAmount as number | null | undefined;
  const archivedAt = data.archivedAt as never;
  return {
    id,
    userId: data.userId as string,
    name: data.name as string,
    description: data.description as string | undefined,
    color: data.color as string | undefined,
    budgetAmount: budgetAmount ?? undefined,
    budgetPeriod: (data.budgetPeriod as CostCenter['budgetPeriod']) ?? undefined,
    archivedAt: archivedAt ? toDate(archivedAt) : null,
    createdAt: toDate(data.createdAt as never),
    updatedAt: toDate(data.updatedAt as never),
  };
}

// --- Read ---

/**
 * Returns all cost centers for the given user, ordered by creation date ascending.
 */
export async function getCostCenters(userId: string, { answeredOnly = false } = {}): Promise<CostCenter[]> {
  const q = query(
    collection(db, COST_CENTERS),
    where('userId', '==', userId),
    orderBy('createdAt', 'asc')
  );
  const snap = await readList(q, { readInParts: answeredOnly });
  return snap.docs.map(d => docToCostCenter(d.id, d.data() as Record<string, unknown>));
}

/**
 * Returns all expenses assigned to a specific cost center.
 * Results are ordered by date ascending so the caller can build monthly aggregates.
 */
export async function getExpensesForCostCenter(
  userId: string,
  costCenterId: string
): Promise<Expense[]> {
  const q = query(
    collection(db, EXPENSES),
    where('userId', '==', userId),
    where('costCenterId', '==', costCenterId),
    orderBy('date', 'asc')
  );
  const snap = await readList(q, { readInParts: true });
  return snap.docs.map(d => {
    const data = d.data() as Omit<Expense, 'id'>;
    // Dates as `Date`, like `getAllExpenses`: the rows used to leave here as raw Timestamps,
    // which the page never noticed (it reads every date through `toDate()`) and the expense
    // form does — opened from a center's row it threw «Invalid time value» on its date field.
    return { ...data, id: d.id, date: toDate(data.date as never), createdAt: toDate(data.createdAt as never), updatedAt: toDate(data.updatedAt as never) } as Expense;
  });
}

// --- Write ---

/**
 * Creates a new cost center document and returns the full object with generated ID.
 */
export async function createCostCenter(
  userId: string,
  formData: CostCenterFormData
): Promise<CostCenter> {
  const payload = {
    userId,
    name: formData.name.trim(),
    description: formData.description?.trim() ?? null,
    color: formData.color ?? null,
    // Budget is opt-in: store null when absent so the field exists and reads cleanly.
    budgetAmount: formData.budgetAmount ?? null,
    budgetPeriod: formData.budgetPeriod ?? null,
    archivedAt: null,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  const ref = await addDoc(collection(db, COST_CENTERS), payload);
  // serverTimestamp() resolves asynchronously; use Date.now() as a local stand-in.
  const now = new Date();
  return {
    id: ref.id,
    userId,
    name: payload.name,
    description: payload.description ?? undefined,
    color: payload.color ?? undefined,
    budgetAmount: payload.budgetAmount ?? undefined,
    budgetPeriod: payload.budgetPeriod ?? undefined,
    archivedAt: null,
    createdAt: now,
    updatedAt: now,
  };
}

/**
 * Updates mutable fields of a cost center.
 * If the name changed, also bulk-updates costCenterName on all linked expenses.
 */
export async function updateCostCenter(
  costCenter: CostCenter,
  formData: CostCenterFormData
): Promise<void> {
  const ref = doc(db, COST_CENTERS, costCenter.id);
  const newName = formData.name.trim();
  // Read BEFORE the centre takes its new name: a read that failed after it would leave the rows on the old one, and,
  // once the list is read again, no change of name to carry over.
  const renamed = newName === costCenter.name ? [] : await getExpensesForCostCenter(costCenter.userId, costCenter.id);
  await updateDoc(ref, {
    name: newName,
    description: formData.description?.trim() ?? null,
    color: formData.color ?? null,
    budgetAmount: formData.budgetAmount ?? null,
    budgetPeriod: formData.budgetPeriod ?? null,
    updatedAt: serverTimestamp(),
  });

  // Keep denormalized costCenterName in sync when the name changes.
  await renameCostCenterInExpenses(renamed, newName);
}

/**
 * Archives or restores a cost center (lifecycle action, B4).
 *
 * Archiving is non-destructive: it only stamps `archivedAt` so the center drops out of
 * the active list while keeping its history. Restoring clears the stamp. Linked expenses
 * are untouched.
 */
export async function setCostCenterArchived(
  costCenterId: string,
  archived: boolean,
): Promise<Date | null> {
  const ref = doc(db, COST_CENTERS, costCenterId);
  const archivedAt = archived ? new Date() : null;
  await updateDoc(ref, {
    archivedAt: archived ? archivedAt : null,
    updatedAt: serverTimestamp(),
  });
  return archivedAt;
}

/**
 * Deletes a cost center and removes the costCenterId/costCenterName from all linked expenses.
 * We do NOT delete the expenses themselves — they remain in Cashflow without a cost center.
 */
export async function deleteCostCenter(
  userId: string,
  costCenterId: string
): Promise<void> {
  // Unlink all associated expenses first (batched writes, max 500 per batch).
  const expenses = await getExpensesForCostCenter(userId, costCenterId);
  const batches: ReturnType<typeof writeBatch>[] = [];
  let currentBatch = writeBatch(db);
  let opCount = 0;

  for (const expense of expenses) {
    const ref = doc(db, EXPENSES, expense.id);
    // Remove the cost center fields by setting them to null;
    // Firestore doesn't support deleteField() in updateDoc via a map literal without importing it,
    // so we set to null and filter nulls out in the UI layer.
    currentBatch.update(ref, { costCenterId: null, costCenterName: null });
    opCount++;
    if (opCount === 400) {
      batches.push(currentBatch);
      currentBatch = writeBatch(db);
      opCount = 0;
    }
  }
  if (opCount > 0) batches.push(currentBatch);

  await Promise.all(batches.map(b => b.commit()));
  await deleteDoc(doc(db, COST_CENTERS, costCenterId));
}

// --- Bulk link / unlink ---

/** Firestore caps a batch at 500 writes; the module's other bulk paths stop at 400 too. */
const ASSIGNMENT_BATCH_SIZE = 400;

/**
 * Writes the center fields of many expenses — «Collega spese…», «Scollega» and their undo.
 *
 * The plan comes from lib/utils/costCenterLinking.ts and always carries BOTH fields: the name
 * is denormalised on the row, and an id without its name prints a blank chip in Tracciamento.
 * `null` clears them, like `deleteCostCenter` does. Only these fields are touched — never the
 * amount, the date or the account — so no balance needs reconciling.
 *
 * Chunks are committed IN ORDER and the first failure stops the run: up to 400 rows the write
 * is one atomic batch; past that, a failure leaves the earlier chunks written, which is why
 * the caller refetches before saying anything about the outcome.
 */
export async function assignExpensesToCostCenter(assignments: ReadonlyArray<CenterAssignment>): Promise<void> {
  for (let start = 0; start < assignments.length; start += ASSIGNMENT_BATCH_SIZE) {
    const batch = writeBatch(db);
    for (const { expenseId, costCenterId, costCenterName } of assignments.slice(start, start + ASSIGNMENT_BATCH_SIZE)) {
      batch.update(doc(db, EXPENSES, expenseId), { costCenterId, costCenterName, updatedAt: serverTimestamp() });
    }
    await batch.commit();
  }
}

// --- Internal helpers ---

/**
 * Bulk-updates costCenterName on the given rows, the ones of a cost center.
 * Called by updateCostCenter when the name changes.
 */
async function renameCostCenterInExpenses(expenses: ReadonlyArray<Expense>, newName: string): Promise<void> {
  const batches: ReturnType<typeof writeBatch>[] = [];
  let currentBatch = writeBatch(db);
  let opCount = 0;

  for (const expense of expenses) {
    currentBatch.update(doc(db, EXPENSES, expense.id), { costCenterName: newName });
    opCount++;
    if (opCount === 400) {
      batches.push(currentBatch);
      currentBatch = writeBatch(db);
      opCount = 0;
    }
  }
  if (opCount > 0) batches.push(currentBatch);
  await Promise.all(batches.map(b => b.commit()));
}
