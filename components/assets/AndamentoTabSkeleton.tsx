/**
 * Patrimonio › Andamento's loading state, and the page's fallback while the tab's chunk is on its way
 * (2026-11-29, AGENTS.md § Dynamic Imports: a lazy tab's fallback is the tab's own loading state): the
 * verdict's lines, then ONE tile of twelve columns — the matrix the tab draws first.
 *
 * This module imports no tab: a value imported from the lazy module puts it back in the page's
 * initial JavaScript.
 */
import { Skeleton } from '@/components/ui/skeleton';
import { VerdictSkeleton } from '@/components/ui/tile-grid-skeleton';

const COLUMNS = Array.from({ length: 12 }, (_, index) => index);
const ROWS = Array.from({ length: 5 }, (_, index) => index);

export function AndamentoTabSkeleton() {
  return (
    <div role="status" aria-label="Caricamento" className="mt-4 grid gap-3">
      <section aria-hidden="true" className="pb-1 pt-1">
        <VerdictSkeleton />
      </section>
      <div className="grid grid-cols-1 gap-3 desktop:grid-cols-12">
        <div aria-hidden="true" data-tile="" className="flex flex-col gap-2 rounded-2xl border border-border bg-card p-5 desktop:col-span-12">
          <Skeleton className="h-3 w-40" />
          <Skeleton className="mt-1 h-8 w-48" />
          {ROWS.map((row) => (
            <div key={row} className="flex items-center gap-1.5">
              <Skeleton className="h-8 w-full desktop:w-[200px] desktop:shrink-0" />
              {COLUMNS.map((column) => (
                <Skeleton key={column} className="hidden h-8 flex-1 desktop:block" />
              ))}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
