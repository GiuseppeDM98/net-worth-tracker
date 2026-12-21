/**
 * The Note tile's «Mesi movimentati» block (ESP-13 D3): none with no note, a status line when the read failed.
 * Seen red (2026-12-21) with: the block drawn over zero views.
 */
import { describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/firebase/config', () => ({ db: {} }));

import { fireEvent, render, screen } from '@testing-library/react';
import { NoteTile } from '@/components/hall-of-fame/tiles/NoteTile';
import { AI_GENERATED_EYEBROW_CLASS } from '@/lib/constants/aiAccent';
import { visibleMonthNotes } from '@/lib/utils/monthNoteView';
import { appNoteOf, monthNoteAt } from './fixtures/monthNotes';

const EMPTY = { total: 0, periodCount: 0, latest: null, rows: [] };
const retry = vi.fn();
const open = vi.fn();

function tile(monthNotes = visibleMonthNotes([]), failed = false) {
  render(
    <NoteTile reading={[]} summary={EMPTY} notes={[]} onOpenNote={() => {}} onAddNote={() => {}} disabled={false} monthNotes={monthNotes} monthNotesFailed={failed} onRetryMonthNotes={retry} onOpenMonthNote={open} />,
  );
}

describe('NoteTile — the months the app noted (D3)', () => {
  it('draws nothing with no note', () => {
    tile();
    expect(screen.queryByRole('heading', { name: /Mesi movimentati/ })).toBeNull();
    expect(screen.queryByRole('status')).toBeNull();
  });

  it('lists them newest first, with the headline in the name, and opens one', () => {
    const views = visibleMonthNotes([appNoteOf({}), monthNoteAt(2030, 1)]);
    tile(views);
    expect(screen.getByRole('heading', { name: 'Mesi movimentati · 2' })).toBeTruthy();
    const rows = screen.getAllByRole('button', { name: /^Nota dell/ });
    expect(rows[0].getAttribute('aria-label')).toBe(`Nota dell'AI su gennaio 2030: ${views[0].headline}`);
    expect(rows[0].querySelector('svg')!.getAttribute('class')).toContain(AI_GENERATED_EYEBROW_CLASS);
    expect(rows[1].querySelector('svg')!.getAttribute('class')).not.toContain(AI_GENERATED_EYEBROW_CLASS);
    fireEvent.click(rows[1]);
    expect(open).toHaveBeenCalledWith(views[1], rows[1]);
  });

  it('says a failed read, with «Riprova»', () => {
    tile(visibleMonthNotes([monthNoteAt(2030, 1)]), true);
    expect(screen.queryByRole('heading', { name: /Mesi movimentati/ })).toBeNull();
    expect(screen.getByRole('status').textContent).toContain("Le note dell'app sui mesi movimentati non si sono caricate.");
    fireEvent.click(screen.getByRole('button', { name: 'Riprova' }));
    expect(retry).toHaveBeenCalled();
  });
});
