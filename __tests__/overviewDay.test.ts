/**
 * The day the overview's figures are of (lib/utils/overviewDay.ts). SEEN RED (2026-12-30) with the clock always taken.
 */
import { describe, expect, it } from 'vitest';
import { overviewDay, overviewMonthWords } from '@/lib/utils/overviewDay';

describe('overviewDay', () => {
  const now = new Date('2027-01-03T12:00:00.000Z');

  it('should be the day of the payload, not the day it is opened again', () => {
    expect(overviewDay('2026-12-30T12:00:00.000Z', now)).toEqual({ month: 12, year: 2026, dayOfMonth: 30, daysInMonth: 31 });
  });

  it('should read the payload on the Italian calendar', () => {
    // 23:30 UTC on 31 December is already 00:30 of the new year in Rome.
    expect(overviewDay('2026-12-31T23:30:00.000Z', now)).toEqual({ month: 1, year: 2027, dayOfMonth: 1, daysInMonth: 31 });
  });

  it('should be today while there is no payload, or one with no readable date', () => {
    const today = { month: 1, year: 2027, dayOfMonth: 3, daysInMonth: 31 };
    expect(overviewDay(undefined, now)).toEqual(today);
    expect(overviewDay('not a date', now)).toEqual(today);
  });
});

describe('overviewMonthWords', () => {
  const words = (updatedAt: string | undefined, now: string) => overviewMonthWords(updatedAt, new Date(now));

  it('should say «questo mese» only of the month of the clock', () => {
    const thisMonth = { isThisMonth: true, inMonth: 'questo mese', ofMonth: 'questo mese', inYear: 'da inizio anno' };
    expect(words('2027-01-01T12:00:00.000Z', '2027-01-03T12:00:00.000Z')).toEqual(thisMonth);
    expect(words(undefined, '2027-01-03T12:00:00.000Z')).toEqual(thisMonth);
    expect(words('2026-12-30T12:00:00.000Z', '2027-01-03T12:00:00.000Z')).toEqual({ isThisMonth: false, inMonth: 'a dicembre', ofMonth: 'dicembre', inYear: 'nel 2026' });
  });

  it('should tell the same month of another year apart, and say «ad» before a vowel', () => {
    expect(words('2026-01-30T12:00:00.000Z', '2027-01-03T12:00:00.000Z').inMonth).toBe('a gennaio');
    expect(words('2026-08-30T12:00:00.000Z', '2026-09-02T12:00:00.000Z').inMonth).toBe('ad agosto');
    expect(words('2026-10-30T12:00:00.000Z', '2026-11-02T12:00:00.000Z').inMonth).toBe('ad ottobre');
    // The year is still the clock's: only the month is named.
    expect(words('2026-10-30T12:00:00.000Z', '2026-11-02T12:00:00.000Z').inYear).toBe('da inizio anno');
  });
});
