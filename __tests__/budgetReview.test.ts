/**
 * The yearly budget review's rule (`lib/utils/budgetReview.ts`): the coverage amount, the two thresholds,
 * the annual rounding, the year-before guard, the six-month floor, the seasonal sentence's facts, the
 * payoffs and the new budgets. Every case runs on `__tests__/fixtures/budgetReviewYear.ts` (rows at noon,
 * the midnight edges by the Italian clock) and stays green under Europe/Rome, the machine's zone and UTC.
 */

import { describe, expect, it } from 'vitest';
import {
  budgetReviewWindow,
  budgetReviewYear,
  buildBudgetReview,
  coverageAmount,
  isBudgetReviewInvited,
  type BudgetReview,
  type BudgetReviewLine,
} from '@/lib/utils/budgetReview';
import { budgetItem, edge, flat, outside, payoff, reviewYear, type ReviewCategorySpec, type ReviewYearSpec } from './fixtures/budgetReviewYear';

const YEAR = 2026;

const CATEGORIES: ReviewCategorySpec[] = [
  { id: 'alimentari', name: 'Alimentari', type: 'variable' },
  { id: 'vacanze', name: 'Vacanze', type: 'variable' },
  { id: 'palestra', name: 'Palestra', type: 'variable' },
  { id: 'bollette', name: 'Bollette Okapi', type: 'fixed' },
  { id: 'auto', name: 'Auto Narvalo', type: 'debt' },
  { id: 'stipendio', name: 'Stipendio Fenicottero', type: 'income' },
  { id: 'giro', name: 'Giroconto Ornitorinco', type: 'transfer' },
];

function review(spec: Omit<ReviewYearSpec, 'year' | 'categories'> & { categories?: ReviewCategorySpec[] }, changed: string[] = []): BudgetReview {
  const fixture = reviewYear({ year: YEAR, categories: CATEGORIES, ...spec });
  return buildBudgetReview({
    year: YEAR,
    config: fixture.config,
    categories: fixture.categories,
    expenses: fixture.expenses,
    changedItemIds: new Set(changed),
  });
}

const lineOf = (result: BudgetReview, itemId: string): BudgetReviewLine => {
  const line = result.lines.find((candidate) => candidate.itemId === itemId);
  if (!line) throw new Error(`no line for ${itemId}`);
  return line;
};

// The account already had rows the year before: all twelve months of YEAR are counted.
const WITH_PREVIOUS_YEAR = { stipendio: flat(2000) };

describe('the monthly amount — coverage (U1)', () => {
  // Nine of the twelve months at or under 372: the ninth sorted month, rounded up to 10 €, is 380.
  const MONTHS = [300, 310, 320, 330, 340, 350, 360, 370, 372, 400, 410, 420];

  it('is the smallest multiple of 10 € the year respected in 75% of the months', () => {
    expect(coverageAmount(MONTHS)).toBe(380);
  });

  it('raises a budget of 300 € to 380 €, nine months covered at the new amount', () => {
    const result = review({
      items: [budgetItem({ id: 'b-alim', categoryId: 'alimentari', categoryName: 'Alimentari', amount: 300 })],
      months: { alimentari: MONTHS },
      previousMonths: { alimentari: flat(300) },
    });
    const line = lineOf(result, 'b-alim');
    expect(line.outcome).toEqual({ kind: 'proposal', direction: 'raise', target: 380, heldByPreviousYear: false });
    expect(line.counted).toBe(12);
    expect(line.coveredAtTarget).toBe(9);
    expect(line.overMonths).toBe(11);
    expect(line.median).toBe(355);
    expect(result.proposals).toHaveLength(1);
    expect(result.proposals[0]).toMatchObject({ ref: 'b1', kind: 'change', direction: 'raise', target: 380 });
  });
});

describe('the monthly thresholds — 20 € AND 15% (U2)', () => {
  const result = review({
    items: [
      budgetItem({ id: 'b-alim', categoryId: 'alimentari', categoryName: 'Alimentari', amount: 370 }),
      budgetItem({ id: 'b-vac', categoryId: 'vacanze', categoryName: 'Vacanze', amount: 200 }),
      budgetItem({ id: 'b-pal', categoryId: 'palestra', categoryName: 'Palestra', amount: 1000 }),
    ],
    months: { alimentari: flat(380), vacanze: flat(230), palestra: flat(1100) },
    previousMonths: WITH_PREVIOUS_YEAR,
  });

  it('keeps 370 € against a 380 € year: 10 € is under both thresholds', () => {
    expect(lineOf(result, 'b-alim').outcome).toEqual({ kind: 'keep', reason: 'in-line' });
  });

  it('raises 200 € to 230 €: 30 € is at least 20 € and at least 15%', () => {
    expect(lineOf(result, 'b-vac').outcome).toEqual({ kind: 'proposal', direction: 'raise', target: 230, heldByPreviousYear: false });
  });

  it('keeps 1000 € against an 1100 € year: 100 € is under 15%', () => {
    expect(lineOf(result, 'b-pal').outcome).toEqual({ kind: 'keep', reason: 'in-line' });
  });
});

describe('the annual amount — the total rounded up to 50 € (U3)', () => {
  const annual = (id: string, categoryId: string, name: string) =>
    budgetItem({ id, categoryId, categoryName: name, amount: 2400, period: 'annual' });

  it('on a full year lowers 2400 € to 1650 € for 1640 € spent, and keeps it for 2480 €', () => {
    const result = review({
      items: [annual('a-vac', 'vacanze', 'Vacanze'), annual('a-pal', 'palestra', 'Palestra')],
      months: { vacanze: [...new Array(11).fill(140), 100], palestra: [...new Array(11).fill(200), 280] },
      previousMonths: WITH_PREVIOUS_YEAR,
    });
    expect(lineOf(result, 'a-vac').total).toBe(1640);
    expect(lineOf(result, 'a-vac').outcome).toEqual({ kind: 'proposal', direction: 'lower', target: 1650, heldByPreviousYear: false });
    // 2500 € is 100 € away: under 360 €, 15% of 2400 €.
    expect(lineOf(result, 'a-pal').outcome).toEqual({ kind: 'keep', reason: 'in-line' });
  });

  it('on eight counted months raises for 3000 € spent but never cuts for 1000 €', () => {
    const fromMay = (amount: number) => [0, 0, 0, 0, ...new Array(8).fill(amount)];
    const result = review({
      items: [annual('a-vac', 'vacanze', 'Vacanze'), annual('a-pal', 'palestra', 'Palestra')],
      months: { vacanze: fromMay(375), palestra: fromMay(125) },
    });
    expect(result.counted).toBe(8);
    expect(lineOf(result, 'a-vac').outcome).toEqual({ kind: 'proposal', direction: 'raise', target: 3000, heldByPreviousYear: false });
    expect(lineOf(result, 'a-pal').outcome).toEqual({ kind: 'keep', reason: 'in-line' });
  });
});

describe('the year-before guard (U4)', () => {
  const item = budgetItem({ id: 'b-alim', categoryId: 'alimentari', categoryName: 'Alimentari', amount: 400 });

  it('keeps 400 € when the year asks 300 € and the year before asked 380 €', () => {
    const line = lineOf(review({ items: [item], months: { alimentari: flat(300) }, previousMonths: { alimentari: flat(380) } }), 'b-alim');
    expect(line.previousFloor).toBe(380);
    expect(line.outcome).toEqual({ kind: 'keep', reason: 'held' });
  });

  it('lowers to 340 €, not 300 €, when the year before asked 340 €', () => {
    const line = lineOf(review({ items: [item], months: { alimentari: flat(300) }, previousMonths: { alimentari: flat(340) } }), 'b-alim');
    expect(line.outcome).toEqual({ kind: 'proposal', direction: 'lower', target: 340, heldByPreviousYear: true });
  });

  it('has no guard when the year before counted five months: lowers to 300 €', () => {
    const line = lineOf(
      review({ items: [item], months: { alimentari: flat(300) }, previousMonths: { alimentari: [0, 0, 0, 0, 0, 0, 0, 380, 380, 380, 380, 380] } }),
      'b-alim',
    );
    expect(line.previousFloor).toBeNull();
    expect(line.previousTotal).toBeNull();
    expect(line.outcome).toEqual({ kind: 'proposal', direction: 'lower', target: 300, heldByPreviousYear: false });
  });
});

describe('the six-month floor and the budget with no spending (U5)', () => {
  it('proposes nothing on five counted months: every line too short, no new budget', () => {
    const fromAugust = (amount: number) => [0, 0, 0, 0, 0, 0, 0, amount, amount, amount, amount, amount];
    const result = review({
      items: [
        budgetItem({ id: 'b-alim', categoryId: 'alimentari', categoryName: 'Alimentari', amount: 100 }),
        budgetItem({ id: 'b-vac', categoryId: 'vacanze', categoryName: 'Vacanze', amount: 50 }),
      ],
      months: { alimentari: fromAugust(300), palestra: fromAugust(200) },
    });
    expect(result.counted).toBe(5);
    expect(result.lines.map((line) => line.outcome.kind)).toEqual(['too-short', 'too-short']);
    expect(result.proposals).toEqual([]);
  });

  it('makes a budget with no row a line, never a proposal', () => {
    const result = review({
      items: [budgetItem({ id: 'b-pal', categoryId: 'palestra', categoryName: 'Palestra', amount: 60 })],
      // The year has rows (an income): it is counted whole, the budget's category has none.
      months: { stipendio: flat(2000) },
      previousMonths: WITH_PREVIOUS_YEAR,
    });
    expect(lineOf(result, 'b-pal').outcome).toEqual({ kind: 'no-spend' });
    expect(result.proposals).toEqual([]);
  });
});

describe('the seasonal facts (U6)', () => {
  const result = review({
    items: [
      budgetItem({ id: 's-alim', categoryId: 'alimentari', categoryName: 'Alimentari', amount: 100 }),
      budgetItem({ id: 's-vac', categoryId: 'vacanze', categoryName: 'Vacanze', amount: 100 }),
      budgetItem({ id: 's-pal', categoryId: 'palestra', categoryName: 'Palestra', amount: 100 }),
    ],
    months: {
      // Three months over 100 € that hold 1050 € of 1500 €: 70%.
      alimentari: [50, 50, 50, 50, 50, 50, 350, 350, 350, 50, 50, 50],
      // Three months over 100 € that hold 600 € of 1500 €: 40%.
      vacanze: [100, 100, 100, 200, 100, 100, 200, 100, 100, 200, 100, 100],
      palestra: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 500, 500],
    },
    previousMonths: WITH_PREVIOUS_YEAR,
  });

  it('names three months when they hold at least 60% of the year', () => {
    expect(lineOf(result, 's-alim').seasonalMonths).toBe(3);
  });

  it('names none when the three months hold 40% of the year', () => {
    expect(lineOf(result, 's-vac').seasonalMonths).toBeNull();
  });

  it('keeps a budget spent in two months only as sparse, naming the two months', () => {
    const line = lineOf(result, 's-pal');
    expect(line.outcome).toEqual({ kind: 'keep', reason: 'sparse' });
    expect(line.seasonalMonths).toBe(2);
  });
});

describe('what the measure leaves out, and the year edges (U7)', () => {
  const result = review({
    items: [
      budgetItem({ id: 'b-auto', categoryId: 'auto', categoryName: 'Auto Narvalo', amount: 300 }),
      budgetItem({ id: 'b-giro', categoryId: 'giro', categoryName: 'Giroconto Ornitorinco', amount: 100 }),
      budgetItem({ id: 'b-alim', categoryId: 'alimentari', categoryName: 'Alimentari', amount: 100 }),
    ],
    months: { auto: flat(300), giro: flat(1000), alimentari: flat(100) },
    previousMonths: { alimentari: flat(100) },
    extra: [
      payoff('auto', `${YEAR}-03-10`, 12000),
      outside('auto', `${YEAR}-05-10`, 500),
      edge('alimentari', `${YEAR - 1}-12-31`, 60),
      edge('alimentari', `${YEAR}-01-01`, 40),
      edge('alimentari', `${YEAR}-12-31`, 70),
      edge('alimentari', `${YEAR + 1}-01-01`, 90),
    ],
  });

  it('keeps a payoff out of the months and names it with its date', () => {
    const line = lineOf(result, 'b-auto');
    expect(line.months).toEqual(flat(300));
    expect(line.payoffs).toEqual([{ dateIso: `${YEAR}-03-10`, amount: 12000 }]);
  });

  it('leaves a row «Fuori dal budget» and a transfer out of the months and the payoffs', () => {
    expect(lineOf(result, 'b-auto').months[4]).toBe(300);
    const transfer = lineOf(result, 'b-giro');
    expect(transfer.total).toBe(0);
    expect(transfer.payoffs).toEqual([]);
    expect(transfer.outcome).toEqual({ kind: 'no-spend' });
  });

  it('puts 31 December at 23:30 in the year and 1 January at 00:30 in the next', () => {
    const line = lineOf(result, 'b-alim');
    expect(line.months[0]).toBe(140);
    expect(line.months[11]).toBe(170);
    expect(line.total).toBe(100 * 12 + 40 + 70);
  });
});

describe('the new budgets (U8)', () => {
  const newCategories = (result: BudgetReview) => result.proposals.flatMap((proposal) => (proposal.kind === 'new' ? [proposal.line] : []));
  const months = (count: number, amount: number) => [...new Array(count).fill(amount), ...new Array(12 - count).fill(0)];

  it('proposes three of five unbudgeted categories, the largest first, each with its period', () => {
    const result = review({
      items: [],
      categories: [...CATEGORIES, { id: 'cinema', name: 'Cinema Axolotl', type: 'variable' }],
      months: {
        alimentari: months(10, 200), // 2000 €, ten months → monthly
        vacanze: months(6, 300), // 1800 €, six months of twelve → annual
        palestra: months(3, 500), // 1500 €, three months → annual
        bollette: flat(50), // 600 €
        cinema: flat(30), // 360 €
      },
      previousMonths: WITH_PREVIOUS_YEAR,
    });
    const added = newCategories(result);
    expect(added.map((line) => line.categoryId)).toEqual(['alimentari', 'vacanze', 'palestra']);
    expect(added[0]).toMatchObject({ period: 'monthly', target: 200, monthsWithSpend: 10, coveredAtTarget: 12 });
    expect(added[1]).toMatchObject({ period: 'annual', target: 1800, monthsWithSpend: 6, coveredAtTarget: null });
    expect(added[2]).toMatchObject({ period: 'annual', target: 1500, monthsWithSpend: 3 });
    expect(result.proposals.map((proposal) => proposal.ref)).toEqual(['b1', 'b2', 'b3']);
  });

  it('skips a category with a sub-category budget, an income, a debt and one under 100 €; a type budget does not block', () => {
    const result = review({
      items: [
        budgetItem({ id: 'b-sub', scope: 'subcategory', categoryId: 'casa', categoryName: 'Casa Okapi', subCategoryId: 'affitto', subCategoryName: 'Affitto', amount: 900 }),
        budgetItem({ id: 't-var', scope: 'type', expenseType: 'variable', amount: 500 }),
      ],
      categories: [
        ...CATEGORIES,
        { id: 'casa', name: 'Casa Okapi', type: 'fixed', subCategories: [{ id: 'affitto', name: 'Affitto' }] },
        { id: 'edicola', name: 'Edicola Tapiro', type: 'variable' },
        { id: 'svago', name: 'Svago Quokka', type: 'variable' },
      ],
      months: { casa: flat(900), auto: flat(400), stipendio: flat(2000), edicola: months(2, 40), svago: flat(250) },
      previousMonths: WITH_PREVIOUS_YEAR,
    });
    expect(newCategories(result).map((line) => line.categoryId)).toEqual(['svago']);
    expect(newCategories(result)[0]).toMatchObject({ period: 'monthly', target: 250 });
  });

  it('proposes no annual budget on ten counted months: a sparse category gets none', () => {
    const fromMarch = (amount: number) => [0, 0, ...new Array(10).fill(amount)];
    const result = review({
      items: [],
      months: { alimentari: fromMarch(100), vacanze: [0, 0, 300, 0, 300, 0, 300, 0, 300, 0, 300, 300] },
    });
    expect(result.counted).toBe(10);
    expect(newCategories(result).map((line) => line.categoryId)).toEqual(['alimentari']);
  });
});

describe('the review window (U12)', () => {
  it('is closed on 1–3 January, due from 4 January to the end of February, open otherwise', () => {
    expect(budgetReviewWindow('2027-01-01')).toBe('closed');
    expect(budgetReviewWindow('2027-01-03')).toBe('closed');
    expect(budgetReviewWindow('2027-01-04')).toBe('due');
    expect(budgetReviewWindow('2027-02-28')).toBe('due');
    expect(budgetReviewWindow('2027-03-01')).toBe('open');
    expect(budgetReviewWindow('2027-12-31')).toBe('open');
  });

  it('reviews the last closed year, and stops inviting once that year is reviewed', () => {
    expect(budgetReviewYear('2027-01-04')).toBe(2026);
    expect(isBudgetReviewInvited('2027-01-04', undefined)).toBe(true);
    expect(isBudgetReviewInvited('2027-01-04', 2025)).toBe(true);
    expect(isBudgetReviewInvited('2027-01-04', 2026)).toBe(false);
    expect(isBudgetReviewInvited('2027-03-01', undefined)).toBe(false);
  });
});
