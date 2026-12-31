/** The store the shell's links wait on (lib/utils/shellPrefetch.ts). */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  isShellPrefetchReady,
  markShellPrefetchReady,
  resetShellPrefetchForTests,
  subscribeShellPrefetch,
} from '@/lib/utils/shellPrefetch';

describe('the shell prefetch store', () => {
  beforeEach(() => resetShellPrefetchForTests());

  it('should notify each listener once, however often the shell is marked ready', () => {
    const first = vi.fn();
    const second = vi.fn();
    subscribeShellPrefetch(first);
    subscribeShellPrefetch(second);

    markShellPrefetchReady();
    markShellPrefetchReady();

    expect(isShellPrefetchReady()).toBe(true);
    expect(first).toHaveBeenCalledTimes(1);
    expect(second).toHaveBeenCalledTimes(1);
  });

  it('should not call a listener that has unsubscribed', () => {
    const listener = vi.fn();
    subscribeShellPrefetch(listener)();

    markShellPrefetchReady();

    expect(listener).not.toHaveBeenCalled();
  });

  it('should go back to not ready on the reset the tests use', () => {
    markShellPrefetchReady();
    resetShellPrefetchForTests();

    expect(isShellPrefetchReady()).toBe(false);
  });
});
