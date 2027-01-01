/**
 * What the selected row's line says and draws (Patrimonio › Andamento, 2026-11-30): the tab builds the
 * points, the line only draws them. On the current year a line is DAILY when the archive holds at least
 * `MIN_DAILY_POINTS` days for the row, MONTHLY otherwise, and the caption says which and why. On a past year and
 * «Storico» it is one line, the months until the row's days begin and the days from there (owner, 2027-01-01). What has no market price draws its value, never a price (owner, 2026-11-23).
 * While the archive is read the line is the monthly one with no caption: a wait is not an absence (DESIGN →
 * The Absence-Has-Three-Names Rule); the grain and the caption are chosen when the read settles.
 */
import type { AndamentoMeasure, AndamentoRow, ClassRow } from '@/lib/utils/andamentoMatrix';
import type { AndamentoTrade } from '@/lib/utils/andamentoMatrix';
import type { DailyArchive } from '@/components/assets/useAndamentoArchive';
import {
  chooseLine,
  classDailyLine,
  describeLineCaption,
  describePeriodCaption,
  formatDayMonth,
  instrumentDailyLine,
  mixedLine,
  monthlyLine,
  placeDayTrades,
  tradesByDay,
  type DayTrades,
  type LineGrain,
  type LineShape,
  type LineUnit,
  type SeriesPoint,
} from '@/lib/utils/andamentoDaily';
import { drawPeriodSeries, drawSeries, lineTitle, type LinePoint } from '@/components/assets/AndamentoLine';

export interface LineModel {
  title: string;
  unit: LineUnit;
  /** Whether the line covers the tab's whole period or a window of the current year: what an opened row titles it by. */
  reach: DailyArchive['reach'];
  shape: LineShape;
  caption: string | null;
  note: string | null;
  points: LinePoint[];
  /** The reader may choose the grain: the archive was asked and did not fail. */
  switchable: boolean;
}

interface LineContext {
  /** The tab's period: a year, or `'all'` for «Storico». */
  period: number | 'all';
  todayIso: string;
  archive: DailyArchive;
  /** The reader's choice (owner, 2026-11-30): `'monthly'` draws the months only, whatever the archive holds. */
  grain: LineGrain;
}

const DAY_MS = 86_400_000;

/** What a row brings to its line beyond its two series: its cells (a month's trades) and its trades by day. A class brings neither. */
interface RowMarks {
  cells?: AndamentoRow['cells'];
  dayTrades?: ReadonlyMap<string, DayTrades>;
}

type DrawnLine = Pick<LineModel, 'shape' | 'caption' | 'points'>;

/** The line of the tab's period: the current year chooses between two, a past year and «Storico» join them. */
function composeLine(context: LineContext, unit: LineUnit, monthly: SeriesPoint[], daily: SeriesPoint[], marks: RowMarks): DrawnLine {
  const history = context.period === 'all';
  if (context.archive.reach === 'window') {
    const { points, grain, caption } = chooseFor(context, unit, monthly, daily);
    return { shape: grain, caption, points: drawSeries(points, grain, { history, ...marks }) };
  }
  const { archive, todayIso } = context;
  const months = (caption: string | null): DrawnLine => ({ shape: 'monthly', caption, points: drawSeries(monthly, 'monthly', { history, ...marks }) });
  if (!archive.enabled) return months('Mensile');
  if (archive.isPending) return months(null);
  if (!archive.isError && context.grain === 'monthly') return months('Mensile');
  // A failed read leaves no day, whatever months did answer: a line with a month missing would not say which.
  const archiveDays = archive.isError ? [] : archive.days.map((point) => point.iso);
  const line = mixedLine(monthly, archive.isError ? [] : daily, archiveDays);
  const caption = describePeriodCaption({ line, unit, todayIso, archive: { isError: archive.isError, firstMonth: archive.firstMonth, days: archiveDays.length } });
  if (line.firstDay === null) return months(caption);
  const until = context.period === 'all' ? todayIso : `${context.period}-12-31`;
  const placed = marks.dayTrades ? placeDayTrades(line.points, line.firstDay, marks.dayTrades, until, archiveDays[archiveDays.length - 1]) : undefined;
  return { shape: line.shape, caption, points: drawPeriodSeries(line.points, line.firstDay, { history, cells: marks.cells, placed }) };
}

/** The current year's line: the days when they are enough and wanted, else the months. */
function chooseFor(context: LineContext, unit: LineUnit, monthly: SeriesPoint[], daily: SeriesPoint[]) {
  const { archive } = context;
  const waiting = archive.enabled && archive.isPending;
  // A failed read leaves no daily line, whatever months did answer: the line is the monthly one and the caption says so.
  const chosen = chooseLine(archive.enabled && !waiting && !archive.isError && context.grain === 'daily' ? daily : [], monthly);
  // Months asked for: the caption is the plain «Mensile» — the archive's state is not what this line is about.
  const caption = waiting
    ? null
    : archive.enabled && !archive.isError && context.grain === 'monthly'
      ? 'Mensile'
      : describeLineCaption({
        grain: chosen.grain,
        unit,
        points: chosen.points,
        todayIso: context.todayIso,
        archiveRead: archive.enabled,
        archive: { isError: archive.isError, days: archive.days.length, rowPoints: daily.length },
      });
  return { ...chosen, caption };
}

/** An instrument's line. `measure` is the tab's; a row with no market price draws its value under both. */
export function buildInstrumentLine(
  row: AndamentoRow,
  measure: AndamentoMeasure,
  context: LineContext & { trades: readonly AndamentoTrade[] | null },
): LineModel {
  const unit: 'price' | 'value' = row.priced ? measure : 'value';
  const year = context.period === 'all' ? 0 : context.period;
  const monthly = monthlyLine(
    year,
    row.cells.map((cell) => ({ year: cell.year, month: cell.month, value: unit === 'price' ? cell.unitPrice : cell.value })),
  );
  const daily = instrumentDailyLine(context.archive.days, row.id, unit);
  return {
    title: lineTitle(unit),
    unit,
    reach: context.archive.reach,
    ...composeLine(context, unit, monthly, daily, { cells: row.cells, dayTrades: tradesByDay(context.trades, row.id) }),
    switchable: context.archive.enabled && !context.archive.isError,
    note: measure === 'price' && !row.priced ? 'Senza prezzo di mercato: la linea è il valore.' : null,
  };
}

/** A class's line: its weight or its value, no trades. */
export function buildClassLine(row: ClassRow, measure: 'weight' | 'value', context: LineContext): LineModel {
  const year = context.period === 'all' ? 0 : context.period;
  const monthly = monthlyLine(
    year,
    row.cells.map((cell) => ({ year: cell.year, month: cell.month, value: measure === 'weight' ? cell.weight : cell.value })),
  );
  const daily = classDailyLine(context.archive.days, row.cls, measure);
  return {
    title: lineTitle(measure),
    unit: measure,
    reach: context.archive.reach,
    ...composeLine(context, measure, monthly, daily, {}),
    switchable: context.archive.enabled && !context.archive.isError,
    note: null,
  };
}

/**
 * The title of the line inside an opened row (below `desktop:`): the window it covers — «Ultimi 90 giorni»
 * when it is daily and starts 89 days back, «Dal 12 feb» when daily and shorter, the year when monthly. A past year
 * and «Storico» are named by the period whatever the line is made of: it covers the whole of it.
 */
export function rowLineTitle(line: LineModel, todayIso: string, period: number | 'all'): string {
  if (period === 'all') return 'Storico';
  if (line.shape === 'monthly' || line.reach === 'period') return String(period);
  const first = line.points[0]?.iso;
  if (!first) return String(period);
  const back = Math.round((Date.parse(`${todayIso}T12:00:00Z`) - Date.parse(`${first}T12:00:00Z`)) / DAY_MS);
  return back >= 89 ? 'Ultimi 90 giorni' : `Dal ${formatDayMonth(first)}`;
}
