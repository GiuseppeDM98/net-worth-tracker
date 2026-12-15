'use client';

import Link from 'next/link';
import { Check } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Tile, TILE_FOOTER_ACTION_CLASS, type TileCollapse } from '@/components/ui/tile';
import { OVERVIEW_SECTION_IDS } from '@/lib/utils/overviewSummary';
import type { PrimiPassi } from '@/lib/utils/primiPassi';
import {
  describePrimiPassiAction,
  describePrimiPassiAside,
  describePrimiPassiReading,
  PRIMI_PASSI_EYEBROW,
  PRIMI_PASSI_HIDE,
  PRIMI_PASSI_ROUTE,
  PRIMO_PASSO_LABEL,
  PRIMO_PASSO_STATE_LABEL,
} from '@/lib/utils/primiPassiNarrative';

interface PrimiPassiTileProps {
  passi: PrimiPassi;
  /** The row of the phone composition; absent on the first-run screen and at 1440, where the tile is open. */
  collapse?: TileCollapse;
  onHide(): void;
  /** The choice is being written: «Nascondi» waits. */
  hiding: boolean;
  className?: string;
}

/**
 * «Primi passi» on the Panoramica (doc/guide/primi-passi.md § La tile): the three steps of a new account,
 * what is missing in words, one action that opens the path and «Nascondi». No figure, no chart: the state
 * of each step is written under its name (DESIGN.md → The Status-Is-The-Reading Rule), never carried by a
 * colour alone. Loaded on demand by the page: an account past its first steps never downloads it.
 */
export function PrimiPassiTile({ passi, collapse, onHide, hiding, className }: PrimiPassiTileProps) {
  return (
    <Tile
      // `collapse` and `id` are exclusive in `TileProps`: the row takes the controller's id, the open tile the anchor.
      {...(collapse ? { collapse, asideWhenClosed: describePrimiPassiAside(passi) } : { id: OVERVIEW_SECTION_IDS.primiPassi })}
      eyebrow={PRIMI_PASSI_EYEBROW}
      reading={describePrimiPassiReading(passi)}
      className={className}
    >
      <ol className="mt-3 divide-y divide-border desktop:grid desktop:grid-cols-3 desktop:divide-x desktop:divide-y-0">
        {passi.steps.map((step) => {
          const done = step.state === 'done';
          return (
            <li key={step.id} className="py-2.5 desktop:px-3 desktop:py-1 desktop:first:pl-0">
              <span className="block text-[13px] text-foreground">{PRIMO_PASSO_LABEL[step.id]}</span>
              <span className={cn('mt-0.5 flex items-center gap-1 text-[12px]', done ? 'text-foreground' : 'text-muted-foreground')}>
                {done && <Check className="h-3.5 w-3.5" aria-hidden="true" />}
                {PRIMO_PASSO_STATE_LABEL[step.state]}
              </span>
            </li>
          );
        })}
      </ol>
      <div className="mt-auto flex items-center justify-between gap-3 pt-3">
        <Button asChild size="sm" className="h-11 desktop:h-8">
          <Link href={PRIMI_PASSI_ROUTE}>{describePrimiPassiAction(passi)}</Link>
        </Button>
        <button type="button" className={cn(TILE_FOOTER_ACTION_CLASS, 'text-[11px] disabled:opacity-50')} disabled={hiding} onClick={onHide}>
          {PRIMI_PASSI_HIDE}
        </button>
      </div>
    </Tile>
  );
}
