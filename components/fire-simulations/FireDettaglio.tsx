'use client';

/**
 * «Dettaglio», below the grid behind a disclosure: the reference material of the calculator at
 * the tile's cadence — the historical runway (6) beside the cashflow-versus-passive-income
 * history (6), and the explainer (12). Closed by default: the verdict and the four tiles already
 * answer «quando?»; these are the history behind the number, and the method. (The year-by-year
 * table of the projection was dropped on the owner's request, 2026-08-25: the Scenari chart and
 * the Scenari tile already say what it listed.)
 *
 * Nothing is fetched here: the two charts read the `fireData` the tab holds, so opening it costs
 * no round trip and no figure can disagree with the grid. That history is the ONE thing on the tab
 * that needs the spending behind every snapshot, so it lands after the grid (`loading`, since
 * 2026-09-30): until then the content is a skeleton, never the «no history» readings — a wait is
 * not an absence. The three tiles are `FireDettaglioBody`, on demand with their plots (2026-12).
 */

import { useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { FireDettaglioBodyProps } from '@/components/fire-simulations/FireDettaglioBody';
import { LazyFireDettaglioBody } from '@/components/fire-simulations/lazyFirePlots';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { useOpenedOnce } from '@/components/ui/lazy-component';
import { TILE_EYEBROW_CLASS } from '@/components/ui/tile';
import { TileGridSkeleton } from '@/components/ui/tile-grid-skeleton';
import type { TileSkeletonCell } from '@/lib/utils/tileGridSkeleton';

interface FireDettaglioProps extends FireDettaglioBodyProps {
  /** `describeDettaglio(...)`. */
  description: string;
  /** The history (snapshots, the older expenses) is still being read: the content waits. */
  loading: boolean;
}

/** The content's own grid — runway (6), cashflow history (6), explainer (12) — for its wait. */
const SKELETON_CELLS: TileSkeletonCell[] = [
  { span: 6, lines: 6 },
  { span: 6, lines: 6 },
  { span: 12, lines: 4 },
];

export function FireDettaglio({ description, loading, ...body }: FireDettaglioProps) {
  const [open, setOpen] = useState(false);
  const opened = useOpenedOnce(open);

  // The same trigger in both returns below: it keeps its place, and its focus, when the history lands.
  const trigger = (
    <CollapsibleTrigger className="flex min-h-11 w-full items-center justify-between gap-3 border-t border-border/40 py-3 text-left">
      <span className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <span className={TILE_EYEBROW_CLASS}>Dettaglio</span>
        <span className="text-[13px] text-muted-foreground">{description}</span>
      </span>
      <ChevronDown className={cn('h-4 w-4 shrink-0 text-muted-foreground transition-transform', open && 'rotate-180')} aria-hidden="true" />
    </CollapsibleTrigger>
  );

  if (loading) {
    return (
      <Collapsible open={open} onOpenChange={setOpen}>
        {trigger}
        <CollapsibleContent className="pt-1">
          <TileGridSkeleton verdict={false} cells={SKELETON_CELLS} />
        </CollapsibleContent>
      </Collapsible>
    );
  }

  return (
    <Collapsible open={open} onOpenChange={setOpen}>
      {trigger}

      <CollapsibleContent className="pt-1">
        {opened && <LazyFireDettaglioBody fallback={<TileGridSkeleton verdict={false} cells={SKELETON_CELLS} />} {...body} />}
      </CollapsibleContent>
    </Collapsible>
  );
}
