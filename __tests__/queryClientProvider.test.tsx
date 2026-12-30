/**
 * The provider hands the persister what `shouldPersistQuery` keeps, with the whole cache as its family: the rule is
 * pinned in persistRetention.test.ts, here only that the provider asks it.
 *
 * SEEN RED (2026-12-30) with the filter of before (success and allowlist alone): both metrics and the old copy written.
 */
import { useQueryClient, type QueryClient } from '@tanstack/react-query';
import type { PersistedClient } from '@tanstack/react-query-persist-client';
import { act, render, waitFor } from '@testing-library/react';
import { expect, it, vi } from 'vitest';

const { saved } = vi.hoisted(() => ({ saved: { client: null as PersistedClient | null } }));
vi.mock('@/lib/firebase/config', () => ({ auth: { currentUser: null }, db: {} }));
vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ user: null }) }));
vi.mock('@/lib/query/queryPersister', () => ({
  clearPersistedQueries: vi.fn(),
  createQueryPersister: () => ({
    persistClient: async (client: PersistedClient) => {
      saved.client = client;
    },
    restoreClient: async () => undefined,
    removeClient: async () => {},
  }),
}));

import { QueryClientProvider } from '@/lib/providers/QueryClientProvider';
import { queryKeys } from '@/lib/query/queryKeys';

it('should persist the newest metrics alone and no copy past the retention', async () => {
  let client: QueryClient | undefined;
  function Probe() {
    client = useQueryClient();
    return null;
  }
  render(
    <QueryClientProvider>
      <Probe />
    </QueryClientProvider>,
  );
  await act(async () => {});
  const now = Date.now();
  const hour = 60 * 60 * 1000;
  act(() => {
    client!.setQueryData(queryKeys.performance.data('u1', 'old-inputs'), { v: 1 }, { updatedAt: now - 2 * hour });
    client!.setQueryData(queryKeys.performance.data('u1', 'new-inputs'), { v: 2 }, { updatedAt: now - hour });
    client!.setQueryData(queryKeys.snapshots.all('u1'), [], { updatedAt: now - 8 * 24 * hour });
    client!.setQueryData(queryKeys.assets.all('u1'), [], { updatedAt: now });
  });
  await waitFor(() => expect(saved.client?.clientState.queries.map((query) => query.queryKey)).toContainEqual(queryKeys.assets.all('u1')));
  expect(saved.client!.clientState.queries.map((query) => query.queryKey)).toEqual([queryKeys.performance.data('u1', 'new-inputs'), queryKeys.assets.all('u1')]);
});
