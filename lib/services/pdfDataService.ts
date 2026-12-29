/**
 * PDF Data Service
 *
 * Aggregates and transforms portfolio data for PDF report generation.
 *
 * Features:
 * - Modular data fetching: Only fetch data for selected PDF sections
 * - The expenses are read by the section that needs them: the whole list by Cashflow, their own windows by Rendimenti and FIRE
 * - Time filtering: the whole history, one year or one month
 * - Section types: Portfolio, allocation, rebalancing, history, cashflow, FIRE metrics
 *
 * Architecture:
 * - Main orchestrator: fetchPDFData() routes to section-specific functions
 * - Each section function returns typed data matching PDF templates
 * - Nothing survives the report: a list kept from one export to the next missed what was entered in between
 *
 * Used by: lib/utils/pdfGenerator.tsx, in the browser
 */

import type {
  PDFDataContext,
  PDFSectionData,
  SectionSelection,
  PortfolioData,
  AssetRow,
  AllocationData,
  AssetClassAllocation,
  RebalancingAction,
  HistoryData,
  NetWorthDataPoint,
  YoYDataPoint,
  CashflowData,
  CategoryBreakdown,
  FireData,
  SummaryData,
  PerformanceData,
  TimeFilter,
} from '@/types/pdf';
import type { TimePeriod } from '@/types/performance';
import type { Asset, AssetAllocationTarget, MonthlySnapshot } from '@/types/assets';
import type { Expense } from '@/types/expenses';
import {
  calculateAssetValue,
  calculateTotalValue,
  calculateLiquidNetWorth,
  calculateIlliquidNetWorth,
  calculatePortfolioWeightedTER,
  calculateAnnualPortfolioCost,
  calculateFIRENetWorth,
} from './assetService';
import { getAssetDisplayTicker } from '@/lib/utils/assetDisplay';
import { computeUnrealizedGain, countHoldings, isHeld, summarizeUnrealizedGains, sumOwnedValue } from '@/lib/utils/patrimonioSummary';
import { computeWeight } from '@/lib/utils/ownedWeight';
import { isIncomeBelowZero } from '@/lib/utils/savingsRate';
import { ASSET_CLASS_SEQUENCE } from '@/lib/utils/allocationUtils';
import { PDF_SECTION_TITLES } from '@/lib/utils/pdfNarrative';
import { getCategoryKey, getCategoryName, resolveDisplayLabels, sideAmount } from '@/lib/utils/expenseGrouping';
import { EXPENSE_TYPE_LABELS, type ExpenseType } from '@/types/expenses';
import {
  compareAllocations,
  getSettings,
} from './assetAllocationService';
import { getAllExpenses } from './expenseService';
import { getPensionContributions } from './pensionContributionReads';
import { getAssetTransactions } from './assetTransactionService';
import { resolvePerformanceBase } from '@/lib/utils/performanceBase';
import { describeMeasurementBase } from '@/lib/utils/performanceNarrative';
import { getAnnualCashflow, calculateFIREMetrics } from './fireService';
import { filterExpensesByTime, splitAtToday, DEFAULT_CASHFLOW_HISTORY_START_YEAR } from '@/lib/utils/pdfTimeFilters';
import { endOfMonthBound } from '@/lib/utils/dateHelpers';
import { calculatePerformanceForPeriod } from './performanceService';
import { fetchPerformanceYields } from './performanceYieldsService';
import { fetchBtpYieldSeries } from './btpYieldReads';
import { buildRiskFreeReference } from '@/lib/utils/riskFreeRate';

/**
 * Main orchestrator: fetch and prepare data for selected PDF sections
 */
export async function fetchPDFData(
  userId: string,
  context: PDFDataContext,
  sections: SectionSelection,
  timeFilter?: TimeFilter,
  selectedYear?: number,
  selectedMonth?: number
): Promise<PDFSectionData> {
  const data: PDFSectionData = {};

  let allExpenses: Expense[] | null = null;

  try {
    // Portfolio: uses existing assets from context
    if (sections.portfolio) {
      data.portfolio = preparePortfolioData(context.assets);
    }

    // Allocation: uses existing assets + targets
    if (sections.allocation) {
      data.allocation = prepareAllocationData(context.assets, context.allocationTargets);
    }

    // History: uses existing snapshots
    if (sections.history) {
      data.history = prepareHistoryData(context.snapshots, context.allSnapshots);
    }

    // Cashflow: the whole list, then the period's rows
    if (sections.cashflow) {
      allExpenses = await getAllExpenses(userId);
      // Filter expenses for cashflow section based on timeFilter and user-selected period.
      // "Totale" has no period selection of its own to bound it, so it also applies the
      // same cashflow-history floor the live Cashflow/Storico pages use to exclude
      // bulk-imported older data (yearly/monthly exports are already bounded by the period).
      const settings = await getSettings(userId);
      const filteredExpenses = filterExpensesByTime(
        allExpenses,
        timeFilter,
        selectedYear,
        selectedMonth,
        settings?.cashflowHistoryStartYear
      );
      const { lived, scheduled } = splitAtToday(filteredExpenses, context.generatedAt);
      // Only a Totale export carries a floor; a picked year or month is bounded by itself.
      data.cashflow = prepareCashflowData(
        lived,
        timeFilter === 'total'
          ? (settings?.cashflowHistoryStartYear ?? DEFAULT_CASHFLOW_HISTORY_START_YEAR)
          : null,
        scheduled.length,
      );
    }

    // FIRE: reads its own annual cashflow (`getAnnualCashflow`)
    if (sections.fire) {
      // Get user settings to determine if primary residence should be included
      const settings = await getSettings(userId);
      const includePrimaryResidence = settings?.includePrimaryResidenceInFIRE ?? false;
      const fireNetWorth = calculateFIRENetWorth(context.assets, includePrimaryResidence);
      data.fire = await prepareFireData(userId, fireNetWorth);
    }

    // Performance: calculate metrics for selected time period (yearly = YTD, or January to December of a past year; total = ALL)
    if (sections.performance) {
      data.performance = await preparePerformanceData(
        userId,
        context.allSnapshots,
        context.assets,
        timeFilter,
        allExpenses ?? undefined,
        selectedYear
      ) ?? undefined;
    }

    // Summary: aggregates all available data
    if (sections.summary) {
      data.summary = prepareSummaryData(data, context, sections, allExpenses && splitAtToday(allExpenses, context.generatedAt).lived);
    }

  } catch (error) {
    console.error('Error fetching PDF data:', error);
    throw new Error('Impossibile recuperare i dati per il PDF');
  }

  return data;
}

/**
 * Prepare portfolio data with asset details and totals
 */
export function preparePortfolioData(assets: Asset[]): PortfolioData {
  if (assets.length === 0) {
    return {
      assets: [],
      holdings: countHoldings([]),
      totalValue: 0,
      liquidValue: 0,
      illiquidValue: 0,
      weightedTER: null,
      totalUnrealizedGains: null,
      totalUnrealizedGainsPercent: null,
      annualCost: null,
    };
  }

  const totalValue = calculateTotalValue(assets);
  const ownedValue = sumOwnedValue(assets);
  const liquidValue = calculateLiquidNetWorth(assets);
  const illiquidValue = calculateIlliquidNetWorth(assets);
  const hasTER = assets.some((asset) => isHeld(asset) && (asset.totalExpenseRatio ?? 0) > 0);
  const gains = summarizeUnrealizedGains(assets);

  const assetRows: AssetRow[] = assets.map(asset => {
    const value = calculateAssetValue(asset);
    // The same G/P as the Strumenti table: EUR value against the fee-free EUR PMC
    // (costBasisEur.ts, 2026-11-12); a foreign asset without a EUR PMC prints no G/P rather than a wrong one.
    const gain = computeUnrealizedGain(asset);

    return {
      ticker: getAssetDisplayTicker(asset),
      name: asset.name,
      assetClass: asset.assetClass,
      assetType: asset.type,
      quantity: asset.quantity,
      currentPrice: asset.currentPrice,
      totalValue: value,
      weight: computeWeight(value, ownedValue),
      unrealizedGain: gain?.gainLoss,
      unrealizedGainPercent: gain?.gainPercent,
      ter: asset.totalExpenseRatio,
      isLiquid: asset.isLiquid !== false,
    };
  });

  // Sort by value descending
  assetRows.sort((a, b) => b.totalValue - a.totalValue);

  return {
    assets: assetRows,
    holdings: countHoldings(assets),
    totalValue,
    liquidValue,
    illiquidValue,
    weightedTER: hasTER ? calculatePortfolioWeightedTER(assets) : null,
    totalUnrealizedGains: gains.count > 0 ? gains.gainLoss : null,
    totalUnrealizedGainsPercent: gains.gainPercent,
    annualCost: hasTER ? calculateAnnualPortfolioCost(assets) : null,
  };
}

/**
 * Prepare allocation data comparing current vs target
 * Uses compareAllocations() to ensure consistency with allocation page
 */
function prepareAllocationData(
  assets: Asset[],
  targets: AssetAllocationTarget
): AllocationData {
  // Use compareAllocations() which handles all complex logic including fixed cash
  const comparisonResult = compareAllocations(assets, targets);
  const totalValue = comparisonResult.totalValue;

  // Below zero too (debts over what is invested): no share can be measured, and every gap would read as none.
  // The market value beside it: a leveraged fund keeps the exposure positive while the money is not.
  if (totalValue <= 0 || comparisonResult.marketValue <= 0) {
    return {
      byAssetClass: [],
      rebalancingNeeded: false,
      rebalancingActions: [],
      hasTargets: false,
    };
  }

  const hasTargets = targets && Object.keys(targets).length > 0;

  // Transform compareAllocations output to PDF format
  const assetClassData: AssetClassAllocation[] = [];
  // The app-wide enumeration, never a literal: a hand-written list silently drops whatever the
  // AssetClass union gained since it was written — which is how trendFollowing and carry
  // disappeared from the PDF's allocation table and its rebalancing list, euros included.
  const assetClasses = ASSET_CLASS_SEQUENCE;

  assetClasses.forEach(assetClass => {
    const comparisonData = comparisonResult.byAssetClass[assetClass];

    // Skip if not in comparison result (means no current value and no target)
    if (!comparisonData) return;

    const allocationItem: AssetClassAllocation = {
      assetClass,
      displayName: getAssetClassName(assetClass),
      currentValue: comparisonData.currentValue,
      currentPercent: comparisonData.currentPercentage,
      targetPercent: comparisonData.targetPercentage,
      difference: comparisonData.differenceValue,
      differencePercent: comparisonData.difference,
    };

    // Only include asset classes with non-zero current value or target
    if (comparisonData.currentValue > 0 || comparisonData.targetPercentage > 0) {
      assetClassData.push(allocationItem);
    }
  });

  // Extract rebalancing actions from compareAllocations (uses threshold logic from service)
  // Iterate directly on comparisonResult to ensure all asset classes with action !== 'OK' appear
  const rebalancingActions: RebalancingAction[] = [];
  assetClasses.forEach(assetClass => {
    const comparisonData = comparisonResult.byAssetClass[assetClass];
    if (comparisonData && comparisonData.action !== 'OK') {
      rebalancingActions.push({
        assetClass: getAssetClassName(assetClass),
        action: comparisonData.action === 'COMPRA' ? 'buy' : 'sell',
        amount: Math.abs(comparisonData.differenceValue),
      });
    }
  });

  return {
    byAssetClass: assetClassData,
    rebalancingNeeded: rebalancingActions.length > 0,
    rebalancingActions,
    hasTargets,
  };
}

/**
 * Prepare historical data from the period's snapshots. The whole history serves the year-over-year rows
 * alone: each year opens on the previous December, which a yearly report does not print.
 */
export function prepareHistoryData(snapshots: MonthlySnapshot[], allSnapshots: MonthlySnapshot[]): HistoryData {
  if (snapshots.length === 0) {
    return {
      netWorthEvolution: [],
      assetClassEvolution: [],
      yoyComparison: [],
    };
  }

  // Sort snapshots by date
  const sorted = [...snapshots].sort((a, b) => {
    if (a.year !== b.year) return a.year - b.year;
    return a.month - b.month;
  });

  const latestSnapshot = sorted[sorted.length - 1];
  const oldestSnapshot = sorted[0];

  // Net worth evolution
  const netWorthEvolution: NetWorthDataPoint[] = sorted.map(s => ({
    date: `${s.year}-${String(s.month).padStart(2, '0')}`,
    totalNetWorth: s.totalNetWorth,
    liquidNetWorth: s.liquidNetWorth,
    illiquidNetWorth: s.illiquidNetWorth || 0,
    note: s.note,
  }));

  // Asset class evolution
  const assetClassEvolution = sorted.map(s => ({
    date: `${s.year}-${String(s.month).padStart(2, '0')}`,
    equity: s.byAssetClass?.equity || 0,
    bonds: s.byAssetClass?.bonds || 0,
    crypto: s.byAssetClass?.crypto || 0,
    realestate: s.byAssetClass?.realestate || 0,
    commodity: s.byAssetClass?.commodity || 0,
    cash: s.byAssetClass?.cash || 0,
  }));

  // YoY comparison
  const printedYears = new Set(sorted.map((s) => s.year));
  const yoyComparison = calculateYoYComparison(allSnapshots).filter((row) => printedYears.has(row.year));

  // Total growth calculation
  const totalGrowthAbsolute = latestSnapshot.totalNetWorth - oldestSnapshot.totalNetWorth;
  // From zero, or from a debt, there is no growth rate to state.
  const totalGrowth = oldestSnapshot.totalNetWorth > 0
    ? (totalGrowthAbsolute / oldestSnapshot.totalNetWorth) * 100
    : null;

  return {
    netWorthEvolution,
    assetClassEvolution,
    yoyComparison,
    latestSnapshot,
    oldestSnapshot,
    totalGrowth,
    totalGrowthAbsolute,
  };
}

/**
 * Calculate year-over-year comparison from snapshots.
 *
 * Uses the last snapshot of the previous year, whatever its month, as the starting baseline for
 * each year, so that January's performance is included in the annual delta (contiguous
 * periods, no month lost). Falls back to first snapshot of the year itself
 * when the previous year has none.
 */
function calculateYoYComparison(snapshots: MonthlySnapshot[]): YoYDataPoint[] {
  const yearlyData: Record<number, MonthlySnapshot[]> = {};

  snapshots.forEach(snapshot => {
    if (!yearlyData[snapshot.year]) {
      yearlyData[snapshot.year] = [];
    }
    yearlyData[snapshot.year].push(snapshot);
  });

  const years = Object.keys(yearlyData).map(Number).sort();
  const yoyData: YoYDataPoint[] = [];

  years.forEach(year => {
    const yearSnapshots = yearlyData[year].sort((a, b) => a.month - b.month);
    const endValue = yearSnapshots[yearSnapshots.length - 1].totalNetWorth;

    // The last snapshot of the previous year is the baseline so January is included in the delta.
    // Falls back to first snapshot of this year when the previous year has none.
    const prevYearSnapshots = yearlyData[year - 1];
    const decPrevYear = prevYearSnapshots
      ? [...prevYearSnapshots].sort((a, b) => a.month - b.month).at(-1)
      : undefined;
    const startValue = decPrevYear
      ? decPrevYear.totalNetWorth
      : yearSnapshots[0].totalNetWorth;

    // One snapshot and no year before it: a position, not a year to compare.
    if (!decPrevYear && yearSnapshots.length < 2) return;

    const growth = endValue - startValue;
    const growthPercent = startValue > 0 ? (growth / startValue) * 100 : null;

    yoyData.push({
      year,
      startValue,
      endValue,
      growth,
      growthPercent,
    });
  });

  return yoyData;
}

/**
 * Prepare cashflow data from expenses
 */
export function prepareCashflowData(expenses: Expense[], historyFloorYear: number | null, scheduledCount = 0): CashflowData {
  if (expenses.length === 0) {
    return {
      totalIncome: 0,
      totalExpenses: 0,
      netCashflow: 0,
      incomeToExpenseRatio: 0,
      byCategory: [],
      monthlyTrend: [],
      numberOfMonthsTracked: 0,
      averageMonthlySavings: 0,
      windowMonths: [],
      historyFloorYear,
      scheduledCount,
    };
  }

  let totalIncome = 0;
  let totalExpenses = 0;

  // Keyed by category id (name-fallback for legacy rows): two same-named categories
  // are two distinct documents and must stay two rows — see lib/utils/expenseGrouping.ts.
  // The qualifier is transient: it feeds label disambiguation and never reaches the PDF type.
  const categoryMap: Record<string, CategoryBreakdown & { qualifier: string }> = {};
  const monthsSet = new Set<string>();

  expenses.forEach(expense => {
    const amount = sideAmount(expense);

    // Track unique months
    const date = expense.date;
    const monthKey = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
    monthsSet.add(monthKey);

    if (expense.type === 'transfer') return;
    if (expense.type === 'income') {
      totalIncome += amount;
    } else {
      totalExpenses += amount;

      // Aggregate by category
      const key = getCategoryKey(expense);
      if (!categoryMap[key]) {
        categoryMap[key] = {
          categoryName: getCategoryName(expense),
          qualifier: EXPENSE_TYPE_LABELS[expense.type as ExpenseType] ?? '',
          amount: 0,
          percent: 0,
          transactionCount: 0,
        };
      }
      categoryMap[key].amount += amount;
      categoryMap[key].transactionCount += 1;
    }
  });

  // Calculate percentages and sort by amount
  const byCategory = Object.entries(categoryMap).map(([key, cat]) => ({ key, ...cat }));
  byCategory.forEach(cat => {
    cat.percent = totalExpenses > 0 ? (cat.amount / totalExpenses) * 100 : 0;
  });
  byCategory.sort((a, b) => b.amount - a.amount);

  // Take top 5 categories; a name shared by two keys in the rendered slice gets its
  // type qualifier appended ("Casa (Spese Necessarie)").
  const topSlice = byCategory.slice(0, 5);
  const labels = resolveDisplayLabels(
    topSlice.map(({ key, categoryName, qualifier }) => ({ key, name: categoryName, qualifier }))
  );
  // Built field by field: the qualifier has done its job inside the label and must not
  // reach the PDF as a column of its own.
  const topCategories: CategoryBreakdown[] = topSlice.map(
    ({ key, categoryName, amount, percent, transactionCount }) => ({
      categoryName: labels.get(key) ?? categoryName,
      amount,
      percent,
      transactionCount,
    })
  );

  const netCashflow = totalIncome - totalExpenses;
  const incomeToExpenseRatio = totalExpenses > 0 ? totalIncome / totalExpenses : 0;

  // Calculate number of months tracked and average monthly savings
  const numberOfMonthsTracked = monthsSet.size;
  const averageMonthlySavings = numberOfMonthsTracked > 0 ? netCashflow / numberOfMonthsTracked : 0;

  return {
    totalIncome,
    totalExpenses,
    netCashflow,
    incomeToExpenseRatio,
    byCategory: topCategories,
    monthlyTrend: [],
    numberOfMonthsTracked,
    averageMonthlySavings,
    // Zero-padded and sorted, so 'YYYY-MM' sorts chronologically as a string.
    windowMonths: Array.from(monthsSet).sort(),
    historyFloorYear,
    scheduledCount,
  };
}

/**
 * Prepare FIRE data with metrics
 */
async function prepareFireData(
  userId: string,
  currentNetWorth: number
): Promise<FireData> {
  const { annualExpensesFromCashflow: annualExpenses, annualIncome, wholeYear, months } = await getAnnualCashflow(userId);

  // Get user settings for safe withdrawal rate
  const settings = await getSettings(userId);
  const safeWithdrawalRate = settings?.withdrawalRate ?? 4.0; // Default 4% if not set
  const fireMetrics = calculateFIREMetrics(currentNetWorth, annualExpenses, safeWithdrawalRate);

  return {
    fireNumber: fireMetrics.fireNumber,
    currentNetWorth,
    progressToFI: fireMetrics.progressToFI,
    annualExpenses,
    cashflowBasis: { wholeYear, months },
    annualIncome,
    safeWithdrawalRate,
    yearsOfExpensesCovered: fireMetrics.yearsOfExpenses,
    currentWithdrawalRate: fireMetrics.currentWR,
  };
}

/**
 * Prepare performance data with all metrics for the selected time period.
 *
 * Fetches performance metrics (ROI, CAGR, TWR, IRR, Sharpe, Drawdown, YOC, Current Yield)
 * for the specified time filter (yearly = YTD, or January to December of a past year; total = ALL).
 *
 * Monthly exports are not supported as performance metrics require multiple time periods.
 *
 * The report measures the SAME base as the Rendimenti page: the snapshots are projected through
 * `resolvePerformanceBase` (the one resolution, doc/guide/rendimenti.md) and the pension boundary
 * flows ride along. Until 2026-09-07 this was a third call site on the RAW snapshots — the whole
 * net worth, house included, with no pension flow — so the PDF printed a different TWR and ROI
 * from the page under the same title, and told no one which perimeter it meant.
 *
 * A yearly report opens on the previous December, as «YTD» does (2026-12-04): until then it received the
 * year's snapshots alone, January was the starting valuation and the window was one month shorter.
 *
 * @param userId - User ID for fetching settings and dividends
 * @param allSnapshots - Every monthly snapshot of the account: the period is selected here
 * @param assets - Every asset of the account, to resolve the base
 * @param timeFilter - Time filter ('yearly' or 'total', monthly returns null)
 * @param cachedExpenses - Optional pre-fetched expenses to avoid duplicate queries
 * @param selectedYear - User-selected year for yearly exports (affects period label)
 * @returns PerformanceData with metrics, period label and base label, or null if insufficient data
 */
async function preparePerformanceData(
  userId: string,
  allSnapshots: MonthlySnapshot[],
  assets: Asset[],
  timeFilter: TimeFilter = 'total',
  cachedExpenses?: Expense[],
  selectedYear?: number
): Promise<PerformanceData | null> {
  // Early exit for monthly exports (performance metrics not meaningful for single month)
  if (timeFilter === 'monthly') {
    return null;
  }

  // A past year is a custom period, January to December: the selection adds the month before by itself.
  const currentYear = new Date().getFullYear();
  const isPastYear = selectedYear != null && selectedYear < currentYear;
  const timePeriod: TimePeriod = timeFilter !== 'yearly' ? 'ALL' : isPastYear ? 'CUSTOM' : 'YTD';
  const customStart = timePeriod === 'CUSTOM' ? new Date(selectedYear!, 0, 1) : undefined;
  const customEnd = timePeriod === 'CUSTOM' ? endOfMonthBound(selectedYear!, 12) : undefined;

  try {
    // Settings (risk-free rate, dividend category, the three base toggles), the pension
    // contributions the base needs to place the funds' entry and their flows, and the trade ledger
    // the measured boundary flows prefer — the SAME inputs the page and the service give the base,
    // or the report prints a different TWR under the same title (it did while the ledger was left
    // out, 2026-09-07).
    // The BTP series beside them: the report's Sharpe reads the same reference as the page's. A series
    // that cannot be read is the fixed rate (lib/utils/riskFreeRate.ts), as on the page.
    const [settings, contributions, trades, riskFreeSeries] = await Promise.all([
      getSettings(userId),
      getPensionContributions(userId),
      getAssetTransactions(userId),
      fetchBtpYieldSeries().catch(() => null),
    ]);
    const riskFree = buildRiskFreeReference(settings, riskFreeSeries);
    const dividendCategoryId = settings?.dividendIncomeCategoryId;
    const base = resolvePerformanceBase({ snapshots: allSnapshots, assets, contributions, settings, trades });

    // Calculate base performance metrics on the projected snapshots, both flow channels merged in
    const metrics = await calculatePerformanceForPeriod(
      userId,
      base.snapshots,
      timePeriod,
      riskFree,
      customStart,
      customEnd,
      cachedExpenses,
      dividendCategoryId,
      base.pensionFlows,
      base.portfolioFlows
    );

    // Early exit if insufficient data (< 2 snapshots)
    if (metrics.hasInsufficientData) {
      return null;
    }

    // YOC and current yield need the Admin SDK: the same route Rendimenti asks, with the report's
    // one window. A yield that cannot be read leaves the report without it (the metrics above
    // stand), as the page does.
    const REPORT_YIELD_KEY = 'report';
    try {
      const yieldsByKey = await fetchPerformanceYields(userId, [
        { key: REPORT_YIELD_KEY, startDate: metrics.startDate, dividendEndDate: metrics.dividendEndDate, numberOfMonths: metrics.numberOfMonths },
      ]);
      Object.assign(metrics, yieldsByKey[REPORT_YIELD_KEY]);
    } catch (error) {
      console.warn('Dividend yields not read for the PDF:', error);
    }

    // Generate period label for display
    const displayYear = selectedYear ?? new Date().getFullYear();
    const periodLabel = timeFilter === 'yearly'
      ? (isPastYear ? `Anno ${displayYear}` : `YTD ${displayYear}`)
      : 'Tutto lo storico';

    return {
      metrics,
      periodLabel,
      baseLabel: describeMeasurementBase(base),
      dividendsTracked: Boolean(dividendCategoryId),
    };

  } catch (error) {
    console.error('Error preparing performance data for PDF:', error);
    return null;
  }
}

/**
 * Prepare summary data aggregating key metrics. What the assets alone can say is computed here when its section
 * is left out of the report; what needs a read of its own (the expenses, the FIRE settings) stays null, and the
 * page says why: until 2026-12-29 it read «100 / 100», «FIRE 0,0%» and «0,00×», measures nobody had made.
 */
export function prepareSummaryData(
  data: PDFSectionData,
  context: PDFDataContext,
  sections: SectionSelection,
  /** Every row up to the report's day, when Cashflow read them. */
  expenses: Expense[] | null = null
): SummaryData {
  const portfolio = data.portfolio ?? preparePortfolioData(context.assets);
  const { holdings } = portfolio;
  const allocation = data.allocation ?? prepareAllocationData(context.assets, context.allocationTargets);
  const fire = data.fire;
  const cashflow = data.cashflow;

  // Determine top asset class
  let topAssetClass: string | null = null;
  if (allocation.byAssetClass.length > 0) {
    const sorted = [...allocation.byAssetClass].sort((a, b) => b.currentValue - a.currentValue);
    topAssetClass = sorted[0].displayName;
  }

  // Calculate allocation score (how close to targets)
  let allocationScore: number | null = null;
  if (allocation.hasTargets) {
    const deviations = allocation.byAssetClass
      .filter(a => a.differencePercent !== undefined)
      .map(a => Math.abs(a.differencePercent!));

    if (deviations.length > 0) {
      const avgDeviation = deviations.reduce((sum, d) => sum + d, 0) / deviations.length;
      allocationScore = Math.max(0, 100 - avgDeviation * 5); // Each 1% deviation reduces score by 5 points
    }
  }

  // Build sections included list
  const sectionsIncluded: string[] = [];
  if (sections.portfolio) sectionsIncluded.push(PDF_SECTION_TITLES.portfolio);
  if (sections.allocation) sectionsIncluded.push(PDF_SECTION_TITLES.allocation);
  if (sections.history) sectionsIncluded.push(PDF_SECTION_TITLES.history);
  if (sections.cashflow) sectionsIncluded.push(PDF_SECTION_TITLES.cashflow);
  // Too few snapshots leave it out of the document (`preparePerformanceData`).
  if (sections.performance && data.performance) sectionsIncluded.push(PDF_SECTION_TITLES.performance);
  if (sections.fire) sectionsIncluded.push(PDF_SECTION_TITLES.fire);
  if (sections.summary) sectionsIncluded.push(PDF_SECTION_TITLES.summary);

  return {
    totalNetWorth: portfolio.totalValue,
    liquidNetWorth: portfolio.liquidValue,
    holdings,
    topAssetClass,
    weightedTER: portfolio.weightedTER,
    unrealizedGains: portfolio.totalUnrealizedGains,
    allocationScore,
    fireProgress: fire && fire.fireNumber > 0 ? fire.progressToFI : null,
    incomeToExpenseRatio: cashflow && cashflow.totalExpenses > 0 && !isIncomeBelowZero(cashflow.totalIncome) ? cashflow.incomeToExpenseRatio : null,
    generatedAt: context.generatedAt,
    sectionsIncluded,
    dataCompleteness: {
      snapshotCount: context.snapshots.length,
      assetCount: holdings.instruments + holdings.accounts + holdings.loans,
      expenseCount: expenses?.length ?? null,
    },
  };
}

/**
 * Helper: Get Italian display name for asset class
 */
function getAssetClassName(assetClass: string): string {
  const names: Record<string, string> = {
    equity: 'Azionario',
    bonds: 'Obbligazionario',
    crypto: 'Criptovalute',
    realestate: 'Immobiliare',
    commodity: 'Materie Prime',
    cash: 'Liquidità',
    trendFollowing: 'Trend Following',
    carry: 'Carry',
  };
  return names[assetClass] || assetClass;
}

