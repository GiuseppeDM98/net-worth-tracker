/**
 * The reserve's refill (lib/utils/reserveRefill.ts): the one count of the «solo riserva» instalments
 * the plan of accumulation and the Consulente's operating plan share. Invented, round figures.
 */

import { describe, expect, it } from 'vitest';
import { refillReserve } from '@/lib/utils/reserveRefill';

describe('refillReserve', () => {
  it('counts no month when the cash is at its reserve', () => {
    expect(refillReserve(0, 500, 12, [])).toEqual({ refillMonths: 0, later: [] });
  });

  it('counts the months whose inflow still refills, the last one included even when it has change', () => {
    expect(refillReserve(1200, 500, 12, []).refillMonths).toBe(3);
    expect(refillReserve(1000, 500, 12, []).refillMonths).toBe(2);
  });

  it('lets a sale due at once refill before any inflow', () => {
    expect(refillReserve(1200, 500, 12, [{ offset: 0, eur: 1000 }]).refillMonths).toBe(1);
    expect(refillReserve(1200, 500, 12, [{ offset: 0, eur: 1200 }]).refillMonths).toBe(0);
  });

  it('lets a later sale refill before that month\'s inflow and keeps what it has left as its tranche', () => {
    const refill = refillReserve(2000, 500, 12, [{ offset: 2, eur: 3000 }]);
    // Months 1 and 2 refill 1.000; the sale of month 3 closes the other 1.000 and leaves 2.000.
    expect(refill).toEqual({ refillMonths: 2, later: [{ offset: 2, eur: 2000 }] });
  });

  it('never counts more months than the plan has', () => {
    expect(refillReserve(100_000, 500, 6, []).refillMonths).toBe(6);
  });
});
