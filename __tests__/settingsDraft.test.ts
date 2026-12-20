/**
 * The settings draft (lib/utils/settingsDraft.ts) — the ONE reducer behind Impostazioni's six
 * tabs since 2026-10-08.
 *
 * PERCHÉ ESISTE: the page used to hold 70 `useState`s; splitting it into six views means every
 * field now travels slice → view → patch → compose, and a field that one of those steps forgets
 * is written as a default with a green toast — the bug of 2026-09-25, when «Salva» dropped the
 * allocation sub-targets. So the identity `composeSettingsDocument(sliceSettings(doc), doc)
 * ≡ doc` is pinned on a document that carries EVERY field the page writes, plus the round-trip
 * fixture the service is held to; the dirty check and the focus-across-tabs plumbing are pinned
 * beside it.
 *
 * REGRESSION GUARD, seen red (2026-10-08): `dividendCashAssetId` removed from the dividendi slice
 * and from `composeSettingsDocument` (the identity on both fixtures); `spendingRolesEnabled`
 * removed from the spese slice (idem).
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  cleanAllocazioneSlice,
  composeSettingsDocument,
  createSettingsDraft,
  isSliceDirty,
  revealTargetProblem,
  settingsDraftReducer,
  sliceSettings,
  targetFieldId,
  type SettingsSlices,
} from '@/lib/utils/settingsDraft';
import type { AssetAllocationSettings, AssetAllocationTarget } from '@/types/assets';
import { FULL_PAGE_SETTINGS, STORED_IDEAL_ALLOCATION, STORED_SETTINGS } from './fixtures/storedSettings';

/** `getDefaultTargets()` of the service, without the service (its module loads the SDK). */
const DEFAULT_TARGETS: AssetAllocationTarget = {
  equity: { targetPercentage: 60, subCategoryConfig: { enabled: false, categories: [] } },
  bonds: { targetPercentage: 40, subCategoryConfig: { enabled: false, categories: ['Governativi'] } },
  cash: { targetPercentage: 0, useFixedAmount: false, fixedAmount: 0, subCategoryConfig: { enabled: false, categories: ['Conto corrente'] } },
};

/** Every key «Salva» hands to `setSettings` — the write surface of the page, as a checklist. */
const WRITTEN_KEYS = [
  'autoCalculateEquityBonds', 'cashflowHistoryStartYear', 'checkingAccountSubCategory', 'costCentersEnabled',
  'defaultCreditCashAssetId', 'defaultDebitCashAssetId', 'dividendCashAssetId', 'dividendIncomeCategoryId', 'investmentCashAssetId',
  'dividendIncomeSubCategoryId', 'expenseSplitEnabled', 'familyMembers', 'goalBasedInvestingEnabled',
  'goalDrivenAllocationEnabled', 'includePrimaryResidenceInFIRE', 'laborIncomeCategoryIds', 'monthlyEmailEnabled',
  'monthlyEmailRecipients', 'pensionReturnStartMonth', 'performanceExcludesCash', 'performanceIncludesExcludedAssets',
  'performanceIncludesPensionFunds', 'plannedAnnualExpenses', 'realEstateCostCategories', 'riskFreeMode', 'riskFreeRate',
  'spendingReviewEmailEnabled', 'spendingRolesEnabled', 'stampDutyEnabled', 'stampDutyRate', 'targets',
  'transferFeeCategoryId', 'transferFeeSubCategoryId', 'userAge', 'withdrawalRate',
  'yearlyEmailEnabled',
].sort();

function composeOk(slices: SettingsSlices, current = FULL_PAGE_SETTINGS) {
  const result = composeSettingsDocument(slices, current);
  if (!result.ok) throw new Error(`compose refused: ${result.problem.kind}`);
  return result;
}

describe('sliceSettings ∘ composeSettingsDocument — the identity', () => {
  it('gives back a document that carries every field the page writes', () => {
    const { document } = composeOk(sliceSettings(FULL_PAGE_SETTINGS, DEFAULT_TARGETS));

    expect(document).toEqual(FULL_PAGE_SETTINGS);
    expect(Object.keys(document).sort()).toEqual(WRITTEN_KEYS);
  });

  it('keeps every field of the round-trip fixture the page owns', () => {
    const { document } = composeOk(sliceSettings(STORED_SETTINGS, DEFAULT_TARGETS), STORED_SETTINGS);

    const { targets, familyMembers, respectPensionLockInFire, pensionInpsRetirementAge, pensionRitaLongUnemployment, ...owned } = STORED_SETTINGS;
    expect(document).toMatchObject(owned);
    // The three RITA fields are FIRE's: declared on the Parametri del piano tile, never written here.
    expect(document).not.toHaveProperty('respectPensionLockInFire');
    expect(document).not.toHaveProperty('pensionInpsRetirementAge');
    expect(document).not.toHaveProperty('pensionRitaLongUnemployment');
    expect(respectPensionLockInFire && pensionInpsRetirementAge && pensionRitaLongUnemployment).toBeTruthy();
    // A sparse class entry comes back with its config filled in, the percentage untouched.
    expect(document.targets.equity.targetPercentage).toBe(targets.equity.targetPercentage);
    expect(document.targets.bonds.targetPercentage).toBe(targets.bonds.targetPercentage);
    expect(document.targets.equity.subCategoryConfig).toEqual({ enabled: false, categories: [] });
    // A member saved without the flag is written with it off (what the form always did).
    expect(document.familyMembers).toEqual([{ ...familyMembers[0], isFirstEmploymentPost2007: false }]);
  });

  it('seeds a brand-new account from the fallback targets and the defaults', () => {
    const slices = sliceSettings(null, DEFAULT_TARGETS);

    expect(slices.allocazione.classes.equity.targetPercentage).toBe(60);
    expect(slices.allocazione.classes.bonds.categories).toEqual(['Governativi']);
    expect(slices.allocazione.classes.crypto).toEqual({ instrument: '', targetPercentage: 0, subCategoryEnabled: false, categories: [], subTargets: [], expanded: false });
    expect(slices.allocazione.autoCalculate).toBe(false);
    expect(slices.generale.stampDutyRate).toBe(0.2);
    expect(slices.generale.cashflowHistoryStartYear).toBe(2025);
    expect(slices.spese.defaultDebitCashAssetId).toBe('__none__');
    expect(slices.dividendi.dividendIncomeCategoryId).toBe('');
  });

  it('derives the auto-calc switch from age and rate when the flag was never saved', () => {
    const { autoCalculateEquityBonds: _flag, ...legacy } = FULL_PAGE_SETTINGS;
    void _flag;
    expect(sliceSettings(legacy, DEFAULT_TARGETS).allocazione.autoCalculate).toBe(true);
    expect(sliceSettings({ ...legacy, riskFreeRate: undefined }, DEFAULT_TARGETS).allocazione.autoCalculate).toBe(false);
  });

  it('settles Azioni and Obbligazioni from the formula when the switch is on', () => {
    // 125 − 41 − 3,25 × 5 = 67,75 of equity; the other classes (5 + 4 + 7,5 + 6 + 2, cash fixed) take 24,5 of it.
    const slices = sliceSettings({ ...FULL_PAGE_SETTINGS, autoCalculateEquityBonds: true }, DEFAULT_TARGETS);

    expect(slices.allocazione.classes.equity.targetPercentage).toBe(43.25);
    expect(slices.allocazione.classes.bonds.targetPercentage).toBe(32.25);
  });

  it('carries the model portfolio criteria through from the document read just before «Salva»', () => {
    const slices = sliceSettings(STORED_SETTINGS, DEFAULT_TARGETS);
    // The page loaded another copy; the document now holds the criteria saved from Allocazione › Accumulo.
    const stale = { ...STORED_SETTINGS, idealAllocation: undefined } as AssetAllocationSettings;
    expect(composeOk(slices, stale).document).not.toHaveProperty('idealAllocation');

    expect(composeOk(slices, STORED_SETTINGS).document.idealAllocation).toEqual(STORED_IDEAL_ALLOCATION);
  });

  it('writes an emptied select or input as undefined, never as its sentinel', () => {
    const slices = sliceSettings(FULL_PAGE_SETTINGS, DEFAULT_TARGETS);
    slices.dividendi = { dividendIncomeCategoryId: '', dividendIncomeSubCategoryId: '', dividendCashAssetId: '__none__' };
    slices.spese = { ...slices.spese, defaultDebitCashAssetId: '__none__', transferFeeCategoryId: '' };
    slices.generale = { ...slices.generale, pensionReturnStartMonth: '' };
    slices.allocazione = { ...slices.allocazione, userAge: undefined };

    const { document } = composeOk(slices);

    expect(document.dividendIncomeCategoryId).toBeUndefined();
    expect(document.dividendCashAssetId).toBeUndefined();
    expect(document.defaultDebitCashAssetId).toBeUndefined();
    expect(document.transferFeeCategoryId).toBeUndefined();
    expect(document.pensionReturnStartMonth).toBeUndefined();
    // Present-but-undefined: the service's `'x' in settings` guard needs the KEY to clear the field.
    expect('userAge' in document).toBe(true);
    expect(document.userAge).toBeUndefined();
  });
});

describe('composeSettingsDocument — the first broken rule, with its tab', () => {
  it('refuses a group that does not add up and names where it is', () => {
    const slices = sliceSettings(FULL_PAGE_SETTINGS, DEFAULT_TARGETS);
    slices.allocazione.classes.commodity.subTargets[0].percentage = 90;

    const result = composeSettingsDocument(slices, FULL_PAGE_SETTINGS);

    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.tab).toBe('allocazione');
    expect(result.problem).toEqual({ kind: 'sub-total', assetClass: 'commodity', total: 90 });
  });

  it('drops an unnamed subcategory row before validating and writing, and hands the cleaned tree back', () => {
    const slices = sliceSettings(FULL_PAGE_SETTINGS, DEFAULT_TARGETS);
    const equity = slices.allocazione.classes.equity;
    equity.subTargets = [...equity.subTargets, { name: '  ', percentage: 15, specificAssetsEnabled: false, specificAssets: [], instrument: '', expanded: false }];

    const result = composeOk(slices);

    expect(result.document.targets.equity.subTargets).toEqual(FULL_PAGE_SETTINGS.targets.equity.subTargets);
    expect(result.cleaned.classes.equity.subTargets).toHaveLength(2);
    expect(result.cleaned.classes.equity.categories).toEqual(['World', 'Small Cap']);
    expect(cleanAllocazioneSlice(result.cleaned)).toBe(result.cleaned);
  });

  // 2026-12-07: the engine reads an instrument's sub-category trimmed; a target saved as «World » matched nothing.
  it('writes a subcategory name without the spaces around it, and refuses a negative fixed cash', () => {
    const slices = sliceSettings(FULL_PAGE_SETTINGS, DEFAULT_TARGETS);
    const equity = slices.allocazione.classes.equity;
    equity.subTargets = equity.subTargets.map((row, index) => (index === 0 ? { ...row, name: ' World ' } : row));

    const result = composeOk(slices);
    expect(Object.keys(result.document.targets.equity.subTargets ?? {})).toEqual(Object.keys(FULL_PAGE_SETTINGS.targets.equity.subTargets ?? {}));
    expect(result.cleaned.classes.equity.subTargets[0].name).toBe('World');
    expect(result.cleaned.classes.equity.categories).toEqual(['World', 'Small Cap']);

    const negative = sliceSettings(FULL_PAGE_SETTINGS, DEFAULT_TARGETS);
    negative.allocazione.cashUseFixedAmount = true;
    negative.allocazione.cashFixedAmount = -500;
    const refused = composeSettingsDocument(negative, null);
    expect(refused.ok).toBe(false);
    if (!refused.ok) expect(refused.problem).toEqual({ kind: 'negative-target', assetClass: 'cash', fixedAmount: true });
  });
});

describe('isSliceDirty — the dot on the tab', () => {
  const saved = sliceSettings(FULL_PAGE_SETTINGS, DEFAULT_TARGETS);

  it('is false on the slices as read', () => {
    for (const tab of ['allocazione', 'generale', 'spese', 'dividendi'] as const) {
      expect(isSliceDirty(tab, saved, saved), tab).toBe(false);
    }
  });

  it('marks ONLY the tab that edits the field', () => {
    const draft = settingsDraftReducer(
      { slices: saved, saved, loaded: true, pendingFocus: null },
      { type: 'generale/set', patch: { costCentersEnabled: false } }
    ).slices;

    expect(isSliceDirty('generale', draft, saved)).toBe(true);
    expect(isSliceDirty('allocazione', draft, saved)).toBe(false);
    expect(isSliceDirty('spese', draft, saved)).toBe(false);
    expect(isSliceDirty('dividendi', draft, saved)).toBe(false);
  });

  it('ignores an empty member row, a reordered list, an opened group and float noise', () => {
    const draft: SettingsSlices = {
      ...saved,
      generale: {
        ...saved.generale,
        familyMembers: [...saved.generale.familyMembers, { id: 'new', name: '', grossAnnualIncome: '', isFirstEmploymentPost2007: false, firstEmploymentYear: '' }],
        laborIncomeCategoryIds: [...saved.generale.laborIncomeCategoryIds].reverse(),
      },
      allocazione: {
        ...saved.allocazione,
        classes: {
          ...saved.allocazione.classes,
          equity: { ...saved.allocazione.classes.equity, expanded: true, targetPercentage: 55.5 + 1e-12 },
        },
      },
    };

    expect(isSliceDirty('generale', draft, saved)).toBe(false);
    expect(isSliceDirty('allocazione', draft, saved)).toBe(false);
  });

  it('sees a renamed sub-target and a changed specific asset', () => {
    const equity = saved.allocazione.classes.equity;
    const renamed = { ...saved, allocazione: { ...saved.allocazione, classes: { ...saved.allocazione.classes, equity: { ...equity, subTargets: [{ ...equity.subTargets[1], name: 'Mid Cap' }, equity.subTargets[0]] } } } };
    const asset = { ...saved, allocazione: { ...saved.allocazione, classes: { ...saved.allocazione.classes, equity: { ...equity, subTargets: [{ ...equity.subTargets[0], specificAssets: [{ name: 'SWDA', targetPercentage: 61, instrument: '' }, { name: 'VWCE', targetPercentage: 39, instrument: '' }] }, equity.subTargets[1]] } } } };

    expect(isSliceDirty('allocazione', renamed, saved)).toBe(true);
    expect(isSliceDirty('allocazione', asset, saved)).toBe(true);
  });
});

describe('settingsDraftReducer', () => {
  it('starts unloaded, with nothing dirty', () => {
    const draft = createSettingsDraft();
    expect(draft.loaded).toBe(false);
    expect(isSliceDirty('allocazione', draft.slices, draft.saved)).toBe(false);
  });

  it('reset reads the document into both sides and clears the pending focus', () => {
    const edited = settingsDraftReducer(createSettingsDraft(), { type: 'focus', fieldId: 'crypto' });
    const draft = settingsDraftReducer(edited, { type: 'reset', document: FULL_PAGE_SETTINGS, fallbackTargets: DEFAULT_TARGETS });

    expect(draft.loaded).toBe(true);
    expect(draft.pendingFocus).toBeNull();
    expect(draft.slices).toBe(draft.saved);
    expect(draft.slices.allocazione.classes.crypto.targetPercentage).toBe(7.5);
  });

  it('a fresher read of the same account keeps the open groups open, any other reset closes them', () => {
    const read = { type: 'reset', document: FULL_PAGE_SETTINGS, fallbackTargets: DEFAULT_TARGETS } as const;
    const loaded = settingsDraftReducer(createSettingsDraft(), read);
    const { equity } = loaded.slices.allocazione.classes;
    const open = settingsDraftReducer(loaded, {
      type: 'allocazione/setClass',
      assetClass: 'equity',
      patch: { expanded: true, subTargets: [{ ...equity.subTargets[0], expanded: true }, equity.subTargets[1]] },
    });
    // The fresher document holds the same rows in the other order: an open list follows its name.
    const entry = FULL_PAGE_SETTINGS.targets.equity;
    const document = { ...FULL_PAGE_SETTINGS, targets: { ...FULL_PAGE_SETTINGS.targets, equity: { ...entry, subTargets: Object.fromEntries(Object.entries(entry.subTargets!).reverse()) } } };

    const reread = settingsDraftReducer(open, { ...read, document, keepOpen: true });
    expect(reread.slices.allocazione.classes.equity.expanded).toBe(true);
    expect(reread.slices.allocazione.classes.bonds.expanded).toBe(false);
    expect(reread.slices.allocazione.classes.equity.subTargets.map((row) => [row.name, row.expanded])).toEqual([
      [equity.subTargets[1].name, false],
      [equity.subTargets[0].name, true],
    ]);
    expect(isSliceDirty('allocazione', reread.slices, reread.saved)).toBe(false);

    expect(settingsDraftReducer(open, read).slices.allocazione.classes.equity.expanded).toBe(false);
  });

  it('re-settles the formula pair on every allocation edit while the switch is on', () => {
    const loaded = settingsDraftReducer(createSettingsDraft(), { type: 'reset', document: FULL_PAGE_SETTINGS, fallbackTargets: DEFAULT_TARGETS });
    const on = settingsDraftReducer(loaded, { type: 'allocazione/set', patch: { autoCalculate: true } });
    expect(on.slices.allocazione.classes.equity.targetPercentage).toBe(43.25);

    // Crypto 7,5 → 10 takes 2,5 more out of Azioni; Obbligazioni keep the formula's residual.
    const crypto = settingsDraftReducer(on, { type: 'allocazione/setClass', assetClass: 'crypto', patch: { targetPercentage: 10 } });
    expect(crypto.slices.allocazione.classes.equity.targetPercentage).toBe(40.75);
    expect(crypto.slices.allocazione.classes.bonds.targetPercentage).toBe(32.25);
    // The slices it did not touch keep their identity: a view of another tab sees the same props.
    expect(crypto.slices.generale).toBe(loaded.slices.generale);
  });

  it('saved makes the cleaned tree the new baseline', () => {
    const loaded = settingsDraftReducer(createSettingsDraft(), { type: 'reset', document: FULL_PAGE_SETTINGS, fallbackTargets: DEFAULT_TARGETS });
    const equity = loaded.slices.allocazione.classes.equity;
    const withEmptyRow = settingsDraftReducer(loaded, {
      type: 'allocazione/setClass',
      assetClass: 'equity',
      patch: { subTargets: [...equity.subTargets, { name: '', percentage: 0, specificAssetsEnabled: false, specificAssets: [], instrument: '', expanded: false }] },
    });
    const result = composeOk(withEmptyRow.slices);
    const saved = settingsDraftReducer(withEmptyRow, { type: 'saved', cleaned: result.cleaned });

    expect(saved.slices.allocazione.classes.equity.subTargets).toHaveLength(2);
    expect(isSliceDirty('allocazione', saved.slices, saved.saved)).toBe(false);
  });

  it('replaceTargets puts the factory targets in, the cash pair with them', () => {
    const loaded = settingsDraftReducer(createSettingsDraft(), { type: 'reset', document: FULL_PAGE_SETTINGS, fallbackTargets: DEFAULT_TARGETS });
    const reset = settingsDraftReducer(loaded, { type: 'allocazione/replaceTargets', targets: DEFAULT_TARGETS });

    expect(reset.slices.allocazione.classes.equity.targetPercentage).toBe(60);
    expect(reset.slices.allocazione.cashUseFixedAmount).toBe(false);
    expect(reset.slices.allocazione.cashFixedAmount).toBe(0);
    expect(reset.slices.allocazione.userAge).toBe(41);
    expect(isSliceDirty('allocazione', reset.slices, reset.saved)).toBe(true);
  });

  it('focus is held until the view consumes it', () => {
    const focused = settingsDraftReducer(createSettingsDraft(), { type: 'focus', fieldId: targetFieldId.subPct('equity', 1) });
    expect(focused.pendingFocus).toBe('target-equity-sub-1-pct');
    const consumed = settingsDraftReducer(focused, { type: 'focusConsumed' });
    expect(consumed.pendingFocus).toBeNull();
    expect(settingsDraftReducer(consumed, { type: 'focusConsumed' })).toBe(consumed);
  });
});

// «Ticker o ISIN» (2026-11-23). Seen red with the class's code written with its subcategories on
// (`classCode` without the leaf condition) and with the dirty check reading every code of the draft.
describe('the user’s «Ticker o ISIN» on a leaf of the targets', () => {
  const CODED_TARGETS: AssetAllocationTarget = {
    ...FULL_PAGE_SETTINGS.targets,
    equity: {
      targetPercentage: 55.5,
      subCategoryConfig: { enabled: true, categories: ['World', 'Small Cap', 'Tematici'] },
      subTargets: {
        World: {
          targetPercentage: 60,
          specificAssetsEnabled: true,
          specificAssets: [
            { name: 'Alfa', targetPercentage: 60, instrument: 'ALFA.MI' },
            { name: 'Gamma', targetPercentage: 40 },
          ],
        },
        'Small Cap': { targetPercentage: 30, instrument: 'IE00TEST0017' },
        Tematici: 10,
      },
    },
    crypto: { targetPercentage: 7.5, subCategoryConfig: { enabled: false, categories: [] }, instrument: 'BETA' },
  };
  const coded = { ...FULL_PAGE_SETTINGS, targets: CODED_TARGETS };
  const read = () => sliceSettings(coded, DEFAULT_TARGETS);
  const withClass = (slices: SettingsSlices, assetClass: 'equity' | 'crypto' | 'cash', patch: object): SettingsSlices => ({
    ...slices,
    allocazione: {
      ...slices.allocazione,
      classes: { ...slices.allocazione.classes, [assetClass]: { ...slices.allocazione.classes[assetClass], ...patch } },
    },
  });

  it('is read on the three levels and written back as it was', () => {
    const { classes } = read().allocazione;

    expect(classes.crypto.instrument).toBe('BETA');
    expect(classes.bonds.instrument).toBe('');
    expect(classes.equity.subTargets.map((row) => row.instrument)).toEqual(['', 'IE00TEST0017', '']);
    expect(classes.equity.subTargets[0].specificAssets.map((row) => row.instrument)).toEqual(['ALFA.MI', '']);
    expect(composeOk(read(), coded).document.targets).toEqual(CODED_TARGETS);
  });

  it('is written upper-cased on a leaf, a number where there is none', () => {
    const rows = read().allocazione.classes.equity.subTargets;
    const { targets } = composeOk(
      withClass(read(), 'equity', { subTargets: [rows[0], { ...rows[1], instrument: '' }, { ...rows[2], instrument: ' gamma.mi ' }] })
    ).document;

    expect(targets.equity.subTargets?.['Small Cap']).toBe(30);
    // Not «alfa.mi»: a specific asset of the fixture holds it, and one code sits on one row (2026-12-07).
    expect(targets.equity.subTargets?.Tematici).toEqual({ targetPercentage: 10, instrument: 'GAMMA.MI' });
  });

  it('is not written on a level that is not a leaf, nor on Liquidità', () => {
    const rows = read().allocazione.classes.equity.subTargets;
    let slices = withClass(read(), 'equity', { instrument: 'ALFA.MI', subTargets: [{ ...rows[0], instrument: 'BETA' }, rows[1], rows[2]] });
    slices = withClass(slices, 'cash', { instrument: 'BETA', subCategoryEnabled: false });
    const { targets } = composeOk(slices).document;

    expect(targets.equity).not.toHaveProperty('instrument');
    expect(targets.equity.subTargets?.World).not.toHaveProperty('instrument');
    expect(targets.cash).not.toHaveProperty('instrument');
  });

  it('makes the tab dirty on a leaf only, and not for its case', () => {
    const rows = read().allocazione.classes.equity.subTargets;
    const dirty = (slices: SettingsSlices) => isSliceDirty('allocazione', slices, read());

    expect(dirty(withClass(read(), 'crypto', { instrument: 'ALFA.MI' }))).toBe(true);
    expect(dirty(withClass(read(), 'crypto', { instrument: 'beta' }))).toBe(false);
    expect(dirty(withClass(read(), 'equity', { subTargets: [rows[0], rows[1], { ...rows[2], instrument: 'ALFA.MI' }] }))).toBe(true);
    // Left on a level that is no longer a leaf: nothing «Salva» would write.
    expect(dirty(withClass(read(), 'equity', { instrument: 'ALFA.MI' }))).toBe(false);
    expect(dirty(withClass(read(), 'equity', { subTargets: [{ ...rows[0], instrument: 'BETA' }, rows[1], rows[2]] }))).toBe(false);
  });

  it('refuses a malformed one and takes the reader to its field, the groups above it open', () => {
    const rows = read().allocazione.classes.equity.subTargets;
    const wrong = withClass(read(), 'equity', {
      subTargets: [{ ...rows[0], specificAssets: [rows[0].specificAssets[0], { ...rows[0].specificAssets[1], instrument: 'due parole' }] }, rows[1], rows[2]],
    });
    const result = composeSettingsDocument(wrong, coded);
    expect(result).toMatchObject({ ok: false, problem: { kind: 'instrument-invalid', assetClass: 'equity', subIndex: 0, assetIndex: 1 } });

    const slice = read().allocazione;
    const reveal = (where: { subIndex?: number; assetIndex?: number }) => revealTargetProblem({ kind: 'instrument-invalid', assetClass: 'equity', ...where }, slice);
    expect(reveal({}).fieldId).toBe('target-equity-instrument');
    expect(reveal({ subIndex: 1 }).fieldId).toBe('target-equity-sub-1-instrument');
    expect(reveal({ subIndex: 1 }).slice.classes.equity.subTargets[1].expanded).toBe(false);
    const asset = reveal({ subIndex: 0, assetIndex: 1 });
    expect(asset.fieldId).toBe('target-equity-sub-0-asset-1-instrument');
    expect(asset.slice.classes.equity).toMatchObject({ expanded: true, subTargets: [{ expanded: true }, {}, {}] });
  });

  // 2026-12-07. Red with the duplicate left to the generic branch (it focused the asset's NAME).
  it('refuses the same code on two leaves and takes the reader to the second field', () => {
    const rows = read().allocazione.classes.equity.subTargets;
    const [first, second] = rows[0].specificAssets;
    const twice = withClass(read(), 'equity', {
      subTargets: [{ ...rows[0], specificAssets: [{ ...first, instrument: 'IE00TEST0025' }, { ...second, instrument: 'ie00test0025' }] }, rows[1], rows[2]],
    });
    const result = composeSettingsDocument(twice, coded);
    expect(result).toMatchObject({ ok: false, problem: { kind: 'instrument-duplicate', assetClass: 'equity', subIndex: 0, assetIndex: 1, code: 'IE00TEST0025' } });

    const reveal = revealTargetProblem(
      { kind: 'instrument-duplicate', assetClass: 'equity', subIndex: 0, assetIndex: 1, code: 'IE00TEST0025', first: { assetClass: 'equity', subName: rows[0].name, assetName: first.name } },
      read().allocazione
    );
    expect(reveal.fieldId).toBe('target-equity-sub-0-asset-1-instrument');
    expect(reveal.slice.classes.equity).toMatchObject({ expanded: true, subTargets: [{ expanded: true }, {}, {}] });
  });
});

describe('revealTargetProblem — where «Salva» takes the reader', () => {
  const slice = sliceSettings(FULL_PAGE_SETTINGS, DEFAULT_TARGETS).allocazione;

  // 2026-12-07
  it('points at the percentage of a negative target: the field of the class, or of the row', () => {
    expect(revealTargetProblem({ kind: 'negative-target', assetClass: 'bonds' }, slice).fieldId).toBe('bonds');
    expect(revealTargetProblem({ kind: 'negative-target', assetClass: 'cash', fixedAmount: true }, slice).fieldId).toBe('cash');
    const { slice: opened, fieldId } = revealTargetProblem({ kind: 'negative-target', assetClass: 'equity', subIndex: 1 }, slice);
    expect(fieldId).toBe('target-equity-sub-1-pct');
    expect(opened.classes.equity.expanded).toBe(true);
  });

  it('opens the class and points at the first row as shown for a group that does not add up', () => {
    const { slice: opened, fieldId } = revealTargetProblem({ kind: 'sub-total', assetClass: 'equity', total: 90 }, slice);

    expect(opened.classes.equity.expanded).toBe(true);
    // Rows are listed by name: «Small Cap» (index 1) comes before «World» (index 0).
    expect(fieldId).toBe('target-equity-sub-1-pct');
    expect(slice.classes.equity.expanded).toBe(false);
  });

  it('opens the subcategory’s asset list too for an asset rule', () => {
    const { slice: opened, fieldId } = revealTargetProblem(
      { kind: 'specific-empty', assetClass: 'equity', subIndex: 0, subName: 'World' },
      slice
    );

    expect(opened.classes.equity.expanded).toBe(true);
    expect(opened.classes.equity.subTargets[0].expanded).toBe(true);
    expect(fieldId).toBe('target-equity-sub-0-asset-add');
  });

  it('points at the first editable class when the total is short', () => {
    expect(revealTargetProblem({ kind: 'total-below-100', total: 80 }, slice).fieldId).toBe('equity');
    expect(revealTargetProblem({ kind: 'total-below-100', total: 80 }, { ...slice, autoCalculate: true }).fieldId).toBe('commodity');
  });
});

// The Settings bundle and the type files stay light (2026-11-12): Impostazioni shows «Criteri del modello»
// read-only, so it must never pull the 900-line optimizer nor its narrative (which imports the plan's words);
// a type file imports nothing from lib/. Seen red with DEFAULT_IDEAL_ALLOCATION imported from the optimizer,
// with a constant read back from the narrative, and with runGuarded's body kept in shared.tsx; the type-file
// check reads a relative path into lib/ too since 2026-11-18, seen red with `../lib/utils/runGuarded`.
describe('module hygiene of the model portfolio', () => {
  const source = (path: string) => readFileSync(path, 'utf8');
  const importsOf = (text: string) => [...text.matchAll(/from\s+['"]([^'"]+)['"]/g)].map((m) => m[1]);

  it('settingsDraft and IdealAllocationSummary import neither the optimizer nor its narrative', () => {
    for (const path of ['lib/utils/settingsDraft.ts', 'components/settings/IdealAllocationSummary.tsx']) {
      const imports = importsOf(source(path));
      expect(imports.filter((spec) => /weightOptimizer(Narrative)?$/.test(spec)), path).toEqual([]);
    }
  });

  it('the optimizer, plan and model types import nothing from lib/', () => {
    for (const path of ['types/optimizer.ts', 'types/accumulationPlan.ts', 'types/modelPortfolio.ts']) {
      expect(importsOf(source(path)).filter((spec) => spec.startsWith('@/lib') || /(^|\/)lib\//.test(spec)), path).toEqual([]);
    }
  });

  it('runGuarded lives once, in lib/utils/runGuarded.ts', () => {
    expect(source('components/settings/tabs/shared.tsx')).not.toContain('async function runGuarded');
    expect(source('lib/utils/runGuarded.ts')).toContain('export async function runGuarded');
  });
});

// The risk-free reference (owner, 2026-12-07): the BTP for an account that never chose, the choice a dirty edit.
describe('the risk-free reference in the draft', () => {
  it('an account that never chose reads the BTP, and «Salva» writes the mode explicitly', () => {
    const { riskFreeMode: _mode, ...never } = FULL_PAGE_SETTINGS;
    void _mode;
    const slices = sliceSettings(never, DEFAULT_TARGETS);

    expect(slices.allocazione.riskFreeMode).toBe('btp10y');
    expect(composeOk(slices, never).document.riskFreeMode).toBe('btp10y');
    // The stored rate is kept beside it: the formula's, and the fallback of the BTP.
    expect(slices.allocazione.riskFreeRate).toBe(3.25);
  });

  it('changing the mode makes Allocazione dirty and moves no target', () => {
    const loaded = settingsDraftReducer(createSettingsDraft(), { type: 'reset', document: { ...FULL_PAGE_SETTINGS, autoCalculateEquityBonds: true }, fallbackTargets: DEFAULT_TARGETS });
    const switched = settingsDraftReducer(loaded, { type: 'allocazione/set', patch: { riskFreeMode: 'btp10y' } });

    expect(isSliceDirty('allocazione', switched.slices, switched.saved)).toBe(true);
    expect(switched.slices.allocazione.classes).toEqual(loaded.slices.allocazione.classes);
  });

  it('a new rate — what «Aggiorna» dispatches — settles the pair in the draft', () => {
    const loaded = settingsDraftReducer(createSettingsDraft(), { type: 'reset', document: { ...FULL_PAGE_SETTINGS, autoCalculateEquityBonds: true }, fallbackTargets: DEFAULT_TARGETS });
    const updated = settingsDraftReducer(loaded, { type: 'allocazione/set', patch: { riskFreeRate: 4.25 } });

    // One point of rate is five points of Azioni.
    expect(updated.slices.allocazione.classes.equity.targetPercentage).toBeCloseTo(loaded.slices.allocazione.classes.equity.targetPercentage - 5, 6);
  });
});
