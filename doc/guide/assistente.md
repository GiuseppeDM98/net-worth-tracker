# Assistente AI

> **When to open this guide** — whoever touches `app/dashboard/assistant/*`, `components/assistant/*`,
> `lib/server/assistant/*`, `lib/services/assistantMonthContextService.ts`,
> `lib/utils/{assistantAnswerTail,assistantChatNarrative,assistantNarrative,assistantNetWorthDrivers,assistantPeriodOptions,assistantQuestionBlocks,assistantRegisterContext,assistantRoute,assistantStreamBuffer,cashflowBlock,expenseBreakdown,expenseProposal,goalProposal,tradeProposal,tradeProposalBlock,assetProposal,assetProposalBlock,proposalCardState}.ts`,
> `components/ui/markdown-prose.tsx`,
> `lib/hooks/useAssistantStreaming.ts`, `app/api/ai/assistant/*`, `app/api/goals/route.ts`. In
> `AGENTS.md` the stub with the essentials stays; here is the full rule. Modules and files: § *Files* below.
> E2E: `e2e/assistant.chat.spec.ts` and `e2e/assistant.chat.mobile.spec.ts` (the page as a chat, 2026-11-16),
> `e2e/assistant.register.spec.ts`, `e2e/assistant.register.mobile.spec.ts`, `e2e/assistant.register.{kinds,question}.spec.ts`
> `e2e/assistant.register.question.mobile.spec.ts`, `e2e/assistant.register.trade{,.mobile}.spec.ts` and
> `e2e/assistant.register.asset{,.mobile}.spec.ts` (Registra) — the stream always faked with `page.route`, helper
> `e2e/assistantRegister.ts`; no spec asserts an analysis's answer.
> **Registra** (the `register` mode: card, questions, write, outcome) has its own guide since 2026-11-16:
> doc/guide/assistente-registra.md. **The form of an answer** (the one contract, the tail, a question back, the
> renderers of generated Markdown) has its own since 2026-11-25: doc/guide/assistente-risposta.md. **The tools on
> the data** (the nine tools, the reads of a turn, the loop with its cap and deadline, `computing`) have their own
> since 2026-11-26: doc/guide/assistente-strumenti.md. **The context the model reads** (the context service, the
> prompt builders, the portfolio block, the last 30 days) has its own since 2026-12-17: doc/guide/assistente-contesto.md.
> **The yearly budget review** (the `budget_review` mode, its own
> pipeline, the model's sentences behind a code gate) lives in doc/guide/revisione-budget.md § L'Assistente since 2026-12-16.

## Files

Moved here from `CLAUDE.md` → *Key Files* on 2026-09-19.

- **Assistant**: `app/dashboard/assistant/page.tsx`, `components/assistant/AssistantPageClient.tsx` + `tiles/*`, pure `lib/utils/{assistantNarrative,assistantPeriodOptions}.ts`; `app/api/ai/assistant/*`, `lib/server/assistant/*` (`goalEvaluation.ts` pure, `goalEvaluationService.ts` I/O, `memoryExtraction.ts`, `router.ts` — the router of `mode: 'auto'` —, `store.ts` → `mergeMemoryItem`), pure `lib/utils/assistantRoute.ts` (the reading's contract), `components/assistant/{lazyAssistantDialogs.tsx,assistantDialogs.ts}` (the page's modals on demand since 2026-12-26, in two components, preloaded once the conversations are read; a later press, a new turn (the chooser) or «Nuova conversazione» drops the one still waiting), `components/assistant/AssistantModals.tsx` (Conversazioni · Memoria · Preferenze, the fields in `AssistantPreferencesFields.tsx`), the chat (2026-11-16): `components/assistant/AssistantRouteChooser.tsx` («cambia»), `AssistantWaiting.tsx` (the wait), pure `lib/utils/assistantChatNarrative.ts` (the reading line, the suggestions, the wait's phrases), pure `lib/utils/assistantAnswerTail.ts` (the answer's tail and the chips, 2026-11-25), `components/ui/markdown-prose.tsx` (the renderers of generated Markdown), `lib/hooks/useAssistantStreaming.ts`, `lib/services/assistantMonthContextService.ts` over `lib/utils/expenseBreakdown.ts` (`buildCashflowBreakdown`) and `lib/utils/cashflowBlock.ts` (the CASHFLOW 12 MESI block, its rules in doc/guide/consulente.md § The run); goals `lib/server/goalData.ts`, `lib/utils/goalProposal.ts` (ONE zod schema), `app/api/goals/route.ts`, `components/assistant/GoalProposalCard.tsx`
- **Suites to run after a change here — Assistant** (moved from `AGENTS.md` § Commands on 2026-09-30): `assistantRoutes`, `assistantThreadsStore` (the pages and the cursor), `assistantRouter`, `assistantRoute`, `assistantWebSearchPolicy`, `assistantMonthContextService`, `assistantPortfolioContext`, `assistantTargetsBlock`, `assistantPromptBundle`, `assistantAnswerTail`, `dateHelpers`, `cashflowBlock`, `anthropicStream`, `assistantNetWorthDrivers` · **The page as a chat** `assistantChatNarrative`, `assistantPeriodOptions`, `assistantRouteChooser`, `assistantHeader`, `assistantCompanionScene`, `assistantStreamingResponse`, `assistantQuestionBlock`, `useAssistantStreaming` (the `.tsx` ones on the `dom` project; `AssistantWaiting` has no suite of its own) · **Verdetto e letture** `assistantNarrative` (+ `overviewNarrative` for the no-context verdict) · **Obiettivi** `assistantGoalEvaluation`, `assistantGoalEvaluationService`, `assistantMemoryExtraction`, `assistantMemoryStore` · **Goal-Based** `goalMath`, `goalProposal`, `apiAuthRoutes` · **Email** `monthlyEmailService` (the same block) · **Revisione dei budget** `budgetReviewAnswer`, `budgetReviewComments`, `budgetReviewTurn`, and for its card `budgetReviewAnswer.dom`, `assistantMessageRoute` (doc/guide/revisione-budget.md § L'Assistente, § La card)

## Assistant

### The context the model reads → doc/guide/assistente-contesto.md

- The period's figures are the BUNDLE, one builder per mode, every figure from one `buildCashflowBreakdown` call;
  beside it every prompt carries the CASHFLOW 12 MESI block and, every mode but Registra and the budget review,
  the last 30 days. A new bundle field means all five builders.
- `system` is byte-identical across users and requests of a mode; nothing per request goes in it.
- A cap the model is not told about becomes a hallucinated «N/D»: a cap is stated in the text, or does not exist.
- The portfolio block (`buildAssistantPortfolioContext`) is required and describes TODAY, whatever the period.

The rest — the context service, the prompt builders, the portfolio block, the last 30 days and their blind spots —
in doc/guide/assistente-contesto.md (split on 2026-12-17).

### Streaming, threads, memory
- **The wait speaks in the answer's place, from the first instant** (owner, 2026-11-16: «come fai tu su Claude
  Code»; it replaced the chip's `SLOW_PHRASES` after 15 s of 2026-10-20 and the hook's `isSlowResponse`): while the
  streaming message has no text, `AssistantWaiting` (`components/assistant/AssistantWaiting.tsx`) shows a pulsing ✦ in
  the AI accent and one phrase at a time, the next every `WAITING_PHRASE_MS` (3 s), with a light passing over it
  (`.assistant-waiting-phrase` in `app/globals.css`, only under `prefers-reduced-motion: no-preference`; under reduce the
  mark and the shimmer stand still and the phrases still turn). The phrases are `buildWaitingPhrases(reading, status)`
  (`lib/utils/assistantChatNarrative.ts`): «Sto leggendo la domanda…» until the `route` event, «Sto cercando sul web…»
  on the `searching` status, «Faccio i conti sui tuoi dati…» / «Controllo le cifre…» on `computing` (the tools,
  2026-11-26), then by the reading — «Apro ottobre 2026…» and the analysis's two steps, «Cerco la
  categoria giusta…» for a registration, «Ci sto ragionando…» for a free question. Never an operation the server is
  not doing. A new list remounts by its key and starts from its first phrase. The phrases are `aria-hidden`: the
  message list is a live region, and a screen reader hears one sr-only «L'assistente sta preparando la risposta.»
  instead of a phrase every 3 s; a search, which can last a minute, alternates «Sto cercando sul web…» and «Leggo i
  risultati…». `StreamStatusChip` in the tile's aside shows the web search and the tools' sums, nothing
  else. An answer already begun that stops for a search or for its tools shows the wait again UNDER its text while the
  status is `searching` or `computing`.
- **The companion column is clipped** (2026-11-16, `overflow-clip [overflow-clip-margin:4px]` in `AssistantPageClient`):
  every routed answer can change the scene, and its sideways slide pushed a phone's `main` 8px wide until it
  ended (`assistant.chat.mobile.spec.ts` red 3 runs in 4); the margin keeps the tiles' shadow.
- **The status says what the server is doing now** (2026-11-16, `anthropicStream.ts`): `'writing'` at the start
  even with the web allowed, `'searching'` only from a `server_tool_use` block, `'writing'` again at the first
  text after it; the text that resumes after a search starts a new paragraph («materie prime.**In sintesi**» on
  the owner's run). Each `web_search_tool_result` is logged — `[assistant] web search failed: <error_code>` or the
  number of results — so an answer that says the web was unavailable can be checked in the server log. On the
  owner's run two searches returned 9 results each while the answer said «la ricerca web non era disponibile»: the
  prompt's web section now says to write that the search found no dated events, never that it was unavailable.
- **The thread list is read 50 at a time** (2026-10-05; it was read whole and grew forever):
  `listAssistantThreads(userId, { limit = ASSISTANT_THREADS_PAGE_SIZE, after })` asks for ONE more than the page,
  so `nextCursor` (the page's last id) is `null` on a list of exactly 50, and the next page starts with
  `startAfter(<cursor snapshot>)` — `startAt` repeats the cursor's thread (seen red: 11 rows, «t049» twice,
  `__tests__/assistantThreadsStore.test.ts`). A cursor of another account is 403, a deleted one 404;
  `GET /api/ai/assistant/threads?after=` validates it (`assistantThreadCursorSchema`: never empty, never a path)
  and answers `{ threads, nextCursor }` with `Server-Timing: auth, db, total`. `useAssistantThreads` is a
  `useInfiniteQuery` whose `select` flattens the pages, on the same key every writer invalidates (an invalidation
  re-reads every loaded page from the fresh cursors). **Nothing hides in silence** (owner's wording, 2026-10-05):
  while a page is unread the list closes on «Mostra altre», the header says «Più di 50 conversazioni»
  (`describeAssistantHeader` `moreThreads`), the «⋯» menu's item «Conversazioni (più di 50)» (`threadsLabel` in
  `AssistantHeader.tsx`; an icon with a «50+» dot until 2026-11-16, when the header became «⋯») and the modal «Le 50
  conversazioni più recenti: premine una per riprenderla; «Mostra altre» legge le precedenti.»
  (`describeThreadsReading` `hasMore`). Seen in the browser on 60 planted threads (2026-10-05, a throwaway spec):
  50 rows, the three sentences, «Mostra altre» → 60 rows, none twice, the button gone.
- **The context route takes the test-snapshot preference from the request** (2026-10-05):
  `GET /api/ai/assistant/context?…&includeDummy=true|false` (`assistantIncludeDummySchema`: anything else is 400).
  The page reads the memory at mount and hands `memory.preferences.includeDummySnapshots` to
  `useAssistantPeriodContext`, so the route no longer reads the memory a second time per opening —
  `getAssistantMemoryDocument` is TWO documents, the memory and the settings behind it, and it ran in series before
  the builder. While the memory has not answered the parameter is absent and the route reads the stored preference
  itself, as it always did. The value is NOT in the query keys: a key that changed when the memory lands would fetch
  every context twice. The builders are untouched (they take the same boolean), and the stream route already took
  its preferences from the request body. Pinned by `__tests__/assistantRoutes.test.ts` (seen red: the memory read
  under a request that carried the value).
- `deleteAssistantThread` must delete the `messages` subcollection in ≤400-doc batches first (no cascade in the Admin
  SDK). Never clear `streamingMessages` in a `useEffect([selectedThreadId])` — the SSE `meta` event sets the id
  mid-stream and wipes the buffer; post-stream invalidation uses a local `resolvedThreadId` updated from `meta`.
- **`max_tokens` budgets thinking AND text together** (`ASSISTANT_CHAT_MAX_TOKENS` 64 000, `ASSISTANT_STRUCTURED_MAX_TOKENS`
  32 000 since 2026-10-20, owner's decision: a consultative question on the allocation ended on TRUNCATION_NOTICE at
  12 000 with Sonnet 5.5 at effort `high`; the route declares `maxDuration = 300`; unchanged with Opus at `medium`,
  2026-11-25) — re-check whenever the data block
  grows. **Read `stop_reason` from the terminal `message_delta`** and append `TRUNCATION_NOTICE`: a limit either does
  not exist or announces itself.
- **The stream runs with the server-side fallback** (2026-10-12, owner's decision): `anthropic.beta.messages.create` with
  `betas: [SERVER_SIDE_FALLBACK_BETA]` + `fallbacks: 'default'` (`lib/constants/aiModels.ts`, sdk ≥ 0.115). A decline of a
  category that has a route (on Opus 5.6 the docs name `cryptanalysis`, to Opus 5.5) is re-run on another model inside the same stream — the text already streamed stays, the answer goes
  on, a `fallback` content block marks the switch and the log names both models; the other categories still end on
  `stop_reason: 'refusal'`, which is why `REFUSAL_NOTICE` stays. The history replayed is TEXT only, so a fallback turn needs
  no block stripping; a future replay of thinking or tool blocks owes the echo rules of the fallback docs. Pinned by
  `__tests__/anthropicStream.test.ts` (the request shape).
- **A categorisation rule is compared by exact text and supersedes the active rule on its subject** (2026-11-11):
  «Categorizzazione: {cosa} → {Categoria} › {Sottocategoria}», extracted only when said as a habit
  (`memoryExtraction.ts`); `supersedesCategorizationRule` archives the older rule of the same subject in the turn's one
  transaction, and `dedupeMemoryItems` compares rules by `normalizeText` equality, never Jaccard (one subcategory apart
  is another rule). With memory off the register block prints «Memoria: memoria disattivata.» and the contract tells
  the user where to turn it on; with memory ON and nothing active it prints «Memoria: attiva, nessuna regola salvata.»
  (`REGISTER_MEMORY_EMPTY_LINE`) — with no line at all the model could not tell the two apart and answered the first
  rule on the owner's tour «non posso confermarti che resti salvata» (2026-11-11).
- Memory: only `status === 'active'` items are injected; the fetch is `.catch(() => null)` and never blocks the stream;
  the Anthropic client is lazily imported (a module-level `new Anthropic()` breaks test environments). The context
  bundle lives in React state and is never persisted. `MARKDOWN_COMPONENTS` must be module-level or ReactMarkdown
  re-mounts on every chunk.
- **Do not use `DropdownMenu` for panels containing `Select` or `Switch`** — it closes on any click inside; use
  `Popover` or a modal: Preferenze is a modal since 2026-11-12, opened from the header's «⋯» menu. The Conversazioni modal
  is controlled and must be closed explicitly in `onSelect`.
- **Merging a partial patch onto existing state: build the merge object with ONLY the fields present in the input**
  (conditional spread), never assign every field unconditionally from a `Partial<T>` — an absent field becomes an
  explicit `undefined` that wins `{...existing, ...patch}` and silently wipes it. `store.ts`'s `mergeMemoryItem`/
  `mergeMemorySuggestion` are the template. A fully-mocked `store.ts` cannot catch this;
  `__tests__/assistantMemoryStore.test.ts` can.
- **One `adminDb.runTransaction` per turn, not one write per mutation**: `extractAndSaveMemory` accumulates every
  candidate/evaluation/suggestion into an `AssistantMemoryMutation[]` applied in one `applyAssistantMemoryMutations`
  call. A new memory-writing feature pushes onto that array — a loop of `updateAssistantMemoryDocument` also races
  against the panel's own PATCH.
- **A field only the GET path can compute (`hasDummySnapshots`) must be optional on the base
  `AssistantMemoryDocument`**, required only on `AssistantMemoryResponse` — never a hardcoded `false` from a write
  helper that cannot know the real value.

### The router (2026-11)
- **`register` also reads a trade** (2026-11-30): its line names «un acquisto o una vendita di titoli» with
  «ho comprato 10 azioni Alfa a 50 euro»; the card it leads to is doc/guide/assistente-registra.md § Operazioni sui titoli.
- **`mode: 'auto'` is read by ONE forced-tool Haiku 5.5 call before any builder** (`routeAssistantMessage`, `router.ts`):
  intent (one of the seven modes), period, web search, confidence; `routeToSelection` (`lib/utils/assistantRoute.ts`) turns
  the reading into today's request fields, so the pipeline after it is an explicit mode's. An explicit mode never calls it.
  The `route` event goes right after `meta`; the assistant message stores it as `routeReading` (no `elapsedMs`).
- **A route in the request** (`route`, only with `'auto'`, which never carries `month`/`year`/`chatContext`) skips the
  router, stamped `confidence: 1`: `source: 'override'` when the owner chose it, `'carried'` with `routeCarried: true`
  (a reading the turn inherits — an answer to a question card, «Rigenera»); one `checkRouteConsistency` refuses (an
  analysis on another period, a month or year after today, Registra with the web) is a 400 after `assertCanAccessAccount`.
- **It never throws**: an SDK error, a timeout (4 s, no retry), no tool block, an invalid input or a confidence below 0.6
  give the fallback — a free question with no period — with its `reason` (`error`, `timeout`, `invalid`,
  `low-confidence`). A Registra reading drops its period.
- **`budget_review` reads «rivedi i budget»** (2026-12-16): the review of ALL the budgets on the closed year
  («rivediamo i budget», «i miei budget sono ancora giusti?»); a question on one budget or on a proposal already made
  is `chat`. Its period is always the last closed Italian year (`parseRouterToolInput` sets it, `checkRouteConsistency`
  refuses any other), its web off; the route answers it with its own pipeline, never `streamAssistantResponse`, and
  never hands it to the router as the previous reading (doc/guide/revisione-budget.md § L'Assistente).
- **The web**: Registra and the budget review never; an `'override'` its own flag, as it is; the router AND a `'carried'` reading only ADD to
  today's policy (owner, 2026-11-16: «Contesto macro» on keeps searching on a carried turn); an analysis read with a
  reading gets `includeMacroContext` = the effective decision, so its macro sentence and the tool agree.
- **Cost** ≤ $0.00047 a message, ≤ 4 s, none for a route in the request; logged `routeSource`, `routeReason`, `routerMs`.
  `system` is a constant; the previous turn is the thread's LAST assistant message and the user message right before it
  — a last answer without a reading (an explicit mode) gives none, and the router is never told of an older one. Faked
  by a `RouterClient` with a `vi.fn()` `create` and `vi.mock` of the module; the thread's detail is its last 100 messages.

### The form of an answer, its tail, a question back (2026-11-25)
- ONE form for every mode but Registra and the budget review (`ANSWER_CONTRACT`, never in `ASSISTANT_SYSTEM_CORE`), the next questions
  written by the model in a ```assistant-followups tail the server cuts off, ONE question card outside Registra:
  doc/guide/assistente-risposta.md (split from this guide on 2026-11-25, past 500 lines).

### The tools on the data (2026-11-26)
- Every mode but Registra and the budget review sends nine tools — the recorded cashflow, the budget and the centres over ONE read per
  message shared with the CASHFLOW block; since 2026-11-30 the ledger, the dividends and the net-worth history by
  month and by day, read at the first tool that asks — computed by code; a loop of at most 8 rounds or 200 s:
  doc/guide/assistente-strumenti.md (split from this guide on 2026-11-26, past 500 lines).

### Structured goals (`goalEvaluation.ts` pure, `goalEvaluationService.ts` I/O, `memoryExtraction.ts` extraction)
- **Structure is NEVER parsed from text.** It arrives from a forced-tool-use Haiku call validated with zod. A malformed
  payload discards the **structure**, not the goal — an un-trackable goal is a legitimate state the panel states out
  loud. `unit` is derived from `kind`, never asked of the model.
- **The extraction's `max_tokens` holds the tool input alone** (2048 since 2026-10-12): a forced `tool_choice` on Haiku 5.5
  skips thinking, and the call sends neither `thinking` nor `effort`. The 1024 sized on Haiku 4.5 was doubled for Haiku
  5.5's tokenizer (~30% more tokens for the same text): a cut mid-input fails the zod parse and drops every candidate in
  silence. Haiku 5.5 has no server-side fallback — never add `fallbacks` here.
- **A tool schema's enum description must speak the UI's vocabulary**, or the model splits one sentence across two kinds
  (e.g. "liquidità" is the product's label for the `cash` class).
- **Goals are always evaluated against the CURRENT month**, never the bundle the request happened to build —
  `evaluateActiveGoals` builds its own. Called unconditionally after a chat turn (pass freshly extracted items as
  `pendingItems` to stay within ONE transaction) and daily from the cron's phase 7.
- **`updatedAt` marks the last CONTENT change** (text, category, structured goal, status), which is why
  `mergeMemoryItem` restores it when a patch only stamps an evaluation. The durable "Ignora" compares against it: bump
  it on every re-evaluation and every ignore expires on the next cron run.
- **The caller owns `structuredGoal`**: a goal patch carrying none clears it. The PATCH route restructures on creation,
  on a text edit, or when the goal has none — never on a status-only change — and on failure leaves the goal
  unstructured rather than keeping a structure that contradicts the new text.

### Goal-Based Investing in the bundle (`goalMath.ts` + `lib/server/goalData.ts`, prompt section, `GoalProposalCard`)
- **`bundle.goals` is REQUIRED and nullable**: `null` means the feature is off or the user has no document, and the
  prompt says so in words. Absent ≠ off ≠ empty — a model cannot tell them apart, and the data rules then make it answer
  "N/D" about a feature the user simply does not use. *Enabled but no goals* gets its own sentence.
- **`targetAllocationSource` exists because the app can stop using the manual targets.** With
  `goalDrivenAllocationEnabled` on, Allocazione overrides them with `deriveTargetAllocationFromGoals`; quoting the
  Settings ones would be right numbers about the wrong thing. `buildGoalFields` derives goals, targets and source in ONE
  pass, falling back to the manual targets when the derivation yields null, mirroring the page.
- **A quota reaches the model only as euro** (2026-10-17): a quota is a percent of the asset or a number of its units
  (`GoalAssetAssignment`, doc/guide/fire.md), and the bundle carries each goal's `currentValue` through
  `calculateGoalProgress`, which converts both forms (`assignmentFraction`); the prompt's goals block says a quota is
  «in percentuale o in quote … già convertita in euro qui» and the ```goal-proposal schema carries NO assignment at all —
  the model never sees a field the type does not have, and a proposal creates a goal, never a quota.
- **Carry the trajectory numbers, don't make the model compute them**: `requiredMonthlyContribution` and
  `projectedValueAtDeadline` ship with `assumedAnnualReturn` and are labelled **projections** — a required pace without
  its return assumption cannot be audited, and a model without them multiplies contribution × months, ignoring
  compounding. Present only for goals with BOTH a target and a deadline still ahead; absent otherwise, never zero. A deadline gone by travels as `deadlinePassed`. Every goal with a target not yet reached carries `projectedArrival`, the month and the months late the page prints (`buildMilestones`; 2026-12-24: without it the model divided the gap by the instalment, no return counted).
- **THE PROPOSAL PROTOCOL: the AI never writes.** (The one exception, outside the Assistente: the month's note, written
  unasked into its own labelled store, doc/guide/nota-ai.md.) It emits ONE fenced ```goal-proposal block of pure JSON; the write
  happens only on the user's Conferma, through `POST /api/goals` — or, since 2026-10-20, `PATCH /api/goals` when the
  block carries `goalId` (the id the OBIETTIVI block prints): the card reads «Modifica di un obiettivo», every row
  before → after, and the route rewrites that goal in place (`updateInvestmentGoal`, transactional, colour and creation
  date kept, the optional fields REPLACED — a proposal that drops the deadline removes it; 404 when the goal is gone).
  The STRUMENTI block leaves out every asset at quantity 0 but a loan and an instrument created empty for a plan and
  never traded (`Asset.createdEmpty`, no ledger row), printed «0 quote, mai comprato» (`neverBought`,
  `lib/utils/assistantPortfolioContext.ts`; what that row means is one constant sentence of the system prompt; a
  position sold to 0 has no flag and stays out; 2026-11-12).
  `assignments` names instruments by their EXACT name from the STRUMENTI block with a percent of each; the CARD resolves
  the names to asset ids (`findAssetByName`, lib/utils/allocationAdviceApply.ts — the held instruments first, so one at
  quantity 0 with the same name or ticker never wins, 2026-11-12: the exact name, the printed «name
  (TICKER)» form, or the ticker alone with or without its exchange — the owner's run of 2026-10-20 had the model write
  «… (ABCD)» for «ABCD.MI»; the `displayTicker` alias counts as a ticker, because the block prints it in its place —
  on 2026-10-23 ETCs ticked «ISIN.SG» reached the model by their alias and their quotas were lost) and the route takes `{ assetId, percentage }` through `goalWriteAssignmentsSchema`,
  refusing a sum past 100% on one asset. On an update present quotas replace the goal's, absent ones leave them, and
  **one unmatched name keeps EVERY quota of today** (`keepQuotas`: the card sends no `assignments` and its eyebrow
  says so) — the first version wrote the resolved list, which was empty, and wiped a goal's quota of an ETF on the
  mirror. On a creation an unmatched name is shown in amber and left out. `lib/utils/goalProposal.ts` owns the ONE zod schema
  for both the block and the route body (client-safe, since the card validates before rendering). In zod 4 use
  **`z.partialRecord`** for `recommendedAllocation` — `z.record` with an enum key demands every key.
- **Intercept the block on `pre`, not on `code`** (a card inside `<pre>` is invalid nesting), and a malformed payload
  MUST fall through to a normal code block — the user still sees what the model wrote. A goal block the model put
  inside a quote or behind a list marker is still a card, keyed AFTER the top-level ones (`listNestedFencedBlocks`,
  2026-11-11: the keys derived from the message had turned it into code; an expense block there stays code — its
  prompt asks for lines of its own). `GoalProposalCard` reads owner,
  demo mode and query client itself because `MARKDOWN_COMPONENTS` has to stay module-level.

## Assistente — a verdict over tiles (`components/assistant/AssistantPageClient.tsx`, `components/assistant/tiles/*`, `lib/utils/assistantNarrative.ts`)
- **The verdict is the context, and the page computes nothing**: `buildAssistantPeriodVerdict(bundle, today)` reads the period
  bundle the prompt receives (`selector`, `netWorth`, `cashflow`, `dataQuality`) and `buildNoContextVerdict(toNoContextVerdictInput(overview,
  month, yearWords))` reads the Panoramica payload for a free question with no period — `buildOverviewVerdict` verbatim, never a second
  phrasing. `today` is a PARAMETER (`getItalyMonthYear` once per mount).
- **Tense follows the period, and the bundle has no market attribution**: a closed month «è andato bene / in calo», a closed year
  «è stato un anno in crescita», the running year and YTD «finora va bene», the history «è cresciuto»; growth with spending over
  income is a warning («è cresciuto, ma le spese hanno superato le entrate»). `allocationChanges` are purchases + prices, so the
  verdict NEVER says «il mercato ha pesato» here, and the old context card's sign-coloured class rows are gone. `netWorth.end ===
  null` (a month without its snapshot; the running month is `isPartialMonth`) → «Di luglio conosco solo il cashflow.» /
  «Agosto è ancora in corso.» with the cashflow figures; no snapshot AND no cashflow → «Nessun dato per …».
- **The savings rate is `netCashFlow / (totalIncome + totalDividends)`** (`resolveSavingsRate` = `meaningfulSavingsRate`),
  null without inflows and below the savings floor (2026-11-12); the Cashflow tile's reading is the Panoramica's
  `describeCashflow` on the period's `readSavings` (no month-over-month delta: the bundle carries one period). **The
  words read the reading, not the number**: `savingsClause`, `cashflowOnlyClause`, `resolveTone` and
  `describeAssistantCashflow` take `periodSavings(cashflow)` and treat a `deficit` as a negative rate — had they kept
  branching on `null` (the spec's assumption that the swap «changes nothing printed»), 3 € in and 500 € out would have
  read «Nessuna entrata registrata» with a positive tone. Pinned by `__tests__/assistantNarrative.test.ts` («is null
  below the savings floor, while the words still say…»). Both savings sentences take the article from the figure as
  printed («l'81%», The Comma Rule, 2026-11-14).
- **Every count on the page is a sentence from the pure layer**: the header's description (`describeAssistantHeader`), the
  Conversazione reading (`describeConversation` — `EMPTY_CHAT_QUESTION` while empty, then «2 messaggi; la risposta usa i numeri di
  luglio 2026 e una ricerca web» with `formatPeriodInSentence`), «Cosa sa di te» (`describeMemory`), the sheet's Obiettivi and
  Fatti (`describeGoalsTile`, `describeFactsTile`), a goal's state (`describeGoalProgress`: «Raggiunto» · «14.300 € / 20.000 €» ·
  «Non tracciato», the percent kind with the comma — the memory rows' `toFixed` retired with it).
- **Rows, not chips, inside a tile**: `AssistantPromptRows` renders the four suggestions of an empty chat
  (`buildEmptyChatSuggestions`, `lib/utils/assistantChatNarrative.ts`: from what the account holds — no payload yet,
  nothing, assets only, a cashflow —, the first bold; `?mode=registra` puts the three register rows first;
  `?revisione=budget` sends the yearly review once; the empty chat's invite card above the suggestions
  (doc/guide/revisione-budget.md § Gli inviti); four
  `Skeleton` rows while the Panoramica payload loads) and the follow-ups; a row is `min-h-11` below `desktop:`. A
  suggestion only WRITES the composer (a register row is a sentence to finish), the caret at the end, and sends
  nothing; a follow-up is the model's next question (§ The answer's tail, 2026-11-25) or one of Registra's starters
  (`REGISTER_STARTER_FOLLOW_UPS`) and acts by its `action`: absent, a Registra starter prefills the composer; `send`
  submits, with no route (the router reads it again); `focus-composer` empties and focuses the composer («Registra
  un'altra», first after a written card, 2026-11).
- **The page as a chat (2026-11-12)**: no period axis, no mode to enter. Every send is `mode: 'auto'`
  (`useAssistantStreaming`); the stream's `route` event sets the turn's `mode` and the answer's `routeReading`, and
  the page is shown in the LAST answer's mode (`displayMode`: verdict, companion scene, register reads). The
  placeholders are born with the last answer's mode, so a turn never slides to a free question while the router
  reads. Under a complete answer with a reading the line «Ho letto: … · cambia» (`describeReadingLine`; «Hai scelto»
  for an override, «Non ne sono sicuro: l'ho letta come …» for a fallback, « · con ricerca web» from `webSearchUsed`;
  a review reads «Ho letto: revisione dei budget del 2025», and its «cambia» opens on «Domanda» with no period);
  «cambia» on the last answer only, at rest, outside the demo, opens `AssistantRouteChooser` (the focus on the chosen reading; Esc and «Annulla» bring it back to «cambia» through the
  page's `changeOpenerRef`, Safari's click included) and «Rileggi» re-sends the
  last prompt as a new turn with the chosen route (no `routeCarried`), the focus on «Interrompi risposta». A question
  card's answer and «Rigenera» carry the reading (`routeCarried: true`). The open thread is `?thread=<id>`, written
  with `history.replaceState` at a new thread's `meta` and removed by «Nuova conversazione», which brings `<main>` to the top TWICE — before the state change and in the
  next frame: while the old thread leaves, the browser can re-anchor the scroll a few pixels down (E11 of
  `e2e/assistant.chat.spec.ts` red one run in three without the second, 2026-11-27). Testing the page
  (`__tests__/assistantCompanionScene.test.tsx`): `AnimatePresence mode="wait"` keeps the exiting scene in the DOM, so
  a scene is proven by the verdict's text after the exit (400 ms), never by the companion alone; a question card's
  answer also PATCHes its message, so the stream calls are counted by URL.
- **Layout**: `PageContainer` (1920, its only width); the verdict alone above the grid (`RegistraContestoTile` in the companion after a registration);
  the grid is `desktop:grid-cols-[2fr_1fr] desktop:items-start`, the companion `desktop:sticky desktop:top-5 desktop:self-start`
  (sticky needs self-start, AGENTS.md § Tailwind Breakpoints) and it renders AFTER the composer on a phone; the composer stays
  `sticky bottom-0` inside the left column (no offset for the pill: the layout's `main` already pads for it, and a
  second one put the composer over the fourth suggestion at 390). Below `desktop:` an EMPTY chat does not pin it
  (`isEmptyState`, 2026-12-26): pinned, it covered a suggestion on a short screen or under the budget-review invite.
  A thread list or a memory that could not be read, with nothing on screen, is said as such by the header, the three
  modals and «Cosa sa di te» (`threadsFailed`, `memoryFailed`), never as empty; reopening from «⋯», or «Riprova»
  on the tile and on an unread conversation, reads again. A read paused offline is «still reading». The pill's strip bleeds `max-desktop:-mx-4
  max-desktop:px-4` (the page padding) and its tabs are 44px there. `TileGridSkeleton` with `cells={[]}` is the verdict's
  placeholder while a bundle loads.
- **A generated sub-tile's fill is the costume's** (2026-11-23): the question block and the two proposal cards paint
  `COSTUME_GENERATED_FILL_CLASS` — `bg-muted/40` in every theme but Egeo, where the fill is the card so the AI accent
  stays over 4,5:1 — and their boxes, the preferences' rows and the route chooser's are frames (doc/guide/temi.md § Il costume).
- **Messages are flat** (`AssistantStreamingResponse`): the user's in a `bg-muted/40` sub-tile, the assistant's full-width prose;
  the proposal cards (`GoalProposalCard`, `ExpenseProposalCard`, `TradeProposalCard` since 2026-11-30, the asset card, the
  question card, and since 2026-12-16 the sixth, the yearly budget review's `BudgetReviewAnswer`) are blocks with the AI accent (DESIGN.md → The
  AI-Accent Rule), never a card in the tile. The review's cards are the only ones that are not fenced blocks: they are drawn
  from the table on the message (`budgetReview`) IN PLACE of its Markdown, lazily, the Markdown as the fallback; their
  outcome key is `budget:N`, N the card's rank in the table, and a written one stores the `amount` it wrote
  (doc/guide/revisione-budget.md § La card); `MARKDOWN_COMPONENTS` stays module-level: the shared
  `MARKDOWN_PROSE_COMPONENTS` (`components/ui/markdown-prose.tsx`, 2026-11-25) plus the `pre` of the cards. The app has
  no typography plugin: a `prose` class styles nothing (until 2026-11-25 a list had no bullets and a heading the body's
  size), so every element the model writes takes its classes there; a heading keeps the body's colour. The
  streaming badge lives in the tile's aside (`role="status"`); the interruption notice is a muted row with «Rigenera».
- **Conversazioni, Memoria and Preferenze are `ResponsiveModal`s** (`AssistantModals.tsx`, 2026-09-18 — two right-side
  `Sheet`s until then; Preferenze since 2026-11-12, a header popover before): `md`, `lg` and `sm`, eyebrow «Assistente
  · …», the title the act («Riprendi una conversazione», «Come risponde l'Assistente») or the companion tile's own name
  («Cosa sa di te», opening on the SAME `describeMemory` sentence the tile shows), no footer. Each takes
  `returnFocusTo`: the control pressed, the «⋯» copy that opened its menu (a menu item is gone when the modal opens)
  or «Apri memoria», because the modal's code can land after the focus has moved. The thread rows are flat and divided, the active one `aria-current` on `bg-muted`; their delete is
  `useArmedDelete` with `THREAD_DELETE_CONSEQUENCE` printed in the row in place of the preview and ONE live region
  for the list. They stay overlays for the reason the sheets were: the companion column must never become a second
  nested-scroll box.
- **The memory modal is two sub-tiles + an «Archiviati» disclosure**: the Attivi/Completati/Archiviati tabs are gone; a pending «goal
  reached» suggestion shows on its goal's row (the durable «Ignora» is `ignoreSuggestion`, the same mutation the tile above the
  conversation uses — two surfaces of ONE suggestion); the item delete is `useArmedDelete` (two clicks, no timer).
  `AssistantMemoryPanel` lost its collapsible variant (only the sheet renders it).
- **The guide is `AssistantComeFunziona`**, a Collapsible below the grid with three tiles («Come ti leggo», the web, the
  memory); the header has two buttons (2026-11-12): «⋯» (`DropdownMenu` of Conversazioni with its count, Memoria with
  its count, Preferenze; a bottom sheet below 769px) and ONE primary, «Nuova conversazione»; the description says the
  counts in words. Playwright locates: the verdict by `region` «Verdetto sul contesto», the tiles by their eyebrow
  («Conversazione» with `exact: true` — «Conversazione con l'assistente» is the live region), the rows by `list`
  «Domande suggerite», «⋯» by `button` «Altre azioni dell'assistente», the line by its text («Ho letto: …») and «cambia»
  by `button` «Cambia come ho letto la domanda», the disclosure by `button` «Come funziona»; there is no `tablist`.

## The visual direction

The whole page follows DESIGN.md § 5 → «AI Surfaces», concept B «La scena» (chosen by the owner on 2026-11-06 among three
drawn concepts, archived in `git log -- doc/ai/reference/`): **The AI-Accent Rule** (the accent on the «Assistente» sub-eyebrow of a model's message, on
proposal and question cards, and on the hover of «Invia messaggio», «Rileggi», «Rigenera», «Rispondi» and the suggestion rows;
never on the verdict, the companion column, the thread list, the «Ho letto» line or the user's messages), **The Question-Card Rule** (the
cards inside a message, ONE «Rispondi» under the last) and the paragraph «The Assistente page» (the conversation stays
still, the companion column's content slides when the reading changes). The code follows it since 2026-11: the companion slides with `sceneVariants`, the cards enter with `cardEnterVariants`.

## Registra (2026-11)

«Ho fatto spesa per 103 euro» becomes a card; «Conferma» writes the row in the browser through the expense form's
services, once; a purchase or a sale of a security (2026-11-30) becomes a trade card that records it through the
ledger's route, creating the instrument when new; an account, a property with its mortgage, a pension fund or a
loan (2026-12-01) becomes an asset card that creates it as the asset form would. The mode is `register`, handled explicitly at every site of the WARNING in `types/assistant.ts`; its
protocol lives only in `buildRegisterPrompt`, never in `ASSISTANT_SYSTEM_CORE` (the emails read it); it never searches
the web. The rest — the four kinds of row, the trades, the assets, the questions, the card, the write, the outcome, its blind spots — in
doc/guide/assistente-registra.md.

## Composizione mobile

No composition, by design: the page's content is a conversation (DESIGN.md → The Conversation-Is-Content Rule), not a grid of tiles answering one question — below `desktop:` the conversation and its composer are the page and the companion tiles follow them in one column; nothing is closed, lifted or remembered (no `mobile-sections:` key). It is not one of the nineteen surfaces of `mobile:census`.

## Per-page blind spots

- **The modals are on demand** (2026-12-26): a modal (Conversazioni, Memoria, Preferenze, or the chooser of «cambia») whose code cannot be downloaded leaves its button silent (only the console says so, as on Patrimonio and Cashflow); a second press asks again.
- **Assistente**: the analysis modes have no Playwright spec; the Cashflow tile is absent for a period without cashflow rows; the savings rate is `netCashFlow / (income + dividends)`, through `meaningfulSavingsRate` (none below −100% or without income: the words then say the deficit, 2026-11-12); «Patrimonio oggi» prints the GROSS total (the verdict's figure), the old card printed the net; the Conversazione count includes the user's messages; a suggestion writes the composer and sends nothing, follow-up rows act by their `action` (Registra's starters prefill, «Registra un'altra» empties, the model's questions send); a «Continua con» row is read afresh, like any typed message: «e a settembre?» under an analysis of October may be read as a question on today's data — «cambia» corrects it; the thread rows and the memory rows both use `useArmedDelete` (the threads' 3 s auto-disarm went on 2026-09-18, with the sheet); a companion taller than the viewport is reachable only at the end of the scroll (sticky, by design); the «goal reached» tile and the sheet's row are two surfaces of ONE suggestion.
- **An answer saved before 2026-11-12 has no reading**: no «Ho letto» line and no «cambia» (a «cambia» needs the
  reading it changes); it keeps «Ricerca web usata», the tile's aside reads its mode's label, and its cards still follow
  its own `mode`.
- **The context preview reads the page's copy of the test-snapshot preference** (2026-10-05), not the stored one:
  the two differ only when the preference was changed from another device inside the memory query's five minutes. It
  is the toggle of test accounts, shown only where dummy snapshots exist.
- **The stream route reads the memory twice per message, on purpose** (read against the code on 2026-10-05):
  once before the answer, for the active items the prompt carries, and once in `extractAndSaveMemory`, after the
  stream has closed — possibly a minute later. The second read is what honours a `memoryEnabled` switched off while
  the answer was streaming, and what dedupes against an item added from the panel meanwhile; it runs in the
  background, off the reader's wait. Do not hand the first read down to it.
- **A card's outcome is saved on its message** (2026-11): a reload shows «Obiettivo creato» / «Registrata». The one window left: a PATCH that fails after a successful write (the toast of either card says so); a reload then shows the card idle. A thread refetch landing between the local record and the PATCH can also drop the outcome from the cache — the stream buffer still shows it for the session.
- **A thread past 100 messages shows its LAST 100** (since 2026-11-16, `getAssistantThreadDetail` reads `orderBy createdAt desc, limit 100` and reverses the page; its oldest 100 until then): the page, the history replayed to the model and the router's previous turn all read the thread's end, and nothing before it.
- **Memory is the account's**: the owner and a co-owner share the categorisation rules; two wordings of one subject («palestra», «la palestra») stay two rules.
- **An answer saved before the deploy of 2026-11-26 has no chips** (no `followUps` stored; the curated ones are gone). A tail that is not the last thing in the text is cut out and gives none; an answer cut by the token limit INSIDE its tail is saved up to the fence, without chips and without the truncation notice (one cut before it keeps the notice). The server-side fallback model may be the one that writes the tail: the same contract reads it.
- **The web sources are cited in the sentence, never listed under the answer** (a list is a later spec, if ever). The month's note is
  the one exception: a «Fonte: <dominio>» line under its market sentence (doc/guide/nota-ai.md).
