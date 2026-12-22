/** Storico's gate on the month notes: in demo and with the AI off nothing is read, ringed or listed. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({ demo: false, evoluzione: null as null | Record<string, unknown>, dettaglio: null as null | Record<string, unknown> }));
const services = vi.hoisted(() => ({ getMonthNotes: vi.fn() }));

vi.mock('@/lib/firebase/config', () => ({ auth: { currentUser: null }, db: {} }));
vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ user: { uid: 'u1' } }) }));
vi.mock('@/contexts/ActiveAccountContext', () => ({ useActiveAccount: () => ({ ownerId: 'u1' }) }));
vi.mock('@/lib/hooks/useDemoMode', () => ({ useDemoMode: () => state.demo }));
vi.mock('@/lib/hooks/useSnapshots', () => ({ useSnapshots: () => ({ data: SNAPSHOTS, isLoading: false, isError: false }) }));
vi.mock('@/lib/hooks/useAssets', () => ({ useAssets: () => ({ data: [], isLoading: false, isError: false }) }));
vi.mock('@/lib/hooks/useSettings', () => ({ useSettings: () => ({ data: null, isLoading: false, isError: false }) }));
vi.mock('@/lib/hooks/useExpenses', () => ({ useExpenses: () => ({ data: [], isLoading: false, isError: false }) }));
vi.mock('@/lib/hooks/useAssetTransactions', () => ({ useAssetTransactions: () => ({ data: [], isLoading: false, isError: false }) }));
vi.mock('@/lib/hooks/usePensionContributions', () => ({ usePensionContributions: () => ({ data: [], isLoading: false, isError: false }) }));
vi.mock('@/lib/hooks/useFreshness', () => ({ useFreshness: () => undefined }));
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
vi.mock('@/components/dashboard/ExportPDFButton', () => ({ ExportPDFButton: () => null }));
vi.mock('@/components/CreateManualSnapshotModal', () => ({ CreateManualSnapshotModal: () => null }));
vi.mock('@/components/history/SnapshotSearchDialog', () => ({ SnapshotSearchDialog: () => null }));

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render, waitFor } from '@testing-library/react';
import HistoryPage from '@/app/dashboard/history/page';
import { monthNoteAt } from './fixtures/monthNotes';

const SNAPSHOTS = [1, 2].map((month) => ({ year: 2030, month, totalNetWorth: month * 1000, liquidNetWorth: month * 1000, illiquidNetWorth: 0, byAsset: [], byAssetClass: {}, assetAllocation: {} }));

let client: QueryClient;
function page() {
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <HistoryPage />
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  state.demo = false;
  state.evoluzione = null;
  state.dettaglio = null;
  vi.clearAllMocks();
  services.getMonthNotes.mockResolvedValue([monthNoteAt(2030, 1)]);
});
afterEach(() => vi.unstubAllEnvs());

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
