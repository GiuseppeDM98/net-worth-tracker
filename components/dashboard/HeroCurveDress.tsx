/**
 * What a costume draws on the hero curve (`CostumeChart`, doc/guide/grafici.md § Il vestito): the dress of the area, inside the
 * plot's svg, or the marks on its points, over it. A module of its own, fetched on demand by the two pages that wear it
 * (`lazyHeroCurveDress.tsx`): inside `NetWorthSparkline` every route that draws or only names the curve carried it, up to
 * 1,5 KB gz (2027-01-01, perf:budget).
 *
 * Decorative, and never on paper: the print reset is CSS and cannot reach a React drawing.
 */
import type { HeroCurvePlot } from '@/components/dashboard/NetWorthSparkline';
import { HERO_POINT_MARKS_MAX, type CostumeChart } from '@/lib/constants/themeCostume';

interface HeroCurveDressProps extends HeroCurvePlot {
  layer: 'area' | 'marks';
  dress: CostumeChart;
}

/** An HTML box centred on a point: an svg mark would stretch with the plot (`preserveAspectRatio="none"`). */
const at = ([x, y]: readonly [number, number], height: number) => ({ left: `${x}%`, top: `${(y / height) * 100}%` });

export function HeroCurveDress({ layer, dress, width, height, points, color, areaPath, clipId }: HeroCurveDressProps) {
  if (layer === 'area') {
    if (!areaPath || !dress.heroArea) return null;
    return (
      <>
        <defs>
          <clipPath id={clipId}>
            <path d={areaPath} />
          </clipPath>
        </defs>
        <g clipPath={`url(#${clipId})`} className="print:hidden">
          {dress.heroArea({ width, height, points, color })}
        </g>
      </>
    );
  }
  const { heroPoint, heroEnd } = dress;
  return (
    <div className="pointer-events-none absolute inset-0 print:hidden" aria-hidden="true">
      {heroPoint &&
        points.length <= HERO_POINT_MARKS_MAX &&
        points.slice(0, -1).map((point, index) => (
          <span key={index} className="absolute h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2" style={at(point, height)}>
            {heroPoint(color)}
          </span>
        ))}
      {heroEnd && (
        <span className="absolute h-4 w-4 -translate-x-1/2 -translate-y-1/2" style={at(points[points.length - 1], height)}>
          {heroEnd(color)}
        </span>
      )}
    </div>
  );
}
