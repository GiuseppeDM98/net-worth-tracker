/**
 * FIRE › Monte Carlo — the numbers of the tab, read from the results the service already ran.
 *
 * `runMonteCarloSimulation` produces the success rate, the per-year percentiles, the failure
 * analysis and the final-value histogram; this module turns one run (the base scenario) and the
 * three scenario runs into the shapes the tiles and the narrative read — the horizon dated in
 * calendar years and in age, the year the 10th percentile first touches zero (the «10% peggiore»
 * of the verdict), the final percentiles of ALL simulations (never the survivors-only median),
 * the histogram with the bin holding the median, the scenarios side by side, the Dettaglio's
 * overlay and percentile rows, the plan as typed, and the «changed since the last run» check.
 * Nothing here re-runs a simulation: every figure is one of the run's own.
 *
 * Pure and Firestore-free; `lib/utils/monteCarloNarrative.ts` puts these numbers into words.
 */

import type { MonteCarloCapitalInflow, MonteCarloParams, MonteCarloResults, MonteCarloScenarios, PercentilesData } from '@/types/assets';
import type { VerdictTone } from '@/lib/utils/narrative';
import type { StripFigure } from '@/lib/utils/verdictStrip';
import { binYears, type YearHistogramBin } from '@/lib/utils/yearHistogram';

// ─── Context ──────────────────────────────────────────────────────────────────

export interface MonteCarloContext {
  /** Calendar year of the simulation's year 0. */
  startCalendarYear: number;
  /** The saved age, if any — names «fino a 81 anni»; null drops the age clauses. */
  currentAge: number | null;
}

// ─── The base run ─────────────────────────────────────────────────────────────

export interface FinalPercentiles {
  p10: number;
  p25: number;
  p50: number;
  p75: number;
  p90: number;
}

export interface HistogramBin {
  from: number;
  to: number;
  count: number;
  sharePct: number;
  /** The bin the median of all simulations falls in — outlined on the chart. */
  containsMedian: boolean;
}

export interface MonteCarloRun {
  successRate: number;
  successCount: number;
  failureCount: number;
  simulations: number;
  years: number;
  endCalendarYear: number;
  endAge: number | null;
  /** The median final value of ALL simulations (failed ones count as 0): the last row's p50. */
  medianFinal: number;
  finalPercentiles: FinalPercentiles;
  /** First simulation year (1-based) at which the 10th percentile is zero; null when it never is. */
  p10DepletionYear: number | null;
  p10DepletionCalendarYear: number | null;
  p10DepletionAge: number | null;
  /** Among the failed simulations only — rounded to the year. */
  failureAverageYear: number | null;
  failureAverageCalendarYear: number | null;
  failureMedianYear: number | null;
  failureMedianCalendarYear: number | null;
  histogram: HistogramBin[];
  /** Upper bound of the equal-width range — the 95th percentile the service caps the bins at. */
  histogramCap: number;
  /** Upper bound of the last bin — the largest final value simulated. */
  histogramMax: number;
  /**
   * The failed simulations by the calendar year their capital ran out (2026-09-24): the tile's
   * second view. Shares are of ALL simulations, like the final-value bins'; the median failure
   * year's bin is the reference. Empty when nothing fails.
   */
  failureYearBins: YearHistogramBin[];
  failureYearBinWidth: number;
  /** The first and the last calendar year a simulation ran out; null when none did. */
  failureFirstCalendarYear: number | null;
  failureLastCalendarYear: number | null;
}

/**
 * The first year (from 1) at which the 10th percentile is zero — i.e. at least one simulation in
 * ten has run out of money by then. Year 0 is the starting capital and is never read.
 */
export function resolveP10DepletionYear(percentiles: PercentilesData[]): number | null {
  const hit = percentiles.find((row) => row.year >= 1 && row.p10 <= 0);
  return hit ? hit.year : null;
}

function calendarOf(year: number | null, ctx: MonteCarloContext): number | null {
  return year === null ? null : ctx.startCalendarYear + year;
}

function ageAt(year: number | null, ctx: MonteCarloContext): number | null {
  return year === null || ctx.currentAge === null ? null : ctx.currentAge + year;
}

function buildHistogram(results: MonteCarloResults, median: number): HistogramBin[] {
  const bins = results.distribution;
  const last = bins.length - 1;
  return bins.map((bin, index) => {
    const from = bin.from ?? 0;
    const to = bin.to ?? 0;
    // Half-open bins, the last one closed on its upper bound — the service's own rule.
    const containsMedian = index === last ? median >= from && median <= to : median >= from && median < to;
    return { from, to, count: bin.count, sharePct: bin.percentage, containsMedian };
  });
}

export function summarizeMonteCarloRun(results: MonteCarloResults, params: MonteCarloParams, ctx: MonteCarloContext): MonteCarloRun {
  const years = params.retirementYears;
  const lastRow = results.percentiles[results.percentiles.length - 1];
  const finalPercentiles: FinalPercentiles = lastRow
    ? { p10: lastRow.p10, p25: lastRow.p25, p50: lastRow.p50, p75: lastRow.p75, p90: lastRow.p90 }
    : { p10: 0, p25: 0, p50: 0, p75: 0, p90: 0 };
  const p10DepletionYear = resolveP10DepletionYear(results.percentiles);
  const failureAverageYear = results.failureAnalysis ? Math.round(results.failureAnalysis.averageFailureYear) : null;
  const failureMedianYear = results.failureAnalysis ? Math.round(results.failureAnalysis.medianFailureYear) : null;
  const histogram = buildHistogram(results, finalPercentiles.p50);
  const failureCalendarYears = results.simulations
    .filter((simulation) => !simulation.success && simulation.failureYear !== undefined)
    .map((simulation) => ctx.startCalendarYear + (simulation.failureYear as number));
  const failureYears = binYears(failureCalendarYears, {
    total: params.numberOfSimulations,
    referenceYear: calendarOf(failureMedianYear, ctx),
    ceilingYear: ctx.startCalendarYear + years,
  });

  return {
    successRate: results.successRate,
    successCount: results.successCount,
    failureCount: results.failureCount,
    simulations: params.numberOfSimulations,
    years,
    endCalendarYear: ctx.startCalendarYear + years,
    endAge: ageAt(years, ctx),
    medianFinal: finalPercentiles.p50,
    finalPercentiles,
    p10DepletionYear,
    p10DepletionCalendarYear: calendarOf(p10DepletionYear, ctx),
    p10DepletionAge: ageAt(p10DepletionYear, ctx),
    failureAverageYear,
    failureAverageCalendarYear: calendarOf(failureAverageYear, ctx),
    failureMedianYear,
    failureMedianCalendarYear: calendarOf(failureMedianYear, ctx),
    histogram,
    histogramCap: histogram.length > 1 ? histogram[histogram.length - 2].to : histogram.length === 1 ? histogram[0].to : 0,
    histogramMax: histogram.length > 0 ? histogram[histogram.length - 1].to : 0,
    failureYearBins: failureYears.bins,
    failureYearBinWidth: failureYears.binWidthYears,
    failureFirstCalendarYear: failureCalendarYears.length > 0 ? Math.min(...failureCalendarYears) : null,
    failureLastCalendarYear: failureCalendarYears.length > 0 ? Math.max(...failureCalendarYears) : null,
  };
}

// ─── The phone composition (2026-10-15) ───────────────────────────────────────

/**
 * The ids of the tab's rows below `desktop:` (`useMobileSections` with `tab: 'montecarlo'`, The
 * Closed-Row Rule): every tile but Probabilità, THE tile, which never closes (The
 * First-Screen Rule). Without a run Parametri is the one tile and is not a row.
 */
export const MONTE_CARLO_SECTION_IDS = {
  distribuzione: 'mc-distribuzione',
  scenari: 'mc-scenari',
  parametri: 'mc-parametri',
} as const;

/** The decimals the hero and the verdict print a rate with: none when the rounded rate is whole («95%»), else one («84,2%»). */
export function rateDecimals(value: number): number {
  return Number.isInteger(Math.round(value * 10) / 10) ? 0 : 1;
}

export interface MonteCarloStripInput {
  run: MonteCarloRun;
  comparison: ScenarioComparison | null;
}

/**
 * The two figures of the Monte Carlo's first screen: the median final value — the verdict's «nel
 * caso mediano chiudi con» — opening the Distribuzione, and the bear scenario's probability — the
 * verdict's «nello scenario orso regge nel 61,5%» — opening Scenari. A median at zero is the
 * verdict's own words, never «0 €» (The Stale-Run Rule). The strip is the SHOWN run's until
 * «Esegui»: a stale form moves the Parametri footer, not these cells.
 */
export function selectMonteCarloStrip({ run, comparison }: MonteCarloStripInput): StripFigure[] {
  const bear = comparison?.rows.find((row) => row.key === 'bear') ?? null;
  const cells: StripFigure[] = [
    {
      label: 'Mediana',
      value: run.medianFinal > 0 ? run.medianFinal : null,
      format: 'currency',
      opens: MONTE_CARLO_SECTION_IDS.distribuzione,
      ...(run.medianFinal > 0 ? {} : { reason: 'i soldi finiscono' }),
    },
  ];
  if (bear) cells.push({ label: 'Orso', value: bear.successRate, format: 'percent', decimals: rateDecimals(bear.successRate), opens: MONTE_CARLO_SECTION_IDS.scenari });
  return cells;
}

// ─── The three scenarios ──────────────────────────────────────────────────────

export type ScenarioKey = 'bear' | 'base' | 'bull';

export interface ScenarioResults {
  bear: MonteCarloResults;
  base: MonteCarloResults;
  bull: MonteCarloResults;
}

export interface ScenarioRunSummary {
  key: ScenarioKey;
  successRate: number;
  successCount: number;
  failureCount: number;
  /** Median final value of all simulations (the last row's p50). */
  medianFinal: number;
  p10DepletionCalendarYear: number | null;
}

export interface ScenarioComparison {
  /** Bear, base, bull — in that order. */
  rows: ScenarioRunSummary[];
  /** Bull probability minus bear probability, in points. */
  spreadPoints: number;
}

export const SCENARIO_KEYS: ScenarioKey[] = ['bear', 'base', 'bull'];

export function summarizeScenarios(results: ScenarioResults, params: MonteCarloParams, ctx: MonteCarloContext): ScenarioComparison {
  const rows = SCENARIO_KEYS.map((key) => {
    const run = summarizeMonteCarloRun(results[key], params, ctx);
    return {
      key,
      successRate: run.successRate,
      successCount: run.successCount,
      failureCount: run.failureCount,
      medianFinal: run.medianFinal,
      p10DepletionCalendarYear: run.p10DepletionCalendarYear,
    };
  });
  return { rows, spreadPoints: rows[2].successRate - rows[0].successRate };
}

// ─── Dettaglio: the overlay and the percentile rows ──────────────────────────

export interface OverlayPoint {
  calendarYear: number;
  bearP50: number;
  baseP50: number;
  bullP50: number;
  /** The base scenario's 10–90 band, drawn faintly behind the three medians. */
  baseBand: [number, number];
}

/** The three medians and the base band on one calendar axis (the base run sets the length). */
export function buildOverlaySeries(results: ScenarioResults, startCalendarYear: number): OverlayPoint[] {
  return results.base.percentiles.map((baseRow, index) => ({
    calendarYear: startCalendarYear + baseRow.year,
    bearP50: results.bear.percentiles[index]?.p50 ?? 0,
    baseP50: baseRow.p50,
    bullP50: results.bull.percentiles[index]?.p50 ?? 0,
    baseBand: [baseRow.p10, baseRow.p90],
  }));
}

export interface PercentileRow extends FinalPercentiles {
  calendarYear: number;
}

/** Every `step` years from year 0, plus the last year whatever the horizon. */
export function buildPercentileRows(percentiles: PercentilesData[], startCalendarYear: number, step = 5): PercentileRow[] {
  const lastIndex = percentiles.length - 1;
  return percentiles
    .filter((row, index) => row.year % step === 0 || index === lastIndex)
    .map((row) => ({ calendarYear: startCalendarYear + row.year, p10: row.p10, p25: row.p25, p50: row.p50, p75: row.p75, p90: row.p90 }));
}

// ─── The plan as typed ────────────────────────────────────────────────────────

export type AllocationKey = 'equity' | 'bonds' | 'realEstate' | 'commodities';

export interface PlanAllocationEntry {
  key: AllocationKey;
  /** The class as the sentence names it («azioni»). */
  label: string;
  pct: number;
}

export interface PlanInflow {
  yearOffset: number;
  calendarYear: number;
  amount: number;
}

/** A state pension the withdrawal is net of, from its start year (2026-09-24). */
export interface PlanStatePension {
  yearOffset: number;
  calendarYear: number;
  /** Net, at today's value. */
  annualNetToday: number;
}

/** The tax on withdrawals as the plan states it. */
export interface PlanWithdrawalTax {
  /** Percent. */
  rate: number;
  /** The gain share of the starting capital, percent. */
  gainSharePct: number;
}

export interface MonteCarloPlan {
  initialPortfolio: number;
  /** The pension capital the lock keeps out of the starting portfolio (0 without the lock; the tab passes 0 for an amount typed by hand). */
  lockedValue: number;
  /** The home the FIRE setting keeps out of the starting portfolio, its mortgage with it. */
  excludesHome: boolean;
  annualWithdrawal: number;
  isIndexed: boolean;
  years: number;
  endAge: number | null;
  endCalendarYear: number;
  simulations: number;
  /** Only the classes above 0%, in the model's order. */
  allocation: PlanAllocationEntry[];
  inflows: PlanInflow[];
  /** The state pensions taken off the withdrawal, in start order; empty when none is dated. */
  statePensions: PlanStatePension[];
  /** Null when the tax is not modelled (no cost basis in the portfolio). */
  withdrawalTax: PlanWithdrawalTax | null;
}

const ALLOCATION_LABELS: { key: AllocationKey; label: string; field: keyof MonteCarloParams }[] = [
  { key: 'equity', label: 'azioni', field: 'equityPercentage' },
  { key: 'bonds', label: 'obbligazioni', field: 'bondsPercentage' },
  { key: 'realEstate', label: 'immobili', field: 'realEstatePercentage' },
  { key: 'commodities', label: 'materie prime', field: 'commoditiesPercentage' },
];

/** The FIRE capital as read at one moment, with what it was read under: the home in or out, the funds left out. */
export interface FireCapitalReading {
  capital: number;
  includesHome: boolean;
  /** The ids of the locked funds, joined: the switch, the ages and a fund's own date all move it. */
  lockedFunds: string;
}

/**
 * Whether the capital in the form is the FIRE capital — today's, or the one the form was seeded with while neither the
 * home nor the locked funds have moved (a price reread moves the total by a euro, and the plan is still «il patrimonio senza…») —
 * and not an amount of the reader's own.
 */
export function isFireCapitalOf(typed: number | undefined, seeded: FireCapitalReading | null, today: FireCapitalReading): boolean {
  if (typed === today.capital) return true;
  return seeded !== null && typed === seeded.capital && seeded.includesHome === today.includesHome && seeded.lockedFunds === today.lockedFunds;
}

/**
 * The form after a new seed: a field still as it was seeded takes the new value, one the reader changed stays. The
 * fields of `together` move as one: the four shares sum to 100, and one of them changed keeps all four.
 * `untouched` when no field had been changed.
 */
export function reseedForm<T extends object>(form: T, seeded: T, next: T, together: readonly (keyof T)[]): { form: T; untouched: boolean } {
  const keys = Object.keys(next) as (keyof T)[];
  const isAsSeeded = (key: keyof T) => form[key] === seeded[key];
  const groupAsSeeded = together.every(isAsSeeded);
  const merged = { ...form };
  for (const key of keys) if (together.includes(key) ? groupAsSeeded : isAsSeeded(key)) merged[key] = next[key];
  return { form: merged, untouched: keys.every(isAsSeeded) };
}

export function summarizeMonteCarloPlan(params: MonteCarloParams, inflows: MonteCarloCapitalInflow[], lockedValue: number, ctx: MonteCarloContext, excludesHome = false): MonteCarloPlan {
  return {
    initialPortfolio: params.initialPortfolio,
    lockedValue,
    excludesHome,
    annualWithdrawal: params.annualWithdrawal,
    isIndexed: params.withdrawalAdjustment === 'inflation',
    years: params.retirementYears,
    endAge: ageAt(params.retirementYears, ctx),
    endCalendarYear: ctx.startCalendarYear + params.retirementYears,
    simulations: params.numberOfSimulations,
    allocation: ALLOCATION_LABELS.map(({ key, label, field }) => ({ key, label, pct: params[field] as number })).filter((entry) => entry.pct > 0),
    inflows: inflows.map((inflow) => ({ yearOffset: inflow.year, calendarYear: ctx.startCalendarYear + inflow.year, amount: inflow.amount })),
    statePensions: (params.annualInflows ?? [])
      .map((pension) => ({ yearOffset: pension.fromYear, calendarYear: ctx.startCalendarYear + pension.fromYear, annualNetToday: pension.annualNetToday }))
      .sort((a, b) => a.yearOffset - b.yearOffset),
    withdrawalTax: params.withdrawalTax
      ? { rate: params.withdrawalTax.rate, gainSharePct: params.initialPortfolio > 0 ? Math.max(0, 1 - params.withdrawalTax.basisToday / params.initialPortfolio) * 100 : 0 }
      : null,
  };
}

// ─── Changed since the last run? ──────────────────────────────────────────────

export interface MonteCarloRunInputs {
  params: MonteCarloParams;
  scenarios: MonteCarloScenarios;
  inflows: MonteCarloCapitalInflow[];
}

/** The plan fields a run reads. The single form's market fields are NOT among them: the scenarios carry those. */
const PLAN_FIELDS: (keyof MonteCarloParams)[] = [
  'initialPortfolio',
  'retirementYears',
  'equityPercentage',
  'bondsPercentage',
  'realEstatePercentage',
  'commoditiesPercentage',
  'annualWithdrawal',
  'withdrawalAdjustment',
  'numberOfSimulations',
];

/**
 * True when the typed inputs differ from the ones the shown results were run with — the
 * Parametri footer then says the figures are the last run's until Esegui is pressed.
 */
export function haveRunInputsChanged(last: MonteCarloRunInputs, current: MonteCarloRunInputs): boolean {
  if (PLAN_FIELDS.some((field) => last.params[field] !== current.params[field])) return true;
  for (const key of SCENARIO_KEYS) {
    const a = last.scenarios[key];
    const b = current.scenarios[key];
    for (const field of Object.keys(a) as (keyof typeof a)[]) {
      if (a[field] !== b[field]) return true;
    }
  }
  if (last.inflows.length !== current.inflows.length) return true;
  if (last.inflows.some((inflow, index) => inflow.year !== current.inflows[index].year || inflow.amount !== current.inflows[index].amount)) return true;
  // The pensions and the tax ride on the params (settings-derived): a change is a new plan too.
  const lastPensions = last.params.annualInflows ?? [];
  const currentPensions = current.params.annualInflows ?? [];
  if (lastPensions.length !== currentPensions.length) return true;
  if (lastPensions.some((pension, index) => pension.fromYear !== currentPensions[index].fromYear || pension.annualNetToday !== currentPensions[index].annualNetToday)) return true;
  const lastTax = last.params.withdrawalTax;
  const currentTax = current.params.withdrawalTax;
  if (!!lastTax !== !!currentTax) return true;
  return !!lastTax && !!currentTax && (lastTax.basisToday !== currentTax.basisToday || lastTax.rate !== currentTax.rate);
}

// ─── Tone ─────────────────────────────────────────────────────────────────────

/** The old hero's thresholds, kept: ≥ 90 solid, 80–89 to watch, below 80 to rework. */
export function resolveSuccessTone(successRate: number): VerdictTone {
  if (successRate >= 90) return 'positive';
  if (successRate >= 80) return 'warning';
  return 'negative';
}

// ─── The form's numbers ───────────────────────────────────────────────────────

/**
 * Parses what the Patrimonio iniziale field holds — an it-IT amount («488.600,00»), a plain
 * number («488600») or a mix — into a number; null when nothing numeric is typed.
 */
export function parseItalianNumber(input: string): number | null {
  const cleaned = input.replace(/[^\d,.-]/g, '');
  if (cleaned === '') return null;
  // A comma is the decimal separator; dots are thousands separators unless no comma is present
  // and there is exactly one dot followed by 1-2 digits (a plain «12.5» typed by hand).
  const normalized = cleaned.includes(',')
    ? cleaned.replace(/\./g, '').replace(',', '.')
    : /^-?\d+\.\d{1,2}$/.test(cleaned)
      ? cleaned
      : cleaned.replace(/\./g, '');
  const value = Number.parseFloat(normalized);
  return Number.isFinite(value) ? value : null;
}

/** «488.600» — how the amount field prints a committed value. */
export function formatInputAmount(value: number): string {
  return Math.round(value).toLocaleString('it-IT');
}
