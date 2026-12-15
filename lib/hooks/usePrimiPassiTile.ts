'use client';

import { useHidePrimiPassi, useUserPreferences } from '@/lib/hooks/useUserPreferences';
import { resolvePrimiPassi, shouldShowPrimiPassi, type PrimiPassi, type PrimiPassiFlags } from '@/lib/utils/primiPassi';

export interface PrimiPassiTileState {
  passi: PrimiPassi | null;
  /** The tile is on the page. */
  show: boolean;
  /** The tile is on the page AND no step is done yet: the first-run screen below `desktop:`. */
  firstRun: boolean;
  /** Resolves true when the choice was stored, false when the write failed. */
  hide(): Promise<boolean>;
  hiding: boolean;
}

/**
 * «Primi passi» on the Panoramica: the OWNER's steps (the flags come from the overview payload, read on
 * `ownerId`) and the VIEWER's choice to hide them (`viewerId`, their own preferences document). The
 * preferences are read only while the tile could show, so an account past its first steps pays nothing.
 */
export function usePrimiPassiTile(flags: PrimiPassiFlags | null | undefined, viewerId: string | undefined, isDemo: boolean): PrimiPassiTileState {
  const passi = resolvePrimiPassi(flags);
  const snapshotCount = flags ? flags.snapshotCount : undefined;
  const couldShow = shouldShowPrimiPassi({ passi, snapshotCount, hidden: false, isDemo });
  const preferences = useUserPreferences(viewerId, couldShow);
  const hidden = preferences.data ? preferences.data.primiPassiHidden === true : undefined;
  const show = shouldShowPrimiPassi({ passi, snapshotCount, hidden, isDemo });
  const mutation = useHidePrimiPassi(viewerId);

  const hide = async (): Promise<boolean> => {
    try {
      await mutation.mutateAsync();
      return true;
    } catch {
      return false;
    }
  };

  const noStepDone = passi !== null && passi.steps.every((step) => step.state !== 'done');
  return { passi, show, firstRun: show && noStepDone, hide, hiding: mutation.isPending };
}
