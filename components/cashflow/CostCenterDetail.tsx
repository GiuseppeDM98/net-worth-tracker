'use client';

/**
 * CostCenterDetail — one center as a verdict over a tile grid (2026-08-23).
 *
 * The view answers «quanto mi è costato?» before any number: the rule-generated verdict
 * (lib/utils/costCenterNarrative.ts → buildCostCenterVerdict) with the actions beside it,
 * then a 12-column bento, each tile ONE question with a reading line over its figures:
 *
 *   Desktop (12 col): Costo (5, 2 rows) | Per categoria (4) | Ciclo di vita (3)
 *                                       | Per sottocategoria (7)
 *                     Movimenti collegati (12)
 *   Below desktop:    ONE sequence, the desktop DOM (The First-Screen Rule; composed since
 *                     2026-10-12): ← Centri di costo → verdict (on a phone, past 160 characters,
 *                     one sentence with a figure and the rest behind «Il perché»; no strip) →
 *                     [Collega · Modifica · Archivia · Elimina] at 44px → Costo, open → «Il resto
 *                     della pagina» → Per categoria, Ciclo di vita, Per sottocategoria, Movimenti
 *                     collegati as closed rows, remembered per PAGE (`cost-centers-center`), never
 *                     per centre.
 *
 * NO period axis: every figure is the center's whole cost, and the ones on another window
 * name it (the ceiling's own month or year with today's mark, «Questo mese», «Quest'anno»,
 * «Ultimi 12 mesi»). Every number is born in costCenterSummary.ts, every sentence in
 * costCenterNarrative.ts; this component fetches, memoizes and renders.
 *
 * Opening is a navigation (CostCentersTab keeps the center in the URL), so the view lands
 * like a page: `main` scrolled to the top and the focus on the back link. On a phone the row
 * that opens it sits below the fold, and the detail used to mount 530px down its own length
 * with the title, the verdict and the actions out of sight (measured 2026-09-18).
 *
 * A center is filled AND corrected from here (2026-09-18): «Collega spese…» links many
 * expenses in one confirm (cost-centers/LinkExpensesDialog), a row of Movimenti opens its
 * expense in the form Tracciamento uses, and «Scollega» takes it out of the center in place
 * — a row of a series through «solo questa o tutta?». Every write is a two-sided plan
 * (lib/utils/costCenterLinking.ts), so the outcome toast carries a real «Annulla».
 *
 * The subcategory exclusions are session-only and stored WITH the center they were made
 * for (a stale key falls back to none, no effect, no extra render), like the movements'
 * visible window.
 */

import { useEffect, useMemo, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Archive, ArchiveRestore, Link2, Pencil, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { useActiveAccount } from '@/contexts/ActiveAccountContext';
import { queryKeys } from '@/lib/query/queryKeys';
import type { CostCenter } from '@/types/costCenters';
import type { Expense } from '@/types/expenses';
import { assignExpensesToCostCenter } from '@/lib/services/costCenterService';
import { buildUnlinkPlan, seriesKeyOf, seriesRowsOf, type LinkPlan } from '@/lib/utils/costCenterLinking';
import { describeWriteError } from '@/lib/utils/dialogNarrative';
import { buildCategoryComposition, buildSubCategoryComposition } from '@/lib/utils/costCenterUtils';
import { COST_CENTER_DETAIL_REST_ID, COST_CENTER_SECTION_IDS, buildCenterMonthStack, costCenterRingSegments, subCategoryRingSegments, summarizeCenter } from '@/lib/utils/costCenterSummary';
import {
  CATEGORIE_CLOSED_ASIDE,
  CATEGORIE_FOOTER,
  SOTTOCATEGORIE_FOOTER,
  buildCostCenterVerdict,
  describeSottocategorieClosedAside,
  describeAverageKpi,
  describeCategorie,
  describeCenterTrailingCaption,
  describeCiclo,
  describeCicloAside,
  describeCicloFooter,
  describeCosto,
  describeCostoAside,
  describeCostoFooter,
  describeCostCenterDetailClosedAnswers,
  describeMonthKpi,
  describeMovimenti,
  describeMovimentiAside,
  describeLinkOutcome,
  describeLinkUndone,
  describeUnlinkOutcome,
  describeSottocategorie,
  describeSottocategorieAside,
  describeYearKpi,
} from '@/lib/utils/costCenterNarrative';
import { resolveCostCenterColor } from '@/lib/utils/costCenterColors';
import { isItalyDayAfter, toDate } from '@/lib/utils/dateHelpers';
import { useChartColors } from '@/lib/hooks/useChartColors';
import { cn } from '@/lib/utils';
import { useRowActionsHeld } from '@/components/ui/row-actions-hold';
import { useArmedDelete } from '@/lib/hooks/useArmedDelete';
import { Button } from '@/components/ui/button';
import { PageVerdict } from '@/components/ui/page-verdict';
import { TILE_CELL_CLASS, TILE_ROW_CELL_CLASS } from '@/components/ui/tile';
import { PageRest } from '@/components/ui/page-rest';
import { RowAnswers } from '@/components/ui/row-answers';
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
import { narrativeToText } from '@/lib/utils/narrative';
import { CostoTile } from './cost-centers/tiles/CostoTile';
import { CategorieTile } from './cost-centers/tiles/CategorieTile';
import { CicloTile } from './cost-centers/tiles/CicloTile';
import { SottocategorieTile } from './cost-centers/tiles/SottocategorieTile';
import { MovimentiTile, MOVEMENTS_PAGE_SIZE } from './cost-centers/tiles/MovimentiTile';
import { LinkExpensesDialog } from './cost-centers/LinkExpensesDialog';
import { UnlinkSeriesDialog, type UnlinkSeriesRequest } from './cost-centers/UnlinkSeriesDialog';
import { ExpenseDialog } from '@/components/expenses/ExpenseDialog';

/** Stable identity for the empty case: a `= []` default would defeat every memo below. */
const EMPTY_KEYS: ReadonlySet<string> = new Set();
const TRAILING_MONTHS = 12;

/** The detail's rows below `desktop:`, in the DOM's order: every tile but Costo, THE tile, which never closes. */
const DETAIL_SECTIONS: readonly SectionSpec[] = [
  { id: COST_CENTER_SECTION_IDS.centroCategorie, eyebrow: 'Per categoria' },
  { id: COST_CENTER_SECTION_IDS.centroCiclo, eyebrow: 'Ciclo di vita' },
  { id: COST_CENTER_SECTION_IDS.centroSottocategorie, eyebrow: 'Per sottocategoria' },
  { id: COST_CENTER_SECTION_IDS.centroMovimenti, eyebrow: 'Movimenti collegati' },
];
/** The same rows for a centre whose Per categoria is not drawn (one category: the hero said again). */
const DETAIL_SECTIONS_WITHOUT_CATEGORIES: readonly SectionSpec[] = DETAIL_SECTIONS.filter((section) => section.id !== COST_CENTER_SECTION_IDS.centroCategorie);

interface CostCenterDetailProps {
  costCenter: CostCenter;
  /** Rows linked to this center, income included — the delete cascade's count. */
  linkedExpenseCount: number;
  /** The center's spending rows (`amount < 0`), grouped by the list from the one expenses key. */
  expenses: Expense[];
  onBack: () => void;
  onEdit: (costCenter: CostCenter) => void;
  onDelete: (costCenter: CostCenter) => void;
  onArchiveToggle: (costCenter: CostCenter) => void;
  isDemo?: boolean;
  /** The tab is the one on screen: `PageRest` remounts on activation so its `role="alert"` speaks for it. */
  active: boolean;
}

export function CostCenterDetail({
  costCenter,
  linkedExpenseCount,
  expenses: allExpenses,
  onBack,
  onEdit,
  onDelete,
  onArchiveToggle,
  isDemo = false,
  active,
}: CostCenterDetailProps) {
  // Every write from this centre or from one of its rows waits while the copy on screen is being reread.
  const held = useRowActionsHeld();
  const { ownerId } = useActiveAccount();
  const chartColors = useChartColors();
  const queryClient = useQueryClient();

  // The rows arrive from the list, already grouped from the expenses key (2026-09-29): a link or an
  // unlink invalidates `expenses.all` and the detail re-reads with the list. No query of its own.

  // Evaluated once per mount — the figures read the day the view was opened.
  const now = useMemo(() => new Date(), []);

  // --- Landing: the top of the page and the focus on the way back (see the header) ---
  const backLinkRef = useRef<HTMLButtonElement | null>(null);
  useEffect(() => {
    document.querySelector('main')?.scrollTo({ top: 0 });
    backLinkRef.current?.focus({ preventScroll: true });
  }, [costCenter.id]);

  // --- Two-click delete, the app's one mechanism (`useArmedDelete`: no timer, Escape / a
  // pointer elsewhere / blur disarm, disarm BEFORE delegating). Until 2026-09-18 this view
  // kept its own copy of it. Arm and disarm are both sentences for the live region, because
  // emptying one announces nothing; «disarmed» is only said once something was armed. ---
  const deleteButtonRef = useRef<HTMLButtonElement | null>(null);
  const deletion = useArmedDelete(deleteButtonRef, () => onDelete(costCenter));
  const [wasArmed, setWasArmed] = useState(false);
  if (deletion.armed && !wasArmed) setWasArmed(true);
  const deleteAnnouncement = deletion.armed
    ? linkedExpenseCount > 0
      ? `Eliminazione armata. Premi di nuovo per eliminare "${costCenter.name}" e scollegare ${linkedExpenseCount} spese.`
      : `Eliminazione armata. Premi di nuovo per eliminare "${costCenter.name}".`
    : wasArmed
      ? 'Eliminazione annullata.'
      : '';

  // --- Linking, unlinking, opening an expense ---
  const [linkOpen, setLinkOpen] = useState(false);
  const [unlinkSeries, setUnlinkSeries] = useState<UnlinkSeriesRequest | null>(null);
  const [unlinking, setUnlinking] = useState(false);
  const [editingExpense, setEditingExpense] = useState<Expense | null>(null);
  const linkButtonRef = useRef<HTMLButtonElement | null>(null);

  // A link changes which rows belong to which center — every center's figures — and the
  // `costCenterName` Tracciamento prints on the row; no amount moves, so nothing else is stale.
  const refreshAfterLinkChange = () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: queryKeys.costCenters.all(ownerId ?? '') }),
      queryClient.invalidateQueries({ queryKey: queryKeys.expenses.all(ownerId ?? '') }),
    ]);

  /** Writes a plan and offers its undo in the outcome toast: «Annulla» is the plan's other side, not a guess. */
  const applyPlan = async (plan: LinkPlan, outcome: string) => {
    // Also on failure: past one batch a run can stop half-way, and the lists must show what IS.
    // `.finally` rather than try/finally keeps the component compilable by the React Compiler.
    await assignExpensesToCostCenter(plan.writes).finally(() => refreshAfterLinkChange());
    toast.success(outcome, {
      action: {
        label: 'Annulla',
        onClick: async () => {
          try {
            await assignExpensesToCostCenter(plan.undo);
            toast.success(describeLinkUndone(plan.undo.length));
          } catch (error) {
            console.error('Error undoing a cost center link change:', error);
            toast.error(`L'annullamento non è riuscito. ${describeWriteError(error)}`);
          }
          // After the try/catch, not in a finally: the React Compiler does not compile try/finally.
          await refreshAfterLinkChange();
        },
      },
    });
  };

  const handleLink = (plan: LinkPlan) => applyPlan(plan, describeLinkOutcome(plan.writes.length, costCenter.name));

  const handleUnlink = async (rows: Expense[]) => {
    setUnlinking(true);
    try {
      await applyPlan(buildUnlinkPlan(rows), describeUnlinkOutcome(rows.length, costCenter.name));
      setUnlinkSeries(null);
    } catch (error) {
      console.error('Error unlinking expenses from cost center:', error);
      toast.error(`${rows.length === 1 ? 'La spesa non è stata scollegata' : 'Le spese non sono state scollegate'}. ${describeWriteError(error)}`);
    }
    setUnlinking(false);
  };

  const askUnlinkSeries = (expense: Expense) => {
    const series = seriesKeyOf(expense);
    if (series) setUnlinkSeries({ expense, kind: series.kind, seriesRows: seriesRowsOf(expense, allExpenses) });
  };

  // --- Session-only lenses, stored with the center they belong to ---
  const [exclusion, setExclusion] = useState<{ id: string; keys: ReadonlySet<string> } | null>(null);
  const excludedKeys = exclusion?.id === costCenter.id ? exclusion.keys : EMPTY_KEYS;
  const [listWindow, setListWindow] = useState<{ id: string; count: number } | null>(null);
  const visibleCount = listWindow?.id === costCenter.id ? listWindow.count : MOVEMENTS_PAGE_SIZE;

  const toggleSubKey = (key: string) => {
    const next = new Set(excludedKeys);
    if (next.has(key)) next.delete(key);
    else next.add(key);
    setExclusion({ id: costCenter.id, keys: next });
  };

  // --- Every number, from the pure layer ---
  const summary = useMemo(() => summarizeCenter(costCenter, allExpenses, now), [costCenter, allExpenses, now]);
  const stack = useMemo(() => buildCenterMonthStack([{ summary, share: 100, rank: 100 }], now, TRAILING_MONTHS), [summary, now]);
  const booked = useMemo(() => allExpenses.filter((e) => !isItalyDayAfter(toDate(e.date), now)), [allExpenses, now]);
  const composition = useMemo(() => buildCategoryComposition(booked), [booked]);
  const hasCategorySplit = composition.length > 1;
  const subComposition = useMemo(() => buildSubCategoryComposition(booked), [booked]);
  const netSubTotal = useMemo(
    () => subComposition.filter((s) => !excludedKeys.has(s.key)).reduce((sum, s) => sum + s.total, 0),
    [subComposition, excludedKeys],
  );
  const sortedExpenses = useMemo(() => [...allExpenses].sort((a, b) => toDate(b.date).getTime() - toDate(a.date).getTime()), [allExpenses]);
  const verdict = useMemo(() => buildCostCenterVerdict(summary, now), [summary, now]);
  // What the closed rows answer in the landscape index, from the figures the tiles already hold.
  const rowAnswers = useMemo(
    () => describeCostCenterDetailClosedAnswers({ center: summary, composition, subComposition, excludedKeys, netSubTotal }),
    [summary, composition, subComposition, excludedKeys, netSubTotal],
  );

  // The detail's rows below `desktop:` (The Closed-Row Rule, since 2026-10-12): one memory for
  // every centre (`cost-centers-center`), two module-level lists — with and without Per categoria.
  const sections = useMobileSections({
    route: 'cashflow',
    tab: 'cost-centers-center',
    sections: hasCategorySplit ? DETAIL_SECTIONS : DETAIL_SECTIONS_WITHOUT_CATEGORIES,
    restId: COST_CENTER_DETAIL_REST_ID,
    restOnPhoneOnly: true,
  });
  // At 768 the same rows on two columns; on a tablet in landscape the index beside the verdict and
  // THE tile (lib/utils/tabletComposition.ts). The lists ARE the DOM's rows.
  const stageRef = useTabletStage();
  const tablet = useTabletComposition({
    sections,
    order: (hasCategorySplit ? DETAIL_SECTIONS : DETAIL_SECTIONS_WITHOUT_CATEGORIES).map((section) => section.id),
  });

  const accentColor = resolveCostCenterColor(costCenter.color, costCenter.id, chartColors);
  const isArchived = !!costCenter.archivedAt;

  const deleteLabel = isDemo
    ? 'Elimina — non disponibile in modalità demo'
    : deletion.armed
      ? linkedExpenseCount > 0
        ? `Conferma eliminazione — ${linkedExpenseCount} spese perderanno il collegamento`
        : 'Conferma eliminazione del centro di costo'
      : 'Elimina centro di costo';

  return (
    <div className="space-y-4 max-desktop:portrait:pb-20">
      {/* The stage: the verdict over the grid; on a tablet in landscape the answer on the left
          (verdict and THE tile) and the index on the right (lib/utils/tabletComposition.ts). */}
      <div className={STAGE_WRAPPER_CLASS}>
      <div ref={stageRef} className={STAGE_CLASS}>
      {/* ── Back link, verdict and the actions beside it ─────────────────────────── */}
      <div data-stage="verdict" className={cn('flex flex-col gap-1 pt-1', VERDICT_CELL_CLASS)}>
        <button
          ref={backLinkRef}
          type="button"
          onClick={onBack}
          className="-ml-1 inline-flex min-h-[44px] w-fit items-center gap-1.5 rounded-md px-1 text-[13px] text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          Centri di costo
        </button>
        <div className="flex flex-col gap-4 desktop:flex-row desktop:items-start desktop:justify-between desktop:gap-6">
          <PageVerdict verdict={verdict} ariaLabel={`Verdetto su ${costCenter.name}`} restCollapse={sections.collapse(COST_CENTER_DETAIL_REST_ID)} />
          {/* The actions and, under them, what the armed one does: the consequence sits where
              the eye already is (it used to open at the far left of the row, 11px muted) and
              its line is reserved from `desktop:`, so arming no longer pushes the grid down. */}
          <div className="flex shrink-0 flex-col gap-1.5 desktop:items-end">
            <div className="flex flex-wrap gap-2 [&>button]:h-11 [&>button]:flex-1 max-sm:[&>button]:px-2! desktop:flex-nowrap desktop:[&>button]:h-8 desktop:[&>button]:flex-none">
              {/* On a phone it takes a row of its own above the three: four labels do not fit 390px.
                  Important, or the row's `flex-1` on every button wins over the basis. */}
              <Button
                ref={linkButtonRef}
                variant="outline"
                size="sm"
                className="max-sm:basis-full!"
                onClick={() => setLinkOpen(true)}
                disabled={isDemo || held || isArchived}
                aria-label={isDemo ? 'Collega spese — non disponibile in modalità demo' : isArchived ? 'Collega spese — il centro è archiviato' : 'Collega spese'}
              >
                <Link2 className="h-3.5 w-3.5" />
                Collega spese…
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => onEdit(costCenter)}
                disabled={isDemo || held}
                aria-label={isDemo ? 'Modifica — non disponibile in modalità demo' : 'Modifica centro di costo'}
              >
                <Pencil className="h-3.5 w-3.5" />
                Modifica
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => onArchiveToggle(costCenter)}
                disabled={isDemo || held}
                aria-label={isDemo ? 'Archivia — non disponibile in modalità demo' : isArchived ? 'Ripristina il centro di costo' : 'Archivia il centro di costo'}
              >
                {isArchived ? <ArchiveRestore className="h-3.5 w-3.5" /> : <Archive className="h-3.5 w-3.5" />}
                {isArchived ? 'Ripristina' : 'Archivia'}
              </Button>
              <Button
                ref={deleteButtonRef}
                variant="outline"
                size="sm"
                className={cn(deletion.armed && 'border-destructive text-destructive hover:text-destructive')}
                disabled={isDemo || held}
                aria-pressed={deletion.armed}
                aria-label={deleteLabel}
                onClick={deletion.onClick}
                onBlur={deletion.onBlur}
              >
                <Trash2 className="h-3.5 w-3.5" />
                {/* As wide as «Conferma» at rest too (the unseen twin): a button that grows narrows the
                    verdict beside it, which wrapped a line and pushed the grid down. */}
                <span className="grid justify-items-start *:col-start-1 *:row-start-1 after:invisible after:col-start-1 after:row-start-1 after:content-['Conferma']">
                  <span>{deletion.armed ? 'Conferma' : 'Elimina'}</span>
                </span>
              </Button>
            </div>
            <p className="text-[12px] leading-4 text-destructive desktop:min-h-4 desktop:text-right">
              {deletion.armed &&
                (linkedExpenseCount > 0 ? (
                  <>
                    <span className="font-mono tabular-nums">{linkedExpenseCount}</span>{' '}
                    {linkedExpenseCount === 1 ? 'spesa resta in Cashflow e perde solo il collegamento.' : 'spese restano in Cashflow e perdono solo il collegamento.'}
                  </>
                ) : (
                  'Nessuna spesa è collegata: si elimina solo il centro.'
                ))}
            </p>
          </div>
        </div>
        <p className="sr-only" role="status" aria-live="polite">
          {deleteAnnouncement}
        </p>
      </div>

      {/* ── Tile grid — the rows arrived with the list, which already waited and gated on
          the two reads (loading and failure are the list's states, not the detail's) ── */}
      {/* ONE sequence, the DOM order is the reading order at every width (The First-Screen Rule; the
          `order-*` went on 2026-10-12): THE tile, «Il resto della pagina», then the rows (inside
          the index). */}
      {(
        <div className={COMPACT_GRID_WRAPPER_CLASS}>
        <div className={COMPACT_GRID_CLASS}>
          <div data-stage="lead" className={cn(TILE_CELL_CLASS, LEAD_CELL_CLASS, 'desktop:col-span-5 desktop:row-span-2')}>
            <CostoTile
              id={COST_CENTER_SECTION_IDS.centro}
              summary={summary}
              stack={stack}
              stackCaption={describeCenterTrailingCaption(stack, now)}
              aside={describeCostoAside(summary)}
              reading={describeCosto(summary, now)}
              footer={describeCostoFooter(summary)}
              kpis={{ month: describeMonthKpi(summary, now), year: describeYearKpi(summary), average: describeAverageKpi(summary) }}
              ring={costCenterRingSegments(summary)}
              palette={chartColors}
              now={now}
            />
          </div>
          <RowAnswers value={rowAnswers}>
          <div className={INDEX_CLASS}>
          <PageRest key={active ? 'attiva' : 'inattiva'} sections={sections} className={REST_CELL_CLASS} />
          {/* One category at 100% is the hero said again: the tile is not rendered and Ciclo
              di vita takes its columns (a tile with nothing to say is not a tile). */}
          {hasCategorySplit && (
            <div className={cn(TILE_ROW_CELL_CLASS, tablet.cellClass(COST_CENTER_SECTION_IDS.centroCategorie), 'desktop:col-span-4')}>
              <CategorieTile
                slices={composition}
                reading={describeCategorie(composition)}
                footer={CATEGORIE_FOOTER}
                color={accentColor}
                collapse={sections.collapse(COST_CENTER_SECTION_IDS.centroCategorie)}
                asideWhenClosed={CATEGORIE_CLOSED_ASIDE}
              />
            </div>
          )}
          <div
            className={cn(TILE_ROW_CELL_CLASS, tablet.cellClass(COST_CENTER_SECTION_IDS.centroCiclo), hasCategorySplit ? 'desktop:col-span-3' : 'desktop:col-span-7')}
          >
            <CicloTile
              summary={summary}
              aside={describeCicloAside(summary)}
              reading={describeCiclo(summary)}
              footer={describeCicloFooter(summary)}
              collapse={sections.collapse(COST_CENTER_SECTION_IDS.centroCiclo)}
            />
          </div>
          <div className={cn(TILE_ROW_CELL_CLASS, tablet.cellClass(COST_CENTER_SECTION_IDS.centroSottocategorie), 'desktop:col-span-7')}>
            <SottocategorieTile
              slices={subComposition}
              excludedKeys={excludedKeys}
              netTotal={netSubTotal}
              ring={subCategoryRingSegments(subComposition, excludedKeys)}
              aside={describeSottocategorieAside(excludedKeys.size)}
              reading={describeSottocategorie(subComposition, excludedKeys, netSubTotal)}
              footer={SOTTOCATEGORIE_FOOTER}
              color={accentColor}
              onToggle={toggleSubKey}
              onReset={() => setExclusion({ id: costCenter.id, keys: new Set() })}
              collapse={sections.collapse(COST_CENTER_SECTION_IDS.centroSottocategorie)}
              asideWhenClosed={describeSottocategorieClosedAside(excludedKeys.size)}
            />
          </div>
          <div className={cn(TILE_ROW_CELL_CLASS, tablet.cellClass(COST_CENTER_SECTION_IDS.centroMovimenti), 'desktop:col-span-12')}>
            <MovimentiTile
              expenses={sortedExpenses}
              now={now}
              aside={describeMovimentiAside(summary)}
              reading={describeMovimenti(summary)}
              collapse={sections.collapse(COST_CENTER_SECTION_IDS.centroMovimenti)}
              asideWhenClosed={narrativeToText(describeMovimentiAside(summary))}
              visibleCount={visibleCount}
              onShowMore={() => setListWindow({ id: costCenter.id, count: visibleCount + MOVEMENTS_PAGE_SIZE })}
              onOpen={setEditingExpense}
              onUnlink={(expense) => handleUnlink([expense])}
              onUnlinkSeries={askUnlinkSeries}
              disabled={isDemo || held}
            />
          </div>
          </div>
          </RowAnswers>
        </div>
        </div>
      )}
      </div>
      </div>

      <LinkExpensesDialog open={linkOpen} onClose={() => setLinkOpen(false)} costCenter={costCenter} onLink={handleLink} returnFocusTo={linkButtonRef} />
      <UnlinkSeriesDialog request={unlinkSeries} centerName={costCenter.name} onClose={() => setUnlinkSeries(null)} onUnlink={handleUnlink} busy={unlinking} />
      {/* The form Tracciamento uses, with its own save, reconciliation and invalidations
          (it already refreshes the centers); unlinking from inside it works too. */}
      <ExpenseDialog open={editingExpense !== null} expense={editingExpense} onClose={() => setEditingExpense(null)} onSuccess={refreshAfterLinkChange} />
    </div>
  );
}
