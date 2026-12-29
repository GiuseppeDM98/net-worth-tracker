/**
 * Regressione sul round-trip delle impostazioni (lib/services/assetAllocationService.ts).
 *
 * PERCHÉ ESISTE: `getSettings` E `setSettings` sono DUE whitelist campo per campo — una mappatura
 * esplicita in lettura, due catene di `if (settings.X !== undefined)` in scrittura (una per il ramo
 * con `targets`, che riscrive il documento senza merge, e una per il ramo con `merge: true`).
 * Un campo nuovo aggiunto al tipo e alla pagina Impostazioni ma non a TUTTE E TRE le liste sparisce
 * in silenzio: l'utente clicca Salva, vede il toast di conferma, e al reload trova il default.
 *
 * È successo esattamente così con i tre campi introdotti il 2026-07-27
 * (`performanceIncludesPensionFunds`, `performanceIncludesExcludedAssets`,
 * `pensionReturnStartMonth`): i due switch della base di calcolo erano inerti. Correggere la sola
 * lettura non è bastato — il sintomo era identico e la causa era doppia.
 *
 * assetAllocationService carica il client Firebase SDK a module load — mockato come in
 * __tests__/compareAllocations.test.ts.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('@/lib/firebase/config', () => ({ db: {} }));
vi.mock('@/lib/utils/authFetch', () => ({ authenticatedFetch: vi.fn() }));
vi.mock('@/lib/services/dashboardOverviewInvalidation', () => ({
  invalidateDashboardOverviewSummary: vi.fn(),
}));
vi.mock('firebase/firestore', () => ({
  doc: vi.fn(),
  getDoc: vi.fn(),
  setDoc: vi.fn(),
  deleteField: vi.fn(() => DELETE_SENTINEL),
}));

/** Sentinella riconoscibile al posto di `deleteField()`, che è opaco. */
const DELETE_SENTINEL = { __deleteField: true };

import { getDoc, setDoc } from 'firebase/firestore';
import { getSettings, setSettings } from '@/lib/services/assetAllocationService';
import { invalidateDashboardOverviewSummary } from '@/lib/services/dashboardOverviewInvalidation';
import type { AssetAllocationSettings, AssetAllocationTarget } from '@/types/assets';
// The fixture is shared with settingsDraft.test.ts since 2026-10-08: the page's draft
// is held to the same document the service's whitelists are.
import { STORED_IDEAL_ALLOCATION, STORED_SETTINGS } from './fixtures/storedSettings';

const TARGETS = { equity: { targetPercentage: 100 } } as unknown as AssetAllocationTarget;

/** Il payload passato a `setDoc` dall'ultima chiamata. */
function writtenPayload(): Record<string, unknown> {
  return vi.mocked(setDoc).mock.calls.at(-1)?.[1] as Record<string, unknown>;
}

beforeEach(() => {
  vi.mocked(setDoc).mockClear();
  vi.mocked(setDoc).mockResolvedValue(undefined as never);
  vi.mocked(getDoc).mockResolvedValue({ exists: () => false } as never);
});

describe('getSettings — lettura', () => {
  beforeEach(() => {
    vi.mocked(getDoc).mockResolvedValue({
      exists: () => true,
      data: () => STORED_SETTINGS,
    } as never);
  });

  it('returns the performance-base and pension-return settings instead of dropping them', async () => {
    const settings = await getSettings('user-1');

    expect(settings?.performanceIncludesPensionFunds).toBe(true);
    expect(settings?.performanceIncludesExcludedAssets).toBe(true);
    expect(settings?.performanceExcludesCash).toBe(true);
    expect(settings?.pensionReturnStartMonth).toBe('2026-07');
  });

  it('returns the account for the investments instead of dropping it', async () => {
    const settings = await getSettings('user-1');

    expect(settings?.investmentCashAssetId).toBe('cash-invest');
  });

  it('returns idealAllocation instead of dropping it', async () => {
    const settings = await getSettings('user-1');

    expect(settings?.idealAllocation).toEqual(STORED_IDEAL_ALLOCATION);
  });

  it('keeps returning the pre-existing fields alongside them', async () => {
    const settings = await getSettings('user-1');

    expect(settings?.costCentersEnabled).toBe(true);
    expect(settings?.includePrimaryResidenceInFIRE).toBe(true);
    expect(settings?.respectPensionLockInFire).toBe(true);
    expect(settings?.cashflowHistoryStartYear).toBe(2019);
    expect(settings?.familyMembers).toEqual([{ id: 'm1', name: 'Paolo' }]);
    expect(settings?.expenseSplitEnabled).toBe(true);
    expect(settings?.spendingRolesEnabled).toBe(true);
  });

  it('returns the spending review switch instead of dropping it', async () => {
    const settings = await getSettings('user-1');
    expect(settings?.spendingReviewEmailEnabled).toBe(true);
  });

  it('returns the transfer fee category instead of dropping it', async () => {
    const settings = await getSettings('user-1');

    expect(settings?.transferFeeCategoryId).toBe('cat-fee');
    expect(settings?.transferFeeSubCategoryId).toBe('sub-fee');
  });

  it('returns the property operation defaults instead of dropping them', async () => {
    const settings = await getSettings('user-1');

    expect(settings?.realEstateCostCategories).toEqual(STORED_SETTINGS.realEstateCostCategories);
  });

  it('returns the default dividend account instead of dropping it', async () => {
    const settings = await getSettings('user-1');

    expect(settings?.dividendCashAssetId).toBe('cash-1');
  });

  it('returns the RITA rule settings instead of dropping them', async () => {
    const settings = await getSettings('user-1');

    expect(settings?.pensionInpsRetirementAge).toBe(68);
    expect(settings?.pensionRitaLongUnemployment).toBe(true);
  });

  it('returns null when the user has no settings document yet', async () => {
    vi.mocked(getDoc).mockResolvedValue({ exists: () => false } as never);

    expect(await getSettings('user-1')).toBeNull();
  });
});

describe('setSettings — scrittura, ramo con targets (setDoc senza merge)', () => {
  it('writes the performance-base and pension-return settings', async () => {
    await setSettings('user-1', {
      targets: TARGETS,
      performanceIncludesPensionFunds: true,
      performanceIncludesExcludedAssets: true,
      performanceExcludesCash: true,
      pensionReturnStartMonth: '2026-07',
    } as AssetAllocationSettings);

    expect(writtenPayload()).toMatchObject({
      performanceIncludesPensionFunds: true,
      performanceIncludesExcludedAssets: true,
      performanceExcludesCash: true,
      pensionReturnStartMonth: '2026-07',
    });
  });

  it('writes the RITA rule settings', async () => {
    await setSettings('user-1', {
      targets: TARGETS,
      pensionInpsRetirementAge: 68,
      pensionRitaLongUnemployment: false,
    } as AssetAllocationSettings);

    expect(writtenPayload()).toMatchObject({
      pensionInpsRetirementAge: 68,
      pensionRitaLongUnemployment: false,
    });
  });

  it('drops the start month from the payload when it is cleared', async () => {
    // Questo ramo riscrive il documento partendo da quello esistente: togliere la chiave la rimuove.
    vi.mocked(getDoc).mockResolvedValue({
      exists: () => true,
      data: () => ({ pensionReturnStartMonth: '2026-07' }),
    } as never);

    await setSettings('user-1', {
      targets: TARGETS,
      pensionReturnStartMonth: undefined,
    } as AssetAllocationSettings);

    expect(writtenPayload()).not.toHaveProperty('pensionReturnStartMonth');
  });

  it('leaves an untouched start month alone when the key is absent from the update', async () => {
    vi.mocked(getDoc).mockResolvedValue({
      exists: () => true,
      data: () => ({ pensionReturnStartMonth: '2026-07' }),
    } as never);

    await setSettings('user-1', { targets: TARGETS } as AssetAllocationSettings);

    expect(writtenPayload().pensionReturnStartMonth).toBe('2026-07');
  });

  // Età, risk-free e le due categorie dividendi si possono SVUOTARE dalla UI. Senza la guardia
  // `'x' in settings` questo ramo le riportava indietro: parte da `...existingData` e con
  // `!== undefined` un campo svuotato non sovrascriveva nulla (bug corretto il 2026-08-29).
  it.each([
    ['userAge', 34],
    ['riskFreeRate', 3.5],
    ['dividendIncomeCategoryId', 'cat-1'],
    ['dividendIncomeSubCategoryId', 'sub-1'],
    ['dividendCashAssetId', 'cash-1'],
    ['transferFeeCategoryId', 'cat-fee'],
    ['transferFeeSubCategoryId', 'sub-fee'],
    ['investmentCashAssetId', 'cash-invest'],
  ])('drops %s from the payload when it is cleared', async (field, stored) => {
    vi.mocked(getDoc).mockResolvedValue({
      exists: () => true,
      data: () => ({ [field]: stored }),
    } as never);

    await setSettings('user-1', {
      targets: TARGETS,
      [field]: undefined,
    } as AssetAllocationSettings);

    expect(writtenPayload()).not.toHaveProperty(field);
  });

  it.each([
    ['userAge', 34],
    ['riskFreeRate', 3.5],
    ['dividendIncomeCategoryId', 'cat-1'],
    ['dividendIncomeSubCategoryId', 'sub-1'],
    ['dividendCashAssetId', 'cash-1'],
    ['transferFeeCategoryId', 'cat-fee'],
    ['transferFeeSubCategoryId', 'sub-fee'],
    ['investmentCashAssetId', 'cash-invest'],
  ])('leaves an untouched %s alone when the key is absent from the update', async (field, stored) => {
    vi.mocked(getDoc).mockResolvedValue({
      exists: () => true,
      data: () => ({ [field]: stored }),
    } as never);

    await setSettings('user-1', { targets: TARGETS } as AssetAllocationSettings);

    expect(writtenPayload()[field]).toBe(stored);
  });
});

describe('setSettings — scrittura, ramo senza targets (merge: true)', () => {
  it('writes the performance-base and pension-return settings', async () => {
    await setSettings('user-1', {
      performanceIncludesPensionFunds: true,
      performanceIncludesExcludedAssets: false,
      performanceExcludesCash: false,
      pensionReturnStartMonth: '2026-07',
    } as AssetAllocationSettings);

    expect(writtenPayload()).toMatchObject({
      performanceIncludesPensionFunds: true,
      performanceIncludesExcludedAssets: false,
      performanceExcludesCash: false,
      pensionReturnStartMonth: '2026-07',
    });
  });

  it('writes the RITA rule settings', async () => {
    await setSettings('user-1', {
      pensionInpsRetirementAge: 70,
      pensionRitaLongUnemployment: true,
    } as AssetAllocationSettings);

    expect(writtenPayload()).toMatchObject({
      pensionInpsRetirementAge: 70,
      pensionRitaLongUnemployment: true,
    });
  });

  it('uses deleteField to clear the start month, since omitting the key would keep it', async () => {
    await setSettings('user-1', {
      pensionReturnStartMonth: undefined,
    } as AssetAllocationSettings);

    expect(writtenPayload().pensionReturnStartMonth).toBe(DELETE_SENTINEL);
  });

  // Un flag di funzionalità deve sopravvivere a ENTRAMBE le catene: il ramo `targets` scrive
  // con setDoc senza merge, quindi un campo non ricopiato lì sparisce al primo salvataggio
  // dell'allocazione (doc/guide/impostazioni.md § Settings — the FIVE places).
  it('writes expenseSplitEnabled through both chains', async () => {
    await setSettings('user-1', { expenseSplitEnabled: true } as AssetAllocationSettings);
    expect(writtenPayload().expenseSplitEnabled).toBe(true);

    await setSettings('user-1', { targets: TARGETS, expenseSplitEnabled: true } as AssetAllocationSettings);
    expect(writtenPayload().expenseSplitEnabled).toBe(true);
  });

  // 2026-11-29: seen red with the flag dropped from either chain of `setSettings`.
  it('writes spendingReviewEmailEnabled through both chains', async () => {
    await setSettings('user-1', { spendingReviewEmailEnabled: true } as AssetAllocationSettings);
    expect(writtenPayload().spendingReviewEmailEnabled).toBe(true);

    await setSettings('user-1', { targets: TARGETS, spendingReviewEmailEnabled: true } as AssetAllocationSettings);
    expect(writtenPayload().spendingReviewEmailEnabled).toBe(true);
  });

  it('writes spendingRolesEnabled through both chains', async () => {
    await setSettings('user-1', { spendingRolesEnabled: true } as AssetAllocationSettings);
    expect(writtenPayload().spendingRolesEnabled).toBe(true);

    await setSettings('user-1', { targets: TARGETS, spendingRolesEnabled: true } as AssetAllocationSettings);
    expect(writtenPayload().spendingRolesEnabled).toBe(true);
  });

  // A LIST through both chains: `merge: true` replaces an array whole, where a map would keep a
  // removed default key by key; an entry without a subcategory carries no `undefined` (Firestore refuses it).
  it('writes realEstateCostCategories through both chains, an entry without subcategory without the key', async () => {
    const list = [{ kind: 'notary' as const, categoryId: 'cat-home', subCategoryId: undefined }];
    await setSettings('user-1', { realEstateCostCategories: list } as AssetAllocationSettings);
    expect(writtenPayload().realEstateCostCategories).toEqual([{ kind: 'notary', categoryId: 'cat-home' }]);

    await setSettings('user-1', { targets: TARGETS, realEstateCostCategories: list } as AssetAllocationSettings);
    expect(writtenPayload().realEstateCostCategories).toEqual([{ kind: 'notary', categoryId: 'cat-home' }]);
  });

  it('clears realEstateCostCategories in both chains when the key is sent empty', async () => {
    await setSettings('user-1', { realEstateCostCategories: undefined } as AssetAllocationSettings);
    expect(writtenPayload().realEstateCostCategories).toBe(DELETE_SENTINEL);

    vi.mocked(getDoc).mockResolvedValue({ exists: () => true, data: () => ({ realEstateCostCategories: [{ kind: 'notary', categoryId: 'x' }] }) } as never);
    await setSettings('user-1', { targets: TARGETS, realEstateCostCategories: undefined } as AssetAllocationSettings);
    expect(writtenPayload()).not.toHaveProperty('realEstateCostCategories');
  });

  it('does not touch the start month when the key is absent from the update', async () => {
    await setSettings('user-1', { costCentersEnabled: true } as AssetAllocationSettings);

    expect(writtenPayload()).not.toHaveProperty('pensionReturnStartMonth');
  });

  // Lo stesso per gli altri quattro campi svuotabili: qui si scrive con merge, quindi omettere
  // la chiave lascerebbe il valore vecchio — serve un deleteField() esplicito (2026-08-29).
  it.each(['userAge', 'riskFreeRate', 'dividendIncomeCategoryId', 'dividendIncomeSubCategoryId', 'dividendCashAssetId', 'transferFeeCategoryId', 'transferFeeSubCategoryId', 'investmentCashAssetId'])(
    'uses deleteField to clear %s, since omitting the key would keep it',
    async (field) => {
      await setSettings('user-1', { [field]: undefined } as unknown as AssetAllocationSettings);

      expect(writtenPayload()[field]).toBe(DELETE_SENTINEL);
    }
  );

  it.each(['userAge', 'riskFreeRate', 'dividendIncomeCategoryId', 'dividendIncomeSubCategoryId', 'dividendCashAssetId', 'transferFeeCategoryId', 'transferFeeSubCategoryId', 'investmentCashAssetId'])(
    'does not touch %s when the key is absent from the update',
    async (field) => {
      await setSettings('user-1', { costCentersEnabled: true } as AssetAllocationSettings);

      expect(writtenPayload()).not.toHaveProperty(field);
    }
  );
});

describe('setSettings — i criteri del modello', () => {
  it('writes idealAllocation through both chains', async () => {
    await setSettings('user-1', { idealAllocation: STORED_IDEAL_ALLOCATION } as AssetAllocationSettings);
    expect(writtenPayload().idealAllocation).toEqual(STORED_IDEAL_ALLOCATION);

    await setSettings('user-1', { targets: TARGETS, idealAllocation: STORED_IDEAL_ALLOCATION } as AssetAllocationSettings);
    expect(writtenPayload().idealAllocation).toEqual(STORED_IDEAL_ALLOCATION);
  });

  // «Salva i criteri» (Allocazione › Accumulo) sends ONLY idealAllocation.
  it('writes the criteria alone: no other setting is in the payload', async () => {
    await setSettings('user-1', { idealAllocation: STORED_IDEAL_ALLOCATION } as AssetAllocationSettings);

    const payload = writtenPayload();
    expect(payload.idealAllocation).toEqual(STORED_IDEAL_ALLOCATION);
    expect(Object.keys(payload).filter((key) => key !== 'idealAllocation' && key !== 'userId' && key !== 'updatedAt')).toEqual([]);
  });

  // An «Applica» of the Consulente writes the targets alone, and the targets branch replaces the document:
  // the stored criteria ride on the existing data (2026-11-12). Seen red without the existingData spread.
  it('keeps the stored criteria when only the targets are written', async () => {
    vi.mocked(getDoc).mockResolvedValue({ exists: () => true, data: () => ({ targets: TARGETS, idealAllocation: STORED_IDEAL_ALLOCATION }) } as never);
    await setSettings('user-1', { targets: TARGETS } as AssetAllocationSettings);
    expect(writtenPayload().idealAllocation).toEqual(STORED_IDEAL_ALLOCATION);
  });

  it('leaves the criteria alone when the key is absent from the update', async () => {
    await setSettings('user-1', { costCentersEnabled: true } as AssetAllocationSettings);
    expect(writtenPayload()).not.toHaveProperty('idealAllocation');
  });

  it('drops an optional bound that is undefined: Firestore refuses undefined inside an array', async () => {
    await setSettings('user-1', {
      idealAllocation: { ...STORED_IDEAL_ALLOCATION, instrumentLimits: [{ assetId: 'asset-1', minPct: undefined, maxPct: 40 }] },
    } as AssetAllocationSettings);

    expect(writtenPayload().idealAllocation).toMatchObject({ instrumentLimits: [{ assetId: 'asset-1', maxPct: 40 }] });
    expect((writtenPayload().idealAllocation as { instrumentLimits: object[] }).instrumentLimits[0]).not.toHaveProperty('minPct');
  });
});

describe('setSettings — i riepiloghi delle pagine', () => {
  // Il riepilogo resta fresco per tutto il giorno: ogni campo che il payload legge deve invalidarlo,
  // anche quando arriva da solo (prima reggeva per caso: Impostazioni manda sempre il bollo).
  beforeEach(() => vi.mocked(invalidateDashboardOverviewSummary).mockClear());

  it.each([
    ['goalBasedInvestingEnabled', { goalBasedInvestingEnabled: true }],
    ['pensionReturnStartMonth', { pensionReturnStartMonth: '2026-01' }],
    ['pensionReturnStartMonth svuotato', { pensionReturnStartMonth: undefined }],
    ['stampDutyEnabled', { stampDutyEnabled: false }],
    // Storico's Driver starts from this year.
    ['cashflowHistoryStartYear', { cashflowHistoryStartYear: 2026 }],
  ])('invalida per %s', async (_field, update) => {
    await setSettings('user-1', update as Partial<AssetAllocationSettings> as AssetAllocationSettings);

    expect(invalidateDashboardOverviewSummary).toHaveBeenCalledWith('user-1', 'overview_settings_updated');
  });

  it('non invalida per un campo che il payload non legge', async () => {
    await setSettings('user-1', { costCentersEnabled: true } as AssetAllocationSettings);

    expect(invalidateDashboardOverviewSummary).not.toHaveBeenCalled();
  });
});
