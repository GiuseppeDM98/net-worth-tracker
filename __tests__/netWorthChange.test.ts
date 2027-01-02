import { describe, expect, it } from 'vitest';
import { netWorthChangePct } from '@/lib/utils/cents';
import { describeMissingYearPct } from '@/lib/utils/costumePiece';

describe('netWorthChangePct', () => {
  it('should measure the change on a base above zero', () => {
    expect(netWorthChangePct(1000, 250)).toBe(25);
    expect(netWorthChangePct(1000, -250)).toBe(-25);
  });

  it('should measure nothing on a base at or below zero', () => {
    expect(netWorthChangePct(0, 5000)).toBeNull();
    expect(netWorthChangePct(-1000, 6000)).toBeNull();
  });

  // 0.1 + 0.2 − 0.3 is 5.5e-17: a snapshot that prints 0,00 €. Seen red on 2027-01-02 without the cents.
  it('should read a sum of floats that prints zero as a zero', () => {
    const almostZero = 0.1 + 0.2 - 0.3;
    expect(netWorthChangePct(almostZero, 5000)).toBeNull();
    expect(netWorthChangePct(0, almostZero)).toBe(0);
  });

  it('should answer 0 when nothing moved, whatever the base', () => {
    expect(netWorthChangePct(0, 0)).toBe(0);
    expect(netWorthChangePct(-1000, 0)).toBe(0);
  });
});

describe('describeMissingYearPct', () => {
  it('should tell a year with no snapshot from one that starts at zero or below', () => {
    expect(describeMissingYearPct(null, 5000)).toBe("nessuno snapshot da cui contare l'anno");
    expect(describeMissingYearPct({ value: 5000 }, 5000)).toBe("l'anno parte da 0 €");
    expect(describeMissingYearPct({ value: 6000 }, 5000)).toBe("l'anno parte da sotto zero");
  });
});
