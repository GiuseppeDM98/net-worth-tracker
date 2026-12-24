/**
 * Tests for lib/utils/allocazioneNarrative.ts — the words of Allocazione: the verdict that
 * answers «sono allineato al piano, e cosa faccio con i prossimi soldi?» and the reading line
 * of every tile.
 *
 * Same mocking as the other `*Narrative.test.ts`: chartService's it-IT percentage formatter
 * drags the Firebase chain in, which is mocked away. Every phrasing is pinned here, and a
 * missing input drops its clause instead of printing a placeholder (The Narrative Honesty Rule).
 */

import { readFileSync } from 'node:fs';
import { describe, expect, expectTypeOf, it, vi } from 'vitest';

vi.mock('@/lib/firebase/config', () => ({ db: {} }));
vi.mock('firebase/firestore', () => ({
  doc: vi.fn(),
  getDoc: vi.fn(),
  setDoc: vi.fn(),
  deleteField: vi.fn(),
}));

import {
  buildAllocazioneVerdict,
  describeAllocazioneClosedAnswers,
  describeAllocazioneHeader,
  describeBalance,
  describeBalanceFooter,
  describeBand,
  describeClasses,
  describeExcluded,
  describeExposure,
  describePacOverlap,
  describeExposureBase,
  describeExposureCoverage,
  describeExposureEmpty,
  describeExposureFooter,
  describeExposureMethod,
  describeFrozen,
  describeNegativeClassNote,
  describeOrphansBindingLine,
  describePension,
  describePensionAside,
  describePlan,
  describePlanFooter,
  formatLeverage,
  type AllocazioneVerdictInput,
  ALLOCAZIONE_CLOSED_ASIDES,
} from '@/lib/utils/allocazioneNarrative';
import { ALLOCAZIONE_SECTION_IDS, selectAllocazioneStrip, type ClassGap, type HoldingsGroup, type PlanView } from '@/lib/utils/allocazioneSummary';
import type { OrphanedTarget, RebalanceMove } from '@/lib/utils/allocationUtils';
import { BINDING_LINE_MAX_CHARS, closedVerdictViolations, composeClosedVerdict } from '@/lib/utils/closedVerdict';
import { narrativeToText, splitVerdict, type Narrative } from '@/lib/utils/narrative';
import type { ExposureBucket, ExposureCoverage, ExposureNotApplicable } from '@/types/exposure';

/** The screen prints a no-break space before €; the tests read it as a normal one. */
const flat = (text: string | undefined) => text?.replace(/[  ]/g, ' ');
const plain = (narrative: Narrative | null) => (narrative ? narrativeToText(narrative).replace(/[  ]/g, ' ') : null);

function gap(overrides: Partial<ClassGap> = {}): ClassGap {
  return {
    assetClass: 'equity',
    label: 'Azioni',
    currentPercentage: 58.3,
    targetPercentage: 55,
    differencePp: 3.3,
    differenceValue: 8085,
    currentValue: 142835,
    action: 'VENDI',
    dormant: false,
    ...overrides,
  };
}

const EQUITY_OVER = gap();
const BONDS_UNDER = gap({ assetClass: 'bonds', label: 'Obbligazioni', currentPercentage: 21.7, targetPercentage: 25, differencePp: -3.3, differenceValue: -8085, currentValue: 53165, action: 'COMPRA' });
const CASH_OK = gap({ assetClass: 'cash', label: 'Liquidità', currentPercentage: 9.8, targetPercentage: 10, differencePp: -0.2, differenceValue: -490, currentValue: 24010, action: 'OK' });
const COMMODITY_OK = gap({ assetClass: 'commodity', label: 'Materie Prime', currentPercentage: 5.2, targetPercentage: 5, differencePp: 0.2, differenceValue: 490, currentValue: 12740, action: 'OK' });
const CRYPTO_OK = gap({ assetClass: 'crypto', label: 'Criptovalute', currentPercentage: 5, targetPercentage: 5, differencePp: 0, differenceValue: 0, currentValue: 12250, action: 'OK' });
const ALL_GAPS = [EQUITY_OVER, BONDS_UNDER, CASH_OK, COMMODITY_OK, CRYPTO_OK];

function verdictInput(overrides: Partial<AllocazioneVerdictInput> = {}): AllocazioneVerdictInput {
  return {
    hasAssets: true,
    excludedValue: 180000,
    score: 97,
    isBalanced: false,
    band: { type: 'fixed', pp: 2 },
    offTarget: [EQUITY_OVER, BONDS_UNDER],
    leverage: null,
    nextMoney: {
      amount: 1000,
      slices: [
        { key: 'bonds', label: 'Obbligazioni', amount: 940, kind: 'class' },
        { key: 'cash', label: 'Liquidità', amount: 60, kind: 'class' },
      ],
    },
    orphans: [],
    ...overrides,
  };
}

const holdings = (n: number, total: number): HoldingsGroup => ({
  count: n,
  total,
  holdings: [],
  rows: [],
});

describe('formatLeverage / describeBand', () => {
  it('prints leverage the Italian way with the times sign', () => {
    expect(formatLeverage(1.3)).toBe('1,30×');
    expect(formatLeverage(1)).toBe('1,00×');
  });

  it('names the band as the pill shows it', () => {
    expect(describeBand({ type: 'fixed', pp: 2 })).toBe('±2%');
    expect(describeBand({ type: 'fixed', pp: 3.5 })).toBe('±3,5%');
    expect(describeBand({ type: 'rule525' })).toBe('5/25');
  });
});

describe('buildAllocazioneVerdict', () => {
  it('names the score, the drifts in points and where the next money goes', () => {
    const verdict = buildAllocazioneVerdict(verdictInput());
    expect(verdict.headline).toBe('Allineato al 97%.');
    expect(verdict.tone).toBe('warning');
    expect(plain(verdict.sentence)).toBe(
      'Le azioni pesano 3,3 pp più del target e le obbligazioni 3,3 pp meno. Con 1000 € in più compreresti 940 € di obbligazioni e 60 € di liquidità.',
    );
  });

  // The verdict never changes with an accumulation plan (owner, 2026-11-12): the input has no field for one.
  // Seen red with a `pac?: PacVerdictInput` field put back on AllocazioneVerdictInput.
  it('takes no accumulation plan', () => {
    expectTypeOf<AllocazioneVerdictInput>().not.toHaveProperty('pac');
  });

  it('articulates the preposition on the score, vowel-initial numbers included', () => {
    const headlineAt = (score: number) => buildAllocazioneVerdict(verdictInput({ score })).headline;
    // The owner's live score was 85, and the page printed «Allineato al 85%» until 2026-09-21.
    expect(headlineAt(85)).toBe("Allineato all'85%.");
    expect(headlineAt(8)).toBe("Allineato all'8%.");
    expect(headlineAt(11)).toBe("Allineato all'11%.");
    expect(headlineAt(1)).toBe("Allineato all'1%.");
    expect(headlineAt(80)).toBe("Allineato all'80%.");
    expect(headlineAt(89)).toBe("Allineato all'89%.");
    // …and the consonant-initial ones keep the plain «al».
    expect(headlineAt(90)).toBe('Allineato al 90%.');
    expect(headlineAt(79)).toBe('Allineato al 79%.');
    expect(headlineAt(0)).toBe('Allineato allo 0%.');
  });

  it('is positive when every class is within the band, and says which band', () => {
    const verdict = buildAllocazioneVerdict(verdictInput({ isBalanced: true, offTarget: [], score: 99 }));
    expect(verdict.tone).toBe('positive');
    expect(plain(verdict.sentence)).toBe(
      'Tutte le classi sono entro la soglia del ±2%. Con 1000 € in più compreresti 940 € di obbligazioni e 60 € di liquidità.',
    );
  });

  it('names the 5/25 rule as a rule, not a band', () => {
    const verdict = buildAllocazioneVerdict(verdictInput({ isBalanced: true, offTarget: [], band: { type: 'rule525' }, nextMoney: null }));
    expect(plain(verdict.sentence)).toBe('Tutte le classi rispettano la regola 5/25.');
  });

  it('turns negative below 80 and lists three drifts with a comma before the last «e»', () => {
    const verdict = buildAllocazioneVerdict(
      verdictInput({
        score: 74,
        offTarget: [
          gap({ differencePp: 12.4 }),
          gap({ assetClass: 'bonds', label: 'Obbligazioni', differencePp: -9.1, action: 'COMPRA' }),
          gap({ assetClass: 'cash', label: 'Liquidità', differencePp: -3.3, action: 'COMPRA' }),
        ],
        nextMoney: null,
      }),
    );
    expect(verdict.tone).toBe('negative');
    expect(plain(verdict.sentence)).toBe(
      'Le azioni pesano 12,4 pp più del target, le obbligazioni 9,1 pp meno e la liquidità 3,3 pp meno.',
    );
  });

  it('drops the next-money clause when nothing would be bought', () => {
    const verdict = buildAllocazioneVerdict(verdictInput({ nextMoney: { amount: 1000, slices: [] } }));
    expect(plain(verdict.sentence)).toBe('Le azioni pesano 3,3 pp più del target e le obbligazioni 3,3 pp meno.');
  });

  it('names instruments, not classes, when the next money is planned per instrument', () => {
    const verdict = buildAllocazioneVerdict(
      verdictInput({
        nextMoney: {
          amount: 1000,
          slices: [
            { key: 'a1', label: '3USL', amount: 640, kind: 'instrument' },
            { key: 'a2', label: 'IWDA', amount: 360, kind: 'instrument' },
          ],
        },
      }),
    );
    expect(plain(verdict.sentence)).toContain('compreresti 640 € di 3USL e 360 € di IWDA.');
  });

  it('states the leverage against its target, or in line with it', () => {
    const off = buildAllocazioneVerdict(verdictInput({ leverage: { current: 1.3, target: 1.5 }, nextMoney: null }));
    expect(plain(off.sentence)).toBe(
      'Le azioni pesano 3,3 pp più del target e le obbligazioni 3,3 pp meno. La leva è 1,30× contro un target di 1,50×.',
    );
    const inLine = buildAllocazioneVerdict(verdictInput({ leverage: { current: 1.5, target: 1.5 }, nextMoney: null }));
    expect(plain(inLine.sentence)).toContain('. La leva è 1,50×, in linea col target.');
  });

  it('declares an orphaned target in a sentence of its own', () => {
    const one = buildAllocazioneVerdict(
      verdictInput({
        nextMoney: null,
        orphans: [{ assetClass: 'realestate', subCategory: 'Prima casa', label: 'Immobili → Prima casa', targetPercentage: 70, excludedValue: 180000 }],
      }),
    );
    expect(plain(one.sentence)).toBe(
      'Le azioni pesano 3,3 pp più del target e le obbligazioni 3,3 pp meno. Il target Immobili → Prima casa (70%) non è raggiungibile: il suo valore è tutto in asset esclusi.',
    );
    const two = buildAllocazioneVerdict(
      verdictInput({
        nextMoney: null,
        orphans: [
          { assetClass: 'realestate', label: 'Immobili', targetPercentage: 30, excludedValue: 180000 },
          { assetClass: 'realestate', subCategory: 'Prima casa', label: 'Immobili → Prima casa', targetPercentage: 70, excludedValue: 180000 },
        ],
      }),
    );
    expect(plain(two.sentence)).toContain(
      'I target Immobili (30%) e Immobili → Prima casa (70%) non sono raggiungibili: il loro valore è tutto in asset esclusi.',
    );
  });

  it('has a neutral empty state, and a different one when everything is excluded', () => {
    const empty = buildAllocazioneVerdict(verdictInput({ hasAssets: false, excludedValue: 0 }));
    expect(empty.headline).toBe('Nessun asset da allocare.');
    expect(empty.tone).toBe('neutral');
    expect(plain(empty.sentence)).toBe('Aggiungi un asset in Patrimonio per confrontare la tua allocazione con i target.');

    const excluded = buildAllocazioneVerdict(verdictInput({ hasAssets: false, excludedValue: 180000 }));
    expect(excluded.headline).toBe("Tutto il patrimonio è escluso dall'allocazione.");
    expect(plain(excluded.sentence)).toBe(
      'I 180.000 € che possiedi sono in asset esclusi dal ribilanciamento: cambia il ruolo di un asset in Patrimonio per vederlo qui.',
    );
  });
});

describe('describeAllocazioneHeader', () => {
  it('says the total, the class count and where the targets come from', () => {
    expect(flat(describeAllocazioneHeader({ marketValue: 245000, classCount: 5, targetSource: 'settings' }))).toBe('245.000 € allocati · 5 classi · target dalle impostazioni');
    expect(flat(describeAllocazioneHeader({ marketValue: 12000, classCount: 1, targetSource: 'goals' }))).toBe('12.000 € allocati · 1 classe · target dagli obiettivi');
  });

  it('is absent without assets', () => {
    expect(describeAllocazioneHeader({ marketValue: 0, classCount: 0, targetSource: 'settings' })).toBeUndefined();
  });

  // The model portfolio and the plans' weights are read only on the Accumulo tab (2026-11-12): the page
  // header names the settings or the goals, never the model. Seen red with the union widened to
  // 'model' | 'plan' (tsc on the line below) and with useModelPortfolio back on the page; the page check
  // widened on 2026-11-18 to any «modelPortfolio» (the service, the save hook), seen red with
  // saveModelPortfolio imported from the service, which the earlier list of names let through.
  it('takes only the settings or the goals as the source of the targets, and the page reads no model', () => {
    // @ts-expect-error — the header never reads the model portfolio
    describeAllocazioneHeader({ marketValue: 1000, classCount: 1, targetSource: 'model' });
    const page = readFileSync('app/dashboard/allocation/page.tsx', 'utf8');
    // The page hands the settings and the goals to the lazy tab, which builds the model's basis; it never reads the model.
    expect(page).not.toMatch(/modelPortfolio/i);
  });
});

describe('describeBalance', () => {
  const base = { marketValue: 245000, misallocationPct: 3.5, leverageGapPp: 0, offTargetCount: 2, classCount: 5, band: { type: 'fixed', pp: 2 } as const };

  it('reads the misallocation on the allocated total and the off-target count under the band', () => {
    expect(plain(describeBalance(base))).toBe(
      'Su 245.000 € allocati il 3,5% è fuori posizione; entro la soglia del ±2% sono 2 classi su 5 fuori target.',
    );
  });

  it('says when nothing is off target, and when nothing is out of position', () => {
    expect(plain(describeBalance({ ...base, offTargetCount: 0 }))).toBe(
      'Su 245.000 € allocati il 3,5% è fuori posizione; entro la soglia del ±2% nessuna classe è fuori target.',
    );
    expect(plain(describeBalance({ ...base, misallocationPct: 0.02, offTargetCount: 0 }))).toBe(
      'Su 245.000 € allocati nulla è fuori posizione: ogni classe è sul suo target.',
    );
    expect(plain(describeBalance({ ...base, offTargetCount: 1 }))).toContain('è 1 classe su 5 fuori target');
  });

  it('names wealth in classes without a target instead of calling it a leverage gap', () => {
    expect(plain(describeBalance({ ...base, misallocationPct: 0.02, untargeted: { pct: 78, labels: ['Immobili', 'Liquidità'] } }))).toBe(
      "Su 245.000 € allocati lo 0,0% è fuori posizione e il 78% è in classi senza target (Immobili, Liquidità); entro la soglia del ±2% sono 2 classi su 5 fuori target.",
    );
    expect(plain(describeBalance({ ...base, untargeted: { pct: 0.2, labels: ['Immobili'] } }))).not.toContain('senza target');
  });

  it('keeps a leverage gap apart from the misallocation', () => {
    expect(plain(describeBalance({ ...base, leverageGapPp: -20 }))).toBe(
      "Su 245.000 € allocati il 3,5% è fuori posizione e l'esposizione è 20 pp sotto il target di leva; entro la soglia del ±2% sono 2 classi su 5 fuori target.",
    );
    expect(plain(describeBalance({ ...base, leverageGapPp: 4.4, band: { type: 'rule525' } }))).toBe(
      "Su 245.000 € allocati il 3,5% è fuori posizione e l'esposizione è 4 pp sopra il target di leva; con la regola 5/25 sono 2 classi su 5 fuori target.",
    );
  });
});

describe('describeBalanceFooter', () => {
  it('names what is inside the total but untouchable, and what is outside it', () => {
    expect(plain(describeBalanceFooter({ frozen: holdings(1, 42000), excluded: holdings(1, 180000), netWorth: 425000 }))).toBe(
      'Nel totale 42.000 € non negoziabili (1 asset: contano nelle percentuali, nessun piano li muove). Fuori dal totale 180.000 € esclusi (1 asset): il patrimonio è 425.000 €.',
    );
  });

  it('drops the empty half and is null with neither', () => {
    expect(plain(describeBalanceFooter({ frozen: holdings(0, 0), excluded: holdings(2, 200000), netWorth: 445000 }))).toBe(
      'Fuori dal totale 200.000 € esclusi (2 asset): il patrimonio è 445.000 €.',
    );
    expect(describeBalanceFooter({ frozen: holdings(0, 0), excluded: holdings(0, 0), netWorth: 245000 })).toBeNull();
  });
});

describe('describePlan', () => {
  const band = { type: 'fixed', pp: 2 } as const;
  const move = (overrides: Partial<RebalanceMove> = {}): RebalanceMove => ({
    assetClass: 'equity',
    label: 'Azioni',
    action: 'VENDI' as const,
    amount: 8085,
    requestedAmount: 8085,
    limitedByFrozen: false,
    differencePp: 3.3,
    currentPercentage: 58.3,
    targetPercentage: 55,
    children: [],
    ...overrides,
  });

  it('reads a rebalance as sells then buys, counting the operations', () => {
    const view: PlanView = {
      mode: 'rebalance',
      moves: [move(), move({ assetClass: 'bonds', label: 'Obbligazioni', action: 'COMPRA', amount: 8085, requestedAmount: 8085, differencePp: -3.3, currentPercentage: 21.7, targetPercentage: 25 })],
      trades: null,
      resultingLeverageRatio: null,
    };
    expect(plain(describePlan(view, band))).toBe(
      'Per rientrare nella soglia: vendi 8085 € di azioni e compra 8085 € di obbligazioni, due operazioni a saldo zero.',
    );
  });

  it('says what you CAN sell when frozen wealth caps a sell', () => {
    const view: PlanView = {
      mode: 'rebalance',
      moves: [
        move({ assetClass: 'bonds', label: 'Obbligazioni', amount: 2000, requestedAmount: 8000, limitedByFrozen: true }),
        move({ assetClass: 'crypto', label: 'Criptovalute', amount: 0, requestedAmount: 3000, limitedByFrozen: true }),
        move({ assetClass: 'equity', label: 'Azioni', action: 'COMPRA', amount: 11000, requestedAmount: 11000 }),
      ],
      trades: null,
      resultingLeverageRatio: null,
    };
    expect(plain(describePlan(view, band))).toBe(
      'Per rientrare nella soglia: vendi i 2000 € negoziabili di obbligazioni (il gap è 8000 €), le criptovalute sono sopra target ma tutte non negoziabili, e compra 11.000 € di azioni, due operazioni.',
    );
  });

  it('is calm when nothing moves', () => {
    expect(plain(describePlan({ mode: 'rebalance', moves: [], trades: null, resultingLeverageRatio: null }, band))).toBe(
      'Tutto in linea: nessuna operazione necessaria entro la soglia del ±2%.',
    );
    // With leverage «tutto in linea» is the class plan's own shape too (2026-12-08): no orders with classes off
    // the band is a plan that cannot move, with or without leverage.
    expect(plain(describePlan({ mode: 'rebalance', moves: [], trades: [], resultingLeverageRatio: 1.5 }, band))).toBe(
      'Nessuna operazione sugli strumenti che puoi negoziare avvicina le classi al target.',
    );
  });

  // Review of 2026-12-08: every class inside the band and the leverage off its target — the verdict said «la leva è
  // 1,14× contro un target di 1,18×» over a Piano that read «Tutto in linea». Mutation that turns it red:
  // `leverageLeft` not read by `describePlan`.
  it('says the leverage the band leaves off its target when every class is in line', () => {
    const view: PlanView = { mode: 'rebalance', moves: [], trades: null, resultingLeverageRatio: null, leverageLeft: { current: 1.14, target: 1.18 } };
    expect(plain(describePlan(view, band))).toBe(
      'Nessuna operazione: ogni classe è in linea entro la soglia del ±2%. La leva resta 1,14× contro un target di 1,18×: gli scarti che la soglia lascia stare si sommano.',
    );
    expect(plain(describePlan(view, { type: 'rule525' }))).toBe(
      'Nessuna operazione: ogni classe è in linea con la regola 5/25. La leva resta 1,14× contro un target di 1,18×: gli scarti che la soglia lascia stare si sommano.',
    );
  });

  // Review of 2026-12-08: «Per rientrare nella soglia» over a plan that leaves a class off the band, or takes it
  // through its target (a fund of two classes sold for one of them). Mutation that turns it red: `classesAfter`
  // not read by `describePlan`.
  it('never promises the band to a plan that leaves a class off it, and names the class', () => {
    const trades = [{ assetId: 'n', ticker: 'NTSG', displayTicker: 'NTSG', name: 'Efficient Core', amount: -9487 }];
    const after = (bonds: number) => [
      { assetClass: 'equity', label: 'Azioni', percentage: 46.2, targetPercentage: 40 },
      { assetClass: 'bonds', label: 'Obbligazioni', percentage: bonds, targetPercentage: 40 },
      { assetClass: 'commodity', label: 'Materie Prime', percentage: 25, targetPercentage: 23.5 },
    ];
    expect(plain(describePlan({ mode: 'rebalance', moves: [], trades, resultingLeverageRatio: null, classesAfter: after(30.8) }, band))).toBe(
      'Per avvicinarti al target: vendi 9487 € di NTSG. Restano fuori soglia le azioni, al 46,2% contro il 40%, e le obbligazioni, al 30,8% contro il 40%.',
    );
    // One class, and the sentence sits before the fund left where it is.
    const heldBack = [{ assetId: 's', ticker: 'SOLO', name: 'Fondo', toBuy: ['equity'], toSell: ['bonds'] }];
    const one = [after(38.5)[1], { assetClass: 'cash', label: 'Liquidità', percentage: 8, targetPercentage: 4.5 }];
    expect(plain(describePlan({ mode: 'rebalance', moves: [], trades, resultingLeverageRatio: null, classesAfter: one, heldBack }, band))).toBe(
      "Per avvicinarti al target: vendi 9487 € di NTSG. Resta fuori soglia la liquidità, all'8% contro il 4,5%. SOLO resta fermo: contiene sia le azioni, che il piano comprerebbe, sia le obbligazioni, che venderebbe, e si compra o si vende solo intero.",
    );
    // Every class inside the band after the orders: the promise stays. The band is the reader's own (5/25: a
    // quarter of the target for a small class).
    const inLine = [after(38.5)[1]];
    expect(plain(describePlan({ mode: 'rebalance', moves: [], trades, resultingLeverageRatio: null, classesAfter: inLine }, band))).toBe(
      'Per rientrare nella soglia: vendi 9487 € di NTSG.',
    );
    const small = [{ assetClass: 'commodity', label: 'Materie Prime', percentage: 5.6, targetPercentage: 4 }];
    expect(plain(describePlan({ mode: 'rebalance', moves: [], trades, resultingLeverageRatio: null, classesAfter: small }, band))).toBe(
      'Per rientrare nella soglia: vendi 9487 € di NTSG.',
    );
    expect(plain(describePlan({ mode: 'rebalance', moves: [], trades, resultingLeverageRatio: null, classesAfter: small }, { type: 'rule525' }))).toBe(
      'Per avvicinarti al target: vendi 9487 € di NTSG. Restano fuori soglia le materie prime, al 5,6% contro il 4%.',
    );
  });

  // Reviews of 2026-12-08: with leverage the orders no longer sum to zero, and the leverage is read on what they
  // leave — where the money a plan asks for comes from, or where what it frees goes, is part of that figure
  // (`liquidityUsed`, `newMoney`: the engine's own reading). Mutation that turns it red: the two not read by
  // `describeTrades`.
  it('names the money the orders ask for, or leave, beside the leverage they reach', () => {
    const order = (ticker: string, amount: number) => ({ assetId: ticker, ticker, displayTicker: ticker, name: ticker, amount });
    const view = (trades: ReturnType<typeof order>[], resultingLeverageRatio: number | null, liquidityUsed = 0, newMoney = 0): PlanView => ({
      mode: 'rebalance', moves: [], trades, resultingLeverageRatio, liquidityUsed, newMoney,
    });
    const swap = [order('BOND', 20000), order('LEV', -5000)];
    expect(plain(describePlan(view(swap, 1, 15000), band))).toBe(
      'Per rientrare nella soglia: vendi 5000 € di LEV e compra 20.000 € di BOND; la leva risultante è 1,00×, usando 15.000 € della tua liquidità.',
    );
    expect(plain(describePlan(view(swap, 1, 4000, 11000), band))).toBe(
      'Per rientrare nella soglia: vendi 5000 € di LEV e compra 20.000 € di BOND; la leva risultante è 1,00×, usando 4000 € della tua liquidità e 11.000 € di nuova.',
    );
    expect(plain(describePlan(view(swap, 1, 0, 15000), band))).toBe(
      'Per rientrare nella soglia: vendi 5000 € di LEV e compra 20.000 € di BOND; la leva risultante è 1,00×, contando 15.000 € di nuova liquidità.',
    );
    expect(plain(describePlan(view([order('CL2', -8000)], 1.1, -8000), band))).toBe(
      'Per rientrare nella soglia: vendi 8000 € di CL2; la leva risultante è 1,10×, con 8000 € che restano in liquidità.',
    );
    // A swap: the euros the solve leaves are not money to find.
    expect(plain(describePlan(view([order('VWCE', -30000), order('LEV', 20000), order('BOND', 10200)], 1.3, 200), band))).toBe(
      'Per rientrare nella soglia: vendi 30.000 € di VWCE e compra 20.000 € di LEV e 10.200 € di BOND; la leva risultante è 1,30×.',
    );
    // With no leverage in play (a fund of several classes) the footer says it: nothing is named.
    expect(plain(describePlan(view([order('MIX', 5000)], null), band))).toBe('Per rientrare nella soglia: compra 5000 € di MIX.');
  });

  // Third round: the money clause was the engine's gross figure and the tax clause after it gave another for the
  // same money — «con 8000 € che restano in liquidità; incassi 7700 € netti». The withholding is money too: it comes
  // off what a sale frees and adds to what the purchases ask. Mutation that turns it red: the money clause on the
  // gross figures when the tax is estimated.
  it('counts the withholding in the money the plan frees or asks for, so the sentence names one figure', () => {
    const order = (ticker: string, amount: number) => ({ assetId: ticker, ticker, displayTicker: ticker, name: ticker, amount });
    const view = (trades: ReturnType<typeof order>[], liquidityUsed: number, newMoney = 0, liquidityAvailable = 20000): PlanView => ({
      mode: 'rebalance', moves: [], trades, resultingLeverageRatio: 1.1, liquidityUsed, newMoney, liquidityAvailable,
    });
    expect(plain(describePlan(view([order('CL2', -8000)], -8000), band, { gross: 8000, tax: 300, net: 7700, unknownReason: null }))).toBe(
      'Per rientrare nella soglia: vendi 8000 € di CL2; la leva risultante è 1,10×, con 7700 € che restano in liquidità; incassi 7700 € netti, dopo circa 300 € di ritenuta.',
    );
    const swap = [order('BOND', 20000), order('LEV', -5000)];
    expect(plain(describePlan(view(swap, 15000), band, { gross: 5000, tax: 260, net: 4740, unknownReason: null }))).toBe(
      'Per rientrare nella soglia: vendi 5000 € di LEV e compra 20.000 € di BOND; la leva risultante è 1,10×, usando 15.260 € della tua liquidità; incassi 4740 € netti, dopo circa 260 € di ritenuta.',
    );
    // Past the liquidity held the withholding is new money like the rest.
    expect(plain(describePlan(view(swap, 4000, 11000, 4000), band, { gross: 5000, tax: 260, net: 4740, unknownReason: null }))).toBe(
      'Per rientrare nella soglia: vendi 5000 € di LEV e compra 20.000 € di BOND; la leva risultante è 1,10×, usando 4000 € della tua liquidità e 11.260 € di nuova; incassi 4740 € netti, dopo circa 260 € di ritenuta.',
    );
    // Fourth round: the withholding was added to the liquidity with no ceiling — 1200 € used of the 1000 held, 300 €
    // used where the allocation holds none. What the liquidity cannot give is new money.
    const tight = [order('BOND', 10000), order('LEV', -9100)];
    expect(plain(describePlan(view(tight, 900, 0, 1000), band, { gross: 9100, tax: 300, net: 8800, unknownReason: null }))).toBe(
      'Per rientrare nella soglia: vendi 9100 € di LEV e compra 10.000 € di BOND; la leva risultante è 1,10×, usando 1000 € della tua liquidità e 200 € di nuova; incassi 8800 € netti, dopo circa 300 € di ritenuta.',
    );
    const freed = [order('BOND', 4500), order('LEV', -5000)];
    expect(plain(describePlan(view(freed, -500, 0, 0), band, { gross: 5000, tax: 800, net: 4200, unknownReason: null }))).toBe(
      'Per rientrare nella soglia: vendi 5000 € di LEV e compra 4500 € di BOND; la leva risultante è 1,10×, contando 300 € di nuova liquidità; incassi 4200 € netti, dopo circa 800 € di ritenuta.',
    );
    // With a liquidity to draw the same tax comes from it.
    expect(plain(describePlan(view(freed, -500, 0, 1000), band, { gross: 5000, tax: 800, net: 4200, unknownReason: null }))).toBe(
      'Per rientrare nella soglia: vendi 5000 € di LEV e compra 4500 € di BOND; la leva risultante è 1,10×, usando 300 € della tua liquidità; incassi 4200 € netti, dopo circa 800 € di ritenuta.',
    );
    // A tax that cannot be estimated changes nothing: the figure stays the orders'.
    expect(plain(describePlan(view([order('CL2', -8000)], -8000), band, { gross: 8000, tax: null, net: null, unknownReason: 'cost-basis' }))).toBe(
      'Per rientrare nella soglia: vendi 8000 € di CL2; la leva risultante è 1,10×, con 8000 € che restano in liquidità.',
    );
    // One euro stays: the verb is singular.
    expect(plain(describePlan(view([order('CL2', -60), order('VWCE', 59)], -1.2), band))).toBe(
      'Per rientrare nella soglia: vendi 60 € di CL2 e compra 59 € di VWCE; la leva risultante è 1,10×, con 1 € che resta in liquidità.',
    );
  });

  // Third round: the band was tested on the raw figure and the sentence printed the rounded one — «al 42% contro il
  // 40%» with a ±2 band, «allo 0% contro lo 0%» with the 5/25 rule. The test reads what the sentence prints.
  // Mutation that turns it red: `deriveAction` on the unrounded percentages.
  it('tests the band on the figures it prints: a hair past the edge is not a class off the band', () => {
    const trades = [{ assetId: 'n', ticker: 'NTSG', displayTicker: 'NTSG', name: 'Efficient Core', amount: -9487 }];
    const after = (assetClass: string, label: string, percentage: number, targetPercentage: number) => [{ assetClass, label, percentage, targetPercentage }];
    const read = (classesAfter: ReturnType<typeof after>, rule: Parameters<typeof describePlan>[1] = band) =>
      plain(describePlan({ mode: 'rebalance', moves: [], trades, resultingLeverageRatio: null, classesAfter }, rule));
    expect(read(after('equity', 'Azioni', 42.03, 40))).toBe('Per rientrare nella soglia: vendi 9487 € di NTSG.');
    expect(read(after('equity', 'Azioni', 37.96, 40))).toBe('Per rientrare nella soglia: vendi 9487 € di NTSG.');
    expect(read(after('equity', 'Azioni', 42.06, 40))).toBe(
      'Per avvicinarti al target: vendi 9487 € di NTSG. Restano fuori soglia le azioni, al 42,1% contro il 40%.',
    );
    expect(read(after('crypto', 'Criptovalute', 0.03, 0), { type: 'rule525' })).toBe('Per rientrare nella soglia: vendi 9487 € di NTSG.');
    // Fourth round: a target with hundredths (the automatic split writes them). 33,05 is 33,0499… in binary and
    // prints «33,0%»; rounded as `Math.round(x * 10)` it read 33,1 and the class, two points under, was listed.
    expect(read(after('equity', 'Azioni', 31, 33.05))).toBe('Per rientrare nella soglia: vendi 9487 € di NTSG.');
    expect(read(after('equity', 'Azioni', 30.9, 33.05))).toBe(
      'Per avvicinarti al target: vendi 9487 € di NTSG. Restano fuori soglia le azioni, al 30,9% contro il 33%.',
    );
    // Fifth round: the formatter rounds the SHORTEST decimal of the double, not its exact value — 17,95 prints «18,0%»
    // where `toFixed` read 17,9, and 42,05 prints «42,1%» where it read 42,0. The tenths are read off the formatter.
    expect(read(after('equity', 'Azioni', 17.95, 20))).toBe('Per rientrare nella soglia: vendi 9487 € di NTSG.');
    expect(read(after('equity', 'Azioni', 42.05, 40))).toBe(
      'Per avvicinarti al target: vendi 9487 € di NTSG. Restano fuori soglia le azioni, al 42,1% contro il 40%.',
    );
    expect(read(after('equity', 'Azioni', 17.85, 20))).toBe(
      'Per avvicinarti al target: vendi 9487 € di NTSG. Restano fuori soglia le azioni, al 17,9% contro il 20%.',
    );
    expect(read(after('equity', 'Azioni', 14.95, 20), { type: 'rule525' })).toBe('Per rientrare nella soglia: vendi 9487 € di NTSG.');
    // Sixth round: a liquidity under zero after the plan (net of a loan, of a fund's cash leg) was tested with its
    // sign and printed without — «all'1,5% contro l'1%» under ±2. The sign is printed.
    expect(read(after('cash', 'Liquidità', -1.5, 1))).toBe(
      "Per avvicinarti al target: vendi 9487 € di NTSG. Resta fuori soglia la liquidità, al −1,5% contro l'1%.",
    );
    expect(read(after('cash', 'Liquidità', -10, 5))).toBe(
      'Per avvicinarti al target: vendi 9487 € di NTSG. Resta fuori soglia la liquidità, al −10% contro il 5%.',
    );
    expect(read(after('cash', 'Liquidità', -0.4, 0), { type: 'rule525' })).toBe(
      'Per avvicinarti al target: vendi 9487 € di NTSG. Resta fuori soglia la liquidità, al −0,4% contro lo 0%.',
    );
    // Noise under zero prints as zero and is tested as zero.
    expect(read(after('cash', 'Liquidità', -0.04, 0), { type: 'rule525' })).toBe('Per rientrare nella soglia: vendi 9487 € di NTSG.');
    expect(read(after('cash', 'Liquidità', 0.4, 0), { type: 'rule525' })).toBe(
      'Per avvicinarti al target: vendi 9487 € di NTSG. Resta fuori soglia la liquidità, allo 0,4% contro lo 0%.',
    );
  });

  // Second review of 2026-12-08: the comparison computes a target as (base × t / 100) / base × 100 — 56,99999999999999
  // for 57 — and the sentence printed «contro il 57,0%». Mutation that turns it red: `Number.isInteger` on the raw target.
  it('prints a target the arithmetic left a hair off as the figure the reader set', () => {
    const trades = [{ assetId: 'n', ticker: 'NTSG', displayTicker: 'NTSG', name: 'Efficient Core', amount: -9487 }];
    const classesAfter = [{ assetClass: 'equity', label: 'Azioni', percentage: 50.04, targetPercentage: 56.99999999999999 }];
    expect(plain(describePlan({ mode: 'rebalance', moves: [], trades, resultingLeverageRatio: null, classesAfter }, band))).toBe(
      'Per avvicinarti al target: vendi 9487 € di NTSG. Restano fuori soglia le azioni, al 50% contro il 57%.',
    );
  });

  // 2026-12-08. Mutation that turns both red: `heldBack` not read by `describePlan`.
  it('says why a fund alone in a class to buy and one to sell has no order', () => {
    const heldBack = [{ assetId: 's', ticker: 'SOLO', displayTicker: 'SOLO', name: 'Fondo 60/40', toBuy: ['equity'], toSell: ['bonds'] }];
    expect(plain(describePlan({ mode: 'rebalance', moves: [], trades: [], resultingLeverageRatio: null, heldBack }, band))).toBe(
      'Nessun ordine: SOLO contiene sia le azioni, che il piano comprerebbe, sia le obbligazioni, che venderebbe, e si compra o si vende solo intero.',
    );
  });

  it('names the fund left where it is after the orders, past the tax clause', () => {
    const view: PlanView = {
      mode: 'rebalance',
      moves: [],
      trades: [{ assetId: 'b', ticker: 'IWDA', displayTicker: 'IWDA', name: 'iShares Core MSCI World', amount: -3000 }],
      resultingLeverageRatio: 1.2,
      heldBack: [{ assetId: 's', ticker: 'NTSG', name: 'Efficient Core', toBuy: ['bonds', 'commodity'], toSell: ['equity'] }],
    };
    expect(plain(describePlan(view, band))).toBe(
      'Per rientrare nella soglia: vendi 3000 € di IWDA; la leva risultante è 1,20×. NTSG resta fermo: contiene sia le obbligazioni e le materie prime, che il piano comprerebbe, sia le azioni, che venderebbe, e si compra o si vende solo intero.',
    );
  });

  it('reads instrument trades under leverage with the resulting leverage', () => {
    const view: PlanView = {
      mode: 'rebalance',
      moves: [],
      trades: [
        { assetId: 'a', ticker: '3USL', displayTicker: '3USL', name: 'WisdomTree S&P 500 3x', amount: -3000 },
        { assetId: 'b', ticker: 'IWDA', displayTicker: 'IWDA', name: 'iShares Core MSCI World', amount: 3000 },
      ],
      resultingLeverageRatio: 1.45,
    };
    expect(plain(describePlan(view, band))).toBe(
      'Per rientrare nella soglia: vendi 3000 € di 3USL e compra 3000 € di IWDA; la leva risultante è 1,45×.',
    );
  });

  it('reads a contribution, naming who gets nothing because it is over target', () => {
    const view: PlanView = {
      mode: 'contribute',
      amount: 1000,
      nodes: [
        { key: 'bonds', label: 'Obbligazioni', amount: 940, currentValue: 53165, newValue: 54105, newPercentage: 22, targetPercentage: 25, children: [] },
        { key: 'cash', label: 'Liquidità', amount: 60, currentValue: 24010, newValue: 24070, newPercentage: 9.8, targetPercentage: 10, children: [] },
      ],
      trades: null,
      overTarget: ['Azioni'],
    };
    expect(plain(describePlan(view, band))).toBe(
      'Con 1000 € in più: 940 € in obbligazioni e 60 € in liquidità, senza vendere nulla; le azioni non ne prendono.',
    );
  });

  it('asks for an amount, and says when no purchase helps', () => {
    expect(plain(describePlan({ mode: 'contribute', amount: 0, nodes: [], trades: null, overTarget: [] }, band))).toBe('Inserisci un importo per vedere dove andrebbe.');
    expect(plain(describePlan({ mode: 'contribute', amount: 500, nodes: [], trades: null, overTarget: [] }, band))).toBe(
      'Con 500 € in più nessun acquisto avvicina il portafoglio al target.',
    );
  });

  it('reads a withdrawal from what is over target', () => {
    const single: PlanView = {
      mode: 'withdraw',
      amount: 1000,
      grossAmount: 1000,
      grossedUp: false,
      nodes: [{ key: 'equity', label: 'Azioni', amount: 1000, currentValue: 142835, newValue: 141835, newPercentage: 58.1, targetPercentage: 55, children: [] }],
      trades: null,
      tradableTotal: 203000,
      exceedsPortfolio: false,
      overTarget: ['Azioni'],
    };
    expect(plain(describePlan(single, band))).toBe('Per prelevare 1000 €: tutto dalle azioni, che sono sopra target.');

    const split: PlanView = {
      ...single,
      amount: 5000,
      nodes: [
        { key: 'equity', label: 'Azioni', amount: 4200, currentValue: 142835, newValue: 138635, newPercentage: 57.8, targetPercentage: 55, children: [] },
        { key: 'commodity', label: 'Materie Prime', amount: 800, currentValue: 12740, newValue: 11940, newPercentage: 5, targetPercentage: 5, children: [] },
      ],
    };
    expect(plain(describePlan(split, band))).toBe(
      'Per prelevare 5000 €: 4200 € dalle azioni e 800 € dalle materie prime, partendo da ciò che è sopra target.',
    );
  });

  it('names the GROSS it sells when the request is a net — «prelevare 1000 €» means 1000 in hand', () => {
    const view: PlanView = {
      mode: 'withdraw',
      amount: 1000,
      grossAmount: 1087,
      grossedUp: true,
      nodes: [
        { key: 'equity', label: 'Azioni', amount: 837, currentValue: 142835, newValue: 141998, newPercentage: 58.1, targetPercentage: 55, children: [] },
        { key: 'commodity', label: 'Materie Prime', amount: 250, currentValue: 12740, newValue: 12490, newPercentage: 5, targetPercentage: 5, children: [] },
      ],
      trades: null,
      tradableTotal: 203000,
      exceedsPortfolio: false,
      overTarget: ['Azioni'],
    };
    // The rows below add up to the GROSS, so the sentence has to name it: a reader who checks them
    // must find the figure printed. And the net is already its subject, so the tax clause says only
    // what the broker keeps — never the net twice in one sentence.
    expect(plain(describePlan(view, band, { gross: 1087, tax: 87, net: 1000, unknownReason: null }))).toBe(
      'Per prelevare 1000 € netti vendi 1087 €: 837 € dalle azioni e 250 € dalle materie prime, partendo da ciò che è sopra target; la ritenuta stimata è 87 €.',
    );
  });

  it('names the orders of a leveraged withdrawal under the same net-then-gross head', () => {
    const trades = [
      { assetId: 'cl2', ticker: 'CL2', displayTicker: 'CL2', name: 'Amundi MSCI USA 2x', amount: -760 },
      { assetId: 'ntsg', ticker: 'NTSG', displayTicker: 'NTSG', name: 'WisdomTree Efficient Core', amount: -327 },
    ];
    const view: PlanView = {
      mode: 'withdraw', amount: 1000, grossAmount: 1087, grossedUp: true, nodes: [], trades,
      tradableTotal: 100000, exceedsPortfolio: false, overTarget: [],
    };
    // The grossed head already carries the verb: «netti vendi 1087 €: vendi 760 €…» would say it twice.
    expect(plain(describePlan(view, band, { gross: 1087, tax: 87, net: 1000, unknownReason: null }))).toBe(
      'Per prelevare 1000 € netti vendi 1087 €: 760 € di CL2 e 327 € di NTSG; la ritenuta stimata è 87 €.',
    );
    // Not estimable: no net is promised, the verb comes back and no tax clause is printed.
    expect(plain(describePlan({ ...view, grossAmount: 1000, grossedUp: false }, band, { gross: 1000, tax: null, net: null, unknownReason: 'cost-basis' }))).toBe(
      'Per prelevare 1000 €: vendi 760 € di CL2 e 327 € di NTSG.',
    );
  });

  it('says the net will fall short when even the gross does not fit', () => {
    const view: PlanView = {
      mode: 'withdraw',
      amount: 1000,
      grossAmount: 1050,
      grossedUp: true,
      nodes: [{ key: 'equity', label: 'Azioni', amount: 1050, currentValue: 1050, newValue: 0, newPercentage: 0, targetPercentage: 55, children: [] }],
      trades: null,
      tradableTotal: 1050,
      exceedsPortfolio: true,
      overTarget: [],
    };
    expect(plain(describePlan(view, band, { gross: 1050, tax: 84, net: 966, unknownReason: null }))).toBe(
      'Per prelevare 1000 € netti servirebbe vendere più dei 1050 € negoziabili: il piano liquida tutto; incassi 966 € netti, dopo circa 84 € di ritenuta.',
    );
  });

  it('warns when the withdrawal exceeds what can be sold', () => {
    const view: PlanView = { mode: 'withdraw', amount: 300000, grossAmount: 203000, grossedUp: false, nodes: [], trades: null, tradableTotal: 203000, exceedsPortfolio: true, overTarget: [] };
    expect(plain(describePlan(view, band))).toBe('300.000 € superano i 203.000 € negoziabili: il piano liquida tutto.');
    expect(plain(describePlan({ ...view, amount: 0, exceedsPortfolio: false }, band))).toBe('Inserisci un importo per vedere da dove conviene prelevare.');
  });

  it('keeps the disclaimers as the tile footer, per mode and per engine', () => {
    expect(describePlanFooter('rebalance', false)).toContain('Stima indicativa, non un consiglio finanziario.');
    expect(describePlanFooter('withdraw', false)).toContain('Le tasse sulla plusvalenza non sono considerate.');
    expect(describePlanFooter('contribute', true)).toContain('non ancora comprati');
    // With leverage Ribilancia follows the class plan (2026-12-08): the band, the cap on a sale, no «saldo cassa nullo».
    expect(describePlanFooter('rebalance', true)).toContain('entro la soglia, con le vendite limitate a ciò che puoi negoziare');
    expect(describePlanFooter('rebalance', true)).toContain("l'esposizione nozionale di ogni classe");
    expect(describePlanFooter('rebalance', true)).not.toContain('saldo cassa nullo');
  });

  // 2026-12-07. A fund of several classes without leverage goes through the engine: the footer says the fund moves
  // whole and names neither a leverage nor a notional exposure. Mutation that turns it red: the leverage copy reused.
  it('says a fund of several classes moves whole, with no word on leverage, when the engine is there for it alone', () => {
    for (const mode of ['rebalance', 'contribute', 'withdraw'] as const) {
      const footer = describePlanFooter(mode, 'whole');
      expect(footer).toMatch(/un fondo che investe in più classi si (compra o si vende|compra|vende) intero/);
      expect(footer).not.toMatch(/nozionale|leva/);
      expect(footer).toContain('Stima indicativa, non un consiglio finanziario.');
    }
    // The engine also buys an instrument created and never bought (the Consulente's): a purchase says so, a sale cannot.
    expect(describePlanFooter('rebalance', 'whole')).toContain('sugli strumenti che detieni o non ancora comprati');
    expect(describePlanFooter('contribute', 'whole')).toContain('sugli strumenti che detieni o non ancora comprati');
    expect(describePlanFooter('withdraw', 'whole')).not.toContain('non ancora comprati');
    // The amounts are the class plan's (2026-12-07): a purchase no sale pays for stays a purchase, so no «saldo cassa nullo».
    expect(describePlanFooter('rebalance', 'whole')).toContain('con le vendite limitate a ciò che puoi negoziare');
    expect(describePlanFooter('rebalance', 'whole')).not.toContain('saldo cassa nullo');
    expect(describePlanFooter('rebalance', 'whole', true)).toContain('La ritenuta è stimata sulla plusvalenza della quota venduta');
    expect(describePlanFooter('withdraw', 'whole')).toContain('Le tasse sulla plusvalenza non sono considerate.');
  });

  it('reads the orders of a plan without leverage with no word on it, and says when no order helps', () => {
    const trades = [
      { assetId: 'a', ticker: 'VWCE', displayTicker: 'VWCE', name: 'Vanguard All-World', amount: -50000 },
      { assetId: 'b', ticker: 'MIX', displayTicker: 'MIX', name: 'Fondo 60/40', amount: 50000 },
    ];
    expect(plain(describePlan({ mode: 'rebalance', moves: [], trades, resultingLeverageRatio: null }, band))).toBe(
      'Per rientrare nella soglia: vendi 50.000 € di VWCE e compra 50.000 € di MIX.',
    );
    expect(plain(describePlan({ mode: 'rebalance', moves: [], trades: [], resultingLeverageRatio: null }, band))).toBe(
      'Nessuna operazione sugli strumenti che puoi negoziare avvicina le classi al target.',
    );
  });

  it('swaps the tax disclaimer for the method once the figure is printed', () => {
    // The two must never coexist: a footer disclaiming a tax the reading just quoted contradicts
    // its own tile.
    const withEstimate = describePlanFooter('rebalance', false, true);
    expect(withEstimate).not.toContain('Le tasse sulla plusvalenza non sono considerate.');
    expect(withEstimate).toContain('La ritenuta è stimata sulla plusvalenza della quota venduta');
    expect(describePlanFooter('withdraw', false, true)).toContain('minusvalenze pregresse');
  });

  it('follows the same tax rule under leverage, whose sells are now priced too', () => {
    for (const mode of ['rebalance', 'withdraw'] as const) {
      expect(describePlanFooter(mode, true, true)).toContain('La ritenuta è stimata sulla plusvalenza della quota venduta');
      expect(describePlanFooter(mode, true, true)).not.toContain('Le tasse sulla plusvalenza non sono considerate.');
      expect(describePlanFooter(mode, true, false)).toContain('Le tasse sulla plusvalenza non sono considerate.');
    }
  });

  describe('the sale tax clause', () => {
    const sells: PlanView = {
      mode: 'rebalance',
      moves: [move()],
      trades: null,
      resultingLeverageRatio: null,
    };

    it('names the net and the withholding after the plan, inside the full stop', () => {
      expect(plain(describePlan(sells, band, { gross: 8085, tax: 997, net: 7088, unknownReason: null }))).toBe(
        'Per rientrare nella soglia: vendi 8085 € di azioni, una sola operazione; incassi 7088 € netti, dopo circa 997 € di ritenuta.',
      );
    });

    it('says there is no withholding rather than printing a zero', () => {
      expect(plain(describePlan(sells, band, { gross: 8085, tax: 0, net: 8085, unknownReason: null }))).toContain(
        '; nessuna ritenuta, le posizioni da vendere non sono in guadagno.',
      );
    });

    it('drops the clause when the tax cannot be estimated, and never softens it', () => {
      const unknown = plain(describePlan(sells, band, { gross: 8085, tax: null, net: null, unknownReason: 'rate' }));
      expect(unknown).toBe('Per rientrare nella soglia: vendi 8085 € di azioni, una sola operazione.');
      expect(unknown).not.toContain('ritenuta');
    });

    it('never carries the clause on a contribution — a contribution sells nothing', () => {
      const contribute: PlanView = {
        mode: 'contribute',
        amount: 1000,
        nodes: [{ key: 'bonds', label: 'Obbligazioni', amount: 1000, currentValue: 53165, newValue: 54165, newPercentage: 24.2, targetPercentage: 25, children: [] }],
        trades: null,
        overTarget: [],
      };
      expect(plain(describePlan(contribute, band, { gross: 8085, tax: 997, net: 7088, unknownReason: null }))).not.toContain('ritenuta');
    });
  });
});

describe('describeClasses', () => {
  const band = { type: 'fixed', pp: 2 } as const;

  it('names the largest euro gap and the classes in line', () => {
    expect(plain(describeClasses(ALL_GAPS, band))).toBe(
      'Il gap più grande in euro è Azioni, 8085 € sopra il target; Liquidità, Materie Prime e Criptovalute sono in linea.',
    );
  });

  it('reads a class under target, and a single in-line class', () => {
    const under = [BONDS_UNDER, gap({ differencePp: 1.2, differenceValue: 2900 , action: 'OK' }), CASH_OK];
    expect(plain(describeClasses(under, band))).toBe(
      'Il gap più grande in euro è Obbligazioni, 8085 € sotto il target; Azioni e Liquidità sono in linea.',
    );
  });

  it('when everything is in line, counts the classes and names the farthest', () => {
    const inLine = [gap({ differencePp: 1.2, differenceValue: 2900, action: 'OK' }), CASH_OK, COMMODITY_OK, CRYPTO_OK, gap({ assetClass: 'bonds', label: 'Obbligazioni', differencePp: -1.4, differenceValue: -3400, action: 'OK' })];
    expect(plain(describeClasses(inLine, band))).toBe(
      'Tutte e cinque le classi sono entro la soglia del ±2%; la più lontana è Obbligazioni, 1,4 pp sotto il target.',
    );
  });

  it('is null without classes', () => {
    expect(describeClasses([], band)).toBeNull();
  });
});

describe('describeExposure', () => {
  const highlights = {
    topHolding: { name: 'Apple', pct: 4.1, sourceCount: 3 },
    topSector: { label: 'Tecnologia', pct: 24.3 },
    topIssuer: { family: 'iShares', pct: 61 },
  };

  it('names the heaviest holding, the first sector and the biggest issuer, each on its own base', () => {
    expect(plain(describeExposure(highlights))).toBe(
      "Il titolo più pesante è Apple (4,1% dell'azionario nozionale, in 3 strumenti); il primo settore è Tecnologia (24,3%) e iShares emette il 61,0% degli strumenti quotati.",
    );
  });

  it('drops what is missing and is null with nothing', () => {
    expect(plain(describeExposure({ topHolding: { name: 'Enel', pct: 2, sourceCount: 1 }, topSector: null, topIssuer: null }))).toBe(
      "Il titolo più pesante è Enel (2,0% dell'azionario nozionale, in 1 strumento).",
    );
    expect(describeExposure({ topHolding: null, topSector: null, topIssuer: null })).toBeNull();
  });

  it('opens on the clause of the view the reader is in, keeping the other two', () => {
    expect(plain(describeExposure(highlights, 'sectors'))).toBe(
      "Il primo settore è Tecnologia (24,3%); il titolo più pesante è Apple (4,1% dell'azionario nozionale, in 3 strumenti) e iShares emette il 61,0% degli strumenti quotati.",
    );
    expect(plain(describeExposure(highlights, 'issuers'))).toBe(
      "iShares emette il 61,0% degli strumenti quotati; il titolo più pesante è Apple (4,1% dell'azionario nozionale, in 3 strumenti) e il primo settore è Tecnologia (24,3%).",
    );
  });
});

describe('describeExposureCoverage', () => {
  const bucket = (amount: number, ...instruments: string[]): ExposureBucket => ({ amount, instruments });
  /** The not-applicable bucket: euros by class of the quoted legs, plus the non-quoted instruments as one figure. */
  const notApplicable = (byClass: Record<string, number>, unquoted = 0, ...instruments: string[]): ExposureNotApplicable => ({
    amount: Object.values(byClass).reduce((sum, value) => sum + value, 0) + unquoted,
    instruments,
    byClass,
    unquoted,
  });
  const coverage = (overrides: Partial<ExposureCoverage>): ExposureCoverage => ({
    measure: 'notional',
    base: 0,
    read: bucket(0),
    unread: bucket(0),
    notApplicable: notApplicable({}),
    outOfView: bucket(0),
    named: 0,
    ...overrides,
  });
  const full = coverage({ base: 120000, read: bucket(113000, 'IWDA', 'CSPX'), unread: bucket(7000, 'Xtrackers Swap'), notApplicable: notApplicable({ commodity: 8000 }, 0, 'Oro fisico'), outOfView: bucket(40000, 'BTP'), named: 37200 });

  // The owner's finding on the mirror (2026-09-28): four figures in one row, «92.042 €» right after
  // «92.532 €», read as «almost nothing has holdings» when the first was OUTSIDE the base. Two
  // sentences now: what is in this view, then what is out of it and why.
  it('Titoli: what is in view and how much was read, then what is out of it and why', () => {
    expect(plain(describeExposureCoverage(full, 'holdings'))).toBe(
      'In questa vista: 120.000 € di azionario nozionale, letti al 94%: 7000 € (Xtrackers Swap) non hanno una composizione pubblicata; i primi dieci titoli di ogni fondo ne nominano il 31%, il resto è «Resto letto». Fuori da questa vista: 40.000 € di obbligazionario; 8000 € di materie prime, senza titoli per natura.',
    );
  });

  it('Settori: no «coprono» clause when the weights cover the sleeve, the clause when they do not', () => {
    expect(plain(describeExposureCoverage({ ...full, named: 113000 }, 'sectors'))).toBe(
      'In questa vista: 120.000 € di azionario nozionale, letti al 94%: 7000 € (Xtrackers Swap) non hanno una composizione pubblicata. Fuori da questa vista: 40.000 € di obbligazionario; 8000 € di materie prime, senza settori per natura.',
    );
    expect(plain(describeExposureCoverage({ ...full, named: 90000 }, 'sectors'))).toContain('; i settori pubblicati ne coprono il 75%, il resto è «Resto letto». Fuori');
    // Decided on the printed figures: 112.900 read and 112.500 named both print 94%, so no clause.
    expect(plain(describeExposureCoverage({ ...full, read: bucket(112900, 'IWDA'), named: 112500 }, 'holdings'))).not.toContain('nominano');
  });

  it('Emittenti: the market base, the unread named, the non-quoted out of view', () => {
    const issuers = coverage({ measure: 'market', base: 160000, read: bucket(147000, 'IWDA'), unread: bucket(13000, 'BTP Valore', 'Bitcoin'), notApplicable: notApplicable({}, 8000, 'Conto'), named: 147000 });
    expect(plain(describeExposureCoverage(issuers, 'issuers'))).toBe(
      'In questa vista: 160.000 € di strumenti quotati, letti al 92%: 13.000 € (BTP Valore e Bitcoin) non hanno un emittente letto. Fuori da questa vista: 8000 € di strumenti non quotati, senza emittente per natura.',
    );
  });

  it('says the not-applicable euros by CLASS, largest first, never by instrument', () => {
    const mixed = coverage({ base: 92532, read: bucket(92532, 'X'), named: 23000, notApplicable: notApplicable({ commodity: 30000, cash: 50000, crypto: 12042 }, 0, 'A', 'B', 'C', 'D', 'E') });
    expect(plain(describeExposureCoverage(mixed, 'holdings'))).toBe(
      'In questa vista: 92.532 € di azionario nozionale, letti tutti; i primi dieci titoli di ogni fondo ne nominano il 25%, il resto è «Resto letto». Fuori da questa vista: 92.042 € di liquidità, materie prime e criptovalute, senza titoli per natura.',
    );
    const withUnquoted = { ...mixed, notApplicable: notApplicable({ cash: 50000 }, 42042, 'A', 'Conto', 'Casa') };
    expect(plain(describeExposureCoverage(withUnquoted, 'holdings'))).toContain('Fuori da questa vista: 92.042 € di liquidità e strumenti non quotati, senza titoli per natura.');
    expect(plain(describeExposureCoverage(withUnquoted, 'holdings'))).not.toContain('Conto');
  });

  it('every clause falls at zero, and reading everything says so', () => {
    const all = coverage({ base: 50000, read: bucket(50000, 'IWDA'), named: 50000 });
    expect(plain(describeExposureCoverage(all, 'holdings'))).toBe('In questa vista: 50.000 € di azionario nozionale, letti tutti.');
    expect(plain(describeExposureCoverage({ ...all, named: 15000 }, 'holdings'))).toBe(
      'In questa vista: 50.000 € di azionario nozionale, letti tutti; i primi dieci titoli di ogni fondo ne nominano il 30%, il resto è «Resto letto».',
    );
    expect(plain(describeExposureCoverage({ ...all, notApplicable: notApplicable({ commodity: 8000 }, 0, 'Oro fisico') }, 'holdings'))).toBe(
      'In questa vista: 50.000 € di azionario nozionale, letti tutti. Fuori da questa vista: 8000 € di materie prime, senza titoli per natura.',
    );
    expect(plain(describeExposureCoverage({ ...all, outOfView: bucket(40000, 'BTP') }, 'holdings'))).toBe(
      'In questa vista: 50.000 € di azionario nozionale, letti tutti. Fuori da questa vista: 40.000 € di obbligazionario.',
    );
    expect(plain(describeExposureCoverage({ ...all, measure: 'market' }, 'issuers'))).toBe('In questa vista: 50.000 € di strumenti quotati, letti tutti.');
  });

  it('says when nothing is in view, and still names what is around it', () => {
    expect(plain(describeExposureCoverage(coverage({ notApplicable: notApplicable({ commodity: 8000 }, 0, 'Oro fisico'), outOfView: bucket(40000, 'BTP') }), 'holdings'))).toBe(
      'In questa vista: nessun azionario nozionale fra gli strumenti quotati. Fuori da questa vista: 40.000 € di obbligazionario; 8000 € di materie prime, senza titoli per natura.',
    );
    expect(plain(describeExposureCoverage(coverage({ measure: 'market', notApplicable: notApplicable({}, 8000, 'Conto') }), 'issuers'))).toBe(
      'In questa vista: nessuno strumento quotato. Fuori da questa vista: 8000 € di strumenti non quotati, senza emittente per natura.',
    );
    expect(plain(describeExposureCoverage(coverage({}), 'sectors'))).toBe('In questa vista: nessun azionario nozionale fra gli strumenti quotati.');
  });

  it('names at most three unread instruments, «e un altro» or «e altri N» for the rest', () => {
    const many = coverage({ base: 10000, unread: bucket(10000, 'A', 'B', 'C', 'D', 'E') });
    expect(plain(describeExposureCoverage(many, 'holdings'))).toContain('(A, B, C e altri 2)');
    expect(plain(describeExposureCoverage({ ...many, unread: bucket(10000, 'A', 'B', 'C', 'D') }, 'holdings'))).toContain('(A, B, C e un altro)');
    // Nothing read at all: «letti allo 0%».
    expect(plain(describeExposureCoverage({ ...many, unread: bucket(10000, 'A') }, 'holdings'))).toBe('In questa vista: 10.000 € di azionario nozionale, letti allo 0%: 10.000 € (A) non hanno una composizione pubblicata.');
  });
});

describe('the base, the empty state, the footer and the method', () => {
  it('names the base of the percentage column per view', () => {
    expect(describeExposureBase('holdings')).toBe("% dell'azionario nozionale");
    expect(describeExposureBase('sectors')).toBe("% dell'azionario nozionale");
    expect(describeExposureBase('issuers')).toBe('% degli strumenti quotati');
  });

  it('has an empty state, a footer dated on the OLDEST answer used, and a method', () => {
    expect(describeExposureEmpty()).toBe('Nessuno strumento quotato nel portafoglio di Allocazione.');
    expect(describeExposureFooter('2026-09-03T06:15:00.000Z')).toBe('Composizioni lette da Yahoo Finance, la più vecchia del 3 settembre.');
    expect(describeExposureFooter(null)).toBe('Composizioni lette da Yahoo Finance.');
    expect(describeExposureFooter('not a date')).toBe('Composizioni lette da Yahoo Finance.');
    expect(describeExposureMethod()).toHaveLength(3);
    expect(describeExposureMethod()[0]).toContain('nozionale');
    expect(describeExposureMethod(['NTSG.MI'])[3]).toContain('NTSG.MI');
  });
});

describe('describePension', () => {
  const base = {
    fundCount: 1,
    fundValue: 42000,
    fundSlices: [
      { assetClass: 'bonds', label: 'Obbligazioni', value: 29400, percentage: 70 },
      { assetClass: 'equity', label: 'Azioni', value: 12600, percentage: 30 },
    ],
    combinedTotal: 425000,
    combinedSlices: [
      { assetClass: 'realestate', label: 'Immobili', value: 180000, percentage: 42.4 },
      { assetClass: 'equity', label: 'Azioni', value: 142835, percentage: 33.6 },
      { assetClass: 'bonds', label: 'Obbligazioni', value: 53165, percentage: 12.5 },
    ],
    hasExcluded: true,
    allFrozen: true,
  };

  it('reads the fund mix, its role and the whole-wealth mix', () => {
    expect(plain(describePension(base))).toBe(
      'Il fondo pensione (42.000 €) è per il 70% obbligazioni e il 30% azioni ed è già dentro il totale allocato come non negoziabile; sull\'intero patrimonio (425.000 €, esclusi compresi) gli immobili pesano il 42,4% e le azioni il 33,6%.',
    );
  });

  it('handles two funds, one excluded from the allocation, and no excluded wealth', () => {
    expect(plain(describePension({ ...base, fundCount: 2, allFrozen: false, hasExcluded: false }))).toBe(
      'I 2 fondi pensione (42.000 €) sono per il 70% obbligazioni e il 30% azioni, ma non tutti dentro il totale allocato; sull\'intero patrimonio (425.000 €) gli immobili pesano il 42,4% e le azioni il 33,6%.',
    );
  });
});

describe('describePensionAside', () => {
  it('names the funds, their value and the role', () => {
    expect(flat(describePensionAside({ fundNames: ['Cometa'], fundValue: 42000, allFrozen: true }))).toBe('Cometa · 42.000 € · non negoziabile');
    expect(flat(describePensionAside({ fundNames: ['Cometa', 'Fonte'], fundValue: 60000, allFrozen: false }))).toBe('Cometa, Fonte · 60.000 €');
    expect(flat(describePensionAside({ fundNames: [], fundValue: 100, allFrozen: true }))).toBe('Fondo pensione · 100 € · non negoziabile');
  });
});

// A class below zero (2026-10-17): its debts outweigh its assets, and the row says so.
describe('describeNegativeClassNote', () => {
  it('names the figure and the cause by class', () => {
    // Four-digit amounts print ungrouped in it-IT (AGENTS.md § Italian Localization); Intl's no-break space read as a space.
    const spaced = (note: string) => note.replace(/[  ]/g, ' ');
    expect(spaced(describeNegativeClassNote('cash', -3000))).toBe('−3000 €: i prestiti superano i conti');
    expect(spaced(describeNegativeClassNote('realestate', -12500.4))).toBe('−12.500 €: i mutui superano gli immobili');
    expect(spaced(describeNegativeClassNote('equity', -10))).toBe('−10 €: i debiti superano gli asset della classe');
  });
});

describe('describeFrozen / describeExcluded', () => {
  it('explain the two roles in the Dettaglio', () => {
    expect(plain(describeFrozen(holdings(1, 42000)))).toBe(
      '1 asset, 42.000 €: contano nel totale e nelle percentuali, ma nessun piano li muove; il ruolo si cambia in Patrimonio.',
    );
    expect(plain(describeExcluded(holdings(2, 200000)))).toBe(
      '2 asset, 200.000 €: nel patrimonio, fuori da ogni calcolo di questa pagina; per questo il totale allocato è più basso del patrimonio netto.',
    );
  });
});

// ─── The phone's cut (2026-10-15, the composition of the page) ────────────────
// Seen red one at a time: `leadLength` left `undefined` (no cut: `rest` empty with a next-money
// clause); the joiner put back to «; » (the lead no longer ends on «.»). On 2026-12-23:
// the count from FOUR targets (`orphans.length > 3`: three were named past the line's length and
// two figures); the cut only with a leverage or a next money (an unreachable target alone came
// back under the title); `bindingLine` dropped (the whole paragraph came back).

const orphan = (label: string, targetPercentage: number): OrphanedTarget => ({ assetClass: 'realestate', label, targetPercentage, excludedValue: 180000 });
const HOUSE = orphan('Immobili → Prima casa', 70);

describe('describeOrphansBindingLine', () => {
  it('names one target or two', () => {
    expect(plain(describeOrphansBindingLine([HOUSE]))).toBe('Target non raggiungibile: Immobili → Prima casa (70%)');
    expect(plain(describeOrphansBindingLine([orphan('A', 5), orphan('B', 10)]))).toBe('Target non raggiungibili: A (5%) e B (10%)');
  });

  it('counts three or more, and names that would pass the length of the line', () => {
    const counted = '3 target non raggiungibili: valore tutto in asset esclusi';
    expect(plain(describeOrphansBindingLine([orphan('A', 5), orphan('B', 10), orphan('C', 15)]))).toBe(counted);
    expect(plain(describeOrphansBindingLine([orphan('X'.repeat(80), 5)]))).toBe('1 target non raggiungibile: valore tutto in asset esclusi');
    expect(plain(describeOrphansBindingLine([orphan('X'.repeat(40), 5), orphan('Y'.repeat(40), 5)]))).toBe('2 target non raggiungibili: valore tutto in asset esclusi');
  });

  it('names up to the last character the line holds', () => {
    const room = BINDING_LINE_MAX_CHARS - 'Target non raggiungibile:  (5%)'.length;
    expect(plain(describeOrphansBindingLine([orphan('X'.repeat(room), 5)]))).toHaveLength(BINDING_LINE_MAX_CHARS);
    expect(plain(describeOrphansBindingLine([orphan('X'.repeat(room + 1), 5)]))).toMatch(/^1 target/);
  });

  it('is null with every target in reach', () => {
    expect(describeOrphansBindingLine([])).toBeNull();
  });
});

describe('buildAllocazioneVerdict — the cut (a full stop, at 1440 too)', () => {
  it('closes the first sentence on a full stop, at 1440 too, and names the rest', () => {
    const { lead, rest, restLabel } = splitVerdict(buildAllocazioneVerdict(verdictInput()));
    expect(plain(lead)).toBe('Le azioni pesano 3,3 pp più del target e le obbligazioni 3,3 pp meno.');
    expect(plain(rest)).toBe(' Con 1000 € in più compreresti 940 € di obbligazioni e 60 € di liquidità.');
    expect(restLabel).toBe('dove vanno i prossimi soldi');
  });

  it('labels the rest by what it holds: the leverage, the next money, or both', () => {
    expect(buildAllocazioneVerdict(verdictInput({ leverage: { current: 1.3, target: 1.5 }, nextMoney: null })).restLabel).toBe('la leva');
    expect(buildAllocazioneVerdict(verdictInput({ leverage: { current: 1.3, target: 1.5 } })).restLabel).toBe('la leva e i prossimi soldi');
    expect(plain(splitVerdict(buildAllocazioneVerdict(verdictInput({ leverage: { current: 1.3, target: 1.5 } }))).rest)).toBe(
      ' La leva è 1,30× contro un target di 1,50×. Con 1000 € in più compreresti 940 € di obbligazioni e 60 € di liquidità.',
    );
  });

  it('does not cut a verdict with nothing after the first sentence, and names it for the strip that sends it away', () => {
    const verdict = buildAllocazioneVerdict(verdictInput({ nextMoney: null }));
    expect(verdict.leadLength).toBeUndefined();
    expect(verdict.restLabel).toBe('gli scarti dal target');
    expect(splitVerdict(verdict).rest).toEqual([]);
    expect(buildAllocazioneVerdict(verdictInput({ isBalanced: true, offTarget: [], nextMoney: null })).restLabel).toBe('le soglie');
  });

  it('sends an unreachable target behind «Il perché» with the next money, its line in view', () => {
    const verdict = buildAllocazioneVerdict(verdictInput({ orphans: [HOUSE] }));
    const split = splitVerdict(verdict);
    expect(plain(split.lead)).toBe('Le azioni pesano 3,3 pp più del target e le obbligazioni 3,3 pp meno.');
    expect(plain(split.rest)).toBe(
      ' Con 1000 € in più compreresti 940 € di obbligazioni e 60 € di liquidità. Il target Immobili → Prima casa (70%) non è raggiungibile: il suo valore è tutto in asset esclusi.',
    );
    expect(plain(split.bindingLine)).toBe('Target non raggiungibile: Immobili → Prima casa (70%)');
    expect(split.restLabel).toBe('dove vanno i prossimi soldi');
  });

  it('cuts for an unreachable target alone, and names it', () => {
    const one = splitVerdict(buildAllocazioneVerdict(verdictInput({ nextMoney: null, orphans: [HOUSE] })));
    expect(plain(one.rest)).toContain('non è raggiungibile');
    expect(one.restLabel).toBe('il target non raggiungibile');
    expect(buildAllocazioneVerdict(verdictInput({ nextMoney: null, orphans: [HOUSE, orphan('Box', 5)] })).restLabel).toBe('i target non raggiungibili');
  });

  it('respects the closed contract with the page\'s own strip, and leaves the title alone when the strip repeats the drift', () => {
    const balanced = { isBalanced: true, offTarget: [] };
    const many = [EQUITY_OVER, BONDS_UNDER, gap({ assetClass: 'trendFollowing', label: 'Trend Following', differencePp: -9.1 }), gap({ assetClass: 'commodity', label: 'Materie Prime', differencePp: 4.4 }), gap({ assetClass: 'crypto', label: 'Criptovalute', differencePp: 5.5 })];
    const cases: Array<Partial<AllocazioneVerdictInput>> = [
      {},
      { nextMoney: null },
      { offTarget: [EQUITY_OVER] },
      { offTarget: [EQUITY_OVER], nextMoney: null },
      { offTarget: many },
      { ...balanced },
      { ...balanced, nextMoney: null },
      { leverage: { current: 1.3, target: 1.5 } },
      { orphans: [HOUSE] },
      { ...balanced, nextMoney: null, orphans: [HOUSE, orphan('A', 5), orphan('B', 5)] },
    ];
    for (const overrides of cases) {
      const input = verdictInput(overrides);
      const strip = selectAllocazioneStrip({ balance: { misallocationPct: input.isBalanced ? 0 : 3.5 }, gaps: input.offTarget });
      const closed = composeClosedVerdict(buildAllocazioneVerdict(input), strip);
      expect(closedVerdictViolations(closed, strip), JSON.stringify(overrides)).toEqual([]);
    }

    const alone = verdictInput({ offTarget: [EQUITY_OVER] });
    const strip = selectAllocazioneStrip({ balance: { misallocationPct: 3.3 }, gaps: alone.offTarget });
    expect(composeClosedVerdict(buildAllocazioneVerdict(alone), strip).leadLength).toBe(0);

    // The button names the sentence the strip sent away first. Seen red on 2026-12-24 with the label dropped.
    expect(composeClosedVerdict(buildAllocazioneVerdict(alone), strip).restLabel).toBe('gli scarti dal target e i prossimi soldi');
    const inBand = verdictInput({ ...balanced, nextMoney: null });
    const quiet = selectAllocazioneStrip({ balance: { misallocationPct: 0 }, gaps: [] });
    expect(composeClosedVerdict(buildAllocazioneVerdict(inBand), quiet)).toMatchObject({ leadLength: 0, restLabel: 'le soglie' });
    expect(buildAllocazioneVerdict(verdictInput({ leverage: { current: 1.3, target: 1.5 }, orphans: [HOUSE, orphan('A', 5)] })).titleOnlyRestLabel).toBe(
      'gli scarti dal target, la leva, i prossimi soldi e i target non raggiungibili',
    );

    // Two classes alone are always off by the same points: the cell names the first, the sentence the second.
    const pair = buildAllocazioneVerdict(verdictInput());
    expect(composeClosedVerdict(pair, selectAllocazioneStrip({ balance: { misallocationPct: 3.3 }, gaps: [EQUITY_OVER, BONDS_UNDER] }))).toBe(pair);
  });
});

// ─── The closed rows' words (2026-10-16, in the retirement of the composition) ───────────────────

describe('the closed rows\' asides — words, never a figure', () => {
  it('names the four rows without a digit', () => {
    expect(ALLOCAZIONE_CLOSED_ASIDES).toEqual({
      [ALLOCAZIONE_SECTION_IDS.perClasse]: 'corrente, target e gap',
      [ALLOCAZIONE_SECTION_IDS.piano]: 'Ribilancia, Versa o Preleva',
      [ALLOCAZIONE_SECTION_IDS.esposizione]: 'titoli, settori, emittenti',
      [ALLOCAZIONE_SECTION_IDS.previdenza]: 'il fondo nel mix',
    });
    for (const aside of Object.values(ALLOCAZIONE_CLOSED_ASIDES)) expect(aside).not.toMatch(/\d/);
  });
});

// ─── The closed rows' answers (landscape index, 2026-10-16) ──────────────────

/**
 * Each closed row's answer: one figure the strip, THE tile and the verdict's first sentence do not
 * print, or null where the row keeps its scope. Read as the index lays it out (segments trimmed,
 * one gap between them). Falsified on 2026-10-16, one at a time: the in-line null of Per classe
 * went red with the `every(OK)` branch dropped; the long-label null with the `ANSWER_MAX_CHARS`
 * guard removed; the Piano's Versa null with the `mode !== 'rebalance'` check dropped; the
 * frozen-sell count with `isPlanOperation` counting every move (the reading's «due operazioni»
 * went red with it too).
 */
describe('describeAllocazioneClosedAnswers', () => {
  const answerText = (answer: Narrative | null | undefined) => (answer ? flat(answer.map((segment) => segment.text.trim()).join(' ')) : null);
  const move = (overrides: Partial<RebalanceMove> = {}): RebalanceMove => ({
    assetClass: 'realestate',
    label: 'Immobili',
    action: 'VENDI' as const,
    amount: 20000,
    requestedAmount: 20000,
    limitedByFrozen: false,
    differencePp: 4,
    currentPercentage: 44,
    targetPercentage: 40,
    children: [],
    ...overrides,
  });
  const rebalance = (moves: RebalanceMove[]): PlanView => ({ mode: 'rebalance', moves, trades: null, resultingLeverageRatio: null });
  const pension = {
    fundCount: 1,
    fundValue: 12000,
    fundSlices: [{ assetClass: 'equity', label: 'Azioni', value: 12000, percentage: 100 }],
    combinedTotal: 312000,
    combinedSlices: [{ assetClass: 'realestate', label: 'Immobili', value: 250000, percentage: 80.1 }],
    hasExcluded: false,
    allFrozen: true,
  };
  const gaps = [
    gap({ assetClass: 'realestate', label: 'Immobili', differenceValue: 250000, action: 'VENDI' }),
    gap({ assetClass: 'equity', label: 'Azioni', differenceValue: -150000, action: 'COMPRA' }),
    gap({ assetClass: 'cash', label: 'Liquidità', differenceValue: 800, action: 'OK' }),
  ];
  const fourMoves = rebalance([
    move(),
    move({ assetClass: 'cash', label: 'Liquidità', amount: 5000, requestedAmount: 5000 }),
    move({ assetClass: 'equity', label: 'Azioni', action: 'COMPRA', amount: 15000, requestedAmount: 15000 }),
    move({ assetClass: 'bonds', label: 'Obbligazioni', action: 'COMPRA', amount: 10000, requestedAmount: 10000 }),
  ]);
  const input = { gaps, planView: fourMoves, pension };
  const answers = describeAllocazioneClosedAnswers(input);

  it('answers every row, Esposizione never', () => {
    expect(answerText(answers[ALLOCAZIONE_SECTION_IDS.perClasse])).toBe('Immobili +250.000 €');
    expect(answerText(answers[ALLOCAZIONE_SECTION_IDS.piano])).toBe('quattro operazioni');
    expect(answerText(answers[ALLOCAZIONE_SECTION_IDS.previdenza])).toBe('Azioni 100%');
    expect(answers[ALLOCAZIONE_SECTION_IDS.esposizione]).toBeNull();
  });

  it('fits in 22 characters; one uncoloured figure, none in the Piano (its count is a word)', () => {
    for (const id of [ALLOCAZIONE_SECTION_IDS.perClasse, ALLOCAZIONE_SECTION_IDS.piano, ALLOCAZIONE_SECTION_IDS.previdenza]) {
      expect(answerText(answers[id])!.length).toBeLessThanOrEqual(22);
    }
    for (const id of [ALLOCAZIONE_SECTION_IDS.perClasse, ALLOCAZIONE_SECTION_IDS.previdenza]) {
      const figures = answers[id]!.filter((segment) => segment.mono);
      expect(figures).toHaveLength(1);
      // A drift and a share are neither a gain nor a loss.
      expect(figures[0].sign).toBeUndefined();
    }
    expect(answers[ALLOCAZIONE_SECTION_IDS.piano]!.some((segment) => segment.mono)).toBe(false);
  });

  it('Per classe: a class short of its target with the minus, null when every class is in line or the label is too long', () => {
    const short = describeAllocazioneClosedAnswers({ ...input, gaps: [gap({ label: 'Azioni', differenceValue: -90000, action: 'COMPRA' })] });
    expect(answerText(short[ALLOCAZIONE_SECTION_IDS.perClasse])).toBe('Azioni −90.000 €');
    const inLine = describeAllocazioneClosedAnswers({ ...input, gaps: [gap({ differenceValue: 800, action: 'OK' }), gap({ assetClass: 'bonds', label: 'Obbligazioni', differenceValue: -800, action: 'OK' })] });
    expect(inLine[ALLOCAZIONE_SECTION_IDS.perClasse]).toBeNull();
    const long = describeAllocazioneClosedAnswers({ ...input, gaps: [gap({ assetClass: 'trendFollowing', label: 'Trend Following', differenceValue: 12000, action: 'VENDI' })] });
    expect(long[ALLOCAZIONE_SECTION_IDS.perClasse]).toBeNull();
    expect(describeAllocazioneClosedAnswers({ ...input, gaps: [] })[ALLOCAZIONE_SECTION_IDS.perClasse]).toBeNull();
  });

  it('Piano: one operation, none, a frozen sell not counted; null outside Ribilancia and on the leverage engine', () => {
    expect(answerText(describeAllocazioneClosedAnswers({ ...input, planView: rebalance([move()]) })[ALLOCAZIONE_SECTION_IDS.piano])).toBe('una sola operazione');
    expect(answerText(describeAllocazioneClosedAnswers({ ...input, planView: rebalance([]) })[ALLOCAZIONE_SECTION_IDS.piano])).toBe('nessuna operazione');
    const frozen = rebalance([
      move({ amount: 0, requestedAmount: 3000, limitedByFrozen: true }),
      move({ assetClass: 'cash', label: 'Liquidità', amount: 2000, requestedAmount: 8000, limitedByFrozen: true }),
      move({ assetClass: 'equity', label: 'Azioni', action: 'COMPRA', amount: 11000, requestedAmount: 11000 }),
    ]);
    expect(answerText(describeAllocazioneClosedAnswers({ ...input, planView: frozen })[ALLOCAZIONE_SECTION_IDS.piano])).toBe('due operazioni');
    // The reading counts the same moves.
    expect(plain(describePlan(frozen, { type: 'fixed', pp: 2 }))).toContain('due operazioni');
    const allFrozen = rebalance([move({ amount: 0, requestedAmount: 3000, limitedByFrozen: true })]);
    expect(describeAllocazioneClosedAnswers({ ...input, planView: allFrozen })[ALLOCAZIONE_SECTION_IDS.piano]).toBeNull();
    const contribute: PlanView = { mode: 'contribute', amount: 1000, nodes: [], trades: null, overTarget: [] };
    expect(describeAllocazioneClosedAnswers({ ...input, planView: contribute })[ALLOCAZIONE_SECTION_IDS.piano]).toBeNull();
    const withdraw: PlanView = { mode: 'withdraw', amount: 1000, grossAmount: 1000, grossedUp: false, nodes: [], trades: null, tradableTotal: 50000, exceedsPortfolio: false, overTarget: [] };
    expect(describeAllocazioneClosedAnswers({ ...input, planView: withdraw })[ALLOCAZIONE_SECTION_IDS.piano]).toBeNull();
    const leveraged: PlanView = { ...fourMoves, trades: [] } as PlanView;
    expect(describeAllocazioneClosedAnswers({ ...input, planView: leveraged })[ALLOCAZIONE_SECTION_IDS.piano]).toBeNull();
    expect(describeAllocazioneClosedAnswers({ ...input, planView: null })[ALLOCAZIONE_SECTION_IDS.piano]).toBeNull();
  });

  it('Previdenza: the largest slice of the funds\' mix to the unit, null without funds or a mix', () => {
    const mixed = { ...pension, fundSlices: [{ assetClass: 'bonds', label: 'Obbligazioni', value: 8400, percentage: 70.4 }, { assetClass: 'equity', label: 'Azioni', value: 3600, percentage: 29.6 }] };
    expect(answerText(describeAllocazioneClosedAnswers({ ...input, pension: mixed })[ALLOCAZIONE_SECTION_IDS.previdenza])).toBe('Obbligazioni 70%');
    expect(describeAllocazioneClosedAnswers({ ...input, pension: { ...pension, fundSlices: [] } })[ALLOCAZIONE_SECTION_IDS.previdenza]).toBeNull();
    expect(describeAllocazioneClosedAnswers({ ...input, pension: null })[ALLOCAZIONE_SECTION_IDS.previdenza]).toBeNull();
  });
});

// The line above the Piano's moves while an accumulation plan is active.
describe('describePacOverlap', () => {
  const pac = { monthTotalEur: 2500, instrumentCount: 5, monthLabel: 'ottobre', allClosed: false };

  it('says what the plan buys this month and that this plan does not count it', () => {
    expect(plain(describePacOverlap(pac))).toBe('Il piano di accumulo compra questo mese 2500 € in 5 strumenti; questo piano non ne tiene conto.');
    expect(plain(describePacOverlap({ ...pac, instrumentCount: 1 }))).toBe('Il piano di accumulo compra questo mese 2500 € in 1 strumento; questo piano non ne tiene conto.');
  });

  it('names the instrument the plan buys in place of one this Piano proposes', () => {
    expect(plain(describePacOverlap(pac, [{ replaced: 'ETF-B', buying: 'ETF-A' }]))).toBe(
      'Il piano di accumulo compra questo mese 2500 € in 5 strumenti; questo piano non ne tiene conto. Il piano di accumulo compra ETF-A al posto di ETF-B.',
    );
    expect(plain(describePacOverlap(pac, [{ replaced: 'ETF-B', buying: 'ETF-A' }, { replaced: 'AAA', buying: 'BBB' }]))).toContain('compra ETF-A al posto di ETF-B e BBB al posto di AAA.');
  });

  it('still says it when the month\'s installment is closed', () => {
    expect(plain(describePacOverlap({ ...pac, allClosed: true }))).toBe('La rata di ottobre del piano di accumulo è chiusa, ma questo piano non ne tiene conto.');
  });
});
