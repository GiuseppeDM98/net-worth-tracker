'use client';

/**
 * «Crea snapshot» as a React Query mutation, apart from lib/hooks/useSnapshots.ts: the Panoramica creates
 * a snapshot through an API route and reads none, and the read's service would put the Firestore SDK on
 * its first load (__tests__/firestoreOffTheRoot.test.ts).
 */

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { queryKeys } from '@/lib/query/queryKeys';
import { authenticatedFetch } from '@/lib/utils/authFetch';

interface CreateSnapshotParams {
  userId: string;
  year?: number;
  month?: number;
}

interface CreateSnapshotResponse {
  success: boolean;
  message: string;
  snapshotId: string | null;
  data?: {
    year: number;
    month: number;
    totalNetWorth: number;
    liquidNetWorth: number;
    assetsCount: number;
    dailyWritten: boolean;
  };
  error?: string;
}

/**
 * Create a new snapshot with automatic cache invalidation
 *
 * After successful snapshot creation, invalidates four queries to trigger refetch and show
 * updated data in the UI.
 *
 * Cache invalidation rationale:
 * - Snapshots: New snapshot must appear in historical data
 * - Assets: Snapshot creation updates asset prices, Overview page shows asset-based values
 * - Dashboard overview: the payload counts the snapshots (`flags.snapshotCount`) and flags the month's
 *   snapshot (`flags.currentMonthSnapshotExists`)
 * - Daily snapshots: the same POST files today's row of the daily archive
 *
 * @param userId - User ID
 * @returns React Query mutation with mutate function and status
 */
export function useCreateSnapshot(userId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (params: Omit<CreateSnapshotParams, 'userId'> = {}) => {
      const response = await authenticatedFetch('/api/portfolio/snapshot', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          userId,
          ...params,
        }),
      });

      const result: CreateSnapshotResponse = await response.json();

      if (!result.success) {
        throw new Error(result.error || 'Failed to create snapshot');
      }

      return result;
    },
    onSuccess: () => {
      // Invalidate snapshots query to trigger automatic refetch
      queryClient.invalidateQueries({
        queryKey: queryKeys.snapshots.all(userId),
      });

      // CRITICAL: Also invalidate assets cache since snapshot creation updates asset prices
      // The Overview page displays values calculated from assets, not snapshots
      queryClient.invalidateQueries({
        queryKey: queryKeys.assets.all(userId),
      });

      queryClient.invalidateQueries({
        queryKey: queryKeys.dashboard.overview(userId),
      });

      // The same POST files today's row of the daily archive: the prefix of every month key, so
      // the daily readers read today again.
      queryClient.invalidateQueries({
        queryKey: queryKeys.dailySnapshots.all(userId),
      });
    },
  });
}
