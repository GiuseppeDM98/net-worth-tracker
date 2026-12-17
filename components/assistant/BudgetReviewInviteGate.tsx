'use client';

import { BudgetReviewInviteCard } from '@/components/assistant/BudgetReviewInviteCard';
import { useBudgetConfigQuery } from '@/lib/hooks/useBudgetConfigQuery';
import { resolveBudgetReviewInvite } from '@/lib/utils/budgetReviewInvite';

/**
 * The Assistente's invite with its reading of `budgets/{ownerId}`: the empty chat mounts it only inside the window
 * and outside the demo (the page's `isBudgetReviewReadDue`), and loads its code on demand (2026-12-17) — the read,
 * the gate's inputs and the card's sentence would otherwise weigh on every visit of the page for an invite of two
 * months a year. The query has `staleTime: 0` and is invalidated by a review's `done`, so an empty chat opened
 * after a review reads the mark and shows nothing.
 */
export function BudgetReviewInviteGate({
  ownerId,
  todayIso,
  onStart,
  disabled,
}: {
  ownerId: string;
  todayIso: string;
  onStart: (year: number) => void;
  disabled?: boolean;
}) {
  const { data } = useBudgetConfigQuery(ownerId);
  const invite = resolveBudgetReviewInvite({
    todayIso,
    items: data ? data.items : null,
    reviewedYear: data ? data.reviewedYear : undefined,
    assistantShown: true,
  });
  if (!invite) return null;
  return <BudgetReviewInviteCard year={invite.year} onStart={() => onStart(invite.year)} disabled={disabled} />;
}
