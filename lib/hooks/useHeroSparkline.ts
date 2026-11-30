'use client';

/**
 * The hero sparkline's points, for the two pages that show the hero (Panoramica and Patrimonio,
 * one component): on «3M» the days of the daily archive once it holds enough of them, the server's
 * months on every other period and whenever the days are missing (2026-11-23).
 *
 * Additive: the archive is read only on «3M» (no read, no first-screen cost on the default «1A»);
 * while it loads, and when it fails, the monthly line stays — same height, no skeleton. The read
 * runs in a chunk of its own (`useDeferredDailySnapshots`): the page renders the returned `reader`
 * beside the hero, and the first load of the two pages does not carry it.
 */

import type { ReactNode } from 'react';
import type { SparklinePeriod } from '@/components/dashboard/PeriodSelector';
import type { DashboardOverviewSparklinePoint } from '@/types/dashboardOverview';
import { useDeferredDailySnapshots } from '@/lib/hooks/useDeferredDailySnapshots';
import {
  dailySparkline,
  filterSparklineByPeriod,
  monthlySparkline,
  SPARKLINE_DAILY_DAYS,
  SPARKLINE_DAILY_PERIOD,
  type SparklinePoint,
} from '@/lib/utils/sparklinePeriod';

/** The hero's line: the archive's days on «3M» when it holds enough of them, the server's months otherwise. */
export function useHeroSparkline(
  ownerId: string | undefined,
  period: SparklinePeriod,
  monthly: DashboardOverviewSparklinePoint[] | undefined,
): { points: SparklinePoint[]; reader: ReactNode } {
  const isDailyPeriod = period === SPARKLINE_DAILY_PERIOD;
  // Additive: no owner, no read — every other period makes none; a failed read leaves the months.
  const daily = useDeferredDailySnapshots(isDailyPeriod ? ownerId : undefined, SPARKLINE_DAILY_DAYS);
  const days = isDailyPeriod && daily.result.data ? dailySparkline(daily.result.data) : null;
  return { points: days ?? monthlySparkline(filterSparklineByPeriod(monthly ?? [], period)), reader: daily.reader };
}
