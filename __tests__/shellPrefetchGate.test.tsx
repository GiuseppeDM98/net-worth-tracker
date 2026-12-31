/**
 * When the shell says the page has its figures (components/layout/ShellPrefetchGate.tsx): signed in,
 * the cache restored and no query fetching for a second, or twenty seconds after the page was let in.
 */
import { act, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ShellPrefetchGate } from '@/components/layout/ShellPrefetchGate';
import { isShellPrefetchReady, resetShellPrefetchForTests } from '@/lib/utils/shellPrefetch';

const state = vi.hoisted(() => ({ loading: false, user: { uid: 'u' } as { uid: string } | null, restoring: false, fetching: 0 }));
vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ user: state.user, loading: state.loading }) }));
vi.mock('@tanstack/react-query', () => ({ useIsRestoring: () => state.restoring, useIsFetching: () => state.fetching }));

const advance = (ms: number) => act(() => vi.advanceTimersByTime(ms));

describe('ShellPrefetchGate', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    resetShellPrefetchForTests();
    Object.assign(state, { loading: false, user: { uid: 'u' }, restoring: false, fetching: 0 });
  });
  afterEach(() => vi.useRealTimers());

  it('should be ready a second after the quiet begins, and not before', () => {
    render(<ShellPrefetchGate />);

    advance(999);
    expect(isShellPrefetchReady()).toBe(false);
    advance(1);
    expect(isShellPrefetchReady()).toBe(true);
  });

  it.each([
    ['Auth loads', { loading: true, user: null }],
    ['nobody is signed in', { user: null }],
    ['the cache is restoring', { restoring: true }],
  ])('should never be ready while %s', (_, held) => {
    Object.assign(state, held);
    render(<ShellPrefetchGate />);

    advance(60_000);

    expect(isShellPrefetchReady()).toBe(false);
  });

  it('should not be ready while a query fetches', () => {
    state.fetching = 1;
    render(<ShellPrefetchGate />);

    advance(5_000);

    expect(isShellPrefetchReady()).toBe(false);
  });

  it('should begin the quiet second again when a query starts fetching', () => {
    const { rerender } = render(<ShellPrefetchGate />);
    advance(600);
    state.fetching = 1;
    rerender(<ShellPrefetchGate />);
    advance(600);
    state.fetching = 0;
    rerender(<ShellPrefetchGate />);

    advance(999);
    expect(isShellPrefetchReady()).toBe(false);
    advance(1);
    expect(isShellPrefetchReady()).toBe(true);
  });

  it('should be ready twenty seconds after the page was let through, when it never falls quiet', () => {
    state.fetching = 1;
    render(<ShellPrefetchGate />);

    advance(19_999);
    expect(isShellPrefetchReady()).toBe(false);
    advance(1);
    expect(isShellPrefetchReady()).toBe(true);
  });

  // Holds the contract, not a line of today: seen red on 2026-12-31 with a reset added to the gate on a new fetch.
  it('should stay ready when a later read starts', () => {
    const { rerender } = render(<ShellPrefetchGate />);
    advance(1_000);
    state.fetching = 2;
    rerender(<ShellPrefetchGate />);

    expect(isShellPrefetchReady()).toBe(true);
  });
});
