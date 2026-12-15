/**
 * Whether the Panoramica shows «Primi passi» (lib/hooks/usePrimiPassiTile.ts, 2026-12): the owner's steps from
 * the payload's flags, the viewer's own choice from their preferences document, read only while the tile could
 * show. The preferences service is mocked (`vi.mock` covers the hook's `import()` too).
 *
 * Mutations that turned it red, one at a time: an unread document read as «not hidden» (`hidden` false while
 * loading → the tile showed before the read); `firstRun` derived from «nothing recorded»
 * (`passi.nothingRecorded`: an instrument created and never bought left the first-run screen); `hide()` resolving true on a rejection;
 * the preferences read enabled always (the complete account, the three snapshots and the demo called the service).
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import type { PrimiPassiFlags } from '@/lib/utils/primiPassi';

const getUserPreferences = vi.fn<(userId: string) => Promise<Record<string, unknown>>>(async () => ({}));
const setUserPreferences = vi.fn<(userId: string, prefs: Record<string, unknown>) => Promise<void>>(async () => {});
vi.mock('@/lib/services/userPreferencesService', () => ({
  getUserPreferences: (userId: string) => getUserPreferences(userId),
  setUserPreferences: (userId: string, prefs: Record<string, unknown>) => setUserPreferences(userId, prefs),
}));

import { usePrimiPassiTile } from '@/lib/hooks/usePrimiPassiTile';

const UNTOUCHED: PrimiPassiFlags = { assetDocCount: 0, instrumentDocCount: 0, instrumentHeldCount: 0, snapshotCount: 0, hasExpenses: false };
const CREATED_NOT_BOUGHT: PrimiPassiFlags = { ...UNTOUCHED, assetDocCount: 1, instrumentDocCount: 1 };
const ONE_HELD: PrimiPassiFlags = { ...UNTOUCHED, assetDocCount: 1, instrumentDocCount: 1, instrumentHeldCount: 1 };
const COMPLETE: PrimiPassiFlags = { assetDocCount: 1, instrumentDocCount: 1, instrumentHeldCount: 1, snapshotCount: 1, hasExpenses: true };
const THREE_SNAPSHOTS: PrimiPassiFlags = { ...ONE_HELD, snapshotCount: 3 };

function render(flags: PrimiPassiFlags | null, isDemo = false, viewerId = 'viewer-1') {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;
  return renderHook(() => usePrimiPassiTile(flags, viewerId, isDemo), { wrapper });
}

const tick = () => new Promise((resolve) => setTimeout(resolve, 20));

beforeEach(() => {
  getUserPreferences.mockReset();
  getUserPreferences.mockImplementation(async () => ({}));
  setUserPreferences.mockReset();
  setUserPreferences.mockImplementation(async () => {});
});

describe('usePrimiPassiTile — when the tile shows', () => {
  it('shows the first-run screen for an untouched account whose viewer has no choice stored', async () => {
    const { result } = render(UNTOUCHED);
    await waitFor(() => expect(result.current.show).toBe(true));
    expect(result.current.firstRun).toBe(true);
    expect(getUserPreferences).toHaveBeenCalledWith('viewer-1');
  });

  it('keeps the first-run screen for an instrument created and never bought, nothing else', async () => {
    const { result } = render(CREATED_NOT_BOUGHT);
    await waitFor(() => expect(result.current.show).toBe(true));
    expect(result.current.firstRun).toBe(true);
  });

  it('shows the tile without the first-run screen once one instrument is held', async () => {
    const { result } = render(ONE_HELD);
    await waitFor(() => expect(result.current.show).toBe(true));
    expect(result.current.firstRun).toBe(false);
  });

  it('hides the tile at three monthly snapshots, without reading the preferences', async () => {
    const { result } = render(THREE_SNAPSHOTS);
    await tick();
    expect(result.current.show).toBe(false);
    expect(getUserPreferences).not.toHaveBeenCalled();
  });

  it('hides the tile while the preferences are still being read', async () => {
    getUserPreferences.mockImplementation(() => new Promise(() => {}));
    const { result } = render(UNTOUCHED);
    await waitFor(() => expect(getUserPreferences).toHaveBeenCalled());
    expect(result.current.show).toBe(false);
    expect(result.current.firstRun).toBe(false);
  });

  it('hides the tile when the viewer hid it', async () => {
    getUserPreferences.mockImplementation(async () => ({ primiPassiHidden: true }));
    const { result } = render(UNTOUCHED);
    await waitFor(() => expect(getUserPreferences).toHaveBeenCalled());
    await tick();
    expect(result.current.show).toBe(false);
  });

  it('never shows in the demo, without reading the preferences', async () => {
    const { result } = render(UNTOUCHED, true);
    await tick();
    expect(result.current.show).toBe(false);
    expect(getUserPreferences).not.toHaveBeenCalled();
  });

  it('never reads the preferences of a complete account (every step done)', async () => {
    const { result } = render(COMPLETE);
    await tick();
    expect(result.current.show).toBe(false);
    expect(getUserPreferences).not.toHaveBeenCalled();
  });
});

describe('usePrimiPassiTile — «Nascondi»', () => {
  it('writes on the viewer\'s uid, resolves true and the tile leaves', async () => {
    const { result } = render(ONE_HELD, false, 'co-owner-7');
    await waitFor(() => expect(result.current.show).toBe(true));
    let stored: boolean | undefined;
    await act(async () => {
      stored = await result.current.hide();
    });
    expect(stored).toBe(true);
    expect(setUserPreferences).toHaveBeenCalledWith('co-owner-7', { primiPassiHidden: true });
    await waitFor(() => expect(result.current.show).toBe(false));
  });

  it('resolves false on a rejected write and the tile stays', async () => {
    setUserPreferences.mockRejectedValueOnce(new Error('permission-denied'));
    const { result } = render(ONE_HELD);
    await waitFor(() => expect(result.current.show).toBe(true));
    let stored: boolean | undefined;
    await act(async () => {
      stored = await result.current.hide();
    });
    expect(stored).toBe(false);
    await tick();
    expect(result.current.show).toBe(true);
  });
});
