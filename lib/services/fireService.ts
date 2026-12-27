import {
  CoastFirePensionInput,
  CoastFireTaxBracket,
  MonthlySnapshot,
  FIREProjectionScenarios,
  FIREScenarioParams,
  FIREProjectionYearData,
  FIREProjectionResult,
} from '@/types/assets';
import { Expense } from '@/types/expenses';
import { MONTH_NAMES } from '@/lib/constants/months';
import type { CashflowBasis } from '@/lib/utils/cashflowBasis';
import { isFeeRow } from '@/lib/utils/expenseFee';
import { getItalyDate, getItalyMonth, getItalyMonthYear, getItalyYear, toDate } from '@/lib/utils/dateHelpers';
import { resolveGainShare, resolveTaxMultiplier } from '@/lib/utils/withdrawalTax';
import { FIRE_HISTORY_LOOKBACK_MONTHS } from '@/lib/utils/expenseWindows';
import { calculateTotalExpenses, calculateTotalIncome, getExpensesByDateRange, isCountableExpense } from './expenseService';

export interface FIREMetrics {
  // Input values
  currentNetWorth: number;
  annualExpenses: number;
  withdrawalRate: number;

  // Calculated values
  fireNumber: number;
  progressToFI: number; // Percentage
  annualAllowance: number; // Annual withdrawal allowance based on safe withdrawal rate
  monthlyAllowance: number; // Monthly withdrawal allowance (annualAllowance / 12)
  dailyAllowance: number; // Daily withdrawal allowance (annualAllowance / 365)
  currentWR: number; // Current withdrawal rate
  yearsOfExpenses: number; // Years of expenses covered by current net worth

  // Liquid/illiquid breakdown (0 when not provided)
  liquidNetWorth: number;
  illiquidNetWorth: number;
  liquidAnnualAllowance: number;
  illiquidAnnualAllowance: number;
  liquidYearsOfExpenses: number; // Years covered by liquid assets only (most actionable — no asset sales needed)
  illiquidYearsOfExpenses: number; // Years covered by illiquid assets only
}

export interface PlannedFIREMetrics {
  // Input values
  plannedAnnualExpenses: number;
  withdrawalRate: number;

  // Calculated values
  plannedFireNumber: number;
  plannedProgressToFI: number; // Percentage
}

export interface MonthlyFIREData {
  year: number;
  month: number;
  monthLabel: string;
  income: number;
  expenses: number;
  monthlyAllowance: number;
  netWorth: number;
}

export interface HistoricalFIRERunwayPoint {
  year: number;
  month: number;
  monthLabel: string;
  trailing12mExpenses: number;
  fireNetWorthUsed: number;
  liquidNetWorth: number;
  yearsOfExpenses: number | null;
  liquidYearsOfExpenses: number | null;
  fireProgressToFI: number | null;
  targetYearsOfExpenses: number | null;
}

export interface HistoricalFIRERunwaySummary {
  currentMonthLabel: string | null;
  currentYearsOfExpenses: number | null;
  currentLiquidYearsOfExpenses: number | null;
  totalDeltaVs12Months: number | null;
  liquidDeltaVs12Months: number | null;
  currentProgressToFI: number | null;
  targetYearsOfExpenses: number | null;
}

export interface FIRESensitivityCell {
  annualExpenses: number;
  annualSavings: number;
  yearsToFIRE: number | null;
  isBaseline: boolean;
  relationToBaseline: 'baseline' | 'better' | 'worse' | 'neutral';
}

interface FIRESensitivityColumn {
  annualSavings: number;
  label: string;
  isBaseline: boolean;
}

interface FIRESensitivityRow {
  annualExpenses: number;
  multiplier: number;
  label: string;
  cells: FIRESensitivityCell[];
}

export interface FIRESensitivityMatrix {
  columns: FIRESensitivityColumn[];
  rows: FIRESensitivityRow[];
  baselineAnnualExpenses: number;
  baselineAnnualSavings: number;
  baselineYearsToFIRE: number | null;
}

export interface CoastFIREMetrics {
  yearsToRetirement: number;
  fireNumberAtRetirement: number; // Legacy alias kept aligned with retirementCapitalRequired
  coastFireNumberToday: number;
  progressToCoastFI: number;
  gapToCoastFI: number;
  futureValueAtRetirementWithoutNewContributions: number;
  retirementCapitalRequired: number;
  steadyStatePortfolioNeed: number;
  totalNetAnnualPensionAtRetirement: number;
  totalNetAnnualPensionAtSteadyState: number;
  annualPortfolioNeedAtRetirement: number;
  annualPortfolioNeedAtSteadyState: number;
  latestPensionStartAge: number;
  latestPensionStartDate: string | null;
  isCoastReached: boolean;
}

export interface CoastFIREPensionBreakdown {
  id: string;
  label: string;
  startDate: string | null;
  startAge: number;
  yearsUntilStart: number;
  grossAnnualFutureNominal: number;
  grossAnnualRealAtStart: number;
  netAnnualRealAtStart: number;
  isActiveAtRetirement: boolean;
}

interface CoastFIREScenarioMetrics extends CoastFIREMetrics {
  scenarioKey: 'bear' | 'base' | 'bull';
  label: string;
  realReturnRate: number;
  pensionBreakdown: CoastFIREPensionBreakdown[];
}

export interface CoastFIREProjectionPoint {
  yearOffset: number;
  calendarYear: number;
  age: number;
  bearPortfolioValue: number;
  basePortfolioValue: number;
  bullPortfolioValue: number;
  fireNumberTarget: number;
}

export interface CoastFIREProjectionResult {
  currentAge: number;
  retirementAge: number;
  annualExpenses: number;
  withdrawalRate: number;
  currentNetWorth: number;
  scenarios: {
    bear: CoastFIREScenarioMetrics;
    base: CoastFIREScenarioMetrics;
    bull: CoastFIREScenarioMetrics;
  };
  projectionData: CoastFIREProjectionPoint[];
}

interface MonthlyExpenseAggregate {
  income: number;
  expenses: number;
}

const EXPENSE_MULTIPLIERS = [0.8, 0.9, 1.0, 1.1, 1.2] as const;
const SAVINGS_MULTIPLIERS = [0.75, 1.0, 1.25, 1.5] as const;
const SAVINGS_FALLBACK_VALUES = [0, 5000, 10000, 20000] as const;
const DEFAULT_COAST_FIRE_TAX_BRACKETS: CoastFireTaxBracket[] = [
  { id: 'irpef-23', upTo: 15000, rate: 23 },
  { id: 'irpef-25', upTo: 28000, rate: 25 },
  { id: 'irpef-35', upTo: 50000, rate: 35 },
  { id: 'irpef-43', upTo: null, rate: 43 },
];

interface CoastFIRERetirementNeeds {
  retirementCapitalRequired: number;
  steadyStatePortfolioNeed: number;
  totalNetAnnualPensionAtRetirement: number;
  totalNetAnnualPensionAtSteadyState: number;
  annualPortfolioNeedAtRetirement: number;
  annualPortfolioNeedAtSteadyState: number;
  latestPensionStartAge: number;
  latestPensionStartDate: string | null;
  pensionBreakdown: CoastFIREPensionBreakdown[];
}

/**
 * A one-off capital arrival inside the backward retirement walk (a pension fund
 * unlocking). `amount` is already expressed in value AT the inflow year — growing it there is
 * the caller's model decision.
 */
export interface CapitalInflow {
  yearsFromRetirement: number; // 0 = at retirement; whole years (rounded)
  amount: number;
}

/**
 * A pension-fund inflow at TODAY's value, as produced by `resolvePensionLockState` — the Coast
 * functions grow it to the inflow year with each scenario's own real return.
 */
export interface PensionCapitalInflowToday {
  yearsFromNow: number;
  amountToday: number;
}

/**
 * Convert today-valued pension inflows into walk inflows for one scenario.
 *
 * The fund compounds at the scenario real return from today until it merges. When it unlocks
 * BEFORE the retirement age the merged capital keeps compounding at the same rate, so growing
 * straight to retirement (yearsFromRetirement 0) is exact, not an approximation — hence
 * growthYears = max(yearsFromNow, yearsToRetirement).
 */
function toRetirementWalkInflows(
  inflowsToday: PensionCapitalInflowToday[] | undefined,
  yearsToRetirement: number,
  realReturnRate: number
): CapitalInflow[] {
  return (inflowsToday ?? [])
    .filter((inflow) => Number.isFinite(inflow.amountToday) && inflow.amountToday > 0)
    .map((inflow) => ({
      yearsFromRetirement: Math.max(0, inflow.yearsFromNow - yearsToRetirement),
      amount:
        inflow.amountToday *
        Math.pow(1 + realReturnRate / 100, Math.max(inflow.yearsFromNow, yearsToRetirement)),
    }));
}

function getYearMonthKey(year: number, month: number): string {
  return `${year}-${month}`;
}

function formatSnapshotMonthLabel(year: number, month: number): string {
  return `${month.toString().padStart(2, '0')}/${year}`;
}

function formatMonthMultiplier(multiplier: number): string {
  const percentage = Math.round((multiplier - 1) * 100);
  if (percentage === 0) return 'Base';
  return percentage > 0 ? `+${percentage}%` : `${percentage}%`;
}

function formatSavingsColumnLabel(amount: number): string {
  if (amount === 0) return '€0';
  if (amount % 1000 === 0) return `€${amount / 1000}k`;
  return `€${Math.round(amount)}`;
}

export function getDefaultCoastFireTaxBrackets(): CoastFireTaxBracket[] {
  return DEFAULT_COAST_FIRE_TAX_BRACKETS.map((bracket) => ({ ...bracket }));
}

export function normalizeCoastFireTaxBrackets(
  brackets?: CoastFireTaxBracket[]
): CoastFireTaxBracket[] {
  if (!Array.isArray(brackets) || brackets.length === 0) {
    return getDefaultCoastFireTaxBrackets();
  }

  const cleaned = brackets
    .map((bracket, index) => {
      const hasFiniteUpperBound =
        bracket.upTo !== null && bracket.upTo !== undefined && Number.isFinite(bracket.upTo);
      const upTo = hasFiniteUpperBound ? Math.max(Number(bracket.upTo), 0) : null;
      const rate = Number.isFinite(bracket.rate) ? Math.min(Math.max(Number(bracket.rate), 0), 100) : NaN;

      if (!Number.isFinite(rate)) return null;
      if (upTo !== null && upTo <= 0) return null;

      return {
        id: bracket.id || `coast-fire-tax-${index + 1}`,
        upTo,
        rate,
      };
    })
    .filter((bracket): bracket is CoastFireTaxBracket => bracket !== null);

  if (cleaned.length === 0) {
    return getDefaultCoastFireTaxBrackets();
  }

  const bounded = cleaned
    .filter((bracket) => bracket.upTo !== null)
    .sort((left, right) => (left.upTo ?? 0) - (right.upTo ?? 0));
  const openEnded = cleaned.filter((bracket) => bracket.upTo === null);
  const normalized: CoastFireTaxBracket[] = [];
  let previousUpperBound = 0;

  bounded.forEach((bracket, index) => {
    if ((bracket.upTo ?? 0) <= previousUpperBound) return;
    normalized.push({
      id: bracket.id || `coast-fire-tax-bounded-${index + 1}`,
      upTo: bracket.upTo,
      rate: bracket.rate,
    });
    previousUpperBound = bracket.upTo ?? previousUpperBound;
  });

  const topRate =
    openEnded[openEnded.length - 1]?.rate ??
    normalized[normalized.length - 1]?.rate ??
    DEFAULT_COAST_FIRE_TAX_BRACKETS[DEFAULT_COAST_FIRE_TAX_BRACKETS.length - 1].rate;

  normalized.push({
    id: openEnded[openEnded.length - 1]?.id || 'coast-fire-tax-top',
    upTo: null,
    rate: topRate,
  });

  return normalized;
}

export function normalizeCoastFirePensions(
  pensions?: CoastFirePensionInput[]
): CoastFirePensionInput[] {
  if (!Array.isArray(pensions) || pensions.length === 0) {
    return [];
  }

  const validIsoDatePattern = /^\d{4}-\d{2}-\d{2}$/;

  return pensions
    .map((pension, index) => ({
      id: pension.id || `coast-fire-pension-${index + 1}`,
      label: pension.label?.trim() || `Pensione ${index + 1}`,
      grossMonthlyAmount: Number.isFinite(pension.grossMonthlyAmount)
        ? Math.max(Number(pension.grossMonthlyAmount), 0)
        : 0,
      monthsPerYear: Number.isFinite(pension.monthsPerYear)
        ? Math.max(Math.round(Number(pension.monthsPerYear)), 0)
        : 0,
      startDate:
        typeof pension.startDate === 'string' && validIsoDatePattern.test(pension.startDate.trim())
          ? pension.startDate.trim()
          : undefined,
      startAge: Number.isFinite(pension.startAge) ? Math.round(Number(pension.startAge)) : undefined,
    }))
    .filter(
      (pension) =>
        pension.grossMonthlyAmount > 0 &&
        pension.monthsPerYear > 0 &&
        (
          pension.startDate !== undefined ||
          (pension.startAge !== undefined && pension.startAge >= 18 && pension.startAge <= 100)
        )
    );
}

function addYearsToDate(date: Date, years: number): Date {
  const nextDate = new Date(date);
  nextDate.setFullYear(nextDate.getFullYear() + years);
  return nextDate;
}

function parseIsoDate(dateString: string | undefined): Date | null {
  if (!dateString) return null;
  const parsed = new Date(`${dateString}T00:00:00`);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

function calculateYearsDifference(date: Date, referenceDate: Date): number {
  const millisecondsPerYear = 1000 * 60 * 60 * 24 * 365.2425;
  return (date.getTime() - referenceDate.getTime()) / millisecondsPerYear;
}

function resolveCoastFirePensionStart(
  pension: CoastFirePensionInput,
  currentAge: number,
  currentDate: Date
): { startDate: Date | null; startDateIso: string | null; startAge: number } {
  const explicitStartDate = parseIsoDate(pension.startDate);

  if (explicitStartDate) {
    return {
      startDate: explicitStartDate,
      startDateIso: pension.startDate ?? null,
      startAge: currentAge + Math.max(calculateYearsDifference(explicitStartDate, currentDate), 0),
    };
  }

  const legacyStartAge = Number.isFinite(pension.startAge) ? Number(pension.startAge) : currentAge;
  const derivedStartDate = addYearsToDate(currentDate, Math.max(legacyStartAge - currentAge, 0));

  return {
    startDate: derivedStartDate,
    startDateIso: derivedStartDate.toISOString().slice(0, 10),
    startAge: legacyStartAge,
  };
}

export function calculateProgressiveTax(
  annualGrossIncome: number,
  taxBrackets: CoastFireTaxBracket[]
): number {
  if (!Number.isFinite(annualGrossIncome) || annualGrossIncome <= 0) {
    return 0;
  }

  const normalizedBrackets = normalizeCoastFireTaxBrackets(taxBrackets);
  let tax = 0;
  let previousUpperBound = 0;

  for (const bracket of normalizedBrackets) {
    const currentUpperBound = bracket.upTo ?? annualGrossIncome;
    const taxableAmount = Math.max(Math.min(annualGrossIncome, currentUpperBound) - previousUpperBound, 0);

    if (taxableAmount > 0) {
      tax += taxableAmount * (bracket.rate / 100);
    }

    if (bracket.upTo === null || annualGrossIncome <= currentUpperBound) {
      break;
    }

    previousUpperBound = currentUpperBound;
  }

  return tax;
}

export function calculateCoastFireNetRealAnnualPension(
  pension: CoastFirePensionInput,
  currentAge: number,
  inflationRate: number,
  taxBrackets: CoastFireTaxBracket[],
  currentDate: Date = new Date()
): CoastFIREPensionBreakdown {
  const normalizedPension = normalizeCoastFirePensions([pension])[0];

  if (!normalizedPension) {
    return {
      id: pension.id,
      label: pension.label || 'Pensione',
      startDate: pension.startDate ?? null,
      startAge: pension.startAge ?? currentAge,
      yearsUntilStart: 0,
      grossAnnualFutureNominal: 0,
      grossAnnualRealAtStart: 0,
      netAnnualRealAtStart: 0,
      isActiveAtRetirement: false,
    };
  }

  const resolvedStart = resolveCoastFirePensionStart(normalizedPension, currentAge, currentDate);
  const yearsUntilStart =
    resolvedStart.startDate !== null
      ? Math.max(calculateYearsDifference(resolvedStart.startDate, currentDate), 0)
      : Math.max(resolvedStart.startAge - currentAge, 0);
  const grossAnnualFutureNominal = normalizedPension.grossMonthlyAmount * normalizedPension.monthsPerYear;
  const inflationMultiplier =
    yearsUntilStart > 0 ? Math.pow(1 + (inflationRate / 100), yearsUntilStart) : 1;
  const grossAnnualRealAtStart =
    inflationMultiplier > 0 ? grossAnnualFutureNominal / inflationMultiplier : grossAnnualFutureNominal;
  const annualTax = calculateProgressiveTax(grossAnnualRealAtStart, taxBrackets);

  return {
    id: normalizedPension.id,
    label: normalizedPension.label,
    startDate: resolvedStart.startDateIso,
    startAge: resolvedStart.startAge,
    yearsUntilStart,
    grossAnnualFutureNominal,
    grossAnnualRealAtStart,
    netAnnualRealAtStart: Math.max(grossAnnualRealAtStart - annualTax, 0),
    isActiveAtRetirement: false,
  };
}

function growValueByRealReturn(value: number, realReturnRate: number, years: number): number {
  if (years <= 0) return value;
  return value * Math.pow(1 + (realReturnRate / 100), years);
}

function roundRunwayYears(value: number): number {
  return Math.round(value * 10) / 10;
}

function calculateRunwayDelta(
  latestValue: number | null | undefined,
  comparisonValue: number | null | undefined
): number | null {
  if (
    latestValue === null ||
    latestValue === undefined ||
    comparisonValue === null ||
    comparisonValue === undefined
  ) {
    return null;
  }

  // Keep the summary delta consistent with the one-decimal values shown in the cards/chart tooltips.
  return roundRunwayYears(roundRunwayYears(latestValue) - roundRunwayYears(comparisonValue));
}

function getMonthStartDate(year: number, month: number): Date {
  return new Date(year, month - 1, 1);
}

function getMonthEndDate(year: number, month: number): Date {
  return new Date(year, month, 0, 23, 59, 59, 999);
}

function shiftMonth(year: number, month: number, deltaMonths: number): { year: number; month: number } {
  const shifted = new Date(year, month - 1 + deltaMonths, 1);
  return {
    year: shifted.getFullYear(),
    month: shifted.getMonth() + 1,
  };
}

function getFireNetWorthForSnapshot(snapshot: MonthlySnapshot, includePrimaryResidence: boolean): number {
  return includePrimaryResidence
    ? snapshot.totalNetWorth
    : (snapshot.fireNetWorth ?? snapshot.totalNetWorth);
}

function buildMonthlyExpenseBuckets(expenses: Expense[]): Map<string, MonthlyExpenseAggregate> {
  const buckets = new Map<string, MonthlyExpenseAggregate>();

  expenses.forEach((expense) => {
    const year = getItalyYear(expense.date);
    const month = getItalyMonth(expense.date);
    const key = getYearMonthKey(year, month);
    const current = buckets.get(key) ?? { income: 0, expenses: 0 };

    if (expense.type === 'transfer') return;
    if (expense.type === 'income') {
      current.income += expense.amount;
    } else {
      current.expenses += expense.amount;
    }

    buckets.set(key, current);
  });

  return buckets;
}

function prepareFIREChartData(
  snapshots: MonthlySnapshot[],
  monthlyExpenseBuckets: Map<string, MonthlyExpenseAggregate>,
  withdrawalRate: number,
  includePrimaryResidence: boolean = false
): MonthlyFIREData[] {
  const wrDecimal = withdrawalRate / 100;
  const sortedSnapshots = [...snapshots].sort((a, b) => {
    if (a.year !== b.year) return a.year - b.year;
    return a.month - b.month;
  });

  return sortedSnapshots.map((snapshot) => {
    const bucket = monthlyExpenseBuckets.get(getYearMonthKey(snapshot.year, snapshot.month));
    const netWorthForAllowance = getFireNetWorthForSnapshot(snapshot, includePrimaryResidence);

    return {
      year: snapshot.year,
      month: snapshot.month,
      monthLabel: formatSnapshotMonthLabel(snapshot.year, snapshot.month),
      income: bucket?.income ?? 0,
      expenses: Math.abs(bucket?.expenses ?? 0),
      monthlyAllowance: (netWorthForAllowance * wrDecimal) / 12,
      netWorth: netWorthForAllowance,
    };
  });
}

export function calculateHistoricalFIRERunway(
  snapshots: MonthlySnapshot[],
  monthlyExpenseBuckets: Map<string, MonthlyExpenseAggregate>,
  withdrawalRate: number,
  includePrimaryResidence: boolean = false
): {
  runwayData: HistoricalFIRERunwayPoint[];
  runwaySummary: HistoricalFIRERunwaySummary;
} {
  const sortedSnapshots = [...snapshots].sort((a, b) => {
    if (a.year !== b.year) return a.year - b.year;
    return a.month - b.month;
  });

  const targetYearsOfExpenses = withdrawalRate > 0 ? 100 / withdrawalRate : null;
  const runwayData: HistoricalFIRERunwayPoint[] = [];

  for (const [index, snapshot] of sortedSnapshots.entries()) {
    if (index < 11) {
      continue;
    }

    const trailingMonths: number[] = [];

    for (let offset = 0; offset < 12; offset++) {
      const targetMonth = shiftMonth(snapshot.year, snapshot.month, -offset);
      const bucket = monthlyExpenseBuckets.get(getYearMonthKey(targetMonth.year, targetMonth.month));
      trailingMonths.push(Math.abs(bucket?.expenses ?? 0));
    }

    if (trailingMonths.length !== 12) {
      continue;
    }

    const trailing12mExpenses = trailingMonths.reduce((sum, value) => sum + value, 0);
    const fireNetWorthUsed = getFireNetWorthForSnapshot(snapshot, includePrimaryResidence);
    const yearsOfExpenses = trailing12mExpenses > 0 ? fireNetWorthUsed / trailing12mExpenses : null;
    const liquidYearsOfExpenses = trailing12mExpenses > 0 ? snapshot.liquidNetWorth / trailing12mExpenses : null;
    const fireProgressToFI =
      trailing12mExpenses > 0 && withdrawalRate > 0
        ? (fireNetWorthUsed / (trailing12mExpenses / (withdrawalRate / 100))) * 100
        : null;

    runwayData.push({
      year: snapshot.year,
      month: snapshot.month,
      monthLabel: formatSnapshotMonthLabel(snapshot.year, snapshot.month),
      trailing12mExpenses,
      fireNetWorthUsed,
      liquidNetWorth: snapshot.liquidNetWorth,
      yearsOfExpenses,
      liquidYearsOfExpenses,
      fireProgressToFI,
      targetYearsOfExpenses,
    });
  }

  const latestPoint = runwayData[runwayData.length - 1] ?? null;
  const comparisonPoint = latestPoint
    ? runwayData.find((point) => point.year === latestPoint.year - 1 && point.month === latestPoint.month) ?? null
    : null;

  return {
    runwayData,
    runwaySummary: {
      currentMonthLabel: latestPoint?.monthLabel ?? null,
      currentYearsOfExpenses: latestPoint?.yearsOfExpenses ?? null,
      currentLiquidYearsOfExpenses: latestPoint?.liquidYearsOfExpenses ?? null,
      totalDeltaVs12Months: calculateRunwayDelta(
        latestPoint?.yearsOfExpenses,
        comparisonPoint?.yearsOfExpenses
      ),
      liquidDeltaVs12Months: calculateRunwayDelta(
        latestPoint?.liquidYearsOfExpenses,
        comparisonPoint?.liquidYearsOfExpenses
      ),
      currentProgressToFI: latestPoint?.fireProgressToFI ?? null,
      targetYearsOfExpenses: latestPoint?.targetYearsOfExpenses ?? targetYearsOfExpenses,
    },
  };
}

/**
 * The rows dated within `[start, end]`, both ends included: the in-memory twin of
 * `getExpensesByDateRange` (the same comparison on the same instants). Every figure below takes
 * its own slice of the list it is handed with this — so the list may be wider than the slice (the
 * FIRE page hands the rows of `fireWindows`, lib/utils/expenseWindows.ts), never narrower.
 */
export function selectExpensesBetween(expenses: Expense[], start: Date, end: Date): Expense[] {
  return expenses.filter((expense) => {
    const date = toDate(expense.date);
    return date >= start && date <= end;
  });
}

/** Taken up after this day, a month recorded too little to count as whole. */
const LAST_DAY_OF_A_WHOLE_MONTH = 10;

/** The months of last year a series may fill: a quiet month or two, not a year nobody recorded. */
const MONTHS_A_SERIES_MAY_FILL = 3;

/** A row with its month (`monthKey`) and its day, on the Italian calendar. */
interface DatedRow {
  row: Expense;
  date: Date;
  key: number;
  day: number;
}

type ScaledRows = Pick<CashflowBasis, 'months'> & { factor: number; rows: Expense[] };

/**
 * The ONE base of the FIRE page and of the PDF: last year when each of its twelve months was recorded; else
 * the last recorded months, up to twelve, across the two years, brought to twelve by `factor`.
 *
 * Until 2026-12-27 last year was a whole year however little it held: an account opened in December read one
 * month as a year's spending and said «Sei già FIRE». The months run across the two years because a longer
 * sample dilutes a one-off (a December's thirteenth salary).
 *
 * Which months were recorded has two readings: the ones with spending entered for itself, and those plus the
 * ones a series had been written for by then. An owner who enters everything by hand is misread by the second (a
 * mortgage alone fills the months before they began), one who lives on series by the first. The rows cannot tell
 * the two apart, so the HIGHER spending counts: the error never goes towards «Sei già FIRE».
 *
 * @param expenses - Any list that holds last year whole and this one up to `now`
 */
function resolveCashflowBase(expenses: Expense[], now: Date): ScaledRows & CashflowBasis {
  const { year: currentYear, month } = getItalyMonthYear(now);
  const thisJanuary = monthKey(currentYear, 1);
  const lastJanuary = monthKey(currentYear - 1, 1);
  const dated: DatedRow[] = expenses
    .map((row) => ({ row, date: toDate(row.date) }))
    .filter(({ date }) => date <= now)
    .map(({ row, date }) => {
      const italian = getItalyDate(date);
      return { row, date, key: monthKey(italian.getFullYear(), italian.getMonth() + 1), day: italian.getDate() };
    })
    .filter(({ key }) => key >= lastJanuary);
  if (dated.length === 0) return { wholeYear: null, months: 0, factor: 1, rows: [] };

  // A fee follows its trade or its series into the past: it never says that a month was recorded.
  const spending = dated.filter(({ row }) => isCountableExpense(row) && !isFeeRow(row));
  const isSeries = ({ row }: DatedRow) => !!row.isRecurring || !!row.isInstallment;
  const byHand = spending.filter((entry) => !isSeries(entry));
  const inTime = spending.filter((entry) => {
    if (!isSeries(entry)) return true;
    const written = getItalyMonthYear(toDate(entry.row.createdAt));
    return monthKey(written.year, written.month) <= entry.key;
  });

  const lastYearMonths = (list: DatedRow[]) => new Set(list.map(({ key }) => key).filter((key) => key < thisJanuary)).size;
  const isLastYearKept = byHand.length === 0 || lastYearMonths(byHand) >= 12 - MONTHS_A_SERIES_MAY_FILL;
  if (isLastYearKept && lastYearMonths(inTime) === 12) {
    return { wholeYear: currentYear - 1, months: 12, factor: 1, rows: dated.filter(({ key }) => key < thisJanuary).map(({ row }) => row) };
  }

  const readings = [byHand, inTime].filter((list) => list.length > 0);
  // Series written for the past alone, or income alone: measured on what there is.
  if (readings.length === 0) readings.push(spending.length > 0 ? spending : dated);
  const spentInAYear = ({ rows, factor }: ScaledRows) => calculateTotalExpenses(rows) * factor;
  const base = readings
    .map((recorded) => scaleRecordedMonths(dated, recorded, monthKey(currentYear, month), lastJanuary))
    .reduce((a, b) => (spentInAYear(b) > spentInAYear(a) ? b : a));
  return { wholeYear: null, ...base };
}

/**
 * The last twelve months `recorded` has rows in, with everything dated in them, and the factor to a year.
 *
 * - Only CLOSED months count, as long as there is one: on the 1st the figure would fall by a month not yet spent.
 * - A month left empty is out of the count, not a month without spending.
 * - A month taken up late, at the start or after a gap (`LAST_DAY_OF_A_WHOLE_MONTH`), is not a whole one.
 * - Without a whole month the last one counts, with the tail of the month before: as one, or by its days when
 *   they run past a month.
 */
function scaleRecordedMonths(dated: DatedRow[], recorded: DatedRow[], thisMonth: number, windowStart: number): ScaledRows {
  const firstDays = new Map<number, number>();
  for (const { key, day } of recorded) firstDays.set(key, Math.min(day, firstDays.get(key) ?? day));
  const keys = [...firstDays.keys()].sort((a, b) => a - b);
  const rowsOf = (keep: (key: number) => boolean) => dated.filter(({ key }) => keep(key)).map(({ row }) => row);

  const isTakenUpLate = (key: number) => {
    // Before the window nothing is known: a month that opens it and goes on may well go on from before.
    const goesOn = firstDays.has(key - 1) || (key === windowStart && firstDays.has(key + 1));
    return !goesOn && firstDays.get(key)! > LAST_DAY_OF_A_WHOLE_MONTH;
  };
  const whole = keys.filter((key) => key < thisMonth && !isTakenUpLate(key)).slice(-12);
  if (whole.length > 0) return { months: whole.length, factor: 12 / whole.length, rows: rowsOf((key) => whole.includes(key)) };

  const last = keys[keys.length - 1];
  const from = firstDays.has(last - 1) ? last - 1 : last;
  const times = recorded.filter(({ key }) => key >= from).map(({ date }) => date.getTime());
  const days = (Math.max(...times) - Math.min(...times)) / 86_400_000 + 1;
  return { months: 1, factor: Math.min(12, 365 / days), rows: rowsOf((key) => key >= from && key <= last) };
}

/** A month as one number, so that December and January are neighbours. */
function monthKey(year: number, month: number): number {
  return year * 12 + month;
}

/** The figures of `computeAnnualCashflowData` read by range, for the PDF. */
export async function getAnnualCashflow(userId: string): Promise<AnnualCashflowData> {
  try {
    const now = new Date();
    const lastYearStart = new Date(getItalyMonthYear(now).year - 1, 0, 1);
    return computeAnnualCashflowData(await getExpensesByDateRange(userId, lastYearStart, now), now);
  } catch (error) {
    console.error('Error calculating annual expenses:', error);
    throw new Error('Failed to calculate annual expenses');
  }
}

/**
 * Calculate FIRE metrics based on current data
 */
export function calculateFIREMetrics(
  currentNetWorth: number,
  annualExpenses: number,
  withdrawalRate: number,
  liquidNetWorth: number = 0,
  illiquidNetWorth: number = 0
): FIREMetrics {
  const wrDecimal = withdrawalRate / 100;
  const fireNumber = wrDecimal > 0 ? annualExpenses / wrDecimal : 0;
  const progressToFI = fireNumber > 0 ? (currentNetWorth / fireNumber) * 100 : 0;
  const annualAllowance = currentNetWorth * wrDecimal;
  const monthlyAllowance = annualAllowance / 12;
  const dailyAllowance = annualAllowance / 365;
  const currentWR = currentNetWorth > 0 ? (annualExpenses / currentNetWorth) * 100 : 0;
  const currentWRDecimal = currentWR / 100;
  const yearsOfExpenses = currentWRDecimal > 0 ? 1 / currentWRDecimal : 0;
  const liquidAnnualAllowance = liquidNetWorth * wrDecimal;
  const illiquidAnnualAllowance = illiquidNetWorth * wrDecimal;
  const liquidYearsOfExpenses = liquidNetWorth > 0 && annualExpenses > 0 ? liquidNetWorth / annualExpenses : 0;
  const illiquidYearsOfExpenses = illiquidNetWorth > 0 && annualExpenses > 0 ? illiquidNetWorth / annualExpenses : 0;

  return {
    currentNetWorth,
    annualExpenses,
    withdrawalRate,
    fireNumber,
    progressToFI,
    annualAllowance,
    monthlyAllowance,
    dailyAllowance,
    currentWR,
    yearsOfExpenses,
    liquidNetWorth,
    illiquidNetWorth,
    liquidAnnualAllowance,
    illiquidAnnualAllowance,
    liquidYearsOfExpenses,
    illiquidYearsOfExpenses,
  };
}

/**
 * Calculate planned FIRE metrics based on user-provided planned annual expenses
 */
export function calculatePlannedFIREMetrics(
  currentNetWorth: number,
  plannedAnnualExpenses: number,
  withdrawalRate: number
): PlannedFIREMetrics {
  const wrDecimal = withdrawalRate / 100;
  const plannedFireNumber = wrDecimal > 0 ? plannedAnnualExpenses / wrDecimal : 0;
  const plannedProgressToFI = plannedFireNumber > 0 ? (currentNetWorth / plannedFireNumber) * 100 : 0;

  return {
    plannedAnnualExpenses,
    withdrawalRate,
    plannedFireNumber,
    plannedProgressToFI,
  };
}

export interface FIREHistoryData {
  metrics: FIREMetrics;
  chartData: MonthlyFIREData[];
  runwayData: HistoricalFIRERunwayPoint[];
  runwaySummary: HistoricalFIRERunwaySummary;
}

/**
 * The FIRE history (metrics + chart data + runway data) from the snapshots and the expenses, in
 * memory (2026-09-29; until then `getFIREData(userId, …)` chained three round trips).
 * `snapshots` are `getUserSnapshots`' order (oldest first): the history reads the expenses from
 * eleven months before the first snapshot to the end of the last, so `expenses` must hold that
 * span — the Calcolatore hands the two lists of `fireWindows` joined (lib/utils/expenseWindows.ts,
 * which starts its older window from the same `FIRE_HISTORY_LOOKBACK_MONTHS`).
 */
export function buildFIREData(
  snapshots: MonthlySnapshot[],
  expenses: Expense[],
  currentNetWorth: number,
  withdrawalRate: number,
  includePrimaryResidence: boolean,
  now: Date
): FIREHistoryData {
  const metrics = calculateFIREMetrics(currentNetWorth, computeAnnualCashflowData(expenses, now).annualExpensesFromCashflow, withdrawalRate);

  if (snapshots.length === 0) {
    return {
      metrics,
      chartData: [],
      runwayData: [],
      runwaySummary: {
        currentMonthLabel: null,
        currentYearsOfExpenses: null,
        currentLiquidYearsOfExpenses: null,
        totalDeltaVs12Months: null,
        liquidDeltaVs12Months: null,
        currentProgressToFI: null,
        targetYearsOfExpenses: withdrawalRate > 0 ? 100 / withdrawalRate : null,
      },
    };
  }

  const firstSnapshot = snapshots[0];
  const lastSnapshot = snapshots[snapshots.length - 1];
  const expenseWindowStart = shiftMonth(firstSnapshot.year, firstSnapshot.month, -FIRE_HISTORY_LOOKBACK_MONTHS);
  const expenseRangeStart = getMonthStartDate(expenseWindowStart.year, expenseWindowStart.month);
  const expenseRangeEnd = getMonthEndDate(lastSnapshot.year, lastSnapshot.month);
  const monthlyExpenseBuckets = buildMonthlyExpenseBuckets(selectExpensesBetween(expenses, expenseRangeStart, expenseRangeEnd));

  const chartData = prepareFIREChartData(snapshots, monthlyExpenseBuckets, withdrawalRate, includePrimaryResidence);
  const { runwayData, runwaySummary } = calculateHistoricalFIRERunway(
    snapshots,
    monthlyExpenseBuckets,
    withdrawalRate,
    includePrimaryResidence
  );

  return {
    metrics,
    chartData,
    runwayData,
    runwaySummary,
  };
}

/**
 * Calculate annual cashflow data for FIRE projections.
 *
 * Returns both annual savings and annual expenses from the same data source
 * for consistency; which months, and scaled how, is `resolveCashflowBase`'s.
 *
 * Why both from the same source: savings and expenses must come from the same
 * period to avoid inconsistencies (e.g., current year expenses with last year savings).
 */
/** A single income subcategory within a category, with its annualised amount for the period. */
interface IncomeSourceSubCategory {
  subCategoryId: string; // '__none__' for income recorded without a subcategory
  subCategoryName: string;
  annualAmount: number;
}

/** An income category and its subcategory breakdown for the reference year. */
export interface IncomeSourceCategory {
  categoryId: string;
  categoryName: string;
  annualAmount: number; // Sum of its subcategories
  subCategories: IncomeSourceSubCategory[];
}

export interface AnnualCashflowData extends CashflowBasis {
  annualSavings: number; // Net savings (income - expenses), clamped to 0 minimum
  annualIncome: number;
  annualExpensesFromCashflow: number;
  // Per-source income breakdown for the same reference period. Lets the What If "job loss"
  // scenario attribute the hit to specific income lines (e.g. one partner's salary) instead
  // of assuming the whole household income stops. Empty when there is no categorised income.
  incomeSources: IncomeSourceCategory[];
}

/** Sentinel subcategory id for income recorded without a subcategory. */
const NO_SUBCATEGORY_ID = '__none__';
const NO_SUBCATEGORY_NAME = 'Generale';

/**
 * Group income expenses into a category → subcategory tree with annualised amounts.
 *
 * Pure: takes the period's expenses. `annualizationFactor` scales each amount the same way the
 * totals are scaled (1 for a full calendar year, 12 over the months covered for a partial
 * one) so the breakdown sums back to the period's total income.
 *
 * Only `type === 'income'` entries are considered; income amounts are positive by convention.
 */
export function buildIncomeSourceBreakdown(
  expenses: Expense[],
  annualizationFactor: number
): IncomeSourceCategory[] {
  const categories = new Map<string, IncomeSourceCategory>();

  for (const expense of expenses) {
    if (expense.type !== 'income') continue;

    let category = categories.get(expense.categoryId);
    if (!category) {
      category = {
        categoryId: expense.categoryId,
        categoryName: expense.categoryName || 'Entrate',
        annualAmount: 0,
        subCategories: [],
      };
      categories.set(expense.categoryId, category);
    }

    const subCategoryId = expense.subCategoryId ?? NO_SUBCATEGORY_ID;
    const subCategoryName = expense.subCategoryName ?? NO_SUBCATEGORY_NAME;
    let subCategory = category.subCategories.find((sub) => sub.subCategoryId === subCategoryId);
    if (!subCategory) {
      subCategory = { subCategoryId, subCategoryName, annualAmount: 0 };
      category.subCategories.push(subCategory);
    }

    const annualized = expense.amount * annualizationFactor;
    subCategory.annualAmount += annualized;
    category.annualAmount += annualized;
  }

  return Array.from(categories.values());
}

/**
 * ONE figure a year for the FIRE number, the verdict, the chart, Coast FIRE and the PDF, on the base of
 * `resolveCashflowBase` (`wholeYear` and `months` say which; doc/guide/fire.md). Computed in memory
 * (2026-09-29) on a list that holds last year and this one up to `now` — the FIRE page's
 * recent window (`fireWindows`). A failed read is that key's `isError`, never a zeroed payload
 * (the 2026-09-01 rule): FIRE › Calcolatore and What If both hold an ErrorNotice branch on it.
 */
export function computeAnnualCashflowData(allExpenses: Expense[], now: Date): AnnualCashflowData {
  const { wholeYear, months, factor, rows } = resolveCashflowBase(allExpenses, now);
  const income = calculateTotalIncome(rows);
  const expenses = calculateTotalExpenses(rows);
  return {
    annualSavings: Math.max((income - expenses) * factor, 0),
    annualIncome: income * factor,
    annualExpensesFromCashflow: expenses * factor,
    wholeYear,
    months,
    incomeSources: buildIncomeSourceBreakdown(rows, factor),
  };
}

/**
 * Default scenario parameters for FIRE projections.
 * Bear: conservative growth with higher inflation (stagflation-like).
 * Base: historical average returns with moderate inflation.
 * Bull: strong growth with low inflation (Goldilocks economy).
 */
export function getDefaultScenarios(): FIREProjectionScenarios {
  return {
    bear: { growthRate: 4.0, inflationRate: 3.5 },
    base: { growthRate: 7.0, inflationRate: 2.5 },
    bull: { growthRate: 10.0, inflationRate: 1.5 },
  };
}

/**
 * Calculates the Coast FIRE threshold for one scenario using real returns.
 *
 * Coast FIRE answers a specific question: if the user stopped making new
 * retirement contributions today, would the current FIRE-eligible patrimonio
 * still compound enough to reach the full retirement FIRE number by the target
 * retirement age?
 *
 * `capitalInflows` lets the backward walk model capital that ARRIVES at a given year
 * (a pension fund unlocking): at that year the required capital drops by the inflow amount
 * (floored at 0) before the discounting continues, so an inflow A at year y reduces the
 * capital required at retirement by exactly A / (1 + realReturn)^y (floor permitting).
 * Exported for the bridge-model invariant tests; absent/empty inflows leave the walk byte-identical.
 */
export function buildCoastFIRERetirementNeeds(
  annualExpenses: number,
  withdrawalRate: number,
  currentAge: number,
  retirementAge: number,
  realReturnRate: number,
  inflationRate: number,
  pensions: CoastFirePensionInput[],
  taxBrackets: CoastFireTaxBracket[],
  currentDate: Date,
  capitalInflows?: CapitalInflow[],
  // The gross-up every euro the PORTFOLIO funds carries (tax on withdrawals,
  // `lib/utils/withdrawalTax.ts`): applied to expenses − pensions, never to the pensions
  // themselves, which arrive net. 1 leaves the walk byte-identical.
  portfolioNeedMultiplier = 1
): CoastFIRERetirementNeeds {
  const normalizedPensions = normalizeCoastFirePensions(pensions);
  const normalizedTaxBrackets = normalizeCoastFireTaxBrackets(taxBrackets);
  const pensionBreakdown = normalizedPensions.map((pension) =>
    calculateCoastFireNetRealAnnualPension(
      pension,
      currentAge,
      inflationRate,
      normalizedTaxBrackets,
      currentDate
    )
  );
  const latestPensionStartAge =
    pensionBreakdown.length > 0
      ? Math.max(...pensionBreakdown.map((pension) => pension.startAge))
      : retirementAge;
  const retirementDate = addYearsToDate(currentDate, Math.max(retirementAge - currentAge, 0));
  const latestPensionStartDate =
    pensionBreakdown.length > 0
      ? pensionBreakdown
          .map((pension) => pension.startDate)
          .filter((date): date is string => typeof date === 'string')
          .sort()
          .at(-1) ?? null
      : null;
  const totalNetAnnualPensionAtRetirement = pensionBreakdown
    .filter((pension) => {
      const pensionStartDate = parseIsoDate(pension.startDate ?? undefined);
      return pensionStartDate ? pensionStartDate <= retirementDate : pension.startAge <= retirementAge;
    })
    .reduce((sum, pension) => sum + pension.netAnnualRealAtStart, 0);
  const totalNetAnnualPensionAtSteadyState = pensionBreakdown.reduce(
    (sum, pension) => sum + pension.netAnnualRealAtStart,
    0
  );
  const multiplier = Number.isFinite(portfolioNeedMultiplier) && portfolioNeedMultiplier > 0 ? portfolioNeedMultiplier : 1;
  const annualPortfolioNeedAtRetirement = Math.max(annualExpenses - totalNetAnnualPensionAtRetirement, 0) * multiplier;
  const annualPortfolioNeedAtSteadyState = Math.max(annualExpenses - totalNetAnnualPensionAtSteadyState, 0) * multiplier;
  const withdrawalRateDecimal = withdrawalRate / 100;
  const steadyStatePortfolioNeed =
    withdrawalRateDecimal > 0 ? annualPortfolioNeedAtSteadyState / withdrawalRateDecimal : 0;

  let retirementCapitalRequired = steadyStatePortfolioNeed;
  const yearlyGrowthFactor = 1 + (realReturnRate / 100);
  const bridgeYears = latestPensionStartDate
    ? Math.max(
        Math.ceil(calculateYearsDifference(parseIsoDate(latestPensionStartDate) ?? retirementDate, retirementDate)),
        0
      )
    : Math.max(Math.ceil(latestPensionStartAge - retirementAge), 0);

  // Aggregate the inflows by (rounded, non-negative) year so each walk year is touched once.
  const inflowsByYear = new Map<number, number>();
  for (const inflow of capitalInflows ?? []) {
    if (!Number.isFinite(inflow.amount) || inflow.amount <= 0) continue;
    const year = Math.max(0, Math.round(inflow.yearsFromRetirement));
    inflowsByYear.set(year, (inflowsByYear.get(year) ?? 0) + inflow.amount);
  }
  // An inflow can land BEYOND the pension bridge (the FIRE-tab case has no state pensions at
  // all, so bridgeYears is 0): extend the walk to reach it, funding the steady-state need in
  // the extra years. With no inflows the horizon stays bridgeYears and the walk is unchanged.
  const maxInflowYear = inflowsByYear.size > 0 ? Math.max(...inflowsByYear.keys()) : 0;
  const walkYears = Math.max(bridgeYears, maxInflowYear);

  // The farthest inflow lands at the walk horizon itself, before any discounting.
  retirementCapitalRequired = Math.max(
    retirementCapitalRequired - (inflowsByYear.get(walkYears) ?? 0),
    0
  );

  // Work backward from the last pension start date. The model is annual, so a
  // pension that starts even a few months after the target retirement date
  // still requires funding the full bridge year.
  for (let step = walkYears - 1; step >= 0; step -= 1) {
    const age = retirementAge + step;
    const bridgeDate = addYearsToDate(retirementDate, step);
    const activePensionsAtAge = pensionBreakdown
      .filter((pension) => {
        const pensionStartDate = parseIsoDate(pension.startDate ?? undefined);
        return pensionStartDate ? pensionStartDate <= bridgeDate : pension.startAge <= age;
      })
      .reduce((sum, pension) => sum + pension.netAnnualRealAtStart, 0);
    const annualPortfolioNeedAtAge = Math.max(annualExpenses - activePensionsAtAge, 0) * multiplier;

    retirementCapitalRequired =
      yearlyGrowthFactor > 0
        ? (retirementCapitalRequired + annualPortfolioNeedAtAge) / yearlyGrowthFactor
        : retirementCapitalRequired + annualPortfolioNeedAtAge;
    // The inflow at this year reduces the requirement AFTER the year has been discounted, so
    // its effect on the retirement-day capital is exactly amount / (1+r)^year (invariant C3).
    retirementCapitalRequired = Math.max(
      retirementCapitalRequired - (inflowsByYear.get(step) ?? 0),
      0
    );
  }

  return {
    retirementCapitalRequired,
    steadyStatePortfolioNeed,
    totalNetAnnualPensionAtRetirement,
    totalNetAnnualPensionAtSteadyState,
    annualPortfolioNeedAtRetirement,
    annualPortfolioNeedAtSteadyState,
    latestPensionStartAge,
    latestPensionStartDate,
    pensionBreakdown: pensionBreakdown.map((pension) => ({
      ...pension,
      isActiveAtRetirement: (() => {
        const pensionStartDate = parseIsoDate(pension.startDate ?? undefined);
        return pensionStartDate ? pensionStartDate <= retirementDate : pension.startAge <= retirementAge;
      })(),
    })),
  };
}

export function calculateCoastFIREMetrics(
  currentNetWorth: number,
  annualExpenses: number,
  withdrawalRate: number,
  currentAge: number,
  retirementAge: number,
  realReturnRate: number,
  inflationRate: number,
  pensions: CoastFirePensionInput[] = [],
  taxBrackets: CoastFireTaxBracket[] = getDefaultCoastFireTaxBrackets(),
  currentDate: Date = new Date(),
  // Bridge model: locked pension funds re-entering the walk at their unlock year. When used,
  // `currentNetWorth` must be the FREE capital (fund already subtracted by the caller).
  capitalInflowsToday?: PensionCapitalInflowToday[],
  // The tax on withdrawals (2026-09-24): the gross-up of the portfolio-funded need at the target
  // age, read on the capital grown there with no new contributions (a coaster adds no basis).
  withdrawalTax?: { basisToday: number; rate: number }
): CoastFIREMetrics {
  const yearsToRetirement = Math.max(retirementAge - currentAge, 0);
  const capitalAtRetirement = growValueByRealReturn(currentNetWorth, realReturnRate, yearsToRetirement);
  const portfolioNeedMultiplier = withdrawalTax ? resolveTaxMultiplier(resolveGainShare(capitalAtRetirement, withdrawalTax.basisToday), withdrawalTax.rate) : 1;
  const retirementNeeds = buildCoastFIRERetirementNeeds(
    annualExpenses,
    withdrawalRate,
    currentAge,
    retirementAge,
    realReturnRate,
    inflationRate,
    pensions,
    taxBrackets,
    currentDate,
    toRetirementWalkInflows(capitalInflowsToday, yearsToRetirement, realReturnRate),
    portfolioNeedMultiplier
  );
  const fireNumberAtRetirement = retirementNeeds.retirementCapitalRequired;
  const coastFireNumberToday =
    yearsToRetirement === 0
      ? fireNumberAtRetirement
      : fireNumberAtRetirement / Math.pow(1 + (realReturnRate / 100), yearsToRetirement);
  const futureValueAtRetirementWithoutNewContributions = growValueByRealReturn(
    currentNetWorth,
    realReturnRate,
    yearsToRetirement
  );
  const progressToCoastFI =
    coastFireNumberToday > 0 ? (currentNetWorth / coastFireNumberToday) * 100 : 0;
  const gapToCoastFI = Math.max(coastFireNumberToday - currentNetWorth, 0);

  return {
    yearsToRetirement,
    fireNumberAtRetirement,
    coastFireNumberToday,
    progressToCoastFI,
    gapToCoastFI,
    futureValueAtRetirementWithoutNewContributions,
    retirementCapitalRequired: retirementNeeds.retirementCapitalRequired,
    steadyStatePortfolioNeed: retirementNeeds.steadyStatePortfolioNeed,
    totalNetAnnualPensionAtRetirement: retirementNeeds.totalNetAnnualPensionAtRetirement,
    totalNetAnnualPensionAtSteadyState: retirementNeeds.totalNetAnnualPensionAtSteadyState,
    annualPortfolioNeedAtRetirement: retirementNeeds.annualPortfolioNeedAtRetirement,
    annualPortfolioNeedAtSteadyState: retirementNeeds.annualPortfolioNeedAtSteadyState,
    latestPensionStartAge: retirementNeeds.latestPensionStartAge,
    latestPensionStartDate: retirementNeeds.latestPensionStartDate,
    isCoastReached: currentNetWorth >= coastFireNumberToday,
  };
}

export interface FireBridgeInputs {
  annualExpenses: number;
  withdrawalRate: number;
  realReturn: number; // % — scenario growthRate − inflationRate
  yearsToUnlock: number;
  pensionValueToday: number;
  // % — the bridge applies the scenario REAL return to the pension compartment too, a documented
  // v1 approximation (future TFR/employer/voluntary contributions are out of scope).
  pensionGrowthRate: number;
}

export interface FireBridgeResult {
  bridgeFireNumber: number;
  standardFireNumber: number;
  pensionValueAtUnlock: number;
}

// With no pensions the retirement walk never reads the reference date, so a fixed deterministic
// date keeps calculateFireBridgeNumber pure without threading a `now` it would ignore.
const FIRE_BRIDGE_REFERENCE_DATE = new Date(2000, 0, 1);

/**
 * FIRE number under the bridge model: the capital required TODAY in free assets to
 * cover expenses until the pension fund unlocks and arrive at the unlock year with
 * max(0, standardFireNumber − pensionValueAtUnlock). Reuses the generalized Coast walk with a
 * single capital inflow at the unlock year — never a second formula.
 */
export function calculateFireBridgeNumber(inputs: FireBridgeInputs): FireBridgeResult {
  const wrDecimal = inputs.withdrawalRate / 100;
  const standardFireNumber = wrDecimal > 0 ? inputs.annualExpenses / wrDecimal : 0;
  const yearsToUnlock = Math.round(inputs.yearsToUnlock);

  if (yearsToUnlock <= 0) {
    return {
      bridgeFireNumber: standardFireNumber,
      standardFireNumber,
      pensionValueAtUnlock: inputs.pensionValueToday,
    };
  }

  const pensionValueAtUnlock =
    inputs.pensionValueToday * Math.pow(1 + inputs.pensionGrowthRate / 100, yearsToUnlock);
  const { retirementCapitalRequired } = buildCoastFIRERetirementNeeds(
    inputs.annualExpenses,
    inputs.withdrawalRate,
    0,
    0,
    inputs.realReturn,
    0,
    [],
    DEFAULT_COAST_FIRE_TAX_BRACKETS,
    FIRE_BRIDGE_REFERENCE_DATE,
    [{ yearsFromRetirement: yearsToUnlock, amount: pensionValueAtUnlock }]
  );

  return {
    bridgeFireNumber: retirementCapitalRequired,
    standardFireNumber,
    pensionValueAtUnlock,
  };
}

/**
 * Builds the 3-scenario Coast FIRE summary from the existing FIRE scenario settings.
 *
 * Reusing Bear/Base/Bull keeps Coast FIRE aligned with the deterministic
 * projection model the user already configures elsewhere in the FIRE area.
 * Each scenario converts nominal growth and inflation into a single real-return
 * assumption because the Coast FIRE math is expressed in today's money.
 */
export function calculateCoastFIREProjection(
  currentNetWorth: number,
  annualExpenses: number,
  withdrawalRate: number,
  currentAge: number,
  retirementAge: number,
  scenarios: FIREProjectionScenarios,
  pensions: CoastFirePensionInput[] = [],
  taxBrackets: CoastFireTaxBracket[] = getDefaultCoastFireTaxBrackets(),
  currentDate: Date = new Date(),
  // Bridge model: locked pension funds (today's value). Each scenario grows them with its own real
  // return; `currentNetWorth` must then be the FREE capital, fund already subtracted.
  capitalInflowsToday?: PensionCapitalInflowToday[],
  // The tax on withdrawals (2026-09-24), the Calcolatore's: each scenario reads the gain share
  // on the capital grown to the target at its own real return (a coaster adds no basis).
  withdrawalTax?: { basisToday: number; rate: number }
): CoastFIREProjectionResult {
  const currentYear = getItalyYear();
  const bearRealReturn = scenarios.bear.growthRate - scenarios.bear.inflationRate;
  const baseRealReturn = scenarios.base.growthRate - scenarios.base.inflationRate;
  const bullRealReturn = scenarios.bull.growthRate - scenarios.bull.inflationRate;
  const normalizedPensions = normalizeCoastFirePensions(pensions);
  const normalizedTaxBrackets = normalizeCoastFireTaxBrackets(taxBrackets);
  const yearsToRetirement = Math.max(retirementAge - currentAge, 0);
  const multiplierFor = (realReturnRate: number): number =>
    withdrawalTax
      ? resolveTaxMultiplier(resolveGainShare(growValueByRealReturn(currentNetWorth, realReturnRate, yearsToRetirement), withdrawalTax.basisToday), withdrawalTax.rate)
      : 1;

  const bearNeeds = buildCoastFIRERetirementNeeds(
    annualExpenses,
    withdrawalRate,
    currentAge,
    retirementAge,
    bearRealReturn,
    scenarios.bear.inflationRate,
    normalizedPensions,
    normalizedTaxBrackets,
    currentDate,
    toRetirementWalkInflows(capitalInflowsToday, yearsToRetirement, bearRealReturn),
    multiplierFor(bearRealReturn)
  );
  const baseNeeds = buildCoastFIRERetirementNeeds(
    annualExpenses,
    withdrawalRate,
    currentAge,
    retirementAge,
    baseRealReturn,
    scenarios.base.inflationRate,
    normalizedPensions,
    normalizedTaxBrackets,
    currentDate,
    toRetirementWalkInflows(capitalInflowsToday, yearsToRetirement, baseRealReturn),
    multiplierFor(baseRealReturn)
  );
  const bullNeeds = buildCoastFIRERetirementNeeds(
    annualExpenses,
    withdrawalRate,
    currentAge,
    retirementAge,
    bullRealReturn,
    scenarios.bull.inflationRate,
    normalizedPensions,
    normalizedTaxBrackets,
    currentDate,
    toRetirementWalkInflows(capitalInflowsToday, yearsToRetirement, bullRealReturn),
    multiplierFor(bullRealReturn)
  );

  const result = {
    bear: {
      scenarioKey: 'bear' as const,
      label: 'Scenario Orso',
      realReturnRate: bearRealReturn,
      ...calculateCoastFIREMetrics(
        currentNetWorth,
        annualExpenses,
        withdrawalRate,
        currentAge,
        retirementAge,
        bearRealReturn,
        scenarios.bear.inflationRate,
        normalizedPensions,
        normalizedTaxBrackets,
        currentDate,
        capitalInflowsToday,
        withdrawalTax
      ),
      pensionBreakdown: bearNeeds.pensionBreakdown,
    },
    base: {
      scenarioKey: 'base' as const,
      label: 'Scenario Base',
      realReturnRate: baseRealReturn,
      ...calculateCoastFIREMetrics(
        currentNetWorth,
        annualExpenses,
        withdrawalRate,
        currentAge,
        retirementAge,
        baseRealReturn,
        scenarios.base.inflationRate,
        normalizedPensions,
        normalizedTaxBrackets,
        currentDate,
        capitalInflowsToday,
        withdrawalTax
      ),
      pensionBreakdown: baseNeeds.pensionBreakdown,
    },
    bull: {
      scenarioKey: 'bull' as const,
      label: 'Scenario Toro',
      realReturnRate: bullRealReturn,
      ...calculateCoastFIREMetrics(
        currentNetWorth,
        annualExpenses,
        withdrawalRate,
        currentAge,
        retirementAge,
        bullRealReturn,
        scenarios.bull.inflationRate,
        normalizedPensions,
        normalizedTaxBrackets,
        currentDate,
        capitalInflowsToday,
        withdrawalTax
      ),
      pensionBreakdown: bullNeeds.pensionBreakdown,
    },
  };

  const maxYears = Math.max(retirementAge - currentAge, 0);
  // The fund compounds from today inside its wrapper, so once unlocked its contribution at
  // year `index` is amountToday grown over the SAME index — the series shows a step at the
  // unlock year and the merged capital compounds together afterwards.
  const unlockedInflowsAtYear = (index: number): PensionCapitalInflowToday[] =>
    (capitalInflowsToday ?? []).filter((inflow) => Math.max(0, Math.round(inflow.yearsFromNow)) <= index);
  const unlockedCapitalAtYear = (index: number): number =>
    unlockedInflowsAtYear(index).reduce((sum, inflow) => sum + inflow.amountToday, 0);
  // The target line must step WITH the series. `retirementCapitalRequired` is already net of
  // the fund (the walk subtracts it, valued at retirement: amountToday × (1+r)^yearsToRetirement
  // whether it unlocks before or after the target age — see toRetirementWalkInflows), so before
  // the unlock the line is what the FREE capital must reach, and from the unlock on — when the
  // series includes the fund — it is the gross requirement. A flat net line beside a stepped
  // series showed the portfolio crossing the target while the Coast number was not reached
  // (caught while preparing the 2026-08-25 canvas). A fund unlocking after the target age is
  // never on the plot and never added.
  const baseRequirement = result.base.fireNumberAtRetirement;
  const fundValueAtRetirement = (index: number): number =>
    unlockedInflowsAtYear(index).reduce(
      (sum, inflow) => sum + inflow.amountToday * Math.pow(1 + baseRealReturn / 100, maxYears),
      0
    );
  const projectionData: CoastFIREProjectionPoint[] = Array.from(
    { length: maxYears + 1 },
    (_, index) => ({
      yearOffset: index,
      calendarYear: currentYear + index,
      age: currentAge + index,
      bearPortfolioValue: growValueByRealReturn(currentNetWorth + unlockedCapitalAtYear(index), bearRealReturn, index),
      basePortfolioValue: growValueByRealReturn(currentNetWorth + unlockedCapitalAtYear(index), baseRealReturn, index),
      bullPortfolioValue: growValueByRealReturn(currentNetWorth + unlockedCapitalAtYear(index), bullRealReturn, index),
      fireNumberTarget: baseRequirement + fundValueAtRetirement(index),
    })
  );

  return {
    currentAge,
    retirementAge,
    annualExpenses,
    withdrawalRate,
    currentNetWorth,
    scenarios: result,
    projectionData,
  };
}

/**
 * Project portfolio growth under three market scenarios (Bear/Base/Bull).
 *
 * Each scenario applies its own growth rate and inflation rate yearly.
 * Expenses grow with each scenario's inflation, making the FIRE Number
 * a moving target. Annual savings are added nominally (not inflation-adjusted)
 * as a conservative assumption.
 *
 * Algorithm per year per scenario:
 *   1. Apply growth:    portfolio *= (1 + growthRate)
 *   2. Add savings:     portfolio += annualSavings
 *   3. Inflate expenses: expenses *= (1 + inflationRate)
 *   4. FIRE Number:     expenses / (withdrawalRate / 100)
 *   5. Check:           portfolio >= FIRE Number → FIRE reached
 *
 * All 3 scenarios' FIRE Numbers are tracked and displayed in chart/table.
 * Savings stop for a scenario once it reaches FIRE (retirement = no more income).
 * `*YearsToFIRE` is 0 when the starting portfolio already clears the target: the walk tests
 * year 0 before stepping, so «reached today» never reads as «in one year».
 *
 * `pensionBridge`: the locked pension fund is a SEPARATE compartment that compounds at
 * each scenario's growth rate and merges into the portfolio at the unlock year (a visible step
 * in the series). Before the unlock, the FIRE-reached check uses the bridge requirement
 * (calculateFireBridgeNumber on that year's inflated expenses and compartment value); from the
 * unlock year on, the standard check on the merged portfolio. `initialNetWorth` must then be
 * the FREE capital, fund already subtracted. Absent → behaviour identical to before.
 */
export interface FireProjectionPensionBridge {
  valueToday: number;
  yearsToUnlock: number;
}

/**
 * What makes a FIRE number honest (2026-09-24): the state pensions the Coast tab already saves,
 * placed by the user's age, and the tax the withdrawals will pay. Both are optional and both are
 * DECLARED when absent — no age places no pension, no cost basis estimates no tax — never
 * silently assumed (The Narrative Honesty Rule).
 */
export interface FireHonestInputs {
  /** The user's age today; without it the pensions cannot be dated and are left out, said so. */
  userAge?: number;
  /** As saved in Coast FIRE › Ipotesi (gross monthly, months per year, start date or age). */
  pensions: CoastFirePensionInput[];
  taxBrackets: CoastFireTaxBracket[];
  /** Today's basis and rate of the portfolio the plan withdraws from; absent = tax not modelled. */
  withdrawalTax?: { basisToday: number; rate: number };
  /** The reference date the pensions are placed from. */
  now: Date;
}

export interface FireRequirementInput {
  /** The expenses of the year the requirement is read at, in that year's euro. */
  annualExpenses: number;
  withdrawalRate: number;
  scenario: FIREScenarioParams;
  /** Years from today the requirement is read at (0 = today). */
  yearsElapsed: number;
  honest?: FireHonestInputs;
  /** The locked fund at that year: its value and the years still to its unlock (≤ 0 = merged). */
  bridge?: { compartmentValue: number; yearsToUnlock: number };
  /** The share of the portfolio that is unrealised gain at that year (0..1); read only with `honest.withdrawalTax`. */
  gainShare?: number;
}

export interface FireRequirement {
  /** The capital the portfolio must hold at that year. */
  requirement: number;
  /** Expenses ÷ SWR, with nothing else in: the figure the caption compares against. */
  standardRequirement: number;
  /** The net state pension at steady state, in that year's euro (0 when none is considered). */
  pensionNetAnnual: number;
  /** The gross-up the portfolio-funded need carries (1 without tax). */
  taxMultiplier: number;
  pensionsConsidered: boolean;
  /** The age the LATEST considered pension starts at; null when none is considered. */
  pensionLatestStartAge: number | null;
  pensionCount: number;
}

/**
 * THE ONE RULE of the FIRE requirement: what the free capital must hold at a given year so
 * that, retiring then, the expenses are covered — the pensions taken off from their start, the
 * tax on withdrawals added on what the portfolio funds, the locked fund arriving at its unlock.
 * It is the Coast walk (`buildCoastFIRERetirementNeeds`) run from that year as the retirement
 * day: with no pension considered and no fund it is expenses × gross-up ÷ SWR, and with the fund
 * alone it is `calculateFireBridgeNumber`'s figure — one formula, never a second one per case.
 */
export function resolveFireRequirement(input: FireRequirementInput): FireRequirement {
  const wrDecimal = input.withdrawalRate / 100;
  const standardRequirement = wrDecimal > 0 ? input.annualExpenses / wrDecimal : 0;
  const realReturn = input.scenario.growthRate - input.scenario.inflationRate;
  const tax = input.honest?.withdrawalTax;
  const taxMultiplier = tax ? resolveTaxMultiplier(input.gainShare ?? 0, tax.rate) : 1;
  const pensions = input.honest ? normalizeCoastFirePensions(input.honest.pensions) : [];
  const age = input.honest?.userAge;
  const pensionsConsidered = pensions.length > 0 && age !== undefined && Number.isFinite(age);

  const inflows: CapitalInflow[] = [];
  if (input.bridge && input.bridge.compartmentValue > 0 && input.bridge.yearsToUnlock > 0) {
    const yearsToUnlock = Math.round(input.bridge.yearsToUnlock);
    if (yearsToUnlock > 0) {
      inflows.push({ yearsFromRetirement: yearsToUnlock, amount: input.bridge.compartmentValue * Math.pow(1 + realReturn / 100, yearsToUnlock) });
    }
  }

  const bare = { standardRequirement, pensionNetAnnual: 0, taxMultiplier, pensionsConsidered, pensionLatestStartAge: null, pensionCount: 0 };
  if (wrDecimal <= 0) return { requirement: 0, ...bare };
  if (!pensionsConsidered && inflows.length === 0) return { requirement: standardRequirement * taxMultiplier, ...bare };

  const ageAtYear = pensionsConsidered ? (age as number) + input.yearsElapsed : 0;
  const dateAtYear = input.honest ? addYearsToDate(input.honest.now, input.yearsElapsed) : FIRE_BRIDGE_REFERENCE_DATE;
  const needs = buildCoastFIRERetirementNeeds(
    input.annualExpenses,
    input.withdrawalRate,
    ageAtYear,
    ageAtYear,
    realReturn,
    input.scenario.inflationRate,
    pensionsConsidered ? pensions : [],
    input.honest ? normalizeCoastFireTaxBrackets(input.honest.taxBrackets) : DEFAULT_COAST_FIRE_TAX_BRACKETS,
    dateAtYear,
    inflows,
    taxMultiplier
  );
  return {
    requirement: needs.retirementCapitalRequired,
    standardRequirement,
    pensionNetAnnual: pensionsConsidered ? needs.totalNetAnnualPensionAtSteadyState : 0,
    taxMultiplier,
    pensionsConsidered,
    // The walk reports the start as an age at the year read; back to today's age scale.
    pensionLatestStartAge: pensionsConsidered ? needs.latestPensionStartAge - input.yearsElapsed : null,
    pensionCount: pensionsConsidered ? pensions.length : 0,
  };
}

export function calculateFIREProjection(
  initialNetWorth: number,
  annualExpenses: number,
  annualSavings: number,
  withdrawalRate: number,
  scenarios: FIREProjectionScenarios,
  maxYears: number = 50,
  pensionBridge?: FireProjectionPensionBridge,
  // The pensions and the withdrawal tax (2026-09-24): absent → the walk of before, byte-identical.
  honest?: FireHonestInputs
): FIREProjectionResult {
  const wrDecimal = withdrawalRate / 100;
  const currentYear = getItalyYear();

  const yearlyData: FIREProjectionYearData[] = [];
  let bearYearsToFIRE: number | null = null;
  let baseYearsToFIRE: number | null = null;
  let bullYearsToFIRE: number | null = null;

  let bearNW = initialNetWorth;
  let baseNW = initialNetWorth;
  let bullNW = initialNetWorth;
  let bearExpenses = annualExpenses;
  let baseExpenses = annualExpenses;
  let bullExpenses = annualExpenses;

  const bridgeActive =
    pensionBridge !== undefined && pensionBridge.valueToday > 0 && pensionBridge.yearsToUnlock > 0;
  const unlockYear = bridgeActive ? Math.max(1, Math.round(pensionBridge.yearsToUnlock)) : 0;
  let bearPension = bridgeActive ? pensionBridge.valueToday : 0;
  let basePension = bridgeActive ? pensionBridge.valueToday : 0;
  let bullPension = bridgeActive ? pensionBridge.valueToday : 0;

  // The cost basis behind each scenario's portfolio, for the tax on withdrawals: today's basis,
  // plus every euro saved (a contribution is basis) and the fund when it merges. The value moves
  // with the market, the basis does not — that is the gain share the gross-up reads.
  const taxModelled = honest?.withdrawalTax !== undefined;
  const basisToday = honest?.withdrawalTax?.basisToday ?? 0;
  let bearBasis = basisToday;
  let baseBasis = basisToday;
  let bullBasis = basisToday;

  // ONE requirement per scenario per year (`resolveFireRequirement`): the bridge while the
  // unlock is ahead, the pensions from their start, the tax on what the portfolio funds.
  const requirementOf = (
    scenario: FIREScenarioParams,
    inflatedExpenses: number,
    compartmentValue: number,
    year: number,
    netWorth: number,
    basis: number
  ): number =>
    resolveFireRequirement({
      annualExpenses: inflatedExpenses,
      withdrawalRate,
      scenario,
      yearsElapsed: year,
      honest,
      bridge: bridgeActive && year < unlockYear ? { compartmentValue, yearsToUnlock: unlockYear - year } : undefined,
      gainShare: taxModelled ? resolveGainShare(netWorth, basis) : 0,
    }).requirement;

  // Year 0 is a year too: a portfolio already past its target today is FIRE NOW, not «in one
  // year». Until 2026-09-22 the walk tested the condition only from year 1, so the Scenari tile
  // printed «tra 1 anno» three times under a verdict that said «Sei già FIRE.». The test is the
  // same one the loop runs, on the starting values; a scenario reached here receives no savings
  // from year 1 on, like any other reached scenario.
  if (wrDecimal > 0) {
    if (initialNetWorth >= requirementOf(scenarios.bear, annualExpenses, bearPension, 0, initialNetWorth, bearBasis)) bearYearsToFIRE = 0;
    if (initialNetWorth >= requirementOf(scenarios.base, annualExpenses, basePension, 0, initialNetWorth, baseBasis)) baseYearsToFIRE = 0;
    if (initialNetWorth >= requirementOf(scenarios.bull, annualExpenses, bullPension, 0, initialNetWorth, bullBasis)) bullYearsToFIRE = 0;
  }

  for (let year = 1; year <= maxYears; year++) {
    bearNW *= (1 + scenarios.bear.growthRate / 100);
    baseNW *= (1 + scenarios.base.growthRate / 100);
    bullNW *= (1 + scenarios.bull.growthRate / 100);

    if (bridgeActive) {
      bearPension *= (1 + scenarios.bear.growthRate / 100);
      basePension *= (1 + scenarios.base.growthRate / 100);
      bullPension *= (1 + scenarios.bull.growthRate / 100);
      // The step: at the unlock year the compartment merges into the portfolio — as basis too.
      if (year === unlockYear) {
        bearNW += bearPension;
        baseNW += basePension;
        bullNW += bullPension;
        bearBasis += bearPension;
        baseBasis += basePension;
        bullBasis += bullPension;
      }
    }

    if (bearYearsToFIRE === null) {
      bearNW += annualSavings;
      bearBasis += annualSavings;
    }
    if (baseYearsToFIRE === null) {
      baseNW += annualSavings;
      baseBasis += annualSavings;
    }
    if (bullYearsToFIRE === null) {
      bullNW += annualSavings;
      bullBasis += annualSavings;
    }

    bearExpenses *= (1 + scenarios.bear.inflationRate / 100);
    baseExpenses *= (1 + scenarios.base.inflationRate / 100);
    bullExpenses *= (1 + scenarios.bull.inflationRate / 100);

    // The requirement of the year IS the FIRE number the row carries (the chart's dashed line):
    // until 2026-09-24 the row printed expenses ÷ SWR while the test ran on the bridge figure.
    const bearFireNumber = wrDecimal > 0 ? requirementOf(scenarios.bear, bearExpenses, bearPension, year, bearNW, bearBasis) : 0;
    const baseFireNumber = wrDecimal > 0 ? requirementOf(scenarios.base, baseExpenses, basePension, year, baseNW, baseBasis) : 0;
    const bullFireNumber = wrDecimal > 0 ? requirementOf(scenarios.bull, bullExpenses, bullPension, year, bullNW, bullBasis) : 0;

    const bearReached = wrDecimal > 0 && bearNW >= bearFireNumber;
    const baseReached = wrDecimal > 0 && baseNW >= baseFireNumber;
    const bullReached = wrDecimal > 0 && bullNW >= bullFireNumber;

    if (bearReached && bearYearsToFIRE === null) bearYearsToFIRE = year;
    if (baseReached && baseYearsToFIRE === null) baseYearsToFIRE = year;
    if (bullReached && bullYearsToFIRE === null) bullYearsToFIRE = year;

    yearlyData.push({
      year,
      calendarYear: currentYear + year,
      bearNetWorth: Math.round(bearNW),
      baseNetWorth: Math.round(baseNW),
      bullNetWorth: Math.round(bullNW),
      bearExpenses: Math.round(bearExpenses),
      baseExpenses: Math.round(baseExpenses),
      bullExpenses: Math.round(bullExpenses),
      bearFireNumber: Math.round(bearFireNumber),
      baseFireNumber: Math.round(baseFireNumber),
      bullFireNumber: Math.round(bullFireNumber),
      bearFireReached: bearReached,
      baseFireReached: baseReached,
      bullFireReached: bullReached,
    });

    if (bearYearsToFIRE !== null && baseYearsToFIRE !== null && bullYearsToFIRE !== null) {
      if (year >= Math.max(bearYearsToFIRE, baseYearsToFIRE, bullYearsToFIRE) + 5) break;
    }
  }

  return {
    yearlyData,
    bearYearsToFIRE,
    baseYearsToFIRE,
    bullYearsToFIRE,
    annualSavings,
    initialNetWorth,
    initialExpenses: annualExpenses,
    scenarios,
  };
}

/**
 * The FIRE targets the Ventaglio aims its paths at, year by year: today's requirement, then
 * the base scenario's requirement of every projected year — the SAME figures the walk tested
 * (`baseFireNumber` is the honest requirement since 2026-09-24: bridge, pensions and tax in).
 * Until then the fan aimed at expenses ÷ SWR while the verdict named the bridge number, and on
 * the owner's mirror that read «meno di metà dei percorsi entro il 2066» under «FIRE nel 2049».
 */
export function resolveFanFireTargets(todayRequirement: number, projection: FIREProjectionResult): number[] {
  return [todayRequirement, ...projection.yearlyData.map((row) => row.baseFireNumber)];
}

/**
 * What If › Sensibilità: the years to FIRE of the base scenario over a grid of expenses × savings.
 * Every cell is `calculateFIREProjection` with the page's OWN tail — horizon, locked fund, the
 * pensions and the tax on withdrawals — so the base cell is the verdict's figure. Until
 * 2026-10-16 the matrix took none of them and walked the plain model: on the census fixture its
 * base cell said «28 anni» under a verdict saying «FIRE nel 2059» (~33 years). The trailing
 * arguments mirror `calculateFIREProjection`'s; absent, the matrix of before, byte-identical.
 */
export function calculateFIRESensitivityMatrix(
  initialNetWorth: number,
  baselineAnnualExpenses: number,
  baselineAnnualSavings: number,
  withdrawalRate: number,
  scenarios: FIREProjectionScenarios,
  maxYears: number = 50,
  pensionBridge?: FireProjectionPensionBridge,
  honest?: FireHonestInputs
): FIRESensitivityMatrix {
  // ONE walk per cell, the same call the What If and the Calcolatore make (never a parallel formula).
  const yearsToFIREFor = (annualExpenses: number, annualSavings: number): number | null =>
    initialNetWorth > 0 && annualExpenses > 0 && withdrawalRate > 0
      ? calculateFIREProjection(
          initialNetWorth,
          annualExpenses,
          annualSavings,
          withdrawalRate,
          scenarios,
          maxYears,
          pensionBridge,
          honest
        ).baseYearsToFIRE
      : null;
  const baselineYearsToFIRE = yearsToFIREFor(baselineAnnualExpenses, baselineAnnualSavings);

  const columns = baselineAnnualSavings > 0
    ? SAVINGS_MULTIPLIERS.map((multiplier) => {
        const annualSavings = baselineAnnualSavings * multiplier;
        return {
          annualSavings,
          label: formatMonthMultiplier(multiplier),
          isBaseline: multiplier === 1,
        };
      })
    : SAVINGS_FALLBACK_VALUES.map((amount) => ({
        annualSavings: amount,
        label: formatSavingsColumnLabel(amount),
        isBaseline: amount === 0,
      }));

  const rows = EXPENSE_MULTIPLIERS.map((multiplier) => {
    const annualExpenses = baselineAnnualExpenses * multiplier;

    const cells = columns.map((column) => {
      const yearsToFIRE = yearsToFIREFor(annualExpenses, column.annualSavings);
      let relationToBaseline: FIRESensitivityCell['relationToBaseline'] = 'neutral';
      const isBaseline = multiplier === 1 && column.isBaseline;

      if (isBaseline) {
        relationToBaseline = 'baseline';
      } else if (baselineYearsToFIRE !== null && yearsToFIRE !== null) {
        if (yearsToFIRE < baselineYearsToFIRE) {
          relationToBaseline = 'better';
        } else if (yearsToFIRE > baselineYearsToFIRE) {
          relationToBaseline = 'worse';
        }
      }

      return {
        annualExpenses,
        annualSavings: column.annualSavings,
        yearsToFIRE,
        isBaseline,
        relationToBaseline,
      };
    });

    return {
      annualExpenses,
      multiplier,
      label: formatMonthMultiplier(multiplier),
      cells,
    };
  });

  return {
    columns,
    rows,
    baselineAnnualExpenses,
    baselineAnnualSavings,
    baselineYearsToFIRE,
  };
}

export function prepareRunwaySummaryLabel(monthLabel: string | null): string {
  if (!monthLabel) return 'Nessun dato storico';

  const [monthText, yearText] = monthLabel.split('/');
  const monthIndex = Number.parseInt(monthText, 10) - 1;
  const year = Number.parseInt(yearText, 10);

  if (!Number.isFinite(monthIndex) || monthIndex < 0 || monthIndex >= MONTH_NAMES.length || !Number.isFinite(year)) {
    return monthLabel;
  }

  return `${MONTH_NAMES[monthIndex]} ${year}`;
}
