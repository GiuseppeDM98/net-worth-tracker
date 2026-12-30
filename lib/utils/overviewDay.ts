import { getItalyDate } from '@/lib/utils/dateHelpers';

export interface CalendarDay {
  /** 1-12. */
  month: number;
  year: number;
  dayOfMonth: number;
  daysInMonth: number;
}

/**
 * The Italian day the overview's figures are OF: the day its payload dates, the clock's while there is none.
 *
 * The payload says «this month» without naming it. One restored from a visit of last month (the persisted cache lives
 * seven days) and read with today's date made «Gennaio sta andando bene.» out of December's figures, and projected a
 * whole December over the three days of January, until the reread landed.
 *
 * @param updatedAt - `freshness.updatedAt` of the payload on screen
 */
export function overviewDay(updatedAt: string | undefined, now: Date): CalendarDay {
  const read = updatedAt ? new Date(updatedAt) : now;
  const day = getItalyDate(Number.isNaN(read.getTime()) ? now : read);
  const month = day.getMonth() + 1;
  const year = day.getFullYear();
  return { month, year, dayOfMonth: day.getDate(), daysInMonth: new Date(year, month, 0).getDate() };
}
