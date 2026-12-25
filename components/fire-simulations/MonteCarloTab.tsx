'use client';

/**
 * FIRE › MONTE CARLO — a verdict over tiles (2026-08-26)
 *
 * The tab answers «quanto è probabile?» before it shows a number: a rule-generated verdict
 * (`buildMonteCarloVerdict` in lib/utils/monteCarloNarrative.ts) reads the base scenario's run —
 * the share of simulations in which the capital holds to the horizon, the median final value,
 * the year the worst tenth runs out, the bear and bull probabilities, the pension bridge — over a
 * 12-column grid of tiles that each answer one question with a reading line above their figures.
 *
 *   Desktop (12 col): Probabilità(5) | Distribuzione(4) | Scenari a confronto(3)
 *                     Parametri(12)
 *   Below desktop:    ONE sequence, the DOM above (DESIGN.md → The First-Screen Rule,
 *                     since 2026-10-15): the verdict's title → the first sentence
 *                     (the base run; behind «Il perché» past 160 characters) →
 *                     the strip of two figures («Mediana», «Orso») → the lock as the scope line
 *                     → «Il perché» (the bear and the bull, the bridge) → Probabilità open,
 *                     its fan at 120px → «Il resto della pagina» → Distribuzione, Scenari,
 *                     Parametri as closed rows (`useMobileSections` with `tab: 'montecarlo'`,
 *                     doc/guide/fire-monte-carlo.md § Composizione mobile) → Dettaglio. Without a
 *                     run Parametri is the one tile, open, and there is no strip and no rest.
 *
 * ONE run = the three scenarios (Orso · Base · Toro) with the plan's shared inputs; the verdict,
 * Probabilità and Distribuzione read Base, the Scenari tile reads all three. The old
 * «Simulazione singola | Confronto scenari» toggle is gone with the mode it switched: the single
 * form's market parameters ARE the Base scenario's. The run is automatic once the auto-filled
 * plan settles (the Ventaglio's precedent; again when it is reseeded untouched) and explicit afterwards: while the typed inputs differ
 * from the ones the shown results were run with, the Parametri footer says so and the figures
 * stay the last run's — never a silent re-run on every keystroke of a 30.000-path simulation.
 *
 * The page has NO period axis — a plan is simulated today — and its one input, the plan, is a
 * tile of the grid (The Input Tile Rule) in the desktop's last position: the plan is auto-filled
 * from the portfolio, so the page is answered before anything is typed.
 *
 * This file is the ORCHESTRATOR and computes nothing: the numbers come from
 * lib/utils/monteCarloSummary.ts over the results the service returns, the words from
 * lib/utils/monteCarloNarrative.ts. The form is ephemeral local state (strings, so a field can
 * hold «22.» while typing); only the scenarios persist, in the settings document.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { queryKeys } from '@/lib/query/queryKeys';
import { useAssets } from '@/lib/hooks/useAssets';
import { settingsQueryOptions, useSettings } from '@/lib/hooks/useSettings';
import { toast } from 'sonner';
import { useAuth } from '@/contexts/AuthContext';
import { useActiveAccount } from '@/contexts/ActiveAccountContext';
import { useDemoMode } from '@/lib/hooks/useDemoMode';
import { calculateAssetValue, calculateFIRENetWorth, calculateLiquidFIRENetWorth, filterFireEligibleAssets } from '@/lib/services/assetService';
import { leavesHomeOut, resolveFireMarketMix } from '@/lib/services/fireMarketMix';
import { getDefaultTargets, setSettings } from '@/lib/services/assetAllocationService';
import { buildParamsFromScenario, getDefaultMarketParameters, getDefaultMonteCarloScenarios, runMonteCarloSimulation, type AnnualInflow } from '@/lib/services/monteCarloService';
import { calculateCoastFireNetRealAnnualPension, normalizeCoastFirePensions, normalizeCoastFireTaxBrackets } from '@/lib/services/fireService';
import { resolvePortfolioTaxProfile, resolveWithdrawalTax } from '@/lib/utils/withdrawalTax';
import { lockedFundIds, resolvePensionLockState, resolveRitaUnlockAge } from '@/lib/utils/pensionUnlock';
import { DEFAULT_MONTE_CARLO_SIMULATIONS } from '@/lib/utils/monteCarloParams';
import { getItalyYear } from '@/lib/utils/dateHelpers';
import { summarizeLock } from '@/lib/utils/fireSummary';
import { describeFireLockScope } from '@/lib/utils/fireNarrative';
import { useMobileSections, type SectionSpec } from '@/lib/hooks/useMobileSections';
import { useTabletComposition, useTabletStage } from '@/lib/hooks/useTabletComposition';
import {
  COMPACT_GRID_CLASS,
  COMPACT_GRID_WRAPPER_CLASS,
  INDEX_CLASS,
  PLAIN_GRID_CLASS,
  leadCellClass,
  REST_CELL_CLASS,
  STAGE_CLASS,
  STAGE_WRAPPER_CLASS,
  VERDICT_CELL_CLASS,
} from '@/lib/utils/tabletComposition';
import { VERDICT_REST_SECTION } from '@/lib/utils/mobileSections';
import {
  buildOverlaySeries,
  buildPercentileRows,
  formatInputAmount,
  isFireCapitalOf,
  reseedForm,
  type FireCapitalReading,
  haveRunInputsChanged,
  MONTE_CARLO_SECTION_IDS,
  parseItalianNumber,
  selectMonteCarloStrip,
  summarizeMonteCarloPlan,
  summarizeMonteCarloRun,
  summarizeScenarios,
  type MonteCarloRunInputs,
  type ScenarioResults,
} from '@/lib/utils/monteCarloSummary';
import {
  buildMonteCarloVerdict,
  describeMonteCarloClosedAnswers,
  describeParametriClosedAside,
  MONTE_CARLO_CLOSED_ASIDES,
  describeDistribuzione,
  describeDistribuzioneAside,
  describeDistribuzioneFooter,
  describeEsaurimento,
  describeEsaurimentoFooter,
  type DistributionView,
  describeParametri,
  describeParametriFooter,
  describePercentili,
  describeProbabilita,
  describeProbabilitaAside,
  describeProbabilitaFooter,
  describeScenari,
  describeScenarioNote,
  describeTraiettorie,
  DETTAGLIO_DESCRIPTION,
  PARAMETRI_ASIDE,
  SCENARI_ASIDE,
  SCENARI_FOOTER,
  scenarioLabel,
} from '@/lib/utils/monteCarloNarrative';
import type { MonteCarloCapitalInflow, MonteCarloParams, MonteCarloScenarios } from '@/types/assets';
import { MONTE_CARLO_TAB_SKELETON_CELLS } from './tabSkeletons';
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
import { MonteCarloFanChart } from '@/components/monte-carlo/MonteCarloFanChart';
import { MonteCarloDettaglio } from '@/components/monte-carlo/MonteCarloDettaglio';
import { ProbabilitaTile } from '@/components/monte-carlo/tiles/ProbabilitaTile';
import { DistribuzioneTile } from '@/components/monte-carlo/tiles/DistribuzioneTile';
import { ScenariConfrontoTile } from '@/components/monte-carlo/tiles/ScenariConfrontoTile';
import { ParametriTile, type MonteCarloForm } from '@/components/monte-carlo/tiles/ParametriTile';

/** The grid's geometry, for the skeleton: the same spans as the tiles below — shared with the page's lazy-tab wait. */
const SKELETON_CELLS = MONTE_CARLO_TAB_SKELETON_CELLS;

const DEFAULT_RETIREMENT_YEARS = 30;
const DEFAULT_SIMULATIONS = DEFAULT_MONTE_CARLO_SIMULATIONS;
const DEFAULT_WITHDRAWAL = 30000;

/** The rows below `desktop:`, in the DOM's order: every tile but Probabilità, THE tile, which never closes. No row carries `failed`. */
const MONTE_CARLO_SECTIONS: readonly SectionSpec[] = [
  { id: MONTE_CARLO_SECTION_IDS.distribuzione, eyebrow: 'Distribuzione' },
  { id: MONTE_CARLO_SECTION_IDS.scenari, eyebrow: 'Scenari a confronto' },
  { id: MONTE_CARLO_SECTION_IDS.parametri, eyebrow: 'Parametri' },
];
/** Without a run Parametri is the one tile and not a row: the controller sees no row at all. */
const NO_SECTIONS: readonly SectionSpec[] = [];

/** A run keeps the inputs it was made with, so the page can tell a stale form from a fresh one. */
interface MonteCarloRunState {
  results: ScenarioResults;
  inputs: MonteCarloRunInputs;
}

function parseIntField(value: string, fallback: number): number {
  const parsed = Number.parseInt(value, 10);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function parseFloatField(value: string): number {
  const parsed = Number.parseFloat(value.replace(',', '.'));
  return Number.isFinite(parsed) ? parsed : 0;
}

/** The four shares of the form: they sum to 100, so a new seed moves them together. */
const ALLOCATION_FORM_KEYS = ['equityPercentage', 'bondsPercentage', 'realEstatePercentage', 'commoditiesPercentage'] as const;

export function MonteCarloTab() {
  const { user } = useAuth();
  const { ownerId } = useActiveAccount();
  const queryClient = useQueryClient();
  const isDemo = useDemoMode();

  // ─── Queries (the keys every page shares, 2026-09-29) ───────────────────────────
  const { data: assets, isPending: isLoadingAssets, isError: assetsError, refetch: rereadAssets } = useAssets(ownerId);
  const { data: settings, isPending: isLoadingSettings, isError: settingsError, refetch: rereadSettings } = useSettings(ownerId);

  // ─── The pension lock (governs the whole FIRE page) ──────────────────────────
  // With the lock on, the locked funds leave the starting portfolio and re-enter the simulation
  // as capital inflows at their unlock year, at TODAY's value (doc/guide/fire.md § FIRE, What If and Goals).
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
  const pensionInflows = useMemo<MonteCarloCapitalInflow[]>(
    () => (pensionLockState?.inflows ?? []).map((inflow) => ({ year: inflow.yearsFromNow, amount: inflow.amount })),
    [pensionLockState],
  );

  // The FIRE capital of the other tabs (2026-12-24; until then the whole net worth, the home included): the
  // home and its mortgage are out unless the Calcolatore's setting keeps them in.
  const includePrimaryResidence = settings?.includePrimaryResidenceInFIRE ?? false;
  const eligibleAssets = useMemo(() => (assets ? filterFireEligibleAssets(assets, includePrimaryResidence) : []), [assets, includePrimaryResidence]);
  const excludesHome = !!assets && leavesHomeOut(assets, includePrimaryResidence);
  const liquidNetWorth = assets ? calculateLiquidFIRENetWorth(assets, includePrimaryResidence) : 0;
  const totalNetWorth = assets ? Math.max(0, calculateFIRENetWorth(assets, includePrimaryResidence) - pensionLockedValue) : 0;

  // What makes the plan honest (2026-09-24): the state pensions saved in Coast FIRE, dated by the
  // saved age and netted through the IRPEF brackets, taken off the withdrawal from their start;
  // and the tax on withdrawals, from the portfolio's cost basis — the capital the plan starts
  // from (the FIRE-eligible assets minus the locked funds), its gain share carried onto whatever amount is typed.
  const now = useMemo(() => new Date(), []);
  const taxProfile = useMemo(() => {
    if (!assets) return null;
    const lockedIds = lockedFundIds(pensionLockState);
    return resolvePortfolioTaxProfile(eligibleAssets.filter((asset) => !lockedIds.has(asset.id)), calculateAssetValue);
  }, [assets, eligibleAssets, pensionLockState]);

  const currentYear = getItalyYear();
  const currentAge = settings?.userAge ?? null;
  const ctx = useMemo(() => ({ startCalendarYear: currentYear, currentAge }), [currentYear, currentAge]);
  const ritaUnlockAge = resolveRitaUnlockAge({ pensionInpsRetirementAge: settings?.pensionInpsRetirementAge, pensionRitaLongUnemployment: settings?.pensionRitaLongUnemployment });
  const lock = useMemo(() => summarizeLock(pensionLockState, { currentYear, ritaUnlockAge }), [pensionLockState, currentYear, ritaUnlockAge]);

  // ─── The form (ephemeral) and the scenarios (persisted) ─────────────────────
  const [form, setForm] = useState<MonteCarloForm | null>(null);
  const onFormChange = useCallback((patch: Partial<MonteCarloForm>) => setForm((prev) => (prev ? { ...prev, ...patch } : prev)), []);
  const [scenarios, setScenarios] = useState<MonteCarloScenarios>(getDefaultMonteCarloScenarios());

  // The state pensions, net through the IRPEF brackets and deflated with the base scenario's
  // inflation (the same figure Coast FIRE prints), dated by the saved age: without an age there
  // is nothing to date, and the Parametri tile says so.
  const savedPensions = settings?.coastFirePensions;
  const savedTaxBrackets = settings?.coastFireTaxBrackets;
  const userAge = settings?.userAge;
  const baseInflationRate = scenarios.base.inflationRate;
  const statePensionInflows = useMemo<AnnualInflow[]>(() => {
    if (userAge === undefined || !Number.isFinite(userAge)) return [];
    const brackets = normalizeCoastFireTaxBrackets(savedTaxBrackets);
    return normalizeCoastFirePensions(savedPensions).map((pension) => {
      const breakdown = calculateCoastFireNetRealAnnualPension(pension, userAge, baseInflationRate, brackets, now);
      return { fromYear: Math.max(0, Math.ceil(breakdown.yearsUntilStart)), annualNetToday: breakdown.netAnnualRealAtStart };
    });
  }, [userAge, savedPensions, savedTaxBrackets, baseInflationRate, now]);

  // Seed the form from the portfolio once the data has loaded, and again when what the capital was read under moves —
  // the home in or out, which funds are locked (a save confirmed late, a reread, another device): kept on the old
  // reading, a fund would count twice, in the capital and at its unlock, or not at all. A price reread does not
  // reseed, and what the reader typed stays — the starting capital net of
  // the locked funds, the planned expenses, the allocation normalized onto the four MC classes
  // (`resolveFireMarketMix`, shared with the Ventaglio: the home out with the setting; a locked fund out).
  // Deferred so the effect body itself sets no state (react-hooks/set-state-in-effect).
  const didSeedRef = useRef(false);
  const didAutoRunRef = useRef(false);
  const lockedFunds = [...lockedFundIds(pensionLockState)].sort().join();
  const [seed, setSeed] = useState<(FireCapitalReading & { form: MonteCarloForm; scenarios: MonteCarloScenarios }) | null>(null);
  useEffect(() => {
    // A failed settings read is not «nothing saved»: seeded on it, the saved plan would never be taken after «Riprova».
    if (isLoadingAssets || isLoadingSettings || settingsError || !assets) return;
    const readingMoved = seed !== null && (seed.includesHome !== includePrimaryResidence || seed.lockedFunds !== lockedFunds);
    if (didSeedRef.current && !readingMoved) return;
    const timer = setTimeout(() => {
      didSeedRef.current = true;
      const allocation = resolveFireMarketMix(assets, includePrimaryResidence, lockedFundIds(pensionLockState)) ?? {
        equityPercentage: 60,
        bondsPercentage: 40,
        realEstatePercentage: 0,
        commoditiesPercentage: 0,
      };
      const seeded: MonteCarloForm = {
        initialPortfolio: formatInputAmount(totalNetWorth),
        retirementYears: String(DEFAULT_RETIREMENT_YEARS),
        annualWithdrawal: String(settings?.plannedAnnualExpenses || DEFAULT_WITHDRAWAL),
        numberOfSimulations: String(DEFAULT_SIMULATIONS),
        equityPercentage: String(allocation.equityPercentage),
        bondsPercentage: String(allocation.bondsPercentage),
        realEstatePercentage: String(allocation.realEstatePercentage),
        commoditiesPercentage: String(allocation.commoditiesPercentage),
      };
      if (seed && form) {
        const next = reseedForm(form, seed.form, seeded, ALLOCATION_FORM_KEYS);
        // A plan nobody has touched, scenarios included, answers by itself as at the first opening; a touched one waits for «Esegui».
        if (next.untouched && scenarios === seed.scenarios) didAutoRunRef.current = false;
        setForm(next.form);
      } else {
        setForm(seeded);
        if (settings?.monteCarloScenarios) setScenarios(settings.monteCarloScenarios);
      }
      setSeed({
        capital: Math.round(totalNetWorth),
        includesHome: includePrimaryResidence,
        lockedFunds,
        form: seeded,
        scenarios: seed?.scenarios ?? settings?.monteCarloScenarios ?? scenarios,
      });
    }, 0);
    return () => clearTimeout(timer);
  }, [isLoadingAssets, isLoadingSettings, settingsError, assets, settings, totalNetWorth, includePrimaryResidence, pensionLockState, lockedFunds, seed, form, scenarios]);

  // ─── The params the run reads (numbers from the strings) ─────────────────────
  const params = useMemo<MonteCarloParams | null>(() => {
    if (!form) return null;
    const market = getDefaultMarketParameters();
    const initialPortfolio = Math.round(parseItalianNumber(form.initialPortfolio) ?? 0);
    return {
      portfolioSource: 'total',
      initialPortfolio,
      retirementYears: parseIntField(form.retirementYears, DEFAULT_RETIREMENT_YEARS),
      equityPercentage: parseFloatField(form.equityPercentage),
      bondsPercentage: parseFloatField(form.bondsPercentage),
      realEstatePercentage: parseFloatField(form.realEstatePercentage),
      commoditiesPercentage: parseFloatField(form.commoditiesPercentage),
      annualWithdrawal: Math.round(parseFloatField(form.annualWithdrawal)),
      withdrawalAdjustment: 'inflation',
      // The market fields of the shared params are overridden per scenario by
      // `buildParamsFromScenario`; the defaults here are never what a run reads.
      ...market,
      numberOfSimulations: Math.min(50000, Math.max(1000, parseIntField(form.numberOfSimulations, DEFAULT_SIMULATIONS))),
      capitalInflows: pensionInflows.length > 0 ? pensionInflows : undefined,
      annualInflows: statePensionInflows.length > 0 ? statePensionInflows : undefined,
      // The typed capital keeps the portfolio's gain share: basis = capital × basis ÷ value of the instruments.
      withdrawalTax: resolveWithdrawalTax(initialPortfolio, taxProfile),
    };
  }, [form, pensionInflows, statePensionInflows, taxProfile]);

  const allocationSum = params ? params.equityPercentage + params.bondsPercentage + params.realEstatePercentage + params.commoditiesPercentage : 0;
  const runnable = !!params && params.initialPortfolio > 0 && params.annualWithdrawal > 0;
  const canRun = runnable && Math.abs(allocationSum - 100) <= 0.01 && !!params && params.retirementYears >= 1 && params.retirementYears <= 60;

  const currentInputs = useMemo<MonteCarloRunInputs | null>(() => (params ? { params, scenarios, inflows: pensionInflows } : null), [params, scenarios, pensionInflows]);

  // ─── The run: the three scenarios in one go ──────────────────────────────────
  const [lastRun, setLastRun] = useState<MonteCarloRunState | null>(null);
  const [isRunning, setIsRunning] = useState(false);
  // The Distribuzione tile's view (final values | the year the money runs out): the tile's scope.
  const [distributionView, setDistributionView] = useState<DistributionView>('finali');

  const runScenarios = useCallback((inputs: MonteCarloRunInputs) => {
    setIsRunning(true);
    // Monte Carlo is CPU-bound and blocks the main thread: the delay lets the browser paint the
    // running state before the computation starts.
    window.setTimeout(() => {
      try {
        const results: ScenarioResults = {
          bear: runMonteCarloSimulation(buildParamsFromScenario(inputs.params, inputs.scenarios.bear)),
          base: runMonteCarloSimulation(buildParamsFromScenario(inputs.params, inputs.scenarios.base)),
          bull: runMonteCarloSimulation(buildParamsFromScenario(inputs.params, inputs.scenarios.bull)),
        };
        setLastRun({ results, inputs });
      } catch (error) {
        console.error('Error running the Monte Carlo scenarios:', error);
        toast.error('Errore durante la simulazione');
      }
      // After the try/catch, not in a `finally`: the React Compiler cannot lower try/finally.
      setIsRunning(false);
    }, 60);
  }, []);

  // Auto-run once, when the seeded plan can run — the page opens answered, like the Ventaglio.
  useEffect(() => {
    if (didAutoRunRef.current || !currentInputs || !canRun) return;
    didAutoRunRef.current = true;
    const timer = setTimeout(() => runScenarios(currentInputs), 0);
    return () => clearTimeout(timer);
  }, [currentInputs, canRun, runScenarios]);

  const handleRun = useCallback(() => {
    if (currentInputs && canRun) runScenarios(currentInputs);
  }, [currentInputs, canRun, runScenarios]);

  // ─── Scenario persistence ────────────────────────────────────────────────────
  const saveMutation = useMutation({
    // The scenarios travel as the variable: the form stays editable while the save is in flight.
    mutationFn: (saved: typeof scenarios) => {
      if (!user || !ownerId) throw new Error('User not authenticated');
      return setSettings(ownerId, { ...settings, targets: settings?.targets || getDefaultTargets(), monteCarloScenarios: saved });
    },
    onSuccess: (_result, saved) => {
      toast.success('Parametri degli scenari salvati');
      // Written into the cache too: an account left and opened again seeds the form from it, before the read below.
      queryClient.setQueryData(settingsQueryOptions(ownerId || '').queryKey, (current) => (current ? { ...current, monteCarloScenarios: saved } : current));
      queryClient.invalidateQueries({ queryKey: queryKeys.settings.all(ownerId || '') });
    },
    onError: () => toast.error('Errore nel salvataggio dei parametri'),
  });

  // ─── The numbers (pure layer over the results) ───────────────────────────────
  const runParams = lastRun?.inputs.params ?? null;
  const run = useMemo(() => (lastRun && runParams ? summarizeMonteCarloRun(lastRun.results.base, runParams, ctx) : null), [lastRun, runParams, ctx]);
  const comparison = useMemo(() => (lastRun && runParams ? summarizeScenarios(lastRun.results, runParams, ctx) : null), [lastRun, runParams, ctx]);
  const overlay = useMemo(() => (lastRun ? buildOverlaySeries(lastRun.results, ctx.startCalendarYear) : []), [lastRun, ctx.startCalendarYear]);
  const percentileRows = useMemo(() => (lastRun ? buildPercentileRows(lastRun.results.base.percentiles, ctx.startCalendarYear) : []), [lastRun, ctx.startCalendarYear]);
  // The plan as typed (the Parametri reading) and the plan the shown results ran on (the Dettaglio).
  // What the capital leaves out is said only while it IS the FIRE capital: an amount typed by hand, or «Liquido», is not «il patrimonio senza…».
  // The seeded one still is after a price moves the total under it, as long as the home and the locked funds have not.
  const isFireCapital = isFireCapitalOf(params?.initialPortfolio, seed, { capital: Math.round(totalNetWorth), includesHome: includePrimaryResidence, lockedFunds });
  const typedPlan = useMemo(
    () => (params ? summarizeMonteCarloPlan(params, pensionInflows, isFireCapital ? pensionLockedValue : 0, ctx, isFireCapital && excludesHome) : null),
    [params, pensionInflows, isFireCapital, pensionLockedValue, ctx, excludesHome],
  );
  const runPlan = useMemo(() => (runParams && lastRun ? summarizeMonteCarloPlan(runParams, lastRun.inputs.inflows, pensionLockedValue, ctx, excludesHome) : null), [runParams, lastRun, pensionLockedValue, ctx, excludesHome]);
  const stale = !!lastRun && !!currentInputs && haveRunInputsChanged(lastRun.inputs, currentInputs);

  // ─── The words (pure layer) ───────────────────────────────────────────────────
  const verdict = useMemo(() => buildMonteCarloVerdict({ runnable, run, scenarios: comparison, lock }), [runnable, run, comparison, lock]);
  // What each closed row answers in the landscape index (2026-10-16): the run's 90th percentile, the
  // bull's rate and the plan's withdrawal — the same run, comparison and plan the tiles print.
  const rowAnswers = useMemo(() => describeMonteCarloClosedAnswers({ run, comparison, plan: typedPlan, stale }), [run, comparison, typedPlan, stale]);

  // ─── The phone composition (2026-10-15) ──────────────────────────────────────
  // The rows exist only with a run shown (Parametri alone is open); the strip is the SHOWN run's
  // until «Esegui» (The Stale-Run Rule: a stale form moves the Parametri aside, not the cells).
  const sections = useMobileSections({ route: 'fire-simulations', tab: 'montecarlo', sections: run ? MONTE_CARLO_SECTIONS : NO_SECTIONS });
  // At 768 the rows on two columns, on a tablet in landscape the index beside the verdict and THE
  // tile (lib/utils/tabletComposition.ts): the ones the run renders, in DOM order (Scenari a
  // confronto only with a comparison). Without a run the grid of before, Parametri alone, and no
  // stage: there is no THE tile to set on the left.
  const stageRef = useTabletStage();
  const tablet = useTabletComposition({
    sections,
    order: run
      ? MONTE_CARLO_SECTIONS.filter((section) => comparison || section.id !== MONTE_CARLO_SECTION_IDS.scenari).map((section) => section.id)
      : [],
  });
  const { reveal: handleStripOpen } = sections;
  const strip = run ? selectMonteCarloStrip({ run, comparison }) : [];
  const closedVerdict = composeClosedVerdict(verdict, strip);
  const lockScope = sections.compact ? describeFireLockScope(lock) : null;

  // ─── Loading: until the seeded plan has run once ─────────────────────────────
  const awaitingFirstRun = runnable && canRun && !lastRun;
  // A failed read comes BEFORE the wait: these queries default to undefined, and a plan built
  // on a base that was never read is a number with nothing behind it.
  if (resolveSurfaceState({ loading: isLoadingAssets || isLoadingSettings, failed: assetsError || settingsError }) === 'failed') {
    return (
      <ErrorNotice
        className="max-w-[920px]"
        // Reread in place: a page reload would drop what was typed and not saved.
        onRetry={() => {
            if (assetsError) void rereadAssets();
            if (settingsError) void rereadSettings();
        }}
        notice={describeReadFailure({
          canRetry: true,
          consequence: 'Patrimonio e ipotesi non sono stati letti: la simulazione girerebbe su una base che non esiste.',
          untouched: 'Le ipotesi salvate non sono state toccate.',
        })}
      />
    );
  }

  if (isLoadingAssets || isLoadingSettings || !form || !params || !typedPlan || awaitingFirstRun) {
    return <TileGridSkeleton cells={SKELETON_CELLS} />;
  }

  const unlockOnPlot = lock.active && lock.lockedValue > 0 && lock.unlockCalendarYear !== null && run !== null && lock.unlockCalendarYear <= run.endCalendarYear ? lock.unlockCalendarYear : null;

  // ─── Render ──────────────────────────────────────────────────────────────────
  // The verdict and the grid: the stage's children, in both of its forms below.
  const stageContent = (
    <>
      <div data-stage="verdict" className={cn('pt-1', run && VERDICT_CELL_CLASS)}>
        <PageVerdict
          verdict={closedVerdict}
          ariaLabel="Verdetto sul Monte Carlo"
          strip={<VerdictStrip figures={strip} onOpen={handleStripOpen} eyebrows={sections.eyebrows} />}
          scope={lockScope && <FireLockScope text={lockScope} />}
          restCollapse={run ? sections.collapse(VERDICT_REST_SECTION) : undefined}
        />
      </div>

      {/* ONE sequence, no `order-*` (The First-Screen Rule). Tablet: Probabilità on two columns, the closed
          rows two by two at 768, an open row on the whole grid row; in landscape the rows in the
          index beside the verdict and Probabilità. */}
      <div className={run ? COMPACT_GRID_WRAPPER_CLASS : undefined}>
      <div className={run ? COMPACT_GRID_CLASS : PLAIN_GRID_CLASS}>
        {run && lastRun && (
          <div data-stage="lead" className={cn(TILE_CELL_CLASS, leadCellClass(Boolean(run)), 'desktop:col-span-5')}>
            <ProbabilitaTile
              reading={describeProbabilita(run)}
              aside={describeProbabilitaAside(run)}
              run={run}
              chart={
                <MonteCarloFanChart
                  percentiles={lastRun.results.base.percentiles}
                  startCalendarYear={ctx.startCalendarYear}
                  unlockCalendarYear={unlockOnPlot}
                  height="100%"
                  ariaLabel={`Ventaglio del piano di prelievo, scenario base: bande dei percentili 10–90 e 25–75 e mediana delle ${run.simulations.toLocaleString('it-IT')} simulazioni fino al ${run.endCalendarYear}; la linea tratteggiata in basso è il capitale esaurito.`}
                />
              }
              footer={describeProbabilitaFooter(run, lock)}
            />
          </div>
        )}

        {/* The index: «Il resto» and every row; without a run a plain `contents` box (Parametri
            stays a cell of the plain grid). */}
        <RowAnswers value={rowAnswers}>
        <div className={run ? INDEX_CLASS : 'contents'}>
        {run && <PageRest sections={sections} className={REST_CELL_CLASS} />}

        {run && (
          <div className={cn(TILE_ROW_CELL_CLASS, tablet.cellClass(MONTE_CARLO_SECTION_IDS.distribuzione), 'desktop:col-span-4')}>
            <DistribuzioneTile
              collapse={sections.collapse(MONTE_CARLO_SECTION_IDS.distribuzione)}
              asideWhenClosed={MONTE_CARLO_CLOSED_ASIDES[MONTE_CARLO_SECTION_IDS.distribuzione]}
              reading={distributionView === 'esaurimento' && run.failureCount > 0 ? describeEsaurimento(run) : describeDistribuzione(run)}
              aside={describeDistribuzioneAside(run)}
              run={run}
              view={distributionView}
              onViewChange={setDistributionView}
              footer={distributionView === 'esaurimento' && run.failureCount > 0 ? describeEsaurimentoFooter(run) : describeDistribuzioneFooter(run)}
            />
          </div>
        )}

        {comparison && (
          <div className={cn(TILE_ROW_CELL_CLASS, tablet.cellClass(MONTE_CARLO_SECTION_IDS.scenari), 'desktop:col-span-3')}>
            <ScenariConfrontoTile
              collapse={sections.collapse(MONTE_CARLO_SECTION_IDS.scenari)}
              asideWhenClosed={MONTE_CARLO_CLOSED_ASIDES[MONTE_CARLO_SECTION_IDS.scenari]}
              reading={describeScenari(comparison)}
              aside={SCENARI_ASIDE}
              rows={comparison.rows.map((row) => ({ key: row.key, label: scenarioLabel(row.key), successRate: row.successRate, note: describeScenarioNote(row) }))}
              footer={SCENARI_FOOTER}
            />
          </div>
        )}

        <div
          className={cn(run ? TILE_ROW_CELL_CLASS : TILE_CELL_CLASS, run ? tablet.cellClass(MONTE_CARLO_SECTION_IDS.parametri) : 'tablet:col-span-2', 'desktop:col-span-12')}
        >
          <ParametriTile
            collapse={run ? sections.collapse(MONTE_CARLO_SECTION_IDS.parametri) : undefined}
            asideWhenClosed={describeParametriClosedAside(stale)}
            reading={describeParametri(typedPlan)}
            aside={PARAMETRI_ASIDE}
            plan={typedPlan}
            form={form}
            onFormChange={onFormChange}
            allocationSum={allocationSum}
            totalNetWorth={totalNetWorth}
            liquidNetWorth={liquidNetWorth}
            scenarios={scenarios}
            onScenariosChange={setScenarios}
            onRun={handleRun}
            canRun={canRun}
            isRunning={isRunning}
            onSaveScenarios={() => saveMutation.mutate(scenarios)}
            onResetScenarios={() => setScenarios(getDefaultMonteCarloScenarios())}
            isSavingScenarios={saveMutation.isPending}
            isDemo={isDemo}
            footer={
              lastRun
                ? describeParametriFooter({ stale, simulations: lastRun.inputs.params.numberOfSimulations })
                : [{ text: canRun ? 'Premi Esegui simulazione per lanciare i tre scenari.' : 'Completa il piano: patrimonio e prelievo maggiori di zero, allocazione al 100%, da 1 a 60 anni.' }]
            }
            stale={stale}
          />
        </div>
        </div>
        </RowAnswers>
      </div>
      </div>
    </>
  );

  return (
    <div className="space-y-4">
      {/* The stage: the verdict over the grid; on a tablet in landscape, with a run, the answer on
          the left (verdict and Probabilità) and the index on the right (lib/utils/tabletComposition.ts).
          Without a run there is no THE tile: a plain box, unmeasured. The two forms are the same
          `div` in the same place, so React keeps the node and its subtree (the form's focus, the
          Parametri's state) when the first run lands, and the measuring ref attaches then — a ref
          on a stage mounted without THE tile would never measure it. */}
      <div className={STAGE_WRAPPER_CLASS}>
        {run ? (
          <div ref={stageRef} className={STAGE_CLASS}>{stageContent}</div>
        ) : (
          <div className="space-y-4">{stageContent}</div>
        )}
      </div>

      {lastRun && run && comparison && runPlan && (
        <MonteCarloDettaglio
          description={DETTAGLIO_DESCRIPTION}
          traiettorieReading={describeTraiettorie(comparison, runPlan)}
          overlay={overlay}
          percentiliReading={describePercentili(run)}
          percentileRows={percentileRows}
        />
      )}
    </div>
  );
}
