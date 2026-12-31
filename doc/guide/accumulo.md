# Allocazione › Accumulo (PAC)

*The question it answers: «il mio piano di accumulo sta funzionando, e cosa compro questo mese?»* A second tab of
Allocazione (`?tab=accumulo`) next to Bilanciamento. A plan splits a monthly inflow over instruments by target
weight, month by month, proposes the purchases and never writes a transaction on its own.

## Rules

- **One draft-or-active plan per account**, stored in `accumulationPlans/{id}` (`userId` = the owner). The lock
  `accumulationPlanLocks/{ownerUid}` (`openPlanId`) is written in the plan's own transaction — create, close, delete,
  reactivate — so two concurrent creations leave one plan (2026-11-12; a client transaction cannot query, hence the
  lock document). A lock naming a plan that no longer exists reads as free: the plans' read rule allows a missing
  document (`resource == null`). Both rules are in `firestore.rules` and **must be published by hand** (`npx firebase
  deploy --only firestore:rules`); until then the tab cannot read the collection. Published by the owner before
  2026-11-17, ahead of any deploy (additive: two new collections); no migration, no plan existed in production.
- **A plan is a list of positions** (a label, a target weight, the member instruments and the one that BUYS,
  `buyAssetId`). Weights sum to 100. A plan is CREATED and REVISED by the guided path (§ Il percorso: creare e
  rivedere); there is no editor (2026-11-21). A plan started from outside the
  path — «Crea un PAC con questi pesi» in the model's dialog — arrives as ONE `PlanSeedDraft` (since 2026-11-20 the
  path's browser draft) (`positions`,
  `disposals?`, `optimizerSnapshot?`, 2026-11-17), never a second seed shape. «Con vendite mirate» seeds its
  `disposals` (`seedDisposalsFromSale`, 2026-11-18): the whole position of an instrument out of the model or brought
  to 0% (`soldOutKeys`: never one merely out of the model, like a money-market fund — found at the tour), and then no
  position; whole shares
  (never the last; of a single bond, what its lot allows) of one kept, `estimatedProceedsEur` in cents; never the liquidity nor a property.
- **A money-market fund may be SOLD, never bought** (`isPlanCashFund`, owner 2026-11-18): a disposal, never a
  position. Its sale only moves cash onto the accounts, so the reserve rises by it (`planCashFundSaleEur` →
  `resolvePlanReserve(…, cashFundSoldEur)` → `resolveAccountReserveEur`): only the euros above the quota become the
  plan's. The path's and the revision's reserve are proposed with the seeded sales; a money-market sale comes from «Con vendite mirate»
  only — no code path adds it by hand on «strumenti» (`listAddableAssets` reads `isPlanBuyable`; corrected 2026-11-19).
  `resolvePlanReserve` takes an optional last `sourceIds` (2026-11-19): given, its accounts' sum reads those
  accounts only and the cash on the others counts as outside the plan — the Consulente's plan stage passes the
  investment account; absent, the function is unchanged.
- **The engine is pure** (`lib/utils/accumulationPlanUtils.ts`): `scheduleInstallments` lays the months, `matchPlanExecutions`
  (`accumulationPlanMatching.ts`) pairs the registry's BUY transactions with the planned lines, a late month carries
  its shortfall into the next. Sentences live in `accumulationNarrative.ts` and `accumuloSummary.ts`, never in a
  component.
- **The reserve is the allocation's cash quota, and it is refilled before anything is bought** (owner, 2026-11-17).
  The quota (`resolvePlanReserveEur`: the cash target's fixed amount, or its percentage of today's allocated base
  rounded up to the euro) covers the whole cash class, a money-market fund too, while a plan spends only from the
  accounts — the sources are the real accounts only (`isPlanSourceAccount`, the path lists nothing else): the path's «Riserva» starts from the quota minus the cash held outside the TICKED accounts
  (`resolvePlanReserve(…, sourceIds)` → `resolveAccountReserveEur`) and stays editable; a revision starts from the plan's own reserve, as
  typed (§ Rivedere). The empty tile and the no-plan verdict print
  the whole cash class against the quota («Nella liquidità hai X €, entro la quota dell'allocazione (Y €)»). When
  the source cash is below the reserve, the sales and then the monthly inflows bring it back first:
  `computeUsableLiquidity` returns `shortfallEur` and `refillMonths`, `L` = cash above the reserve + max(0, sales +
  inflows − shortfall), and `scheduleInstallments(…, refillMonths)` leaves those first months empty and spreads `L`
  over the rest, so the cash never falls under the reserve (each instalment ≥ the inflow). A month with no line is the
  verdict state `quiet` («A gennaio le entrate riportano la liquidità alla riserva: la prima rata è a marzo.»), the
  Piano gets no note, «Questo mese» says why (`describeQuietMonthReading`); the recalibration's cash ceiling is the cash above the reserve + the sales + THIS
  month's inflow − the shortfall (the inflow counted as the calendar counts it, owner 2026-11-17: without it a plan
  just revised proposed «prezzi cambiati» with the prices still), and a refill month proposes no recalibration. A month with no line is not an instalment: «n di m rate chiuse» and a closed plan's row
  count only the months that buy (`countPlanInstalments`), and a closed plan's planned euros subtract the gap. So does «Questo mese»'s
  aside (owner, 2026-11-19, the rule kept): «rata k di n» over the months that buy, «dicembre 2026 · solo riserva, prima rata a
  febbraio» on a refill month (`locateOpenMonth`), the year added once the first instalment is 12 months away or more
  («prima rata a febbraio 2028», 2026-11-20); the calendar reads «Solo riserva» on it (`describeInstallmentStatus`, never
  «Registrato»), and the months bar never fills it (`isInstalmentClosed`).
- **A sale counts from its month** (owner, 2026-11-19). `PlanDisposal.monthIndex` is an absolute month of the plan
  (absent = 1, `disposalMonthIndex`); `computeUsableLiquidity(…, firstIndex)` returns `dueProceedsEur` (the sales of
  the first scheduled month, spent at once) and `monthShares` (`spreadMonthShares`), and `scheduleInstallments(…,
  refillMonths, monthShares)` lets the proceeds enter the instalments from their month. A later sale first refills
  what is still missing of the reserve, so `L` does not depend on the months. When no month buys, the residual is the
  whole `L` (owner, 2026-11-19: it read 0 before). The path puts a month on every open sale, whole or partial
  (a new quantity keeps the month), a sale added in a revision
  starts at the first revised month (a late saved sale keeps its month until it is moved, § Rivedere), and the schema refuses a month past the last instalment (`sale_month_out`). The
  path's summary says each month a sale raises the instalment («Da febbraio la rata sale a 1800 €: entra il ricavato
  di …», `listSaleSteps` → `describeSaleStep`), and its reading counts only the months that buy
  (`summarizeBuyingInstalments`: «10 rate: in media … ; la prima, febbraio, …»); the true figures are the first
  instalment and the sale-step sentences (owner, 2026-11-19). The matcher's `upcoming` state: a sale
  of a later month reads «In programma · feb 2027» with no «Registra»; a ledger sale made before it is «Da
  confermare», and «Ignora» brings it back to `upcoming`.
- **The swap** (owner, 2026-11-20, found on the mirror tour: «vendi due ETF e con il ricavato compra il BTP€i» put
  the proceeds in the reserve, and the BTP€i was bought in pieces from the first rata). `PlanDisposal.reinvestAssetId`
  names the asset of a position the sale buys at once (`swapTargetOf`: open, a priced target that is a position's
  `buyAssetId`, never the sold asset — the schema's `swap_target` otherwise). Its proceeds stay out of the pool, the
  refill and `L` (`computeUsableLiquidity` → `swapProceedsEur`, `swaps`); `resolvePositionStates` counts them in the
  bought position's value, so the rates do not buy it again. `scheduleInstallments(…, swaps)` buys the whole
  units the proceeds pay for (`affordableUnits`; of a single bond, what its lot allows) in the sale's month, even a refill month: added to the position's rate line when it has one, else a
  line `swap: true`; the cents left go to the residual. A target with no price sends the sale back to the pool. A month
  of swap lines alone is no instalment (`isRegularLine`, `locateOpenMonth` → `swap`): the aside reads «dicembre 2026 ·
  scambio, prima rata a febbraio 2028», the calendar «Scambio da fare»; sales that buy one instrument in one month are ONE purchase on their summed proceeds (`computeUsableLiquidity` merges them: the mirror had two lines and two orders); the verdict counts the rate as the months that buy (`countPlanInstalments`): before the start «N rate; a dicembre lo scambio: il ricavato delle vendite compra X», in the swap month «Scambio di dicembre: …» with «Prima rata a febbraio 2028, …», a month with nothing to buy beside late lines «Niente da comprare a gennaio, 1 in ritardo», a refill month «Rata k di n» on the NEXT rata (it read the month index over all the months before); the recalibration adds the swap's units to the
  suggested ones; `diffRevisionDisposals` reads a changed swap as a changed sale (removed + new). «Questo mese» draws a swap's purchase under the sales that pay it, «Con il ricavato: X» with its own Registra, from the moment the sales are registrable (before the plan starts too; owner, 2026-11-20: the sales read «Da fare» in November and the purchase appeared only in December, as a line of the rata); it is never among the rata's lines (`renderLine`, `swapRows`). The path keeps
  the swap on a new quantity or month (`PlanPathSale.reinvestAssetId`) and sets none.
- **A single bond is bought in lots** (owner, 2026-11-23; built 2026-12-03). `lib/utils/bondLot.ts` is the ONE place that
  turns «Taglio minimo» and «Multipli di» into units (`lotRuleOf`; null for anything but a single bond whose unit has a
  known nominal). `PositionState.lot` carries the rule and the units held today: `scheduleInstallments` buys the minimum
  first and then whole steps (`buyableUnits`), a month whose money is under an order buys nothing and its money waits in
  the carry (the same `carryInEur` a share's cents use), the swap obeys the same rule. The last month's spending of the
  leftovers places a bond's order only when at least HALF of it is still lacking; any other instrument keeps the old rule,
  one unit on any deficit. The recalibration spends the carry that waited (`carryIn`) and takes it out of the split: the
  cash is on the account, `totals` counts it already, so it is never added twice. On the LAST instalment it hands out the
  leftovers as the calendar does, for every instrument (`spendLeftovers`, ONE function for both; owner, 2026-12-04: with the
  prices still it proposed 0 where the calendar buys a lot, and one unit less of a fund; `__tests__/accumulationPlanRevision.test.ts`). «Con vendite mirate» sells whole steps
  that leave the minimum (`sellableUnits`). **When it buys is said**: `summarizeLotPurchases` →
  `describeLotSchedule` («BTP X si compra a tagli da 1000 di nominale: 2 acquisti da qui alla fine del piano, il prossimo
  a marzo 2027.», or «…non verrà comprato.») on four surfaces: the path's summary (creating and revising), «Questo mese» with an
  active plan (a draft says it on the path), the tick of «Applica» — always as a reading, never a warning; silent when the bond buys every month. Two choices of the owner's (2026-12-03):
  the nominal is printed as the app prints its amounts, four digits with no dot («1000»); a bond the plan only HOLDS —
  no money set aside for it (`LotPurchases.waits`) — gets no «non verrà comprato».
  The months one by one are in «Calendario»: a row opens on its purchases, and its chevron says so (owner, 2026-12-04).
- **The open month says why its instalment is under or over the monthly amount** (2026-12-08; the owner read «gennaio
  2027 — 833,65 €» and «febbraio — 1.472,41 €» on a 1.300 € plan with nothing to explain it). `describeInstalmentCarry`
  in `lib/utils/accumulationCalendarNarrative.ts` (the calendar's own module) reads only the plan document: per position,
  the carry leaving the month (the NEXT instalment's `carryInEur`) minus the one entering it. The rises of the positions
  that bought nothing are the euros that «passano a febbraio», with the reason — «la quota di N strumenti non arriva a
  una quota intera» counting them, «…e quella di un titolo non arriva a un taglio» for a bond in lots
  (`planCarryPositionKinds`, `hasBondLot` on the position's instrument: today's `buyAssetId`, else — a position a
  revision replaced or dropped (`buildRevisedPlan`, the path's `isSoleMember`), whose earlier months keep their carry
  under the old id — the `assetId` of the latest line that bought for it), «…e quella di un altro strumento non arriva
  a un acquisto intero» (alone: «la quota di uno strumento non arriva a un acquisto intero») for a position whose
  instrument resolves to none — dropped before it ever bought, or its asset gone: the document keeps no older
  positions, so the reason is the one true of a unit and of a lot; three reasons read «A, quella di B e quella di
  C»; the rises of the positions that bought are a figure of their
  own, «Altri Y € sono i resti degli acquisti: si comprano solo quote intere.», or «Y € passano a febbraio: si comprano
  solo quote intere.» when no idle position's rise is said; the falls are
  «Entrano [anche] X € rimasti dai mesi prima». The last month: «Ultima rata: entrano X € rimasti dai mesi prima.» (no article before a figure: «i 8 €» wants «gli»; and «passano ad aprile», «ad agosto»)
  and «Restano Y € di liquidità.» from `residualEur`, with no cause: it also holds a swap's whole proceeds when its
  asset has no price, which may well buy another unit. A sale's proceeds or a swap
  raise the lines, not the carry, so they need no clause. Null on a month that is no instalment (`buysRegularly`: only
  the reserve, only a swap), null on a month that is no longer the schedule's — nothing rewrites `carryInEur` after
  scheduling, so a regular line skipped, executed at another quantity than planned (`executedQuantity` ≠
  `plannedQuantity`; at the same quantity and another price the sentence stays) or recalibrated silences the month
  (`stillTheSchedule`). A recalibrated month is told by `InstallmentLine.recalibrated`, written by `applyRecalibration`
  on every line it leaves, executed ones too (a dropped line leaves no trace of its own); a month recalibrated before
  that mark is told by its price: a line of the first schedule (before any revision) priced otherwise than
  `baseline.pricesEur`. The next month keeps its sentence: its lines were sized on its own saved carry, and skipping
  or recalibrating this month rewrites nothing after it. And
  under `CALENDAR_CARRY_MIN_EUR` = 1 € per part: each carry is recorded rounded to the
  cent, and a month's figures are sums of DIFFERENCES of two such values (the next month's carry minus this month's),
  each off by up to 1 cent — a sum over P positions is exact within P × 1 cent, under 1 € for fewer than 100
  positions (only the last month's plain sum of carries is within P × 0,5 cent); under 1 € the sentence would explain
  a rounding. Printed under the open row's button, `text-[12px] text-muted-foreground`, never on a closed row.
  `__tests__/accumulationCalendarNarrative.test.ts`, `__tests__/accumulationCalendarDialog.test.tsx`.
- **The default source account** (owner, 2026-11-19): Impostazioni › Spese › «Conto per gli investimenti»
  (`AssetAllocationSettings.investmentCashAssetId`, doc/guide/impostazioni.md); `resolveInvestmentAccountId` — the path
  pre-ticks it alone while it is still a plan source account (`isPlanSourceAccount`), and nothing when it is gone.
- **The review month** (owner, 2026-11-19): a plan may carry `reviewMonthIndex`, the plan month the Consulente asks
  to look at it again — no app path writes it yet on 2026-11-19 (the Consulente's operating plan is to); in that month
  «Questo mese» shows `ACCUMULO_REVIEW_DUE_NOTE` with «Rivedi il piano» (`isPlanReviewDue`), and a revision saved in
  the month hides the note (the field stays); a continued draft keeps it (`updateDraftPlan` replaces the draft whole, § Il percorso), a revision keeps,
  replaces or clears it (`PlanRevisionInput.reviewMonthIndex`: absent, a number, `null`).
- **«Registra» opens `TransactionDialog` prefilled** from the planned line and links the transaction on save
  (`onCreated`); an instrument with no asset yet is created from «+ Nuovo asset» (`AssetDialog`, `createEmpty`).
- **«Rivedi il piano»** opens the path in revision (§ Rivedere): the months from the first intact one are rewritten;
  closed installments keep their lines (`buildRevisedPlan`). **«Riattiva»** reopens a plan interrupted under 30 days ago while none is open.
- **With an active plan the Bilanciamento verdict does not change**; the Piano opens with one note and «Apri Accumulo»
  (`describePacOverlap`, `findPacSubstitutions`; owner, 2026-11-12).
- **A plan not started yet** (its first month after today) is the verdict state `scheduled` («Il piano parte a …:
  prima rata di X € in n acquisti[, a <the first month that buys>].»), with no strip, and the Piano shows no note (`summarizePacMonth` is null before
  month 1, `lib/utils/accumuloMonth.ts`).
- **A plan buys only what «Registra» can write**: `isPlanBuyable` — a ledger type, role tradable resolved WITH the
  asset it finances (`resolveAllocationRoleWithin`), not a cash-class fund. «+ Aggiungi», the seeded positions, the
  draft's validation and the empty tile's preview read this one predicate.
- **Every euro field is rounded once, at the service boundary** (`roundPlanEuros` in `accumulationPlanService.ts`);
  the engine rounds what it records and keeps the month-to-month carry exact, so the plan's total is kept to the cent.
- **The suggested instalment is the median of the monthly savings** over the last full months (3 to 12, the
  cashflow block's `volatility.savings.median`, `useMonthlySavingsMedian`), floored to the ten; none under three
  months or on a failed read (owner, 2026-11-12: the median, never annual savings / 12). The expenses are FIRE's `recent` window, read only while the path's
  «Versamento» or the empty tile is on screen.
- **The review date**: when the plan would end after the Consulente's «rivedi entro», «Questo mese» and the path's summary say so in one
  note (`planEndsAfterReview`, `describePlanPastReview`).
- **The tab is loaded on demand** (`lazyComponent` in the page, preloaded when idle); its fallback is its own loading
  state, `AccumuloTabSkeleton` (`e2e/lazyTabLanding.ts` holds the landing). The Piano's note reads through slim
  modules so the page imports none of the path, and even those arrive on demand (2026-11-17, doc/guide/velocita.md
  § Registro): `useAccumulationPlans` imports `accumulationPlanRead` (and `accumulationPlanDoc`) inside its query,
  `usePacMonth` imports `accumuloMonth` (and `planMonths`) once a plan is active, `selectOpenPlan` lives alone in
  `openAccumulationPlan.ts`; the plans' key is persisted (`PERSISTED_QUERY_PREFIXES`), the model's too since 2026-12-30: reopened, the tab draws with no read; the model's actions wait for its reread (`accumuloTab.test.tsx`, `e2e/accumulo.persisted.spec.ts`).
- **The page's money is in euros of the month**: the installment is ONE figure («Rata di ottobre»); the average is
  named only in the path's summary (`describeStep3Summary`; its amounts mono, never its words, 2026-11-20).

## Il percorso: creare e rivedere

`/dashboard/allocation/piano` (2026-11-20; owner: «deve essere il più semplice possibile»): a PAGE, one 720px card per
screen (`PathCard`, DESIGN.md → The Path-Scene Rule), the same shape as Compravendita. The rules are pure in
`lib/utils/planPath.ts`, the words in `planPathNarrative.ts`.

- **Eight screens, one question each**: partenza (the model, today's weights, zero; «Dai pesi che hai appena calcolato»
  with a seed, «Dalla bozza che avevi» with a draft, chosen first; «Le quote che avevi scritto vengono sostituite.» only once a quota differs from what the start gives,
  `planPathQuotasTyped`, 2026-11-20 — it showed at the first choice) · versamento (the median's «Usa …») · durata (1–60,
  chips 6·12·24·36; the first instalment is the month after «Conferma») · conto (checkboxes, «Conto per gli
  investimenti» pre-ticked alone; none with several accounts and no setting; never saved as the setting) · riserva
  (`resolvePathReserveEur`: the computed figure follows the accounts until typed, «Torna a …» clears it) · vendite
  (quantity — empty = every share, never on a group's member; every share reads as the number held, the typed text kept while the field has the focus, owner 2026-11-21 — the month 1–months and the tax line) · strumenti (ONE
  list: «oggi x%», the quota, the sum, «Ridistribuisci il resto», «Aggiungi uno strumento» with «Nuovo strumento…» →
  `AssetDialog` `createEmpty`) · riepilogo (`describeStep3Summary` on `buildDraftPreview`, the sales' taxes, the two
  warnings, the review note, the model box: on when the quotas differ from the model, or no model exists). The sales come BEFORE the instruments: a sale of
  every share takes its row away (its quota to «Ridistribuisci»); a quantity typed after it brings the row back at 0 %.
- **The blocks**: each screen's sentence disables «Avanti» (`describePlanPathBlock`); the summary repeats them in
  order, then the engine's gate on the draft (`firstPlanPathRefusal` → `validateDraftAgainstAssets`).
- **The browser draft** `plan-path-draft:v1:{ownerId}` (`pathDraftStorage`): written on every change, nothing in it
  trusted — the proceeds are recomputed at today's price, a restored draft is reconciled with today's assets (a gone
  account or instrument dropped, the pending «Nuovo asset» label renamed, a held buyable instrument with no row added
  at 0 %; the reconciliation runs in render when the asset list changes — `seenAssets`, not an effect, the lint's
  `set-state-in-effect`). The open plan decides (`restorePlanPathDraft`): with a draft in Accumulo the browser draft counts only if it
  carries that draft's id, else the server draft at the first screen. «Ricomincia» (armed) → the initial draft; a seed
  is lost. The host mounts the wizard only on plans fetched AFTER mount (`refetchOnMount: 'always'`: a link from
  Accumulo finds the list fresh in the cache and would never refetch — found by the browser spec) and on a model read since the
  path opened (`useModelPortfolio(ownerId, { readSince })`, 2026-12-30): a model from before is refused, the SDK's own copy and the one Accumulo's REREAD in flight hands
  over included (`unansweredSince`; a FIRST read of Accumulo still in flight, reached with Back or Forward, is not marked), and with the server silent the path says the read failed, with «Riprova», instead of starting from last week's weights.
- **«Conferma»** creates the plan ACTIVE through `createAndActivatePlan` (and the model when the box is on). It first
  reads the Italian month again: another month writes nothing and says «Nel frattempo è cambiato il mese…»; then it reads
  the assets again (`getAllAssets`) and the gate runs on THAT list — an account deleted in another tab is
  `source_missing`, nothing written (found at the guided verification: on the page's list the plan was written). So do the
  draft view's «Attiva piano» (`questoMeseTile.test.tsx`) and a revision's «Conferma» (`pianoWizard.test.tsx`,
  § Rivedere). Disabled
  while it writes. An activation that fails leaves a draft: the path adopts its id, the next press overwrites it. A
  continued draft keeps its review month, notes and snapshot (`updateDraftPlan` replaces the draft whole), and a
  sale's swap (owner, 2026-11-20: `PlanPathSale.reinvestAssetId`, no screen asks it): a quantity or a month typed
  again keeps it, the sale taken back takes it away, it is not written once the plan no longer buys its instrument,
  and the summary's sale line ends «con il ricavato compri …». The plan just created keeps the done card: the
  wizard tells the host (`onCreated`), whose refetched list would otherwise find the plan active and swap the card for
  «Hai già un piano…» (found on the mirror tour, 2026-11-20; `pianoClient.test.tsx`, E1).
- **The states**: loading · demo · a failed read · no targets of the owner's own or from the goals (never the
  defaults) · an ACTIVE plan with every instalment closed (owner, 2026-11-19: the «tutte le rate chiuse» sentence and «Apri
  Accumulo»; the browser draft cleared) · the wizard, creating, or revising an active plan with an intact instalment.
- **The entry points**: the empty tile's «Crea piano» (a link; a disabled button in demo or without targets), the
  model dialog's «Crea un PAC con questi pesi» (writes the seed as the browser draft, then navigates — no weight in the
  URL), the draft view's «Continua», «Questo mese»'s «Rivedi il piano» (the footer and the review month's note: links,
  a disabled button in demo or with no intact instalment) and «Rivedi dal modello» (`?da=modello`). No tab and no
  sidebar entry. The path offers NO groups by hand, no «Sostituisci»,
  no «Ottimizzato» (owner, 2026-11-19): groups come only from the model portfolio, as one row. No «Salva bozza»
  either (same day): the unfinished path lives in the browser and the app creates no draft in Accumulo; a draft left
  by a failed activation, or one older than that day, is continued in the path or deleted.

### Rivedere

An ACTIVE plan with an intact instalment (`buildPlanPathRevision(plan)`, `PlanPathRevision`: the plan, `firstIndex`,
`firstMonth`, `closedCount`, the locked sales) opens the same eight screens in revision (2026-11-21; the
header «Rivedi il piano: le rate chiuse restano come sono.»). The mode is the open plan's; `?da=modello` only
preselects the start, in a revision with a model that has weights.

- **Prefilled** (`initialRevisionDraft`): the start «Dal piano com'è» (or «Dal portafoglio modello», «Dai pesi di
  oggi»; never «Da zero»); the inflow; the months LEFT (1 to 60 − the closed ones, no chips); the plan's source accounts
  that are still source accounts (one gone is not ticked); the plan's reserve as typed, «Torna a …» to follow
  the allocation; the open saved sales ticked; the plan's rows and quotas.
- **Locked**: a sale already executed, skipped or linked to the Registro is a plain line above the choice («… · già
  venduta», «… · saltata», «… · da confermare nel Registro») and its instrument has no «Vendi» row (one sale per
  instrument). A new sale takes the first revised month; the month select lists the plan's indexes from `firstIndex`
  to the last instalment, «{mese} ({k}º)». A LATE open sale (its month behind, «Questo mese» still proposes it) keeps
  its month, listed first as «{mese} · in ritardo», until it is moved. Unticking «Vendi» or typing a partial quantity
  gives the plan's own row back (`restorePlanRow`: same id, quota and place — the closed lines name that id).
- **The summary** comes from the engine (`previewPlanPathRevision` → `buildRevisedPlan`): «{n} rate da {mese}: la
  prossima di {€}.», the sale steps, one line per sale that changes (tolta · spostata · nuova · «da a a b quote», ONE
  line though the engine sees removed + new), the taxes, the two warnings, the model box. The refusal is the engine's
  issue, then the gate on the revised plan (`revisedPlanGateDraft`: only the PLANNED sales meet the held shares —
  an executed one already left the ledger, a skipped one sells nothing; owner, 2026-11-21: a skipped sale of every
  share of an instrument still held, which keeps its row, refused every revision, on the editor too).
- **«Conferma»** reads the assets again and calls `revisePlan` (`planPathToRevision`: a saved sale whose effective
  shares are equal keeps its stored quantity; `diffRevisionDisposals`), then the model when the box is on; the month
  check of creation does not run. A hand revision clears the Consulente's notes (`advisorNotes: []`, only when the
  plan has some) and keeps `reviewMonthIndex` unless it falls past the new end (then `null`). The revision carries
  `expectedFirstIndex`: an instalment confirmed meanwhile in another tab is `plan_moved` («Il piano è cambiato mentre
  lo rivedevi: ricarica la pagina.»), nothing written. Disabled while it writes («Rivedo il piano…»); the done
  card «Piano rivisto: prossima rata a {mese}, {€}.». `optimizerSnapshot` is the model's from «Dal portafoglio
  modello», else the plan's.
- **The browser draft of a revision** carries `revisesPlanId`, `revisionCount` and `revisesFromIndex`: another
  plan, another count of revisions or another first intact instalment discards it without a message.
- **Equivalence**: on equal answers the path writes the same document the editor wrote (instalments to the cent,
  disposals, the revisions row, liquidity, the model), recorded before the editor's deletion (2026-11-21).

## Il piano del Consulente

The plan the Consulente's «Applica» creates (2026-11-20; doc/guide/consulente-piano.md § The book and «Applica»): it
arrives ACTIVE from one click, built from the report's operating plan on today's portfolio — no editor on this path,
no model called by the click. Until 2026-11-20 the «Applica» page linked here (`?da=consulente`) to a window that
seeded the editor from the optimizer; the window, its seed and the editor's kept-sale note are gone. An old bookmark
with `da=consulente` lands on the tab with the URL cleaned, nothing opened.

- **`createAndActivatePlan`** (`lib/services/accumulationPlanService.ts`): validates the draft on the given assets
  (`validateDraftAgainstAssets`, an issue = `PlanWriteError` `step: 'plan'` and nothing written), writes it —
  `createDraftPlan`, or `updateDraftPlan` on the open draft it replaces — then `activatePlan` (a failure =
  `step: 'activate'` with the `planId`: the draft stays, the next press replaces it), then the model when given (a
  failure is `modelError`, never a throw: the plan stands). Two transactions, as the draft view's «Attiva piano».
- **`updateDraftPlan` replaces the draft whole** (2026-11-20): a draft without `optimizerSnapshot`,
  `reviewMonthIndex` or `advisorNotes` clears the three (`deleteField()`); a draft the click made and the path
  continues keeps them (`planPathToDraft` with «Dalla bozza che avevi»).
- **Its notes** (`AccumulationPlan.advisorNotes`, at most 40, each ≤ 400 characters): the app's corrections to the
  operating plan at the click, in order, without repeats. «Questo mese» (active view, under the reading) shows them
  under the sub-eyebrow «Dal Consulente», three in sight and the rest behind «Altre {n}» (`AdvisorNotes`). A
  revision from the Consulente replaces them; one by hand from «Rivedi il piano» clears them (§ Rivedere).
- **A position with no price** (2026-11-20): «Questo mese» (active view, above the notes) names every position to buy
  whose instrument has no price — «{nome} non ha un prezzo disponibile: non riceve acquisti finché non lo aggiorni.»
  (`describeUnpricedWarning`, the path summary's sentence; `PositionState.unpriced`, quota above 0). The click creates one
  when no listing quotes the instrument; a plan by hand can hold one too.
- **The account**: `source_missing` (2026-11-20) — a source account id absent from the assets is an issue of
  `validateDraftAgainstAssets` with its sentence («Un conto del piano non c'è più…»), at the path's «Conferma», creating or revising, and at the click — each on the assets read again at the press.

## Composizione mobile

Below `desktop:` the tab follows the shared small-screen composition (DESIGN.md → Small-Screen Composition):
verdict cut after the first sentence («Il perché · il rientro nella banda» closed; composed with the strip since 2026-12-24: on a plan of one instalment the cells print its two figures and the title stands alone over «quanto hai investito», or «quanto hai investito e il rientro nella banda»), a strip of three cells
(Rata · Investito · la classe più lontana dalla banda, or «tutte in soglia»), THE tile **Questo mese** open, and
«Il resto della pagina» with closed rows in DOM order: **Classi del piano** and, when one exists, **Piani conclusi**.
Memory key `mobile-sections:allocation:accumulo` (the tab's own, not Bilanciamento's). The class cell opens «Il perché» or, on a verdict with no rest, puts the focus on the verdict (`#acc-verdetto`, 2026-12-23). At 768 two columns; in
landscape the stage and the icon rail. At 1440 nothing changes: two columns, no rows. **The two columns end on one line** (owner, 2026-11-18, as Bilanciamento's Piano and Per classe): the model's cell has no `desktop:self-start` and fills the `1fr` row to the right box's bottom edge; when the model's column is the taller, the box's last tile, Criteri del modello, grows (`desktop:flex-1`); without a plan the box takes the model's row alone (no `row-span-2`). Held by `e2e/accumulo.spec.ts` › «le due colonne finiscono sulla stessa riga», seen red at 82 and 145 px. With no row (no plan) there is no index and no stage: the grid of before, the empty tile across the page at every width (`PLAIN_GRID_CLASS`, `leadCellClass`; 2026-11-17, `e2e/accumulo.tablet.spec.ts`).

## Files

`types/accumulationPlan.ts` · `lib/utils/{accumulationPlanUtils,accumulationPlanMatching,accumulationPlanSchema,accumulationNarrative,accumulationCalendarNarrative,accumuloSummary,zeroQuantityChip,bondLot}.ts` · the slim read path `lib/utils/{openAccumulationPlan,planMonths,accumulationPlanDoc,accumuloMonth}.ts`, `lib/services/accumulationPlanRead.ts`, `lib/hooks/{useAccumulationPlans,usePacMonth}.ts` · `lib/services/accumulationPlanService.ts` (the transactions and the lock) · `lib/hooks/{useAccumulationPlan,useOpenAccumuloPlan,useMonthlySavingsMedian}.ts` · `components/allocation/{AccumuloTab,AccumuloTabSkeleton,AccumulationCalendarDialog,ClassDriftChart}.tsx` · the plan the Consulente's click creates: `lib/utils/advicePlan.ts`, `lib/services/advicePlanService.ts` (doc/guide/consulente-piano.md), the sentences both routes show in `lib/utils/accumuloCopy.ts` · `components/allocation/tiles/{QuestoMese,ClassiDelPiano,AccumuloVuoto,PianiConclusi}Tile.tsx` · the guided path: `app/dashboard/allocation/piano/page.tsx`, `components/allocation/piano/{PianoClient,PianoWizard,PianoScreens}.tsx`, `lib/utils/{planPath,planPathNarrative}.ts`, the shared `components/ui/{path-card,path-fields}.tsx` and `lib/utils/pathDraftStorage.ts` · tests `__tests__/accumul*.test.ts`, `__tests__/questoMeseTile.test.tsx`, `e2e/accumulo.{mobile,tablet,piano,piano.mobile}.spec.ts` (fixture `e2e/accumuloFixture.ts`, `walkPlanPath` for the path).

- **Suites to run after a change here — Accumulo** (2026-11-17; the Consulente's click since 2026-11-20): the path's
  header `e2e/paths.back.{mobile,tablet}.spec.ts`, `accumulationPlanUtils`, `accumulationPlanMatching`,
  `accumulationPlanSchema`, `accumulationPlanDoc`, `accumulationPlanService`, `accumulationPlanRevision`,
  `accumulationPlanReviewFlow`, `accumulationClassTrajectory`, `accumulationNarrative`, `accumulationCalendarNarrative`, `accumulationReactivate`,
  `accumuloMonth`, `accumuloTab` (dom), `accumuloSummary`, `accumuloTileSentences`, `bondLot`, `zeroQuantityChip`, `allocazioneNarrative`,
  `allocazioneSummary`, `mirrorCollections`, `persistCache`, `allocationAdviceHandoff`, `allocationAdviceDocument`, `advicePlan`, `advicePlanService`,
  `advicePlanNarrative`, `effectiveTargets`, `priceUpdater`, `yahooFinanceService`, `modelPortfolioGroups`, `narrativeTextNesting`, `planPath`, `pathDraftStorage` · **dom** `accumuloVuotoTile`, `pianoScreens`, `pianoWizard`, `pianoClient`, `pathCard`, `portafoglioModelloTile`,
  `assetDialogCreateEmpty`, `strumentiTile`, `consulenteBook`, `consulentePlanTick`, `useAdviceQuotes`,
  `questoMeseTile`, `accumulationCalendarDialog`, `choiceList` · **AI context** `assistantPortfolioContext`,
  `assistantPromptBundle`, `allocationAdviceApply`, `allocationAdvicePrompts`, `allocationAdvicePlanRead`, `allocationAdviceRun` · **Browser** `e2e/accumulo.spec.ts`,
  `e2e/accumulo.{mobile,tablet,piano,piano.mobile,persisted}.spec.ts`,
  `e2e/allocation.spec.ts` (the tab, the Piano's note), `e2e/bundle.lazy.mobile.spec.ts` (the lazy landing),
  `e2e/allocation.consulente.plan.spec.ts` (the plan the Consulente's click creates).

## Per-page blind spots

- **The shell may prefetch between the lazy tab's chunk and its queries** (2026-12-31): the gate waits for a second of
  no query fetching, and a slow link can leave more than that between the two. Measured on `4g-lento`: the verdict at
  7391 ms against 7369 with the prefetch off (8416 before the gate), so 22 ms, within the noise of three runs; not closed. The other lazy tabs
  (Cashflow, FIRE) were not measured.

- **A bond's lot, its limits** (2026-12-03, declared): a plan saved before that day keeps its unit-sized bond lines until
  revised, and its recalibration proposes 0 while the month's money is under a lot; the sale quantity typed on the path is
  not checked against the lot; a bond priced by hand with no nominal has no lot; «Con vendite mirate» never sells part of a
  bond that holds a single lot; a sale still to be made is not subtracted from the units held when the plan decides whether
  the minimum is reached; the sentences print the nominal without a currency; with a single month ahead nothing is carried
  yet, so a bond that month cannot buy gets no sentence.
- **The open month's carry sentence reads the lot on the position's instrument as it is today** (2026-12-08,
  declared): today's position, else the latest line that bought for it, then today's asset's `hasBondLot` — a plan
  saved before 2026-12-03 keeps unit-sized bond lines, and its waiting bond still reads «non arriva a un taglio»; a
  position a revision dropped before it ever bought, or whose asset is gone (or not loaded yet), reads «non arriva a
  un acquisto intero», never a unit's or a lot's reason; a month of no line
  at all («Solo riserva» while not refilling) gets no sentence. The last month kept before a revision (`revisions[].fromIndex`
  = the next instalment's index) gets no sentence either: the revision rescheduled from carry 0, folding what waited
  into its liquidity, so the carry across that boundary is not a spending. A month recalibrated before the
  `recalibrated` mark still gets its sentence when it lies in a revised segment (no activation price to compare) or
  was recalibrated at the activation's very price, and a line executed without `executedQuantity` silences its month.
- **Before the last instalment a unit instrument's recalibration does not spend the carry** (2026-12-04, older than that day):
  the calendar adds the cents left over month by month, the recalibration splits today's money evenly, so with the prices
  still it can propose one unit less in a month whose extra unit the carry paid for. Only a lot position's carry is spent
  in its month (owner, 2026-11-23: the others keep their arithmetic).
- **The first screen was not re-measured after the lot's sentence in «Questo mese»** (owner, 2026-12-04): the census fixture refuses
  the month's first four days, and the owner closed it there. Its plan buys the BTP every month, and a bond that buys every
  month prints no sentence, so no figure should move: a census of a later session that finds one moved starts here.
- **The manual path does not offer the instruments pinned on the targets** (2026-12-02): only the Consulente's plan creates
  and buys them; a by-hand plan starts from the assets that exist.
- **A sale in a later month makes the first instalments smaller** (2026-11-19): it is the plan not spending money it
  does not have yet, not a bug; below the reserve the months before it may be 0 € («Solo riserva»).
- **The recalibration's cash ceiling never binds once the budgets come from `monthShares`** (2026-11-19): a guard no
  test turns red.
- **A partial sale leaves the position's value from month 0, whatever its month** (2026-11-19, declared):
  `resolvePositionStates` computes the totals once, on the portfolio as the plan will leave it; only the money's month
  moves.
- **A plan saved before 2026-11-19 keeps its stored instalments**: no migration (an absent `monthIndex` is month 1, an
  absent `reviewMonthIndex` none); only a recalibration or a revision recomputes on the sale's month, and a plan whose
  sales are all in month 1 recomputes to the same figures.
- **What the sale's month does not do** (declared on 2026-11-19): the Calendario dialog has no row for the sales (a
  lost link is recovered only by unlinking, in «Questo mese»); `reviewMonthIndex` has no control in the path, and a hand
  revision keeps it (unless it falls past the new end).
- **Query key**: every write (create, revise, interrupt, reactivate, confirm) invalidates `queryKeys.accumulationPlans.all`,
  the one key the tab and the Piano's note both read.
- **«Dal portafoglio modello»** on a «superato» model: the option stays and the tile's stale sentence shows under it,
  creating or revising (doc/guide/ottimizzatore.md).
- **A group's buyer changed in the model, then «Rivedi dal modello»** (2026-11-21, declared): the model's row replaces
  the plan's; the closed lines keep the old buyer — the revised months buy the new one.
- **A browser draft of a revision is dropped when the plan changed** (2026-11-21): another revision, or an instalment
  confirmed since, and the path restarts from the plan without saying so.
- **A plan made from a model keeps the model's groups as rows** (2026-11-20): the path never edits a group; to change
  a group, change the model.
- **The path's computed reserve counts the ticked accounts only** (2026-11-20): it differs from
  a plan's stored reserve by design; typed the same in both, the instalments are the same (measured on the seed account at
  the guided verification: twelve identical instalments).
- **What the path does not ask** (declared on 2026-11-20): the start month (always the month after «Conferma»), a review
  month (a continued draft keeps the Consulente's), a second plan (one draft-or-active plan per account), the ticked
  accounts as «Conto per gli investimenti» (Impostazioni owns it); an instrument with no price is not marked on
  «strumenti» — the summary's warning says it. Two tabs confirming at the same instant: the lock refuses the second, its
  sentence on the summary; nothing else. Two tabs REVISING the same plan (declared on 2026-11-21): both revisions are
  written, the second on the first's result — a revision closes no instalment, so `expectedFirstIndex` does not refuse it.
- **No tab bar without a Piano**: with no assets, a failed read or no Piano (the page's `loadFailed` and `!hasAssets`
  branches) the page draws no `PageTabs`, so `?tab=accumulo` lands on Bilanciamento's state there — declared on
  2026-11-12, not a bug. The loading branch draws the bar.
- **A class at 0% target is not drawn** (owner, 2026-11-17): `onlyTargetedClasses` takes it out of the class strip, the chart, the calendar and the re-entry sentence — Impostazioni saves every class, the empty ones at 0, and «Immobili 78,6% → 0%» squashed the chart. The filter is the VIEWS' only: `projectClassTrajectory` keeps every class, its cash class proves the money conserved (`__tests__/accumulationClassTrajectory.test.ts`).
- **«Mai comprato»** (`describeZeroQuantityChip`) needs `Asset.createdEmpty`, written only by «+ Nuovo asset»: an asset created at 0 before 2026-11-12, or a position sold before the ledger migration, reads «Azzerato».
- **The census fixture plants a plan and its lock** (`scripts/seedCensusE2E.mts`); the `allocazione-accumulo` entry of `perf/mobile-budget.json` is measured on this machine (doc/guide/prima-schermata-misure.md).
- **The Consulente's plan: what the click does not do** (declared on 2026-11-20): nothing between the report and the
  plan (it is revised from «Rivedi il piano», on the path); no government bond's terms (the asset form owns them; the price is
  Borsa Italiana's at the click, else it arrives at the first daily update); no group of equivalent instruments (one
  instrument per row); the Assistente creates no plan; no Yahoo symbol searched by ISIN (measured on 2026-11-19:
  one listing, then a validation throw — the symbols come from the instruments stage); no undo as one action
  («Interrompi piano», then the instruments at 0 quotes deleted from Patrimonio).
