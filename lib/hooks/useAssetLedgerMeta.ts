'use client';

/**
 * The ledger's meta document as React Query holds it, apart from the trade hooks: the Assistente's
 * register reads need it in their first load without the replay `assetTransactionService` brings.
 * Re-exported by `useAssetTransactions`.
 */

import { useQuery, type QueryClient } from '@tanstack/react-query';
import { queryKeys } from '@/lib/query/queryKeys';
import { getAssetLedgerMeta } from '@/lib/services/assetLedgerMetaService';

/** The per-user ledger metadata doc; `data === null` means migration has not run yet. */
export function useAssetLedgerMeta(ownerId: string | undefined) {
  return useQuery({
    queryKey: queryKeys.assetTransactions.meta(ownerId || ''),
    queryFn: () => getAssetLedgerMeta(ownerId!),
    enabled: !!ownerId,
  });
}

/** The ledger meta as the SERVER holds it now — for a decision a restored `null` must not take. */
export function fetchFreshLedgerMeta(queryClient: QueryClient, ownerId: string) {
  return queryClient.fetchQuery({
    queryKey: queryKeys.assetTransactions.meta(ownerId),
    queryFn: () => getAssetLedgerMeta(ownerId),
    staleTime: 0,
  });
}
