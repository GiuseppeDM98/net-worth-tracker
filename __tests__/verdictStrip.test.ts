/**
 * Tests for lib/utils/verdictStrip.ts — the strip under a phone's verdict (The First-Screen
 * Rule, since 2026-10-10): the nine formats, the signs, the zero, the validation and the lifted
 * blocks.
 *
 * Falsified on 2026-10-10: «−83 €» went red with `cachedFormatCurrencyEUR(value, true)` called
 * on the signed value (Intl prints the hyphen-minus, U+002D); «a null value prints nothing» went
 * red returning «0 €» for `null`; «a null cell lifts nothing» went red with the `value !== null`
 * filter removed from `liftedBlocks`.
 *
 * The packing (2026-12-23): «a figure by its glyphs» went red counting the space before «€»; «four cells
 * two and two» went red with the rule that splits three and one removed from `stripCellSpans`.
 */

import { describe, expect, it } from 'vitest';
import {
  formatStripFigure,
  liftedBlocks,
  MAX_STRIP_FIGURES,
  minStripSpan,
  stripCellSpans,
  validateStrip,
  type StripFigure,
} from '@/lib/utils/verdictStrip';

/** Node's Intl writes a narrow no-break space before «€»; the tests read it as a plain one. */
const text = (figure: StripFigure) => formatStripFigure(figure)?.text.replace(/[  ]/g, ' ') ?? null;

const cell = (overrides: Partial<StripFigure>): StripFigure => ({
  label: 'Cella',
  value: 1234,
  format: 'currency',
  opens: 'riga',
  ...overrides,
});

describe('formatStripFigure — the nine formats', () => {
  it('should print a signed amount with «+» and the typographic minus', () => {
    expect(text(cell({ format: 'signed-currency', value: 41_300 }))).toBe('+41.300 €');
    expect(text(cell({ format: 'signed-currency', value: -83 }))).toBe('−83 €');
  });

  it('should print an unsigned amount bare, and a negative one with U+2212, never Intl’s hyphen', () => {
    expect(text(cell({ format: 'currency', value: 6940 }))).toBe('6940 €');
    expect(text(cell({ format: 'currency', value: -83 }))).toBe('−83 €');
    expect(formatStripFigure(cell({ format: 'currency', value: -83 }))!.text).not.toContain('-');
  });

  it('should print an approximation with «~» before the sign', () => {
    expect(text(cell({ format: 'approx-currency', value: 1234 }))).toBe('~1234 €');
    expect(text(cell({ format: 'approx-currency', value: -1234 }))).toBe('~−1234 €');
  });

  it('should print percentages with one decimal and a comma, signed or not', () => {
    expect(text(cell({ format: 'signed-percent', value: 4.095 }))).toBe('+4,1%');
    expect(text(cell({ format: 'signed-percent', value: -3.94 }))).toBe('−3,9%');
    expect(text(cell({ format: 'percent', value: 60 }))).toBe('60,0%');
  });

  it('should print points like the Rendimento chip: a whole number bare, otherwise one decimal', () => {
    expect(text(cell({ format: 'points', value: 1.24 }))).toBe('+1,2 pt');
    expect(text(cell({ format: 'points', value: -2 }))).toBe('−2 pt');
  });

  it('should print percentage points, a ratio and a rank in their own faces', () => {
    expect(text(cell({ format: 'pp', value: 3.4 }))).toBe('3,4 pp');
    expect(text(cell({ format: 'ratio', value: 1.6667 }))).toBe('1,67');
    expect(text(cell({ format: 'rank', value: 3 }))).toBe('3°');
  });

  it('should take the decimals the tile prints with when the selector passes them', () => {
    expect(text(cell({ format: 'signed-currency', value: 1234.5, decimals: 2 }))).toBe('+1234,50 €');
    expect(text(cell({ format: 'percent', value: 12.345, decimals: 2 }))).toBe('12,35%');
    expect(text(cell({ format: 'ratio', value: 2, decimals: 0 }))).toBe('2');
    expect(text(cell({ format: 'points', value: 1.5, decimals: 2 }))).toBe('+1,50 pt');
    // Seen red on 2026-10-10 («+1,20 pt»): the points were rounded to one decimal BEFORE the
    // tile's decimals were applied, so a selector passing 2 could never print the third digit.
    expect(text(cell({ format: 'points', value: 1.234, decimals: 2 }))).toBe('+1,23 pt');
    expect(text(cell({ format: 'points', value: -0.456, decimals: 2 }))).toBe('−0,46 pt');
  });
});

describe('formatStripFigure — signs, zero and colour', () => {
  it('should print a zero without a sign and without a colour, whatever the format', () => {
    const zero = formatStripFigure(cell({ format: 'signed-currency', value: 0 }));
    expect(text(cell({ format: 'signed-currency', value: 0 }))).toBe('0 €');
    expect(zero!.sign).toBeUndefined();
    expect(formatStripFigure(cell({ format: 'signed-percent', value: 0 }))).toEqual({ text: '0,0%', mono: true });
    // A figure that rounds to zero is a printed zero too: the sign is decided on the text.
    expect(text(cell({ format: 'signed-currency', value: -0.3 }))).toBe('0 €');
    expect(formatStripFigure(cell({ format: 'signed-currency', value: -0.3 }))!.sign).toBeUndefined();
  });

  it('should colour a signed format by its value and leave an unsigned one uncoloured', () => {
    expect(formatStripFigure(cell({ format: 'signed-currency', value: 500 }))!.sign).toBe('positive');
    expect(formatStripFigure(cell({ format: 'signed-currency', value: -500 }))!.sign).toBe('negative');
    expect(formatStripFigure(cell({ format: 'currency', value: 500 }))!.sign).toBeUndefined();
    expect(formatStripFigure(cell({ format: 'currency', value: -500 }))!.sign).toBeUndefined();
  });

  it('should let the selector’s tone override the colour, and «neutral» silence it', () => {
    expect(formatStripFigure(cell({ format: 'percent', value: 60, tone: 'positive' }))!.sign).toBe('positive');
    expect(formatStripFigure(cell({ format: 'signed-currency', value: -500, tone: 'neutral' }))!.sign).toBeUndefined();
  });

  it('should print nothing for a null value — the cell prints its reason instead', () => {
    expect(formatStripFigure(cell({ value: null, reason: 'non ancora misurato' }))).toBeNull();
  });
});

describe('validateStrip', () => {
  const sections = ['hof-entrate', 'hof-risparmio', 'hof-anni', 'perche'];
  const valid: StripFigure[] = [
    cell({ label: "Quest'anno", opens: 'hof-anni' }),
    cell({ label: 'Entrate record', opens: 'hof-entrate' }),
    cell({ label: 'Risparmio record', opens: 'hof-risparmio', value: null, reason: 'nessun mese con entrate' }),
  ];

  it('should accept a strip of at most four cells that open known, distinct sections', () => {
    expect(MAX_STRIP_FIGURES).toBe(4);
    expect(validateStrip(valid, sections)).toEqual([]);
    expect(validateStrip([...valid, cell({ label: 'Quarta', opens: 'perche' })], sections)).toEqual([]);
  });

  it('should refuse five cells', () => {
    const five = [...valid, cell({ label: 'Quarta', opens: 'perche' }), cell({ label: 'Quinta', opens: 'hof-note' })];

    expect(validateStrip(five, [...sections, 'hof-note'])).toEqual(['5 cells: at most 4']);
  });

  it('should refuse a cell opening an unknown section, and two cells opening the same one', () => {
    expect(validateStrip([cell({ label: 'X', opens: 'altrove' })], sections)).toEqual(['«X» opens an unknown section «altrove»']);
    expect(validateStrip([cell({ label: 'A', opens: 'hof-anni' }), cell({ label: 'B', opens: 'hof-anni' })], sections)).toEqual([
      'two cells open «hof-anni»',
    ]);
  });

  it('should refuse a null value with no reason', () => {
    expect(validateStrip([cell({ label: 'Vuota', opens: 'hof-anni', value: null })], sections)).toEqual([
      '«Vuota» has no value and no reason',
    ]);
  });
});

describe('minStripSpan', () => {
  it('should take the span from the glyphs of the figure, the space before the unit not counted', () => {
    // «1234 €» 5 · «12.345 €» 7 · «+12.345 €» 8 · «+123.456 €» 9 · «+1.234.567 €» 11
    expect(minStripSpan(cell({ value: 1234 }))).toBe('quarter');
    expect(minStripSpan(cell({ value: 12_345 }))).toBe('quarter');
    expect(minStripSpan(cell({ format: 'signed-currency', value: 12_345 }))).toBe('third');
    expect(minStripSpan(cell({ format: 'signed-currency', value: 123_456 }))).toBe('third');
    expect(minStripSpan(cell({ format: 'signed-currency', value: 1_234_567 }))).toBe('half');
  });

  it('should hold ten to fourteen glyphs in a half, and give fifteen a row', () => {
    // «+3000,00 €» 9 · «+12.345,67 €» 11 · «+1.234.567,89 €» 14 · «+12.345.678,90 €» 15
    expect(minStripSpan(cell({ format: 'signed-currency', value: 3000, decimals: 2 }))).toBe('third');
    expect(minStripSpan(cell({ format: 'signed-currency', value: 12_345.67, decimals: 2 }))).toBe('half');
    expect(minStripSpan(cell({ format: 'signed-currency', value: 1_234_567.89, decimals: 2 }))).toBe('half');
    expect(minStripSpan(cell({ format: 'signed-currency', value: 12_345_678.9, decimals: 2 }))).toBe('full');
  });

  it('should take the span of a cell with no figure from the length of its reason', () => {
    const reason = (length: number) => minStripSpan(cell({ value: null, reason: 'x'.repeat(length) }));
    expect([18, 19, 24, 25, 44, 45].map(reason)).toEqual(['quarter', 'third', 'third', 'half', 'half', 'full']);
  });
});

describe('stripCellSpans', () => {
  const euro = (value: number, decimals = 2) => cell({ format: 'signed-currency', value, decimals });
  const percent = (value: number, decimals: number) => cell({ format: 'percent', value, decimals });
  const short = percent(45, 0);

  it('should draw three short cells as thirds, two as halves, one on the whole row, none as nothing', () => {
    expect(stripCellSpans([euro(3000), cell({ format: 'signed-percent', value: 12.34, decimals: 2 }), short])).toEqual(['third', 'third', 'third']);
    expect(stripCellSpans([euro(9183.42), percent(12.3, 1)])).toEqual(['half', 'half']);
    expect(stripCellSpans([short])).toEqual(['full']);
    expect(stripCellSpans([])).toEqual([]);
  });

  it('should give the half to the long cell of three, wherever it sits, and quarters to the others', () => {
    const long = euro(123_456.78);
    const signed = cell({ format: 'signed-percent', value: 12.34, decimals: 2 });
    expect(stripCellSpans([long, signed, short])).toEqual(['half', 'quarter', 'quarter']);
    expect(stripCellSpans([signed, long, short])).toEqual(['quarter', 'half', 'quarter']);
    expect(stripCellSpans([signed, short, long])).toEqual(['quarter', 'quarter', 'half']);
  });

  it('should draw four short cells as quarters, and four that would fall three and one as two and two', () => {
    expect(stripCellSpans([short, short, short, short])).toEqual(['quarter', 'quarter', 'quarter', 'quarter']);
    // Needs (4, 3, 3, 3): thirteen columns, so the fourth would sit alone on its row.
    expect(stripCellSpans([euro(3000), short, short, short])).toEqual(['half', 'half', 'half', 'half']);
  });

  it('should leave a cell that needs the whole row on its own, among four', () => {
    expect(stripCellSpans([short, short, short, euro(12_345_678.9)])).toEqual(['third', 'third', 'third', 'full']);
    expect(stripCellSpans([euro(12_345_678.9), short, short, short])).toEqual(['full', 'third', 'third', 'third']);
  });
});

describe('liftedBlocks', () => {
  const strip: StripFigure[] = [
    cell({ label: 'Questo mese', opens: 'perche', lifts: { section: 'panoramica-patrimonio', block: 'monthly' } }),
    cell({ label: 'Da inizio anno', opens: 'panoramica-patrimonio', lifts: { section: 'panoramica-patrimonio', block: 'yearly' } }),
    cell({ label: 'Messo da parte', opens: 'panoramica-cashflow', lifts: { section: 'panoramica-cashflow', block: 'saved' } }),
    cell({ label: 'Senza cifra', opens: 'panoramica-sintesi', value: null, reason: 'non misurato', lifts: { section: 'panoramica-patrimonio', block: 'curve-end' } }),
  ];

  it('should name the blocks of one section the strip repeats, in strip order', () => {
    expect(liftedBlocks(strip, 'panoramica-patrimonio')).toEqual(['monthly', 'yearly']);
    expect(liftedBlocks(strip, 'panoramica-cashflow')).toEqual(['saved']);
  });

  it('should lift nothing for a cell without a figure, nor for a section no cell names', () => {
    expect(liftedBlocks(strip, 'panoramica-patrimonio')).not.toContain('curve-end');
    expect(liftedBlocks(strip, 'panoramica-sintesi')).toEqual([]);
  });
});
