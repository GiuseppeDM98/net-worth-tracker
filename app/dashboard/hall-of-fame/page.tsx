'use client';

/**
 * HALL OF FAME — a verdict over tiles (2026-08-25)
 *
 * The page answers «quali sono stati i mesi e gli anni migliori?» before it shows a number: a
 * rule-generated verdict (lib/utils/hallOfFameNarrative.ts) names the record month, where the
 * running year stands and where the running month sits, over a 12-column grid of tiles that
 * each answer one question with a reading line above their figures.
 *
 * The page has NO axis. A record is a position, not a period — the old
 * `Mensile|Annuale` + `Crescita|Calo|Entrate|Spese` switcher would have answered the same
 * question the tiles already answer, so it moved into the «Dettaglio» disclosure where it
 * governs the one tile that needs it (DESIGN.md → The Whole-Cost Corollary, the no-axis case).
 *
 *   Desktop (12 col): Record del patrimonio(5, 2 rows) | Entrate(3) | Risparmio record(4)
 *                                                      | Anni(7)
 *                     Note(12)
 *   Below desktop:    ONE sequence, the DOM above (DESIGN.md → The First-Screen Rule):
 *                     verdict (first sentence · the strip of three figures · «Il perché») → Record,
 *                     open, its chart at 120px → «Il resto della pagina» → Entrate, Risparmio, Anni,
 *                     Note as closed rows → Dettaglio → the two actions (2026-10-10). The rows are
 *                     `useMobileSections`' (doc/guide/hall-of-fame.md § Composizione mobile).
 *
 * DATA: the rankings are one document, `hall-of-fame/{userId}`, written by `updateHallOfFame` — the rankings are
 * pre-calculated so the page never reads the whole history. What a record IS lives in the pure
 * `lib/utils/hallOfFameRecords.ts`, shared with the periodic email; what a tile SHOWS is derived
 * from the stored rankings in `hallOfFameSummary.ts`. No component computes a figure.
 */

import { useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useQueryClient } from '@tanstack/react-query';
import { queryKeys } from '@/lib/query/queryKeys';
import { useHallOfFame } from '@/lib/hooks/useHallOfFame';
import { useFreshness } from '@/lib/hooks/useFreshness';
import { useMonthNoteActions, useMonthNotes } from '@/lib/hooks/useMonthNotes';
import { isMonthNotesShown, monthNoteEditSeed, monthNoteViewOf, type MonthNoteView } from '@/lib/utils/monthNoteView';
import { monthPeriodKey } from '@/lib/utils/emailSchedule';
import { resolveCenteredModalOrigin } from '@/lib/utils/modalOrigin';
import { Loader2, Plus, RefreshCw } from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '@/contexts/AuthContext';
import { useActiveAccount } from '@/contexts/ActiveAccountContext';
import { useDemoMode } from '@/lib/hooks/useDemoMode';
import { authenticatedFetch } from '@/lib/utils/authFetch';
import { getItalyMonthYear } from '@/lib/utils/dateHelpers';
import type { HallOfFameData, HallOfFameNote, HallOfFameSectionKey } from '@/types/hall-of-fame';
import {
  addHallOfFameNote,
  deleteHallOfFameNote,
  updateHallOfFameNote,
} from '@/lib/services/hallOfFameService';
import {
  buildRecordTimeline,
  getBoard,
  HOF_SECTION_IDS,
  isPeriodRanked,
  rowAboveCurrent,
  selectHallOfFameStrip,
  summarizeHallOfFame,
} from '@/lib/utils/hallOfFameSummary';
import { useMobileSections, type SectionSpec } from '@/lib/hooks/useMobileSections';
import { useTabletComposition, useTabletStage } from '@/lib/hooks/useTabletComposition';
import {
  COMPACT_GRID_CLASS,
  COMPACT_GRID_WRAPPER_CLASS,
  INDEX_CLASS,
  LEAD_CELL_CLASS,
  REST_CELL_CLASS,
  STAGE_CLASS,
  STAGE_WRAPPER_CLASS,
  VERDICT_CELL_CLASS,
} from '@/lib/utils/tabletComposition';
import { composeClosedVerdict } from '@/lib/utils/closedVerdict';
import { VERDICT_REST_SECTION } from '@/lib/utils/mobileSections';
import {
  buildHallOfFameVerdict,
  describeHallOfFameClosedAnswers,
  describeHallOfFameHeader,
  describeIncomeAverage,
  describeIncomeRecords,
  describeNetWorthRecords,
  describeNotes,
  describeRecordWindow,
  describeSavingsRecords,
  describeWorstMonth,
  describeWorstYear,
  describeYearRecords,
} from '@/lib/utils/hallOfFameNarrative';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { EMPTY_OWNER_LINK_CLASS } from '@/components/ui/empty-state';
import { RowActionsHold } from '@/components/ui/row-actions-hold';
import { PageContainer } from '@/components/layout/PageContainer';
import { PageHeader } from '@/components/layout/PageHeader';
import { PageVerdict } from '@/components/ui/page-verdict';
import { VerdictStrip } from '@/components/ui/verdict-strip';
import { PageRest } from '@/components/ui/page-rest';
import { RowAnswers } from '@/components/ui/row-answers';
import { TILE_CELL_CLASS, TILE_ROW_CELL_CLASS } from '@/components/ui/tile';
import { TileGridSkeleton } from '@/components/ui/tile-grid-skeleton';
import { ErrorNotice } from '@/components/ui/error-notice';
import { describeReadFailure } from '@/lib/utils/statesNarrative';
import type { TileSkeletonCell } from '@/lib/utils/tileGridSkeleton';
import { RecordPatrimonioTile } from '@/components/hall-of-fame/tiles/RecordPatrimonioTile';
import { RecordBoardTile } from '@/components/hall-of-fame/tiles/RecordBoardTile';
import { NoteTile } from '@/components/hall-of-fame/tiles/NoteTile';
import { HallOfFameDettaglio } from '@/components/hall-of-fame/HallOfFameDettaglio';
import {
  HALL_OF_FAME_DIALOGS,
  LazyHallOfFameNoteDialog,
  LazyHallOfFameNoteViewDialog,
  LazyMonthNoteDialog,
} from '@/components/hall-of-fame/lazyHallOfFameDialogs';
import { requestChunk, useOpenedOnce, usePreloadWhenIdle } from '@/components/ui/lazy-component';
import type { NotePrefill } from '@/components/hall-of-fame/NoteTrigger';

/** The grid's geometry, for the skeleton: the same spans as the tiles below. */
const SKELETON_CELLS: TileSkeletonCell[] = [
  { span: 5, rows: 2, lines: 12 },
  { span: 3, lines: 6 },
  { span: 4, lines: 6 },
  { span: 7, lines: 5 },
  { span: 12, lines: 4 },
];

/** How many positions the two five-row tiles show; the rest live in the Dettaglio. */
const BOARD_PREVIEW_SIZE = 5;

/**
 * The rows below `desktop:`, in the DOM's order (The Closed-Row Rule): every tile but Record del
 * patrimonio, which is THE tile and never closes (The First-Screen Rule). Module-level, so the controller
 * sees one stable list; the page has one payload, so no row ever carries `failed`.
 */
const HOF_SECTIONS: readonly SectionSpec[] = [
  { id: HOF_SECTION_IDS.entrate, eyebrow: 'Entrate' },
  { id: HOF_SECTION_IDS.risparmio, eyebrow: 'Risparmio record' },
  { id: HOF_SECTION_IDS.anni, eyebrow: 'Anni' },
  { id: HOF_SECTION_IDS.note, eyebrow: 'Note' },
];
/** The four rows are always on the page: their DOM order is the tablet's (lib/utils/tabletComposition.ts). */
const HOF_ORDER = HOF_SECTIONS.map((section) => section.id);

/** Every year a ranking mentions, newest first — the years a note can be filed under. */
function collectAvailableYears(data: HallOfFameData): number[] {
  const rankings = [
    data.bestMonthsByNetWorthGrowth,
    data.bestMonthsByIncome,
    data.worstMonthsByNetWorthDecline,
    data.worstMonthsByExpenses,
    data.bestMonthsBySavings,
    data.bestYearsByNetWorthGrowth,
    data.bestYearsByIncome,
    data.worstYearsByNetWorthDecline,
    data.worstYearsByExpenses,
    data.bestYearsBySavings,
  ];
  const years = new Set<number>();
  rankings.forEach((ranking) => ranking?.forEach((record) => years.add(record.year)));
  return Array.from(years).sort((a, b) => b - a);
}

// Module-level so the page's try block holds no `throw`: keeps it compilable by the React Compiler.
function assertRecalculated(response: Response): void {
  if (!response.ok) throw new Error('Failed to recalculate Hall of Fame');
}

export default function HallOfFamePage() {
  const { user } = useAuth();
  const { ownerId } = useActiveAccount();
  const isDemo = useDemoMode();

  const queryClient = useQueryClient();
  // The rankings document from its key (2026-09-29): a return visit opens on the cache, and every
  // write below invalidates the key instead of re-reading by hand.
  const hallOfFameQuery = useHallOfFame(ownerId);
  const { data: loadedData, isLoading: loading, isError: loadFailed } = hallOfFameQuery;
  // The header's «Aggiornato alle…» while a document restored from the persisted cache is being
  // reread.
  const freshness = useFreshness([hallOfFameQuery]);
  const data = loadedData ?? null;
  const [recalculating, setRecalculating] = useState(false);

  /** «Aggiorna» and every note write: invalidate the key, never a bare refetch (AGENTS.md § Caching). */
  const reloadData = () => queryClient.invalidateQueries({ queryKey: queryKeys.hallOfFame.all(ownerId || '') });

  const [noteViewOpen, setNoteViewOpen] = useState(false);
  const [viewingNote, setViewingNote] = useState<HallOfFameNote | null>(null);
  const [noteEditOpen, setNoteEditOpen] = useState(false);
  const [editingNote, setEditingNote] = useState<HallOfFameNote | null>(null);
  /** The period and ranking a row hands the form; null when the form opens from a header button. */
  const [notePrefill, setNotePrefill] = useState<NotePrefill | null>(null);
  // The control that opened a note window: a controlled modal with no Radix Trigger drops the
  // focus on `body` when it closes unless it is told where to put it back (doc/guide/dialog.md).
  const noteOpenerRef = useRef<HTMLElement | null>(null);
  // Where a note's window grows from: the control that opened it, resolved at the click
  // (lib/utils/modalOrigin.ts) and shared by the two windows — «Modifica» hands the view over
  // to the form, which keeps growing from the same record. Never cleared on close: the exit
  // animates too, and an origin that changes mid-animation is tweened, not swapped.
  const [noteOrigin, setNoteOrigin] = useState<string | undefined>(undefined);

  // The app's note on a month that jolted (doc/guide/nota-ai.md). Its read is no part of the page's:
  // a failure is one line in the Note tile. `open` is the page's state, never tied to the view —
  // a removed note leaves the dialog on the last one while the toast offers «Annulla».
  const monthNotesShown = isMonthNotesShown(isDemo);
  const { query: monthNotesQuery, notes: monthNotes, views: monthNoteViews } = useMonthNotes(ownerId, monthNotesShown);
  // `refetch` alone: the query object is new on every render, and a closure over it re-rendered the Note tile on every tap.
  const { refetch: rereadMonthNotes } = monthNotesQuery;
  const monthNoteActions = useMonthNoteActions(ownerId, user?.uid);
  const [monthNoteOpen, setMonthNoteOpen] = useState(false);
  const [monthNotePeriod, setMonthNotePeriod] = useState<{ year: number; month: number } | null>(null);
  const openMonthNoteView = monthNotePeriod ? monthNoteViewOf(monthNoteViews, monthNotePeriod.year, monthNotePeriod.month) : null;
  const openMonthNote = openMonthNoteView
    ? monthNotes.find((note) => monthPeriodKey(note.year, note.month) === openMonthNoteView.periodKey)
    : undefined;
  // After «Rimuovi» the marker is gone: the focus goes to the Note tile.
  const noteCellRef = useRef<HTMLDivElement | null>(null);
  // The note windows' code is not in the page's first JavaScript (lazyHallOfFameDialogs.tsx).
  const noteViewMounted = useOpenedOnce(noteViewOpen);
  const noteEditMounted = useOpenedOnce(noteEditOpen);
  const monthNoteMounted = useOpenedOnce(monthNoteOpen);
  usePreloadWhenIdle(HALL_OF_FAME_DIALOGS, !loading);

  // ─── The numbers (pure layer) ───────────────────────────────────────────────
  const today = useMemo(() => getItalyMonthYear(), []);
  const summary = useMemo(() => summarizeHallOfFame(data, today), [data, today]);
  const notes = data?.notes ?? [];

  // The rows of the phone composition and the verdict's «Il perché» (The Closed-Row Rule); at 1440
  // every `collapse()` is `undefined` and the page is the page of every width. A strip cell opens
  // the row that explains it — every cell of this page opens a row, so `reveal` IS the handler:
  // a wrapper closing over `sections` would be a new function on every tap and re-render the
  // verdict and the strip with it (`perf:census -- --mobile --scenario=hall-of-fame`).
  const sections = useMobileSections({ route: 'hall-of-fame', sections: HOF_SECTIONS });
  const stageRef = useTabletStage();
  const tablet = useTabletComposition({ sections, order: HOF_ORDER });
  const { reveal: handleStripOpen } = sections;
  const strip = selectHallOfFameStrip(summary);

  const growthMonths = getBoard(summary, 'monthly', 'growth');
  const declineMonths = getBoard(summary, 'monthly', 'decline');
  const incomeMonths = getBoard(summary, 'monthly', 'income');
  const savingMonths = getBoard(summary, 'monthly', 'savings');
  const growthYears = getBoard(summary, 'annual', 'growth');
  const declineYears = getBoard(summary, 'annual', 'decline');
  // Three readings memoized BY HAND (the one place in this page): the compiler left
  // `describeIncomeRecords(…)` and `describeSavingsRecords(…)` outside its cache — a new `Narrative`
  // on every render, so the Entrate and Risparmio rows re-rendered on every tap of another row
  // (`perf:census -- --mobile --scenario=hall-of-fame`, 2026-10-10: 35 components per tap) — while
  // the identical call to `describeNetWorthRecords` is cached. Seen in
  // the compiled output, not guessed; the deps are the calls' only inputs, so the compiler keeps them.
  // `describeWorstYear` joined them on 2026-12-23: Anni re-rendered on every tap on «Il perché».
  const incomeTop = incomeMonths?.top ?? null;
  const averageMonthlyIncome = summary.stats?.averageMonthlyIncome ?? null;
  const incomeReading = useMemo(() => describeIncomeRecords({ top: incomeTop, averageMonthlyIncome }), [incomeTop, averageMonthlyIncome]);
  const savingsTop = savingMonths?.top ?? null;
  const savingsReading = useMemo(() => describeSavingsRecords(savingsTop), [savingsTop]);
  const worstYear = declineYears?.top ?? null;
  const worstYearReading = useMemo(() => describeWorstYear(worstYear), [worstYear]);
  // What each closed row answers in the landscape index (2026-10-16), memoized by hand for the same
  // reason: a new map on every render would re-render every row of the context.
  const stats = summary.stats;
  const bestYear = growthYears?.top ?? null;
  const rowAnswers = useMemo(() => describeHallOfFameClosedAnswers({ stats, savingsTop, bestYear }), [stats, savingsTop, bestYear]);

  const timeline = useMemo(() => buildRecordTimeline(growthMonths?.rows ?? []), [growthMonths]);
  const availableYears = useMemo(() => (data ? collectAvailableYears(data) : []), [data]);

  const verdict = useMemo(
    () =>
      buildHallOfFameVerdict({
        hasRecords: summary.hasRecords,
        bestMonth: growthMonths?.top ?? null,
        worstMonth: declineMonths?.top ?? null,
        currentMonth: growthMonths?.current ?? null,
        currentMonthRank: growthMonths?.currentRank ?? null,
        bestYear: growthYears?.top ?? null,
        currentYear: growthYears?.current ?? null,
        currentYearRank: growthYears?.currentRank ?? null,
      }),
    [summary.hasRecords, growthMonths, declineMonths, growthYears],
  );
  // What a phone draws (The Binding-Clause Rule): the first sentence stays only while it says a
  // figure the strip does not. The same object when nothing changes — no row re-renders. With no
  // month that rose or fell (one snapshot, or flat ones) the verdict is the instruction of an empty
  // state, and stays whole (The First-Screen Rule), though the yearly boards already have a row.
  const hasMovedMonth = Boolean(growthMonths?.top || declineMonths?.top);
  const closedVerdict = hasMovedMonth ? composeClosedVerdict(verdict, strip) : verdict;

  // ─── Actions ────────────────────────────────────────────────────────────────
  const handleRecalculate = async () => {
    if (!user || !ownerId) return;
    try {
      setRecalculating(true);
      const response = await authenticatedFetch('/api/hall-of-fame/recalculate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId: ownerId }),
      });
      assertRecalculated(response);
      toast.success('Record aggiornati.');
      await reloadData();
    } catch (error) {
      console.error('Error recalculating Hall of Fame:', error);
      toast.error("Errore durante l'aggiornamento dei record");
    }
    // After the try/catch rather than in a `finally`: keeps the page compilable by the React Compiler.
    setRecalculating(false);
  };

  const handleNoteSave = async (note: {
    id?: string;
    text: string;
    sections: HallOfFameSectionKey[];
    year: number;
    month?: number;
  }) => {
    if (!user || !ownerId || isDemo) return;
    if (note.id) {
      await updateHallOfFameNote(ownerId, note.id, { text: note.text, sections: note.sections });
    } else {
      await addHallOfFameNote(ownerId, {
        text: note.text,
        sections: note.sections,
        year: note.year,
        month: note.month,
      });
    }
    await reloadData();
  };

  const handleNoteDelete = async (noteId: string) => {
    if (!user || !ownerId || isDemo) return;
    await deleteHallOfFameNote(ownerId, noteId);
    await reloadData();
  };

  // While a window's code is on its way nothing covers the page: the latest press wins.
  const dropNoteWindows = () => {
    setNoteViewOpen(false);
    setNoteEditOpen(false);
    setMonthNoteOpen(false);
  };

  // A window still on its way was asked for on the account being left.
  const [seenOwnerId, setSeenOwnerId] = useState(ownerId);
  if (seenOwnerId !== ownerId) {
    setSeenOwnerId(ownerId);
    dropNoteWindows();
  }

  const rememberOpener = (trigger: HTMLElement | null) => {
    dropNoteWindows();
    noteOpenerRef.current = trigger;
    setNoteOrigin(trigger ? resolveCenteredModalOrigin(trigger.getBoundingClientRect()) : undefined);
  };

  const handleNoteClick = (note: HallOfFameNote, trigger: HTMLElement | null) => {
    rememberOpener(trigger);
    requestChunk(LazyHallOfFameNoteViewDialog);
    setViewingNote(note);
    setNoteViewOpen(true);
  };

  const handleMonthNoteClick = (view: MonthNoteView, trigger: HTMLElement | null) => {
    rememberOpener(trigger);
    requestChunk(LazyMonthNoteDialog);
    setMonthNotePeriod({ year: view.year, month: view.month });
    setMonthNoteOpen(true);
  };

  /** From a header button or the Note tile: the form opens empty. */
  const handleAddNote = (trigger: HTMLElement | null) => {
    rememberOpener(trigger);
    requestChunk(LazyHallOfFameNoteDialog);
    setEditingNote(null);
    setNotePrefill(null);
    setNoteEditOpen(true);
  };

  /** From a ranked row: the form opens with that row's period and ranking already written. */
  const handleAddNoteForRow = (prefill: NotePrefill, trigger: HTMLElement | null) => {
    rememberOpener(trigger);
    requestChunk(LazyHallOfFameNoteDialog);
    setEditingNote(null);
    setNotePrefill(prefill);
    setNoteEditOpen(true);
  };

  const isRankedPeriod = (section: HallOfFameSectionKey, year: number, month?: number) =>
    isPeriodRanked(summary, section, year, month);

  // ─── Header ─────────────────────────────────────────────────────────────────
  const headerActions = (stacked: boolean) => {
    const size = stacked ? 'h-11 w-full justify-center' : 'h-8 px-2.5 text-xs';
    return (
      <>
        {/* The visible text IS the accessible name; only the demo adds why the button is off. */}
        <Button
          variant="outline"
          onClick={(event) => handleAddNote(event.currentTarget)}
          disabled={isDemo}
          className={cn('gap-1.5', size)}
          aria-label={isDemo ? 'Aggiungi una nota — non disponibile in modalità demo' : undefined}
        >
          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
          Aggiungi una nota
        </Button>
        <Button
          variant="outline"
          onClick={handleRecalculate}
          disabled={isDemo || recalculating}
          className={cn('gap-1.5', size)}
          aria-label={isDemo ? 'Aggiorna i record — non disponibile in modalità demo' : undefined}
        >
          {recalculating ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
          ) : (
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
          )}
          {recalculating ? 'Ricalcolo…' : 'Aggiorna i record'}
        </Button>
      </>
    );
  };

  const header = (
    <PageHeader
      emblem="hall-of-fame"
      label="Analisi"
      title="Hall of Fame"
      description={describeHallOfFameHeader(summary.stats, summary.rankingsUpdatedAt)}
      freshness={freshness}
      // Below desktop the two actions sit under the verdict at 44px; the sticky navbar carries
      // no third «Aggiungi una nota» (a 36px icon, the same name twice in the Tab order).
      actions={<div className="hidden items-center gap-2 desktop:flex">{headerActions(false)}</div>}
    />
  );

  const dialogs = (
    <>
    <RowActionsHold queries={[hallOfFameQuery]}>
      {noteViewMounted && (
        <LazyHallOfFameNoteViewDialog
          fallback={null}
          open={noteViewOpen}
          onOpenChange={(open) => {
            setNoteViewOpen(open);
          }}
          note={viewingNote}
          onEditClick={() => {
            requestChunk(LazyHallOfFameNoteDialog);
            setEditingNote(viewingNote);
            setNoteViewOpen(false);
            setNoteEditOpen(true);
          }}
          triggerOrigin={noteOrigin}
          returnFocusTo={noteOpenerRef}
          disabled={isDemo}
        />
      )}
      {data && noteEditMounted && (
        <LazyHallOfFameNoteDialog
          fallback={null}
          open={noteEditOpen}
          onOpenChange={(open) => {
            setNoteEditOpen(open);
            if (!open) {
              setEditingNote(null);
              setNotePrefill(null);
            }
          }}
          editNote={editingNote}
          prefill={notePrefill}
          availableYears={availableYears}
          isPeriodRanked={isRankedPeriod}
          onSave={handleNoteSave}
          onDelete={handleNoteDelete}
          triggerOrigin={noteOrigin}
          returnFocusTo={noteOpenerRef}
        />
      )}
    </RowActionsHold>
    <RowActionsHold queries={[monthNotesQuery]}>
      {monthNoteMounted && (
        <LazyMonthNoteDialog
          fallback={null}
          open={monthNoteOpen}
          onOpenChange={setMonthNoteOpen}
          view={openMonthNoteView}
          seed={openMonthNote ? monthNoteEditSeed(openMonthNote) : ''}
          context="Hall of Fame"
          actions={monthNoteActions}
          returnFocusTo={openMonthNoteView ? noteOpenerRef : noteCellRef}
        />
      )}
    </RowActionsHold>
    </>
  );

  // ─── Loading and empty states ───────────────────────────────────────────────
  if (loading) {
    return (
      <PageContainer>
        {header}
        <TileGridSkeleton cells={SKELETON_CELLS} />
      </PageContainer>
    );
  }

  // A failed read comes BEFORE the empty branch: `[]` on failure is indistinguishable from `[]`
  // on a new account, and the empty branch would judge a set that was never read.
  if (loadFailed) {
    return (
      <PageContainer>
        {header}
        <ErrorNotice
          className="max-w-[920px]"
          onRetry={() => void reloadData()}
          notice={describeReadFailure({
            consequence: 'I record non sono stati letti: senza di essi la pagina direbbe che non ne hai nessuno.',
            untouched: 'Le rilevazioni e le note registrate non sono state toccate.',
            canRetry: true,
          })}
        />
      </PageContainer>
    );
  }

  if (!summary.hasRecords) {
    return (
      <PageContainer>
        {header}
        <div className="pt-1">
          <PageVerdict verdict={verdict} ariaLabel="Verdetto sui record" />
        </div>
        <div className="pt-3">
          <Button asChild variant="outline" className={EMPTY_OWNER_LINK_CLASS}>
            <Link href="/dashboard/history">Apri lo Storico</Link>
          </Button>
        </div>
        <div className="grid grid-cols-2 gap-2 desktop:hidden">{headerActions(true)}</div>
        {dialogs}
      </PageContainer>
    );
  }

  // ─── Render ─────────────────────────────────────────────────────────────────
  const recalculateAction = (
    <Button
      variant="outline"
      onClick={handleRecalculate}
      disabled={isDemo || recalculating}
      className="h-8 gap-1.5 px-2.5 text-xs max-desktop:h-11"
      aria-label="Aggiorna i record"
    >
      {recalculating ? (
        <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
      ) : (
        <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
      )}
      Aggiorna i record
    </Button>
  );

  return (
    <PageContainer>
      {header}

      {/* The stage: the verdict over the grid; on a tablet in landscape the answer on the left
          (verdict and THE tile) and the index on the right (lib/utils/tabletComposition.ts). */}
      <RowAnswers value={rowAnswers}>
      <div className={STAGE_WRAPPER_CLASS}>
      <div ref={stageRef} className={STAGE_CLASS}>
      <div data-stage="verdict" className={cn('pt-1', VERDICT_CELL_CLASS)}>
        <PageVerdict
          verdict={closedVerdict}
          ariaLabel="Verdetto sui record"
          strip={<VerdictStrip figures={strip} onOpen={handleStripOpen} eyebrows={sections.eyebrows} />}
          restCollapse={sections.collapse(VERDICT_REST_SECTION)}
        />
      </div>

      {/* At 768 Record on two columns, the closed rows two by two, an open row on the whole grid
          row; on a tablet in landscape the index beside the verdict and Record. One sequence: the
          DOM order is the reading order at every width, no `order-*` (The First-Screen Rule). */}
      <div className={COMPACT_GRID_WRAPPER_CLASS}>
      <div className={COMPACT_GRID_CLASS}>
        <div data-stage="lead" className={cn(TILE_CELL_CLASS, LEAD_CELL_CLASS, 'desktop:col-span-5 desktop:row-span-2')}>
          <RecordPatrimonioTile
            reading={describeNetWorthRecords({
              best: growthMonths?.top ?? null,
              topThreeGrowth: summary.topThreeGrowth,
              last: growthMonths?.rows[Math.min(BOARD_PREVIEW_SIZE, growthMonths.total) - 1] ?? null,
            })}
            aside={describeRecordWindow(summary.stats)}
            board={growthMonths}
            timeline={timeline}
            footer={describeWorstMonth(declineMonths?.top ?? null, summary.stats?.sinceWorstMonth ?? null)}
            notes={notes}
            onNoteClick={handleNoteClick}
            onAddNote={isDemo ? undefined : handleAddNoteForRow}
            monthNotes={monthNoteViews}
            onMonthNoteClick={handleMonthNoteClick}
          />
        </div>

        <div className={INDEX_CLASS}>
        <PageRest sections={sections} className={REST_CELL_CLASS} />

        <div className={cn(TILE_ROW_CELL_CLASS, tablet.cellClass(HOF_SECTION_IDS.entrate), 'desktop:col-span-3')}>
          <RecordBoardTile
            eyebrow="Entrate"
            aside="per mese"
            collapse={sections.collapse(HOF_SECTION_IDS.entrate)}
            reading={incomeReading}
            board={incomeMonths}
            limit={BOARD_PREVIEW_SIZE}
            labelClassName="min-w-[66px]"
            emptyCopy="Nessuna entrata registrata nei mesi con uno snapshot."
            footer={describeIncomeAverage(summary.stats)}
            notes={notes}
            onNoteClick={handleNoteClick}
            onAddNote={isDemo ? undefined : handleAddNoteForRow}
            monthNotes={monthNoteViews}
            onMonthNoteClick={handleMonthNoteClick}
            ariaLabel="I mesi con le entrate più alte"
          />
        </div>

        <div className={cn(TILE_ROW_CELL_CLASS, tablet.cellClass(HOF_SECTION_IDS.risparmio), 'desktop:col-span-4')}>
          <RecordBoardTile
            eyebrow="Risparmio record"
            aside="entrate − spese"
            collapse={sections.collapse(HOF_SECTION_IDS.risparmio)}
            reading={savingsReading}
            board={savingMonths}
            limit={BOARD_PREVIEW_SIZE}
            labelClassName="min-w-[68px]"
            emptyCopy={
              savingMonths
                ? "Nessun mese con entrate registrate: senza un'entrata non c'è un tasso di risparmio."
                : 'Questa classifica arriva con il prossimo aggiornamento dei record.'
            }
            emptyAction={savingMonths ? undefined : recalculateAction}
            footerCopy="In classifica solo i mesi con entrate registrate."
            method={
              <span>
                Senza un{"'"}entrata non c{"'"}è un tasso di risparmio: un mese non tracciato risparmierebbe
                quanto uno che non ha guadagnato nulla, e batterebbe ogni mese vero.
              </span>
            }
            notes={notes}
            onNoteClick={handleNoteClick}
            onAddNote={isDemo ? undefined : handleAddNoteForRow}
            monthNotes={monthNoteViews}
            onMonthNoteClick={handleMonthNoteClick}
            ariaLabel="I mesi in cui hai messo da parte di più"
          />
        </div>

        <div className={cn(TILE_ROW_CELL_CLASS, tablet.cellClass(HOF_SECTION_IDS.anni), 'desktop:col-span-7')}>
          <RecordBoardTile
            eyebrow="Anni"
            aside="crescita del patrimonio"
            collapse={sections.collapse(HOF_SECTION_IDS.anni)}
            reading={describeYearRecords({
              top: growthYears?.top ?? null,
              current: growthYears?.current ?? null,
              currentRank: growthYears?.currentRank ?? null,
              above: rowAboveCurrent(growthYears),
            })}
            board={growthYears}
            limit={BOARD_PREVIEW_SIZE}
            labelClassName="min-w-[58px]"
            emptyCopy="Nessun anno chiuso in crescita, per ora."
            footer={worstYearReading}
            notes={notes}
            onNoteClick={handleNoteClick}
            onAddNote={isDemo ? undefined : handleAddNoteForRow}
            ariaLabel="Gli anni con la crescita di patrimonio più alta"
          />
        </div>

        <div
          ref={noteCellRef}
          tabIndex={-1}
          data-hof-note-cell
          className={cn(TILE_ROW_CELL_CLASS, tablet.cellClass(HOF_SECTION_IDS.note), 'outline-none desktop:col-span-12')}
        >
          <NoteTile
            reading={describeNotes(summary.notes, monthNoteViews.length)}
            summary={summary.notes}
            notes={notes}
            onOpenNote={handleNoteClick}
            onAddNote={handleAddNote}
            disabled={isDemo}
            collapse={sections.collapse(HOF_SECTION_IDS.note)}
            monthNotes={monthNoteViews}
            // Nothing ever read: a failed reread keeps what it showed, the empty list included.
            monthNotesFailed={monthNotesShown && monthNotesQuery.errorUpdateCount > 0 && monthNotesQuery.data === undefined}
            onRetryMonthNotes={() => void rereadMonthNotes()}
            onOpenMonthNote={handleMonthNoteClick}
          />
        </div>
        </div>
      </div>
      </div>
      </div>
      </div>
      </RowAnswers>

      <HallOfFameDettaglio
        summary={summary}
        notes={notes}
        onNoteClick={handleNoteClick}
        onAddNote={isDemo ? undefined : handleAddNoteForRow}
        monthNotes={monthNoteViews}
        onMonthNoteClick={handleMonthNoteClick}
      />

      {/* Below desktop the two actions close the page as 44px buttons, after the Dettaglio: the
          first screen is the verdict's and THE tile's (2026-10-10). */}
      <div className="grid grid-cols-2 gap-2 desktop:hidden">{headerActions(true)}</div>

      {dialogs}
    </PageContainer>
  );
}
