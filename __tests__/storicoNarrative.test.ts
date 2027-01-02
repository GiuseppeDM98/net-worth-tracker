/**
 * Tests for lib/utils/storicoNarrative.ts — the words of Storico: the verdict answering «come
 * sono arrivato qui?» and the reading line of every tile. Same mocking as
 * patrimonioNarrative.test.ts: the module needs chartService's it-IT percentage formatter, whose
 * Firebase chain is mocked away. Every phrasing is pinned here; a missing input drops its clause.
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

import type { DoublingMilestone, DoublingTimeSummary } from '@/types/assets';
import { resolveCompositionSeries, type CompositionSeries } from '@/lib/utils/historyComposition';
import type { AssetClassHistoryPoint } from '@/lib/services/chartService';
import type { MonthAssetBreakdown } from '@/lib/utils/snapshotAssetBreakdown';
import { closedVerdictViolations, composeClosedVerdict } from '@/lib/utils/closedVerdict';
import { selectStoricoStrip, STORICO_SECTION_IDS, type DriverYear, type GrowthPace, type GrowthSummary, type MonthlyMoves } from '@/lib/utils/storicoSummary';
import {
  buildLaborOtherRows,
  OTHER_ROW_CAPTIONS,
  buildStoricoVerdict,
  describeStoricoClosedAnswers,
  describeComposition,
  describeDoublings,
  buildDriverLedger,
  reconcileRemainder,
  describeDriverRest,
  driverRestParts,
  DRIVER_METHOD_OTHER,
  DRIVER_MONTHLY_NO_BAR_NOTE,
  describeDrivers,
  describeEvolution,
  describeEvolutionAside,
  describeLabor,
  describeLaborTaxes,
  describeLaborWindow,
  describeOtherIncome,
  describeMonthBreakdown,
  describeMonthlyDrivers,
  describeNotes,
  describeMonthNoteLegend,
  describeMonthNoteRow,
  describePreviousMonthShort,
  describeEmptySelection,
  describeStoricoHeader,
  describeYearlyVariation,
  formatDurationLong,
  formatDurationShort,
  formatPeriodMonth,
  STORICO_REST_LABEL,
  type StoricoVerdictInput,
} from '@/lib/utils/storicoNarrative';
import { narrativeToText, splitVerdict, type Narrative } from '@/lib/utils/narrative';

// Intl 'it-IT' puts a no-break space before "€"; expectations are written as the screen prints them.
const plain = (narrative: Narrative | null) => (narrative ? narrativeToText(narrative).replace(/ /g, ' ') : null);

const GROWTH: GrowthSummary = {
  first: { year: 2019, month: 9, value: 74000 },
  latest: { year: 2026, month: 7, value: 248900 },
  snapshotCount: 83,
  monthsElapsed: 82,
  delta: 174900,
  growthPct: 236.35,
  cagr: 19.4,
};
const MOVES: MonthlyMoves = {
  best: { year: 2024, month: 3, value: 191240, delta: 9840 },
  worst: { year: 2020, month: 3, value: 73900, delta: -8300 },
  risingMonths: 68,
  measuredMonths: 82,
};
const PACE: GrowthPace = { trailingDelta: 34000, trailingPct: 15.8, trailingMonthly: 34000 / 12, lifetimeMonthly: 25600 / 12, verdict: 'accelerating' };
const FULL: StoricoVerdictInput = { growth: GROWTH, moves: MOVES, pace: PACE, lastDoubling: { year: 2022, month: 10 } };

describe('buildStoricoVerdict — headline and tone', () => {
  it('should call a faster last year accelerating', () => {
    const verdict = buildStoricoVerdict(FULL);
    expect(verdict.headline).toBe('Il patrimonio è cresciuto, e sta accelerando.');
    expect(verdict.tone).toBe('positive');
  });

  it('should call the steady, slowing and losing paces by name', () => {
    expect(buildStoricoVerdict({ ...FULL, pace: { ...PACE, verdict: 'steady' } }).headline).toBe('Il patrimonio cresce al ritmo di sempre.');
    expect(buildStoricoVerdict({ ...FULL, pace: { ...PACE, verdict: 'slowing' } }).headline).toBe('Il patrimonio è cresciuto, ma ha rallentato.');
    const losing = buildStoricoVerdict({ ...FULL, pace: { trailingDelta: -3200, trailingPct: -1.3, trailingMonthly: -3200 / 12, lifetimeMonthly: 2000, verdict: 'losing' } });
    expect(losing.headline).toBe("Il patrimonio è cresciuto, ma nell'ultimo anno ha perso.");
    expect(losing.tone).toBe('warning');
  });

  it('should state only the growth when the pace cannot be judged', () => {
    const verdict = buildStoricoVerdict({ ...FULL, pace: { trailingDelta: null, trailingPct: null, trailingMonthly: null, lifetimeMonthly: 2000, verdict: null } });
    expect(verdict.headline).toBe('Il patrimonio è cresciuto dal primo snapshot.');
    expect(verdict.tone).toBe('positive');
  });

  it('should say when the patrimonio is below its starting point, or exactly there', () => {
    const below = buildStoricoVerdict({ ...FULL, growth: { ...GROWTH, delta: -3000, growthPct: -4.05, cagr: null } });
    expect(below.headline).toBe('Il patrimonio è sotto il punto di partenza.');
    expect(below.tone).toBe('negative');
    const flat = buildStoricoVerdict({ ...FULL, growth: { ...GROWTH, delta: 0, growthPct: 0, cagr: 0 } });
    expect(flat.headline).toBe("Il patrimonio è dov'era al primo snapshot.");
    expect(flat.tone).toBe('neutral');
  });

  it('should open the history with a single snapshot, or with none', () => {
    const one = buildStoricoVerdict({
      growth: { ...GROWTH, latest: GROWTH.first, snapshotCount: 1, monthsElapsed: 0, delta: 0, growthPct: 0, cagr: null },
      moves: { best: null, worst: null, risingMonths: 0, measuredMonths: 0 },
      pace: { trailingDelta: null, trailingPct: null, trailingMonthly: null, lifetimeMonthly: null, verdict: null },
      lastDoubling: null,
    });
    expect(one.headline).toBe('Lo storico comincia da settembre 2019.');
    expect(one.tone).toBe('neutral');
    expect(plain(one.sentence)).toBe('Un solo snapshot (74.000 €): la crescita si misura dal secondo.');

    const none = buildStoricoVerdict({ growth: null, moves: { best: null, worst: null, risingMonths: 0, measuredMonths: 0 }, pace: { trailingDelta: null, trailingPct: null, trailingMonthly: null, lifetimeMonthly: null, verdict: null }, lastDoubling: null });
    expect(none.headline).toBe('Lo storico comincia con il primo snapshot.');
    expect(none.tone).toBe('neutral');
  });
});

describe('buildStoricoVerdict — the sentence', () => {
  it('should carry the growth, the CAGR named as wealth growth, the best month, the last doubling and the pace', () => {
    expect(plain(buildStoricoVerdict(FULL).sentence)).toBe(
      "Dal primo snapshot (settembre 2019) il patrimonio è cresciuto di 174.900 € (+236,4%, il 19,4% l'anno, versamenti inclusi). Il mese migliore è stato marzo 2024 (+9840 €), l'ultimo raddoppio ad ottobre 2022. Nell'ultimo anno è salito di 34.000 €, sopra la media di 25.600 € l'anno.",
    );
  });

  it('should colour the growth and the best month by sign and set the CAGR in mono', () => {
    const { sentence } = buildStoricoVerdict(FULL);
    const growthFigure = sentence.find((s) => s.text.replace(/ /g, ' ') === '174.900 €');
    expect(growthFigure).toMatchObject({ mono: true, sign: 'positive' });
    expect(sentence.find((s) => s.text === "19,4%")).toMatchObject({ mono: true });
    expect(sentence.find((s) => s.text === "19,4%")?.sign).toBeUndefined();
  });

  it('should elide the article before a vowel-initial CAGR', () => {
    expect(plain(buildStoricoVerdict({ ...FULL, growth: { ...GROWTH, cagr: 8.06 } }).sentence)).toContain("l'8,1% l'anno");
  });

  it('should drop the CAGR below a year and the best month or the doubling when absent', () => {
    const verdict = buildStoricoVerdict({
      growth: { ...GROWTH, first: { year: 2026, month: 1, value: 200000 }, monthsElapsed: 6, snapshotCount: 7, delta: 48900, growthPct: 24.45, cagr: null },
      moves: { best: null, worst: null, risingMonths: 0, measuredMonths: 0 },
      pace: { trailingDelta: null, trailingPct: null, trailingMonthly: null, lifetimeMonthly: 8150, verdict: null },
      lastDoubling: null,
    });
    expect(plain(verdict.sentence)).toBe('Dal primo snapshot (gennaio 2026) il patrimonio è cresciuto di 48.900 € (+24,5%).');
  });

  it('should keep the best month without a doubling, and the doubling without a best month', () => {
    expect(plain(buildStoricoVerdict({ ...FULL, lastDoubling: null, pace: { ...PACE, trailingDelta: null, trailingMonthly: null, verdict: null } }).sentence)).toBe(
      "Dal primo snapshot (settembre 2019) il patrimonio è cresciuto di 174.900 € (+236,4%, il 19,4% l'anno, versamenti inclusi). Il mese migliore è stato marzo 2024 (+9840 €).",
    );
    expect(plain(buildStoricoVerdict({ ...FULL, moves: { ...MOVES, best: null }, pace: { ...PACE, trailingDelta: null, trailingMonthly: null, verdict: null } }).sentence)).toBe(
      "Dal primo snapshot (settembre 2019) il patrimonio è cresciuto di 174.900 € (+236,4%, il 19,4% l'anno, versamenti inclusi). L'ultimo raddoppio ad ottobre 2022.",
    );
  });

  it('should say the last year without a comparison when the history is too short to judge it', () => {
    const verdict = buildStoricoVerdict({ ...FULL, pace: { trailingDelta: 12000, trailingPct: 6, trailingMonthly: 1000, lifetimeMonthly: 900, verdict: null } });
    expect(plain(verdict.sentence)).toContain("Nell'ultimo anno è salito di 12.000 €.");
    expect(plain(verdict.sentence)).not.toContain('media');
  });

  it('should compare against the average in the three judged paces', () => {
    expect(plain(buildStoricoVerdict({ ...FULL, pace: { ...PACE, verdict: 'steady' } }).sentence)).toContain("in linea con la media di 25.600 € l'anno.");
    expect(plain(buildStoricoVerdict({ ...FULL, pace: { ...PACE, verdict: 'slowing' } }).sentence)).toContain("sotto la media di 25.600 € l'anno.");
    expect(plain(buildStoricoVerdict({ ...FULL, pace: { trailingDelta: -3200, trailingPct: -1.3, trailingMonthly: -3200 / 12, lifetimeMonthly: 2000, verdict: 'losing' } }).sentence)).toContain("Nell'ultimo anno ha perso 3200 €.");
  });

  it('should not compare the last year against a negative lifetime average', () => {
    const verdict = buildStoricoVerdict({
      ...FULL,
      growth: { ...GROWTH, delta: -20000, growthPct: -20, cagr: -7.2 },
      pace: { trailingDelta: 20000, trailingPct: 33.3, trailingMonthly: 20000 / 12, lifetimeMonthly: -555.56, verdict: 'accelerating' },
      lastDoubling: null,
    });
    expect(verdict.headline).toBe('Il patrimonio è sotto il punto di partenza.');
    expect(plain(verdict.sentence)).toContain("Nell'ultimo anno è salito di 20.000 €.");
    expect(plain(verdict.sentence)).not.toContain('media');
  });

  it('should say «sceso» with a negative percentage when below the start', () => {
    const verdict = buildStoricoVerdict({ ...FULL, growth: { ...GROWTH, delta: -3000, growthPct: -4.05, cagr: -1.2 }, lastDoubling: null });
    expect(plain(verdict.sentence)).toContain('il patrimonio è sceso di 3000 € (−4,1%, −1,2% l\'anno, versamenti inclusi)');
    expect(verdict.sentence.find((s) => s.text.replace(/ /g, ' ') === '3000 €')).toMatchObject({ sign: 'negative' });
  });

  it('should drop the percentage when the first snapshot was not positive', () => {
    const verdict = buildStoricoVerdict({ ...FULL, growth: { ...GROWTH, growthPct: null, cagr: null }, moves: { ...MOVES, best: null }, lastDoubling: null, pace: { ...PACE, trailingDelta: null, trailingMonthly: null, verdict: null } });
    expect(plain(verdict.sentence)).toBe('Dal primo snapshot (settembre 2019) il patrimonio è cresciuto di 174.900 €.');
  });
});

describe('describeEvolution', () => {
  const JULY = { year: 2026, month: 7 };
  const ath = { peak: { year: 2026, month: 7, value: 248900 }, isAtHigh: true, gap: 0, gapPct: 0 };

  it('should name the record, the rising months and the worst month', () => {
    expect(plain(describeEvolution({ ath, moves: MOVES, currentMonth: JULY }))).toBe('Al massimo storico: 68 mesi su 82 in crescita, il peggiore marzo 2020 (−8300 €).');
  });

  it('should call the worst month «finora» only while it is running', () => {
    const running = { ...MOVES, worst: { ...MOVES.worst!, year: 2026, month: 7 } };
    expect(plain(describeEvolution({ ath, moves: running, currentMonth: JULY }))).toContain('il peggiore finora luglio 2026 (');
    expect(plain(describeEvolution({ ath, moves: running, currentMonth: { year: 2026, month: 8 } }))).toContain('il peggiore luglio 2026 (');
    // The same month of another year is over.
    expect(plain(describeEvolution({ ath, moves: running, currentMonth: { year: 2027, month: 7 } }))).toContain('il peggiore luglio 2026 (');
  });

  it('should measure the distance from an earlier peak', () => {
    const below = { peak: { year: 2026, month: 3, value: 251900 }, isAtHigh: false, gap: -3000, gapPct: -1.19 };
    expect(plain(describeEvolution({ ath: below, moves: MOVES, currentMonth: JULY }))).toBe('3000 € (1,2%) sotto il massimo di marzo 2026: 68 mesi su 82 in crescita, il peggiore marzo 2020 (−8300 €).');
  });

  it('should say when no month fell, and give no reading on a single snapshot', () => {
    expect(plain(describeEvolution({ ath, moves: { ...MOVES, worst: null, risingMonths: 5, measuredMonths: 5 }, currentMonth: JULY }))).toBe('Al massimo storico: 5 mesi su 5 in crescita, nessun mese in calo.');
    expect(describeEvolution({ ath, moves: { best: null, worst: null, risingMonths: 0, measuredMonths: 0 }, currentMonth: JULY })).toBeNull();
    expect(describeEvolution({ ath: null, moves: MOVES, currentMonth: JULY })).toBeNull();
  });
});

describe('describeDoublings', () => {
  const completed = (n: number, year: number, month: number, months: number, threshold?: number): DoublingMilestone => ({
    milestoneNumber: n,
    startValue: 74000,
    endValue: threshold ?? 149600,
    startDate: { year: 2019, month: 9 },
    endDate: { year, month },
    durationMonths: months,
    periodLabel: '09/19 - 10/22',
    isComplete: true,
    milestoneType: threshold ? 'threshold' : 'geometric',
    thresholdValue: threshold,
  });
  const inProgress = (n: number, pct: number, threshold?: number): DoublingMilestone => ({
    milestoneNumber: n,
    startValue: 149600,
    endValue: threshold ?? 299200,
    startDate: { year: 2022, month: 10 },
    endDate: { year: 2026, month: 7 },
    durationMonths: 45,
    periodLabel: '10/22 - 07/26 - In corso',
    isComplete: false,
    progressPercentage: pct,
    milestoneType: threshold ? 'threshold' : 'geometric',
    thresholdValue: threshold,
  });
  const summary = (milestones: DoublingMilestone[], current: DoublingMilestone | null): DoublingTimeSummary => ({
    milestones,
    fastestDoubling: milestones[0] ?? null,
    averageMonths: milestones.length ? milestones.reduce((s, m) => s + m.durationMonths, 0) / milestones.length : null,
    totalDoublings: milestones.length,
    currentDoublingInProgress: current,
  });
  const projection = { target: 299200, remaining: 50300, monthlyPace: 2833, monthsToTarget: 18, eta: { year: 2028, month: 1 } };

  it('should count the doublings, date the last one and project the next at the last year\'s pace', () => {
    expect(plain(describeDoublings({ summary: summary([completed(1, 2022, 10, 37)], inProgress(2, 66.4)), mode: 'geometric', projection }))).toBe(
      "Raddoppiato una volta, ad ottobre 2022 in 3 anni e 1 mese; il prossimo raddoppio è al 66% e al ritmo dell'ultimo anno arriva a gennaio 2028.",
    );
    expect(plain(describeDoublings({ summary: summary([completed(1, 2021, 8, 23), completed(2, 2024, 11, 39)], inProgress(3, 17.5)), mode: 'geometric', projection }))).toContain(
      "Raddoppiato 2 volte, l'ultima a novembre 2024 in 3 anni e 3 mesi;",
    );
  });

  it('should drop the projection clause without a projection, and the progress without a milestone in progress', () => {
    expect(plain(describeDoublings({ summary: summary([completed(1, 2022, 10, 37)], inProgress(2, 66.4)), mode: 'geometric', projection: null }))).toBe(
      'Raddoppiato una volta, ad ottobre 2022 in 3 anni e 1 mese; il prossimo raddoppio è al 66%.',
    );
    expect(plain(describeDoublings({ summary: summary([completed(1, 2022, 10, 37)], null), mode: 'geometric', projection: null }))).toBe(
      'Raddoppiato una volta, ad ottobre 2022 in 3 anni e 1 mese.',
    );
  });

  it('should not print a negative progress: below the start the sentence says so', () => {
    expect(plain(describeDoublings({ summary: summary([completed(1, 2022, 10, 37)], inProgress(2, -10)), mode: 'geometric', projection: null }))).toBe(
      'Raddoppiato una volta, ad ottobre 2022 in 3 anni e 1 mese; il prossimo raddoppio è sotto il punto di partenza.',
    );
    expect(plain(describeDoublings({ summary: summary([], inProgress(1, 0)), mode: 'geometric', projection: null }))).toBe('Nessun raddoppio ancora: il primo non è ancora iniziato.');
    // The article follows the printed percentage: «all'8%», «al 66%».
    expect(plain(describeDoublings({ summary: summary([], inProgress(1, 8.2)), mode: 'geometric', projection: null }))).toBe("Nessun raddoppio ancora: il primo è all'8%.");
  });

  it('should say when no doubling is done yet', () => {
    expect(plain(describeDoublings({ summary: summary([], inProgress(1, 45)), mode: 'geometric', projection }))).toBe(
      "Nessun raddoppio ancora: il primo è al 45% e al ritmo dell'ultimo anno arriva a gennaio 2028.",
    );
    expect(plain(describeDoublings({ summary: summary([], null), mode: 'geometric', projection: null }))).toBe('Nessun raddoppio ancora.');
  });

  it('should speak of thresholds in the other mode, naming the amounts', () => {
    const s = summary([completed(1, 2021, 3, 18, 100000), completed(2, 2025, 2, 47, 200000)], inProgress(3, 16, 500000));
    expect(plain(describeDoublings({ summary: s, mode: 'threshold', projection: { ...projection, target: 500000 } }))).toBe(
      "Superati 2 traguardi, l'ultimo (200.000 €) a febbraio 2025 in 3 anni e 11 mesi; il prossimo (500.000 €) è al 16% e al ritmo dell'ultimo anno arriva a gennaio 2028.",
    );
    expect(plain(describeDoublings({ summary: summary([completed(1, 2021, 3, 18, 100000)], null), mode: 'threshold', projection: null }))).toBe(
      'Superato un traguardo (100.000 €) a marzo 2021 in 1 anno e 6 mesi.',
    );
    expect(plain(describeDoublings({ summary: summary([], null), mode: 'threshold', projection: null }))).toBe('Nessun traguardo ancora.');
  });
});

describe('describeComposition', () => {
  const series = (breakdown: CompositionSeries['breakdown']): CompositionSeries => ({ bands: [], rows: [], breakdown, latestTotalEur: 248900, latestPeriodLabel: 'Luglio 2026' });
  const ASSET_CLASS = series([
    { key: 'equity', label: 'Azioni', colorIndex: 0, valueEur: 141900, sharePct: 57.0, deltaPp: 2.4 },
    { key: 'bonds', label: 'Obbligazioni', colorIndex: 1, valueEur: 42300, sharePct: 17.0, deltaPp: -1.1 },
    { key: 'cash', label: 'Liquidità', colorIndex: 4, valueEur: 28600, sharePct: 11.5, deltaPp: -1.8 },
    { key: 'pension', label: 'Previdenza', colorIndex: 8, valueEur: 18700, sharePct: 7.5, deltaPp: 0.6 },
  ]);

  it('should name the two largest classes and the pension band', () => {
    expect(plain(describeComposition(ASSET_CLASS, 'assetClass'))).toBe('Le azioni pesano il 57,0% del patrimonio (+2,4 pp in un anno) e le obbligazioni il 17,0%; la Previdenza è il 7,5%.');
  });

  it('should drop the drift without a year-earlier month and the pension clause without a fund', () => {
    const noDrift = series([
      { key: 'realestate', label: 'Immobili', colorIndex: 3, valueEur: 180000, sharePct: 60, deltaPp: null },
      { key: 'cash', label: 'Liquidità', colorIndex: 4, valueEur: 120000, sharePct: 40, deltaPp: null },
    ]);
    expect(plain(describeComposition(noDrift, 'assetClass'))).toBe('Gli immobili pesano il 60,0% del patrimonio e la liquidità il 40,0%.');
  });

  it('should handle one band, a pension band among the largest two, and no data', () => {
    expect(plain(describeComposition(series([{ key: 'equity', label: 'Azioni', colorIndex: 0, valueEur: 100, sharePct: 100, deltaPp: 0 }]), 'assetClass'))).toBe('Le azioni pesano il 100,0% del patrimonio (0,0 pp in un anno).');
    const pensionSecond = series([
      { key: 'equity', label: 'Azioni', colorIndex: 0, valueEur: 60, sharePct: 60, deltaPp: null },
      { key: 'pension', label: 'Previdenza', colorIndex: 8, valueEur: 40, sharePct: 40, deltaPp: null },
    ]);
    expect(plain(describeComposition(pensionSecond, 'assetClass'))).toBe('Le azioni pesano il 60,0% del patrimonio e la Previdenza il 40,0%.');
    expect(describeComposition(series([]), 'assetClass')).toBeNull();
  });

  it('should read the liquidity cut as liquid versus illiquid, naming a residual', () => {
    const liquidity = series([
      { key: 'liquid', label: 'Liquido', colorIndex: 0, valueEur: 177200, sharePct: 71.2, deltaPp: 1.2 },
      { key: 'illiquid', label: 'Illiquido', colorIndex: 2, valueEur: 71700, sharePct: 28.8, deltaPp: -1.2 },
    ]);
    expect(plain(describeComposition(liquidity, 'liquidity'))).toBe('Il 71,2% del patrimonio è liquido (+1,2 pp in un anno), il 28,8% illiquido.');
    const withResidual = series([
      { key: 'liquid', label: 'Liquido', colorIndex: 0, valueEur: 80, sharePct: 80, deltaPp: null },
      { key: 'illiquid', label: 'Illiquido', colorIndex: 2, valueEur: 18, sharePct: 18, deltaPp: null },
      { key: 'residual', label: 'Non attribuito', colorIndex: null, valueEur: 2, sharePct: 2, deltaPp: null },
    ]);
    expect(plain(describeComposition(withResidual, 'liquidity'))).toBe("L'80,0% del patrimonio è liquido, il 18,0% illiquido; il 2,0% non è attribuito.");
  });
});

describe('describeDrivers', () => {
  const row = (year: string, netSavings: number, market: number, growthPct: number | null = null) => ({ year, netSavings, market, taxes: 0, debtRepaid: 0, pensionContributions: 0, other: 0, otherProperties: 0, otherPension: 0, otherHoldings: 0, otherAccounts: 0, isMarketMeasured: true, netWorthGrowth: netSavings + market, growthPct, latest: { year: Number(year), month: 12 } });

  it("should split the year's growth between the two engines, the heavier first, with the growth in percent and no share", () => {
    expect(plain(describeDrivers({ row: { ...row('2026', 14100, 7300), latest: { year: 2026, month: 8 } }, isRunning: true }))).toBe('Da gennaio ad agosto 2026 il patrimonio è cresciuto di 21.400 €: 14.100 € dal risparmio e 7300 € dal mercato.');
    expect(plain(describeDrivers({ row: row('2025', 23678, 21288, 18.2), isRunning: false }))).toBe('Nel 2025 il patrimonio è cresciuto di 44.966 € (+18,2%): 23.678 € dal risparmio e 21.288 € dal mercato.');
    // The market leads when it weighs more; a tie keeps the savings first.
    expect(plain(describeDrivers({ row: row('2025', 6900, 22800), isRunning: false }))).toBe('Nel 2025 il patrimonio è cresciuto di 29.700 €: 22.800 € dal mercato e 6900 € dal risparmio.');
    expect(plain(describeDrivers({ row: row('2025', 5000, 5000), isRunning: false }))).toContain('5000 € dal risparmio e 5000 € dal mercato.');
  });

  it('should name the window a running year is measured on (The Same-Basis Rule)', () => {
    expect(plain(describeDrivers({ row: { ...row('2026', 14100, 7300), baseline: { year: 2026, month: 3 }, latest: { year: 2026, month: 7 } }, isRunning: true }))).toBe('Da aprile a luglio 2026 il patrimonio è cresciuto di 21.400 €: 14.100 € dal risparmio e 7300 € dal mercato.');
    expect(plain(describeDrivers({ row: { ...row('2026', 14100, 7300), baseline: { year: 2025, month: 12 }, latest: { year: 2026, month: 8 } }, isRunning: true }))).toContain('Da gennaio ad agosto 2026');
    expect(plain(describeDrivers({ row: { ...row('2026', 1400, 730), baseline: { year: 2026, month: 7 }, latest: { year: 2026, month: 8 } }, isRunning: true }))).toContain('Ad agosto 2026 il patrimonio');
  });

  it('should blame a negative market or negative savings in words, never as a share', () => {
    expect(plain(describeDrivers({ row: row('2024', 12000, -1000, 5.5), isRunning: false }))).toBe('Nel 2024 il patrimonio è cresciuto di 11.000 € (+5,5%): 12.000 € dal risparmio, mentre il mercato ha tolto 1000 €.');
    expect(plain(describeDrivers({ row: row('2024', -3000, 7200), isRunning: false }))).toBe('Nel 2024 il patrimonio è cresciuto di 4200 €: 7200 € dal mercato, ma hai speso 3000 € più di quanto hai incassato.');
    expect(plain(describeDrivers({ row: row('2022', 9000, -14000), isRunning: false }))).toBe('Nel 2022 il patrimonio è sceso di 5000 €: 9000 € dal risparmio, mentre il mercato ha tolto 14.000 €.');
    expect(plain(describeDrivers({ row: row('2022', -3000, -2000), isRunning: false }))).toBe('Nel 2022 il patrimonio è sceso di 5000 €: il mercato ha tolto 2000 € e hai speso 3000 € più di quanto hai incassato.');
  });

  it('should give no reading without a year', () => {
    expect(describeDrivers(null)).toBeNull();
  });

  it('should close on the rest as ONE netted flow, so the sentence adds up without listing the parts', () => {
    // A running year of nine months (owner, 2026-09-19): 5000 + 20.000 + 8010 = 33.010 over a 33.009 growth, a euro of rounding.
    const year = { ...row('2026', 5000, 20000, 12.5), baseline: { year: 2025, month: 12 }, latest: { year: 2026, month: 9 }, taxes: 4000, debtRepaid: 5000, pensionContributions: 10, other: 7000, otherProperties: 0, otherPension: 0, otherHoldings: 0, otherAccounts: 7000, netWorthGrowth: 33009 };
    expect(plain(describeDrivers({ row: year, isRunning: true }))).toBe(
      'Da gennaio a settembre 2026 il patrimonio è cresciuto di 33.009 € (+12,5%): 20.000 € dal mercato e 5000 € dal risparmio. Il resto, voce per voce qui sotto, vale +8010 €.',
    );
    // The net mixes a loss with flows: signed, never coloured.
    const net = describeDriverRest(year).find((s) => s.mono);
    expect(net?.text.replace(/\s/g, ' ')).toBe('+8010 €');
    expect(net?.sign).toBeUndefined();
    expect(plain(describeDriverRest({ ...year, taxes: 5000, pensionContributions: 0, other: 0, otherAccounts: 0 }))).toBe(' Il resto, voce per voce qui sotto, si compensa.');
  });

  it('should name a single part, the tax as a loss and a flow uncoloured', () => {
    const year = { ...row('2026', 5000, 20000), netWorthGrowth: 21000, taxes: 4000 };
    expect(plain(describeDriverRest(year))).toBe(' Il resto: −4000 € di tasse stimate sulle vendite.');
    expect(describeDriverRest(year).find((s) => s.mono)).toMatchObject({ sign: 'negative' });
    const mortgage = describeDriverRest({ ...year, taxes: 0, debtRepaid: 5000 });
    expect(plain(mortgage)).toBe(' Il resto: +5000 € di mutuo rimborsato.');
    expect(mortgage.find((s) => s.mono)?.sign).toBeUndefined();
  });

  it('should leave an immaterial «altre variazioni» unsaid, and say nothing when only the engines moved', () => {
    const year = { ...row('2026', 5000, 20000), netWorthGrowth: 25050, other: 50, otherAccounts: 50 };
    expect(plain(describeDriverRest(year))).toBe('');
    expect(plain(describeDriverRest({ ...year, other: 1400, otherAccounts: 1400 }))).toBe(' Il resto: +1400 € di saldi dei conti.');
    expect(plain(describeDriverRest({ ...year, other: 0, otherAccounts: 0 }))).toBe('');
  });
});

describe('buildDriverLedger', () => {
  const year = { netSavings: 5000, market: 20000, taxes: 4000, debtRepaid: 5000, pensionContributions: 10, other: 6999, otherProperties: 0, otherPension: 0, otherHoldings: 0, otherAccounts: 6999, netWorthGrowth: 33009 };

  it('should list every part with its sign and close on the growth the rows add up to', () => {
    const rows = buildDriverLedger(year);
    expect(rows.map((r) => r.key)).toEqual(['savings', 'market', 'taxes', 'debtRepaid', 'pensionContributions', 'otherAccounts', 'total']);
    const total = rows.at(-1)!;
    expect(rows.slice(0, -1).reduce((sum, r) => sum + r.value, 0)).toBe(total.value);
    // The tax is a magnitude in the model and a loss in the ledger.
    expect(rows.find((r) => r.key === 'taxes')).toMatchObject({ value: -4000, kind: 'loss' });
    expect(rows.find((r) => r.key === 'debtRepaid')?.kind).toBe('flow');
    expect(rows.find((r) => r.key === 'market')?.kind).toBe('market');
  });

  it('should add up to the euro on the PRINTED figures, the rounding landing in the remainder', () => {
    // Each part rounds up by half a euro: rounded one by one they would overshoot the total by two.
    const rows = buildDriverLedger({ netSavings: 1000.5, market: 2000.5, taxes: 0, debtRepaid: 300.5, pensionContributions: 0, other: 99.5, otherProperties: 0, otherPension: 0, otherHoldings: 0, otherAccounts: 99.5, netWorthGrowth: 3401 });
    const total = rows.at(-1)!;
    expect(total.value).toBe(3401);
    expect(rows.slice(0, -1).reduce((sum, r) => sum + r.value, 0)).toBe(3401);
    expect(rows.find((r) => r.key === 'otherAccounts')?.value).toBe(98);
    expect(rows.every((r) => Number.isInteger(r.value))).toBe(true);
  });

  it('should hand the same remainder to any list that closes on a printed total', () => {
    // «Lavoro e investimenti»: the remainder is taken against the ROUNDED rows (990), not the raw ones (989).
    expect(reconcileRemainder(50000.4, [10000.4, 8000.4, 30000.3, -4000.2, 5000.3, 10.4])).toBe(990);
    expect(reconcileRemainder(1200, [700, 500])).toBe(0);
  });

  it('should always print the two engines and drop any other part printed as zero', () => {
    const rows = buildDriverLedger({ netSavings: 1200, market: 0, taxes: 0.3, debtRepaid: 0, pensionContributions: 0, other: -0.3, otherProperties: 0, otherPension: 0, otherHoldings: 0, otherAccounts: -0.3, netWorthGrowth: 1200 });
    expect(rows.map((r) => r.key)).toEqual(['savings', 'market', 'total']);
  });
});

describe('«altre» named by its three parts (2026-11-12)', () => {
  const base = { netSavings: 1000, market: 2000, taxes: 0, debtRepaid: 0, pensionContributions: 0, other: 0, otherProperties: 0, otherPension: 0, otherHoldings: 0, otherAccounts: 0, netWorthGrowth: 3000 };

  // L1
  it('should print one row per non-zero part, in the table\'s order after the pension contributions, none for a zero part', () => {
    const all = buildDriverLedger({ ...base, pensionContributions: 50, other: 700, otherProperties: 0, otherPension: 100, otherHoldings: 200, otherAccounts: 400, netWorthGrowth: 3750 });
    expect(all.map((r) => r.key)).toEqual(['savings', 'market', 'pensionContributions', 'otherPension', 'otherHoldings', 'otherAccounts', 'total']);
    expect(all.filter((r) => r.key.startsWith('other')).map((r) => [r.label, r.value, r.kind])).toEqual([
      ['Fondo pensione non tracciato', 100, 'flow'],
      ['Quantità fuori dal registro', 200, 'flow'],
      ['Saldi dei conti', 400, 'flow'],
    ]);
    const onlyHoldings = buildDriverLedger({ ...base, other: 200, otherHoldings: 200, netWorthGrowth: 3200 });
    expect(onlyHoldings.map((r) => r.key)).toEqual(['savings', 'market', 'otherHoldings', 'total']);
  });

  // L2
  it('should add up to the euro with parts of 0,4: the drift lands on «Saldi dei conti»', () => {
    const rows = buildDriverLedger({ ...base, other: 1.2, otherProperties: 0, otherPension: 0.4, otherHoldings: 0.4, otherAccounts: 0.4, netWorthGrowth: 3001.2 });
    expect(rows.slice(0, -1).reduce((sum, r) => sum + r.value, 0)).toBe(rows.at(-1)!.value);
    expect(rows.find((r) => r.key === 'otherAccounts')?.value).toBe(1);
  });

  // L1b
  it('should name every cause of the rest by the ledger\'s label, never «altre variazioni» (2026-12-16)', () => {
    const month = { ...base, netWorthGrowth: 4000 };
    expect(plain(describeDriverRest({ ...month, other: 400, otherAccounts: 400 }))).toBe(' Il resto: +400 € di saldi dei conti.');
    expect(plain(describeDriverRest({ ...month, other: 400, otherProperties: 0, otherPension: 400 }))).toBe(' Il resto: +400 € di fondo pensione non tracciato.');
    expect(plain(describeDriverRest({ ...month, other: 400, otherHoldings: 400 }))).toBe(' Il resto: +400 € di quantità fuori dal registro.');
    expect(plain(describeDriverRest({ ...month, other: 400, otherProperties: 0, otherPension: 200, otherAccounts: 200 }))).toBe(' Il resto: +200 € di fondo pensione non tracciato e +200 € di saldi dei conti.');
    expect(plain(describeDriverRest({ ...month, other: 400, otherProperties: 0, otherPension: 100, otherHoldings: 100, otherAccounts: 200 }))).toBe(
      ' Il resto: +100 € di fondo pensione non tracciato, +100 € di quantità fuori dal registro e +200 € di saldi dei conti.',
    );
    // Two causes that cancel out are still two facts; three immaterial ones are none.
    expect(plain(describeDriverRest({ ...month, other: 0, otherProperties: 3000, otherPension: 0, otherAccounts: -3000 }))).toBe(' Il resto: +3000 € di valore degli immobili e −3000 € di saldi dei conti.');
    expect(plain(describeDriverRest({ ...month, other: 60, otherProperties: 20, otherPension: 20, otherAccounts: 20 }))).toBe('');
  });

  it('should list the hover\'s parts with the ledger\'s words, a zero dropped', () => {
    const parts = driverRestParts({ ...base, taxes: 30, debtRepaid: 20, pensionContributions: 10, other: 0, otherProperties: 40, otherPension: 5, otherHoldings: 200, otherAccounts: -245 });
    expect(parts.map((p) => [p.label, p.value, p.isLoss])).toEqual([
      ['tasse', -30, true],
      ['mutuo', 20, false],
      ['fondo pensione', 10, false],
      ['immobili', 40, false],
      ['fondo non tracciato', 5, false],
      ['fuori registro', 200, false],
      ['saldi dei conti', -245, false],
    ]);
    expect(driverRestParts({ ...base, otherHoldings: 0.4 })).toEqual([]);
  });

  it('should explain each part in one sentence', () => {
    expect(DRIVER_METHOD_OTHER.map((entry) => entry.term)).toEqual(['Valore degli immobili', 'Fondo pensione non tracciato', 'Quantità fuori dal registro', 'Saldi dei conti']);
    expect(DRIVER_METHOD_OTHER.every((entry) => entry.text.length > 0)).toBe(true);
  });

  // Falsified on 2026-11-14 by restoring «e altre variazioni» in the note: it named a row the month's tooltip no longer prints.
  it('should name in the Dettaglio note the parts the month tooltip prints, never «altre variazioni»', () => {
    expect(DRIVER_MONTHLY_NO_BAR_NOTE).not.toMatch(/altre variazioni/i);
    for (const label of ['Mutuo rimborsato', 'versamenti al fondo pensione', 'valore degli immobili', 'fondo pensione non tracciato', 'quantità fuori dal registro', 'saldi dei conti']) {
      expect(DRIVER_MONTHLY_NO_BAR_NOTE).toContain(label);
    }
  });
});

describe('describeMonthBreakdown', () => {
  const breakdown = {
    month: { key: '2026-7', year: 2026, month: 7, label: 'Luglio 2026' },
    previous: { key: '2026-6', year: 2026, month: 6, label: 'Giugno 2026' },
    total: 248900,
    owned: 298900,
    entryCount: 11,
    debtCount: 1,
    rows: [],
    change: { delta: 4800, priceEffect: 4930, quantityEffect: -130 },
    departed: [],
  };

  it('should state the month\'s value and attribute the change to prices and quantities', () => {
    expect(plain(describeMonthBreakdown(breakdown))).toBe('A luglio 2026 il portafoglio valeva 248.900 € su 11 voci e 1 debito: +4800 € su giugno, di cui +4930 € dai prezzi e −130 € dalle quantità (acquisti, vendite e versamenti).');
    // A flow is neither a gain nor a loss: the quantity effect carries its sign in the text, never a colour.
    const quantity = describeMonthBreakdown(breakdown)!.find((s) => s.text.replace(/\u00a0/g, ' ') === '−130 €');
    expect(quantity).toMatchObject({ mono: true });
    expect(quantity?.sign).toBeUndefined();
    // A printed zero has neither sign nor colour.
    const zero = describeMonthBreakdown({ ...breakdown, change: { delta: 4930, priceEffect: 4930, quantityEffect: 0 } })!;
    expect(plain(zero)).toContain('e 0 € dalle quantità');
    expect(plain(describeMonthBreakdown({ ...breakdown, change: { delta: 4930.2, priceEffect: 4930.4, quantityEffect: -0.2 } }))).toContain('e 0 € dalle quantità');
  });

  it('should name the previous month with its year when it differs, and use «ad» before a vowel', () => {
    const b = { ...breakdown, month: { key: '2026-1', year: 2026, month: 1, label: 'Gennaio 2026' }, previous: { key: '2025-12', year: 2025, month: 12, label: 'Dicembre 2025' } };
    expect(plain(describeMonthBreakdown(b))).toContain('A gennaio 2026 il portafoglio valeva 248.900 € su 11 voci e 1 debito: +4800 € su dicembre 2025,');
    const aug = { ...breakdown, month: { key: '2026-8', year: 2026, month: 8, label: 'Agosto 2026' } };
    expect(plain(describeMonthBreakdown(aug))).toContain('Ad agosto 2026 il portafoglio');
  });

  it('should name the previous month for the Δ column and read an absent selection', () => {
    expect(describePreviousMonthShort(breakdown)).toBe('giu');
    expect(describePreviousMonthShort({ ...breakdown, previous: { key: '2025-12', year: 2025, month: 12, label: 'Dicembre 2025' } })).toBe('dic 2025');
    expect(describePreviousMonthShort({ ...breakdown, previous: null })).toBeNull();
    expect(describePreviousMonthShort(null)).toBeNull();
    expect(plain(describeEmptySelection({ year: 2026, month: 8 }))).toBe("Nessuno degli strumenti selezionati è presente ad agosto 2026; l'andamento qui sotto li segue negli altri mesi.");
  });

  it('should say it is the first month with a breakdown when nothing precedes it', () => {
    expect(plain(describeMonthBreakdown({ ...breakdown, previous: null, change: null, entryCount: 1, debtCount: 0 }))).toBe('A luglio 2026 il portafoglio valeva 248.900 € su 1 voce; è il primo mese con il dettaglio.');
    expect(describeMonthBreakdown(null)).toBeNull();
  });
});

describe('Dettaglio readings', () => {
  it('should name the best closed year and the running one', () => {
    const rows = [
      { year: '2024', variation: 29600, variationPercentage: 17.6 },
      { year: '2025', variation: 29700, variationPercentage: 15.0 },
      { year: '2026', variation: 21400, variationPercentage: 9.4 },
    ];
    expect(plain(describeYearlyVariation(rows, 2026))).toBe("Il 2025 è stato l'anno migliore (+29.700 €, +15,0%); il 2026 è a +21.400 € da gennaio.");
    expect(plain(describeYearlyVariation(rows.slice(0, 2), 2026))).toBe("Il 2025 è stato l'anno migliore (+29.700 €, +15,0%).");
    expect(plain(describeYearlyVariation(rows.slice(2), 2026))).toBe('Il 2026 è a +21.400 € da gennaio.');
    expect(plain(describeYearlyVariation([{ ...rows[2], baseline: { year: 2026, month: 3 } }], 2026))).toBe('Il 2026 è a +21.400 € da aprile.');
    expect(plain(describeYearlyVariation([{ year: '2024', variation: 5000, variationPercentage: null }], 2026))).toBe("Il 2024 è stato l'anno migliore (+5000 €).");
    expect(plain(describeYearlyVariation([{ year: '2024', variation: -2000, variationPercentage: -1.5 }], 2026))).toBe('Nessun anno chiuso in crescita; il peggiore è stato il 2024 (−2000 €).');
    expect(describeYearlyVariation([], 2026)).toBeNull();
  });

  it('should count the months with savings and the months the market took from', () => {
    const rows = [
      { year: 2026, month: 1, netSavings: 2200, market: 1100 },
      { year: 2026, month: 2, netSavings: 1900, market: -1400 },
      { year: 2026, month: 3, netSavings: 0, market: 2600 },
      { year: 2026, month: 4, netSavings: 2100, market: -800 },
    ];
    expect(plain(describeMonthlyDrivers(rows))).toBe('Hai risparmiato in 3 mesi su 4; il mercato ha tolto in 2 mesi, al massimo −1400 € a febbraio 2026.');
    expect(plain(describeMonthlyDrivers(rows.map((r) => ({ ...r, netSavings: 100, market: 5 }))))).toBe('Il risparmio non è mai mancato (4 mesi su 4); il mercato non ha mai tolto.');
    expect(describeMonthlyDrivers([])).toBeNull();
  });

  const LABOR = {
    startYear: 2025,
    since: { year: 2025, month: 1 },
    until: { year: 2026, month: 6 },
    totalLaborIncome: 78400,
    totalSavedFromWork: 36900,
    totalExpensesSum: -41500,
    otherIncome: 6500,
    otherIncomeByCategory: [
      { categoryId: 'd', name: 'Dividendi', amount: 4100 },
      { categoryId: 'a', name: 'Affitti', amount: 2400 },
    ],
    netWorthGrowth: 57600,
    totalInvestmentGrowthGross: 14200,
    totalInvestmentGrowthNet: 11900,
    saleTaxes: 0,
    debtRepaid: 0,
    pensionContributions: 0,
    otherProperties: 0,
    otherPension: 0,
    otherHoldings: 0,
    otherChanges: 0,
    coverage: 78400 / 41500,
  };

  it('should split the recap\'s rest under the Driver\'s names, its rows still adding up to the growth', () => {
    const metrics = { ...LABOR, netWorthGrowth: 60400.4, otherProperties: 3000, otherPension: 0.3, otherHoldings: -500, otherChanges: 2800.4 };
    const rows = buildLaborOtherRows(metrics);
    expect(rows.map((r) => [r.label, r.value])).toEqual([
      ['Valore degli immobili', 3000],
      ['Quantità fuori dal registro', -500],
      ['Saldi dei conti', 300],
    ]);
    expect(rows.every((r) => OTHER_ROW_CAPTIONS[r.key])).toBe(true);
    expect(metrics.totalSavedFromWork + metrics.otherIncome + metrics.totalInvestmentGrowthGross + rows.reduce((sum, r) => sum + r.value, 0)).toBe(60400);
    expect(buildLaborOtherRows(LABOR)).toEqual([]);
  });

  it('should lead the labor recap with the coverage, then the two amounts and the market', () => {
    expect(plain(describeLabor(LABOR))).toBe('Da gennaio 2025 a giugno 2026 il lavoro ha coperto il 189% delle spese: 78.400 € guadagnati lavorando contro 41.500 € spesi; il mercato ha aggiunto 14.200 €.');
    expect(plain(describeLabor({ ...LABOR, totalInvestmentGrowthGross: -3000, totalInvestmentGrowthNet: -3000 }))).toBe('Da gennaio 2025 a giugno 2026 il lavoro ha coperto il 189% delle spese: 78.400 € guadagnati lavorando contro 41.500 € spesi; il mercato ha tolto 3000 €.');
    // No ratio without both sides: the sentence names what is missing instead.
    expect(plain(describeLabor({ ...LABOR, totalExpensesSum: 0, totalSavedFromWork: 78400, coverage: null }))).toBe('Da gennaio 2025 a giugno 2026 hai guadagnato 78.400 € lavorando e non risulta nessuna spesa; il mercato ha aggiunto 14.200 €.');
    expect(plain(describeLabor({ ...LABOR, totalLaborIncome: 0, totalSavedFromWork: -41500, coverage: null }))).toBe('Da gennaio 2025 a giugno 2026 non risulta reddito nelle categorie «reddito da lavoro» e hai speso 41.500 €; il mercato ha aggiunto 14.200 €.');
  });

  it('should name the recap window by its months, the closing month always said', () => {
    expect(describeLaborWindow(LABOR)).toBe('Da gennaio 2025 a giugno 2026');
    expect(describeLaborWindow({ since: { year: 2026, month: 1 }, until: { year: 2026, month: 8 } })).toBe('Da gennaio ad agosto 2026');
    expect(describeLaborWindow({ since: { year: 2026, month: 8 }, until: { year: 2026, month: 8 } })).toBe('Ad agosto 2026');
  });

  it('should caption the other income by category, three named, and say when there is none', () => {
    // A caption is a plain string, so the no-break space before € is flattened here, as `plain` does for a Narrative.
    const flat = (text: string) => text.replace(/ /g, ' ');
    expect(flat(describeOtherIncome(LABOR.otherIncomeByCategory))).toBe('Dividendi 4100 € · Affitti 2400 €');
    const five = ['A', 'B', 'C', 'D', 'E'].map((name, i) => ({ categoryId: name, name, amount: 500 - i }));
    expect(flat(describeOtherIncome(five))).toBe('A 500 € · B 499 € · C 498 € e altre 2');
    expect(flat(describeOtherIncome(five.slice(0, 4)))).toBe("A 500 € · B 499 € · C 498 € e un'altra");
    // A category below zero (a bond's accrued interest paid) keeps its minus: it is subtracted from the figure above.
    expect(flat(describeOtherIncome([{ categoryId: 'a', name: 'Affitti', amount: 2400 }, { categoryId: 'b', name: 'Cedole', amount: -510 }]))).toBe('Affitti 2400 € · Cedole −510 €');
    expect(describeOtherIncome([])).toBe('nessuna entrata fuori dalle categorie «reddito da lavoro»');
  });

  it('should put the estimated taxes in a footer sentence, and none when nothing is estimated', () => {
    expect(plain(describeLaborTaxes(LABOR))).toBe('Al netto di 2300 € di tasse stimate sulle plusvalenze latenti, il mercato vale +11.900 €.');
    // Taxes are estimated on every latent gain, so a positive gross can be a negative net: the minus is in the figure.
    expect(plain(describeLaborTaxes({ totalInvestmentGrowthGross: 1200, totalInvestmentGrowthNet: -300 }))).toBe('Al netto di 1500 € di tasse stimate sulle plusvalenze latenti, il mercato vale −300 €.');
    expect(describeLaborTaxes({ totalInvestmentGrowthGross: 1200, totalInvestmentGrowthNet: 1200 })).toBeNull();
  });

  it('should count the notes', () => {
    expect(plain(describeNotes(4, 83, { year: 2025, month: 2 }))).toBe("4 note su 83 rilevazioni; l'ultima a febbraio 2025.");
    expect(plain(describeNotes(1, 83, { year: 2024, month: 3 }))).toBe('Una nota su 83 rilevazioni, a marzo 2024.');
    expect(plain(describeNotes(0, 83, null))).toBe('Nessuna nota: segna qui un evento che spiega un salto del grafico.');
  });
});

describe('the app notes on Storico', () => {
  const view = (origin: 'ai' | 'app', accented: boolean) => ({ origin, accented });

  it('should count the app notes beside the user ones', () => {
    expect(plain(describeNotes(0, 83, null, 0))).toBe('Nessuna nota: segna qui un evento che spiega un salto del grafico.');
    expect(plain(describeNotes(0, 83, null, 1))).toBe("Nessuna nota tua; una nota dell'app su 83 rilevazioni.");
    expect(plain(describeNotes(0, 83, null, 3))).toBe("Nessuna nota tua; 3 note dell'app su 83 rilevazioni.");
    expect(plain(describeNotes(4, 83, { year: 2025, month: 2 }, 2))).toBe("4 note su 83 rilevazioni; l'ultima a febbraio 2025. L'app ne ha scritte 2.");
    expect(plain(describeNotes(1, 83, { year: 2024, month: 3 }, 1))).toBe("Una nota su 83 rilevazioni, a marzo 2024. L'app ne ha scritta una.");
  });

  it('should claim no ratio when a noted month has no snapshot', () => {
    expect(plain(describeNotes(0, 2, null, 1, false))).toBe("Nessuna nota tua; l'app ne ha scritta una.");
    expect(plain(describeNotes(0, 2, null, 3, false))).toBe("Nessuna nota tua; l'app ne ha scritte 3.");
  });

  it('should give one legend entry per ink of ring', () => {
    expect(describeMonthNoteLegend([])).toEqual([]);
    expect(describeMonthNoteLegend([view('ai', true)])).toEqual([{ label: "nota dell'AI", accented: true }]);
    expect(describeMonthNoteLegend([view('ai', true), view('ai', false)])).toEqual([{ label: "nota dell'AI", accented: true }, { label: 'nota riscritta', accented: false }]);
    expect(describeMonthNoteLegend([view('app', false), view('ai', false)])).toEqual([{ label: "nota dell'app", accented: false }]);
  });

  it('should name a row by the note origin and its headline', () => {
    expect(describeMonthNoteRow({ origin: 'ai', period: 'Novembre 2024', headline: 'Titolo.' })).toBe("Nota dell'AI su novembre 2024: Titolo.");
  });
});

describe('formatting helpers', () => {
  it('should spell durations in years and months', () => {
    expect(formatDurationLong(37)).toBe('3 anni e 1 mese');
    expect(formatDurationLong(12)).toBe('1 anno');
    expect(formatDurationLong(24)).toBe('2 anni');
    expect(formatDurationLong(5)).toBe('5 mesi');
    expect(formatDurationLong(1)).toBe('1 mese');
    expect(formatDurationLong(18)).toBe('1 anno e 6 mesi');
    expect(formatDurationLong(0)).toBe('meno di un mese');
    expect(formatDurationShort(37)).toBe('3a 1m');
    expect(formatDurationShort(24)).toBe('2a');
    expect(formatDurationShort(5)).toBe('5m');
  });

  it('should print a period month in Italian and the header window', () => {
    expect(formatPeriodMonth({ year: 2022, month: 10 })).toBe('ottobre 2022');
    expect(describeStoricoHeader(GROWTH)).toBe('dal set 2019 · 83 rilevazioni');
    expect(describeStoricoHeader({ ...GROWTH, snapshotCount: 1 })).toBe('set 2019 · 1 rilevazione');
    expect(describeStoricoHeader(null)).toBeUndefined();
    expect(describeEvolutionAside(GROWTH)).toBe('set 2019 → lug 2026');
  });
});

describe('buildStoricoVerdict without a snapshot', () => {
  it('should say how the first snapshot arrives in plain words, never naming the cron', () => {
    const verdict = buildStoricoVerdict({ growth: null, moves: { best: null, worst: null, risingMonths: 0, measuredMonths: 0 }, pace: { verdict: null, trailingDelta: null, trailingPct: null, trailingMonthly: null, lifetimeMonthly: null }, lastDoubling: null });
    expect(plain(verdict.sentence)).toContain('ne viene salvato uno da solo ogni sera');
    expect(plain(verdict.sentence)).not.toMatch(/cron/i);
  });
});

/**
 * The phone's cut of the verdict (2026-10-14; The Binding-Clause Rule). Seen red: the cut moved before
 * the parenthesis with `binding` dropped from «versamenti inclusi» (the base of the rate went behind
 * «Il perché»). On 2026-12-24 the cut moved to the parenthesis' full stop: seen red with the best
 * month pushed before `leadLength` again.
 */
describe('buildStoricoVerdict — the phone composition', () => {
  const NO_PACE: GrowthPace = { trailingDelta: null, trailingPct: null, trailingMonthly: null, lifetimeMonthly: 2000, verdict: null };

  it('should close the lead on the growth and its rate, the milestones and the last year behind «Il perché»', () => {
    const verdict = buildStoricoVerdict(FULL);
    const split = splitVerdict(verdict);
    expect(plain(split.lead)).toBe("Dal primo snapshot (settembre 2019) il patrimonio è cresciuto di 174.900 € (+236,4%, il 19,4% l'anno, versamenti inclusi).");
    expect(plain(split.rest)).toBe(
      " Il mese migliore è stato marzo 2024 (+9840 €), l'ultimo raddoppio ad ottobre 2022. Nell'ultimo anno è salito di 34.000 €, sopra la media di 25.600 € l'anno.",
    );
    expect(split.restLabel).toBe("il mese migliore, l'ultimo raddoppio e l'ultimo anno");
  });

  // Seen red on 2026-12-24 with `cut` returned without `cutOnlyWhenLong`.
  it('should leave a paragraph of at most 160 characters whole, its label ready for the strip', () => {
    const young: StoricoVerdictInput = {
      growth: { ...GROWTH, first: { year: 2026, month: 2, value: 200000 }, monthsElapsed: 5, snapshotCount: 6, delta: 48900, growthPct: 24.45, cagr: null },
      moves: MOVES,
      pace: NO_PACE,
      lastDoubling: null,
    };
    const verdict = buildStoricoVerdict(young);
    expect(plain(verdict.sentence)).toBe('Dal primo snapshot (febbraio 2026) il patrimonio è cresciuto di 48.900 € (+24,5%). Il mese migliore è stato marzo 2024 (+9840 €).');
    expect(verdict.leadLength).toBeUndefined();
    expect(verdict.titleOnlyRestLabel).toBe('la crescita e il mese migliore');
    const strip = selectStoricoStrip({ pace: young.pace, featured: null, ledger: [], window: null });
    expect(composeClosedVerdict(verdict, strip)).toBe(verdict);
    expect(closedVerdictViolations(verdict, strip)).toEqual([]);
  });

  // Seen red on 2026-12-24 with the short paragraph left whole here too: «Ultimi 12 mesi» opened nothing.
  it('should keep the last year behind «Il perché» however short, because a strip cell opens it', () => {
    const falling = buildStoricoVerdict({
      growth: { ...GROWTH, delta: -8000, growthPct: -10.8, cagr: -1.6 },
      moves: { ...MOVES, best: null },
      pace: { trailingDelta: -3200, trailingPct: -4.6, trailingMonthly: -3200 / 12, lifetimeMonthly: -98, verdict: 'losing' },
      lastDoubling: null,
    });
    expect(narrativeToText(falling.sentence).length).toBeLessThanOrEqual(160);
    expect(plain(splitVerdict(falling).rest)).toBe(" Nell'ultimo anno ha perso 3200 €.");
  });

  it('should open the rest on what there is: a doubling alone, the last year alone, or nothing', () => {
    const noBest = { ...MOVES, best: null };
    const doubling = splitVerdict(buildStoricoVerdict({ ...FULL, moves: noBest }));
    expect(plain(doubling.rest)).toMatch(/^ L'ultimo raddoppio ad ottobre 2022\. Nell'ultimo anno/);
    expect(doubling.restLabel).toBe("l'ultimo raddoppio e l'ultimo anno");
    const paceOnly = splitVerdict(buildStoricoVerdict({ ...FULL, moves: noBest, lastDoubling: null }));
    expect(plain(paceOnly.rest)).toMatch(/^ Nell'ultimo anno/);
    expect(paceOnly.restLabel).toBe(STORICO_REST_LABEL);
    const nothing = buildStoricoVerdict({ ...FULL, moves: noBest, lastDoubling: null, pace: NO_PACE });
    expect(nothing.leadLength).toBeUndefined();
    expect(nothing.titleOnlyRestLabel).toBe('la crescita');
  });

  it('should respect the closed contract with its strip on every history of two snapshots or more', () => {
    const closed = (input: StoricoVerdictInput) => {
      const strip = selectStoricoStrip({ pace: input.pace, featured: { row: { year: '2026' }, isRunning: true }, ledger: [{ key: 'savings', value: 6000 }], window: 'gen–lug' });
      const verdict = buildStoricoVerdict(input);
      const model = composeClosedVerdict(verdict, strip);
      expect(closedVerdictViolations(model, strip)).toEqual([]);
      return { verdict, model };
    };
    const noPercent = { ...GROWTH, growthPct: null, cagr: null };
    for (const input of [
      FULL,
      { ...FULL, pace: NO_PACE },
      { ...FULL, moves: { ...MOVES, best: null }, lastDoubling: null, pace: NO_PACE },
      { ...FULL, growth: { ...GROWTH, delta: -3000, growthPct: -4.05, cagr: -1.2 }, lastDoubling: null },
      { ...FULL, growth: { ...GROWTH, delta: 0, growthPct: 0, cagr: 0 } },
      { ...FULL, growth: noPercent },
    ]) {
      const { verdict, model } = closed(input);
      expect(model).toBe(verdict);
    }
    // Without a percentage the growth may be the «Ultimi 12 mesi» cell: the title alone, the growth named first.
    const repeated = closed({ ...FULL, growth: { ...noPercent, delta: 34000 } }).model;
    expect(repeated).toMatchObject({ leadLength: 0, restLabel: "la crescita, il mese migliore, l'ultimo raddoppio e l'ultimo anno" });
  });

  it('should mark «versamenti inclusi» binding, so no cut can leave it behind', () => {
    const verdict = buildStoricoVerdict(FULL);
    expect(verdict.sentence.find((segment) => segment.text.includes('versamenti inclusi'))?.binding).toBe(true);
    // A cut placed before it is cancelled: the whole paragraph stays.
    const early = splitVerdict({ ...verdict, leadLength: 1 });
    expect(early.rest).toEqual([]);
  });

  it('should cut a verdict without the last year before its milestones', () => {
    const verdict = buildStoricoVerdict({ ...FULL, pace: NO_PACE });
    const growthSentence = verdict.sentence.findIndex((segment) => segment.text === '.') + 1;
    expect(verdict.leadLength).toBe(growthSentence);
    expect(verdict.restLabel).toBe("il mese migliore e l'ultimo raddoppio");
  });
});

// ─── The closed rows' answers (landscape index, 2026-10-16) ──────────────────

/**
 * Each closed row's answer: one figure the strip, THE tile and the verdict's first sentence do not
 * print, or null where the row keeps its scope. Read as the index lays it out (segments trimmed,
 * one gap between them). Composizione is read through `resolveCompositionSeries`, the function the
 * tile draws from. Falsified on 2026-10-16, one at a time: the «all'11%» case went red with the
 * elided article left in the words («raddoppio all' 11%»); the zero-progress null with the
 * `pct <= 0` branch dropped; the first-month null of Valore with the `change` check dropped; the
 * Driver's bare zero with the `isPrintedZero` branch dropped (a «0 €» coloured as a gain).
 */
describe('describeStoricoClosedAnswers', () => {
  // Joined as the index draws it: a gap between segments, none after an elided article.
  const answerText = (answer: Narrative | null | undefined) => (answer ? answer.map((segment) => segment.text.trim()).join(' ').replace(/' /g, "'").replace(/[  ]/g, ' ') : null);
  const point = (year: number, month: number, realestate: number, equity: number) => ({
    date: `${String(month).padStart(2, '0')}/${String(year).slice(2)}`,
    month,
    year,
    totalNetWorth: realestate + equity,
    byClass: { equity, bonds: 0, crypto: 0, realestate, cash: 0, commodity: 0, trendFollowing: 0, carry: 0 } as AssetClassHistoryPoint['byClass'],
    pension: 0,
    pensionSource: 'none',
  }) as AssetClassHistoryPoint;
  const assetClassHistory = [point(2026, 8, 250000, 40000), point(2026, 9, 250000, 50000)];
  const liquidityHistory = assetClassHistory.map((p) => ({ date: p.date, month: p.month, year: p.year, totalNetWorth: p.totalNetWorth, liquidNetWorth: p.byClass.equity, illiquidNetWorth: p.byClass.realestate }));
  const inProgress = (pct: number): DoublingMilestone => ({
    milestoneNumber: 2,
    startValue: 150000,
    endValue: 300000,
    startDate: { year: 2022, month: 10 },
    endDate: { year: 2026, month: 9 },
    durationMonths: 47,
    periodLabel: '10/22 - 09/26 - In corso',
    isComplete: false,
    progressPercentage: pct,
    milestoneType: 'geometric',
  });
  const doublings = (pct: number | null, mode: 'geometric' | 'threshold' = 'geometric') => ({
    summary: { milestones: [], fastestDoubling: null, averageMonths: null, totalDoublings: 0, currentDoublingInProgress: pct === null ? null : inProgress(pct) } as DoublingTimeSummary,
    mode,
  });
  const driverRow = (market: number) =>
    ({ year: '2026', netSavings: 12000, market, taxes: 0, debtRepaid: 0, pensionContributions: 0, other: 0, otherProperties: 0, otherPension: 0, otherHoldings: 0, otherAccounts: 0, isMarketMeasured: true, netWorthGrowth: 12000 + market, growthPct: null, latest: { year: 2026, month: 9 } }) as DriverYear;
  const breakdown = {
    month: { key: '2026-9', year: 2026, month: 9, label: 'Settembre 2026' },
    previous: { key: '2026-8', year: 2026, month: 8, label: 'Agosto 2026' },
    total: 300000,
    owned: 0,
    entryCount: 6,
    debtCount: 0,
    rows: [],
    change: { delta: 660, priceEffect: 700, quantityEffect: -40 },
    departed: [],
  } as MonthAssetBreakdown;
  const input = {
    composition: resolveCompositionSeries('assetClass', { assetClassHistory, liquidityHistory }),
    doublings: doublings(66),
    featuredDriverYear: { row: driverRow(3600), isRunning: true },
    breakdown,
  };
  const answers = describeStoricoClosedAnswers(input);

  it('answers every row with its one figure', () => {
    expect(answerText(answers[STORICO_SECTION_IDS.composizione])).toBe('Immobili 83,3%');
    expect(answerText(answers[STORICO_SECTION_IDS.raddoppi])).toBe('raddoppio al 66%');
    expect(answerText(answers[STORICO_SECTION_IDS.driver])).toBe('mercato +3600 €');
    expect(answerText(answers[STORICO_SECTION_IDS.valore])).toBe('su ago +660 €');
  });

  it('fits every answer in 22 characters and sets exactly one figure in mono', () => {
    for (const answer of Object.values(answers)) {
      expect(answerText(answer)!.length).toBeLessThanOrEqual(22);
      expect(answer!.filter((segment) => segment.mono)).toHaveLength(1);
    }
    // The worst case of Valore: a previous month in another year and a six-figure change.
    const worst = describeStoricoClosedAnswers({
      ...input,
      breakdown: { ...breakdown, month: { key: '2026-1', year: 2026, month: 1, label: 'Gennaio 2026' }, previous: { key: '2025-12', year: 2025, month: 12, label: 'Dicembre 2025' }, change: { delta: -123456, priceEffect: -123456, quantityEffect: 0 } },
    });
    expect(answerText(worst[STORICO_SECTION_IDS.valore])).toBe('su dic 2025 −123.456 €');
    expect(answerText(worst[STORICO_SECTION_IDS.valore])!.length).toBeLessThanOrEqual(22);
  });

  it('Composizione: the asset-class cut, from the same series the tile draws; null with no history', () => {
    // The tile's other cut, through the same function: what its list shows under «Liquidità».
    expect(resolveCompositionSeries('liquidity', { assetClassHistory, liquidityHistory }).breakdown[0].label).toBe('Illiquido');
    const empty = describeStoricoClosedAnswers({ ...input, composition: resolveCompositionSeries('assetClass', { assetClassHistory: [], liquidityHistory: [] }) });
    expect(empty[STORICO_SECTION_IDS.composizione]).toBeNull();
  });

  it('Raddoppi: the elided article stays with the figure, the mode names the noun, null without progress', () => {
    const elided = describeStoricoClosedAnswers({ ...input, doublings: doublings(11) })[STORICO_SECTION_IDS.raddoppi]!;
    expect(answerText(elided)).toBe("raddoppio all'11%");
    expect(elided.slice(1)).toMatchObject([{ text: "all'" }, { text: "11%", mono: true }]);
    expect(answerText(describeStoricoClosedAnswers({ ...input, doublings: doublings(13, 'threshold') })[STORICO_SECTION_IDS.raddoppi])).toBe('traguardo al 13%');
    expect(describeStoricoClosedAnswers({ ...input, doublings: doublings(0.4) })[STORICO_SECTION_IDS.raddoppi]).toBeNull();
    expect(describeStoricoClosedAnswers({ ...input, doublings: doublings(-5) })[STORICO_SECTION_IDS.raddoppi]).toBeNull();
    expect(describeStoricoClosedAnswers({ ...input, doublings: doublings(null) })[STORICO_SECTION_IDS.raddoppi]).toBeNull();
  });

  it('Driver: the market coloured by its sign, a printed zero bare, null without a featured year', () => {
    expect(answers[STORICO_SECTION_IDS.driver]![1].sign).toBe('positive');
    const loss = describeStoricoClosedAnswers({ ...input, featuredDriverYear: { row: driverRow(-2400), isRunning: true } })[STORICO_SECTION_IDS.driver]!;
    expect(answerText(loss)).toBe('mercato −2400 €');
    expect(loss[1].sign).toBe('negative');
    const zero = describeStoricoClosedAnswers({ ...input, featuredDriverYear: { row: driverRow(0.3), isRunning: true } })[STORICO_SECTION_IDS.driver]!;
    expect(answerText(zero)).toBe('mercato 0 €');
    expect(zero[1].sign).toBeUndefined();
    expect(describeStoricoClosedAnswers({ ...input, featuredDriverYear: null })[STORICO_SECTION_IDS.driver]).toBeNull();
  });

  it('Valore per strumento: null on the first month with the breakdown and without one', () => {
    expect(describeStoricoClosedAnswers({ ...input, breakdown: { ...breakdown, change: null } })[STORICO_SECTION_IDS.valore]).toBeNull();
    expect(describeStoricoClosedAnswers({ ...input, breakdown: null })[STORICO_SECTION_IDS.valore]).toBeNull();
  });
});
