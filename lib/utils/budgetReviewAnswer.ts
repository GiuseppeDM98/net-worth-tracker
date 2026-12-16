/**
 * The yearly budget review as the Assistente answers it: the table stored on the message (code's verdict,
 * a card per proposal, code's closing lines), the same review as Markdown, what the model is given, and the
 * gate its sentences pass. Pure and client-safe: the server composes with it, the page validates with it.
 *
 * The rule (owner, 2026-12-05): the numbers, the direction and the reason are code's; the model adds one
 * sentence per proposal, and a sentence that says a number code did not give it, or the opposite direction,
 * is dropped — the card keeps code's reason alone.
 */

import { z } from 'zod';
import type { AssistantBudgetReview, AssistantBudgetReviewCard } from '@/types/assistant';
import type { BudgetReview, BudgetReviewProposal } from '@/lib/utils/budgetReview';
import {
  describeBudgetReviewClosing,
  describeBudgetReviewMove,
  describeBudgetReviewNewReason,
  describeBudgetReviewReason,
  describeBudgetReviewVerdict,
} from '@/lib/utils/budgetNarrative';
import { roundToCents } from '@/lib/utils/cents';
import { cachedFormatCurrencyEUR } from '@/lib/utils/formatters';

export const BUDGET_REVIEW_COMMENT_MAX = 240;
/** Said once, among the closing lines, when the model's sentences could not be had. */
export const BUDGET_REVIEW_NO_COMMENT_LINE = 'Il commento non è disponibile: le proposte sono calcolate dai numeri.';

const NUMBER_PATTERN = /\d{1,3}(?:\.\d{3})+(?:,\d+)?|\d+(?:,\d+)?/g;
const LOWERING = /\b(abbass|ridu|tagli|diminu|scend)/i;
const RAISING = /\b(alz|aument|increment)/i;

/** Every number written in `text` the Italian way: «1.650,50» → 1650.5, «460» → 460. */
export function numbersIn(text: string): number[] {
  return (text.match(NUMBER_PATTERN) ?? []).map((raw) => Number(raw.replace(/\./g, '').replace(',', '.')));
}

/** The numbers a sentence about `proposal` may say: its facts, exact or rounded to the euro. */
export function allowedNumbersOf(proposal: BudgetReviewProposal, year: number): Set<number> {
  const values: number[] = [year, year - 1, 12, proposal.target, proposal.line.counted, proposal.line.total, proposal.line.median];
  if (proposal.line.coveredAtTarget !== null) values.push(proposal.line.coveredAtTarget);
  if (proposal.kind === 'change') {
    const line = proposal.line;
    values.push(line.current, Math.abs(proposal.target - line.current), line.overMonths, ...line.months);
    if (line.previousTotal !== null) values.push(line.previousTotal);
    if (line.previousFloor !== null) values.push(line.previousFloor);
    if (line.seasonalMonths !== null) values.push(line.seasonalMonths);
    for (const payoff of line.payoffs) values.push(payoff.amount);
    // Two or more payoffs: the reason the model reads names their count and their total.
    if (line.payoffs.length > 1) values.push(line.payoffs.length, line.payoffs.reduce((sum, payoff) => sum + payoff.amount, 0));
  } else {
    values.push(proposal.line.monthsWithSpend);
  }
  return new Set(values.flatMap((value) => [roundToCents(value), Math.round(value)]));
}

/** The model's sentence when it may stand beside code's reason, else null. */
export function keepBudgetReviewComment(text: string, proposal: BudgetReviewProposal, year: number): string | null {
  const clean = text.trim();
  if (clean.length === 0 || clean.length > BUDGET_REVIEW_COMMENT_MAX || /[\n\r`]/.test(clean)) return null;
  const allowed = allowedNumbersOf(proposal, year);
  if (numbersIn(clean).some((value) => !allowed.has(roundToCents(value)))) return null;
  if (proposal.kind === 'change' && (proposal.direction === 'raise' ? LOWERING : RAISING).test(clean)) return null;
  return clean;
}

function toCard(proposal: BudgetReviewProposal, year: number, comment: string | null): AssistantBudgetReviewCard {
  const base = {
    ref: proposal.ref,
    period: proposal.line.period,
    target: proposal.target,
    move: describeBudgetReviewMove(proposal),
    ...(comment ? { comment } : {}),
  };
  if (proposal.kind === 'change') {
    return { ...base, kind: 'change', label: proposal.line.label, reason: describeBudgetReviewReason(proposal, year),
      itemId: proposal.line.itemId, currentAmount: proposal.line.current, direction: proposal.direction };
  }
  return { ...base, kind: 'new', label: proposal.line.categoryName, reason: describeBudgetReviewNewReason(proposal.line, year),
    categoryId: proposal.line.categoryId };
}

/**
 * The table of a review. `comments` maps a proposal's ref to the model's sentence; `null` means the model
 * could not be had (the closing lines say so); an empty map means it was not asked (no proposal).
 */
export function buildBudgetReviewTable(review: BudgetReview, comments: ReadonlyMap<string, string> | null): AssistantBudgetReview {
  const cards = review.proposals.map((proposal) => {
    const raw = comments?.get(proposal.ref);
    return toCard(proposal, review.year, raw === undefined ? null : keepBudgetReviewComment(raw, proposal, review.year));
  });
  const closing = describeBudgetReviewClosing(review);
  return {
    year: review.year,
    verdict: describeBudgetReviewVerdict(review),
    cards,
    closing: comments === null && cards.length > 0 ? [...closing, BUDGET_REVIEW_NO_COMMENT_LINE] : closing,
  };
}

/** The review as the message's Markdown: what the thread's history, its preview and a page without the cards read. */
export function formatBudgetReviewContent(table: AssistantBudgetReview): string {
  const cards = table.cards.map((card) => `**${card.label}** — ${card.move}. ${card.reason}${card.comment ? ` ${card.comment}` : ''}`);
  return [table.verdict, ...cards, ...table.closing].join('\n\n');
}

const euro = (value: number): string => cachedFormatCurrencyEUR(value, true);

/** The user turn of the model's request: the proposals as code computed them. Never a date beyond the year. */
export function formatBudgetReviewForPrompt(review: BudgetReview): string {
  const blocks = review.proposals.map((proposal) => {
    const reason = proposal.kind === 'change' ? describeBudgetReviewReason(proposal, review.year) : describeBudgetReviewNewReason(proposal.line, review.year);
    const months = proposal.kind === 'change' ? `\n  mesi contati, dal più vecchio: ${proposal.line.months.map(euro).join(', ')}` : '';
    const label = proposal.kind === 'change' ? proposal.line.label : proposal.line.categoryName;
    return `[${proposal.ref}] ${label} — ${describeBudgetReviewMove(proposal)}\n  motivo: ${reason}${months}`;
  });
  return `ANNO RIVISTO: ${review.year} (mesi contati: ${review.counted})\n\nPROPOSTE CALCOLATE DALL'APP\n${blocks.join('\n')}`;
}

const cardBase = { ref: z.string(), label: z.string(), period: z.enum(['monthly', 'annual']), target: z.number(),
  move: z.string(), reason: z.string(), comment: z.string().optional() };

/** A table as stored on a message: what `mapMessage` accepts back from Firestore. */
export const assistantBudgetReviewSchema = z.object({
  year: z.number().int(),
  verdict: z.string(),
  cards: z.array(z.discriminatedUnion('kind', [
    z.object({ ...cardBase, kind: z.literal('change'), itemId: z.string(), currentAmount: z.number(), direction: z.enum(['raise', 'lower']) }),
    z.object({ ...cardBase, kind: z.literal('new'), categoryId: z.string() }),
  ])),
  closing: z.array(z.string()),
});
