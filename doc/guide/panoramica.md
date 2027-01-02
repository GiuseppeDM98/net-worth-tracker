# Panoramica

> **Quando aprire questa guida** — chi tocca `app/dashboard/(panoramica)/*`, `lib/server/panoramicaSeed.ts`, `app/api/dashboard/overview/route.ts`, `lib/services/dashboardOverviewService.ts`, `lib/hooks/useDashboardOverview.ts`, `components/dashboard/overview/*`, `lib/utils/{overviewNarrative,dashboardOverviewUtils}.ts`. In `AGENTS.md` resta lo stub con l'essenziale; qui c'è la regola completa. File: § *Files*, sotto.

## Files

Moved here from `CLAUDE.md` → *Key Files* on 2026-09-19.

- **Overview**: the page's body `components/dashboard/overview/PanoramicaPage.tsx` (mounted by the layout of its route, `app/dashboard/(panoramica)/`, through `PanoramicaClient.tsx`, § The figures in the HTML), `app/api/dashboard/overview/route.ts`, `lib/services/dashboardOverviewService.ts`, `lib/hooks/useDashboardOverview.ts`, `components/dashboard/overview/*` (`PatrimonioTile` exports `resolveHeroValueClass`, and since 2026-10-11 `isPatrimonioLiftedBlock` + `PATRIMONIO_CURVE_ID_SUFFIX`; `OverviewVerdict` exports `OVERVIEW_VERDICT_ID`), pure `lib/utils/{overviewDay,overviewNarrative,overviewSummary,dashboardOverviewUtils,sparklinePeriod,savingsRateBadge}.ts` (`overviewSummary.ts`, 2026-10-11: the strip, the two cashflow ratios, the rows' ids and asides, `verdictNamesMarket`); `lib/utils/periodSales.ts` (`summarizePeriodSales` = the month's sells from the ledger with the estimated tax, `resolveDeclineCause` = the ONE cause of a falling month for Panoramica, Patrimonio and the email), `lib/utils/marketEffect.ts` (`MonthFlows`, `pensionPaidInAcross`, `debtRepaymentsBetween` — shared with Storico and the email, since 2026-10-14) + `lib/utils/salesNarrative.ts` (the shared words; its `binding` clauses and its unsigned zero are this page's since 2026-10-11, Patrimonio's verdict too since 2026-10-14)
- **The figures in the HTML** (2026-12-30): `app/dashboard/(panoramica)/{page,loading,layout}.tsx`, `components/dashboard/overview/PanoramicaClient.tsx`, `PanoramicaSeedStage` in `PanoramicaPage.tsx`, `lib/server/panoramicaSeed.ts`, pure `lib/utils/{panoramicaSeed,overviewFirstScreen,seededRoutes}.ts`, `components/layout/AuthWaitFallback.tsx`; tests `__tests__/{panoramicaSeed,panoramicaSeedServer,overviewFirstScreen}.test.ts`, `__tests__/{panoramicaClient,dashboardTemplate,activeAccountCookie,protectedRoute,pageVerdict}.test.tsx`, `e2e/overview.seeded{,.mobile,.tablet}.spec.ts` on `e2e/seededOverview.ts`
- **Asset principali** (2026-10-17): `rankTopAssets` in `lib/utils/dashboardOverviewUtils.ts` (a property NET of the loans that finance it, `debtNetted`, the mortgage no row of its own; source version 23), its weight on what is owned (`lib/utils/ownedWeight.ts`, source version 32), the caption `describeNetOfDebtCaption` in `patrimonioNarrative.ts`, the tile `components/dashboard/overview/AssetPrincipaliTile.tsx`; tests `__tests__/dashboardOverviewUtils.test.ts`, `ownedWeightTiles.test.tsx`
- **Intestatari** (2026-10-17): the payload's `ownership` (`summarizeOwnership` of `lib/utils/assetOwnership.ts` on the server's assets and `settings.familyMembers`, null when no held asset names a person; source version 22, then 24 the same day when an asset became divisible by QUOTA — `Asset.ownerShares`, lib/utils/assetSlice.ts — and the summary gained `reassign`, read as none on a payload cached before it), the tile `components/dashboard/overview/IntestatariTile.tsx` (its footer in the warning tone with «quote da riassegnare»), the row `OVERVIEW_SECTION_IDS.intestatari` with its aside («quote per persona») and its answer in `overviewSummary.ts`; source version 25 on 2026-10-18, when every group gained its carry figures (`costValue`, `costSharePct`, `costTotal`, `withoutCostBasis` — `costBasisOf` of `patrimonioSummary.ts` injected as `costOf`) for the tile's «Valore | Carico» switch, a payload cached before it offering no switch (`hasCostFigures`); the rule in doc/guide/patrimonio.md § Patrimonio («Intestatari»)
- **The costume's piece** (2027-01-01; Orbita's resource bar since 2026-11-22): under the header, at ≥ 1440, `CostumePieceSlot` keeps the place of the one thing a costume draws here, from the document's first frame: in `AuthWaitFallback`, in the stage, in the page's wait, a silhouette until the piece lands (`lib/utils/costumePiece.ts`: the gate `hasCostumePiece` and the bar's `selectResourceBar`; tests `__tests__/{costumePiece,costumePieceSlot,costumePieceSlotFailed,resourceBar}`, `e2e/theme.orbita.spec.ts`; doc/guide/temi.md § Il costume). The page hands it its payload and its `monthWords`. The hero, Sintesi's rows and the year chip's percentage print the bar's text (the minus U+2212, a 0% year «0,00%»).
- **The hero's daily «3M»** (2026-11-30): `lib/hooks/useHeroSparkline.ts`, `lib/hooks/useDeferredDailySnapshots.ts` + `components/dashboard/DailySnapshotsReader.tsx` (the archive's read in a chunk of its own), `SparklinePoint`/`dailySparkline`/`monthlySparkline` in `lib/utils/sparklinePeriod.ts`; tests `__tests__/{sparklinePeriod,netWorthSparkline,useHeroSparkline}.test.*`, the block «the hero on «3M» draws the archive’s days» of `e2e/overview.spec.ts` (25 days planted by `e2e/dailyArchiveFixture.ts`)
- **The first steps of a new account** (2026-12-14): `lib/utils/primiPassi.ts` (`resolvePrimiPassi`, `shouldShowPrimiPassi`, `PRIMI_PASSI_AUTO_END_SNAPSHOTS`), derived from the payload's five optional flags (§ The materialized summary); test `__tests__/primiPassi.test.ts`. **The tile «Primi passi»** (2026-12-15): `components/dashboard/overview/PrimiPassiTile.tsx` (lazy), `lib/hooks/{usePrimiPassiTile,useUserPreferences}.ts`, the row `OVERVIEW_SECTION_IDS.primiPassi`; tests `__tests__/{primiPassiTile,usePrimiPassiTile,useUserPreferences}.test.tsx`; the rule in doc/guide/primi-passi.md § La tile
- **Server-Timing**: `lib/server/serverTiming.ts` (`startTiming` → `mark` → `toHeader`, pure, the clock injected) — the route's header since 2026-10-03
- **Browser**: `e2e/overview.mobile.spec.ts` (390, the composition — eleven tests, two of them «Primi passi») and `e2e/overview.spec.ts` (1440), both on the base account with the overview response patched on the wire by `e2e/overviewFixture.ts`; `e2e/panoramica.snapshot.spec.ts` («Crea snapshot»), `e2e/motion.layout{,.mobile}.spec.ts` (the period switch, the cascade, the pill)
- **Suites to run after a change here — Overview / materialized summary** (moved from `AGENTS.md` § Commands on 2026-09-30): `apiAuthRoutes`, `dashboardOverviewService`, `dashboardOverviewUtils`, `monthFlows`, `serverTiming`, `overviewDay` + `e2e/freshness.spec.ts` (the figures of a restored payload are of ITS day, doc/guide/cache-persistita.md § Retention) · **Verdetto e letture** `overviewNarrative`, `salesNarrative`, `narrative` · **Primi passi** (2026-12-14) `primiPassi`, `patrimonioTileNothingRecorded`, `assistantNarrative` · **Composizione mobile** `overviewSummary` (with `describeOverviewClosedAnswers`, the landscape index), `verdictStrip`, `mobileSections`, `tabletComposition` · **Badge** `savingsRateBadge` · **Intestatari** (2026-11-15) `ownershipRing`, `intestatariTile` · **A writer of an overview input** (the invalidation it owes, § The materialized summary): `expenseCategoryRewriteInvalidation`, `goalWritesInvalidation`, `dividendIncomeService`, `pensionContributionService`, `settingsRoundTrip`

## Panoramica and Dashboard Data Isolation

- Overview data flows through `GET /api/dashboard/overview` + `useDashboardOverview()` — no page-level fan-out queries and
  no full-history expense queries. **The one client read beside it is the daily archive on «3M»** (2026-11-30,
  `useHeroSparkline`): additive, never part of the page's gate, read only when «3M» is chosen and from a chunk of its
  own (`useDeferredDailySnapshots`), so the first screen — on the default «1A» — makes no extra read. `dashboardOverviewSummaries/{userId}` is server-owned: the client never reads it, and
  every overview-relevant mutation invalidates it explicitly. **Both endpoints are owner-scoped.**
- **`DASHBOARD_OVERVIEW_SOURCE_VERSION` invalidates hardcoded `sourceVersion: N` literals in test fixtures too** — grep
  for `sourceVersion:` in tests whenever it changes.
- **Do not import `goalService.ts` from a server-only file** — it top-level-imports the client Firebase SDK. The math
  a server needs lives in `lib/utils/goalMath.ts` and the Admin reads/writes in `lib/server/goalData.ts`.
- **Hero number overflow is a length-driven step-down**, not a container query: `heroValueClass` keys off the formatted
  string's length (>13 chars → `text-[32px] desktop:text-[40px]`). The tile's width does not vary; the string does.
- **The redesign is propagated everywhere** (twenty-three sections, the last on 2026-09-01; the per-section prompt
  file was retired on 2026-09-06). The rules live in DESIGN.md → §5 Page Verdict / Tile / Tile Grid. Patterns a page
  abandoned are marked «superseded» in DESIGN.md, never deleted while another page still uses them.
- **The hero tile is ONE component for two pages**: `components/dashboard/overview/PatrimonioTile.tsx` renders the
  Panoramica's hero and, with `movers`/`countLine`, Patrimonio's — a second hero would drift (the pre-v3 twin did).
  `ComposizioneTile` likewise takes `eyebrow`/`footer`; since 2026-11-12 it draws the classes as a ring over their
  rows when every class is ≥ 0 (`lib/utils/compositionRing.ts`, its own module so the landing never imports `overviewSummary.ts`, «patrimonio» under the total, past six
  classes «Altre N classi» captioned with their names — DESIGN.md → The Ring Rule), the stacked bar otherwise.
  «Entrate per categoria» is the ring Tracciamento draws (2026-11-15, the owner's tour: `incomeRingSegments` from
  `lib/utils/categoryRing.ts` on `rankingFromOverview`, «entrate» under the total). The total is the
  income categories above zero added up (`incomeAboveZero`, 2026-12-27), as on Tracciamento: the month's income is lower when one nets below
  zero, and the tile's calendar caption then stays silent on an income to come below zero. «Spese per categoria» stays ranked rows. `resolveHeroValueClass` is the one overflow step-down.
- **The hero's «3M» is drawn on the days** (2026-11-30, `lib/hooks/useHeroSparkline.ts`, the ONE choice for Panoramica and
  Patrimonio): with at least `MIN_DAILY_POINTS` (20) days of the archive in the last 92 (`SPARKLINE_DAILY_DAYS`) the line
  is the daily net worth (`dailySparkline`), otherwise and on every other period the server's months
  (`monthlySparkline` over `filterSparklineByPeriod`). While the days load, and when their read fails, the monthly line
  stays — same height, no skeleton. The archive's read lives in a component without UI loaded on demand
  (`components/dashboard/DailySnapshotsReader.tsx`, published to `useDeferredDailySnapshots`): the hook returns
  `{ points, reader }` and the page renders `reader` in the hero's cell — `useQueries` and the archive's service cost the
  two pages ~2,4 KB gz they would otherwise ship on every load (measured 2026-11-30).
- **A costume may draw on the hero's curve** (2027-01-01): `PatrimonioTile`'s `chartDress`, which the Panoramica and Patrimonio build with `heroCurveDressOf` and the landing never passes; doc/guide/grafici.md § Il vestito.
- Count-up lives in `OverviewAnimatedCurrency` leaf nodes, never in the page component.
- **No `layout` on the page root** (2026-10-08): the page sat in a `motion.div layout="position"` since
  2026-04-03 (`git log -S`: «softer reflow of conditional cards», for metric blocks that the Verdict-over-Tiles redesign
  removed on 2026-08-22, leaving the root wrapper alone). The root never moves inside `PageContainer`, so Framer measured
  it after every commit of the page for nothing; it is a plain `div`, and `springLayoutTransition` went with it (the
  same on Patrimonio). The period switch still shifts nothing (`e2e/motion.layout.spec.ts`, `layout-shift` 0 with a
  positive anchor).
- **The tile cascade plays once per session** (owner's call, 2026-10-08, DESIGN.md → Tile Grid): `staggerContainer`
  × 8 tiles + `cardItem` kept the figures semi-transparent ~1 s after the data (962 ms on a load, 944 ms on a client
  navigation, measured on the mirror). A module-level `tileGridEntrance.played` is set once the grid has rendered, and a
  later mount reads it in a `useState` initializer: `initial={false}`, the tiles there at once. A skeleton or a failed
  read does not count as played; a reload starts a new session. Pinned by `e2e/motion.layout.spec.ts` (seen red with the
  cascade forced). Patrimonio and the landing keep the shared variants on every opening; the two auth pages rise by CSS (`auth-rise`, doc/guide/accesso-registrazione.md).
- **At 1440, while «Primi passi» shows** (2026-12-15, doc/guide/primi-passi.md § La tile): THE tile spans three rows
  instead of two and «Primi passi» is a seven-column cell on the first row beside it; Sintesi, Cashflow and the rest
  move one row lower. The grid is sparse (no `grid-flow-dense`): a full-width row after THE tile would have left
  seven empty columns beside it. `e2e/overview.spec.ts` holds the two tops aligned and nothing empty beside THE tile.
- **The page is a verdict over a tile grid** (`components/dashboard/overview/*`): `Tile` (`components/ui/tile.tsx`,
  re-exported as `OverviewTile`; `NarrativeText` and `RankedRows` likewise live in `components/ui/`) is the ONE shell
  (eyebrow · aside · `reading` narrative · body), grid cells wrap it in `TILE_CELL_CLASS` (`flex min-w-0 [&>section]:flex-1`)
  so a tile stretches to its row and `mt-auto` footers align across tiles. **The DOM order is the reading order on
  every width, no `order-*`** (since 2026-10-11; DESIGN.md → The First-Screen Rule): below
  `desktop:` the grid collapses to 1-2 columns in the DOM's own sequence — Sintesi before Cashflow, as at 1440 — and a
  new tile takes its position in the JSX, with a desktop span and a `SectionSpec` in `OVERVIEW_SECTIONS` (§ Composizione
  mobile); the `order-1…8` of before went that day (`e2e/overview.{mobile.,}spec.ts` hold the grid at zero `order-*`). The page root is `max-w-[1920px]`, wider than `PageContainer`'s 1600: a
  bento uses width, and at 1600 a 27" monitor left a third of the main area empty. **No tile repeats another
  tile's rows** — the Cashflow tile lost its top-3 categories the moment "Spese per categoria" existed.
- **Every sentence on the page is generated by rules in `lib/utils/overviewNarrative.ts`**, never typed in a
  component: `buildOverviewVerdict` (headline + tone + sentence) and the `describe*` tile readings return a
  `Narrative` (segments with `mono`/`sign`) rendered by `NarrativeText`; the verdict itself by `PageVerdict`
  (`components/ui/page-verdict.tsx`, `ariaLabel` names what it judges). The one rule that must never be relaxed:
  **a falling month is blamed on the market only when `marketEffect < 0`** — when the market gained and the total
  still fell, the cause is the user's own flows and the headline says "nonostante il mercato". A missing input drops
  its clause (no prior snapshot → no monthly clause, no income → no savings clause), never a placeholder.
- **And never on the market ALONE when something else weighed more** (2026-09-11). Why: a month of 2026-09
  fell with the market at about a fifth of the drop — the rest was the capital-gains tax the broker withheld
  on a sale, which in regime amministrato leaves the account the day of
  the sale with no cashflow row — and the headline said «il mercato ha pesato». The cause of a falling month is ONE
  decision for three verdicts, `resolveDeclineCause` in `lib/utils/periodSales.ts` (Panoramica, Patrimonio, the
  periodic email): `despite-market` (market ≥ 0) · `taxes-over-market` (the estimated tax on the month's sales ≥ the
  market loss: «il mercato ha pesato, le tasse sulle vendite di più») · `market-and-taxes` («e con lui le tasse sulle
  vendite») · `flows-over-market` (no taxed sale, but Δ − market outweighs the market: «più per le uscite che per il
  mercato») · `market` · `unknown`. The sentence closes on the split, always when both halves exist
  (`describeOwnFlowsSplit`: «Di quel movimento, −1079 € viene dal mercato e −3859 € dai tuoi movimenti», exact by
  construction), then on the sale (`describeSales`: «Hai venduto Vanguard per 39.052 € con una plusvalenza di
  15.726 € e pagato circa 4089 € di tasse» — «pagato», never «pagherai»: the withholding is already gone; «circa»
  because it is ESTIMATED). The words live in `lib/utils/salesNarrative.ts`, SDK-free, shared by the three.
- **Gains and losses in the same month are named apart** (owner, 2026-11-25): «Hai venduto 2 strumenti per 50.000 €:
  1600 € di plusvalenze, su cui hai pagato 250 € di tasse, e 1500 € di minusvalenze.» — the summary carries
  `realizedGains`/`realizedLosses` (sell by sell, payload version 27), and the net alone beside a tax paid on the
  gains read as a rate past 100%: the broker taxes a fund's gain at the sale, a stock's loss goes to the zainetto and
  offsets nothing of it. One side alone, or a payload without the fields, keeps the net sentence.
- **`monthSales` is the month's sells from the trade ledger** (`summarizePeriodSales`, payload version 16): each sold
  instrument's ledger is replayed WHOLE (`replayTransactionsWithEffects`, so the realized P&L stands against the PMC
  at the sale), the sells inside the Italian month are summed (proceeds net of fees, realized gain) and the tax is
  `max(gain, 0) × taxRate / 100` — `null` for an instrument with no `taxRate`, and then `null` for the total too
  (a missing input is never printed as «0 € di tasse»); a loss carries no tax; no loss compensation. A ledger that
  fails to replay is counted (`brokenLedgers`) and skipped, a failed read costs the sales clause and never the page.
  The service reads the ledger through `getAssetTransactionsAdmin` (its writes already invalidate the overview).
- **Testing Italian copy: `Intl('it-IT')` puts a no-break space before `€` and leaves four-digit amounts
  ungrouped** (`4120,18 €`, not `4.120,18 €`). `__tests__/overviewNarrative.test.ts` flattens the nbsp through a
  `plain()` helper and writes expectations the way the screen prints them — do not "fix" the formatter.
- **`topMovers` / `marketEffect` are MARKET return, never the user's flows.** `computeTopMovers` sums the per-asset
  price effect `q_prev × (u_curr − u_prev)` from `attributeSelectedChange` (the same split Storico uses) — or, for an
  instrument TRADED in the month, the ledger reading of § *The market counts the month's trades* — and returns `[]` when the previous snapshot has no `byAsset` — a class-value delta cannot tell a purchase from a
  price move, and a digest that calls a cash-for-crypto swap "Liquidità −14.110" is describing trades, not returns.
  `marketEffect` is `null` when not attributable, distinct from a measured `0`. Every class with an effect ≥ 1 € is
  listed, largest first (no top-N cut). **Pension funds are their own "Previdenza" line** (`PENSION_BAND_KEY`, like
  Storico's band — folded into Azioni/Obbligazioni through `composition` their return disappears) and measure
  **`Δvalue − contributions registered since the previous snapshot`** (attributed by `valueEffectMonth`, exported from `pensionReturn.ts` for exactly this, on the ITALIAN month since 2026-12-29: the server lives in UTC), from
  `pensionReturnStartMonth` (or the first recorded contribution) onwards and 0 before — the service reads
  `pensionContributions` only for a holder of a fund, by literal collection name because
  `pensionContributionReads` top-level-imports the client SDK. Known blind spot: cash and other price-1 assets never
  show a market effect. **Real estate is measured gross of debt** (`quantity × byAsset.price`, never the net `totalValue`) — on the net value a mortgage
  instalment read as a gain such as "Immobili +1.000" with the house worth exactly the same.
- **An in-flow `<svg>` with `height: 100%` inside an auto-height flex box resolves its height from its own
  viewBox ratio** (width × H/W — hundreds of pixels), which is what made the hero sparkline explode the grid row.
  Stretch a `preserveAspectRatio="none"` chart by positioning the SVG `absolute inset-0` inside a `relative flex-1
  min-h-[…]` box, never with `h-full` alone. **`PeriodSelector` has no intrinsic width** (`flex-1` buttons): in a flex
  row give its wrapper an explicit width or the labels collapse into one word.
- **`PageHeader variant="compact"`** collapses the desktop header to one line (eyebrow · title · description) for
  pages whose real headline is in the content; the mobile sticky navbar is unchanged. Since 2026-09-29 that line
  also carries the page's freshness reading («Aggiornato alle 08:00, sto rileggendo…») while a payload restored from
  the persisted cache is being reread: on the overview's OWN minute (`DASHBOARD_OVERVIEW_STALE_TIME_MS`), and dated
  by the older of the read and the payload's `freshness.updatedAt` — a materialised summary can be hours older than
  the request that fetched it, and the reader is told that age, not the request's (doc/guide/stati.md § The fourth
  reading).
- **`SavingsRateBadge` is once per calendar month per account**, recorded in localStorage through
  `celebrationUtils` under `savings_rate_{ownerId}_{YYYY-MM}` — a sessionStorage flag dies with every new window and
  re-greets the user on every login. The decision is pure (`lib/utils/savingsRateBadge.ts`); the effect defers its
  `setVisible` with `setTimeout(…, 0)` (react-hooks/set-state-in-effect). **`reducedMotion` is NOT part of that
  decision** (removed 2026-09-01): it used to suppress the badge outright, so a reader who asked the OS for stillness
  was never told their savings rate. It governs the entrance transition only, in the component.
- **`useCountUp` is a state machine, settled during render** (2026-09-06, `lib/utils/useCountUp.ts`): every jump branch
  (null, the once-latch, a zero target, reduced motion, start = target) is decided by the pure `settleTarget()` and only
  the rAF ticks write. Two readings changed, neither a bug: the first frame shows the start value instead of `null`, and
  a `null` target hides the stale number on the same render. A tick queued before a newer target's cleanup is dropped
  by the writer's own guard.

## The figures in the HTML (2026-12-30)

The document of `/dashboard` carries the TOP of the page on the reader's own figures — header, verdict, strip — over the skeleton of
the rest: on `4g-lento` the first figure arrives at about 1,2 s instead of 4,1 (doc/guide/velocita.md § Le sessioni della velocità). The only
page that does (owner, 2026-12-05); the whole payload travels with it.

- **For whom the server renders** (`readPanoramicaSeed`): three guards, or `null` and the page waits for Auth as every other does. (1) The
  session cookie (doc/guide/server.md) names the same uid as the VIEWER half of a second cookie, `nwt-active-account` =
  `<viewer>:<owner>`, which `ActiveAccountContext` writes and, unlike the session's, can delete by itself: a sign-out made offline leaves a
  browser to which the server renders nothing. It is a request, never authority. (2) The OWNER half is authorised at every render by
  `canAccessAccount`, the API routes' own test: a grant taken away counts at the next document. (3) Reading the cookies makes the answer
  `private, no-store`, for the document and for the router's request alike.
- **The stage and the page say the same words**: `composeOverviewFirstScreen(overview, now, name)` composes header, day, words of the
  month, verdict and strip for both, on the same instant (`openedAt` = the server's `renderedAt`). A payload that lands LATER is read on the
  clock of then: on the opening's, a tab left open across a month's end would say «a gennaio» of the running month.
- **Where each piece lives** (`PanoramicaClient.tsx`): THE page is in the route group's LAYOUT (`PanoramicaGate`), above the boundary;
  `page.tsx` and `loading.tsx` render a carrier (`PanoramicaSeedCarrier`) that draws the stage, or the wait, until the page is there, and hands the
  payload to the query cache. With the page inside the two of them, the server's answer mounted a second one: the hero counted again from zero
  and the curve was missing for a frame (515 elements of 663 changed on the way; 0 since: a throwaway script, 2026-12-30, four widths; what holds it is the click's test in
  `e2e/overview.seeded.spec.ts`, texts and curves at 1440). Beside the page the carrier stays as an empty box, and before it: the router scrolls to
  the top of what the route itself draws, and with nothing there a click from a page scrolled down opened this one half way.
- **On a document**: the stage while Auth resolves; then the payload enters the query cache and only after it the page
  mounts, fresh, so it asks nothing. The verdict does not enter a second time (`fromStage`) and nothing above the tiles moves, at any width
  (`watchVerdict` reads every frame). If the SDK has nobody, the wait, and the session is removed; if somebody else, their page, nothing of the seed.
- **The stage has no control**: the strip's cells and «Il perché» are words, in the boxes of the buttons the page puts there. On a phone
  the verdict is already cut as the page cuts it (`PageVerdict.restHeld`; owner, 2026-12-30: whole, the figures jumped up by half a screen).
  While no step of «Primi passi» is done it has no strip and the sentence is whole, as the first-run screen.
- **On a click inside the app nothing waits for the server** (owner, 2026-12-06), once the shell has prefetched (2026-12-31:
  after the page is quiet for a second, doc/guide/velocita.md): the router lands on the prefetched layout
  and `loading.tsx`, and the page is there from the browser's copy; the server's answer refreshes the figures of that same page. A page once shown never
  goes back to the stage.
- **A server render is written once, and never over a later payload** (`shouldWriteSeed`): «back» mounts the router's kept copy of the page,
  with the figures of then; written again they would be dated «now», over a change made meanwhile. A kept copy that never reached the cache (its answer
  landed after the reader had left, or they left before Auth answered) is not written on the way back either (`gates` in `PanoramicaClient.tsx`): it
  may be older than a change made meanwhile, and the page goes by its own copy's freshness, or asks.
- **An answer that breaks off half way** (a connection that drops, a function stopped at its limit) costs the figures, not the page:
  `AnswerBoundary` (`PanoramicaClient.tsx`) puts in its place what `loading.tsx` draws, and the page beside it goes by its own copy's freshness, or asks. It starts
  anew at the next visit: a `router.refresh()` on the spot, which nothing calls today, would find it still broken. Without it the error climbed to Next's
  root and the whole app gave way to «This page couldn't load» (2026-12-30, seen on the build).
- **The route group** `(panoramica)` keeps the `loading.tsx` to this page (beside the layout it would wrap every dashboard route). Its
  `layout.tsx` also brings the page's code once: imported by the page and by the boundary alone, the bundler shipped it twice (36 KB gz).
- **Rollback**: `NEXT_PUBLIC_SERVER_SESSION=false` and a redeploy. The route goes back to a prerendered wait.

## The materialized summary — one round, written after, fresh for the day (2026-10-03)

- **A recompute is ONE round of reads** (`readOverviewInputs` in `dashboardOverviewService.ts`): assets, snapshots,
  settings and goals in a `Promise.all` — any of them failing rejects the route, as always — launched TOGETHER with an
  `allSettled` of the pension contributions, the trade ledger, the two months of expenses and (since 2026-12-14) a
  one-document probe of the expenses ever (`hasAnyExpense`, `limit(1)`, no index). Never in series: with
  the functions and Firestore an ocean apart each stage is ~100 ms. The contributions are read speculatively (an empty
  query for an account without a fund), but a failed read REJECTS for a holder of a fund, as before (owner's call):
  degrading to «no contributions» would print every euro paid in as the fund's market return — a wrong figure, not a
  missing clause. The ledger degrades to «no sales clause», the expenses to `expenseStats: null`, the probe to no
  `flags.hasExpenses` key, each with its warn.
  Pinned by `__tests__/dashboardOverviewService.test.ts` → *one round of reads…* (a held `assets` read with every
  other read already in flight).
- **The first steps' flags** (2026-12-14, source version 28): `flags.assetDocCount` (every asset document, quantity 0
  included), `instrumentDocCount` (the ones that are not a `loan`), `instrumentHeldCount` (of those, quantity `!== 0`:
  a current account in the red is held), `snapshotCount` (every stored monthly snapshot, the test ones too) and
  `hasExpenses` (a row of any type, ever — an income and a transfer count; categories are not read). All optional,
  and **absent = unknown**: an older summary, a restored cache, a failed probe (the Admin SDK refuses `undefined`, so
  the key is left out). `lib/utils/primiPassi.ts › resolvePrimiPassi` turns them into the three steps (instrument ·
  first cashflow row · snapshot) and `nothingRecorded` (no asset document AND no snapshot), `null` when any flag is
  absent — every reader then renders as before, so no `PERSIST_CACHE_VERSION` bump. On `nothingRecorded` the verdict
  reads `NOTHING_RECORDED_HEADLINE` / `NOTHING_RECORDED_SENTENCE` (plus the savings clause when the month has one; the
  Assistente's free question reads the same, `toNoContextVerdictInput`) and `PatrimonioTile` «Nessuno strumento
  registrato.» (the Panoramica passes `nothingRecorded`; the landing and Patrimonio never do). With
  `hasExpenses === false` the Cashflow tile reads «Nessun movimento registrato.», its row's aside «nessun movimento
  registrato» and its closed answer nothing. No new invalidation: the writers of assets, snapshots and expense rows
  already invalidate the summary whatever the row's date. `shouldShowPrimiPassi` and `PRIMI_PASSI_AUTO_END_SNAPSHOTS`
  are the rule of the «Primi passi» tile (2026-12-15, `usePrimiPassiTile`; doc/guide/primi-passi.md § La tile). Tests:
  `__tests__/{primiPassi,patrimonioTileNothingRecorded}.test.*`, the first-steps block of
  `dashboardOverviewService.test.ts`, the block «an account with nothing recorded» of `e2e/overview.spec.ts` (the
  `dropFlags` option of `patchOverview` serves a payload without the five flags).
- **The rule below is every page summary's, not the Panoramica's own** (2026-12-29, `lib/server/materializedSummary.ts` over the kinds of
  `lib/services/pageSummaryKinds.ts`; Storico and, the same day, Analisi: doc/guide/storico.md and cashflow-analisi.md § The summary stage): the freshness, the write under a
  precondition and the invalidation are written once; the two helpers `invalidateDashboardOverviewSummary` (client) and
  `invalidateDashboardOverviewSummaryServer` keep their names and mark EVERY kind stale, so a writer never chooses a page.
- **The summary is written AFTER the response** (`after()` of `next/server`, which keeps the function alive until the
  write settles) and only if nothing touched the document since the read that found it stale: `update(…, {
  lastUpdateTime })` on an existing document, `create` on a missing one. Firestore refuses the write (codes 9 and 6,
  logged as `info`) when an invalidation landed during the recompute — with a summary fresh for the day, a plain `set`
  with `invalidatedAt: null` would erase that mutation for hours (the 5-minute TTL used to hide it). Verified on the
  emulator on 2026-10-03: read → invalidation → stale `update` refused, the invalidation kept, the same write with the
  current `updateTime` accepted.
- **Fresh = same Italian day, at most 6 h, never after an invalidation** (`isPageSummaryStale(summary, kind, now)`;
  `DASHBOARD_OVERVIEW_SUMMARY_TTL_MS` = 6 h). The DAY test is the one nothing else can replace: the payload reads
  «today» (the current and previous month, the month-end projection, what is still scheduled) and nothing writes at
  midnight — computed at 23:50, it is yesterday's at 00:10 (the test of that case went red with the day test removed).
  The 6 h are the safety net for an input no invalidation sees; the daily snapshot cron (18:00 UTC) invalidates every
  account anyway.
- **The rule that makes the day-long freshness true: every write to an input of the payload invalidates the summary**
  — assets, snapshots, the settings fields a payload reads (`settingsAffectPageSummaries`: the Panoramica's five and the
  `cashflowHistoryStartYear` of Storico and Analisi, a checklist
  comment in `assetAllocationService.ts`), `goalBasedInvesting`, pension contributions, the trade ledger and the
  expense rows (name, type, amount, date, category). On 2026-10-03 a grep of every writer found five that did not,
  all fixed that day: the category cascades of `expenseService` (rename, type change, reassign, clear, move; the
  subcategory reassign since 2026-12-29, when Analisi's summary began to read it), a dividend income row NOT credited to an account
  (create, edit, delete — the delete marks it right after its transaction since 2026-12-29: the write that follows may fail), the two goal writers (`saveGoalData`, `appendInvestmentGoal`), the settings predicate (3 of
  the 5 fields: it held only because Impostazioni always sends the stamp duty) and the pension contribution record
  (invalidated before the record existed). A new writer of an input owes its invalidation in the same commit.
- **The request time is ONE `now`, from the freshness test to the payload** (2026-10-03): `getDashboardOverview`
  takes it and hands it to the readers, the expense stats and `buildLiveOverviewPayload` — a function of the recompute
  never reads its own clock, or a request across a month's midnight builds half its payload on each month. Pinned by
  `__tests__/dashboardOverviewService.test.ts` → *reads the current month from the request time…*, which asserts on
  the ARGUMENT of `getItalyMonthYear`: that file mocks it to April, so an assertion on the payload stays green with
  the defect in.
- **`Server-Timing`**: `auth;dur, db;dur, compute;dur, total;dur, source;desc=materialized|recompute`. `db` sums the
  summary read and the round of reads; `total` runs from the handler's first line to the header, so the auth and the
  tiny rest are inside it; the write after the response is in none of them. In production: DevTools → Network → the
  `overview` request → Timing → *Server Timing* (a recompute made for the HTML of `/dashboard` is not there: it is inside the document's own wait). On the emulator (2026-10-03, the mirror, dev server): a recompute
  `db` ~45 ms, `compute` ~2, `total` ~50; a materialized read `total` ~7. The route's wall time in recompute went from
  a median of 105/97 ms to 58/57 ms with the payload identical to the byte. The functions run in `fra1` since 2026-10-04 (`vercel.json` → `regions`, SETUP.md § Function region); no production reading was taken (owner, 2026-10-04).

## The critique of 2026-09-13 — what changed and why

- **Every subject the driver clause can name is in `CLASS_SUBJECTS`, the pension band included** (`overviewNarrative.ts`).
  The market digest lists the pension funds as their own line (`PENSION_BAND_KEY`), so the top mover can be that key —
  and when it was, the verdict printed «e pension hanno fatto il grosso del lavoro». A key the map does
  not know DROPS the clause (the Narrative Honesty Rule), never prints the key with a guessed verb; the test walks
  `ASSET_CLASS_SEQUENCE ∪ {PENSION_BAND_KEY}`. The Cashflow tile's «Ad agosto» / «come ad agosto» (not printed over a previous month at zero or below when the two differ, 2027-01-02) come from
  `atPreviousMonth` in the same module — no component types a preposition.
- **The tax on a sale is named in the HEADLINE when it explains the drop** (owner's call): `resolveDeclineCause` has a
  seventh cause, `taxes-despite-market` — the market gained and the estimated tax is at least half of the whole drop
  (`Δ = market + own flows`, so a caller without the own-flows half, the email, cannot reach it) — and
  `declineHeadlineTail(cause, sales)` prints «per le tasse sulla vendita di VWCE, non per il mercato.» (the instrument
  when the period sold exactly one). The sentence then puts the sale right after the variation, before the savings
  rate, and drops the market-vs-flows split the headline made redundant; Patrimonio's verdict follows the same rule.
  Tone stays `warning`: the market did not lose.
- **A category row is a button that opens its Scheda on Analisi** (`/dashboard/analisi?focusType&focusCat`, the three
  flat params the Scheda writes itself). The type travels in the payload — `DashboardOverviewCategoryAmount.expenseType`,
  source version 17 — because a category has ONE type and the deep link needs it; a row from an older payload stays a
  row. The two category tiles read the concentration through `rankingFromOverview` → `describeCategoryShare` (the
  words Tracciamento uses), and close on «Tutte le categorie in Analisi.»; Composizione closes on «Il piano in
  Allocazione.» — the Panoramica links to the page that owns the depth and has no «Dettaglio» of its own (owner's call).
- **The sparkline period is the shared `SegmentedPill`, `semantics="radio"`** (`PeriodSelector.tsx`): it picks a value
  the chart reads, so no tablist; roving tabindex, 14px labels, 44px of height under `desktop:`. The primitive's
  inactive label is `text-foreground/70` since the same day — `text-muted-foreground` on `bg-muted` measured 4,34:1.
- **`RankedRows`' label column is a share of the row (42%, floored), the bar takes the rest** (`components/ui/ranked-rows.tsx`):
  a fixed 92px column cut «Stipendio Paolo» to «Stipendio Pa…» at every width while the bar grew to 210px, and
  the rows of one list must share one track. The third desktop row is 4 · 4 · 4: at 3 columns the income tile could
  not hold a label, a 40px bar and two figures. Costi's «Pesano di più» follows the figures (`mt-4`), not the tile's
  bottom: pinned, it left ~110px of nothing whenever a taller tile shared the row. Its two figures share a row while both fit and wrap when they do not (beside
  Obiettivi a cost of four digits ran past the padding until 2026-12-30).
- **The light chart palette holds the dark hue bands** — doc/guide/temi.md § The default theme's light slots hold the dark hue bands.

## A month the tax kept flat (2026-09-19)

- **A month that did NOT fall can still be the tax's story** (owner's call): `resolveTaxedGrowth` in
  `lib/utils/periodSales.ts` — tax ≥ Δ (the tax took at least half of the gross growth Δ + tax) → `flat` below
  `FLAT_PERIOD_PCT` (0,5%) or `eroded` above, and `taxedGrowthHeadline` prints «Settembre è in pari: le tasse sulla
  vendita di VWCE si sono prese la crescita.» / «… cresce, ma … più di metà della crescita.» Tone `warning`. It needs only
  Δ and the tax, so the email reaches it too; on Patrimonio it outranks the «massimo storico» headline. The sale then
  leads the sentence (`taxIsTheStory`), exactly like `taxes-despite-market`.
- **An immaterial tax is not named** (owner, 2026-11-16): a sale's estimated tax counts in the verdict only when
  `isMaterialSalesTax` (`lib/utils/periodSales.ts`) — the same max(100 €, 5% of the change) as `isMaterialAmount`,
  the one threshold `isMaterialOtherChange` now delegates to. Below it `resolveDeclineCause` and `resolveTaxedGrowth`
  ignore the tax, `describeSales` drops «senza, il mese avrebbe fatto …» and `saleCarriesMonthSplit` tells the
  Panoramica and Patrimonio to print the ordinary month split instead.
- **A taxed sale carries the split itself**: `describeSales(sales, split)` closes on «: senza, il mese avrebbe fatto
  +4213 € (…)», the parts of § *The market counts the month's trades* summing to Δ + tax, and `describeMonthSplit` is
  printed only when there is no tax to take out. The email keeps its own three-part split and calls `describeSales`
  without the counterfactual. A taxed sale carries the split itself («senza, il mese avrebbe fatto …»), replacing
  `describeOwnFlowsSplit` (the two-part split of 2026-09-11 above, no longer in the code).
- **`monthSales.purchases`** (source version 18): every BUY of the month on any instrument, fees included, migration
  baselines excluded, `null` when none — «Nello stesso mese hai comprato 6 strumenti per 34.304 €» (`describePurchases`).
  A fact beside the sale, never «con la vendita hai comprato»: the ledger cannot tell which money paid.
- **The driver clause names the MARKET's mover**: «sul mercato hanno spinto soprattutto le criptovalute (+726 €)»
  (Patrimonio, since 2026-10-14 a sentence of its own: «Sul mercato ha spinto soprattutto WBIT (+726 €).»). «Hanno fatto il grosso del lavoro» read as the month's cause
  and credited +726 € to a month of +124 €.

## The market counts the month's trades (2026-09-19)

- **An instrument with a BUY/SELL after the previous snapshot's month reads its market from the ledger**
  (`tradeAwarePriceEffect` in `lib/utils/dashboardOverviewUtils.ts`, fed `monthTrades` by the service's
  `tradesAfterSnapshot`, source version 19): `Δvalue − net money in − unexplained quantity × today's unit value`, with
  money in = Σ buys (q × priceEur + the fee no row carries) − Σ sells (q × priceEur − the fee no row carries)
  (`tradeMoneyIn`, `feeOutsideCashflow`, 2026-11-12: a fee with its spending row is in the savings, not in the market).
  A held quote gives the old `q_prev × Δu`, a bought one `q × (u_now − p)` less a legacy fee, a sold one
  `q × (p − u_prev)` less a legacy fee, and a position closed in the month is
  still measured. Why: `q_prev × Δu` gave 0 to the quotes bought in the month, and in a month of 2026-09 that
  parked their price change in «dai tuoi movimenti», which the owner read as income − expenses. Pinned by
  `__tests__/dashboardOverviewUtils.test.ts` → *the month's trades, read from the ledger*.
- **A quantity no BUY/SELL explains stays OUT of the market**: a migration baseline written in the month, a correction
  (a split is told apart and is no market, 2026-12-19: doc/guide/registro-operazioni.md), a quantity typed by hand move no money the ledger knows, so they are valued at today's price and land in «altre
  variazioni». Pension funds and hand-valued property keep their own rules. A failed ledger read leaves the digest on
  `q_prev × Δu` (a warn in the log, the sales clause gone).
- **The month's split is market · savings · the rest**: `describeMonthSplit` / `monthSplitParts` in
  `lib/utils/salesNarrative.ts` — «Di quel movimento: +3980 € dal mercato, +1180 € risparmiati, −1040 € di altre
  variazioni.», the same three parts inside the taxed sale's counterfactual. «Risparmiati» is income − expenses ALREADY
  happened (negative: «spesi oltre le entrate»); «altre variazioni» is the exact residual (interest, balances corrected
  by hand, hand-valued holdings, expenses not recorded), said only when MATERIAL — `isMaterialOtherChange`: at least
  max(100 €, 5% of the change being split) (owner, 2026-09-19). Below that it is timing, not a cause: settembre 2026's
  +150 € was card spending not yet debited (a credit card leaves the account the month after its rows), a debt balance
  corrected by hand and 3,64 € between the estimated and the withheld tax — so the two named parts may not add up to
  the total by a few euro. Without the cashflow the second part says what it holds: «tra risparmio e altre variazioni». Patrimonio takes the same `savings` from the same payload.
  The split reads «dal mercato · risparmiati · di altre variazioni» on the savings already happened, the last only
  when material (`isMaterialOtherChange`: max(100 €, 5% of the change) — below it is card-debit timing, not a cause;
  shared with Storico).
- **The user's money outside the cashflow has its own name** (owner, 2026-10-14): the payload's `monthFlows`
  (`computeMonthFlows`, source version 21) carries the pension contributions since the previous snapshot — the same
  ones the market takes out of a fund — and the principal repaid PER DEBT, by the name of its asset, and the split
  names them between the savings and the residual: «+2100 € dal mercato, −1500 € spesi oltre le entrate, +300 € di
  debito rimborsato (Mutuo), +1800 € versati nel fondo pensione», two debts as «+450 € di debito rimborsato (Mutuo
  +300 €, Prestito auto +150 €)», a debt that went up «di nuovo debito». Both are flows: signed, never coloured. Why:
  a month read «+1800 € di altre variazioni», which were exactly the month's TFR, employer and
  voluntary contributions, and looked like an error. The rules are Storico's Driver's (`pensionPaidInAcross`,
  `debtRepaymentsBetween` in `lib/utils/marketEffect.ts`), measured against the LIVE portfolio like the market; a
  property's legacy debt is credited to the loan that finances it (`financedAssetId`), so the migration month of
  2026-10-10 reads one debt that crossed from the house to its loan (net 0), not −X and +X.
  Patrimonio's verdict and the periodic email name the same two parts (doc/guide/email-pdf.md). Pinned by
  `__tests__/{monthFlows,salesNarrative,overviewNarrative,patrimonioNarrative}.test.ts`.
- **Every part of the month stands on the LIVE portfolio** (owner, 2026-12-16; source version 29): `variations.monthly` and
  `.yearly` are measured on `metrics.totalValue`, never on the month's stored snapshot. Until then, with a snapshot of the
  month in place — every day after the first cron — the change was last evening's while the hero, the market and the savings were
  today's, so a spending of the day read as «+3000 € di altre variazioni» (invented figure) until the evening. An account whose only
  baseline is the month's own snapshot keeps the year at 0. During the day the change can differ from Storico, which stays on the
  snapshots.
- **The residual has names** (owner, 2026-12-16; `residualParts` in `salesNarrative.ts`, fed by `monthFlows.pending` and
  `monthFlows.unexplained` from `computeMonthFlows`): first the rows the accounts have not followed yet — dated up to today, linked
  to an account, still `balancePending` until the evening settlement or «Crea snapshot» —, «+3000 € di spese di oggi non ancora
  uscite dai conti» («di oggi» only when every one is dated today; an income reads «−2000 € di entrate … non ancora arrivate sui
  conti»); then Storico's own parts, «di fondo pensione non tracciato», «di quantità fuori dal registro», «di saldi dei conti che
  le righe non spiegano» and «di valore degli immobili» (Storico's `otherProperties` since the same day): a mortgage paid to the seller
  raises the house with no row, and no account holds it. The accounts are the remainder, computed in the sentence, so the parts add up by
  construction. Each is said only when material (`isMaterialOtherChange`); «di altre variazioni» survives for a sum of small parts
  that is material together, and for a payload without the breakdown (the expenses not read, an older summary). Patrimonio prints the
  same words. Pinned by `__tests__/{salesNarrative,monthFlows,dashboardOverviewService}.test.ts`.
- **The verdict's savings rate is what has already happened** (owner's call): `resolveLivedCashflow` in
  `overviewNarrative.ts` subtracts `expensesScheduled` and the new `incomeScheduled` — Tracciamento's `settleTotals` —
  and names the calendar beside it: «Hai messo da parte il 45% delle entrate finora (altri 1297 € di spese in
  calendario)». The old rate counted rows dated after today (17% against 45% already saved, the same day). A payload
  without `incomeScheduled` gets no lived reading (`null`), never half a subtraction.
- **Below the savings floor the lived part speaks in euros** (2026-11-12, `readSavings`, AGENTS.md § Shared Constants):
  a deficit so far reads as a signed saving — «Finora hai messo da parte −497 €: le spese superano le entrate» — and
  spending without income as «Nessuna entrata finora, 500 € di spese», an income below zero as «Finora hai messo da parte
  −1310 €: le entrate sono sotto zero» (2026-12-27); then, when the calendar holds rows, how it
  closes the month: «; con il calendario (2600 € di entrate) il mese chiude all'81%» (`describeCalendarClosing`, the
  article from the figure as printed — The Comma Rule —, or «chiude a −X €» below the floor). The headline's
  «spese oltre le entrate» reads `spendingExceedsIncome` (the deficit, not `savingsRate < 0`); the Cashflow tile's
  reading `describeCashflow(readSavings(…))` says «Speso più di quanto è entrato.» for a deficit and nothing without
  income; its caption prints «— · 0,01×» below the floor. **Every «messo da parte» takes its article from the figure as
  printed** (The Comma Rule, `savedArticle`, 2026-11-14 — «il 81%» until then): «l'81% delle entrate finora», «Messo da
  parte l'8%», «il» before a negative rate («il −12%»). The Assistente keeps the Panoramica's sentence for its
  no-context verdict (`__tests__/assistantNarrative.test.ts`). Pinned by `__tests__/{overviewNarrative,overviewSummary,cashflowTile}.test.ts(x)`
  and the «savings floor» test of `e2e/overview.spec.ts`.

- **«Intestatari» is a ring on «Valore» and on «Carico»** (2026-11-15; The Ring Rule, 2026-11-12): the tile is Patrimonio's
  (`IntestatariTile`, its rule in doc/guide/patrimonio.md, the builder `lib/utils/ownershipRing.ts`). Here as on Patrimonio every chart slot is also a class's, so the owners share hues with «Composizione»'s ring on
  the same page (declared). The closed row's answer and the payload are unchanged.

## Composizione mobile

The second page composed for a small screen (2026-10-11, PR #452; its spec, retired the same day, is in `git log -- doc/mobile/`; the primitives and the sample page are Hall of Fame's, doc/guide/hall-of-fame.md § Composizione mobile): below `desktop:` the page is composed, at 1440 it is the page above with three declared additions. The rules are DESIGN.md's (§ 5 → Small-Screen Composition: The First-Screen, Lifted-Figure, Closed-Row and Binding-Clause Rules); here is what this page does with them.

- **THE tile**: Patrimonio (`PatrimonioTile`, id `panoramica-patrimonio` = `OVERVIEW_PATRIMONIO_ID`), right after the verdict in the DOM and open at every width, never a row (THE tile stays outside the sections controller, DESIGN.md → The First-Screen Rule: it is not in `OVERVIEW_SECTIONS`); what it hides below `desktop:` is under Lifted blocks.
- **The first closed row ends UNDER the pill at 390** (owner, 2026-10-11: THE tile with no curve left to yield, the first closed row under the pill is recorded `false` with a `raisedBy` — DESIGN.md → The First-Screen Rule; the register in doc/guide/prima-schermata-registro.md): on the budget's fixture the pill starts at 767 and Sintesi ends at 858 (2026-12-23: the verdict 144px with the strip on one row, THE tile 466; on 2026-10-11 they were 198 and 442 — hero 66, the «Andamento» row with the 44px picker 74, the curve 120, the labels 15, the count line 48 — and Sintesi ended at 879). Neither the curve (120px is the floor it yields to, The First-Screen Rule) nor the labels (−38px at most) could close the gap: `perf/mobile-budget.json` registers `firstClosedRowAbovePill: false` at 390 with its `raisedBy`; `e2e/overview.mobile.spec.ts` holds what is true — the title, the verdict and the period picker above the pill, the first row after THE tile.
- **The strip** (`selectOverviewStrip(overview, words)`, `lib/utils/overviewSummary.ts`): «Questo mese» (every «questo mese» and «da inizio anno» of the page, its asides and empty copies included, comes from `overviewMonthWords`: «A dicembre», «Nel 2026» on a payload restored from then) → `variations.monthly.value`, two decimals, opens «Il perché»; «Da inizio anno» → `variations.yearly.percentage`, two decimals, opens THE tile — the tile never closes, so the cell sets the curve on `'YTD'`, scrolls to `#panoramica-patrimonio-andamento` after the commit (the tile itself without a curve) and lands the focus on the checked period (`PeriodSelector` untouched); «Messo da parte finora» → the verdict's rate (`resolveLivedCashflow`, else the whole month), `Math.round`ed once as the sentence rounds it (2026-10-10: −12,5 is «−12%» in both, `Intl` alone would say −13) — or, below the savings floor with a lived reading, the deficit as `signed-currency` («−497 €», the sentence's figure, 2026-11-12), and the reason «spese oltre le entrate» without one (`savedSoFarFigure`) —, opens the Cashflow row, which keeps the WHOLE month beside it. Every cell carries `decimals`, so a cell prints EXACTLY what the sentence prints (`__tests__/overviewSummary.test.ts` holds the identity); a `null` prints its reason («nessuno snapshot prima di questo mese», «nessuno snapshot da cui contare l'anno» or «l'anno parte da 0 €» / «da sotto zero», «nessuna entrata finora» with a lived reading, «nessuna entrata nel mese» without); all three `null` → no strip. **The strip stays on one row with a four-digit variation** («+3000,00 €»; since 2026-12-23, `stripCellSpans`, DESIGN.md → Page Verdict — until then a value over nine characters took a row of its own); a `null` cell's reason («nessuno snapshot prima di questo mese») widens its cell by its length. The cells announce what they open from the controller's `eyebrows`, the page adding «l'andamento da inizio anno» and «il perché» for the two cells that open no row.
- **Lifted blocks** (THE tile hides what the strip prints — The Lifted-Figure Rule; `PatrimonioTile.liftedFigures`, `PatrimonioLiftedBlock = 'monthly' | 'yearly' | 'movers' | 'curve-end'`, `LIFTED_FIGURE_CLASS` = hidden below `desktop:`, the tablet included since 2026-10-16): the month's chip whole (its euro is the cell, its percentage is in «Il perché»), the year's chip whole — **and the year's euro, which nothing else prints, enters the sentence in brackets after the year's percentage** («+15,00% da inizio anno (+25.000,00 €)», The Lifted-Figure Rule; at 1440 a declared addition) —, the curve's right-hand label (the hero in compact form), and the «Mercato:» digest only when `verdictNamesMarket(input)` is true, i.e. the sentence names the market in words («dal mercato», the class that pushed most); when it does not (a sale with a net loss and a tax above zero skips the split and the counterfactual, and without a driver clause nothing says «mercato») the digest stays. «Massimo storico» stays; the hero is exempt (THE tile's hero is never lifted: The Lifted-Figure Rule); the chips' row hides whole when every chip in it is lifted. Below `desktop:` the curve yields to 120px (`max-desktop:min-h-[120px]`): the curve shortens, never the reading (The First-Screen Rule). The landing passes no `liftedFigures` and keeps every block; Patrimonio lifts its own with the same names since 2026-10-14 (doc/guide/patrimonio.md § Composizione mobile).
- **The rows and their aside, in DOM order** (`OVERVIEW_SECTIONS` in the page, ids `OVERVIEW_SECTION_IDS` — `panoramica-{primi-passi,sintesi,cashflow,composizione,costi,obiettivo,spese,entrate,asset}`; the page hands the controller the rows PRESENT through `resolveOverviewSections`, memoized on what the payload holds, since «Primi passi», Costi, Obiettivo and the two category tiles come and go with it): Primi passi «Prossimo: …» (since 2026-12-15, the FIRST row, present only while the tile shows; no landscape answer — the aside is the answer; doc/guide/primi-passi.md § La tile) · Sintesi «cosa è liquidabile» · Cashflow «entrate, spese e fine mese» / «nessun dato questo mese» · Composizione «per asset class» / «nessun asset» · Costi «stima annua» · Obiettivi «in corso» / «raggiunto» · Spese «le prime del mese» / «nessuna spesa questo mese» · Entrate the same / «nessuna entrata questo mese» («sotto zero questo mese» with an income below zero) · Asset principali «valore, peso, rendimento» / «nessun asset in portafoglio» · Intestatari «quote per persona» (since 2026-10-17, a full row after Asset principali, present only when the payload's `ownership` is not null — a held asset names a household member; its landscape answer the largest owner's printed share, «Marco 54%») (`describeOverviewAsides`, words only). All closed on a first visit (`defaultOpen` empty), no row ever `failed` (one payload: a failed read is the page's `ErrorNotice`, no row and no announcement). `TILE_ROW_CELL_CLASS` on their cells; `PageRest` right after THE tile's cell.
- **The first-run screen** (2026-12-15, DESIGN.md → The First-Screen Rule): while «Primi passi» shows and no step is «Fatto» (`firstRun` of `usePrimiPassiTile`), below `desktop:` the page is the verdict with no strip and no «Il perché», THE tile and «Primi passi» OPEN on a wide cell (`WIDE_CELL_CLASS`) — no «Il resto della pagina», no other row (`resolveOverviewSections` hands the controller none, `firstScreenOnly` in the page). In landscape the tile stands alone in the index. At 1440 nothing changes: every tile stays.
- **`binding` clauses and the `scope`** (title only, the headline-only cut of The Binding-Clause Rule, declared): the first sentence would restate the strip's euro of the month and percentage of the year, so in every month with a monthly or a yearly variation `buildOverviewVerdict` sets `leadLength: 0` and the whole sentence is «Il perché · {restLabel}» — `overviewRestLabel`: always «il patrimonio», then «il risparmio» (the savings clause), «il mercato» (the driver or the month's split), «la vendita» (a sale clause), closed by «del mese». **With neither variation** (owner, 2026-12-06) the first sentence, «Il patrimonio vale …», stays under the title: no cell of the strip prints the total. **A taxed sale is one line under the strip** (2026-12-23 — before: the cut went after the sale when the headline blamed the tax, and in every other taxed month the paragraph stayed whole): the tax figure «pagato (circa) N € di tasse» and the counterfactual «senza, il mese avrebbe fatto…» are `binding` segments of `describeSales` (even at zero tax; proceeds, gain, a loss and a missing rate are not), they wait behind «Il perché» with the sale, and `describeSalesBindingLine` stands for them — «Tasse sulla vendita: circa 4000 € · senza, il mese +4200 €», «sulle vendite» with more than one instrument, no «circa» on a tax typed from the statement, no second half when the tax is immaterial (`isMaterialSalesTax`) or the market effect is not measured, never the instrument's name (its length has no limit). The page composes the model (`composeClosedVerdict`, DESIGN.md → The Binding-Clause Rule), except with nothing recorded (`nothingRecorded`): that sentence is an empty state's instruction and stays whole even when a Cashflow row already fills a cell of the strip. The «Questo mese» cell opens «Il perché»; with nothing behind the title it puts the focus on the verdict's box (`OVERVIEW_VERDICT_ID`, `tabIndex={-1}`). The Assistente renders the same verdict model through `PageVerdict` directly (`AssistantPageClient.tsx`), without `restCollapse`: whole. No `scope`: `OverviewVerdict` passes none.
- **The calendar is a caption at every width** (The Scheduled-Is-Not-Spent Rule, DESIGN.md → The Binding-Clause Rule): the verdict's clause («altri 350 € di spese in calendario») stays with the rate behind «Il perché», and every figure that CONTAINS the calendar declares it under itself — Entrate and Spese of the Cashflow tile (`describeScheduledCaption`: «di cui 350 € già in calendario, entro il 30», the words of `scheduledSentence`, a caption without a verb; nothing under one euro), «Risparmio» (`describeScheduledNetCaption`: «di cui 350 € di spese e 2456 € di entrate già in calendario, entro il 30», or one side), the two category tiles under their reading (`scheduledCaption`, their aside's total holds `expensesScheduled`/`incomeScheduled`). The landing has nothing scheduled and shows no caption.
- **The zero is unsigned** (a figure that prints as zero takes no sign and no sign colour: AGENTS.md § Layout and Color Tokens): `signedCurrency`/`signedPercent` print «0,00 €» and «0,00%» without sign or colour, and «−0,004» is a zero as printed (`isPrintedZero`, the strip's rule, exported from `lib/utils/verdictStrip.ts`); a negative savings rate takes the typographic minus («il −12%»). Both at 1440 too. The shared `salesNarrative` follows the same rule since the retirement of 2026-10-11 (`signedCompactEuro`: «0 € risparmiati», the word after the printed sign — it printed «+0 €» until then).
- **Absences**: one payload, one state for the whole page (`resolveSurfaceState` in `PanoramicaPage.tsx`). Loading is `TileGridSkeleton` under the header; a failed read is the page's `ErrorNotice` with its retry (no `collapse`), and no strip, no rows, no `PageRest`, no announcement. Nothing recorded has no page state of its own: the rows say it in their asides («nessun asset», «nessun dato questo mese», «nessuna spesa questo mese»), and Costi, Obiettivi and the two category rows are absent when the payload has nothing for them (`resolveOverviewSections`).
- **The skeleton is the 1440 grid, the composition is not** (declared in the retirement of 2026-10-11): without the server's figures (no cookies, a server in error, Auth first), while the payload loads the page shows `TileGridSkeleton` with its eight cells at every width, so below `desktop:` the first paint JUMPS from eight grey tiles to the title, the strip, THE tile and the closed rows when the data lands — a declared jump, not a defect; the cached payload (doc/guide/cache-persistita.md) makes it a first-visit-only sight. With them the title and the strip are in the HTML, over six placeholders (§ The figures in the HTML).
- **The memory**: `mobile-sections:panoramica` (`useMobileSections({ route: 'panoramica' })`; per device and browser, not per account); absent or unreadable → the page's defaults, every row closed (`defaultOpen` empty). «Il perché» is never in it: it opens for the visit (since 2026-12-23; DESIGN.md → The Closed-Row Rule), and «Apri tutte»/«Chiudi tutte» never touch it.
- **768 and the landscape stage** (since 2026-10-16; `lib/utils/tabletComposition.ts`, `useTabletComposition` + `useTabletStage`; DESIGN.md → The First-Screen and Closed-Row Rules, doc/guide/shell.md § The landscape stage — the tablet's spec, retired on 2026-10-16, is in `git log -- doc/mobile/`): at 768 two columns — Patrimonio on both, «Il resto della pagina» on a row of its own, the rows two by two in DOM order, an open row and a closed one left alone on its row (on the base account Asset principali, whichever rows the payload holds before it) on the whole grid row. **On a tablet in landscape** (a content box ≥ 880px below 1440: 936 at 1024×768 beside the icon rail) the page is a STAGE: on the left the short verdict (title, «Il perché», the strip on one row) and Patrimonio under it, 16px apart, both sticky while the page scrolls when the left stack fits the screen, Patrimonio reaching the fold and its curve growing to fill it; on the right the 360px INDEX, ONE card with «Il resto della pagina» and the rows present flat under hairlines, each opening in place, at least as tall as the left stack (the two cards start and end on one line). From 768 the strip's three cells share one row.
- **The closed rows answer in the index** (DESIGN.md → The Closed-Row Rule, landscape only, since 2026-10-16; `describeOverviewClosedAnswers(overview, calendar)` in `overviewSummary.ts`, through `RowAnswers`; a `null` keeps the row's aside, and below landscape every row keeps it):
  - Sintesi: «liquidabile {%}» (one decimal, the typographic minus below zero); null with a total ≤ 0.
  - Cashflow: «a fine mese ~{€ compact}» (`projectCashflowMonthEnd` — never the savings rate, the strip's); null without `expenseStats`.
  - Composizione: «{class} {%}» (`describeLeadingClass`); null with no class or a zero share.
  - Costi: «costo annuo {€ compact}», only with TER or stamp-duty tracking.
  - Obiettivi: «{first goal} {%}» (rounded).
  - Spese / Entrate: the first category «Auto 29%»; «tutto in {cat}» / «tutto da {cat}» with one category, «quasi tutto in/da {cat}» when the first rounds to 100 beside others; null without `expenseStats` or rows.
  - Asset principali: «{asset} {%}» (one decimal); null when its weight is the figure Composizione prints.
- **The specs**: `e2e/overview.tablet.spec.ts` (projects `tablet` and `tablet-landscape`: «Primi passi» across the grid at 768 and alone in the index in landscape on the first run, then the first row of the index; two columns at 768 and the stage in landscape with the first closed row above the fold, no half grid row at 768, an opened row in place, the icon rail in landscape and the pill at 768, every row open with the left stack still and never overlapped, the header's thumb targets, a rotation, 1440 unchanged). `e2e/overview.mobile.spec.ts` (the tests at 390 — «Primi passi» among them: the first-run screen, the first closed row and the instruction that stays whole beside a cell a Cashflow row fills — on the base account with the overview response patched on the wire — `e2e/overviewFixture.ts`, round invented figures, nothing written: the first screen, the three cells and what each opens, the tax in its line under the strip with the sentence behind «Il perché», in the month it explains and in one it does not, the memory across a reload, the DOM order with zero `order-*` and «Il resto della pagina» held between THE tile and Sintesi (added in the retirement of 2026-10-11), the overflow guard, the six-figure variation on half a row beside two quarters), `e2e/overview.spec.ts` (1440: «Primi passi» beside THE tile on the first row, no trigger, no strip, no «Il perché», the chips and the digest, one `<p>` with the year's euro, the captions, the unsigned zero, the costs inside their tile and the Cashflow's figures off the divider). `__tests__/overviewSummary.test.ts` holds the strip (`selectOverviewStrip`), `verdictNamesMarket`, the asides and the landscape answers.

## Per-page blind spots

- **A click on «Panoramica» before the shell has prefetched** (2026-12-31): if the document was opened on another page
  it waits for the server's answer; if it was opened on the Panoramica the page shows at once, at the old scroll
  position, and goes to the top when the answer lands. Offline, such a click does nothing until the network is back.

- **When the server answers with an error a click on «Panoramica» leaves the app** (2026-12-30, tried on the build; until then the page opened on
  the browser's copy): the route is dynamic, the router asks the server for it, and a 500 becomes a navigation of the browser, so the server's error
  page. The other pages of the dashboard, prerendered (all but the Consulente, dynamic too), still open.
- **Without a network a click stays in the app** (2026-12-30, the owner's word to try it; every line below tried on the build):
  `experimental.useOffline` in `next.config.ts`, for the whole app, makes the router's request wait for the network and leave again by itself.
  - A page prefetched in the last five minutes (Next's static stale time) opens at once, the Panoramica on the browser's copy. Any other (the
    Consulente, a link looked at longer ago, the «Altro» drawer first opened offline) does nothing until the network is back (from the sidebar the
    page scene holds up to 700 ms, then plays on the same page), where it used to open the browser's error page. Nothing on screen says the network is missing.
  - **The waiting page opens by itself when the network returns**, minutes later and over a form being filled in, unless another click replaced it.
  - A sign-out offline closes the session and leaves the wait on screen until the network brings `/login`.
  - **A request that fails for another reason while the server is reachable** (a filter that blocks it) is asked again with no pause and no end, 742
    times in five seconds on localhost, where it used to become a navigation of the browser. Each round also sends a `HEAD` to the page on screen, on
    `/dashboard` a server render apiece. It is Next's code; the way out is the option off.
  - A connection that comes back on `/dashboard` costs one more server render, the router's own check. A reload with no network still fails: there
    is no service worker.
  - `e2e/overview.seeded.spec.ts` holds the prefetched click and the one that waits; the rest was tried by hand.
- **A revoked session is still read at a render** until its cookie goes (on purpose, doc/guide/server.md § Per-page blind spots): in a browser that opens
  the app the status check removes it at once.
- **The document needs the server**: it was a file, it is a function now. A cold one delays the figures, not the shell: 2,2 s after sixteen idle minutes against
  0,15 warm (production, 2026-12-30; kept by the owner).
- **When Auth answers before the server** (a cold function, a fast connection) a document does what a click does: no stage, the page from the
  browser's copy with its own request, then the server's figures in it. The «no request» holds in the other order.
- **After a save the first arrival can compute the summary twice**: the page's request and the server's render find it stale together. The
  reads double, the figures do not change (the second write is refused). An arrival on a fresh copy costs one read of the server that it did not cost before.
- **A viewer who hid «Primi passi», and the demo, see the strip arrive with the page** when no step is done; a new account on a browser that
  has never read its preferences sees the strip and the rows for one read, after a stage without them.
- **In the demo the amber banner arrives with Auth, above `main`**: the stage moves down by its height.
- **The stage greets with the name of the session's mint**: a user renamed since sees the title change as the page lands.
- **On a tablet in landscape the stage's placeholders are all in the index's column**, the left one empty under the verdict: THE tile's place there is
  measured by a script, and before it runs a box would cover the figures.
- **The account switcher and a theme saved on another device arrive a moment after the figures** (2026-12-25): both read Firestore, whose
  chunk this page loads after Auth, off its first load. The figures do not wait for them (`ownerId` is synchronous), and without
  that chunk the page still shows them and «Crea snapshot» still ends well.
- **In a tab left open across a deploy, «Crea snapshot» may leave the Hall of Fame as it was** (read on the code, 2026-12-25): the rankings'
  service is a file loaded at that moment, and its failure is silent. «Aggiorna» on Hall of Fame or the monthly cron rewrites them.
- **The sale's line takes two rows on a narrow phone** (2026-12-23): at 360px «Tasse sulla vendita: circa 4000 € · senza, il mese +4200 €» wraps, and at 390 it does with five-digit amounts on both sides; nothing is cut. Patrimonio draws the same line.
- **In a month without variations «Il perché» still opens on «il patrimonio»** (2026-12-23), though its sentence is in view: `overviewRestLabel` always names it.
- **A sale at a loss with a tax typed by hand contradicts itself** (found on 2026-12-23, older than that day): the headline can blame «le tasse sulla vendita» while `describeSales` says «con una minusvalenza di …, senza tasse», and no line stands under the strip, because the sentence binds nothing on a loss; with a material tax the month's split is missing too (`saleCarriesMonthSplit` reads the tax alone). Same on Patrimonio.
- **`SavingsRateBadge` covers the pill and the strip's cells at 390 while it shows** (`fixed bottom-4 left-4 z-50`; owner, 2026-10-11): from the 5th of the month, once per calendar month per account, when last month's savings rate was ≥ 30%, for 3 s (`AUTO_DISMISS_MS`). Transient and rare by design, left as is; the budget's fixture keeps last month's rate under 30% on purpose, and `e2e/overview.mobile.spec.ts` reads the badge at 0 before its taps.
- **«Di saldi dei conti che le righe non spiegano» is also what the app cannot place**: interest, a balance corrected by hand, a card
  debited next month, a spending linked to no account, a tax withheld with no row, the value of an asset deleted in the month, a loan's cash.
- **«3M» is monthly until the archive holds 20 days in it** (2026-11-30): no backfill (decision of 2026-11-23), so for
  its first months the daily line covers the days there are, fewer than three months; a day the cron skipped takes no
  room (the x is the point's index). «6M» and longer stay monthly: no daily points there by decision, they read well on
  months.
- **A change from a snapshot at or below zero has its euro and no percentage** (owner, 2027-01-02, source version 33; `netWorthChangePct`,
  `lib/utils/cents.ts`, read in cents; tests `__tests__/netWorthChange.test.ts`): «+5000,00 € (—)» for the month and the year, on the chips, in the verdicts of the Panoramica and of Patrimonio, in the
  Assistente (a chosen period included), in Storico's «Variazione anno su anno» (the euro alone in the sentence; on «%» no bar, «—» in its tip) and in the periodic emails, which called such a period
  the first recorded (`previousNetWorth` is `null` only without a snapshot of the period before; a period that did not move is «in pari»; the row against a year before keeps the euro alone). Where the percentage stands alone — the strip, the resource bar — the reason is «l'anno parte da
  0 €» or «l'anno parte da sotto zero» (`describeMissingYearPct`, `lib/utils/costumePiece.ts`). Before, a base of 0 € answered «+0,00 €» or nothing, and one below zero a percentage with its sign
  turned over (0% in Storico). Zero to zero stays a 0%; a growth a tax took is then `eroded`, never `flat`.
- **The YTD curve starts in January, the year's percentage counts from December** (`filterSparklineByPeriod`): the curve's left label is not the base of «Da inizio anno»; in January the YTD window falls back to the last two points, so the month's and the year's cells can carry the same percentage, correctly.
- **`expenseStats: null` is a failed read of the expenses, never an empty month** (corrected 2026-12-14): `buildExpenseStats` returns zeros on a month with no rows, and «no row ever» is `flags.hasExpenses === false` («Nessun movimento registrato.»). The failed read keeps its old words, «Nessun dato questo mese.» on the tile and «nessun dato questo mese» on the closed row — not reworded as a failed read (`describeReadFailure`), by choice.
- **The first steps read the data, never a stored progress** (2026-12-14): a test snapshot (`isDummy`) counts in `snapshotCount`; deleting the last cashflow row sends `hasExpenses` back to false (the tile reads «Nessun movimento registrato.» again); an instrument created and never bought (`createdEmpty`, quantity 0) keeps the measured zero — «Il patrimonio vale 0,00 €.» and the hero —, its step reads «created, not bought»; a `loan` is never the first instrument (an account holding only a mortgage is not «nothing recorded»: its net worth is a measured negative) and a current account in the red is held; an account that deleted every instrument keeps its snapshots, so today's verdict.
- **The cron writes a 0 € snapshot for an account whose instruments are all empty**: the snapshot step ignores it while the instrument step is not done (it reads «after the instrument»), by choice.
- **«Asset principali» lists a property NET of its mortgage** (owner, 2026-10-17, `rankTopAssets`): the house printed its GROSS value as a weight on the NET total, while the mortgage, a negative row, never reached the top five. Now the row is the house minus the loans that finance it, captioned «netto del mutuo di 100.000 €» (an invented figure), the weight on what is owned, the house at its equity (owner, 2026-12-28; on the net worth until then, where a personal loan could push a weight over 100%), and the mortgage is no row (it would count twice); a personal loan keeps its negative value at the bottom of the list, «debito»; the return stays on the gross value (the mortgage is no cost of the house). The other per-asset lists — Patrimonio › Strumenti, Storico › Valore per strumento, the PDF — keep the house GROSS beside the loan as its own negative row, so their columns add up (the owner's choice: net with a caption here, gross with the loan row where the list is a ledger).
- **One writer still does not invalidate the summary** (2026-10-03, judged minor and left; the final-premium cleanup and the
  test data do since 2026-12-29): `migrateAssetLedger` (once per account, its baseline BUYs move the month's market split). It can
  leave the Panoramica on the old figure until the next
  invalidation, the next Italian day, six hours or the evening cron — whichever comes first. So can a client
  invalidation whose POST fails: it is best-effort by design (`dashboardOverviewInvalidation.ts`).
- **The first opening of each day recomputes** — by design: the payload is the day's.

- **The Cashflow tile keeps the WHOLE month** («Messo da parte il 17%», calendar included) beside the verdict's «45%
  finora» — and, since 2026-10-11, beside the strip's «Messo da parte finora», which is the verdict's figure:
  the tile shows the month's three figures and its projection, the verdict and the cell judge the days lived, and the
  calendar's caption under the figures says why the two differ. Seen by the owner on the mirror (2026-09-19) and left as is.
- **The email's «mercato» is measured too** since 2026-12-16, by Storico's meter (doc/guide/email-pdf.md).

- **The sale clause moves before the savings clause only when the headline names the tax**; on every other falling month
  the sentence keeps its order (variation · savings and driver · split · sale).
- **A category row is not a link until the overview summary is recomputed** (payload version 17): the server-owned
  `dashboardOverviewSummaries/{userId}` is rebuilt on the first read after the bump, so a stale tab may show plain rows
  once.
- **The sparkline's stroke is the SIGN of the window** (`NetWorthSparkline`: positive/destructive), not a chart slot: a
  window that ends lower than it started draws red in both modes, by design.
- **«Crea snapshot» is 44px tall below `desktop:` and 36px from it** (since 2026-10-16); its overwrite confirm is a `ResponsiveModal` `sm` since 2026-09-18
  (`describeSnapshotOverwrite`: the title names the act and the month, the reading says the month's note survives —
  a fact of `SNAPSHOT_USER_AUTHORED_FIELDS`, so the sentence goes if that list empties); the primary is NOT armed,
  because the daily cron rewrites the running month anyway. **The button is a plain `Button` and the confirm grows
  from ONE origin** (2026-09-18, what the owner had long called «una strana animazione», measured frame by frame): it
  sat in the app's only `whileTap` wrapper (scale 0.97) on `springLayoutTransition` — the soft spring for REGIONS,
  ~300 ms down and ~500 ms back, so a normal click was still breathing while the confirm opened — and the confirm
  got its `transform-origin` one frame after mounting, which the dialog's `duration-200` turned into a pivot gliding
  from the centre to the button (14 values in 200 ms). The origin is now resolved AT THE CLICK
  (`resolveCenteredModalOrigin`, `lib/utils/modalOrigin.ts`) from `event.currentTarget` — never a ref on the button,
  which the header mounts twice — and kept through the close. Pinned by `e2e/panoramica.snapshot.spec.ts`, which
  forces the «already exists» flag on the overview RESPONSE and never presses «Sovrascrivi». The inline footer links («Analisi», «Patrimonio») are text links inside a
  sentence, 15px tall — the house idiom, not a target.
- **The market digest's blind spots**: a quantity no BUY/SELL explains (a baseline written in the month, a correction, a hand edit) and a failed ledger read keep a traded quote out of the market; a pension fund counts only from `pensionReturnStartMonth`; hand-valued assets other than funds and real estate never show a market effect; real estate is gross of debt. (moved from `CLAUDE.md` → Known Issues on 2026-09-19)
- **The sales clause is an ESTIMATE from the ledger** (2026-09-11): the tax is `plusvalenza × taxRate` per instrument — no compensation of prior losses, no rate → «non stimate» (never zero); a sale recorded outside the ledger (a hand-edited quantity) is invisible; and a tax the owner ALSO records as a cashflow expense is counted twice in the email's split. On a lived sale the estimate landed a few euro under the broker's withholding. (moved from `CLAUDE.md` → Known Issues on 2026-09-19)
