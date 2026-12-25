/**
 * Registra's reads after «Riprova»: a `null` ledger meta is asked once more of the server, and a failed
 * ask has to be asked again, or a trade card waits for an answer nobody requests.
 */
import { describe, it, expect, vi } from 'vitest';
import { renderHook, waitFor, act } from '@testing-library/react';
import { QueryClient, QueryClientProvider, onlineManager } from '@tanstack/react-query';
import type { ReactNode } from 'react';

const getMeta = vi.hoisted(() => vi.fn());
const empty = vi.hoisted(() => ({ data: [], isError: false, isPending: false, refetch: () => {} }));
vi.mock('@/lib/firebase/config', () => ({ auth: { currentUser: null }, db: {} }));
vi.mock('@/lib/services/assetLedgerMetaService', () => ({ getAssetLedgerMeta: getMeta }));
vi.mock('@/lib/hooks/useAssets', () => ({ useAssets: () => empty }));
vi.mock('@/lib/hooks/useCostCenters', () => ({ useCostCenters: () => empty }));
vi.mock('@/lib/hooks/useExpenses', () => ({ useExpenseCategories: () => empty }));
vi.mock('@/lib/hooks/useSettings', () => ({ useSettings: () => ({ ...empty, data: null }) }));

import { useRegisterReads } from '@/components/assistant/RegisterRefsContext';

describe('useRegisterReads', () => {
  it.each([
    ['«Riprova»', (retry: () => void) => retry()],
    ['the network coming back', () => { onlineManager.setOnline(false); onlineManager.setOnline(true); }],
  ])('should ask the server for a null ledger meta again after a failed ask and %s', async (_way, reread) => {
    getMeta.mockReset();
    // The restored cache's `null` is fresh, so the hook does not read; the server ask fails, then answers.
    const client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: 60_000 } } });
    const { queryKeys } = await import('@/lib/query/queryKeys');
    client.setQueryData(queryKeys.assetTransactions.meta('owner-1'), null);
    getMeta.mockRejectedValueOnce(new Error('offline')).mockResolvedValue(null);
    client.mount();
    const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;

    const { result } = renderHook(() => useRegisterReads('owner-1', true), { wrapper });
    await waitFor(() => expect(result.current.readFailed).toBe(true));
    act(() => reread(result.current.retry));

    await waitFor(() => expect(result.current.trade.ledgerReady).toBe(false));
    // Never a loop: the failed ask, the reread, and one server ask after it.
    expect(getMeta.mock.calls.length).toBeLessThanOrEqual(3);
  });
});
