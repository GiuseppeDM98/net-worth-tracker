// types/pdf.ts
// TypeScript interfaces for PDF export functionality

import type { HoldingCounts } from '@/lib/utils/patrimonioSummary';
import type { Asset, MonthlySnapshot, AssetAllocationTarget } from '@/types/assets';
import type { PerformanceMetrics } from '@/types/performance';
import type { CashflowBasis } from '@/lib/utils/cashflowBasis';

// ============================================
// Core PDF Data Types
// ============================================

export interface PDFDataContext {
  userId: string;
  userName: string;
  generatedAt: Date;
  /** The snapshots of the chosen period: the rows the report prints. */
  snapshots: MonthlySnapshot[];
  /** The whole history: a yearly measure opens on the previous December (2026-12-04). */
  allSnapshots: MonthlySnapshot[];
  assets: Asset[];
  allocationTargets: AssetAllocationTarget;
  timeFilter?: TimeFilter;
  selectedYear?: number;
  selectedMonth?: number;
}

export interface SectionSelection {
  portfolio: boolean;
  allocation: boolean;
  history: boolean;
  cashflow: boolean;
  performance: boolean;
  fire: boolean;
  summary: boolean;
}

// ============================================
// Time Filter Types
// ============================================

// Time period filters for PDF report generation.
// - 'total': All available historical data
// - 'yearly': Full year data (12 months)
// - 'monthly': Single month data
export type TimeFilter = 'total' | 'yearly' | 'monthly';

export interface TimeFilterValidation {
  hasMonthlyData: boolean;     // true if at least 1 snapshot in current month
  hasYearlyData: boolean;      // true if at least 2 snapshots in current year
  hasTotalData: boolean;       // true if at least 2 snapshots total
  currentMonth: number;        // 1-12
  currentYear: number;         // e.g., 2025
}

export interface PDFSectionData {
  portfolio?: PortfolioData;
  allocation?: AllocationData;
  history?: HistoryData;
  cashflow?: CashflowData;
  performance?: PerformanceData;
  fire?: FireData;
  summary?: SummaryData;
}

// ============================================
// Section-Specific Data Types
// ============================================

export interface PortfolioData {
  assets: AssetRow[];
  /** The held positions by kind; a sold-out one stays in the inventory and in no count. */
  holdings: HoldingCounts;
  totalValue: number;
  liquidValue: number;
  illiquidValue: number;
  /** Null with no instrument carrying a TER, as `annualCost`: a cost nobody recorded is not «0,00%». */
  weightedTER: number | null;
  /** Null with no position carrying a price of carry. */
  totalUnrealizedGains: number | null;
  /** On the price of carry (`summarizeUnrealizedGains`), the figure of Patrimonio's Rendimento tile. */
  totalUnrealizedGainsPercent: number | null;
  annualCost: number | null;
}

export interface AssetRow {
  ticker: string;
  name: string;
  assetClass: string;
  assetType: string;
  quantity: number;
  currentPrice: number;
  totalValue: number;
  weight: number | null;       // % of what is owned (lib/utils/ownedWeight.ts); null for a debt
  unrealizedGain?: number;
  unrealizedGainPercent?: number;
  ter?: number;
  isLiquid: boolean;
}

export interface AllocationData {
  byAssetClass: AssetClassAllocation[];
  rebalancingNeeded: boolean;
  rebalancingActions: RebalancingAction[];
  hasTargets: boolean;
}

export interface AssetClassAllocation {
  assetClass: string;
  displayName: string;
  currentValue: number;
  currentPercent: number;
  targetPercent?: number;
  difference?: number;          // Absolute EUR difference
  differencePercent?: number;   // Percentage point difference
}

export interface RebalancingAction {
  assetClass: string;
  action: 'buy' | 'sell';
  amount: number;
}

export interface HistoryData {
  netWorthEvolution: NetWorthDataPoint[];
  assetClassEvolution: AssetClassEvolutionPoint[];
  yoyComparison: YoYDataPoint[];
  latestSnapshot?: MonthlySnapshot;
  oldestSnapshot?: MonthlySnapshot;
  totalGrowth?: number | null;  // % growth from oldest to latest; null from a base of zero or below
  totalGrowthAbsolute?: number; // EUR growth
}

export interface NetWorthDataPoint {
  date: string;                 // 'YYYY-MM'
  totalNetWorth: number;
  liquidNetWorth: number;
  illiquidNetWorth: number;
  note?: string;
}

interface AssetClassEvolutionPoint {
  date: string;
  equity: number;
  bonds: number;
  crypto: number;
  realestate: number;
  commodity: number;
  cash: number;
}

export interface YoYDataPoint {
  year: number;
  startValue: number;
  endValue: number;
  growth: number;               // Absolute EUR
  growthPercent: number | null; // null from a base of zero or below
}

export interface CashflowData {
  totalIncome: number;
  totalExpenses: number;
  netCashflow: number;
  incomeToExpenseRatio: number;
  byCategory: CategoryBreakdown[];
  monthlyTrend: MonthlyTrendPoint[];
  numberOfMonthsTracked: number;  // Number of unique months with tracked expenses
  averageMonthlySavings: number;  // netCashflow / numberOfMonthsTracked
  // The months the figures actually cover, 'YYYY-MM', ascending. The section prints the first
  // and the last as its scope: on a Totale export the window is NOT all of history.
  windowMonths: string[];
  // The floor a Totale export applied (`cashflowHistoryStartYear`), or null when the window is
  // bounded by the picked period instead. It exists so the section can DECLARE the floor —
  // Storico, Rendimenti and FIRE stay unbounded, and a reader told "Totale" will otherwise
  // read the gap as months with no spending (doc/guide/email-pdf.md § PDF Export).
  historyFloorYear: number | null;
  /** The rows of the period dated after the report's day: in the calendar, left out of every figure. */
  scheduledCount: number;
}

export interface CategoryBreakdown {
  categoryName: string;
  subCategoryName?: string;
  amount: number;
  percent: number;              // % of total expenses
  transactionCount: number;
}

interface MonthlyTrendPoint {
  month: string;                // 'YYYY-MM'
  income: number;
  expenses: number;
  net: number;
}

export interface FireData {
  fireNumber: number;
  currentNetWorth: number;
  progressToFI: number;         // % (0-100+)
  annualExpenses: number;
  annualIncome: number;
  /** The months the expenses and the income stand on. */
  cashflowBasis: CashflowBasis;
  safeWithdrawalRate: number;   // Default 4%
  yearsOfExpensesCovered: number;
  currentWithdrawalRate?: number;
  historicalData?: FireHistoricalPoint[];
}

interface FireHistoricalPoint {
  month: string;
  netWorth: number;
  expenses: number;
  income: number;
  sustainableWithdrawal: number;
}

export interface SummaryData {
  totalNetWorth: number;
  liquidNetWorth: number;
  holdings: HoldingCounts;
  /** Every figure below is null when nothing measured it: its section left out, or nothing recorded to stand on. */
  topAssetClass: string | null;
  weightedTER: number | null;
  unrealizedGains: number | null;
  allocationScore: number | null;      // 0-100 (how close to targets)
  fireProgress: number | null;
  incomeToExpenseRatio: number | null;
  generatedAt: Date;
  sectionsIncluded: string[];
  dataCompleteness: {
    snapshotCount: number;
    assetCount: number;
    /** The rows up to the report's day; null without Cashflow, the one section that loads the whole list. */
    expenseCount: number | null;
  };
}

/**
 * Performance data for PDF export.
 * Contains performance metrics and period label for display.
 */
export interface PerformanceData {
  metrics: PerformanceMetrics;
  periodLabel: string;  // "YTD 2026" or "Tutto lo storico"
  /**
   * The measured base, in the page's own words (`describeMeasurementBase`): the report measures the
   * SAME capital as the Rendimenti page — the managed portfolio, pension funds in as flows when the
   * toggle says so — and says it, since a reader told «Rendimenti» otherwise assumes the whole net worth.
   */
  baseLabel: string;
  /** False without a dividend category in Impostazioni: nothing was counted, which is not «0 €». */
  dividendsTracked: boolean;
}

// ============================================
// PDF Generation Types
// ============================================

export interface PDFGenerateOptions {
  userId: string;
  userName: string;
  sections: SectionSelection;
  snapshots: MonthlySnapshot[];
  /** As in `PDFDataContext`. */
  allSnapshots: MonthlySnapshot[];
  assets: Asset[];
  allocationTargets: AssetAllocationTarget;
  timeFilter?: TimeFilter;     // Optional: default 'total'
  selectedYear?: number;
  selectedMonth?: number;
}
