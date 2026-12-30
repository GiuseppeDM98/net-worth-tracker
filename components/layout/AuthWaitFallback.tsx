import { PageContainer } from '@/components/layout/PageContainer';
import { PageHeaderSkeleton } from '@/components/layout/PageHeader';
import { TileGridSkeleton } from '@/components/ui/tile-grid-skeleton';

/**
 * The auth wait: the compact header's silhouette and the generic skeleton at the page's own width (1920), so the
 * page — its header, its own cells on the same primitive — replaces it without moving the grid. The skeleton's
 * label names THIS wait; it is also the benchmark's auth marker (scripts/perfBenchmark.mjs). The header's words are
 * the page's and arrive with it.
 */
export function AuthWaitFallback() {
  return (
    <PageContainer>
      <PageHeaderSkeleton />
      <TileGridSkeleton label="Verifica dell'accesso" />
    </PageContainer>
  );
}
