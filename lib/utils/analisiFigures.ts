/**
 * Analisi's figures, from the rows to the verdict, as ONE function that the tab and the server both call
 * (doc/guide/cashflow-analisi.md § The summary stage): the tab on the whole collection and the period
 * its reader picked, the server on two calendar years and the default period.
 *
 * Pure: today and the instant are arguments, never a clock read here, and every row falls in its Italian
 * month (the server runs in UTC).
 */
import type { Expense } from '@/types/expenses';
import { MONTH_NAMES } from '@/lib/constants/months';
import { getItalyDate, getItalyMonth, getItalyYear, toDate } from '@/lib/utils/dateHelpers';
import {
  buildExpenseComposition,
  detectSpendingAnomalies,
  type CategorySlice,
  type SpendingAnomaly,
} from '@/lib/utils/cashflowComposition';
import {
  buildCategoryComparison,
  computeTotalsPacing,
  resolveComparisonScope,
  type CategoryDeltaRow,
  type ComparisonMonthScope,
  type TotalsPacing,
} from '@/lib/utils/comparisonDeltas';
import {
  summarizePeriodCashflow,
  summarizeScheduled,
  type PeriodCashflowTotals,
  type ScheduledSlice,
} from '@/lib/utils/tracciamentoSummary';
import {
  buildSubCategoryRanking,
  resolveCategoryMovers,
  resolvePeriodThroughMonth,
  resolveSingleMonth,
  summarizeFlow,
  type AnalisiPeriod,
  type MonthRef,
} from '@/lib/utils/analisiSummary';
import { buildAnalisiVerdict, describeBaseline } from '@/lib/utils/analisiNarrative';
import type { PageVerdictModel } from '@/lib/utils/narrative';

/** An expense's Italian month: the resolver the pure layer is handed. */
export const monthOf = (expense: Expense): MonthRef => {
  const date = toDate(expense.date);
  return { year: getItalyYear(date), month: getItalyMonth(date) };
};

/** The same, with the day: the running month's cut, and the caption of a single expense («12 ago»). */
export const dayOf = (expense: Expense): MonthRef & { day: number } => {
  const date = getItalyDate(toDate(expense.date));
  return { year: date.getFullYear(), month: date.getMonth() + 1, day: date.getDate() };
};

/** «Agosto 2026», «2026», «Storico completo» — the window every period-scoped block names. */
export function resolvePeriodLabel(period: AnalisiPeriod): string {
  if (period.year === null) return 'Storico completo';
  if (period.month !== null) return `${MONTH_NAMES[period.month - 1]} ${period.year}`;
  return String(period.year);
}

export interface AnalisiFiguresInput {
  /** Every row the period, its baseline and its anomalies may read (the page: the whole collection). */
  expenses: Expense[];
  period: AnalisiPeriod;
  /** Today in the Italian calendar, and its day of the month. */
  today: MonthRef;
  dayOfMonth: number;
  /** The same clock as an instant: what splits happened from scheduled. */
  now: Date;
  historyStartYear: number;
}

export interface AnalisiFigures {
  /** The rows from the history floor on. */
  baseExpenses: Expense[];
  periodExpenses: Expense[];
  scheduled: ScheduledSlice;
  totals: PeriodCashflowTotals;
  expenseSlices: CategorySlice[];
  subCategorySlices: ReturnType<typeof buildSubCategoryRanking>;
  flow: ReturnType<typeof summarizeFlow>;
  singleMonth: MonthRef | null;
  anomalies: SpendingAnomaly[];
  comparisonYear: number | null;
  scope: ComparisonMonthScope | null;
  pacing: TotalsPacing | null;
  baseline: string | null;
  comparisonRows: CategoryDeltaRow[] | null;
  movers: ReturnType<typeof resolveCategoryMovers>;
  verdict: PageVerdictModel;
}

/**
 * The rows of the period. A year is January → December even while it is running (the Tracciamento rule):
 * recurring series and instalments are materialised as real future-dated rows, and the page shows
 * them rather than hiding them. What has not happened yet is never passed off as done —
 * `scheduled` carries it, and the verdict closes by naming it.
 */
function selectPeriodExpenses(baseExpenses: Expense[], period: AnalisiPeriod, today: MonthRef): Expense[] {
  // The history closes on the current year, calendar included — not on the last row written.
  if (period.year === null) return baseExpenses.filter((e) => getItalyYear(toDate(e.date)) <= today.year);
  // «Da inizio anno» stops at the end of today's month; every other window takes its months whole.
  const throughMonth = resolvePeriodThroughMonth(period, today);
  return baseExpenses.filter((e) => {
    const date = toDate(e.date);
    if (getItalyYear(date) !== period.year) return false;
    if (throughMonth !== null && getItalyMonth(date) > throughMonth) return false;
    return period.month === null || getItalyMonth(date) === period.month;
  });
}

export function computeAnalisiFigures({ expenses, period, today, dayOfMonth, now, historyStartYear }: AnalisiFiguresInput): AnalisiFigures {
  const baseExpenses = expenses.filter((e) => getItalyYear(toDate(e.date)) >= historyStartYear);
  const periodExpenses = selectPeriodExpenses(baseExpenses, period, today);
  // The part of the period still ahead. The figures below include it; this is what lets every
  // sentence say so instead of letting a forecast read as a fact.
  const scheduled = summarizeScheduled(periodExpenses, now);

  const totals = summarizePeriodCashflow(periodExpenses);
  const expenseSlices = buildExpenseComposition(periodExpenses);
  const subCategorySlices = buildSubCategoryRanking(periodExpenses);
  const flow = summarizeFlow(periodExpenses);

  // The month the anomalies run on — an Off-Axis figure the tile names; null when none can be meant.
  // Read on every row, not from the floor on: the six months before it may start under the floor.
  const singleMonth = resolveSingleMonth(period, today);
  const anomalies = singleMonth ? detectSpendingAnomalies(expenses, singleMonth.year, singleMonth.month, monthOf) : [];

  // YoY pacing against the year before — scope AND caption from the SAME module the Confronto
  // reads, so the two cannot diverge on which window they measure. Each period compares on its
  // OWN span: «Da inizio anno» on the months lived, «Anno corrente» and a closed year on twelve.
  // Null in Storico, for a month that has not started, or when the previous year predates the
  // tracked history.
  const comparisonYear = period.year !== null && period.year - 1 >= historyStartYear ? period.year - 1 : null;
  // The running month is cut at today's DAY on both sides (Tracciamento's «stessi giorni»), so
  // the rows go in with their day: `dayOf` is `monthOf` plus the day the cut reads.
  const scope = resolveComparisonScope(period.mode, period.month, today.month, dayOfMonth);
  const pacing = period.year === null || comparisonYear === null || !scope ? null : computeTotalsPacing(expenses, period.year, comparisonYear, scope, dayOf);
  const baseline = scope && comparisonYear !== null && pacing ? describeBaseline(scope, comparisonYear) : null;
  // The category deltas of the same window: the verdict's movers and «Cosa è cambiato» read ONE list.
  const comparisonRows =
    period.year === null || comparisonYear === null || !scope || !pacing ? null : buildCategoryComparison(expenses, period.year, comparisonYear, scope, dayOf);
  const movers = comparisonRows ? resolveCategoryMovers(comparisonRows) : { grown: null, shrunk: null };

  const verdict = buildAnalisiVerdict({
    period,
    today,
    historyStartYear,
    totals,
    scheduled,
    pacing,
    baseline,
    topCategory: expenseSlices[0]
      ? { label: expenseSlices[0].name, percentage: expenseSlices[0].percentage, categoryKey: expenseSlices[0].categoryKey, expenseType: expenseSlices[0].expenseType }
      : null,
    grown: movers.grown,
    shrunk: movers.shrunk,
    anomalies,
    anomalyMonth: singleMonth,
  });

  return {
    baseExpenses,
    periodExpenses,
    scheduled,
    totals,
    expenseSlices,
    subCategorySlices,
    flow,
    singleMonth,
    anomalies,
    comparisonYear,
    scope,
    pacing,
    baseline,
    comparisonRows,
    movers,
    verdict,
  };
}
