/**
 * Tests for lib/utils/allocationTargetValidation.ts — the rules «Salva» enforces on the
 * allocation target tree of Impostazioni, returned as WHERE they failed so the page can open
 * the group and focus the field. Pure: no Firebase chain to mock.
 */

import { describe, expect, it } from 'vitest';
import {
  dropUnnamedSubTargets,
  findTargetProblem,
  isTargetTotalValid,
  sumsToHundred,
  type ClassTargetDraft,
} from '@/lib/utils/allocationTargetValidation';

const flatClass = (assetClass: ClassTargetDraft['assetClass']): ClassTargetDraft => ({
  assetClass,
  subCategoryEnabled: false,
  subTargets: [],
});

describe('isTargetTotalValid', () => {
  it('accepts exactly 100 and a leveraged total, refuses anything under', () => {
    expect(isTargetTotalValid(100)).toBe(true);
    expect(isTargetTotalValid(110)).toBe(true);
    expect(isTargetTotalValid(99.995)).toBe(true);
    expect(isTargetTotalValid(99.9)).toBe(false);
  });
});

describe('sumsToHundred', () => {
  it('absorbs the two-decimal rounding and nothing more', () => {
    expect(sumsToHundred(33.33 + 33.33 + 33.34)).toBe(true);
    expect(sumsToHundred(100.005)).toBe(true);
    expect(sumsToHundred(100.5)).toBe(false);
  });
});

describe('dropUnnamedSubTargets', () => {
  it('drops the rows the reader started and left, only where subcategories are on', () => {
    const [enabled, disabled] = dropUnnamedSubTargets([
      { assetClass: 'equity', subCategoryEnabled: true, subTargets: [{ name: 'ETF', percentage: 100 }, { name: '  ', percentage: 0 }] },
      { assetClass: 'bonds', subCategoryEnabled: false, subTargets: [{ name: '', percentage: 0 }] },
    ]);
    expect(enabled.subTargets.map((t) => t.name)).toEqual(['ETF']);
    expect(disabled.subTargets).toHaveLength(1);
  });
});

describe('findTargetProblem', () => {
  it('returns null for a tree «Salva» may write', () => {
    expect(
      findTargetProblem(100, [
        { assetClass: 'equity', subCategoryEnabled: true, subTargets: [{ name: 'ETF', percentage: 60 }, { name: 'Azioni singole', percentage: 40 }] },
        flatClass('bonds'),
      ])
    ).toBeNull();
  });

  // 2026-12-07: a negative target passed «Salva» whenever the others made up for it (−10 + 110).
  it('refuses a negative class, sub-category or fixed cash amount, naming where', () => {
    const sub = { assetClass: 'equity' as const, subCategoryEnabled: true, subTargets: [{ name: 'ETF', percentage: 120 }, { name: 'Azioni singole', percentage: -20 }] };
    expect(findTargetProblem(100, [sub])).toEqual({ kind: 'negative-target', assetClass: 'equity', subIndex: 1 });
    expect(findTargetProblem(100, [{ ...flatClass('bonds'), percentage: -10 }, { ...flatClass('equity'), percentage: 110 }])).toEqual({ kind: 'negative-target', assetClass: 'bonds' });
    expect(findTargetProblem(100, [{ ...flatClass('cash'), fixedAmount: -500 }])).toEqual({ kind: 'negative-target', assetClass: 'cash', fixedAmount: true });
    expect(findTargetProblem(100, [{ ...flatClass('cash'), percentage: 0, fixedAmount: 0 }])).toBeNull();
  });

  it('reports the total first, before any group below it', () => {
    expect(
      findTargetProblem(90, [{ assetClass: 'equity', subCategoryEnabled: true, subTargets: [{ name: 'ETF', percentage: 50 }] }])
    ).toEqual({ kind: 'total-below-100', total: 90 });
  });

  it('names the first class, top to bottom, whose subcategories do not add up', () => {
    expect(
      findTargetProblem(100, [
        flatClass('equity'),
        { assetClass: 'bonds', subCategoryEnabled: true, subTargets: [{ name: 'Governativi', percentage: 95 }] },
        { assetClass: 'cash', subCategoryEnabled: true, subTargets: [{ name: 'Conti', percentage: 10 }] },
      ])
    ).toEqual({ kind: 'sub-total', assetClass: 'bonds', total: 95 });
  });

  it('ignores the subcategories of a class that has them switched off', () => {
    expect(
      findTargetProblem(100, [{ assetClass: 'equity', subCategoryEnabled: false, subTargets: [{ name: 'ETF', percentage: 10 }] }])
    ).toBeNull();
  });

  it('points at the SECOND of two same-named subcategories, case and spaces ignored', () => {
    expect(
      findTargetProblem(100, [
        {
          assetClass: 'bonds',
          subCategoryEnabled: true,
          subTargets: [{ name: 'Governativi', percentage: 50 }, { name: ' governativi ', percentage: 50 }],
        },
      ])
    ).toEqual({ kind: 'sub-name-duplicate', assetClass: 'bonds', subIndex: 1, name: 'governativi' });
  });

  it('checks the specific assets of a subcategory only when their tracking is on', () => {
    const tree = (specificAssetsEnabled: boolean): ClassTargetDraft[] => [
      {
        assetClass: 'equity',
        subCategoryEnabled: true,
        subTargets: [{ name: 'ETF', percentage: 100, specificAssetsEnabled, specificAssets: [{ name: 'VWCE', targetPercentage: 80 }] }],
      },
    ];
    expect(findTargetProblem(100, tree(false))).toBeNull();
    expect(findTargetProblem(100, tree(true))).toEqual({
      kind: 'specific-total',
      assetClass: 'equity',
      subIndex: 0,
      subName: 'ETF',
      total: 80,
    });
  });

  it('refuses tracking with no asset, an unnamed asset, one out of range and a duplicate, in that order', () => {
    const withAssets = (specificAssets: { name: string; targetPercentage: number }[]): ClassTargetDraft[] => [
      { assetClass: 'equity', subCategoryEnabled: true, subTargets: [{ name: 'ETF', percentage: 100, specificAssetsEnabled: true, specificAssets }] },
    ];
    expect(findTargetProblem(100, withAssets([]))?.kind).toBe('specific-empty');
    expect(findTargetProblem(100, withAssets([{ name: 'VWCE', targetPercentage: 50 }, { name: '', targetPercentage: 50 }]))).toMatchObject({
      kind: 'specific-name-missing',
      assetIndex: 1,
    });
    expect(findTargetProblem(100, withAssets([{ name: 'VWCE', targetPercentage: 120 }]))).toMatchObject({
      kind: 'specific-out-of-range',
      assetIndex: 0,
    });
    expect(
      findTargetProblem(100, withAssets([{ name: 'VWCE', targetPercentage: 50 }, { name: 'vwce', targetPercentage: 50 }]))
    ).toMatchObject({ kind: 'specific-name-duplicate', assetIndex: 1, name: 'vwce' });
  });

  // «Ticker o ISIN» (2026-11-23). Seen red with an empty code refused and with the class leaf skipped.
  it('refuses a malformed «Ticker o ISIN» on each of the three levels, never an empty one', () => {
    const tree = (codes: { cls?: string; sub?: string; asset?: string }): ClassTargetDraft[] => [
      { ...flatClass('bonds'), instrument: codes.cls ?? '' },
      {
        assetClass: 'equity',
        subCategoryEnabled: true,
        subTargets: [
          { name: 'Mondo', percentage: 60, specificAssetsEnabled: false, instrument: codes.sub ?? '' },
          { name: 'Tematici', percentage: 40, specificAssetsEnabled: true, specificAssets: [{ name: 'Alfa', targetPercentage: 100, instrument: codes.asset ?? '' }] },
        ],
      },
    ];
    expect(findTargetProblem(100, tree({}))).toBeNull();
    expect(findTargetProblem(100, tree({ cls: '  ', sub: 'IE00TEST0017', asset: 'alfa.mi' }))).toBeNull();
    expect(findTargetProblem(100, tree({ cls: 'due parole' }))).toEqual({ kind: 'instrument-invalid', assetClass: 'bonds' });
    expect(findTargetProblem(100, tree({ sub: 'ALFA/MI' }))).toEqual({ kind: 'instrument-invalid', assetClass: 'equity', subIndex: 0 });
    expect(findTargetProblem(100, tree({ asset: 'A'.repeat(21) }))).toEqual({ kind: 'instrument-invalid', assetClass: 'equity', subIndex: 1, assetIndex: 0 });
  });

  it('reads no code where there is no field: Liquidità, and a level that is not a leaf', () => {
    expect(findTargetProblem(100, [{ ...flatClass('cash'), instrument: 'due parole' }])).toBeNull();
    expect(
      findTargetProblem(100, [
        {
          assetClass: 'equity',
          subCategoryEnabled: true,
          instrument: 'due parole',
          subTargets: [{ name: 'Tematici', percentage: 100, specificAssetsEnabled: true, instrument: 'due parole', specificAssets: [{ name: 'Alfa', targetPercentage: 100 }] }],
        },
      ])
    ).toBeNull();
  });

  // One code, one row (2026-12-07): two leaves with the same code both claimed the same instrument on Allocazione.
  describe('the same «Ticker o ISIN» on two leaves', () => {
    const factors = (codes: [string, string, string]): ClassTargetDraft => ({
      assetClass: 'equity',
      subCategoryEnabled: true,
      subTargets: [
        {
          name: 'Fattoriali',
          percentage: 100,
          specificAssetsEnabled: true,
          specificAssets: [
            { name: 'Value', targetPercentage: 34, instrument: codes[0] },
            { name: 'Momentum', targetPercentage: 33, instrument: codes[1] },
            { name: 'Quality', targetPercentage: 33, instrument: codes[2] },
          ],
        },
      ],
    });

    it('lets three different codes through, and rows with no code', () => {
      expect(findTargetProblem(100, [factors(['IE00TEST0017', 'IE00TEST0025', 'ALFA.MI'])])).toBeNull();
      expect(findTargetProblem(100, [factors(['', '  ', ''])])).toBeNull();
    });

    it('points at the SECOND row, case and spaces ignored, and names the first', () => {
      expect(findTargetProblem(100, [factors(['IE00TEST0017', ' ie00test0017 ', 'ALFA.MI'])])).toEqual({
        kind: 'instrument-duplicate',
        assetClass: 'equity',
        subIndex: 0,
        assetIndex: 1,
        code: 'IE00TEST0017',
        first: { assetClass: 'equity', subName: 'Fattoriali', assetName: 'Value' },
      });
    });

    it('reads the whole tree: a class leaf, a sub-category leaf and a specific asset', () => {
      const bonds: ClassTargetDraft = { ...flatClass('bonds'), instrument: 'alfa.mi' };
      const commodity: ClassTargetDraft = {
        assetClass: 'commodity',
        subCategoryEnabled: true,
        subTargets: [{ name: 'Oro', percentage: 100, specificAssetsEnabled: false, instrument: 'IE00TEST0025' }],
      };
      expect(findTargetProblem(100, [bonds, factors(['IE00TEST0017', 'IE00TEST0033', 'ALFA.MI'])])).toEqual({
        kind: 'instrument-duplicate',
        assetClass: 'equity',
        subIndex: 0,
        assetIndex: 2,
        code: 'ALFA.MI',
        first: { assetClass: 'bonds' },
      });
      expect(findTargetProblem(100, [factors(['IE00TEST0017', 'IE00TEST0025', 'ALFA.MI']), commodity])).toEqual({
        kind: 'instrument-duplicate',
        assetClass: 'commodity',
        subIndex: 0,
        code: 'IE00TEST0025',
        first: { assetClass: 'equity', subName: 'Fattoriali', assetName: 'Momentum' },
      });
    });

    it('counts only the codes «Salva» writes: not Liquidità, not a level that is no longer a leaf', () => {
      const cash: ClassTargetDraft = { ...flatClass('cash'), instrument: 'IE00TEST0017' };
      const parent: ClassTargetDraft = { ...factors(['IE00TEST0017', 'IE00TEST0025', 'IE00TEST0033']), instrument: 'IE00TEST0025' };
      parent.subTargets[0].instrument = 'IE00TEST0033';
      expect(findTargetProblem(100, [cash, parent])).toBeNull();
    });
  });
});
