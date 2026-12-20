/**
 * Tests for lib/utils/marketEffect.ts — the market effect of a traded instrument, and the money
 * the trades put in: a fee counts there only while no spending row carries it (2026-11-12).
 */
import { describe, expect, it } from 'vitest';

import { tradeAwarePriceEffect, tradeMoneyIn } from '@/lib/utils/marketEffect';
import { withSplitFactors } from '@/lib/utils/assetTransactionUtils';
import type { AssetTransaction } from '@/types/assetTransactions';

const DAY = new Date(2026, 7, 5, 12);
const buy = (overrides: Partial<AssetTransaction> = {}): AssetTransaction => ({
  id: 't1', userId: 'u', assetId: 'etf', type: 'buy', date: DAY, quantity: 2, pricePerUnit: 100, priceEur: 100,
  fees: 5, createdAt: DAY, updatedAt: DAY, ...overrides,
}) as AssetTransaction;

describe('tradeMoneyIn', () => {
  it('counts a fee only while no spending row carries it', () => {
    expect(tradeMoneyIn([buy({ feeExpenseId: 'fee-1' })])).toBe(200);
    expect(tradeMoneyIn([buy()])).toBe(205);
    expect(tradeMoneyIn([buy({ type: 'sell', feeExpenseId: 'fee-1' })])).toBe(-200);
    expect(tradeMoneyIn([buy({ type: 'sell' })])).toBe(-195);
    expect(tradeMoneyIn([buy({ isBaseline: true })])).toBe(0);
  });
});

describe('tradeAwarePriceEffect', () => {
  it('reads a buy of 2 at 100 worth 200 as no market with its fee row, −5 without', () => {
    const current = { quantity: 2, totalValue: 200 };
    expect(tradeAwarePriceEffect(undefined, current, [buy({ feeExpenseId: 'fee-1' })])).toBeCloseTo(0, 9);
    expect(tradeAwarePriceEffect(undefined, current, [buy()])).toBeCloseTo(-5, 9);
  });
});

describe('a split', () => {
  const on = (day: number) => ({ date: new Date(2026, 7, day, 12), createdAt: new Date(2026, 7, day, 12) });
  const at = (type: AssetTransaction['type'], day: number, quantity: number, price: number, extra: Partial<AssetTransaction> = {}) =>
    buy({ id: `${type}-${day}`, type, quantity, pricePerUnit: price, priceEur: price, fees: undefined, ...on(day), ...extra });
  const held = at('buy', 1, 720, 50);
  const before = { quantity: 720, totalValue: 72000 };
  /** The market of August after the 1st, the position of the 1st already in the ledger. */
  const market = (quantity: number, totalValue: number, trades: AssetTransaction[]) =>
    tradeAwarePriceEffect(before, { quantity, totalValue }, withSplitFactors([held, ...trades]).slice(1));
  const split = at('adjustment', 10, 1440, 25);

  it('is told from a correction by the cost it leaves where it was', () => {
    const factorOf = (...trades: AssetTransaction[]) => withSplitFactors([held, ...trades]).at(-1)!.split?.factor;
    expect(factorOf(split)).toBe(2);
    expect(factorOf(at('adjustment', 10, 360, 100))).toBe(0.5); // a reverse split, 1 for 2
    expect(factorOf(at('adjustment', 10, 2160, 16.67))).toBe(3); // a PMC typed to the cent
    expect(factorOf(at('adjustment', 10, 1440, 50))).toBeUndefined(); // more units at the same PMC
    expect(factorOf(at('adjustment', 10, 730, 49.32))).toBeUndefined(); // a count put right
    expect(factorOf(at('sell', 5, 720, 60), at('adjustment', 10, 10, 50))).toBeUndefined(); // nothing to split
    expect(withSplitFactors([split])[0].split).toBeUndefined();
    // Half sold before it: the cost left is half.
    expect(factorOf(at('sell', 5, 360, 60), at('adjustment', 10, 720, 25))).toBe(2);
    // Each instrument on its own position.
    expect(factorOf(at('buy', 5, 100, 10, { assetId: 'other' }), split)).toBe(2);
  });

  it('is told through the cents of a small PMC and the fraction a reverse split pays in cash', () => {
    const factorOf = (bought: [number, number], typed: [number, number]) =>
      withSplitFactors([at('buy', 1, ...bought), at('adjustment', 10, ...typed)])[1].split?.factor;
    expect(factorOf([1000, 1.23], [10000, 0.12])).toBe(10);
    expect(factorOf([105, 5], [10, 50])).toBe(0.1); // half a new share paid in cash
    expect(factorOf([105, 5], [9, 50])).toBeUndefined(); // a whole share and more is missing
    expect(factorOf([100, 5], [33, 14])).toBeUndefined(); // a PMC that no 1 for 3 leaves
    expect(factorOf([1000, 0.02], [1200, 0.02])).toBeUndefined(); // the half cent alone would let it in
    expect(factorOf([10, 10], [9, 10])).toBeUndefined();
    expect(factorOf([720, 50], [2160, 16.7])).toBe(3); // typed to the tenth
    expect(factorOf([100, 10], [107, 9.35])).toBeUndefined(); // too small a step for a split
    expect(factorOf([100, 5], [110, 4.55])).toBeCloseTo(1.1, 9); // 4,545 rounded up
    // Under a cent the rounding is no excuse: the cost went from 200 € to 375 €, from 300 € to 360 €.
    expect(factorOf([10_000_000, 0.00002], [15_000_000, 0.000025])).toBeUndefined();
    expect(factorOf([10_000, 0.03], [15_000, 0.024])).toBeUndefined();
    expect(factorOf([0.9, 30_000], [0.1, 60_000])).toBeUndefined(); // no fraction is paid in cash on decimals
    // 420 € at 4 € become 400 € at 40 €: the 20 € of the half share are outside the ledger, not market.
    const trades = withSplitFactors([at('buy', 1, 105, 5), at('adjustment', 10, 10, 50)]).slice(1);
    expect(tradeAwarePriceEffect({ quantity: 105, totalValue: 420 }, { quantity: 10, totalValue: 400 }, trades)).toBeCloseTo(0, 9);
  });

  it('counts only between the two valuations whose units it changed', () => {
    const halved = { quantity: 1440, totalValue: 72000 };
    const named = withSplitFactors([held, split]).slice(1);
    // Typed, and not in the photo yet; or already in the photo before.
    expect(tradeAwarePriceEffect(before, before, named)).toBeNull();
    expect(tradeAwarePriceEffect(halved, halved, named)).toBeNull();
    // A purchase beside it is still read: 100 at 100 €, now 110 €.
    const bought = withSplitFactors([held, at('buy', 5, 100, 100), at('adjustment', 10, 1640, 28.05)]).slice(1);
    expect(bought[1].split?.factor).toBe(2);
    expect(tradeAwarePriceEffect(before, { quantity: 820, totalValue: 90200 }, bought)).toBeCloseTo(8200, 9);
  });

  it('is no market, whatever the price does after it', () => {
    expect(market(1440, 72000, [split])).toBeCloseTo(0, 9);
    expect(market(1440, 108000, [split])).toBeCloseTo(36000, 9);
    expect(market(1440, 61200, [split])).toBeCloseTo(-10800, 9);
  });

  it('multiplies the units held on its day, not the ones traded after', () => {
    expect(market(1640, 82000, [split, at('buy', 12, 200, 50)])).toBeCloseTo(0, 9);
    // 600 of the 720 sold at 100 €, then the 120 left become 240.
    expect(market(240, 12000, [at('sell', 5, 600, 100), at('adjustment', 10, 240, 25)])).toBeCloseTo(0, 9);
    // Sold out at 60 € after it: 14.400 € of gain, with no price left to read.
    expect(market(0, 0, [split, at('sell', 12, 1440, 60)])).toBeCloseTo(14400, 9);
    // Bought in the month, then split.
    const opened = withSplitFactors([at('buy', 3, 500, 100), at('adjustment', 10, 1000, 50)]);
    expect(tradeAwarePriceEffect(undefined, { quantity: 1000, totalValue: 50000 }, opened)).toBeCloseTo(0, 9);
  });

  it('leaves a correction to the caller, as an instrument with no trade', () => {
    expect(market(1080, 86400, [at('adjustment', 10, 1080, 50)])).toBeNull();
  });
});
