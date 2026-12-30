/**
 * Hall of Fame's records, the settings and the goals: one document each, kept and marked when a reread gets no answer.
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
import { useHallOfFame } from '@/lib/hooks/useHallOfFame';
import { readSettingsNow, settingsQueryOptions, useSettings } from '@/lib/hooks/useSettings';
import { unansweredSince } from '@/lib/query/unansweredRereads';

const answer = (fromCache: boolean) => ({ exists: () => true, data: () => ({ targets: {}, updatedAt: new Date(2026, 5, 15, 12) }), metadata: { fromCache } });

beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
});

it.each([
  ['useHallOfFame', () => useHallOfFame('u1')],
  ['useSettings', () => useSettings('u1')],
  ['useGoalData', () => useGoalData('u1')],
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
