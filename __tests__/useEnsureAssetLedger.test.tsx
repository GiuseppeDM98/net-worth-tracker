/**
 * The trade ledger's meta ensured by its hosts (lib/hooks/useEnsureAssetLedger.ts, 2026-12-15): Patrimonio and
 * the first steps' path both run the one-shot migration through it, and the path waits on `settling` before it
 * lets a ledger instrument be created.
 *
 * Mutations that turned it red: the `attemptedRef` guard dropped (the migration called twice for one owner);
 * `settling` kept true after a rejected migration; `canMigrate` ignored (the demo migrated).
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';

const metaByOwner = new Map<string, object | null>();
const getAssetLedgerMeta = vi.fn(async (ownerId: string) => metaByOwner.get(ownerId) ?? null);
vi.mock('@/lib/services/assetLedgerMetaService', () => ({ getAssetLedgerMeta: (ownerId: string) => getAssetLedgerMeta(ownerId) }));

const migrateAssetLedger = vi.fn(async (ownerId: string) => {
  metaByOwner.set(ownerId, { userId: ownerId });
});
vi.mock('@/lib/services/assetTransactionService', () => ({ migrateAssetLedger: (ownerId: string) => migrateAssetLedger(ownerId) }));

import { useEnsureAssetLedger } from '@/lib/hooks/useEnsureAssetLedger';

function makeWrapper() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return function Wrapper({ children }: { children: ReactNode }) {
    return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
  };
}

beforeEach(() => {
  metaByOwner.clear();
  getAssetLedgerMeta.mockClear();
  migrateAssetLedger.mockClear();
  vi.spyOn(console, 'error').mockImplementation(() => {});
});

describe('useEnsureAssetLedger', () => {
  it('migrates once for an owner without a meta, settling until the reread finds it', async () => {
    const { result, rerender } = renderHook(({ owner }) => useEnsureAssetLedger(owner), { wrapper: makeWrapper(), initialProps: { owner: 'owner-a' } });
    expect(result.current.settling).toBe(true);
    await waitFor(() => expect(result.current.ledgerMeta).toEqual({ userId: 'owner-a' }));
    expect(result.current.settling).toBe(false);
    rerender({ owner: 'owner-a' });
    expect(migrateAssetLedger).toHaveBeenCalledTimes(1);
    expect(migrateAssetLedger).toHaveBeenCalledWith('owner-a');
  });

  it('calls the migration once per owner, even when the effect runs again while the meta still answers null', async () => {
    // The meta stays null after the migration and a dependency of the effect moves (the host's write
    // permission read late, off then on again): only the guard keeps the second run from migrating twice.
    migrateAssetLedger.mockImplementationOnce(async () => {});
    const { result, rerender } = renderHook(({ canMigrate }) => useEnsureAssetLedger('owner-a', canMigrate), {
      wrapper: makeWrapper(),
      initialProps: { canMigrate: true },
    });
    await waitFor(() => expect(migrateAssetLedger).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(getAssetLedgerMeta).toHaveBeenCalledTimes(2));
    rerender({ canMigrate: false });
    rerender({ canMigrate: true });
    expect(result.current.ledgerMeta).toBeNull();
    expect(migrateAssetLedger).toHaveBeenCalledTimes(1);
  });

  it('never migrates an owner who has a meta', async () => {
    metaByOwner.set('owner-a', { userId: 'owner-a' });
    const { result } = renderHook(() => useEnsureAssetLedger('owner-a'), { wrapper: makeWrapper() });
    await waitFor(() => expect(result.current.ledgerMeta).toEqual({ userId: 'owner-a' }));
    expect(result.current.settling).toBe(false);
    expect(migrateAssetLedger).not.toHaveBeenCalled();
  });

  it('stops settling when the migration fails, so the host degrades to the classic create', async () => {
    migrateAssetLedger.mockRejectedValueOnce(new Error('permission-denied'));
    const { result } = renderHook(() => useEnsureAssetLedger('owner-a'), { wrapper: makeWrapper() });
    await waitFor(() => expect(migrateAssetLedger).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(result.current.settling).toBe(false));
    expect(result.current.ledgerMeta).toBeNull();
  });

  it('re-arms for a second owner', async () => {
    const { result, rerender } = renderHook(({ owner }) => useEnsureAssetLedger(owner), { wrapper: makeWrapper(), initialProps: { owner: 'owner-a' } });
    await waitFor(() => expect(result.current.ledgerMeta).toEqual({ userId: 'owner-a' }));
    rerender({ owner: 'owner-b' });
    await waitFor(() => expect(result.current.ledgerMeta).toEqual({ userId: 'owner-b' }));
    expect(migrateAssetLedger.mock.calls.map(([owner]) => owner)).toEqual(['owner-a', 'owner-b']);
  });

  it('reads the meta and never migrates when the host cannot write (the demo)', async () => {
    const { result } = renderHook(() => useEnsureAssetLedger('demo-owner', false), { wrapper: makeWrapper() });
    await waitFor(() => expect(getAssetLedgerMeta).toHaveBeenCalledWith('demo-owner'));
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.settling).toBe(false);
    expect(migrateAssetLedger).not.toHaveBeenCalled();
  });

  it('reads nothing and settles nothing without an owner', () => {
    const { result } = renderHook(() => useEnsureAssetLedger(undefined), { wrapper: makeWrapper() });
    expect(result.current.settling).toBe(false);
    expect(getAssetLedgerMeta).not.toHaveBeenCalled();
  });
});
