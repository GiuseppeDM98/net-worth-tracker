/**
 * The risk-free reference (lib/utils/riskFreeRate.ts): the BTP's average over the months a period
 * measures, the carry of the months not published yet, the fallback, the fixed value, the signature.
 * Invented yields.
 */
import { describe, expect, it } from 'vitest';
import {
  buildRiskFreeReference,
  DEFAULT_RISK_FREE_RATE,
  fixedRiskFree,
  latestRiskFreeMonth,
  resolvePeriodRiskFree,
  resolveRiskFreeMode,
  resolveUnmeasuredRiskFree,
  riskFreeForFormula,
  riskFreeMonthsInWindow,
  riskFreeSignature,
  type RiskFreeMonth,
} from '@/lib/utils/riskFreeRate';

// 2026: 3% from January to June, 4% in July and August, 5% in September — the last month published.
const SERIES: RiskFreeMonth[] = [
  ...[1, 2, 3, 4, 5, 6].map((month) => ({ year: 2026, month, rate: 3 })),
  { year: 2026, month: 7, rate: 4 },
  { year: 2026, month: 8, rate: 4 },
  { year: 2026, month: 9, rate: 5 },
];
const BTP = buildRiskFreeReference({}, SERIES);

describe('the mode', () => {
  it('is the BTP unless the settings say «custom»', () => {
    expect(resolveRiskFreeMode(null)).toBe('btp10y');
    expect(resolveRiskFreeMode({})).toBe('btp10y');
    expect(resolveRiskFreeMode({ riskFreeMode: 'custom' })).toBe('custom');
  });

  it('keeps a fixed rate of zero and gives the default only to an absent one', () => {
    expect(buildRiskFreeReference({ riskFreeRate: 0 }, null).fixedRate).toBe(0);
    expect(buildRiskFreeReference(null, null).fixedRate).toBe(DEFAULT_RISK_FREE_RATE);
    expect(buildRiskFreeReference({}, []).series).toBeNull();
  });
});

describe('the rate of a period', () => {
  it('is the mean of the months it measures, not the last month nor the whole series', () => {
    // June 3, July 4, August 4, September 5 → 4.
    expect(resolvePeriodRiskFree(BTP, { year: 2026, month: 6 }, { year: 2026, month: 9 })).toEqual({ rate: 4, source: 'btp10y', carriedMonths: 0 });
    expect(resolvePeriodRiskFree(BTP, { year: 2026, month: 1 }, { year: 2026, month: 3 }).rate).toBe(3);
  });

  it('reads the months after the last published one at its yield, and counts them', () => {
    // August 4, September 5, October and November carried at 5 → 4,75.
    expect(resolvePeriodRiskFree(BTP, { year: 2026, month: 8 }, { year: 2026, month: 11 })).toEqual({ rate: 4.75, source: 'btp10y', carriedMonths: 2 });
  });

  it('fills a month the series skips with the one before it, without counting it as not published', () => {
    const holed = buildRiskFreeReference({}, [{ year: 2026, month: 1, rate: 2 }, { year: 2026, month: 3, rate: 5 }]);
    expect(resolvePeriodRiskFree(holed, { year: 2026, month: 1 }, { year: 2026, month: 3 })).toEqual({ rate: 3, source: 'btp10y', carriedMonths: 0 });
  });

  it('leaves out the months before the series began, and falls back when the whole window is before it', () => {
    // December 2025 has no yield: the mean is January and February alone.
    expect(resolvePeriodRiskFree(BTP, { year: 2025, month: 12 }, { year: 2026, month: 2 }).rate).toBe(3);
    const reference = buildRiskFreeReference({ riskFreeRate: 1.5 }, SERIES);
    expect(resolvePeriodRiskFree(reference, { year: 2024, month: 1 }, { year: 2024, month: 12 })).toEqual({ rate: 1.5, source: 'fallback', carriedMonths: 0 });
  });

  it('falls back to the fixed rate without a series, and says so', () => {
    const unread = buildRiskFreeReference({ riskFreeRate: 3.5 }, null);
    expect(resolvePeriodRiskFree(unread, { year: 2026, month: 1 }, { year: 2026, month: 9 })).toEqual({ rate: 3.5, source: 'fallback', carriedMonths: 0 });
    expect(resolveUnmeasuredRiskFree(BTP)).toEqual({ rate: DEFAULT_RISK_FREE_RATE, source: 'fallback', carriedMonths: 0 });
  });

  it('in custom mode is the fixed rate whatever the series holds', () => {
    const custom = buildRiskFreeReference({ riskFreeMode: 'custom', riskFreeRate: 1 }, SERIES);
    expect(resolvePeriodRiskFree(custom, { year: 2026, month: 6 }, { year: 2026, month: 9 })).toEqual({ rate: 1, source: 'custom', carriedMonths: 0 });
    expect(resolvePeriodRiskFree(fixedRiskFree(2), { year: 2026, month: 6 }, { year: 2026, month: 9 }).rate).toBe(2);
    expect(resolveUnmeasuredRiskFree(custom).source).toBe('custom');
  });
});

describe('the months of a window', () => {
  it('one point per month, the carried ones flagged', () => {
    const points = riskFreeMonthsInWindow(SERIES, { year: 2026, month: 8 }, { year: 2026, month: 10 });
    expect(points).toEqual([
      { year: 2026, month: 8, rate: 4, carried: false },
      { year: 2026, month: 9, rate: 5, carried: false },
      { year: 2026, month: 10, rate: 5, carried: true },
    ]);
  });

  it('crosses a year and finds the last month of an unsorted series', () => {
    const unsorted: RiskFreeMonth[] = [{ year: 2026, month: 1, rate: 3 }, { year: 2025, month: 12, rate: 2 }];
    expect(riskFreeMonthsInWindow(unsorted, { year: 2025, month: 12 }, { year: 2026, month: 1 }).map((point) => point.rate)).toEqual([2, 3]);
    expect(latestRiskFreeMonth(unsorted)).toEqual({ year: 2026, month: 1, rate: 3 });
    expect(latestRiskFreeMonth(null)).toBeNull();
  });
});

describe('the signature', () => {
  it('moves with a new month and with a revised one, not with the fixed rate the BTP mode does not read', () => {
    const base = riskFreeSignature(BTP);
    expect(riskFreeSignature(buildRiskFreeReference({}, [...SERIES, { year: 2026, month: 10, rate: 5 }]))).not.toBe(base);
    expect(riskFreeSignature(buildRiskFreeReference({}, SERIES.map((point) => (point.month === 2 ? { ...point, rate: 3.1 } : point))))).not.toBe(base);
    expect(riskFreeSignature(buildRiskFreeReference({ riskFreeRate: 9 }, SERIES))).toBe(base);
  });

  it('names the fixed rate in custom mode and in the fallback, apart', () => {
    expect(riskFreeSignature(buildRiskFreeReference({ riskFreeMode: 'custom', riskFreeRate: 2 }, SERIES))).toBe('c2');
    expect(riskFreeSignature(buildRiskFreeReference({ riskFreeRate: 2 }, null))).toBe('f2');
  });
});

describe('the yield the formula takes', () => {
  it('is the published one at two decimals', () => {
    expect(riskFreeForFormula({ year: 2026, month: 10, rate: 4.684 })).toBe(4.68);
    expect(riskFreeForFormula({ year: 2026, month: 9, rate: 4.366 })).toBe(4.37);
    expect(riskFreeForFormula({ year: 2026, month: 8, rate: 4 })).toBe(4);
  });
});
