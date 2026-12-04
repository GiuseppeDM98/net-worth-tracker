import { describe, expect, it } from 'vitest';
import { awaitsRedemption, redemptionPrefill } from '@/lib/utils/bondRedemption';
import type { Asset } from '@/types/assets';

const MATURITY = new Date(2032, 2, 4, 12);
const ON_THE_DAY = new Date(2032, 2, 4, 9);
const THE_DAY_BEFORE = new Date(2032, 2, 3, 20);

function bond(overrides: Partial<Asset> = {}, details: Partial<NonNullable<Asset['bondDetails']>> = {}): Asset {
  return {
    id: 'btp', name: 'BTP Prova 2032', type: 'bond', assetClass: 'bonds', isin: 'IT0000000001', currency: 'EUR', quantity: 5000, currentPrice: 1,
    bondDetails: { couponRate: 3, couponFrequency: 'semiannual', issueDate: new Date(2026, 2, 4, 12), maturityDate: MATURITY, nominalValue: 1, ...details },
    ...overrides,
  } as Asset;
}

describe('awaitsRedemption', () => {
  it('starts on the maturity day, while something is held', () => {
    expect(awaitsRedemption(bond(), THE_DAY_BEFORE)).toBe(false);
    expect(awaitsRedemption(bond(), ON_THE_DAY)).toBe(true);
    expect(awaitsRedemption(bond({ quantity: 0 }), ON_THE_DAY)).toBe(false);
  });
  it('is a bond’s only: the details survive a change of type', () => {
    expect(awaitsRedemption(bond({ type: 'etf' }), ON_THE_DAY)).toBe(false);
    expect(awaitsRedemption(bond({ bondDetails: undefined }), ON_THE_DAY)).toBe(false);
  });
});

describe('redemptionPrefill', () => {
  it('sells every unit at 100 on the maturity day, without the premium', () => {
    const prefill = redemptionPrefill(bond({}, { finalPremiumRate: 0.8 }), ON_THE_DAY)!;
    expect(prefill).toMatchObject({ type: 'sell', quantity: 5000, pricePerUnit: 100, date: MATURITY, note: 'Rimborso a scadenza' });
    expect(prefill).not.toHaveProperty('indexationCoefficient');
    expect(prefill.hint).toContain('premio finale sono nei Dividendi');
  });
  it('takes the nominal in euro for a bond with no ISIN, whose price is not a quote', () => {
    expect(redemptionPrefill(bond({ isin: undefined }, { nominalValue: 1000 }), ON_THE_DAY)?.pricePerUnit).toBe(1000);
  });
  it('asks a euro-indexed bond for the coefficient of the maturity day, never an older one', () => {
    const older = { inflationIndexation: 'euro' as const, indexationCoefficients: [{ date: new Date(2031, 8, 4, 12), coefficient: 1.2 }] };
    expect(redemptionPrefill(bond({}, older), ON_THE_DAY)?.indexationCoefficient).toBeNull();
    const announced = { ...older, indexationCoefficients: [...older.indexationCoefficients, { date: MATURITY, coefficient: 1.25 }] };
    expect(redemptionPrefill(bond({}, announced), ON_THE_DAY)?.indexationCoefficient).toBe(1.25);
  });
  it('proposes nothing before the maturity', () => {
    expect(redemptionPrefill(bond(), THE_DAY_BEFORE)).toBeUndefined();
  });
});
