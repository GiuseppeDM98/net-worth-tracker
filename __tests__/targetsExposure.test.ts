/**
 * Tests for lib/utils/targetsExposure.ts — «Converti in esposizione» of Impostazioni › Allocazione
 * (2026-12-07).
 *
 * The targets are EXPOSURE (owner, 2026-12-03): 100 € of a fund that invests 90% in equities and 60% in
 * bond futures count 90 € in Azioni and 60 € in Obbligazioni. Targets typed as MONEY — classes summing
 * 100, the fund's sleeve at its price — read on Allocazione as a false «vendi» on Obbligazioni and a
 * leverage «above target». This reads such targets through the instruments pinned on them and held in
 * Patrimonio, and gives back the same plan as exposure. Invented, round figures.
 */

import { describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/firebase/config', () => ({ db: {}, auth: { currentUser: null } }));
vi.mock('@/lib/utils/authFetch', () => ({ authenticatedFetch: vi.fn() }));
vi.mock('@/lib/services/dashboardOverviewInvalidation', () => ({ invalidateDashboardOverviewSummary: vi.fn() }));
vi.mock('firebase/firestore', () => ({ doc: vi.fn(), getDoc: vi.fn(), setDoc: vi.fn(), deleteField: vi.fn() }));

import { compareAllocations } from '@/lib/services/assetAllocationService';
import { readTargetsAsExposure } from '@/lib/utils/targetsExposure';
import type { Asset, AssetAllocationTarget } from '@/types/assets';

const asset = (id: string, overrides: Partial<Asset> = {}): Asset =>
  ({ id, userId: 'u1', name: id, ticker: id.toUpperCase(), type: 'etf', assetClass: 'equity', currency: 'EUR', quantity: 10, currentPrice: 100, ...overrides }) as Asset;

/** A 90/60 fund as the asset form stores it: 60/40 with a leverage of 1,5. */
const LEVERED = asset('orni', {
  name: 'ETF ornitorinco 90/60',
  isin: 'IE00TEST0017',
  subCategory: 'Efficiente',
  composition: [{ assetClass: 'equity', percentage: 60, subCategory: 'Efficiente' }, { assetClass: 'bonds', percentage: 40 }],
  leverageRatio: 1.5,
});
const WORLD = asset('alfa', { name: 'ETF Alfa', isin: 'IE00TEST0025', subCategory: 'World' });

/** Money: Azioni 60 (World 50, Efficiente 50 → the fund), Obbligazioni 40. */
const moneyTargets = (): AssetAllocationTarget => ({
  equity: {
    targetPercentage: 60,
    subCategoryConfig: { enabled: true, categories: ['World', 'Efficiente'] },
    subTargets: {
      World: { targetPercentage: 50, instrument: 'IE00TEST0025' },
      Efficiente: { targetPercentage: 50, instrument: 'IE00TEST0017' },
    },
  },
  bonds: { targetPercentage: 40, subCategoryConfig: { enabled: false, categories: [] } },
});

describe('readTargetsAsExposure', () => {
  it('reads the fund’s 30% of money as 27 of equities and 18 of bonds', () => {
    const reading = readTargetsAsExposure(moneyTargets(), [LEVERED, WORLD]);
    expect(reading).not.toBeNull();
    if (!reading) return;
    expect(reading.rows).toEqual([
      { assetClass: 'equity', moneyPct: 60, exposurePct: 57 },
      { assetClass: 'bonds', moneyPct: 40, exposurePct: 58 },
    ]);
    expect(reading.leverage).toBeCloseTo(1.15, 6);
    expect(reading.instruments).toEqual(['ETF ornitorinco 90/60']);
  });

  it('writes the same plan as exposure: the classes, the sleeves inside them, the codes kept', () => {
    const { targets } = readTargetsAsExposure(moneyTargets(), [LEVERED, WORLD])!;
    expect(targets.equity.targetPercentage).toBe(57);
    expect(targets.bonds.targetPercentage).toBe(58);
    // World 30 of 57, the fund's equity leg 27 of 57.
    expect(targets.equity.subTargets).toEqual({
      World: { targetPercentage: 52.63, instrument: 'IE00TEST0025' },
      Efficiente: { targetPercentage: 47.37, instrument: 'IE00TEST0017' },
    });
    expect(targets.bonds.subTargets).toBeUndefined();
  });

  // The property that matters: the portfolio bought as the MONEY plan says reads no gap on Allocazione
  // against the converted targets — and a false «vendi» on Obbligazioni against the money ones.
  it('makes the portfolio bought as planned read on target', () => {
    const bought = [
      { ...WORLD, quantity: 300, currentPrice: 100 },
      { ...LEVERED, quantity: 300, currentPrice: 100 },
      asset('beta', { name: 'BTP Beta', type: 'bond', assetClass: 'bonds', quantity: 400, currentPrice: 100 }),
    ];
    const before = compareAllocations(bought, moneyTargets());
    expect(before.byAssetClass.bonds.action).toBe('VENDI');

    const after = compareAllocations(bought, readTargetsAsExposure(moneyTargets(), bought)!.targets);
    for (const row of [...Object.values(after.byAssetClass), ...Object.values(after.bySubCategory)]) {
      expect(Math.abs(row.differenceValue)).toBeLessThan(10);
      expect(row.action).toBe('OK');
    }
  });

  it('keeps a fixed cash reserve as it is', () => {
    const withCash: AssetAllocationTarget = {
      ...moneyTargets(),
      cash: { targetPercentage: 5, useFixedAmount: true, fixedAmount: 30000, subCategoryConfig: { enabled: false, categories: [] } },
    };
    const { targets, rows } = readTargetsAsExposure(withCash, [LEVERED, WORLD])!;
    expect(targets.cash).toEqual(withCash.cash);
    expect(rows.map((row) => row.assetClass)).toEqual(['equity', 'bonds']);
  });

  it('has nothing to convert when no pinned instrument carries a mix', () => {
    expect(readTargetsAsExposure(moneyTargets(), [WORLD])).toBeNull();
    expect(readTargetsAsExposure(moneyTargets(), [WORLD, { ...LEVERED, composition: undefined, leverageRatio: undefined }])).toBeNull();
    expect(readTargetsAsExposure(moneyTargets(), [])).toBeNull();
  });

  it('does not read as money targets that are not: a total away from 100 is already exposure', () => {
    const { targets } = readTargetsAsExposure(moneyTargets(), [LEVERED, WORLD])!;
    // The converted document sums 115: a second press finds nothing to do.
    expect(readTargetsAsExposure(targets, [LEVERED, WORLD])).toBeNull();
  });

  it('reads a leveraged ETF on one class by its «Leva»', () => {
    const double = asset('doppio', { name: 'ETF Doppio', isin: 'IE00TEST0033', leverageRatio: 2 });
    const targets: AssetAllocationTarget = {
      equity: { targetPercentage: 20, instrument: 'IE00TEST0033', subCategoryConfig: { enabled: false, categories: [] } },
      bonds: { targetPercentage: 80, subCategoryConfig: { enabled: false, categories: [] } },
    };
    const reading = readTargetsAsExposure(targets, [double])!;
    expect(reading.rows).toEqual([{ assetClass: 'equity', moneyPct: 20, exposurePct: 40 }, { assetClass: 'bonds', moneyPct: 80, exposurePct: 80 }]);
    expect(reading.targets.equity).toMatchObject({ targetPercentage: 40, instrument: 'IE00TEST0033' });
  });
});

/**
 * What the conversion must NOT offer (review of 2026-12-07). Its button writes targets the reader then
 * saves: a document that names a sleeve nothing carries, or that «Salva» refuses, is worse than no button.
 */
describe('readTargetsAsExposure — what stands in the way', () => {
  it('has no obstacle on the plain plan', () => {
    expect(readTargetsAsExposure(moneyTargets(), [LEVERED, WORLD])!.obstacle).toBeNull();
  });

  it('refuses when a leg with no sub-category lands in a class the targets divide', () => {
    // Obbligazioni is divided («Governativi»), the fund's bond leg has no sub-category: the conversion would
    // name a sleeve after the fund's own («Efficiente») that no instrument carries — a COMPRA forever.
    const divided: AssetAllocationTarget = {
      ...moneyTargets(),
      bonds: { targetPercentage: 40, subCategoryConfig: { enabled: true, categories: ['Governativi'] }, subTargets: { Governativi: 100 } },
    };
    const reading = readTargetsAsExposure(divided, [LEVERED, WORLD])!;
    expect(reading.obstacle).toEqual({ kind: 'unnamed-leg', assetClass: 'bonds', instrument: 'ETF ornitorinco 90/60' });
  });

  it('has no obstacle when that leg carries its own sub-category', () => {
    const divided: AssetAllocationTarget = {
      ...moneyTargets(),
      bonds: { targetPercentage: 40, subCategoryConfig: { enabled: true, categories: ['Governativi'] }, subTargets: { Governativi: 100 } },
    };
    const named = { ...LEVERED, composition: [{ assetClass: 'equity', percentage: 60, subCategory: 'Efficiente' }, { assetClass: 'bonds', percentage: 40, subCategory: 'Treasury' }] } as Asset;
    const reading = readTargetsAsExposure(divided, [named, WORLD])!;
    expect(reading.obstacle).toBeNull();
    expect(Object.keys(reading.targets.bonds.subTargets ?? {})).toEqual(['Governativi', 'Treasury']);
  });

  it('refuses when the converted classes would sum under 100: a leg in a cash held as a fixed amount is dropped', () => {
    const withCashLeg = asset('misto', {
      name: 'ETF Misto',
      isin: 'IE00TEST0041',
      composition: [{ assetClass: 'equity', percentage: 80 }, { assetClass: 'cash', percentage: 20 }],
    });
    const targets: AssetAllocationTarget = {
      equity: { targetPercentage: 100, instrument: 'IE00TEST0041', subCategoryConfig: { enabled: false, categories: [] } },
      cash: { targetPercentage: 0, useFixedAmount: true, fixedAmount: 10000, subCategoryConfig: { enabled: false, categories: [] } },
    };
    const reading = readTargetsAsExposure(targets, [withCashLeg])!;
    expect(reading.obstacle).toEqual({ kind: 'below-100', total: 80 });
  });
});
