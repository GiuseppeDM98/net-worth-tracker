/**
 * The Consulente's instruments against the assets (owner, 2026-11-12): what the operating plan's
 * facts read (`buildOperatingPlanFacts`, lib/utils/operatingPlanFacts.ts) to name each instrument
 * of the report. Pure.
 *
 * `planConsulenteHandoff` reads each sub-target's instrument against the assets: by the review's
 * name («name», «name (TICKER)», «name (ISIN)», an ISIN alone) or through its sleeve's
 * candidates. What a plan can buy now is `matched`, what to create prefilled is `toCreate`, a
 * sub-target with no instrument is `unnamed`, an asset a plan cannot buy (a loan, an account, a
 * money-market fund) is `notBuyable`. Cash and real estate are never searched.
 *
 * What the user pinned on the targets wins over both (owner, 2026-11-23): each specific asset and
 * each coded leaf is matched or created on its own, whatever the report names; one not held and
 * without a code is `outOfPlan`. A level with no pin takes the report's instrument.
 *
 * Until 2026-11-20 the module also seeded the editor's plan through the optimizer, behind a link of
 * «Applica»; the click of «Applica» now creates the plan from the operating plan
 * (lib/utils/advicePlan.ts), and the seed is gone with the link.
 */
import type { Asset, AssetAllocationTarget, AssetClass, AssetPrefill } from '@/types/assets';
import type { AllocationAdviceProposal, InstrumentCandidates } from '@/lib/utils/allocationAdviceProposal';
import { printInstrumentCode } from '@/lib/utils/instrumentCodes';
import { findSleeve, matchNamedInstrument, splitInstrumentList, type InstrumentCandidate } from '@/lib/utils/instrumentMatch';
import { carriesMix, exposureToAssetFields, fundLegName, usableExposure } from '@/lib/utils/proposalExposure';
import { findLeafAsset, isPinnedLeaf, listTargetLeaves, typeOfLeaf } from '@/lib/utils/targetInstruments';
import { buildTargetsFromProposal, findAssetByName } from './allocationAdviceApply';
import { isPlanBuyable } from './accumulationPlanUtils';
import { ASSET_CLASS_LABELS } from './allocationUtils';

const norm = (text: string) => text.trim().toLowerCase().replace(/\s+/g, ' ');

export interface HandoffRow { assetClass: AssetClass; subTarget: string }
export interface ConsulenteHandoffPlan {
  /** `wantedPct`: a specific asset's weight in its sub-category, as the user set it. */
  matched: Array<HandoffRow & { assetId: string; name: string; held: boolean; wantedPct?: number }>;
  toCreate: Array<HandoffRow & { name: string; prefill: AssetPrefill; wantedPct?: number }>;
  unnamed: HandoffRow[];
  notBuyable: Array<HandoffRow & { assetId: string; name: string }>;
  /** Specific assets not held and without ticker or ISIN: nothing to price or buy. */
  outOfPlan: Array<HandoffRow & { name: string }>;
  /** The instruments the Consulente keeps: the matched ones and the answers' «da tenere» found. */
  keepAssetIds: string[];
}

/** The Consulente's instruments against the assets: what a plan can buy now, what to create, what is missing. */
export function planConsulenteHandoff(proposal: AllocationAdviceProposal, candidates: InstrumentCandidates | null,
  keepAssets: readonly string[], assets: readonly Asset[], userTargets: AssetAllocationTarget | null = null): ConsulenteHandoffPlan {
  const out: ConsulenteHandoffPlan = { matched: [], toCreate: [], unnamed: [], notBuyable: [], outOfPlan: [], keepAssetIds: [] };
  // The targets «Applica» would write: the proposal's, with the user's third level and codes where the level stays.
  // No name is read here: `preserveUserInstruments` already wrote in the field the ISIN of a kept name.
  const leaves = listTargetLeaves(buildTargetsFromProposal(proposal, userTargets));
  // A fund that spans several classes or uses leverage is created with its composition (owner, 2026-12-03).
  // Its leg in another class takes the fund's name (`fundLegName`): the row «Applica» writes for it on the targets.
  const mixFields = (candidate: InstrumentCandidate | null | undefined, own: AssetClass, subCategory: string) => {
    const mix = usableExposure(candidate?.exposure, own);
    return mix && candidate
      ? exposureToAssetFields(mix, own, subCategory, fundLegName(candidate), (other) => (proposal.classes.find((c) => c.assetClass === other)?.subTargets.length ?? 0) > 0)
      : {};
  };
  const place = (row: HandoffRow, asset: Asset, wantedPct?: number) => {
    if (!isPlanBuyable(asset, assets)) { out.notBuyable.push({ ...row, assetId: asset.id, name: asset.name }); return; }
    const already = out.matched.find((m) => m.assetId === asset.id);
    // Two specific assets that name the same instrument buy it once, with their weights added.
    if (already) { if (wantedPct !== undefined) already.wantedPct = (already.wantedPct ?? 0) + wantedPct; return; }
    out.matched.push({ ...row, assetId: asset.id, name: asset.name, held: asset.quantity > 0, ...(wantedPct !== undefined ? { wantedPct } : {}) });
  };
  for (const cls of proposal.classes) {
    if (cls.assetClass === 'cash' || cls.assetClass === 'realestate') continue;
    const sleeves = (candidates?.sleeves ?? []).filter((sleeve) => sleeve.assetClass === cls.assetClass);
    const hasSubs = cls.subTargets.length > 0;
    // A class without sub-targets was searched under the class's label (the instruments' prompt).
    const subs: Array<{ name: string; instrument?: string }> = hasSubs ? cls.subTargets
      : [{ name: ASSET_CLASS_LABELS[cls.assetClass] ?? cls.assetClass, instrument: undefined }];
    for (const sub of subs) {
      const row: HandoffRow = { assetClass: cls.assetClass, subTarget: sub.name };
      const sleeve = hasSubs ? findSleeve(sleeves, sub.name) : sleeves[0];
      const list = sleeve?.candidates ?? [];

      // What the user chose for this level wins over the report's instrument and the search (owner, 2026-11-23).
      const pinned = leaves.filter((leaf) => leaf.assetClass === cls.assetClass
        && (hasSubs ? norm(leaf.subCategory) === norm(sub.name) : leaf.subCategory === '')
        && isPinnedLeaf(leaf));
      if (pinned.length > 0) {
        for (const leaf of pinned) {
          const wantedPct = leaf.specificName !== undefined ? leaf.pctOfParent : undefined;
          const asset = findLeafAsset(leaf, assets);
          if (asset) { place(row, asset, wantedPct); continue; }
          const candidate = list.find((c) => !!leaf.code?.isin && (c.isin ?? '').toUpperCase() === leaf.code.isin)
            ?? list.find((c) => !!leaf.code?.ticker && (c.ticker ?? '').toUpperCase() === leaf.code.ticker)
            ?? null;
          // The user's name; else the candidate's; else the code, which the quote's name replaces at the click.
          // A candidate the search named by the code itself has no name (2026-12-03, on the mirror tour).
          const candidateName = candidate && candidate.name.trim().toUpperCase() !== printInstrumentCode(leaf.code) ? candidate.name : '';
          const ownName = leaf.specificName?.trim() || candidateName;
          const name = ownName || printInstrumentCode(leaf.code) || (hasSubs ? sub.name : ASSET_CLASS_LABELS[cls.assetClass] ?? cls.assetClass);
          // Not held and no code: nothing to price or buy (owner, 2026-11-23).
          if (!leaf.code) { out.outOfPlan.push({ ...row, name }); continue; }
          const code = leaf.code;
          const sameCode = (prefill: AssetPrefill) =>
            (!!code.isin && (prefill.isin ?? '').toUpperCase() === code.isin) || (!!code.ticker && prefill.pinnedTicker === true && prefill.ticker.toUpperCase() === code.ticker);
          if (out.toCreate.some((c) => norm(c.name) === norm(name) || sameCode(c.prefill))) continue;
          const mix = mixFields(candidate, cls.assetClass, hasSubs ? sub.name : '');
          out.toCreate.push({ ...row, name, ...(wantedPct !== undefined ? { wantedPct } : {}), prefill: {
            name, ticker: code.ticker ?? candidate?.ticker ?? '', isin: code.isin ?? candidate?.isin,
            type: carriesMix(mix) ? 'etf' : typeOfLeaf(leaf), assetClass: cls.assetClass, subCategory: hasSubs ? sub.name : '',
            ...(code.ticker ? { pinnedTicker: true as const } : {}), ...(ownName === '' ? { nameFromQuote: true as const } : {}),
            ...mix } });
        }
        continue;
      }

      // No choice of the user's here: the report's instrument, else the sleeve's candidates.
      // A sub-target may name several instruments, «A (IT…) + B (IT…)» or «A; B» (owner, 2026-11-20): each is its own.
      const namedParts = splitInstrumentList(sub.instrument);
      const parts = namedParts.length > 1 ? namedParts.map((instrument) => ({ ...sub, instrument })) : [sub];
      for (const part of parts) {
        const { named, candidate, asset } = matchNamedInstrument(part.instrument, list, assets);
        if (asset) { place(row, asset); continue; }
        const name = candidate?.name ?? named.head;
        const ticker = candidate?.ticker ?? named.ticker ?? '';
        const isin = candidate ? candidate.isin : named.isin; // one source: never a name with another's ISIN
        // No name, or words the search found nothing for — «… da scegliere» — with no ISIN and no ticker: nothing
        // to price or to buy, so the sub-target has no instrument yet; never an ETF created from a sentence (2026-12-08).
        if (!name || (!candidate && !isin && !ticker)) {
          if (!out.unnamed.some((other) => other.assetClass === row.assetClass && other.subTarget === row.subTarget)) out.unnamed.push(row);
          continue;
        }
        if (out.toCreate.some((c) => norm(c.name) === norm(name))) continue;
        // A government or euro bond is quoted by Borsa Italiana through its ISIN: no ticker needed.
        const mix = mixFields(candidate, cls.assetClass, hasSubs ? sub.name : '');
        const type = carriesMix(mix) ? 'etf' : cls.assetClass === 'crypto' ? 'crypto'
          : cls.assetClass === 'bonds' && !ticker && /^(IT|XS)/.test(isin ?? '') ? 'bond' : 'etf';
        out.toCreate.push({ ...row, name, prefill: { name, ticker, isin, type,
          assetClass: cls.assetClass, subCategory: hasSubs ? sub.name : '', ...mix } });
      }
    }
  }
  const kept = keepAssets.map((name) => findAssetByName(assets, name)).filter((a): a is Asset => a !== null);
  out.keepAssetIds = [...new Set([...out.matched.map((m) => m.assetId), ...kept.map((a) => a.id)])];
  return out;
}
