/**
 * Instrument-aware Versa/Ribilancia/Preleva planner.
 *
 * `allocationUtils.ts` answers "how many € to move per ASSET CLASS" — it has no notion of
 * which concrete instrument the € goes into, so it silently assumes a plain (1x) purchase:
 * closing a notional gap with a market-value € only works 1:1 if the instrument bought/sold
 * is unleveraged. That assumption breaks once the portfolio holds leveraged/composite ETFs
 * (e.g. a 1.5x fund spanning 60% equity / 40% bonds): buying €1 of it moves MULTIPLE asset
 * classes at once, by more than €1 of notional exposure combined.
 *
 * This module instead reasons over the actual held instruments. Each instrument has an
 * "exposure vector" — the notional € it produces per €1 of market value traded, per asset
 * class (`buildInstrumentExposures`, via `expandAssetExposure`). Trading €x_i of instrument i
 * moves notional exposure by `x_i * exposureVector_i`, and — crucially, given the budget
 * constraint below — this makes the whole problem LINEAR in the trade vector `x`:
 *   - Versa (contribution):   Σx_i = amount (fixed) → new market total is fixed.
 *   - Ribilancia (rebalance): Σx_i = 0 (no new cash) → market total doesn't move.
 *   - Preleva (withdrawal):   Σx_i = −amount (fixed) → new market total is fixed.
 * With the post-trade market total fixed, both "gap to the notional target" and "resulting
 * leverage ratio" are affine functions of `x`, so minimizing their squared error is a convex
 * QUADRATIC program: sum of squares of affine functions, subject to a budget equality and a
 * box per instrument (can't sell more than you hold; Versa never sells; Preleva never buys).
 *
 * Objective (see `solve`): target-gap term is DOMINANT (weight 1 per class, in €² — same
 * units `differenceValue` already uses elsewhere), leverage-target term is a soft tie-breaker
 * (`LEVERAGE_TIEBREAKER_WEIGHT`, low weight, euro-scaled so it's comparable rather than
 * arbitrary) — never trade a meaningfully better exposure fit for a better leverage fit, only
 * choose between similarly-good exposure fits by leverage.
 *
 * Solved via projected gradient descent with a monotone backtracking line search (halve the
 * step until the objective doesn't increase) — always converges for a convex smooth objective
 * regardless of the initial step size, and needs no eigenvalue/Lipschitz-constant estimate.
 * The projection step (`projectOntoBudgetBox`, boxProjection.ts) is the classic bisection ("water-filling")
 * solution to "closest point to y under Σx=budget, lo≤x≤hi".
 *
 * Scope: the classes first, then the sub-categories the targets weigh (2026-12-03, `subCategoryRows`);
 * the specific assets keep no weight here.
 *
 * Candidates: only the `tradable` assets are passed in (the page filters) — the ones held, and the ones
 * created empty for a plan and never bought (`selectCandidates`); `frozen`/`excluded`
 * are never candidates. Their notional contribution enters `solve` as constants via
 * `currentNotionalByAssetClass` / `currentNotionalTotal` / `currentMarketTotal` (computed on the
 * investable base = tradable + frozen), so the trades compensate for the frozen exposure without
 * touching it (invariant #5).
 */

import type { AllocationData, Asset, AssetClass } from '@/types/assets';
import { expandAssetExposure, type ExposureComponent } from './assetExposureUtils';
import { getAssetDisplayTicker } from './assetDisplay';
import { clamp, dot, projectOntoBudgetBox } from './boxProjection';

/**
 * Weight of the leverage-target tie-breaker relative to a single asset class's target-gap
 * term (weight 1, in €²). Kept low on purpose: the optimizer must never sacrifice a
 * meaningfully better exposure fit for a better leverage fit, only break ties between
 * similarly-good exposure fits. The leverage residual is euro-scaled (see `solve`) so this
 * weight is directly comparable to the class weights, not an arbitrary magic number.
 */
const LEVERAGE_TIEBREAKER_WEIGHT = 0.1;

/**
 * Weight of one sub-category's gap beside a class's (1): the class comes first, the sub-categories
 * only decide through which instruments. Equal weights let a sub-category held above its target by a
 * frozen asset pull its whole class off target.
 */
const SUB_CATEGORY_WEIGHT = 0.1;

/** Above this the targets ask for leverage (the same threshold the page's leverage UI reads). */
export const LEVERAGED_TARGET_THRESHOLD = 1.01;

/** A held instrument's market value and its notional exposure per €1 traded, per asset class. */
export interface InstrumentExposure {
  assetId: string;
  ticker: string;
  /** User-facing alias, already fallback-resolved via `getAssetDisplayTicker` — equals `ticker`
   *  when the asset has no alias set. */
  displayTicker?: string;
  name: string;
  marketValue: number;
  /** Notional € produced by €1 of market value in this instrument, per class. Values sum to
   *  the instrument's own leverage ratio (1 for a plain unleveraged single-class holding). */
  exposurePerEuro: Partial<Record<AssetClass, number>>;
  /** The same exposure by `class:sub-category` (the keys of `AllocationResult.bySubCategory`). */
  exposurePerEuroBySubCategory: Record<string, number>;
}

/**
 * Created empty for a plan and never bought. Read without the ledger, which the Allocazione page does
 * not load: the first trade writes the average cost and the start date, and a sale keeps both.
 */
export function isNeverBoughtInstrument(asset: Asset): boolean {
  return asset.createdEmpty === true && !(asset.quantity > 0) && !asset.averageCost && !asset.holdingStartDate;
}

/** What one euro of an asset is exposed to; a never-bought one is read as one unit at one euro. */
function unitComponents(asset: Asset): ExposureComponent[] {
  return expandAssetExposure(
    isNeverBoughtInstrument(asset) ? { ...asset, quantity: 1, currency: 'EUR', currentPrice: 1, currentPriceEur: undefined } : asset
  );
}

/**
 * Expand every held asset (value > 0) and every never-bought one (market value 0: it can only be
 * bought) into its exposure-per-euro vector. A sold-out position is neither.
 */
export function buildInstrumentExposures(assets: Asset[]): InstrumentExposure[] {
  const instruments: InstrumentExposure[] = [];

  for (const asset of assets) {
    // Expand once and derive marketValue from the components' own sum — calling
    // calculateAssetValue(asset) again here would duplicate the work expandAssetExposure does.
    const components = unitComponents(asset);
    const unitValue = components.reduce((sum, c) => sum + c.marketValue, 0);
    if (unitValue <= 0) continue; // fully sold / zero-value holdings aren't tradeable candidates

    const exposurePerEuro: Partial<Record<AssetClass, number>> = {};
    const exposurePerEuroBySubCategory: Record<string, number> = {};
    for (const component of components) {
      const assetClass = component.assetClass as AssetClass;
      const perEuro = component.notionalValue / unitValue;
      exposurePerEuro[assetClass] = (exposurePerEuro[assetClass] ?? 0) + perEuro;
      const key = `${assetClass}:${component.subCategory?.trim() ?? ''}`;
      exposurePerEuroBySubCategory[key] = (exposurePerEuroBySubCategory[key] ?? 0) + perEuro;
    }

    instruments.push({
      assetId: asset.id,
      ticker: asset.ticker,
      displayTicker: getAssetDisplayTicker(asset),
      name: asset.name,
      marketValue: isNeverBoughtInstrument(asset) ? 0 : unitValue,
      exposurePerEuro,
      exposurePerEuroBySubCategory,
    });
  }

  return instruments;
}

/** One recommended trade against an existing holding. Positive = buy, negative = sell. */
export interface InstrumentTrade {
  assetId: string;
  ticker: string;
  /** User-facing alias, fallback-resolved — carried over from `InstrumentExposure.displayTicker`. */
  displayTicker?: string;
  name: string;
  amount: number;
}

export interface LeverageAwarePlan {
  trades: InstrumentTrade[];
  resultingNotionalByAssetClass: Record<string, number>;
  resultingMarketTotal: number;
  resultingLeverageRatio: number;
}

/**
 * The current-state inputs the three `planInstrument*` functions all need, bundled so the page can
 * compute them once (from the leverage-aware `AllocationResult` + the tradable partition) and hand
 * them to the Ribilancia/Versa/Preleva panels. `tradableAssets` are the trade CANDIDATES (only
 * `tradable`); the notional/market totals are on the investable base (`tradable + frozen`), so the
 * frozen exposure enters the solver as a constant and the trades compensate for it (invariant #5).
 */
export interface LeveragePlanInputs {
  tradableAssets: Asset[];
  currentNotionalByAssetClass: Record<string, number>;
  currentNotionalTotal: number;
  currentMarketTotal: number;
  targetPercentageByAssetClass: Record<string, number>;
  targetLeverageRatio: number;
}

/**
 * Current value (notional €) and target (% of the class) by `class:sub-category`: the comparison's,
 * orphans already stripped (`stripOrphanedSubTargets`).
 */
export type SubCategoryTargets = Record<string, Pick<AllocationData, 'currentValue' | 'targetPercentage'>>;

/**
 * When the engine takes over from the class plan: the portfolio has leverage, or the targets ask for it
 * and a leveraged instrument created for them waits to be bought (2026-12-03). The class plan counts a
 * euro of purchase as a euro of exposure, so with targets above 100 it buys more than it sells.
 */
export function needsLeverageEngine(hasLeveragedExposure: boolean, targetLeverageRatio: number, tradableAssets: Asset[]): boolean {
  if (hasLeveragedExposure) return true;
  return (
    targetLeverageRatio > LEVERAGED_TARGET_THRESHOLD &&
    tradableAssets.some((asset) => isNeverBoughtInstrument(asset) && (asset.leverageRatio ?? 1) > 1)
  );
}

/** An instrument's own leverage: its exposure over every class it enters (1 for a plain holding). */
const totalExposurePerEuro = (instrument: InstrumentExposure): number =>
  Object.values(instrument.exposurePerEuro).reduce((sum, perEuro) => sum + perEuro, 0);

/** The sub-categories of a class the targets weigh, with their keys. */
function targetedSubCategories(assetClass: string, bySubCategory: SubCategoryTargets): Array<[string, SubCategoryTargets[string]]> {
  return Object.entries(bySubCategory).filter(([key, data]) => key.startsWith(`${assetClass}:`) && data.targetPercentage > 0);
}

/**
 * The instruments the engine may trade: the held ones of a class the targets name (a class they do not
 * name is not theirs to sell, at 0% it is), and a never-bought one when the targets want
 * every class it enters and it does what no held instrument does — carry leverage, or reach a
 * sub-category (a class without them) nothing held reaches. Otherwise the euros go to what is held, as
 * on the class plan.
 */
function selectCandidates(
  assets: Asset[],
  targetPercentageByAssetClass: Record<string, number>,
  bySubCategory: SubCategoryTargets
): InstrumentExposure[] {
  const instruments = buildInstrumentExposures(assets);
  const held = instruments.filter((instrument) => instrument.marketValue > 0);
  /** The leaves an instrument enters that the targets weigh; a class without sub-targets is a leaf. */
  const leavesOf = (instrument: InstrumentExposure): string[] =>
    Object.keys(instrument.exposurePerEuroBySubCategory).flatMap((key) => {
      const assetClass = key.split(':')[0];
      if (targetedSubCategories(assetClass, bySubCategory).length > 0) return bySubCategory[key]?.targetPercentage > 0 ? [key] : [];
      return targetPercentageByAssetClass[assetClass] > 0 ? [assetClass] : [];
    });
  const heldLeaves = new Set(held.flatMap(leavesOf));
  return instruments.filter((instrument) => {
    const classes = Object.entries(instrument.exposurePerEuro);
    if (instrument.marketValue > 0) return classes.some(([assetClass]) => assetClass in targetPercentageByAssetClass);
    const leverage = totalExposurePerEuro(instrument);
    return (
      classes.every(([assetClass]) => targetPercentageByAssetClass[assetClass] > 0) &&
      leavesOf(instrument).some((leaf) => leverage > LEVERAGED_TARGET_THRESHOLD || !heldLeaves.has(leaf))
    );
  });
}

/**
 * One squared term of the objective: how far `current + coefficients · x` ends from `[low, high]`,
 * times its weight. The distance from an interval keeps the problem convex and smooth.
 */
interface GapRow {
  weight: number;
  current: number;
  low: number;
  high: number;
  coefficients: number[];
}

/**
 * The sub-categories of one class, as rows beside the class's own — by the class plan's rule: what the
 * class buys goes where a sub-category is under its weight, what it sells comes from what is above it
 * (all of what the class holds outside its targeted sub-categories), and a gap between two
 * sub-categories is never a reason to sell one and buy the other. So each one is free to move from that
 * split up to its full weight, at no cost: an instrument that enters two classes at once needs the room.
 */
function subCategoryRows(
  assetClass: string,
  classCurrent: number,
  classTarget: number,
  instruments: InstrumentExposure[],
  bySubCategory: SubCategoryTargets
): GapRow[] {
  const subs = targetedSubCategories(assetClass, bySubCategory);
  if (subs.length === 0) return [];
  const weights = subs.reduce((sum, [, data]) => sum + data.targetPercentage, 0);
  const parts = subs.map(([key, data]) => ({
    current: data.currentValue,
    full: (classTarget * data.targetPercentage) / weights,
    coefficients: instruments.map((instrument) => instrument.exposurePerEuroBySubCategory[key] ?? 0),
  }));
  // Everything else the class holds: no weight of its own, so all of it is above target.
  parts.push({
    current: Math.max(0, classCurrent - parts.reduce((sum, part) => sum + part.current, 0)),
    full: 0,
    coefficients: instruments.map((instrument, i) =>
      (instrument.exposurePerEuro[assetClass as AssetClass] ?? 0) - parts.reduce((sum, part) => sum + part.coefficients[i], 0)
    ),
  });

  const classGap = classTarget - classCurrent;
  // The room each part has in the class's own direction. What cannot be sold is the bounds' business.
  const room = parts.map((part) => Math.max(0, classGap >= 0 ? part.full - part.current : part.current - part.full));
  const totalRoom = room.reduce((sum, value) => sum + value, 0);
  const share = totalRoom > 0 ? Math.min(1, Math.abs(classGap) / totalRoom) : 0;

  return parts.map((part, index) => {
    const split = part.current + Math.sign(classGap) * room[index] * share;
    return {
      weight: SUB_CATEGORY_WEIGHT,
      current: part.current,
      low: Math.min(split, part.full),
      high: Math.max(split, part.full),
      coefficients: part.coefficients,
    };
  });
}

interface SolveParams {
  instruments: InstrumentExposure[];
  currentNotionalByAssetClass: Record<string, number>;
  currentNotionalTotal: number;
  currentMarketTotal: number;
  targetPercentageByAssetClass: Record<string, number>;
  budget: number;
  lowerBounds: number[];
  upperBounds: number[];
  targetLeverageRatio?: number;
  bySubCategory: SubCategoryTargets;
}

/** Solve the convex QP described in the module doc; returns the trade € per instrument. */
function solve(params: SolveParams): number[] {
  const {
    instruments,
    currentNotionalByAssetClass,
    currentNotionalTotal,
    currentMarketTotal,
    targetPercentageByAssetClass,
    budget,
    lowerBounds,
    upperBounds,
    targetLeverageRatio,
    bySubCategory,
  } = params;

  const n = instruments.length;

  // The market total AFTER the trade is fixed by the budget (Σx = budget is enforced by the
  // projection), so `marketAfterTrade` is a CONSTANT on the feasible set, not a function of x.
  // A class's target notional exposure is therefore the constant `targetFraction[c] ×
  // marketAfterTrade` (budget = 0 Ribilancia, +amount Versa, −amount Preleva).
  const marketAfterTrade = currentMarketTotal + budget;

  // Per class c: r_c(x) = notionalAfter[c] − target[c]
  //   = (currentNotional[c] + Σ_i exposurePerEuro[c][i]·x_i) − targetFraction[c]·marketAfterTrade
  // — the row {current, low = high = target, coefficients = exposurePerEuro[c]}.
  //
  // D5 BUG FIX. The fork's residual was
  //   notionalAfter[c] − targetFraction[c]·notionalTotalAfter
  // via a constant currentNotional[c] − tf·currentNotionalTotal AND coefficients epe − tf·L.
  // BOTH terms carried the error: the class target must be a fraction of the post-trade MARKET
  // base, not of the notional total (which rescales by the current leverage and double-counts it,
  // wrong whenever current leverage ≠ target leverage). The spec called out the constant; the
  // `− targetFraction·instrumentLeverage` in the coefficients is the same error and is dropped here
  // too, otherwise the class gap never actually closes to `tf·marketAfterTrade` (verified by the
  // "class target on the post-trade MARKET base" test).
  const rows: GapRow[] = [];
  for (const [assetClass, targetPercentage] of Object.entries(targetPercentageByAssetClass)) {
    const current = currentNotionalByAssetClass[assetClass] ?? 0;
    const target = ((targetPercentage ?? 0) / 100) * marketAfterTrade;
    rows.push({
      weight: 1,
      current,
      low: target,
      high: target,
      coefficients: instruments.map((inst) => inst.exposurePerEuro[assetClass as AssetClass] ?? 0),
    });
    rows.push(...subCategoryRows(assetClass, current, target, instruments, bySubCategory));
  }

  // Leverage residual, euro-scaled so it's comparable to the class residuals above:
  // r_L(x) = NotionalTotal(x) - targetLeverageRatio * marketAfterTrade
  //        = (currentNotionalTotal + leverage . x) - targetLeverageRatio * marketAfterTrade
  if (targetLeverageRatio !== undefined && targetLeverageRatio > 0) {
    const target = targetLeverageRatio * marketAfterTrade;
    rows.push({
      weight: LEVERAGE_TIEBREAKER_WEIGHT,
      current: currentNotionalTotal,
      low: target,
      high: target,
      coefficients: instruments.map(totalExposurePerEuro),
    });
  }

  const residual = (x: number[], row: GapRow): number => {
    const after = row.current + dot(row.coefficients, x);
    return after - clamp(after, row.low, row.high);
  };

  const objective = (x: number[]): number => {
    let j = 0;
    for (const row of rows) {
      const r = residual(x, row);
      j += row.weight * r * r;
    }
    return j;
  };

  const gradient = (x: number[]): number[] => {
    const g = new Array(n).fill(0);
    for (const row of rows) {
      const r = residual(x, row);
      for (let i = 0; i < n; i++) g[i] += 2 * row.weight * r * row.coefficients[i];
    }
    return g;
  };

  let x = projectOntoBudgetBox(new Array(n).fill(budget / n), lowerBounds, upperBounds, budget);
  let fx = objective(x);
  let eta = 1;

  const MAX_ITERATIONS = 300;
  for (let iter = 0; iter < MAX_ITERATIONS; iter++) {
    const g = gradient(x);
    if (Math.sqrt(dot(g, g)) < 1e-9) break;

    let stepEta = eta * 1.5; // grow slightly each round to recover from an overly-cautious previous step
    let improved = false;

    for (let tries = 0; tries < 40; tries++) {
      const candidate = projectOntoBudgetBox(
        x.map((xi, i) => xi - stepEta * g[i]),
        lowerBounds,
        upperBounds,
        budget
      );
      const fCandidate = objective(candidate);
      if (fCandidate <= fx + 1e-12) {
        x = candidate;
        fx = fCandidate;
        eta = stepEta;
        improved = true;
        break;
      }
      stepEta /= 2;
    }

    if (!improved) break; // no improving step found at any scale — converged
  }

  return x;
}

/**
 * A sale and a purchase that undo each other: two plain instruments of one class and one exposure per
 * euro, one sold and one bought, move neither the class nor the leverage. Netted away, as on the class
 * plan; a 1× sold for a 2×, or a fund of two classes, is the engine's own work and stays.
 */
function netOpposingTrades(instruments: InstrumentExposure[], x: number[]): number[] {
  const groups = new Map<string, number[]>();
  instruments.forEach((instrument, i) => {
    const classes = Object.entries(instrument.exposurePerEuro);
    if (classes.length !== 1) return;
    const [assetClass, perEuro] = classes[0];
    const key = `${assetClass}:${(perEuro ?? 0).toFixed(4)}`;
    groups.set(key, [...(groups.get(key) ?? []), i]);
  });
  const netted = [...x];
  for (const members of groups.values()) {
    const bought = members.reduce((sum, i) => sum + Math.max(0, x[i]), 0);
    const sold = members.reduce((sum, i) => sum + Math.max(0, -x[i]), 0);
    const common = Math.min(bought, sold);
    if (common <= 0) continue;
    for (const i of members) netted[i] = x[i] * (1 - common / (x[i] > 0 ? bought : sold));
  }
  return netted;
}

function buildPlanResult(
  x: number[],
  { instruments, currentNotionalByAssetClass, currentNotionalTotal, currentMarketTotal, budget }: SolveParams
): LeverageAwarePlan {
  const resultingNotionalByAssetClass: Record<string, number> = { ...currentNotionalByAssetClass };
  const trades: InstrumentTrade[] = [];
  let notionalDelta = 0;

  instruments.forEach((inst, i) => {
    const amount = x[i];
    if (Math.abs(amount) < 0.5) return; // ignore sub-50-cent noise from the numerical solve

    trades.push({ assetId: inst.assetId, ticker: inst.ticker, displayTicker: inst.displayTicker, name: inst.name, amount });

    for (const [assetClass, perEuro] of Object.entries(inst.exposurePerEuro)) {
      const delta = amount * (perEuro ?? 0);
      resultingNotionalByAssetClass[assetClass] = (resultingNotionalByAssetClass[assetClass] ?? 0) + delta;
      notionalDelta += delta;
    }
  });

  const resultingMarketTotal = currentMarketTotal + budget;
  const resultingNotionalTotal = currentNotionalTotal + notionalDelta;

  return {
    trades: trades.sort((a, b) => Math.abs(b.amount) - Math.abs(a.amount)),
    resultingNotionalByAssetClass,
    resultingMarketTotal,
    resultingLeverageRatio: resultingMarketTotal > 0 ? resultingNotionalTotal / resultingMarketTotal : 1,
  };
}

/** Solve, net and read back; with no candidate or no money to move, the portfolio as it is. */
function planTrades(params: SolveParams): LeverageAwarePlan {
  const { instruments } = params;
  const x = instruments.length > 0 ? netOpposingTrades(instruments, solve(params)) : [];
  return buildPlanResult(x, instruments.length > 0 ? params : { ...params, budget: 0 });
}

/**
 * Versa: split new cash across the candidates (`selectCandidates`), toward the notional target,
 * with no selling. Mirrors `allocateContribution` (allocationUtils.ts) but instrument-aware.
 */
export function planInstrumentContribution(
  assets: Asset[],
  currentNotionalByAssetClass: Record<string, number>,
  currentNotionalTotal: number,
  currentMarketTotal: number,
  targetPercentageByAssetClass: Record<string, number>,
  amount: number,
  targetLeverageRatio?: number,
  bySubCategory: SubCategoryTargets = {}
): LeverageAwarePlan {
  const instruments = amount > 0 ? selectCandidates(assets, targetPercentageByAssetClass, bySubCategory) : [];
  return planTrades({
    instruments,
    currentNotionalByAssetClass,
    currentNotionalTotal,
    currentMarketTotal,
    targetPercentageByAssetClass,
    budget: amount,
    lowerBounds: instruments.map(() => 0),
    upperBounds: instruments.map(() => amount),
    targetLeverageRatio,
    bySubCategory,
  });
}

/**
 * Ribilancia: trade among the candidates (net-zero cash) toward the notional
 * target. Mirrors `buildRebalancePlan` (allocationUtils.ts) but instrument-aware. Sells are
 * bounded by each instrument's current market value (no shorting).
 */
export function planInstrumentRebalance(
  assets: Asset[],
  currentNotionalByAssetClass: Record<string, number>,
  currentNotionalTotal: number,
  currentMarketTotal: number,
  targetPercentageByAssetClass: Record<string, number>,
  targetLeverageRatio?: number,
  bySubCategory: SubCategoryTargets = {}
): LeverageAwarePlan {
  const instruments = selectCandidates(assets, targetPercentageByAssetClass, bySubCategory);
  return planTrades({
    instruments,
    currentNotionalByAssetClass,
    currentNotionalTotal,
    currentMarketTotal,
    targetPercentageByAssetClass,
    budget: 0,
    lowerBounds: instruments.map((inst) => -inst.marketValue),
    upperBounds: instruments.map(() => currentMarketTotal),
    targetLeverageRatio,
    bySubCategory,
  });
}

/**
 * Preleva: raise `amount` of cash by selling toward the notional target — the decumulation
 * mirror of `planInstrumentContribution` (and of `buildWithdrawalPlan` in allocationUtils.ts).
 * Budget = −amount; every instrument may be SOLD down to zero (`lowerBounds = −marketValue`) but
 * none may be bought (`upperBounds = 0`), so the withdrawal drains whatever is above target while
 * respecting the leverage target on the remaining, smaller portfolio.
 */
export function planInstrumentWithdrawal(
  assets: Asset[],
  currentNotionalByAssetClass: Record<string, number>,
  currentNotionalTotal: number,
  currentMarketTotal: number,
  targetPercentageByAssetClass: Record<string, number>,
  amount: number,
  targetLeverageRatio?: number,
  bySubCategory: SubCategoryTargets = {}
): LeverageAwarePlan {
  // Nothing is bought here, so only what is held can be traded.
  const instruments = amount > 0 ? buildInstrumentExposures(assets).filter((inst) => inst.marketValue > 0) : [];
  return planTrades({
    instruments,
    currentNotionalByAssetClass,
    currentNotionalTotal,
    currentMarketTotal,
    targetPercentageByAssetClass,
    budget: -amount,
    lowerBounds: instruments.map((inst) => -inst.marketValue),
    upperBounds: instruments.map(() => 0),
    targetLeverageRatio,
    bySubCategory,
  });
}
