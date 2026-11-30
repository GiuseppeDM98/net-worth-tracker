'use client';

/**
 * Patrimonio › Andamento, view «Classi», below `desktop:` (2026-11-30, decision 15): the classes as a list
 * of flat rows that open inside THE tile, the model of `AndamentoRows` — `divide-y`, a 44px button with
 * `aria-expanded`, the panel on `grid-rows-[0fr] → [1fr]` and `inert` while closed. Closed, two figures in
 * the chosen measure: the month in progress (or the period's last month) and the YTD. Open, the twelve
 * months in a 4 × 3 grid (one titled block per year over «Storico») and the line at 160 px. The cells are
 * as neutral as the matrix's: no fill, no sign colour (decision 14).
 */
import { useId, useState, type ReactNode } from 'react';
import { ChevronDown } from 'lucide-react';
import { sameMonth, type ClassCell, type ClassMatrix, type ClassRow, type MonthKey } from '@/lib/utils/andamentoMatrix';
import { TILE_SUB_EYEBROW_CLASS } from '@/components/ui/tile';
import { cn } from '@/lib/utils';
import { AndamentoLine, type GrainSwitch } from '@/components/assets/AndamentoLine';
import { rowLineTitle, type LineModel } from '@/components/assets/andamentoLineModel';
import { type StripSource, MONTH_ABBR, columnLabel, endColumnLabel } from '@/components/assets/andamentoCells';
import { ClassCellBlock, classCellText, classEndText, type ClassMeasure } from '@/components/assets/AndamentoClassMatrix';

export interface AndamentoClassRowsProps {
  matrix: ClassMatrix;
  measure: ClassMeasure;
  /** The month the closed row shows: the month in progress, or the period's last month with a snapshot. */
  focusMonth: MonthKey | null;
  lineFor: (row: ClassRow) => LineModel;
  todayIso: string;
  /** Above an opened row's line: the failed daily read, as a notice (`live={false}`, no `collapse`). */
  lineNotice?: ReactNode;
  /** The days of each cell, from the daily archive — neutral ink (owner, 2026-11-30). */
  strips?: StripSource;
  /** The line's grain, chosen by the reader: the pill above an opened row's line. */
  grainSwitch?: Omit<GrainSwitch, 'layoutId'>;
}

function monthText(row: ClassRow, month: MonthKey | null, measure: ClassMeasure): string {
  const cell = row.cells.find((candidate) => sameMonth(candidate, month));
  return (cell && classCellText(cell, measure)) ?? '—';
}

function yearBlocks(cells: ClassCell[]): Array<{ year: number; cells: ClassCell[] }> {
  const blocks: Array<{ year: number; cells: ClassCell[] }> = [];
  for (const cell of cells) {
    const last = blocks[blocks.length - 1];
    if (last && last.year === cell.year) last.cells.push(cell);
    else blocks.push({ year: cell.year, cells: [cell] });
  }
  return blocks;
}

function ClassRowItem({ row, matrix, measure, focusMonth, lineFor, todayIso, lineNotice, strips, grainSwitch }: { row: ClassRow; matrix: ClassMatrix } & Omit<AndamentoClassRowsProps, 'matrix'>) {
  const [open, setOpen] = useState(false);
  // The panel's content mounts at the first opening and stays: a closed row downloads no chart.
  const [hasOpened, setHasOpened] = useState(false);
  const panelId = useId();
  const history = matrix.period === 'all';

  return (
    <li className="flex flex-col" data-andamento-class-row={row.cls}>
      <button
        type="button"
        onClick={() => {
          setOpen((value) => !value);
          setHasOpened(true);
        }}
        aria-expanded={open}
        aria-controls={panelId}
        className="flex min-h-11 w-full items-center gap-3 py-2 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="truncate text-[13px] font-medium text-foreground">{row.label}</span>
        </span>
        <span className="flex shrink-0 flex-col items-end" data-closed-figure="">
          <span className={cn(TILE_SUB_EYEBROW_CLASS, 'whitespace-nowrap')}>{focusMonth ? columnLabel(focusMonth, history) : 'Mese'}</span>
          <span className="font-mono text-[13px] tabular-nums text-foreground">{monthText(row, focusMonth, measure)}</span>
        </span>
        <span className="flex min-w-[88px] shrink-0 flex-col items-end" data-closed-figure="">
          <span className={cn(TILE_SUB_EYEBROW_CLASS, 'whitespace-nowrap')}>{endColumnLabel(matrix)}</span>
          <span className="font-mono text-[13px] tabular-nums text-foreground">{classEndText(row, measure)}</span>
        </span>
        <ChevronDown className={cn('h-3.5 w-3.5 shrink-0 text-muted-foreground motion-safe:transition-transform motion-safe:duration-200', open && 'rotate-180')} aria-hidden="true" />
      </button>

      <div
        id={panelId}
        className={cn('grid motion-safe:transition-[grid-template-rows] motion-safe:duration-300 motion-safe:ease-spring', open ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]')}
        inert={!open ? true : undefined}
      >
        <div className="min-h-0 overflow-hidden">
          {hasOpened && (
            <div className="flex flex-col gap-3 pb-3.5">
              {yearBlocks(row.cells).map((block) => (
                <div key={block.year} className="flex flex-col gap-1.5" data-andamento-year={history ? block.year : undefined}>
                  {history && <p className={TILE_SUB_EYEBROW_CLASS}>{block.year}</p>}
                  <ol className="grid grid-cols-4 gap-x-1.5 gap-y-2" aria-label={history ? `${row.label}, i mesi del ${block.year}` : `I dodici mesi di ${row.label}`}>
                    {block.cells.map((cell) => (
                      <li key={cell.month} className="flex min-w-0 flex-col gap-0.5" data-andamento-cell="">
                        <span className={cn(TILE_SUB_EYEBROW_CLASS, 'text-center')}>
                          {MONTH_ABBR[cell.month - 1]}
                          {cell.inProgress && <span className="sr-only">, in corso</span>}
                        </span>
                        <ClassCellBlock cell={cell} measure={measure} strip={strips?.(row.cls, cell.year, cell.month)} />
                      </li>
                    ))}
                  </ol>
                </div>
              ))}
              {lineNotice}
              {(() => {
                const line = lineFor(row);
                return (
                  <AndamentoLine
                    label={row.label}
                    title={rowLineTitle(line, todayIso, matrix.period)}
                    points={line.points}
                    grain={line.grain}
                    caption={line.caption}
                    unit={line.unit}
                    note={line.note}
                    grainSwitch={line.switchable && grainSwitch ? { ...grainSwitch, layoutId: `andamento-grana-${row.cls}` } : undefined}
                    height={160}
                  />
                );
              })()}
            </div>
          )}
        </div>
      </div>
    </li>
  );
}

export function AndamentoClassRows({ matrix, measure, focusMonth, lineFor, todayIso, lineNotice, strips, grainSwitch }: AndamentoClassRowsProps) {
  return (
    <ul className="mt-2 flex flex-col divide-y divide-border" aria-label="Classi, mese per mese">
      {matrix.rows.map((row) => (
        <ClassRowItem key={row.cls} row={row} matrix={matrix} measure={measure} focusMonth={focusMonth} lineFor={lineFor} todayIso={todayIso} lineNotice={lineNotice} strips={strips} grainSwitch={grainSwitch} />
      ))}
    </ul>
  );
}
