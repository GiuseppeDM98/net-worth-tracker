import { MONTH_NAMES } from '@/lib/constants/months';
import { getItalyDate } from '@/lib/utils/dateHelpers';
import { monthWithPrepositionA } from '@/lib/utils/patrimonioNarrative';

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

export interface OverviewMonthWords {
  isThisMonth: boolean;
  /** «questo mese», or «a dicembre». */
  inMonth: string;
  /** «questo mese», or «dicembre», after a preposition. */
  ofMonth: string;
  /** «da inizio anno», or «nel 2026» on a payload of another year. */
  inYear: string;
}

/** How a surface names the month and the year of the overview's figures: «questo mese» only while it is the clock's. */
export function overviewMonthWords(updatedAt: string | undefined, now: Date): OverviewMonthWords {
  const day = overviewDay(updatedAt, now);
  const today = overviewDay(undefined, now);
  const inYear = day.year === today.year ? 'da inizio anno' : `nel ${day.year}`;
  if (day.month === today.month && day.year === today.year) return { isThisMonth: true, inMonth: 'questo mese', ofMonth: 'questo mese', inYear };
  const name = MONTH_NAMES[day.month - 1].toLowerCase();
  return { isThisMonth: false, inMonth: monthWithPrepositionA(day.month), ofMonth: name, inYear };
}
