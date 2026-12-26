/**
 * The «solo questa o tutta la serie?» rule, outside the dialog that asks it: the list surfaces read it
 * on every row, and a value imported from the dialog's own file would keep the dialog in the page's
 * first load (AGENTS.md § Dynamic Imports and Module Hygiene).
 */
import type { Expense } from '@/types/expenses';

export type SeriesDeleteMode = 'installment' | 'recurring';

export interface SeriesDeleteRequest {
  expense: Expense;
  mode: SeriesDeleteMode;
}

/** The series a row belongs to, or null for a plain row — the ONE rule both surfaces read. */
export function resolveSeriesDeleteMode(expense: Expense): SeriesDeleteMode | null {
  if (expense.isInstallment && expense.installmentParentId) return 'installment';
  if (expense.isRecurring && expense.recurringParentId) return 'recurring';
  return null;
}
