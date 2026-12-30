import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
import type { Asset } from '@/types/assets';

vi.mock('server-only', () => ({}));
vi.mock('@/lib/firebase/config', () => ({
  auth: {
    currentUser: null,
  },
  db: {},
}));

const {
  verifyIdTokenMock,
  verifySessionCookieMock,
  getAllDividendsMock,
  getDividendByIdMock,
  deleteDividendMock,
  updateUserAssetPricesMock,
  updateExpenseFromDividendMock,
  deleteExpenseForDividendMock,
  getSettingsMock,
  getCategoryByIdMock,
  assetsWhereGetMock,
  monthlySnapshotsGetMock,
  expensesGetMock,
  assetAllocationTargetsDocGetMock,
  snapshotDocGetMock,
  snapshotDocSetMock,
  dailyMonthSetMock,
  dailyMonthKeys,
  overviewSummaryDocGetMock,
  overviewSummaryDocSetMock,
  storicoSummaryDocGetMock,
  analisiSummaryDocGetMock,
  accountAccessDocGetMock,
  goalBasedInvestingDocGetMock,
  goalBasedInvestingDocSetMock,
  runTransactionMock,
  getQuoteMock,
  getBondPriceByIsinMock,
} = vi.hoisted(() => ({
  verifyIdTokenMock: vi.fn(),
  verifySessionCookieMock: vi.fn(),
  getAllDividendsMock: vi.fn(),
  getDividendByIdMock: vi.fn(),
  deleteDividendMock: vi.fn(),
  updateUserAssetPricesMock: vi.fn(),
  updateExpenseFromDividendMock: vi.fn(),
  deleteExpenseForDividendMock: vi.fn(),
  getSettingsMock: vi.fn(),
  getCategoryByIdMock: vi.fn(),
  assetsWhereGetMock: vi.fn(),
  monthlySnapshotsGetMock: vi.fn(),
  expensesGetMock: vi.fn(),
  assetAllocationTargetsDocGetMock: vi.fn(),
  snapshotDocGetMock: vi.fn(),
  snapshotDocSetMock: vi.fn(),
  dailyMonthSetMock: vi.fn(),
  dailyMonthKeys: [] as string[],
  overviewSummaryDocGetMock: vi.fn(),
  overviewSummaryDocSetMock: vi.fn(),
  storicoSummaryDocGetMock: vi.fn(),
  analisiSummaryDocGetMock: vi.fn(),
  accountAccessDocGetMock: vi.fn(),
  goalBasedInvestingDocGetMock: vi.fn(),
  goalBasedInvestingDocSetMock: vi.fn(),
  runTransactionMock: vi.fn(),
  getQuoteMock: vi.fn(),
  getBondPriceByIsinMock: vi.fn(),
}));

vi.mock('@/lib/firebase/admin', () => ({
  adminAuth: {
    verifyIdToken: verifyIdTokenMock,
    verifySessionCookie: verifySessionCookieMock,
  },
  adminDb: {
    // POST /api/goals appends inside a transaction: the fake hands the callback a tx
    // whose get/set proxy the same doc mocks the rest of the file already asserts on.
    runTransaction: runTransactionMock,
    collection: vi.fn((name: string) => {
      const createQueryChain = (finalGetMock: ReturnType<typeof vi.fn>) => {
        const chain = {
          where: vi.fn(() => chain),
          orderBy: vi.fn(() => chain),
          get: finalGetMock,
        };

        return chain;
      };

      if (name === 'assets') {
        return createQueryChain(assetsWhereGetMock);
      }

      if (name === 'monthly-snapshots') {
        return {
          where: vi.fn(() => {
            const chain = {
              orderBy: vi.fn(() => chain),
              get: monthlySnapshotsGetMock,
            };

            return chain;
          }),
          doc: vi.fn(() => ({
            get: snapshotDocGetMock,
            set: snapshotDocSetMock,
          })),
        };
      }

      if (name === 'expenses') {
        return createQueryChain(expensesGetMock);
      }

      // The daily archive: dailySnapshots/{uid}/months/{YYYY-MM}, the month key recorded.
      if (name === 'dailySnapshots') {
        return {
          doc: vi.fn(() => ({
            collection: vi.fn(() => ({
              doc: vi.fn((monthKey: string) => {
                dailyMonthKeys.push(monthKey);
                return { set: dailyMonthSetMock };
              }),
            })),
          })),
        };
      }

      if (name === 'assetAllocationTargets') {
        return {
          doc: vi.fn(() => ({
            get: assetAllocationTargetsDocGetMock,
          })),
        };
      }

      if (name === 'goalBasedInvesting') {
        return {
          doc: vi.fn(() => ({
            get: goalBasedInvestingDocGetMock,
            set: goalBasedInvestingDocSetMock,
          })),
        };
      }

      if (name === 'dashboardOverviewSummaries') {
        return {
          doc: vi.fn(() => ({
            get: overviewSummaryDocGetMock,
            set: overviewSummaryDocSetMock,
          })),
        };
      }

      if (name === 'storicoSummaries') {
        return { doc: vi.fn((id: string) => ({ get: () => storicoSummaryDocGetMock(id), set: vi.fn() })) };
      }

      if (name === 'analisiSummaries') {
        return { doc: vi.fn((id: string) => ({ get: () => analisiSummaryDocGetMock(id), set: vi.fn() })) };
      }

      // Delegated-access lookup performed by assertCanAccessAccount when the
      // caller's uid differs from the requested owner.
      if (name === 'account-access') {
        return {
          doc: vi.fn(() => ({
            get: accountAccessDocGetMock,
          })),
        };
      }

      throw new Error(`Unexpected collection: ${name}`);
    }),
  },
}));

vi.mock('@/lib/services/dividendService', () => ({
  getAllDividends: getAllDividendsMock,
  getDividendsByAsset: vi.fn(),
  getDividendsByDateRange: vi.fn(),
  createDividend: vi.fn(),
  deleteUpcomingCouponsForAsset: vi.fn(),
  deleteUpcomingFinalPremiumForAsset: vi.fn(),
  getDividendById: getDividendByIdMock,
  updateDividend: vi.fn(),
  deleteDividend: deleteDividendMock,
}));

vi.mock('@/lib/services/dividendIncomeService', () => ({
  createExpenseFromDividend: vi.fn(),
  updateExpenseFromDividend: updateExpenseFromDividendMock,
  deleteExpenseForDividend: deleteExpenseForDividendMock,
}));

vi.mock('@/lib/services/assetAllocationService', () => ({
  calculateCurrentAllocation: vi.fn(() => ({
    byAssetClass: {
      equity: 1000,
    },
  })),
  getSettings: getSettingsMock,
}));

vi.mock('@/lib/services/expenseCategoryService', () => ({
  getCategoryById: getCategoryByIdMock,
}));

vi.mock('@/lib/helpers/priceUpdater', () => ({
  updateUserAssetPrices: updateUserAssetPricesMock,
}));

// Without this mock, the quote route's server-side USD→EUR pre-conversion reaches the
// real Frankfurter API from inside the test — usually fast enough to pass, occasionally
// slow enough under full-suite load to time the test out.
vi.mock('@/lib/services/currencyConversionService', () => ({
  convertToEur: vi.fn().mockResolvedValue(185),
}));

vi.mock('@/lib/services/yahooFinanceService', () => ({
  getQuote: getQuoteMock,
}));

vi.mock('@/lib/services/borsaItalianaBondScraperService', () => ({
  getBondPriceByIsin: getBondPriceByIsinMock,
}));

// Use importOriginal so any new exports from assetService are included automatically.
// Only override the functions whose return values matter for the route tests.
vi.mock('@/lib/services/assetService', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/services/assetService')>();
  return {
    ...actual,
    calculateAssetValue: vi.fn((asset: Asset) => asset.quantity * asset.currentPrice),
    calculateTotalValue: vi.fn(() => 1000),
    calculateLiquidNetWorth: vi.fn(() => 700),
    calculateIlliquidNetWorth: vi.fn(() => 300),
    calculateFIRENetWorth: vi.fn(() => 900),
    calculateTotalEstimatedTaxes: vi.fn(() => 0),
    calculateLiquidEstimatedTaxes: vi.fn(() => 0),
    calculateNetTotal: vi.fn(() => 1000),
    calculateTotalUnrealizedGains: vi.fn(() => 0),
    calculatePortfolioWeightedTER: vi.fn(() => 0),
    calculateAnnualPortfolioCost: vi.fn(() => 0),
    calculateStampDuty: vi.fn(() => 0),
  };
});

vi.mock('@/lib/utils/dateHelpers', async () => {
  const actual = await vi.importActual<typeof import('@/lib/utils/dateHelpers')>('@/lib/utils/dateHelpers');

  return {
    ...actual,
    getItalyMonthYear: vi.fn(() => ({ month: 4, year: 2026 })),
  };
});

import { POST as createGoalRoute, PATCH as updateGoalRoute } from '@/app/api/goals/route';
import { GET as getDividendsRoute } from '@/app/api/dividends/route';
import { DELETE as deleteDividendRoute } from '@/app/api/dividends/[dividendId]/route';
import { POST as updatePricesRoute } from '@/app/api/prices/update/route';
import { GET as priceQuoteRoute } from '@/app/api/prices/quote/route';
import { GET as bondQuoteRoute } from '@/app/api/prices/bond-quote/route';
import { POST as snapshotRoute } from '@/app/api/portfolio/snapshot/route';
import { GET as dashboardOverviewRoute } from '@/app/api/dashboard/overview/route';
import { POST as invalidateDashboardOverviewRoute } from '@/app/api/dashboard/overview/invalidate/route';
import { GET as storicoSummaryRoute } from '@/app/api/history/summary/route';
import { GET as analisiSummaryRoute } from '@/app/api/analisi/summary/route';
import { DASHBOARD_OVERVIEW_SOURCE_VERSION } from '@/lib/services/dashboardOverviewConstants';
import { ANALISI_SUMMARY_SOURCE_VERSION, STORICO_SUMMARY_SOURCE_VERSION } from '@/lib/services/pageSummaryKinds';

function createJsonRequest(
  url: string,
  {
    method = 'GET',
    body,
    headers,
  }: {
    method?: string;
    body?: unknown;
    headers?: Record<string, string>;
  } = {}
): NextRequest {
  return new NextRequest(url, {
    method,
    headers: {
      ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      ...headers,
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
}

describe('Private API route auth', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    process.env.CRON_SECRET = 'test-cron-secret';

    verifyIdTokenMock.mockResolvedValue({ uid: 'user-1', registered: true });
    // Default: no delegated-access grant exists, so a caller acting on another
    // user's account is denied (403) unless a test opts into membership.
    accountAccessDocGetMock.mockResolvedValue({ exists: false, data: () => undefined });
    getAllDividendsMock.mockResolvedValue([]);
    getDividendByIdMock.mockResolvedValue(null);
    updateUserAssetPricesMock.mockResolvedValue({
      success: true,
      message: 'ok',
      updatedCount: 1,
      failedTickers: [],
    });

    assetsWhereGetMock.mockResolvedValue({
      empty: false,
      docs: [
        {
          id: 'asset-1',
          data: () => ({
            userId: 'user-1',
            ticker: 'VWCE',
            name: 'Vanguard FTSE All-World',
            quantity: 10,
            currentPrice: 100,
          }),
        },
      ],
    });

    // `data()` matters: the route carries the user-authored fields of the stored
    // snapshot (the Storico note) across its full-replace write.
    snapshotDocGetMock.mockResolvedValue({ exists: false, data: () => undefined });
    snapshotDocSetMock.mockResolvedValue(undefined);
    dailyMonthSetMock.mockResolvedValue(undefined);
    dailyMonthKeys.length = 0;
    overviewSummaryDocGetMock.mockResolvedValue({ exists: false });
    overviewSummaryDocSetMock.mockResolvedValue(undefined);
    goalBasedInvestingDocGetMock.mockResolvedValue({ exists: false });
    goalBasedInvestingDocSetMock.mockReturnValue(undefined);
    runTransactionMock.mockImplementation((callback: (tx: unknown) => Promise<unknown>) =>
      callback({
        get: (ref: { get: () => unknown }) => ref.get(),
        set: (ref: { set: (data: unknown) => void }, data: unknown) => ref.set(data),
      })
    );
    monthlySnapshotsGetMock.mockResolvedValue({
      docs: [],
    });
    expensesGetMock.mockResolvedValue({
      docs: [],
    });
    assetAllocationTargetsDocGetMock.mockResolvedValue({
      exists: false,
    });
  });

  // ── POST /api/goals (assistant goal proposal → Conferma) ──────────────────
  //
  // The security-guard pair: the SAME request shape against the caller's own account
  // (must succeed) and against someone else's (must fail). A negative test alone would
  // pass just as well against a route that never writes anything.

  it('creates a goal for the authenticated user\'s own account', async () => {
    const response = await createGoalRoute(
      createJsonRequest('http://localhost/api/goals', {
        method: 'POST',
        body: {
          userId: 'user-1',
          goal: { name: 'Acquisto Casa', priority: 'alta', targetAmount: 100000 },
        },
        headers: { Authorization: 'Bearer valid-token' },
      })
    );

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toMatchObject({
      goal: { name: 'Acquisto Casa', priority: 'alta', targetAmount: 100000 },
    });
    expect(goalBasedInvestingDocSetMock).toHaveBeenCalledTimes(1);
  });

  it('returns 403 when creating a goal on another user\'s account', async () => {
    const response = await createGoalRoute(
      createJsonRequest('http://localhost/api/goals', {
        method: 'POST',
        body: {
          userId: 'user-2',
          goal: { name: 'Acquisto Casa', priority: 'alta', targetAmount: 100000 },
        },
        headers: { Authorization: 'Bearer valid-token' },
      })
    );

    expect(response.status).toBe(403);
    await expect(response.json()).resolves.toEqual({
      error: 'Authenticated user does not have access to requested account',
    });
    expect(goalBasedInvestingDocSetMock).not.toHaveBeenCalled();
  });

  it('returns 401 for goal creation without Authorization header', async () => {
    const response = await createGoalRoute(
      createJsonRequest('http://localhost/api/goals', {
        method: 'POST',
        body: { userId: 'user-1', goal: { name: 'Acquisto Casa', priority: 'alta' } },
      })
    );

    expect(response.status).toBe(401);
    expect(goalBasedInvestingDocSetMock).not.toHaveBeenCalled();
  });

  it('returns 400 for a goal whose recommended allocation does not total 100', async () => {
    const response = await createGoalRoute(
      createJsonRequest('http://localhost/api/goals', {
        method: 'POST',
        body: {
          userId: 'user-1',
          goal: {
            name: 'Acquisto Casa',
            priority: 'alta',
            recommendedAllocation: { equity: 60, bonds: 20 },
          },
        },
        headers: { Authorization: 'Bearer valid-token' },
      })
    );

    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toMatchObject({ error: 'Invalid request' });
    expect(goalBasedInvestingDocSetMock).not.toHaveBeenCalled();
  });

  it('appends to the existing goals instead of replacing them', async () => {
    goalBasedInvestingDocGetMock.mockResolvedValue({
      exists: true,
      data: () => ({
        goals: [{ id: 'existing', name: 'Pensione', priority: 'media', color: '#3B82F6' }],
        assignments: [{ goalId: 'existing', assetId: 'asset-1', percentage: 50 }],
      }),
    });

    const response = await createGoalRoute(
      createJsonRequest('http://localhost/api/goals', {
        method: 'POST',
        body: { userId: 'user-1', goal: { name: 'Auto', priority: 'bassa' } },
        headers: { Authorization: 'Bearer valid-token' },
      })
    );

    expect(response.status).toBe(200);
    const written = goalBasedInvestingDocSetMock.mock.calls[0][0] as {
      goals: { name: string; color: string }[];
      assignments: unknown[];
    };
    expect(written.goals.map((g) => g.name)).toEqual(['Pensione', 'Auto']);
    // Assignments belong to the other goal and must survive the whole-document rewrite.
    expect(written.assignments).toHaveLength(1);
    // A colour already in use is skipped, or two goals would be the same hue everywhere.
    expect(written.goals[1].color).not.toBe(written.goals[0].color);
  });

  // ── The quotas on a creation, and PATCH /api/goals (the «Modifica» card, 2026-10-20) ─────

  it('writes the quotas a creation carries beside the new goal', async () => {
    goalBasedInvestingDocGetMock.mockResolvedValue({ exists: false });
    const response = await createGoalRoute(
      createJsonRequest('http://localhost/api/goals', {
        method: 'POST',
        body: { userId: 'user-1', goal: { name: 'Auto', priority: 'bassa' }, assignments: [{ assetId: 'asset-1', percentage: 40 }] },
        headers: { Authorization: 'Bearer valid-token' },
      })
    );
    expect(response.status).toBe(200);
    const written = goalBasedInvestingDocSetMock.mock.calls[0][0] as { goals: { id: string }[]; assignments: { goalId: string; assetId: string; percentage: number }[] };
    expect(written.assignments).toEqual([{ goalId: written.goals[0].id, assetId: 'asset-1', percentage: 40 }]);
  });

  it('refuses quotas that pass the whole of one instrument', async () => {
    const response = await createGoalRoute(
      createJsonRequest('http://localhost/api/goals', {
        method: 'POST',
        body: { userId: 'user-1', goal: { name: 'Auto', priority: 'bassa' }, assignments: [{ assetId: 'asset-1', percentage: 70 }, { assetId: 'asset-1', percentage: 40 }] },
        headers: { Authorization: 'Bearer valid-token' },
      })
    );
    expect(response.status).toBe(400);
    expect(goalBasedInvestingDocSetMock).not.toHaveBeenCalled();
  });

  it('rewrites one goal in place, keeps its colour, replaces its quotas and leaves the others', async () => {
    goalBasedInvestingDocGetMock.mockResolvedValue({
      exists: true,
      data: () => ({
        goals: [
          { id: 'g-casa', name: 'Casa', priority: 'media', color: '#3B82F6', targetAmount: 50000, targetDate: '2031-06-01' },
          { id: 'g-auto', name: 'Auto', priority: 'bassa', color: '#EF4444' },
        ],
        assignments: [
          { goalId: 'g-casa', assetId: 'asset-1', percentage: 50 },
          { goalId: 'g-auto', assetId: 'asset-2', percentage: 20 },
        ],
      }),
    });

    const response = await updateGoalRoute(
      createJsonRequest('http://localhost/api/goals', {
        method: 'PATCH',
        body: {
          userId: 'user-1',
          goalId: 'g-casa',
          goal: { name: 'Casa nuova', priority: 'alta', targetAmount: 60000 },
          assignments: [{ assetId: 'asset-3', percentage: 100 }],
        },
        headers: { Authorization: 'Bearer valid-token' },
      })
    );

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toMatchObject({ goal: { id: 'g-casa', name: 'Casa nuova', priority: 'alta', targetAmount: 60000, color: '#3B82F6' } });
    const written = goalBasedInvestingDocSetMock.mock.calls[0][0] as {
      goals: { id: string; name: string; targetDate?: string }[];
      assignments: { goalId: string; assetId: string }[];
    };
    expect(written.goals.map((g) => g.name)).toEqual(['Casa nuova', 'Auto']);
    // The proposal replaces the goal's fields: the deadline it dropped is gone.
    expect(written.goals[0].targetDate).toBeUndefined();
    expect(written.assignments).toEqual([
      { goalId: 'g-auto', assetId: 'asset-2', percentage: 20 },
      { goalId: 'g-casa', assetId: 'asset-3', percentage: 100 },
    ]);
  });

  it('leaves the quotas alone when the update carries none, and answers 404 for a goal that is gone', async () => {
    goalBasedInvestingDocGetMock.mockResolvedValue({
      exists: true,
      data: () => ({ goals: [{ id: 'g-casa', name: 'Casa', priority: 'media', color: '#3B82F6' }], assignments: [{ goalId: 'g-casa', assetId: 'asset-1', percentage: 50 }] }),
    });
    const kept = await updateGoalRoute(
      createJsonRequest('http://localhost/api/goals', {
        method: 'PATCH',
        body: { userId: 'user-1', goalId: 'g-casa', goal: { name: 'Casa', priority: 'alta' } },
        headers: { Authorization: 'Bearer valid-token' },
      })
    );
    expect(kept.status).toBe(200);
    const written = goalBasedInvestingDocSetMock.mock.calls[0][0] as { assignments: unknown[] };
    expect(written.assignments).toEqual([{ goalId: 'g-casa', assetId: 'asset-1', percentage: 50 }]);

    const gone = await updateGoalRoute(
      createJsonRequest('http://localhost/api/goals', {
        method: 'PATCH',
        body: { userId: 'user-1', goalId: 'g-nope', goal: { name: 'X', priority: 'alta' } },
        headers: { Authorization: 'Bearer valid-token' },
      })
    );
    expect(gone.status).toBe(404);
  });

  it("refuses an update on another user's account", async () => {
    const response = await updateGoalRoute(
      createJsonRequest('http://localhost/api/goals', {
        method: 'PATCH',
        body: { userId: 'user-2', goalId: 'g-casa', goal: { name: 'Casa', priority: 'alta' } },
        headers: { Authorization: 'Bearer valid-token' },
      })
    );
    expect(response.status).toBe(403);
    expect(goalBasedInvestingDocSetMock).not.toHaveBeenCalled();
  });

  it('returns 401 for private dividends route without Authorization header', async () => {
    const response = await getDividendsRoute(
      createJsonRequest('http://localhost/api/dividends?userId=user-1')
    );

    expect(response.status).toBe(401);
    await expect(response.json()).resolves.toEqual({
      error: 'Missing Authorization bearer token',
    });
    expect(getAllDividendsMock).not.toHaveBeenCalled();
  });

  it('returns 403 when a valid token targets another userId', async () => {
    const response = await getDividendsRoute(
      createJsonRequest('http://localhost/api/dividends?userId=user-2', {
        headers: {
          Authorization: 'Bearer valid-token',
        },
      })
    );

    expect(response.status).toBe(403);
    await expect(response.json()).resolves.toEqual({
      error: 'Authenticated user does not have access to requested account',
    });
    expect(verifyIdTokenMock).toHaveBeenCalledWith('valid-token');
    expect(getAllDividendsMock).not.toHaveBeenCalled();
  });

  it('allows a matching authenticated user on dividends route', async () => {
    getAllDividendsMock.mockResolvedValue([{ id: 'div-1' }]);

    const response = await getDividendsRoute(
      createJsonRequest('http://localhost/api/dividends?userId=user-1', {
        headers: {
          Authorization: 'Bearer valid-token',
        },
      })
    );

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toMatchObject({
      success: true,
      count: 1,
    });
    expect(getAllDividendsMock).toHaveBeenCalledWith('user-1');
  });

  it('returns 401 for dashboard overview without Authorization header', async () => {
    const response = await dashboardOverviewRoute(
      createJsonRequest('http://localhost/api/dashboard/overview')
    );

    expect(response.status).toBe(401);
    await expect(response.json()).resolves.toEqual({
      error: 'Missing Authorization bearer token',
    });
    expect(overviewSummaryDocGetMock).not.toHaveBeenCalled();
  });

  it('allows a matching authenticated user on dashboard overview route', async () => {
    overviewSummaryDocGetMock.mockResolvedValue({
      exists: true,
      data: () => ({
        payload: {
          metrics: {
            totalValue: 1234,
            liquidNetWorth: 800,
            illiquidNetWorth: 434,
            netTotal: 1200,
            liquidNetTotal: 780,
            unrealizedGains: 50,
            estimatedTaxes: 20,
            portfolioTER: 0.25,
            annualPortfolioCost: 12,
            annualStampDuty: 3,
          },
          variations: {
            monthly: null,
            yearly: null,
          },
          expenseStats: null,
          charts: {
            assetClassData: [],
            assetData: [],
            liquidityData: [],
          },
          flags: {
            assetCount: 1,
            hasCostBasisTracking: false,
            hasTERTracking: true,
            hasStampDuty: true,
            currentMonthSnapshotExists: false,
          },
        },
        updatedAt: new Date(),
        computedAt: new Date(),
        sourceVersion: DASHBOARD_OVERVIEW_SOURCE_VERSION,
        invalidatedAt: null,
      }),
    });

    const response = await dashboardOverviewRoute(
      createJsonRequest('http://localhost/api/dashboard/overview?userId=user-1', {
        headers: {
          Authorization: 'Bearer valid-token',
        },
      })
    );

    expect(response.status).toBe(200);
    // Server-Timing: the production latency of the route, readable in DevTools.
    const serverTiming = response.headers.get('Server-Timing') ?? '';
    expect(serverTiming).toMatch(/^auth;dur=[\d.]+, db;dur=[\d.]+, compute;dur=[\d.]+, total;dur=[\d.]+, source;desc=materialized$/);
    await expect(response.json()).resolves.toMatchObject({
      metrics: {
        totalValue: 1234,
      },
      freshness: {
        source: 'materialized_summary',
        sourceVersion: DASHBOARD_OVERVIEW_SOURCE_VERSION,
        stale: false,
      },
    });
    expect(verifyIdTokenMock).toHaveBeenCalledWith('valid-token');
    expect(overviewSummaryDocGetMock).toHaveBeenCalledTimes(1);
  });

  // The session cookie says who is signed in to a server PAGE. Taken here, any site's request would carry it.
  it('refuses the session cookie alone, and does not even read it', async () => {
    overviewSummaryDocGetMock.mockResolvedValue({
      exists: true,
      data: () => ({
        payload: { metrics: { totalValue: 1234 }, flags: {} },
        updatedAt: new Date(),
        computedAt: new Date(),
        sourceVersion: DASHBOARD_OVERVIEW_SOURCE_VERSION,
        invalidatedAt: null,
      }),
    });
    verifySessionCookieMock.mockResolvedValue({ uid: 'user-1', registered: true, iat: 1, exp: 2 });
    const askWith = (headers: Record<string, string>) =>
      dashboardOverviewRoute(createJsonRequest('http://localhost/api/dashboard/overview?userId=user-1', { headers }));

    expect((await askWith({ Authorization: 'Bearer valid-token' })).status).toBe(200);
    expect((await askWith({ cookie: '__Host-nwt-session=a-good-one' })).status).toBe(401);
    verifyIdTokenMock.mockResolvedValueOnce({ uid: 'user-1' });
    expect((await askWith({ Authorization: 'Bearer unregistered', cookie: '__Host-nwt-session=a-good-one' })).status).toBe(403);
    expect(verifySessionCookieMock).not.toHaveBeenCalled();
  });

  // ── The page summaries: the same request against one's own account, a shared one and a stranger's ──
  describe.each([
    { page: 'history', route: storicoSummaryRoute, docGet: storicoSummaryDocGetMock, sourceVersion: STORICO_SUMMARY_SOURCE_VERSION },
    { page: 'analisi', route: analisiSummaryRoute, docGet: analisiSummaryDocGetMock, sourceVersion: ANALISI_SUMMARY_SOURCE_VERSION },
  ])('GET /api/$page/summary', ({ page, route, docGet, sourceVersion }) => {
    const askFor = (userId: string | null, token: string | null = 'valid-token') =>
      route(
        createJsonRequest(`http://localhost/api/${page}/summary${userId ? `?userId=${userId}` : ''}`, {
          headers: token ? { Authorization: `Bearer ${token}` } : {},
        })
      );

    beforeEach(() => {
      docGet.mockResolvedValue({
        exists: true,
        data: () => ({
          payload: { verdict: { headline: 'Tenuto.', tone: 'neutral', sentence: [] }, strip: [], evoluzione: null },
          updatedAt: new Date(),
          computedAt: new Date(),
          sourceVersion,
          invalidatedAt: null,
        }),
      });
    });

    it('answers the owner, says how long it took and lets no cache keep it', async () => {
      const response = await askFor('user-1');
      expect(response.status).toBe(200);
      expect(response.headers.get('Cache-Control')).toBe('private, no-store');
      expect(response.headers.get('Server-Timing')).toMatch(/^auth;dur=[\d.]+, db;dur=[\d.]+, compute;dur=[\d.]+, total;dur=[\d.]+, source;desc=materialized$/);
      await expect(response.json()).resolves.toMatchObject({ verdict: { headline: 'Tenuto.' }, freshness: { source: 'materialized_summary' } });
    });

    it('answers a member of the account, on the owner’s id', async () => {
      accountAccessDocGetMock.mockResolvedValue({ exists: true, data: () => ({ memberUids: ['user-1'] }) });
      expect((await askFor('user-2')).status).toBe(200);
      expect(docGet).toHaveBeenCalledExactlyOnceWith('user-2');
    });

    it.each([
      ['401 without a token', 'user-1', null, 401],
      ['403 for the account of somebody else', 'user-2', 'valid-token', 403],
    ])('answers %s, and reads nothing', async (_name, userId, token, status) => {
      expect((await askFor(userId, token)).status).toBe(status);
      expect(docGet).not.toHaveBeenCalled();
    });

    // Never the token's own account in its place.
    it('refuses a request that names no account', async () => {
      const response = await askFor(null);
      expect(response.status).toBeGreaterThanOrEqual(400);
      expect(response.status).toBeLessThan(500);
      expect(docGet).not.toHaveBeenCalled();
    });

    it('says 500 without the reason when a read fails', async () => {
      const error = vi.spyOn(console, 'error').mockImplementation(() => {});
      docGet.mockRejectedValue(new Error('offline'));
      const response = await askFor('user-1');
      expect(response.status).toBe(500);
      await expect(response.json()).resolves.toEqual({ error: `Failed to fetch ${page} summary` });
      error.mockRestore();
    });
  });

  it('returns 403 when deleting a dividend owned by another user', async () => {
    getDividendByIdMock.mockResolvedValue({
      id: 'div-1',
      userId: 'user-2',
      expenseId: undefined,
    });

    const response = await deleteDividendRoute(
      createJsonRequest('http://localhost/api/dividends/div-1', {
        method: 'DELETE',
        headers: {
          Authorization: 'Bearer valid-token',
        },
      }),
      { params: Promise.resolve({ dividendId: 'div-1' }) }
    );

    expect(response.status).toBe(403);
    await expect(response.json()).resolves.toEqual({
      error: 'Authenticated user does not have access to requested account',
    });
    expect(deleteDividendMock).not.toHaveBeenCalled();
    expect(deleteExpenseForDividendMock).not.toHaveBeenCalled();
  });

  it('allows price updates for the authenticated user', async () => {
    const response = await updatePricesRoute(
      createJsonRequest('http://localhost/api/prices/update', {
        method: 'POST',
        body: { userId: 'user-1' },
        headers: {
          Authorization: 'Bearer valid-token',
        },
      })
    );

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({
      success: true,
      message: 'ok',
      updatedCount: 1,
      failedTickers: [],
    });
    expect(updateUserAssetPricesMock).toHaveBeenCalledWith('user-1');
  });

  it('returns 403 on price update when token and userId do not match', async () => {
    const response = await updatePricesRoute(
      createJsonRequest('http://localhost/api/prices/update', {
        method: 'POST',
        body: { userId: 'user-2' },
        headers: {
          Authorization: 'Bearer valid-token',
        },
      })
    );

    expect(response.status).toBe(403);
    await expect(response.json()).resolves.toEqual({
      error: 'Authenticated user does not have access to requested account',
    });
    expect(updateUserAssetPricesMock).not.toHaveBeenCalled();
  });

  it('invalidates the overview summary via authenticated route', async () => {
    const response = await invalidateDashboardOverviewRoute(
      createJsonRequest('http://localhost/api/dashboard/overview/invalidate', {
        method: 'POST',
        body: { ownerId: 'user-1', reason: 'expense_created' },
        headers: {
          Authorization: 'Bearer valid-token',
        },
      })
    );

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({ ok: true });
    expect(verifyIdTokenMock).toHaveBeenCalledWith('valid-token');
    expect(overviewSummaryDocSetMock).toHaveBeenCalledTimes(1);
    expect(overviewSummaryDocSetMock).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: 'user-1',
        lastInvalidationReason: 'expense_created',
      }),
      { merge: true }
    );
  });

  it('returns 401 for price quote route without Authorization header', async () => {
    const response = await priceQuoteRoute(
      createJsonRequest('http://localhost/api/prices/quote?ticker=AAPL')
    );

    expect(response.status).toBe(401);
    await expect(response.json()).resolves.toEqual({
      error: 'Missing Authorization bearer token',
    });
    expect(getQuoteMock).not.toHaveBeenCalled();
  });

  it('returns 200 for price quote route with valid token', async () => {
    getQuoteMock.mockResolvedValue({
      ticker: 'AAPL',
      price: 200,
      currency: 'USD',
    });

    const response = await priceQuoteRoute(
      createJsonRequest('http://localhost/api/prices/quote?ticker=AAPL', {
        headers: { Authorization: 'Bearer valid-token' },
      })
    );

    expect(response.status).toBe(200);
    expect(verifyIdTokenMock).toHaveBeenCalledWith('valid-token');
    expect(getQuoteMock).toHaveBeenCalledWith('AAPL');
  });

  it('returns 401 for bond quote route without Authorization header', async () => {
    const response = await bondQuoteRoute(
      createJsonRequest('http://localhost/api/prices/bond-quote?isin=IT0005672024')
    );

    expect(response.status).toBe(401);
    await expect(response.json()).resolves.toEqual({
      error: 'Missing Authorization bearer token',
    });
    expect(getBondPriceByIsinMock).not.toHaveBeenCalled();
  });

  it('returns 200 for bond quote route with valid token', async () => {
    getBondPriceByIsinMock.mockResolvedValue({
      isin: 'IT0005672024',
      price: 98.5,
      currency: 'EUR',
      priceType: 'ultimo',
    });

    const response = await bondQuoteRoute(
      createJsonRequest('http://localhost/api/prices/bond-quote?isin=IT0005672024', {
        headers: { Authorization: 'Bearer valid-token' },
      })
    );

    expect(response.status).toBe(200);
    expect(verifyIdTokenMock).toHaveBeenCalledWith('valid-token');
    expect(getBondPriceByIsinMock).toHaveBeenCalledWith('IT0005672024');
  });

  it('returns 400 for price quote with malformed ticker', async () => {
    const response = await priceQuoteRoute(
      createJsonRequest('http://localhost/api/prices/quote?ticker=VOO%20ETF%3BDROP', {
        headers: { Authorization: 'Bearer valid-token' },
      })
    );

    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toMatchObject({ error: 'Invalid request' });
    expect(getQuoteMock).not.toHaveBeenCalled();
  });

  it('returns 400 for bond quote with malformed ISIN', async () => {
    const response = await bondQuoteRoute(
      createJsonRequest('http://localhost/api/prices/bond-quote?isin=INVALID', {
        headers: { Authorization: 'Bearer valid-token' },
      })
    );

    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toMatchObject({ error: 'Invalid request' });
    expect(getBondPriceByIsinMock).not.toHaveBeenCalled();
  });

  it('returns 400 for snapshot with out-of-range month', async () => {
    const response = await snapshotRoute(
      createJsonRequest('http://localhost/api/portfolio/snapshot', {
        method: 'POST',
        body: {
          userId: 'user-1',
          cronSecret: 'test-cron-secret',
          month: 13,
        },
      })
    );

    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toMatchObject({ error: 'Invalid request' });
    expect(snapshotDocSetMock).not.toHaveBeenCalled();
  });

  it('allows snapshot creation for cron callers using cronSecret without Firebase auth', async () => {
    const response = await snapshotRoute(
      createJsonRequest('http://localhost/api/portfolio/snapshot', {
        method: 'POST',
        body: {
          userId: 'user-1',
          cronSecret: 'test-cron-secret',
        },
      })
    );

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toMatchObject({
      success: true,
      snapshotId: 'user-1-2026-4',
    });
    expect(verifyIdTokenMock).not.toHaveBeenCalled();
    expect(snapshotDocSetMock).toHaveBeenCalledTimes(1);
  });

  it('keeps the Storico note of the snapshot it overwrites', async () => {
    // The cron rewrites the CURRENT month every evening with a full `.set()`, so before
    // 2026-09-07 a note typed on Storico lasted exactly until that night.
    snapshotDocGetMock.mockResolvedValue({
      exists: true,
      data: () => ({ userId: 'user-1', totalNetWorth: 1, note: 'ornitorinco' }),
    });

    await snapshotRoute(
      createJsonRequest('http://localhost/api/portfolio/snapshot', {
        method: 'POST',
        body: { userId: 'user-1', cronSecret: 'test-cron-secret' },
      })
    );

    const written = snapshotDocSetMock.mock.calls[0][0];
    expect(written.note).toBe('ornitorinco');
    // The recomputed half is still replaced, never merged with the stored document.
    expect(written.totalNetWorth).not.toBe(1);
  });

  // ── The daily archive beside the monthly snapshot (2026-11-23) ────────────

  describe('the daily row', () => {
    beforeEach(() => {
      // getItalyMonthYear is mocked to April 2026; getItalyDateIso is real and reads this clock.
      vi.useFakeTimers({ toFake: ['Date'] });
      vi.setSystemTime(new Date('2026-04-23T16:00:00Z'));
    });

    afterEach(() => {
      vi.useRealTimers();
    });

    // Seen red with `{ merge: true }` in the store.
    it('files today under days.DD of its month, replacing only that day', async () => {
      const response = await snapshotRoute(
        createJsonRequest('http://localhost/api/portfolio/snapshot', {
          method: 'POST',
          body: { userId: 'user-1', cronSecret: 'test-cron-secret' },
        })
      );

      expect(response.status).toBe(200);
      await expect(response.json()).resolves.toMatchObject({ success: true, data: { dailyWritten: true } });
      expect(dailyMonthKeys).toEqual(['2026-04']);
      expect(dailyMonthSetMock).toHaveBeenCalledTimes(1);
      const [document, options] = dailyMonthSetMock.mock.calls[0];
      expect(Object.keys(document.days)).toEqual(['23']);
      expect(document).toMatchObject({ userId: 'user-1', month: '2026-04' });
      expect(document.days['23']).toMatchObject({
        netWorth: 1000,
        liquid: 700,
        assets: { 'asset-1': { q: 10, v: 1000 } },
        at: '2026-04-23T16:00:00.000Z',
      });
      expect(options).toEqual({ mergeFields: ['userId', 'month', 'updatedAt', 'days.23'] });
    });

    // Seen red with the year/month guard dropped.
    it('files no daily row when a past month is rewritten', async () => {
      const response = await snapshotRoute(
        createJsonRequest('http://localhost/api/portfolio/snapshot', {
          method: 'POST',
          body: { userId: 'user-1', cronSecret: 'test-cron-secret', month: 4 },
        })
      );

      expect(response.status).toBe(200);
      await expect(response.json()).resolves.toMatchObject({ success: true, data: { dailyWritten: false } });
      expect(snapshotDocSetMock).toHaveBeenCalledTimes(1);
      expect(dailyMonthSetMock).not.toHaveBeenCalled();
    });

    // Seen red with the try/catch around the daily write removed.
    it('still answers success when the daily write fails', async () => {
      dailyMonthSetMock.mockRejectedValue(new Error('boom'));
      const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});

      const response = await snapshotRoute(
        createJsonRequest('http://localhost/api/portfolio/snapshot', {
          method: 'POST',
          body: { userId: 'user-1', cronSecret: 'test-cron-secret' },
        })
      );

      expect(response.status).toBe(200);
      await expect(response.json()).resolves.toMatchObject({ success: true, data: { dailyWritten: false } });
      expect(snapshotDocSetMock).toHaveBeenCalledTimes(1);
      expect(consoleError).toHaveBeenCalledWith('Error writing daily snapshot:', expect.any(Error));
      consoleError.mockRestore();
    });
  });
});
