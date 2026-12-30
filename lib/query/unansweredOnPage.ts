import type { QueryClient } from '@tanstack/react-query';
import { unansweredSince } from '@/lib/query/unansweredRereads';

/** The oldest list on the page whose last reread got no answer, and whether any of them is being read again. */
export interface UnansweredOnPage {
  since: number;
  isFetching: boolean;
}

/**
 * Every read a mounted component is drawing from, not only the ones a page names to its header: a tab opened later, or a
 * list read by one tile, kept its old rows with nothing said (2026-12-30). As a string, so that
 * `useSyncExternalStore` can compare two readings.
 */
export function readUnansweredOnPage(client: QueryClient): string {
  let since = Infinity;
  let isFetching = false;
  for (const { state } of client.getQueryCache().findAll({ type: 'active' })) {
    // Offline a read waits, and its list goes on being drawn: nobody has marked it.
    const at = unansweredSince(state.data) ?? (state.fetchStatus === 'paused' && state.data !== undefined ? state.dataUpdatedAt : undefined);
    if (at === undefined) continue;
    since = Math.min(since, at);
    isFetching ||= state.fetchStatus === 'fetching';
  }
  return since === Infinity ? '' : `${since} ${isFetching}`;
}

export function parseUnansweredOnPage(reading: string): UnansweredOnPage | null {
  if (!reading) return null;
  const [since, isFetching] = reading.split(' ');
  return { since: Number(since), isFetching: isFetching === 'true' };
}
