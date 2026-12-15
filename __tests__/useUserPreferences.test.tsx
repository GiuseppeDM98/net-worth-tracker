/**
 * The viewer's own preferences through React Query (lib/hooks/useUserPreferences.ts, 2026-12): the read is
 * skipped while nothing on screen depends on it, and hiding «Primi passi» writes the viewer's document
 * first and the cache only after the write resolved — a failed write leaves the tile where it was.
 *
 * Mutation that turned it red: the cache written before the write (`onMutate` instead of `onSuccess`) —
 * the rejected write left `primiPassiHidden: true` in the cache.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { queryKeys } from '@/lib/query/queryKeys';

const getUserPreferences = vi.fn<(userId: string) => Promise<Record<string, unknown>>>(async () => ({ colorTheme: 'default' }));
const setUserPreferences = vi.fn<(userId: string, prefs: Record<string, unknown>) => Promise<void>>(async () => {});
vi.mock('@/lib/services/userPreferencesService', () => ({
  getUserPreferences: (userId: string) => getUserPreferences(userId),
  setUserPreferences: (userId: string, prefs: Record<string, unknown>) => setUserPreferences(userId, prefs),
}));

import { useHidePrimiPassi, useUserPreferences } from '@/lib/hooks/useUserPreferences';

function makeClient() {
  return new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
}

function wrapperOf(client: QueryClient) {
  return function Wrapper({ children }: { children: ReactNode }) {
    return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
  };
}

beforeEach(() => {
  getUserPreferences.mockClear();
  setUserPreferences.mockReset();
  setUserPreferences.mockImplementation(async () => {});
});

describe('useUserPreferences', () => {
  it('never calls the service while disabled', async () => {
    const { result } = renderHook(() => useUserPreferences('viewer-1', false), { wrapper: wrapperOf(makeClient()) });
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(getUserPreferences).not.toHaveBeenCalled();
    expect(result.current.data).toBeUndefined();
  });

  it('never calls the service without a signed-in user', async () => {
    renderHook(() => useUserPreferences(undefined, true), { wrapper: wrapperOf(makeClient()) });
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(getUserPreferences).not.toHaveBeenCalled();
  });

  it('reads the document of the uid it is given once enabled', async () => {
    const { result } = renderHook(() => useUserPreferences('viewer-1', true), { wrapper: wrapperOf(makeClient()) });
    await waitFor(() => expect(result.current.data).toEqual({ colorTheme: 'default' }));
    expect(getUserPreferences).toHaveBeenCalledWith('viewer-1');
  });
});

describe('useHidePrimiPassi', () => {
  it('writes { primiPassiHidden: true } for the user and sets the cache only after the write resolves', async () => {
    const client = makeClient();
    const key = queryKeys.userPreferences.byUser('viewer-1');
    client.setQueryData(key, { colorTheme: 'default' });
    let release: () => void = () => {};
    setUserPreferences.mockImplementation(() => new Promise<void>((resolve) => { release = resolve; }));

    const { result } = renderHook(() => useHidePrimiPassi('viewer-1'), { wrapper: wrapperOf(client) });
    let done: Promise<void> = Promise.resolve();
    act(() => {
      done = result.current.mutateAsync();
    });
    await waitFor(() => expect(setUserPreferences).toHaveBeenCalledWith('viewer-1', { primiPassiHidden: true }));
    // The write is still in flight: the cache has not moved.
    expect(client.getQueryData(key)).toEqual({ colorTheme: 'default' });

    await act(async () => {
      release();
      await done;
    });
    expect(client.getQueryData(key)).toEqual({ colorTheme: 'default', primiPassiHidden: true });
  });

  it('leaves the cache as it was when the write is rejected', async () => {
    const client = makeClient();
    const key = queryKeys.userPreferences.byUser('viewer-1');
    client.setQueryData(key, {});
    setUserPreferences.mockRejectedValueOnce(new Error('permission-denied'));

    const { result } = renderHook(() => useHidePrimiPassi('viewer-1'), { wrapper: wrapperOf(client) });
    await act(async () => {
      await expect(result.current.mutateAsync()).rejects.toThrow('permission-denied');
    });
    expect(client.getQueryData(key)).toEqual({});
  });
});
