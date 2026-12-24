/**
 * Under «riduci movimento» a line is drawn with no animation at all, whatever the chart asks: Recharts
 * would keep the dash of the length it measured first, and the curve would stop short of its last points
 * once the axis takes its width. Seen red on 2026-12-24 with the door handing out Recharts' own `Line`.
 */
import { render } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const seen = vi.hoisted(() => ({ props: [] as Array<Record<string, unknown>>, reduced: false }));
vi.mock('recharts', async (importOriginal) => ({
  ...(await importOriginal<typeof import('recharts')>()),
  Line: (props: Record<string, unknown>) => {
    seen.props.push(props);
    return null;
  },
}));
vi.mock('@/lib/hooks/useMediaQuery', () => ({ useMediaQuery: (query: string) => query === '(prefers-reduced-motion: reduce)' && seen.reduced }));

import { Line } from '@/components/ui/charts/recharts';

describe("the charts' Line", () => {
  beforeEach(() => {
    seen.props.length = 0;
  });

  it('is not animated for who reduces motion', () => {
    seen.reduced = true;
    render(<Line dataKey="rate" isAnimationActive animationDuration={800} />);
    expect(seen.props[0]).toMatchObject({ dataKey: 'rate', isAnimationActive: false });
  });

  it('keeps what the chart asks otherwise', () => {
    seen.reduced = false;
    render(<Line dataKey="rate" animationDuration={800} />);
    expect(seen.props[0]).toEqual({ dataKey: 'rate', animationDuration: 800 });
  });
});
