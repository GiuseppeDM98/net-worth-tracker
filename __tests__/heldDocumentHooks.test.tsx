/**
 * Hall of Fame's records, the settings, the goals and the model portfolio: one document each, kept and marked when a reread gets no answer.
 * Seen red with each hook calling its service without `keepHeldList`. `readSettingsNow` never hands back the held copy.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { beforeEach, expect, it, vi } from 'vitest';

const { getDoc } = vi.hoisted(() => ({ getDoc: vi.fn() }));
vi.mock('@/lib/firebase/config', () => ({ auth: { currentUser: null }, db: {} }));
vi.mock('firebase/firestore', async (original) => ({ ...(await original<typeof import('firebase/firestore')>()), doc: vi.fn(), getDoc }));

import { useGoalData } from '@/lib/hooks/useGoalData';
import { useModelPortfolio } from '@/lib/hooks/useModelPortfolio';
import { useHallOfFame } from '@/lib/hooks/useHallOfFame';
import { readSettingsNow, settingsQueryOptions, useSettings } from '@/lib/hooks/useSettings';
import { queryKeys } from '@/lib/query/queryKeys';
import { unansweredSince } from '@/lib/query/unansweredRereads';

const answer = (fromCache: boolean) => ({ exists: () => true, data: () => ({ targets: {}, updatedAt: new Date(2026, 5, 15, 12) }), metadata: { fromCache } });

beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
});

it.each([
  ['useHallOfFame', () => useHallOfFame('u1')],
  ['useSettings', () => useSettings('u1')],
  ['useGoalData', () => useGoalData('u1')],
  ['useModelPortfolio', () => useModelPortfolio('u1')],
])('%s should keep its document, and date it, when a reread gets no answer', async (_name, hook) => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;
  getDoc.mockResolvedValue(answer(false));
  const { result } = renderHook<{ data: unknown; isSuccess: boolean }, unknown>(hook, { wrapper });
  await waitFor(() => expect(result.current.isSuccess).toBe(true));
  expect(unansweredSince(result.current.data)).toBeUndefined();
  getDoc.mockResolvedValue(answer(true));
  await act(() => client.refetchQueries());
  expect(result.current.isSuccess).toBe(true);
  expect(unansweredSince(result.current.data)).toBeDefined();
});

it('readSettingsNow should fail on the browser’s own copy, and take the mark off when the server answers', async () => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const { queryKey } = settingsQueryOptions('u1');
  getDoc.mockResolvedValue(answer(false));
  await client.fetchQuery(settingsQueryOptions('u1'));
  getDoc.mockResolvedValue(answer(true));
  await client.fetchQuery(settingsQueryOptions('u1'));
  expect(unansweredSince(client.getQueryData(queryKey))).toBeDefined();
  await expect(readSettingsNow(client, 'u1')).rejects.toThrow();
  getDoc.mockResolvedValue(answer(false));
  await readSettingsNow(client, 'u1');
  expect(unansweredSince(client.getQueryData(queryKey))).toBeUndefined();
});

// The guided path writes a plan from the model's weights. Seen red (2026-12-30) with `readSince` not looked at, which
// hands back the copy of before; and, for the second half, with every unanswered read refused.
it('useModelPortfolio should fail on a copy from before the path opened, and keep one read since', async () => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: 60_000 } } });
  const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;
  const openedAt = Date.now();
  client.setQueryData(queryKeys.modelPortfolio.byOwner('u1'), { weights: [] }, { updatedAt: openedAt - 1000 });

  getDoc.mockResolvedValue(answer(true));
  const { result } = renderHook(() => useModelPortfolio('u1', { readSince: openedAt }), { wrapper });
  await waitFor(() => expect(result.current.isError).toBe(true));

  getDoc.mockResolvedValue(answer(false));
  await act(() => client.refetchQueries());
  await waitFor(() => expect(result.current.isSuccess, String(result.current.error)).toBe(true));
  getDoc.mockResolvedValue(answer(true));
  await act(() => client.refetchQueries());
  await waitFor(() => expect(unansweredSince(result.current.data)).toBeDefined());
  expect(result.current.isSuccess).toBe(true);
});

const modelKey = queryKeys.modelPortfolio.byOwner('u1');
function setup() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: 60_000 } } });
  return { client, wrapper: ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider> };
}

// Seen red (2026-12-30) with the empty hand let through to the SDK's own copy.
it('useModelPortfolio should not take the browser’s own copy for the path, with nothing in hand', async () => {
  const { wrapper } = setup();
  getDoc.mockResolvedValue(answer(true));
  const { result } = renderHook(() => useModelPortfolio('u1', { readSince: Date.now() }), { wrapper });
  await waitFor(() => expect(result.current.isError).toBe(true));
});

// «Usa i pesi del piano» would replace a model saved since. Seen red (2026-12-30) with `null` kept like a model, and, on the
// second row, with only a restored one refused: a tab left open all day holds a «no model» just as old.
it.each([['restored', -60_000], ['read in this load', 1]])('useModelPortfolio should fail, not keep, a «no model» %s, and hand no path its silence', async (_name, offset) => {
  const { client, wrapper } = setup();
  client.setQueryData(modelKey, null, { updatedAt: performance.timeOrigin + offset });
  await client.invalidateQueries({ refetchType: 'none' });
  let reply: (value: unknown) => void = () => {};
  getDoc.mockReturnValue(new Promise((resolve) => { reply = resolve; }));
  const tab = renderHook(() => useModelPortfolio('u1'), { wrapper });
  const openedAt = Date.now() + 1;
  const path = renderHook(() => useModelPortfolio('u1', { readSince: openedAt }), { wrapper });
  await act(async () => reply(answer(true)));
  await waitFor(() => expect(tab.result.current.isError).toBe(true));
  expect(path.result.current.isError).toBe(true);
});

// Seen red (2026-12-30) with every `null` refused: a silent reread would take the wizard away in the middle of an answer.
it('useModelPortfolio should keep for the path a «no model» read since it opened', async () => {
  const { client, wrapper } = setup();
  const openedAt = Date.now();
  getDoc.mockResolvedValue({ exists: () => false, metadata: { fromCache: false } });
  const { result } = renderHook(() => useModelPortfolio('u1', { readSince: openedAt }), { wrapper });
  await waitFor(() => expect(result.current.isSuccess).toBe(true));
  getDoc.mockResolvedValue(answer(true));
  await act(() => client.refetchQueries());
  expect(client.getQueryState(modelKey)?.status).toBe('success');
});

// What PianoClient tells the shared read by. Seen red (2026-12-30) with the unanswered copy not marked by `keepHeldList`.
it('useModelPortfolio should hand the path Accumulo’s unanswered read marked, and take the mark off at «Riprova»', async () => {
  const { client, wrapper } = setup();
  client.setQueryData(modelKey, { userId: 'u1' }, { updatedAt: performance.timeOrigin - 60_000 });
  await client.invalidateQueries({ refetchType: 'none' });
  let reply: (value: unknown) => void = () => {};
  getDoc.mockReturnValue(new Promise((resolve) => { reply = resolve; }));
  const tab = renderHook(() => useModelPortfolio('u1'), { wrapper });
  const openedAt = Date.now();
  const path = renderHook(() => useModelPortfolio('u1', { readSince: openedAt }), { wrapper });
  tab.unmount();
  await act(async () => reply(answer(true)));
  await waitFor(() => expect(path.result.current.isFetchedAfterMount).toBe(true));
  expect(unansweredSince(path.result.current.data)).toBeLessThan(openedAt);

  getDoc.mockResolvedValue({ exists: () => true, data: () => ({ userId: 'u1' }), metadata: { fromCache: false } });
  await act(() => client.refetchQueries());
  await waitFor(() => expect(path.result.current.isFetching).toBe(false));
  expect(path.result.current.isSuccess).toBe(true);
  expect(unansweredSince(path.result.current.data)).toBeUndefined();
});
