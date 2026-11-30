'use client';

/**
 * Patrimonio › Andamento at 1440 (2026-11-29): the instruments × the twelve months of the year, the
 * year to date and, on the current year, «Da sempre» — the figure the Strumenti table's Δ column
 * showed, today's price against the first snapshot that held the instrument. Over «Storico» the
 * columns are every month with a snapshot («Gen 25») and the end column is the matrix's own «Da sempre».
 *
 * A `<table>` in a horizontally scrollable region (focusable and named: a keyboard reader scrolls it
 * with the arrows), the first column sticky. The rows are ONE Tab stop (`useRovingFocus`): the name of
 * each row is a button that selects it, the selected row carries `aria-current` (DESIGN.md → The
 * Selected-Row Rule) and the line tile below the matrix draws it.
 */
import { useEffect, useRef } from 'react';
import type { AndamentoMatrix as Matrix, AndamentoMeasure } from '@/lib/utils/andamentoMatrix';
import type { AssetPerformanceData } from '@/lib/utils/assetPerformanceDeltas';
import { useRovingFocus } from '@/lib/hooks/useRovingFocus';
import { TILE_SUB_EYEBROW_CLASS } from '@/components/ui/tile';
import { formatSignedPercentIt, printedSign } from '@/lib/utils/formatters';
import { cn } from '@/lib/utils';
import { AndamentoGroupHeaderRow, listEntries } from '@/components/assets/AndamentoGroupHeader';
import { AndamentoCellBlock, type StripSource, UNPRICED_SENTENCE, YTD_TONE_CLASS, columnLabel, endColumnLabel, ytdBounds, ytdText } from '@/components/assets/andamentoCells';

export interface AndamentoMatrixProps {
  matrix: Matrix;
  measure: AndamentoMeasure;
  isCurrentYear: boolean;
  performance: Record<string, AssetPerformanceData>;
  selectedId: string | null;
  onSelect(id: string): void;
  /** «Raggruppa per classe»: a header per class, the group opening and closing (owner, 2026-11-30). */
  grouped?: boolean;
  collapsedGroups?: ReadonlySet<string>;
  onToggleGroup?(key: string): void;
  /** The days of each cell, from the daily archive (owner, 2026-11-30). */
  strips?: StripSource;
}

/** The table's floor before it scrolls: the year's 1240, more as «Storico» adds month columns. */
const YEAR_MIN_WIDTH = 1240;
const NAME_WIDTH = 200;
const MONTH_WIDTH = 72;
const END_WIDTH = 100;
/** The 20px left of the sticky column, inside the region's padding, painted in the card's colour. */
const STICKY_GUTTER = "before:pointer-events-none before:absolute before:inset-y-0 before:-left-5 before:w-5 before:bg-card before:content-['']";

/** «Da sempre»: the Strumenti column's figure, «—» for a row it never measured. */
function allTimeText(delta: number | null | undefined): { text: string; tone: 'positive' | 'negative' | null } {
  if (delta === null || delta === undefined) return { text: '—', tone: null };
  const sign = printedSign(delta, 1);
  return { text: formatSignedPercentIt(delta, 1), tone: sign > 0 ? 'positive' : sign < 0 ? 'negative' : null };
}

const NO_GROUPS: ReadonlySet<string> = new Set();

export function AndamentoMatrix({ matrix, measure, isCurrentYear, performance, selectedId, onSelect, grouped = false, collapsedGroups = NO_GROUPS, onToggleGroup, strips }: AndamentoMatrixProps) {
  const entries = listEntries(matrix.rows, grouped, collapsedGroups);
  const roving = useRovingFocus(entries.filter((entry) => entry.kind === 'row').length);
  const history = matrix.period === 'all';
  const unit = measure === 'price' ? '%' : '€';
  const showAllTime = isCurrentYear && !history;
  const scrollerRef = useRef<HTMLDivElement>(null);
  // «Storico» opens on its newest months: the region starts scrolled to its end (the name column is sticky).
  useEffect(() => {
    const scroller = scrollerRef.current;
    if (history && scroller) scroller.scrollLeft = scroller.scrollWidth;
  }, [history, matrix.columns.length]);
  const minWidth = Math.max(YEAR_MIN_WIDTH, NAME_WIDTH + matrix.columns.length * MONTH_WIDTH + (showAllTime ? 2 : 1) * END_WIDTH);

  return (
    <div
      ref={scrollerRef}
      tabIndex={0}
      role="region"
      aria-label="Matrice di Andamento, scorre in orizzontale"
      // The region bleeds into the tile's 20px padding; the sticky column paints that gutter too (STICKY_GUTTER),
      // or the scrolled months show through it.
      className="-mx-5 mt-3 overflow-x-auto px-5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      <table className="w-full border-collapse text-[13px]" style={{ minWidth }} {...roving.containerProps}>
        <thead>
          <tr className="border-b border-border">
            <th scope="col" className={cn(TILE_SUB_EYEBROW_CLASS, 'sticky left-0 z-10 w-[200px] bg-card py-2 pr-3 text-left', STICKY_GUTTER)}>
              Strumento
            </th>
            {matrix.columns.map((key, index) => {
              const inProgress = matrix.rows[0]?.cells[index]?.inProgress;
              return (
                <th key={`${key.year}-${key.month}`} scope="col" className={cn(TILE_SUB_EYEBROW_CLASS, 'px-0.5 py-2 text-center align-bottom')}>
                  <span className="block whitespace-nowrap">{columnLabel(key, history)}</span>
                  {inProgress && <span className="block text-[9px] font-normal normal-case tracking-normal">in corso</span>}
                </th>
              );
            })}
            <th scope="col" className={cn(TILE_SUB_EYEBROW_CLASS, 'px-2 py-2 text-right align-bottom')}>
              {endColumnLabel(matrix)} {unit}
            </th>
            {showAllTime && (
              <th scope="col" className={cn(TILE_SUB_EYEBROW_CLASS, 'py-2 pl-2 text-right align-bottom')}>
                Da sempre %
              </th>
            )}
          </tr>
        </thead>
        <tbody>
          {entries.map((entry) => {
            if (entry.kind === 'header') {
              return <AndamentoGroupHeaderRow key={`group-${entry.key}`} entry={entry} columns={matrix.columns.length + (showAllTime ? 3 : 2)} onToggle={(key) => onToggleGroup?.(key)} />;
            }
            const { row, index } = entry;
            const selected = row.id === selectedId;
            const ytd = ytdText(row, measure, matrix.netOfTrades);
            const bounds = measure === 'price' ? ytdBounds(row, matrix) : null;
            const allTime = allTimeText(performance[row.id]?.allTimeDelta);
            return (
              <tr
                key={row.id}
                aria-current={selected ? 'true' : undefined}
                onClick={() => onSelect(row.id)}
                className={cn('cursor-pointer border-b border-border last:border-b-0', selected && 'bg-muted/40')}
              >
                <th scope="row" className={cn('sticky left-0 z-10 py-1.5 pr-3 text-left font-normal', STICKY_GUTTER, selected ? 'bg-[color-mix(in_oklab,var(--muted)_40%,var(--card))]' : 'bg-card')}>
                  <button
                    type="button"
                    {...roving.itemProps(index)}
                    onClick={(event) => {
                      event.stopPropagation();
                      onSelect(row.id);
                    }}
                    className="flex min-h-8 w-full flex-col items-start rounded-sm text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <span className={cn('max-w-[184px] truncate text-[13px] text-foreground', selected && 'font-medium')}>{row.label}</span>
                    {row.ticker && row.ticker !== row.label && <span className="font-mono text-[11px] text-muted-foreground">{row.ticker}</span>}
                  </button>
                </th>
                {measure === 'price' && !row.priced && !row.netOfContributions ? (
                  <td colSpan={matrix.columns.length} className="px-0.5 py-1.5">
                    <span className="flex h-8 items-center rounded-[var(--costume-control-chip-radius,3px)] border border-dashed border-muted-foreground/60 px-3 text-[12px] text-muted-foreground">
                      {UNPRICED_SENTENCE}
                    </span>
                  </td>
                ) : (
                  row.cells.map((cell) => (
                    <td key={`${cell.year}-${cell.month}`} className="px-0.5 py-1.5">
                      <AndamentoCellBlock cell={cell} measure={measure} strip={strips?.(row.id, cell.year, cell.month)} />
                    </td>
                  ))
                )}
                <td className="px-2 py-1.5 text-right align-middle">
                  <span className={cn('block whitespace-nowrap font-mono tabular-nums', ytd.tone && YTD_TONE_CLASS[ytd.tone])}>{ytd.text}</span>
                  {bounds && <span className="block whitespace-nowrap text-[11px] text-muted-foreground">{bounds}</span>}
                </td>
                {showAllTime && (
                  <td className={cn('py-1.5 pl-2 text-right font-mono tabular-nums', allTime.tone && YTD_TONE_CLASS[allTime.tone])}>{allTime.text}</td>
                )}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
