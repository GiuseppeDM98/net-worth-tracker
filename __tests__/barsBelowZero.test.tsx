/**
 * A month below zero is drawn, in Dividendi, in Tracciamento and in Analisi's Scheda (2026-12-27): its bar
 * was missing (an SVG rect of negative height), and the Scheda's axis could start far from zero. A bond's
 * rateo paid is the row that takes an income there. Invented figures.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/firebase/config', () => ({ db: {} }));
vi.mock('@/components/ui/charts/recharts', async (importOriginal) => {
  const { cloneElement } = await import('react');
  return {
    ...(await importOriginal<typeof import('@/components/ui/charts/recharts')>()),
    ResponsiveContainer: ({ children }: { children: React.ReactElement<{ width: number; height: number }> }) => cloneElement(children, { width: 600, height: 200 }),
  };
});

import { cleanup, render, screen } from '@testing-library/react';
import { FlowBarsChart } from '@/components/cashflow/tiles/FlowBarsChart';
import { EntityTrendChart } from '@/components/cashflow/EntityTrendChart';
import { NetIncomeBars } from '@/components/dividends/tiles/NetIncomeBars';
import { CalendarDayCell } from '@/components/dividends/CalendarDayCell';
import type { Dividend } from '@/types/dividend';
import type { MonthFlow } from '@/lib/utils/tracciamentoSummary';

const HEIGHT = 180;
const bars = () =>
  [...screen.getByRole('img').querySelectorAll('g > rect')].map((rect) => ({ y: Number(rect.getAttribute('y')), height: Number(rect.getAttribute('height')), fill: rect.getAttribute('fill') }));
const baseline = () => Number(screen.getByRole('img').querySelector('line')!.getAttribute('y1'));

afterEach(cleanup);

describe('Dividendi’s calendar', () => {
  const day = (net: number, announced = false) => {
    const { container } = render(<CalendarDayCell date={new Date(2026, 8, 6, 12)} isCurrentMonth isToday={false} dividends={[{ assetTicker: 'BTP', netAmount: net } as Dividend]} onClick={() => {}} ariaLabel="6 settembre" announced={announced} tabIndex={0} onFocus={() => {}} cellRef={() => {}} />);
    return [...container.querySelectorAll('span')].find((span) => span.textContent?.includes('€') && span.className.includes('font-mono'))!;
  };

  it('prints a day of rateos paid as a loss, with its minus', () => {
    expect(day(-160).textContent).toMatch(/^−160/);
    expect(day(-160).className).toContain('text-destructive');
    expect(day(160).className).toContain('text-positive');
    expect(day(-160, true).className).toContain('text-muted-foreground');
  });
});

describe('Dividendi’s bars', () => {
  const point = (key: string, value: number) => ({ key, label: key, value, caption: key });

  it('should hang a month below zero from the baseline, in the loss colour, inside the plot', () => {
    render(<NetIncomeBars points={[point('mar', 200), point('set', -160)]} ariaLabel="Netto." />);
    const [up, down] = bars();
    expect(up.fill).toBe('var(--chart-2)');
    expect(up.y + up.height).toBeCloseTo(baseline());
    expect(down).toMatchObject({ y: baseline(), fill: 'var(--destructive)' });
    expect(down.height).toBeCloseTo(up.height * 0.8);
    expect(down.y + down.height).toBeLessThan(HEIGHT);
  });

  it('should draw the average of the closed years below zero too: the footer names it', () => {
    render(<NetIncomeBars points={[point('2025', -150), point('2026', 320)]} reference={-150} ariaLabel="Netto." />);
    const dashed = screen.getByRole('img').querySelector('line[stroke-dasharray]')!;
    expect(Number(dashed.getAttribute('y1'))).toBeCloseTo(baseline() + bars()[0].height);
  });

  it('should leave the bars of positive months where they were', () => {
    render(<NetIncomeBars points={[point('mar', 200), point('giu', 100)]} ariaLabel="Netto." />);
    expect(baseline()).toBe(HEIGHT - 0.5);
    expect(bars()).toEqual([{ y: 6, height: 174, fill: 'var(--chart-2)' }, { y: 93, height: 87, fill: 'var(--chart-2)' }]);
  });
});

describe('Tracciamento’s bars', () => {
  const flow = (label: string, income: number, expenses: number) => ({ key: label, label, year: 2030, month: 1, income, expenses, net: income - expenses, savingsRate: null, reading: { kind: 'none' }, scheduled: false }) as MonthFlow;

  it('should hang an income below zero from the baseline the spending stands on', () => {
    render(<FlowBarsChart flows={[flow('Ago', 2000, 800), flow('Set', -900, 800)]} highlightKey={null} />);
    const [, , income, expenses] = bars();
    expect(income).toMatchObject({ y: baseline(), fill: 'var(--destructive)' });
    expect(income.height / expenses.height).toBeCloseTo(900 / 800);
    expect(expenses.y + expenses.height).toBeCloseTo(baseline());
  });
});

describe('the Scheda’s trend', () => {
  const ticks = () => [...screen.getByRole('img').querySelectorAll('.recharts-yAxis-tick-labels .recharts-cartesian-axis-tick-value')].map((tick) => (tick.textContent ?? '').replace(/\u00A0/g, ' '));
  const draw = (data: { label: string; value: number; prevYearValue: number | null }[]) => render(<EntityTrendChart data={data} seriesName="Entrate" color="green" height={200} />);

  it('should keep zero on the axis with every month below it', () => {
    draw([{ label: 'Gen', value: -481, prevYearValue: null }, { label: 'Feb', value: -506, prevYearValue: -482 }]);
    expect(ticks()).toContain('0 €');
  });

  it('should keep the room of the year before when that one is above zero', () => {
    draw([{ label: 'Gen', value: -400, prevYearValue: 300 }, { label: 'Feb', value: -500, prevYearValue: 200 }]);
    expect(ticks()).toContain('0 €');
    expect(ticks().some((tick) => /^\d*[1-9]\d* €$/.test(tick))).toBe(true);
  });
});
