'use client';

/**
 * The selected instrument's line over the year's months (Patrimonio › Andamento, 2026-11-29): its unit
 * price in «Prezzo %», its value in «Valore €» — and the value in «Prezzo %» too for what has no market
 * price, which says so. A month without a point is a gap, never a bridge. Recharts through the ONE door,
 * with its own tooltip (DESIGN.md → The Hover Reading Rule: chart-hover is for the hand-drawn charts).
 * A month with trades is a triangle instead of a dot — ▼ when it sold more than it bought, ▲ otherwise —
 * and its tooltip adds the amounts (owner, 2026-11-29), in both measures.
 */
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from '@/components/ui/charts/recharts';
import type { AndamentoCell, AndamentoMeasure } from '@/lib/utils/andamentoMatrix';
import { useChartColors } from '@/lib/hooks/useChartColors';
import { CHART_TICK_STYLE } from '@/components/cashflow/costCenterStyles';
import { formatCurrency, formatNumberIt } from '@/lib/utils/formatters';
import { columnLabel, describeMonthTrades } from '@/components/assets/andamentoCells';

export interface AndamentoLineProps {
  label: string;
  measure: AndamentoMeasure;
  cells: AndamentoCell[];
  priced: boolean;
  /** Over «Storico» the axis names the year too («Gen 25»). */
  history?: boolean;
  height?: number;
}

const TOOLTIP_CONTENT_STYLE = {
  backgroundColor: 'var(--card)',
  border: '1px solid var(--border)',
  color: 'var(--card-foreground)',
  fontSize: 12,
  borderRadius: 'var(--costume-control-frame-radius, 8px)',
} as const;
const TOOLTIP_LABEL_STYLE = { fontWeight: 600, color: 'var(--card-foreground)' } as const;
const TOOLTIP_ITEM_STYLE = { color: 'var(--card-foreground)', fontFamily: 'var(--font-geist-mono)' } as const;
const CHART_MARGIN = { top: 8, right: 8, left: 0, bottom: 0 } as const;

/** «12,3 k€» on the axis: four figures in 11px mono, whatever the instrument's size. */
function formatAxisEuro(value: number): string {
  const magnitude = Math.abs(value);
  const sign = value < 0 ? '−' : '';
  if (magnitude >= 1000) return `${sign}${formatNumberIt(magnitude / 1000, magnitude >= 100_000 ? 0 : 1)} k€`;
  return `${sign}${formatNumberIt(magnitude, magnitude >= 100 ? 0 : 2)} €`;
}

/** What the line draws, and how it is titled: the unit price only for an instrument that has one. */
export function describeAndamentoLine(measure: AndamentoMeasure, priced: boolean): { title: string; note: string | null; series: 'unitPrice' | 'value' } {
  if (measure === 'price' && priced) return { title: 'Prezzo unitario', note: null, series: 'unitPrice' };
  if (measure === 'price') return { title: 'Valore', note: 'Senza prezzo di mercato: la linea è il valore.', series: 'value' };
  return { title: 'Valore', note: null, series: 'value' };
}

export interface LinePoint {
  month: string;
  point: number | null;
  /** «Venduti … · Comprati …» on a month with trades, else null. */
  trades: string | null;
  /** 'sell' when the month sold more than it bought. */
  mark: 'sell' | 'buy' | null;
}

/** The point of a month: a dot, or a triangle on a month with trades. */
function LineDot(props: { cx?: number; cy?: number; payload?: LinePoint; index?: number; active?: boolean; color: string }) {
  // The line's colour comes in as a prop: Recharts hands the hovered point a white stroke of its own.
  const { cx, cy, payload, index, active = false, color: stroke } = props;
  if (cx === undefined || cy === undefined || !payload || payload.point === null) return <g key={index} />;
  if (payload.mark === null) return <circle key={index} cx={cx} cy={cy} r={active ? 4 : 2.5} fill={active ? stroke : 'var(--card)'} stroke={stroke} strokeWidth={1.5} />;
  const s = active ? 8 : 6.5;
  const path = payload.mark === 'sell' ? `M${cx - s},${cy - s * 0.8} L${cx + s},${cy - s * 0.8} L${cx},${cy + s * 0.9} Z` : `M${cx - s},${cy + s * 0.8} L${cx + s},${cy + s * 0.8} L${cx},${cy - s * 0.9} Z`;
  return <path key={index} d={path} fill={stroke} stroke="var(--card)" strokeWidth={1} data-trade-mark={payload.mark} />;
}

function LineTooltip({ active, payload, label, title }: { active?: boolean; payload?: Array<{ payload: LinePoint }>; label?: string; title: string }) {
  const entry = payload?.[0]?.payload;
  if (!active || !entry || entry.point === null) return null;
  return (
    <div style={TOOLTIP_CONTENT_STYLE} className="flex flex-col gap-0.5 px-2.5 py-1.5">
      <span style={TOOLTIP_LABEL_STYLE}>{label}</span>
      <span style={TOOLTIP_ITEM_STYLE}>
        {title}: {formatCurrency(entry.point)}
      </span>
      {entry.trades && <span style={TOOLTIP_ITEM_STYLE}>{entry.trades}</span>}
    </div>
  );
}

/** The line's points: the series of the measure, and a month's trades with their mark. */
export function buildAndamentoLinePoints(cells: readonly AndamentoCell[], measure: AndamentoMeasure, priced: boolean, history: boolean): LinePoint[] {
  const { series } = describeAndamentoLine(measure, priced);
  return cells.map((cell) => {
    const trades = describeMonthTrades(cell);
    return {
      month: columnLabel(cell, history),
      point: cell[series],
      trades: trades?.trades ?? null,
      mark: trades ? (cell.soldEur > cell.boughtEur ? 'sell' : 'buy') : null,
    };
  });
}

export function AndamentoLine({ label, measure, cells, priced, history = false, height = 240 }: AndamentoLineProps) {
  const colors = useChartColors();
  const lineColor = colors[0] ?? 'var(--chart-1)';
  const { title, note } = describeAndamentoLine(measure, priced);
  const data = buildAndamentoLinePoints(cells, measure, priced, history);
  const points = data.filter((entry) => entry.point !== null);
  const summary = points
    .map((entry) => `${entry.month} ${formatCurrency(entry.point as number)}${entry.trades ? ` (${entry.trades})` : ''}`)
    .join(', ');

  return (
    <div className="flex flex-col gap-1.5">
      <p className="text-[11px] text-muted-foreground">{title}</p>
      {note && <p className="text-[12px] text-muted-foreground">{note}</p>}
      <div style={{ height }} role="img" aria-label={`${title} di ${label}: ${summary || (history ? 'nessun punto' : 'nessun punto nell’anno')}`}>
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={data} margin={CHART_MARGIN} accessibilityLayer={false}>
            <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
            <XAxis dataKey="month" tick={CHART_TICK_STYLE} axisLine={false} tickLine={false} interval="preserveStartEnd" />
            <YAxis tick={CHART_TICK_STYLE} axisLine={false} tickLine={false} width={56} tickFormatter={formatAxisEuro} domain={['auto', 'auto']} />
            <Tooltip content={<LineTooltip title={title} />} />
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
