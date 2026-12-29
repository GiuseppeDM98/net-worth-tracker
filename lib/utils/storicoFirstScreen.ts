/**
 * Storico's first screen — header line, verdict, strip, Evoluzione — composed by ONE module that the
 * page and the server both call (doc/guide/storico.md § The summary stage): the page on its own reads,
 * the server for the summary the page shows while those reads are on their way. Same functions on the
 * same rows, so the two print the same figures.
 *
 * Pure: the instant is an argument, never a clock read here, and every calendar month is the Italian
 * one (the server runs in UTC). The result is plain JSON: no Date, nothing a store would lose.
 */
import { prepareDoublingTimeData, prepareNetWorthHistoryData } from '@/lib/services/chartService';
import type { Asset, AssetAllocationSettings, DoublingMilestone, MonthlySnapshot } from '@/types/assets';
import type { AssetTransaction } from '@/types/assetTransactions';
import type { Expense } from '@/types/expenses';
import type { PensionContribution } from '@/types/pension';
import { getItalyMonthYear } from '@/lib/utils/dateHelpers';
import { buildYearlyGrowthDrivers, type GrowthDriverContext, type YearlyGrowthDrivers } from '@/lib/utils/growthDrivers';
import type { Narrative, PageVerdictModel } from '@/lib/utils/narrative';
import { resolvePensionReturnStart } from '@/lib/utils/pensionReturn';
import {
  buildDriverLedger,
  buildStoricoVerdict,
  describeEvolution,
  describeEvolutionAside,
  describeRunningWindowShort,
  describeStoricoHeader,
} from '@/lib/utils/storicoNarrative';
import {
  resolveFeaturedDriverYear,
  selectDriverYears,
  selectStoricoStrip,
  sortSnapshots,
  summarizeAllTimeHigh,
  summarizeGrowth,
  summarizeGrowthPace,
  summarizeMonthlyMoves,
  withMonthDeltas,
  type AllTimeHigh,
  type EvolutionPoint,
  type GrowthPace,
  type GrowthSummary,
  type MonthlyMoves,
} from '@/lib/utils/storicoSummary';
import type { StripFigure } from '@/lib/utils/verdictStrip';

/** What Storico shows before its own reads land: plain JSON, built by the page's own functions. */
export interface StoricoFirstScreen {
  /** `describeStoricoHeader(growth)`. */
  headerDescription: string | undefined;
  verdict: PageVerdictModel;
  /** `selectStoricoStrip(…)`; empty with fewer than two snapshots. */
  strip: StripFigure[];
  /** Evoluzione's props; null with no snapshot (the verdict alone, the page's empty branch). */
  evoluzione: {
    aside: string;
    reading: Narrative | null;
    growth: GrowthSummary;
    pace: GrowthPace;
    points: EvolutionPoint[];
    noteCount: number;
    /** The latest snapshot is of the month still running: rewritten every evening, not a month's end yet. */
    isLatestRunning: boolean;
  } | null;
}

/** The values the first screen is composed from — the page computes them in its memos, the server here. */
export interface StoricoFirstScreenParts {
  growth: GrowthSummary | null;
  moves: MonthlyMoves;
  ath: AllTimeHigh | null;
  pace: GrowthPace;
  lastDoublingEnd: DoublingMilestone['endDate'] | null;
  evolutionPoints: EvolutionPoint[];
  noteCount: number;
  featuredDriverYear: { row: YearlyGrowthDrivers; isRunning: boolean } | null;
  /** The Italian month of the instant the screen is composed at. */
  currentMonth: { year: number; month: number };
}

export interface StoricoFirstScreenInputs {
  snapshots: MonthlySnapshot[];
  expenses: Expense[];
  transactions: AssetTransaction[];
  assets: Asset[];
  pensionContributions: PensionContribution[];
  settings: Pick<AssetAllocationSettings, 'cashflowHistoryStartYear' | 'pensionReturnStartMonth'> | null;
  /** The request's instant: which year is running, which rows are still in calendar. */
  now: Date;
}

/** The cashflow floor when the settings carry none. */
export const DEFAULT_CASHFLOW_START_YEAR = 2025;

export function computeStoricoFirstScreenParts(inputs: StoricoFirstScreenInputs): StoricoFirstScreenParts {
  const ordered = sortSnapshots(inputs.snapshots);
  const lastDoubling = prepareDoublingTimeData(ordered, 'geometric').milestones.at(-1) ?? null;
  const startYear = inputs.settings?.cashflowHistoryStartYear ?? DEFAULT_CASHFLOW_START_YEAR;
  const driverContext: GrowthDriverContext = {
    expenses: inputs.expenses,
    transactions: inputs.transactions,
    assets: inputs.assets,
    pension: {
      contributions: inputs.pensionContributions,
      startMonth: resolvePensionReturnStart(inputs.pensionContributions, inputs.settings?.pensionReturnStartMonth),
    },
    today: inputs.now,
  };
  const driverYears = selectDriverYears(buildYearlyGrowthDrivers(ordered, driverContext), startYear);
  const currentMonth = getItalyMonthYear(inputs.now);
  return {
    growth: summarizeGrowth(ordered),
    moves: summarizeMonthlyMoves(ordered),
    ath: summarizeAllTimeHigh(ordered),
    pace: summarizeGrowthPace(ordered),
    lastDoublingEnd: lastDoubling ? lastDoubling.endDate : null,
    evolutionPoints: withMonthDeltas(prepareNetWorthHistoryData(ordered)),
    noteCount: ordered.filter((snapshot) => snapshot.note && snapshot.note.trim() !== '').length,
    featuredDriverYear: resolveFeaturedDriverYear(driverYears, currentMonth.year),
    currentMonth,
  };
}

export function composeStoricoFirstScreen(parts: StoricoFirstScreenParts): StoricoFirstScreen {
  const { growth, moves, ath, pace, featuredDriverYear, currentMonth } = parts;
  // The strip: the last twelve months (Evoluzione's third chip, its euro lifted) and ONE cell of the
  // Driver — the featured year's savings as its ledger prints them (doc/guide/storico.md § Composizione
  // mobile). With fewer than two snapshots there is nothing to measure: no strip.
  const strip =
    growth && growth.snapshotCount >= 2
      ? selectStoricoStrip({
          pace,
          featured: featuredDriverYear,
          ledger: featuredDriverYear ? buildDriverLedger(featuredDriverYear.row) : [],
          window: featuredDriverYear?.isRunning ? describeRunningWindowShort(featuredDriverYear.row) : null,
        })
      : [];
  return {
    headerDescription: describeStoricoHeader(growth),
    verdict: buildStoricoVerdict({ growth, moves, pace, lastDoubling: parts.lastDoublingEnd }),
    strip,
    evoluzione: growth
      ? {
          aside: describeEvolutionAside(growth),
          reading: describeEvolution({ ath, moves, currentMonth }),
          growth,
          pace,
          points: parts.evolutionPoints,
          noteCount: parts.noteCount,
          isLatestRunning: growth.latest.year === currentMonth.year && growth.latest.month === currentMonth.month,
        }
      : null,
  };
}
