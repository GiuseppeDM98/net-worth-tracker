'use client';

/**
 * What Andamento reads of the daily archive, by the tab's period (owner, 2027-01-01).
 *
 * The CURRENT year keeps its window: the last 90 days below `desktop:`, the year so far and never less than 90
 * days at it (owner, 2026-11-23: January never falls back to months). «Storico» and a PAST year read the archive's
 * months of the period from the first one that exists — asked to the archive itself (`useFirstDailyMonth`), never a
 * date written here: the months before it are not read, and an archive with no month reads nothing more. A past
 * year also reads the December before it, the base of its first day's square; the line leaves it out.
 */

import { useDailySnapshots, useFirstDailyMonth } from '@/lib/hooks/useDailySnapshots';
import { dayOfYear } from '@/lib/utils/andamentoDaily';
import type { AndamentoPeriod } from '@/lib/utils/andamentoMatrix';
import type { DailyPoint } from '@/lib/utils/dailySnapshot';

const COMPACT_DAILY_DAYS = 90;
const NO_POINTS: never[] = [];

export interface DailyArchive {
  /** False without an account or while the page's own reads are awaited: nothing was asked. */
  enabled: boolean;
  /** `window`: the last days of the current year, a line of its own. `period`: a past year or «Storico», where the days follow the months. */
  reach: 'window' | 'period';
  /** The days of the period, ascending: what a line draws. */
  days: readonly DailyPoint[];
  /** Those days and, on a past year, the December before: what the squares are measured on. */
  points: readonly DailyPoint[];
  /** The archive's first month, `YYYY-MM`; null when it holds none. Asked only on a `period`. */
  firstMonth: string | null;
  isPending: boolean;
  isError: boolean;
}

export function useAndamentoArchive({
  ownerId,
  enabled,
  period,
  isCurrentYear,
  todayIso,
  compact,
}: {
  ownerId: string | undefined;
  enabled: boolean;
  period: AndamentoPeriod;
  isCurrentYear: boolean;
  todayIso: string;
  compact: boolean;
}): DailyArchive {
  const isOn = enabled && Boolean(ownerId);
  const reach = isCurrentYear ? 'window' : 'period';
  const first = useFirstDailyMonth(isOn && reach === 'period' ? ownerId : undefined);
  const firstMonth = first.data ?? null;

  const windowDays = compact ? COMPACT_DAILY_DAYS : Math.max(dayOfYear(todayIso), COMPACT_DAILY_DAYS);
  const periodStart = period === 'all' ? '' : `${period}-01-01`;
  const periodEnd = period === 'all' || `${period}-12-31` > todayIso ? todayIso : `${period}-12-31`;
  const archiveStart = `${firstMonth}-01`;
  const withBase = period === 'all' ? '' : `${period - 1}-12-01`;
  const range = { fromIso: archiveStart > withBase ? archiveStart : withBase, toIso: periodEnd };
  // A year gone before the archive began, or an archive without a month: there is nothing to ask.
  const hasRange = firstMonth !== null && archiveStart <= periodEnd;

  const daily = useDailySnapshots(isOn && (reach === 'window' || hasRange) ? ownerId : undefined, reach === 'window' ? windowDays : hasRange ? range : 1);

  if (reach === 'window') {
    const points = daily.data ?? NO_POINTS;
    return { enabled: isOn, reach, days: points, points, firstMonth: null, isPending: isOn && daily.isPending, isError: isOn && daily.isError };
  }
  const points = (hasRange ? daily.data : undefined) ?? NO_POINTS;
  return {
    enabled: isOn,
    reach,
    days: points.filter((point) => point.iso >= periodStart),
    points,
    firstMonth,
    isPending: isOn && (first.isPending || (hasRange && daily.isPending)),
    isError: isOn && ((first.isError && first.data === undefined) || (hasRange && daily.isError)),
  };
}
