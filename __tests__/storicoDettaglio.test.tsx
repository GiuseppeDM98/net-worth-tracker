/** Dettaglio › Note: the months the app noted, their rows, the failed read, the reading and the focus ref. */
import { createRef } from 'react';
import { beforeAll, describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/firebase/config', () => ({ db: {} }));
vi.mock('@/components/dashboard/LaborMetricsChart', () => ({ default: () => null }));

import { fireEvent, render, screen } from '@testing-library/react';
import { StoricoDettaglio } from '@/components/history/StoricoDettaglio';
import { LazyStoricoDettaglioBody } from '@/components/history/lazyHistoryPlots';
import { visibleMonthNotes } from '@/lib/utils/monthNoteView';
import { describeMonthNoteRow } from '@/lib/utils/storicoNarrative';
import { appNoteOf, monthNoteAt } from './fixtures/monthNotes';

// The body is on demand: its code in memory first, as the page's idle preload leaves it.
beforeAll(() => LazyStoricoDettaglioBody.preload(), 30_000);

const retry = vi.fn();
const open = vi.fn();
const FOOTER = 'Le note sono i punti ambrati sul grafico Evoluzione';
const RINGS = "Gli anelli sono i mesi che l'app ha annotato da sola.";

function dettaglio(monthNotes = visibleMonthNotes([]), failed = false, ref = createRef<HTMLButtonElement>(), ringed = monthNotes.length) {
  render(
    <StoricoDettaglio currentYear={2030} startYear={2025} yearlyVariation={[]} monthlyDrivers={[]} driverYears={[]} labor={null} notes={[]} snapshotCount={83} onAddNote={() => {}}
      monthNotes={monthNotes} monthNotesFailed={failed} onRetryMonthNotes={retry} onOpenMonthNote={open} notesAddRef={ref} ringedNoteCount={ringed} />,
  );
  fireEvent.click(screen.getByRole('button', { name: /^Dettaglio/ }));
  return ref;
}

describe('StoricoDettaglio — Note', () => {
  it('lists the noted months and counts them in the reading', () => {
    const views = visibleMonthNotes([appNoteOf({}), monthNoteAt(2030, 1)]);
    dettaglio(views);
    expect(screen.getByRole('heading', { name: 'Mesi movimentati · 2' })).toBeTruthy();
    const rows = screen.getAllByRole('button', { name: /^Nota dell/ });
    expect(rows.map((r) => r.getAttribute('aria-label'))).toEqual(views.map(describeMonthNoteRow));
    expect(rows[0].textContent).toContain(views[0].headline);
    expect(rows[0].textContent).toContain(views[0].eyebrow);
    expect(rows[0].querySelector('span')!.className).toContain('--ai-accent');
    fireEvent.click(rows[1]);
    expect(open).toHaveBeenCalledWith(views[1], rows[1]);
    expect(document.body.textContent).toContain("Nessuna nota tua; 2 note dell'app su 83 rilevazioni.");
    expect(document.body.textContent).toContain(RINGS);
  });

  it('draws no block and no ring sentence without notes, and gives the add button to the ref', () => {
    const ref = dettaglio();
    expect(screen.queryByRole('heading', { name: /Mesi movimentati/ })).toBeNull();
    expect(document.body.textContent).toContain(FOOTER);
    expect(document.body.textContent).not.toContain(RINGS);
    expect(ref.current).toBe(screen.getByRole('button', { name: 'Aggiungi una nota' }));
  });

  it('leaves a rewritten note out of the accent, and a month with no ring out of the count', () => {
    const [view] = visibleMonthNotes([monthNoteAt(2030, 1)]);
    dettaglio([{ ...view, accented: false }], false, createRef<HTMLButtonElement>(), 0);
    expect(screen.getByRole('button', { name: /^Nota dell/ }).querySelector('span')!.className).not.toContain('--ai-accent');
    expect(document.body.textContent).not.toContain(RINGS);
    expect(document.body.textContent).toContain("Nessuna nota tua; l'app ne ha scritta una.");
  });

  it('says a failed read with «Riprova»', () => {
    dettaglio(visibleMonthNotes([]), true);
    expect(screen.getByRole('status').textContent).toContain("Le note dell'app sui mesi movimentati non si sono caricate.");
    fireEvent.click(screen.getByRole('button', { name: 'Riprova' }));
    expect(retry).toHaveBeenCalled();
  });
});
