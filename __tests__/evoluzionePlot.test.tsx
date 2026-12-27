/**
 * Evoluzione's note markers: two `ReferenceDot`s per noted month, every ring before every dot, none on a
 * month without a note, and no `dot` renderer on the Area (it ran for every month on every frame).
 * The door is mocked with elements that record their props: Recharts draws nothing under jsdom without a given size.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';

const seen = vi.hoisted(() => ({ dots: [] as Record<string, unknown>[], areas: [] as Record<string, unknown>[], groups: [] as { props: Record<string, unknown> }[] }));

vi.mock('@/lib/firebase/config', () => ({ db: {} }));
vi.mock('@/lib/services/chartService', () => ({ formatPercentage: (value: number) => `${value}%` }));
vi.mock('@/components/ui/charts/recharts', async () => {
  const { useEffect, useState } = await import('react');
  const box = ({ children }: { children?: React.ReactNode }) => <div>{children}</div>;
  const nothing = () => null;
  return {
    ResponsiveContainer: box,
    AreaChart: box,
    CartesianGrid: nothing,
    Tooltip: nothing,
    XAxis: nothing,
    YAxis: nothing,
    Area: (props: Record<string, unknown>) => { seen.areas.push(props); return null; },
    // `groups`: one slot per mounted dot, in mount order — the order recharts paints a layer in.
    ReferenceDot: (props: Record<string, unknown>) => {
      const [slot] = useState(() => ({ props }));
      useEffect(() => {
        slot.props = props;
      });
      useEffect(() => {
        seen.groups.push(slot);
        return () => void seen.groups.splice(seen.groups.indexOf(slot), 1);
      }, [slot]);
      seen.dots.push(props);
      return null;
    },
  };
});

import type { ReactElement } from 'react';
import { render } from '@testing-library/react';
import { EvolutionNoteMarker, EvoluzionePlot } from '@/components/history/tiles/EvoluzionePlot';
import type { MonthNoteView } from '@/lib/utils/monthNoteView';
import type { EvolutionPoint, GrowthSummary } from '@/lib/utils/storicoSummary';

const GROWTH: GrowthSummary = { first: { year: 2030, month: 1, value: 1000 }, latest: { year: 2030, month: 6, value: 6000 }, snapshotCount: 6, monthsElapsed: 5, delta: 5000, growthPct: 500, cagr: null };
const appNote = { periodKey: '2030-05', accented: true } as MonthNoteView;
const point = (month: number, extra: Partial<EvolutionPoint> = {}): EvolutionPoint => ({ year: 2030, month, date: `0${month}/30`, totalNetWorth: month * 1000, delta: null, ...extra });

const draw = (points: EvolutionPoint[]) => render(<EvoluzionePlot points={points} growth={GROWTH} />);

beforeEach(() => {
  seen.dots.length = 0;
  seen.areas.length = 0;
  seen.groups.length = 0;
});

describe('EvoluzionePlot — the note markers', () => {
  it('draws two per noted month at its value, the rings under the dots', () => {
    const points = [point(1), point(2, { note: 'fenicottero' }), point(3), point(4, { note: 'ornitorinco' }), point(5, { monthNote: appNote }), point(6)];
    draw(points);

    const noted = [points[1], points[3], points[4]];
    expect(seen.dots.map(({ x, y, zIndex }) => ({ x, y, zIndex }))).toEqual([
      ...noted.map((p) => ({ x: p.date, y: p.totalNetWorth, zIndex: 600 })),
      ...noted.map((p) => ({ x: p.date, y: p.totalNetWorth, zIndex: 601 })),
    ]);
    // The default drops a first month rounded a hair before the axis.
    expect(seen.dots.every((dot) => dot.ifOverflow === 'visible')).toBe(true);
    const markers = seen.dots.map((dot) => (dot.shape as (at: { cx: number; cy: number }) => ReactElement<Record<string, unknown>>)({ cx: 10, cy: 20 }));
    expect(markers.every((marker) => marker.type === EvolutionNoteMarker)).toBe(true);
    expect(markers.map(({ props }) => props)).toEqual([
      ...noted.map((payload) => ({ cx: 10, cy: 20, payload, layer: 'ring' })),
      ...noted.map((payload) => ({ cx: 10, cy: 20, payload, layer: 'note' })),
    ]);
  });

  it('keeps each layer in the order of the months when an earlier one is noted later', () => {
    const later = [point(1), point(2), point(3, { note: 'fenicottero' })];
    const { rerender } = draw(later);
    rerender(<EvoluzionePlot points={[point(1), point(2, { monthNote: appNote }), later[2]]} growth={GROWTH} />);

    for (const zIndex of [600, 601]) {
      expect(seen.groups.filter(({ props }) => props.zIndex === zIndex).map(({ props }) => props.x)).toEqual(['02/30', '03/30']);
    }
  });

  it('gives the one Area no dot renderer, and draws no marker without a note', () => {
    draw([point(1), point(2)]);
    expect(seen.areas.map((area) => area.dot)).toEqual([false]);
    expect(seen.dots).toEqual([]);
  });
});
