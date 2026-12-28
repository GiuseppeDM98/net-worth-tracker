/**
 * Tests for lib/services/realEstateOperationService.ts — the executor of a Compravendita plan: each
 * step through the service that owns the write, an asset created by one step named by the next, and
 * the first failure stopping the run with the count of what landed. The services are mocked; what
 * they write is theirs (and the E2E's, e2e/assets.compravendita.spec.ts).
 */

import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/services/assetService', () => ({ assetsFromDocs: vi.fn(), createAsset: vi.fn(), scheduleAssetEffect: vi.fn(), updateCashAssetBalancesAtomic: vi.fn() }));
// The server read imports the client database, which a unit test must not open.
vi.mock('@/lib/firebase/config', () => ({ auth: {}, db: {} }));
vi.mock('@/lib/services/costCenterService', () => ({ createCostCenter: vi.fn() }));
vi.mock('@/lib/services/expenseCategoryService', () => ({ ensureTransferCategory: vi.fn() }));
vi.mock('@/lib/services/expenseService', () => ({ createExpenseSettledOnDate: vi.fn(), deleteExpenseRows: vi.fn(), getFeesOf: vi.fn() }));
vi.mock('@/lib/services/cashBalanceReconciliation', () => ({ applyBalanceEffects: vi.fn(), reverseAppliedBalances: vi.fn() }));
vi.mock('@/lib/services/debtRepaymentService', () => ({ applyDebtRepayments: vi.fn() }));

import { createAsset, scheduleAssetEffect, updateCashAssetBalancesAtomic } from '@/lib/services/assetService';
import { createCostCenter } from '@/lib/services/costCenterService';
import { ensureTransferCategory } from '@/lib/services/expenseCategoryService';
import { createExpenseSettledOnDate, deleteExpenseRows, getFeesOf } from '@/lib/services/expenseService';
import { applyBalanceEffects, reverseAppliedBalances } from '@/lib/services/cashBalanceReconciliation';
import { applyDebtRepayments } from '@/lib/services/debtRepaymentService';
import { executeRealEstatePlan, ownershipFields } from '@/lib/services/realEstateOperationService';
import { buildRealEstatePlan } from '@/lib/utils/realEstateOperationPlan';
import { initialAnswers } from '@/lib/utils/realEstateOperationDraft';
import type { RealEstateOperationAnswers } from '@/types/realEstateOperation';
import { describePlanStep } from '@/lib/utils/realEstateOperationNarrative';
import { ACCOUNT, asset, CATEGORIES, makeContext } from './fixtures/realEstateOperation';

const context = makeContext();
const answersWith = (patch: Partial<RealEstateOperationAnswers>): RealEstateOperationAnswers => ({ ...initialAnswers(context), ...patch });

beforeEach(() => {
  vi.clearAllMocks();
  let next = 0;
  vi.mocked(createAsset).mockImplementation(async () => `new-${++next}`);
  vi.mocked(createCostCenter).mockResolvedValue({ id: 'cc-new', name: 'Acquisto Casa Nuova' } as never);
  vi.mocked(ensureTransferCategory).mockResolvedValue('trasf');
  vi.mocked(createExpenseSettledOnDate).mockResolvedValue({ ids: ['e'], parents: [], appliedEffects: [{ assetId: 'acc', delta: -1 }], appliedDebtRows: [] });
  vi.mocked(getFeesOf).mockResolvedValue([]);
});

describe('ownershipFields', () => {
  it('should write nothing in comune, the member alone, or the percent quotas', () => {
    expect(ownershipFields({ mode: 'common' })).toEqual({});
    expect(ownershipFields({ mode: 'member', memberId: 'm1' })).toEqual({ ownerMemberId: 'm1' });
    expect(ownershipFields({ mode: 'shares', shares: [{ memberId: 'm1', percent: 60 }, { memberId: 'm2', percent: 40 }, { memberId: 'm3', percent: 0 }] })).toEqual({
      ownerShares: [{ memberId: 'm1', percent: 60 }, { memberId: 'm2', percent: 40 }],
    });
  });
});

describe('executeRealEstatePlan — an event dated ahead (owner, 2026-12-04)', () => {
  const rogito = (eventDateIso: string) =>
    answersWith({
      event: 'rogito',
      eventDateIso,
      propertyId: 'house',
      price: 280000,
      hasMortgage: true,
      // 130.000 already in the house: 150.000 left to pay, 10.000 beyond it.
      mortgage: { principal: 160000, ratePct: 3, years: 25, firstInstalmentIso: '2027-01-31', instalmentOverride: null, endOfMonth: true },
      lifePolicies: [{ insuredMemberId: 'm-airone', mode: 'financed', amount: 1200, firstIso: '2027-01-31', months: null, loan: { principal: null, ratePct: 0, years: 1, firstInstalmentIso: '2027-01-31', instalmentOverride: null }, linkedToProperty: true }],
      costCenter: { mode: 'none', name: '', existingId: '' },
    });

  it('should open the loans at zero with their day, and leave every delta waiting on the property', async () => {
    const plan = buildRealEstatePlan(rogito('2026-12-10'), context);
    expect(plan.effectsOnIso).toBe('2026-12-10');
    const result = await executeRealEstatePlan('u1', plan, CATEGORIES, null, new Date(2026, 5, 15, 12));

    expect(result.failedAt).toBeNull();
    const loans = vi.mocked(createAsset).mock.calls.map((call) => call[1]);
    expect(loans).toHaveLength(2);
    expect(loans.every((loan) => loan.type === 'loan' && loan.quantity === 0 && loan.startsOnIso === '2026-12-10')).toBe(true);
    // Nothing moves now: no asset is touched outside the rows' own settlement.
    expect(updateCashAssetBalancesAtomic).not.toHaveBeenCalled();
    expect(vi.mocked(scheduleAssetEffect).mock.calls).toEqual([
      ['house', { dateIso: '2026-12-10', deltas: [{ assetId: 'new-1', signedDelta: 160000 }] }],
      // The house and the excess follow the mortgage: with the loan gone they do not land.
      ['house', { dateIso: '2026-12-10', deltas: [{ assetId: 'house', signedDelta: 150000 }, { assetId: 'acc', signedDelta: 10000 }], requires: ['new-1'] }],
      ['house', { dateIso: '2026-12-10', deltas: [{ assetId: 'new-2', signedDelta: 1200 }] }],
    ]);
  });

  it('should write everything at once on the day itself, as it always did', async () => {
    const plan = buildRealEstatePlan(rogito('2026-06-15'), context);
    expect(plan.effectsOnIso).toBeNull();
    await executeRealEstatePlan('u1', plan, CATEGORIES, null, new Date(2026, 5, 15, 12));

    expect(scheduleAssetEffect).not.toHaveBeenCalled();
    expect(vi.mocked(createAsset).mock.calls[0][1]).toMatchObject({ type: 'loan', quantity: 160000 });
    expect(vi.mocked(createAsset).mock.calls[0][1].startsOnIso).toBeUndefined();
    expect(updateCashAssetBalancesAtomic).toHaveBeenCalledWith([{ assetId: 'house', signedDelta: 150000 }, { assetId: 'acc', signedDelta: 10000 }]);
  });

  it('should leave a sale’s revaluation and payoff waiting too', async () => {
    const sale = answersWith({ kind: 'sale', event: 'rogito', eventDateIso: '2026-12-10', propertyId: 'house', price: 150000, depositsReceived: 0, costCenter: { mode: 'none', name: '', existingId: '' } });
    const plan = buildRealEstatePlan(sale, context);
    await executeRealEstatePlan('u1', plan, CATEGORIES, null, new Date(2026, 5, 15, 12));

    const waiting = plan.steps.filter((step) => step.kind === 'adjustProperty' || step.kind === 'payOffWithSale').length;
    expect(waiting).toBeGreaterThan(0);
    expect(scheduleAssetEffect).toHaveBeenCalledTimes(waiting);
    expect(updateCashAssetBalancesAtomic).not.toHaveBeenCalled();
  });
});

describe('executeRealEstatePlan', () => {
  it('should create the property, name it in the transfer and book the cost in the new centre', async () => {
    const answers = answersWith({ propertyName: 'Casa Nuova', price: 200000, depositAmount: 20000, costs: { agency: { amount: 3000, category: { categoryId: 'casa' } } }, costCenter: { mode: 'new', name: 'Acquisto Casa Nuova', existingId: '' } });
    const result = await executeRealEstatePlan('u1', buildRealEstatePlan(answers, context), CATEGORIES, null, new Date(2026, 5, 15, 12));

    expect(result).toMatchObject({ done: 4, total: 4, failedAt: null, createdIds: { property: 'new-1', costCenter: 'cc-new' } });
    expect(vi.mocked(createAsset).mock.calls[0][1]).toMatchObject({ type: 'realestate', quantity: 0, currentPrice: 1, isPrimaryResidence: true, allocationRole: 'excluded' });
    const [deposit, agency] = vi.mocked(createExpenseSettledOnDate).mock.calls;
    expect(deposit[1]).toMatchObject({ type: 'transfer', categoryId: 'trasf', amount: 20000, linkedCashAssetId: 'acc', transferCashAssetId: 'new-1' });
    expect(agency[1]).toMatchObject({ type: 'fixed', amount: 3000, costCenterId: 'cc-new', costCenterName: 'Acquisto Casa Nuova' });
    // Each row's applied effects move the accounts now.
    expect(applyBalanceEffects).toHaveBeenCalledTimes(2);
  });

  it('should open the mortgage on the existing property, raise its value and link the series to the new loan', async () => {
    const answers = answersWith({
      event: 'rogito',
      propertyId: 'house',
      price: 280000,
      hasMortgage: true,
      mortgage: { principal: 100000, ratePct: 3, years: 25, firstInstalmentIso: '2026-07-27', instalmentOverride: null },
      costCenter: { mode: 'none', name: '', existingId: '' },
    });
    await executeRealEstatePlan('u1', buildRealEstatePlan(answers, context), CATEGORIES, null);

    expect(vi.mocked(createAsset).mock.calls[0][1]).toMatchObject({ type: 'loan', assetClass: 'realestate', quantity: 100000, financedAssetId: 'house', debtInterestRate: 3, stampDutyExempt: true });
    // A mortgage derives its owner from the property: no ownership field of its own.
    expect(vi.mocked(createAsset).mock.calls[0][1]).not.toHaveProperty('ownerMemberId');
    expect(updateCashAssetBalancesAtomic).toHaveBeenCalledWith([{ assetId: 'house', signedDelta: 100000 }]);
    const series = vi.mocked(createExpenseSettledOnDate).mock.calls[1][1];
    expect(series).toMatchObject({ type: 'debt', amount: 474.21, isRecurring: true, recurringFrequency: 'monthly', recurringDay: 27, recurringCount: 300, debtAssetId: 'new-1' });
    expect(applyDebtRepayments).toHaveBeenCalled();
  });

  it('should write a month-end series on day 31, which the series’ clamp lands on every month’s last day', async () => {
    const answers = answersWith({
      event: 'rogito',
      propertyId: 'house',
      price: 280000,
      hasMortgage: true,
      mortgage: { principal: 100000, ratePct: 3, years: 25, firstInstalmentIso: '2027-02-28', endOfMonth: true, instalmentOverride: null },
      costCenter: { mode: 'none', name: '', existingId: '' },
    });
    await executeRealEstatePlan('u1', buildRealEstatePlan(answers, context), CATEGORIES, null);

    const series = vi.mocked(createExpenseSettledOnDate).mock.calls[1][1];
    expect(series).toMatchObject({ isRecurring: true, recurringFrequency: 'monthly', recurringDay: 31, recurringCount: 300 });
    expect(series.date.getDate()).toBe(28);
  });

  it('should give back and delete the occurrences of a stopped series, its fees with them', async () => {
    vi.mocked(getFeesOf).mockResolvedValue([{ id: 'fee' } as never]);
    const answers = answersWith({ kind: 'sale', event: 'rogito', propertyId: 'house', price: 130000, depositsReceived: 0, stopSeriesIds: ['series-gym'], costCenter: { mode: 'none', name: '', existingId: '' } });
    await executeRealEstatePlan('u1', buildRealEstatePlan(answers, context), CATEGORIES, null);

    const rows = vi.mocked(deleteExpenseRows).mock.calls[0][1].map((row) => row.id);
    expect(rows).toEqual(['g0', 'g1', 'fee']);
    expect(vi.mocked(reverseAppliedBalances).mock.calls[0][0].map((row) => (row as unknown as { id: string }).id)).toEqual(['g0', 'g1', 'fee']);
  });

  it('should close the loan with the price in one transaction, the house falling with it, and write no row for it', async () => {
    const answers = answersWith({ kind: 'sale', event: 'rogito', propertyId: 'house', price: 130000, depositsReceived: 0, payoffs: [{ loanId: 'loan', amount: 60000, include: true }], costCenter: { mode: 'none', name: '', existingId: '' } });
    await executeRealEstatePlan('u1', buildRealEstatePlan(answers, context), CATEGORIES, null);

    expect(updateCashAssetBalancesAtomic).toHaveBeenCalledWith([
      { assetId: 'loan', signedDelta: -60000 },
      { assetId: 'house', signedDelta: -60000 },
    ]);
    // The only row is the net balance: 130.000 − 60.000 to the account, a transfer.
    const written = vi.mocked(createExpenseSettledOnDate).mock.calls.map((call) => call[1]);
    expect(written).toHaveLength(1);
    expect(written[0]).toMatchObject({ type: 'transfer', amount: 70000, linkedCashAssetId: 'house', transferCashAssetId: 'acc' });
  });

  it('should write a personal policy as its insured\'s («Spesa di»)', async () => {
    const answers = answersWith({
      event: 'rogito',
      propertyName: 'Casa Nuova',
      price: 100000,
      hasMortgage: false,
      lifePolicies: [{ insuredMemberId: 'm-airone', mode: 'monthly', amount: 30, firstIso: '2026-07-15', months: 12, loan: { principal: null, ratePct: null, years: null, firstInstalmentIso: '2026-07-15', instalmentOverride: null }, linkedToProperty: false }],
      costCenter: { mode: 'none', name: '', existingId: '' },
    });
    await executeRealEstatePlan('u1', buildRealEstatePlan(answers, makeContext({ splitEnabled: true })), CATEGORIES, null);

    const policy = vi.mocked(createExpenseSettledOnDate).mock.calls.map((call) => call[1]).find((data) => data.notes === 'Polizza vita Airone');
    expect(policy).toMatchObject({ personalMemberId: 'm-airone', isRecurring: true, recurringCount: 12 });
  });

  it('should stop at the first failure and say how many steps landed', async () => {
    vi.mocked(createExpenseSettledOnDate).mockRejectedValueOnce(new Error('offline'));
    const answers = answersWith({ propertyName: 'Casa Nuova', price: 200000, depositAmount: 20000, costs: { agency: { amount: 3000, category: { categoryId: 'casa' } } }, costCenter: { mode: 'none', name: '', existingId: '' } });
    const result = await executeRealEstatePlan('u1', buildRealEstatePlan(answers, context), CATEGORIES, null);

    expect(result).toMatchObject({ done: 1, total: 3, failedAt: 1 });
    expect(createExpenseSettledOnDate).toHaveBeenCalledTimes(1);
  });

  describe('a mortgage beyond the residual', () => {
    // A house worth 20.000 already, a price of 200.000, a mortgage of 190.000, no costs: three steps.
    const depositContext = makeContext({ assets: [ACCOUNT, asset({ id: 'deposit-house', name: 'Casa Airone', type: 'realestate', assetClass: 'realestate', quantity: 20000 })] });
    const exceeding = answersWith({
      event: 'rogito',
      propertyId: 'deposit-house',
      price: 200000,
      hasMortgage: true,
      mortgage: { principal: 190000, ratePct: 3, years: 25, firstInstalmentIso: '2026-07-27', instalmentOverride: null },
      costCenter: { mode: 'none', name: '', existingId: '' },
    });

    it('should raise the house and the account in ONE transaction, with no row for the excess', async () => {
      const result = await executeRealEstatePlan('u1', buildRealEstatePlan(exceeding, depositContext), CATEGORIES, null);

      expect(result).toMatchObject({ done: 3, total: 3, failedAt: null });
      expect(updateCashAssetBalancesAtomic).toHaveBeenCalledTimes(1);
      expect(updateCashAssetBalancesAtomic).toHaveBeenCalledWith([
        { assetId: 'deposit-house', signedDelta: 180000 },
        { assetId: 'acc', signedDelta: 10000 },
      ]);
      // The only row is the instalments' series: the excess is neither income nor a transfer.
      expect(vi.mocked(createExpenseSettledOnDate).mock.calls.map((call) => call[1].type)).toEqual(['debt']);
    });

    it('should stop at the disbursement and say the loan landed', async () => {
      vi.mocked(updateCashAssetBalancesAtomic).mockRejectedValueOnce(new Error('offline'));
      const plan = buildRealEstatePlan(exceeding, depositContext);
      const result = await executeRealEstatePlan('u1', plan, CATEGORIES, null);

      expect(result).toMatchObject({ done: 1, failedAt: 1 });
      expect(createAsset).toHaveBeenCalledTimes(1);
      expect(createExpenseSettledOnDate).not.toHaveBeenCalled();
      const names = { assetName: () => 'Conto Fenicottero', propertyName: 'Casa Airone', costCenterName: null };
      expect(describePlanStep(plan.steps[1], names)).toMatch(/^Il mutuo paga al venditore/);
    });
  });
});
