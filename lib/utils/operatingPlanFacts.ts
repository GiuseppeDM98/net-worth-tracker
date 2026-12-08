/**
 * The facts the operating plan is written and checked on (2026-11-19, doc/guide/consulente-piano.md):
 * every instrument a plan can address, with the KEY the «Piano» stage reads it by, and what the app
 * knows today of each held one. Pure; `valueOf` and `priceOf` are injected (the server passes
 * `calculateAssetValue` and `unitPriceEur`).
 *
 * A module of its own, apart from `operatingPlan.ts`: it pulls the hand-off's matcher and the
 * holdings' tax. On the Consulente's route only the builder of «Applica» reads it
 * (`refreshOperatingPlanFacts`, `findAdviceInstrument`, 2026-11-20), inside `ConsulentePlanTick`,
 * which is loaded on demand; no other component of the route may import it (a test reads their
 * sources) — the route's first load stays without it.
 */

import type { Asset, AssetAllocationTarget, AssetPrefill, IdealAllocationSettings } from '@/types/assets';
import type { AllocationAdviceProposal, InstrumentCandidates } from '@/lib/utils/allocationAdviceProposal';
import type { OperatingPlanFacts, OperatingPlanInstrument } from '@/lib/utils/operatingPlan';
import { planConsulenteHandoff } from '@/lib/utils/allocationAdviceHandoff';
import { findAssetByName } from '@/lib/utils/allocationAdviceApply';
import { findAssetByIsin, withoutOtherIsins, type InstrumentCandidate } from '@/lib/utils/instrumentMatch';
import { isPlanBuyable, isPlanCashFund } from '@/lib/utils/accumulationPlanUtils';
import { assetClassSequenceIndex, buildHoldings } from '@/lib/utils/allocationUtils';
import { candidateSaleTaxPerEuro } from '@/lib/utils/saleTax';
import { lotRuleOf } from '@/lib/utils/bondLot';
import { outstandingPremiumOf, premiumPerUnit } from '@/lib/utils/bondPremium';

export interface OperatingPlanFactsInput {
  assets: Asset[];
  proposal: AllocationAdviceProposal;
  /** The targets in force: what the user pinned on them wins over the report (2026-11-23). */
  userTargets: AssetAllocationTarget | null;
  candidates: InstrumentCandidates | null;
  /** The answers' `keepAssets`: «DA TENERE» comes from these alone. */
  keepNames: readonly string[];
  limits: IdealAllocationSettings['instrumentLimits'];
  valueOf: (asset: Asset) => number;
  priceOf: (asset: Asset) => number;
  /** The Italian day the facts are read on: a bond at its maturity or past it owes no premium any more. */
  todayIso: string;
}

const norm = (text: string) => text.trim().toLowerCase().replace(/\s+/g, ' ');

/** A single bond's lot (2026-11-23), today's: nothing on anything else. */
function lotOf(asset: Parameters<typeof lotRuleOf>[0]): Pick<OperatingPlanInstrument, 'lot'> {
  const lot = lotRuleOf(asset);
  return lot ? { lot } : {};
}

/** A bond's final premium (2026-11-23), in EUR only: the facts carry no exchange rate. Nothing when no unit is entitled or the bond has matured. */
function premiumOf(asset: Asset, todayIso: string): Pick<OperatingPlanFacts['held'][string], 'premium'> {
  const outstanding = asset.currency === 'EUR' ? outstandingPremiumOf(asset, todayIso) : null;
  return outstanding ? { premium: { units: outstanding.units, perUnitEur: premiumPerUnit(outstanding.details) } } : {};
}

/** Class sequence, then name, then id: the same portfolio always gets the same keys. */
function byClassThenName(a: Asset, b: Asset): number {
  return assetClassSequenceIndex(a.assetClass) - assetClassSequenceIndex(b.assetClass) || a.name.localeCompare(b.name, 'it') || a.id.localeCompare(b.id);
}

/**
 * The search's candidate behind an instrument to create: by ISIN, else by name — in the prefill's OWN sleeve first,
 * where the report and the hand-off read it (review of 2026-12-07: one ISIN may sit under two sleeves with two
 * listings' tickers), then anywhere.
 */
export function findPrefillCandidate(
  prefill: Pick<AssetPrefill, 'name' | 'isin' | 'assetClass' | 'subCategory'>,
  candidates: InstrumentCandidates | null | undefined
): InstrumentCandidate | null {
  const sleeves = candidates?.sleeves ?? [];
  const ofClass = sleeves.filter((sleeve) => sleeve.assetClass === prefill.assetClass);
  const own = prefill.subCategory?.trim() ? ofClass.find((sleeve) => norm(sleeve.subTarget) === norm(prefill.subCategory!)) : ofClass[0];
  const isin = prefill.isin?.trim().toUpperCase();
  const pick = (list: readonly InstrumentCandidate[]) =>
    list.find((item) => !!isin && (item.isin ?? '').trim().toUpperCase() === isin) ?? list.find((item) => norm(item.name) === norm(prefill.name));
  return pick(own?.candidates ?? []) ?? pick(sleeves.flatMap((sleeve) => sleeve.candidates)) ?? null;
}

/**
 * S — every asset a plan may buy with a value, created empty for a plan, or matched by the report
 * (an instrument sold down to 0 that the report chooses again is matched, never created); M — every
 * money-market fund with a value; N — what the hand-off would create, with the candidate's Yahoo
 * symbols, or the user's own ticker alone. A specific asset's key carries the weight the user gave it
 * (`wanted`), `outOfPlan` names the ones the plan cannot buy. `keep` is true ONLY for what the answers' «da tenere» name: the hand-off's `keepAssetIds`
 * also holds every instrument the report matched, and the «da tenere» of the interview is what
 * forbids a sale (owner, 2026-11-19).
 */
export function buildOperatingPlanFacts(input: OperatingPlanFactsInput): OperatingPlanFacts {
  const { assets, proposal, userTargets, candidates, keepNames, limits, valueOf, priceOf, todayIso } = input;
  const handoff = planConsulenteHandoff(proposal, candidates, keepNames, assets, userTargets);
  const wantedOf = (row: { assetClass: string; subTarget: string; wantedPct?: number } | undefined): Pick<OperatingPlanInstrument, 'wanted'> =>
    row?.wantedPct !== undefined ? { wanted: { pct: row.wantedPct, group: `${row.assetClass}|${row.subTarget}` } } : {};
  const matched = new Set(handoff.matched.map((row) => row.assetId));

  const heldAssets = assets
    .filter((asset) => isPlanBuyable(asset, assets) && (valueOf(asset) > 0 || asset.createdEmpty === true || matched.has(asset.id)))
    .sort(byClassThenName);
  const cashFunds = assets.filter((asset) => isPlanCashFund(asset, assets) && valueOf(asset) > 0).sort(byClassThenName);

  const legendOf = (asset: Asset, ref: string, kind: 'held' | 'cashFund'): OperatingPlanInstrument => ({
    ref,
    kind,
    name: asset.name,
    assetClass: asset.assetClass,
    ...(asset.subCategory?.trim() ? { subCategory: asset.subCategory.trim() } : {}),
    assetId: asset.id,
    ...lotOf(asset),
  });

  const newInstruments: OperatingPlanInstrument[] = handoff.toCreate.map((row, index) => {
    const candidate = findPrefillCandidate(row.prefill, candidates);
    // The user's ticker fixes listing and currency: never a candidate's symbol in its place (2026-11-23).
    const symbols = !row.prefill.pinnedTicker && candidate?.yahooSymbols && candidate.yahooSymbols.length > 0
      ? candidate.yahooSymbols
      : row.prefill.ticker ? [row.prefill.ticker] : [];
    return {
      ref: `N${index + 1}`,
      kind: 'new',
      name: row.prefill.name,
      assetClass: row.prefill.assetClass,
      ...(row.prefill.subCategory ? { subCategory: row.prefill.subCategory } : {}),
      prefill: row.prefill,
      symbols,
      ...wantedOf(row),
      // A new bond is created on 1 € of nominal with no stored lot: the default applies.
      ...lotOf({ type: row.prefill.type, assetClass: row.prefill.assetClass, isin: row.prefill.isin }),
    };
  });

  const holdings = buildHoldings(assets, valueOf);
  const keptIds = new Set(keepNames.map((name) => findAssetByName(assets, name)?.id).filter((id): id is string => !!id));
  const held: OperatingPlanFacts['held'] = {};
  const factOf = (asset: Asset) => {
    const limit = limits.find((entry) => entry.assetId === asset.id);
    return {
      quantity: asset.quantity,
      priceEur: priceOf(asset),
      valueEur: valueOf(asset),
      keep: keptIds.has(asset.id),
      tax: candidateSaleTaxPerEuro(asset.id, holdings),
      ...(limit?.minPct !== undefined ? { minPct: limit.minPct } : {}),
      ...(limit?.maxPct !== undefined ? { maxPct: limit.maxPct } : {}),
      ...premiumOf(asset, todayIso),
    };
  };

  const instruments: OperatingPlanInstrument[] = [];
  heldAssets.forEach((asset, index) => {
    const ref = `S${index + 1}`;
    instruments.push({ ...legendOf(asset, ref, 'held'), ...wantedOf(handoff.matched.find((row) => row.assetId === asset.id)) });
    held[ref] = factOf(asset);
  });
  instruments.push(...newInstruments);
  cashFunds.forEach((asset, index) => {
    const ref = `M${index + 1}`;
    instruments.push(legendOf(asset, ref, 'cashFund'));
    held[ref] = factOf(asset);
  });
  return { instruments, held, outOfPlan: handoff.outOfPlan.map((row) => row.name) };
}

/**
 * The instrument a `new` row of the operating plan names, once it exists: by ISIN (case- and
 * space-insensitive), else by its ticker or display ticker — so one renamed in Patrimonio is still found
 * (owner, 2026-11-23) —, else by name through `findAssetByName`; never one whose own ISIN is another (2026-12-03).
 * ONE matcher for the «Applica» page and the click that creates the instruments, so a second press finds what a
 * first one created (2026-11-20).
 */
export function findAdviceInstrument(assets: readonly Asset[], prefill: Pick<AssetPrefill, 'name' | 'isin' | 'ticker'>): Asset | null {
  const pool = withoutOtherIsins(assets, prefill.isin);
  const byIsin = findAssetByIsin(pool, prefill.isin);
  if (byIsin) return byIsin;
  const ticker = prefill.ticker.trim().toLowerCase();
  if (ticker) {
    const byTicker = pool.find((asset) => [asset.ticker, asset.displayTicker].some((text) => (text ?? '').trim().toLowerCase() === ticker));
    if (byTicker) return byTicker;
  }
  return findAssetByName(pool, prefill.name);
}

export interface RefreshOperatingPlanFactsInput {
  /** The instruments the stored plan was written on. */
  instruments: OperatingPlanInstrument[];
  assets: Asset[];
  keepNames: readonly string[];
  limits: IdealAllocationSettings['instrumentLimits'];
  valueOf: (asset: Asset) => number;
  priceOf: (asset: Asset) => number;
  /** As in `OperatingPlanFactsInput`. */
  todayIso: string;
}

/**
 * The stored plan's instruments on TODAY's portfolio, so the reconcile can run again at the click
 * (2026-11-20): a held or money-market instrument keeps its key while its asset is still there and
 * still buyable (or still a money-market fund) — else it is absent, and the reconcile drops its row
 * with its sentence; a `new` one that now exists keeps its key and becomes `held` on that asset (the
 * rows cite the key, every rule reads `kind`); a held buyable asset with a value no key names gets
 * the next free S key (the reconcile gives it a row at 0 %). Quantities, prices, taxes, limits and
 * «da tenere» are today's. A held key drops its `wanted`: the stored quotas already follow the user's
 * weights, every later rule keeps their proportion, and imposing them again would undo a limit of
 * «Criteri del modello» the first pass applied (2026-12-02).
 */
export function refreshOperatingPlanFacts(input: RefreshOperatingPlanFactsInput): OperatingPlanFacts {
  const { assets, keepNames, limits, valueOf, priceOf, todayIso } = input;
  const byId = new Map(assets.map((asset) => [asset.id, asset]));
  const legendOf = (asset: Asset, ref: string, kind: 'held' | 'cashFund'): OperatingPlanInstrument => ({
    ref,
    kind,
    name: asset.name,
    assetClass: asset.assetClass,
    ...(asset.subCategory?.trim() ? { subCategory: asset.subCategory.trim() } : {}),
    assetId: asset.id,
    ...lotOf(asset),
  });

  const kept: OperatingPlanInstrument[] = [];
  for (const instrument of input.instruments) {
    if (instrument.kind === 'new') {
      const found = instrument.prefill ? findAdviceInstrument(assets, instrument.prefill) : null;
      if (!found) kept.push(instrument);
      else if (isPlanBuyable(found, assets)) kept.push(legendOf(found, instrument.ref, 'held'));
      continue;
    }
    const asset = instrument.assetId ? byId.get(instrument.assetId) : undefined;
    if (!asset) continue;
    if (isPlanBuyable(asset, assets)) kept.push(legendOf(asset, instrument.ref, 'held'));
    else if (isPlanCashFund(asset, assets)) kept.push(legendOf(asset, instrument.ref, 'cashFund'));
  }

  const named = new Set(kept.map((instrument) => instrument.assetId).filter((id): id is string => !!id));
  let nextS = Math.max(0, ...input.instruments.map((instrument) => Number(/^S(\d+)$/.exec(instrument.ref)?.[1] ?? 0))) + 1;
  const added = assets
    .filter((asset) => !named.has(asset.id) && isPlanBuyable(asset, assets) && valueOf(asset) > 0)
    .sort(byClassThenName)
    .map((asset) => legendOf(asset, `S${nextS++}`, 'held'));

  // The stored order (S, N, M) with today's new held keys after the stored held ones.
  const lastHeld = kept.reduce((last, instrument, index) => (/^S\d+$/.test(instrument.ref) ? index : last), -1);
  const instruments = [...kept.slice(0, lastHeld + 1), ...added, ...kept.slice(lastHeld + 1)];

  const holdings = buildHoldings(assets, valueOf);
  const keptIds = new Set(keepNames.map((name) => findAssetByName(assets, name)?.id).filter((id): id is string => !!id));
  const held: OperatingPlanFacts['held'] = {};
  for (const instrument of instruments) {
    const asset = instrument.assetId ? byId.get(instrument.assetId) : undefined;
    if (!asset || instrument.kind === 'new') continue;
    const limit = limits.find((entry) => entry.assetId === asset.id);
    held[instrument.ref] = {
      quantity: asset.quantity,
      priceEur: priceOf(asset),
      valueEur: valueOf(asset),
      keep: keptIds.has(asset.id),
      tax: candidateSaleTaxPerEuro(asset.id, holdings),
      ...(limit?.minPct !== undefined ? { minPct: limit.minPct } : {}),
      ...(limit?.maxPct !== undefined ? { maxPct: limit.maxPct } : {}),
      ...premiumOf(asset, todayIso),
    };
  }
  return { instruments, held };
}
