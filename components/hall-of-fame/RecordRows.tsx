import type { HallOfFameNote } from '@/types/hall-of-fame';
import type { RecordCategory, RecordEntry } from '@/lib/utils/hallOfFameSummary';
import { describePartialYearChip } from '@/lib/utils/hallOfFameNarrative';
import { cachedFormatCurrencyEUR, withTypographicMinus } from '@/lib/utils/formatters';
import { formatPercentage } from '@/lib/services/chartService';
import { signTextClass } from '@/lib/utils/metricColors';
import { cn } from '@/lib/utils';
import { TILE_SUB_EYEBROW_CLASS } from '@/components/ui/tile';
import { MonthNoteSlot, MonthNoteTrigger, NoteTrigger, type NotePrefill } from '@/components/hall-of-fame/NoteTrigger';
import { getNotesForPeriod } from '@/lib/services/hallOfFameService';
import { monthNoteViewOf, type MonthNoteView } from '@/lib/utils/monthNoteView';
import { COSTUME_PILL_RADIUS_CLASS } from '@/lib/constants/themeCostume';

interface RecordRowsProps {
  rows: RecordEntry[];
  /** Decides how the figures are set — see `readingOf` below. */
  category: RecordCategory;
  /** How many positions to draw; the rest stay in the Dettaglio's full table. */
  limit?: number;
  /** Every note of the account; a row shows a marker when one is filed under this ranking. */
  notes?: HallOfFameNote[];
  sectionKey?: HallOfFameNote['sections'][number];
  onNoteClick?: (note: HallOfFameNote, trigger: HTMLElement | null) => void;
  /** Lets a row without a note open the form with its period and ranking already written. */
  onAddNote?: (prefill: NotePrefill, trigger: HTMLElement | null) => void;
  /** The app's notes; a monthly row whose month has one shows its ring beside the user's marker. */
  monthNotes?: readonly MonthNoteView[];
  onMonthNoteClick?: (view: MonthNoteView, trigger: HTMLElement | null) => void;
  /**
   * MINIMUM width of the period column, so the bars of a board start on one vertical line. It
   * is a floor and never a ceiling: «2026 · ORA» used to be cut to «20…» inside a fixed 58px
   * (critique of 2026-09-24) — a cut year reads as no year, and the bar yields instead.
   */
  labelClassName?: string;
  ariaLabel: string;
}

/**
 * How each ranking sets its figures.
 *
 * The rule lives here once: a net-worth change is a gain or a loss and takes the sign tokens
 * with a typographic sign; an income and a COST are neither — a cost is the size of a cost, not
 * a loss (AGENTS.md → Sign tokens mean gain and loss, and nothing else) — and a savings rate keeps
 * its minus (owner, 2026-11-12) and takes no «+»: it is a proportion of the income, not a gain.
 */
function readingOf(category: RecordCategory): { signedValue: boolean; signedPercentage: boolean } {
  switch (category) {
    case 'growth':
    case 'decline':
      return { signedValue: true, signedPercentage: true };
    case 'savings':
      return { signedValue: true, signedPercentage: false };
    default:
      return { signedValue: false, signedPercentage: false };
  }
}

/**
 * The percentage beside a record: a net-worth variation signed «+»/«−»; any other — the savings
 * rate — with the typographic minus alone (`withTypographicMinus`, none on a printed zero).
 */
export function formatRecordPercentage(percentage: number, signed: boolean): string {
  const magnitude = formatPercentage(Math.abs(percentage), 1);
  if (signed) return `${percentage >= 0 ? '+' : MINUS}${magnitude}`;
  return withTypographicMinus(percentage, magnitude);
}

/**
 * The bar takes the chart slot the app already uses for that quantity: `--chart-1` for net worth
 * and for spending, `--chart-2` for money coming in and money kept. Three tiles all painted with
 * the net-worth slot would say the three rankings measure the same thing.
 */
function barColorOf(category: RecordCategory): string {
  return category === 'income' || category === 'savings' ? 'var(--chart-2)' : 'var(--chart-1)';
}

const MINUS = '−';

/**
 * The month note's column, and on touch the one 44px column of any marker, overlap the gap before them and the
 * tile's padding: at full width they did not fit beside the figures (a phone, the 3/12 tiles at 1440).
 */
const MONTH_COLUMN_CLASS = '-ml-2.5 -mr-3';
const TOUCH_COLUMN_CLASS = '[@media(pointer:coarse)]:-ml-2 [@media(pointer:coarse)]:-mr-3.5';

/** The app's note of a ranked row: monthly rows only, a yearly row has no month. */
export function monthNoteOfRow(views: readonly MonthNoteView[] | undefined, year: number, month: number | undefined): MonthNoteView | null {
  return views && month ? monthNoteViewOf(views, year, month) : null;
}

/**
 * The ranked rows of a record board: position · period · 3px bar · figure · percentage.
 *
 * The bar encodes the RANK — the leading row fills the track — so a ranking where nothing
 * dominates still reads at a glance, the same rule `RankedRows` follows for compositions. It is
 * a separate component because a record is not a share of a total: it carries a position, its
 * value can be negative, and its percentage is a variation rather than a slice.
 *
 * The period never wraps and never truncates: a period is the row's identity, and the chips
 * beside it («ORA» on the running period, «1 mese» on a partial year) are part of it.
 */
export function RecordRows({
  rows,
  category,
  limit,
  notes,
  sectionKey,
  onNoteClick,
  onAddNote,
  monthNotes,
  onMonthNoteClick,
  labelClassName,
  ariaLabel,
}: RecordRowsProps) {
  const shown = limit ? rows.slice(0, limit) : rows;
  if (shown.length === 0) return null;

  const { signedValue, signedPercentage } = readingOf(category);
  const barColor = barColorOf(category);
  const maxValue = Math.max(...shown.map((row) => Math.abs(row.value)), 0);
  const labelWidth = labelClassName ?? 'min-w-[72px]';
  const holdsMonthSlot = Boolean(onMonthNoteClick) && shown.some((row) => monthNoteOfRow(monthNotes, row.year, row.month));

  // On touch a row draws one marker at most, the user's note or the ring (the «+» is a mouse gesture).
  const hasUserNote = (row: (typeof shown)[number]) =>
    Boolean(notes && sectionKey && getNotesForPeriod(notes, sectionKey, row.year, row.month).length > 0);
  const hasTouchMarker = (row: (typeof shown)[number]) =>
    hasUserNote(row) || Boolean(onMonthNoteClick && monthNoteOfRow(monthNotes, row.year, row.month));
  const holdsTouchSlot = shown.some(hasTouchMarker);

  // Without a «+» (demo) the user's marker holds no place on the other rows: a slot does.
  const holdsNoteSlot = !onAddNote && shown.some(hasUserNote);

  const columnClass = cn(holdsMonthSlot && MONTH_COLUMN_CLASS, TOUCH_COLUMN_CLASS);

  return (
    <ul className="flex flex-col divide-y divide-border" aria-label={ariaLabel}>
      {shown.map((row, index) => {
        const partial = describePartialYearChip(row);
        const monthNote = monthNoteOfRow(monthNotes, row.year, row.month);
        return (
          <li key={row.key} className={cn('group flex items-center gap-2.5 py-[9px]', holdsTouchSlot && '[@media(pointer:coarse)]:gap-2')}>
            <span className="w-[14px] shrink-0 font-mono text-[11px] tabular-nums text-muted-foreground">
              {index + 1}
            </span>

            <span className={cn('flex shrink-0 items-center gap-1.5 whitespace-nowrap text-[13px] text-foreground', labelWidth)}>
              <span>{row.label}</span>
              {row.isCurrent && <span className={cn(TILE_SUB_EYEBROW_CLASS, 'shrink-0')}>ora</span>}
              {partial && <span className={cn(TILE_SUB_EYEBROW_CLASS, 'shrink-0 normal-case tracking-normal')}>{partial}</span>}
            </span>

            <div className={cn(
                'h-[3px] min-w-[28px] flex-1 overflow-hidden bg-muted',
                holdsMonthSlot && 'min-w-3',
                holdsTouchSlot && '[@media(pointer:coarse)]:min-w-3',
                COSTUME_PILL_RADIUS_CLASS,
              )} role="presentation">
              <div
                className={cn('h-full', COSTUME_PILL_RADIUS_CLASS)}
                style={{
                  width: `${maxValue > 0 ? (Math.abs(row.value) / maxValue) * 100 : 0}%`,
                  background: barColor,
                }}
              />
            </div>

            <span
              className={cn(
                'shrink-0 text-right font-mono text-[13px] tabular-nums',
                signedValue ? signTextClass(row.value) : 'text-foreground',
              )}
            >
              {signedValue && (row.value >= 0 ? '+' : MINUS)}
              {cachedFormatCurrencyEUR(Math.abs(row.value), true)}
            </span>

            {row.percentage !== null && (
              <span className="w-[46px] shrink-0 text-right font-mono text-[11px] tabular-nums text-muted-foreground">
                {formatRecordPercentage(row.percentage, signedPercentage)}
              </span>
            )}

            {notes && sectionKey && onNoteClick && (
              <NoteTrigger
                notes={notes}
                sectionKey={sectionKey}
                year={row.year}
                month={row.month}
                onNoteClick={onNoteClick}
                onAddNote={onAddNote}
                className={TOUCH_COLUMN_CLASS}
              />
            )}

            {((holdsMonthSlot && !monthNote) || (holdsNoteSlot && !hasUserNote(row)) || (holdsTouchSlot && !hasTouchMarker(row))) && (
              <MonthNoteSlot
                mouse={(holdsMonthSlot && !monthNote) || (holdsNoteSlot && !hasUserNote(row))}
                touch={holdsTouchSlot && !hasTouchMarker(row)}
                className={columnClass}
              />
            )}
            {monthNote && onMonthNoteClick && (
              <MonthNoteTrigger
                view={monthNote}
                onOpen={onMonthNoteClick}
                className={columnClass}
                // On touch the user's own marker is the one drawn (the «+» is already a mouse gesture there).
                hiddenOnTouch={hasUserNote(row)}
              />
            )}
          </li>
        );
      })}
    </ul>
  );
}
