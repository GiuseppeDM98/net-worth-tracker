/**
 * Tests for the instrument-aware planner in lib/utils/leverageAwareAllocationUtils.ts.
 *
 * The headline is the D5 BUG FIX: the per-class target must be measured against the
 * post-trade MARKET total, not the current NOTIONAL total, so it stays correct when the current
 * leverage differs from the target leverage. Also covers the budget invariants (Ribilancia
 * net-zero, Versa buys only, Preleva sells only), candidate construction, multi-instrument
 * convergence, and that the leverage tie-breaker actually moves the result.
 *
 * expandAssetExposure pulls in the client Firebase SDK at module load — mock it out.
 */
import { describe, it, expect, vi } from 'vitest';
import type { Asset } from '@/types/assets';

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
  buildInstrumentExposures,
  planInstrumentRebalance,
  planInstrumentContribution,
  planInstrumentWithdrawal,
  needsLeverageEngine,
  planEngineFor,
  settleDustTrades,
  DUST_ORDER_SHARE,
} from '@/lib/utils/leverageAwareAllocationUtils';
import { expandAssetExposure } from '@/lib/utils/assetExposureUtils';

let seq = 0;
function makeAsset(overrides: Partial<Asset> = {}): Asset {
  seq += 1;
  return {
    id: `a${seq}`,
    userId: 'u1',
    ticker: `TCK${seq}`,
    name: `Asset ${seq}`,
    type: 'etf',
    assetClass: 'equity',
    currency: 'EUR',
    quantity: 1,
    currentPrice: 1000, // market = quantity × currentPrice (EUR)
    lastPriceUpdate: new Date(0),
    createdAt: new Date(0),
    updatedAt: new Date(0),
    ...overrides,
  };
}

/** Current market/notional snapshot of an investable set, the way the page feeds the planner. */
function snapshotOf(assets: Asset[]) {
  const notionalByAssetClass: Record<string, number> = {};
  let notionalTotal = 0;
  let marketTotal = 0;
  for (const asset of assets) {
    for (const c of expandAssetExposure(asset)) {
      notionalByAssetClass[c.assetClass] = (notionalByAssetClass[c.assetClass] ?? 0) + c.notionalValue;
      notionalTotal += c.notionalValue;
      marketTotal += c.marketValue;
    }
  }
  return { notionalByAssetClass, notionalTotal, marketTotal };
}

/** The comparison's sub-categories, with the targets given by `class:sub-category`. */
function subCategoriesOf(assets: Asset[], targets: Record<string, number>) {
  const current: Record<string, number> = {};
  for (const asset of assets) {
    for (const c of expandAssetExposure(asset)) {
      const key = `${c.assetClass}:${c.subCategory}`;
      current[key] = (current[key] ?? 0) + c.notionalValue;
    }
  }
  return Object.fromEntries(
    Object.entries(targets).map(([key, targetPercentage]) => [key, { currentValue: current[key] ?? 0, targetPercentage }])
  );
}

const sumAmounts = (trades: { amount: number }[]) => trades.reduce((s, t) => s + t.amount, 0);

describe('buildInstrumentExposures', () => {
  it('builds one candidate per positive-value asset and skips zero-value holdings', () => {
    const a = makeAsset({ assetClass: 'equity', quantity: 1, currentPrice: 1000, leverageRatio: 2 });
    const b = makeAsset({ assetClass: 'bonds', quantity: 1, currentPrice: 1000 });
    const sold = makeAsset({ assetClass: 'equity', quantity: 0, currentPrice: 1000 }); // market 0

    const instruments = buildInstrumentExposures([a, b, sold]);

    expect(instruments.map((i) => i.assetId)).toEqual([a.id, b.id]);
    // 2x equity ETF: €1 of market → €2 of equity notional.
    expect(instruments[0].exposurePerEuro.equity).toBeCloseTo(2, 6);
    expect(instruments[1].exposurePerEuro.bonds).toBeCloseTo(1, 6);
    expect(instruments[0].marketValue).toBe(1000);
  });
});

describe('D5 bug fix — class target on the post-trade MARKET base (§3b)', () => {
  it('drives a class to targetFraction × marketAfterTrade, NOT × currentNotionalTotal', () => {
    // Two equity instruments; current leverage 1.5 ≠ target leverage 1.2, so the two bases diverge.
    const p = makeAsset({ assetClass: 'equity', quantity: 1, currentPrice: 500, leverageRatio: 2 }); // market 500, notional 1000
    const q = makeAsset({ assetClass: 'equity', quantity: 1, currentPrice: 500 });                    // market 500, notional 500
    const candidates = [p, q];
    const { notionalByAssetClass, notionalTotal, marketTotal } = snapshotOf(candidates);

    expect(marketTotal).toBe(1000);
    expect(notionalTotal).toBe(1500); // current leverage 1.5

    // target equity 120% → targetFraction 1.2, target leverage 1.2.
    const plan = planInstrumentRebalance(
      candidates,
      notionalByAssetClass,
      notionalTotal,
      marketTotal,
      { equity: 120 },
      1.2
    );

    // Rebalance keeps the market total (budget 0) → marketAfterTrade = 1000.
    // CORRECT (fixed) target notional = 1.2 × 1000 = 1200.
    // BUGGY (old) target notional would be 1.2 × currentNotionalTotal(1500) = 1800.
    const CORRECT = 1.2 * marketTotal; // 1200
    const BUGGY = 1.2 * notionalTotal; // 1800
    expect(CORRECT).not.toBeCloseTo(BUGGY, 0);

    expect(plan.resultingMarketTotal).toBeCloseTo(1000, 3);
    expect(plan.resultingNotionalByAssetClass.equity).toBeCloseTo(CORRECT, 0);
    expect(plan.resultingLeverageRatio).toBeCloseTo(1.2, 2);
    // net-zero cash: the trades cancel out.
    expect(sumAmounts(plan.trades)).toBeCloseTo(0, 3);
  });
});

describe('budget invariants', () => {
  const equity = makeAsset({ assetClass: 'equity', quantity: 1, currentPrice: 1000 }); // notional 1000
  const bonds = makeAsset({ assetClass: 'bonds', quantity: 1, currentPrice: 1000 });   // notional 1000
  const candidates = [equity, bonds];
  const snap = snapshotOf(candidates);
  // Deliberately off target so the planner actually trades.
  const targetsByClass = { equity: 70, bonds: 30 };

  it('Ribilancia is net-zero (Σ trades ≈ 0)', () => {
    const plan = planInstrumentRebalance(
      candidates, snap.notionalByAssetClass, snap.notionalTotal, snap.marketTotal, targetsByClass, 1
    );
    expect(sumAmounts(plan.trades)).toBeCloseTo(0, 3);
    expect(plan.resultingMarketTotal).toBeCloseTo(snap.marketTotal, 3);
  });

  it('Versa spends exactly the amount and never sells', () => {
    const plan = planInstrumentContribution(
      candidates, snap.notionalByAssetClass, snap.notionalTotal, snap.marketTotal, targetsByClass, 1000, 1
    );
    expect(sumAmounts(plan.trades)).toBeCloseTo(1000, 2);
    expect(plan.trades.every((t) => t.amount >= -1e-6)).toBe(true);
    expect(plan.resultingMarketTotal).toBeCloseTo(snap.marketTotal + 1000, 2);
  });

  it('Preleva raises exactly the amount and never buys', () => {
    const plan = planInstrumentWithdrawal(
      candidates, snap.notionalByAssetClass, snap.notionalTotal, snap.marketTotal, targetsByClass, 500, 1
    );
    expect(sumAmounts(plan.trades)).toBeCloseTo(-500, 2);
    expect(plan.trades.every((t) => t.amount <= 1e-6)).toBe(true);
    expect(plan.resultingMarketTotal).toBeCloseTo(snap.marketTotal - 500, 2);
  });
});

describe('multi-instrument convergence', () => {
  it('closes the class gaps across three instruments (Versa)', () => {
    const a = makeAsset({ assetClass: 'equity', quantity: 1, currentPrice: 1000 });               // eq 1000
    const b = makeAsset({ assetClass: 'bonds', quantity: 1, currentPrice: 1000 });                // bd 1000
    const c = makeAsset({ assetClass: 'equity', quantity: 1, currentPrice: 1000, leverageRatio: 2 }); // eq notional 2000
    const candidates = [a, b, c];
    const snap = snapshotOf(candidates); // market 3000, eq notional 3000, bd 1000, total 4000

    const plan = planInstrumentContribution(
      candidates, snap.notionalByAssetClass, snap.notionalTotal, snap.marketTotal, { equity: 100, bonds: 60 }, 1000, 1.6
    );

    // marketAfterTrade = 4000 → targets: equity 4000, bonds 2400 (leverage 1.6).
    // The solver should move toward those; assert it gets meaningfully closer than the start.
    expect(sumAmounts(plan.trades)).toBeCloseTo(1000, 1);
    expect(plan.resultingNotionalByAssetClass.bonds).toBeGreaterThan(1000); // bonds were far under target
    expect(plan.resultingLeverageRatio).toBeGreaterThan(1); // moved above the naive 1x fill
  });
});

describe('leverage tie-breaker moves the result', () => {
  it('a higher target leverage yields a higher resulting leverage, all else equal', () => {
    // Over-complete instrument set (4 instruments, 2 classes) leaves the class targets a null
    // space; the euro-scaled leverage term selects within it.
    const a = makeAsset({ assetClass: 'equity', quantity: 1, currentPrice: 1000 });                 // eq 1x
    const b = makeAsset({ assetClass: 'equity', quantity: 1, currentPrice: 1000, leverageRatio: 3 }); // eq 3x
    const c = makeAsset({ assetClass: 'bonds', quantity: 1, currentPrice: 1000 });                  // bd 1x
    const d = makeAsset({ assetClass: 'bonds', quantity: 1, currentPrice: 1000, leverageRatio: 3 }); // bd 3x
    const candidates = [a, b, c, d];
    const snap = snapshotOf(candidates);
    const targetsByClass = { equity: 100, bonds: 60 };

    const low = planInstrumentContribution(
      candidates, snap.notionalByAssetClass, snap.notionalTotal, snap.marketTotal, targetsByClass, 1000, 1.2
    );
    const high = planInstrumentContribution(
      candidates, snap.notionalByAssetClass, snap.notionalTotal, snap.marketTotal, targetsByClass, 1000, 2.5
    );

    expect(high.resultingLeverageRatio).toBeGreaterThan(low.resultingLeverageRatio);
  });
});

describe('an instrument created for the plan and never bought', () => {
  const stocks = makeAsset({ id: 'stocks', assetClass: 'equity', subCategory: 'Mondo', currentPrice: 60000 });
  const bonds = makeAsset({ id: 'bonds', assetClass: 'bonds', subCategory: 'Brevi', currentPrice: 40000 });
  const fund = makeAsset({
    id: 'fund', quantity: 0, createdEmpty: true, currentPrice: 35, leverageRatio: 1.5,
    composition: [
      { assetClass: 'equity', percentage: 60, subCategory: 'Efficiente' },
      { assetClass: 'bonds', percentage: 40, subCategory: 'Efficiente' },
    ],
  });
  const targets = { equity: 62, bonds: 46 };
  const subTargets = { 'equity:Mondo': 77, 'equity:Efficiente': 23, 'bonds:Brevi': 79, 'bonds:Efficiente': 21 };
  const amountOf = (plan: { trades: { assetId: string; amount: number }[] }, id: string) =>
    plan.trades.find((trade) => trade.assetId === id)?.amount ?? 0;
  const rebalance = (assets: Asset[], classTargets: Record<string, number>, subs: Record<string, number>, leverage: number) => {
    const snap = snapshotOf(assets);
    return planInstrumentRebalance(assets, snap.notionalByAssetClass, snap.notionalTotal, snap.marketTotal, classTargets, leverage, subCategoriesOf(assets, subs));
  };

  it('turns the engine on when the targets ask for leverage, and only then', () => {
    expect(needsLeverageEngine(false, 1.08, [stocks, bonds, fund])).toBe(true);
    expect(needsLeverageEngine(false, 1, [stocks, bonds, fund])).toBe(false);
    expect(needsLeverageEngine(false, 1.08, [stocks, bonds])).toBe(false);
    expect(needsLeverageEngine(false, 1.08, [stocks, bonds, { ...fund, leverageRatio: undefined }])).toBe(false);
    // Bought and sold out: the trade wrote its cost, and nothing waits to be bought.
    expect(needsLeverageEngine(false, 1.08, [stocks, bonds, { ...fund, averageCost: 30 }])).toBe(false);
    expect(needsLeverageEngine(true, 1, [stocks])).toBe(true);
  });

  it('is bought with the money of what is sold, whatever its own price', () => {
    const plan = rebalance([stocks, bonds, { ...fund, currentPrice: 0 }], targets, subTargets, 1.08);
    // 8.000 € of exposure missing at half a euro per euro of the fund, all paid by the sales.
    expect(Math.abs(amountOf(plan, 'fund') - 16000)).toBeLessThan(200);
    expect(amountOf(plan, 'stocks')).toBeLessThan(0);
    expect(sumAmounts(plan.trades)).toBeCloseTo(0, 2);
    expect(Math.abs(plan.resultingNotionalByAssetClass.equity - 62000)).toBeLessThan(100);
    expect(Math.abs(plan.resultingNotionalByAssetClass.bonds - 46000)).toBeLessThan(100);
    expect(plan.resultingLeverageRatio).toBeCloseTo(1.08, 2);
  });

  it('is not a candidate once sold out, in a class the targets do not want, or where what is held already serves', () => {
    const soldOut = rebalance([stocks, bonds, { ...fund, holdingStartDate: new Date(0) }], targets, subTargets, 1.08);
    expect(amountOf(soldOut, 'fund')).toBe(0);

    // Two euros of exposure per euro, nine tenths of it wanted: still not bought for the tenth that is not.
    const mostlyStocks = { ...fund, leverageRatio: 2, composition: [{ assetClass: 'equity' as const, percentage: 90 }, { assetClass: 'bonds' as const, percentage: 10 }] };
    const unwanted = rebalance([stocks, mostlyStocks], { equity: 110, bonds: 0 }, {}, 1.1);
    expect(amountOf(unwanted, 'fund')).toBe(0);

    const elsewhere = { ...fund, composition: fund.composition!.map((leg) => ({ ...leg, subCategory: 'Altrove' })) };
    expect(amountOf(rebalance([stocks, bonds, elsewhere], targets, subTargets, 1.08), 'fund')).toBe(0);

    const twin = makeAsset({ id: 'twin', quantity: 0, createdEmpty: true, assetClass: 'bonds', subCategory: 'Brevi' });
    const other = makeAsset({ id: 'other', quantity: 0, createdEmpty: true, assetClass: 'bonds', subCategory: 'Lunghi' });
    const plain = rebalance([stocks, bonds, twin, other], { equity: 50, bonds: 50 }, { 'bonds:Brevi': 80, 'bonds:Lunghi': 20 }, 1);
    const served = rebalance([stocks, bonds, twin], { equity: 50, bonds: 50 }, { 'bonds:Brevi': 100 }, 1);
    expect(amountOf(served, 'bonds')).toBeCloseTo(10000, -2);
    expect(amountOf(served, 'twin')).toBe(0);
    expect(amountOf(plain, 'other')).toBeCloseTo(10000, -2);
  });

  it('pays with the classes the targets name, never with a house or a coin they do not', () => {
    const house = makeAsset({ id: 'house', type: 'realestate', assetClass: 'realestate', currentPrice: 200000 });
    const coin = makeAsset({ id: 'coin', type: 'crypto', assetClass: 'crypto', currentPrice: 5000 });
    const assets = [stocks, bonds, house, coin, fund];
    const plan = rebalance(assets, { equity: 30, bonds: 20, crypto: 0 }, {}, 1.1);
    expect(amountOf(plan, 'house')).toBe(0);
    expect(amountOf(plan, 'coin')).toBeCloseTo(-5000, 0);
    expect(sumAmounts(plan.trades)).toBeCloseTo(0, 2);
    const snap = snapshotOf(assets);
    const more = planInstrumentContribution(assets, snap.notionalByAssetClass, snap.notionalTotal, snap.marketTotal, { equity: 10, bonds: 10 }, 1000, 1.1);
    expect(amountOf(more, 'house') + amountOf(more, 'coin')).toBe(0);
  });

  it('is never sold by a withdrawal, which spends only what is held', () => {
    const snap = snapshotOf([stocks, bonds, fund]);
    const plan = planInstrumentWithdrawal([stocks, bonds, fund], snap.notionalByAssetClass, snap.notionalTotal, snap.marketTotal, targets, 5000, 1.08, subCategoriesOf([stocks, bonds], subTargets));
    expect(amountOf(plan, 'fund')).toBe(0);
    expect(sumAmounts(plan.trades)).toBeCloseTo(-5000, 2);
  });
});

describe('the sub-categories decide through which instruments a class moves', () => {
  const world = makeAsset({ id: 'world', assetClass: 'equity', subCategory: 'Mondo', currentPrice: 50000 });
  const small = makeAsset({ id: 'small', assetClass: 'equity', subCategory: 'Small', currentPrice: 2000 });
  const loose = makeAsset({ id: 'loose', assetClass: 'equity', subCategory: 'Altro', currentPrice: 8000 });
  const bonds = makeAsset({ id: 'bonds', assetClass: 'bonds', currentPrice: 40000 });
  const assets = [world, small, loose, bonds];
  const subs = subCategoriesOf(assets, { 'equity:Mondo': 80, 'equity:Small': 20 });
  const plan = (equity: number, held = assets) => {
    const snap = snapshotOf(assets);
    const result = planInstrumentRebalance(held, snap.notionalByAssetClass, snap.notionalTotal, snap.marketTotal, { equity, bonds: 100 - equity }, 1, subs);
    return Object.fromEntries(result.trades.map((trade) => [trade.assetId, trade.amount]));
  };

  it('buys into the one under its weight', () => {
    const trades = plan(65);
    // Equity +5.000: Mondo wants 52.000 of 65.000 (2.000 short), Small 13.000 (11.000 short).
    expect(trades.small / 5000).toBeCloseTo(11 / 13, 1);
    expect(trades.world / 5000).toBeCloseTo(2 / 13, 1);
    expect(trades.loose ?? 0).toBe(0);
  });

  it('sells from what is above its weight, what has none included', () => {
    const trades = plan(50);
    // Equity −10.000: Mondo is 10.000 above its 40.000, the untargeted 8.000 above nothing.
    expect(trades.small ?? 0).toBe(0);
    expect(trades.world / -10000).toBeCloseTo(10 / 18, 1);
    expect(trades.loose / -10000).toBeCloseTo(8 / 18, 1);
  });

  it('never swaps two sub-categories of a class that is already on target', () => {
    expect(plan(60)).toEqual({});
    // Not even through a fund of two classes, which no netting can undo.
    const fund = makeAsset({
      id: 'fund', quantity: 0, createdEmpty: true, leverageRatio: 1.5,
      composition: [{ assetClass: 'equity', percentage: 60, subCategory: 'Small' }, { assetClass: 'bonds', percentage: 40 }],
    });
    expect(plan(60, [world, loose, bonds, fund])).toEqual({});
  });

  it('brings the class to its target even when the part above its weight cannot be sold', () => {
    const trades = plan(50, [small, loose, bonds]); // `world` is frozen: in the figures, not among the candidates
    expect(Math.abs(trades.small + trades.loose + 10000)).toBeLessThan(150);
    expect(trades.loose).toBeCloseTo(-8000, -2);
  });
});

// Owner, 2026-12-07: a fund that sits in several classes WITHOUT leverage (a 60/40) is one order at the broker.
// The class plan reads its legs as separate holdings and could sell one and buy the other; the engine trades
// whole instruments. Mutations that turn it red: the gate left to leverage alone; a pension fund or a sold-out
// fund switching the planner of a portfolio that has no fund to trade.
describe('planEngineFor — which plan a portfolio gets', () => {
  const stocks = makeAsset({ id: 'stocks', currentPrice: 30000 });
  const mixed = makeAsset({ id: 'mixed', currentPrice: 50000, composition: [{ assetClass: 'equity', percentage: 60 }, { assetClass: 'bonds', percentage: 40 }] });

  it('hands a held fund of several classes to the engine, as «composite»: no leverage is in play', () => {
    expect(planEngineFor(false, 1, [stocks, mixed])).toBe('composite');
    // Two legs of ONE class under two sub-categories are two rows of the plan all the same.
    const twoSleeves = { ...mixed, composition: [{ assetClass: 'equity' as const, percentage: 60, subCategory: 'Mondo' }, { assetClass: 'equity' as const, percentage: 40, subCategory: 'Small' }] };
    expect(planEngineFor(false, 1, [stocks, twoSleeves])).toBe('composite');
  });

  it('keeps the class plan without one: plain instruments, a fund not held, one leg, a pension fund', () => {
    expect(planEngineFor(false, 1, [stocks])).toBeNull();
    expect(planEngineFor(false, 1, [stocks, { ...mixed, quantity: 0 }])).toBeNull();
    expect(planEngineFor(false, 1, [stocks, { ...mixed, composition: [{ assetClass: 'equity', percentage: 100 }] }])).toBeNull();
    // A pension fund is looked through by composition and never traded leg by leg: it does not choose the planner.
    expect(planEngineFor(false, 1, [stocks, { ...mixed, type: 'pensionFund' }])).toBeNull();
  });

  it('says «leverage» wherever `needsLeverageEngine` does, a composite held or not', () => {
    expect(planEngineFor(true, 1, [stocks, mixed])).toBe('leverage');
    expect(planEngineFor(true, 1, [stocks])).toBe('leverage');
    const waiting = makeAsset({ id: 'waiting', quantity: 0, createdEmpty: true, leverageRatio: 1.5 });
    expect(planEngineFor(false, 1.08, [stocks, mixed, waiting])).toBe('leverage');
  });
});

// The band (2026-12-07): the class plan leaves a class inside the band alone; the engine, asked for a plain
// fund, must too. Mutation that turns it red: the in-band class given `low = high = target`.
describe('planInstrumentRebalance with classes inside the band', () => {
  const stocks = makeAsset({ id: 'stocks', currentPrice: 60000 });
  const bonds = makeAsset({ id: 'bonds', assetClass: 'bonds', currentPrice: 30000 });
  const gold = makeAsset({ id: 'gold', assetClass: 'commodity', currentPrice: 5400 });
  const coin = makeAsset({ id: 'coin', assetClass: 'crypto', currentPrice: 4600 });
  const assets = [stocks, bonds, gold, coin];
  const snap = snapshotOf(assets);
  const amountOf = (plan: { trades: { assetId: string; amount: number }[] }, id: string) => plan.trades.find((trade) => trade.assetId === id)?.amount ?? 0;

  it('does not close a gap that is inside the band, and still closes the ones outside', () => {
    // Azioni 60% → 50 and Obbligazioni 30% → 40,1 are outside; Materie Prime 5,4% → 5 and Cripto 4,6% → 4,9 inside.
    const targets = { equity: 50, bonds: 40.1, commodity: 5, crypto: 4.9 };
    const exact = planInstrumentRebalance(assets, snap.notionalByAssetClass, snap.notionalTotal, snap.marketTotal, targets);
    expect([amountOf(exact, 'gold'), amountOf(exact, 'coin')].map(Math.round)).toEqual([-400, 300]);

    const banded = planInstrumentRebalance(assets, snap.notionalByAssetClass, snap.notionalTotal, snap.marketTotal, targets, undefined, {}, { inBand: new Set(['commodity', 'crypto']) });
    // The two outside are closed; the 100 € they leave over come from the class above its target, and nothing else moves.
    expect(Math.round(amountOf(banded, 'stocks'))).toBe(-10000);
    expect(Math.round(amountOf(banded, 'bonds'))).toBe(10100);
    expect(Math.round(amountOf(banded, 'gold'))).toBe(-100);
    expect(amountOf(banded, 'coin')).toBe(0);
    expect(sumAmounts(banded.trades)).toBeCloseTo(0, 2);
  });

  it('moves nothing when every class is inside it', () => {
    const near = { equity: 59, bonds: 31, commodity: 5, crypto: 5 };
    expect(planInstrumentRebalance(assets, snap.notionalByAssetClass, snap.notionalTotal, snap.marketTotal, near).trades.length).toBeGreaterThan(0);
    const banded = planInstrumentRebalance(assets, snap.notionalByAssetClass, snap.notionalTotal, snap.marketTotal, near, undefined, {}, { inBand: new Set(['equity', 'bonds', 'commodity', 'crypto']) });
    expect(banded.trades).toEqual([]);
  });
});

// The class plan decides HOW MUCH (2026-12-07, found on the guided tour): a rebalance left to the solver alone is
// net-zero among the candidates, and when every class they reach is under its target — the surplus sits where no
// order reaches, a house — it sold the class a little under to feed the one far under. With the class plan's moves
// each class goes where that plan takes it and nothing is sold to feed another. Mutation that turns it red:
// `classMoves` not read by `solve` (the rows back on the percentage targets, the budget back to zero).
describe('planInstrumentRebalance with the class plan’s moves (classMoves)', () => {
  //   100.000 € allocated, 70.000 of them in a class with no target and nothing to trade.
  //   STOCKS 10.000 · BONDS 2.000 · COIN 8.000 · MIX 10.000 (60/40): equity 16.000, bonds 6.000, crypto 8.000.
  const stocks = makeAsset({ id: 'stocks', currentPrice: 10000 });
  const bonds = makeAsset({ id: 'bonds', assetClass: 'bonds', currentPrice: 2000 });
  const coin = makeAsset({ id: 'coin', assetClass: 'crypto', currentPrice: 8000 });
  const mix = makeAsset({ id: 'mix', currentPrice: 10000, composition: [{ assetClass: 'equity', percentage: 60 }, { assetClass: 'bonds', percentage: 40 }] });
  const assets = [stocks, bonds, coin, mix];
  const snap = snapshotOf(assets);
  const TOTAL = 100000;
  const targets = { equity: 60, bonds: 30, crypto: 10 };
  const amountOf = (plan: { trades: { assetId: string; amount: number }[] }, id: string) => plan.trades.find((trade) => trade.assetId === id)?.amount ?? 0;

  it('sells nothing that is under its target, and buys what the class plan buys', () => {
    // Alone, the solver sells the coin (8% against 10%) to buy equity (16% against 60%).
    const alone = planInstrumentRebalance(assets, snap.notionalByAssetClass, snap.notionalTotal, TOTAL, targets, undefined, {}, { inBand: new Set(['crypto']), byValue: true });
    expect(amountOf(alone, 'coin')).toBeLessThan(-1000);

    // The class plan: Azioni +44.000, Obbligazioni +24.000, Criptovalute inside the band.
    const classMoves = { equity: 44000, bonds: 24000 };
    const plan = planInstrumentRebalance(assets, snap.notionalByAssetClass, snap.notionalTotal, TOTAL, targets, undefined, {}, { inBand: new Set(['crypto']), byValue: true, classMoves });
    for (const trade of plan.trades) expect(trade.amount).toBeGreaterThan(0);
    expect(amountOf(plan, 'coin')).toBe(0);
    expect(sumAmounts(plan.trades)).toBeCloseTo(68000, 0);
    expect(plan.resultingNotionalByAssetClass.equity).toBeCloseTo(60000, -1);
    expect(plan.resultingNotionalByAssetClass.bonds).toBeCloseTo(30000, -1);
    expect(plan.resultingNotionalByAssetClass.crypto).toBeCloseTo(8000, 6);
  });

  it('a sale matched by a purchase stays net-zero, and the fund is still one order', () => {
    // On the instruments alone (30.000 €): equity 16.000 (53,3%) against 40%, bonds 6.000 (20%) against 33,3%.
    const classMoves = { equity: -4000, bonds: 4000 };
    const plan = planInstrumentRebalance(assets, snap.notionalByAssetClass, snap.notionalTotal, snap.marketTotal, { equity: 40, bonds: 33.3, crypto: 26.7 }, undefined, {}, { inBand: new Set(['crypto']), byValue: true, classMoves });
    expect(sumAmounts(plan.trades)).toBeCloseTo(0, 2);
    expect(plan.resultingNotionalByAssetClass.equity).toBeCloseTo(12000, -1);
    expect(plan.resultingNotionalByAssetClass.bonds).toBeCloseTo(10000, -1);
    expect(amountOf(plan, 'coin')).toBe(0);
  });

  it('a move no candidate can carry is not money to place', () => {
    // The class plan sells 4.000 € of equity into a liquidity no instrument holds: the 4.000 € leave, nothing else is bought.
    const classMoves = { equity: -4000, cash: 4000 };
    const plan = planInstrumentRebalance(assets, snap.notionalByAssetClass, snap.notionalTotal, snap.marketTotal, { equity: 40, bonds: 20, crypto: 26.7, cash: 13.3 }, undefined, {}, { inBand: new Set(['bonds', 'crypto']), byValue: true, classMoves });
    expect(sumAmounts(plan.trades)).toBeCloseTo(-4000, 0);
    expect(plan.resultingNotionalByAssetClass.equity).toBeCloseTo(12000, -1);
    expect(plan.resultingNotionalByAssetClass.bonds).toBeCloseTo(6000, -1);
    expect(amountOf(plan, 'coin')).toBe(0);
  });

  // Review of 2026-12-07. The moves were point targets and their DIRECTION was never read: a fund that is the only
  // way to a class the plan buys and to one it sells was bought as a trade-off, and the class the plan sells grew.
  // Mutation that turns both red: the loop over `wrongWay` removed from `planInstrumentRebalance`.
  it('never moves a class against the class plan: a fund alone in a class to buy and one to sell stays where it is', () => {
    //   SOLO 50.000 (60/40) and an account of 50.000: equity 30.000, bonds 20.000, cash 50.000.
    const solo = makeAsset({ id: 'solo', currentPrice: 50000, composition: [{ assetClass: 'equity', percentage: 60 }, { assetClass: 'bonds', percentage: 40 }] });
    const account = makeAsset({ id: 'account', assetClass: 'cash', currentPrice: 50000 });
    const held = [solo, account];
    const own = snapshotOf(held);
    const classMoves = { equity: 10000, bonds: -5000, cash: -5000 };
    const plan = planInstrumentRebalance(held, own.notionalByAssetClass, own.notionalTotal, own.marketTotal, { equity: 40, bonds: 15, cash: 45 }, undefined, {}, { inBand: new Set(), byValue: true, classMoves });
    expect(plan.resultingNotionalByAssetClass.bonds).toBeLessThanOrEqual(20000);
    expect(plan.resultingNotionalByAssetClass.equity).toBeGreaterThanOrEqual(30000);
    expect(plan.resultingNotionalByAssetClass.cash).toBeGreaterThanOrEqual(45000);
    expect(plan.trades).toEqual([]);
  });

  // Second review of 2026-12-07. Two plain funds of one leaf are ONE decision (`byValue`) and the small one's share
  // is dust, folded into the large one: read back, only the large one had traded, only it was closed, the group
  // stayed open through its twin and bought again — against the class plan, until the pass cap. Mutation that
  // turns it red: the side closed for the instrument alone, not for the instruments of its exposure.
  it('closes a side for every instrument of the same exposure: a twin whose share was dust keeps nothing open', () => {
    //   FUND 10.000 (50/50), E1 499 and E2 1 of plain equity: equity 5.500, bonds 5.000.
    const fund = makeAsset({ id: 'fund', currentPrice: 10000, composition: [{ assetClass: 'equity', percentage: 50 }, { assetClass: 'bonds', percentage: 50 }] });
    const e1 = makeAsset({ id: 'e1', currentPrice: 499 });
    const e2 = makeAsset({ id: 'e2', currentPrice: 1 });
    const held = [fund, e1, e2];
    const own = snapshotOf(held);
    const classMoves = { equity: -1000, bonds: 2000 };
    const plan = planInstrumentRebalance(held, own.notionalByAssetClass, own.notionalTotal, own.marketTotal, { equity: 43, bonds: 57 }, undefined, {}, { inBand: new Set(), byValue: true, classMoves });
    expect(plan.resultingNotionalByAssetClass.equity).toBeLessThanOrEqual(5500);
    expect(amountOf(plan, 'e1')).toBeLessThanOrEqual(0);
    expect(amountOf(plan, 'e2')).toBeLessThanOrEqual(0);
  });

  it('the same fund is still bought when a plain instrument carries the sale beside it', () => {
    //   SOLO 50.000 (60/40), BOND 30.000 and an account of 20.000: equity 30.000, bonds 50.000, cash 20.000.
    const solo = makeAsset({ id: 'solo', currentPrice: 50000, composition: [{ assetClass: 'equity', percentage: 60 }, { assetClass: 'bonds', percentage: 40 }] });
    const bond = makeAsset({ id: 'bond', assetClass: 'bonds', currentPrice: 30000 });
    const account = makeAsset({ id: 'account', assetClass: 'cash', currentPrice: 20000 });
    const held = [solo, bond, account];
    const own = snapshotOf(held);
    const classMoves = { equity: 6000, bonds: -6000 };
    const plan = planInstrumentRebalance(held, own.notionalByAssetClass, own.notionalTotal, own.marketTotal, { equity: 36, bonds: 44, cash: 20 }, undefined, {}, { inBand: new Set(['cash']), byValue: true, classMoves });
    // 10.000 € of the fund bring 6.000 of equity and 4.000 of bonds: the bond fund sells 10.000.
    expect(amountOf(plan, 'solo')).toBeCloseTo(10000, -1);
    expect(amountOf(plan, 'bond')).toBeCloseTo(-10000, -1);
    expect(plan.resultingNotionalByAssetClass.equity).toBeCloseTo(36000, -1);
    expect(plan.resultingNotionalByAssetClass.bonds).toBeCloseTo(44000, -1);
  });

  // 2026-12-08. A fund the loop closed on both sides is named with the two classes that hold it still, so the
  // Piano can say why it has no order. Mutation that turns it red: `heldBack` not filled.
  it('names the fund it leaves where it is, with the class to buy and the class to sell', () => {
    const solo = makeAsset({ id: 'solo', ticker: 'SOLO', currentPrice: 50000, composition: [{ assetClass: 'equity', percentage: 60 }, { assetClass: 'bonds', percentage: 40 }] });
    const account = makeAsset({ id: 'account', assetClass: 'cash', currentPrice: 50000 });
    const held = [solo, account];
    const own = snapshotOf(held);
    const classMoves = { equity: 10000, bonds: -5000, cash: -5000 };
    const plan = planInstrumentRebalance(held, own.notionalByAssetClass, own.notionalTotal, own.marketTotal, { equity: 40, bonds: 15, cash: 45 }, undefined, {}, { inBand: new Set(), byValue: true, classMoves });
    expect(plan.heldBack).toEqual([expect.objectContaining({ assetId: 'solo', ticker: 'SOLO', toBuy: ['equity'], toSell: ['bonds'] })]);
  });

  it('names no fund when the plan found its way with it', () => {
    const solo = makeAsset({ id: 'solo', currentPrice: 50000, composition: [{ assetClass: 'equity', percentage: 60 }, { assetClass: 'bonds', percentage: 40 }] });
    const bond = makeAsset({ id: 'bond', assetClass: 'bonds', currentPrice: 30000 });
    const held = [solo, bond];
    const own = snapshotOf(held);
    const plan = planInstrumentRebalance(held, own.notionalByAssetClass, own.notionalTotal, own.marketTotal, { equity: 45, bonds: 55 }, undefined, {}, { inBand: new Set(), byValue: true, classMoves: { equity: 6000, bonds: -6000 } });
    expect(plan.heldBack ?? []).toEqual([]);
  });
});

// 2026-12-08 (owner: «perché non risolviamo anche i limiti già noti?»). With leverage in play Ribilancia was a
// trade at zero net cash toward the percentages, with no band and no cap on a sale: it sold a class under its
// target to feed one further under when the surplus sat where no order reaches, and it moved the classes the
// band calls in line. Now the class plan decides how much and which way here too (`classMoves`), and what the
// orders cost is left free (`outsideCash`): a euro of a 2× carries two of exposure, so the moves do not fix it.
describe('planInstrumentRebalance with leverage and the class plan’s moves (outsideCash)', () => {
  const lev = (overrides: Partial<Asset>) => makeAsset({ leverageRatio: 2, ...overrides });
  const amountOf = (plan: { trades: { assetId: string; amount: number }[] }, id: string) => plan.trades.find((trade) => trade.assetId === id)?.amount ?? 0;

  // Mutation that turns it red: the leverage row reading the money added (coefficient `leverage − L`) — to keep
  // 1,05× on the larger total it buys the 90/60 too, with money that comes from outside.
  it('buys what the class plan buys when the surplus sits where no order reaches: no sale, the class in line untouched', () => {
    //   STOCKS 10.000, BONDS 2.000, COIN 8.000, FUND 10.000 (90/60) — and 70.000 in an account no order reaches.
    //   Equity 19.000, bonds 8.000, crypto 8.000, cash 70.000: 105.000 of exposure on 100.000.
    const stocks = makeAsset({ id: 'stocks', currentPrice: 10000 });
    const bonds = makeAsset({ id: 'bonds', assetClass: 'bonds', currentPrice: 2000 });
    const coin = makeAsset({ id: 'coin', assetClass: 'crypto', currentPrice: 8000 });
    const fund = makeAsset({ id: 'fund', currentPrice: 10000, leverageRatio: 1.5, composition: [{ assetClass: 'equity', percentage: 60 }, { assetClass: 'bonds', percentage: 40 }] });
    const held = [stocks, bonds, coin, fund];
    const own = snapshotOf(held);
    const notional = { ...own.notionalByAssetClass, cash: 70000 };
    const plan = planInstrumentRebalance(
      held, notional, own.notionalTotal + 70000, own.marketTotal + 70000,
      { equity: 60, bonds: 35, crypto: 10, cash: 0 }, 1.05, {},
      { inBand: new Set(['crypto']), classMoves: { equity: 41000, bonds: 27000 }, outsideCash: true },
    );
    expect(plan.trades.every((trade) => trade.amount > 0)).toBe(true);
    expect(amountOf(plan, 'coin')).toBe(0);
    expect(Math.abs(plan.resultingNotionalByAssetClass.equity - 60000)).toBeLessThan(300);
    expect(Math.abs(plan.resultingNotionalByAssetClass.bonds - 35000)).toBeLessThan(300);
    // No order has leverage to add: the fund stays. The account is one no order reaches (frozen): it pays for
    // nothing — fourth review of 2026-12-08 — so the 68.000 € come from outside, and the 5.000 € of borrowed
    // exposure sit on 168.000.
    expect(amountOf(plan, 'fund')).toBe(0);
    expect(plan.liquidityUsed).toBe(0);
    expect(plan.liquidityAvailable).toBe(0);
    expect(Math.abs(plan.newMoney! - 68000)).toBeLessThan(400);
    expect(Math.abs(plan.resultingMarketTotal - 168000)).toBeLessThan(400);
    expect(plan.resultingNotionalByAssetClass.cash).toBe(70000);
    expect(plan.resultingLeverageRatio).toBeCloseTo(173 / 168, 2);
  });

  // Two reviews of 2026-12-08. Read as liquidity whatever the portfolio held, the net cash printed 1,14× over
  // 285.000 € of purchases on 8.000 of cash; read as new money always, the leverage sat on a larger capital than
  // the classes' percentages beside it. One reading: the money the orders ask for comes from the liquidity the
  // allocation holds above its target (the owner, same day: never under it), and beyond it from outside; what they
  // free stays in it. Mutation that turns it red: the read-back with every euro of net cash as new money
  // (`budget = Σx`).
  it('reads the plan at constant capital: the money no sale pays for comes from the liquidity held above its target, which the class then shows', () => {
    //   LEV 5.000 (2×), BOND 30.000, an account of 15.000 against a target of 13% — in line, 2.000 € above it — and
    //   50.000 of equity no order reaches. 105.000 on 100.000.
    const lev2 = lev({ id: 'lev', currentPrice: 5000 });
    const bond = makeAsset({ id: 'bond', assetClass: 'bonds', currentPrice: 30000 });
    const conto = makeAsset({ id: 'conto', type: 'cash', assetClass: 'cash', currentPrice: 15000 });
    const held = [lev2, bond, conto];
    const own = snapshotOf(held);
    const notional = { ...own.notionalByAssetClass, equity: own.notionalByAssetClass.equity + 50000 };
    const plan = planInstrumentRebalance(
      held, notional, own.notionalTotal + 50000, own.marketTotal + 50000, { equity: 40, bonds: 37, cash: 13 }, 1.05, {},
      { inBand: new Set(['cash']), classMoves: { equity: -10000, bonds: 7000 }, outsideCash: true },
    );
    expect(plan.trades.map((trade) => [trade.assetId, Math.round(trade.amount / 100) * 100])).toEqual([['bond', 7000], ['lev', -5000]]);
    // 2.000 € come from the account: 50.000 + 37.000 + 13.000 of exposure on 100.000, and the class sits on its target.
    expect(Math.abs(plan.liquidityUsed! - 2000)).toBeLessThan(200);
    expect(plan.liquidityAvailable).toBe(2000);
    expect(plan.newMoney).toBe(0);
    expect(plan.resultingMarketTotal).toBe(100000);
    expect(Math.abs(plan.resultingNotionalByAssetClass.cash - 13000)).toBeLessThan(200);
    const exposure = Object.values(plan.resultingNotionalByAssetClass).reduce((sum, value) => sum + value, 0);
    expect(plan.resultingLeverageRatio).toBeCloseTo(exposure / plan.resultingMarketTotal, 6);
    expect(plan.resultingLeverageRatio).toBeCloseTo(1, 2);
  });

  // Mutation that turns it red: the liquidity not capped at what the allocation holds above its target.
  it('beyond the liquidity above its target the money is new: the capital grows by it, and the leverage is read on that', () => {
    //   20.000 € of bonds, 4.000 € in the account against a target of 2%: 5.000 from the sale, 2.000 from the
    //   account, 13.000 from outside.
    const lev2 = lev({ id: 'lev', currentPrice: 5000 });
    const bond = makeAsset({ id: 'bond', assetClass: 'bonds', currentPrice: 30000 });
    const conto = makeAsset({ id: 'conto', type: 'cash', assetClass: 'cash', currentPrice: 4000 });
    const held = [lev2, bond, conto];
    const own = snapshotOf(held);
    const notional = { ...own.notionalByAssetClass, equity: own.notionalByAssetClass.equity + 61000 };
    const plan = planInstrumentRebalance(
      held, notional, own.notionalTotal + 61000, own.marketTotal + 61000, { equity: 61, bonds: 50, cash: 2 }, 1.15, {},
      { inBand: new Set(['cash']), classMoves: { equity: -10000, bonds: 20000 }, outsideCash: true },
    );
    expect(plan.trades.map((trade) => [trade.assetId, Math.round(trade.amount / 100) * 100])).toEqual([['bond', 20000], ['lev', -5000]]);
    expect(Math.abs(plan.liquidityUsed! - 2000)).toBeLessThan(1);
    expect(plan.liquidityAvailable).toBe(2000);
    expect(Math.abs(plan.newMoney! - 13000)).toBeLessThan(200);
    expect(Math.abs(plan.resultingMarketTotal - 113000)).toBeLessThan(200);
    // 61.000 + 50.000 + 2.000 of exposure on 113.000.
    expect(plan.resultingLeverageRatio).toBeCloseTo(1, 2);
  });

  // Mutation that turns it red: the proceeds nothing takes read as money that leaves the capital.
  it('what a sale frees with nothing to buy stays in the liquidity: the capital is the same, the cash class larger', () => {
    //   LEV 10.000 (2×), BOND 30.000 — and 30.000 of equity no order reaches: equity 50.000, 15.000 over.
    const lev2 = lev({ id: 'lev', currentPrice: 10000 });
    const bond = makeAsset({ id: 'bond', assetClass: 'bonds', currentPrice: 30000 });
    const held = [lev2, bond];
    const own = snapshotOf(held);
    const notional = { ...own.notionalByAssetClass, equity: own.notionalByAssetClass.equity + 30000, cash: 0 };
    const plan = planInstrumentRebalance(
      held, notional, own.notionalTotal + 30000, own.marketTotal + 30000, { equity: 50, bonds: 43, cash: 0 }, 0.93, {},
      { inBand: new Set(['bonds', 'cash']), classMoves: { equity: -15000 }, outsideCash: true },
    );
    expect(plan.trades.map((trade) => [trade.assetId, Math.round(trade.amount / 100) * 100])).toEqual([['lev', -7500]]);
    expect(Math.abs(plan.liquidityUsed! + 7500)).toBeLessThan(100);
    expect(plan.newMoney).toBe(0);
    expect(plan.resultingMarketTotal).toBe(70000);
    expect(Math.abs(plan.resultingNotionalByAssetClass.cash - 7500)).toBeLessThan(100);
    // 35.000 + 30.000 + 7.500 on 70.000.
    expect(plan.resultingLeverageRatio).toBeCloseTo(72500 / 70000, 2);
  });

  // Review of 2026-12-08, second round. The pass that takes the classes back to the euro started again with a full
  // step: a sale the leverage had asked of a class in line (below its band's interval) came back as a PURCHASE,
  // inside the interval — a 2× bought where the target asks for less leverage. Mutation that turns it red: the
  // second descent on the first one's box, with no side kept.
  it('never turns an order of the first pass around: a class in line the leverage cannot sell is left alone', () => {
    //   EQ 60.000, BL 15.000 (2× bonds: 30.000), an account of 25.000: 115.000 on 100.000. Equity 5.000 over.
    for (const aim of [1.12, 1]) {
      const eq = makeAsset({ id: 'eq', currentPrice: 60000 });
      const bl = lev({ id: 'bl', assetClass: 'bonds', currentPrice: 15000 });
      const acc = makeAsset({ id: 'acc', type: 'cash', assetClass: 'cash', currentPrice: 25000 });
      const held = [eq, bl, acc];
      const own = snapshotOf(held);
      const plan = planInstrumentRebalance(
        held, own.notionalByAssetClass, own.notionalTotal, own.marketTotal, { equity: 55, bonds: 32, cash: 25 }, aim, {},
        { inBand: new Set(['bonds', 'cash']), classMoves: { equity: -5000 }, outsideCash: true },
      );
      expect(amountOf(plan, 'bl')).toBeLessThanOrEqual(0);
      expect(Math.abs(amountOf(plan, 'eq') + 5000)).toBeLessThan(100);
      // Bonds never leave the interval the band holds them in — from where they are to their target.
      expect(plan.resultingNotionalByAssetClass.bonds).toBeGreaterThan(29900);
      expect(plan.resultingNotionalByAssetClass.bonds).toBeLessThan(30100);
    }
  });

  // Third round. Keeping every order on its side lost a class's move whole when the class has ONE instrument and
  // the leverage had pushed it the other way: a 2× sold 488 € for the leverage where the class plan buys 1.000 €
  // of it — pinned at zero, with nothing saying so. Mutation that turns it red: no second look at the classes
  // the pass left off their move.
  it('lets an order change side when it is the only way the class plan’s move can be made', () => {
    //   LEV 60.000 (2×: 120.000 of equity), BOND 140.000: 260.000 on 200.000. Equity +2.000, bonds −62.000, aim 1,0×.
    const lev2 = lev({ id: 'lev', currentPrice: 60000 });
    const bond = makeAsset({ id: 'bond', assetClass: 'bonds', currentPrice: 140000 });
    const held = [lev2, bond];
    const own = snapshotOf(held);
    const plan = planInstrumentRebalance(
      held, own.notionalByAssetClass, own.notionalTotal, own.marketTotal, { equity: 61, bonds: 39 }, 1, {},
      { inBand: new Set(), classMoves: { equity: 2000, bonds: -62000 }, outsideCash: true },
    );
    expect(Math.abs(amountOf(plan, 'lev') - 1000)).toBeLessThan(50);
    expect(Math.abs(plan.resultingNotionalByAssetClass.equity - 122000)).toBeLessThan(100);
    expect(Math.abs(plan.resultingNotionalByAssetClass.bonds - 78000)).toBeLessThan(100);
  });

  // Third round. The liquidity paid for the purchases even when the class plan BUYS cash: 3.000 € deposited as new
  // money and 5.000 € drawn from the same account, the class at 7,8% against 13 — under where it started.
  // Mutation that turns it red: the liquidity held read without the class plan's move on cash.
  it('never pays from a liquidity the class plan is adding to: the purchases are new money', () => {
    //   EQ 30.000, LEV 10.000 (2×), an account of 10.000 — and 50.000 of bonds no order reaches: 110.000 on 100.000.
    const eq = makeAsset({ id: 'eq', currentPrice: 30000 });
    const lev2 = lev({ id: 'lev', currentPrice: 10000 });
    const conto = makeAsset({ id: 'conto', type: 'cash', assetClass: 'cash', currentPrice: 10000 });
    const held = [eq, lev2, conto];
    const own = snapshotOf(held);
    const notional = { ...own.notionalByAssetClass, bonds: 50000 };
    const plan = planInstrumentRebalance(
      held, notional, own.notionalTotal + 50000, own.marketTotal + 50000, { equity: 55, cash: 13, bonds: 42 }, 1.1, {},
      { inBand: new Set(), classMoves: { equity: 5000, cash: 3000 }, outsideCash: true },
    );
    expect(Math.abs(amountOf(plan, 'conto') - 3000)).toBeLessThan(100);
    expect(plan.liquidityUsed).toBe(0);
    expect(Math.abs(plan.newMoney! - 8000)).toBeLessThan(200);
    expect(Math.abs(plan.resultingNotionalByAssetClass.cash - 13000)).toBeLessThan(100);
    expect(Math.abs(plan.resultingMarketTotal - 108000)).toBeLessThan(200);
  });

  // Fourth round. The same portfolio with the account frozen: no candidate reaches the cash class, the class plan's
  // move on it never arrived, and the 5.000 € of purchases were drawn from an account the plan may not trade — and
  // wanted larger. The liquidity that pays is the one in the accounts the orders can reach.
  // Mutation that turns it red: the liquidity held read on the class (`currentNotionalByAssetClass.cash`).
  it('nor from an account no order reaches: a liquidity the plan cannot trade pays for nothing', () => {
    //   EQ 30.000, LEV 10.000 (2×) — and 50.000 of bonds and an account of 10.000 no order reaches.
    const eq = makeAsset({ id: 'eq', currentPrice: 30000 });
    const lev2 = lev({ id: 'lev', currentPrice: 10000 });
    const held = [eq, lev2];
    const own = snapshotOf(held);
    const notional = { ...own.notionalByAssetClass, bonds: 50000, cash: 10000 };
    const run = (inBand: string[], classMoves: Record<string, number>) =>
      planInstrumentRebalance(
        held, notional, own.notionalTotal + 60000, own.marketTotal + 60000, { equity: 55, cash: 13, bonds: 42 }, 1.1, {},
        { inBand: new Set(inBand), classMoves, outsideCash: true },
      );
    // The class plan buying cash, and the class in line: the account stays as it is either way.
    for (const plan of [run([], { equity: 5000, cash: 3000 }), run(['cash'], { equity: 5000 })]) {
      expect(Math.abs(amountOf(plan, 'eq') - 5000)).toBeLessThan(200);
      expect(plan.liquidityUsed).toBe(0);
      expect(plan.liquidityAvailable).toBe(0);
      expect(Math.abs(plan.newMoney! - 5000)).toBeLessThan(200);
      expect(plan.resultingNotionalByAssetClass.cash).toBe(10000);
      expect(Math.abs(plan.resultingMarketTotal - 105000)).toBeLessThan(200);
    }
  });

  // Fifth round. The liquidity was the accounts', but what the orders took from it was still read on the whole cash
  // class: the cash leg of a fund bought beside an account sold whole gave the account back (4.000 € used of an
  // account left empty), the cash leg of a fund sold shrank an account no order touched (1.000 € used of 3.000).
  // Mutation that turns both red: the accounts' own orders read as the class's (`cashOrders`).
  describe('the liquidity is the accounts’, not the cash leg of a fund', () => {
    const mixed = (currentPrice: number) =>
      makeAsset({ id: 'fund', currentPrice, composition: [{ assetClass: 'equity', percentage: 60 }, { assetClass: 'cash', percentage: 40 }] });

    it('an account sold whole pays for nothing more, whatever cash a fund bought carries', () => {
      //   FUND 10.000 (60 equity / 40 cash), BOND 40.000, an account of 5.000, LEV 10.000 (2× crypto).
      const fund = mixed(10000);
      const bond = makeAsset({ id: 'bond', assetClass: 'bonds', currentPrice: 40000 });
      const conto = makeAsset({ id: 'conto', type: 'cash', assetClass: 'cash', currentPrice: 5000 });
      const lev2 = lev({ id: 'lev', assetClass: 'crypto', currentPrice: 10000 });
      const held = [fund, bond, conto, lev2];
      const own = snapshotOf(held);
      const plan = planInstrumentRebalance(
        held, own.notionalByAssetClass, own.notionalTotal, own.marketTotal, { equity: 18, bonds: 77, cash: 12, crypto: 31 }, 1.13, {},
        { inBand: new Set(['crypto']), classMoves: { equity: 6000, bonds: 10000, cash: -1000 }, outsideCash: true },
      );
      const net = plan.trades.reduce((sum, trade) => sum + trade.amount, 0);
      expect(amountOf(plan, 'conto')).toBeLessThan(-4900);
      expect(amountOf(plan, 'fund')).toBeGreaterThan(5000);
      expect(Math.abs(plan.liquidityUsed!)).toBeLessThan(100);
      expect(plan.liquidityAvailable!).toBeLessThan(100);
      expect(Math.abs(plan.newMoney! - net)).toBeLessThan(100);
    });

    it('an account no order touches pays whole, whatever cash a fund sold carried', () => {
      //   FUND 10.000 (60/40), LEV 5.000 (2× crypto), BOND 20.000, an account of 3.000 — and a frozen one of 5.000:
      //   12.000 € of liquidity against a target of 10% (4.300 €).
      const fund = mixed(10000);
      const lev2 = lev({ id: 'lev', assetClass: 'crypto', currentPrice: 5000 });
      const bond = makeAsset({ id: 'bond', assetClass: 'bonds', currentPrice: 20000 });
      const conto = makeAsset({ id: 'conto', type: 'cash', assetClass: 'cash', currentPrice: 3000 });
      const held = [fund, lev2, bond, conto];
      const own = snapshotOf(held);
      const notional = { ...own.notionalByAssetClass, cash: own.notionalByAssetClass.cash + 5000 };
      const plan = planInstrumentRebalance(
        held, notional, own.notionalTotal + 5000, own.marketTotal + 5000, { equity: 7, bonds: 70, cash: 10, crypto: 23 }, 1.1, {},
        { inBand: new Set(['crypto']), classMoves: { equity: -3000, bonds: 10000, cash: -2000 }, outsideCash: true },
      );
      const net = plan.trades.reduce((sum, trade) => sum + trade.amount, 0);
      expect(amountOf(plan, 'conto')).toBe(0);
      expect(amountOf(plan, 'fund')).toBeLessThan(-4000);
      expect(net).toBeGreaterThan(3500);
      expect(plan.liquidityAvailable).toBe(3000);
      expect(plan.liquidityUsed).toBe(3000);
      expect(Math.abs(plan.newMoney! - (net - 3000))).toBeLessThan(1);
    });
  });

  // The owner on the guided tour of 2026-12-08: a fixed reserve of 15.000 €, the class plan selling the account down
  // to it, and the sentence «usando 2918 € della tua liquidità» beside a row that left the reserve whole. The
  // liquidity pays for what it holds ABOVE its target; under it the money is new.
  // Mutation that turns both red: the liquidity held read without its target.
  describe('the liquidity pays down to its target, never under it', () => {
    //   EQ 30.000, LEV 10.000 (2×), BOND 20.000 and an account: the reserve the targets ask is 15.000 €.
    const portfolio = (account: number) => {
      const eq = makeAsset({ id: 'eq', currentPrice: 30000 });
      const lev2 = lev({ id: 'lev', currentPrice: 10000 });
      const bond = makeAsset({ id: 'bond', assetClass: 'bonds', currentPrice: 20000 });
      const conto = makeAsset({ id: 'conto', type: 'cash', assetClass: 'cash', currentPrice: account });
      const held = [eq, lev2, bond, conto];
      const own = snapshotOf(held);
      const reserve = (15000 / own.marketTotal) * 100;
      // The leverage stays where it is: 10.000 € of borrowed exposure on today's capital.
      const aim = 1 + 10000 / own.marketTotal;
      return { held, own, targets: { equity: (50000 / own.marketTotal) * 100, bonds: (38000 / own.marketTotal) * 100, cash: reserve }, aim };
    };

    it('an account the class plan sells down to the reserve pays nothing more: the rest is new money', () => {
      const { held, own, targets, aim } = portfolio(30000);
      const plan = planInstrumentRebalance(
        held, own.notionalByAssetClass, own.notionalTotal, own.marketTotal, targets, aim, {},
        { inBand: new Set(['equity']), classMoves: { bonds: 18000, cash: -15000 }, outsideCash: true },
      );
      expect(Math.abs(amountOf(plan, 'conto') + 15000)).toBeLessThan(100);
      expect(Math.abs(amountOf(plan, 'bond') - 18000)).toBeLessThan(100);
      expect(Math.abs(plan.liquidityUsed!)).toBeLessThan(100);
      expect(plan.liquidityAvailable!).toBeLessThan(100);
      expect(Math.abs(plan.newMoney! - 3000)).toBeLessThan(200);
      expect(Math.abs(plan.resultingNotionalByAssetClass.cash - 15000)).toBeLessThan(100);
      expect(Math.abs(plan.resultingMarketTotal - 93000)).toBeLessThan(200);
    });

    it('an account in line above the reserve pays the part above it', () => {
      const { held, own, targets, aim } = portfolio(20000);
      const plan = planInstrumentRebalance(
        held, own.notionalByAssetClass, own.notionalTotal, own.marketTotal, targets, aim, {},
        { inBand: new Set(['equity', 'cash']), classMoves: { bonds: 18000 }, outsideCash: true },
      );
      expect(Math.abs(amountOf(plan, 'bond') - 18000)).toBeLessThan(100);
      // 5.000 € from the account — as an order of its own or as liquidity used — and 13.000 from outside.
      expect(Math.abs(plan.liquidityUsed! - amountOf(plan, 'conto') - 5000)).toBeLessThan(200);
      expect(Math.abs(plan.newMoney! - 13000)).toBeLessThan(200);
      expect(Math.abs(plan.resultingNotionalByAssetClass.cash - 15000)).toBeLessThan(200);
    });
  });

  // Review of 2026-12-08, second round. A class that buys while its 2× is sold (the targets ask for less
  // leverage) buys MORE of its plain instruments than its net move: the split among the sub-categories, sized on
  // the net move, left the euros free to refill the sub-category the 2× came out of — already over its weight.
  // Mutation that turns it red: `steerToWeights` not applied.
  it('what a class buys beyond its net move goes to the sub-category under its weight, not back where the 2× was', () => {
    //   WORLD 50.000 and LEV 5.000 (2×) in «World», EM 5.000 in «EM», BOND 40.000: equity 65.000, bonds 40.000.
    const world = makeAsset({ id: 'world', currentPrice: 50000, subCategory: 'World' });
    const em = makeAsset({ id: 'em', currentPrice: 5000, subCategory: 'EM' });
    const lev2 = lev({ id: 'lev', currentPrice: 5000, subCategory: 'World' });
    const bond = makeAsset({ id: 'bond', assetClass: 'bonds', currentPrice: 40000 });
    const held = [world, em, lev2, bond];
    const own = snapshotOf(held);
    const plan = planInstrumentRebalance(
      held, own.notionalByAssetClass, own.notionalTotal, own.marketTotal, { equity: 70, bonds: 30 }, 1,
      subCategoriesOf(held, { 'equity:World': 70, 'equity:EM': 30 }),
      { inBand: new Set(), classMoves: { equity: 5000, bonds: -10000 }, outsideCash: true },
    );
    // Equity 70.000: «World» 49.000 — it holds 60.000, 50.000 once the 2× is sold — and «EM» 21.000.
    expect(Math.abs(amountOf(plan, 'lev') + 5000)).toBeLessThan(200);
    expect(amountOf(plan, 'world')).toBeLessThan(200);
    expect(amountOf(plan, 'em')).toBeGreaterThan(14700);
    expect(Math.abs(plan.resultingNotionalByAssetClass.equity - 70000)).toBeLessThan(300);
    expect(plan.resultingLeverageRatio).toBeCloseTo(1, 2);
  });

  // The same on the way down: a class that sells while its 2× is bought sells MORE of its plain instruments than
  // its net move. Mutation that turns it red: `steerToWeights` on the purchases alone.
  it('what a class sells beyond its net move comes from the sub-category above its weight, after the 2× is in', () => {
    //   WORLD 70.000 in «World», EM 10.000 in «EM» with a 2× of «EM» never bought, BOND 15.000: 95.000 on 95.000.
    //   Equity −5.000, bonds +10.000, the leverage from 95.000 to 100.000 of exposure: LEV +5.000, the 1× −15.000.
    const world = makeAsset({ id: 'world', currentPrice: 70000, subCategory: 'World' });
    const em = makeAsset({ id: 'em', currentPrice: 10000, subCategory: 'EM' });
    const lev2 = lev({ id: 'lev', quantity: 0, createdEmpty: true, subCategory: 'EM' });
    const bond = makeAsset({ id: 'bond', assetClass: 'bonds', currentPrice: 15000 });
    const held = [world, em, lev2, bond];
    const own = snapshotOf(held);
    const plan = planInstrumentRebalance(
      held, own.notionalByAssetClass, own.notionalTotal, own.marketTotal, { equity: (75000 / 95000) * 100, bonds: (25000 / 95000) * 100 }, 100000 / 95000,
      subCategoriesOf(held, { 'equity:World': 80, 'equity:EM': 20 }),
      { inBand: new Set(), classMoves: { equity: -5000, bonds: 10000 }, outsideCash: true },
    );
    // Equity 75.000: «World» 60.000, «EM» 15.000 — which the 2× alone takes to 20.000.
    const worldAfter = 70000 + amountOf(plan, 'world');
    const emAfter = 10000 + amountOf(plan, 'em') + 2 * amountOf(plan, 'lev');
    expect(Math.abs(plan.resultingNotionalByAssetClass.equity - 75000)).toBeLessThan(300);
    expect(Math.abs(worldAfter - 60000)).toBeLessThan(400);
    expect(Math.abs(emAfter - 15000)).toBeLessThan(400);
    expect(plan.resultingLeverageRatio).toBeCloseTo(100000 / 95000, 2);
  });

  // Review of 2026-12-08 (older than the day's change, live on its path): two plain funds of one class and two
  // SUB-CATEGORIES, one sold and one bought, were «a sale and a purchase that undo each other» and netted away —
  // the swap the sub-category weights ask for. Mutation that turns it red: `netOpposingTrades` keyed by class.
  it('keeps a swap between two sub-categories of one class: only the instruments of one leaf undo each other', () => {
    //   WORLD 40.000 and LEV 5.000 (2×) in «World», EM 5.000 in «EM», BOND 35.000 — and 15.000 no order reaches.
    const world = makeAsset({ id: 'world', currentPrice: 40000, subCategory: 'World' });
    const em = makeAsset({ id: 'em', currentPrice: 5000, subCategory: 'EM' });
    const lev2 = lev({ id: 'lev', currentPrice: 5000, subCategory: 'World' });
    const bond = makeAsset({ id: 'bond', assetClass: 'bonds', currentPrice: 35000 });
    const held = [world, em, lev2, bond];
    const own = snapshotOf(held);
    const notional = { ...own.notionalByAssetClass, cash: 15000 };
    const plan = planInstrumentRebalance(
      held, notional, own.notionalTotal + 15000, own.marketTotal + 15000, { equity: 75, bonds: 25, cash: 15 }, 1.15,
      subCategoriesOf(held, { 'equity:World': 70, 'equity:EM': 30 }),
      { inBand: new Set(['cash']), classMoves: { equity: 20000, bonds: -10000 }, outsideCash: true },
    );
    // Equity 75.000: «World» 52.500, «EM» 22.500 — 17.500 € move from one to the other, the 2× carries the rest.
    expect(amountOf(plan, 'em')).toBeGreaterThan(15000);
    expect(amountOf(plan, 'world')).toBeLessThan(-15000);
    expect(Math.abs(plan.resultingNotionalByAssetClass.equity - 75000)).toBeLessThan(300);
    expect(plan.resultingLeverageRatio).toBeCloseTo(1.15, 2);
  });

  // Mutation that turns it red: the same — with the budget fixed at the sum of the moves it buys 20.000 € with
  // money from outside, where a swap of the 1× for the 2× pays for everything.
  it('stays a trade at zero net cash when a swap inside a class pays for the purchases', () => {
    //   VWCE 60.000, LEV 10.000 (2×), BOND 30.000: equity 80.000, bonds 30.000 on 100.000. Targets 90/40.
    const vwce = makeAsset({ id: 'vwce', currentPrice: 60000 });
    const lev2 = lev({ id: 'lev', currentPrice: 10000 });
    const bond = makeAsset({ id: 'bond', assetClass: 'bonds', currentPrice: 30000 });
    const held = [vwce, lev2, bond];
    const own = snapshotOf(held);
    const plan = planInstrumentRebalance(
      held, own.notionalByAssetClass, own.notionalTotal, own.marketTotal, { equity: 90, bonds: 40 }, 1.3, {},
      { inBand: new Set(), classMoves: { equity: 10000, bonds: 10000 }, outsideCash: true },
    );
    expect(Math.abs(sumAmounts(plan.trades))).toBeLessThan(300);
    expect(Math.abs(plan.resultingNotionalByAssetClass.equity - 90000)).toBeLessThan(300);
    expect(Math.abs(plan.resultingNotionalByAssetClass.bonds - 40000)).toBeLessThan(300);
    expect(amountOf(plan, 'vwce')).toBeLessThan(-25000);
    expect(amountOf(plan, 'lev')).toBeGreaterThan(15000);
    expect(plan.resultingLeverageRatio).toBeCloseTo(1.3, 2);
  });

  it('sells what the class plan sells and places the proceeds nowhere: a class in line gets no order', () => {
    //   VWCE 66.000, LEV 2.000 (2×), BOND 32.000: equity 70.000, bonds 32.000 on 100.000. Equity 5.000 over.
    const vwce = makeAsset({ id: 'vwce', currentPrice: 66000 });
    const lev2 = lev({ id: 'lev', currentPrice: 2000 });
    const bond = makeAsset({ id: 'bond', assetClass: 'bonds', currentPrice: 32000 });
    const held = [vwce, lev2, bond];
    const own = snapshotOf(held);
    const plan = planInstrumentRebalance(
      held, own.notionalByAssetClass, own.notionalTotal, own.marketTotal, { equity: 65, bonds: 33.5 }, 0.985, {},
      { inBand: new Set(['bonds']), classMoves: { equity: -5000 }, outsideCash: true },
    );
    expect(amountOf(plan, 'bond')).toBe(0);
    expect(plan.trades.every((trade) => trade.amount < 0)).toBe(true);
    expect(Math.abs(plan.resultingNotionalByAssetClass.equity - 65000)).toBeLessThan(300);
    // The exposure is above the targets': the 2× goes first.
    expect(amountOf(plan, 'lev')).toBeLessThan(-1500);
  });
});

// The solver's residue is not an order (owner, 2026-12-07, on the demo's Piano: «vendi 7 € di IWMO.MI … 1 € di
// AIGA.MI» beside an order of 4.738 €). Mutation that turns it red: `settleDustTrades` returning `x` as it is.
describe('settleDustTrades — an order too small beside the plan’s largest is not an order', () => {
  const free = (x: number[]) => x.map(() => -Infinity);

  it('drops what is under the share of the largest order and hands its euros to the largest order of that side', () => {
    expect(DUST_ORDER_SHARE).toBe(0.005);
    // Largest 5.000 €: the floor is 25 €. −7 and −3 go, and their 10 € of sales join the largest sale.
    expect(settleDustTrades([5000, -4990, -7, -3], free([0, 0, 0, 0]))).toEqual([5000, -5000, 0, 0]);
    // Residue bought: the largest purchase takes it.
    expect(settleDustTrades([4990, -5000, 6, 4], free([0, 0, 0, 0]))).toEqual([5000, -5000, 0, 0]);
  });

  it('never sells more than is held: the euros then come off the largest purchase', () => {
    expect(settleDustTrades([5000, -4990, -7, -3], [0, -4990, -100, -100])).toEqual([4990, -4990, 0, 0]);
  });

  it('keeps the sum of the plan, whatever it drops', () => {
    const x = [1000, 2.5, 1.5, -3];
    const settled = settleDustTrades(x, free(x));
    expect(settled).toEqual([1001, 0, 0, 0]);
    expect(settled.reduce((sum, amount) => sum + amount, 0)).toBeCloseTo(x.reduce((sum, amount) => sum + amount, 0), 9);
  });

  it('leaves a small plan alone: the floor is a share of ITS largest order, never under 50 cents', () => {
    expect(settleDustTrades([60, 40], free([0, 0]))).toEqual([60, 40]);
    expect(settleDustTrades([60, 39.75, 0.25], free([0, 0, 0]))).toEqual([60.25, 39.75, 0]);
    expect(settleDustTrades([], [])).toEqual([]);
  });

  // Review of 2026-12-07. With every order at its bound and none on the other side — Preleva of all that can be
  // sold — the dust was zeroed and handed to nobody: the plan sold less than it said. Mutation: the `else` removed.
  it('an amount no order can take stays an order: the plan never loses euros', () => {
    expect(settleDustTrades([-10000, -30], [-10000, -30])).toEqual([-10000, -30]);
    expect(settleDustTrades([-10000, -30, -500], [-10000, -30, -500])).toEqual([-10000, -30, -500]);
  });

  it('reaches the plan: a withdrawal of everything sells the small position too', () => {
    const big = makeAsset({ id: 'big', currentPrice: 10000 });
    const small = makeAsset({ id: 'small', assetClass: 'bonds', currentPrice: 30 });
    const assets = [big, small];
    const snap = snapshotOf(assets);
    const plan = planInstrumentWithdrawal(assets, snap.notionalByAssetClass, snap.notionalTotal, snap.marketTotal, { equity: 60, bonds: 40 }, 10030);
    expect(sumAmounts(plan.trades)).toBeCloseTo(-10030, 2);
    expect(plan.trades.map((trade) => trade.assetId).sort()).toEqual(['big', 'small']);
  });

  // Review of 2026-12-07. The taker was the largest order of the side, whatever it holds: 40 € of a bond fund
  // handed to a 2× equity fund moved the equity by 80 €. Mutation: `groupOf` not read.
  it('hands the euros to an order of the same exposure first, so no class moves by what was dropped', () => {
    const groupOf = (i: number) => ['equity2x', 'bonds', 'bonds'][i];
    // Floor 49,8 €: the 40 € of the second bond fund join the first, not the larger equity order.
    expect(settleDustTrades([9960, 2000, 40], [0, 0, 0], groupOf)).toEqual([9960, 2040, 0]);
    // No order of its exposure: the largest of the side, as before.
    expect(settleDustTrades([9960, 40], [0, 0], (i) => ['equity2x', 'bonds'][i])).toEqual([10000, 0]);
  });

  it('reaches the plan: a rebalance names no order under the floor', () => {
    const big = makeAsset({ id: 'big', currentPrice: 60000 });
    const bond = makeAsset({ id: 'bond', assetClass: 'bonds', currentPrice: 30000 });
    const gold = makeAsset({ id: 'gold', assetClass: 'commodity', currentPrice: 5020 });
    const coin = makeAsset({ id: 'coin', assetClass: 'crypto', currentPrice: 4980 });
    const assets = [big, bond, gold, coin];
    const snap = snapshotOf(assets);
    // Azioni −10.000, Obbligazioni +10.000; Materie Prime −20 and Cripto +20 are under 0,5% of 10.000 €.
    const plan = planInstrumentRebalance(assets, snap.notionalByAssetClass, snap.notionalTotal, snap.marketTotal, { equity: 50, bonds: 40, commodity: 5, crypto: 5 });
    expect(plan.trades.map((trade) => [trade.assetId, Math.round(trade.amount)])).toEqual([['big', -10000], ['bond', 10000]]);
    expect(sumAmounts(plan.trades)).toBeCloseTo(0, 2);
  });
});

// «In proporzione a quanto detieni» (2026-12-07): the class plan's rule for the instruments of one leaf. The solver
// alone starts every candidate at the same amount, and identical candidates never part. Mutation that turns it red:
// `solve` in place of `solveByValue`.
describe('the plain instruments of one leaf share its euros by what each holds (byValue)', () => {
  const big = makeAsset({ id: 'big', currentPrice: 40000 });
  const small = makeAsset({ id: 'small', currentPrice: 10000 });
  const bonds = makeAsset({ id: 'bonds', assetClass: 'bonds', currentPrice: 20000 });
  const mixed = makeAsset({ id: 'mixed', currentPrice: 50000, composition: [{ assetClass: 'equity', percentage: 60 }, { assetClass: 'bonds', percentage: 40 }] });
  const amountOf = (plan: { trades: { assetId: string; amount: number }[] }, id: string) => plan.trades.find((trade) => trade.assetId === id)?.amount ?? 0;
  const byValue = { byValue: true };

  it('buys, sells and withdraws four fifths through the position that is four fifths of the leaf', () => {
    const assets = [big, small, bonds];
    const snap = snapshotOf(assets);
    const args = [assets, snap.notionalByAssetClass, snap.notionalTotal, snap.marketTotal] as const;
    const equal = planInstrumentContribution(...args, { equity: 80, bonds: 20 }, 6000);
    expect(Math.round(amountOf(equal, 'big'))).toBe(Math.round(amountOf(equal, 'small')));

    const bought = planInstrumentContribution(...args, { equity: 80, bonds: 20 }, 6000, undefined, {}, byValue);
    expect([amountOf(bought, 'big'), amountOf(bought, 'small')].map(Math.round)).toEqual([4800, 1200]);
    const sold = planInstrumentWithdrawal(...args, { equity: 60, bonds: 40 }, 6000, undefined, {}, byValue);
    expect([amountOf(sold, 'big'), amountOf(sold, 'small')].map(Math.round)).toEqual([-4800, -1200]);
    const moved = planInstrumentRebalance(...args, { equity: 60, bonds: 40 }, undefined, {}, byValue);
    expect(amountOf(moved, 'big') / amountOf(moved, 'small')).toBeCloseTo(4, 3);
    expect(sumAmounts(moved.trades)).toBeCloseTo(0, 2);
  });

  // Review of 2026-12-07: a leaf is what the TARGETS weigh, not the label the asset carries. Mutation that turns it
  // red: the group keyed by the asset's own «class:sub-category».
  it('two labels of a class the targets do not divide are one leaf; so are the ones a divided class does not weigh', () => {
    const world = { ...big, subCategory: 'Mondo' };
    const emerging = { ...small, subCategory: 'Emergenti' };
    const assets = [world, emerging, bonds];
    const snap = snapshotOf(assets);
    const args = [assets, snap.notionalByAssetClass, snap.notionalTotal, snap.marketTotal] as const;
    const bought = planInstrumentContribution(...args, { equity: 80, bonds: 20 }, 6000, undefined, {}, byValue);
    expect([amountOf(bought, 'big'), amountOf(bought, 'small')].map(Math.round)).toEqual([4800, 1200]);
    const sold = planInstrumentWithdrawal(...args, { equity: 60, bonds: 40 }, 6000, undefined, {}, byValue);
    expect([amountOf(sold, 'big'), amountOf(sold, 'small')].map(Math.round)).toEqual([-4800, -1200]);

    // «Value» has a weight, «Mondo» and «Emergenti» none: the two are the class's «everything else», shared 4 to 1.
    const value = makeAsset({ id: 'value', currentPrice: 50000, subCategory: 'Value' });
    const divided = [world, emerging, value, bonds];
    const snapshot = snapshotOf(divided);
    const subs = subCategoriesOf(divided, { 'equity:Value': 50 });
    const drained = planInstrumentWithdrawal(divided, snapshot.notionalByAssetClass, snapshot.notionalTotal, snapshot.marketTotal, { equity: 60, bonds: 40 }, 12000, undefined, subs, byValue);
    expect(amountOf(drained, 'small')).toBeLessThan(-100);
    expect(amountOf(drained, 'big') / amountOf(drained, 'small')).toBeCloseTo(4, 3);
  });

  it('keeps two sub-categories apart, and a fund of several classes on its own', () => {
    const world = { ...big, subCategory: 'Mondo' };
    const value = { ...small, subCategory: 'Value' };
    const assets = [world, value, bonds, mixed];
    const snap = snapshotOf(assets);
    const subs = subCategoriesOf(assets, { 'equity:Mondo': 50, 'equity:Value': 50 });
    const plan = planInstrumentContribution(assets, snap.notionalByAssetClass, snap.notionalTotal, snap.marketTotal, { equity: 80, bonds: 20 }, 6000, undefined, subs, byValue);
    // «Value» is the one under its weight: the euros are not shared 4 to 1 with «Mondo».
    expect(amountOf(plan, 'small')).toBeGreaterThan(amountOf(plan, 'big') + 1000);
    expect(sumAmounts(plan.trades)).toBeCloseTo(6000, 2);
  });
});
