'use client';

import { SectionFailure } from '@/components/ui/chunk-failure';
import type { ChunkFailureProps } from '@/components/ui/lazy-component';

/** A whole tab that did not arrive: the same tile, off the tab bar it stands under. */
export function TabFailure(props: ChunkFailureProps) {
  return (
    <div className="pt-4">
      <SectionFailure {...props} />
    </div>
  );
}
