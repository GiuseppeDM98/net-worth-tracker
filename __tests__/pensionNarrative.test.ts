import { describe, it, expect, vi } from 'vitest';

// `chartService` top-level-imports the Firebase client for its other exports; the formatter
// under test is pure, so the chain is mocked away (the rule every `*Narrative.test.ts` follows).
vi.mock('@/lib/firebase/config', () => ({ db: {}, auth: {} }));

import {
  ANNO_FISCALE_FOOTER,
  buildFondoOggiChips,
  buildPensionVerdict,
  describeAnnoFiscale,
  describeAnnoFiscaleAside,
  describeFondoOggi,
  describeFondoOggiAside,
  describeFondoOggiFooter,
  describePensionClosedAnswers,
  describeRendimento,
  describeRendimentoAside,
  describeVersamenti,
  describeVersamentiAside,
  describeVersato,
  describeVersatoFooter,
  formatMonthKey,
  PENSION_CLOSED_ASIDES,
} from '@/lib/utils/pensionNarrative';
import { PENSION_SECTION_IDS, selectPensionStrip } from '@/lib/utils/pensionSummary';
import { closedVerdictViolations, composeClosedVerdict } from '@/lib/utils/closedVerdict';
import { narrativeToText, splitVerdict, type Narrative } from '@/lib/utils/narrative';
import type {
  FundTodaySummary,
  LedgerRow,
  LedgerSummary,
  PensionMemberBlock,
  PensionMemberTax,
  VersatoSummary,
} from '@/lib/utils/pensionSummary';
import type { PensionReturnResult } from '@/lib/utils/pensionReturn';

/** Flattens the no-break space `Intl` puts before € so expectations read like the screen. */
const plain = (narrative: Narrative | string) =>
  (typeof narrative === 'string' ? narrative : narrativeToText(narrative)).replace(/ /g, ' ');

const RETURN: PensionReturnResult = {
  windowStart: '2025-11',
  windowEnd: '2026-08',
  monthsCovered: 9,
  startValue: 27_900,
  endValue: 31_450,
  valueGrowth: 3_550,
  contributions: { tfr: 534.88, voluntary: 652.02, employer: 134.11, total: 1_321.01 },
  marketGain: 2_228.99,
  twr: 7.96,
  annualizedTwr: 10.75,
  personalReturn: 8.12,
  isCoverageSuspicious: false,
  isCoverageContradictory: false,
  hasNoMovement: false,
};

const TAX: PensionMemberTax = {
  taxYear: 2026,
  ral: 38_000,
  voluntary: 652.02,
  employer: 134.11,
  tfr: 534.88,
  deductible: 786.13,
  deducted: 786.13,
  ordinaryCeiling: 5_300,
  extraAvailable: 2_650,
  effectiveCeiling: 7_950,
  remaining: 7_163.87,
  taxSaving: 275.15,
  employerInYear: 134.11,
  showPlafond: true,
  plafondCreatedThisYear: 0,
  plafondResidual: 25_822.85,
  isAccrualYear: false,
  isUsageYear: true,
};

const MARIO: PensionMemberBlock = {
  key: 'm1',
  kind: 'member',
  name: 'Mario',
  fundIds: ['fund-1'],
  fundNames: ['Fondo Cometa'],
  value: 31_450,
  return: RETURN,
  returnState: 'measured',
  windowStart: '2025-11',
  hasConfiguredStart: false,
  tax: TAX,
};

const TODAY: FundTodaySummary = {
  value: 31_450,
  fundCount: 1,
  fundNames: ['Fondo Cometa'],
  contributionsAllTime: 2_321.01,
  firstContributionMonth: '2025-11',
  monthEffect: 300,
  monthEffectPct: 0.9788,
  monthPaidIn: 500,
  series: [
    { year: 2025, month: 11, value: 27_900 },
    { year: 2026, month: 8, value: 31_450 },
  ],
  lastUpdated: new Date(2026, 7, 12),
  valueIsStale: false,
};

describe('formatMonthKey', () => {
  it('spells a month key in Italian, long and short', () => {
    expect(formatMonthKey('2025-11')).toBe('novembre 2025');
    expect(formatMonthKey('2026-08', 'short')).toBe('ago 2026');
  });
});

describe('buildPensionVerdict', () => {
  it('answers «il fondo sta lavorando?» with the three causes as three numbers', () => {
    const verdict = buildPensionVerdict({ blocks: [MARIO], taxYear: 2026, currentYear: 2026 });

    expect(verdict.headline).toBe('Il fondo sta lavorando.');
    expect(verdict.tone).toBe('positive');
    expect(plain(verdict.sentence)).toBe(
      'Il fondo di Mario vale 31.450 €: da novembre 2025 il mercato ha reso +7,96%, nel 2026 il datore ha aggiunto 134 € e il fisco restituisce circa 275 €.'
    );
    // The TWR is the only signed figure; the euro figures carry no sign colour.
    const twr = verdict.sentence.find((s) => s.text === '+7,96%');
    expect(twr?.sign).toBe('positive');
    expect(verdict.sentence.filter((s) => s.sign).length).toBe(1);
  });

  it('says a past year in the past tense', () => {
    const verdict = buildPensionVerdict({ blocks: [{ ...MARIO, tax: { ...TAX, taxYear: 2025, employerInYear: 0, taxSaving: 230 } }], taxYear: 2025, currentYear: 2026 });
    expect(plain(verdict.sentence)).toBe(
      'Il fondo di Mario vale 31.450 €: da novembre 2025 il mercato ha reso +7,96% e nel 2025 il fisco ha restituito circa 230 €.'
    );
  });

  it('drops the employer clause when nothing was paid by the employer, and the tax clause without a RAL', () => {
    const verdict = buildPensionVerdict({
      blocks: [{ ...MARIO, tax: { ...TAX, employerInYear: 0, ral: null, taxSaving: null } }],
      taxYear: 2026,
      currentYear: 2026,
    });
    expect(plain(verdict.sentence)).toBe('Il fondo di Mario vale 31.450 €: da novembre 2025 il mercato ha reso +7,96%.');
  });

  it('blames the market when the return is negative', () => {
    const verdict = buildPensionVerdict({
      blocks: [{ ...MARIO, return: { ...RETURN, twr: -2.4, marketGain: -700 } }],
      taxYear: 2026,
      currentYear: 2026,
    });
    expect(verdict.headline).toBe('Il fondo ha perso terreno.');
    expect(verdict.tone).toBe('negative');
    expect(plain(verdict.sentence)).toContain('il mercato ha reso −2,40%');
    expect(verdict.sentence.find((s) => s.text === '−2,40%')?.sign).toBe('negative');
  });

  it('says the return is not measurable instead of a number, per state', () => {
    const suspicious = buildPensionVerdict({
      blocks: [{ ...MARIO, returnState: 'suspicious', return: { ...RETURN, isCoverageSuspicious: true, annualizedTwr: 60 } }],
      taxYear: 2026,
      currentYear: 2026,
    });
    expect(suspicious.headline).toBe('Il rendimento del fondo non è misurabile.');
    expect(suspicious.tone).toBe('neutral');
    expect(plain(suspicious.sentence)).toBe(
      'Il fondo di Mario vale 31.450 €: il rendimento non è misurabile perché mancano versamenti registrati, nel 2026 il datore ha aggiunto 134 € e il fisco restituisce circa 275 €.'
    );

    const contradictory = buildPensionVerdict({
      blocks: [{ ...MARIO, returnState: 'contradictory', return: { ...RETURN, isCoverageContradictory: true, twr: -97.33 } }],
      taxYear: 2026,
      currentYear: 2026,
    });
    expect(contradictory.headline).toBe('Il rendimento del fondo non è misurabile.');
    expect(contradictory.tone).toBe('neutral');
    expect(plain(contradictory.sentence)).toContain('il rendimento non è misurabile perché risultano più versamenti della crescita');
    expect(plain(contradictory.sentence)).not.toContain('−97');

    const idle = buildPensionVerdict({ blocks: [{ ...MARIO, returnState: 'idle', return: { ...RETURN, hasNoMovement: true, twr: 0 } }], taxYear: 2026, currentYear: 2026 });
    expect(plain(idle.sentence)).toContain('da novembre 2025 il valore non si è ancora mosso');

    const fresh = buildPensionVerdict({ blocks: [{ ...MARIO, returnState: 'no-contributions', return: null, windowStart: null }], taxYear: 2026, currentYear: 2026 });
    expect(plain(fresh.sentence)).toContain('il rendimento non è ancora misurabile: registra il primo versamento');

    const onePoint = buildPensionVerdict({ blocks: [{ ...MARIO, returnState: 'one-point', return: null, windowStart: '2026-08' }], taxYear: 2026, currentYear: 2026 });
    expect(plain(onePoint.sentence)).toContain('il rendimento non è ancora misurabile: serve un secondo mese di valori dopo agosto 2026');
  });

  it('gives every member a sentence, the fund that lost ground first, and judges across them', () => {
    const anna: PensionMemberBlock = {
      ...MARIO,
      key: 'm2',
      name: 'Anna',
      fundIds: ['fund-2', 'fund-3'],
      fundNames: ['PIP Vita', 'Fondo Espero'],
      value: 12_000,
      return: { ...RETURN, twr: -1.2, marketGain: -150 },
      tax: { ...TAX, employerInYear: 0, taxSaving: 120 },
    };
    const verdict = buildPensionVerdict({ blocks: [MARIO, anna], taxYear: 2026, currentYear: 2026 });

    expect(verdict.headline).toBe('Un fondo su due ha perso terreno.');
    expect(verdict.tone).toBe('warning');
    expect(plain(verdict.sentence)).toBe(
      'I fondi di Anna valgono 12.000 €: da novembre 2025 il mercato ha reso −1,20% e nel 2026 il fisco restituisce circa 120 €. ' +
        'Il fondo di Mario vale 31.450 €: da novembre 2025 il mercato ha reso +7,96%, nel 2026 il datore ha aggiunto 134 € e il fisco restituisce circa 275 €.'
    );

    const bothDown = buildPensionVerdict({ blocks: [{ ...MARIO, return: { ...RETURN, twr: -0.5 } }, anna], taxYear: 2026, currentYear: 2026 });
    expect(bothDown.headline).toBe('I fondi hanno perso terreno.');
    const bothUp = buildPensionVerdict({ blocks: [MARIO, { ...anna, return: RETURN }], taxYear: 2026, currentYear: 2026 });
    expect(bothUp.headline).toBe('I fondi stanno lavorando.');
  });

  it('names an unassigned fund by its own name and gives it no tax clause', () => {
    const orphan: PensionMemberBlock = { ...MARIO, key: 'unassigned:fund-2', kind: 'unassigned', name: null, fundIds: ['fund-2'], fundNames: ['PIP Vita'], value: 5_000, tax: null };
    const verdict = buildPensionVerdict({ blocks: [orphan], taxYear: 2026, currentYear: 2026 });
    expect(plain(verdict.sentence)).toBe('Il fondo PIP Vita vale 5000 €: da novembre 2025 il mercato ha reso +7,96%.');
  });

  it('has an empty state', () => {
    const verdict = buildPensionVerdict({ blocks: [], taxYear: 2026, currentYear: 2026 });
    expect(verdict.headline).toBe('Nessun fondo pensione ancora tracciato.');
    expect(verdict.tone).toBe('neutral');
    expect(plain(verdict.sentence)).toContain('Crea un asset di tipo «Fondo Pensione» da Patrimonio');
  });
});

describe('Il fondo oggi', () => {
  it('reads value, recorded contributions and this month’s market effect', () => {
    expect(plain(describeFondoOggi(TODAY))).toBe(
      'Il fondo vale 31.450 €, con 2321 € di versamenti registrati da novembre 2025; questo mese il mercato ha aggiunto 300 €.'
    );
    expect(describeFondoOggiAside(TODAY)).toBe('Fondo Cometa · oggi');
    expect(plain(describeFondoOggiFooter(TODAY))).toBe('1 fondo · valore aggiornato a mano dall’estratto conto · ultimo aggiornamento 12 ago 2026');
  });

  it('judges a value left in a closed month instead of printing its date as a fact', () => {
    expect(plain(describeFondoOggiFooter({ ...TODAY, valueIsStale: true }))).toBe('1 fondo · valore aggiornato a mano dall’estratto conto · valore fermo dal 12 ago 2026');
    expect(plain(describeFondoOggiFooter({ ...TODAY, lastUpdated: null, valueIsStale: false }))).toBe('1 fondo · valore aggiornato a mano dall’estratto conto');
  });

  it('drops the clauses it cannot support', () => {
    expect(plain(describeFondoOggi({ ...TODAY, monthEffect: null, monthEffectPct: null }))).toBe(
      'Il fondo vale 31.450 €, con 2321 € di versamenti registrati da novembre 2025.'
    );
    expect(plain(describeFondoOggi({ ...TODAY, contributionsAllTime: 0, firstContributionMonth: null, monthEffect: null, monthEffectPct: null }))).toBe(
      'Il fondo vale 31.450 €; nessun versamento registrato.'
    );
    expect(plain(describeFondoOggi({ ...TODAY, monthEffect: -120, monthEffectPct: -0.4 }))).toContain('questo mese il mercato ha tolto 120 €');
    expect(plain(describeFondoOggi({ ...TODAY, monthEffect: 0.4, monthEffectPct: 0 }))).toContain('questo mese il mercato non ha mosso il valore');
  });

  it('agrees in number with two funds', () => {
    const two = { ...TODAY, fundCount: 2, fundNames: ['Fondo Cometa', 'PIP Vita'] };
    expect(plain(describeFondoOggi(two))).toMatch(/^I fondi valgono 31\.450 €/);
    expect(describeFondoOggiAside(two)).toBe('2 fondi · oggi');
    expect(plain(describeFondoOggiFooter(two))).toMatch(/^2 fondi · /);
  });

  it('builds the grouped chips: the month effect (signed, with its share) and the contributions ever recorded', () => {
    const chips = buildFondoOggiChips(TODAY);
    expect(chips).toHaveLength(2);
    expect(plain(chips[0].value)).toBe('+300,00 € (+0,98%)');
    expect(chips[0].sign).toBe('positive');
    expect(chips[0].caption).toBe('questo mese, effetto mercato');
    expect(plain(chips[1].value)).toBe('2321,01 €');
    expect(chips[1].caption).toBe('versati in tutto, da novembre 2025');

    expect(buildFondoOggiChips({ ...TODAY, monthEffect: null, monthEffectPct: null })).toHaveLength(1);
    expect(buildFondoOggiChips({ ...TODAY, contributionsAllTime: 0, firstContributionMonth: null })).toHaveLength(1);
  });
});

describe('Rendimento', () => {
  it('reads the measured return with the annualised figure, the market gain and the personal return', () => {
    expect(plain(describeRendimento([MARIO]))).toBe(
      'Da novembre 2025 il mercato ha reso +7,96% (+10,75% annualizzato), 2229 € di guadagno; con i 134 € del datore, il capitale di Mario ha reso +8,12%.'
    );
    expect(describeRendimentoAside([MARIO])).toBe('nov 2025 → ago 2026');
  });

  it('drops the employer clause without an employer share, and the annualisation under three months', () => {
    const noEmployer = { ...MARIO, return: { ...RETURN, contributions: { ...RETURN.contributions, employer: 0 }, personalReturn: 7.9 } };
    expect(plain(describeRendimento([noEmployer]))).toBe('Da novembre 2025 il mercato ha reso +7,96% (+10,75% annualizzato), 2229 € di guadagno.');

    const short = { ...MARIO, return: { ...RETURN, annualizedTwr: null, monthsCovered: 2 } };
    expect(plain(describeRendimento([short]))).toContain('ha reso +7,96% (su 2 mesi, troppo pochi per annualizzare), 2229 € di guadagno');
  });

  it('explains instead of printing a number in the degraded states', () => {
    const suspicious = { ...MARIO, returnState: 'suspicious' as const, return: { ...RETURN, isCoverageSuspicious: true, valueGrowth: 3_000, contributions: { ...RETURN.contributions, total: 100 } } };
    expect(plain(describeRendimento([suspicious]))).toBe(
      'Il fondo è cresciuto di 3000 € ma risultano registrati solo 100 € di versamenti: la differenza verrebbe letta come rendimento di mercato, e non lo è. Registra i versamenti mancanti, oppure indica da quale mese il calcolo è affidabile nelle Impostazioni.'
    );
    expect(plain(describeRendimento([{ ...suspicious, hasConfiguredStart: true }]))).toMatch(/Registra i versamenti mancanti\.$/);

    // The mirror image: the advice is NOT «registra i versamenti mancanti».
    const contradictory = { ...MARIO, returnState: 'contradictory' as const, return: { ...RETURN, isCoverageContradictory: true, valueGrowth: 1_520, contributions: { ...RETURN.contributions, total: 2_250 } } };
    expect(plain(describeRendimento([contradictory]))).toBe(
      'Il fondo è cresciuto di 1520 € ma risultano registrati 2250 € di versamenti, più della crescita stessa: o alcuni erano già inclusi nel valore che hai inserito a mano, o sono stati contati due volte. Non è un rendimento negativo, è un dato da sistemare: apri quei versamenti e spunta «Il valore del fondo lo comprende già», oppure indica da quale mese il calcolo è affidabile nelle Impostazioni.'
    );
    expect(plain(describeRendimento([{ ...contradictory, hasConfiguredStart: true }]))).toMatch(/lo comprende già»\.$/);
    expect(plain(describeRendimento([contradictory]))).not.toContain('Registra i versamenti mancanti');

    const idle = { ...MARIO, returnState: 'idle' as const, return: { ...RETURN, hasNoMovement: true } };
    expect(plain(describeRendimento([idle]))).toBe(
      'Da novembre 2025 il valore del fondo non si è ancora mosso e non risultano versamenti registrati dopo quel mese: non c’è ancora niente da misurare. La prima misura arriva quando aggiorni il valore col prossimo estratto conto («Aggiorna valore», in alto).'
    );

    const fresh = { ...MARIO, returnState: 'no-contributions' as const, return: null, windowStart: null };
    expect(plain(describeRendimento([fresh]))).toBe(
      'Registra il primo versamento per iniziare a misurare il rendimento: prima di quello la crescita del fondo e i versamenti sono indistinguibili.'
    );
    expect(describeRendimentoAside([fresh])).toBe('non ancora misurabile');

    const onePoint = { ...MARIO, returnState: 'one-point' as const, return: null, windowStart: '2026-08' };
    expect(plain(describeRendimento([onePoint]))).toBe(
      'Serve un secondo mese dopo agosto 2026 per calcolare un rendimento: con un solo valore non c’è nulla da confrontare.'
    );
  });

  it('names each member when there are two', () => {
    const anna = { ...MARIO, key: 'm2', name: 'Anna', return: { ...RETURN, twr: -1.2, marketGain: -150, annualizedTwr: -1.6, personalReturn: -0.5, contributions: { ...RETURN.contributions, employer: 0 } } };
    expect(plain(describeRendimento([MARIO, anna]))).toBe(
      'Mario: da novembre 2025 il mercato ha reso +7,96% (+10,75% annualizzato), 2229 € di guadagno; con i 134 € del datore, il capitale ha reso +8,12%. ' +
        'Anna: da novembre 2025 il mercato ha reso −1,20% (−1,60% annualizzato), 150 € di perdita.'
    );
    expect(describeRendimentoAside([MARIO, anna])).toBe('una finestra per contribuente');
  });
});

describe('Anno fiscale', () => {
  it('reads what was deducted against the ceiling, the saving, the headroom and the excluded TFR', () => {
    expect(plain(describeAnnoFiscale([MARIO], 2026))).toBe(
      'Nel 2026 Mario ha dedotto 786 € su un tetto di 7950 €: circa 275 € di IRPEF in meno; restano 7164 € deducibili, e il TFR (535 €) non conta.'
    );
    expect(plain(describeAnnoFiscaleAside([MARIO]))).toBe('Mario · RAL 38.000 €');
    expect(plain(ANNO_FISCALE_FOOTER)).toMatch(/^Stima informativa, non consulenza fiscale/);
  });

  it('says what it cannot estimate, and drops the TFR aside when there is none', () => {
    const noRal = { ...MARIO, tax: { ...TAX, ral: null, taxSaving: null, tfr: 0 } };
    expect(plain(describeAnnoFiscale([noRal], 2026))).toBe(
      'Nel 2026 Mario ha dedotto 786 € su un tetto di 7950 €; senza la RAL il risparmio IRPEF non si stima. Restano 7164 € deducibili.'
    );
    expect(describeAnnoFiscaleAside([noRal])).toBe('Mario · senza RAL');

    const nothing = { ...MARIO, tax: { ...TAX, voluntary: 0, employer: 0, employerInYear: 0, tfr: 0, deductible: 0, deducted: 0, taxSaving: 0, remaining: 7_950 } };
    expect(plain(describeAnnoFiscale([nothing], 2026))).toBe('Nel 2026 Mario non ha ancora versato contributi deducibili: il tetto di 7950 € è tutto disponibile.');
  });

  it('names the part over the ceiling that is not deducted', () => {
    const over = { ...MARIO, tax: { ...TAX, voluntary: 8_000, deductible: 8_134.11, deducted: 7_950, remaining: 0, taxSaving: 2_782.5 } };
    expect(plain(describeAnnoFiscale([over], 2026))).toBe(
      'Nel 2026 Mario ha versato 8134 € deducibili, di cui 7950 € entro il tetto: circa 2783 € di IRPEF in meno; 184 € oltre il tetto non si deducono, e il TFR (535 €) non conta.'
    );
  });

  it('prompts to link an unassigned fund instead of computing on someone else’s RAL', () => {
    const orphan: PensionMemberBlock = { ...MARIO, key: 'u', kind: 'unassigned', name: null, fundNames: ['PIP Vita'], tax: null };
    expect(plain(describeAnnoFiscale([orphan], 2026))).toBe(
      'PIP Vita non è collegato a nessun contribuente: collega il fondo a un membro della famiglia dalla sua scheda in Patrimonio per stimare il beneficio fiscale.'
    );
    expect(describeAnnoFiscaleAside([orphan])).toBe('fondo non assegnato');
    expect(plain(describeAnnoFiscale([MARIO, orphan], 2026))).toMatch(/^Nel 2026 Mario ha dedotto .* PIP Vita non è collegato/);
  });
});

describe('Versato', () => {
  const VERSATO: VersatoSummary = {
    year: 2026,
    total: 1_321.01,
    rows: [
      { nature: 'voluntary', label: 'Volontario', amount: 652.02, percentage: 49.4, deductible: true },
      { nature: 'tfr', label: 'TFR', amount: 534.88, percentage: 40.5, deductible: false },
      { nature: 'employer', label: 'Datoriale', amount: 134.11, percentage: 10.2, deductible: true },
    ],
    previousYear: 2025,
    previousYearTotal: 1_000,
    previousYearSingleNature: 'voluntary',
  };

  it('reads the year total by nature, largest first', () => {
    expect(plain(describeVersato(VERSATO))).toBe('Nel 2026 il fondo ha ricevuto 1321 €: 652 € volontari, 535 € di TFR e 134 € dal datore.');
    expect(plain(describeVersato(VERSATO, 2))).toMatch(/^Nel 2026 i fondi hanno ricevuto 1321 €/);
    expect(plain(describeVersatoFooter(VERSATO))).toBe('Nel 2025 aveva ricevuto 1000 €, tutti volontari. Versamenti per anno d’imposta, non per data.');
  });

  it('handles one nature, no previous year and an empty year', () => {
    const one = { ...VERSATO, rows: [VERSATO.rows[1]], total: 534.88, previousYear: null, previousYearTotal: null, previousYearSingleNature: null };
    expect(plain(describeVersato(one))).toBe('Nel 2026 il fondo ha ricevuto 535 €, tutti di TFR.');
    expect(plain(describeVersatoFooter(one))).toBe('Versamenti per anno d’imposta, non per data.');

    const mixed = { ...VERSATO, previousYearSingleNature: null };
    expect(plain(describeVersatoFooter(mixed))).toMatch(/^Nel 2025 aveva ricevuto 1000 €\. /);

    expect(plain(describeVersato({ ...VERSATO, rows: [], total: 0 }))).toBe('Nessun versamento con competenza 2026.');
  });
});

describe('Versamenti', () => {
  const row = (over: Partial<LedgerRow>): LedgerRow => ({
    id: 'c',
    date: new Date(2026, 7, 10),
    taxYear: 2026,
    nature: 'voluntary',
    amount: 500,
    fundId: 'fund-1',
    fundName: 'Fondo Cometa',
    sourceAccountName: 'Conto BancoPosta',
    recordedOn: new Date(2026, 7, 10),
    recordedInLaterMonth: false,
    isStraddling: false,
    alreadyInValue: false,
    valueTypedSince: false,
    notes: undefined,
    ...over,
  });
  const LEDGER: LedgerSummary = { year: 2026, count: 4, rows: [row({}), row({ id: 't', nature: 'tfr', amount: 534.88, date: new Date(2026, 5, 30), recordedOn: new Date(2026, 6, 5), recordedInLaterMonth: true, sourceAccountName: null })], latest: row({}) };
  LEDGER.rows.push(row({ id: 'e', nature: 'employer', amount: 134.11, sourceAccountName: null }), row({ id: 'v', amount: 152.02, sourceAccountName: null }));

  it('counts the rows and names the latest with its source account', () => {
    expect(plain(describeVersamenti(LEDGER))).toBe('4 versamenti con competenza 2026, l’ultimo il 10 agosto: 500 € volontari dal Conto BancoPosta.');
    expect(describeVersamentiAside(LEDGER)).toBe('4 versamenti');
  });

  it('names the recording month when it differs from the date, and the empty year', () => {
    const tfrLatest = { ...LEDGER, count: 1, rows: [LEDGER.rows[1]], latest: LEDGER.rows[1] };
    expect(plain(describeVersamenti(tfrLatest))).toBe('1 versamento con competenza 2026, il 30 giugno: 535 € di TFR, registrati il 5 luglio.');
    expect(describeVersamentiAside(tfrLatest)).toBe('1 versamento');

    expect(plain(describeVersamenti({ year: 2024, count: 0, rows: [], latest: null }))).toBe('Nessun versamento registrato con competenza 2024.');
  });
});

describe('load errors and the series aside', () => {
  it('names what did not load instead of computing on an empty set', async () => {
    const { buildPensionLoadErrorVerdict, describeFondoOggiSeriesAside } = await import('@/lib/utils/pensionNarrative');
    expect(buildPensionLoadErrorVerdict(['contributions']).headline).toBe('I dati della Previdenza non si sono caricati.');
    expect(plain(buildPensionLoadErrorVerdict(['contributions']).sentence)).toMatch(/^Non è stato possibile caricare i versamenti: /);
    expect(plain(buildPensionLoadErrorVerdict(['snapshots']).sentence)).toMatch(/caricare lo storico mensile da cui si calcola il rendimento:/);
    expect(plain(buildPensionLoadErrorVerdict(['contributions', 'snapshots']).sentence)).toMatch(/caricare i versamenti e lo storico mensile:/);
    expect(describeFondoOggiSeriesAside(TODAY)).toBe('nov 2025 → oggi · valore vivo');
    expect(describeFondoOggiSeriesAside({ ...TODAY, series: [] })).toBe('valore vivo');
  });
});

// ─── The phone's cut (2026-10-15, the composition of the page) ────────────────
// Seen red with `leadLength` left `undefined` on one measured block (title only never happened).

describe('buildPensionVerdict — title only with one measured contributor (the headline-only cut, 2026-10-15)', () => {
  it('cuts to the title with ONE measured block: the strip says the three causes', () => {
    const verdict = buildPensionVerdict({ blocks: [MARIO], taxYear: 2026, currentYear: 2026 });
    expect(verdict.leadLength).toBe(0);
    expect(verdict.restLabel).toBe('le tre cause');
  });

  it('keeps the whole sentence with a return that is not a measure', () => {
    const suspicious = buildPensionVerdict({ blocks: [{ ...MARIO, returnState: 'suspicious' }], taxYear: 2026, currentYear: 2026 });
    expect(suspicious.leadLength).toBeUndefined();
  });
});

// Two contributors or more have no strip: a phone keeps ONE contributor's sentence, the fund that lost ground when one
// did (owner, 2026-12-05). Seen red with every block sorted by return (the third before the first), and with no sort.
describe('buildPensionVerdict — one sentence under the title with two contributors or more', () => {
  const block = (name: string, twr: number, extra: Partial<PensionMemberBlock> = {}): PensionMemberBlock => ({ ...MARIO, key: name, name, return: { ...RETURN, twr }, ...extra });
  const sentenceOf = (name: string, twr: string) =>
    `Il fondo di ${name} vale 31.450 €: da novembre 2025 il mercato ha reso ${twr}, nel 2026 il datore ha aggiunto 134 € e il fisco restituisce circa 275 €.`;
  const cut = (blocks: PensionMemberBlock[]) => {
    const verdict = buildPensionVerdict({ blocks, taxYear: 2026, currentYear: 2026 });
    const strip = selectPensionStrip({ blocks, taxYear: 2026 });
    const composed = composeClosedVerdict(verdict, strip);
    expect(composed).toBe(verdict);
    expect(closedVerdictViolations(composed, strip)).toEqual([]);
    const { lead, rest, restLabel } = splitVerdict(composed);
    return { lead: plain(lead), rest: plain(rest), restLabel };
  };

  it('opens on the fund that lost ground, the other behind words that name nobody', () => {
    expect(cut([block('Mario', 7.96), block('Anna', -1.2)])).toEqual({ lead: sentenceOf('Anna', '−1,20%'), rest: ` ${sentenceOf('Mario', '+7,96%')}`, restLabel: "l'altro fondo" });
  });

  it('keeps the household order with every fund measured and none in the red', () => {
    expect(cut([block('Mario', 7.96), block('Anna', 1.2)])).toEqual({ lead: sentenceOf('Mario', '+7,96%'), rest: ` ${sentenceOf('Anna', '+1,20%')}`, restLabel: "l'altro fondo" });
  });

  it('puts every fund in the red before the others, each group in the household order', () => {
    expect(cut([block('Mario', -0.5), block('Anna', 3), block('Elena', -1.2)])).toEqual({
      lead: sentenceOf('Mario', '−0,50%'),
      rest: ` ${sentenceOf('Elena', '−1,20%')} ${sentenceOf('Anna', '+3,00%')}`,
      restLabel: 'gli altri fondi',
    });
  });

  it('counts the funds behind the tap, not the people', () => {
    expect(cut([block('Mario', 7.96), block('Anna', 1.2, { fundIds: ['fund-2', 'fund-3'] })]).restLabel).toBe('gli altri fondi');
  });

  // Owner, 2026-12-24. Seen red with the household's order alone, and with the measured funds moved up beside one in the red.
  it('opens on a measured fund when none lost ground and the first cannot be measured', () => {
    const verdict = buildPensionVerdict({ blocks: [block('Mario', 7.96, { returnState: 'suspicious' }), block('Anna', 1.2)], taxYear: 2026, currentYear: 2026 });
    const { lead, rest } = splitVerdict(verdict);
    expect(plain(lead)).toBe(sentenceOf('Anna', '+1,20%'));
    expect(plain(rest)).toMatch(/^ Il fondo di Mario vale 31\.450 €: il rendimento non è misurabile/);
  });

  it('keeps the household order behind a fund that lost ground, measured or not', () => {
    const verdict = buildPensionVerdict({ blocks: [block('Mario', 7.96, { returnState: 'suspicious' }), block('Anna', 1.2), block('Elena', -1.2)], taxYear: 2026, currentYear: 2026 });
    expect([...plain(verdict.sentence)!.matchAll(/Il fondo di (\w+) vale/g)].map((match) => match[1])).toEqual(['Elena', 'Mario', 'Anna']);
  });

  it('does not call «lost ground» a negative return that is not a measure', () => {
    const contradictory = block('Anna', -97.33, { returnState: 'contradictory' });
    expect(cut([block('Mario', 7.96), contradictory]).lead).toBe(sentenceOf('Mario', '+7,96%'));
  });

  // One sentence has no full stop to be cut on: a long one stays whole under the title (doc/guide/previdenza.md § Per-page blind spots).
  it('keeps whole a first sentence past 160 characters', () => {
    const verdict = buildPensionVerdict({ blocks: [block('Mario', 7.96, { returnState: 'suspicious' }), block('Anna', 1.2, { returnState: 'suspicious' })], taxYear: 2026, currentYear: 2026 });
    const { lead, restLabel } = splitVerdict(verdict);
    expect(plain(lead)).toMatch(/^Il fondo di Mario vale 31\.450 €: il rendimento non è misurabile .* circa 275 €\.$/);
    expect(restLabel).toBe("l'altro fondo");
    expect(closedVerdictViolations(verdict, [])).toEqual(['lead-too-long']);
  });

  it('leaves whole a paragraph within 160 characters', () => {
    const idle = (name: string) => block(name, 0, { returnState: 'idle', tax: null, value: 5_000 });
    expect(cut([idle('Mario'), idle('Anna')])).toEqual({
      lead: 'Il fondo di Mario vale 5000 €: da novembre 2025 il valore non si è ancora mosso. Il fondo di Anna vale 5000 €: da novembre 2025 il valore non si è ancora mosso.',
      rest: '',
      restLabel: null,
    });
  });

  it('keeps the contract for one contributor beside its strip', () => {
    expect(cut([MARIO])).toMatchObject({ lead: '', restLabel: 'le tre cause' });
  });
});

// ─── A printed zero, and the closed rows' words (2026-10-16, in the retirement of the composition) ──
// Seen red: `signedPct` deciding the sign on the VALUE («+0,00%» green beside a strip cell that
// prints «0,00%» unsigned — the printed-zero rule of AGENTS.md § Layout and Color Tokens, the class
// fixed across pages on 2026-10-11, 10-12 and 10-14).

describe('buildPensionVerdict — a market return that rounds to zero', () => {
  it('prints it unsigned and uncoloured, as the strip cell does', () => {
    const verdict = buildPensionVerdict({ blocks: [{ ...MARIO, return: { ...RETURN, twr: 0.004 } }], taxYear: 2026, currentYear: 2026 });
    const text = narrativeToText(verdict.sentence).replace(/[  ]/g, ' ');
    expect(text).toContain('il mercato ha reso 0,00%');
    expect(text).not.toContain('+0,00%');
    expect(verdict.sentence.find((segment) => segment.text.includes('0,00%'))?.sign).toBeUndefined();
    const noise = buildPensionVerdict({ blocks: [{ ...MARIO, return: { ...RETURN, twr: -0.004 } }], taxYear: 2026, currentYear: 2026 });
    expect(narrativeToText(noise.sentence)).not.toContain('−0,00%');
  });
});

describe('the closed rows\' asides — words, never a figure', () => {
  it('names Anno fiscale and Versato without a digit; Rendimento and Versamenti have their own', () => {
    expect(PENSION_CLOSED_ASIDES).toEqual({ [PENSION_SECTION_IDS.annoFiscale]: 'beneficio e plafond', [PENSION_SECTION_IDS.versato]: 'per natura' });
    for (const aside of Object.values(PENSION_CLOSED_ASIDES)) expect(aside).not.toMatch(/\d/);
  });
});

// ─── The closed rows' answers in the landscape index (2026-10-16) ─────────────
// Falsified on 2026-10-16, each in its own test: «null with two contributors» went red with the
// `blocks.length !== 1` guard of Rendimento dropped (Mario's gain answered for both); «over the
// ceiling» went red with the `deductible > effectiveCeiling` branch removed («restano 0 €»); «a
// failed read» went red with the snapshots flag left out of Rendimento's guard.

describe('describePensionClosedAnswers', () => {
  /** What the index shows: each segment trimmed, joined by the gap the row draws between them. */
  const visible = (answer: Narrative | null | undefined) =>
    answer ? answer.map((segment) => segment.text.trim()).join(' ').replace(/[  ]/g, ' ') : answer;

  const LEDGER_ROW: LedgerRow = {
    id: 'c1',
    date: new Date(2026, 8, 20, 12),
    taxYear: 2026,
    nature: 'voluntary',
    amount: 500,
    fundId: 'fund-1',
    fundName: 'Fondo Cometa',
    sourceAccountName: null,
    recordedOn: new Date(2026, 8, 20, 12),
    recordedInLaterMonth: false,
    isStraddling: false,
    alreadyInValue: false,
    valueTypedSince: false,
    notes: undefined,
  };
  const LEDGER: LedgerSummary = { year: 2026, count: 3, rows: [LEDGER_ROW], latest: LEDGER_ROW };
  const VERSATO: VersatoSummary = {
    year: 2026,
    total: 2_000,
    rows: [
      { nature: 'tfr', label: 'TFR', amount: 1_200, percentage: 60, deductible: false },
      { nature: 'voluntary', label: 'Volontario', amount: 800, percentage: 40, deductible: true },
    ],
    previousYear: null,
    previousYearTotal: null,
    previousYearSingleNature: null,
  };
  const LOSS: PensionMemberBlock = { ...MARIO, return: { ...RETURN, marketGain: -1_500, twr: -10 } };
  const TAX_7000: PensionMemberTax = { ...TAX, deductible: 950, deducted: 950, effectiveCeiling: 7_950, remaining: 7_000 };
  const input = (over: Partial<Parameters<typeof describePensionClosedAnswers>[0]> = {}) =>
    describePensionClosedAnswers({ blocks: [{ ...LOSS, tax: TAX_7000 }], versato: VERSATO, ledger: LEDGER, contributionsError: false, snapshotsError: false, ...over });

  it('answers each row with a figure the strip and THE tile do not print, in at most 22 characters', () => {
    const answers = input();
    expect(visible(answers[PENSION_SECTION_IDS.rendimento])).toBe('perdita −1500,00 €');
    expect(visible(answers[PENSION_SECTION_IDS.annoFiscale])).toBe('restano 7000 €');
    expect(visible(answers[PENSION_SECTION_IDS.versato])).toBe('TFR 60%');
    expect(visible(answers[PENSION_SECTION_IDS.versamenti])).toBe('ultimo il 20 settembre');
    for (const answer of Object.values(answers)) expect([...(visible(answer) ?? '')].length).toBeLessThanOrEqual(22);
  });

  it('signs and colours the market gain on the printed value, a zero unsigned', () => {
    const loss = input()[PENSION_SECTION_IDS.rendimento];
    expect(loss?.find((segment) => segment.mono)?.sign).toBe('negative');
    const gain = input({ blocks: [{ ...MARIO, return: { ...RETURN, marketGain: 2_000 } }] })[PENSION_SECTION_IDS.rendimento];
    expect(visible(gain)).toBe('guadagno +2000,00 €');
    expect(gain?.find((segment) => segment.mono)?.sign).toBe('positive');
    const noise = input({ blocks: [{ ...MARIO, return: { ...RETURN, marketGain: -0.004 } }] })[PENSION_SECTION_IDS.rendimento];
    expect(visible(noise)).toBe('guadagno 0,00 €');
    expect(noise?.find((segment) => segment.mono)?.sign).toBeUndefined();
  });

  it('says the part over the ceiling instead of the headroom', () => {
    const over = input({ blocks: [{ ...MARIO, tax: { ...TAX, deductible: 9_000, deducted: 7_950, effectiveCeiling: 7_950, remaining: 0 } }] });
    expect(visible(over[PENSION_SECTION_IDS.annoFiscale])).toBe('oltre il tetto 1050 €');
  });

  it('keeps the scope with two contributors, a return that is not a measure, an unassigned fund', () => {
    const two = input({ blocks: [MARIO, { ...MARIO, key: 'm2', name: 'Anna' }] });
    expect(two[PENSION_SECTION_IDS.rendimento]).toBeNull();
    expect(two[PENSION_SECTION_IDS.annoFiscale]).toBeNull();
    expect(input({ blocks: [{ ...MARIO, returnState: 'one-point', return: null }] })[PENSION_SECTION_IDS.rendimento]).toBeNull();
    expect(input({ blocks: [{ ...MARIO, returnState: 'suspicious' }] })[PENSION_SECTION_IDS.rendimento]).toBeNull();
    expect(input({ blocks: [{ ...MARIO, kind: 'unassigned', name: null, tax: null }] })[PENSION_SECTION_IDS.annoFiscale]).toBeNull();
  });

  it('keeps the scope on an empty year, and names the one contribution without «ultimo»', () => {
    const empty = input({ versato: { ...VERSATO, rows: [], total: 0 }, ledger: { year: 2026, count: 0, rows: [], latest: null } });
    expect(empty[PENSION_SECTION_IDS.versato]).toBeNull();
    expect(empty[PENSION_SECTION_IDS.versamenti]).toBeNull();
    expect(visible(input({ ledger: { ...LEDGER, count: 1 } })[PENSION_SECTION_IDS.versamenti])).toBe('il 20 settembre');
  });

  it('answers nothing on a failed read: Rendimento on either read, the other three on the contributions', () => {
    const snapshots = input({ snapshotsError: true });
    expect(snapshots[PENSION_SECTION_IDS.rendimento]).toBeNull();
    expect(snapshots[PENSION_SECTION_IDS.annoFiscale]).not.toBeNull();
    const contributions = input({ contributionsError: true });
    expect(Object.values(contributions).every((answer) => answer === null)).toBe(true);
  });
});
