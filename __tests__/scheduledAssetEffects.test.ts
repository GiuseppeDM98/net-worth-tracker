/**
 * Tests for lib/utils/scheduledAssetEffects.ts — the effects of a Compravendita dated ahead that wait
 * on the property for their day (owner, 2026-12-04). Invented, round figures.
 */

import { describe, expect, it } from 'vitest';

import { assetsOfEffect, planDueEffects, readScheduledEffects, splitDueEffects, type ScheduledAssetEffect } from '@/lib/utils/scheduledAssetEffects';
import { describeZeroDebtChip } from '@/lib/utils/zeroQuantityChip';

const LOAN: ScheduledAssetEffect = { dateIso: '2026-12-10', deltas: [{ assetId: 'loan', signedDelta: 150000 }] };
const DISBURSE: ScheduledAssetEffect = { dateIso: '2026-12-10', deltas: [{ assetId: 'house', signedDelta: 140000 }, { assetId: 'acc', signedDelta: 10000 }], requires: ['loan'] };
const LATER: ScheduledAssetEffect = { dateIso: '2027-01-10', deltas: [{ assetId: 'house', signedDelta: 5 }] };

describe('readScheduledEffects', () => {
  it('should read what the executor wrote and drop anything else', () => {
    expect(readScheduledEffects([LOAN, DISBURSE])).toEqual([LOAN, DISBURSE]);
    expect(readScheduledEffects(undefined)).toEqual([]);
    expect(readScheduledEffects('x')).toEqual([]);
    expect(readScheduledEffects([null, { dateIso: '10/12/2026', deltas: [] }, { dateIso: '2026-12-10' }])).toEqual([]);
    // A delta with no asset or no number is left out; the effect stays.
    expect(readScheduledEffects([{ dateIso: '2026-12-10', deltas: [{ assetId: '', signedDelta: 1 }, { assetId: 'a', signedDelta: Number.NaN }, { assetId: 'b', signedDelta: 2 }] }])).toEqual([
      { dateIso: '2026-12-10', deltas: [{ assetId: 'b', signedDelta: 2 }] },
    ]);
  });
});

describe('splitDueEffects', () => {
  it('should hold an effect until its day, and land it on the day and after', () => {
    expect(splitDueEffects([LOAN, LATER], '2026-12-09')).toEqual({ due: [], later: [LOAN, LATER] });
    expect(splitDueEffects([LOAN, LATER], '2026-12-10')).toEqual({ due: [LOAN], later: [LATER] });
    expect(splitDueEffects([LOAN, LATER], '2027-02-01')).toEqual({ due: [LOAN, LATER], later: [] });
  });
});

describe('planDueEffects', () => {
  it('should net the deltas per asset: the loan owes what the house and the account gained', () => {
    const plan = planDueEffects([LOAN, DISBURSE], new Set(['loan', 'house', 'acc']));
    expect(Object.fromEntries(plan.deltas)).toEqual({ loan: 150000, house: 140000, acc: 10000 });
    expect(plan).toMatchObject({ applied: 2, dropped: 0 });
  });

  it('should drop an effect whole when an asset it moves or requires is gone', () => {
    // The loan deleted before the day: neither its debt nor the house's rise.
    const withoutLoan = planDueEffects([LOAN, DISBURSE], new Set(['house', 'acc']));
    expect(withoutLoan.deltas.size).toBe(0);
    expect(withoutLoan).toMatchObject({ applied: 0, dropped: 2 });
    // The account gone: the loan still takes its debt, the disbursement does not land by half.
    const withoutAccount = planDueEffects([LOAN, DISBURSE], new Set(['loan', 'house']));
    expect(Object.fromEntries(withoutAccount.deltas)).toEqual({ loan: 150000 });
    expect(assetsOfEffect(DISBURSE)).toEqual(['house', 'acc', 'loan']);
  });

  it('should sum two effects on one asset in cents', () => {
    const plan = planDueEffects([{ dateIso: '2026-12-10', deltas: [{ assetId: 'house', signedDelta: 0.1 }] }, { dateIso: '2026-12-10', deltas: [{ assetId: 'house', signedDelta: 0.2 }] }], new Set(['house']));
    expect(plan.deltas.get('house')).toBe(0.3);
  });
});

describe('describeZeroDebtChip', () => {
  it('should say when a loan opened ahead starts, «Estinto» for one paid off, nothing with a debt', () => {
    expect(describeZeroDebtChip({ quantity: 0, startsOnIso: '2026-12-10' })).toBe('Dal 10 dic 2026');
    expect(describeZeroDebtChip({ quantity: 0 })).toBe('Estinto');
    expect(describeZeroDebtChip({ quantity: 0, startsOnIso: 'x' })).toBe('Estinto');
    expect(describeZeroDebtChip({ quantity: 1000, startsOnIso: '2026-12-10' })).toBeNull();
  });
});
