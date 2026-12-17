/**
 * The yearly budget review's invites: WHEN an account is invited to review the closed year, and the one message
 * every invite sends.
 *
 * Three places invite — a tile on Cashflow › Budget, a card in the Assistente's empty chat, one line in the yearly
 * email — and all three read the same gate: the Italian day inside the window `due` (4 January – end of February,
 * `budgetReviewWindow`), at least one expense budget above zero (without one a review has nothing to propose
 * against), the closed year not the one `reviewedYear` names, the Assistente reachable. The server marks the year
 * when a review is answered; nothing here writes `budgets/{ownerId}`.
 *
 * «Non ora» is per browser (`localStorage`) and hides the Budget tab's tile only: the Assistente's card and the
 * email's line stay. Storage can be missing (private browsing): then nothing is snoozed and nothing throws.
 */
import type { AssistantRouteOverride } from '@/types/assistant';
import type { BudgetItem } from '@/types/budget';
import { budgetReviewWindow, budgetReviewYear, isBudgetReviewInvited } from '@/lib/utils/budgetReview';
import { normalizeBudgetItem } from '@/lib/utils/budgetUtils';

/** The link that starts a review: the Assistente reads the parameter once and sends. */
export const BUDGET_REVIEW_PARAM = 'revisione';
export const BUDGET_REVIEW_PARAM_VALUE = 'budget';
export const BUDGET_REVIEW_HREF = `/dashboard/assistant?${BUDGET_REVIEW_PARAM}=${BUDGET_REVIEW_PARAM_VALUE}`;

const SNOOZE_PREFIX = 'budget_review_snoozed_';

/** The message an invite sends. The reading travels beside it: the router is not asked. */
export function budgetReviewPrompt(year: number): string {
  return `Rivediamo i budget del ${year}.`;
}

export function budgetReviewRoute(year: number): AssistantRouteOverride {
  return { intent: 'budget_review', period: { kind: 'year', year }, webSearch: false };
}

/** A spending limit among the items: an income target alone, or a budget of 0 €, is nothing to review. */
export function hasExpenseBudget(items: readonly Pick<BudgetItem, 'kind' | 'amount'>[] | null | undefined): boolean {
  return (items ?? []).some((item) => item.kind === 'expense' && item.amount > 0);
}

export interface BudgetReviewInviteInput {
  /** The Italian day, `YYYY-MM-DD`. */
  todayIso: string;
  /** The configuration's items; null or undefined while it is not read. */
  items: readonly Pick<BudgetItem, 'kind' | 'amount'>[] | null | undefined;
  reviewedYear: number | undefined;
  /** The Assistente is reachable: configured, outside the demo, its flag not off. */
  assistantShown: boolean;
}

/** Whether the Assistente reads the configuration at all: only inside the window, only where it is shown. */
export function isBudgetReviewReadDue(todayIso: string, assistantShown: boolean): boolean {
  return assistantShown && budgetReviewWindow(todayIso) === 'due';
}

/** The year to invite a review of, or null: window, an expense budget, not reviewed, the Assistente shown. */
export function resolveBudgetReviewInvite(input: BudgetReviewInviteInput): { year: number } | null {
  if (!input.assistantShown) return null;
  if (!hasExpenseBudget(input.items)) return null;
  if (!isBudgetReviewInvited(input.todayIso, input.reviewedYear)) return null;
  return { year: budgetReviewYear(input.todayIso) };
}

/**
 * The yearly email's invite, from the raw `budgets/{uid}` document: `year` (the email's, the closed one) when an
 * expense budget exists and the year is not reviewed, else undefined. The cron sends it on 1–3 January,
 * «Invia ora» on any day: `readBudgetReviewInviteYear` drops the line outside 1 January – end of February.
 * The items are raw: `normalizeBudgetItem` gives a historical item without `kind` its `'expense'`.
 */
export function budgetReviewEmailYear(data: Record<string, unknown> | undefined, year: number): number | undefined {
  if (!data) return undefined;
  const items = Array.isArray(data.items) ? (data.items as Array<BudgetItem & { monthlyAmount?: number }>).map(normalizeBudgetItem) : [];
  if (!hasExpenseBudget(items)) return undefined;
  return data.reviewedYear === year ? undefined : year;
}

function snoozeKey(ownerId: string, year: number): string {
  return `${SNOOZE_PREFIX}${ownerId}_${year}`;
}

/** «Non ora» on the Budget tab, per browser. Storage can be missing (private browsing): then never snoozed. */
export function isBudgetReviewSnoozed(ownerId: string, year: number): boolean {
  try {
    return localStorage.getItem(snoozeKey(ownerId, year)) === 'true';
  } catch {
    return false;
  }
}

export function snoozeBudgetReview(ownerId: string, year: number): void {
  try {
    localStorage.setItem(snoozeKey(ownerId, year), 'true');
  } catch {
    // Nothing to keep: the tile hides for this visit through its own state.
  }
}
