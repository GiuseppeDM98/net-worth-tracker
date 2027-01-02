import { PieChartData } from '@/types/assets';
import type { ExpenseType } from '@/types/expenses';
import type { PeriodSalesSummary } from '@/lib/utils/periodSales';
import type { MonthFlows } from '@/lib/utils/marketEffect';
import type { OwnershipSummary } from '@/lib/utils/assetOwnership';

export interface DashboardOverviewSparklinePoint {
  month: number;
  year: number;
  totalNetWorth: number;
}

/** A change: no percentage when the snapshot it starts from stands at or below zero (`netWorthChangePct`). */
interface DashboardOverviewVariation {
  value: number;
  percentage: number | null;
}

// Single category amount used in the cashflow breakdown (top-5 spese/entrate per categoria).
export interface DashboardOverviewCategoryAmount {
  // Display label; carries a type qualifier when two same-named categories collide.
  category: string;
  // Category document id (name-fallback for legacy rows) — the row's identity.
  // Optional only because payloads cached before source version 5 lack it.
  categoryKey?: string;
  // The category's type ('income' for the income list) — the second half of the Scheda's
  // address on Analisi (?focusType&focusCat). Optional: payloads before source version 17 lack it.
  expenseType?: ExpenseType;
  amount: number;
  // Percentage of the total expenses (or total income) for the current month.
  percentage: number;
}

// Compact asset summary used in the "N Asset in Portafoglio" overview card.
export interface DashboardOverviewTopAsset {
  id: string;
  name: string;
  // Raw AssetType value ('stock' | 'etf' | 'bond' | ...) — mapped to Italian labels in UI.
  assetType: string;
  // Raw AssetClass value ('equity' | 'bonds' | ...) — used to derive the icon color.
  assetClass: string;
  // The asset's value in EUR — for a property, NET of the loans that finance it (owner,
  // 2026-10-17, `rankTopAssets`): the house is what it is worth minus its mortgage, and the
  // mortgage is no row of its own here.
  totalValue: number;
  // The share of what is owned (lib/utils/ownedWeight.ts), a property at its equity; null for a debt.
  portfolioPercent: number | null;
  // Null when the asset has no cost basis (cash, imported positions).
  returnPercent: number | null;
  // The debt netted off `totalValue` (the mortgages' principal), so the row can say «netto del
  // mutuo di 95.000 €». Absent on an asset with no loan behind it and on payloads before source version 23.
  debtNetted?: number;
}

// One instrument's share of the annual management cost (value × TER), largest first
// (see rankCostDrivers in lib/utils/dashboardOverviewUtils.ts).
export interface DashboardOverviewCostDriver {
  id: string;
  name: string;
  totalExpenseRatio: number;
  annualCost: number;
}

// One asset class whose MARKET PRICE moved the portfolio this month, most-significant
// first — the user's own buys and sells are excluded by construction
// (see computeTopMovers in lib/utils/dashboardOverviewUtils.ts).
export interface DashboardOverviewMover {
  assetClass: string;
  label: string;
  delta: number;
}

// One INSTRUMENT whose market price moved the portfolio this month, largest absolute
// effect first — the same attribution as DashboardOverviewMover, before it is folded into
// classes (see computeTopInstrumentMovers in lib/utils/dashboardOverviewUtils.ts). Patrimonio's
// verdict names the first one; its hero footer lists the first three.
export interface DashboardOverviewInstrumentMover {
  id: string;
  name: string;
  delta: number;
}

// The single most relevant in-progress Goal-Based Investing goal, surfaced on the
// companion card footer (see pickFeaturedGoalProgress in lib/utils/dashboardOverviewUtils.ts).
export interface DashboardOverviewGoalProgress {
  goalId: string;
  goalName: string;
  goalColor: string;
  currentValue: number;
  targetAmount: number;
  progressPercentage: number;
}

export interface DashboardOverviewExpenseStats {
  currentMonth: {
    income: number;
    expenses: number;
    net: number;
    /**
     * The part of `expenses` dated after the payload was computed (instalments and
     * recurring rows of the rest of the month): the month-end projection adds it as it is
     * instead of scaling it by the days left. Absent on payloads older than source v10.
     */
    expensesScheduled?: number;
    /**
     * The part of `income` dated after the payload was computed, so the verdict can judge what
     * was saved SO FAR (income − expenses already happened). Absent on payloads older than v19.
     */
    incomeScheduled?: number;
  };
  previousMonth: {
    income: number;
    expenses: number;
    net: number;
  };
  delta: {
    income: number;
    expenses: number;
    net: number;
  };
  // Top-5 expense categories for the current month, sorted by amount desc.
  topExpenseCategories: DashboardOverviewCategoryAmount[];
  // Top-5 income categories for the current month, sorted by amount desc.
  topIncomeCategories: DashboardOverviewCategoryAmount[];
  // Sum of ALL the income categories above zero, the whole `topIncomeCategories` are shares of: the month's
  // income is lower when a category nets below zero. Absent on a summary written before 2026-12-27.
  incomeAboveZero?: number;
}

export interface DashboardOverviewPayload {
  metrics: {
    totalValue: number;
    liquidNetWorth: number;
    illiquidNetWorth: number;
    // Liquid sub-breakdown for the redesigned Liquid card.
    cashNetWorth: number;              // assets where assetClass === 'cash'
    liquidInvestmentsNetWorth: number; // liquid assets that are not cash
    netTotal: number;
    liquidNetTotal: number;
    unrealizedGains: number;
    estimatedTaxes: number;
    liquidEstimatedTaxes: number;
    portfolioTER: number;
    annualPortfolioCost: number;
    annualStampDuty: number;
  };
  variations: {
    monthly: DashboardOverviewVariation | null;
    yearly: DashboardOverviewVariation | null;
  };
  expenseStats: DashboardOverviewExpenseStats | null;
  charts: {
    assetClassData: PieChartData[];
    assetData: PieChartData[];
    liquidityData: PieChartData[];
  };
  flags: {
    assetCount: number;
    hasCostBasisTracking: boolean;
    hasTERTracking: boolean;
    hasStampDuty: boolean;
    currentMonthSnapshotExists: boolean;
    /**
     * Every asset DOCUMENT of the account, the ones at quantity 0 included (`assetCount` counts only what is
     * held). Absent on a summary computed before source version 28: unknown, never 0.
     */
    assetDocCount?: number;
    /**
     * The asset documents that are not a `loan`: a debt is never the account's first instrument. Absent on an
     * older summary.
     */
    instrumentDocCount?: number;
    /**
     * Of those, the ones at a quantity other than 0 — `!== 0`, not `> 0`: a current account in the red is held.
     * Absent on an older summary.
     */
    instrumentHeldCount?: number;
    /** The monthly snapshots stored, the current month's and the test ones included. Absent on an older summary. */
    snapshotCount?: number;
    /**
     * A row of any type exists in `expenses`. Absent on an older summary AND when the probe failed: unknown,
     * never «none» (DESIGN.md → The Absence-Has-Three-Names Rule: a failed read is not an empty account).
     */
    hasExpenses?: boolean;
  };
  freshness: {
    source: 'materialized_summary' | 'live_recompute';
    updatedAt: string;
    computedAt: string;
    sourceVersion: number;
    stale: boolean;
  };
  // Top assets sorted by totalValue desc (up to 15 active assets) for the
  // portfolio list card. Optional so old cached docs degrade gracefully.
  topAssets?: DashboardOverviewTopAsset[];
  // Last 3 historical snapshots for the hero sparkline — optional so old cached
  // docs degrade gracefully (no sparkline shown until next recompute).
  sparklineData?: DashboardOverviewSparklinePoint[];
  // All-time-high check for the "Nuovo massimo storico" chip next to the hero
  // variation chips. Optional so old cached docs degrade gracefully (no badge
  // until next recompute). previousAllTimeHigh is null when there's no prior
  // snapshot to compare against (first-ever snapshot).
  ath?: {
    previousAllTimeHigh: number | null;
    isNewATH: boolean;
  };
  // Every asset class whose market price moved this month vs the previous snapshot,
  // largest effect first — the "Mercato:" digest under the hero sparkline. Optional so
  // old cached docs degrade gracefully (line simply doesn't render).
  topMovers?: DashboardOverviewMover[];
  // Portfolio-wide market (price) effect this month — the part of the monthly change
  // that is return rather than the user's own flows. null = not attributable (no prior
  // snapshot, or one without a per-asset breakdown), distinct from a measured 0.
  // Optional so old cached docs degrade gracefully.
  marketEffect?: number | null;
  // The user's money that moved the net worth outside the cashflow since the previous snapshot:
  // the pension contributions and the principal repaid per debt (lib/utils/marketEffect.ts →
  // `MonthFlows`), named in the month's split instead of «altre variazioni». null exactly when
  // `marketEffect` is; optional so old cached docs degrade to the split without them.
  monthFlows?: MonthFlows | null;
  // The instruments behind `topMovers`, each by its own price effect (capped at ten). Optional
  // so old cached docs degrade gracefully (Patrimonio's verdict drops its driver clause).
  topInstrumentMovers?: DashboardOverviewInstrumentMover[];
  // The current month's sales from the trade ledger — proceeds, realized gain and the ESTIMATED
  // tax withheld on it (lib/utils/periodSales.ts) — so a falling month can name what left the
  // portfolio besides the market. null = nothing sold this month; optional so old cached docs
  // degrade gracefully (the verdicts drop the sales clause).
  monthSales?: PeriodSalesSummary | null;
  // Single most relevant in-progress goal (Goal-Based Investing), only present
  // when the user has the feature enabled and at least one goal in progress.
  goalProgress?: DashboardOverviewGoalProgress | null;
  // Every in-progress goal in featured order (head = goalProgress) — the Obiettivi tile
  // shows the first few. Optional so old cached docs degrade to the single goal.
  goalProgressList?: DashboardOverviewGoalProgress[];
  // The household's wealth by «Intestatario» (lib/utils/assetOwnership.ts, since source version 22):
  // one row per member holding something, then «In comune» and the orphaned ids. null exactly when
  // no held asset names a person — the Intestatari tile does not exist then; optional so old cached
  // docs degrade the same way.
  ownership?: OwnershipSummary | null;
  // Held instruments with a TER, by annual cost — the Costi tile names the top few.
  // Optional so old cached docs degrade gracefully.
  costDrivers?: DashboardOverviewCostDriver[];
}
