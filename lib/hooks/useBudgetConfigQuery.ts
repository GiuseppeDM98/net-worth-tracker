'use client';

import { useQuery } from '@tanstack/react-query';
import { queryKeys } from '@/lib/query/queryKeys';
import { getBudgetConfig } from '@/lib/services/budgetService';

/**
 * The budget configuration of an owner, `budgets/{ownerId}`; `null` when the owner has none.
 *
 * `staleTime: 0`: the CURRENT document is the point — the Budget tab's form replaces it whole, the yearly
 * review's card re-reads it before it writes. Writers: the tab's autosave (sets this key), the review's card
 * (invalidates it), the server when a review is answered (`reviewedYear` only; the Assistente's streaming hook
 * invalidates this key on a `done` that carries the review's table, so the invites read the mark again).
 */
export function budgetConfigQueryOptions(ownerId: string) {
  return {
    queryKey: queryKeys.budgetConfig.byOwner(ownerId),
    queryFn: () => getBudgetConfig(ownerId),
    staleTime: 0,
  };
}

export function useBudgetConfigQuery(ownerId: string | undefined, enabled = true) {
  return useQuery({ ...budgetConfigQueryOptions(ownerId ?? ''), enabled: !!ownerId && enabled });
}
