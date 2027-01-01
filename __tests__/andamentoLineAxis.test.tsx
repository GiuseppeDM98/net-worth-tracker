/**
 * Tests for `lineAxis` (components/assets/AndamentoLine.tsx) — where the line's ticks sit (2026-12-07).
 *
 * A MONTHLY point is its month's last day. With the ticks on the FIRST day of each month, August's
 * point (31 August) stood on the tick «set» (1 September): the owner hovered «set» and read «Ago».
 * So a monthly line's ticks are the month ENDS, each named by its month — the tick under a point says
 * that point's month. A daily line keeps the month starts: the days after a tick are that month's.
 * Mutation that turns it red: build the monthly ticks on the first of the month again.
 */
import { describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/firebase/config', () => ({ db: {}, auth: { currentUser: null } }));

import { drawPeriodSeries, lineAxis } from '@/components/assets/AndamentoLine';
import type { AndamentoCell } from '@/lib/utils/andamentoMatrix';

const noon = (iso: string) => Date.parse(`${iso}T12:00:00Z`);
const point = (iso: string) => ({ month: '', point: 100, trades: null, mark: null, iso, time: noon(iso) });

describe('lineAxis — a monthly line', () => {
  const data = ['2026-07-31', '2026-08-31', '2026-09-30', '2026-10-31', '2026-11-30', '2026-12-31'].map(point);
  const axis = lineAxis(data, 'monthly');

  it('puts its ticks on the month ends, where the points are', () => {
    for (const tick of axis.ticks) {
      const date = new Date(tick);
      const next = new Date(tick + 86_400_000);
      expect(next.getUTCDate(), `${date.toISOString()} is a month end`).toBe(1);
    }
    expect(axis.ticks).toContain(noon('2026-09-30'));
    expect(axis.ticks).not.toContain(noon('2026-09-01'));
  });

  it('names each tick by its own month: the tick under September’s point reads «set», never under August’s', () => {
    expect(axis.format(noon('2026-09-30'))).toBe('set');
    expect(axis.format(noon('2026-08-31'))).toBe('ago');
    for (const entry of data) {
      if (!axis.ticks.includes(entry.time)) continue;
      expect(new Date(entry.time).getUTCMonth()).toBe(['gen', 'feb', 'mar', 'apr', 'mag', 'giu', 'lug', 'ago', 'set', 'ott', 'nov', 'dic'].indexOf(axis.format(entry.time)));
    }
  });

  it('spans the whole year when the points sit in one', () => {
    expect(axis.domain).toEqual([Date.UTC(2026, 0, 1, 12), Date.UTC(2026, 11, 31, 12)]);
    expect(axis.format(axis.ticks[0])).toBe('gen');
  });

  it('adds the year over a history of more than one', () => {
    const history = lineAxis(['2025-11-30', '2025-12-31', '2026-01-31', '2026-02-28'].map(point), 'monthly');
    expect(history.ticks).toEqual(['2025-11-30', '2025-12-31', '2026-01-31', '2026-02-28'].map(noon));
    expect(history.ticks.map(history.format)).toEqual(['nov 25', 'dic 25', 'gen 26', 'feb 26']);
  });

  it('names a lone month by its month, not by its day', () => {
    const lone = lineAxis([point('2026-08-31')], 'monthly');
    expect(lone.format(noon('2026-08-31'))).toBe('ago');
    // The year's ticks are thinned to every other month: August's point sits between «lug» and «set».
    expect(lone.ticks.map(lone.format)).toEqual(['gen', 'mar', 'mag', 'lug', 'set', 'nov']);
    expect(noon('2026-08-31')).toBeGreaterThan(lone.ticks[3]);
    expect(noon('2026-08-31')).toBeLessThan(lone.ticks[4]);
  });
});

describe('lineAxis — a daily line', () => {
  it('keeps its ticks on the month starts: the days after a tick are that month’s', () => {
    const days = ['2026-08-20', '2026-09-10', '2026-10-05', '2026-11-12'].map(point);
    const axis = lineAxis(days, 'daily');
    expect(axis.ticks).toEqual([noon('2026-09-01'), noon('2026-10-01'), noon('2026-11-01')]);
    expect(axis.ticks.map(axis.format)).toEqual(['set', 'ott', 'nov']);
  });

  // Seen red with the two ends standing in for one: two labels on each other, and two equal keys.
  it('a line of one day has one tick', () => {
    const axis = lineAxis([point('2026-12-31')], 'daily');
    expect(axis.ticks.map(axis.format)).toEqual(['31 dic']);
  });
});

describe('a line of months and then days', () => {
  // Seen red with the mixed line's ticks on the month starts.
  it('keeps its ticks on the month ends, the days included', () => {
    const axis = lineAxis(['2026-10-31', '2026-11-30', '2026-12-04', '2027-01-10'].map(point), 'mixed');
    expect(axis.ticks).toEqual(['2026-10-31', '2026-11-30', '2026-12-31'].map(noon));
    expect(axis.ticks.map(axis.format)).toEqual(['ott 26', 'nov 26', 'dic 26']);
  });

  const at = (iso: string, value: number | null = 100) => ({ iso, value });

  // Seen red with `alone` always false: a day between two breaks has no segment, and would draw nothing.
  it('a day between two breaks is alone, a day beside another is not', () => {
    const drawn = drawPeriodSeries([at('2026-10-31'), at('2026-11-30', null), at('2026-12-04'), at('2026-12-05', null), at('2026-12-08'), at('2026-12-09')], '2026-12-04', { history: true });
    expect(drawn.filter((entry) => entry.daily && entry.point !== null).map((entry) => entry.alone)).toEqual([true, false, false]);
  });

  // Seen red with the cells not handed to the months.
  it('the months keep their own mark, the days the trades placed on them', () => {
    const cell = (month: number, boughtEur: number, soldEur: number) => ({ year: 2026, month, traded: true, boughtEur, soldEur, grossValueDelta: 0 }) as unknown as AndamentoCell;
    const placed = new Map([['2026-12-04', [{ iso: '2026-12-04', boughtEur: 1000, soldEur: 0 }]]]);
    const drawn = drawPeriodSeries([at('2026-10-31'), at('2026-11-30'), at('2026-12-04'), at('2026-12-05')], '2026-12-04', { history: true, cells: [cell(10, 0, 2000), cell(12, 1000, 0)], placed });
    expect(drawn.map((entry) => entry.mark)).toEqual(['sell', null, 'buy', null]);
  });
});
