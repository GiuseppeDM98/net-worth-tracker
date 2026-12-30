# Assistente › Registra

> **When to open this guide** — whoever touches the Assistente's `register` mode: the proposal card, the questions,
> the register block, the write on «Conferma», the PATCH of a card's outcome, the Cashflow bridge, the trade card (2026-11-30), the asset card (2026-12-01). Split from
> `doc/guide/assistente.md` on 2026-11-16 (the guide had passed 500 lines); the rest of the Assistente — the modes, the
> prompts, the stream, the router, the goals, the page — stays there. E2E: the nine `e2e/assistant.register*.spec.ts`.

## Files

- **Registra** (2026-11): pure `lib/utils/{expenseProposal,tradeProposal,tradeProposalBlock,assetProposal,assetProposalBlock,proposalCardState,assistantRegisterContext,assistantStreamBuffer,assistantQuestionBlocks}.ts` (the question helpers in `lib/utils/questionSet.ts`), `components/assistant/{ExpenseProposalCard,TradeProposalCard,AssetProposalCard,MessageIdContext,RegisterRefsContext,AssistantQuestionBlock,MessageQuestionsContext}.tsx`, `components/assistant/tiles/RegistraContestoTile.tsx`, `app/api/ai/assistant/threads/[threadId]/messages/[messageId]/route.ts` (the PATCH of a card's outcome), `fetchRegisterInputs` in `assistantMonthContextService.ts`, `ExpenseDialog`'s `initialValues` (doc/guide/dialog.md), `TransactionDialog`'s `prefill`/`returnFocusTo` and `AssetDialog`'s `createPrefill` (doc/guide/registro-operazioni.md), `isLedgerInitialized` in `lib/server/assetTransactionUseCase.ts`, `parseCashflowMonthParam` in `lib/utils/period.ts`. Suites: `expenseProposal`, `tradeProposal`, `assetProposal`, `proposalCardState`, `tradeProposalCard` and `assetProposalCard` (`.test.tsx`), `assistantRegisterContext`, `assistantStreamBuffer`, `assistantQuestionBlocks`, `questionSet`, `assistantQuestionBlock` (`.test.tsx`), `assistantAnswerTail` (the starters), `assistantMessageRoute`, `expenseProposalCard`, `goalProposalCard`, `assistantStreamingResponse`, `assistantComposer`, `useAssistantStreaming`, `expenseDialogInitialValues`, `assistantCompanionScene`, `assistantHeader` (the last eight `.test.tsx`), and the nine E2E specs with the emulators up.

## Registra (2026-11)

«Ho fatto spesa per 103 euro» becomes a card; «Conferma» writes the row through the expense form's services (a series
or a fee: the form's one write); a reload never writes it twice. Since 2026-11-11 also transfers (onto a house too), instalments, series, fees and new categories,
and the Assistente asks what it needs with options before proposing. Since 2026-11-30 also a purchase or a sale of a security, written
through the ledger's own route (§ Operazioni sui titoli); since 2026-12-01 an account, a property with its mortgage, a
pension fund or a loan added to the net worth (§ Conti, immobili, fondi pensione e prestiti).

- **The mode** is `register`, handled EXPLICITLY at every site of the WARNING comment that opens `types/assistant.ts`
  (the true list; none falls through to chat). It has no period: the stream body carries no month, the context route
  answers 400, `useAssistantPeriodContext` is never enabled, there is no axis to show it on (2026-11-12), web search is
  off whatever the prompt says. The stream body is validated by `assistantStreamRequestSchema` (zod, every field; the
  prompt stops at 4000 characters in EVERY mode, the composer counts from 3800 by `aria-describedby`).
- **The register block** (`buildAssistantRegisterContext` → `formatRegisterContextForPrompt`, pure, `userContent`):
  today's Italian date, the categories and sub-categories, the cash accounts with balance and default roles, the
  centres and the members — all BY ID, uncapped —, the ledger's instruments (STRUMENTI, 2026-11-30, § Operazioni sui
  titoli), the household (FAMIGLIA, 2026-12-01, § Conti, immobili, fondi pensione e prestiti) and the rows of the window from the first Italian day of the month
  eleven months back to the end of today, newest first, a recurring series as ONE row with its count, cut at 300 with
  the cut printed. **IL MESE** has two sources: the totals are the Panoramica's server summary (`getDashboardOverview`),
  the spending by type and the budget lines (20 at most, printed; a budget on a type under the type's label, «Spese
  Necessarie») come from the window's rows through the Budget's pure
  level. The two reads of the month are settled apart: a failed one prints its sentence, the core reads failing is a 500
  before any event. The CASHFLOW 12 MESI block follows, as in every mode but the budget review.
- **The protocol** lives ONLY in `buildRegisterPrompt` (`REGISTER_CONTRACT`; `ASSISTANT_SYSTEM_CORE` carries none of it and the
  mode's `system` is byte-identical between users — held by `not.toContain` and `toBe`; it never reads the form of an
  answer of the other modes, `ANSWER_CONTRACT`, nor writes a tail: its text is saved as it came and its chips are the
  three starters, doc/guide/assistente-risposta.md): up to five
  ```expense-proposal blocks a message (`EXPENSE_PROPOSALS_MAX_PER_MESSAGE`; a sixth renders as code), `expenseProposal.ts`
  the schema of a row (a trade's `trade-proposal` and an asset's `asset-proposal` blocks have their own, § Operazioni sui titoli, § Conti,
  immobili, fondi pensione e prestiti). A block's key is `expense:N` (`trade:N` for a trade, `asset:N` for an asset), N its rank among the message's blocks of that language, DERIVED from the
  markdown (`listFencedBlocks`, matched by the `pre` node's offset) — never counted in render.
- **The four kinds** (2026-11-11, `expenseProposalSchema` and its `superRefine`): `kind` expense · income · transfer ·
  debt, `type` the row type of its kind. A **transfer** names `fromAccount`/`toAccount` (an id first, then the name:
  exact → starts with → contains, the first stage with hits decides; «ambiguo: …» / «conto sconosciuto: …»), searched among
  the cash accounts AND the houses (`isTransferableProperty`); a house sits on one side only, the card says «verso
  l'immobile X: il valore della casa sale di …» or «… scende di …», refused above `propertyValueAvailable`; no category
  needed (the named transfer one, else the first, else «Trasferimenti (nuova)», created on «Conferma»). An **instalment**
  names `loanName` among the repayable debts (`isRepayableDebt`), matched as an account is («prestito ambiguo: …» /
  «prestito sconosciuto: …»; two loans a name does not tell apart are asked first, «Quale prestito?», a `loan:`
  question), and shows the principal / interest split (`splitInstalment`); no `loanName` is «Rata non collegata a un prestito»; `payoff` is all principal, one row. A
  **series** (`recurring`: monthly or yearly, count up to `MAX_RECURRENCE_OCCURRENCES`, `canTypeRecur`: expenses and
  instalments only) reads «12 occorrenze mensili, dal … al …» and writes the dialog's documents of one parent; «a fine
  mese» is `"day": 31` in the contract (2026-12-04, cashflow.md § recurring), the card adding «, l’ultimo giorno del mese». A **fee**
  (`fee.amount`) goes in the category of Impostazioni › Spese (`resolveExpenseFeeCategory`), never the model's; with none
  set the card links Impostazioni. A field that does not belong to the row is dropped and said («ignorato: intestatario»,
  «… fuori budget», «… commissione»).
- **New categories are written BEFORE the row** (2026-11-11): `newSubCategory` under an existing category (reused by
  its trimmed name, else appended to a FRESH read of the category, `newSubCategoryId` the one id rule with the dialog and
  the import), `newCategory` alone (reused when its `categoryMatchKey` exists — the key lives in
  `lib/utils/expenseCategoryMatching.ts`, NOT `expenseImport.ts`, whose papaparse cost the page 8 KB). A retry after a
  failed row reuses what it created (`createdRef`).
- **Questions** (2026-11-11, DESIGN.md → The Question-Card Rule): a ```assistant-question block holds ONE question
  object, read by `parseQuestionsLenient([obj])` (the one parser) plus `entityQuestionProblems`; at most
  `ASSISTANT_QUESTION_MAX_PER_MESSAGE` (2) a message on a registration — ONE in any other mode, never on an entity
  there (`keepQuestionBlock(ordinal, mode)`, 2026-11-25) —, never beside a proposal of the same message (a card in a message
  with a question reads «Rispondi prima alla domanda», «Conferma» closed). An entity question (`account:`, `center:`,
  `member:`, `loan:`, `property:` (2026-12-01), `category:` before the first «:») takes `allowOther: true`, three options at most (a category
  more), no «Preferisco non dire»; its «Altro…» is a `Select` of the page's own items (the houses as «X (immobile)» on
  `account:from`/`account:to`). ONE «Rispondi» under the message's last card, on the thread's LAST assistant message, saved,
  nothing streaming (`isAnswerableQuestionMessage`); it saves every answer on the message (`question:N`, `answered`,
  the label), then sends ONE user message, one line per question — «{domanda} → {scelta} [id]» for an entity. An older
  question reads «Non risposta qui». **A submit from an older render starts from the buffer** (`useAssistantStreaming`,
  2026-11-11): «Rispondi» records, then calls the `submit` of the render it was clicked in, whose `renderedMessages`
  predates the answers — the buffer (or the cached thread, when it is empty) is the base; the E2E spec showed the
  answered cards as «Non risposta qui».
- **When to ask, and the block's three lines** (the contract's «QUANDO CHIEDERE»): the account only if the user named
  none AND (no default for the type OR the category's most used account covers under 80% of its rows); the member only
  with the Divisione on and at least half the category's rows personal; the cost centre only with the centres on and at
  least one of the category's rows in a centre over the last 12 months; «fuori budget»
  applied, never asked, when the user says it or half the category's rows are; an amount with no object asks «Di cosa si
  tratta?». The register block feeds it: **PATTERN** per category over the window (the most used account and its share,
  rows in a centre, the personal and out-of-budget shares, each clause only with its feature on; fee rows and transfers
  out), **PRESTITI** (debt, TAN, the median instalment of the recent rows, a series counted once) and **IMMOBILI**
  (`[id] nome · valore`), after CONTI; **STRUMENTI** after IMMOBILI (2026-11-30), **FAMIGLIA** after STRUMENTI (2026-12-01). **The proposal's rules defer to these thresholds** (2026-11-11, the retirement of
  the Registra details): the first contract's «the default account, unless the user names another», «a centre or a
  member only when the user names it» and «fuori budget only when the user says it» contradicted them; the account is
  now the one named or picked in an answer, else the default when QUANDO CHIEDERE does not ask, the centre and the
  member the named or picked one, «fuori budget» what QUANDO CHIEDERE applies, and the opening names transfers and
  instalments — every sentence held whole in `assistantPromptBundle`, each seen red. There is no way in since
  2026-11-16 (§ The way in and out): the composer reads «Chiedi del tuo patrimonio o scrivi una spesa…»
  (`CHAT_COMPOSER_PLACEHOLDER`), and «Registra un movimento.» is only the register verdict's headline.
- **The card** (`ExpenseProposalCard`): `resolveExpenseProposal` checks every id against the browser's own reads
  (`RegisterRefsContext`: categories, assets, settings, centres) and names what it cannot find — a problem closes
  «Conferma», never «Modifica»; a failed read closes all writing; reads not yet answered (`readsLoading`) close
  «Conferma» and «Modifica» under «Leggo categorie e conti…» and hide the problems, which would all be false (2026-11-26:
  the tile no longer remounts the messages after a thread load, so a card can mount before the reads, and
  «Modifica» opened the form on no category — E2E `assistant.register` › «Modifica»). States (`describeExpenseProposalState`): idle ·
  saving (the first click closes the button: a double click writes one row) · «Registrata · apri in Cashflow»
  (`/dashboard/cashflow?tab=tracking&month=YYYY-MM&row=<id>`: the ROW's month and the row itself, on which Tracciamento
  lands — doc/guide/cashflow-tracciamento.md § Files; the month is the one the row was SAVED in, kept on the outcome
  as `month` when «Modifica» moved the date out of the proposal's, 2026-11-11) · «Ignorata» · «Risposta interrotta: chiedi di
  riproporla» on a message whose id is still `local-` (no buttons). The focus moves to the outcome line; no new live region
  but the write error's (`role="alert"`). The three 44px buttons wrap (`flex-wrap`, held by `expenseProposalCard`'s
  «offers three 44px buttons that wrap»).
- **The write** is the expense form's create path, in the browser: `createExpenseSettledOnDate`
  (`lib/services/expenseCreateService.ts`), the rows, their loans and their balances in one write (a future date is a pending row, the balance moves on its day — the card says
  when only if the row has an account), then four invalidations
  (`expenses.all`, `assets.all`, `dashboard.overview`, `costCenters.all`). No server route writes a row. «Modifica»
  opens `ExpenseDialog` on the proposal (`initialValues`, lazy — `lazyComponent`, preloaded on hover and focus) and the
  row the form saves is the card's outcome.
- **The outcome is saved on the message**: `proposals["expense:0"] = { status, writtenIds, at }` (a series or a fee
  writes several ids: «12 righe registrate», «+ 1 commissione») through
  `PATCH /api/ai/assistant/threads/[threadId]/messages/[messageId]` (`update` with a `FieldPath`, never a merge), after
  it was written into the stream buffer and the cached thread (`recordProposal`: the buffer wins until a thread switch).
  The stream's `done` carries the assistant message's id, adopted by the buffer (`adoptStreamMessageId`). The goal card
  uses the same path (`goal:N`) and, since 2026-11-11, the same two rules: no button on a `local-` message, and a
  toast when the save fails after the write (`GOAL_STATE_NOT_SAVED`, beside `PROPOSAL_STATE_NOT_SAVED`). An outcome
  never scrolls the conversation (`conversationScrollSignal`, held in the browser by the two-card spec).
- **The way in** (2026-11-12): a written sentence read as a registration — the router's `register` intent, or
  «cambia» → «Un movimento da registrare» → «Rileggi». There is no mode to enter or leave, no strip, no day thread:
  a registration goes into the open conversation like any message, the cards follow the MESSAGE's `mode` (an answer
  after a registration is shown as one: verdict, companion, the register reads). `?mode=registra` (the two Cashflow
  links) is read once, after the thread list and outside the demo: it puts the three register suggestions first,
  focuses the composer and is dropped from the URL. The open thread is `?thread=<id>`, so a Back from Cashflow
  reopens the thread it left (the second «Registrazioni» of the same day, 2026-11-11, cannot happen: no thread is
  looked up by day). «Nuova conversazione» is on whenever nothing streams.
- **The answer is short, whatever the style preference** (the owner's tour, 2026-11-11): the first real answers carried
  «Ipotesi che ho fatto», «Cosa dicono i dati del mese» and «Limiti dei dati» under the cards (the «deep» style line of
  `userContent` asks for hypotheses and limits) and said «vedo solo le 300 righe più recenti su N». `REGISTER_CONTRACT`
  now says: one sentence, the blocks, then only what the user needs to decide (a row not proposed and why, one sentence on
  the category's budget; since 2026-11-11 a real doubt — on the category, the account, the PROPERTY, the member or the
  loan — is a question block in a message WITHOUT proposals, never a prose question under the cards; «immobile» joined
  the list after the owner's tour, where a deposit «sulla casa» became a spending row in Compravendita with «dimmelo e
  la imposto come trasferimento» under it), no titled sections, nothing the card already shows, and
  never the rows' cut unless the user asks for a row it cannot find. The 300 cap stays (the owner's choice).
- **A card's outcome never moves the page** (2026-11-11): the conversation follows `conversationScrollSignal` (thread,
  count, the last message's length — `assistantStreamBuffer.ts`), not the message list's identity, which a recorded
  outcome renews; «Conferma» or «Ignora» on a card in the middle of an answer used to send the page to its bottom.
- **The verdict and the panel**: `buildRegisterVerdict(summary)` — computed from the browser's reads before any
  message, from the stream's `register` event after («le ultime N righe» is the server's alone); `RegistraContestoTile`
  («Cosa conosce l'Assistente») lists the accounts, their default roles and what was read. Neither wears the accent.
- **E2E**: the spec fakes the stream and does what the route does around the model (thread and messages written with
  the Admin SDK, `done` with the planted id), so the PATCH and the reload run on the real routes. The page needs the key
  in `.env.local` to render the composer; no request reaches a model (doc/guide/e2e-playwright.md).

## Operazioni sui titoli (2026-11-30)

«Ho comprato 10 azioni Alfa a 50 euro» becomes a card that records the trade on the instrument — and creates the
instrument first when it is new. The fourth kind of block of the protocol.

- **What the model knows**: the block STRUMENTI after IMMOBILI (`formatRegisterContextForPrompt`) — every asset of a
  ledger type (`isLedgerAssetType`, the zeroed ones too) as `[id] Nome · TICKER · Tipo · VALUTA · quantità 12,5` (the
  ticker the user sees, a legacy `GBp` printed `GBP`, the quantity trimmed to 8 decimals), `nessuno strumento` when
  empty, and the single line `Registro operazioni: non attivo` when the ledger's meta is absent
  (`isLedgerInitialized`, read by `fetchRegisterInputs`). The contract's section «## Operazioni sui titoli» says the
  block's shape, the Yahoo ticker with the exchange's suffix, the questions `trade:ticker`, `trade:total` and `trade:fee` (a fee not said is asked once, «Nessuna
  commissione» or written — never assumed zero; a bond's form asks it itself; owner, phase F 2026-12-01), at most
  three blocks (`TRADE_PROPOSALS_MAX_PER_MESSAGE`), never a Cashflow row for the same movement. The router's `register` names «un acquisto o una
  vendita di titoli». The system stays one constant: the instruments are data.
- **The block**: ````trade-proposal``` — `lib/utils/tradeProposal.ts` (`tradeProposalSchema`: exactly one of
  `assetId` and `newInstrument`, a past or present day). `resolveTradeProposal` turns it into the trade the ledger
  posts, or into the reason it cannot: an unknown instrument, a non-ledger one, an account not in euro, an oversell, a
  fee over a sale's value, the ledger off. A «new» instrument already held — by ticker, by the ticker shown, or by ISIN
  — is the held one, with a muted note («Hai già …»).
- **The card** (`TradeProposalCard.tsx`, LAZY: `MarkdownPre` mounts `TradeProposalBlock` through `lazyComponent`, the
  block parsed inside the chunk; the frame of an empty tile stands in while it arrives). A `register` message only, the
  first three blocks; a fourth stays code. Its state comes from `describeProposalCardState`
  (`lib/utils/proposalCardState.ts`, the state of every non-expense card: saved, interrupted, saving, open), the
  outcome saved under `proposals["trade:N"]` (`proposalPatchSchema` accepts `trade`).
  - **A new instrument's ticker** is asked of `/api/prices/quote` (`queryKeys.prices.quote`, never persisted, 5
    minutes): «Controllo il ticker…» while it answers, «Il ticker non ha una quotazione» when it does not; the quote's
    currency is the instrument's (pence are pounds); a currency outside the list is refused, and the card then says
    only that — no price field, no rate asked (collaudo 2026-12-01). Not in the demo, not for a bond, not for an
    instrument already held.
  - **While the page reads** (`readsLoading`): «Leggo strumenti e conti…», and nothing computed on reads it does not
    hold yet — no lines, no total, no account; «Controllo il ticker…» only while a quote is on its way. A named
    account the reads do not hold reads «conto non trovato» (`PROPOSAL_ACCOUNT_NOT_FOUND_LABEL`, the expense card's
    too), never «nessun conto».
  - **«Conferma»** writes in the browser, module-level `writeTradeProposal`: `createAsset` EMPTY (quantity 0,
    `createdEmpty`, as the asset form since 2026-11-25) and THEN `createAssetTransaction` on its id — the server derives
    the position, writes the fee's row, moves the account and the announced dividends. `writtenIds` holds the trade
    and, when the card created it, the instrument. A purchase that fails after the create keeps the instrument («Mai
    comprato» in Patrimonio): the line says «Strumento creato, ma l'acquisto non è stato registrato», the button reads
    «Riprova», and the retry posts the trade alone. Then `invalidateTradeCaches` (exported for the card) and the PATCH;
    the toast says the fee's missing category and the announced dividends as `TransactionDialog` does.
  - **Another currency** (doc/guide/registro-operazioni.md § A trade in a foreign currency): under the total, `describeTradeFx` and «≈ … €» from `resolveTradeFx` on `useFxRate` —
    «Leggo il cambio…» while it loads, «Cambio non disponibile: il totale si calcola al salvataggio.» without a rate
    (not a block), `describeTotalOff` when the euro total is far from the ECB rate (a block). A preview: the server
    decides.
  - **A price said in another currency** (owner, 2026-11-23): the card stops with «Lo strumento è quotato in USD: il prezzo
    che hai scritto è in EUR. Correggi il prezzo.» and a field «Prezzo per unità in USD»; a positive value enables
    «Conferma» and is the price posted. The model never converts; the outcome keeps no trace of the field.
  - **A bond** goes through the app's two forms (its price is a quote, the forms know the nominal and the coupons):
    «Nominale 5.000 € · quotazione 99,5», no total, ONE button «Completa nel modulo». A held bond opens
    `TransactionDialog` prefilled (day, quote, quantity, fee, euro total, account, tax, note); a new one opens
    `AssetDialog` on «Obbligazione» with `createPrefill` (name, ticker, ISIN, currency), whose `onRegisterTrade` opens
    the trade form on the created bond. The trade form's `onCreated` closes the card as written; a form closed
    without a purchase leaves it open. Both forms lazy, `returnFocusTo` the card's button.
- **The first load stays light**: the block's constants are `lib/utils/tradeProposalBlock.ts` (the schema and the
  resolver come with the card's chunk) and the meta is read by `useAssetLedgerMeta.ts`, never through the trade hooks.
- **The browser's references**: `useRegisterReads` gives `trade: TradeProposalRefs` — the ledger's instruments, the
  cash accounts, `ledgerReady` from `useAssetLedgerMeta` (`null` while it loads; a `null` meta from the restored
  cache is asked once more with `fetchFreshLedgerMeta` before it reads «off»; a failed read joins `readFailed`).
- **E2E**: `e2e/assistant.register.trade.spec.ts` (a buy on «Azione Alfa», a new instrument) and
  `.trade.mobile.spec.ts` (390, the price field open); `tradeBlock` and `routeQuotesAndRates` in
  `e2e/assistantRegister.ts` — the quote and the rate always routed.

## Conti, immobili, fondi pensione e prestiti (2026-12-01)

«Aggiungi il mutuo della casa, restano 120.000 euro» becomes ONE card that creates the asset — an account, a
property (with its mortgage), a pension fund or a loan — as the asset form would. The fifth kind of block.

- **What the model knows**: the block FAMIGLIA after STRUMENTI (`formatRegisterContextForPrompt`) — every
  `settings.familyMembers` as `[id] Nome`, whatever the Divisione's switch (INTESTATARI stays the Divisione's),
  `nessun componente configurato` when empty. The contract's section «## Conti, immobili, fondi pensione e prestiti»
  says the block's shape and the questions of each type, one at a time and only those not answered: an account none
  (euro only: a balance in another currency is asked again in euro); a property «È la tua abitazione principale?»
  and «C'è un mutuo su questo immobile?» (then the residual debt and the TAN in prose, into `mortgage` of the SAME
  proposal); a loan its TAN and, with a property in IMMOBILI, the entity question `property:loan` with «Nessuno: è un
  prestito personale» (value `none`, the field omitted); a pension fund its provider and, with more than one member,
  `member:`. A house bought or sold NOW is sent to Compravendita; a quoted instrument is a trade. At most
  `ASSET_PROPOSALS_MAX_PER_MESSAGE` (2) blocks. The router's `register` names «un conto, un immobile, un fondo
  pensione o un prestito da aggiungere».
- **The block**: ````asset-proposal``` — `lib/utils/assetProposal.ts` (`assetProposalSchema`: a property and a loan
  above zero, a pension fund never negative, an account may be negative; each type's fields only on it; a loan on a
  property names no member). `resolveAssetProposal` writes the form's own payload, `quantity` = the amount at price 1:

  | Type | Class | Liquid | Role | Owner |
  |---|---|---|---|---|
  | `cash` | cash | yes | `tradable` | `ownerMemberId` if named |
  | `realestate` | realestate | no | `excluded` (+ `isPrimaryResidence`) | `ownerMemberId` if named |
  | `pensionFund` | equity | no | `frozen`, no comparto | `pensionFundDetails.familyMemberId` (the only member of a household of one, asked or not) |
  | `loan` | realestate if it finances, else cash | only personal | none (follows what it finances) | personal only; `debtInterestRate` when > 0, `financedAssetId`, stamp-duty exempt |

  A name already used by an asset of the same type is refused («Hai già un … che si chiama …», folded as
  `foldName`), the mortgage's name too; an unknown member or property is a problem. The light constants are
  `lib/utils/assetProposalBlock.ts` (the schema, in `assetProposal.ts`, comes with the card's chunk).
- **The card** (`AssetProposalCard.tsx`, LAZY through `lazyComponent`, `register` messages only, the first two
  blocks; a third stays code). State from `describeProposalCardState`, outcome under `proposals["asset:N"]`
  (`proposalPatchSchema` accepts `asset`). Lines: «{Tipo} · {nome}», «{Saldo | Valore stimato | Valore attuale |
  Debito residuo} 2.500,00 €», the main home, «Mutuo «…» · debito residuo … · TAN …», «Finanzia …» or «Prestito
  personale» (neither for a named property that is not there: only «Immobile non trovato», collaudo 2026-12-01), the provider, «Di …», «Riscattabile dal …», «Intestato a …», the reason. **While the page reads**
  (`readsLoading`, owner 2026-12-01) «Conferma» is off under «Leggo conti e immobili…»: the duplicate check needs the
  assets.
  - **«Conferma»** writes in the browser, module-level `writeAssetProposal`: `createAsset`, and for a property with
    a mortgage the PROPERTY FIRST, then the loan with `financedAssetId` on its id. `writtenIds` = `[assetId]`,
    `[propertyId, loanId]`, or `[loanId]` when the property was there already. A mortgage that fails after the
    property reads «Immobile creato, ma il mutuo non è stato creato: …» and «Riprova» creates only the loan; after a
    reload the property found by name with no loan on it is completed («… è già in Patrimonio: «Conferma» crea solo il
    mutuo collegato»), never refused as a duplicate. Then the assets and the overview are invalidated and the PATCH
    saves the outcome.
  - **Written**: «creato · apri in Patrimonio» (`/dashboard/assets`); a pension fund adds «Imposta il comparto in
    Patrimonio: finché manca, il fondo conta come azionario.»
- **The browser's references**: `useRegisterReads` gives `asset: AssetProposalRefs` — every asset (the read it already
  makes) and `settings.familyMembers`; the default `EMPTY_ASSET_REFS`. A `property:` question's «Altro…» lists the
  `realestate` assets («Scegli fra tutti gli immobili»).
- **E2E**: `e2e/assistant.register.asset.spec.ts` (a property with its mortgage: both written, linked, Patrimonio's
  loan row «mutuo su Casa Beta · TAN 3%», a reload reads «creato») and `.asset.mobile.spec.ts` (390); `assetBlock`
  and `removeCreatedAssets` in `e2e/assistantRegister.ts`. The «Mutuo» tile is not asserted: Patrimonio draws it from
  the first linked instalment (owner, 2026-12-01).

## Per-page blind spots

- **The card keeps the type the model read** (2026-12-02): only the Consulente's «Applica» reads the quote's `quoteType`.
- **The card of a bond carries no rateo** (2026-12-01): the trade form it opens has the field and proposes it.
- **A row written from Registra carries no mark**: in Tracciamento it is a row like any other — and never «Legata all'immobile»: «Modifica» sets it.
- **A question is answered by a message** (2026-11-11): the thread shows the answer lines as the user's message, and the read-only cards above it.
- **What Registra does not do** (owner, 2026-11-01): it never edits or deletes an existing row (the writer is the
  card's «Conferma», once, through today's services — never a new server route); no receipt attachments and no voice;
  no per-user «always ask the account» setting (the asking policy is the contract's thresholds); it is a mode of the
  Assistente, never a page under Cashflow; what belongs to ONE mode never enters `formatBundleForPrompt` or
  `ASSISTANT_SYSTEM_CORE`, which the emails read too.
- **What the trade card does not do** (2026-11-30): an adjustment and a hand-priced instrument are not proposed (Patrimonio — for an instrument with no quote the
  contract tells the model to say so, 2026-12-01);
  editing or deleting a trade is not done from the chat; a bond goes through the form, never the card's own write. The
  card's euro figure is a preview. A new instrument takes the form's defaults and the model's type (correct it in
  Patrimonio); one quoted in a currency outside the list is refused. After a corrected price the fee stays as written.
  Two cards of one message on the same instrument each check the holding before either writes. A day at the weekend
  takes the ECB rate of the working day before. More than three trades are proposed three at a time («Ne restano N»).
- **What the asset card does not do** (2026-12-01): accounts are in euro only (a balance in another currency
  is asked again in euro); a pension fund is born without its comparto (it counts as equity until set) — its comparto
  and its contributions are set in Patrimonio and Previdenza; a house bought or sold now is Compravendita's; no
  «Modifica» on the card, and no asset is edited or deleted from the chat; the card names ONE owner, never
  `ownerShares`. A pension fund is in no data block, so only the card catches its duplicate name; a paid-off loan and
  a property not at price 1 are not in the model's blocks either. A trade card and an asset card in one message both
  render, each writes its own.
- **Registra does not record a dividend** (2026-11-25): a dividend — its two withholdings, its rate, «Netto accreditato
  in euro» — is entered from Cashflow › Dividendi (doc/guide/cashflow-dividendi.md § A dividend of a foreign issuer); an
  income row typed in Registra is a plain income, with no record in the registry.
- **The Cashflow bridge reads the key at build, as this page does**: `app/dashboard/cashflow/page.tsx` passes `Boolean(process.env.ANTHROPIC_API_KEY)`; a key added on Vercel shows «Chiedi all'Assistente» after the next deploy.
- **IL MESE's totals are as fresh as the Panoramica's summary** (2026-11): the first line is the server summary, the lines under it are computed from the rows read for the message; a row written outside the app's services (an Admin write, a restore) leaves the two apart until the summary is rebuilt — seen on the emulator after a spec's Admin deletes.
- **Registra adds about 25 KB gz to the page's first load** (2026-11-10, the ceiling raised with the owner's OK: doc/guide/velocita.md § Registro): the card's services, the protocol and the four reads shipped with the page, only `ExpenseDialog` lazy (since 2026-11-30 the trade card is lazy too and the reads are five, § Operazioni sui titoli). Loading the three write services on «Conferma» was measured at −0,9 KB and dropped. The questions and the four kinds added 13,3 more on 2026-11-11 (738,1 → 751,4, ceiling 753).
