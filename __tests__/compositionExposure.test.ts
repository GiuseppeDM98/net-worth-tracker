/**
 * Tests for lib/utils/compositionExposure.ts — the legs of a composite fund, typed as EXPOSURE per 100 €
 * invested and stored as shares summing 100 with one leverage (2026-12-07).
 *
 * A fund that puts 90% in equities and 60% in bond futures is written «90 Azioni + 60 Obbligazioni»; the
 * document keeps what it always kept — 60/40 with a leverage of 1,5 — so nothing that reads an asset
 * changes. The two directions must give each other back.
 */

import { describe, expect, it } from 'vitest';
import { exposureLegsToStored, storedToExposureLegs } from '@/lib/utils/compositionExposure';
import type { AssetComposition } from '@/types/assets';

const leg = (assetClass: AssetComposition['assetClass'], percentage: number, subCategory?: string): AssetComposition => ({
  assetClass,
  percentage,
  ...(subCategory ? { subCategory } : {}),
});

describe('exposureLegsToStored', () => {
  it('keeps legs that sum 100 as they are, with no leverage', () => {
    const legs = [leg('equity', 60), leg('bonds', 40)];
    expect(exposureLegsToStored(legs, true)).toEqual({ ok: true, composition: legs });
    expect(exposureLegsToStored([leg('equity', 33.33), leg('bonds', 33.33), leg('cash', 33.34)], false)).toMatchObject({ ok: true });
  });

  it('turns 90 + 60 into 60/40 with a leverage of 1,5, the sub-categories kept on their legs', () => {
    expect(exposureLegsToStored([leg('equity', 90, 'Efficiente'), leg('bonds', 60)], true)).toEqual({
      ok: true,
      composition: [leg('equity', 60, 'Efficiente'), leg('bonds', 40)],
      leverageRatio: 1.5,
    });
  });

  it('stores shares that sum 100 exactly, whatever the division leaves', () => {
    const result = exposureLegsToStored([leg('equity', 100), leg('bonds', 75)], true);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.leverageRatio).toBe(1.75);
    expect(result.composition.reduce((sum, row) => sum + row.percentage, 0)).toBeCloseTo(100, 10);
    expect(result.composition.map((row) => row.percentage)).toEqual([57.1429, 42.8571]);
  });

  it('refuses legs under 100, and over 100 where the type has no leverage', () => {
    expect(exposureLegsToStored([leg('equity', 60), leg('bonds', 30)], true)).toEqual({ ok: false, reason: 'below', total: 90 });
    expect(exposureLegsToStored([leg('equity', 90), leg('bonds', 60)], false)).toEqual({ ok: false, reason: 'above', total: 150 });
  });

  it('refuses a leverage past the form’s ceiling of 10', () => {
    expect(exposureLegsToStored([leg('equity', 900), leg('bonds', 200)], true)).toEqual({ ok: false, reason: 'above', total: 1100 });
  });

  it('has nothing to say about an empty list', () => {
    expect(exposureLegsToStored([], true)).toEqual({ ok: true, composition: [] });
  });
});

describe('storedToExposureLegs', () => {
  it('shows a stored 60/40 at 1,5 as 90 and 60', () => {
    expect(storedToExposureLegs([leg('equity', 60, 'Efficiente'), leg('bonds', 40)], 1.5)).toEqual([leg('equity', 90, 'Efficiente'), leg('bonds', 60)]);
  });

  it('leaves an unleveraged composition untouched', () => {
    const stored = [leg('equity', 33.33), leg('bonds', 66.67)];
    expect(storedToExposureLegs(stored, undefined)).toBe(stored);
    expect(storedToExposureLegs(stored, 1)).toBe(stored);
  });

  it('gives back what was typed, for the mixes a fund is sold with', () => {
    for (const typed of [[90, 60], [100, 75], [33.33, 66.67, 50], [120, 80], [62.5, 87.5], [100, 100, 100]]) {
      const legs = typed.map((percentage, index) => leg(index === 0 ? 'equity' : index === 1 ? 'bonds' : 'commodity', percentage));
      const stored = exposureLegsToStored(legs, true);
      expect(stored.ok).toBe(true);
      if (!stored.ok) continue;
      expect(storedToExposureLegs(stored.composition, stored.leverageRatio).map((row) => row.percentage)).toEqual(typed);
    }
  });

  it('reads a composite saved the old way — 60/40 with «Leva» 2 — as 120 and 80', () => {
    expect(storedToExposureLegs([leg('equity', 60), leg('bonds', 40)], 2).map((row) => row.percentage)).toEqual([120, 80]);
  });
});
