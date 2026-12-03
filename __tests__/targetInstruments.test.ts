/**
 * The instruments a user pins on the allocation targets (lib/utils/targetInstruments.ts, 2026-11-23):
 * the code, the leaves, the asset a leaf names, what «Applica» carries over and what leaves, the
 * block the Consulente's prompts read. Invented names: «Alfa» (ALFA.MI), «Beta» (BETA, in dollars),
 * «Gamma» (no code).
 *
 * Mutations seen red (2026-12-02): an ISIN read as a ticker; the ISIN in a name read before the field,
 * and read by default; the bare symbol matched before the exact ticker; the old percentage kept on a
 * preserved sub-category; `dropped` left empty; `stock` for every specific asset; the block printed
 * with nothing pinned; `matchesSpecificAsset` without the code.
 */
import { describe, expect, it } from 'vitest';
import type { Asset, AssetAllocationTarget } from '@/types/assets';
import { INSTRUMENT_CODE_MAX, hasInstrumentField, matchesSpecificAsset, normalizeInstrumentCode, parseInstrumentCode } from '@/lib/utils/instrumentCodes';
import {
  USER_PINS_HEADER,
  countUserInstruments,
  describeDroppedInstruments,
  findLeafAsset,
  formatUserPinsForPrompt,
  instrumentTypeFromQuote,
  isPinnedLeaf,
  listTargetLeaves,
  nameWithoutCode,
  preserveUserInstruments,
  typeOfLeaf,
  type TargetLeaf,
} from '@/lib/utils/targetInstruments';

const NOW = new Date('2026-11-23T12:00:00.000Z');
const ISIN = 'IE00TEST0017';

function asset(id: string, overrides: Partial<Asset> = {}): Asset {
  return {
    id, userId: 'u1', ticker: '', name: id, type: 'etf', assetClass: 'equity', subCategory: 'Tematici', currency: 'EUR',
    quantity: 10, currentPrice: 100, lastPriceUpdate: NOW, createdAt: NOW, updatedAt: NOW, ...overrides,
  };
}

const leaf = (overrides: Partial<TargetLeaf> = {}): TargetLeaf => ({ assetClass: 'equity', subCategory: 'Tematici', pctOfParent: 100, code: null, ...overrides });
const classLabel = (assetClass: string) => ({ equity: 'Azioni', bonds: 'Obbligazioni', commodity: 'Materie prime' })[assetClass] ?? assetClass;

/** Three specific assets under Tematici, a coded sub-category, a plain one, a coded class. */
const TARGETS: AssetAllocationTarget = {
  equity: {
    targetPercentage: 70,
    subTargets: {
      Tematici: {
        targetPercentage: 30,
        specificAssetsEnabled: true,
        specificAssets: [
          { name: 'Alfa', targetPercentage: 50, instrument: 'ALFA.MI' },
          { name: 'Beta', targetPercentage: 30, instrument: 'BETA' },
          { name: 'Gamma', targetPercentage: 20 },
        ],
      },
      Mondo: { targetPercentage: 50, instrument: ISIN },
      Emergenti: 20,
    },
  },
  bonds: { targetPercentage: 30, instrument: 'OBBL.MI' },
};

describe('parseInstrumentCode', () => {
  it('reads a ticker and an ISIN, upper-cased', () => {
    expect(parseInstrumentCode(' alfa.mi ')).toEqual({ ticker: 'ALFA.MI' });
    expect(parseInstrumentCode('ie00test0017')).toEqual({ isin: ISIN });
    expect(parseInstrumentCode('^GSPC')).toEqual({ ticker: '^GSPC' });
    expect(normalizeInstrumentCode('beta')).toBe('BETA');
  });

  it('answers null for nothing, for too long a text and for what is not a code', () => {
    for (const text of ['', '   ', null, undefined, 'A'.repeat(INSTRUMENT_CODE_MAX + 1), 'ALFA MI', 'ALFA/MI']) {
      expect(parseInstrumentCode(text)).toBeNull();
      expect(normalizeInstrumentCode(text)).toBe('');
    }
    expect(parseInstrumentCode('A'.repeat(INSTRUMENT_CODE_MAX))).not.toBeNull();
  });

  it('has no field on Liquidità and Immobili', () => {
    expect(['equity', 'bonds', 'commodity', 'crypto', 'cash', 'realestate'].filter(hasInstrumentField)).toEqual(['equity', 'bonds', 'commodity', 'crypto']);
  });
});

describe('listTargetLeaves', () => {
  it('lists a class without sub-categories, a sub-category and each specific asset, with their weights', () => {
    expect(listTargetLeaves(TARGETS)).toEqual([
      { assetClass: 'equity', subCategory: 'Tematici', specificName: 'Alfa', pctOfParent: 50, code: { ticker: 'ALFA.MI' } },
      { assetClass: 'equity', subCategory: 'Tematici', specificName: 'Beta', pctOfParent: 30, code: { ticker: 'BETA' } },
      { assetClass: 'equity', subCategory: 'Tematici', specificName: 'Gamma', pctOfParent: 20, code: null },
      { assetClass: 'equity', subCategory: 'Mondo', pctOfParent: 50, code: { isin: ISIN } },
      { assetClass: 'equity', subCategory: 'Emergenti', pctOfParent: 20, code: null },
      { assetClass: 'bonds', subCategory: '', pctOfParent: 100, code: { ticker: 'OBBL.MI' } },
    ]);
    expect(listTargetLeaves(null)).toEqual([]);
    expect(listTargetLeaves(TARGETS).filter(isPinnedLeaf)).toHaveLength(5);
    expect(countUserInstruments(TARGETS)).toBe(5);
  });

  it('reads an ISIN in a sub-category’s name only when asked, and only while the field is empty', () => {
    const named = (value: AssetAllocationTarget[string]['subTargets']) => ({ equity: { targetPercentage: 100, subTargets: value } });
    const plain = named({ [`Globale (${ISIN}, Milano)`]: 100 });
    expect(listTargetLeaves(plain)[0].code).toBeNull();
    expect(listTargetLeaves(plain, { isinInNames: true })[0].code).toEqual({ isin: ISIN });
    const written = named({ [`Globale (${ISIN})`]: { targetPercentage: 100, instrument: 'ALFA.MI' } });
    expect(listTargetLeaves(written, { isinInNames: true })[0].code).toEqual({ ticker: 'ALFA.MI' });
    expect(nameWithoutCode(`Globale (${ISIN})`)).toBe('Globale');
    expect(nameWithoutCode('Globale (Milano)')).toBe('Globale (Milano)');
  });

  it('takes a switched-off list of specific assets for a sub-category', () => {
    const off: AssetAllocationTarget = {
      equity: { targetPercentage: 100, subTargets: { Tematici: { targetPercentage: 100, specificAssetsEnabled: false, specificAssets: [{ name: 'Alfa', targetPercentage: 100 }] } } },
    };
    expect(listTargetLeaves(off)).toEqual([{ assetClass: 'equity', subCategory: 'Tematici', pctOfParent: 100, code: null }]);
  });
});

describe('findLeafAsset', () => {
  it('finds by ISIN, whatever the asset is called and wherever it sits', () => {
    const fund = asset('a', { name: 'Fondo', isin: ' ie00 test0017 ', assetClass: 'bonds', subCategory: 'Altro' });
    expect(findLeafAsset(leaf({ code: { isin: ISIN } }), [asset('b'), fund])?.id).toBe('a');
  });

  it('finds the exact ticker before the bare symbol of another listing', () => {
    const milan = asset('milano', { ticker: 'BETA.MI' });
    const newYork = asset('new-york', { ticker: 'BETA' });
    expect(findLeafAsset(leaf({ code: { ticker: 'BETA' } }), [milan, newYork])?.id).toBe('new-york');
    expect(findLeafAsset(leaf({ code: { ticker: 'BETA' } }), [milan])?.id).toBe('milano');
    expect(findLeafAsset(leaf({ code: { ticker: 'BETA.MI' } }), [asset('c', { ticker: 'XY', displayTicker: 'beta.mi' })])?.id).toBe('c');
  });

  it('finds a specific asset by name inside its class and sub-category only', () => {
    const wanted = leaf({ specificName: 'Gamma' });
    expect(findLeafAsset(wanted, [asset('a', { name: 'Gamma Corp', subCategory: 'Mondo' }), asset('b', { name: 'Gamma Corp', assetClass: 'bonds' })])).toBeNull();
    expect(findLeafAsset(wanted, [asset('a', { name: 'Gamma Corp' })])?.id).toBe('a');
    // A sub-category without a code names no asset.
    expect(findLeafAsset(leaf(), [asset('a', { name: 'Tematici' })])).toBeNull();
  });

  it('prefers a held asset to one at zero', () => {
    const empty = asset('vuoto', { isin: ISIN, quantity: 0 });
    const held = asset('posseduto', { isin: ISIN });
    expect(findLeafAsset(leaf({ code: { isin: ISIN } }), [empty, held])?.id).toBe('posseduto');
    expect(findLeafAsset(leaf({ code: { isin: ISIN } }), [empty])?.id).toBe('vuoto');
  });
});

describe('matchesSpecificAsset — the Allocazione page’s third level', () => {
  const alfa = asset('a', { name: 'Alfa Corporation', ticker: 'ALFA.MI', isin: ISIN });

  it('matches by a name contained in the name or the ticker, as always', () => {
    expect(matchesSpecificAsset(alfa, { name: ' alfa ' }, 'equity', 'Tematici')).toBe(true);
    expect(matchesSpecificAsset(alfa, { name: 'ALFA.MI' }, 'equity', 'Tematici')).toBe(true);
    expect(matchesSpecificAsset(alfa, { name: 'Delta' }, 'equity', 'Tematici')).toBe(false);
  });

  it('matches by the row’s code a name that says nothing', () => {
    expect(matchesSpecificAsset(alfa, { name: 'La preferita', instrument: ISIN }, 'equity', 'Tematici')).toBe(true);
    expect(matchesSpecificAsset(alfa, { name: 'La preferita', instrument: 'alfa.mi' }, 'equity', 'Tematici')).toBe(true);
    expect(matchesSpecificAsset(alfa, { name: 'La preferita', instrument: 'ALFA' }, 'equity', 'Tematici')).toBe(false);
  });

  it('never matches outside the class and the sub-category', () => {
    expect(matchesSpecificAsset(alfa, { name: 'Alfa', instrument: ISIN }, 'bonds', 'Tematici')).toBe(false);
    expect(matchesSpecificAsset(alfa, { name: 'Alfa', instrument: ISIN }, 'equity', 'Mondo')).toBe(false);
  });
});

describe('typeOfLeaf and instrumentTypeFromQuote', () => {
  it('a specific asset is one security, a coded level is a fund', () => {
    const specific = (assetClass: string, isin?: string) => typeOfLeaf(leaf({ assetClass, specificName: 'Alfa', code: isin ? { isin } : { ticker: 'ALFA.MI' } }));
    expect(specific('equity')).toBe('stock');
    expect(specific('bonds')).toBe('bond');
    expect(specific('bonds', 'DE000TEST001')).toBe('bond');
    expect(specific('commodity')).toBe('etf');
    expect(specific('crypto')).toBe('crypto');
    expect(typeOfLeaf(leaf({ code: { isin: ISIN } }))).toBe('etf');
    expect(typeOfLeaf(leaf({ assetClass: 'bonds', code: { isin: ISIN } }))).toBe('etf');
    expect(typeOfLeaf(leaf({ assetClass: 'bonds', code: { isin: 'IT0000000001' } }))).toBe('bond');
    expect(typeOfLeaf(leaf({ assetClass: 'bonds', code: { ticker: 'OBBL.MI' } }))).toBe('etf');
    expect(typeOfLeaf(leaf({ assetClass: 'crypto', code: { ticker: 'BETA-EUR' } }))).toBe('crypto');
  });

  it('reads Yahoo’s quoteType', () => {
    expect(['EQUITY', 'etf', 'MUTUALFUND', 'CRYPTOCURRENCY', 'INDEX', undefined].map(instrumentTypeFromQuote)).toEqual(['stock', 'etf', 'etf', 'crypto', null, null]);
  });
});

describe('preserveUserInstruments — what «Applica» carries over', () => {
  it('keeps the specific assets and the codes of a sub-category the proposal keeps, with the NEW percentage', () => {
    const next: AssetAllocationTarget = {
      equity: { targetPercentage: 60, subTargets: { tematici: 40, Mondo: 35, Emergenti: 25 } },
      bonds: { targetPercentage: 40 },
    };
    const { targets, dropped } = preserveUserInstruments(next, TARGETS);
    expect(targets).toEqual({
      equity: {
        targetPercentage: 60,
        subTargets: {
          tematici: { targetPercentage: 40, specificAssetsEnabled: true, specificAssets: (TARGETS.equity.subTargets!.Tematici as { specificAssets: unknown }).specificAssets },
          Mondo: { targetPercentage: 35, instrument: ISIN },
          Emergenti: 25,
        },
      },
      bonds: { targetPercentage: 40, instrument: 'OBBL.MI' },
    });
    expect(dropped).toEqual([]);
  });

  it('writes in the field the ISIN a kept name carried, never one of a name the proposal invented', () => {
    const name = `Globale (${ISIN})`;
    const current: AssetAllocationTarget = { equity: { targetPercentage: 100, subTargets: { [name]: 100 } } };
    const next: AssetAllocationTarget = { equity: { targetPercentage: 100, subTargets: { [name]: 60, 'Nuovo (IE00TEST0025)': 40 } } };
    expect(preserveUserInstruments(next, current).targets.equity.subTargets).toEqual({ [name]: { targetPercentage: 60, instrument: ISIN }, 'Nuovo (IE00TEST0025)': 40 });
  });

  it('carries nothing without targets to carry from', () => {
    const next: AssetAllocationTarget = { equity: { targetPercentage: 100, subTargets: { Mondo: 100 } } };
    expect(preserveUserInstruments(next, null)).toEqual({ targets: next, dropped: [] });
  });

  it('says what leaves: a removed sub-category, a renamed one, a code in a name, a class that opens', () => {
    const current: AssetAllocationTarget = {
      equity: { targetPercentage: 60, subTargets: { ...TARGETS.equity.subTargets, [`Globale (${ISIN})`]: 0 } },
      bonds: { targetPercentage: 20, instrument: 'OBBL.MI' },
      commodity: { targetPercentage: 20, instrument: 'ORO.MI' },
    };
    const next: AssetAllocationTarget = {
      equity: { targetPercentage: 80, subTargets: { 'Mondo sviluppato': 60, Emergenti: 40 } },
      bonds: { targetPercentage: 20, subTargets: { Governativi: 100 } },
    };
    const { targets, dropped } = preserveUserInstruments(next, current);
    expect(targets.bonds).not.toHaveProperty('instrument');
    expect(dropped).toEqual([
      { assetClass: 'equity', subCategory: 'Tematici', names: ['Alfa', 'Beta', 'Gamma'] },
      { assetClass: 'equity', subCategory: 'Mondo', names: [ISIN] },
      { assetClass: 'equity', subCategory: `Globale (${ISIN})`, names: [ISIN] },
      { assetClass: 'bonds', subCategory: '', names: ['OBBL.MI'] },
      { assetClass: 'commodity', subCategory: '', names: ['ORO.MI'] },
    ]);
  });

  it('describes a dropped level in one sentence', () => {
    expect(describeDroppedInstruments({ assetClass: 'equity', subCategory: 'Tematici', names: ['Alfa', 'Beta'] }, 'Azioni')).toBe(
      'Azioni › Tematici: Alfa, Beta escono dai target con la sottocategoria.'
    );
    expect(describeDroppedInstruments({ assetClass: 'bonds', subCategory: '', names: ['OBBL.MI'] }, 'Obbligazioni')).toBe(
      'Obbligazioni: OBBL.MI esce dai target con la classe.'
    );
  });
});

describe('formatUserPinsForPrompt', () => {
  it('prints one line per pinned level, with code, weight and state, for a class at 0% too', () => {
    const targets: AssetAllocationTarget = { ...TARGETS, commodity: { targetPercentage: 0, instrument: 'ORO.MI' } };
    const assets = [asset('a', { name: 'Alfa Corporation', ticker: 'ALFA.MI' }), asset('m', { isin: ISIN, quantity: 0 })];
    expect(formatUserPinsForPrompt(targets, assets, classLabel)).toEqual([
      USER_PINS_HEADER,
      'Azioni › Tematici — asset specifici: Alfa [ALFA.MI] 50% (posseduto), Beta [BETA] 30% (non posseduto), Gamma 20% (non posseduto, senza ticker né ISIN)',
      `Azioni › Mondo — strumento voluto: ${ISIN} (non posseduto)`,
      'Obbligazioni — strumento voluto: OBBL.MI (non posseduto)',
      'Materie prime — strumento voluto: ORO.MI (non posseduto)',
    ]);
  });

  it('prints nothing when nothing is pinned', () => {
    expect(formatUserPinsForPrompt({ equity: { targetPercentage: 100, subTargets: { Mondo: 100 } } }, [], classLabel)).toEqual([]);
    expect(formatUserPinsForPrompt(null, [], classLabel)).toEqual([]);
  });
});
