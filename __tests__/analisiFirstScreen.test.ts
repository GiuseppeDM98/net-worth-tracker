/**
 * lib/utils/analisiFirstScreen.ts — Analisi's first screen, composed by the module the tab and the server both
 * call, and the window of rows the server reads for it. Invented, round figures (`fixtures/analisiFirstScreen.ts`).
 *
 * Seen red with the window started on 1 January of this year.
 */
import { describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/firebase/config', () => ({ auth: { currentUser: null }, db: {} }));

import { analisiSummaryWindow, composeAnalisiFirstScreen, defaultAnalisiPeriod } from '@/lib/utils/analisiFirstScreen';
import { computeAnalisiFigures, type AnalisiFiguresInput } from '@/lib/utils/analisiFigures';
import { selectAnalisiStrip } from '@/lib/utils/analisiSummary';
import { closedVerdictViolations, composeClosedVerdict } from '@/lib/utils/closedVerdict';
import { removeUndefinedDeep } from '@/lib/utils/firestoreData';
import { formatStripFigure } from '@/lib/utils/verdictStrip';
import { analisiInput, analisiRows, at, olderRows } from './fixtures/analisiFirstScreen';

const screenOf = (overrides?: Partial<AnalisiFiguresInput>) => {
  const input = analisiInput(overrides);
  return composeAnalisiFirstScreen(computeAnalisiFigures(input), input.period, input.today, input.historyStartYear);
};

describe('composeAnalisiFirstScreen', () => {
  it('returns the verdict, the strip, the calendar line and the tile of the rows', () => {
    const figures = computeAnalisiFigures(analisiInput());
    const screen = screenOf();
    expect(screen.strip).toEqual(selectAnalisiStrip(figures.totals, { notStarted: false }));
    expect(screen.strip.map((figure) => formatStripFigure(figure)?.text.replace(/\s/g, ' '))).toEqual(['12.000 €', '3840 €']);
    expect(screen.verdict).toEqual(composeClosedVerdict(figures.verdict, screen.strip));
    expect(closedVerdictViolations(screen.verdict, screen.strip)).toEqual([]);
    expect((screen.scope ?? []).map((segment) => segment.text).join('').replace(/\s/g, ' ')).toContain('3000 €');
    expect(screen).toMatchObject({ year: 2026, hasRows: true, classifica: { eyebrow: 'Dove vanno i soldi · 2026', spending: 8160 } });
    expect(screen.classifica.categories.map((slice) => slice.name)).toEqual(['Tana', 'Cibo Okapi', 'Svago']);
  });

  // The stored document: `undefined` would be refused by Firestore, a Date would come back a string.
  it('is plain JSON once the undefined are out: the store gives back what went in', () => {
    const screen = screenOf();
    expect(JSON.parse(JSON.stringify(screen))).toEqual(removeUndefinedDeep(screen));
    const holdsDate = (value: unknown): boolean => value instanceof Date || (typeof value === 'object' && value !== null && Object.values(value).some(holdsDate));
    expect(holdsDate(screen)).toBe(false);
  });

  it('says it holds no row when the year has none, whatever the years before held', () => {
    expect(screenOf({ expenses: [] }).hasRows).toBe(false);
    expect(screenOf({ expenses: olderRows() }).hasRows).toBe(false);
  });
});

describe('analisiSummaryWindow', () => {
  const inWindow = (now: Date) => {
    const { start, end } = analisiSummaryWindow(now);
    return (expense: { date: Date }) => expense.date >= start && expense.date <= end;
  };

  it('spans last year and this one, in Italy', () => {
    const window = { start: at('2025-01-01T00:00:00'), end: at('2026-12-31T23:59:59.999') };
    expect(analisiSummaryWindow(at('2026-06-15T12:00:00'))).toEqual(window);
    // Half past midnight on 1 January in Rome is still last year in UTC.
    expect(analisiSummaryWindow(at('2026-01-01T00:30:00'))).toEqual(window);
    expect(analisiSummaryWindow(at('2025-12-31T23:30:00')).end).toEqual(at('2025-12-31T23:59:59.999'));
  });

  // January and February are the months whose anomalies read last year the most.
  it.each(['2026-01-01T00:30:00', '2026-02-10T12:00:00', '2026-06-15T12:00:00', '2026-12-31T23:30:00'])('holds every row the default period reads (%s)', (wall) => {
    const now = at(wall);
    const rows = [...analisiRows(), ...olderRows()];
    for (const historyStartYear of [2020, 2025, 2026]) {
      const kept = screenOf({ now, historyStartYear, expenses: rows.filter(inWindow(now)) });
      expect(kept).toEqual(screenOf({ now, historyStartYear, expenses: rows }));
      expect(kept.hasRows).toBe(true);
    }
  });

  it('opens on the running year, no month', () => {
    expect(defaultAnalisiPeriod({ year: 2026, month: 6 })).toEqual({ mode: 'current', year: 2026, month: null });
  });
});
