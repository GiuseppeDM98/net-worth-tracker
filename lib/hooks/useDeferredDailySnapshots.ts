'use client';

/**
 * The daily archive read from a chunk of its own (2026-11-30): `useDailySnapshots` brings
 * React Query's `useQueries` and the archive's service, ~2,4 KB gz that Panoramica, Patrimonio and
 * Rendimenti would ship on every first load for a read they make only on «3M» or with the «Rischio»
 * row open. A hook cannot be loaded later (the hook order would change), so the read lives in a
 * component without UI, `DailySnapshotsReader`, loaded on demand by `lazyComponent`: it runs
 * `useDailySnapshots` and publishes its result here, keyed by owner and window; the caller reads it
 * back with `useSyncExternalStore` and renders the returned `reader` anywhere in its tree.
 *
 * Without an owner nothing is loaded and nothing is read (`useDailySnapshots`' only gate). Until the chunk and the
 * months arrive `data` is undefined, exactly as `useDailySnapshots` answers while pending.
 */

import { createElement, useSyncExternalStore, type ReactNode } from 'react';
import type { DailySnapshotsResult } from '@/lib/hooks/useDailySnapshots';
import { lazyComponent } from '@/components/ui/lazy-component';

const PENDING: DailySnapshotsResult = { data: undefined, isPending: true, isError: false };

const results = new Map<string, DailySnapshotsResult>();
const listeners = new Set<() => void>();

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/**
 * What tells two answers apart. `useDailySnapshots` composes a new object (and a new array) on every
 * render, so identity would re-publish forever; the window's rows only ever grow at its end or get
 * their last day rewritten, which the count, the two ends and the last write capture.
 */
function fingerprint(result: DailySnapshotsResult): string {
  const data = result.data;
  const last = data?.[data.length - 1];
  return `${result.isPending}|${result.isError}|${data?.length ?? -1}|${data?.[0]?.iso ?? ''}|${last?.iso ?? ''}|${last?.at ?? ''}`;
}

/** Called by the reader with each answer; a repeat of the same answer notifies no one. */
export function publishDailySnapshots(readKey: string, result: DailySnapshotsResult): void {
  const previous = results.get(readKey);
  if (previous && fingerprint(previous) === fingerprint(result)) return;
  results.set(readKey, result);
  listeners.forEach((listener) => listener());
}

const DailySnapshotsReader = lazyComponent<{ readKey: string; ownerId: string; days: number }>(() =>
  import('@/components/dashboard/DailySnapshotsReader').then((module) => module.DailySnapshotsReader),
);

export interface DeferredDailySnapshots {
  result: DailySnapshotsResult;
  /** The reader to render somewhere in the caller's tree; null when nothing is to be read. */
  reader: ReactNode;
}

export function useDeferredDailySnapshots(ownerId: string | undefined, days: number): DeferredDailySnapshots {
  const readKey = ownerId ? `${ownerId}|${Math.max(1, days)}` : '';
  const result = useSyncExternalStore(
    subscribe,
    () => results.get(readKey) ?? PENDING,
    () => PENDING,
  );
  if (!ownerId) return { result: PENDING, reader: null };
  return { result, reader: createElement(DailySnapshotsReader, { key: readKey, readKey, ownerId, days, fallback: null }) };
}
