/**
 * The yearly budget review's invites (`lib/utils/budgetReviewInvite.ts`): the gate every invite reads, the read the
 * Assistente makes only inside the window, the yearly email's year from the raw document, the message and route an
 * invite sends, and «Non ora» per owner, per year and per browser.
 *
 * Seen RED (2026-12-17): with `hasExpenseBudget`'s test dropped from `resolveBudgetReviewInvite` (income targets
 * only, an expense budget of 0 € and `items` null were invited); with the snooze key written without the year
 * (another year read as snoozed).
 */

import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { BudgetItem } from '@/types/budget';
import {
  BUDGET_REVIEW_HREF,
  budgetReviewPrompt,
  budgetReviewRoute,
  hasExpenseBudget,
  isBudgetReviewReadDue,
  isBudgetReviewSnoozed,
  resolveBudgetReviewInvite,
  snoozeBudgetReview,
} from '@/lib/utils/budgetReviewInvite';
import { budgetReviewEmailYear } from '@/lib/utils/budgetReviewEmail';

type Item = Pick<BudgetItem, 'kind' | 'amount'>;

const EXPENSE: Item = { kind: 'expense', amount: 400 };
const INCOME: Item = { kind: 'income', amount: 2500 };
const ZERO: Item = { kind: 'expense', amount: 0 };

function invite(todayIso: string, overrides: Partial<Parameters<typeof resolveBudgetReviewInvite>[0]> = {}) {
  return resolveBudgetReviewInvite({ todayIso, items: [EXPENSE, INCOME], reviewedYear: undefined, assistantShown: true, ...overrides });
}

describe('resolveBudgetReviewInvite', () => {
  it('invites the closed year from 4 January to the end of February', () => {
    expect(invite('2027-01-04')).toEqual({ year: 2026 });
    expect(invite('2027-02-28')).toEqual({ year: 2026 });
  });

  it('is silent on 1–3 January and from 1 March', () => {
    expect(invite('2027-01-03')).toBeNull();
    expect(invite('2027-03-01')).toBeNull();
  });

  it('is silent once the closed year is reviewed', () => {
    expect(invite('2027-01-15', { reviewedYear: 2026 })).toBeNull();
    // An older review does not count: the closed year is the one to review.
    expect(invite('2027-01-15', { reviewedYear: 2025 })).toEqual({ year: 2026 });
  });

  it('needs an expense budget above zero', () => {
    expect(invite('2027-01-15', { items: [INCOME] })).toBeNull();
    expect(invite('2027-01-15', { items: [ZERO] })).toBeNull();
    expect(invite('2027-01-15', { items: null })).toBeNull();
    expect(invite('2027-01-15', { items: undefined })).toBeNull();
  });

  it('is silent where the Assistente is not shown', () => {
    expect(invite('2027-01-15', { assistantShown: false })).toBeNull();
  });
});

describe('isBudgetReviewReadDue', () => {
  it('reads the configuration only inside the window and only where the Assistente is shown', () => {
    expect(isBudgetReviewReadDue('2027-01-04', true)).toBe(true);
    expect(isBudgetReviewReadDue('2027-03-01', true)).toBe(false);
    expect(isBudgetReviewReadDue('2027-01-03', true)).toBe(false);
    expect(isBudgetReviewReadDue('2027-01-04', false)).toBe(false);
  });
});

describe('budgetReviewEmailYear', () => {
  it('is the email year when the document holds an expense budget not reviewed', () => {
    expect(budgetReviewEmailYear({ items: [{ id: 'a', scope: 'category', categoryId: 'c', kind: 'expense', period: 'monthly', amount: 400 }] }, 2026)).toBe(2026);
  });

  it('gives a historical item without kind its expense', () => {
    expect(budgetReviewEmailYear({ items: [{ id: 'a', scope: 'category', categoryId: 'c', monthlyAmount: 300 }] }, 2026)).toBe(2026);
  });

  it('is undefined when the year is reviewed, with income targets only, or without a document', () => {
    const items = [{ id: 'a', scope: 'category', categoryId: 'c', kind: 'expense', period: 'monthly', amount: 400 }];
    expect(budgetReviewEmailYear({ items, reviewedYear: 2026 }, 2026)).toBeUndefined();
    expect(budgetReviewEmailYear({ items: [{ id: 'b', scope: 'category', categoryId: 's', kind: 'income', period: 'monthly', amount: 2500 }] }, 2026)).toBeUndefined();
    expect(budgetReviewEmailYear({ userId: 'u', reviewedYear: 2025 }, 2026)).toBeUndefined();
    expect(budgetReviewEmailYear(undefined, 2026)).toBeUndefined();
  });
});

describe('the message an invite sends', () => {
  it('is one sentence with the year, read as the review of that year without the router', () => {
    expect(budgetReviewPrompt(2026)).toBe('Rivediamo i budget del 2026.');
    expect(budgetReviewRoute(2026)).toEqual({ intent: 'budget_review', period: { kind: 'year', year: 2026 }, webSearch: false });
    expect(BUDGET_REVIEW_HREF).toBe('/dashboard/assistant?revisione=budget');
  });

  it('hasExpenseBudget reads the kind and the amount', () => {
    expect(hasExpenseBudget([EXPENSE])).toBe(true);
    expect(hasExpenseBudget([INCOME, ZERO])).toBe(false);
    expect(hasExpenseBudget([])).toBe(false);
  });
});

describe('«Non ora»', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  function stubStorage() {
    const store = new Map<string, string>();
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => void store.set(key, value),
    });
    return store;
  }

  it('snoozes that owner and that year only', () => {
    const store = stubStorage();
    expect(isBudgetReviewSnoozed('owner-a', 2026)).toBe(false);
    snoozeBudgetReview('owner-a', 2026);
    expect(store.get('budget_review_snoozed_owner-a_2026')).toBe('true');
    expect(isBudgetReviewSnoozed('owner-a', 2026)).toBe(true);
    expect(isBudgetReviewSnoozed('owner-a', 2027)).toBe(false);
    expect(isBudgetReviewSnoozed('owner-b', 2026)).toBe(false);
  });

  it('never throws without storage, and never reads as snoozed', () => {
    vi.stubGlobal('localStorage', {
      getItem: () => {
        throw new Error('SecurityError');
      },
      setItem: () => {
        throw new Error('QuotaExceededError');
      },
    });
    expect(isBudgetReviewSnoozed('owner-a', 2026)).toBe(false);
    expect(() => snoozeBudgetReview('owner-a', 2026)).not.toThrow();
  });
});

// The Assistente's first load carries none of the invite's reading (2026-12-17): the invite shows two months a
// year, so the configuration's read, the Budget's sentences and the review's rule travel in the chunk the empty
// chat loads on demand (`BudgetReviewInviteGate`). Statically imported, they put 9,3 KB gz on every visit of
// /dashboard/assistant (766,7 → 776,0, over its 767 ceiling). A dynamic `import()` is not a `from`, so it passes.
// Seen RED on the code as first merged: the page imported `useBudgetConfigQuery` and `budgetReview`, the gate
// `budgetReview` and `budgetUtils`.
describe('module hygiene of the invites', () => {
  const importsOf = (path: string) => [...readFileSync(path, 'utf8').matchAll(/from\s+['"]([^'"]+)['"]/g)].map((m) => m[1]);
  const HEAVY = /(?:\/budgetReview|\/budgetNarrative|\/budgetUtils|\/budgetService|\/useBudgetConfigQuery|\/BudgetReviewInviteCard|\/BudgetReviewInviteGate)$/;

  it('the Assistente page and its conversation tile import nothing heavy of the invite', () => {
    for (const path of ['components/assistant/AssistantPageClient.tsx', 'components/assistant/AssistantConversazioneTile.tsx']) {
      expect(importsOf(path).filter((spec) => HEAVY.test(spec)), path).toEqual([]);
    }
  });

  it('the gate and the window import nothing that reads or narrates a budget', () => {
    expect(importsOf('lib/utils/budgetReviewInvite.ts').filter((spec) => HEAVY.test(spec))).toEqual([]);
    expect(importsOf('lib/utils/budgetReviewWindow.ts')).toEqual([]);
  });
});
