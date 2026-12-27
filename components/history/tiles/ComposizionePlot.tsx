'use client';

/**
 * Composizione's stacked area, a chunk of its own with recharts (2026-12): the tile keeps the toggle,
 * the reading, the legend and the box this fills.
 */

import { useReducedMotion } from 'framer-motion';
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from '@/components/ui/charts/recharts';
import { CHART_TICK_STYLE } from '@/components/cashflow/costCenterStyles';
import { formatCurrency, formatPercentage } from '@/lib/services/chartService';
import {
  formatPeriodLabel,
  resolveBandColor,
  shareKey,
  valueKey,
  type CompositionBand,
  type CompositionCut,
  type CompositionRow,
  type CompositionSeries,
} from '@/lib/utils/historyComposition';

export interface ComposizionePlotProps {
  cut: CompositionCut;
  series: CompositionSeries;
  chartColors: string[];
  isMobile: boolean;
  /** `buildChartAriaLabel(cut, series)`. */
  ariaLabel: string;
}

/** Tooltip surface tokens. Module-level `as const`: a fresh literal per render re-mounts it. */
const TOOLTIP_CONTENT_STYLE = {
  backgroundColor: 'var(--card)',
  border: '1px solid var(--border)',
  borderRadius: 'var(--costume-control-frame-radius, 8px)',
  padding: '12px',
  boxShadow: '0 4px 12px rgba(0,0,0,0.15)',
} as const;

interface CompositionTooltipProps {
  active?: boolean;
  payload?: Array<{ payload?: CompositionRow }>;
  bands: CompositionBand[];
  chartColors: string[];
}

/**
 * The month's balance sheet, not a list of series: the total first, the rows ranked by share,
 * empty bands dropped, both units on every row.
 */
function CompositionTooltip({ active, payload, bands, chartColors }: CompositionTooltipProps) {
  const row = payload?.[0]?.payload;
  if (!active || !row) return null;

  const entries = bands
    .map((band) => ({ band, share: (row[shareKey(band.key)] as number) ?? 0, value: (row[valueKey(band.key)] as number) ?? 0 }))
    .filter((entry) => entry.share > 0.05)
    .sort((a, b) => b.share - a.share);

  return (
    <div style={TOOLTIP_CONTENT_STYLE}>
      <p className="text-[13px] font-semibold text-card-foreground">{formatPeriodLabel(row.month as number, row.year as number)}</p>
      <p className="mt-0.5 font-mono text-[13px] tabular-nums text-card-foreground">{formatCurrency(row.totalNetWorth as number)}</p>
      <div className="mt-2 space-y-1 border-t border-border pt-2">
        {entries.map(({ band, share, value }) => (
          <div key={band.key} className="flex items-center gap-2 text-[12px]">
            <span className="h-2 w-2 shrink-0 rounded-[2px]" style={{ background: resolveBandColor(band, chartColors) }} />
            <span className="min-w-0 flex-1 truncate text-muted-foreground">{band.label}</span>
            <span className="shrink-0 font-mono tabular-nums text-card-foreground">{formatCurrency(value)}</span>
            <span className="w-14 shrink-0 text-right font-mono tabular-nums text-muted-foreground">{formatPercentage(share, 1)}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

export function ComposizionePlot({ cut, series, chartColors, isMobile, ariaLabel }: ComposizionePlotProps) {
  const prefersReducedMotion = useReducedMotion();

  return (
    <ResponsiveContainer key={cut} width="100%" height="100%">
      <AreaChart
        data={series.rows}
        // `right` reserves room for the last tick, centred on the plot's right edge; `left`
        // stays at 0 — a negative margin clips "100%" to "0%", a wrong number, not a cropped one.
        margin={{ top: 4, right: 20, left: 0, bottom: 0 }}
        role="img"
        aria-label={ariaLabel}
        accessibilityLayer={false}
      >
        <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
        <XAxis dataKey="date" tick={CHART_TICK_STYLE} axisLine={false} tickLine={false} interval="preserveStartEnd" minTickGap={isMobile ? 40 : 24} />
        <YAxis domain={[0, 100]} ticks={[0, 25, 50, 75, 100]} tickFormatter={(value: number) => `${value}%`} tick={CHART_TICK_STYLE} axisLine={false} tickLine={false} width={isMobile ? 44 : 48} />
        <Tooltip cursor={{ stroke: 'var(--border)', strokeWidth: 1 }} content={<CompositionTooltip bands={series.bands} chartColors={chartColors} />} />
        {series.bands.map((band) => {
          const color = resolveBandColor(band, chartColors);
          return (
            <Area
              key={band.key}
              type="monotone"
              dataKey={shareKey(band.key)}
              name={band.label}
              // The stack is what makes this a composition; safe because no band can be negative.
              stackId="composition"
              stroke={color}
              fill={color}
              fillOpacity={0.75}
              strokeWidth={1}
              isAnimationActive={!prefersReducedMotion}
              animationDuration={600}
              animationEasing="ease-out"
            />
          );
        })}
      </AreaChart>
    </ResponsiveContainer>
  );
}
