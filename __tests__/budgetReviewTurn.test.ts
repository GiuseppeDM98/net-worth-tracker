/**
 * One review turn (lib/server/assistant/budgetReviewTurn.ts): the 1–3 January answer, a review with no
 * proposal answered by code alone, a review with proposals commented once. The service and the model are
 * faked; the rule and the sentences are the real ones, on the shared fixture.
 *
 * Seen RED on purpose, one mutation at a time (2026-12-16): the window compared with `'due'` instead of
 * `'closed'`; the model called with no proposal. A failed read that writes no mark is pinned in
 * `assistantRoutes.test.ts`, where the mark is.
 */

import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));
vi.mock('@/lib/firebase/config', () => ({ db: {} }));
vi.mock('@/lib/utils/authFetch', () => ({ authenticatedFetch: vi.fn() }));
vi.mock('@/lib/services/dashboardOverviewInvalidation', () => ({ invalidateDashboardOverviewSummary: vi.fn() }));
vi.mock('firebase/firestore', () => ({ doc: vi.fn(), getDoc: vi.fn(), setDoc: vi.fn(), deleteField: vi.fn() }));

const { fetchInputMock, requestCommentsMock } = vi.hoisted(() => ({ fetchInputMock: vi.fn(), requestCommentsMock: vi.fn() }));
vi.mock('@/lib/server/budgetReviewService', () => ({ fetchBudgetReviewInput: fetchInputMock }));
vi.mock('@/lib/server/assistant/budgetReviewComments', () => ({ requestBudgetReviewComments: requestCommentsMock }));

import { answerBudgetReview } from '@/lib/server/assistant/budgetReviewTurn';
import { describeBudgetReviewTooEarly } from '@/lib/utils/budgetNarrative';
import { BUDGET_REVIEW_NO_COMMENT_LINE } from '@/lib/utils/budgetReviewAnswer';
import type { BudgetReviewInput } from '@/lib/utils/budgetReview';
import { budgetItem, flat, reviewYear } from './fixtures/budgetReviewYear';

const YEAR = 2026;

function input(amount: number): BudgetReviewInput {
  const fixture = reviewYear({
    year: YEAR,
    categories: [{ id: 'alimentari', name: 'Alimentari', type: 'variable' }],
    items: [budgetItem({ id: 'b-alim', categoryId: 'alimentari', categoryName: 'Alimentari', amount: 300 })],
    months: { alimentari: flat(amount) },
    previousMonths: { alimentari: flat(300) },
  });
  return { year: YEAR, config: fixture.config, categories: fixture.categories, expenses: fixture.expenses, changedItemIds: new Set() };
}

beforeEach(() => {
  fetchInputMock.mockReset();
  requestCommentsMock.mockReset();
});

describe('answerBudgetReview', () => {
  it('on 2 January answers the too-early sentence: no table, no mark, no read, no model', async () => {
    const statuses: string[] = [];
    const answer = await answerBudgetReview('owner-a', '2027-01-02', (status) => statuses.push(status));
    expect(answer).toEqual({ content: describeBudgetReviewTooEarly(YEAR), table: null, reviewedYear: null });
    expect(fetchInputMock).not.toHaveBeenCalled();
    expect(requestCommentsMock).not.toHaveBeenCalled();
    expect(statuses).toEqual([]);
  });

  it('on 4 January reviews the closed year', async () => {
    fetchInputMock.mockResolvedValue(input(300));
    const answer = await answerBudgetReview('owner-a', '2027-01-04', () => {});
    expect(fetchInputMock).toHaveBeenCalledWith('owner-a', YEAR);
    expect(answer.reviewedYear).toBe(YEAR);
  });

  it('with no proposal answers by code alone and marks the year', async () => {
    fetchInputMock.mockResolvedValue(input(300));
    const statuses: string[] = [];
    const answer = await answerBudgetReview('owner-a', '2027-02-10', (status) => statuses.push(status));
    expect(requestCommentsMock).not.toHaveBeenCalled();
    expect(answer.table?.cards).toEqual([]);
    expect(answer.table?.closing).not.toContain(BUDGET_REVIEW_NO_COMMENT_LINE);
    expect(answer.content).toBe([answer.table!.verdict, ...answer.table!.closing].join('\n\n'));
    expect(answer.reviewedYear).toBe(YEAR);
    expect(statuses).toEqual(['computing']);
  });

  it('with proposals says computing then writing and asks the model once', async () => {
    fetchInputMock.mockResolvedValue(input(500));
    requestCommentsMock.mockResolvedValue(new Map([['b1', 'La spesa è stata regolare tutto l\'anno.']]));
    const statuses: string[] = [];
    const answer = await answerBudgetReview('owner-a', '2027-02-10', (status) => statuses.push(status));
    expect(statuses).toEqual(['computing', 'writing']);
    expect(requestCommentsMock).toHaveBeenCalledTimes(1);
    expect(answer.table?.cards).toHaveLength(1);
    expect(answer.table?.cards[0].comment).toBe('La spesa è stata regolare tutto l\'anno.');
    expect(answer.content).toContain('La spesa è stata regolare');
  });

  it('a model that could not be had leaves code\'s reasons and the no-comment line', async () => {
    fetchInputMock.mockResolvedValue(input(500));
    requestCommentsMock.mockResolvedValue(null);
    const answer = await answerBudgetReview('owner-a', '2027-02-10', () => {});
    expect(answer.table?.cards[0].comment).toBeUndefined();
    expect(answer.table?.closing.at(-1)).toBe(BUDGET_REVIEW_NO_COMMENT_LINE);
    expect(answer.reviewedYear).toBe(YEAR);
  });

  it('a failed read rejects, before the model', async () => {
    fetchInputMock.mockRejectedValue(new Error('firestore down'));
    await expect(answerBudgetReview('owner-a', '2027-02-10', () => {})).rejects.toThrow('firestore down');
    expect(requestCommentsMock).not.toHaveBeenCalled();
  });
});
