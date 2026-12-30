/**
 * The Panoramica's first screen — header, verdict, strip — composed by ONE module that the page and its
 * stage both call (doc/guide/panoramica.md § The figures in the HTML): the stage is rendered on the server,
 * before the page can run, and the page takes its place on the same words.
 *
 * Pure: the clock is a parameter, so the two compose on the same instant.
 */
import { composeClosedVerdict } from '@/lib/utils/closedVerdict';
import { getItalyDate } from '@/lib/utils/dateHelpers';
import { getGreeting } from '@/lib/utils/getGreeting';
import { overviewDay, overviewMonthWords, type CalendarDay, type OverviewMonthWords } from '@/lib/utils/overviewDay';
import { buildOverviewVerdict, resolveLivedCashflow, type OverviewVerdictInput } from '@/lib/utils/overviewNarrative';
import { monthSavingsRate, selectOverviewStrip } from '@/lib/utils/overviewSummary';
import { resolvePrimiPassi } from '@/lib/utils/primiPassi';
import type { DashboardOverviewPayload } from '@/types/dashboardOverview';

const ITALIAN_LONG_DATE = new Intl.DateTimeFormat('it-IT', {
  weekday: 'long',
  day: 'numeric',
  month: 'long',
  year: 'numeric',
});

/** A longer name would push the date out of the phone's navbar: the greeting goes alone. */
const MAX_GREETED_NAME_CHARS = 20;

export interface OverviewHeader {
  title: string;
  date: string;
}

/** The greeting and today's date, both in Italian wall-clock time. */
export function composeOverviewHeader(now: Date, displayName: string | null | undefined): OverviewHeader {
  const italyNow = getItalyDate(now);
  const { greeting } = getGreeting(italyNow.getHours());
  const firstName = displayName?.split(' ')[0];
  const title = firstName && firstName.length <= MAX_GREETED_NAME_CHARS ? `${greeting} ${firstName}` : greeting;
  return { title, date: ITALIAN_LONG_DATE.format(italyNow) };
}

export interface OverviewFirstScreen {
  header: OverviewHeader;
  /** The day of the FIGURES, never the clock's: a payload of last month is read with its own date. */
  today: CalendarDay;
  /** How the strip, the chips, the asides and the badge name that month and that year. */
  monthWords: OverviewMonthWords;
  verdictInput: OverviewVerdictInput;
  /** What the page hands to `OverviewVerdict`: composed over the strip, or whole when nothing is recorded. */
  closedVerdict: ReturnType<typeof buildOverviewVerdict>;
  strip: ReturnType<typeof selectOverviewStrip>;
  /** No step of «Primi passi» is done: the flags' half of the first run (the other is the viewer's choice to hide it). */
  noStepDone: boolean;
}

export function composeOverviewFirstScreen(
  overview: DashboardOverviewPayload,
  now: Date,
  displayName: string | null | undefined,
): OverviewFirstScreen {
  const updatedAt = overview.freshness.updatedAt;
  const today = overviewDay(updatedAt, now);
  const monthWords = overviewMonthWords(updatedAt, now);
  const primiPassi = resolvePrimiPassi(overview.flags);
  // The verdict judges the cashflow already happened; the Cashflow tile keeps the whole month.
  const cashflow = resolveLivedCashflow(overview.expenseStats);

  const verdictInput: OverviewVerdictInput = {
    month: today.month,
    totalValue: overview.metrics.totalValue,
    monthlyVariation: overview.variations.monthly,
    yearlyVariation: overview.variations.yearly,
    yearWords: monthWords.inYear,
    isNewATH: overview.ath?.isNewATH ?? false,
    savingsRate: cashflow ? cashflow.savingsRate : monthSavingsRate(overview.expenseStats),
    cashflow,
    marketEffect: overview.marketEffect ?? null,
    monthFlows: overview.monthFlows ?? null,
    topMover: overview.topMovers?.[0] ?? null,
    sales: overview.monthSales ?? null,
    nothingRecorded: primiPassi?.nothingRecorded ?? false,
  };
  const verdict = buildOverviewVerdict(verdictInput);
  const strip = selectOverviewStrip(overview, monthWords);

  return {
    header: composeOverviewHeader(now, displayName),
    today,
    monthWords,
    verdictInput,
    // With nothing recorded the verdict is the instruction of an empty state and stays whole (The
    // First-Screen Rule), though a Cashflow row already fills a cell.
    closedVerdict: verdictInput.nothingRecorded ? verdict : composeClosedVerdict(verdict, strip),
    strip,
    noStepDone: primiPassi?.steps.every((step) => step.state !== 'done') ?? false,
  };
}
