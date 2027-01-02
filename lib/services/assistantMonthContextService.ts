/**
 * Assistant Context Builder (server-side, Admin SDK)
 *
 * Builds AssistantMonthContextBundle for a given user and period. All builders
 * use Firebase Admin SDK because they run inside API routes — the client
 * Firestore SDK requires an authenticated browser session unavailable server-side.
 *
 * Period types (encoded in selector.month):
 *   month > 0  → standard monthly analysis
 *   month === 0 → full-year analysis (selector.year is the year)
 *   month === -1 → YTD (Jan 1 → latest month of current year)
 *   month === -2 → total history (cashflowHistoryStartYear → now)
 *
 * A fifth builder, buildAssistantPeriodRangeContext, covers an arbitrary run of months
 * inside one year (quarters and semesters, which the four selector codes above cannot
 * express). It is the periodic emails' entry point — see its own doc comment for why the
 * window travels as a data-quality note rather than as a new bundle field.
 *
 * Design decisions:
 * - Never uses Date.getMonth() / getFullYear() for domain grouping — snapshots
 *   are identified by their stored `year`/`month` integer fields.
 * - Every expense window is an ITALIAN calendar window (`getItalyMonthBoundsUtc`,
 *   `getItalyMonthRangeBoundsUtc`, 2026-10-20): the rows are dated at Italian midnight and the
 *   process runs in UTC on Vercel, so a window built with `new Date(year, month - 1, 1)` filed
 *   the 1st of a month under the month before — Cashflow › Tracciamento never did. The end bound
 *   is the last millisecond of the last day, so a range query keeps everything recorded that day.
 * - Dummy snapshots are excluded by default because they are synthetic test
 *   fixtures that would distort real portfolio numbers. They can be included by
 *   passing includeDummySnapshots = true, intended for test accounts only.
 * - Dividends are separated from other income using dividendIncomeCategoryId
 *   from the user's settings, matching the pattern in performanceService.ts.
 * - allocationChanges is capped at the top 5 by absolute change (by value without a baseline) to keep the
 *   context bundle lean for the prompt builder.
 * - Sub-category allocation is built by cross-referencing snapshot byAsset values
 *   with live asset records. Uses current asset metadata for all periods — close
 *   enough for portfolio analysis since subCategory rarely changes.
 */

import { netWorthChangePct } from '@/lib/utils/cents';
import { Timestamp } from 'firebase-admin/firestore';
import { adminDb } from '@/lib/firebase/admin';
import { MONTH_NAMES } from '@/lib/constants/months';
import { getItalyDateIso, getItalyDayBoundsUtc, getItalyMonthBoundsUtc, getItalyMonthRangeBoundsUtc, getItalyMonthYear, toDate } from '@/lib/utils/dateHelpers';
import { REGISTER_RECENT_MONTHS, type AssistantRegisterContextInput } from '@/lib/utils/assistantRegisterContext';
import { normalizeBudgetItem } from '@/lib/utils/budgetUtils';
import { getDashboardOverview } from '@/lib/services/dashboardOverviewService';
import { isLedgerInitialized } from '@/lib/server/assetTransactionUseCase';
import type { BudgetConfig, BudgetItem } from '@/types/budget';
import type { CostCenter } from '@/types/costCenters';
import { AssistantMonthContextBundle, AssistantMonthSelectorValue, AssistantTodayContext } from '@/types/assistant';
import { Asset, AssetAllocationSettings, MonthlySnapshot } from '@/types/assets';
import { CashflowBreakdown, Expense, ExpenseCategory } from '@/types/expenses';
import { GoalBasedInvestingData } from '@/types/goals';
import { buildCashflowBreakdown } from '@/lib/utils/expenseBreakdown';
import { calculateGoalProgress, deriveTargetAllocationFromGoals } from '@/lib/utils/goalMath';
import { computeGoalTrajectory } from '@/lib/utils/goalTrajectory';
import { buildMilestones } from '@/lib/utils/goalsSummary';
import { getGoalDataAdmin } from '@/lib/server/goalData';
import { AssetTransaction } from '@/types/assetTransactions';
import { Dividend } from '@/types/dividend';
import { PensionContribution } from '@/types/pension';
import { calculateAssetValue } from '@/lib/services/assetService';
import { assignmentFraction, assignmentSlice } from '@/lib/utils/goalMath';
import { formatOwnerSlice } from '@/lib/utils/assetOwnership';
import { sliceUnit } from '@/lib/utils/assetSlice';
import { buildAssistantPortfolioContext, type AssistantPortfolioPeriod } from '@/lib/utils/assistantPortfolioContext';
import { buildAssistantNetWorthDrivers, pensionPaidInByClass, type AssistantNetWorthDrivers } from '@/lib/utils/assistantNetWorthDrivers';
import { resolvePensionReturnStart } from '@/lib/utils/pensionReturn';
import {
  CASHFLOW_BLOCK_FUTURE_MONTHS,
  type CashflowBlockInput,
} from '@/lib/utils/cashflowBlock';

const MAX_ALLOCATION_CHANGES = 5;

// How many largest single expenses reach the prompt, by period length. A flat 5 used to
// apply to every period: five transactions out of five years of history is noise, while
// five out of one month is a real signal.
const TOP_INDIVIDUAL_EXPENSES_MONTH = 5;
const TOP_INDIVIDUAL_EXPENSES_YEAR = 10;
const TOP_INDIVIDUAL_EXPENSES_HISTORY = 15;

// Above this share of spending without a subcategory, the bundle declares the gap.
const UNCLASSIFIED_SUBCATEGORY_NOTE_THRESHOLD = 0.3;

/**
 * Finds a snapshot for the exact year/month.
 * Dummy snapshots are excluded unless includeDummy is true (test accounts only).
 */
function findSnapshot(
  snapshots: MonthlySnapshot[],
  year: number,
  month: number,
  includeDummy = false
): MonthlySnapshot | null {
  return (
    snapshots.find((s) => s.year === year && s.month === month && (!s.isDummy || includeDummy)) ?? null
  );
}

/**
 * Returns the previous month selector (handles January -> December wrap).
 */
function getPreviousMonth(year: number, month: number): { year: number; month: number } {
  if (month === 1) {
    return { year: year - 1, month: 12 };
  }
  return { year, month: month - 1 };
}

/**
 * Returns the latest snapshot within the given year, or null.
 * Snapshots are assumed to be ordered by year/month ascending.
 * Dummy snapshots are excluded unless includeDummy is true (test accounts only).
 */
function findLatestSnapshotInYear(
  snapshots: MonthlySnapshot[],
  year: number,
  includeDummy = false
): MonthlySnapshot | null {
  const inYear = snapshots.filter((s) => s.year === year && (!s.isDummy || includeDummy));
  if (inYear.length === 0) return null;
  return inYear[inYear.length - 1];
}

/**
 * Returns the latest snapshot at or before the given year, or null.
 * Dummy snapshots are excluded unless includeDummy is true (test accounts only).
 */
function findLatestSnapshotAtOrBeforeYear(
  snapshots: MonthlySnapshot[],
  maxYear: number,
  includeDummy = false
): MonthlySnapshot | null {
  const eligible = snapshots.filter((s) => s.year <= maxYear && (!s.isDummy || includeDummy));
  if (eligible.length === 0) return null;
  return eligible[eligible.length - 1];
}

// ─── Admin SDK fetchers ──────────────────────────────────────────────────────

export async function fetchSnapshots(userId: string): Promise<MonthlySnapshot[]> {
  const snap = await adminDb
    .collection('monthly-snapshots')
    .where('userId', '==', userId)
    .orderBy('year', 'asc')
    .orderBy('month', 'asc')
    .get();

  return snap.docs.map((doc) => {
    const data = doc.data();
    return {
      ...data,
      createdAt: toDate(data.createdAt),
    } as MonthlySnapshot;
  });
}

export async function fetchExpenses(
  userId: string,
  startDate: Date,
  endDate: Date
): Promise<Expense[]> {
  const snap = await adminDb
    .collection('expenses')
    .where('userId', '==', userId)
    .where('date', '>=', Timestamp.fromDate(startDate))
    .where('date', '<=', Timestamp.fromDate(endDate))
    .get();

  return snap.docs.map((doc) => {
    const data = doc.data();
    return {
      id: doc.id,
      ...data,
      date: toDate(data.date),
      createdAt: toDate(data.createdAt),
      updatedAt: toDate(data.updatedAt),
    } as Expense;
  });
}

/** The settings the server reads, a field at a time: the EIGHTH place a new settings field is added to (doc/guide/impostazioni.md § Settings). */
export async function fetchSettings(userId: string): Promise<AssetAllocationSettings | null> {
  const doc = await adminDb.collection('assetAllocationTargets').doc(userId).get();
  if (!doc.exists) {
    return null;
  }
  const data = doc.data();
  if (!data) {
    return null;
  }
  // Only the fields needed for context building — not the full settings shape — each new reader adds its fields here.
  // targets is included so the prompt can show allocation target vs current gap;
  // the two goal flags decide whether the goals block exists at all and whether
  // those targets are still the ones the app measures against.
  return {
    dividendIncomeCategoryId: data.dividendIncomeCategoryId,
    cashflowHistoryStartYear: data.cashflowHistoryStartYear,
    targets: data.targets ?? null,
    goalBasedInvestingEnabled: data.goalBasedInvestingEnabled,
    goalDrivenAllocationEnabled: data.goalDrivenAllocationEnabled,
    // The household and the owner's age, for the portfolio block (2026-10-20).
    familyMembers: data.familyMembers ?? [],
    userAge: data.userAge,
    // The two default accounts, for the CASHFLOW 12 MESI block's account roles (2026-11).
    defaultDebitCashAssetId: data.defaultDebitCashAssetId,
    defaultCreditCashAssetId: data.defaultCreditCashAssetId,
    // Registra (2026-11): which optional fields a row may carry, where a fee lands, the memory switch.
    costCentersEnabled: data.costCentersEnabled,
    expenseSplitEnabled: data.expenseSplitEnabled,
    transferFeeCategoryId: data.transferFeeCategoryId,
    transferFeeSubCategoryId: data.transferFeeSubCategoryId,
    assistantMemoryEnabled: data.assistantMemoryEnabled,
    // The Consulente's operating plan (2026-11-19): the plan's account and the limits of «Criteri del modello».
    investmentCashAssetId: data.investmentCashAssetId,
    idealAllocation: data.idealAllocation,
    // Where the Driver starts to read the pension funds' return, as on Storico (2026-12-20).
    pensionReturnStartMonth: data.pensionReturnStartMonth,
  } as AssetAllocationSettings;
}

/** Every cost centre of the user; the register context keeps those not archived, the Assistente's tool all of them. */
export async function fetchCostCenters(userId: string): Promise<CostCenter[]> {
  const snap = await adminDb.collection('costCenters').where('userId', '==', userId).get();
  return snap.docs.map((doc) => {
    const data = doc.data();
    return {
      id: doc.id,
      ...data,
      archivedAt: data.archivedAt ? toDate(data.archivedAt) : null,
      createdAt: toDate(data.createdAt),
      updatedAt: toDate(data.updatedAt),
    } as CostCenter;
  });
}

/** `budgets/{uid}`, its items back-filled as the Budget tab reads them; null when the user has none. */
export async function fetchBudgetConfig(userId: string): Promise<BudgetConfig | null> {
  const doc = await adminDb.collection('budgets').doc(userId).get();
  const data = doc.data();
  if (!doc.exists || !data) return null;
  return {
    ...data,
    userId,
    items: ((data.items ?? []) as BudgetItem[]).map(normalizeBudgetItem),
    updatedAt: toDate(data.updatedAt),
  } as BudgetConfig;
}

/**
 * The inputs of the Registra mode's block (lib/utils/assistantRegisterContext.ts).
 *
 * The core reads — categories, accounts, settings, centres and the rows of the window — reject
 * together: without them no row can be proposed, and the route answers its 500 before any event.
 * The window is Italian on both ends: from the first day of the month eleven months back to the
 * end of today (a row in calendar later is not «recent»). The two reads of the month — the
 * Panoramica's summary and the budget — are settled apart, because neither may fail the stream:
 * a rejected one prints its own sentence in the block, never a zero.
 */
export async function fetchRegisterInputs(userId: string, now: Date): Promise<AssistantRegisterContextInput> {
  const { year, month } = getItalyMonthYear(now);
  const first = year * 12 + (month - 1) - (REGISTER_RECENT_MONTHS - 1);
  const start = getItalyMonthBoundsUtc(Math.floor(first / 12), (first % 12) + 1).start;
  const end = getItalyDayBoundsUtc(now).end;

  const [categories, assets, settings, costCenters, recentExpenses, ledgerReady] = await Promise.all([
    fetchExpenseCategories(userId),
    fetchAssets(userId),
    fetchSettings(userId),
    fetchCostCenters(userId),
    fetchExpenses(userId, start, end),
    isLedgerInitialized(userId),
  ]);
  const [overview, budget] = await Promise.allSettled([
    getDashboardOverview(userId, { now }),
    fetchBudgetConfig(userId),
  ]);

  return {
    now,
    categories,
    assets,
    settings,
    costCenters,
    recentExpenses,
    ledgerReady,
    month: {
      stats: overview.status === 'fulfilled' ? overview.value.expenseStats : null,
      budget: budget.status === 'fulfilled' ? budget.value : null,
      budgetFailed: budget.status === 'rejected',
    },
    assetValueOf: calculateAssetValue,
  };
}

/** The three registers the portfolio block reads beside the assets (2026-10-20). */
interface PortfolioDocuments {
  transactions: AssetTransaction[];
  dividends: Dividend[];
  pensionContributions: PensionContribution[];
}

export async function fetchPortfolioDocuments(userId: string): Promise<PortfolioDocuments> {
  const [transactions, dividends, pensionContributions] = await Promise.all([
    adminDb.collection('assetTransactions').where('userId', '==', userId).get(),
    adminDb.collection('dividends').where('userId', '==', userId).get(),
    adminDb.collection('pensionContributions').where('userId', '==', userId).get(),
  ]);
  const withDates = <T>(doc: { id: string; data: () => Record<string, unknown> }, dateFields: string[]): T => {
    const data = doc.data();
    const converted: Record<string, unknown> = { id: doc.id, ...data };
    for (const field of dateFields) if (data[field] !== undefined) converted[field] = toDate(data[field] as never);
    return converted as T;
  };
  return {
    transactions: transactions.docs.map((doc) => withDates<AssetTransaction>(doc, ['date', 'createdAt', 'updatedAt'])),
    dividends: dividends.docs.map((doc) => withDates<Dividend>(doc, ['exDate', 'paymentDate', 'createdAt', 'updatedAt'])),
    pensionContributions: pensionContributions.docs.map((doc) => withDates<PensionContribution>(doc, ['date', 'createdAt'])),
  };
}

/**
 * The period's change split as Storico's Driver splits it, from the snapshot before the period to
 * the one it closes on, over the period's own expenses, the trades and the pension contributions.
 */
function buildDriverFields(
  allSnapshots: MonthlySnapshot[],
  previousSnapshot: MonthlySnapshot | null,
  currentSnapshot: MonthlySnapshot | null,
  includeDummySnapshots: boolean,
  input: { expenses: Expense[]; assets: Asset[]; documents: PortfolioDocuments; settings: AssetAllocationSettings | null; now: Date }
): AssistantNetWorthDrivers | null {
  const contributions = input.documents.pensionContributions;
  return buildAssistantNetWorthDrivers({
    snapshots: allSnapshots.filter((s) => !s.isDummy || includeDummySnapshots),
    from: previousSnapshot,
    to: currentSnapshot,
    context: {
      expenses: input.expenses,
      transactions: input.documents.transactions,
      assets: input.assets,
      pension: { contributions, startMonth: resolvePensionReturnStart(contributions, input.settings?.pensionReturnStartMonth) },
      today: input.now,
    },
  });
}

const monthLower = (month: number) => MONTH_NAMES[month - 1].toLowerCase();

/** «gennaio–novembre 2026», «gennaio 2027» — a stretch of months in the prompt's words; one month is never a range. */
const monthSpan = (year: number, from: number, to: number) =>
  from === to ? `${monthLower(from)} ${year}` : `${monthLower(from)}–${monthLower(to)} ${year}`;
const monthKeyOf = (year: number, month: number) => `${year}-${String(month).padStart(2, '0')}`;

/**
 * A bundle's months as the portfolio block reads them (the pension contributions that moved a fund
 * in them, `valueEffectMonth` keys): from the first month through the last, both included.
 */
function portfolioPeriod(
  from: { year: number; month: number },
  through: { year: number; month: number },
  label: string
): AssistantPortfolioPeriod {
  const before = from.month === 1 ? { year: from.year - 1, month: 12 } : { year: from.year, month: from.month - 1 };
  return { afterKey: monthKeyOf(before.year, before.month), throughKey: monthKeyOf(through.year, through.month), label };
}

/**
 * The portfolio block of every builder: the same documents, the same pure function, so the five
 * periods can never describe five different portfolios. The expenses are the PERIOD's rows (for
 * the last instalment of a loan); everything else is today's.
 */
function buildPortfolioFields(
  assets: Asset[],
  documents: PortfolioDocuments,
  expenses: Expense[],
  settings: AssetAllocationSettings | null,
  goalData: GoalBasedInvestingData | null,
  now: Date,
  period: AssistantPortfolioPeriod | null
): Pick<AssistantMonthContextBundle, 'portfolio'> {
  return {
    portfolio: buildAssistantPortfolioContext({
      period,
      assets,
      transactions: documents.transactions,
      dividends: documents.dividends,
      pensionContributions: documents.pensionContributions,
      expenses,
      targets: settings?.targets ?? null,
      // The quotas only with the feature on: off, the holdings carry no «libero» (not a zero).
      goalAssignments: settings?.goalBasedInvestingEnabled === true && goalData ? goalData.assignments : null,
      familyMembers: settings?.familyMembers ?? [],
      ownerAge: settings?.userAge ?? null,
      assetValueOf: calculateAssetValue,
      now,
    }),
  };
}

/**
 * The context of a free question with NO period (2026-10-20): the portfolio of today and the goals,
 * from the same documents and the same pure functions as the five period builders — never a sixth
 * portfolio. No expenses are read (the loans' «ultima rata nel periodo» needs a period), no snapshot,
 * no cashflow: those are a period's, and the prompt says so.
 */
export async function buildAssistantTodayContext(userId: string): Promise<AssistantTodayContext> {
  const now = new Date();
  const [settings, assets, goalData, portfolioDocuments] = await Promise.all([
    fetchSettings(userId),
    fetchAssets(userId),
    getGoalDataAdmin(userId),
    fetchPortfolioDocuments(userId),
  ]);
  return {
    ...buildGoalFields(settings, goalData, assets, now),
    ...buildPortfolioFields(assets, portfolioDocuments, [], settings, goalData, now, null),
  };
}

/**
 * Fetches user's live assets to get subCategory metadata.
 * Used to build bySubCategoryAllocation from snapshot byAsset values.
 */
export async function fetchAssets(userId: string): Promise<Asset[]> {
  const snap = await adminDb
    .collection('assets')
    .where('userId', '==', userId)
    .get();

  return snap.docs.map((doc) => {
    const data = doc.data();
    return { id: doc.id, ...data } as Asset;
  });
}

/**
 * Fetches the user's full expense category taxonomy, independent of the analysis period.
 */
export async function fetchExpenseCategories(userId: string): Promise<ExpenseCategory[]> {
  const snap = await adminDb
    .collection('expenseCategories')
    .where('userId', '==', userId)
    .get();

  return snap.docs.map((doc) => {
    const data = doc.data();
    return { id: doc.id, ...data, subCategories: data.subCategories || [] } as ExpenseCategory;
  });
}

/**
 * The inputs of the CASHFLOW 12 MESI block (lib/utils/cashflowBlock.ts) in ONE expense read: every row
 * up to the Italian end of the month 12 after the current one — the whole recorded history for the
 * series (2026-11-07: no lower bound; the builder starts at the first month holding a
 * row and never before `cashflowHistoryStartYear`) plus the rows ahead that give the commitments their
 * next date. The end crosses years, so it is a `getItalyMonthBoundsUtc` call on month arithmetic, and
 * the current month is the ITALIAN one: at 23:30 UTC on 31 October it is already November in Rome.
 * The settings come back whole (`fetchSettings`): the Assistente's tools read `costCentersEnabled`
 * from the same read (lib/server/assistant/tools/context.ts).
 */
export async function fetchCashflowBlockInputs(
  userId: string,
  now: Date
): Promise<CashflowBlockInput & { expenses: Expense[]; settings: AssetAllocationSettings | null }> {
  const { year, month } = getItalyMonthYear(now);
  const current = year * 12 + (month - 1);
  const last = current + CASHFLOW_BLOCK_FUTURE_MONTHS;
  const start = new Date(0);   // the whole history: the query keeps its two-sided range, from the epoch
  const end = getItalyMonthBoundsUtc(Math.floor(last / 12), (last % 12) + 1).end;
  const [expenses, settings, assets, categories] = await Promise.all([
    fetchExpenses(userId, start, end),
    fetchSettings(userId),
    fetchAssets(userId),
    fetchExpenseCategories(userId),
  ]);
  return { expenses, todayIso: getItalyDateIso(now), categories, assets, settings, assetValueOf: calculateAssetValue };
}

// ─── Shared helpers ──────────────────────────────────────────────────────────

/**
 * Flattens the user's category taxonomy into the shape the prompt builder needs.
 */
function buildCategoryTaxonomy(
  categories: ExpenseCategory[]
): AssistantMonthContextBundle['expenseCategories'] {
  return categories.map((category) => ({
    name: category.name,
    type: category.type,
    subCategories: category.subCategories.map((sub) => sub.name),
  }));
}

/**
 * Builds bySubCategoryAllocation from a snapshot's byAsset array and live asset metadata.
 *
 * Cross-references assetId from the snapshot with current asset records to get subCategory.
 * Only assets with a non-empty subCategory are included — assets without one are skipped.
 * Result: { assetClass: { subCategory: eurValue } }
 */
function buildSubCategoryAllocation(
  snapshot: MonthlySnapshot | null,
  assets: Asset[]
): AssistantMonthContextBundle['bySubCategoryAllocation'] {
  if (!snapshot?.byAsset || snapshot.byAsset.length === 0) return {};

  // Build a map from assetId → asset for O(1) lookup
  const assetMap = new Map<string, Asset>();
  for (const asset of assets) {
    if (asset.id) {
      assetMap.set(asset.id, asset);
    }
  }

  const result: AssistantMonthContextBundle['bySubCategoryAllocation'] = {};

  for (const entry of snapshot.byAsset) {
    const asset = assetMap.get(entry.assetId);
    if (!asset?.subCategory) continue; // Skip assets without sub-categorisation
    if (!entry.totalValue) continue;

    const assetClass = asset.assetClass ?? 'altro';
    const subCat = asset.subCategory;

    if (!result[assetClass]) {
      result[assetClass] = {};
    }
    result[assetClass][subCat] = (result[assetClass][subCat] ?? 0) + entry.totalValue;
  }

  return result;
}

/**
 * Normalises the user's AssetAllocationTarget into the flat bundle shape.
 *
 * subTargets stored in Firestore use two legacy formats:
 *   - number (old): percentage relative to the asset class
 *   - SubCategoryTarget (new): object with targetPercentage relative to the asset class
 * Both are normalised to a plain number here so prompt builders need no special-casing.
 *
 * Returns null when no targets are configured, so the prompt section is silently omitted.
 */
function buildManualTargetAllocation(
  settings: AssetAllocationSettings | null
): AssistantMonthContextBundle['targetAllocation'] {
  if (!settings?.targets) return null;

  const result: NonNullable<AssistantMonthContextBundle['targetAllocation']> = {};

  for (const [assetClass, config] of Object.entries(settings.targets)) {
    if (!config?.targetPercentage) continue;

    const subTargets: Record<string, number> = {};
    if (config.subTargets) {
      for (const [sub, val] of Object.entries(config.subTargets)) {
        subTargets[sub] = typeof val === 'number' ? val : (val as { targetPercentage: number }).targetPercentage;
      }
    }

    result[assetClass] = {
      targetPercentage: config.targetPercentage,
      ...(Object.keys(subTargets).length > 0 ? { subTargets } : {}),
    };
  }

  return Object.keys(result).length > 0 ? result : null;
}

/**
 * Rebuilds the flat target map from goal-derived asset-class percentages, keeping
 * whatever sub-category structure the user configured in Settings.
 *
 * Mirrors what `buildTargetsFromGoalAllocation` does for the Allocazione page — the
 * class percentages come from the goals, the sub-targets underneath them are still
 * the user's. Rebuilt here instead of imported because that function lives in
 * `assetAllocationService.ts`, which pulls the client Firestore SDK, and because the
 * bundle only needs this flat shape, not a full AssetAllocationTarget.
 */
function buildGoalDrivenTargetAllocation(
  derived: Partial<Record<string, number>>,
  manual: AssistantMonthContextBundle['targetAllocation']
): AssistantMonthContextBundle['targetAllocation'] {
  const result: NonNullable<AssistantMonthContextBundle['targetAllocation']> = {};

  for (const [assetClass, targetPercentage] of Object.entries(derived)) {
    if (!targetPercentage) continue;
    const subTargets = manual?.[assetClass]?.subTargets;
    result[assetClass] = {
      targetPercentage,
      ...(subTargets ? { subTargets } : {}),
    };
  }

  return Object.keys(result).length > 0 ? result : null;
}

/**
 * Builds the three goal-related bundle fields in one pass.
 *
 * They are produced together because they answer ONE question — is the portfolio
 * being steered by the goals or by the manual targets? Splitting them would let the
 * `goals` block say "goal-driven allocation on" while `targetAllocation` still
 * reported the manual numbers the app itself has stopped using.
 *
 * `goals` is null when the feature is off or the user has no goal document: a null
 * the prompt turns into an explicit "Goal-Based Investing non attivo" line, never a
 * silent absence (a model cannot tell an unused feature from missing data).
 */
function buildGoalFields(
  settings: AssetAllocationSettings | null,
  goalData: GoalBasedInvestingData | null,
  assets: Asset[],
  now: Date
): Pick<AssistantMonthContextBundle, 'goals' | 'targetAllocation' | 'targetAllocationSource'> {
  const manualTargets = buildManualTargetAllocation(settings);
  const isEnabled = settings?.goalBasedInvestingEnabled === true;
  const isGoalDriven = settings?.goalDrivenAllocationEnabled === true;

  if (!isEnabled || !goalData) {
    return {
      goals: null,
      targetAllocation: manualTargets,
      targetAllocationSource: 'manual',
    };
  }

  const assetById = new Map(assets.map((asset) => [asset.id, asset]));
  const items = goalData.goals.map((goal) => {
    const progress = calculateGoalProgress(goal, goalData.assignments, assets);
    // The instruments behind the goal, each with its quota as written and its euro today.
    const assignments = goalData.assignments
      .filter((assignment) => assignment.goalId === goal.id)
      .flatMap((assignment) => {
        const asset = assetById.get(assignment.assetId);
        if (!asset) return [];
        const ticker = asset.ticker?.trim();
        return [
          {
            assetName: asset.name.trim(),
            ...(ticker && ticker !== asset.name ? { ticker } : {}),
            quota: formatOwnerSlice(assignmentSlice(assignment), sliceUnit(asset)),
            valueEur: calculateAssetValue(asset) * assignmentFraction(assignment, asset),
          },
        ];
      });
    const trajectory = computeGoalTrajectory({
      currentValue: progress.currentValue,
      targetAmount: goal.targetAmount,
      targetDate: goal.targetDate,
      monthlyContribution: goal.monthlyContribution,
      recommendedAllocation: goal.recommendedAllocation,
      now,
    });
    const deadlinePassed = trajectory.verdict === 'offTrack' && trajectory.monthsToDeadline === 0;
    const deadlineAhead = (trajectory.monthsToDeadline ?? 0) > 0;
    // The page's own arrival: without it the model divided the gap by the instalment, no return counted
    // («aprile 2030» beside a page that says agosto 2029; seen on a real answer, 2026-12-24).
    const milestone = buildMilestones([{ goal, progress, trajectory }]).find((entry) => entry.kind !== 'reached');

    return {
      id: goal.id,
      name: goal.name,
      priority: goal.priority,
      currentValue: progress.currentValue,
      verdict: trajectory.verdict,
      assignments,
      // Only dated goals with a target have a trajectory to project. Carrying the
      // required pace is what lets the assistant answer "di quanto sono in ritardo"
      // with a number instead of computing one itself — which the data rules forbid.
      // Past its deadline a goal has neither: the pace would be the whole gap in one month.
      ...(deadlinePassed ? { deadlinePassed: true as const } : {}),
      ...(milestone
        ? { projectedArrival: { date: milestone.date, monthsLate: milestone.monthsPastDeadline }, assumedAnnualReturn: trajectory.annualReturn }
        : {}),
      ...(trajectory.requiredMonthlyContribution != null && deadlineAhead
        ? {
            requiredMonthlyContribution: trajectory.requiredMonthlyContribution,
            assumedAnnualReturn: trajectory.annualReturn,
          }
        : {}),
      ...(trajectory.projectedValueAtDeadline != null && deadlineAhead
        ? { projectedValueAtDeadline: trajectory.projectedValueAtDeadline }
        : {}),
      ...(goal.targetAmount != null ? { targetAmount: goal.targetAmount } : {}),
      ...(goal.targetDate != null ? { targetDateIso: goal.targetDate } : {}),
      ...(goal.monthlyContribution != null ? { monthlyContribution: goal.monthlyContribution } : {}),
      ...(goal.recommendedAllocation != null ? { recommendedAllocation: goal.recommendedAllocation } : {}),
    };
  });

  // The Allocazione page overrides the manual targets only when the derivation
  // actually produces something; falling back to the manual ones keeps the two
  // surfaces reporting the same target.
  const derived = isGoalDriven
    ? deriveTargetAllocationFromGoals(goalData.goals, goalData.assignments, assets)
    : null;
  const goalDrivenTargets = derived ? buildGoalDrivenTargetAllocation(derived, manualTargets) : null;

  return {
    goals: {
      enabled: true,
      goalDrivenAllocationEnabled: isGoalDriven,
      items,
    },
    targetAllocation: goalDrivenTargets ?? manualTargets,
    targetAllocationSource: goalDrivenTargets ? 'goal_driven' : 'manual',
  };
}

/**
 * Maps the pure breakdown onto the bundle fields it feeds.
 *
 * Exists so the five period builders don't each spell out the same assignments —
 * and, more to the point, so they cannot drift apart. Every cashflow figure in the
 * bundle now comes from one call to one aggregator.
 */
function toBundleCashflowFields(
  breakdown: CashflowBreakdown
): Pick<
  AssistantMonthContextBundle,
  'cashflow' | 'expensesByCategory' | 'incomeByCategory' | 'expensesByType' | 'topIndividualExpenses'
> {
  return {
    cashflow: { ...breakdown.totals },
    expensesByCategory: breakdown.expensesByCategory,
    incomeByCategory: breakdown.incomeByCategory,
    expensesByType: breakdown.expensesByType,
    topIndividualExpenses: breakdown.topIndividualExpenses,
  };
}

/**
 * Returns a data-quality note when most of the period's spending carries no subcategory.
 *
 * Historical months often predate the user's subcategory habit, so "Senza sottocategoria"
 * can legitimately dominate the breakdown. Saying so turns what reads like a broken
 * report into a stated limitation.
 */
function buildUnclassifiedSubCategoryNote(share: number): string | null {
  if (share <= UNCLASSIFIED_SUBCATEGORY_NOTE_THRESHOLD) return null;
  return `Il ${Math.round(share * 100)}% delle spese del periodo non ha una sottocategoria assegnata: il dettaglio per sottocategoria è parziale per costruzione.`;
}

/**
 * Point-in-time patrimony over a window: the baseline snapshot vs the closing one.
 *
 * Extracted verbatim from the four period builders, which each carried the same eight
 * lines. `null` propagates on purpose — a missing snapshot at either end makes the delta
 * unknowable, and read as a zero it would report the whole patrimony as this period's gain.
 */
function buildNetWorthFields(
  previousSnapshot: MonthlySnapshot | null,
  currentSnapshot: MonthlySnapshot | null
): AssistantMonthContextBundle['netWorth'] {
  const start = previousSnapshot?.totalNetWorth ?? null;
  const end = currentSnapshot?.totalNetWorth ?? null;
  const delta = start !== null && end !== null ? end - start : null;
  const deltaPct = delta !== null && start !== null ? netWorthChangePct(start, delta) : null;
  return { start, end, delta, deltaPct };
}

/**
 * Computes allocationChanges (top 5 by absolute change) between two snapshots; with no snapshot to
 * start from, the classes of the closing one (top 5 by value) and no change.
 */
function buildAllocationChanges(
  currentSnapshot: MonthlySnapshot | null,
  previousSnapshot: MonthlySnapshot | null,
  pensionInput: { contributions: PensionContribution[]; assets: Asset[] }
): AssistantMonthContextBundle['allocationChanges'] {
  const allocationChanges: AssistantMonthContextBundle['allocationChanges'] = [];
  if (!currentSnapshot) return allocationChanges;

  // The funds' part of each class needs it recorded at BOTH ends (`pension` is absent on old and
  // hand-entered snapshots); the contributions are those that moved a fund between the two.
  const pensionBefore = previousSnapshot?.pension?.byAssetClass ?? null;
  const pensionAfter = currentSnapshot.pension?.byAssetClass ?? null;
  const paidInByClass = pensionBefore && pensionAfter && previousSnapshot
    ? pensionPaidInByClass(
        pensionInput.contributions,
        pensionInput.assets,
        monthKeyOf(previousSnapshot.year, previousSnapshot.month),
        monthKeyOf(currentSnapshot.year, currentSnapshot.month)
      )
    : null;
  const pensionOf = (assetClass: string) => {
    if (!pensionBefore || !pensionAfter || !paidInByClass) return null;
    const change = (pensionAfter[assetClass] ?? 0) - (pensionBefore[assetClass] ?? 0);
    const paidIn = paidInByClass[assetClass] ?? 0;
    return Math.round(change) === 0 && Math.round(paidIn) === 0 ? null : { change, paidIn };
  };

  const currentByClass = currentSnapshot.byAssetClass ?? {};
  const previousByClass = previousSnapshot?.byAssetClass ?? {};
  const hasPreviousBaseline = previousSnapshot !== null;

  const assetClasses = new Set([
    ...Object.keys(currentByClass),
    ...Object.keys(previousByClass),
  ]);

  for (const assetClass of assetClasses) {
    const currentValue = currentByClass[assetClass] ?? 0;
    const previousValue = previousByClass[assetClass] ?? null;
    // Without a baseline there is no change: counted from zero, the whole patrimony read as the period's gain (2026-12-23).
    const absoluteChange = hasPreviousBaseline ? currentValue - (previousValue ?? 0) : null;

    let percentagePointsChange: number | null = null;
    if (hasPreviousBaseline && previousSnapshot) {
      const currentPct = currentSnapshot.totalNetWorth > 0
        ? (currentValue / currentSnapshot.totalNetWorth) * 100
        : 0;
      const prevPct = previousSnapshot.totalNetWorth > 0
        ? ((previousByClass[assetClass] ?? 0) / previousSnapshot.totalNetWorth) * 100
        : 0;
      percentagePointsChange = currentPct - prevPct;
    }

    allocationChanges.push({
      assetClass,
      previousValue: previousValue !== null ? (previousByClass[assetClass] ?? 0) : null,
      currentValue,
      absoluteChange,
      percentagePointsChange,
      pension: pensionOf(assetClass),
    });
  }

  const weight = (row: (typeof allocationChanges)[number]) => Math.abs(row.absoluteChange ?? row.currentValue ?? 0);
  allocationChanges.sort((a, b) => weight(b) - weight(a));
  allocationChanges.splice(MAX_ALLOCATION_CHANGES);

  return allocationChanges;
}

// ─── Main builder: monthly ────────────────────────────────────────────────────

/**
 * Builds the full AssistantMonthContextBundle for the given user and month.
 *
 * Fetches all user snapshots, the month's cashflow, settings, and asset metadata in parallel
 * to minimise latency. Allocation changes are sorted by absolute change (by value without a baseline) and
 * capped at MAX_ALLOCATION_CHANGES.
 *
 * @param userId - Firebase UID of the authenticated user
 * @param selector - The year/month to analyse
 * @returns A fully populated bundle; null-safe for missing snapshots or cashflow
 */
export async function buildAssistantMonthContext(
  userId: string,
  selector: AssistantMonthSelectorValue,
  includeDummySnapshots = false
): Promise<AssistantMonthContextBundle> {
  const { year, month } = selector;
  const monthBounds = getItalyMonthBoundsUtc(year, month);
  const { year: prevYear, month: prevMonth } = getPreviousMonth(year, month);

  // Fetch snapshots, transactions, settings, and asset metadata in parallel
  const [allSnapshots, monthExpenses, settings, assets, categories, goalData, portfolioDocuments] = await Promise.all([
    fetchSnapshots(userId),
    fetchExpenses(userId, monthBounds.start, monthBounds.end),
    fetchSettings(userId),
    fetchAssets(userId),
    fetchExpenseCategories(userId),
    getGoalDataAdmin(userId),

    fetchPortfolioDocuments(userId),
  ]);

  const currentSnapshot = findSnapshot(allSnapshots, year, month, includeDummySnapshots);
  const previousSnapshot = findSnapshot(allSnapshots, prevYear, prevMonth, includeDummySnapshots);

  // Derive data quality flags before building any numbers
  const now = new Date();
  const { month: italyCurrentMonth, year: italyCurrentYear } = getItalyMonthYear(now);
  const isCurrentMonth = year === italyCurrentYear && month === italyCurrentMonth;

  const hasSnapshot = currentSnapshot !== null;
  const hasPreviousBaseline = previousSnapshot !== null;
  const hasCashflowData = monthExpenses.length > 0;
  // A month is partial when it's the current calendar month and no snapshot exists yet
  const isPartialMonth = isCurrentMonth && !hasSnapshot;

  // Build data quality notes for the prompt — these inform Claude about limitations
  const notes: string[] = [];
  if (!hasSnapshot && hasCashflowData) {
    notes.push('Snapshot patrimoniale non presente: patrimonio finale non consolidato.');
  }
  if (!hasSnapshot && !hasCashflowData) {
    notes.push('Nessun dato disponibile per questo mese.');
  }
  if (hasSnapshot && !hasPreviousBaseline) {
    notes.push('Nessun mese precedente disponibile: delta percentuale non calcolabile.');
  }
  if (isPartialMonth) {
    notes.push('Mese in corso: i dati cashflow potrebbero essere parziali.');
  }

  // --- Cashflow: totals and breakdowns, single pass ---
  const breakdown = buildCashflowBreakdown(monthExpenses, {
    dividendCategoryId: settings?.dividendIncomeCategoryId,
    topIndividualLimit: TOP_INDIVIDUAL_EXPENSES_MONTH,
  });
  const unclassifiedNote = buildUnclassifiedSubCategoryNote(breakdown.unclassifiedSubCategoryShare);
  if (unclassifiedNote) notes.push(unclassifiedNote);

  const allocationChanges = buildAllocationChanges(currentSnapshot, previousSnapshot, { contributions: portfolioDocuments.pensionContributions, assets });
  const bySubCategoryAllocation = buildSubCategoryAllocation(currentSnapshot, assets);
  const goalFields = buildGoalFields(settings, goalData, assets, now);

  const portfolioFields = buildPortfolioFields(
    assets, portfolioDocuments, monthExpenses, settings, goalData, now,
    portfolioPeriod({ year, month }, { year, month }, `${monthLower(month)} ${year}`)
  );

  return {
    selector,
    currentSnapshot,
    previousSnapshot,
    ...toBundleCashflowFields(breakdown),
    netWorth: buildNetWorthFields(previousSnapshot, currentSnapshot),
    netWorthDrivers: buildDriverFields(allSnapshots, previousSnapshot, currentSnapshot, includeDummySnapshots, {
      expenses: monthExpenses, assets, documents: portfolioDocuments, settings, now,
    }),
    allocationChanges,
    bySubCategoryAllocation,
    ...goalFields,

    ...portfolioFields,
    expenseCategories: buildCategoryTaxonomy(categories),
    dataQuality: {
      hasSnapshot,
      hasPreviousBaseline,
      hasCashflowData,
      isPartialMonth,
      notes,
    },
  };
}

// ─── Year builder ─────────────────────────────────────────────────────────────

/**
 * Builds the context bundle for a full-year analysis.
 *
 * Baseline: December snapshot of (year - 1)
 * End: latest snapshot within the target year (or partial if current year)
 * Cashflow: all transactions Jan 1 – Dec 31 (or Jan 1 – latest snapshot month end if current year)
 *
 * selector.month is set to 0 to signal a year-level period to the prompt builder.
 *
 * @param userId - Firebase UID of the authenticated user
 * @param year - The year to analyse
 */
export async function buildAssistantYearContext(
  userId: string,
  year: number,
  includeDummySnapshots = false
): Promise<AssistantMonthContextBundle> {
  const now = new Date();
  const { year: italyCurrentYear, month: italyCurrentMonth } = getItalyMonthYear(now);
  const isCurrentYear = year === italyCurrentYear;

  // The whole calendar year, Italian days: a running year keeps its future-dated rows, as
  // Tracciamento's «Anno corrente» does.
  const yearBounds = getItalyMonthRangeBoundsUtc(year, 1, 12);

  const [allSnapshots, yearExpenses, settings, assets, categories, goalData, portfolioDocuments] = await Promise.all([
    fetchSnapshots(userId),
    fetchExpenses(userId, yearBounds.start, yearBounds.end),
    fetchSettings(userId),
    fetchAssets(userId),
    fetchExpenseCategories(userId),
    getGoalDataAdmin(userId),

    fetchPortfolioDocuments(userId),
  ]);

  // Baseline = December of previous year
  const previousSnapshot = findSnapshot(allSnapshots, year - 1, 12, includeDummySnapshots);
  // End = latest snapshot within target year
  const currentSnapshot = findLatestSnapshotInYear(allSnapshots, year, includeDummySnapshots);

  const hasSnapshot = currentSnapshot !== null;
  const hasPreviousBaseline = previousSnapshot !== null;
  const hasCashflowData = yearExpenses.length > 0;

  const notes: string[] = [];
  if (!hasSnapshot && hasCashflowData) {
    notes.push('Nessuno snapshot patrimoniale nell\'anno: patrimonio finale non consolidato.');
  }
  if (!hasSnapshot && !hasCashflowData) {
    notes.push('Nessun dato disponibile per questo anno.');
  }
  if (hasSnapshot && !hasPreviousBaseline) {
    notes.push('Nessun dicembre precedente disponibile: variazione annuale non calcolabile.');
  }
  if (isCurrentYear) {
    // Claude must be explicitly told the year is in progress — it affects how it
    // interprets cashflow totals and the absence of later-month snapshots.
    notes.push('Anno in corso: i dati sono parziali. Non trarre conclusioni annuali definitive.');
  }

  const breakdown = buildCashflowBreakdown(yearExpenses, {
    dividendCategoryId: settings?.dividendIncomeCategoryId,
    topIndividualLimit: TOP_INDIVIDUAL_EXPENSES_YEAR,
  });
  const unclassifiedNote = buildUnclassifiedSubCategoryNote(breakdown.unclassifiedSubCategoryShare);
  if (unclassifiedNote) notes.push(unclassifiedNote);

  const allocationChanges = buildAllocationChanges(currentSnapshot, previousSnapshot, { contributions: portfolioDocuments.pensionContributions, assets });
  const bySubCategoryAllocation = buildSubCategoryAllocation(currentSnapshot, assets);
  const goalFields = buildGoalFields(settings, goalData, assets, now);

  const portfolioFields = buildPortfolioFields(
    assets, portfolioDocuments, yearExpenses, settings, goalData, now,
    // A running year reaches today's month and says so: «tutto il 2027» in January would be twelve months of nothing.
    isCurrentYear
      ? portfolioPeriod({ year, month: 1 }, { year, month: italyCurrentMonth }, monthSpan(year, 1, italyCurrentMonth))
      : portfolioPeriod({ year, month: 1 }, { year, month: 12 }, `tutto il ${year}`)
  );

  // selector.month = 0 signals "year-level" period to prompt builders and the context card
  return {
    selector: { year, month: 0 },
    currentSnapshot,
    previousSnapshot,
    ...toBundleCashflowFields(breakdown),
    netWorth: buildNetWorthFields(previousSnapshot, currentSnapshot),
    netWorthDrivers: buildDriverFields(allSnapshots, previousSnapshot, currentSnapshot, includeDummySnapshots, {
      expenses: yearExpenses, assets, documents: portfolioDocuments, settings, now,
    }),
    allocationChanges,
    bySubCategoryAllocation,
    ...goalFields,

    ...portfolioFields,
    expenseCategories: buildCategoryTaxonomy(categories),
    dataQuality: {
      hasSnapshot,
      hasPreviousBaseline,
      hasCashflowData,
      isPartialMonth: isCurrentYear,
      notes,
    },
  };
}

// ─── YTD builder ──────────────────────────────────────────────────────────────

/**
 * Builds the context bundle for a Year-to-Date analysis (Jan 1 → latest month of current year).
 *
 * Always refers to the current Italy-timezone year. Always marked as partial
 * because the year is necessarily in progress.
 *
 * selector.month = -1 signals "YTD" period.
 *
 * @param userId - Firebase UID of the authenticated user
 */
export async function buildAssistantYtdContext(
  userId: string,
  includeDummySnapshots = false
): Promise<AssistantMonthContextBundle> {
  const now = new Date();
  const { year: currentYear, month: currentMonth } = getItalyMonthYear(now);

  // January 1st → the end of today's Italian month, so every tracked row of the month is in.
  const ytdBounds = getItalyMonthRangeBoundsUtc(currentYear, 1, currentMonth);

  const [allSnapshots, ytdExpenses, settings, assets, categories, goalData, portfolioDocuments] = await Promise.all([
    fetchSnapshots(userId),
    fetchExpenses(userId, ytdBounds.start, ytdBounds.end),
    fetchSettings(userId),
    fetchAssets(userId),
    fetchExpenseCategories(userId),
    getGoalDataAdmin(userId),

    fetchPortfolioDocuments(userId),
  ]);

  // Baseline = December of previous year (same as year builder)
  const previousSnapshot = findSnapshot(allSnapshots, currentYear - 1, 12, includeDummySnapshots);
  // End = latest snapshot of current year found so far
  const currentSnapshot = findLatestSnapshotInYear(allSnapshots, currentYear, includeDummySnapshots);

  const hasSnapshot = currentSnapshot !== null;
  const hasPreviousBaseline = previousSnapshot !== null;
  const hasCashflowData = ytdExpenses.length > 0;

  const notes: string[] = [
    'Analisi YTD (da inizio anno a oggi): anno in corso, dati parziali.',
  ];
  if (!hasSnapshot) {
    notes.push('Nessuno snapshot patrimoniale disponibile per l\'anno corrente.');
  }
  if (!hasPreviousBaseline) {
    notes.push('Nessun dicembre precedente: variazione YTD non calcolabile.');
  }

  const breakdown = buildCashflowBreakdown(ytdExpenses, {
    dividendCategoryId: settings?.dividendIncomeCategoryId,
    topIndividualLimit: TOP_INDIVIDUAL_EXPENSES_YEAR,
  });
  const unclassifiedNote = buildUnclassifiedSubCategoryNote(breakdown.unclassifiedSubCategoryShare);
  if (unclassifiedNote) notes.push(unclassifiedNote);

  const allocationChanges = buildAllocationChanges(currentSnapshot, previousSnapshot, { contributions: portfolioDocuments.pensionContributions, assets });
  const bySubCategoryAllocation = buildSubCategoryAllocation(currentSnapshot, assets);
  const goalFields = buildGoalFields(settings, goalData, assets, now);

  const portfolioFields = buildPortfolioFields(
    assets, portfolioDocuments, ytdExpenses, settings, goalData, now,
    portfolioPeriod({ year: currentYear, month: 1 }, { year: currentYear, month: currentMonth }, monthSpan(currentYear, 1, currentMonth))
  );

  // selector.month = -1 signals "YTD" period
  return {
    selector: { year: currentYear, month: -1 },
    currentSnapshot,
    previousSnapshot,
    ...toBundleCashflowFields(breakdown),
    netWorth: buildNetWorthFields(previousSnapshot, currentSnapshot),
    netWorthDrivers: buildDriverFields(allSnapshots, previousSnapshot, currentSnapshot, includeDummySnapshots, {
      expenses: ytdExpenses, assets, documents: portfolioDocuments, settings, now,
    }),
    allocationChanges,
    bySubCategoryAllocation,
    ...goalFields,

    ...portfolioFields,
    expenseCategories: buildCategoryTaxonomy(categories),
    dataQuality: {
      hasSnapshot,
      hasPreviousBaseline,
      hasCashflowData,
      isPartialMonth: true, // YTD is always partial by definition
      notes,
    },
  };
}

// ─── Arbitrary month-window builder (quarters, semesters, email periods) ──────

/** A run of consecutive months inside one calendar year, plus the name it goes by. */
export interface AssistantPeriodRange {
  year: number;
  /** First month of the window (1-12, inclusive). */
  startMonth: number;
  /** Last month of the window (1-12, inclusive); must not precede startMonth. */
  endMonth: number;
  /** What the window is called: "Q3 2026", "2° Semestre 2026", "Luglio 2026", "Anno 2026". */
  label: string;
}

/**
 * Builds the context bundle for an arbitrary run of months inside one year.
 *
 * Exists because the four selector codes cannot express a quarter or a semester, which is
 * exactly what the periodic emails send. The window rules are the other builders' rules:
 *
 *   Patrimonio: point-in-time, baseline = snapshot of the month BEFORE `startMonth`
 *               (year wrap included), closing = snapshot of `endMonth`. That baseline is
 *               deliberately the same one the email's own `previousNetWorth` uses, so the
 *               bundle and the email cannot disagree about Δ patrimonio.
 *   Flussi:     every expense dated inside the window, through the ONE aggregator
 *               (buildCashflowBreakdown) — never a second cashflow computation.
 *
 * WHY THE LABEL IS A NOTE AND NOT A FIELD
 * `AssistantMonthContextBundle` has no periodLabel, and adding one would be a required
 * field the four existing builders would all have to fill. The window instead travels the
 * way the YTD and history builders already declare theirs: as the first data-quality note,
 * which is text the model reads. Callers that render a header (the prompt builders) pass
 * the same label to `formatBundleForPrompt`, because `selector` — pinned to the window's
 * CLOSING month, the month whose snapshot the figures rest on — would otherwise print
 * "Settembre 2026" over a whole quarter.
 *
 * @param userId  Firebase UID of the account being analysed
 * @param range   The window and its label
 * @throws When the window is not a valid run of months inside one year
 */
export async function buildAssistantPeriodRangeContext(
  userId: string,
  range: AssistantPeriodRange,
  includeDummySnapshots = false
): Promise<AssistantMonthContextBundle> {
  const { year, startMonth, endMonth, label } = range;

  // Fail at the boundary: a reversed window would silently query an empty range and
  // report a period with no data instead of a bug.
  if (
    !Number.isInteger(startMonth) ||
    !Number.isInteger(endMonth) ||
    startMonth < 1 ||
    endMonth > 12 ||
    startMonth > endMonth
  ) {
    throw new Error(
      `buildAssistantPeriodRangeContext: invalid window ${startMonth}-${endMonth} for ${year}`
    );
  }

  const windowBounds = getItalyMonthRangeBoundsUtc(year, startMonth, endMonth);
  const baseline = getPreviousMonth(year, startMonth);

  const [allSnapshots, windowExpenses, settings, assets, categories, goalData, portfolioDocuments] = await Promise.all([
    fetchSnapshots(userId),
    fetchExpenses(userId, windowBounds.start, windowBounds.end),
    fetchSettings(userId),
    fetchAssets(userId),
    fetchExpenseCategories(userId),
    getGoalDataAdmin(userId),

    fetchPortfolioDocuments(userId),
  ]);

  const currentSnapshot = findSnapshot(allSnapshots, year, endMonth, includeDummySnapshots);
  const previousSnapshot = findSnapshot(
    allSnapshots,
    baseline.year,
    baseline.month,
    includeDummySnapshots
  );

  const now = new Date();
  const { month: italyCurrentMonth, year: italyCurrentYear } = getItalyMonthYear(now);
  // The window is still open while its closing month has not ended.
  const isWindowInProgress =
    year > italyCurrentYear || (year === italyCurrentYear && endMonth >= italyCurrentMonth);

  const hasSnapshot = currentSnapshot !== null;
  const hasPreviousBaseline = previousSnapshot !== null;
  const hasCashflowData = windowExpenses.length > 0;

  const monthCount = endMonth - startMonth + 1;
  const windowMonths = `${MONTH_NAMES[startMonth - 1]}-${MONTH_NAMES[endMonth - 1]} ${year}`;
  const notes: string[] = [
    monthCount === 1
      ? `Finestra di analisi: ${label} (${MONTH_NAMES[startMonth - 1]} ${year}), 1 mese.`
      : `Finestra di analisi: ${label} (${windowMonths}), ${monthCount} mesi.`,
  ];

  if (!hasSnapshot && hasCashflowData) {
    notes.push(
      `Snapshot patrimoniale di fine ${MONTH_NAMES[endMonth - 1]} non presente: patrimonio finale non consolidato.`
    );
  }
  if (!hasSnapshot && !hasCashflowData) {
    notes.push(`Nessun dato disponibile per ${label}.`);
  }
  if (hasSnapshot && !hasPreviousBaseline) {
    notes.push(
      `Nessuno snapshot patrimoniale prima dell'inizio della finestra (${MONTH_NAMES[baseline.month - 1]} ${baseline.year}): variazione del patrimonio non calcolabile.`
    );
  }

  // Which months inside the window have no photograph of their own. The window's own
  // figures survive (they rest on the two ends), but a month-by-month reading of the
  // patrimony does not — and saying which months are missing is what keeps the model from
  // treating the gap as a flat stretch.
  const monthsWithoutSnapshot: string[] = [];
  for (let month = startMonth; month <= endMonth; month += 1) {
    if (!findSnapshot(allSnapshots, year, month, includeDummySnapshots)) {
      monthsWithoutSnapshot.push(MONTH_NAMES[month - 1]);
    }
  }
  if (monthsWithoutSnapshot.length > 0 && monthsWithoutSnapshot.length < monthCount) {
    notes.push(
      `Mesi della finestra senza snapshot patrimoniale: ${monthsWithoutSnapshot.join(', ')}. Il patrimonio è misurato solo su inizio e fine finestra.`
    );
  }
  if (isWindowInProgress) {
    notes.push(`${label} non è ancora concluso: i dati del periodo sono parziali.`);
  }

  const breakdown = buildCashflowBreakdown(windowExpenses, {
    dividendCategoryId: settings?.dividendIncomeCategoryId,
    // One month is one month, whatever the caller calls the window; anything longer gets
    // the wider list, like the year builder.
    topIndividualLimit: monthCount === 1 ? TOP_INDIVIDUAL_EXPENSES_MONTH : TOP_INDIVIDUAL_EXPENSES_YEAR,
  });
  const unclassifiedNote = buildUnclassifiedSubCategoryNote(breakdown.unclassifiedSubCategoryShare);
  if (unclassifiedNote) notes.push(unclassifiedNote);

  return {
    // The closing month, which is where the patrimony figures are photographed. The window
    // itself is named in the notes and in the label the caller passes to the prompt.
    selector: { year, month: endMonth },
    currentSnapshot,
    previousSnapshot,
    ...toBundleCashflowFields(breakdown),
    netWorth: buildNetWorthFields(previousSnapshot, currentSnapshot),
    netWorthDrivers: buildDriverFields(allSnapshots, previousSnapshot, currentSnapshot, includeDummySnapshots, {
      expenses: windowExpenses, assets, documents: portfolioDocuments, settings, now,
    }),
    allocationChanges: buildAllocationChanges(currentSnapshot, previousSnapshot, { contributions: portfolioDocuments.pensionContributions, assets }),
    bySubCategoryAllocation: buildSubCategoryAllocation(currentSnapshot, assets),
    ...buildGoalFields(settings, goalData, assets, now),

    ...buildPortfolioFields(
      assets, portfolioDocuments, windowExpenses, settings, goalData, now,
      portfolioPeriod(
        { year, month: startMonth },
        { year, month: endMonth },
        monthSpan(year, startMonth, endMonth)
      )
    ),
    expenseCategories: buildCategoryTaxonomy(categories),
    dataQuality: {
      hasSnapshot,
      hasPreviousBaseline,
      hasCashflowData,
      isPartialMonth: isWindowInProgress,
      notes,
    },
  };
}

// ─── Total history builder ────────────────────────────────────────────────────

/**
 * Builds the context bundle for a total-history analysis, starting from the user's
 * configured cashflowHistoryStartYear setting (defaults to current year - 5 if not set).
 *
 * Baseline: first available snapshot at or after startYear; none when that is the closing one
 * End: latest available snapshot
 * Cashflow: all transactions from Jan 1 of startYear to now
 *
 * selector.month = -2 signals "total history" period.
 *
 * @param userId - Firebase UID of the authenticated user
 * @param startYear - Year from which to begin the analysis (from settings)
 */
export async function buildAssistantHistoryContext(
  userId: string,
  startYear: number,
  includeDummySnapshots = false
): Promise<AssistantMonthContextBundle> {
  const now = new Date();
  const { year: currentYear, month: currentMonth } = getItalyMonthYear(now);

  // January 1st of the start year → the end of today's Italian month, across the years.
  const historyStart = getItalyMonthBoundsUtc(startYear, 1).start;
  const historyEnd = getItalyMonthBoundsUtc(currentYear, currentMonth).end;

  const [allSnapshots, historyExpenses, settings, assets, categories, goalData, portfolioDocuments] = await Promise.all([
    fetchSnapshots(userId),
    fetchExpenses(userId, historyStart, historyEnd),
    fetchSettings(userId),
    fetchAssets(userId),
    fetchExpenseCategories(userId),
    getGoalDataAdmin(userId),

    fetchPortfolioDocuments(userId),
  ]);

  // Filter to snapshots within the history window
  const windowSnapshots = allSnapshots.filter(
    (s) => s.year >= startYear && (!s.isDummy || includeDummySnapshots)
  );

  // End = latest snapshot overall
  const currentSnapshot = findLatestSnapshotAtOrBeforeYear(allSnapshots, currentYear, includeDummySnapshots);
  // Baseline = first snapshot in or after startYear, unless it is the closing one: a snapshot measured
  // against itself gave the model «Variazione assoluta: 0 €», a comparison nobody made (2026-12-23).
  const firstSnapshot = windowSnapshots.length > 0 ? windowSnapshots[0] : null;
  const isClosingOne = firstSnapshot?.year === currentSnapshot?.year && firstSnapshot?.month === currentSnapshot?.month;
  const previousSnapshot = isClosingOne ? null : firstSnapshot;

  const hasSnapshot = currentSnapshot !== null;
  const hasPreviousBaseline = previousSnapshot !== null;
  const hasCashflowData = historyExpenses.length > 0;

  const yearsSpan = currentYear - startYear + 1;
  const notes: string[] = [
    `Analisi storica totale da ${startYear} ad oggi (${yearsSpan === 1 ? '1 anno' : `${yearsSpan} anni`}). Anno corrente incluso (dati parziali).`,
  ];
  if (!hasSnapshot) {
    notes.push('Nessuno snapshot patrimoniale trovato nel periodo.');
  }
  if (hasSnapshot && !hasPreviousBaseline) {
    notes.push('Nessuno snapshot precedente nel periodo: variazione non calcolabile.');
  }

  const breakdown = buildCashflowBreakdown(historyExpenses, {
    dividendCategoryId: settings?.dividendIncomeCategoryId,
    topIndividualLimit: TOP_INDIVIDUAL_EXPENSES_HISTORY,
  });
  const unclassifiedNote = buildUnclassifiedSubCategoryNote(breakdown.unclassifiedSubCategoryShare);
  if (unclassifiedNote) notes.push(unclassifiedNote);

  const allocationChanges = buildAllocationChanges(currentSnapshot, previousSnapshot, { contributions: portfolioDocuments.pensionContributions, assets });
  const bySubCategoryAllocation = buildSubCategoryAllocation(currentSnapshot, assets);
  const goalFields = buildGoalFields(settings, goalData, assets, now);

  const portfolioFields = buildPortfolioFields(
    assets, portfolioDocuments, historyExpenses, settings, goalData, now,
    portfolioPeriod({ year: startYear, month: 1 }, { year: currentYear, month: currentMonth }, `tutta la storia (dal ${startYear})`)
  );

  // selector.month = -2 signals "total history" period
  return {
    selector: { year: startYear, month: -2 },
    currentSnapshot,
    previousSnapshot,
    ...toBundleCashflowFields(breakdown),
    netWorth: buildNetWorthFields(previousSnapshot, currentSnapshot),
    netWorthDrivers: buildDriverFields(allSnapshots, previousSnapshot, currentSnapshot, includeDummySnapshots, {
      expenses: historyExpenses, assets, documents: portfolioDocuments, settings, now,
    }),
    allocationChanges,
    bySubCategoryAllocation,
    ...goalFields,

    ...portfolioFields,
    expenseCategories: buildCategoryTaxonomy(categories),
    dataQuality: {
      hasSnapshot,
      hasPreviousBaseline,
      hasCashflowData,
      isPartialMonth: true, // History includes current year — always partial
      notes,
    },
  };
}
