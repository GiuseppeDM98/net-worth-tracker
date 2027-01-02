'use client';

import { cn } from '@/lib/utils';
import { selectResourceBar } from '@/lib/utils/costumePiece';
import { formatStripFigure } from '@/lib/utils/verdictStrip';
import type { CostumePieceProps } from '@/lib/constants/themeCostume';
import { NarrativeSegments } from '@/components/ui/narrative-text';
import { TILE_EYEBROW_CLASS } from '@/lib/constants/tileEyebrow';

/**
 * Orbita's piece (DESIGN.md → The Costume Rule): four figures under the Panoramica's header. It opens nothing and
 * adds no figure the tiles do not print. `CostumePieceSlot` decides where it is drawn, and how tall it is.
 */
export function ResourceBar({ overview, words }: CostumePieceProps) {
  const figures = selectResourceBar(overview, words);
  return (
    <dl aria-label="Quadro rapido" className="flex h-full gap-px border border-border bg-border">
      {figures.map((figure) => {
        const segment = formatStripFigure({ ...figure, opens: '' });
        return (
          <div key={figure.label} className="min-w-0 flex-1 bg-card px-3.5 py-2.5">
            <dt className={cn(TILE_EYEBROW_CLASS, 'costume-resource-label text-muted-foreground')}>{figure.label}</dt>
            <dd className="mt-1 text-[18px] leading-none">
              {segment ? <NarrativeSegments segments={[segment]} /> : <span className="text-[12px] text-muted-foreground">{figure.reason}</span>}
            </dd>
          </div>
        );
      })}
    </dl>
  );
}
