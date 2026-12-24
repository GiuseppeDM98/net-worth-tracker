/**
 * Storico's numbers: everything a tile of that page shows that the snapshots do not carry as
 * a field. Pure and clock-free — the page passes the snapshots and, where a "today" is needed,
 * the latest snapshot IS today (a snapshot is a frozen end-of-month photograph).
 *
 * Two figures here are deliberately NOT what Rendimenti computes, and the difference is the
 * point of the page: the growth since the first snapshot and its CAGR are WEALTH growth —
 * contributions included, `(latest / first) ^ (12 / months) − 1` — never an investment return
 * (doc/guide/storico.md § History and Snapshot Baselines).
 *
 * The pace has ONE basis for the whole page: the average monthly increase of the last twelve
 * months, in euro. It decides «accelera / rallenta» in the verdict AND the next-doubling
 * projection in the Raddoppi tile, so the two never disagree (DESIGN.md → The Same-Basis Rule).
 * It is linear on purpose: wealth growth is contributions plus returns, and a compound
 * extrapolation of a saver's contributions is a forecast dressed as a measurement.
 *
 * The words live in `storicoNarrative.ts`.
 */

import type { DoublingMilestone, MonthlySnapshot } from '@/types/assets';
import type { Expense } from '@/types/expenses';
import { getItalyMonth, getItalyYear } from '@/lib/utils/dateHelpers';
import type { GrowthDrivers } from '@/lib/utils/growthDrivers';
import { VERDICT_REST_SECTION } from '@/lib/utils/mobileSections';
import type { StripFigure } from '@/lib/utils/verdictStrip';
import type { DriverLedgerRow } from '@/lib/utils/storicoNarrative';
import type { MonthNoteView } from '@/lib/utils/monthNoteView';

export interface PeriodMonth {
  year: number;
  /** 1-12 */
  month: number;
}

export interface SnapshotPoint extends PeriodMonth {
  value: number;
}

/** A wealth CAGR below a year annualises noise; the sentence drops the clause instead. */
export const CAGR_MIN_MONTHS = 12;
/** The trailing window the pace is measured on. */
export const TRAILING_MONTHS = 12;
/** Below two years the trailing window overlaps most of the history: no pace verdict. */
export const PACE_MIN_HISTORY_MONTHS = 24;
/** Within ±10% of the lifetime average the pace is «al ritmo di sempre». */
export const PACE_BAND = 0.1;
/** A target further than fifty years away at the current pace has no honest date. */
export const PROJECTION_MAX_MONTHS = 600;

/** Calendar months from `a` to `b` (Jan → Mar = 2). */
export function monthSpan(a: PeriodMonth, b: PeriodMonth): number {
  return (b.year - a.year) * 12 + (b.month - a.month);
}

export function addMonths(period: PeriodMonth, months: number): PeriodMonth {
  const index = period.year * 12 + (period.month - 1) + months;
  return { year: Math.floor(index / 12), month: (index % 12) + 1 };
}

/** A chronological copy; the input is never mutated. */
export function sortSnapshots(snapshots: MonthlySnapshot[]): MonthlySnapshot[] {
  return [...snapshots].sort((a, b) => (a.year !== b.year ? a.year - b.year : a.month - b.month));
}

function toPoint(snapshot: MonthlySnapshot): SnapshotPoint {
  return { year: snapshot.year, month: snapshot.month, value: snapshot.totalNetWorth };
}

// ─── Growth since the first snapshot ──────────────────────────────────────────

export interface GrowthSummary {
  first: SnapshotPoint;
  latest: SnapshotPoint;
  snapshotCount: number;
  /** Calendar months between the first and the latest snapshot (0 with one snapshot). */
  monthsElapsed: number;
  delta: number;
  /** `null` when the first snapshot is not positive (no denominator). */
  growthPct: number | null;
  /** Wealth CAGR in percent, contributions included; `null` below `CAGR_MIN_MONTHS` or without a denominator. */
  cagr: number | null;
}

export function summarizeGrowth(snapshots: MonthlySnapshot[]): GrowthSummary | null {
  const ordered = sortSnapshots(snapshots);
  if (ordered.length === 0) return null;
  const first = toPoint(ordered[0]);
  const latest = toPoint(ordered[ordered.length - 1]);
  const monthsElapsed = monthSpan(first, latest);
  const delta = latest.value - first.value;
  const hasDenominator = first.value > 0;
  const growthPct = hasDenominator ? (latest.value / first.value - 1) * 100 : null;
  const cagr =
    hasDenominator && monthsElapsed >= CAGR_MIN_MONTHS && latest.value > 0
      ? (Math.pow(latest.value / first.value, 12 / monthsElapsed) - 1) * 100
      : null;
  return { first, latest, snapshotCount: ordered.length, monthsElapsed, delta, growthPct, cagr };
}

// ─── Month by month ───────────────────────────────────────────────────────────

export interface MonthMove extends SnapshotPoint {
  delta: number;
}

export interface MonthlyMoves {
  /** The largest rise between two consecutive calendar months; `null` when no month rose. */
  best: MonthMove | null;
  /** The largest fall; `null` when no month fell. */
  worst: MonthMove | null;
  risingMonths: number;
  /** Pairs of snapshots exactly one calendar month apart — a gap is not a month. */
  measuredMonths: number;
}

export function summarizeMonthlyMoves(snapshots: MonthlySnapshot[]): MonthlyMoves {
  const ordered = sortSnapshots(snapshots);
  let best: MonthMove | null = null;
  let worst: MonthMove | null = null;
  let risingMonths = 0;
  let measuredMonths = 0;
  for (let i = 1; i < ordered.length; i++) {
    const previous = ordered[i - 1];
    const current = ordered[i];
    if (monthSpan(previous, current) !== 1) continue;
    measuredMonths += 1;
    const delta = current.totalNetWorth - previous.totalNetWorth;
    if (delta > 0) risingMonths += 1;
    const move: MonthMove = { ...toPoint(current), delta };
    if (delta > 0 && (!best || delta > best.delta)) best = move;
    if (delta < 0 && (!worst || delta < worst.delta)) worst = move;
  }
  return { best, worst, risingMonths, measuredMonths };
}

// ─── All-time high ────────────────────────────────────────────────────────────

export interface AllTimeHigh {
  peak: SnapshotPoint;
  /** The latest snapshot is (one of) the highest. */
  isAtHigh: boolean;
  /** latest − peak, ≤ 0. */
  gap: number;
  /** `null` when the peak is not positive. */
  gapPct: number | null;
}

export function summarizeAllTimeHigh(snapshots: MonthlySnapshot[]): AllTimeHigh | null {
  const ordered = sortSnapshots(snapshots);
  if (ordered.length === 0) return null;
  // The first occurrence keeps the record: a later equal month did not set a new high.
  let peak = ordered[0];
  for (const snapshot of ordered) if (snapshot.totalNetWorth > peak.totalNetWorth) peak = snapshot;
  const latest = ordered[ordered.length - 1];
  const gap = latest.totalNetWorth - peak.totalNetWorth;
  return {
    peak: toPoint(peak),
    isAtHigh: gap >= 0,
    gap,
    gapPct: peak.totalNetWorth > 0 ? (gap / peak.totalNetWorth) * 100 : null,
  };
}

// ─── Pace ─────────────────────────────────────────────────────────────────────

export type PaceVerdict = 'accelerating' | 'steady' | 'slowing' | 'losing';

export interface GrowthPace {
  /** latest − the snapshot exactly `TRAILING_MONTHS` earlier; `null` when that month is missing. */
  trailingDelta: number | null;
  /** `trailingDelta` over the value twelve months earlier, in percent; `null` without a positive base. */
  trailingPct: number | null;
  /** The page's ONE pace: `trailingDelta / TRAILING_MONTHS`, euro per month. */
  trailingMonthly: number | null;
  /** Lifetime average, euro per month; `null` with fewer than two snapshots. */
  lifetimeMonthly: number | null;
  /** `null` without a trailing figure or below `PACE_MIN_HISTORY_MONTHS` of history. */
  verdict: PaceVerdict | null;
}

export function summarizeGrowthPace(snapshots: MonthlySnapshot[]): GrowthPace {
  const growth = summarizeGrowth(snapshots);
  if (!growth) return { trailingDelta: null, trailingPct: null, trailingMonthly: null, lifetimeMonthly: null, verdict: null };

  const lifetimeMonthly = growth.monthsElapsed > 0 ? growth.delta / growth.monthsElapsed : null;

  const yearAgo = addMonths(growth.latest, -TRAILING_MONTHS);
  const base = snapshots.find((s) => s.year === yearAgo.year && s.month === yearAgo.month);
  const trailingDelta = base ? growth.latest.value - base.totalNetWorth : null;
  const trailingPct = base && trailingDelta !== null && base.totalNetWorth > 0 ? (trailingDelta / base.totalNetWorth) * 100 : null;
  const trailingMonthly = trailingDelta === null ? null : trailingDelta / TRAILING_MONTHS;

  let verdict: PaceVerdict | null = null;
  if (trailingDelta !== null && trailingMonthly !== null && lifetimeMonthly !== null && growth.monthsElapsed >= PACE_MIN_HISTORY_MONTHS) {
    if (trailingDelta < 0) verdict = 'losing';
    else if (lifetimeMonthly <= 0) verdict = 'accelerating';
    else if (trailingMonthly > lifetimeMonthly * (1 + PACE_BAND)) verdict = 'accelerating';
    else if (trailingMonthly < lifetimeMonthly * (1 - PACE_BAND)) verdict = 'slowing';
    else verdict = 'steady';
  }

  return { trailingDelta, trailingPct, trailingMonthly, lifetimeMonthly, verdict };
}

// ─── Evoluzione's points ──────────────────────────────────────────────────────

export interface EvolutionPoint extends PeriodMonth {
  /** The axis key, `MM/YY`, as `prepareNetWorthHistoryData` emits it. */
  date: string;
  totalNetWorth: number;
  note?: string;
  /** The note the app wrote on this month; absent for a month it never annotated. */
  monthNote?: MonthNoteView;
  /** Change against the previous CALENDAR month; `null` on the first point or after a gap. */
  delta: number | null;
}

/** The net-worth series with each month's change, for the Evoluzione chart and its tooltip. */
export function withMonthDeltas<T extends PeriodMonth & { totalNetWorth: number }>(points: T[]): Array<T & { delta: number | null }> {
  const ordered = [...points].sort((a, b) => (a.year !== b.year ? a.year - b.year : a.month - b.month));
  return ordered.map((point, i) => {
    const previous = i > 0 ? ordered[i - 1] : null;
    // Change against the previous CALENDAR month: null on the first point and after a gap.
    const delta = previous && monthSpan(previous, point) === 1 ? point.totalNetWorth - previous.totalNetWorth : null;
    return { ...point, delta };
  });
}

/** The points with the app's month notes attached by (year, month). */
export function withMonthNotes(points: readonly EvolutionPoint[], views: readonly MonthNoteView[]): EvolutionPoint[] {
  // The same array with nothing to add: a new one would cut the curve's entrance short.
  if (views.length === 0) return points as EvolutionPoint[];
  const byMonth = new Map(views.map((view) => [`${view.year}-${view.month}`, view]));
  return points.map((point) => {
    const monthNote = byMonth.get(`${point.year}-${point.month}`);
    return monthNote ? { ...point, monthNote } : point;
  });
}

// ─── Next doubling ────────────────────────────────────────────────────────────

export interface DoublingProjection {
  /** The milestone's target (2× the last doubling, or the next fixed threshold). */
  target: number;
  remaining: number;
  /** Euro per month — the page's one pace. */
  monthlyPace: number;
  /** Rounded up: a target reached mid-month shows in that month's snapshot. */
  monthsToTarget: number;
  eta: PeriodMonth;
}

/**
 * Where the milestone in progress lands at the current pace, linearly. `null` without a
 * milestone in progress, without a positive pace, when the target is already reached, or
 * beyond `PROJECTION_MAX_MONTHS` — a date fifty years out is not a projection, it is noise.
 */
export function projectNextDoubling(
  inProgress: DoublingMilestone | null,
  latest: SnapshotPoint,
  monthlyPace: number | null,
): DoublingProjection | null {
  if (!inProgress || monthlyPace === null || monthlyPace <= 0) return null;
  const remaining = inProgress.endValue - latest.value;
  if (remaining <= 0) return null;
  const monthsToTarget = Math.ceil(remaining / monthlyPace);
  if (monthsToTarget > PROJECTION_MAX_MONTHS) return null;
  return { target: inProgress.endValue, remaining, monthlyPace, monthsToTarget, eta: addMonths(latest, monthsToTarget) };
}

// ─── Drivers, on growthDrivers.ts's yearly rows ───────────────────────────────

/** A year of the Driver: the growth and its parts (`lib/utils/growthDrivers.ts`), with its window. */
export interface DriverYear extends GrowthDrivers {
  year: string;
  /** Growth over the baseline's value, in percent; `null` without a positive baseline. */
  growthPct: number | null;
  /** The snapshot the year is measured FROM; absent on a legacy row means «December of the previous year». */
  baseline?: PeriodMonth;
  /** The last snapshot of the year — where its window (and its savings) closes. */
  latest: PeriodMonth;
}

/**
 * The share each of the two ENGINES — savings and market — takes of what the two added together,
 * 0-100 and summing to 100 by construction (the market's share is the remainder). Not a share of
 * the growth: the tax, the mortgage, the pension contributions and the other changes are named
 * beside them in euro. `null` when either is negative or nothing was added: a share of a
 * mixed-sign total means nothing.
 */
export function resolveDriverShares(row: Pick<DriverYear, 'netSavings' | 'market'>): { savings: number; market: number } | null {
  if (row.netSavings < 0 || row.market < 0) return null;
  const total = row.netSavings + row.market;
  if (total <= 0) return null;
  const savings = Math.round((row.netSavings / total) * 100);
  return { savings, market: 100 - savings };
}

/**
 * The month a running year is measured from: the one AFTER its baseline snapshot («gennaio»
 * after a December, «aprile» when the history starts in March). A row without a baseline is a
 * December-based one.
 */
export function runningSinceMonth(row: { baseline?: PeriodMonth }): number {
  if (!row.baseline) return 1;
  return row.baseline.month === 12 ? 1 : row.baseline.month + 1;
}

/**
 * The years the decomposition is honest on: from the cashflow floor (`cashflowHistoryStartYear`)
 * onwards, newest first. Before it there are no transactions, and "market" would silently be
 * the whole growth.
 */
export function selectDriverYears<T extends DriverYear>(rows: T[], startYear: number): T[] {
  return rows.filter((row) => Number(row.year) >= startYear).sort((a, b) => Number(b.year) - Number(a.year));
}

/** The running year when it has a row (it is the one the reading is about), else the newest closed one. */
export function resolveFeaturedDriverYear<T extends DriverYear>(rows: T[], currentYear: number): { row: T; isRunning: boolean } | null {
  if (rows.length === 0) return null;
  const running = rows.find((row) => Number(row.year) === currentYear);
  if (running) return { row: running, isRunning: true };
  const newest = [...rows].sort((a, b) => Number(b.year) - Number(a.year))[0];
  return { row: newest, isRunning: false };
}

/**
 * The rows inside the last `count` CALENDAR months of a monthly series, chronological — a
 * month without a row stays a gap, so «ultimi 12 mesi» never silently spans fourteen.
 */
export function selectTrailingMonths<T extends PeriodMonth>(rows: T[], count: number): T[] {
  const ordered = [...rows].sort((a, b) => (a.year !== b.year ? a.year - b.year : a.month - b.month));
  const latest = ordered[ordered.length - 1];
  if (!latest) return [];
  return ordered.filter((row) => monthSpan(row, latest) < count);
}

// ─── Lavoro e investimenti ────────────────────────────────────────────────────

/**
 * A window of the recap: the cashflow rows dated from the month AFTER `baseline` to the month of
 * `latest` (both snapshots), and the net-worth growth between the two — the Driver's window
 * (`buildYearlyGrowthDrivers`), one per year, so the two tiles measure the same interval by
 * construction (DESIGN.md → The Same-Basis Rule).
 */
export interface LaborWindow {
  /** The snapshot the window is measured FROM; its own month is NOT counted. */
  baseline: PeriodMonth;
  /** The last snapshot of the window, counted. */
  latest: PeriodMonth;
}

/** One income category outside the labor ones, with what it brought in over the window. */
export interface OtherIncomeCategory {
  categoryId: string;
  name: string;
  amount: number;
}

export interface LaborMetrics {
  startYear: number;
  /** The first and the last month whose cashflow rows are counted. */
  since: PeriodMonth;
  until: PeriodMonth;
  /** Income in the labor categories over the window. */
  totalLaborIncome: number;
  /** Labor income plus all spending (spending is negative in the ledger). */
  totalSavedFromWork: number;
  /** All spending over the window, negative as stored; transfers excluded (net-zero). */
  totalExpensesSum: number;
  /** Income OUTSIDE the labor categories (dividends, rents, refunds…) — the cause the old recap never named. */
  otherIncome: number;
  /** `otherIncome` by category, heaviest first. */
  otherIncomeByCategory: OtherIncomeCategory[];
  /** Σ (latest − baseline) over the windows: the total the three causes add up to. */
  netWorthGrowth: number;
  /** The market over the same windows — the Driver's measured market when its drivers are passed. */
  totalInvestmentGrowthGross: number;
  /** The market net of the estimated tax on today's LATENT gains (cumulative recap only). */
  totalInvestmentGrowthNet: number;
  /** The Driver's other named parts over the same windows; 0 without drivers. */
  saleTaxes: number;
  debtRepaid: number;
  pensionContributions: number;
  /** The named parts of the Driver's «altre»; 0 without drivers. The accounts are what is left of `otherChanges`. */
  otherProperties: number;
  otherPension: number;
  otherHoldings: number;
  /** What none of the causes above the Driver's «altre» explains, so that every row adds up to `netWorthGrowth`. */
  otherChanges: number;
  /** Labor income over spending (1 = the work pays exactly the bills); null without spending or without labor income. */
  coverage: number | null;
}

/**
 * The «Lavoro e investimenti» chart's «Mercato» series read from the Driver's months, so the line
 * and the row above it are the same measured market; a month the Driver has no row for keeps the
 * series' own residual.
 */
export function alignLaborChartMarket<T extends PeriodMonth & { investmentGrowth: number }>(rows: T[], monthlyDrivers: Array<PeriodMonth & Pick<GrowthDrivers, 'market'>>): T[] {
  const marketByMonth = new Map(monthlyDrivers.map((row) => [monthIndex(row), row.market]));
  return rows.map((row) => {
    const market = marketByMonth.get(monthIndex(row));
    return market === undefined ? row : { ...row, investmentGrowth: market };
  });
}

/** The Driver's yearly rows as recap windows; a legacy row without a baseline is a December-based one. */
export function laborWindowsOf(rows: Array<Pick<DriverYear, 'year' | 'baseline' | 'latest'>>): LaborWindow[] {
  return rows.map((row) => ({ baseline: row.baseline ?? { year: Number(row.year) - 1, month: 12 }, latest: row.latest }));
}

const monthIndex = (period: PeriodMonth) => period.year * 12 + (period.month - 1);

/**
 * The «Lavoro e investimenti» recap over the given windows: what the labor categories brought
 * in, what was left after all spending, what the OTHER income categories added, then the
 * Driver's own parts of the same windows (`drivers`, summed by the caller from
 * `buildYearlyGrowthDrivers`) — so the two tiles never print two «mercato» (owner, 2026-09-19):
 *
 *   savedFromWork + otherIncome + market − saleTaxes + debtRepaid + pensionContributions + otherChanges = netWorthGrowth
 *
 * `otherChanges` closes the identity on THIS function's rows, so it holds exactly even if the
 * caller's expenses differ from the drivers' (pass the rows already happened: the drivers stop at
 * today). Without `drivers` the market is the old residual and the other parts are 0.
 *
 * The windows are the Driver's, so a running year stops at its last snapshot and the recurring
 * rows already materialised for the months to come do not count (until 2026-09-07 the recap had
 * no right edge and read every future instalment as already paid, while the ΔNW it subtracted
 * stopped at the last snapshot: two windows in one subtraction). `estimatedTaxes` is the
 * Patrimonio's estimate on latent gains, passed in so this stays SDK-free; pass 0 for a single
 * year, since a tax on today's latent gains belongs to no year. Transfers are skipped: they are
 * net-zero and stored positive.
 */
export function summarizeLaborMetrics(
  snapshots: MonthlySnapshot[],
  expenses: Expense[],
  laborCategoryIds: string[],
  startYear: number,
  windows: LaborWindow[],
  estimatedTaxes: number,
  drivers: Pick<GrowthDrivers, 'market' | 'taxes' | 'debtRepaid' | 'pensionContributions' | 'otherProperties' | 'otherPension' | 'otherHoldings'> | null = null,
): LaborMetrics | null {
  if (laborCategoryIds.length === 0 || expenses.length === 0 || windows.length === 0) return null;
  const categorySet = new Set(laborCategoryIds);
  const byMonth = new Map<number, MonthlySnapshot>();
  snapshots.forEach((s) => byMonth.set(monthIndex(s), s));

  const ordered = [...windows].sort((a, b) => monthIndex(a.baseline) - monthIndex(b.baseline));
  const ranges = ordered
    .map((w) => ({ from: monthIndex(w.baseline) + 1, to: monthIndex(w.latest), baseline: byMonth.get(monthIndex(w.baseline)), latest: byMonth.get(monthIndex(w.latest)) }))
    .filter((r): r is typeof r & { baseline: MonthlySnapshot; latest: MonthlySnapshot } => !!r.baseline && !!r.latest && r.to >= r.from);
  if (ranges.length === 0) return null;

  const inWindow = expenses.filter((e) => {
    if (e.type === 'transfer') return false;
    const key = getItalyYear(e.date) * 12 + (getItalyMonth(e.date) - 1);
    return ranges.some((r) => key >= r.from && key <= r.to);
  });
  const totalLaborIncome = inWindow.filter((e) => e.type === 'income' && categorySet.has(e.categoryId)).reduce((sum, e) => sum + e.amount, 0);
  const totalExpensesSum = inWindow.filter((e) => e.type !== 'income').reduce((sum, e) => sum + e.amount, 0);

  const otherByCategory = new Map<string, OtherIncomeCategory>();
  inWindow
    .filter((e) => e.type === 'income' && !categorySet.has(e.categoryId))
    .forEach((e) => {
      const current = otherByCategory.get(e.categoryId) ?? { categoryId: e.categoryId, name: e.categoryName, amount: 0 };
      current.amount += e.amount;
      otherByCategory.set(e.categoryId, current);
    });
  const otherIncomeByCategory = [...otherByCategory.values()].sort((a, b) => Math.abs(b.amount) - Math.abs(a.amount));
  const otherIncome = otherIncomeByCategory.reduce((sum, c) => sum + c.amount, 0);

  const netWorthGrowth = ranges.reduce((sum, r) => sum + (r.latest.totalNetWorth - r.baseline.totalNetWorth), 0);
  const residual = netWorthGrowth - (totalLaborIncome + otherIncome + totalExpensesSum);
  const totalInvestmentGrowthGross = drivers ? drivers.market : residual;
  const saleTaxes = drivers?.taxes ?? 0;
  const debtRepaid = drivers?.debtRepaid ?? 0;
  const pensionContributions = drivers?.pensionContributions ?? 0;
  const otherChanges = residual - totalInvestmentGrowthGross + saleTaxes - debtRepaid - pensionContributions;
  const spending = Math.abs(totalExpensesSum);
  const first = ranges[0];
  const lastRange = ranges[ranges.length - 1];

  return {
    startYear,
    since: addMonths(first.baseline, 1),
    until: { year: lastRange.latest.year, month: lastRange.latest.month },
    totalLaborIncome,
    totalSavedFromWork: totalLaborIncome + totalExpensesSum,
    totalExpensesSum,
    otherIncome,
    otherIncomeByCategory,
    netWorthGrowth,
    totalInvestmentGrowthGross,
    totalInvestmentGrowthNet: totalInvestmentGrowthGross - estimatedTaxes,
    saleTaxes,
    debtRepaid,
    pensionContributions,
    otherProperties: drivers?.otherProperties ?? 0,
    otherPension: drivers?.otherPension ?? 0,
    otherHoldings: drivers?.otherHoldings ?? 0,
    otherChanges,
    coverage: spending > 0 && totalLaborIncome > 0 ? totalLaborIncome / spending : null,
  };
}

// ─── The phone composition (2026-10-14) ───────────────────────────────────────

/** THE tile of the page (Evoluzione): open at every width, never a row (The First-Screen Rule). */
export const STORICO_EVOLUZIONE_ID = 'storico-evoluzione';

/** The rows below `desktop:`, in the DOM's order (The First-Screen Rule: the `order-*` of a phone are gone). */
export const STORICO_SECTION_IDS = {
  composizione: 'storico-composizione',
  raddoppi: 'storico-raddoppi',
  driver: 'storico-driver',
  valore: 'storico-valore',
} as const;

/** The block of `EvoluzioneTile` the strip lifts: the euro of the «ultimi 12 mesi» chip (its percentage stays). */
export const STORICO_TRAILING_BLOCK = 'trailing';

/**
 * The phone's strip of Storico (The First-Screen and Lifted-Figure Rules): the last twelve
 * months in euro — the euro of Evoluzione's third chip, lifted (its percentage stays),
 * opening «Il perché», whose sentence names the pace — and ONE cell of the Driver, the featured
 * year's savings exactly as its ledger row prints it (whole euros, signed, uncoloured: a flow;
 * «0 €» unsigned), opening the Driver. The ledger itself is never lifted: it adds up to the euro
 * under the reader's eyes, so a cell may repeat a row of it (DESIGN → Ranked Rows with Residual).
 *
 * The page passes what `DriverTile` prints — `ledger = buildDriverLedger(featured.row)` and, for a
 * running year, `window = describeRunningWindowShort(featured.row)` («gen–set»), so the label never
 * names a whole year that is not there. Types only from `storicoNarrative.ts`: that module imports
 * this one at runtime. `featured === null` → no Driver cell. The page draws no strip with fewer
 * than two snapshots.
 *
 * Without the twelve months there is no pace sentence to open: the cell says why and opens THE tile, whose
 * curve shows how short the history is (seen on the base fixture at 390, 2026-10-14 — a cell opening a rest
 * that does not exist is a dead button). «Il perché» may stand there all the same, on the milestones alone.
 */
export function selectStoricoStrip({
  pace,
  featured,
  ledger,
  window,
}: {
  pace: Pick<GrowthPace, 'trailingDelta'>;
  featured: { row: Pick<DriverYear, 'year'>; isRunning: boolean } | null;
  ledger: readonly Pick<DriverLedgerRow, 'key' | 'value'>[];
  window: string | null;
}): StripFigure[] {
  const figures: StripFigure[] = [
    {
      label: `Ultimi ${TRAILING_MONTHS} mesi`,
      value: pace.trailingDelta,
      format: 'signed-currency',
      opens: pace.trailingDelta === null ? STORICO_EVOLUZIONE_ID : VERDICT_REST_SECTION,
      lifts: { section: STORICO_EVOLUZIONE_ID, block: STORICO_TRAILING_BLOCK },
      ...(pace.trailingDelta === null ? { reason: 'meno di un anno di storico' } : {}),
    },
  ];
  const savings = ledger.find((row) => row.key === 'savings');
  if (featured && savings) {
    figures.push({
      label: window ? `Risparmio ${featured.row.year} · ${window}` : `Risparmio ${featured.row.year}`,
      value: savings.value,
      format: 'signed-currency',
      tone: 'neutral',
      opens: STORICO_SECTION_IDS.driver,
    });
  }
  return figures;
}
