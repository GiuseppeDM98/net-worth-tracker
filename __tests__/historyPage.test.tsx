/**
 * Storico's gate on the month notes: in demo and with the AI off nothing is read, ringed or listed. And the chips THE
 * tile hides on a phone: the growth's two only while the verdict's first sentence, which prints them, is in view.
 */
import { useEffect } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({ loading: false, expensesLoading: false, failed: false, demo: false, owner: 'u1', manualOpen: null as null | boolean, pdf: null as null | Record<string, unknown>, manualMounts: 0, snapshots: null as null | unknown[], evoluzione: null as null | Record<string, unknown>, dettaglio: null as null | Record<string, unknown> }));
const services = vi.hoisted(() => ({ getMonthNotes: vi.fn() }));

vi.mock('@/lib/firebase/config', () => ({ auth: { currentUser: null }, db: {} }));
vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ user: { uid: 'u1' } }) }));
vi.mock('@/contexts/ActiveAccountContext', () => ({ useActiveAccount: () => ({ ownerId: state.owner }) }));
vi.mock('@/lib/hooks/useDemoMode', () => ({ useDemoMode: () => state.demo }));
vi.mock('@/lib/hooks/useSnapshots', () => ({ useSnapshots: () => (state.failed ? { data: undefined, isLoading: false, isError: true } : state.loading ? { data: undefined, isLoading: true, isError: false } : { data: state.snapshots ?? SNAPSHOTS, isLoading: false, isError: false }) }));
vi.mock('@/lib/hooks/useAssets', () => ({ useAssets: () => ({ data: [], isLoading: false, isError: false }) }));
vi.mock('@/lib/hooks/useSettings', () => ({ useSettings: () => ({ data: null, isLoading: false, isError: false }) }));
vi.mock('@/lib/hooks/useExpenses', () => ({ useExpenses: () => ({ data: [], isLoading: state.expensesLoading, isError: false }) }));
vi.mock('@/lib/hooks/useAssetTransactions', () => ({ useAssetTransactions: () => ({ data: [], isLoading: false, isError: false }) }));
vi.mock('@/lib/hooks/usePensionContributions', () => ({ usePensionContributions: () => ({ data: [], isLoading: false, isError: false }) }));
vi.mock('@/lib/hooks/useFreshness', async (original) => ({ ...(await original<object>()), useFreshness: () => undefined }));
vi.mock('@/lib/utils/authFetch', () => ({ authenticatedFetch: vi.fn() }));
vi.mock('@/lib/services/monthNotesService', () => ({ getMonthNotes: services.getMonthNotes, mayHaveLanded: () => false }));
vi.mock('@/lib/services/snapshotService', () => ({ updateSnapshotNote: vi.fn() }));
vi.mock('@/lib/services/dashboardOverviewInvalidation', () => ({ invalidateDashboardOverviewSummary: vi.fn() }));
vi.mock('@/components/history/tiles/EvoluzioneTile', () => ({ EvoluzioneTile: (props: Record<string, unknown>) => { state.evoluzione = props; return null; }, isEvoluzioneLiftedBlock: () => false }));
vi.mock('@/components/history/StoricoDettaglio', () => ({ StoricoDettaglio: (props: Record<string, unknown>) => { state.dettaglio = props; return null; } }));
vi.mock('@/components/history/tiles/RaddoppiTile', () => ({ RaddoppiTile: () => null }));
vi.mock('@/components/history/tiles/ComposizioneTile', () => ({ ComposizioneTile: () => null }));
vi.mock('@/components/history/tiles/DriverTile', () => ({ DriverTile: () => null }));
vi.mock('@/components/history/tiles/ValoreStrumentoTile', () => ({ ValoreStrumentoTile: () => null }));
vi.mock('@/components/dashboard/ExportPDFButton', () => ({ ExportPDFButton: (props: Record<string, unknown>) => { state.pdf = props; return null; } }));
vi.mock('@/components/CreateManualSnapshotModal', () => ({ CreateManualSnapshotModal: (props: { open: boolean }) => { state.manualOpen = props.open; useEffect(() => void state.manualMounts++, []); return null; } }));
vi.mock('@/components/history/SnapshotSearchDialog', () => ({ SnapshotSearchDialog: () => null }));

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { authenticatedFetch } from '@/lib/utils/authFetch';
import { composeStoricoFirstScreen, computeStoricoFirstScreenParts } from '@/lib/utils/storicoFirstScreen';
import HistoryPage from '@/app/dashboard/history/page';
import { monthNoteAt } from './fixtures/monthNotes';

const snapshotAt = (year: number, month: number, value: number) => ({ year, month, totalNetWorth: value, liquidNetWorth: value, illiquidNetWorth: 0, byAsset: [], byAssetClass: {}, assetAllocation: {} });
const SNAPSHOTS = [1, 2].map((month) => snapshotAt(2030, month, month * 1000));

let client: QueryClient;
/** Renders the last mounted page again, on the same client. */
let rerenderPage = () => {};
function page() {
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const tree = () => (
    <QueryClientProvider client={client}>
      <HistoryPage />
    </QueryClientProvider>
  );
  const view = render(tree());
  rerenderPage = () => view.rerender(tree());
}

beforeEach(() => {
  state.loading = false;
  state.expensesLoading = false;
  state.failed = false;
  state.demo = false;
  state.owner = 'u1';
  state.manualOpen = null;
  state.snapshots = null;
  state.evoluzione = null;
  state.dettaglio = null;
  vi.clearAllMocks();
  services.getMonthNotes.mockResolvedValue([monthNoteAt(2030, 1)]);
});
afterEach(() => vi.unstubAllEnvs());

// Seen red on 2026-12-24 with 'growth' and 'cagr' lifted always.
describe("Storico — the chips the verdict's first sentence restates", () => {
  it('hides them while the sentence is in view', async () => {
    page();
    await act(async () => {});
    expect(state.evoluzione!.liftedFigures).toEqual(['growth', 'cagr']);
  });

  it('gives them back when the strip sends the sentence behind «Il perché»', async () => {
    // Exactly a year from a net worth below zero: no percentage, and the growth IS «Ultimi 12 mesi».
    state.snapshots = Array.from({ length: 13 }, (_, i) => snapshotAt(2029 + Math.floor(i / 12), (i % 12) + 1, -500 + i * 1000));
    page();
    await act(async () => {});
    expect(state.evoluzione!.liftedFigures).toEqual([]);
  });
});

describe('Storico — the server’s first screen while the reads are loading', () => {
  const summaryOf = (snapshots: unknown[]) => ({
    ...composeStoricoFirstScreen(computeStoricoFirstScreenParts({ snapshots: snapshots as never, expenses: [], transactions: [], assets: [], pensionContributions: [], settings: null, now: new Date() })),
    freshness: { source: 'materialized_summary', computedAt: new Date().toISOString(), sourceVersion: 1 },
  });
  const answer = (body: unknown, ok = true) => vi.mocked(authenticatedFetch).mockResolvedValue({ ok, json: async () => JSON.parse(JSON.stringify(body)) } as Response);
  const verdict = () => screen.queryByRole('region', { name: 'Verdetto sullo storico' });

  it('draws it over one announced wait, then the page’s own values on the same nodes', async () => {
    state.loading = true;
    answer(summaryOf(SNAPSHOTS));
    page();
    await waitFor(() => expect(verdict()).toBeTruthy());
    expect(vi.mocked(authenticatedFetch).mock.calls).toEqual([['/api/history/summary?userId=u1']]);
    const during = verdict()!;
    const text = during.textContent;
    expect(text).toContain('Il patrimonio è cresciuto dal primo snapshot');
    expect(screen.getAllByText('dal gen 2030 · 2 rilevazioni').length).toBeGreaterThan(0);
    expect(state.evoluzione).toMatchObject({ disabled: false, isWaiting: true, noteCount: 0 });
    expect(screen.getAllByRole('status', { name: 'Caricamento' })).toHaveLength(1);
    expect(within(during).queryAllByRole('button', { name: /apre/ })).toEqual([]);

    state.loading = false;
    rerenderPage();
    await act(async () => {});
    // The same element: nothing is drawn twice, a count-up does not start again, a focus is not lost.
    expect(verdict()).toBe(during);
    expect(screen.queryByRole('status', { name: 'Caricamento' })).toBeNull();
    expect(state.evoluzione).toMatchObject({ disabled: false, isWaiting: false });
  });

  it('is not asked with the reads already in the browser', async () => {
    page();
    await act(async () => {});
    expect(authenticatedFetch).not.toHaveBeenCalled();
  });

  it('is the empty page of an account with no snapshot', async () => {
    state.loading = true;
    answer(summaryOf([]));
    page();
    await waitFor(() => expect(verdict()?.textContent).toContain('Lo storico comincia con il primo snapshot'));
    expect(screen.queryByRole('status', { name: 'Caricamento' })).toBeNull();
    expect(state.evoluzione).toBeNull();
  });

  it('leaves the skeleton where it is when the server does not answer', async () => {
    state.loading = true;
    answer({ error: 'x' }, false);
    page();
    await waitFor(() => expect(authenticatedFetch).toHaveBeenCalledTimes(1));
    await act(() => new Promise((resolve) => setTimeout(resolve, 20)));
    expect(verdict()).toBeNull();
    expect(screen.getAllByRole('status', { name: 'Caricamento' })).toHaveLength(1);
    expect(authenticatedFetch).toHaveBeenCalledTimes(1);
  });

  it('gives way to the notice when a read of the page fails', async () => {
    state.loading = true;
    answer(summaryOf(SNAPSHOTS));
    page();
    await waitFor(() => expect(verdict()).toBeTruthy());
    state.loading = false;
    state.failed = true;
    rerenderPage();
    expect(screen.getByRole('alert')).toBeTruthy();
    expect(verdict()).toBeNull();
  });
});

describe('Storico — the month notes', () => {
  it('rings the point, names the legend and lists the month where the notes exist', async () => {
    page();
    await waitFor(() => expect(state.evoluzione?.monthNoteLegend).toEqual([{ label: "nota dell'AI", accented: true }]));
    expect((state.evoluzione!.points as Array<{ monthNote?: unknown }>)[0].monthNote).toBeTruthy();
    expect(state.dettaglio!.monthNotes).toHaveLength(1);
  });

  it('rings and counts only the months that have a snapshot', async () => {
    services.getMonthNotes.mockResolvedValue([monthNoteAt(2029, 1)]);
    page();
    await waitFor(() => expect(state.dettaglio?.monthNotes).toHaveLength(1));
    expect(state.evoluzione!.monthNoteLegend).toEqual([]);
    expect(state.dettaglio!.ringedNoteCount).toBe(0);
  });

  it('says a first read that failed, and keeps saying it while «Riprova» reads again', async () => {
    services.getMonthNotes.mockRejectedValueOnce(new Error('offline')).mockReturnValue(new Promise(() => {}));
    page();
    await waitFor(() => expect(state.dettaglio?.monthNotesFailed).toBe(true));
    await act(async () => { (state.dettaglio!.onRetryMonthNotes as () => void)(); });
    // React Query notifies on a timer: without this the old render would still be the one read.
    await act(() => new Promise((resolve) => setTimeout(resolve, 20)));
    expect(services.getMonthNotes).toHaveBeenCalledTimes(2);
    expect(state.dettaglio!.monthNotesFailed).toBe(true);
  });

  it('keeps an emptied list without a notice when the reread fails', async () => {
    services.getMonthNotes.mockResolvedValueOnce([]).mockRejectedValue(new Error('offline'));
    page();
    await act(async () => {});
    await act(() => client.refetchQueries());
    expect(services.getMonthNotes).toHaveBeenCalledTimes(2);
    expect(state.dettaglio!.monthNotesFailed).toBe(false);
  });

  it.each([
    ['in demo', () => { state.demo = true; }],
    ['with the AI switched off', () => { vi.stubEnv('NEXT_PUBLIC_ASSISTANT_AI_ENABLED', 'false'); }],
  ])('asks for nothing and draws nothing %s', async (_name, arrange) => {
    arrange();
    page();
    await act(async () => {});
    expect(services.getMonthNotes).not.toHaveBeenCalled();
    expect(state.evoluzione!.monthNoteLegend).toEqual([]);
    expect(state.dettaglio!.monthNotes).toEqual([]);
  });
});

describe('Storico — a dialog on demand', () => {
  // The page looks ready over the server's figures, long before its reads land: a press must answer then too.
  it('opens the manual snapshot while the reads are on their way, and it is the same dialog when they land', async () => {
    state.loading = true;
    vi.mocked(authenticatedFetch).mockResolvedValue({ ok: false, json: async () => ({}) } as Response);
    page();
    fireEvent.click(screen.getAllByRole('button', { name: 'Aggiungi uno snapshot passato' })[0]);
    await waitFor(() => expect(state.manualOpen).toBe(true));
    state.manualMounts = 0;
    state.loading = false;
    rerenderPage();
    await act(async () => {});
    expect(state.manualOpen).toBe(true);
    expect(state.manualMounts).toBe(0);
  });

  // The CSV prints the snapshots alone: with them here and the expenses still coming it is on, and says nothing else.
  it('lets the CSV go as soon as the snapshots are in', () => {
    state.expensesLoading = true;
    vi.mocked(authenticatedFetch).mockResolvedValue({ ok: false, json: async () => ({}) } as Response);
    page();
    expect(state.pdf).toMatchObject({ disabled: true });
    const csv = screen.getAllByRole('button', { name: 'Esporta CSV' }) as HTMLButtonElement[];
    expect(csv.every((button) => !button.disabled)).toBe(true);
  });

  it('promises no CSV to an account whose snapshots are read and none', () => {
    state.expensesLoading = true;
    state.snapshots = [];
    vi.mocked(authenticatedFetch).mockResolvedValue({ ok: false, json: async () => ({}) } as Response);
    page();
    const csv = screen.getAllByRole('button', { name: 'Esporta CSV' }) as HTMLButtonElement[];
    expect(csv.every((button) => button.disabled)).toBe(true);
  });

  it('opens it after a failed read too', async () => {
    state.failed = true;
    page();
    fireEvent.click(screen.getAllByRole('button', { name: 'Aggiungi uno snapshot passato' })[0]);
    await waitFor(() => expect(state.manualOpen).toBe(true));
  });

  it('keeps the PDF off without the rows it prints, and says why while they are coming', async () => {
    state.loading = true;
    vi.mocked(authenticatedFetch).mockResolvedValue({ ok: false, json: async () => ({}) } as Response);
    page();
    expect(state.pdf).toMatchObject({ disabled: true, disabledReason: 'disponibile a dati caricati' });
    const csv = screen.getAllByRole('button', { name: 'Esporta CSV — disponibile a dati caricati' }) as HTMLButtonElement[];
    expect(csv.every((button) => button.disabled)).toBe(true);
    state.loading = false;
    rerenderPage();
    await act(async () => {});
    expect(state.pdf).toMatchObject({ disabled: false });
    expect(screen.getAllByRole('button', { name: 'Esporta CSV' }).length).toBeGreaterThan(0);
    state.failed = true;
    rerenderPage();
    expect(state.pdf).toMatchObject({ disabled: true, disabledReason: undefined });
  });

  it('closes one asked for on the account being left', async () => {
    page();
    fireEvent.click(screen.getAllByRole('button', { name: 'Aggiungi uno snapshot passato' })[0]);
    await waitFor(() => expect(state.manualOpen).toBe(true));
    state.owner = 'u2';
    rerenderPage();
    await waitFor(() => expect(state.manualOpen).toBe(false));
  });

  // A draft lives inside the dialog: the same one on the next account would save it there.
  it('is another dialog on the next account, also through its loading', async () => {
    vi.mocked(authenticatedFetch).mockResolvedValue({ ok: false, json: async () => ({}) } as Response);
    page();
    fireEvent.click(screen.getAllByRole('button', { name: 'Aggiungi uno snapshot passato' })[0]);
    await waitFor(() => expect(state.manualOpen).toBe(true));
    state.manualMounts = 0;
    state.owner = 'u2';
    state.loading = true;
    rerenderPage();
    state.loading = false;
    rerenderPage();
    await act(async () => {});
    expect(state.manualOpen).toBe(false);
    expect(state.manualMounts).toBe(1);
  });
});
