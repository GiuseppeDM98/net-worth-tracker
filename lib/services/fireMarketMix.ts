/**
 * The mix a FIRE simulation draws its returns with: the four Monte Carlo classes over the FIRE-eligible
 * assets. The home the setting keeps out of the FIRE capital (and its mortgage) stays out of the mix too:
 * until 2026-12-24 a plan without the house was still simulated with the house's weight in «immobili».
 * A LOCKED pension fund is out of both too (owner, 2026-12-24). The mix is ONE for the whole run: the fund comes back
 * at its unlock as an inflow, and from there it moves with the rest.
 * ONE function for Monte Carlo's seed and the Calcolatore's fan. Null when the four classes hold nothing.
 */
import { calculateCurrentAllocation } from '@/lib/services/assetAllocationService';
import { calculateAssetValue, filterFireEligibleAssets } from '@/lib/services/assetService';
import { deriveMonteCarloAllocation, type MonteCarloAllocationPercentages } from '@/lib/utils/monteCarloParams';
import type { Asset } from '@/types/assets';

/** Whether the setting keeps a home out of the FIRE capital — by value: the record of a home sold (quantity 0) leaves nothing out. */
export function leavesHomeOut(assets: Asset[], includePrimaryResidence: boolean): boolean {
  const eligible = new Set(filterFireEligibleAssets(assets, includePrimaryResidence));
  return assets.some((asset) => !eligible.has(asset) && calculateAssetValue(asset) !== 0);
}

export function resolveFireMarketMix(assets: Asset[], includePrimaryResidence: boolean, lockedIds: ReadonlySet<string>): MonteCarloAllocationPercentages | null {
  const invested = filterFireEligibleAssets(assets, includePrimaryResidence).filter((asset) => !lockedIds.has(asset.id));
  return deriveMonteCarloAllocation(calculateCurrentAllocation(invested).byAssetClass);
}
