# Allocazione

> **Quando aprire questa guida** — chi tocca `app/dashboard/allocation/page.tsx`, `components/allocation/*` o i moduli puri
> `lib/utils/{allocazioneSummary,allocazioneNarrative,allocationUtils,leverageAwareAllocationUtils,assetExposureUtils,equityBondsAutoTargets}.ts`,
> `lib/services/assetAllocationService.ts`, `lib/utils/{exposureEngine,exposureRequests}.ts`,
> `lib/server/exposure/{yahooSource,instrumentProfileService}.ts`, `app/api/portfolio/instrument-profiles/route.ts`. In `AGENTS.md` resta lo stub con
> l'essenziale; qui c'è la regola completa. Moduli e file: § *Files*, sotto. Le spec
> Playwright sono `e2e/allocation{,.mobile}.spec.ts` (cosa NON coprono lo dicono i *Per-page blind spots*).

## Files

Moved here from `CLAUDE.md` → *Key Files* on 2026-09-19.

- **Allocazione / exposure**: `app/dashboard/allocation/page.tsx`, `components/allocation/*` (+ `tiles/*`), pure `lib/utils/{allocazioneSummary,allocazioneNarrative}.ts` over `lib/utils/{allocationUtils,leverageAwareAllocationUtils,assetExposureUtils}.ts` (`allocationUtils` owns `ASSET_CLASS_SEQUENCE`, `ASSET_CLASS_LABELS`, `ASSET_CLASS_CHART_INDEX`), `lib/services/assetAllocationService.ts`
- **Esposizione** (2026-09-28): the pure engine `lib/utils/exposureEngine.ts` (`computeExposure`, runs in the browser) over `lib/utils/exposureRequests.ts` (`selectProfileRequests`, `profileRequestsSignature`, the base and the «quoted instrument» rule) and `lib/constants/exposureSectors.ts`; the hook `lib/hooks/usePortfolioExposure.ts` (profiles + the engine's `useMemo`); the tile `components/allocation/tiles/EsposizioneTile.tsx`; the server `lib/server/exposure/{yahooSource,instrumentProfileService}.ts` behind `app/api/portfolio/instrument-profiles/route.ts`; the shared cache `instrument-profile-cache/{encodeURIComponent(ticker)}` (Admin only); types `types/exposure.ts`; tests `__tests__/{exposureEngine,exposureRequests,exposureYahooSource,instrumentProfileService,instrumentProfilesRoute}.test.ts`; the E2E belt `scripts/instrumentProfileFixtures.ts` (+ `scripts/seedInstrumentProfilesE2E.mts`, `npm run e2e:seed:profiles`, run by the global setup) and `e2e/allocation{,.mobile}.spec.ts`
- **Suites to run after a change here — Allocazione** (moved from `AGENTS.md` § Commands on 2026-09-30): `allocationUtils`, `allocazioneSummary`, `allocazioneNarrative` (with `describeAllocazioneClosedAnswers`, the landscape index), `tabletComposition` · **Leva e asset specifici** `leverageAwareAllocationUtils`, `targetInstruments` · **Esposizione** `exposureEngine`, `exposureRequests`, `exposureYahooSource`, `instrumentProfileService`, `instrumentProfilesRoute` (+ `assetExposure`) · **Tinte d'azione** `actionColorContrast` (dodici blocchi tema) · **Browser** `e2e/allocation{,.mobile}.spec.ts`

## Auto-Calculated Targets (`lib/utils/equityBondsAutoTargets.ts`)
- **The Bull's formula prescribes an EQUITY share and says nothing about the other classes, so they are funded out of
  Azioni**: `bonds = 100 − formula`, `equity = formula − other`. Charging them to the bond sleeve makes the *defensive*
  allocation the shock absorber for every satellite and drives it to ~0%.
- **Derive the second member of a percentage pair from the ALREADY ROUNDED first one**, never from the raw input twice —
  rounding both yields totals like 100,01%, and the total is what Save validates. Generalise: *when two values must sum
  to a constant, round one and subtract.*
- **An effect that sums over an `AssetClass` union must list that same union in its deps**, or a newly added class
  enters the sum without re-triggering the effect.
- Equity floors at 0 when the other classes exceed the formula's share and the overflow falls back on bonds: preserving
  the 100% total beats preserving the bond share, because a wrong total blocks Save.

## Allocation — `allocationRole` and where the filter must live
- **`Asset.allocationRole` is ONE field with THREE values**: `tradable` (default, in denominator and plans); `frozen`
  (**in the denominator, never in the plans** — dropping a bond-heavy pension fund from the totals would report the free
  portfolio's mix as your real exposure, and counting it makes the plans *compensate*, which is the value of the role);
  `excluded` (**out of the page entirely, denominator included**, or a house pegs its class permanently off-target).
- **Legacy read-fallback: `excludeFromAllocation: true` → `excluded`, never `frozen`**; never write that field again.
- **A loan FOLLOWS what it finances** (owner, 2026-10-17; `resolveAllocationRoleWithin`, the function
  `partitionByAllocationRole` and `buildHoldings` read): a mortgage takes the role of its property — the excluded home
  → the loan nets the excluded figure (the Bilanciamento footer, the Dettaglio, the dormant row's note, the orphan
  test); a property in the allocation → the loan nets Immobili in the base and in every percentage —; a personal loan
  (no `financedAssetId`, or a property no longer in the list) is negative liquidity in the base, like a card's
  balance. Until that day the form's default `excluded` kept every debt out, so Immobili and Liquidità read GROSS
  everywhere on the page. The loan's stored `allocationRole` is inert (the form no longer shows nor writes it for a
  loan, the one-shot migration still writes `excluded`); `isExposureBaseAsset` refuses a loan explicitly (a debt has
  no exposure). **Never a plan's leg**: `buildHoldings` skips a non-positive value unless `includeDebts` — the page
  builds `holdings` (the planners') without and `reportedHoldings`/`excludedHoldings` with, so the frozen and excluded
  groups list the loan as a negative row (`taxableOnSale: false`) and total net. **A class below zero is declared,
  never clamped**: its percentage goes negative on the net base, its chip reads the drift (a negative Liquidità under
  a 10% target is COMPRA — repay or fund), and `AllocationRow` prints `describeNegativeClassNote` under its figures
  («−3000 €: i prestiti superano i conti» / «i mutui superano gli immobili»). Pinned by
  `__tests__/{allocationUtils,compareAllocations,exposureRequests,allocazioneNarrative}.test.ts`.
- **No role is ever inferred at read time** — the `realestate → excluded` / `Private Equity → frozen` / `pensionFund →
  frozen` suggestion is a FORM default for NEW assets, one ternary in the existing touched-flag effect. The role is
  orthogonal to `isLiquid` (only the liquid/illiquid split) and `isPrimaryResidence` (only FIRE net worth).
- **THE RULE: partition upstream of `compareAllocations`, never downstream.** Filtering the *output* is wrong twice:
  every other class's `targetValue = target% × totalValue` measures against the wrong base, and it breaks the
  Σ(current − target) = 0 invariant the balance score halves.
- **Do NOT push the filter into `calculateCurrentAllocation`** — it also serves `/api/portfolio/snapshot`, which must keep
  freezing the WHOLE portfolio. **Consequence kept on screen**: the Allocazione header's total excludes `excluded`, so it is
  SMALLER than the Panoramica net worth; the Bilanciamento footer says so and keeps `frozen` (inside the total) and
  `excluded` (outside it) as **two** sentences, and the Dettaglio lists them in two tiles.
- **The orphaned target is the trap this feature sets**: flag the house and its 70% sub-target survives with zero
  allocatable value, so new money pours into a bucket that cannot hold it. Any target-driven surface owes two things:
  `findOrphanedTargets` (positive target + ~zero allocatable value + excluded value behind it; a class is not orphaned if
  any sub-target is still reachable) and `stripOrphanedSubTargets`, which must REMOVE them from the map handed to
  the Piano tile's plans **and** the Per classe rows, not merely warn.
- **An empty target is not an orphaned target** — an unfunded sub-category MUST keep receiving money. The distinguishing
  condition is *excluded value behind it*, never "current value is zero".
- **The subcategory is OPTIONAL, so every euro of a class must land in a bucket** (2026-08-30). The snapshot files a
  holding with no `subCategory` under `NO_SUBCATEGORY_LABEL` («Senza sottocategoria»): dropping it made the class total
  — the DENOMINATOR of every sleeve — larger than the sum of the sleeves, so each targeted sleeve read under target by
  the unclassified share while its euros appeared nowhere. `toLegacyAllocationResult` emits that bucket as a row with
  **no target, no gap and action `OK`**, rendered by `AllocationRow untargeted` (share and value, no chip, no tick) and
  sorted LAST: the answer to «troppo o troppo poco?» there is «classificalo», which no COMPRA/VENDI chip can say. Both
  plans must treat it as "no opinion": `buildContributionPlan` drops it as a destination (you cannot buy the absence of
  a sleeve) and `buildWithdrawalSubCategoryNodes` ignores its 0 target and keeps the pro-rata fallback, or a withdrawal
  would drain the unclassified holdings first.

## Allocation — the two plans and the leverage engine
- **"Versa" and "Preleva" are ONE tree with the sign flipped**: both return `PlanNode[]` (`amount` always positive).
- `splitFromSurplus` mirrors `splitTowardTarget` and drains what sits ABOVE target first, with two constraints the
  contribution side has no analogue for: `take ≤ capacity` per item and `Σtake ≤ Σcapacity`. The invariant every caller
  relies on: **Σamount === min(requested, Σcapacity)** at every level.
- **`currentValue` and `capacity` are DIFFERENT inputs to `splitFromSurplus`**: the surplus is measured on `currentValue`
  (a frozen fund really does push its class above target), the take is capped at the TRADABLE slice. `buildRebalancePlan`
  caps the SELL side at `tradableByClass` and never the BUY side.
- **The "neutral targets" trick**: passing a synthetic `targetPercentage = value / bucketTotal × 100` makes BOTH split
  functions degenerate to pro-rata below the class level, with no branch. Do not add a second algorithm.
- **THE ASYMMETRY is the design**: *you can be told to buy something you do not own; you can never be told to sell it.*
  Versa's sub-category buckets come from the configured TARGETS, Preleva's from the HOLDINGS (splitting across
  only-targeted subs would strand every euro in an untargeted one).
- **Neither plan may ever name a `frozen` holding**; Versa additionally drops a sub-category that is *entirely* frozen,
  renormalizing onto what you CAN buy. An **unfunded** target is a different thing and must stay. **A composite asset
  yields one holding per component**, each carrying the parent's `tradable` flag.
- **The balance score is band-INDEPENDENT — do not "fix" it to read the action.** With Σtarget > 100 the drifts do not
  cancel, so it decomposes: `leverageGapPp = Σd`, `misallocationPct = (Σ|d| − |Σd|)/2`, `score = 100 − misallocation −
  |gap|`. Only the verdict, plan and chips react to the band; a class held WITHOUT a target entry never enters
  `byAssetClass` (§ Per-page blind spots).
- **Leverage**: `expandAssetExposure` must NOT special-case `pensionFund`. The class residual is solved against the
  post-trade **MARKET** base — a row whose coefficients are `exposurePerEuro[c]` (no `instrumentLeverage` term) and whose target is
  `tf[c]·marketAfterTrade` — because scaling by the *notional* total re-multiplies by the current
  leverage. The *leverage* term keeps `instrumentLeverage` as its coefficient.
- **Targets above 100 also come from the Consulente** (2026-12-03): «Applica» writes exposure when the proposal holds a fund with
  leverage, its leg under another class included (doc/guide/consulente-strumenti.md).
- **`AllocationResult.totalValue` is the NOTIONAL total** (== market at leverage 1);
  `marketValue`/`notionalValue`/`leverageRatio`/`hasLeveragedExposure` are REQUIRED so `tsc` forces the band
  re-classifier to copy all four through. **The whole leverage UI is a `hasLeveragedExposure` fork, not a rewrite.**
- **When the engine runs, and what it may buy** (owner, 2026-12-03): `needsLeverageEngine` — leverage held, OR targets above
  1,01× with a leveraged instrument created for them and never bought. The class plan counts a euro of purchase as a euro of
  exposure: on targets above 100 it buys more than it sells. The candidates (`selectCandidates`) are the tradable
  assets held, plus a never-bought one (`isNeverBoughtInstrument`: `createdEmpty`, no quantity, no average cost, no start
  date — the page does not read the ledger) when the targets want every class it enters and it carries leverage or reaches a
  leaf nothing held reaches. Never a sold-out position; never, in Ribilancia and Versa, an asset of a class the targets do not name (on the base fixture
  the engine sold the house to buy the fund), as on the class plan: a class at 0% is named. A withdrawal sells any held one.
- **A fund of several classes WITHOUT leverage moves whole too** (owner, 2026-12-07: «non posso ribilanciare solo la
  parte obbligazionaria»). `buildHoldings` gives one holding per leg, so the class plan could sell a 60/40 fund's bonds
  and buy its equities: an order no broker fills. `planEngineFor` (the page's ONE gate) answers `'leverage'`
  (`needsLeverageEngine`), else `'composite'` when a tradable, HELD asset that is not a pension fund records two legs or
  more, else `null` (the class plan). `'composite'` is the instrument engine with `LeveragePlanInputs.leverageInPlay:
  false`, and `buildPlanView` changes five things on it: **Ribilancia takes its AMOUNTS from the class plan**
  (`classPlanMoves` → `WholeInstrumentOptions.classMoves`, 2026-12-07, found on the guided tour): each class goes where
  `buildRebalancePlan` takes it — the gap of a class outside the band, a sale capped at what can be traded — and the
  engine only chooses the whole instruments; the budget is what those moves leave unmatched (a purchase no sale pays
  for stays a purchase, as on the class plan), counted on the moves a candidate can carry, and the percentages are read
  on today's total. Left to itself the engine's rebalance is net-zero among the candidates: on an account whose
  surplus sits where no order reaches (a class with no target, a house) it SOLD the class a little under its target to
  feed the one far under. **The class plan also decides WHICH WAY** (review of 2026-12-07): the moves enter the solve
  as points to reach, and a fund that is the only way to a class the plan buys AND to one it sells was bought as a
  trade-off — the class the plan sells grew. `planInstrumentRebalance` now reads the result: a class that ends on the
  wrong side of where it is closes that side of the instruments that took it there and of every instrument of the same exposure per euro (a
  `byValue` twin whose share the dust rule folded away would keep the group open; no more purchases of them, or no
  more sales) and the plan is solved again, the budget brought back to what the instruments left can carry. Such a fund
  alone in both classes stays where it is, and the plan names it (2026-12-08: `LeverageAwarePlan.heldBack` — a held
  fund the loop closed a side of, left with no order, that enters a class to buy and one to sell — carried by
  `PlanView.heldBack` and read by `describeHeldBack`: «Nessun ordine: SOLO contiene sia le azioni, che il piano
  comprerebbe, sia le obbligazioni, che venderebbe, e si compra o si vende solo intero.», or «SOLO resta fermo: …»
  after the orders and their tax clause; on both routes); with a plain instrument beside it that carries the sale, it
  is still bought. **No leverage aim and no leverage wording**
  (`resultingLeverageRatio: null`; the footer is `describePlanFooter(mode, 'whole')`: «un fondo che investe in più
  classi si compra o si vende intero, mai una sua parte», and for Ribilancia «con le vendite limitate a ciò che puoi
  negoziare», never «a saldo cassa nullo»); **the band is the class plan's** — a class whose action is
  `OK` is `inBand`: its row is an interval between where it is and its target, never a reason to trade, and a Ribilancia
  with every class in band is `{ moves: [], trades: null }` without running the engine; **`byValue`** — instruments
  with ONE leaf (a row the TARGETS weigh: a sub-category with a weight, a class they do not divide, or everything a
  divided class leaves without one — never the asset's own label) and the same exposure per euro are solved as one group and the order shared by what is held (4.000 € on
  a 8.000 € ETF, 1.000 € on a 2.000 € one), where the leverage route splits in equal parts; the tree is the same
  (`groupFlowTrades` / `groupRebalanceTrades`: each leg under its class, «parte di un ordine da X € di MIX»). What the
  route does NOT do, as with leverage: follow the specific assets' weights, draw the sub-category level, say
  `overTarget` / `limitedByFrozen`; its class split is least squares, not «in proportion to the deficit», and a
  Ribilancia may give the fund a small whole order beside the plain ones. Like the leverage route, and unlike the class plan, it BUYS an instrument created and never bought when
  it reaches a row nothing held reaches (the footer says «o non ancora comprati»). A pension fund's legs and a composite
  never held do not switch planner. Held by `allocazioneSummary.test.ts` (§ a fund of several classes WITHOUT leverage moves
  whole) and `leverageAwareAllocationUtils.test.ts` (`planEngineFor`, the band, `byValue`, `classMoves`).
- **With leverage Ribilancia follows the class plan too** (owner, 2026-12-08: «perché non risolviamo anche i limiti
  già noti?»; two adversarial reviews the same day shaped what follows). Until then the leverage route was a trade at
  zero net cash toward the exact percentages: no band, no cap on a sale, and on an account whose surplus no order
  reaches it sold a class under its target to feed one further under (tour of 2026-12-07, a 90/60 fund).
  `buildPlanView` now hands the engine the same `inBand` and `classMoves` as on the composite route, and the
  direction rule and `heldBack` apply. What is its own:
  - **The moves are euros of EXPOSURE**: the class plan's cap on a sale is the exposure the tradable instruments
    carry (`tradableNotionalByClass`: 10.000 € of a 2× take 20.000 away), not `tradableByClass`.
  - **No budget** (`WholeInstrumentOptions.outsideCash`): the moves' sum is not what the orders cost — a euro of a 2×
    carries two — so the solve runs on the box alone and the net cash is its result. A swap of a 1× for a 2× still
    pays for a purchase at zero net cash where it can. It takes up to 4.000 steps, not 300: the valley between a 1×
    and a 2× of one class is long and flat (~15 ms on 26 instruments).
  - **The leverage row aims the BORROWED exposure** (coefficient `leverage − 1`, against the target's on today's
    capital): a plain instrument has a zero there and no say alone; the row chooses between an instrument with
    leverage and one without (equity 4.000 € over with the exposure above the targets': 3.000 € of the 2× sold,
    2.000 € of the 1× bought back). **A class in line is not untouchable**: the band holds it anywhere between where
    it is and its target, so its leveraged instrument may move it INSIDE that interval when the leverage asks (a 2×
    of bonds bought 732 €, bonds 30,0% → 31,5% against 32), and its 1× may be swapped for its 2× with the class
    where it was (VWCE 40.000 € sold for LEV 20.000 €). It never leaves the interval: both reviews found the
    stronger claim written here, and false.
  - **The amounts stay the class plan's**: after the solve a second descent runs on the class rows alone — the
    leverage row, at a tenth of a class's weight, had pulled a class ~2% off where the leverage cannot reach its aim
    — and every order keeps the SIDE the first pass gave it (`sameSideUnless`): started again on the whole box, a
    sale the leverage had asked of a class in line came back as a purchase, a 2× bought where the targets ask for
    LESS leverage. The amounts come before the side: a class still off its move after that pass (by more than a
    hundredth of it, `CLASS_MOVE_TOLERANCE`) gets its instruments back, free to change side — a class whose ONE
    instrument is a 2× the leverage had sold 488 € lost its purchase of 1.000 € whole, with nothing saying so.
  - **The plan is read at constant capital** (`planTrades`; `LeverageAwarePlan.liquidityUsed`,
    `liquidityAvailable`, `newMoney`): the money no sale pays for comes from the liquidity the plan may draw — what
    the `cash` class the targets name holds ABOVE ITS TARGET (the owner on the guided tour of 2026-12-08: a fixed
    reserve of 15.000 €, the account sold down to it by the class plan, and «usando 2918 € della tua liquidità»
    beside a row that left the reserve whole — the liquidity pays down to its target, never under it, and a class
    in line under its target pays nothing), as far as the ACCOUNTS THE ORDERS REACH hold it (`isAccount` among the
    candidates), which moves by it. A frozen account counts in the class and pays for nothing (fourth review of
    2026-12-08: 5.000 € of purchases drawn from an account the plan may not trade — a term deposit is the case —
    and that the class plan wanted larger, its move on the class dropped for want of a candidate), and what the
    orders take from it is the ACCOUNTS' own orders (`accountOrders`), never the cash leg of a fund — cash of the
    class, no money to draw (fifth review: a 60/40 equity-cash fund bought beside an account sold whole gave the
    account back); money the plan
    itself ADDS to an account is never taken from it, and a liquidity the class plan BUYS pays for nothing (the
    purchases are then new money: the class would end under where it started). Only beyond that the money comes
    from outside, which raises the capital; what a sale frees with nothing to buy stays in the liquidity. The
    leverage, the capital and `classesAfter` are all read on that (the solve's leverage row measures the same
    thing: with new money the borrowed exposure sits on a larger capital, and the leverage reached reads under
    the target — 1,03× for 1,05× where 68.000 € arrive on 100.000). The reading
    names it beside the leverage, above a hundredth of the largest order: «…; la leva risultante è 1,05×, usando
    2.000 € della tua liquidità» / «…usando 2.000 € della tua liquidità e 13.000 € di nuova» / «…, contando 15.000 €
    di nuova liquidità» / «…, con 7.500 € che restano in liquidità». Where the withholding is estimated it is
    counted in that money by the reading (`describePlan`: off what a sale frees, on top of what the purchases ask —
    from the liquidity as far as `liquidityAvailable`, the engine's own ceiling carried on the view, from outside
    beyond it: «usando 1.000 € della tua liquidità e 200 € di nuova» where 1.000 are held and the tax asks 300 more
    than the 900 the orders took), so the money clause and «incassi X € netti» after it name one figure, never a
    liquidity the allocation does not hold; the engine's leverage and percentages stay gross of tax, as the footer
    says. The two readings tried before: liquidity whatever was held (1,14× printed over 285.000 € of purchases on 8.000 of cash) and new money always (the
    leverage on a larger capital than the classes' percentages beside it). Without a cash class among the targets
    there is no liquidity to read: the money is new.
  - **Every class in band is still no order** — the amounts are the class plan's, and it has none — but not
    necessarily the leverage in line: each class may sit a band off its target and the gaps add up. The view then
    carries `leverageLeft` (past the verdict's hundredth, `LEVERAGE_IN_LINE`): «Nessuna operazione: ogni classe è in
    linea entro la soglia del ±2%. La leva resta 1,14× contro un target di 1,18×: gli scarti che la soglia lascia
    stare si sommano.» **One target leverage on the page**: `effectiveTargetLeverage(byAssetClass)`, the sum of the
    EFFECTIVE targets, read by the verdict, the Piano and the engine — `deriveTargetLeverageRatio` (the Settings'
    sum, a fixed-amount cash target left out) stays the gate's (`planEngineFor`, `leverageInPlay`) and the
    Criteri's figure.
  - **«Per rientrare nella soglia» is a promise, kept only when it is true** (both routes of the engine): the view
    carries `classesAfter` — every class the targets name after the orders, a 0% included, in percent of the capital
    the orders leave (with leverage the engine's `resultingMarketTotal`; with a fund of several classes and no
    leverage today's, the class plan's yardstick) — and `describePlan` tests them with the reader's band, on the
    tenths the sentence prints («al 42% contro il 40%» with ±2 would contradict itself; a few hundredths past the
    edge do not break the promise), read off the formatter itself (`printedTenths` parses what
    `formatPercentage` prints — the automatic split writes targets with hundredths, and two arithmetics tried
    the same day each disagreed with it on a figure ending in 5: `Math.round(x * 10)` reads 33,05 as 33,1 where
    «33,0%» is printed, `toFixed` reads 17,95 as 17,9 where «18,0%» is; a share under zero — the liquidity net
    of a loan — is tested and printed with its sign: «al −1,5% contro l'1%»). A fund of
    two classes sold for one takes the other through its target (NTSG 30.000 € with 40/40/40: bonds 45% → 31%), a
    sale stops at what can be traded, new money dilutes every class: the
    reading then opens «Per avvicinarti al target:» and closes «Restano fuori soglia le azioni, al 46,2% contro il
    40%, e le obbligazioni, al 30,8% contro il 40%.» Closing the fund's sale instead leaves the plan with no order
    at all (tried by the first review's verifier). The tile's rows keep drawing the drift, current → target
    (`MoveRow`): where the class lands is the reading's.
  - **Opposite orders that undo each other are netted in two steps** (`netOpposingTrades`): inside one leaf, then
    between the leaves of one class among the instruments of one exposure per euro — the sub-categories decide
    through which instruments a class moves and never swap two of them on their own — except for the part that makes
    room for what ANOTHER instrument brings into the leaf (a 1× of «World» sold because the 2× the leverage wants is
    «World» too, the euros going to «EM»: netted by class, as before, that plan left «World» at 70.000 € against
    52.500). **And orders of the same side follow the weights** (`steerToWeights`, every route of the engine): the
    solve sizes the split among the sub-categories on the class's NET move, and when the leverage sells the class's
    2× while the class buys (or buys it while it sells) the plain instruments move more than the net — 6.000 €
    bought back into «World», 7.000 over its weight once the 2× had left it, with «EM» 7.000 short. Among the
    instruments of one class and one exposure per euro, the orders that take a sub-category further from its weight
    move to one of the same side that it brings closer, as far as it has room and the bounds allow (by the orders
    already there, else by what each holds); no order changes side, no class and no leverage moves.
  - Still open: the plain instruments of one leaf share in equal parts (`byValue` is the composite route's).
    Footer: «…entro la soglia, con le vendite limitate a ciò che puoi negoziare, per riportare l'esposizione nozionale
    di ogni classe verso il target; tra uno strumento con leva e uno senza sceglie quello che riporta la leva verso
    il target», never «a saldo cassa nullo»; no order with classes off the band reads «Nessuna operazione sugli
    strumenti che puoi negoziare avvicina le classi al target» on both routes. Held by
    `leverageAwareAllocationUtils.test.ts` (§ outsideCash) and `allocazioneSummary.test.ts` (§ Ribilancia with
    leverage follows the class plan), the readings by `allocazioneNarrative.test.ts`.
- **The solver's residue is not an order** (owner, 2026-12-07, on the demo's Piano: «vendi 7 € di IWMO.MI … 1 € di
  AIGA.MI» beside an order of 4.738 €). The solve stops near its optimum, never on it. `settleDustTrades` (in
  `planTrades`, so on BOTH routes of the instrument engine and in the three modes) drops an amount under
  `DUST_ORDER_SHARE` (0,5%) of the plan's largest order — and under 50 cents, always — and hands the euros it
  carried to an order of the SAME exposure per euro when there is one (`exposureSignature`: no class then moves by
  what was dropped — 40 € of a bond fund handed to a 2× equity fund moved the equity by 80 €), else to the largest
  order of their own side, or takes them off the largest of the other when that sale would pass what is held: the plan
  still sums to its budget. With no order able to take them — Preleva of everything that can be sold: each sale at its
  bound, nothing bought — the amounts stay orders (review of 2026-12-07: the plan sold 30 € less than it said). A Versa of 100 € keeps its 40 € order: the floor is a share of
  the plan's own largest. Held by `leverageAwareAllocationUtils.test.ts` § settleDustTrades.
- **The engine reads the sub-categories too** (2026-12-03), by the class plan's rule: a purchase fills what is under its weight,
  a sale drains what is above it (what has no target is all above), and **a gap between two sub-categories is
  never a reason to trade**. Each is a row with an INTERVAL (from the class plan's split to its full weight), a tenth of a
  class's weight: equal weights let a frozen sub-category pull its class off target. `netOpposingTrades` then cancels a sale and
  a purchase of plain instruments of one class; a 1× swapped for a 2× stays.
- `ASSET_CLASS_CHART_INDEX` is the single source of a class's chart slot, so a class is the same hue on Allocazione and
  Storico. **A synthetic series is not exempt** — Storico's "Previdenza" band is slot 8, past the 0-7 the union owns;
  anything new starts past 8.
- **`ASSET_CLASS_SEQUENCE` (`lib/utils/allocationUtils.ts`) is the ONE enumeration of the `AssetClass` union**, typed
  `AssetClass[]` so widening the union without extending it is a compile error. A surface that hand-lists class names
  drops the newer ones in silence — and **dropping a class drops its EUROS, not merely its label**: `pdfDataService`'s
  six-name array left `trendFollowing` and `carry` out of the PDF's allocation table entirely, so the printed rows
  stopped accounting for the whole portfolio while every one of them still looked right (2026-08-30). Known readers, all of which must stay
  readers: `assetAllocationService`'s `ALL_ASSET_CLASSES` and `buildTargetsFromGoalAllocation`, `chartService`'s
  `byClass`, `pdfDataService`, `historyComposition`'s band vocabulary, `manualSnapshotAmounts`, `GoalFormDialog`,
  `AllocationBreakdown`'s order, and the goal-proposal schema in `lib/server/assistant/prompts.ts` — the model cannot
  propose a class it is never shown, while `goalProposal.ts` already accepted it. **Two maps stay hand-written on
  purpose and must be extended by hand**: `assetService`'s `ASSET_CLASS_ORDER` holds RANKS, not membership, and a class
  missing from it sorts last (`|| 999`) whatever its weight; `getDefaultTargets` holds the seed PERCENTAGES a new user
  starts from, and a class missing from it never appears in their target document at all.
- **Widening `AssetClass` only breaks the Records actually typed `Record<AssetClass, …>`** — grep first. The costly one is
  the zod `z.enum([...])` in `AssetDialog.tsx`, surfacing as indirect assignability errors on `reset()`/`setValue()`
  sites that never name the enum.
- **A label map has its own REGISTER and is extended, never consolidated.** Six Italian label maps exist on purpose:
  `allocationUtils.ASSET_CLASS_LABELS` (nominal — «Azioni», the canonical one), `chartService.getAssetClassName`
  (nominal, feeds Panoramica › Composizione and Patrimonio › Classi), `pdfDataService.getAssetClassName` (**adjectival**
  — «Azionario»), `PortfolioSection.getAssetClassShort` (abbreviated to the column — «Materie», «Obblig.»),
  `monthlyEmailService.ASSET_CLASS_LABELS` (lowercase — «Materie prime») and `assetDisplayClass.SHORT_CLASS_LABELS`
  (abbreviated to the chip — «Obbl.», «Mat. prime»; the split chip of a composite instrument in Patrimonio ›
  Strumenti, 2026-09-26). The two abbreviated maps differ on purpose: the PDF column holds ONE name alone and can afford
  «Immobili» and «Liquidità», while the chip holds TWO names joined by « · » in a pill whose width carries the
  proportions, so every long form is cut and the dot marks the cut («Immob.», «Liquid.»); «Cripto» follows the
  canonical «Criptovalute», not the PDF's «Crypto». Routing them all through one constant renames four classes in the
  PDF for a fix that was meant to add two keys. **Add the key to each map**; five close with `|| assetClass`, so a
  missing one prints the camelCase Firestore key on screen (2026-08-30: it did, for `trendFollowing` and `carry`, on
  the Panoramica, Patrimonio, the PDF and the periodic emails), and `SHORT_CLASS_LABELS` is a `Record<AssetClass,
  string>`, so `tsc` refuses a widened `AssetClass` until the chip has its form.
- **A raw class key must never reach the model either.** `lib/server/assistant/prompts.ts` resolves every
  `assetClass` through `assetClassLabel()` before interpolating: the blocks are quoted back to the user in Italian
  prose, so «dell'trendFollowing» is how a Firestore key becomes a sentence.

## Allocazione — a verdict over tiles (`app/dashboard/allocation/page.tsx`, `components/allocation/tiles/*`, `lib/utils/{allocazioneSummary,allocazioneNarrative}.ts`)
- **Two tabs**: «Bilanciamento» (the default, the page below) and «Accumulo» (`?tab=accumulo`, doc/guide/accumulo.md), a `PageTabs` bar whose row exists from the first frame (the loading branch draws it `loading`); a tab change rewrites the URL with `router.replace`. The Accumulo tab is loaded on demand. **With an active plan the Bilanciamento verdict does not change: only the Piano's note** (`describePacOverlap`, «Apri Accumulo»; owner, 2026-11-12) — `AllocazioneVerdictInput` has no plan field, held by `expectTypeOf` in `__tests__/allocazioneNarrative.test.ts`.
- **The page has no axis; the band is a SCOPE.** `BandToggle` (the `AsideToggle` form, with the custom `pp` field beside it) sits in the Bilanciamento tile's aside: it re-classifies every COMPRA/VENDI/OK — verdict, Piano, Per classe chips — while `computeBalanceScore` stays band-independent and the ring never moves. Never put the band beside the verdict (DESIGN.md → The Scope-Is-Not-An-Axis Rule).
- **Three pieces of page state feed the words**: `band`, `planMode` and `amountInput` (default `'1000'`). The verdict's last clause is ALWAYS `summarizeNextMoney(planInputs, amount)` — the Versa split — whatever mode the Piano shows; the tile's reading is `describePlan(buildPlanView(mode, amount, inputs), band)`. A verdict that followed the toggle would be the tile's title.
- **`leverageGapPp` is a leverage figure only when leverage is in play** (`hasLeveragedExposure || targetLeverageRatio > 1.01`). Otherwise a negative Σdrift is wealth in classes the targets do not name (`untargetedClassLabels`, from the holdings not in `byAssetClass`) and `describeBalance` says «il 78% è in classi senza target (Immobili, Liquidità)» — the page passes `leverageGapPp: 0` plus `untargeted` in that case, never both.
- **A drift wears no sign token.** Every figure of `allocazioneNarrative.ts` is `mono` and uncoloured; the action hues (`useActionColors`, resolved ONCE per tile and passed down — `MoveRow` takes the map, `PlanRow` the one colour of its move) colour the chips, the plan amounts and the ring only.
- **`summarizeHoldings` counts ASSETS, not rows**: a composite asset is one holding per leg in `buildHoldings` (`id` = `{assetId}:{index}`), and «2 asset» for one 70/30 fund is a lie. The per-holding share of a group (`rows[].sharePct`) is the summary's, so the Dettaglio computes nothing.
- **`PlanView` is a discriminated union and the Piano narrows on `view.mode`, never on the toggle**; it draws `moves`/`nodes` with or without leverage, and `trades` (the leverage engine's own orders) feed only the reading and the verdict — see *The leverage engine's trades are the same tree* below. `MIN_VISIBLE_AMOUNT` lives in `allocazioneSummary.ts` (re-exported by `PlanRow`). A Ribilancia with nothing to do draws no body: the reading already says «Tutto in linea», and «a saldo zero» is said only when Σsell and Σbuy agree within a euro (a class inside the band keeps its gap).
- **A specific asset is matched by its code too** (2026-12-02): `matchesSpecificAsset` (`lib/utils/instrumentCodes.ts`) — class and sub-category equal, then the name or the ticker containing the row's name as always, or the ISIN or the ticker EQUAL to the row's «Ticker o ISIN». A code can only add a match: a document without codes reads as before.
- **`AllocationRow` is ONE line + a 3px `TargetTick`** with fixed mono columns (52 · 44 · min 76 px) and a `basis-[140px]` name block: below that room the columns drop to a second line (`ml-auto`) — at 390 the name used to shrink to an ellipsis. The orphan-stripped `bySubCategory` feeds the rows AND the plans; the orphans themselves are the tile's footer (a warning block), not a page banner. Classes follow `assetClassSequenceIndex` (`allocationUtils.ts`), not `ASSET_CLASS_ORDER` from `assetService`, which drags the SDK into a tile.
- **Esposizione reads its profiles on mount — on a phone on the row's first opening (§ Composizione mobile) — and weighs in the browser** (`usePortfolioExposure(ownerId, assets, options?)`, 2026-09-28) — the old collapsible waited for a click. The list closes on «Resto letto» then «Non letto», never on a «Resto del portafoglio» (that was not true: it mixed gold and a pension fund into one figure); one row open at a time, its sources in a persistent `aria-live` block under the list (a live region mounted together with its content announces nothing); the tile's empty state is `describeExposureEmpty()`'s ONE sentence («Nessuno strumento quotato nel portafoglio di Allocazione»), reached only at `quotedCount === 0`.
- **The Previdenza tile is the ONE place the excluded wealth is part of a picture** (`buildPensionLookThrough` takes the full asset list, `calculateAssetValue` injected so the module stays SDK-free); its heading says «esclusi compresi» whenever it is, and the reading says whether the fund is inside the allocated total (`allFrozen`). **«Tutto il patrimonio» is the NET worth** (owner, 2026-10-17): `toClassSlices` sums a loan with its negative value into its class — Immobili is the house minus its mortgage, Liquidità the accounts minus a personal loan, the total the Panoramica's; until then a non-positive value was skipped and the house read GROSS (130.000 € beside a net total). A class below zero is a negative slice, declared. The funds' own mix (`fundSlices`, `fundValue`) never sees a debt.
- **A fixed-amount cash target («fisso €») keeps a STALE `targetPercentage` in Settings**, whose total reads «100% (excl. cash)». Two rules follow: `deriveTargetLeverageRatio` skips cash when `useFixedAmount` (it read a plain 100% plan as a 1,05× leverage target), and `compareAllocations` re-expresses every other class's `targetPercentage` on the MARKET base (`targetValue / marketBase`) so Σtarget% = 100 like Σcurrent% — before, a 70% equity target on 175k of 200k printed «70%» beside a current share measured on 200k, and every class read under target by the cash share. Read the EFFECTIVE targets from `byAssetClass`, never the raw Settings (the Bilanciamento target bar and the leverage engine's `targetPercentageByAssetClass` do).
- **`buildCompositionPair` normalises the target on its own sum** (a leveraged target sums above 100) and computes `targetPercentage * 100 / sum`, not `(pct / sum) * 100` — the second prints `55.00000000000001`. `buildCompositionLegend` is the ONE legend of the two bars (current order, target-only classes appended, a gap where a side is missing).
- **Ribilancia descends to the INSTRUMENT, through the flow plans' own splits** (2026-09-21): `buildRebalancePlan` takes an optional `RebalanceDescent` (`bySubCategory` already stripped of orphans, `bySpecificAsset`, `holdings`) and fills `RebalanceMove.children` — a SELL through `buildWithdrawalSubCategoryNodes`, a BUY through `buildContributionSubCategoryNodes`, which was extracted from `buildContributionPlan` for exactly this. A rebalance IS a withdrawal and a contribution at once, so its legs must be the ones Preleva and Versa would name for the same euros; **never add a second algorithm**. Σchildren === the class amount at every level, and a BUY descends **exactly as far as Versa does — no further**: with no configured sub-target a contribution has no bucket, and so has the rebalance's buy leg.
- **Un livello che ripete quello sopra sparisce** (`collapseRepeatedLevels`, 2026-09-21): una sotto-riga che riceve TUTTA la mossa della sua classe e tiene UN solo strumento stampa la stessa cifra due volte sotto due nomi («ETF Obbligazionari a Breve Termine +3000 €» sopra «ABCD +3000 €»). Sopravvive il FIGLIO — lo strumento è la riga su cui si agisce, e la sua sottocategoria resta nominata in Per classe — mentre un nodo con due figli tiene il suo livello, perché «All World» sopra VWCE e un secondo ETF è una vera ripartizione. Su un conto reale il Piano perde così diverse righe e si accorcia di conseguenza. **La funzione prende la lista il cui PROPRIO livello può sparire**: il Ribilancia le passa `move.children`, i piani di flusso le passano i figli di ogni classe e la classe resta, perché porta il chip, la deriva e l'azione.
- **Quale riga è uno strumento è un fatto del NODO, non della sua profondità** (`PlanNode.isInstrument`): da quando il collasso solleva un figlio unico, un ETF può stare a profondità 1, e `PlanRow` che leggeva `depth === 2` gli metteva sotto «→ 100,0%» — cioè «tieni tutto», esattamente la lettura che il suo docstring esiste per vietare. I tre costruttori di nodi-strumento lo dichiarano.
- **The two columns end on one line** (owner, 2026-10-17 and 2026-11-12): at 1440 Bilanciamento sits at its own height (`desktop:self-start`, row 1); Per classe under it takes the grid's `1fr` row (`desktop:grid-rows-[auto_1fr]`, its cell WITHOUT `self-start`) and stops where the Piano ends when the Piano is the taller: its rows stay at the top, its footer goes down to the Piano's last line, the space sits between the two; with a shorter Piano it is the Piano that stretches to Per classe's bottom edge (its cell has no `desktop:self-start` either): the Piano's footer goes down to the last line, the space sits between its body and its footer. From 2026-09-21 to 2026-10-17 the two columns sat at natural height by the AGENTS.md rule (a tile stretched beside a taller neighbour is an empty card): the owner preferred the aligned edges to the void, and Allocazione is the declared exception to that rule, twice (Per classe since 2026-10-17, the Piano since 2026-11-12). On the right the Piano across two rows, the Esposizione full width below; below `desktop:` the tiles follow the DOM order — Per classe BEFORE the Piano — with no `order-*` (since 2026-10-15, § Composizione mobile).
- **A plan that SELLS prices the withholding** (2026-09-21): `estimatePlanSaleTax(planSaleNodes(view), holdings)` reads the leaf nodes — instruments, keyed by holding id — and taxes the realized fraction of each one's unrealized gain (`amount × (value − costBasisEur) / value`, floored at 0) through `estimateSaleTax`, the app's ONE tax rule. `AllocatableHolding` carries `costBasisEur`, `taxRate` and `taxableOnSale` for it (`buildHoldings`; a cash account and a fondo pensione are `taxableOnSale: false` — they contribute 0 AND do not make the estimate unknown, the same two exemptions `calculateUnrealizedGains` applies). **Any taxable leg without a basis or a rate makes the whole estimate `null` WITH a reason**, never a silent zero: the clause is then dropped and the footer keeps saying the tax is not counted. The two must never both appear. The per-euro rule is `saleTaxPerEuro` (`lib/utils/saleTax.ts`), shared with «Con vendite mirate»'s optimizer through `candidateSaleTaxPerEuro` (2026-11-12).
- **«Prelevare 1000 €» vuol dire 1000 € IN MANO** (`solveWithdrawalGross`, 2026-09-21): il piano vende il LORDO che, tolta la ritenuta, lascia la cifra chiesta. **Non è una divisione per (1 − aliquota)**: la ritenuta dipende da QUALI strumenti il piano drena e da quanta plusvalenza porta ciascuno, e quali strumenti drena dipende dall'importo — è un punto fisso, `gross = netto + tax(plan(gross))`, risolto per iterazione (converge perché la tassa cresce molto più lentamente del lordo). Tre uscite oneste: ritenuta non stimabile → vende la cifra chiesta e non promette alcun netto (`grossedUp: false`); niente plusvalenza → lordo uguale al netto; lordo oltre il negoziabile → `exceedsPortfolio`, e la frase dice che il netto non si raggiunge. Le RIGHE sommano il lordo, quindi la frase lo nomina: chi le controlla deve ritrovare la cifra stampata. Il motore con leva si lorda con lo stesso punto fisso (`solveWithdrawalGross` prende il pianificatore come argomento): al motore si chiede il LORDO, e la ritenuta si stima sulle gambe che vende.
- **The leverage engine's trades are the same tree** (2026-09-24). `planInstrument*` trades whole ASSETS; `groupFlowTrades` / `groupRebalanceTrades` (`allocazioneSummary.ts`) turn its orders into the class → instrument tree the plan without leverage draws, so the Piano reads the same on both engines and `estimatePlanSaleTax` prices the sold legs (before, a leveraged plan had no tax, no net and a flat list). Three rules: **a composite order is split across its classes by composition** — the sleeves `buildHoldings` already emits, found through `AllocatableHolding.assetId`, each keyed by its holding id and carrying the whole order in `PlanNode.order` («parte di un ordine da 2000 € di NTSG» — the ticker in the caption, since the name truncates on a phone), because a 60/40 leveraged ETF IS in two classes and the tree is read by class; **a Ribilancia that sells and buys inside one class is TWO moves**, one per action (the engine swaps a 1× ETF for a 2× one to move the leverage), never a net no broker fills — `MoveRow`'s key is class AND action; **the class row's «→ %» is the engine's**, notional over the post-trade market base (`resultingNotionalByAssetClass`), never re-derived from the legs' market euros. A trade no holding matches (not expected: both come from one asset list) lands under «Altri strumenti» as an unpriceable leaf, never dropped.
- **A DORMANT class keeps its row and loses its verdict** (`isDormantClass`, 2026-09-21): neither allocated value nor a target (it exists only because the target document carries a 0% entry). It cannot be off target, so an `OK` chip on it is a verdict on a void — and it was one: Per classe printed «Immobili · OK · 0,0% · 0% · 0 €» while the Previdenza tile, on the same screen, printed «Immobili 60.000 € · 20%», because the house is `excluded`. It takes the `dormant` form of `AllocationRow` (the note says where its money is, «esclusa dall'allocazione · 60.000 €», from `sumHoldingsByClass(excludedHoldings)`), sorts LAST like the residual sleeve, and leaves the counts: the page reads `activeClassGaps(gaps)` for `classCount`, for `offTargetGaps` and for `describeClasses`, never the raw `summarizeClassGaps` list. It is NOT the orphaned target, which is a POSITIVE target stranded behind excluded value.
- **The sub-rows' «corrente» is a share of their CLASS** (`assetAllocationService.ts:903-904` against `:854`) and the column is the same one. The open region declares it with a `TILE_SUB_EYEBROW_CLASS` line — «% della classe · target · gap» — and the tile's footer says the sleeves compensate inside the class. They DO reconcile: sleeve gaps of +10.000 and −4.000 sum to 6.000, exactly the class gap; the defect was that the page never showed it.
- **The Esposizione reading follows its VIEW** (`describeExposure(highlights, view)`, 2026-09-21): it keeps all three facts and opens on the one the reader is looking at. It was `useMemo(…, [exposure])` with no `view` dep, so on «Settori» and «Emittenti» it still named the heaviest holding — the only reading on the page that did not answer its own state. The aside names the base of the percentage column (`describeExposureBase(view)`: «% dell'azionario nozionale» in Titoli and Settori, «% degli strumenti quotati» in Emittenti — the same words the reading uses), because two true figures on two bases with only one of them declared is how «il 46% degli ETF» once sat over a row printing 29%.
- **The row carries NO `aria-label`** (2026-09-21): an accessible name on a `role="button"` REPLACES its contents, so «Espandi Azioni» made a screen reader hear eight class names and not one figure — and this tile IS the page's data table. The expand wording moved onto the chevron as `sr-only`. The band announces its reclassification through a page-level `role="status"` (`describeBandChange`), mounted with the page so it is being watched before it changes.
- **ONE Tab stop per list** (`useRovingFocus`, 2026-09-21): the three `AsideToggle` groups (the primitive itself, `orientation: 'horizontal'`, its Tab stop the SELECTED option), the Per classe class rows and `RankedRows`. «Dettaglio» went from 41 presses to 23; inside `main`, from 27 stops to 8.
- **Deleted on 2026-08-25**: `AllocationHero`, `BalanceScoreGauge`, `RebalanceBandControl`, `ActionPlanner`, `RebalancePanel`/`ContributionPanel`/`WithdrawalPanel`, `AllocationCompositionBar`, `PensionAllocationCards`, `ExposureSection`, `AllocationPageSkeleton`. `CompositionList` prints its share through chartService's formatter since then (it printed `42.4%`).

## Esposizione — la leva come nozionale, quattro destini per ogni euro, una cache per ticker (2026-09-28, issue #402)
- **Due domande tenute separate.** (A) Quanto mette ogni asset in ogni classe lo dice `expandAssetExposure` (gambe e leva, deterministico); (B) che forma ha una gamba azionaria dentro lo dice Yahoo e SOLO Yahoo: quando non ha nulla la risposta è «non letto», mai zero e mai una stima. `esposizione[vista][chiave] = Σ_asset Σ_gamba (valoreGamba × profilo[vista][chiave])`, in `lib/utils/exposureEngine.ts`, NEL BROWSER (`useMemo` sugli asset della pagina): il motore importa `expandAssetExposure` → `assetService` → l'SDK client, che in una route finirebbe nella Lambda; e una risposta pesata sul server resterebbe in cache col resto della pagina che si muove. La route dà solo i profili.
- **Due misure, dichiarate nell'aside.** Titoli e Settori pesano il NOZIONALE delle gambe `equity` degli strumenti quotati (un 2× muove il doppio; di un 60/40 entra la gamba azionaria e la gamba `bonds` è «fuori da questa vista», nominata); Emittenti pesa il valore di MERCATO di ogni strumento quotato una volta (la leva non moltiplica una controparte). Le percentuali sono quote della base della vista (`coverage.base` = letto + non letto), mai del patrimonio.
- **La base è il portafoglio di Allocazione** (`isExposureBaseAsset`: `quantity > 0` e ruolo `tradable`/`frozen`; `excluded` è fuori da ogni vista e da ogni clausola). **«Strumento quotato» è UNA regola**, `isQuotedInstrument` = `hasMarketPrice` più un ticker non vuoto — mai un elenco di tipi scritto a mano nel motore. Ogni gamba di uno strumento NON quotato (casa, conto, fondo pensione, Private Equity) è «non applicabile», anche la gamba `equity` del 70/30 che l'utente ha digitato: non è una composizione pubblicata.
- **Quattro destini e un'identità.** `read + unread + notApplicable + outOfView` = la misura sommata su ogni gamba della base (`LEG_DESTINY: Record<AssetClass, …>`, esaustivo: una classe nuova rompe `tsc` invece di perdere i suoi euro); `named` è la parte dei letti che le righe nominano (in Titoli Yahoo dà ~10 titoli per fondo, quindi molto meno di `read`; in Settori i pesi coprono la gamba). La riga di copertura (`describeExposureCoverage`) è DUE frasi: «In questa vista: 50.000 € di azionario nozionale, letti tutti; i primi dieci titoli di ogni fondo ne nominano il 25%, il resto è «Resto letto». Fuori da questa vista: 10.000 € di obbligazionario; 48.000 € di liquidità, materie prime, criptovalute e strumenti non quotati, senza titoli per natura.» (the figures invented). La prima stesura metteva le quattro cifre in fila e due cifre vicine come «48.000 €» accanto a «50.000 €» si leggevano come «quasi tutto senza titoli» quando era FUORI dalla base (proprietario, 2026-09-28): dentro e fuori stanno in due frasi. I NOMI degli strumenti compaiono solo nel «non letto» (al massimo tre, poi «e altri N»: è l'unica clausola su cui si può agire); il «per natura» dice le CLASSI (`ExposureNotApplicable.byClass`, etichette di `ASSET_CLASS_LABELS` in minuscolo, dalla più grande) più «strumenti non quotati» (`unquoted`: conti, casa, fondo pensione, con tutte le loro gambe). Ogni clausola cade a zero; la clausola «ne nominano il N%» si decide sulle cifre STAMPATE (94% e 94% non la stampano).
- **L'elenco torna a 100 sullo schermo** (`summarizeExposure`): righe in percento intero (l'unità che `RankedRows` stampa), poi «Resto letto» (letto − mostrato) e «Non letto»; lo scarto va a «Resto letto», il resto per definizione, e senza di lui alla riga più grande (Emittenti con poche famiglie); un resto non va mai sotto zero né, se aveva un punto, a zero. `RankedRows` prende `remainders` (un array) da quel giorno.
- **Chi chiede cosa** (`selectProfileRequests`, `lib/utils/exposureRequests.ts`, SOLO `allocationUtils` e `assetPricing` — la route la importa): il modulo dipende dal TIPO (`etf`, `commodity` → `fund`: `topHoldings` + `fundProfile`; `stock` → `stock`: `assetProfile` + `price`; `bond`, `crypto`, `cash`, `realestate`, `pensionFund` → nessuno, `Record<AssetType, …>` esaustivo). Un BTP o una crypto è quotato ma senza modulo: in Emittenti «non letto», con il nome (proprietario, 2026-09-28); un ETC chiede `fund` per la famiglia. La firma «AAPL:stock|VWCE.DE:fund» è l'ultimo segmento della chiave React Query: un ticker nuovo riparte da sé; `staleTime` un'ora.
- **Il profilo porta SOLO le risposte di Yahoo, per modulo** (`InstrumentProfile { fund?, stock? }`, ognuno col suo `fetchedAt`): mai `asset.name`, mai la classe o la composizione dell'utente — il documento è condiviso fra tutti gli account. L'etichetta e l'emittente di un'azione diretta sono `price.longName` di Yahoo, altrimenti il ticker; la riga unita prende l'etichetta del PRIMO contributore (il fondo), quindi il test che lo pinna tiene l'azione da sola. I pesi dei titoli di un fondo sono quote del FONDO e `yahooSource` li divide per `stockPosition` (quote della gamba, `holdingsBasis: 'sleeve'`); senza `stockPosition` restano com'erano e il profilo lo dichiara (`'fund'`), la nota del metodo nomina quei fondi. I settori sono già quote della gamba e non si toccano. `yahooSource` non lancia mai: Yahoo irraggiungibile è `null` (il servizio tiene l'ultima buona), una forma inattesa è un profilo vuoto.
- **La cache è UNA, condivisa per ticker, e il client NON la legge** (`instrument-profile-cache/{encodeURIComponent(ticker)}`, `firestore.rules` `allow read, write: if false`, Admin SDK soltanto; TTL 30 giorni per una risposta utile, 24 ore per una vuota; `force=true` = «Aggiorna» chiede a Yahoo saltando il TTL e tiene l'ultima risposta buona se fallisce). Un modulo assente si chiede e si scrive DA SOLO (`set(…, { mergeFields: ['ticker', module] })`), mai `merge: true` sul documento: terrebbe gli `holdings` di ieri sotto una risposta ora vuota, e la classificazione di un utente non può togliere i titoli a un altro. Il piè di pagina stampa `oldestFetchedAt`, la data della risposta più VECCHIA usata, non l'ora del calcolo. Un ticker vuoto non arriva mai a `.doc()` (lancia in modo sincrono). I documenti orfani di `exposure-cache` restano in produzione (proprietario, 2026-09-28): nessuno li legge. **Dal 2026-11-08 il modulo `fund` porta anche `bond`** (`topHoldings.bondHoldings`: duration effettiva e scadenza media in anni, solo se positive) e `schema` (`FUND_PROFILE_SCHEMA` in `yahooSource.ts`): un documento scritto prima del campo è chiesto a Yahoo una volta ancora qualunque sia la sua età, poi vive il suo TTL; una risposta con il solo `bond` è «utile» (30 giorni). Lo legge il Consulente per il blocco OBBLIGAZIONI (doc/guide/consulente.md § The run), l'Esposizione non lo mostra.
- **La route è owner-scoped** (`GET /api/portfolio/instrument-profiles?userId=<ownerId>`, `assertCanAccessAccount`): fino al 2026-09-28 leggeva `decodedToken.uid` e un membro delegato vedeva la PROPRIA esposizione sulla pagina del proprietario. La coppia è nel test della route (200 proprio, 403 estraneo, 200 delegato con i ticker del PROPRIETARIO) e vista nel browser.
- **Il `Server-Timing` della route dice da dove vengono i profili** (2026-10-05): `auth`, `db` (gli asset del proprietario più i documenti della cache, letti tutti in parallelo PRIMA di chiedere qualcosa a Yahoo), `yahoo` (le risposte mancanti, scadute o forzate), `total`, poi `hits` e `fetched` — i MODULI serviti dalla cache e quelli chiesti a Yahoo, una coppia (ticker, modulo) per conto — e `source=cache` quando `fetched` è 0, `source=yahoo` quando almeno uno è stato chiesto. I conteggi viaggiano ACCANTO alla risposta (`resolveInstrumentProfiles` → `{ response, counts }`), mai dentro: il corpo resta `{ profiles, oldestFetchedAt }`. Chiave, TTL e cache sono quelli di sopra, intatti. Sul mirror (2026-10-05, build di produzione su :3200): every module a hit, `fetched=0`, `total` 9–24 ms; la prima chiamata dopo un `mirror:seed` è `source=yahoo` (i ticker veri non sono nel seed dei profili) e costava 1268 ms. Visto rosso con il TTL utile a zero: la seconda chiamata diceva `source=yahoo`, `fetched=2` (`__tests__/instrumentProfilesRoute.test.ts`).
- **La cintura degli E2E è il seed, non `page.route`**: Yahoo lo chiama il SERVER, quindi `scripts/instrumentProfileFixtures.ts` scrive un profilo FRESCO per ogni ticker quotato del fixture base (`VWCE.DE` con dieci titoli, `AAPL`, `FONDOPENSIONE` VUOTO — un `etf` con ticker è quotato) e `e2e/global-setup.ts` lo ristampa a OGNI corsa (un vuoto vive 24 ore). Falsificato seminando VUOTO `VWCE.DE`: la riga di copertura la nomina come non letta e Nvidia sparisce dall'elenco. La prova che non chiama Yahoo è il test della route (mock a 0 chiamate alla seconda `GET`), visto ROSSO sulla route vecchia il 2026-09-28 (la chiave a tre segmenti non combaciava mai con quella a quattro).

## Esposizione — the per-ticker cache and Yahoo's two modules

Moved here from `AGENTS.md` § Caching and § Shared Constants and Fixed Hooks on 2026-09-30; the repo-wide rule — a
shared cache the client never reads holds nothing of the user's — stays there.

- **A shared per-ticker cache the client NEVER reads** (`instrument-profile-cache/{encodeURIComponent(ticker)}`,
  2026-09-28): rules `allow read, write: if false`, Admin SDK only, the route hands the client what it needs. The
  document holds ONLY the external source's answers, per module, each with its OWN `fetchedAt` (a user's classification
  decides which module is asked, so a module is written alone with `mergeFields`, never `merge: true` on the document);
  TTL per module and per outcome (30 days useful, 24 hours empty, so a «non letto» can heal); a failed refresh serves
  the stale answer and dates it. The client key carries the SIGNATURE of what is asked («AAPL:stock|VWCE.DE:fund»), so a
  new ticker restarts the read by itself; the weighing on user data happens in the browser, outside every cache.
  Nothing of the user's — no name, no class — goes into a document shared by every account (doc/guide/allocazione.md).
- **Yahoo module asymmetry**: funds use `topHoldings` → `sectorWeightings` (snake_case keys matching `SECTOR_LABELS`),
  stocks use `assetProfile` → a title-case `sector` needing `YAHOO_ASSET_PROFILE_SECTOR_TO_KEY` (both maps in
  `lib/constants/exposureSectors.ts`, dependency-free: the server maps, the browser labels). Since 2026-09-28 the two
  are two MODULES of one per-ticker document (`fund` / `stock`), each with its own `fetchedAt`, and the client key is the
  signature of ticker+module pairs — never one key that encodes both.

## What the targets do not name, and what a chip reads (2026-12-07)

- **A sub-category held under a name no target carries has a row of its own**: `AllocationData.untargeted` marks the
  class's residual row and every sleeve HELD under a name the targets do not have (an exact match: «bitcoin» shows beside
  «Bitcoin»); `AllocationBreakdown` lists them after the targeted ones in `AllocationRow`'s `untargeted` variant (share and value,
  no target, no chip). Until then that money was in the class's total and in no row. A contribution never lands on one; a withdrawal takes from it pro-rata
  (`declaredSubTarget`). The cure is in Impostazioni: name it, or rename the target — the rename reaches the instruments
  at «Salva» (doc/guide/impostazioni.md).
- **A sleeve's chip follows its euro gap**: its `difference` — what the chip and `applyRebalanceBand` read — is the gap in
  euro expressed in points of the class's TARGET value (`toLegacyAllocationResult`), while `currentPercentage` stays its
  share of the class HELD. Before, the chip compared two shares of two different bases, and a sleeve could read COMPRA
  with a positive euro gap whenever its class was off target. A class with no target value falls back on the shares.
- **The targets are refused when they cannot be read**: `negative-target` (a class %, a sub %, the fixed cash — checked
  BEFORE the total, or −10 and 110 passed as 100) and `instrument-duplicate` (the same ticker or ISIN on two leaves of the
  whole tree: the SECOND row is refused and names the first, `revealInstrumentField` opens it). Sub-category names are
  written trimmed. `getDefaultTargets()` passes the validation, held by a case of `compareAllocations.test.ts`.
- **Targets are EXPOSURE, and Impostazioni can convert a plan written as money** («Converti in esposizione»,
  doc/guide/impostazioni.md): a fund pinned on a row that invests 90 + 60 per 100 € makes the classes sum more than 100.
  The market split of the snapshots and of Panoramica stays MONEY (`calculateCurrentAllocation`).

## Le tinte d'azione sono TESTO, non slot di grafico
- **`useActionColors` clamps into a measured band** (`ACTION_LIGHT_MAX_L` 0,46 · `ACTION_DARK_MIN_L` 0,80 · `ACTION_CHIP_FILL_PCT` 8, in `allocationUtils.ts`): COMPRA/VENDI/OK come from `--chart-3/5/2`, which are pitched at ~3:1 against a plot area, and this page prints them as a 10px chip label, an 18px plan amount and a 13px gap column — all text, none of it WCAG «large», so the floor is 4,5:1. `__tests__/actionColorContrast.test.ts` holds all sixteen theme blocks to it on `--card` AND on the chip's own fill (the harder surface: a `color-mix` of the text's own hue always pulls the background towards the text — at 14% the same clamp gave 4,06:1, at 8% it gives 4,64:1).
- **The old clamp was DEAD CODE, and that is the trap to remember** (2026-09-21): it matched `/oklch\(/` on `getComputedStyle().getPropertyValue('--chart-3')`, and **the browser answers in CSS `lab()`** — `oklch(0.700 0.160 72)` comes back as `lab(64.8793% 25.0679 78.4211)`. The regex never matched, the function returned its input, and the page shipped the raw slots as text at 2,39–4,02:1 while the hook's docstring claimed to «guarantee contrast in both modes». The parse now lives in `lib/utils/actionColor.ts` (`parseToOklch`, Lab D50 → XYZ → Bradford → OKLab), the TEST calls that function rather than a copy of the rule, and three real browser serialisations are pinned in it.

## Composizione mobile

Composed on 2026-10-15 (its spec, retired on 2026-10-16, is in `git log -- doc/mobile/`; the primitives and the sample page are Hall of Fame's, doc/guide/hall-of-fame.md § Composizione mobile): below `desktop:` the page is one sequence, the desktop DOM (the DOM order is the reading order — DESIGN.md → The First-Screen Rule, 2026-09-27); at 1440 it is the page above with one declared change — the verdict's punctuation, below. The rules are DESIGN.md's (§ 5 → Small-Screen Composition: The First-Screen, Lifted-Figure, Closed-Row and Binding-Clause Rules); here is what this page does with them.

- **THE tile**: Bilanciamento (`alloc-bilanciamento`), first in the DOM at every width, open and never a row (DESIGN.md → The First-Screen Rule). It has no curve to yield (only a chart yields, never the reading): on the fixture the first closed row ends under the pill at 390, registered `false` with `raisedBy: "2026-10-15: Bilanciamento non ha una curva da cedere"` (a surface over the target declares its exception — DESIGN.md → The First-Screen Rule, 2026-10-10; `perf/mobile-budget.json`, doc/guide/prima-schermata-registro.md § Registro delle voci allargate).
- **The strip** (`selectAllocazioneStrip({ balance, gaps })`, `lib/utils/allocazioneSummary.ts`, the owner's choice of 2026-10-10; tone `neutral` on both — a drift is neither a gain nor a loss, The Scope-Is-Not-An-Axis Rule): «Fuori posizione» → `misallocationPct` as the tile's KPI prints it (`percent`, one decimal) → opens `alloc-piano`, and LIFTS that KPI's VALUE from Bilanciamento (`lifts: { section: 'alloc-bilanciamento', block: 'fuori-posizione' }`, `BILANCIAMENTO_MISALLOCATION_BLOCK`); «nulla» (a `null` cell, nothing lifted) EXACTLY when the reading prints «nulla è fuori posizione» — `isNothingOutOfPosition`, the ONE predicate of `describeBalance` and the selector since 2026-10-16: under `MISALLOCATION_FLOOR_PCT` (0,05) AND neither a leverage gap nor wealth in classes without a target, the page passing the selector the same `leverageGapPp` and `untargeted` the reading gets. With untargeted wealth under the floor the reading says «lo 0,0% è fuori posizione e il 12% è in classi senza target» and the cell prints that «0,0%», lifted (until 2026-10-16 the cell said «nulla» on the floor alone — the base E2E fixture, with its house and cash account, sits exactly there). «{Classe} sopra|sotto» → `Math.abs(differencePp)` of the first of `offTargetGaps(activeClassGaps(gaps))` (the class farthest in POINTS, a dormant class never) in `pp` with one decimal, the verdict's own figure → opens `alloc-per-classe`; with every class in the band a `null` cell «tutte in soglia». Each cell prints EXACTLY what the reading or the verdict prints (`__tests__/allocazioneSummary.test.ts` holds the identity); the score is never a cell — it is the headline and the ring.
- **Lifted blocks** (The Lifted-Figure Rule; `BilanciamentoTile.liftedFigures`, `BilanciamentoLiftedBlock = 'fuori-posizione'`, guarded by `isBilanciamentoLiftedBlock`; `LIFTED_FIGURE_CLASS` = hidden below `desktop:`, the tablet included since 2026-10-16): only the KPI's VALUE hides — «… € da spostare», which nothing else prints, stays under the label (of a lifted block only the repeated figure hides); the reading «il 3,5% è fuori posizione» stays whole (only blocks are lifted — both DESIGN.md → The Lifted-Figure Rule, 2026-10-10). At 1440 the KPI is whole (no strip). The hiding itself is proved by a render test (`__tests__/bilanciamentoTileLifted.test.ts`, 2026-10-16): the 390 spec runs on the base fixture, whose cell is «nulla», so its lifted branch never runs there.
- **The rows and their aside, in DOM order** (`ALLOCAZIONE_SECTIONS` and `resolveAllocazioneSections({ hasRows, hasPension, exposureFailed })` in `allocazioneSummary.ts` since 2026-10-16, held by `__tests__/allocazioneSummary.test.ts`; ids `ALLOCAZIONE_SECTION_IDS` there too, the words `ALLOCAZIONE_CLOSED_ASIDES` in `allocazioneNarrative.ts` — never a figure): `alloc-per-classe` «corrente, target e gap» · `alloc-piano` «Ribilancia, Versa o Preleva» (the mode toggle, a control, opens the panel's first row) · `alloc-esposizione` «titoli, settori, emittenti» · `alloc-previdenza` «il fondo nel mix» (present with a pension fund; `resolveAllocazioneSections`). Per classe comes BEFORE the Piano — the desktop DOM, every tile a direct item of the grid (until 2026-10-15 `order-1/3/2/4/5` put the Piano second on a phone). The Piano's amount and mode stay page state. «Modifica target» stays after the last row and before the Dettaglio, outside `PageRest`. All closed on a first visit (the memory, below). Without an asset there is no row, no `PageRest`, and the controller knows none (`hasRows` false: the empty branch renders the verdict alone — until 2026-10-16 the four rows were known there).
- **Esposizione reads only once its row has been opened** (`usePortfolioExposure(ownerId, assets, { enabled })`, the third argument additive, default `true`, in AND with `!!ownerId && signature !== ''`): the page passes `enabled = !sections.compact || !!collapse('alloc-esposizione')?.mounted`, because React Query fetches a key as soon as ONE observer is enabled — unmounting the row's content is not enough, the hook inside the tile has to be off; off, `profiles` is `undefined` and `computeExposure` does not run, an empty signature included. `useCompactLayout` is true from the first render inside `ProtectedRoute`, so a phone never starts with `compact` false and a read already fired (`e2e/allocation.mobile.spec.ts` counts the requests at zero while closed). The page reads the query's state without reading it — `useInstrumentProfilesState(ownerId, assets)`, an observer on the SAME key with `enabled: false` (`isError`, `hasProfiles`, `refetch`) — and the row carries `failed = isError`. **A failed FIRST read** (no profiles ever read) is an `ErrorNotice` row below `desktop:` (`collapse`, `live={false}`, «Riprova» = the observer's `refetch`, which fetches regardless of `enabled`); **a failed «Aggiorna» over profiles already read** keeps the tile with its own notice, which loses `role="alert"` as a row (`collapse` present), and the row is `failed` all the same — red eyebrow once closed, `PageRest`'s one live node («Una sezione non è stata letta: Esposizione.»). Both branches are in `e2e/allocation.mobile.spec.ts`: the first read through `page.route(…, abort)` before the row opens, the failed «Aggiorna» by aborting once the coverage line is on screen (since 2026-10-16). At 1440 the tile is the tile of today, `role="alert"` included. **An unread slice is never a failed read**: `failed` is the query's `isError` alone, never a partial coverage. The coverage line stays in the panel, over the list — never in the strip nor in the aside (it carries amounts). The band's `role="status"` region stays: it announces a gesture, not an error.
- **`binding` clauses and the `scope`**: **an unreachable target is `binding`** (`orphanSentence`): it changes the meaning of every figure above, so its sentence waits behind «Il perché» while its line stands under the strip (`describeOrphansBindingLine`, 2026-12-23 — before: it cancelled the cut and the whole paragraph came back): one or two targets by name, «Target non raggiungibile: Immobili → Prima casa (70%)», the percentage as the target is written (a sub-category's is a share of its class, a whole class's a share of the portfolio); from three, or past 90 characters, the count, «3 target non raggiungibili: valore tutto in asset esclusi» (a class with no sub-category left in reach counts beside them). No `scope`: the page has no caption to keep in sight.
- **The cut** (`buildAllocazioneVerdict`; the phone's cut needs a full stop, at 1440 too — 2026-09-27): the first clause — the drift, or «Tutte le classi sono entro la soglia…» — is now a SENTENCE and the lead; the leverage and the next money follow as sentences of their own («…meno. La leva è 1,30×…», «…. Con 1000 € in più compreresti…»), at 1440 too (until then «;»). `restLabel`: «la leva» with the leverage clause alone, «dove vanno i prossimi soldi» with the next-money clause alone, «la leva e i prossimi soldi» with both; with neither, «il target non raggiungibile» / «i target non raggiungibili», and with nothing after the first sentence (`leadLength` stays `undefined`) «gli scarti dal target», or «le soglie» in band. **The page may send the first sentence behind the tap too** (`composeClosedVerdict`, 2026-12-23): with one class off target the strip's second cell prints the same drift, in band the sentence says no figure of its own (the «±2%» is prose, not a `mono` segment), and past 160 characters it does not fit; two classes off by the same points keep it, because a cell stands for one figure of the sentence, never for another class's equal one. The button then names that sentence first (`titleOnlyRestLabel`, 2026-12-24): «gli scarti dal target e i prossimi soldi», «le soglie», with «la leva» and the unreachable target or targets beside them.
- **Absences**: loading — the assets, the settings or the goals still being read — is the header over `TileGridSkeleton`; a failed read of any of the three is ONE `ErrorNotice` for the whole page with «Riprova», checked BEFORE the empty branch (`[]` on failure is not a new account); nothing recorded (no asset, or no allocation to compare) is the verdict alone with «Modifica target» under it below `desktop:` — no row, no strip, no `PageRest`. The one failed read that is a row is the Esposizione's (above).
- **The memory**: `mobile-sections:allocation`, per device and browser, not per account; absent or unreadable → the page's defaults, every row closed (no `defaultOpen`). «Il perché» is never in it: it opens for the visit (since 2026-12-23; DESIGN.md → The Closed-Row Rule); a failed Esposizione row opens on every visit whatever the memory says, until closed.
- **768 and the landscape stage** (since 2026-10-16; `lib/utils/tabletComposition.ts`; DESIGN.md → The First-Screen and Closed-Row Rules, doc/guide/shell.md § The landscape stage; the landscape tablet's spec, retired on 2026-10-16, is in `git log -- doc/mobile/`): at 768 two columns — Bilanciamento on both, «Il resto» on a row of its own, Per classe beside Piano and Esposizione beside Previdenza (without a fund the Esposizione, alone, takes the row), an open row whole. **On a tablet in landscape** (a content box ≥ 880px below 1440: 936 at 1024×768 beside the icon rail) the page is a STAGE: on the left the short verdict (title, first sentence unless the strip repeats it, the strip on one row, the unreachable targets' line, «Il perché») and Bilanciamento under it, 16px apart, both sticky when the left stack fits the screen, the tile reaching the fold; on the right the 360px INDEX, ONE card with «Il resto» and every row flat under hairlines, each opening in place (the Esposizione's failed read too, open in the index), at least as tall as the left stack. **At 1440 the left column is placed on the grid, not wrapped** (2026-10-16, so «Il resto» and the rows fit one index): Bilanciamento on row 1, Per classe on row 2, Piano across both, `desktop:grid-rows-[auto_1fr]` — the `1fr` row takes Piano's extra height, so Per classe sits right under Bilanciamento as the old column made it; 1440 visually identical.
- **The closed rows answer in the index** (DESIGN.md → The Closed-Row Rule, 2026-10-16, landscape only; `describeAllocazioneClosedAnswers` in `allocazioneNarrative.ts`, through `RowAnswers`; a `null` keeps the row's aside, and below landscape every row keeps it):
  - Per classe: «{class} {±€ compact}» (the class farthest from its target in EURO, + too much, − missing, uncoloured); null with every class OK or past 22 characters.
  - Piano: «quattro operazioni» / «una sola operazione» / «nessuna operazione» (Ribilancia's moves in words, no figure); null in Versa and Preleva, on the leverage engine and when every move is blocked by non-tradable holdings.
  - Esposizione: always null (its profiles are read only once the row is opened: an answer after a first opening would make two visits differ).
  - Previdenza: «{class} {%}» (the funds' own mix, its largest slice, to the unit).
- **The specs**: `e2e/allocation.mobile.spec.ts` (`mobile`, base account: the two cells, «Il perché» closed over the next money with no binding line, the lifted KPI's branch (never taken on the base fixture: the render test above holds the hiding), the DOM order with `#alloc-piano-panel` empty and `inert`, the cell opening the Piano with the focus, zero requests to `/api/portfolio/instrument-profiles` while closed, the failed row with its one live node through `page.route(…, abort)`, the memory across a reload, no `order-*`, no overflow), `e2e/allocation.spec.ts` (1440: no `-trigger`, the strip hidden, «. Con 1000 €», the KPI whole — seen red on 2026-10-16 with `useCompactLayout` forced true —, the two columns ending on one line in the three modes and with the amount cleared (seen red with `desktop:self-start` back on the Piano's cell, 2026-11-12)). In Vitest the strip and the rows are `__tests__/allocazioneSummary.test.ts`'s, the closed rows' answers `__tests__/allocazioneNarrative.test.ts`'s, the lifted KPI `__tests__/bilanciamentoTileLifted.test.ts`'s; the first screen is the `allocazione` surface of `perf/mobile-budget.json` (`npm run mobile:budget`).

## Per-page blind spots

- **Beside the leverage or the next money «Il perché» never names an unreachable target** (2026-12-23) while the first sentence stays in view: the button reads «dove vanno i prossimi soldi», and the target's sentence is behind it too; its line stands above, under the strip. With the title alone the button names it (2026-12-24).
- **An unreachable target under 0,5% prints «(0%)»**, in the sentence and in its line: the percentage is rounded to the unit.
- **Without assets the page carries one link, «Apri Patrimonio»** (2026-12, `!hasAssets`): the plan needs the instruments, recorded in Patrimonio; a link under the verdict, never the dialog (doc/guide/stati.md).
- **The leverage engine buys instruments, not empty sub-categories** (2026-12-03): a class or a sub-category with a target and no instrument, held or created, gets nothing and its euros go elsewhere, where the class plan names the sub-category alone. Targets above 100 with no leveraged instrument created keep the class plan, which buys more than it sells. The specific assets' weights do not reach it, and two instruments of one leaf split an order in equal parts (five accounts, five equal deposits). With new money a reserve left whole in euros reads under its PERCENT target on the larger capital, and «Restano fuori soglia» may list it (2026-12-08, read and left: the figure is true); the tile's rows still draw today → target, not what the orders leave.
- **A loan in the allocation** (2026-10-17): the Dettaglio's frozen and excluded lists print a loan's share of ITS group as a negative percentage (e.g. «−60%» for a mortgage over the net excluded figure) — honest, a share of a net total; the base E2E fixture holds no loan, so the netting is Vitest's alone (`compareAllocations.test.ts`) and seen on the mirror; a mortgage whose property was deleted sits in the base as negative Immobili (nothing left to follow); a loan still stored `allocationRole: 'excluded'` by the old form or the migration reads nothing from it.
- **Allocazione**: `e2e/allocation.spec.ts` since 2026-09-21 (roving focus, the row's own figures, the sub-category base, the rebalance's descent, no sideways scroll) — it does NOT cover a loan (`loan`, since 2026-10-10: out of the allocation through `allocationRole: 'excluded'`, held by `__tests__/loanAssets.test.ts`; the base fixture holds none), nor the withholding, whose figure depends on cost bases the base fixture does not carry, nor the leverage engine, since the base fixture holds no leveraged asset (its tree is pinned by Vitest, `buildPlanView under leverage`; the Piano with a fund still to be bought by `allocation.consulente.plan.spec.ts`); Esposizione reads `/api/portfolio/instrument-profiles` on mount at 1440 and on the row's first opening below it (Yahoo only for a ticker whose cached answer aged out: 30 days useful, 24 hours empty — a «non letto» heals by itself within a day, or at once with «Aggiorna») and truncates names at 128 px; the base seed's house has no `allocationRole`, so it is `tradable` and lands among the «strumenti non quotati, senza titoli per natura» with the cash account and the pension fund (a fixture truth, the same the Per classe rows show); a holding of a European listing (`ASML.AS`) does not merge with Yahoo's `ASML` inside a fund — no ticker alias by decision (owner, 2026-09-27; the same decision rules out a Paesi or Valute view, which Yahoo does not publish while justETF scraping is excluded since 2026-05-14, any curated table of instruments, and any normalisation of Yahoo's issuer names); an issuer can sit on two rows when Yahoo spells its family two ways; a class held WITHOUT a target never enters `byAssetClass` (`compareAllocations` iterates the targets), so the score charges it as drift — the Bilanciamento reading names it, the verdict lists only targeted classes; a Ribilancia is «a saldo zero» only when the in-band classes carry no gap; «Modifica target» points to Impostazioni even with goal-derived targets; theoretical specific-asset targets are rows without a tick; `BandToggle` snaps 2 or 5 typed in the custom field back to the preset.
