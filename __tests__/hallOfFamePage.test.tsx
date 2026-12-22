/**
 * Hall of Fame's wiring of the month note and the demo gates (ESP-13 D4, D5). The note reads go through the real hook,
 * so what is asserted is that nothing is asked. Seen red (2026-12-21) with: the notes read in demo; the gate on the
 * «Modifica» button alone, the save and delete handlers left open.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({ demo: false, data: null as unknown, editorProps: null as null | Record<string, (...args: unknown[]) => Promise<void>> }));
const services = vi.hoisted(() => ({ getMonthNotes: vi.fn(), add: vi.fn(), update: vi.fn(), remove: vi.fn() }));

vi.mock('@/lib/firebase/config', () => ({ auth: { currentUser: null }, db: {} }));
vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ user: { uid: 'u1' } }) }));
vi.mock('@/contexts/ActiveAccountContext', () => ({ useActiveAccount: () => ({ ownerId: 'u1' }) }));
vi.mock('@/lib/hooks/useDemoMode', () => ({ useDemoMode: () => state.demo }));
vi.mock('@/lib/hooks/useHallOfFame', () => ({ useHallOfFame: () => ({ data: state.data, isLoading: false, isError: false }) }));
vi.mock('@/lib/hooks/useFreshness', () => ({ useFreshness: () => undefined }));
vi.mock('@/lib/utils/authFetch', () => ({ authenticatedFetch: vi.fn() }));
vi.mock('@/lib/services/monthNotesService', () => ({ getMonthNotes: services.getMonthNotes, mayHaveLanded: () => false }));
vi.mock('@/lib/services/hallOfFameService', async () => ({
  addHallOfFameNote: services.add,
  updateHallOfFameNote: services.update,
  deleteHallOfFameNote: services.remove,
  getNotesForPeriod: (notes: Array<{ year: number; month?: number }>, _s: string, year: number, month?: number) => notes.filter((n) => n.year === year && n.month === month),
}));
vi.mock('@/components/hall-of-fame/HallOfFameNoteDialog', () => ({
  HallOfFameNoteDialog: (props: Record<string, (...args: unknown[]) => Promise<void>>) => {
    state.editorProps = props;
    return null;
  },
}));

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import HallOfFamePage from '@/app/dashboard/hall-of-fame/page';
import { hallOfFameData } from './fixtures/hallOfFame';
import { monthNoteAt } from './fixtures/monthNotes';

const USER_NOTE = { id: 'n1', text: 'Il fenicottero.', sections: ['bestMonthsByNetWorthGrowth'], year: 2024, month: 3 };

function page() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <HallOfFamePage />
    </QueryClientProvider>,
  );
  return client;
}

beforeEach(() => {
  state.demo = false;
  state.data = hallOfFameData({ notes: [USER_NOTE] as never });
  state.editorProps = null;
  vi.clearAllMocks();
  services.getMonthNotes.mockResolvedValue([monthNoteAt(2024, 11)]);
});
afterEach(() => vi.unstubAllEnvs());

describe('Hall of Fame — the month note (D4)', () => {
  it('draws the marker and the block where the notes exist', async () => {
    page();
    await waitFor(() => expect(screen.getByRole('heading', { name: 'Mesi movimentati · 1' })).toBeTruthy());
    expect(document.body.textContent).toContain("L'app ne ha scritta una.");
    expect(document.querySelectorAll('[data-month-note-marker="2024-11"]').length).toBeGreaterThan(0);
  });

  it('says a first read that failed', async () => {
    services.getMonthNotes.mockRejectedValueOnce(new Error('offline'));
    page();
    await waitFor(() => expect(screen.getByText(/sui mesi movimentati non si sono caricate/)).toBeTruthy());
  });

  it('keeps saying a failed first read while «Riprova» reads again', async () => {
    services.getMonthNotes.mockRejectedValueOnce(new Error('offline')).mockReturnValue(new Promise(() => {}));
    page();
    await waitFor(() => expect(screen.getByText(/sui mesi movimentati non si sono caricate/)).toBeTruthy());
    fireEvent.click(screen.getByRole('button', { name: 'Riprova' }));
    await act(() => new Promise((resolve) => setTimeout(resolve, 20)));
    expect(services.getMonthNotes).toHaveBeenCalledTimes(2);
    expect(screen.getByRole('button', { name: 'Riprova' })).toBeTruthy();
  });

  it('keeps an emptied list without a notice when the reread fails', async () => {
    services.getMonthNotes.mockResolvedValueOnce([]).mockRejectedValue(new Error('offline'));
    const client = page();
    await waitFor(() => expect(services.getMonthNotes).toHaveBeenCalledTimes(1));
    await act(() => client.refetchQueries());
    expect(services.getMonthNotes).toHaveBeenCalledTimes(2);
    expect(screen.queryByText(/sui mesi movimentati non si sono caricate/)).toBeNull();
  });

  it.each([
    ['in demo', () => { state.demo = true; }],
    ['with the AI switched off', () => { vi.stubEnv('NEXT_PUBLIC_ASSISTANT_AI_ENABLED', 'false'); }],
  ])('asks for nothing and draws nothing %s', async (_name, arrange) => {
    arrange();
    page();
    await act(async () => {});
    expect(services.getMonthNotes).not.toHaveBeenCalled();
    expect(document.querySelector('[data-month-note-marker]')).toBeNull();
    expect(screen.queryByRole('heading', { name: /Mesi movimentati/ })).toBeNull();
  });
});

describe("Hall of Fame — the user's notes in demo (D5)", () => {
  it('draws no «+» on a row and a disabled «Modifica»', async () => {
    state.demo = true;
    page();
    fireEvent.click(screen.getByRole('button', { name: /^Dettaglio/ }));
    expect(screen.queryByRole('button', { name: /^Aggiungi una nota a / })).toBeNull();
    fireEvent.click(screen.getAllByRole('button', { name: 'Leggi la nota di marzo 2024' })[0]);
    const edit = await screen.findByRole('button', { name: 'Modifica — non disponibile in modalità demo' });
    expect((edit as HTMLButtonElement).disabled).toBe(true);
  });

  it('writes nothing even if the form is reached', async () => {
    state.demo = true;
    page();
    await state.editorProps!.onSave({ text: 'x', sections: ['bestMonthsByNetWorthGrowth'], year: 2024, month: 3 });
    await state.editorProps!.onSave({ id: 'n1', text: 'x', sections: ['bestMonthsByNetWorthGrowth'], year: 2024, month: 3 });
    await state.editorProps!.onDelete('n1');
    expect(services.add).not.toHaveBeenCalled();
    expect(services.update).not.toHaveBeenCalled();
    expect(services.remove).not.toHaveBeenCalled();
  });
});
