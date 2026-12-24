/**
 * Tests for lib/utils/performanceNarrative.ts — the words of Rendimenti: the verdict that
 * answers «quanto rende il portafoglio, e rispetto a cosa?» and the reading line of every tile.
 *
 * Pure; chartService's Firebase chain is mocked exactly like __tests__/dividendiNarrative.test.ts.
 * Expectations are written the way the screen prints them (it-IT), with the no-break space
 * before "€" (plain in the browser, narrow under Node's ICU) flattened to a plain space.
 */

import { describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/firebase/config', () => ({ db: {} }));
vi.mock('@/lib/utils/authFetch', () => ({ authenticatedFetch: vi.fn() }));
vi.mock('@/lib/services/dashboardOverviewInvalidation', () => ({
  invalidateDashboardOverviewSummary: vi.fn(),
}));
vi.mock('firebase/firestore', () => ({
  doc: vi.fn(),
  getDoc: vi.fn(),
  setDoc: vi.fn(),
  deleteField: vi.fn(),
}));

import { narrativeToText, splitVerdict, type Narrative } from '@/lib/utils/narrative';
import type { PerformanceBaseOptions } from '@/lib/utils/performanceBase';
import type {
  BenchmarkRanking,
  CapitalEnteredSummary,
  DrawdownStory,
  RealizedGainsSummary,
  ReturnConsistency,
} from '@/lib/utils/performanceSummary';
import { closedVerdictViolations, composeClosedVerdict } from '@/lib/utils/closedVerdict';
import { PERFORMANCE_SECTION_IDS, resolveHeroReturn, selectPerformanceStrip } from '@/lib/utils/performanceSummary';
import {
  describeAnalysisBase,
  describePerformanceClosedAnswers,
  describeReportAuthor,
  buildPerformanceVerdict,
  describeBenchmarkRanking,
  describeCapitalAndMarket,
  describeConsistency,
  describeAttribution,
  describeAttributionCoverage,
  describeContributions,
  describeDrawdownDetail,
  describeGrowthOfHundred,
  describeMeasurementBase,
  describePerformancePeriod,
  describePeriodAside,
  describeRealizedGains,
  describeDailyRisk,
  describeRisk,
  describeReturnMetrics,
  describeYields,
  PERFORMANCE_CLOSED_ASIDES,
  readDailyRisk,
  resolveBenchmarkGap,
  signedPercent,
  type PerformanceVerdictInput,
} from '@/lib/utils/performanceNarrative';

const flat = (text: string) => text.replace(/[  ]/g, ' ');
const plain = (narrative: Narrative | null) => (narrative ? flat(narrativeToText(narrative)) : null);

const ONE_YEAR = {
  period: '1Y' as const,
  nominalPeriodStart: { year: 2025, month: 8 },
  startDate: new Date(2025, 7, 1, 12),
  endDate: new Date(2026, 6, 31, 12),
  numberOfMonths: 12,
};

const TODAY = { endMonth: { year: 2026, month: 7 }, endsAtLatest: true };

const drawdownRecovered: DrawdownStory = {
  value: -4.1,
  peak: { year: 2026, month: 2 },
  trough: { year: 2026, month: 3 },
  recovery: { year: 2026, month: 5 },
  monthsToRecover: 2,
  durationMonths: 3,
};

const consistency: ReturnConsistency = {
  positiveMonths: 9,
  totalMonths: 12,
  positiveShare: 75,
  best: { label: 'Apr 26', year: 2026, month: 4, return: 3.1 },
  worst: { label: 'Mar 26', year: 2026, month: 3, return: -3.0 },
};

const baseInput: PerformanceVerdictInput = {
  ...ONE_YEAR,
  heroReturn: { value: 7.3, isPeriodReturn: false, label: 'annualizzato' },
  annualizedReturn: 7.3,
  quality: { tone: 'solid', headline: 'Solido', detail: '' },
  sharpeRatio: 1.08,
  benchmark: { name: 'Portafoglio 60/40', annualized: 6.1 },
  drawdown: drawdownRecovered,
  consistency,
};

// ─── The period as a grammatical subject ──────────────────────────────────────

describe('describePerformancePeriod', () => {
  it('names a full window by its nominal length', () => {
    expect(describePerformancePeriod(ONE_YEAR).subject).toBe("Nell'ultimo anno");
    expect(describePerformancePeriod({ ...ONE_YEAR, period: '3Y', numberOfMonths: 36 }).subject).toBe('Negli ultimi 3 anni');
    expect(describePerformancePeriod({ ...ONE_YEAR, period: '5Y', numberOfMonths: 60 }).subject).toBe('Negli ultimi 5 anni');
    expect(describePerformancePeriod({ ...ONE_YEAR, period: 'ALL' }).subject).toBe('Da sempre');
    expect(describePerformancePeriod({ ...ONE_YEAR, period: 'CUSTOM' }).subject).toBe('Nel periodo scelto');
  });

  it('names the months actually measured when the history is shorter than the window', () => {
    expect(describePerformancePeriod({ ...ONE_YEAR, period: '3Y', numberOfMonths: 14 }).subject).toBe('Negli ultimi 14 mesi');
    expect(describePerformancePeriod({ ...ONE_YEAR, period: '3Y', numberOfMonths: 24 }).subject).toBe('Negli ultimi 2 anni');
    expect(describePerformancePeriod({ ...ONE_YEAR, period: '1Y', numberOfMonths: 7 }).subject).toBe('Negli ultimi 7 mesi');
    expect(describePerformancePeriod({ ...ONE_YEAR, period: '1Y', numberOfMonths: 1 }).subject).toBe("Nell'ultimo mese");
  });

  it('says from which month a year-to-date really starts', () => {
    const ytd = { ...ONE_YEAR, period: 'YTD' as const, nominalPeriodStart: { year: 2026, month: 1 }, startDate: new Date(2026, 0, 1, 12), numberOfMonths: 7 };
    expect(describePerformancePeriod(ytd).subject).toBe('Da inizio anno');
    expect(describePerformancePeriod({ ...ytd, startDate: new Date(2026, 3, 1, 12), numberOfMonths: 4 }).subject).toBe('Da aprile');
  });
});

describe('describePeriodAside', () => {
  it('states the window as the tile aside', () => {
    expect(describePeriodAside(ONE_YEAR)).toBe('1 anno · ago 2025 – lug 2026');
    expect(describePeriodAside({ ...ONE_YEAR, period: 'YTD', numberOfMonths: 7, startDate: new Date(2026, 0, 1, 12) })).toBe('YTD · gen – lug 2026');
    expect(describePeriodAside({ ...ONE_YEAR, period: 'CUSTOM' })).toBe('Personalizzato · ago 2025 – lug 2026');
  });
});

describe('signedPercent', () => {
  it('signs on the printed figure: a rounded zero carries no sign', () => {
    expect(signedPercent(7.34)).toBe('+7,3%');
    expect(signedPercent(-4.06)).toBe('−4,1%');
    expect(signedPercent(-0.04)).toBe('0,0%');
    expect(signedPercent(0.04)).toBe('0,0%');
  });
});

// ─── Verdict ──────────────────────────────────────────────────────────────────

describe('buildPerformanceVerdict', () => {
  it('beats the benchmark: positive tone, the full sentence', () => {
    const v = buildPerformanceVerdict(baseInput);
    expect(v.headline).toBe("Nell'ultimo anno il portafoglio rende più del 60/40.");
    expect(v.tone).toBe('positive');
    expect(plain(v.sentence)).toBe(
      'Rende +7,3% all\'anno, 1,2 punti sopra il Portafoglio 60/40, e il rendimento compensa il rischio (Sharpe 1,08); il calo peggiore dal massimo è stato −4,1% a marzo, recuperato in 2 mesi; 9 mesi su 12 positivi.',
    );
  });

  it('trails the benchmark: the headline says so and the dot is neutral', () => {
    const v = buildPerformanceVerdict({ ...baseInput, benchmark: { name: 'Portafoglio 60/40', annualized: 8.1 } });
    expect(v.headline).toBe("Nell'ultimo anno il portafoglio rende, ma meno del 60/40.");
    expect(v.tone).toBe('neutral');
    expect(plain(v.sentence)).toContain('0,8 punti sotto il Portafoglio 60/40');
  });

  it('in line with the benchmark when the gap rounds to zero', () => {
    const v = buildPerformanceVerdict({ ...baseInput, benchmark: { name: 'Portafoglio 60/40', annualized: 7.26 } });
    expect(v.headline).toBe("Nell'ultimo anno il portafoglio rende quanto il 60/40.");
    expect(plain(v.sentence)).toContain('in linea con il Portafoglio 60/40');
  });

  it('elides the article before a model whose name starts with a vowel', () => {
    const v = buildPerformanceVerdict({ ...baseInput, benchmark: { name: 'All Weather', annualized: 6.1 } });
    expect(v.headline).toBe("Nell'ultimo anno il portafoglio rende più dell'All Weather.");
  });

  it('drops the benchmark clause when the benchmark is not available yet', () => {
    const v = buildPerformanceVerdict({ ...baseInput, benchmark: null });
    expect(v.headline).toBe("Nell'ultimo anno il portafoglio rende bene.");
    expect(plain(v.sentence)).toBe(
      // The first «;» is a full stop since 2026-10-14 (the phone's cut needs a full stop, at 1440 too).
      'Rende +7,3% all\'anno, e il rendimento compensa il rischio (Sharpe 1,08). Il calo peggiore dal massimo è stato −4,1% a marzo, recuperato in 2 mesi; 9 mesi su 12 positivi.',
    );
  });

  it('a fragile quality warns that the risk weighs', () => {
    const v = buildPerformanceVerdict({ ...baseInput, quality: { tone: 'fragile', headline: 'Fragile', detail: '' }, sharpeRatio: 0.4 });
    expect(v.headline).toBe("Nell'ultimo anno il portafoglio rende, ma il rischio pesa.");
    expect(v.tone).toBe('warning');
  });

  it('a fragile quality without a Sharpe is below the risk-free rate', () => {
    const v = buildPerformanceVerdict({ ...baseInput, quality: { tone: 'fragile', headline: 'Modesto', detail: '' }, sharpeRatio: null });
    expect(v.headline).toBe("Nell'ultimo anno il portafoglio rende, ma meno del tasso privo di rischio.");
    expect(v.tone).toBe('warning');
    expect(plain(v.sentence)).not.toContain('Sharpe');
  });

  it('a weak quality with a loss says the portfolio loses', () => {
    const v = buildPerformanceVerdict({
      ...baseInput,
      heroReturn: { value: -3.2, isPeriodReturn: false, label: 'annualizzato' },
      annualizedReturn: -3.2,
      quality: { tone: 'weak', headline: 'Negativo', detail: '' },
      sharpeRatio: -0.6,
    });
    expect(v.headline).toBe("Nell'ultimo anno il portafoglio perde.");
    expect(v.tone).toBe('negative');
    expect(plain(v.sentence)).toContain('Perde −3,2% all\'anno, 9,3 punti sotto il Portafoglio 60/40');
  });

  it('a weak quality with a gain does not pay for the risk', () => {
    const v = buildPerformanceVerdict({ ...baseInput, heroReturn: { value: 1.1, isPeriodReturn: false, label: 'annualizzato' }, annualizedReturn: 1.1, quality: { tone: 'weak', headline: 'Debole', detail: '' }, sharpeRatio: -0.2 });
    expect(v.headline).toBe("Nell'ultimo anno il portafoglio rende, ma non compensa il rischio.");
    expect(v.tone).toBe('negative');
  });

  it('a return that prints as zero is neither a gain nor a loss', () => {
    const v = buildPerformanceVerdict({ ...baseInput, heroReturn: { value: -0.04, isPeriodReturn: false, label: 'annualizzato' }, annualizedReturn: -0.04, quality: { tone: 'weak', headline: 'Negativo', detail: '' }, benchmark: null });
    expect(plain(v.sentence)).toContain('Rende 0,0% all\'anno');
    expect(v.headline).toBe("Nell'ultimo anno il portafoglio perde.");
  });

  it('too few months: a neutral verdict and no figures', () => {
    const v = buildPerformanceVerdict({
      ...baseInput,
      heroReturn: { value: null, isPeriodReturn: false, label: 'annualizzato' },
      annualizedReturn: null,
      quality: { tone: 'neutral', headline: 'Dati insufficienti', detail: '' },
      sharpeRatio: null,
      benchmark: null,
      drawdown: null,
      consistency: { positiveMonths: 0, totalMonths: 0, positiveShare: null, best: null, worst: null },
    });
    expect(v.headline).toBe('Servono più mesi per giudicare il rendimento.');
    expect(v.tone).toBe('neutral');
    expect(plain(v.sentence)).toBe('Il periodo non ha ancora un rendimento misurabile; il verdetto arriva con i prossimi snapshot mensili.');
  });

  it('below six months the figure is the period return and the gap is on the same basis', () => {
    const input: PerformanceVerdictInput = {
      ...baseInput,
      period: 'YTD',
      nominalPeriodStart: { year: 2026, month: 1 },
      startDate: new Date(2026, 0, 1, 12),
      endDate: new Date(2026, 3, 30, 12),
      numberOfMonths: 4,
      heroReturn: { value: 2.09, isPeriodReturn: true, label: 'nei 4 mesi' },
      annualizedReturn: 6.4,
      benchmark: { name: 'Portafoglio 60/40', annualized: 5.2 },
      consistency: { ...consistency, positiveMonths: 3, totalMonths: 4, positiveShare: 75 },
    };
    // 6,4% and 5,2% a year are 2,09% and 1,71% over four months: the honest gap is 0,4 points, not 1,2.
    expect(resolveBenchmarkGap(input)).toBeCloseTo(0.38, 1);
    const v = buildPerformanceVerdict(input);
    expect(v.headline).toBe('Da inizio anno il portafoglio rende più del 60/40.');
    expect(plain(v.sentence)).toContain('Rende +2,1% nei 4 mesi, 0,4 punti sopra il Portafoglio 60/40');
  });

  it('an unrecovered drawdown is named as such, with the year when the window spans more than a year', () => {
    const v = buildPerformanceVerdict({
      ...baseInput,
      period: '3Y',
      numberOfMonths: 36,
      startDate: new Date(2023, 7, 1, 12),
      drawdown: { value: -12.4, peak: { year: 2024, month: 9 }, trough: { year: 2025, month: 4 }, recovery: null, monthsToRecover: null, durationMonths: 15 },
    });
    expect(plain(v.sentence)).toContain('il calo peggiore dal massimo è stato −12,4% ad aprile 2025, non ancora recuperato');
  });

  it('a portfolio that never fell says so instead of inventing a drawdown', () => {
    const v = buildPerformanceVerdict({ ...baseInput, drawdown: null });
    expect(plain(v.sentence)).toContain('mai sotto il massimo del periodo; 9 mesi su 12 positivi.');
  });

  it('one point is singular', () => {
    const v = buildPerformanceVerdict({ ...baseInput, benchmark: { name: 'Portafoglio 60/40', annualized: 6.28 } });
    expect(plain(v.sentence)).toContain('1 punto sopra il Portafoglio 60/40');
  });
});

// ─── The phone's cut (2026-10-14) ─────────────────────────────────────────────
//
// Seen red, one at a time, the day they were written: (1) `leadLength: 0` with the model —
// `cutSentence` returning the sentence bare; (2) the «.» at the first «;» — the prefix left as
// «; il» (the first-sentence expectation and `leadLength` both red); (3) the capital — the clause
// pushed as it was; (4) no cut without a return — `cutSentence` called whatever the value;
// (5) the «dal massimo» clause — the push removed; (6) the asides — «8 mesi» in place of «mese
// per mese».

describe('buildPerformanceVerdict — the cut for a phone', () => {
  it('with the model the title stands alone: leadLength 0, the whole paragraph as it was behind «Il perché»', () => {
    const v = buildPerformanceVerdict(baseInput);
    expect(v.leadLength).toBe(0);
    expect(v.restLabel).toBe('rendimento, rischio, calo peggiore e mesi positivi');
    // The paragraph itself is untouched (the first two expectations of this file hold its text).
    expect(plain(v.sentence)).toContain('e il rendimento compensa il rischio (Sharpe 1,08); il calo peggiore dal massimo');
    expect(splitVerdict(v)).toEqual({ lead: [], rest: v.sentence, bindingLine: null, restLabel: 'rendimento, rischio, calo peggiore e mesi positivi' });
  });

  it('without the model the first «;» becomes a full stop and the next clause a capital, at 1440 too', () => {
    const v = buildPerformanceVerdict({ ...baseInput, benchmark: null });
    expect(plain(v.sentence)).toBe(
      'Rende +7,3% all\'anno, e il rendimento compensa il rischio (Sharpe 1,08). Il calo peggiore dal massimo è stato −4,1% a marzo, recuperato in 2 mesi; 9 mesi su 12 positivi.',
    );
    // The lead ends on the full stop; the Sharpe stays in sight, so the label names what is behind the tap.
    expect(v.leadLength).toBe(7);
    expect(v.restLabel).toBe('calo peggiore e mesi positivi');
    const split = splitVerdict(v);
    expect(plain(split.lead)).toBe('Rende +7,3% all\'anno, e il rendimento compensa il rischio (Sharpe 1,08).');
    // The space after the full stop rides with the rest, so the two read as one paragraph at 1440.
    expect(plain(split.rest)).toBe(' Il calo peggiore dal massimo è stato −4,1% a marzo, recuperato in 2 mesi; 9 mesi su 12 positivi.');
  });

  it('a portfolio that never fell opens the rest on «Mai sotto il massimo»', () => {
    const v = buildPerformanceVerdict({ ...baseInput, benchmark: null, drawdown: null });
    expect(plain(v.sentence)).toBe('Rende +7,3% all\'anno, e il rendimento compensa il rischio (Sharpe 1,08). Mai sotto il massimo del periodo; 9 mesi su 12 positivi.');
    expect(plain(splitVerdict(v).rest)).toBe(' Mai sotto il massimo del periodo; 9 mesi su 12 positivi.');
  });

  it('without a return the builder cuts nothing: no leadLength, no label of its own', () => {
    const v = buildPerformanceVerdict({
      ...baseInput,
      heroReturn: { value: null, isPeriodReturn: false, label: 'annualizzato' },
      annualizedReturn: null,
      quality: { tone: 'neutral', headline: 'Dati insufficienti', detail: '' },
      benchmark: null,
    });
    expect(v.leadLength).toBeUndefined();
    expect(v.restLabel).toBeUndefined();
    expect(plain(v.sentence)).toContain('; il verdetto arriva');
    // The one-segment sentence has no «; » clause to cut, so the guard is seen only through the
    // model: a hero with no figure beside a gap that exists (a de-annualisation that overflowed)
    // must not leave the builder «title only» with a label promising a return. Seen red with the guard
    // removed on 2026-10-14; without this case it stayed green.
    const overflow = buildPerformanceVerdict({
      ...baseInput,
      heroReturn: { value: null, isPeriodReturn: true, label: 'nei 2 mesi' },
      annualizedReturn: Number.POSITIVE_INFINITY,
      quality: { tone: 'neutral', headline: 'Dati insufficienti', detail: '' },
    });
    expect(overflow.leadLength).toBeUndefined();
    expect(overflow.restLabel).toBeUndefined();
  });

  // Seen red on 2026-12-24 with the label dropped from the return without a measurable return.
  it('respects the closed contract with the strip: the return alone is the strip\'s cell, the Sharpe keeps the sentence', () => {
    const closed = (overrides: Partial<PerformanceVerdictInput>) => {
      const input = { ...baseInput, ...overrides };
      const strip = selectPerformanceStrip({ heroReturn: input.heroReturn, benchmarkGap: resolveBenchmarkGap(input), benchmarkShortName: '60/40', benchmarkLoading: false, hasAttribution: true });
      const verdict = buildPerformanceVerdict(input);
      const model = composeClosedVerdict(verdict, strip);
      expect(closedVerdictViolations(model, strip)).toEqual([]);
      return { verdict, model };
    };
    expect(closed({ benchmark: null, sharpeRatio: null }).model).toMatchObject({ leadLength: 0, restLabel: 'rendimento, calo peggiore e mesi positivi' });
    const unmeasured = closed({ heroReturn: { value: null, isPeriodReturn: false, label: 'annualizzato' }, annualizedReturn: null, quality: { tone: 'neutral', headline: 'Dati insufficienti', detail: '' }, benchmark: null });
    expect(unmeasured.model).toMatchObject({ leadLength: 0, restLabel: 'quando si misura' });
    for (const overrides of [{ benchmark: null }, {}]) {
      const { verdict, model } = closed(overrides);
      expect(model).toBe(verdict);
    }
  });

  it("today's distance from the peak joins the drawdown clause — only when it prints as a figure", () => {
    const below = buildPerformanceVerdict({ ...baseInput, drawdownToday: { atPeak: false, current: -1.24 } });
    expect(plain(below.sentence)).toContain('recuperato in 2 mesi; oggi a −1,2% dal massimo del periodo; 9 mesi su 12 positivi.');
    expect(below.sentence.find((segment) => flat(segment.text) === '−1,2%')?.sign).toBe('negative');
    // At the peak, or a dip that prints as zero, the chip has no figure and the sentence adds nothing.
    expect(plain(buildPerformanceVerdict({ ...baseInput, drawdownToday: { atPeak: true, current: 0 } }).sentence)).not.toContain('oggi a');
    expect(plain(buildPerformanceVerdict({ ...baseInput, drawdownToday: { atPeak: false, current: -0.04 } }).sentence)).not.toContain('oggi a');
    // Behind the cut in both branches: after the first «;» without the model too.
    const noModel = buildPerformanceVerdict({ ...baseInput, benchmark: null, drawdownToday: { atPeak: false, current: -1.24 } });
    expect(plain(splitVerdict(noModel).rest)).toContain('oggi a −1,2% dal massimo del periodo');
  });
});

describe('PERFORMANCE_CLOSED_ASIDES', () => {
  it('says in words what every closed row holds — never a figure', () => {
    expect(Object.values(PERFORMANCE_CLOSED_ASIDES).every((aside) => !/\d|€|%/.test(aside))).toBe(true);
    expect(PERFORMANCE_CLOSED_ASIDES).toEqual({
      'rend-benchmark': 'contro i portafogli modello',
      'rend-contributi': 'capitale entrato nel periodo',
      'rend-attribuzione': 'per strumento',
      'rend-capitale': 'versato e mercato',
      'rend-rischio': 'volatilità, Sharpe e drawdown',
      'rend-consistenza': 'mese per mese',
      'rend-plusvalenze': 'per anno fiscale',
    });
  });
});

// ─── Tile readings ────────────────────────────────────────────────────────────

describe('describeGrowthOfHundred', () => {
  it('reads 100 € at the base month against today, for both series', () => {
    const r = describeGrowthOfHundred({ baseMonth: { year: 2025, month: 7 }, end: TODAY, portfolioEnd: 107.3, benchmarkEnd: 106.1, benchmarkName: 'Portafoglio 60/40' });
    expect(plain(r)).toBe('100 € a fine luglio 2025 oggi valgono 107,3 €; nel Portafoglio 60/40 varrebbero 106,1 €.');
  });

  it('names the closing month when the window does not end at the latest snapshot', () => {
    const r = describeGrowthOfHundred({ baseMonth: { year: 2023, month: 12 }, end: { endMonth: { year: 2024, month: 12 }, endsAtLatest: false }, portfolioEnd: 107.3, benchmarkEnd: null, benchmarkName: 'All Weather' });
    expect(plain(r)).toBe('100 € a fine dicembre 2023 a fine dicembre 2024 valgono 107,3 €.');
  });

  it('drops the benchmark clause without a benchmark and colours a loss', () => {
    const r = describeGrowthOfHundred({ baseMonth: { year: 2025, month: 12 }, end: TODAY, portfolioEnd: 96.4, benchmarkEnd: null, benchmarkName: 'Portafoglio 60/40' });
    expect(plain(r)).toBe('100 € a fine dicembre 2025 oggi valgono 96,4 €.');
    expect(r.find((s) => flat(s.text) === '96,4 €')?.sign).toBe('negative');
  });

  it('elides «nel» before a vowel', () => {
    const r = describeGrowthOfHundred({ baseMonth: { year: 2025, month: 7 }, end: TODAY, portfolioEnd: 107.3, benchmarkEnd: 106.1, benchmarkName: 'All Weather' });
    expect(plain(r)).toContain("nell'All Weather varrebbero");
  });
});

describe('describeRisk', () => {
  it('reads the CONSEQUENCE of the Sharpe band — the two figures are the tile\'s first rows, not the sentence', () => {
    const paid = describeRisk({ volatility: 4.9, sharpeRatio: 1.08, monthsMeasured: 12 });
    expect(plain(paid)).toBe('Il rischio è pagato: il rendimento oltre il tasso privo di rischio supera la volatilità.');
    // Printed twice 40px apart until 2026-09-20: the reading repeats neither figure.
    expect(plain(paid)).not.toMatch(/4,9|1,08/);
    expect(plain(describeRisk({ volatility: 11.2, sharpeRatio: 0.4, monthsMeasured: 12 }))).toBe('Il rendimento paga poco il rischio: oltre il tasso privo di rischio resta meno della volatilità.');
    expect(plain(describeRisk({ volatility: 8.0, sharpeRatio: -0.3, monthsMeasured: 12 }))).toBe('Il rischio non è pagato: il portafoglio rende meno del tasso privo di rischio.');
  });

  it('without a Sharpe there is no consequence to state: the volatility is the sentence, article included', () => {
    expect(plain(describeRisk({ volatility: 4.9, sharpeRatio: null, monthsMeasured: 12 }))).toBe('Volatilità del 4,9% annua; lo Sharpe non è ancora misurabile.');
    expect(plain(describeRisk({ volatility: 11.2, sharpeRatio: null, monthsMeasured: 12 }))).toBe("Volatilità dell'11,2% annua; lo Sharpe non è ancora misurabile.");
    expect(plain(describeRisk({ volatility: 18.2, sharpeRatio: null, monthsMeasured: 12 }))).toBe('Volatilità del 18,2% annua; lo Sharpe non è ancora misurabile.');
  });

  it('states the three-month floor instead of a number', () => {
    expect(plain(describeRisk({ volatility: null, sharpeRatio: null, monthsMeasured: 2 }))).toBe('Con 2 mesi misurati la volatilità non si calcola: servono almeno 3.');
    expect(plain(describeRisk({ volatility: null, sharpeRatio: null, monthsMeasured: 1 }))).toBe('Con 1 mese misurato la volatilità non si calcola: servono almeno 3.');
  });
});

// Seen red (2026-11-30) with the figures printed under the minimum of returns, and with a reading
// drawn on `data` undefined (the archive not answered yet).
describe('describeDailyRisk — the block «Sui giorni»', () => {
  const unmeasured = { volatility: null, maxDrawdown: null, troughIso: null, currentDrawdown: null };
  const FLOOR = 'Giorni insufficienti: il rischio sui giorni si accende con 60 rendimenti giornalieri nel periodo';

  it('under the minimum it counts the returns and never prints a figure', () => {
    const none = describeDailyRisk({ returns: 0, fromIso: null, toIso: null, ...unmeasured });
    expect(none.eyebrow).toBe('Sui giorni');
    expect(plain(none.reading)).toBe(`${FLOOR}, e l'archivio non ne ha ancora.`);

    const nine = describeDailyRisk({ returns: 9, fromIso: '2026-06-03', toIso: '2026-06-15', ...unmeasured });
    expect(nine.eyebrow).toBe('Sui giorni · dal 3 giugno 2026');
    expect(plain(nine.reading)).toBe(`${FLOOR}, oggi sono 9.`);
    expect(nine.reading.some((segment) => segment.mono)).toBe(false);

    const one = describeDailyRisk({ returns: 1, fromIso: '2026-06-03', toIso: '2026-06-03', ...unmeasured });
    expect(plain(one.reading)).toBe(`${FLOOR}, oggi ce n'è uno.`);
  });

  it('measured — the volatility, the deepest fall with its day, and the last day when it sits below the peak', () => {
    const measured = { returns: 70, fromIso: '2026-06-03', toIso: '2026-09-08', volatility: 15.9, maxDrawdown: -20, troughIso: '2026-08-12' };

    const atPeak = describeDailyRisk({ ...measured, currentDrawdown: -0.04 });
    expect(plain(atPeak.reading)).toBe('Sui giorni la volatilità è 15,9% annua e la caduta più profonda da un massimo è −20,0% (il 12 agosto 2026).');
    expect(atPeak.reading.find((segment) => segment.text === '−20,0%')?.sign).toBe('negative');

    const below = describeDailyRisk({ ...measured, currentDrawdown: -16 });
    expect(plain(below.reading)).toBe(
      "Sui giorni la volatilità è 15,9% annua e la caduta più profonda da un massimo è −20,0% (il 12 agosto 2026). L'ultimo giorno è a −16,0% dal massimo.",
    );
    expect(below.reading.find((segment) => segment.text === '−16,0%')?.sign).toBe('negative');

    const neverFell = describeDailyRisk({ ...measured, maxDrawdown: null, troughIso: null, currentDrawdown: 0 });
    expect(plain(neverFell.reading)).toBe('Sui giorni la volatilità è 15,9% annua e il portafoglio non è mai sceso sotto un massimo.');
  });

  it('no reading while the archive has not answered or failed; with its points, the reading of the window', () => {
    const window = { excludedAssetIds: [], fromIso: '2026-06-01', toIso: '2026-06-30' };
    expect(readDailyRisk({ data: undefined, isError: false }, window)).toBeNull();
    // A read that failed whole answers no days, not undefined (useDailySnapshots' combine).
    expect(readDailyRisk({ data: [], isError: true }, window)).toBeNull();

    const day = (iso: string, v: number) => ({ iso, netWorth: v, liquid: 0, byClass: {}, assets: { alfa: { q: 1, v } }, at: `${iso}T20:00:00.000Z` });
    const reading = readDailyRisk({ data: [day('2026-06-02', 100), day('2026-06-03', 101)], isError: false }, window);
    expect(reading?.eyebrow).toBe('Sui giorni · dal 3 giugno 2026');
    expect(plain(reading?.reading ?? null)).toBe(`${FLOOR}, oggi ce n'è uno.`);
  });
});

describe('describeConsistency', () => {
  it('counts the months and names the best and the worst', () => {
    expect(plain(describeConsistency(consistency))).toBe('9 mesi su 12 positivi (75%); il migliore aprile 2026 (+3,1%), il peggiore marzo 2026 (−3,0%).');
  });

  it('omits the share on a sample too small to express one, and names a single month once', () => {
    const one: ReturnConsistency = { positiveMonths: 1, totalMonths: 1, positiveShare: null, best: { label: 'Lug 26', year: 2026, month: 7, return: 1.2 }, worst: { label: 'Lug 26', year: 2026, month: 7, return: 1.2 } };
    expect(plain(describeConsistency(one))).toBe('1 mese su 1 positivo; luglio 2026 (+1,2%).');
    const two: ReturnConsistency = { positiveMonths: 1, totalMonths: 2, positiveShare: null, best: { label: 'Lug 26', year: 2026, month: 7, return: 1.2 }, worst: { label: 'Giu 26', year: 2026, month: 6, return: -0.5 } };
    expect(plain(describeConsistency(two))).toBe('1 mese su 2 positivo; il migliore luglio 2026 (+1,2%), il peggiore giugno 2026 (−0,5%).');
  });

  it('a month that prints as zero carries no sign', () => {
    const c: ReturnConsistency = { ...consistency, positiveMonths: 0, worst: { label: 'Mar 26', year: 2026, month: 3, return: -0.02 } };
    expect(plain(describeConsistency(c))).toBe('0 mesi su 12 positivi (75%); il migliore aprile 2026 (+3,1%), il peggiore marzo 2026 (0,0%).');
  });

  it('says so when no month is measured', () => {
    expect(plain(describeConsistency({ positiveMonths: 0, totalMonths: 0, positiveShare: null, best: null, worst: null }))).toBe('Nessun mese misurato nel periodo.');
  });
});

describe('describeContributions', () => {
  const capital = (channels: CapitalEnteredSummary['channels']): CapitalEnteredSummary => ({ channels, total: channels.reduce((sum, c) => sum + c.amount, 0) });

  it('gives ONE answer — what entered the base — and qualifies it when a single channel carried it', () => {
    const measured = describeContributions({ capital: capital([{ key: 'measured', amount: 5000, months: 9 }]), totalMonths: 9 });
    expect(plain(measured)).toBe('Nella base sono entrati 5000 €, misurati sugli strumenti in tutti i 9 mesi.');
    // A flow is never sign-coloured: capital coming in is not a gain.
    expect(measured.every((segment) => segment.sign === undefined)).toBe(true);

    expect(plain(describeContributions({ capital: capital([{ key: 'cashflow', amount: 11850, months: 9 }]), totalMonths: 9 }))).toBe(
      'Nella base sono entrati 11.850 €, dal risparmio del cashflow.'
    );
    expect(plain(describeContributions({ capital: capital([{ key: 'measured', amount: 420, months: 1 }]), totalMonths: 1 }))).toBe(
      'Nella base sono entrati 420 €, misurati sugli strumenti nel mese.'
    );
  });

  it('says capital LEFT when the total is negative, and never that negative savings «entered»', () => {
    expect(plain(describeContributions({ capital: capital([{ key: 'measured', amount: -300, months: 9 }]), totalMonths: 9 }))).toBe(
      'Dalla base sono usciti 300 €, misurati sugli strumenti in tutti i 9 mesi.'
    );
    expect(plain(describeContributions({ capital: capital([{ key: 'cashflow', amount: -2300, months: 9 }]), totalMonths: 9 }))).toBe(
      'Dalla base sono usciti 2300 €: il cashflow ha speso più di quanto è entrato.'
    );
  });

  it('with several channels it names the ONE that explains the size — the rows under it carry the figures', () => {
    const split = describeContributions({ capital: capital([{ key: 'measured', amount: 4200, months: 8 }, { key: 'cashflow', amount: -650, months: 1 }]), totalMonths: 9 });
    expect(plain(split)).toBe('Nella base sono entrati 3550 €, per la maggior parte misurati sugli strumenti in 8 mesi su 9.');
    // The channels' own figures are rows of the tile: printed once, not twice.
    expect(plain(split)).not.toMatch(/4200|650/);
  });
});

describe('describeBenchmarkRanking', () => {
  const ranking: BenchmarkRanking = {
    rows: [
      { id: 'buffett-90-10', name: '90/10 Buffett', annualized: 9.4, delta: -2.1, lastMonth: { year: 2026, month: 7 } },
      { id: '60-40', name: 'Portafoglio 60/40', annualized: 6.1, delta: 1.2, lastMonth: { year: 2026, month: 7 } },
      { id: 'acwi', name: '100% ACWI', annualized: 5.7, delta: 1.6, lastMonth: { year: 2026, month: 7 } },
    ],
    beaten: 2,
    tied: 0,
    measured: 3,
  };

  it('counts the beaten models and names the ones that did better', () => {
    expect(plain(describeBenchmarkRanking(ranking))).toBe('Batte 2 portafogli modello su 3; solo il 90/10 Buffett ha reso di più.');
  });

  it('one beaten model is singular and names the two above it, with the elided article', () => {
    const one: BenchmarkRanking = {
      rows: [
        { id: 'all-weather', name: 'All Weather', annualized: 9.4, delta: -2.1, lastMonth: null },
        { id: '60-40', name: 'Portafoglio 60/40', annualized: 8.1, delta: -0.8, lastMonth: null },
        { id: 'acwi', name: '100% ACWI', annualized: 5.7, delta: 1.6, lastMonth: null },
      ],
      beaten: 1,
      tied: 0,
      measured: 3,
    };
    expect(plain(describeBenchmarkRanking(one))).toBe("Batte 1 portafoglio modello su 3; l'All Weather e il Portafoglio 60/40 hanno reso di più.");
  });

  it('beats them all, or none', () => {
    expect(plain(describeBenchmarkRanking({ ...ranking, rows: ranking.rows.map((r) => ({ ...r, delta: 1 })), beaten: 3 }))).toBe('Batte tutti e 3 i portafogli modello.');
    expect(plain(describeBenchmarkRanking({ ...ranking, rows: ranking.rows.map((r) => ({ ...r, delta: -1 })), beaten: 0 }))).toBe('Nessun portafoglio modello ha reso meno; il migliore è il 90/10 Buffett.');
  });

  it('a gap that prints as zero is a tie, named as such', () => {
    const tied: BenchmarkRanking = { ...ranking, rows: [ranking.rows[0], { ...ranking.rows[1], delta: 0.04 }, ranking.rows[2]], beaten: 1, tied: 1 };
    expect(plain(describeBenchmarkRanking(tied))).toBe('Batte 1 portafoglio modello su 3, alla pari con il Portafoglio 60/40; solo il 90/10 Buffett ha reso di più.');
  });

  it('is null while nothing is measured, or while the portfolio has no return to compare', () => {
    expect(describeBenchmarkRanking({ rows: [], beaten: 0, tied: 0, measured: 0 })).toBeNull();
    expect(describeBenchmarkRanking({ rows: [{ id: 'a', name: 'All Weather', annualized: 4, delta: null, lastMonth: null }], beaten: 0, tied: 0, measured: 1 })).toBeNull();
  });
});

describe('describeRealizedGains', () => {
  const summary: RealizedGainsSummary = { total: 3745, years: [{ year: 2026, amount: -412 }, { year: 2025, amount: 2845 }, { year: 2024, amount: 1312 }] };

  it('states the total and the running year', () => {
    expect(plain(describeRealizedGains(summary, 2026))).toBe('Dal registro operazioni hai realizzato +3745 € in totale; il 2026 chiude per ora in perdita (−412 €).');
  });

  it('one fiscal year is one sentence: the total IS that year, and the running year says «per ora»', () => {
    expect(plain(describeRealizedGains({ total: 15743, years: [{ year: 2026, amount: 15743 }] }, 2026))).toBe('Nel 2026 hai realizzato per ora +15.743 € dal registro operazioni.');
    expect(plain(describeRealizedGains({ total: -412, years: [{ year: 2026, amount: -412 }] }, 2026))).toBe('Nel 2026 hai realizzato per ora −412 € dal registro operazioni.');
    // A single CLOSED year keeps the total and names it.
    expect(plain(describeRealizedGains({ total: 2845, years: [{ year: 2025, amount: 2845 }] }, 2026))).toBe('Dal registro operazioni hai realizzato +2845 € in totale, tutto nel 2025.');
  });

  it('names the best closed year when the running year has no sells', () => {
    expect(plain(describeRealizedGains({ total: 4157, years: summary.years.slice(1) }, 2026))).toBe("Dal registro operazioni hai realizzato +4157 € in totale; l'anno migliore è il 2025 (+2845 €).");
  });

  it('calls a losing best year the least heavy, not the best', () => {
    expect(plain(describeRealizedGains({ total: -900, years: [{ year: 2025, amount: -300 }, { year: 2024, amount: -600 }] }, 2026))).toBe('Dal registro operazioni hai realizzato −900 € in totale; tutti gli anni in perdita, il meno pesante il 2025 (−300 €).');
  });
});

describe('describeCapitalAndMarket', () => {
  it('splits today into paid-in capital and market', () => {
    expect(plain(describeCapitalAndMarket({ netWorth: 199600, investedBase: 186500, returns: 13100 }, TODAY))).toBe('Dei 199.600 € di oggi, 186.500 € sono capitale immesso e 13.100 € rendimento del mercato.');
  });

  it('says when the market took away', () => {
    expect(plain(describeCapitalAndMarket({ netWorth: 180000, investedBase: 183200, returns: -3200 }, TODAY))).toBe('Dei 180.000 € di oggi, 183.200 € sono capitale immesso: il mercato ha tolto 3200 €.');
  });

  it('names the closing month of a window that does not end today', () => {
    expect(plain(describeCapitalAndMarket({ netWorth: 180000, investedBase: 170000, returns: 10000 }, { endMonth: { year: 2024, month: 12 }, endsAtLatest: false }))).toBe('Dei 180.000 € a fine dicembre 2024, 170.000 € sono capitale immesso e 10.000 € rendimento del mercato.');
  });

  it('picks the plural article on the leading group of the printed amount', () => {
    expect(plain(describeCapitalAndMarket({ netWorth: 8000, investedBase: 7500, returns: 500 }, TODAY))).toMatch(/^Degli 8000 €/);
    expect(plain(describeCapitalAndMarket({ netWorth: 18000, investedBase: 17000, returns: 1000 }, TODAY))).toMatch(/^Dei 18\.000 €/);
    expect(plain(describeCapitalAndMarket({ netWorth: 1500, investedBase: 1400, returns: 100 }, TODAY))).toMatch(/^Dei 1500 €/);
    expect(plain(describeCapitalAndMarket({ netWorth: 80000, investedBase: 70000, returns: 10000 }, TODAY))).toMatch(/^Degli 80\.000 €/);
  });
});

describe('describeMeasurementBase', () => {
  const base = (options: PerformanceBaseOptions, pensionEntryMonth: string | null = null, pensionFundIds = ['fund-1']) => ({ options, pensionEntryMonth, pensionFundIds });

  it('names what is left out of the base', () => {
    expect(describeMeasurementBase(base({ includePensionFunds: false, includeExcludedAssets: false }))).toBe("Base: portafoglio gestito, al netto dei fondi pensione e degli asset esclusi dall'allocazione.");
    expect(describeMeasurementBase(base({ includePensionFunds: false, includeExcludedAssets: true }))).toBe('Base: portafoglio gestito, al netto dei fondi pensione.');
  });

  it('names the liquidity out of the base, and what that makes of a purchase', () => {
    expect(describeMeasurementBase(base({ includePensionFunds: false, includeExcludedAssets: false, excludeCash: true }))).toBe(
      "Base: portafoglio gestito, al netto dei fondi pensione, degli asset esclusi dall'allocazione e della liquidità (gli acquisti pagati dai conti sono flussi)."
    );
    expect(describeMeasurementBase(base({ includePensionFunds: true, includeExcludedAssets: true, excludeCash: true }, '2026-07'))).toBe(
      'Base: portafoglio gestito più i fondi pensione da luglio 2026 (i versamenti sono flussi, non rendimento), al netto della liquidità (gli acquisti pagati dai conti sono flussi).'
    );
  });

  it('names the month the funds entered and what a contribution is from then on', () => {
    expect(describeMeasurementBase(base({ includePensionFunds: true, includeExcludedAssets: false }, '2026-07'))).toBe(
      "Base: portafoglio gestito più i fondi pensione da luglio 2026 (i versamenti sono flussi, non rendimento), al netto degli asset esclusi dall'allocazione."
    );
    expect(describeMeasurementBase(base({ includePensionFunds: true, includeExcludedAssets: true }, '2026-07'))).toBe(
      'Base: patrimonio totale, con i fondi pensione da luglio 2026 (i versamenti sono flussi, non rendimento).'
    );
  });

  it('says why the funds are still out when the toggle is on but nothing is trackable', () => {
    expect(describeMeasurementBase(base({ includePensionFunds: true, includeExcludedAssets: false }, null))).toBe(
      "Base: portafoglio gestito, al netto degli asset esclusi dall'allocazione. I fondi pensione restano fuori finché non c’è un versamento registrato o un mese di partenza in Impostazioni."
    );
    expect(describeMeasurementBase(base({ includePensionFunds: true, includeExcludedAssets: true }, null))).toBe(
      'Base: patrimonio totale. I fondi pensione restano fuori finché non c’è un versamento registrato o un mese di partenza in Impostazioni.'
    );
  });

  it('drops every pension clause on an account with no fund', () => {
    expect(describeMeasurementBase(base({ includePensionFunds: true, includeExcludedAssets: false }, null, []))).toBe("Base: portafoglio gestito, al netto degli asset esclusi dall'allocazione.");
    expect(describeMeasurementBase(base({ includePensionFunds: true, includeExcludedAssets: true }, null, []))).toBe('Base: patrimonio totale.');
  });
});

describe('describeContributions — the pension channel', () => {
  const capital = (channels: CapitalEnteredSummary['channels']): CapitalEnteredSummary => ({ channels, total: channels.reduce((sum, c) => sum + c.amount, 0) });
  const pensionHeavy: CapitalEnteredSummary['channels'] = [{ key: 'measured', amount: 5000, months: 9 }, { key: 'pension', amount: 30000, months: 5 }];

  it('names the funds\' entry and its month when that is what makes the total — a year-to-date the funds entered', () => {
    expect(plain(describeContributions({ capital: capital(pensionHeavy), totalMonths: 9, pensionEntry: { flow: 29000, month: '2026-05' } }))).toBe(
      "Nella base sono entrati 35.000 €, per la maggior parte con l'ingresso del fondo pensione nella base a maggio 2026."
    );
  });

  it('without an entry in the period the funds are a channel like the others', () => {
    expect(plain(describeContributions({ capital: capital(pensionHeavy), totalMonths: 9, pensionEntry: { flow: 0, month: '2026-05' } }))).toBe(
      'Nella base sono entrati 35.000 €, per la maggior parte attraverso i fondi pensione.'
    );
    // The entry is named only when the pension channel IS the largest.
    const small: CapitalEnteredSummary['channels'] = [{ key: 'cashflow', amount: 9000, months: 9 }, { key: 'pension', amount: 1200, months: 9 }];
    expect(plain(describeContributions({ capital: capital(small), totalMonths: 9, pensionEntry: { flow: 1100, month: '2026-07' } }))).toBe(
      'Nella base sono entrati 10.200 €, per la maggior parte dal risparmio del cashflow.'
    );
  });
});

describe('describeAttribution', () => {
  const row = (name: string, total: number) => ({ assetId: name, name, ticker: '', marketEffect: total, dividends: 0, total, isPensionFund: false, monthsAttributed: 9 });
  const full = { measuredMonths: 9, attributedMonths: 9, firstAttributed: { year: 2026, month: 1 }, lastAttributed: { year: 2026, month: 9 } };
  const residualMonths: never[] = [];

  it('names the gain, the two biggest instruments and the residual', () => {
    const r = describeAttribution({ rows: [row('Vanguard All-World', 16569), row('MSCI World', 2977), row('Oro', -877)], attributed: 18669, gain: 16836, unattributed: -1833, coverage: full, residualMonths });
    expect(plain(r)).toBe('Il mercato ha reso +16.836 €: Vanguard All-World ne ha portati +16.569 €, MSCI World +2977 €; −1833 € non sono attribuibili a uno strumento.');
    const segment = (text: string) => r.find((seg) => seg.text.replace(/\u00a0/g, ' ') === text);
    expect(segment('+16.836 €')?.sign).toBe('positive');
    // The residual is a measurement, not a loss of anything: uncoloured, like its row in the tile.
    expect(segment('−1833 €')?.mono).toBe(true);
    expect(segment('−1833 €')?.sign).toBeUndefined();
  });

  it('reads a losing period with «tolto» and a losing instrument with «tolti», and drops a residual under a euro', () => {
    expect(plain(describeAttribution({ rows: [row('Vanguard All-World', -7275)], attributed: -7275, gain: -7275.4, unattributed: -0.4, coverage: full, residualMonths }))).toBe(
      'Il mercato ha tolto −7275 €: Vanguard All-World ne ha tolti −7275 €.'
    );
  });

  it('names the covered window when only part of the period has a breakdown', () => {
    const coverage = { measuredMonths: 44, attributedMonths: 10, firstAttributed: { year: 2025, month: 12 }, lastAttributed: { year: 2026, month: 9 } };
    expect(plain(describeAttribution({ rows: [row('Vanguard All-World', 20000)], attributed: 20000, gain: 21000, unattributed: 1000, coverage, residualMonths }))).toBe(
      'Il mercato ha reso +21.000 € nei 10 mesi con il dettaglio per strumento (da dicembre 2025): Vanguard All-World ne ha portati +20.000 €; +1000 € non sono attribuibili a uno strumento.'
    );
  });

  it('says «negli 8 mesi», as the hero does — the vowel-initial count (2026-10-14)', () => {
    // Seen red on 2026-10-14 with the window fixed on «nei» («nei 8 mesi con il dettaglio»).
    const coverage = { measuredMonths: 44, attributedMonths: 8, firstAttributed: { year: 2026, month: 2 }, lastAttributed: { year: 2026, month: 9 } };
    expect(plain(describeAttribution({ rows: [row('Vanguard All-World', 20000)], attributed: 20000, gain: 21000, unattributed: 1000, coverage, residualMonths }))).toContain(
      'negli 8 mesi con il dettaglio per strumento (da febbraio 2026)'
    );
    // The verdict's sentence prints the hero's label as resolved: «negli 8 mesi», never «nei 8 mesi».
    const eightMonths = buildPerformanceVerdict({ ...baseInput, period: 'YTD', numberOfMonths: 8, heroReturn: resolveHeroReturn(7.3, 8), benchmark: null });
    expect(plain(eightMonths.sentence)).toContain('negli 8 mesi');
  });

  it('reads the coverage for the Dettaglio: instruments, months, window and residual', () => {
    expect(plain(describeAttributionCoverage({ rows: [row('a', 1), row('b', 2), row('c', 3)], attributed: 6, gain: 8, unattributed: 2, coverage: full, residualMonths }))).toBe(
      '3 strumenti attribuiti su 9 mesi (da gennaio a settembre 2026); +2 € non attribuibili a uno strumento.'
    );
    expect(plain(describeAttributionCoverage({ rows: [row('a', 1)], attributed: 1, gain: 1, unattributed: 0.2, coverage: { ...full, measuredMonths: 12, attributedMonths: 1, firstAttributed: { year: 2026, month: 9 }, lastAttributed: { year: 2026, month: 9 } }, residualMonths }))).toBe(
      '1 strumento attribuito su 1 mese (settembre 2026) dei 12 misurati.'
    );
    expect(plain(describeAttributionCoverage({ rows: [], attributed: 0, gain: 0, unattributed: 0, coverage: { measuredMonths: 3, attributedMonths: 0, firstAttributed: null, lastAttributed: null }, residualMonths }))).toBe(
      'Nessun mese del periodo ha il dettaglio per strumento.'
    );
  });

  it('names the months the residual guard flagged — on the tile in brackets, in the Dettaglio with the figures', () => {
    const flagged = [
      { month: { year: 2026, month: 3 }, unattributed: -1850, share: 0.041 },
      { month: { year: 2026, month: 7 }, unattributed: 900, share: 0.025 },
    ];
    expect(plain(describeAttribution({ rows: [row('Vanguard All-World', 16569)], attributed: 16569, gain: 14736, unattributed: -1833, coverage: full, residualMonths: flagged }))).toBe(
      'Il mercato ha reso +14.736 €: Vanguard All-World ne ha portati +16.569 €; −1833 € non sono attribuibili a uno strumento (in marzo 2026 e luglio 2026 oltre il 2% della base).'
    );
    expect(plain(describeAttributionCoverage({ rows: [row('a', 1)], attributed: 1, gain: -949, unattributed: -950, coverage: full, residualMonths: flagged }))).toBe(
      '1 strumento attribuito su 9 mesi (da gennaio a settembre 2026); −950 € non attribuibili a uno strumento. In marzo 2026 (−1850 €, il 4% della base) e luglio 2026 (+900 €, il 3% della base) il non attribuito supera il 2% della base di inizio mese: qualcosa ha mosso il totale senza passare dal prezzo di uno strumento — un dividendo incassato, un saldo corretto a mano, una spesa pagata da un conto fuori dal tracciamento.'
    );
    // Beyond three months the list is cut and counted, never silently truncated.
    const four = [3, 5, 7, 8].map((month) => ({ month: { year: 2026, month }, unattributed: 300, share: 0.03 }));
    expect(plain(describeAttribution({ rows: [row('a', 1)], attributed: 1, gain: 1201, unattributed: 1200, coverage: full, residualMonths: four }))).toContain(
      '(in marzo 2026 e maggio 2026 e altri 2 mesi oltre il 2% della base)'
    );
    expect(plain(describeAttributionCoverage({ rows: [row('a', 1)], attributed: 1, gain: 1201, unattributed: 1200, coverage: full, residualMonths: four }))).toContain('e luglio 2026 (+300 €, il 3% della base) e altri 1 mesi il non attribuito');
  });

  it('says when nothing can be attributed, and when nothing moved', () => {
    expect(plain(describeAttribution({ rows: [], attributed: 0, gain: 0, unattributed: 0, coverage: { measuredMonths: 3, attributedMonths: 0, firstAttributed: null, lastAttributed: null }, residualMonths }))).toBe(
      'Nessun mese del periodo ha il dettaglio per strumento: l’attribuzione parte dagli snapshot che lo registrano.'
    );
    expect(plain(describeAttribution({ rows: [], attributed: 0, gain: 0, unattributed: 0, coverage: full, residualMonths }))).toBe('Il mercato ha chiuso in pari: nessuno strumento ha mosso il rendimento.');
  });
});

// ─── Dettaglio readings ───────────────────────────────────────────────────────

describe('describeReturnMetrics / describeDrawdownDetail / describeYields', () => {
  it('reads ROI and CAGR beside the TWR', () => {
    // The ROI names its denominator: a gain over the first month's capital is not the period's return.
    expect(plain(describeReturnMetrics({ roi: 9.8, cagr: 7.6, moneyWeightedReturn: 8.9 }))).toBe("ROI del 9,8% sul capitale iniziale e CAGR del 7,6%; il tuo timing ha reso l'8,9% (IRR).");
    expect(plain(describeReturnMetrics({ roi: null, cagr: null, moneyWeightedReturn: null }))).toBe('ROI, CAGR e IRR non sono calcolabili su questo periodo.');
    expect(plain(describeReturnMetrics({ roi: null, cagr: null, moneyWeightedReturn: 2.3 }))).toBe('Il tuo timing ha reso il 2,3% (IRR).');
  });

  it('never elides an article onto a minus: a negative value takes a direction word', () => {
    expect(plain(describeReturnMetrics({ roi: -8.1, cagr: -0.4, moneyWeightedReturn: -2.3 }))).toBe("ROI negativo dell'8,1% sul capitale iniziale e CAGR negativo dello 0,4%; il tuo timing ha perso il 2,3% (IRR).");
  });

  it('tells the drawdown story in months', () => {
    expect(plain(describeDrawdownDetail(drawdownRecovered))).toBe('Dal picco di febbraio 2026 alla valle di marzo 2026, poi 2 mesi di risalita fino a maggio 2026.');
    expect(plain(describeDrawdownDetail({ ...drawdownRecovered, recovery: { year: 2026, month: 4 }, monthsToRecover: 1 }))).toBe('Dal picco di febbraio 2026 alla valle di marzo 2026, poi 1 mese di risalita fino ad aprile 2026.');
    expect(plain(describeDrawdownDetail({ ...drawdownRecovered, recovery: null, monthsToRecover: null, durationMonths: 5 }))).toBe('Dal picco di febbraio 2026 alla valle di marzo 2026; il recupero non è ancora arrivato.');
    expect(plain(describeDrawdownDetail(null))).toBe('Il portafoglio non è mai sceso sotto un massimo nel periodo.');
  });

  it('reads the yields on cost and on price', () => {
    expect(plain(describeYields({ yocNet: 3.1, currentYieldNet: 2.6 }))).toBe('I dividendi rendono il 3,1% netto sul costo e il 2,6% sul prezzo di oggi.');
    expect(plain(describeYields({ yocNet: 18.2, currentYieldNet: 2.6 }))).toBe('I dividendi rendono il 18,2% netto sul costo e il 2,6% sul prezzo di oggi.');
    expect(plain(describeYields({ yocNet: 3.1, currentYieldNet: null }))).toBe('I dividendi rendono il 3,1% netto sul costo.');
    expect(plain(describeYields({ yocNet: null, currentYieldNet: 2.6 }))).toBe('I dividendi rendono il 2,6% netto sul prezzo di oggi; nessun costo medio per lo YOC.');
    expect(describeYields({ yocNet: null, currentYieldNet: null })).toBeNull();
  });
});

describe('describeReportAuthor', () => {
  it('names the requested model when it wrote the report, or before the stream says', () => {
    expect(describeReportAuthor('claude-sonnet-5-6', 'claude-sonnet-5-6')).toBe('claude-sonnet-5-6');
    expect(describeReportAuthor(null, 'claude-sonnet-5-6')).toBe('claude-sonnet-5-6');
  });

  it('names the fallback model, and why, when another model wrote it', () => {
    expect(describeReportAuthor('claude-sonnet-5', 'claude-sonnet-5-6')).toBe(
      'claude-sonnet-5 (claude-sonnet-5-6 aveva rifiutato la richiesta)',
    );
  });
});

describe('describeAnalysisBase', () => {
  it('names the window and what was paid into it', () => {
    expect(plain(describeAnalysisBase({ monthsMeasured: 31, netCashFlow: 18400 }))).toBe(
      '31 mesi di storico, con 18.400 € messi da parte nel periodo.',
    );
  });

  it('says the cashflow overspent when the savings went the other way', () => {
    expect(plain(describeAnalysisBase({ monthsMeasured: 12, netCashFlow: -5000 }))).toBe(
      '12 mesi di storico, con 5000 € spesi oltre le entrate nel periodo.',
    );
  });

  it('drops the contribution clause when nothing moved', () => {
    expect(plain(describeAnalysisBase({ monthsMeasured: 6, netCashFlow: 0 }))).toBe('6 mesi di storico.');
    expect(plain(describeAnalysisBase({ monthsMeasured: 6, netCashFlow: null }))).toBe('6 mesi di storico.');
  });

  it('agrees in number on a single month', () => {
    expect(plain(describeAnalysisBase({ monthsMeasured: 1, netCashFlow: null }))).toBe('1 mese di storico.');
  });
});

// ─── The closed rows' answers (landscape index, 2026-10-16) ──────────────────

/**
 * Each closed row's answer: one figure the strip, THE tile and the verdict's first sentence do not
 * print, or null where the row keeps its scope. Read as the index lays it out (segments trimmed,
 * one gap between them). Falsified on 2026-10-16, one at a time: the «batte tutti e» case went red
 * with the `compared > 1` guard dropped (one model read «batte tutti e 1»); the long-name case
 * with the `ANSWER_MAX_CHARS` guard removed; the no-coverage case with the `attributedMonths === 0`
 * branch dropped; the Plusvalenze null with the `state !== 'ready'` branch dropped.
 */
describe('describePerformanceClosedAnswers', () => {
  const answerText = (answer: Narrative | null | undefined) => (answer ? flat(answer.map((segment) => segment.text.trim()).join(' ')) : null);
  const row = (name: string, total: number) => ({ assetId: name, name, ticker: '', marketEffect: total, dividends: 0, total, isPensionFund: false, monthsAttributed: 9 });
  const full = { measuredMonths: 9, attributedMonths: 9, firstAttributed: { year: 2026, month: 1 }, lastAttributed: { year: 2026, month: 9 } };
  const model = (id: string, delta: number) => ({ id, name: id, annualized: 6, delta, lastMonth: { year: 2026, month: 9 } });
  const ranking: BenchmarkRanking = { rows: [model('a', -1), model('b', 1), model('c', 2), model('d', 0.5)], beaten: 3, tied: 0, measured: 4 };
  const input = {
    ranking,
    capitalEntered: { channels: [], total: 13200 } as CapitalEnteredSummary,
    attribution: { rows: [row('Bitcoin', 12400), row('Oro', -800)], attributed: 11600, gain: 12000, unattributed: 400, coverage: full, residualMonths: [] },
    lastChartPoint: { returns: 13100 },
    volatility: 12.4,
    consistency,
    realizedState: 'ready' as const,
    realizedSummary: { total: 3745, years: [{ year: 2025, amount: 3745 }] } as RealizedGainsSummary,
  };
  const answers = describePerformanceClosedAnswers(input);

  it('answers every row with its one figure', () => {
    expect(answerText(answers[PERFORMANCE_SECTION_IDS.benchmark])).toBe('batte 3 su 4');
    expect(answerText(answers[PERFORMANCE_SECTION_IDS.contributi])).toBe('entrati 13.200 €');
    expect(answerText(answers[PERFORMANCE_SECTION_IDS.attribuzione])).toBe('Bitcoin +12.400 €');
    expect(answerText(answers[PERFORMANCE_SECTION_IDS.capitale])).toBe('mercato +13.100 €');
    expect(answerText(answers[PERFORMANCE_SECTION_IDS.rischio])).toBe('volatilità 12,4%');
    expect(answerText(answers[PERFORMANCE_SECTION_IDS.consistenza])).toBe('peggiore −3,0%');
    expect(answerText(answers[PERFORMANCE_SECTION_IDS.plusvalenze])).toBe('totale +3745 €');
  });

  it('fits every answer in 22 characters and sets exactly one figure in mono', () => {
    for (const answer of Object.values(answers)) {
      expect(answerText(answer)!.length).toBeLessThanOrEqual(22);
      expect(answer!.filter((segment) => segment.mono)).toHaveLength(1);
    }
  });

  it('colours the gains and losses, never a flow, a volatility or a count', () => {
    const sign = (id: string) => answers[id]!.find((segment) => segment.mono)!.sign;
    expect(sign(PERFORMANCE_SECTION_IDS.attribuzione)).toBe('positive');
    expect(sign(PERFORMANCE_SECTION_IDS.capitale)).toBe('positive');
    expect(sign(PERFORMANCE_SECTION_IDS.consistenza)).toBe('negative');
    expect(sign(PERFORMANCE_SECTION_IDS.plusvalenze)).toBe('positive');
    expect(sign(PERFORMANCE_SECTION_IDS.contributi)).toBeUndefined();
    expect(sign(PERFORMANCE_SECTION_IDS.rischio)).toBeUndefined();
    expect(sign(PERFORMANCE_SECTION_IDS.benchmark)).toBeUndefined();
  });

  it('Benchmark: «tutti e N» when every model is beaten, a bare zero when none is, null with nothing compared', () => {
    const all = describePerformanceClosedAnswers({ ...input, ranking: { ...ranking, rows: [model('a', 1), model('b', 2)], beaten: 2 } });
    expect(answerText(all[PERFORMANCE_SECTION_IDS.benchmark])).toBe('batte tutti e 2');
    const one = describePerformanceClosedAnswers({ ...input, ranking: { ...ranking, rows: [model('a', 1)], beaten: 1 } });
    expect(answerText(one[PERFORMANCE_SECTION_IDS.benchmark])).toBe('batte 1 su 1');
    const none = describePerformanceClosedAnswers({ ...input, ranking: { ...ranking, rows: [model('a', -1), model('b', -2)], beaten: 0 } });
    expect(answerText(none[PERFORMANCE_SECTION_IDS.benchmark])).toBe('batte 0 su 2');
    const arriving = describePerformanceClosedAnswers({ ...input, ranking: { rows: [{ ...model('a', 0), annualized: null, delta: null }], beaten: 0, tied: 0, measured: 0 } });
    expect(arriving[PERFORMANCE_SECTION_IDS.benchmark]).toBeNull();
  });

  it('Contributi: «usciti» on a negative total, and a zero without sign', () => {
    const out = describePerformanceClosedAnswers({ ...input, capitalEntered: { channels: [], total: -2300 } });
    expect(answerText(out[PERFORMANCE_SECTION_IDS.contributi])).toBe('usciti 2300 €');
    const zero = describePerformanceClosedAnswers({ ...input, capitalEntered: { channels: [], total: 0 } });
    expect(answerText(zero[PERFORMANCE_SECTION_IDS.contributi])).toBe('entrati 0 €');
  });

  it('Da dove viene il rendimento: null on a name too long for the index, without coverage, without rows or without the row', () => {
    const long = describePerformanceClosedAnswers({ ...input, attribution: { ...input.attribution, rows: [row('Vanguard FTSE All-World', 16569)] } });
    expect(long[PERFORMANCE_SECTION_IDS.attribuzione]).toBeNull();
    const uncovered = describePerformanceClosedAnswers({ ...input, attribution: { ...input.attribution, coverage: { ...full, attributedMonths: 0 } } });
    expect(uncovered[PERFORMANCE_SECTION_IDS.attribuzione]).toBeNull();
    const empty = describePerformanceClosedAnswers({ ...input, attribution: { ...input.attribution, rows: [] } });
    expect(empty[PERFORMANCE_SECTION_IDS.attribuzione]).toBeNull();
    expect(describePerformanceClosedAnswers({ ...input, attribution: null })[PERFORMANCE_SECTION_IDS.attribuzione]).toBeNull();
  });

  it('Capitale e mercato: a loss signed and red, a printed zero bare, null without a chart', () => {
    const loss = describePerformanceClosedAnswers({ ...input, lastChartPoint: { returns: -2300 } })[PERFORMANCE_SECTION_IDS.capitale]!;
    expect(answerText(loss)).toBe('mercato −2300 €');
    expect(loss[1].sign).toBe('negative');
    const zero = describePerformanceClosedAnswers({ ...input, lastChartPoint: { returns: 0.4 } })[PERFORMANCE_SECTION_IDS.capitale]!;
    expect(answerText(zero)).toBe('mercato 0 €');
    expect(zero[1].sign).toBeUndefined();
    expect(describePerformanceClosedAnswers({ ...input, lastChartPoint: null })[PERFORMANCE_SECTION_IDS.capitale]).toBeNull();
  });

  it('Rischio and Consistenza: null when nothing is measured', () => {
    expect(describePerformanceClosedAnswers({ ...input, volatility: null })[PERFORMANCE_SECTION_IDS.rischio]).toBeNull();
    const nothing: ReturnConsistency = { positiveMonths: 0, totalMonths: 0, positiveShare: null, best: null, worst: null };
    expect(describePerformanceClosedAnswers({ ...input, consistency: nothing })[PERFORMANCE_SECTION_IDS.consistenza]).toBeNull();
  });

  it('Plusvalenze: null on a failed read or when there is nothing to show', () => {
    expect(describePerformanceClosedAnswers({ ...input, realizedState: 'failed' })[PERFORMANCE_SECTION_IDS.plusvalenze]).toBeNull();
    expect(describePerformanceClosedAnswers({ ...input, realizedState: 'absent' })[PERFORMANCE_SECTION_IDS.plusvalenze]).toBeNull();
    expect(describePerformanceClosedAnswers({ ...input, realizedSummary: null })[PERFORMANCE_SECTION_IDS.plusvalenze]).toBeNull();
  });
});

// The risk-free rate the ratios read (owner, 2026-12-07): the BTP of the period, the fixed value, the declared fallback.
import { describeRiskFreeBasis } from '@/lib/utils/performanceNarrative';

describe('describeRiskFreeBasis', () => {
  it('on the BTP: «BTP medio» at two decimals, the months not published counted in words', () => {
    const basis = describeRiskFreeBasis('btp10y', 0);
    expect(basis.asideLabel).toBe('BTP medio');
    expect(basis.asideDecimals).toBe(2);
    expect(basis.asideNote).toBeNull();
    expect(basis.method).toContain('il rendimento medio del BTP a 10 anni nei mesi misurati');
    expect(basis.carried).toBeNull();
    expect(describeRiskFreeBasis('btp10y', 1).carried).toBe("L'ultimo mese non è ancora pubblicato: vale l'ultimo rendimento noto.");
    expect(describeRiskFreeBasis('btp10y', 2).carried).toBe("Gli ultimi 2 mesi non sono ancora pubblicati: valgono l'ultimo rendimento noto.");
  });

  it('on the fallback: the fixed value, declared in the aside and in the method', () => {
    const basis = describeRiskFreeBasis('fallback', 3);
    expect(basis.asideLabel).toBe('RF');
    expect(basis.asideNote).toBe('BTP non letto');
    expect(basis.method).toMatch(/^Il rendimento del BTP non è stato letto/);
    expect(basis.carried).toBeNull();
  });

  it('on a fixed value, or with no source named: «RF» and no note', () => {
    for (const source of ['custom', undefined] as const) {
      const basis = describeRiskFreeBasis(source);
      expect(basis.asideLabel).toBe('RF');
      expect(basis.asideDecimals).toBe(1);
      expect(basis.asideNote).toBeNull();
      expect(basis.method).toBe('Sharpe e Sortino usano il tasso privo di rischio (RF) delle Impostazioni; il Sortino conta solo i mesi negativi.');
    }
  });
});
