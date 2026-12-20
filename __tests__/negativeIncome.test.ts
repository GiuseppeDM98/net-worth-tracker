/**
 * An income below zero is money paid, in every reader of the cashflow (2026-12-02). The app writes
 * one itself: a bond's rateo paid with a purchase, an income row of the dividend category. Read by
 * magnitude it was money received. One case for the whole class: dividends of 100, a rateo paid of
 * 60, a salary of 2000 → the dividends are 40, the income 2040 (by magnitude: 160 and 2160).
 * Each case seen red with `sideAmount` returning `Math.abs(expense.amount)`. Invented, round figures.
 */
import { describe, expect, it, vi } from 'vitest';
import type { BudgetItem } from '@/types/budget';
import type { Expense } from '@/types/expenses';

vi.mock('@/lib/firebase/config', () => ({ auth: { currentUser: null }, db: {} }));

import { prepareCashflowData } from '@/lib/services/pdfDataService';
import { buildAssistantRegisterContext, type AssistantRegisterContextInput } from '@/lib/utils/assistantRegisterContext';
import { collectMonthItemSpending, getActualForItem, getMonthActualForItem, getMonthlyActualsForItem, splitMonthActualForItem, splitYearActualForItem } from '@/lib/utils/budgetUtils';
import { buildIncomeComposition, buildSubCategoryComposition } from '@/lib/utils/cashflowComposition';
import { buildBudgetFlowData } from '@/lib/utils/cashflowSankey';
import { buildCategoryTimeSeries } from '@/lib/utils/cashflowTimeSeries';
import { computeTotalsPacing } from '@/lib/utils/comparisonDeltas';
import { buildEntityMonthlySeries, buildEntitySubCategoryDeltas, buildEntityYearRows, computeEntityRunRate } from '@/lib/utils/expenseEntityStats';
import { sideAmount } from '@/lib/utils/expenseGrouping';
import { detectMonthShocks } from '@/lib/utils/monthShock';
import { buildStory, earn, ordinaryMonth } from './fixtures/monthShockStories';
import { getItalyMonth, getItalyYear } from '@/lib/utils/dateHelpers';

const at = (iso: string) => new Date(`${iso}T12:00:00Z`);
const NOW = at('2026-03-31');
let nextId = 0;
const row = (fields: Partial<Expense>): Expense =>
  ({ id: `e-${(nextId += 1)}`, userId: 'u1', type: 'income', categoryId: 'cat-div', categoryName: 'Dividendi', currency: 'EUR', amount: 0, date: at('2026-03-10'), createdAt: NOW, updatedAt: NOW, ...fields }) as Expense;

const salary = row({ categoryId: 'cat-sal', categoryName: 'Stipendio', amount: 2000 });
const dividend = row({ amount: 100 });
const rateoPaid = row({ amount: -60, accruedOfTradeId: 't-1' });
const casa = row({ type: 'fixed', categoryId: 'cat-casa', categoryName: 'Casa', amount: -800 });
const MARCH = [salary, dividend, rateoPaid, casa];

const monthOf = (expense: Expense) => ({ year: getItalyYear(expense.date as Date), month: getItalyMonth(expense.date as Date) });
const dividendScope = { category: { expenseType: 'income' as const, key: 'cat-div' } };
const now = { year: 2026, month: 3 };

describe('an income below zero lowers its category and the income', () => {
  it('sideAmount: an income as signed, a spending by magnitude (a refund does not read negative)', () => {
    expect(sideAmount({ type: 'income', amount: -60 })).toBe(-60);
    expect(sideAmount({ type: 'income', amount: 60 })).toBe(60);
    expect(sideAmount({ type: 'variable', amount: -60 })).toBe(60);
    expect(sideAmount({ type: 'variable', amount: 60 })).toBe(60);
  });

  it('Analisi › Entrate nets the category, and leaves out one at or below zero', () => {
    expect(buildIncomeComposition(MARCH).map((slice) => [slice.name, slice.value])).toEqual([['Stipendio', 2000], ['Dividendi', 40]]);
    expect(buildIncomeComposition([salary, rateoPaid]).map((slice) => [slice.name, slice.percentage])).toEqual([['Stipendio', 100]]);
    expect(buildSubCategoryComposition(MARCH, dividendScope.category).map((slice) => slice.value)).toEqual([40]);
  });

  it('the flow by type carries the net income into Budget, whichever category the row empties', () => {
    const into = (expenses: Expense[]) => buildBudgetFlowData(expenses).links.filter((link) => link.source.includes('income')).map((link) => link.value);
    expect(into(MARCH)).toEqual([2000, 40]);
    // A lone rateo paid comes off the salary: the left side is the 1940 Periodo prints.
    expect(into([salary, rateoPaid, casa])).toEqual([1940]);
    expect(into([rateoPaid, casa])).toEqual([]);
  });

  it('the history by category and the comparison with the year before', () => {
    expect(buildCategoryTimeSeries(MARCH, 'month', 'income', 2026).series).toEqual([{ name: 'Stipendio', values: [2000] }, { name: 'Dividendi', values: [40] }]);

    const lastYear = row({ amount: -60, date: at('2025-03-10') });
    const pacing = computeTotalsPacing([...MARCH, lastYear], 2026, 2025, { kind: 'singleMonth', month: 3 }, monthOf);
    // A baseline below zero is no denominator: the euro delta stands alone.
    expect(pacing?.income).toEqual({ current: 2040, previous: -60, delta: 2100, deltaPercent: null });
  });

  it('the Scheda of the dividend category: total, share, years, months, subcategories', () => {
    const runRate = computeEntityRunRate(MARCH, dividendScope, { year: 2026, month: 3 }, 2026, now, monthOf);
    expect(runRate.periodTotal).toBe(40);
    expect(runRate.shareOfPeriodTotal).toBeCloseTo(40 / 2040, 10);
    expect(buildEntityYearRows(MARCH, dividendScope, 2026, now, monthOf)[0].total).toBe(40);
    expect(buildEntityMonthlySeries(MARCH, dividendScope, 24, 2026, now, monthOf).at(-1)?.value).toBe(40);
    // A category of one rateo paid is not an empty one.
    const window = { year: 2026, upToMonth: 3 };
    expect(buildEntitySubCategoryDeltas([rateoPaid], dividendScope.category, window, null, 2026, monthOf).map((delta) => delta.current)).toEqual([-60]);
  });

  it('an income goal, by type and by category, in every window Budget reads', () => {
    const goal = (fields: Partial<BudgetItem>) => ({ id: 'g', kind: 'income', scope: 'category', categoryId: 'cat-div', period: 'monthly', amount: 200, order: 0, ...fields }) as BudgetItem;
    const byCategory = goal({});
    expect(getActualForItem(byCategory, MARCH, 2026)).toBe(40);
    expect(getMonthActualForItem(byCategory, MARCH, 2026, 3)).toBe(40);
    expect(getMonthlyActualsForItem(byCategory, MARCH, 2026)[2]).toBe(40);
    expect(splitMonthActualForItem(byCategory, MARCH, 2026, 3, NOW)).toEqual({ spentToDate: 40, scheduled: 0 });
    expect(splitYearActualForItem(byCategory, MARCH, 2026, NOW)).toEqual({ spentToDate: 40, scheduled: 0 });
    expect(collectMonthItemSpending(byCategory, MARCH, 2026, 3).map((entry) => entry.amount)).toEqual([100, -60]);
    // By type the row is subtracted too: 2000 + 100 − 60.
    expect(getActualForItem(goal({ scope: 'type', expenseType: 'income' }), MARCH, 2026)).toBe(2040);
  });

  it('the PDF’s Cashflow', () => {
    expect(prepareCashflowData(MARCH, null)).toMatchObject({ totalIncome: 2040, totalExpenses: 800, netCashflow: 1240 });
  });

  it('Registra’s recent rows print it as signed, and it teaches no pattern', () => {
    const context = buildAssistantRegisterContext({
      now: NOW,
      categories: [{ id: 'cat-div', userId: 'u1', name: 'Dividendi', type: 'income', subCategories: [], createdAt: NOW, updatedAt: NOW }],
      assets: [],
      settings: {},
      costCenters: [],
      recentExpenses: [rateoPaid],
      month: { stats: null, budget: null, budgetFailed: false },
      ledgerReady: true,
      assetValueOf: () => 0,
    } as unknown as AssistantRegisterContextInput);
    expect(context.recent?.rows.map((line) => line.amount)).toEqual([-60]);
    // Seen red without `isAccruedRow` in the patterns' filter.
    expect(context.patterns).toEqual([]);
  });

  it('a month’s jolt names the category net of the rateo paid', () => {
    const rows = [...ordinaryMonth('2026-12'), earn('2026-12-20', 'Dividendi', 15000), earn('2026-12-21', 'Dividendi', -1000, { accruedOfTradeId: 't-1' })];
    expect(detectMonthShocks(buildStory({ rows })).shocks).toMatchObject([{ kind: 'income', total: 17000, amount: 14000, rows: [{ label: 'Dividendi', amount: 14000 }] }]);
  });
});
