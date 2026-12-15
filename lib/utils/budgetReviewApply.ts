/**
 * Applies ONE confirmed proposal of the yearly review to a configuration read just now. Pure: the
 * caller reads `budgets/{ownerId}`, calls this, and saves the result whole (`saveBudgetConfig` replaces
 * the document). Every refusal is a state the card names; nothing is ever reconciled or removed.
 */

import type { BudgetConfig, BudgetItem, BudgetPeriod } from '@/types/budget';
import { validateBudgetAllocation } from '@/lib/utils/budgetUtils';
import { roundToCents } from '@/lib/utils/cents';

export type BudgetReviewWrite =
  | { kind: 'change'; itemId: string; expectedAmount: number; amount: number }
  | { kind: 'new'; categoryId: string; categoryName: string; period: BudgetPeriod; amount: number; newItemId: string };

export type BudgetReviewApplyResult =
  | { status: 'ok'; items: BudgetItem[]; overallMonthlyAmount: number | undefined; raisedOverallTo: number | null }
  /** The budget is no longer in the configuration. */
  | { status: 'gone' }
  /** Its amount is not the one the proposal was computed on. */
  | { status: 'changed'; currentAmount: number }
  /** The category got a budget after the review. */
  | { status: 'exists' }
  /**
   * The monthly budgets already exceeded the ceiling before this change AND the change adds to the month (a
   * monthly raise, a new monthly budget): the Budget tab must be fixed first. A cut and an annual change pass.
   */
  | { status: 'invalid-before' };

/** The ceiling a set of items needs: null when it fits (or no ceiling is set), else the monthly sum rounded up to 10 €. */
export function ceilingNeededFor(items: BudgetItem[], overallMonthlyAmount: number | undefined): number | null {
  const check = validateBudgetAllocation(items, overallMonthlyAmount);
  return check.valid ? null : Math.ceil(roundToCents(check.allocated) / 10 - 1e-9) * 10;
}

export function applyBudgetReviewProposal(config: Pick<BudgetConfig, 'items' | 'overallMonthlyAmount'> | null, write: BudgetReviewWrite): BudgetReviewApplyResult {
  const items = config?.items ?? [];
  const overall = config?.overallMonthlyAmount;
  const before = validateBudgetAllocation(items, overall);

  let next: BudgetItem[];
  if (write.kind === 'change') {
    const item = items.find((candidate) => candidate.id === write.itemId);
    if (!item) return { status: 'gone' };
    if (roundToCents(item.amount) !== roundToCents(write.expectedAmount)) return { status: 'changed', currentAmount: item.amount };
    next = items.map((candidate) => (candidate.id === item.id ? { ...candidate, amount: roundToCents(write.amount) } : candidate));
  } else {
    if (items.some((candidate) => candidate.scope !== 'type' && candidate.categoryId === write.categoryId)) return { status: 'exists' };
    const maxOrder = items
      .filter((candidate) => candidate.kind === 'expense' && candidate.period === write.period)
      .reduce((max, candidate) => Math.max(max, candidate.order), -1);
    next = [...items, { id: write.newItemId, kind: 'expense', scope: 'category', period: write.period, categoryId: write.categoryId, categoryName: write.categoryName, amount: roundToCents(write.amount), order: maxOrder + 1 }];
  }

  if (!before.valid) {
    // Already over the ceiling: what adds to the month is refused, what does not passes and never moves the
    // ceiling (a cut helps the user back under it).
    const after = validateBudgetAllocation(next, overall);
    if (roundToCents(after.allocated) > roundToCents(before.allocated)) return { status: 'invalid-before' };
    return { status: 'ok', items: next, overallMonthlyAmount: overall, raisedOverallTo: null };
  }

  const raisedOverallTo = ceilingNeededFor(next, overall);
  return { status: 'ok', items: next, overallMonthlyAmount: raisedOverallTo ?? overall, raisedOverallTo };
}
