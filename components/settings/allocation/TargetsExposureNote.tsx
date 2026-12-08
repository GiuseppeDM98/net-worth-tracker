'use client';

/**
 * Impostazioni › Allocazione — «Soldi o esposizione» (2026-12-07): the tile that appears only when the
 * targets are typed as MONEY (the classes sum 100) while an instrument pinned on them, held in
 * Patrimonio, carries a composition or a leverage. Its reading states what each class becomes as
 * exposure — the figures are the preview — and «Converti in esposizione» writes them into the form;
 * nothing is saved until «Salva». When the converted targets would not stand (`reading.obstacle`: a sleeve
 * nothing carries, a total «Salva» refuses) the button gives way to the sentence that says where the cure is.
 *
 * Draws nothing in every other case, and while the formula owns Azioni and Obbligazioni (it would
 * overwrite the two classes the conversion moves).
 *
 * A chunk of its own (the page loads it with `lazyComponent`): the conversion reads the targets through
 * the Consulente's proposal module, which the settings route does not otherwise carry.
 */

import { Button } from '@/components/ui/button';
import { Tile, TILE_CELL_CLASS } from '@/components/ui/tile';
import { cn } from '@/lib/utils';
import { composeSliceTargets, type AllocazioneSlice } from '@/lib/utils/settingsDraft';
import { readTargetsAsExposure } from '@/lib/utils/targetsExposure';
import { describeTargetsExposure, describeTargetsExposureObstacle } from '@/lib/utils/targetsExposureNarrative';
import type { Asset, AssetAllocationTarget } from '@/types/assets';

export interface TargetsExposureNoteProps {
  /** The allocation slice as SAVED: the page mounts this only while the tab holds no edit. */
  slice: AllocazioneSlice;
  assets: readonly Asset[];
  /** The same plan as exposure, to put in the form. */
  onConvert: (targets: AssetAllocationTarget) => void;
}

export function TargetsExposureNote({ slice, assets, onConvert }: TargetsExposureNoteProps) {
  const reading = slice.autoCalculate ? null : readTargetsAsExposure(composeSliceTargets(slice), assets);
  if (!reading) return null;

  return (
    <div className={cn(TILE_CELL_CLASS, 'tablet:col-span-2 desktop:col-span-12')}>
      <Tile eyebrow="Soldi o esposizione" reading={describeTargetsExposure(reading)}>
        <div className="mt-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-3 border-t border-border pt-3">
          {reading.obstacle ? (
            // No button: the converted targets would name a sleeve nothing carries, or «Salva» would refuse them.
            <p className="min-w-0 flex-1 text-[12px] leading-[1.45] text-foreground" data-exposure-obstacle={reading.obstacle.kind}>
              {describeTargetsExposureObstacle(reading.obstacle)}
            </p>
          ) : (
            <>
              <p className="min-w-0 flex-1 basis-[260px] text-[11px] leading-[1.45] text-muted-foreground">
                La conversione riscrive i target nel modulo: li controlli, poi «Salva». Strumenti, codici e liquidità
                fissa restano dove sono.
              </p>
              <Button type="button" variant="outline" size="sm" className="shrink-0" onClick={() => onConvert(reading.targets)}>
                Converti in esposizione
              </Button>
            </>
          )}
        </div>
      </Tile>
    </div>
  );
}
