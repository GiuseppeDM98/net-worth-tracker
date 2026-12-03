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
import { describeAppliedExposure, describeExposure } from '@/lib/utils/allocationAdviceNarrative';
import { buildAppliedTargets, computeProposalExposure, exposureToAssetFields, usableExposure } from '@/lib/utils/proposalExposure';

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
    expect(exposureToAssetFields({ equity: 90, bonds: 60 }, 'equity', 'Efficiente', () => true)).toEqual({
      leverageRatio: 1.5, composition: [{ assetClass: 'equity', percentage: 60, subCategory: 'Efficiente' }, { assetClass: 'bonds', percentage: 40, subCategory: 'Efficiente' }],
    });
    expect(exposureToAssetFields({ equity: 200 }, 'equity', 'Leva', () => true)).toEqual({ leverageRatio: 2 });
    const thirds = exposureToAssetFields({ equity: 50, bonds: 50, commodity: 50 }, 'equity', 'X (IE00TEST0017)', (other) => other !== 'commodity');
    expect(thirds.composition!.reduce((sum, leg) => sum + leg.percentage, 0)).toBeCloseTo(100, 9);
    // A leg in a class without sub-categories carries none; elsewhere the code in the name is left out.
    expect(thirds.composition!.map((leg) => leg.subCategory)).toEqual(['X (IE00TEST0017)', 'X', undefined]);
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
    expect(targets.bonds.subCategoryConfig!.categories).toEqual(['Breve', 'Efficiente']);
    // The leg is not the user's choice: no code on it.
    expect(typeof targets.bonds.subTargets!.Efficiente).toBe('number');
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
    expect(Object.keys(result.bySubCategory).sort()).toEqual(['bonds:Breve', 'bonds:Efficiente', 'equity:Efficiente', 'equity:Mondo']);
  });
});
