# Allocazione › Consulente

> **When to open this guide** — whoever touches `app/dashboard/allocation/consulente/*`,
> `components/allocation/consulente/*`, `lib/server/allocationAdvice/*`, `app/api/allocation-advice/*`,
> `lib/utils/allocationAdvice{Proposal,Draft,Apply,Narrative,Document,Interview,Bonds}.ts`, `lib/utils/questionSet.ts`,
> `components/ui/question-card.tsx`, `lib/hooks/useAllocationAdvice.ts`,
> `lib/services/allocationAdviceService.ts`, `types/allocationAdvice.ts`. In `AGENTS.md` the stub with the
> essentials stays; here is the full rule. Born on 2026-10-20 (owner's decision: «io sinceramente farei tutto
> adesso in questa sessione»). **The book** (how a finished report is read: its pages, pager, address, print sheet)
> has its own guide since 2026-11-30: doc/guide/consulente-libro.md; **the operating plan and «Applica»** since
> 2026-11-19: doc/guide/consulente-piano.md; **the instruments the user pins on the targets** since 2026-12-02:
> doc/guide/consulente-strumenti.md; **the supervisor, its correction and the chain after the review** since
> 2026-12-08: doc/guide/consulente-supervisore.md.

## Files

- **Page**: `app/dashboard/allocation/consulente/page.tsx` (the gate on the `NEXT_PUBLIC_ASSISTANT_AI_ENABLED` flag, as
  for the Assistente, and `configured` = the key read on the server), `components/allocation/consulente/ConsulenteClient.tsx`
  (the three views: path · run · report), `ConsulenteWizard.tsx` (the eight screens and the interview's scene; its card classes and `numberOrNull` from `components/ui/path-{card,fields}.tsx`),
  `ConsulenteInterviewScene.tsx` (the rounds' cards, the skeleton, the scene's footer; 2026-11-08),
  `useConsulenteInterview.ts` (one round per gesture, aborted by «Salta il colloquio»), `ConsulenteRun.tsx` (the
  run's screen and `StageRows`, which the report's running view shares), `ConsulenteReport.tsx` (the running view,
  the data, «Applica»'s writes; the book is `ConsulenteBook.tsx`, its page bodies `ConsulenteBookPages.tsx`, the turn
  `useSceneTurn.ts`), `ConsulenteInterviewTile.tsx` (`InterviewBody`), `ConsulenteRevisionTile.tsx`
  (`useRevisionDraft`, `RevisionBody`).
- **Primitives**: `components/ui/choice-list.tsx` (`ChoiceList`, every choice of the path and of the Compravendita),
  `components/ui/question-card.tsx` (`QuestionCard`: ONE question a model asks, shared with the Assistente's in-chat
  questions), `components/ui/path-rail.tsx` (`PathRail`: the path's eight ticks, the interview's three, the run's
  stages (five since 2026-11-19), the book's pages (buttons from `desktop:`)), `Tile`'s `generated`
  and the classes of `lib/constants/aiAccent.ts`, `sceneVariants` in `lib/utils/motionVariants.ts`.
- **Pure**: `lib/utils/questionSet.ts` (the one question schema — kinds, options, the reserved rows «Altro…» and
  «Preferisco non dire», the lenient parser, the describer of an answer, the prompt lines — shared with the
  Assistente), `allocationAdviceInterview.ts` (the interview's reducer, `canRequestRound`, the block sentence; it reaches zod
  through `questionSet`, so nothing the Allocazione page loads may import it — «1 tornata» / «N tornate» is
  `describeRoundCount` in the narrative for that reason), `lib/utils/allocationAdviceProposal.ts` (the zod schemas of the answers, the proposal and the
  candidates; the fenced block; the interview round's wire and stored shapes, `parseInterviewRound`),
  `allocationAdviceBook.ts` (the book: the page table, the heading reader, the address; pure, imported only on the
  Consulente's route: by the book, and by `ConsulenteClient` for `bookPageUrl` — never by the Allocazione page), `allocationAdviceDraft.ts` (the path's reducer, the draft on localStorage with its `phase` and `interview`,
  `reopenStoredDraft`, the prefilled answers), `allocationAdviceApply.ts` (the plans of «Applica»: targets, roles, goals; today's base; the loss
  scenarios), `allocationAdviceNarrative.ts` (every sentence), `allocationAdviceDocument.ts` (the document mapper
  for both SDKs), `lib/utils/sseReader.ts`, `lib/utils/cashflowBlock.ts` (the CASHFLOW 12 MESI block, shared with
  every mode of the Assistente and the emails' AI comments since 2026-11-07).
- **Server**: `lib/server/allocationAdvice/prompts.ts` (the builders of the strategy, the instruments, the revision and the review, the interview's and the IL COLLOQUIO
  block), `run.ts` (the orchestration, one request per stage — § The run — persisted at every stage;
  `runInterviewRound`, which persists nothing; the OBBLIGAZIONI block and the previous paths read beside the
  context, 2026-11-08, the PIANO DI ACCUMULO block too since 2026-11-12), `accumulationPlan.ts` (Admin, its read), `store.ts` (Admin, `allocationAdvice/{uid}` and the archive `allocationAdvice/{uid}/history`);
  `lib/utils/allocationAdviceBonds.ts` (pure: which holdings are the bond part, which cost a profile read, the block);
  `app/api/allocation-advice/run/route.ts` (SSE, `maxDuration = 300`, 60 model requests an hour per warm instance,
  every one counted), `applied/route.ts`.
- **Client**: `lib/services/allocationAdviceService.ts` (the read under the rules), `lib/hooks/useAllocationAdvice.ts`
  (`queryKeys.allocationAdvice.all`), `lib/services/assetService.ts → updateAssetAllocationRole` (the ONLY field
  «Applica» touches on an asset), `firestore.rules` (`read: canAccess`, `write: false`).
- **Models**: `lib/constants/aiModels.ts` → `ALLOCATION_ADVICE_STRATEGY_MODEL` (Opus 5.6: the interview, the
  strategy, the review, the operating plan) and `ALLOCATION_ADVICE_INSTRUMENTS_MODEL` (Sonnet 5.6).
- **Suites to run after a change here**: the header's way out `e2e/paths.back.{mobile,tablet}.spec.ts`, `questionSet`, `allocationAdviceInterview`, `allocationAdviceProposal`, `allocationAdviceBook`,
  `allocationAdviceDraft`, `allocationAdviceDocument`, `allocationAdviceBonds`, `allocationAdviceApply`, `allocationAdviceNarrative`,
  `allocationAdviceHandoff`, `targetInstruments`, `instrumentMatch`, `proposalExposure`,
  `allocationAdvicePrompts`, `allocationAdviceRun`, `allocationAdviceRoutes`, `cashflowBlock`,
  `assistantMonthContextService`, `motionVariants` and the Testing Library suites `choiceList`, `pathRail`, `tile`,
  `questionCard`, `consulenteInterviewTile`, `consulenteRevisionTile`, `consulenteBook`, `useSceneTurn`, `consulenteRun`, `useConsulenteRun`, `useConsulenteInterview`; for the bond block `instrumentProfileService`, `exposureYahooSource`, `assistantPortfolioContext` ·
  `reactCompilerCoverage` (a ternary inside a `||` in the Wizard was skipped on the first day) · **Browser**
  `e2e/allocation.consulente.spec.ts` (the eight screens), `allocation.consulente.interview.spec.ts` and
  `.interview.mobile.spec.ts` (the interview), `allocation.consulente.mobile.spec.ts` (390: the strip, 44px, the
  overflow, reduced motion), `allocation.consulente.report.spec.ts` (the book at 1440: the pages, the rail, the address, the accent, the
  revision's round, the print sheet), `allocation.consulente.book.mobile.spec.ts` (the book at 390: the slide, the
  scroll to the card, «Indice», the footer), both on the documents planted by `e2e/consulenteReport.ts`:
  `/api/allocation-advice/run` is always faked with `page.route` (`e2e/consulenteInterview.ts` scripts the rounds and
  records the bodies), no test spends.

## The path

- **One question per screen, «Indietro» always** (owner, 2026-10-20). The eight screens are
  `ALLOCATION_ADVICE_STEPS` (`profilo · tolleranza · borsa · politica · obiettivi · ruoli · vincoli · riepilogo`);
  **a draft that comes back follows FIRE › Obiettivi** (`reconcileDraftGoals`, 2026-10-20: goals added since are
  appended as on a fresh start, deleted ones dropped, the ones the draft has keep what was typed, a goal typed as new
  stays — the owner's «Rifai» reopened the third run's answers, taken before the goal document existed, and saw
  «Nessun obiettivo registrato»; the «rispecchiano la realtà» checkbox is hidden with zero goals);
  the goals screen has sub-screens — one per existing or added goal, then «cosa manca» with
  «rispecchiano la realtà?» and the free text — and «Indietro» from the roles screen goes back to «cosa manca».
  The reducer is pure (`allocationAdviceDraftReducer`); `describeStepBlock` says why a screen does not advance
  (age and horizon missing, a new goal without a name).
- **The path is a scene** (2026-11-07): `PathRail` draws the eight steps — a strip above the card below
  `desktop:`, a 160px column at 1440 with each step's name in 11px (a `sr-only` name on the strip), one
  `aria-current="step"`, ticks that are not buttons; the strip is 24px tall in both modes, so the card stays put when
  the run replaces the path (2026-11-07). The headline and the body slide 24px in the direction of travel
  (`sceneVariants`: 0.25 s in, 0.18 s out; a 0.15 s fade under reduced motion) inside
  `AnimatePresence mode="wait" initial={false}`; the eyebrow and the footer stay; after a change the headline takes
  the focus, unless the reader already moved it, and on a mount nothing moves. The direction is state set with the
  dispatch, never a ref (the React Compiler would skip the Wizard). Every choice is a `ChoiceList` row.
- **The draft lives on THIS browser** (`allocation-advice-draft:{uid}`, `readStoredDraft`/`writeStoredDraft`,
  `try/catch` on every access): a finished run deletes it; a previous document prefills the answers.
- **The loss scenarios are euros on today's base** (`lossScenarios(currentAllocationOnBase(assets).baseTotal)`):
  the same partition as the Allocazione page (tradable + non-tradable, net of debts), never the whole
  net worth.
- **The prefilled answers** (`initialAnswers`): the age from the settings, the goals from FIRE › Obiettivi, the
  roles of the home / pension funds / illiquid assets from the role the assets carry today (`resolveAllocationRoleWithin`),
  the exchange `DEFAULT_EXCHANGE`.
- **The summary is a list of rows, each a link to its screen** (`goto`); its primary is «Avvia il colloquio» («Torna
  al colloquio» once a round exists, with «Ricomincia il colloquio»), its secondary «Salta il colloquio e avvia la
  ricerca»; both are disabled without the key («Servizio AI non configurato»); «Avvia il colloquio» glows on hover and focus
  only (`AI_CONTROL_ACCENT_CLASS`, DESIGN.md → The AI-Accent Rule: it asks the model), «Torna al colloquio» and the skip never (2026-11-06).
- **The interview** (2026-11-08, PR #509): after the summary, a scene of its own in the same card
  (`ConsulenteInterviewScene`; «Passo N di 8» untouched, the eyebrow «Colloquio · tornata N di 3» its only
  `TILE_EYEBROW_CLASS`), where the Consulente reads answers and data and asks 0–4 pointed questions, up to three
  rounds: `canRequestRound` is false once three rounds stand, when the last is `satisfied`, when it asked nothing
  or when the user skipped; «Continua» asks the next round with every previous round and its answers, otherwise the
  primary reads «Avvia la ricerca». A received round enters the draft AT ONCE with `answers: []` and every answer is
  written into that last round in place (`interviewReducer`), so `writeStoredDraft` persists it and a reload shows
  the round without a request (`phase: 'interview'` kept only with a valid round, `readStoredDraft`); the Wizard
  opens through `reopenStoredDraft`, which drops a stored interview older than the last document's `updatedAt`
  («Rifai il percorso» never prefills rounds a run already used). «Salta il colloquio» commits the rounds as they
  stand — an unanswered question has no entry, the prompt prints «non risposta» — and starts the strategy with
  `skipped: true`; while a round is asked the scene shows the previous note over a skeleton of two cards
  (`aria-busy`, «Indietro» and the primary held) and the skip aborts the fetch (`AbortController`; the slot is
  spent, the late event ignored). The rail's three ticks light one round at a time (`PathRail.interview.reached`,
  the round number, 1-based). Every `QuestionCard` carries «Altro…» (forced by the parser, 2026-11-01) and
  «Preferisco non dire» last, both exclusive rows in a multiple question (2026-11-01), and no button: the footer owns
  the one primary of a round (2026-11-01).

## The run

- **The requests of a path, in order** (2026-12-08): `diagnosis → strategy → explanation → instruments → instruments2 → review` —
  the HEAD, which moves the document and whose failure is the path's — then `supervisor → supervisor2 → [remedies → correction →
  recheck] → plan`, the TAIL on the finished report, each on a status of its own and never failing the run
  (doc/guide/consulente-supervisore.md; the plan, 2026-11-19: doc/guide/consulente-piano.md). A request is named
  after the row it lights.
- **The strategy is three calls** (owner, 2026-12-08: in production the one call that read the situation AND wrote
  the proposal stopped on `max_tokens` — 32 000 — after four minutes; split in two on the same day, the half that
  decided the numbers AND wrote their text stopped again, on the mirror, at 288 s: an answer that DECIDES and WRITES
  does not fit a request, so the two are apart). `diagnosis` («Leggo la situazione», `buildDiagnosisPrompt`): the
  reading in PROSE — horizons, outflows on their dates, constraints, what holds of today's plan — saved as
  `document.diagnosis`. `strategy` («Propongo la strategia», `buildProposalPrompt`, `NUMBERS_CONTRACT`): the
  NUMBERS alone, one structured object `{proposal}` (`ALLOCATION_NUMBERS_FORMAT`, `parseAllocationNumbers`), each
  `rationale` a sentence or two, with the diagnosis in front; saved as `document.strategy` with `markdown: ''` and
  the mark `textPending`. `explanation` («Scrivo la proposta», `buildExplanationPrompt`, `EXPLANATION_CONTRACT`):
  the text in prose on those numbers, which it copies and never changes — a number it finds wrong it says under
  «Rischi e revisione», for the review to correct; it fills `strategy.markdown`, clears the mark and keeps its own
  `strategy.textUsage`. The rules of the proposal (`PROPOSAL_RULES`) are read by both: where one says «di' nel
  testo», the numbers' request decides and notes it in a `rationale`, the text's request says it. Each has its
  own request, its own token ceiling (32 000) and its own 300 s, and is saved when it ends: «Riprova» restarts from
  the one that failed (`resumeStageOf`: a strategy still `textPending` resumes at `explanation`), and the search
  and the review refuse a strategy without its text. The context is built ONCE, at the diagnosis,
  and saved in `allocationAdvice/{uid}/work/context` with the path's `createdAt` (Admin only;
  `saveAdviceContextAdmin`, `readPathContext` — another path's context is never read): the proposal, the
  supervisor and its correction read the bytes the diagnosis read. **No prompt cache between the three**
  (owner, 2026-12-08): the diagnosis answers in prose and the numbers with a structured format, and a changed
  `output_config.format` invalidates the cache — a breakpoint would only add the write's premium. The effort is
  NOT lowered to make a call fit (owner, 2026-12-08: «puntiamo alla massima qualità», one path a year): a stage
  too long for its request is split. **Opus's fast mode is a lever nobody pulled**, and since
  2026-12-22 not one here: the Claude API serves it on Opus 5.5 and not on 5.6 (docs read that day). Nor is a task budget
  (`output_config.task_budget`): it would make a stage fit by trimming it.
- **The search is two requests** (owner, 2026-12-08): `instruments` and `instruments2`, half of the sub-targets
  each (`instrumentSleeveHalves`), 30 web searches each (`ALLOCATION_ADVICE_WEB_SEARCH_MAX_USES`; at 20 in one
  request a real run had ended its searches before reaching every instrument). The first half is saved with its
  mark (`instruments.halvesDone`), the second merges into it; a proposal with one sleeve is searched once and the
  second request calls no model. The list of sub-targets the search reads carries each row's «perché»
  (`sleeveLines`: the sub-target's rationale, the class's where there is none) — the horizon, the inflation
  protection, the year a bond must end in are read THERE, the search never sees the proposal's text.
- **A request can arrive twice, and a path can be replaced under a stage** (2026-12-08, the second adversarial
  review): the server keeps working after its reader left (a dropped stream, a reload), so «Riprova» may reach a
  stage that is still going or already landed. Four rules, all in `run.ts` and `allocationAdviceDocument.ts`:
  **every write of a path names its path** — `patchAllocationAdviceAdmin(…, { pathCreatedAt, onlyIf })` runs in a
  transaction and writes nothing on a document with another `createdAt` (`patchPath`, `writeHead`: a head stage
  whose path was replaced stops on `PATH_REPLACED`, not retryable; «Applica» answers 409); **a head request on a
  stage that already landed calls no model and WRITES NOTHING** (`reenterLanded`: the diagnosis, the numbers, the
  text, the search, the review — it only tells its reader the stage went by. «Entering» it, as the first version
  did, moved the document BACK to that stage: a second chain on the same path walking the landed stages hid the
  stage really going from the busy check, which then let it be paid twice — the third review, 2026-12-08. On a
  path that already has its REPORT a head request moves nothing either: a stale tab resuming a stage would put the
  finished report back to `running`); **a head stage busy in another request is refused** (`headStageBusy`: `running`
  on that stage, heard of less than 300 s ago → `STAGE_BUSY`, retryable); **the first request sent again with the
  same answers and interview continues the path** instead of archiving it and opening another
  (`isSamePathRequest`: no report yet, at most 24 h old, the two compared key by key) — which also keeps the
  plan in force read from the archive's first path (`priorPlanOf(previousPaths.paths[0] ?? stored)`), never from
  a document the same request had just replaced.
- **A revision the platform cut is read back as its report** (`settleCutRevision`, 2026-12-08): `running` over a
  finished report and silent past what a request can last is `ready` — or `applied`, when «Applica» came after
  that report — on the page (`ConsulenteReport`) and, at the next request, on the store. Before, the report
  stayed behind «in corso» for a day with «Ricomincia il percorso» the one way out.
- **The model calls in series, persisted at every stage** (`runAllocationAdvice`; on the mirror of 2026-10-20,
  when the path was three calls: 7,1 minutes in all — strategy 2,6, instruments 2,7, review 1,7 — and a report of ~11 000 characters; the measures of 2026-12-08 are in § The measures below): the context is the YTD bundle
  of the Assistente (`buildAssistantYtdContext` + `formatBundleForPrompt`, portfolio block included) and the
  CASHFLOW 12 MESI block, read beside it before the strategy stage (2026-11), and the PIANO DI ACCUMULO block (below); the strategy
  on Opus 5.6 (effort `medium`, `max_tokens` 32 000, no tool); the instruments on Sonnet 5.6 (effort `high`) with
  `web_search_20260209` (`max_uses` 30 per request, `ALLOCATION_ADVICE_WEB_SEARCH_MAX_USES`); the review on Opus 5.6. Every call's
  `usage` (tokens in and out, web searches, seconds) is saved on the object its stage writes (`AllocationAdviceUsage`,
  2026-12-08): the measures read it, no page shows it. Each call is a stream read to the
  end by the SDK's accumulator (`beta.messages.stream(...).finalMessage()`): `stop_reason` and the model that
  answered come from the final message (after a mid-stream fallback, the one that finished) — `max_tokens` and
  `refusal` are FAILED stages told in the product's words (`AllocationAdviceStageError`, `retryable`), never a
  half-written proposal read as a whole one. A turn the web search pauses (`pause_turn`, the ceiling of the loop
  on the server side) is resumed by sending the paused response back as an assistant message, up to
  `ALLOCATION_ADVICE_MAX_CONTINUATIONS` times, with the texts joined (2026-10-23; before, the pause failed the stage).
- **The run says how long a stage usually takes** (2026-11-07): each row of `StageRows` prints
  `STAGE_COPY[stage].detail` and «di solito ~N min» (`STAGE_TYPICAL_MINUTES`, from § The measures, the path on the 5.6 models: 1 for every
  stage but the second half of the search, 2, and each half of the supervisor's reading, 3; nothing for the context); the active row adds the
  elapsed time («m:ss», `aria-hidden`, from `stageStartedAt`, stamped by `useConsulenteRun` at every `stage` event)
  and the accent on its frame; a failed run marks the stages before `resumeFrom` done and that one failed
  (`runStageStates`). `PathRail` in run mode fills one segment per stage when it becomes active: stage status, never
  a percentage; its wrapper is a plain div (the list is `aria-hidden`): the «Dove sei» landmark is the path's alone
  (2026-11-07).
- **The OBBLIGAZIONI block** (owner, 2026-11-08, after the interview's phase F on the mirror: «se uno ha ETF obbligazionari analizzare
  anche le loro duration … per proporre un altro ETF che copra una duration diversa»): `lib/utils/allocationAdviceBonds.ts`
  (pure) over the holdings of the YTD bundle — the single bonds by TYPE (`bond`, with `maturityIso` from
  `bondDetails.maturityDate` and the coupon the DIVIDENDI facts know), the funds by CLASS (`bonds`, never an account or
  a loan) by value and role, «--- OBBLIGAZIONI: SCADENZE ---». The block closes the data of the interview and
  the strategy (`buildConsulenteContext`) and the holdings of the instrument search; a single without a date reads
  «scadenza non registrata». A single not yet expired with entitled units carries its final premium (2026-12-04: rate, units,
  gross amount for a EUR bond; lost on units sold before, not owed on a new purchase; under the singles, once, the note
  that the saved ISIN is the quoted code and no reason to doubt it — doc/guide/consulente-strumenti.md), and the strategy contract asks to
  name it before reducing that bond (doc/guide/cashflow-dividendi.md). **No duration in the block, and no Yahoo read** (owner, 2026-11-20, on the mirror
  tour of the one-click «Applica»): Yahoo's `topHoldings.bondHoldings` proved wrong on real ETFs — an inflation-linked fund at
  1,08 years of duration against about 7 verified by the search, a 1-3 year fund at 9,8 years of average maturity —
  and the strategy had written its reasoning on the wrong figure. The funds' line says the second agent verifies it
  (`BOND_FUNDS_LINE`); the strategy and the interview contracts forbid a duration in figures; the instruments
  contract makes the second agent verify a bond ETF's duration with the web search, the held ones too, and write it
  in the candidate's `duration` (years, 0–40, `instrumentCandidateSchema`; the report prints « · duration 2,4
  anni»). `InstrumentFundProfile.bond` is still written by `yahooSource.ts` into the Esposizione's cache, read by
  nobody. The strategy contract makes every bond sub-target say which horizon and which goal it covers (and which
  horizon stays uncovered), the interview contract asks what the bond part is for and whether singles or ETFs when
  the block has rows or the class will weigh. **A goal with a date and an amount wants a government bond held to
  maturity** (owner, 2026-11-20): the interview offers a single bond expiring near that date among the options, with
  why (the sum at maturity is known, an ETF's price on that date is not); the strategy proposes a BTP — a BTP€i when
  the sum must keep up with inflation — expiring by the goal's year, in a sub-target that names the goal and the year,
  an ETF in its place only when the user chose ETFs for that goal, saying what it loses; the instrument search lists
  government bonds expiring by that year, never after, the nearest first, the date in the candidate's `note`. A
  revision («Chiedi una modifica») reruns only the review on the same candidates, with no search: a new bond needs a
  new path. Not a fixed screen of the path (the eight screens stay as drawn on 2026-11-06): a reading rule.
- **The previous paths** (owner, 2026-11-08: «tra un anno ha paura e lo rifa … il consulente nota nelle sue parole
  della paura o della fomo»): a new path's interview rounds and strategy read «--- I PERCORSI PRECEDENTI ---»
  (`formatPreviousPathsForPrompt`): the live document when it has a report — nothing has replaced it during the
  interview; at the strategy it is read before the new one — then the archive, the most recent first, at most
  `ALLOCATION_ADVICE_HISTORY_LIMIT` (6). Per path: its dates, the answers of then in two lines, the user's own
  words (what was missing, the notes, the goals' notes), the interview of then with its answers
  (`formatQuestionAnswersForPrompt`), the requests for changes, the proposal in one line and its NEW goals («Obiettivi nuovi proposti allora, creati da «Applica»» or «mai creati», 2026-11-20: the Consulente had read its own new goal as the user's novelty). The plan in force stays
  printed whole before it (IL PIANO IN VIGORE); the revision's round reads neither (its report is the context). The
  reading rule in both contracts: a change in tolerance, horizon, goals or constraints the data do not explain is a
  question (interview) or a sentence of «La situazione» (strategy); fear, haste or euphoria read in the words — of
  then or of today — are said with the sentence that shows them, never judged. A failed archive read never fails a
  path: the block says it and lists the live one alone.
- **The PIANO DI ACCUMULO block** (2026-11-12): `readAccumulationPlanForAdvice(userId, now)`
  (`lib/server/allocationAdvice/accumulationPlan.ts`, Admin SDK) + `formatAccumulationPlanForPrompt` (`prompts.ts`),
  printed after OBBLIGAZIONI in `userContent` of the interview and the strategy (through `buildConsulenteContext`), of
  the review and of the revision (`opts.accumulationPlan`); never the instruments' stage nor the Assistente (declared, 2026-11-12). Three states: not read (a
  failed read logs and never fails the run), no active plan (a draft or a completed one count as none), an active
  plan — month k of n («non ancora partito: parte a …» before its start), the instalment, what it buys as SHARES OF ITS
  MONEY (Σ of the lines not skipped by position, «Compra, in parti dei soldi del piano: X 60% (… €)»), the positions
  kept at their weight apart («Tiene al loro peso, senza comprarli»), the sales with their month and status (a swap adds «, e con il ricavato compra X nello stesso mese», 2026-11-20; a swap line is never counted among the buys). A plan
  that refills the reserve first names it: «fino a 2027-10 ricostituiscono solo la riserva (11 mesi senza acquisti),
  prima rata 800 € a 2027-11» (`OpenPlanForAdvice.firstBuy`; owner, 2026-11-20, on the mirror tour of the click: the
  Consulente had read «prima rata di 0 €» and the held positions' end weights as buys). Sections 5 and 6 of the contracts carry the path in words: what to accumulate or
  sell, the monthly instalment as an order of magnitude (no duration of the new path since 2026-12-08: the operating plan's, below; a running plan's months stay quotable), and with an active plan whether it goes
  toward the targets — never a table, never the plan's figures recomputed; the review names «Crea un piano di
  accumulo verso questa allocazione» (owner, 2026-11-12).
- **The ULTIMI 30 GIORNI block** (2026-11-30): `buildConsulenteContext` reads the daily archive's last 30
  Italian days as a fourth read of its `Promise.all` and prints `formatDailyBlockForPrompt` (`lib/utils/dailyBlock.ts`)
  between OBBLIGAZIONI and PIANO DI ACCUMULO, in `userContent` of the strategy and of every interview round (a
  revision's included); the revision proper (`runRevise`) and the instruments' stage get none. Fewer than 5 days read
  «troppo pochi»; a failed read is «non è stato letto», never the run's failure. No system prompt changes: the
  block describes itself in its header.
- **The CASHFLOW 12 MESI block** (2026-11): `lib/utils/cashflowBlock.ts` (pure; `buildCashflowBlock` +
  `formatCashflowBlockForPrompt`) over `fetchCashflowBlockInputs(userId, now)` (lib/services/assistantMonthContextService.ts),
  ONE expense query with no lower bound up to the Italian end of the month 12 ahead. The 12 full Italian months are
  the aggregates; the current month up to today stands apart, its rows after today declared as scheduled and not
  counted; the series covers the whole recorded history — from the first month holding a row (a transfer never
  opens it), never before `cashflowHistoryStartYear`, always the 12 full months, no cap (2026-11-07);
  the header names that floor when it cuts the series or leaves a row out, with the count of the rows left out
  («storico contato dal 2025-01, 2 righe precedenti escluse», 2026-11-07);
  the rows after the current month serve the commitments' next date only. Income is a signed sum, dividends and coupons (`dividendIncomeCategoryId`) out of the sources; the
  concentration reading is on the FIRST source's share (≥ 70% «una fonte dominante», the first two ≥ 80% «due fonti
  principali»), the HHI printed beside it. Spending by type and by category id (key by id, label by name), a loan's
  instalment counted whole. The medians (QUARTILE.INC) count from the first full month holding a row, never before
  `cashflowHistoryStartYear`, none under 3 months. The commitments are the recorded series and instalment plans (an amount's change read from the floor on, their
  number, total and next date over every row of the record, 2026-11-07), the
  loans the `debt` rows by `debtAssetId`, the transfers apart (those touching a property named). The accounts are
  `isCashAccount` (types/assets.ts) with the balance `calculateAssetValue` gives (injected as `assetValueOf`) and their
  default debit/credit roles. Every cut is stated in the text, every absence has its sentence («nessuna uscita
  registrata negli ultimi 12 mesi pieni», «nessuna fonte con entrate positive», «nessuna rata nei 12 mesi pieni»),
  a source at or below zero is listed with no share and out of the HHI, and one item left out reads in the singular
  («e altra 1 fonte»). The strategy prints the block after its data, under the note every surface carries
  (`formatCashflowBlockSection`, 2026-11-07). A failed read fails the context stage, retryable — never a strategy
  without the block. The contract sizes the goals' `monthlyContribution` on the block's median monthly
  savings and the cash reserve on its median spending and accounts (2026-11-01). Amounts print through
  `cachedFormatCurrencyEUR`: it-IT does not group four digits («1200 €», but «31.200 €») and puts U+00A0 before «€»
  — what the formatter prints, not a typo to «fix».
- **The structure is never read from the prose** (the Assistente's rule): strategy and review answer with
  a structured output, ONE object `{ markdown, proposal }` (`allocationAdviceAnswerSchema`, since 2026-10-23): the
  API guarantees the shape, not the sums and the limits (the SDK moves them into the schema's descriptions), and
  `parseAllocationAnswer` checks them. A strategy whose proposal does not hold fails the run; a review that does not
  hold keeps the strategy's proposal (`report.proposal`). The API writes an object's keys in the schema's order: a
  goal's allocation therefore travels as a list of pairs `{ assetClass, percentage }`, and
  `parseAllocationAnswer` puts it back into the saved object. With one object per key, after `trendFollowing` the
  model could no longer write `bonds` and the sum stayed under 100 (tour of 2026-10-23, twice on the same
  goal). A record does not compile: it becomes `additionalProperties`, which structured outputs want `false`.
  The research stays on ONE ```` ```instrument-candidates ```` block (`parseFencedBlock` takes the LAST one and
  validates it with zod), because web search answers with citations and structured outputs refuse them (400);
  without a block it leaves `candidates: null` and the report says so. Strategy and instruments reach the next
  agent with their block put back into the text (`withBlock`).
- **The schemas**: the proposal's classes are `ASSET_CLASS_SEQUENCE` (a key outside the enumeration is rejected);
  the percentages of the classes WITHOUT `fixedAmount` add up to 100 (±0,5); a class's sub-targets add up to 100 or
  are empty; a class appears once; a goal's `recommendedAllocation` adds up to 100; each `assetName`
  is the EXACT name from the STRUMENTI block (the model copies it; `findAssetByName` is case- and space-insensitive and also recognises the
  `displayTicker` alias, which the block prints in place of the ticker: without it, on 2026-10-23 «Applica» lost the quotas of two ETCs;
  a held instrument wins over one at quantity 0 with the same name or ticker, 2026-11-12). A row «0 quote, mai comprato» is an
  instrument created empty for an accumulation plan (`Asset.createdEmpty`, no ledger row): the strategy's «Vincoli» sentence says it
  is not held and weighs nothing, but a sub-target that matches it names it in `instrument` — one constant sentence of the system.
  What the user pinned on the targets reaches the interview, the strategy, the search, the review and the revision as one block, and
  a guard after the last two puts back a pinned sub-target they lost (2026-12-02, doc/guide/consulente-strumenti.md).
  The same guide holds money against exposure, where the reserve sits and the bonds' two jobs (2026-12-03).
- **The document** `allocationAdvice/{uid}` is ONE per account, rewritten whole at the start (`setAllocationAdviceAdmin`)
  and then updated per stage (`patchAllocationAdviceAdmin`: `update()`, so a field path replaces its object whole and a
  document that is gone is never recreated; `removeUndefinedDeep`; `keepUpdatedAt` for the tail's patches); the dates travel
  as Timestamp and come back as Date field by field (`mapAllocationAdviceData`, shared by the two SDKs). States:
  `draft · running · ready · failed · applied`; `stage` says where the run is or where it stopped. A `running`
  document on a stage silent for more than 330 s (`STAGE_CUT_AFTER_MS`, `isStageCut`: a request cannot outlive the
  function's 300 s, and every stage stamps `updatedAt` when it begins) was cut: the page says so and offers
  «Riprendi da qui» from the request the document lacks (`resumeStageOf`), never from scratch (2026-12-08; before,
  a 20-minute stale mark reopened the path and re-paid everything).
- **The archive** `allocationAdvice/{uid}/history/{createdAt ISO}` (owner, 2026-11-08, after the interview's phase F on the mirror): the
  document a new path replaces is copied there whole, BEFORE the new one is written, when it has a report
  (`archiveAllocationAdviceAdmin`; a path abandoned before its report leaves no trace; the same path archived twice
  overwrites itself). Admin only, both ways (`rules: read, write: false` on the subcollection; `mirror:remove`'s
  `recursiveDelete` takes it with the document). Nothing on a page reads it yet: the Consulente does — see the run.
- **Reset of one account** (`npm run consulente:reset -- <email>`, `scripts/consulenteReset.mts`, 2026-11-08): the
  owner's tool for «rifare il giro da zero» in production at the end of the AI series. Dry run by default (prints the
  target project, the uid, the document's status and dates, the applied summary, the archived paths); with `--yes` it
  writes a JSON backup under `~/Documents/Backup/net-worth-consulente/` and `recursiveDelete`s
  `allocationAdvice/{uid}` with its `history`, then re-reads to prove both are gone. It never touches what «Applica»
  wrote (targets, roles, goals), the shared profile cache or another account; `consulente:reset:emulator` is the same
  against the emulators (tried on the E2E account on 2026-11-08). The browser's draft is not on the server.
- **The run starts from the click, never from an effect** (`useConsulenteRun`, 2026-10-20): a first cut opened the stream
  in a `useEffect` with a guard on a ref, and React's StrictMode (dev) mounts the effect twice — the guard kept the
  FIRST closure, already cancelled by its cleanup, and every event was discarded: the page stayed on «Avvio il
  percorso» while the server finished the run. A request that spends minutes and money belongs to the gesture that
  asked for it; `inFlight` refuses a second start while one is running.
- **One request per stage, never the whole run** (owner, 2026-10-20, during the tour: «su Vercel Hobby le funzioni
  devono stare sotto il minuto, vero?»). Vercel Hobby stops a function at 300 s with Fluid compute (60 s without: it
  must be turned on in Vercel → Settings → Functions), and the third run on the mirror lasted 396 s in one request,
  with the strategy alone at 210 s. So `runAllocationAdviceStage` runs ONE stage (`AllocationAdviceRunStage`: `diagnosis`,
  which creates the document from the answers and includes the context · `strategy` · `instruments` · `instruments2` ·
  `review` · `supervisor` · `supervisor2` · `remedies` · `correction` · `recheck` · `plan`, which read the persisted document —
  `document` passed in memory by the whole run, read from the store by the route — plus `revise`) and the route
  (`maxDuration = 300`, body `{ userId, stage, answers?, request?, interview?, revision? }`, the rate limit counts
  EVERY model request — the interview rounds and each stage: 60 an hour per warm instance, owner 2026-12-08) streams
  `stage` → `done | error` for that stage. The client (`useConsulenteRun.start(answers, from, interview)`) chains the stages, reads
  each stream to its `done`, rereads the document after every stage; a failed or cut stage stays
  `resumeFrom` and «Riprova» (`retry`) restarts from there on the persisted document, never from scratch — a request
  that throws (a non-ok status, a stream the network drops) is remembered by the stage in flight too, never by the
  chain's start (2026-11-07: before, a drop during the instruments marked the strategy failed and «Riprova» re-paid it). The review
  rereads strategy and instruments with the blocks put back in place (`withBlock`): the document keeps the stripped
  markdown and the structure, not the raw text. `runAllocationAdvice` stays the whole chain in sequence — the head,
  then the tail as `nextTailStage` asks it — for whoever has no ceiling. An event enqueued after its reader left
  («Puoi lasciare la pagina») is dropped, never a stream error: the stage goes on and is saved (2026-12-08). A stage that still exceeds 300 s is a 504 with the document stopped on that stage: «Riprova» repeats it.
- **The answers enter through the same door that wrote them**: `allocationAdviceAnswersSchema` is the schema of the
  screens AND of the route (`parseOr400`); the interview through `interviewSchema` (`askedAt` coerced to a Date).
- **The interview asks the dated commitments first** (`INTERVIEW_CONTRACT`, 2026-12-08): a purchase, a sale, an
  instalment that starts or ends — what is missing among amount, date and source, and until when two of them
  coexist — before any preference. An INFLOW the plan relies on (the proceeds of a sale, an inheritance) is
  asked «how much AND by when» in the same question, with «Non lo so ancora» among the answers: the real
  interview of 2026-12-08 learned of a sale in its last round and asked what, never by when, and the report had
  to leave the date open — the months the supervisor then found uncovered.
- **The interview round** (2026-11-08): `stage: 'interview'` is a branch of the route that never enters
  `runAllocationAdviceStage` — `runInterviewRound` builds the strategy's context (the YTD bundle and the cashflow
  block, read once), calls the strategy's model and effort with 16 000 tokens, `interviewRoundSchema` as the
  structured output and no web search, and streams ONE terminal event, `interview` (the round with its model and
  clock) or `error`; it writes nothing to `allocationAdvice/{uid}`. The parser is lenient because the API keeps only
  types, required and `additionalProperties` of the schema: five questions keep four, a repeated id or a one-option
  question is refused and logged, the reserved option values dropped, a note over 600 characters cut. The strategy
  writes `interview` into the new document and prints it (the IL COLLOQUIO block, `formatInterviewForPrompt`) right
  after the answers, closed by «Tieni conto di queste risposte nella sezione «La situazione».»; the review prints the
  same block; a skip with zero rounds is the one sentence «L'utente ha saltato il colloquio.». `system` never changes.
  The route refuses a skipped interview, a fourth round and a revision round after one (400, no slot).

## The measures

**On the 5.6 models** (2026-12-22): one path on an INVENTED account, whose context is about half a real one's, so a real
path may take longer. Opus 5.6 at effort `medium`, Sonnet 5.6 and Fable 5.2 at `high`; the list prices are the 5.5 ones:

| Request | Model | Seconds | Tokens in / out | Cost |
|---|---|---|---|---|
| `diagnosis` | Opus 5.6 | 81 | 12,5k / 10,0k | 0,25 $ |
| `strategy` | Opus 5.6 | 58 | 23,6k / 7,1k | 0,24 $ |
| `explanation` | Opus 5.6 | 53 | 24,0k / 6,7k | 0,23 $ |
| `instruments` | Sonnet 5.6, 11 searches | 68 | 131,9k / 10,2k | 0,48 $ |
| `instruments2` | Sonnet 5.6, 12 searches | 115 | 244,9k / 16,8k | 0,78 $ |
| `review` | Opus 5.6 | 89 | 27,1k / 12,5k | 0,36 $ |
| `supervisor` | Fable 5.2 | 191 | 29,1k / 19,2k | 1,00 $ |
| `supervisor2` | Fable 5.2 | 173 | 31,1k / 17,1k | 0,93 $ |
| `remedies` | Opus 5.6 | 52 | 43,6k / 6,5k | 0,30 $ |
| `correction` | Opus 5.6 | 82 | 50,2k / 12,6k | 0,45 $ |
| `recheck` | Fable 5.2 | 52 | 31,8k / 5,2k | 0,46 $ |
| `plan` | Opus 5.6 | 36 | 23,2k / 4,1k | 0,17 $ |

- **The supervisor whole, in one request**, on the same report: 253 s, 28,6k / 25,2k, 1,24 $, four points. In two halves
  (owner, 2026-12-22) nine, two of the `medio` ones new: the longest request is 191 s of 300, for 0,69 $ more a path. The
  two halves were read on the report before its correction; `remedies`, `correction` and `recheck` follow the whole reading.
- **A path**: nine requests, about 14 minutes and 4,4 $; twelve with the correction, about 18 minutes and 5,7 $. An interview round 20 s.

**On the 5.5 models**, one real path on the mirror, 2026-12-08, the three-request strategy, Opus 5.5 at effort `medium`, the supervisor on
Fable 5.2 at `high`. Seconds, tokens in and out, the cost at the list price (Fable 5.2 8/40 $ per million tokens,
Opus 5.5 4/20, Sonnet 5.5 2/10, a web search 0,01 $):

| Request | Model | Seconds | Tokens in / out | Cost |
|---|---|---|---|---|
| `diagnosis` | Opus 5.5 | 117 | 28,9k / 13,3k | 0,38 $ |
| `strategy` | Opus 5.5 | 116 | 42,0k / 13,0k | 0,43 $ |
| `explanation` | Opus 5.5 | 125 | 45,7k / 14,3k | 0,47 $ |
| `instruments` | Sonnet 5.5, 10 searches | 90 | 294,8k / 11,8k | 0,81 $ |
| `instruments2` | Sonnet 5.5, 9 searches | 74 | 221,8k / 9,1k | 0,62 $ |
| `review` | Opus 5.5 | 128 | 42,3k / 17,3k | 0,51 $ |
| `supervisor` | Fable 5.2 | 179 | 53,8k / 17,3k | 1,12 $ |
| `remedies` | Opus 5.5 | 120 | 78,5k / 12,5k | 0,56 $ |
| `correction` | Opus 5.5 | 129 | 86,6k / 18,5k | 0,72 $ |
| `recheck` | Fable 5.2 | 79 | 59,1k / 7,8k | 0,78 $ |
| `plan` | Opus 5.5 | 106 | 35,5k / 11,3k | 0,37 $ |

(One path, every row. On the path measured the same day before the strategy became three requests the first reading took 164 s, the second 155 s for 1,05 $ — it added three points, this one one — and the plan 51 s.)

- **A path the supervisor does not correct**: eight requests, about 16 minutes of model time, about 4,7 $.
- **A path it corrects, with the second reading**: eleven requests, about 21 minutes, about 6,8 $.
- **Before** (the path of production, 2026-12-08): four requests, about 10 minutes, the strategy alone 4,4 — and cut
  at 32 000 tokens. No `usage` was saved then: about 2–2,5 $ by the same prices.
- **Every request ended inside its 300 s**: the longest was the supervisor's reading, 179 s; the ceiling
  of tokens out (32 000) is used for a little more than half (18,5k, the correction).
- **The interview is not in the table**: up to three requests of about half a minute each, before the path.
- The figures come from `usage` on each stage's object (`AllocationAdviceUsage`, with `textChars`): a new measure
  is read from the document of a real path, never estimated.

## The report

- **The report is read as a book** (owner, 2026-11-08): the pages, the reader of the sections, the pager, the
  address, the accent, the motion, the print sheet, the verdict and the pages' figures — doc/guide/consulente-libro.md
  (split from this guide on 2026-11-30, past 500 lines). What stays here is what the report does on the server and
  across runs: the plan in force, the revision, the review date, the prompts.
- **A new path reads the plan in force and the why** (owner, 2026-10-20: «quando rivedrò il report alla data
  indicata, quello nuovo tiene conto delle scelte e dei motivi fatti in passato?»): the `strategy` stage reads the
  previous document BEFORE replacing it (`priorPlanOf`, lib/utils/allocationAdviceDocument.ts: the markdown of the
  last report, its change requests, when it was applied, by when it asked to be reviewed and why) and
  `buildStrategyPrompt` appends it to the data as the block «IL PIANO IN VIGORE E IL PERCHÉ»
  (`formatPriorPlanForPrompt`); the strategy's contract, unchanged byte for byte, asks not to start over from zero
  and to add the section «Rispetto al piano precedente». The new document does not keep the old one: the previous
  report lives in the prompt, not in the document.
- **«Chiedi una modifica» relaunches ONLY the review** (owner, 2026-10-20, during the tour: «vorrei liberarmi degli
  ETF obbligazionari per i bond singoli… meglio dirlo all'inizio?»): a request born AFTER reading the report does not
  cost a «Rifai il percorso». The page before «Applica» (`useConsulenteRevision`, `REVISION_COPY`) sends the route
  `stage: 'revise'` with `request` (1–1000 characters; one round of questions about it first, «Salta le domande»
  available; the round and the revise each take a slot; the round stored as `revisionInterview`, printed by
  `buildRevisionPrompt` after the requests and shown under the last request — 2026-11-01); `runRevise` requires a
  finished report, re-enters `stage: 'review'`, calls Opus 5.6 with `buildRevisionPrompt` — strategy and instruments
  with the blocks put back, the previous report, ALL the requests in order (the last is the new one), the review's
  contract plus the section «La tua richiesta», ALWAYS written since 2026-12-03 (what changed, or why not) — and replaces
  `report` (revised proposal, or the previous one if the block is malformed), appends to `document.revisions`
  (`{ request, at }`, always an array from the mapper) and brings the state back to `ready` (a plan already applied
  is to be applied again). While it works the page shows the run's own rows, the review then the operating plan, with the clock
  (`RevisionProgress`); then it shows that section as the answer, «Il Consulente risponde» (`revisionReplyOf`; owner, 2026-12-03: the
  page read as stuck, then as if nothing had been done). The page lists the requests made; «Applica» is disabled while the review is running. A
  request worth knowing BEFORE (a constraint, a class to avoid) still goes in the «Vincoli» screen. The revision's
  round lives in the book's memory (`useRevisionDraft`): it survives a turn, not a reload: a round with no question sends the
  revision at once, «Salta le domande» while the round is asked aborts it and sends `{ rounds: [], skipped: true }`.
- **«Applica», its plans, the plan of accumulation it creates and the operating plan's row** moved to doc/guide/consulente-piano.md
  (2026-11-19), with the page «Il piano operativo».
- **The review date** (`reviewByIso`) lives in the document, not in the settings: the Allocazione page prints it in
  its header (`describeReviewBy` → `describeAllocazioneHeader.reviewBy`) only when the plan has been applied — no
  sixth place in the FIVE places.
- **The one figure of the tax law the agents volunteer is the app's** (real run of 2026-12-07 on the emulators: the
  strategy and the report wrote «deduzione fino a €5.164», the ceiling of before 2026). `CONSULENTE_CORE` carries the
  rule with both figures from `lib/utils/pensionDeduction.ts` (€5.300 from 2026, €5.164,57 through 2025), so every
  agent reads it; held by `allocationAdvicePrompts.test.ts`. It is the ORDINARY ceiling, and «non un'altra» binds only
  it (2026-12-08 review): the extra deduction of the first years (`getPensionExtraDeductionCap`, a worker of first
  employment from 2007 recovers in the next twenty years the ceiling left unused in the first five) is named but
  never quantified, because no block the agents read prints it. Three more limits of the same run, ruled on 2026-12-08
  (held by the same file, § «the limits of the real run of 2026-12-07»): **the search budget has an order** — with every
  sub-target pinned and held the instruments agent had spent its searches (`max_uses` 20) re-confirming the pinned
  ISINs and ran out before the 90/60 of the leveraged fund; `INSTRUMENTS_CONTRACT` now spends them first on what the
  app's data cannot know, held or pinned instruments included (the mix and leverage of a multi-class or leveraged
  fund, on the issuer's page, and a bond ETF's duration), then on what the user does not hold or did not pin, and
  last, for everything else, on the instruments the pins block marks «posseduto»: their name, ticker and ISIN are
  copied from the user's data when there, without a search, and a code the data do not carry is omitted (the pins
  block prints a code only when the user typed one, the holdings block name and ticker, never an ISIN; `isin` is
  optional in the candidates' schema), searched only if searches remain; a pin with a ticker is not searched for its
  LISTING only (the ticker fixes market and currency), its mix, leverage and duration still are; and the report
  (`REVIEW_CONTRACT`, section 3 and each sub-target's `"instrument"`) writes an ISIN only when the data or the search
  carry one, never from memory, and a sub-target with specific assets writes no `"instrument"`, as the strategy
  already asked; **a list is never announced with a count** («hai chiarito tre
  cose» over four bullets) — a line of `CONSULENTE_CORE`, so every agent reads it; **the duration is the operating
  plan's** — the report's «a target in circa 4-6 mesi» sat beside a plan of 12 months: sections 5 (strategy) and 6
  (review, and so the revision) carry `DURATION_IS_THE_PLANS` (no estimate of the months to the NEW targets nor of the
  accumulation's length toward them; the duration is on the page «Il piano operativo»; a plan already running keeps
  its months and instalments quotable, the PIANO DI ACCUMULO block's «mese k di n», which the same sections judge), keeping the instalment as an order of
  magnitude from CASHFLOW 12 MESI and accumulating-vs-selling; `PLAN_CONTRACT`'s `months` reads what the report says: with no duration
  in it (every report since 2026-12-08) the plan's months are never a `departures` line; a report stored before, which
  still estimates one, gets the difference named there — «Scrivi il piano operativo» runs on the stored report.
- **The prompts** (`lib/server/allocationAdvice/prompts.ts`): `system` identical for every user (role, rules on the
  data, answer contract, the block's schema), everything of the user's in `userContent` (`formatAnswersForPrompt`,
  the data block, the other agent's result). The user's answers WIN over the model's preference (a chosen role
  stays; the model may say why it would decide otherwise, in the text).

## The visual direction

The Consulente follows DESIGN.md § 5 → «AI Surfaces», concept B «La scena» (chosen by the owner on 2026-11-06 among three
drawn concepts, archived in `git log -- doc/ai/reference/`): **The Path-Scene Rule** (one stage, the rail that says where the path is and fills with the run's
stages, the slide forward and back, the first page's cascade), **The Question-Card Rule** (the interview's cards; the
scene's footer owns «Continua» and «Avvia la ricerca») and **The AI-Accent Rule** (the accent on what the model wrote
and, on hover and focus only, on «Avvia il colloquio», «Continua», «Avvia la ricerca», «Riprova», «Rivedi il report»).
The code follows it since the redesign of the path, the run and the report (2026-11-07, PR #507): § The path, § The run
and doc/guide/consulente-libro.md describe what renders; `app/globals.css` serves `oklch(0.56 0.2 305)` in `:root`,
`oklch(0.65 0.2 305)` in `.dark` and `--ai-glow` once. The interview's scene followed on 2026-11-08 (PR #509).

## Composizione mobile

No composition, by choice: like the Assistente (DESIGN.md → The Conversation-Is-Content Rule) the content is
a path — one column at 720px (900px at 1440, the rail's 160px column beside the card), one card per screen, buttons
at 44px below `desktop:`; no `VerdictStrip` — the rail's ticks above the card are not one: the page is still not a
composed page —, no closed rows, no `mobile-sections:` memory. The book is not a composed page either: one card,
one page at a time; «Indice» is the one `ResponsiveModal` of the route. It is not among the surfaces of `mobile:census` (the route is not in
`navigation.ts`: it is reached from Allocazione's «Consulente» button, on desktop in the header and below the tiles
on a phone, and from the row under the Assistente's conversation).

## Per-page blind spots
- **The daughters have their own lists**: doc/guide/consulente-libro.md, consulente-piano.md, consulente-strumenti.md § Per-page blind spots.
- **The agents stay tool-less** (2026-11-30): the Assistente's nine tools are not theirs; the ULTIMI 30 GIORNI block
  is their reading of the days, the snapshots in the bundle their reading of the months.
- **The strategy reads this year's rows twice** (2026-11): the YTD bundle and the cashflow block query them apart —
  accepted, the bundle stays the Assistente's, and the block is read once per strategy and once per interview round (`buildConsulenteContext`), never by the instruments or
  the review.
- **The strategy names no duration in figures, only a horizon** (2026-11-20): the OBBLIGAZIONI block carries none
  (Yahoo's proved wrong), so a bond sub-target's text says «orizzonte 1-3 anni» and the figure appears only on the
  candidates of «Gli strumenti», verified by the search. A strategy written before 2026-11-20 may still carry Yahoo's.
- **A path abandoned before its report is not in the archive** (2026-11-08): the previous paths are those with a
  report; «Riprova» after a failed strategy creates a new document with the same answers, and archiving the failed
  one would have listed the same words twice. The one exception the model sees: the live document without a report
  is listed as nothing, not as «fallito».
- **The report reaches neither the PDF nor the emails** (checked on 2026-11-08: no reader of `allocationAdvice` under
  `lib/server/`, `lib/services/` or `app/api/` other than the Consulente's own routes): it lives on its page alone, and
  it prints from the browser, every page but the two that act.
- **The review invite** (owner, 2026-10-20, after applying the first production plan: «nei giorni vicino alla data,
  un pulsante "revisione con il Consulente"»): `reviewDueState(document, todayIso)` (`lib/utils/adviceReviewDate.ts` since 2026-12-08, with `describeReviewBy` and `describeReviewInvite`: Allocazione and the plan's path load ONLY that module of the Consulente — from `allocationAdviceNarrative.ts`, which still hands the functions on to the Consulente's pages, they carried the whole file onto their routes; `__tests__/adviceReviewDate.test.ts` reads the two sources)
  says `later · soon · due` against the applied plan's `reviewByIso` — `soon` within `REVIEW_SOON_DAYS` (30), `due`
  on the day and after, `none` without an applied plan. On Allocazione the «Consulente» button becomes the primary
  «Rivedi con il Consulente» (`REVIEW_INVITE_LABEL`) linking to `/consulente?rivedi=1`, which the page reads on the
  server (`searchParams`) and hands to the client as `startFresh`: the screens open over the applied plan as «Rifai il
  percorso» would, and the new run starts from the plan in force. The report's applied verdict carries
  `describeReviewInvite` (tone `warning` once due). Before the date, «Rifai il percorso» on the last page anticipates it.
- **The run's state lives on the page, not in the wizard** (owner's first production run, 2026-10-20): the document
  becomes `running` at the first stage and the query rereads it after every stage, so a `showReport` that looked only
  at the document flipped the page to the report's «in corso» view after the strategy — spinners gone, «Ricomincia il
  percorso» offered mid-run (the chain kept going in the unmounted hook's closure and the report did arrive).
  `ConsulenteClient` owns `useConsulenteRun` and hands it to the wizard; `pageShowsReport` (lib/utils/
  allocationAdviceDocument.ts, with `isRunStale`) keeps the run's screen while the run is `running` or `failed`. One life per account
  (2026-12-19): after a switch and back the document, read again at the mount, says where the run is. Opened by `?rivedi=1`, the page hides the
  plan that was there and never a run born after the opening (`redoAtOfReviewLink`: the server's date against the browser's clock until a run starts here, then the document that
  run took the place of, so a browser minutes ahead does not hide its report; 2026-12-20). The link and `?pagina=` speak of the account the page was opened on:
  another one opens on its own report, and the switch takes both off the address. «Back» onto the page reads `rivedi` from the address too, not from the parameters it was first rendered with. The parameter leaves the address when the run starts. After a failed stage «Torna al riepilogo» shows the failed document, with
  «Riprendi», and not the summary.
- **The E2E spec opens over a finished report** (2026-10-20: two real runs on the E2E account at :3100 left a `ready`
  document in the emulators, and the full Playwright run went red twice on «Passo 1 di 8»): `openConsulente` waits for
  step 1, the book or «Ricomincia il percorso»: over the book it goes to `?rivedi=1` (since 2026-11-08 «Rifai il
  percorso» is on the book's last page), over a run still going it presses «Ricomincia il percorso». The emulators keep `allocationAdvice/test-user-1` between runs;
  a real run on that account is never cleaned by the suite. `allocation.consulente.report.spec.ts` plants its
  documents on that account and puts back the one it found, or deletes its own when there was none.
- **The path's ticks are not buttons**: the path is linear (`describeStepBlock` holds «Avanti»); the Summary's rows
  are the only jumps; the book's labels are, from `desktop:`.
- **The elapsed time is `aria-hidden`**, and the report's running view has none: the headline is the one live region,
  and a reload does not know when the stage began.
- **The exchange is a closed list, with «Altra…» opening a free field** (owner, 2026-10-20: the first version was an
  `Input` over a `datalist`, whose arrow looked like a dropdown and was not one): `ExchangeField` shows
  `EXCHANGE_OPTIONS` plus `EXCHANGE_OTHER`; «Altra…» is LOCAL state so the field stays open while the text is empty
  (`answers.exchange` is '' until typed, and step 3 does not pass), and a draft that comes back with an unlisted
  exchange reopens it (`isListedExchange`). The free text goes to the instrument agent as written.
- **The run costs money and takes minutes** (nine requests on a path with no correction, twelve with one —
  § The measures): «Puoi lasciare la
  pagina» is true — every stage is saved — but the closed SSE connection does not stop the server; whoever reopens
  sees the saved stage and the page rereads the document while it is `running`. A run cut by the platform stays
  `running` until the page reads its stage as cut (330 s of silence) and offers «Riprendi da qui»; a path whose
  stage LANDED while nobody was there to ask the next one says so after 20 s (`storedRunView` → `between`,
  `STAGE_HANDOVER_MS`: the chain is the client's, a closed page asks nothing) with the same button.
- **«Riprova» in the seconds after a platform cut may be told the stage is still going**: `headStageBusy` counts
  300 s from the stage's `updatedAt`, stamped a few seconds after the request began (the context is read first);
  the refusal is retryable and a second press passes.
- **«Ricomincia il percorso» stays while a stage goes**: the request it leaves behind finds another path on the
  document and writes nothing (`PATH_REPLACED`) — its call is paid all the same.
- **One run per account at a time**: there is one document; «Rifai il percorso» opens the path OVER the document
  (which stays until a new run replaces it with `set`).
- **«Applica» is not idempotent on the goals**: pressed twice it would create the new goals twice — which is why
  after `done` the button stays disabled and the `applied` document no longer shows it.
- **The demo has no Consulente**: it writes the settings, and the demo's settings are everyone's (`useDemoMode`).
- **The rules are inert until they are deployed** (`npx firebase deploy --only firestore:rules`; done by the owner on 2026-10-20, the Consulente tried in production; the `history` rule of 2026-11-08 deployed by the retirement session on the owner's call — a merge deploys nothing): before the deploy
  the page does not read the document (permission-denied → the read fails and the page says so).
- **The run's E2E specs fake the route**: one `page.route` handler per spec — `e2e/consulenteInterview.ts` scripts the
  interview's rounds and records the diagnosis and revise bodies (a diagnosis answers with an error so the chain stops, a revise completes; the supervisor's five stages write on the emulator what the route would), `allocation.consulente.spec.ts` scripts its stages, the retry, the supervisor's reading and the plan the fake writes
  (`doc/guide/e2e-playwright.md` § Browser-Driven E2E); no test spends, and the real run is made once per change on
  the mirror (2026-10-20 with the owner's key; the outcomes in that session's SESSION_NOTES and in the commit).
- **The interview writes nothing**: its rounds live in the draft until the strategy, and a cleared storage loses them.
- **A round abandoned** («Salta il colloquio» while it is asked, or leaving the page) **still costs its slot**; its
  late answer is ignored. So does the revision's round lost to a reload (§ The report).
- **Sixty requests an hour** (owner, 2026-12-08: every model request counts; twelve, counted on some stages only, until then): a path with three rounds and a correction is fifteen, a revision with its round three.
- **«Rifai il percorso» drops an interview the document on screen already used** (`reopenStoredDraft`): only rounds
  asked after that document's `updatedAt` survive.
- **What was decided against** (owner, 2026-11-01): the interview never follows the report (it improves the input of
  the expensive run); the Consulente never reads the raw rows, only the aggregate block; the interview is a stage after
  the summary, never a ninth screen; nothing is written to `allocationAdvice/{uid}` before the strategy; the cashflow
  block has no income by household member.
