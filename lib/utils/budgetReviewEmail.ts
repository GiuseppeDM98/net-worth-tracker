/**
 * The yearly email's invite to the budget review, read from the raw `budgets/{uid}` document on the server.
 *
 * Apart from `budgetReviewInvite.ts` (2026-12-17): it normalizes historical items through `budgetUtils`, which the
 * Assistente's page must not load on every visit; the email's server reads it from here.
 */
import type { BudgetItem } from '@/types/budget';
import { normalizeBudgetItem } from '@/lib/utils/budgetUtils';
import { hasExpenseBudget } from '@/lib/utils/budgetReviewInvite';

/**
 * `year` (the email's, the closed one) when an expense budget exists and the year is not reviewed, else
 * undefined. The cron sends it on 1–3 January, «Invia ora» on any day: `readBudgetReviewInviteYear` drops the
 * line outside 1 January – end of February. The items are raw: `normalizeBudgetItem` gives a historical item
 * without `kind` its `'expense'`.
 */
export function budgetReviewEmailYear(data: Record<string, unknown> | undefined, year: number): number | undefined {
  if (!data) return undefined;
  const items = Array.isArray(data.items) ? (data.items as Array<BudgetItem & { monthlyAmount?: number }>).map(normalizeBudgetItem) : [];
  if (!hasExpenseBudget(items)) return undefined;
  return data.reviewedYear === year ? undefined : year;
}
