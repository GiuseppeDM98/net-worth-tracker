'use client';

import { cn } from '@/lib/utils';
import { formatStripFigure, stripCellSpans, type StripFigure, type StripSpan } from '@/lib/utils/verdictStrip';
import { NarrativeSegments } from '@/components/ui/narrative-text';
import { TILE_SUB_EYEBROW_CLASS } from '@/components/ui/tile';

interface VerdictStripProps {
  /** At most four, from the page's `select<Page>Strip(summary)` — never recomputed here. */
  figures: readonly StripFigure[];
  /**
   * What a cell opens: a row (`sections.reveal`), the verdict's rest, or THE tile (the page's own handler).
   * Absent while the sections are not there yet (a page's summary stage): the figures are text, not buttons.
   */
  onOpen?(section: string): void;
  /**
   * The eyebrow a cell announces («, apre Anni»), by the section it opens: the controller's
   * `sections.eyebrows` (every row), spread with the page's own words for a cell that opens THE
   * tile or no row («l'andamento da inizio anno»). The strip does not know the rows, so an id
   * missing here falls back to the cell's own label — «apre Quest'anno», which is why the map
   * comes from the controller since 2026-10-10.
   */
  eyebrows?: Readonly<Record<string, string>>;
}

/** Literal classes: Tailwind reads them from the source. */
const SPAN_CLASS: Record<StripSpan, string> = {
  full: 'max-tablet:col-span-12',
  half: 'max-tablet:col-span-6',
  third: 'max-tablet:col-span-4',
  quarter: 'max-tablet:col-span-3',
};

/** A cell's box, pressable or not: the figures stand on the same line in both. */
const CELL_CLASS = 'flex min-h-11 w-full flex-col items-start justify-center gap-0.5 max-tablet:h-full max-tablet:justify-end rounded-lg py-1 text-left';

/**
 * The figures of a phone's first screen, under the verdict's first sentence (The First-Screen
 * Rule). Below `tablet:` the cells are packed on twelve columns — a row holds one cell, two halves,
 * three thirds, a half and two quarters or four quarters, by what each cell prints
 * (`stripCellSpans`, computed for a 360px phone) — with the figures at 18px, 16px in a cell
 * narrower than 100px, on one bottom edge: a label on two lines never lowers its figure. From 768
 * every cell is on one row, at 22px. Each cell is a button that opens the section explaining it, plain text without `onOpen`; a
 * `null` figure prints its `reason`, never a zero. Hidden from `desktop:` by its own class: the page does not
 * branch on the width to mount it.
 *
 * The `ul[aria-label="Le cifre del verdetto"]` is what the census counts OUTSIDE the verdict
 * (`scripts/mobileCensus.mjs`, correction 3): rename nothing here without renaming it there.
 */
export function VerdictStrip({ figures, onOpen, eyebrows }: VerdictStripProps) {
  if (figures.length === 0) return null;
  const spans = stripCellSpans(figures);

  return (
    <ul aria-label="Le cifre del verdetto" className="mt-2 mb-2 flex gap-2 max-tablet:mb-0 max-tablet:grid max-tablet:grid-cols-12 desktop:hidden">
      {figures.map((figure, index) => {
        const segment = formatStripFigure(figure);
        const content = (
          <>
            <span className={cn(TILE_SUB_EYEBROW_CLASS, 'max-w-full [overflow-wrap:anywhere]')}>{figure.label}</span>
            {segment ? (
              <span className="leading-none tabular-nums max-tablet:text-[18px] max-tablet:@max-[100px]:text-[16px] tablet:text-[22px] tablet:@max-[110px]:text-[18px]">
                {/* The unit at `ml-[0.2em]` after the figure: `NarrativeSegments` splits it (narrative-text.tsx). */}
                <NarrativeSegments segments={[segment]} />
              </span>
            ) : (
              <span className="text-[13px] leading-[1.3] text-muted-foreground">{figure.reason}</span>
            )}
          </>
        );
        return (
          <li key={figure.opens} data-span={spans[index]} className={cn('@container min-w-0 flex-1 basis-0', SPAN_CLASS[spans[index]])}>
            {onOpen ? (
              <button
                type="button"
                onClick={() => onOpen(figure.opens)}
                className={cn(CELL_CLASS, 'active:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring')}
              >
                {content}
                <span className="sr-only">, apre {eyebrows?.[figure.opens] ?? figure.label}</span>
              </button>
            ) : (
              <div className={CELL_CLASS}>{content}</div>
            )}
          </li>
        );
      })}
    </ul>
  );
}
