/**
 * Analisi's first screen of a period — verdict, strip, calendar line, «Dove vanno i soldi» — composed by
 * ONE module that the tab and the server both call (doc/guide/cashflow-analisi.md § The summary stage):
 * the tab on its own rows, the server for the summary the page shows while those rows are on their way.
 *
 * Pure, and the result is plain JSON: no Date, nothing a store would lose.
 */
import { fromZonedTime } from 'date-fns-tz';
import type { CategorySlice } from '@/lib/utils/cashflowComposition';
import { resolvePeriodLabel, type AnalisiFigures } from '@/lib/utils/analisiFigures';
import { selectAnalisiStrip, type AnalisiPeriod, type MonthRef } from '@/lib/utils/analisiSummary';
import { describeAnalisiScope, describeAnalisiSubject, describeSpendingRanking } from '@/lib/utils/analisiNarrative';
import { composeClosedVerdict } from '@/lib/utils/closedVerdict';
import { getItalyMonthYear, ITALY_TIMEZONE } from '@/lib/utils/dateHelpers';
import type { PageVerdictModel } from '@/lib/utils/narrative';
import type { StripFigure } from '@/lib/utils/verdictStrip';

export interface AnalisiFirstScreen {
  /** The Italian year the screen was composed in; the tab shows a summary only on that year's «Anno corrente». */
  year: number;
  /** Whether the period holds a row: without one the page keeps its skeleton (a summary cannot tell an empty account). */
  hasRows: boolean;
  /** The COMPOSED model (`composeClosedVerdict`): what the page hands to `PageVerdict`. */
  verdict: PageVerdictModel;
  strip: StripFigure[];
  /** The calendar line under the strip. */
  scope: ReturnType<typeof describeAnalisiScope>;
  /** The props of «Dove vanno i soldi» that come from the rows. */
  classifica: {
    eyebrow: string;
    categories: CategorySlice[];
    subCategories: AnalisiFigures['subCategorySlices'];
    typeShares: AnalisiFigures['flow']['typeShares'];
    spending: number;
    reading: ReturnType<typeof describeSpendingRanking>;
  };
}

/** The period the page opens on: «Anno corrente», the whole year, no month. */
export function defaultAnalisiPeriod(today: MonthRef): AnalisiPeriod {
  return { mode: 'current', year: today.year, month: null };
}

/**
 * The rows the default period reads, as instants: 1 January of last year (its baseline, and the six months
 * before today's for the anomalies) to 31 December of this year (its calendar), in Italy.
 */
export function analisiSummaryWindow(now: Date): { start: Date; end: Date } {
  const { year } = getItalyMonthYear(now);
  return {
    start: fromZonedTime(`${year - 1}-01-01T00:00:00.000`, ITALY_TIMEZONE),
    end: fromZonedTime(`${year}-12-31T23:59:59.999`, ITALY_TIMEZONE),
  };
}

/** The slices of a composition as the ranked rows the readings take. */
export function toRanking(slices: CategorySlice[]) {
  return {
    rows: slices.map((slice) => ({ category: slice.name, categoryKey: slice.key, amount: slice.value, percentage: slice.percentage })),
    total: slices.reduce((sum, slice) => sum + slice.value, 0),
    remainder: null,
  };
}

export function composeAnalisiFirstScreen(figures: AnalisiFigures, period: AnalisiPeriod, today: MonthRef, historyStartYear: number): AnalisiFirstScreen {
  // The strip: the period's income and what was left, the Periodo's own figures (The Binding-Clause
  // Rule keeps the calendar in the `scope` under them, at every width).
  const strip = selectAnalisiStrip(figures.totals, { notStarted: describeAnalisiSubject(period, today, historyStartYear).future });
  return {
    year: today.year,
    hasRows: figures.periodExpenses.length > 0,
    verdict: composeClosedVerdict(figures.verdict, strip),
    strip,
    scope: describeAnalisiScope({ scheduled: figures.scheduled, period, today }),
    classifica: {
      eyebrow: `Dove vanno i soldi · ${resolvePeriodLabel(period)}`,
      categories: figures.expenseSlices,
      subCategories: figures.subCategorySlices,
      typeShares: figures.flow.typeShares,
      spending: figures.flow.expensesTotal,
      reading: describeSpendingRanking(toRanking(figures.expenseSlices), figures.flow),
    },
  };
}
