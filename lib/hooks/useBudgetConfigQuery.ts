'use client';

import { useQuery } from '@tanstack/react-query';
import { queryKeys } from '@/lib/query/queryKeys';
import { getBudgetConfig } from '@/lib/services/budgetService';

/**
 * The budget configuration of an owner, `budgets/{ownerId}`; `null` when the owner has none.
 *
 * `staleTime: 0`: the CURRENT document is the point — the Budget tab's form replaces it whole, the yearly
 * review's card re-reads it before it writes. Writers: the tab's autosave (sets this key), the review's card
 * (invalidates it), the server when a review is answered (`reviewedYear` only; no client invalidates this key
 * on that answer as of 2026-12-17, so a reader mounted before it keeps the unmarked copy until its next read).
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
