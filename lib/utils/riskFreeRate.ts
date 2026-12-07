/**
 * The risk-free rate a return is measured against (owner, 2026-12-07).
 *
 * Two references. The default is the yield of the ten-year BTP — the ECB's monthly series, stored by
 * the snapshot cron (lib/server/btpYieldService.ts) — averaged over the months a period measures: the
 * Sharpe ratio of 2024 is read against the yield of 2024, not against today's. The other is a fixed
 * value the user sets («Un mio valore»), because their reference may be another instrument.
 *
 * The series is public data and may be missing (a deployment whose cron has not run yet, a failed
 * read): the period then falls back to the stored fixed rate, and says so through `source` — never
 * a silent default.
 *
 * Pure, no imports: read by the performance service, the Rendimenti page, the PDF and Impostazioni.
 */

export type RiskFreeMode = 'btp10y' | 'custom';

/** An account that never chose reads the BTP (owner, 2026-12-07): the field absent means this. */
export const DEFAULT_RISK_FREE_MODE: RiskFreeMode = 'btp10y';

/** The fixed rate of an account that never stored one. */
export const DEFAULT_RISK_FREE_RATE = 2.5;

/** One month of the series: `month` 1-12, `rate` an annual percentage (4.68 = 4,68%). */
export interface RiskFreeMonth {
  year: number;
  month: number;
  rate: number;
}

/** Where a period's rate came from: the BTP series, the user's fixed value, or that value because the series could not be read. */
export type RiskFreeSource = 'btp10y' | 'custom' | 'fallback';

/** What a period's rate is resolved from. */
export interface RiskFreeReference {
  mode: RiskFreeMode;
  /** The stored fixed rate, or the default: «Un mio valore», and the fallback of the BTP mode. */
  fixedRate: number;
  /** The BTP series, oldest month first; `null` when it was not read or holds no month. */
  series: readonly RiskFreeMonth[] | null;
}

export interface PeriodRiskFree {
  rate: number;
  source: RiskFreeSource;
  /** Months of the window after the series' last published month, read at that month's yield. */
  carriedMonths: number;
}

interface YearMonth {
  year: number;
  month: number;
}

const monthIndex = ({ year, month }: YearMonth) => year * 12 + (month - 1);

export function resolveRiskFreeMode(settings: { riskFreeMode?: RiskFreeMode } | null | undefined): RiskFreeMode {
  return settings?.riskFreeMode === 'custom' ? 'custom' : DEFAULT_RISK_FREE_MODE;
}

/**
 * The reference of an account, from its settings and the series as read.
 *
 * `??` on the rate, not `||`: a deliberate 0% is a legitimate fixed value (it makes Sharpe the raw
 * return over volatility) and must not become the default.
 */
export function buildRiskFreeReference(
  settings: { riskFreeMode?: RiskFreeMode; riskFreeRate?: number } | null | undefined,
  series: readonly RiskFreeMonth[] | null | undefined,
): RiskFreeReference {
  return {
    mode: resolveRiskFreeMode(settings),
    fixedRate: settings?.riskFreeRate ?? DEFAULT_RISK_FREE_RATE,
    series: series && series.length > 0 ? series : null,
  };
}

/** A reference that is one fixed rate for every period — a caller that holds a number, not the settings. */
export function fixedRiskFree(rate: number): RiskFreeReference {
  return { mode: 'custom', fixedRate: rate, series: null };
}

/** The last published month of the series, or `null` without one. */
export function latestRiskFreeMonth(series: readonly RiskFreeMonth[] | null | undefined): RiskFreeMonth | null {
  if (!series || series.length === 0) return null;
  return series.reduce((latest, point) => (monthIndex(point) > monthIndex(latest) ? point : latest));
}

/**
 * The series over the months `first`…`last`, both included, one point per month that has a yield.
 *
 * A month the ECB has not published yet (the series runs one to two months behind) or skipped takes
 * the last yield published before it, flagged `carried`; a month before the series began has no
 * point at all — it is not invented.
 */
export function riskFreeMonthsInWindow(
  series: readonly RiskFreeMonth[] | null | undefined,
  first: YearMonth,
  last: YearMonth,
): Array<RiskFreeMonth & { carried: boolean }> {
  if (!series || series.length === 0) return [];
  const byIndex = new Map(series.map((point) => [monthIndex(point), point.rate] as const));
  const sorted = [...byIndex.keys()].sort((a, b) => a - b);
  const points: Array<RiskFreeMonth & { carried: boolean }> = [];
  let cursor = 0;
  let previous: number | null = null;
  for (let index = monthIndex(first); index <= monthIndex(last); index += 1) {
    while (cursor < sorted.length && sorted[cursor] <= index) {
      previous = sorted[cursor];
      cursor += 1;
    }
    if (previous === null) continue;
    points.push({ year: Math.floor(index / 12), month: (index % 12) + 1, rate: byIndex.get(previous)!, carried: previous !== index });
  }
  return points;
}

/**
 * The rate of the period that measures the months `first`…`last`.
 *
 * BTP mode: the arithmetic mean of the monthly yields over those months (`riskFreeMonthsInWindow`).
 * Without a series, or with a window wholly before it, the fixed rate as `fallback`. Custom mode:
 * the fixed rate, whatever the window.
 */
export function resolvePeriodRiskFree(reference: RiskFreeReference, first: YearMonth, last: YearMonth): PeriodRiskFree {
  if (reference.mode === 'custom') return { rate: reference.fixedRate, source: 'custom', carriedMonths: 0 };
  const months = riskFreeMonthsInWindow(reference.series, first, last);
  if (months.length === 0) return { rate: reference.fixedRate, source: 'fallback', carriedMonths: 0 };

  const lastPublished = latestRiskFreeMonth(reference.series)!;
  const carriedMonths = months.filter((point) => monthIndex(point) > monthIndex(lastPublished)).length;
  const rate = months.reduce((sum, point) => sum + point.rate, 0) / months.length;
  return { rate, source: 'btp10y', carriedMonths };
}

/** The rate of a computation that has no window to measure (too few snapshots): the fixed one, named for what it is. */
export function resolveUnmeasuredRiskFree(reference: RiskFreeReference): PeriodRiskFree {
  return { rate: reference.fixedRate, source: reference.mode === 'custom' ? 'custom' : 'fallback', carriedMonths: 0 };
}

/**
 * Everything about the reference that decides a cached metric, as one token: the mode, the fixed
 * rate where it is read, and the series by its length, its last month and the sum of its yields —
 * a month the ECB revises moves the sum.
 */
export function riskFreeSignature(reference: RiskFreeReference): string {
  if (reference.mode === 'custom') return `c${reference.fixedRate}`;
  const last = latestRiskFreeMonth(reference.series);
  if (!reference.series || !last) return `f${reference.fixedRate}`;
  const sum = reference.series.reduce((total, point) => total + Math.round(point.rate * 1000), 0);
  return `b${reference.series.length}.${last.year}.${last.month}.${sum}`;
}

/**
 * The BTP's yield as the Auto-calcolo formula takes it when the reader presses «Aggiorna»: two
 * decimals, the precision of the field «Un mio valore» (the ECB publishes three).
 */
export function riskFreeForFormula(month: RiskFreeMonth): number {
  return Math.round(month.rate * 100) / 100;
}
