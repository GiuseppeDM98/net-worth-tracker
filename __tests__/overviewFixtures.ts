/**
 * An overview payload on round, invented figures, for the tests of the Panoramica's first screen and of its
 * figures in the HTML. Dated at noon of 11 October 2026.
 */
import type { DashboardOverviewPayload } from '@/types/dashboardOverview';

export const OVERVIEW_UPDATED_AT = '2026-10-11T10:00:00.000Z';

export const STEPS_NONE = { assetDocCount: 1, instrumentDocCount: 1, instrumentHeldCount: 0, snapshotCount: 0, hasExpenses: false };
export const STEPS_EMPTY_ACCOUNT = { ...STEPS_NONE, assetDocCount: 0, instrumentDocCount: 0 };
export const STEPS_ONE_DONE = { ...STEPS_NONE, instrumentHeldCount: 1 };

const FLAGS = { assetCount: 3, hasCostBasisTracking: true, hasTERTracking: true, hasStampDuty: true, currentMonthSnapshotExists: false };

export function overviewPayload(options: { updatedAt?: string; steps?: typeof STEPS_NONE; totalValue?: number; expensesScheduled?: number } = {}): DashboardOverviewPayload {
  const { updatedAt = OVERVIEW_UPDATED_AT, steps, totalValue = 190000, expensesScheduled = 350 } = options;
  return {
    metrics: {
      totalValue,
      liquidNetWorth: 150000,
      illiquidNetWorth: 40000,
      cashNetWorth: 20000,
      liquidInvestmentsNetWorth: 130000,
      netTotal: 185000,
      liquidNetTotal: 145000,
      unrealizedGains: 20000,
      estimatedTaxes: 5000,
      liquidEstimatedTaxes: 5000,
      portfolioTER: 0.2,
      annualPortfolioCost: 300,
      annualStampDuty: 380,
    },
    variations: { monthly: { value: 3000, percentage: 1.6 }, yearly: { value: 25000, percentage: 15 } },
    expenseStats: {
      currentMonth: { income: 4000, expenses: 2000, net: 2000, expensesScheduled, incomeScheduled: 0 },
      previousMonth: { income: 4000, expenses: 3500, net: 500 },
      delta: { income: 0, expenses: -42.9, net: 300 },
      topExpenseCategories: [],
      topIncomeCategories: [],
    },
    charts: { assetClassData: [], assetData: [], liquidityData: [] },
    flags: { ...FLAGS, ...(steps ?? {}) },
    freshness: { source: 'materialized_summary', updatedAt, computedAt: updatedAt, sourceVersion: 1, stale: false },
    marketEffect: 2000,
    topMovers: [{ assetClass: 'equity', label: 'Azioni', delta: 1500 }],
  };
}
