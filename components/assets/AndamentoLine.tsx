'use client';

/**
 * The selected row's line (Patrimonio › Andamento, 2026-11-29; two grains since 2026-11-30, months and then days
 * in one line on a past year and «Storico» since 2027-01-01): the points
 * the TAB built — an instrument's unit price or value, a class's weight or value — drawn on a time axis,
 * with the caption it chose under the title. A month without a point is a gap, never a bridge. Recharts
 * through the ONE door, with its own tooltip (DESIGN.md → The Hover Reading Rule: chart-hover is for the
 * hand-drawn charts). A month — or, on a daily line, a day — with trades is a triangle instead of a dot
 * (▼ when it sold more than it bought, ▲ otherwise) and its tooltip adds the amounts (owner, 2026-11-29).
 */
import { SegmentedPill } from '@/components/ui/segmented-pill';
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from '@/components/ui/charts/recharts';
import { CHART_TIP_DRESS } from '@/components/ui/charts/chartTip';
import type { AndamentoCell, AndamentoMeasure } from '@/lib/utils/andamentoMatrix';
import { formatDayMonth, type DayTrades, type LineGrain, type LineShape, type LineUnit, type PlacedTrades, type SeriesPoint } from '@/lib/utils/andamentoDaily';
import { useChartColors } from '@/lib/hooks/useChartColors';
import { CHART_TICK_STYLE } from '@/components/cashflow/costCenterStyles';
import { formatCurrency, formatNumberIt } from '@/lib/utils/formatters';
import { formatCurrencyTick, formatTickNumber } from '@/lib/utils/chartTicks';
import { columnLabel, describeMonthTrades, MONTH_ABBR } from '@/components/assets/andamentoCells';

/** The reader's choice of grain (owner, 2026-11-30): «Giornaliero» or «Mensile», above the line. */
export interface GrainSwitch {
  value: LineGrain;
  onChange(next: LineGrain): void;
  /** One per line on screen: the opened rows of a phone each carry their own. */
  layoutId: string;
}

const GRAIN_OPTIONS = [
  { value: 'daily', label: 'Giornaliero' },
  { value: 'monthly', label: 'Mensile' },
] as const;

export interface AndamentoLineProps {
  label: string;
  /** «Prezzo unitario», «Valore» or «Peso». */
  title: string;
  points: LinePoint[];
  shape: LineShape;
  /** Under the title, never coloured; null while the daily read is awaited — a wait is not an absence. */
  caption: string | null;
  unit: LineUnit;
  /** A sentence under the caption: what has no market price draws its value. */
  note?: string | null;
  /** Present when the archive was read: the choice between the days and the months. */
  grainSwitch?: GrainSwitch;
  height?: number;
}

const TOOLTIP_CONTENT_STYLE = {
  ...CHART_TIP_DRESS,
  color: 'var(--card-foreground)',
  fontSize: 12,
} as const;
const TOOLTIP_LABEL_STYLE = { fontWeight: 600, color: 'var(--card-foreground)' } as const;
const TOOLTIP_ITEM_STYLE = { color: 'var(--card-foreground)', fontFamily: 'var(--font-geist-mono)' } as const;
/** 20 on the right: the last month can be a tick, and the svg cut it (doc/guide/grafici.md § Recharts). */
const CHART_MARGIN = { top: 8, right: 20, left: 0, bottom: 0 } as const;

/** What the line draws, and how it is titled: the unit price only for an instrument that has one. */
export function describeAndamentoLine(measure: AndamentoMeasure, priced: boolean): { title: string; note: string | null; series: 'unitPrice' | 'value' } {
  if (measure === 'price' && priced) return { title: 'Prezzo unitario', note: null, series: 'unitPrice' };
  if (measure === 'price') return { title: 'Valore', note: 'Senza prezzo di mercato: la linea è il valore.', series: 'value' };
  return { title: 'Valore', note: null, series: 'value' };
}

/** The title of a line by what it draws. */
export function lineTitle(unit: LineUnit): string {
  return unit === 'price' ? 'Prezzo unitario' : unit === 'weight' ? 'Peso' : 'Valore';
}

export interface LinePoint {
  /** The month's label on a monthly point, «12 feb» on a day («12 feb 2027» on a past year and «Storico»): the tooltip's head. */
  month: string;
  point: number | null;
  /** «Venduti … · Comprati …» on a month or a day with trades, else null. */
  trades: string | null;
  /** 'sell' when the month sold more than it bought. */
  mark: 'sell' | 'buy' | null;
  /** YYYY-MM-DD: the day, or the month's last day on a monthly point (the time axis reads it). */
  iso: string;
  /** A day's point has no dot, unless it stands `alone` between two breaks: a line of one point draws nothing. */
  daily?: boolean;
  alone?: boolean;
}

const lastDayIso = (year: number, month: number) =>
  `${year}-${String(month).padStart(2, '0')}-${String(new Date(Date.UTC(year, month, 0)).getUTCDate()).padStart(2, '0')}`;

/** A day at noon UTC: no timezone moves it across a date. */
const noonOf = (iso: string): number => Date.parse(`${iso}T12:00:00Z`);

/** The point of a month or a day: a dot (monthly only), or a triangle on one with trades. */
function LineDot(props: { cx?: number; cy?: number; payload?: LinePoint; index?: number; active?: boolean; color: string }) {
  // The line's colour comes in as a prop: Recharts hands the hovered point a white stroke of its own.
  const { cx, cy, payload, index, active = false, color: stroke } = props;
  if (cx === undefined || cy === undefined || !payload || payload.point === null) return <g key={index} />;
  if (payload.mark === null) {
    // A daily line has no dots: ninety of them are a wall, not a line. The hovered day still shows one.
    if (payload.daily && !payload.alone && !active) return <g key={index} />;
    return <circle key={index} cx={cx} cy={cy} r={active ? 4 : 2.5} fill={active ? stroke : 'var(--card)'} stroke={stroke} strokeWidth={1.5} />;
  }
  const s = active ? 8 : 6.5;
  const path = payload.mark === 'sell' ? `M${cx - s},${cy - s * 0.8} L${cx + s},${cy - s * 0.8} L${cx},${cy + s * 0.9} Z` : `M${cx - s},${cy + s * 0.8} L${cx + s},${cy + s * 0.8} L${cx},${cy - s * 0.9} Z`;
  return <path key={index} d={path} fill={stroke} stroke="var(--card)" strokeWidth={1} data-trade-mark={payload.mark} />;
}

function LineTooltip({ active, payload, title, unit }: { active?: boolean; payload?: Array<{ payload: LinePoint }>; title: string; unit: LineUnit }) {
  const entry = payload?.[0]?.payload;
  if (!active || !entry || entry.point === null) return null;
  return (
    <div style={TOOLTIP_CONTENT_STYLE} className="flex flex-col gap-0.5 px-2.5 py-1.5">
      <span style={TOOLTIP_LABEL_STYLE}>{entry.month}</span>
      <span style={TOOLTIP_ITEM_STYLE}>
        {title}: {unit === 'weight' ? `${formatNumberIt(entry.point, 1)}%` : formatCurrency(entry.point)}
      </span>
      {entry.trades && <span style={TOOLTIP_ITEM_STYLE}>{entry.trades}</span>}
    </div>
  );
}

/** The instrument's monthly points as the matrix's cells give them: the series of the measure, and a month's trades with their mark. */
export function buildAndamentoLinePoints(cells: readonly AndamentoCell[], measure: AndamentoMeasure, priced: boolean, history: boolean): LinePoint[] {
  const { series } = describeAndamentoLine(measure, priced);
  return cells.map((cell) => {
    const trades = describeMonthTrades(cell);
    return {
      month: columnLabel(cell, history),
      point: cell[series],
      trades: trades?.trades ?? null,
      mark: trades ? (cell.soldEur > cell.boughtEur ? 'sell' : 'buy') : null,
      iso: lastDayIso(cell.year, cell.month),
    };
  });
}

/**
 * The line the tab chose, as drawn points: a monthly series takes its label and its trade mark from the
 * row's cells (found by month); a daily one is labelled by the day and takes the mark of the trades of
 * THAT day (owner, 2026-11-29). A class has neither.
 */
export function drawSeries(
  series: readonly SeriesPoint[],
  grain: LineGrain,
  options: { history: boolean; cells?: readonly AndamentoCell[]; dayTrades?: ReadonlyMap<string, DayTrades> },
): LinePoint[] {
  return series.map((entry) => {
    const [year, month] = entry.iso.split('-').map(Number);
    if (grain === 'monthly') {
      const cell = options.cells?.find((candidate) => candidate.year === year && candidate.month === month);
      const trades = cell ? describeMonthTrades(cell) : null;
      return {
        month: columnLabel({ year, month }, options.history),
        point: entry.value,
        trades: trades?.trades ?? null,
        mark: cell && trades ? (cell.soldEur > cell.boughtEur ? 'sell' : 'buy') : null,
        iso: entry.iso,
      };
    }
    const day = options.dayTrades?.get(entry.iso);
    const trades = day ? describeMonthTrades({ traded: true, soldEur: day.soldEur, boughtEur: day.boughtEur, grossValueDelta: null }) : null;
    return {
      month: formatDayMonth(entry.iso),
      point: entry.value,
      trades: trades?.trades ?? null,
      mark: day && trades ? (day.soldEur > day.boughtEur ? 'sell' : 'buy') : null,
      iso: entry.iso,
      daily: true,
    };
  });
}

/**
 * A past year's or «Storico»'s line as drawn points (owner, 2027-01-01): before `firstDay` the months, as above;
 * from it the days, each named with its year, with the trades placed on them. A trade marked on another day's point
 * says its own day.
 */
export function drawPeriodSeries(
  series: readonly SeriesPoint[],
  firstDay: string,
  options: { history: boolean; cells?: readonly AndamentoCell[]; placed?: ReadonlyMap<string, readonly PlacedTrades[]> },
): LinePoint[] {
  const months = drawSeries(series.filter((entry) => entry.iso < firstDay), 'monthly', options);
  const days = series.slice(months.length).map((entry, index): LinePoint => {
    const trades = options.placed?.get(entry.iso) ?? [];
    const words = trades.flatMap((day) => {
      const amounts = describeMonthTrades({ traded: true, soldEur: day.soldEur, boughtEur: day.boughtEur, grossValueDelta: null });
      if (!amounts) return [];
      return day.iso === entry.iso ? [amounts.trades] : [`${formatDayMonth(day.iso, true)}: ${amounts.trades}`];
    });
    const isSale = trades.reduce((sum, day) => sum + day.soldEur - day.boughtEur, 0) > 0;
    const at = months.length + index;
    return {
      month: formatDayMonth(entry.iso, true),
      point: entry.value,
      trades: words.length > 0 ? words.join(' · ') : null,
      mark: words.length > 0 ? (isSale ? 'sell' : 'buy') : null,
      iso: entry.iso,
      daily: true,
      alone: (series[at - 1]?.value ?? null) === null && (series[at + 1]?.value ?? null) === null,
    };
  });
  return [...months, ...days];
}

/**
 * The axis: a year's twelve months when the monthly points all sit in one year, else the points' own
 * span; the ticks are thinned when a long history would crowd them.
 *
 * WHERE a tick sits follows the grain (2026-12-07). A monthly point is its month's LAST day, so a
 * monthly line's ticks are the month ends, each named by its month: the tick under a point says that
 * point's month. On the month starts, August's point (31 August) stood on «set» (1 September) and the
 * owner read «Ago» hovering September. A daily line keeps the month starts — the days after a tick
 * are that month's. A line of months and then days keeps the month ends: one rule on one axis, and its first
 * ticks stand under its monthly points.
 */
export function lineAxis(data: ReadonlyArray<LinePoint & { time: number }>, shape: LineShape): { domain: [number, number]; ticks: number[]; format: (time: number) => string } {
  const first = data[0].time;
  const last = data[data.length - 1].time;
  const firstYear = new Date(first).getUTCFullYear();
  const monthly = shape !== 'daily';
  const wholeYear = monthly && firstYear === new Date(last).getUTCFullYear();
  const domain: [number, number] = wholeYear ? [Date.UTC(firstYear, 0, 1, 12), Date.UTC(firstYear, 11, 31, 12)] : [first, last];
  const months: number[] = [];
  const cursor = new Date(domain[0]);
  let year = cursor.getUTCFullYear();
  let month = monthly || cursor.getUTCDate() === 1 ? cursor.getUTCMonth() : cursor.getUTCMonth() + 1;
  for (;;) {
    // Day 0 of the next month is this month's last day.
    const time = monthly ? Date.UTC(year, month + 1, 0, 12) : Date.UTC(year, month, 1, 12);
    if (time > domain[1]) break;
    months.push(time);
    month += 1;
    if (month === 12) {
      month = 0;
      year += 1;
    }
  }
  const step = Math.max(1, Math.ceil(months.length / 8));
  const thinned = months.filter((_, index) => index % step === 0);
  // Under two month starts the axis would have nothing to say: the line's two ends stand in.
  const ticks = thinned.length >= 2 ? thinned : [first, last];
  const multiYear = new Date(domain[1]).getUTCFullYear() !== new Date(domain[0]).getUTCFullYear();
  const format = (time: number) => {
    const date = new Date(time);
    const name = MONTH_ABBR[date.getUTCMonth()].toLowerCase();
    if (!monthly && date.getUTCDate() !== 1) return `${date.getUTCDate()} ${name}`;
    return multiYear ? `${name} ${String(date.getUTCFullYear()).slice(2)}` : name;
  };
  return { domain, ticks, format };
}

export function AndamentoLine({ label, title, points, shape, caption, unit, note, grainSwitch, height = 240 }: AndamentoLineProps) {
  const colors = useChartColors();
  const lineColor = colors[0] ?? 'var(--chart-1)';
  const data = points.map((entry) => ({ ...entry, time: noonOf(entry.iso) }));
  const drawn = data.filter((entry) => entry.point !== null);
  const format = (value: number) => (unit === 'weight' ? `${formatTickNumber(value)}%` : formatCurrencyTick(value));
  const read = (value: number) => (unit === 'weight' ? `${formatNumberIt(value, 1)}%` : formatCurrency(value));
  const each = (entries: typeof drawn) => entries.map((entry) => `${entry.month} ${read(entry.point as number)}${entry.trades ? ` (${entry.trades})` : ''}`).join(', ');
  const days = drawn.filter((entry) => entry.daily);
  // The days are told by their two ends, the months one by one.
  const summary =
    days.length > 2
      ? [
          each(drawn.filter((entry) => !entry.daily)),
          `${days.length} giorni, dal ${days[0].month} (${read(days[0].point as number)}) al ${days[days.length - 1].month} (${read(days[days.length - 1].point as number)})`,
        ]
          .filter(Boolean)
          .join(', ')
      : each(drawn);
  const axis = data.length > 0 ? lineAxis(data, shape) : null;

  return (
    <div className="flex flex-col gap-1.5">
      <p className="text-[11px] text-muted-foreground">{title}</p>
      {grainSwitch && (
        <SegmentedPill
          options={GRAIN_OPTIONS}
          value={grainSwitch.value}
          onChange={grainSwitch.onChange}
          layoutId={grainSwitch.layoutId}
          ariaLabel="Grana della linea"
          semantics="radio"
          optionClassName="min-h-11 desktop:min-h-0"
          className="w-fit"
        />
      )}
      {caption && (
        <p className="text-[12px] text-muted-foreground" data-line-caption="">
          {caption}
        </p>
      )}
      {note && <p className="text-[12px] text-muted-foreground">{note}</p>}
      <div style={{ height }} role="img" aria-label={`${lineTitle(unit)} di ${label}: ${summary || 'nessun punto'}`}>
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={data} margin={CHART_MARGIN} accessibilityLayer={false}>
            <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
            <XAxis
              dataKey="time"
              type="number"
              scale="time"
              domain={axis?.domain ?? ['auto', 'auto']}
              ticks={axis?.ticks}
              // «giu 25» beside «set 25» touched on a phone: a line of months and then days leaves room between two names (5 is the library's).
              minTickGap={shape === 'mixed' ? 14 : 5}
              tickFormatter={axis?.format}
              tick={CHART_TICK_STYLE}
              axisLine={false}
              tickLine={false}
            />
            <YAxis tick={CHART_TICK_STYLE} axisLine={false} tickLine={false} width="auto" tickFormatter={format} domain={['auto', 'auto']} />
            <Tooltip content={<LineTooltip title={lineTitle(unit)} unit={unit} />} />
            <Line
              type="monotone"
              dataKey="point"
              stroke={lineColor}
              strokeWidth={2}
              dot={<LineDot color={lineColor} />}
              // The hovered point keeps its shape, larger: a triangle stays a triangle.
              activeDot={(props: object) => <LineDot {...props} color={lineColor} active />}
              connectNulls={false}
              isAnimationActive={false}
            />
          </LineChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
