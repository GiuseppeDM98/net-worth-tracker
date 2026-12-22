# Allocazione › Consulente, il supervisore

> **When to open this guide** — whoever touches the second reader of the Consulente's report or the chain that
> follows the review: `lib/utils/adviceSupervisor{,Schema}.ts`, `runSupervisor` / `runSupervisorSecond` / `runRemedies` / `runCorrection` /
> `runRecheck` in `lib/server/allocationAdvice/run.ts`, `SUPERVISOR_CORE` / `buildSupervisorPrompt` /
> `buildSupervisorRecheckPrompt` / `buildRemediesPrompt` / `buildCorrectionPrompt` in `lib/server/allocationAdvice/prompts.ts`, `runConsulenteTail` in
> `components/allocation/consulente/useConsulenteRun.ts`, `useConsulenteSupervisor.ts`, the page `supervisore` in
> `ConsulenteBookPages.tsx`. Born on 2026-12-08 beside `doc/guide/consulente.md` (the run and the path),
> `consulente-libro.md` (the book) and `consulente-piano.md` (the operating plan, the stage that follows this one).
> In `AGENTS.md` the stub with the essentials stays.

## Files

- `lib/utils/adviceSupervisor.ts` — the state machine and the page, pure and zod-free: `supervisorOf` (the reading of
  THIS report or null), `pathCanCorrect`, `correctionPoints`, `secondHalfDue`, `remediesDue`, `correctionDue`, `supervisorPhase`, `chainHandover`, `nextTailStage`,
  `supervisorStepRunning`, `sortFindings`, `findingRequestText`, `carryFinding`, the sentences `SUPERVISOR_COPY`,
  `buildSupervisorPage`.
- `lib/utils/adviceSupervisorSchema.ts` — the zod shapes of the two answers (`supervisorAnswerSchema`,
  `supervisorRecheckSchema`), `parseSupervisorAnswer`, `parseSupervisorRecheck`, the ceilings
  (`SUPERVISOR_MAX_FINDINGS` 6 for each half of the reading, `SUPERVISOR_MAX_NEW_FINDINGS` 4). Server only: the route imports it, the page never.
- `lib/server/allocationAdvice/run.ts` — `readSupervisorMaterial`, `readCorrectionMaterial`, `runSupervisor`, `runSupervisorSecond`,
  `runRemedies`, `runCorrection`, `runRecheck`, `patchSupervisor`; `prompts.ts` — the supervisor's own system
  (`SUPERVISOR_CORE`), the two halves of the reading (`SUPERVISOR_HALF`), its two contracts and the correction's two addenda to the review's contract
  (`REMEDIES_CONTRACT`, `CORRECTION_CONTRACT`).
- `components/allocation/consulente/useConsulenteRun.ts` — `runConsulenteTail`, the chain of requests after the
  review; `useConsulenteSupervisor.ts` — the same chain asked from the report's page.
- `components/allocation/consulente/ConsulenteBookPages.tsx` — `supervisorPieces`, `FindingBlock`,
  `SupervisorProgress`, `SupervisorCarryContext`; `ConsulenteStoredRun.tsx` — the view of a path that is running
  elsewhere or was cut.
- Tests: `__tests__/adviceSupervisor.test.ts` (the schema too), `consulenteSupervisor.test.tsx`, the
  supervisor's cases in `allocationAdviceRun.test.ts`, `allocationAdvicePrompts.test.ts`, `useConsulenteRun.test.tsx`;
  E2E in `e2e/allocation.consulente{,.report}.spec.ts` on the fakes `writeSupervisorReading` / `writeSupervisorSecond` /
  `writeSupervisorRemedies` / `writeSupervisorCorrection` / `writeSupervisorRecheck` of `e2e/consulenteReport.ts`.

## The path's order

`diagnosis → strategy → explanation → instruments → instruments2 → review` are the HEAD: each moves the document's `status`,
`stage`, `error` and `updatedAt` (`enterStage`), and a failure is the path's. `supervisor → supervisor2 → remedies → correction →
recheck → plan` are the TAIL: each writes its own status object (`document.supervisor`, its `second`, `remedies`, `correction`
and `recheck`, `document.operatingPlan`) with `keepUpdatedAt` and never `status`, `stage` nor `error`. **A tail step never fails the
run**: the report is ready from the review on, and what a tail step leaves behind is a sentence on its own page.

The request names are the row names of the run's screen (`AllocationAdviceRunStage`); `revise` is the user's own
revision, outside the chain.

## The reading

- **Another model, on purpose** (`ALLOCATION_ADVICE_SUPERVISOR_MODEL`, Fable 5.2): the report's author cannot see
  its own blind spots. The supervisor reads the path's context (the one saved at the diagnosis, `readPathContext`),
  the instruments with their block, the accumulation plan in force, the user's pins, the app's blocks on the
  proposal (ESPOSIZIONE REALE, the inner weights, the saved listings) and the finished report with its
  `allocation-proposal` block. It reads **neither the diagnosis nor the strategy's text** (an explanation of a
  mistake argues for it) **nor the operating plan** (written after it; the bond's lot lives in the plan's facts, so
  a lot that does not fit is a blind spot of this reader, declared).
- **Two requests, one reading** (owner, 2026-12-22: on Fable 5.2 the whole reading had taken 253 of the function's 300 s, and
  179 on 2026-12-08). Both read the same material and the whole report, each hunts its own half of the list
  (`SUPERVISOR_HALF`): `supervisor` «i conti e i fatti» (commitments that coexist, claims with no time or figure, facts the
  data do not give, the text against the structured proposal), `supervisor2` «gli obiettivi e le scelte» (goals with no amount
  or cover, money sent where no goal asks, words and pins ignored, risks unsaid, and what fits no kind). The second
  (`runSupervisorSecond`) also reads the first's points under «PUNTI GIÀ SEGNALATI», not to repeat them, numbers its own after
  them, and its summary replaces the first's. `supervisor.second` is `null` when the first half landed and the second is due,
  a step once asked, ABSENT on a reading written whole before the split. **No correction starts on half a reading**
  (`readingWhole` inside `remediesDue`): the path has one correction, and it reads every point. A second half that failed or
  was cut leaves the first's points on the page with «Completa la rilettura», and the chain goes on to the plan.
- **Its system is its own** (`SUPERVISOR_CORE`): the Consulente's core says «proponi», this one says what to hunt —
  commitments that coexist counted as one replacing the other, a dated goal with no amount or cover, the instalment
  sent where no goal asks, a claim with no time or figure, a fact the data do not give, the text and the structured
  proposal that disagree — and what is not a point (the operating plan, the style, a preference, and two facts the app
  hands the author: the ordinary ceiling of the pension deduction, and a bond's final premium on the units the
  OBBLIGAZIONI block names). **The premium is never doubted for the saved code** (owner, 2026-12-08): that code is the
  quoted one, not the placement's; the first wording asked to hunt «un premio a scadenza su un titolo il cui codice
  salvato non lo prevede», which was the mistake of the report it was written against. The point is the opposite one:
  a report that denies the premium for the code, or counts it on more units than the block names or on a purchase
  still to make. No real run has shown this point yet — the one path read since had no such sentence.
- **A point** (`SupervisorFinding`): `id` (P1, P2… assigned by the parser, never the model's), `what`, `why`,
  `verify`, `severity` (`lieve` · `medio` · `grave`), and after the second reading `outcome` (`fixed` · `open`) with
  its `outcomeNote`, or `pass: 2` on a point the second reading added. The answer is a structured output
  (`supervisorAnswerSchema`); `parseSupervisorAnswer` drops a point with an empty field or past the sixth of its half and
  returns the reasons, logged (`refused`). An answer that is not the object fails the STEP with its sentence.
- **No prompt cache** on the supervisor: the two halves have a system each, and the second reading comes minutes later on a
  different report.
- **Every reading starts clean**: `runSupervisor` writes `second: null, remedies: null, correction: null, recheck: null` — the
  correction and the second reading of a reading before go with it.

## The correction, once

- **When**: at least one point that is not `lieve` (`correctionPoints`), on a document still `ready`, on a reading
  that `canCorrect` — fixed by the server when the reading starts: `document.status === 'ready' && pathCanCorrect(document)`. `pathCanCorrect` is
  false once the path has ANY revision, the supervisor's or the user's. So: a complete path corrects itself; a
  reading asked by hand on a path that had neither corrects too (owner, 2026-12-08); after the user's own «Chiedi
  una modifica», after a correction already asked, or on an `applied` report (never rewritten behind the settings
  it wrote) a reading **only flags**.
- **Two requests, like the strategy** (2026-12-08, the first real correction on the mirror: ONE request that
  verified six points and rewrote the report took 237 of the function's 300 s and 28 500 of its 32 000 tokens,
  two thirds of them reasoning — the shape that had cut the strategy that morning). Both on Opus 5.6 at the
  strategy's effort, both on the same material (`readCorrectionMaterial`: the saved context — which a user's
  revision does not read —, the strategy, the instruments, the report, the points, the app's blocks):
  - **`remedies`** («Verifico i punti del supervisore», `runRemedies`, `buildRemediesPrompt`, the review's contract
    plus `REMEDIES_CONTRACT`): the points are hypotheses to check on the data; for each, in PROSE, whether it holds
    and with which datum, and where it holds the sum redone with the figures before and after and what changes in the
    report and in the `proposal`; it closes on «Cosa cambia nella proposta». It writes `supervisor.remedies`
    (`SupervisorRemedies`: the step plus `markdown`) and NOTHING of the report. No page shows it.
  - **`correction`** («Riscrivo il report corretto», `runCorrection`, `buildCorrectionPrompt`, the review's contract
    plus `CORRECTION_CONTRACT`): reads the remedies under «LE CORREZIONI DECISE» and rewrites the WHOLE report as the
    answer object, adding right after «In una frase» the section «Le correzioni del supervisore»: what changed for
    each point, with the figures before and after, or why it did not. The book reads that section on the
    supervisor's page (an alias in `BOOK_PAGE_TABLE`).
  Each half is asked ONCE per reading (`remediesDue`: `remedies === null`; `correctionDue`: remedies `ready`,
  `correction === null`). A half that fails or is cut leaves the old report and the points flagged, the other half
  is never asked on nothing, and a new reading — which starts clean — may ask again. A tab closed between the two
  finds the remedies kept: the page offers «Fai riscrivere il report» and pays the rewrite alone.
- **A step claims itself** (`claimStep`, 2026-12-08): the write that marks a step `running` is a transaction on
  the live document (`patchSupervisor(…, onlyIf)`) — the reading only when no step runs, its second half only while `secondHalfDue`, `remedies` only while
  `remediesDue`, `correction` only while `correctionDue`, the second reading only on a landed correction with no
  second reading landed. Two tabs that ask the same step find one request served and the other refused
  (`SUPERVISOR_BUSY`, not retryable), where before both paid and the later answer overwrote the first.
- **A correction whose numbers are refused is no correction** (2026-12-08): an answer whose `proposal` does not
  parse, or whose numbers the app refuses (the report would keep the old ones), leaves the old report and the points flagged
  (`CORRECTION_UNREADABLE`) — never a corrected text over the old numbers.
- **What it writes**: `report` (the corrected one), `revisions` plus one entry `by: 'supervisor'`,
  `operatingPlan: null` (a plan on the old report is nobody's), `supervisor.reportFinishedAt` moved to the corrected
  report (the reading now stands on it: `supervisorOf` keeps it) and `supervisor.correction`. A text that is not the
  answer object never becomes the report: the old one stays, the points stay flagged. **The correction reads the
  document again before it writes**: minutes passed, and if the report was applied or replaced meanwhile it drops
  its own («Il report è cambiato mentre la correzione era in corso…»); on a document that is another path's by
  then, or whose report is no longer the one it read (`stillThisReport`: same `createdAt`, same
  `report.finishedAt`), it writes nothing at all — not even its own failure, which would land on a reading that
  is not its own.
- **The second reading** (`runRecheck`, Fable 5.2 again, `supervisorRecheckSchema`): for each point sent to the
  correction, `fixed` or `open` with a sentence, shown beside the point; up to four NEW points on what the correction
  itself broke, `pass: 2`, flagged only. It can never ask another correction. The server refuses it only when one
  already landed: a second reading that failed or was cut is asked again by the page that resumes.

## The chain on the client

- **`nextTailStage(document, asked, { supervise, now, cut })`** decides the next request from the document READ BACK from
  the store after each step, never from the request's answer: `supervisor` when `supervise` is `true` (the page's
  «Fai rileggere il report»: a new reading, whatever the report holds) or `'unread'` and no reading stands on this
  report (the run's, after the review: a head chain that reaches a path another chain finished — a stale tab —
  pays no second reading and wipes no correction, 2026-12-08); `supervisor2` when `secondHalfDue`; `remedies` when `remediesDue`; `correction` when `correctionDue`; `recheck` when the correction landed and the second reading
  did not; `plan` when no plan of this report exists; `null` at the end. `asked` holds the steps already sent in
  this chain: a step that failed is not asked twice by the same chain, the next one is. A step read back still
  `running` holds the chain (null) — another request's, or this chain's own when its STREAM dropped and the
  server is still writing — unless the chain names it in `cut`: its request came back not ok after 290 s or more
  (`PLATFORM_CUT_AFTER_MS`), which only the platform's 300 s does, and the chain goes on to the plan — whose row
  lights at once and whose request WAITS until 345 s from the cut step's request (`AFTER_CUT_HOLD_MS`): the server
  reads that step as going until 330 s after it started and refuses a plan beside it, so a plan sent at once was
  refused and never written. Before
  (until 2026-12-08) any step of this chain read back `running` counted as cut, and a dropped stream sent the plan
  while the correction was still rewriting the report.
- **Two doors**: the run (`useConsulenteRun`, after the review, `supervise: 'unread'`) and the report's page
  (`useConsulenteSupervisor`: `launch()` asks a reading, `finish()` only what a closed tab left unasked). The user's
  revision (`useConsulenteRevision`) stays revise → plan: after it the reading lapses (`supervisorOf` returns null
  because the report's instant moved) and nothing reads it again unless the user asks.
- **The run's rows**: «Il supervisore rilegge le scelte» waits from the start, since every whole reading has it, and goes only when the run went past it unasked (2026-12-22); the conditional rows («Verifico i punti del supervisore», «Riscrivo il report corretto», «Il supervisore rilegge il report corretto») appear when their
  request is sent, said for what they are, and a row lights when its request LEAVES — never a row left waiting for
  a step that will not come. A tail step whose request did not end well keeps its mark on the screen
  (`failed` on the run's state → `runStageStates`): the run is done, the row is not ticked.

## The page

- **«Il supervisore»** (`supervisore`), after «Rischi e revisione» and before «Il colloquio», on every report that
  can be reread (`ready` or `applied`, with a report). Accented as written by a model only when a reading landed;
  printed only then, and without buttons.
- **`buildSupervisorPage(document, now, run)`** is the whole page as data: `state` (`absent` · `lapsed` · `running` ·
  `cut` · `failed` · `ready`), the summary, the notes, the points sorted by severity, the rows of a chain in flight,
  and at most ONE action — «Fai rileggere il report» (no reading, or lapsed), «Riprova la rilettura» (failed or cut),
  «Fai rileggere di nuovo» (only when the correction — either half — failed or was cut), «Completa la rilettura» (the second half left unasked, failed or cut), «Fai correggere i punti» /
  «Fai riscrivere il report» / «Fai rileggere il report corretto» (a step a closed tab left unasked). A reading that landed and asks nothing offers no button.
  Under the button a sentence says whether a new reading will correct or only flag, and why.
- **«Chiedi questa modifica»** on a point carries its words into «Chiedi una modifica» (`carryFinding`): it APPENDS
  under what the request already says, never replaces, capped at 1 000 characters, and turns the page. Words only:
  not a model's control, not accented. Absent on a `fixed` point; held while a round is asked, a revision runs or
  the supervisor's chain is going (the point is being corrected right then).
- **Half a reading is said for what it is** (2026-12-22): with the second half unasked the notes say that the goals and the
  choices are missing — on paper too, where there is no button to say it —, and «Nessun punto da segnalare.» is
  printed only of a WHOLE reading (`noFindings`). The note of «Completa la rilettura» says that a correction may follow,
  the report and the plan rewritten; on a path that may not correct, that it will only flag.
- **The cover** says «Il supervisore ha chiesto una correzione: questo è il report corretto.» when the reading on
  the page has a correction that landed (`buildConsulenteVerdict`). «Le richieste» on «Chiedi una modifica» counts
  the USER's requests; the supervisor's correction stays in the list, said for what it is.
- **While the chain runs** — this page's, or a step another request left going (a reload, another tab:
  `supervisorStepRunning`) — «Applica», «Rivedi il report» / «Salta le domande» and the plan's row wait: a click
  there would write on a report about to be replaced. The server holds the same line: `revise`, `plan`, another reading and
  a second second-reading are refused while a step runs («Il supervisore sta ancora lavorando su questo report…»),
  before the stage's `try`, so the refusal never marks the document failed.
- **Between two steps of another page's chain nothing is `running`**: `chainHandover` reads a step that landed no more
  than `STAGE_HANDOVER_MS` (20 s) ago — the report itself, before its reading; the last reading, before the plan — with the
  next one due and never asked, as a chain still going. Not after this page's own chain ended on an error. Until
  2026-12-22 a second tab that reread in that moment stopped rereading and gave «Applica» back on a report about to be corrected.

## Per-page blind spots

- **A step cut by the platform leaves `running` on the document.** `supervisorPhase` reads a step silent for more
  than `SUPERVISOR_STEP_CUT_AFTER_MS` (330 s, the function's 300 plus a margin) as cut, and the page offers the
  retry. Until then a second tab shows it going, rereading the document every 15 s.
- **The supervisor does not read the operating plan nor the bond's lot**: a plan whose month cannot buy its lot is
  the plan stage's to say (`doc/guide/consulente-piano.md`).
- **A `lieve` point never corrects**, however many there are: they stay flags with their button.
- **The second reading's new points are never corrected**: by decision, one correction per path.
- **A reading asked on an `applied` report only flags**, even on a path that never had a correction; and a
  correction a closed tab left unasked is no longer offered once the report is applied (`correctionDue`).
- **«Applica» is not refused by the server while a step runs**: the `applied` route is called after the click wrote
  the settings, so the page holds the button and the correction, at its end, yields to a document no longer `ready`.
- **The points are hypotheses**: the correction may answer «non regge» with the datum that excludes it, and the
  second reading then marks it `fixed`.
- **Fable 5.2 asks for 30 days of data retention**: an organization on zero retention is refused at every request,
  and the step fails with its sentence — the report stays. Opus 5.6 asks for the same (`lib/constants/aiModels.ts`): there
  the whole path and the Assistente would be refused too.
