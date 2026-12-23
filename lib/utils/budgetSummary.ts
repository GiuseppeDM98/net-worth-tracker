/**
 * Every number Cashflow › Budget prints, born here and nowhere else: the ceiling's standing
 * against the calendar, the income targets beside it, the annual budgets on their own axis
 * (year-to-date — a different horizon, named as such), the per-category rows, the trailing
 * months of total spending and the split of the alerts between «soglie superate» and
 * «sforamenti previsti». Pure and SDK-free; the projection rule is budgetUtils' (which is
 * the app's, spendingProjection.ts), so this module never extrapolates on its own.
 */

import type { Expense, ExpenseCategory } from '@/types/expenses';
import type { BudgetAlert, BudgetHistoryRecord, BudgetItem, BudgetKind, BudgetPace } from '@/types/budget';
import {
  buildSpendingForecast,
  budgetItemKey,
  budgetItemLabel,
  collectMonthSpending,
  findCrossingDay,
  forecastMonthlyItem,
  projectCrossingDay,
  splitYearActualForItem,
  getMonthlyTotalExpenses,
  getPeriodActual,
  resolveBudgetCalendar,
  resolveItemPace,
  sectionWeight,
  splitMonthlyTotalExpenses,
  yearElapsedPctAt,
  type BudgetCalendar,
} from '@/lib/utils/budgetUtils';
import { getItalyDate, getItalyMonth, getItalyYear } from '@/lib/utils/dateHelpers';
import { MONTH_NAMES_SHORT } from '@/lib/utils/period';
import { resolveMonthCeilings, type MonthCeiling } from '@/lib/utils/budgetHistory';
import { BUDGET_HISTORY_MONTHS } from '@/lib/utils/expenseWindows';
import { VERDICT_REST_SECTION } from '@/lib/utils/mobileSections';
import type { StripFigure } from '@/lib/utils/verdictStrip';

// ─── The phone composition: the ids and the strip (since 2026-10-12) ──────────

/**
 * The tiles of Budget below `desktop:`, in the DOM's order; `bud-` keeps them unique among the
 * five `forceMount` tabs. Which one is THE tile depends on the account: Tetto with a ceiling,
 * Categorie a rischio without one, Per categoria with no budget at all (`BudgetTab`).
 */
export const BUDGET_SECTION_IDS = {
  tetto: 'bud-tetto',
  rischio: 'bud-rischio',
  avvisi: 'bud-avvisi',
  annuali: 'bud-annuali',
  categorie: 'bud-categorie',
} as const;

export type BudgetSectionId = (typeof BUDGET_SECTION_IDS)[keyof typeof BUDGET_SECTION_IDS];

/** The verdict's «Il perché» of this tab: the whole sentence when the strip or its length sends it there, or the invitation to set a ceiling. */
export const BUDGET_REST_ID = 'bud-perche';

/** The three KPI blocks of `TettoTile` a strip cell can lift; «Al giorno» is never lifted. */
export type TettoLiftedBlock = 'fine-mese' | 'restano' | 'oltre';

/**
 * The two cells under the title on a phone, both KPIs of the Tetto lifted whole (label, value and
 * caption: what «tolte le spese in calendario» said is in the verdict's sentence, or in its binding
 * line when the sentence waits behind «Il perché»). «Fine mese» is the projection (`~`, red once it lands over the ceiling,
 * «dal quarto giorno» while there is no pace) and opens Categorie a rischio; beside it, under the
 * ceiling, «Restano» opens Per categoria. Over the ceiling the second cell is The Risk-vs-Fact Rule
 * in the strip: «Oltre» when the booked rows crossed it (`crossedOn` today or
 * before) opens Avvisi, where the fact is listed; «Supererai» when only the calendar crosses it
 * (`crossedOn` after today) opens the verdict, whose first words say the day («Lo superi il 28
 * con le spese già in calendario»): it opens «Il perché» when the sentence waits there, and puts the
 * focus on the verdict either way — the owner's call of 2026-10-12: a first draft sent it to
 * Categorie a rischio, where «Fine mese» already goes, and `validateStrip` refuses two cells on
 * one row. `[]` without a ceiling: the strip has nothing to lift.
 */
export function selectBudgetStrip(ceiling: CeilingSummary | null): StripFigure[] {
  if (!ceiling) return [];
  const lift = (block: TettoLiftedBlock) => ({ section: BUDGET_SECTION_IDS.tetto, block });
  const projectionOver = ceiling.projection !== null && Math.round(ceiling.projection) > ceiling.ceiling;
  const fineMese: StripFigure = {
    label: 'Fine mese',
    value: ceiling.projection,
    format: 'approx-currency',
    ...(projectionOver ? { tone: 'negative' as const } : {}),
    opens: BUDGET_SECTION_IDS.rischio,
    lifts: lift('fine-mese'),
    ...(ceiling.projection === null ? { reason: 'dal quarto giorno' } : {}),
  };
  if (!ceiling.exceeded) {
    return [fineMese, { label: 'Restano', value: ceiling.remaining, format: 'currency', opens: BUDGET_SECTION_IDS.categorie, lifts: lift('restano') }];
  }
  const crossedByCalendar = ceiling.crossedOn !== null && ceiling.crossedOn > ceiling.calendar.dayOfMonth;
  return [
    fineMese,
    crossedByCalendar
      ? { label: 'Supererai', value: ceiling.overBy, format: 'currency', tone: 'negative', opens: VERDICT_REST_SECTION, lifts: lift('oltre') }
      : { label: 'Oltre', value: ceiling.overBy, format: 'currency', tone: 'negative', opens: BUDGET_SECTION_IDS.avvisi, lifts: lift('oltre') },
  ];
}

// ─── The ceiling ──────────────────────────────────────────────────────────────

export interface CeilingSummary {
  ceiling: number;
  /**
   * Everything booked in the month, scheduled rows included — what the ratios (`usedPct`,
   * `remaining`, `exceeded`) read. Never printed as «speso»: the words and the hero say
   * `spentToDate`, and name `scheduled` as its own clause (The Scheduled-Is-Not-Spent Rule).
   */
  spent: number;
  /** Booked up to today — the only figure «hai speso» may stand for. */
  spentToDate: number;
  /** Dated after today, inside the month: an instalment, a recurring charge — declared, not spent. */
  scheduled: number;
  /** spent / ceiling, 0-100 (can exceed 100). */
  usedPct: number;
  /** spentToDate / ceiling, 0-100 — the share the reading compares with the calendar. */
  spentToDatePct: number;
  /** dayOfMonth / daysInMonth, 0-100 — where the calendar stands today. */
  calendarPct: number;
  calendar: BudgetCalendar;
  /** Month-end total at the current pace; null in the first days of the month. */
  projection: number | null;
  /** max(0, ceiling − spent). */
  remaining: number;
  /** The remaining spread over the days left; null once the month has no day left. */
  dailyAllowance: number | null;
  exceeded: boolean;
  /** max(0, spent − ceiling). */
  overBy: number;
  /** Day of the month the running total went past the ceiling (scheduled rows included — a day after today reads «supererai»); null while under. */
  crossedOn: number | null;
  /** Day the pace crosses a ceiling still holding, before the month ends; null when it holds, is already over, or there is no pace yet. */
  projectedCrossingDay: number | null;
  /** What is actually spent per day so far (spentToDate / dayOfMonth). */
  dailyPace: number;
  /** What the ceiling allows per day over the whole month (ceiling / daysInMonth). */
  sustainablePace: number;
}

/**
 * The overall ceiling against ALL of the month's spending (never only the budgeted
 * categories), read against the calendar. Null without a ceiling: the tile has nothing to
 * measure against, and a tile with nothing to say is not rendered.
 */
export function summarizeCeiling(ceiling: number | undefined, expenses: Expense[], now: Date): CeilingSummary | null {
  if (!ceiling || ceiling <= 0) return null;
  const calendar = resolveBudgetCalendar(now);
  const split = splitMonthlyTotalExpenses(expenses, getItalyYear(now), getItalyMonth(now), now);
  const forecast = buildSpendingForecast(split, ceiling, now);
  const remaining = Math.max(0, ceiling - forecast.spentSoFar);
  const year = getItalyYear(now);
  const month = getItalyMonth(now);
  const rows = collectMonthSpending(expenses, year, month);
  const exceeded = forecast.spentSoFar > ceiling;
  const scheduledRows = rows.filter((row) => row.day > calendar.dayOfMonth);
  return {
    ceiling,
    spent: forecast.spentSoFar,
    spentToDate: split.spentToDate,
    scheduled: split.scheduled,
    usedPct: (forecast.spentSoFar / ceiling) * 100,
    spentToDatePct: (split.spentToDate / ceiling) * 100,
    calendarPct: (calendar.dayOfMonth / calendar.daysInMonth) * 100,
    calendar,
    projection: calendar.canForecast ? forecast.projectedTotal : null,
    remaining,
    dailyAllowance: calendar.daysLeft > 0 ? forecast.dailyAllowance : null,
    exceeded,
    overBy: Math.max(0, forecast.spentSoFar - ceiling),
    crossedOn: exceeded ? findCrossingDay(rows, ceiling) : null,
    projectedCrossingDay: exceeded ? null : projectCrossingDay(split.spentToDate, scheduledRows, ceiling, calendar),
    dailyPace: calendar.dayOfMonth > 0 ? split.spentToDate / calendar.dayOfMonth : 0,
    sustainablePace: ceiling / calendar.daysInMonth,
  };
}

// ─── Income targets ───────────────────────────────────────────────────────────

export interface IncomeTargetSummary {
  /** Sum of the monthly income targets. */
  expected: number;
  /** The income those targets matched this month — untargeted income stays out. */
  registered: number;
  count: number;
}

/** The month's income targets against what they matched; null without monthly targets. */
export function summarizeIncomeTargets(items: BudgetItem[], expenses: Expense[], now: Date): IncomeTargetSummary | null {
  const targets = items.filter((item) => item.kind === 'income' && item.period === 'monthly' && item.amount > 0);
  if (targets.length === 0) return null;
  let expected = 0;
  let registered = 0;
  for (const target of targets) {
    expected += target.amount;
    registered += getPeriodActual(target, expenses, now);
  }
  return { expected, registered, count: targets.length };
}

// ─── Annual budgets ───────────────────────────────────────────────────────────

export interface AnnualBudgetRow {
  item: BudgetItem;
  key: string;
  label: string;
  budget: number;
  /**
   * Booked from January up to today — the figure the row's alert prints (`evaluateBudgetAlerts`):
   * one budget, one «da gennaio» figure on the page (2026-11-27; until then the row summed the
   * whole year, the rows still to come included, and the two tiles disagreed by them).
   */
  spent: number;
  /** The year's rows dated after today: their own clause, never in `spent` (The Scheduled-Is-Not-Spent Rule). */
  scheduled: number;
  /** `spent` / budget, 0-100. */
  usedPct: number;
  remaining: number;
  /** Used share above the year's elapsed share. */
  ahead: boolean;
  exceeded: boolean;
}

export interface AnnualBudgetSummary {
  rows: AnnualBudgetRow[];
  year: number;
  /** Day of year / days in year, 0-100. */
  yearElapsedPct: number;
  /** Calendar months after the current one. */
  monthsLeft: number;
  aheadCount: number;
}

/**
 * The annual spending budgets on their own axis: year-to-date against the year elapsed.
 * Income targets are out (annual income is not a spending budget), monthly items are the
 * other tiles'. Order follows the user's, like the category rows.
 */
export function summarizeAnnualBudgets(items: BudgetItem[], expenses: Expense[], now: Date): AnnualBudgetSummary {
  const italy = getItalyDate(now);
  const year = italy.getFullYear();
  const yearElapsedPct = yearElapsedPctAt(now);
  const rows = items
    .filter((item) => item.kind === 'expense' && item.period === 'annual' && item.amount > 0)
    .sort((a, b) => a.order - b.order)
    .map((item): AnnualBudgetRow => {
      const { spentToDate: spent, scheduled } = splitYearActualForItem(item, expenses, year, now);
      const usedPct = (spent / item.amount) * 100;
      return {
        item,
        key: budgetItemKey(item),
        label: budgetItemLabel(item),
        budget: item.amount,
        spent,
        scheduled,
        usedPct,
        remaining: Math.max(0, item.amount - spent),
        ahead: usedPct > yearElapsedPct,
        exceeded: spent > item.amount,
      };
    });
  return {
    rows,
    year,
    yearElapsedPct,
    monthsLeft: 12 - (italy.getMonth() + 1),
    aheadCount: rows.filter((row) => row.ahead).length,
  };
}

// ─── Per-category rows ────────────────────────────────────────────────────────

export interface CategoryBudgetRow {
  item: BudgetItem;
  key: string;
  label: string;
  kind: BudgetKind;
  budget: number;
  /**
   * Booked in the month up to today — the figure the row's alert prints (2026-11-27, the monthly
   * twin of `AnnualBudgetRow.spent`); for an income target, what was received.
   */
  spent: number;
  /** The month's rows dated after today: in `projection`, never in `spent`. */
  scheduled: number;
  /** `spent` / budget, 0-100. */
  usedPct: number;
  /** Month-end figure; null for an income target, with nothing spent, or before the 4th. */
  projection: number | null;
  pace: BudgetPace;
}

export interface CategoryBudgetRows {
  /** Monthly spending budgets, fixed → variable → debt, then the user's order. */
  expense: CategoryBudgetRow[];
  /** Monthly income targets. */
  income: CategoryBudgetRow[];
}

/**
 * The monthly rows of «Per categoria» — every scope, subcategory slices included, because
 * the list is the inventory of what the user set. Annual items belong to their own tile.
 */
export function buildCategoryRows(items: BudgetItem[], categories: ExpenseCategory[], expenses: Expense[], now: Date): CategoryBudgetRows {
  const { canForecast } = resolveBudgetCalendar(now);
  const monthly = items
    .filter((item) => item.period === 'monthly')
    .sort((a, b) => {
      if (a.kind !== b.kind) return a.kind === 'expense' ? -1 : 1;
      const section = sectionWeight(a, categories) - sectionWeight(b, categories);
      return section !== 0 ? section : a.order - b.order;
    })
    .map((item): CategoryBudgetRow => {
      const forecast = forecastMonthlyItem(item, expenses, now, categories);
      const isIncome = item.kind === 'income';
      return {
        item,
        key: budgetItemKey(item),
        label: budgetItemLabel(item),
        kind: item.kind,
        budget: item.amount,
        spent: forecast.spentToDate,
        scheduled: forecast.scheduled,
        usedPct: item.amount > 0 ? (forecast.spentToDate / item.amount) * 100 : 0,
        projection: !isIncome && canForecast && forecast.spentSoFar > 0 ? forecast.projectedTotal : null,
        pace: isIncome ? 'variable' : resolveItemPace(item, categories),
      };
    });
  return {
    expense: monthly.filter((row) => row.kind === 'expense'),
    income: monthly.filter((row) => row.kind === 'income'),
  };
}

// ─── Trailing months ──────────────────────────────────────────────────────────

export interface SpendingHistoryMonth {
  key: string;
  label: string;
  total: number;
  /** The running month: drawn, never ranked. */
  ongoing: boolean;
  /** The ceiling this month reads against — its own when recorded, today's otherwise; null with none. */
  ceiling: number | null;
  ceilingSource: MonthCeiling['source'];
}

export interface SpendingHistory {
  months: SpendingHistoryMonth[];
  /** Closed months in the window. */
  closedCount: number;
  /** Closed months whose total is over THEIR ceiling; null when no closed month has one. */
  overCount: number | null;
  /** Closed months that read against their own recorded ceiling. */
  recordedCount: number;
  /** Label of the first closed month with a record («Giu»); null when none has one. */
  recordedFrom: string | null;
  /** Average of the closed months; null when there is none. */
  average: number | null;
}

/**
 * The 'YYYY-MM' keys of the trailing `count` months ending with the month of `now`, oldest first.
 * The default count is the one `budgetWindow` reads the expenses for (lib/utils/expenseWindows.ts):
 * a longer history here needs a wider window there.
 */
export function trailingMonthKeys(now: Date, count = BUDGET_HISTORY_MONTHS): string[] {
  const year = getItalyYear(now);
  const month = getItalyMonth(now);
  const keys: string[] = [];
  for (let offset = count - 1; offset >= 0; offset--) {
    const index = (month - 1 - offset + 12 * count) % 12;
    const y = year + Math.floor((month - 1 - offset) / 12);
    keys.push(`${y}-${String(index + 1).padStart(2, '0')}`);
  }
  return keys;
}

/**
 * Total spending of the trailing `count` months, the running month last, each read against
 * ITS ceiling: the month's own recorded one when the cron captured it, today's otherwise
 * (`resolveMonthCeilings`) — and the source travels with the month so the caption can say
 * which. Without records every month reads against today's, as before the history existed.
 */
export function buildSpendingHistory(
  expenses: Expense[],
  now: Date,
  ceiling: number | null,
  count = BUDGET_HISTORY_MONTHS,
  records: BudgetHistoryRecord[] = [],
): SpendingHistory {
  const keys = trailingMonthKeys(now, count);
  const runningKey = keys[keys.length - 1];
  const ceilings = resolveMonthCeilings(records, keys, runningKey, ceiling);
  const months: SpendingHistoryMonth[] = keys.map((key, i) => {
    const [y, m] = key.split('-').map(Number);
    const monthCeiling = ceilings.get(key) ?? { ceiling: null, source: 'current' as const };
    return {
      key,
      label: MONTH_NAMES_SHORT[m - 1],
      total: getMonthlyTotalExpenses(expenses, y, m),
      ongoing: i === keys.length - 1,
      ceiling: monthCeiling.ceiling,
      ceilingSource: monthCeiling.source,
    };
  });
  const closed = months.filter((m) => !m.ongoing);
  const withCeiling = closed.filter((m) => m.ceiling !== null);
  const recorded = closed.filter((m) => m.ceilingSource === 'recorded');
  return {
    months,
    closedCount: closed.length,
    overCount: withCeiling.length > 0 ? withCeiling.filter((m) => m.total > m.ceiling!).length : null,
    recordedCount: recorded.length,
    recordedFrom: recorded[0]?.label ?? null,
    average: closed.length > 0 ? closed.reduce((sum, m) => sum + m.total, 0) / closed.length : null,
  };
}

// ─── Alerts ───────────────────────────────────────────────────────────────────

export interface AlertsSummary {
  /** Alerts whose threshold was actually crossed on spend — the Avvisi tile's rows. */
  rows: BudgetAlert[];
  /** Forecast-only alerts: their place is «Categorie a rischio», the footer counts them. */
  forecastOnlyCount: number;
}

/** Splits the evaluator's alerts so that no row appears in two tiles. */
export function summarizeAlerts(alerts: BudgetAlert[]): AlertsSummary {
  return {
    rows: alerts.filter((alert) => alert.thresholdCrossed),
    forecastOnlyCount: alerts.filter((alert) => !alert.thresholdCrossed).length,
  };
}

