/** The Evoluzione legend: «con nota», one entry per ink of the app's rings, nothing when empty; the footer counts the user's notes. */
import { describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/firebase/config', () => ({ db: {} }));
vi.mock('@/components/ui/charts/recharts', () => ({ Area: () => null, AreaChart: () => null, CartesianGrid: () => null, ResponsiveContainer: () => null, Tooltip: () => null, XAxis: () => null, YAxis: () => null }));
vi.mock('@/components/dashboard/OverviewAnimatedCurrency', () => ({ OverviewAnimatedCurrency: () => null }));

import { render, screen } from '@testing-library/react';
import { EvoluzioneTile } from '@/components/history/tiles/EvoluzioneTile';
import type { EvolutionPoint, GrowthPace, GrowthSummary } from '@/lib/utils/storicoSummary';

const GROWTH: GrowthSummary = { first: { year: 2029, month: 1, value: 1000 }, latest: { year: 2029, month: 2, value: 2000 }, snapshotCount: 2, monthsElapsed: 1, delta: 1000, growthPct: 100, cagr: null };
const PACE: GrowthPace = { trailingDelta: null, trailingPct: null, trailingMonthly: null, lifetimeMonthly: null, verdict: null };
const POINTS: EvolutionPoint[] = [1, 2].map((month) => ({ year: 2029, month, date: `0${month}/29`, totalNetWorth: month * 1000, delta: null }));

const tile = (noteCount: number, monthNoteLegend: { label: string; accented: boolean }[]) =>
  render(<EvoluzioneTile aside="x" reading={null} growth={GROWTH} pace={PACE} points={POINTS} noteCount={noteCount} monthNoteLegend={monthNoteLegend} onAddNote={() => {}} />);

describe('EvoluzioneTile — the legend', () => {
  it('names the app’s ring beside «con nota», in the accent or muted', () => {
    tile(1, [{ label: "nota dell'AI", accented: true }]);
    const entry = screen.getByText("nota dell'AI");
    expect(entry.parentElement?.textContent).toBe("con notanota dell'AI");
    expect((entry.firstElementChild as HTMLElement).style.borderColor).toBe('var(--ai-accent)');
  });

  it('draws the muted ring and no «con nota» without user notes', () => {
    tile(0, [{ label: "nota dell'app", accented: false }]);
    expect(screen.queryByText('con nota')).toBeNull();
    expect((screen.getByText("nota dell'app").firstElementChild as HTMLElement).style.borderColor).toBe('var(--muted-foreground)');
  });

  it('lists both inks, and counts the footer’s notes as the user’s', () => {
    tile(1, [{ label: "nota dell'AI", accented: true }, { label: 'nota riscritta', accented: false }]);
    expect(screen.getByText('con nota').parentElement?.textContent).toBe("con notanota dell'AInota riscritta");
    expect(screen.getByRole('button', { name: '1 nota tua · aggiungi una nota' })).toBeTruthy();
    document.body.innerHTML = '';
    tile(2, []);
    expect(screen.getByRole('button', { name: '2 note tue · aggiungi una nota' })).toBeTruthy();
  });

  it('keeps «con nota» alone without an app note, and draws no legend without either', () => {
    tile(1, []);
    expect(screen.getByText('con nota').parentElement?.textContent).toBe('con nota');
    document.body.innerHTML = '';
    const { container } = tile(0, []);
    expect(container.querySelector('[aria-hidden="true"].text-muted-foreground')).toBeNull();
  });
});
