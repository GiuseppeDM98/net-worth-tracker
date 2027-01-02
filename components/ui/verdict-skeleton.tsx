/**
 * The lines of a verdict still to come (DESIGN.md → §5 Tile Grid Skeleton). Apart from `tile-grid-skeleton.tsx`, which
 * draws a costume's wait beside them: `PageVerdict` needs the lines alone, and it is on the access pages too, which wear
 * no costume and must not download the code that hosts one.
 */
import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';
import { Skeleton } from '@/components/ui/skeleton';

/** The headline's line of a verdict still to come — `PageVerdict` draws it too while `pending`. */
export function VerdictSkeletonHeadline() {
  return <Skeleton className="h-8 w-72" />;
}

/** The sentence's two lines of a verdict still to come. */
export function VerdictSkeletonLines() {
  return (
    <>
      <Skeleton className="h-4 w-full" />
      <Skeleton className="h-4 w-3/4" />
    </>
  );
}

/**
 * The lines a verdict arrives on, alone — for a page that keeps its own controls mounted beside
 * them while it waits (Tracciamento's period picker: a new period is a new read, and the picker
 * that asked for it must keep its place and its focus). Silent like every `Skeleton`: the wait is
 * announced by the grid's `role="status"`.
 *
 * `axis`: a placeholder of the verdict's `axis` slot, under the headline's line as `PageVerdict`
 * puts it (DESIGN.md → Page Verdict) — the two lazy Cashflow tabs' fallbacks draw
 * their period control there since 2026-10-12 (`CashflowTabSkeletons.tsx`), so a deep link lands
 * on the same geometry the tab draws.
 */
export function VerdictSkeleton({ className, axis }: { className?: string; axis?: ReactNode }) {
  return (
    // The same `page-verdict` name as `PageVerdict`: the page scene lands on these lines and the
    // verdict arrives in place when the data does.
    <div className={cn('flex max-w-[920px] flex-col gap-2', className)} style={{ viewTransitionName: 'page-verdict' }}>
      <VerdictSkeletonHeadline />
      {axis && <div className="desktop:hidden">{axis}</div>}
      <VerdictSkeletonLines />
    </div>
  );
}
