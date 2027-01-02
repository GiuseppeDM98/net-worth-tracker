'use client';

import { useEffect, useState } from 'react';
import { Skeleton } from '@/components/ui/skeleton';
import { loadCostume, useColorTheme, useCostumeParts, useThemeCostume } from '@/contexts/ColorThemeContext';
import { COSTUME_PIECE_SLOT_CLASS, type ColorTheme } from '@/lib/constants/colorTheme';
import { useCompactLayout } from '@/lib/hooks/useCompactLayout';
import { useHydrated } from '@/lib/hooks/useHydrated';
import { hasCostumePiece } from '@/lib/utils/costumePiece';
import type { CostumePieceProps } from '@/lib/constants/themeCostume';

/** The page's payload with its words, or `null` while it waits for them. */
type CostumePieceSlotProps = CostumePieceProps | { overview: null; words?: undefined };

/**
 * The place of a costume's piece under the Panoramica's header, at ≥ 1440 only (DESIGN.md → The Costume
 * Rule). Its box is CSS — out of the flow in every theme but a costume that declares `--costume-piece-height`
 * (`app/globals.css`) — so it is in the server's HTML and the same before the piece's module arrives, while the
 * page waits for its data (`overview: null`) and after; an account a piece has nothing to draw for has no slot.
 * Until the piece is there it is a silhouette, like the lines and the tiles under it.
 */
export function CostumePieceSlot({ overview, words }: CostumePieceSlotProps) {
  const { colorTheme } = useColorTheme();
  const Piece = useCostumeParts()?.piece;
  // The server's HTML does not know the theme, so it draws the silhouette for every one; the stylesheet shows the box to one that has a piece.
  const isHydrated = useHydrated();
  const mayHavePiece = Boolean(useThemeCostume()?.piece) || !isHydrated;
  const compact = useCompactLayout();
  // The theme whose parts have arrived or failed: a silhouette is a wait, and a module that will not come ends it.
  const [settledTheme, setSettledTheme] = useState<ColorTheme | null>(null);
  useEffect(() => {
    let isCurrent = true;
    void loadCostume(colorTheme).then(() => {
      if (isCurrent) setSettledTheme(colorTheme);
    });
    return () => {
      isCurrent = false;
    };
  }, [colorTheme]);

  if (overview && !hasCostumePiece(overview)) return null;
  const isWaiting = mayHavePiece && (!overview || (!Piece && settledTheme !== colorTheme));
  return (
    <div data-costume-piece="" className={COSTUME_PIECE_SLOT_CLASS}>
      {isWaiting && <Skeleton className="h-full" />}
      {Piece && overview && !compact && <Piece overview={overview} words={words} />}
    </div>
  );
}
