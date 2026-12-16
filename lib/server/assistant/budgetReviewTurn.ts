/** One review turn: the 1–3 January answer, or the review computed, commented and composed. */

import { fetchBudgetReviewInput } from '@/lib/server/budgetReviewService';
import { requestBudgetReviewComments } from '@/lib/server/assistant/budgetReviewComments';
import { describeBudgetReviewTooEarly } from '@/lib/utils/budgetNarrative';
import { buildBudgetReview, budgetReviewWindow, budgetReviewYear } from '@/lib/utils/budgetReview';
import { buildBudgetReviewTable, formatBudgetReviewContent } from '@/lib/utils/budgetReviewAnswer';
import type { AssistantBudgetReview } from '@/types/assistant';

export interface BudgetReviewAnswer {
  content: string;
  /** Absent on 1–3 January: nothing was reviewed. */
  table: AssistantBudgetReview | null;
  /** The year to mark as reviewed; null on 1–3 January. */
  reviewedYear: number | null;
}

export async function answerBudgetReview(
  ownerUid: string,
  todayIso: string,
  onStatus: (status: 'computing' | 'writing') => void,
): Promise<BudgetReviewAnswer> {
  const year = budgetReviewYear(todayIso);
  // The emails of December are still reading December's budgets (doc/guide/revisione-budget.md).
  if (budgetReviewWindow(todayIso) === 'closed') return { content: describeBudgetReviewTooEarly(year), table: null, reviewedYear: null };
  onStatus('computing');
  const review = buildBudgetReview(await fetchBudgetReviewInput(ownerUid, year));
  let comments: Map<string, string> | null = new Map();
  if (review.proposals.length > 0) {
    onStatus('writing');
    comments = await requestBudgetReviewComments(review);
  }
  const table = buildBudgetReviewTable(review, comments);
  return { content: formatBudgetReviewContent(table), table, reviewedYear: year };
}
