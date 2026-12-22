/**
 * The month note's ring on a ranked row and in the Dettaglio's «Nota» column (ESP-13 D1, D2): its name, the AI's accent
 * only on the model's untouched text, one marker per row on touch.
 * Seen red (2026-12-21) with: the slot held on no row; the note looked up only under the growth ranking; the ring never hidden on touch.
 * Seen red (2026-12-22) with: each column's slot lost under the mouse alone, the touch one left; the slot without its width;
 * a yearly row that looks its note up by the year alone. That the figures then line up is e2e/hall-of-fame.hof.spec.ts.
 */
import { describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/firebase/config', () => ({ db: {} }));
vi.mock('@/lib/utils/authFetch', () => ({ authenticatedFetch: vi.fn() }));
vi.mock('@/lib/services/dashboardOverviewInvalidation', () => ({ invalidateDashboardOverviewSummary: vi.fn() }));
vi.mock('firebase/firestore', () => ({ doc: vi.fn(), getDoc: vi.fn(), setDoc: vi.fn(), deleteField: vi.fn() }));

import { fireEvent, render, screen } from '@testing-library/react';
import { HallOfFameDettaglio } from '@/components/hall-of-fame/HallOfFameDettaglio';
import { RecordRows } from '@/components/hall-of-fame/RecordRows';
import { AI_GENERATED_EYEBROW_CLASS } from '@/lib/constants/aiAccent';
import { getBoard, summarizeHallOfFame } from '@/lib/utils/hallOfFameSummary';
import { toMonthNoteView, visibleMonthNotes } from '@/lib/utils/monthNoteView';
import type { HallOfFameNote } from '@/types/hall-of-fame';
import { hallOfFameData } from './fixtures/hallOfFame';
import { monthNoteAt } from './fixtures/monthNotes';

const SUMMARY = summarizeHallOfFame(hallOfFameData(), { year: 2026, month: 8 });
const VIEWS = visibleMonthNotes([monthNoteAt(2024, 11)]);
const NAME = "Nota dell'AI su novembre 2024";
const HIDDEN_ON_TOUCH = '[@media(pointer:coarse)]:hidden';
/** A slot's box under the mouse and under a thumb: the same element stays drawn when only one of the two is lost. */
const slotWidths = () =>
  [...document.querySelectorAll('[data-month-note-slot]')].map((slot) => ({
    mouse: slot.classList.contains('w-7') && !slot.classList.contains('hidden'),
    touch: slot.classList.contains('[@media(pointer:coarse)]:w-11') && !slot.classList.contains(HIDDEN_ON_TOUCH),
  }));
const USER_NOTE = { id: 'n1', text: 'x', sections: ['bestMonthsByNetWorthGrowth'], year: 2024, month: 11 } as unknown as HallOfFameNote;

function rows(category: 'growth' | 'income', views = VIEWS, notes: HallOfFameNote[] = []) {
  const board = getBoard(SUMMARY, 'monthly', category)!;
  return render(
    <RecordRows rows={board.rows} category={category} sectionKey={board.sectionKey} notes={notes} onNoteClick={() => {}} monthNotes={views} onMonthNoteClick={() => {}} ariaLabel="Mesi" />,
  );
}

describe('the ring on a ranked row (D1)', () => {
  it('names the note and wears the AI accent, on the month it belongs to only', () => {
    rows('growth');
    const marker = screen.getByRole('button', { name: NAME });
    expect(marker.className).toContain(AI_GENERATED_EYEBROW_CLASS);
    const icons = marker.querySelectorAll('svg');
    expect(icons).toHaveLength(1);
    expect(icons[0].getAttribute('fill')).toBe('none');
    expect(screen.getAllByRole('button')).toHaveLength(1);
  });

  it('keeps its name and loses the accent once rewritten', () => {
    rows('growth', [toMonthNoteView(monthNoteAt(2024, 11, { editedText: 'Mia.' }))!]);
    const marker = screen.getByRole('button', { name: NAME });
    expect(marker.className).not.toContain(AI_GENERATED_EYEBROW_CLASS);
    expect(marker.className).toContain('text-muted-foreground');
  });

  it('is drawn in every monthly ranking that holds the month', () => {
    rows('income');
    expect(screen.getByRole('button', { name: NAME })).toBeTruthy();
  });

  it('holds its place on the other rows of the same ranking, and on none where no row has a note', () => {
    const noted = rows('growth');
    expect(slotWidths()).toEqual([{ mouse: true, touch: true }]);
    noted.unmount();
    rows('growth', []);
    expect(document.querySelectorAll('[data-month-note-slot]')).toHaveLength(0);
  });

  it("keeps the user note's column on the other rows where no «+» holds it", () => {
    rows('growth', [], [USER_NOTE]);
    expect(screen.getAllByRole('listitem')).toHaveLength(2);
    expect(slotWidths()).toEqual([{ mouse: true, touch: true }]);
  });

  it('is not drawn on a yearly ranking, the year of the note included', () => {
    const board = getBoard(SUMMARY, 'annual', 'growth')!;
    render(<RecordRows rows={board.rows} category="growth" monthNotes={VIEWS} onMonthNoteClick={() => {}} ariaLabel="Anni" />);
    expect(screen.getByRole('listitem').textContent).toContain('2024');
    expect(screen.queryByRole('button')).toBeNull();
    expect(slotWidths()).toEqual([]);
  });
});

describe('one marker per row on touch (D2)', () => {
  it('yields to the user note, and only then, on a tile row', () => {
    const alone = rows('growth');
    expect(screen.getByRole('button', { name: NAME }).className).not.toContain(HIDDEN_ON_TOUCH);
    alone.unmount();
    rows('growth', VIEWS, [USER_NOTE]);
    expect(screen.getByRole('button', { name: NAME }).className).toContain(HIDDEN_ON_TOUCH);
  });

  function dettaglio(options: { demo?: boolean; notes?: HallOfFameNote[] }) {
    render(
      <HallOfFameDettaglio summary={SUMMARY} notes={options.notes ?? []} onNoteClick={() => {}} onAddNote={options.demo ? undefined : () => {}} monthNotes={VIEWS} onMonthNoteClick={() => {}} />,
    );
    fireEvent.click(screen.getByRole('button', { name: /Dettaglio/ }));
    return screen.getByRole('button', { name: NAME });
  }

  it('always draws it in the Dettaglio, beside the «+» a pointer sees', () => {
    const marker = dettaglio({});
    expect(marker.className).toContain(HIDDEN_ON_TOUCH);
    expect(marker.className).not.toContain('opacity-0');
  });

  it('draws none on the annual table', () => {
    render(<HallOfFameDettaglio summary={SUMMARY} notes={[]} onNoteClick={() => {}} monthNotes={VIEWS} onMonthNoteClick={() => {}} />);
    fireEvent.click(screen.getByRole('button', { name: /Dettaglio/ }));
    fireEvent.click(screen.getByRole('radio', { name: 'Annuale' }));
    expect(screen.getByRole('columnheader', { name: 'Anno' })).toBeTruthy();
    expect(screen.getByRole('table').textContent).toContain('2024');
    expect(document.querySelector('[data-month-note-marker]')).toBeNull();
    expect(slotWidths()).toEqual([]);
  });

  it('keeps it on touch where no «+» and no user note take the place', () => {
    expect(dettaglio({ demo: true }).className).not.toContain(HIDDEN_ON_TOUCH);
  });
});
