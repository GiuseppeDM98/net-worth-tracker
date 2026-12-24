/**
 * The mix a FIRE simulation runs on follows the FIRE capital: the home the setting keeps out carries no
 * weight in «immobili», and neither does its mortgage (owner, 2026-12-24). One function for Monte Carlo's
 * seed and the Calcolatore's fan; the last tests keep the two tabs on it.
 * Seen red on 2026-12-24 with the mix read from every asset, with each tab back on its own computation, and with
 * Monte Carlo's «Liquido» and tax profile back on the whole portfolio.
 */
import { readFileSync } from 'node:fs';
import { describe, it, expect, vi } from 'vitest';
import { leavesHomeOut, resolveFireMarketMix } from '@/lib/services/fireMarketMix';
import type { Asset } from '@/types/assets';

vi.mock('@/lib/firebase/config', () => ({ db: {}, auth: {} }));

/** No pension fund locked. */
const NONE: ReadonlySet<string> = new Set();
const NOW = new Date(2026, 5, 15, 12);

function makeAsset(overrides: Partial<Asset>): Asset {
  return {
    id: 'a',
    userId: 'u',
    ticker: '',
    name: 'Fondo Alfa',
    type: 'etf',
    assetClass: 'equity',
    currency: 'EUR',
    quantity: 1,
    currentPrice: 60_000,
    lastPriceUpdate: NOW,
    createdAt: NOW,
    updatedAt: NOW,
    ...overrides,
  };
}

const ETF = makeAsset({ id: 'etf' });
const BOND = makeAsset({ id: 'bond', type: 'bond', assetClass: 'bonds', currentPrice: 40_000 });
const HOME = makeAsset({ id: 'home', type: 'realestate', assetClass: 'realestate', currentPrice: 100_000, isPrimaryResidence: true });
const RENTAL = makeAsset({ id: 'rental', type: 'realestate', assetClass: 'realestate', currentPrice: 100_000 });

describe('resolveFireMarketMix', () => {
  it('should leave the home out of the mix when the setting keeps it out of the FIRE capital', () => {
    expect(resolveFireMarketMix([ETF, BOND, HOME], false, NONE)).toEqual({ equityPercentage: 60, bondsPercentage: 40, realEstatePercentage: 0, commoditiesPercentage: 0 });
  });

  it('should leave out the mortgage with the home it finances', () => {
    const mortgage = makeAsset({ id: 'mortgage', type: 'loan', assetClass: 'realestate', quantity: 30_000, currentPrice: 1, financedAssetId: 'home' });
    expect(resolveFireMarketMix([ETF, BOND, HOME, mortgage], false, NONE)).toMatchObject({ equityPercentage: 60, bondsPercentage: 40, realEstatePercentage: 0 });
  });

  it('should weigh the home when the setting keeps it in', () => {
    expect(resolveFireMarketMix([ETF, BOND, HOME], true, NONE)).toEqual({ equityPercentage: 30, bondsPercentage: 20, realEstatePercentage: 50, commoditiesPercentage: 0 });
  });

  it('should weigh a property that is not the home either way', () => {
    expect(resolveFireMarketMix([ETF, BOND, RENTAL], false, NONE)).toMatchObject({ equityPercentage: 30, bondsPercentage: 20, realEstatePercentage: 50 });
  });

  // Seen red on 2026-12-24 with the locked ids ignored: a capital all in bonds was simulated half in equity.
  it('should weigh a pension fund by its class, and leave it out while it is locked', () => {
    const fund = makeAsset({ id: 'fund', type: 'pensionFund', assetClass: 'equity', currentPrice: 40_000, isLiquid: false });
    expect(resolveFireMarketMix([BOND, fund], false, NONE)).toMatchObject({ equityPercentage: 50, bondsPercentage: 50 });
    expect(resolveFireMarketMix([BOND, fund], false, new Set(['fund']))).toMatchObject({ equityPercentage: 0, bondsPercentage: 100 });
  });

  it('should answer null when nothing but the home belongs to the four classes', () => {
    expect(resolveFireMarketMix([HOME], false, NONE)).toBeNull();
  });

  // Seen red on 2026-12-24 with the records counted instead of their value.
  it('should say a home is left out only while there is one, and the setting keeps it out', () => {
    expect(leavesHomeOut([ETF, HOME], false)).toBe(true);
    expect(leavesHomeOut([ETF, HOME], true)).toBe(false);
    expect(leavesHomeOut([ETF, { ...HOME, quantity: 0 }], false)).toBe(false);
    expect(leavesHomeOut([ETF, RENTAL], false)).toBe(false);
  });

  it.each(['MonteCarloTab', 'FireCalculatorTab'])('%s should read the mix from here alone', (tab) => {
    const source = readFileSync(`components/fire-simulations/${tab}.tsx`, 'utf8');
    expect(source).toContain('resolveFireMarketMix(assets, includePrimaryResidence, lockedFundIds(pensionLockState))');
    expect(source).not.toMatch(/deriveMonteCarloAllocation|calculateCurrentAllocation/);
  });

  it('Monte Carlo should read the capital, «Liquido» and the tax from the FIRE-eligible assets', () => {
    const source = readFileSync('components/fire-simulations/MonteCarloTab.tsx', 'utf8');
    expect(source).not.toMatch(/calculateTotalValue|calculateLiquidNetWorth/);
    expect(source).toContain('calculateLiquidFIRENetWorth(assets, includePrimaryResidence)');
    expect(source).toContain('resolvePortfolioTaxProfile(eligibleAssets.filter(');
  });
});
