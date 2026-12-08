/**
 * The legs of a composite fund as the asset form takes them: EXPOSURE per 100 € invested (2026-12-07).
 *
 * A fund that invests 90% in equities and 60% in bond futures is typed «90 Azioni + 60 Obbligazioni».
 * The document keeps the shape it always had — shares that sum 100 (`composition`) and one
 * `leverageRatio` — so `expandAssetExposure` and every reader of an asset are untouched: 60/40 × 1,5.
 * The form used to ask for that stored shape, which meant doing the division by hand.
 *
 * The shares are kept at four decimals: at two, 100 + 75 came back as 99,99 + 75,01.
 * Pure; the Consulente's `exposureToAssetFields` writes the same shape from a proposal's mix.
 */
import type { AssetComposition } from '@/types/assets';

const TOLERANCE = 0.01;
/** The «Leva» field's own ceiling. */
const MAX_TOTAL = 1000;
const round = (value: number, decimals: number) => Math.round(value * 10 ** decimals) / 10 ** decimals;

export type ExposureLegsResult =
  | { ok: true; composition: AssetComposition[]; leverageRatio?: number }
  /** `below`: under 100. `above`: over 100 where the type has no leverage, or past the ceiling. */
  | { ok: false; reason: 'below' | 'above'; total: number };

/**
 * What the document stores for the legs as typed.
 *
 * @param leverageAllowed - whether the asset's type has a leverage at all (an ETF; not a pension fund)
 */
export function exposureLegsToStored(legs: AssetComposition[], leverageAllowed: boolean): ExposureLegsResult {
  if (legs.length === 0) return { ok: true, composition: legs };
  const total = legs.reduce((sum, leg) => sum + leg.percentage, 0);
  if (Math.abs(total - 100) <= TOLERANCE) return { ok: true, composition: legs };
  if (total < 100) return { ok: false, reason: 'below', total };
  if (!leverageAllowed || total > MAX_TOTAL) return { ok: false, reason: 'above', total };

  const composition = legs.map((leg) => ({ ...leg, percentage: round((leg.percentage / total) * 100, 4) }));
  // What the rounding left goes on the first leg: the shares sum 100 exactly.
  const residue = round(100 - composition.reduce((sum, leg) => sum + leg.percentage, 0), 4);
  if (residue !== 0) composition[0].percentage = round(composition[0].percentage + residue, 4);
  return { ok: true, composition, leverageRatio: round(total / 100, 4) };
}

/** The legs as the form shows them: each stored share times the leverage. The same array when there is none. */
export function storedToExposureLegs(composition: AssetComposition[], leverageRatio: number | undefined): AssetComposition[] {
  if (!leverageRatio || leverageRatio <= 1) return composition;
  return composition.map((leg) => ({ ...leg, percentage: round(leg.percentage * leverageRatio, 2) }));
}
