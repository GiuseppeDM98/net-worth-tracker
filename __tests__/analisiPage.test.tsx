/**
 * Analisi's read state: what the page tells the tab while its three reads and the server's summary are on their
 * way. Seen red with `isLoading` for the expenses (the paused «Riprova») and with the settings' state taken back by
 * a reread.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';

type Read = { data?: unknown; isLoading: boolean; isPending: boolean; isPaused?: boolean; isError: boolean; isFetched: boolean };
const answered = (data: unknown): Read => ({ data, isLoading: false, isPending: false, isError: false, isFetched: true });
const reading = (isFetched = false): Read => ({ isLoading: true, isPending: true, isError: false, isFetched });
const failed: Read = { isLoading: false, isPending: false, isError: true, isFetched: true };
/** Nothing in hand and the network gone: React Query calls it neither loading nor failed. */
const paused: Read = { isLoading: false, isPending: true, isPaused: true, isError: false, isFetched: true };

const state = vi.hoisted(() => ({ expenses: null as unknown, categories: null as unknown, settings: null as unknown, asked: [] as boolean[], tab: {} as Record<string, unknown> }));
vi.mock('@/contexts/ActiveAccountContext', () => ({ useActiveAccount: () => ({ ownerId: 'u1' }) }));
vi.mock('@/lib/hooks/useExpenses', () => ({ useExpenses: () => state.expenses, useExpenseCategories: () => state.categories }));
vi.mock('@/lib/hooks/useSettings', () => ({ useSettings: () => state.settings }));
vi.mock('@/lib/hooks/useFreshness', () => ({ useFreshness: () => undefined }));
vi.mock('@/lib/hooks/useAnalisiSummary', () => ({ useAnalisiSummary: (_owner: string, enabled: boolean) => { state.asked.push(enabled); return { data: { year: 2026 } }; } }));
vi.mock('@/components/cashflow/AnalisiTab', () => ({ AnalisiTab: (props: Record<string, unknown>) => { state.tab = props; return null; } }));

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render } from '@testing-library/react';
import AnalisiPage from '@/app/dashboard/analisi/page';

const ROWS = [{ id: 'fenicottero' }];
const show = () => render(<QueryClientProvider client={new QueryClient()}><AnalisiPage /></QueryClientProvider>);

beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
  state.expenses = answered(ROWS);
  state.categories = answered([]);
  state.settings = answered({ cashflowHistoryStartYear: 2024 });
  state.asked = [];
});

describe('Analisi — the read state', () => {
  it('asks the server for no summary with every read in', () => {
    show();
    expect(state.tab).toMatchObject({ loading: false, loadFailed: false, historyStartYear: 2024, allExpenses: ROWS });
    expect(state.asked.at(-1)).toBe(false);
  });

  it.each(['expenses', 'categories', 'settings'] as const)('waits, on the server’s summary, while «%s» alone is on its way', (missing) => {
    state[missing] = reading();
    show();
    expect(state.tab).toMatchObject({ loading: true, loadFailed: false, firstScreen: { year: 2026 } });
    expect(state.asked.at(-1)).toBe(true);
  });

  it('waits, and never says the ledger is empty, when «Riprova» is pressed offline', () => {
    state.expenses = paused;
    show();
    expect(state.tab).toMatchObject({ loading: true, loadFailed: false });
  });

  it('draws the page on the defaults when the settings failed, and leaves it drawn while they are read again', () => {
    state.settings = failed;
    show();
    expect(state.tab).toMatchObject({ loading: false, historyStartYear: expect.any(Number) });
    state.settings = reading(true);
    show();
    expect(state.tab).toMatchObject({ loading: false });
  });

  it('tells a failed read from an empty one', () => {
    state.expenses = failed;
    show();
    expect(state.tab).toMatchObject({ loading: false, loadFailed: true });
  });
});
