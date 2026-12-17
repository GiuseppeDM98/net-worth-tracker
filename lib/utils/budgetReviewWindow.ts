/**
 * The yearly budget review's calendar: which year a review looks at, and where today falls for it.
 *
 * A module of its own, importing nothing (2026-12-17): the Assistente's page reads the window on every visit to
 * decide whether the invite's code is loaded at all, so this file stays out of `budgetReview.ts`, whose rule pulls
 * the Budget's utilities with it. `budgetReview.ts` re-exports the three names, so every reader of the rule keeps
 * its import.
 */

/** The year a review run on `todayIso` looks at: the last closed Italian year. */
export function budgetReviewYear(todayIso: string): number {
  return Number(todayIso.slice(0, 4)) - 1;
}

export type BudgetReviewWindow = 'closed' | 'due' | 'open';

/**
 * Where today falls for the review of the last closed year: `closed` on 1–3 January (the emails of December
 * are still reading the budgets of December), `due` from 4 January to the end of February (the invite's
 * window), `open` on every other day (on demand only).
 */
export function budgetReviewWindow(todayIso: string): BudgetReviewWindow {
  const month = Number(todayIso.slice(5, 7));
  const day = Number(todayIso.slice(8, 10));
  if (month === 1 && day <= 3) return 'closed';
  return month <= 2 ? 'due' : 'open';
}

/** The invite shows: inside the window, for a year not reviewed yet. */
export function isBudgetReviewInvited(todayIso: string, reviewedYear: number | undefined): boolean {
  return budgetReviewWindow(todayIso) === 'due' && reviewedYear !== budgetReviewYear(todayIso);
}
