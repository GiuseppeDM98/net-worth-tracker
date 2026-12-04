/**
 * The lot of a single bond (lib/utils/bondLot.ts, 2026-11-23): the one rule the plan of accumulation, the
 * Consulente's facts and the trade form read. Invented round figures. Every block was seen red on 2026-12-03 with
 * the mutation its comment names.
 */
import { describe, expect, it } from 'vitest';
import {
  buyableUnits,
  describeLotWarning,
  effectiveBondLotStep,
  effectiveBondMinimumLot,
  lotRuleOf,
  nextOrderUnits,
  sellableUnits,
  type LotRule,
} from '@/lib/utils/bondLot';

const bond = (bondDetails?: { nominalValue?: number; minimumLot?: number; lotStep?: number }, isin: string | undefined = 'IT0000000001') => ({
  type: 'bond',
  assetClass: 'bonds',
  isin,
  bondDetails,
});
const rule = (minUnits: number, stepUnits: number): LotRule => ({ minUnits, stepUnits, minNominal: minUnits, stepNominal: stepUnits });
const GOVERNMENT = rule(1000, 1000);
const CORPORATE = rule(100000, 1000);

// Seen red with the units counted as floor(nominal / amount), and with the stored step ignored.
describe('lotRuleOf', () => {
  it('reads 1.000 and 1.000 on a bond with an ISIN and no details', () => {
    expect(lotRuleOf(bond())).toEqual({ minUnits: 1000, stepUnits: 1000, minNominal: 1000, stepNominal: 1000 });
  });

  it('counts the lot in units of the nominal the bond stores', () => {
    expect(lotRuleOf(bond({ nominalValue: 1000 }))).toEqual({ minUnits: 1, stepUnits: 1, minNominal: 1000, stepNominal: 1000 });
    expect(lotRuleOf(bond({ nominalValue: 100, minimumLot: 1000 }))).toEqual({ minUnits: 10, stepUnits: 10, minNominal: 1000, stepNominal: 1000 });
  });

  it('keeps a step smaller than the minimum', () => {
    expect(lotRuleOf(bond({ minimumLot: 100000, lotStep: 1000 }))).toEqual({ minUnits: 100000, stepUnits: 1000, minNominal: 100000, stepNominal: 1000 });
  });

  it('rounds up a minimum that is not a whole number of steps', () => {
    expect(lotRuleOf(bond({ minimumLot: 1000, lotStep: 300 }))).toEqual({ minUnits: 1200, stepUnits: 300, minNominal: 1200, stepNominal: 300 });
  });

  // Seen red with `hasBondLot` reading the type alone.
  it('binds nothing but a single bond whose unit has a known nominal', () => {
    expect(lotRuleOf({ type: 'etf', assetClass: 'bonds', isin: 'IE0000000001' })).toBeNull();
    expect(lotRuleOf({ type: 'stock', assetClass: 'equity' })).toBeNull();
    expect(lotRuleOf({ type: 'cash', assetClass: 'cash' })).toBeNull();
    expect(lotRuleOf({ type: 'bond', assetClass: 'bonds' })).toBeNull();
    // Priced by hand, but its unit's nominal is known: the lot binds.
    expect(lotRuleOf({ type: 'bond', assetClass: 'bonds', bondDetails: { nominalValue: 1000 } })?.minUnits).toBe(1);
  });
});

// Seen red with the stored minimum returned unguarded.
describe('the defaults of an absent or unusable lot', () => {
  it.each([0, NaN, undefined])('reads a minimum of %s as 1.000', (value) => {
    expect(effectiveBondMinimumLot(value)).toBe(1000);
  });

  it.each([0, NaN, undefined])('reads a step of %s as the minimum', (value) => {
    expect(effectiveBondLotStep(value, 5000)).toBe(5000);
    expect(effectiveBondLotStep(value, undefined)).toBe(1000);
  });
});

describe('the quantities an order may move', () => {
  // Seen red with the minimum-lot test dropped from `buyableUnits`.
  it('buys whole steps that reach the minimum lot', () => {
    expect(buyableUnits(7.9, null, 0)).toBe(7);
    expect(buyableUnits(2999, GOVERNMENT, 0)).toBe(2000);
    expect(buyableUnits(999, GOVERNMENT, 0)).toBe(0);
    expect(buyableUnits(99000, CORPORATE, 0)).toBe(0);
    expect(buyableUnits(120500, CORPORATE, 0)).toBe(120000);
    expect(buyableUnits(2500, CORPORATE, 100000)).toBe(2000);
  });

  it('names the smallest next order', () => {
    expect(nextOrderUnits(CORPORATE, 0)).toBe(100000);
    expect(nextOrderUnits(CORPORATE, 100000)).toBe(1000);
    expect(nextOrderUnits(null, 0)).toBe(1);
  });

  // Seen red with `room` dropped from `sellableUnits`.
  it('sells whole steps that leave the minimum lot, or everything', () => {
    expect(sellableUnits(2500, GOVERNMENT, 5000)).toBe(2000);
    expect(sellableUnits(800, GOVERNMENT, 5000)).toBe(0);
    expect(sellableUnits(5000, GOVERNMENT, 5000)).toBe(5000);
    expect(sellableUnits(80000, CORPORATE, 150000)).toBe(50000);
  });
});

// Seen red with the «everything held» line dropped, and with a sale's remainder computed as a purchase's.
// A four-digit nominal prints ungrouped, as the app's amounts (owner, 2026-12-03).
describe('describeLotWarning', () => {
  const warn = (type: 'buy' | 'sell' | 'adjustment', quantity: number | undefined, heldQuantity: number, lot: LotRule | null = GOVERNMENT) =>
    describeLotWarning({ type, quantity, heldQuantity, rule: lot, currency: 'EUR' });

  it('says a purchase that is no multiple of the step, with the currency', () => {
    expect(warn('buy', 1500, 0)).toBe(
      "La quantità non è un multiplo di 1000 EUR di nominale: controlla l'estratto conto. Puoi salvare comunque."
    );
    expect(warn('buy', 2000, 0)).toBeNull();
  });

  it('says a position left under the minimum lot', () => {
    const sentence = (lot: string) =>
      `Con questa operazione la posizione resta sotto il taglio minimo (${lot} EUR di nominale): controlla l'estratto conto. Puoi salvare comunque.`;
    expect(warn('buy', 50000, 0, CORPORATE)).toBe(sentence('100.000'));
    expect(warn('sell', 2000, 2500)).toBe(sentence('1000'));
  });

  it('says nothing when everything held is sold, whatever it counts', () => {
    expect(warn('sell', 1500, 1500)).toBeNull();
  });

  it('says nothing of an adjustment, an instrument with no lot, an empty quantity', () => {
    expect(warn('adjustment', 1500, 0)).toBeNull();
    expect(warn('buy', 1500, 0, null)).toBeNull();
    expect(warn('buy', undefined, 0)).toBeNull();
    expect(warn('buy', NaN, 0)).toBeNull();
  });
});
