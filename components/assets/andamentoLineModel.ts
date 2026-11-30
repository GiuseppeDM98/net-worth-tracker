/**
 * What the selected row's line says and draws (Patrimonio › Andamento, 2026-11-30): the tab builds the
 * points, the line only draws them. On the current year a line is DAILY when the archive holds at least
 * `MIN_DAILY_POINTS` days for the row, MONTHLY otherwise, and the caption says which and why; a past
 * year and «Storico» are monthly. What has no market price draws its value, never a price (decision 53).
 * While the archive is read the line is the monthly one with no caption: a wait is not an absence (DESIGN →
 * The Absence-Has-Three-Names Rule); the grain and the caption are chosen when the read settles.
 */
import type { AndamentoMeasure, AndamentoRow, ClassRow } from '@/lib/utils/andamentoMatrix';
import type { AndamentoTrade } from '@/lib/utils/andamentoMatrix';
import type { DailyPoint } from '@/lib/utils/dailySnapshot';
import {
  chooseLine,
  classDailyLine,
  describeLineCaption,
  formatDayMonth,
  instrumentDailyLine,
  monthlyLine,
  tradesByDay,
  type LineGrain,
  type LineUnit,
} from '@/lib/utils/andamentoDaily';
import { drawSeries, lineTitle, type LinePoint } from '@/components/assets/AndamentoLine';

export interface LineModel {
  title: string;
  unit: LineUnit;
  grain: LineGrain;
  caption: string | null;
  note: string | null;
  points: LinePoint[];
  /** The reader may choose the grain: the archive was read (the current year, no failure), so there is a choice to make. */
  switchable: boolean;
}

/** What the tab knows of the daily archive. `enabled` is false on a past year and over «Storico»: nothing was read. */
export interface DailyArchive {
  enabled: boolean;
  points: readonly DailyPoint[];
  isPending: boolean;
  isError: boolean;
}

interface LineContext {
  /** The tab's period: a year, or `'all'` for «Storico». */
  period: number | 'all';
  todayIso: string;
  archive: DailyArchive;
  /** The reader's choice (owner, 2026-11-30): `'monthly'` draws the months only, whatever the archive holds. */
  grain: 'daily' | 'monthly';
}

const DAY_MS = 86_400_000;

function chooseFor(context: LineContext, unit: LineUnit, monthly: ReturnType<typeof monthlyLine>, daily: ReturnType<typeof classDailyLine>) {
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
        currentYear: archive.enabled,
        archive: { isError: archive.isError, days: archive.points.length, rowPoints: daily.length },
      });
  return { ...chosen, caption };
}

/** An instrument's line. `measure` is the tab's; a row with no market price draws its value under both (decision 53). */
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
  const daily = instrumentDailyLine(context.archive.points, row.id, unit);
  const chosen = chooseFor(context, unit, monthly, daily);
  return {
    title: lineTitle(unit),
    unit,
    grain: chosen.grain,
    caption: chosen.caption,
    switchable: context.archive.enabled && !context.archive.isError,
    note: measure === 'price' && !row.priced ? 'Senza prezzo di mercato: la linea è il valore.' : null,
    points: drawSeries(chosen.points, chosen.grain, {
      history: context.period === 'all',
      cells: row.cells,
      dayTrades: tradesByDay(context.trades, row.id),
    }),
  };
}

/** A class's line: its weight or its value, no trades. */
export function buildClassLine(row: ClassRow, measure: 'weight' | 'value', context: LineContext): LineModel {
  const year = context.period === 'all' ? 0 : context.period;
  const monthly = monthlyLine(
    year,
    row.cells.map((cell) => ({ year: cell.year, month: cell.month, value: measure === 'weight' ? cell.weight : cell.value })),
  );
  const daily = classDailyLine(context.archive.points, row.cls, measure);
  const chosen = chooseFor(context, measure, monthly, daily);
  return {
    title: lineTitle(measure),
    unit: measure,
    grain: chosen.grain,
    caption: chosen.caption,
    switchable: context.archive.enabled && !context.archive.isError,
    note: null,
    points: drawSeries(chosen.points, chosen.grain, { history: context.period === 'all' }),
  };
}

/**
 * The title of the line inside an opened row (below `desktop:`): the window it covers — «Ultimi 90 giorni»
 * when it is daily and starts 89 days back, «Dal 12 feb» when daily and shorter, the year (or «Storico») when monthly.
 */
export function rowLineTitle(line: LineModel, todayIso: string, period: number | 'all'): string {
  if (line.grain === 'monthly') return period === 'all' ? 'Storico' : String(period);
  const first = line.points[0]?.iso;
  if (!first) return String(period);
  const back = Math.round((Date.parse(`${todayIso}T12:00:00Z`) - Date.parse(`${first}T12:00:00Z`)) / DAY_MS);
  return back >= 89 ? 'Ultimi 90 giorni' : `Dal ${formatDayMonth(first)}`;
}
