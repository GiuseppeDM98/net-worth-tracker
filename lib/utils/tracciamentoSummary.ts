/**
 * Every derived number of Cashflow › Tracciamento that is not a raw expense row: the period
 * totals, the delta against the previous period, the anchored month series behind the two
 * charts, the savings history, the category ranking with its residual and the movements
 * count. `cashflowNarrative.ts` turns these into words; the components only render them.
 *
 * Design: pure and Firebase-free (only `types/expenses`, the date helpers and the grouping
 * rule), so the whole layer is unit-tested without a mock. Two rules hold everywhere:
 *   - classification is by `type`, never by the sign of `amount` (a refund is still spending);
 *   - `transfer` rows are net-zero between two accounts — never income, never spending,
 *     still a movement in the inventory.
 * Month bucketing uses the Italian calendar (`getItalyYear`/`getItalyMonth`), like
 * `cashflowTimeSeries.ts`; the period slice uses `periodToRange`, like the filter toolbar.
 */

import type { Expense, ExpenseType } from '@/types/expenses';
import { EXPENSE_TYPE_LABELS } from '@/types/expenses';
import { type Period, periodToRange, MONTH_NAMES_SHORT } from '@/lib/utils/period';
import { endOfMonthBound, getItalyDate, getItalyDateIso, getItalyMonth, getItalyMonthYear, getItalyYear, isItalyDayAfter, toDate } from '@/lib/utils/dateHelpers';
import { getExpenseDate } from '@/lib/utils/expenseHelpers';
import { getCategoryKey, getCategoryName, resolveDisplayLabels } from '@/lib/utils/expenseGrouping';
import type { StripFigure } from '@/lib/utils/verdictStrip';
import { hasNoFlow, isIncomeBelowZero, meaningfulSavingsRate, readSavings, weightedSavingsRate, type SavingsReading } from '@/lib/utils/savingsRate';

// ─── The phone composition: the ids and the strip (since 2026-10-12) ──────────

/**
 * THE tile and the rows of Tracciamento below `desktop:`, in the DOM's order (The First-Screen
 * Rule). The `trk-` prefix keeps every id unique in `main`: the five Cashflow tabs stay
 * mounted together (`forceMount`), so a bare `movimenti` would exist twice. The DOM ids are not
 * narrative, so they live here and not in `cashflowNarrative.ts` (the Panoramica's precedent,
 * `overviewSummary.ts`).
 */
export const TRACKING_SECTION_IDS = {
  periodo: 'trk-periodo',
  spese: 'trk-spese',
  entrate: 'trk-entrate',
  risparmio: 'trk-risparmio',
  movimenti: 'trk-movimenti',
} as const;

/** The verdict's «Il perché» of this tab: the visit's state, held by `useMobileSections` (`restId`), never in its memory. */
export const TRACKING_REST_ID = 'trk-perche';

/** The block of `CashflowPeriodoTile` the strip lifts: the trio's three values, never its rate or deltas. */
export const TRACKING_TRIO_BLOCK = 'trio';

/** Rows the Movimenti feed reveals per «Carica altri». */
export const FEED_PAGE_SIZE = 20;

/**
 * The feed's next window after «Carica altri»: one page past what is SHOWN, never past what is
 * stored. The two differ after a save from the «+»: the feed widens its window in the render to
 * reach the saved row (`TransactionFeed.focusRowId`), so the row at index 50 shows 51 rows while
 * the stored window is still 20 — and a page counted from the stored window (20 + 20) took rows
 * away (51 → 40; seen red on 2026-10-12, in the spec's retirement). The feed hands over what it
 * shows, the tab keeps the larger of the two.
 */
export function growFeedWindow({ stored, shown, page = FEED_PAGE_SIZE }: { stored: number; shown: number; page?: number }): number {
  return Math.max(stored, shown) + page;
}

/**
 * The three figures under the title on a phone — the trio of THE tile, lifted whole (the
 * PERIOD's totals, calendar included, which is why the page passes `describeTrackingScope` as
 * the verdict's `scope`): Entrate opens the income categories, Spese the spending ones, Risparmio
 * the savings history. Each prints EXACTLY what `CashflowKpiTrio` prints (`__tests__/
 * tracciamentoSummary.test.ts` holds the identity): the compact euro, `text-positive` on an income
 * above zero, `text-destructive` on spending above zero, the «−» of the trio on a negative net and
 * no colour on it. Nothing in, nothing out: `[]` with income and spending at zero (the verdict
 * then says «Nessun movimento registrato.» whole).
 */
export function selectTracciamentoStrip({ totals }: { totals: PeriodCashflowTotals }): StripFigure[] {
  if (hasNoFlow(totals.income, totals.expenses)) return [];
  const lifts = { section: TRACKING_SECTION_IDS.periodo, block: TRACKING_TRIO_BLOCK };
  return [
    {
      label: 'Entrate',
      value: totals.income,
      format: 'currency',
      ...(totals.income > 0 ? { tone: 'positive' as const } : isIncomeBelowZero(totals.income) ? { tone: 'negative' as const } : {}),
      opens: TRACKING_SECTION_IDS.entrate,
      lifts,
    },
    {
      label: 'Spese',
      value: totals.expenses,
      format: 'currency',
      ...(totals.expenses > 0 ? { tone: 'negative' as const } : {}),
      opens: TRACKING_SECTION_IDS.spese,
      lifts,
    },
    { label: 'Risparmio', value: totals.net, format: 'currency', opens: TRACKING_SECTION_IDS.risparmio, lifts },
  ];
}

// ─── Period totals ────────────────────────────────────────────────────────────

export interface PeriodCashflowTotals {
  /** Income signed (below zero: more given back than received), spending a magnitude; net = income − expenses. */
  income: number;
  expenses: number;
  net: number;
  /**
   * (income − expenses) / income, in percent; null when it is not a rate (`meaningfulSavingsRate`:
   * no income, or a deficit beyond the floor). Not a test for «no income»: read `income` for that.
   */
  savingsRate: number | null;
  /** income / expenses; null without spending or without income. The second number of the pair, kept on purpose. */
  coverageRatio: number | null;
  /** Transfers in the period: never a flow, still movements — the verdict must not deny them. */
  transferCount: number;
}

function isSpending(expense: Expense): boolean {
  return expense.type !== 'income' && expense.type !== 'transfer';
}

/** The derived half of the totals — net, rate, coverage — from the two sums and the transfer count. */
function buildTotals(income: number, spending: number, transferCount: number): PeriodCashflowTotals {
  return {
    income,
    expenses: spending,
    net: income - spending,
    savingsRate: meaningfulSavingsRate(income, spending),
    // A ratio with a zero numerator says nothing the "nessuna entrata" verdict has not.
    coverageRatio: spending > 0 && income > 0 ? income / spending : null,
    transferCount,
  };
}

/** Totals of a list of rows, classified by type. Amount signs are ignored on purpose. */
export function summarizePeriodCashflow(expenses: Expense[]): PeriodCashflowTotals {
  let income = 0;
  let spending = 0;
  let transferCount = 0;
  for (const expense of expenses) {
    if (expense.type === 'transfer') {
      transferCount++;
    } else if (expense.type === 'income') {
      // A negative income row is a reversal of income, not spending.
      income += expense.amount;
    } else if (isSpending(expense)) {
      // Spending is a magnitude (the convention of calculateTotalExpenses): a positive
      // spending row never turns into income.
      spending += Math.abs(expense.amount);
    }
  }
  return buildTotals(income, spending, transferCount);
}

/**
 * The totals of what has ALREADY happened: the period's totals minus its scheduled slice.
 *
 * The period's figures include the calendar by the owner's decision (`filterExpensesByPeriod`),
 * and the verdict judges this part, not them — on the 14th, a salary dated the 15th is not yet a
 * reason to say the month is going well (2026-09-14). Same input as the totals, so the two can
 * never disagree on what is «già in calendario».
 */
export function settleTotals(totals: PeriodCashflowTotals, scheduled: ScheduledSlice): PeriodCashflowTotals {
  return buildTotals(totals.income - scheduled.income, totals.expenses - scheduled.expenses, totals.transferCount);
}

function sliceBetween(expenses: Expense[], from: Date, to: Date): Expense[] {
  return expenses.filter((expense) => {
    const date = getExpenseDate(expense.date);
    return date >= from && date <= to;
  });
}

/**
 * The rows of the period, both ends inclusive — the calendar's bounds, nothing narrower.
 * «Il 2026» is January → December even in August: recurring series and instalments are
 * materialised as real future-dated rows, and the page shows them rather than hiding them.
 *
 * What is not spent yet is never passed off as spent: `summarizeScheduled` counts it and
 * every sentence built on these totals names it as a PART of them («Nel totale ci sono ancora
 * 1850 € di spese già in calendario»), while the list marks each such row. Two windows that must
 * NOT follow this rule and stay anchored to today: `previousPeriod` (a comparison needs two
 * comparable windows) and `resolveAnchorMonth` (the trailing savings history is history, not
 * the period).
 */
export function filterExpensesByPeriod(expenses: Expense[], period: Period): Expense[] {
  const range = periodToRange(period);
  return sliceBetween(expenses, range.from, range.to);
}

/**
 * A row the period counts but that has not happened yet — an instalment, a recurring occurrence.
 *
 * The comparison is by Italian calendar DAY, not by instant: a row dated today is never scheduled,
 * whatever hour it carries. See `isItalyDayAfter` for why an instant comparison marks a spesa
 * recorded an hour ago as «in calendario».
 */
export function isScheduledRow(expense: Expense, now: Date): boolean {
  return isItalyDayAfter(getExpenseDate(expense.date), now);
}

/** `isScheduledRow` with the right-hand side hoisted, for loops over many rows. */
function isScheduledAfterDay(expense: Expense, todayIso: string): boolean {
  return getItalyDateIso(getExpenseDate(expense.date)) > todayIso;
}

export interface ScheduledSlice {
  /** Rows dated after today, across every type. */
  count: number;
  /** Spending not yet spent, as a magnitude. */
  expenses: number;
  /** Income not yet received. */
  income: number;
  /** The last month the period still has ahead of it; null when nothing is scheduled. */
  throughMonth: number | null;
}

/**
 * The part of a period that has not happened yet. The totals above it include this; this is
 * the number that lets every sentence say so, instead of letting a forecast read as a fact.
 */
export function summarizeScheduled(expenses: Expense[], now: Date): ScheduledSlice {
  let count = 0;
  let spending = 0;
  let income = 0;
  let throughMonth: number | null = null;
  const todayIso = getItalyDateIso(now);
  for (const expense of expenses) {
    if (!isScheduledAfterDay(expense, todayIso)) continue;
    count++;
    if (expense.type === 'income') income += expense.amount;
    else if (isSpending(expense)) spending += Math.abs(expense.amount);
    const month = getItalyMonth(getExpenseDate(expense.date));
    if (throughMonth === null || month > throughMonth) throughMonth = month;
  }
  return { count, expenses: spending, income, throughMonth };
}

/**
 * Spending already booked up to `now` versus spending dated after it (instalments and
 * recurring rows of the rest of the month): the projection extrapolates only the former and
 * adds the latter as it is — a row due on the 27th is neither "spent" on the 22nd nor to be
 * scaled by 31/22.
 *
 * The split is by DAY, like `isScheduledRow`: today belongs to what is already booked, because
 * today is one of the days the pace divides by.
 */
export function splitSpendingAtDate(expenses: Expense[], now: Date): { spentToDate: number; scheduled: number } {
  let spentToDate = 0;
  let scheduled = 0;
  const todayIso = getItalyDateIso(now);
  for (const expense of expenses) {
    if (!isSpending(expense)) continue;
    if (isScheduledAfterDay(expense, todayIso)) scheduled += Math.abs(expense.amount);
    else spentToDate += Math.abs(expense.amount);
  }
  return { spentToDate, scheduled };
}

/** A year period that is still running — it reaches past today. */
export function isYearToDate(period: Period, now: Date): boolean {
  return period.kind === 'year' && period.year === getItalyMonthYear(now).year;
}

/** Where a month period stands against today's Italian calendar month. */
function relateMonthToToday(period: Extract<Period, { kind: 'month' }>, now: Date): 'past' | 'current' | 'future' {
  const today = getItalyMonthYear(now);
  if (period.year === today.year && period.month === today.month) return 'current';
  return period.year > today.year || (period.year === today.year && period.month > today.month) ? 'future' : 'past';
}

/**
 * The window of the CURRENT period that its predecessor can honestly be compared with: the
 * period itself for a closed one; for a year still running, January → the end of today's
 * month; for the month in progress, the 1st → today. The period's own totals span the whole
 * calendar unit; a delta may not, because the other side has nothing to match the days not yet
 * lived against — twelve months against eight, or a whole August against fourteen days of
 * September, is a change by construction. The month case was left out until 2026-09-14, and the
 * default view printed «in calo del 59,8% su agosto» on the 14th of the month.
 *
 * Null when there is nothing to compare: a custom range (no honest predecessor) and a period
 * that has not started (nothing lived on this side yet).
 */
export function currentComparisonWindow(period: Period, now: Date): Period | null {
  if (period.kind === 'custom') return null;
  // A ytd period already stops at today's month: it IS its own comparable window.
  if (period.kind === 'ytd') return period;
  if (period.kind === 'year' && isYearToDate(period, now)) {
    const anchor = resolveAnchorMonth(period, now);
    return { kind: 'custom', from: new Date(period.year, 0, 1), to: endOfMonthBound(period.year, anchor.month) };
  }
  if (period.kind === 'month') {
    const relation = relateMonthToToday(period, now);
    if (relation === 'future') return null;
    if (relation === 'current') {
      const today = getItalyDate(now);
      return { kind: 'custom', from: new Date(period.year, period.month - 1, 1), to: new Date(period.year, period.month - 1, today.getDate()) };
    }
  }
  return period;
}

/**
 * The other side of the delta: `previousPeriod`, except for the month in progress, where it is
 * the same days of the previous month (the 1st → the 14th of August against the 1st → the 14th
 * of September; a day the previous month does not have — the 31st — clamps to its last day, and
 * the label says which days were compared). Kept apart from `previousPeriod` because the
 * projection still reads LAST MONTH WHOLE («Ad agosto 4854 €»): a reference for where the month
 * lands is the whole previous month, a delta on what has been lived is not.
 *
 * Null exactly when `currentComparisonWindow` is null.
 */
export function previousComparisonWindow(period: Period, now: Date): Period | null {
  if (period.kind === 'month') {
    const relation = relateMonthToToday(period, now);
    if (relation === 'future') return null;
    if (relation === 'current') {
      const previous = period.month === 1 ? { year: period.year - 1, month: 12 } : { year: period.year, month: period.month - 1 };
      const daysInPrevious = new Date(previous.year, previous.month, 0).getDate();
      const day = Math.min(getItalyDate(now).getDate(), daysInPrevious);
      return { kind: 'custom', from: new Date(previous.year, previous.month - 1, 1), to: new Date(previous.year, previous.month - 1, day) };
    }
  }
  return previousPeriod(period, now);
}

/**
 * For the month in progress, how many days of the previous month the delta compares — today's
 * day, clamped to the previous month's length (`previousComparisonWindow`); null for any other
 * period. The narrative names them («sui primi 14 giorni di agosto», «1–14 ago»).
 */
export function comparedDaysOfPreviousMonth(period: Period, now: Date): number | null {
  if (period.kind !== 'month' || relateMonthToToday(period, now) !== 'current') return null;
  const previous = period.month === 1 ? { year: period.year - 1, month: 12 } : { year: period.year, month: period.month - 1 };
  return Math.min(getItalyDate(now).getDate(), new Date(previous.year, previous.month, 0).getDate());
}

/**
 * The period to compare against: the previous month; the previous year — but for a year still
 * running, the SAME months of the previous year (a full year against eight months reads as a
 * drop by construction). A custom range has no honest predecessor (a same-length window would
 * compare unlike months), so null.
 */
export function previousPeriod(period: Period, now: Date): Period | null {
  if (period.kind === 'month') {
    return period.month === 1
      ? { kind: 'month', year: period.year - 1, month: 12 }
      : { kind: 'month', year: period.year, month: period.month - 1 };
  }
  // Year-to-date against the SAME months a year earlier — same shape, so it keeps its name
  // and its range rule instead of degrading into an anonymous custom window.
  if (period.kind === 'ytd') return { kind: 'ytd', year: period.year - 1, throughMonth: period.throughMonth };
  if (period.kind === 'year') {
    if (!isYearToDate(period, now)) return { kind: 'year', year: period.year - 1 };
    const anchor = resolveAnchorMonth(period, now);
    return { kind: 'custom', from: new Date(period.year - 1, 0, 1), to: new Date(period.year - 1, anchor.month, 0) };
  }
  return null;
}

export interface PeriodDelta {
  /** Percent change against the previous period; null when the previous value is zero. */
  income: number | null;
  expenses: number | null;
}

function percentChange(current: number, previous: number): number | null {
  if (previous <= 0) return null;
  return ((current - previous) / previous) * 100;
}

export function computePeriodDelta(current: PeriodCashflowTotals, previous: PeriodCashflowTotals): PeriodDelta {
  return {
    income: percentChange(current.income, previous.income),
    expenses: percentChange(current.expenses, previous.expenses),
  };
}

// ─── Month windows ────────────────────────────────────────────────────────────

export interface MonthRef {
  year: number;
  month: number;
}

/**
 * The month every trailing window ends at: the selected month, the last month of the year
 * (today's month for the current year — the future is not data), or the month of a custom
 * range's last day.
 *
 * Deliberately still anchored to today for a running year, even though the period itself is
 * now the whole calendar year: this anchors the trailing SAVINGS HISTORY, which is history
 * and must not run into months that have not happened. The period's own chart uses
 * `resolveFlowWindow`, which does cover the whole year.
 */
export function resolveAnchorMonth(period: Period, now: Date): MonthRef {
  const today = getItalyMonthYear(now);
  if (period.kind === 'month') return { year: period.year, month: period.month };
  if (period.kind === 'ytd') return { year: period.year, month: period.throughMonth };
  if (period.kind === 'year') {
    return { year: period.year, month: period.year === today.year ? today.month : 12 };
  }
  return { year: getItalyYear(period.to), month: getItalyMonth(period.to) };
}

export interface FlowWindow {
  endYear: number;
  endMonth: number;
  count: number;
}

/**
 * The window of the income-vs-spending chart: the trailing months for a month or a custom
 * range, ALL TWELVE months for a year — the chart of a period must draw the period, and a
 * year is January → December whether or not it has finished. The months still ahead carry
 * only what is materialised (recurring rows, instalments) and are drawn as scheduled.
 */
export function resolveFlowWindow(period: Period, now: Date, trailing = 6): FlowWindow {
  if (period.kind === 'year') return { endYear: period.year, endMonth: 12, count: 12 };
  // January → the period's last month; a ytd window has no month ahead of today to mark.
  if (period.kind === 'ytd') return { endYear: period.year, endMonth: period.throughMonth, count: period.throughMonth };
  const anchor = resolveAnchorMonth(period, now);
  return { endYear: anchor.year, endMonth: anchor.month, count: trailing };
}

export interface MonthFlow extends MonthRef {
  /** "2026-08" — sortable, unique across years. */
  key: string;
  /** "Ago" — the axis label. */
  label: string;
  income: number;
  expenses: number;
  net: number;
  /** Percent; null when `reading` is not a rate (no income, or a deficit beyond the floor). */
  savingsRate: number | null;
  /** What can be said about the month (`readSavings` of its income and spending). */
  reading: SavingsReading;
  /**
   * The month has not started yet: its bars hold only what is already in the calendar.
   * False for the month in progress — that one is partly real, and `highlightKey` marks it.
   */
  scheduled: boolean;
}

function monthKey(year: number, month: number): string {
  return `${year}-${String(month).padStart(2, '0')}`;
}

/**
 * A gap-free series of `count` months ending at (endYear, endMonth), oldest first. Rows
 * outside the window are ignored; an empty month is a zero bucket with a null rate.
 *
 * `now` marks the months that have not started; omit it and nothing is marked (a window
 * entirely in the past needs no mark).
 */
export function buildTrailingMonthFlows(expenses: Expense[], endYear: number, endMonth: number, count: number, now?: Date): MonthFlow[] {
  // Walk back from the anchor to build the axis, then reverse into chronological order.
  const axis: MonthRef[] = [];
  let year = endYear;
  let month = endMonth;
  for (let i = 0; i < count; i++) {
    axis.unshift({ year, month });
    month--;
    if (month < 1) {
      month = 12;
      year--;
    }
  }

  // A month is scheduled when it starts after today — the month in progress is partly real.
  const today = now ? getItalyMonthYear(now) : null;
  const startsAfterToday = (ref: MonthRef) =>
    today !== null && (ref.year > today.year || (ref.year === today.year && ref.month > today.month));

  const byKey = new Map<string, MonthFlow>();
  for (const ref of axis) {
    byKey.set(monthKey(ref.year, ref.month), {
      ...ref,
      key: monthKey(ref.year, ref.month),
      label: MONTH_NAMES_SHORT[ref.month - 1],
      income: 0,
      expenses: 0,
      net: 0,
      savingsRate: null,
      reading: { kind: 'none' },
      scheduled: startsAfterToday(ref),
    });
  }

  for (const expense of expenses) {
    if (expense.type === 'transfer') continue;
    const date = toDate(expense.date);
    const bucket = byKey.get(monthKey(getItalyYear(date), getItalyMonth(date)));
    if (!bucket) continue;
    if (expense.type === 'income') bucket.income += expense.amount;
    else bucket.expenses += Math.abs(expense.amount);
  }

  for (const bucket of byKey.values()) {
    bucket.net = bucket.income - bucket.expenses;
    bucket.reading = readSavings(bucket.income, bucket.expenses);
    bucket.savingsRate = bucket.reading.kind === 'rate' ? bucket.reading.rate : null;
  }

  return axis.map((ref) => byKey.get(monthKey(ref.year, ref.month))!);
}

// ─── Savings history ──────────────────────────────────────────────────────────

export interface SavingsHistory {
  months: MonthFlow[];
  /** The month still running, if the window ends on it — drawn, never ranked. */
  ongoing: MonthFlow | null;
  /** The months after today's: not lived, so never judged — no bar, no ranking, no footer. */
  futureMonths: MonthFlow[];
  /** The months that can be judged: the ones before today's. */
  closedCount: number;
  /** Σ savings / Σ income over the ranked months (`weightedSavingsRate`); null when none. */
  average: number | null;
  best: MonthFlow | null;
  worst: MonthFlow | null;
  /**
   * Closed months that spent more than they earned, in chronological order: a negative rate, a
   * deficit beyond the floor, or spending without income.
   */
  deficitMonths: MonthFlow[];
  /** Closed months with income — what every «con entrate» sentence counts. */
  measuredCount: number;
  /** Closed months whose reading is a rate — what the average, the best and the worst range over. */
  rankedCount: number;
}

/**
 * Average, best, worst and deficits over the CLOSED months — the ones before today's Italian
 * month. A month still running (the salary is in, most of the spending is not) would be the best
 * by construction, so it is excluded from every ranking — its rate is the hero tile's job — but
 * stays in `months` for the chart; a month after today's holds only the calendar (an anchor
 * ahead makes its instalments look like deficits), so it is not judged at all (the «lived» rule
 * of 2026-09-19). Below the savings floor a month is not a rate (`readSavings`, 2026-11-12): out
 * of the average, the best and the worst, still a deficit month in the footer; the average is
 * weighted by income, so one month with a tiny income cannot spoil twelve.
 */
export function summarizeSavingsHistory(months: MonthFlow[], now: Date): SavingsHistory {
  const today = getItalyMonthYear(now);
  const isBeforeToday = (m: MonthFlow) => m.year < today.year || (m.year === today.year && m.month < today.month);
  const isAfterToday = (m: MonthFlow) => m.year > today.year || (m.year === today.year && m.month > today.month);
  const ongoing = months.find((m) => m.year === today.year && m.month === today.month) ?? null;
  const futureMonths = months.filter(isAfterToday);
  const closed = months.filter(isBeforeToday);
  const measuredCount = closed.filter((m) => m.income > 0).length;
  const ranked = closed.filter((m) => m.reading.kind === 'rate');
  const deficitMonths = closed.filter(
    (m) => m.reading.kind === 'deficit' || m.reading.kind === 'no-income' || (m.reading.kind === 'rate' && m.reading.rate < 0),
  );
  const empty = { months, ongoing, futureMonths, closedCount: closed.length, measuredCount, rankedCount: ranked.length, deficitMonths };
  if (ranked.length === 0) return { ...empty, average: null, best: null, worst: null };
  const rate = (m: MonthFlow) => m.savingsRate as number;
  const best = ranked.reduce((top, m) => (rate(m) > rate(top) ? m : top), ranked[0]);
  const worst = ranked.reduce((bottom, m) => (rate(m) < rate(bottom) ? m : bottom), ranked[0]);
  return { ...empty, average: weightedSavingsRate(closed.map((m) => ({ income: m.income, spending: m.expenses }))), best, worst };
}

// ─── Category ranking ─────────────────────────────────────────────────────────

/** Shaped like the overview payload's category rows, so `CategoryTile` renders both. */
export interface RankedCategory {
  category: string;
  categoryKey: string;
  amount: number;
  /** Share of the kind's total, 0-100. */
  percentage: number;
}

export interface CategoryRanking {
  rows: RankedCategory[];
  total: number;
  /** What the capped rows leave out; null when every category is shown. */
  remainder: { amount: number; percentage: number } | null;
}

/**
 * The period's top categories of one kind — spending (fixed, variable, debt) or income —
 * keyed by category id (the grouping rule), labels qualified only where two keys share a
 * name, capped at `limit` and closed by the residual so the list adds up to its total. A
 * category whose net amount is negative (a reversed salary, a refund larger than the
 * purchases) is not a share of anything: it leaves the ranking, and the shares are measured
 * over the positive categories, so no row can read «il 120%».
 */
export function rankCategories(expenses: Expense[], kind: 'expenses' | 'income', limit = 5): CategoryRanking {
  const selected = expenses.filter((e) => (kind === 'income' ? e.type === 'income' : isSpending(e)));
  const byKey = new Map<string, { name: string; qualifier: string; amount: number }>();
  let total = 0;
  for (const expense of selected) {
    const key = getCategoryKey(expense);
    const entry = byKey.get(key) ?? { name: getCategoryName(expense), qualifier: EXPENSE_TYPE_LABELS[expense.type], amount: 0 };
    const amount = kind === 'income' ? expense.amount : Math.abs(expense.amount);
    entry.amount += amount;
    total += amount;
    byKey.set(key, entry);
  }
  const ranked = Array.from(byKey.entries())
    .filter(([, entry]) => entry.amount > 0)
    .sort((a, b) => b[1].amount - a[1].amount);
  total = ranked.reduce((sum, [, entry]) => sum + entry.amount, 0);
  if (total <= 0) return { rows: [], total: 0, remainder: null };

  const top = ranked.slice(0, limit);
  const labels = resolveDisplayLabels(top.map(([key, entry]) => ({ key, name: entry.name, qualifier: entry.qualifier })));
  const rows = top.map(([key, entry]) => ({
    category: labels.get(key) ?? entry.name,
    categoryKey: key,
    amount: entry.amount,
    percentage: (entry.amount / total) * 100,
  }));
  const shown = rows.reduce((sum, row) => sum + row.amount, 0);
  const remainderAmount = total - shown;
  return {
    rows,
    total,
    remainder: ranked.length > limit && remainderAmount > 0 ? { amount: remainderAmount, percentage: (remainderAmount / total) * 100 } : null,
  };
}

// ─── Movements ────────────────────────────────────────────────────────────────

export interface MovementsSummary {
  count: number;
  expenseCount: number;
  incomeCount: number;
  transferCount: number;
  /** Spending as a magnitude (the `calculateTotalExpenses` convention): a positive row is not income. */
  expenseTotal: number;
  /** Income as a SIGNED sum, like `summarizePeriodCashflow`: a reversal lowers the total. */
  incomeTotal: number;
  /** The amount MOVED between accounts — an inventory figure, never a flow (a transfer is net-zero). */
  transferTotal: number;
  /** The row with the largest absolute amount, labelled like the feed (note, else category). */
  largest: { label: string; amount: number; type: ExpenseType } | null;
  /**
   * The subset dated after today — listed, not yet happened. Counted across every type
   * (a scheduled income is as unspent as a scheduled instalment); the total is a magnitude,
   * so it never mixes signs. Zero when the period is entirely in the past.
   */
  scheduled: { count: number; total: number };
}

/**
 * The inventory of a list of rows: how many of each type, how much they add up to, the
 * largest of them. `now` splits it into what has happened and what is only in the calendar:
 * the register lists both, and the reading must not let them read as one.
 *
 * The totals answer «quanto fanno in tutto le righe che sto guardando?» — the question a
 * free-text search asks when a recurring note ("caffè") is used as an implicit subcategory.
 * They are the totals of the argument, so with the toolbar narrowing the list they are the
 * totals of the filtered slice, never of the period.
 */
export function summarizeMovements(expenses: Expense[], now: Date): MovementsSummary {
  let expenseCount = 0;
  let incomeCount = 0;
  let transferCount = 0;
  let expenseTotal = 0;
  let incomeTotal = 0;
  let transferTotal = 0;
  let scheduledCount = 0;
  let scheduledTotal = 0;
  let largest: Expense | null = null;
  const todayIso = getItalyDateIso(now);
  for (const expense of expenses) {
    if (expense.type === 'income') {
      incomeCount++;
      incomeTotal += expense.amount;
    } else if (expense.type === 'transfer') {
      transferCount++;
      transferTotal += Math.abs(expense.amount);
    } else {
      expenseCount++;
      expenseTotal += Math.abs(expense.amount);
    }
    if (isScheduledAfterDay(expense, todayIso)) {
      scheduledCount++;
      scheduledTotal += Math.abs(expense.amount);
    }
    if (!largest || Math.abs(expense.amount) > Math.abs(largest.amount)) largest = expense;
  }
  return {
    count: expenses.length,
    expenseCount,
    incomeCount,
    transferCount,
    expenseTotal,
    incomeTotal,
    transferTotal,
    largest: largest
      ? { label: largest.notes?.trim() || largest.categoryName, amount: Math.abs(largest.amount), type: largest.type }
      : null,
    scheduled: { count: scheduledCount, total: scheduledTotal },
  };
}

// ─── Calendar ─────────────────────────────────────────────────────────────────

export interface PeriodCalendar {
  dayOfMonth: number;
  daysInMonth: number;
}

/**
 * The day and the length of the month, for the month-end spending projection — only when
 * the period IS the current Italian month: a closed month has nothing left to project.
 */
export function resolvePeriodCalendar(period: Period, now: Date): PeriodCalendar | null {
  if (period.kind !== 'month') return null;
  const today = getItalyMonthYear(now);
  if (period.year !== today.year || period.month !== today.month) return null;
  return {
    dayOfMonth: getItalyDate(now).getDate(),
    daysInMonth: new Date(period.year, period.month, 0).getDate(),
  };
}
