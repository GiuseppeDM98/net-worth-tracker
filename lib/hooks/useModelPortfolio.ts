'use client';

/**
 * React Query hooks for the model portfolio (`modelPortfolios/{ownerId}`).
 * `ownerId` is the owner's (`useActiveAccount`), never the viewer's. A write invalidates only
 * `queryKeys.modelPortfolio.byOwner(ownerId)`: nothing here touches assets or the plans.
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { keepHeldList } from '@/lib/query/keepHeldList';
import { queryKeys } from '@/lib/query/queryKeys';
import { getModelPortfolio, saveModelPortfolio } from '@/lib/services/modelPortfolioService';
import type { ModelBasis } from '@/lib/utils/modelPortfolio';
import type { Asset } from '@/types/assets';
import type { ModelPortfolio, ModelPortfolioInput } from '@/types/modelPortfolio';

/**
 * The owner's model portfolio, `null` when none was saved. A copy in hand is kept when nobody answers its reread, like
 * any single document (`keepHeldList`), but for two that are refused, and the read FAILS:
 * - with `readSince` (the guided path, the instant it opened), anything read before it, the SDK's own copy included:
 *   the path writes a plan from these weights, and a restored copy may be a week old. It is read again on every mount;
 * - «no model», whenever it was read: nothing on screen can date it, and «Usa i pesi del piano» would replace a model
 *   saved since. The path keeps the one read since it opened, or its wizard would go in the middle of an answer.
 *
 * A read already in flight for another page is shared, whatever is asked here: the path also looks at the mark of
 * what it is handed (`unansweredSince`, PianoClient).
 */
export function useModelPortfolio(ownerId: string | undefined, { readSince }: { readSince?: number } = {}) {
  return useQuery({
    queryKey: queryKeys.modelPortfolio.byOwner(ownerId || ''),
    queryFn: async (context) => {
      const held = context.client.getQueryState<ModelPortfolio | null>(context.queryKey);
      const oldestKept = readSince ?? (held?.data === null ? Infinity : 0);
      const isHeldKept = held?.data !== undefined && held.dataUpdatedAt >= oldestKept;
      if (isHeldKept || (held?.data === undefined && readSince === undefined)) {
        return keepHeldList(context, (options) => getModelPortfolio(ownerId!, options));
      }
      return getModelPortfolio(ownerId!, { answeredOnly: true });
    },
    enabled: !!ownerId,
    ...(readSince !== undefined ? { refetchOnMount: 'always' as const } : {}),
  });
}

export function useSaveModelPortfolio(ownerId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ input, allAssets, basis }: { input: ModelPortfolioInput; allAssets: Asset[]; basis: ModelBasis }) =>
      saveModelPortfolio(ownerId, input, allAssets, basis),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: queryKeys.modelPortfolio.byOwner(ownerId) }),
  });
}

