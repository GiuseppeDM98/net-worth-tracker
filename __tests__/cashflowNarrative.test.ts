/**
 * Tests for lib/utils/cashflowNarrative.ts — the words of Cashflow › Tracciamento: the
 * verdict that answers «come sta andando il mese (o il periodo)?» and the reading line of
 * every tile. Pure; chartService's Firebase chain is mocked exactly like
 * __tests__/overviewNarrative.test.ts does.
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

import type { Period } from '@/lib/utils/period';
import { narrativeToText, splitVerdict, type Narrative } from '@/lib/utils/narrative';
import type { MonthFlow, PeriodCashflowTotals, SavingsHistory, ScheduledSlice } from '@/lib/utils/tracciamentoSummary';
import {
  TRACKING_CLOSED_ASIDES,
  TRACKING_REST_LABEL_CLOSING,
  TRACKING_REST_LABEL_FIGURES,
  describeTrackingScope,
  scheduledScope,
  buildCashflowVerdict,
  describeCategoryShare,
  baselineAfter,
  describeComparisonPhrase,
  describeDeficitMonths,
  describeFlowWindow,
  describeMonthWindow,
  describeMovements,
  describeScheduledHorizon,
  scheduledSentence,
  describeMovementsCount,
  describeNoIncomeCategory,
  describeSavingsBar,
  describePeriodCashflow,
  describePeriodSubject,
  describePreviousPeriodLabel,
  describeProjectionReference,
  describeSavingsHistory,
  describeTrackingClosedAnswers,
  type CashflowVerdictInput,
} from '@/lib/utils/cashflowNarrative';
import { closedVerdictViolations, composeClosedVerdict } from '@/lib/utils/closedVerdict';
import { TRACKING_SECTION_IDS, selectTracciamentoStrip, summarizePeriodCashflow, summarizeSavingsHistory } from '@/lib/utils/tracciamentoSummary';
import { readSavings } from '@/lib/utils/savingsRate';
import type { Expense } from '@/types/expenses';

// Intl 'it-IT' puts a no-break space before "€" and leaves four-digit amounts ungrouped
// (CLDR minimumGroupingDigits = 2): expectations are written the way the screen prints
// them, with the nbsp flattened to a plain space for readability.
const plain = (narrative: Narrative | null) => (narrative ? narrativeToText(narrative).replace(/ /g, ' ') : null);

const NOW = new Date(2026, 7, 22, 12);
const AUGUST: Period = { kind: 'month', year: 2026, month: 8 };

const TOTALS: PeriodCashflowTotals = { income: 4850, expenses: 2910, net: 1940, savingsRate: 40, coverageRatio: 1.6667, transferCount: 0 };

/** Nothing scheduled — the default for a period that has already happened. */
const NOTHING_SCHEDULED: ScheduledSlice = { count: 0, expenses: 0, income: 0, throughMonth: null };

const INPUT: CashflowVerdictInput = {
  period: AUGUST,
  now: NOW,
  totals: TOTALS,
  delta: { income: 3.19, expenses: -6.43 },
  scheduled: NOTHING_SCHEDULED,
};

describe('the ytd period in words', () => {
  const YTD: Period = { kind: 'ytd', year: 2026, throughMonth: 8 };

  it('should name itself «finora», never as the bare year', () => {
    const subject = describePeriodSubject(YTD, NOW);
    expect(subject.subject).toBe('Il 2026 finora');
    expect(subject.inPeriod).toBe('nel 2026 finora');
    expect(subject.ongoing).toBe(true);
    // The whole year is a different subject.
    expect(describePeriodSubject({ kind: 'year', year: 2026 }, NOW).subject).toBe('Il 2026');
  });

  it('should compare against the same months of the previous year', () => {
    expect(describeComparisonPhrase(YTD, NOW)).toBe('su gen–ago 2025');
    expect(describePreviousPeriodLabel(YTD, NOW)).toBe('gen–ago 2025');
  });

  it('should name January as one month, never as a range', () => {
    const january = new Date(2027, 0, 20, 12);
    const ytd: Period = { kind: 'ytd', year: 2027, throughMonth: 1 };
    expect(describeComparisonPhrase(ytd, january)).toBe('su gennaio 2026');
    expect(describePreviousPeriodLabel(ytd, january)).toBe('gennaio 2026');
  });

  it('should open the verdict with its own subject', () => {
    const verdict = buildCashflowVerdict({ ...INPUT, period: YTD });
    expect(verdict.headline).toBe('Il 2026 finora sta andando bene.');
    expect(plain(verdict.sentence)).toContain('Nel 2026 finora hai messo da parte');
  });
});

describe('describePeriodSubject', () => {
  it('should name the current month as ongoing, with the euphonic "ad"', () => {
    expect(describePeriodSubject(AUGUST, NOW)).toEqual({ subject: 'Agosto', inPeriod: 'ad agosto', ongoing: true });
    expect(describePeriodSubject({ kind: 'month', year: 2026, month: 5 }, NOW)).toEqual({ subject: 'Maggio', inPeriod: 'a maggio', ongoing: false });
  });

  it('should add the year to a month of another year', () => {
    expect(describePeriodSubject({ kind: 'month', year: 2025, month: 8 }, NOW)).toEqual({
      subject: 'Agosto 2025',
      inPeriod: 'ad agosto 2025',
      ongoing: false,
    });
  });

  it('should name a year and a custom range', () => {
    expect(describePeriodSubject({ kind: 'year', year: 2026 }, NOW)).toEqual({ subject: 'Il 2026', inPeriod: 'nel 2026', ongoing: true });
    expect(describePeriodSubject({ kind: 'year', year: 2024 }, NOW)).toEqual({ subject: 'Il 2024', inPeriod: 'nel 2024', ongoing: false });
    expect(describePeriodSubject({ kind: 'custom', from: new Date(2026, 5, 1), to: new Date(2026, 8, 30) }, NOW)).toEqual({
      subject: 'Il periodo',
      inPeriod: 'nel periodo',
      ongoing: true,
    });
    expect(describePeriodSubject({ kind: 'custom', from: new Date(2026, 5, 1), to: new Date(2026, 6, 31) }, NOW).ongoing).toBe(false);
  });
});

describe('describeComparisonPhrase', () => {
  it('should name the previous month, the previous year, and nothing for a custom range', () => {
    // A closed month against the whole previous month.
    expect(describeComparisonPhrase({ kind: 'month', year: 2026, month: 7 }, NOW)).toBe('su giugno');
    expect(describeComparisonPhrase({ kind: 'month', year: 2026, month: 1 }, NOW)).toBe('su dicembre');
    expect(describeComparisonPhrase({ kind: 'year', year: 2025 }, NOW)).toBe('sul 2024');
    expect(describeComparisonPhrase({ kind: 'custom', from: NOW, to: NOW }, NOW)).toBeNull();
  });

  it('should compare a year still running with the same months of the previous year', () => {
    expect(describeComparisonPhrase({ kind: 'year', year: 2026 }, NOW)).toBe('su gen–ago 2025');
    expect(describePreviousPeriodLabel({ kind: 'year', year: 2026 }, NOW)).toBe('gen–ago 2025');
  });

  it('should compare the month in progress with the same days of the previous month, and say so', () => {
    // NOW is the 22nd: the delta covers 1–22 August against 1–22 July, never a whole July.
    expect(describeComparisonPhrase(AUGUST, NOW)).toBe('sui primi 22 giorni di luglio');
    expect(describePreviousPeriodLabel(AUGUST, NOW)).toBe('1–22 lug');
    // The 1st compares one day; the 31st of a month after a 30-day one clamps to that month's length.
    expect(describeComparisonPhrase(AUGUST, new Date(2026, 7, 1, 12))).toBe('sul primo giorno di luglio');
    expect(describePreviousPeriodLabel(AUGUST, new Date(2026, 7, 1, 12))).toBe('1 lug');
    expect(describeComparisonPhrase({ kind: 'month', year: 2026, month: 10 }, new Date(2026, 9, 31, 12))).toBe('sui primi 30 giorni di settembre');
    // A month not yet begun has nothing lived to compare: no phrase, no caption.
    expect(describeComparisonPhrase({ kind: 'month', year: 2026, month: 11 }, NOW)).toBeNull();
    expect(describePreviousPeriodLabel({ kind: 'month', year: 2026, month: 11 }, NOW)).toBeNull();
  });

  it('should give the bare previous label for a delta caption and the capitalised row label for a projection', () => {
    expect(describePreviousPeriodLabel({ kind: 'month', year: 2026, month: 7 }, NOW)).toBe('giugno');
    expect(describePreviousPeriodLabel({ kind: 'year', year: 2025 }, NOW)).toBe('2024');
    expect(describePreviousPeriodLabel({ kind: 'custom', from: NOW, to: NOW }, NOW)).toBeNull();
    expect(describeProjectionReference(AUGUST)).toBe('A luglio');
    expect(describeProjectionReference({ kind: 'month', year: 2026, month: 9 })).toBe('Ad agosto');
    expect(describeProjectionReference({ kind: 'year', year: 2026 })).toBeNull();
  });
});

describe('buildCashflowVerdict', () => {
  it('should say a deficit beyond the savings floor in euros, never as «senza entrate» (V7)', () => {
    // 3 € in and 500 € out: the rate is not a rate (owner, 2026-11-12), but there was income.
    const totals = summarizePeriodCashflow([{ type: 'income', amount: 3 }, { type: 'variable', amount: -500 }] as Expense[]);
    const verdict = buildCashflowVerdict({ ...INPUT, totals, delta: null });
    expect(verdict.headline).toBe('Ad agosto hai speso più di quanto è entrato.');
    expect(verdict.tone).toBe('negative');
    expect(plain(verdict.sentence)).toContain('le spese superano le entrate di 497 €: entrate 3 €, spese 500 €');
    expect(plain(verdict.sentence)).not.toContain('%');
  });

  it('should praise a month saving 20% or more and state every figure in the sentence', () => {
    const verdict = buildCashflowVerdict(INPUT);

    expect(verdict.headline).toBe('Agosto sta andando bene.');
    expect(verdict.tone).toBe('positive');
    expect(plain(verdict.sentence)).toBe(
      'Ad agosto hai messo da parte il 40% (1940 €): entrate 4850 €, spese 2910 €, in calo del 6,4% sui primi 22 giorni di luglio.',
    );
  });

  it('should judge what has HAPPENED and let a second sentence say where the calendar takes it', () => {
    // 4850/2910 for the month, of which 500 € of income and 1850 € of spending are still ahead:
    // the lived part is 4350/1060, and that is what the first sentence and the tone judge.
    const both = buildCashflowVerdict({ ...INPUT, scheduled: { count: 3, expenses: 1850, income: 500, throughMonth: 12 } });
    expect(both.headline).toBe('Agosto sta andando bene.');
    expect(plain(both.sentence)).toBe(
      'Ad agosto finora hai messo da parte il 76% (3290 €): entrate 4350 €, spese 1060 €, in calo del 6,4% sui primi 22 giorni di luglio. Con 1850 € di spese e 500 € di entrate già in calendario da qui a fine mese, il mese chiude a +1940 € (il 40%).',
    );

    // A slice with a count but no amounts (transfers only) is no calendar: one sentence.
    const transfersOnly = buildCashflowVerdict({ ...INPUT, scheduled: { count: 1, expenses: 0, income: 0, throughMonth: 9 } });
    expect(plain(transfersOnly.sentence)).not.toContain('in calendario');
    expect(plain(transfersOnly.sentence)).not.toContain('finora');
  });

  it('should take its tone from the lived part, not from a salary dated tomorrow', () => {
    // The mirror on 2026-09-14: 2758 € of income of which 2456 € dated the 15th; 1953 € of
    // spending of which 1297 € ahead. Lived: 302 € in, 656 € out — a deficit, whatever the month closes at.
    const september: Period = { kind: 'month', year: 2026, month: 9 };
    const now = new Date(2026, 8, 14, 12);
    const verdict = buildCashflowVerdict({
      period: september,
      now,
      totals: { income: 2758, expenses: 1953, net: 805, savingsRate: 29.19, coverageRatio: 1.41, transferCount: 0 },
      delta: null,
      scheduled: { count: 7, expenses: 1297, income: 2456, throughMonth: 9 },
    });
    expect(verdict.headline).toBe('A settembre hai speso più di quanto è entrato.');
    expect(verdict.tone).toBe('negative');
    expect(plain(verdict.sentence)).toBe(
      'A settembre finora le spese superano le entrate di 354 €: entrate 302 €, spese 656 €. Con 1297 € di spese e 2456 € di entrate già in calendario da qui a fine mese, il mese chiude a +805 € (il 29%).',
    );
  });

  it('should name the EMPTY side of the calendar — instalments are materialised, salaries are not', () => {
    // «Quest'anno» on the mirror: 2510 € of instalments from October to December and no income
    // scheduled, which took the year's rate from 10% to 4%. The sentence must say why.
    const year: Period = { kind: 'year', year: 2026 };
    const now = new Date(2026, 8, 14, 12);
    const verdict = buildCashflowVerdict({
      period: year,
      now,
      totals: { income: 41531, expenses: 39868, net: 1663, savingsRate: 4.0, coverageRatio: 1.04, transferCount: 0 },
      delta: { income: -4.1, expenses: 34.4 },
      scheduled: { count: 12, expenses: 3806, income: 2456, throughMonth: 12 },
    });
    // The lived part: 41.531 − 2456 in, 39.868 − 3806 out.
    expect(plain(verdict.sentence)).toContain("Nel 2026 finora hai messo da parte l'8% (3013 €): entrate 39.075 €, spese 36.062 €, in aumento del 34,4% su gen–set 2025.");
    expect(plain(verdict.sentence)).toContain("Con 3806 € di spese e 2456 € di entrate già in calendario da qui a fine anno, l'anno chiude a +1663 € (il 4%).");

    const noIncomeAhead = buildCashflowVerdict({
      period: year,
      now,
      totals: { income: 41531, expenses: 39868, net: 1663, savingsRate: 4.0, coverageRatio: 1.04, transferCount: 0 },
      delta: null,
      scheduled: { count: 9, expenses: 3806, income: 0, throughMonth: 12 },
    });
    expect(plain(noIncomeAhead.sentence)).toContain("Con 3806 € di spese già in calendario da qui a fine anno e nessuna entrata attesa, l'anno chiude a +1663 € (il 4%).");
    const noSpendingAhead = buildCashflowVerdict({ ...INPUT, scheduled: { count: 1, expenses: 0, income: 500, throughMonth: 8 } });
    expect(plain(noSpendingAhead.sentence)).toContain('Con 500 € di entrate già in calendario da qui a fine mese e nessuna spesa attesa, il mese chiude a +1940 € (il 40%).');
  });

  it('should say «not yet» for a period nothing has happened in, and close on what the calendar holds', () => {
    // A year the picker offers only because an instalment plan reaches it.
    const verdict = buildCashflowVerdict({
      period: { kind: 'year', year: 2043 },
      now: NOW,
      totals: { income: 0, expenses: 229, net: -229, savingsRate: null, coverageRatio: null, transferCount: 0 },
      delta: null,
      scheduled: { count: 2, expenses: 229, income: 0, throughMonth: 3 },
    });
    expect(verdict.headline).toBe('Nessun movimento ancora nel 2043.');
    expect(verdict.tone).toBe('neutral');
    expect(plain(verdict.sentence)).toBe("Con 229 € di spese già in calendario da qui a fine 2043 e nessuna entrata attesa, l'anno chiude con 229 € di spese e nessuna entrata.");

    // A deficit the calendar does not repair keeps its sign.
    const deficit = buildCashflowVerdict({
      ...INPUT,
      totals: { income: 1000, expenses: 1300, net: -300, savingsRate: -30, coverageRatio: 0.77, transferCount: 0 },
      delta: null,
      scheduled: { count: 1, expenses: 200, income: 0, throughMonth: 8 },
    });
    expect(plain(deficit.sentence)).toContain('il mese chiude a −300 €.');
  });

  it('should conjugate a future period as not yet happened, never as gone', () => {
    expect(describePeriodSubject({ kind: 'year', year: 2043 }, NOW).ongoing).toBe(true);
    expect(describePeriodSubject({ kind: 'month', year: 2026, month: 11 }, NOW).ongoing).toBe(true);
    expect(describePeriodSubject({ kind: 'month', year: 2027, month: 1 }, NOW).ongoing).toBe(true);
    expect(buildCashflowVerdict({ ...INPUT, period: { kind: 'month', year: 2026, month: 11 }, delta: null }).headline).toBe('Novembre sta andando bene.');
  });

  it('should use the past tense for a closed month and a year', () => {
    expect(buildCashflowVerdict({ ...INPUT, period: { kind: 'month', year: 2026, month: 5 } }).headline).toBe('Maggio è andato bene.');
    expect(buildCashflowVerdict({ ...INPUT, period: { kind: 'year', year: 2025 } }).headline).toBe('Il 2025 è andato bene.');
    expect(buildCashflowVerdict({ ...INPUT, period: { kind: 'year', year: 2026 } }).headline).toBe('Il 2026 sta andando bene.');
  });

  it('should read a thin margin as neutral', () => {
    const verdict = buildCashflowVerdict({ ...INPUT, totals: { ...TOTALS, expenses: 4400, net: 450, savingsRate: 9.28 } });

    expect(verdict.headline).toBe('Agosto tiene, ma con poco margine.');
    expect(verdict.tone).toBe('neutral');
    expect(plain(verdict.sentence)).toContain('hai messo da parte il 9% (450 €)');
  });

  it('should call a deficit by its name, with the figures still in the sentence', () => {
    const deficit = { income: 4850, expenses: 5200, net: -350, savingsRate: -7.2, coverageRatio: 0.93, transferCount: 0 };
    const verdict = buildCashflowVerdict({ ...INPUT, totals: deficit, delta: { income: 3.19, expenses: 12.5 } });

    expect(verdict.headline).toBe('Ad agosto hai speso più di quanto è entrato.');
    expect(verdict.tone).toBe('negative');
    expect(plain(verdict.sentence)).toBe(
      'Ad agosto le spese superano le entrate di 350 €: entrate 4850 €, spese 5200 €, in aumento del 12,5% sui primi 22 giorni di luglio.',
    );
    // A closed period takes the past tense, like the headline does.
    expect(plain(buildCashflowVerdict({ ...INPUT, period: { kind: 'month', year: 2026, month: 5 }, totals: deficit, delta: null }).sentence)).toBe(
      'A maggio le spese hanno superato le entrate di 350 €: entrate 4850 €, spese 5200 €.',
    );
  });

  it('should drop the comparison clause when there is no previous period or no base', () => {
    expect(plain(buildCashflowVerdict({ ...INPUT, delta: null }).sentence)).toBe(
      'Ad agosto hai messo da parte il 40% (1940 €): entrate 4850 €, spese 2910 €.',
    );
    expect(plain(buildCashflowVerdict({ ...INPUT, delta: { income: 3, expenses: null } }).sentence)).toBe(
      'Ad agosto hai messo da parte il 40% (1940 €): entrate 4850 €, spese 2910 €.',
    );
    expect(plain(buildCashflowVerdict({ ...INPUT, delta: { income: 3, expenses: 0 } }).sentence)).toBe(
      'Ad agosto hai messo da parte il 40% (1940 €): entrate 4850 €, spese 2910 €, invariate sui primi 22 giorni di luglio.',
    );
    // A change that prints as 0,0% is no change: the direction follows the printed figure.
    expect(plain(buildCashflowVerdict({ ...INPUT, delta: { income: 3, expenses: 0.04 } }).sentence)).toContain('spese 2910 €, invariate sui primi 22 giorni di luglio.');
  });

  it('should not invent a rate without income', () => {
    const verdict = buildCashflowVerdict({
      ...INPUT,
      totals: { income: 0, expenses: 2910, net: -2910, savingsRate: null, coverageRatio: null, transferCount: 0 },
      delta: { income: null, expenses: -6.43 },
    });

    expect(verdict.headline).toBe('Ad agosto hai speso senza entrate.');
    expect(verdict.tone).toBe('negative');
    expect(plain(verdict.sentence)).toBe('Ad agosto nessuna entrata: spese 2910 €, in calo del 6,4% sui primi 22 giorni di luglio.');
  });

  // A bond's accrued interest paid with no salary yet (owner, 2026-12-27): until then «nessuna entrata».
  it('should say an income below zero with its figure, never as no income', () => {
    const below = { income: -510, expenses: 800, net: -1310, savingsRate: null, coverageRatio: null, transferCount: 0 };
    const verdict = buildCashflowVerdict({ ...INPUT, totals: below, delta: null });
    expect(verdict.headline).toBe('Ad agosto le entrate sono sotto zero.');
    expect(verdict.tone).toBe('negative');
    expect(plain(verdict.sentence)).toBe('Ad agosto le entrate fanno −510 €, le spese 800 €.');

    const alone = buildCashflowVerdict({ ...INPUT, totals: { ...below, expenses: 0, net: -510 }, delta: null });
    expect(alone.headline).toBe('Ad agosto le entrate sono sotto zero.');
    expect(alone.tone).toBe('negative');
    expect(plain(alone.sentence)).toBe('Ad agosto le entrate fanno −510 €, le spese 0 €.');
  });

  it('should close a period below zero on its net, and name a calendar whose income is below zero', () => {
    const below = { income: -510, expenses: 800, net: -1310, savingsRate: null, coverageRatio: null, transferCount: 0 };
    const ahead = buildCashflowVerdict({ ...INPUT, totals: below, scheduled: { count: 1, expenses: 300, income: 0, throughMonth: 8 }, delta: null });
    expect(plain(ahead.sentence)).toContain('e nessuna entrata attesa, il mese chiude a −1310 €.');
    const negativeAhead = buildCashflowVerdict({ ...INPUT, totals: below, scheduled: { count: 1, expenses: 0, income: -510, throughMonth: 8 }, delta: null });
    expect(negativeAhead.headline).toBe('Ad agosto hai speso senza entrate.');
    expect(plain(negativeAhead.sentence)).toContain('Con −510 € di entrate già in calendario');
    expect(plain(negativeAhead.sentence)).toContain('e nessuna spesa attesa, il mese chiude a −1310 €.');
  });

  it('should name the income of a tile without a category above zero', () => {
    expect(plain([{ text: describeNoIncomeCategory(-510, 'nel periodo') }])).toBe('Le entrate nel periodo fanno −510 €: nessuna categoria sopra zero.');
    expect(describeNoIncomeCategory(0, 'nel periodo')).toBe('Nessuna entrata registrata nel periodo.');
    expect(plain([{ text: describeSavingsBar(readSavings(-510, 800), 'Dic', false) }])).toBe('Dic: entrate sotto zero, −1310 €');
  });

  it('should say when there is nothing to judge, without denying the transfers', () => {
    const empty = { income: 0, expenses: 0, net: 0, savingsRate: null, coverageRatio: null, transferCount: 0 };
    const verdict = buildCashflowVerdict({ ...INPUT, totals: empty, delta: null });

    expect(verdict.headline).toBe('Nessuna entrata né spesa ad agosto.');
    expect(verdict.tone).toBe('neutral');
    expect(plain(verdict.sentence)).toBe('Nessun movimento registrato.');
    expect(plain(buildCashflowVerdict({ ...INPUT, totals: { ...empty, transferCount: 2 }, delta: null }).sentence)).toBe(
      'Solo 2 trasferimenti tra i tuoi conti.',
    );
    expect(plain(buildCashflowVerdict({ ...INPUT, totals: { ...empty, transferCount: 1 }, delta: null }).sentence)).toBe(
      'Solo 1 trasferimento tra i tuoi conti.',
    );
  });

  it('should pick the article from the printed percentage', () => {
    const eight = buildCashflowVerdict({ ...INPUT, totals: { ...TOTALS, savingsRate: 8.4 } });
    expect(plain(eight.sentence)).toContain("hai messo da parte l'8%");
    const zero = buildCashflowVerdict({ ...INPUT, totals: { ...TOTALS, savingsRate: 0.3 } });
    expect(plain(zero.sentence)).toContain('hai messo da parte lo 0%');
  });
});

/**
 * Where a phone cuts the verdict (since 2026-10-12; The Binding-Clause Rule, and with no strip the
 * sentence whole) and the scope line under the strip. Seen red on 2026-10-12 with `leadLength` set to the
 * first sentence in every branch (the no-calendar case then kept «Ad agosto hai messo da parte…»
 * on the first screen beside the three cells that restate it), and with `describeTrackingScope`
 * returning `null` whatever the slice.
 */
describe('the phone cut of the verdict and the scope line', () => {
  const CALENDAR: ScheduledSlice = { count: 3, expenses: 1850, income: 500, throughMonth: 12 };

  it('should hide the whole sentence behind «Il perché · le cifre del periodo» without a calendar', () => {
    const verdict = buildCashflowVerdict(INPUT);
    expect(verdict.leadLength).toBe(0);
    expect(verdict.restLabel).toBe(TRACKING_REST_LABEL_FIGURES);
    const split = splitVerdict(verdict);
    expect(split.lead).toEqual([]);
    expect(plain(split.rest)).toBe(plain(verdict.sentence));
  });

  it('should hide the lone calendar sentence the same way when nothing has happened yet', () => {
    const verdict = buildCashflowVerdict({
      ...INPUT,
      totals: { income: 1850, expenses: 1850, net: 0, savingsRate: 0, coverageRatio: 1, transferCount: 0 },
      scheduled: { count: 2, expenses: 1850, income: 1850, throughMonth: 8 },
    });
    expect(plain(verdict.sentence)).toMatch(/^Con /);
    expect(verdict.leadLength).toBe(0);
    expect(verdict.restLabel).toBe(TRACKING_REST_LABEL_FIGURES);
  });

  it('should keep the lived sentence and hide where the calendar takes it, with a calendar and a lived part', () => {
    const verdict = buildCashflowVerdict({ ...INPUT, scheduled: CALENDAR });
    const split = splitVerdict(verdict);
    expect(plain(split.lead)).toBe('Ad agosto finora hai messo da parte il 76% (3290 €): entrate 4350 €, spese 1060 €, in calo del 6,4% sui primi 22 giorni di luglio.');
    expect(plain(split.rest)).toBe(' Con 1850 € di spese e 500 € di entrate già in calendario da qui a fine mese, il mese chiude a +1940 € (il 40%).');
    expect(split.restLabel).toBe(TRACKING_REST_LABEL_CLOSING);
    // The cut falls on the sentence boundary: the lead ends with the full stop, the rest opens the next sentence.
    expect(verdict.sentence[verdict.leadLength! - 1].text).toBe('.');
  });

  // Seen red on 2026-12-24 with the title-only label dropped from the return with a calendar.
  it('should respect the closed contract with its strip, and name both sentences when the first is too long', () => {
    const closed = (overrides: Partial<CashflowVerdictInput>) => {
      const input = { ...INPUT, ...overrides };
      const strip = selectTracciamentoStrip({ totals: input.totals });
      const verdict = buildCashflowVerdict(input);
      const model = composeClosedVerdict(verdict, strip);
      expect(closedVerdictViolations(model, strip)).toEqual([]);
      return { verdict, model };
    };
    const lived = closed({ scheduled: CALENDAR });
    expect(lived.model).toBe(lived.verdict);
    expect(closed({}).model.restLabel).toBe(TRACKING_REST_LABEL_FIGURES);
    expect(closed({ totals: { income: 1850, expenses: 1850, net: 0, savingsRate: 0, coverageRatio: 1, transferCount: 0 }, scheduled: { count: 2, expenses: 1850, income: 1850, throughMonth: 8 } }).model.leadLength).toBe(0);

    // Seven digits on both sides of a deficit and a four-digit comparison: past 160 characters.
    const long = closed({
      totals: { income: 1_104_350, expenses: 112_501_060, net: -111_396_710, savingsRate: -1032, coverageRatio: 0.09, transferCount: 0 },
      delta: { income: 3.19, expenses: 11_889.6 },
      scheduled: CALENDAR,
    });
    expect(narrativeToText(splitVerdict(long.verdict).lead).length).toBeGreaterThan(160);
    expect(long.model).toMatchObject({ leadLength: 0, restLabel: 'le cifre e dove chiude il periodo' });
  });

  it('should not cut a period with no strip: nothing in, nothing out, the one sentence stays whole', () => {
    const empty = buildCashflowVerdict({ ...INPUT, totals: { income: 0, expenses: 0, net: 0, savingsRate: null, coverageRatio: null, transferCount: 0 } });
    expect(empty.leadLength).toBeUndefined();
    expect(splitVerdict(empty).rest).toEqual([]);
    const transfers = buildCashflowVerdict({ ...INPUT, totals: { income: 0, expenses: 0, net: 0, savingsRate: null, coverageRatio: null, transferCount: 2 } });
    expect(transfers.leadLength).toBeUndefined();
  });

  it('should write the scope line without the leading space, and none without a calendar', () => {
    const scope = describeTrackingScope(AUGUST, NOW, CALENDAR)!;
    expect(plain(scope)).toBe('Nel totale ci sono ancora 1850 € di spese e 500 € di entrate già in calendario da qui a fine mese.');
    expect(scope[0].text).not.toMatch(/^\s/);
    expect(describeTrackingScope(AUGUST, NOW, NOTHING_SCHEDULED)).toBeNull();
    // A slice with a count and no amount (transfers ahead) is no calendar either.
    expect(describeTrackingScope(AUGUST, NOW, { count: 1, expenses: 0, income: 0, throughMonth: 9 })).toBeNull();
    // The scope is `scheduledSentence` trimmed, and nothing else: the two say the same words.
    expect(plain(scheduledScope(CALENDAR, 'a fine mese'))).toBe(plain(scheduledSentence(CALENDAR, 'a fine mese'))!.trimStart());
  });

  it('should keep the closed rows in words', () => {
    expect(Object.values(TRACKING_CLOSED_ASIDES).every((aside) => !/\d/.test(aside))).toBe(true);
    expect(TRACKING_CLOSED_ASIDES).toEqual({ spese: 'per categoria', entrate: 'per categoria', risparmio: 'mese per mese' });
  });
});

describe('describePeriodCashflow', () => {
  it('should state the income delta and the coverage, the two facts the verdict does not', () => {
    expect(plain(describePeriodCashflow(TOTALS, { income: 3.19, expenses: -6.43 }, 'su luglio'))).toBe(
      'Entrate in aumento del 3,2% su luglio; per ogni euro speso ne entrano 1,67.',
    );
    expect(plain(describePeriodCashflow(TOTALS, { income: -8.1, expenses: 0 }, 'su luglio'))).toBe(
      "Entrate in calo dell'8,1% su luglio; per ogni euro speso ne entrano 1,67.",
    );
    expect(plain(describePeriodCashflow(TOTALS, { income: 0, expenses: 0 }, 'su luglio'))).toBe(
      'Entrate invariate su luglio; per ogni euro speso ne entrano 1,67.',
    );
    expect(plain(describePeriodCashflow(TOTALS, { income: -0.03, expenses: 0 }, 'su luglio'))).toContain('Entrate invariate su luglio');
  });

  it('should drop a clause it cannot support and return null with none left', () => {
    expect(plain(describePeriodCashflow(TOTALS, null, null))).toBe('Per ogni euro speso ne entrano 1,67.');
    expect(plain(describePeriodCashflow({ ...TOTALS, coverageRatio: null }, { income: 3.19, expenses: null }, 'su luglio'))).toBe(
      'Entrate in aumento del 3,2% su luglio.',
    );
    expect(describePeriodCashflow({ ...TOTALS, coverageRatio: null }, { income: null, expenses: null }, 'su luglio')).toBeNull();
    expect(describePeriodCashflow({ ...TOTALS, coverageRatio: null }, null, null)).toBeNull();
  });
});

describe('describeCategoryShare', () => {
  const row = (category: string, amount: number, percentage: number) => ({ category, categoryKey: category, amount, percentage });

  it('should name the top spending category and the weight of the first three', () => {
    const ranking = { rows: [row('Casa', 1150, 39.5), row('Alimentari', 520, 17.9), row('Trasporti', 310, 10.7), row('Ristoranti', 265, 9.1)], total: 2910, remainder: null };
    expect(plain(describeCategoryShare(ranking, 'expenses'))).toBe('Il 40% va in Casa; le prime tre fanno il 68%.');
    // Three rows and a residual: the clause is still informative.
    const cut = { rows: ranking.rows.slice(0, 3), total: 2910, remainder: { amount: 750, percentage: 25.8 } };
    expect(plain(describeCategoryShare(cut, 'expenses'))).toBe('Il 40% va in Casa; le prime tre fanno il 68%.');
  });

  it('should not state a tautology nor claim the whole on a rounded share', () => {
    // Exactly three categories: "le prime tre fanno il 100%" says nothing.
    const three = { rows: [row('Casa', 1600, 68.4), row('Alimentari', 620, 26.5), row('Bar', 120, 5.1)], total: 2340, remainder: null };
    expect(plain(describeCategoryShare(three, 'expenses'))).toBe('Il 68% va in Casa.');
    // A 99,6% share prints as 100% while a second row exists.
    const almost = { rows: [row('Casa', 2490, 99.6), row('Bar', 10, 0.4)], total: 2500, remainder: null };
    expect(plain(describeCategoryShare(almost, 'expenses'))).toBe('Quasi tutto in Casa.');
    const almostThree = { rows: [row('Casa', 2490, 99.6), row('Bar', 5, 0.2), row('Taxi', 3, 0.1), row('Caffè', 2, 0.1)], total: 2500, remainder: null };
    expect(plain(describeCategoryShare(almostThree, 'expenses'))).toBe('Quasi tutto in Casa; le prime tre fanno quasi tutto.');
  });

  it('should stop at the top category with fewer than three rows, and say "tutto" for a single one', () => {
    expect(plain(describeCategoryShare({ rows: [row('Casa', 900, 81.8), row('Bar', 200, 18.2)], total: 1100, remainder: null }, 'expenses'))).toBe(
      "L'82% va in Casa.",
    );
    expect(plain(describeCategoryShare({ rows: [row('Casa', 900, 100)], total: 900, remainder: null }, 'expenses'))).toBe('Tutto in Casa.');
  });

  it('should read income as a source', () => {
    const ranking = { rows: [row('Stipendio', 4200, 86.6), row('Dividendi', 650, 13.4)], total: 4850, remainder: null };
    expect(plain(describeCategoryShare(ranking, 'income'))).toBe("L'87% arriva da Stipendio.");
    expect(plain(describeCategoryShare({ rows: [row('Stipendio', 4200, 100)], total: 4200, remainder: null }, 'income'))).toBe('Tutto da Stipendio.');
  });

  it('should return null with no rows', () => {
    expect(describeCategoryShare({ rows: [], total: 0, remainder: null }, 'expenses')).toBeNull();
  });
});

describe('describeSavingsHistory', () => {
  /** 100 € of income saving `savingsRate`%, or a month without movements for `null`. */
  const flow = (year: number, month: number, savingsRate: number | null): MonthFlow => {
    const income = savingsRate === null ? 0 : 100;
    const expenses = savingsRate === null ? 0 : 100 - savingsRate;
    return {
      key: `${year}-${String(month).padStart(2, '0')}`,
      year,
      month,
      label: 'x',
      income,
      expenses,
      net: income - expenses,
      savingsRate,
      reading: readSavings(income, expenses),
      scheduled: false,
    };
  };
  const history = (overrides: Partial<SavingsHistory>): SavingsHistory => ({
    months: Array.from({ length: 12 }, (_, i) => flow(2026, i + 1, 30)),
    ongoing: null,
    closedCount: 12,
    average: 30.7,
    best: flow(2026, 4, 44.1),
    worst: flow(2025, 12, 12.4),
    deficitMonths: [],
    measuredCount: 12,
    rankedCount: 12,
    futureMonths: [],
    ...overrides,
  });

  it('should state the average, the best month and the worst', () => {
    expect(plain(describeSavingsHistory(history({})))).toBe(
      'In media il 31%; il mese migliore è stato aprile (44%), il peggiore dicembre (12%).',
    );
  });

  it('should print a negative worst month with its sign', () => {
    expect(plain(describeSavingsHistory(history({ worst: flow(2025, 12, -8.2) })))).toContain('il peggiore dicembre (−8%)');
  });

  it('should say over how many measurable months the average runs when the running month was left out', () => {
    expect(plain(describeSavingsHistory(history({ ongoing: flow(2026, 8, 57), closedCount: 11, measuredCount: 11, rankedCount: 11 })))).toBe(
      'In media il 31% su 11 mesi misurabili; il mese migliore è stato aprile (44%), il peggiore dicembre (12%).',
    );
  });

  // A month below the savings floor has income and is no rate: the count after «su» is the months
  // the average runs on, «misurabili» (owner, 2026-11-14 — «con entrate» named 10 of 11 months
  // with income); the footer names the deficit month.
  it('should count the measurable months when a month below the floor was left out', () => {
    expect(plain(describeSavingsHistory(history({ ongoing: flow(2026, 11, 80), closedCount: 11, measuredCount: 11, rankedCount: 10, average: 33.3, best: flow(2026, 9, 33.3), worst: flow(2026, 8, 33.3) })))).toBe(
      'In media il 33% su 10 mesi misurabili, uguale in tutti.',
    );
    expect(plain(describeSavingsHistory(history({ measuredCount: 12, rankedCount: 11 })))).toBe(
      'In media il 31% su 11 mesi misurabili; il mese migliore è stato aprile (44%), il peggiore dicembre (12%).',
    );
  });

  it('should print a negative average without an article and skip the ranking when every month is equal', () => {
    expect(plain(describeSavingsHistory(history({ average: -8.2, worst: flow(2025, 12, -20), best: flow(2026, 4, 2) })))).toBe(
      'In media −8%; il mese migliore è stato aprile (2%), il peggiore dicembre (−20%).',
    );
    expect(plain(describeSavingsHistory(history({ average: 30, best: flow(2026, 7, 30), worst: flow(2026, 6, 30), measuredCount: 8, rankedCount: 8 })))).toBe(
      'In media il 30%, uguale in tutti gli 8 mesi misurabili.',
    );
  });

  it('should not rank a single measured month, and say so', () => {
    expect(plain(describeSavingsHistory(history({ average: 40, best: flow(2026, 8, 40), worst: flow(2026, 8, 40), measuredCount: 1, rankedCount: 1 })))).toBe(
      'Un solo mese misurabile: agosto (40%).',
    );
    expect(describeSavingsHistory(history({ average: null, best: null, worst: null, measuredCount: 0, rankedCount: 0 }))).toBeNull();
  });

  it('should rank only the months that are rates, the average weighted by income (H4)', () => {
    // March 2026 had 3 € of income and 500 € of spending: the worst month is not −16.567%.
    const months = [
      { ...flow(2026, 1, 50), income: 1000, expenses: 500, net: 500, reading: readSavings(1000, 500) },
      { ...flow(2026, 2, 25), income: 4000, expenses: 3000, net: 1000, reading: readSavings(4000, 3000) },
      { ...flow(2026, 3, null), income: 3, expenses: 500, net: -497, reading: readSavings(3, 500) },
    ];
    const summary = summarizeSavingsHistory(months, NOW);
    expect(plain(describeSavingsHistory(summary))).toBe('In media il 30% su 2 mesi misurabili; il mese migliore è stato gennaio (50%), il peggiore febbraio (25%).');
    expect(plain(describeDeficitMonths(summary, NOW))).toBe('1 mese in deficit: marzo.');
  });

  it('should keep the footer, and no reading, when no closed month is a rate', () => {
    const months = [
      { ...flow(2026, 1, null), income: 3, expenses: 500, net: -497, reading: readSavings(3, 500) },
      { ...flow(2026, 2, null), income: 0, expenses: 300, net: -300, reading: readSavings(0, 300) },
    ];
    const summary = summarizeSavingsHistory(months, NOW);
    expect(describeSavingsHistory(summary)).toBeNull();
    expect(plain(describeDeficitMonths(summary, NOW))).toBe('2 mesi in deficit: gennaio e febbraio.');
  });

  it('should count the deficit months in the footer, naming up to three', () => {
    // The fixture's twelve months end in December 2026; NOW is August 2026 → the window does not end today.
    const ending = (month: number) => history({ months: Array.from({ length: 12 }, (_, i) => flow(month + i > 12 ? 2026 : 2025, ((month + i - 1) % 12) + 1, 30)) });
    const current = ending(9); // Sep 2025 → Aug 2026
    // The window ends today → the running month is not ranked: the footer counts the closed ones.
    expect(plain(describeDeficitMonths({ ...current, ongoing: current.months[11], closedCount: 11, measuredCount: 11 }, NOW))).toBe(
      'Nessun mese in deficit negli 11 chiusi.',
    );
    expect(plain(describeDeficitMonths(history({}), NOW))).toBe('Nessun mese in deficit nei 12 mesi fino a dicembre 2026.');
    const past = history({ months: Array.from({ length: 12 }, (_, i) => flow(i < 4 ? 2024 : 2025, ((8 + i) % 12) + 1, 30)) });
    expect(plain(describeDeficitMonths(past, NOW))).toBe('Nessun mese in deficit nei 12 mesi fino ad agosto 2025.');
    expect(plain(describeDeficitMonths(history({ deficitMonths: [flow(2025, 12, -8)] }), NOW))).toBe('1 mese in deficit: dicembre.');
    expect(plain(describeDeficitMonths(history({ deficitMonths: [flow(2025, 11, -1), flow(2025, 12, -8), flow(2026, 3, -2)] }), NOW))).toBe(
      '3 mesi in deficit: novembre, dicembre e marzo.',
    );
    expect(
      plain(describeDeficitMonths(history({ deficitMonths: [flow(2025, 10, -1), flow(2025, 11, -1), flow(2025, 12, -8), flow(2026, 3, -2)] }), NOW)),
    ).toBe('4 mesi in deficit: ottobre, novembre, dicembre e un altro.');
    expect(plain(describeDeficitMonths(history({ measuredCount: 9 }), NOW))).toBe('Nessun mese in deficit nei 9 con entrate.');
    expect(plain(describeDeficitMonths(history({ measuredCount: 8 }), NOW))).toBe('Nessun mese in deficit negli 8 con entrate.');
    expect(plain(describeDeficitMonths(history({ measuredCount: 11 }), NOW))).toBe('Nessun mese in deficit negli 11 con entrate.');
    expect(plain(describeDeficitMonths(history({ measuredCount: 1 }), NOW))).toBe("Nessun deficit nell'unico mese con entrate.");
    expect(describeDeficitMonths(history({ average: null, best: null, worst: null, measuredCount: 0, rankedCount: 0 }), NOW)).toBeNull();
  });

  it('should name a window as "ultimi" only when it ends today, and the hero window likewise', () => {
    const current = Array.from({ length: 12 }, (_, i) => flow(i < 4 ? 2025 : 2026, ((8 + i) % 12) + 1, 30));
    expect(plain(describeMonthWindow(current, NOW))).toBe('ultimi 12 mesi');
    expect(plain(describeMonthWindow(history({}).months, NOW))).toBe('gen 2026 – dic 2026');
    expect(plain(describeFlowWindow(current.slice(-6), false, NOW))).toBe('Ultimi 6 mesi');
    expect(plain(describeFlowWindow(current.slice(0, 6), false, NOW))).toBe('6 mesi fino a febbraio 2026');
    expect(plain(describeFlowWindow(current, true, NOW))).toBe('Mese per mese');
  });
});

/** No scheduled rows — the default for a period entirely in the past. */
const NO_SCHEDULED = { count: 0, total: 0 };

describe('describeScheduledHorizon', () => {
  it('should close on the end of the PERIOD, not on the last scheduled row', () => {
    expect(describeScheduledHorizon(AUGUST, NOW)).toBe('a fine mese');
    expect(describeScheduledHorizon({ kind: 'year', year: 2026 }, NOW)).toBe('a fine anno');
    // Another month, another year: named, so «fine mese» never means the wrong month.
    expect(describeScheduledHorizon({ kind: 'month', year: 2026, month: 10 }, NOW)).toBe('a fine ottobre');
    expect(describeScheduledHorizon({ kind: 'year', year: 2027 }, NOW)).toBe('a fine 2027');
  });

  it('should name the day of a custom range, which ends on no calendar unit', () => {
    expect(describeScheduledHorizon({ kind: 'custom', from: new Date(2026, 0, 1), to: new Date(2026, 2, 20) }, NOW)).toBe('al 20 marzo');
  });

  it('should agree the verb with the AMOUNT, not with the number of clauses (Analisi still reads it)', () => {
    const say = (scheduled: ScheduledSlice) => plain(scheduledSentence(scheduled, 'a fine mese'));
    // 406 € is plural however few clauses follow it.
    expect(say({ count: 2, expenses: 406, income: 0, throughMonth: 10 })).toBe(' Nel totale ci sono ancora 406 € di spese già in calendario da qui a fine mese.');
    // Only a lone «1 €» is singular — and «1 €» is the figure AS PRINTED, so 1,40 € counts.
    expect(say({ count: 1, expenses: 1, income: 0, throughMonth: 9 })).toBe(" Nel totale c'è ancora 1 € di spese già in calendario da qui a fine mese.");
    expect(say({ count: 1, expenses: 1.4, income: 0, throughMonth: 9 })).toBe(" Nel totale c'è ancora 1 € di spese già in calendario da qui a fine mese.");
    // One euro of spending BESIDE income is plural again: two amounts, one verb.
    expect(say({ count: 2, expenses: 1, income: 500, throughMonth: 9 })).toBe(' Nel totale ci sono ancora 1 € di spese e 500 € di entrate già in calendario da qui a fine mese.');
    // A slice with a count but no amounts (transfers only) is no sentence.
    expect(scheduledSentence({ count: 1, expenses: 0, income: 0, throughMonth: 9 }, 'a fine mese')).toBeNull();
  });

  it('should let the sentence stand without a horizon', () => {
    const noHorizon = scheduledSentence({ count: 1, expenses: 406, income: 0, throughMonth: 10 }, null);
    expect(plain(noHorizon)).toBe(' Nel totale ci sono ancora 406 € di spese già in calendario.');
  });
});

describe('describeMovements', () => {
  it('should count the rows by type, sum each type and name the largest', () => {
    const summary = { count: 47, expenseCount: 40, incomeCount: 5, transferCount: 2, expenseTotal: 3200, incomeTotal: 4500, transferTotal: 500, largest: { label: 'Stipendio', amount: 4200, type: 'income' as const }, scheduled: NO_SCHEDULED };
    expect(plain(describeMovements(summary))).toBe(
      '47 movimenti: 40 spese per 3200 €, 5 entrate per 4500 € e 2 trasferimenti per 500 €; la voce più grande è Stipendio (4200 €).',
    );
  });

  it('should total a search on one note, which is what makes the reading an aggregate', () => {
    expect(
      plain(describeMovements({ count: 120, expenseCount: 120, incomeCount: 0, transferCount: 0, expenseTotal: 264, incomeTotal: 0, transferTotal: 0, largest: { label: 'caffè', amount: 4, type: 'variable' as const }, scheduled: NO_SCHEDULED })),
    ).toBe('120 movimenti: 120 spese per 264 €; la voce più grande è caffè (4 €).');
  });

  it('should keep the minus on an income total reversed to below zero', () => {
    expect(
      plain(describeMovements({ count: 1, expenseCount: 0, incomeCount: 1, transferCount: 0, expenseTotal: 0, incomeTotal: -200, transferTotal: 0, largest: { label: 'Storno', amount: 200, type: 'income' as const }, scheduled: NO_SCHEDULED })),
    ).toBe('1 movimento: 1 entrata per −200 €; la voce più grande è Storno (200 €).');
  });

  it('should drop an empty type and decline the singulars', () => {
    expect(plain(describeMovements({ count: 2, expenseCount: 1, incomeCount: 1, transferCount: 0, expenseTotal: 800, incomeTotal: 1500, transferTotal: 0, largest: { label: 'Casa', amount: 800, type: 'fixed' as const }, scheduled: NO_SCHEDULED }))).toBe(
      '2 movimenti: 1 spesa per 800 € e 1 entrata per 1500 €; la voce più grande è Casa (800 €).',
    );
    expect(plain(describeMovements({ count: 1, expenseCount: 0, incomeCount: 0, transferCount: 1, expenseTotal: 0, incomeTotal: 0, transferTotal: 300, largest: { label: 'Giroconto', amount: 300, type: 'transfer' as const }, scheduled: NO_SCHEDULED }))).toBe(
      '1 movimento: 1 trasferimento per 300 €; la voce più grande è Giroconto (300 €).',
    );
    expect(describeMovements({ count: 0, expenseCount: 0, incomeCount: 0, transferCount: 0, expenseTotal: 0, incomeTotal: 0, transferTotal: 0, largest: null, scheduled: NO_SCHEDULED })).toBeNull();
  });

  it('should name the scheduled rows — the clause that keeps the list honest against the tiles', () => {
    expect(
      plain(describeMovements({ count: 47, expenseCount: 40, incomeCount: 5, transferCount: 2, expenseTotal: 3200, incomeTotal: 4500, transferTotal: 500, largest: { label: 'Stipendio', amount: 4200, type: 'income' as const }, scheduled: { count: 2, total: 406 } })),
    ).toBe('47 movimenti, di cui 2 in calendario (406 €): 40 spese per 3200 €, 5 entrate per 4500 € e 2 trasferimenti per 500 €; la voce più grande è Stipendio (4200 €).');
  });

  it('should say «meno di 1 €» for a total that rounds to zero, never «3 spese per 0 €»', () => {
    expect(
      plain(describeMovements({ count: 3, expenseCount: 3, incomeCount: 0, transferCount: 0, expenseTotal: 0.36, incomeTotal: 0, transferTotal: 0, largest: { label: 'caffè', amount: 0.12, type: 'variable' as const }, scheduled: NO_SCHEDULED })),
    ).toBe('3 movimenti: 3 spese per meno di 1 €; la voce più grande è caffè (0 €).');
    // An exact zero is a real figure (two incomes that net out), and stays one.
    expect(
      plain(describeMovements({ count: 2, expenseCount: 0, incomeCount: 2, transferCount: 0, expenseTotal: 0, incomeTotal: 0, transferTotal: 0, largest: { label: 'Storno', amount: 200, type: 'income' as const }, scheduled: NO_SCHEDULED })),
    ).toBe('2 movimenti: 2 entrate per 0 €; la voce più grande è Storno (200 €).');
  });

  it('should carry the negative sign on the segment, so the tile colours it', () => {
    const segments = describeMovements({ count: 1, expenseCount: 0, incomeCount: 1, transferCount: 0, expenseTotal: 0, incomeTotal: -200, transferTotal: 0, largest: { label: 'Storno', amount: 200, type: 'income' as const }, scheduled: NO_SCHEDULED })!;
    // Intl puts a no-break space before the €.
    expect(segments.find((s) => s.text.replace(/\u00a0/g, ' ') === '−200 €')).toMatchObject({ mono: true, sign: 'negative' });
    expect(segments.filter((s) => 'sign' in s && s.sign)).toHaveLength(1);
  });

  it('should size the aside as shown of total when the list is filtered', () => {
    expect(plain(describeMovementsCount(47, 47))).toBe('47 voci');
    expect(plain(describeMovementsCount(12, 47))).toBe('12 di 47 voci');
    expect(plain(describeMovementsCount(1, 1))).toBe('1 voce');
    expect(plain(describeMovementsCount(0, 0))).toBe('nessuna voce');
  });
});

/**
 * The closed rows' answers of Tracciamento (2026-10-16): what each row says in the landscape index
 * beside its eyebrow. The index sets a gap between the segments, so the expectations join them with
 * a space. Falsified on 2026-10-16, one at a time: «one measured month is no mean» went red with the
 * `measuredCount < 2` guard set to `< 1` (the guard reads `rankedCount` since 2026-11-12); «a printed 100% never claims it all» went red with the
 * `share >= 100` branch removed; «Movimenti keeps its count» went red with the row answering the
 * first category.
 */
describe('describeTrackingClosedAnswers', () => {
  const answer = (narrative: Narrative | null | undefined) => (narrative ? narrative.map((s) => s.text).join(' ').replace(/ /g, ' ') : null);
  const row = (category: string, amount: number, percentage: number) => ({ category, categoryKey: category, amount, percentage });
  const ranking = (rows: ReturnType<typeof row>[]) => ({ rows, total: rows.reduce((sum, r) => sum + r.amount, 0), remainder: null });
  const flow = (month: number, savingsRate: number | null): MonthFlow => {
    const income = savingsRate === null ? 0 : 100;
    const expenses = savingsRate === null ? 0 : 100 - savingsRate;
    return {
      key: `2026-${String(month).padStart(2, '0')}`,
      year: 2026,
      month,
      label: 'x',
      income,
      expenses,
      net: income - expenses,
      savingsRate,
      reading: readSavings(income, expenses),
      scheduled: false,
    };
  };
  const history = (overrides: Partial<SavingsHistory>): SavingsHistory => ({
    months: [flow(6, 20), flow(7, 40)],
    ongoing: null,
    futureMonths: [],
    closedCount: 2,
    average: 30,
    best: flow(7, 40),
    worst: flow(6, 20),
    deficitMonths: [],
    measuredCount: 2,
    rankedCount: 2,
    ...overrides,
  });
  const EXPENSES = ranking([row('Casa', 1200, 40), row('Alimentari', 600, 20), row('Trasporti', 300, 10)]);
  const INCOME = ranking([row('Stipendio', 3000, 100)]);
  const input = (overrides: Partial<Parameters<typeof describeTrackingClosedAnswers>[0]> = {}) =>
    describeTrackingClosedAnswers({ expenseRanking: EXPENSES, incomeRanking: INCOME, savingsHistory: history({}), ...overrides });

  it('should answer the categories with the first row and its share, as the row prints it', () => {
    const answers = input();
    expect(answer(answers[TRACKING_SECTION_IDS.spese])).toBe('Casa 40%');
    // The share is the ONE figure, in the numeric face; the name is prose (it may be cut, never the figure).
    expect(answers[TRACKING_SECTION_IDS.spese]).toEqual([{ text: 'Casa' }, { text: '40%', mono: true }]);
    expect(answer(input({ expenseRanking: ranking([row('Casa', 1200, 39.5), row('Svago', 300, 10)]) })[TRACKING_SECTION_IDS.spese])).toBe('Casa 40%');
  });

  it('should say «tutto in/da» without a figure when one category is the whole total', () => {
    expect(answer(input()[TRACKING_SECTION_IDS.entrate])).toBe('tutto da Stipendio');
    expect(answer(input({ expenseRanking: ranking([row('Casa', 1200, 100)]) })[TRACKING_SECTION_IDS.spese])).toBe('tutto in Casa');
  });

  it('should never claim it all on a share that prints as 100% beside other rows', () => {
    const almost = ranking([row('Casa', 9960, 99.6), row('Svago', 40, 0.4)]);
    expect(answer(input({ expenseRanking: almost })[TRACKING_SECTION_IDS.spese])).toBe('quasi tutto in Casa');
  });

  it('should keep the scope of an empty category row (null)', () => {
    expect(input({ expenseRanking: ranking([]), incomeRanking: ranking([]) })).toMatchObject({
      [TRACKING_SECTION_IDS.spese]: null,
      [TRACKING_SECTION_IDS.entrate]: null,
    });
  });

  it('should answer the savings history with its average and its article', () => {
    expect(answer(input()[TRACKING_SECTION_IDS.risparmio])).toBe('in media il 30%');
    // The elided article is a segment of its own, which the index binds to the figure («l'8%»).
    expect(input({ savingsHistory: history({ average: 8.4 }) })[TRACKING_SECTION_IDS.risparmio]).toMatchObject([
      { text: 'in media' },
      { text: "l'" },
      { text: '8%', mono: true },
    ]);
  });

  it('should print a negative average with U+2212 in the loss colour, and a printed zero without sign', () => {
    const negative = input({ savingsHistory: history({ average: -8.2 }) })[TRACKING_SECTION_IDS.risparmio];
    expect(answer(negative)).toBe('in media −8%');
    expect(negative?.[1]).toEqual({ text: '−8%', mono: true, sign: 'negative' });
    expect(answer(input({ savingsHistory: history({ average: -0.3 }) })[TRACKING_SECTION_IDS.risparmio])).toBe('in media lo 0%');
  });

  it('should keep the scope without a mean: no measured month, or only one', () => {
    expect(input({ savingsHistory: history({ average: null, best: null, worst: null, measuredCount: 0, rankedCount: 0 }) })[TRACKING_SECTION_IDS.risparmio]).toBeNull();
    expect(input({ savingsHistory: history({ average: 44, measuredCount: 1, rankedCount: 1 }) })[TRACKING_SECTION_IDS.risparmio]).toBeNull();
    // Two months with income, one of them below the floor: one ranked month is no mean either.
    expect(input({ savingsHistory: history({ average: 44, measuredCount: 2, rankedCount: 1 }) })[TRACKING_SECTION_IDS.risparmio]).toBeNull();
  });

  it('should leave Movimenti its count (null): an inventory answers with how many rows it lists', () => {
    expect(input()[TRACKING_SECTION_IDS.movimenti]).toBeNull();
  });

  it('should fit 22 visible characters on round figures', () => {
    for (const narrative of Object.values(input())) {
      if (narrative) expect(answer(narrative)!.length).toBeLessThanOrEqual(22);
    }
  });
});

describe('baselineAfter', () => {
  it('should give a bare year its article and leave a month, or a stretch of days, without one', () => {
    expect(baselineAfter('su', '2024')).toBe('sul 2024');
    expect(baselineAfter('con', '2024')).toBe('con il 2024');
    expect(baselineAfter('come', '2024')).toBe('come il 2024');
    expect(baselineAfter('su', 'gen–ago 2025')).toBe('su gen–ago 2025');
    expect(baselineAfter('con', 'agosto 2025 (primi 14 giorni)')).toBe('con agosto 2025 (primi 14 giorni)');
    expect(baselineAfter('come', '1–14 ago')).toBe('come 1–14 ago');
  });
});
