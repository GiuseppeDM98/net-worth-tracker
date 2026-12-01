/**
 * The state of a proposal card that is not an expense's: the order of its states and when
 * «Conferma» opens.
 */
import { describe, expect, it } from 'vitest';
import { PROPOSAL_INTERRUPTED_LINE, PROPOSAL_WAITS_FOR_ANSWER_LINE } from '@/lib/utils/expenseProposal';
import { describeProposalCardState, type ProposalCardStateInput } from '@/lib/utils/proposalCardState';

function input(overrides: Partial<ProposalCardStateInput> = {}, flags: Partial<ProposalCardStateInput['flags']> = {}): ProposalCardStateInput {
  return {
    saved: undefined,
    problems: [],
    pending: false,
    waitLine: 'Controllo…',
    writtenLine: 'registrata',
    confirmLabel: 'Conferma',
    ...overrides,
    flags: { messageId: 'm1', saving: false, readFailed: false, isDemo: false, hasQuestionBlock: false, ...flags },
  };
}

const AT = new Date('2026-11-20T12:00:00Z');

describe('N1 — describeProposalCardState', () => {
  it('puts the saved outcome before everything else, with the line given', () => {
    const written = describeProposalCardState(input({ saved: { status: 'written', at: AT }, problems: ['p'], writtenLine: 'fatta' }, { messageId: 'local-1', saving: true }));
    expect(written).toMatchObject({ status: 'written', line: 'fatta', canConfirm: false, canIgnore: false });
    const ignored = describeProposalCardState(input({ saved: { status: 'ignored', at: AT }, problems: ['p'] }, { messageId: 'local-1' }));
    expect(ignored).toMatchObject({ status: 'ignored', line: 'ignorata', canIgnore: false });
  });

  it('then the interrupted message, then the write in flight', () => {
    expect(describeProposalCardState(input({ problems: ['p'] }, { messageId: 'local-1', saving: true }))).toMatchObject({
      status: 'interrupted',
      line: PROPOSAL_INTERRUPTED_LINE,
      canConfirm: false,
    });
    expect(describeProposalCardState(input({ problems: ['p'] }, { saving: true }))).toMatchObject({ status: 'saving', line: null, canConfirm: false });
  });

  it('opens on the first problem, else the question line, else nothing', () => {
    expect(describeProposalCardState(input({ problems: ['primo', 'secondo'] }, { hasQuestionBlock: true }))).toMatchObject({ status: 'open', line: 'primo', canConfirm: false, canIgnore: true });
    expect(describeProposalCardState(input({}, { hasQuestionBlock: true }))).toMatchObject({ line: PROPOSAL_WAITS_FOR_ANSWER_LINE, canConfirm: false });
    expect(describeProposalCardState(input())).toMatchObject({ status: 'open', line: null, waitLine: null, canConfirm: true });
  });

  it('while pending shows the wait line, no problem line, no confirm', () => {
    expect(describeProposalCardState(input({ pending: true, problems: ['p'] }))).toMatchObject({ line: null, waitLine: 'Controllo…', canConfirm: false, canIgnore: true });
  });

  it('closes confirm in demo and on a failed read, with no line of their own', () => {
    expect(describeProposalCardState(input({}, { isDemo: true }))).toMatchObject({ line: null, canConfirm: false });
    expect(describeProposalCardState(input({}, { readFailed: true }))).toMatchObject({ line: null, canConfirm: false });
  });

  it('gives back the confirm label it was given', () => {
    expect(describeProposalCardState(input({ confirmLabel: 'Riprova' })).confirmLabel).toBe('Riprova');
    expect(describeProposalCardState(input({ confirmLabel: 'Completa nel modulo', saved: { status: 'written', at: AT } })).confirmLabel).toBe('Completa nel modulo');
  });
});
