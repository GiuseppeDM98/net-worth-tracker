/**
 * lib/utils/analisiFigures.ts — from the rows to the verdict, the function the tab and the server both call.
 * Invented, round figures (`fixtures/analisiFirstScreen.ts`).
 *
 * Seen red with the anomalies read from the floor on (`baseExpenses`).
 */
import { describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/firebase/config', () => ({ auth: { currentUser: null }, db: {} }));

import { computeAnalisiFigures, dayOf, monthOf, resolvePeriodLabel } from '@/lib/utils/analisiFigures';
import { analisiInput, analisiRows, at, olderRows, row } from './fixtures/analisiFirstScreen';

describe('computeAnalisiFigures', () => {
  it('measures the default period: twelve months of this year against twelve of the last', () => {
    const figures = computeAnalisiFigures(analisiInput());
    // Tana 12 × 500, Cibo Okapi 6 × 250, Svago 5 × 100 + 160.
    expect(figures.totals).toMatchObject({ income: 12000, expenses: 8160, net: 3840 });
    expect(figures.comparisonYear).toBe(2025);
    expect(figures.pacing?.expenses.delta).toBe(8160 - 9600);
    expect(figures.expenseSlices[0]).toMatchObject({ name: 'Tana', value: 6000 });
    expect(figures.subCategorySlices[0]).toMatchObject({ value: 6000 });
    expect(figures.flow.expensesTotal).toBe(8160);
    expect(figures.verdict.headline).toBe("Nel 2026 spendi meno dell'anno scorso.");
  });

  it('finds the category that ran 60% above its six months before', () => {
    const { singleMonth, anomalies } = computeAnalisiFigures(analisiInput());
    expect(singleMonth).toEqual({ year: 2026, month: 6 });
    expect(anomalies.map((anomaly) => anomaly.key)).toHaveLength(1);
    expect(anomalies[0].key).toContain('Svago');
  });

  it('counts the rows still in calendar in the totals, and names them apart', () => {
    const figures = computeAnalisiFigures(analisiInput());
    // Tana from July to December.
    expect(figures.scheduled).toMatchObject({ expenses: 3000 });
    const nextDay = computeAnalisiFigures(analisiInput({ now: at('2026-07-05T23:30:00') }));
    expect(nextDay.scheduled).toMatchObject({ expenses: 2500 });
    expect(nextDay.totals.expenses).toBe(figures.totals.expenses);
  });

  it('cuts «Da inizio anno» at the end of today’s month, on both years', () => {
    const { totals, pacing } = computeAnalisiFigures(analisiInput({ period: { mode: 'ytd', year: 2026, month: null } }));
    expect(totals.expenses).toBe(6 * 500 + 1500 + 660);
    expect(pacing?.expenses.delta).toBe(5160 - 4800);
  });

  it('has nothing to compare in the whole history, which closes on the current year', () => {
    const plan = row(2031, 1, 9, 'debt', 'Rata Narvalo', -4000);
    const figures = computeAnalisiFigures(analisiInput({ expenses: [...analisiRows(), plan], period: { mode: 'history', year: null, month: null } }));
    expect(figures.totals.expenses).toBe(8160 + 9600);
    expect(figures).toMatchObject({ pacing: null, comparisonYear: null, comparisonRows: null, singleMonth: null });
  });

  it('compares a past year only from the floor on', () => {
    const past = { mode: 'year', year: 2025, month: null } as const;
    const expenses = [...analisiRows(), ...olderRows()];
    expect(computeAnalisiFigures(analisiInput({ expenses, period: past })).comparisonYear).toBeNull();
    const floored = computeAnalisiFigures(analisiInput({ expenses, period: past, historyStartYear: 2024 }));
    expect(floored.pacing?.expenses.delta).toBe(9600 - 10800);
  });

  it('should compare nothing when the floor is above last year', () => {
    expect(computeAnalisiFigures(analisiInput({ historyStartYear: 2026 }))).toMatchObject({ comparisonYear: null, pacing: null, baseline: null });
  });

  // March 2026: four of the six months before are in 2025, under the floor.
  it('never cuts the baseline of the anomalies at the floor', () => {
    const expenses = [...analisiRows().filter((expense) => !(expense.categoryName === 'Svago' && monthOf(expense).year === 2026 && monthOf(expense).month === 3)), row(2026, 3, 9, 'variable', 'Svago', -160)];
    const { anomalies } = computeAnalisiFigures(analisiInput({ expenses, now: at('2026-03-15T12:00:00'), historyStartYear: 2026 }));
    expect(anomalies).toHaveLength(1);
  });

  // 00:30 in Rome on 1 January is still December in UTC, where the server runs.
  it('puts a row in its Italian day', () => {
    const newYear = { ...row(2026, 1, 1, 'variable', 'Svago', -100), date: at('2026-01-01T00:30:00') };
    expect(monthOf(newYear)).toEqual({ year: 2026, month: 1 });
    expect(dayOf(newYear)).toEqual({ year: 2026, month: 1, day: 1 });
  });

  it('names the period', () => {
    const label = (year: number | null, month: number | null) => resolvePeriodLabel({ mode: year === null ? 'history' : 'year', year, month });
    expect([label(null, null), label(2025, 8), label(2025, null)]).toEqual(['Storico completo', 'Agosto 2025', '2025']);
  });
});
