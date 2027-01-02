/**
 * Dettaglio's two bar charts keep zero on the axis when every value is below it, in € and in %. Recharts draws
 * for real here, in a box of a given size: the ticks are the ones on screen. Seen red on 2026-12-27 with its
 * default range, which put a single falling year between −11.998 and −12.002 €; on 2027-01-02 with a year of no percentage
 * read as a zero by the domain and dropped by Recharts, and with the tip's `filterNull` left at its default.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/firebase/config', () => ({ db: {} }));
vi.mock('@/components/dashboard/LaborMetricsChart', () => ({ default: () => null }));
vi.mock('@/components/ui/charts/recharts', async (importOriginal) => {
  const { cloneElement } = await import('react');
  return {
    ...(await importOriginal<typeof import('@/components/ui/charts/recharts')>()),
    ResponsiveContainer: ({ children }: { children: React.ReactElement<{ width: number; height: number }> }) => cloneElement(children, { width: 600, height: 200 }),
  };
});

import { createRef } from 'react';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { StoricoDettaglioBody } from '@/components/history/StoricoDettaglioBody';
import type { MonthlyDriverRow } from '@/lib/utils/storicoNarrative';

const year = (name: string, variation: number, variationPercentage: number | null) => ({ year: name, variation, variationPercentage });
const month = (m: number, netSavings: number, market: number, taxes = 0) => ({ year: 2030, month: m, netSavings, market, taxes, debtRepaid: 0, pensionContributions: 0, otherProperties: 0, otherPension: 0, otherHoldings: 0, otherAccounts: 0, other: 0, netWorthGrowth: netSavings + market - taxes, isMarketMeasured: true }) as MonthlyDriverRow;

function draw(yearlyVariation: ReturnType<typeof year>[], monthlyDrivers: MonthlyDriverRow[] = []) {
  render(
    <StoricoDettaglioBody currentYear={2030} startYear={2025} yearlyVariation={yearlyVariation} monthlyDrivers={monthlyDrivers} driverYears={[2030]} labor={null} notes={[]} snapshotCount={5} onAddNote={() => {}}
      monthNotes={[]} monthNotesFailed={false} onRetryMonthNotes={() => {}} onOpenMonthNote={() => {}} notesAddRef={createRef<HTMLButtonElement>()} ringedNoteCount={0} />,
  );
}

const ticks = (label: RegExp) =>
  [...screen.getByRole('img', { name: label }).querySelectorAll('.recharts-yAxis-tick-labels .recharts-cartesian-axis-tick-value')].map((tick) => (tick.textContent ?? '').replace(/\u00A0/g, ' '));
const YEARS = /^Variazione del patrimonio per anno/;
const MONTHS = /^Risparmio, mercato/;

afterEach(cleanup);

describe('StoricoDettaglio — the bars start from zero', () => {
  it.each([
    ['one falling year', [year('2030', -12_000, -12)], '0 €', '0%'],
    ['two falling years', [year('2029', -9_000, -8), year('2030', -12_000, -12)], '0 €', '0%'],
    ['a year from zero beside two falling ones', [year('2028', 5_000, null), year('2029', -9_000, -10), year('2030', -2_000, -2)], '0 €', '0%'],
  ])('%s', (_, rows, euro, percent) => {
    draw(rows);
    expect(ticks(YEARS)).toContain(euro);
    expect(ticks(YEARS)).toHaveLength(5);
    fireEvent.click(screen.getByText('%'));
    expect(ticks(YEARS)).toContain(percent);
  });

  it('says «—» in the tip of a year with no percentage', async () => {
    draw([year('2029', 5_000, null), year('2030', 9_000, 8)]);
    fireEvent.click(screen.getByText('%'));
    const chart = screen.getByRole('img', { name: YEARS });
    fireEvent.mouseMove(chart.closest('.recharts-wrapper') ?? chart, { clientX: 150, clientY: 100 });
    await waitFor(() => expect(document.querySelector('.recharts-tooltip-wrapper')?.textContent).toBe('Anno 2029Variazione : —'));
  });

  it('leaves the axis of the other years as it was', () => {
    draw([year('2029', 9_000, 8), year('2030', -3_000, -2)]);
    expect(ticks(YEARS)).toEqual(['−3k €', '0 €', '3k €', '6k €', '9k €']);
    cleanup();
    draw([year('2030', 12_000, 12)]);
    expect(ticks(YEARS)).toEqual(['0 €', '3k €', '6k €', '9k €', '12k €']);
  });

  it.each([
    ['without taxes', 0],
    ['with taxes in every month', 500],
  ])('months whose bars are all negative, %s', (_, taxes) => {
    draw([], [month(9, -1_000, -2_000, taxes), month(10, -1_000, -2_000, taxes)]);
    expect(ticks(MONTHS)).toContain('0 €');
  });
});
