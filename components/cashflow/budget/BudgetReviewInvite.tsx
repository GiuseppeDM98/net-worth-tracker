'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { Tile } from '@/components/ui/tile';
import { AI_CONTROL_ACCENT_CLASS } from '@/lib/constants/aiAccent';
import { cn } from '@/lib/utils';
import { describeBudgetReviewInvite } from '@/lib/utils/budgetNarrative';
import { BUDGET_REVIEW_HREF, isBudgetReviewSnoozed, snoozeBudgetReview } from '@/lib/utils/budgetReviewInvite';

/**
 * The yearly review's invite on Cashflow › Budget: off the tab's axis — the tab reads a month, this
 * tile the closed year, named in its aside (DESIGN.md → The Off-Axis Tile Rule). Mounted only once the
 * configuration is read and `resolveBudgetReviewInvite` gives a year, keyed by owner and year: the lazy
 * initializer reads the browser's «Non ora» once, on the client.
 *
 * «Inizia la revisione» opens the Assistente, which sends the review at once: it asks a model, so it takes the
 * accent on hover and focus only (The AI-Accent Rule); the tile itself is written by code, never generated.
 */
export function BudgetReviewInvite({ ownerId, year }: { ownerId: string; year: number }) {
  const [snoozed, setSnoozed] = useState(() => isBudgetReviewSnoozed(ownerId, year));
  if (snoozed) return null;

  const handleSnooze = () => {
    snoozeBudgetReview(ownerId, year);
    setSnoozed(true);
  };

  return (
    <Tile
      eyebrow="Revisione dei budget"
      aside={`anno ${year}`}
      reading={[{ text: describeBudgetReviewInvite(year) }]}
      ariaLabel="Revisione dei budget"
    >
      <div className="mt-4 flex flex-wrap gap-2">
        <Button asChild className={cn('h-11 border border-transparent desktop:h-9', AI_CONTROL_ACCENT_CLASS)}>
          <Link href={BUDGET_REVIEW_HREF}>Inizia la revisione</Link>
        </Button>
        <Button variant="ghost" className="h-11 desktop:h-9" onClick={handleSnooze}>
          Non ora
        </Button>
      </div>
    </Tile>
  );
}
