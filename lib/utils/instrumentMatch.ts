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
/**
 * Capitals in parentheses that describe the instrument or its market, never its ticker (2026-12-03): a ticker read
 * there priced a fund as another security, and made a BTP «(IT…, MOT)» an ETF. A bare number is a year, «1C» a share class, «2X» a leverage.
 */
const NOT_A_TICKER = new RegExp(`^(${[
  'EUR|USD|GBP|CHF|JPY|ACC|DIST|DIS|INC|CAP|HDG|HEDGED',
  'ETF|ETFS|ETC|ETCS|ETN|ETNS|ETP|ETPS|UCITS|SICAV|OICR|ESG|SRI|ISIN',
  'BTP|BOT|CCT|CTZ|BUND|OAT',
  'MOT|EUROMOT|EXTRAMOT|ETFPLUS|MTA|EXM|XMIL|XETRA|XETR|XAMS|XPAR|XLON|LSE|NYSE|NASDAQ',
  'USA|UE|EU|\\d+|\\d[A-Z]',
].join('|')})$`);

export interface NamedInstrument { head: string; isin?: string; ticker?: string }

export function splitNamed(text: string): NamedInstrument {
  const trimmed = text.trim();
  if (isIsin(trimmed.toUpperCase())) return { head: '', isin: trimmed.toUpperCase() };
  // «(IT…, da comprare sul MOT)», «(ALFA, IE00…)», «(BETA) — ISIN non verificato».
  const printed = /^(.*)\s\(([^()]+)\)(?:\s+[—–-]\s.*)?$/.exec(trimmed);
  const pieces = (printed?.[2] ?? '').split(',').map((piece) => piece.trim());
  const isin = pieces.map((piece) => piece.toUpperCase()).find(isIsin);
  const ticker = pieces.find((piece) => !isIsin(piece) && TICKER.test(piece) && !NOT_A_TICKER.test(piece));
  if (!printed) return { head: trimmed };
  if (isin || ticker) return { head: printed[1].trim(), ...(isin ? { isin } : {}), ...(ticker ? { ticker } : {}) };
  // No code inside: descriptors — «(Acc)», «(UCITS ETF, HEDGED)», «(2035)» — belong to the name; anything else is a
  // note in words, «(posseduto, scad. 2035)», and the name ends before it (2026-12-08: with the note left in, a
  // held bond matched neither its asset nor the candidate that carried its ISIN, and came back as one to create).
  const describes = printed[2].split(/[\s,]+/).filter((token) => token !== '').every((token) => NOT_A_TICKER.test(token.toUpperCase()));
  return { head: describes ? trimmed : printed[1].trim() };
}

/**
 * The search's sleeve of a sub-target: by its name, else by the name without its closing parentheses when exactly
 * one sleeve answers — a report that adds a note to the strategy's name still reads that sleeve's candidates.
 */
export function findSleeve<T extends { subTarget: string }>(sleeves: readonly T[], name: string): T | undefined {
  const exact = sleeves.find((sleeve) => norm(sleeve.subTarget) === norm(name));
  if (exact) return exact;
  const bare = (text: string) => norm(text.replace(/\s*\([^()]*\)\s*$/, ''));
  const wanted = bare(name);
  const loose = wanted === '' ? [] : sleeves.filter((sleeve) => bare(sleeve.subTarget) === wanted);
  return loose.length === 1 ? loose[0] : undefined;
}

const isinKey = (isin: string | undefined) => (isin ?? '').replace(/\s+/g, '').toUpperCase();
const isinOf = (asset: Asset) => isinKey(asset.isin);

/** Two known ISINs that differ are two instruments, whatever the name or the ticker says (owner, 2026-12-03). */
export function withoutOtherIsins(assets: readonly Asset[], isin: string | undefined): readonly Asset[] {
  const wanted = isinKey(isin);
  return wanted === '' ? assets : assets.filter((asset) => isinOf(asset) === '' || isinOf(asset) === wanted);
}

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
  const own = withoutOtherIsins(assets, named.isin ?? candidate?.isin);
  // A candidate the search read as held may carry another ISIN of the same bond: a BTP Valore has one for who
  // subscribed it and one on the market.
  const theirs = candidate?.alreadyHeld ? assets : withoutOtherIsins(assets, candidate?.isin);
  // The ticker, and an ISIN used as one («GB00….SG»), after the names.
  const asset = (text ? findAssetByName(own, text) : null)
    ?? findAssetByIsin(own, named.isin) ?? (named.head ? findAssetByName(own, named.head) : null)
    ?? (named.ticker ? findAssetByName(own, named.ticker) : null) ?? (named.isin ? findAssetByName(own, named.isin) : null)
    ?? (candidate ? findAssetByIsin(theirs, candidate.isin) ?? findAssetByName(theirs, candidate.name)
      ?? (candidate.ticker ? findAssetByName(theirs, candidate.ticker) : null) : null);
  return { named, candidate, asset };
}
