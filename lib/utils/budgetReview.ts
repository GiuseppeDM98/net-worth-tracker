/**
 * The yearly review of the budgets: what each expense budget should become after a closed Italian year,
 * and the facts its reason is told with. Pure — the rows, the configuration and the categories come in,
 * nothing is read — and never the writer: `budgetReviewApply.ts` applies ONE confirmed proposal.
 *
 * The measure is the Budget page's (`getMonthlyActualsForItem`, through the ONE gate `countsTowardBudget`)
 * minus the loan payoffs, which a year does not repeat. It is not the «Revisione delle spese»'s typical
 * month (that one includes the rows «Fuori dal budget») nor `getDefaultAmount`'s (one year ÷ 12).
 */

import type { BudgetConfig, BudgetItem, BudgetPeriod } from '@/types/budget';
import { EXPENSE_TYPE_LABELS, type Expense, type ExpenseCategory } from '@/types/expenses';
import { budgetItemLabel, expenseMatchesItem, getMonthlyActualsForItem } from '@/lib/utils/budgetUtils';
import { REVIEW_RISE_MIN_EUR, REVIEW_RISE_MIN_SHARE } from '@/lib/utils/spendingReview';
import { roundToCents } from '@/lib/utils/cents';
import { getItalyDateIso, getItalyMonthYear, toDate } from '@/lib/utils/dateHelpers';

/** A monthly amount must have been respected in this share of the counted months. */
export const BUDGET_REVIEW_COVERAGE = 0.75;
/** Under this many counted months the year is too short to propose anything. */
export const BUDGET_REVIEW_MIN_MONTHS = 6;
export const BUDGET_REVIEW_MONTHLY_STEP = 10;
export const BUDGET_REVIEW_ANNUAL_STEP = 50;
export const BUDGET_REVIEW_ANNUAL_MIN_EUR = 100;
/** New budgets: how many at most, and the year's spending a category needs to be offered one. */
export const BUDGET_REVIEW_NEW_MAX = 3;
export const BUDGET_REVIEW_NEW_MIN_YEAR_EUR = 100;
/** «Seasonal»: a monthly budget exceeded in 2..this many months that hold this share of the year. */
export const BUDGET_REVIEW_SEASONAL_MAX_MONTHS = 4;
export const BUDGET_REVIEW_SEASONAL_SHARE = 0.6;
/** Proposals shown in one review; the rest is counted (`overflow`). */
export const BUDGET_REVIEW_MAX_PROPOSALS = 20;

export type BudgetReviewDirection = 'raise' | 'lower';

export type BudgetReviewOutcome =
  | { kind: 'proposal'; direction: BudgetReviewDirection; target: number; heldByPreviousYear: boolean }
  /** `in-line`: under the threshold · `held`: the year before forbids the cut · `sparse`: spending in too few months for a monthly amount. */
  | { kind: 'keep'; reason: 'in-line' | 'held' | 'sparse' }
  | { kind: 'no-spend' }
  | { kind: 'too-short' };

export interface BudgetReviewPayoff {
  dateIso: string;
  amount: number;
}

export interface BudgetReviewLine {
  itemId: string;
  label: string;
  period: BudgetPeriod;
  /** The item's amount today. */
  current: number;
  /** The amount or the period changed during the year (budgetHistory): the reason says «il budget di oggi». */
  currentIsTodays: boolean;
  /** Months counted, ending in December. */
  counted: number;
  /** The counted months' spending, oldest first, payoffs out. */
  months: number[];
  total: number;
  /** Median of the counted months. */
  median: number;
  /** Counted months above `current` (monthly items). */
  overMonths: number;
  /** Counted months at or under the proposed amount; null without a proposal or for an annual item. */
  coveredAtTarget: number | null;
  /** The year before: its total, and the amount its own months would have asked; null when it is too short. */
  previousTotal: number | null;
  previousFloor: number | null;
  payoffs: BudgetReviewPayoff[];
  /** Months the spending is concentrated in, when the seasonal sentence applies. */
  seasonalMonths: number | null;
  outcome: BudgetReviewOutcome;
}

export interface BudgetReviewNewLine {
  categoryId: string;
  categoryName: string;
  period: BudgetPeriod;
  target: number;
  counted: number;
  total: number;
  monthsWithSpend: number;
  median: number;
  coveredAtTarget: number | null;
}

export type BudgetReviewProposal =
  | { ref: string; kind: 'change'; line: BudgetReviewLine; direction: BudgetReviewDirection; target: number }
  | { ref: string; kind: 'new'; line: BudgetReviewNewLine; target: number };

export interface BudgetReview {
  year: number;
  /** Months counted in `year`; 0 when the year has no row. */
  counted: number;
  /** Every expense budget with an existing category (or of type scope), in the configuration's order. */
  lines: BudgetReviewLine[];
  /** At most `BUDGET_REVIEW_MAX_PROPOSALS`: the changes in the configuration's order, then the new budgets; refs `b1`, `b2`, … */
  proposals: BudgetReviewProposal[];
  /** Proposals beyond the cap. */
  overflow: number;
  incomeTargets: number;
  /** Budgets whose category or sub-category no longer exists: never touched, counted. */
  orphans: number;
}

export interface BudgetReviewInput {
  year: number;
  config: Pick<BudgetConfig, 'items'> | null;
  categories: readonly ExpenseCategory[];
  /** Every row of `year` and of `year − 1` (Italian years), as read: any type, payoffs included. */
  expenses: readonly Expense[];
  /** Items whose amount or period changed during `year` (budgetHistory); empty when the history is missing. */
  changedItemIds: ReadonlySet<string>;
}

// Math.max: Math.ceil(-1e-9) is -0, and a test's `toBe(0)` (Object.is) refuses it.
const ceilToStep = (value: number, step: number): number => Math.max(0, Math.ceil(roundToCents(value) / step - 1e-9) * step);
const sum = (values: readonly number[]): number => roundToCents(values.reduce((total, value) => total + value, 0));

function median(values: readonly number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return roundToCents(sorted.length % 2 === 1 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2);
}

/** The first month (1–12) of `year` that holds a row of any kind; null when the year has none. */
function firstMonthWithRows(expenses: readonly Expense[], year: number): number | null {
  let first: number | null = null;
  for (const expense of expenses) {
    const { month, year: rowYear } = getItalyMonthYear(toDate(expense.date));
    if (rowYear === year && (first === null || month < first)) first = month;
  }
  return first;
}

/** Months counted in `year`: all twelve when the account already had rows the year before, otherwise from its first row. */
export function countedMonthsOf(expenses: readonly Expense[], year: number): number {
  const first = firstMonthWithRows(expenses, year);
  if (first === null) return 0;
  return firstMonthWithRows(expenses, year - 1) !== null ? 12 : 13 - first;
}

/** The smallest multiple of the monthly step respected in `BUDGET_REVIEW_COVERAGE` of the months. */
export function coverageAmount(months: readonly number[]): number {
  if (months.length === 0) return 0;
  const sorted = months.map(roundToCents).sort((a, b) => a - b);
  const kth = sorted[Math.ceil(BUDGET_REVIEW_COVERAGE * sorted.length - 1e-9) - 1];
  return ceilToStep(kth, BUDGET_REVIEW_MONTHLY_STEP);
}

const threshold = (current: number, minEur: number): number => Math.max(minEur, roundToCents(REVIEW_RISE_MIN_SHARE * current));

function decide(current: number, target: number, floor: number | null, minEur: number, mayLower: boolean): BudgetReviewOutcome {
  const min = threshold(current, minEur);
  if (target - current >= min) return { kind: 'proposal', direction: 'raise', target, heldByPreviousYear: false };
  if (current - target < min || !mayLower) return { kind: 'keep', reason: 'in-line' };
  const guarded = floor === null ? target : Math.max(target, floor);
  if (current - guarded >= min) return { kind: 'proposal', direction: 'lower', target: guarded, heldByPreviousYear: guarded > target };
  return { kind: 'keep', reason: 'held' };
}

function seasonalMonthsOf(months: readonly number[], current: number, total: number): number | null {
  const over = months.filter((value) => value > current);
  if (over.length < 2 || over.length > BUDGET_REVIEW_SEASONAL_MAX_MONTHS) return null;
  return sum(over) >= BUDGET_REVIEW_SEASONAL_SHARE * total ? over.length : null;
}

interface YearView {
  rows: readonly Expense[];
  counted: number;
  previousCounted: number;
}

function reviewItem(item: BudgetItem, year: number, view: YearView, all: readonly Expense[], changed: boolean): BudgetReviewLine {
  const months = getMonthlyActualsForItem(item, view.rows as Expense[], year).slice(12 - view.counted).map(roundToCents);
  const previousMonths = getMonthlyActualsForItem(item, view.rows as Expense[], year - 1).slice(12 - view.previousCounted).map(roundToCents);
  const total = sum(months);
  const previousEnough = view.previousCounted >= BUDGET_REVIEW_MIN_MONTHS;
  const monthly = item.period === 'monthly';

  const payoffs = all
    .filter((expense) => expense.isDebtPayoff === true && getItalyMonthYear(toDate(expense.date)).year === year && expenseMatchesItem(expense as Expense, item))
    .map((expense) => ({ dateIso: getItalyDateIso(toDate(expense.date)), amount: roundToCents(Math.abs(expense.amount)) }))
    .sort((a, b) => a.dateIso.localeCompare(b.dateIso));

  let outcome: BudgetReviewOutcome;
  let previousFloor: number | null = null;
  let seasonal: number | null = null;
  if (view.counted < BUDGET_REVIEW_MIN_MONTHS) {
    outcome = { kind: 'too-short' };
  } else if (total === 0) {
    outcome = { kind: 'no-spend' };
  } else if (monthly) {
    const target = coverageAmount(months);
    previousFloor = previousEnough ? coverageAmount(previousMonths) : null;
    if (target === 0) {
      outcome = { kind: 'keep', reason: 'sparse' };
      seasonal = months.filter((value) => value > 0).length;
    } else {
      outcome = decide(item.amount, target, previousFloor, REVIEW_RISE_MIN_EUR, true);
      seasonal = seasonalMonthsOf(months, item.amount, total);
    }
  } else {
    const target = ceilToStep(total, BUDGET_REVIEW_ANNUAL_STEP);
    previousFloor = view.previousCounted === 12 ? ceilToStep(sum(previousMonths), BUDGET_REVIEW_ANNUAL_STEP) : null;
    outcome = decide(item.amount, target, previousFloor, BUDGET_REVIEW_ANNUAL_MIN_EUR, view.counted === 12);
  }

  return {
    itemId: item.id,
    // A type-scope item has no category name: `budgetItemLabel` would print the id («variable»).
    label: item.scope === 'type' && item.expenseType ? EXPENSE_TYPE_LABELS[item.expenseType] : budgetItemLabel(item),
    period: item.period,
    current: item.amount,
    currentIsTodays: changed,
    counted: view.counted,
    months,
    total,
    median: median(months),
    overMonths: months.filter((value) => value > item.amount).length,
    coveredAtTarget: monthly && outcome.kind === 'proposal' ? months.filter((value) => value <= outcome.target).length : null,
    previousTotal: previousEnough ? sum(previousMonths) : null,
    previousFloor,
    payoffs,
    seasonalMonths: seasonal,
    outcome,
  };
}

function isOrphan(item: BudgetItem, categories: readonly ExpenseCategory[]): boolean {
  if (item.scope === 'type') return false;
  const category = categories.find((candidate) => candidate.id === item.categoryId);
  if (!category) return true;
  return item.scope === 'subcategory' && !category.subCategories.some((sub) => sub.id === item.subCategoryId);
}

function newBudgetLines(input: BudgetReviewInput, view: YearView): BudgetReviewNewLine[] {
  if (view.counted < BUDGET_REVIEW_MIN_MONTHS) return [];
  const items = input.config?.items ?? [];
  const lines: BudgetReviewNewLine[] = [];
  for (const category of input.categories) {
    // A debt category is an instalment, not a spending to contain (owner, 2026-12-06).
    if (category.type === 'income' || category.type === 'transfer' || category.type === 'debt') continue;
    // A type-scope budget that covers the category does not block the proposal (owner, 2026-12-06).
    if (items.some((item) => item.scope !== 'type' && item.categoryId === category.id)) continue;
    const probe: BudgetItem = { id: `new:${category.id}`, kind: 'expense', scope: 'category', period: 'monthly', categoryId: category.id, categoryName: category.name, amount: 0, order: 0 };
    const months = getMonthlyActualsForItem(probe, view.rows as Expense[], input.year).slice(12 - view.counted).map(roundToCents);
    const total = sum(months);
    if (total < BUDGET_REVIEW_NEW_MIN_YEAR_EUR) continue;
    const monthsWithSpend = months.filter((value) => value > 0).length;
    const monthlyTarget = coverageAmount(months);
    // The PERIOD follows the months with spending, not the amount: `coverageAmount` is already above zero with
    // spending in four months of twelve, and a budget for those is annual.
    if (monthsWithSpend >= Math.ceil(BUDGET_REVIEW_COVERAGE * view.counted - 1e-9)) {
      lines.push({ categoryId: category.id, categoryName: category.name, period: 'monthly', target: monthlyTarget, counted: view.counted, total, monthsWithSpend, median: median(months), coveredAtTarget: months.filter((value) => value <= monthlyTarget).length });
    } else if (view.counted === 12) {
      lines.push({ categoryId: category.id, categoryName: category.name, period: 'annual', target: ceilToStep(total, BUDGET_REVIEW_ANNUAL_STEP), counted: 12, total, monthsWithSpend, median: median(months), coveredAtTarget: null });
    }
  }
  return lines
    .sort((a, b) => b.total - a.total || a.categoryName.localeCompare(b.categoryName, 'it'))
    .slice(0, BUDGET_REVIEW_NEW_MAX);
}

export function buildBudgetReview(input: BudgetReviewInput): BudgetReview {
  const { year, categories, expenses, changedItemIds } = input;
  const items = input.config?.items ?? [];
  const view: YearView = {
    // A payoff is all principal repaid at once: the year does not repeat it.
    rows: expenses.filter((expense) => expense.isDebtPayoff !== true),
    counted: countedMonthsOf(expenses, year),
    previousCounted: countedMonthsOf(expenses, year - 1),
  };

  const expenseItems = items.filter((item) => item.kind === 'expense' && item.amount > 0);
  const reviewable = expenseItems.filter((item) => !isOrphan(item, categories));
  const lines = reviewable.map((item) => reviewItem(item, year, view, expenses, changedItemIds.has(item.id)));

  const changes: Omit<Extract<BudgetReviewProposal, { kind: 'change' }>, 'ref'>[] = [];
  for (const line of lines) {
    if (line.outcome.kind === 'proposal') changes.push({ kind: 'change', line, direction: line.outcome.direction, target: line.outcome.target });
  }
  const additions = newBudgetLines(input, view).map((line) => ({ kind: 'new' as const, line, target: line.target }));
  const all = [...changes, ...additions];

  return {
    year,
    counted: view.counted,
    lines,
    proposals: all.slice(0, BUDGET_REVIEW_MAX_PROPOSALS).map((proposal, index) => ({ ...proposal, ref: `b${index + 1}` })),
    overflow: Math.max(0, all.length - BUDGET_REVIEW_MAX_PROPOSALS),
    incomeTargets: items.filter((item) => item.kind === 'income').length,
    orphans: expenseItems.length - reviewable.length,
  };
}

/** The year a review run on `todayIso` looks at: the last closed Italian year. */
export function budgetReviewYear(todayIso: string): number {
  return Number(todayIso.slice(0, 4)) - 1;
}

export type BudgetReviewWindow = 'closed' | 'due' | 'open';

/**
 * Where today falls for the review of the last closed year: `closed` on 1–3 January (the emails of December
 * are still reading the budgets of December), `due` from 4 January to the end of February (the invite's
 * window), `open` on every other day (on demand only).
 */
export function budgetReviewWindow(todayIso: string): BudgetReviewWindow {
  const month = Number(todayIso.slice(5, 7));
  const day = Number(todayIso.slice(8, 10));
  if (month === 1 && day <= 3) return 'closed';
  return month <= 2 ? 'due' : 'open';
}

/** The invite shows: inside the window, for a year not reviewed yet. */
export function isBudgetReviewInvited(todayIso: string, reviewedYear: number | undefined): boolean {
  return budgetReviewWindow(todayIso) === 'due' && reviewedYear !== budgetReviewYear(todayIso);
}
