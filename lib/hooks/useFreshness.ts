'use client';

/**
 * The page's freshness reading for the header: «Aggiornato alle 18:42, sto rileggendo…» while the
 * figures on screen were restored from the persisted cache and the fresh read is in flight;
 * nothing once it has landed, «…, il server non ha risposto.» when nobody answered it. The decision is `resolveFreshness` (lib/utils/freshness.ts),
 * the words are `describeFreshness` (lib/utils/statesNarrative.ts); this hook only hands them the
 * page's queries and the clock, and `PageHeader` prints the sentence in its one stable
 * `role="status"` node.
 */

import { useCallback, useSyncExternalStore } from 'react';
import { notifyManager, useQueryClient, type UseQueryResult } from '@tanstack/react-query';
import { parseUnansweredOnPage, readUnansweredOnPage } from '@/lib/query/unansweredOnPage';
import { unansweredSince } from '@/lib/query/unansweredRereads';
import { resolveFreshness, type FreshnessSource } from '@/lib/utils/freshness';
import { describeFreshness } from '@/lib/utils/statesNarrative';

/** What a page passes: its `useQuery` results as they are. */
export type FreshnessQuery = Pick<UseQueryResult, 'isFetching' | 'isLoading' | 'dataUpdatedAt'> & Partial<Pick<UseQueryResult, 'data' | 'isPaused'>>;

/** A query with a threshold of its own, or a payload that dates its own content (the overview). */
export interface FreshnessEntry {
  query: FreshnessQuery;
  /** How old this query's figure must be to be called old; the client's global `staleTime` by default. */
  staleAfterMs?: number;
  /**
   * When the payload dates its content (the overview's `freshness.updatedAt`, a materialised
   * summary that can be older than the read that fetched it), as ms since epoch.
   */
  contentUpdatedAt?: number | null;
}

export type FreshnessInput = FreshnessQuery | FreshnessEntry;

/** What `PageHeader` renders: the sentence, or `null` when nothing on screen is old. */
export interface PageFreshness {
  sentence: string | null;
}

export function freshnessSourceOf(input: FreshnessInput): FreshnessSource {
  const entry: FreshnessEntry = 'query' in input ? input : { query: input };
  return {
    isFetching: entry.query.isFetching,
    isLoading: entry.query.isLoading,
    isPaused: entry.query.isPaused,
    dataUpdatedAt: entry.query.dataUpdatedAt,
    contentUpdatedAt: entry.contentUpdatedAt,
    staleAfterMs: entry.staleAfterMs,
    unansweredSince: unansweredSince(entry.query.data),
  };
}

/**
 * When this document started: a figure read before it came out of the persisted cache. `0` on the
 * server (no `performance`), where nothing is fetching anyway.
 */
function pageOpenedAt(): number {
  return typeof performance !== 'undefined' ? performance.timeOrigin : 0;
}

/**
 * The freshness reading over the queries a page paints: the ones it names, and any other mounted read whose last
 * reread nobody answered (`readUnansweredOnPage`).
 *
 * The clock is read on every render on purpose: the sentence can change only when a query's fetch
 * state changes, and that is a render — the same sentence again costs nothing.
 */
export function useFreshness(inputs: readonly FreshnessInput[]): PageFreshness {
  const client = useQueryClient();
  const subscribe = useCallback((onChange: () => void) => client.getQueryCache().subscribe(notifyManager.batchCalls(onChange)), [client]);
  const elsewhere = parseUnansweredOnPage(useSyncExternalStore(subscribe, () => readUnansweredOnPage(client), () => ''));
  const sources = inputs.map(freshnessSourceOf);
  if (elsewhere) sources.push({ isFetching: elsewhere.isFetching, isLoading: false, dataUpdatedAt: elsewhere.since, unansweredSince: elsewhere.since });

  const now = new Date();
  const reading = resolveFreshness(sources, now.getTime(), { openedAt: pageOpenedAt() });
  return { sentence: describeFreshness({ updatedAt: reading.updatedAt, isUnanswered: reading.unanswered, now }) };
}
