'use client';

/**
 * The monthly snapshots, read through React Query. Their creation and the caches it invalidates are in
 * lib/hooks/useCreateSnapshot.ts, re-exported here for the pages that load Firestore anyway; the
 * Panoramica, which must not, imports that module.
 */

import { queryOptions, useQuery } from '@tanstack/react-query';
import { queryKeys } from '@/lib/query/queryKeys';
import { keepHeldList } from '@/lib/query/keepHeldList';
import { getUserSnapshots } from '@/lib/services/snapshotService';

export { useCreateSnapshot } from '@/lib/hooks/useCreateSnapshot';

/**
 * Fetch all snapshots for a user with React Query caching
 *
 * Query only runs when userId is defined (enabled: !!userId) to prevent
 * unnecessary API calls before authentication completes.
 *
 * @param userId - User ID (undefined before auth completes)
 * @returns React Query result with snapshots data, loading state, and error
 */
export function useSnapshots(userId: string | undefined) {
  return useQuery({
    ...snapshotsQueryOptions(userId || ''),
    enabled: !!userId, // Only run if userId exists (prevents query before auth)
  });
}

/** The snapshots query as options, for an imperative `queryClient.fetchQuery` on the hook's own cache. */
export function snapshotsQueryOptions(userId: string) {
  return queryOptions({
    queryKey: queryKeys.snapshots.all(userId),
    queryFn: (context) => keepHeldList(context, (options) => getUserSnapshots(userId, options)),
  });
}
