# Patrimonio › Compravendita

> **When to open this guide** — whoever touches `app/dashboard/assets/compravendita/*`,
> `components/assets/compravendita/*`, `lib/utils/realEstateOperation{Plan,Draft,Narrative}.ts`,
> `lib/utils/propertyTransfer.ts`, `lib/utils/propertyLink.ts`, `lib/services/realEstateOperationService.ts`,
> `types/realEstateOperation.ts`, `components/settings/RealEstateDefaultsTile.tsx`, or the «Legata all'immobile» field
> of the expense form and the feed's detail. Born on 2026-10-21 (owner: «Sarebbe interessante poter
> scrivere tutto in un trasferimento solo, sia in fase di acquisto casa che in fase di vendita… io implementerei
> tutto in questa sessione»). In `AGENTS.md` the stub; here the whole rule.

## Files

- **Page**: `app/dashboard/assets/compravendita/page.tsx`, `components/assets/compravendita/CompravenditaClient.tsx`
  (the five reads — assets, settings, categories and cost centres gate the page, the expenses gate the third screen
  on; the demo gate, the failed read), `CompravenditaWizard.tsx` (the card, «Indietro»/«Avanti», the
  summary, «Conferma», the done view — on the shared `PathCard`/`PathDoneCard`, `components/ui/path-card.tsx`,
  2026-11-20), `CompravenditaScreens.tsx` (each screen's controls), `fields.tsx` (`DateField`, `SeriesStartField`),
  `CategoryField.tsx` (the picker — a category or one of its subcategories, by allowed type —, a module of its own
  because Impostazioni mounts it: it imports nothing of the plan or the narrative, `__tests__/compravenditaCategoryField.test.ts`); `NumberField` and `AccountField` are the shared
  `components/ui/path-fields.tsx`, the browser draft goes through `lib/utils/pathDraftStorage.ts`); the choice rows are `ChoiceList` (`components/ui/choice-list.tsx`, shared with the Consulente, 2026-11-07).
  Reached from Patrimonio's header, «Compra o vendi casa». Under a costume theme the card is a tile and its
  headline the costume's face (`PathCard`: `data-tile`, `.costume-heading`), the header's emblem Patrimonio's
  (2026-11-23, doc/guide/temi.md § Il costume).
- **Pure**: `types/realEstateOperation.ts` (the answers, the cost kinds and their allowed types, the screens, the
  defaults list), `lib/utils/realEstateOperationPlan.ts` (the arithmetic, what the account holds, the category
  suggestion, `buildRealEstatePlan`), `realEstateOperationDraft.ts` (the reducer, `screensFor`, the prefill, the draft
  on this browser), `realEstateOperationNarrative.ts` (every sentence), `propertyTransfer.ts` (the property as a
  transfer's end, shared with the expense form), `propertyLink.ts` (the house a row belongs to: `houseOfRow`,
  `housesByLoan`).
- **«Legata all'immobile»** (`Expense.propertyAssetId`): the field in `components/expenses/ExpenseDialog.tsx`
  («Impostazioni avanzate»), «Collega la serie a un immobile…» in `components/cashflow/TransactionFeed.tsx` → 
  `components/expenses/LinkSeriesDialog.tsx` (`target: 'property'`) → `linkSeriesToProperty`
  (`lib/services/expenseService.ts`).
- **Executor**: `lib/services/realEstateOperationService.ts`.
- **Setting**: `AssetAllocationSettings.realEstateCostCategories` (Impostazioni › Spese › «Compravendita»,
  `RealEstateDefaultsTile`; the five places in doc/guide/impostazioni.md).
- **Suites to run after a change here**: `realEstateOperationPlan`, `realEstateOperationDraft`,
  `realEstateOperationNarrative`, `realEstateOperationService`, `compravenditaClient`, `compravenditaWizard`, `propertyTransfer`, `propertyLink`, `dialogNarrative`,
  `settingsDraft`, `settingsRoundTrip`, `reactCompilerCoverage`, `compravenditaCategoryField` (the picker imports nothing of the plan, 2026-12-09) · **Browser** `e2e/settings*.spec.ts` (the same picker in Impostazioni) and `e2e/assets.compravendita.spec.ts`
  (the six acts on the base seed — the second house takes the mortgage above the residual, a third a rogito dated ten days ahead: house and loan now, rows pending, twelve month-end instalments —, every write read back from Firestore; two decoy series in calendar — a debt and a
  life policy of no house — are planted so the sale's pre-tick has something to leave unticked: the base seed has no
  future series of its own).

## The path

- **One EVENT per run, written the day it happens** (owner, 2026-10-21): the preliminare (the deposit, the agency),
  then — another run — the rogito (the rest). The rows the run writes follow the app's one settlement rule: a
  mortgage's first instalment next month waits for its date (`balancePending`).
- **A date AHEAD is taken, on all four events** (owner, 2026-12-04 — a rogito whose costs are known before the day).
  **The net worth does not move before the day** (owner, same day, at the tour: a policy loan confirmed days
  early lowered it at once). Every transfer and expense is a row dated that day, «In calendario» until
  `settleDueBalances` moves the accounts; what is NO row waits too, on the PROPERTY's document
  (`Asset.scheduledEffects`, lib/utils/scheduledAssetEffects.ts): `plan.effectsOnIso` (the event's day when after
  today, else null) makes the executor create each loan at ZERO debt with `startsOnIso` and leave, through
  `scheduleAssetEffect` (`arrayUnion`, one effect per step), the deltas that the same steps apply at once on the day
  itself — the loan's principal, the house's rise and the mortgage's excess on the account (`requires` the mortgage:
  no rise without the loan), a sale's revaluation, a loan closed with the price. `applyDueAssetEffects`
  (lib/server/scheduledAssetEffects.ts) lands them in the snapshot route BEFORE the rows' settlement — the evening
  cron, or the day's first «Crea snapshot» —, one transaction per property, idempotent, an effect WHOLE or dropped
  when one of its assets is gone or someone else's. On the property and not in a collection: it is read, mirrored,
  shared and deleted with the house. «Conferma» writes at once only the house and the loans (at zero), and stops a
  sale's ticked series. A loan at zero with `startsOnIso` reads «Dal 10 dic 2026», not «Estinto»
  (`describeZeroDebtChip`). The summary says which is which (`describeFutureRun`: «Lo stesso giorno: …», «Subito,
  alla conferma: …»; null when the date is not ahead), the closing sentence that the rows are in calendar.
- **A series' first date, and «L’ultimo giorno di ogni mese»** (owner, 2026-12-04): `SeriesStartField` on the four
  series of the path (the mortgage, the home policy paid monthly, a life policy paid monthly, the instalments of a
  policy loan) — a date and a tick, `endOfMonth` on the answer. Ticked, the first date is snapped to its month's end
  (`firstDateOf`), the last one too (`seriesLastIso`), and the executor writes `recurringDay: LAST_DAY_OF_MONTH`
  (doc/guide/cashflow.md § recurring). Proposed: the end of the month AFTER the event, ticked
  (`defaultFirstInstalmentIso`); a first date still on that proposal follows the event's date when it moves
  (`followEventDate`), one typed by hand stays; a policy starts on the mortgage's tick.
- **One question per screen, «Indietro» always** — the Consulente's card (doc/guide/consulente.md), so the reader
  learns one shape. `screensFor` keeps the screens an answer set needs, in `REAL_ESTATE_OPERATION_SCREENS` order:
  the mortgage BEFORE the balance at a purchase (the balance is the price minus the mortgage; **with a mortgage above
  the residual the `saldo` screen asks «Su quale conto la banca accredita quanto avanza del mutuo?», field «Sul conto»,
  never «Da quale conto paghi il resto del prezzo?»**, owner 2026-11-12), «Rivaluta» only when the
  price moves the property's value, «Estinzione» only with a loan financing the property or a payoff still ticked (its loan gone, paid off or moved
  to another house: the screen refuses), «Serie» only with series in
  calendar after the rogito, «Centro» only with the cost centres on. The draft holds the screen by NAME
  (`neighbour` steps from a screen the answers no longer need), and lives on this browser
  (`real-estate-operation-draft:{uid}`; **the summary re-checks every screen of the run before «Conferma»**,
  `firstScreenRefusal`: a restored draft, or a house whose value moved in another tab, cannot skip a refusal — the
  status line prints the first one), cleared by a confirmed run or by **«Ricomincia»** (any screen, armed like a
  movement's delete — `useArmedDelete`: «Premi di nuovo per ricominciare» — owner, 2026-10-21 tour, when a draft
  could not be thrown away halfway).
- **Leaving the property screen for a new (kind, event, property) fills what depends on it** (`prefillForProperty`):
  the deposits already received (every transfer OUT of the property — a property is sold once), each loan financing it
  at its debt, the series proposed to stop, the centre — an open centre already named like the default
  («Vendita Casa X») is picked instead of creating a twin. The same property again keeps what was typed.

## The account is one that still exists (2026-12-27)

- «Caparra» and «Saldo» refuse an account that is not among the cash accounts read now («Il conto scelto non c’è più:
  scegline un altro.»; with no account left, it sends to Patrimonio), and so does the summary's recheck: a draft or a cached list can hold one deleted elsewhere, and
  the step would write its row and fail on the balance, stopping the run halfway (`accountBlock`,
  `realEstateOperationNarrative.ts`). The same for a house or a loan to pay off that is gone.
- **«Conferma» reads the assets from the server first** (`readAssetsFromServer`, `realEstateOperationService.ts`): refused, changed
  steps, a failed read or one with no answer in 15 s write nothing and keep the draft. A deletion between that read and the writes still passes.
- Browser guard of the header's way out: `e2e/paths.back.{mobile,tablet}.spec.ts` (all four guided paths).

## Opening without the expenses (2026-12-27)

- **The first two screens need no expense** («Operazione», «Immobile»); everything after has them all, whatever the
  operation (one rule, not one per kind and event: a rule per case would have to follow every future reader of
  `context.expenses`). The page opens on the other four reads; `context.expensesReady` says whether the list is real
  or the empty stand-in (`screenNeedsExpenses`, `nextWaitsForExpenses`, `realEstateOperationDraft.ts`).
- **The wait is said on the control**: on «Immobile» the primary reads «Leggo i movimenti…», disabled, with a sentence
  in the status line, and the reducer refuses `next` (on a sale's rogito the prefill reads the expenses on leaving that screen). A draft
  restored on a later screen shows the path's skeleton. A failed read of the expenses is the page's notice, as any
  other of the five.
- **It reads the whole collection**: a series to stop can be anywhere ahead, a deposit anywhere behind, so no window.
- **What the speed bought** (measured with `perf/misure/2026-12-27-9c03d0ff/`): on a good connection the path opens about
  1,7 s earlier, on a slow link 2,2 s, short of the 9,5 s hoped for: all the reads share one Firestore channel, so the
  four that gate the page probably do not arrive long before the expenses (not measured read by read).

## What a run writes (`buildRealEstatePlan`)

- **Costs are SPENDING, never value** (owner, 2026-10-21): the property is worth its price; notary, taxes, agency and
  the mortgage's own costs are rows in their categories, on the operation's account, on the event's day, booked in the
  operation's centre. A refund is income and never in the centre. Transfers and instalments are never in the centre.
- **A purchase**: the property is created at ZERO (`allocationRole: 'excluded'` and `isPrimaryResidence` when it is
  home, the «Intestatari» typed) and the transfers raise it — the deposit at the preliminare, the balance at the
  rogito. **Without an excess (below), the mortgage's principal lands on the property's value at once** (`adjustProperty`, reason `mortgage`):
  the bank pays the seller, so the loan (`financedAssetId`, its TAN, no owner field — it follows the property's) and
  the value appear together and the net worth does not move. **A mortgage up to the PRICE is accepted: what exceeds
  the residual (price − value today) is credited to the run's account in the same transaction that raises the house
  by the residual (`disburseMortgage`), without a row** (owner, 2026-11-12: neither income nor a transfer, so the
  savings rate, Analisi and the Driver's `netSavings` never see it); above the price it is refused on «Mutuo» (a
  loan larger than the purchase is a mutuo with liquidity, not a Compravendita). The instalment is the French one (`frenchInstalment`,
  P·r / (1 − (1 + r)^−n)) unless typed; the series is monthly, `years × 12` rows (≤ 360), linked to the loan — and
  NOT to the house: its house comes from the mortgage (below).
- **The policies**: scoppio e incendio paid at the rogito (a row, in the centre) or monthly with the instalment (a
  series of its own, as the owner records it), linked to the house either way; a life/CPI policy paid at once, monthly
  to a date, or **financed** — a personal loan (class `cash`, the household's quotas) whose instalments are the cost: no
  spending row for the premium, or the cashflow would count it twice (once paid, once repaid). The net worth falls by
  the premium when the loan opens — Storico reads it as debt that went up. **Each life policy names its insured from
  the household** (a select of Impostazioni's members, owner 2026-10-21 tour — no free name; without members no field,
  and the policy is named by its number) **and asks «Legata alla casa»** (off: a personal policy outlives the house; on:
  a CPI of the mortgage — its rows and its loan's instalments carry the house). A PERSONAL policy's rows are its
  insured's (`personalMemberId`, «Spesa di»), only with Cashflow › Divisione on, as the form writes it; a CPI linked to
  the house stays in comune.
- **A sale**: at the preliminare the deposit RECEIVED is a transfer out of the property (refused above its value). At
  the rogito the property's value is first brought to what the buyer still pays (`saleAdjustment` = price − deposits
  received − value today, up or down — the «Rivaluta» screen, a line of its own, owner's choice). **Each loan financing
  it is closed WITH THE PRICE, as at the notary** (`payOffWithSale`, owner 2026-10-21 tour): the buyer's bank pays the
  seller's, so the debt and the house's value fall by the same amount in one transaction and NO row is written; the
  account receives the rest (`saleNet` = price − deposits − payoffs), as a transfer, and the house ends at zero,
  «Azzerato». Why no row: a `debt` payoff row counts as spending everywhere (Tracciamento, savings rate, Analisi,
  Storico, FIRE) while the price arrives as a transfer — on the tour the sale's month read the whole mortgage as
  spending. A debt above what is left of the price is refused on «Mutuo» (the difference is an «Estinzione
  anticipata» from the Cashflow, which stays spending: a personal loan paid off with savings is money spent, owner).
  The series ticked on «Serie» lose their occurrences dated after the rogito — given back if applied, their fees with
  them (`deleteRowsGivingBack`, one transaction every 200 rows). **Proposed: the series of the house and nothing guessed**
  (`isProposedToStop`, owner 2026-10-21 tour): a series linked to the property, or repaying one of its loans. A word
  («Assicurazioni › Vita») or a type (`debt`) proposed a personal life policy and a car loan — the owner ticks the rest.
- **Categories**: one picker per row, starting on the default saved in Impostazioni › Spese, else a name match of an
  allowed type (`REAL_ESTATE_COST_TYPES`: instalments `debt`, the refund `income`, the rest spending) through
  `KIND_KEYWORDS`: the SPECIFIC words first, a subcategory before a category («Casa › Assicurazione casa» beats
  «Assicurazioni»), then the BROAD ones, a category before a subcategory and, among categories, the shortest name
  («Casa» before «Arredo e casa») — on the tour «casa» picked «Casa › Assicurazione casa» for the certificates, then
  «Arredo e casa». A row whose category no longer resolves is left out, never guessed.

## «Legata all'immobile» — the house a row belongs to

- **`Expense.propertyAssetId`** (owner, 2026-10-21 tour): the house a mortgage-related row belongs to — a home or CPI
  policy, set by the purchase path, by the form («Impostazioni avanzate», never on a transfer, which names its property
  as an endpoint; on a series every occurrence takes it) or by «Collega la serie a un immobile…» from a series row's
  detail, which links EVERY occurrence, past included: the link moves no balance. Absent = linked to nothing, so no
  migration.
- **A row repaying a loan that finances a house belongs to THAT house** (`houseOfRow`: the loan first, then the row's
  own link): the detail reads «Immobile: Casa X · dal mutuo» and offers no link button; the purchase path writes no
  second link on the instalments. The sale proposes those series through `repaysLoan` all the same.

## The executor

- **Every write through the service that owns it** (`executeRealEstatePlan`): `createAsset` for the property and the
  loans, `createExpenseSettledOnDate` + `applyDebtRepayments` + `applyBalanceEffects` for every row (a transfer takes
  the account's transfer category, `ensureTransferCategory`), `updateCashAssetBalancesAtomic` for the value moved by
  hand, for a loan closed with the price (the loan and the house in ONE transaction) and for a mortgage's disbursement
  beyond the residual (the house and the account in ONE transaction), `createCostCenter`. An asset
  a step creates is named by the next through a ref (`property`, `mortgage`, `lifeLoan:n`); a ref the summary prints
  carries its name (`AssetRef.name` — the tour read «riducono il debito di il prestito della polizza»).
- **NOT atomic across steps**: the steps run in plan order and the first failure stops the run; the page says which
  step failed and how many landed (`describePartialFailure`) and disables «Conferma» — a second press would write the
  landed steps again. The draft leaves the browser at «Conferma», after the server read above and before the first write
  (2026-12-19): the path left and opened again mid-run starts empty, and the outcome is then a toast. Left during the
  read, nothing is written, a toast says so and the draft is still there. A failure never gives it back — a step can have
  written its row before failing — so the message sends to Patrimonio and Cashflow for what is missing, and the answers stay on the page until it is left, even when the reads after the writes fail (`onRunChange`, 2026-12-20): the notice of the failed read would say that nothing was written. The summary lists the writes as they were confirmed, never the plan recomputed on what the first ones moved; leaving the page hands the message over to a toast. Offline «Conferma» writes nothing. Every reader the steps touch is invalidated either way (assets, overview, expenses, centres).

## The plain transfer out of a property (the expense form)

- **A transfer can START from a property** (owner, 2026-10-21 — a sale, a deposit received), the mirror of the
  deposit onto one (doc/guide/cashflow.md § A transfer can land on a PROPERTY): «Origine» lists «Conti» and «Immobili»
  (`isTransferableProperty`: `realestate` at price 1), a property never on both ends, the hint says it is patrimony
  changing form. **A property never gives more than it is worth**: the form refuses an amount above its value under the
  amount («Supera il valore di Casa X (130.000,00 €): aggiornane prima il valore in Patrimonio.»), counting what the
  edited row already took from it (`propertyValueAvailable`); the revaluation is the owner's own gesture. **«Commissione»
  is hidden** with a property as origin (owner, 2026-10-21): it would be debited to the house, and a sale's costs are
  rows of their own. Leaving the transfer type clears a property origin.

## Composizione mobile

No composition, by design: like the Consulente (DESIGN.md → The Conversation-Is-Content Rule) the content is a
path — one column at 720px, one card per screen, 44px buttons below `desktop:`; no strip, no closed rows, no
`mobile-sections:` memory. Not among `mobile:census`'s surfaces (the route is not in `navigation.ts`).

## Per-page blind spots

- **«Passo n di N» may gain a step while on the first two screens** (the screen «serie» of a sale, once the expenses are
  in): the list of screens already moves with the answers.
- **When the expenses land the sentence over the primary leaves and the button moves up** (about 44px on a phone, where
  «Ricomincia» sits under it, armed: one tap does not clear the path).
- **The waiting sentence gives no reason** («…poi puoi andare avanti», owner, 2026-12-27): it shows on every operation,
  and only a sale at its rogito uses the movements (one rule on purpose, so no reason would hold everywhere). The button may read «Leggo i
  movimenti…» while the line says what the screen still asks («Dai un nome alla casa.»): the screen's block comes first.
- **Offline the wait does not end and says nothing about the network**: a paused read is neither failed nor done. A draft
  restored on a later screen then shows the skeleton alone, without «Indietro» or «Ricomincia», until the network returns.
- **A failed read of the expenses replaces the card mid-path** with the notice, which speaks of a path that cannot
  start; the answers stay in the browser. «Riprova» brings the card back while it rereads only when the expenses were
  never read; a failed reread of a restored list keeps the notice until one succeeds.
- **A screen reader hears the wait start, not end**, and the focus of a pressed «Avanti» that arrives disabled is not
  moved anywhere.
- **The Assistente never records the purchase or the sale of a house** (2026-12-01): its contract sends the
  user here, with «Compravendita»; Registra's asset card only adds a property the user already owns (and its
  mortgage), moving no money.
- **Between a «Conferma» dated ahead and its day nothing has happened, and nothing undoes it** (2026-12-04): the
  house and the loans stand at zero, the series of a sale are already stopped. A run repeated on the same house
  before the day counts neither the rows in calendar (next bullet) nor the effects waiting. To cancel: delete the
  rows in Cashflow and the loans in Patrimonio — an effect that needs a deleted loan is dropped on the day —, or the
  house, which takes every effect with it; a debt typed by hand on the loan before the day is ADDED to on the day.
  The effects land with the snapshot route: on a day with no cron and no «Crea snapshot» they land at the next one.
  The day itself is not walked in the browser (the clock): `serverScheduledAssetEffects.test.ts` runs the real
  function on an in-memory Admin Firestore, the E2E reads what «Conferma» leaves waiting.
- **An amount of euro is typed the Italian way** (owner, 2026-12-04, at the tour: «12.345,67» in a `type="number"`
  field had become 12,35 € — the browser takes the dot for the decimal mark): `MoneyField`
  (`components/ui/path-fields.tsx`) is a TEXT field read by `parseItalianAmount` (`lib/utils/italianAmount.ts`: dots
  in groups of three are thousands, an amount has two decimals at most) and says under it what it read («Letto:
  12.345,67 €.») from a typed mark or a thousand up. Every amount of the path and of the plan of accumulation;
  percentages, years and months stay `NumberField`.
- **«Entrambi» as the insured, on a policy tied to the house only** (owner, 2026-12-04 — one CPI on both holders,
  one premium, no figure per person): `INSURED_EVERYONE`, offered with two members or more («Tutti» above two,
  `everyoneLabel`); the policy, its loan and its instalments then carry no name («Prestito polizza vita»). Left on a
  policy turned personal it is no answer: the screen asks again (`insuresEveryone`), a person's spending needs a person.
- **Month-end is day 31, with no field of its own**: a series typed on the 31st elsewhere reads «l’ultimo giorno»
  too, which is what it does; the tick is offered on a monthly cadence only.
- **The value check reads today's value**: a transfer out of a property still in calendar is not counted against
  the next one, and a rogito's revaluation does not move `lastPriceUpdate` (like a transfer onto a property, the
  sub-line keeps «valore a mano dal …» of the last hand-typed value).
- **The deposits received are every transfer out of the property**, whatever their date: a property sold, bought back
  and sold again would count the first sale's deposits too (correct the field on «Rogito»).
- **A stopped series loses its occurrences after the rogito only**: the rows between the preliminare and the rogito
  stay; a mortgage series linked neither to the loan nor to the house is listed but not proposed.
- **A loan closed with the price leaves no row**: Cashflow shows the net balance, not the payoff; the loan's own
  history in the rows ends at its last instalment, and «Estinto» in Patrimonio is the record.
- **«Oppure in % del prezzo» on «Mutuo»** (owner, 2026-11-14): typing a percentage sets the amount
  (`mortgageFromPercent`, price × % in cents, e.g. 95% of the price); the field is READ BACK from the amount
  (`percentOfPrice`, two decimals), so the amount stays the one truth, typed or derived, and the plan never sees the
  percentage. Without a price it says so and sets nothing. It was added after the owner's own case (a price, a deposit
  not yet recorded, a 95% mortgage) and is not in any draft: nothing stored.
- **The deposit is an advance on the price, whatever the bank** (owner, 2026-11-12): at the rogito it is deducted from
  what is still owed. What DOES depend on the bank is the loan-to-value base (the LOWER of price and appraisal), whether
  it disburses more than the residual and credits the difference, and the net disbursed amount — the imposta
  sostitutiva, the istruttoria and the policies stay cost rows the owner enters, never inside the principal.
- **The loan and its disbursement are two steps**: a failure between them leaves the loan open and the house not
  raised, named by the partial-failure message (only the house and the account move in one transaction).
- **The insured is not a written name any more**: a draft saved before the select keeps no insured and asks again.
- **The run is not atomic** (above): a failure halfway leaves the landed steps; the page names them and does not
  offer a retry.
- **No E2E of the policies screen**: the spec walks it with none chosen; the policy rows, the insured and the
  «Legata alla casa» tick are Vitest's (`realEstateOperationPlan.test.ts`, `realEstateOperationService.test.ts`), and
  the owner walked them on the mirror (2026-10-21).
- **The demo has no Compravendita**: it writes assets and rows, and the demo's are everyone's.
