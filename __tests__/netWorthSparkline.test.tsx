/**
 * `NetWorthSparkline` (components/dashboard/NetWorthSparkline.tsx, 2026-11-23): on a series that sits flat,
 * jumps and sits flat again, the line never leaves the plot's padding band (4 units top and bottom) —
 * the Catmull-Rom curve it replaced overshot and the viewBox cut it.
 *
 * Seen red with: restoring the Catmull-Rom path in the component (its y leaves `[4, height − 4]`).
 *
 * The hover names a point by its label (2026-11-23): a day of the archive «12 Nov», a month «Nov 2026».
 * Seen red with one format for both.
 *
 * What a costume draws on the curve (2027-01-01): nothing without a dress; with one, an area clipped under the line, a
 * mark per point but the last up to twenty-four, an end mark. Seen red without the `HERO_POINT_MARKS_MAX` guard, with the
 * `clipPath` dropped from the group and with the width back on the line's attribute, with every mark at the first point, with the area's dress printed, and
 * on the tile with the dress not handed down and with its svg stretched by `[&_svg]`.
 */

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { HeroCurveDress } from '@/components/dashboard/HeroCurveDress';
import { heroCurveDressOf } from '@/components/dashboard/lazyHeroCurveDress';
import { NetWorthSparkline, type HeroCurveDrawing } from '@/components/dashboard/NetWorthSparkline';
import { PatrimonioTile } from '@/components/dashboard/overview/PatrimonioTile';
import { HERO_POINT_MARKS_MAX, type CostumeChart } from '@/lib/constants/themeCostume';
import { monthlySparkline } from '@/lib/utils/sparklinePeriod';

const HEIGHT = 180;
const FLAT_JUMP_FLAT = monthlySparkline([1000, 1000, 1000, 5000, 5000, 5000].map((totalNetWorth, i) => ({
  month: i + 1,
  year: 2026,
  totalNetWorth,
})));

describe('NetWorthSparkline', () => {
  it('keeps every y of the line inside [4, height − 4] on a flat-jump-flat series (R1)', async () => {
    const { container } = render(<NetWorthSparkline data={FLAT_JUMP_FLAT} height={HEIGHT} />);
    await waitFor(() => expect(container.querySelector('path[stroke]')).not.toBeNull());
    const d = container.querySelector('path[stroke]')!.getAttribute('d')!;
    const ys = (d.match(/-?\d+(\.\d+)?,-?\d+(\.\d+)?/g) ?? []).map((pair) => Number(pair.split(',')[1]));
    expect(ys.length).toBeGreaterThan(6);
    for (const y of ys) {
      expect(y).toBeGreaterThanOrEqual(4 - 1e-9);
      expect(y).toBeLessThanOrEqual(HEIGHT - 4 + 1e-9);
    }
  });

  // A mouse is present: `useChartHover` reads `(pointer: fine)`. jsdom's plot is 0px wide, so the pointer lands on the first point.
  it('names a daily point by its day and a monthly point by its month', async () => {
    window.matchMedia = (query: string): MediaQueryList =>
      ({ matches: query.includes('pointer: fine'), media: query, onchange: null, addListener: () => {}, removeListener: () => {}, addEventListener: () => {}, removeEventListener: () => {}, dispatchEvent: () => false }) as MediaQueryList;
    const hoverFirst = async (data: { totalNetWorth: number; label: string }[]) => {
      const view = render(<div className="relative"><NetWorthSparkline data={data} height={HEIGHT} interactive /></div>);
      await waitFor(() => expect(view.container.querySelector('.absolute.inset-0')).not.toBeNull());
      fireEvent.pointerMove(view.container.querySelector('.absolute.inset-0')!, { clientX: 0 });
      const label = screen.getByRole('status').firstElementChild?.textContent;
      view.unmount();
      return label;
    };
    expect(await hoverFirst([{ totalNetWorth: 1000, label: '2026-11-12' }, { totalNetWorth: 1100, label: '2026-11-13' }])).toBe('12 Nov');
    expect(await hoverFirst([{ totalNetWorth: 1000, label: '2026-11' }, { totalNetWorth: 1100, label: '2026-12' }])).toBe('Nov 2026');
  });
});

describe('what a costume draws on the curve', () => {
  const series = (count: number) => Array.from({ length: count }, (_, i) => ({ totalNetWorth: 1000 + i * 100, label: `2026-11-${String((i % 30) + 1).padStart(2, '0')}` }));
  const DRESS: CostumeChart = {
    heroArea: ({ width, height, points, color }) => <line data-part="area" x1={0} x2={width} y1={height} y2={height} stroke={color} data-points={points.length} />,
    heroPoint: (color) => <svg data-part="point" viewBox="0 0 10 10"><circle r={2} fill={color} /></svg>,
    heroEnd: (color) => <svg data-part="end" viewBox="0 0 16 16"><circle r={4} fill={color} /></svg>,
  };
  const drawn: HeroCurveDrawing = (layer, plot) => <HeroCurveDress layer={layer} dress={DRESS} {...plot} />;
  const draw = async (data: { totalNetWorth: number; label: string }[], dress?: HeroCurveDrawing | null) => {
    const { container } = render(<NetWorthSparkline data={data} filled color="var(--chart-1)" height={HEIGHT} dress={dress} />);
    await waitFor(() => expect(container.querySelector('path[stroke]')).not.toBeNull());
    return container;
  };
  const parts = (container: HTMLElement, name: string) => container.querySelectorAll(`[data-part="${name}"]`);

  it('draws the plot alone without a dress, its opacities and its width through the tokens with their own values', async () => {
    const container = await draw(series(5));
    const root = container.firstElementChild!;
    expect([...root.children].map((node) => node.tagName)).toEqual(['svg']);
    expect([...root.firstElementChild!.children].map((node) => node.tagName)).toEqual(['defs', 'path', 'path']);
    expect(container.querySelector('clipPath')).toBeNull();
    expect([...container.querySelectorAll('stop')].map((stop) => stop.getAttribute('style'))).toEqual([
      'stop-opacity: var(--costume-chart-area-top, 0.22);',
      'stop-opacity: var(--costume-chart-area-bottom, 0);',
    ]);
    const line = container.querySelector('path[stroke]')!;
    expect(line.getAttribute('style')).toBe('stroke-width: var(--costume-chart-hero-width, 1.5);');
    expect(line.getAttribute('stroke-width')).toBeNull();
    expect(line.getAttribute('stroke-linecap')).toBe('round');
  });

  it('clips the area’s dress under the curve, in the curve’s own svg', async () => {
    const container = await draw(series(5), drawn);
    const group = container.querySelector('g[clip-path]')!;
    expect(group.getAttribute('clip-path')).toBe(`url(#${container.querySelector('clipPath')!.id})`);
    expect(container.querySelector('clipPath path')!.getAttribute('d')).toBe(container.querySelector('path[fill^="url("]')!.getAttribute('d'));
    const area = group.querySelector('[data-part="area"]')!;
    expect(group.getAttribute('class')).toBe('print:hidden');
    expect([area.getAttribute('x2'), area.getAttribute('y2'), area.getAttribute('data-points'), area.getAttribute('stroke')]).toEqual(['100', '180', '5', 'var(--chart-1)']);
  });

  it('puts a mark on every point but the last, and the end mark there, hidden from a reader, a pointer and paper', async () => {
    const container = await draw(series(5), drawn);
    const marks = [...parts(container, 'point')].map((mark) => mark.parentElement!.style);
    expect(marks.map(({ left }) => left)).toEqual(['0%', '25%', '50%', '75%']);
    // Rising points: each mark higher than the one before, the first on the plot's bottom padding.
    expect(parseFloat(marks[0].top)).toBeCloseTo((176 / 180) * 100, 6);
    expect(marks.slice(1).every(({ top }, i) => parseFloat(top) < parseFloat(marks[i].top))).toBe(true);
    expect(parts(container, 'end')).toHaveLength(1);
    const end = parts(container, 'end')[0].parentElement!;
    // The highest of five rising points: the plot's top padding, 4 units of 180.
    expect(parseFloat(end.style.left)).toBe(100);
    expect(parseFloat(end.style.top)).toBeCloseTo((4 / 180) * 100, 6);
    const layer = end.parentElement!;
    expect(layer.getAttribute('aria-hidden')).toBe('true');
    expect(layer.className.split(' ')).toEqual(expect.arrayContaining(['pointer-events-none', 'print:hidden']));
  });

  it('leaves the line alone past twenty-four points, its end mark still there', async () => {
    const full = await draw(series(HERO_POINT_MARKS_MAX), drawn);
    expect(parts(full, 'point')).toHaveLength(HERO_POINT_MARKS_MAX - 1);
    const crowded = await draw(series(HERO_POINT_MARKS_MAX + 1), drawn);
    expect(parts(crowded, 'point')).toHaveLength(0);
    expect(parts(crowded, 'end')).toHaveLength(1);
  });

  it('arrives through the hero tile, which stretches the plot’s svg and never a mark’s', async () => {
    const { container } = render(
      <PatrimonioTile
        totalValue={1400}
        heroValueClass=""
        variations={{ monthly: null, yearly: null }}
        sparklinePeriod="1A"
        onSparklinePeriodChange={() => {}}
        sparklineDisplay={series(5)}
        monthCaption="questo mese"
        yearCaption="da inizio anno"
        chartDress={heroCurveDressOf(DRESS)}
      />,
    );
    await waitFor(() => expect(parts(container, 'end')).toHaveLength(1));
    const plot = container.querySelector('svg[preserveAspectRatio="none"]')!;
    const box = plot.parentElement!.parentElement!;
    const stretched = box.className.split(' ').filter((token) => token.startsWith('['));
    expect(stretched).toEqual(['[&>div>svg]:absolute', '[&>div>svg]:inset-0', '[&>div>svg]:h-full', '[&>div>svg]:w-full']);
    expect([...box.querySelectorAll(':scope > div > svg')]).toEqual([plot]);
  });

  // No costume draws on the curve yet: until one does, only the source says that the two pages hand the dress over.
  it.each(['components/dashboard/overview/PanoramicaPage.tsx', 'app/dashboard/assets/page.tsx'])('%s hands the active costume’s dress to the tile', (file) => {
    const text = readFileSync(resolve(__dirname, '..', file), 'utf8');
    expect(text).toContain('const chartDress = heroCurveDressOf(useCostumeParts()?.chart);');
    expect(text).toMatch(/<PatrimonioTile[\s\S]*?chartDress=\{chartDress\}/);
  });

  it('dresses no area on a curve that has none', async () => {
    const { container } = render(<NetWorthSparkline data={series(5)} height={HEIGHT} dress={drawn} />);
    await waitFor(() => expect(container.querySelector('path[stroke]')).not.toBeNull());
    expect(parts(container, 'area')).toHaveLength(0);
    expect(parts(container, 'end')).toHaveLength(1);
  });
});
