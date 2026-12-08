/**
 * Tests for the leverage-aware allocation math in lib/services/assetAllocationService.ts:
 * `compareAllocations` / `toLegacyAllocationResult` / `deriveTargetLeverageRatio`.
 *
 * Focus: current% is on the MARKET base (not the notional total), a target set
 * summing to 150 encodes leverage 1.5, an `excluded` asset leaves numerator AND denominator, a
 * `frozen` asset stays in the denominator but its on-target delta generates no trade, and the
 * unleveraged case is byte-identical to before (invariant #1). Also: `applyRebalanceBand` must
 * preserve the leverage metadata.
 *
 * assetAllocationService pulls in the client Firebase SDK at module load — mock it out (same
 * convention as __tests__/assetExposure.test.ts).
 */
import { describe, it, expect, vi } from 'vitest';
import type { Asset, AssetAllocationTarget } from '@/types/assets';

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

import { compareAllocations, deriveTargetLeverageRatio, getDefaultTargets } from '@/lib/services/assetAllocationService';
import { applyRebalanceBand } from '@/lib/utils/allocationUtils';
import { findSliceTargetProblem, sliceSettings } from '@/lib/utils/settingsDraft';
import { findSubCategoryRenames } from '@/lib/utils/subCategoryRename';

describe('getDefaultTargets — what a new account starts from', () => {
  // The registration writes them with no form in between: they must pass the rules «Salva» enforces
  // (a code on one row only, since 2026-12-07) and carry no rename for the first «Salva» to propagate.
  it('passes the validation of Impostazioni and renames nothing', () => {
    const slice = sliceSettings(null, getDefaultTargets()).allocazione;
    expect(findSliceTargetProblem(slice)).toBeNull();
    expect(findSubCategoryRenames(slice)).toEqual([]);
  });
});

let assetSeq = 0;
function makeAsset(overrides: Partial<Asset> = {}): Asset {
  assetSeq += 1;
  return {
    id: `a${assetSeq}`,
    userId: 'u1',
    ticker: 'VWCE',
    name: 'Asset',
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

const targets = (percentages: Record<string, number>): AssetAllocationTarget => {
  const out: AssetAllocationTarget = {};
  for (const [assetClass, targetPercentage] of Object.entries(percentages)) {
    out[assetClass] = { targetPercentage };
  }
  return out;
};

describe('compareAllocations — unleveraged (invariant #1)', () => {
  it('reduces to plain market weights when nothing is leveraged', () => {
    const assets = [
      makeAsset({ assetClass: 'equity', quantity: 60, currentPrice: 1000 }), // 60k
      makeAsset({ assetClass: 'bonds', quantity: 40, currentPrice: 1000 }),  // 40k
    ];
    const result = compareAllocations(assets, targets({ equity: 60, bonds: 40 }));

    expect(result.marketValue).toBe(100000);
    expect(result.notionalValue).toBe(100000);
    expect(result.totalValue).toBe(100000);
    expect(result.leverageRatio).toBe(1);
    expect(result.hasLeveragedExposure).toBe(false);

    expect(result.byAssetClass.equity.currentPercentage).toBeCloseTo(60, 6);
    expect(result.byAssetClass.bonds.currentPercentage).toBeCloseTo(40, 6);
    expect(result.byAssetClass.equity.action).toBe('OK');
    expect(result.byAssetClass.bonds.action).toBe('OK');
  });
});

describe('compareAllocations — leverage (current% on the MARKET base)', () => {
  it('sums current% to leverage × 100, not to 100', () => {
    const assets = [
      makeAsset({ assetClass: 'equity', quantity: 1, currentPrice: 1000 }), // market 1000, notional 1000
      makeAsset({ assetClass: 'equity', quantity: 1, currentPrice: 1000, leverageRatio: 3 }), // market 1000, notional 3000
    ];
    // marketBase = 2000, notional equity = 4000 → leverage 2.
    const result = compareAllocations(assets, targets({ equity: 100 }));

    expect(result.marketValue).toBe(2000);
    expect(result.notionalValue).toBe(4000);
    expect(result.leverageRatio).toBe(2);
    expect(result.hasLeveragedExposure).toBe(true);

    // On the MARKET base: 4000 / 2000 × 100 = 200 (it would be 100 on the notional-total base).
    expect(result.byAssetClass.equity.currentPercentage).toBeCloseTo(200, 6);
    expect(result.byAssetClass.equity.currentValue).toBe(4000); // notional exposure
    expect(result.byAssetClass.equity.targetValue).toBe(2000);  // 100% × marketBase
    expect(result.byAssetClass.equity.differenceValue).toBe(2000); // 2000 notional € over target
  });
});

describe('deriveTargetLeverageRatio', () => {
  it('sums the target percentages / 100 (150 → 1.5)', () => {
    expect(deriveTargetLeverageRatio(targets({ equity: 90, bonds: 60 }))).toBeCloseTo(1.5, 6);
  });
  it('returns 1 for an unleveraged (sum 100) set and for an empty/absent set', () => {
    expect(deriveTargetLeverageRatio(targets({ equity: 60, bonds: 40 }))).toBe(1);
    expect(deriveTargetLeverageRatio(targets({}))).toBe(1);
    expect(deriveTargetLeverageRatio(null)).toBe(1);
  });
});

describe('compareAllocations — allocationRole partitioning', () => {
  it('drops an excluded asset from BOTH numerator and denominator', () => {
    const assets = [
      makeAsset({ assetClass: 'equity', quantity: 1, currentPrice: 1000 }), // 1000, tradable
      makeAsset({ assetClass: 'realestate', quantity: 1, currentPrice: 1000, allocationRole: 'excluded' }), // 1000, out
    ];
    const result = compareAllocations(assets, targets({ equity: 100 }));

    // If the excluded house counted, marketBase would be 2000 and equity% would be 50.
    expect(result.marketValue).toBe(1000);
    expect(result.byAssetClass.equity.currentPercentage).toBeCloseTo(100, 6);
    expect(result.byAssetClass.realestate).toBeUndefined();
  });

  it('keeps a frozen asset in the denominator but generates no trade for its on-target delta', () => {
    const assets = [
      makeAsset({ assetClass: 'equity', quantity: 600, currentPrice: 1000 }), // 600k tradable
      makeAsset({ assetClass: 'bonds', quantity: 400, currentPrice: 1000, allocationRole: 'frozen' }), // 400k frozen
    ];
    const result = compareAllocations(assets, targets({ equity: 60, bonds: 40 }));

    expect(result.marketValue).toBe(1000000);
    // Frozen bonds count in the denominator: equity is 600k/1000k = 60% (not 600k/600k = 100%).
    expect(result.byAssetClass.equity.currentPercentage).toBeCloseTo(60, 6);
    expect(result.byAssetClass.bonds.currentPercentage).toBeCloseTo(40, 6);
    // Both on target → no trade signalled.
    expect(result.byAssetClass.equity.action).toBe('OK');
    expect(result.byAssetClass.bonds.action).toBe('OK');
  });
});

// A loan follows what it finances (owner, 2026-10-17; `resolveAllocationRoleWithin`): until then
// every loan was `excluded` by the form's default and Immobili and Liquidità read GROSS of debt.
// Seen red with the partition reading the loan's stored role again.
describe('compareAllocations — a loan nets the class of what it finances', () => {
  it('nets a mortgage into Immobili when its property is in the allocation', () => {
    const assets = [
      makeAsset({ id: 'etf', assetClass: 'equity', quantity: 1, currentPrice: 1000 }),
      makeAsset({ id: 'rental', type: 'realestate', assetClass: 'realestate', quantity: 1, currentPrice: 3000 }),
      // Stored `excluded` by an older form: inert, the role is the rental's.
      makeAsset({ id: 'loan', type: 'loan', assetClass: 'realestate', quantity: 2000, currentPrice: 1, financedAssetId: 'rental', allocationRole: 'excluded' }),
    ];
    const result = compareAllocations(assets, targets({ equity: 50, realestate: 50 }));

    // 1000 equity + (3000 − 2000) realestate = 2000 of market base.
    expect(result.marketValue).toBe(2000);
    expect(result.byAssetClass.realestate.currentValue).toBe(1000);
    expect(result.byAssetClass.realestate.currentPercentage).toBeCloseTo(50, 6);
    expect(result.byAssetClass.equity.currentPercentage).toBeCloseTo(50, 6);
  });

  it('keeps a mortgage OUT with the excluded home it finances, and nets a personal loan into Liquidità', () => {
    const assets = [
      makeAsset({ id: 'cash', type: 'cash', assetClass: 'cash', quantity: 1000, currentPrice: 1 }),
      makeAsset({ id: 'home', type: 'realestate', assetClass: 'realestate', quantity: 1, currentPrice: 5000, allocationRole: 'excluded' }),
      makeAsset({ id: 'mortgage', type: 'loan', assetClass: 'realestate', quantity: 4000, currentPrice: 1, financedAssetId: 'home' }),
      makeAsset({ id: 'car', type: 'loan', assetClass: 'cash', quantity: 400, currentPrice: 1 }),
    ];
    const result = compareAllocations(assets, targets({ cash: 100 }));

    expect(result.marketValue).toBe(600);
    expect(result.byAssetClass.cash.currentValue).toBe(600);
    expect(result.byAssetClass.realestate).toBeUndefined();
  });

  it('declares a class below zero instead of clamping it', () => {
    const assets = [
      makeAsset({ id: 'etf', assetClass: 'equity', quantity: 1, currentPrice: 1000 }),
      makeAsset({ id: 'cash', type: 'cash', assetClass: 'cash', quantity: 100, currentPrice: 1 }),
      makeAsset({ id: 'car', type: 'loan', assetClass: 'cash', quantity: 300, currentPrice: 1 }),
    ];
    const result = compareAllocations(assets, targets({ equity: 90, cash: 10 }));

    expect(result.marketValue).toBe(800);
    expect(result.byAssetClass.cash.currentValue).toBe(-200);
    expect(result.byAssetClass.cash.currentPercentage).toBeCloseTo(-25, 6);
    expect(result.byAssetClass.cash.action).toBe('COMPRA');
  });
});

describe('applyRebalanceBand preserves leverage metadata', () => {
  it('keeps marketValue / notionalValue / leverageRatio / hasLeveragedExposure after re-banding', () => {
    const assets = [
      makeAsset({ assetClass: 'equity', quantity: 1, currentPrice: 1000, leverageRatio: 2 }), // notional 2000
      makeAsset({ assetClass: 'bonds', quantity: 1, currentPrice: 1000 }), // notional 1000
    ];
    const result = compareAllocations(assets, targets({ equity: 100, bonds: 50 }));
    const banded = applyRebalanceBand(result, { type: 'fixed', pp: 5 });

    expect(banded.marketValue).toBe(result.marketValue);
    expect(banded.notionalValue).toBe(result.notionalValue);
    expect(banded.leverageRatio).toBe(result.leverageRatio);
    expect(banded.hasLeveragedExposure).toBe(result.hasLeveragedExposure);
    expect(banded.hasLeveragedExposure).toBe(true);
  });
});

describe('compareAllocations — fixed-amount cash target', () => {
  // Settings keep a stale `targetPercentage` on cash beside `useFixedAmount`; the percentages of
  // the other classes sum to 100 «excl. cash» and apply to the market base net of the reserve.
  const fixedCashTargets = (): AssetAllocationTarget => {
    const t = targets({ equity: 70, bonds: 30, cash: 5 });
    t.cash = { targetPercentage: 5, useFixedAmount: true, fixedAmount: 25000 };
    return t;
  };
  const assets = () => [
    makeAsset({ assetClass: 'equity', quantity: 150, currentPrice: 1000 }), // 150k
    makeAsset({ assetClass: 'bonds', quantity: 40, currentPrice: 1000 }), // 40k
    makeAsset({ assetClass: 'cash', type: 'cash', quantity: 10000, currentPrice: 1 }), // 10k
  ];

  it('expresses every target on the MARKET base, so the drifts sum to zero like the currents do', () => {
    // market 200k; the reserve is 25k, so 70/30 apply to 175k: equity 122.5k = 61,25% of 200k.
    const result = compareAllocations(assets(), fixedCashTargets());
    expect(result.byAssetClass.cash.targetPercentage).toBeCloseTo(12.5, 6);
    expect(result.byAssetClass.cash.targetValue).toBe(25000);
    expect(result.byAssetClass.equity.targetValue).toBeCloseTo(122500, 6);
    expect(result.byAssetClass.equity.targetPercentage).toBeCloseTo(61.25, 6);
    expect(result.byAssetClass.bonds.targetPercentage).toBeCloseTo(26.25, 6);
    const targetSum = Object.values(result.byAssetClass).reduce((sum, d) => sum + d.targetPercentage, 0);
    expect(targetSum).toBeCloseTo(100, 6);
    const driftSum = Object.values(result.byAssetClass).reduce((sum, d) => sum + d.difference, 0);
    expect(driftSum).toBeCloseTo(0, 6);
    expect(result.byAssetClass.equity.difference).toBeCloseTo(75 - 61.25, 6);
  });

  it('is not a leverage target: the stale cash percentage never enters the ratio', () => {
    expect(deriveTargetLeverageRatio(fixedCashTargets())).toBe(1);
  });
});

describe('compareAllocations — the residual sleeve of an unclassified holding', () => {
  // The subcategory is optional in AssetDialog. Before that, a class with sub-targets could not
  // contain an unclassified holding at all; now it can, and the euros must stay visible.
  const withSubTargets = (): AssetAllocationTarget => ({
    equity: {
      targetPercentage: 100,
      subTargets: { World: 70, Emergenti: 30 },
    },
  });

  const holdings = () => [
    makeAsset({ assetClass: 'equity', subCategory: 'World', quantity: 70, currentPrice: 1000 }),
    makeAsset({ assetClass: 'equity', subCategory: 'Emergenti', quantity: 30, currentPrice: 1000 }),
    makeAsset({ assetClass: 'equity', quantity: 20, currentPrice: 1000 }),
  ];

  it('states the unclassified euros as their own untargeted row', () => {
    const result = compareAllocations(holdings(), withSubTargets());
    const residual = result.bySubCategory['equity:Senza sottocategoria'];
    expect(residual).toBeDefined();
    expect(residual.currentValue).toBe(20000);
    // 20k of a 120k class.
    expect(residual.currentPercentage).toBeCloseTo(16.666, 2);
    // No target means no verdict: the answer to «troppo o troppo poco?» is «classificalo».
    expect(residual.targetPercentage).toBe(0);
    expect(residual.differenceValue).toBe(0);
    expect(residual.action).toBe('OK');
  });

  it('leaves the targeted sleeves measured against the whole class, and the shares reaching 100%', () => {
    const result = compareAllocations(holdings(), withSubTargets());
    // 70k of 120k — genuinely under a 70% target, because 20k of the class is unclassified.
    expect(result.bySubCategory['equity:World'].currentPercentage).toBeCloseTo(58.333, 2);
    expect(result.bySubCategory['equity:Emergenti'].currentPercentage).toBeCloseTo(25, 2);
    const shares = Object.values(result.bySubCategory).reduce((sum, d) => sum + d.currentPercentage, 0);
    expect(shares).toBeCloseTo(100, 6);
  });

  it('emits no residual row when every holding of the class carries a sub-category', () => {
    const classified = [
      makeAsset({ assetClass: 'equity', subCategory: 'World', quantity: 70, currentPrice: 1000 }),
      makeAsset({ assetClass: 'equity', subCategory: 'Emergenti', quantity: 30, currentPrice: 1000 }),
    ];
    const result = compareAllocations(classified, withSubTargets());
    expect(result.bySubCategory['equity:Senza sottocategoria']).toBeUndefined();
  });

  it('marks the residual row as untargeted, so no consumer reads its zero as a target', () => {
    expect(compareAllocations(holdings(), withSubTargets()).bySubCategory['equity:Senza sottocategoria'].untargeted).toBe(true);
  });
});

describe('compareAllocations — a held sub-category the targets do not name (2026-12-07)', () => {
  // A sleeve renamed in Impostazioni, a typo, a different case: the instrument keeps its old
  // sub-category, the class total counts it, and until this row its euros were on no line.
  const targetsOf = (): AssetAllocationTarget => ({
    equity: { targetPercentage: 100, subTargets: { World: 70, Emergenti: 30 } },
  });
  const held = () => [
    makeAsset({ assetClass: 'equity', subCategory: 'World', quantity: 70, currentPrice: 1000 }),
    makeAsset({ assetClass: 'equity', subCategory: 'Tematici', quantity: 20, currentPrice: 1000 }),
    makeAsset({ assetClass: 'equity', subCategory: 'emergenti', quantity: 10, currentPrice: 1000 }),
  ];

  it('states it as a row of its own name, with no target and no verdict', () => {
    const row = compareAllocations(held(), targetsOf()).bySubCategory['equity:Tematici'];
    expect(row).toMatchObject({ currentValue: 20000, targetPercentage: 0, targetValue: 0, difference: 0, differenceValue: 0, action: 'OK', untargeted: true });
    expect(row.currentPercentage).toBeCloseTo(20, 6);
  });

  it('shows a name that differs from a target only by its case beside the target it misses', () => {
    const result = compareAllocations(held(), targetsOf());
    expect(result.bySubCategory['equity:emergenti']).toMatchObject({ currentValue: 10000, untargeted: true });
    expect(result.bySubCategory['equity:Emergenti']).toMatchObject({ currentValue: 0, targetPercentage: 30 });
    expect(result.bySubCategory['equity:Emergenti'].untargeted).toBeUndefined();
  });

  it('puts every euro of the class on a row', () => {
    const result = compareAllocations(held(), targetsOf());
    const rows = Object.values(result.bySubCategory);
    expect(rows.reduce((sum, row) => sum + row.currentValue, 0)).toBe(result.byAssetClass.equity.currentValue);
    expect(rows.reduce((sum, row) => sum + row.currentPercentage, 0)).toBeCloseTo(100, 6);
  });

  it('keeps the flag through the band', () => {
    const banded = applyRebalanceBand(compareAllocations(held(), targetsOf()), { type: 'fixed', pp: 5 });
    expect(banded.bySubCategory['equity:Tematici']).toMatchObject({ untargeted: true, action: 'OK' });
  });

  it('adds no row to a class whose targets have no sub-categories', () => {
    const result = compareAllocations(held(), targets({ equity: 100 }));
    expect(result.bySubCategory).toEqual({});
  });
});

describe('compareAllocations — a sleeve’s chip and its euro gap sit on one base (2026-12-07)', () => {
  // The euro gap of a sleeve is measured against its share of the class's TARGET. Its chip used to come
  // from its share of the class as HELD: with the class off target the two disagreed — «COMPRA · 0 €»,
  // «OK · +12.000 €». The drift that decides the chip is now that same gap, in points of the class's target.
  const twoSleeves = (): AssetAllocationTarget => ({
    equity: { targetPercentage: 60, subTargets: { World: 50, Emergenti: 50 } },
    bonds: { targetPercentage: 40 },
  });
  const portfolio = (world: number, emerging: number, bonds: number) => [
    makeAsset({ assetClass: 'equity', subCategory: 'World', quantity: world, currentPrice: 1000 }),
    makeAsset({ assetClass: 'equity', subCategory: 'Emergenti', quantity: emerging, currentPrice: 1000 }),
    makeAsset({ assetClass: 'bonds', type: 'bond', quantity: bonds, currentPrice: 1000 }),
  ];

  it('reads COMPRA on a sleeve at its share of a class that is short', () => {
    // Azioni 40k against 60k: World holds half of the class, as asked, and is 10k short of its 30k.
    const world = compareAllocations(portfolio(20, 20, 60), twoSleeves()).bySubCategory['equity:World'];
    expect(world.currentPercentage).toBeCloseTo(50, 6); // still its share of the class held
    expect(world.differenceValue).toBe(-10000);
    expect(world.difference).toBeCloseTo((-10000 / 60000) * 100, 6);
    expect(world.action).toBe('COMPRA');
  });

  it('reads VENDI on a sleeve at its share of a class that is long', () => {
    const world = compareAllocations(portfolio(40, 40, 20), twoSleeves()).bySubCategory['equity:World'];
    expect(world.differenceValue).toBe(10000);
    expect(world.action).toBe('VENDI');
  });

  it('is the difference of the two shares when the class sits on its target', () => {
    // Azioni 60k on 60k: World 36k is 60% against 50%.
    const world = compareAllocations(portfolio(36, 24, 40), twoSleeves()).bySubCategory['equity:World'];
    expect(world.difference).toBeCloseTo(10, 6);
    expect(world.differenceValue).toBe(6000);
  });

  it('never puts a chip against the sign of the euros, before or after a band', () => {
    for (const [world, emerging, bonds] of [[20, 20, 60], [40, 40, 20], [36, 24, 40], [10, 50, 40], [0, 0, 100], [50, 0, 50]]) {
      const plain = compareAllocations(portfolio(world, emerging, bonds), twoSleeves());
      for (const result of [plain, applyRebalanceBand(plain, { type: 'fixed', pp: 1 }), applyRebalanceBand(plain, { type: 'rule525' })]) {
        for (const row of Object.values(result.bySubCategory)) {
          if (row.action === 'COMPRA') expect(row.differenceValue).toBeLessThan(0);
          if (row.action === 'VENDI') expect(row.differenceValue).toBeGreaterThan(0);
        }
      }
    }
  });

  it('falls back on the share of the class held when the class has no target value', () => {
    const zeroClass: AssetAllocationTarget = {
      equity: { targetPercentage: 0, subTargets: { World: 50, Emergenti: 50 } },
      bonds: { targetPercentage: 100 },
    };
    const world = compareAllocations(portfolio(30, 10, 60), zeroClass).bySubCategory['equity:World'];
    expect(world.difference).toBeCloseTo(25, 6); // 75% of the class held against 50%
  });
});
