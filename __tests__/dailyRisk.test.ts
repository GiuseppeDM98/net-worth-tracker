/**
 * Tests for lib/utils/dailyRisk.ts — the risk «Sui giorni» of Rendimenti: the holdings-based daily
 * return, its window, the weekend and gap rules, the minimum of returns, √252 and the drawdown.
 *
 * Every day is an Italian ISO day; the weekday is read at noon UTC, so the file holds under
 * TZ=UTC and Europe/Rome alike. Figures are invented and round.
 *
 * The value guard is `!(before.v > 0)`: a row negative yesterday and positive today (a sign the
 * archive flipped) is the case that tells it from `before.v === 0` — a loan, negative on both days,
 * is already left out by the guard on today's value.
 */

/*
 * Seen red, one mutation at a time (2026-11-30): the net worth's move in place of the holdings'
 * prices, and the base's exclusions ignored (yesterday's weights); an instrument kept with a zero or
 * negative value, and `before.v === 0` in place of `!(before.v > 0)` (what stays out of the day);
 * the weekends kept, and the window dropped (the trading days); √12 in place of √252 (the
 * annualisation); the fall measured from the first level instead of the running peak (the drawdown).
 */

import { describe, expect, it } from 'vitest';
import {
  computeDailyRisk,
  dailyReturns,
  dailyRiskDays,
  DAILY_RISK_MIN_RETURNS,
  type DailyRiskWindow,
} from '@/lib/utils/dailyRisk';
import type { DailyAssetRow, DailyPoint } from '@/lib/utils/dailySnapshot';

function point(iso: string, assets: Record<string, DailyAssetRow>): DailyPoint {
  const netWorth = Object.values(assets).reduce((sum, row) => sum + row.v, 0);
  return { iso, netWorth, liquid: 0, byClass: {}, assets, at: `${iso}T20:00:00.000Z` };
}

const WIDE: DailyRiskWindow = { excludedAssetIds: [], fromIso: '2000-01-01', toIso: '2099-12-31' };

/** `count` weekdays from `startIso` (a weekday), ascending. */
function weekdays(startIso: string, count: number): string[] {
  const out: string[] = [];
  let time = Date.parse(`${startIso}T12:00:00Z`);
  while (out.length < count) {
    const day = new Date(time).getUTCDay();
    if (day !== 0 && day !== 6) out.push(new Date(time).toISOString().slice(0, 10));
    time += 86_400_000;
  }
  return out;
}

/** One instrument, one unit, priced at each value in turn on consecutive weekdays. */
function priceSeries(prices: number[]): DailyPoint[] {
  return weekdays('2026-01-05', prices.length).map((iso, index) => point(iso, { alfa: { q: 1, v: prices[index] } }));
}

// 2026-06-01 is a Monday.
const MON = '2026-06-01';
const TUE = '2026-06-02';

describe('dailyReturns — prices on yesterday\'s holdings', () => {
  it('weights by yesterday\'s values; a purchase at the same price is no return; the base\'s exclusions are skipped', () => {
    const before = point(MON, { alfa: { q: 6, v: 600 }, beta: { q: 4, v: 400 } });
    const up = point(TUE, { alfa: { q: 6, v: 606 }, beta: { q: 4, v: 400 } });
    expect(dailyReturns([before, up], WIDE)[0].pct).toBeCloseTo(0.6, 10);

    // The quantity of alfa doubles at the same unit price: the net worth moves by 600, the return does not.
    const bought = point(TUE, { alfa: { q: 12, v: 1200 }, beta: { q: 4, v: 400 } });
    expect(dailyReturns([before, bought], WIDE)[0].pct).toBeCloseTo(0, 10);

    expect(dailyReturns([before, up], { ...WIDE, excludedAssetIds: ['beta'] })[0].pct).toBeCloseTo(1, 10);
  });

  it('what is not held on both days, a loan and a value at zero stay out of the day', () => {
    const base = { alfa: { q: 6, v: 600 }, beta: { q: 4, v: 400 } };
    const moved = { alfa: { q: 6, v: 606 }, beta: { q: 4, v: 400 } };

    const boughtToday = [point(MON, base), point(TUE, { ...moved, gamma: { q: 1, v: 1000 } })];
    expect(dailyReturns(boughtToday, WIDE)[0].pct).toBeCloseTo(0.6, 10);

    const soldToday = [point(MON, { ...base, delta: { q: 1, v: 500 } }), point(TUE, moved)];
    expect(dailyReturns(soldToday, WIDE)[0].pct).toBeCloseTo(0.6, 10);

    const loan = { q: 800, v: -800 };
    const withLoan = [point(MON, { ...base, mutuo: loan }), point(TUE, { ...moved, mutuo: loan })];
    expect(dailyReturns(withLoan, WIDE)[0].pct).toBeCloseTo(0.6, 10);

    const zeroToday = [point(MON, { ...base, epsilon: { q: 10, v: 100 } }), point(TUE, { ...moved, epsilon: { q: 10, v: 0 } })];
    expect(dailyReturns(zeroToday, WIDE)[0].pct).toBeCloseTo(0.6, 10);

    const flipped = [point(MON, { ...base, zeta: { q: 10, v: -100 } }), point(TUE, { ...moved, zeta: { q: 10, v: 100 } })];
    expect(dailyReturns(flipped, WIDE)[0].pct).toBeCloseTo(0.6, 10);
  });

  it('weekends are skipped, a gap over four days breaks the chain, the window bounds the days', () => {
    const fri = point('2026-06-05', { alfa: { q: 1, v: 100 } });
    // A weekend row with a wild price: it must not make a return of its own.
    const sat = point('2026-06-06', { alfa: { q: 1, v: 900 } });
    const sun = point('2026-06-07', { alfa: { q: 1, v: 10 } });
    const mon = point('2026-06-08', { alfa: { q: 1, v: 102 } });
    const weekend = dailyReturns([fri, sat, sun, mon], WIDE);
    expect(weekend).toHaveLength(1);
    expect(weekend[0].iso).toBe('2026-06-08');
    expect(weekend[0].pct).toBeCloseTo(2, 10);

    const wed = point('2026-06-03', { alfa: { q: 1, v: 100 } });
    expect(dailyReturns([wed, mon], WIDE)).toHaveLength(0);

    const week = weekdays(MON, 5).map((iso, index) => point(iso, { alfa: { q: 1, v: 100 + index } }));
    const inside = dailyReturns(week, { excludedAssetIds: [], fromIso: TUE, toIso: '2026-06-04' });
    expect(inside.map((item) => item.iso)).toEqual(['2026-06-03', '2026-06-04']);
  });

  it('how far back the archive is read for a period', () => {
    expect(dailyRiskDays('2026-01-01', '2026-01-10')).toBe(10);
    expect(dailyRiskDays('2026-02-01', '2026-01-10')).toBe(1);
    expect(dailyRiskDays('2016-01-10', '2026-01-10')).toBe(1830);
  });
});

describe('computeDailyRisk', () => {
  it('under 60 returns nothing is measured; at 60 the volatility is annualised by √252', () => {
    const short = computeDailyRisk(priceSeries(Array.from({ length: DAILY_RISK_MIN_RETURNS }, (_, i) => 100 + i)), WIDE);
    expect(short).toMatchObject({ returns: 59, volatility: null, maxDrawdown: null, troughIso: null, currentDrawdown: null });

    // 100 → 101 → 100 …: +1% and −0,990%, sixty times.
    const alternating = priceSeries(Array.from({ length: DAILY_RISK_MIN_RETURNS + 1 }, (_, i) => (i % 2 === 0 ? 100 : 101)));
    const risk = computeDailyRisk(alternating, WIDE);
    expect(risk.returns).toBe(60);
    expect(risk.volatility).toBeCloseTo(15.9, 1);
    expect(risk.fromIso).toBe(alternating[1].iso);
    expect(risk.toIso).toBe(alternating[60].iso);
  });

  it('the deepest fall is measured from the running peak, with its day and today\'s distance', () => {
    const prices = [...Array.from({ length: 58 }, () => 100), 110, 88, 92.4];
    const series = priceSeries(prices);
    const risk = computeDailyRisk(series, WIDE);
    expect(risk.returns).toBe(60);
    expect(risk.maxDrawdown).toBeCloseTo(-20, 8);
    expect(risk.troughIso).toBe(series[59].iso);
    expect(risk.currentDrawdown).toBeCloseTo(-16, 8);

    const rising = computeDailyRisk(priceSeries(Array.from({ length: 61 }, (_, i) => 100 + i)), WIDE);
    expect(rising.maxDrawdown).toBeNull();
    expect(rising.troughIso).toBeNull();
    expect(rising.currentDrawdown).toBe(0);
  });
});
