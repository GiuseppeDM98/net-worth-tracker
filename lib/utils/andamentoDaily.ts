/**
 * The line of Patrimonio › Andamento from the daily archive (2026-11-23). The archive starts the
 * day it was deployed (no backfill): until it holds enough days the line is the period's months, and
 * the caption says which of the two it is.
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
  /** Null only on a monthly line: a month without a value between two that have one — a gap, never bridged. */
  value: number | null;
}

export type LineGrain = 'daily' | 'monthly';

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
 * between the first and the last that have one is a null point: the line breaks there. Over «Storico»
 * the items carry their own `year`; over one year they take `year`.
 */
export function monthlyLine(year: number, values: ReadonlyArray<{ year?: number; month: number; value: number | null }>): SeriesPoint[] {
  const ordinal = (item: { year?: number; month: number }) => (item.year ?? year) * 12 + item.month;
  const held = values.filter((item) => item.value !== null).map(ordinal);
  if (held.length === 0) return [];
  const first = Math.min(...held);
  const last = Math.max(...held);
  return values
    .filter((item) => ordinal(item) >= first && ordinal(item) <= last)
    .sort((a, b) => ordinal(a) - ordinal(b))
    .map((item) => {
      const itemYear = item.year ?? year;
      const lastDay = new Date(Date.UTC(itemYear, item.month, 0)).getUTCDate();
      return { iso: `${itemYear}-${String(item.month).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`, value: item.value };
    });
}

/** `daily` comes from the two functions above and holds no null. */
export function chooseLine(daily: SeriesPoint[], monthly: SeriesPoint[]): { points: SeriesPoint[]; grain: LineGrain } {
  return daily.length >= MIN_DAILY_POINTS ? { points: daily, grain: 'daily' } : { points: monthly, grain: 'monthly' };
}

/**
 * The change since the month of `todayIso` began: from the last point before the month (else the
 * month's first) to the latest. `'ratio'` is a percent — a unit price only; `'difference'` is the
 * plain difference, unrounded — euro on a value (trades included), points on a weight.
 */
export function monthToDate(daily: readonly SeriesPoint[], todayIso: string, kind: 'ratio' | 'difference'): number | null {
  const points = daily.filter((point): point is SeriesPoint & { value: number } => point.value !== null);
  const monthStart = `${todayIso.slice(0, 7)}-01`;
  const inMonth = points.filter((point) => point.iso >= monthStart);
  if (inMonth.length === 0) return null;
  const before = [...points].reverse().find((point) => point.iso < monthStart);
  const base = before ?? inMonth[0];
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

/** The swing of a daily line and its two extreme days (2026-11-30): null under two points. */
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
  // A day's change is against the PREVIOUS point with a value: a skipped day is no point (choice g).
  for (let index = 1; index < held.length; index++) {
    const before = held[index - 1].value;
    if (before <= 0) continue;
    const pct = (held[index].value / before - 1) * 100;
    // Strict comparisons: on a tie the earlier day stays.
    if (!worst || pct < worst.pct) worst = { iso: held[index].iso, pct };
    if (!best || pct > best.pct) best = { iso: held[index].iso, pct };
  }
  if (!worst || !best) return null;
  return { rangePct: lowest > 0 ? (highest / lowest - 1) * 100 : null, worst, best };
}

/** One day of a cell's strip (owner, 2026-11-30): how the day moved against the point before it. */
export interface DayStep {
  iso: string;
  /** Percent on a price or a value, points on a weight; null on the series' first point. */
  change: number | null;
  direction: 'up' | 'down' | 'flat';
  /** The day has trades of the instrument: on a value its change is flows as much as market, and it takes no colour. */
  traded: boolean;
}

/**
 * The daily line cut into its months, each day against the PREVIOUS point of the series (a skipped day is no
 * point, choice g; the first point of a month is measured against the last of the month before). A change
 * that prints as zero is `flat`. Keyed by `YYYY-MM`.
 */
export function dayChanges(
  series: readonly SeriesPoint[],
  unit: LineUnit,
  tradedDays: ReadonlySet<string> = new Set(),
): Map<string, DayStep[]> {
  const byMonth = new Map<string, DayStep[]>();
  let before: number | null = null;
  for (const point of series) {
    if (point.value === null) continue;
    let change: number | null = null;
    if (before !== null) {
      if (unit === 'weight') change = point.value - before;
      else change = before > 0 ? (point.value / before - 1) * 100 : null;
    }
    const traded = unit === 'value' && tradedDays.has(point.iso);
    const direction = change === null || traded || printedSign(change, 1) === 0 ? 'flat' : change > 0 ? 'up' : 'down';
    const key = point.iso.slice(0, 7);
    byMonth.set(key, [...(byMonth.get(key) ?? []), { iso: point.iso, change, direction, traded }]);
    before = point.value;
  }
  return byMonth;
}

/** «+0,4%», «−1,2 punti» — a day's change as its square says it on hover. */
export function describeDayStep(step: DayStep, unit: LineUnit): string {
  const when = formatDayMonth(step.iso);
  if (step.change === null) return `${when} · primo giorno in archivio`;
  if (step.traded) return `${when} · operazioni nel giorno: la variazione comprende acquisti e vendite`;
  const figure = unit === 'weight' ? `${formatPointsMove(step.change)} punti` : formatSignedPercentIt(step.change, 1);
  return `${when} · ${figure}`;
}

/** «3 mar», «12 feb» — a day of an ISO date. */
export function formatDayMonth(iso: string): string {
  const [, month, day] = iso.split('-').map(Number);
  return `${day} ${MONTH_NAMES[month - 1].slice(0, 3).toLowerCase()}`;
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
  /** The line is of the current year (a past year, and «Storico», are monthly). */
  currentYear: boolean;
  /** What the archive said: a failed read, the days it holds, the points of THIS row's daily line. */
  archive: { isError: boolean; days: number; rowPoints: number };
}

/**
 * The caption under a line's title, never coloured (2026-11-23). The absence has three names (DESIGN →
 * The Absence-Has-Three-Names Rule): a failed read, no days in the archive yet, not enough for this row.
 */
export function describeLineCaption({ grain, unit, points, todayIso, currentYear, archive }: LineCaptionInput): string {
  if (grain === 'monthly') {
    if (!currentYear) return 'Mensile';
    if (archive.isError) return 'Mensile · archivio giornaliero non letto';
    if (archive.days === 0) return "Mensile · l'archivio giornaliero non ha ancora giorni";
    return `Mensile · ${archive.rowPoints} giorni nell'archivio per questa riga, ne servono ${MIN_DAILY_POINTS}`;
  }
  const parts = [`Giornaliero dal ${formatDayMonth(points[0]?.iso ?? todayIso)}`];
  const sinceMonthStart = monthToDate(points, todayIso, unit === 'price' ? 'ratio' : 'difference');
  if (sinceMonthStart !== null) {
    if (unit === 'price') parts.push(`Da inizio mese: ${formatSignedPercentIt(sinceMonthStart, 1)}`);
    else if (unit === 'value') parts.push(`Da inizio mese: ${formatSignedEuro(sinceMonthStart, true)}`);
    else parts.push(`Da inizio mese: ${formatPointsMove(sinceMonthStart)} punti`);
  }
  // A weight is no price: its points have no swing (choice j).
  const swing = unit === 'weight' ? null : dailySwing(points);
  if (swing) {
    if (swing.rangePct !== null) parts.push(`Escursione ${formatNumberIt(swing.rangePct, 1)}%`);
    parts.push(`peggior giorno ${formatSignedPercentIt(swing.worst.pct, 1)} il ${formatDayMonth(swing.worst.iso)}`);
    parts.push(`migliore ${formatSignedPercentIt(swing.best.pct, 1)} il ${formatDayMonth(swing.best.iso)}`);
  }
  // A value includes what was bought and sold: said once, at the end.
  return `${parts.join(' · ')}${unit === 'value' ? ', operazioni comprese' : ''}`;
}

/** The euro bought and sold on one Italian day, at the trades' prices. */
export interface DayTrades {
  boughtEur: number;
  soldEur: number;
}

/**
 * An instrument's trades by Italian day, for the marks of a daily line (decision 103: a daily point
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
