/**
 * Tests for lib/utils/patrimonioNarrative.ts — the pure layer behind Patrimonio's verdict and the
 * reading line of every tile on that page. Same mocking as overviewNarrative.test.ts: the module
 * only needs chartService's it-IT percentage formatter, whose Firebase chain is mocked away.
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

import {
  buildPatrimonioVerdict,
  describeBondRow,
  describeCashAccounts,
  describeInstrumentReturns,
  describeInstruments,
  describeLastPriceUpdate,
  describeManualValuation,
  describeMonthTrades,
  describeMortgage,
  describeMortgageScope,
  describeMortgageYearScope,
  formatHoldingCounts,
  patrimonioRestLabel,
  pluralArticleFor,
  type PatrimonioVerdictInput,
} from '@/lib/utils/patrimonioNarrative';
import { closedVerdictViolations, composeClosedVerdict } from '@/lib/utils/closedVerdict';
import { narrativeToText, splitVerdict, type Narrative } from '@/lib/utils/narrative';
import type { StripFigure } from '@/lib/utils/verdictStrip';
import type { MortgageSummary } from '@/lib/utils/mortgageSummary';

// Intl 'it-IT' puts a no-break space before "€" (see AGENTS.md → Italian Localization); the
// expectations below are written the way the screen prints them, with the nbsp flattened.
const plain = (narrative: Narrative) => narrativeToText(narrative).replace(/ /g, ' ');

const AUGUST: PatrimonioVerdictInput = {
  month: 8,
  totalValue: 412425.85,
  monthlyVariation: { value: 3214.2, percentage: 0.79 },
  isNewATH: false,
  instrumentCount: 16,
  accountCount: 3,
  marketEffect: 2000,
  topMover: { id: 'orni', name: 'Ornitorinco World', delta: 2140 },
};

describe('buildPatrimonioVerdict — headline and tone', () => {
  it('should call a growing portfolio growing', () => {
    const verdict = buildPatrimonioVerdict(AUGUST);
    expect(verdict.headline).toBe('Il portafoglio cresce.');
    expect(verdict.tone).toBe('positive');
  });

  it('should name the record when the month is a new all-time high', () => {
    const verdict = buildPatrimonioVerdict({ ...AUGUST, isNewATH: true });
    expect(verdict.headline).toBe('Il portafoglio è al massimo storico.');
    expect(verdict.tone).toBe('positive');
  });

  it('should not call a falling month a record: the ATH headline needs a non-negative month', () => {
    // isNewATH is measured on the live total, the monthly variation on the month's snapshot: the two
    // can disagree intraday, and the headline must follow the sign the sentence prints.
    const verdict = buildPatrimonioVerdict({ ...AUGUST, isNewATH: true, monthlyVariation: { value: -2000, percentage: -0.5 }, marketEffect: -1500 });
    expect(verdict.headline).toBe('Il portafoglio è in calo: il mercato ha pesato.');
    expect(verdict.tone).toBe('negative');
  });

  it('should credit the flows, not the market, when the portfolio grew while the market lost', () => {
    const verdict = buildPatrimonioVerdict({ ...AUGUST, marketEffect: -900, topMover: { id: 'x', name: 'X', delta: -900 } });
    expect(verdict.headline).toBe('Il portafoglio cresce, nonostante il mercato.');
    expect(verdict.tone).toBe('positive');
  });

  it('should blame the market only when the market actually lost money', () => {
    const down = { ...AUGUST, monthlyVariation: { value: -2100, percentage: -0.5 } };
    expect(buildPatrimonioVerdict({ ...down, marketEffect: -1500 })).toMatchObject({
      headline: 'Il portafoglio è in calo: il mercato ha pesato.',
      tone: 'negative',
    });
    expect(buildPatrimonioVerdict({ ...down, marketEffect: 900 })).toMatchObject({
      headline: 'Il portafoglio è in calo, nonostante il mercato.',
      tone: 'warning',
    });
    expect(buildPatrimonioVerdict({ ...down, marketEffect: null, topMover: null })).toMatchObject({
      headline: 'Il portafoglio è in calo.',
      tone: 'negative',
    });
  });

  it('should stay neutral when there is no prior snapshot to compare against', () => {
    const verdict = buildPatrimonioVerdict({ ...AUGUST, monthlyVariation: null, marketEffect: null, topMover: null });
    expect(verdict.headline).toBe('Il tuo portafoglio ad agosto.');
    expect(verdict.tone).toBe('neutral');
  });
});

describe('buildPatrimonioVerdict — sentence', () => {
  it('should state value, monthly change, the counts and the instrument that drove the month', () => {
    expect(plain(buildPatrimonioVerdict(AUGUST).sentence)).toBe(
      'Il portafoglio vale 412.425,85 €: +3214,20 € (+0,79%) su luglio, 16 strumenti e 3 conti. ' +
        'Sul mercato ha spinto soprattutto Ornitorinco World (+2140 €). ' +
        'Di quel movimento: +2000 € dal mercato e +1214 € tra risparmio e altre variazioni.',
    );
  });

  it('should name the debts repaid and the pension contributions in the split, like the Panoramica', () => {
    // 3214,20 = 2000 + 300 + 500 + 414,20 (owner, 2026-10-14: the user's money has a name).
    const verdict = buildPatrimonioVerdict({ ...AUGUST, monthFlows: { pensionPaidIn: 500, debts: [{ name: 'Mutuo', repaid: 300 }] } });
    expect(plain(verdict.sentence)).toContain(
      'Di quel movimento: +2000 € dal mercato, +300 € di debito rimborsato (Mutuo), +500 € versati nel fondo pensione, +414 € tra risparmio e altre variazioni.',
    );
  });

  it('should name the tax over the market and tell the sale, like the Panoramica', () => {
    const verdict = buildPatrimonioVerdict({
      ...AUGUST,
      month: 9,
      monthlyVariation: { value: -5000, percentage: -1.66 },
      marketEffect: -1100,
      topMover: { id: 'orni', name: 'Ornitorinco World', delta: -600 },
      sales: {
        proceeds: 40000,
        realizedGain: 16000,
        estimatedTax: 4160,
        instruments: [{ id: 'orni', name: 'Ornitorinco World', proceeds: 40000, realizedGain: 16000, estimatedTax: 4160 }],
        brokenLedgers: 0,
      },
    });
    expect(verdict.headline).toBe('Il portafoglio è in calo: il mercato ha pesato, le tasse sulle vendite di più.');
    expect(plain(verdict.sentence)).toContain(
      'Hai venduto Ornitorinco World per 40.000 € con una plusvalenza di 16.000 € e pagato circa 4160 € di tasse: ' +
        'senza, il mese avrebbe fatto −840 € (−1100 € dal mercato e +260 € tra risparmio e altre variazioni).',
    );
    expect(plain(verdict.sentence)).not.toContain('Di quel movimento');
  });

  it('should name the tax before the record when the tax took the growth', () => {
    // A new high at +0,04% with 4160 € withheld on ORNI.
    const verdict = buildPatrimonioVerdict({
      ...AUGUST,
      month: 9,
      isNewATH: true,
      monthlyVariation: { value: 120, percentage: 0.04 },
      marketEffect: 2000,
      savings: 2100,
      topMover: { id: 'tapiro', name: 'TAPIRO', delta: 500 },
      sales: {
        proceeds: 40000,
        realizedGain: 16000,
        estimatedTax: 4160,
        instruments: [{ id: 'orni', name: 'ORNI', proceeds: 40000, realizedGain: 16000, estimatedTax: 4160 }],
        brokenLedgers: 0,
        purchases: { amount: 34000, instrumentCount: 6 },
      },
    });
    expect(verdict.headline).toBe('Il portafoglio è in pari: le tasse sulla vendita di ORNI si sono prese la crescita.');
    expect(verdict.tone).toBe('warning');
    expect(plain(verdict.sentence)).toContain(
      'senza, il mese avrebbe fatto +4280 € (+2000 € dal mercato e +2100 € risparmiati). ' +
        'Nello stesso mese hai comprato 6 strumenti per 34.000 €.',
    );
  });

  it('should say that the top instrument weighed when its price effect is negative', () => {
    const sentence = buildPatrimonioVerdict({
      ...AUGUST,
      monthlyVariation: { value: -2100, percentage: -0.5 },
      marketEffect: -1500,
      topMover: { id: 'btc', name: 'Bitcoin', delta: -1800 },
    }).sentence;
    expect(plain(sentence)).toBe(
      'Il portafoglio vale 412.425,85 €: −2100,00 € (−0,50%) su luglio, 16 strumenti e 3 conti. Sul mercato ha pesato soprattutto Bitcoin (−1800 €). ' +
        'Di quel movimento: −1500 € dal mercato e −600 € tra risparmio e altre variazioni.',
    );
  });

  it('should drop the monthly clause and the driver when there is nothing to compare against', () => {
    const sentence = buildPatrimonioVerdict({ ...AUGUST, monthlyVariation: null, marketEffect: null, topMover: null }).sentence;
    expect(plain(sentence)).toBe('Il portafoglio vale 412.425,85 €, 16 strumenti e 3 conti.');
  });

  it('should print the euro with «—» for a percentage that last month\'s zero does not measure', () => {
    const verdict = buildPatrimonioVerdict({ ...AUGUST, monthlyVariation: { value: 412425.85, percentage: null }, marketEffect: null, topMover: null });
    expect(plain(verdict.sentence)).toBe('Il portafoglio vale 412.425,85 €: +412.425,85 € (—) su luglio, 16 strumenti e 3 conti.');
  });

  it('should print the year the same way, its euro first', () => {
    const verdict = buildPatrimonioVerdict({ ...AUGUST, yearlyVariation: { value: 412425.85, percentage: null } });
    expect(plain(verdict.sentence)).toContain('Da inizio anno +412.425,85 € (—).');
  });

  it('should never name a driver when the market effect could not be measured', () => {
    // A top mover without an attributable market effect is a payload inconsistency: stay silent.
    const sentence = buildPatrimonioVerdict({ ...AUGUST, marketEffect: null }).sentence;
    expect(plain(sentence)).toBe('Il portafoglio vale 412.425,85 €: +3214,20 € (+0,79%) su luglio, 16 strumenti e 3 conti.');
  });

  it('should use the singular for one instrument or one account and omit a zero count', () => {
    const one = buildPatrimonioVerdict({ ...AUGUST, instrumentCount: 1, accountCount: 1, marketEffect: null, topMover: null });
    expect(plain(one.sentence)).toContain(', 1 strumento e 1 conto.');
    const noAccounts = buildPatrimonioVerdict({ ...AUGUST, accountCount: 0, marketEffect: null, topMover: null });
    expect(plain(noAccounts.sentence)).toContain(', 16 strumenti.');
    const onlyAccounts = buildPatrimonioVerdict({ ...AUGUST, instrumentCount: 0, accountCount: 2, marketEffect: null, topMover: null });
    expect(plain(onlyAccounts.sentence)).toContain(', 2 conti.');
    const empty = buildPatrimonioVerdict({ ...AUGUST, instrumentCount: 0, accountCount: 0, monthlyVariation: null, marketEffect: null, topMover: null });
    expect(plain(empty.sentence)).toBe('Il portafoglio vale 412.425,85 €.');
  });

  it('should roll the previous month back to December in January', () => {
    expect(plain(buildPatrimonioVerdict({ ...AUGUST, month: 1 }).sentence)).toContain('su dicembre');
  });

  it('should mark figures as mono with their sign and keep the counts mono without a sign', () => {
    const segments = buildPatrimonioVerdict(AUGUST).sentence;
    expect(segments.find((s) => s.text.startsWith('+3214,20'))).toMatchObject({ mono: true, sign: 'positive' });
    const count = segments.find((s) => s.text === '16');
    expect(count).toMatchObject({ mono: true });
    expect(count?.sign).toBeUndefined();
    // The instrument's name is prose, never a figure.
    expect(segments.find((s) => s.text.includes('Vanguard'))?.mono).toBeUndefined();
  });
});

describe('tile readings', () => {
  it('describeCashAccounts should read the share on the accounts and the largest balance', () => {
    expect(plain(describeCashAccounts(7.2, { name: 'Conto Fineco', balance: 18420.1 }, 3)!)).toBe(
      'Il 7,2% del patrimonio è sui conti; 18.420 € su Conto Fineco.',
    );
    expect(plain(describeCashAccounts(7.2, { name: 'Conto Fineco', balance: 18420.1 }, 1)!)).toBe(
      'Il 7,2% del patrimonio è su Conto Fineco.',
    );
    expect(plain(describeCashAccounts(8.4, { name: 'Revolut', balance: 1230.55 }, 2)!)).toBe(
      "L'8,4% del patrimonio è sui conti; 1231 € su Revolut.",
    );
    // The article follows the ROUNDED figure that is printed, and zero takes "lo".
    expect(plain(describeCashAccounts(7.96, { name: 'Revolut', balance: 100 }, 1)!)).toBe("L'8,0% del patrimonio è su Revolut.");
    expect(plain(describeCashAccounts(0.5, { name: 'Revolut', balance: 100 }, 1)!)).toBe('Lo 0,5% del patrimonio è su Revolut.');
    expect(plain(describeCashAccounts(10.97, { name: 'Revolut', balance: 100 }, 1)!)).toBe("L'11,0% del patrimonio è su Revolut.");
    expect(describeCashAccounts(0, null, 0)).toBeNull();
  });

  it('describeMonthTrades should read what was bought and sold, or the absence of trades', () => {
    expect(plain(describeMonthTrades(2500, 800, 8))).toBe('Hai comprato 2500 € e venduto 800 €.');
    expect(plain(describeMonthTrades(2500, 0, 8))).toBe('Hai comprato 2500 €, nessuna vendita.');
    expect(plain(describeMonthTrades(0, 800, 8))).toBe('Hai venduto 800 €, nessun acquisto.');
    expect(plain(describeMonthTrades(0, 0, 8))).toBe('Nessuna operazione ad agosto.');
    expect(plain(describeMonthTrades(0, 0, 5))).toBe('Nessuna operazione a maggio.');
  });

  it('describeInstrumentReturns should read the aggregate return and the best position', () => {
    expect(plain(describeInstrumentReturns(8.1, { name: 'Ferrari', returnPercent: 44.52 })!)).toBe(
      'Le posizioni rendono +8,1% sul costo; Ferrari rende di più (+44,5%).',
    );
    expect(plain(describeInstrumentReturns(-3.2, { name: 'Bitcoin', returnPercent: 1.2 })!)).toBe(
      'Le posizioni sono sotto il costo del 3,2%; Bitcoin rende di più (+1,2%).',
    );
    expect(plain(describeInstrumentReturns(-8.1, null)!)).toBe("Le posizioni sono sotto il costo dell'8,1%.");
    expect(plain(describeInstrumentReturns(-0.5, null)!)).toBe('Le posizioni sono sotto il costo dello 0,5%.');
    expect(plain(describeInstrumentReturns(8.1, null)!)).toBe('Le posizioni rendono +8,1% sul costo.');
    expect(describeInstrumentReturns(null, null)).toBeNull();
  });

  it('describeInstruments should count the instruments, the hand-valued ones and the top weights', () => {
    expect(plain(describeInstruments(16, 2, { count: 3, percent: 39.3 })!)).toBe(
      '16 strumenti, 2 valutati a mano; i 3 maggiori pesano il 39,3%.',
    );
    expect(plain(describeInstruments(16, 1, { count: 3, percent: 39.3 })!)).toBe(
      '16 strumenti, 1 valutato a mano; i 3 maggiori pesano il 39,3%.',
    );
    expect(plain(describeInstruments(5, 0, { count: 3, percent: 80 })!)).toBe("5 strumenti; i 3 maggiori pesano l'80,0%.");
    expect(plain(describeInstruments(5, 0, { count: 3, percent: 79.97 })!)).toBe("5 strumenti; i 3 maggiori pesano l'80,0%.");
    expect(plain(describeInstruments(8, 0, { count: 3, percent: 11 })!)).toBe("8 strumenti; i 3 maggiori pesano l'11,0%.");
    expect(plain(describeInstruments(20, 0, { count: 8, percent: 70 })!)).toBe('20 strumenti; gli 8 maggiori pesano il 70,0%.');
    expect(plain(describeInstruments(1, 1, null)!)).toBe('1 strumento, valutato a mano.');
    // The loans apart, as in the verdict.
    expect(plain(describeInstruments(16, 2, { count: 3, percent: 39.3 }, 3)!)).toBe(
      '16 strumenti e 3 prestiti, 2 strumenti valutati a mano; i 3 maggiori pesano il 39,3%.',
    );
    expect(plain(describeInstruments(1, 1, null, 1)!)).toBe('1 strumento e 1 prestito, lo strumento valutato a mano.');
    expect(plain(describeInstruments(0, 0, null, 1)!)).toBe('1 prestito.');
    expect(describeInstruments(0, 0, null)).toBeNull();
    expect(plain(describeInstruments(2, 0, null)!)).toBe('2 strumenti.');
    expect(describeInstruments(0, 0, null)).toBeNull();
  });

  it('pluralArticleFor should elide before the vowel-initial numbers', () => {
    expect([3, 8, 11, 15, 18, 80, 100].map(pluralArticleFor)).toEqual(['i', 'gli', 'gli', 'i', 'i', 'gli', 'i']); // diciotto starts with a consonant
  });

  it('formatHoldingCounts should print the counts the verdict uses, as plain text', () => {
    expect(formatHoldingCounts(16, 3)).toBe('16 strumenti e 3 conti');
    expect(formatHoldingCounts(1, 0)).toBe('1 strumento');
    expect(formatHoldingCounts(0, 0)).toBe('');
  });

  it('describeLastPriceUpdate should say today, yesterday or the date, in Italian wall-clock time', () => {
    // UTC instants, expectations in the Rome wall clock (CEST = UTC+2), so the test is the same on
    // any machine and actually exercises the conversion.
    const now = new Date(Date.UTC(2026, 7, 22, 10, 0)); // 22/08/2026 12:00 in Rome
    expect(describeLastPriceUpdate(new Date(Date.UTC(2026, 7, 22, 7, 12)), now)).toBe('prezzi aggiornati oggi alle 09:12');
    expect(describeLastPriceUpdate(new Date(Date.UTC(2026, 7, 21, 16, 40)), now)).toBe('prezzi aggiornati ieri alle 18:40');
    // 23:30 UTC on the 21st is already 01:30 on the 22nd in Rome: "oggi".
    expect(describeLastPriceUpdate(new Date(Date.UTC(2026, 7, 21, 23, 30)), now)).toBe('prezzi aggiornati oggi alle 01:30');
    expect(describeLastPriceUpdate(new Date(Date.UTC(2026, 7, 14, 16, 40)), now)).toBe('prezzi aggiornati il 14/08 alle 18:40');
    // A quote older than the calendar year names its year, or a stale ticker reads as three weeks ago.
    expect(describeLastPriceUpdate(new Date(Date.UTC(2025, 8, 14, 16, 0)), now)).toBe('prezzi aggiornati il 14/09/2025 alle 18:00');
    expect(describeLastPriceUpdate(null, now)).toBeNull();
  });
});

describe('describeBondRow / describeManualValuation — the sub-line under a row', () => {
  const now = new Date(Date.UTC(2026, 8, 14, 10, 0)); // 14/09/2026 12:00 in Rome

  it('names the maturity and the next coupon, the year only when it is not the current one', () => {
    expect(describeBondRow({ maturityDate: new Date(Date.UTC(2032, 2, 4, 11)), hasCoupons: true }, new Date(Date.UTC(2026, 8, 4, 11)), now)).toBe(
      'scade il 04/03/2032 · prossima cedola 04/09',
    );
    expect(describeBondRow({ maturityDate: new Date(Date.UTC(2027, 0, 15, 11)), hasCoupons: true }, new Date(Date.UTC(2027, 0, 15, 11)), now)).toBe(
      'scade il 15/01/2027 · prossima cedola 15/01/2027',
    );
  });

  it('drops the coupon clause for a zero coupon, a matured bond or an unknown next date', () => {
    expect(describeBondRow({ maturityDate: new Date(Date.UTC(2027, 0, 15, 11)), hasCoupons: false }, null, now)).toBe('scade il 15/01/2027');
    expect(describeBondRow({ maturityDate: new Date(Date.UTC(2027, 0, 15, 11)), hasCoupons: true }, null, now)).toBe('scade il 15/01/2027');
    expect(describeBondRow({ maturityDate: new Date(Date.UTC(2027, 0, 15, 11)), hasCoupons: true }, new Date(Date.UTC(2027, 6, 15, 11)), now)).toBe('scade il 15/01/2027');
    expect(describeBondRow({ maturityDate: new Date('x'), hasCoupons: true }, null, now)).toBeNull();
  });

  it('says the redemption is to be recorded once matured and still held', () => {
    expect(describeBondRow({ maturityDate: new Date(Date.UTC(2026, 2, 4, 11)), hasCoupons: true, awaitsRedemption: true }, null, now)).toBe(
      'scaduta il 04/03 · rimborso da registrare',
    );
  });

  it('dates a hand-typed value, and says nothing without a date', () => {
    expect(describeManualValuation(new Date(Date.UTC(2026, 7, 12, 11)), now)).toBe('valore a mano dal 12/08');
    expect(describeManualValuation(new Date(Date.UTC(2025, 11, 30, 11)), now)).toBe('valore a mano dal 30/12/2025');
    expect(describeManualValuation(null, now)).toBeNull();
    expect(describeManualValuation(new Date('x'), now)).toBeNull();
  });
});

describe('describeMortgage — the «Mutuo» tile\'s reading', () => {
  const BASE: MortgageSummary = {
    loanId: 'mutuo-casa',
    loanName: 'Mutuo Casa',
    propertyName: 'Casa',
    kind: 'mortgage',
    debt: 65_608.36,
    annualRatePct: 0.7,
    year: 2026,
    yearPrincipal: 518.73,
    yearInterest: 38.57,
    yearInstalments: 1,
    totalInterest: 38.57,
    trackedSince: new Date(2026, 8, 28, 12),
    byYear: [{ year: 2026, interest: 38.57, principal: 518.73, instalments: 1, partialFrom: new Date(2026, 8, 28, 12) }],
    next: { date: new Date(2026, 9, 28, 12), amount: 557.3, principal: 519.03, interest: 38.27 },
    payoff: { kind: 'date', months: 122, date: new Date(2036, 10, 28, 12) },
  };

  it('should say what the year\'s instalments paid in interest and repaid, then where the plan ends', () => {
    expect(plain(describeMortgage(BASE))).toBe(
      'Nel 2026 hai pagato 38,57 € di interessi e rimborsato 518,73 € di capitale, in 1 rata; al ritmo di oggi il mutuo si chiude a novembre 2036.'
    );
  });

  it('should call a personal loan a prestito where it closes', () => {
    expect(plain(describeMortgage({ ...BASE, kind: 'loan', propertyName: null, loanName: 'Prestito auto' }))).toContain('il prestito si chiude a novembre 2036.');
  });

  it('should speak of the first linked instalment before any has been paid', () => {
    const summary = { ...BASE, yearInstalments: 0, yearInterest: 0, yearPrincipal: 0, totalInterest: 0, trackedSince: null };
    expect(plain(describeMortgage(summary))).toBe(
      'La prima rata collegata, il 28 ottobre, rimborserà 519,03 € di capitale; 38,27 € saranno interessi; al ritmo di oggi il mutuo si chiude a novembre 2036.'
    );
  });

  it('should say the instalment cannot end a debt whose interest it barely covers', () => {
    expect(plain(describeMortgage({ ...BASE, payoff: { kind: 'never' } }))).toContain('con questa rata il debito non scende: copre appena gli interessi.');
  });

  it('should name from when the interest is measured, and the TAN — or its absence', () => {
    expect(describeMortgageScope(BASE)).toBe('Interessi dalle rate collegate, da settembre 2026 · TAN 0,7%.');
    expect(describeMortgageScope({ ...BASE, annualRatePct: undefined, trackedSince: null })).toBe(
      'Interessi dalle rate collegate, dalla prima pagata · senza TAN: ogni rata va tutta in capitale.'
    );
  });
});

describe('describeMortgageYearScope — a partial year says so', () => {
  const year = (y: number, partialFrom: Date | null) => ({ year: y, interest: 1, principal: 1, instalments: 1, partialFrom });

  it('should mark the first measured year from the link, and the running year as not over', () => {
    expect(describeMortgageYearScope(year(2026, new Date(2026, 8, 28, 12)), 2027)).toBe('da settembre');
    expect(describeMortgageYearScope(year(2027, null), 2027)).toBe('finora');
    expect(describeMortgageYearScope(year(2026, new Date(2026, 8, 28, 12)), 2026)).toBe('da settembre, finora');
  });

  it('should leave a whole past year bare', () => {
    expect(describeMortgageYearScope(year(2027, null), 2028)).toBeNull();
  });
});

/**
 * The phone's cut of the verdict (2026-10-14; The Binding-Clause Rule, a full stop where the
 * cut falls, a printed zero unsigned, the year a sentence of its own). Seen red: the market
 * sentence glued back with «; sul mercato» (the lead swallowed it); on 2026-12-23
 * `bindingLine` dropped from the return (the taxed month and the contract); the zero signed
 * again with `value >= 0 ? '+'` («+0,00 €»).
 */
describe('buildPatrimonioVerdict — the phone composition', () => {
  const YEAR = { value: 4500, percentage: 4.1 };

  it('should close the lead on the first sentence — the total, the month and the counts', () => {
    const verdict = buildPatrimonioVerdict({ ...AUGUST, yearlyVariation: YEAR });
    const split = splitVerdict(verdict);
    expect(plain(split.lead)).toBe('Il portafoglio vale 412.425,85 €: +3214,20 € (+0,79%) su luglio, 16 strumenti e 3 conti.');
    expect(plain(split.rest)).toBe(
      ' Da inizio anno +4,10% (+4500,00 €). Sul mercato ha spinto soprattutto Ornitorinco World (+2140 €). ' +
        'Di quel movimento: +2000 € dal mercato e +1214 € tra risparmio e altre variazioni.',
    );
    expect(split.restLabel).toBe("l'anno e il mercato del mese");
  });

  it('should keep the market a sentence of its own, at 1440 too', () => {
    expect(plain(buildPatrimonioVerdict(AUGUST).sentence)).toContain('3 conti. Sul mercato ha spinto');
  });

  const TAXED_SEPTEMBER: PatrimonioVerdictInput = {
    ...AUGUST,
    month: 9,
    monthlyVariation: { value: -5000, percentage: -1.66 },
    marketEffect: -1100,
    topMover: { id: 'orni', name: 'Un ETF', delta: -600 },
    sales: {
      proceeds: 39000,
      realizedGain: 15700,
      estimatedTax: 4100,
      instruments: [{ id: 'orni', name: 'Un ETF', proceeds: 39000, realizedGain: 15700, estimatedTax: 4100 }],
      brokenLedgers: 0,
    },
  };

  it('should send a taxed sale behind «Il perché» and keep its line in view', () => {
    const split = splitVerdict(buildPatrimonioVerdict(TAXED_SEPTEMBER));
    expect(plain(split.lead)).toBe('Il portafoglio vale 412.425,85 €: −5000,00 € (−1,66%) su agosto, 16 strumenti e 3 conti.');
    expect(plain(split.rest)).toContain('pagato circa 4100 € di tasse: senza, il mese avrebbe fatto −900 €');
    expect(split.restLabel).toBe('mercato e vendita del mese');
    expect(plain(split.bindingLine!)).toBe('Tasse sulla vendita: circa 4100 € · senza, il mese −900 €');
    expect(buildPatrimonioVerdict(AUGUST).bindingLine).toBeUndefined();
  });

  it('should respect the closed contract: the first sentence always carries what the strip does not', () => {
    const strip: StripFigure[] = [
      { label: 'G/P non realizzato', value: 6200, format: 'signed-currency', decimals: 2, opens: 'patrimonio-rendimento' },
      { label: 'Liquidità', value: 24.2, format: 'percent', decimals: 1, opens: 'patrimonio-liquidita' },
    ];
    const inputs: PatrimonioVerdictInput[] = [
      AUGUST,
      { ...AUGUST, yearlyVariation: YEAR },
      { ...AUGUST, monthlyVariation: null },
      { ...AUGUST, marketEffect: null, topMover: null },
      { ...AUGUST, totalValue: 123_456_789.01, monthlyVariation: { value: -12_345_678.9, percentage: -9.09 }, instrumentCount: 116, accountCount: 13, loanCount: 12 },
      TAXED_SEPTEMBER,
      { ...TAXED_SEPTEMBER, yearlyVariation: YEAR },
      { ...TAXED_SEPTEMBER, sales: { ...TAXED_SEPTEMBER.sales!, realizedGain: -500, estimatedTax: 0 } },
    ];
    for (const input of inputs) {
      const verdict = buildPatrimonioVerdict(input);
      expect(composeClosedVerdict(verdict, strip), plain(verdict.sentence)).toBe(verdict);
      expect(closedVerdictViolations(verdict, strip), plain(verdict.sentence)).toEqual([]);
    }
  });

  it('should name what the rest holds, the year first', () => {
    expect(patrimonioRestLabel({ year: false, market: true, sale: false })).toBe('il mercato del mese');
    expect(patrimonioRestLabel({ year: false, market: false, sale: true })).toBe('la vendita del mese');
    expect(patrimonioRestLabel({ year: false, market: true, sale: true })).toBe('mercato e vendita del mese');
    expect(patrimonioRestLabel({ year: true, market: false, sale: false })).toBe("l'anno");
    expect(patrimonioRestLabel({ year: true, market: true, sale: false })).toBe("l'anno e il mercato del mese");
    expect(patrimonioRestLabel({ year: true, market: false, sale: true })).toBe("l'anno e la vendita del mese");
    expect(patrimonioRestLabel({ year: true, market: true, sale: true })).toBe("l'anno, il mercato e la vendita del mese");
  });

  it('should not cut a verdict with nothing behind its first sentence', () => {
    const verdict = buildPatrimonioVerdict({ ...AUGUST, marketEffect: null, topMover: null });
    expect(verdict.leadLength).toBeUndefined();
    expect(verdict.restLabel).toBeUndefined();
  });

  it('should print a zero without a sign and without a colour', () => {
    const verdict = buildPatrimonioVerdict({ ...AUGUST, monthlyVariation: { value: -0.004, percentage: -0.001 }, yearlyVariation: { value: 0.002, percentage: 0 } });
    const text = plain(verdict.sentence);
    expect(text).toContain(': 0,00 € (0,00%) su luglio');
    expect(text).toContain('Da inizio anno 0,00% (0,00 €).');
    const zeros = verdict.sentence.filter((segment) => ['0,00 €', '0,00%'].includes(plain([segment])));
    expect(zeros.length).toBe(4);
    expect(zeros.every((segment) => segment.sign === undefined)).toBe(true);
  });
});
