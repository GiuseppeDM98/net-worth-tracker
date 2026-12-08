/**
 * The Consulente's instruments against the assets (lib/utils/allocationAdviceHandoff.ts, owner
 * 2026-11-12): what a plan can buy now, what to create prefilled, what has no instrument, what a plan
 * cannot buy — the names the operating plan's facts read. The seed toward the proposal and the
 * month-1 sales of a kept instrument went with the editor's hand-off (2026-11-20).
 *
 * Mutations that turn it red: `findAssetByIsin` dropped from the chain, or the `alreadyHeld`
 * fallback restored when the sub-target names an instrument.
 */

import { describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/firebase/config', () => ({ db: {}, auth: { currentUser: null } }));
vi.mock('@/lib/utils/authFetch', () => ({ authenticatedFetch: vi.fn() }));
vi.mock('@/lib/services/dashboardOverviewInvalidation', () => ({ invalidateDashboardOverviewSummary: vi.fn() }));
vi.mock('firebase/firestore', () => ({ doc: vi.fn(), getDoc: vi.fn(), setDoc: vi.fn(), deleteField: vi.fn() }));
import type { Asset, AssetAllocationTarget } from '@/types/assets';
import type { AllocationAdviceProposal, InstrumentCandidates } from '@/lib/utils/allocationAdviceProposal';
import { planConsulenteHandoff } from '@/lib/utils/allocationAdviceHandoff';

function makeAsset(id: string, overrides: Partial<Asset> = {}): Asset {
  return {
    id,
    userId: 'u1',
    ticker: '',
    name: id,
    type: 'etf',
    assetClass: 'equity',
    currency: 'EUR',
    quantity: 1,
    currentPrice: 100,
    lastPriceUpdate: new Date(0),
    createdAt: new Date(0),
    updatedAt: new Date(0),
    ...overrides,
  };
}


function proposal(classes: AllocationAdviceProposal['classes']): AllocationAdviceProposal {
  return { summary: 'S.', classes, assetRoles: [], goals: [], reviewByIso: '2028-01-01', reviewReason: '', risks: [] };
}
const cls = (assetClass: AllocationAdviceProposal['classes'][number]['assetClass'], targetPercentage: number,
  subTargets: AllocationAdviceProposal['classes'][number]['subTargets'] = []) => ({ assetClass, targetPercentage, rationale: '', subTargets });
const candidate = (name: string, extra: Record<string, unknown> = {}) => ({ name, exchange: 'Borsa Italiana', note: '', ...extra });

// ── planConsulenteHandoff ──────────────────────────────────────────────────────────────────
describe('planConsulenteHandoff', () => {
  const home = makeAsset('casa', { type: 'realestate', assetClass: 'realestate', currentPrice: 200000 });
  const loan = makeAsset('prestito', { name: 'Prestito fenicottero', type: 'loan', assetClass: 'realestate', financedAssetId: 'casa', currentPrice: 50000 });
  const ornitorinco = makeAsset('orni', { name: 'Ornitorinco World UCITS ETF', isin: 'IE00AAAAAAA1', quantity: 10 });
  const held = makeAsset('held', { name: 'Fondo già tenuto', isin: 'IE00CCCCCCC3', quantity: 5, assetClass: 'equity' });
  const kept = makeAsset('kept', { name: 'ETF da tenere', quantity: 2, assetClass: 'equity' });
  const account = makeAsset('conto', { name: 'Conto', type: 'cash', assetClass: 'cash', currentPrice: 3000 });
  const assets = [home, loan, ornitorinco, held, kept, account];

  it('matches by ISIN where the name differs, a sleeve\'s held candidate by ISIN, skips cash, names what has no instrument and what a plan cannot buy', () => {
    const p = proposal([
      cls('equity', 60, [
        { name: 'Mondo', targetPercentage: 50, instrument: 'ETF ornitorinco (IE00AAAAAAA1)' },
        { name: 'Qualità', targetPercentage: 30 },
        { name: 'Piccole', targetPercentage: 20 },
      ]),
      cls('realestate', 20, [{ name: 'Casa', targetPercentage: 100, instrument: 'Prestito fenicottero' }]),
      cls('cash', 20),
    ]);
    const candidates: InstrumentCandidates = { sleeves: [
      { assetClass: 'equity', subTarget: 'Qualità', candidates: [candidate('Altro nome', { isin: 'IE00ZZZZZZZ9' }), candidate('Nome diverso', { isin: 'IE00CCCCCCC3', alreadyHeld: true })] },
      { assetClass: 'cash', subTarget: 'Liquidità', candidates: [candidate('Conto')] },
    ] };
    const out = planConsulenteHandoff(p, candidates, ['ETF da tenere'], assets);
    expect(out.matched).toEqual([
      { assetClass: 'equity', subTarget: 'Mondo', assetId: 'orni', name: 'Ornitorinco World UCITS ETF', held: true },
      { assetClass: 'equity', subTarget: 'Qualità', assetId: 'held', name: 'Fondo già tenuto', held: true },
    ]);
    expect(out.unnamed).toEqual([{ assetClass: 'equity', subTarget: 'Piccole' }]);
    // The real-estate class is skipped whole: the loan never reaches the rows from there.
    expect(out.notBuyable).toEqual([]);
    expect(out.toCreate).toEqual([]);
    expect(out.keepAssetIds).toEqual(['orni', 'held', 'kept']);
  });

  it('a loan named in a class a plan buys is «Fuori dal piano», never a position', () => {
    const p = proposal([cls('bonds', 100, [{ name: 'Euro 1-3 anni', targetPercentage: 100, instrument: 'Prestito fenicottero' }])]);
    const out = planConsulenteHandoff(p, null, [], assets);
    expect(out.notBuyable).toEqual([{ assetClass: 'bonds', subTarget: 'Euro 1-3 anni', assetId: 'prestito', name: 'Prestito fenicottero' }]);
    expect(out.matched).toEqual([]);
  });

  it('«name (TICKER)» by ticker', () => {
    const byTicker = makeAsset('t', { name: 'ETF ornitorinco', ticker: 'ORNI.MI', quantity: 0 });
    const p = proposal([cls('equity', 100, [{ name: 'Mondo', targetPercentage: 100, instrument: 'ETF ornitorinco (ORNI)' }])]);
    expect(planConsulenteHandoff(p, null, [], [byTicker]).matched).toEqual([
      { assetClass: 'equity', subTarget: 'Mondo', assetId: 't', name: 'ETF ornitorinco', held: false },
    ]);
  });

  // Seen on a real run (2026-12-03): both held, both offered to create. Red with the chain back on the last parentheses alone.
  it('«name (TICKER, ISIN)» and «(TICKER) — ISIN non verificato» are the held ones, not new ones', () => {
    const owned = [makeAsset('feni', { name: 'Fenicottero ETC', ticker: 'FENI.MI' }), makeAsset('coin', { name: 'Moneta', ticker: 'GB00AAAAAAA5.SG' })];
    const p = proposal([cls('equity', 100, [
      { name: 'Uno', targetPercentage: 50, instrument: 'Un altro nome (FENI) — ISIN non verificato' },
      { name: 'Due', targetPercentage: 50, instrument: 'Moneta fisica (MONX, GB00AAAAAAA5)' },
    ])]);
    const out = planConsulenteHandoff(p, null, [], owned);
    expect(out.matched.map((row) => row.assetId)).toEqual(['feni', 'coin']);
    expect(out.toCreate).toEqual([]);
  });

  it('an instrument named by the review that is neither an asset nor a candidate is created from the review\'s own name and ISIN, never the held candidate', () => {
    const p = proposal([cls('equity', 100, [{ name: 'Qualità', targetPercentage: 100, instrument: 'ETF fenicottero (IE00BBBBBBB2)' }])]);
    const candidates: InstrumentCandidates = { sleeves: [
      { assetClass: 'equity', subTarget: 'Qualità', candidates: [candidate('Nome diverso', { isin: 'IE00CCCCCCC3', alreadyHeld: true })] },
    ] };
    const out = planConsulenteHandoff(p, candidates, [], assets);
    expect(out.matched).toEqual([]);
    expect(out.toCreate).toEqual([{
      assetClass: 'equity', subTarget: 'Qualità', name: 'ETF fenicottero',
      prefill: { name: 'ETF fenicottero', ticker: '', isin: 'IE00BBBBBBB2', type: 'etf', assetClass: 'equity', subCategory: 'Qualità' },
    }]);
  });

  it('a class without sub-targets reads its first sleeve; a bond named by ISIN with no ticker is a bond; a crypto is a crypto', () => {
    const p = proposal([
      cls('bonds', 50, [{ name: 'Euro', targetPercentage: 100, instrument: 'BTP ornitorinco (IT0000000001)' }]),
      cls('equity', 30),
      cls('crypto', 20, [{ name: 'Bitcoin', targetPercentage: 100 }]),
    ]);
    const candidates: InstrumentCandidates = { sleeves: [
      { assetClass: 'equity', subTarget: 'Azioni', candidates: [candidate('ETF ornitorinco globale', { isin: 'IE00DDDDDDD4', ticker: 'ORNG' })] },
      { assetClass: 'crypto', subTarget: 'Bitcoin', candidates: [candidate('ETC fenicottero', { ticker: 'FENI' })] },
    ] };
    const out = planConsulenteHandoff(p, candidates, [], []);
    expect(out.toCreate.map((row) => [row.subTarget, row.prefill])).toEqual([
      ['Euro', { name: 'BTP ornitorinco', ticker: '', isin: 'IT0000000001', type: 'bond', assetClass: 'bonds', subCategory: 'Euro' }],
      ['Azioni', { name: 'ETF ornitorinco globale', ticker: 'ORNG', isin: 'IE00DDDDDDD4', type: 'etf', assetClass: 'equity', subCategory: '' }],
      ['Bitcoin', { name: 'ETC fenicottero', ticker: 'FENI', isin: undefined, type: 'crypto', assetClass: 'crypto', subCategory: 'Bitcoin' }],
    ]);
  });
});

// ── Two instruments in one sub-target (owner, 2026-11-20, on the mirror tour of the one-click «Applica»: «BTP A (IT…) + BTP€i B
// (IT…, da comprare sul MOT)» became ONE new ETF with the whole text as its name, no ISIN, no price).
describe('planConsulenteHandoff — a sub-target naming two instruments', () => {
  const btpValore = makeAsset('btpv', { name: 'BTP Valore airone 2031', type: 'bond', assetClass: 'bonds', isin: 'IT0000000VA1', quantity: 10 });
  const sleeve = {
    assetClass: 'bonds' as const,
    subTarget: 'Bond Singoli',
    candidates: [
      candidate('BTP Valore airone 2031', { isin: 'IT0000000VA9', alreadyHeld: true }),
      candidate('BTP€i airone 2035', { isin: 'IT0000000EI1' }),
    ],
  };

  // Mutation that turns it red: the instrument text read as one.
  it('each part is its own instrument: the held one matched, the new one a bond with its ISIN', () => {
    for (const text of [
      'BTP Valore airone 2031 (IT0000000VA9) + BTP€i airone 2035 (IT0000000EI1, da comprare sul MOT)',
      'BTP Valore airone 2031; BTP€i airone 2035 (IT0000000EI1)',
    ]) {
      const plan = planConsulenteHandoff(
        proposal([cls('bonds', 30, [{ name: 'Bond Singoli', targetPercentage: 100, instrument: text }])]),
        { sleeves: [sleeve] } as unknown as InstrumentCandidates,
        [],
        [btpValore],
      );
      expect(plan.matched.map((row) => row.assetId)).toEqual(['btpv']);
      expect(plan.toCreate).toEqual([
        expect.objectContaining({ subTarget: 'Bond Singoli', name: 'BTP€i airone 2035', prefill: expect.objectContaining({ isin: 'IT0000000EI1', type: 'bond', subCategory: 'Bond Singoli' }) }),
      ]);
    }
  });

  // Mutation that turns it red: the ISIN read only when it fills the parentheses.
  it('an ISIN followed by a note inside the parentheses is still the ISIN', () => {
    const plan = planConsulenteHandoff(
      proposal([cls('bonds', 30, [{ name: 'Bond Singoli', targetPercentage: 100, instrument: 'Un BTP qualsiasi (IT0000000EI1, da comprare sul MOT)' }])]),
      { sleeves: [sleeve] } as unknown as InstrumentCandidates,
      [],
      [],
    );
    expect(plan.toCreate.map((row) => [row.name, row.prefill.isin, row.prefill.type])).toEqual([['BTP€i airone 2035', 'IT0000000EI1', 'bond']]);
  });

  // A real run (2026-12-08): the held bond came back twice, held and «da creare» as an ETF with no ISIN nor symbol.
  // Mutations that turn it red: the note kept in the instrument's name; the sleeve found by the exact name alone.
  it('a note in words — on the instrument or on the sub-target\'s name — never makes the held bond one to create', () => {
    const held = { ...btpValore, isin: 'IT0000000VA9' };
    for (const sub of [
      { name: 'Bond Singoli', targetPercentage: 100, instrument: 'BTP Valore airone 2031 (posseduto, scad. 2031)' },
      { name: 'Bond Singoli (posseduto, scad. 2031)', targetPercentage: 100, instrument: 'BTP Valore airone 2031 (posseduto, scad. 2031)' },
      { name: 'Bond Singoli (posseduto, scad. 2031)', targetPercentage: 100 },
    ]) {
      const plan = planConsulenteHandoff(proposal([cls('bonds', 30, [sub])]), { sleeves: [sleeve] } as unknown as InstrumentCandidates, [], [{ ...held, name: 'Btp Valore Gn31' }]);
      expect(plan.matched.map((row) => row.assetId)).toEqual(['btpv']);
      expect(plan.toCreate).toEqual([]);
    }
  });

  // Mutation that turns it red: a name with no code and no candidate created as an ETF.
  it('a placeholder with no ISIN, no ticker and no candidate is a sub-target without an instrument, never an ETF to create', () => {
    const plan = planConsulenteHandoff(
      proposal([cls('bonds', 30, [
        { name: 'Bond Singoli', targetPercentage: 50, instrument: 'BTP Valore airone 2031' },
        { name: 'Inflazione', targetPercentage: 50, instrument: 'BTP€i 2033-2036 da scegliere' },
      ])]),
      { sleeves: [sleeve] } as unknown as InstrumentCandidates,
      [],
      [btpValore],
    );
    expect(plan.toCreate).toEqual([]);
    expect(plan.unnamed).toEqual([{ assetClass: 'bonds', subTarget: 'Inflazione' }]);
  });
});

// ── What the user pinned on the targets (2026-11-23) wins over the report and the search ─────────
// Mutations that turned each red: the report's instrument first; the candidate's ticker over the user's;
// the held one searched by name alone; a sub-target's name read for an ISIN; the second weight lost.
describe("the user's instruments", () => {
  const equity = (subTargets: NonNullable<AssetAllocationTarget[string]['subTargets']>): AssetAllocationTarget => ({
    equity: { targetPercentage: 100, subCategoryConfig: { enabled: true, categories: Object.keys(subTargets) }, subTargets },
  });
  const specific = (...specificAssets: Array<{ name: string; targetPercentage: number; instrument?: string }>) =>
    ({ targetPercentage: 100, specificAssetsEnabled: true, specificAssets });
  const alfa = makeAsset('alfa', { name: 'Alfa SpA', ticker: 'ALFA.MI', type: 'stock', subCategory: 'Tematici', quantity: 10 });
  const orni = makeAsset('orni', { name: 'ETF ornitorinco', isin: 'IE00AAAAAAA1', quantity: 10 });
  const sleeveOf = (subTarget: string, ...candidates: ReturnType<typeof candidate>[]): InstrumentCandidates =>
    ({ sleeves: [{ assetClass: 'equity', subTarget, candidates }] });

  it("three specific assets: the held one matched, the coded one to create, the uncoded one out of the plan; the report's instrument ignored", () => {
    const p = proposal([cls('equity', 100, [{ name: 'Tematici', targetPercentage: 100, instrument: 'ETF ornitorinco (IE00AAAAAAA1)' }])]);
    const targets = equity({ Tematici: specific({ name: 'Alfa', targetPercentage: 50, instrument: 'ALFA.MI' }, { name: 'Beta', targetPercentage: 30, instrument: 'BETA' }, { name: 'Gamma', targetPercentage: 20 }) });
    const out = planConsulenteHandoff(p, null, [], [alfa, orni], targets);
    expect(out.matched).toEqual([{ assetClass: 'equity', subTarget: 'Tematici', assetId: 'alfa', name: 'Alfa SpA', held: true, wantedPct: 50 }]);
    expect(out.toCreate).toEqual([{
      assetClass: 'equity', subTarget: 'Tematici', name: 'Beta', wantedPct: 30,
      prefill: { name: 'Beta', ticker: 'BETA', type: 'stock', assetClass: 'equity', subCategory: 'Tematici', pinnedTicker: true },
    }]);
    expect(out.outOfPlan).toEqual([{ assetClass: 'equity', subTarget: 'Tematici', name: 'Gamma' }]);
    expect(out.unnamed).toEqual([]);
  });

  it("a ticker is the user's, an ISIN takes the candidate's ticker and name, a class with no candidate is named by its code", () => {
    const p = proposal([cls('equity', 100, [{ name: 'Mondo', targetPercentage: 100 }])]);
    const byTicker = planConsulenteHandoff(p, sleeveOf('Mondo', candidate('Beta UCITS', { ticker: 'beta', isin: 'IE00ZZZZZZZ9' })), [], [], equity({ Mondo: { targetPercentage: 100, instrument: 'BETA' } }));
    expect(byTicker.toCreate[0].prefill).toEqual({ name: 'Beta UCITS', ticker: 'BETA', isin: 'IE00ZZZZZZZ9', type: 'etf', assetClass: 'equity', subCategory: 'Mondo', pinnedTicker: true });
    const byIsin = planConsulenteHandoff(p, sleeveOf('Mondo', candidate('Altro', { ticker: 'ALTRO' }), candidate('Beta UCITS', { ticker: 'BETA.MI', isin: 'IE00TEST0017' })), [], [], equity({ Mondo: { targetPercentage: 100, instrument: 'IE00TEST0017' } }));
    expect(byIsin.toCreate[0].prefill).toEqual({ name: 'Beta UCITS', ticker: 'BETA.MI', isin: 'IE00TEST0017', type: 'etf', assetClass: 'equity', subCategory: 'Mondo' });
    // Seen on a real run (2026-12-03): the search copied the code as the name. Red with the candidate's name taken as it is.
    const named = planConsulenteHandoff(p, sleeveOf('Mondo', candidate('IE00TEST0017', { ticker: 'BETA', isin: 'IE00TEST0017' })), [], [], equity({ Mondo: { targetPercentage: 100, instrument: 'IE00TEST0017' } }));
    expect(named.toCreate[0].prefill).toEqual({ name: 'IE00TEST0017', ticker: 'BETA', isin: 'IE00TEST0017', type: 'etf', assetClass: 'equity', subCategory: 'Mondo', nameFromQuote: true });
    const wholeClass = planConsulenteHandoff(proposal([cls('equity', 100)]), null, [], [], { equity: { targetPercentage: 100, instrument: 'BETA' } });
    expect(wholeClass.toCreate).toEqual([{
      assetClass: 'equity', subTarget: 'Azioni', name: 'BETA',
      prefill: { name: 'BETA', ticker: 'BETA', type: 'etf', assetClass: 'equity', subCategory: '', pinnedTicker: true, nameFromQuote: true },
    }]);
  });

  // 2026-12-03. Red with the mix left out of the pinned branch, and with the level's type over it.
  it('a fund with leverage is created as a fund with its composition, also as a specific asset', () => {
    const levered = candidate('Ornitorinco 90/60', { isin: 'IE00TEST0017', ticker: 'ORNI', exposure: { equity: 90, bonds: 60 } });
    const wanted = { type: 'etf', leverageRatio: 1.5, composition: [{ assetClass: 'equity', percentage: 60, subCategory: 'Mondo' }, { assetClass: 'bonds', percentage: 40 }] };
    const p = proposal([cls('equity', 100, [{ name: 'Mondo', targetPercentage: 100 }])]);
    for (const level of [{ targetPercentage: 100, instrument: 'IE00TEST0017' }, specific({ name: 'Orni', targetPercentage: 100, instrument: 'IE00TEST0017' })]) {
      expect(planConsulenteHandoff(p, sleeveOf('Mondo', levered), [], [], equity({ Mondo: level })).toCreate[0].prefill).toMatchObject(wanted);
    }
    // An Italian ISIN with no ticker is a bond only when it carries no mix: report's instrument and user's code alike.
    const bonds = proposal([cls('bonds', 100, [{ name: 'Euro', targetPercentage: 100 }])]);
    const sleeve = (exposure?: Record<string, number>): InstrumentCandidates => ({ sleeves: [{ assetClass: 'bonds', subTarget: 'Euro', candidates: [candidate('Airone', { isin: 'IT0000000EI1', ...(exposure ? { exposure } : {}) })] }] });
    const coded: AssetAllocationTarget = { bonds: { targetPercentage: 100, subCategoryConfig: { enabled: true, categories: ['Euro'] }, subTargets: { Euro: { targetPercentage: 100, instrument: 'IT0000000EI1' } } } };
    for (const targets of [null, coded]) {
      expect(planConsulenteHandoff(bonds, sleeve({ bonds: 200 }), [], [], targets).toCreate[0].prefill).toMatchObject({ type: 'etf', leverageRatio: 2 });
      expect(planConsulenteHandoff(bonds, sleeve(), [], [], targets).toCreate[0].prefill.type).toBe('bond');
    }
  });

  it('a coded sub-category held by ISIN is matched, never created', () => {
    const p = proposal([cls('equity', 100, [{ name: 'Mondo', targetPercentage: 100 }])]);
    const out = planConsulenteHandoff(p, sleeveOf('Mondo', candidate('Nome diverso', { isin: 'IE00AAAAAAA1' })), [], [orni], equity({ Mondo: { targetPercentage: 100, instrument: 'IE00AAAAAAA1' } }));
    expect(out.matched).toEqual([{ assetClass: 'equity', subTarget: 'Mondo', assetId: 'orni', name: 'ETF ornitorinco', held: true }]);
    expect(out.toCreate).toEqual([]);
  });

  it('a level with no pin, and a sub-target whose NAME carries an ISIN, read as without the targets', () => {
    const p = proposal([
      cls('equity', 60, [{ name: 'Mondo (IE00TEST0017)', targetPercentage: 60 }, { name: 'Qualità', targetPercentage: 40, instrument: 'ETF ornitorinco' }]),
      cls('bonds', 40, [{ name: 'Euro', targetPercentage: 100, instrument: 'ETF fenicottero (IE00BBBBBBB2)' }]),
    ]);
    const before = planConsulenteHandoff(p, null, ['Alfa SpA'], [alfa, orni]);
    expect(before.unnamed).toEqual([{ assetClass: 'equity', subTarget: 'Mondo (IE00TEST0017)' }]);
    expect(before.matched).toEqual([{ assetClass: 'equity', subTarget: 'Qualità', assetId: 'orni', name: 'ETF ornitorinco', held: true }]);
    expect(planConsulenteHandoff(p, null, ['Alfa SpA'], [alfa, orni], equity({ Qualità: 50, Tematici: { targetPercentage: 50, instrument: 'BETA' } }))).toEqual(before);
  });

  it('two specific assets of one instrument: one row with the two weights; the same code twice: one to create', () => {
    const p = proposal([cls('equity', 100, [{ name: 'Tematici', targetPercentage: 100 }])]);
    const out = planConsulenteHandoff(p, null, [], [alfa], equity({ Tematici: specific(
      { name: 'Alfa', targetPercentage: 30, instrument: 'ALFA.MI' }, { name: 'Alfa privilegiate', targetPercentage: 25, instrument: 'ALFA.MI' },
      { name: 'Beta', targetPercentage: 25, instrument: 'BETA' }, { name: 'Beta bis', targetPercentage: 20, instrument: 'BETA' }) }));
    expect(out.matched.map((row) => [row.assetId, row.wantedPct])).toEqual([['alfa', 55]]);
    expect(out.toCreate.map((row) => row.name)).toEqual(['Beta']);
  });
});
