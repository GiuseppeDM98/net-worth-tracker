'use client';

/**
 * Patrimonio › Andamento, view «Classi», at 1440 (2026-11-30): the asset classes × the months. A cell is the
 * class's weight moved in POINTS against the month before — or, in «Valore €», its value moved in euro. A
 * weight is the class's share of the snapshot's total, the pension funds inside their classes as the
 * snapshot holds them, unlike Storico (owner, 2026-11-23). NO semantic colour anywhere (same day): a weight that rises is not a
 * judgement, it says how the net worth shifted; the figures are in the foreground, no fill, no sign colour.
 *
 * The wrapper, the sticky first column and the roving focus copy `AndamentoMatrix.tsx`; nothing is shared.
 */
import { useEffect, useRef } from 'react';
import type { ClassCell, ClassMatrix, ClassRow } from '@/lib/utils/andamentoMatrix';
import { useRovingFocus } from '@/lib/hooks/useRovingFocus';
import { TILE_SUB_EYEBROW_CLASS } from '@/components/ui/tile';
import { formatNumberIt, formatSignedEuro, formatEuroMinus } from '@/lib/utils/formatters';
import { formatPointsMove } from '@/lib/utils/andamentoDaily';
import { cn } from '@/lib/utils';
import { DayStrip, type CellStrip, type StripSource, MONTH_ABBR, NO_SNAPSHOT_TITLE, TRADED_LABEL, columnLabel, describeMonthTrades, endColumnLabel } from '@/components/assets/andamentoCells';
import { MONTH_NAMES } from '@/lib/constants/months';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';

export type ClassMeasure = 'weight' | 'value';

export interface AndamentoClassMatrixProps {
  matrix: ClassMatrix;
  measure: ClassMeasure;
  selectedCls: string | null;
  onSelect(cls: string): void;
  /** The days of each cell, from the daily archive — neutral ink, as the rest of the matrix (owner, 2026-11-30). */
  strips?: StripSource;
}

const YEAR_MIN_WIDTH = 1240;
const NAME_WIDTH = 200;
const BASE_WIDTH = 84;
const MONTH_WIDTH = 72;
const END_WIDTH = 120;
/** The 20px left of the sticky column, inside the region's padding, painted in the card's colour. */
const STICKY_GUTTER = "before:pointer-events-none before:absolute before:inset-y-0 before:-left-5 before:w-5 before:bg-card before:content-['']";
const BLOCK_CLASS = 'flex h-8 w-full items-center justify-center px-1 font-mono text-[12px] tabular-nums text-foreground';

/** The base column's head: «Dic 25» for the previous December, else the month the base is. */
export function classBaseLabel(matrix: ClassMatrix): string {
  const { baseMonth, period } = matrix;
  if (!baseMonth) return 'Base';
  if (typeof period === 'number' && baseMonth.year === period - 1 && baseMonth.month === 12) return `${MONTH_ABBR[11]} ${String(baseMonth.year).slice(2)}`;
  return columnLabel(baseMonth, period === 'all');
}

/** The base column's figure: the weight, or the value in euro. */
export function classBaseText(row: ClassRow, measure: ClassMeasure): string {
  if (measure === 'weight') return row.baseWeight === null ? '—' : `${formatNumberIt(row.baseWeight, 1)}%`;
  return row.baseValue === null ? '—' : formatEuroMinus(row.baseValue);
}

/** A month's figure: the move in points («+0,4»), or the change in euro; null when either month has no snapshot. */
export function classCellText(cell: ClassCell, measure: ClassMeasure): string | null {
  if (measure === 'weight') return cell.weightDelta === null ? null : formatPointsMove(cell.weightDelta);
  return cell.valueDelta === null ? null : formatSignedEuro(cell.valueDelta, true);
}

/** The end column: «+2,3 → 62,3%» in weight, the euro change in value; «—» without one. */
export function classEndText(row: ClassRow, measure: ClassMeasure): string {
  if (measure === 'value') return row.ytdValueDelta === null ? '—' : formatSignedEuro(row.ytdValueDelta, true);
  if (row.ytdPoints === null || row.endWeight === null) return '—';
  return `${formatPointsMove(row.ytdPoints)} → ${formatNumberIt(row.endWeight, 1)}%`;
}

/** A cell's block: an empty one with its reason on a missing month, the muted «0,0» on a move that rounds to nothing. */
export function ClassCellBlock({ cell, measure, strip }: { cell: ClassCell; measure: ClassMeasure; strip?: CellStrip }) {
  const body = <ClassCellBody cell={cell} measure={measure} />;
  // The days sit beside the block, never inside the tooltip's trigger (owner, 2026-11-30).
  return strip && strip.steps.length > 0 ? (
    <>
      {body}
      <DayStrip strip={strip} />
    </>
  ) : (
    body
  );
}

function ClassCellBody({ cell, measure }: { cell: ClassCell; measure: ClassMeasure }) {
  const text = classCellText(cell, measure);
  if (text === null) return <span className={BLOCK_CLASS} title={NO_SNAPSHOT_TITLE} data-absence="snapshot" />;
  const flat = measure === 'weight' ? cell.weightDelta === 0 : cell.valueDelta === 0;
  // A month with trades says what they were, as an instrument's cell does (owner, 2026-11-30): the euro sold and
  // bought at the trades' prices and the gross change the move comes from — the answer to a big jump.
  const trades = describeMonthTrades({ traded: cell.traded, soldEur: cell.soldEur, boughtEur: cell.boughtEur, grossValueDelta: cell.valueDelta });
  const block = (
    <span className={cn(BLOCK_CLASS, flat && 'text-muted-foreground')} data-figure="" data-traded={trades ? '' : undefined}>
      {trades && <span aria-hidden="true">•&nbsp;</span>}
      {text}
      {trades && (
        <span className="sr-only">
          , {TRADED_LABEL}: {trades.trades}
          {trades.gross && `, ${trades.gross.toLowerCase()}`}
        </span>
      )}
    </span>
  );
  if (!trades) return block;
  return (
    <TooltipProvider>
      <Tooltip>
        <TooltipTrigger asChild>{block}</TooltipTrigger>
        <TooltipContent>
          <span className="flex flex-col gap-0.5" data-month-trades="">
            <span className="font-semibold">
              {MONTH_NAMES[cell.month - 1]} {cell.year}
            </span>
            <span className="font-mono tabular-nums">{trades.trades}</span>
            {trades.gross && <span className="font-mono tabular-nums">{trades.gross}</span>}
          </span>
        </TooltipContent>
      </Tooltip>
    </TooltipProvider>
  );
}

export function AndamentoClassMatrix({ matrix, measure, selectedCls, onSelect, strips }: AndamentoClassMatrixProps) {
  const roving = useRovingFocus(matrix.rows.length);
  const history = matrix.period === 'all';
  const scrollerRef = useRef<HTMLDivElement>(null);
  // «Storico» opens on its newest months, as the instruments' matrix does.
  useEffect(() => {
    const scroller = scrollerRef.current;
    if (history && scroller) scroller.scrollLeft = scroller.scrollWidth;
  }, [history, matrix.columns.length]);
  const minWidth = Math.max(YEAR_MIN_WIDTH, NAME_WIDTH + BASE_WIDTH + matrix.columns.length * MONTH_WIDTH + END_WIDTH);

  return (
    <div
      ref={scrollerRef}
      tabIndex={0}
      role="region"
      aria-label="Matrice delle classi, scorre in orizzontale"
      className="-mx-5 mt-3 overflow-x-auto px-5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      <table className="w-full border-collapse text-[13px]" style={{ minWidth }} {...roving.containerProps}>
        <thead>
          <tr className="border-b border-border">
            <th scope="col" className={cn(TILE_SUB_EYEBROW_CLASS, 'sticky left-0 z-10 w-[200px] bg-card py-2 pr-3 text-left', STICKY_GUTTER)}>
              Classe
            </th>
            <th scope="col" className={cn(TILE_SUB_EYEBROW_CLASS, 'px-1 py-2 text-center align-bottom')}>
              <span className="block whitespace-nowrap">{classBaseLabel(matrix)}</span>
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
              {endColumnLabel(matrix)}
            </th>
          </tr>
        </thead>
        <tbody>
          {matrix.rows.map((row, index) => {
            const selected = row.cls === selectedCls;
            return (
              <tr
                key={row.cls}
                aria-current={selected ? 'true' : undefined}
                onClick={() => onSelect(row.cls)}
                className={cn('cursor-pointer border-b border-border last:border-b-0', selected && 'bg-muted/40')}
              >
                <th scope="row" className={cn('sticky left-0 z-10 py-1.5 pr-3 text-left font-normal', STICKY_GUTTER, selected ? 'bg-[color-mix(in_oklab,var(--muted)_40%,var(--card))]' : 'bg-card')}>
                  <button
                    type="button"
                    {...roving.itemProps(index)}
                    onClick={(event) => {
                      event.stopPropagation();
                      onSelect(row.cls);
                    }}
                    className="flex min-h-8 w-full items-center rounded-sm text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <span className={cn('max-w-[184px] truncate text-[13px] text-foreground', selected && 'font-medium')}>{row.label}</span>
                  </button>
                </th>
                <td className="px-1 py-1.5 text-center font-mono tabular-nums text-muted-foreground" data-class-base="">
                  {classBaseText(row, measure)}
                </td>
                {row.cells.map((cell) => (
                  <td key={`${cell.year}-${cell.month}`} className="px-0.5 py-1.5">
                    <ClassCellBlock cell={cell} measure={measure} strip={strips?.(row.cls, cell.year, cell.month)} />
                  </td>
                ))}
                <td className="px-2 py-1.5 text-right align-middle">
                  <span className="block whitespace-nowrap font-mono tabular-nums text-foreground" data-class-end="">
                    {classEndText(row, measure)}
                  </span>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
