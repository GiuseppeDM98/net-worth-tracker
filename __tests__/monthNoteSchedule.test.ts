/**
 * When the month note is due (lib/utils/monthNoteSchedule.ts). Pure: Italian days as text, no clock.
 * Seen red (2026-12-20) with the last attempt on the second day.
 */
import { describe, expect, it } from 'vitest';
import { isClosedMonth, monthNoteDueOn } from '@/lib/utils/monthNoteSchedule';

describe('the days the job reads', () => {
  it('are the first three, about the month just closed, the third its last attempt', () => {
    expect(monthNoteDueOn('2026-12-01')).toEqual({ year: 2026, month: 11, periodKey: '2026-11', isLastAttempt: false });
    expect(monthNoteDueOn('2026-12-02')?.isLastAttempt).toBe(false);
    expect(monthNoteDueOn('2026-12-03')).toEqual({ year: 2026, month: 11, periodKey: '2026-11', isLastAttempt: true });
    expect(monthNoteDueOn('2026-12-04')).toBeNull();
    expect(monthNoteDueOn('2026-12-31')).toBeNull();
  });

  it('cross the year', () => {
    expect(monthNoteDueOn('2027-01-02')).toMatchObject({ year: 2026, month: 12, periodKey: '2026-12' });
  });
});

describe('a closed month', () => {
  it('ended before today; the running one, a later one and a month that does not exist are none', () => {
    expect(isClosedMonth('2026-11', '2026-12-01')).toBe(true);
    expect(isClosedMonth('2025-12', '2026-01-01')).toBe(true);
    expect(isClosedMonth('2026-12', '2026-12-31')).toBe(false);
    expect(isClosedMonth('2027-01', '2026-12-31')).toBe(false);
    expect(isClosedMonth('2025-13', '2026-12-31')).toBe(false);
    expect(isClosedMonth('2026-1', '2026-12-31')).toBe(false);
  });
});
