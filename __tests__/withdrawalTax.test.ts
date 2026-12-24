/**
 * Tests for lib/utils/withdrawalTax.ts — the one rule of the tax on withdrawals the FIRE
 * engines share: the gain share, the gross-up, the sale that consumes the basis in proportion,
 * and the portfolio's profile (cash and pension funds as basis, uncovered instruments declared).
 */

import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { Asset } from '@/types/assets';
import { DEFAULT_CAPITAL_GAINS_RATE, resolveGainShare, resolvePortfolioTaxProfile, resolveTaxMultiplier, resolveWithdrawalTax, withdrawGross } from '@/lib/utils/withdrawalTax';

function makeAsset(overrides: Partial<Asset> = {}): Asset {
  return {
    id: 'a1',
    userId: 'u1',
    ticker: 'AST',
    name: 'Asset',
    type: 'etf',
    assetClass: 'equity',
    currency: 'EUR',
    quantity: 10,
    currentPrice: 100,
    lastPriceUpdate: new Date(0),
    createdAt: new Date(0),
    updatedAt: new Date(0),
    ...overrides,
  };
}

const valueOf = (asset: Asset) => asset.quantity * asset.currentPrice;

describe('resolveGainShare and resolveTaxMultiplier', () => {
  it('reads the unrealised gain as a share of the capital, floored at a loss', () => {
    expect(resolveGainShare(1000, 600)).toBeCloseTo(0.4);
    expect(resolveGainShare(1000, 1200)).toBe(0);
    expect(resolveGainShare(0, 100)).toBe(0);
  });

  it('grosses a net euro up by the tax on its gain share', () => {
    // 40% gain at 26%: every euro withdrawn carries 10,4 cents of tax → 1 / 0,896.
    expect(resolveTaxMultiplier(0.4, 26)).toBeCloseTo(1 / 0.896);
    expect(resolveTaxMultiplier(0, 26)).toBe(1);
    expect(resolveTaxMultiplier(0.4, 0)).toBe(1);
  });
});

describe('withdrawGross', () => {
  it('sells more than the net, pays the difference as tax, and consumes the basis in proportion', () => {
    const sale = withdrawGross(100_000, 60_000, 10_000, 26);
    expect(sale.gross).toBeCloseTo(10_000 / 0.896);
    expect(sale.tax).toBeCloseTo(sale.gross - 10_000);
    // The sold share of the capital takes the same share of the basis: the gain share is unchanged.
    expect(sale.basisAfter).toBeCloseTo(60_000 * (1 - sale.gross / 100_000));
    expect(resolveGainShare(100_000 - sale.gross, sale.basisAfter)).toBeCloseTo(0.4);
  });

  it('is a plain withdrawal without a gain, and nothing at all for a zero need', () => {
    expect(withdrawGross(100_000, 100_000, 10_000, 26)).toEqual({ gross: 10_000, tax: 0, basisAfter: 90_000 });
    expect(withdrawGross(100_000, 60_000, 0, 26)).toEqual({ gross: 0, tax: 0, basisAfter: 60_000 });
  });
});

describe('resolvePortfolioTaxProfile', () => {
  it('sums the basis, weights the rate on the positive gains, and counts cash as basis', () => {
    const profile = resolvePortfolioTaxProfile(
      [
        makeAsset({ id: 'etf', quantity: 10, currentPrice: 100, averageCost: 60, taxRate: 26 }), // 1000, gain 400
        makeAsset({ id: 'btp', type: 'bond', assetClass: 'bonds', quantity: 10, currentPrice: 100, averageCost: 90, taxRate: 12.5 }), // 1000, gain 100
        makeAsset({ id: 'cash', type: 'cash', assetClass: 'cash', quantity: 500, currentPrice: 1 }), // 500, basis
      ],
      valueOf,
    );
    expect(profile).not.toBeNull();
    expect(profile?.basisToday).toBe(600 + 900 + 500);
    expect(profile?.coveredValue).toBe(2500);
    expect(profile?.uncoveredValue).toBe(0);
    // (400 × 26 + 100 × 12,5) / 500 = 23,3.
    expect(profile?.rate).toBeCloseTo(23.3);
  });

  it('stands the basis on the fiscal cost, purchase fees included', () => {
    const profile = resolvePortfolioTaxProfile(
      [makeAsset({ id: 'etf', quantity: 10, currentPrice: 100, averageCost: 60, averageCostEur: 60, fiscalAverageCostEur: 61, taxRate: 26 })],
      valueOf,
    );
    expect(profile?.basisToday).toBe(610); // 10 × 61, not 10 × 60
  });

  it('treats an instrument with no EUR cost basis as basis and declares it', () => {
    const profile = resolvePortfolioTaxProfile(
      [
        makeAsset({ id: 'etf', quantity: 10, currentPrice: 100, averageCost: 50 }),
        makeAsset({ id: 'usd', quantity: 10, currentPrice: 100, currency: 'USD', averageCost: 50 }), // no averageCostEur: uncovered
      ],
      valueOf,
    );
    expect(profile?.uncoveredCount).toBe(1);
    expect(profile?.uncoveredValue).toBe(1000);
    expect(profile?.basisToday).toBe(500 + 1000);
    // No rate on the one gaining instrument: the default.
    expect(profile?.rate).toBe(DEFAULT_CAPITAL_GAINS_RATE);
  });

  it('is null when no instrument carries a basis, and skips closed positions', () => {
    expect(resolvePortfolioTaxProfile([makeAsset({ id: 'usd', currency: 'USD', averageCost: 50 })], valueOf)).toBeNull();
    expect(resolvePortfolioTaxProfile([makeAsset({ id: 'cash', type: 'cash', assetClass: 'cash', quantity: 500, currentPrice: 1 })], valueOf)).toBeNull();
    const profile = resolvePortfolioTaxProfile([makeAsset({ id: 'sold', quantity: 0, averageCost: 50 }), makeAsset({ id: 'held', averageCost: 50 })], valueOf);
    expect(profile?.coveredValue).toBe(1000);
  });
});

// Seen red on 2026-12-24 with the profile's basis handed over as it is: 100.000 € of instruments bought at 80.000 € and a
// loan of 20.000 € read 0% of gain on 80.000 € of capital; and with the debts taken off the basis: 100% beside a loan of 90.000 €.
describe('resolveWithdrawalTax', () => {
  const ETF = makeAsset({ quantity: 1000, currentPrice: 100, averageCost: 80 });
  const loanOf = (amount: number) => makeAsset({ id: 'loan', type: 'loan', assetClass: 'cash', quantity: amount, currentPrice: 1 });
  const netOf = (asset: Asset) => (asset.type === 'loan' ? -1 : 1) * valueOf(asset);

  it("reads the instruments' gain share on a capital net of the debts, whatever the debt", () => {
    for (const debt of [0, 20_000, 90_000]) {
      const capital = 100_000 - debt;
      const tax = resolveWithdrawalTax(capital, resolvePortfolioTaxProfile([ETF, loanOf(debt)], netOf))!;
      expect(resolveGainShare(capital, tax.basisToday)).toBeCloseTo(0.2);
    }
  });

  it('is the basis itself without a debt, above the capital too when the portfolio is at a loss', () => {
    expect(resolveWithdrawalTax(100_000, resolvePortfolioTaxProfile([ETF], valueOf))!.basisToday).toBeCloseTo(80_000);
    const losing = makeAsset({ quantity: 1000, currentPrice: 100, averageCost: 125 });
    expect(resolveWithdrawalTax(100_000, resolvePortfolioTaxProfile([losing], valueOf))!.basisToday).toBeCloseTo(125_000);
  });

  it("gives an amount typed by hand the portfolio's own share of basis", () => {
    expect(resolveWithdrawalTax(500_000, resolvePortfolioTaxProfile([ETF], valueOf))!.basisToday).toBeCloseTo(400_000);
  });

  it('is absent without a profile, and zero on a capital the debts have eaten', () => {
    expect(resolveWithdrawalTax(80_000, null)).toBeUndefined();
    expect(resolveWithdrawalTax(-5_000, resolvePortfolioTaxProfile([ETF, loanOf(105_000)], netOf))!.basisToday).toBe(0);
  });

  it.each(['FireCalculatorTab', 'CoastFireTab', 'WhatIfAnalysisTab', 'MonteCarloTab'])('%s takes the basis from here alone', (tab) => {
    const source = readFileSync(`components/fire-simulations/${tab}.tsx`, 'utf8');
    expect(source).toContain('resolveWithdrawalTax(');
    expect(source).not.toMatch(/taxProfile\.basisToday/);
  });
});
