/**
 * Tests for lib/utils/andamentoDaily.ts — the daily line of Patrimonio › Andamento: what an instrument's
 * and a class's days are, when a line is daily or monthly, the change since the month began, and the
 * swing with its two extreme days. Fixtures are invented and round.
 */

import { describe, expect, it } from 'vitest';
import {
  chooseLine,
  classDailyLine,
  dailySwing,
  dayChanges,
  dayOfYear,
  describeDayStep,
  describeLineCaption,
  instrumentDailyLine,
  monthlyLine,
  monthToDate,
  type SeriesPoint,
} from '@/lib/utils/andamentoDaily';
import { MIN_DAILY_POINTS, type DailyPoint } from '@/lib/utils/dailySnapshot';

function day(iso: string, assets: DailyPoint['assets'], byClass: DailyPoint['byClass'] = {}): DailyPoint {
  return { iso, netWorth: 0, liquid: 0, byClass, assets, at: `${iso}T20:00:00Z` };
}

const series = (values: Array<[string, number | null]>): SeriesPoint[] => values.map(([iso, value]) => ({ iso, value }));

describe('instrumentDailyLine / classDailyLine', () => {
  // U5 — seen red with the value read for the price.
  it('U5: skips the days the instrument was not held; price is v/q, value is v', () => {
    const points = [
      day('2026-03-02', { a: { q: 10, v: 1000 } }),
      day('2026-03-03', { a: { q: 0, v: 0 } }),
      day('2026-03-04', {}),
      day('2026-03-05', { a: { q: 10, v: 1200 } }),
    ];
    expect(instrumentDailyLine(points, 'a', 'price')).toEqual([
      { iso: '2026-03-02', value: 100 },
      { iso: '2026-03-05', value: 120 },
    ]);
    expect(instrumentDailyLine(points, 'a', 'value').map((p) => p.value)).toEqual([1000, 1200]);
  });

  it('U5: a class weight divides by the day\'s total; a class absent that day weighs 0', () => {
    const points = [day('2026-03-02', {}, { equity: 60, bonds: 40 }), day('2026-03-03', {}, { bonds: 40 })];
    expect(classDailyLine(points, 'equity', 'weight').map((p) => p.value)).toEqual([60, 0]);
    expect(classDailyLine(points, 'equity', 'value').map((p) => p.value)).toEqual([60, 0]);
  });

  it('U5: dayOfYear counts from 1 on the first of January', () => {
    expect(dayOfYear('2026-01-01')).toBe(1);
    expect(dayOfYear('2026-12-31')).toBe(365);
    expect(dayOfYear('2028-12-31')).toBe(366);
  });
});

describe('chooseLine / monthlyLine', () => {
  const days = (count: number): SeriesPoint[] => Array.from({ length: count }, (_, i) => ({ iso: `2026-03-${String(i + 1).padStart(2, '0')}`, value: 100 + i }));
  const months = series([['2026-01-31', 1]]);

  // U6 — seen red with the threshold moved by one.
  it('U6: 19 points stay monthly, 20 go daily; the threshold is the shared constant', () => {
    expect(MIN_DAILY_POINTS).toBe(20);
    expect(chooseLine(days(19), months).grain).toBe('monthly');
    expect(chooseLine(days(20), months).grain).toBe('daily');
  });

  it('U6: February ends on the 28th (29th in a leap year); a month without a value between two is ONE null point; the months before the first value are not emitted', () => {
    const line = monthlyLine(2025, [
      { month: 1, value: null },
      { month: 2, value: 10 },
      { month: 3, value: null },
      { month: 4, value: 12 },
      { month: 5, value: null },
    ]);
    expect(line).toEqual([
      { iso: '2025-02-28', value: 10 },
      { iso: '2025-03-31', value: null },
      { iso: '2025-04-30', value: 12 },
    ]);
    expect(monthlyLine(2028, [{ month: 2, value: 1 }])[0].iso).toBe('2028-02-29');
    expect(monthlyLine(2025, [{ month: 1, value: null }])).toEqual([]);
  });
});

describe('monthToDate', () => {
  const line = series([
    ['2026-02-20', 900],
    ['2026-02-27', 1000],
    ['2026-03-02', 1200],
    ['2026-03-10', 1500],
  ]);

  // U7 — seen red with the base taken as the line's first point.
  it('U7: the base is the last point before the month; with none, the month\'s first', () => {
    expect(monthToDate(line, '2026-03-10', 'difference')).toBe(500);
    expect(monthToDate(line.slice(2), '2026-03-10', 'difference')).toBe(300);
  });

  it('U7: one point is no change; a ratio on a base at or below zero is null; a ratio is a percent', () => {
    expect(monthToDate(line.slice(3), '2026-03-10', 'difference')).toBeNull();
    expect(monthToDate(series([['2026-02-27', 0], ['2026-03-10', 5]]), '2026-03-10', 'ratio')).toBeNull();
    expect(monthToDate(line, '2026-03-10', 'ratio')).toBeCloseTo(50, 5);
  });
});

describe('dailySwing', () => {
  // U9 — seen red with each day measured against the first point.
  it('U9: 100 → 104 → 98 → 101: range 6,1%, worst −5,8% on the third day, best +4,0% on the second', () => {
    const swing = dailySwing(series([['2026-03-02', 100], ['2026-03-03', 104], ['2026-03-04', 98], ['2026-03-05', 101]]))!;
    expect(swing.rangePct).toBeCloseTo(6.12, 2);
    expect(swing.worst.iso).toBe('2026-03-04');
    expect(swing.worst.pct).toBeCloseTo(-5.77, 2);
    expect(swing.best.iso).toBe('2026-03-03');
    expect(swing.best.pct).toBeCloseTo(4, 5);
  });

  it('U9: a skipped day measures against the point before it; one point is null; a lowest at or below zero has no range', () => {
    const skipped = dailySwing(series([['2026-03-02', 100], ['2026-03-06', 90]]))!;
    expect(skipped.worst.iso).toBe('2026-03-06');
    expect(skipped.worst.pct).toBeCloseTo(-10, 5);
    expect(dailySwing(series([['2026-03-02', 100]]))).toBeNull();
    expect(dailySwing(series([['2026-03-02', 0], ['2026-03-03', 5], ['2026-03-04', 10]]))!.rangePct).toBeNull();
  });

  it('U9: on a tie the earlier day', () => {
    const swing = dailySwing(series([['2026-03-02', 100], ['2026-03-03', 110], ['2026-03-04', 121]]))!;
    expect(swing.best.iso).toBe('2026-03-03');
  });
});

describe('describeLineCaption', () => {
  const daily = series([['2026-02-27', 100], ['2026-03-02', 104], ['2026-03-03', 98]]);
  const base = { points: daily, todayIso: '2026-03-03', currentYear: true, archive: { isError: false, days: 3, rowPoints: 3 } };

  it('a daily price says since when, the month so far and the swing; never a euro disclaimer', () => {
    const text = describeLineCaption({ ...base, grain: 'daily', unit: 'price' });
    expect(text).toMatch(/^Giornaliero dal 27 feb · Da inizio mese: −2,0% · Escursione 6,1% · peggior giorno −5,8% il 3 mar · migliore \+4,0% il 2 mar$/);
  });

  it('a value closes with «operazioni comprese» once; a weight has points and no swing', () => {
    const value = describeLineCaption({ ...base, grain: 'daily', unit: 'value' });
    expect(value.match(/operazioni comprese/g)).toHaveLength(1);
    expect(value.endsWith('operazioni comprese')).toBe(true);
    const weight = describeLineCaption({ ...base, grain: 'daily', unit: 'weight' });
    expect(weight).toContain('punti');
    expect(weight).not.toContain('Escursione');
  });

  it('a monthly line names why: a past year, a failed read, an empty archive, too few days', () => {
    const monthly = { ...base, grain: 'monthly' as const, unit: 'price' as const };
    expect(describeLineCaption({ ...monthly, currentYear: false })).toBe('Mensile');
    expect(describeLineCaption({ ...monthly, archive: { isError: true, days: 0, rowPoints: 0 } })).toBe('Mensile · archivio giornaliero non letto');
    expect(describeLineCaption({ ...monthly, archive: { isError: false, days: 0, rowPoints: 0 } })).toBe("Mensile · l'archivio giornaliero non ha ancora giorni");
    expect(describeLineCaption({ ...monthly, archive: { isError: false, days: 60, rowPoints: 5 } })).toBe("Mensile · 5 giorni nell'archivio per questa riga, ne servono 20");
  });
});

describe('dayChanges / describeDayStep (owner, 2026-11-30)', () => {
  const line = series([
    ['2026-02-27', 100],
    ['2026-03-02', 110],
    ['2026-03-03', 110],
    ['2026-03-04', 99],
  ]);

  it('cuts the line into its months, each day against the point before it, across the month\'s edge', () => {
    const march = dayChanges(line, 'price').get('2026-03')!;
    expect(march.map((s) => s.direction)).toEqual(['up', 'flat', 'down']);
    expect(march[0].change).toBeCloseTo(10, 5);
    expect(dayChanges(line, 'price').get('2026-02')![0]).toMatchObject({ change: null, direction: 'flat' });
  });

  it('a weight moves in points; a day with trades takes no colour on a value, and does on a price', () => {
    expect(dayChanges(series([['2026-03-02', 50], ['2026-03-03', 52.5]]), 'weight').get('2026-03')![1].change).toBeCloseTo(2.5, 5);
    const traded = new Set(['2026-03-02']);
    expect(dayChanges(line, 'value', traded).get('2026-03')![0]).toMatchObject({ direction: 'flat', traded: true });
    expect(dayChanges(line, 'price', traded).get('2026-03')![0].direction).toBe('up');
  });

  it('says the day and its change on hover', () => {
    const [first, second] = dayChanges(series([['2026-03-02', 100], ['2026-03-03', 104]]), 'price').get('2026-03')!;
    expect(describeDayStep(first, 'price')).toBe('2 mar · primo giorno in archivio');
    expect(describeDayStep(second, 'price')).toBe('3 mar · +4,0%');
  });
});
