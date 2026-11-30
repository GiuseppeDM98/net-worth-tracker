'use client';

/**
 * Patrimonio › Andamento below `desktop:` (390, 768, 1024 — owner, 2026-11-23): the matrix as a list of
 * flat rows that open inside THE tile, the model of `AssetRow` — `divide-y`, a 44px button with
 * `aria-expanded`, the panel on `grid-rows-[0fr] → [1fr]` and `inert` while closed. Not `TileRowShell`:
 * these rows are the tile's content, not the page's closed tiles (DESIGN.md → The Closed-Row Rule).
 *
 * Closed, a row keeps two figures in the chosen measure — the month in progress (or the year's last
 * month) and the year to date — an exception to The First-Screen Rule's count declared in the
 * first-screen register (owner, 2026-11-23). Open, the twelve months as a 4 × 3 grid and the line;
 * over «Storico», one block per year, titled, each a 4-column grid of its months (owner, 2026-11-29).
 */
import { useId, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { sameMonth, type AndamentoCell, type AndamentoMatrix, type AndamentoMeasure, type AndamentoRow, type MonthKey } from '@/lib/utils/andamentoMatrix';
import { TILE_SUB_EYEBROW_CLASS } from '@/components/ui/tile';
import { cn } from '@/lib/utils';
import { AndamentoLine } from '@/components/assets/AndamentoLine';
import { AndamentoCellBlock, MONTH_ABBR, UNPRICED_SENTENCE, YTD_TONE_CLASS, columnLabel, endColumnLabel, ytdBounds, ytdText, formatCellPercent } from '@/components/assets/andamentoCells';
import { formatSignedEuro } from '@/lib/utils/formatters';

export interface AndamentoRowsProps {
  matrix: AndamentoMatrix;
  measure: AndamentoMeasure;
  /** The month the closed row shows: the month in progress, or the period's last month with a snapshot. */
  focusMonth: MonthKey | null;
}

/** The closed row's month figure, in the measure on screen; «—» for an absence. */
function monthText(row: AndamentoRow, month: MonthKey | null, measure: AndamentoMeasure): string {
  const cell = row.cells.find((candidate) => sameMonth(candidate, month));
  if (!cell) return '—';
  if (measure === 'price') return row.priced && cell.pricePct !== null ? formatCellPercent(cell.pricePct) : '—';
  return cell.valueDelta !== null ? formatSignedEuro(cell.valueDelta, true) : '—';
}

/** The open row's months: one block a year, titled only over «Storico». */
function yearBlocks(cells: AndamentoCell[]): Array<{ year: number; cells: AndamentoCell[] }> {
  const blocks: Array<{ year: number; cells: AndamentoCell[] }> = [];
  for (const cell of cells) {
    const last = blocks[blocks.length - 1];
    if (last && last.year === cell.year) last.cells.push(cell);
    else blocks.push({ year: cell.year, cells: [cell] });
  }
  return blocks;
}

function AndamentoRowItem({ row, measure, focusMonth, matrix }: { row: AndamentoRow; measure: AndamentoMeasure; focusMonth: MonthKey | null; matrix: AndamentoMatrix }) {
  const [open, setOpen] = useState(false);
  // The panel's content mounts at the first opening and stays: a closed row downloads no chart.
  const [hasOpened, setHasOpened] = useState(false);
  const panelId = useId();
  const ytd = ytdText(row, measure, matrix.netOfTrades);
  const bounds = measure === 'price' ? ytdBounds(row, matrix) : null;
  const unpriced = measure === 'price' && !row.priced;
  const history = matrix.period === 'all';
  const endLabel = endColumnLabel(matrix);

  return (
    <li className="flex flex-col" data-andamento-row={row.id}>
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
          {row.ticker && row.ticker !== row.label && <span className="truncate font-mono text-[11px] text-muted-foreground">{row.ticker}</span>}
        </span>
        <span className="flex shrink-0 flex-col items-end" data-closed-figure="">
          <span className={cn(TILE_SUB_EYEBROW_CLASS, 'whitespace-nowrap')}>{focusMonth ? columnLabel(focusMonth, history) : 'Mese'}</span>
          <span className="font-mono text-[13px] tabular-nums text-foreground">{monthText(row, focusMonth, measure)}</span>
        </span>
        <span className="flex w-[72px] shrink-0 flex-col items-end" data-closed-figure="">
          <span className={cn(TILE_SUB_EYEBROW_CLASS, 'whitespace-nowrap')}>{endLabel}</span>
          <span className={cn('font-mono text-[13px] tabular-nums', ytd.tone ? YTD_TONE_CLASS[ytd.tone] : 'text-foreground')}>{ytd.text}</span>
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
              {bounds && <p className="text-[11px] text-muted-foreground">{endLabel} {bounds}</p>}
              {unpriced ? (
                <p className="text-[12px] text-muted-foreground">{UNPRICED_SENTENCE}.</p>
              ) : (
                yearBlocks(row.cells).map((block) => (
                  <div key={block.year} className="flex flex-col gap-1.5" data-andamento-year={history ? block.year : undefined}>
                    {history && <p className={TILE_SUB_EYEBROW_CLASS}>{block.year}</p>}
                    <ol
                      className="grid grid-cols-4 gap-x-1.5 gap-y-2"
                      aria-label={history ? `${row.label}, i mesi del ${block.year}` : `I dodici mesi di ${row.label}`}
                    >
                      {block.cells.map((cell) => (
                        <li key={cell.month} className="flex min-w-0 flex-col gap-0.5" data-andamento-cell="">
                          <span className={cn(TILE_SUB_EYEBROW_CLASS, 'text-center')}>
                            {MONTH_ABBR[cell.month - 1]}
                            {cell.inProgress && <span className="sr-only">, in corso</span>}
                          </span>
                          <AndamentoCellBlock cell={cell} measure={measure} />
                        </li>
                      ))}
                    </ol>
                  </div>
                ))
              )}
              <AndamentoLine label={row.label} measure={measure} cells={row.cells} priced={row.priced} history={history} height={160} />
            </div>
          )}
        </div>
      </div>
    </li>
  );
}

export function AndamentoRows({ matrix, measure, focusMonth }: AndamentoRowsProps) {
  return (
    <ul className="mt-2 flex flex-col divide-y divide-border" aria-label="Strumenti, mese per mese">
      {matrix.rows.map((row) => (
        <AndamentoRowItem key={row.id} row={row} measure={measure} focusMonth={focusMonth} matrix={matrix} />
      ))}
    </ul>
  );
}
