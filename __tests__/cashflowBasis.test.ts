import { describe, expect, it } from 'vitest';
import { describeCashflowBasis, describeFewMonths } from '@/lib/utils/cashflowBasis';

const months = (count: number) => ({ wholeYear: null, months: count });

describe('describeCashflowBasis', () => {
  it('names the whole year, or the months behind the figure and whether they were scaled', () => {
    expect(describeCashflowBasis({ wholeYear: 2025, months: 12 })).toBe('cashflow 2025');
    expect([1, 3, 11, 12].map((count) => describeCashflowBasis(months(count)))).toEqual([
      'cashflow di 1 mese, annualizzato',
      'cashflow di 3 mesi, annualizzato',
      'cashflow di 11 mesi, annualizzato',
      'cashflow di 12 mesi',
    ]);
    expect(describeCashflowBasis(months(0))).toBeNull();
  });
});

describe('describeFewMonths', () => {
  it('says what a one-off weighs up to the third month, then nothing', () => {
    expect(describeFewMonths(months(1))).toBe("Stima su 1 mese: una spesa o un'entrata una tantum pesa 12 volte.");
    expect(describeFewMonths(months(3))).toBe("Stima su 3 mesi: una spesa o un'entrata una tantum pesa 4 volte.");
    expect([0, 4, 12].map((count) => describeFewMonths(months(count)))).toEqual([null, null, null]);
    expect(describeFewMonths({ wholeYear: 2025, months: 12 })).toBeNull();
  });
});
