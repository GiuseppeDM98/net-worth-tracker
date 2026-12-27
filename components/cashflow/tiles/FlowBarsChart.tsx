'use client';

import type { CSSProperties } from 'react';
import type { MonthFlow } from '@/lib/utils/tracciamentoSummary';
import { buildBarScale } from '@/lib/utils/barScale';
import { cachedFormatCurrencyEUR } from '@/lib/utils/formatters';
import { signTextClass } from '@/lib/utils/metricColors';
import { cn } from '@/lib/utils';
import { ChartHoverTip, useChartHover } from '@/components/ui/chart-hover';
import { CASHFLOW_SERIES_COLOR } from '@/lib/constants/expenseTypeColors';

interface FlowBarsChartProps {
  flows: MonthFlow[];
  /** The month the page is about — drawn at full strength, the others recede. */
  highlightKey: string | null;
  /**
   * Minimum height of the plot from `desktop:`; the tile's flex column lets it stretch past it.
   * Below `desktop:` the plot yields to `PHONE_MIN_HEIGHT_CLASS` whatever is passed
   * (The First-Screen Rule: with THE tile tall the curve gives, never the reading).
   */
  minHeight?: number;
  className?: string;
}

/** The plot's floor below `desktop:` (the Panoramica's curve has the same, 2026-10-11). */
const PHONE_MIN_HEIGHT_CLASS = 'min-h-[120px] desktop:min-h-[var(--flow-min-h)]';

const VIEW_W = 600;
const VIEW_H = 180;
/** Share of a month's slot taken by each of its two bars, and the gap between them. */
const BAR_SHARE = 0.3;
const BAR_GAP_SHARE = 0.06;
/** Room beyond the tallest and the lowest bar, in viewBox units, so an outline is never clipped. */
const HEAD_ROOM = 8;

/**
 * Income beside spending, one pair of bars per month, in the two chart slots the category
 * tiles use (jade income, indigo spending) so the same colour means the same thing across
 * the page; a month whose income is below zero (a bond's rateo paid, and little else) is `--destructive`,
 * under the baseline. Hand-written SVG, no Recharts: the chart stretches to the tile's free height
 * (`absolute inset-0` + `preserveAspectRatio="none"`, the Panoramica's sparkline technique)
 * and the labels live outside the SVG so they never stretch with it.
 */
export function FlowBarsChart({ flows, highlightKey, minHeight = 150, className }: FlowBarsChartProps) {
  const { zeroY, barOf } = buildBarScale(flows.flatMap((f) => [f.income, f.expenses]), VIEW_H, HEAD_ROOM);
  // Half a unit up on the bottom edge, or the viewBox would cut the line in two.
  const baseline = Math.min(zeroY, VIEW_H - 0.5);
  const slot = VIEW_W / flows.length;
  const barWidth = slot * BAR_SHARE;
  const gap = slot * BAR_GAP_SHARE;
  const pairWidth = barWidth * 2 + gap;

  const label = flows
    .map((f) => `${f.label}: entrate ${cachedFormatCurrencyEUR(f.income, true)}, spese ${cachedFormatCurrencyEUR(f.expenses, true)}${f.scheduled ? ' (in calendario)' : ''}`)
    .join('; ');

  // A mouse over a month reads its two figures (desktop only; the SVG titles serve the rest).
  const hover = useChartHover(flows.length, 'slot');
  const hovered = hover.index !== null ? flows[hover.index] : null;

  // The desktop floor travels as a custom property so the phone's 120px can be a class, not an
  // inline style the class could never beat.
  const plotStyle = { '--flow-min-h': `${minHeight}px` } as CSSProperties;

  return (
    <div className={cn('flex flex-col', className)}>
      <div className={cn('relative flex-1', PHONE_MIN_HEIGHT_CLASS)} style={plotStyle} {...(hover.enabled ? hover.handlers : {})}>
        <svg
          viewBox={`0 0 ${VIEW_W} ${VIEW_H}`}
          preserveAspectRatio="none"
          className="absolute inset-0 h-full w-full"
          role="img"
          aria-label={`Entrate e spese per mese. ${label}`}
        >
          <line x1={0} y1={baseline} x2={VIEW_W} y2={baseline} stroke="var(--border)" vectorEffect="non-scaling-stroke" />
          {hover.index !== null && (
            <rect x={hover.index * slot} y={0} width={slot} height={VIEW_H} fill="var(--foreground)" opacity={0.06} />
          )}
          {flows.map((flow, i) => {
            const x = i * slot + (slot - pairWidth) / 2;
            const income = barOf(flow.income);
            const expenses = barOf(flow.expenses);
            // The month the page is about is outlined, never the others dimmed: a dimmed slot
            // falls under the 3:1 floor for graphical objects on the light card.
            const stroke = flow.key === highlightKey ? 'var(--foreground)' : 'none';
            // A month that has not started holds only what is already in the calendar: drawn
            // lighter, so a recurring-only bar is never read as a month that was lived.
            const opacity = flow.scheduled ? 0.45 : 1;
            return (
              <g key={flow.key}>
                <title>{`${flow.label}: entrate ${cachedFormatCurrencyEUR(flow.income, true)}, spese ${cachedFormatCurrencyEUR(flow.expenses, true)}${flow.scheduled ? ' (in calendario)' : ''}`}</title>
                <rect x={x} y={income.y} width={barWidth} height={income.height} fill={flow.income < 0 ? 'var(--destructive)' : CASHFLOW_SERIES_COLOR.income} fillOpacity={opacity} stroke={stroke} vectorEffect="non-scaling-stroke" />
                <rect x={x + barWidth + gap} y={expenses.y} width={barWidth} height={expenses.height} fill={CASHFLOW_SERIES_COLOR.expenses} fillOpacity={opacity} stroke={stroke} vectorEffect="non-scaling-stroke" />
              </g>
            );
          })}
        </svg>
        {hovered && hover.index !== null && (
          <ChartHoverTip x={(hover.index + 0.5) / flows.length} label={`${hovered.label} ${hovered.year}${hovered.scheduled ? ' · in calendario' : ''}`}>
            <span className="font-mono tabular-nums">
              <span className="text-muted-foreground">Entrate </span>
              <span className={signTextClass(hovered.income)}>{cachedFormatCurrencyEUR(hovered.income, true)}</span>
            </span>
            <span className="font-mono tabular-nums">
              <span className="text-muted-foreground">Spese </span>
              <span className="text-destructive">{cachedFormatCurrencyEUR(hovered.expenses, true)}</span>
            </span>
          </ChartHoverTip>
        )}
      </div>
      <div className="mt-1.5 grid" style={{ gridTemplateColumns: `repeat(${flows.length}, minmax(0, 1fr))` }} aria-hidden="true">
        {flows.map((flow) => (
          <span
            key={flow.key}
            className={cn(
              'text-center font-mono text-[10px] tabular-nums',
              flow.key === highlightKey ? 'font-semibold text-foreground' : 'text-muted-foreground',
              flow.scheduled && 'opacity-60',
            )}
          >
            {flow.label}
          </span>
        ))}
      </div>
    </div>
  );
}
