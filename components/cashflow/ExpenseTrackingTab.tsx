/**
 * Cashflow › Tracciamento — a verdict over a tile grid (2026-08-22).
 *
 * The tab answers «come sta andando il mese (o il periodo scelto)?» before any number: the
 * rule-generated verdict (lib/utils/cashflowNarrative.ts) sits at the top next to the period
 * picker, and under it a 12-column bento of tiles, each answering ONE question with a reading
 * line over its figures. The inventory (TransactionFeed / ExpenseTable) is the last tile.
 *
 *   Below desktop:    ONE sequence, the desktop DOM (DESIGN.md → The First-Screen Rule;
 *                     composed since 2026-10-12): title → [periodo · Aggiungi] in the
 *                     verdict's axis slot → the first sentence (or the title alone) → the strip of
 *                     three — Entrate, Spese, Risparmio, the trio of THE tile lifted whole — → the
 *                     calendar's scope line → «Il perché» → Cashflow del periodo, open, its trio's
 *                     values hidden and its chart at 120px → «Il resto della pagina» → Spese,
 *                     Entrate, Risparmio nel tempo, Movimenti as closed rows (`useMobileSections`,
 *                     doc/guide/cashflow-tracciamento.md § Composizione mobile). The «+» saves and
 *                     opens Movimenti on the row it wrote, the focus on it.
 *   Desktop (12 col): Cashflow del periodo (5, 2 rows) | Spese (4) | Entrate (3)
 *                                                      | Risparmio nel tempo (7)
 *                     Movimenti (12)
 *
 * ONE period axis governs the verdict and every tile — and what the tab READS: the page hands it
 * the rows of `trackingWindow(period)` (lib/utils/expenseWindows.ts: the period and the twelve
 * months before it), not the account's history, so the period lives in the page beside that read
 * and a new period is a new read. While one is in flight the pickers stay mounted and the tiles
 * wait as a skeleton. The toolbar filters (search, categories,
 * subcategory, account, owner, sort) narrow ONLY the Movimenti list: a verdict computed on the
 * «Alimentari» filter would read «speso più di quanto è entrato» over a slice that has no
 * income by construction.
 *
 * FILTER ARCHITECTURE (unchanged): period → type/category → subcategory, with the cascading
 * reset (changing the category selection resets the subcategory). The owner filter
 * («Intestatario», lib/utils/movementsOwnerFilter.ts) exists only with Divisione on. Every
 * number the tiles show is born in lib/utils/tracciamentoSummary.ts; the words in
 * cashflowNarrative.ts.
 */
'use client';

import { useEffect, useEffectEvent, useState, useMemo, useCallback, useRef } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/contexts/AuthContext';
import { useActiveAccount } from '@/contexts/ActiveAccountContext';
import { useDemoMode } from '@/lib/hooks/useDemoMode';
import { Expense, ExpenseCategory, ExpenseType, EXPENSE_TYPE_LABELS } from '@/types/expenses';
import type { FamilyMember } from '@/types/assets';
import {
  OWNER_FILTER_ALL,
  listOwnerFilterOptions,
  matchesOwnerFilter,
} from '@/lib/utils/movementsOwnerFilter';
import {
  getExpensesByRecurringParentId,
  getExpensesByInstallmentParentId,
} from '@/lib/services/expenseService';
import { isRepayableDebt } from '@/lib/utils/mortgageRepayment';
import { queryKeys } from '@/lib/query/queryKeys';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { X, Search, Download, Plus, ArrowRight, MessageSquarePlus } from 'lucide-react';
import Link from 'next/link';

import type { SavedExpense } from '@/components/expenses/ExpenseDialog';
import { EXPENSE_DIALOGS, LazyExpenseDialog, LazyLinkSeriesDialog, LazySeriesDeleteDialog } from '@/components/expenses/lazyExpenseDialogs';
import { useOpenedOnce, usePreloadWhenIdle } from '@/components/ui/lazy-component';
import { ExpenseTable } from '@/components/expenses/ExpenseTable';
import { isTransferableProperty } from '@/lib/utils/propertyTransfer';
import { housesByLoan } from '@/lib/utils/propertyLink';
import { resolveSeriesDeleteMode, type SeriesDeleteRequest } from '@/lib/utils/seriesDelete';
import type { LinkSeriesRequest } from '@/components/expenses/LinkSeriesDialog';
import { useAssets } from '@/lib/hooks/useAssets';
import { TransactionFeed } from '@/components/cashflow/TransactionFeed';
import { EmptyPeriodAddButton } from '@/components/cashflow/EmptyPeriodAddButton';
import { SegmentedControl } from '@/components/ui/segmented-control';
import { MobileFiltersDrawer } from '@/components/cashflow/MobileFiltersDrawer';
import { PageVerdict, type PendingVerdict } from '@/components/ui/page-verdict';
import { TILE_CELL_CLASS, TILE_FOOTER_ACTION_CLASS, TILE_ROW_CELL_CLASS } from '@/components/ui/tile';
import { TileGridSkeleton } from '@/components/ui/tile-grid-skeleton';
import { ErrorNotice } from '@/components/ui/error-notice';
import { composeClosedVerdict } from '@/lib/utils/closedVerdict';
import { VerdictStrip } from '@/components/ui/verdict-strip';
import { PageRest } from '@/components/ui/page-rest';
import { NarrativeText } from '@/components/ui/narrative-text';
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
import { liftedBlocks } from '@/lib/utils/verdictStrip';
import { narrativeToText } from '@/lib/utils/narrative';
import { describeReadFailure, resolveSurfaceState } from '@/lib/utils/statesNarrative';
import { CategoryTile } from '@/components/dashboard/overview/CategoryTile';
import { CashflowPeriodoTile, isCashflowPeriodoLiftedBlock, type SpendingProjection } from '@/components/cashflow/tiles/CashflowPeriodoTile';
import { RisparmioTile } from '@/components/cashflow/tiles/RisparmioTile';
import { MovimentiTile } from '@/components/cashflow/tiles/MovimentiTile';

import { format } from 'date-fns';
import { toast } from 'sonner';
import { PeriodPicker } from '@/components/ui/period-picker';
import { type Period, periodLabel } from '@/lib/utils/period';
import { MultiSelect, type MultiSelectGroup } from '@/components/ui/multi-select';
import { getExpenseDate } from '@/lib/utils/expenseHelpers';
import { cn } from '@/lib/utils';
import { projectMonthEndSpending } from '@/lib/utils/overviewNarrative';
import {
  TRACKING_REST_ID,
  TRACKING_SECTION_IDS,
  buildTrailingMonthFlows,
  computePeriodDelta,
  currentComparisonWindow,
  filterExpensesByPeriod,
  previousComparisonWindow,
  previousPeriod,
  rankCategories,
  resolveAnchorMonth,
  resolveFlowWindow,
  resolvePeriodCalendar,
  FEED_PAGE_SIZE,
  growFeedWindow,
  selectTracciamentoStrip,
  splitSpendingAtDate,
  summarizeMovements,
  summarizePeriodCashflow,
  summarizeScheduled,
  summarizeSavingsHistory,
} from '@/lib/utils/tracciamentoSummary';
import { incomeRingSegments } from '@/lib/utils/categoryRing';
import {
  TRACKING_CLOSED_ASIDES,
  buildCashflowVerdict,
  describeCategoryShare,
  describeComparisonPhrase,
  describeNoIncomeCategory,
  describeDeficitMonths,
  describeFlowWindow,
  describeMonthWindow,
  describeMovements,
  describeMovementsCount,
  describePeriodCashflow,
  describePreviousPeriodLabel,
  describeProjectionReference,
  describeSavingsHistory,
  describeTrackingClosedAnswers,
  describeTrackingScope,
} from '@/lib/utils/cashflowNarrative';
import { RowAnswers } from '@/components/ui/row-answers';

/**
 * The rows of the phone composition, in the DOM's order (The Closed-Row Rule): every tile but
 * Cashflow del periodo, THE tile that never closes (The First-Screen Rule). Module-level, as the controller
 * asks (a literal array would rebuild every handler on every render). No row ever carries
 * `failed`: the tab reads two keys, and a failed read is the whole tab's `ErrorNotice`.
 */
const TRACKING_SECTIONS: readonly SectionSpec[] = [
  { id: TRACKING_SECTION_IDS.spese, eyebrow: 'Spese per categoria' },
  { id: TRACKING_SECTION_IDS.entrate, eyebrow: 'Entrate per categoria' },
  { id: TRACKING_SECTION_IDS.risparmio, eyebrow: 'Risparmio nel tempo' },
  { id: TRACKING_SECTION_IDS.movimenti, eyebrow: 'Movimenti' },
];
/** The four rows are always on the composed tab: their DOM order is the tablet's (since 2026-10-16). */
const TRACKING_ORDER = TRACKING_SECTIONS.map((section) => section.id);
/** Months of the income-vs-spending chart behind a month or a custom range. */
const FLOW_MONTHS = 6;
/** Months of the savings-rate history. */
const HISTORY_MONTHS = 12;

/** Desktop geometry of the tiles, for the loading skeleton (DESIGN.md → Tile Grid Skeleton). */
const SKELETON_CELLS = [
  { span: 5, rows: 2, lines: 8 },
  { span: 4, lines: 5 },
  { span: 3, lines: 3 },
  { span: 7, lines: 4 },
  { span: 12, lines: 8 },
];

// ─── Main component ───────────────────────────────────────────────────────────

interface ExpenseTrackingTabProps {
  /**
   * The rows of `trackingWindow(period)`: the period whole, scheduled rows included, and the twelve
   * months before it — what the delta, the flow chart and the savings history read behind the
   * period. NOT the account's history: a row outside the window is simply not here.
   */
  windowExpenses: Expense[];
  /** The page's axis, owned by the page because the window it reads follows it. */
  period: Period;
  onPeriodChange: (period: Period) => void;
  /** The years the pickers offer, from the account's oldest and newest row (`listExpenseYears`). */
  availableYears: number[];
  categories: ExpenseCategory[];
  /** The period's window or the categories are being read for the first time. */
  loading: boolean;
  /** The queries behind `windowExpenses`/`categories` failed: say so, never render zeros. */
  loadFailed: boolean;
  onRefresh: () => Promise<void>;
  /** id→name map for cash assets; built in the parent to avoid a cross-domain subscription here. */
  assetNameMap: Map<string, string>;
  /** Cashflow › Divisione is on: the owner filter and the owner chips exist. */
  splitEnabled: boolean;
  /** The household, from the settings — the people a row can be attributed to. */
  familyMembers: FamilyMember[];
  /**
   * The «Intestatario» filter this tab should open on, from `?owner=` — how «Attribuisci spese»
   * on Divisione hands over the rows to work through. Null on every other entry, which leaves
   * the filter where the reader left it.
   */
  initialOwnerId?: string | null;
  /**
   * The row this tab should open ON, from `?row=` — how «apri in Cashflow» on a card of the
   * Assistente lands on the row it wrote (2026-11-11): Movimenti opens, the list reaches the row,
   * the row is brought into view and marked. Read once at mount, forgotten by the next gesture.
   */
  linkedRowId?: string | null;
  /** «Chiedi all'Assistente» beside «Aggiungi» in the axis (2026-11; the page computes `isAssistantBridgeShown`). */
  showAssistantBridge?: boolean;
  /**
   * The tab is the one on screen. Every Cashflow tab stays mounted (`forceMount`), and a
   * `role="alert"` under `display: none` is never heard: `PageRest` remounts on activation
   * (`key`), so the failed-reads announcement — were there one — speaks for the tab that shows.
   */
  active: boolean;
}

interface ListFilters {
  selectedTypes: ExpenseType[];
  selectedCatIds: string[];
  /** 'all', or a subcategory id — only meaningful when ONE plain category is selected. */
  subCategoryId: string;
  searchQuery: string;
  /** 'all', or an account id present in the period. */
  accountId: string;
  /** 'all', 'common', 'unassigned' or a member id (movementsOwnerFilter.ts). */
  ownerId: string;
  /** The members that still exist, for the «unassigned» case. */
  knownMemberIds: Set<string>;
}

/**
 * Cumulative AND filtering (progressive narrowing): every active filter must match —
 * type/category, then subcategory, then the free-text search, then the account, then the
 * owner. OR would widen the list (Type="income" OR Category="groceries"); AND narrows it.
 */
function applyListFilters(expenses: Expense[], filters: ListFilters): Expense[] {
  let filtered = expenses;

  if (filters.selectedTypes.length > 0 || filters.selectedCatIds.length > 0) {
    const typeSet = new Set(filters.selectedTypes);
    const catIdSet = new Set(filters.selectedCatIds);
    filtered = filtered.filter((e) => typeSet.has(e.type) || catIdSet.has(e.categoryId));
  }

  if (filters.subCategoryId !== 'all') {
    filtered = filtered.filter((e) => e.subCategoryId === filters.subCategoryId);
  }

  // Free-text search across notes, category name, subcategory name — plus amount. The
  // Italian decimal comma is normalised to a dot so "76,45" and "76.45" both work, then
  // substring-matched against the absolute amount with two decimals: "76" matches 76,45 /
  // 176 / 1276, "76,45" the exact amount. The sign is ignored — the UI never shows it.
  const q = filters.searchQuery.trim().toLowerCase();
  if (q) {
    const amountQuery = q.replace(',', '.');
    const isNumericQuery = amountQuery !== '' && !Number.isNaN(Number(amountQuery));
    filtered = filtered.filter((e) => {
      if (
        e.notes?.toLowerCase().includes(q) ||
        e.categoryName.toLowerCase().includes(q) ||
        e.subCategoryName?.toLowerCase().includes(q)
      ) {
        return true;
      }
      return isNumericQuery && Math.abs(e.amount).toFixed(2).includes(amountQuery);
    });
  }

  if (filters.accountId !== 'all') {
    filtered = filtered.filter((e) => e.linkedCashAssetId === filters.accountId);
  }

  if (filters.ownerId !== OWNER_FILTER_ALL) {
    filtered = filtered.filter((e) => matchesOwnerFilter(e, filters.ownerId, filters.knownMemberIds));
  }

  return filtered;
}

// Module-level loader: an `import()` inside the component keeps the React Compiler from compiling it.
const loadExpenseDeleteService = () => import('@/lib/services/expenseDeleteService');

/** Where the desktop list view is remembered; read once at mount, written on every switch. */
const LIST_VIEW_STORAGE_KEY = 'cashflow.movimenti.vista';

function readStoredListView(): 'feed' | 'table' {
  try {
    return typeof window !== 'undefined' && window.localStorage.getItem(LIST_VIEW_STORAGE_KEY) === 'table' ? 'table' : 'feed';
  } catch {
    return 'feed';
  }
}

function writeStoredListView(view: 'feed' | 'table'): void {
  try {
    window.localStorage.setItem(LIST_VIEW_STORAGE_KEY, view);
  } catch {
    // A blocked storage loses only the memory of the switch, never the switch.
  }
}

/**
 * CHECKLIST: When adding new ExpenseType values:
 * 1. Update EXPENSE_TYPE_LABELS in types/expenses.ts
 * 2. Add the dot, badge (and series, if it is a flow) colour in lib/constants/expenseTypeColors.ts
 * 3. Update the ORDER arrays in this file
 * 4. Add type validation in ExpenseDialog schema
 */
export function ExpenseTrackingTab({
  windowExpenses,
  period,
  onPeriodChange,
  availableYears,
  categories,
  loading,
  loadFailed,
  onRefresh,
  assetNameMap,
  splitEnabled,
  familyMembers,
  initialOwnerId = null,
  linkedRowId = null,
  showAssistantBridge = false,
  active,
}: ExpenseTrackingTabProps) {
  const { user } = useAuth();
  const { ownerId } = useActiveAccount();
  const isDemo = useDemoMode();
  const queryClient = useQueryClient();
  // The movement form, the row it edits with it: a delete drops both together (`dropDialogsOf`).
  const [expenseForm, setExpenseForm] = useState<{ open: boolean; expense: Expense | null }>({ open: false, expense: null });

  // The rows of the phone composition and the verdict's «Il perché» (The Closed-Row Rule, since
  // 2026-10-12): at 1440 every `collapse()` is `undefined` and the tab is the tab of every width.
  // The memory is per tab (`mobile-sections:cashflow:tracking`), the rest id prefixed — five
  // verdicts share one DOM.
  const sections = useMobileSections({ route: 'cashflow', tab: 'tracking', sections: TRACKING_SECTIONS, restId: TRACKING_REST_ID });
  // At 768 the same rows on two columns, in landscape in the index (2026-10-16, lib/utils/tabletComposition.ts).
  const stageRef = useTabletStage();
  const tablet = useTabletComposition({ sections, order: TRACKING_ORDER });

  // The row the «+» just saved, on a phone: Movimenti opens on it and the focus lands on its
  // button (`TransactionFeed.focusRowId`, the modal's `returnFocusTo`). Forgotten by the next
  // gesture — a period, a filter, «Carica altri», another save — never by an effect (2026-10-12).
  const [savedRowId, setSavedRowId] = useState<string | null>(null);
  const savedRowRef = useRef<HTMLButtonElement | null>(null);
  // The row a link asked for (`?row=`): the same landing, on every width and in both list views,
  // plus a mark — a programmatic focus after a click draws no ring. Forgotten with the saved row.
  const [linkedRow, setLinkedRow] = useState<string | null>(() => linkedRowId);
  const forgetSavedRow = () => {
    setSavedRowId(null);
    setLinkedRow(null);
  };

  // The one question a series adds to a delete from the feed: «solo questa o tutte?»
  const [seriesRequest, setSeriesRequest] = useState<SeriesDeleteRequest | null>(null);
  // «Collega la serie…» from a series row's detail (LinkSeriesDialog).
  const [linkRequest, setLinkRequest] = useState<LinkSeriesRequest | null>(null);

  // ─── The dialogs on demand (lazyExpenseDialogs.tsx) ───────────────────────────
  // Rendered from their first opening on; their code is preloaded once the rows are in. One asked
  // for before the code has landed covers nothing, so the page stays pressable: the latest press wins,
  // a new period, a switch of tab or account and the shell's «Altro» drop what is waiting (`dropPendingDialogs`), a delete only that row's own.
  const expenseDialogMounted = useOpenedOnce(expenseForm.open);
  const seriesDialogMounted = useOpenedOnce(seriesRequest !== null);
  const linkDialogMounted = useOpenedOnce(linkRequest !== null);
  usePreloadWhenIdle(EXPENSE_DIALOGS, !loading && !loadFailed);
  // Counted so the table drops its own waiting question too (`ExpenseTable.dropSignal`).
  const [dialogDrops, setDialogDrops] = useState(0);
  const dropOwnDialogs = useCallback(() => {
    setExpenseForm({ open: false, expense: null });
    setSeriesRequest(null);
    setLinkRequest(null);
  }, []);
  const dropPendingDialogs = useCallback(() => {
    dropOwnDialogs();
    setDialogDrops((count) => count + 1);
  }, [dropOwnDialogs]);
  // Functional updates: the second call of a delete comes after an await.
  const dropDialogsOf = useCallback((matches: (row: Expense) => boolean) => {
    setExpenseForm((current) => (current.expense && matches(current.expense) ? { open: false, expense: null } : current));
    setSeriesRequest((current) => (current && matches(current.expense) ? null : current));
    setLinkRequest((current) => (current && matches(current.expense) ? null : current));
  }, []);
  // So does a switch of account: the waiting dialog's row belongs to the other one.
  const [wasActive, setWasActive] = useState(active);
  const [seenOwnerId, setSeenOwnerId] = useState(ownerId);
  if (wasActive !== active || seenOwnerId !== ownerId) {
    setWasActive(active);
    setSeenOwnerId(ownerId);
    if (!active || seenOwnerId !== ownerId) dropPendingDialogs();
  }
  // Each opening asks for the code again: a mounted dialog whose download failed never retries on its own.
  const openExpenseForm = (expense: Expense | null) => {
    dropPendingDialogs();
    LazyExpenseDialog.preload().catch((error: unknown) => console.error('[lazyComponent] chunk failed to load', error));
    setExpenseForm({ open: true, expense });
  };
  const openNewFromEvent = useEffectEvent(() => openExpenseForm(null));
  // The phone's «Altro» drawer is the shell's: it says it opens, so a form on its way does not land over it.
  const dropOnShellMenu = useEffectEvent(() => dropPendingDialogs());
  useEffect(() => {
    const handler = () => dropOnShellMenu();
    window.addEventListener('shell:menu-open', handler);
    return () => window.removeEventListener('shell:menu-open', handler);
  }, []);

  // Opens the add-expense dialog when one of its sources fires the custom event (the header's «Nuova Spesa», the bottom-nav "+", an empty period's «Aggiungi una voce») — never
  // in demo (2026-10-12): the FAB is not drawn there (`isAddExpenseFabShown`), and a stray event
  // must not open a form that writes to the shared account (`useDemoMode` gates every mutation).
  useEffect(() => {
    const handler = () => {
      if (isDemo) return;
      openNewFromEvent();
    };
    window.addEventListener('cashflow:add-expense', handler);
    return () => window.removeEventListener('cashflow:add-expense', handler);
  }, [isDemo]);
  // The cash accounts: the detail names the account a row moves, and a series is linked to one.
  const { data: allAssets } = useAssets(ownerId ?? undefined);
  const cashAccounts = useMemo(() => (allAssets ?? []).filter((a) => a.type === 'cash' && a.assetClass === 'cash'), [allAssets]);
  const pensionFundIds = useMemo(() => new Set((allAssets ?? []).filter((a) => a.type === 'pensionFund').map((a) => a.id)), [allAssets]);
  // Every asset's name: a transfer can land on a property (a deposit on a house, 2026-10-10), not only on an account.
  const accountNames = useMemo(() => new Map((allAssets ?? []).map((a) => [a.id, a.name.trim()])), [allAssets]);
  // Loans an instalment can repay (lib/utils/mortgageRepayment.ts); the names cover every loan
  // and property, so a row whose debt was repaid in full still names what it repaid.
  const repayableLoans = useMemo(() => (allAssets ?? []).filter(isRepayableDebt), [allAssets]);
  const propertyNames = useMemo(() => new Map((allAssets ?? []).filter((a) => a.type === 'loan' || a.type === 'realestate').map((a) => [a.id, a.name.trim()])), [allAssets]);
  // The houses a series can be linked to («Legata all'immobile»): the properties a sale in Compravendita sells.
  const houses = useMemo(() => (allAssets ?? []).filter(isTransferableProperty), [allAssets]);
  const houseNames = useMemo(() => new Map(houses.map((a) => [a.id, a.name.trim()])), [houses]);
  const loanHouses = useMemo(() => housesByLoan(allAssets ?? []), [allAssets]);

  // Desktop list view: the day-grouped feed (default, shared with mobile) or the dense table.
  // Remembered (localStorage), like Patrimonio's toggles: a reader who works in the table
  // should not re-pick it on every visit (it reset to «Feed» until 2026-09-14).
  const [desktopListView, setDesktopListView] = useState<'feed' | 'table'>(() => readStoredListView());
  const changeListView = (view: 'feed' | 'table') => {
    setDesktopListView(view);
    writeStoredListView(view);
  };

  // The feed's visible window, stored WITH the filters it belongs to: when the filters change
  // the key no longer matches and the window falls back to the first page, with no effect
  // and no extra render (AGENTS.md → React Query and Derived State).
  const [feedWindow, setFeedWindow] = useState<{ filterKey: string; count: number } | null>(null);

  // Free-text search — applied after type/category filters.
  const [searchQuery, setSearchQuery] = useState('');

  // Sort key for the mobile/tablet flat list.
  const [mobileSortKey, setMobileSortKey] = useState<
    'date-desc' | 'date-asc' | 'amount-desc' | 'amount-asc' | 'category-asc'
  >('date-desc');

  // Multi-select category filter: selectedTypes covers all categories of a type;
  // selectedCatIds covers individually picked categories.
  const [selectedTypes, setSelectedTypes] = useState<ExpenseType[]>([]);
  const [selectedCatIds, setSelectedCatIds] = useState<string[]>([]);
  const [selectedSubCategoryId, setSelectedSubCategoryId] = useState<string>('all');

  // Conto corrente filter — 'all' means no account filter applied.
  const [selectedAccountId, setSelectedAccountId] = useState<string>('all');

  // Intestatario filter (Divisione only) — 'all' means no owner filter applied.
  const [selectedOwnerId, setSelectedOwnerId] = useState<string>(initialOwnerId ?? OWNER_FILTER_ALL);
  // A link arriving from Divisione changes `?owner=` without remounting this tab (it is
  // `forceMount`), so the initializer above would never run again. Settled DURING render on the
  // param as its subject — never `useEffect + setState`, which would paint one frame of the old
  // filter (AGENTS.md § React Compiler and the hooks rules → react-hooks/set-state-in-effect, answer 3).
  const [ownerParamSeen, setOwnerParamSeen] = useState<string | null | undefined>(initialOwnerId);
  if (ownerParamSeen !== initialOwnerId) {
    setOwnerParamSeen(initialOwnerId);
    setSelectedOwnerId(initialOwnerId ?? OWNER_FILTER_ALL);
  }

  // Receives individual category IDs from MultiSelect; promotes to type-level when
  // ALL categories of a type are selected (covers deleted-category edge case).
  const handleSelectCategories = (values: string[]) => {
    forgetSavedRow();
    const ORDER: ExpenseType[] = ['income', 'fixed', 'variable', 'debt'];
    const newTypes: ExpenseType[] = [];
    const newCatIds: string[] = [];
    for (const type of ORDER) {
      const typeCats = categories.filter((c) => c.type === type);
      if (typeCats.length === 0) continue;
      if (typeCats.every((c) => values.includes(c.id))) {
        newTypes.push(type);
      } else {
        typeCats.filter((c) => values.includes(c.id)).forEach((c) => newCatIds.push(c.id));
      }
    }
    setSelectedTypes(newTypes);
    setSelectedCatIds(newCatIds);
    setSelectedSubCategoryId('all');
  };

  // Resets what the toolbar owns — never the period, which is the page's axis (the picker's).
  const handleResetFilters = () => {
    forgetSavedRow();
    setSelectedTypes([]);
    setSelectedCatIds([]);
    setSelectedSubCategoryId('all');
    setSearchQuery('');
    setSelectedAccountId('all');
    setSelectedOwnerId(OWNER_FILTER_ALL);
    setMobileSortKey('date-desc');
  };

  // Every gesture that moves the list forgets the saved row: the same setters, one line each.
  const handlePeriodChange = (next: Period) => {
    // The rows the waiting dialog was asked on give way; after a failed download it would open by itself.
    dropPendingDialogs();
    forgetSavedRow();
    onPeriodChange(next);
  };
  const handleSearchChange = (query: string) => {
    forgetSavedRow();
    setSearchQuery(query);
  };
  const handleSubCategoryChange = (id: string) => {
    forgetSavedRow();
    setSelectedSubCategoryId(id);
  };
  const handleAccountChange = (id: string) => {
    forgetSavedRow();
    setSelectedAccountId(id);
  };
  const handleOwnerChange = (id: string) => {
    forgetSavedRow();
    setSelectedOwnerId(id);
  };
  const handleSortChange = (key: typeof mobileSortKey) => {
    forgetSavedRow();
    setMobileSortKey(key);
  };

  // One clock per mount, like the Panoramica: the verdict's tense, the projection's day, the
  // end of a year still running.
  const now = useMemo(() => new Date(), []);

  // The period slice: the calendar's bounds, whole. «Il 2026» is January → December even in
  // August, so a materialised instalment due in October is in the tiles AND in the list.
  // `scheduled` is the part of it that has not happened yet: the verdict names it, the list
  // marks each such row, and no figure passes a forecast off as a fact.
  //
  // The toolbar filters below narrow `filteredExpenses` (the Movimenti list), never this.
  const expenses = useMemo(() => filterExpensesByPeriod(windowExpenses, period), [windowExpenses, period]);
  const scheduled = useMemo(() => summarizeScheduled(expenses, now), [expenses, now]);

  const handleAddExpense = () => openExpenseForm(null);

  /**
   * Export the current filtered view as a semicolon-delimited CSV.
   * Semicolon delimiter is standard in Italian Excel. BOM ensures UTF-8 recognition.
   */
  // Sanitize a cell value against CSV formula injection (OWASP A03).
  // Strings starting with =, +, -, @, TAB, or CR are prefixed with a single quote,
  // which Excel/LibreOffice treat as a text literal, not a formula.
  const sanitizeCSVCell = (s: string): string => (/^[=+\-@\t\r]/.test(s) ? `'${s}` : s);

  const handleExportCSV = () => {
    const headers = [
      'Data',
      'Tipo',
      'Categoria',
      'Sottocategoria',
      'Importo (\u20ac)',
      'Note',
      'Conto',
      'Link',
    ];
    const rows = filteredExpenses.map((e) => [
      format(getExpenseDate(e.date), 'dd/MM/yyyy'),
      EXPENSE_TYPE_LABELS[e.type] || e.type,
      sanitizeCSVCell(e.categoryName),
      sanitizeCSVCell(e.subCategoryName || ''),
      e.amount.toFixed(2).replace('.', ','),
      sanitizeCSVCell(e.notes || ''),
      sanitizeCSVCell(e.linkedCashAssetId ? (assetNameMap.get(e.linkedCashAssetId) ?? '') : ''),
      sanitizeCSVCell(e.link || ''),
    ]);
    const csvContent = [headers, ...rows]
      .map((row) => row.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(';'))
      .join('\n');
    const blob = new Blob(['\uFEFF' + csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `cashflow-${format(new Date(), 'yyyy-MM-dd')}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 100);
    toast.success('Export completato');
  };

  const handleEditExpense = (expense: Expense) => openExpenseForm(expense);

  const handleDialogClose = () => setExpenseForm({ open: false, expense: null });

  /**
   * A save on a phone opens Movimenti on the row it wrote (since 2026-10-12): only when the row is in
   * the period and passes the list's filters — read off the ROW, since the list in this closure
   * precedes the refetch — otherwise nothing opens, period and filters stay, the toast says it
   * saved. `reveal` opens the row, scrolls to it and focuses its trigger; the feed then moves the
   * focus to the row's button when it lands (or the modal does, closing on `returnFocusTo`).
   */
  const handleSuccess = async (saved: SavedExpense | null) => {
    forgetSavedRow();
    if (saved && sections.compact) {
      const inPeriod = filterExpensesByPeriod([saved.row], period).length === 1;
      const passesFilters = applyListFilters([saved.row], listFilters).length === 1;
      if (inPeriod && passesFilters) {
        setSavedRowId(saved.id);
        sections.reveal(TRACKING_SECTION_IDS.movimenti);
      }
    }
    // Trigger parent refresh (re-fetch all data)
    await onRefresh();
  };

  const deleteSingleExpense = useCallback(
    async (expense: Expense) => {
      // Read before the try: the React Compiler refuses a logical expression inside a try/catch.
      const invalidationOwner = user && ownerId ? ownerId : null;
      // Its fee row goes with it (lib/services/expenseDeleteService.ts).
      const isThisRow = (row: Expense) => row.id === expense.id || row.feeOfTransferId === expense.id;
      dropDialogsOf(isThisRow);
      try {
        // The row, its fee and what they had moved, in one transaction, on what they hold now (mirror of ExpenseTable's delete).
        const { deleteRowsGivingBack } = await loadExpenseDeleteService();
        await deleteRowsGivingBack(expense.userId, [expense]);
        if (invalidationOwner) queryClient.invalidateQueries({ queryKey: queryKeys.assets.all(invalidationOwner) });
        dropDialogsOf(isThisRow);
        if (invalidationOwner) queryClient.invalidateQueries({ queryKey: queryKeys.costCenters.all(invalidationOwner) });
        toast.success('Voce eliminata con successo');
        await onRefresh();
      } catch (error) {
        console.error('Error deleting expense:', error);
        toast.error("Errore nell'eliminazione della voce");
        // Some rows may be gone, their money back: a long series is several transactions, and an answer can be lost.
        if (invalidationOwner) queryClient.invalidateQueries({ queryKey: queryKeys.assets.all(invalidationOwner) });
        void onRefresh();
      }
    },
    [user, ownerId, queryClient, onRefresh, dropDialogsOf],
  );

  /**
   * Delete a transaction from the feed's detail. A plain row reaches here on the SECOND press
   * of the detail's armed «Elimina» (the reading printed the consequence in between), so it is
   * deleted immediately. A row of an instalment plan or a recurring series reaches here on the
   * first press, unarmed, and opens `SeriesDeleteDialog` — the one question the series adds,
   * «solo questa o tutte?» (the same modal the table uses) — which is its confirmation.
   */
  const handleDeleteExpense = useCallback(
    (expense: Expense) => {
      const mode = resolveSeriesDeleteMode(expense);
      if (mode) {
        dropPendingDialogs();
        LazySeriesDeleteDialog.preload().catch((error: unknown) => console.error('[lazyComponent] chunk failed to load', error));
        setSeriesRequest({ expense, mode });
        return;
      }
      void deleteSingleExpense(expense);
    },
    [deleteSingleExpense, dropPendingDialogs],
  );

  const deleteAllRecurringExpenses = async (recurringParentId: string) => {
    // The series query is scoped by owner (firestore.rules refuses an unscoped list), so
    // without an owner there is nothing to delete — and no way to ask for it.
    if (!ownerId) return;
    const invalidationOwner = user && ownerId ? ownerId : null;
    const isOfSeries = (row: Expense) => row.recurringParentId === recurringParentId;
    dropDialogsOf(isOfSeries);
    try {
      // Give back what the occurrences already happened have applied, their fees included
      // (lib/utils/expenseFee.ts: each occurrence may carry a fee row of its own).
      const seriesExpenses = await getExpensesByRecurringParentId(ownerId, recurringParentId);
      const seriesIds = new Set(seriesExpenses.map((row) => row.id));
      dropDialogsOf((row) => seriesIds.has(String(row.feeOfTransferId)));
      const { deleteRowsGivingBack } = await loadExpenseDeleteService();
      await deleteRowsGivingBack(ownerId, seriesExpenses);
      if (invalidationOwner) queryClient.invalidateQueries({ queryKey: queryKeys.assets.all(invalidationOwner) });
      dropDialogsOf(isOfSeries);
      dropDialogsOf((row) => seriesIds.has(String(row.feeOfTransferId)));
      if (invalidationOwner) queryClient.invalidateQueries({ queryKey: queryKeys.costCenters.all(invalidationOwner) });
      toast.success('Tutte le voci ricorrenti sono state eliminate');
      await onRefresh();
    } catch (error) {
      console.error('Error deleting recurring expenses:', error);
      toast.error("Errore nell'eliminazione delle voci ricorrenti");
      // Some rows may be gone, their money back: a long series is several transactions, and an answer can be lost.
      if (invalidationOwner) queryClient.invalidateQueries({ queryKey: queryKeys.assets.all(invalidationOwner) });
      void onRefresh();
    }
  };

  const deleteAllInstallmentExpenses = async (installmentParentId: string) => {
    // The series query is scoped by owner (firestore.rules refuses an unscoped list), so
    // without an owner there is nothing to delete — and no way to ask for it.
    if (!ownerId) return;
    const invalidationOwner = user && ownerId ? ownerId : null;
    const isOfPlan = (row: Expense) => row.installmentParentId === installmentParentId;
    dropDialogsOf(isOfPlan);
    try {
      // Give back what the instalments already due have applied, their fees included.
      const seriesExpenses = await getExpensesByInstallmentParentId(ownerId, installmentParentId);
      const seriesIds = new Set(seriesExpenses.map((row) => row.id));
      dropDialogsOf((row) => seriesIds.has(String(row.feeOfTransferId)));
      const { deleteRowsGivingBack } = await loadExpenseDeleteService();
      await deleteRowsGivingBack(ownerId, seriesExpenses);
      if (invalidationOwner) queryClient.invalidateQueries({ queryKey: queryKeys.assets.all(invalidationOwner) });
      dropDialogsOf(isOfPlan);
      dropDialogsOf((row) => seriesIds.has(String(row.feeOfTransferId)));
      if (invalidationOwner) queryClient.invalidateQueries({ queryKey: queryKeys.costCenters.all(invalidationOwner) });
      toast.success('Tutte le rate sono state eliminate');
      await onRefresh();
    } catch (error) {
      console.error('Error deleting installment expenses:', error);
      toast.error("Errore nell'eliminazione delle rate");
      // Some rows may be gone, their money back: a long series is several transactions, and an answer can be lost.
      if (invalidationOwner) queryClient.invalidateQueries({ queryKey: queryKeys.assets.all(invalidationOwner) });
      void onRefresh();
    }
  };

  // Build grouped MultiSelect options: one group per ExpenseType with real categories.
  // The MultiSelect component handles group-level select-all natively via its toggleGroup.
  const categoryMultiSelectOptions = useMemo((): MultiSelectGroup[] => {
    const ORDER: ExpenseType[] = ['income', 'fixed', 'variable', 'debt', 'transfer'];
    return ORDER.map((type) => {
      const cats = categories.filter((c) => c.type === type);
      if (cats.length === 0) return null;
      return {
        heading: EXPENSE_TYPE_LABELS[type],
        options: cats.map((cat) => ({ value: cat.id, label: cat.name })),
        collapseGroupBadge: true,
      };
    }).filter((g): g is NonNullable<typeof g> => g !== null);
  }, [categories]);

  // Expand type-level selections to individual IDs so MultiSelect checkboxes stay in sync.
  const multiSelectValue = useMemo(() => {
    const result: string[] = [];
    for (const type of selectedTypes) {
      categories.filter((c) => c.type === type).forEach((c) => result.push(c.id));
    }
    result.push(...selectedCatIds);
    return result;
  }, [selectedTypes, selectedCatIds, categories]);

  // Subcategory options: only when exactly ONE plain category is selected.
  const soloSelectedCategory = useMemo(() => {
    if (selectedCatIds.length !== 1) return null;
    return categories.find((c) => c.id === selectedCatIds[0]) ?? null;
  }, [categories, selectedCatIds]);

  const subCategoryOptions = useMemo(() => {
    if (!soloSelectedCategory) return [];
    return soloSelectedCategory.subCategories.map((sub) => ({
      ...sub,
      categoryName: soloSelectedCategory.name,
      categoryId: soloSelectedCategory.id,
    }));
  }, [soloSelectedCategory]);

  // Account options: accounts that appear in the LISTED rows — the filter narrows the list,
  // so an account that only a scheduled row touches must still be offered.
  // Only shown when at least 2 distinct accounts exist (otherwise the filter is useless).
  const accountOptions = useMemo(() => {
    const ids = new Set<string>();
    for (const e of expenses) {
      if (e.linkedCashAssetId) ids.add(e.linkedCashAssetId);
    }
    return Array.from(ids).map((id) => ({
      id,
      name: assetNameMap.get(id) ?? id,
    }));
  }, [expenses, assetNameMap]);

  // A selected account that no longer appears in the period (the user moved to a month with
  // no movement on it) is no filter at all: derived, never reset through an effect.
  const effectiveAccountId = accountOptions.some((a) => a.id === selectedAccountId) ? selectedAccountId : 'all';

  // Owner options exist only with Divisione on: «Tutti · In comune · {members}», plus «Senza
  // intestatario» when the period holds rows of a deleted member. A selection the options no
  // longer offer (the feature switched off, a member removed) is no filter — derived, never reset.
  const ownerOptions = useMemo(
    () => (splitEnabled ? listOwnerFilterOptions(expenses, familyMembers) : []),
    [splitEnabled, expenses, familyMembers],
  );
  const knownMemberIds = useMemo(() => new Set(familyMembers.map((member) => member.id)), [familyMembers]);
  const memberNames = useMemo(
    () => (splitEnabled ? new Map(familyMembers.map((member) => [member.id, member.name])) : null),
    [splitEnabled, familyMembers],
  );
  const effectiveOwnerId = ownerOptions.some((option) => option.value === selectedOwnerId)
    ? selectedOwnerId
    : OWNER_FILTER_ALL;

  // A list filter is active when the toolbar narrows the inventory — the period is not a filter.
  const hasActiveFilters =
    selectedTypes.length > 0 ||
    selectedCatIds.length > 0 ||
    selectedSubCategoryId !== 'all' ||
    searchQuery !== '' ||
    effectiveAccountId !== 'all' ||
    effectiveOwnerId !== OWNER_FILTER_ALL;

  // Count of active drawer-internal filters shown on the mobile "Filtri" badge.
  // Period and search are excluded — they are always visible inline on mobile.
  const mobileActiveFilterCount = useMemo(() => {
    let count = 0;
    if (searchQuery.trim() !== '') count++;
    if (selectedTypes.length > 0 || selectedCatIds.length > 0) count++;
    if (selectedSubCategoryId !== 'all') count++;
    if (effectiveAccountId !== 'all') count++;
    if (effectiveOwnerId !== OWNER_FILTER_ALL) count++;
    return count;
  }, [searchQuery, selectedTypes, selectedCatIds, selectedSubCategoryId, effectiveAccountId, effectiveOwnerId]);

  // The list's filters, as one object: the Movimenti list reads them, and so does a save on a
  // phone, to know whether the row it wrote would be listed.
  const listFilters: ListFilters = {
    selectedTypes,
    selectedCatIds,
    subCategoryId: soloSelectedCategory ? selectedSubCategoryId : 'all',
    searchQuery,
    accountId: effectiveAccountId,
    ownerId: effectiveOwnerId,
    knownMemberIds,
  };

  // Left to the React Compiler: a manual useMemo here could not be preserved (its inputs are
  // themselves derived) and the skip would have un-memoized the whole component.
  const filteredExpenses = applyListFilters(expenses, listFilters);

  // A linked row (`?row=`) on a composed width: Movimenti is a closed row there, so it opens on
  // the row once — when the row is in the list, which is after the first read. A timer, as every
  // state change an effect asks for (AGENTS.md § React Compiler and the hooks rules).
  const linkedRowListed = linkedRow !== null && filteredExpenses.some((expense) => expense.id === linkedRow);
  const linkedRowRevealed = useRef(false);
  const revealLinkedRow = useEffectEvent(() => {
    linkedRowRevealed.current = true;
    sections.reveal(TRACKING_SECTION_IDS.movimenti);
    // The feed centres the row once the panel has settled (`TransactionFeed`'s focus effect).
  });
  useEffect(() => {
    if (!linkedRowListed || !sections.compact || linkedRowRevealed.current) return;
    const timer = setTimeout(() => revealLinkedRow(), 0);
    return () => clearTimeout(timer);
  }, [linkedRowListed, sections.compact]);

  // The feed shows the first page again whenever the filters change (the stored window
  // belongs to the filters it was opened under).
  const filterKey = JSON.stringify([period, selectedTypes, selectedCatIds, selectedSubCategoryId, searchQuery, effectiveAccountId, effectiveOwnerId]);
  const mobileShowCount = feedWindow?.filterKey === filterKey ? feedWindow.count : FEED_PAGE_SIZE;
  // `shown` is what the feed draws, which may exceed the stored window after a save from the «+»
  // (the feed widens to the saved row): the next page starts from there, or rows went away.
  const showMore = (shown: number) => {
    forgetSavedRow();
    setFeedWindow({ filterKey, count: growFeedWindow({ stored: mobileShowCount, shown }) });
  };

  // categoryId → { icon, color } lookup for mobile row icon badges.
  const categoryMetaMap = useMemo(
    () => new Map(categories.map((c) => [c.id, { icon: c.icon, color: c.color }])),
    [categories],
  );

  // Sort the filtered list for the mobile/tablet flat list.
  // date-desc also gets an explicit sort — never rely on Firestore document order.
  const mobileSortedExpenses = useMemo(() => {
    return [...filteredExpenses].sort((a, b) => {
      switch (mobileSortKey) {
        case 'date-desc':
          return getExpenseDate(b.date).getTime() - getExpenseDate(a.date).getTime();
        case 'date-asc':
          return getExpenseDate(a.date).getTime() - getExpenseDate(b.date).getTime();
        case 'amount-desc':
          return Math.abs(b.amount) - Math.abs(a.amount);
        case 'amount-asc':
          return Math.abs(a.amount) - Math.abs(b.amount);
        case 'category-asc':
          return a.categoryName.localeCompare(b.categoryName, 'it');
        default:
          return 0;
      }
    });
  }, [filteredExpenses, mobileSortKey]);

  // ─── Tile figures (lib/utils/tracciamentoSummary.ts) and words (cashflowNarrative.ts) ──

  const totals = useMemo(() => summarizePeriodCashflow(expenses), [expenses]);

  // The previous period's totals, for the deltas and the projection's reference; null when
  // the period has no honest predecessor (a custom range).
  const previousTotals = useMemo(() => {
    const previous = previousPeriod(period, now);
    return previous ? summarizePeriodCashflow(filterExpensesByPeriod(windowExpenses, previous)) : null;
  }, [windowExpenses, period, now]);

  // The delta compares like with like. `totals` spans the whole period — for a year still
  // running that includes months the previous year cannot match, for the month in progress the
  // days not yet lived — so the percentages are computed on the two comparable windows instead
  // (`describeComparisonPhrase` names them: «su gen–ago 2025», «sui primi 14 giorni di agosto»).
  // Only the delta is scoped; every figure the tiles print stays the period's own, and the
  // projection's reference above stays LAST MONTH WHOLE.
  const delta = useMemo(() => {
    const current = currentComparisonWindow(period, now);
    const previous = previousComparisonWindow(period, now);
    if (!current || !previous) return null;
    return computePeriodDelta(
      summarizePeriodCashflow(filterExpensesByPeriod(windowExpenses, current)),
      summarizePeriodCashflow(filterExpensesByPeriod(windowExpenses, previous)),
    );
  }, [windowExpenses, period, now]);

  const verdict = useMemo(() => buildCashflowVerdict({ period, now, totals, delta, scheduled }), [period, now, totals, delta, scheduled]);
  const comparisonPhrase = describeComparisonPhrase(period, now);
  const previousLabel = describePreviousPeriodLabel(period, now);

  // The income-vs-spending bars: the trailing months for a month, the year's own months for a year.
  const flows = useMemo(() => {
    const window = resolveFlowWindow(period, now, FLOW_MONTHS);
    return buildTrailingMonthFlows(windowExpenses, window.endYear, window.endMonth, window.count, now);
  }, [windowExpenses, period, now]);
  const anchor = useMemo(() => resolveAnchorMonth(period, now), [period, now]);
  // Only a month is ONE bar of the chart; a year or a range is the whole axis.
  const highlightKey = period.kind === 'month' ? `${anchor.year}-${String(anchor.month).padStart(2, '0')}` : null;

  const savingsHistory = useMemo(
    () => summarizeSavingsHistory(buildTrailingMonthFlows(windowExpenses, anchor.year, anchor.month, HISTORY_MONTHS), now),
    [windowExpenses, anchor, now],
  );

  // Where spending lands at the current pace — only while the month is still running.
  const calendar = resolvePeriodCalendar(period, now);
  const projection = useMemo((): SpendingProjection | null => {
    const reference = describeProjectionReference(period);
    if (!calendar || !reference) return null;
    // A row dated after today (an instalment, a recurring entry) is neither spent yet nor to
    // be scaled by the days left: it is added as it is.
    const { spentToDate, scheduled } = splitSpendingAtDate(expenses, now);
    const paced = projectMonthEndSpending(spentToDate, calendar.dayOfMonth, calendar.daysInMonth);
    if (paced === null) return null;
    return { projected: paced + scheduled, previousExpenses: previousTotals?.expenses ?? null, previousLabel: reference };
  }, [period, calendar, expenses, now, previousTotals]);

  const expenseRanking = useMemo(() => rankCategories(expenses, 'expenses'), [expenses]);
  const incomeRanking = useMemo(() => rankCategories(expenses, 'income'), [expenses]);
  const incomeRing = useMemo(() => incomeRingSegments(incomeRanking), [incomeRanking]);
  // What the closed rows answer in the landscape index, from the figures the tiles already hold.
  const rowAnswers = useMemo(
    () => describeTrackingClosedAnswers({ expenseRanking, incomeRanking, savingsHistory }),
    [expenseRanking, incomeRanking, savingsHistory],
  );

  // The inventory describes what is LISTED: with a filter on, the reading counts the filtered
  // rows. `now` splits them into happened and scheduled — the clause the tiles above need.
  const movementsSummary = useMemo(() => summarizeMovements(filteredExpenses, now), [filteredExpenses, now]);

  // ─── The phone composition (2026-10-12) ───────────────────────────────────────────
  // The strip is the trio of THE tile, lifted whole (doc/guide/cashflow-tracciamento.md § Composizione
  // mobile): the PERIOD's totals, so the scope line under it says how much of them is still in the
  // calendar (The Binding-Clause Rule, at every width). The cells open the two category rows and the
  // savings history.
  const strip = selectTracciamentoStrip({ totals });
  const closedVerdict = composeClosedVerdict(verdict, strip);
  const scope = describeTrackingScope(period, now, scheduled);
  const liftedFigures = liftedBlocks(strip, TRACKING_SECTION_IDS.periodo).filter(isCashflowPeriodoLiftedBlock);

  // A wait is a skeleton, a failed read a notice — and in both the pickers stay: the read that is
  // waited for, or that failed, is the read of ONE period, and the way out of it is another period.
  // The picker under the title is the verdict's `axis` slot in every state (`PageVerdict.pending`,
  // DESIGN.md → Page Verdict): the same element, so the one that asked for the new period keeps its focus.
  const surface = resolveSurfaceState({ loading: loading, failed: loadFailed });
  const pending: PendingVerdict | undefined =
    surface === 'failed'
      ? {
          kind: 'failed',
          notice: (
            <ErrorNotice
              onRetry={() => void onRefresh()}
              notice={describeReadFailure({
                canRetry: true,
                consequence: 'I movimenti non sono stati letti: il mese non è misurabile, e uno zero qui sarebbe falso.',
                untouched: 'I movimenti registrati non sono stati toccati.',
              })}
            />
          ),
        }
      : surface === 'loading'
        ? { kind: 'loading' }
        : undefined;

  // The axis below `desktop:`: the period (the page's axis) and the landscape add button (the
  // portrait FAB in the bottom nav is the only «add» there), 44px tall — the one add affordance of
  // a tablet in landscape, a touch target (2026-10-16).
  const axis = (
    <div className="flex flex-wrap items-center gap-2">
      <PeriodPicker value={period} onChange={handlePeriodChange} availableYears={availableYears} className="shrink-0 max-w-[190px]" />
      <Button
        size="sm"
        onClick={handleAddExpense}
        disabled={isDemo}
        aria-label={isDemo ? 'Aggiungi — non disponibile in modalità demo' : 'Aggiungi voce'}
        title={isDemo ? 'Non disponibile in modalità demo' : undefined}
        className="max-desktop:portrait:hidden h-11 shrink-0"
      >
        <Plus className="mr-1.5 h-4 w-4" />
        Aggiungi
      </Button>
      {/* The bridge to Registra: a tablet in landscape only, as «Aggiungi» (in portrait the FAB is
          the one add control, and «Altro» does not carry it). A link: no AI accent. */}
      {showAssistantBridge && (
        <Button asChild size="sm" variant="outline" className="max-desktop:portrait:hidden h-11 shrink-0">
          <Link href="/dashboard/assistant?mode=registra">
            <MessageSquarePlus className="mr-1.5 h-4 w-4" aria-hidden="true" />
            Chiedi all&apos;Assistente
          </Link>
        </Button>
      )}
    </div>
  );

  const periodRows = (
    // ── Verdict, with the one period axis beside it on desktop (a second instance of the same
    // control, `hidden desktop:block`, DESIGN.md → Page Verdict) ─────────────────────────────────
    <div data-stage="verdict" className={cn('flex items-start justify-between gap-6 pt-1', VERDICT_CELL_CLASS)}>
      <div className="min-w-0 flex-1">
        <PageVerdict
          verdict={closedVerdict}
          ariaLabel="Verdetto del periodo"
          axis={axis}
          pending={pending}
          strip={pending ? undefined : <VerdictStrip figures={strip} onOpen={sections.reveal} eyebrows={sections.eyebrows} />}
          scope={pending || !scope ? undefined : <NarrativeText segments={scope} className="text-[13px] leading-[1.45] text-muted-foreground" figureClassName="font-medium" />}
          restCollapse={sections.collapse(TRACKING_REST_ID)}
        />
      </div>
      <div className="desktop:block hidden">
        <PeriodPicker value={period} onChange={handlePeriodChange} availableYears={availableYears} className="shrink-0" />
      </div>
    </div>
  );

  // The dialogs sit in the same place of both returns below, so an open one survives a reread.
  const dialogs = (
    <>
      {/* Expense Dialog: on a phone the focus goes back to the row it saved, not to the FAB. */}
      {expenseDialogMounted && (
        <LazyExpenseDialog
          fallback={null}
          open={expenseForm.open}
          onClose={handleDialogClose}
          expense={expenseForm.expense}
          onSuccess={handleSuccess}
          returnFocusTo={savedRowRef}
        />
      )}

      {/* «Solo questa o tutte?» — for a row of an instalment plan or a recurring series deleted from the feed */}
      {seriesDialogMounted && (
        <LazySeriesDeleteDialog
          fallback={null}
          request={seriesRequest}
          onClose={() => setSeriesRequest(null)}
          onDeleteOne={(expense) => {
            setSeriesRequest(null);
            void deleteSingleExpense(expense);
          }}
          onDeleteAll={(expense) => {
            setSeriesRequest(null);
            if (expense.isInstallment && expense.installmentParentId) {
              void deleteAllInstallmentExpenses(expense.installmentParentId);
            } else if (expense.isRecurring && expense.recurringParentId) {
              void deleteAllRecurringExpenses(expense.recurringParentId);
            }
          }}
        />
      )}

      {/* «Collega la serie a un conto» — the occurrences still to come move the account on their date */}
      {ownerId && linkDialogMounted && (
        <LazyLinkSeriesDialog
          fallback={null}
          request={linkRequest}
          ownerId={ownerId}
          cashAccounts={cashAccounts}
          loans={repayableLoans}
          houses={houses}
          now={now}
          onClose={() => setLinkRequest(null)}
          onLinked={() => void onRefresh()}
        />
      )}
    </>
  );

  if (surface !== 'ready') {
    return (
      <div className="space-y-4">
        {periodRows}
        {surface === 'loading' && <TileGridSkeleton verdict={false} cells={SKELETON_CELLS} />}
        {dialogs}
      </div>
    );
  }

  const emptyAction = <EmptyPeriodAddButton isDemo={isDemo} />;

  const feed = (
    <TransactionFeed
      transactions={mobileSortedExpenses}
      now={now}
      totalCount={filteredExpenses.length}
      showCount={mobileShowCount}
      onLoadMore={showMore}
      onOpenDetail={dropPendingDialogs}
      grouped={mobileSortKey === 'date-desc' || mobileSortKey === 'date-asc'}
      onEdit={handleEditExpense}
      onDelete={handleDeleteExpense}
      onLinkSeries={(expense, target) => {
        const mode = resolveSeriesDeleteMode(expense);
        if (!mode) return;
        dropPendingDialogs();
        LazyLinkSeriesDialog.preload().catch((error: unknown) => console.error('[lazyComponent] chunk failed to load', error));
        setLinkRequest({ expense, mode, target });
      }}
      accountNames={accountNames}
      pensionFundIds={pensionFundIds}
      propertyNames={repayableLoans.length > 0 ? propertyNames : undefined}
      houseNames={houseNames}
      loanHouses={loanHouses}
      isDemo={isDemo}
      hasActiveFilters={hasActiveFilters}
      categoryMetaMap={categoryMetaMap}
      memberNames={memberNames}
      emptyHint="Nessun movimento registrato nel periodo."
      emptyAction={emptyAction}
      focusRowId={savedRowId ?? linkedRow}
      markedRowId={linkedRow}
      focusRowRef={savedRowRef}
      surface="flat"
    />
  );

  // The full breakdown lives on Analisi: the tiles carry the top five and the residual. The
  // words stay 11px, the target does not (`TILE_FOOTER_ACTION_CLASS`: 32px on a pointer, 44 on
  // touch — it measured 147×17 until 2026-09-14).
  const analisiLink = (
    <Link href="/dashboard/analisi" className={cn(TILE_FOOTER_ACTION_CLASS, 'gap-1 text-muted-foreground hover:text-foreground')}>
      Tutte le categorie in Analisi
      <ArrowRight className="h-3 w-3" aria-hidden="true" />
    </Link>
  );

  // The phone's filters sit INSIDE the tile they narrow, and so does a second handle on the
  // period: a search is read over a window ("quanto ho speso di caffè quest'anno?"), and with
  // the only picker four tiles up, changing the window meant scrolling away from the answer.
  // The two pickers drive the SAME `period` — one axis with two handles, never two axes.
  const mobileToolbar = (
    <MobileFiltersDrawer
      onOpen={dropPendingDialogs}
      period={period}
      onPeriodChange={handlePeriodChange}
      availableYears={availableYears}
      searchQuery={searchQuery}
      onSearchChange={handleSearchChange}
      categoryMultiSelectOptions={categoryMultiSelectOptions}
      multiSelectValue={multiSelectValue}
      onCategoryChange={handleSelectCategories}
      soloSelectedCategory={soloSelectedCategory}
      subCategoryOptions={subCategoryOptions}
      selectedSubCategoryId={selectedSubCategoryId}
      onSubCategoryChange={handleSubCategoryChange}
      accountOptions={accountOptions}
      selectedAccountId={effectiveAccountId}
      onAccountChange={handleAccountChange}
      ownerOptions={ownerOptions}
      selectedOwnerId={effectiveOwnerId}
      onOwnerChange={handleOwnerChange}
      activeFilterCount={mobileActiveFilterCount}
      shownCount={filteredExpenses.length}
      totalCount={expenses.length}
      onReset={handleResetFilters}
      mobileSortKey={mobileSortKey}
      onSortChange={(v) => handleSortChange(v as typeof mobileSortKey)}
      sortOptions={[
        { value: 'date-desc', label: 'Più recente', shortLabel: 'Recente' },
        { value: 'date-asc', label: 'Meno recente', shortLabel: 'Meno rec.' },
        { value: 'amount-desc', label: 'Importo maggiore', shortLabel: '€ decr.' },
        { value: 'amount-asc', label: 'Importo minore', shortLabel: '€ cresc.' },
        { value: 'category-asc', label: 'Categoria A→Z', shortLabel: 'Cat. A→Z' },
      ]}
    />
  );

  // The desktop toolbar of the Movimenti tile: the filters that narrow the list, the view
  // switch and the export. Below `desktop:` the same filters live in MobileFiltersDrawer.
  const movimentiToolbar = (
    <div className="flex flex-wrap items-center gap-2">
      {/* Ricerca testo */}
      <div className="relative min-w-[160px] flex-1">
        <Search className="text-muted-foreground pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2" />
        <Input
          value={searchQuery}
          onChange={(e) => handleSearchChange(e.target.value)}
          placeholder="Cerca note, categorie, importo..."
          className="h-9 pr-8 pl-8 text-sm"
          aria-label="Cerca nelle note, categoria, sottocategoria o importo"
        />
        {searchQuery && (
          <button
            onClick={() => handleSearchChange('')}
            className="text-muted-foreground hover:text-foreground absolute top-1/2 right-2.5 -translate-y-1/2 transition-colors"
            aria-label="Cancella ricerca"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        )}
      </div>

      {/* Categorie */}
      <div className="min-w-[180px] flex-1">
        <MultiSelect
          options={categoryMultiSelectOptions}
          defaultValue={multiSelectValue}
          onValueChange={handleSelectCategories}
          placeholder="Tutte le categorie"
          searchable
          hideSelectAll
          singleLine
          maxCount={2}
          className="w-full"
          popoverClassName="w-[280px] desktop:w-[320px]"
          resetOnDefaultValueChange={false}
        />
      </div>

      {/* Sottocategoria — only when a single category is selected */}
      {soloSelectedCategory && subCategoryOptions.length > 0 && (
        <div className="w-[160px] shrink-0">
          <Select value={selectedSubCategoryId} onValueChange={handleSubCategoryChange}>
            <SelectTrigger id="filter-subcategory" aria-label="Filtra per sottocategoria" className="w-full">
              <SelectValue placeholder="Tutte" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Tutte</SelectItem>
              {subCategoryOptions.map((sub) => (
                <SelectItem key={sub.id} value={sub.id}>
                  {sub.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      )}

      {/* Conto corrente — only shown when 2+ accounts appear in the period */}
      {accountOptions.length >= 2 && (
        <div className="w-[160px] shrink-0">
          <Select value={effectiveAccountId} onValueChange={handleAccountChange}>
            <SelectTrigger id="filter-account" aria-label="Filtra per conto corrente" className="w-full">
              <SelectValue placeholder="Tutti i conti" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Tutti i conti</SelectItem>
              {accountOptions.map((acc) => (
                <SelectItem key={acc.id} value={acc.id}>
                  {acc.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      )}

      {/* Intestatario — only with Divisione on (the options are empty otherwise) */}
      {ownerOptions.length > 0 && (
        <div className="w-[160px] shrink-0">
          <Select value={effectiveOwnerId} onValueChange={handleOwnerChange}>
            <SelectTrigger id="filter-owner" aria-label="Filtra per intestatario" className="w-full">
              <SelectValue placeholder="Tutti" />
            </SelectTrigger>
            <SelectContent>
              {ownerOptions.map((option) => (
                <SelectItem key={option.value} value={option.value}>
                  {option.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      )}

      {/* Ordina — feed only; the table sorts via its own column headers. */}
      {desktopListView === 'feed' && (
        <div className="w-[150px] shrink-0">
          <Select value={mobileSortKey} onValueChange={(v) => handleSortChange(v as typeof mobileSortKey)}>
            <SelectTrigger aria-label="Ordina movimenti" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="date-desc">Più recente</SelectItem>
              <SelectItem value="date-asc">Meno recente</SelectItem>
              <SelectItem value="amount-desc">Importo maggiore</SelectItem>
              <SelectItem value="amount-asc">Importo minore</SelectItem>
              <SelectItem value="category-asc">Categoria A→Z</SelectItem>
            </SelectContent>
          </Select>
        </div>
      )}

      {/* Ripristina — only when filters are active */}
      {hasActiveFilters && (
        <Button
          variant="ghost"
          size="sm"
          onClick={handleResetFilters}
          className="text-muted-foreground hover:text-foreground h-9 shrink-0 gap-1.5 px-2.5"
        >
          <X className="h-3.5 w-3.5" />
          Ripristina
        </Button>
      )}

      <div className="ml-auto flex shrink-0 items-center gap-2">
        {/* Feed (default, shared with mobile) vs the dense table for power users. */}
        <SegmentedControl
          options={[
            { value: 'feed', label: 'Feed' },
            { value: 'table', label: 'Tabella' },
          ]}
          value={desktopListView}
          onChange={changeListView}
          aria-label="Vista elenco movimenti"
          className="w-[150px]"
        />
        <Button
          variant="outline"
          size="sm"
          onClick={handleExportCSV}
          disabled={filteredExpenses.length === 0}
          aria-label="Esporta voci come CSV"
          className="text-muted-foreground hover:text-foreground h-8 gap-1.5 px-2.5 text-xs"
        >
          <Download className="h-3.5 w-3.5" />
          Esporta CSV
        </Button>
      </div>
    </div>
  );

  return (
    <div className="space-y-4">
      {/* The stage: the verdict over the grid; on a tablet in landscape the answer on the left
          (verdict and THE tile) and the index on the right (lib/utils/tabletComposition.ts). */}
      <div className={STAGE_WRAPPER_CLASS}>
      <div ref={stageRef} className={STAGE_CLASS}>
      {periodRows}

      {/* ── Tile grid: ONE sequence, the DOM order is the reading order at every width
          (The First-Screen Rule) — THE tile, «Il resto della pagina», then the rows (inside the index) ── */}
      <div className={COMPACT_GRID_WRAPPER_CLASS}>
      <div className={COMPACT_GRID_CLASS}>
        <div data-stage="lead" className={cn(TILE_CELL_CLASS, LEAD_CELL_CLASS, 'desktop:col-span-5 desktop:row-span-2')}>
          <CashflowPeriodoTile
            id={TRACKING_SECTION_IDS.periodo}
            eyebrow={`Cashflow · ${periodLabel(period)}`}
            aside={
              calendar ? (
                <span className="font-mono tabular-nums">
                  giorno {calendar.dayOfMonth} di {calendar.daysInMonth}
                </span>
              ) : undefined
            }
            reading={describePeriodCashflow(totals, delta, comparisonPhrase)}
            totals={totals}
            delta={delta}
            previousLabel={previousLabel}
            flows={flows}
            highlightKey={highlightKey}
            windowLabel={describeFlowWindow(flows, period.kind === 'year' || period.kind === 'ytd', now)}
            projection={projection}
            liftedFigures={liftedFigures}
          />
        </div>

        <RowAnswers value={rowAnswers}>
        <div className={INDEX_CLASS}>
        <PageRest key={active ? 'attiva' : 'inattiva'} sections={sections} className={REST_CELL_CLASS} />

        <div className={cn(TILE_ROW_CELL_CLASS, tablet.cellClass(TRACKING_SECTION_IDS.spese), 'desktop:col-span-4')}>
          <CategoryTile
            eyebrow="Spese per categoria"
            total={expenseRanking.total}
            categories={expenseRanking.rows}
            reading={describeCategoryShare(expenseRanking, 'expenses')}
            color="var(--chart-1)"
            emptyCopy="Nessuna spesa registrata nel periodo."
            footer={analisiLink}
            collapse={sections.collapse(TRACKING_SECTION_IDS.spese)}
            asideWhenClosed={TRACKING_CLOSED_ASIDES.spese}
          />
        </div>

        <div className={cn(TILE_ROW_CELL_CLASS, tablet.cellClass(TRACKING_SECTION_IDS.entrate), 'desktop:col-span-3')}>
          <CategoryTile
            eyebrow="Entrate per categoria"
            total={incomeRanking.total}
            categories={incomeRanking.rows}
            reading={describeCategoryShare(incomeRanking, 'income')}
            color="var(--chart-2)"
            emptyCopy={describeNoIncomeCategory(totals.income, 'nel periodo')}
            labelClassName="min-w-[72px]"
            ring={incomeRing}
            ringCenterLabel="entrate"
            footer={analisiLink}
            collapse={sections.collapse(TRACKING_SECTION_IDS.entrate)}
            asideWhenClosed={TRACKING_CLOSED_ASIDES.entrate}
          />
        </div>

        <div className={cn(TILE_ROW_CELL_CLASS, tablet.cellClass(TRACKING_SECTION_IDS.risparmio), 'desktop:col-span-7')}>
          <RisparmioTile
            history={savingsHistory}
            aside={describeMonthWindow(savingsHistory.months, now)}
            reading={describeSavingsHistory(savingsHistory)}
            footer={describeDeficitMonths(savingsHistory, now)}
            highlightKey={highlightKey}
            collapse={sections.collapse(TRACKING_SECTION_IDS.risparmio)}
            asideWhenClosed={TRACKING_CLOSED_ASIDES.risparmio}
          />
        </div>

        <div className={cn(TILE_ROW_CELL_CLASS, tablet.cellClass(TRACKING_SECTION_IDS.movimenti), 'desktop:col-span-12')}>
          <MovimentiTile
            aside={describeMovementsCount(filteredExpenses.length, expenses.length)}
            reading={describeMovements(movementsSummary)}
            toolbar={movimentiToolbar}
            mobileToolbar={mobileToolbar}
            collapse={sections.collapse(TRACKING_SECTION_IDS.movimenti)}
            asideWhenClosed={narrativeToText(describeMovementsCount(filteredExpenses.length, expenses.length))}
          >
            {desktopListView === 'feed' ? (
              feed
            ) : (
              <>
                {/* The table is a desktop view: below `desktop:` the switch is not offered, so the feed renders. */}
                <div className="hidden desktop:block">
                  <ExpenseTable
                    expenses={filteredExpenses}
                    now={now}
                    onEdit={handleEditExpense}
                    onRefresh={onRefresh}
                    isDemo={isDemo}
                    hasActiveFilters={hasActiveFilters}
                    emptyAction={emptyAction}
                    categories={categories}
                    memberNames={memberNames}
                    pensionFundIds={pensionFundIds}
                    focusRowId={linkedRow}
                    onAskSeries={dropOwnDialogs}
                    dropSignal={dialogDrops}
                    onRowsDeleting={dropDialogsOf}
                  />
                </div>
                <div className="desktop:hidden">{feed}</div>
              </>
            )}
          </MovimentiTile>
        </div>
        </div>
        </RowAnswers>
      </div>
      </div>
      </div>
      </div>

      {dialogs}
    </div>
  );
}
