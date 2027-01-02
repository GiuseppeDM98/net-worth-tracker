'use client';

import { usePathname } from 'next/navigation';
import { PageContainer } from '@/components/layout/PageContainer';
import { PageHeaderSkeleton } from '@/components/layout/PageHeader';
import { Skeleton } from '@/components/ui/skeleton';
import { TileGridSkeleton } from '@/components/ui/tile-grid-skeleton';
import { COSTUME_PIECE_SLOT_CLASS } from '@/lib/constants/colorTheme';

/**
 * The auth wait: the compact header's silhouette and the generic skeleton at the page's own width (1920), so the
 * page — its header, its own cells on the same primitive — replaces it without moving the grid. The skeleton's
 * label names THIS wait; it is also the benchmark's auth marker (scripts/perfBenchmark.mjs). The header's words are
 * the page's and arrive with it.
 *
 * On the Panoramica it holds the place of a costume's piece too, in silhouette: the box and not `CostumePieceSlot`, so the
 * layout's graph gains a class name and no module.
 */
export function AuthWaitFallback() {
  const pathname = usePathname();
  return (
    <PageContainer>
      <PageHeaderSkeleton />
      {pathname === '/dashboard' && (
        <div data-costume-piece="" className={COSTUME_PIECE_SLOT_CLASS}>
          <Skeleton className="h-full" />
        </div>
      )}
      <TileGridSkeleton label="Verifica dell'accesso" />
    </PageContainer>
  );
}
