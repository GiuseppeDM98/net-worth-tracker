'use client';

/**
 * React Query hooks for the dedicated `pensionContributions` collection.
 *
 * Every id passed in is the OWNER's (`ownerId` from `useActiveAccount`), never the viewer's: a
 * delegated member records contributions on the shared account's data. The query key varies with the
 * optional `assetId`, so the per-fund and all-funds lists cache independently.
 *
 * The writes are `usePensionContributionMutations.ts` (2026-12-04): Storico, Andamento and Rendimenti
 * read this list and never write it.
 */

import { queryOptions, useQuery } from '@tanstack/react-query';
import { queryKeys } from '@/lib/query/queryKeys';
import { keepHeldList } from '@/lib/query/keepHeldList';
import { getPensionContributions } from '@/lib/services/pensionContributionReads';

/**
 * List an owner's pension contributions, newest first, optionally scoped to one fund.
 *
 * For a lazily-opened dialog pass `{ enabled: isOpen }` so the query fires only when it is visible.
 */
export function usePensionContributions(
  ownerId: string | undefined,
  assetId?: string,
  options?: { enabled?: boolean }
) {
  return useQuery({
    ...pensionContributionsQueryOptions(ownerId || '', assetId),
    enabled: !!ownerId && (options?.enabled ?? true),
  });
}

/** The contributions query as options, for an imperative `queryClient.fetchQuery` on the hook's own cache. */
export function pensionContributionsQueryOptions(ownerId: string, assetId?: string) {
  return queryOptions({
    queryKey: assetId
      ? queryKeys.pensionContributions.byAsset(ownerId, assetId)
      : queryKeys.pensionContributions.all(ownerId),
    queryFn: (context) => keepHeldList(context, () => getPensionContributions(ownerId, assetId)),
  });
}
