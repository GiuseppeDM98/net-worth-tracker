# ESP-05 — Yearly budget review, the rule: what each budget should become, and why, computed by code

> Series `doc/esperienza/` (index: [README.md](README.md)). Depends on: nothing. Feeds ESP-06 (the config's key and
> the history reader), ESP-07 (the Assistente's mode), ESP-08 (the card), ESP-09 (the invites) through contract C4
> (`lib/utils/budgetReview.ts`), C5 (`lib/utils/budgetReviewApply.ts`) and C6 (the sentences in
> `lib/utils/budgetNarrative.ts`). Written on 2026-12-05; every `file:line` is cited @ a17ae44d (the function's
> name is the anchor). Owner's point 6; decisions 27, 30–36.

## 1. The problem today (evidence on the code)

- **A budget has one amount and nothing ever proposes another.** `types/budget.ts › BudgetItem` (28–44) holds
  `amount` with no date; `BudgetItemDialog` suggests an amount only for a NEW budget
  (`components/cashflow/budget/BudgetItemDialog.tsx`, 156, 236), from `budgetUtils.ts › getDefaultAmount` (295–316):
  the most recent prior year with data, divided by twelve, with no reason.
- **No function measures a closed year per budget and says a direction.** `getMonthlyActualsForItem` (150–163) and
  `getActualForItem` (130–143) give the raw sums; `buildBudgetComparison` (326–372) has no production caller.
- **The three «typical» rules of the app are not this one**: `getDefaultAmount` (one year ÷ 12),
  `buildBudgetComparison` (mean of yearly totals), `lib/utils/spendingReview.ts › buildSpendingReview` (median of
  the month totals, mean per category, «Fuori dal budget» rows included).
- **A loan payoff counts in its category's actual**: `countsTowardBudget` (85–88) does not look at
  `Expense.isDebtPayoff` — right for the month's ceiling, wrong for a rule that asks what a year will repeat.
- **No year-bounds helper exists**: `assistantMonthContextService.ts:948` writes
  `getItalyMonthRangeBoundsUtc(year, 1, 12)` inline (`lib/utils/dateHelpers.ts`, 175–186).
- **`expenseMatchesItem`** (`budgetUtils.ts`, 98–119) is module-private.
- **Two sentences are wrong today**: `doc/guide/cashflow-budget.md` (168–171) says Registra's context «may say a few
  euro more» — it does not since 2026-11-11 (`assistantRegisterContext.ts › buildRecent` filters `dateIso <=
  todayIso`, 186); `__tests__/negativeIncome.test.ts:92` comments «By type the row was skipped, not subtracted»
  above an assert that proves the subtraction (2040 = 2000 + 100 − 60).

## 2. Goal and acceptance criteria

Three pure modules, with no reader in the app yet, that turn a closed Italian year of rows and the budget
configuration into: one line per expense budget with its outcome, up to twenty proposals (changes and up to three
new budgets) each with a code-written reason, the closing lines, and the function that applies one confirmed
proposal to a fresh configuration.

1. A monthly budget's proposed amount is the smallest multiple of 10 € the year respected in at least 75% of the
   counted months; it is proposed only when it differs from today's by at least 20 € AND 15% (decision 27). Proof:
   U1, U2.
2. An annual budget's proposed amount is the year's total rounded up to 50 €, proposed only when it differs by at
   least 100 € AND 15%. Proof: U3.
3. A cut never goes below what the year before asked; when the guard leaves less than the threshold, the budget is
   kept and the line says why (decision 30). Proof: U4.
4. Under six counted months nothing is proposed; a budget with no spending is a line, never a proposal (decision
   31); a monthly budget whose spending sits in a few months gets the seasonal sentence and no change of period
   (decision 36). Proof: U5, U6.
5. Payoff rows are out of the measure and named in the reason; «Fuori dal budget» rows and transfers are out through
   `countsTowardBudget`. Proof: U7.
6. Up to three NEW budgets are proposed, for spending categories with no budget of their own nor of a
   sub-category, above 100 € in the year, the largest first; monthly when the category has spending in at least 75%
   of the months, annual otherwise (decisions 32, 33). A budget «per tipo» that covers the category does not
   block the proposal (decision 121); a `debt` category never gets one (decision 122). Proof: U8.
7. «il budget di oggi» is said when the item's amount or period changed during the year (decision 35; the period
   by ESP-06's choice (d)). Proof: U9.
8. Applying a proposal re-checks the configuration: a budget gone, an amount changed meanwhile, a category that got
   a budget meanwhile are three refusals; on an allocation already over the «Tetto del mese» only what adds to the
   month is refused — a monthly raise, a new monthly budget — while a cut and an annual change pass and leave the
   ceiling alone (decision 123); a valid raise beyond the «Tetto del mese» lifts the ceiling to the new sum
   rounded up to 10 € and reports it (decision 34). Proof: U10, U11.
9. Every suite is green under `TZ=Europe/Rome`, the machine's zone and `TZ=UTC`, with rows on 31 December and 1
   January. Proof: the three runs.
10. The two wrong sentences of § 1 are corrected. Proof: the diff.

## 3. Decisions

**The owner's (index § 3):** 27 (coverage, thresholds, the six-month floor) · 30 (the year-before guard) · 31 (no
spending: a line) · 32 (new budgets: three at most, above 100 €) · 33 (their period) · 34 (the ceiling only as a
consequence) · 35 («il budget di oggi») · 36 (the seasonal sentence) · 121 (a «per tipo» budget does not block a
new budget for a category it covers) · 122 (`debt` categories get no new-budget proposal: an instalment is not a
spending to contain) · 123 (over the ceiling only monthly raises and new monthly budgets are refused).

**Adopted here, reversible (index § 4):**

- (a) The window is the last closed Italian year; the year before is read for the guard only.
- (b) Counted months: twelve when the account has any row in the year before, otherwise from the month of the
  year's first row to December; months with no row inside the span count as zero.
- (c) Thresholds: `REVIEW_RISE_MIN_EUR` (20) and `REVIEW_RISE_MIN_SHARE` (0,15) imported from
  `lib/utils/spendingReview.ts` for monthly items; 100 € and the same share for annual items; steps 10 € and 50 €.
- (d) An annual budget is cut only on a full year (twelve counted months); it can be raised on a partial one.
- (e) «Seasonal»: a monthly budget exceeded in two to four months that hold at least 60% of the year's spending; and
  a monthly budget whose coverage amount is zero (spending in at most a quarter of the months) is kept and gets
  the same sentence; a seasonal budget kept «in linea» gets it in the closing lines.
- (f) Income targets are not reviewed (one line says so); a budget whose category no longer exists is counted in one
  line and never touched; `reconcileBudgetItems` is never called.
- (g) At most twenty proposals per review, changes first in the configuration's order, then the new budgets; the
  rest is counted.
- (h) `BudgetItemDialog` keeps its own headroom check: the applier is a separate function.
- (i) The proposals beyond the twentieth are counted in one closing line that promises no follow-up: the next
  review, run after these are answered, finds them.

**Overturned:** the first jury's «no new budgets» (by decision 32); its «|change| ≥ 15% of a typical month» is
replaced by the coverage rule (decision 27).

## 4. Solution

### 4.1 `lib/utils/dateHelpers.ts` — the year's bounds

```ts
/** Italian calendar bounds of a whole year: midnight of 1 January to the last millisecond of 31 December. */
export function getItalyYearBoundsUtc(year: number): { start: Date; end: Date } {
  return getItalyMonthRangeBoundsUtc(year, 1, 12);
}
```

`assistantMonthContextService.ts:948` keeps its inline call (no behaviour change is owed here).

### 4.2 `lib/utils/budgetUtils.ts` — one export

`expenseMatchesItem` becomes `export function expenseMatchesItem` (the review names the payoff rows of an item with
it). Nothing else changes in the module.

### 4.3 `lib/utils/budgetReview.ts` (new, written here; contract C4)

```ts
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
  /** The amount changed during the year (budgetHistory): the reason says «il budget di oggi». */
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
  /** Items whose amount changed during `year` (budgetHistory); empty when the history is missing. */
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
```

### 4.4 `lib/utils/budgetReviewApply.ts` (new, written here; contract C5)

Apart from the rule so the card's chunk in the browser never imports `spendingReview.ts`.

```ts
/**
 * Applies ONE confirmed proposal of the yearly review to a configuration read just now. Pure: the
 * caller reads `budgets/{ownerId}`, calls this, and saves the result whole (`saveBudgetConfig` replaces
 * the document). Every refusal is a state the card names; nothing is ever reconciled or removed.
 */

import type { BudgetConfig, BudgetItem, BudgetPeriod } from '@/types/budget';
import { validateBudgetAllocation } from '@/lib/utils/budgetUtils';
import { roundToCents } from '@/lib/utils/cents';

export type BudgetReviewWrite =
  | { kind: 'change'; itemId: string; expectedAmount: number; amount: number }
  | { kind: 'new'; categoryId: string; categoryName: string; period: BudgetPeriod; amount: number; newItemId: string };

export type BudgetReviewApplyResult =
  | { status: 'ok'; items: BudgetItem[]; overallMonthlyAmount: number | undefined; raisedOverallTo: number | null }
  /** The budget is no longer in the configuration. */
  | { status: 'gone' }
  /** Its amount is not the one the proposal was computed on. */
  | { status: 'changed'; currentAmount: number }
  /** The category got a budget after the review. */
  | { status: 'exists' }
  /**
   * The monthly budgets already exceeded the ceiling before this change AND the change adds to the month (a
   * monthly raise, a new monthly budget): the Budget tab must be fixed first. A cut and an annual change pass.
   */
  | { status: 'invalid-before' };

/** The ceiling a set of items needs: null when it fits (or no ceiling is set), else the monthly sum rounded up to 10 €. */
export function ceilingNeededFor(items: BudgetItem[], overallMonthlyAmount: number | undefined): number | null {
  const check = validateBudgetAllocation(items, overallMonthlyAmount);
  return check.valid ? null : Math.ceil(roundToCents(check.allocated) / 10 - 1e-9) * 10;
}

export function applyBudgetReviewProposal(config: Pick<BudgetConfig, 'items' | 'overallMonthlyAmount'> | null, write: BudgetReviewWrite): BudgetReviewApplyResult {
  const items = config?.items ?? [];
  const overall = config?.overallMonthlyAmount;
  const before = validateBudgetAllocation(items, overall);

  let next: BudgetItem[];
  if (write.kind === 'change') {
    const item = items.find((candidate) => candidate.id === write.itemId);
    if (!item) return { status: 'gone' };
    if (roundToCents(item.amount) !== roundToCents(write.expectedAmount)) return { status: 'changed', currentAmount: item.amount };
    next = items.map((candidate) => (candidate.id === item.id ? { ...candidate, amount: roundToCents(write.amount) } : candidate));
  } else {
    if (items.some((candidate) => candidate.scope !== 'type' && candidate.categoryId === write.categoryId)) return { status: 'exists' };
    const maxOrder = items
      .filter((candidate) => candidate.kind === 'expense' && candidate.period === write.period)
      .reduce((max, candidate) => Math.max(max, candidate.order), -1);
    next = [...items, { id: write.newItemId, kind: 'expense', scope: 'category', period: write.period, categoryId: write.categoryId, categoryName: write.categoryName, amount: roundToCents(write.amount), order: maxOrder + 1 }];
  }

  if (!before.valid) {
    // Already over the ceiling: what adds to the month is refused, what does not passes and never moves the
    // ceiling (a cut helps the user back under it).
    const after = validateBudgetAllocation(next, overall);
    if (roundToCents(after.allocated) > roundToCents(before.allocated)) return { status: 'invalid-before' };
    return { status: 'ok', items: next, overallMonthlyAmount: overall, raisedOverallTo: null };
  }

  const raisedOverallTo = ceilingNeededFor(next, overall);
  return { status: 'ok', items: next, overallMonthlyAmount: raisedOverallTo ?? overall, raisedOverallTo };
}
```

### 4.5 The sentences — `lib/utils/budgetNarrative.ts` (contract C6)

Added at the end of the module, under a banner `// ─── Revisione annuale ───`, using the module's own `euro`
(`cachedFormatCurrencyEUR(Math.abs(value), true)`) and `MONTH_NAMES`. Plain strings (they are told in a card and
in a model prompt, never as a `Narrative`). `import type { BudgetReview, BudgetReviewLine, BudgetReviewNewLine,
BudgetReviewProposal } from '@/lib/utils/budgetReview'` — types only, so the Budget tab's chunk gains no code.

```ts
const perPeriod = (period: BudgetPeriod) => (period === 'annual' ? "all'anno" : 'al mese');
const monthsOf = (count: number, of: number) => `${count} ${count === 1 ? 'mese' : 'mesi'} su ${of}`;
const longDate = (dateIso: string) => `${Number(dateIso.slice(8, 10))} ${MONTH_NAMES[Number(dateIso.slice(5, 7)) - 1].toLowerCase()}`;
const listNames = (names: readonly string[]) => (names.length <= 1 ? names.join('') : `${names.slice(0, -1).join(', ')} e ${names[names.length - 1]}`);

/** «Da 400 € a 460 € al mese» · «Nuovo budget: 180 € al mese». */
export function describeBudgetReviewMove(proposal: BudgetReviewProposal): string {
  if (proposal.kind === 'new') return `Nuovo budget: ${euro(proposal.target)} ${perPeriod(proposal.line.period)}`;
  return `Da ${euro(proposal.line.current)} a ${euro(proposal.target)} ${perPeriod(proposal.line.period)}`;
}

function payoffClause(line: BudgetReviewLine): string {
  if (line.payoffs.length === 0) return '';
  if (line.payoffs.length === 1) return ` Esclusa l'estinzione del ${longDate(line.payoffs[0].dateIso)} (${euro(line.payoffs[0].amount)}), che non si ripete.`;
  const total = line.payoffs.reduce((sum, payoff) => sum + payoff.amount, 0);
  return ` Escluse ${line.payoffs.length} estinzioni (${euro(total)}), che non si ripetono.`;
}

/** The reason of a CHANGE, every figure from the line: what the year did against today's amount, then what the new one would have done. */
export function describeBudgetReviewReason(proposal: Extract<BudgetReviewProposal, { kind: 'change' }>, year: number): string {
  const { line, target, direction } = proposal;
  const current = `${euro(line.current)}${line.currentIsTodays ? ', il budget di oggi,' : ''}`;
  const held = direction === 'lower' && line.outcome.kind === 'proposal' && line.outcome.heldByPreviousYear && line.previousFloor !== null
    ? ` Non scendo oltre: nel ${year - 1} ne servivano ${euro(line.previousFloor)}.`
    : '';
  const seasonal = line.seasonalMonths !== null ? ` Le spese sono concentrate in ${line.seasonalMonths} mesi: un budget annuale lo seguirebbe meglio.` : '';
  if (line.period === 'annual') {
    const before = line.previousTotal !== null ? ` Nel ${year - 1} erano ${euro(line.previousTotal)}.` : '';
    const spent = line.currentIsTodays
      ? `Nel ${year} hai speso ${euro(line.total)} su ${euro(line.current)}, il budget di oggi.`
      : `Nel ${year} hai speso ${euro(line.total)} su ${euro(line.current)}.`;
    return `${spent}${before}${held}${payoffClause(line)}`;
  }
  // The apposition closes with a comma only when the sentence goes on: «…, il budget di oggi; un mese tipico».
  const over = line.overMonths === 0 ? `Nel ${year} non hai mai superato ${euro(line.current)}${line.currentIsTodays ? ', il budget di oggi' : ''}` : `Nel ${year} hai superato ${current} in ${monthsOf(line.overMonths, line.counted)}`;
  return `${over}; un mese tipico (la mediana) è stato ${euro(line.median)}. Con ${euro(target)} saresti rimasto dentro in ${monthsOf(line.coveredAtTarget ?? 0, line.counted)}.${held}${seasonal}${payoffClause(line)}`;
}

/** The reason of a NEW budget. */
export function describeBudgetReviewNewReason(line: BudgetReviewNewLine, year: number): string {
  const spent = `Nel ${year} hai speso ${euro(line.total)} in ${line.categoryName}, in ${monthsOf(line.monthsWithSpend, line.counted)}`;
  if (line.period === 'annual') return `${spent}: spese sparse, per questo il budget è annuale.`;
  return `${spent}; un mese tipico (la mediana) è stato ${euro(line.median)}. Con ${euro(line.target)} al mese saresti rimasto dentro in ${monthsOf(line.coveredAtTarget ?? 0, line.counted)}.`;
}

/** «Per restare nel tetto, Conferma porta anche il tetto del mese da 2000 € a 2060 €.» */
export function describeBudgetReviewCeiling(from: number, to: number): string {
  return `Per restare nel tetto, Conferma porta anche il tetto del mese da ${euro(from)} a ${euro(to)}.`;
}

/** The opening sentence, by code. */
export function describeBudgetReviewVerdict(review: BudgetReview): string {
  // Counted on the LINES, not on the proposals: the proposals stop at the twentieth, and a budget beyond it
  // that would change is not one that «resta com'è».
  const raise = review.lines.filter((line) => line.outcome.kind === 'proposal' && line.outcome.direction === 'raise').length;
  const lower = review.lines.filter((line) => line.outcome.kind === 'proposal' && line.outcome.direction === 'lower').length;
  const added = review.proposals.filter((p) => p.kind === 'new').length;
  if (review.counted === 0) return `Nel ${review.year} non c'è nessun movimento registrato: non ho nulla su cui rivedere i budget.`;
  if (review.counted < 6) return `Il ${review.year} ha solo ${review.counted} ${review.counted === 1 ? 'mese registrato' : 'mesi registrati'}: troppo pochi per proporre un importo.`;
  if (review.lines.length === 0 && added === 0) return 'Non ci sono budget di spesa da rivedere.';
  const parts = [
    ...(raise > 0 ? [`${raise} da alzare`] : []),
    ...(lower > 0 ? [`${lower} da abbassare`] : []),
    ...(added > 0 ? [`${added} da aggiungere`] : []),
  ];
  if (parts.length === 0) return `Nel ${review.year} i budget hanno tenuto: nessuno da cambiare.`;
  const kept = review.lines.length - raise - lower;
  const head = review.lines.length === 0 ? `Nel ${review.year} non avevi budget di spesa` : `Nel ${review.year} ${kept} budget su ${review.lines.length} restano come sono`;
  return `${head}: ${listNames(parts)}.`;
}

/** The closing lines, by code, in a fixed order; an empty group gives no line. */
export function describeBudgetReviewClosing(review: BudgetReview): string[] {
  const names = (predicate: (line: BudgetReviewLine) => boolean) => review.lines.filter(predicate).map((line) => line.label);
  const inLine = names((line) => line.outcome.kind === 'keep' && line.outcome.reason === 'in-line' && line.seasonalMonths === null);
  const inLineSeasonal = review.lines.filter((line) => line.outcome.kind === 'keep' && line.outcome.reason === 'in-line' && line.seasonalMonths !== null);
  const held = names((line) => line.outcome.kind === 'keep' && line.outcome.reason === 'held');
  const sparse = review.lines.filter((line) => line.outcome.kind === 'keep' && line.outcome.reason === 'sparse');
  const idle = names((line) => line.outcome.kind === 'no-spend');
  return [
    ...(inLine.length > 0 ? [`In linea con il ${review.year}: ${listNames(inLine)}.`] : []),
    ...(held.length > 0 ? [`Fermi dove sono per quanto speso nel ${review.year - 1}: ${listNames(held)}.`] : []),
    ...sparse.map((line) => `${line.label} ha spese in ${monthsOf(line.seasonalMonths ?? 0, line.counted)}: un budget annuale lo seguirebbe meglio.`),
    ...inLineSeasonal.map((line) => `${line.label} è in linea, ma le spese sono concentrate in ${line.seasonalMonths} mesi: un budget annuale lo seguirebbe meglio.`),
    ...(idle.length > 0 ? [`Senza spese nel ${review.year}: ${listNames(idle)}. Restano nella scheda Budget: la revisione non toglie nulla.`] : []),
    ...(review.overflow > 0 ? [`Altri ${review.overflow} budget cambierebbero: li trovi rivedendo i budget dopo aver confermato questi.`] : []),
    ...(review.incomeTargets > 0 ? ['Gli obiettivi di entrata non sono rivisti.'] : []),
    ...(review.orphans > 0 ? [`${review.orphans === 1 ? 'Un budget punta' : `${review.orphans} budget puntano`} a una categoria che non esiste più: ${review.orphans === 1 ? 'lo' : 'li'} trovi nella scheda Budget.`] : []),
    ...(review.proposals.length > 0 ? ['I nuovi importi valgono da adesso; dicembre è già stato misurato sui vecchi.'] : []),
  ];
}

/** On 1–3 January: «La revisione del 2026 si apre il 4 gennaio, dopo le email di dicembre.» */
export function describeBudgetReviewTooEarly(year: number): string {
  return `La revisione del ${year} si apre il 4 gennaio, dopo le email di dicembre.`;
}
```

U9 pins both strings of the annual reason: «Nel 2026 hai speso 1640 € su 2400 €.» and, when the amount changed in
the year, «Nel 2026 hai speso 1640 € su 2400 €, il budget di oggi.»

### 4.6 The fixture — `__tests__/fixtures/budgetReviewYear.ts` (new)

A builder `reviewYear({ year, items, categories, months, previousMonths? })` that returns `{ config, categories,
expenses }`: `months` and `previousMonths` map a category id to twelve amounts of `year` and of `year − 1`; each
non-zero amount becomes ONE row dated the 15th of its month at 12:00 Europe/Rome (built with `fromZonedTime`),
negative, of the category's type and with its id (a type-scope budget is measured on the rows of its type's
categories). Helpers
`payoff(categoryId, dateIso, amount)` (`isDebtPayoff: true`), `outside(categoryId, dateIso, amount)`
(`excludeFromBudget: true`) and `edge(categoryId, 'YYYY-12-31' | 'YYYY-01-01', amount)` (23:30 and 00:30 Europe/Rome:
the rows on which the Italian and the UTC year differ). Invented names only: «Alimentari», «Vacanze», «Palestra»,
«Auto Narvalo», «Bollette Okapi».

### 4.7 The two corrections

- `doc/guide/cashflow-budget.md` § Per-page blind spots, first bullet rewritten: «**Off the page only `budget_stato`
  counts the rows in the calendar** (2026-11-27, corrected 2026-12): the Assistente's tool puts them inside `spent`
  and names them in `scheduled`; Registra's context is booked up to today, as the page is (`buildRecent`,
  `dateIso <= todayIso`).»
- `__tests__/negativeIncome.test.ts:92`: the comment becomes «By type the row is subtracted too: 2000 + 100 − 60.»

## 5. Constraints and traps

- **The ONE gate** (`countsTowardBudget`, owner 2026-10-17): every figure of the review passes through
  `getMonthlyActualsForItem`. Here it means: no total from `spendingReview.ts` (it includes «Fuori dal budget»).
- **The Same-Basis Rule / The Declared-Window Rule**: the reason names its window («Nel 2026») and its basis («un
  mese tipico (la mediana)»); a figure of the year before is named as such.
- **Narrative honesty**: a clause whose input is missing is dropped (`previousTotal` null → no «Nel 2025…»;
  `changedItemIds` empty → no «il budget di oggi»).
- **Every number of Budget is born in a summary module, every sentence in `budgetNarrative.ts`**
  (`doc/guide/cashflow-budget.md`): the rule in `budgetReview.ts`, the words in `budgetNarrative.ts`.
- **Lazy tabs** (`doc/guide/cashflow.md`): `budgetNarrative.ts` imports the review's TYPES only.
- **Timezones**: Italian year and month through `getItalyMonthYear`; fixtures at noon, the edges by the Italian
  clock; the three zones green.
- **Italian `Intl`** (AGENTS.md § Italian Localization): four-digit amounts print ungrouped, a non-breaking space
  precedes «€». Tests compare with the module's own formatter or a pattern, never `amount + ' €'`.
- **Type-scope items after a retype** read the whole past as the new type (`expenseRetypeService`): a declared blind
  spot, not handled.
- **Float noise**: every sum goes through `roundToCents`; `ceilToStep` subtracts 1e-9 so 380,00 stays 380.
- **React Compiler**: nothing here is a component.
- **No owner data**: invented names and round figures.

## 6. Tests per level (each with the mutation that proves it)

All unit, in `__tests__/budgetReview.test.ts`, `__tests__/budgetReviewApply.test.ts` (new),
`__tests__/budgetNarrative.test.ts` and `__tests__/dateHelpers.test.ts`, on the fixture of § 4.6 where they need
rows, run under the three zones.

| # | File | Asserts | Mutation that must turn it red |
| --- | --- | --- | --- |
| U1 | budgetReview | twelve months 300…420 with nine at or under 372 → `coverageAmount` 380; current 300 → raise to 380, `coveredAtTarget` 9, `overMonths` as counted | take the median instead of the ninth month |
| U2 | budgetReview | current 370 against a 380 target → keep `in-line` (10 € is under both thresholds); current 200 against 230 → raise (30 € ≥ 20 and ≥ 15%); current 1000 against 1100 → keep (100 € < 15%) | require only one of the two thresholds |
| U3 | budgetReview | annual 2400 with a 1640 total, twelve months → lower to 1650; total 2480 → keep (target 2500: 100 € < 360 €, 15% of 2400); eight counted months and a 3000 total → raise; eight counted months and a 1000 total → keep (no cut on a partial year) | cut on a partial year |
| U4 | budgetReview | monthly 400, year asks 300, the year before asks 380 → keep `held`; the year before asks 340 → lower to 340 with `heldByPreviousYear`; the year before with five counted months → no guard, lower to 300 | drop the guard |
| U5 | budgetReview | five counted months → every line `too-short`, no proposal, no new budget; a budget with no row → `no-spend` | lower the floor to 3 |
| U6 | budgetReview | monthly 100 exceeded in three months that hold 70% of the year → `seasonalMonths` 3; exceeded in three months that hold 40% of the year → `seasonalMonths` null; spending in two months only → `keep`/`sparse` with `seasonalMonths` 2 | count the seasonal months without the share test |
| U7 | budgetReview | a payoff of 12.000 in March is out of `months` and in `payoffs` with its date; an `excludeFromBudget` row and a transfer are out of both; the 31 December 23:30 row belongs to the year, the 1 January 00:30 row to the next | measure with the payoff in |
| U8 | budgetReview | five unbudgeted spending categories → three proposals, largest total first; one with spending in ten months → monthly at its coverage amount; one in six months of twelve → annual at the total rounded up to 50; one in three months → annual; a category with a SUB-category budget, an income category, a `debt` category and a category under 100 € → none; a category covered by a type-scope budget → proposed; ten counted months and a sparse category → none | let a sub-category budget pass; choose the period from `monthlyTarget > 0`; let a `debt` category in |
| U9 | budgetNarrative | the monthly reason with and without «il budget di oggi» (pinned: «non hai mai superato … , il budget di oggi; un mese tipico», no comma before the semicolon), a type-scope line whose label reads «Spese Non Necessarie», the closing line of a seasonal budget kept in line, the last closing line absent on a review with no proposal, the verdict of twenty-five changes counting all twenty-five; with one payoff and with two, with the held clause, with the seasonal sentence; both annual strings; the new-budget reasons; the verdict in each of its six branches; the closing lines' order and each absent group | drop the payoff clause |
| U10 | budgetReviewApply | change on a fresh config → `ok` with the one amount changed and every other field intact; the item missing → `gone`; its amount moved → `changed` with the amount; a new budget when the category has one → `exists`; a stored amount of 0.3 against an `expectedAmount` of 0.1 + 0.2 → `ok` (the same cents); on a config already over its ceiling: a monthly raise and a new monthly budget → `invalid-before`, a monthly cut and an annual change → `ok` with the ceiling untouched and `raisedOverallTo` null | compare amounts without rounding; refuse everything on an invalid config |
| U11 | budgetReviewApply | a raise that fits → `raisedOverallTo` null and the ceiling untouched; a raise beyond it → the monthly sum rounded up to 10 €, returned in both fields; an annual change never moves the ceiling; no ceiling set → null | count annual items in the sum |
| U12 | budgetReview | `budgetReviewWindow`: 1–3 January `closed`, 4 January and 28 February `due`, 1 March and 31 December `open`; `isBudgetReviewInvited` false once `reviewedYear` is the closed year; `budgetReviewYear('2027-01-04')` 2026 | make 3 January `due` |
| U13 | dateHelpers | `getItalyYearBoundsUtc(2026)` equals the Italian midnight of 1 January and the last millisecond of 31 December under the three zones | build the bounds in the process zone |

## 7. Guided verification (WORKFLOW.md § 2)

No surface changes: phases B, C, E and F are not owed and are declared so. A. Invariance: `npx tsc --noEmit`, the
whole Vitest suite under the three zones, `npm run perf:budget` (Cashflow's ceilings unchanged: the narrative
gained strings, the tab no module). D. Under the UI: a throwaway script (deleted in G) runs `buildBudgetReview` on
the § 4.6 fixture's year (a raise, a lower held by the year before, a payoff, a seasonal budget, a new budget)
and on the census seed's configuration and rows read from the emulator (its three budgets have no row in the
closed year: three «Senza spese» lines are expected), and prints for both the verdict, each proposal's move and
reason, and the closing lines — the owner reads the Italian in the session's summary.

## 8. Putting it into service

Nothing reaches production behaviour: three modules without a reader. No rule, no index, no migration. With the
commit in `develop`, the owner opens the PR `develop` → `main`.

## 9. Documentation

- `doc/guide/revisione-budget.md` (new) — § La regola: the window, the counted months, the coverage amount, the
  thresholds, the guard, the six-month floor, the payoffs, the new budgets, the seasonal sentence, the applier's
  refusals and the ceiling; § Files; § Per-page blind spots: type-scope after a retype; the year-before guard counts the previous
  year's months without the rows of two years before (the read holds two years), so on an older account a
  previous year whose first row falls in March counts ten months and the annual guard, which asks twelve, does
  not hold that year.
- `doc/guide/cashflow-budget.md` — the corrected blind spot (§ 4.7) and a pointer to the new guide.
- AGENTS.md § 3 — the new guide's stub.
- CLAUDE.md — «Latest» REPLACED whole; its length in characters, counted with `node`, goes in the session's summary (index § 8 rule 10). `Draft Release Temp.md` — nothing (no user-facing
  change).
- `doc/esperienza/README.md` § 6 — the row of 05 to `implemented`.

## 10. Declared out of scope

- The configuration's query key, `reviewedYear`, the per-item history reader → ESP-06.
- The Assistente's mode and the model → ESP-07. The card and its write → ESP-08. The invites, the email line and the
  E2E → ESP-09.
- A review of income targets, a proposal to delete a budget, a change of period, a standalone ceiling proposal →
  not planned (decisions 31, 34, 36).
- `BudgetItemDialog` on `MoneyField` or with a reasoned suggestion → not planned.

## 11. The prompt that implements it

```
Ciao, in questa sessione vorrei implementare la spec doc/esperienza/ESP-05-revisione-budget-regola.md

Contesto, prima di toccare qualsiasi file (le regole del repo cambiano il modo di lavorare):
- Leggi WORKFLOW.md (regole di sessione e di collaudo; l'ultima sezione dice come si
  applicano in questo repo)
- Leggi AGENTS.md (pattern, convenzioni, gotcha)
- CLAUDE.md (l'indice: che cos'è e dove sta ogni cosa, lo stato corrente) è già nel
  contesto: usalo per trovare la guida giusta
- Leggi la spec per intero e l'indice della serie doc/esperienza/README.md (decisioni, contratti
  condivisi, regole della serie)
- Leggi doc/guide/cashflow-budget.md, doc/guide/cashflow.md e doc/guide/email-pdf.md (§ «Revisione
  delle spese»: le soglie che questa spec importa) PRIMA di scrivere codice in quei domini
- Non tocca la UI
- Leggi COMMENTS.md e DEVELOPMENT_GUIDELINES.md: il codice che scrivi li segue

Prima di tutto: lancia `node ~/.claude/processi-collaudo.mjs` (conta gli script di collaudo e i servizi
che questo repo usa — emulatori Firebase, server Next — ancora accesi; la seconda riga dell'output
dice quali servizi ha cercato). Se trova qualcosa non è di
questa sessione, che è appena iniziata: quelli «di un'altra sessione aperta» non si toccano; quelli
«di nessuna sessione nota» me li nomini (cosa, da quanto) e li chiudi con `--chiudi --anche-ignote`
solo dopo il mio sì. Dimmelo in una riga: «processi: nessuno» oppure l'elenco.

Se il repo ha un lockfile: lancia l'audit del gestore di pacchetti e confrontalo con
doc/guide/dipendenze.md (regola 8 di WORKFLOW.md). Rispondimi in una riga: invariate dal
<data>, oppure gli avvisi nuovi; quelli nuovi li registriamo nella guida con una decisione,
non si aggiorna nulla in questa sessione. Se la guida manca, creala.

Prima della prima modifica: controlla il branch attivo (git branch --show-current) e crea
il branch di sessione da lì. Mai modificare un file sul branch di integrazione.

Crea SESSION_NOTES.md per tracciare il lavoro (non tracciato: a fine sessione si riversa
nei documenti e si cancella).

Ogni dubbio o scelta che spetta a me me la chiedi SUBITO con AskUserQuestion, una scelta
per domanda, a gruppi di quattro: mai un «da decidere» lasciato nel codice, nei documenti o
nel riassunto. Se serve un comando che solo io posso lanciare (produzione, un login
interattivo), dammelo una riga alla volta con l'esito atteso.

Implementa la spec così com'è scritta, nell'ordine: getItalyYearBoundsUtc (§ 4.1; U13), l'export di
expenseMatchesItem (§ 4.2), la fixture (§ 4.6), lib/utils/budgetReview.ts (§ 4.3, il codice è già
scritto: copialo; U1–U8, U12), lib/utils/budgetReviewApply.ts (§ 4.4, già scritto; U10, U11), le frasi
in budgetNarrative.ts (§ 4.5, già scritte, con i due rami espliciti della frase annuale; U9), le due
correzioni (§ 4.7), i documenti del § 9 e la riga 05 di doc/esperienza/README.md § 6 a `implemented`.
OGNI test del § 6 va visto rosso con la sua mutazione prima di tenerlo; l'intera suite gira sotto
TZ=Europe/Rome, nel fuso della macchina e sotto TZ=UTC.

Fermati e chiedimi se: getMonthlyActualsForItem, validateBudgetAllocation o budgetItemLabel non hanno
più la firma che il codice della spec usa; REVIEW_RISE_MIN_EUR / REVIEW_RISE_MIN_SHARE non sono più
esportate da lib/utils/spendingReview.ts; una frase del § 4.5 esce sgrammaticata su un caso della
fixture (me la mostri prima di cambiarla: le parole sono mie).

Collaudo: § 7 (A e D; le altre fasi non sono dovute: nessuna superficie cambia). Nel riassunto finale
riportami le frasi che lo script della fase D stampa. Un branch, un commit, solo dopo il mio OK con il
riassunto del diff. SESSION_NOTES.md non si committa. A commit in develop, ricordami la PR develop →
main (regola dell'indice § 8).

Oltre ad automatizzare le fasi B–E del collaudo, automatizza anche la F, il giro guidato di
WORKFLOW.md § 3, sul mirror: all'inizio della sessione, prima di toccare il codice, cattura sulla
base di partenza le schermate di ciò che cambierà; a lavoro finito ricatturale identiche, con le
fixture ancora vive. Poi dammi l'esito del collaudo in un artifact che spieghi il collaudo fase per
fase e, per ogni schermata, mostri il prima e il dopo come una coppia: al clic si aprono insieme a
schermo intero, alla stessa scala, con un cursore da trascinare per confrontarle e la barra
spaziatrice per alternarle sullo stesso punto.
```

Model: **Opus 5.5**, effort **medium** — an M spec that founds three shared contracts (C4, C5, C6) read by four
later specs, on year boundaries under three timezones. Estimated size: M (four new files, four touched, 13 tests).
