/**
 * One cell of Patrimonio › Andamento, the same at every width: the table's `<td>` at 1440 and the 4 × 3
 * grid of an opened row below it draw it through `AndamentoCellBlock` (2026-11-29).
 *
 * Both measures print their figure on a card-coloured chip inside the heat scale's fill: «Prezzo %»
 * the unit price's change, «Valore €» the value's change net of the month's trades, coloured by that
 * gain in percent (owner, 2026-11-29), with a dot on a month with trades. Three absences stay three cells (The Absence-Has-Three-Names Rule): no snapshot that
 * month (the muted surface, titled), not held that month (nothing), held without a month before it
 * («—», titled).
 */
import { isPeriodBase, sameMonth, type AndamentoCell, type AndamentoMatrix, type AndamentoMeasure, type AndamentoRow, type MonthKey } from '@/lib/utils/andamentoMatrix';
import { heatmapCellStyle } from '@/components/ui/heatmap-scale';
import { MONTH_NAMES } from '@/lib/constants/months';
import { formatEuroMinus, formatNumberIt, formatSignedEuro, formatSignedPercentIt, printedSign } from '@/lib/utils/formatters';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { cn } from '@/lib/utils';
import { describeDayStep, type DayStep, type LineUnit } from '@/lib/utils/andamentoDaily';

/** «Gen» … «Dic». */
export const MONTH_ABBR = MONTH_NAMES.map((name) => name.slice(0, 3));

/** A column's name: «Gen» in one year, «Gen 25» across the history. */
export function columnLabel(key: MonthKey, history: boolean): string {
  const month = MONTH_ABBR[key.month - 1];
  return history ? `${month} ${String(key.year).slice(2)}` : month;
}

export const NO_SNAPSHOT_TITLE = 'nessuno snapshot';
export const NO_BASE_TITLE = 'nessun mese prima';
export const TRADED_LABEL = 'operazioni nel mese';
export const UNPRICED_SENTENCE = 'Senza prezzo di mercato: guarda il Valore €';
export const STALE_TITLE = 'valore non aggiornato';
export const INCOMPLETE_TITLE = 'versamenti incompleti';

/** «+1,2», «−0,4», «0,0» — a cell's percent, one decimal, signed on the printed value, no «%». */
export function formatCellPercent(pct: number): string {
  const sign = printedSign(pct, 1);
  const magnitude = formatNumberIt(Math.abs(pct), 1);
  return sign > 0 ? `+${magnitude}` : sign < 0 ? `−${magnitude}` : magnitude;
}

/**
 * The figure never sits on the fill itself: on a chip of the tile's own surface, in the foreground,
 * with the fill showing around it. No ink reaches AA on every palette's fill — with the better of
 * foreground and background on each step, 11 of the 16 theme blocks stayed under 4,5 (Retro Arcade
 * dark at 2,49) — while the foreground on the card is AA everywhere (owner, 2026-11-29).
 */
const FIGURE_CHIP_CLASS = 'rounded-[2px] bg-card px-1 leading-[18px] text-foreground';

// The chip radius of Rendimenti's heatmap cells: the same scale, the same block.
const BLOCK_CLASS =
  'flex h-8 w-full items-center justify-center rounded-[var(--costume-control-chip-radius,3px)] px-1 font-mono text-[12px] tabular-nums motion-safe:transition-colors motion-safe:duration-300';

/**
 * What a month with trades says on hover (owner, 2026-11-29): the euro sold and bought at the trades'
 * prices, and the gross change the net figure comes from. Null when the month has no trade with an amount.
 */
export function describeMonthTrades(cell: Pick<AndamentoCell, 'traded' | 'soldEur' | 'boughtEur' | 'grossValueDelta'>): { trades: string; gross: string | null } | null {
  if (!cell.traded || (cell.soldEur <= 0 && cell.boughtEur <= 0)) return null;
  const parts: string[] = [];
  if (cell.soldEur > 0) parts.push(`Venduti ${formatEuroMinus(cell.soldEur)}`);
  if (cell.boughtEur > 0) parts.push(`Comprati ${formatEuroMinus(cell.boughtEur)}`);
  return {
    trades: parts.join(' · '),
    gross: cell.grossValueDelta !== null ? `Variazione lorda ${formatSignedEuro(cell.grossValueDelta, true)}` : null,
  };
}

/** The block inside a cell, for the measure on screen; a month with trades opens the app's tooltip on hover, in both measures. */
/** The days of one cell (owner, 2026-11-30): what the strip under its figure draws. */
export interface CellStrip {
  steps: readonly DayStep[];
  unit: LineUnit;
  /** A class's days take no red or green (owner, 2026-11-23): one ink, darker when the weight rose. */
  neutral?: boolean;
}

/** Where a cell finds its days: by the row's key and the month. */
export type StripSource = (rowKey: string, year: number, month: number) => CellStrip | undefined;

/** A row's strips by `YYYY-MM`, each built ONCE: with three years of days a new object per cell redrew thousands of squares at every selection (2027-01-01). */
export type CellStrips = ReadonlyMap<string, CellStrip>;

export function cellStrips(months: ReadonlyMap<string, readonly DayStep[]>, look: Omit<CellStrip, 'steps'>): CellStrips {
  return new Map([...months].map(([key, steps]) => [key, { ...look, steps }]));
}

const NO_DAYS: CellStrip = { steps: [], unit: 'price' };

/**
 * The strips as the cells ask for them. `level`: in a table row where only some months have days, the others hold
 * the strip's height, so that the row's figures stay on one line (a past year and «Storico» at `desktop:`).
 */
export function stripSource(byRow: ReadonlyMap<string, CellStrips>, level: boolean): StripSource {
  return (rowKey, year, month) => {
    const strips = byRow.get(rowKey);
    return strips?.get(`${year}-${String(month).padStart(2, '0')}`) ?? (level && strips && strips.size > 0 ? NO_DAYS : undefined);
  };
}

const STEP_CLASS = {
  coloured: { up: 'bg-positive', down: 'bg-destructive', flat: 'bg-muted-foreground/30' },
  neutral: { up: 'bg-foreground/70', down: 'bg-foreground/25', flat: 'bg-muted-foreground/20' },
} as const;

/**
 * One square per day the archive holds in the month, green when the day rose on the point before, red when it
 * fell, grey when it did not move, was the first, or had trades on a value. Hover names the day; a screen
 * reader gets the count. No day name and no number on the squares (owner, 2026-11-30).
 */
export function DayStrip({ strip }: { strip: CellStrip }) {
  if (strip.steps.length === 0) return <div className="mt-1 h-1.5" aria-hidden="true" />;
  const tones = strip.neutral ? STEP_CLASS.neutral : STEP_CLASS.coloured;
  const up = strip.steps.filter((step) => step.direction === 'up').length;
  const down = strip.steps.filter((step) => step.direction === 'down').length;
  return (
    <div
      className="mt-1 flex h-1.5 w-full items-stretch justify-center gap-px"
      role="img"
      aria-label={`${strip.steps.length} giorni: ${up} al rialzo, ${down} al ribasso`}
      data-day-strip=""
    >
      {strip.steps.map((step) => (
        <span key={step.iso} className={cn('max-w-[4px] flex-1 rounded-[1px]', tones[step.direction])} title={describeDayStep(step, strip.unit)} data-day={step.direction} />
      ))}
    </div>
  );
}

export function AndamentoCellBlock({ cell, measure, strip }: { cell: AndamentoCell; measure: AndamentoMeasure; strip?: CellStrip }) {
  const body = <AndamentoCellBody cell={cell} measure={measure} />;
  // The strip sits BESIDE the block, never inside it: the block is the tooltip's trigger and the table's `td > span`.
  return strip ? (
    <>
      {body}
      <DayStrip strip={strip} />
    </>
  ) : (
    body
  );
}

function AndamentoCellBody({ cell, measure }: { cell: AndamentoCell; measure: AndamentoMeasure }) {
  const trades = describeMonthTrades(cell);
  const block = cellBlock(cell, measure, trades);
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

function cellBlock(cell: AndamentoCell, measure: AndamentoMeasure, trades: ReturnType<typeof describeMonthTrades>) {
  if (!cell.snapshot) return <span className={BLOCK_CLASS} style={heatmapCellStyle(null)} title={NO_SNAPSHOT_TITLE} data-absence="snapshot" />;
  if (!cell.held) return <span className={BLOCK_CLASS} data-absence="held" />;
  // A pension fund's month, net of its contributions (owner, 2026-11-30): moved by its contributions alone, or not measurable — a «—» that says why.
  if (cell.stale || cell.incomplete) {
    const title = cell.stale ? STALE_TITLE : INCOMPLETE_TITLE;
    return (
      <span className={cn(BLOCK_CLASS, 'text-muted-foreground')} title={title} data-absence={cell.stale ? 'stale' : 'incomplete'}>
        —<span className="sr-only"> {title}</span>
      </span>
    );
  }
  // A screen reader reads the month's trades in the cell; a mouse reads them in the tooltip.
  const spoken = trades ? (
    <span className="sr-only">
      , {TRADED_LABEL}: {trades.trades}
      {trades.gross && `, ${trades.gross.toLowerCase()}`}
    </span>
  ) : cell.traded ? (
    <span className="sr-only">, {TRADED_LABEL}</span>
  ) : null;

  if (measure === 'price') {
    if (cell.pricePct === null) {
      return (
        <span className={cn(BLOCK_CLASS, 'text-muted-foreground')} title={trades ? undefined : NO_BASE_TITLE} data-absence="base" data-traded={cell.traded ? '' : undefined}>
          —{spoken}
        </span>
      );
    }
    return (
      <span className={BLOCK_CLASS} style={heatmapCellStyle(cell.pricePct)} data-figure="" data-traded={cell.traded ? '' : undefined}>
        <span className={FIGURE_CHIP_CLASS}>{formatCellPercent(cell.pricePct)}</span>
        {spoken}
      </span>
    );
  }

  if (cell.valueDelta === null) {
    return (
      <span className={cn(BLOCK_CLASS, 'text-muted-foreground')} title={trades ? undefined : NO_BASE_TITLE} data-absence="base" data-traded={cell.traded ? '' : undefined}>
        —{spoken}
      </span>
    );
  }
  return (
    <span
      className={BLOCK_CLASS}
      // A gross change (the Registro unread) has no percent: a plain cell, never the scale's «nessun dato» surface.
      style={cell.valuePct !== null ? heatmapCellStyle(cell.valuePct) : undefined}
      title={cell.traded && !trades ? TRADED_LABEL : undefined}
      data-figure=""
      data-traded={cell.traded ? '' : undefined}
    >
      <span className={cn(FIGURE_CHIP_CLASS, 'flex items-center gap-1 whitespace-nowrap')}>
        {cell.traded && <span aria-hidden="true">•</span>}
        {formatSignedEuro(cell.valueDelta, true)}
        {spoken}
      </span>
    </span>
  );
}

/**
 * The end column — the year to date, or «Da sempre» — in the measure on screen; «—» without one. Both
 * carry their sign token, but a gross euro figure (`netOfTrades: false`) includes the purchases and takes none (2026-11-29).
 */
export function ytdText(row: AndamentoRow, measure: AndamentoMeasure, netOfTrades: boolean): { text: string; tone: 'positive' | 'negative' | null } {
  const figure = measure === 'value' ? row.ytdValueDelta : row.ytdPricePct;
  if (figure === null) return { text: '—', tone: null };
  const sign = measure === 'value' ? printedSign(figure, 0) : printedSign(figure, 1);
  const text = measure === 'value' ? formatSignedEuro(figure, true) : formatSignedPercentIt(figure, 1);
  if (measure === 'value' && !netOfTrades) return { text, tone: null };
  return { text, tone: sign > 0 ? 'positive' : sign < 0 ? 'negative' : null };
}

/** The end column's name: «YTD» over a year, «Da sempre» over the history. */
export function endColumnLabel(matrix: Pick<AndamentoMatrix, 'period'>): string {
  return matrix.period === 'all' ? 'Da sempre' : 'YTD';
}

/**
 * Under the price's end column: «da giu» when it starts after the period's base (the previous December,
 * or the history's first month), «fino a mag» when the instrument left before the period's last snapshot.
 */
export function ytdBounds(row: AndamentoRow, matrix: Pick<AndamentoMatrix, 'period' | 'columns' | 'months'>): string | null {
  if (row.ytdPricePct === null) return null;
  const history = matrix.period === 'all';
  const last = matrix.months.length > 0 ? matrix.months[matrix.months.length - 1] : null;
  const parts: string[] = [];
  if (row.ytdFrom && !isPeriodBase(matrix, row.ytdFrom)) parts.push(`da ${columnLabel(row.ytdFrom, history).toLowerCase()}`);
  if (row.ytdTo && last && !sameMonth(row.ytdTo, last)) parts.push(`fino a ${columnLabel(row.ytdTo, history).toLowerCase()}`);
  return parts.length > 0 ? parts.join(' · ') : null;
}

export const YTD_TONE_CLASS = { positive: 'text-positive', negative: 'text-destructive' } as const;
