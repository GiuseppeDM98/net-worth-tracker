/**
 * Risk measured on the days of the daily archive (2026-11-23): what the monthly figures cannot
 * see — a fall and a recovery inside one month.
 *
 * A day's return is the move of the instruments held on BOTH days, weighted by what each was worth
 * the day before: prices on yesterday's holdings. A purchase, a sale or a salary change the holdings
 * of the NEXT pair, never the return. The instruments are those of Rendimenti's measured base (the
 * ids the page resolved as out of it are skipped) and only what is worth more than zero on both
 * days: a loan — quantity its principal, value minus that — is a liability, never a holding.
 * Weekends are skipped (no price moves and they would thin the figure); a gap longer than four
 * days is a hole in the archive, not a return.
 * Pure: the points come in ascending, as `useDailySnapshots` returns them.
 */
import type { DailyPoint } from '@/lib/utils/dailySnapshot';

export const DAILY_RISK_MIN_RETURNS = 60;
export const TRADING_DAYS_PER_YEAR = 252;
export const DAILY_GAP_MAX_DAYS = 4;
/** Five years: the furthest back the archive is read, whatever the period. */
export const DAILY_RISK_MAX_DAYS = 1830;

export interface DailyReturn {
  /** The day the return ends on. */
  iso: string;
  pct: number;
}

export interface DailyRiskWindow {
  /** The ids out of Rendimenti's measured base (`excludedAssetIds` of `lib/utils/performanceBase.ts`). */
  excludedAssetIds: readonly string[];
  /** The chosen period in Italian days, both ends included. */
  fromIso: string;
  toIso: string;
}

const noon = (iso: string) => Date.parse(`${iso}T12:00:00Z`);
const isWeekend = (iso: string) => {
  const day = new Date(noon(iso)).getUTCDay();
  return day === 0 || day === 6;
};

/** How many days back from today the archive is read for a period that starts on `fromIso`. */
export function dailyRiskDays(fromIso: string, todayIso: string): number {
  const span = Math.round((noon(todayIso) - noon(fromIso)) / 86_400_000) + 1;
  return Math.min(Math.max(span, 1), DAILY_RISK_MAX_DAYS);
}

export function dailyReturns(points: readonly DailyPoint[], window: DailyRiskWindow): DailyReturn[] {
  const excluded = new Set(window.excludedAssetIds);
  const trading = points.filter((point) => point.iso >= window.fromIso && point.iso <= window.toIso && !isWeekend(point.iso));
  const returns: DailyReturn[] = [];
  for (let index = 1; index < trading.length; index++) {
    const previous = trading[index - 1];
    const current = trading[index];
    if (Math.round((noon(current.iso) - noon(previous.iso)) / 86_400_000) > DAILY_GAP_MAX_DAYS) continue;
    let base = 0;
    let moved = 0;
    for (const [assetId, before] of Object.entries(previous.assets)) {
      if (excluded.has(assetId)) continue;
      const after = current.assets[assetId];
      // Held on both days and worth more than zero on both: a loan (value −quantity) never enters the base.
      if (!after || !(before.q > 0) || !(after.q > 0) || !(before.v > 0) || !(after.v > 0)) continue;
      base += before.v;
      moved += before.v * (after.v / after.q / (before.v / before.q) - 1);
    }
    if (base > 0) returns.push({ iso: current.iso, pct: (moved / base) * 100 });
  }
  return returns;
}

export interface DailyRisk {
  /** How many daily returns the window gives. */
  returns: number;
  /** The days the first and the last return end on. */
  fromIso: string | null;
  toIso: string | null;
  /** Annualised, in percent; null under `DAILY_RISK_MIN_RETURNS`. */
  volatility: number | null;
  /** The deepest fall from a peak, a negative percent; null when it never fell or is not measured. */
  maxDrawdown: number | null;
  troughIso: string | null;
  /** The last day against the latest peak: 0 at a peak, negative below it; null when not measured. */
  currentDrawdown: number | null;
}

export function computeDailyRisk(points: readonly DailyPoint[], window: DailyRiskWindow): DailyRisk {
  const returns = dailyReturns(points, window);
  const empty: DailyRisk = {
    returns: returns.length,
    fromIso: returns[0]?.iso ?? null,
    toIso: returns[returns.length - 1]?.iso ?? null,
    volatility: null,
    maxDrawdown: null,
    troughIso: null,
    currentDrawdown: null,
  };
  if (returns.length < DAILY_RISK_MIN_RETURNS) return empty;

  const mean = returns.reduce((sum, item) => sum + item.pct, 0) / returns.length;
  const variance = returns.reduce((sum, item) => sum + (item.pct - mean) ** 2, 0) / (returns.length - 1);

  let level = 100;
  let peak = 100;
  let deepest = 0;
  let troughIso: string | null = null;
  for (const item of returns) {
    level *= 1 + item.pct / 100;
    if (level > peak) peak = level;
    const fall = (level / peak - 1) * 100;
    if (fall < deepest) {
      deepest = fall;
      troughIso = item.iso;
    }
  }
  return {
    ...empty,
    volatility: Math.sqrt(variance) * Math.sqrt(TRADING_DAYS_PER_YEAR),
    maxDrawdown: deepest < 0 ? deepest : null,
    troughIso,
    currentDrawdown: (level / peak - 1) * 100,
  };
}
