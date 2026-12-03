/**
 * The instrument a report names, against the search's candidates and the user's assets. One rule for
 * the operating plan's hand-off and for the proposal's real exposure (2026-12-03). Pure.
 *
 * The model writes an instrument in many forms — «Nome», «Nome (TICKER)», «Nome (ISIN)», «Nome (TICKER, ISIN)»,
 * «Nome (TICKER) — ISIN non verificato», an ISIN alone —: each piece is read for what it is, and a held
 * instrument is never taken for one to create.
 */
import type { Asset } from '@/types/assets';
import type { InstrumentCandidates } from '@/lib/utils/allocationAdviceProposal';
import { findAssetByName } from '@/lib/utils/allocationAdviceApply';
import { isIsin } from '@/lib/utils/instrumentCodes';

export type InstrumentCandidate = InstrumentCandidates['sleeves'][number]['candidates'][number];

const norm = (text: string) => text.trim().toLowerCase().replace(/\s+/g, ' ');
const TICKER = /^[A-Z0-9]{2,10}(\.[A-Z]{1,4})?$/;
/** A share class in parentheses is not a ticker. */
const SHARE_CLASS = /^(EUR|USD|GBP|CHF|JPY|ACC|DIST|DIS|INC)$/;

export interface NamedInstrument { head: string; isin?: string; ticker?: string }

export function splitNamed(text: string): NamedInstrument {
  const trimmed = text.trim();
  if (isIsin(trimmed.toUpperCase())) return { head: '', isin: trimmed.toUpperCase() };
  // «(IT…, da comprare sul MOT)», «(ALFA, IE00…)», «(BETA) — ISIN non verificato».
  const printed = /^(.*)\s\(([^()]+)\)(?:\s+[—–-]\s.*)?$/.exec(trimmed);
  const pieces = (printed?.[2] ?? '').split(',').map((piece) => piece.trim());
  const isin = pieces.map((piece) => piece.toUpperCase()).find(isIsin);
  const ticker = pieces.find((piece) => !isIsin(piece) && TICKER.test(piece) && !SHARE_CLASS.test(piece));
  if (!printed || (!isin && !ticker)) return { head: trimmed };
  return { head: printed[1].trim(), ...(isin ? { isin } : {}), ...(ticker ? { ticker } : {}) };
}

const isinOf = (asset: Asset) => (asset.isin ?? '').replace(/\s+/g, '').toUpperCase();

export function findAssetByIsin(assets: readonly Asset[], isin: string | undefined): Asset | null {
  if (!isin) return null;
  const wanted = isin.trim().toUpperCase();
  return assets.find((asset) => isinOf(asset) === wanted) ?? null;
}

/** «A (IT…) + B (IT…)» or «A; B»: each part is an instrument of its own (owner, 2026-11-20). */
export function splitInstrumentList(text: string | undefined): string[] {
  return (text ?? '').split(/\s+\+\s+|;\s*/).map((part) => part.trim()).filter((part) => part !== '');
}

/** The asset and the candidate one named instrument means; with no name, the sleeve's held candidate, else its first. */
export function matchNamedInstrument(
  text: string | undefined,
  candidates: readonly InstrumentCandidate[],
  assets: readonly Asset[]
): { named: NamedInstrument; candidate: InstrumentCandidate | null; asset: Asset | null } {
  const named = splitNamed(text ?? '');
  const namesOne = named.head !== '' || !!named.isin;
  const candidate = candidates.find((c) => !!named.isin && (c.isin ?? '').toUpperCase() === named.isin)
    ?? candidates.find((c) => named.head !== '' && (norm(c.name) === norm(named.head) || norm(c.name) === norm(text ?? '')))
    ?? (namesOne ? null : candidates.find((c) => c.alreadyHeld) ?? candidates[0] ?? null);
  // The ticker, and an ISIN used as one («GB00….SG»), last: never an asset whose own ISIN is another.
  const byCode = [named.ticker, named.isin].map((code) => (code ? findAssetByName(assets, code) : null))
    .find((asset) => asset !== null && (!named.isin || isinOf(asset) === '' || isinOf(asset) === named.isin)) ?? null;
  const asset = (text ? findAssetByName(assets, text) : null)
    ?? findAssetByIsin(assets, named.isin) ?? (named.head ? findAssetByName(assets, named.head) : null)
    ?? byCode
    ?? (candidate ? findAssetByIsin(assets, candidate.isin) ?? findAssetByName(assets, candidate.name)
      ?? (candidate.ticker ? findAssetByName(assets, candidate.ticker) : null) : null);
  return { named, candidate, asset };
}
