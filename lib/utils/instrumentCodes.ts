/**
 * The «Ticker o ISIN» of a leaf of the allocation targets (2026-11-23), as text: read, stored, matched on an asset.
 * Apart from `targetInstruments.ts` because the allocation service loads it on EVERY page (perf:budget): what only
 * the settings, the Consulente and the plan need stays there.
 */
import type { Asset } from '@/types/assets';

const ISIN = /^[A-Z]{2}[A-Z0-9]{9}[0-9]$/;
const CODE = /^[A-Z0-9.\-=^]+$/;
export const isIsin = (text: string): boolean => ISIN.test(text);
export const INSTRUMENT_CODE_MAX = 20;
export const INSTRUMENT_CODE_INVALID = 'Ticker o ISIN non valido: lettere, cifre e . - = ^, al massimo 20 caratteri.';

/** No field on Liquidità and Immobili: the plan never searches an instrument for them. */
export const hasInstrumentField = (assetClass: string): boolean => assetClass !== 'cash' && assetClass !== 'realestate';

export interface InstrumentCode { isin?: string; ticker?: string }

/** «vwce.de» → ticker VWCE.DE; twelve characters shaped as an ISIN → ISIN; empty or malformed → null. */
export function parseInstrumentCode(text: string | null | undefined): InstrumentCode | null {
  const code = (text ?? '').trim().toUpperCase();
  if (code === '' || code.length > INSTRUMENT_CODE_MAX || !CODE.test(code)) return null;
  return ISIN.test(code) ? { isin: code } : { ticker: code };
}

export function printInstrumentCode(code: InstrumentCode | null | undefined): string {
  return code?.isin ?? code?.ticker ?? '';
}

/** The stored form of what the field holds: the code upper-cased, '' when there is none. */
export function normalizeInstrumentCode(text: string | null | undefined): string {
  return printInstrumentCode(parseInstrumentCode(text));
}

/**
 * The Allocazione page's third-level match: an asset of the class and sub-category whose name or
 * ticker contains the row's name (the rule of always), or whose ISIN or ticker IS the row's code.
 */
export function matchesSpecificAsset(
  asset: Pick<Asset, 'assetClass' | 'subCategory' | 'name' | 'ticker' | 'isin'>,
  specific: { name: string; instrument?: string },
  assetClass: string,
  subCategory: string
): boolean {
  if (asset.assetClass !== assetClass || asset.subCategory !== subCategory) return false;
  const wanted = specific.name.trim().toLowerCase();
  const ticker = (asset.ticker ?? '').toLowerCase();
  if (ticker.includes(wanted) || asset.name.toLowerCase().includes(wanted)) return true;
  const code = parseInstrumentCode(specific.instrument);
  if (code?.isin) return (asset.isin ?? '').replace(/\s+/g, '').toUpperCase() === code.isin;
  return !!code?.ticker && ticker === code.ticker.toLowerCase();
}
