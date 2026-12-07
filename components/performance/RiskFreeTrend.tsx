import { formatPercentage } from '@/lib/services/chartService';
import { MONTH_NAMES_SHORT } from '@/lib/utils/period';
import type { RiskFreeMonth } from '@/lib/utils/riskFreeRate';

export type RiskFreeTrendPoint = RiskFreeMonth & { carried: boolean };

const VIEW_WIDTH = 100;
const VIEW_HEIGHT = 40;
// The line never touches the box's edges: a flat series sits in the middle, not on the border.
const PAD_Y = 5;

function monthShort(point: { year: number; month: number }): string {
  return `${MONTH_NAMES_SHORT[point.month - 1].toLowerCase()} ${String(point.year).slice(-2)}`;
}

/**
 * The ten-year BTP over the months a period measures — the series behind the «BTP medio» of the
 * Rischio tile, inside its «Come si calcola» (owner, 2026-12-07).
 *
 * A hand-written SVG (DESIGN → In-tile Bars): the plot stretches, the labels live outside it, and
 * the line is the neutral ink — a risk-free rate is a baseline, neither a gain nor a loss. Every
 * month carries its figure as a native `<title>`; the range and the two ends are printed, so the
 * shape is never the only reading. Phrasing content only: it lives inside the note's paragraph.
 */
export function RiskFreeTrend({ months }: Readonly<{ months: ReadonlyArray<RiskFreeTrendPoint> }>) {
  if (months.length === 0) return null;

  const rates = months.map((point) => point.rate);
  const min = Math.min(...rates);
  const max = Math.max(...rates);
  const first = months[0];
  const last = months[months.length - 1];
  const slot = VIEW_WIDTH / months.length;
  const x = (index: number) => slot * index + slot / 2;
  const y = (rate: number) => (max === min ? VIEW_HEIGHT / 2 : PAD_Y + (1 - (rate - min) / (max - min)) * (VIEW_HEIGHT - PAD_Y * 2));
  // One month is a level, not a point: drawn across the whole box.
  const points =
    months.length === 1
      ? `0,${y(first.rate)} ${VIEW_WIDTH},${y(first.rate)}`
      : months.map((point, index) => `${x(index)},${y(point.rate)}`).join(' ');
  const range = min === max ? formatPercentage(min, 2) : `${formatPercentage(min, 2)} – ${formatPercentage(max, 2)}`;

  return (
    <span className="block" data-risk-free-trend>
      <span className="flex items-baseline justify-between gap-3 text-[11px]">
        <span>BTP a 10 anni nel periodo</span>
        <span className="font-mono tabular-nums text-foreground">{range}</span>
      </span>
      <span className="relative mt-1.5 block h-10">
        <svg
          viewBox={`0 0 ${VIEW_WIDTH} ${VIEW_HEIGHT}`}
          preserveAspectRatio="none"
          className="absolute inset-0 h-full w-full"
          role="img"
          aria-label={`Rendimento del BTP a 10 anni da ${monthShort(first)} a ${monthShort(last)}: ${range}`}
        >
          <polyline points={points} fill="none" stroke="var(--muted-foreground)" strokeWidth={1.5} vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
          {months.map((point, index) => (
            <rect key={`${point.year}-${point.month}`} x={slot * index} y={0} width={slot} height={VIEW_HEIGHT} fill="transparent">
              <title>{`${monthShort(point)}: ${formatPercentage(point.rate, 2)}${point.carried ? ' (ultimo dato pubblicato)' : ''}`}</title>
            </rect>
          ))}
        </svg>
      </span>
      <span className="mt-1 flex justify-between font-mono text-[10px] tabular-nums">
        <span>{monthShort(first)}</span>
        {months.length > 1 && <span>{monthShort(last)}</span>}
      </span>
    </span>
  );
}
