'use client';

/**
 * «Dettaglio», below the grid behind a disclosure, closed by default: the verdict and the five tiles
 * already answer the page's question; this is the reference material. Only the trigger is here: the
 * four tiles are `StoricoDettaglioBody`, on demand with their plots (preloaded while the page is idle).
 */

import { useState } from 'react';
import { ChevronDown } from 'lucide-react';
import type { StoricoDettaglioProps } from '@/components/history/StoricoDettaglioBody';
import { LazyStoricoDettaglioBody } from '@/components/history/lazyHistoryPlots';
import { cn } from '@/lib/utils';
import type { TileSkeletonCell } from '@/lib/utils/tileGridSkeleton';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { useOpenedOnce } from '@/components/ui/lazy-component';
import { TILE_EYEBROW_CLASS } from '@/components/ui/tile';
import { TileGridSkeleton } from '@/components/ui/tile-grid-skeleton';

/** The body's own grid, for the wait of its code. */
const SKELETON_CELLS: TileSkeletonCell[] = [{ span: 6 }, { span: 6 }, { span: 7 }, { span: 5 }];

export function StoricoDettaglio(props: StoricoDettaglioProps) {
  const [open, setOpen] = useState(false);
  const opened = useOpenedOnce(open);
  return (
    <Collapsible open={open} onOpenChange={setOpen}>
      {/* No `aria-label`: the name is the visible text, contents included — a label of one word hid from a
          screen reader the list a sighted reader uses to decide whether to open it (WCAG 2.5.3). */}
      <CollapsibleTrigger className="flex min-h-11 w-full items-center justify-between gap-3 rounded-sm border-t border-border/40 py-3 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
        <span className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
          <span className={TILE_EYEBROW_CLASS}>Dettaglio</span>
          {/* A flex item drops a leading space on screen, but the accessible name keeps it: without it a screen reader said «DettaglioVariazione». */}
          <span className="sr-only">: </span>
          <span className="text-[13px] text-muted-foreground">Variazione anno su anno · Risparmio e mercato per mese · Lavoro e investimenti · Note</span>
        </span>
        <ChevronDown className={cn('h-4 w-4 shrink-0 text-muted-foreground transition-transform', open && 'rotate-180')} aria-hidden="true" />
      </CollapsibleTrigger>
      <CollapsibleContent className="pt-1">
        {opened && <LazyStoricoDettaglioBody fallback={<TileGridSkeleton verdict={false} cells={SKELETON_CELLS} />} {...props} />}
      </CollapsibleContent>
    </Collapsible>
  );
}
