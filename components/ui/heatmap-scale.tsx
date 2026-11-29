import type { CSSProperties } from 'react';
import { cn } from '@/lib/utils';

/**
 * The heat scale of a month-by-month grid — Rendimenti's monthly returns and Patrimonio › Andamento's
 * instruments (shared here since 2026-11-29): three intensity steps of the sign tokens, the cell's
 * fill and the legend under the grid, all read from `HEATMAP_STEPS`.
 */

/**
 * The three intensity steps, by the month's ABSOLUTE return in percent: under 1, under 2,5, and
 * everything from there up. The ONE source of the thresholds — the cell fill, the legend swatch and
 * the legend's labels all read it. Until 2026-09-20 the legend printed «−5% … 0 … +5%» beside
 * steps that were never at 5: a +2,6% and a +6,6% share a fill, and the key has to say so.
 */
export const HEATMAP_STEPS = [
  { below: 1, intensity: 30, positiveClass: 'bg-positive/30', negativeClass: 'bg-destructive/30' },
  { below: 2.5, intensity: 55, positiveClass: 'bg-positive/55', negativeClass: 'bg-destructive/55' },
  { below: Number.POSITIVE_INFINITY, intensity: 85, positiveClass: 'bg-positive/85', negativeClass: 'bg-destructive/85' },
] as const;

export type HeatmapStep = (typeof HEATMAP_STEPS)[number];

export function heatmapStepOf(value: number): HeatmapStep {
  const magnitude = Math.abs(value);
  return HEATMAP_STEPS.find((step) => magnitude < step.below) ?? HEATMAP_STEPS[HEATMAP_STEPS.length - 1];
}

/**
 * The cell's fill: the sign token at three intensities, so the heatmap follows the theme like every
 * other gain and loss on the page (raw `bg-red-*`/`bg-green-*` stayed literal on Cyberpunk, where the
 * negative colour is orange — closed 2026-08-25). A month out of the
 * period, or exactly flat, is the muted surface: neither a gain nor a loss.
 *
 * An inline fill, not a class: a CSS class cannot cross-fade from one utility to another, an inline
 * `color-mix` can — so on a period switch a cell that changes intensity or sign fades to its new
 * colour instead of flipping (`transition-colors` on the cell). The legend's swatches never change, so
 * they take the step's static classes.
 */
export function heatmapCellStyle(value: number | null): CSSProperties {
  if (value === null || value === 0) return { backgroundColor: 'var(--muted)' };
  const token = value < 0 ? 'var(--destructive)' : 'var(--positive)';
  return { backgroundColor: `color-mix(in oklab, ${token} ${heatmapStepOf(value).intensity}%, transparent)` };
}

const THRESHOLD_FORMAT = new Intl.NumberFormat('it-IT', { maximumFractionDigits: 1 });

/** «<1%», «<2,5%», «≥2,5%» — each step named by its own bound, the last by the one before it. */
function heatmapStepLabel(index: number): string {
  const step = HEATMAP_STEPS[index];
  if (Number.isFinite(step.below)) return `<${THRESHOLD_FORMAT.format(step.below)}%`;
  return `≥${THRESHOLD_FORMAT.format(HEATMAP_STEPS[index - 1].below)}%`;
}

/** A neutral swatch of the legend: the muted surface, or an outline for what is drawn without a fill. */
export interface HeatmapEmptyLabel {
  label: string;
  outline?: boolean;
}

const DEFAULT_EMPTY_LABELS: readonly HeatmapEmptyLabel[] = [{ label: 'fuori periodo' }];

/**
 * The legend under the grid: one entry per step — its loss and its gain swatch, then the bound the
 * step ends at, read from `HEATMAP_STEPS` so the key cannot drift from the fills — and the neutral
 * swatches, «fuori periodo» unless the grid names its own (`emptyLabels`). The bounds are magnitudes:
 * the pair of swatches says «either sign».
 */
export function HeatmapLegend({ className, emptyLabels = DEFAULT_EMPTY_LABELS }: { className?: string; emptyLabels?: readonly HeatmapEmptyLabel[] }) {
  return (
    <div className={cn('flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-muted-foreground', className)} aria-hidden="true">
      {HEATMAP_STEPS.map((step, index) => (
        <span key={step.intensity} className="flex items-center gap-1 whitespace-nowrap">
          <span className={cn('inline-block h-2 w-2 rounded-[2px]', step.negativeClass)} />
          <span className={cn('inline-block h-2 w-2 rounded-[2px]', step.positiveClass)} />
          <span className="font-mono tabular-nums">{heatmapStepLabel(index)}</span>
        </span>
      ))}
      <span className="ml-auto flex flex-wrap items-center gap-x-3 gap-y-1">
        {emptyLabels.map((empty) => (
          <span key={empty.label} className="flex items-center gap-1.5 whitespace-nowrap">
            <span className={cn('inline-block h-2 w-2 rounded-[2px]', empty.outline ? 'border border-dashed border-muted-foreground/60' : 'bg-muted')} />
            {empty.label}
          </span>
        ))}
      </span>
    </div>
  );
}
