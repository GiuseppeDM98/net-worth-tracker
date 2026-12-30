'use client';

/**
 * The writes of the `pensionContributions` collection: only Previdenza mounts them.
 *
 * Mutations invalidate: pensionContributions.all + assets.all + dashboard.overview + expenses.all. The
 * usual asset/overview pair grows because a contribution moves the fund's value — and, for a
 * voluntary one, the source account's balance AND its transfer entry in the cashflow feed — so the
 * asset table, the hero total, and the expense list all go stale (same rule as the trade ledger).
 * Demo mode is gated at the UI (button disable), not here.
 */

import { useMutation, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { queryKeys } from '@/lib/query/queryKeys';
import {
  recordPensionContribution,
  updatePensionContribution,
  deletePensionContribution,
  updatePensionFundValue,
  type PensionContributionInput,
} from '@/lib/services/pensionContributionService';
import type { PensionContribution } from '@/types/pension';

/**
 * Invalidate the contribution list, the asset table, the overview hero, and the expense list after a
 * mutation. `expenses.all` joins the triple from P1 here (P2 is the first UI that surfaces this): a
 * voluntary contribution creates a `transfer` Expense, so Cashflow's transaction feed goes
 * stale too if it isn't included.
 */
function invalidatePensionCaches(queryClient: QueryClient, ownerId: string): void {
  // pensionContributions.all is a prefix of byAsset → this also refreshes any open per-fund list.
  queryClient.invalidateQueries({ queryKey: queryKeys.pensionContributions.all(ownerId) });
  queryClient.invalidateQueries({ queryKey: queryKeys.assets.all(ownerId) });
  queryClient.invalidateQueries({ queryKey: queryKeys.dashboard.overview(ownerId) });
  queryClient.invalidateQueries({ queryKey: queryKeys.expenses.all(ownerId) });
}

export function useRecordPensionContribution(ownerId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: PensionContributionInput) => recordPensionContribution(ownerId, input),
    // Settled, not only succeeded: the answer may have been lost, not the contribution.
    onSettled: () => invalidatePensionCaches(queryClient, ownerId),
  });
}

/** Edit a recorded contribution: takes the record on screen too, read again by the service: its effect the edit gives back first. */
export function useEditPensionContribution(ownerId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ before, input }: { before: PensionContribution; input: PensionContributionInput }) => updatePensionContribution(before, input),
    // Settled, not only succeeded: a refusal because the record is gone must take it off the list.
    onSettled: () => invalidatePensionCaches(queryClient, ownerId),
  });
}

/**
 * Delete a contribution and reverse its value/transfer effect.
 *
 * Takes the record on screen; the service reads it again and gives back what it holds now.
 */
export function useDeletePensionContribution(ownerId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (contribution: PensionContribution) => deletePensionContribution(contribution),
    onSettled: () => invalidatePensionCaches(queryClient, ownerId),
  });
}

/**
 * Overwrite a fund's value from the statement («Aggiorna valore»). Not a contribution: only the
 * asset changes, so the asset table and the overview hero go stale — the same caches as a
 * contribution minus nothing, because one invalidation set is easier to keep right than two.
 */
export function useUpdatePensionFundValue(ownerId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ assetId, value }: { assetId: string; value: number }) => updatePensionFundValue(assetId, value),
    onSuccess: () => invalidatePensionCaches(queryClient, ownerId),
  });
}
