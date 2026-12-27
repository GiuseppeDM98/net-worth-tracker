'use client';

/**
 * The trend of the instruments ticked in «Valore per strumento», a chunk of its own with recharts
 * (2026-12): the tile holds the selection, its figures and the box this fills.
 */

import { useReducedMotion } from 'framer-motion';
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from '@/components/ui/charts/recharts';
import { CHART_TICK_STYLE } from '@/components/cashflow/costCenterStyles';
import { MONTH_NAMES_SHORT } from '@/lib/utils/period';
import { isFlowDominated, type SelectedAssetTrendPoint } from '@/lib/utils/snapshotAssetBreakdown';
import { cachedFormatCurrencyEUR } from '@/lib/utils/formatters';
import { formatCurrency } from '@/lib/services/chartService';
import { formatCurrencyTick } from '@/lib/utils/chartTicks';
import { signTextClass } from '@/lib/utils/metricColors';
import { cn } from '@/lib/utils';

export interface ValoreStrumentoPlotProps {
  /** Two points or more: the tile draws nothing under that. */
  trend: SelectedAssetTrendPoint[];
  ariaLabel: string;
}

const signed = (value: number) => `${value >= 0 ? '+' : '−'}${cachedFormatCurrencyEUR(Math.abs(value), true)}`;

/**
 * A signed effect; a zero is a dash (nothing moved), never «+0 €». A `flow` (the quantity effect:
 * buys, sells, deposits) keeps the typographic sign but no colour — it is neither a gain nor a loss.
 */
function Effect({ value, className, flow = false }: { value: number | null; className?: string; flow?: boolean }) {
  if (value === null || Math.abs(value) < 0.5) return <span className={cn('text-muted-foreground', className)}>—</span>;
  return <span className={cn(flow ? 'text-foreground' : signTextClass(value), className)}>{signed(value)}</span>;
}

/** `2026-7` → «lug 26», the trend axis' tick; the tooltip keeps the full label. */
function shortTick(key: string): string {
  const [year, month] = key.split('-').map(Number);
  return `${MONTH_NAMES_SHORT[month - 1].toLowerCase()} ${String(year).slice(2)}`;
}

const TOOLTIP_CONTENT_STYLE = {
  backgroundColor: 'var(--card)',
  border: '1px solid var(--border)',
  borderRadius: 'var(--costume-control-frame-radius, 8px)',
  padding: '8px 10px',
  boxShadow: '0 4px 12px rgba(0,0,0,0.15)',
} as const;

interface TrendTooltipProps {
  active?: boolean;
  payload?: Array<{ payload: SelectedAssetTrendPoint }>;
}

/** The selection's value in the hovered month and, from the second month on, its change split into price and quantity. */
function TrendTooltip({ active, payload }: TrendTooltipProps) {
  const point = payload?.[0]?.payload;
  if (!active || !point) return null;
  return (
    <div style={TOOLTIP_CONTENT_STYLE} className="flex flex-col gap-1 text-[11px]">
      <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">{point.label}</span>
      <span className="font-mono text-[13px] font-semibold tabular-nums text-card-foreground">{formatCurrency(point.total)}</span>
      {point.delta !== null && (
        <div className="flex flex-col gap-0.5 border-t border-border pt-1 text-muted-foreground">
          <span>
            su {point.previousLabel?.toLowerCase()} <Effect value={point.delta} flow={isFlowDominated(point)} className="font-mono font-semibold tabular-nums" />
          </span>
          <span>
            prezzo <Effect value={point.priceEffect} className="font-mono tabular-nums" /> · quantità <Effect value={point.quantityEffect} flow className="font-mono tabular-nums" />
          </span>
        </div>
      )}
    </div>
  );
}

export function ValoreStrumentoPlot({ trend, ariaLabel }: ValoreStrumentoPlotProps) {
  const prefersReducedMotion = useReducedMotion();

  return (
    <ResponsiveContainer width="100%" height="100%">
      <LineChart data={trend} margin={{ top: 8, right: 24, left: 0, bottom: 0 }} role="img" aria-label={ariaLabel} accessibilityLayer={false}>
        <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
        <XAxis dataKey="key" tickFormatter={shortTick} tick={CHART_TICK_STYLE} axisLine={false} tickLine={false} interval="preserveStartEnd" minTickGap={32} />
        <YAxis tickFormatter={(value: number) => formatCurrencyTick(value)} tick={CHART_TICK_STYLE} axisLine={false} tickLine={false} width="auto" domain={[(dataMin: number) => Math.min(0, dataMin), 'auto']} />
        <Tooltip content={<TrendTooltip />} cursor={{ stroke: 'var(--foreground)', strokeOpacity: 0.25, strokeWidth: 1 }} />
        <Line type="monotone" dataKey="total" name="Selezione" stroke="var(--chart-1)" strokeWidth={2} dot={false} activeDot={{ r: 4, strokeWidth: 1.5, stroke: 'var(--foreground)', fill: 'var(--chart-1)' }} isAnimationActive={!prefersReducedMotion} animationDuration={600} animationEasing="ease-out" />
      </LineChart>
    </ResponsiveContainer>
  );
}
