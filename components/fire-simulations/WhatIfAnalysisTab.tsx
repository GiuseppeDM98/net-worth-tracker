'use client';

/**
 * FIRE › WHAT IF — a verdict over tiles (2026-08-25)
 *
 * The tab answers «cosa cambia se…?» before it shows a number: a rule-generated verdict
 * (`buildWhatIfVerdict` in lib/utils/whatIfNarrative.ts) takes its headline and its tone from the
 * delta in years («Il FIRE slitta di 1 anno.») and names, with their bounds, what the event does
 * to the capital, the FIRE number, the year, the passive income and the Coast plan, over a
 * 12-column grid of tiles that each answer one question with a reading line above their figures.
 *
 *   Desktop (12 col): Evento(4) | Prima e dopo(5) | Delta(3)
 *                     Sensibilità(12)
 *   Below desktop:    ONE sequence, the DOM above (The First-Screen Rule, The Input Tile Rule,
 *                     since 2026-10-15): the verdict's title → the first sentence (the event
 *                     and its clauses; behind «Il perché» past 160 characters) → the strip of two figures (the hit today, the hit at the
 *                     FIRE year) → the lock as the scope line with the bridge on → «Il perché»
 *                     (the Coast, the bridge note) → Evento open → «Il resto della pagina» → Prima
 *                     e dopo, Delta, Sensibilità as closed rows (`useMobileSections` with `tab:
 *                     'whatif'`, doc/guide/fire-what-if.md § Composizione mobile).
 *
 * The Evento comes first at every width since 2026-10-15 (the left cell at 1440, until then the
 * third tile moved first by `order-1` on a phone): on this tab the event IS the question, the
 * verdict is about what is typed there. The page has NO period axis — an event is applied today
 * (year 0) — and the one control that moves the verdict, the event form, is a tile of the grid,
 * not a disclosure. The Sensibilità matrix runs on the plan of TODAY, off the event, and says so
 * in its aside.
 *
 * Data flow:
 * 1. settings + assets + annual cashflow queries (shared React Query keys with the other FIRE
 *    tabs, so the cache is reused — no extra fetching), keyed by `ownerId`;
 * 2. a `WhatIfBaseline` assembled with useMemo — the pension bridge included, so the «prima» side
 *    agrees with the Calcolatore's year when the lock is on;
 * 3. the active event + its inputs build a `WhatIfScenario`; `calculateWhatIfImpact` re-runs the
 *    pure FIRE/Coast functions on baseline vs adjusted and diffs them.
 *
 * This file is the ORCHESTRATOR and computes nothing: the numbers come from
 * lib/utils/whatIfSummary.ts over the impact the service returns, the words from
 * lib/utils/whatIfNarrative.ts. The income-source selection and its sum stay here (UI-only): the
 * pure layer is category-agnostic. Scenario inputs are ephemeral local state — exploration, not
 * persisted settings.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useAssets } from '@/lib/hooks/useAssets';
import { useExpensesInRange } from '@/lib/hooks/useExpenses';
import { fireWindows } from '@/lib/utils/expenseWindows';
import { useSettings } from '@/lib/hooks/useSettings';
import { useActiveAccount } from '@/contexts/ActiveAccountContext';
import { calculateAssetValue, calculateFIRENetWorth, calculateIlliquidFIRENetWorth, calculateLiquidFIRENetWorth, filterFireEligibleAssets } from '@/lib/services/assetService';
import { lockedFundIds, resolvePensionLockState, resolveRitaUnlockAge } from '@/lib/utils/pensionUnlock';
import { resolvePortfolioTaxProfile, resolveWithdrawalTax } from '@/lib/utils/withdrawalTax';
import {
  calculateFIRESensitivityMatrix,
  computeAnnualCashflowData,
  getDefaultScenarios,
  normalizeCoastFirePensions,
  normalizeCoastFireTaxBrackets,
  type FireHonestInputs,
  type IncomeSourceCategory,
  type PensionCapitalInflowToday,
} from '@/lib/services/fireService';
import { calculateWhatIfImpact, WHAT_IF_HORIZON_YEARS } from '@/lib/services/whatIfService';
import { getItalyYear } from '@/lib/utils/dateHelpers';
import { summarizeLock } from '@/lib/utils/fireSummary';
import { describeFireLockScope } from '@/lib/utils/fireNarrative';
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
import {
  buildWhatIfComparisonSeries,
  decomposeJobLossHit,
  selectWhatIfStrip,
  summarizeDivergence,
  summarizeSensitivity,
  summarizeWhatIf,
  summarizeWhatIfEvent,
  WHAT_IF_SECTION_IDS,
} from '@/lib/utils/whatIfSummary';
import {
  buildDeltaRows,
  WHAT_IF_CLOSED_ASIDES,
  buildWhatIfVerdict,
  describeBeforeAfter,
  describeBeforeAfterAside,
  describeBeforeAfterFooter,
  describeDelta,
  describeDeltaFooter,
  describeEvent,
  describeEventFooter,
  describeSensitivity,
  describeWhatIfClosedAnswers,
  SENSITIVITY_ASIDE,
  SENSITIVITY_FOOTER,
} from '@/lib/utils/whatIfNarrative';
import type { WhatIfBaseline, WhatIfEventType, WhatIfScenario } from '@/types/whatIf';
import { WHAT_IF_TAB_SKELETON_CELLS } from './tabSkeletons';
import { cn } from '@/lib/utils';
import { PageVerdict } from '@/components/ui/page-verdict';
import { composeClosedVerdict } from '@/lib/utils/closedVerdict';
import { VerdictStrip } from '@/components/ui/verdict-strip';
import { PageRest } from '@/components/ui/page-rest';
import { TILE_CELL_CLASS, TILE_ROW_CELL_CLASS } from '@/components/ui/tile';
import { RowAnswers } from '@/components/ui/row-answers';
import { TileGridSkeleton } from '@/components/ui/tile-grid-skeleton';
import { FireLockScope } from './FireLockScope';
import { ErrorNotice } from '@/components/ui/error-notice';
import { describeReadFailure, resolveSurfaceState } from '@/lib/utils/statesNarrative';
import { categoryLeafKeys, collectLeafKeys, selectedIncomeShare, sumSelectedIncome } from '@/components/fire-simulations/whatif/incomeSelection';
import { WhatIfProjectionChart } from '@/components/fire-simulations/whatif/WhatIfProjectionChart';
import { PrimaDopoTile } from '@/components/fire-simulations/whatif/tiles/PrimaDopoTile';
import { DeltaTile } from '@/components/fire-simulations/whatif/tiles/DeltaTile';
import { EventoTile, type WhatIfEventForm } from '@/components/fire-simulations/whatif/tiles/EventoTile';
import { SensibilitaTile } from '@/components/fire-simulations/whatif/tiles/SensibilitaTile';

/** The grid's geometry, for the skeleton: the same spans as the tiles below — shared with the page's lazy-tab wait. */
const SKELETON_CELLS = WHAT_IF_TAB_SKELETON_CELLS;

/** The rows below `desktop:`, in the DOM's order: every tile but Evento, THE tile (The Input Tile Rule). No row carries `failed`. */
const WHAT_IF_SECTIONS: readonly SectionSpec[] = [
  { id: WHAT_IF_SECTION_IDS.primaDopo, eyebrow: 'Prima e dopo' },
  { id: WHAT_IF_SECTION_IDS.delta, eyebrow: 'Delta' },
  { id: WHAT_IF_SECTION_IDS.sensibilita, eyebrow: 'Sensibilità' },
];

/** Without a base the tab renders the verdict alone: the controller knows no row (since 2026-10-16, as Monte Carlo and Obiettivi do). */
const NO_SECTIONS: readonly SectionSpec[] = [];

const EMPTY_FORM: WhatIfEventForm = {
  monthsWithoutIncome: '6',
  purchaseAmount: '',
  isPrimaryResidence: false,
  savingsDelta: '',
  expensesDelta: '',
  windfallAmount: '',
};

function parseAmount(value: string): number {
  const parsed = Number.parseFloat(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

export function WhatIfAnalysisTab() {
  const { ownerId } = useActiveAccount();

  // ─── Queries ─────────────────────────────────────────────────────────────────
  // Settings and assets from the keys every page shares (2026-09-29).
  const { data: settings, isPending: isLoadingSettings, isError: settingsError, refetch: rereadSettings } = useSettings(ownerId);
  const { data: assets, isPending: isLoadingAssets, isError: assetsError, refetch: rereadAssets } = useAssets(ownerId);

  // The Calcolatore's cashflow figures, computed in memory from the SAME key — the FIRE page's
  // recent expenses window (January of last year → this December, `fireWindows`) — so the two tabs
  // read one figure. A failed read is the key's `isError`: the notice below.
  const readAt = useMemo(() => new Date(), []);
  const recentWindow = useMemo(() => fireWindows(readAt, null).recent, [readAt]);
  const { data: recentExpenses, isPending: isLoadingCashflow, isError: cashflowError, refetch: rereadCashflow } = useExpensesInRange(ownerId, recentWindow);
  const cashflowData = useMemo(() => (recentExpenses ? computeAnnualCashflowData(recentExpenses, readAt) : undefined), [recentExpenses, readAt]);

  // ─── Scenario state (ephemeral) ──────────────────────────────────────────────
  const [eventType, setEventType] = useState<WhatIfEventType>('jobLoss');
  const [form, setForm] = useState<WhatIfEventForm>(EMPTY_FORM);
  const onFormChange = useCallback((patch: Partial<WhatIfEventForm>) => setForm((prev) => ({ ...prev, ...patch })), []);
  // Selected income-source leaves (`categoryId::subCategoryId`) that disappear on job loss.
  const [selectedIncomeLeaves, setSelectedIncomeLeaves] = useState<Set<string>>(new Set());
  const didInitIncomeSelection = useRef(false);
  // The Sensibilità reference expenses — a local override, empty = the actual expenses.
  const [sensitivityBaselineInput, setSensitivityBaselineInput] = useState('');

  // ─── Baseline assembly ───────────────────────────────────────────────────────
  const includePrimaryResidence = settings?.includePrimaryResidenceInFIRE ?? false;

  // The FIRE lock-in toggle governs the whole page — the What If baseline inherits it. Locked
  // pension capital leaves the perturbable net worth and re-enters BOTH walks: the FIRE one as
  // the Calcolatore's bridge (compartment merged at the unlock year, bridge FIRE number until
  // then) and the Coast one as a capital inflow at its unlock year.
  const respectPensionLockIn = settings?.respectPensionLockInFire ?? false;
  const pensionLockState = useMemo(() => {
    if (!respectPensionLockIn || !assets) return null;
    return resolvePensionLockState(
      assets,
      {
        userAge: settings?.userAge,
        pensionInpsRetirementAge: settings?.pensionInpsRetirementAge,
        pensionRitaLongUnemployment: settings?.pensionRitaLongUnemployment,
      },
      new Date(),
      calculateAssetValue,
    );
  }, [respectPensionLockIn, assets, settings?.userAge, settings?.pensionInpsRetirementAge, settings?.pensionRitaLongUnemployment]);
  const pensionLockedValue = pensionLockState?.totalLockedToday ?? 0;
  const pensionInflowsToday = useMemo<PensionCapitalInflowToday[]>(
    () => (pensionLockState?.inflows ?? []).map((inflow) => ({ yearsFromNow: inflow.yearsFromNow, amountToday: inflow.amount })),
    [pensionLockState],
  );
  // Multi-fund unlocks aggregate on the LATEST year, as the Calcolatore does (doc/guide/fire.md § FIRE, What If and Goals).
  const pensionUnlockYears = pensionLockState && pensionLockState.inflows.length > 0 ? Math.max(...pensionLockState.inflows.map((inflow) => inflow.yearsFromNow)) : 0;
  const pensionBridge = useMemo(
    () => (pensionLockedValue > 0 && pensionUnlockYears > 0 ? { valueToday: pensionLockedValue, yearsToUnlock: pensionUnlockYears } : null),
    [pensionLockedValue, pensionUnlockYears],
  );

  const netWorth = assets ? calculateFIRENetWorth(assets, includePrimaryResidence) - pensionLockedValue : 0;
  const liquidNetWorth = assets ? calculateLiquidFIRENetWorth(assets, includePrimaryResidence) : 0;

  // The honest inputs of the Calcolatore (2026-09-24), built the same way: the tax profile of
  // the FIRE-eligible assets minus the locked funds, the state pensions dated by the saved age.
  const now = useMemo(() => new Date(), []);
  const taxProfile = useMemo(() => {
    if (!assets) return null;
    const lockedIds = lockedFundIds(pensionLockState);
    return resolvePortfolioTaxProfile(
      filterFireEligibleAssets(assets, includePrimaryResidence).filter((asset) => !lockedIds.has(asset.id)),
      calculateAssetValue,
    );
  }, [assets, includePrimaryResidence, pensionLockState]);
  const honest = useMemo<FireHonestInputs>(
    () => ({
      userAge: settings?.userAge,
      pensions: normalizeCoastFirePensions(settings?.coastFirePensions),
      taxBrackets: normalizeCoastFireTaxBrackets(settings?.coastFireTaxBrackets),
      withdrawalTax: resolveWithdrawalTax(netWorth, taxProfile),
      now,
    }),
    [settings?.userAge, settings?.coastFirePensions, settings?.coastFireTaxBrackets, netWorth, taxProfile, now],
  );
  const illiquidNetWorth = assets ? Math.max(0, calculateIlliquidFIRENetWorth(assets, includePrimaryResidence) - pensionLockedValue) : 0;
  const withdrawalRate = settings?.withdrawalRate ?? 4;
  const annualExpenses = cashflowData?.annualExpensesFromCashflow ?? 0;
  const annualSavings = cashflowData?.annualSavings ?? 0;
  const scenarios = useMemo(() => settings?.fireProjectionScenarios ?? getDefaultScenarios(), [settings?.fireProjectionScenarios]);

  // ─── Income sources for the job-loss picker (UI-only) ────────────────────────
  const incomeSources = useMemo(() => cashflowData?.incomeSources ?? [], [cashflowData]);
  const hasIncomeSources = incomeSources.length > 0;
  const laborIncomeCategoryIds = settings?.laborIncomeCategoryIds;

  // Default selection: the categories flagged as labor income in Settings; if none match the
  // available sources, fall back to every source (the original "all household income" behaviour).
  const defaultIncomeLeaves = useMemo(() => {
    const laborSet = new Set(laborIncomeCategoryIds ?? []);
    const laborLeaves = incomeSources.filter((category) => laborSet.has(category.categoryId)).flatMap(categoryLeafKeys);
    return new Set(laborLeaves.length > 0 ? laborLeaves : collectLeafKeys(incomeSources));
  }, [incomeSources, laborIncomeCategoryIds]);

  // Seed the selection once, after the data has loaded, without clobbering later user edits.
  // Deferred so the effect body itself sets no state (react-hooks/set-state-in-effect).
  useEffect(() => {
    // Not on a failed read: «no income source» seeded once would stay after «Riprova».
    if (didInitIncomeSelection.current || isLoadingSettings || isLoadingCashflow || settingsError || cashflowError) return;
    const timer = setTimeout(() => {
      didInitIncomeSelection.current = true;
      setSelectedIncomeLeaves(defaultIncomeLeaves);
    }, 0);
    return () => clearTimeout(timer);
  }, [isLoadingSettings, isLoadingCashflow, settingsError, cashflowError, defaultIncomeLeaves]);

  const selectedAnnualIncome = useMemo(() => sumSelectedIncome(incomeSources, selectedIncomeLeaves), [incomeSources, selectedIncomeLeaves]);

  const toggleIncomeLeaf = useCallback((key: string) => {
    setSelectedIncomeLeaves((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }, []);
  const toggleIncomeCategory = useCallback((category: IncomeSourceCategory) => {
    const keys = categoryLeafKeys(category);
    setSelectedIncomeLeaves((prev) => {
      const next = new Set(prev);
      const allSelected = keys.every((key) => next.has(key));
      // All selected → clear the category; otherwise select it fully.
      keys.forEach((key) => (allSelected ? next.delete(key) : next.add(key)));
      return next;
    });
  }, []);
  const selectAllIncome = useCallback(() => setSelectedIncomeLeaves(new Set(collectLeafKeys(incomeSources))), [incomeSources]);
  const selectNoIncome = useCallback(() => setSelectedIncomeLeaves(new Set()), []);

  // ─── The baseline and the scenario ───────────────────────────────────────────
  const currentAge = settings?.userAge ?? null;
  const retirementAge = settings?.coastFireRetirementAge ?? 60;
  const coastCustomExpenses = settings?.coastFireCustomExpenses;

  const baseline = useMemo<WhatIfBaseline>(() => {
    const coastExpenses = coastCustomExpenses && coastCustomExpenses > 0 ? coastCustomExpenses : annualExpenses;
    return {
      netWorth,
      liquidNetWorth,
      illiquidNetWorth,
      annualExpenses,
      annualSavings,
      withdrawalRate,
      scenarios,
      pensionBridge,
      honest,
      coast:
        currentAge !== null
          ? {
              currentAge,
              retirementAge,
              annualExpenses: coastExpenses,
              realReturnRate: scenarios.base.growthRate - scenarios.base.inflationRate,
              inflationRate: scenarios.base.inflationRate,
              pensions: normalizeCoastFirePensions(settings?.coastFirePensions),
              taxBrackets: normalizeCoastFireTaxBrackets(settings?.coastFireTaxBrackets),
              capitalInflowsToday: pensionInflowsToday,
            }
          : null,
    };
    // settings sub-fields are captured explicitly; the whole settings object is stable per query.
  }, [
    netWorth,
    liquidNetWorth,
    illiquidNetWorth,
    annualExpenses,
    annualSavings,
    withdrawalRate,
    scenarios,
    pensionBridge,
    honest,
    currentAge,
    retirementAge,
    coastCustomExpenses,
    pensionInflowsToday,
    settings?.coastFirePensions,
    settings?.coastFireTaxBrackets,
  ]);

  const scenario = useMemo<WhatIfScenario>(() => {
    switch (eventType) {
      case 'jobLoss':
        return {
          eventType,
          monthsWithoutIncome: parseAmount(form.monthsWithoutIncome),
          // Only constrain the lost income when we actually have categorised sources to select.
          lostAnnualIncome: hasIncomeSources ? selectedAnnualIncome : undefined,
        };
      case 'majorPurchase':
        return { eventType, lumpSumAmount: parseAmount(form.purchaseAmount), isPrimaryResidence: form.isPrimaryResidence };
      case 'cashflowChange':
        return { eventType, annualSavingsDelta: parseAmount(form.savingsDelta), annualExpensesDelta: parseAmount(form.expensesDelta) };
      case 'windfall':
        return { eventType, lumpSumAmount: parseAmount(form.windfallAmount) };
    }
  }, [eventType, form, hasIncomeSources, selectedAnnualIncome]);

  const hasBaseline = netWorth > 0 && annualExpenses > 0 && withdrawalRate > 0;

  // ─── The numbers (pure layer over the service) ───────────────────────────────
  const currentYear = getItalyYear();
  const impact = useMemo(() => (hasBaseline ? calculateWhatIfImpact(baseline, scenario) : null), [hasBaseline, baseline, scenario]);
  const lostIncomeShare = useMemo(
    () => (hasIncomeSources ? selectedIncomeShare(incomeSources, selectedIncomeLeaves) : undefined),
    [hasIncomeSources, incomeSources, selectedIncomeLeaves],
  );
  const event = useMemo(
    () => (impact ? summarizeWhatIfEvent(scenario, baseline, impact.adjusted, lostIncomeShare) : null),
    [impact, scenario, baseline, lostIncomeShare],
  );
  const summary = useMemo(() => (impact ? summarizeWhatIf(impact, baseline, currentYear, WHAT_IF_HORIZON_YEARS) : null), [impact, baseline, currentYear]);
  const series = useMemo(() => (impact ? buildWhatIfComparisonSeries(impact.projections.before, impact.projections.after) : []), [impact]);
  const divergence = useMemo(() => (summary ? summarizeDivergence(series, summary.timeline) : null), [series, summary]);
  const jobLossHit = useMemo(
    () => (event && event.kind === 'jobLoss' && !event.isEmpty ? decomposeJobLossHit({ annualSavings, annualExpenses, lostAnnualIncome: event.lostAnnualIncome, months: event.months }) : null),
    [event, annualSavings, annualExpenses],
  );

  const ritaUnlockAge = resolveRitaUnlockAge({ pensionInpsRetirementAge: settings?.pensionInpsRetirementAge, pensionRitaLongUnemployment: settings?.pensionRitaLongUnemployment });
  const lock = useMemo(() => summarizeLock(pensionLockState, { currentYear, ritaUnlockAge }), [pensionLockState, currentYear, ritaUnlockAge]);

  // The Sensibilità runs on the plan of TODAY (the baseline), centred on the actual or the
  // typed reference expenses — never on the event. Since 2026-10-16 it walks the verdict's model
  // (horizon, locked fund, pensions, tax), so its base cell is the verdict's year.
  const parsedSensitivityBaseline = Number.parseFloat(sensitivityBaselineInput);
  const sensitivityExpenses = Number.isFinite(parsedSensitivityBaseline) && parsedSensitivityBaseline > 0 ? parsedSensitivityBaseline : annualExpenses;
  const sensitivityMatrix = useMemo(() => {
    if (netWorth <= 0 || sensitivityExpenses <= 0 || withdrawalRate <= 0) return null;
    return calculateFIRESensitivityMatrix(netWorth, sensitivityExpenses, annualSavings, withdrawalRate, scenarios, WHAT_IF_HORIZON_YEARS, pensionBridge ?? undefined, honest);
  }, [netWorth, sensitivityExpenses, annualSavings, withdrawalRate, scenarios, pensionBridge, honest]);
  const sensitivityReading = useMemo(() => (sensitivityMatrix ? summarizeSensitivity(sensitivityMatrix) : null), [sensitivityMatrix]);

  // ─── The words (pure layer) ───────────────────────────────────────────────────
  const verdict = useMemo(() => buildWhatIfVerdict({ hasBaseline, event, summary }), [hasBaseline, event, summary]);
  // What each closed row answers in the landscape index (2026-10-16): the Delta's progress row and
  // the matrix's −10% cell, read from the same summary and the same matrix the tiles print.
  const rowAnswers = useMemo(
    () => describeWhatIfClosedAnswers({ event, summary, sensitivity: sensitivityReading }),
    [event, summary, sensitivityReading],
  );

  // ─── The phone composition (2026-10-15) ──────────────────────────────────────
  // The rows and «Il perché» from the controller (one memory per tab, the rows'); the strip from the event's
  // hit today and at the FIRE year; the lock as the scope line only with the bridge on and below
  // `desktop:` — the bridge note in the paragraph says it at 1440.
  const whatIfSections = hasBaseline && impact && event && summary ? WHAT_IF_SECTIONS : NO_SECTIONS;
  const sections = useMobileSections({ route: 'fire-simulations', tab: 'whatif', sections: whatIfSections });
  // At 768 the same rows on two columns; on a tablet in landscape the index beside the verdict and
  // THE tile (lib/utils/tabletComposition.ts). The specs ARE the DOM's rows.
  const stageRef = useTabletStage();
  const tablet = useTabletComposition({ sections, order: whatIfSections.map((section) => section.id) });
  const { reveal: handleStripOpen } = sections;
  const strip = event && summary ? selectWhatIfStrip({ event, summary, divergence }) : [];
  const closedVerdict = composeClosedVerdict(verdict, strip);
  const lockScope = sections.compact && summary?.isBridge ? describeFireLockScope(lock) : null;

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
            if (cashflowError) void rereadCashflow();
        }}
        notice={describeReadFailure({
          canRetry: true,
          consequence: 'Patrimonio, ipotesi e cashflow non sono stati letti: senza la base non c’è uno scenario da confrontare.',
          untouched: 'Le ipotesi salvate non sono state toccate.',
        })}
      />
    );
  }

  if (isLoadingSettings || isLoadingAssets || isLoadingCashflow) {
    return <TileGridSkeleton cells={SKELETON_CELLS} />;
  }

  // ─── Empty state: the verdict says what is missing ───────────────────────────
  if (!hasBaseline || !impact || !event || !summary) {
    return (
      <div className="space-y-4">
        <div className="pt-1">
          <PageVerdict verdict={verdict} ariaLabel="Verdetto sul What If" />
        </div>
      </div>
    );
  }

  const targetsDiffer = Math.abs(summary.fireNumber.delta) >= 0.5;
  const lastProjectedYear = series.length > 0 ? series[series.length - 1].calendarYear : null;
  const eventFooterInput = { kind: eventType, referenceYear: cashflowData?.referenceYear ?? null, isAnnualized: cashflowData?.isAnnualized ?? false };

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
          ariaLabel="Verdetto sul What If"
          strip={<VerdictStrip figures={strip} onOpen={handleStripOpen} eyebrows={sections.eyebrows} />}
          scope={lockScope && <FireLockScope text={lockScope} />}
          restCollapse={sections.collapse(VERDICT_REST_SECTION)}
        />
      </div>

      {/* ONE sequence, Evento first at every width (The First-Screen Rule, The Input Tile Rule).
          Tablet: Evento on two columns, the closed rows two by two at 768, an open row on the whole
          grid row; in landscape the rows in the index beside the verdict and Evento. */}
      <div className={COMPACT_GRID_WRAPPER_CLASS}>
      <div className={COMPACT_GRID_CLASS}>
        <div data-stage="lead" className={cn(TILE_CELL_CLASS, LEAD_CELL_CLASS, 'desktop:col-span-4')}>
          <EventoTile
            reading={describeEvent(event)}
            event={event}
            eventType={eventType}
            onEventTypeChange={setEventType}
            form={form}
            onFormChange={onFormChange}
            incomeSelection={
              hasIncomeSources
                ? {
                    sources: incomeSources,
                    selected: selectedIncomeLeaves,
                    onToggleLeaf: toggleIncomeLeaf,
                    onToggleCategory: toggleIncomeCategory,
                    onSelectAll: selectAllIncome,
                    onSelectNone: selectNoIncome,
                  }
                : null
            }
            jobLossHit={jobLossHit}
            annualSavings={annualSavings}
            annualExpenses={annualExpenses}
            footer={describeEventFooter(eventFooterInput)}
          />
        </div>

        <RowAnswers value={rowAnswers}>
        <div className={INDEX_CLASS}>
        <PageRest sections={sections} className={REST_CELL_CLASS} />

        <div className={cn(TILE_ROW_CELL_CLASS, tablet.cellClass(WHAT_IF_SECTION_IDS.primaDopo), 'desktop:col-span-5')}>
          <PrimaDopoTile
            collapse={sections.collapse(WHAT_IF_SECTION_IDS.primaDopo)}
            asideWhenClosed={WHAT_IF_CLOSED_ASIDES[WHAT_IF_SECTION_IDS.primaDopo]}
            reading={describeBeforeAfter(summary, divergence)}
            aside={describeBeforeAfterAside(scenarios.base)}
            chart={
              <WhatIfProjectionChart
                series={series}
                calendarBefore={summary.timeline.reachedBefore ? null : summary.timeline.calendarBefore}
                calendarAfter={summary.timeline.reachedAfter ? null : summary.timeline.calendarAfter}
                targetsDiffer={targetsDiffer}
                height="100%"
                pensionUnlockCalendarYear={summary.isBridge ? lock.unlockCalendarYear : null}
              />
            }
            targetsDiffer={targetsDiffer}
            footer={describeBeforeAfterFooter({ isBridge: summary.isBridge, unlockCalendarYear: lock.unlockCalendarYear, lastProjectedYear })}
          />
        </div>

        <div className={cn(TILE_ROW_CELL_CLASS, tablet.cellClass(WHAT_IF_SECTION_IDS.delta), 'desktop:col-span-3')}>
          <DeltaTile
            collapse={sections.collapse(WHAT_IF_SECTION_IDS.delta)}
            asideWhenClosed={WHAT_IF_CLOSED_ASIDES[WHAT_IF_SECTION_IDS.delta]}
            reading={describeDelta(summary)}
            rows={buildDeltaRows(summary)}
            coastRetirementAge={summary.coast?.retirementAge ?? null}
            footer={describeDeltaFooter(summary.coast !== null)}
          />
        </div>

        <div className={cn(TILE_ROW_CELL_CLASS, tablet.cellClass(WHAT_IF_SECTION_IDS.sensibilita), 'desktop:col-span-12')}>
          <SensibilitaTile
            collapse={sections.collapse(WHAT_IF_SECTION_IDS.sensibilita)}
            asideWhenClosed={WHAT_IF_CLOSED_ASIDES[WHAT_IF_SECTION_IDS.sensibilita]}
            reading={sensitivityReading ? describeSensitivity(sensitivityReading, WHAT_IF_HORIZON_YEARS) : [{ text: 'Servono un patrimonio FIRE e spese annue maggiori di zero.' }]}
            aside={SENSITIVITY_ASIDE}
            baselineInput={sensitivityBaselineInput}
            onBaselineInputChange={setSensitivityBaselineInput}
            actualAnnualExpenses={annualExpenses}
            matrix={sensitivityMatrix}
            footer={SENSITIVITY_FOOTER}
          />
        </div>
        </div>
        </RowAnswers>
      </div>
      </div>
      </div>
      </div>
    </div>
  );
}
