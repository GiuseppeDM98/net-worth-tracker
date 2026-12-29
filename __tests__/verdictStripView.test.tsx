/**
 * components/ui/verdict-strip.tsx (2026-12-23): each cell takes the span `stripCellSpans` gives it below
 * `tablet:`, on a grid of twelve with no margin under it; what a browser alone can measure (a figure inside its
 * cell at 390 and 360) is `e2e/verdict-strip.mobile.spec.ts`. Invented, round figures.
 *
 * Seen red with every cell hard-coded to `max-tablet:col-span-6`.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { VerdictStrip } from '@/components/ui/verdict-strip';
import { stripCellSpans, type StripFigure } from '@/lib/utils/verdictStrip';

const LONG: StripFigure = { label: 'Questo mese', value: 123_456.78, decimals: 2, format: 'signed-currency', opens: 'perche' };
const SHORT: StripFigure = { label: 'Da inizio anno', value: 12.5, format: 'signed-percent', opens: 'riga-a' };
const EMPTY: StripFigure = { label: 'Messo da parte', value: null, format: 'percent', opens: 'riga-b', reason: 'non misurato' };
const FIGURES = [LONG, SHORT, EMPTY];
const COLUMNS = { full: '12', half: '6', third: '4', quarter: '3' } as const;

afterEach(cleanup);

describe('VerdictStrip', () => {
  it('packs the cells on the phone and leaves one row from tablet', () => {
    render(<VerdictStrip figures={FIGURES} onOpen={vi.fn()} />);
    const list = screen.getByRole('list', { name: 'Le cifre del verdetto' });
    expect(list.classList.contains('max-tablet:grid-cols-12')).toBe(true);
    expect(list.classList.contains('max-tablet:mb-0')).toBe(true);
    expect(list.classList.contains('mb-2')).toBe(true);

    const items = screen.getAllByRole('listitem');
    const spans = stripCellSpans(FIGURES);
    expect(spans).toEqual(['half', 'quarter', 'quarter']);
    items.forEach((item, index) => {
      expect(item.getAttribute('data-span')).toBe(spans[index]);
      expect([...item.classList].filter((name) => name.includes('col-span-'))).toEqual([`max-tablet:col-span-${COLUMNS[spans[index]]}`]);
    });
  });

  it('keeps the figures on one bottom edge and breaks a label inside its cell', () => {
    render(<VerdictStrip figures={FIGURES} onOpen={vi.fn()} />);
    for (const button of screen.getAllByRole('button')) {
      expect(button.classList.contains('max-tablet:justify-end')).toBe(true);
      // From `tablet:` nothing is redrawn: a cell that prints its reason stays centred on the row.
      expect(button.classList.contains('justify-center')).toBe(true);
      expect(button.classList.contains('justify-end')).toBe(false);
    }
    expect(screen.getByText('Da inizio anno').classList.contains('[overflow-wrap:anywhere]')).toBe(true);
  });

  // A page's summary stage: the sections a cell opens are not there yet. Seen red with the buttons drawn always.
  it('prints the same figures as text when there is nothing to open', () => {
    const { container: pressable } = render(<VerdictStrip figures={FIGURES} onOpen={vi.fn()} />);
    const buttons = [...pressable.querySelectorAll('button')].map((button) => [...button.children].slice(0, 2).map((node) => node.textContent));
    cleanup();

    const { container } = render(<VerdictStrip figures={FIGURES} />);
    expect(screen.queryByRole('button')).toBeNull();
    expect(container.textContent).not.toContain('apre');
    expect(screen.getByText('non misurato')).toBeTruthy();
    const cells = [...container.querySelectorAll('li > div')];
    expect(cells.map((cell) => [...cell.children].map((node) => node.textContent))).toEqual(buttons);
    for (const cell of cells) expect([...cell.classList].filter((name) => /^(active|focus-visible):/.test(name))).toEqual([]);
  });

  it('prints the reason of a cell with no figure, and opens the section of the cell pressed', () => {
    const onOpen = vi.fn();
    render(<VerdictStrip figures={FIGURES} onOpen={onOpen} eyebrows={{ 'riga-a': 'Anni' }} />);
    expect(screen.getByText('non misurato')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /, apre Anni$/ }));
    expect(onOpen.mock.calls).toEqual([['riga-a']]);
  });
});
