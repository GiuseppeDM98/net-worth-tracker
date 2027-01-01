/**
 * Recharts still writes the four classes the costume's rules name in `app/globals.css` (doc/guide/grafici.md § Il
 * vestito, 2027-01-01), and writes its strokes as attributes, which CSS beats. An upgrade that renames a class would leave every chart
 * undressed with no other sign. Each chart has a size of its own: jsdom's `ResizeObserver` is a stub.
 *
 * Seen red that day with `.recharts-area-curve` misspelt here.
 */
import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Line, LineChart } from '@/components/ui/charts/recharts';

const DATA = [{ month: 'gen', value: 1000 }, { month: 'feb', value: 1200 }, { month: 'mar', value: 900 }];
const SIZE = { width: 400, height: 200, data: DATA };

describe('recharts’ own classes', () => {
  it('are on a line chart’s grid and curve, the strokes as attributes', () => {
    const { container } = render(
      <LineChart {...SIZE}>
        <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
        <Line dataKey="value" stroke="var(--chart-1)" strokeWidth={2} isAnimationActive={false} />
      </LineChart>,
    );
    const grid = container.querySelector('.recharts-cartesian-grid line')!;
    expect([grid.getAttribute('stroke'), grid.getAttribute('stroke-dasharray'), grid.getAttribute('style')]).toEqual(['var(--border)', '3 3', null]);
    const curve = container.querySelector('path.recharts-line-curve')!;
    expect([curve.getAttribute('stroke-width'), curve.getAttribute('style')]).toEqual(['2', null]);
  });

  it('are on an area chart’s outline', () => {
    const { container } = render(
      <AreaChart {...SIZE}>
        <CartesianGrid />
        <Area dataKey="value" stroke="var(--chart-1)" isAnimationActive={false} />
      </AreaChart>,
    );
    expect(container.querySelector('.recharts-cartesian-grid line')).not.toBeNull();
    expect(container.querySelector('path.recharts-area-curve')).not.toBeNull();
  });

  it('are on a bar chart’s bars, and a bar with a stroke of its own carries the attribute', () => {
    const { container } = render(
      <BarChart {...SIZE}>
        <CartesianGrid />
        <Bar dataKey="value" isAnimationActive={false}>
          {DATA.map(({ month }) => <Cell key={month} stroke={month === 'mar' ? 'var(--foreground)' : undefined} />)}
        </Bar>
      </BarChart>,
    );
    expect(container.querySelectorAll('.recharts-bar-rectangle path')).toHaveLength(3);
    expect(container.querySelectorAll('.recharts-bar-rectangle path:not([stroke])')).toHaveLength(2);
  });
});
