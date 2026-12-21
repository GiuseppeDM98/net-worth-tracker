'use client';

import { Circle, NotebookPen, Plus } from 'lucide-react';
import type { HallOfFameNote, HallOfFameSectionKey } from '@/types/hall-of-fame';
import { getNotesForPeriod } from '@/lib/services/hallOfFameService';
import { describeNotePeriod } from '@/lib/utils/hallOfFameNarrative';
import { AI_GENERATED_EYEBROW_CLASS } from '@/lib/constants/aiAccent';
import { describeMonthNoteName, type MonthNoteView } from '@/lib/utils/monthNoteView';
import { cn } from '@/lib/utils';

/** What a row hands the note form: the period and the ranking it was opened from. */
export interface NotePrefill {
  year: number;
  month?: number;
  section: HallOfFameSectionKey;
}

interface NoteTriggerProps {
  notes: HallOfFameNote[];
  sectionKey: HallOfFameSectionKey;
  year: number;
  /** Absent on a yearly row — a note is filed with `month: undefined` there. */
  month?: number;
  onNoteClick: (note: HallOfFameNote, trigger: HTMLElement | null) => void;
  /**
   * Opens the note form with the row's period and ranking already written. Without it a row
   * with no note renders nothing: the tile stays a reading surface.
   */
  onAddNote?: (prefill: NotePrefill, trigger: HTMLElement | null) => void;
  /**
   * Always drawn, instead of fading in on hover. The Dettaglio's table has a «Nota» column: a
   * header that promises a marker only a mouse can reveal promises an empty column.
   */
  alwaysVisible?: boolean;
  className?: string;
}

/**
 * The 44px-on-touch, 28px-on-pointer box of every marker: a row is 47px tall on a phone, so the
 * thumb target fits it. The 28px is this row's own exception, gated on the POINTER and not on the
 * width: doc/guide/accessibilita.md § Accessibility names `h-11 → desktop:h-8` as the idiom and `desktop:h-7` as
 * never a target.
 */
const MARKER_CLASS =
  'flex h-7 w-7 shrink-0 items-center justify-center rounded-md transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring [@media(pointer:coarse)]:h-11 [@media(pointer:coarse)]:w-11';

/** Hidden until the row is hovered or focused with a mouse; on touch it is always there. */
const HOVER_ONLY_CLASS =
  '[@media(pointer:fine)]:opacity-0 [@media(pointer:fine)]:group-focus-within:opacity-100 [@media(pointer:fine)]:group-hover:opacity-100';

/**
 * The marker on a ranked row: a note to read when the period has one, «aggiungi» when it has
 * none and the row can open the form.
 *
 * A row with a note keeps its marker visible on touch (a hover-only affordance is invisible on
 * a phone) while fading in on hover with a mouse. The «add» affordance follows the same rule
 * where the caller asks for it — on the tiles it shows on hover and focus only under a mouse,
 * because twenty «+» on every ranked row of a phone would be chrome; the Dettaglio's table
 * draws it always, in its «Nota» column, so touch has one place to add a note from a row.
 *
 * The amber is `--warning-foreground`, the app's semantic amber; a chart slot is not a text
 * colour (AGENTS.md → Layout and Color Tokens).
 */
export function NoteTrigger({
  notes,
  sectionKey,
  year,
  month,
  onNoteClick,
  onAddNote,
  alwaysVisible = false,
  className,
}: NoteTriggerProps) {
  const matching = getNotesForPeriod(notes, sectionKey, year, month);
  const period = describeNotePeriod(year, month);

  if (matching.length === 0) {
    if (!onAddNote) return null;
    return (
      <button
        type="button"
        onClick={(event) => onAddNote({ year, month, section: sectionKey }, event.currentTarget)}
        aria-label={`Aggiungi una nota a ${period}`}
        className={cn(
          MARKER_CLASS,
          'text-muted-foreground hover:text-foreground',
          !alwaysVisible && HOVER_ONLY_CLASS,
          // On the tiles the add affordance is a mouse gesture: on touch the Dettaglio has it.
          !alwaysVisible && '[@media(pointer:coarse)]:hidden',
          className,
        )}
      >
        <Plus className="h-3.5 w-3.5" aria-hidden="true" />
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={(event) => onNoteClick(matching[0], event.currentTarget)}
      aria-label={
        matching.length > 1 ? `Leggi le ${matching.length} note di ${period}` : `Leggi la nota di ${period}`
      }
      className={cn(MARKER_CLASS, 'text-warning-foreground', !alwaysVisible && HOVER_ONLY_CLASS, className)}
    >
      <NotebookPen className="h-3.5 w-3.5" aria-hidden="true" />
    </button>
  );
}

/**
 * Holds a marker's place on a row without one, so the columns of a list stay aligned: under a mouse the ring's
 * (`mouse`, 28px), under a thumb the one 44px marker another row of the list draws (`touch`).
 */
export function MonthNoteSlot({ mouse, touch = false, className }: { mouse: boolean; touch?: boolean; className?: string }) {
  return (
    <span
      aria-hidden="true"
      data-month-note-slot
      className={cn(
        'shrink-0',
        mouse ? 'w-7' : 'hidden',
        touch ? '[@media(pointer:coarse)]:block [@media(pointer:coarse)]:w-11' : '[@media(pointer:coarse)]:hidden',
        className,
      )}
    />
  );
}

interface MonthNoteTriggerProps {
  view: MonthNoteView;
  onOpen: (view: MonthNoteView, trigger: HTMLElement | null) => void;
  /** On touch a row draws one marker: the user's own note, or «+», wins. */
  hiddenOnTouch: boolean;
  alwaysVisible?: boolean;
  className?: string;
}

/**
 * The marker of the month's note (doc/guide/nota-ai.md): a hollow ring, in the AI's accent only
 * while the model's text is untouched (DESIGN.md → The AI-Accent Rule).
 */
export function MonthNoteTrigger({ view, onOpen, hiddenOnTouch, alwaysVisible = false, className }: MonthNoteTriggerProps) {
  return (
    <button
      type="button"
      onClick={(event) => onOpen(view, event.currentTarget)}
      aria-label={describeMonthNoteName(view)}
      data-month-note-marker={view.periodKey}
      className={cn(
        MARKER_CLASS,
        view.accented ? AI_GENERATED_EYEBROW_CLASS : 'text-muted-foreground',
        !alwaysVisible && HOVER_ONLY_CLASS,
        hiddenOnTouch && '[@media(pointer:coarse)]:hidden',
        className,
      )}
    >
      <Circle className="h-3.5 w-3.5" aria-hidden="true" />
    </button>
  );
}
