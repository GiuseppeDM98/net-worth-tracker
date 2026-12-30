/**
 * Hall of Fame's wiring of the month note and the demo gates (ESP-13 D4, D5). The note reads go through the real hook,
 * so what is asserted is that nothing is asked. Seen red (2026-12-21) with: the notes read in demo; the gate on the
 * «Modifica» button alone, the save and delete handlers left open. And the phone's closed verdict (2026-12-23): seen red
 * with the builder's own `verdict` handed to `PageVerdict`, and with the empty state's instruction composed.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({ demo: false, owner: 'u1', data: null as unknown, editorProps: null as null | Record<string, (...args: unknown[]) => Promise<void>> & { open?: boolean } }));
const services = vi.hoisted(() => ({ getMonthNotes: vi.fn(), add: vi.fn(), update: vi.fn(), remove: vi.fn() }));

vi.mock('@/lib/firebase/config', () => ({ auth: { currentUser: null }, db: {} }));
vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ user: { uid: 'u1' } }) }));
vi.mock('@/contexts/ActiveAccountContext', () => ({ useActiveAccount: () => ({ ownerId: state.owner }) }));
vi.mock('@/lib/hooks/useDemoMode', () => ({ useDemoMode: () => state.demo }));
vi.mock('@/lib/hooks/useHallOfFame', () => ({ useHallOfFame: () => ({ data: state.data, isLoading: false, isError: false }) }));
vi.mock('@/lib/hooks/useFreshness', async (original) => ({ ...(await original<object>()), useFreshness: () => undefined }));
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
import { COMPACT_QUERY } from '@/lib/hooks/useCompactLayout';
import { getItalyMonthYear } from '@/lib/utils/dateHelpers';
import { sectionPanelId, VERDICT_REST_SECTION } from '@/lib/utils/mobileSections';

const USER_NOTE = { id: 'n1', text: 'Il fenicottero.', sections: ['bestMonthsByNetWorthGrowth'], year: 2024, month: 3 };

/** Renders the last mounted page again, on the same client. */
let rerenderPage = () => {};

function page() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const tree = () => (
    <QueryClientProvider client={client}>
      <HallOfFamePage />
    </QueryClientProvider>
  );
  const view = render(tree());
  rerenderPage = () => view.rerender(tree());
  return client;
}

beforeEach(() => {
  state.demo = false;
  state.owner = 'u1';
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

describe("Hall of Fame — the phone's closed verdict", () => {
  const matchMedia = window.matchMedia;
  beforeEach(() => {
    window.matchMedia = ((query: string) => ({ ...matchMedia(query), matches: query === COMPACT_QUERY })) as typeof window.matchMedia;
  });
  afterEach(() => {
    window.matchMedia = matchMedia;
  });

  /** One recorded month in the running year: with a net worth of zero before it, its growth IS the strip's «Quest'anno». */
  const firstYear = (previousNetWorth: number) => {
    const { year } = getItalyMonthYear();
    const month = { year, month: 1, monthYear: `01/${year}`, netWorthDiff: 8240, previousNetWorth, totalIncome: 3400, totalExpenses: 1200 };
    return hallOfFameData({
      bestMonthsByNetWorthGrowth: [month] as never,
      bestYearsByNetWorthGrowth: [{ ...month, startOfYearNetWorth: previousNetWorth }] as never,
    });
  };
  const panel = () => document.getElementById(sectionPanelId(VERDICT_REST_SECTION))!;

  it('sends the first sentence behind «Il perché» when the strip already prints its only figure', async () => {
    state.data = firstYear(0);
    page();
    await act(async () => {});
    expect(screen.getByRole('button', { name: "Il perché · il record e l'anno in corso" })).toBeTruthy();
    expect(panel().textContent).toMatch(/^In quel mese il patrimonio è salito di/);
  });

  it('keeps the instruction of an account with one snapshot in view: a yearly row, no month yet', async () => {
    const { year } = getItalyMonthYear();
    const row = { year, netWorthDiff: 0, startOfYearNetWorth: 5000, totalIncome: 2000, totalExpenses: 1200 };
    state.data = hallOfFameData({
      bestMonthsByNetWorthGrowth: [],
      bestMonthsByIncome: [],
      bestYearsByNetWorthGrowth: [],
      bestYearsByIncome: [row] as never,
    });
    page();
    await act(async () => {});
    expect(screen.getByRole('list', { name: 'Le cifre del verdetto' })).toBeTruthy();
    expect(document.body.textContent).toContain('Ogni mese viene confrontato con quello prima');
    expect(screen.queryByRole('button', { name: /^Il perché/ })).toBeNull();
  });

  it('composes the verdict of an account that has only fallen: the worst month behind the tap, named', async () => {
    const { year } = getItalyMonthYear();
    const month = { year, month: 1, monthYear: `01/${year}`, netWorthDiff: -2500, previousNetWorth: 0, totalIncome: 100, totalExpenses: 2600 };
    state.data = hallOfFameData({
      bestMonthsByNetWorthGrowth: [],
      bestYearsByNetWorthGrowth: [],
      worstMonthsByNetWorthDecline: [month] as never,
      bestMonthsBySavings: [month] as never,
    });
    page();
    await act(async () => {});
    expect(screen.getByRole('button', { name: 'Il perché · il mese peggiore' })).toBeTruthy();
    expect(panel().textContent).toMatch(/^Il mese peggiore è/);
  });

  it('keeps it in view while it says a percentage the strip does not', async () => {
    state.data = firstYear(100_000);
    page();
    await act(async () => {});
    expect(panel().textContent).not.toContain('In quel mese');
    expect(document.body.textContent).toContain('In quel mese il patrimonio è salito di');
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

  it('closes a note window asked for on the account being left', async () => {
    page();
    fireEvent.click(screen.getAllByRole('button', { name: 'Aggiungi una nota' })[0]);
    await waitFor(() => expect(state.editorProps?.open).toBe(true));
    state.owner = 'u2';
    rerenderPage();
    await waitFor(() => expect(state.editorProps?.open).toBe(false));
  });

  it('keeps one note window: a later press drops the one asked for before', async () => {
    page();
    fireEvent.click(screen.getAllByRole('button', { name: 'Aggiungi una nota' })[0]);
    await waitFor(() => expect(state.editorProps?.open).toBe(true));
    fireEvent.click((await screen.findAllByRole('button', { name: /^Nota dell'AI su novembre 2024/ }))[0]);
    await waitFor(() => expect(state.editorProps?.open).toBe(false));
  });

  it('writes nothing even if the form is reached', async () => {
    // The form is drawn from its first opening on: opened outside demo, then the demo switched on.
    page();
    fireEvent.click(screen.getAllByRole('button', { name: 'Aggiungi una nota' })[0]);
    await waitFor(() => expect(state.editorProps).not.toBeNull());
    state.demo = true;
    rerenderPage();
    await state.editorProps!.onSave({ text: 'x', sections: ['bestMonthsByNetWorthGrowth'], year: 2024, month: 3 });
    await state.editorProps!.onSave({ id: 'n1', text: 'x', sections: ['bestMonthsByNetWorthGrowth'], year: 2024, month: 3 });
    await state.editorProps!.onDelete('n1');
    expect(services.add).not.toHaveBeenCalled();
    expect(services.update).not.toHaveBeenCalled();
    expect(services.remove).not.toHaveBeenCalled();
  });
});
