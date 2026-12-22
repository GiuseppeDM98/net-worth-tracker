/**
 * The dialog of a month's note (components/month-notes/MonthNoteDialog.tsx): read, rewritten, removed and taken back.
 * The host below nulls the view on a removal, as a page does once the cache drops the note. Invented figures.
 * Seen red (2026-12-21) with: an edited note's eyebrow accented; «Salva» lit on an unchanged text; the close before the
 * server's answer; the hold ignored; the last view not kept; the close let through during a write; the text not seeded
 * again by «Modifica»; the double click on «Annulla» reaching «Rimuovi» or «Chiudi»;
 * the last view dropped at the close, or at the swap of a rotation; «Salva» measured on the live text; a note gone and still
 * offered to the writes, or closed on without its «Annulla»; `busy` off the three writes; no «Riprova» after a
 * failed undo; the late removal's «Annulla» lost through «Modifica», or offered after a refusal; a quick second «Rimuovi»
 * swallowed after a failure, or acting on a window already leaving; `returnFocusTo`, `maxLength` or the headline over the field dropped.
 */
import { useRef, useState } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';

const { toast } = vi.hoisted(() => ({ toast: Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn() }) }));
vi.mock('sonner', () => ({ toast }));
vi.mock('@/lib/firebase/config', () => ({ auth: { currentUser: null }, db: {} }));
vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ user: null }) }));

import { MonthNoteDialog } from '@/components/month-notes/MonthNoteDialog';
import { MonthNoteReading } from '@/components/month-notes/MonthNoteReading';
import { RowActionsHold } from '@/components/ui/row-actions-hold';
import { AI_GENERATED_EYEBROW_CLASS } from '@/lib/constants/aiAccent';
import { monthNoteEditSeed, toMonthNoteView } from '@/lib/utils/monthNoteView';
import type { MonthNote } from '@/types/monthNote';
import { FACT, WRITTEN, appNoteOf, monthNoteOf } from './fixtures/monthNotes';

const actions = { edit: vi.fn(), remove: vi.fn(), restore: vi.fn() };
const onOpenChange = vi.fn();

/** The page: it closes when asked, and its view follows the note. */
function Host({ note, held = false }: { note: MonthNote | null; held?: boolean }) {
  const [open, setOpen] = useState(true);
  const heading = useRef<HTMLHeadingElement>(null);
  return (
    <RowActionsHold held={held}>
      <h2 ref={heading} tabIndex={-1}>Mesi movimentati</h2>
      <MonthNoteDialog
        open={open}
        onOpenChange={(next) => {
          onOpenChange(next);
          setOpen(next);
        }}
        view={note && toMonthNoteView(note)}
        seed={note ? monthNoteEditSeed(note) : ''}
        context="Hall of Fame"
        actions={actions}
        returnFocusTo={heading}
      />
    </RowActionsHold>
  );
}

/** A footer button; the modal's own X is named «Chiudi» too. */
const button = (name: string) => screen.getAllByRole<HTMLButtonElement>('button', { name }).find((node) => node.dataset.slot === 'button')!;
const press = (name: string) => act(async () => { fireEvent.click(button(name)); });
const field = () => screen.getByLabelText<HTMLTextAreaElement>('Testo della nota');
const type = (value: string) => fireEvent.change(field(), { target: { value } });
const statusLine = () => screen.getByRole('status').textContent;

/** A write the test answers when it wants. */
function pendingWrite() {
  let resolve = () => {};
  let reject: (error: Error) => void = () => {};
  const promise = new Promise<void>((onResolve, onReject) => {
    resolve = onResolve;
    reject = onReject;
  });
  return { promise, resolve: () => resolve(), reject: (error: Error) => reject(error) };
}

/** The width under which the modal is a drawer, turned by the test. */
let isNarrow = false;
const turnListeners = new Set<() => void>();
window.matchMedia = (query: string) =>
  ({
    media: query,
    get matches() { return isNarrow && query.includes('max-width'); },
    addEventListener: (_: string, listener: () => void) => turnListeners.add(listener),
    removeEventListener: (_: string, listener: () => void) => turnListeners.delete(listener),
    addListener: (listener: () => void) => turnListeners.add(listener),
    removeListener: (listener: () => void) => turnListeners.delete(listener),
  }) as unknown as MediaQueryList;

beforeEach(() => {
  isNarrow = false;
  vi.clearAllMocks();
  for (const mock of Object.values(actions)) mock.mockReset().mockResolvedValue(undefined);
});

describe('reading', () => {
  it('shows the note under its page and month, the source as an outside link', () => {
    render(<Host note={monthNoteOf()} />);
    expect(screen.getByRole('dialog', { name: 'Nota del mese' }).textContent).toContain('Hall of Fame · Dicembre 2026');
    expect(screen.getByText("Scritta dall'AI").className).toContain(AI_GENERATED_EYEBROW_CLASS);
    expect(screen.getByText(/i mercati hanno tolto/)).toBeTruthy();
    expect(screen.getByText(new RegExp(WRITTEN))).toBeTruthy();
    const link = screen.getByRole<HTMLAnchorElement>('link', { name: 'Fonte: ansa.it' });
    expect([link.href, link.target, link.rel]).toEqual([FACT.sourceUrl, '_blank', 'noopener noreferrer']);
  });

  it("accents a model's untouched text alone", () => {
    const { container } = render(
      <>
        {[monthNoteOf(), monthNoteOf('market-fall', { editedText: 'Mio.' }), appNoteOf(), appNoteOf({ editedText: 'Mio.' })].map((note, index) => (
          <MonthNoteReading key={index} view={toMonthNoteView(note)!} />
        ))}
      </>,
    );
    const boxes = [...container.querySelectorAll('[data-month-note]')];
    expect(boxes.map((box) => box.querySelector('p')!.className.includes(AI_GENERATED_EYEBROW_CLASS))).toEqual([true, false, false, false]);
    expect(boxes.map((box) => box.className.includes('--ai-accent'))).toEqual([true, false, false, false]);
  });
});

describe('editing', () => {
  it('opens on the body, saves a changed text only, and returns to reading', async () => {
    const note = monthNoteOf();
    render(<Host note={note} />);
    await press('Modifica');
    expect(screen.getByRole('dialog', { name: 'Modifica la nota di dicembre 2026' })).toBeTruthy();
    expect(statusLine()).toBe("Il titolo e le cifre restano dell'app: qui cambi il testo.");
    expect(field().value).toBe(monthNoteEditSeed(note));
    expect(document.activeElement).toBe(field());
    expect(field().maxLength).toBe(600);
    expect(screen.getByText(/i mercati hanno tolto/)).toBeTruthy();
    expect(button('Salva').disabled).toBe(true);
    type(`${monthNoteEditSeed(note)}  `);
    expect(button('Salva').disabled).toBe(true);
    type('   ');
    expect(button('Salva').disabled).toBe(true);
    type('Mio.');
    expect(screen.getByText('4 / 600')).toBeTruthy();
    await press('Salva');
    expect(actions.edit).toHaveBeenCalledExactlyOnceWith('2026-12', 'Mio.');
    expect(toast.success).toHaveBeenCalledWith('Nota salvata');
    expect(screen.getByRole('dialog', { name: 'Nota del mese' })).toBeTruthy();
  });

  it('takes one save at a time', async () => {
    const write = pendingWrite();
    actions.edit.mockReturnValue(write.promise);
    render(<Host note={monthNoteOf()} />);
    await press('Modifica');
    type('Mio.');
    await press('Salva');
    expect(['Annulla', 'Salva'].map((name) => button(name).disabled)).toEqual([true, true]);
    await act(async () => write.resolve());
    expect(button('Modifica').disabled).toBe(false);
  });

  it('keeps the text and says why when the save fails', async () => {
    render(<Host note={monthNoteOf()} />);
    await press('Modifica');
    type('Mio.');
    actions.edit.mockRejectedValueOnce(Object.assign(new Error('x'), { code: 'not-found' }));
    await press('Salva');
    expect(statusLine()).toMatch(/^Questo elemento non esiste più/);
    expect(field().value).toBe('Mio.');
    expect(button('Salva').disabled).toBe(false);
    expect(toast.success).not.toHaveBeenCalled();
    await press('Annulla');
    expect(screen.queryByText(/Questo elemento non esiste più/)).toBeNull();
  });

  it('opens on what the note holds now, not on what it held at the opening', async () => {
    const { rerender } = render(<Host note={monthNoteOf()} />);
    rerender(<Host note={monthNoteOf('market-fall', { editedText: 'Di un altro membro.' })} />);
    await press('Modifica');
    expect(field().value).toBe('Di un altro membro.');
  });

  it('goes back to reading when the page turns to another month', async () => {
    const { rerender } = render(<Host note={monthNoteOf()} />);
    await press('Modifica');
    type('Mio.');
    rerender(<Host note={monthNoteOf('market-fall', { month: 11 })} />);
    expect(screen.getByRole('dialog', { name: 'Nota del mese' }).textContent).toContain('Novembre 2026');
  });

  it('keeps the text when a rotation swaps the dialog for the drawer', async () => {
    render(<Host note={monthNoteOf()} />);
    await press('Modifica');
    type('Mio.');
    const dialog = screen.getByRole('dialog');
    isNarrow = true;
    // The closed one hands the focus back in a timer of its own.
    await act(async () => { turnListeners.forEach((listener) => listener()); await new Promise((done) => setTimeout(done, 50)); });
    expect(screen.getByRole('dialog')).not.toBe(dialog);
    expect(field().value).toBe('Mio.');
  });

  it('lets a save told as failed go again, though the reread shows it landed', async () => {
    const { rerender } = render(<Host note={monthNoteOf()} />);
    await press('Modifica');
    type('Mio.');
    actions.edit.mockRejectedValueOnce(Object.assign(new Error('x'), { code: 'deadline-exceeded' }));
    await press('Salva');
    rerender(<Host note={monthNoteOf('market-fall', { editedText: 'Mio.' })} />);
    expect(button('Salva').disabled).toBe(false);
    await press('Salva');
    expect(toast.success).toHaveBeenCalledOnce();
  });

  it('does not light «Salva» on an untouched text when the note changes under it', async () => {
    const { rerender } = render(<Host note={monthNoteOf()} />);
    await press('Modifica');
    for (const note of [monthNoteOf('market-fall', { editedText: 'Di un altro membro.' }), null]) {
      rerender(<Host note={note} />);
      expect(button('Salva').disabled).toBe(true);
    }
  });

  it('keeps the text when the note goes away under it', async () => {
    const { rerender } = render(<Host note={monthNoteOf()} />);
    await press('Modifica');
    type('Mio.');
    rerender(<Host note={null} />);
    expect(field().value).toBe('Mio.');
  });
});

describe('removing', () => {
  it('closes once the server answered, keeps the note on screen meanwhile, and offers the way back', async () => {
    const write = pendingWrite();
    actions.remove.mockReturnValue(write.promise);
    const { rerender } = render(<Host note={monthNoteOf()} />);
    await press('Rimuovi');
    expect(onOpenChange).not.toHaveBeenCalled();
    // The cache drops the note before the dialog has closed.
    rerender(<Host note={null} />);
    expect(screen.getByText(/i mercati hanno tolto/)).toBeTruthy();
    await act(async () => write.resolve());
    expect(onOpenChange).toHaveBeenCalledExactlyOnceWith(false);
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await waitFor(() => expect(document.activeElement).toBe(screen.getByText('Mesi movimentati')));

    const [message, options] = toast.mock.calls[0];
    expect([message, options.duration, options.action.label]).toEqual(['Nota rimossa', 10_000, 'Annulla']);
    await act(async () => options.action.onClick());
    expect(actions.restore).toHaveBeenCalledExactlyOnceWith('2026-12');
    expect(toast.error).not.toHaveBeenCalled();
    actions.restore.mockRejectedValueOnce(new Error('x'));
    await act(async () => options.action.onClick());
    const [refusal, retry] = toast.error.mock.calls[0];
    expect([refusal, retry.duration, retry.action.label]).toEqual(['Non è stato possibile ripristinare la nota: riprova.', 10_000, 'Riprova']);
    await act(async () => retry.action.onClick());
    expect(actions.restore).toHaveBeenCalledTimes(3);
  });

  it('leaves with its exit animation, the note still on it', async () => {
    // jsdom plays no animation: with one declared, Radix keeps the content until `animationend`.
    const style = document.head.appendChild(document.createElement('style'));
    style.textContent = '[role=dialog][data-state=open] { animation-name: enter } [role=dialog][data-state=closed] { animation-name: exit }';
    const { rerender } = render(<Host note={monthNoteOf()} />);
    await press('Rimuovi');
    rerender(<Host note={null} />);
    const leaving = screen.getByRole('dialog');
    expect(leaving.dataset.state).toBe('closed');
    expect(leaving.textContent).toContain('i mercati hanno tolto');
    // The second click of a double one lands on a window already leaving.
    for (const name of ['Rimuovi', 'Chiudi', 'Modifica']) for (const detail of [1, 2]) await act(async () => { fireEvent.click(button(name), { detail }); });
    expect([actions.remove, toast, onOpenChange].map((mock) => mock.mock.calls.length)).toEqual([1, 1, 1]);
    expect(screen.queryByLabelText('Testo della nota')).toBeNull();
    style.remove();
  });

  it('writes nothing from a window already leaving', async () => {
    const style = document.head.appendChild(document.createElement('style'));
    style.textContent = '[role=dialog][data-state=open] { animation-name: enter } [role=dialog][data-state=closed] { animation-name: exit }';
    render(<Host note={monthNoteOf()} />);
    await press('Modifica');
    type('Mio.');
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
    expect(screen.getByRole('dialog').dataset.state).toBe('closed');
    await press('Salva');
    expect(actions.edit).not.toHaveBeenCalled();
    style.remove();
  });

  it('stays open and says why when it fails', async () => {
    actions.remove.mockRejectedValueOnce(Object.assign(new Error('x'), { code: 'permission-denied' }));
    render(<Host note={monthNoteOf()} />);
    await press('Rimuovi');
    expect(statusLine()).toBe('Non hai i permessi per scrivere su questo account.');
    expect(onOpenChange).not.toHaveBeenCalled();
    expect(toast).not.toHaveBeenCalled();
  });

  it('says that the note is gone, and offers no write on it', async () => {
    const { rerender } = render(<Host note={monthNoteOf()} />);
    rerender(<Host note={null} />);
    expect(statusLine()).toBe('Questa nota è stata rimossa.');
    expect(['Chiudi', 'Rimuovi', 'Modifica'].map((name) => button(name).disabled)).toEqual([false, true, true]);
    await press('Chiudi');
    expect(toast).not.toHaveBeenCalled();
  });

  it('offers the way back from a removal told as failed that landed', async () => {
    actions.remove.mockRejectedValueOnce(Object.assign(new Error('x'), { code: 'deadline-exceeded' }));
    const { rerender } = render(<Host note={monthNoteOf()} />);
    await press('Rimuovi');
    rerender(<Host note={null} />);
    expect(statusLine()).toBe('Questa nota è stata rimossa.');
    await press('Chiudi');
    expect(toast.mock.calls[0][1].action.label).toBe('Annulla');
  });

  it('offers it through «Modifica» too, from the editing and from the reading', async () => {
    for (const leave of [() => fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' }), async () => { await press('Annulla'); await press('Chiudi'); }]) {
      toast.mockClear();
      actions.remove.mockRejectedValueOnce(Object.assign(new Error('x'), { code: 'deadline-exceeded' }));
      const { rerender, unmount } = render(<Host note={monthNoteOf()} />);
      await press('Rimuovi');
      await press('Modifica');
      rerender(<Host note={null} />);
      await act(async () => { await leave(); });
      expect(toast.mock.calls[0]?.[1].action.label).toBe('Annulla');
      unmount();
    }
  });

  it("does not offer to undo another member's removal after a refused one", async () => {
    actions.remove.mockRejectedValueOnce(Object.assign(new Error('x'), { code: 'permission-denied' }));
    const { rerender } = render(<Host note={monthNoteOf()} />);
    await press('Rimuovi');
    rerender(<Host note={null} />);
    await press('Chiudi');
    expect(toast).not.toHaveBeenCalled();
  });

  it('takes a quick second click on «Rimuovi» after a failure', async () => {
    actions.remove.mockRejectedValueOnce(Object.assign(new Error('x'), { code: 'unavailable' }));
    render(<Host note={monthNoteOf()} />);
    for (const detail of [1, 2]) await act(async () => { fireEvent.click(button('Rimuovi'), { detail }); });
    expect(actions.remove).toHaveBeenCalledTimes(2);
    expect(onOpenChange).toHaveBeenCalledExactlyOnceWith(false);
  });

  it('does not close under a write in flight: its failure has nowhere else to speak', async () => {
    const write = pendingWrite();
    actions.remove.mockReturnValue(write.promise);
    render(<Host note={monthNoteOf()} />);
    await press('Rimuovi');
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
    expect(onOpenChange).not.toHaveBeenCalled();
    expect(['Chiudi', 'Rimuovi', 'Modifica'].map((name) => button(name).disabled)).toEqual([true, true, true]);
    await act(async () => write.reject(new Error('x')));
    expect(button('Chiudi').disabled).toBe(false);
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
    expect(onOpenChange).toHaveBeenCalledExactlyOnceWith(false);
  });

  it('ignores the second click of a double one on «Salva», and takes a new «Modifica»', async () => {
    render(<Host note={monthNoteOf()} />);
    await press('Modifica');
    type('Un testo mio.');
    await act(async () => { fireEvent.click(button('Salva'), { detail: 1 }); });
    await act(async () => { fireEvent.click(button('Modifica'), { detail: 2 }); });
    expect(screen.queryByLabelText('Testo della nota')).toBeNull();
    await act(async () => { fireEvent.click(button('Modifica'), { detail: 1 }); });
    expect(field()).toBeTruthy();
  });

  it('owes no «Annulla» for a removal told as failed once a save went through', async () => {
    actions.remove.mockRejectedValue(new TypeError('Failed to fetch'));
    const { rerender } = render(<Host note={monthNoteOf()} />);
    await press('Rimuovi');
    await press('Modifica');
    type('Un testo mio.');
    await press('Salva');
    rerender(<Host note={null} />);
    await press('Chiudi');
    expect(toast).not.toHaveBeenCalled();
  });

  it('ignores the second click of a double one on «Annulla»', async () => {
    actions.remove.mockRejectedValueOnce(new Error('x'));
    render(<Host note={monthNoteOf()} />);
    // An earlier click on «Rimuovi» does not make the stray one its own.
    await press('Rimuovi');
    actions.remove.mockClear();
    await press('Modifica');
    await press('Annulla');
    for (const name of ['Rimuovi', 'Chiudi']) await act(async () => { fireEvent.click(button(name), { detail: 2 }); });
    expect(actions.remove).not.toHaveBeenCalled();
    expect(onOpenChange).not.toHaveBeenCalled();
  });
});

describe('while the notes reread an old copy', () => {
  it('holds the three writes and nothing else', async () => {
    const { rerender } = render(<Host note={monthNoteOf()} held />);
    expect(['Chiudi', 'Rimuovi', 'Modifica'].map((name) => button(name).disabled)).toEqual([false, true, true]);
    rerender(<Host note={monthNoteOf()} />);
    await press('Modifica');
    type('Mio.');
    expect(button('Salva').disabled).toBe(false);
    rerender(<Host note={monthNoteOf()} held />);
    expect([button('Annulla').disabled, button('Salva').disabled]).toEqual([false, true]);
  });
});

it('renders nothing with no note to show', () => {
  render(<Host note={null} />);
  expect(screen.queryByRole('dialog')).toBeNull();
});
