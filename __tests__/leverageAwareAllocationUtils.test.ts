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
