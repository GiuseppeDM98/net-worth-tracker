/**
 * A closed year of rows for the yearly budget review, built from twelve amounts per category.
 *
 * `reviewYear` turns `months[categoryId]` (the twelve amounts of `year`) and `previousMonths[categoryId]`
 * (those of `year − 1`) into ONE row per non-zero amount, dated the 15th at noon Europe/Rome, signed as the
 * app stores it (spending negative, income and transfers positive) and carrying its category's type: a
 * type-scope budget is then measured on the rows of its type's categories. The helpers add the rows the
 * rule treats apart — a loan payoff, a row «Fuori dal budget», and the two rows beside midnight on which
 * the Italian year and the UTC year disagree (named by the Italian clock, AGENTS.md § Commands).
 *
 * Invented names and round figures only (WORKFLOW.md rule 6).
 */

import { fromZonedTime } from 'date-fns-tz';
import type { BudgetConfig, BudgetItem } from '@/types/budget';
import type { Expense, ExpenseCategory, ExpenseType } from '@/types/expenses';

export interface ReviewCategorySpec {
  id: string;
  name: string;
  type: ExpenseType;
  subCategories?: { id: string; name: string }[];
}

/** A row the twelve amounts cannot express: placed at its own Italian date and time, with its flags. */
export interface ReviewExtraRow {
  categoryId: string;
  /** Italian wall-clock time, `YYYY-MM-DDTHH:mm:ss`. */
  localDateTime: string;
  amount: number;
  subCategoryId?: string;
  isDebtPayoff?: true;
  excludeFromBudget?: true;
}

export interface ReviewYearSpec {
  year: number;
  items: BudgetItem[];
  categories: ReviewCategorySpec[];
  /** Twelve amounts of `year` per category id (January first), positive; 0 = no row. */
  months: Record<string, readonly number[]>;
  /** Twelve amounts of `year − 1` per category id. */
  previousMonths?: Record<string, readonly number[]>;
  extra?: ReviewExtraRow[];
}

export interface ReviewYearFixture {
  config: Pick<BudgetConfig, 'items'>;
  categories: ExpenseCategory[];
  expenses: Expense[];
}

const CREATED = new Date('2020-01-01T12:00:00Z');

const signed = (type: ExpenseType, amount: number): number =>
  type === 'income' || type === 'transfer' ? Math.abs(amount) : -Math.abs(amount);

/** A loan payoff (all principal at once): out of the measure, named in the reason. */
export function payoff(categoryId: string, dateIso: string, amount: number): ReviewExtraRow {
  return { categoryId, localDateTime: `${dateIso}T12:00:00`, amount, isDebtPayoff: true };
}

/** A row «Fuori dal budget»: Budget's business in no figure. */
export function outside(categoryId: string, dateIso: string, amount: number): ReviewExtraRow {
  return { categoryId, localDateTime: `${dateIso}T12:00:00`, amount, excludeFromBudget: true };
}

/** A row beside midnight: 31 December at 23:30, 1 January at 00:30, Italian clock. */
export function edge(categoryId: string, dateIso: `${number}-12-31` | `${number}-01-01`, amount: number): ReviewExtraRow {
  const time = dateIso.endsWith('-12-31') ? '23:30:00' : '00:30:00';
  return { categoryId, localDateTime: `${dateIso}T${time}`, amount };
}

export function reviewYear(spec: ReviewYearSpec): ReviewYearFixture {
  const categories: ExpenseCategory[] = spec.categories.map((category) => ({
    id: category.id,
    userId: 'review-user',
    name: category.name,
    type: category.type,
    subCategories: category.subCategories ?? [],
    createdAt: CREATED,
    updatedAt: CREATED,
  }));
  const byId = new Map(categories.map((category) => [category.id, category]));
  const expenses: Expense[] = [];

  const push = (categoryId: string, localDateTime: string, amount: number, flags: Partial<Expense> = {}) => {
    const category = byId.get(categoryId);
    if (!category) throw new Error(`reviewYear: unknown category ${categoryId}`);
    const subCategory = category.subCategories.find((sub) => sub.id === flags.subCategoryId);
    expenses.push({
      id: `row-${expenses.length + 1}`,
      userId: 'review-user',
      type: category.type,
      categoryId,
      categoryName: category.name,
      ...(subCategory ? { subCategoryName: subCategory.name } : {}),
      amount: signed(category.type, amount),
      currency: 'EUR',
      date: fromZonedTime(localDateTime, 'Europe/Rome'),
      createdAt: CREATED,
      updatedAt: CREATED,
      ...flags,
    });
  };

  const addYear = (year: number, months: Record<string, readonly number[]> | undefined) => {
    for (const [categoryId, amounts] of Object.entries(months ?? {})) {
      if (amounts.length !== 12) throw new Error(`reviewYear: ${categoryId} needs twelve amounts`);
      amounts.forEach((amount, index) => {
        if (amount !== 0) push(categoryId, `${year}-${String(index + 1).padStart(2, '0')}-15T12:00:00`, amount);
      });
    }
  };

  addYear(spec.year - 1, spec.previousMonths);
  addYear(spec.year, spec.months);
  for (const row of spec.extra ?? []) {
    const { categoryId, localDateTime, amount, ...flags } = row;
    push(categoryId, localDateTime, amount, flags);
  }

  return { config: { items: spec.items }, categories, expenses };
}

/** Twelve equal amounts. */
export const flat = (amount: number): number[] => new Array<number>(12).fill(amount);

/** A budget item with the review's defaults: a monthly category budget. */
export function budgetItem(item: Partial<BudgetItem> & Pick<BudgetItem, 'id' | 'amount'>): BudgetItem {
  return { kind: 'expense', scope: 'category', period: 'monthly', order: 0, ...item };
}
