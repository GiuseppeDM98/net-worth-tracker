/**
 * Tests for lib/utils/andamentoNarrative.ts — the verdict of Patrimonio › Andamento and the phone's
 * two-cell strip, both read from `summarizeMatrix`'s figures.
 */

import { describe, expect, it } from 'vitest';
import { buildAndamentoVerdict, selectAndamentoStrip } from '@/lib/utils/andamentoNarrative';
import type { AndamentoSummary } from '@/lib/utils/andamentoMatrix';
import { VERDICT_REST_SECTION } from '@/lib/utils/mobileSections';
import { narrativeToText } from '@/lib/utils/narrative';
import { validateStrip } from '@/lib/utils/verdictStrip';

const TILE = 'andamento-strumenti';

function summary(overrides: Partial<AndamentoSummary>): AndamentoSummary {
  return { priced: 0, up: 0, down: 0, best: null, worst: null, ...overrides };
}

describe('buildAndamentoVerdict (U8)', () => {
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

describe('selectAndamentoStrip (U8)', () => {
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
