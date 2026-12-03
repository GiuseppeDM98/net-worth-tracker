/**
 * How the report names an instrument (lib/utils/instrumentMatch.ts, 2026-12-03). Seen on a real run: «Nome (TICKER, ISIN)» and
 * «Nome (TICKER) — ISIN non verificato» read as instruments to create, beside the held ones. Invented names.
 * Mutations that turned it red: the ISIN read in the first piece alone; the ticker not searched; the note after the
 * parentheses left in; the guard on the asset's own ISIN dropped, or kept on the ticker alone; the words that are not
 * a ticker left to the share classes.
 */
import { describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/firebase/config', () => ({ db: {}, auth: { currentUser: null } }));
import type { Asset } from '@/types/assets';
import { matchNamedInstrument, splitInstrumentList, splitNamed } from '@/lib/utils/instrumentMatch';

const asset = (id: string, overrides: Partial<Asset>): Asset => ({
  id, userId: 'u1', ticker: '', name: id, type: 'etf', assetClass: 'equity', currency: 'EUR', quantity: 5, currentPrice: 10,
  lastPriceUpdate: new Date(0), createdAt: new Date(0), updatedAt: new Date(0), ...overrides,
});

describe('splitNamed', () => {
  it.each([
    ['Fondo fenicottero (FENI, IE00TEST0017)', { head: 'Fondo fenicottero', isin: 'IE00TEST0017', ticker: 'FENI' }],
    ['Fondo fenicottero (IE00TEST0017, MOT)', { head: 'Fondo fenicottero', isin: 'IE00TEST0017' }],
    ['Fondo fenicottero (FENI) — ISIN non verificato', { head: 'Fondo fenicottero', ticker: 'FENI' }],
    ['Fondo fenicottero (IT0000000EI1, da comprare sul MOT)', { head: 'Fondo fenicottero', isin: 'IT0000000EI1' }],
    ['IE00TEST0017', { head: '', isin: 'IE00TEST0017' }],
    ['Fondo fenicottero (Acc)', { head: 'Fondo fenicottero (Acc)' }],
    ['Fondo fenicottero (ETC)', { head: 'Fondo fenicottero (ETC)' }],
    ['Fondo fenicottero (UCITS ETF, HEDGED)', { head: 'Fondo fenicottero (UCITS ETF, HEDGED)' }],
    ['Fondo fenicottero (ETF, FENI, IE00TEST0017)', { head: 'Fondo fenicottero', isin: 'IE00TEST0017', ticker: 'FENI' }],
    ['Fondo fenicottero (1C)', { head: 'Fondo fenicottero (1C)' }],
    ['BTP airone (2035)', { head: 'BTP airone (2035)' }],
    ['Fondo fenicottero (USD)', { head: 'Fondo fenicottero (USD)' }],
    ['Fondo fenicottero', { head: 'Fondo fenicottero' }],
  ])('%s', (text, expected) => expect(splitNamed(text)).toEqual(expected));

  it('splits a list of instruments', () => {
    expect(splitInstrumentList('A (FENI); B (ORNI) — ISIN non verificati')).toEqual(['A (FENI)', 'B (ORNI) — ISIN non verificati']);
    expect(splitInstrumentList(undefined)).toEqual([]);
  });
});

describe('matchNamedInstrument', () => {
  const feni = asset('feni', { name: 'Fenicottero UCITS ETF EUR Acc', ticker: 'FENI.MI' });
  const coin = asset('coin', { name: 'Moneta ornitorinco', ticker: 'GB00TEST0025.SG' });
  const found = (text: string, assets: Asset[]) => matchNamedInstrument(text, [], assets).asset?.id ?? null;

  it('finds the held one by its ticker, by its ISIN used as a ticker, with or without the note', () => {
    expect(found('Un nome diverso (FENI, IE00TEST0017)', [feni, coin])).toBe('feni');
    expect(found('Un nome diverso (FENI) — ISIN non verificato', [feni, coin])).toBe('feni');
    expect(found('Ornitorinco (ORN, GB00TEST0025)', [feni, coin])).toBe('coin');
  });

  it('never takes an asset whose own ISIN is another', () => {
    expect(found('Un nome diverso (FENI, IE00TEST0017)', [{ ...feni, isin: 'IE00ALTRO009' }])).toBeNull();
    // By its name too, and through the candidate's name or ticker (2026-12-03).
    const other = { ...feni, name: 'Fenicottero', isin: 'IE00ALTRO009' };
    expect(found('Fenicottero (IE00TEST0017)', [other])).toBeNull();
    const candidate = { name: 'Fenicottero', isin: 'IE00TEST0017', ticker: 'FENI', exchange: 'XMIL', note: '' };
    for (const text of ['Fenicottero (FENI, IE00TEST0017)', 'Fenicottero', undefined]) {
      expect(matchNamedInstrument(text, [candidate], [other]).asset).toBeNull();
      expect(matchNamedInstrument(text, [candidate], [{ ...other, isin: undefined }]).asset?.id).toBe('feni');
    }
    // One the search read as held is the held one: a BTP Valore has an ISIN for who subscribed it and one on the market.
    expect(matchNamedInstrument('Fenicottero (IE00TEST0017)', [{ ...candidate, alreadyHeld: true }], [other]).asset?.id).toBe('feni');
  });
});
