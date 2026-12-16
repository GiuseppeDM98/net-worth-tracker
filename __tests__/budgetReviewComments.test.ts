/**
 * The model's half of the yearly budget review (lib/server/assistant/budgetReviewComments.ts): the request's
 * shape, the reading of the answer and the static system. The SDK is faked: no test calls the model.
 *
 * Seen RED on purpose, one mutation at a time (2026-12-16): an answer stopped on `max_tokens` read as
 * complete; the current year interpolated into the system.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));
// budgetNarrative → chartService → the client Firebase SDK.
vi.mock('@/lib/firebase/config', () => ({ db: {} }));
vi.mock('@/lib/utils/authFetch', () => ({ authenticatedFetch: vi.fn() }));
vi.mock('@/lib/services/dashboardOverviewInvalidation', () => ({ invalidateDashboardOverviewSummary: vi.fn() }));
vi.mock('firebase/firestore', () => ({ doc: vi.fn(), getDoc: vi.fn(), setDoc: vi.fn(), deleteField: vi.fn() }));

const { streamMock } = vi.hoisted(() => ({ streamMock: vi.fn() }));
vi.mock('@anthropic-ai/sdk', () => ({
  default: class AnthropicMock {
    beta = { messages: { stream: streamMock } };
  },
}));

import type Anthropic from '@anthropic-ai/sdk';
import { BUDGET_REVIEW_MODEL, SERVER_SIDE_FALLBACK_BETA } from '@/lib/constants/aiModels';
import { buildBudgetReview, type BudgetReview } from '@/lib/utils/budgetReview';
import { formatBudgetReviewForPrompt } from '@/lib/utils/budgetReviewAnswer';
import {
  BUDGET_REVIEW_MAX_TOKENS,
  BUDGET_REVIEW_SYSTEM,
  readBudgetReviewComments,
  requestBudgetReviewComments,
} from '@/lib/server/assistant/budgetReviewComments';
import { budgetItem, flat, reviewYear } from './fixtures/budgetReviewYear';

function review(year: number, amount: number): BudgetReview {
  const fixture = reviewYear({
    year,
    categories: [{ id: 'alimentari', name: 'Alimentari Okapi', type: 'variable' }],
    items: [budgetItem({ id: 'b-alim', categoryId: 'alimentari', categoryName: 'Alimentari Okapi', amount: 300 })],
    months: { alimentari: flat(amount) },
    previousMonths: { alimentari: flat(300) },
  });
  return buildBudgetReview({ year, config: fixture.config, categories: fixture.categories, expenses: fixture.expenses, changedItemIds: new Set() });
}

function message(text: string, stop: string = 'end_turn'): Anthropic.Beta.BetaMessage {
  return { model: BUDGET_REVIEW_MODEL, stop_reason: stop, content: [{ type: 'text', text }] } as unknown as Anthropic.Beta.BetaMessage;
}

beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
  vi.spyOn(console, 'info').mockImplementation(() => {});
});
afterEach(() => {
  vi.restoreAllMocks();
  streamMock.mockReset();
});

describe('the request', () => {
  it('asks Sonnet 5.5 once, with the fallback, adaptive thinking, effort high, the format and no tools', async () => {
    const subject = review(2026, 400);
    streamMock.mockReturnValue({ finalMessage: () => Promise.resolve(message(JSON.stringify({ comments: [{ ref: 'b1', text: 'Una frase.' }] }))) });
    const comments = await requestBudgetReviewComments(subject);
    expect(comments).toEqual(new Map([['b1', 'Una frase.']]));
    expect(streamMock).toHaveBeenCalledTimes(1);
    const request = streamMock.mock.calls[0][0];
    expect(request).toMatchObject({
      model: BUDGET_REVIEW_MODEL,
      betas: [SERVER_SIDE_FALLBACK_BETA],
      fallbacks: 'default',
      max_tokens: BUDGET_REVIEW_MAX_TOKENS,
      system: BUDGET_REVIEW_SYSTEM,
      thinking: { type: 'adaptive' },
      output_config: { effort: 'high', format: { type: 'json_schema' } },
      messages: [{ role: 'user', content: formatBudgetReviewForPrompt(subject) }],
    });
    expect(BUDGET_REVIEW_MODEL).toBe('claude-sonnet-5-5');
    expect(request.output_config.format.schema).toBeTruthy();
    expect(request).not.toHaveProperty('tools');
    expect(request).not.toHaveProperty('tool_choice');
  });

  it('answers null on a thrown SDK error', async () => {
    streamMock.mockImplementation(() => {
      throw new Error('overloaded');
    });
    await expect(requestBudgetReviewComments(review(2026, 400))).resolves.toBeNull();
  });
});

describe('the answer (readBudgetReviewComments)', () => {
  it('reads the sentences by ref, the first of a repeated ref winning', () => {
    const text = JSON.stringify({ comments: [{ ref: 'b1', text: 'Prima.' }, { ref: 'b2', text: 'Seconda.' }, { ref: 'b1', text: 'Ripetuta.' }] });
    expect(readBudgetReviewComments(message(text))).toEqual(new Map([['b1', 'Prima.'], ['b2', 'Seconda.']]));
  });

  it('is null on an answer cut at max_tokens, on a refusal, on a text that is not JSON, on a wrong shape', () => {
    const valid = JSON.stringify({ comments: [{ ref: 'b1', text: 'Una frase.' }] });
    expect(readBudgetReviewComments(message(valid, 'max_tokens'))).toBeNull();
    expect(readBudgetReviewComments(message(valid, 'refusal'))).toBeNull();
    expect(readBudgetReviewComments(message('Ecco i commenti: …'))).toBeNull();
    expect(readBudgetReviewComments(message(JSON.stringify({ comments: [{ ref: 'b1' }] })))).toBeNull();
  });
});

describe('the system (BUDGET_REVIEW_SYSTEM)', () => {
  it('holds no date: no ISO day, no run of four digits', () => {
    expect(BUDGET_REVIEW_SYSTEM).not.toMatch(/\d{4}-\d{2}-\d{2}/);
    expect(BUDGET_REVIEW_SYSTEM).not.toMatch(/\d{4}/);
  });

  it('is byte-identical across two imports, for two reviews of two years', async () => {
    streamMock.mockReturnValue({ finalMessage: () => Promise.resolve(message(JSON.stringify({ comments: [] }))) });
    await requestBudgetReviewComments(review(2025, 400));
    vi.resetModules();
    const again = await import('@/lib/server/assistant/budgetReviewComments');
    await again.requestBudgetReviewComments(review(2026, 500));
    const [first, second] = streamMock.mock.calls.map((call) => call[0].system);
    expect(first).toBe(second);
    expect(again.BUDGET_REVIEW_SYSTEM).toBe(BUDGET_REVIEW_SYSTEM);
  });
});
