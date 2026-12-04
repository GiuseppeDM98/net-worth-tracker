/**
 * The lot of a single bond (2026-11-23): the smallest nominal a bank trades and the step every
 * order moves by — 1.000 and 1.000 for a government bond, 100.000 and 1.000 for some corporate
 * ones. The ONE place that turns them into units and says which quantity can be traded: the plan's
 * pure layer, the Consulente's facts and the trade form read the same answer.
 */

import { effectiveBondNominal, isBondQuotedInPercent } from '@/lib/utils/bondPricing';
import { formatNumberIt } from '@/lib/utils/formatters';

/** The minimum lot of a bond that stores none: 1.000 of nominal, in the bond's currency. */
export const DEFAULT_BOND_MINIMUM_LOT = 1000;

/** The asset fields the rule reads. */
export interface BondLotFields {
  type: string;
  assetClass: string;
  isin?: string;
  bondDetails?: { nominalValue?: number; minimumLot?: number; lotStep?: number } | null;
}

const isPositive = (value: number | undefined): value is number => value !== undefined && !isNaN(value) && value > 0;

/** The minimum actually applied: the stored one when positive, else 1.000. */
export function effectiveBondMinimumLot(minimumLot: number | undefined): number {
  return isPositive(minimumLot) ? minimumLot : DEFAULT_BOND_MINIMUM_LOT;
}

/** The step actually applied: the stored one when positive, else the minimum lot itself. */
export function effectiveBondLotStep(lotStep: number | undefined, minimumLot: number | undefined): number {
  return isPositive(lotStep) ? lotStep : effectiveBondMinimumLot(minimumLot);
}

/**
 * Whether a lot binds this asset: a single bond whose UNIT has a known nominal — quoted in percent
 * (then one unit is `effectiveBondNominal` of nominal, 1 € by default) or storing its nominal. A bond
 * priced by hand in euro with no nominal counts in the user's own units: no lot.
 */
export function hasBondLot(asset: BondLotFields): boolean {
  if (asset.type !== 'bond') return false;
  return isBondQuotedInPercent(asset) || isPositive(asset.bondDetails?.nominalValue ?? undefined);
}

/** A lot in units and in nominal. */
export interface LotRule {
  /** The units a position holds at least, once it holds any. */
  minUnits: number;
  /** Every order moves a multiple of these. */
  stepUnits: number;
  minNominal: number;
  stepNominal: number;
}

/** The lot of an asset; null when none binds it. The minimum is a whole number of steps. */
export function lotRuleOf(asset: BondLotFields): LotRule | null {
  if (!hasBondLot(asset)) return null;
  const nominal = effectiveBondNominal(asset.bondDetails?.nominalValue ?? undefined);
  const minimumLot = asset.bondDetails?.minimumLot ?? undefined;
  const unitsOf = (amount: number) => Math.max(1, Math.ceil(amount / nominal - 1e-9));
  const stepUnits = unitsOf(effectiveBondLotStep(asset.bondDetails?.lotStep ?? undefined, minimumLot));
  const minUnits = Math.ceil(unitsOf(effectiveBondMinimumLot(minimumLot)) / stepUnits - 1e-9) * stepUnits;
  return { minUnits, stepUnits, minNominal: minUnits * nominal, stepNominal: stepUnits * nominal };
}

/**
 * The largest quantity not above `quantity` an order may BUY on top of `held` units: whole units
 * without a rule; with one, whole steps that leave the position at its minimum lot or above. 0 when
 * there is none.
 */
export function buyableUnits(quantity: number, rule: LotRule | null, held: number): number {
  if (!rule) return Math.max(0, Math.floor(quantity + 1e-9));
  const units = Math.floor(quantity / rule.stepUnits + 1e-9) * rule.stepUnits;
  return units > 0 && held + units + 1e-9 >= rule.minUnits ? units : 0;
}

/** The smallest order that may be bought on top of `held`: the steps still lacking to the minimum lot, else one step; 1 without a rule. */
export function nextOrderUnits(rule: LotRule | null, held: number): number {
  if (!rule) return 1;
  const lacking = rule.minUnits - held;
  return lacking > 1e-9 ? Math.ceil(lacking / rule.stepUnits - 1e-9) * rule.stepUnits : rule.stepUnits;
}

/**
 * The largest quantity not above `quantity` an order may SELL out of `held`: everything, or whole
 * steps that leave the minimum lot. 0 when there is none.
 */
export function sellableUnits(quantity: number, rule: LotRule, held: number): number {
  if (quantity + 1e-9 >= held) return held;
  const room = Math.floor((held - rule.minUnits) / rule.stepUnits + 1e-9) * rule.stepUnits;
  const units = Math.floor(quantity / rule.stepUnits + 1e-9) * rule.stepUnits;
  return Math.max(0, Math.min(units, room));
}

/** What a trade's quantity breaks: the step, or the minimum the position is left under. Null = nothing. */
export function lotProblemOf(type: 'buy' | 'sell', quantity: number, rule: LotRule, held: number): 'step' | 'minimum' | null {
  // Everything held (or more: the server's refusal, not this line's): the whole position goes, whatever it counts.
  if (type === 'sell' && quantity + 1e-9 >= held) return null;
  const steps = quantity / rule.stepUnits;
  if (Math.abs(steps - Math.round(steps)) > 1e-9) return 'step';
  const after = type === 'buy' ? held + quantity : held - quantity;
  return after + 1e-9 < rule.minUnits ? 'minimum' : null;
}

/** The lot warning of a trade being recorded: null when there is nothing to say. Never blocks the save. */
export function describeLotWarning(input: {
  type: 'buy' | 'sell' | 'adjustment';
  quantity: number | undefined;
  heldQuantity: number;
  rule: LotRule | null;
  currency: string;
}): string | null {
  const { type, quantity, heldQuantity, rule, currency } = input;
  if (type === 'adjustment' || !rule) return null;
  if (quantity === undefined || isNaN(quantity) || quantity <= 0) return null;
  const problem = lotProblemOf(type, quantity, rule, heldQuantity);
  if (!problem) return null;
  const nominal = (amount: number) => `${formatNumberIt(amount, 0)} ${currency} di nominale`;
  return problem === 'step'
    ? `La quantità non è un multiplo di ${nominal(rule.stepNominal)}: controlla l'estratto conto. Puoi salvare comunque.`
    : `Con questa operazione la posizione resta sotto il taglio minimo (${nominal(rule.minNominal)}): controlla l'estratto conto. Puoi salvare comunque.`;
}
