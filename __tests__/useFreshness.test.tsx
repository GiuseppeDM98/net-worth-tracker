/** The header's reading reaches the lists a page does not name to it: a tab opened later, a list one tile reads. */
import { onlineManager, QueryClient, QueryClientProvider, useQuery } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { expect, it } from 'vitest';
import { useFreshness } from '@/lib/hooks/useFreshness';
import { keepHeldList } from '@/lib/query/keepHeldList';
import { UnansweredReadError } from '@/lib/services/readList';

const KEY = ['cost-centers', 'u1'];

// Mutations: the other mounted reads not looked at; the unmounted ones looked at too.
it('should say that nobody answered for a list the page does not name, while something draws it', async () => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;
  let answer = async (): Promise<{ id: string }[]> => [{ id: 'a' }];
  const tab = renderHook(() => useQuery({ queryKey: KEY, queryFn: (context) => keepHeldList(context, () => answer()) }), { wrapper });
  const header = renderHook(() => useFreshness([]), { wrapper });
  await waitFor(() => expect(tab.result.current.isSuccess).toBe(true));
  expect(header.result.current.sentence).toBeNull();

  answer = async () => {
    throw new UnansweredReadError();
  };
  await act(() => client.refetchQueries({ queryKey: KEY }));
  await waitFor(() => expect(header.result.current.sentence).toMatch(/^Aggiornato alle \d\d:\d\d, il server non ha risposto\.$/));

  // Offline the reread waits: nobody marks the list. Mutation: the paused reads not looked at.
  answer = async () => [{ id: 'a' }];
  await act(() => client.refetchQueries({ queryKey: KEY }));
  await waitFor(() => expect(header.result.current.sentence).toBeNull());
  onlineManager.setOnline(false);
  await act(() => client.invalidateQueries({ queryKey: KEY }));
  await waitFor(() => expect(header.result.current.sentence).toMatch(/il server non ha risposto\.$/));

  tab.unmount();
  await act(() => client.invalidateQueries({ queryKey: ['something-else'] }));
  header.rerender();
  expect(header.result.current.sentence).toBeNull();
  onlineManager.setOnline(true);
});
