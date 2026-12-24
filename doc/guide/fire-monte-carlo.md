# FIRE › Monte Carlo

> **When to open this guide** — you are touching `components/fire-simulations/MonteCarloTab.tsx`, `components/monte-carlo/*` (`tiles/*`, `MonteCarloFanChart`, `FinalValueBars`, `ScenarioOverlayChart`, `MonteCarloDettaglio`), `lib/utils/{monteCarloSummary,monteCarloNarrative}.ts` or `lib/services/monteCarloService.ts`. The page-wide rules — the pension unlock, `respectPensionLockInFire`, the bridge model, the config-first collapse, the Ventaglio engine, `deriveMonteCarloAllocation`, the goal math — live in `doc/guide/fire.md § FIRE, What If and Goals` and are not repeated here. In `AGENTS.md` only the stub with the essentials remains (§ FIRE, What If and Goals); modules and files: `doc/guide/fire.md` § *Files*. No Playwright spec covers this tab.

## FIRE › Monte Carlo — a verdict over tiles (`components/fire-simulations/MonteCarloTab.tsx`, `components/monte-carlo/*`, `lib/utils/{monteCarloSummary,monteCarloNarrative}.ts`)

- The tab answers «quanto è probabile?» and computes nothing: `runMonteCarloSimulation` runs, `monteCarloSummary.ts` reads the run (the base
  scenario's horizon dated in years and in age, the first year the 10th percentile touches zero, the final percentiles of ALL simulations, the
  histogram with the median's bin, the three scenarios, the Dettaglio's overlay and percentile rows, the plan as typed), `monteCarloNarrative.ts`
  puts it into words. **The median the page reads is the last percentile row's p50** — `results.medianFinalValue` is the median of the SURVIVORS
  only and overstates a plan that fails often; it stays in the payload, no surface prints it.
- **ONE run = the three scenarios** (Orso · Base · Toro, `buildParamsFromScenario` over the shared plan): the verdict, Probabilità and
  Distribuzione read Base, the Scenari tile reads all three. The «Simulazione singola | Confronto scenari» toggle went with the mode it switched;
  the single form's market fields ARE the Base scenario's, and the plan's `params` carry `getDefaultMarketParameters()` only as a placeholder
  every run overrides.
- **Auto-run once, explicit afterwards** (The Stale-Run Rule): the seeded plan runs on its own (`didAutoRunRef`, inside a `setTimeout(0)` —
  react-hooks/set-state-in-effect); every later run is «Esegui», but on a plan nobody has touched when the home or the locked funds move. A run keeps the inputs it was made with (`MonteCarloRunState.inputs`) and
  `haveRunInputsChanged` compares the PLAN fields, the scenarios and the inflows — never the single form's market fields — so the Parametri footer
  says «I risultati sopra usano i parametri dell'ultima esecuzione» in the warning tone while every tile keeps the last run. A 30.000-path run on
  every keystroke was one alternative; a silent re-run that changed the verdict under the reader's eyes was the other.
- **The form is strings, the run is numbers**: the tab owns `MonteCarloForm` (as FireParametri's form) and derives `MonteCarloParams` with
  `parseItalianNumber` (it-IT amounts, plain numbers, a hand-typed «12.5») and `formatInputAmount`; the «Totale / Liquido» shortcuts write the
  string. The seed happens once per account, and again when the home or the locked funds move (`didSeedRef`, `reseedForm`; the page keys the tab by the owner, doc/guide/fire.md) from the FIRE capital of the other tabs
  (`calculateFIRENetWorth` with `includePrimaryResidenceInFIRE`, net of the locked funds; owner, 2026-12-24 — until then the whole net
  worth, the home included), `plannedAnnualExpenses` and `resolveFireMarketMix` (those assets' mix, a locked fund included, shared with the Ventaglio; 60/40 when
  the four classes hold nothing). «Totale» and «Liquido» are the same two readings, the tax profile too, and the Parametri reading says
  «il patrimonio senza la casa di abitazione» while the home is out and the capital IS that one — the seeded one, or today's «Totale» (never of an amount typed by hand). An account whose only asset is the home opens on «non calcolabile» — a refetch never
  clobbers a typed value. Until the seeded plan has run once the tab shows the `TileGridSkeleton`; a plan that cannot run shows the verdict
  («Monte Carlo non calcolabile.») over the Parametri tile alone.
- **The pension lock rides as inflows at today's value** (`resolvePensionLockState` → `capitalInflows`; order inflow → return → withdrawal in the
  service): the starting capital is net of the locked total, the read-only row under the amount field names each inflow, the fan draws a dashed
  muted guide at the unlock year when it is on the plot and the Probabilità footer names the step.
- **The withdrawal is net of the state pensions and gross of the tax** (2026-09-24, `MonteCarloParams.annualInflows` and `withdrawalTax`,
  doc/guide/fire.md § The tax on withdrawals is ONE rule): the tab dates the Coast pensions by the saved age (`calculateCoastFireNetRealAnnualPension`, base-scenario
  inflation) and reads the tax profile of the FIRE-eligible assets minus the locked funds, carrying its gain share onto whatever capital is typed
  (`basisToday = capital × (1 − gainShare)`). Per year: `max(0, W_t − P_t)`, both indexed on an inflation-indexed plan, then `withdrawGross` —
  the basis grows with the lump inflows and shrinks with the sales. Two read-only rows under the plan say what is in («Pensione statale: −13.000 €
  l'anno tolti dal prelievo dall'anno 34 (2060)…», «Tasse sui prelievi: ogni prelievo vende quanto serve a pagare il 26% sulla plusvalenza (40% del
  capitale oggi)») or why not («nessuna datata in Coast FIRE › Ipotesi (serve l'età)», «non stimate, nessun PMC in euro»). `haveRunInputsChanged`
  compares them too: a saved age or a new PMC is a new plan, flagged until «Esegui».
- **`createDistribution` caps the equal-width bins at the 95th percentile** (2026-08-26) and the last bin takes the tail to the maximum
  (`from`/`to` on every bin, the last one closed on `to`): bins stretched to a ten-times-the-median outlier left nine of ten empty on the first
  screenshot. The Distribuzione footer names both bounds; the bars are hand-written SVG (`FinalValueBars` over the shared `HistogramBars`
  primitive since 2026-09-24, the In-tile Bars rule: labels outside the SVG, the median's bin outlined, hover reading under `(pointer: fine)`).
- **The Distribuzione tile has a second view, «Esaurimento»** (2026-09-24): the failed simulations by the calendar year their capital ran out —
  they used to vanish into the first bin of the final values, 0 € beside the low survivors. `summarizeMonteCarloRun` reads
  `results.simulations[].failureYear` (kept in full, read by no screen until then) into `failureYearBins` through `binYears`
  (`lib/utils/yearHistogram.ts`, the binning shared with the Calcolatore's Distribuzione), the median failure year's bin as the reference,
  shares of ALL simulations like the final-value bins'; `describeEsaurimento` dates first, last and median. The view exists only while
  something fails: with `failureCount === 0` the aside stays the plain window label and the tab forces «Valori finali». The `AsideToggle`
  is «Vista della distribuzione»; the tile's `aria-label` stays «Distribuzione dei valori finali» in both views (the locator every spec
  would use). The footer of «Valori finali» now closes on «scenario base», which the aside carried before the toggle took its place.
- **No figure on the page wears a sign token** — a probability is not a gain, a projected value not a loss; the headline's tone
  (`resolveSuccessTone`: ≥ 90 positive, 80–89 warning, below negative — the old hero's thresholds) is the one judgement, and the fan's dashed
  zero line is the one `--destructive` stroke (the capital exhausted is a fact with a sign). Scenario colours are ONE map, `SCENARIO_SLOT`
  (bear 4 · base 0 · bull 1, the Calcolatore's), read by the Scenari rows, the Parametri swatches, the overlay and its footer legend.
- **The elision before a percentage follows the Italian number name** (`startsWithVowel`): «nel 10,6%», «nell'11%», «nell'84,2%», «nel 18,2%» —
  a digit-based rule printed «nell'10,6%» on the first screenshot.
- Playwright locates the tiles by `role=region` + `aria-label` («Probabilità di successo», «Distribuzione dei valori finali», «Scenari a
  confronto», «Parametri della simulazione» — pass `exact: true`: the first is a prefix of the scenario list's name), the verdict by «Verdetto sul
  Monte Carlo», the hero as `p:has-text("Probabilità di successo") + span`, the scenario rows by the list «Probabilità di successo per scenario»,
  the fan by `[role="img"][aria-label*="Ventaglio del piano di prelievo"]` (the Calcolatore's is «Ventaglio Monte Carlo»), the inputs by their
  `#mc-*` ids, the disclosure by `/^Dettaglio/`. The figures are random draws: a spec asserts structure, format and the stale flag's round trip
  (edit → warning footer → Esegui → «Ultima esecuzione con questi parametri»), never a rate.

## Composizione mobile

Composed on 2026-10-15 (its spec, retired on 2026-10-16, is in `git log -- doc/mobile/`): the page-wide rules — one controller per tab, the lock as the scope line, the cut at the first full stop, the curve at 120px — are in `doc/guide/fire.md` § Composizione mobile. The rules are DESIGN.md's (§ 5 → Small-Screen Composition: The First-Screen, Lifted-Figure, Closed-Row and Binding-Clause Rules); here is what this tab does with them.

- **THE tile**: Probabilità (`montecarlo` tab), first in the DOM at every width, open and never a row; its fan at 120px below `desktop:`. Without a run Parametri is the one tile (see Absences).
- **The strip** (`selectMonteCarloStrip({ run, comparison })`, `lib/utils/monteCarloSummary.ts`): «Mediana» → `medianFinal` (`currency`, the verdict's «nel caso mediano chiudi con») → opens `mc-distribuzione`, `null` «i soldi finiscono» at zero (The Stale-Run Rule: never «0 €» — the verdict's own words); «Orso» → the bear scenario's `successRate` (`percent`, `decimals` from `rateDecimals`: none on a whole rate, «95%», one otherwise, «61,5%» — the hero's and the verdict's rule) → opens `mc-scenari`. The strip is the SHOWN run's until «Esegui»: a stale form moves the Parametri aside, not the cells. Identity in `__tests__/monteCarloNarrative.test.ts`.
- **Lifted blocks**: none — the tab passes no `liftedFigures` and no tile wears `LIFTED_FIGURE_CLASS`: «Mediana» and «Orso» repeat the verdict's figures, and Distribuzione and Scenari a confronto print theirs whole.
- **The rows and their aside, in DOM order** (`MONTE_CARLO_SECTIONS` in the tab, ids `MONTE_CARLO_SECTION_IDS` in `monteCarloSummary.ts`, the words `MONTE_CARLO_CLOSED_ASIDES` and `describeParametriClosedAside(stale)` in `monteCarloNarrative.ts`): `mc-distribuzione` «valori finali» (the open aside names the year) · `mc-scenari` «orso, base e toro» · `mc-parametri` «il piano di oggi», or **«modificati: premi Esegui»** while the typed plan differs from the run shown (`haveRunInputsChanged`: The Stale-Run Rule holds from a closed row too). `PageRest` right after Probabilità's cell; the Dettaglio after the rows.
- **`binding` clauses and the `scope`**: no segment of `buildMonteCarloVerdict` is `binding`; the lock is the scope line (`describeFireLockScope(lock)`, passed only with `sections.compact`, with or without a run — `MonteCarloTab.tsx`), the bear, the bull and the bridge wait behind «Il perché».
- **The cut** (`buildMonteCarloVerdict`): composed with the strip by the page (since 2026-12-24), **the title stands alone** over «Il perché · i numeri, orso e toro» («i numeri, orso, toro e il fondo pensione» with the lock): the base run's sentence is 162–175 characters in almost every shape, at 1.000 simulations too, over the 160 a phone keeps; the shapes measured under it (159, at 1.000 simulations: no age, a median that runs out and a whole rate, or every simulation holding with a small tenth) keep it, and there the button names the bear and the bull alone; «non calcolabile» (no run AND a typed plan that cannot run) and «non ancora eseguita» are one sentence each. With a run on screen the verdict reads THAT run whatever the typed form says (since 2026-10-16: zeroing the capital in Parametri turned the headline into «non calcolabile» over a strip that still printed the run's Mediana and Orso) — The Stale-Run Rule: the typed form moves the Parametri aside and footer alone, until «Esegui».
- **Absences**: a failed read (assets or settings) is the whole tab's `ErrorNotice`, decided before the wait (`resolveSurfaceState` in `MonteCarloTab.tsx`); the wait is the tab's `TileGridSkeleton` (`MONTE_CARLO_TAB_SKELETON_CELLS`), held until the seeded plan has run once (`awaitingFirstRun`). **Without a run** (a plan that cannot run): Parametri is the one tile, open, with no strip, no `PageRest` and no «Il perché» — the controller sees no row at all; the lock's scope line still shows there (the lock shapes the run to come).
- **The memory**: `mobile-sections:fire-simulations:montecarlo` (`useMobileSections({ route: 'fire-simulations', tab: 'montecarlo', … })`) — per device and browser, not per account; absent or unreadable → the tab's defaults: no `defaultOpen`, so the three rows start closed. «Il perché» is never in it: it opens for the visit (since 2026-12-23; DESIGN.md → The Closed-Row Rule). Without a run the controller is handed `NO_SECTIONS` and the verdict no `restCollapse`: the memory has nothing to open, and no tap writes it.
- **768 and the landscape stage** (since 2026-10-16; `lib/utils/tabletComposition.ts`; DESIGN.md → The First-Screen and Closed-Row Rules, doc/guide/shell.md § The landscape stage; the landscape tablet's spec, retired on 2026-10-16, is in `git log -- doc/mobile/`), with a run: at 768 two columns — Probabilità on both, «Il resto» on a row of its own, Distribuzione beside Scenari a confronto (only with a comparison) and Parametri, alone, on the whole row, an open row whole. **On a tablet in landscape** (a content box ≥ 880px below 1440) the tab is the STAGE of `doc/guide/fire.md` § Composizione mobile: the short verdict and Probabilità on the left (sticky when they fit, the cell reaching the fold), the 360px INDEX on the right with «Il resto» and the rows, each opening in place. **Without a run** Parametri is the one tile on `PLAIN_GRID_CLASS` with `leadCellClass(false)` (`tablet:col-span-2`, no rows, no stage behaviour).
- **The closed rows answer in the index** (DESIGN.md → The Closed-Row Rule, 2026-10-16, landscape only; `describeMonteCarloClosedAnswers({ run, comparison, plan, stale })` in `monteCarloNarrative.ts`, through `RowAnswers`):
  - Distribuzione: «90° %ile {€ compact}» (the final 90th percentile, read on «Valori finali» whatever view was left open), «90° %ile esaurito» at or below zero; null without a run.
  - Scenari a confronto: «Toro {%}» (the bull's success rate, `rateDecimals`: none on a whole rate, one otherwise — the mirror of the strip's «Orso»); null without a comparison.
  - Parametri: «prelievo {€}» (the plan's yearly withdrawal); null without a run or a plan and while the form is stale — «modificati: premi Esegui» stays (The Stale-Run Rule: a warning is never covered by an answer).
- **The measure**: `screens` at 390 was 4,89 before the composition and oscillated with the code unchanged (doc/guide/prima-schermata.md § Per-page blind spots) — remeasured by the composition's `--tighten` on 2026-10-15 (1,83) and read 1,83 again in three runs on one build in the retirement of 2026-10-16: composed, it no longer oscillates.
- **The specs**: `e2e/fire.mobile.spec.ts` holds the title alone until «Il perché» is tapped, opens every row at 390 and at 1024×768 and measures that no aside covers its eyebrow (since 2026-12-19: Parametri's did); `e2e/fire.spec.ts` switches account and reads the second one's capital and returns; the controller and the selector are Vitest's — `__tests__/mobileSections.test.ts` (the key and the memory), `__tests__/monteCarloSummary.test.ts` (`selectMonteCarloStrip`), `__tests__/monteCarloNarrative.test.ts` (the cut, the shown run outliving the typed form, the asides, `describeMonteCarloClosedAnswers`), `__tests__/tabletComposition.test.ts` (Probabilità through `leadCellClass` beside the plain grid).

## Per-page blind spots

- **FIRE › Monte Carlo**: no Playwright spec asserts a figure of the RESULT (the plan an account opens with, capital and returns, is `e2e/fire.spec.ts`'s); the paths are unseeded draws (two runs differ by tenths of a point — unlike the Calcolatore's fan, seeded since 2026-09-24) and the figures are the last run's until «Esegui» (an edited parameter only flags the Parametri footer); the plan is ephemeral, seeded at the mount and again when the home or the locked funds move under it (`reseedForm`: a field the reader changed stays, the four shares as one, and only an untouched plan, scenarios included, runs again by itself; a price reread does not reseed; «Totale» pressed after one counts as typed); «Liquido» can exceed «Totale»: a debt recorded as not liquid lowers the total, not the liquid part; a home and cash alone start from the 60/40 fallback; the withdrawal is always inflation-indexed; «fino a 81 anni» needs the Coast FIRE age; the histogram's last bin takes the tail past the 95th percentile (said in the footer); the «Esaurimento» view disappears with the toggle when a re-run fails nothing, and its shares are of all simulations, so its bars are short by construction on a plan that holds; `results.medianFinalValue` has no surface.
