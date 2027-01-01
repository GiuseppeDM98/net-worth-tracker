'use client';

/**
 * HERO SPARKLINE — net worth trend over historical snapshots.
 *
 * Intentionally minimal: no axes, no grid, no legend. The variation chips above already
 * carry the numeric context; this chart adds the visual shape of the trend. With
 * `interactive`, a mouse over the plot names the nearest point, a month or a day (desktop only — see
 * components/ui/chart-hover.tsx); the overlay positions against the caller's `relative` box,
 * the same one that holds the absolute SVG.
 *
 * Props:
 *   filled      — renders an area chart with gradient fill (edge-to-edge in hero card via parent -mx)
 *   color       — stroke and gradient color; accepts CSS vars like "var(--chart-1)"
 *   height      — SVG height in px (default 48)
 *   interactive — hover reading of each point (requires a positioned parent, as the hero tile's)
 *   dress       — draws what a costume lays on the curve (an area dress, a mark per point, an end mark), handed by
 *                 the page (`heroCurveDressOf`): nothing here reads the theme nor carries that code. The marks
 *                 position against that same parent
 *
 * When filled=true, start/end labels are NOT rendered internally — the parent
 * is expected to render them outside the component (below the -mx container).
 * When filled=false (default), labels are rendered inline as before.
 */

import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import type { SparklinePoint } from '@/lib/utils/sparklinePeriod';
import { cachedFormatCurrencyEUR } from '@/lib/utils/formatters';
import { MONTH_NAMES_SHORT } from '@/lib/utils/period';
import { ChartHoverTip, useChartHover } from '@/components/ui/chart-hover';
import { monotonePath } from '@/lib/utils/sparklinePath';

/** The plot as what is drawn on it needs it, in its own units: 100 wide, `height` tall. */
export interface HeroCurvePlot {
  width: number;
  height: number;
  points: ReadonlyArray<readonly [number, number]>;
  color: string;
  /** The closed path under the line; `null` on a curve drawn without its area. */
  areaPath: string | null;
  /** An id of this instance, for the area's clip. */
  clipId: string;
}

/** Draws one layer over the plot: inside its svg («area») or above it («marks»). */
export type HeroCurveDrawing = (layer: 'area' | 'marks', plot: HeroCurvePlot) => ReactNode;

/** The hover's name of a point: «Nov 2026» for a month (YYYY-MM), «12 Nov» for a day (YYYY-MM-DD). */
function pointLabel(label: string): string {
  const month = MONTH_NAMES_SHORT[Number(label.slice(5, 7)) - 1];
  return label.length === 10 ? `${Number(label.slice(8, 10))} ${month}` : `${month} ${label.slice(0, 4)}`;
}

interface NetWorthSparklineProps {
  data: SparklinePoint[];
  filled?: boolean;   // default false — add area gradient when true
  color?: string;     // default "var(--chart-2)"
  height?: number;    // default 48
  interactive?: boolean; // default false
  dress?: HeroCurveDrawing | null; // default null — no costume
}

export function NetWorthSparkline({
  data,
  filled = false,
  color = 'var(--chart-2)',
  height = 48,
  interactive = false,
  dress = null,
}: NetWorthSparklineProps) {
  const [ready, setReady] = useState(false);
  // Hooks before the early return: the hover state exists whether or not the chart renders.
  const hover = useChartHover(data.length, 'nearest');
  const rafRef = useRef<number | null>(null);
  // useId gives a stable per-instance ID so multiple sparklines don't conflict on gradient IDs
  const uid = useId();
  const gradId = `spark-grad-${uid.replace(/:/g, '')}`;
  const clipId = `spark-clip-${uid.replace(/:/g, '')}`;

  useEffect(() => {
    // Defer one rAF tick so the browser finishes layout before we paint SVG.
    rafRef.current = requestAnimationFrame(() => setReady(true));
    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    };
  }, []);

  if (!ready || data.length < 2) return null;

  const values = data.map(d => d.totalNetWorth);
  const minVal = Math.min(...values);
  const maxVal = Math.max(...values);
  const range = maxVal - minVal || 1;

  // Coordinate space: W=100 (percentage), H=height (px)
  const W = 100;
  const H = height;
  const padT = 4;
  const padB = 4;
  const innerH = H - padT - padB;

  const pts: [number, number][] = values.map((v, i) => [
    (i / (values.length - 1)) * W,
    padT + innerH - ((v - minVal) / range) * innerH,
  ]);

  const linePath = monotonePath(pts);
  const isPositive = values[values.length - 1] >= values[0];
  // When filled, use the caller-provided CSS-var color for stroke (the hero always
  // passes filled=true with color="var(--chart-1)").
  // When unfilled, fall back to the theme-aware sign tokens so the stroke follows the
  // active theme — never a hardcoded hex (see DESIGN.md "The Sign-Color Token Rule").
  const strokeColor = filled
    ? color
    : isPositive
      ? 'var(--positive)'
      : 'var(--destructive)';

  const areaPath = filled
    ? `${linePath} L ${pts[pts.length - 1][0]},${H} L ${pts[0][0]},${H} Z`
    : null;

  const plot: HeroCurvePlot = { width: W, height: H, points: pts, color: strokeColor, areaPath, clipId };

  const showHover = interactive && hover.enabled;
  const hoveredIndex = showHover ? hover.index : null;
  const hoveredPoint = hoveredIndex !== null ? data[hoveredIndex] : null;
  const hoveredXY = hoveredIndex !== null ? pts[hoveredIndex] : null;

  return (
    <div>
      {/* preserveAspectRatio="none" lets the SVG stretch to fill the container width
          while keeping the specified height — important for edge-to-edge area fill. */}
      <svg
        viewBox={`0 0 ${W} ${H}`}
        preserveAspectRatio="none"
        width="100%"
        height={H}
        style={{ display: 'block' }}
        aria-hidden="true"
      >
        {filled && (
          <defs>
            <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
              {/* CSS variables work in SVG stopColor in all modern browsers; the opacity in `style`: a custom property resolves there, not in the attribute. */}
              <stop offset="0%" stopColor={color} style={{ stopOpacity: 'var(--costume-chart-area-top, 0.22)' }} />
              <stop offset="100%" stopColor={color} style={{ stopOpacity: 'var(--costume-chart-area-bottom, 0)' }} />
            </linearGradient>
          </defs>
        )}
        {areaPath && <path d={areaPath} fill={`url(#${gradId})`} />}
        {dress?.('area', plot)}
        {/* In plot units, as it always was: the line stretches with the plot, a part's own strokes do not. */}
        <path d={linePath} stroke={strokeColor} fill="none" strokeLinecap="round" style={{ strokeWidth: 'var(--costume-chart-hero-width, 1.5)' }} />
        {hoveredXY && (
          <line x1={hoveredXY[0]} y1={0} x2={hoveredXY[0]} y2={H} stroke="var(--foreground)" strokeOpacity={0.25} vectorEffect="non-scaling-stroke" />
        )}
      </svg>
      {/* Under the hover: a mark is an ornament, never a target. */}
      {dress?.('marks', plot)}
      {showHover && (
        // The hit area, the dot and the tip are HTML: an SVG circle would stretch with the
        // plot (preserveAspectRatio="none"); percentages of the positioned parent do not.
        <div className="absolute inset-0" {...hover.handlers}>
          {hoveredXY && hoveredPoint && (
            <>
              <span
                className="pointer-events-none absolute h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-card"
                style={{ left: `${hoveredXY[0]}%`, top: `${(hoveredXY[1] / H) * 100}%`, background: strokeColor }}
                aria-hidden="true"
              />
              <ChartHoverTip x={hoveredXY[0] / W} label={pointLabel(hoveredPoint.label)}>
                <span className="font-mono text-[13px] font-semibold tabular-nums text-foreground">
                  {cachedFormatCurrencyEUR(hoveredPoint.totalNetWorth)}
                </span>
              </ChartHoverTip>
            </>
          )}
        </div>
      )}
      {/* Labels only when not filled — filled mode expects the parent to render labels outside */}
      {!filled && (
        <div className="flex justify-between mt-0.5">
          <span className="text-[10px] text-muted-foreground">
            {cachedFormatCurrencyEUR(values[0], true)}
          </span>
          <span className="text-[10px] text-muted-foreground">
            {cachedFormatCurrencyEUR(values[values.length - 1], true)}
          </span>
        </div>
      )}
    </div>
  );
}
