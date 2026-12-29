/**
 * Unit tests for pdfTimeFilters.ts, focused on filterExpensesByTime's
 * cashflowHistoryStartYear floor for "Totale" PDF exports.
 */

import { describe, it, expect } from 'vitest';
import {
  filterExpensesByTime,
  splitAtToday,
  DEFAULT_CASHFLOW_HISTORY_START_YEAR,
  getTimeFilterLabel,
} from '@/lib/utils/pdfTimeFilters';

function makeExpense(year: number, month: number) {
  return { date: new Date(year, month - 1, 15) };
}

describe('filterExpensesByTime', () => {
  it('applies the configured cashflowHistoryStartYear floor for total exports', () => {
    const expenses = [
      makeExpense(2022, 6),
      makeExpense(2023, 6),
      makeExpense(2024, 6),
    ];

    const result = filterExpensesByTime(expenses, 'total', undefined, undefined, 2023);

    expect(result).toEqual([makeExpense(2023, 6), makeExpense(2024, 6)]);
  });

  it('falls back to DEFAULT_CASHFLOW_HISTORY_START_YEAR when no floor is configured', () => {
    const expenses = [
      makeExpense(DEFAULT_CASHFLOW_HISTORY_START_YEAR - 1, 6),
      makeExpense(DEFAULT_CASHFLOW_HISTORY_START_YEAR, 1),
    ];

    const result = filterExpensesByTime(expenses, 'total');

    expect(result).toEqual([makeExpense(DEFAULT_CASHFLOW_HISTORY_START_YEAR, 1)]);
  });

  it('does not apply the total floor to yearly/monthly exports, which are already period-bound', () => {
    const expenses = [makeExpense(2020, 3), makeExpense(2024, 3)];

    const yearly = filterExpensesByTime(expenses, 'yearly', 2024, undefined, 2023);
    const monthly = filterExpensesByTime(expenses, 'monthly', 2024, 3, 2023);

    expect(yearly).toEqual([makeExpense(2024, 3)]);
    expect(monthly).toEqual([makeExpense(2024, 3)]);
  });
});

describe('splitAtToday', () => {
  const at = (iso: string) => ({ date: new Date(iso) });

  it('cuts on the Italian day, whatever the clock of the machine', () => {
    // 23:30 UTC on 14 July is 01:30 of the 15th in Rome: a row of that day has happened, one of the 16th has not.
    const today = new Date('2026-07-14T23:30:00Z');
    const rows = [at('2026-07-15T10:00:00Z'), at('2026-07-15T21:59:00Z'), at('2026-07-15T22:30:00Z')];
    expect(splitAtToday(rows, today)).toEqual({ lived: rows.slice(0, 2), scheduled: rows.slice(2) });
  });

  it('leaves out only what is to come in each period', () => {
    const today = new Date('2026-07-15T10:00:00Z');
    const rows = [at('2025-07-20T10:00:00Z'), at('2026-07-10T10:00:00Z'), at('2026-07-20T10:00:00Z'), at('2026-09-20T10:00:00Z')];
    const ahead = (filter: 'total' | 'yearly' | 'monthly', year?: number, month?: number) => splitAtToday(filterExpensesByTime(rows, filter, year, month), today).scheduled.length;
    expect([ahead('total'), ahead('yearly', 2026), ahead('monthly', 2026, 7), ahead('yearly', 2025)]).toEqual([2, 2, 1, 0]);
  });
});

describe('getTimeFilterLabel', () => {
  const validation = { currentYear: 2030, currentMonth: 3 } as Parameters<typeof getTimeFilterLabel>[1];

  it('names each period in Italian', () => {
    expect(getTimeFilterLabel('total', validation)).toBe('Tutto lo storico');
    expect(getTimeFilterLabel('yearly', validation)).toBe('Anno (2030)');
    expect(getTimeFilterLabel('monthly', validation)).toBe('Mese (3/2030)');
  });
});
