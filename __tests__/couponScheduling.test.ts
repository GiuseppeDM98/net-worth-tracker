/**
 * couponScheduling.ts — the client upsert of a bond's next coupon.
 *
 * Pinned here: a zero-coupon bond (issue #340) saves its details but never POSTs a 0 € coupon,
 * while an ordinary bond still does. The pure math is couponUtils' (tested there); this suite only
 * proves the scheduler's gate and the payload it sends.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { BondDetails } from '@/types/assets';

const authenticatedFetch = vi.fn();
vi.mock('@/lib/utils/authFetch', () => ({ authenticatedFetch: (...args: unknown[]) => authenticatedFetch(...args) }));

import { scheduleCouponsForOpenedPosition, scheduleFinalPremium, scheduleNextCoupon } from '@/lib/services/couponScheduling';

const BASE_PARAMS = { assetId: 'asset-1', quantity: 5000, currency: 'EUR', taxRate: 12.5, userId: 'owner-1' };

describe('scheduleNextCoupon', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 8, 11, 12)); // 11/09/2026 noon
    authenticatedFetch.mockReset();
    authenticatedFetch.mockResolvedValue({ ok: true });
  });
  afterEach(() => vi.useRealTimers());

  it('does not materialise anything for a zero-coupon bond', async () => {
    const zeroCoupon: BondDetails = {
      couponRate: 0,
      couponFrequency: 'annual',
      issueDate: new Date(2026, 2, 1),
      maturityDate: new Date(2028, 2, 1),
    };
    const result = await scheduleNextCoupon({ ...BASE_PARAMS, bondDetails: zeroCoupon });
    expect(result).toEqual({ scheduled: false });
    expect(authenticatedFetch).not.toHaveBeenCalled();
  });

  it('posts the next coupon of an ordinary bond with a 1 € unit when the nominal is empty', async () => {
    const plain: BondDetails = {
      couponRate: 2.6,
      couponFrequency: 'quarterly',
      issueDate: new Date(2026, 2, 10),
      maturityDate: new Date(2032, 2, 10),
    };
    const result = await scheduleNextCoupon({ ...BASE_PARAMS, bondDetails: plain });
    expect(result.scheduled).toBe(true);
    expect(result.date).toEqual(new Date(2026, 11, 10));
    expect(authenticatedFetch).toHaveBeenCalledTimes(1);
    const body = JSON.parse(authenticatedFetch.mock.calls[0][1].body);
    // 2,6 % / 4 = 0,65 % of 1 € per unit → 32,50 € gross on 5.000 € nominal
    expect(body.dividendData.dividendPerShare).toBeCloseTo(0.0065, 10);
    expect(body.dividendData.grossAmount).toBeCloseTo(32.5, 8);
    expect(body.dividendData.isProvisional).toBe(false);
  });

  it('posts a BTP€i coupon as provisional at the latest known coefficient', async () => {
    const euro: BondDetails = {
      couponRate: 0.4,
      couponFrequency: 'semiannual',
      issueDate: new Date(2019, 10, 15),
      maturityDate: new Date(2030, 4, 15),
      inflationIndexation: 'euro',
      indexationCoefficients: [{ date: new Date(2026, 4, 15), coefficient: 1.25 }],
    };
    const result = await scheduleNextCoupon({ ...BASE_PARAMS, bondDetails: euro });
    expect(result.scheduled).toBe(true);
    expect(result.isProvisional).toBe(true);
    const body = JSON.parse(authenticatedFetch.mock.calls[0][1].body);
    expect(body.dividendData.dividendPerShare).toBeCloseTo(0.0025, 10);
    expect(body.dividendData.notes).toContain("all'ultimo coefficiente noto 1,25");
  });
});

// Nothing held, nothing owed (2026-11-23): the schedulers' quantity guard and the coupon at opening.
const PREMIUM_BOND: BondDetails = {
  couponRate: 3,
  couponFrequency: 'semiannual',
  issueDate: new Date(2026, 2, 10),
  maturityDate: new Date(2030, 2, 10),
  finalPremiumRate: 0.8,
};

describe('the quantity decides whether a coupon is owed', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 8, 11, 12));
    authenticatedFetch.mockReset();
    authenticatedFetch.mockResolvedValue({ ok: true });
  });
  afterEach(() => vi.useRealTimers());

  // Red when the quantity-0 guard is dropped.
  it('makes no request at quantity 0', async () => {
    const params = { ...BASE_PARAMS, quantity: 0, bondDetails: PREMIUM_BOND };
    expect(await scheduleNextCoupon(params)).toEqual({ scheduled: false });
    expect(await scheduleFinalPremium(params)).toBe(false);
    expect(authenticatedFetch).not.toHaveBeenCalled();
  });

  // Red when the premium takes the whole quantity, and when the POST is skipped at a count of 0 (2026-12-04).
  it('asks the premium on the entitled units, and a delete of the pending one when none is left', async () => {
    const premiumOn = (finalPremiumQuantity: number): BondDetails => ({ ...PREMIUM_BOND, finalPremiumRate: 1, finalPremiumQuantity });
    const params = { ...BASE_PARAMS, quantity: 1000 };
    const sent = (call: number) => JSON.parse(authenticatedFetch.mock.calls[call][1].body).dividendData;

    expect(await scheduleFinalPremium({ ...params, bondDetails: premiumOn(600) })).toBe(true);
    expect(sent(0)).toMatchObject({ dividendType: 'finalPremium', dividendPerShare: 0.01, quantity: 600, grossAmount: 6 });

    expect(await scheduleFinalPremium({ ...params, bondDetails: premiumOn(0) })).toBe(false);
    expect(authenticatedFetch).toHaveBeenCalledTimes(2);
    expect(sent(1)).toMatchObject({ dividendType: 'finalPremium', quantity: 0, grossAmount: 0, taxAmount: 0, netAmount: 0 });

    expect(await scheduleFinalPremium({ ...params, quantity: 0, bondDetails: premiumOn(600) })).toBe(false);
    expect(authenticatedFetch).toHaveBeenCalledTimes(2);
  });

  // Red when the `quantityBefore === 0` test is dropped.
  const bond = { id: 'asset-1', type: 'bond' as const, bondDetails: PREMIUM_BOND, currency: 'EUR', taxRate: 12.5 };
  const typesSent = () =>
    authenticatedFetch.mock.calls.map((call) => JSON.parse(call[1].body).dividendData as { dividendType: string; quantity: number });

  it('schedules the coupon and the premium when a bond opens from 0', async () => {
    await scheduleCouponsForOpenedPosition({ asset: bond, quantityBefore: 0, quantityAfter: 1000, userId: 'owner-1' });
    expect(typesSent().map((d) => [d.dividendType, d.quantity])).toEqual([['coupon', 1000], ['finalPremium', 1000]]);
  });

  it('makes no request when the position was already open, nor for a stock', async () => {
    await scheduleCouponsForOpenedPosition({ asset: bond, quantityBefore: 500, quantityAfter: 1500, userId: 'owner-1' });
    await scheduleCouponsForOpenedPosition({
      asset: { id: 'asset-2', type: 'stock', bondDetails: undefined, currency: 'EUR' }, quantityBefore: 0, quantityAfter: 100, userId: 'owner-1',
    });
    expect(authenticatedFetch).not.toHaveBeenCalled();
  });

  // The details survive a change of type (2026-12-04). Red without the type in the guard.
  it('makes no request for an ETF that still carries the details of the bond it was', async () => {
    await scheduleCouponsForOpenedPosition({ asset: { ...bond, type: 'etf' }, quantityBefore: 0, quantityAfter: 1000, userId: 'owner-1' });
    expect(authenticatedFetch).not.toHaveBeenCalled();
  });
});
