import { lazyComponent } from '@/components/ui/lazy-component';
import type { HeroCurveDrawing } from '@/components/dashboard/NetWorthSparkline';
import type { CostumeChart } from '@/lib/constants/themeCostume';

/** Not there yet, or never arrived, the curve is the plain one: an ornament carries no meaning. */
const LazyHeroCurveDress = lazyComponent(() => import('./HeroCurveDress').then((module) => module.HeroCurveDress));

/**
 * What the Panoramica and Patrimonio hand to their hero curve: the active costume's parts, drawn by a module fetched only
 * when there are some. `null` in a palette theme, out of scope, while the parts load and in a costume that draws nothing here.
 */
export function heroCurveDressOf(chart: CostumeChart | undefined): HeroCurveDrawing | null {
  if (!chart?.heroArea && !chart?.heroPoint && !chart?.heroEnd) return null;
  return function drawHeroCurveDress(layer, plot) {
    return <LazyHeroCurveDress layer={layer} dress={chart} {...plot} fallback={null} />;
  };
}
