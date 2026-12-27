# FIRE, What If and Goals

> **When to open this guide** — you are touching the FIRE page as a whole (`components/fire-simulations/*`, `lib/services/{fireService,whatIfService,monteCarloService,goalService}.ts`, `lib/utils/{pensionUnlock,monteCarloParams,goalTrajectory,goalMath}.ts`) or its first tab, the Calcolatore (`components/fire-simulations/FireCalculatorTab.tsx`, `components/fire-simulations/tiles/*`, `lib/utils/{fireSummary,fireNarrative}.ts`). **The page-wide rules live here**, in § FIRE, What If and Goals — every citation in the repo points at that section — and the Calcolatore section follows, because the first tab shares the most with them. The other four tabs have a guide apiece, each opening with the same page-wide rules and closing with its own blind spots: `doc/guide/fire-coast.md` (Coast FIRE, `coastFireView.ts`), `doc/guide/fire-what-if.md` (What If, `whatIfSummary`/`whatIfNarrative`), `doc/guide/fire-monte-carlo.md` (Monte Carlo, `monteCarloSummary`/`monteCarloNarrative`), `doc/guide/fire-obiettivi.md` (Obiettivi, `goalsSummary`/`goalsNarrative`). In `AGENTS.md` only the stub with the essentials remains (§ FIRE, What If and Goals, which names the five files). Modules and files: § *Files* below. Fixture and E2E specs: `scripts/seedCoastFireE2E.mts`, `e2e/fire*.spec.ts` and `e2e/coast*.spec.ts` (`coast.mobile.spec.ts` and `fire.mobile.spec.ts` measure `main`'s overflow); the pension-lock emulator exercise script relies on `pensionUnlock` being override-only when there are no settings.

## Files

Moved here from `CLAUDE.md` → *Key Files* on 2026-09-19.

- **FIRE**: Calcolatore `components/fire-simulations/FireCalculatorTab.tsx` + `tiles/*` + `{FireParametri,FireDettaglio,FireDettaglioBody,FIREProjectionChart,FireFanChart,FireYearDistributionView,SettledValue}.tsx`, its plots on demand `{lazyFirePlots.tsx,firePlots.ts}`, pure `lib/utils/{fireSummary,fireNarrative,fireDistribution,yearHistogram,withdrawalTax,seededRandom}.ts`; shared `lib/services/{fireMarketMix,fireService,whatIfService,monteCarloService,goalService}.ts`, `lib/utils/{pensionUnlock,monteCarloParams,goalTrajectory,goalMath}.ts` (`pensionUnlock` = the single unlock resolution, `deriveMonteCarloAllocation`, `serializeGoalForFirestore` = the persistence allowlist); Coast `CoastFireTab.tsx` + `coast/*`, pure `lib/utils/coastFireView.ts`, `lib/hooks/useCoastFireSettingsDraft.ts`; What If `WhatIfAnalysisTab.tsx` + `whatif/*`, pure `lib/utils/{whatIfSummary,whatIfNarrative}.ts`, `types/whatIf.ts`; Monte Carlo `MonteCarloTab.tsx` + `components/monte-carlo/*` (`SCENARIO_SLOT`), pure `lib/utils/{monteCarloSummary,monteCarloNarrative}.ts`; Obiettivi `GoalBasedInvestingTab.tsx` + `components/goals/*`, pure `lib/utils/{goalsSummary,goalsNarrative}.ts`; specs `e2e/fire*.spec.ts`, `e2e/coast*.spec.ts`, fixture `scripts/seedCoastFireE2E.mts`
- **Suites to run after a change here — FIRE / Goals** (moved from `AGENTS.md` § Commands on 2026-09-30): **FIRE/Goals** `fireService`, `monteCarloService`, `monteCarloSummary`, `monteCarloNarrative`, `fireMarketMix`, `closedVerdictRegistry`, `goalService`, `goalMath`, `goalProposal`, `coastFireView`, `whatIfService`, `whatIfSummary`, `whatIfNarrative`, `fireSummary`, `fireNarrative`, `goalsSummary`, `goalsNarrative`, `mobileSections` (the five tabs' composition, since 2026-10-16 on this line), `tabletComposition` (the landscape stage; the five tabs' `describe*ClosedAnswers` live in `fireNarrative`, `coastFireView`, `whatIfNarrative`, `monteCarloNarrative`, `goalsNarrative`); **Browser** `e2e/{fire,coast}{,.mobile}.spec.ts`

## FIRE, What If and Goals

- **What If = perturbation + diff, no new projection math**: every v1 life event is a year-0 perturbation, then
  `fireService` is re-run on baseline vs adjusted and diffed. Do NOT add timed mid-projection cash events. **Keep the
  pure layer category-agnostic** — the selection of lost income sources and its sum live in the UI
  (`components/fire-simulations/whatif/incomeSelection.ts`). **The bridge rides on the baseline** (`WhatIfBaseline.pensionBridge`,
  2026-08-25): with the lock on, `calculateWhatIfImpact` reads the bridge FIRE number (`calculateFireBridgeNumber`) and passes
  the bridge to BOTH walks, so the «prima» side agrees with the Calcolatore's year; without it the walk is byte-identical.
- **Pension unlock is ONE rule in ONE place** (`lib/utils/pensionUnlock.ts`, explicit `now`): per-fund `unlockDate`
  override > RITA rule from `userAge` (INPS age − 5, or − 10 with `pensionRitaLongUnemployment`) > `null` = NOT locked
  (and the UI must say why). `pensionFire.calculatePensionLockedValue` is a thin wrapper — with no settings it is
  override-only, the behaviour the emulator exercise script relies on.
- **Coast FIRE is the same IA on a different question** — «posso smettere di versare?» — answered by the shortfall
  against `coastFireNumberToday`, with an inflow timeline that names the pension unlock and each state pension.
- **The bridge model reuses the Coast walk, never a second formula.** `buildCoastFIRERetirementNeeds` takes
  `capitalInflows` (amounts AT the inflow year) and extends its horizon to `max(bridgeYears, max inflow year)` —
  without the extension the FIRE-tab case (no state pensions → bridgeYears 0) silently drops the inflow. The
  "reduction = A/(1+r)^y" invariant holds INSIDE the pension bridge; beyond it the extra discounted years change the
  baseline too — that is the model, not a bug. Empty inflows leave the walk byte-identical.
- **`respectPensionLockInFire` governs the WHOLE FIRE page** (Calcolatore, Coast, What If via its baseline, Monte
  Carlo): each tab subtracts the locked total from its starting capital AND passes the inflows — doing only the
  subtraction reintroduces the "sottratto per sempre" bug the bridge model replaced. Monte Carlo adds inflows at
  TODAY's value (no deterministic fund growth inside a stochastic run, declared in the form's read-only row), order
  inflow → return → withdrawal. With growth = discount rate the bridge number is insensitive to the unlock year until
  the floor binds, which is why the FIRE tab aggregates multi-fund unlocks on the LATEST year.
- **Config-first collapse: decide ONCE after the form has settled.** A "collapsed if already configured" panel cannot key
  on the transient `hasUnsavedChanges` — use a `useRef` seeded-flag set when `!isLoadingSettings && !settingsError && !hasUnsavedChanges`,
  and gate the temp-sync effect on `!isLoadingSettings` (not `if (settings)`).
- **The Ventaglio engine mirrors the deterministic walk BY CONSTRUCTION** (`runAccumulationSimulation`): per year
  inflow → random return → savings (stopped once the path retires), moving target = inflated expenses ÷ WR. At zero
  volatility every path collapses float-for-float onto `calculateFIREProjection`'s base scenario — the coherence test
  pins that identity WITHOUT inflows, because the deterministic bridge grows the pension compartment while a Monte
  Carlo run injects inflows at today's value. Do not "fix" the test to include them: the divergence IS the model.
- **The mix a simulation runs on is ONE function** (`resolveFireMarketMix(assets, includePrimaryResidence, lockedIds)`,
  `lib/services/fireMarketMix.ts`, 2026-12-24), over `deriveMonteCarloAllocation` (the 4-class normalization): MonteCarloTab's
  auto-fill and the FIRE Ventaglio consume it and must never re-inline it (`__tests__/fireMarketMix.test.ts` reads both
  sources). It weighs the FIRE-eligible assets alone: until 2026-12-24 a plan without the home still drew its returns with the
  home's weight in «immobili». With the lock switch on, a LOCKED pension fund is out of the mix as of the starting capital (`lockedFundIds`; owner, 2026-12-24); the mix is
  one for the whole run, so after the unlock the fund's money moves with the rest. The home out, a rental
  property worth less than its mortgage gives a negative share of «immobili»: the simulation runs on it and the captions print only the
  shares above zero («125% azioni»). On `null` (none of the four classes) Monte Carlo seeds 60/40 and the Calcolatore draws no fan,
  and the rounding residual lands on the smallest class, even a zero-value one (pinned by tests).
- **Memoize every input feeding the fan's `useMemo`** — a `pensionLockState` (and therefore `fanInputs`) rebuilt per
  render re-runs 1000 simulations on every keystroke. The fan is armed only on first opening its view.
- **The Coast tab computes nothing**: `lib/utils/coastFireView.ts` chooses which of `fireService`'s own fields to show
  and in which words (the verdict included — see `doc/guide/fire-coast.md § FIRE › Coast FIRE — a verdict over tiles`); `CoastFireTab.tsx`
  orchestrates, `components/fire-simulations/coast/tiles/*`, `CoastIpotesi` and `CoastDettaglio` render,
  `useCoastFireSettingsDraft` owns the form. A figure that cannot be pointed at inside a `CoastFIREScenarioMetrics` does
  not belong on that tab. **The Afflussi tile is the visual explanation of the discount**, not a second model: state
  pensions come from the scenario's `pensionBreakdown`, the fund from `resolvePensionLockState`'s inflows AT TODAY'S
  VALUE — growing it there double-counts what the walk already does.
- **Goal trajectory is annuity math in a tested pure layer** (`goalTrajectory.ts`), never a `useMemo` in the card; the
  verdict compares the *projected value at the deadline* against the target with a 0.1% tolerance (none past the deadline), not contribution ≥
  requiredMonthly (float flapping). Coast FIRE's nested pension rows must be serialized without `undefined` fields.
- **The goal math the SERVER also needs lives in `lib/utils/goalMath.ts`, re-exported by `goalService.ts`** — that
  service imports `doc/getDoc/setDoc` + `db` at top level, so server code can never import it. `goalMath` imports
  `calculateAssetValue` DIRECTLY (the second sanctioned route) rather than taking an injected `valueOf`: identical
  signatures are what let the re-export be literal and leave every client call site untouched.
- **`serializeGoalForFirestore` IS the persistence allowlist for `InvestmentGoal`**, the single copy used by
  `saveGoalData` (client) and `POST /api/goals` (server). A new optional field on the type is silently dropped on save
  until it is added there. **A quota (`GoalAssetAssignment`) is a percent of the asset OR a number of its units**
  (2026-10-17: quote of an instrument, euro of an account or a property — a discriminated union, `percentage` | `units`),
  stored as typed (`serializeAssignmentForFirestore`, beside the goal's allowlist, the only other field set the document
  carries) and resolved into a fraction by `assignmentFraction` (over lib/utils/assetSlice.ts, the primitive the
  Intestatari share) before ANY formula — `calculateGoalProgress`, `rankGoalProgress`, `summarizeAssignments`,
  `getAvailablePercentage` (which takes the ASSET since then) — so the trajectory, the derived allocation and the
  Panoramica never see the form. A units quota a sale outgrew is declared («quote da riassegnare»), never rescaled.
- **The goal document is rewritten WHOLE, never patched.** So the Admin append is a transaction (the FIRE page writes
  the same doc), the goals already stored and `assignments` pass through **verbatim**, and the colour is picked INSIDE
  the transaction (`pickNextGoalColor`), or two goals created concurrently come out the same hue.
- **Only the Calcolatore is in the page's initial JavaScript** (2026-09-30): Coast FIRE, What If, Monte Carlo
  and Obiettivi are `lazyComponent`s at module level in `app/dashboard/fire-simulations/page.tsx`, one chunk each,
  preloaded once the Calcolatore's four reads are in and the page is idle (`usePreloadWhenIdle(LAZY_TABS, ready)`), so
  a tab opens at once (4–37 ms on the mirror; Monte Carlo ~420, its simulation) — only the active panel ever mounted,
  what the page saves is their CODE on the critical path: 749,9 → 653,7 KB gz. If a tab is opened before its chunk
  the panel shows that tab's OWN `TileGridSkeleton`, whose cells live
  in `components/fire-simulations/tabSkeletons.ts` — imported by the tab AND by the page — so the chunk's wait and the
  data's wait are one skeleton. A new lazy tab takes its cells there, never from its own module (a value import from
  the tab would put it back in the page's graph). **recharts is in no first load** (2026-12-26): the Calcolatore's two charts
  and the body of its «Dettaglio» are behind one `import()` target (`firePlots.ts`), asked for at mount while idle
  (`usePreloadWhenIdle(FIRE_PLOTS)`, above the first conditional return: the Traguardo draws on the first screen), over a
  `PlotPlaceholder` in the box the tile keeps — 749,4 → 636,1 KB gz, on `4g-lento` Auth 6702 → 6014 ms, the chart with
  the first figure, a frame later at most. `FireDettaglio` keeps the trigger and the history's wait, one skeleton with the code's.
  Held by `__tests__/rechartsOnDemand.test.ts` and `e2e/bundle.lazy.spec.ts`.

## FIRE › Calcolatore — a verdict over tiles (`components/fire-simulations/FireCalculatorTab.tsx`, `components/fire-simulations/tiles/*`, `lib/utils/{fireSummary,fireNarrative}.ts`)

- The tab owns three states — `view` (Scenari | Ventaglio | Distribuzione, the Traguardo tile's aside), the pension-lock switch
  (persisted on change) and the Parametri form (a preview until «Salva») — and computes nothing: numbers come from
  `fireSummary.ts` and `fireDistribution.ts` over the engines the tab already ran (`calculateFIREProjection`, `calculateFIREMetrics` +
  `calculateFireBridgeNumber`, `resolvePensionLockState`, `runAccumulationSimulation`), words from `fireNarrative.ts`.
- **The Distribuzione view is the FIRE year across the fan's paths** (2026-09-24, `lib/utils/fireDistribution.ts`,
  `components/fire-simulations/FireYearDistributionView.tsx`): `runAccumulationSimulation` already recorded each
  path's FIRE year (`fireYears`) and no screen read it. The view bins those years by calendar year (`binYears`,
  `lib/utils/yearHistogram.ts` — the ONE binning, shared with the Monte Carlo's Esaurimento; width 1/2/3/5/10 so a
  hand-written bar chart never labels forty columns), the base year's bin outlined, the paths past the horizon as one
  muted bar; three KPIs (the year by which one path in ten, half, nine in ten are FIRE — NEAREST RANK,
  `ceil(n × p) − 1`, not the fan's `floor(n × p)`: «nove percorsi su dieci entro il 2041» must be exactly true, ties
  included, and with exactly 10% never `floor` would read «never»); the reading names the median against the base
  and the «never» count as its own clause. **Not a Gaussian**: skewed right, cut by the horizon, a mass on «mai» —
  the view bins years and fits no curve. Rendered in FLOW, not in the Recharts' absolute box (`TraguardoTile` switches
  the wrapper on the view): its sentences take the height they need and can never overrun the footer; the bars are the
  one element that stretches. The footer says what the bars are, the method sits behind «Come si calcola»
  (`describeFireDistributionMethod`, the tile's `method` prop → `TileMethodNote`).
- **THE ONE RULE of the requirement is `resolveFireRequirement`** (2026-09-24, `fireService.ts`): what the free
  capital must hold at year t so that, retiring then, the expenses are covered — the state pensions taken off from
  their start, the tax on withdrawals added on what the portfolio funds, the locked fund arriving at its unlock. It is
  the Coast walk (`buildCoastFIRERetirementNeeds`) run from year t as the retirement day (`currentAge = età + t`,
  `currentDate = oggi + t`, expenses in year-t euro), with the new `portfolioNeedMultiplier` = 1/(1 − g_t·τ) on
  `max(E − P, 0)` — applied to what the portfolio funds, NEVER to the pensions, which arrive net. With nothing in it
  is expenses ÷ SWR; with the fund alone it is `calculateFireBridgeNumber`'s figure (kept, same walk). The walk
  (`calculateFIREProjection`, 8th param `honest: FireHonestInputs`) reads it per scenario per year for the reached
  test AND writes it into `*FireNumber` — so the Scenari chart's dashed line IS the target the verdict runs on, and
  **the fan's targets are those rows** (`resolveFanFireTargets(todayRequirement, projection)` →
  `AccumulationSimulationParams.fireTargets`; `buildBridgeFireTargets` lived for three hours and is gone). Until
  then the row printed expenses ÷ SWR while the test ran on the bridge figure, and the fan aimed at the number
  WITHOUT the lock under a verdict that named the bridge one: with the lock on (an invented case: unlock 2050) the
  Distribuzione read «Meno di metà dei percorsi è FIRE entro il 2055» under «FIRE nel 2040» and the lever asked
  for 50.000 € a year. Zero-volatility coherence: without pensions and tax `honest` passed or not is byte-identical
  (pinned); with the bridge the fan lands on the walk's year BEFORE the unlock (pinned); after it the two diverge by
  the compartment's growth (the walk merges the grown fund, the fan injects today's value — the documented model).
- **The state pensions are the Coast tab's, dated by the saved age** (`settings.coastFirePensions`,
  `coastFireTaxBrackets`, `userAge`): net through the IRPEF brackets and deflated with the scenario's inflation —
  `calculateCoastFireNetRealAnnualPension`, the SAME figure the Afflussi tile prints. **No age places no pension**
  and the Base di calcolo says so («non considerate: manca l'età in Coast FIRE › Ipotesi»); none saved is the row's
  «nessuna in Coast FIRE › Ipotesi: il numero le esclude» — never a silent «as if no pension». `FireTargetHonest`
  (`fireSummary.ts`) is what the tile's two rows, the caption («, meno la pensione dal 2060, tasse sui prelievi
  comprese»), `describeBase` («; nel numero anche …») and the verdict's closing clause read.
- **The tax on withdrawals is ONE rule in `lib/utils/withdrawalTax.ts`**: `resolvePortfolioTaxProfile` reads the
  FIRE-eligible assets minus the locked funds (`filterFireEligibleAssets`, the same set `currentNetWorth` sums) —
  basis = Σ quantità × PMC in euro, cash and pension funds AS basis (a fund's exit taxation is another regime,
  declared), an instrument with no EUR basis as basis too and COUNTED (`uncoveredCount`); τ is value-weighted on
  the positive gains (26% where an asset carries none); `null` when no instrument has a basis at all, and the row
  says «non stimate: nessun PMC in euro» — a gain share of 0 there would read «no tax» about a portfolio nobody
  measured. **The capital is NET of the debts, the profile is read on the instruments
  alone**, so the four tabs hand the engines `resolveWithdrawalTax(capital, profile)`: the capital carries the instruments' own share of
  basis, the same with a loan as without (owner, 2026-12-24 — until then the Calcolatore, Coast and What If read the whole basis against the
  net capital, and a loan ate the gain down to 0%). The gain share g_t = max(0, 1 − B_t/V_t) with the basis growing by every euro saved and by the fund at
  its unlock, never by the market; `withdrawGross(capital, basis, net, rate)` sells `net / (1 − g·τ)` and consumes
  the basis in proportion (average-cost logic), so a sale never moves the gain share — only the market does. Both
  engines read it: the fan's retirement ledger (`retirement: { statePensions, withdrawalTax }`) withdraws
  `max(0, E_t − P_t)` grossed up, the decumulation engine (`MonteCarloParams.annualInflows`, `withdrawalTax`) the
  plan's withdrawal net of the pensions active that year, indexed like it. What If rides the same inputs
  (`WhatIfBaseline.honest`), with the basis moved by the event: money that arrives (a windfall) is basis, money that
  leaves is sold at the portfolio's own gain share (`honestFor`). Coast takes `withdrawalTax` on the projection and
  reads the gain share on the capital grown to the target (a coaster adds no basis); its Ipotesi line says «tasse
  sui prelievi comprese (26% sulla plusvalenza)» or «non stimate».
- **The fan is SEEDED** (2026-09-24; `FAN_SEED`, `createSeededRandom` in `lib/utils/seededRandom.ts`, mulberry32): the same inputs
  give the same thousand paths at every opening, and — the reason it exists — the lever re-runs on the SAME shocks
  (common random numbers), so a difference between two runs is the difference between two plans and not noise. The
  Monte Carlo tab stays unseeded: its «Esegui» is a new draw by design. `randomNormal` takes the source as a parameter
  and guards `log(0)` (a uniform can return exactly 0).
- **The lever on the bad tail** (`solveSavingsForTail`): the extra annual saving that brings the 90th-percentile FIRE
  year within the deterministic base year, by bisection over the injected runner (`run(annualSavings)`, ~13 seeded
  re-runs, under 100 ms), rounded UP to 100 € and RE-RUN so the printed figure is one that meets the target; the cap
  is `resolveLeverCap` (three savings, or the expenses, never under 12.000 €) and past it the sentence says what the cap
  buys instead. The lucky tail is named too («il 10% più fortunato passerebbe dal 2030 al 2029»): more saving weighs on
  both tails, and the sentence must not sell the lever as free. No lever without a base year (never within 50 years)
  or with a target already cleared (year 0): nothing to aim at, clause absent (The Narrative Honesty Rule).
- **«Dal FIRE in poi» is a second ledger on the SAME returns** (2026-09-24; `retirementHorizonYears`, `retirements` in the engine):
  from the year after its FIRE year a path withdraws that year's inflated expenses instead of saving (inflow → return →
  withdrawal, the decumulation engine's order) and the ledger records the year the capital runs out; `paths` and
  `percentiles` (the fan) never change — the coherence test stays byte-identical, and one draw per path per year up to
  the retirement horizon is made whether or not a ledger still needs it. The horizon is age 90 with an age, 50 years
  from today without one (said in the sentence: no age, no «a 90 anni»), never past 70 years. `summarizeRetirementSurvival`
  reads the paths that RETIRE only (the never paths are the distribution's clause), and dates the worst tenth by nearest
  rank. No state pension and no tax, like the FIRE number itself — «Numero FIRE più onesto» is the next session.
- **Year 0 is a year** (2026-09-22): both walks test the target BEFORE stepping — `calculateFIREProjection` on the
  starting values (the bridge requirement before the unlock, the standard one after), `runAccumulationSimulation` on
  every path's starting portfolio — so a target already cleared today is `yearsToFIRE = 0`, never «tra 1 anno». Until
  then the Scenari tile printed «2027 · tra 1 anno» three times and the fan «entro il 2027: 100%» under a verdict
  that said «Sei già FIRE.». Downstream, 0 is a WORD: `ScenariTile` prints «oggi · già raggiunto», `describeScenarios`
  «Nel base il FIRE è già raggiunto; l'orso lo sposta al 2029, il toro concorda», `FanVerdict.atStart` turns the
  footer into «FIRE già raggiunto oggi, quindi in tutti i N percorsi…», and `FIREProjectionChart` draws no marker for
  it (the plot starts at year 1). `summarizeTimeline` reads no row for year 0 (`yearlyData[-1]` is the last row, not
  today). What If's `resolveYearsToFIRE` already patched this downstream; the engine now agrees with it.
- **The grid is Traguardo 5×2 | Base di calcolo 7, then Reddito passivo 4 | Scenari 3** (2026-09-22): Base took two
  rows at 3 columns and ended 190 px above its own footer, measured; at 3 columns beside Reddito the void moved into
  Reddito (173 px, measured the same day) — a tile shares a row only with tiles of its own height (AGENTS.md →
  Hierarchy). Base is the tallest, so it takes the first row alone, and its lock block sits BESIDE its rows through a
  container query (`@[560px]`: the same tile is a full card on a phone); Reddito and Scenari are within 30 px of each
  other and share the second row. The Traguardo's chart is the one element that can be any height and takes the
  slack. Below `desktop:` this grid is not drawn: the page is the composition (§ Composizione mobile — at 768 two columns,
  in landscape the stage, since 2026-10-16), and the tiles read in the DOM's order — Traguardo, Base, Reddito, Scenari — with no `order-*` (since 2026-10-15, § Composizione mobile). The FOUR
  cells are module constants (`TRAGUARDO_CELL` …) shared by the data and the empty branches, so the two can never drift.
- **«Nothing recorded» keeps the four tiles** (2026-09-22, `describeEmptyTiles`): every tile keeps its eyebrow and
  says why it cannot answer, and ONLY the Traguardo offers the action — «Aggiungi il primo asset» → Patrimonio
  without a positive net worth, «Registra le spese nel Cashflow» → Cashflow without expenses. With a net worth and no
  expenses the Reddito passivo tile still ANSWERS (the allowance is the SWR of the net worth, `passiveIncome` is
  non-null there), so it renders its figures; Base di calcolo does not, because «Spese annue 0 €» would be the second
  name of an absence. Until then this state dropped the whole grid and linked nowhere. Pinned by
  `e2e/fire.degraded.spec.ts` (the degraded account has no cashflow rows, whichever pension scenario it holds).
- **The three charts' legends are `SeriesLegend`, their targets neutral ink dashed, their accessible names hue-free**
  (2026-09-22): bear/base/bull are chart SLOTS (4 / 0 / 1, `SCENARIO_SLOT`), and on a themed palette the bear is not
  red — the aria-label used to say «Orso (rosso)» while the fixture painted it green. Recharts' `<Legend>` measured
  3,11:1 and 3,77:1 on the tile. The FIRE-year markers of the Scenari chart are ONE per distinct year
  (`buildFireYearMarkers`, «FIRE Base · Toro»): three labels on one x overlapped and clipped. Whole euros in every
  projection tooltip; the axis ticks read `850k €`, the euro after the figure (`formatCurrencyTick`, grafici.md § Recharts).
- **No confetti** (2026-09-22): the one-shot burst inherited from the old FireReachedBanner is gone with its five
  hexes and with `shouldReduceMotion` (`celebrationUtils` keeps only the once-per-milestone record for the savings
  badge). A reached target is the verdict's sentence — the product reports, it does not cheer.
- **ONE base for the number, the verdict, the chart, Coast FIRE and the PDF** (2026-12-27): `computeAnnualCashflowData`, on
  `resolveCashflowBase`. Last year when each of its twelve months was recorded; else the last recorded months, up to twelve, across
  the two years, times twelve over their count. The words are `lib/utils/cashflowBasis.ts`'s: «cashflow 2025», «cashflow di 3 mesi, annualizzato»,
  and up to three months «Stima su 2 mesi: una spesa o un'entrata una tantum pesa 6 volte.» (Base di calcolo, What If's Evento, Coast's Ipotesi, the PDF).
  - **Which months were recorded has two readings, and the HIGHER yearly spending counts**: the months with spending entered by hand, and
    those plus the ones a series had been written for by then (`createdAt` no later than the month). The rows cannot tell an owner who
    enters everything by hand from one who lives on series; the higher one never errs towards «Sei già FIRE.». A fee (`isFeeRow`) or a
    series back-dated says nothing about a month; both count in the figures of a recorded one. With no other row, they are measured alone.
  - **Last year is whole** when at least nine of its months have spending by hand and a series written in time fills the others, or when an
    account has series alone, written in time.
  - **`scaleRecordedMonths`**: closed months only, as long as there is one; an empty month is out of the count, its income with it; a month taken up
    after the 10th, at the start or after a gap, is not a whole one (January of last year, where the window opens, is when February follows).
    Without a whole month the last one counts, with the tail of the month before: as one, or by its days when they run past a month.
  - Until then an account opened in December read one month as a year's spending and said «Sei già FIRE.», one opened in October divided
    three months by twelve, Coast and the PDF read the last full year only, and the PDF's «Entrate annuali» were the running year to date.
  - Blind spots: in its first days an account reads what it has spent so far as a month; a closed month with a few rows counts as any other, so
    an account that adds its rent the month after reads low until that month closes; a year's total written as one row is scaled like a month, and
    who enters a few rows a year beside their series reads too much.
  `buildFIREData` still feeds the runway and the cashflow history. The runway's axis reaches its «Obiettivo» line whatever the years covered (owner, 2026-12-24; doc/guide/grafici.md § Recharts).
- **The page reads FOUR keys in parallel and computes the rest in memory** (2026-09-29): `useAssets`,
  `useSettings`, `useSnapshots` and the expenses — and the pure twins in `fireService.ts` do what the readers did:
  `selectExpensesBetween` is `getExpensesByDateRange` on the list (both ends included, the same instants),
  `computeAnnualCashflowData` is the retired `getAnnualCashflowData` (`getAnnualCashflow`, for the PDF, is implemented on it), `buildFIREData(snapshots, expenses, …, now)` the
  retired `getFIREData` (the window from eleven months before the first snapshot to the end of the last). Until then
  the Calcolatore chained three round trips — assets → snapshots + last year → the snapshot window — and the What If
  and Coast tabs read the same ranges on keys of their own. The history is a `useMemo`, not a query: a lock flip
  moves `currentNetWorth` and it recomputes in the same render (the `keepPreviousData` the query needed is gone with
  it). A failed read is the expenses key's `isError`: the three tabs' notice. `__tests__/fireCashflowInMemory.test.ts`
  pins the twins.
- **The expenses are TWO WINDOWS, not the collection** (2026-09-30, `fireWindows` in `lib/utils/expenseWindows.ts`;
  the rule in doc/guide/cashflow.md § Expenses by window). `recent` — January of last year to December of this one —
  is what `computeAnnualCashflowData` reads, on all three tabs (`useExpensesInRange`
  with the same key, so Coast and What If read nothing after the Calcolatore); it closes on December and not on this
  month because the history reads up to the month of the LAST snapshot, which the server stamps, and a device whose
  clock is behind would otherwise lose it. `older` — from eleven months before the first snapshot
  (`FIRE_HISTORY_LOOKBACK_MONTHS`, the constant `buildFIREData` reads too) to one millisecond before `recent` —
  exists only when the history reaches further back, is asked for once the snapshots say where it starts, and feeds
  the «Dettaglio» alone: `historyExpenses` is the two lists joined (disjoint and contiguous, no row twice), the grid
  no longer waits for the snapshots, and `FireDettaglio` takes `loading` and shows its own skeleton until the history
  is in — a wait is not the «no history» readings. A failed read of either window is the tab's notice. Until then the
  page read the whole collection, several times the rows the two windows hold. Pinned by
  `__tests__/expenseWindows.test.ts` (the number and the history on the windows against the whole list, a last
  snapshot ahead of the device's clock included).
- **The lock switch saves on change** (optimistic `setRespectPensionLockIn`, reverted on error, disabled while
  pending and in demo with the reason in visible copy) and is NOT part of `hasUnsavedChanges`; the form keeps the SWR,
  the residence, the INPS age and the RITA hypothesis behind an explicit save. The config-first collapse (`useRef`
  seeded, never keyed on the transient `hasUnsavedChanges`) is unchanged; the effects that seed it defer their
  `setState` with `setTimeout(…, 0)`.
- **The fan's verdict is pure** (`resolveFanVerdict`: the deterministic base year when it lies inside the simulated
  horizon, else the horizon and `onHorizon` says so), read by the Traguardo footer and the chart's `aria-label`;
  `FireFanChart` renders no prose. Both charts take `height="100%"` inside `relative flex-1 min-h-[240px]` with an
  `absolute inset-0` box (the EvoluzioneTile technique): a Recharts `ResponsiveContainer` with a percentage height
  needs a definite parent, and the prop type is a template literal (`number | \`${number}%\``), not `string`.
- **Every FIRE tab reads and writes with `ownerId`, never `user.uid`** (fixed 2026-08-25 on all four tabs: Calcolatore,
  Coast, What If, Monte Carlo — Obiettivi already did). The React Query keys were namespaced by `ownerId` while the
  functions took `user!.uid`, so a guest on a shared account saw their OWN (empty) FIRE data and saved settings on
  their own doc. `enabled: !!user && !!ownerId` gates every query; `ownerId!` is safe past that gate. **The Coast
  form's hook was the one WRITE that sweep missed** (`useCoastFireSettingsDraft`, until 2026-09-23): it took both ids
  and wrote under the viewer's — a hook that takes a `userId` beside an `ownerId` is the tell; it now takes `ownerId`
  alone (doc/guide/fire-coast.md).
- **`PageContainer` (1920px) on every FIRE tab** (Obiettivi joined on 2026-08-26, the last of the five; the `width` prop went on 2026-09-06). Every
  propagated tab loads as `TileGridSkeleton` with its own cells (`FireCalculatorSkeleton`, `GoalsSkeleton`,
  `WhatIfAnalysisSkeleton` and `MonteCarloSkeleton` are gone).
- **The passive income at the FIRE year is nominal and never stands alone** in the verdict: beside today's expenses
  with the inflation named («2300 € al mese di oggi, 2667 € del 2032 con l'inflazione al 2,5%»), or one figure when
  inflation is 0. A projection carries no sign colour; the only signed figure on the page is the current withdrawal
  rate over the SWR, in the Reddito passivo tile.
- **One life per account, for the five tabs** (2026-12-19): the page keys the open panel by the owner (`Fragment key={ownerId}`).
  Kept across a switch, Monte Carlo held the first account's capital and scenarios, the Calcolatore its scenarios when
  the second had none saved, and «Salva scenari» wrote them on the second. What was typed and not saved goes with the
  switch, and the Monte Carlo runs again. Pinned by `e2e/fire.spec.ts` («cambiando conto…»).
- **The form re-seeds from the SAVED values only when they change** (`lastSyncedFormRef`): the lock switch saves on
  its own and refetches the doc, and a refetch that changed nothing the form edits must not wipe a typed SWR. The
  `fireData` query keys on `currentNetWorth`, so it uses `placeholderData: keepPreviousData` — without it a lock
  flip or the residence switch dropped the whole tab to the skeleton mid-interaction. Every write restates
  `respectPensionLockInFire` from the local state, because the cached `settings` it spreads can lag a lock save.
- **A chart slot is not a text colour, here either**: the scenario labels of Parametri (and the Scenari rows) are
  muted text beside an 8px swatch in the slot. **No sign token on a projected figure.** The year-by-year table was
  dropped on request (2026-08-25): the Scenari chart and tile already carry what it listed. **A caption is a fact, so
  it takes the full muted ink** (2026-09-22): `text-muted-foreground/70` measured 2,60:1 in light on the thirteen
  captions that carry the window and the rule («124 € al mese», «fondo pensione bloccato escluso»). The muted token
  itself measures 4,38:1 on the tile in the default light theme — a `doc/guide/temi.md` debt, not this page's.
- **The Parametri form says an out-of-range value AT the field** (`aria-invalid` + `aria-describedby` on the SWR and
  the INPS age, the help line turning into the bound in `text-destructive`), and the toast on «Salva» repeats it in
  the product's term (SWR, never «Withdrawal Rate»). The Parametri trigger names the scenarios' growth in words
  («crescita orso 4%, base 7%, toro 10%»): «4/3,5 · 7/2,5» was a code. The Traguardo's chip reads «del numero FIRE»
  once the target is reached («verso FI» is a direction), and the progressbar's `aria-valuetext` says the true share
  where `aria-valuenow` is capped at 100.
- Playwright locates the tiles by `role=region` + `aria-label` («Traguardo FIRE», «Base di calcolo del FIRE», «Reddito
  passivo sostenibile», «Scenari di mercato»), the verdict by «Verdetto sul FIRE», the view switch by `role=group`
  «Vista della proiezione» (`aria-pressed` buttons), the switch by its `aria-label`, the two disclosure triggers by
  their VISIBLE text (`/^Parametri/`, `/^Dettaglio/` — no `aria-label`, so «Anteprima non salvata» is part of the
  name); the hero is `p:has-text("Numero FIRE") + span`, never «the first mono span» (the reading comes first). The
  Distribuzione's histogram is `[role="img"][aria-label*="Distribuzione dell'anno FIRE"]`, its method trigger the
  button «Come si calcola: Distribuzione dell'anno FIRE». The 390 guard opens Parametri, Dettaglio, the Ventaglio and
  the Distribuzione (the view with the most text) before measuring `main`.

## Composizione mobile

Composed on 2026-10-15 (its spec, retired on 2026-10-16, is in `git log -- doc/mobile/`; the primitives and the sample page are Hall of Fame's, doc/guide/hall-of-fame.md § Composizione mobile). The rules are DESIGN.md's (§ 5 → Small-Screen Composition: The First-Screen, Lifted-Figure, Closed-Row and Binding-Clause Rules); here is what the page and its Calcolatore do with them. **The page-wide rules of the five tabs** («One controller per tab», «The curve yields», «The lock is the scope line», «The four builders cut at their first full stop», «Taxes and pensions») each follow the item they belong to; every other item is the Calcolatore's. Coast, What If, Monte Carlo and Obiettivi each in their own guide's § Composizione mobile.

- **THE tile**: Traguardo (`fire` tab), first in the DOM at every width, open and never a row (THE tile stays outside the sections controller: DESIGN.md → The First-Screen Rule); its plot at 120px below `desktop:`.
- **The curve yields** (never the reading: DESIGN.md → The First-Screen Rule): below `desktop:` the plot of THE tile sits at 120px (`max-desktop:min-h-[120px] desktop:min-h-[240px]` in `TraguardoTile`, `CoastTraguardoTile`, `ProbabilitaTile`); the reading stays whole. Evento and Obiettivi have no curve (with nothing to yield, a first closed row under the pill is recorded `false`: the `raisedBy` of What If in `perf/mobile-budget.json`).
- **The strip** (`selectFireStrip({ target, passiveIncome })`, `lib/utils/fireSummary.ts`): «Ti mancano» → `gap` (`currency`, the verdict's own first figure) → opens `fire-base`, `null` «già FIRE» on a reached target; «Rendita oggi» → `PassiveIncome.monthly` (`currency`, the Reddito reading's «renderebbe 1375 € al mese») → opens `fire-reddito`. Identity in `__tests__/fireNarrative.test.ts`.
- **Lifted blocks**: none. Nothing lifted: both readings stay whole (a cell may repeat a figure of the open tile's reading, only blocks are lifted — The Lifted-Figure Rule; the comment over `selectFireStrip`). No FIRE tab passes `liftedFigures` or wears `LIFTED_FIGURE_CLASS` — none of `components/fire-simulations/`, `components/monte-carlo/`, `components/goals/` holds either.
- **The rows and their aside, in DOM order** (`FIRE_SECTIONS` in the tab, ids `FIRE_SECTION_IDS` in `fireSummary.ts`, the words `FIRE_CLOSED_ASIDES` in `fireNarrative.ts` — never a figure; the open tiles keep «oggi, al 4%» and «crescita · inflazione»): `fire-base` «spese, risparmio e SWR» · `fire-reddito` «al tasso di prelievo» · `fire-scenari` «orso, base e toro» (owner, 2026-10-15, interactive). The four cells are the module constants of before (`TRAGUARDO_CELL` …), now without `order-*`: Traguardo, Base, Reddito, Scenari at every width (the phone read Traguardo → Scenari → Reddito → Base until 2026-10-15); `PageRest` right after the Traguardo's cell; «Parametri» and «Dettaglio» stay disclosures after the rows.
- **`binding` clauses and the `scope`**: no segment of `buildFireVerdict` is `binding` — nor of the other four tabs' builders: the lock, the clause that changes the meaning of every figure, is the scope line instead; the sequel waits behind «Il perché»; taxes and pensions stay in the caption (the three page-wide items below, then the Calcolatore's cut). The tab passes `scope={lockScope && <FireLockScope … />}` on both of its branches, `lockScope` = `describeFireLockScope(lock)` only with `sections.compact` (`FireCalculatorTab.tsx`).
- **The lock is the scope line** (DESIGN.md → The Binding-Clause Rule; `describeFireLockScope(lock: FireLock): string | null`, `lib/utils/fireNarrative.ts`: «Modello ponte: fondo pensione escluso fino al 2050», plural «fondi pensione esclusi»): non-null exactly when `isLockStated(lock)` = `lock.active && lock.lockedValue > 0 && lock.unlockCalendarYear !== null` — the ONE predicate of the four builders, the scope and the Coast lock sentence; so the line also shows in the branches whose verdict states no lock sentence (Nulla registrato, Coast «non calcolabile», Monte Carlo without a run), where the lock still shapes what the tab will compute. Calcolatore, Coast, What If and Monte Carlo pass it as `PageVerdict.scope` only with `sections.compact` (`FireLockScope`, `components/fire-simulations/FireLockScope.tsx` — its own module, so the lazy tabs do not pull the Calcolatore into their chunk; Obiettivi passes no `scope`); at 1440 the whole paragraph says it. The lock sentence itself is always in the sequel (`leadLength` stops before it): the scope never doubles it. What If passes `summary.isBridge ? describeFireLockScope(lock) : null`.
- **Obiettivi cuts its own way** (since 2026-12-24): at its first group of goals, below 768 only, with the id `obv-perche` — doc/guide/fire-obiettivi.md § Composizione mobile.
- **The four builders cut at their first full stop** (`cutAtFirstSentence(sentence, restLabel)`: the lead is every segment up to and including the first one that ends with «.», `leadLength` only when something follows), in every branch — «Sei già FIRE.», «Proiezione non disponibile.», «FIRE oltre i N anni.», Coast reached, Monte Carlo not run, What If without an event included. The label names the sequel (`fireRestLabel(content, lockStated)`, the Italian list — «orso, toro e il fondo pensione», never a double «e»): the tab's own clause, « e il fondo pensione» when the lock sentence follows, «il fondo pensione» when it is alone, `null` with nothing behind the cut (owner, 2026-10-15, interactive). **The page composes it with its strip** (`composeClosedVerdict`, since 2026-12-24): past 160 characters the first sentence goes behind the button too, which then names it first, «i numeri» (`titleOnlyRestLabel`, `fireTitleOnlyRestLabel`: «i numeri e il fondo pensione», «i numeri, orso, toro e il fondo pensione») — most of the time on Coast, What If and Monte Carlo, beyond the horizon with the bridge on the Calcolatore.
- **The cut** (`buildFireVerdict`): the first sentence closes on the year («…ci arrivi nel 2032, a 44 anni.»); **«Da allora il 4% del patrimonio copre le tue spese…» is a sentence of its own, at 1440 too** (until 2026-10-15 «, e da allora»), the lock sentence after it; «Il perché · le spese da allora» (« e il fondo pensione» with the lock). A reached target, a missing projection and a horizon beyond 50 years cut before the lock sentence alone («il fondo pensione») or not at all; beyond the horizon the sentence is about 174 characters with «(modello ponte)», and the title stands alone over «i numeri e il fondo pensione» («i numeri»); without the bridge it is about 158 and stays.
- **Taxes and pensions** qualify the FIRE number but stay in the Traguardo's caption (`captionHonestClauses`), always open — the second branch of The Binding-Clause Rule; the lock goes in the scope.
- **Absences**: a failed read (settings, assets or the expenses) is the whole tab's `ErrorNotice`, decided before the wait (`resolveSurfaceState` in `FireCalculatorTab.tsx`); the wait is the tab's `TileGridSkeleton` — neither has a row, a strip or a scope line. Nothing to compute (no net worth, or no expenses) is «Nessun patrimonio FIRE.» or «Numero FIRE non calcolabile.» (`buildFireVerdict`): one sentence, no cut, and the tab passes no strip. **«Nulla registrato»** keeps the same rows, closed, with `FIRE_ROW_NOT_COMPUTABLE` («non ancora calcolabile») as their aside, the Traguardo open with its action and the scope line still naming the lock; Reddito passivo answers there when it can (a net worth without expenses), as before.
- **The memory**: `mobile-sections:fire-simulations:fire` (`useMobileSections({ route: 'fire-simulations', tab: 'fire', … })`, the key from `mobileSectionsKey` in `lib/utils/mobileSections.ts`) — per device and browser, not per account; absent or unreadable (a storage that throws, a value that is not a JSON array of strings) → the tab's defaults: it passes no `defaultOpen`, so the three rows start closed. «Il perché» is never in it: it opens for the visit (since 2026-12-23; DESIGN.md → The Closed-Row Rule). «Nulla registrato» hands the controller the same three rows, so it reads the same memory.
- **One controller per tab** (`useMobileSections({ route: 'fire-simulations', tab, sections })`, `tab` ∈ `fire` · `coast` · `whatif` · `montecarlo` · `goals`): every tab has its own memory (`mobile-sections:fire-simulations:<tab>`) and hands the controller only the rows it renders in that render (`goals-*` conditional, Parametri without a run no row at all); Radix `TabsContent` unmounts the inactive tab, so `dismissed` lives with the tab mounted — a failed read reopens when the tab comes back — and a tab returned to reads only `localStorage`. A tab with zero rows (What If without a base, Monte Carlo without a run, Obiettivi off or empty) renders neither `PageRest` nor «Il resto della pagina». No `SectionSpec` carries `failed` on the five tabs: a failed read is the whole tab's `ErrorNotice`, as at 1440.
- **768 and the landscape stage** (since 2026-10-16; `lib/utils/tabletComposition.ts`, `useTabletComposition` + `useTabletStage`; DESIGN.md → The First-Screen and Closed-Row Rules, doc/guide/shell.md § The landscape stage — the tablet's spec, retired on 2026-10-16, is in `git log -- doc/mobile/`), on both branches of the tab: at 768 two columns — Traguardo on both, «Il resto» on a row of its own, Base beside Reddito and Scenari, alone, on the whole row, an open row whole. **On a tablet in landscape** (a content box ≥ 880px below 1440: 936 at 1024×768 beside the icon rail) the tab is a STAGE: on the left the short verdict (title, the lock's scope line, «Il perché», the strip on one row) and Traguardo under it, 16px apart, both sticky while the page scrolls when the left stack fits the screen, Traguardo reaching the fold and its curve (`flex-1`) growing to fill it; on the right the 360px INDEX, ONE card with «Il resto» and the three rows flat under hairlines, each opening in place, at least as tall as the left stack. «Parametri» and «Dettaglio» stay after the stage. `BaseDiCalcoloTile`'s container query keeps its value at every width on purpose (no `desktop:` on the same property) and sits on an INNER box since 2026-10-16: a container on a row tile's own `section` answers the page's queries too, and hid the landscape answer beside the scope.
- **The closed rows answer in the index** (DESIGN.md → The Closed-Row Rule, landscape only, since 2026-10-16; `describeFireClosedAnswers({ base, passiveIncome, scenarioRows, horizonYears })` in `fireNarrative.ts`, through `RowAnswers`, on the computed branch only — «Nulla registrato» keeps «non ancora calcolabile»; a `null` keeps the aside):
  - Base: «cashflow {year}», «{N} mesi annualizzati», or «12 mesi di cashflow»; null without a row.
  - Reddito: «prelievo attuale {%}» (expenses ÷ net worth, one decimal, in the loss colour past the SWR; «prelievo» alone past 22 characters); null when the tile prints «—».
  - Scenari: the Orso — «Orso nel {year}», «Orso già raggiunto» on year 0, «Orso oltre {N} anni» past the horizon; null without a projection.
- **The specs**: `e2e/fire.mobile.spec.ts` (`mobile`, base account with the lock of `scripts/seedCoastFireE2E.mts`: the overflow guard presses «Apri tutte» before measuring; the Calcolatore's four tiles top to bottom with no `order-*` in `main` (seen red with `order-4` back on the Base, 2026-10-16); the scope line and «Il perché · il fondo pensione»; What If and Monte Carlo with the title alone until «Il perché» is tapped; the memory per tab across Calcolatore → Coast → Calcolatore; Obiettivi off as one tile without `PageRest`; What If with the Evento first in the DOM), `e2e/fire.spec.ts` (1440: no `-trigger`, the strip hidden, no scope line, «anni. Da allora» on a plan with a year, the Evento the left cell of What If's first row — seen red on 2026-10-16 with `useCompactLayout` forced true and with the scope line passed at every width: that falsification cannot be seen by the mobile spec, which runs at 390 where `compact` is already true), `e2e/fire.degraded.spec.ts` (1440, degraded account: «Nulla registrato» keeps the four tiles and one link, the Traguardo's). Vitest: `__tests__/fireNarrative.test.ts` (the cut, `describeFireLockScope`, `selectFireStrip`, the asides, `describeFireClosedAnswers`), `__tests__/mobileSections.test.ts` (the key and the memory), `__tests__/tabletComposition.test.ts` (each of the five tabs takes its container queries from the constants alone; Monte Carlo and Obiettivi set THE tile through `leadCellClass` beside a plain grid). No `*.tablet.spec.ts` opens the FIRE page.

## Per-page blind spots

- **The Calcolatore's charts on demand** (2026-12-26): on a load whose plot chunk is not in the HTTP cache (a first visit, or the first after a deploy with the persisted cache, whose figures print at once) the Traguardo's box stays empty until the chunk lands; if the download fails it says so, with «Riprova», and so does «Dettaglio» (2026-12-27, doc/guide/stati.md). Coast FIRE, What If, Monte Carlo and Obiettivi are whole tabs and say it in a tile of their own; a new visit to the tab asks again too.
- **FIRE › Calcolatore**: a loan (`loan`, since 2026-10-10) leaves the FIRE number with the excluded residence it finances — `__tests__/loanAssets.test.ts`, no browser proof (the base fixture holds none); «FIRE nel {anno}» is the BASE scenario of a deterministic walk on last year's cashflow when each month was recorded (else the last recorded months, said in Base di calcolo) — changed expenses then read stale until the year closes; a target reached «today» prints no passive-income clause, the Scenari rows say «oggi · già raggiunto» and the Scenari chart draws no FIRE marker for it; the Ventaglio and the Distribuzione run only while open, the probability lives in the Traguardo footer; **the fan is seeded** (since 2026-09-24): two openings show the same thousand paths and the same distribution — not a frozen cache, a fixed seed — while the Monte Carlo tab's «Esegui» still draws anew; **the Distribuzione's percentiles are nearest-rank** and can differ by a year from what the fan's bands suggest; **the number is net of the state pensions and gross of the tax only where the inputs exist** — a pension saved in Coast FIRE without a saved age is OUT (the Base di calcolo row says it), a portfolio with no EUR PMC pays no modelled tax (the row says it), and an instrument with no PMC counts as basis, so a foreign position before its backfill understates the tax; the tax reads the gain share at the FIRE year of the deterministic walk (basis = today's + savings + the fund), so a rebalance that realises gains today lowers tomorrow's estimate; the pension's net figure is the Coast tab's (IRPEF brackets on the real-at-start gross), one year of bridge whatever the month; the median of the paths can land AFTER the deterministic base year (volatility drag: the arithmetic-mean return of the walk overstates the median path) and the reading says «dopo il base»; the lever's «servirebbero +X € l'anno» is rounded up to 100 € and re-run, so a smaller figure may also work; «dal FIRE in poi» withdraws the expenses only — no state pension, no tax — so its survival understates a plan that has either; `buildFIREData` still runs for runway and history but its `metrics` are ignored; the fan is unavailable without an allocation in the four MC classes (since 2026-12-24 also for a home, or a locked pension fund, and cash alone: the view switch is not drawn); a property still carrying the old `outstandingDebt` field (a document the Patrimonio page has not migrated yet) enters at its net value against its whole cost, and still hides gain; **with a debt the modelled gain in euro is the net capital's** (net capital × the instruments' share: with a mortgage near the property's value it is well under their whole gain; the debt taken off the basis instead reads 100% on a net worth near zero, tried and discarded on 2026-12-24); **Coast reads the gain share in REAL terms** (the capital grown at the real return against a basis in today's euro), the Calcolatore and Monte Carlo in nominal ones, so its tax is lower than theirs over a long wait (seen 2026-12-24, older, not changed: it would move the Coast number); the pension-lock switch is optimistic (a failed save reverts with a toast), disabled in demo and while another save of the tab is in flight (each rewrites the whole document from the cache; the guard is the switch's alone: «Salva» of the Parametri and of the scenarios pressed one right after the other, or the tab left and reopened within the save, can still undo the first); Parametri reopens on every unsaved edit; the bridge number can stay put while the SWR moves (the pension floor binds) — the caption's «senza il vincolo sarebbe» is the figure that moves; the parameter inputs are native `type=number` and print `3.5` with a dot, a limit of the control the it-IT figures around it do not share; Recharts logs «The width(-1) and height(-1) of chart should be greater than 0» once when the Scenari or the Ventaglio mounts (the absolute box measures 0 on the first layout pass, then the chart draws) — seen in every Playwright run, harmless, the Distribuzione view (hand-written SVG) logs nothing.
- The blind spots of the other four tabs live at the end of their own guides: `doc/guide/fire-coast.md`, `doc/guide/fire-what-if.md`, `doc/guide/fire-monte-carlo.md`, `doc/guide/fire-obiettivi.md`.
