/**
 * STRUMENTI — the management table of Patrimonio, with the cadence of a tile.
 *
 * The tile answers "cosa possiedo?": eyebrow, a reading line (how many instruments, how many
 * priced by hand, how concentrated the top of the table is), then the table itself. It stays a
 * table because this is the management page: sortable columns, the optional grouping by class,
 * the `--chart-3` tint on hand-priced rows and the two-click delete. How each instrument moved
 * month by month is Patrimonio's «Andamento» tab (since 2026-11-29), reached from the tab bar (the
 * link here was withdrawn on 2026-11-30, the owner); the three Δ columns that a toggle used to
 * show here became its matrix.
 *
 * An instrument sold out WITH a history in the Registro leaves the list for a closed group at the
 * bottom (`ArchivedInstruments`, 2026-11-23), and one with operations of the owner's has a
 * trash that says why it does nothing: its trades are what the realized gains are computed from.
 *
 * Three things the table says that the storage does not (2026-09-14, the page's first critique):
 * a hand-valued holding (a property, a fund, a private-equity stake) prints its VALUE and when
 * it was typed («valore a mano dal 12/08»), never a quantity of 130.000 at 1,0000 €; a bond
 * prints its maturity and its next coupon under the name, so a BTP is not typographically a
 * crypto row; and the actions column is sticky, so a table that ever scrolls never takes the
 * only gestures of the page out of view (it did, by 202px at 1440).
 *
 * Below `desktop:` the table becomes a flat list of expandable rows (`AssetRow`): a card per
 * row would be a card inside the tile. ONE of the two is in the DOM, chosen by the width (since
 * 2026-10-07): until then both were, the hidden copy included, with every phone row's sparkline
 * mounted inside it. Since 2026-10-14 the tile itself is a closed ROW below `desktop:`
 * (`collapse`, `patrimonio-strumenti`): the list mounts at its first opening, and each row draws
 * its sparkline at ITS first opening; an opened row keeps its three Δ windows. The grouping and the
 * sold-out group's toggle are remembered per browser (localStorage).
 *
 * The numbers are not computed here. The phone rows' Δ and the unit-price series come from
 * `lib/utils/assetPerformanceDeltas.ts`; the concentration and the bond facts from
 * `patrimonioSummary.ts`; the words from `patrimonioNarrative.ts`. Every dialog is owned by the
 * page (one AssetDialog serves the header, the Liquidità tile and this table); the tile only
 * asks for them through callbacks.
 */
'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import {
  ArrowLeftRight,
  ArrowUpDown,
  Calculator,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  LayoutGrid,
  Pencil,
  PiggyBank,
  Plus,
  ScrollText,
  Trash2,
} from 'lucide-react';
import { toast } from 'sonner';
import { isLoanAsset, type Asset, type FamilyMember } from '@/types/assets';
import { awaitsRedemption } from '@/lib/utils/bondRedemption';
import { describeZeroDebtChip, describeZeroQuantityChip } from '@/lib/utils/zeroQuantityChip';
import {
  ALL_ARCHIVED_SENTENCE,
  DELETED_INSTRUMENT_NAME,
  deleteBlockingOperations,
  describeDeleteRefusal,
  splitArchivedInstruments,
  type LedgerFootprint,
} from '@/lib/utils/instrumentArchive';
import { describeAssetOwnerLabel, listAssetOwnerFilterOptions, matchesAssetOwnerFilter } from '@/lib/utils/assetOwnership';
import { OWNER_FILTER_ALL } from '@/lib/utils/movementsOwnerFilter';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { isLedgerAssetType } from '@/types/assetTransactions';
import { AssetDeleteRefusedError, calculateAssetValue } from '@/lib/services/assetService';
import { formatCurrency, formatNumber, formatPercentage } from '@/lib/services/chartService';
import { useDeleteAsset } from '@/lib/hooks/useAssets';
import { useArmedDelete } from '@/lib/hooks/useArmedDelete';
import { useCompactLayout } from '@/lib/hooks/useCompactLayout';
import { resolveDisplayAssetClass } from '@/lib/utils/assetDisplayClass';
import { getAssetDisplayTicker } from '@/lib/utils/assetDisplay';
import { hasMarketPrice, requiresManualPricing } from '@/lib/utils/assetPricing';
import { costBasisPerUnitEur, isEurNative } from '@/lib/utils/costBasisEur';
import { getMetricValueColor } from '@/lib/utils/metricColors';
import type { AssetPerformanceData } from '@/lib/utils/assetPerformanceDeltas';
import { computeTopWeightShare, computeUnrealizedGain, hasCostBasis, isHeld, sumOwnedValue } from '@/lib/utils/patrimonioSummary';
import { computeWeight } from '@/lib/utils/ownedWeight';
import { describeInstruments, formatHoldingCounts } from '@/lib/utils/patrimonioNarrative';
import { describeWriteError } from '@/lib/utils/dialogNarrative';
import { cn } from '@/lib/utils';
import { useRowActionsHeld } from '@/components/ui/row-actions-hold';
import { COSTUME_PILL_RADIUS_CLASS } from '@/lib/constants/themeCostume';
import { Button } from '@/components/ui/button';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { Tile, TILE_SUB_EYEBROW_CLASS, type TileCollapse } from '@/components/ui/tile';
import { lazyComponent, usePreloadWhenIdle } from '@/components/ui/lazy-component';
import {
  ASSET_ROW_LAZY_CHARTS,
  AssetClassChip,
  AssetRow,
  InstrumentClassChip,
  RealEstateValueTooltip,
  describeAssetRowSubLine,
  resolveMortgageOf,
} from '@/components/assets/AssetRow';

/**
 * The sold-out group's code is a chunk of its own: it is closed by default, sits under the table and
 * exists only for an account with a sold-out instrument, so it stays out of the page's initial JS
 * (the budget of `/dashboard/assets`, doc/guide/velocita.md). The fallback holds the closed header's height.
 */
const ArchivedInstruments = lazyComponent(() => import('@/components/assets/ArchivedInstruments').then((m) => m.ArchivedInstruments));
const ARCHIVED_FALLBACK = <div className="mt-3 h-10 border-t border-border max-desktop:h-12" aria-hidden="true" />;

type SortColumn = 'value' | 'gainPct' | 'weight' | 'name' | 'class';
type SortDir = 'asc' | 'desc';
interface SortState {
  column: SortColumn;
  dir: SortDir;
}

const HEAD_CLASS = cn(TILE_SUB_EYEBROW_CLASS, 'whitespace-nowrap px-1.5 py-2.5 text-right font-semibold');
const CELL_CLASS = 'whitespace-nowrap px-1.5 py-2 text-right text-[13px] align-middle';
const ICON_BUTTON_CLASS = 'h-8 w-8';
/** The «no market quote» row tint — the same mix on the row and on its sticky cell, over the card. */
const MANUAL_ROW_TINT = 'bg-[color-mix(in_oklch,var(--chart-3)_6%,var(--card))]';
/**
 * The actions column stays in view if the table ever scrolls (a narrow desktop, a long group
 * header): sticky at `right-0` — the sticky constraint is measured from the scroller's CONTENT
 * edge, so a `right-5` meant to mirror the wrapper's `px-5` pushed the column 20px over the
 * last cell on a table that did not scroll at all (seen 2026-09-14) — on the card surface so
 * the cells behind slide under it, with a 1px left rule only while the table actually scrolls.
 */
const STICKY_ACTIONS_CLASS = 'sticky right-0 z-[1] bg-card';

/** The toggles are remembered per browser: a reader keeps the grouping and the sold-out group as they left them. */
const STORAGE_KEYS = {
  groupByClass: 'patrimonio.strumenti.raggruppa',
  showArchived: 'patrimonio.strumenti.azzerati',
} as const;
/** A stable empty list for an account without household members (a literal would be a new identity every render). */
const EMPTY_MEMBERS: readonly FamilyMember[] = [];

function readStoredToggle(key: string): boolean {
  try {
    return typeof window !== 'undefined' && window.localStorage.getItem(key) === '1';
  } catch {
    return false;
  }
}

function writeStoredToggle(key: string, value: boolean): void {
  try {
    window.localStorage.setItem(key, value ? '1' : '0');
  } catch {
    // A blocked storage only forgets the toggle; the table is unaffected.
  }
}

interface SortHeadProps {
  column: SortColumn;
  children: React.ReactNode;
  align?: 'left' | 'right';
  sortState: SortState | null;
  onSort: (column: SortColumn) => void;
  className?: string;
}

/**
 * A sortable column header: the `<th>` keeps `scope`/`aria-sort` for the table semantics, the
 * BUTTON inside is the command — a focusable `<th>` was announced as a heading and took the
 * browser's default outline beside buttons wearing the app's ring (AGENTS.md → Accessibility).
 */
function SortHead({ column, children, align = 'right', sortState, onSort, className }: SortHeadProps) {
  const isActive = sortState?.column === column;
  const ariaSort: 'ascending' | 'descending' | 'none' = isActive ? (sortState.dir === 'asc' ? 'ascending' : 'descending') : 'none';
  return (
    <th scope="col" className={cn(HEAD_CLASS, align === 'left' && 'text-left', className)} aria-sort={ariaSort}>
      <button
        type="button"
        onClick={() => onSort(column)}
        className={cn(
          'inline-flex items-center gap-1 rounded-sm uppercase tracking-[0.08em] hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
          isActive && 'text-foreground',
        )}
      >
        {children}
        {isActive ? (
          sortState.dir === 'asc' ? <ChevronUp className="h-3 w-3" aria-hidden="true" /> : <ChevronDown className="h-3 w-3" aria-hidden="true" />
        ) : (
          <ArrowUpDown className="h-3 w-3 opacity-40" aria-hidden="true" />
        )}
      </button>
    </th>
  );
}

interface DeleteButtonProps {
  asset: Asset;
  onDelete: (assetId: string) => void;
  /** The rows of the owner's the ledger holds for it (`deleteBlockingOperations`); null = the ledger is not read. */
  operations: number | null;
  disabled: boolean;
  /** The tile's one live region: arm and disarm are sentences, spoken there. */
  announce: (text: string) => void;
}

/**
 * The row's two-click delete without a timer (`useArmedDelete`): a 3-second auto-disarm was a
 * WCAG 2.2.1 time limit, kept on these rows until 2026-09-14. The armed label repeats what the
 * second press loses; the arm and the disarm are announced through ONE live region per tile
 * (emptying a live region announces nothing, and one region per row made a keyboard reader hear
 * «annullata» on every Tab away). With operations in the ledger the press never arms: it says why
 * (a toast, not a disabled button — a disabled control explains nothing on touch).
 */
function DeleteButton({ asset, onDelete, operations, disabled, announce }: DeleteButtonProps) {
  const held = useRowActionsHeld();
  const ref = useRef<HTMLButtonElement | null>(null);
  const { armed, onClick: onArmedClick, onBlur } = useArmedDelete(ref, () => onDelete(asset.id));
  const onClick = () => {
    if (operations !== null && operations > 0) {
      const sentence = describeDeleteRefusal(asset.name, operations);
      toast.info(sentence);
      announce(sentence);
      return;
    }
    onArmedClick();
  };
  const wasArmed = useRef(false);
  useEffect(() => {
    if (armed) {
      wasArmed.current = true;
      announce(`Premi di nuovo per eliminare ${asset.name}`);
    } else if (wasArmed.current) {
      wasArmed.current = false;
      announce('Eliminazione annullata');
    }
  }, [armed, announce, asset.name]);

  return (
    <Button
      ref={ref}
      type="button"
      variant={armed ? 'destructive' : 'ghost'}
      size="sm"
      className={armed ? 'h-8' : ICON_BUTTON_CLASS}
      onClick={onClick}
      onBlur={onBlur}
      disabled={disabled || held}
      aria-pressed={armed}
      aria-label={armed ? `Premi di nuovo per eliminare ${asset.name}` : `Elimina ${asset.name}`}
      title={disabled ? 'Non disponibile in modalità demo' : undefined}
    >
      {armed ? <span className="px-1 text-xs">Conferma</span> : <Trash2 className="h-4 w-4 text-destructive" aria-hidden="true" />}
    </Button>
  );
}

interface StrumentiTileProps {
  /** The instruments — every asset that is not a cash account. */
  assets: Asset[];
  /** What every weight is measured against (`sumOwnedValue`): accounts included, debts left out. */
  ownedValue: number;
  performance: Record<string, AssetPerformanceData>;
  unitPriceSeries: Record<string, { value: number }[]>;
  /** The page's `useChartColors()` palette, handed to every phone row's sparkline. */
  chartColors: readonly string[];
  ledgerReady: boolean;
  isDemo: boolean;
  ownerId: string | undefined;
  /** `opener` is the button pressed: the page hands the focus back to it when the dialog closes. */
  onAdd: (opener: HTMLElement) => void;
  onEdit: (asset: Asset, opener: HTMLElement) => void;
  onRegisterTrade: (asset: Asset) => void;
  onMovements: (asset: Asset) => void;
  onCalculateTaxes: (asset: Asset) => void;
  /** Called at the confirm and again once deleted: its dialog still on its way is dropped, and once deleted one already open closes too. */
  onDeleteAsset: (assetId: string) => void;
  /**
   * The row below `desktop:` (`useMobileSections().collapse(id)`); `undefined` at 1440, where the
   * tile keeps the anchor `#strumenti` the hero's count links to.
   */
  collapse?: TileCollapse;
  /** What the closed row says beside its eyebrow: the count of the hero («12 strumenti e 1 prestito»). */
  asideWhenClosed?: string;
  /**
   * The household's members (Impostazioni › Famiglia): with at least one, the «Intestatario» filter
   * and the owner's name under a row appear (lib/utils/assetOwnership.ts, 2026-10-17).
   */
  members?: readonly FamilyMember[];
  /** Every asset of the account — a mortgage resolves its owner through the property it finances. */
  allAssets?: readonly Asset[];
  /**
   * The assets the ledger names, null while it is not read: a row created empty for a plan and never
   * bought says «Mai comprato» (lib/utils/zeroQuantityChip.ts, the plan's rule); else «Azzerato».
   */
  tradedAssetIds?: ReadonlySet<string> | null;
  /**
   * What the ledger says per instrument (`summarizeLedgerFootprints`), null while it is not read: an
   * instrument at zero WITH rows joins the closed group, one with operations of the owner's cannot be deleted.
   */
  ledgerFootprints?: ReadonlyMap<string, LedgerFootprint> | null;
  className?: string;
}

/** The tile's anchor at 1440 (the hero's count links to it); below `desktop:` the section takes the row's id. */
export const STRUMENTI_ANCHOR_ID = 'strumenti';

export function StrumentiTile({
  assets,
  ownedValue,
  performance,
  unitPriceSeries,
  chartColors,
  ledgerReady,
  isDemo,
  ownerId,
  onAdd,
  onEdit,
  onRegisterTrade,
  onMovements,
  onCalculateTaxes,
  onDeleteAsset,
  collapse,
  asideWhenClosed,
  members = EMPTY_MEMBERS,
  allAssets,
  tradedAssetIds = null,
  ledgerFootprints = null,
  className,
}: StrumentiTileProps) {
  // The rows' «Modifica» waits while the assets on screen are a restored copy being reread.
  const actionsHeld = useRowActionsHeld();
  const deleteAssetMutation = useDeleteAsset(ownerId || '');
  // The «Intestatario» filter (session-only: a lens, not a view the reader keeps): the options are
  // the Movimenti filter's — «Tutti · In comune · {members}», «Senza intestatario» when such an
  // asset exists. A mortgage resolves through the property it finances, so the lookup list is the
  // whole account's, not the instruments alone.
  const [ownerFilter, setOwnerFilter] = useState<string>(OWNER_FILTER_ALL);
  const ownerLookup = allAssets ?? assets;
  const memberNames = useMemo(() => new Map(members.map((member) => [member.id, member.name])), [members]);
  const knownMemberIds = useMemo(() => new Set(members.map((member) => member.id)), [members]);
  const ownerOptions = useMemo(() => listAssetOwnerFilterOptions(ownerLookup, members), [ownerLookup, members]);
  const showOwnerFilter = members.length > 0 && assets.length > 0;
  const ownerLabelOf = (asset: Asset): string | null => (members.length > 0 ? describeAssetOwnerLabel(asset, ownerLookup, memberNames) : null);
  const visibleAssets = useMemo(
    () => (ownerFilter === OWNER_FILTER_ALL ? assets : assets.filter((asset) => matchesAssetOwnerFilter(asset, ownerLookup, ownerFilter, knownMemberIds))),
    [assets, ownerFilter, ownerLookup, knownMemberIds],
  );
  // The sold-out instruments with a history leave the list for the closed group: the owner filter
  // narrows both, no other control touches the group.
  const { live, archived } = splitArchivedInstruments(visibleAssets, ledgerFootprints);
  // The table OR the rows, never both, on the composition's ONE query (`useCompactLayout`, the
  // `max-desktop:` of the CSS, since 2026-10-14): the server snapshot is `false` — not compact — so
  // a first frame would be the TABLE; the page is behind `ProtectedRoute` and mounts this tile
  // after its data, long after hydration, so that frame never paints. 1440 is a desktop, as
  // `desktop:` is (AGENTS.md § Tailwind Breakpoints) and as the Playwright desktop project runs.
  const isDesktop = !useCompactLayout();
  // Only a phone row draws a sparkline: the desktop never downloads recharts for this page.
  usePreloadWhenIdle(ASSET_ROW_LAZY_CHARTS, !isDesktop);

  const [sortState, setSortState] = useState<SortState | null>(null);
  // Both toggles come back the way the reader left them (per browser).
  const [groupByClass, setGroupByClass] = useState(() => readStoredToggle(STORAGE_KEYS.groupByClass));
  const [showArchived, setShowArchived] = useState(() => readStoredToggle(STORAGE_KEYS.showArchived));
  const [collapsedGroups, setCollapsedGroups] = useState<Set<string>>(new Set());
  const [announcement, setAnnouncement] = useState('');
  // The dates under a row («scade il…», «valore a mano dal…») are read against one clock per mount.
  const now = useMemo(() => new Date(), []);

  // Whether the table wrapper actually scrolls: only then the sticky actions column draws its
  // left rule. Measured after every change that can widen the table.
  const scrollerRef = useRef<HTMLDivElement | null>(null);
  const [tableScrolls, setTableScrolls] = useState(false);
  useEffect(() => {
    const measure = () => {
      const el = scrollerRef.current;
      setTableScrolls(!!el && el.scrollWidth > el.clientWidth + 1);
    };
    measure();
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, [groupByClass, assets.length, isDesktop]);

  // A sold-out row (the group's, or one with no history that stays in the list as «Azzerato») is not
  // something the user owns: the reading counts held positions only.
  const held = assets.filter((asset) => isHeld(asset) && !isLoanAsset(asset));
  const heldLoanCount = assets.filter((asset) => isHeld(asset) && isLoanAsset(asset)).length;
  // The property a loan finances, for the loan row's sub-line («mutuo su Casa · TAN 3,2%»).
  const financedNameOf = (asset: Asset): string | null =>
    isLoanAsset(asset) && asset.financedAssetId ? (assets.find((candidate) => candidate.id === asset.financedAssetId)?.name ?? null) : null;
  const manualCount = held.filter((asset) => requiresManualPricing(asset)).length;
  const reading = describeInstruments(held.length, manualCount, computeTopWeightShare(assets, ownedValue), heldLoanCount);

  // Ledger row actions apply to ledger asset types once migration has produced the meta doc.
  const showLedgerActions = (asset: Asset) => ledgerReady && isLedgerAssetType(asset.type);

  const handleDelete = useCallback(
    async (assetId: string) => {
      if (!ownerId) return;
      onDeleteAsset(assetId);
      try {
        await deleteAssetMutation.mutateAsync(assetId);
        // The row stays pressable while the DELETE is out: a dialog asked for meanwhile goes too.
        onDeleteAsset(assetId);
        toast.success('Asset eliminato');
      } catch (error) {
        // The server's 409 (a trade created since the ledger was read): the same sentence as the button's.
        if (error instanceof AssetDeleteRefusedError) {
          const name = assets.find((candidate) => candidate.id === assetId)?.name ?? DELETED_INSTRUMENT_NAME;
          toast.info(describeDeleteRefusal(name, error.operations));
          return;
        }
        console.error('Error deleting asset:', error);
        toast.error(describeWriteError(error));
      }
    },
    [ownerId, deleteAssetMutation, assets, onDeleteAsset],
  );

  const toggleShowArchived = () => {
    setShowArchived((prev) => {
      writeStoredToggle(STORAGE_KEYS.showArchived, !prev);
      return !prev;
    });
  };

  const toggleGroupByClass = () => {
    setGroupByClass((prev) => {
      writeStoredToggle(STORAGE_KEYS.groupByClass, !prev);
      return !prev;
    });
    if (groupByClass) setCollapsedGroups(new Set());
  };

  // First click defaults to desc for numeric columns, asc for alphabetical ones.
  const handleSort = (column: SortColumn) => {
    setSortState((prev) => {
      if (prev?.column === column) return { column, dir: prev.dir === 'asc' ? 'desc' : 'asc' };
      return { column, dir: column === 'name' || column === 'class' ? 'asc' : 'desc' };
    });
  };

  // The tint marks a loan's row and one at zero too, which the reading does not count: the legend follows the rows.
  const hasTintedRow = live.some((asset) => requiresManualPricing(asset));
  // With a loan the printed total is net of it: the note says what a weight is a share of.
  const hasLoanRow = live.some((asset) => isLoanAsset(asset) && isHeld(asset));

  // The rows the list draws: the owner filter narrows ONLY the list (the reading counts every
  // position, as Tracciamento's filters narrow Movimenti and never a tile).
  const sortedAssets = useMemo(() => {
    if (!sortState) return live;
    const gainPct = (a: Asset) => computeUnrealizedGain(a)?.gainPercent ?? 0;
    return [...live].sort((a, b) => {
      let cmp = 0;
      switch (sortState.column) {
        case 'value':
        case 'weight':
          cmp = calculateAssetValue(a) - calculateAssetValue(b);
          break;
        case 'gainPct':
          cmp = gainPct(a) - gainPct(b);
          break;
        case 'name':
          cmp = a.name.localeCompare(b.name, 'it');
          break;
        case 'class':
          // Display class (composition-prevalent), the one the Classe column shows.
          cmp = resolveDisplayAssetClass(a).localeCompare(resolveDisplayAssetClass(b), 'it');
          break;
      }
      return sortState.dir === 'asc' ? cmp : -cmp;
    });
  }, [live, sortState]);

  // Grouped mode: an ordered map keyed by display class, in first-occurrence order of the sort.
  const groupedAssets = useMemo(() => {
    if (!groupByClass) return null;
    const map = new Map<string, Asset[]>();
    for (const asset of sortedAssets) {
      const key = resolveDisplayAssetClass(asset);
      if (!map.has(key)) map.set(key, []);
      map.get(key)!.push(asset);
    }
    return map;
  }, [groupByClass, sortedAssets]);

  const toggleGroupCollapsed = (key: string) => {
    setCollapsedGroups((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  // Nome · Classe · Quantità · Prezzo · PMC · TER · Valore · Peso · G/P · the actions.
  const columnCount = 10;
  const stickyCellClass = cn(STICKY_ACTIONS_CLASS, tableScrolls && 'border-l border-border');

  const renderRow = (asset: Asset) => {
    const value = calculateAssetValue(asset);
    const weight = computeWeight(value, ownedValue);
    const isManualPrice = requiresManualPricing(asset);
    // A hand-VALUED holding (no market quote at all, as opposed to a quoted one the owner
    // prices by hand): its quantity, price and PMC describe the storage, not the holding.
    const isHandValued = !hasMarketPrice(asset.type, asset.subCategory);
    const gain = computeUnrealizedGain(asset);
    const withCost = gain !== null;
    const gainLoss = gain?.gainLoss ?? 0;
    const gainPct = gain?.gainPercent ?? 0;
    const mortgage = resolveMortgageOf(asset, assets);
    // The PMC cell is the EUR PMC (no fee, the G/P's basis — the one the G/P beside it uses); a foreign row
    // keeps its native PMC under it, alone when the ledger has not projected the EUR one yet.
    const pmcEur = isHandValued ? undefined : costBasisPerUnitEur(asset);
    const nativePmc = !isHandValued && !isEurNative(asset) && asset.averageCost ? asset.averageCost : undefined;
    const subLine = describeAssetRowSubLine(asset, now, financedNameOf(asset), ownerLabelOf(asset));
    const dash = <span className="text-muted-foreground">—</span>;

    return (
      <tr key={asset.id} className={cn('border-t border-border', isManualPrice && MANUAL_ROW_TINT)}>
        <th scope="row" className={cn(CELL_CLASS, 'max-w-[260px] text-left font-normal')}>
          <div className="flex min-w-0 items-center gap-2">
            <div className="min-w-0">
              <TooltipProvider>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <span className="block truncate font-medium text-foreground">{asset.name}</span>
                  </TooltipTrigger>
                  <TooltipContent>{asset.name}</TooltipContent>
                </Tooltip>
              </TooltipProvider>
              {/* pensionFund has no ticker input — a leftover raw value must not resurface. */}
              {(asset.ticker && asset.type !== 'pensionFund') || subLine ? (
                <span className="block truncate text-[11px] text-muted-foreground">
                  {asset.ticker && asset.type !== 'pensionFund' && <span className="font-mono">{getAssetDisplayTicker(asset)}</span>}
                  {asset.ticker && asset.type !== 'pensionFund' && subLine && ' · '}
                  {subLine}
                </span>
              ) : null}
            </div>
            {asset.quantity === 0 && (
              <span className={cn('shrink-0 border border-border bg-muted px-2 py-0.5 text-[10px] font-medium text-muted-foreground', COSTUME_PILL_RADIUS_CLASS)}>
                {isLoanAsset(asset) ? describeZeroDebtChip(asset) : describeZeroQuantityChip(asset, tradedAssetIds)}
              </span>
            )}
          </div>
        </th>
        <td className={cn(CELL_CLASS, 'text-left')}>
          <InstrumentClassChip asset={asset} />
        </td>
        <td className={cn(CELL_CLASS, 'font-mono tabular-nums')}>{isHandValued ? dash : formatNumber(asset.quantity, 2)}</td>
        <td className={cn(CELL_CLASS, 'font-mono tabular-nums')}>
          {isHandValued ? dash : formatCurrency(asset.currentPrice, asset.currency, 4)}
        </td>
        <td className={cn(CELL_CLASS, 'font-mono tabular-nums')}>
          {pmcEur !== undefined || nativePmc !== undefined ? (
            <span className="flex flex-col items-end leading-tight">
              {pmcEur !== undefined && <span>{formatCurrency(pmcEur, 'EUR', 4)}</span>}
              {nativePmc !== undefined && (
                <span className={cn(pmcEur !== undefined && 'text-[11px] text-muted-foreground')}>
                  {formatCurrency(nativePmc, asset.currency, 4)}
                </span>
              )}
            </span>
          ) : (
            dash
          )}
        </td>
        <td className={cn(CELL_CLASS, 'font-mono tabular-nums text-muted-foreground')}>
          {asset.totalExpenseRatio ? formatPercentage(asset.totalExpenseRatio, 2) : '—'}
        </td>
        <td className={cn(CELL_CLASS, 'font-mono font-semibold tabular-nums')}>
          {mortgage ? <RealEstateValueTooltip asset={asset} value={value} debt={mortgage.debt} /> : formatCurrency(value)}
        </td>
        <td className={cn(CELL_CLASS, 'font-mono font-medium tabular-nums')}>
          {weight !== null ? formatPercentage(weight, 2) : value < 0 ? <span className="font-normal text-muted-foreground">debito</span> : '—'}
        </td>
        <td className={CELL_CLASS}>
          {withCost ? (
            <div className={cn('font-mono font-medium tabular-nums', getMetricValueColor(gainLoss, 'number'))}>
              <div>
                {gainLoss >= 0 ? '+' : '−'}
                {formatCurrency(Math.abs(gainLoss))}
              </div>
              <div className="text-[11px]">
                {gainPct >= 0 ? '+' : '−'}
                {formatPercentage(Math.abs(gainPct), 2)}
              </div>
            </div>
          ) : (
            dash
          )}
        </td>
        <td className={cn(CELL_CLASS, stickyCellClass, isManualPrice && MANUAL_ROW_TINT)}>
          <div className="flex justify-end gap-0.5">
            {withCost && (
              <Button type="button" variant="ghost" size="sm" className={ICON_BUTTON_CLASS} onClick={() => onCalculateTaxes(asset)} aria-label={`Calcola plusvalenze di ${asset.name}`}>
                <Calculator className="h-4 w-4" aria-hidden="true" />
              </Button>
            )}
            {showLedgerActions(asset) && (
              <>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className={ICON_BUTTON_CLASS}
                  onClick={() => onRegisterTrade(asset)}
                  disabled={isDemo}
                  aria-label={`${awaitsRedemption(asset, now) ? 'Registra rimborso di' : 'Registra operazione su'} ${asset.name}`}
                  title={isDemo ? 'Non disponibile in modalità demo' : undefined}
                >
                  <ArrowLeftRight className="h-4 w-4" aria-hidden="true" />
                </Button>
                <Button type="button" variant="ghost" size="sm" className={ICON_BUTTON_CLASS} onClick={() => onMovements(asset)} aria-label={`Movimenti di ${asset.name}`}>
                  <ScrollText className="h-4 w-4" aria-hidden="true" />
                </Button>
              </>
            )}
            {asset.type === 'pensionFund' && (
              <Button type="button" variant="ghost" size="sm" className={ICON_BUTTON_CLASS} asChild>
                <Link href="/dashboard/pension" aria-label={`${asset.name} in Previdenza`}>
                  <PiggyBank className="h-4 w-4" aria-hidden="true" />
                </Link>
              </Button>
            )}
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className={ICON_BUTTON_CLASS}
              onClick={(event) => onEdit(asset, event.currentTarget)}
              disabled={isDemo || actionsHeld}
              aria-label={`Modifica ${asset.name}`}
              title={isDemo ? 'Non disponibile in modalità demo' : undefined}
            >
              <Pencil className="h-4 w-4" aria-hidden="true" />
            </Button>
            <DeleteButton
              asset={asset}
              onDelete={handleDelete}
              operations={deleteBlockingOperations(asset.id, ledgerFootprints)}
              disabled={isDemo}
              announce={setAnnouncement}
            />
          </div>
        </td>
      </tr>
    );
  };

  const renderGroupHeader = (cls: string, groupAssets: Asset[]) => {
    const groupTotal = groupAssets.reduce((sum, a) => sum + calculateAssetValue(a), 0);
    // The rows' weights added up: a class whose loan outweighs it still says how much of what is owned it holds.
    const groupOwned = sumOwnedValue(groupAssets);
    const groupWeight = groupOwned === 0 && groupTotal < 0 ? null : computeWeight(groupOwned, ownedValue);
    const loans = groupAssets.filter(isLoanAsset);
    // A repaid loan is a row, no longer a loan; an instrument at zero keeps its place in the group's count.
    const loanCount = loans.filter(isHeld).length;
    const isCollapsed = collapsedGroups.has(cls);
    const Chevron = isCollapsed ? ChevronRight : ChevronDown;
    return (
      <tr key={`group-${cls}`} className="border-t border-border bg-muted/40">
        <td colSpan={columnCount} className="p-0">
          <button
            type="button"
            onClick={() => toggleGroupCollapsed(cls)}
            aria-expanded={!isCollapsed}
            className="flex w-full items-center justify-between px-1.5 py-2 text-left hover:bg-muted/60"
          >
            <span className="flex items-center gap-2">
              <Chevron className="h-3.5 w-3.5 text-muted-foreground" aria-hidden="true" />
              <AssetClassChip assetClass={cls} />
              <span className="text-[11px] text-muted-foreground">
                {formatHoldingCounts(groupAssets.length - loans.length, 0, loanCount) || formatHoldingCounts(0, 0, loans.length)}
              </span>
            </span>
            <span className="flex items-center gap-3 font-mono text-[12px] tabular-nums text-foreground">
              <span className="font-semibold">{formatCurrency(groupTotal)}</span>
              <span className="w-[52px] text-right text-muted-foreground">{groupWeight === null ? (groupTotal < 0 ? 'debito' : '—') : formatPercentage(groupWeight, 1)}</span>
            </span>
          </button>
        </td>
      </tr>
    );
  };

  return (
    <Tile
      {...(collapse ? { collapse } : { id: STRUMENTI_ANCHOR_ID })}
      asideWhenClosed={asideWhenClosed}
      eyebrow="Strumenti"
      ariaLabel="Strumenti"
      aside={
        // The «Intestatario» filter at every width (as a row it is a control of the panel); the link
        // The grouping toggle at 1440 only.
        showOwnerFilter || (assets.length > 0 && !collapse) ? (
          <div className="flex items-center gap-1.5">
            {showOwnerFilter && (
              <Select value={ownerFilter} onValueChange={(value) => value && setOwnerFilter(value)}>
                <SelectTrigger aria-label="Intestatario" className="h-8 w-[150px] text-[11px] desktop:h-8 max-desktop:h-11">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {ownerOptions.map((option) => (
                    <SelectItem key={option.value} value={option.value}>
                      {option.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
            {assets.length > 0 && !collapse && (
              <div className="hidden items-center gap-1.5 desktop:flex">
                <Button
                  type="button"
                  variant={groupByClass ? 'default' : 'outline'}
                  size="sm"
                  className="h-8 px-2.5 text-[11px]"
                  onClick={toggleGroupByClass}
                  aria-pressed={groupByClass}
                >
                  <LayoutGrid className="h-3 w-3" aria-hidden="true" />
                  Raggruppa per classe
                </Button>
              </div>
            )}
          </div>
        ) : undefined
      }
      reading={reading}
      className={className}
    >
      {assets.length === 0 ? (
        <div className="mt-3 flex flex-col items-start gap-3">
          <p className="text-[13px] text-muted-foreground">Nessuno strumento ancora: aggiungi il primo per vedere la tabella.</p>
          <Button type="button" size="sm" onClick={(event) => onAdd(event.currentTarget)} disabled={isDemo} title={isDemo ? 'Non disponibile in modalità demo' : undefined}>
            <Plus className="h-4 w-4" aria-hidden="true" />
            Aggiungi il primo strumento
          </Button>
        </div>
      ) : (
        <>
          {/* One live region for the whole tile: the arm and the disarm of any row's delete. */}
          <span className="sr-only" role="status" aria-live="polite">
            {announcement}
          </span>

          {live.length === 0 && archived.length > 0 ? (
            // Every instrument is in the group below: a sentence in place of an empty table.
            <p className="mt-3 text-[13px] text-muted-foreground">{ALL_ARCHIVED_SENTENCE}</p>
          ) : !isDesktop ? (
            // Below desktop: flat expandable rows (the three Δ windows and the actions live inside each).
            <div className="mt-2 flex flex-col divide-y divide-border">
              {sortedAssets.map((asset) => (
                <AssetRow
                  key={asset.id}
                  asset={asset}
                  ownedValue={ownedValue}
                  now={now}
                  onEdit={onEdit}
                  onDelete={handleDelete}
                  announce={setAnnouncement}
                  onCalculateTaxes={hasCostBasis(asset) ? onCalculateTaxes : undefined}
                  isManualPrice={requiresManualPricing(asset)}
                  isDemo={isDemo}
                  sparklineData={unitPriceSeries[asset.id]}
                  chartColors={chartColors}
                  mortgage={resolveMortgageOf(asset, assets)}
                  financedAssetName={financedNameOf(asset)}
                  ownerLabel={ownerLabelOf(asset)}
                  performance={performance[asset.id]}
                  showLedgerActions={showLedgerActions(asset)}
                  onRegisterTrade={onRegisterTrade}
                  onMovements={onMovements}
                  tradedAssetIds={tradedAssetIds}
                  deleteOperations={deleteBlockingOperations(asset.id, ledgerFootprints)}
                />
              ))}
            </div>
          ) : (
            // Desktop: the table. Scrolls inside the tile should it ever be wider than it; the
            // actions column stays put.
            <div ref={scrollerRef} className="-mx-5 mt-2 overflow-x-auto px-5">
              <table className="w-full border-collapse">
                <thead>
                  <tr>
                    <SortHead column="name" align="left" sortState={sortState} onSort={handleSort}>Nome</SortHead>
                    <SortHead column="class" align="left" sortState={sortState} onSort={handleSort}>Classe</SortHead>
                    <th scope="col" className={HEAD_CLASS}>Quantità</th>
                    <th scope="col" className={HEAD_CLASS}>Prezzo</th>
                    <th scope="col" className={HEAD_CLASS}>PMC</th>
                    <th scope="col" className={HEAD_CLASS}>TER</th>
                    <SortHead column="value" sortState={sortState} onSort={handleSort}>Valore</SortHead>
                    <SortHead column="weight" sortState={sortState} onSort={handleSort}>Peso</SortHead>
                    <SortHead column="gainPct" sortState={sortState} onSort={handleSort}>G/P</SortHead>
                    {/* Named for a screen reader only: a visible «AZIONI» sat over a column of «Azioni» class chips. */}
                    <th scope="col" className={cn(HEAD_CLASS, stickyCellClass)}>
                      <span className="sr-only">Azioni sulla riga</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {groupedAssets
                    ? Array.from(groupedAssets.entries()).flatMap(([cls, groupAssets]) => [
                        renderGroupHeader(cls, groupAssets),
                        ...(collapsedGroups.has(cls) ? [] : groupAssets.map(renderRow)),
                      ])
                    : sortedAssets.map(renderRow)}
                </tbody>
              </table>
            </div>
          )}

          {archived.length > 0 && (
            <ArchivedInstruments
              fallback={ARCHIVED_FALLBACK}
              assets={archived}
              footprints={ledgerFootprints}
              open={showArchived}
              onToggle={toggleShowArchived}
              isDemo={isDemo}
              onMovements={onMovements}
              onRegisterTrade={onRegisterTrade}
            />
          )}

          {/* The tint is a theme slot (blue on the default light theme), so the copy names the
              meaning, not a hue; the PMC sentence only where the table exists. */}
          <p className="mt-auto border-t border-border pt-3.5 text-[11px] text-muted-foreground">
            {hasTintedRow && <span>Righe evidenziate: prezzo inserito a mano.</span>}
            {hasLoanRow && <span> Il peso è la quota di ciò che possiedi, conti compresi e debiti esclusi.</span>}
            {hasTintedRow && <span className="hidden desktop:inline"> · </span>}
            <span className="hidden desktop:inline">
              Il PMC è in euro, senza commissioni; uno strumento in valuta mostra sotto anche il PMC nella sua valuta.
            </span>
            <span className="desktop:hidden">{!hasTintedRow && 'Apri una riga per i dettagli, le variazioni di prezzo e le azioni.'}</span>
          </p>
        </>
      )}
    </Tile>
  );
}
