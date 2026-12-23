/**
 * Tests for lib/utils/budgetNarrative.ts — the words of Cashflow › Budget: the verdict that
 * answers «sto rispettando il budget?» and the reading line of every tile. Pure; chartService's
 * Firebase chain is mocked exactly like __tests__/cashflowNarrative.test.ts does. Expectations
 * are written the way the screen prints them (nbsp flattened, four-digit amounts ungrouped).
 *
 * The yearly review card's sentences (2026-12-16) were seen RED with `gone` and `exists` swapped (redone
 * 2026-12-17); the invites' two sentences (2026-12-17) with their bodies swapped.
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
import { closedVerdictViolations, composeClosedVerdict } from '@/lib/utils/closedVerdict';
import type { BudgetAlert, BudgetItem, BudgetRiskSummary } from '@/types/budget';
import { OVERALL_BUDGET_KEY, type BudgetAllocationValidation } from '@/lib/utils/budgetUtils';
import { BUDGET_SECTION_IDS, selectBudgetStrip, type AnnualBudgetSummary, type CeilingSummary, type IncomeTargetSummary, type SpendingHistory } from '@/lib/utils/budgetSummary';
import {
  buildBudgetVerdict,
  describeAlerts,
  describeAlertsAside,
  describeAlertsFooter,
  describeAlertRowCaption,
  describeAllocation,
  describeAnnualAside,
  describeAnnualBudgets,
  describeBudgetBindingLine,
  describeBudgetCounts,
  describeCeiling,
  describeCeilingAside,
  describeCeilingSetting,
  describeBudgetAmountRefusal,
  describeBudgetClosedAnswers,
  describeBudgetClosedAsides,
  describeBudgetDeleteConsequence,
  describeBudgetDuplicateRefusal,
  describeBudgetItemCopy,
  describeBudgetReviewCeiling,
  describeBudgetReviewClosing,
  describeBudgetReviewMove,
  describeBudgetReviewNewReason,
  describeBudgetReviewReason,
  describeBudgetReviewRefusal,
  describeBudgetReviewTooEarly,
  describeBudgetReviewVerdict,
  describeBudgetReviewWritten,
  describeBudgetReviewInvite,
  describeBudgetReviewEmailLine,
  describeDailyCaption,
  describeHistory,
  describeOverCaption,
  describeProjectionCaption,
  describeRemainingCaption,
  describeIncomeTargets,
  describeRisk,
  dayRef,
} from '@/lib/utils/budgetNarrative';
import { buildBudgetReview, type BudgetReview, type BudgetReviewProposal } from '@/lib/utils/budgetReview';
import { budgetItem as reviewItem, flat as flatYear, payoff as payoffRow, reviewYear, type ReviewCategorySpec, type ReviewYearSpec } from './fixtures/budgetReviewYear';

const plain =(n: Narrative | null) => (n ? narrativeToText(n).replace(/ /g, ' ') : null);

const NOW = new Date(2026, 7, 22, 12);

function ceiling(overrides: Partial<CeilingSummary> = {}): CeilingSummary {
  return {
    ceiling: 4000,
    spent: 2910,
    spentToDate: 2910,
    scheduled: 0,
    usedPct: 72.75,
    spentToDatePct: 72.75,
    calendarPct: (22 / 31) * 100,
    calendar: { dayOfMonth: 22, daysInMonth: 31, daysLeft: 9, canForecast: true },
    projection: 4100.45,
    remaining: 1090,
    dailyAllowance: 1090 / 9,
    exceeded: false,
    overBy: 0,
    crossedOn: null,
    projectedCrossingDay: null,
    dailyPace: 2910 / 22,
    sustainablePace: 4000 / 31,
    ...overrides,
  };
}

function risk(overrides: Partial<BudgetRiskSummary> = {}): BudgetRiskSummary {
  return {
    atRisk: [
      { key: 'r', label: 'Ristoranti', projectedTotal: 373, budgetAmount: 300, overBy: 73 },
      { key: 't', label: 'Trasporti', projectedTotal: 437, budgetAmount: 400, overBy: 37 },
      { key: 'a', label: 'Alimentari', projectedTotal: 634, budgetAmount: 600, overBy: 34 },
    ],
    evaluated: 12,
    canForecast: true,
    ...overrides,
  };
}

/** 2910 € booked on the 22nd, 1200 € in the calendar: only the calendar crosses the 4000 €, on the 28th. */
const CROSSED_BY_CALENDAR = ceiling({ spent: 4110, spentToDate: 2910, scheduled: 1200, usedPct: 102.75, exceeded: true, overBy: 110, crossedOn: 28, projection: 5300 });

/** A September on the 14th: 650 € booked, 1300 € still dated after today, under the ceiling. */
const SEPTEMBER = ceiling({
  ceiling: 3000,
  spent: 1950,
  spentToDate: 650,
  scheduled: 1300,
  usedPct: 65,
  spentToDatePct: 21.67,
  calendarPct: (14 / 30) * 100,
  calendar: { dayOfMonth: 14, daysInMonth: 30, daysLeft: 16, canForecast: true },
  projection: 2693,
  remaining: 1050,
  dailyAllowance: 1050 / 16,
  dailyPace: 650 / 14,
  sustainablePace: 100,
});

describe('buildBudgetVerdict', () => {
  it('warns when the pace lands over the ceiling, naming the days left and the overrun', () => {
    const v = buildBudgetVerdict({ ceiling: ceiling(), risk: risk(), hasItems: true, now: NOW });
    expect(v.headline).toBe('Agosto rischia di sforare il tetto.');
    expect(v.tone).toBe('warning');
    expect(plain(v.sentence)).toBe(
      'A 9 giorni dalla fine del mese hai speso il 73% del tetto (2910 € su 4000 €): al ritmo attuale chiudi a 4100 €, 100 € oltre.',
    );
  });

  it('holds when the pace stays under the ceiling', () => {
    const v = buildBudgetVerdict({ ceiling: ceiling({ spent: 2480, spentToDate: 2480, usedPct: 62, projection: 3494.5, remaining: 1520 }), risk: risk({ atRisk: [] }), hasItems: true, now: NOW });
    expect(v.headline).toBe('Il budget di agosto tiene.');
    expect(v.tone).toBe('positive');
    expect(plain(v.sentence)).toBe(
      'A 9 giorni dalla fine del mese hai speso il 62% del tetto (2480 € su 4000 €): al ritmo attuale chiudi a 3495 €, 505 € sotto.',
    );
  });

  it('states an exceeded ceiling as a fact — the day it happened first — and the projection after it', () => {
    const over = ceiling({ spent: 4180, spentToDate: 4180, usedPct: 104.5, projection: 5890, remaining: 0, exceeded: true, overBy: 180, crossedOn: 13 });
    const v = buildBudgetVerdict({ ceiling: over, risk: risk(), hasItems: true, now: NOW });
    expect(v.headline).toBe('Ad agosto hai superato il tetto.');
    expect(v.tone).toBe('negative');
    expect(plain(v.sentence)).toBe(
      'Lo hai superato il 13; a 9 giorni dalla fine del mese hai speso 4180 € su 4000 €, 180 € oltre, e al ritmo attuale chiudi a 5890 €.',
    );
    const today = buildBudgetVerdict({ ceiling: { ...over, crossedOn: 22 }, risk: risk(), hasItems: true, now: NOW });
    expect(plain(today.sentence)).toMatch(/^Lo hai superato oggi; /);
  });

  it('a crossing that only the scheduled rows produce is in the future tense', () => {
    const v = buildBudgetVerdict({ ceiling: CROSSED_BY_CALENDAR, risk: risk(), hasItems: true, now: NOW });
    expect(v.headline).toBe('Ad agosto supererai il tetto.');
    expect(v.tone).toBe('negative');
    expect(plain(v.sentence)).toBe(
      'Lo superi il 28 con le spese già in calendario; a 9 giorni dalla fine del mese hai speso 2910 € e hai altri 1200 € in calendario (4110 € su 4000 €), 110 € oltre.',
    );
  });

  // With a ceiling the builder never cuts (doc/guide/cashflow-budget.md § Composizione mobile): the tab's
  // strip decides (`composeClosedVerdict`), and what goes behind «Il perché» is always named.
  it('with a ceiling names its rest and marks the calendar, and leaves the cut to the page', () => {
    const over = ceiling({ spent: 4180, spentToDate: 4180, usedPct: 104.5, projection: 5890, remaining: 0, exceeded: true, overBy: 180, crossedOn: 13 });
    const early = ceiling({ spent: 210, spentToDate: 210, usedPct: 5.25, projection: null, remaining: 3790, calendar: { dayOfMonth: 2, daysInMonth: 31, daysLeft: 29, canForecast: false } });
    const cases: [CeilingSummary, string, string | null][] = [
      [ceiling(), 'il ritmo del mese', null],
      [over, 'lo sforamento', null],
      [CROSSED_BY_CALENDAR, 'lo sforamento', ' e hai altri 1200 € in calendario ('],
      [{ ...over, spentToDate: 4000, scheduled: 180 }, 'lo sforamento', ' e hai altri 180 € in calendario ('],
      [SEPTEMBER, 'il ritmo del mese', ' e hai altri 1300 € già in calendario ('],
      [early, 'il mese finora', null],
    ];
    for (const [input, label, boundText] of cases) {
      const v = buildBudgetVerdict({ ceiling: input, risk: risk(), hasItems: true, now: NOW });
      expect(v.leadLength).toBeUndefined();
      expect(v.restLabel).toBe(label);
      expect(plain(v.sentence.filter((segment) => segment.binding))).toBe(boundText ?? '');
      // The line exists exactly when a clause is bound.
      expect(v.bindingLine !== undefined).toBe(boundText !== null);
    }
  });

  // Seen red with a line returned when `scheduled` is 0.
  it('says the calendar in one line, the day first when only the calendar crosses the ceiling', () => {
    expect(plain(describeBudgetBindingLine(SEPTEMBER))).toBe('Contati anche 1300 € già in calendario, entro il 30');
    expect(plain(describeBudgetBindingLine(CROSSED_BY_CALENDAR))).toBe('Lo superi il 28, con 1200 € già in calendario');
    // Crossed already by what is booked: the day is behind, the line says only what is counted.
    expect(plain(describeBudgetBindingLine({ ...CROSSED_BY_CALENDAR, crossedOn: 13 }))).toBe('Contati anche 1200 € già in calendario, entro il 31');
    expect(describeBudgetBindingLine(ceiling())).toBeNull();
  });

  it('without a ceiling keeps the category most at risk in view and sends the invitation behind «il tetto complessivo»', () => {
    const v = buildBudgetVerdict({ ceiling: null, risk: risk(), hasItems: true, now: NOW });
    const { lead, rest, restLabel } = splitVerdict(v);
    expect(plain(lead)).toMatch(/Ristoranti di più \(\+73 €\)\.$/);
    expect(plain(rest)).toBe(' Impostane uno nelle impostazioni per leggere il mese nel suo insieme.');
    expect(restLabel).toBe('il tetto complessivo');
    // One short sentence stays one: every category in band, and no budget at all.
    expect(buildBudgetVerdict({ ceiling: null, risk: risk({ atRisk: [] }), hasItems: true, now: NOW }).leadLength).toBeUndefined();
    expect(buildBudgetVerdict({ ceiling: null, risk: risk(), hasItems: false, now: NOW }).leadLength).toBeUndefined();
  });

  // Seen red with `restLabel` dropped from `buildBudgetVerdict`.
  it('honours the closed contract with its own strip: whole up to 160 characters, the title and the line past them', () => {
    const compose = (input: CeilingSummary | null) => {
      const verdict = buildBudgetVerdict({ ceiling: input, risk: risk(), hasItems: true, now: NOW });
      const strip = selectBudgetStrip(input);
      const composed = composeClosedVerdict(verdict, strip);
      expect(closedVerdictViolations(composed, strip)).toEqual([]);
      return { verdict, composed, length: plain(verdict.sentence)!.length };
    };
    const short = compose(ceiling());
    expect(short.length).toBeLessThanOrEqual(160);
    expect(short.composed).toBe(short.verdict);

    for (const [input, line] of [
      [CROSSED_BY_CALENDAR, 'Lo superi il 28, con 1200 € già in calendario'],
      [SEPTEMBER, 'Contati anche 1300 € già in calendario, entro il 30'],
    ] as const) {
      const long = compose(input);
      expect(long.length).toBeGreaterThan(160);
      expect(long.composed.leadLength).toBe(0);
      expect(plain(splitVerdict(long.composed).bindingLine)).toBe(line);
    }

    const categories = compose(null);
    expect(categories.composed).toBe(categories.verdict);
    expect(categories.composed.leadLength).toBeGreaterThan(0);
  });

  it('a warning names the day the pace crosses the ceiling', () => {
    const v = buildBudgetVerdict({ ceiling: ceiling({ projectedCrossingDay: 29 }), risk: risk(), hasItems: true, now: NOW });
    expect(plain(v.sentence)).toBe(
      'A 9 giorni dalla fine del mese hai speso il 73% del tetto (2910 € su 4000 €): al ritmo attuale chiudi a 4100 €, 100 € oltre, superando il tetto il 29.',
    );
  });

  it('drops the projection clause in the first days of the month and says why', () => {
    const early = ceiling({ spent: 210, spentToDate: 210, usedPct: 5.25, projection: null, remaining: 3790, calendar: { dayOfMonth: 2, daysInMonth: 31, daysLeft: 29, canForecast: false }, calendarPct: (2 / 31) * 100 });
    const v = buildBudgetVerdict({ ceiling: early, risk: risk({ atRisk: [], canForecast: false }), hasItems: true, now: new Date(2026, 7, 2, 12) });
    expect(v.headline).toBe('Agosto è appena iniziato.');
    expect(v.tone).toBe('neutral');
    expect(plain(v.sentence)).toBe(
      'A 29 giorni dalla fine del mese hai speso il 5% del tetto (210 € su 4000 €); una proiezione arriva dal quarto giorno.',
    );
  });

  it('on the last day there is no pace to speak of: the month is what it is', () => {
    const last = ceiling({ spent: 3900, spentToDate: 3900, usedPct: 97.5, projection: 3900, remaining: 100, dailyAllowance: null, calendar: { dayOfMonth: 31, daysInMonth: 31, daysLeft: 0, canForecast: true }, calendarPct: 100 });
    const v = buildBudgetVerdict({ ceiling: last, risk: risk({ atRisk: [] }), hasItems: true, now: new Date(2026, 7, 31, 12) });
    expect(v.headline).toBe('Il budget di agosto tiene.');
    expect(plain(v.sentence)).toBe("All'ultimo giorno del mese hai speso il 98% del tetto (3900 € su 4000 €): 100 € sotto.");
  });

  it('a projection that prints as the ceiling is neither over nor under', () => {
    const v = buildBudgetVerdict({ ceiling: ceiling({ projection: 3999.6 }), risk: risk({ atRisk: [] }), hasItems: true, now: NOW });
    expect(v.headline).toBe('Il budget di agosto tiene.');
    expect(plain(v.sentence)).toMatch(/: al ritmo attuale chiudi esattamente al tetto\.$/);
  });

  it('singular day: «A 1 giorno»', () => {
    const c = ceiling({ calendar: { dayOfMonth: 30, daysInMonth: 31, daysLeft: 1, canForecast: true }, calendarPct: (30 / 31) * 100, projection: 3007, remaining: 1090 });
    const v = buildBudgetVerdict({ ceiling: c, risk: risk({ atRisk: [] }), hasItems: true, now: new Date(2026, 7, 30, 12) });
    expect(plain(v.sentence)).toMatch(/^A 1 giorno dalla fine del mese/);
  });

  it('without a ceiling the question passes to the category budgets', () => {
    const v = buildBudgetVerdict({ ceiling: null, risk: risk(), hasItems: true, now: NOW });
    expect(v.headline).toBe('3 budget su 12 rischiano di sforare.');
    expect(v.tone).toBe('warning');
    expect(plain(v.sentence)).toBe(
      'Nessun tetto complessivo: ad agosto 3 categorie su 12 chiudono oltre il loro budget al ritmo attuale, Ristoranti di più (+73 €). Impostane uno nelle impostazioni per leggere il mese nel suo insieme.',
    );
    const one = buildBudgetVerdict({ ceiling: null, risk: risk({ atRisk: risk().atRisk.slice(0, 1) }), hasItems: true, now: NOW });
    expect(one.headline).toBe('1 budget su 12 rischia di sforare.');
    expect(plain(one.sentence)).toContain('1 categoria su 12 chiude oltre il suo budget al ritmo attuale, Ristoranti (+73 €).');
  });

  it('without a ceiling and nothing at risk, every budget holds', () => {
    const v = buildBudgetVerdict({ ceiling: null, risk: risk({ atRisk: [] }), hasItems: true, now: NOW });
    expect(v.headline).toBe('Tutti i budget di agosto tengono.');
    expect(v.tone).toBe('positive');
    expect(plain(v.sentence)).toBe(
      'Nessun tetto complessivo: le 12 categorie con un budget chiudono il mese entro il loro limite al ritmo attuale.',
    );
  });

  it('without a ceiling, early in the month, says the projection is not there yet', () => {
    const v = buildBudgetVerdict({ ceiling: null, risk: risk({ atRisk: [], canForecast: false }), hasItems: true, now: new Date(2026, 7, 2, 12) });
    expect(v.headline).toBe('Agosto è appena iniziato.');
    expect(plain(v.sentence)).toBe('Nessun tetto complessivo: 12 budget mensili per categoria, e una proiezione arriva dal quarto giorno.');
  });

  it('without a ceiling and without monthly budgets there is no month to read', () => {
    const v = buildBudgetVerdict({ ceiling: null, risk: risk({ atRisk: [], evaluated: 0 }), hasItems: true, now: NOW });
    expect(v.headline).toBe('Nessun budget mensile ad agosto.');
    expect(v.tone).toBe('neutral');
    expect(plain(v.sentence)).toBe('Solo budget annuali o obiettivi di entrata: aggiungi un tetto mensile o un budget per categoria per leggere il mese.');
  });

  it('with nothing set at all, the page says so', () => {
    const v = buildBudgetVerdict({ ceiling: null, risk: risk({ atRisk: [], evaluated: 0 }), hasItems: false, now: NOW });
    expect(v.headline).toBe('Nessun budget impostato.');
    expect(v.tone).toBe('neutral');
    expect(plain(v.sentence)).toBe('Un tetto mensile su tutte le spese, o un budget per categoria, e questa pagina ti dice ogni giorno se agosto sta tenendo.');
  });
});

/**
 * The closed rows' words (since 2026-10-12): never a figure. Seen red on 2026-10-12 with the
 * rows reading their open asides — `describeAnnualAside` («2026, da gennaio · anno al 64%») and
 * `describeAlertsAside` («soglie di quota 90 · 100») — which carry the digits the rule forbids.
 */
describe('describeBudgetClosedAsides', () => {
  it('names each row in words, the alerts by their state', () => {
    expect(describeBudgetClosedAsides(true)).toEqual({
      'bud-rischio': 'a fine mese',
      'bud-avvisi': 'soglie di quota',
      'bud-annuali': 'da gennaio',
      'bud-categorie': 'budget del mese',
    });
    expect(describeBudgetClosedAsides(false)['bud-avvisi']).toBe('disattivati');
    for (const aside of [...Object.values(describeBudgetClosedAsides(true)), ...Object.values(describeBudgetClosedAsides(false))]) {
      expect(aside).not.toMatch(/\d/);
    }
  });
});

describe('describeCeiling', () => {
  it('reads the spent share against the calendar share, in points', () => {
    expect(plain(describeCeiling(ceiling()))).toBe('Hai speso il 73% del tetto al 71% del mese: 2 punti avanti rispetto al calendario.');
    expect(plain(describeCeiling(ceiling({ spentToDatePct: 68 })))).toBe('Hai speso il 68% del tetto al 71% del mese: 3 punti indietro rispetto al calendario.');
    expect(plain(describeCeiling(ceiling({ spentToDatePct: 70.6 })))).toBe('Hai speso il 71% del tetto al 71% del mese: in linea con il calendario.');
    expect(plain(describeCeiling(ceiling({ spentToDatePct: 72 })))).toBe('Hai speso il 72% del tetto al 71% del mese: 1 punto avanti rispetto al calendario.');
  });

  it('uses the article the printed figure takes', () => {
    expect(plain(describeCeiling(ceiling({ spentToDatePct: 8, calendarPct: 8 })))).toBe("Hai speso l'8% del tetto all'8% del mese: in linea con il calendario.");
    expect(plain(describeCeiling(ceiling({ spentToDatePct: 0.2, calendarPct: 3 })))).toBe('Hai speso lo 0% del tetto al 3% del mese: 3 punti indietro rispetto al calendario.');
  });

  it('states an exceeded ceiling by the day it happened and the amount over', () => {
    expect(plain(describeCeiling(ceiling({ spent: 4180, usedPct: 104.5, exceeded: true, overBy: 180, crossedOn: 13 })))).toBe('Hai superato il tetto il 13, al 42% del mese: 180 € oltre.');
    expect(plain(describeCeiling(ceiling({ spent: 4180, usedPct: 104.5, exceeded: true, overBy: 180, crossedOn: 22 })))).toBe('Hai superato il tetto oggi, al 71% del mese: 180 € oltre.');
    expect(plain(describeCeiling(ceiling({ spent: 4110, usedPct: 102.75, exceeded: true, overBy: 110, crossedOn: 28 })))).toBe('Le spese già in calendario superano il tetto il 28: 110 € oltre.');
  });

  it('the daily KPI reads the allowance while under and the real pace against the ceiling\u2019s once over', () => {
    expect(plain(describeDailyCaption(ceiling()))).toBe('per restare nel tetto');
    const over = ceiling({ spent: 4180, exceeded: true, overBy: 180, crossedOn: 13, dailyPace: 190, dailyAllowance: 0 });
    expect(plain(describeDailyCaption(over))).toBe('spesi al giorno · il tetto ne regge 129');
    expect(plain(describeOverCaption(over))).toBe('dal 13');
    expect(plain(describeOverCaption({ ...over, crossedOn: 22 }))).toBe('da oggi');
    expect(plain(describeOverCaption({ ...over, crossedOn: 28 }))).toBe('dal 28, in calendario');
    expect(plain(describeProjectionCaption(ceiling()))).toBe('al ritmo attuale');
    expect(plain(describeProjectionCaption(ceiling({ projectedCrossingDay: 29 })))).toBe('al ritmo attuale · supera il 29');
  });

  it('aside: the month and the day', () => {
    expect(plain(describeCeilingAside(ceiling(), NOW))).toBe('agosto · giorno 22 di 31');
  });
});

describe('describeRisk', () => {
  it('counts the categories at risk and names the worst', () => {
    expect(plain(describeRisk(risk()))).toBe('3 su 12 rischiano di sforare: Ristoranti di più (+73 €).');
    expect(plain(describeRisk(risk({ atRisk: risk().atRisk.slice(0, 1) })))).toBe('1 su 12 rischia di sforare: Ristoranti (+73 €).');
  });

  it('says when nothing is at risk, when there is nothing to evaluate, and when it is too early', () => {
    expect(plain(describeRisk(risk({ atRisk: [] })))).toBe('Nessuna delle 12 categorie rischia di sforare a fine mese.');
    expect(plain(describeRisk(risk({ atRisk: [], evaluated: 1 })))).toBe('La categoria con un budget non rischia di sforare a fine mese.');
    expect(plain(describeRisk(risk({ atRisk: [], evaluated: 0 })))).toBe('Nessun budget mensile per categoria.');
    expect(plain(describeRisk(risk({ atRisk: [], canForecast: false })))).toBe('12 budget mensili; una proiezione arriva dal quarto giorno del mese.');
  });
});

describe('describeAlerts', () => {
  const alert = (overrides: Partial<BudgetAlert>): BudgetAlert => ({
    key: 'k',
    label: 'Casa',
    level: 'warning',
    period: 'monthly',
    calendarPct: (22 / 31) * 100,
    aheadOfCalendar: true,
    threshold: 90,
    thresholdCrossed: true,
    spent: 1150,
    budgetAmount: 1250,
    usedRatio: 0.92,
    forecastedOverrun: false,
    crossedOn: null,
    ...overrides,
  });
  const rows = [alert({ key: 'a', label: 'Abbonamenti', level: 'exceeded', threshold: 100, spent: 58, budgetAmount: 50, usedRatio: 1.16, crossedOn: 2 }), alert({})];

  it('names the crossed thresholds, exceeded first, with the day a budget went over', () => {
    expect(plain(describeAlerts(rows, true, NOW))).toBe('2 soglie superate: Abbonamenti ha sforato il 2, Casa è al 92%.');
    expect(plain(describeAlerts([{ ...rows[0], crossedOn: null }], true, NOW))).toBe('1 soglia superata: Abbonamenti ha sforato.');
    expect(plain(describeAlerts(rows.slice(1), true, NOW))).toBe('1 soglia superata: Casa è al 92%.');
    expect(plain(describeAlerts([...rows, alert({ key: 'c', label: 'Auto', usedRatio: 0.91 }), alert({ key: 'd', label: 'Svago', usedRatio: 0.9 })], true, NOW))).toBe(
      '4 soglie superate: Abbonamenti ha sforato il 2, Casa è al 92% e altre 2.',
    );
  });

  it('says when nothing crossed and when alerts are off', () => {
    expect(plain(describeAlerts([], true, NOW))).toBe('Nessuna soglia superata ad agosto.');
    expect(plain(describeAlerts(rows, false, NOW))).toBe('Nessun avviso: li hai disattivati.');
  });

  it('footer and aside name where the forecasts live and which thresholds are armed', () => {
    expect(plain(describeAlertsFooter(true, 3))).toBe('Gli sforamenti previsti (3) stanno in Categorie a rischio. Gli stessi avvisi arrivano nell\'email mensile.');
    expect(plain(describeAlertsFooter(true, 0))).toBe("Gli stessi avvisi arrivano nell'email mensile.");
    expect(plain(describeAlertsFooter(false, 3))).toBe("Riattivali nelle impostazioni per vedere qui le soglie superate e riceverle nell'email mensile.");
    expect(plain(describeAlertsAside([90, 100], true))).toBe('soglie di quota 90 · 100');
    expect(plain(describeAlertsAside([90, 100], false))).toBe('disattivati');
  });
});

describe('describeAnnualBudgets', () => {
  const summary = (rows: AnnualBudgetSummary['rows'], aheadCount = 0): AnnualBudgetSummary => ({ rows, year: 2026, yearElapsedPct: 64.1, monthsLeft: 4, aheadCount });
  const annualItem = (id: string): BudgetItem => ({ id, kind: 'expense', scope: 'category', period: 'annual', categoryId: id, amount: 0, order: 0 });
  const vac = { item: annualItem('v'), key: 'v', label: 'Vacanze', budget: 2500, spent: 1400, scheduled: 0, usedPct: 56, remaining: 1100, ahead: false, exceeded: false };
  const gifts = { item: annualItem('g'), key: 'g', label: 'Regali', budget: 600, spent: 180, scheduled: 0, usedPct: 30, remaining: 420, ahead: false, exceeded: false };

  it('reads the year against the calendar', () => {
    expect(plain(describeAnnualBudgets(summary([vac, gifts])))).toBe('Nessuno dei 2 budget è avanti al calendario dell\'anno; il più usato è Vacanze (56%).');
    expect(plain(describeAnnualBudgets(summary([vac])))).toBe("Vacanze è al 56% con l'anno al 64%.");
    expect(plain(describeAnnualBudgets(summary([{ ...gifts, usedPct: 70, ahead: true }, vac], 1)))).toBe("1 dei 2 budget è avanti al calendario dell'anno: Regali (70%).");
    expect(plain(describeAnnualBudgets(summary([{ ...gifts, usedPct: 70, ahead: true }, { ...vac, usedPct: 66, ahead: true }], 2)))).toBe(
      "2 dei 2 budget sono avanti al calendario dell'anno: Regali (70%) e Vacanze (66%).",
    );
    expect(plain(describeAnnualBudgets(summary([{ ...gifts, usedPct: 120, ahead: true, exceeded: true, remaining: 0 }, vac], 1)))).toBe(
      "1 dei 2 budget è avanti al calendario dell'anno: Regali ha già superato il suo (120%).",
    );
  });

  it('aside: the year, its start and how much of it is gone', () => {
    expect(plain(describeAnnualAside(summary([vac])))).toBe('2026, da gennaio · anno al 64%');
  });
});

describe('tile readings', () => {
  it('income targets: registered against expected', () => {
    const income: IncomeTargetSummary = { expected: 4500, registered: 4580, count: 2 };
    expect(plain(describeIncomeTargets(income))).toBe('Registrate 4580 € su 4500 € previste');
  });

  it('allocation: assigned against the ceiling, over-allocation stops the save', () => {
    const v = (allocated: number, overall: number): BudgetAllocationValidation => ({ overall, allocated, available: overall - allocated, valid: overall <= 0 || allocated <= overall });
    expect(plain(describeAllocation(v(3790, 4000), 12))).toBe('Hai assegnato 3790 € dei 4000 € del tetto: 210 € non sono in nessuna categoria.');
    expect(plain(describeAllocation(v(4000, 4000), 12))).toBe('Hai assegnato alle categorie tutto il tetto di 4000 €.');
    expect(plain(describeAllocation(v(4300, 4000), 12))).toBe('Hai assegnato 4300 € su un tetto di 4000 €: 300 € di troppo, le modifiche non si salvano finché non rientri.');
    expect(plain(describeAllocation(v(3790, 0), 12))).toBe('12 budget mensili per 3790 € al mese, senza un tetto complessivo.');
    expect(plain(describeAllocation(v(0, 0), 0))).toBe('Nessun budget mensile di spesa.');
  });

  it('settings: the allocation as a reading, the overrun as the reason nothing saves', () => {
    const v = (allocated: number, overall: number): BudgetAllocationValidation => ({ overall, allocated, available: overall - allocated, valid: overall <= 0 || allocated <= overall });
    expect(plain(describeCeilingSetting(v(3790, 4000)))).toBe('Assegnati 3790 €, disponibili 210 €.');
    expect(plain(describeCeilingSetting(v(4300, 4000)))).toBe('Assegnati 4300 €: la somma dei budget mensili supera il tetto di 300 €.');
    expect(plain(describeCeilingSetting(v(100, 0)))).toBe('Un limite su tutte le spese del mese, sopra i budget per categoria.');
  });

  it('counts in the aside, singular and plural', () => {
    expect(plain(describeBudgetCounts(12, 2, NOW))).toBe('agosto · 12 budget di spesa, 2 obiettivi di entrata');
    expect(plain(describeBudgetCounts(1, 1, NOW))).toBe('agosto · 1 budget di spesa, 1 obiettivo di entrata');
    expect(plain(describeBudgetCounts(3, 0, NOW))).toBe('agosto · 3 budget di spesa');
  });

  it('history: closed months over their ceiling — recorded, current, or both — or just the window', () => {
    const h = (overCount: number | null, recordedCount = 0, closedCount = 5, recordedFrom: string | null = null): SpendingHistory => ({ months: [], closedCount, overCount, recordedCount, recordedFrom, average: 3100 });
    expect(plain(describeHistory(h(0)))).toBe('Nessun mese oltre il tetto attuale negli ultimi 5 chiusi.');
    expect(plain(describeHistory(h(2)))).toBe('2 mesi su 5 oltre il tetto attuale.');
    expect(plain(describeHistory(h(1)))).toBe('1 mese su 5 oltre il tetto attuale.');
    expect(plain(describeHistory(h(2, 5, 5, 'Mar')))).toBe('2 mesi su 5 oltre il loro tetto.');
    expect(plain(describeHistory(h(0, 5, 5, 'Mar')))).toBe('Nessun mese oltre il loro tetto negli ultimi 5 chiusi.');
    expect(plain(describeHistory(h(1, 2, 5, 'Giu')))).toBe('1 mese su 5 oltre il tetto (il loro da giu, prima quello attuale).');
    expect(plain(describeHistory(h(null)))).toBe('Spese totali per mese.');
  });
});

describe('dayRef', () => {
  it('elides before otto and undici, marks the first as ordinal', () => {
    const text = (n: Narrative) => plain(n);
    expect(text(dayRef('il', 13))).toBe('il 13');
    expect(text(dayRef('il', 8))).toBe("l'8");
    expect(text(dayRef('il', 11))).toBe("l'11");
    expect(text(dayRef('il', 1))).toBe('il 1°');
    expect(text(dayRef('dal', 8))).toBe("dall'8");
    expect(text(dayRef('dal', 21))).toBe('dal 21');
  });
});

describe('speso and in calendario are two figures (The Scheduled-Is-Not-Spent Rule, 2026-09-14)', () => {
  const september = SEPTEMBER;
  const SEPT = new Date(2026, 8, 14, 12);

  it('the verdict names both sides and the total they make against the ceiling', () => {
    const v = buildBudgetVerdict({ ceiling: september, risk: risk({ atRisk: [] }), hasItems: true, now: SEPT });
    expect(v.headline).toBe('Il budget di settembre tiene.');
    expect(plain(v.sentence)).toBe(
      'A 16 giorni dalla fine del mese hai speso 650 € e hai altri 1300 € già in calendario (1950 € su 3000 €, il 65% del tetto): al ritmo attuale chiudi a 2693 €, 307 € sotto.',
    );
  });

  it('an exceeded ceiling keeps the two sides apart too', () => {
    const over = { ...september, spent: 3150, scheduled: 2500, usedPct: 105, exceeded: true, overBy: 150, crossedOn: 12, projection: 3893 };
    const v = buildBudgetVerdict({ ceiling: over, risk: risk(), hasItems: true, now: SEPT });
    expect(plain(v.sentence)).toBe(
      'Lo hai superato il 12; a 16 giorni dalla fine del mese hai speso 650 € e hai altri 2500 € in calendario (3150 € su 3000 €), 150 € oltre, e al ritmo attuale chiudi a 3893 €.',
    );
  });

  it('the reading compares the BOOKED share with the calendar, then says where the calendar takes it', () => {
    expect(plain(describeCeiling(september))).toBe('Hai speso il 22% del tetto al 47% del mese: 25 punti indietro rispetto al calendario; con le spese in calendario sei al 65%.');
    expect(plain(describeCeiling({ ...september, spentToDatePct: 47, usedPct: 60 }))).toBe('Hai speso il 47% del tetto al 47% del mese: in linea con il calendario; con le spese in calendario sei al 60%.');
  });

  it('«Restano» says the calendar is already taken out', () => {
    expect(plain(describeRemainingCaption(september))).toBe('per 16 giorni, tolte le spese in calendario');
    expect(plain(describeRemainingCaption(ceiling()))).toBe('per 9 giorni');
    expect(plain(describeRemainingCaption(ceiling({ calendar: { dayOfMonth: 30, daysInMonth: 31, daysLeft: 1, canForecast: true } })))).toBe('per 1 giorno');
    expect(plain(describeRemainingCaption(ceiling({ calendar: { dayOfMonth: 31, daysInMonth: 31, daysLeft: 0, canForecast: true } })))).toBe('ultimo giorno');
  });
});

describe('describeAlertRowCaption — a threshold read against the calendar of its own window', () => {
  const base: BudgetAlert = {
    key: 'k',
    label: 'Tecnologia',
    level: 'warning',
    period: 'annual',
    threshold: 50,
    thresholdCrossed: true,
    spent: 643,
    budgetAmount: 1200,
    usedRatio: 0.536,
    calendarPct: 70.4,
    aheadOfCalendar: false,
    forecastedOverrun: false,
    crossedOn: null,
  };

  it('names the window and its share: «soglia 50% · anno al 70%», «· mese al 47%»', () => {
    expect(plain(describeAlertRowCaption(base))).toBe('soglia 50% · anno al 70%');
    expect(plain(describeAlertRowCaption({ ...base, period: 'monthly', calendarPct: (14 / 30) * 100 }))).toBe('soglia 50% · mese al 47%');
    expect(plain(describeAlertRowCaption({ ...base, period: 'monthly', calendarPct: 8 }))).toBe("soglia 50% · mese all'8%");
  });

  it('an exceeded row says when instead: the day for a month, «da gennaio» for a year', () => {
    expect(plain(describeAlertRowCaption({ ...base, level: 'exceeded', period: 'monthly', crossedOn: 12 }))).toBe('il 12');
    expect(plain(describeAlertRowCaption({ ...base, level: 'exceeded', period: 'monthly', crossedOn: null }))).toBe('questo mese');
    expect(plain(describeAlertRowCaption({ ...base, level: 'exceeded', threshold: 100 }))).toBe('da gennaio');
  });
});

describe('the budget dialog speaks through its reading line', () => {
  it('idle: what the form wants, per kind, period and mode', () => {
    expect(plain(describeBudgetItemCopy({ kind: 'expense', period: 'monthly', editingLabel: null }).idle)).toBe('Scegli una categoria e il suo importo mensile: la traccia lo legge contro il giorno di oggi.');
    expect(plain(describeBudgetItemCopy({ kind: 'expense', period: 'annual', editingLabel: null }).idle)).toBe('Scegli una categoria e il suo importo annuale: la traccia lo legge contro il giorno di oggi.');
    expect(plain(describeBudgetItemCopy({ kind: 'income', period: 'monthly', editingLabel: null }).idle)).toBe("Scegli la categoria di entrata e l'importo atteso sul mese: un obiettivo si raggiunge, non si consuma.");
    expect(plain(describeBudgetItemCopy({ kind: 'expense', period: 'annual', editingLabel: 'Vacanze' }).idle)).toBe("Cambia l'importo annuale di Vacanze; la categoria non si sposta.");
    expect(describeBudgetItemCopy({ kind: 'expense', period: 'monthly', editingLabel: null }).submitting).toBe('Salvataggio…');
  });

  it('refusals: the allocation rule and the duplicate, in Italian, with the figure', () => {
    expect(describeBudgetAmountRefusal(2330)).toMatch(/^L'importo supera i 2330[\s\u00a0\u202f]€ disponibili sotto il tetto\.$/);
    expect(describeBudgetAmountRefusal(-40)).toMatch(/^L'importo supera i 0[\s\u00a0\u202f]€ disponibili sotto il tetto\.$/);
    expect(describeBudgetDuplicateRefusal('Abbonamenti')).toBe('Esiste già un budget per Abbonamenti.');
  });

  it('the armed delete prints what the second press does: the limit goes, the rows stay', () => {
    expect(describeBudgetDeleteConsequence('expense', 'Cibo')).toBe('Eliminando, il budget di Cibo sparisce; le spese restano.');
    expect(describeBudgetDeleteConsequence('income', 'Stipendio')).toBe("Eliminando, l'obiettivo di Stipendio sparisce; le entrate restano.");
  });
});

/**
 * The closed rows' answers of Budget (2026-10-16): what each row says in the landscape index beside
 * its eyebrow, the segments joined with a space as the index's gap sets them. Falsified on
 * 2026-10-16, one at a time: «nothing at risk keeps the scope» went red with the risk answering
 * «nessuna a rischio»; «the overall ceiling is skipped» went red with the `OVERALL_BUDGET_KEY` filter
 * removed; «the reading's first annual budget» went red with `s.rows[0]` in place of the ahead one.
 */
describe('describeBudgetClosedAnswers', () => {
  const answer = (narrative: Narrative | null | undefined) => (narrative ? narrative.map((s) => s.text).join(' ').replace(/ /g, ' ') : null);
  const alert = (overrides: Partial<BudgetAlert>): BudgetAlert => ({
    key: 'casa',
    label: 'Casa',
    level: 'warning',
    period: 'monthly',
    calendarPct: 70,
    aheadOfCalendar: true,
    threshold: 90,
    thresholdCrossed: true,
    spent: 920,
    budgetAmount: 1000,
    usedRatio: 0.92,
    forecastedOverrun: false,
    crossedOn: null,
    ...overrides,
  });
  const annualRow = (label: string, usedPct: number, overrides: Partial<AnnualBudgetSummary['rows'][number]> = {}) => ({
    item: {} as BudgetItem,
    key: label,
    label,
    budget: 1000,
    spent: usedPct * 10,
    scheduled: 0,
    usedPct,
    remaining: 1000 - usedPct * 10,
    ahead: false,
    exceeded: usedPct > 100,
    ...overrides,
  });
  const annual = (rows: AnnualBudgetSummary['rows']): AnnualBudgetSummary => ({ rows, year: 2026, yearElapsedPct: 60, monthsLeft: 4, aheadCount: rows.filter((r) => r.ahead).length });
  const VALID: BudgetAllocationValidation = { valid: true, overall: 3000, allocated: 1300, available: 1700 };
  const input = (overrides: Partial<Parameters<typeof describeBudgetClosedAnswers>[0]> = {}) =>
    describeBudgetClosedAnswers({
      risk: risk(),
      alertRows: [alert({})],
      alertsEnabled: true,
      annual: annual([annualRow('Vacanze', 40), annualRow('Regali', 70, { ahead: true })]),
      validation: VALID,
      monthlyExpenseCount: 2,
      ...overrides,
    });

  it('should answer the risk with the worst category and its overrun, signed in the loss colour', () => {
    const answers = input();
    expect(answer(answers[BUDGET_SECTION_IDS.rischio])).toBe('Ristoranti +73 €');
    expect(answers[BUDGET_SECTION_IDS.rischio]?.[1]).toMatchObject({ mono: true, sign: 'negative' });
  });

  it('should keep the risk scope when nothing is at risk, before a pace, or without budgets', () => {
    // «nessuna a rischio» beside the strip's «Oltre» would read as «all is well».
    expect(input({ risk: risk({ atRisk: [] }) })[BUDGET_SECTION_IDS.rischio]).toBeNull();
    expect(input({ risk: risk({ canForecast: false }) })[BUDGET_SECTION_IDS.rischio]).toBeNull();
    expect(input({ risk: risk({ atRisk: [], evaluated: 0 }) })[BUDGET_SECTION_IDS.rischio]).toBeNull();
  });

  it('should answer the alerts with the first row as it prints, «superato» without a figure', () => {
    expect(answer(input()[BUDGET_SECTION_IDS.avvisi])).toBe('Casa al 92%');
    const exceeded = input({ alertRows: [alert({ label: 'Auto', level: 'exceeded', usedRatio: 1.2 }), alert({})] })[BUDGET_SECTION_IDS.avvisi];
    expect(answer(exceeded)).toBe('Auto superato');
    expect(exceeded?.some((s) => s.mono)).toBe(false);
  });

  it('should skip the overall ceiling, whose overrun the strip already prints', () => {
    const rows = [alert({ key: OVERALL_BUDGET_KEY, label: 'Budget complessivo', level: 'exceeded', usedRatio: 1.3 }), alert({})];
    expect(answer(input({ alertRows: rows })[BUDGET_SECTION_IDS.avvisi])).toBe('Casa al 92%');
    expect(input({ alertRows: rows.slice(0, 1) })[BUDGET_SECTION_IDS.avvisi]).toBeNull();
  });

  it('should keep the alerts scope when they are off or none crossed', () => {
    expect(input({ alertsEnabled: false })[BUDGET_SECTION_IDS.avvisi]).toBeNull();
    expect(input({ alertRows: [] })[BUDGET_SECTION_IDS.avvisi]).toBeNull();
  });

  it('should answer the annual budgets with the one the reading names first', () => {
    // Ahead of the calendar first; without one ahead, the most used; a single budget is itself.
    expect(answer(input()[BUDGET_SECTION_IDS.annuali])).toBe('Regali 70%');
    expect(answer(input({ annual: annual([annualRow('Vacanze', 40), annualRow('Regali', 30)]) })[BUDGET_SECTION_IDS.annuali])).toBe('Vacanze 40%');
    const over = input({ annual: annual([annualRow('Vacanze', 120)]) })[BUDGET_SECTION_IDS.annuali];
    expect(answer(over)).toBe('Vacanze 120%');
    expect(over?.[1]).toMatchObject({ mono: true, sign: 'negative' });
    expect(input({ annual: annual([]) })[BUDGET_SECTION_IDS.annuali]).toBeNull();
  });

  it('should answer Per categoria with the allocation against the ceiling', () => {
    expect(answer(input()[BUDGET_SECTION_IDS.categorie])).toBe('non assegnati 1700 €');
    expect(answer(input({ validation: { valid: true, overall: 3000, allocated: 3000, available: 0 } })[BUDGET_SECTION_IDS.categorie])).toBe('tutto assegnato');
    const over = input({ validation: { valid: false, overall: 3000, allocated: 3400, available: -400 } })[BUDGET_SECTION_IDS.categorie];
    expect(answer(over)).toBe('400 € di troppo');
    expect(over?.[0]).toMatchObject({ mono: true, sign: 'negative' });
    expect(answer(input({ validation: { valid: true, overall: 0, allocated: 1300, available: -1300 } })[BUDGET_SECTION_IDS.categorie])).toBe('1300 € al mese');
    expect(input({ validation: { valid: true, overall: 0, allocated: 0, available: 0 }, monthlyExpenseCount: 0 })[BUDGET_SECTION_IDS.categorie]).toBeNull();
  });

  it('should fit 22 visible characters on round figures', () => {
    for (const narrative of Object.values(input())) {
      if (narrative) expect(answer(narrative)!.length).toBeLessThanOrEqual(22);
    }
  });
});

// ─── Revisione annuale ────────────────────────────────────────────────────────

describe('the yearly review sentences', () => {
  const YEAR = 2026;
  const flatten = (text: string) => text.replace(/[\u00a0\u202f]/g, ' ');
  const CATEGORIES: ReviewCategorySpec[] = [
    { id: 'alimentari', name: 'Alimentari', type: 'variable' },
    { id: 'vacanze', name: 'Vacanze', type: 'variable' },
    { id: 'palestra', name: 'Palestra', type: 'variable' },
    { id: 'bollette', name: 'Bollette Okapi', type: 'fixed' },
    { id: 'auto', name: 'Auto Narvalo', type: 'debt' },
    { id: 'stipendio', name: 'Stipendio Fenicottero', type: 'income' },
  ];
  // The account had rows the year before: every month of YEAR is counted.
  const PREVIOUS = { stipendio: flatYear(2000) };
  const months = (count: number, amount: number) => [...new Array(count).fill(amount), ...new Array(12 - count).fill(0)];

  function run(spec: Omit<ReviewYearSpec, 'year' | 'categories'> & { categories?: ReviewCategorySpec[] }, changed: string[] = []): BudgetReview {
    const fixture = reviewYear({ year: YEAR, categories: CATEGORIES, ...spec });
    return buildBudgetReview({ year: YEAR, config: fixture.config, categories: fixture.categories, expenses: fixture.expenses, changedItemIds: new Set(changed) });
  }
  function changeOf(review: BudgetReview, itemId: string): Extract<BudgetReviewProposal, { kind: 'change' }> {
    const proposal = review.proposals.find((candidate) => candidate.kind === 'change' && candidate.line.itemId === itemId);
    if (!proposal || proposal.kind !== 'change') throw new Error(`no change for ${itemId}`);
    return proposal;
  }
  const reasonOf = (review: BudgetReview, itemId: string) => flatten(describeBudgetReviewReason(changeOf(review, itemId), review.year));

  describe('the reason of a monthly change', () => {
    const spec = {
      items: [reviewItem({ id: 'b-alim', categoryId: 'alimentari', categoryName: 'Alimentari', amount: 300 })],
      months: { alimentari: [300, 310, 320, 330, 340, 350, 360, 370, 372, 400, 410, 420] },
      previousMonths: { alimentari: flatYear(300) },
    };

    it('says the months over today\'s amount, the typical month and the months the new amount covers', () => {
      const review = run(spec);
      expect(flatten(describeBudgetReviewMove(changeOf(review, 'b-alim')))).toBe('Da 300 € a 380 € al mese');
      expect(reasonOf(review, 'b-alim')).toBe(
        'Nel 2026 hai superato 300 € in 11 mesi su 12; un mese tipico (la mediana) è stato 355 €. Con 380 € saresti rimasto dentro in 9 mesi su 12.',
      );
    });

    it('calls the amount «il budget di oggi» when it changed during the year', () => {
      expect(reasonOf(run(spec, ['b-alim']), 'b-alim')).toBe(
        'Nel 2026 hai superato 300 €, il budget di oggi, in 11 mesi su 12; un mese tipico (la mediana) è stato 355 €. Con 380 € saresti rimasto dentro in 9 mesi su 12.',
      );
    });

    it('closes the apposition without a comma before the semicolon, and says the year before held the cut', () => {
      const review = run(
        { items: [reviewItem({ id: 'b-vac', categoryId: 'vacanze', categoryName: 'Vacanze', amount: 400 })], months: { vacanze: flatYear(300) }, previousMonths: { vacanze: flatYear(340) } },
        ['b-vac'],
      );
      expect(reasonOf(review, 'b-vac')).toBe(
        'Nel 2026 non hai mai superato 400 €, il budget di oggi; un mese tipico (la mediana) è stato 300 €. Con 340 € saresti rimasto dentro in 12 mesi su 12. Non scendo oltre: nel 2025 ne servivano 340 €.',
      );
    });

    it('adds the seasonal sentence when the spending sits in a few months', () => {
      const review = run({
        items: [reviewItem({ id: 'b-pal', categoryId: 'palestra', categoryName: 'Palestra', amount: 100 })],
        months: { palestra: [50, 50, 50, 50, 50, 50, 350, 350, 350, 50, 50, 50] },
        previousMonths: PREVIOUS,
      });
      expect(reasonOf(review, 'b-pal')).toBe(
        'Nel 2026 hai superato 100 € in 3 mesi su 12; un mese tipico (la mediana) è stato 50 €. Con 50 € saresti rimasto dentro in 9 mesi su 12. Le spese sono concentrate in 3 mesi: un budget annuale lo seguirebbe meglio.',
      );
    });

    it('names one payoff by its date, and two by their count, as left out', () => {
      const spec = (extra: ReturnType<typeof payoffRow>[]) => ({
        items: [reviewItem({ id: 'b-auto', categoryId: 'auto', categoryName: 'Auto Narvalo', amount: 200 })],
        months: { auto: flatYear(300) },
        previousMonths: PREVIOUS,
        extra,
      });
      const head = 'Nel 2026 hai superato 200 € in 12 mesi su 12; un mese tipico (la mediana) è stato 300 €. Con 300 € saresti rimasto dentro in 12 mesi su 12.';
      expect(reasonOf(run(spec([payoffRow('auto', '2026-03-10', 12000)])), 'b-auto')).toBe(
        `${head} Esclusa l'estinzione del 10 marzo (12.000 €), che non si ripete.`,
      );
      expect(reasonOf(run(spec([payoffRow('auto', '2026-03-10', 12000), payoffRow('auto', '2026-10-05', 3000)])), 'b-auto')).toBe(
        `${head} Escluse 2 estinzioni (15.000 €), che non si ripetono.`,
      );
    });
  });

  describe('the reason of an annual change', () => {
    const item = reviewItem({ id: 'b-boll', categoryId: 'bollette', categoryName: 'Bollette Okapi', amount: 2400, period: 'annual' });
    const spent = { bollette: [...new Array(11).fill(140), 100] };
    // The year before counted five months: too short to be told.
    const SHORT_PREVIOUS = { stipendio: [0, 0, 0, 0, 0, 0, 0, 2000, 2000, 2000, 2000, 2000] };

    it('has its two strings, with and without «il budget di oggi»', () => {
      expect(reasonOf(run({ items: [item], months: spent, previousMonths: SHORT_PREVIOUS }), 'b-boll')).toBe('Nel 2026 hai speso 1640 € su 2400 €.');
      expect(reasonOf(run({ items: [item], months: spent, previousMonths: SHORT_PREVIOUS }, ['b-boll']), 'b-boll')).toBe(
        'Nel 2026 hai speso 1640 € su 2400 €, il budget di oggi.',
      );
    });

    it('tells the year before: nothing spent, or its total and the held cut', () => {
      expect(reasonOf(run({ items: [item], months: spent, previousMonths: PREVIOUS }), 'b-boll')).toBe(
        'Nel 2026 hai speso 1640 € su 2400 €. Nel 2025 non avevi speso nulla.',
      );
      expect(reasonOf(run({ items: [item], months: spent, previousMonths: { bollette: flatYear(150) } }), 'b-boll')).toBe(
        'Nel 2026 hai speso 1640 € su 2400 €. Nel 2025 erano 1800 €. Non scendo oltre: nel 2025 ne servivano 1800 €.',
      );
    });
  });

  it('gives a new budget its move and its reason, monthly and annual', () => {
    const review = run({ items: [], months: { alimentari: months(10, 200), vacanze: months(6, 300) }, previousMonths: PREVIOUS });
    const [monthly, annual] = review.proposals;
    expect(monthly.kind === 'new' && annual.kind === 'new').toBe(true);
    if (monthly.kind !== 'new' || annual.kind !== 'new') return;
    expect(flatten(describeBudgetReviewMove(monthly))).toBe('Nuovo budget: 200 € al mese');
    expect(flatten(describeBudgetReviewNewReason(monthly.line, YEAR))).toBe(
      'Nel 2026 hai speso 2000 € in Alimentari, in 10 mesi su 12; un mese tipico (la mediana) è stato 200 €. Con 200 € al mese saresti rimasto dentro in 12 mesi su 12.',
    );
    expect(flatten(describeBudgetReviewMove(annual))).toBe("Nuovo budget: 1800 € all'anno");
    expect(flatten(describeBudgetReviewNewReason(annual.line, YEAR))).toBe(
      'Nel 2026 hai speso 1800 € in Vacanze, in 6 mesi su 12: spese sparse, per questo il budget è annuale.',
    );
  });

  describe('the verdict', () => {
    it('says the year has no row, or too few months', () => {
      expect(describeBudgetReviewVerdict(run({ items: [], months: {} }))).toBe(
        "Nel 2026 non c'è nessun movimento registrato: non ho nulla su cui rivedere i budget.",
      );
      expect(describeBudgetReviewVerdict(run({ items: [], months: { stipendio: months(0, 0).map((_, index) => (index === 11 ? 2000 : 0)) } }))).toBe(
        'Il 2026 ha solo 1 mese registrato: troppo pochi per proporre un importo.',
      );
      expect(describeBudgetReviewVerdict(run({ items: [], months: { stipendio: [0, 0, 0, 0, 0, 0, 0, 2000, 2000, 2000, 2000, 2000] } }))).toBe(
        'Il 2026 ha solo 5 mesi registrati: troppo pochi per proporre un importo.',
      );
    });

    it('says there is nothing to review, or that the budgets held', () => {
      expect(describeBudgetReviewVerdict(run({ items: [], months: PREVIOUS, previousMonths: PREVIOUS }))).toBe('Non ci sono budget di spesa da rivedere.');
      expect(
        describeBudgetReviewVerdict(run({ items: [reviewItem({ id: 'b-alim', categoryId: 'alimentari', categoryName: 'Alimentari', amount: 300 })], months: { alimentari: flatYear(300) }, previousMonths: PREVIOUS })),
      ).toBe('Nel 2026 i budget hanno tenuto: nessuno da cambiare.');
    });

    it('counts the new budgets of an account with none, and every kind of move', () => {
      expect(describeBudgetReviewVerdict(run({ items: [], months: { alimentari: months(10, 200) }, previousMonths: PREVIOUS }))).toBe(
        'Nel 2026 non avevi budget di spesa: 1 da aggiungere.',
      );
      const review = run({
        items: [
          reviewItem({ id: 'b-alim', categoryId: 'alimentari', categoryName: 'Alimentari', amount: 100 }),
          reviewItem({ id: 'b-vac', categoryId: 'vacanze', categoryName: 'Vacanze', amount: 900 }),
          reviewItem({ id: 'b-pal', categoryId: 'palestra', categoryName: 'Palestra', amount: 300 }),
        ],
        months: { alimentari: flatYear(300), vacanze: flatYear(300), palestra: flatYear(300), bollette: flatYear(50) },
        previousMonths: PREVIOUS,
      });
      expect(describeBudgetReviewVerdict(review)).toBe("Nel 2026 1 budget su 3 resta com'è: 1 da alzare, 1 da abbassare e 1 da aggiungere.");
    });

    it('counts all twenty-five changes, not the twenty proposals', () => {
      const categories = Array.from({ length: 25 }, (_, index): ReviewCategorySpec => ({ id: `c${index}`, name: `Voce ${index}`, type: 'fixed' }));
      const review = run({
        categories,
        items: categories.map((category, index) => reviewItem({ id: `b${index}`, categoryId: category.id, categoryName: category.name, amount: 100, order: index })),
        months: Object.fromEntries(categories.map((category) => [category.id, flatYear(300)])),
        previousMonths: { c0: flatYear(300) },
      });
      expect(review.proposals).toHaveLength(20);
      expect(review.overflow).toBe(5);
      expect(describeBudgetReviewVerdict(review)).toBe('Nel 2026 0 budget su 25 restano come sono: 25 da alzare.');
    });
  });

  describe('the closing lines', () => {
    it('names a type-scope budget by its type, «Il budget» first', () => {
      const review = run({
        items: [reviewItem({ id: 't-var', scope: 'type', expenseType: 'variable', amount: 100 })],
        months: { palestra: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 500, 500] },
        previousMonths: PREVIOUS,
      });
      expect(review.lines[0].label).toBe('Spese Non Necessarie');
      expect(describeBudgetReviewClosing(review)[0]).toBe('Il budget Spese Non Necessarie ha spese in 2 mesi su 12: un budget annuale lo seguirebbe meglio.');
    });

    it('tells a seasonal budget kept in line apart from the ones simply in line, and drops the last line with no proposal', () => {
      const review = run({
        items: [
          reviewItem({ id: 'b-vac', categoryId: 'vacanze', categoryName: 'Vacanze', amount: 100 }),
          reviewItem({ id: 'b-alim', categoryId: 'alimentari', categoryName: 'Alimentari', amount: 300 }),
        ],
        // Nine months at 100 €, three at 500 € that hold 62,5% of the year: kept, but seasonal.
        months: { vacanze: [100, 100, 100, 100, 100, 100, 500, 500, 500, 100, 100, 100], alimentari: flatYear(300) },
        previousMonths: PREVIOUS,
      });
      expect(review.proposals).toEqual([]);
      expect(describeBudgetReviewClosing(review)).toEqual([
        'In linea con il 2026: Alimentari.',
        'Il budget Vacanze è in linea, ma le spese sono concentrate in 3 mesi: un budget annuale lo seguirebbe meglio.',
      ]);
    });

    // Hand-built: every group of the closing at once, two members each where the sentence has a plural.
    const line = (label: string, outcome: BudgetReview['lines'][number]['outcome'], seasonalMonths: number | null = null): BudgetReview['lines'][number] => ({
      itemId: label, label, period: 'monthly', current: 100, currentIsTodays: false, counted: 12, months: flatYear(100), total: 1200, median: 100,
      overMonths: 0, coveredAtTarget: null, previousTotal: null, previousFloor: null, payoffs: [], seasonalMonths, outcome,
    });
    const full: BudgetReview = {
      year: YEAR,
      counted: 12,
      lines: [
        line('Alimentari', { kind: 'keep', reason: 'in-line' }),
        line('Vacanze', { kind: 'keep', reason: 'held' }),
        line('Palestra', { kind: 'keep', reason: 'sparse' }, 2),
        line('Bollette Okapi', { kind: 'keep', reason: 'in-line' }, 3),
        line('Auto Narvalo', { kind: 'no-spend' }),
        line('Cinema Axolotl', { kind: 'keep', reason: 'in-line' }),
      ],
      proposals: [],
      overflow: 2,
      incomeTargets: 1,
      orphans: 2,
    };
    full.proposals = [{ ref: 'b1', kind: 'change', line: full.lines[0], direction: 'raise', target: 200 }];

    it('says every group in a fixed order', () => {
      expect(describeBudgetReviewClosing(full)).toEqual([
        'In linea con il 2026: Alimentari e Cinema Axolotl.',
        'Fermi dove sono per quanto speso nel 2025: Vacanze.',
        'Il budget Palestra ha spese in 2 mesi su 12: un budget annuale lo seguirebbe meglio.',
        'Il budget Bollette Okapi è in linea, ma le spese sono concentrate in 3 mesi: un budget annuale lo seguirebbe meglio.',
        'Senza spese nel 2026: Auto Narvalo. Restano nella scheda Budget: la revisione non toglie nulla.',
        'Altri 2 budget cambierebbero: li trovi rivedendo i budget dopo aver confermato questi.',
        'Gli obiettivi di entrata non sono rivisti.',
        '2 budget puntano a una categoria che non esiste più: li trovi nella scheda Budget.',
        'I nuovi importi valgono da adesso; dicembre è già stato misurato sui vecchi.',
      ]);
    });

    it('says one overflow and one orphan in the singular, and drops each empty group', () => {
      expect(describeBudgetReviewClosing({ ...full, lines: [], overflow: 1, incomeTargets: 0, orphans: 1 })).toEqual([
        'Un altro budget cambierebbe: lo trovi rivedendo i budget dopo aver confermato questi.',
        'Un budget punta a una categoria che non esiste più: lo trovi nella scheda Budget.',
        'I nuovi importi valgono da adesso; dicembre è già stato misurato sui vecchi.',
      ]);
      expect(describeBudgetReviewClosing({ ...full, lines: [], proposals: [], overflow: 0, incomeTargets: 0, orphans: 0 })).toEqual([]);
    });
  });

  it('says the ceiling a raise lifts, and when the review opens', () => {
    expect(flatten(describeBudgetReviewCeiling(2000, 2060))).toBe('Per restare nel tetto, Conferma porta anche il tetto del mese da 2000 € a 2060 €.');
    expect(describeBudgetReviewTooEarly(2026)).toBe('La revisione del 2026 si apre il 4 gennaio, dopo le email di dicembre.');
  });

  it('says why a card can no longer apply its proposal, one sentence per refusal', () => {
    expect(describeBudgetReviewRefusal({ status: 'gone' }, 'monthly')).toBe('Questo budget non è più nella scheda Budget: la proposta non si applica.');
    expect(flatten(describeBudgetReviewRefusal({ status: 'changed', currentAmount: 500 }, 'monthly'))).toBe("L'importo è cambiato dopo la revisione: oggi è 500 € al mese. Chiedi una nuova revisione.");
    expect(flatten(describeBudgetReviewRefusal({ status: 'changed', currentAmount: 1200 }, 'annual'))).toBe("L'importo è cambiato dopo la revisione: oggi è 1200 € all'anno. Chiedi una nuova revisione.");
    expect(describeBudgetReviewRefusal({ status: 'exists' }, 'annual')).toBe('La categoria ha già un budget: lo trovi nella scheda Budget.');
    expect(describeBudgetReviewRefusal({ status: 'invalid-before' }, 'monthly')).toBe('I budget mensili superano già il tetto del mese: sistemali nella scheda Budget, poi torna qui.');
  });

  it('says what a confirmed card wrote, a change or a new budget, with its period', () => {
    expect(flatten(describeBudgetReviewWritten('change', 450, 'monthly'))).toBe('Budget portato a 450 € al mese');
    expect(flatten(describeBudgetReviewWritten('new', 180, 'monthly'))).toBe('Budget creato: 180 € al mese');
    expect(flatten(describeBudgetReviewWritten('new', 600, 'annual'))).toBe("Budget creato: 600 € all'anno");
  });

  it('invites the review of the closed year: the tile and the card, and the yearly email that names the day', () => {
    expect(describeBudgetReviewInvite(2026)).toBe(
      "Il 2026 è chiuso: l'Assistente rilegge le spese dell'anno e propone, budget per budget, che cosa alzare e che cosa abbassare. Ogni proposta la confermi tu.",
    );
    expect(describeBudgetReviewEmailLine(2026)).toBe(
      "Dal 4 gennaio puoi rivedere i budget sul 2026 con l'Assistente: l'invito ti aspetta in Cashflow › Budget.",
    );
  });
});
