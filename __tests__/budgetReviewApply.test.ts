/**
 * Applying ONE confirmed proposal of the yearly review (`lib/utils/budgetReviewApply.ts`): the three
 * refusals on a configuration that moved since the review, the ceiling already exceeded (only what adds to
 * the month is refused), and the ceiling lifted as a consequence of a raise, never by an annual change.
 */

import { describe, expect, it } from 'vitest';
import { applyBudgetReviewProposal, ceilingNeededFor } from '@/lib/utils/budgetReviewApply';
import type { BudgetItem } from '@/types/budget';
import { budgetItem } from './fixtures/budgetReviewYear';

const ITEMS: BudgetItem[] = [
  budgetItem({ id: 'b-alim', categoryId: 'alimentari', categoryName: 'Alimentari', amount: 400, order: 0 }),
  budgetItem({ id: 'b-vac', categoryId: 'vacanze', categoryName: 'Vacanze', amount: 300, order: 1 }),
  // A sub-category budget is a slice of its category: never in the month's sum.
  budgetItem({ id: 'b-sub', scope: 'subcategory', categoryId: 'casa', categoryName: 'Casa Okapi', subCategoryId: 'affitto', subCategoryName: 'Affitto', amount: 100, order: 2 }),
  budgetItem({ id: 'b-pal', categoryId: 'palestra', categoryName: 'Palestra', amount: 2400, period: 'annual', order: 0 }),
  budgetItem({ id: 't-var', scope: 'type', expenseType: 'variable', amount: 0, period: 'annual', order: 1 }),
];
// The monthly sum of ITEMS: 400 + 300.
const ALLOCATED = 700;

const change = (itemId: string, expectedAmount: number, amount: number) => ({ kind: 'change' as const, itemId, expectedAmount, amount });
const addition = (categoryId: string, period: 'monthly' | 'annual', amount: number) =>
  ({ kind: 'new' as const, categoryId, categoryName: 'Bollette Okapi', period, amount, newItemId: 'b-new' });

describe('the refusals on a configuration that moved (U10)', () => {
  const config = { items: ITEMS, overallMonthlyAmount: 2000 };

  it('changes the one amount and leaves every other field intact', () => {
    const result = applyBudgetReviewProposal(config, change('b-alim', 400, 450));
    expect(result).toEqual({
      status: 'ok',
      items: ITEMS.map((item) => (item.id === 'b-alim' ? { ...item, amount: 450 } : item)),
      overallMonthlyAmount: 2000,
      raisedOverallTo: null,
    });
  });

  it('refuses a budget no longer in the configuration', () => {
    expect(applyBudgetReviewProposal(config, change('b-gone', 400, 450))).toEqual({ status: 'gone' });
  });

  it('refuses an amount changed since the review, naming the one stored', () => {
    expect(applyBudgetReviewProposal(config, change('b-alim', 380, 450))).toEqual({ status: 'changed', currentAmount: 400 });
  });

  it('refuses a new budget for a category that got one meanwhile; a type budget does not count', () => {
    expect(applyBudgetReviewProposal(config, addition('alimentari', 'monthly', 100))).toEqual({ status: 'exists' });
    expect(applyBudgetReviewProposal(config, addition('bollette', 'monthly', 100)).status).toBe('ok');
  });

  it('compares the amounts in cents: 0.3 stored against 0.1 + 0.2 expected is the same budget', () => {
    const items = [budgetItem({ id: 'b-cent', categoryId: 'edicola', categoryName: 'Edicola Tapiro', amount: 0.3 })];
    expect(applyBudgetReviewProposal({ items, overallMonthlyAmount: undefined }, change('b-cent', 0.1 + 0.2, 10)).status).toBe('ok');
  });

  describe('on a configuration already over its ceiling', () => {
    const over = { items: ITEMS, overallMonthlyAmount: 500 };

    it('refuses a monthly raise and a new monthly budget', () => {
      expect(applyBudgetReviewProposal(over, change('b-alim', 400, 450))).toEqual({ status: 'invalid-before' });
      expect(applyBudgetReviewProposal(over, addition('bollette', 'monthly', 50))).toEqual({ status: 'invalid-before' });
    });

    it('passes a monthly cut and an annual change, the ceiling untouched', () => {
      const cut = applyBudgetReviewProposal(over, change('b-alim', 400, 350));
      expect(cut).toMatchObject({ status: 'ok', overallMonthlyAmount: 500, raisedOverallTo: null });
      const annual = applyBudgetReviewProposal(over, change('b-pal', 2400, 3000));
      expect(annual).toMatchObject({ status: 'ok', overallMonthlyAmount: 500, raisedOverallTo: null });
    });
  });
});

describe('the ceiling as a consequence (U11)', () => {
  it('leaves the ceiling alone when the raise fits', () => {
    const result = applyBudgetReviewProposal({ items: ITEMS, overallMonthlyAmount: 2000 }, change('b-alim', 400, 500));
    expect(result).toMatchObject({ status: 'ok', overallMonthlyAmount: 2000, raisedOverallTo: null });
  });

  it('lifts the ceiling to the new monthly sum rounded up to 10 € when the raise goes beyond it', () => {
    const result = applyBudgetReviewProposal({ items: ITEMS, overallMonthlyAmount: 750 }, change('b-alim', 400, 455));
    // 455 + 300 = 755 → 760.
    expect(result).toMatchObject({ status: 'ok', overallMonthlyAmount: 760, raisedOverallTo: 760 });
  });

  it('never moves the ceiling for an annual change', () => {
    const result = applyBudgetReviewProposal({ items: ITEMS, overallMonthlyAmount: 750 }, change('b-pal', 2400, 9000));
    expect(result).toMatchObject({ status: 'ok', overallMonthlyAmount: 750, raisedOverallTo: null });
  });

  it('has nothing to lift without a ceiling', () => {
    const result = applyBudgetReviewProposal({ items: ITEMS, overallMonthlyAmount: undefined }, change('b-alim', 400, 5000));
    expect(result).toMatchObject({ status: 'ok', overallMonthlyAmount: undefined, raisedOverallTo: null });
    expect(ceilingNeededFor(ITEMS, undefined)).toBeNull();
  });

  it('places a new monthly budget after the monthly ones and lifts the ceiling for it', () => {
    const result = applyBudgetReviewProposal({ items: ITEMS, overallMonthlyAmount: ALLOCATED }, addition('bollette', 'monthly', 45));
    if (result.status !== 'ok') throw new Error(result.status);
    expect(result.items.at(-1)).toEqual(budgetItem({ id: 'b-new', categoryId: 'bollette', categoryName: 'Bollette Okapi', amount: 45, order: 3 }));
    expect(result.raisedOverallTo).toBe(750);
  });
});
