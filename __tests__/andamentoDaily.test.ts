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
  describePeriodCaption,
  instrumentDailyLine,
  mixedLine,
  monthlyLine,
  monthToDate,
  placeDayTrades,
  type SeriesPoint,
} from '@/lib/utils/andamentoDaily';
import { MIN_DAILY_POINTS, type DailyPoint } from '@/lib/utils/dailySnapshot';

function day(iso: string, assets: DailyPoint['assets'], byClass: DailyPoint['byClass'] = {}): DailyPoint {
  return { iso, netWorth: 0, liquid: 0, byClass, assets, at: `${iso}T20:00:00Z` };
}

const series = (values: Array<[string, number | null]>): SeriesPoint[] => values.map(([iso, value]) => ({ iso, value }));

describe('instrumentDailyLine / classDailyLine', () => {
  // Seen red with the value read for the price.
  it('skips the days the instrument was not held; price is v/q, value is v', () => {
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

  it('a class weight divides by the day\'s total; a class absent that day weighs 0', () => {
    const points = [day('2026-03-02', {}, { equity: 60, bonds: 40 }), day('2026-03-03', {}, { bonds: 40 })];
    expect(classDailyLine(points, 'equity', 'weight').map((p) => p.value)).toEqual([60, 0]);
    expect(classDailyLine(points, 'equity', 'value').map((p) => p.value)).toEqual([60, 0]);
  });

  it('dayOfYear counts from 1 on the first of January', () => {
    expect(dayOfYear('2026-01-01')).toBe(1);
    expect(dayOfYear('2026-12-31')).toBe(365);
    expect(dayOfYear('2028-12-31')).toBe(366);
  });
});

describe('chooseLine / monthlyLine', () => {
  const days = (count: number): SeriesPoint[] => Array.from({ length: count }, (_, i) => ({ iso: `2026-03-${String(i + 1).padStart(2, '0')}`, value: 100 + i }));
  const months = series([['2026-01-31', 1]]);

  // Seen red with the threshold moved by one.
  it('19 points stay monthly, 20 go daily; the threshold is the shared constant', () => {
    expect(MIN_DAILY_POINTS).toBe(20);
    expect(chooseLine(days(19), months).grain).toBe('monthly');
    expect(chooseLine(days(20), months).grain).toBe('daily');
  });

  // Seen red with the null point dropped.
  it('February ends on the 28th (29th in a leap year); a month without a value between two is ONE null point; the months before the first value are not emitted', () => {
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

/** Months and then days in one line (owner, 2027-01-01): a past year and «Storico». */
describe('mixedLine', () => {
  const months = series([['2026-09-30', 100], ['2026-10-31', 102], ['2026-11-30', 110], ['2026-12-31', 120], ['2027-01-31', 130]]);
  const archive = ['2026-11-12', '2026-11-13', '2026-12-31', '2027-01-01', '2027-01-02'];
  const all = series(archive.map((iso, index) => [iso, 104 + index]));
  const dated = (line: ReturnType<typeof mixedLine>) => line.points.map((point) => `${point.iso} ${point.value}`);

  // Seen red with the month the days begin in kept among the months.
  it('an archive that starts mid-month: the months before it, then the days; no month twice, across the year', () => {
    const line = mixedLine(months, all, archive);
    expect(dated(line)).toEqual(['2026-09-30 100', '2026-10-31 102', '2026-11-12 104', '2026-11-13 105', '2026-12-31 106', '2027-01-01 107', '2027-01-02 108']);
    expect(line).toMatchObject({ shape: 'mixed', firstDay: '2026-11-12' });
  });

  it('the days follow the ROW: an instrument bought in January keeps no month of its own, and five days are enough', () => {
    const line = mixedLine([], all.slice(3), archive);
    expect(dated(line)).toEqual(['2027-01-01 107', '2027-01-02 108']);
    expect(line.shape).toBe('daily');
  });

  it('a row with no day stays the months, whole', () => {
    expect(mixedLine(months, [], archive)).toEqual({ points: months, shape: 'monthly', firstDay: null });
  });

  // Seen red with the null points left out.
  it('breaks where the row was not held, where a month is missing before the days, and across a month the archive lacks', () => {
    const sold = mixedLine([], series([['2026-11-12', 1], ['2027-01-02', 5]]), archive);
    expect(dated(sold)).toEqual(['2026-11-12 1', '2026-11-13 null', '2027-01-02 5']);
    const noOctober = mixedLine(months.slice(0, 1), all.slice(0, 1), archive);
    expect(dated(noOctober)).toEqual(['2026-09-30 100', '2026-10-31 null', '2026-11-12 104']);
    const noDecember = mixedLine([], series([['2026-11-13', 1], ['2027-01-01', 2]]), ['2026-11-13', '2027-01-01']);
    expect(dated(noDecember)).toEqual(['2026-11-13 1', '2026-12-31 null', '2027-01-01 2']);
  });

  it('from the first day on a month is the days\' alone: one the archive lacks is a gap, its snapshot not drawn', () => {
    const line = mixedLine(months, series([['2026-11-13', 1], ['2027-01-01', 2]]), ['2026-11-13', '2027-01-01']);
    expect(dated(line)).toEqual(['2026-09-30 100', '2026-10-31 102', '2026-11-13 1', '2026-12-31 null', '2027-01-01 2']);
  });

  it('spans a single skipped day, and ends with the row: the days after a sale are not a tail', () => {
    expect(dated(mixedLine([], series([['2026-11-12', 1], ['2026-11-14', 2]]), ['2026-11-12', '2026-11-14', '2026-11-15']))).toEqual(['2026-11-12 1', '2026-11-14 2']);
  });

  it('«Storico» has no column for a month without a snapshot: the monthly line breaks there too', () => {
    const line = monthlyLine(0, [{ year: 2025, month: 11, value: 1 }, { year: 2026, month: 1, value: 2 }]);
    expect(line).toEqual(series([['2025-11-30', 1], ['2025-12-31', null], ['2026-01-31', 2]]));
  });

  it('a break is not a day\'s move: the swing does not measure across it', () => {
    expect(dailySwing(series([['2026-11-12', 100], ['2026-11-13', 101], ['2026-11-14', null], ['2027-01-02', 200]]))!.best.iso).toBe('2026-11-13');
  });
});

describe('placeDayTrades', () => {
  const line = series([['2026-10-31', 1], ['2026-11-12', 1], ['2026-12-04', 1], ['2026-12-05', null], ['2027-01-10', 1]]);
  const trade = (iso: string, boughtEur: number, soldEur: number) => [iso, { boughtEur, soldEur }] as const;
  const where = (...trades: ReturnType<typeof trade>[]) => [...placeDayTrades(line, '2026-11-12', new Map(trades), '2027-01-31', '2027-01-10')].map(([iso, days]) => `${iso}: ${days.map((day) => day.iso).join(' ')}`);

  // Seen red with a sale placed on the first point after it.
  it('on its own day; a whole sale on the last day held, a purchase on the first', () => {
    expect(where(trade('2026-12-04', 10, 0))).toEqual(['2026-12-04: 2026-12-04']);
    expect(where(trade('2026-12-05', 0, 10))).toEqual(['2026-12-04: 2026-12-05']);
    expect(where(trade('2027-01-09', 10, 0))).toEqual(['2027-01-10: 2027-01-09']);
  });

  // Seen red with the purchase falling back on any day before it: the sale's ▼ turned into a ▲.
  it('a purchase with no day after it waits for the evening\'s row, unless the last day held is the archive\'s last', () => {
    expect(where(trade('2027-01-11', 10, 0))).toEqual(['2027-01-10: 2027-01-11']);
    const sold = line.slice(0, 4);
    const placed = placeDayTrades(sold, '2026-11-12', new Map([trade('2026-12-05', 0, 10), trade('2027-01-11', 15, 0)]), '2027-01-31', '2027-01-10');
    expect([...placed].map(([iso, days]) => [iso, days.map((day) => day.iso)])).toEqual([['2026-12-04', ['2026-12-05']]]);
  });

  // Seen red with the lower bound dropped.
  it('a trade of a month drawn as a month is not marked again, one before the first day of its own month is; nothing past the period', () => {
    expect(where(trade('2026-10-20', 10, 0))).toEqual([]);
    expect(where(trade('2026-11-05', 10, 0))).toEqual(['2026-11-12: 2026-11-05']);
    expect(where(trade('2027-02-01', 10, 0))).toEqual([]);
  });
});

describe('describePeriodCaption', () => {
  const months = series([['2026-09-30', 100], ['2026-10-31', 102]]);
  const days = series([['2026-11-12', 104], ['2026-11-13', 103], ['2027-01-02', 106]]);
  const archive = { isError: false, firstMonth: '2026-11', days: 3 };
  const caption = (line: ReturnType<typeof mixedLine>, over: Partial<typeof archive> | { firstMonth: null; days: 0 } = {}, unit: 'price' | 'value' = 'price') =>
    describePeriodCaption({ line, unit, todayIso: '2027-01-02', archive: { ...archive, ...over } });
  const line = { points: [...months, ...days], shape: 'mixed' as const, firstDay: '2026-11-12' };

  it('says since when it is daily, with the years, and what the days say', () => {
    expect(caption(line)).toBe('Mensile fino a ott 2026, giornaliero dal 12 nov 2026 · Da inizio mese: +2,9% · Escursione dei giorni 2,9% · peggior giorno −1,0% il 13 nov 2026 · migliore +2,9% il 2 gen 2027');
    expect(caption(line, {}, 'value')).toMatch(/operazioni comprese$/);
    expect(caption({ points: days, shape: 'daily', firstDay: '2026-11-12' })).toMatch(/^Giornaliero dal 12 nov 2026 · /);
  });

  // Seen red with the failed read after the empty archive.
  it('without a day names which absence it is: not read, empty, before it began, not this row', () => {
    const none = { points: months, shape: 'monthly' as const, firstDay: null };
    expect(caption(none, { isError: true, firstMonth: null, days: 0 } as never)).toBe('Mensile · archivio giornaliero non letto');
    expect(caption(none, { firstMonth: null, days: 0 })).toBe("Mensile · l'archivio giornaliero non ha ancora giorni");
    expect(caption(none, { days: 0 })).toBe("Mensile · l'archivio giornaliero comincia a novembre 2026");
    expect(caption(none)).toBe("Mensile · nessun giorno nell'archivio per questa riga");
    expect(caption({ ...none, points: series([['2028-03-31', 100]]) }, { days: 0 })).toBe("Mensile · nessun giorno nell'archivio per questo periodo");
  });
});

describe('monthToDate', () => {
  const line = series([
    ['2026-02-20', 900],
    ['2026-02-27', 1000],
    ['2026-03-02', 1200],
    ['2026-03-10', 1500],
  ]);

  // Seen red with the base taken as the line's first point.
  it('the base is the last point before the month; with none, the month\'s first', () => {
    expect(monthToDate(line, '2026-03-10', 'difference')).toBe(500);
    expect(monthToDate(line.slice(2), '2026-03-10', 'difference')).toBe(300);
  });

  it('one point is no change; a ratio on a base at or below zero is null; a ratio is a percent', () => {
    expect(monthToDate(line.slice(3), '2026-03-10', 'difference')).toBeNull();
    expect(monthToDate(series([['2026-02-27', 0], ['2026-03-10', 5]]), '2026-03-10', 'ratio')).toBeNull();
    expect(monthToDate(line, '2026-03-10', 'ratio')).toBeCloseTo(50, 5);
  });
});

// Seen red with the null points filtered out.
it('monthToDate does not reach across a break for its base: bought again in the month, after a month without, it starts from there', () => {
  const again = series([['2026-11-09', 100], ['2026-11-10', null], ['2027-01-04', 130], ['2027-01-15', 143]]);
  expect(monthToDate(again, '2027-01-15', 'ratio')).toBeCloseTo(10, 5);
});

describe('dailySwing', () => {
  // Seen red with each day measured against the first point.
  it('100 → 104 → 98 → 101: range 6,1%, worst −5,8% on the third day, best +4,0% on the second', () => {
    const swing = dailySwing(series([['2026-03-02', 100], ['2026-03-03', 104], ['2026-03-04', 98], ['2026-03-05', 101]]))!;
    expect(swing.rangePct).toBeCloseTo(6.12, 2);
    expect(swing.worst.iso).toBe('2026-03-04');
    expect(swing.worst.pct).toBeCloseTo(-5.77, 2);
    expect(swing.best.iso).toBe('2026-03-03');
    expect(swing.best.pct).toBeCloseTo(4, 5);
  });

  it('a skipped day measures against the point before it; one point is null; a lowest at or below zero has no range', () => {
    const skipped = dailySwing(series([['2026-03-02', 100], ['2026-03-06', 90]]))!;
    expect(skipped.worst.iso).toBe('2026-03-06');
    expect(skipped.worst.pct).toBeCloseTo(-10, 5);
    expect(dailySwing(series([['2026-03-02', 100]]))).toBeNull();
    expect(dailySwing(series([['2026-03-02', 0], ['2026-03-03', 5], ['2026-03-04', 10]]))!.rangePct).toBeNull();
  });

  it('on a tie the earlier day', () => {
    const swing = dailySwing(series([['2026-03-02', 100], ['2026-03-03', 110], ['2026-03-04', 121]]))!;
    expect(swing.best.iso).toBe('2026-03-03');
  });
});

describe('describeLineCaption', () => {
  const daily = series([['2026-02-27', 100], ['2026-03-02', 104], ['2026-03-03', 98]]);
  const base = { points: daily, todayIso: '2026-03-03', archiveRead: true, archive: { isError: false, days: 3, rowPoints: 3 } };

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

  it('a monthly line names why: an archive not asked, a failed read, an empty archive, too few days', () => {
    const monthly = { ...base, grain: 'monthly' as const, unit: 'price' as const };
    expect(describeLineCaption({ ...monthly, archiveRead: false })).toBe('Mensile');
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

  // Seen red with the base kept across the null, and with every missing change told as the archive's first day.
  it('a break gives the day after it no base, and only the first point of all is the archive\'s first day', () => {
    const steps = dayChanges(series([['2026-11-09', 100], ['2026-11-10', null], ['2027-01-04', 130]]), 'price').get('2027-01')!;
    expect(steps[0]).toMatchObject({ change: null, first: false, direction: 'flat' });
    expect(describeDayStep(steps[0], 'price')).toBe('4 gen · variazione non misurabile');
    const zero = dayChanges(series([['2026-11-12', 0], ['2026-11-13', 0]]), 'value').get('2026-11')!;
    expect(zero.map((step) => describeDayStep(step, 'value'))).toEqual(['12 nov · primo giorno in archivio', '13 nov · variazione non misurabile']);
  });

  it('says the day and its change on hover', () => {
    const [first, second] = dayChanges(series([['2026-03-02', 100], ['2026-03-03', 104]]), 'price').get('2026-03')!;
    expect(describeDayStep(first, 'price')).toBe('2 mar · primo giorno in archivio');
    expect(describeDayStep(second, 'price')).toBe('3 mar · +4,0%');
  });
});
