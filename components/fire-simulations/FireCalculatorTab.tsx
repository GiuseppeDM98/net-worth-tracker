'use client';

/**
 * FIRE › CALCOLATORE — a verdict over tiles (2026-08-25)
 *
 * The tab answers «quando?» before it shows a number: a rule-generated verdict
 * (lib/utils/fireNarrative.ts) names the year and the age of the base scenario, the gap to the
 * FIRE number, the pace and — in both moneys — the passive income the plan lands on, over a
 * 12-column grid of tiles that each answer one question with a reading line above their figures.
 *
 *   Desktop (12 col): Traguardo(5, 2 rows) | Base di calcolo(7: rows beside the lock)
 *                                           | Reddito passivo(4) | Scenari(3)
 *   Below desktop:    ONE sequence, the DOM above (DESIGN.md → The First-Screen Rule,
 *                     since 2026-10-15): the verdict's title → the first sentence («…ci arrivi nel
 *                     2032, a 44 anni.», or the title alone) → the strip of two figures («Ti mancano», «Rendita oggi»)
 *                     → the lock as the scope line («Modello ponte: fondo pensione escluso fino
 *                     al 2050», The Binding-Clause Rule) → «Il perché» (what the plan lives on from then, the
 *                     lock sentence) → Traguardo open, its plot at 120px → «Il resto della pagina»
 *                     → Base di calcolo, Reddito passivo, Scenari as closed rows (`useMobileSections`
 *                     with `tab: 'fire'`, doc/guide/fire.md § Composizione mobile) → Parametri →
 *                     Dettaglio. No `order-*`: the phone reads the DOM.
 *
 * A tile shares a row only with tiles of its own height (AGENTS.md → Hierarchy). Base di calcolo
 * took two rows until 2026-09-22 and ended 190px above its own footer (measured); putting it at
 * 3 columns beside Reddito passivo moved the void into Reddito (173px, measured the same day).
 * Base is the tallest tile, so it takes the first row ALONE, wide enough to set its rows beside
 * its lock block; Reddito passivo and Scenari are within 30px of each other and share the second.
 * The Traguardo's chart is the one element that can be any height, and it takes the slack.
 *
 * Below the grid, two disclosures: «Parametri» (the SWR, the residence rule, the RITA details and
 * the scenarios' parameters — config-first: open only while no SWR is saved, reopening on an
 * unsaved edit) and «Dettaglio» (the historical runway, the cashflow history, the explainer).
 *
 * The page has NO period axis — a FIRE plan is read today, on the last full year's cashflow. Its
 * one live control is the pension-lock switch in the Base di calcolo tile, which SAVES on change
 * (the canvas's proposal): it changes which capital counts, so it sits beside the figure it moves.
 * The Scenari | Ventaglio switch in the Traguardo's aside is that tile's scope, not an axis.
 *
 * Data flow (unchanged from the previous IA — presentation over the same pure functions):
 * 1. settings, assets, snapshots and the expenses of last year and this one from the shared hooks
 *    (one round trip, four reads in parallel): what the verdict and the four tiles stand on;
 * 2. the cashflow figures and the FIRE history derived in memory (`computeAnnualCashflowData`,
 *    `buildFIREData`) — a lock flip recomputes them in the same render. The history alone needs
 *    the spending behind every snapshot: it reads those older rows once the snapshots have said
 *    how far back they go, and the «Dettaglio» waits for them — the grid does not
 *    (`fireWindows`, lib/utils/expenseWindows.ts, 2026-09-30);
 * 3. the metrics, the deterministic projection and the fan inputs derived client-side via
 *    useMemo, so preview edits (SWR, RITA controls, scenario params) are instant.
 * `respectPensionLockInFire` governs the WHOLE FIRE page (Coast, What If, Monte Carlo read the
 * saved setting), which is one more reason the switch persists at once.
 *
 * No component computes a figure or writes a sentence: numbers come from
 * lib/utils/fireSummary.ts (over fireService / pensionUnlock / monteCarloService), words from
 * lib/utils/fireNarrative.ts. A reached target is a sentence («Sei già FIRE.», with the
 * allowance against the expenses), not a burst: the one-shot confetti inherited from the old
 * FireReachedBanner went on 2026-09-22 — the product reports, it does not cheer (DESIGN.md →
 * Celebration Badge), and its five hexes were the tab's only colours outside the theme.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useExpensesInRange } from '@/lib/hooks/useExpenses';
import { fireWindows } from '@/lib/utils/expenseWindows';
import { useSnapshots } from '@/lib/hooks/useSnapshots';
import { queryKeys } from '@/lib/query/queryKeys';
import { useAssets } from '@/lib/hooks/useAssets';
import { settingsQueryOptions, useSettings } from '@/lib/hooks/useSettings';
import { toast } from 'sonner';
import { useActiveAccount } from '@/contexts/ActiveAccountContext';
import { useDemoMode } from '@/lib/hooks/useDemoMode';
import {
  calculateAssetValue,
  calculateFIRENetWorth,
  calculateIlliquidFIRENetWorth,
  calculateLiquidFIRENetWorth,
  filterFireEligibleAssets,
} from '@/lib/services/assetService';
import { resolveGainShare, resolvePortfolioTaxProfile, resolveWithdrawalTax } from '@/lib/utils/withdrawalTax';
import { getItalyYear } from '@/lib/utils/dateHelpers';
import { getDefaultTargets, setSettings } from '@/lib/services/assetAllocationService';
import { DEFAULT_INPS_RETIREMENT_AGE, lockedFundIds, resolvePensionLockState, resolveRitaUnlockAge } from '@/lib/utils/pensionUnlock';
import {
  calculateCoastFireNetRealAnnualPension,
  calculateFIREMetrics,
  calculateFIREProjection,
  computeAnnualCashflowData,
  getDefaultScenarios,
  buildFIREData,
  normalizeCoastFirePensions,
  normalizeCoastFireTaxBrackets,
  prepareRunwaySummaryLabel,
  resolveFanFireTargets,
  resolveFireRequirement,
  type FireHonestInputs,
  type FireProjectionPensionBridge,
} from '@/lib/services/fireService';
import { getDefaultMarketParameters, runAccumulationSimulation, type AccumulationSimulationParams } from '@/lib/services/monteCarloService';
import { resolveFireMarketMix } from '@/lib/services/fireMarketMix';
import { createSeededRandom } from '@/lib/utils/seededRandom';
import { resolveLeverCap, solveSavingsForTail, summarizeFireYearDistribution, summarizeRetirementSurvival } from '@/lib/utils/fireDistribution';
import {
  FIRE_SECTION_IDS,
  formatAllocationLabel,
  resolveFanVerdict,
  selectFireStrip,
  summarizeLock,
  summarizePassiveIncome,
  summarizeScenarios,
  summarizeTarget,
  summarizeTimeline,
  type FireTargetHonest,
} from '@/lib/utils/fireSummary';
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
import { VERDICT_REST_SECTION } from '@/lib/utils/mobileSections';
import Link from 'next/link';
import {
  buildFireVerdict,
  describeBase,
  describeBaseAside,
  describeFireClosedAnswers,
  describeBaseFooter,
  describeDettaglio,
  describeEmptyTiles,
  describeFireDistributionMethod,
  describeFireLockScope,
  describeFireYearDistribution,
  describeLock,
  FIRE_CLOSED_ASIDES,
  FIRE_ROW_NOT_COMPUTABLE,
  describeParametri,
  describePassiveIncome,
  describeRetirementSurvival,
  describeRitaPreview,
  describeRunway,
  describeScenarios,
  describeScenariosFooter,
  describeTailLever,
  describeTarget,
  describeTargetCaption,
  describeTargetFooter,
  type FireBase,
  type ProjectionView,
} from '@/lib/utils/fireNarrative';
import type { Settings } from '@/types/settings';
import type { FIREProjectionScenarios } from '@/types/assets';
import { cn } from '@/lib/utils';
import { PageVerdict } from '@/components/ui/page-verdict';
import { composeClosedVerdict } from '@/lib/utils/closedVerdict';
import { VerdictStrip } from '@/components/ui/verdict-strip';
import { PageRest } from '@/components/ui/page-rest';
import { Tile, TILE_CELL_CLASS, TILE_ROW_CELL_CLASS } from '@/components/ui/tile';
import { RowAnswers } from '@/components/ui/row-answers';
import { EmptyState } from '@/components/ui/empty-state';
import { TileGridSkeleton } from '@/components/ui/tile-grid-skeleton';
import { ErrorNotice } from '@/components/ui/error-notice';
import { describeReadFailure, resolveSurfaceState } from '@/lib/utils/statesNarrative';
import type { TileSkeletonCell } from '@/lib/utils/tileGridSkeleton';
import { TraguardoTile } from '@/components/fire-simulations/tiles/TraguardoTile';
import { FireLockScope } from '@/components/fire-simulations/FireLockScope';
import { BaseDiCalcoloTile } from '@/components/fire-simulations/tiles/BaseDiCalcoloTile';
import { RedditoPassivoTile } from '@/components/fire-simulations/tiles/RedditoPassivoTile';
import { ScenariTile } from '@/components/fire-simulations/tiles/ScenariTile';
import { FireParametri, type FireSettingsForm } from '@/components/fire-simulations/FireParametri';
import { FireDettaglio } from '@/components/fire-simulations/FireDettaglio';
import { FIRE_PLOTS, LazyFIREProjectionChart, LazyFireFanChart } from '@/components/fire-simulations/lazyFirePlots';
import { PlotPlaceholder, usePreloadWhenIdle } from '@/components/ui/lazy-component';
import { FireYearDistributionView } from '@/components/fire-simulations/FireYearDistributionView';

/** How many Monte Carlo paths the Ventaglio runs — plenty for stable deciles, cheap on mobile. */
const FAN_SIMULATION_COUNT = 1000;
/** Fan horizon cap: the deterministic projection's years, at most 40. */
const FAN_MAX_YEARS = 40;
/** The deterministic projection's horizon. */
const PROJECTION_HORIZON_YEARS = 50;
/**
 * The fan's seed («FIRE» in ASCII), fixed on purpose: the same base gives the same thousand
 * paths at every opening, and every lever comparison re-runs on the same shocks
 * (`lib/utils/seededRandom.ts`). The Monte Carlo tab stays unseeded — its «Esegui» is a new draw.
 */
const FAN_SEED = 0x46495245;
/** The retirement ledger runs to this age when the age is known… */
const RETIREMENT_HORIZON_AGE = 90;
/** …and this many years from today when it is not (said in the survival sentence: no age, no «a 90 anni»). */
const RETIREMENT_HORIZON_FALLBACK_YEARS = 50;
/** No ledger runs past this: a 20-year-old's «90 anni» is 70 years of draws per path. */
const RETIREMENT_HORIZON_MAX_YEARS = 70;

/** The fan's inputs minus the horizon, which is derived from the deterministic projection. */
type FanSimulationInputs = Omit<AccumulationSimulationParams, 'years'>;

/** The grid's geometry, for the skeleton: the same spans as the tiles below. */
const SKELETON_CELLS: TileSkeletonCell[] = [
  { span: 5, rows: 2, lines: 12 },
  { span: 7, lines: 5 },
  { span: 4, lines: 5 },
  { span: 3, lines: 4 },
];

/**
 * The four cells of the grid: one class per tile, shared by the data and the empty branches. ONE
 * sequence, no `order-*` (The First-Screen Rule): Traguardo, then Base, Reddito, Scenari at every width; on
 * a tablet a row cell adds the place `useTabletComposition` gives it at 768 (in landscape the rows
 * sit in the index beside the verdict and THE tile, lib/utils/tabletComposition.ts).
 */
const TRAGUARDO_CELL = cn(TILE_CELL_CLASS, LEAD_CELL_CLASS, 'desktop:col-span-5 desktop:row-span-2');
const BASE_CELL = cn(TILE_ROW_CELL_CLASS, 'desktop:col-span-7');
const REDDITO_CELL = cn(TILE_ROW_CELL_CLASS, 'desktop:col-span-4');
const SCENARI_CELL = cn(TILE_ROW_CELL_CLASS, 'desktop:col-span-3');

/**
 * The rows below `desktop:`, in the DOM's order (The Closed-Row Rule): every tile but Traguardo,
 * THE tile, which never closes. Module-level, so the controller sees one stable list;
 * no row carries `failed` — a failed read is the whole tab's notice, as at 1440.
 */
const FIRE_SECTIONS: readonly SectionSpec[] = [
  { id: FIRE_SECTION_IDS.base, eyebrow: 'Base di calcolo' },
  { id: FIRE_SECTION_IDS.reddito, eyebrow: 'Reddito passivo' },
  { id: FIRE_SECTION_IDS.scenari, eyebrow: 'Scenari' },
];
/** The three rows are on both branches of the tab: their DOM order is the tablet's. */
const FIRE_ORDER = FIRE_SECTIONS.map((section) => section.id);

/** The one action of the empty state: a link the size of a touch target, in the tile's own ink. */
const EMPTY_ACTION_CLASS =
  'inline-flex min-h-8 items-center text-[13px] text-foreground underline underline-offset-2 hover:decoration-2 [@media(pointer:coarse)]:min-h-11';

function roundRunwayYears(value: number): number {
  return Math.round(value * 10) / 10;
}

function calculateDisplayedRunwayDelta(latestValue: number | null | undefined, comparisonValue: number | null | undefined): number | null {
  if (latestValue == null || comparisonValue == null) return null;
  return roundRunwayYears(roundRunwayYears(latestValue) - roundRunwayYears(comparisonValue));
}

function settingsForm(settings: Settings | null | undefined): FireSettingsForm {
  return {
    withdrawalRate: (settings?.withdrawalRate ?? 4.0).toString(),
    includePrimaryResidence: settings?.includePrimaryResidenceInFIRE ?? false,
    inpsRetirementAge: (settings?.pensionInpsRetirementAge ?? DEFAULT_INPS_RETIREMENT_AGE).toString(),
    ritaLongUnemployment: settings?.pensionRitaLongUnemployment ?? false,
  };
}

export function FireCalculatorTab() {
  const { ownerId } = useActiveAccount();
  const isDemo = useDemoMode();
  const queryClient = useQueryClient();

  // ─── Form state (preview until saved) ────────────────────────────────────────
  const [form, setForm] = useState<FireSettingsForm>(() => settingsForm(null));
  const [respectPensionLockIn, setRespectPensionLockIn] = useState<boolean>(false);
  const [parametriOpen, setParametriOpen] = useState<boolean>(false);
  const [scenarios, setScenarios] = useState<FIREProjectionScenarios>(getDefaultScenarios());
  const [view, setView] = useState<ProjectionView>('scenari');

  const onFormChange = useCallback((patch: Partial<FireSettingsForm>) => setForm((prev) => ({ ...prev, ...patch })), []);

  // ─── Queries ─────────────────────────────────────────────────────────────────
  // Settings and assets from the keys every page shares (2026-09-29).
  const { data: settings, isPending: isLoadingSettings, isError: settingsError, refetch: rereadSettings } = useSettings(ownerId);
  const { data: assets, isPending: isLoadingAssets, isError: assetsError, refetch: rereadAssets } = useAssets(ownerId);

  // The cashflow figures — the last full year, else the running year annualised — computed in
  // memory from the page's RECENT expenses window (January of last year → this December: the key
  // Coast FIRE and What If read too), in parallel with the assets, the settings and the snapshots.
  // The history behind the «Dettaglio» also needs the rows before that window, back to eleven
  // months before the first snapshot: a second, OLDER window that can only be asked for once the
  // snapshots are in, and that the grid does not wait for (2026-09-30; until then the tab read
  // the account's whole expense list for it).
  const readAt = useMemo(() => new Date(), []);
  const { data: snapshots, isLoading: isLoadingSnapshots } = useSnapshots(ownerId);
  const expenseWindows = useMemo(() => fireWindows(readAt, snapshots?.[0] ?? null), [readAt, snapshots]);
  const { data: recentExpenses, isPending: isLoadingCashflow, isError: recentExpensesError, refetch: rereadRecent } = useExpensesInRange(ownerId, expenseWindows.recent);
  const { data: olderExpenses, isPending: isPendingOlder, isError: olderExpensesError, refetch: rereadOlder } = useExpensesInRange(ownerId, expenseWindows.older);
  // Pending only where there is an older window to read: with no window the query is off.
  const isLoadingOlderExpenses = expenseWindows.older !== null && isPendingOlder;
  const cashflowError = recentExpensesError || olderExpensesError;
  const cashflowData = useMemo(() => (recentExpenses ? computeAnnualCashflowData(recentExpenses, readAt) : undefined), [recentExpenses, readAt]);
  // The history's rows: the two windows joined — disjoint and contiguous by construction, so no
  // row is there twice and none is missing. Undefined until every list it needs is in.
  const historyExpenses = useMemo(() => {
    if (!snapshots || !recentExpenses) return undefined;
    if (expenseWindows.older === null) return recentExpenses;
    return olderExpenses ? [...olderExpenses, ...recentExpenses] : undefined;
  }, [snapshots, recentExpenses, olderExpenses, expenseWindows.older]);
  const annualSavings = cashflowData?.annualSavings ?? 0;
  const projectionAnnualExpenses = cashflowData?.annualExpensesFromCashflow ?? 0;

  const withdrawalRate = settings?.withdrawalRate ?? 4.0;

  // Sync scenario params from Firestore when settings load. Deferred so the effect body itself
  // sets no state (react-hooks/set-state-in-effect).
  const savedScenarios = settings?.fireProjectionScenarios;
  useEffect(() => {
    if (!savedScenarios) return;
    const timer = setTimeout(() => setScenarios(savedScenarios), 0);
    return () => clearTimeout(timer);
  }, [savedScenarios]);

  // Sync form state when settings load or change (runs once data has loaded — even when the user
  // has no settings doc yet — so temp state always settles to the saved-or-default values). The
  // form is re-seeded only when the SAVED values it edits change: the lock switch saves on its own
  // and refetches the doc, and a refetch that changed nothing the form edits must not wipe a typed
  // SWR (the review of 2026-08-25 caught exactly that). The lock state follows every refetch.
  const lastSyncedFormRef = useRef<string | null>(null);
  useEffect(() => {
    if (isLoadingSettings) return;
    const timer = setTimeout(() => {
      const next = settingsForm(settings);
      const key = JSON.stringify(next);
      if (lastSyncedFormRef.current !== key) {
        lastSyncedFormRef.current = key;
        setForm(next);
      }
      setRespectPensionLockIn(settings?.respectPensionLockInFire ?? false);
    }, 0);
    return () => clearTimeout(timer);
  }, [isLoadingSettings, settings]);

  // ─── Pension lock (preview inputs: the RITA controls update the estimate instantly) ─────
  const parsedInpsRetirementAge = Number.parseInt(form.inpsRetirementAge, 10);
  const previewInpsRetirementAge =
    Number.isFinite(parsedInpsRetirementAge) && parsedInpsRetirementAge >= 60 && parsedInpsRetirementAge <= 75
      ? parsedInpsRetirementAge
      : (settings?.pensionInpsRetirementAge ?? DEFAULT_INPS_RETIREMENT_AGE);
  const ritaLongUnemployment = form.ritaLongUnemployment;
  const userAge = settings?.userAge;

  // Locked pension capital (unlock resolved by pensionUnlock.ts: per-fund override > RITA rule
  // from userAge > not modellable) stays in the app's total net worth everywhere else — it only
  // leaves what THIS calculator treats as spendable now. Memoized because the fan inputs (and
  // the projection memo) key on its identity.
  const pensionLockState = useMemo(() => {
    if (!respectPensionLockIn || !assets) return null;
    return resolvePensionLockState(
      assets,
      { userAge, pensionInpsRetirementAge: previewInpsRetirementAge, pensionRitaLongUnemployment: ritaLongUnemployment },
      new Date(),
      calculateAssetValue,
    );
  }, [respectPensionLockIn, assets, userAge, previewInpsRetirementAge, ritaLongUnemployment]);
  const pensionLockedValue = pensionLockState?.totalLockedToday ?? 0;

  // Bridge model inputs. Funds with different unlock years are aggregated on the LATEST year —
  // conservative when the floor binds, and neutral otherwise because the fund grows and is
  // discounted at the same scenario real return. The PREVIEW base scenario, the one the
  // projection runs on: the number and the year must move together while a parameter is edited.
  const pensionUnlockYears =
    pensionLockState && pensionLockState.inflows.length > 0 ? Math.max(...pensionLockState.inflows.map((inflow) => inflow.yearsFromNow)) : 0;
  const pensionBridge = useMemo<FireProjectionPensionBridge | null>(
    () => (pensionLockedValue > 0 && pensionUnlockYears > 0 ? { valueToday: pensionLockedValue, yearsToUnlock: pensionUnlockYears } : null),
    [pensionLockedValue, pensionUnlockYears],
  );
  // Primitive mirrors of pensionBridge so the memos below can depend on stable values.
  const pensionBridgeValueToday = pensionBridge?.valueToday ?? 0;
  const pensionBridgeYearsToUnlock = pensionBridge?.yearsToUnlock ?? 0;

  const includePrimaryResidence = form.includePrimaryResidence;
  // Read once here: the fan's memos above the render's `currentYear` need it too.
  const currentYearForFan = getItalyYear();
  const currentNetWorth = assets ? calculateFIRENetWorth(assets, includePrimaryResidence) - pensionLockedValue : 0;

  // ─── What makes the number honest (2026-09-24) ────────────────────────────────
  // The tax profile of the capital the plan withdraws from — the FIRE-eligible assets minus the
  // locked funds (the same set `currentNetWorth` sums) — and the state pensions saved in Coast
  // FIRE, dated by the saved age. Null profile = no EUR cost basis anywhere: tax not modelled.
  const now = useMemo(() => new Date(), []);
  const taxProfile = useMemo(() => {
    if (!assets) return null;
    const lockedIds = lockedFundIds(pensionLockState);
    return resolvePortfolioTaxProfile(
      filterFireEligibleAssets(assets, includePrimaryResidence).filter((asset) => !lockedIds.has(asset.id)),
      calculateAssetValue,
    );
  }, [assets, includePrimaryResidence, pensionLockState]);
  const savedPensions = settings?.coastFirePensions;
  const savedTaxBrackets = settings?.coastFireTaxBrackets;
  const honest = useMemo<FireHonestInputs>(
    () => ({
      userAge,
      pensions: normalizeCoastFirePensions(savedPensions),
      taxBrackets: normalizeCoastFireTaxBrackets(savedTaxBrackets),
      withdrawalTax: resolveWithdrawalTax(currentNetWorth, taxProfile),
      now,
    }),
    [userAge, savedPensions, savedTaxBrackets, currentNetWorth, taxProfile, now],
  );
  const gainShareToday = honest.withdrawalTax ? resolveGainShare(currentNetWorth, honest.withdrawalTax.basisToday) : 0;
  const liquidNetWorth = assets ? calculateLiquidFIRENetWorth(assets, includePrimaryResidence) : 0;
  const illiquidNetWorth = assets ? Math.max(0, calculateIlliquidFIRENetWorth(assets, includePrimaryResidence) - pensionLockedValue) : 0;

  // Derived, not queried: a lock flip or the residence switch moves `currentNetWorth` and the
  // history recomputes in the same render — no key that moves, no skeleton mid-interaction (the
  // `keepPreviousData` the query needed until 2026-09-29). Nothing without a positive net worth.
  const fireData = useMemo(
    () =>
      assets && snapshots && historyExpenses && currentNetWorth > 0
        ? buildFIREData(snapshots, historyExpenses, currentNetWorth, withdrawalRate, includePrimaryResidence, readAt)
        : undefined,
    [assets, snapshots, historyExpenses, currentNetWorth, withdrawalRate, includePrimaryResidence, readAt],
  );
  // The history's wait is the «Dettaglio»'s alone: nothing in the grid reads `fireData`.
  const isLoadingHistory = currentNetWorth > 0 && (isLoadingSnapshots || isLoadingOlderExpenses);
  const chartData = useMemo(() => fireData?.chartData ?? [], [fireData]);
  const rawRunwayData = useMemo(() => fireData?.runwayData ?? [], [fireData]);

  // Preview values: update instantly from temp state without persisting
  const parsedPreviewWithdrawalRate = Number.parseFloat(form.withdrawalRate);
  const previewWithdrawalRate =
    Number.isFinite(parsedPreviewWithdrawalRate) && parsedPreviewWithdrawalRate > 0 ? parsedPreviewWithdrawalRate : withdrawalRate;
  const hasUnsavedChanges =
    form.withdrawalRate !== (settings?.withdrawalRate ?? 4.0).toString() ||
    includePrimaryResidence !== (settings?.includePrimaryResidenceInFIRE ?? false) ||
    form.inpsRetirementAge !== (settings?.pensionInpsRetirementAge ?? DEFAULT_INPS_RETIREMENT_AGE).toString() ||
    ritaLongUnemployment !== (settings?.pensionRitaLongUnemployment ?? false);

  // Decide the panel's initial state ONCE, after the form has settled to match saved settings
  // (hasUnsavedChanges === false ⇒ temp state has been seeded). Collapsed when a withdrawal rate
  // is already saved, open for config-first users. Waiting for the settled state avoids the
  // transient first-render mismatch (temp '4.0' vs saved '4') popping the panel open.
  const hasSeededSettingsRef = useRef(false);
  const savedWithdrawalRate = settings?.withdrawalRate;
  useEffect(() => {
    if (hasSeededSettingsRef.current || isLoadingSettings || settingsError || hasUnsavedChanges) return;
    if (savedWithdrawalRate != null) {
      hasSeededSettingsRef.current = true;
      return;
    }
    // The flag is set INSIDE the timer: under StrictMode's double-invoke the first timer is
    // cleared before it fires, and a flag set synchronously would leave the panel closed for good.
    const timer = setTimeout(() => {
      hasSeededSettingsRef.current = true;
      setParametriOpen(true);
    }, 0);
    return () => clearTimeout(timer);
  }, [isLoadingSettings, settingsError, hasUnsavedChanges, savedWithdrawalRate]);

  // After seeding, reopen if a genuine unsaved edit appears (keeps the preview state visible).
  useEffect(() => {
    if (!hasSeededSettingsRef.current || !hasUnsavedChanges) return;
    const timer = setTimeout(() => setParametriOpen(true), 0);
    return () => clearTimeout(timer);
  }, [hasUnsavedChanges]);

  // ─── The numbers (pure layer over the existing engines) ──────────────────────
  // The metrics on the PREVIEW withdrawal rate, with the bridge override when the lock is on:
  // free assets must cover the spending bridge until the unlock, then the fund tops up the
  // standard requirement. The expenses are the projection's (`computeAnnualCashflowData`: the last
  // full year, else the running year annualized and said so in the Base di calcolo aside) —
  // ONE basis for the number, the verdict and the chart (The Same-Basis Rule). `buildFIREData`'s
  // own metrics read the last full year only, which on a fresh account is a 0 that would call
  // the number «non calcolabile» while the projection kept drawing.
  // The requirement of TODAY (`resolveFireRequirement`, the ONE rule the walk runs year by
  // year): the bridge while the unlock is ahead, the pensions from their start, the tax on what
  // the portfolio funds. `withoutBridge` is the same number with the fund free — the caption's
  // «senza il vincolo sarebbe».
  const requirementToday = useMemo(() => {
    if (!cashflowData || currentNetWorth <= 0 || projectionAnnualExpenses <= 0 || previewWithdrawalRate <= 0) return null;
    const shared = { annualExpenses: projectionAnnualExpenses, withdrawalRate: previewWithdrawalRate, scenario: scenarios.base, yearsElapsed: 0, honest, gainShare: gainShareToday };
    const bridge = pensionBridgeValueToday > 0 && pensionBridgeYearsToUnlock > 0 ? { compartmentValue: pensionBridgeValueToday, yearsToUnlock: pensionBridgeYearsToUnlock } : undefined;
    return { withBridge: resolveFireRequirement({ ...shared, bridge }), withoutBridge: resolveFireRequirement(shared) };
  }, [cashflowData, currentNetWorth, projectionAnnualExpenses, previewWithdrawalRate, scenarios.base, honest, gainShareToday, pensionBridgeValueToday, pensionBridgeYearsToUnlock]);

  const displayedFireMetrics = useMemo(() => {
    if (!cashflowData || currentNetWorth <= 0) return null;
    const metrics = calculateFIREMetrics(currentNetWorth, projectionAnnualExpenses, previewWithdrawalRate, liquidNetWorth, illiquidNetWorth);
    if (!requirementToday) return metrics;
    const { requirement } = requirementToday.withBridge;
    return {
      ...metrics,
      fireNumber: requirement,
      progressToFI: requirement > 0 ? (currentNetWorth / requirement) * 100 : 0,
    };
  }, [cashflowData, currentNetWorth, projectionAnnualExpenses, liquidNetWorth, previewWithdrawalRate, illiquidNetWorth, requirementToday]);

  // What is inside the number, for the rows, the caption and the verdict (declared when out).
  const honestSummary = useMemo<FireTargetHonest>(() => {
    const req = requirementToday?.withBridge;
    const pensionsConsidered = req?.pensionsConsidered ?? false;
    return {
      pensionsConsidered,
      pensionNetAnnual: req?.pensionNetAnnual ?? 0,
      pensionStartCalendarYear:
        pensionsConsidered && req?.pensionLatestStartAge !== null && req?.pensionLatestStartAge !== undefined && userAge !== undefined
          ? currentYearForFan + Math.max(0, Math.ceil(req.pensionLatestStartAge - userAge))
          : null,
      pensionCount: req?.pensionCount ?? 0,
      pensionsSkipped: pensionsConsidered ? null : honest.pensions.length === 0 ? 'none-saved' : 'no-age',
      taxConsidered: taxProfile !== null,
      taxRate: taxProfile?.rate ?? 0,
      gainSharePct: gainShareToday * 100,
      taxSkipped: taxProfile ? null : 'no-basis',
    };
  }, [requirementToday, userAge, currentYearForFan, honest.pensions.length, taxProfile, gainShareToday]);

  // The deterministic projection — the verdict, the Traguardo and the Scenari share it.
  const projection = useMemo(() => {
    if (currentNetWorth <= 0 || projectionAnnualExpenses <= 0 || previewWithdrawalRate <= 0) return null;
    return calculateFIREProjection(
      currentNetWorth,
      projectionAnnualExpenses,
      annualSavings,
      previewWithdrawalRate,
      scenarios,
      PROJECTION_HORIZON_YEARS,
      pensionBridgeValueToday > 0 && pensionBridgeYearsToUnlock > 0 ? { valueToday: pensionBridgeValueToday, yearsToUnlock: pensionBridgeYearsToUnlock } : undefined,
      honest,
    );
  }, [currentNetWorth, projectionAnnualExpenses, annualSavings, previewWithdrawalRate, scenarios, pensionBridgeValueToday, pensionBridgeYearsToUnlock, honest]);

  // Fan (Ventaglio) inputs: market exposure from the FIRE-eligible assets less the locked funds (`resolveFireMarketMix`,
  // the Monte Carlo tab's too), market params from the saved MC base scenario or the
  // defaults, expenses inflated with the SAME base-scenario inflation as the deterministic
  // target line. Inflows at TODAY's value, per the MC convention (doc/guide/fire.md § FIRE, What If and Goals).
  const pensionCapitalInflows = useMemo(
    () => (pensionLockState?.inflows ?? []).map((inflow) => ({ year: inflow.yearsFromNow, amount: inflow.amount })),
    [pensionLockState],
  );
  const monteCarloBase = settings?.monteCarloScenarios?.base;
  const fanInputs = useMemo<FanSimulationInputs | null>(() => {
    if (!assets || assets.length === 0) return null;
    if (currentNetWorth <= 0 || projectionAnnualExpenses <= 0 || previewWithdrawalRate <= 0) return null;
    const allocation = resolveFireMarketMix(assets, includePrimaryResidence, lockedFundIds(pensionLockState));
    if (!allocation) return null;
    const market = monteCarloBase ?? getDefaultMarketParameters();
    return {
      initialPortfolio: currentNetWorth,
      annualSavings,
      annualExpenses: projectionAnnualExpenses,
      withdrawalRate: previewWithdrawalRate,
      expenseInflationRate: scenarios.base.inflationRate,
      ...allocation,
      equityReturn: market.equityReturn,
      equityVolatility: market.equityVolatility,
      bondsReturn: market.bondsReturn,
      bondsVolatility: market.bondsVolatility,
      realEstateReturn: market.realEstateReturn,
      realEstateVolatility: market.realEstateVolatility,
      commoditiesReturn: market.commoditiesReturn,
      commoditiesVolatility: market.commoditiesVolatility,
      numberOfSimulations: FAN_SIMULATION_COUNT,
      capitalInflows: pensionCapitalInflows.length > 0 ? pensionCapitalInflows : undefined,
    } satisfies FanSimulationInputs;
  }, [assets, includePrimaryResidence, pensionLockState, currentNetWorth, projectionAnnualExpenses, annualSavings, previewWithdrawalRate, scenarios.base.inflationRate, monteCarloBase, pensionCapitalInflows]);

  // The fan only pays its CPU cost while one of its two views is open (Ventaglio, Distribuzione).
  // Keyed on the same inputs that change the deterministic projection, so an edited parameter
  // re-runs it immediately. Seeded: the same inputs give the same paths, and the lever below
  // re-runs on the same shocks. The retirement ledger runs to age 90 (or 50 years without an age).
  const fanYears = projection ? Math.min(projection.yearlyData.length, FAN_MAX_YEARS) : 0;
  const retirementHorizonYears = Math.min(
    RETIREMENT_HORIZON_MAX_YEARS,
    Math.max(fanYears, userAge !== undefined && Number.isFinite(userAge) ? Math.max(0, RETIREMENT_HORIZON_AGE - userAge) : RETIREMENT_HORIZON_FALLBACK_YEARS),
  );
  // The paths aim at the walk's own requirement, year by year (bridge, pensions and tax in),
  // never at a number the verdict does not name; and from their FIRE year they withdraw what the
  // walk assumed — the expenses less the pensions, tax on the sale.
  const fanFireTargets = useMemo(
    () => (projection && displayedFireMetrics ? resolveFanFireTargets(displayedFireMetrics.fireNumber, projection) : undefined),
    [projection, displayedFireMetrics],
  );
  const fanRetirement = useMemo(() => {
    const pensionsConsidered = honestSummary.pensionsConsidered && userAge !== undefined;
    const statePensions = pensionsConsidered
      ? honest.pensions.map((pension) => {
          const breakdown = calculateCoastFireNetRealAnnualPension(pension, userAge as number, scenarios.base.inflationRate, honest.taxBrackets, now);
          return { fromYear: Math.max(0, Math.ceil(breakdown.yearsUntilStart)), annualNetToday: breakdown.netAnnualRealAtStart };
        })
      : undefined;
    return { statePensions, withdrawalTax: honest.withdrawalTax };
  }, [honestSummary.pensionsConsidered, honest, userAge, scenarios.base.inflationRate, now]);
  const runFan = useCallback(
    // No `= inputs.annualSavings` parameter default: the React Compiler cannot reorder a default
    // that reads another parameter.
    (inputs: FanSimulationInputs, annualSavings?: number) =>
      runAccumulationSimulation({
        ...inputs,
        annualSavings: annualSavings ?? inputs.annualSavings,
        years: fanYears,
        retirementHorizonYears,
        fireTargets: fanFireTargets,
        retirement: fanRetirement,
        random: createSeededRandom(FAN_SEED),
      }),
    [fanYears, retirementHorizonYears, fanFireTargets, fanRetirement],
  );
  const fanResult = useMemo(() => (view === 'scenari' || !fanInputs || fanYears <= 0 ? null : runFan(fanInputs)), [view, fanInputs, fanYears, runFan]);

  // ─── The Distribuzione view: the FIRE year across the paths, the lever, the retirement ────
  const fireYearDistribution = useMemo(
    () => (view === 'distribuzione' && fanResult && projection ? summarizeFireYearDistribution(fanResult, currentYearForFan, projection.baseYearsToFIRE) : null),
    [view, fanResult, projection, currentYearForFan],
  );
  // The lever aims at the deterministic base year; with no base year (never within 50 years)
  // or a target already cleared today there is nothing to aim at, and the sentence is absent.
  const tailLever = useMemo(() => {
    if (!fireYearDistribution || !fanResult || !fanInputs || !projection) return null;
    const targetYears = projection.baseYearsToFIRE;
    if (targetYears === null || targetYears === 0) return null;
    return solveSavingsForTail({
      baseResult: fanResult,
      run: (annualSavings) => runFan(fanInputs, annualSavings),
      baseAnnualSavings: fanInputs.annualSavings,
      targetYears,
      extraCap: resolveLeverCap(fanInputs.annualSavings, fanInputs.annualExpenses),
    });
  }, [fireYearDistribution, fanResult, fanInputs, projection, runFan]);
  const retirementSurvival = useMemo(
    () => (fireYearDistribution && fanResult ? summarizeRetirementSurvival(fanResult, currentYearForFan, userAge) : null),
    [fireYearDistribution, fanResult, currentYearForFan, userAge],
  );

  const displayedRunwayData = useMemo(() => {
    const targetYearsOfExpenses = previewWithdrawalRate > 0 ? 100 / previewWithdrawalRate : null;
    return rawRunwayData.map((point) => ({
      ...point,
      targetYearsOfExpenses,
      fireProgressToFI:
        point.trailing12mExpenses > 0 && previewWithdrawalRate > 0
          ? (point.fireNetWorthUsed / (point.trailing12mExpenses / (previewWithdrawalRate / 100))) * 100
          : null,
    }));
  }, [previewWithdrawalRate, rawRunwayData]);

  const displayedRunwaySummary = useMemo(() => {
    const latestPoint = displayedRunwayData[displayedRunwayData.length - 1] ?? null;
    const comparisonPoint = latestPoint
      ? (displayedRunwayData.find((p) => p.year === latestPoint.year - 1 && p.month === latestPoint.month) ?? null)
      : null;
    return {
      currentMonthLabel: latestPoint?.monthLabel ?? null,
      currentYearsOfExpenses: latestPoint?.yearsOfExpenses ?? null,
      currentLiquidYearsOfExpenses: latestPoint?.liquidYearsOfExpenses ?? null,
      totalDeltaVs12Months: calculateDisplayedRunwayDelta(latestPoint?.yearsOfExpenses, comparisonPoint?.yearsOfExpenses),
      liquidDeltaVs12Months: calculateDisplayedRunwayDelta(latestPoint?.liquidYearsOfExpenses, comparisonPoint?.liquidYearsOfExpenses),
      currentProgressToFI: latestPoint?.fireProgressToFI ?? null,
      targetYearsOfExpenses: latestPoint?.targetYearsOfExpenses ?? (previewWithdrawalRate > 0 ? 100 / previewWithdrawalRate : null),
    };
  }, [displayedRunwayData, previewWithdrawalRate]);

  const currentYear = currentYearForFan;
  const ritaUnlockAge = resolveRitaUnlockAge({ pensionInpsRetirementAge: previewInpsRetirementAge, pensionRitaLongUnemployment: ritaLongUnemployment });
  const lock = useMemo(() => summarizeLock(pensionLockState, { currentYear, ritaUnlockAge }), [pensionLockState, currentYear, ritaUnlockAge]);
  const target = useMemo(
    () => (displayedFireMetrics ? summarizeTarget(displayedFireMetrics, pensionBridge !== null, honestSummary, requirementToday?.withoutBridge.requirement) : null),
    [displayedFireMetrics, pensionBridge, honestSummary, requirementToday],
  );
  const timeline = useMemo(() => (projection ? summarizeTimeline(projection, currentYear, userAge, PROJECTION_HORIZON_YEARS) : null), [projection, currentYear, userAge]);
  const scenarioRows = useMemo(() => (projection ? summarizeScenarios(projection, currentYear) : []), [projection, currentYear]);
  const passiveIncome = useMemo(() => (displayedFireMetrics ? summarizePassiveIncome(displayedFireMetrics) : null), [displayedFireMetrics]);
  const fanVerdict = useMemo(
    () => (fanResult && projection ? resolveFanVerdict(fanResult, projection.baseYearsToFIRE, currentYear) : null),
    [fanResult, projection, currentYear],
  );
  const allocationLabel = fanInputs ? formatAllocationLabel(fanInputs) : '';

  const base: FireBase | null = displayedFireMetrics
    ? {
        netWorth: currentNetWorth,
        annualExpenses: displayedFireMetrics.annualExpenses,
        monthlyExpenses: displayedFireMetrics.annualExpenses / 12,
        annualSavings,
        monthlySavings: annualSavings / 12,
        swr: previewWithdrawalRate,
        referenceYear: cashflowData?.referenceYear ?? null,
        isAnnualized: cashflowData?.isAnnualized ?? false,
        includesResidence: includePrimaryResidence,
        honest: honestSummary,
      }
    : null;

  // ─── The words (pure layer) ───────────────────────────────────────────────────
  const verdict = useMemo(
    () =>
      buildFireVerdict({
        hasNetWorth: currentNetWorth > 0,
        target,
        timeline,
        monthlySavings: annualSavings / 12,
        swr: previewWithdrawalRate,
        monthlyAllowance: passiveIncome?.monthly ?? 0,
        lock,
        honest: honestSummary,
      }),
    [currentNetWorth, target, timeline, annualSavings, previewWithdrawalRate, passiveIncome, lock, honestSummary],
  );

  // ─── The phone composition (2026-10-15) ──────────────────────────────────────
  // The rows and the verdict's «Il perché» from the controller (one memory per tab, the rows', `tab: 'fire'`);
  // the strip read from the target and the allowance the tiles print; the lock as the scope line
  // only below `desktop:` (at 1440 the paragraph says it). Both cells open a row: `reveal` IS the handler.
  const sections = useMobileSections({ route: 'fire-simulations', tab: 'fire', sections: FIRE_SECTIONS });
  const stageRef = useTabletStage();
  const tablet = useTabletComposition({ sections, order: FIRE_ORDER });
  const { reveal: handleStripOpen } = sections;
  const strip = target && passiveIncome ? selectFireStrip({ target, passiveIncome }) : [];
  const closedVerdict = composeClosedVerdict(verdict, strip);
  const lockScope = sections.compact ? describeFireLockScope(lock) : null;

  // ─── Mutations ───────────────────────────────────────────────────────────────
  // Every write spreads the cached `settings`, which can lag a lock save by one refetch: the lock
  // state is the source of truth for that field, so each write restates it.
  const settingsMutation = useMutation({
    mutationFn: (newSettings: Partial<Settings>) =>
      setSettings(ownerId!, {
        ...settings,
        targets: settings?.targets || getDefaultTargets(),
        respectPensionLockInFire: respectPensionLockIn,
        ...newSettings,
      }),
    onSuccess: (_result, saved) => {
      toast.success('Impostazioni FIRE salvate con successo');
      // Into the cache at once: the next save spreads it, and Monte Carlo opens on it.
      queryClient.setQueryData(settingsQueryOptions(ownerId || '').queryKey, (current) => (current ? { ...current, respectPensionLockInFire: respectPensionLockIn, ...saved } : current));
      queryClient.invalidateQueries({ queryKey: queryKeys.settings.all(ownerId || '') });
    },
    onError: (error) => {
      console.error('Error saving FIRE settings:', error);
      toast.error('Errore nel salvataggio delle impostazioni FIRE');
    },
  });

  // The pension-lock switch persists at once: optimistic flip, reverted with a toast on failure.
  const lockMutation = useMutation({
    mutationFn: (active: boolean) =>
      setSettings(ownerId!, { ...settings, targets: settings?.targets || getDefaultTargets(), respectPensionLockInFire: active }),
    onMutate: (active) => setRespectPensionLockIn(active),
    onSuccess: (_, active) => {
      toast.success(active ? 'Fondo pensione considerato bloccato' : 'Fondo pensione considerato disponibile');
      queryClient.setQueryData(settingsQueryOptions(ownerId || '').queryKey, (current) => (current ? { ...current, respectPensionLockInFire: active } : current));
      // Awaited: the switch stays disabled until the refetched doc carries the new value.
      return queryClient.invalidateQueries({ queryKey: queryKeys.settings.all(ownerId || '') });
    },
    onError: (error, active) => {
      console.error('Error saving the pension lock:', error);
      setRespectPensionLockIn(!active);
      toast.error('Errore nel salvataggio del vincolo sul fondo pensione');
    },
  });

  const scenarioSaveMutation = useMutation({
    mutationFn: (saved: typeof scenarios) =>
      setSettings(ownerId!, {
        ...settings,
        targets: settings?.targets || getDefaultTargets(),
        respectPensionLockInFire: respectPensionLockIn,
        fireProjectionScenarios: saved,
      }),
    onSuccess: (_result, saved) => {
      toast.success('Parametri scenari salvati con successo');
      queryClient.setQueryData(settingsQueryOptions(ownerId || '').queryKey, (current) => (current ? { ...current, fireProjectionScenarios: saved } : current));
      queryClient.invalidateQueries({ queryKey: queryKeys.settings.all(ownerId || '') });
    },
    onError: (error) => {
      console.error('Error saving scenario parameters:', error);
      toast.error('Errore nel salvataggio dei parametri scenari');
    },
  });

  const handleResetScenarios = () => {
    setScenarios(getDefaultScenarios());
    toast.success('Parametri ripristinati ai valori predefiniti');
  };

  const handleSaveSettings = () => {
    const newWR = parseFloat(form.withdrawalRate);
    if (Number.isNaN(newWR) || newWR <= 0 || newWR > 100) {
      toast.error('Inserisci un SWR valido, sopra 0 e fino a 100');
      return;
    }
    const newInpsAge = Number.parseInt(form.inpsRetirementAge, 10);
    if (!Number.isFinite(newInpsAge) || newInpsAge < 60 || newInpsAge > 75) {
      toast.error("Inserisci un'età pensione INPS valida tra 60 e 75");
      return;
    }
    settingsMutation.mutate({
      withdrawalRate: newWR,
      includePrimaryResidenceInFIRE: includePrimaryResidence,
      pensionInpsRetirementAge: newInpsAge,
      pensionRitaLongUnemployment: ritaLongUnemployment,
    });
  };

  // At mount, not once the data is in: the Traguardo draws its chart on the first screen.
  usePreloadWhenIdle(FIRE_PLOTS);

  // ─── Loading ─────────────────────────────────────────────────────────────────
  // A failed read comes BEFORE the wait: these queries default to undefined, and a plan built
  // on a base that was never read is a number with nothing behind it.
  if (resolveSurfaceState({ loading: isLoadingSettings || isLoadingAssets || isLoadingCashflow, failed: settingsError || assetsError || cashflowError }) === 'failed') {
    return (
      <ErrorNotice
        className="max-w-[920px]"
        // Reread in place: a page reload would drop what was typed and not saved.
        onRetry={() => {
            if (settingsError) void rereadSettings();
            if (assetsError) void rereadAssets();
            if (recentExpensesError) void rereadRecent();
            if (olderExpensesError) void rereadOlder();
        }}
        notice={describeReadFailure({
          canRetry: true,
          consequence: 'Patrimonio, ipotesi e cashflow non sono stati letti: senza di essi la data non è calcolabile.',
          untouched: 'Le ipotesi salvate non sono state toccate.',
        })}
      />
    );
  }

  if (isLoadingSettings || isLoadingAssets || isLoadingCashflow) {
    return <TileGridSkeleton cells={SKELETON_CELLS} />;
  }

  // ─── Shared pieces ───────────────────────────────────────────────────────────
  const parametri = (
    <FireParametri
      open={parametriOpen}
      onOpenChange={setParametriOpen}
      description={describeParametri({
        swr: previewWithdrawalRate,
        includesResidence: includePrimaryResidence,
        lockActive: respectPensionLockIn,
        inpsRetirementAge: previewInpsRetirementAge,
        ritaUnlockAge,
        scenarios,
      })}
      form={form}
      onFormChange={onFormChange}
      hasUnsavedChanges={hasUnsavedChanges}
      isSaving={settingsMutation.isPending}
      isDemo={isDemo}
      onSave={handleSaveSettings}
      onReset={() => setForm(settingsForm(settings))}
      ritaPreview={describeRitaPreview({
        ritaUnlockAge,
        unlockCalendarYear: userAge !== undefined && ritaUnlockAge > userAge ? currentYear + (ritaUnlockAge - userAge) : null,
        alreadyUnlockable: userAge !== undefined && ritaUnlockAge <= userAge,
      })}
      scenarios={scenarios}
      onScenariosChange={setScenarios}
      onSaveScenarios={() => scenarioSaveMutation.mutate(scenarios)}
      onResetScenarios={handleResetScenarios}
      isSavingScenarios={scenarioSaveMutation.isPending}
    />
  );

  const dettaglio = (
    <FireDettaglio
      loading={isLoadingHistory}
      description={describeDettaglio({
        runwayYears: displayedRunwaySummary.currentYearsOfExpenses,
        runwayDelta: displayedRunwaySummary.totalDeltaVs12Months,
      })}
      runwayData={displayedRunwayData}
      runwaySummary={displayedRunwaySummary}
      runwayReading={describeRunway({
        years: displayedRunwaySummary.currentYearsOfExpenses,
        liquidYears: displayedRunwaySummary.currentLiquidYearsOfExpenses,
        delta: displayedRunwaySummary.totalDeltaVs12Months,
        targetYears: displayedRunwaySummary.targetYearsOfExpenses,
        // «07/2026» is the snapshot's own label; the sentence needs «luglio 2026».
        monthLabel: displayedRunwaySummary.currentMonthLabel ? prepareRunwaySummaryLabel(displayedRunwaySummary.currentMonthLabel).toLowerCase() : null,
        pointCount: displayedRunwayData.length,
      })}
      chartData={chartData}
      simulationCount={FAN_SIMULATION_COUNT}
    />
  );

  // ─── Nothing recorded: the grid stays, every tile keeps its question ──────────
  // The Absence-Has-Three-Names Rule: the eyebrow must stay visible precisely when the tile
  // cannot answer, and the ONE action belongs to the tile that owns the missing thing (the
  // Traguardo). Reddito passivo still answers when a net worth exists and only the expenses are
  // missing — the allowance is the SWR of the net worth, and needs no expenses.
  if (!displayedFireMetrics || !target || !base || !passiveIncome) {
    const empty = describeEmptyTiles(currentNetWorth > 0 ? 'no-expenses' : 'no-net-worth');
    const action = (
      <Link href={empty.action.href} className={EMPTY_ACTION_CLASS}>
        {empty.action.label}
      </Link>
    );
    // The same rows as the full tab, closed and saying «non ancora calcolabile»: the Traguardo
    // keeps the action in sight, the scope line names the lock whatever the number.
    return (
      <div className="space-y-4">
        {/* The stage: the verdict over the grid; on a tablet in landscape the answer on the left
            (verdict and THE tile) and the index on the right (lib/utils/tabletComposition.ts). */}
        <div className={STAGE_WRAPPER_CLASS}>
        <div ref={stageRef} className={STAGE_CLASS}>
        <div data-stage="verdict" className={cn('pt-1', VERDICT_CELL_CLASS)}>
          <PageVerdict verdict={verdict} ariaLabel="Verdetto sul FIRE" scope={lockScope && <FireLockScope text={lockScope} />} restCollapse={sections.collapse(VERDICT_REST_SECTION)} />
        </div>
        <div className={COMPACT_GRID_WRAPPER_CLASS}>
        <div className={COMPACT_GRID_CLASS}>
          <div data-stage="lead" className={TRAGUARDO_CELL}>
            <Tile eyebrow="Traguardo" ariaLabel="Traguardo FIRE">
              <EmptyState className="mt-2" message={empty.traguardo} action={action} />
            </Tile>
          </div>
          <div className={INDEX_CLASS}>
          <PageRest sections={sections} className={REST_CELL_CLASS} />
          <div className={cn(BASE_CELL, tablet.cellClass(FIRE_SECTION_IDS.base))}>
            <Tile eyebrow="Base di calcolo" ariaLabel="Base di calcolo del FIRE" collapse={sections.collapse(FIRE_SECTION_IDS.base)} asideWhenClosed={FIRE_ROW_NOT_COMPUTABLE}>
              <EmptyState className="mt-2" message={empty.base} />
            </Tile>
          </div>
          <div className={cn(REDDITO_CELL, tablet.cellClass(FIRE_SECTION_IDS.reddito))}>
            {empty.passiveIncome === null && passiveIncome ? (
              <RedditoPassivoTile
                collapse={sections.collapse(FIRE_SECTION_IDS.reddito)}
                asideWhenClosed={FIRE_CLOSED_ASIDES[FIRE_SECTION_IDS.reddito]}
                reading={describePassiveIncome(passiveIncome)}
                income={passiveIncome}
              />
            ) : (
              <Tile eyebrow="Reddito passivo" ariaLabel="Reddito passivo sostenibile" collapse={sections.collapse(FIRE_SECTION_IDS.reddito)} asideWhenClosed={FIRE_ROW_NOT_COMPUTABLE}>
                <EmptyState className="mt-2" message={empty.passiveIncome ?? empty.traguardo} />
              </Tile>
            )}
          </div>
          <div className={cn(SCENARI_CELL, tablet.cellClass(FIRE_SECTION_IDS.scenari))}>
            <Tile eyebrow="Scenari" ariaLabel="Scenari di mercato" collapse={sections.collapse(FIRE_SECTION_IDS.scenari)} asideWhenClosed={FIRE_ROW_NOT_COMPUTABLE}>
              <EmptyState className="mt-2" message={empty.scenarios} />
            </Tile>
          </div>
          </div>
        </div>
        </div>
        </div>
        </div>
        {parametri}
        {dettaglio}
      </div>
    );
  }

  // ─── The chart in the Traguardo, in the selected view ────────────────────────
  const fanAvailable = fanInputs !== null;
  const chart = !projection ? (
    <p className="flex h-full items-center justify-center px-4 text-center text-[13px] text-muted-foreground">
      Nessun dato per la proiezione: servono spese registrate nel Cashflow e un patrimonio FIRE positivo.
    </p>
  ) : view === 'scenari' || !fanAvailable ? (
    <LazyFIREProjectionChart
      fallback={<PlotPlaceholder />}
      yearlyData={projection.yearlyData}
      bearYearsToFIRE={projection.bearYearsToFIRE}
      baseYearsToFIRE={projection.baseYearsToFIRE}
      bullYearsToFIRE={projection.bullYearsToFIRE}
      height="100%"
      marginLeft={0}
      pensionUnlockCalendarYear={pensionBridge ? currentYear + pensionUnlockYears : null}
    />
  ) : view === 'distribuzione' ? (
    fireYearDistribution ? (
      <FireYearDistributionView
        distribution={fireYearDistribution}
        reading={describeFireYearDistribution(fireYearDistribution)}
        lever={tailLever ? describeTailLever(tailLever, currentYear) : null}
        survival={retirementSurvival ? describeRetirementSurvival(retirementSurvival, honestSummary) : null}
      />
    ) : null
  ) : fanResult && fanVerdict ? (
    <LazyFireFanChart fallback={<PlotPlaceholder />} result={fanResult} startCalendarYear={currentYear} verdict={fanVerdict} height="100%" />
  ) : null;

  // ─── Render ──────────────────────────────────────────────────────────────────
  return (
    <div className="space-y-4">
      {/* The stage: the verdict over the grid; on a tablet in landscape the answer on the left
          (verdict and THE tile) and the index on the right (lib/utils/tabletComposition.ts). */}
      <div className={STAGE_WRAPPER_CLASS}>
      <div ref={stageRef} className={STAGE_CLASS}>
      <div data-stage="verdict" className={cn('pt-1', VERDICT_CELL_CLASS)}>
        <PageVerdict
          verdict={closedVerdict}
          ariaLabel="Verdetto sul FIRE"
          strip={<VerdictStrip figures={strip} onOpen={handleStripOpen} eyebrows={sections.eyebrows} />}
          scope={lockScope && <FireLockScope text={lockScope} />}
          restCollapse={sections.collapse(VERDICT_REST_SECTION)}
        />
      </div>

      {/* Tablet: Traguardo on two columns, the closed rows two by two at 768, an open row on the
          whole grid row; in landscape the rows in the index beside the verdict and Traguardo. */}
      <div className={COMPACT_GRID_WRAPPER_CLASS}>
      <div className={COMPACT_GRID_CLASS}>
        <div data-stage="lead" className={TRAGUARDO_CELL}>
          <TraguardoTile
            reading={describeTarget(target)}
            target={target}
            caption={describeTargetCaption(target, displayedFireMetrics.annualExpenses, previewWithdrawalRate)}
            view={view}
            onViewChange={setView}
            fanAvailable={fanAvailable && projection !== null}
            chart={chart}
            footer={
              projection
                ? describeTargetFooter({
                    view: fanAvailable ? view : 'scenari',
                    fan: fanVerdict,
                    distribution: fireYearDistribution,
                    fanAvailable,
                    lock,
                    simulationCount: FAN_SIMULATION_COUNT,
                    allocationLabel,
                    lastProjectedYear: projection.yearlyData[projection.yearlyData.length - 1]?.calendarYear ?? null,
                    honest: honestSummary,
                  })
                : null
            }
            method={view === 'distribuzione' && fireYearDistribution ? describeFireDistributionMethod(fireYearDistribution.binWidthYears, honestSummary) : null}
          />
        </div>

        {/* What each closed row answers in the landscape index (2026-10-16): the same base, allowance
            and scenario rows the tiles print. */}
        <RowAnswers value={describeFireClosedAnswers({ base, passiveIncome, scenarioRows, horizonYears: PROJECTION_HORIZON_YEARS })}>
        <div className={INDEX_CLASS}>
        <PageRest sections={sections} className={REST_CELL_CLASS} />

        <div className={cn(BASE_CELL, tablet.cellClass(FIRE_SECTION_IDS.base))}>
          <BaseDiCalcoloTile
            collapse={sections.collapse(FIRE_SECTION_IDS.base)}
            asideWhenClosed={FIRE_CLOSED_ASIDES[FIRE_SECTION_IDS.base]}
            reading={describeBase(base)}
            aside={describeBaseAside(base)}
            base={base}
            lock={lock}
            lockCaption={describeLock(lock)}
            onLockChange={(active) => lockMutation.mutate(active)}
            // Each save rewrites the whole document from the cache: a second one in flight would undo the first.
            lockDisabled={isDemo || lockMutation.isPending || settingsMutation.isPending || scenarioSaveMutation.isPending}
            lockDisabledReason={isDemo ? 'non modificabile in demo' : null}
            footer={describeBaseFooter(includePrimaryResidence)}
            currentYear={currentYear}
          />
        </div>

        <div className={cn(REDDITO_CELL, tablet.cellClass(FIRE_SECTION_IDS.reddito))}>
          <RedditoPassivoTile
            collapse={sections.collapse(FIRE_SECTION_IDS.reddito)}
            asideWhenClosed={FIRE_CLOSED_ASIDES[FIRE_SECTION_IDS.reddito]}
            reading={describePassiveIncome(passiveIncome)}
            income={passiveIncome}
          />
        </div>

        <div className={cn(SCENARI_CELL, tablet.cellClass(FIRE_SECTION_IDS.scenari))}>
          {projection ? (
            <ScenariTile
              collapse={sections.collapse(FIRE_SECTION_IDS.scenari)}
              asideWhenClosed={FIRE_CLOSED_ASIDES[FIRE_SECTION_IDS.scenari]}
              reading={describeScenarios(scenarioRows)}
              rows={scenarioRows}
              horizonYears={PROJECTION_HORIZON_YEARS}
              footer={describeScenariosFooter()}
            />
          ) : (
            // A projection needs expenses and a positive net worth, which the branch above already
            // guarantees; this is the belt to those braces, and it says so instead of an empty cell.
            <Tile eyebrow="Scenari" ariaLabel="Scenari di mercato" collapse={sections.collapse(FIRE_SECTION_IDS.scenari)} asideWhenClosed={FIRE_ROW_NOT_COMPUTABLE}>
              <EmptyState className="mt-2" message={describeEmptyTiles('no-expenses').scenarios} />
            </Tile>
          )}
        </div>
        </div>
        </RowAnswers>
      </div>
      </div>
      </div>
      </div>

      {parametri}
      {dettaglio}
    </div>
  );
}
