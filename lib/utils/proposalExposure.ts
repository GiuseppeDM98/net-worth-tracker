/**
 * The REAL exposure of the Consulente's proposal (owner, 2026-12-03). A proposal splits MONEY: its classes
 * sum to 100. Allocazione measures EXPOSURE: 100 € of a fund that invests 90% in equities and 60% in bond
 * futures count 90 € in Azioni and 60 € in Obbligazioni. This module turns one into the other, so that the
 * report says both and «Applica» writes targets the page reads without a false «vendi». Pure.
 *
 * Where an instrument's mix comes from: the asset as Patrimonio records it (composition × leverage), else
 * the search's candidate. A proposal of plain instruments has no exposure of its own: `null`, and the
 * targets written are the ones of before.
 */
import type { Asset, AssetAllocationTarget, AssetClass, AssetComposition, AssetPrefill, SubCategoryTarget } from '@/types/assets';
import type { AllocationAdviceProposal, InstrumentCandidates } from '@/lib/utils/allocationAdviceProposal';
import { buildTargetsFromProposal } from '@/lib/utils/allocationAdviceApply';
import { ASSET_CLASS_LABELS } from '@/lib/utils/allocationUtils';
import { matchNamedInstrument, splitInstrumentList, type InstrumentCandidate } from '@/lib/utils/instrumentMatch';
import { findLeafAsset, isPinnedLeaf, listTargetLeaves, nameWithoutCode } from '@/lib/utils/targetInstruments';

/** Percent of the money put in the instrument, by class: { equity: 90, bonds: 60 }. */
export type ExposureMix = Partial<Record<AssetClass, number>>;

const norm = (text: string) => text.trim().toLowerCase().replace(/\s+/g, ' ');
const round2 = (value: number) => Math.round(value * 100) / 100;
const entriesOf = (mix: ExposureMix) => (Object.entries(mix) as Array<[AssetClass, number]>).filter(([, pct]) => pct > 0);
/** Below 100 the fund keeps something outside its classes: not a mix the asset form can hold (leverage ≥ 1). */
const MIN_TOTAL = 99.5;
const MAX_TOTAL = 1000;

/** A candidate's mix when it says something: more than its own class, or more than 100. */
export function usableExposure(mix: ExposureMix | undefined, own: AssetClass): ExposureMix | null {
  if (!mix) return null;
  const entries = entriesOf(mix);
  const total = entries.reduce((sum, [, pct]) => sum + pct, 0);
  if (entries.length === 0 || total < MIN_TOTAL || total > MAX_TOTAL) return null;
  const plain = entries.length === 1 && entries[0][0] === own && total <= 100.5;
  return plain ? null : Object.fromEntries(entries);
}

/** The sub-category a leg takes in ANOTHER class: the instrument's own, without the code in its parentheses. */
const legName = (subTarget: string, own: string) => nameWithoutCode(subTarget) || (ASSET_CLASS_LABELS[own] ?? own);

/**
 * What the asset form would hold for this mix: {equity: 90, bonds: 60} → 60/40 with leverage 1,5. The legs' shares
 * sum to 100 at two decimals. `hasSleeves` says which classes have sub-categories in the proposal: a leg in a class
 * without them carries none.
 */
export function exposureToAssetFields(
  mix: ExposureMix,
  own: AssetClass,
  subCategory: string,
  hasSleeves: (assetClass: AssetClass) => boolean
): { composition?: AssetComposition[]; leverageRatio?: number } {
  const entries = entriesOf(mix);
  const total = entries.reduce((sum, [, pct]) => sum + pct, 0);
  const leverage = Math.max(1, Math.round(total) / 100);
  const out: { composition?: AssetComposition[]; leverageRatio?: number } = leverage > 1 ? { leverageRatio: leverage } : {};
  if (entries.length === 1 && entries[0][0] === own) return out;
  const composition = entries.map(([assetClass, pct]): AssetComposition => {
    const sub = assetClass === own ? subCategory : hasSleeves(assetClass) ? legName(subCategory, own) : '';
    return { assetClass, percentage: round2((pct / total) * 100), ...(sub ? { subCategory: sub } : {}) };
  });
  const residue = round2(100 - composition.reduce((sum, leg) => sum + leg.percentage, 0));
  if (residue !== 0) composition[0].percentage = round2(composition[0].percentage + residue);
  return { ...out, composition };
}

/** An instrument with a composition or a leverage is a fund, whatever its level or its quote says (2026-12-03). */
export const carriesMix = (fields: Pick<AssetPrefill, 'composition' | 'leverageRatio'>): boolean =>
  fields.composition !== undefined || fields.leverageRatio !== undefined;

interface Leg { assetClass: AssetClass; subCategory?: string; pct: number }

/** The legs of an asset as Allocazione reads it (`expandAssetExposure`), in percent of its value; null when plain. */
function legsOfAsset(asset: Asset): Leg[] | null {
  const leverage = asset.leverageRatio ?? 1;
  if (!asset.composition || asset.composition.length === 0) {
    return leverage > 1 ? [{ assetClass: asset.assetClass, subCategory: asset.subCategory, pct: 100 * leverage }] : null;
  }
  return asset.composition.map((leg) => ({ assetClass: leg.assetClass, subCategory: leg.subCategory, pct: leg.percentage * leverage }));
}

export interface ExposureSources {
  candidates: InstrumentCandidates | null;
  assets: readonly Asset[];
  /** The targets in force: the user's pins win over the report's instrument. */
  userTargets: AssetAllocationTarget | null;
}

export interface ExposedInstrument {
  name: string;
  assetClass: AssetClass;
  subTarget: string;
  /** Percent of the money, by class. */
  mix: ExposureMix;
  /** In Patrimonio with no composition or leverage, while the search says it has them. */
  unrecorded?: true;
}

export interface ProposalExposure {
  /** Every class of the proposal but a fixed reserve, plus the ones only a leg reaches. */
  rows: Array<{ assetClass: AssetClass; moneyPct: number; exposurePct: number }>;
  /** Σ exposure / Σ money. */
  leverage: number;
  instruments: ExposedInstrument[];
}

type Allotted = { assetClass: AssetClass; subTarget: string; moneyPct: number; legs: Leg[] | null };

function readProposal(proposal: AllocationAdviceProposal, sources: ExposureSources): { allotted: Allotted[]; instruments: ExposedInstrument[] } {
  const { candidates, assets, userTargets } = sources;
  const leaves = listTargetLeaves(buildTargetsFromProposal(proposal, userTargets));
  const allotted: Allotted[] = [];
  const instruments: ExposedInstrument[] = [];
  for (const cls of proposal.classes) {
    if (cls.fixedAmount !== undefined) continue;
    const sleeves = (candidates?.sleeves ?? []).filter((sleeve) => sleeve.assetClass === cls.assetClass);
    const hasSubs = cls.subTargets.length > 0;
    const subs: Array<{ name: string; instrument?: string; targetPercentage: number }> = hasSubs ? cls.subTargets : [{ name: '', targetPercentage: 100 }];
    for (const sub of subs) {
      const moneyPct = (cls.targetPercentage * sub.targetPercentage) / 100;
      const list: readonly InstrumentCandidate[] = (hasSubs ? sleeves.find((s) => norm(s.subTarget) === norm(sub.name)) : sleeves[0])?.candidates ?? [];
      const pinned = leaves.filter((leaf) => leaf.assetClass === cls.assetClass && norm(leaf.subCategory) === norm(sub.name) && isPinnedLeaf(leaf));
      // Each instrument of the level with its share of the level's money.
      const parts = pinned.length > 0
        ? pinned.map((leaf) => ({
            share: leaf.specificName !== undefined ? leaf.pctOfParent / 100 : 1,
            asset: findLeafAsset(leaf, assets),
            candidate: list.find((c) => !!leaf.code?.isin && (c.isin ?? '').toUpperCase() === leaf.code.isin)
              ?? list.find((c) => !!leaf.code?.ticker && (c.ticker ?? '').toUpperCase() === leaf.code.ticker) ?? null,
            name: leaf.specificName,
          }))
        : (() => {
            const named = splitInstrumentList(sub.instrument);
            const texts = named.length > 0 ? named : [undefined];
            return texts.map((text) => ({ share: 1 / texts.length, name: undefined, ...matchNamedInstrument(text, list, assets) }));
          })();

      const legs = new Map<string, Leg>();
      const add = (leg: Leg) => {
        const key = `${leg.assetClass}|${norm(leg.subCategory ?? '')}`;
        const found = legs.get(key);
        if (found) found.pct += leg.pct;
        else legs.set(key, { ...leg });
      };
      let special = false;
      for (const part of parts) {
        const found = usableExposure(part.candidate?.exposure, cls.assetClass);
        const recorded = part.asset ? legsOfAsset(part.asset) : null;
        const own: Leg[] = recorded
          ?? (!part.asset && found ? entriesOf(found).map(([assetClass, pct]) => ({ assetClass, pct })) : null)
          ?? [{ assetClass: cls.assetClass, pct: 100 }];
        for (const leg of own) add({ ...leg, pct: leg.pct * part.share });
        if (recorded || found) {
          const mix: ExposureMix = {};
          const shown = recorded ?? entriesOf(found!).map(([assetClass, pct]) => ({ assetClass, pct }));
          for (const leg of shown) mix[leg.assetClass] = (mix[leg.assetClass] ?? 0) + leg.pct;
          instruments.push({
            name: part.asset?.name ?? part.name ?? part.candidate?.name ?? sub.name, assetClass: cls.assetClass, subTarget: sub.name, mix,
            ...(part.asset && !recorded ? { unrecorded: true as const } : {}),
          });
        }
        if (recorded || (!part.asset && found)) special = true;
      }
      allotted.push({ assetClass: cls.assetClass, subTarget: sub.name, moneyPct, legs: special ? [...legs.values()] : null });
    }
  }
  return { allotted, instruments };
}

/** The proposal's classes as money and as exposure; null when every instrument is plain. */
export function computeProposalExposure(proposal: AllocationAdviceProposal, sources: ExposureSources): ProposalExposure | null {
  const { allotted, instruments } = readProposal(proposal, sources);
  if (instruments.length === 0) return null;
  const rows = new Map<AssetClass, { moneyPct: number; exposurePct: number }>();
  const rowOf = (assetClass: AssetClass) => {
    const row = rows.get(assetClass) ?? { moneyPct: 0, exposurePct: 0 };
    rows.set(assetClass, row);
    return row;
  };
  for (const item of allotted) {
    rowOf(item.assetClass).moneyPct += item.moneyPct;
    for (const leg of item.legs ?? [{ assetClass: item.assetClass, pct: 100 }]) rowOf(leg.assetClass).exposurePct += (item.moneyPct * leg.pct) / 100;
  }
  const list = [...rows.entries()].map(([assetClass, row]) => ({ assetClass, ...row }));
  const money = list.reduce((sum, row) => sum + row.moneyPct, 0);
  return { rows: list, leverage: money > 0 ? list.reduce((sum, row) => sum + row.exposurePct, 0) / money : 1, instruments };
}

/**
 * The targets «Applica» writes: `buildTargetsFromProposal` read as exposure. A leg in another class becomes a
 * sub-category of that class under the instrument's own name, when the class has sub-categories; the user's specific
 * assets and codes stay where they are. With plain instruments only, the same document as before.
 */
export function buildAppliedTargets(proposal: AllocationAdviceProposal, sources: ExposureSources): AssetAllocationTarget {
  const base = buildTargetsFromProposal(proposal, sources.userTargets);
  const { allotted } = readProposal(proposal, sources);
  if (!allotted.some((item) => item.legs !== null)) return base;

  const sleeved = (assetClass: string) => Object.keys(base[assetClass]?.subTargets ?? {}).length > 0;
  // The proposal's own sub-categories first, in its order.
  const totals = new Map<AssetClass, Map<string, number>>();
  for (const { assetClass, subTarget } of allotted) {
    if (sleeved(assetClass)) totals.set(assetClass, (totals.get(assetClass) ?? new Map<string, number>()).set(subTarget, 0));
  }
  const add = (assetClass: AssetClass, subCategory: string, pct: number) => {
    const subs = totals.get(assetClass) ?? new Map<string, number>();
    const key = [...subs.keys()].find((name) => norm(name) === norm(subCategory)) ?? subCategory;
    subs.set(key, (subs.get(key) ?? 0) + pct);
    totals.set(assetClass, subs);
  };
  for (const item of allotted) {
    for (const leg of item.legs ?? [{ assetClass: item.assetClass, pct: 100 } as Leg]) {
      const own = leg.assetClass === item.assetClass;
      const sub = !sleeved(leg.assetClass) ? '' : leg.subCategory?.trim() || (own ? item.subTarget : legName(item.subTarget, item.assetClass));
      add(leg.assetClass, sub, (item.moneyPct * leg.pct) / 100);
    }
  }

  const targets: AssetAllocationTarget = { ...base };
  for (const [assetClass, subs] of totals) {
    const total = [...subs.values()].reduce((sum, pct) => sum + pct, 0);
    const before = base[assetClass];
    // A fixed reserve has no percentage to move.
    if (before?.useFixedAmount) continue;
    if (!before || !sleeved(assetClass)) {
      targets[assetClass] = { ...(before ?? { subCategoryConfig: { enabled: false, categories: [] } }), targetPercentage: round2(total) };
      continue;
    }
    if (!(total > 0)) continue;
    // A fund recorded under another sub-category leaves its row empty: gone, unless the user pinned something on it.
    const names = [...subs.keys()].filter((name) => subs.get(name)! > 0 || typeof before.subTargets![name] === 'object');
    const pcts = names.map((name) => round2((subs.get(name)! / total) * 100));
    const residue = round2(100 - pcts.reduce((sum, pct) => sum + pct, 0));
    const largest = pcts.indexOf(Math.max(...pcts));
    pcts[largest] = round2(pcts[largest] + residue);
    const subTargets: Record<string, number | SubCategoryTarget> = {};
    names.forEach((name, index) => {
      const old = before.subTargets![name];
      subTargets[name] = typeof old === 'object' ? { ...old, targetPercentage: pcts[index] } : pcts[index];
    });
    targets[assetClass] = { ...before, targetPercentage: round2(total), subCategoryConfig: { enabled: true, categories: names }, subTargets };
  }
  return targets;
}
