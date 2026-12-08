/**
 * The review date of a plan the Consulente wrote and the user applied (owner, 2026-10-20): where today stands
 * against it, the invite near and past it, the line of the Allocazione header. Pure.
 *
 * A module of its own since 2026-12-08: Allocazione and the plan's path need only this of the Consulente, and
 * importing it from `allocationAdviceNarrative.ts` put that whole file on their routes (+3,6 and +2,8 KB gz
 * when the supervisor's sentences joined it). The Consulente's own pages keep reading it through that file,
 * which hands these on.
 */

import { formatDate } from '@/lib/utils/formatters';
import type { AllocationAdviceDocument } from '@/types/allocationAdvice';

/** How many days before the review date the invite appears. */
export const REVIEW_SOON_DAYS = 30;

export type ReviewDue = { state: 'none' } | { state: 'later' | 'soon' | 'due'; reviewByIso: string; daysLeft: number };

/**
 * Where today stands against the applied plan's review date (owner, 2026-10-20: «nei giorni
 * vicino alla scadenza, un pulsante "revisione con il Consulente"»): `soon` within
 * REVIEW_SOON_DAYS before it, `due` on the day and after, `later` before, `none` without an
 * applied plan. Both dates are Italian calendar days (`getItalyDateIso`), compared in UTC.
 */
export function reviewDueState(document: AllocationAdviceDocument | null | undefined, todayIso: string): ReviewDue {
  if (!document || document.status !== 'applied' || !document.applied) return { state: 'none' };
  const proposal = document.report?.proposal ?? document.strategy?.proposal ?? null;
  if (!proposal) return { state: 'none' };
  const dayOf = (iso: string) => Date.UTC(Number(iso.slice(0, 4)), Number(iso.slice(5, 7)) - 1, Number(iso.slice(8, 10)));
  const daysLeft = Math.round((dayOf(proposal.reviewByIso) - dayOf(todayIso)) / 86_400_000);
  return { state: daysLeft <= 0 ? 'due' : daysLeft <= REVIEW_SOON_DAYS ? 'soon' : 'later', reviewByIso: proposal.reviewByIso, daysLeft };
}

export const REVIEW_INVITE_LABEL = 'Rivedi con il Consulente';

/** The invite's sentence when the review is near or due; null otherwise. */
export function describeReviewInvite(due: ReviewDue): string | null {
  if (due.state !== 'soon' && due.state !== 'due') return null;
  const date = formatDate(new Date(due.reviewByIso));
  if (due.state === 'soon') return `La revisione del piano è vicina: entro il ${date}, fra ${due.daysLeft} ${due.daysLeft === 1 ? 'giorno' : 'giorni'}.`;
  if (due.daysLeft === 0) return `Oggi è il giorno della revisione del piano (${date}).`;
  return `La data della revisione del piano, ${date}, è passata da ${-due.daysLeft} ${due.daysLeft === -1 ? 'giorno' : 'giorni'}.`;
}

/** The Allocazione header's line once a plan is applied («Piano del Consulente applicato il 20/10/2026 · rivedi entro il 20/10/2028»). */
export function describeReviewBy(document: AllocationAdviceDocument | null | undefined): string | null {
  if (!document || document.status !== 'applied' || !document.applied) return null;
  const proposal = document.report?.proposal ?? document.strategy?.proposal ?? null;
  if (!proposal) return `Piano del Consulente applicato il ${formatDate(document.applied.at)}`;
  return `Piano del Consulente applicato il ${formatDate(document.applied.at)} · rivedi entro il ${formatDate(new Date(proposal.reviewByIso))}`;
}
