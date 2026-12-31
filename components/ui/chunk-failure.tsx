'use client';

/**
 * What a chart, a «Dettaglio» or a whole tab says when its code could not be downloaded, with «Riprova» (owner,
 * 2026-12-27). Handed to `lazyComponent` as its second argument; a wait keeps the `fallback`.
 *
 * - A chart keeps the size of its `fallback`, hidden underneath, so nothing around it moves.
 * - One press asks again for every notice on screen: their downloads fail together (the line dropped),
 *   and a reader should not press once per chart.
 * - A second failure leaves the notice in place, the focus on its button; when the chart lands, the focus
 *   passes to the element that holds it, or a keyboard would start again from the top of the page. A build replaced by a deploy
 *   answers no retry: the sentence names the reload.
 */
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { ChunkFailureProps } from '@/components/ui/lazy-component';
import { TILE_SURFACE_CLASS } from '@/components/ui/tile';
import { cn } from '@/lib/utils';
import { CHUNK_FAILURE_HINT, CHUNK_FAILURE_MESSAGE, RETRY_LABEL, RETRYING_LABEL } from '@/lib/utils/statesNarrative';

/** Offline, a second failure is immediate: «Riprovo…» stays this long, or the press would seem to do nothing. */
const RETRYING_SHOWN_MS = 400;

/** The failed downloads on screen, each as «ask again». */
const failedOnScreen = new Set<() => void>();

function FailureNotice({ message, retry }: { message: string; retry: ChunkFailureProps['retry'] }) {
  const [retrying, setRetrying] = useState(false);
  const buttonRef = useRef<HTMLButtonElement>(null);

  // Two presses are one request: `lazyComponent` keeps one promise until it settles.
  const askAgain = useCallback(() => {
    setRetrying(true);
    retry()
      .catch((error: unknown) => console.error('[lazyComponent] chunk failed to load again', error))
      .finally(() => window.setTimeout(() => setRetrying(false), RETRYING_SHOWN_MS));
  }, [retry]);

  useEffect(() => {
    failedOnScreen.add(askAgain);
    return () => {
      failedOnScreen.delete(askAgain);
    };
  }, [askAgain]);

  // Layout, not effect: its cleanup runs while the button is still in the page and focused.
  useLayoutEffect(() => {
    const button = buttonRef.current;
    return () => {
      if (!button || document.activeElement !== button) return;
      const around: HTMLElement[] = [];
      for (let node = button.closest('[data-chunk-failure]')?.parentElement; node; node = node.parentElement) around.push(node);
      // After the commit: a tab of Impostazioni takes its own panel away with the notice, so the place is
      // the nearest element still in the page.
      queueMicrotask(() => {
        const host = around.find((node) => node.isConnected);
        if (!host || document.activeElement !== document.body) return;
        // A Radix panel is a Tab stop of its own: it stays one.
        if (!host.hasAttribute('tabindex')) host.tabIndex = -1;
        host.focus({ preventScroll: true });
      });
    };
  }, []);

  return (
    <div role="status" className="flex flex-col items-center gap-2 text-center">
      <p className="text-[13px] leading-[1.45] text-foreground">
        {message} <span className="text-muted-foreground">{CHUNK_FAILURE_HINT}</span>
      </p>
      {/* `aria-disabled`, not `disabled`: a disabled button would drop the focus while it tries. */}
      <button
        ref={buttonRef}
        type="button"
        aria-disabled={retrying}
        onClick={() => failedOnScreen.forEach((ask) => ask())}
        className="inline-flex h-7 items-center rounded-md border border-border px-2.5 text-[12px] font-medium text-foreground transition-colors hover:bg-muted aria-disabled:text-muted-foreground max-desktop:h-11"
      >
        {retrying ? RETRYING_LABEL : RETRY_LABEL}
      </button>
    </div>
  );
}

/** A plot that did not arrive: the notice at the centre of the box the plot would fill. */
export function ChartFailure({ fallback, retry }: ChunkFailureProps) {
  return (
    <div data-chunk-failure="" className="relative h-full w-full flex-1">
      <div className="invisible h-full" aria-hidden="true">
        {fallback}
      </div>
      <div className="absolute inset-0 flex items-center justify-center px-2">
        <FailureNotice message={CHUNK_FAILURE_MESSAGE.chart} retry={retry} />
      </div>
    </div>
  );
}

/** A group of tiles, or a whole tile, that did not arrive: a tile of its own, not a screen of empty space. */
export function SectionFailure({ retry }: ChunkFailureProps) {
  return (
    <div data-chunk-failure="" data-tile="" className={cn(TILE_SURFACE_CLASS, 'w-full items-center p-5')}>
      <FailureNotice message={CHUNK_FAILURE_MESSAGE.section} retry={retry} />
    </div>
  );
}
