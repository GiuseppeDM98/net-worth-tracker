'use client';

import { Button } from '@/components/ui/button';
import { AI_CONTROL_ACCENT_CLASS } from '@/lib/constants/aiAccent';
import { cn } from '@/lib/utils';
import { COSTUME_FRAME_RADIUS_CLASS } from '@/lib/constants/themeCostume';
import { describeBudgetReviewInvite } from '@/lib/utils/budgetNarrative';

/**
 * The yearly review's invite in an empty chat: its button SENDS — the suggestions below only write.
 * A muted block inside the «Conversazione» tile, never `bg-card` (The Conversation-Is-Content Rule); written by
 * code, so no generated surface, but «Inizia la revisione» asks a model and takes the accent on hover and focus
 * only (The AI-Accent Rule).
 */
export function BudgetReviewInviteCard({ year, onStart, disabled }: { year: number; onStart: () => void; disabled?: boolean }) {
  return (
    <div
      role="group"
      aria-label="Revisione dei budget"
      className={cn('mb-3 flex flex-wrap items-center justify-between gap-3 border border-border bg-muted/40 p-3', COSTUME_FRAME_RADIUS_CLASS)}
    >
      <p className="min-w-0 flex-1 basis-56 text-[13px] text-foreground">{describeBudgetReviewInvite(year)}</p>
      <Button className={cn('h-11 border border-transparent desktop:h-9', AI_CONTROL_ACCENT_CLASS)} onClick={onStart} disabled={disabled}>
        Inizia la revisione
      </Button>
    </div>
  );
}
