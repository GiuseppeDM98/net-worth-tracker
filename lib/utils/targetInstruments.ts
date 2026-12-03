/**
 * The instruments a user pins on the allocation targets (2026-11-23). Every LEAF of the target tree
 * — a class without sub-categories, a sub-category without specific assets, each specific asset —
 * may carry a «Ticker o ISIN». The Consulente reads the leaves, never rewrites them: «Applica» keeps
 * them wherever the proposal keeps their level, and the plan of accumulation creates and buys the
 * ones not held. A ticker fixes listing and currency; an ISIN alone does not.
 * The code itself and the page's match live in `instrumentCodes.ts`, which every page loads: import them from there.
 */
import type { Asset, AssetAllocationTarget, AssetType, SubCategoryTarget } from '@/types/assets';
import { isIsin, normalizeInstrumentCode, parseInstrumentCode, printInstrumentCode, type InstrumentCode } from '@/lib/utils/instrumentCodes';

/** «Globale (IE00…)»: the ISIN a user wrote in a sub-category's name before the field existed. */
export function isinInName(name: string): string | null {
  const printed = /\(([^()]+)\)\s*$/.exec(name.trim());
  const first = printed?.[1].split(',')[0].trim().toUpperCase() ?? '';
  return isIsin(first) ? first : null;
}

/** A sub-category's name without the code in its parentheses. */
export function nameWithoutCode(name: string): string {
  return isinInName(name) ? name.replace(/\s*\([^()]*\)\s*$/, '').trim() : name.trim();
}

const norm = (text: string) => text.trim().toLowerCase().replace(/\s+/g, ' ');
type SubValue = number | SubCategoryTarget | undefined;
const isObject = (value: SubValue): value is SubCategoryTarget => typeof value === 'object' && value !== null;
const tracksSpecific = (value: SubValue): value is SubCategoryTarget =>
  isObject(value) && value.specificAssetsEnabled === true && (value.specificAssets?.length ?? 0) > 0;
const pctOf = (value: number | SubCategoryTarget) => (isObject(value) ? value.targetPercentage : value);

export interface TargetLeaf {
  assetClass: string;
  /** '' on a class without sub-categories. */
  subCategory: string;
  /** Set on a specific asset. */
  specificName?: string;
  /** Of its parent: the sub-category for a specific asset, the class for a sub-category, 100 for a class. */
  pctOfParent: number;
  code: InstrumentCode | null;
}

/**
 * Every leaf of the targets, in the document's order. `isinInNames` reads «Nome (IE…)» as the
 * leaf's code while its field is empty: for the USER's stored targets only — a name a proposal
 * wrote is never the user's choice.
 */
export function listTargetLeaves(targets: AssetAllocationTarget | null | undefined, options: { isinInNames?: boolean } = {}): TargetLeaf[] {
  const leaves: TargetLeaf[] = [];
  for (const [assetClass, entry] of Object.entries(targets ?? {})) {
    const subs = Object.entries(entry.subTargets ?? {});
    if (subs.length === 0) {
      leaves.push({ assetClass, subCategory: '', pctOfParent: 100, code: parseInstrumentCode(entry.instrument) });
      continue;
    }
    for (const [subCategory, value] of subs) {
      if (tracksSpecific(value)) {
        for (const specific of value.specificAssets!) {
          leaves.push({ assetClass, subCategory, specificName: specific.name, pctOfParent: specific.targetPercentage, code: parseInstrumentCode(specific.instrument) });
        }
        continue;
      }
      const written = isObject(value) ? parseInstrumentCode(value.instrument) : null;
      const inName = options.isinInNames ? isinInName(subCategory) : null;
      leaves.push({ assetClass, subCategory, pctOfParent: pctOf(value), code: written ?? (inName ? { isin: inName } : null) });
    }
  }
  return leaves;
}

/** Something the user chose: a specific asset, or a code on a class or a sub-category. */
export const isPinnedLeaf = (leaf: TargetLeaf): boolean => leaf.specificName !== undefined || leaf.code !== null;

/**
 * The asset a leaf names: by ISIN, by ticker (exactly, then without the exchange suffix), else — a
 * specific asset — by the Allocazione page's rule (same class and sub-category, the name or the
 * ticker containing the row's name). A held one wins over one at 0 quotes.
 */
export function findLeafAsset(leaf: TargetLeaf, assets: readonly Asset[]): Asset | null {
  const pool = [...assets.filter((asset) => asset.quantity > 0), ...assets.filter((asset) => !(asset.quantity > 0))];
  const isin = leaf.code?.isin;
  if (isin) {
    const found = pool.find((asset) => (asset.isin ?? '').replace(/\s+/g, '').toUpperCase() === isin);
    if (found) return found;
  }
  const ticker = leaf.code?.ticker?.toLowerCase();
  if (ticker) {
    const tickersOf = (asset: Asset) => [asset.ticker, asset.displayTicker].map((t) => (t ?? '').trim().toLowerCase()).filter((t) => t !== '');
    const bare = (text: string) => text.split('.')[0];
    const found = pool.find((asset) => tickersOf(asset).includes(ticker))
      ?? pool.find((asset) => tickersOf(asset).some((t) => bare(t) === bare(ticker)));
    if (found) return found;
  }
  const wanted = leaf.specificName?.trim().toLowerCase() ?? '';
  if (wanted === '') return null;
  return pool.find((asset) => asset.assetClass === leaf.assetClass && (asset.subCategory ?? '') === leaf.subCategory
    && ((asset.ticker ?? '').toLowerCase().includes(wanted) || asset.name.toLowerCase().includes(wanted))) ?? null;
}

/**
 * The type a leaf's instrument is created with before a quote says better. A specific asset is ONE
 * security — a share in Azioni, a bond in Obbligazioni; a coded class or sub-category is a fund,
 * but for a government bond named by its ISIN alone.
 */
export function typeOfLeaf(leaf: TargetLeaf): AssetType {
  if (leaf.assetClass === 'crypto') return 'crypto';
  const single = leaf.specificName !== undefined;
  if (leaf.assetClass === 'bonds') {
    return single || (!leaf.code?.ticker && /^(IT|XS)/.test(leaf.code?.isin ?? '')) ? 'bond' : 'etf';
  }
  return single && leaf.assetClass === 'equity' ? 'stock' : 'etf';
}

/** Yahoo's `quoteType` as an asset type; null when it says nothing the app distinguishes. */
export function instrumentTypeFromQuote(quoteType: string | undefined): 'stock' | 'etf' | 'crypto' | null {
  switch ((quoteType ?? '').toUpperCase()) {
    case 'EQUITY': return 'stock';
    case 'ETF':
    case 'MUTUALFUND': return 'etf';
    case 'CRYPTOCURRENCY': return 'crypto';
    default: return null;
  }
}

export interface DroppedInstruments { assetClass: string; subCategory: string; names: string[] }
export interface PreservedTargets { targets: AssetAllocationTarget; dropped: DroppedInstruments[] }

/** The code of a sub-category of the USER's targets: its field, else the ISIN in its name. */
const subCodeOf = (name: string, value: SubValue): string =>
  (isObject(value) ? normalizeInstrumentCode(value.instrument) : '') || (isinInName(name) ?? '');

/**
 * `next` (the targets a proposal describes: classes and sub-categories as numbers) with the user's
 * third level and codes carried over from `current` wherever the level survives by name; `dropped`
 * is what leaves with a level the proposal no longer has. A code read in a kept name is written in
 * the field.
 */
export function preserveUserInstruments(next: AssetAllocationTarget, current: AssetAllocationTarget | null | undefined): PreservedTargets {
  const targets: AssetAllocationTarget = {};
  for (const [assetClass, entry] of Object.entries(next)) {
    const before = current?.[assetClass];
    const nextSubs = Object.entries(entry.subTargets ?? {});
    const beforeSubs = Object.entries(before?.subTargets ?? {});
    if (nextSubs.length === 0) {
      // A class keeps its code only while it was a leaf before too.
      const code = beforeSubs.length === 0 ? normalizeInstrumentCode(before?.instrument) : '';
      targets[assetClass] = code ? { ...entry, instrument: code } : { ...entry };
      continue;
    }
    const subTargets: Record<string, number | SubCategoryTarget> = {};
    for (const [name, value] of nextSubs) {
      const found = beforeSubs.find(([oldName]) => norm(oldName) === norm(name));
      const old = found?.[1];
      const code = found ? subCodeOf(found[0], old) : '';
      if (tracksSpecific(old)) {
        subTargets[name] = { targetPercentage: pctOf(value), specificAssetsEnabled: true, specificAssets: old.specificAssets!.map((asset) => ({ ...asset })) };
      } else if (code) {
        subTargets[name] = { targetPercentage: pctOf(value), instrument: code };
      } else {
        subTargets[name] = pctOf(value);
      }
    }
    targets[assetClass] = { ...entry, subTargets };
  }

  const dropped: DroppedInstruments[] = [];
  for (const [assetClass, before] of Object.entries(current ?? {})) {
    const after = targets[assetClass];
    const kept = new Set(Object.keys(after?.subTargets ?? {}).map(norm));
    const beforeSubs = Object.entries(before.subTargets ?? {});
    for (const [name, value] of beforeSubs) {
      if (kept.has(norm(name))) continue;
      const code = subCodeOf(name, value);
      if (tracksSpecific(value)) dropped.push({ assetClass, subCategory: name, names: value.specificAssets!.map((asset) => asset.name) });
      else if (code) dropped.push({ assetClass, subCategory: name, names: [code] });
    }
    const classCode = beforeSubs.length === 0 ? normalizeInstrumentCode(before.instrument) : '';
    if (classCode && !(after && Object.keys(after.subTargets ?? {}).length === 0)) dropped.push({ assetClass, subCategory: '', names: [classCode] });
  }
  return { targets, dropped };
}

/** How many leaves of the targets carry something the user chose: a specific asset or a code. */
export function countUserInstruments(targets: AssetAllocationTarget | null | undefined): number {
  return listTargetLeaves(targets).filter(isPinnedLeaf).length;
}

/** «Azioni › Tematici: Alfa, Beta escono dai target con la sottocategoria.» */
export function describeDroppedInstruments(row: DroppedInstruments, classLabel: string): string {
  const where = row.subCategory ? `${classLabel} › ${row.subCategory}` : classLabel;
  const verb = row.names.length === 1 ? 'esce' : 'escono';
  return `${where}: ${row.names.join(', ')} ${verb} dai target con la ${row.subCategory ? 'sottocategoria' : 'classe'}.`;
}

export const USER_PINS_HEADER = "--- SCELTE DELL'UTENTE SUI TARGET (fissate da lui in Impostazioni: non si rinominano, non si sostituiscono, non si ripesano) ---";

/**
 * What the user pinned, as the block the Consulente's prompts read; `[]` when nothing is pinned.
 * Read from the targets document, not from the context's rows: an account with nothing invested
 * yet has no rows and still has pins. Only the user's own codes are printed.
 */
export function formatUserPinsForPrompt(
  targets: AssetAllocationTarget | null | undefined,
  assets: readonly Asset[],
  classLabel: (assetClass: string) => string
): string[] {
  const pinned = listTargetLeaves(targets, { isinInNames: true }).filter(isPinnedLeaf);
  if (pinned.length === 0) return [];
  const stateOf = (leaf: TargetLeaf) =>
    (findLeafAsset(leaf, assets)?.quantity ?? 0) > 0 ? 'posseduto' : leaf.code ? 'non posseduto' : 'non posseduto, senza ticker né ISIN';
  const levels = new Map<string, TargetLeaf[]>();
  for (const leaf of pinned) {
    const key = `${leaf.assetClass}|${leaf.subCategory}`;
    levels.set(key, [...(levels.get(key) ?? []), leaf]);
  }
  const lines = [USER_PINS_HEADER];
  for (const group of levels.values()) {
    const [first] = group;
    const where = first.subCategory ? `${classLabel(first.assetClass)} › ${first.subCategory}` : classLabel(first.assetClass);
    if (first.specificName === undefined) {
      lines.push(`${where} — strumento voluto: ${printInstrumentCode(first.code)} (${stateOf(first)})`);
    } else {
      const parts = group.map((leaf) => `${leaf.specificName}${leaf.code ? ` [${printInstrumentCode(leaf.code)}]` : ''} ${leaf.pctOfParent}% (${stateOf(leaf)})`);
      lines.push(`${where} — asset specifici: ${parts.join(', ')}`);
    }
  }
  return lines;
}
