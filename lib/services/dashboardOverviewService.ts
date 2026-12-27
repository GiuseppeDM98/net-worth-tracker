import 'server-only';

import { fromZonedTime } from 'date-fns-tz';
import { Timestamp } from 'firebase-admin/firestore';
import { after } from 'next/server';
import { adminDb } from '@/lib/firebase/admin';
import type { ServerTimingRecorder } from '@/lib/server/serverTiming';
import { Asset, AssetAllocationSettings, LOAN_ASSET_TYPE, MonthlySnapshot } from '@/types/assets';
import { Expense, EXPENSE_TYPE_LABELS } from '@/types/expenses';
import { splitSpendingAtDate, summarizeScheduled } from '@/lib/utils/tracciamentoSummary';
import { getCategoryKey, getCategoryName, resolveDisplayLabels } from '@/lib/utils/expenseGrouping';
import { GoalBasedInvestingData } from '@/types/goals';
import { getGoalDataAdmin } from '@/lib/server/goalData';
import {
  DashboardOverviewPayload,
  DashboardOverviewExpenseStats,
  DashboardOverviewTopAsset,
  DashboardOverviewCategoryAmount,
} from '@/types/dashboardOverview';
import {
  computeAllTimeHigh,
  computeMarketEffect,
  computeMonthFlows,
  computeTopInstrumentMovers,
  computeTopMovers,
  rankCostDrivers,
  rankGoalProgress,
  rankTopAssets,
  type PensionMarketInput,
} from '@/lib/utils/dashboardOverviewUtils';
import { resolvePensionReturnStart } from '@/lib/utils/pensionReturn';
import { summarizePeriodSales } from '@/lib/utils/periodSales';
import { getAssetTransactionsAdmin, getPensionContributionsAdmin } from '@/lib/server/assetAdminRepository';
import type { PensionContribution } from '@/types/pension';
import type { AssetTransaction } from '@/types/assetTransactions';
import { isSplit, withSplitFactors, type LedgerTrade } from '@/lib/utils/assetTransactionUtils';
import {
  calculateAnnualPortfolioCost,
  calculateAssetValue,
  calculateIlliquidNetWorth,
  calculateLiquidEstimatedTaxes,
  calculateLiquidNetWorth,
  calculateNetTotal,
  calculatePortfolioWeightedTER,
  calculateStampDuty,
  calculateTotalEstimatedTaxes,
  calculateTotalUnrealizedGains,
  calculateTotalValue,
} from '@/lib/services/assetService';
import {
  prepareAssetClassDistributionData,
  prepareAssetDistributionData,
} from '@/lib/services/chartService';
import { calculateMonthlyChange, calculateYearlyChange } from '@/lib/services/snapshotService';
import { getItalyDateIso, getItalyMonthYear, ITALY_TIMEZONE, toDate } from '@/lib/utils/dateHelpers';
import { costBasisPerUnitEur } from '@/lib/utils/costBasisEur';
import { summarizeOwnership } from '@/lib/utils/assetOwnership';
import { costBasisOf } from '@/lib/utils/patrimonioSummary';
import {
  DASHBOARD_OVERVIEW_SOURCE_VERSION,
  DASHBOARD_OVERVIEW_SUMMARY_COLLECTION,
  DASHBOARD_OVERVIEW_SUMMARY_TTL_MS,
} from '@/lib/services/dashboardOverviewConstants';

interface StoredDashboardOverviewSummary {
  userId: string;
  payload: Omit<DashboardOverviewPayload, 'freshness'>;
  updatedAt: FirebaseFirestore.Timestamp | Date | string;
  computedAt: FirebaseFirestore.Timestamp | Date | string;
  sourceVersion: number;
  invalidatedAt?: FirebaseFirestore.Timestamp | Date | string | null;
  lastInvalidationReason?: string | null;
  debug?: {
    assetCount: number;
    snapshotCount: number;
  };
}

function normalizeDate(value: unknown): Date {
  return toDate(value as Parameters<typeof toDate>[0]);
}

function getMonthDateRangeInItaly(year: number, month: number) {
  const monthLabel = String(month).padStart(2, '0');
  const lastDay = new Date(year, month, 0).getDate();
  const lastDayLabel = String(lastDay).padStart(2, '0');

  return {
    start: fromZonedTime(`${year}-${monthLabel}-01T00:00:00.000`, ITALY_TIMEZONE),
    end: fromZonedTime(`${year}-${monthLabel}-${lastDayLabel}T23:59:59.999`, ITALY_TIMEZONE),
  };
}

async function getAssetsForUser(userId: string): Promise<Asset[]> {
  const snapshot = await adminDb.collection('assets').where('userId', '==', userId).get();

  return snapshot.docs.map((doc) => {
    const data = doc.data();

    return {
      id: doc.id,
      ...data,
      lastPriceUpdate: toDate(data.lastPriceUpdate),
      createdAt: toDate(data.createdAt),
      updatedAt: toDate(data.updatedAt),
    };
  }) as Asset[];
}

async function getSnapshotsForUser(userId: string): Promise<MonthlySnapshot[]> {
  const snapshot = await adminDb
    .collection('monthly-snapshots')
    .where('userId', '==', userId)
    .orderBy('year', 'asc')
    .orderBy('month', 'asc')
    .get();

  return snapshot.docs.map((doc) => {
    const data = doc.data();

    return {
      ...data,
      createdAt: toDate(data.createdAt),
    };
  }) as MonthlySnapshot[];
}

async function getSettingsForUser(userId: string): Promise<AssetAllocationSettings | null> {
  const settingsDoc = await adminDb.collection('assetAllocationTargets').doc(userId).get();

  if (!settingsDoc.exists) {
    return null;
  }

  const data = settingsDoc.data();

  if (!data) {
    return null;
  }

  return {
    userAge: data.userAge,
    riskFreeRate: data.riskFreeRate,
    riskFreeMode: data.riskFreeMode,
    withdrawalRate: data.withdrawalRate,
    plannedAnnualExpenses: data.plannedAnnualExpenses,
    coastFireRetirementAge: data.coastFireRetirementAge,
    includePrimaryResidenceInFIRE: data.includePrimaryResidenceInFIRE,
    respectPensionLockInFire: data.respectPensionLockInFire,
    pensionInpsRetirementAge: data.pensionInpsRetirementAge,
    pensionRitaLongUnemployment: data.pensionRitaLongUnemployment,
    dividendIncomeCategoryId: data.dividendIncomeCategoryId,
    dividendIncomeSubCategoryId: data.dividendIncomeSubCategoryId,
    fireProjectionScenarios: data.fireProjectionScenarios,
    monteCarloScenarios: data.monteCarloScenarios,
    goalBasedInvestingEnabled: data.goalBasedInvestingEnabled,
    goalDrivenAllocationEnabled: data.goalDrivenAllocationEnabled,
    defaultDebitCashAssetId: data.defaultDebitCashAssetId,
    defaultCreditCashAssetId: data.defaultCreditCashAssetId,
    stampDutyEnabled: data.stampDutyEnabled,
    stampDutyRate: data.stampDutyRate,
    pensionReturnStartMonth: data.pensionReturnStartMonth,
    checkingAccountSubCategory: data.checkingAccountSubCategory,
    cashflowHistoryStartYear: data.cashflowHistoryStartYear,
    laborIncomeCategoryIds: data.laborIncomeCategoryIds ?? [],
    familyMembers: data.familyMembers ?? [],
    expenseSplitEnabled: data.expenseSplitEnabled,
    assistantResponseStyle: data.assistantResponseStyle,
    assistantMacroContextEnabled: data.assistantMacroContextEnabled,
    assistantMemoryEnabled: data.assistantMemoryEnabled,
    targets: data.targets,
  } as AssetAllocationSettings;
}

async function getExpensesForMonth(userId: string, year: number, month: number): Promise<Expense[]> {
  const { start, end } = getMonthDateRangeInItaly(year, month);
  const snapshot = await adminDb
    .collection('expenses')
    .where('userId', '==', userId)
    .where('date', '>=', Timestamp.fromDate(start))
    .where('date', '<=', Timestamp.fromDate(end))
    .orderBy('date', 'desc')
    .get();

  return snapshot.docs.map((doc) => {
    const data = doc.data();

    return {
      id: doc.id,
      ...data,
      date: toDate(data.date),
      createdAt: toDate(data.createdAt),
      updatedAt: toDate(data.updatedAt),
    };
  }) as Expense[];
}

/** One document is enough: the Panoramica asks «was a row ever written?», not which. No composite index. */
async function hasAnyExpense(userId: string): Promise<boolean> {
  const snapshot = await adminDb.collection('expenses').where('userId', '==', userId).limit(1).get();
  return !snapshot.empty;
}

interface CategoryTotal {
  name: string;
  // Type label, appended to the name only when two same-named categories collide on screen.
  qualifier: string;
  // The category's expense type — a category has ONE type, so the first row's is the bucket's.
  // Travels to the Panoramica so a row can deep-link to its Scheda on Analisi (?focusType&focusCat).
  expenseType: Expense['type'];
  amount: number;
}

interface ExpenseSummary {
  income: number;
  expenses: number;
  net: number;
  // Aggregated totals per category KEY (id, name-fallback — see getCategoryKey):
  // two same-named categories stay two buckets.
  incomeByCategory: Map<string, CategoryTotal>;
  expensesByCategory: Map<string, CategoryTotal>;
}

function summarizeExpenses(expenses: Expense[]): ExpenseSummary {
  let income = 0;
  let totalExpenses = 0;
  const incomeByCategory = new Map<string, CategoryTotal>();
  const expensesByCategory = new Map<string, CategoryTotal>();

  const add = (map: Map<string, CategoryTotal>, expense: Expense, amount: number) => {
    const key = getCategoryKey(expense);
    const entry = map.get(key) ?? {
      name: getCategoryName(expense),
      qualifier: EXPENSE_TYPE_LABELS[expense.type],
      expenseType: expense.type,
      amount: 0,
    };
    entry.amount += amount;
    map.set(key, entry);
  };

  for (const expense of expenses) {
    // Transfers are net-zero — skip entirely
    if (expense.type === 'transfer') continue;
    if (expense.type === 'income') {
      income += expense.amount;
      add(incomeByCategory, expense, expense.amount);
    } else {
      const abs = Math.abs(expense.amount);
      totalExpenses += abs;
      add(expensesByCategory, expense, abs);
    }
  }

  return {
    income,
    expenses: totalExpenses,
    net: income - totalExpenses,
    incomeByCategory,
    expensesByCategory,
  };
}

/** The categories above zero, added up: what the ranked ones are shares of. */
function sumAboveZero(categoryMap: Map<string, CategoryTotal>): number {
  return [...categoryMap.values()].reduce((sum, category) => sum + Math.max(category.amount, 0), 0);
}

// Build a sorted top-5 category list from a key→totals map. Labels are resolved over
// the rendered slice: a name shared by two keys in the top list gets its type qualifier.
function buildTopCategories(
  categoryMap: Map<string, CategoryTotal>,
  limit = 5
): DashboardOverviewCategoryAmount[] {
  // A category netting to zero or below is a share of nothing (`rankCategories`, Tracciamento's rule).
  const positive = [...categoryMap.entries()].filter(([, category]) => category.amount > 0);
  const total = sumAboveZero(categoryMap);
  const top = positive
    .sort((a, b) => b[1].amount - a[1].amount)
    .slice(0, limit);

  const labels = resolveDisplayLabels(
    top.map(([key, totals]) => ({ key, name: totals.name, qualifier: totals.qualifier }))
  );

  return top.map(([key, totals]) => ({
    category: labels.get(key) ?? totals.name,
    categoryKey: key,
    expenseType: totals.expenseType,
    amount: totals.amount,
    percentage: total > 0 ? (totals.amount / total) * 100 : 0,
  }));
}

function buildExpenseStats(
  currentExpenses: Expense[],
  previousExpenses: Expense[],
  now: Date
): DashboardOverviewExpenseStats {
  const current = summarizeExpenses(currentExpenses);
  const previous = summarizeExpenses(previousExpenses);

  // Expose only the plain totals on currentMonth/previousMonth (no Maps on the wire). The
  // scheduled share lets the Panoramica project the month the way Tracciamento does.
  const currentMonth = {
    income: current.income,
    expenses: current.expenses,
    net: current.net,
    expensesScheduled: splitSpendingAtDate(currentExpenses, now).scheduled,
    incomeScheduled: summarizeScheduled(currentExpenses, now).income,
  };
  const previousMonth = { income: previous.income, expenses: previous.expenses, net: previous.net };

  return {
    currentMonth,
    previousMonth,
    delta: {
      income: previousMonth.income > 0
        ? ((currentMonth.income - previousMonth.income) / previousMonth.income) * 100
        : 0,
      expenses: previousMonth.expenses > 0
        ? ((currentMonth.expenses - previousMonth.expenses) / previousMonth.expenses) * 100
        : 0,
      net: previousMonth.net !== 0
        ? ((currentMonth.net - previousMonth.net) / Math.abs(previousMonth.net)) * 100
        : 0,
    },
    topExpenseCategories: buildTopCategories(current.expensesByCategory),
    topIncomeCategories: buildTopCategories(current.incomeByCategory),
    incomeAboveZero: sumAboveZero(current.incomeByCategory),
  };
}

/**
 * Trades dated in an Italian month after the snapshot's own, and the splits of its own month, which it
 * may not hold (`tradeAwarePriceEffect` tells); none without a snapshot.
 */
function tradesAfterSnapshot(transactions: LedgerTrade[], snapshot: MonthlySnapshot | null): LedgerTrade[] {
  if (!snapshot) return [];
  const snapshotKey = snapshot.year * 12 + snapshot.month;
  return transactions.flatMap((t) => {
    const { year, month } = getItalyMonthYear(t.date);
    const key = year * 12 + month;
    if (key > snapshotKey) return [t];
    return key === snapshotKey && isSplit(t) ? [{ ...t, isCarried: true }] : [];
  });
}

function buildLiveOverviewPayload(
  // The request time, the one the readers chose their months by: the builder never reads its own clock.
  now: Date,
  assets: Asset[],
  snapshots: MonthlySnapshot[],
  settings: AssetAllocationSettings | null,
  expenseStats: DashboardOverviewExpenseStats | null,
  goalData: GoalBasedInvestingData | null,
  pensionContributions: PensionContribution[],
  transactions: AssetTransaction[] = [],
  // The month's rows, to name what the accounts have not followed yet; null when their read failed.
  monthExpenses: Expense[] | null = null
): Omit<DashboardOverviewPayload, 'freshness'> {
  const { month: currentMonth, year: currentYear } = getItalyMonthYear(now);
  const currentMonthSnapshot = snapshots.find(
    (snapshot) => snapshot.year === currentYear && snapshot.month === currentMonth
  ) ?? null;
  // The first steps of a new account: a loan is never its first instrument (lib/utils/primiPassi.ts).
  const instruments = assets.filter((asset) => asset.type !== LOAN_ASSET_TYPE);

  const totalValue = calculateTotalValue(assets);
  const liquidNetWorth = calculateLiquidNetWorth(assets);
  const illiquidNetWorth = calculateIlliquidNetWorth(assets);
  const estimatedTaxes = calculateTotalEstimatedTaxes(assets);
  const liquidEstimatedTaxes = calculateLiquidEstimatedTaxes(assets);

  // Cash sub-breakdown: pure cash accounts vs investable liquid assets.
  // This splits liquidNetWorth into two sub-buckets shown on the Liquid card. No `quantity > 0`
  // filter: a credit card is a cash account in the red, and dropping it here moved its debt into
  // «investimenti liquidi» (a sold asset at 0 adds nothing either way).
  const cashNetWorth = assets
    .filter(a => a.assetClass === 'cash')
    .reduce((sum, a) => sum + calculateAssetValue(a), 0);
  const liquidInvestmentsNetWorth = liquidNetWorth - cashNetWorth;
  const annualStampDuty = (settings?.stampDutyEnabled && settings?.stampDutyRate)
    ? calculateStampDuty(
        assets,
        settings.stampDutyRate,
        settings.checkingAccountSubCategory !== '__none__'
          ? settings.checkingAccountSubCategory
          : undefined
      )
    : 0;

  let monthlyVariation = null;
  let yearlyVariation = null;
  // Hoisted out of the block below so computeTopMovers can compare against the
  // same "previous month" snapshot the monthly variation chip uses.
  let previousSnapshot: MonthlySnapshot | null = null;

  if (snapshots.length > 0) {
    previousSnapshot = currentMonthSnapshot
      ? (snapshots.length > 1 ? snapshots[snapshots.length - 2] : null)
      : snapshots[snapshots.length - 1];

    // Both changes stand on the LIVE total, like the market, the cashflow and the hero beside them
    // (owner, 2026-12-16). On the stored snapshot — last evening's — a day's spending was counted in
    // the savings and not in the change, and the verdict printed it as «altre variazioni».
    monthlyVariation = previousSnapshot
      ? calculateMonthlyChange(totalValue, previousSnapshot)
      : null;
    // An account whose only baseline is this month's own snapshot has no year to measure: it keeps
    // comparing that snapshot with itself (0), not with the day's additions.
    const earlierSnapshots = snapshots.filter((snapshot) => snapshot !== currentMonthSnapshot);
    yearlyVariation =
      calculateYearlyChange(totalValue, earlierSnapshots) ??
      (currentMonthSnapshot ? calculateYearlyChange(currentMonthSnapshot.totalNetWorth, snapshots) : null);
  }

  const { previousAllTimeHigh, isNewATH } = computeAllTimeHigh(
    snapshots,
    currentMonth,
    currentYear,
    totalValue
  );
  const pensionMarketInput: PensionMarketInput = {
    contributions: pensionContributions,
    startMonth: resolvePensionReturnStart(pensionContributions, settings?.pensionReturnStartMonth),
  };
  // The trades after the previous snapshot's month: the market reads their quotes from the trade
  // price, so a position bought this month is return from the day it was bought, not «movimenti».
  const monthTrades = tradesAfterSnapshot(withSplitFactors(transactions), previousSnapshot);
  const topMovers = computeTopMovers(assets, previousSnapshot, totalValue, pensionMarketInput, monthTrades);
  const marketEffect = computeMarketEffect(assets, previousSnapshot, pensionMarketInput, monthTrades);
  const topInstrumentMovers = computeTopInstrumentMovers(assets, previousSnapshot, totalValue, pensionMarketInput, monthTrades);
  const monthFlows = computeMonthFlows(
    assets,
    previousSnapshot,
    pensionMarketInput,
    monthExpenses ? { rows: monthExpenses, trades: monthTrades, now } : undefined
  );
  const goalProgressList =
    settings?.goalBasedInvestingEnabled && goalData
      ? rankGoalProgress(goalData.goals, goalData.assignments, assets)
      : [];
  const goalProgress = goalProgressList[0] ?? null;
  const costDrivers = rankCostDrivers(assets);
  // The net worth by «Intestatario», on the value and on the price of carry (the tile's switch):
  // null when no held asset names a person (the tile is absent).
  const ownershipSummary = summarizeOwnership(assets, settings?.familyMembers ?? [], calculateAssetValue, costBasisOf);
  const ownership = ownershipSummary.hasOwners ? ownershipSummary : null;

  // Top assets for the portfolio list card — a property NET of its mortgage (rankTopAssets, 2026-10-17).
  const topAssets: DashboardOverviewTopAsset[] = rankTopAssets(assets, totalValue);

  return {
    metrics: {
      totalValue,
      liquidNetWorth,
      illiquidNetWorth,
      cashNetWorth,
      liquidInvestmentsNetWorth,
      netTotal: calculateNetTotal(assets),
      liquidNetTotal: liquidNetWorth - liquidEstimatedTaxes,
      unrealizedGains: calculateTotalUnrealizedGains(assets),
      estimatedTaxes,
      liquidEstimatedTaxes,
      portfolioTER: calculatePortfolioWeightedTER(assets),
      annualPortfolioCost: calculateAnnualPortfolioCost(assets),
      annualStampDuty,
    },
    variations: {
      monthly: monthlyVariation,
      yearly: yearlyVariation,
    },
    expenseStats,
    charts: {
      assetClassData: prepareAssetClassDistributionData(assets),
      assetData: prepareAssetDistributionData(assets),
      liquidityData: [
        {
          name: 'Liquido',
          value: liquidNetWorth,
          percentage: totalValue > 0 ? (liquidNetWorth / totalValue) * 100 : 0,
          color: '#10b981',
        },
        {
          name: 'Illiquido',
          value: illiquidNetWorth,
          percentage: totalValue > 0 ? (illiquidNetWorth / totalValue) * 100 : 0,
          color: '#f59e0b',
        },
      ],
    },
    flags: {
      assetCount: assets.filter((asset) => asset.quantity > 0).length,
      // A foreign asset with only a native PMC has no basis the EUR figures can use (costBasisEur.ts).
      hasCostBasisTracking: assets.some(
        (asset) => costBasisPerUnitEur(asset) !== undefined || (asset.taxRate && asset.taxRate > 0)
      ),
      hasTERTracking: assets.some((asset) => !!(asset.totalExpenseRatio && asset.totalExpenseRatio > 0)),
      hasStampDuty: !!(settings?.stampDutyEnabled && annualStampDuty > 0),
      currentMonthSnapshotExists: !!currentMonthSnapshot,
      assetDocCount: assets.length,
      instrumentDocCount: instruments.length,
      instrumentHeldCount: instruments.filter((asset) => asset.quantity !== 0).length,
      snapshotCount: snapshots.length,
    },
    topAssets,
    ownership,
    // EVERY historical snapshot + the current live value for the hero sparkline, so «All»
    // is all (a 40-point cap used to start the line at the 41st-last month and call it All).
    // Each point is tiny ({month, year, totalNetWorth}): a decade of months is ~5 KB.
    // The current-month snapshot (if it exists) is excluded because totalValue
    // already reflects the live state and avoids duplicating the last point.
    // Appending totalValue ensures the line always ends at today's actual net worth,
    // not at the previous month's snapshot (which would lag by weeks mid-month).
    sparklineData: [
      ...snapshots
        .filter((s) => !(s.year === currentYear && s.month === currentMonth))
        .map((s) => ({ month: s.month, year: s.year, totalNetWorth: s.totalNetWorth })),
      { month: currentMonth, year: currentYear, totalNetWorth: totalValue },
    ],
    ath: {
      previousAllTimeHigh,
      isNewATH,
    },
    topMovers,
    marketEffect,
    monthFlows,
    topInstrumentMovers,
    goalProgress,
    goalProgressList,
    costDrivers,
  };
}

/**
 * Whether the stored summary must be recomputed at `now`: no payload, another source version, an
 * invalidation since it was computed, computed on an earlier Italian day, or older than the TTL.
 *
 * The day test is the one no invalidation can replace: the payload reads «today» (which month is
 * current and previous, the month-end projection, what is still scheduled), and nothing writes
 * when midnight passes — a summary computed at 23:50 is yesterday's at 00:10.
 */
function isSummaryStale(summary: StoredDashboardOverviewSummary, now: Date): boolean {
  if (!summary.payload || !summary.computedAt) {
    return true;
  }

  if (summary.sourceVersion !== DASHBOARD_OVERVIEW_SOURCE_VERSION) {
    return true;
  }

  if (summary.invalidatedAt) {
    return true;
  }

  const computedAt = normalizeDate(summary.computedAt);
  if (getItalyDateIso(computedAt) !== getItalyDateIso(now)) {
    return true;
  }

  return (now.getTime() - computedAt.getTime()) > DASHBOARD_OVERVIEW_SUMMARY_TTL_MS;
}

function toResponsePayload(
  payload: Omit<DashboardOverviewPayload, 'freshness'>,
  metadata: {
    source: DashboardOverviewPayload['freshness']['source'];
    updatedAt: Date;
    computedAt: Date;
    stale: boolean;
  }
): DashboardOverviewPayload {
  return {
    ...payload,
    freshness: {
      source: metadata.source,
      updatedAt: metadata.updatedAt.toISOString(),
      computedAt: metadata.computedAt.toISOString(),
      sourceVersion: DASHBOARD_OVERVIEW_SOURCE_VERSION,
      stale: metadata.stale,
    },
  };
}

/** Every input of the recompute, read in ONE round (see `readOverviewInputs`). */
interface OverviewInputs {
  assets: Asset[];
  snapshots: MonthlySnapshot[];
  settings: AssetAllocationSettings | null;
  goalData: GoalBasedInvestingData | null;
  pensionRead: PromiseSettledResult<PensionContribution[]>;
  ledgerRead: PromiseSettledResult<AssetTransaction[]>;
  expensesRead: PromiseSettledResult<[current: Expense[], previous: Expense[]]>;
  anyExpenseRead: PromiseSettledResult<boolean>;
}

/**
 * Reads every input of the recompute in ONE round trip, never in series: with the functions and
 * Firestore an ocean apart each stage costs ~100 ms, and none of these reads depends on another.
 *
 * Assets, snapshots, settings and goals are required — any of them failing rejects the route, as it
 * always has. The pension contributions, the trade ledger and the two months of expenses are settled
 * instead, and the caller decides what each failure costs. The contributions are read speculatively,
 * before knowing whether a fund is held: we pay one empty query for an account without a fund so as
 * not to pay a round trip for an account with one. The fourth settled read is a one-document probe of
 * the expenses, ever («was a row written?», for the first steps of a new account): its failure costs
 * only `flags.hasExpenses`, left out of the payload (unknown), never written as «no row».
 */
async function readOverviewInputs(userId: string, now: Date): Promise<OverviewInputs> {
  const { month: currentMonth, year: currentYear } = getItalyMonthYear(now);
  const previousMonth = currentMonth === 1 ? 12 : currentMonth - 1;
  const previousYear = currentMonth === 1 ? currentYear - 1 : currentYear;

  const [[assets, snapshots, settings, goalData], [pensionRead, ledgerRead, expensesRead, anyExpenseRead]] = await Promise.all([
    Promise.all([
      getAssetsForUser(userId),
      getSnapshotsForUser(userId),
      getSettingsForUser(userId),
      getGoalDataAdmin(userId),
    ]),
    Promise.allSettled([
      getPensionContributionsAdmin(userId),
      getAssetTransactionsAdmin(userId),
      Promise.all([
        getExpensesForMonth(userId, currentYear, currentMonth),
        getExpensesForMonth(userId, previousYear, previousMonth),
      ]),
      hasAnyExpense(userId),
    ]),
  ]);

  return { assets, snapshots, settings, goalData, pensionRead, ledgerRead, expensesRead, anyExpenseRead };
}

/**
 * The contributions the digest needs to tell a pension fund's return from what was paid into it —
 * none for an account without a fund. A failed read REJECTS for a holder, as before the reads ran in
 * one round: without the contributions every euro paid in would read as market return, a wrong figure
 * rather than a missing clause (owner's call, 2026-10-03).
 */
function resolvePensionContributions(
  assets: Asset[],
  pensionRead: PromiseSettledResult<PensionContribution[]>
): PensionContribution[] {
  const holdsPensionFund = assets.some((a) => a.type === 'pensionFund' && a.quantity > 0);
  if (!holdsPensionFund) return [];
  if (pensionRead.status === 'rejected') throw pensionRead.reason;
  return pensionRead.value;
}

/** gRPC codes of a precondition the summary write lost: something wrote the document after our read. */
const LOST_WRITE_RACE_CODES = new Set([6 /* ALREADY_EXISTS */, 9 /* FAILED_PRECONDITION */]);

/**
 * Persists the recomputed summary AFTER the response is sent (`after()` keeps the function alive until
 * the write settles), so the write is no longer part of the wait.
 *
 * Only if nothing touched the document since the read that found it stale: an invalidation landing
 * while we were reading would otherwise be overwritten by `invalidatedAt: null`, and with a summary
 * fresh for the whole day that would hide the mutation for hours instead of the 5 minutes the old TTL
 * allowed. `lastUpdateTime` (an existing document) and `create` (a missing one) make Firestore refuse
 * the write in that case; the next read then recomputes.
 */
function persistSummaryAfterResponse(
  userId: string,
  summaryDoc: StoredDashboardOverviewSummary,
  readUpdateTime: FirebaseFirestore.Timestamp | null
): void {
  after(async () => {
    const summaryRef = adminDb.collection(DASHBOARD_OVERVIEW_SUMMARY_COLLECTION).doc(userId);
    try {
      if (readUpdateTime) {
        await summaryRef.update({ ...summaryDoc }, { lastUpdateTime: readUpdateTime });
      } else {
        await summaryRef.create(summaryDoc);
      }
    } catch (error) {
      const code = (error as { code?: unknown } | null)?.code;
      if (typeof code === 'number' && LOST_WRITE_RACE_CODES.has(code)) {
        console.info('[dashboardOverviewService] Summary changed during the recompute, not persisted:', userId);
        return;
      }
      console.warn('[dashboardOverviewService] Failed to persist materialized summary:', error);
    }
  });
}

async function recomputeDashboardOverview(
  userId: string,
  now: Date,
  readUpdateTime: FirebaseFirestore.Timestamp | null,
  timing?: ServerTimingRecorder
): Promise<DashboardOverviewPayload> {
  const { month: currentMonth, year: currentYear } = getItalyMonthYear(now);
  const { assets, snapshots, settings, goalData, pensionRead, ledgerRead, expensesRead, anyExpenseRead } =
    await readOverviewInputs(userId, now);
  timing?.mark('db');

  const pensionContributions = resolvePensionContributions(assets, pensionRead);

  // The ledger: the month's sells, so the verdict can name the tax that left with them, and the
  // trades the market digest reads its new quotes from. A failed read costs the sales clause and
  // leaves the digest on `q_prev × Δu` (the month's new quotes back at 0), never the page.
  let monthSales: DashboardOverviewPayload['monthSales'] = null;
  let transactions: AssetTransaction[] = [];
  try {
    if (ledgerRead.status === 'rejected') throw ledgerRead.reason;
    transactions = ledgerRead.value;
    monthSales = summarizePeriodSales(assets, transactions, getMonthDateRangeInItaly(currentYear, currentMonth));
  } catch (error) {
    console.warn('[dashboardOverviewService] Failed to read the trade ledger, no sales clause:', error);
  }

  let expenseStats: DashboardOverviewExpenseStats | null = null;
  let monthExpenses: Expense[] | null = null;
  try {
    if (expensesRead.status === 'rejected') throw expensesRead.reason;
    const [currentMonthExpenses, previousMonthExpenses] = expensesRead.value;
    expenseStats = buildExpenseStats(currentMonthExpenses, previousMonthExpenses, now);
    monthExpenses = currentMonthExpenses;
  } catch (error) {
    console.warn('[dashboardOverviewService] Failed to compute expense stats, falling back to null:', error);
  }

  // Unknown when the probe failed: the key is left out, never written as false or undefined (the Admin SDK
  // refuses `undefined`, and «no row» would hide the difference between an empty account and a dropped read).
  const hasExpenses = anyExpenseRead.status === 'fulfilled' ? anyExpenseRead.value : undefined;
  if (anyExpenseRead.status === 'rejected') {
    console.warn('[dashboardOverviewService] Failed to probe the expenses, hasExpenses left out:', anyExpenseRead.reason);
  }
  const live = buildLiveOverviewPayload(now, assets, snapshots, settings, expenseStats, goalData, pensionContributions, transactions, monthExpenses);
  const payloadWithoutFreshness = {
    ...live,
    flags: { ...live.flags, ...(hasExpenses === undefined ? {} : { hasExpenses }) },
    monthSales,
  };
  timing?.mark('compute');

  persistSummaryAfterResponse(userId, {
    userId,
    payload: payloadWithoutFreshness,
    updatedAt: now,
    computedAt: now,
    sourceVersion: DASHBOARD_OVERVIEW_SOURCE_VERSION,
    invalidatedAt: null,
    lastInvalidationReason: null,
    debug: {
      assetCount: payloadWithoutFreshness.flags.assetCount,
      snapshotCount: snapshots.length,
    },
  }, readUpdateTime);

  return toResponsePayload(payloadWithoutFreshness, {
    source: 'live_recompute',
    updatedAt: now,
    computedAt: now,
    stale: false,
  });
}

/**
 * The Panoramica's payload: the materialized summary when it is fresh at `now` (one read), otherwise
 * a recompute whose summary is written after the response. `timing`, when given, is marked `db` after
 * each round of reads and `compute` after the payload is built — the route turns it into Server-Timing.
 */
export async function getDashboardOverview(
  userId: string,
  options: { now?: Date; timing?: ServerTimingRecorder } = {}
): Promise<DashboardOverviewPayload> {
  const { now = new Date(), timing } = options;
  const summaryDoc = await adminDb.collection(DASHBOARD_OVERVIEW_SUMMARY_COLLECTION).doc(userId).get();
  timing?.mark('db');

  if (summaryDoc.exists) {
    const summary = summaryDoc.data() as StoredDashboardOverviewSummary;

    if (summary && !isSummaryStale(summary, now)) {
      const payload = toResponsePayload(summary.payload, {
        source: 'materialized_summary',
        updatedAt: normalizeDate(summary.updatedAt),
        computedAt: normalizeDate(summary.computedAt),
        stale: false,
      });
      timing?.mark('compute');
      return payload;
    }
  }

  return recomputeDashboardOverview(userId, now, summaryDoc.exists ? summaryDoc.updateTime ?? null : null, timing);
}
