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
import { isIsin } from '@/lib/utils/instrumentCodes';
import { matchNamedInstrument, splitInstrumentList, type InstrumentCandidate } from '@/lib/utils/instrumentMatch';
import type { SubCategoryRenamePatch } from '@/lib/utils/subCategoryRename';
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

/**
 * The sub-category a fund's leg takes in ANOTHER class when it carries none (owner, 2026-12-07): the fund's
 * ticker without its exchange or its listing's segment («NTSG.MI» and «NTSG-ETFP.MI» → «NTSG»; the alias the user
 * gave it first), else its name without
 * the code in its parentheses — a row that says at once what it is. ONE rule for a fund already held
 * (`readProposal`, and the leg «Applica» names in Patrimonio) and for one the Consulente creates
 * (`exposureToAssetFields`): the targets' row and the leg that carries it agree by construction.
 */
export function fundLegName(fund: { ticker?: string | null; displayTicker?: string | null; name: string }): string {
  const stem = (fund.displayTicker?.trim() || fund.ticker?.trim() || '').split(/[.\s-]/)[0].toUpperCase();
  return /^[A-Z0-9][A-Z0-9-]{0,11}$/.test(stem) && !isIsin(stem) ? stem : nameWithoutCode(fund.name);
}

/**
 * What the asset form would hold for this mix: {equity: 90, bonds: 60} → 60/40 with leverage 1,5. The legs' shares
 * sum to 100 at two decimals. `hasSleeves` says which classes have sub-categories in the proposal: a leg in a class
 * without them carries none; in one with them, a leg outside the fund's own class takes `otherLegName`
 * (`fundLegName` of the candidate — the very name `buildAppliedTargets` gives its row).
 */
export function exposureToAssetFields(
  mix: ExposureMix,
  own: AssetClass,
  subCategory: string,
  otherLegName: string,
  hasSleeves: (assetClass: AssetClass) => boolean
): { composition?: AssetComposition[]; leverageRatio?: number } {
  const entries = entriesOf(mix);
  const total = entries.reduce((sum, [, pct]) => sum + pct, 0);
  const leverage = Math.max(1, Math.round(total) / 100);
  const out: { composition?: AssetComposition[]; leverageRatio?: number } = leverage > 1 ? { leverageRatio: leverage } : {};
  if (entries.length === 1 && entries[0][0] === own) return out;
  const composition = entries.map(([assetClass, pct]): AssetComposition => {
    const sub = assetClass === own ? subCategory : hasSleeves(assetClass) ? otherLegName : '';
    return { assetClass, percentage: round2((pct / total) * 100), ...(sub ? { subCategory: sub } : {}) };
  });
  const residue = round2(100 - composition.reduce((sum, leg) => sum + leg.percentage, 0));
  if (residue !== 0) composition[0].percentage = round2(composition[0].percentage + residue);
  return { ...out, composition };
}

/** An instrument with a composition or a leverage is a fund, whatever its level or its quote says (2026-12-03). */
export const carriesMix = (fields: Pick<AssetPrefill, 'composition' | 'leverageRatio'>): boolean =>
  fields.composition !== undefined || fields.leverageRatio !== undefined;

/** A HELD instrument's leg that carries no sub-category; `legIndex` null: the instrument has no composition, the leg is itself. */
interface NamelessLeg {
  assetId: string;
  assetName: string;
  legIndex: number | null;
}

interface Leg {
  assetClass: AssetClass;
  subCategory?: string;
  pct: number;
  /** With no `subCategory`: the name the leg takes in a class that is not its instrument's (`fundLegName`). */
  fallbackName?: string;
  /**
   * The held legs with NO sub-category this was read from — what «Applica» names in Patrimonio
   * (`planAppliedTargets`). Beside a `subCategory` when another copy of the instrument, or another leg merged
   * into this one, already carries the name.
   */
  nameless?: NamelessLeg[];
}

/** The legs of an asset as Allocazione reads it (`expandAssetExposure`), in percent of its value; null when plain. */
function legsOfAsset(asset: Asset): Leg[] | null {
  const leverage = asset.leverageRatio ?? 1;
  const unnamed = (subCategory: string | undefined, legIndex: number | null) =>
    subCategory?.trim() ? {} : { fallbackName: fundLegName(asset), nameless: [{ assetId: asset.id, assetName: asset.name, legIndex }] };
  if (!asset.composition || asset.composition.length === 0) {
    if (!(leverage > 1)) return null;
    return [{ assetClass: asset.assetClass, subCategory: asset.subCategory, pct: 100 * leverage, ...unnamed(asset.subCategory, null) }];
  }
  return asset.composition.map((leg, index) => ({
    assetClass: leg.assetClass,
    subCategory: leg.subCategory,
    pct: leg.percentage * leverage,
    ...unnamed(leg.subCategory, index),
  }));
}

/**
 * The other rows of Patrimonio that are the SAME instrument — one per holder, or per broker: the same ISIN, else
 * (neither has one) the same ticker. The report finds one of them; the targets' row counts them all.
 */
function copiesOf(asset: Asset, assets: readonly Asset[]): Asset[] {
  const isinOf = (item: Asset) => (item.isin ?? '').replace(/\s+/g, '').toUpperCase();
  const tickerOf = (item: Asset) => (item.ticker ?? '').trim().toUpperCase();
  const [isin, ticker] = [isinOf(asset), tickerOf(asset)];
  return assets.filter((other) => other.id !== asset.id && (isin !== '' ? isinOf(other) === isin : isinOf(other) === '' && ticker !== '' && tickerOf(other) === ticker));
}

/**
 * `legsOfAsset`, with the instrument's other copies read beside it: their nameless legs join its own, and a
 * name one of them already carries becomes the leg's — one row for all of them, whichever copy the report found.
 */
function legsOfHeld(asset: Asset, assets: readonly Asset[]): Leg[] | null {
  const legs = legsOfAsset(asset);
  if (!legs) return null;
  for (const copy of copiesOf(asset, assets)) {
    const theirs = legsOfAsset(copy);
    if (!theirs || theirs.length !== legs.length) continue;
    theirs.forEach((leg, index) => {
      if (leg.assetClass !== legs[index].assetClass) return;
      if (leg.nameless) legs[index] = { ...legs[index], nameless: [...(legs[index].nameless ?? []), ...leg.nameless] };
      else if (!legs[index].subCategory?.trim() && leg.subCategory?.trim()) legs[index] = { ...legs[index], subCategory: leg.subCategory };
    });
  }
  return legs;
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
        // A nameless leg in ANOTHER class is its fund's own row: two funds on one sleeve never share a name.
        const name = leg.subCategory?.trim() || (leg.assetClass === cls.assetClass ? '' : leg.fallbackName ?? '');
        const key = `${leg.assetClass}|${norm(name)}`;
        const found = legs.get(key);
        if (found) {
          found.pct += leg.pct;
          if (leg.nameless) found.nameless = [...(found.nameless ?? []), ...leg.nameless];
          // The name one of them carries is the row's: the nameless ones beside it take it as it is spelled.
          if (!found.subCategory?.trim() && leg.subCategory?.trim()) found.subCategory = leg.subCategory;
        } else legs.set(key, { ...leg });
      };
      let special = false;
      for (const part of parts) {
        const found = usableExposure(part.candidate?.exposure, cls.assetClass);
        const recorded = part.asset ? legsOfHeld(part.asset, assets) : null;
        // A mix exists only on a candidate: the fund the Consulente creates takes its name from the same object.
        const created = part.candidate ? fundLegName(part.candidate) : undefined;
        const own: Leg[] = recorded
          ?? (!part.asset && found ? entriesOf(found).map(([assetClass, pct]) => ({ assetClass, pct, fallbackName: created })) : null)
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
 * One HELD instrument's leg with no sub-category, and the name it takes (2026-12-07). `legIndex` is the leg's
 * place in `composition`; null when the instrument has none and the leg is the instrument's own `subCategory`.
 */
export interface LegRename {
  assetId: string;
  assetName: string;
  legIndex: number | null;
  assetClass: AssetClass;
  subCategory: string;
}

/**
 * What the tick «I target» writes: the targets, and the legs it names in Patrimonio so that each new row has its
 * holder.
 *
 * `targets` is `buildTargetsFromProposal` read as exposure. A leg in another class becomes a sub-category of
 * that class when the class has sub-categories: under the name the leg carries, else under its fund's
 * (`fundLegName`). The user's specific assets and codes stay where they are. With plain instruments only, the
 * same document as before.
 *
 * `renames` (owner, 2026-12-07) is every HELD leg that carries NO sub-category and lands on a row the targets
 * write — a leg that carries money (a sleeve at 0% leaves no row) into another class they rewrite (divided,
 * and not a fixed reserve) —, on every copy of the instrument Patrimonio holds (`copiesOf`). The row is named
 * after the fund, or as a copy already named spells it, and nothing in Patrimonio carries that name: left
 * alone it would read 0 € held, «compra» for ever, with «Versa» and the plan of accumulation sending money to
 * it. «Applica» writes the name on the leg (`planLegNames`), the legs BEFORE the targets. Once written the leg
 * carries the row's name, so the same proposal gives the same targets and nothing left to name.
 */
export function planAppliedTargets(proposal: AllocationAdviceProposal, sources: ExposureSources): { targets: AssetAllocationTarget; renames: LegRename[] } {
  const base = buildTargetsFromProposal(proposal, sources.userTargets);
  const { allotted } = readProposal(proposal, sources);
  if (!allotted.some((item) => item.legs !== null)) return { targets: base, renames: [] };

  const sleeved = (assetClass: string) => Object.keys(base[assetClass]?.subTargets ?? {}).length > 0;
  // The proposal's own sub-categories first, in its order.
  const totals = new Map<AssetClass, Map<string, number>>();
  for (const { assetClass, subTarget } of allotted) {
    if (sleeved(assetClass)) totals.set(assetClass, (totals.get(assetClass) ?? new Map<string, number>()).set(subTarget, 0));
  }
  /** Adds to the row and returns the name it is kept under: a row of the same name in another case is the same row. */
  const add = (assetClass: AssetClass, subCategory: string, pct: number): string => {
    const subs = totals.get(assetClass) ?? new Map<string, number>();
    const key = [...subs.keys()].find((name) => norm(name) === norm(subCategory)) ?? subCategory;
    subs.set(key, (subs.get(key) ?? 0) + pct);
    totals.set(assetClass, subs);
    return key;
  };
  const renames = new Map<string, LegRename>();
  for (const item of allotted) {
    for (const leg of item.legs ?? [{ assetClass: item.assetClass, pct: 100 } as Leg]) {
      const own = leg.assetClass === item.assetClass;
      const carried = leg.subCategory?.trim();
      const sub = !sleeved(leg.assetClass) ? '' : carried || (own ? item.subTarget : leg.fallbackName ?? nameWithoutCode(item.subTarget));
      const pct = (item.moneyPct * leg.pct) / 100;
      const row = add(leg.assetClass, sub, pct);
      // The rows a fixed reserve keeps are not rewritten below: nothing to name there.
      // A leg with a name of its own has nothing nameless beside it, unless another copy of its instrument has.
      if (own || row === '' || !(pct > 0) || base[leg.assetClass]?.useFixedAmount) continue;
      for (const held of leg.nameless ?? []) renames.set(`${held.assetId}|${held.legIndex}`, { ...held, assetClass: leg.assetClass, subCategory: row });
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
  return { targets, renames: [...renames.values()] };
}

/** The targets «Applica» writes (`planAppliedTargets`), for the readers that write no instrument. */
export function buildAppliedTargets(proposal: AllocationAdviceProposal, sources: ExposureSources): AssetAllocationTarget {
  return planAppliedTargets(proposal, sources).targets;
}

/** Why the applied targets must not be written as they are: the class the nameless leg lands in, and whose leg it is. */
export interface AppliedTargetsObstacle {
  assetClass: AssetClass;
  instrument: string;
}

/**
 * The first leg `planAppliedTargets` would have to name, as a REFUSAL: for a reader that writes targets and
 * never an instrument — Impostazioni's «Converti in esposizione», whose targets are then saved by the page's
 * own «Salva» (review of 2026-12-07). There the cure is the user's, in Patrimonio: name the leg. Null when
 * there is none. («Applica» names the leg itself and has no obstacle.)
 */
export function findAppliedTargetsObstacle(proposal: AllocationAdviceProposal, sources: ExposureSources): AppliedTargetsObstacle | null {
  const [first] = planAppliedTargets(proposal, sources).renames;
  return first ? { assetClass: first.assetClass, instrument: first.assetName } : null;
}

/**
 * The renames as the patches of their instruments, read on the assets AS THE SERVER HOLDS THEM at the click.
 * A leg that already carries the wanted name needs nothing (the same click again). One that carries ANOTHER
 * name, sits elsewhere or is gone says Patrimonio changed since the page read it: `changed`, and the caller
 * writes nothing — the targets it is about to write were computed on the old reading.
 */
export function planLegNames(
  assets: ReadonlyArray<Pick<Asset, 'id' | 'assetClass' | 'subCategory' | 'composition'>>,
  renames: readonly LegRename[]
): { patches: SubCategoryRenamePatch[]; changed: boolean } {
  const byId = new Map(assets.map((asset) => [asset.id, asset]));
  const patches = new Map<string, SubCategoryRenamePatch>();
  let changed = false;
  for (const rename of renames) {
    const asset = byId.get(rename.assetId);
    const composite = (asset?.composition?.length ?? 0) > 0;
    const leg = rename.legIndex === null ? (composite ? undefined : asset) : asset?.composition?.[rename.legIndex];
    const current = leg && leg.assetClass === rename.assetClass ? leg.subCategory?.trim() ?? '' : null;
    if (!asset || current === null || (current !== '' && current !== rename.subCategory)) {
      changed = true;
      continue;
    }
    if (current === rename.subCategory) continue;
    const patch = patches.get(asset.id) ?? { assetId: asset.id };
    if (rename.legIndex === null) patch.subCategory = rename.subCategory;
    else patch.composition = (patch.composition ?? asset.composition!).map((item, index) => (index === rename.legIndex ? { ...item, subCategory: rename.subCategory } : item));
    patches.set(asset.id, patch);
  }
  return changed ? { patches: [], changed } : { patches: [...patches.values()], changed };
}
