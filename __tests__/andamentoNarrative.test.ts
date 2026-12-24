/**
 * Tests for lib/utils/andamentoNarrative.ts — the verdict of Patrimonio › Andamento and the phone's
 * two-cell strip, both read from `summarizeMatrix`'s figures.
 */

import { describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/firebase/config', () => ({ db: {} }));
vi.mock('@/lib/utils/authFetch', () => ({ authenticatedFetch: vi.fn() }));
vi.mock('@/lib/services/dashboardOverviewInvalidation', () => ({ invalidateDashboardOverviewSummary: vi.fn() }));
vi.mock('firebase/firestore', () => ({ doc: vi.fn(), getDoc: vi.fn(), setDoc: vi.fn(), deleteField: vi.fn() }));

import { buildAndamentoVerdict, buildClassVerdict, selectAndamentoStrip, selectClassStrip } from '@/lib/utils/andamentoNarrative';
import type { AndamentoSummary, ClassMatrix } from '@/lib/utils/andamentoMatrix';
import { closedVerdictViolations, composeClosedVerdict } from '@/lib/utils/closedVerdict';
import { VERDICT_REST_SECTION } from '@/lib/utils/mobileSections';
import { narrativeToText } from '@/lib/utils/narrative';
import { validateStrip } from '@/lib/utils/verdictStrip';

const TILE = 'andamento-strumenti';

function summary(overrides: Partial<AndamentoSummary>): AndamentoSummary {
  return { priced: 0, up: 0, down: 0, best: null, worst: null, ...overrides };
}

describe('buildAndamentoVerdict', () => {
  it('should read more up as positive on the current year, best and worst in the sentence, title only on a phone', () => {
    const verdict = buildAndamentoVerdict(
      summary({ priced: 5, up: 3, down: 2, best: { label: 'ETF Alfa', pct: 12.5 }, worst: { label: 'Azione Beta', pct: -4 } }),
      6,
      2026,
      true,
    );

    expect(verdict.headline).toBe('Da inizio anno 3 strumenti su 5 sono saliti.');
    expect(narrativeToText(verdict.sentence)).toBe('Il migliore: ETF Alfa +12,5%. Il peggiore: Azione Beta −4,0%.');
    expect(verdict.leadLength).toBe(0);
    expect(verdict.tone).toBe('positive');
  });

  it('should read more down as negative on a past year, even when the best rose the most', () => {
    const verdict = buildAndamentoVerdict(
      summary({ priced: 3, up: 1, down: 2, best: { label: 'ETF Alfa', pct: 40 }, worst: { label: 'Azione Beta', pct: -1 } }),
      3,
      2024,
      false,
    );

    expect(verdict.headline).toBe('Nel 2024 1 strumento su 3 è salito.');
    expect(verdict.tone).toBe('negative');
  });

  it('should say only «Il migliore» with one measured instrument', () => {
    const verdict = buildAndamentoVerdict(summary({ priced: 1, up: 1, best: { label: 'ETF Alfa', pct: 2 } }), 1, 2026, true);

    expect(verdict.headline).toBe('Da inizio anno 1 strumento su 1 è salito.');
    expect(narrativeToText(verdict.sentence)).toBe('Il migliore: ETF Alfa +2,0%.');
    expect(verdict.tone).toBe('positive');
  });

  it('should say «nessuno strumento» at zero up, neutral when up equals down', () => {
    const verdict = buildAndamentoVerdict(summary({ priced: 2, best: { label: 'ETF Alfa', pct: 0 }, worst: { label: 'Azione Beta', pct: 0 } }), 2, 2026, true);
    expect(verdict.headline).toBe('Da inizio anno nessuno strumento su 2 è salito.');
    expect(verdict.tone).toBe('neutral');
  });

  it('should send to «Valore €» when there are rows and none is measured', () => {
    const verdict = buildAndamentoVerdict(summary({}), 3, 2025, false);

    expect(verdict.headline).toBe('Nessuno strumento ha un prezzo da confrontare nel 2025.');
    expect(narrativeToText(verdict.sentence)).toBe('Guarda il Valore €.');
    expect(verdict.tone).toBe('neutral');
  });

  it('should open «Storico» from its first month, and say «nello storico» with nothing measured', () => {
    const verdict = buildAndamentoVerdict(summary({ priced: 5, up: 3, down: 2, best: { label: 'ETF Alfa', pct: 26.8 } }), 5, { from: { year: 2026, month: 7 } }, false);
    expect(verdict.headline).toBe('Da luglio 2026 3 strumenti su 5 sono saliti.');

    const none = buildAndamentoVerdict(summary({}), 2, { from: { year: 2026, month: 7 } }, false);
    expect(none.headline).toBe('Nessuno strumento ha un prezzo da confrontare nello storico.');
  });
});

// Seen red on 2026-12-24 with `restLabel` dropped from the priced return.
describe("the phone's closed verdict of both views, with the page's own strip", () => {
  const closedOf = (value: AndamentoSummary) => {
    const strip = selectAndamentoStrip(value, TILE);
    const model = composeClosedVerdict(buildAndamentoVerdict(value, 3, 2026, true), strip);
    expect(closedVerdictViolations(model, strip)).toEqual([]);
    return model;
  };

  it('should name what the button opens: the best and the worst, or the best alone', () => {
    const best = { label: 'ETF Alfa', pct: 12.5 };
    expect(closedOf(summary({ priced: 5, up: 3, down: 2, best, worst: { label: 'Azione Beta', pct: -4 } })).restLabel).toBe('il migliore e il peggiore');
    expect(closedOf(summary({ priced: 1, up: 1, best })).restLabel).toBe('il migliore');
    // Nothing priced: one line, whole (owner, 2026-12-24).
    const none = closedOf(summary({}));
    expect(none.leadLength).toBeUndefined();
    expect(narrativeToText(none.sentence)).toBe('Guarda il Valore €.');
  });

  it('should name the weight of today or of the year\'s end, and hide nothing with two months missing', () => {
    const closedClass = (matrix: ClassMatrix, isCurrentYear: boolean) => {
      const strip = selectClassStrip(matrix, TILE);
      const model = composeClosedVerdict(buildClassVerdict(matrix, isCurrentYear), strip);
      expect(closedVerdictViolations(model, strip)).toEqual([]);
      return model;
    };
    const rows: Array<[string, number, number]> = [['Azioni', 2.3, 62.3], ['Obbligazioni', -1.7, 28.3]];
    expect(closedClass(classMatrix(2026, { year: 2025, month: 12 }, rows), true).restLabel).toBe('il peso di oggi');
    expect(closedClass(classMatrix('all', { year: 2024, month: 11 }, rows), false).restLabel).toBe('il peso di oggi');
    expect(closedClass(classMatrix(2025, { year: 2024, month: 12 }, rows), false).restLabel).toBe('il peso a fine 2025');
    expect(closedClass(classMatrix(2026, null, []), true).sentence).toEqual([]);
  });
});

describe('selectAndamentoStrip', () => {
  it('should build two cells that pass validateStrip against the tile and «Il perché»', () => {
    const strip = selectAndamentoStrip(summary({ priced: 5, up: 3, best: { label: 'ETF Alfa', pct: 12.5 } }), TILE);

    expect(strip.map((cell) => [cell.label, cell.value, cell.opens])).toEqual([
      ['Saliti su 5', 3, TILE],
      ['Migliore', 12.5, VERDICT_REST_SECTION],
    ]);
    expect(validateStrip(strip, [TILE, VERDICT_REST_SECTION])).toEqual([]);
  });

  it('should give «Migliore» its reason when nothing is measured', () => {
    const strip = selectAndamentoStrip(summary({}), TILE);
    expect(strip[1]).toMatchObject({ value: null, reason: 'nessuno strumento misurato' });
    expect(validateStrip(strip, [TILE, VERDICT_REST_SECTION])).toEqual([]);
  });
});

// ─── The classes' verdict and strip (2026-11-30) ───

function classMatrix(period: number | 'all', base: { year: number; month: number } | null, rows: Array<[string, number, number]>): ClassMatrix {
  return {
    period,
    columns: [],
    months: [],
    baseMonth: base,
    rows: rows.map(([label, ytdPoints, endWeight]) => ({
      cls: label,
      label,
      baseWeight: endWeight - ytdPoints,
      baseValue: null,
      cells: [],
      ytdPoints,
      endWeight,
      ytdValueDelta: null,
    })),
  };
}

describe('buildClassVerdict', () => {
  // Seen red with the tone taken from the sign of the move.
  it('names the class that moved most, neutral whatever the sign', () => {
    const rise = buildClassVerdict(classMatrix(2026, { year: 2025, month: 12 }, [['Azioni', 2.3, 62.3], ['Obbligazioni', -1.7, 28.3]]), true);
    expect(rise.headline).toBe('Da inizio anno il peso che si è mosso di più è Azioni: +2,3 punti');
    expect(narrativeToText(rise.sentence)).toBe('Ora è al 62,3% del patrimonio netto.');
    expect(rise.tone).toBe('neutral');
    const fall = buildClassVerdict(classMatrix(2026, { year: 2025, month: 12 }, [['Azioni', 1, 50], ['Obbligazioni', -4.2, 20]]), true);
    expect(fall.headline).toContain('Obbligazioni: −4,2 punti');
    expect(fall.tone).toBe('neutral');
  });

  it('names the window: a base that is not December, a past year, the history', () => {
    const rows: Array<[string, number, number]> = [['Azioni', 2.3, 62.3]];
    expect(buildClassVerdict(classMatrix(2026, { year: 2026, month: 3 }, rows), true).headline).toMatch(/^Da marzo il peso/);
    const past = buildClassVerdict(classMatrix(2025, { year: 2024, month: 12 }, rows), false);
    expect(past.headline).toMatch(/^Nel 2025 il peso/);
    expect(narrativeToText(past.sentence)).toBe('A fine 2025 era al 62,3% del patrimonio netto.');
    expect(buildClassVerdict(classMatrix('all', { year: 2024, month: 11 }, rows), false).headline).toMatch(/^Da novembre 2024 il peso/);
  });

  it('says two months are needed when nothing is measured', () => {
    expect(buildClassVerdict(classMatrix(2026, null, []), true).headline).toBe('Servono due mesi di storia per leggere i pesi');
  });
});

describe('selectClassStrip', () => {
  // Seen red with both cells opening the tile.
  it('has two neutral cells, the rise opening the tile and the fall «Il perché», and passes validateStrip', () => {
    const strip = selectClassStrip(classMatrix(2026, { year: 2025, month: 12 }, [['Azioni', 2.3, 62.3], ['Obbligazioni', -1.7, 28.3], ['Liquidità', 0.4, 9.4]]), TILE);
    expect(strip).toHaveLength(2);
    expect(strip[0]).toMatchObject({ label: 'Più su: Azioni', value: 2.3, format: 'points', tone: 'neutral', opens: TILE });
    expect(strip[1]).toMatchObject({ label: 'Più giù: Obbligazioni', value: -1.7, opens: VERDICT_REST_SECTION });
    expect(validateStrip(strip, [TILE, VERDICT_REST_SECTION])).toEqual([]);
  });

  it('a side with no class has a null value and its reason', () => {
    const strip = selectClassStrip(classMatrix(2026, { year: 2025, month: 12 }, [['Azioni', 2.3, 62.3]]), TILE);
    expect(strip[1]).toMatchObject({ label: 'Più giù', value: null, reason: 'nessuna classe' });
    expect(validateStrip(strip, [TILE, VERDICT_REST_SECTION])).toEqual([]);
  });
});
