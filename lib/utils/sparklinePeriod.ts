/**
 * Slices the hero sparkline's monthly history down to a selected period.
 *
 * Pure and framework-free so it's directly unit-testable. The server provides the
 * whole snapshot history (see dashboardOverviewService.ts) — one point per month, so
 * "1M" really means "this month vs last" (2 points), not intra-month granularity, and
 * "All" is every month recorded.
 *
 * «3M» alone may be drawn on the days of the daily archive instead (`dailySparkline`, 2026-11-23):
 * the points the hero draws are `SparklinePoint`s, a month or a day by the length of their label.
 */

import type { DashboardOverviewSparklinePoint } from '@/types/dashboardOverview';
import type { SparklinePeriod } from '@/components/dashboard/PeriodSelector';
import { MIN_DAILY_POINTS } from '@/lib/utils/dailySnapshot';

/** A point of the hero sparkline: a month (the server's summary) or, on a short period, a day of the archive. */
export interface SparklinePoint {
  totalNetWorth: number;
  /** YYYY-MM for a monthly point, YYYY-MM-DD for a daily one. */
  label: string;
}

export const SPARKLINE_DAILY_PERIOD: SparklinePeriod = '3M';
export const SPARKLINE_DAILY_DAYS = 92;

/** The daily net worth as sparkline points, when there are enough to draw a line that says more than four months. */
export function dailySparkline(points: ReadonlyArray<{ iso: string; netWorth: number }>): SparklinePoint[] | null {
  if (points.length < MIN_DAILY_POINTS) return null;
  return points.map((point) => ({ totalNetWorth: point.netWorth, label: point.iso }));
}

export function monthlySparkline(data: DashboardOverviewSparklinePoint[]): SparklinePoint[] {
  return data.map((point) => ({ totalNetWorth: point.totalNetWorth, label: `${point.year}-${String(point.month).padStart(2, '0')}` }));
}

const PERIOD_MONTHS: Partial<Record<SparklinePeriod, number>> = {
  '3M': 3,
  '6M': 6,
  '1A': 12,
  '3A': 36,
};

export function filterSparklineByPeriod(
  data: DashboardOverviewSparklinePoint[],
  period: SparklinePeriod
): DashboardOverviewSparklinePoint[] {
  if (data.length === 0) return data;
  if (period === 'All') return data;

  if (period === 'YTD') {
    const currentYear = data[data.length - 1].year;
    const ytd = data.filter((d) => d.year === currentYear);
    // A user checking in January has ~1 YTD point — fall back to the last 2
    // points (previous month + now) so the chart always has a line to draw.
    return ytd.length >= 2 ? ytd : data.slice(-2);
  }

  const months = PERIOD_MONTHS[period] ?? data.length;
  // +1 for the baseline point the line starts from.
  return data.slice(-(months + 1));
}
