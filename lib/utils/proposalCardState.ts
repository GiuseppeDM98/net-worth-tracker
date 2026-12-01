/**
 * The state of an Assistente proposal card that is not an expense's (2026-11-30: the trade card; the
 * account and property card reads it too). The order is the expense card's
 * (`describeExpenseProposalState`): the outcome saved on the message wins — a reload never offers
 * «Conferma» again —, then a message that never received its server id (nowhere to save an outcome,
 * so no button), then a write in flight, then the open card.
 *
 * An open card shows its first problem as the line, else the wait for an answer when the message
 * also asks a question. A pending card (a check not answered yet) shows its wait line and no problem
 * line — the problems of an unanswered check would all be false — and keeps «Conferma» closed.
 * Demo mode and a failed read close «Conferma» with no line of their own, as the expense card does:
 * the button's label and the read notice say why.
 */
import type { AssistantProposalState } from '@/types/assistant';
import { PROPOSAL_INTERRUPTED_LINE, PROPOSAL_WAITS_FOR_ANSWER_LINE } from '@/lib/utils/expenseProposal';

export interface ProposalCardFlags {
  messageId: string;
  saving: boolean;
  readFailed: boolean;
  isDemo: boolean;
  hasQuestionBlock: boolean;
}

export interface ProposalCardStateInput {
  saved: AssistantProposalState | undefined;
  problems: string[];
  pending: boolean;
  waitLine: string;
  writtenLine: string;
  confirmLabel: string;
  flags: ProposalCardFlags;
}

export interface ProposalCardState {
  status: 'written' | 'ignored' | 'interrupted' | 'saving' | 'open';
  /** The line under the card: the outcome, or why «Conferma» is closed; null for none. */
  line: string | null;
  /** Beside the buttons while a check is pending; null otherwise. */
  waitLine: string | null;
  canConfirm: boolean;
  canIgnore: boolean;
  confirmLabel: string;
}

export function describeProposalCardState(input: ProposalCardStateInput): ProposalCardState {
  const { saved, problems, pending, flags, confirmLabel } = input;
  const closed = { waitLine: null, canConfirm: false, canIgnore: false, confirmLabel };
  if (saved?.status === 'written') return { status: 'written', line: input.writtenLine, ...closed };
  if (saved?.status === 'ignored') return { status: 'ignored', line: 'ignorata', ...closed };
  if (flags.messageId.startsWith('local-')) return { status: 'interrupted', line: PROPOSAL_INTERRUPTED_LINE, ...closed };
  if (flags.saving) return { status: 'saving', line: null, ...closed };
  const line = pending ? null : (problems[0] ?? (flags.hasQuestionBlock ? PROPOSAL_WAITS_FOR_ANSWER_LINE : null));
  return {
    status: 'open',
    line,
    waitLine: pending ? input.waitLine : null,
    canConfirm: !flags.readFailed && !flags.isDemo && !flags.hasQuestionBlock && problems.length === 0 && !pending,
    canIgnore: true,
    confirmLabel,
  };
}
