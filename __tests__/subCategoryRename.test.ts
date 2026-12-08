/**
 * Tests for lib/utils/subCategoryRename.ts — a sub-category renamed in Impostazioni › Allocazione is
 * followed by the instruments filed under its old name (2026-12-07).
 *
 * The targets are keyed by NAME and an instrument carries the name as text: until this, a rename left
 * every instrument of the sleeve under a name no target carried — the sleeve read 0% COMPRA and its
 * euros were on no row. Pure: the draft and the asset list in, the renames and the patches out.
 * Invented, round figures.
 */

import { describe, expect, it } from 'vitest';
import { settingsDraftReducer, sliceSettings, type AllocazioneSlice, type SettingsDraft } from '@/lib/utils/settingsDraft';
import { describeSubCategoryRename, findSubCategoryRenames, planSubCategoryRename } from '@/lib/utils/subCategoryRename';
import type { Asset, AssetAllocationTarget } from '@/types/assets';

const TARGETS: AssetAllocationTarget = {
  equity: {
    targetPercentage: 60,
    subCategoryConfig: { enabled: true, categories: ['World', 'Emergenti'] },
    subTargets: { World: 70, Emergenti: 30 },
  },
  bonds: {
    targetPercentage: 40,
    subCategoryConfig: { enabled: true, categories: ['Governativi'] },
    subTargets: { Governativi: 100 },
  },
};

const read = (): AllocazioneSlice => sliceSettings({ userId: 'u1', targets: TARGETS } as never, {}).allocazione;

/** The slice with one row of a class renamed, as the name field's `onChange` does it. */
function rename(slice: AllocazioneSlice, assetClass: 'equity' | 'bonds', from: string, to: string): AllocazioneSlice {
  const draft = slice.classes[assetClass];
  return {
    ...slice,
    classes: { ...slice.classes, [assetClass]: { ...draft, subTargets: draft.subTargets.map((row) => (row.name === from ? { ...row, name: to } : row)) } },
  };
}

const asset = (id: string, fields: Partial<Asset>): Asset => ({ id, userId: 'u1', name: id, assetClass: 'equity', ...fields }) as Asset;

describe('findSubCategoryRenames', () => {
  it('finds nothing on a document just read', () => {
    expect(findSubCategoryRenames(read())).toEqual([]);
  });

  it('names the class, the saved name and the new one', () => {
    expect(findSubCategoryRenames(rename(read(), 'equity', 'World', 'Globale'))).toEqual([{ assetClass: 'equity', from: 'World', to: 'Globale' }]);
  });

  it('trims the new name, and reads a change of case as a rename', () => {
    expect(findSubCategoryRenames(rename(read(), 'equity', 'World', ' world '))).toEqual([{ assetClass: 'equity', from: 'World', to: 'world' }]);
  });

  it('is not a rename: a row added, a row deleted, a row emptied', () => {
    const slice = read();
    const equity = slice.classes.equity;
    const added = { ...slice, classes: { ...slice.classes, equity: { ...equity, subTargets: [...equity.subTargets, { ...equity.subTargets[0], name: 'Tematici', savedName: undefined }] } } };
    const deleted = { ...slice, classes: { ...slice.classes, equity: { ...equity, subTargets: equity.subTargets.slice(1) } } };
    expect(findSubCategoryRenames(added)).toEqual([]);
    expect(findSubCategoryRenames(deleted)).toEqual([]);
    expect(findSubCategoryRenames(rename(slice, 'equity', 'World', '  '))).toEqual([]);
  });

  it('ignores a class whose sub-categories are switched off', () => {
    const renamed = rename(read(), 'equity', 'World', 'Globale');
    const off = { ...renamed, classes: { ...renamed.classes, equity: { ...renamed.classes.equity, subCategoryEnabled: false } } };
    expect(findSubCategoryRenames(off)).toEqual([]);
  });

  it('starts again from the written names once «Salva» has gone through', () => {
    const renamed = rename(read(), 'equity', 'World', 'Globale');
    const state: SettingsDraft = { slices: { allocazione: renamed } as never, saved: { allocazione: read() } as never, loaded: true, pendingFocus: null };
    const after = settingsDraftReducer(state, { type: 'saved', cleaned: renamed });
    expect(findSubCategoryRenames(after.slices.allocazione)).toEqual([]);
    // …and a second rename starts from the name just written.
    expect(findSubCategoryRenames(rename(after.slices.allocazione, 'equity', 'Globale', 'Mondo'))).toEqual([{ assetClass: 'equity', from: 'Globale', to: 'Mondo' }]);
  });
});

describe('planSubCategoryRename', () => {
  const renames = [{ assetClass: 'equity' as const, from: 'World', to: 'Globale' }];

  it('moves the instruments of the class filed under the old name, and only those', () => {
    const assets = [
      asset('a', { subCategory: 'World' }),
      asset('b', { subCategory: ' World ' }),
      asset('c', { subCategory: 'Emergenti' }),
      asset('d', { assetClass: 'bonds', subCategory: 'World' }),
      asset('e', {}),
    ];
    expect(planSubCategoryRename(assets, renames)).toEqual([
      { assetId: 'a', subCategory: 'Globale' },
      { assetId: 'b', subCategory: 'Globale' },
    ]);
  });

  it('follows a leg of a composite, in the leg’s own class', () => {
    const composite = asset('m', {
      assetClass: 'equity',
      subCategory: 'Multi',
      composition: [
        { assetClass: 'equity', percentage: 60, subCategory: 'World' },
        { assetClass: 'bonds', percentage: 40, subCategory: 'World' },
      ],
    });
    expect(planSubCategoryRename([composite], renames)).toEqual([
      {
        assetId: 'm',
        composition: [
          { assetClass: 'equity', percentage: 60, subCategory: 'Globale' },
          { assetClass: 'bonds', percentage: 40, subCategory: 'World' },
        ],
      },
    ]);
  });

  it('applies two renames at once on the names as they were: a swap swaps', () => {
    const swap = [
      { assetClass: 'equity' as const, from: 'World', to: 'Emergenti' },
      { assetClass: 'equity' as const, from: 'Emergenti', to: 'World' },
    ];
    expect(planSubCategoryRename([asset('a', { subCategory: 'World' }), asset('c', { subCategory: 'Emergenti' })], swap)).toEqual([
      { assetId: 'a', subCategory: 'Emergenti' },
      { assetId: 'c', subCategory: 'World' },
    ]);
  });

  it('plans nothing with no rename or no instrument under the old name', () => {
    expect(planSubCategoryRename([asset('a', { subCategory: 'World' })], [])).toEqual([]);
    expect(planSubCategoryRename([asset('c', { subCategory: 'Emergenti' })], renames)).toEqual([]);
  });
});

describe('describeSubCategoryRename', () => {
  const one = [{ assetClass: 'equity' as const, from: 'World', to: 'Globale' }];

  it('says which sleeve and how many instruments followed it', () => {
    expect(describeSubCategoryRename(one, 3)).toBe('«World» ora è «Globale» anche su 3 strumenti.');
    expect(describeSubCategoryRename(one, 1)).toBe('«World» ora è «Globale» anche su 1 strumento.');
  });

  it('counts the sleeves when more than one was renamed', () => {
    const two = [...one, { assetClass: 'bonds' as const, from: 'Governativi', to: 'Titoli di Stato' }];
    expect(describeSubCategoryRename(two, 4)).toBe('2 sottocategorie rinominate anche su 4 strumenti.');
  });

  it('says nothing when no instrument carried the old name', () => {
    expect(describeSubCategoryRename(one, 0)).toBeNull();
  });
});
