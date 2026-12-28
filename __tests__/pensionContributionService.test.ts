import { describe, it, expect, vi, beforeEach } from 'vitest';

/**
 * Behavioural tests for the pension contribution service.
 *
 * Firestore and every collaborating service are mocked (the `fireService.test.ts` pattern): what is
 * under test is the ORCHESTRATION — which value effect each nature triggers, what ends up persisted,
 * and that a delete reverses exactly what the matching create applied (invariant #5).
 */

// ─── Firestore mocks ─────────────────────────────────────────────────────────
const addDocMock = vi.fn();
const deleteDocMock = vi.fn();
const getDocsMock = vi.fn();
const batchUpdateMock = vi.fn();
const batchDeleteMock = vi.fn();
const batchCommitMock = vi.fn();

// The presence check has its own test (accountPresence.test.ts).
const goneIds = vi.hoisted(() => ({ read: vi.fn(async (): Promise<Set<string>> => new Set()) }));
vi.mock('@/lib/services/accountPresence', () => ({ GONE_ACCOUNT_MESSAGE: 'gone', assertAccountsPresent: vi.fn(), goneAccountIds: goneIds.read }));
vi.mock('@/lib/firebase/config', () => ({ db: {} }));

vi.mock('firebase/firestore', () => ({
  collection: (_db: unknown, name: string) => ({ collectionName: name }),
  doc: (_db: unknown, name: string, id: string) => ({ collectionName: name, id }),
  addDoc: (...args: unknown[]) => addDocMock(...args),
  deleteDoc: (...args: unknown[]) => deleteDocMock(...args),
  getDocs: (...args: unknown[]) => getDocsMock(...args),
  writeBatch: () => ({ update: batchUpdateMock, delete: batchDeleteMock, commit: batchCommitMock }),
  deleteField: () => 'DELETE_FIELD',
  query: (ref: unknown, ...constraints: unknown[]) => ({ ref, constraints }),
  where: (field: string, op: string, value: unknown) => ({ field, op, value }),
  Timestamp: {
    now: () => new Date('2026-07-24T09:00:00Z'),
    fromDate: (date: Date) => date,
  },
}));

// ─── Collaborating service mocks ─────────────────────────────────────────────
const getAssetByIdMock = vi.fn();
const updateCashAssetBalanceMock = vi.fn();
vi.mock('@/lib/services/assetService', () => ({
  getAssetById: (...args: unknown[]) => getAssetByIdMock(...args),
  updateCashAssetBalance: (...args: unknown[]) => updateCashAssetBalanceMock(...args),
}));

const reconcileTransferCreateMock = vi.fn();
const reconcileTransferDeleteMock = vi.fn();
const applyBalanceEffectsMock = vi.fn();
vi.mock('@/lib/services/cashBalanceReconciliation', () => ({
  applyBalanceEffects: (...args: unknown[]) => applyBalanceEffectsMock(...args),
  reconcileTransferCreate: (...args: unknown[]) => reconcileTransferCreateMock(...args),
  reconcileTransferDelete: (...args: unknown[]) => reconcileTransferDeleteMock(...args),
}));

const createExpenseMock = vi.fn();
const deleteExpenseMock = vi.fn();
vi.mock('@/lib/services/expenseService', () => ({
  createExpense: (...args: unknown[]) => createExpenseMock(...args),
  deleteExpense: (...args: unknown[]) => deleteExpenseMock(...args),
}));

const ensureTransferCategoryMock = vi.fn();
const getCategoryByIdMock = vi.fn();
vi.mock('@/lib/services/expenseCategoryService', () => ({
  ensureTransferCategory: (...args: unknown[]) => ensureTransferCategoryMock(...args),
  getCategoryById: (...args: unknown[]) => getCategoryByIdMock(...args),
}));

const invalidateOverviewMock = vi.fn();
vi.mock('@/lib/services/dashboardOverviewInvalidation', () => ({
  invalidateDashboardOverviewSummary: (...args: unknown[]) => invalidateOverviewMock(...args),
}));

import { getPensionContributions, PENSION_CONTRIBUTIONS_COLLECTION } from '@/lib/services/pensionContributionReads';
import {
  recordPensionContribution,
  deletePensionContribution,
  updatePensionContribution,
} from '@/lib/services/pensionContributionService';
import type { PensionContribution } from '@/types/pension';

const USER_ID = 'user-1';
const FUND_ID = 'fund-1';
const CASH_ID = 'cash-1';
const CONTRIBUTION_DATE = new Date(2026, 5, 15);

/** The payload handed to `addDoc` by the most recent write. */
function lastWrittenPayload(): Record<string, unknown> {
  return addDocMock.mock.calls.at(-1)![1] as Record<string, unknown>;
}

/** A persisted contribution, as the list query would hand it to the delete path. */
function makeStoredContribution(overrides: Partial<PensionContribution> = {}): PensionContribution {
  return {
    id: 'contribution-1',
    userId: USER_ID,
    assetId: FUND_ID,
    source: 'tfr',
    amount: 1500,
    date: CONTRIBUTION_DATE,
    taxYear: 2026,
    deductible: false,
    createdAt: CONTRIBUTION_DATE,
    ...overrides,
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  addDocMock.mockResolvedValue({ id: 'new-contribution' });
  deleteDocMock.mockResolvedValue(undefined);
  batchCommitMock.mockResolvedValue(undefined);
  applyBalanceEffectsMock.mockResolvedValue(true);
  updateCashAssetBalanceMock.mockResolvedValue(undefined);
  reconcileTransferCreateMock.mockResolvedValue(true);
  reconcileTransferDeleteMock.mockResolvedValue(true);
  createExpenseMock.mockResolvedValue('transfer-1');
  deleteExpenseMock.mockResolvedValue(undefined);
  ensureTransferCategoryMock.mockResolvedValue('category-transfer');
  getCategoryByIdMock.mockResolvedValue({ id: 'category-transfer', name: 'Trasferimenti' });
  // Keyed by id: the write path now reads BOTH the destination fund and (for a voluntary
  // contribution) the origin account, and the two are validated against opposite rules.
  getAssetByIdMock.mockImplementation(async (assetId: string) =>
    assetId === FUND_ID
      ? { id: FUND_ID, name: 'Fondo Pensione', type: 'pensionFund', quantity: 10_000, currentPrice: 1 }
      : { id: CASH_ID, assetClass: 'cash', type: 'cash' }
  );
});

/** The fund, its value typed by hand on the given day. */
function stubFundTypedOn(day: Date) {
  getAssetByIdMock.mockImplementation(async (assetId: string) =>
    assetId === FUND_ID
      ? { id: FUND_ID, name: 'Fondo Pensione', type: 'pensionFund', quantity: 10_000, currentPrice: 1, lastPriceUpdate: day }
      : { id: CASH_ID, assetClass: 'cash', type: 'cash' }
  );
}

const DAY_AFTER_RECORDING = new Date(2026, 6, 20);

// ─── A contribution the value already held, and a value typed after the recording (2026-12-04) ───

describe('a contribution the fund already held', () => {
  it('is recorded without moving the fund or any account', async () => {
    await recordPensionContribution(USER_ID, { assetId: FUND_ID, source: 'tfr', amount: 500, date: CONTRIBUTION_DATE, alreadyInValue: true });

    expect(updateCashAssetBalanceMock).not.toHaveBeenCalled();
    expect(reconcileTransferCreateMock).not.toHaveBeenCalled();
    expect(lastWrittenPayload()).toMatchObject({ amount: 500, alreadyInValue: true });
  });

  it('gives nothing back when deleted', async () => {
    await deletePensionContribution(makeStoredContribution({ alreadyInValue: true }));
    expect(updateCashAssetBalanceMock).not.toHaveBeenCalled();
    expect(deleteDocMock).toHaveBeenCalledTimes(1);
  });
});

describe('a fund whose value was typed after the recording', () => {
  it('keeps its value when the contribution is deleted; the account is still credited back', async () => {
    stubFundTypedOn(DAY_AFTER_RECORDING);

    await deletePensionContribution(makeStoredContribution());
    expect(updateCashAssetBalanceMock).not.toHaveBeenCalled();

    await deletePensionContribution(makeStoredContribution({ source: 'voluntary', sourceCashAssetId: CASH_ID, linkedExpenseId: 'transfer-1' }));
    expect(reconcileTransferDeleteMock).toHaveBeenCalledWith({ originId: CASH_ID, destId: undefined, amount: 1500 });
  });
});

describe('updatePensionContribution', () => {
  const asInput = (overrides: Record<string, unknown> = {}) => ({ assetId: FUND_ID, source: 'tfr' as const, amount: 1500, date: CONTRIBUTION_DATE, taxYear: 2026, ...overrides });
  const voluntary = (overrides: Partial<PensionContribution> = {}) =>
    makeStoredContribution({ source: 'voluntary', sourceCashAssetId: CASH_ID, linkedExpenseId: 'transfer-1', ...overrides });

  // Mutations: a gone account accepted as a new source; a gone unchanged one asked for, the record never editable.
  it('refuses a source deleted meanwhile when it is newly chosen', async () => {
    goneIds.read.mockResolvedValueOnce(new Set(['cash-2']));
    await expect(updatePensionContribution(voluntary(), asInput({ source: 'voluntary', sourceCashAssetId: 'cash-2' }))).rejects.toThrow('gone');
    expect(applyBalanceEffectsMock).not.toHaveBeenCalled();
    expect(batchUpdateMock).not.toHaveBeenCalled();
  });

  it('still edits a record whose source account was deleted, moving the fund only', async () => {
    goneIds.read.mockResolvedValueOnce(new Set([CASH_ID]));
    // As the rules answer: a deleted account cannot even be read.
    getAssetByIdMock.mockImplementation(async (assetId: string) => {
      if (assetId === CASH_ID) throw new Error('permission-denied');
      return { id: assetId, type: 'pensionFund', assetClass: 'equity', currentPrice: 1, name: 'Fondo' };
    });
    await updatePensionContribution(voluntary(), asInput({ source: 'voluntary', sourceCashAssetId: CASH_ID, amount: 1600 }));
    expect(applyBalanceEffectsMock.mock.calls[0][0].map((effect: { assetId: string }) => effect.assetId)).toEqual([FUND_ID]);
  });

  it('moves the fund by the difference and keeps the month the value moved', async () => {
    await updatePensionContribution(makeStoredContribution(), asInput({ amount: 1800 }));

    expect(applyBalanceEffectsMock).toHaveBeenCalledWith([{ assetId: FUND_ID, delta: 300 }]);
    const written = batchUpdateMock.mock.calls[0][1] as Record<string, unknown>;
    expect(written).toMatchObject({ amount: 1800, source: 'tfr', linkedExpenseId: 'DELETE_FIELD' });
    expect(written).not.toHaveProperty('createdAt');
  });

  it('leaves the fund alone once its value was typed, and still moves the account', async () => {
    stubFundTypedOn(DAY_AFTER_RECORDING);
    await updatePensionContribution(voluntary(), asInput({ source: 'voluntary', sourceCashAssetId: CASH_ID, amount: 1600 }));
    expect(applyBalanceEffectsMock).toHaveBeenCalledWith([{ assetId: CASH_ID, delta: -100 }]);
  });

  it('gives the sum back to the fund when the box is ticked', async () => {
    await updatePensionContribution(makeStoredContribution(), asInput({ alreadyInValue: true }));
    expect(applyBalanceEffectsMock).toHaveBeenCalledWith([{ assetId: FUND_ID, delta: -1500 }]);
    expect(batchUpdateMock.mock.calls[0][1]).toMatchObject({ alreadyInValue: true });
  });

  it('updates the transfer of a voluntary contribution in the same batch', async () => {
    await updatePensionContribution(voluntary(), asInput({ source: 'voluntary', sourceCashAssetId: CASH_ID, amount: 1600 }));

    expect(batchUpdateMock.mock.calls[0]).toMatchObject([
      { collectionName: 'expenses', id: 'transfer-1' },
      { amount: 1600, linkedCashAssetId: CASH_ID, transferCashAssetId: FUND_ID },
    ]);
    expect(batchUpdateMock.mock.calls[1][1]).toMatchObject({ linkedExpenseId: 'transfer-1', sourceCashAssetId: CASH_ID });
    expect(batchCommitMock).toHaveBeenCalledTimes(1);
  });

  it('removes the transfer when the contribution stops coming from an account', async () => {
    await updatePensionContribution(voluntary(), asInput());
    expect(applyBalanceEffectsMock).toHaveBeenCalledWith([{ assetId: CASH_ID, delta: 1500 }]);
    expect(batchDeleteMock.mock.calls[0][0]).toMatchObject({ collectionName: 'expenses', id: 'transfer-1' });
  });

  it('creates the transfer when it starts coming from one', async () => {
    await updatePensionContribution(makeStoredContribution(), asInput({ source: 'voluntary', sourceCashAssetId: CASH_ID }));
    expect(createExpenseMock).toHaveBeenCalledTimes(1);
    expect(batchUpdateMock.mock.calls[0][1]).toMatchObject({ linkedExpenseId: 'transfer-1', deductible: true });
  });

  it('gives the balances back when the batch fails', async () => {
    batchCommitMock.mockRejectedValue(new Error('not-found'));
    await expect(updatePensionContribution(makeStoredContribution(), asInput({ amount: 1800 }))).rejects.toThrow('not-found');
    expect(applyBalanceEffectsMock.mock.calls[1][0]).toEqual([{ assetId: FUND_ID, delta: -300 }]);
  });

  // Red with the context spread before the default label (2026-12-04): the log blamed the recording.
  it('names the edit in the log when giving the balances back fails too', async () => {
    const logged = vi.spyOn(console, 'error').mockImplementation(() => {});
    batchCommitMock.mockRejectedValue(new Error('not-found'));
    applyBalanceEffectsMock.mockResolvedValueOnce(true).mockRejectedValueOnce(new Error('offline'));
    await expect(updatePensionContribution(makeStoredContribution(), asInput({ amount: 1800 }))).rejects.toThrow('not-found');
    expect(logged.mock.calls[0][1]).toMatchObject({ operation: 'updatePensionContribution', step: 'edit balance rollback' });
    logged.mockRestore();
  });

  it('refuses an account that is not cash before moving anything', async () => {
    getAssetByIdMock.mockImplementation(async (assetId: string) =>
      assetId === FUND_ID ? { id: FUND_ID, name: 'Fondo', type: 'pensionFund', currentPrice: 1 } : { id: CASH_ID, assetClass: 'equity', type: 'etf' }
    );
    await expect(updatePensionContribution(makeStoredContribution(), asInput({ source: 'voluntary', sourceCashAssetId: CASH_ID }))).rejects.toThrow();
    expect(applyBalanceEffectsMock).not.toHaveBeenCalled();
    expect(createExpenseMock).not.toHaveBeenCalled();
  });
});

// ─── getPensionContributions ─────────────────────────────────────────────────

describe('getPensionContributions', () => {
  function stubDocs(docs: { id: string; data: Record<string, unknown> }[]) {
    getDocsMock.mockResolvedValue({ docs: docs.map((d) => ({ id: d.id, data: () => d.data })) });
  }

  it('should query with equality filters only and sort newest first in memory', async () => {
    // Arrange: returned out of order, as an unordered Firestore query would.
    stubDocs([
      {
        id: 'old',
        data: {
          userId: USER_ID,
          assetId: FUND_ID,
          source: 'tfr',
          amount: 1000,
          date: new Date(2025, 0, 10),
          taxYear: 2025,
          deductible: false,
          createdAt: new Date(2025, 0, 10),
        },
      },
      {
        id: 'recent',
        data: {
          userId: USER_ID,
          assetId: FUND_ID,
          source: 'voluntary',
          amount: 500,
          date: new Date(2026, 5, 15),
          taxYear: 2026,
          deductible: true,
          createdAt: new Date(2026, 5, 15),
        },
      },
    ]);

    // Act
    const contributions = await getPensionContributions(USER_ID);

    // Assert: in-memory ordering, and no orderBy constraint was ever built.
    expect(contributions.map((c) => c.id)).toEqual(['recent', 'old']);
    const { constraints } = getDocsMock.mock.calls[0][0] as { constraints: unknown[] };
    expect(constraints).toEqual([{ field: 'userId', op: '==', value: USER_ID }]);
  });

  it('should add the assetId filter when scoped to one fund', async () => {
    stubDocs([]);

    await getPensionContributions(USER_ID, FUND_ID);

    const { constraints } = getDocsMock.mock.calls[0][0] as { constraints: unknown[] };
    expect(constraints).toEqual([
      { field: 'userId', op: '==', value: USER_ID },
      { field: 'assetId', op: '==', value: FUND_ID },
    ]);
  });
});

// ─── recordPensionContribution: TFR / employer ───────────────────────────────

describe('recordPensionContribution (TFR / employer)', () => {
  it('should credit the fund and record the contribution without creating an Expense', async () => {
    // Act
    const id = await recordPensionContribution(USER_ID, {
      assetId: FUND_ID,
      source: 'tfr',
      amount: 1500,
      date: CONTRIBUTION_DATE,
    });

    // Assert: value effect on the fund only — no cashflow entry, no transfer reconciliation.
    expect(id).toBe('new-contribution');
    expect(updateCashAssetBalanceMock).toHaveBeenCalledWith(FUND_ID, 1500);
    expect(createExpenseMock).not.toHaveBeenCalled();
    expect(reconcileTransferCreateMock).not.toHaveBeenCalled();

    const payload = lastWrittenPayload();
    expect(payload).toMatchObject({
      userId: USER_ID,
      assetId: FUND_ID,
      source: 'tfr',
      amount: 1500,
      taxYear: 2026,
      deductible: false,
    });
    // TFR never transits an account, so neither link is persisted.
    expect(payload).not.toHaveProperty('linkedExpenseId');
    expect(payload).not.toHaveProperty('sourceCashAssetId');
  });

  it('should persist an employer contribution as deductible', async () => {
    await recordPensionContribution(USER_ID, {
      assetId: FUND_ID,
      source: 'employer',
      amount: 800,
      date: CONTRIBUTION_DATE,
    });

    expect(updateCashAssetBalanceMock).toHaveBeenCalledWith(FUND_ID, 800);
    expect(lastWrittenPayload()).toMatchObject({ source: 'employer', deductible: true });
  });

  it('should default the tax year to the calendar year of the payment date', async () => {
    await recordPensionContribution(USER_ID, {
      assetId: FUND_ID,
      source: 'tfr',
      amount: 100,
      date: new Date(2025, 11, 31),
    });

    expect(lastWrittenPayload()).toMatchObject({ taxYear: 2025 });
  });

  it('should honour an explicit year-end straddle tax year', async () => {
    // A January payment booked to the closing tax year.
    await recordPensionContribution(USER_ID, {
      assetId: FUND_ID,
      source: 'employer',
      amount: 300,
      date: new Date(2027, 0, 10),
      taxYear: 2026,
    });

    expect(lastWrittenPayload()).toMatchObject({ taxYear: 2026 });
  });

  it('should roll back the fund credit when the record write fails', async () => {
    addDocMock.mockRejectedValueOnce(new Error('firestore unavailable'));

    await expect(
      recordPensionContribution(USER_ID, {
        assetId: FUND_ID,
        source: 'tfr',
        amount: 1500,
        date: CONTRIBUTION_DATE,
      })
    ).rejects.toThrow('firestore unavailable');

    // The credit is undone, so a retry cannot inflate the fund twice.
    expect(updateCashAssetBalanceMock).toHaveBeenNthCalledWith(1, FUND_ID, 1500);
    expect(updateCashAssetBalanceMock).toHaveBeenNthCalledWith(2, FUND_ID, -1500);
  });
});

// ─── recordPensionContribution: voluntary ────────────────────────────────────

describe('recordPensionContribution (voluntary)', () => {
  const voluntaryInput = {
    assetId: FUND_ID,
    source: 'voluntary' as const,
    amount: 500,
    date: CONTRIBUTION_DATE,
    sourceCashAssetId: CASH_ID,
  };

  it('should create the transfer entry, move both balances, and link them on the record', async () => {
    // Act
    const id = await recordPensionContribution(USER_ID, voluntaryInput);

    // Assert: audit-trail transfer entry, net-zero for the cashflow metrics.
    expect(id).toBe('new-contribution');
    const [expenseUserId, expenseData, categoryName] = createExpenseMock.mock.calls[0];
    expect(expenseUserId).toBe(USER_ID);
    expect(expenseData).toMatchObject({
      type: 'transfer',
      categoryId: 'category-transfer',
      amount: 500,
      currency: 'EUR',
      linkedCashAssetId: CASH_ID,
      transferCashAssetId: FUND_ID,
    });
    expect(categoryName).toBe('Trasferimenti');

    // Assert: account −amount, fund +amount, atomically — never a standalone fund credit.
    expect(reconcileTransferCreateMock).toHaveBeenCalledWith({
      originId: CASH_ID,
      destId: FUND_ID,
      amount: 500,
    });
    expect(updateCashAssetBalanceMock).not.toHaveBeenCalled();

    // Assert: both links persisted so the delete can reverse the exact transfer.
    expect(lastWrittenPayload()).toMatchObject({
      source: 'voluntary',
      deductible: true,
      linkedExpenseId: 'transfer-1',
      sourceCashAssetId: CASH_ID,
    });
  });

  it('should label the transfer entry with the user renamed transfer category', async () => {
    getCategoryByIdMock.mockResolvedValue({ id: 'category-transfer', name: 'Giroconti' });

    await recordPensionContribution(USER_ID, voluntaryInput);

    expect(createExpenseMock.mock.calls[0][2]).toBe('Giroconti');
  });

  it('should credit the fund standalone (no transfer) when no source account is given, e.g. withheld from payroll', async () => {
    const id = await recordPensionContribution(USER_ID, {
      ...voluntaryInput,
      sourceCashAssetId: undefined,
    });

    expect(id).toBe('new-contribution');
    expect(createExpenseMock).not.toHaveBeenCalled();
    expect(reconcileTransferCreateMock).not.toHaveBeenCalled();
    expect(updateCashAssetBalanceMock).toHaveBeenCalledWith(FUND_ID, 500);
  });

  /**
   * Override only the ORIGIN account, leaving the destination fund valid — otherwise the
   * destination guard rejects first and the origin rule under test is never reached.
   */
  function stubOriginAccount(origin: Record<string, unknown>) {
    getAssetByIdMock.mockImplementation(async (assetId: string) =>
      assetId === FUND_ID
        ? { id: FUND_ID, name: 'Fondo Pensione', type: 'pensionFund', quantity: 10_000, currentPrice: 1 }
        : origin
    );
  }

  it('should reject an origin account that is not a cash asset', async () => {
    // Debiting an ETF through updateCashAssetBalance would destroy its share count.
    stubOriginAccount({ id: 'etf-1', assetClass: 'equity' });

    await expect(
      recordPensionContribution(USER_ID, { ...voluntaryInput, sourceCashAssetId: 'etf-1' })
    ).rejects.toThrow('must come from a cash account');

    expect(createExpenseMock).not.toHaveBeenCalled();
    expect(addDocMock).not.toHaveBeenCalled();
  });

  it('should reject a money-market ETF classified assetClass "cash" but type "etf"', async () => {
    // assetClass can be user-set independently of type — only a real type:'cash' asset is a bank account.
    stubOriginAccount({ id: 'etf-cash-1', assetClass: 'cash', type: 'etf' });

    await expect(
      recordPensionContribution(USER_ID, { ...voluntaryInput, sourceCashAssetId: 'etf-cash-1' })
    ).rejects.toThrow('must come from a cash account');

    expect(createExpenseMock).not.toHaveBeenCalled();
    expect(addDocMock).not.toHaveBeenCalled();
  });

  it('should remove the transfer entry when the balance move fails', async () => {
    reconcileTransferCreateMock.mockRejectedValueOnce(new Error('transaction aborted'));

    await expect(recordPensionContribution(USER_ID, voluntaryInput)).rejects.toThrow(
      'transaction aborted'
    );

    // Otherwise the feed would show a transfer that never moved money — and deleting it by hand
    // would move the balances a second time, in the wrong direction.
    expect(deleteExpenseMock).toHaveBeenCalledWith('transfer-1');
    expect(addDocMock).not.toHaveBeenCalled();
  });

  it('should reverse the transfer and its entry when the record write fails', async () => {
    addDocMock.mockRejectedValueOnce(new Error('firestore unavailable'));

    await expect(recordPensionContribution(USER_ID, voluntaryInput)).rejects.toThrow(
      'firestore unavailable'
    );

    expect(reconcileTransferDeleteMock).toHaveBeenCalledWith({
      originId: CASH_ID,
      destId: FUND_ID,
      amount: 500,
    });
    expect(deleteExpenseMock).toHaveBeenCalledWith('transfer-1');
  });
});

// ─── recordPensionContribution: input validation ─────────────────────────────

describe('recordPensionContribution (validation)', () => {
  it.each([0, -100, Number.NaN])('should reject a non-positive amount (%s)', async (amount) => {
    await expect(
      recordPensionContribution(USER_ID, {
        assetId: FUND_ID,
        source: 'tfr',
        amount,
        date: CONTRIBUTION_DATE,
      })
    ).rejects.toThrow('positive number');

    expect(updateCashAssetBalanceMock).not.toHaveBeenCalled();
  });

  it('should reject an unknown contribution source', async () => {
    await expect(
      recordPensionContribution(USER_ID, {
        assetId: FUND_ID,
        source: 'bonus' as never,
        amount: 100,
        date: CONTRIBUTION_DATE,
      })
    ).rejects.toThrow('Unknown pension contribution source');
  });

  it('should reject a tax year more than one year away from the payment date', async () => {
    await expect(
      recordPensionContribution(USER_ID, {
        assetId: FUND_ID,
        source: 'voluntary',
        amount: 100,
        date: CONTRIBUTION_DATE,
        taxYear: 2024,
        sourceCashAssetId: CASH_ID,
      })
    ).rejects.toThrow('not plausible');

    expect(createExpenseMock).not.toHaveBeenCalled();
  });
});

// ─── deletePensionContribution ───────────────────────────────────────────────

describe('the overview summary', () => {
  // The Panoramica splits a fund's growth into contributions and return from these records: the
  // summary is invalidated once the RECORD is written or gone, not only when the balances moved —
  // a summary rebuilt in between would hold the old split for the rest of the day.
  it('is invalidated after the contribution record is written', async () => {
    const order: string[] = [];
    addDocMock.mockImplementation(async () => { order.push('record'); return { id: 'new-contribution' }; });
    invalidateOverviewMock.mockImplementation(async (_owner: string, reason: string) => { order.push(reason); });

    await recordPensionContribution(USER_ID, { assetId: FUND_ID, source: 'tfr', amount: 1500, date: CONTRIBUTION_DATE });

    expect(order).toEqual(['record', 'pension_contribution_recorded']);
    expect(invalidateOverviewMock).toHaveBeenCalledWith(USER_ID, 'pension_contribution_recorded');
  });

  it('is invalidated after the contribution record is deleted', async () => {
    const order: string[] = [];
    deleteDocMock.mockImplementation(async () => { order.push('record'); });
    invalidateOverviewMock.mockImplementation(async (_owner: string, reason: string) => { order.push(reason); });

    await deletePensionContribution(makeStoredContribution());

    expect(order).toEqual(['record', 'pension_contribution_deleted']);
    expect(invalidateOverviewMock).toHaveBeenCalledWith(USER_ID, 'pension_contribution_deleted');
  });
});

describe('deletePensionContribution', () => {
  it('should debit the fund and remove the record for a TFR contribution', async () => {
    const contribution = makeStoredContribution({ source: 'tfr', amount: 1500 });

    await deletePensionContribution(contribution);

    expect(updateCashAssetBalanceMock).toHaveBeenCalledWith(FUND_ID, -1500);
    expect(deleteExpenseMock).not.toHaveBeenCalled();
    expect(reconcileTransferDeleteMock).not.toHaveBeenCalled();
    expect(deleteDocMock).toHaveBeenCalledWith({
      collectionName: PENSION_CONTRIBUTIONS_COLLECTION,
      id: 'contribution-1',
    });
  });

  // Mutation: the deleted account asked too — the rules refuse, and the fund keeps a contribution that is gone.
  it('should give the fund leg back alone when the source account was deleted', async () => {
    goneIds.read.mockResolvedValueOnce(new Set([CASH_ID]));
    await deletePensionContribution(makeStoredContribution({ source: 'voluntary', amount: 500, deductible: true, linkedExpenseId: 'transfer-1', sourceCashAssetId: CASH_ID }));
    expect(reconcileTransferDeleteMock).toHaveBeenCalledWith({ originId: undefined, destId: FUND_ID, amount: 500 });
  });

  // Mutation: the presence read inside the best-effort `try` — the record deleted with nothing given back.
  it('should delete nothing when the accounts cannot be read', async () => {
    goneIds.read.mockRejectedValueOnce(new Error('unavailable'));
    await expect(deletePensionContribution(makeStoredContribution({ source: 'voluntary', amount: 500, sourceCashAssetId: CASH_ID }))).rejects.toThrow('unavailable');
    expect(deleteDocMock).not.toHaveBeenCalled();
  });

  it('should reverse the transfer and delete the linked entry for a voluntary contribution', async () => {
    const contribution = makeStoredContribution({
      source: 'voluntary',
      amount: 500,
      deductible: true,
      linkedExpenseId: 'transfer-1',
      sourceCashAssetId: CASH_ID,
    });

    await deletePensionContribution(contribution);

    // Account +amount, fund −amount: the exact mirror of the create.
    expect(reconcileTransferDeleteMock).toHaveBeenCalledWith({
      originId: CASH_ID,
      destId: FUND_ID,
      amount: 500,
    });
    expect(deleteExpenseMock).toHaveBeenCalledWith('transfer-1');
    expect(updateCashAssetBalanceMock).not.toHaveBeenCalled();
    expect(deleteDocMock).toHaveBeenCalledTimes(1);
  });

  it('should still debit the fund when a voluntary record has no source account', async () => {
    const contribution = makeStoredContribution({
      source: 'voluntary',
      amount: 500,
      deductible: true,
      linkedExpenseId: 'transfer-1',
    });

    await deletePensionContribution(contribution);

    expect(reconcileTransferDeleteMock).toHaveBeenCalledWith({
      originId: undefined,
      destId: FUND_ID,
      amount: 500,
    });
  });

  it('should remove the record even when the reversal fails', async () => {
    // The fund may have been deleted by hand — an orphaned record must stay removable.
    updateCashAssetBalanceMock.mockRejectedValueOnce(new Error('asset gone'));
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});

    await expect(deletePensionContribution(makeStoredContribution())).resolves.toBeUndefined();

    expect(deleteDocMock).toHaveBeenCalledTimes(1);
    expect(warnSpy).toHaveBeenCalled();
    warnSpy.mockRestore();
  });
});

describe('recordPensionContribution — destination fund guard', () => {
  /** The nature that touches the fewest collaborators, so a rejection is unambiguous. */
  const tfrInput = {
    assetId: FUND_ID,
    source: 'tfr' as const,
    amount: 500,
    date: CONTRIBUTION_DATE,
    taxYear: 2026,
  };

  it('should refuse a fund whose value is not held in quantity at price 1', async () => {
    // Arrange: the inverted shape — value in the unit price, quantity 1. Crediting it would add 500
    // to the QUANTITY, turning a 29.800 € fund into 29.800 × 501.
    getAssetByIdMock.mockResolvedValue({
      id: FUND_ID,
      name: 'Fondo Pensione',
      type: 'pensionFund',
      quantity: 1,
      currentPrice: 29_800,
    });

    // Act + Assert: the message names the fund and what to do, because it surfaces in a toast.
    await expect(recordPensionContribution(USER_ID, tfrInput)).rejects.toThrow(
      /prezzo unitario di 29800 invece di 1/
    );
  });

  it('should refuse before writing anything at all', async () => {
    getAssetByIdMock.mockResolvedValue({
      id: FUND_ID,
      name: 'Fondo Pensione',
      type: 'pensionFund',
      quantity: 1,
      currentPrice: 45,
    });

    await expect(recordPensionContribution(USER_ID, tfrInput)).rejects.toThrow();

    // The guard runs at the boundary: no value effect, no document, nothing to roll back.
    expect(updateCashAssetBalanceMock).not.toHaveBeenCalled();
    expect(addDocMock).not.toHaveBeenCalled();
  });

  it('should refuse an asset that is not a pension fund', async () => {
    // Reachable through AssetDialog's type change in the other direction.
    getAssetByIdMock.mockResolvedValue({
      id: FUND_ID,
      name: 'Vanguard FTSE All-World',
      type: 'etf',
      quantity: 100,
      currentPrice: 1,
    });

    await expect(recordPensionContribution(USER_ID, tfrInput)).rejects.toThrow(/Fondo Pensione/);
    expect(updateCashAssetBalanceMock).not.toHaveBeenCalled();
  });

  it('should refuse a fund that no longer exists', async () => {
    getAssetByIdMock.mockResolvedValue(null);

    await expect(recordPensionContribution(USER_ID, tfrInput)).rejects.toThrow(/non è stato trovato/);
    expect(addDocMock).not.toHaveBeenCalled();
  });

  it('should let a correctly shaped fund through', async () => {
    // The regression guard for the guard: price 1 with the value in quantity must still work.
    await expect(recordPensionContribution(USER_ID, tfrInput)).resolves.toBe('new-contribution');
    expect(updateCashAssetBalanceMock).toHaveBeenCalledWith(FUND_ID, 500);
  });
});
