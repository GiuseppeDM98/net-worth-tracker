/**
 * The facts of the operating plan (lib/utils/operatingPlanFacts.ts, 2026-11-19): which instrument
 * gets which key (S held and buyable, N new from the report, M money-market fund) and in which
 * order, what the app knows of each held one — quantity, price, value, the tax if sold, the limits
 * of «Criteri del modello» — and «DA TENERE» from the answers alone. Invented instruments.
 */

import { describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/firebase/config', () => ({ db: {}, auth: { currentUser: null } }));
vi.mock('@/lib/utils/authFetch', () => ({ authenticatedFetch: vi.fn() }));
vi.mock('@/lib/services/dashboardOverviewInvalidation', () => ({ invalidateDashboardOverviewSummary: vi.fn() }));
vi.mock('firebase/firestore', () => ({ doc: vi.fn(), getDoc: vi.fn(), setDoc: vi.fn(), deleteField: vi.fn() }));

import type { Asset, AssetAllocationTarget } from '@/types/assets';
import type { AllocationAdviceProposal, InstrumentCandidates } from '@/lib/utils/allocationAdviceProposal';
import { buildOperatingPlanFacts, findAdviceInstrument, refreshOperatingPlanFacts } from '@/lib/utils/operatingPlanFacts';
import { reconcileOperatingPlan } from '@/lib/utils/operatingPlan';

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

const valueOf = (asset: Asset) => (asset.type === 'loan' ? -1 : 1) * asset.quantity * asset.currentPrice;
const priceOf = (asset: Asset) => asset.currentPrice;

const ASSETS: Asset[] = [
  makeAsset('a-ornitorinco', { name: 'ETF ornitorinco', subCategory: 'Mondo', quantity: 120, currentPrice: 100, averageCost: 80, taxRate: 12.5 }),
  makeAsset('a-fenicottero', { name: 'ETF fenicottero', subCategory: 'Emergenti', quantity: 40, currentPrice: 50, averageCost: 50 }),
  // Sold down to 0 quotes, chosen again by the report: the hand-off matches it.
  makeAsset('a-airone', { name: 'ETF airone', subCategory: 'Mondo', quantity: 0, currentPrice: 20 }),
  // Created empty for a plan, never bought.
  makeAsset('a-pellicano', { name: 'ETC pellicano', assetClass: 'commodity', quantity: 0, currentPrice: 60, createdEmpty: true }),
  // At 0 quotes and neither created empty nor named: no key.
  makeAsset('a-cormorano', { name: 'ETF cormorano', quantity: 0, currentPrice: 30 }),
  makeAsset('a-lontra', { name: 'Fondo lontra', assetClass: 'cash', quantity: 300, currentPrice: 10, averageCost: 10, taxRate: 26 }),
  makeAsset('a-conto', { name: 'Conto castoro', type: 'cash', assetClass: 'cash', quantity: 5000, currentPrice: 1 }),
  makeAsset('a-casa', { name: 'Casa', type: 'realestate', assetClass: 'realestate', quantity: 1, currentPrice: 200000 }),
  makeAsset('a-mutuo', { name: 'Mutuo', type: 'loan', assetClass: 'realestate', quantity: 1, currentPrice: 100000 }),
];

const PROPOSAL: AllocationAdviceProposal = {
  summary: 'S.',
  classes: [
    {
      assetClass: 'equity',
      targetPercentage: 60,
      rationale: '',
      subTargets: [
        { name: 'Mondo', targetPercentage: 80, instrument: 'ETF airone' },
        { name: 'Emergenti', targetPercentage: 20, instrument: 'ETF fenicottero' },
      ],
    },
    { assetClass: 'bonds', targetPercentage: 40, rationale: '', subTargets: [{ name: 'Euro 1-3 anni', targetPercentage: 100, instrument: 'ETF Obbligazioni airone 1-3 (IE00AAAAAAA1)' }] },
  ],
  assetRoles: [],
  goals: [],
  reviewByIso: '2028-01-01',
  reviewReason: '',
  risks: [],
};

const CANDIDATES: InstrumentCandidates = {
  sleeves: [
    {
      assetClass: 'bonds',
      subTarget: 'Euro 1-3 anni',
      candidates: [{ name: 'ETF Obbligazioni airone 1-3', isin: 'IE00AAAAAAA1', ticker: 'AAA', exchange: 'Borsa Italiana', note: '', yahooSymbols: ['AAA.MI', 'AAA.DE'] }],
    },
  ],
};

const build = (overrides: Partial<Parameters<typeof buildOperatingPlanFacts>[0]> = {}) =>
  buildOperatingPlanFacts({
    assets: ASSETS,
    proposal: PROPOSAL,
    userTargets: null,
    candidates: CANDIDATES,
    keepNames: ['ETF ornitorinco'],
    limits: [{ assetId: 'a-fenicottero', maxPct: 15 }],
    valueOf,
    priceOf,
    todayIso: '2026-12-04',
    ...overrides,
  });

describe('buildOperatingPlanFacts', () => {
  it('keys the held instruments S by class, then name; the money-market funds M; the new instruments N', () => {
    const facts = build();
    expect(facts.instruments.map((instrument) => [instrument.ref, instrument.kind, instrument.name])).toEqual([
      ['S1', 'held', 'ETF airone'],
      ['S2', 'held', 'ETF fenicottero'],
      ['S3', 'held', 'ETF ornitorinco'],
      ['S4', 'held', 'ETC pellicano'],
      ['N1', 'new', 'ETF Obbligazioni airone 1-3'],
      ['M1', 'cashFund', 'Fondo lontra'],
    ]);
    expect(facts.instruments.find((instrument) => instrument.ref === 'S3')).toMatchObject({ assetId: 'a-ornitorinco', assetClass: 'equity', subCategory: 'Mondo' });
  });

  it('gives a property, a loan, an account and an unnamed instrument at 0 quotes no key', () => {
    const names = build().instruments.map((instrument) => instrument.name);
    for (const name of ['Casa', 'Mutuo', 'Conto castoro', 'ETF cormorano']) expect(names).not.toContain(name);
  });

  it('marks «DA TENERE» only what the answers keep, not every instrument the report names', () => {
    const { held } = build();
    expect(held.S3.keep).toBe(true);
    expect(held.S1.keep).toBe(false);
    expect(held.S2.keep).toBe(false);
  });

  it('carries quantity, price, value, the tax if sold and the limits', () => {
    const { held } = build();
    expect(held.S3).toMatchObject({ quantity: 120, priceEur: 100, valueEur: 12000 });
    expect(held.S3.tax).toEqual({ kind: 'taxed', perEuro: expect.closeTo(0.025, 10) });
    expect(held.S2).toMatchObject({ quantity: 40, priceEur: 50, valueEur: 2000, maxPct: 15, tax: { kind: 'unknown', reason: 'rate' } });
    expect(held.S2.minPct).toBeUndefined();
    expect(held.S4).toMatchObject({ quantity: 0, priceEur: 60, valueEur: 0 });
    expect(held.M1).toMatchObject({ quantity: 300, priceEur: 10, valueEur: 3000, keep: false });
    expect(held.N1).toBeUndefined();
  });

  it("gives a new instrument the hand-off's prefill and the candidate's Yahoo symbols, else its ticker", () => {
    const withSymbols = build().instruments.find((instrument) => instrument.ref === 'N1');
    expect(withSymbols).toMatchObject({ kind: 'new', assetClass: 'bonds', subCategory: 'Euro 1-3 anni', symbols: ['AAA.MI', 'AAA.DE'] });
    expect(withSymbols?.prefill).toMatchObject({ name: 'ETF Obbligazioni airone 1-3', isin: 'IE00AAAAAAA1', ticker: 'AAA' });
    expect(withSymbols?.assetId).toBeUndefined();
    const older = { sleeves: [{ ...CANDIDATES.sleeves[0], candidates: [{ ...CANDIDATES.sleeves[0].candidates[0], yahooSymbols: undefined }] }] };
    expect(build({ candidates: older, valueOf }).instruments.find((instrument) => instrument.ref === 'N1')?.symbols).toEqual(['AAA']);
  });

  // A held instrument's ISIN never reaches the facts, so the block the plan stage reads cannot print
  // it (2026-11-19, the proof fixed at the retirement: the prompt test builds its facts by hand).
  // Mutation that turned it red: `isin: asset.isin` added to the held instruments' legend.
  it("carries no held instrument's ISIN, nor its asset's tax rate", () => {
    const withIsin: Asset[] = ASSETS.map((asset): Asset => (asset.id === 'a-ornitorinco' ? { ...asset, isin: 'IE00HELD0001' } : asset));
    const facts = build({ assets: withIsin, valueOf });
    expect(facts.instruments.some((instrument) => instrument.kind === 'held' && instrument.assetId === 'a-ornitorinco')).toBe(true);
    expect(JSON.stringify(facts)).not.toContain('IE00HELD0001');
    expect(JSON.stringify(facts)).not.toMatch(/"taxRate"/);
  });
});

// ── The user's specific assets and codes (2026-11-23) ────────────────────────────────────────
describe("the user's instruments in the facts", () => {
  const TARGETS: AssetAllocationTarget = {
    equity: {
      targetPercentage: 60,
      subCategoryConfig: { enabled: true, categories: ['Mondo', 'Emergenti'] },
      subTargets: {
        Mondo: {
          targetPercentage: 80, specificAssetsEnabled: true,
          specificAssets: [{ name: 'ETF ornitorinco', targetPercentage: 60 }, { name: 'Beta', targetPercentage: 30, instrument: 'BETA' }, { name: 'Gamma', targetPercentage: 10 }],
        },
        Emergenti: 20,
      },
    },
  };
  const WITH_BETA: InstrumentCandidates = {
    sleeves: [...CANDIDATES.sleeves, { assetClass: 'equity', subTarget: 'Mondo', candidates: [{ name: 'Beta', ticker: 'BETA', exchange: 'Borsa Italiana', note: '', yahooSymbols: ['BETA.MI', 'BETA.DE'] }] }],
  };

  // Mutation that turned it red: the candidate's symbols given to a pinned ticker.
  it('the keys carry the weight and the level, a pinned ticker is the only symbol, the uncoded one is out of the plan', () => {
    const facts = build({ userTargets: TARGETS, candidates: WITH_BETA, valueOf });
    const named = (name: string) => facts.instruments.find((item) => item.name === name);
    expect(named('ETF ornitorinco')).toMatchObject({ kind: 'held', wanted: { pct: 60, group: 'equity|Mondo' } });
    expect(named('Beta')).toMatchObject({ kind: 'new', symbols: ['BETA'], wanted: { pct: 30, group: 'equity|Mondo' }, prefill: { ticker: 'BETA', pinnedTicker: true, type: 'stock' } });
    expect(named('ETF fenicottero')).not.toHaveProperty('wanted');
    expect(facts.outOfPlan).toEqual(['Gamma']);
    expect(build().outOfPlan).toEqual([]);
    expect(build().instruments.some((item) => item.wanted)).toBe(false);
  });

  // The stored quotas already follow the weights, and a limit may have moved one since (2026-12-02).
  // Mutation that turned it red: the stored `wanted` kept on a held key.
  it("at the click a held key carries no weight, so a limit the first pass applied is not undone", () => {
    const facts = build({ userTargets: { equity: { ...TARGETS.equity, subTargets: { ...TARGETS.equity.subTargets, Mondo: { targetPercentage: 80, specificAssetsEnabled: true, specificAssets: [{ name: 'ETF ornitorinco', targetPercentage: 60 }, { name: 'ETF airone', targetPercentage: 40 }] } } } }, limits: [{ assetId: 'a-ornitorinco', maxPct: 20 }], keepNames: [], valueOf });
    const ref = (name: string) => facts.instruments.find((item) => item.name === name)!.ref;
    const rows = [['ETF ornitorinco', 40], ['ETF airone', 10], ['ETF fenicottero', 50]].map(([name, pct]) => ({ ref: ref(name as string), action: 'buy' as const, targetPercentage: pct as number, reason: '' }));
    const stored = reconcileOperatingPlan({ summary: '', monthlyInflowEur: 500, months: 12, rows, reviewReason: '', departures: [] }, facts);
    expect(stored.rows.find((row) => row.ref === ref('ETF ornitorinco'))?.targetPercentage).toBe(20);
    const today = refreshOperatingPlanFacts({ instruments: stored.instruments, assets: ASSETS, keepNames: [], limits: [{ assetId: 'a-ornitorinco', maxPct: 20 }], valueOf, priceOf, todayIso: '2026-12-04' });
    expect(today.instruments.some((item) => item.wanted)).toBe(false);
    const again = reconcileOperatingPlan(stored, today);
    expect(again.corrections).toEqual([]);
    expect(again.rows.map((row) => row.targetPercentage)).toEqual(stored.rows.map((row) => row.targetPercentage));
  });

  // Mutations that turned it red: the name tried before the ticker; the other ISIN's asset left in the pool.
  it('findAdviceInstrument: by ISIN, then by ticker also after a rename, then by name; an empty ticker finds nothing', () => {
    const renamed = makeAsset('renamed', { name: 'Il mio titolo', ticker: 'beta' });
    const shown = makeAsset('shown', { name: 'Altro', ticker: 'IE00TEST0017', displayTicker: 'ALFA.MI' });
    const homonym = makeAsset('homonym', { name: 'Beta', ticker: 'ZZZ' });
    const byIsin = makeAsset('by-isin', { name: 'Terzo', isin: 'ie00 test0025' });
    const assets = [homonym, renamed, shown, byIsin];
    expect(findAdviceInstrument(assets, { name: 'Beta', ticker: 'BETA', isin: 'IE00TEST0025' })?.id).toBe('by-isin');
    expect(findAdviceInstrument(assets, { name: 'Beta', ticker: 'BETA' })?.id).toBe('renamed');
    expect(findAdviceInstrument(assets, { name: 'Alfa', ticker: 'alfa.mi' })?.id).toBe('shown');
    expect(findAdviceInstrument(assets, { name: 'Beta', ticker: '' })?.id).toBe('homonym');
    expect(findAdviceInstrument([makeAsset('blank', { name: 'Senza ticker' })], { name: 'Delta', ticker: '' })).toBeNull();
    // Same name and ticker, another ISIN: another instrument (2026-12-03).
    const other = makeAsset('other', { name: 'Beta', ticker: 'BETA', isin: 'IE00ALTRO009' });
    expect(findAdviceInstrument([other], { name: 'Beta', ticker: 'BETA', isin: 'IE00TEST0025' })).toBeNull();
  });
});

// Owner, 2026-11-23. Mutations that turn it red: the lot dropped from the build's legend, from the refresh's, from a new key.
describe("a single bond's lot in the facts", () => {
  const LOT = { minUnits: 1000, stepUnits: 1000, minNominal: 1000, stepNominal: 1000 };
  const BTP = makeAsset('a-btp', { name: 'BTP Alfa', type: 'bond', assetClass: 'bonds', isin: 'IT0000000001', quantity: 5000, currentPrice: 0.99 });
  const proposal: AllocationAdviceProposal = {
    ...PROPOSAL,
    classes: [PROPOSAL.classes[0], { assetClass: 'bonds', targetPercentage: 40, rationale: '', subTargets: [{ name: 'BTP', targetPercentage: 100, instrument: 'BTP Beta 2032 (IT0000000002)' }] }],
  };
  const lotOfName = (items: ReturnType<typeof build>['instruments'], name: string) => items.find((item) => item.name.startsWith(name))?.lot;

  it('a held bond and a new one carry it, an ETF does not; the refresh reads the held one again and keeps the new one', () => {
    const facts = build({ assets: [...ASSETS, BTP], proposal, candidates: null, valueOf });
    expect(facts.instruments.find((item) => item.name.startsWith('BTP Beta'))).toMatchObject({ kind: 'new', prefill: { type: 'bond', isin: 'IT0000000002' } });
    expect(lotOfName(facts.instruments, 'BTP Alfa')).toEqual(LOT);
    expect(lotOfName(facts.instruments, 'BTP Beta')).toEqual(LOT);
    expect(facts.instruments.filter((item) => item.lot)).toHaveLength(2);

    const changed = { ...BTP, bondDetails: { minimumLot: 5000 } as Asset['bondDetails'] };
    const today = refreshOperatingPlanFacts({ instruments: facts.instruments, assets: [...ASSETS, changed], keepNames: [], limits: [], valueOf, priceOf, todayIso: '2026-12-04' });
    expect(lotOfName(today.instruments, 'BTP Alfa')).toMatchObject({ minUnits: 5000, stepUnits: 5000 });
    expect(lotOfName(today.instruments, 'BTP Beta')).toEqual(LOT);
    expect(today.instruments.filter((item) => item.lot)).toHaveLength(2);
  });
});

// Owner, 2026-11-23. Mutations that turned it red: the currency guard dropped; the premium given by one builder only.
describe("a bond's final premium in the facts", () => {
  const details = (finalPremiumQuantity?: number) =>
    ({ maturityDate: new Date('2032-03-01T12:00:00'), nominalValue: 1, finalPremiumRate: 1, ...(finalPremiumQuantity !== undefined ? { finalPremiumQuantity } : {}) }) as Asset['bondDetails'];
  const bond = (id: string, overrides: Partial<Asset>) => makeAsset(id, { name: id, type: 'bond', assetClass: 'bonds', quantity: 1000, currentPrice: 1, ...overrides });
  const assets = [
    ...ASSETS,
    bond('BTP Prova', { bondDetails: details(600) }),
    bond('BTP Senza Conteggio', { bondDetails: details() }),
    bond('BTP Azzerato', { bondDetails: details(0) }),
    bond('Bond Dollaro', { currency: 'USD', bondDetails: details(600) }),
    makeAsset('a-residuo', { name: 'ETF residuo', quantity: 1000, currentPrice: 1, bondDetails: details(600) }),
  ];
  const premiums = (facts: ReturnType<typeof build>) =>
    Object.fromEntries(facts.instruments.filter((item) => facts.held[item.ref]?.premium).map((item) => [item.name, facts.held[item.ref].premium]));
  const EXPECTED = { 'BTP Prova': { units: 600, perUnitEur: 0.01 }, 'BTP Senza Conteggio': { units: 1000, perUnitEur: 0.01 } };

  it('a EUR bond with entitled units carries it when the plan is written and again at the click; a USD bond, a count of 0 and an ETF do not', () => {
    const facts = build({ assets, valueOf });
    expect(facts.instruments.map((item) => item.name)).toEqual(expect.arrayContaining(['BTP Azzerato', 'Bond Dollaro', 'ETF residuo']));
    expect(premiums(facts)).toEqual(EXPECTED);
    expect(premiums(refreshOperatingPlanFacts({ instruments: facts.instruments, assets, keepNames: [], limits: [], valueOf, priceOf, todayIso: '2026-12-04' }))).toEqual(EXPECTED);
  });

  // Owner, 2026-12-04. Seen red with the day ignored in either builder.
  it('a bond at its maturity, still held until the redemption is recorded, carries none in either builder', () => {
    const todayIso = '2032-03-01';
    const facts = build({ assets, valueOf, todayIso });
    expect(facts.instruments.map((item) => item.name)).toContain('BTP Prova');
    expect(premiums(facts)).toEqual({});
    expect(premiums(refreshOperatingPlanFacts({ instruments: facts.instruments, assets, keepNames: [], limits: [], valueOf, priceOf, todayIso }))).toEqual({});
  });
});
