/**
 * The job-loss income picker's keys and sum — UI-side on purpose: the pure What If layer is
 * category-agnostic and receives only the SUM of the sources the user ticked (doc/guide/fire.md § FIRE,
 * What If and Goals). Selection is keyed per subcategory leaf so a category can be partially
 * selected (one partner's salary lost, the other retained).
 */

import type { IncomeSourceCategory } from '@/lib/services/fireService';

/** The sentinel `buildIncomeSourceBreakdown` (fireService) uses for income recorded without a subcategory. */
export const NO_SUBCATEGORY_ID = '__none__';

export function leafKey(categoryId: string, subCategoryId: string): string {
  return `${categoryId}::${subCategoryId}`;
}

export function categoryLeafKeys(category: IncomeSourceCategory): string[] {
  return category.subCategories.map((sub) => leafKey(category.categoryId, sub.subCategoryId));
}

export function collectLeafKeys(sources: IncomeSourceCategory[]): string[] {
  return sources.flatMap(categoryLeafKeys);
}

/** The annual income of the ticked leaves — the one figure the pure layer receives. */
export function sumSelectedIncome(sources: IncomeSourceCategory[], selected: Set<string>): number {
  let total = 0;
  for (const category of sources) {
    for (const sub of category.subCategories) {
      if (selected.has(leafKey(category.categoryId, sub.subCategoryId))) total += sub.annualAmount;
    }
  }
  return total;
}

/**
 * The lost income (`sumSelectedIncome`, the figure beside it) over itself plus the leaves left that are above
 * zero, 0-1: a leaf below zero nobody ticked (a bond's accrued interest paid) made one salary 204% of the net.
 * Null when nothing is left on either side.
 */
export function selectedIncomeShare(sources: IncomeSourceCategory[], selected: Set<string>): number | null {
  const lost = Math.max(sumSelectedIncome(sources, selected), 0);
  const kept = sources
    .flatMap((category) => category.subCategories.filter((sub) => !selected.has(leafKey(category.categoryId, sub.subCategoryId))))
    .reduce((sum, sub) => sum + Math.max(sub.annualAmount, 0), 0);
  return lost + kept > 0 ? lost / (lost + kept) : null;
}
