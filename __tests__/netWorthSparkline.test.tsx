/**
 * `NetWorthSparkline` (components/dashboard/NetWorthSparkline.tsx, 2026-11-23): on a series that sits flat,
 * jumps and sits flat again, the line never leaves the plot's padding band (4 units top and bottom) —
 * the Catmull-Rom curve it replaced overshot and the viewBox cut it.
 *
 * Seen red with: restoring the Catmull-Rom path in the component (its y leaves `[4, height − 4]`).
 *
 * The hover names a point by its label (2026-11-23): a day of the archive «12 Nov», a month «Nov 2026».
 * Seen red with one format for both.
 */

import { describe, expect, it } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { NetWorthSparkline } from '@/components/dashboard/NetWorthSparkline';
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
  it('names a daily point by its day and a monthly point by its month (D2)', async () => {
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
