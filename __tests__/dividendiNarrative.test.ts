/**
 * Tests for lib/utils/dividendiNarrative.ts — the words of Cashflow › Dividendi: the verdict
 * that answers «quanto rendono i miei flussi?» and the reading line of every tile.
 *
 * Pure; chartService's Firebase chain is mocked exactly like __tests__/cashflowNarrative.test.ts.
 * Expectations are written the way the screen prints them (it-IT), with the no-break space
 * before "€" flattened to a plain space for readability.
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
import { closedVerdictViolations } from '@/lib/utils/closedVerdict';
import type {
  CoverageMonth,
  DividendNetComparison,
  DpsGrowthSummary,
  TotalReturnSummary,
  DividendPeriodSummary,
  DividendReliability,
  PayerRanking,
  PaymentsInventory,
  UpcomingPayment,
  YearlyIncomeSummary,
  YieldSummary,
} from '@/lib/utils/dividendAnalytics';
import {
  buildDividendiVerdict,
  describeDividendPeriod,
  describeComparisonPhrase,
  describeConcentration,
  describeDpsGrowth,
  describeFilteredDividends,
  describeReliabilityClosedAside,
  describeTotalReturn,
  describeMonthlyWindow,
  describeYearsAside,
  PAGATORI_CLOSED_ASIDE,
  RENDIMENTO_CLOSED_ASIDE,
  describeNetIncome,
  describePayerRanking,
  describePaymentsCount,
  describePaymentsInventory,
  describePeriodEyebrow,
  describeReliability,
  describeReliabilityWindow,
  describeYearlyFooter,
  describeYearlyIncome,
  dryMonthNames,
  describeYield,
  describeYieldFooter,
  describeSoldIncomeNote,
  describeUpcomingDate,
  describePaymentsFooter,
  describeDividendiClosedAnswers,
  type DividendiVerdictInput,
} from '@/lib/utils/dividendiNarrative';
import { DIVIDEND_SECTION_IDS } from '@/lib/utils/dividendAnalytics';

const plain = (narrative: Narrative | null) => (narrative ? narrativeToText(narrative).replace(/ /g, ' ') : null);

const NOW = new Date(2026, 7, 23, 12); // 23 agosto 2026

const SUMMARY: DividendPeriodSummary = {
  net: 3116,
  gross: 3998,
  tax: 882,
  count: 12,
  averageMonthlyNet: 389.5,
};

const COMPARISON: DividendNetComparison = { current: 3116, previous: 2640, deltaPct: 0.1803 };

const YIELD: YieldSummary = {
  yocGross: 4.61,
  yocNet: 3.59,
  currentYieldGross: 3.42,
  spread: 1.19,
  dpsMedianGrowth: 5.4,
  ttmGross: 5720,
  costBasis: 124000,
  coverage: 7,
};

const NEXT: UpcomingPayment = {
  id: 'd1',
  assetId: 'a-eni',
  assetTicker: 'ENI',
  assetName: 'Eni SpA',
  paymentDate: new Date(2026, 8, 15, 12),
  net: 268,
  isProvisional: false,
};

const VERDICT_INPUT: DividendiVerdictInput = {
  period: 'year',
  now: NOW,
  summary: SUMMARY,
  comparison: COMPARISON,
  payerCount: 7,
  yieldSummary: YIELD,
  next: NEXT,
  upcomingNet: 712,
};

// ─── The period as a grammatical subject ──────────────────────────────────────

describe('describeDividendPeriod', () => {
  it('names the current month with the euphonic d before a vowel', () => {
    expect(describeDividendPeriod('month', NOW)).toEqual({ subject: 'Agosto', inPeriod: 'ad agosto' });
  });

  it('names a consonant month without it', () => {
    expect(describeDividendPeriod('month', new Date(2026, 4, 3, 12))).toEqual({
      subject: 'Maggio',
      inPeriod: 'a maggio',
    });
  });

  it('names the current year', () => {
    expect(describeDividendPeriod('year', NOW)).toEqual({ subject: 'Il 2026', inPeriod: 'nel 2026' });
  });

  it('names the trailing window and the whole history', () => {
    expect(describeDividendPeriod('rolling12', NOW).inPeriod).toBe('negli ultimi 12 mesi');
    expect(describeDividendPeriod('all', NOW).inPeriod).toBe('da sempre');
  });
});

describe('describeComparisonPhrase', () => {
  it('names the previous month by name', () => {
    expect(describeComparisonPhrase('month', NOW)).toBe('su luglio');
  });

  it('compares a running year with the SAME months of the previous year', () => {
    expect(describeComparisonPhrase('year', NOW)).toBe('su gen–ago 2025');
    // In January the same months are one month, never «gen–gen».
    expect(describeComparisonPhrase('year', new Date(2027, 0, 20, 12))).toBe('su gennaio 2026');
  });

  it('names the twelve months before a trailing window', () => {
    expect(describeComparisonPhrase('rolling12', NOW)).toBe('sui 12 mesi prima');
  });

  it('has no predecessor for the whole history', () => {
    expect(describeComparisonPhrase('all', NOW)).toBeNull();
  });
});

describe('describePeriodEyebrow', () => {
  it('names the period after the tile question', () => {
    expect(describePeriodEyebrow('year', NOW)).toBe('Incasso netto · 2026');
    expect(describePeriodEyebrow('month', NOW)).toBe('Incasso netto · agosto');
    expect(describePeriodEyebrow('rolling12', NOW)).toBe('Incasso netto · ultimi 12 mesi');
    expect(describePeriodEyebrow('all', NOW)).toBe('Incasso netto · storico');
  });
});

// ─── Verdict ──────────────────────────────────────────────────────────────────

describe('buildDividendiVerdict', () => {
  it('calls a growing flow growing, and states every clause it has', () => {
    const verdict = buildDividendiVerdict(VERDICT_INPUT);
    expect(verdict.headline).toBe('Il flusso di dividendi cresce.');
    expect(verdict.tone).toBe('positive');
    expect(plain(verdict.sentence)).toBe(
      'Nel 2026 hai incassato 3116 € netti, +18,0% su gen–ago 2025, da 7 strumenti. I 7 strumenti con costo medio rendono il 4,6% lordo sul costo negli ultimi 12 mesi. Il prossimo pagamento è ENI il 15 settembre.'
    );
  });

  /** An instrument with no ticker and a long name: the next payment alone takes the paragraph past 160 characters. */
  const LONG_NEXT: UpcomingPayment = { ...NEXT, assetTicker: '', assetName: 'Fondo immobiliare chiuso a distribuzione semestrale, classe B' };
  const LONG_NEXT_SENTENCE = ' Il prossimo pagamento è Fondo immobiliare chiuso a distribuzione semestrale, classe B il 15 settembre.';

  // No strip (doc/guide/cashflow-dividendi.md § Composizione mobile): past 160 characters a phone keeps ONE
  // sentence with a figure, and names what waits behind «Il perché». Seen red with the yield joined by «; » again.
  it('closes its first sentence at the payers and names the rest by what it holds', () => {
    const cut = (input: Partial<DividendiVerdictInput>) => {
      const verdict = buildDividendiVerdict({ ...VERDICT_INPUT, ...input });
      expect(closedVerdictViolations(verdict, [])).toEqual([]);
      const { lead, rest, restLabel } = splitVerdict(verdict);
      return { lead: plain(lead), rest: plain(rest), restLabel };
    };
    const LEAD = 'Nel 2026 hai incassato 3116 € netti, +18,0% su gen–ago 2025, da 7 strumenti.';
    const YIELD_SENTENCE = ' I 7 strumenti con costo medio rendono il 4,6% lordo sul costo negli ultimi 12 mesi.';
    const NEXT_SENTENCE = ' Il prossimo pagamento è ENI il 15 settembre.';

    expect(cut({})).toEqual({ lead: LEAD, rest: YIELD_SENTENCE + NEXT_SENTENCE, restLabel: 'il rendimento sul costo e il prossimo pagamento' });
    expect(cut({ next: null, yieldSummary: { ...YIELD, yocGross: 14.61, coverage: 12 } })).toEqual({
      lead: LEAD,
      rest: ' I 12 strumenti con costo medio rendono il 14,6% lordo sul costo negli ultimi 12 mesi.',
      restLabel: 'il rendimento sul costo',
    });
    expect(cut({ yieldSummary: null, next: LONG_NEXT })).toEqual({ lead: LEAD, rest: LONG_NEXT_SENTENCE, restLabel: 'il prossimo pagamento' });
    // Within 160 characters the paragraph stays whole: the button would take more than it hides (owner, 2026-12-23).
    expect(cut({ yieldSummary: null })).toEqual({ lead: LEAD + NEXT_SENTENCE, rest: '', restLabel: null });
    expect(cut({ yieldSummary: null, next: null })).toEqual({ lead: LEAD, rest: '', restLabel: null });
    // The article opens the sentence, so it takes the capital, elided or not.
    expect(cut({ yieldSummary: { ...YIELD, coverage: 1 } }).rest).toContain(' L’unico strumento con costo medio rende ');
    expect(cut({ yieldSummary: { ...YIELD, coverage: 8 } }).rest).toContain(' Gli 8 strumenti con costo medio rendono ');
  });

  it('below zero cuts before the next payment, and keeps «nothing received» whole', () => {
    const negative: DividendiVerdictInput = { ...VERDICT_INPUT, summary: { ...SUMMARY, net: -89, gross: -89, tax: 0, count: 0 } };
    const short = buildDividendiVerdict(negative);
    expect(plain(short.sentence)).toBe('Nel 2026 hai pagato 89 € netti di ratei più di quanto hai incassato. Il prossimo pagamento è ENI il 15 settembre.');
    expect(short.leadLength).toBeUndefined();

    const verdict = buildDividendiVerdict({ ...negative, next: LONG_NEXT });
    const { lead, rest, restLabel } = splitVerdict(verdict);
    expect(plain(lead)).toBe('Nel 2026 hai pagato 89 € netti di ratei più di quanto hai incassato.');
    expect(plain(rest)).toBe(LONG_NEXT_SENTENCE);
    expect(restLabel).toBe('il prossimo pagamento');
    expect(closedVerdictViolations(verdict, [])).toEqual([]);
    expect(buildDividendiVerdict({ ...negative, next: null }).leadLength).toBeUndefined();

    const empty = { ...VERDICT_INPUT, summary: { ...SUMMARY, net: 0, gross: 0, tax: 0, count: 0 } };
    for (const input of [empty, { ...empty, upcomingNet: 0 }, { ...empty, next: null }]) {
      const v = buildDividendiVerdict(input);
      expect(v.leadLength).toBeUndefined();
      expect(closedVerdictViolations(v, [])).toEqual([]);
    }
  });

  it('speaks in words on its closed rows', () => {
    expect(RENDIMENTO_CLOSED_ASIDE).toBe('ultimi 12 mesi');
    expect(PAGATORI_CLOSED_ASIDE).toBe('in portafoglio');
    expect(describeReliabilityClosedAside(9)).toBe('9 mesi · in portafoglio');
    expect(describeReliabilityClosedAside(1)).toBe('1 mese · in portafoglio');
    expect(describeYearsAside(5)).toBe('5 anni');
    expect(describeYearsAside(1)).toBe('1 anno');
    expect(describeYearsAside(0)).toBe('nessun incasso');
  });

  it('names the yield clause’s own window and population — one held instrument, twelve months', () => {
    // The clause is off the period axis (TTM on the held instruments with a cost basis): until
    // 2026-09-14 it read «; rendono l'1,3% lordo sul costo» after «da 3 strumenti», identical in
    // all four periods, as if the three payers of the year yielded it.
    const verdict = buildDividendiVerdict({
      ...VERDICT_INPUT,
      period: 'month',
      summary: { ...SUMMARY, net: 57, count: 1 },
      comparison: { current: 57, previous: 0, deltaPct: null },
      payerCount: 1,
      yieldSummary: { ...YIELD, yocGross: 1.3, coverage: 1 },
    });
    expect(plain(verdict.sentence)).toBe(
      "Ad agosto hai incassato 57 € netti da 1 strumento. L’unico strumento con costo medio rende l'1,3% lordo sul costo negli ultimi 12 mesi. Il prossimo pagamento è ENI il 15 settembre."
    );
  });

  it('calls a falling flow a fall, and warns without alarming', () => {
    const verdict = buildDividendiVerdict({
      ...VERDICT_INPUT,
      comparison: { current: 2100, previous: 2640, deltaPct: -0.2045 },
      summary: { ...SUMMARY, net: 2100 },
    });
    expect(verdict.headline).toBe('Il flusso di dividendi è in calo.');
    expect(verdict.tone).toBe('warning');
    expect(plain(verdict.sentence)).toContain('−20,5% su gen–ago 2025');
  });

  it('narrates a delta that PRINTS as zero as no change', () => {
    const verdict = buildDividendiVerdict({
      ...VERDICT_INPUT,
      comparison: { current: 3116, previous: 3115, deltaPct: 0.000321 },
    });
    expect(verdict.headline).toBe('Il flusso di dividendi tiene.');
    expect(verdict.tone).toBe('neutral');
    expect(plain(verdict.sentence)).toContain('invariato su gen–ago 2025');
  });

  // Seen red with «su » written before the label by the clause: «su i 12 mesi prima».
  it('contracts the preposition before the twelve months, rising and unchanged', () => {
    const rolling = { ...VERDICT_INPUT, period: 'rolling12' as const };
    expect(plain(buildDividendiVerdict(rolling).sentence)).toContain('Negli ultimi 12 mesi hai incassato 3116 € netti, +18,0% sui 12 mesi prima, da 7 strumenti.');
    expect(plain(buildDividendiVerdict({ ...rolling, comparison: { current: 3116, previous: 3115, deltaPct: 0.000321 } }).sentence)).toContain(', invariato sui 12 mesi prima, da');
  });

  it('drops the comparison entirely when there is no comparable predecessor', () => {
    const verdict = buildDividendiVerdict({
      ...VERDICT_INPUT,
      period: 'all',
      comparison: { current: 3116, previous: 0, deltaPct: null },
    });
    expect(verdict.headline).toBe('Il portafoglio produce reddito.');
    expect(verdict.tone).toBe('neutral');
    expect(plain(verdict.sentence)).not.toContain('su gen');
    expect(plain(verdict.sentence)).not.toContain('invariato');
    expect(plain(verdict.sentence)).toContain('Da sempre hai incassato 3116 € netti da 7 strumenti');
  });

  it('names a period below zero as rateos paid beyond the income — no comparison, no yield', () => {
    const verdict = buildDividendiVerdict({
      ...VERDICT_INPUT,
      summary: { net: -89, gross: -89, tax: 0, count: 0, averageMonthlyNet: -11 },
      comparison: { current: -89, previous: 2640, deltaPct: -1.03 },
      payerCount: 0,
    });
    expect(verdict.headline).toBe('I ratei pagati superano gli incassi.');
    expect(verdict.tone).toBe('neutral');
    expect(plain(verdict.sentence)).toBe('Nel 2026 hai pagato 89 € netti di ratei più di quanto hai incassato. Il prossimo pagamento è ENI il 15 settembre.');
  });

  it('reads a rateo received with no payment as money received, not as nothing', () => {
    const verdict = buildDividendiVerdict({
      ...VERDICT_INPUT,
      summary: { net: 4, gross: 4, tax: 0, count: 0, averageMonthlyNet: 0.5 },
      comparison: { current: 4, previous: 0, deltaPct: null },
      payerCount: 0,
      yieldSummary: null,
    });
    expect(verdict.headline).toBe('Il portafoglio produce reddito.');
    expect(plain(verdict.sentence)).toContain('Nel 2026 hai incassato 4 € netti');
  });

  it('drops the yield clause rather than printing a placeholder', () => {
    const verdict = buildDividendiVerdict({ ...VERDICT_INPUT, yieldSummary: null });
    expect(plain(verdict.sentence)).not.toContain('sul costo');
    expect(plain(verdict.sentence)).not.toContain('N/D');
  });

  it('drops the next-payment clause when nothing is announced', () => {
    const verdict = buildDividendiVerdict({ ...VERDICT_INPUT, next: null, upcomingNet: 0 });
    expect(plain(verdict.sentence)).not.toContain('prossimo pagamento');
  });

  it('says nothing came in, and names what is coming', () => {
    const verdict = buildDividendiVerdict({
      ...VERDICT_INPUT,
      summary: { net: 0, gross: 0, tax: 0, count: 0, averageMonthlyNet: 0 },
      comparison: { current: 0, previous: 2640, deltaPct: null },
      payerCount: 0,
      yieldSummary: null,
    });
    expect(verdict.headline).toBe('Nessun dividendo nel 2026, ma qualcosa è in arrivo.');
    expect(verdict.tone).toBe('neutral');
    expect(plain(verdict.sentence)).toBe('Nessun pagamento incassato: 712 € sono annunciati, il prossimo è ENI il 15 settembre.');
  });

  it('drops the announced total when the period holds none, and still names what comes next', () => {
    // The figure beside the hero is the PERIOD's announced money; the "next payment" clause is
    // the portfolio's, and it carries its own date, so the two can differ without contradicting.
    const verdict = buildDividendiVerdict({
      ...VERDICT_INPUT,
      summary: { net: 0, gross: 0, tax: 0, count: 0, averageMonthlyNet: 0 },
      comparison: { current: 0, previous: 2640, deltaPct: null },
      payerCount: 0,
      yieldSummary: null,
      upcomingNet: 0,
    });
    expect(verdict.headline).toBe('Nessun dividendo nel 2026, ma qualcosa è in arrivo.');
    expect(plain(verdict.sentence)).toBe('Nessun pagamento incassato nel 2026; il prossimo pagamento è ENI il 15 settembre.');
  });

  it('says nothing came in and nothing is announced', () => {
    const verdict = buildDividendiVerdict({
      ...VERDICT_INPUT,
      summary: { net: 0, gross: 0, tax: 0, count: 0, averageMonthlyNet: 0 },
      comparison: { current: 0, previous: 0, deltaPct: null },
      payerCount: 0,
      yieldSummary: null,
      next: null,
      upcomingNet: 0,
    });
    expect(verdict.headline).toBe('Nessun dividendo nel 2026.');
    expect(plain(verdict.sentence)).toBe('Nessun pagamento incassato e nessuno annunciato.');
  });

  it('names a payment landing next year with its year', () => {
    const verdict = buildDividendiVerdict({
      ...VERDICT_INPUT,
      next: { ...NEXT, paymentDate: new Date(2027, 0, 12, 12) },
    });
    expect(plain(verdict.sentence)).toContain('Il prossimo pagamento è ENI il 12 gennaio 2027.');
  });
});

// ─── Tile readings ────────────────────────────────────────────────────────────

describe('describeNetIncome', () => {
  it('states gross, withholding and the monthly average', () => {
    expect(plain(describeNetIncome(SUMMARY, 8))).toBe('Lordo 3998 €, ritenute 882 €: in media 390 € al mese.');
  });

  it('drops the average over a single month — it would repeat the hero', () => {
    expect(plain(describeNetIncome(SUMMARY, 1))).toBe('Lordo 3998 €, ritenute 882 €.');
  });

  it('says nothing when nothing came in', () => {
    expect(describeNetIncome({ net: 0, gross: 0, tax: 0, count: 0, averageMonthlyNet: 0 }, 8)).toBeNull();
  });

  it('keeps the sign of a period the rateos took below zero', () => {
    expect(plain(describeNetIncome({ net: -89, gross: -89, tax: 0, count: 0, averageMonthlyNet: -11 }, 8))).toBe(
      'Lordo −89 €, ritenute 0 €: in media −11 € al mese.',
    );
  });
});

describe('describeReliability', () => {
  const RELIABILITY: DividendReliability = {
    monthsWithIncome: 7,
    monthsInWindow: 8,
    coveragePct: 0.875,
    topPayerSharePct: 0.341,
    topThreeSharePct: 0.704,
    topPayerTicker: 'ENI',
    concentrationHhi: 0.208,
    payerCount: 7,
  };

  it('names the single dry month', () => {
    expect(plain(describeReliability(RELIABILITY, ['febbraio']))).toBe(
      'Hai incassato in 7 mesi su 8: solo a febbraio non è arrivato niente.'
    );
  });

  it('lists two or three dry months', () => {
    const r = { ...RELIABILITY, monthsWithIncome: 5 };
    expect(plain(describeReliability(r, ['febbraio', 'aprile', 'agosto']))).toBe(
      'Hai incassato in 5 mesi su 8: a febbraio, ad aprile e ad agosto non è arrivato niente.'
    );
  });

  it('counts them instead of listing them when the names are unavailable', () => {
    expect(plain(describeReliability({ ...RELIABILITY, monthsWithIncome: 5 }, []))).toBe(
      'Hai incassato in 5 mesi su 8.'
    );
  });

  it('says every month paid', () => {
    expect(plain(describeReliability({ ...RELIABILITY, monthsWithIncome: 8, coveragePct: 1 }, []))).toBe(
      'Hai incassato in tutti gli 8 mesi del periodo.'
    );
  });

  it('says nothing when nothing was measured', () => {
    expect(describeReliability({ ...RELIABILITY, payerCount: 0, monthsWithIncome: 0 }, [])).toBeNull();
  });

  it('has an «unico mese» for the one-month window, never «i 1 mesi»', () => {
    expect(plain(describeReliability({ ...RELIABILITY, monthsWithIncome: 1, monthsInWindow: 1, coveragePct: 1 }, []))).toBe(
      'Hai incassato nell’unico mese del periodo.'
    );
  });
});

describe('describeConcentration', () => {
  const RELIABILITY: DividendReliability = {
    monthsWithIncome: 7,
    monthsInWindow: 8,
    coveragePct: 0.875,
    topPayerSharePct: 0.341,
    topThreeSharePct: 0.704,
    topPayerTicker: 'ENI',
    concentrationHhi: 0.208,
    payerCount: 7,
  };

  it('bands the HHI and names the top payer plus the top three', () => {
    expect(plain(describeConcentration(RELIABILITY))).toBe(
      'Concentrazione moderata: ENI vale il 34% del netto, i primi tre il 70%.'
    );
  });

  it('does not claim a top three that does not exist', () => {
    expect(plain(describeConcentration({ ...RELIABILITY, payerCount: 2, topThreeSharePct: null, concentrationHhi: 0.52 }))).toBe(
      'Concentrazione alta: ENI vale il 34% del netto.'
    );
  });

  it('calls a single payer what it is', () => {
    expect(
      plain(describeConcentration({ ...RELIABILITY, payerCount: 1, topPayerSharePct: 1, topThreeSharePct: null, concentrationHhi: 1 }))
    ).toBe('Tutto il flusso arriva da ENI.');
  });
});

describe('describeYield', () => {
  it('states the base and reads the spread as the entry price being worth something', () => {
    expect(plain(describeYield(YIELD))).toBe(
      'Sul costo di quanto detieni oggi rendi il 4,6% lordo, contro il 3,4% sul valore di mercato: il prezzo d’ingresso vale 1,2 punti.'
    );
  });

  it('reads a negative spread honestly', () => {
    expect(plain(describeYield({ ...YIELD, currentYieldGross: 5.01, spread: -0.4 }))).toContain(
      'oggi comprare renderebbe 0,4 punti in più'
    );
  });

  it('drops the market-yield clause when it cannot be measured', () => {
    expect(plain(describeYield({ ...YIELD, currentYieldGross: null, spread: null }))).toBe(
      'Sul costo di quanto detieni oggi rendi il 4,6% lordo.'
    );
  });

  it('says nothing without a yield on cost', () => {
    expect(describeYield({ ...YIELD, yocGross: null })).toBeNull();
  });
});

describe('describeYieldFooter', () => {
  it('states the coverage and that the window never follows the period', () => {
    expect(plain(describeYieldFooter(YIELD))).toBe(
      'Su 7 strumenti con costo medio, ancora in portafoglio. La finestra è sempre gli ultimi 12 mesi: non segue il periodo scelto.'
    );
  });
});

describe('describePayerRanking', () => {
  it('keeps the sign of a payer, and of what was sold, below zero', () => {
    const one = { ...RANKING, payerCount: 2, heldPayerCount: 1, soldPayerCount: 1, soldNet: -40, top: { ...RANKING.top!, assetTicker: 'BTP', net: -150, count: 1 } };
    expect(plain(describePayerRanking(one, 'nel 2026'))).toBe('Ha pagato un solo strumento ancora in portafoglio nel 2026: BTP, −150 € in 1 stacco; altri −40 € da 1 strumento venduto.');
  });

  const RANKING: PayerRanking = {
    rows: [
      { key: 'a-eni', label: 'ENI', amount: 1062, percentage: 34.1 },
      { key: 'a-btp', label: 'BTP Italia Nv30', amount: 618, percentage: 19.8 },
    ],
    remainder: { label: 'Altri 5 strumenti', amount: 1436, percentage: 46.1 },
    total: 3116,
    payerCount: 7,
    heldPayerCount: 7,
    soldPayerCount: 0,
    soldNet: 0,
    top: { assetId: 'a-eni', assetTicker: 'ENI', assetName: 'Eni SpA', net: 1062, count: 4 },
  };

  it('counts the payers and names the biggest with its payment count', () => {
    expect(plain(describePayerRanking(RANKING, 'nel 2026'))).toBe(
      '7 strumenti hanno pagato nel 2026; ENI ha pagato di più, 1062 € in 4 stacchi.'
    );
  });

  it('uses the singular for one payment', () => {
    expect(
      plain(describePayerRanking({ ...RANKING, top: { ...RANKING.top!, count: 1 } }, 'nel 2026'))
    ).toContain('1062 € in 1 stacco.');
  });

  it('does not rank a single payer against itself', () => {
    expect(
      plain(
        describePayerRanking(
          { ...RANKING, rows: [RANKING.rows[0]], remainder: null, payerCount: 1, heldPayerCount: 1, total: 1062 },
          'nel 2026'
        )
      )
    ).toBe('Ha pagato un solo strumento nel 2026: ENI, 1062 € in 4 stacchi.');
  });

  it('says nothing when nobody paid', () => {
    expect(
      describePayerRanking(
        { rows: [], remainder: null, total: 0, payerCount: 0, heldPayerCount: 0, soldPayerCount: 0, soldNet: 0, top: null },
        'nel 2026'
      )
    ).toBeNull();
  });

  // Seen on a mirror on 2026-09-14: two shares paid in spring and were sold since, the bond is
  // the only payer still held. The rows rank what is held; the sold money is named.
  it('ranks the held payers and names what the sold ones paid, in its own clause', () => {
    const ranking: PayerRanking = {
      rows: [{ key: 'a-orn', label: 'Ornitorinco', amount: 120, percentage: 40 }],
      remainder: { label: '2 strumenti venduti', amount: 180, percentage: 60 },
      total: 300,
      payerCount: 3,
      heldPayerCount: 1,
      soldPayerCount: 2,
      soldNet: 180,
      top: { assetId: 'a-orn', assetTicker: 'Ornitorinco', assetName: 'Ornitorinco 2035', net: 120, count: 2 },
    };
    expect(plain(describePayerRanking(ranking, 'nel 2026'))).toBe(
      'Ha pagato un solo strumento ancora in portafoglio nel 2026: Ornitorinco, 120 € in 2 stacchi; altri 180 € da 2 strumenti venduti.'
    );
    expect(plain(describePayerRanking({ ...ranking, heldPayerCount: 2 }, 'nel 2026'))).toBe(
      '2 strumenti in portafoglio hanno pagato nel 2026; Ornitorinco ha pagato di più, 120 € in 2 stacchi; altri 180 € da 2 strumenti venduti.'
    );
  });

  it('says so when every payer of the period has been sold', () => {
    const ranking: PayerRanking = {
      rows: [],
      remainder: { label: '2 strumenti venduti', amount: 180, percentage: 100 },
      total: 180,
      payerCount: 2,
      heldPayerCount: 0,
      soldPayerCount: 2,
      soldNet: 180,
      top: null,
    };
    expect(plain(describePayerRanking(ranking, 'nel 2026'))).toBe(
      'Nessuno strumento ancora in portafoglio ha pagato nel 2026: 180 € vengono da 2 strumenti venduti.'
    );
    expect(plain(describePayerRanking({ ...ranking, payerCount: 1, soldPayerCount: 1, soldNet: 44, total: 44 }, 'nel 2026'))).toBe(
      'Nessuno strumento ancora in portafoglio ha pagato nel 2026: 44 € viene da uno strumento venduto.'
    );
  });
});

describe('describeSoldIncomeNote', () => {
  it('says where the sold income went, and that it is not income to count on', () => {
    expect(plain(describeSoldIncomeNote(180, 2))).toBe('I 180 € da 2 strumenti venduti restano fuori: non sono reddito su cui contare.');
    expect(plain(describeSoldIncomeNote(44, 1))).toBe('I 44 € da uno strumento venduto restano fuori: non sono reddito su cui contare.');
  });

  it('is absent without sold payers', () => {
    expect(describeSoldIncomeNote(0, 0)).toBeNull();
  });
});

describe('describeUpcomingDate', () => {
  it('drops the year inside the current year and prints it outside', () => {
    expect(describeUpcomingDate(new Date(2026, 11, 10, 12), NOW)).toBe('10 dic');
    // The BTP's final premium: «10 mar · 70 €» beside this year's coupons read like next spring.
    expect(describeUpcomingDate(new Date(2032, 2, 10, 12), NOW)).toBe('10 mar 2032');
  });
});

describe('describePaymentsFooter', () => {
  it('names the announced state by its chip, not by a shade of grey', () => {
    expect(plain(describePaymentsFooter())).toContain('chip «Attesa»');
    expect(plain(describePaymentsFooter())).not.toContain('grigio');
  });
});

describe('describeYearlyIncome', () => {
  const SUMMARY_YEARS: YearlyIncomeSummary = {
    years: [
      { year: 2022, gross: 880, net: 690, ongoing: false },
      { year: 2023, gross: 1810, net: 1420, ongoing: false },
      { year: 2024, gross: 3200, net: 2510, ongoing: false },
      { year: 2025, gross: 5070, net: 3980, ongoing: false },
      { year: 2026, gross: 3998, net: 3116, ongoing: true },
    ],
    closedCount: 4,
    average: 2150,
    best: { year: 2025, gross: 5070, net: 3980, ongoing: false },
    worst: { year: 2022, gross: 880, net: 690, ongoing: false },
    ongoing: { year: 2026, gross: 3998, net: 3116, ongoing: true },
  };

  it('averages the CLOSED years only and names the best', () => {
    expect(plain(describeYearlyIncome(SUMMARY_YEARS))).toBe(
      'In media 2150 € netti l’anno sui 4 anni chiusi; il migliore è stato il 2025 (3980 €).'
    );
  });

  it('says when the running year has already passed the best closed one', () => {
    const passed = { ...SUMMARY_YEARS, ongoing: { year: 2026, gross: 5400, net: 4200, ongoing: true } };
    expect(plain(describeYearlyIncome(passed))).toBe(
      'In media 2150 € netti l’anno sui 4 anni chiusi; il 2026 ha già superato il 2025 (3980 €).'
    );
  });

  it('does not average a single closed year', () => {
    expect(
      plain(
        describeYearlyIncome({
          ...SUMMARY_YEARS,
          years: SUMMARY_YEARS.years.slice(3),
          closedCount: 1,
          average: 3980,
          worst: SUMMARY_YEARS.best,
        })
      )
    ).toBe('Un solo anno chiuso, il 2025: 3980 € netti.');
  });

  it('keeps the sign of a year the rateos took below zero', () => {
    const below = { year: 2025, gross: -150, net: -150, ongoing: false };
    const worse = { year: 2024, gross: -300, net: -300, ongoing: false };
    expect(plain(describeYearlyIncome({ ...SUMMARY_YEARS, years: [below], closedCount: 1, average: -150, best: below, worst: below }))).toBe('Un solo anno chiuso, il 2025: −150 € netti.');
    expect(plain(describeYearlyIncome({ ...SUMMARY_YEARS, years: [worse, below], closedCount: 2, average: -225, best: below, worst: worse, ongoing: null }))).toBe(
      'In media −225 € netti l’anno sui 2 anni chiusi; il migliore è stato il 2025 (−150 €).'
    );
  });

  it('does not rank a year against nothing — it says why there is no comparison', () => {
    expect(
      plain(
        describeYearlyIncome({
          years: [SUMMARY_YEARS.years[4]],
          closedCount: 0,
          average: null,
          best: null,
          worst: null,
          ongoing: SUMMARY_YEARS.ongoing,
        })
      )
    ).toBe('Il 2026 è il primo anno con dividendi: non c’è ancora un anno chiuso da confrontare.');
  });
});

describe('describeYearlyFooter', () => {
  it('says the running year is drawn but not ranked', () => {
    expect(
      plain(
        describeYearlyFooter({
          years: [],
          closedCount: 4,
          average: 2150,
          best: null,
          worst: null,
          ongoing: { year: 2026, gross: 3998, net: 3116, ongoing: true },
        })
      )
    ).toBe('La tratteggiata è la media dei 4 anni chiusi. Il 2026 è ancora in corso: non entra nel confronto.');
  });

  it('calls a single closed year by its name, not an average', () => {
    expect(plain(describeYearlyFooter({ years: [], closedCount: 1, average: 150, best: null, worst: null, ongoing: null }))).toBe('La tratteggiata è l’unico anno chiuso.');
  });

  it('drops the running-year clause once every year on the chart has closed', () => {
    expect(
      plain(
        describeYearlyFooter({ years: [], closedCount: 4, average: 2150, best: null, worst: null, ongoing: null })
      )
    ).toBe('La tratteggiata è la media dei 4 anni chiusi.');
  });
});

describe('describePaymentsInventory', () => {
  const INVENTORY: PaymentsInventory = {
    total: 15,
    receivedCount: 12,
    receivedNet: 3116,
    announcedCount: 3,
    announcedNet: 712,
    largest: { label: 'BTP Italia Nv30', net: 618, dividendType: 'coupon' },
  };

  it('keeps received and announced apart, and names the largest row', () => {
    expect(plain(describePaymentsInventory(INVENTORY))).toBe(
      '15 voci: 12 incassate (3116 €) e 3 annunciate (712 €); la più grande è la cedola BTP Italia Nv30 (618 €).'
    );
  });

  it('keeps the sign of the rows a bond\'s rateo took below zero', () => {
    expect(
      plain(describePaymentsInventory({ total: 2, receivedCount: 2, receivedNet: -89, announcedCount: 0, announcedNet: 0, largest: { label: 'BTP', net: -29, dividendType: 'accrued' } }))
    ).toBe('2 voci incassate (−89 €); la più grande è il rateo BTP (−29 €).');
  });

  it('does not introduce an ordinary dividend as a type — the list is already dividends', () => {
    expect(
      plain(describePaymentsInventory({ ...INVENTORY, largest: { label: 'ORNI', net: 888, dividendType: 'ordinary' } }))
    ).toContain('la più grande è ORNI (888 €)');
  });

  it('gives every other type its own article, elision included', () => {
    const largest = (dividendType: PaymentsInventory['largest']) =>
      plain(describePaymentsInventory({ ...INVENTORY, largest: dividendType }));
    expect(largest({ label: 'X', net: 10, dividendType: 'interim' })).toContain("è l'acconto X");
    expect(largest({ label: 'X', net: 10, dividendType: 'finalPremium' })).toContain('è il premio finale X');
    expect(largest({ label: 'X', net: 10, dividendType: 'extraordinary' })).toContain('è il dividendo straordinario X');
  });

  it('drops the announced clause when nothing is announced', () => {
    expect(plain(describePaymentsInventory({ ...INVENTORY, total: 12, announcedCount: 0, announcedNet: 0 }))).toBe(
      '12 voci incassate (3116 €); la più grande è la cedola BTP Italia Nv30 (618 €).'
    );
  });

  it('says nothing for an empty list', () => {
    expect(
      describePaymentsInventory({
        total: 0,
        receivedCount: 0,
        receivedNet: 0,
        announcedCount: 0,
        announcedNet: 0,
        largest: null,
      })
    ).toBeNull();
  });
});

describe('describePaymentsCount', () => {
  it('counts the rows, and says how many of how many while narrowed', () => {
    expect(plain(describePaymentsCount(15, 15))).toBe('15 voci');
    expect(plain(describePaymentsCount(4, 15))).toBe('4 di 15 voci');
    expect(plain(describePaymentsCount(0, 0))).toBe('nessuna voce');
  });
});

describe('describeMonthlyWindow', () => {
  it('names the window the bars actually cover', () => {
    expect(plain(describeMonthlyWindow('month', 6))).toBe('Ultimi 6 mesi');
    expect(plain(describeMonthlyWindow('year', 8))).toBe('Mese per mese');
    expect(plain(describeMonthlyWindow('rolling12', 12))).toBe('Ultimi 12 mesi');
    expect(plain(describeMonthlyWindow('all', 12))).toBe('Ultimi 12 mesi');
  });
});

// A coverage strip is a shape, not a sentence: the only thing the narrative owns is the
// names of the dry months it feeds describeReliability.
describe('dry-month names', () => {
  it('names none when an unpaid month did receive money: «non è arrivato niente» would be false of it', () => {
    const month = (m: number, paid: boolean, receivedOther = false) => ({ key: `2026-${m}`, year: 2026, month: m, label: '', net: 0, paid, receivedOther });
    expect(dryMonthNames([month(1, true), month(2, false)])).toEqual(['febbraio']);
    expect(dryMonthNames([month(1, true), month(2, false), month(3, false, true)])).toEqual([]);
  });

  it('are the months the strip marks as unpaid', () => {
    const months: CoverageMonth[] = [
      { key: '2026-1', year: 2026, month: 1, label: 'gen', net: 96, paid: true },
      { key: '2026-2', year: 2026, month: 2, label: 'feb', net: 0, paid: false },
    ];
    expect(months.filter((m) => !m.paid).map((m) => m.month)).toEqual([2]);
  });
});

describe('describeDpsGrowth', () => {
  const GROWTH: DpsGrowthSummary = {
    coverage: 5,
    median: 5.4,
    best: { assetTicker: 'ISP', latestYoyGrowth: 10.3 },
    years: [2022, 2023, 2024, 2025, 2026],
    ongoingYear: 2026,
  };

  it('states the median and names the leader on the last CLOSED year', () => {
    expect(plain(describeDpsGrowth(GROWTH))).toBe(
      'Su 5 strumenti con storico il dividendo per azione cresce del 5,4% l’anno (mediana); ISP è il migliore, +10,3% sull’ultimo anno chiuso.'
    );
  });

  it('says a shrinking dividend is shrinking', () => {
    expect(plain(describeDpsGrowth({ ...GROWTH, median: -3.2, best: null }))).toBe(
      'Su 5 strumenti con storico il dividendo per azione cala del 3,2% l’anno (mediana).'
    );
  });

  it('says nothing when nothing can be compared year over year', () => {
    expect(describeDpsGrowth({ ...GROWTH, median: null })).toBeNull();
  });
});

describe('describeTotalReturn', () => {
  const RETURN: TotalReturnSummary = {
    count: 7,
    average: 25.6,
    best: { assetTicker: 'VWCE', totalReturnPercentage: 62.4 },
    worst: { assetTicker: 'AGGH', totalReturnPercentage: -3.1 },
    negativeCount: 1,
  };

  it('calls the lone loser "il solo sotto zero"', () => {
    expect(plain(describeTotalReturn(RETURN))).toBe(
      'In media +25,6% sul capitale investito; VWCE è il migliore (+62,4%), AGGH il solo sotto zero (−3,1%).'
    );
  });

  it('calls it "il peggiore" when it is not below zero at all', () => {
    expect(
      plain(describeTotalReturn({ ...RETURN, worst: { assetTicker: 'AGGH', totalReturnPercentage: 4.2 }, negativeCount: 0 }))
    ).toContain('AGGH il peggiore (+4,2%)');
  });

  it('does not rank one row against itself', () => {
    expect(plain(describeTotalReturn({ ...RETURN, count: 1 }))).toBe('In media +25,6% sul capitale investito.');
  });

  it('says nothing with no rows', () => {
    expect(describeTotalReturn({ ...RETURN, count: 0 })).toBeNull();
  });
});

describe('describeReliabilityWindow', () => {
  it('agrees with the number in front of it', () => {
    expect(plain(describeReliabilityWindow(1))).toBe('1 mese');
    expect(plain(describeReliabilityWindow(8))).toBe('8 mesi');
  });
});

describe('describeYield — a spread that prints as zero is not a spread', () => {
  it('drops the clause when the two yields round to the same figure', () => {
    const flat = plain(describeYield({ ...YIELD, yocGross: 0.65, currentYieldGross: 0.66, spread: -0.01 }));
    expect(flat).not.toContain('punti');
    // «contro lo 0,7%» compared nothing: two yields that print the same are «in linea».
    expect(flat).toBe('Sul costo di quanto detieni oggi rendi lo 0,7% lordo, in linea con il valore di mercato.');
  });

  it('still states a spread that survives rounding', () => {
    expect(plain(describeYield(YIELD))).toContain('il prezzo d’ingresso vale 1,2 punti');
  });
});

describe('describeYearlyIncome — a first year with nothing to compare it to', () => {
  it('says why there is no comparison instead of leaving a bare bar', () => {
    expect(
      plain(
        describeYearlyIncome({
          years: [{ year: 2026, gross: 100, net: 80, ongoing: true }],
          closedCount: 0,
          average: null,
          best: null,
          worst: null,
          ongoing: { year: 2026, gross: 100, net: 80, ongoing: true },
        })
      )
    ).toBe('Il 2026 è il primo anno con dividendi: non c’è ancora un anno chiuso da confrontare.');
  });

  it('says nothing at all when there is not even a running year', () => {
    expect(
      describeYearlyIncome({ years: [], closedCount: 0, average: null, best: null, worst: null, ongoing: null })
    ).toBeNull();
  });
});

describe('describeFilteredDividends', () => {
  it('counts what the scrape dropped and offers the recovery only when a floor was the creation date', () => {
    expect(describeFilteredDividends(7, 1)).toBe(
      '7 dividendi non importati perché precedenti alla data in cui possiedi il titolo: per un titolo creato nell’app dopo l’acquisto, registra l’acquisto nel Registro operazioni con la sua data reale e scarica di nuovo.'
    );
    expect(describeFilteredDividends(1, 0)).toBe('1 dividendo non importato perché precedente alla data in cui possiedi il titolo.');
  });
});

/**
 * The closed rows' answers of Dividendi (2026-10-16): what each row says in the landscape index,
 * the segments joined with a space as the index's gap sets them. Falsified on 2026-10-16, one at a
 * time: «the net YOC, never the gross» went red with `yocGross` in its place; «one held payer, no
 * figure» went red with the `heldPayerCount < 2` branch removed; «one closed year is no mean» went
 * red with the `closedCount < 2` guard set to `< 1`.
 */
describe('describeDividendiClosedAnswers', () => {
  const answer = (narrative: Narrative | null | undefined) => (narrative ? narrative.map((s) => s.text).join(' ').replace(/ /g, ' ') : null);
  const RELIABILITY: DividendReliability = {
    monthsWithIncome: 3,
    monthsInWindow: 12,
    coveragePct: 0.25,
    topPayerSharePct: 0.6,
    topThreeSharePct: 0.704,
    topPayerTicker: 'ENEL',
    concentrationHhi: 0.45,
    payerCount: 3,
  };
  const payer = (assetTicker: string, net: number) => ({ assetId: assetTicker, assetTicker, assetName: `${assetTicker} SpA`, net, count: 2 });
  const RANKING: PayerRanking = {
    rows: [
      { key: 'ENEL', label: 'ENEL', amount: 600, percentage: 60 },
      { key: 'ENI', label: 'ENI', amount: 400, percentage: 40 },
    ],
    remainder: null,
    total: 1000,
    payerCount: 2,
    heldPayerCount: 2,
    soldPayerCount: 0,
    soldNet: 0,
    top: payer('ENEL', 600),
  };
  const year = (y: number, net: number, ongoing = false) => ({ year: y, gross: net * 1.3, net, ongoing });
  const YEARLY: YearlyIncomeSummary = {
    years: [year(2024, 1100), year(2025, 1300), year(2026, 900, true)],
    closedCount: 2,
    average: 1200,
    best: year(2025, 1300),
    worst: year(2024, 1100),
    ongoing: year(2026, 900, true),
  };
  const input = (overrides: Partial<Parameters<typeof describeDividendiClosedAnswers>[0]> = {}) =>
    describeDividendiClosedAnswers({ reliability: RELIABILITY, yieldSummary: YIELD, ranking: RANKING, yearly: YEARLY, ...overrides });

  it('should keep the sign of an average below zero in Per anno', () => {
    expect(answer(input({ yearly: { ...YEARLY, average: -225 } })[DIVIDEND_SECTION_IDS.perAnno])).toBe('in media −225 €');
  });

  it('should answer Affidabilità with the coverage, as its first KPI prints it', () => {
    expect(answer(input()[DIVIDEND_SECTION_IDS.affidabilita])).toBe('copertura 25%');
    expect(input({ reliability: { ...RELIABILITY, payerCount: 0 } })[DIVIDEND_SECTION_IDS.affidabilita]).toBeNull();
  });

  it('should answer Rendimento with the net YOC on two decimals — the gross one is the verdict’s', () => {
    expect(answer(input()[DIVIDEND_SECTION_IDS.rendimento])).toBe('YOC netto 3,59%');
    expect(input({ yieldSummary: null })[DIVIDEND_SECTION_IDS.rendimento]).toBeNull();
    expect(input({ yieldSummary: { ...YIELD, yocNet: null } })[DIVIDEND_SECTION_IDS.rendimento]).toBeNull();
  });

  it('should answer Chi paga di più with the largest held payer and its net', () => {
    const answers = input();
    expect(answer(answers[DIVIDEND_SECTION_IDS.pagatori])).toBe('ENEL 600 €');
    expect(answers[DIVIDEND_SECTION_IDS.pagatori]?.filter((s) => s.mono)).toHaveLength(1);
  });

  it('should name the one held payer without a figure: its net would be the verdict’s total again', () => {
    expect(answer(input({ ranking: { ...RANKING, payerCount: 1, heldPayerCount: 1 } })[DIVIDEND_SECTION_IDS.pagatori])).toBe('solo ENEL');
    const noTicker = { ...RANKING, payerCount: 1, heldPayerCount: 1, top: { ...payer('', 600), assetName: 'BTP Valore' } };
    expect(answer(input({ ranking: noTicker })[DIVIDEND_SECTION_IDS.pagatori])).toBe('solo BTP Valore');
  });

  it('should keep the payers scope with none, or with every payer sold', () => {
    expect(input({ ranking: { ...RANKING, payerCount: 0, heldPayerCount: 0, top: null } })[DIVIDEND_SECTION_IDS.pagatori]).toBeNull();
    expect(input({ ranking: { ...RANKING, heldPayerCount: 0, soldPayerCount: 2, top: null } })[DIVIDEND_SECTION_IDS.pagatori]).toBeNull();
  });

  it('should answer Per anno with the mean of the closed years, or «primo anno» with only the running one', () => {
    expect(answer(input()[DIVIDEND_SECTION_IDS.perAnno])).toBe('in media 1200 €');
    const firstYear: YearlyIncomeSummary = { years: [year(2026, 900, true)], closedCount: 0, average: null, best: null, worst: null, ongoing: year(2026, 900, true) };
    expect(answer(input({ yearly: firstYear })[DIVIDEND_SECTION_IDS.perAnno])).toBe('primo anno');
  });

  it('should keep «2 anni» with one closed year (the mean of one year is not a mean) and nothing without years', () => {
    const oneClosed: YearlyIncomeSummary = { ...YEARLY, years: [year(2025, 1300), year(2026, 900, true)], closedCount: 1, average: 1300, worst: year(2025, 1300) };
    expect(input({ yearly: oneClosed })[DIVIDEND_SECTION_IDS.perAnno]).toBeNull();
    const none: YearlyIncomeSummary = { years: [], closedCount: 0, average: null, best: null, worst: null, ongoing: null };
    expect(input({ yearly: none })[DIVIDEND_SECTION_IDS.perAnno]).toBeNull();
  });

  it('should leave Pagamenti its count (null): an inventory answers with how many rows it lists', () => {
    expect(input()[DIVIDEND_SECTION_IDS.pagamenti]).toBeNull();
  });

  it('should fit 22 visible characters on round figures', () => {
    for (const narrative of Object.values(input())) {
      if (narrative) expect(answer(narrative)!.length).toBeLessThanOrEqual(22);
    }
  });
});
