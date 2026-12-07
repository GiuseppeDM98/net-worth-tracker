/**
 * The spending of one closed month read for what can be cut (2026-11-23).
 *
 * Code does the sums — the month against the typical one, each category against its own average,
 * what rose, what is new, the subcategories that repeat — and the model, which also reads every row,
 * proposes the cuts. A cut is checked back against these figures before it is printed.
 * Pure: the queries are the Assistente's (lib/utils/assistantExpenseQueries.ts), their clock a parameter.
 */
import { NO_SUBCATEGORY_KEY, type Expense } from '@/types/expenses';
import { roundToCents } from '@/lib/utils/cents';
import { foldName, listRows, totalsBy, type QueryClock, type RowLine } from '@/lib/utils/assistantExpenseQueries';
import { formatPercentageIt } from '@/lib/utils/formatters';
import { articleForPercent, atThePercent, fromThePercent } from '@/lib/utils/patrimonioNarrative';
import { meaningfulSavingsRate } from '@/lib/utils/savingsRate';

export const REVIEW_HISTORY_MONTHS = 12;
export const REVIEW_MIN_HISTORY_MONTHS = 3;
export const REVIEW_ROWS_CAP = 400;
/** A category «rose» when it is this many euro AND this share above its own average. */
export const REVIEW_RISE_MIN_EUR = 20;
export const REVIEW_RISE_MIN_SHARE = 0.15;
/** A subcategory «repeats» from this many rows in the month. */
export const REVIEW_FREQUENT_ROWS = 4;
export const REVIEW_CUTS_MIN = 3;
export const REVIEW_CUTS_MAX = 5;
/** A single row of the month may be a cut on its own from this amount; under it a one-off is never a cut,
 *  not even bundled with rows of another kind (owner, 2026-11-29). A rule of the prompt: a cut names a
 *  category, not its rows. */
export const REVIEW_SINGLE_ROW_MIN_EUR = 100;

export interface ReviewCategory {
  /** The category's id (the queries' group key): what the history is matched on. */
  key: string;
  /** Its label in the month's data — the type in parentheses when two categories share the name. */
  category: string;
  month: number;
  /** Its average over the history months; null without enough history. */
  typical: number | null;
  delta: number | null;
  rows: number;
  /** With enough history, no row of it in those months. */
  isNew: boolean;
  /** Every row of the month is an instalment (`debt`): never a cut. */
  debtOnly: boolean;
  /**
   * The part of the month that comes back (owner, 2026-11-29): its rows «Fuori dal budget», and its rows
   * of a subcategory an income row of the month refunds, up to that refund. Never a cut.
   */
  refunded: number;
}

export interface SpendingReview {
  periodKey: string;
  fromIso: string;
  toIso: string;
  total: number;
  /**
   * The month's income, every row of type income — a refund included, as on Cashflow, where it cancels
   * the purchase it pays back. What the cuts' closing line measures the saving against.
   */
  income: number;
  rows: number;
  historyMonths: number;
  typicalTotal: number | null;
  delta: number | null;
  byType: Array<{ label: string; total: number }>;
  categories: ReviewCategory[];
  risen: ReviewCategory[];
  newCategories: string[];
  frequent: Array<{ label: string; rows: number; total: number }>;
  largestRows: RowLine[];
  /** Rows of a recorded series or instalment plan; null when the month has more rows than the cap. */
  committedTotal: number | null;
  allRows: RowLine[];
  omittedRows: number;
  /** The month's income rows that name a subcategory of its spending — a purchase for someone else paid back. */
  refunds: Array<{ label: string; subCategory: string; total: number }>;
}

const pad = (value: number) => String(value).padStart(2, '0');

function monthBounds(index: number): { fromIso: string; toIso: string; key: string } {
  const year = Math.floor(index / 12);
  const month = (index % 12) + 1;
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return { fromIso: `${year}-${pad(month)}-01`, toIso: `${year}-${pad(month)}-${pad(lastDay)}`, key: `${year}-${pad(month)}` };
}

function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
}

export function buildSpendingReview(expenses: readonly Expense[], year: number, month: number, clock: QueryClock): SpendingReview {
  const index = year * 12 + (month - 1);
  const current = monthBounds(index);
  const spending = { kind: 'spending' as const };
  const monthQuery = { ...spending, fromIso: current.fromIso, toIso: current.toIso };

  const byCategory = totalsBy(expenses, monthQuery, 'category', clock);
  const debtRowsByCategory = new Map(
    totalsBy(expenses, { ...monthQuery, types: ['debt'] }, 'category', clock).groups.map((group) => [group.key, group.rows] as const),
  );
  const byType = totalsBy(expenses, monthQuery, 'type', clock).groups.map(({ label, total }) => ({ label, total }));
  const income = totalsBy(expenses, { kind: 'income', fromIso: current.fromIso, toIso: current.toIso }, 'type', clock).total;

  // The history: the months before this one, from the first that holds a row, at most twelve.
  const window = { fromIso: monthBounds(index - REVIEW_HISTORY_MONTHS).fromIso, toIso: monthBounds(index - 1).toIso };
  const monthly = totalsBy(expenses, { ...spending, ...window }, 'month', clock).groups;
  const first = monthly.findIndex((group) => group.rows > 0);
  const history = first === -1 ? [] : monthly.slice(first);
  const historyMonths = history.length;
  const enough = historyMonths >= REVIEW_MIN_HISTORY_MONTHS;
  const typicalTotal = enough ? roundToCents(median(history.map((group) => group.total))) : null;

  // By the category's ID, never its name: a renamed category keeps its history.
  const historyByCategory = new Map<string, number>();
  if (enough) {
    const from = monthBounds(index - historyMonths).fromIso;
    for (const group of totalsBy(expenses, { ...spending, fromIso: from, toIso: window.toIso }, 'category', clock).groups) {
      historyByCategory.set(group.key, group.total);
    }
  }

  const all = listRows(expenses, monthQuery, 'date-asc', REVIEW_ROWS_CAP, clock, REVIEW_ROWS_CAP);
  const { refunds, refundedByCategory } = readRefunds(expenses, monthQuery, all.shown, clock);

  const categories: ReviewCategory[] = byCategory.groups.map((group) => {
    const typical = enough ? roundToCents((historyByCategory.get(group.key) ?? 0) / historyMonths) : null;
    return {
      key: group.key,
      category: group.label,
      month: group.total,
      typical,
      delta: typical === null ? null : roundToCents(group.total - typical),
      rows: group.rows,
      isNew: enough && !historyByCategory.has(group.key),
      debtOnly: debtRowsByCategory.get(group.key) === group.rows,
      refunded: roundToCents(Math.min(group.total, refundedByCategory.get(group.key) ?? 0)),
    };
  });

  const risen = categories
    .filter((line) => line.typical !== null && line.typical > 0 && line.delta !== null
      && line.delta >= REVIEW_RISE_MIN_EUR && line.delta / line.typical >= REVIEW_RISE_MIN_SHARE)
    .sort((a, b) => (b.delta ?? 0) - (a.delta ?? 0))
    .slice(0, 5);
  const newCategories = categories.filter((line) => line.isNew).map((line) => line.category);

  // The rows with no subcategory are the rest of their category, not a «voce».
  const frequent = totalsBy(expenses, monthQuery, 'subcategory', clock).groups
    .filter((group) => group.rows >= REVIEW_FREQUENT_ROWS && !group.key.endsWith(`/${NO_SUBCATEGORY_KEY}`))
    .slice(0, 5)
    .map(({ label, rows, total }) => ({ label, rows, total }));

  const largestRows = listRows(expenses, monthQuery, 'amount-desc', 10, clock).shown;
  const committedTotal = all.omitted > 0
    ? null
    : roundToCents(all.shown.filter((row) => row.recurring).reduce((sum, row) => sum + row.amount, 0));

  return {
    periodKey: current.key,
    fromIso: current.fromIso,
    toIso: current.toIso,
    total: byCategory.total,
    income,
    rows: byCategory.rows,
    historyMonths,
    typicalTotal,
    delta: typicalTotal === null ? null : roundToCents(byCategory.total - typicalTotal),
    byType,
    categories,
    risen,
    newCategories,
    frequent,
    largestRows,
    committedTotal,
    allRows: all.shown,
    omittedRows: all.omitted,
    refunds,
  };
}

type MonthQuery = { kind: 'spending'; fromIso: string; toIso: string };

/**
 * What comes back of the month's spending, by category key: the rows «Fuori dal budget» (the app's mark
 * for a purchase made for someone else), plus — for each subcategory an income row of the month names
 * («Rimborsi › Acquisto per altri» against «Altro › Acquisto per altri») — the rows of that subcategory
 * still inside the budget, up to the refund, the largest category first.
 */
function readRefunds(expenses: readonly Expense[], monthQuery: MonthQuery, spendingRows: readonly RowLine[], clock: QueryClock) {
  const refundedByCategory = new Map<string, number>();
  const add = (key: string, value: number) => refundedByCategory.set(key, (refundedByCategory.get(key) ?? 0) + value);

  const inBudget = new Map(totalsBy(expenses, { ...monthQuery, budgetOnly: true }, 'category', clock).groups.map((group) => [group.key, group.total] as const));
  for (const group of totalsBy(expenses, monthQuery, 'category', clock).groups) {
    const outside = roundToCents(group.total - (inBudget.get(group.key) ?? 0));
    if (outside > 0) add(group.key, outside);
  }

  const spentSubs = new Set(spendingRows.flatMap((row) => (row.subCategory ? [foldName(row.subCategory)] : [])));
  const income = listRows(expenses, { kind: 'income', fromIso: monthQuery.fromIso, toIso: monthQuery.toIso }, 'date-asc', REVIEW_ROWS_CAP, clock, REVIEW_ROWS_CAP).shown;
  const bySub = new Map<string, { label: string; subCategory: string; total: number }>();
  for (const row of income) {
    if (!row.subCategory || !spentSubs.has(foldName(row.subCategory)) || row.amount <= 0) continue;
    const key = foldName(row.subCategory);
    const entry = bySub.get(key) ?? { label: `${row.category} › ${row.subCategory}`, subCategory: row.subCategory, total: 0 };
    entry.total = roundToCents(entry.total + row.amount);
    bySub.set(key, entry);
  }
  for (const refund of bySub.values()) {
    let left = refund.total;
    const covered = totalsBy(expenses, { ...monthQuery, budgetOnly: true, subCategories: [refund.subCategory] }, 'category', clock).groups;
    for (const group of covered) {
      if (left <= 0) break;
      const part = Math.min(group.total, left);
      add(group.key, part);
      left = roundToCents(left - part);
    }
  }
  return { refunds: [...bySub.values()], refundedByCategory };
}

/** What the model proposes: one cut. */
export interface SpendingCut {
  title: string;
  category: string;
  monthlySaving: number;
  why: string;
  how: string;
}

/**
 * The cuts that may be printed: the category is one of the month's and not one made of instalments
 * only, the saving is positive and not above what that category spent less what comes back of it
 * (`refunded`), no category twice, at most five. Fewer than three is still an answer; none is «no
 * cuts section».
 */
export function keepValidCuts(cuts: readonly SpendingCut[], review: SpendingReview): SpendingCut[] {
  const spent = new Map(review.categories.map((line) => [foldName(line.category), line] as const));
  const seen = new Set<string>();
  const kept: SpendingCut[] = [];
  for (const cut of cuts) {
    const key = foldName(cut.category);
    const line = spent.get(key);
    if (!line || line.debtOnly || seen.has(key)) continue;
    if (!(cut.monthlySaving > 0) || cut.monthlySaving > roundToCents(line.month - line.refunded)) continue;
    seen.add(key);
    kept.push({ ...cut, category: line.category, monthlySaving: roundToCents(cut.monthlySaving) });
    if (kept.length === REVIEW_CUTS_MAX) break;
  }
  return kept;
}

/** Under this many euro saved a month has no «in più»: the share would be a number of four digits about nothing. */
export const REVIEW_SAVED_MIN_EUR = 1;

export interface CutsClosing {
  /** «In tutto: 180 € al mese, 2160 € in un anno, il 9% delle spese di ottobre.» */
  total: string;
  /** «Con questi tagli …» — what the sum would have changed in the month; `null` without income. */
  effect: string | null;
}

/** A whole percentage from one up («il 9%»), one decimal below it («lo 0,4%»): a share, not a rate. */
function shareDecimals(value: number): number {
  return Math.abs(value) >= 1 ? 0 : 1;
}

/**
 * The closing line under the cuts, by code (owner, 2026-12-07): their sum a month and a year, its share
 * of the month's spending, then what the month would have put aside with them — the euro, how much more
 * that is, the savings rate before and after. Without income the line stops at the share. A month that
 * saved nothing has no «in più» and no rate (the app's rule on a savings rate, lib/utils/savingsRate.ts):
 * it says where the month would have closed.
 *
 * Two parts, because the email sets them in two faces: `total` is a line of figures, `effect` a
 * sentence — a whole paragraph in the numeric face was six bold lines at 390.
 */
export function describeCutsClosing(
  review: SpendingReview,
  cuts: readonly SpendingCut[],
  monthName: string,
  formatEur: (value: number) => string,
): CutsClosing {
  const sum = roundToCents(cuts.reduce((total, line) => total + line.monthlySaving, 0));
  const head = `In tutto: ${formatEur(sum)} al mese, ${formatEur(roundToCents(sum * 12))} in un anno`;
  if (!(review.total > 0)) return { total: `${head}.`, effect: null };

  const share = (sum / review.total) * 100;
  const shareDigits = shareDecimals(share);
  const first = `${head}, ${articleForPercent(share, shareDigits)}${formatPercentageIt(share, shareDigits)} delle spese di ${monthName}.`;
  if (!(review.income > 0)) return { total: first, effect: null };

  const saved = roundToCents(review.income - review.total);
  const withCuts = roundToCents(saved + sum);
  if (saved < REVIEW_SAVED_MIN_EUR) {
    const signed = (value: number) => `${value > 0 ? '+' : value < 0 ? '−' : ''}${formatEur(Math.abs(value))}`;
    return { total: first, effect: `Con questi tagli ${monthName} si sarebbe chiuso a ${signed(withCuts)} invece di ${signed(saved)}.` };
  }

  const more = (sum / saved) * 100;
  const moreDigits = shareDecimals(more);
  const second = `Con questi tagli avresti messo da parte ${formatEur(withCuts)} invece di ${formatEur(saved)}, `
    + `${articleForPercent(more, moreDigits)}${formatPercentageIt(more, moreDigits)} in più`;
  const before = meaningfulSavingsRate(review.income, review.total);
  const after = meaningfulSavingsRate(review.income, review.total - sum);
  if (before === null || after === null) return { total: first, effect: `${second}.` };
  return {
    total: first,
    effect: `${second}: il tasso di risparmio sarebbe salito `
      + `${fromThePercent(before, 1)}${formatPercentageIt(before, 1)} ${atThePercent(after, 1)}${formatPercentageIt(after, 1)}.`,
  };
}

/** The verdict's sentence, by code. */
export function describeReviewVerdict(review: SpendingReview, monthLabel: string, formatEur: (value: number) => string): string {
  const head = `A ${monthLabel} hai speso ${formatEur(review.total)}`;
  if (review.typicalTotal === null || review.delta === null) {
    return `${head}. Servono almeno ${REVIEW_MIN_HISTORY_MONTHS} mesi registrati per confrontarlo con il tuo mese tipico.`;
  }
  if (Math.abs(review.delta) < 1) return `${head}: come il tuo mese tipico.`;
  return review.delta > 0
    ? `${head}: ${formatEur(review.delta)} più del tuo mese tipico (${formatEur(review.typicalTotal)}).`
    : `${head}: ${formatEur(-review.delta)} meno del tuo mese tipico (${formatEur(review.typicalTotal)}).`;
}
