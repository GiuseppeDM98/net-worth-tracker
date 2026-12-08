/**
 * Money and exposure (lib/utils/proposalExposure.ts, 2026-12-03): a fund that invests 90 € in equities and 60 € in
 * bond futures for every 100 € counts in two classes. Invented names, round figures.
 *
 * The property that matters is the last block: a portfolio bought exactly as the proposal says reads NO gap on the
 * Allocazione page (`compareAllocations`) against the targets «Applica» writes. Mutations that turned it red: the leg
 * kept in the instrument's own class; the leverage left out of the created asset; the leg's sub-category left out.
 */
import { describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/firebase/config', () => ({ db: {}, auth: { currentUser: null } }));
vi.mock('@/lib/utils/authFetch', () => ({ authenticatedFetch: vi.fn() }));
vi.mock('@/lib/services/dashboardOverviewInvalidation', () => ({ invalidateDashboardOverviewSummary: vi.fn() }));
vi.mock('firebase/firestore', () => ({ doc: vi.fn(), getDoc: vi.fn(), setDoc: vi.fn(), deleteField: vi.fn() }));

import type { Asset, AssetAllocationTarget } from '@/types/assets';
import type { AllocationAdviceProposal, InstrumentCandidates } from '@/lib/utils/allocationAdviceProposal';
import { instrumentCandidateSchema } from '@/lib/utils/allocationAdviceProposal';
import { buildTargetsFromProposal } from '@/lib/utils/allocationAdviceApply';
import { planConsulenteHandoff } from '@/lib/utils/allocationAdviceHandoff';
import { compareAllocations } from '@/lib/services/assetAllocationService';
import { describeAppliedExposure, describeAppliedLegNames, describeExposure } from '@/lib/utils/allocationAdviceNarrative';
import { buildAppliedTargets, computeProposalExposure, exposureToAssetFields, findAppliedTargetsObstacle, fundLegName, planAppliedTargets, planLegNames, usableExposure } from '@/lib/utils/proposalExposure';

const asset = (id: string, overrides: Partial<Asset> = {}): Asset => ({
  id, userId: 'u1', ticker: '', name: id, type: 'etf', assetClass: 'equity', currency: 'EUR', quantity: 1, currentPrice: 1,
  lastPriceUpdate: new Date(0), createdAt: new Date(0), updatedAt: new Date(0), ...overrides,
});
type Cls = AllocationAdviceProposal['classes'][number];
const cls = (assetClass: Cls['assetClass'], targetPercentage: number, subTargets: Array<[string, number, string?]> = []): Cls => ({
  assetClass, targetPercentage, rationale: '', subTargets: subTargets.map(([name, pct, instrument]) => ({ name, targetPercentage: pct, ...(instrument ? { instrument } : {}) })),
});
const proposalOf = (...classes: Cls[]): AllocationAdviceProposal => ({ summary: 'S.', classes, assetRoles: [], goals: [], reviewByIso: '2028-01-01', reviewReason: '', risks: [] });
const LEVERED = { name: 'ETF ornitorinco 90/60', isin: 'IE00TEST0017', ticker: 'ORNI', exchange: 'XMIL', note: '', exposure: { equity: 90, bonds: 60 } };
const candidates = (extra: Record<string, unknown> = {}): InstrumentCandidates => ({ sleeves: [{ assetClass: 'equity', subTarget: 'Efficiente', candidates: [{ ...LEVERED, ...extra }] }] });

const PROPOSAL = proposalOf(
  { ...cls('cash', 0), fixedAmount: 10000 },
  cls('equity', 60, [['Mondo', 80, 'ETF mondo'], ['Efficiente', 20, 'ETF ornitorinco 90/60 (IE00TEST0017)']]),
  cls('bonds', 30, [['Breve', 100, 'ETF breve']]),
  cls('commodity', 10),
);
const PLAIN = { candidates: null, assets: [], userTargets: null };
const SOURCES = { candidates: candidates(), assets: [], userTargets: null };

describe('usableExposure and the asset form’s fields', () => {
  it('keeps a mix that says something, drops a plain one, one below 100 and an empty one', () => {
    expect(usableExposure({ equity: 90, bonds: 60 }, 'equity')).toEqual({ equity: 90, bonds: 60 });
    expect(usableExposure({ equity: 200 }, 'equity')).toEqual({ equity: 200 });
    expect(usableExposure({ equity: 60, bonds: 40 }, 'equity')).toEqual({ equity: 60, bonds: 40 });
    for (const mix of [undefined, {}, { equity: 100 }, { equity: 60, bonds: 20 }, { equity: 0 }]) expect(usableExposure(mix, 'equity')).toBeNull();
  });

  it('90/60 is 60/40 with leverage 1,5; a 2× keeps no composition; thirds still sum to 100', () => {
    expect(exposureToAssetFields({ equity: 90, bonds: 60 }, 'equity', 'Efficiente', 'ORNI', () => true)).toEqual({
      leverageRatio: 1.5, composition: [{ assetClass: 'equity', percentage: 60, subCategory: 'Efficiente' }, { assetClass: 'bonds', percentage: 40, subCategory: 'ORNI' }],
    });
    expect(exposureToAssetFields({ equity: 200 }, 'equity', 'Leva', 'LEVA', () => true)).toEqual({ leverageRatio: 2 });
    const thirds = exposureToAssetFields({ equity: 50, bonds: 50, commodity: 50 }, 'equity', 'X (IE00TEST0017)', 'XTRE', (other) => other !== 'commodity');
    expect(thirds.composition!.reduce((sum, leg) => sum + leg.percentage, 0)).toBeCloseTo(100, 9);
    // A leg in a class without sub-categories carries none; elsewhere it takes the fund's name, not its sleeve's.
    expect(thirds.composition!.map((leg) => leg.subCategory)).toEqual(['X (IE00TEST0017)', 'XTRE', undefined]);
  });

  // Owner, 2026-12-07: a name that says at once what the row is. Mutation that turns it red: the sleeve's name kept.
  it('a leg in another class is named after its fund: the ticker without its exchange, else the name', () => {
    expect(fundLegName({ ticker: 'ORNI.MI', name: 'ETF ornitorinco 90/60' })).toBe('ORNI');
    expect(fundLegName({ ticker: 'orni', name: 'ETF ornitorinco 90/60' })).toBe('ORNI');
    // The alias the user gave the instrument wins over the quote's symbol.
    expect(fundLegName({ ticker: 'ORNI-ETFP.MI', displayTicker: 'ORNI', name: 'ETF ornitorinco 90/60' })).toBe('ORNI');
    // A listing's segment after a hyphen is not the fund's name either: «NTSG-ETFP.MI» is «NTSG».
    expect(fundLegName({ ticker: 'ORNI-ETFP.MI', name: 'ETF ornitorinco 90/60' })).toBe('ORNI');
    // No ticker, or an ISIN in its place: the name, without the code in its parentheses.
    expect(fundLegName({ ticker: '', name: 'ETF ornitorinco 90/60 (IE00TEST0017)' })).toBe('ETF ornitorinco 90/60');
    expect(fundLegName({ ticker: 'IE00TEST0017.SG', name: 'ETF ornitorinco 90/60' })).toBe('ETF ornitorinco 90/60');
    expect(fundLegName({ name: 'ETF ornitorinco 90/60' })).toBe('ETF ornitorinco 90/60');
  });

  it('a mix the search wrote wrong loses the mix, never the candidate', () => {
    expect(instrumentCandidateSchema.parse({ ...LEVERED, exposure: 'novanta e sessanta' })).toEqual({ ...LEVERED, exposure: undefined });
    expect(instrumentCandidateSchema.parse(LEVERED).exposure).toEqual({ equity: 90, bonds: 60 });
  });
});

describe('computeProposalExposure', () => {
  it('is null when every instrument is plain, and the targets are then the ones of before', () => {
    expect(computeProposalExposure(PROPOSAL, PLAIN)).toBeNull();
    expect(buildAppliedTargets(PROPOSAL, PLAIN)).toEqual(buildTargetsFromProposal(PROPOSAL, null));
  });

  it('moves the leg to its class and says the whole', () => {
    const exposure = computeProposalExposure(PROPOSAL, SOURCES)!;
    // Money: 60% of the invested part in equities, 12% of it in the fund → 10,8 of equities and 7,2 of bonds.
    const of = (name: string) => exposure.rows.find((row) => row.assetClass === name)!;
    expect(of('equity').moneyPct).toBeCloseTo(60, 9);
    expect(of('equity').exposurePct).toBeCloseTo(58.8, 9);
    expect(of('bonds').exposurePct).toBeCloseTo(37.2, 9);
    expect(of('commodity').exposurePct).toBeCloseTo(10, 9);
    expect(exposure.leverage).toBeCloseTo(1.06, 9);
    expect(exposure.rows.some((row) => row.assetClass === 'cash')).toBe(false);
    expect(describeExposure(exposure)).toEqual([
      'ETF ornitorinco 90/60: per 100 € investiti, 90 € in Azioni e 60 € in Obbligazioni.',
      'Nel complesso il portafoglio si muove come se fosse investito al 106,0%.',
    ]);
    expect(describeAppliedExposure(exposure)).toContain('sommano 106,0%');
  });

  it('a fund already in Patrimonio counts as it is recorded: with its composition, or plain and said', () => {
    const recorded = asset('orni', { name: 'ETF ornitorinco 90/60', isin: 'IE00TEST0017', subCategory: 'Efficiente', leverageRatio: 1.5, composition: [{ assetClass: 'equity', percentage: 60, subCategory: 'Efficiente' }, { assetClass: 'bonds', percentage: 40, subCategory: 'Breve' }] });
    const withIt = computeProposalExposure(PROPOSAL, { ...SOURCES, candidates: null, assets: [recorded] })!;
    expect(withIt.leverage).toBeCloseTo(1.06, 9);
    expect(withIt.instruments[0].unrecorded).toBeUndefined();
    // The leg lands where the user filed it: in «Breve», no new sub-category.
    expect(Object.keys(buildAppliedTargets(PROPOSAL, { ...SOURCES, candidates: null, assets: [recorded] }).bonds.subTargets!)).toEqual(['Breve']);

    // Filed under another sub-category of its own class: the target follows it, and the empty row goes.
    const elsewhere = { ...recorded, composition: [{ assetClass: 'equity' as const, percentage: 60, subCategory: 'Mondo' }, { assetClass: 'bonds' as const, percentage: 40, subCategory: 'Breve' }] };
    expect(buildAppliedTargets(PROPOSAL, { ...SOURCES, candidates: null, assets: [elsewhere] }).equity.subTargets).toEqual({ Mondo: 100 });

    const plain = asset('orni', { name: 'ETF ornitorinco 90/60', isin: 'IE00TEST0017', subCategory: 'Efficiente' });
    const without = computeProposalExposure(PROPOSAL, { ...SOURCES, assets: [plain] })!;
    expect(without.leverage).toBeCloseTo(1, 9);
    expect(describeExposure(without).at(-1)).toBe('In Patrimonio ETF ornitorinco 90/60 è registrato senza composizione: finché non la aggiungi, Allocazione lo conta tutto in Azioni.');
    expect(buildAppliedTargets(PROPOSAL, { ...SOURCES, assets: [plain] })).toEqual(buildTargetsFromProposal(PROPOSAL, null));
  });

  it("the user's code wins over the report's instrument, and stays on its level", () => {
    const userTargets: AssetAllocationTarget = { equity: { targetPercentage: 100, subCategoryConfig: { enabled: true, categories: ['Efficiente'] }, subTargets: { Efficiente: { targetPercentage: 100, instrument: 'IE00TEST0017' } } } };
    const other = proposalOf(cls('equity', 70, [['Mondo', 80, 'ETF mondo'], ['Efficiente', 20, 'Un altro fondo']]), cls('bonds', 30, [['Breve', 100]]));
    const targets = buildAppliedTargets(other, { ...SOURCES, userTargets });
    expect(targets.equity.subTargets!.Efficiente).toMatchObject({ instrument: 'IE00TEST0017' });
    expect(targets.bonds.subCategoryConfig!.categories).toEqual(['Breve', 'ORNI']);
    // The leg is not the user's choice: no code on it.
    expect(typeof targets.bonds.subTargets!.ORNI).toBe('number');
  });
});

// 2026-12-03. Red with every specific asset taken whole, and with the candidate not read on a pinned level.
describe('a specific asset with leverage', () => {
  it('counts its mix for its own share of the sub-category', () => {
    const userTargets: AssetAllocationTarget = { equity: { targetPercentage: 100, subCategoryConfig: { enabled: true, categories: ['Efficiente'] }, subTargets: {
      Efficiente: { targetPercentage: 100, specificAssetsEnabled: true, specificAssets: [{ name: 'Orni', targetPercentage: 25, instrument: 'IE00TEST0017' }, { name: 'Alfa', targetPercentage: 75, instrument: 'ALFA.MI' }] },
    } } };
    const proposal = proposalOf(cls('equity', 80, [['Efficiente', 100]]), cls('bonds', 20));
    const exposure = computeProposalExposure(proposal, { ...SOURCES, userTargets })!;
    // 20 € of 100 in the fund: 18 of equities and 12 of bonds, beside the 60 of the share.
    expect(exposure.rows.find((row) => row.assetClass === 'equity')!.exposurePct).toBeCloseTo(78, 9);
    expect(exposure.rows.find((row) => row.assetClass === 'bonds')!.exposurePct).toBeCloseTo(32, 9);
    expect(exposure.instruments.map((row) => row.name)).toEqual(['Orni']);
  });
});

describe('the portfolio bought as the proposal says reads on target', () => {
  it('no class and no sub-category has a gap, with the instrument created as «Applica» creates it', () => {
    const targets = buildAppliedTargets(PROPOSAL, SOURCES);
    expect(Object.values(targets).reduce((sum, target) => sum + target.targetPercentage, 0)).toBeCloseTo(106, 1);
    for (const target of [targets.equity, targets.bonds]) {
      expect(Object.values(target.subTargets!).reduce<number>((sum, sub) => sum + (typeof sub === 'number' ? sub : sub.targetPercentage), 0)).toBeCloseTo(100, 9);
    }

    const [created] = planConsulenteHandoff(PROPOSAL, candidates(), [], [], null).toCreate.filter((row) => row.subTarget === 'Efficiente');
    expect(created.prefill).toMatchObject({ leverageRatio: 1.5, isin: 'IE00TEST0017' });
    const invested = 100000;
    const bought: Asset[] = [
      asset('conto', { type: 'cash', assetClass: 'cash', quantity: 10000 }),
      asset('mondo', { subCategory: 'Mondo', quantity: invested * 0.48 }),
      asset('orni', { subCategory: created.prefill.subCategory, quantity: invested * 0.12, composition: created.prefill.composition, leverageRatio: created.prefill.leverageRatio }),
      asset('breve', { assetClass: 'bonds', subCategory: 'Breve', quantity: invested * 0.3 }),
      asset('materie', { assetClass: 'commodity', quantity: invested * 0.1 }),
    ];
    const result = compareAllocations(bought, targets);
    for (const row of [...Object.values(result.byAssetClass), ...Object.values(result.bySubCategory)]) expect(Math.abs(row.difference)).toBeLessThan(0.02);
    expect(Object.keys(result.bySubCategory).sort()).toEqual(['bonds:Breve', 'bonds:ORNI', 'equity:Efficiente', 'equity:Mondo']);
  });
});


/**
 * A HELD fund whose leg has no sub-category, in a class the proposal divides (2026-12-07). The targets give
 * that leg a row named after the fund (`fundLegName`); nothing in Patrimonio carries the name, so the row
 * would read 0 € held, «compra» for ever. «Applica» therefore writes the name on the leg too
 * (`planAppliedTargets().renames`, turned into patches by `planLegNames`), the legs first. Impostazioni's
 * «Converti in esposizione» never writes an instrument: there the same finding is still a refusal
 * (`findAppliedTargetsObstacle`).
 */
describe('planAppliedTargets — a held fund whose leg has no name', () => {
  const held = (bondSub?: string) =>
    asset('orni', {
      name: 'ETF ornitorinco 90/60', ticker: 'ORNI.MI', isin: 'IE00TEST0017', subCategory: 'Efficiente', leverageRatio: 1.5,
      composition: [{ assetClass: 'equity', percentage: 60, subCategory: 'Efficiente' }, { assetClass: 'bonds', percentage: 40, ...(bondSub ? { subCategory: bondSub } : {}) }],
    });
  const withHeld = (bondSub?: string) => ({ ...SOURCES, candidates: null, assets: [held(bondSub)] });
  const RENAME = { assetId: 'orni', assetName: 'ETF ornitorinco 90/60', legIndex: 1, assetClass: 'bonds' as const, subCategory: 'ORNI' };

  it('gives the leg the fund’s ticker as its row, and says which leg of which instrument takes it', () => {
    const plan = planAppliedTargets(PROPOSAL, withHeld());
    expect(plan.renames).toEqual([RENAME]);
    expect(Object.keys(plan.targets.bonds.subTargets!)).toEqual(['Breve', 'ORNI']);
    expect(buildAppliedTargets(PROPOSAL, withHeld())).toEqual(plan.targets);
    expect(describeAppliedLegNames(plan.renames)).toEqual([
      'In Patrimonio la parte in Obbligazioni di «ETF ornitorinco 90/60» prende la sottocategoria «ORNI», la stessa riga dei target.',
    ]);
    // Impostazioni's «Converti in esposizione» writes no instrument: the same finding stays its refusal.
    expect(findAppliedTargetsObstacle(PROPOSAL, withHeld())).toEqual({ assetClass: 'bonds', instrument: 'ETF ornitorinco 90/60' });
  });

  // The property: with the leg named as the plan says, Allocazione reads the fund on the new row — no gap, no «compra».
  // Mutations that turn it red: the rename left out of the plan; the leg written under another name than the row's.
  it('the portfolio held as the proposal says reads on target once the leg is named, and a second click changes nothing', () => {
    const invested = 100000;
    const fund = { ...held(), quantity: invested * 0.12 };
    const others: Asset[] = [
      asset('conto', { type: 'cash', assetClass: 'cash', quantity: 10000 }),
      asset('mondo', { subCategory: 'Mondo', quantity: invested * 0.48 }),
      asset('breve', { assetClass: 'bonds', subCategory: 'Breve', quantity: invested * 0.3 }),
      asset('materie', { assetClass: 'commodity', quantity: invested * 0.1 }),
    ];
    const sources = { candidates: null, assets: [fund, ...others], userTargets: null };
    const plan = planAppliedTargets(PROPOSAL, sources);
    // Before the name: the new row holds nothing.
    expect(compareAllocations([fund, ...others], plan.targets).bySubCategory['bonds:ORNI'].currentValue).toBe(0);

    const legs = planLegNames([fund, ...others], plan.renames);
    expect(legs).toEqual({
      changed: false,
      patches: [{ assetId: 'orni', composition: [{ assetClass: 'equity', percentage: 60, subCategory: 'Efficiente' }, { assetClass: 'bonds', percentage: 40, subCategory: 'ORNI' }] }],
    });
    const named: Asset = { ...fund, composition: legs.patches[0].composition };
    const result = compareAllocations([named, ...others], plan.targets);
    for (const row of [...Object.values(result.byAssetClass), ...Object.values(result.bySubCategory)]) expect(Math.abs(row.difference)).toBeLessThan(0.02);
    expect(Object.keys(result.bySubCategory).sort()).toEqual(['bonds:Breve', 'bonds:ORNI', 'equity:Efficiente', 'equity:Mondo']);

    // The same click again: the same targets, nothing left to name.
    expect(planAppliedTargets(PROPOSAL, { ...sources, assets: [named, ...others] })).toEqual({ targets: plan.targets, renames: [] });
    expect(planLegNames([named, ...others], plan.renames)).toEqual({ changed: false, patches: [] });
  });

  it('names nothing when the leg carries its own sub-category, the proposal’s or another', () => {
    expect(planAppliedTargets(PROPOSAL, withHeld('Breve')).renames).toEqual([]);
    expect(planAppliedTargets(PROPOSAL, withHeld('Treasury')).renames).toEqual([]);
    expect(findAppliedTargetsObstacle(PROPOSAL, withHeld('Treasury'))).toBeNull();
  });

  it('names nothing on a fund the Consulente will create: its leg is created with the same name', () => {
    expect(planAppliedTargets(PROPOSAL, SOURCES).renames).toEqual([]);
    expect(findAppliedTargetsObstacle(PROPOSAL, SOURCES)).toBeNull();
  });

  it('names nothing in a class the proposal does not divide, and on a plain proposal', () => {
    const flatBonds = proposalOf(cls('equity', 70, [['Mondo', 80, 'ETF mondo'], ['Efficiente', 20, 'ETF ornitorinco 90/60 (IE00TEST0017)']]), cls('bonds', 30));
    expect(planAppliedTargets(flatBonds, withHeld()).renames).toEqual([]);
    expect(planAppliedTargets(PROPOSAL, PLAIN)).toEqual({ targets: buildTargetsFromProposal(PROPOSAL, null), renames: [] });
  });

  it('a leveraged instrument with no composition, recorded in another class: its own sub-category is the leg', () => {
    // A 3× on bonds recorded under Obbligazioni, named by the report on an equity sleeve: its whole leg crosses.
    const levered = (subCategory?: string) => asset('leva', { name: 'ETF leva obbligazioni', isin: 'IE00TEST0017', assetClass: 'bonds', leverageRatio: 3, ...(subCategory ? { subCategory } : {}) });
    const plan = planAppliedTargets(PROPOSAL, { ...PLAIN, assets: [levered()] });
    expect(plan.renames).toEqual([{ assetId: 'leva', assetName: 'ETF leva obbligazioni', legIndex: null, assetClass: 'bonds', subCategory: 'ETF leva obbligazioni' }]);
    expect(planLegNames([levered()], plan.renames)).toEqual({ changed: false, patches: [{ assetId: 'leva', subCategory: 'ETF leva obbligazioni' }] });
    expect(describeAppliedLegNames(plan.renames)).toEqual(['In Patrimonio «ETF leva obbligazioni» prende la sottocategoria «ETF leva obbligazioni», la stessa riga dei target.']);
    expect(planAppliedTargets(PROPOSAL, { ...PLAIN, assets: [levered('Breve')] }).renames).toEqual([]);
    // In its OWN class the leg takes the sleeve it is named on: nothing to name.
    const own = asset('leva', { name: 'ETF leva azioni', isin: 'IE00TEST0017', leverageRatio: 2 });
    expect(planAppliedTargets(PROPOSAL, { ...PLAIN, assets: [own] }).renames).toEqual([]);
  });

  it('names nothing on a sleeve at 0%: the fund is being sold, and its leg writes no row', () => {
    const sold = proposalOf(
      cls('equity', 70, [['Mondo', 100, 'ETF mondo'], ['Efficiente', 0, 'ETF ornitorinco 90/60 (IE00TEST0017)']]),
      cls('bonds', 30, [['Breve', 100, 'ETF breve']]),
    );
    expect(planAppliedTargets(sold, withHeld()).renames).toEqual([]);
    expect(Object.keys(buildAppliedTargets(sold, withHeld()).bonds.subTargets!)).toEqual(['Breve']);
  });

  it('names nothing in a FIXED class, sub-categories or not: «Applica» never rewrites a fixed reserve', () => {
    const cashLeg = asset('orni', {
      name: 'ETF ornitorinco 90/60', isin: 'IE00TEST0017', subCategory: 'Efficiente', leverageRatio: 2,
      composition: [{ assetClass: 'equity', percentage: 60, subCategory: 'Efficiente' }, { assetClass: 'cash', percentage: 40 }],
    });
    const fixedCash = proposalOf(
      { ...cls('cash', 0, [['Conto', 100]]), fixedAmount: 10000 },
      cls('equity', 100, [['Mondo', 80, 'ETF mondo'], ['Efficiente', 20, 'ETF ornitorinco 90/60 (IE00TEST0017)']]),
    );
    const sources = { ...PLAIN, assets: [cashLeg] };
    expect(Object.keys(buildAppliedTargets(fixedCash, sources).cash.subTargets ?? {})).toEqual(['Conto']);
    expect(planAppliedTargets(fixedCash, sources).renames).toEqual([]);
  });

  // Mutation that turns it red: the nameless legs of one sleeve merged by class alone — one row, one fund's name on both.
  it('two funds on one sleeve keep two rows: each leg under its own fund’s name', () => {
    const koala = asset('koala', {
      name: 'ETF koala 80/40', ticker: 'KOAL.MI', isin: 'IE00TEST0025', subCategory: 'Efficiente', leverageRatio: 1.2,
      composition: [{ assetClass: 'equity', percentage: 60, subCategory: 'Efficiente' }, { assetClass: 'bonds', percentage: 40 }],
    });
    const both = proposalOf(
      cls('equity', 70, [['Mondo', 80, 'ETF mondo'], ['Efficiente', 20, 'ETF koala 80/40 (IE00TEST0025) + ETF ornitorinco 90/60 (IE00TEST0017)']]),
      cls('bonds', 30, [['Breve', 100, 'ETF breve']]),
    );
    const plan = planAppliedTargets(both, { ...PLAIN, assets: [held(), koala] });
    expect(plan.renames.map((rename) => [rename.assetId, rename.legIndex, rename.subCategory])).toEqual([['koala', 1, 'KOAL'], ['orni', 1, 'ORNI']]);
    expect(Object.keys(plan.targets.bonds.subTargets!)).toEqual(['Breve', 'KOAL', 'ORNI']);
  });

  // Review of 2026-12-07. The same fund held twice (two holders, two brokers): the report finds ONE of them, the row
  // counts both. Mutation that turns it red: the legs read from the matched instrument alone.
  it('names the leg on every held copy of the fund, and a copy still nameless beside a named one takes the row’s name', () => {
    const second = { ...held(), id: 'orni-2', name: 'ETF ornitorinco 90/60 (Bruno)' };
    const plan = planAppliedTargets(PROPOSAL, { ...PLAIN, assets: [held(), second] });
    expect(plan.renames.map((rename) => [rename.assetId, rename.legIndex, rename.subCategory])).toEqual([['orni', 1, 'ORNI'], ['orni-2', 1, 'ORNI']]);
    expect(Object.keys(plan.targets.bonds.subTargets!)).toEqual(['Breve', 'ORNI']);
    // One copy was named before (by hand, or by a click that died half-way): the other takes the SAME row, as it is spelled.
    const half = planAppliedTargets(PROPOSAL, { ...PLAIN, assets: [held('Orni'), second] });
    expect(half.renames.map((rename) => [rename.assetId, rename.subCategory])).toEqual([['orni-2', 'Orni']]);
    expect(Object.keys(half.targets.bonds.subTargets!)).toEqual(['Breve', 'Orni']);
    // Whichever copy the report finds first: the name one of them carries is the row, also a name typed by hand.
    const found = planAppliedTargets(PROPOSAL, { ...PLAIN, assets: [second, held('Orni')] });
    expect(found.renames.map((rename) => [rename.assetId, rename.subCategory])).toEqual([['orni-2', 'Orni']]);
    expect(Object.keys(found.targets.bonds.subTargets!)).toEqual(['Breve', 'Orni']);
    expect(planAppliedTargets(PROPOSAL, { ...PLAIN, assets: [second, held('Treasury')] }).renames.map((rename) => [rename.assetId, rename.subCategory])).toEqual([['orni-2', 'Treasury']]);
    // Another instrument with another code is nobody's copy.
    const other = asset('altro', { name: 'ETF koala 80/40', isin: 'IE00TEST0025', composition: [{ assetClass: 'equity', percentage: 60 }, { assetClass: 'bonds', percentage: 40 }] });
    expect(planAppliedTargets(PROPOSAL, { ...PLAIN, assets: [held(), other] }).renames.map((rename) => rename.assetId)).toEqual(['orni']);
    // Two copies under one name are one sentence.
    expect(describeAppliedLegNames([RENAME, { ...RENAME, assetId: 'orni-2' }])).toHaveLength(1);
  });

  // The click reads Patrimonio again from the server before it writes: the targets were computed on the page's reading.
  it('writes nothing over a leg that changed since the page read it: another name, another place, gone', () => {
    const fund = held();
    const [equityLeg, bondLeg] = fund.composition!;
    expect(planLegNames([{ ...fund, composition: [equityLeg, { ...bondLeg, subCategory: 'Treasury' }] }], [RENAME])).toEqual({ changed: true, patches: [] });
    expect(planLegNames([{ ...fund, composition: [bondLeg, equityLeg] }], [RENAME]).changed).toBe(true);
    expect(planLegNames([{ ...fund, composition: [equityLeg] }], [RENAME]).changed).toBe(true);
    expect(planLegNames([], [RENAME]).changed).toBe(true);
  });
});
