# Revisione annuale dei budget

> **When to open this guide** — you are editing `lib/utils/budgetReview.ts` (the rule: what each expense budget should
> become after a closed Italian year), `lib/utils/budgetReviewApply.ts` (applying ONE confirmed proposal), the
> review's sentences at the end of `lib/utils/budgetNarrative.ts` (§ «Revisione annuale») or the invites
> (`lib/utils/budgetReviewInvite.ts` and its neighbours, § Gli inviti). The Budget page itself is
> `doc/guide/cashflow-budget.md`. Since 2026-12-15 the three modules exist; since 2026-12-16 the server assembles their
> input (§ I dati) and the Assistente answers the review as its seventh mode (§ L'Assistente), each proposal a card
> that writes it (§ La card); since 2026-12-17 three invites start it with one tap (§ Gli inviti).

## Files

- **The rule**: `lib/utils/budgetReview.ts` (`buildBudgetReview`, `coverageAmount`, `countedMonthsOf`, the `BUDGET_REVIEW_*`
  constants, and re-exported the calendar `budgetReviewYear`, `budgetReviewWindow`, `isBudgetReviewInvited`, which live
  in `lib/utils/budgetReviewWindow.ts`, a module that imports nothing, since 2026-12-17); the year's bounds
  `getItalyYearBoundsUtc` in `lib/utils/dateHelpers.ts`; `expenseMatchesItem` exported by `lib/utils/budgetUtils.ts`
  (the review names an item's payoff rows with it); the typical month's median in `lib/utils/median.ts`, shared.
- **The applier**: `lib/utils/budgetReviewApply.ts` (`applyBudgetReviewProposal`, `ceilingNeededFor`) — apart from the
  rule so a browser chunk that applies a proposal never imports `spendingReview.ts`.
- **The sentences**: `lib/utils/budgetNarrative.ts` § «Revisione annuale» (`describeBudgetReviewMove`, `…Reason`,
  `…NewReason`, `…Ceiling`, `…Verdict`, `…Closing`, `…TooEarly`); the module imports the review's TYPES only, so the
  Budget tab's chunk gains no code.
- **The data** (2026-12-16): `lib/server/budgetReviewService.ts` (`fetchBudgetReviewInput`, `markBudgetReviewed`;
  server-only), `readBudgetHistoryYear` in `lib/server/budgetHistoryService.ts`, `changedBudgetItemIds` in
  `lib/utils/budgetHistory.ts`, `BudgetConfig.reviewedYear` in `types/budget.ts`; the configuration's key and hook
  `useBudgetConfigQuery` (doc/guide/cashflow-budget.md).
- **The Assistente's mode** (2026-12-16, § L'Assistente): `lib/utils/budgetReviewAnswer.ts` (the gate, the table, the
  Markdown, the model's facts), `lib/server/assistant/budgetReviewComments.ts` (the model call),
  `lib/server/assistant/budgetReviewTurn.ts` (the turn), `budgetReviewResponse` in
  `app/api/ai/assistant/stream/route.ts`, `BUDGET_REVIEW_MODEL` in `lib/constants/aiModels.ts`, the types
  `AssistantBudgetReview*` in `types/assistant.ts`.
- **The card** (2026-12-16, § La card): `components/assistant/BudgetReviewAnswer.tsx` (the answer, the card, the write),
  its lazy branch in `components/assistant/AssistantStreamingResponse.tsx`, `describeBudgetReviewRefusal` and
  `describeBudgetReviewWritten` in `budgetNarrative.ts`, `BUDGET_STATE_NOT_SAVED` in `lib/utils/dialogNarrative.ts`,
  `AssistantProposalState.amount` and the key `budget:N` (`proposalKey`, `proposalPatchSchema`, `mapProposals`).
- **The invites** (2026-12-17, § Gli inviti): `lib/utils/budgetReviewInvite.ts` (the gate, the prompt and route, the
  link, the snooze), `lib/utils/budgetReviewEmail.ts` (the email's test on the raw document), `describeBudgetReviewInvite`
  and `describeBudgetReviewEmailLine` in `budgetNarrative.ts`, `components/cashflow/budget/BudgetReviewInvite.tsx` (the
  tile, mounted by `BudgetTab`), `components/assistant/BudgetReviewInviteGate.tsx` (the read and the card, loaded on
  demand by `AssistantConversazioneTile`) and `BudgetReviewInviteCard.tsx` (the card), the parameter and the start in
  `AssistantPageClient.tsx`, `refreshBudgetConfigAfterReview` in `lib/hooks/useAssistantStreaming.ts`,
  `readBudgetReviewInviteYear` and `buildBudgetReviewTile` in `lib/server/monthlyEmailService.ts`.
- **Tests**: `__tests__/budgetReview.test.ts`, `__tests__/budgetReviewApply.test.ts`, `__tests__/budgetNarrative.test.ts`
  (§ «the yearly review sentences»), `__tests__/dateHelpers.test.ts` (`getItalyYearBoundsUtc`), on the fixture
  `__tests__/fixtures/budgetReviewYear.ts` (`reviewYear` turns twelve amounts per category into rows at noon
  Europe/Rome; `payoff`, `outside`, `edge` add a payoff, a row «Fuori dal budget» and the two rows beside midnight).
- **Suites to run after a change here**: the four above, `budgetReviewService`, `budgetHistory`, `budgetHistoryService`,
  `budgetService` and `useBudgetConfig` for the data, plus `budgetUtils`, `negativeIncome` and `spendingReview`
  (the two thresholds are imported from it), for the Assistente's mode the suites of § L'Assistente › Tests, for
  the card those of § La card › Tests and for the invites those of § Gli inviti › Tests, under `TZ=Europe/Rome` and under `TZ=UTC`.

## La regola

- **The window is the last closed Italian year** (`budgetReviewYear(todayIso)` = the year before today's); the year
  before it is read for the guard only. `budgetReviewWindow`: `closed` on 1–3 January (the December emails still
  read December's budgets), `due` from 4 January to the end of February (the invite's window), `open` otherwise;
  `isBudgetReviewInvited` is false once the closed year is the one reviewed.
- **The measure is the Budget page's** — `getMonthlyActualsForItem`, through the ONE gate `countsTowardBudget`
  (doc/guide/cashflow-budget.md): rows «Fuori dal budget» and transfers are out — **minus the loan payoffs**
  (`isDebtPayoff`): all principal at once, which a year does not repeat; each one an item's category matches is named
  in the reason with its Italian date («Esclusa l'estinzione del 10 marzo (12.000 €), che non si ripete.», two or more
  by count and sum). It is neither the «Revisione delle spese»'s typical month (that one keeps the rows «Fuori dal
  budget», doc/guide/email-pdf.md) nor `getDefaultAmount`'s one-year ÷ 12.
- **Counted months**: twelve when the account has any row (of any type) in the year before; otherwise from the month
  of the year's first row to December. A month with no row inside the span counts as zero. **Under six counted months
  nothing is proposed** (`BUDGET_REVIEW_MIN_MONTHS`): every line `too-short`, no new budget.
- **A monthly budget**: the proposed amount is the **coverage amount**, the smallest multiple of 10 € the year respected
  in at least 75% of the counted months (`coverageAmount`: the ⌈0,75 × n⌉-th smallest month, rounded up). It is
  proposed only when it differs from today's amount by at least 20 € **AND** 15% (`REVIEW_RISE_MIN_EUR`,
  `REVIEW_RISE_MIN_SHARE`, imported from `lib/utils/spendingReview.ts`): the euro alone flags a 2% drift on the rent,
  the share alone 3 € on 20 €.
- **An annual budget**: the year's total rounded up to 50 €, proposed only when it differs by at least 100 € AND 15%.
  It is **cut only on a full year** (twelve counted months); a partial year can raise it.
- **The year-before guard**: a cut never goes below what the year before asked (its own coverage amount, or its
  total rounded up to 50 € for an annual budget, read only when that year counted six months — twelve for an annual
  budget). When the guard leaves less than the threshold, the budget is kept (`keep`/`held`) and the closing line says
  «Fermi dove sono per quanto speso nel …»; when it leaves more, the cut stops at the guard and the reason says «Non
  scendo oltre: nel 2025 ne servivano 340 €.» (`heldByPreviousYear`).
- **No spending in the year**: a line (`no-spend`), never a proposal — the review never removes a budget.
- **Seasonal**: a monthly budget exceeded in two to four months that hold at least 60% of the year's spending gets
  the sentence «Le spese sono concentrate in N mesi: un budget annuale lo seguirebbe meglio.» and NO change of period;
  a monthly budget whose coverage amount is zero (spending in at most a quarter of the months) is kept (`sparse`) with
  the same advice in the closing lines; a seasonal budget kept in line gets it there too.
- **New budgets**: at most three (`BUDGET_REVIEW_NEW_MAX`), for spending categories with no budget of their own nor
  of a sub-category, above 100 € in the year, the largest first. **The period follows the months with spending**,
  not the amount: monthly when the category spent in at least 75% of the counted months (at its coverage amount),
  annual otherwise (the total rounded up to 50 €), and annual only on a full year. A budget «per tipo» that covers the
  category does not block the proposal (owner, 2026-12-06); a `debt` category never gets one — an instalment is not a
  spending to contain (owner, 2026-12-06).
- **Income targets are not reviewed** (one closing line says so); a budget whose category or sub-category no longer
  exists is counted in one closing line and never touched; `reconcileBudgetItems` is never called.
- **At most twenty proposals** (`BUDGET_REVIEW_MAX_PROPOSALS`): the changes in the configuration's order, then the new
  budgets, refs `b1`, `b2`, …; the rest is counted (`overflow`) in one closing line that promises no follow-up — the
  next review, run after these are answered, finds them. The verdict counts the moves on the LINES, so a budget beyond
  the twentieth is never said to «restare com'è».
- **«il budget di oggi»** is said when the item changed during the year (`changedItemIds`, which the caller reads
  from the budget history); with no history the set is empty and the clause is dropped (The Narrative Honesty Rule).

## I dati

- **`reviewedYear`** (`budgets/{ownerUid}`, optional): the last closed Italian year whose review was answered.
  Written by the SERVER when the answer is stored — `markBudgetReviewed(ownerUid, year)`, Admin and `merge`, so the
  items are never touched and an owner with no budgets gets a document with `userId`, `reviewedYear`, `updatedAt`
  and no items, which every reader (`getBudgetConfig`, `fetchBudgetConfig`, `captureBudgetHistory`,
  `buildBudgetAlertsForMonth`, the yearly email's `readBudgetReviewInviteYear`, …) reads as an empty list. Every CLIENT writer carries it: `saveBudgetConfig` replaces
  the document whole, and the Budget tab's form reads the field and sends it back on every autosave. It never
  enters `budgetHistory` (`buildBudgetHistoryRecord` names its fields).
- **`changedBudgetItemIds(records, items, year)`**: today's items whose amount (compared in cents) or period
  differed in a RECORDED month of `year` — the set behind «il budget di oggi». Two silences: a month with no record
  says nothing (the history begins on 2026-08-23), and an item a record does not hold was created later, which is
  not a change of amount. 100 € a month that became 100 € a year IS a change: the year was measured on another budget.
- **`fetchBudgetReviewInput(ownerUid, year)`** reads, in parallel and with Admin: the configuration
  (`fetchBudgetConfig`), the categories, the rows of `year` and of `year − 1` by the Italian calendar
  (`getItalyYearBoundsUtc`; the year before is the guard's), and the twelve monthly records of `year`
  (`readBudgetHistoryYear`: twelve reads by id, January first, a missing month no record). **A failed read of the
  history gives an empty set**, logged, never a failed review: the history feeds one clause only.
- **The mirror has no history**: `budgetHistory` is tour-only (`TOUR_ONLY_DOCS`, `scripts/mirrorCollections.ts`),
  so a review run on the mirror never says «il budget di oggi».

## Applying a proposal

- `applyBudgetReviewProposal(config, write)` works on a configuration read JUST NOW and returns the items to save
  whole (`saveBudgetConfig` replaces the document). Three refusals name a configuration that moved since the
  review: `gone` (the budget is no longer there), `changed` (its amount is not the one the proposal was computed on —
  compared in cents, so 0,1 + 0,2 is 0,3), `exists` (the category got a budget meanwhile; a type budget does not count).
- **Over the «Tetto del mese» already**: only what adds to the month is refused (`invalid-before`: a monthly raise, a
  new monthly budget); a cut and an annual change pass and leave the ceiling alone (owner, 2026-12-06) — a cut helps the
  user back under it.
- **The ceiling moves only as a consequence**: a valid raise or new monthly budget beyond the ceiling lifts it to the
  new monthly sum rounded up to 10 € (`ceilingNeededFor`, the sum of `validateBudgetAllocation`: monthly expense
  budgets, sub-categories and annual budgets out), returned as `raisedOverallTo`; the sentence is
  `describeBudgetReviewCeiling`. An annual change never moves it; with no ceiling there is nothing to lift.
  `BudgetItemDialog` keeps its own headroom check and its own suggestion for a new budget (`getDefaultAmount`, one
  year ÷ 12): moving the dialog onto `MoneyField` or giving it the review's reasoned amount is not planned
  (2026-12-05).

## The sentences

Every figure comes from the line; plain strings (a card and a model prompt read them, never as a `Narrative`). Four
were reworded with the owner on 2026-12-15, after reading them on the fixture's cases: the verdict with ONE budget
unchanged says «1 budget su 2 resta com'è» (zero and two or more keep «restano come sono»); ONE proposal beyond the
twentieth is «Un altro budget cambierebbe: lo trovi rivedendo i budget dopo aver confermato questi.»; the sparse and
seasonal closing lines open with «Il budget …», so the verb agrees with «budget» and never with a plural label («Il
budget Spese Non Necessarie ha spese in 2 mesi su 12: …»); an annual reason whose year before had no spending says
«Nel 2025 non avevi speso nulla.» instead of «erano 0 €».

## L'Assistente

Since 2026-12-16 the review is the Assistente's seventh mode, `budget_review`. The answer is text plus a table on
the message; the page draws the table as cards (§ La card), the text stays the fallback and the copy a model reads.

- **The reading**: the router's intent `budget_review` («rivediamo i budget», «i miei budget sono ancora giusti?»);
  a question on ONE budget or on a proposal already made is `chat`. Its period is ALWAYS `{ kind: 'year', year:
  <today's Italian year − 1> }` and its web search off: `parseRouterToolInput` sets the year before reading the
  model's fields, `checkRouteConsistency` refuses any other. Under the answer: «Ho letto: revisione dei budget del
  2025 · cambia»; «cambia» opens the chooser on «Domanda» with no period — the chooser cannot produce a review.
- **Its own pipeline**: `stream/route.ts › budgetReviewResponse`, after the demo refusal, the rate limit, the thread
  lookup and the router; no bundle, no cashflow block, no tools' context, no memory, never `streamAssistantResponse`
  (`buildPrompt` throws on the mode). The router never receives a review as the previous reading: the next message
  is read on its own words. The turn is `lib/server/assistant/budgetReviewTurn.ts › answerBudgetReview`.
- **1–3 January**: `describeBudgetReviewTooEarly`, no read, no model, no table, no mark.
- **No proposal** (nothing to change, a year under six counted months, no rows): code's answer alone, no model call;
  the year is marked.
- **The model**: `BUDGET_REVIEW_MODEL` (Sonnet 5.6), ONE call per review with proposals, through
  `lib/server/assistant/budgetReviewComments.ts`: the static `BUDGET_REVIEW_SYSTEM` (byte-identical for every account,
  no date), adaptive thinking, effort `high`, a `json_schema` format, 8.000 output tokens, `stop_reason` read (only
  `end_turn` counts). It is given each proposal's facts (`formatBudgetReviewForPrompt`) and may write ONE optional
  sentence per proposal; a failed call leaves code's reasons and the line `BUDGET_REVIEW_NO_COMMENT_LINE`. The system
  is its own, not `ASSISTANT_SYSTEM_CORE` plus a contract (2026-12-05): cheaper, and the core's `goal-proposal`
  protocol has no place in a JSON answer; `high` is written because Sonnet 5.6 defaults to `medium` (no effort sweep, owner, 2026-10-23).
- **The gate** (`keepBudgetReviewComment`, `lib/utils/budgetReviewAnswer.ts`) drops a sentence that is empty or over
  240 characters, breaks the line (a newline or a backtick), cites a number that is not one of ITS proposal's facts
  (exactly, or rounded to the euro), or contradicts the direction (a raise described as a cut, or the reverse).
  The request names each proposal by its ref, never by an id, and asks for no amount back: the answer cannot change a
  card's `target`, `move` or `reason`, and a dropped sentence leaves no trace in the answer.
- **The table**: `AssistantMessage.budgetReview` (`AssistantBudgetReview`: the verdict, a card per proposal with its
  move, reason and kept comment, the closing lines), written by `appendAssistantMessage`, read back by `mapMessage`
  only when it has its shape; `content` is the same review as Markdown (`formatBudgetReviewContent`); the `done`
  event carries both.
- **The mark**: `markBudgetReviewed(owner, year)` after the answer is stored, whenever the answer is not the 1–3
  January one; a failed mark is logged and the answer still ends in `done`.
- **The thread**: a new one is «Revisione budget · 2025» (the Italian year, whatever the process zone); its badge in
  Conversazioni reads «Budget»; the waiting phrases «Apro i budget…», «Rileggo le spese dell'anno…», «Preparo le
  proposte…». No memory extraction, no goal evaluation.
- **Cost**: about 3.000 input and 2.000–4.000 output tokens, 0,06–0,09 $ a review, a few a year per account.
- **The demo and the flag**: the demo gets 403 «Non disponibile in demo» from the route's `assertNotDemo` before
  anything is read or written; with `NEXT_PUBLIC_ASSISTANT_AI_ENABLED` off the page does not exist (the API is not
  gated by the flag, as for every mode).
- **Tests**: `__tests__/budgetReviewAnswer.test.ts`, `budgetReviewComments.test.ts` (the SDK mocked),
  `budgetReviewTurn.test.ts`, the review's cases in `assistantRoutes`, `assistantRoute`, `assistantRouter`,
  `assistantThreadsStore`, `assistantChatNarrative`, `assistantPeriodOptions`, `assistantNarrative`,
  `assistantWebSearchPolicy`, `anthropicStream`, `serverValidation` and `useAssistantStreaming`.

## La card

Since 2026-12-16 an answer of mode `budget_review` that holds a table is drawn as the verdict, one card per entry of
`cards` in order, and the closing lines (`BudgetReviewAnswer`); the same mode without a table (1–3 January) and every
other answer stay Markdown. They are the only cards of the Assistente that are not fenced blocks.

- **The source is the table on the message**, never the text: `AssistantStreamingResponse` renders
  `LazyBudgetReviewAnswer` IN PLACE of the Markdown (inside the same `MessageIdProvider`), the Markdown as its
  fallback until the chunk arrives; while the answer streams it is Markdown, as every answer.
- **The preview**: before any click each card applies its proposal (`applyBudgetReviewProposal`) to the LIVE
  configuration (`useBudgetConfigQuery`), during render. A refusal takes the place of «Conferma», with «Ignora»
  alone (`describeBudgetReviewRefusal`): `gone` «Questo budget non è più nella scheda Budget: la proposta non si
  applica.», `changed` «L'importo è cambiato dopo la revisione: oggi è 500 € al mese. Chiedi una nuova revisione.»,
  `exists` «La categoria ha già un budget: lo trovi nella scheda Budget.», `invalid-before` «I budget mensili superano
  già il tetto del mese: sistemali nella scheda Budget, poi torna qui.». A raise with a `raisedOverallTo` says
  `describeBudgetReviewCeiling` BEFORE the click (the ceiling moves only as a consequence, and the card says so;
  after a reload a written card says the budget only, the ceiling is read in the Budget tab). While the read loads
  there is no preview and «Conferma» waits; a failed read says «I budget non sono stati letti.» with «Riprova», no
  ceiling sentence, «Conferma» disabled.
- **The write** (module-level `writeBudgetReviewCard`, the React Compiler's rule): re-read with
  `queryClient.fetchQuery(budgetConfigQueryOptions(ownerId))` (`staleTime: 0`), apply, save the WHOLE document
  (`saveBudgetConfig`: the items, `overallMonthlyAmount`, and `alertsEnabled`, `alertThresholds`, `reviewedYear` of
  the document just read), invalidate the key. Never `reconcileBudgetItems`. A refusal met at the click writes
  nothing and stays while the read it was computed on is the one on screen; a later read decides again. The cards of
  a page write ONE AT A TIME through a module-level chain (`queueBudgetReviewWrite`): two concurrent `fetchQuery`
  calls share one read, and the second whole-document save would drop the first card's change.
- **«Modifica»** opens a `MoneyField` on the card, seeded with the target («Nuovo importo al mese» / «all'anno»); an
  empty or non-positive amount keeps «Conferma» disabled with «Scrivi un importo maggiore di zero.»; «Annulla»
  closes it and the proposed amount is back. The amount written is rounded to cents. The field and «Annulla» stay
  under a refusal (2026-12-17): the amount typed may be what is refused — a raise typed on a cut whose allocation is
  already over the ceiling reads `invalid-before` —, and another amount, or «Annulla», is the way out; until that
  day the refusal hid both and left the card on «Ignora» until a reload.
- **The outcome** is `proposals['budget:N']` on the message (N the card's rank in the table): `written` with
  `writtenIds` (the item's id, or the new item's UUID) and `amount` (what was written, the typed one after
  «Modifica»), or `ignored`. A reload reads «Budget portato a 450 € al mese» / «Budget creato: 180 € al mese»
  (`describeBudgetReviewWritten` on the stored `amount`) or «Proposta ignorata», with no button; a message with a
  local id offers none. A PATCH that fails after the write is the toast `BUDGET_STATE_NOT_SAVED`, «Il budget è
  salvato, ma la card non lo ricorda: dopo un ricaricamento dirà che la proposta non si applica più.» — reworded
  with the owner on 2026-12-16: after a reload the card re-reads, finds its own change and refuses; it never offers
  «Conferma» again.
- **The demo and a co-owner**: the Assistente is locked in the demo, so the card is never drawn there; its buttons
  keep the goal card's demo guard. A co-owner confirms on the owner's document (`firestore.rules`, `budgets`).
- **Tests**: `__tests__/budgetReviewAnswer.dom.test.tsx` (preview, write, «Modifica», «Ignora», refusals, the chain,
  the outcome after a reload, the demo, a message with a local id, the cents), the review's cases in
  `assistantStreamingResponse.test.tsx` (the Markdown until the chunk arrives), `budgetNarrative.test.ts`,
  `assistantThreadsStore.test.ts` and `assistantMessageRoute.test.ts`; each seen red with its mutation, written in the
  file's header (2026-12-16, redone 2026-12-17).

## Gli inviti

Since 2026-12-17, from 4 January to the end of February, an account whose closed year is not reviewed is invited in
three places, and ONE tap starts the review. No cron, no thread created by the server (owner, 2026-12-05): the review
starts from the user. Once the server has marked the year (`reviewedYear`, § I dati) the invites are gone.

- **The gate** (`resolveBudgetReviewInvite`): the Italian day in the window `due` (`isBudgetReviewInvited`), at least
  one expense budget above 0 € (`hasExpenseBudget`: without one a review has nothing to propose against),
  `reviewedYear` not the closed year, the Assistente shown (`isAssistantBridgeShown`: configured, outside the demo,
  its flag not `'false'`). `isBudgetReviewReadDue` decides whether the Assistente's empty chat mounts the invite at
  all: outside the window, in the demo or with the flag off it neither reads `budgets/{ownerId}` nor loads the code
  that would (below, the Assistente's card).
- **The Budget tab's tile** «Revisione dei budget» (`BudgetReviewInvite`, aside «anno 2025» — off the month's axis,
  DESIGN → The Off-Axis Tile Rule) sits after the grid and BEFORE the Impostazioni block (owner, 2026-12-06: the
  «bottom» of the page is the bottom of the tiles, the settings being configuration), never as a
  row of the phone composition (doc/guide/cashflow-budget.md). Its link «Inizia la revisione» opens
  `/dashboard/assistant?revisione=budget`; «Non ora» hides it.
- **«Non ora»** is per browser and per owner and year: `localStorage` key `budget_review_snoozed_<ownerId>_<year>`,
  read in a lazy initializer and written in the handler, both inside `try`/`catch` (a browser without storage shows
  the tile at every visit). It hides the tile only: the Assistente's card and the email's line stay.
- **The parameter sends once**: the Assistente opened with `?revisione=budget` — outside the demo, configured, the
  thread list answered — sends «Rivediamo i budget del 2025.» with the route `{ intent: 'budget_review', period:
  { kind: 'year', year: 2025 }, webSearch: false }` and takes the parameter out of the URL (`replaceState`), so a
  reload sends nothing. The send runs from a timer the effect's cleanup clears, the ref set inside it (Strict Mode:
  one send) and goes through `useEffectEvent`. It sends at any date, the window apart: on 1–3 January the answer is
  the «too early» sentence (§ L'Assistente).
- **The Assistente's card** (`BudgetReviewInviteCard`) is a muted block above the four suggestions of an empty chat
  (The Conversation-Is-Content Rule), with the tile's sentence and the button «Inizia la revisione», which SENDS the
  same message and route; the suggestions still only write the composer. Disabled while an answer streams.
  **Loaded on demand** (2026-12-17): the page passes the invite only inside the window, and `BudgetReviewInviteGate`
  — the read through `useBudgetConfigQuery`, the gate, the card — is a `lazyComponent` of the conversation tile. The
  page imports only `budgetReviewInvite.ts` and `budgetReviewWindow.ts`, which load neither the rule, `budgetUtils`,
  a service nor `budgetNarrative.ts` (pinned by `__tests__/budgetReviewInvite.test.ts` § module hygiene). Imported
  statically, as first merged, they put 9,3 KB gz on every visit of `/dashboard/assistant` for an invite of two
  months (doc/guide/velocita.md § Registro dei tetti alzati, 2026-12-17).
- **The invites read again after a review**: a `done` that carries a review's table invalidates
  `['budget-config', ownerId]` (`refreshBudgetConfigAfterReview`, module-level), so «Nuova conversazione» after a
  review shows no card and the Budget tab, when it reads again, no tile.
- **The yearly email's line** (`buildBudgetReviewTile`, after the budget tile's slot): «Dal 4 gennaio puoi rivedere i
  budget sul 2025 con l'Assistente: l'invito ti aspetta in Cashflow › Budget.» The yearly email of 2025 leaves on
  1–3 January 2026, BEFORE the window opens, so the sentence names the day. It is drawn when the email is yearly,
  the account holds an expense budget, the year is not reviewed, the flag is not `'false'` and `ANTHROPIC_API_KEY` is
  set; «Invia ora» sends the closed year on any day, so the line also needs today between 1 January and the end of
  February with the email's year the closed one. A failed read of `budgets/{uid}` is logged and the email leaves
  without it (`readBudgetReviewInviteYear`). No link beyond the email's existing button.
- **The accent**: neither invite is a generated surface (they are written by code), but «Inizia la revisione» asks a
  model in both places and takes `AI_CONTROL_ACCENT_CLASS` on hover and focus only (DESIGN → The AI-Accent Rule).
- **The fixtures that plant a budget** and do not test the invites write `reviewedYear` of the closed Italian year:
  the census seed (`scripts/seedCensusE2E.mts`), `e2e/cashflow.budget.spec.ts` (a two-field PATCH before the page,
  which the autosave carries along) and `e2e/mobile-composition.cashflow.mobile.spec.ts`;
  `e2e/cashflow.budget.mobile.spec.ts` saves no budget and needs none. With a real clock they would otherwise grow
  the tile between 4 January and the end of February.
- **Tests**: `__tests__/budgetReviewInvite.test.ts` (the gate, the prompt and route, the snooze, the email's test),
  `budgetNarrative.test.ts` (the two sentences), `budgetReviewInvite.dom.test.tsx` (the tile),
  `budgetReviewInviteCard.dom.test.tsx` (the card and its gate), `useAssistantStreaming.test.tsx` (the invalidation),
  `monthlyEmailService.test.ts` (the read and the tile), `e2e/assistant.budget-review.spec.ts` (the path across the
  two pages, «Non ora», no invite outside the window; the clock frozen on 15 January and 15 March 2026) and
  `e2e/assistant.budget-review.mobile.spec.ts` (390); each seen red with its mutation, written in the file's header
  (2026-12-17).

## Per-page blind spots

- **An old review's cards refuse by themselves** once the amounts moved: a budget edited in the Budget tab after the
  review reads `changed`, a category budgeted meanwhile `exists`; the card never recomputes the review — a new
  review does (2026-12-16).
- **One confirmation per card**: no «Conferma tutte» (2026-12-05: each change is read and confirmed on its own), no
  undoing a written card from the conversation (the Budget tab edits it), no change of a budget's period from the
  card («Modifica» changes the amount only; the seasonal sentence advises, § La regola).
- **A Budget tab open in another window** overwrites a card's write with its next autosave
  (doc/guide/cashflow-budget.md § Per-page blind spots).
- **Under `next dev` the first «Conferma» after a cold start can lose its outcome**: the budget is written, the
  PATCH of `proposals['budget:N']` is not (the log shows the request twice, the second with an empty body — «Unexpected
  end of JSON input» — while the route compiles); after a reload the card refuses with «Ignora» only, as designed for
  an outcome not remembered. Seen once on the mirror tour (2026-12-16), not again after a dev restart, never on the
  production build (five cold starts of `.next-perf`, five confirmations, every outcome stored): a dev-server effect,
  not the card's.
- **A type-scope budget after a retype** reads the whole past as the new type (`expenseRetypeService` rewrites the
  rows): the review measures the type the rows carry today.
- **The guard counts the year before without the rows of two years before**: the read holds two years, so on an older
  account a year before whose first row falls in March counts ten months, and the annual guard — which asks twelve —
  does not hold that year.
- **The sentences no longer need a Firebase key** (since 2026-12-16): `budgetNarrative.ts` imports
  `formatPercentageIt` from `formatters`, never `chartService` (AGENTS.md § Italian Localization), because the
  Assistente's store reads it on the server; until then a `tsx` script that printed the review's sentences died on
  «auth/invalid-api-key». `__tests__/budgetNarrative.test.ts` still mocks the old chain: harmless.
- **A year named in the message is ignored**: «rivediamo i budget del 2024» is answered on the last closed year,
  and the reading line says which («Ho letto: revisione dei budget del 2025»). The review of another year is not a
  feature (2026-12-05: the review is always of the year just closed, the one the invite and the mark name).
- **The header's status chip stays generic** (2026-12-16): while a review works the chip beside the conversation's
  title reads «Faccio i conti sui tuoi dati…», the `computing` label of every mode; the waiting phrases under the
  answer are the review's own.
- **The answer arrives whole**: code composes it after the model's one call, so nothing streams while Sonnet writes
  (the waiting phrases fill the wait). Streaming the sentences as they are written is not planned (2026-12-05).
- **The review is not a tool of the chat**: a question on one budget is a `chat` answered by `budget_stato`
  (doc/guide/assistente-strumenti.md), never by the review's figures; giving the chat the review is not planned
  (2026-12-05).
- **A number written in letters passes the gate**: «quasi quattrocento euro» holds no digit, so `numbersIn` finds
  nothing to refuse. The system forbids it; the gate does not read words.
- **«Non ora» is per browser** (2026-12-05, a choice reversible on the owner's word): the tile comes back on another
  browser or device, and after the browser's storage is cleared; keeping it on the account is not planned.
- **No invite outside 4 January – end of February** (owner, 2026-12-05): the rest of the year a review starts only
  from the user's words («rivediamo i budget»); an invite in another season is not planned.
- **The email's line can reach an account that already reviewed**: it leaves on 1–3 January and may be read days
  later; an account that writes «rivediamo i budget» on 4 January before opening it reads that the invite waits,
  while Cashflow › Budget shows none. The email is never recomputed.
