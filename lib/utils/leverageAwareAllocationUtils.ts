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
 *   - Ribilancia (rebalance): Σx_i = 0 (no new cash) → market total doesn't move. From the page it no longer
 *     runs this way (2026-12-07/08): the class plan decides the amounts (`classMoves`) and the budget is their
 *     sum, or — with leverage — there is none (`outsideCash`).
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

/**
 * A held fund Ribilancia leaves where it is (2026-12-08): the only way to a class the class plan buys AND to one
 * it sells — a purchase would raise the class to sell, a sale would lower the class to buy, and it trades whole.
 */
export interface HeldBackInstrument {
  assetId: string;
  ticker: string;
  displayTicker?: string;
  name: string;
  /** The classes it enters that the class plan buys, and the ones it sells. */
  toBuy: string[];
  toSell: string[];
}

export interface LeverageAwarePlan {
  trades: InstrumentTrade[];
  resultingNotionalByAssetClass: Record<string, number>;
  resultingMarketTotal: number;
  resultingLeverageRatio: number;
  /**
   * Ribilancia with leverage (`outsideCash`) only — where the money the orders do not pay for among themselves
   * comes from, or goes. `liquidityUsed`: euros taken from the liquidity the plan may draw (`liquidityAvailable`:
   * what the `cash` class holds above its target, as far as the accounts the orders reach hold it — a frozen
   * account counts in the class and pays for nothing — and none of it when the class plan is adding to the
   * class), negative when the orders free
   * money that stays in it; `newMoney`: what the purchases ask beyond that liquidity, which comes from outside
   * and raises the capital. The figures above are read with both.
   */
  liquidityUsed?: number;
  liquidityAvailable?: number;
  newMoney?: number;
  /** Ribilancia with the class plan's moves only: the funds closed on both sides (`HeldBackInstrument`). */
  heldBack?: HeldBackInstrument[];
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
  /**
   * False when the engine is there for a fund of several classes WITHOUT leverage (`planEngineFor` →
   * 'composite', 2026-12-07): the plan names no leverage and Ribilancia respects the band, as the class
   * plan does. Absent = true.
   */
  leverageInPlay?: boolean;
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

/**
 * Which plan a portfolio gets (owner, 2026-12-07): the instrument engine for leverage
 * (`needsLeverageEngine`), the same engine as 'composite' when a HELD tradable fund sits in several rows of
 * the plan without leverage — a 60/40 —, else null: the class plan.
 *
 * Why a plain 60/40 leaves the class plan: `buildHoldings` reads each leg as a holding of its own, so the
 * class plan could sell the fund's equity leg and buy its bond leg — two orders no broker takes, since the
 * fund is bought and sold whole. The engine trades one variable per instrument.
 *
 * A pension fund never chooses the planner: it is looked through by composition, and a legacy one with no
 * role resolves to `tradable`. A fund not held is not what the class plan splits (`buildHoldings` drops a
 * zero value).
 */
export function planEngineFor(hasLeveragedExposure: boolean, targetLeverageRatio: number, tradableAssets: Asset[]): 'leverage' | 'composite' | null {
  if (needsLeverageEngine(hasLeveragedExposure, targetLeverageRatio, tradableAssets)) return 'leverage';
  const composite = tradableAssets.some((asset) => asset.type !== 'pensionFund' && asset.quantity > 0 && (asset.composition?.length ?? 0) >= 2);
  return composite ? 'composite' : null;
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

/** How far from the class plan's amount a class may end before the second pass gives its instruments their side back: a hundredth of the move. */
const CLASS_MOVE_TOLERANCE = 0.01;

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
  /** Classes the rebalance band leaves alone: free between where they are and their target (2026-12-07). */
  inBand?: ReadonlySet<string>;
  /** The plain instruments of one leaf share its euros by what each holds, as on the class plan (`solveByValue`). */
  byValue?: boolean;
  /** The class plan's own moves, signed euros per class (`WholeInstrumentOptions.classMoves`). */
  classMoves?: Readonly<Record<string, number>>;
  /** No budget: what the orders cost is the solver's to find (`WholeInstrumentOptions.outsideCash`). */
  outsideCash?: boolean;
}

/**
 * The class plan's own habits, handed to the engine so that a portfolio which changes planner reads the same
 * elsewhere: all of them for a fund of several classes WITHOUT leverage (`planEngineFor` → 'composite'); with
 * leverage Ribilancia takes `inBand`, `classMoves` and `outsideCash` (2026-12-08), never `byValue`.
 */
export interface WholeInstrumentOptions {
  inBand?: ReadonlySet<string>;
  byValue?: boolean;
  /**
   * Ribilancia only: what the class plan moves, signed euros per class (a purchase positive). The class plan
   * decides HOW MUCH — each gap outside the band, a sale capped at what can be traded — and the engine only
   * WITH WHICH whole instruments (2026-12-07, found on the guided tour). Left to itself a rebalance is net-zero
   * among the candidates: when every class they reach is under its target (the surplus sits where no order
   * reaches) it sold the class a little under to feed the one far under.
   */
  classMoves?: Readonly<Record<string, number>>;
  /**
   * With `classMoves` and leverage in play (2026-12-08): the moves are euros of EXPOSURE and a euro of a 2×
   * carries two, so their sum is not what the orders cost. The net cash is left free — no budget — and is what
   * the orders add up to: where a swap inside a class pays for everything the plan is still a trade at zero net
   * cash; what no sale pays for comes from the liquidity held and, beyond it, from outside, and what a sale frees
   * stays in the liquidity (`planTrades` reads the capital, the cash class and the leverage on that). The leverage
   * aim only chooses between an instrument with leverage and one without — it aims the borrowed exposure, which a
   * plain instrument does not move. A class in line is held between where it is and its target: its leveraged
   * instrument may move it inside that interval when the leverage asks, its 1× may be swapped for its 2× with the
   * class where it was — and it never leaves the interval.
   */
  outsideCash?: boolean;
}

/**
 * The exposure the tradable instruments carry, by class — what a sale can take away at most. The class plan
 * caps a sale at the MARKET value of what can be traded (`sumTradableByClass`); with leverage its moves are
 * euros of exposure, and 10.000 € of a 2× take 20.000 away.
 */
export function tradableNotionalByClass(tradableAssets: Asset[]): Record<string, number> {
  const totals: Record<string, number> = {};
  for (const instrument of buildInstrumentExposures(tradableAssets)) {
    for (const [assetClass, perEuro] of Object.entries(instrument.exposurePerEuro)) {
      totals[assetClass] = (totals[assetClass] ?? 0) + instrument.marketValue * (perEuro ?? 0);
    }
  }
  return totals;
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
    inBand,
    classMoves,
    outsideCash,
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
  /** The rows of the classes the class plan moves: an amount to reach, not an interval. */
  const movedRows: GapRow[] = [];
  for (const [assetClass, targetPercentage] of Object.entries(targetPercentageByAssetClass)) {
    const current = currentNotionalByAssetClass[assetClass] ?? 0;
    // With the class plan's moves a class goes where THAT plan takes it, and its percentage is read on today's
    // total, the class plan's base: the budget is then what those moves leave unmatched, not new money that
    // would raise every target.
    const aim = ((targetPercentage ?? 0) / 100) * (classMoves ? currentMarketTotal : marketAfterTrade);
    const moved = classMoves?.[assetClass];
    const target = moved === undefined ? aim : current + moved;
    // Inside the band a class has nothing to close: it costs nothing anywhere between where it is and
    // its target, so it moves only with what the other classes leave over — and its sub-categories
    // read a class with no gap. A class the class plan does not move is one of these.
    const held = classMoves ? moved === undefined : (inBand?.has(assetClass) ?? false);
    const classRow: GapRow = {
      weight: 1,
      current,
      low: held ? Math.min(current, aim) : target,
      high: held ? Math.max(current, aim) : target,
      coefficients: instruments.map((inst) => inst.exposurePerEuro[assetClass as AssetClass] ?? 0),
    };
    rows.push(classRow);
    if (classMoves && !held) movedRows.push(classRow);
    rows.push(...subCategoryRows(assetClass, current, held ? current : target, instruments, bySubCategory));
  }

  // Leverage residual, euro-scaled so it's comparable to the class residuals above:
  // r_L(x) = NotionalTotal(x) - targetLeverageRatio * marketAfterTrade
  //        = (currentNotionalTotal + leverage . x) - targetLeverageRatio * marketAfterTrade
  //
  // With `outsideCash` there is no budget, and the row aims the BORROWED exposure — exposure minus market value,
  // which an order of x euros moves by (its leverage − 1)·x whatever pays for it — at what the target leverage
  // borrows on today's total. A plain instrument moves none of it, so the row never asks for one by itself: it
  // chooses between an instrument with leverage and one without (a 1× sold for a 2× of the same class is how the
  // leverage moves, in a class in line too). Read on the money added instead (coefficient leverage − L), it bought
  // the plain instruments of the classes in line to dilute the leverage.
  const classRows = rows.length;
  if (targetLeverageRatio !== undefined && targetLeverageRatio > 0) {
    const target = targetLeverageRatio * marketAfterTrade;
    rows.push({
      weight: LEVERAGE_TIEBREAKER_WEIGHT,
      current: currentNotionalTotal,
      low: target,
      high: target,
      coefficients: instruments.map((instrument) => totalExposurePerEuro(instrument) - (outsideCash ? 1 : 0)),
    });
  }

  const residual = (x: number[], row: GapRow): number => {
    const after = row.current + dot(row.coefficients, x);
    return after - clamp(after, row.low, row.high);
  };

  const project = (y: number[]): number[] =>
    outsideCash ? y.map((value, i) => clamp(value, lowerBounds[i], upperBounds[i])) : projectOntoBudgetBox(y, lowerBounds, upperBounds, budget);

  /** Projected gradient descent with a monotone backtracking line search over `active`, from `start`, inside `box`. */
  const descend = (active: GapRow[], start: number[], maxIterations: number, box: (y: number[]) => number[] = project): number[] => {
    const objective = (x: number[]): number => {
      let j = 0;
      for (const row of active) {
        const r = residual(x, row);
        j += row.weight * r * r;
      }
      return j;
    };

    const gradient = (x: number[]): number[] => {
      const g = new Array(n).fill(0);
      for (const row of active) {
        const r = residual(x, row);
        for (let i = 0; i < n; i++) g[i] += 2 * row.weight * r * row.coefficients[i];
      }
      return g;
    };

    let x = start;
    let fx = objective(x);
    let eta = 1;

    for (let iter = 0; iter < maxIterations; iter++) {
      const g = gradient(x);
      if (Math.sqrt(dot(g, g)) < 1e-9) break;

      let stepEta = eta * 1.5; // grow slightly each round to recover from an overly-cautious previous step
      let improved = false;

      for (let tries = 0; tries < 40; tries++) {
        const candidate = box(x.map((xi, i) => xi - stepEta * g[i]));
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
  };

  const MAX_ITERATIONS = 300;
  if (!outsideCash) return descend(rows, project(new Array(n).fill(budget / n)), MAX_ITERATIONS);

  // Without a budget the leverage row alone tells a 1× from a 2× of the same class, at a tenth of a class's
  // weight: the valley is long and flat, and 300 steps stop short of its floor (1.300 € of net cash where the
  // answer is a swap at zero — test «stays a trade at zero net cash»).
  const chosen = descend(rows, project(new Array(n).fill(0)), 4000);
  // Then the classes alone, from there. The class plan decided the amounts: where the leverage cannot reach its
  // aim with them (exposure no order reaches) its row had pulled each class a few percent off — 7.700 € of a 2×
  // sold where the class plan says 7.500. This pass takes the classes back to the euro and keeps the choice of
  // instruments the leverage made: with no row to tell a 1× from a 2×, nothing moves along that choice — and
  // every order stays on the SIDE the first pass gave it, free to grow or to shrink to nothing. Started on the
  // first pass's box, a sale the leverage had asked of a class in line (below the interval the band holds it
  // in) came back as a purchase — a 2× bought where the targets ask for less leverage (review of 2026-12-08).
  if (rows.length === classRows) return chosen;
  const sameSideUnless = (free: ReadonlySet<number>) => (y: number[]): number[] =>
    y.map((value, i) => {
      if (!free.has(i) && chosen[i] > 0.5) return clamp(value, Math.max(0, lowerBounds[i]), upperBounds[i]);
      if (!free.has(i) && chosen[i] < -0.5) return clamp(value, lowerBounds[i], Math.min(0, upperBounds[i]));
      return clamp(value, lowerBounds[i], upperBounds[i]);
    });
  const settled = descend(rows.slice(0, classRows), chosen, MAX_ITERATIONS, sameSideUnless(new Set()));
  // The amounts are the class plan's before the side is the leverage's. A class with ONE instrument, which the
  // leverage had pushed the other way (a 2× sold 488 € where the class plan buys 1.000 € of it), is pinned at zero
  // by its side and loses its move whole, with nothing to say so (third review of 2026-12-08). Only the
  // instruments of a class still off its move are let go — a 2× sold while its class buys through its 1× has the
  // same shape and reaches its amount: it keeps its side.
  const off = movedRows.filter((row) => Math.abs(residual(settled, row)) > Math.max(1, Math.abs(row.low - row.current) * CLASS_MOVE_TOLERANCE));
  if (off.length === 0) return settled;
  const free = new Set<number>();
  for (const row of off) row.coefficients.forEach((coefficient, i) => coefficient !== 0 && free.add(i));
  return descend(rows.slice(0, classRows), settled, MAX_ITERATIONS, sameSideUnless(free));
}

/**
 * The one LEAF an instrument sits in, with its exposure per euro — a row the TARGETS weigh: a sub-category with
 * a weight, a class they do not divide, or everything a divided class leaves without one (never the label the
 * asset carries, review of 2026-12-07). Null for an instrument of several leaves: a fund of several classes, or
 * of two weighted sub-categories.
 */
function singleLeafKey(instrument: InstrumentExposure, bySubCategory: SubCategoryTargets): string | null {
  const leaves = [...leafExposure(instrument, bySubCategory).entries()];
  return leaves.length === 1 ? `${leaves[0][0]}|${leaves[0][1].toFixed(4)}` : null;
}

/** An instrument's exposure per euro on each leaf of the targets (the rule of `singleLeafKey`). */
function leafExposure(instrument: InstrumentExposure, bySubCategory: SubCategoryTargets): Map<string, number> {
  const leafOf = (key: string): string => {
    const assetClass = key.split(':')[0];
    if (targetedSubCategories(assetClass, bySubCategory).length === 0) return assetClass;
    return bySubCategory[key]?.targetPercentage > 0 ? key : `${assetClass}:\u0000`;
  };
  const byLeaf = new Map<string, number>();
  for (const [key, perEuro] of Object.entries(instrument.exposurePerEuroBySubCategory)) byLeaf.set(leafOf(key), (byLeaf.get(leafOf(key)) ?? 0) + perEuro);
  return byLeaf;
}

/**
 * A sale and a purchase that undo each other, netted away as on the class plan. Two steps.
 *
 * Inside one LEAF: two plain instruments of one exposure per euro, one sold and one bought, move neither the
 * class, nor its sub-categories, nor the leverage.
 *
 * Then between the leaves of one CLASS, among the instruments of one exposure per euro: the sub-categories
 * decide through which instruments a class moves, they never swap two of them on their own (a class that buys
 * 5.000 € sold 209 € of its sub-category without a weight to buy more of another). A sale stays for the part
 * that makes room for what ANOTHER instrument brings into its leaf — a 1× of «World» sold because the 2× the
 * leverage wants is «World» too, the euros going to «EM»: netted away, that swap left «World» at 70.000 € against
 * 52.500 (review of 2026-12-08) — and a purchase for the part that fills what another takes out. A 1× sold for a
 * 2×, a fund of two classes: the engine's own work, never touched.
 */
function netOpposingTrades(instruments: InstrumentExposure[], x: number[], bySubCategory: SubCategoryTargets): number[] {
  const leafKeys = instruments.map((instrument) => singleLeafKey(instrument, bySubCategory));
  const netted = [...x];
  const groupBy = (keyOf: (i: number) => string | null): number[][] => {
    const groups = new Map<string, number[]>();
    instruments.forEach((_, i) => {
      const key = keyOf(i);
      if (key !== null) groups.set(key, [...(groups.get(key) ?? []), i]);
    });
    return [...groups.values()];
  };

  for (const members of groupBy((i) => leafKeys[i])) {
    const bought = members.reduce((sum, i) => sum + Math.max(0, x[i]), 0);
    const sold = members.reduce((sum, i) => sum + Math.max(0, -x[i]), 0);
    const common = Math.min(bought, sold);
    if (common <= 0) continue;
    for (const i of members) netted[i] = x[i] * (1 - common / (x[i] > 0 ? bought : sold));
  }

  // `leaf|perEuro` → the leaf and the class's signature `class|perEuro`: the leaves of one class, one exposure.
  const leafOfKey = (key: string) => key.slice(0, key.lastIndexOf('|'));
  const perEuroOfKey = (key: string) => Number(key.slice(key.lastIndexOf('|') + 1));
  const classKey = (i: number) => (leafKeys[i] === null ? null : `${leafOfKey(leafKeys[i]!).split(':')[0]}|${perEuroOfKey(leafKeys[i]!).toFixed(4)}`);
  for (const members of groupBy(classKey)) {
    const leaves = [...new Set(members.map((i) => leafKeys[i]!))];
    if (leaves.length < 2) continue;
    const perEuro = perEuroOfKey(leaves[0]);
    if (!(perEuro > 0)) continue;
    const inGroup = new Set(members);
    // Each leaf's own orders (one side only, after the first step) and what the other instruments move in it,
    // in euros of these instruments.
    const spare = leaves.map((leafKey) => {
      const leaf = leafOfKey(leafKey);
      const own = members.filter((i) => leafKeys[i] === leafKey);
      const amount = own.reduce((sum, i) => sum + netted[i], 0);
      const others = instruments.reduce(
        (sum, instrument, j) => (inGroup.has(j) ? sum : sum + netted[j] * (leafExposure(instrument, bySubCategory).get(leaf) ?? 0)),
        0
      ) / perEuro;
      // What no other instrument explains: a sale beyond what they bring in, a purchase beyond what they take out.
      const explained = amount < 0 ? Math.max(0, others) : Math.max(0, -others);
      return { own, amount, spare: Math.sign(amount) * Math.max(0, Math.abs(amount) - explained) };
    });
    const bought = spare.reduce((sum, leaf) => sum + Math.max(0, leaf.spare), 0);
    const sold = spare.reduce((sum, leaf) => sum + Math.max(0, -leaf.spare), 0);
    const common = Math.min(bought, sold);
    if (common <= 0) continue;
    for (const leaf of spare) {
      if (leaf.spare === 0) continue;
      const cut = (common * Math.abs(leaf.spare)) / (leaf.spare > 0 ? bought : sold);
      for (const i of leaf.own) netted[i] *= 1 - cut / Math.abs(leaf.amount);
    }
  }
  return netted;
}

/**
 * The sub-categories' rule, read on the plan as it came out: what a class buys goes where a sub-category is under
 * its weight, what it sells comes from one above it. The solve sizes that split on the class's NET move
 * (`subCategoryRows`), and each sub-category is then free between the split and its weight; when the leverage
 * sells the class's 2× while the class buys (or buys it while the class sells), the plain instruments move MORE
 * than the net and the room is on the wrong side — 6.000 € bought back into «World», 7.000 over its weight after
 * the 2× left it, with «EM» 7.000 short (review of 2026-12-08). Among the instruments of one class and one
 * exposure per euro — the same euros, the same class, the same leverage — the orders that take a sub-category
 * further from its weight move to one of the same side that it brings closer, as far as it has room and the
 * bounds allow. Nothing is netted and no order changes side.
 */
function steerToWeights(
  instruments: InstrumentExposure[],
  x: number[],
  { bySubCategory, currentNotionalByAssetClass, lowerBounds, upperBounds }: Pick<SolveParams, 'bySubCategory' | 'currentNotionalByAssetClass' | 'lowerBounds' | 'upperBounds'>
): number[] {
  if (Object.keys(bySubCategory).length === 0) return x;
  const leafKeys = instruments.map((instrument) => singleLeafKey(instrument, bySubCategory));
  const leafOfKey = (key: string) => key.slice(0, key.lastIndexOf('|'));
  const perEuroOfKey = (key: string) => Number(key.slice(key.lastIndexOf('|') + 1));
  const groups = new Map<string, number[]>();
  instruments.forEach((_, i) => {
    const key = leafKeys[i];
    if (key === null) return;
    const group = `${leafOfKey(key).split(':')[0]}|${perEuroOfKey(key).toFixed(4)}`;
    groups.set(group, [...(groups.get(group) ?? []), i]);
  });

  const steered = [...x];
  for (const members of groups.values()) {
    const keys = [...new Set(members.map((i) => leafKeys[i]!))];
    const perEuro = perEuroOfKey(keys[0]);
    const assetClass = leafOfKey(keys[0]).split(':')[0];
    const subs = targetedSubCategories(assetClass, bySubCategory);
    if (keys.length < 2 || !(perEuro > 0) || subs.length === 0) continue;
    const weights = subs.reduce((sum, [, data]) => sum + data.targetPercentage, 0);
    const classCurrent = currentNotionalByAssetClass[assetClass] ?? 0;
    const targetedCurrent = subs.reduce((sum, [, data]) => sum + data.currentValue, 0);

    for (const side of [1, -1]) {
      const classAfter = classCurrent + instruments.reduce((sum, instrument, j) => sum + steered[j] * (instrument.exposurePerEuro[assetClass as AssetClass] ?? 0), 0);
      // Each leaf of the group: how far above its weight the plan leaves it, in euros of these instruments.
      const leaves = keys.map((key) => {
        const leaf = leafOfKey(key);
        const targeted = bySubCategory[leaf]?.targetPercentage > 0;
        const current = targeted ? bySubCategory[leaf].currentValue : Math.max(0, classCurrent - targetedCurrent);
        const full = targeted ? (classAfter * bySubCategory[leaf].targetPercentage) / weights : 0;
        const after = current + instruments.reduce((sum, instrument, j) => sum + steered[j] * (leafExposure(instrument, bySubCategory).get(leaf) ?? 0), 0);
        const own = members.filter((i) => leafKeys[i] === key);
        const onSide = own.filter((i) => side * steered[i] > 0);
        return { own, onSide, above: (after - full) / perEuro, amount: onSide.reduce((sum, i) => sum + side * steered[i], 0) };
      });
      // Givers: bought while above the weight, sold while below it. Takers: the leaves the same orders bring closer,
      // through the members with no order on the other side, as far as their bounds go.
      const givers = leaves.map((leaf) => Math.min(leaf.amount, Math.max(0, side * leaf.above)));
      const takers = leaves.map((leaf, index) => {
        if (givers[index] > 0) return { room: 0, into: [] as number[], headroom: [] as number[] };
        const into = leaf.own.filter((i) => side * steered[i] >= 0);
        const headroom = into.map((i) => Math.max(0, side > 0 ? upperBounds[i] - steered[i] : steered[i] - lowerBounds[i]));
        return { room: Math.min(Math.max(0, -side * leaf.above), headroom.reduce((sum, value) => sum + value, 0)), into, headroom };
      });
      const give = givers.reduce((sum, value) => sum + value, 0);
      const take = takers.reduce((sum, taker) => sum + taker.room, 0);
      const moved = Math.min(give, take);
      if (moved < 0.5) continue;

      leaves.forEach((leaf, index) => {
        const cut = (moved * givers[index]) / give;
        if (cut > 0) for (const i of leaf.onSide) steered[i] -= (cut * steered[i]) / leaf.amount;
      });
      takers.forEach((taker) => {
        let left = (moved * taker.room) / take;
        if (!(left > 0)) return;
        // By the orders already there, else by what each holds, else in equal parts — never past a member's bound.
        const ordered = taker.into.map((i) => side * steered[i]);
        const heldValue = taker.into.map((i) => instruments[i].marketValue);
        const basis = ordered.some((value) => value > 0) ? ordered : heldValue.some((value) => value > 0) ? heldValue : taker.into.map(() => 1);
        const room = [...taker.headroom];
        for (let pass = 0; pass < taker.into.length && left > 1e-9; pass++) {
          const open = taker.into.map((_, k) => (room[k] > 1e-9 ? Math.max(basis[k], 0) : 0));
          const total = open.reduce((sum, value) => sum + value, 0);
          const shares = total > 0 ? open.map((value) => value / total) : room.map((value) => (value > 1e-9 ? 1 : 0)).map((value, _, all) => value / Math.max(1, all.reduce((sum: number, one) => sum + one, 0)));
          let placed = 0;
          taker.into.forEach((i, k) => {
            const amount = Math.min(room[k], left * shares[k]);
            steered[i] += side * amount;
            room[k] -= amount;
            placed += amount;
          });
          left -= placed;
          if (placed < 1e-9) break;
        }
      });
    }
  }
  return steered;
}

function buildPlanResult(
  x: number[],
  { instruments, currentNotionalByAssetClass, currentNotionalTotal, currentMarketTotal, budget }: SolveParams,
  /** Euros the orders take from the liquidity held (negative: leave in it) — the `cash` class moves by them. */
  liquidityUsed = 0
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

  if (liquidityUsed !== 0) {
    resultingNotionalByAssetClass.cash = (resultingNotionalByAssetClass.cash ?? 0) - liquidityUsed;
    notionalDelta -= liquidityUsed;
  }
  const resultingMarketTotal = currentMarketTotal + budget;
  const resultingNotionalTotal = currentNotionalTotal + notionalDelta;

  return {
    trades: trades.sort((a, b) => Math.abs(b.amount) - Math.abs(a.amount)),
    resultingNotionalByAssetClass,
    resultingMarketTotal,
    resultingLeverageRatio: resultingMarketTotal > 0 ? resultingNotionalTotal / resultingMarketTotal : 1,
  };
}

/**
 * `solve` with the plain instruments of one leaf — one row the TARGETS weigh (a sub-category with a weight, a
 * class they do not divide, or everything a divided class leaves without one: never the label the asset carries,
 * review of 2026-12-07) and the same exposure per euro — as ONE decision, then shared by what each holds: the class plan's rule («in proporzione a quanto detieni»).
 * Left to itself the solver starts every candidate at the same amount and identical candidates never part, so
 * a 1.000 € position would buy, or sell, as much as a 40.000 € one beside it. A fund of several classes is its
 * own decision.
 */
function solveByValue(params: SolveParams): number[] {
  const { instruments, lowerBounds, upperBounds, bySubCategory } = params;
  const groups = new Map<string, number[]>();
  instruments.forEach((instrument, i) => {
    const key = singleLeafKey(instrument, bySubCategory) ?? `#${i}`;
    groups.set(key, [...(groups.get(key) ?? []), i]);
  });
  const members = [...groups.values()];
  const valueOf = (group: number[]) => group.reduce((sum, i) => sum + instruments[i].marketValue, 0);
  const x = solve({
    ...params,
    instruments: members.map((group) => ({ ...instruments[group[0]], marketValue: valueOf(group) })),
    // What a group may sell is what its members hold together; what it may buy is one member's ceiling (the
    // amount, or the whole portfolio), never as many times as it has members.
    lowerBounds: members.map((group) => group.reduce((sum, i) => sum + lowerBounds[i], 0)),
    upperBounds: members.map((group) => Math.max(...group.map((i) => upperBounds[i]))),
  });
  const out: number[] = new Array(instruments.length).fill(0);
  members.forEach((group, g) => {
    const value = valueOf(group);
    for (const i of group) out[i] = x[g] * (value > 0 ? instruments[i].marketValue / value : 1 / group.length);
  });
  return out;
}

/** An order under this share of the plan's largest is the solver's residue, not an order (owner, 2026-12-07). */
export const DUST_ORDER_SHARE = 0.005;

/**
 * The plan without its residue. The solve stops near its optimum, never on it: beside an order of 4.738 € the
 * demo's Piano read «vendi 7 € di IWMO.MI … 1 € di AIGA.MI». An amount under `DUST_ORDER_SHARE` of the largest
 * (and under 50 cents, always) goes; the euros it carried join an order of the same exposure (`groupOf`: no
 * class then moves by what was dropped), else the largest order of their own side — or, when that sale would
 * pass what is held (`lowerBounds`), come off the largest order of the other — so the plan still sums to its
 * budget. With no order able to take them (a withdrawal of everything: each sale at its bound, nothing bought)
 * the amounts stay orders: the plan never loses euros (review of 2026-12-07).
 */
export function settleDustTrades(x: number[], lowerBounds: number[], groupOf?: (index: number) => string): number[] {
  const largest = x.reduce((max, amount) => Math.max(max, Math.abs(amount)), 0);
  const floor = Math.max(0.5, largest * DUST_ORDER_SHARE);
  const kept = x.map((amount) => (Math.abs(amount) < floor ? 0 : amount));
  const dropped = x.map((_, i) => i).filter((i) => kept[i] === 0 && x[i] !== 0);
  if (dropped.length === 0) return kept;
  const bySize = kept.map((_, i) => i).filter((i) => kept[i] !== 0).sort((a, b) => Math.abs(kept[b]) - Math.abs(kept[a]));
  const takes = (i: number, amount: number) => Math.sign(kept[i] + amount) === Math.sign(kept[i]) && kept[i] + amount >= lowerBounds[i];
  const sameSide = (i: number, amount: number) => Math.sign(kept[i]) === Math.sign(amount) && takes(i, amount);
  const left: number[] = [];
  for (const i of dropped) {
    const twins = groupOf ? bySize.filter((j) => groupOf(j) === groupOf(i)) : [];
    const twin = twins.find((j) => sameSide(j, x[i])) ?? twins.find((j) => takes(j, x[i]));
    if (twin === undefined) left.push(i);
    else kept[twin] += x[i];
  }
  const dust = left.reduce((sum, i) => sum + x[i], 0);
  if (dust === 0) return kept;
  const taker = bySize.find((i) => sameSide(i, dust)) ?? bySize.find((i) => takes(i, dust));
  if (taker !== undefined) kept[taker] += dust;
  else for (const i of left) kept[i] = x[i];
  return kept;
}

/** One exposure per euro, class by class: two instruments of the same signature move the classes alike. */
function exposureSignature(instrument: InstrumentExposure): string {
  return Object.entries(instrument.exposurePerEuro)
    .filter(([, perEuro]) => (perEuro ?? 0) !== 0)
    .map(([assetClass, perEuro]) => `${assetClass}:${(perEuro ?? 0).toFixed(4)}`)
    .sort()
    .join('|');
}

/** Solve, net, drop the residue and read back; with no candidate or no money to move, the portfolio as it is. */
function planTrades(params: SolveParams): LeverageAwarePlan {
  const { instruments } = params;
  const x =
    instruments.length > 0
      ? settleDustTrades(
          steerToWeights(instruments, netOpposingTrades(instruments, params.byValue ? solveByValue(params) : solve(params), params.bySubCategory), params),
          params.lowerBounds,
          (i) => exposureSignature(instruments[i])
        )
      : [];
  if (instruments.length === 0) return buildPlanResult(x, { ...params, budget: 0 });
  if (!params.outsideCash) return buildPlanResult(x, params);
  // With no budget, what the orders cost is their own sum. A rebalance is a trade at constant capital, and the
  // plan is read as one: the money no sale pays for comes from the liquidity the allocation holds ABOVE ITS TARGET
  // (the `cash` class — the solve's leverage row measures the same thing: borrowed exposure on today's capital),
  // the money a sale frees with nothing to buy stays in it, and the class moves by it. Beyond that the money can
  // only come from outside: it raises the capital, and every figure is read on that. Two reviews of 2026-12-08
  // shaped this: read as liquidity whatever was held, the plan printed 1,14× over 285.000 € of purchases on 8.000
  // of cash; read as new money always, the leverage sat on a larger capital than the classes' percentages beside it.
  const net = x.reduce((sum, amount) => sum + (Math.abs(amount) < 0.5 ? 0 : amount), 0);
  // What the orders themselves put into the cash class, or take from it (an account is an instrument like the
  // others). Money the plan ADDS to an account (`accountOrders`, below) cannot come from the account: unpaid, it
  // is new money first.
  const cashOrders = instruments.reduce((sum, instrument, i) => sum + (Math.abs(x[i]) < 0.5 ? 0 : x[i] * (instrument.exposurePerEuro.cash ?? 0)), 0);
  // Nor does a liquidity the class plan is ADDING to pay for anything: the class would end under where it started
  // (3.000 € deposited as new money and 5.000 € drawn from the same account — third review of 2026-12-08). In line
  // above its target, it pays first — down to the target (`cashTarget`, below).
  // The liquidity that pays is the one in the accounts the orders reach (fourth review, same day): a frozen account
  // counts in the class and is not the plan's to draw — nor did the class plan's move on it ever arrive here, its
  // class having no candidate.
  const spendable = instruments.reduce((sum, instrument) => sum + (isAccount(instrument) ? instrument.marketValue : 0), 0);
  // What the orders take from the accounts is the ACCOUNTS' orders, not the class's: the cash leg of a fund is cash
  // of the class and no money to draw (fifth review, same day — bought beside an account sold whole it gave the
  // account back, sold it shrank an account no order touched). The class keeps its own ceiling: net of a loan it
  // holds less than its accounts.
  const accountOrders = instruments.reduce((sum, instrument, i) => sum + (isAccount(instrument) && Math.abs(x[i]) >= 0.5 ? x[i] : 0), 0);
  // And it pays down to its target, never under it (the owner on the guided tour, same day: a fixed reserve of
  // 15.000 €, the account sold down to it by the class plan, and «usando 2918 € della tua liquidità» beside a row
  // that left the reserve whole). The target is the class's, on today's capital — the one the class plan measured.
  const cashTarget = ((params.targetPercentageByAssetClass.cash ?? 0) / 100) * params.currentMarketTotal;
  const held =
    (params.classMoves?.cash ?? 0) > 0
      ? 0
      : Math.max(0, Math.min((params.currentNotionalByAssetClass.cash ?? 0) + cashOrders - cashTarget, spendable + Math.min(0, accountOrders)));
  const liquidityUsed = net > 0 ? Math.min(Math.max(0, net - Math.max(0, accountOrders)), held) : net;
  // Under half a euro it is the solve's residue, as for an order.
  const newMoney = net > 0 && net - liquidityUsed >= 0.5 ? net - liquidityUsed : 0;
  return { ...buildPlanResult(x, { ...params, budget: newMoney }, liquidityUsed), liquidityUsed, liquidityAvailable: held, newMoney };
}

/** An instrument that is liquidity and nothing else: a euro of it is a euro of the `cash` class. */
function isAccount(instrument: InstrumentExposure): boolean {
  return (instrument.exposurePerEuro.cash ?? 0) > 0 && Object.entries(instrument.exposurePerEuro).every(([assetClass, perEuro]) => assetClass === 'cash' || !perEuro);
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
  bySubCategory: SubCategoryTargets = {},
  options: WholeInstrumentOptions = {}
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
    byValue: options.byValue,
  });
}

/**
 * Ribilancia: trade among the candidates toward the notional target. Mirrors `buildRebalancePlan`
 * (allocationUtils.ts) but instrument-aware. Sells are bounded by each instrument's current market value (no
 * shorting). With no option it is a trade at zero net cash toward the exact percentages; the page always hands it
 * the class plan's moves (`options.classMoves`), which decide how much and which way.
 */
export function planInstrumentRebalance(
  assets: Asset[],
  currentNotionalByAssetClass: Record<string, number>,
  currentNotionalTotal: number,
  currentMarketTotal: number,
  targetPercentageByAssetClass: Record<string, number>,
  targetLeverageRatio?: number,
  bySubCategory: SubCategoryTargets = {},
  options: WholeInstrumentOptions = {}
): LeverageAwarePlan {
  const instruments = selectCandidates(assets, targetPercentageByAssetClass, bySubCategory);
  // Of the class plan's moves, the ones a candidate can carry: a move no instrument reaches (a class held in
  // accounts only) is not money to place, and what the others leave unmatched is the budget — a purchase no sale
  // pays for, as on the class plan.
  const classMoves = options.classMoves
    ? Object.fromEntries(
        Object.entries(options.classMoves).filter(([assetClass]) => instruments.some((inst) => (inst.exposurePerEuro[assetClass as AssetClass] ?? 0) > 0))
      )
    : undefined;
  const moved = classMoves ? Object.values(classMoves).reduce((sum, move) => sum + move, 0) : 0;
  // With leverage the moves are exposure, not cash: no budget (`WholeInstrumentOptions.outsideCash`).
  const outsideCash = options.outsideCash === true && classMoves !== undefined;
  const budget = outsideCash ? 0 : moved;
  const params: SolveParams = {
    instruments,
    currentNotionalByAssetClass,
    currentNotionalTotal,
    currentMarketTotal,
    targetPercentageByAssetClass,
    budget,
    lowerBounds: instruments.map((inst) => -inst.marketValue),
    upperBounds: instruments.map(() => currentMarketTotal + Math.max(0, moved)),
    targetLeverageRatio,
    bySubCategory,
    ...options,
    classMoves,
    outsideCash,
  };
  let plan = planTrades(params);
  if (!classMoves) return plan;

  // The class plan also decides WHICH WAY (review of 2026-12-07). Its moves enter the solve as points to reach,
  // and a fund that is the only way to a class the plan buys AND to one it sells was bought, or sold, as a
  // trade-off: the class the plan sells grew. A class that ends on the wrong side of where it is closes that side
  // of the instruments that took it there (no more purchases of them, or no more sales), and the plan is solved
  // again — with the budget brought back to what the instruments left can carry. The side closes for every
  // instrument of the same exposure (second review, same day): `byValue` trades the plain funds of one leaf as ONE
  // decision and the dust rule folds a small one's share into the large one, so read back only the large one had
  // traded, and its twin kept the group open. A pass that closes nothing new ends the loop; a fund alone in both
  // classes stays where it is and the plan says so.
  const lowerBounds = [...params.lowerBounds];
  const upperBounds = [...params.upperBounds];
  const signatures = instruments.map(exposureSignature);
  for (let pass = 0; pass < instruments.length * 2; pass++) {
    const amountOf = new Map(plan.trades.map((trade) => [trade.assetId, trade.amount]));
    const x = instruments.map((inst) => amountOf.get(inst.assetId) ?? 0);
    const tolerance = Math.max(0.5, DUST_ORDER_SHARE * x.reduce((max, amount) => Math.max(max, Math.abs(amount)), 0));
    let closed = false;
    for (const [assetClass, move] of Object.entries(classMoves)) {
      if (move === 0) continue;
      const perEuro = instruments.map((inst) => inst.exposurePerEuro[assetClass as AssetClass] ?? 0);
      const wrongWay = -Math.sign(move) * dot(perEuro, x);
      if (wrongWay <= tolerance) continue;
      instruments.forEach((_, i) => {
        if (perEuro[i] <= 0 || Math.sign(x[i]) !== -Math.sign(move)) return;
        signatures.forEach((signature, twin) => {
          if (signature !== signatures[i]) return;
          const bounds = move < 0 ? upperBounds : lowerBounds;
          if (bounds[twin] === 0) return;
          bounds[twin] = 0;
          closed = true;
        });
      });
    }
    if (!closed) break;
    const lowest = lowerBounds.reduce((sum, bound) => sum + bound, 0);
    const highest = upperBounds.reduce((sum, bound) => sum + bound, 0);
    plan = planTrades({ ...params, lowerBounds, upperBounds, budget: Math.min(Math.max(budget, lowest), highest) });
  }
  // A held fund the loop closed a side of, and that ends with no order: the plan names it, with the class to buy
  // and the class to sell that hold it still, so that an empty plan — or a class left off its target — has its
  // reason (2026-12-08). One side is enough: with the purchase closed the solver has no reason left to sell it.
  const traded = new Set(plan.trades.map((trade) => trade.assetId));
  const heldBack: HeldBackInstrument[] = instruments.flatMap((inst, i) => {
    const closed = lowerBounds[i] !== params.lowerBounds[i] || upperBounds[i] !== params.upperBounds[i];
    if (!closed || !(inst.marketValue > 0) || traded.has(inst.assetId)) return [];
    const entered = Object.entries(classMoves).filter(([assetClass]) => (inst.exposurePerEuro[assetClass as AssetClass] ?? 0) > 0);
    const toBuy = entered.filter(([, move]) => move > 0).map(([assetClass]) => assetClass);
    const toSell = entered.filter(([, move]) => move < 0).map(([assetClass]) => assetClass);
    if (toBuy.length === 0 || toSell.length === 0) return [];
    return [{ assetId: inst.assetId, ticker: inst.ticker, displayTicker: inst.displayTicker, name: inst.name, toBuy, toSell }];
  });
  return heldBack.length > 0 ? { ...plan, heldBack } : plan;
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
  bySubCategory: SubCategoryTargets = {},
  options: WholeInstrumentOptions = {}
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
    byValue: options.byValue,
  });
}
