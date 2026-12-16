/**
 * The yearly budget review, server side: the input of `buildBudgetReview` (lib/utils/budgetReview.ts) read
 * with Admin, and the mark that a year was reviewed. Server-only: imports firebase-admin.
 */

import { adminDb } from '@/lib/firebase/admin';
import { fetchBudgetConfig, fetchExpenseCategories, fetchExpenses } from '@/lib/services/assistantMonthContextService';
import { readBudgetHistoryYear } from '@/lib/server/budgetHistoryService';
import { changedBudgetItemIds } from '@/lib/utils/budgetHistory';
import type { BudgetReviewInput } from '@/lib/utils/budgetReview';
import { getItalyYearBoundsUtc } from '@/lib/utils/dateHelpers';

/** The rows of `year` and of the year before (Italian calendar), the configuration, the categories, the changed items. */
export async function fetchBudgetReviewInput(ownerUid: string, year: number): Promise<BudgetReviewInput> {
  const start = getItalyYearBoundsUtc(year - 1).start;
  const end = getItalyYearBoundsUtc(year).end;
  const [config, categories, expenses, history] = await Promise.all([
    fetchBudgetConfig(ownerUid),
    fetchExpenseCategories(ownerUid),
    fetchExpenses(ownerUid, start, end),
    // The history only feeds «il budget di oggi»: a failed read drops the clause, never the review.
    readBudgetHistoryYear(ownerUid, year).catch((error) => {
      console.error(`[budget-review] history read failed for ${ownerUid}:`, error);
      return [];
    }),
  ]);
  return { year, config, categories, expenses, changedItemIds: changedBudgetItemIds(history, config?.items ?? [], year) };
}

/** Marks `year` as reviewed on `budgets/{ownerUid}`. A merge: the items are never touched; an owner with no budgets gets a document with no items. */
export async function markBudgetReviewed(ownerUid: string, year: number): Promise<void> {
  await adminDb.collection('budgets').doc(ownerUid).set({ userId: ownerUid, reviewedYear: year, updatedAt: new Date() }, { merge: true });
}
