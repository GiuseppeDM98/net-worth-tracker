'use client';

/**
 * React Query hooks for the asset trade ledger (Registro operazioni asset).
 *
 * Mutations invalidate six keys: assetTransactions.all + assets.all + dashboard.overview +
 * expenses.all + dividendReceipts.all + the dividend tab's stats. The dual asset/overview rule grows
 * here because a trade's optional cash settlement moves a cash asset balance, so both the hero total
 * and the asset table change, a trade's fee is a row the server writes with it (2026-11-12), and a
 * trade rewrites the asset's announced dividends (2026-11-23). Demo mode is gated at the UI (button
 * disable), like every other mutation — not here.
 */

import { queryOptions, useQuery, useMutation, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { dividendStatsQueryKey, queryKeys } from '@/lib/query/queryKeys';
import { keepHeldList } from '@/lib/query/keepHeldList';
import {
  getAssetTransactions,
  createAssetTransaction,
  updateAssetTransaction,
  deleteAssetTransaction,
} from '@/lib/services/assetTransactionService';
import type { AssetTransactionFormData, AssetTransactionUpdateData } from '@/types/assetTransactions';

/**
 * List ledger trades for an owner, optionally scoped to one asset.
 *
 * For a lazily-opened movements dialog pass `{ enabled: isOpen }` so the query fires only when the
 * dialog is open (the exposure/lazy-load precedent).
 */
export function useAssetTransactions(
  ownerId: string | undefined,
  assetId?: string,
  options?: { enabled?: boolean }
) {
  return useQuery({
    ...assetTransactionsQueryOptions(ownerId || '', assetId),
    enabled: !!ownerId && (options?.enabled ?? true),
  });
}

/** The ledger query as options, for an imperative `queryClient.fetchQuery` on the hook's own cache. */
export function assetTransactionsQueryOptions(ownerId: string, assetId?: string) {
  return queryOptions({
    queryKey: assetId
      ? queryKeys.assetTransactions.byAsset(ownerId, assetId)
      : queryKeys.assetTransactions.all(ownerId),
    queryFn: (context) => keepHeldList(context, () => getAssetTransactions(ownerId, assetId)),
  });
}

// The meta hooks live apart (`useAssetLedgerMeta.ts`): the Assistente's first load reads them alone.
export { useAssetLedgerMeta, fetchFreshLedgerMeta } from '@/lib/hooks/useAssetLedgerMeta';

/**
 * Invalidate six keys after a trade mutation: the trade list, the asset table, the expenses, the
 * overview hero, and the two dividend reads — Rendimenti's receipts and the Dividendi tab's one
 * request — because the server rewrites the asset's announced dividends after the trade.
 */
export function invalidateTradeCaches(queryClient: QueryClient, ownerId: string): void {
  // assetTransactions.all is a prefix of byAsset → this also refreshes any open movements list.
  queryClient.invalidateQueries({ queryKey: queryKeys.assetTransactions.all(ownerId) });
  queryClient.invalidateQueries({ queryKey: queryKeys.assets.all(ownerId) });
  // A trade's fee is a cashflow row the server writes with it.
  queryClient.invalidateQueries({ queryKey: queryKeys.expenses.all(ownerId) });
  queryClient.invalidateQueries({ queryKey: queryKeys.dashboard.overview(ownerId) });
  queryClient.invalidateQueries({ queryKey: queryKeys.dividendReceipts.all(ownerId) });
  queryClient.invalidateQueries({ queryKey: dividendStatsQueryKey(ownerId) });
}

export function useCreateAssetTransaction(ownerId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (data: AssetTransactionFormData) => createAssetTransaction(ownerId, data),
    onSuccess: () => invalidateTradeCaches(queryClient, ownerId),
  });
}

/**
 * Edit and delete carry the `updatedAt` of the row the form or the button was drawn from: the server
 * refuses a trade changed (409) or deleted (404) since. A refusal also invalidates, so the list —
 * and a form reopened from it — shows the stored row (2026-11-12).
 */
export function useUpdateAssetTransaction(ownerId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      transactionId,
      updates,
      expectedUpdatedAt,
    }: {
      transactionId: string;
      updates: AssetTransactionUpdateData;
      expectedUpdatedAt: Date;
    }) => updateAssetTransaction(ownerId, transactionId, updates, expectedUpdatedAt),
    onSuccess: () => invalidateTradeCaches(queryClient, ownerId),
    onError: () => invalidateTradeCaches(queryClient, ownerId),
  });
}

export function useDeleteAssetTransaction(ownerId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ transactionId, expectedUpdatedAt }: { transactionId: string; expectedUpdatedAt: Date }) =>
      deleteAssetTransaction(ownerId, transactionId, expectedUpdatedAt),
    onSuccess: () => invalidateTradeCaches(queryClient, ownerId),
    onError: () => invalidateTradeCaches(queryClient, ownerId),
  });
}
