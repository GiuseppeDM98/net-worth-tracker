/**
 * The line of Patrimonio › Andamento from the daily archive (2026-11-23). The archive starts the
 * day it was deployed (no backfill). On the current year the line is the days OR, until they are enough, the
 * months; on a past year and «Storico» it is ONE line, the months until the row's days begin and the days from
 * there (`mixedLine`; owner, 2027-01-01). The caption says which it is, and why.
 *
 * A series here is `SeriesPoint`s — a day and a value; the component's own `LinePoint`
 * (`components/assets/AndamentoLine.tsx`) is the point that is drawn, with its label and the month's
 * trade mark. Pure and SDK-free (formatters and the months' names only).
 */
import { dailyUnitPrice, MIN_DAILY_POINTS, type DailyPoint } from '@/lib/utils/dailySnapshot';
import { MONTH_NAMES } from '@/lib/constants/months';
import { getItalyDateIso } from '@/lib/utils/dateHelpers';
import type { AssetTransaction } from '@/types/assetTransactions';
import { formatNumberIt, formatSignedEuro, formatSignedPercentIt, printedSign } from '@/lib/utils/formatters';

export interface SeriesPoint {
  /** YYYY-MM-DD: a day, or a month's last day for a monthly point. */
  iso: string;
  /** Null = the line breaks there, never bridged: a month without a value between two that have one, a stretch of days without the row. */
  value: number | null;
}

/** The reader's choice, and a point's own grain. */
export type LineGrain = 'daily' | 'monthly';

/** What a line is made of: `'mixed'` holds months and then days. */
export type LineShape = LineGrain | 'mixed';

/** What a line draws: an instrument's unit price or its value, a class's weight or its value. */
export type LineUnit = 'price' | 'value' | 'weight';

/** The caller asks `'value'` for a row without a market price (`AndamentoRow.priced` false): it has no price to draw. */
export function instrumentDailyLine(points: readonly DailyPoint[], assetId: string, measure: 'price' | 'value'): SeriesPoint[] {
  const line: SeriesPoint[] = [];
  for (const point of points) {
    const row = point.assets[assetId];
    const value = measure === 'price' ? dailyUnitPrice(row) : row && row.q > 0 ? row.v : null;
    if (value !== null) line.push({ iso: point.iso, value });
  }
  return line;
}

export function classDailyLine(points: readonly DailyPoint[], cls: string, measure: 'weight' | 'value'): SeriesPoint[] {
  const line: SeriesPoint[] = [];
  for (const point of points) {
    const value = point.byClass[cls] ?? 0;
    if (measure === 'value') {
      line.push({ iso: point.iso, value });
      continue;
    }
    const total = Object.values(point.byClass).reduce((sum, item) => sum + item, 0);
    if (total > 0) line.push({ iso: point.iso, value: (value / total) * 100 });
  }
  return line;
}

/**
 * The period's monthly values as line points, each on its month's last day. A month without a value
 * between the first and the last that have one — or that «Storico» has no column for — is a null point: the line
 * breaks there. Over «Storico» the items carry their own `year`; over one year they take `year`.
 */
export function monthlyLine(year: number, values: ReadonlyArray<{ year?: number; month: number; value: number | null }>): SeriesPoint[] {
  const ordinal = (item: { year?: number; month: number }) => (item.year ?? year) * 12 + item.month;
  const held = values.filter((item) => item.value !== null).map(ordinal);
  if (held.length === 0) return [];
  const first = Math.min(...held);
  const last = Math.max(...held);
  const byMonth = new Map(values.map((item) => [ordinal(item), item.value]));
  return Array.from({ length: last - first + 1 }, (_, index) => {
    const month = first + index;
    return { iso: monthEndIso(month), value: byMonth.get(month) ?? null };
  });
}

/** The last day of the month whose ordinal is `year × 12 + month`. */
function monthEndIso(ordinal: number): string {
  return new Date(Date.UTC(Math.floor((ordinal - 1) / 12), ((ordinal - 1) % 12) + 1, 0)).toISOString().slice(0, 10);
}

const monthOrdinal = (iso: string): number => Number(iso.slice(0, 4)) * 12 + Number(iso.slice(5, 7));

/**
 * ONE line for a past year or «Storico» (owner, 2027-01-01): a point a month until the row's days begin, a point a
 * day from there. The month the days begin in is theirs, so none is told twice; `MIN_DAILY_POINTS` is not asked —
 * it guards a whole year of months five days would REPLACE, here the months before them stay. From the first day on
 * every month is the days': one the archive does not hold stays a gap, its snapshot not drawn.
 *
 * It breaks (a null point), and is never bridged: between the two stretches when a month is missing there; on the
 * days the archive has and the row is not in (sold, bought again); across a whole month the archive does not hold.
 * A single day the cron skipped is spanned, as on the current year.
 *
 * @param daily The row's days, no null. `archiveDays`: every day the archive holds in the period, ascending.
 */
export function mixedLine(
  monthly: readonly SeriesPoint[],
  daily: readonly SeriesPoint[],
  archiveDays: readonly string[],
): { points: SeriesPoint[]; shape: LineShape; firstDay: string | null } {
  if (daily.length === 0) return { points: [...monthly], shape: 'monthly', firstDay: null };
  const firstDay = daily[0].iso;
  const lastDay = daily[daily.length - 1].iso;
  const firstMonth = monthOrdinal(firstDay);
  const points = monthly.filter((point) => monthOrdinal(point.iso) < firstMonth);
  const hasMonths = points.length > 0;
  const lastMonth = points[points.length - 1];
  if (lastMonth && lastMonth.value !== null && monthOrdinal(lastMonth.iso) + 1 < firstMonth) points.push({ iso: monthEndIso(monthOrdinal(lastMonth.iso) + 1), value: null });

  const byDay = new Map(daily.map((point) => [point.iso, point.value]));
  let before: string | null = null;
  for (const iso of archiveDays) {
    if (iso < firstDay || iso > lastDay) continue;
    const value = byDay.get(iso) ?? null;
    const isBroken = before !== null && points[points.length - 1].value === null;
    if (before !== null && !isBroken && monthOrdinal(iso) - monthOrdinal(before) > 1) points.push({ iso: monthEndIso(monthOrdinal(before) + 1), value: null });
    if (value !== null) points.push({ iso, value });
    else if (!isBroken) points.push({ iso, value: null });
    before = iso;
  }
  return { points, shape: hasMonths ? 'mixed' : 'daily', firstDay };
}

/** `daily` comes from the two functions above and holds no null. */
export function chooseLine(daily: SeriesPoint[], monthly: SeriesPoint[]): { points: SeriesPoint[]; grain: LineGrain } {
  return daily.length >= MIN_DAILY_POINTS ? { points: daily, grain: 'daily' } : { points: monthly, grain: 'monthly' };
}

/**
 * The change since the month of `todayIso` began: from the last point before the month (else the
 * month's first, as when the line breaks just before it) to the latest. `'ratio'` is a percent — a unit price only; `'difference'` is the
 * plain difference, unrounded — euro on a value (trades included), points on a weight.
 */
export function monthToDate(daily: readonly SeriesPoint[], todayIso: string, kind: 'ratio' | 'difference'): number | null {
  const points = daily.filter((point): point is SeriesPoint & { value: number } => point.value !== null);
  const monthStart = `${todayIso.slice(0, 7)}-01`;
  const inMonth = points.filter((point) => point.iso >= monthStart);
  if (inMonth.length === 0) return null;
  const before = [...points].reverse().find((point) => point.iso < monthStart);
  // Out of the line between the two (sold, bought again), the month is read from the first day back.
  const isBroken = daily[daily.indexOf(inMonth[0]) - 1]?.value === null;
  const base = (isBroken ? undefined : before) ?? inMonth[0];
  const last = inMonth[inMonth.length - 1];
  if (base === last) return null;
  if (kind === 'difference') return last.value - base.value;
  return base.value > 0 ? (last.value / base.value - 1) * 100 : null;
}

/** 1 on the first of January. */
export function dayOfYear(iso: string): number {
  const [year, month, day] = iso.split('-').map(Number);
  return Math.round((Date.UTC(year, month - 1, day) - Date.UTC(year, 0, 1)) / 86_400_000) + 1;
}

/** The swing of a daily line and its two extreme days (2026-11-30): null under two points. A break is not a day's move. */
export function dailySwing(points: readonly SeriesPoint[]): {
  rangePct: number | null;
  worst: { iso: string; pct: number };
  best: { iso: string; pct: number };
} | null {
  const held = points.filter((point): point is SeriesPoint & { value: number } => point.value !== null);
  if (held.length < 2) return null;
  const lowest = Math.min(...held.map((point) => point.value));
  const highest = Math.max(...held.map((point) => point.value));
  let worst: { iso: string; pct: number } | null = null;
  let best: { iso: string; pct: number } | null = null;
  // A day's change is against the PREVIOUS point with a value: a skipped day is no point.
  for (let index = 1; index < points.length; index++) {
    const before = points[index - 1].value;
    const { iso, value } = points[index];
    if (value === null || before === null || before <= 0) continue;
    const pct = (value / before - 1) * 100;
    // Strict comparisons: on a tie the earlier day stays.
    if (!worst || pct < worst.pct) worst = { iso, pct };
    if (!best || pct > best.pct) best = { iso, pct };
  }
  if (!worst || !best) return null;
  return { rangePct: lowest > 0 ? (highest / lowest - 1) * 100 : null, worst, best };
}

/** One day of a cell's strip (owner, 2026-11-30): how the day moved against the point before it. */
export interface DayStep {
  iso: string;
  /** Percent on a price or a value, points on a weight; null with nothing to measure it on. */
  change: number | null;
  /** The first point of the series read: on the current year its window may begin after the archive does. */
  first: boolean;
  direction: 'up' | 'down' | 'flat';
  /** The day has trades of the instrument: on a value its change is flows as much as market, and it takes no colour. */
  traded: boolean;
}

/**
 * The daily line cut into its months, each day against the PREVIOUS point of the series (a skipped day is no
 * point, choice g; the first point of a month is measured against the last of the month before), and not across a break
 * of the line (a null). A change
 * that prints as zero is `flat`. Keyed by `YYYY-MM`.
 */
export function dayChanges(
  series: readonly SeriesPoint[],
  unit: LineUnit,
  tradedDays: ReadonlySet<string> = new Set(),
): Map<string, DayStep[]> {
  const byMonth = new Map<string, DayStep[]>();
  let before: number | null = null;
  let first = true;
  for (const point of series) {
    if (point.value === null) {
      before = null;
      continue;
    }
    let change: number | null = null;
    if (before !== null) {
      if (unit === 'weight') change = point.value - before;
      else change = before > 0 ? (point.value / before - 1) * 100 : null;
    }
    const traded = unit === 'value' && tradedDays.has(point.iso);
    const direction = change === null || traded || printedSign(change, 1) === 0 ? 'flat' : change > 0 ? 'up' : 'down';
    const key = point.iso.slice(0, 7);
    byMonth.set(key, [...(byMonth.get(key) ?? []), { iso: point.iso, change, first, direction, traded }]);
    before = point.value;
    first = false;
  }
  return byMonth;
}

/** «+0,4%», «−1,2 punti» — a day's change as its square says it on hover. */
export function describeDayStep(step: DayStep, unit: LineUnit): string {
  const when = formatDayMonth(step.iso);
  if (step.first) return `${when} · primo giorno in archivio`;
  if (step.traded) return `${when} · operazioni nel giorno: la variazione comprende acquisti e vendite`;
  // A class still at zero, a debt (a negative value has no percent), the first day after a break.
  if (step.change === null) return `${when} · variazione non misurabile`;
  const figure = unit === 'weight' ? `${formatPointsMove(step.change)} punti` : formatSignedPercentIt(step.change, 1);
  return `${when} · ${figure}`;
}

/** «3 mar», «12 feb» — a day of an ISO date; «12 feb 2027» where the line crosses years. */
export function formatDayMonth(iso: string, withYear = false): string {
  const [year, month, day] = iso.split('-').map(Number);
  const text = `${day} ${MONTH_NAMES[month - 1].slice(0, 3).toLowerCase()}`;
  return withYear ? `${text} ${year}` : text;
}

/** «+0,4», «−1,7» — points, one decimal, signed on the printed value. */
export function formatPointsMove(points: number): string {
  const sign = printedSign(points, 1);
  const magnitude = formatNumberIt(Math.abs(points), 1);
  return sign > 0 ? `+${magnitude}` : sign < 0 ? `−${magnitude}` : magnitude;
}

export interface LineCaptionInput {
  grain: LineGrain;
  unit: LineUnit;
  /** The points drawn. */
  points: readonly SeriesPoint[];
  todayIso: string;
  /** The archive was asked: false without an account, and the line is plainly monthly. */
  archiveRead: boolean;
  /** What the archive said: a failed read, the days it holds, the points of THIS row's daily line. */
  archive: { isError: boolean; days: number; rowPoints: number };
}

/**
 * The caption under the CURRENT year's line, never coloured (2026-11-23). The absence has three names (DESIGN →
 * The Absence-Has-Three-Names Rule): a failed read, no days in the archive yet, not enough for this row.
 */
export function describeLineCaption({ grain, unit, points, todayIso, archiveRead, archive }: LineCaptionInput): string {
  if (grain === 'monthly') {
    if (!archiveRead) return 'Mensile';
    if (archive.isError) return 'Mensile · archivio giornaliero non letto';
    if (archive.days === 0) return "Mensile · l'archivio giornaliero non ha ancora giorni";
    return `Mensile · ${archive.rowPoints} giorni nell'archivio per questa riga, ne servono ${MIN_DAILY_POINTS}`;
  }
  return [`Giornaliero dal ${formatDayMonth(points[0]?.iso ?? todayIso)}`, ...describeDays(points, unit, todayIso, false)].join(' · ') + tradesIncluded(unit);
}

/** A value includes what was bought and sold: said once, at the end. */
const tradesIncluded = (unit: LineUnit): string => (unit === 'value' ? ', operazioni comprese' : '');

/** What a stretch of days says of itself: the month so far, the swing and its two extreme days. `withYear`: beside the months of a past year or «Storico», where the swing says it is the days' alone. */
function describeDays(points: readonly SeriesPoint[], unit: LineUnit, todayIso: string, withYear: boolean): string[] {
  const parts: string[] = [];
  const sinceMonthStart = monthToDate(points, todayIso, unit === 'price' ? 'ratio' : 'difference');
  if (sinceMonthStart !== null) {
    if (unit === 'price') parts.push(`Da inizio mese: ${formatSignedPercentIt(sinceMonthStart, 1)}`);
    else if (unit === 'value') parts.push(`Da inizio mese: ${formatSignedEuro(sinceMonthStart, true)}`);
    else parts.push(`Da inizio mese: ${formatPointsMove(sinceMonthStart)} punti`);
  }
  // A weight is no price: its points have no swing.
  const swing = unit === 'weight' ? null : dailySwing(points);
  // On a past year or «Storico» a value that never moved (a house) has no best day: nothing is said of it.
  const isStill = withYear && swing !== null && swing.rangePct !== null && printedSign(swing.rangePct, 1) === 0;
  if (swing && !isStill) {
    if (swing.rangePct !== null) parts.push(`${withYear ? 'Escursione dei giorni' : 'Escursione'} ${formatNumberIt(swing.rangePct, 1)}%`);
    parts.push(`peggior giorno ${formatSignedPercentIt(swing.worst.pct, 1)} il ${formatDayMonth(swing.worst.iso, withYear)}`);
    parts.push(`migliore ${formatSignedPercentIt(swing.best.pct, 1)} il ${formatDayMonth(swing.best.iso, withYear)}`);
  }
  return parts;
}

/** «nov 2026» of an ISO date or a `YYYY-MM`. */
const formatMonthYear = (iso: string): string => `${MONTH_NAMES[Number(iso.slice(5, 7)) - 1].slice(0, 3).toLowerCase()} ${iso.slice(0, 4)}`;

/**
 * The caption of a past year's or «Storico»'s line (owner, 2027-01-01): since when it is daily, and what the days
 * say; without a day, which of the absences it is — not read, an archive with nothing yet, a period that ended
 * before it began, a row that is in none of its days.
 */
export function describePeriodCaption({
  line,
  unit,
  todayIso,
  archive,
}: {
  line: ReturnType<typeof mixedLine>;
  unit: LineUnit;
  todayIso: string;
  archive: { isError: boolean; firstMonth: string | null; days: number };
}): string {
  const { points, firstDay } = line;
  const lastPoint = points[points.length - 1];
  if (firstDay === null) {
    if (archive.isError) return 'Mensile · archivio giornaliero non letto';
    if (archive.firstMonth === null) return "Mensile · l'archivio giornaliero non ha ancora giorni";
    // A snapshot dated ahead opens a year the archive has not reached.
    if (archive.days === 0 && lastPoint && lastPoint.iso.slice(0, 7) > archive.firstMonth) return "Mensile · nessun giorno nell'archivio per questo periodo";
    if (archive.days === 0) return `Mensile · l'archivio giornaliero comincia a ${MONTH_NAMES[Number(archive.firstMonth.slice(5, 7)) - 1].toLowerCase()} ${archive.firstMonth.slice(0, 4)}`;
    return "Mensile · nessun giorno nell'archivio per questa riga";
  }
  const months = points.filter((point) => point.iso < firstDay && point.value !== null);
  const since = `giornaliero dal ${formatDayMonth(firstDay, true)}`;
  const head = months.length > 0 ? `Mensile fino a ${formatMonthYear(months[months.length - 1].iso)}, ${since}` : `G${since.slice(1)}`;
  return [head, ...describeDays(points.filter((point) => point.iso >= firstDay), unit, todayIso, true)].join(' · ') + tradesIncluded(unit);
}

/** The euro bought and sold on one Italian day, at the trades' prices. */
export interface DayTrades {
  boughtEur: number;
  soldEur: number;
}

/** A day's trades as a mark carries them: `iso` is the trade's own day, which may not be the point's. */
export type PlacedTrades = DayTrades & { iso: string };

/**
 * Where the trades of a period's daily stretch are marked (owner, 2027-01-01): on their own day; when that day holds
 * no point — an instrument sold whole, a day the cron skipped — a sale on the last point before it and a purchase on
 * the first after it, else on the other side — but not a purchase of today on a day before a sale: this evening's row
 * will carry it. From the month the days begin in: the months before carry their own
 * mark, so no trade is told twice.
 */
export function placeDayTrades(line: readonly SeriesPoint[], firstDay: string, trades: ReadonlyMap<string, DayTrades>, untilIso: string, lastArchived: string): Map<string, PlacedTrades[]> {
  const held = line.filter((point) => point.value !== null && point.iso >= firstDay).map((point) => point.iso);
  const placed = new Map<string, PlacedTrades[]>();
  for (const [iso, day] of [...trades].sort(([a], [b]) => (a < b ? -1 : 1))) {
    if (iso < `${firstDay.slice(0, 7)}-01` || iso > untilIso) continue;
    const before = held.filter((candidate) => candidate <= iso).pop();
    const after = held.find((candidate) => candidate >= iso);
    const target = day.soldEur > day.boughtEur ? (before ?? after) : (after ?? (before === lastArchived ? before : undefined));
    if (target) placed.set(target, [...(placed.get(target) ?? []), { ...day, iso }]);
  }
  return placed;
}

/**
 * An instrument's trades by Italian day, for the marks of a daily line (owner, 2026-11-29: a daily point
 * carries its month's mark on the trade's day). The migration's opening position and an adjustment
 * move no money and mark nothing, as in the monthly matrix.
 */
export function tradesByDay(
  trades: readonly Pick<AssetTransaction, 'assetId' | 'date' | 'isBaseline' | 'type' | 'quantity' | 'priceEur'>[] | null,
  assetId: string,
): Map<string, DayTrades> {
  const days = new Map<string, DayTrades>();
  for (const trade of trades ?? []) {
    if (trade.assetId !== assetId || trade.isBaseline || trade.type === 'adjustment') continue;
    const iso = getItalyDateIso(trade.date);
    const day = days.get(iso) ?? { boughtEur: 0, soldEur: 0 };
    const gross = trade.quantity * trade.priceEur;
    if (trade.type === 'buy') day.boughtEur += gross;
    else day.soldEur += gross;
    days.set(iso, day);
  }
  return days;
}
