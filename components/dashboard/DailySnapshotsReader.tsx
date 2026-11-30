'use client';

/**
 * The daily archive's read, as a component without UI in a chunk of its own (2026-11-30): it runs
 * `useDailySnapshots` and hands each answer to `lib/hooks/useDeferredDailySnapshots.ts`, which the
 * pages read. Loaded only when a page asks for the days, so React Query's `useQueries` and the
 * archive's service stay out of their first load.
 */

import { useEffect } from 'react';
import { useDailySnapshots } from '@/lib/hooks/useDailySnapshots';
import { publishDailySnapshots } from '@/lib/hooks/useDeferredDailySnapshots';

export function DailySnapshotsReader({ readKey, ownerId, days }: { readKey: string; ownerId: string; days: number }) {
  const result = useDailySnapshots(ownerId, days);
  // Publishing to a store outside React is what an effect is for; a repeated answer notifies no one.
  useEffect(() => {
    publishDailySnapshots(readKey, result);
  }, [readKey, result]);
  return null;
}
