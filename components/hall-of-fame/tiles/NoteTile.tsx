'use client';

import { Circle, NotebookPen, Plus } from 'lucide-react';
import type { HallOfFameNote } from '@/types/hall-of-fame';
import type { NotesSummary } from '@/lib/utils/hallOfFameSummary';
import type { Narrative } from '@/lib/utils/narrative';
import { describeClosedNotesAside } from '@/lib/utils/hallOfFameNarrative';
import { Button } from '@/components/ui/button';
import { Tile, TILE_SUB_EYEBROW_CLASS, type TileCollapse } from '@/components/ui/tile';
import { AI_GENERATED_EYEBROW_CLASS } from '@/lib/constants/aiAccent';
import { describeMonthNoteName, describeMonthNotesEyebrow, type MonthNoteView } from '@/lib/utils/monthNoteView';
import { cn } from '@/lib/utils';

interface NoteTileProps {
  reading: Narrative;
  summary: NotesSummary;
  /** Looked up by id when a row is opened — the row carries the display shape, not the record. */
  notes: HallOfFameNote[];
  onOpenNote: (note: HallOfFameNote, trigger: HTMLElement | null) => void;
  onAddNote: (trigger: HTMLElement | null) => void;
  disabled: boolean;
  /** The row below `desktop:` (`useMobileSections().collapse(id)`); `undefined` at 1440. */
  collapse?: TileCollapse;
  /** The app's notes, newest month first; empty draws no block. */
  monthNotes: readonly MonthNoteView[];
  /** Their read failed with nothing to show: one line says so. */
  monthNotesFailed: boolean;
  onRetryMonthNotes: () => void;
  onOpenMonthNote: (view: MonthNoteView, trigger: HTMLElement | null) => void;
}

const ROW_CLASS =
  'flex min-h-[44px] w-full items-start gap-3 py-[11px] text-left transition-colors hover:bg-muted/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring desktop:-mx-2 desktop:min-h-0 desktop:w-[calc(100%+16px)] desktop:rounded-md desktop:px-2';

/**
 * «Cosa è successo in quei mesi?» — the notes the user filed on their own records, then the app's own on the months that jolted.
 *
 * A note survives the ranking it was written for: it stays in this tile even after its period
 * drops out of the top twenty, which is why the tile lists notes rather than decorating rows.
 * The markers on the ranked rows are the other half of the same feature.
 */
export function NoteTile({
  reading,
  summary,
  notes,
  onOpenNote,
  onAddNote,
  disabled,
  collapse,
  monthNotes,
  monthNotesFailed,
  onRetryMonthNotes,
  onOpenMonthNote,
}: NoteTileProps) {
  return (
    <Tile
      eyebrow="Note"
      collapse={collapse}
      asideWhenClosed={describeClosedNotesAside(summary, monthNotes.length)}
      aside={
        <Button
          variant="ghost"
          onClick={(event) => onAddNote(event.currentTarget)}
          disabled={disabled}
          className="h-7 gap-1.5 px-2 text-[11px] text-muted-foreground hover:text-foreground max-desktop:h-11 max-desktop:px-3 max-desktop:text-[13px]"
          aria-label={disabled ? 'Aggiungi una nota — non disponibile in modalità demo' : 'Aggiungi una nota'}
        >
          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
          Aggiungi
        </Button>
      }
      reading={reading}
      ariaLabel="Note sui record"
    >
      {summary.rows.length === 0 ? (
        <p className="mt-3 text-[13px] text-muted-foreground">
          Una nota spiega un record: cosa è successo quel mese, e perché la cifra è quella.
        </p>
      ) : (
        <ul className="mt-2.5 flex flex-col divide-y divide-border" aria-label="Le tue note">
          {summary.rows.map((row) => {
            const note = notes.find((candidate) => candidate.id === row.id);
            return (
              <li key={row.id}>
                <button
                  type="button"
                  onClick={(event) => note && onOpenNote(note, event.currentTarget)}
                  aria-label={`Nota di ${row.longLabel}: ${row.text}`}
                  className={ROW_CLASS}
                >
                  <NotebookPen className="mt-0.5 h-3.5 w-3.5 shrink-0 text-warning-foreground" aria-hidden="true" />
                  {/* Below desktop the three columns stack: a 390px row has no space for them side by side. */}
                  <span className="flex min-w-0 flex-1 flex-col gap-1 desktop:flex-row desktop:items-baseline desktop:gap-3">
                    <span className="flex min-w-0 shrink-0 items-baseline gap-2 desktop:w-[240px]">
                      {/* The period is the row's identity: it never wraps («mar / 2024» did, measured 39px tall
                          beside 20px rows on 2026-09-24); the ranking names beside it yield instead. */}
                      <span className="whitespace-nowrap font-mono text-[13px] tabular-nums text-foreground">{row.label}</span>
                      <span className="truncate text-[11px] text-muted-foreground">
                        {row.sectionLabels.join(' · ')}
                      </span>
                    </span>
                    <span className="min-w-0 text-[13px] leading-[1.45] text-foreground">{row.text}</span>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}

      {monthNotesFailed ? (
        <p role="status" className="mt-4 text-[13px] text-muted-foreground">
          Le note dell{"'"}app sui mesi movimentati non si sono caricate.{' '}
          <button type="button" onClick={onRetryMonthNotes} className="underline underline-offset-2 hover:text-foreground">
            Riprova
          </button>
        </p>
      ) : (
        monthNotes.length > 0 && (
          <div className="mt-4">
            <h4 className={TILE_SUB_EYEBROW_CLASS}>{describeMonthNotesEyebrow(monthNotes.length)}</h4>
            <ul className="mt-1.5 flex flex-col divide-y divide-border" aria-label="Mesi annotati dall'app">
              {monthNotes.map((view) => (
                <li key={view.periodKey}>
                  <button
                    type="button"
                    onClick={(event) => onOpenMonthNote(view, event.currentTarget)}
                    aria-label={`${describeMonthNoteName(view)}: ${view.headline}`}
                    className={ROW_CLASS}
                  >
                    <Circle
                      className={cn('mt-0.5 h-3.5 w-3.5 shrink-0', view.accented ? AI_GENERATED_EYEBROW_CLASS : 'text-muted-foreground')}
                      aria-hidden="true"
                    />
                    <span className="flex min-w-0 flex-1 flex-col gap-1 desktop:flex-row desktop:items-baseline desktop:gap-3">
                      <span className="shrink-0 whitespace-nowrap font-mono text-[13px] tabular-nums text-foreground desktop:w-[240px]">{view.period}</span>
                      <span className="line-clamp-2 min-w-0 text-[13px] leading-[1.45] text-foreground">{view.headline}</span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )
      )}

      <div className="mt-auto border-t border-border pt-3.5">
        {/* A full-width tile: the footer keeps a readable measure instead of running 200 characters a line. */}
        <p className="max-w-[72ch] text-[11px] leading-[1.5] text-muted-foreground">
          Una nota può valere su più classifiche, e resta anche quando il periodo esce dalla top venti.
        </p>
      </div>
    </Tile>
  );
}
