import { EMAIL_CATCH_UP_DAYS, lastClosedMonth, monthPeriodKey } from '@/lib/utils/emailSchedule';

/** The ledger's kind for the month note (`emailDeliveries`, beside the emails' kinds). */
export const MONTH_NOTE_KIND = 'month-note';

export interface DueMonthNote {
  year: number;
  month: number;
  periodKey: string;
  /** The third day: a failed attempt writes the code-only note instead of waiting for tomorrow. */
  isLastAttempt: boolean;
}

/** The month just closed, on the first three Italian days of the next; null afterwards. */
export function monthNoteDueOn(todayIso: string): DueMonthNote | null {
  const day = Number(todayIso.slice(8, 10));
  if (day > EMAIL_CATCH_UP_DAYS) return null;
  const closed = lastClosedMonth(todayIso);
  return { ...closed, periodKey: monthPeriodKey(closed.year, closed.month), isLastAttempt: day === EMAIL_CATCH_UP_DAYS };
}

/** True when `period` («2026-11») is a month that ended before the Italian day `todayIso`. */
export function isClosedMonth(period: string, todayIso: string): boolean {
  return /^\d{4}-(0[1-9]|1[0-2])$/.test(period) && period < todayIso.slice(0, 7);
}
