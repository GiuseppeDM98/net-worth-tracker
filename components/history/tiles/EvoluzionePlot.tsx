'use client';

/**
 * Evoluzione's curve, a chunk of its own with recharts (2026-12): the tile prints the figure, the
 * chips and the reading from the page's first JavaScript; the plot arrives while the browser is idle
 * and draws in the box the tile holds for it.
 *
 * A noted month — the user's note or the app's — is two `ReferenceDot`s, the ring under the dot, drawn
 * by `EvolutionNoteMarker`. Until 2026-12 the Area's `dot` renderer ran for every month on every frame
 * of the entrance to draw nothing on most of them; now the markers stand at their place while the curve rises.
 */

import { useId } from 'react';
import { useReducedMotion } from 'framer-motion';
import { Area, AreaChart, CartesianGrid, ReferenceDot, ResponsiveContainer, Tooltip, XAxis, YAxis } from '@/components/ui/charts/recharts';
import type { EvolutionPoint, GrowthSummary } from '@/lib/utils/storicoSummary';
import { formatPeriodMonth } from '@/lib/utils/storicoNarrative';
import { cachedFormatCurrencyEUR } from '@/lib/utils/formatters';
import { formatCurrencyTick, formatEuroTick } from '@/lib/utils/chartTicks';
import { signTextClass } from '@/lib/utils/metricColors';
import { cn } from '@/lib/utils';
import { AI_GENERATED_EYEBROW_CLASS } from '@/lib/constants/aiAccent';
import { CHART_TICK_STYLE } from '@/components/cashflow/costCenterStyles';

export interface EvoluzionePlotProps {
  /** Chronological, with each month's change and notes. */
  points: EvolutionPoint[];
  growth: GrowthSummary;
}

function signed(value: number): string {
  return `${value >= 0 ? '+' : '−'}${cachedFormatCurrencyEUR(Math.abs(value), true)}`;
}

const MONTH_NOTE_RING = { alone: 5.5, aroundDot: 8, stroke: 1.5 } as const;

/** A note is a marker on the line: the user's a filled amber dot, the app's a hollow ring (the AI's accent while the words are the model's). A month without one draws nothing. */
export function EvolutionNoteMarker(props: { cx?: number; cy?: number; payload?: EvolutionPoint; layer?: 'ring' | 'note' }) {
  const { cx, cy, payload, layer } = props;
  if (cx === undefined || cy === undefined || !payload) return null;
  const { note, monthNote } = payload;
  if (!note && !monthNote) return null;
  return (
    <g>
      {monthNote && layer !== 'note' && (
        <circle
          cx={cx}
          cy={cy}
          r={note ? MONTH_NOTE_RING.aroundDot : MONTH_NOTE_RING.alone}
          fill="var(--card)"
          stroke={monthNote.accented ? 'var(--ai-accent)' : 'var(--muted-foreground)'}
          strokeWidth={MONTH_NOTE_RING.stroke}
          data-month-note-ring={monthNote.periodKey}
        />
      )}
      {note && layer !== 'ring' && <circle cx={cx} cy={cy} r={4.5} fill="var(--warning-foreground)" stroke="var(--card)" strokeWidth={2} />}
    </g>
  );
}

/**
 * Every ring first, then every amber dot — months are a few pixels apart on a phone, and a ring drawn
 * month by month covered the dot of the month before. Recharts draws a `ReferenceDot` into the group of
 * its `zIndex` and appends there what mounts later: with one value, a ring whose note is read after the
 * curve is drawn would land over the dots already there.
 */
const NOTE_LAYER_Z_INDEX = { ring: 600, note: 601 } as const;

const TOOLTIP_STYLE = {
  backgroundColor: 'var(--card)',
  border: '1px solid var(--border)',
  borderRadius: 'var(--costume-control-frame-radius, 8px)',
  padding: '8px 10px',
  boxShadow: '0 4px 12px rgba(0,0,0,0.15)',
  maxWidth: 260,
} as const;

interface EvolutionTooltipProps {
  active?: boolean;
  payload?: Array<{ payload?: EvolutionPoint }>;
}

/** The month, its value, its change against the previous month and — when there are any — the user's note and the app's. */
export function EvolutionTooltip({ active, payload }: EvolutionTooltipProps) {
  const point = payload?.[0]?.payload;
  if (!active || !point) return null;
  return (
    <div style={TOOLTIP_STYLE} className="flex flex-col gap-1 text-[11px]">
      <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">{formatPeriodMonth(point)}</span>
      <span className="font-mono text-[13px] font-semibold tabular-nums text-card-foreground">{cachedFormatCurrencyEUR(point.totalNetWorth)}</span>
      {point.delta !== null && (
        <span className="text-muted-foreground">
          sul mese prima <span className={cn('font-mono font-semibold tabular-nums', signTextClass(point.delta))}>{signed(point.delta)}</span>
        </span>
      )}
      {point.note && <span className="whitespace-pre-line border-t border-border pt-1 text-card-foreground">{point.note}</span>}
      {point.monthNote && (
        <span className="flex flex-col gap-1 border-t border-border pt-1">
          <span className={cn('font-mono text-[10px] font-semibold uppercase tracking-[0.08em]', point.monthNote.accented ? AI_GENERATED_EYEBROW_CLASS : 'text-muted-foreground')}>
            {point.monthNote.eyebrow}
          </span>
          <span className="font-medium text-card-foreground">{point.monthNote.headline}</span>
          {point.monthNote.body && <span className="line-clamp-4 text-card-foreground">{point.monthNote.body}</span>}
        </span>
      )}
    </div>
  );
}

/** `MM/YY` → the year, for the axis. */
const yearOfTick = (date: string) => `20${date.slice(3)}`;

export function EvoluzionePlot({ points, growth }: EvoluzionePlotProps) {
  const prefersReducedMotion = useReducedMotion();
  const gradientId = `evo-${useId().replace(/:/g, '')}`;
  // One tick per January; with fewer than two years of history Recharts picks its own.
  const januaryTicks = points.filter((p) => p.month === 1).map((p) => p.date);
  const ticks = januaryTicks.length >= 2 ? januaryTicks : undefined;
  // Below ten thousand euro of span the ticks are written out («30.250 €»), easier to compare than «30,25k €».
  const values = points.map((p) => p.totalNetWorth);
  const isNarrowRange = values.length > 0 && Math.max(...values) - Math.min(...values) < 10000;
  const formatTick = (value: number) => (isNarrowRange ? formatEuroTick(value) : formatCurrencyTick(value));
  const noted = points.filter((point) => point.note || point.monthNote);

  return (
    <ResponsiveContainer width="100%" height="100%">
      <AreaChart
        data={points}
        margin={{ top: 8, right: 20, left: 0, bottom: 0 }}
        role="img"
        aria-label={`Evoluzione del patrimonio da ${formatPeriodMonth(growth.first)} a ${formatPeriodMonth(growth.latest)}: da ${cachedFormatCurrencyEUR(growth.first.value, true)} a ${cachedFormatCurrencyEUR(growth.latest.value, true)}, ${growth.snapshotCount} rilevazioni.`}
        accessibilityLayer={false}
      >
        <defs>
          <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="var(--chart-1)" stopOpacity={0.35} />
            <stop offset="100%" stopColor="var(--chart-1)" stopOpacity={0.02} />
          </linearGradient>
        </defs>
        <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
        <XAxis dataKey="date" ticks={ticks} tickFormatter={ticks ? yearOfTick : undefined} tick={CHART_TICK_STYLE} axisLine={false} tickLine={false} minTickGap={24} />
        <YAxis tickFormatter={formatTick} tick={CHART_TICK_STYLE} axisLine={false} tickLine={false} width="auto" domain={['auto', 'auto']} />
        <Tooltip content={<EvolutionTooltip />} cursor={{ stroke: 'var(--foreground)', strokeOpacity: 0.25, strokeWidth: 1 }} />
        <Area
          type="monotone"
          dataKey="totalNetWorth"
          name="Patrimonio"
          stroke="var(--chart-1)"
          strokeWidth={2}
          fill={`url(#${gradientId})`}
          dot={false}
          activeDot={{ r: 4, strokeWidth: 1.5, stroke: 'var(--foreground)', fill: 'var(--chart-1)' }}
          isAnimationActive={!prefersReducedMotion}
          animationDuration={600}
          animationEasing="ease-out"
        />
        {(['ring', 'note'] as const).flatMap((layer) =>
          noted.map((point, index) => (
            <ReferenceDot
              // The index, not the month: recharts appends a dot to its group when it MOUNTS, so a month noted
              // later would be drawn over the ones after it. By index the group stays in the months' order.
              key={`${layer}-${index}`}
              x={point.date}
              y={point.totalNetWorth}
              className="evoluzione-note-dot"
              zIndex={NOTE_LAYER_Z_INDEX[layer]}
              // Never dropped: with the default, a first month that the scale rounds a hair before the axis lost its marker
              // at some widths (48 months in 805px).
              ifOverflow="visible"
              shape={(dot: { cx?: number; cy?: number }) => <EvolutionNoteMarker cx={dot.cx} cy={dot.cy} payload={point} layer={layer} />}
            />
          )),
        )}
      </AreaChart>
    </ResponsiveContainer>
  );
}
