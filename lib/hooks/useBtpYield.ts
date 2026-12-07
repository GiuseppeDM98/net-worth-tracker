'use client';

import { queryOptions, useQuery } from '@tanstack/react-query';
import { queryKeys } from '@/lib/query/queryKeys';
import { fetchBtpYieldSeries } from '@/lib/services/btpYieldReads';
import type { RiskFreeMonth } from '@/lib/utils/riskFreeRate';

/** The series changes once a month and the cron stores it once a day: an hour is plenty. */
const BTP_YIELD_STALE_MS = 60 * 60 * 1000;

/** The BTP series as options — also the imperative read of Rendimenti's refresh. */
export function btpYieldQueryOptions(ownerId: string) {
  return queryOptions<RiskFreeMonth[]>({
    queryKey: queryKeys.riskFree.btpYield(ownerId),
    queryFn: fetchBtpYieldSeries,
    staleTime: BTP_YIELD_STALE_MS,
    // One retry, not three: the reader falls back to the fixed rate, and a page should not wait
    // seconds of backoff for it.
    retry: 1,
  });
}

/**
 * The monthly yield of the ten-year BTP (lib/utils/riskFreeRate.ts), read by Rendimenti and by
 * Impostazioni › Allocazione.
 *
 * @param ownerId - Whose page reads it: the key carries it so the series is persisted with that
 *   account's figures (lib/query/queryKeys.ts)
 * @param enabled - False where the account measures against a fixed value and shows no BTP
 */
export function useBtpYield(ownerId: string | undefined, enabled = true) {
  return useQuery({ ...btpYieldQueryOptions(ownerId ?? ''), enabled: !!ownerId && enabled });
}
