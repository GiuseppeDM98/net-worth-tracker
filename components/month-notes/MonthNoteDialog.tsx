'use client';

import { useId, useState, type MouseEvent, type RefObject } from 'react';
import { toast } from 'sonner';
import { MonthNoteReading } from '@/components/month-notes/MonthNoteReading';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { ResponsiveModal } from '@/components/ui/responsive-modal';
import { useRowActionsHeld } from '@/components/ui/row-actions-hold';
import { Textarea } from '@/components/ui/textarea';
import type { MonthNoteActions } from '@/lib/hooks/useMonthNotes';
import { mayHaveLanded } from '@/lib/services/monthNotesService';
import { describeWriteError } from '@/lib/utils/dialogNarrative';
import { MONTH_NOTE_EDIT_MAX_CHARS, type MonthNoteView } from '@/lib/utils/monthNoteView';

/** The toast is the only way back from a removal: sonner's four seconds are short for a screen reader. */
const REMOVED_TOAST_MS = 10_000;

interface MonthNoteDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Null once the note is removed: the dialog goes on showing the last one it was given. */
  view: MonthNoteView | null;
  /** `monthNoteEditSeed(note)`: what «Modifica» opens with. */
  seed: string;
  /** The page's name in the eyebrow: «Hall of Fame», «Storico». */
  context: string;
  actions: MonthNoteActions;
  returnFocusTo?: RefObject<HTMLElement | null>;
}

/** One month's note, read; then rewritten in place or removed. A failed edit or removal speaks here, not in a toast. */
export function MonthNoteDialog({ open, onOpenChange, view, seed, context, actions, returnFocusTo }: MonthNoteDialogProps) {
  const held = useRowActionsHeld();
  const textId = useId();
  const [mode, setMode] = useState<'reading' | 'editing'>('reading');
  const [text, setText] = useState(seed);
  // What the editing started from: a reread that changes the note under it neither lights nor dims «Salva».
  const [startedFrom, setStartedFrom] = useState(seed);
  const [failure, setFailure] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  // A removal told as failed whose outcome is unknown: it outlives `failure`, which «Modifica» clears.
  const [hasUnsettledRemoval, setHasUnsettledRemoval] = useState(false);
  const [clicked, setClicked] = useState<'close' | 'remove' | 'edit' | null>(null);
  const [lastView, setLastView] = useState(view);
  const [wasOpen, setWasOpen] = useState(open);

  // Settled during render. The host's view turns null when the note goes away (removed here, or by another
  // member while this is open): the last one stays on screen. It is
  // never cleared: `onExitComplete` also comes when a rotation swaps the drawer for the dialog, with the user typing.
  const isOpening = open && !wasOpen;
  const isAnotherMonth = view !== null && view.periodKey !== lastView?.periodKey;
  if (open !== wasOpen) setWasOpen(open);
  if (isOpening ? view !== lastView : view !== null && view !== lastView) setLastView(view);
  if (isOpening || isAnotherMonth) {
    setMode('reading');
    setText(seed);
    setFailure(null);
    setHasUnsettledRemoval(false);
    setClicked(null);
  }

  const shown = view ?? lastView;
  if (!shown) return null;
  const { periodKey } = shown;

  const trimmed = text.trim();
  const canSave = trimmed !== '' && trimmed !== startedFrom.trim();
  const isEditing = mode === 'editing';
  // Removed by another member, or by a removal that landed past its deadline.
  const isGone = open && !busy && view === null && !isEditing;

  const offerUndo = () => toast('Nota rimossa', { duration: REMOVED_TOAST_MS, action: { label: 'Annulla', onClick: undoRemoval } });

  const close = () => {
    onOpenChange(false);
    // This removal was told as failed, and the note went away all the same.
    if (view === null && hasUnsettledRemoval) offerUndo();
  };

  /**
   * The second click of a double one that began elsewhere, on «Annulla» or «Salva»: the reading footer has just taken its
   * place, with «Rimuovi» or «Modifica» under the pointer on a desktop and «Chiudi» under the finger on a phone. One that began on
   * the same button is a retry, unless the window is already leaving: its buttons take clicks to the end of the exit.
   */
  const isStrayClick = (event: MouseEvent<HTMLButtonElement>, target: 'close' | 'remove' | 'edit') => {
    if (!open) return true;
    if (event.detail > 1) return clicked !== target;
    setClicked(target);
    return false;
  };

  const startEditing = (event: MouseEvent<HTMLButtonElement>) => {
    if (isStrayClick(event, 'edit')) return;
    // Seeded here and not only at the opening: a reread may have brought another member's text meanwhile.
    setText(seed);
    setStartedFrom(seed);
    setFailure(null);
    setClicked(null);
    setMode('editing');
  };

  const stopEditing = () => {
    setFailure(null);
    setMode('reading');
  };

  const save = async () => {
    if (!open) return;
    setBusy(true);
    setFailure(null);
    try {
      await actions.edit(periodKey, text);
      // The note is there, with this text: the removal told as failed had not landed, and its «Annulla» is owed no more.
      setHasUnsettledRemoval(false);
      setMode('reading');
      toast.success('Nota salvata');
    } catch (error) {
      setFailure(describeWriteError(error));
    }
    setBusy(false);
  };

  const undoRemoval = () => {
    actions.restore(periodKey).catch(() =>
      // Pressing «Annulla» closed its toast: this one carries the way back.
      toast.error('Non è stato possibile ripristinare la nota: riprova.', { duration: REMOVED_TOAST_MS, action: { label: 'Riprova', onClick: undoRemoval } }),
    );
  };

  const remove = async (event: MouseEvent<HTMLButtonElement>) => {
    if (isStrayClick(event, 'remove')) return;
    setBusy(true);
    setFailure(null);
    try {
      await actions.remove(periodKey);
      onOpenChange(false);
      offerUndo();
    } catch (error) {
      if (mayHaveLanded(error)) setHasUnsettledRemoval(true);
      setFailure(describeWriteError(error));
    }
    setBusy(false);
  };

  const idleReading = isEditing ? "Il titolo e le cifre restano dell'app: qui cambi il testo." : null;
  const reading = isGone ? 'Questa nota è stata rimossa.' : failure ? { narrative: [{ text: failure }], tone: 'negative' as const } : idleReading;

  return (
    <ResponsiveModal
      open={open}
      onClose={close}
      // A write in flight keeps the window: its failure has nowhere else to speak.
      dismissible={!busy}
      width="md"
      eyebrow={`${context} · ${shown.period}`}
      title={isEditing ? `Modifica la nota di ${shown.period.toLowerCase()}` : 'Nota del mese'}
      reading={reading}
      returnFocusTo={returnFocusTo}
      footer={
        isEditing ? (
          <>
            <Button key="cancel" type="button" variant="outline" onClick={stopEditing} disabled={busy}>
              Annulla
            </Button>
            <Button key="save" type="button" onClick={save} disabled={!canSave || busy || held}>
              Salva
            </Button>
          </>
        ) : (
          <>
            <Button key="close" type="button" variant="ghost" onClick={(event) => !isStrayClick(event, 'close') && close()} disabled={busy}>
              Chiudi
            </Button>
            <Button key="remove" type="button" variant="ghost" onClick={remove} disabled={busy || held || isGone}>
              Rimuovi
            </Button>
            <Button key="edit" type="button" variant="outline" onClick={startEditing} disabled={busy || held || isGone}>
              Modifica
            </Button>
          </>
        )
      }
    >
      {isEditing ? (
        <div className="flex flex-col gap-3">
          <p className="break-words text-[14px] font-semibold leading-[1.45] text-card-foreground">{shown.headline}</p>
          <div className="flex flex-col gap-2">
            <Label htmlFor={textId}>Testo della nota</Label>
            <Textarea
              id={textId}
              autoFocus
              rows={6}
              value={text}
              maxLength={MONTH_NOTE_EDIT_MAX_CHARS}
              onChange={(event) => setText(event.target.value)}
              disabled={busy}
            />
            <p className="text-[11px] text-muted-foreground tabular-nums">
              {text.length} / {MONTH_NOTE_EDIT_MAX_CHARS}
            </p>
          </div>
        </div>
      ) : (
        <MonthNoteReading view={shown} />
      )}
    </ResponsiveModal>
  );
}
