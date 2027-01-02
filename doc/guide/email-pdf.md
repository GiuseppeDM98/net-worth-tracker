# Email periodiche e PDF export

> **Quando aprire questa guida** — chi tocca `lib/server/{monthlyEmailService,emailHtml,emailPeriodComparison,emailAiComment,emailDeliveries,spendingReviewEmailService}.ts`, `lib/utils/{emailNarrative,emailSchedule,spendingReview,pdfNarrative}.ts`, `lib/utils/pdfGenerator.tsx`, `lib/services/pdfDataService.ts`, `components/pdf/*`, `lib/constants/printTokens.ts`, i cron `app/api/cron/{periodic-emails,spending-review}/route.ts`, «Invia ora» `app/api/user/monthly-email/send/route.ts`. Entrambe rendono fuori dal DOM: si verificano renderizzandole, e nessuna verifica è nella suite. In `AGENTS.md` resta lo stub con l'essenziale; qui c'è la regola completa. File: § *Files*, sotto.

## Files

Moved here from `CLAUDE.md` → *Key Files* on 2026-09-19.

- **Email · PDF · token fuori dal DOM**: `lib/constants/printTokens.ts` (l'unica sede di un hex fuori dal DOM); email `lib/utils/emailNarrative.ts` (parole), `lib/server/emailHtml.ts` (chrome, tabelle annidate), `lib/server/{monthlyEmailService,emailPeriodComparison,emailAiComment}.ts`, what is due `lib/utils/emailSchedule.ts`, the ledger `lib/server/emailDeliveries.ts`; the spending review `lib/utils/spendingReview.ts` (pure: the review, `keepValidCuts`, the verdict) and `lib/server/spendingReviewEmailService.ts` (budget, prompt, model, HTML, send), cron `app/api/cron/spending-review/route.ts`, tests `__tests__/{spendingReview,spendingReviewEmailService,cronSpendingReview}.test.ts`; PDF `lib/utils/pdfNarrative.ts` (`pdfSafeText` = il confine WinAnsi), `components/pdf/primitives/*` (`PDF_RAMP`), `lib/utils/pdfGenerator.tsx` → `lib/services/pdfDataService.ts` → `components/pdf/{PDFDocument,sections/*}`, `lib/utils/pdfTimeFilters.ts`, `types/pdf.ts`; crons `app/api/cron/periodic-emails/route.ts` (the emails) and `app/api/cron/monthly-snapshot/route.ts` (the snapshot, phases 7-8), the manual send `app/api/user/monthly-email/send/route.ts`, `lib/server/{assetAdminRepository,dividendUseCase,dividendProcessor}.ts`

## PDF Export (`lib/utils/pdfGenerator.tsx`, `lib/services/pdfDataService.ts`, `lib/utils/pdfTimeFilters.ts`)

- Seven configurable sections with a Total/Annual/Monthly filter. On Cashflow, **«Tutto lo storico» applies
  `cashflowHistoryStartYear` as a floor** (fallback 2025); Storico, Rendimenti and FIRE stay unbounded — do not "fix"
  the asymmetry, the cashflow before the floor is bulk-imported noise. **The Cashflow section DECLARES that floor**
  in its scope line and in a note (`historyFloorYear` on `CashflowData`, set only for the whole-history report): a reader told
  «Tutto lo storico» otherwise reads the missing years as years without spending (DESIGN → *The Declared-Window Rule*).
- **The Cashflow section stops at the day of the report** (owner, 2026-12-29; `splitAtToday`), in the three windows: a mortgage's
  instalments are written to the last one, and «Tutto lo storico» ran for years ahead. What is in the calendar is counted in a
  note and in no figure; Analisi, which plans too, keeps its running year whole. The Rendimenti section, like
  its page, counts to the end of the last snapshot's month (owner, 2026-12-29): in a running month the two outflows may differ.
- **The Rendimenti section measures the SAME base as the page** (2026-09-07, issue #324): `preparePerformanceData`
  receives the assets, reads the pension contributions and resolves `resolvePerformanceBase` — projected snapshots,
  pension and measured flows — before calling `calculatePerformanceForPeriod`; `PerformanceData.baseLabel`
  (`describeMeasurementBase`) sits on the section's scope line beside the window. Until then it ran on the RAW
  snapshots with no flow channel (the whole net worth, house included: a return several times the page's) and
  told no one. Its words are named for what they are: the TWR «annualizzato», the ROI «sul capitale
  iniziale» (the note used to say «sul capitale versato», false), the CAGR beside the TWR and never as its annualised
  form; a «Capitale entrato nella base» row appears when the flows were measured.
- **A yearly report opens on the previous December** (owner, 2026-12-04), as Rendimenti's «YTD»: the context carries the
  whole history (`allSnapshots`) beside the period's rows (`snapshots`), and `preparePerformanceData` selects there — «YTD»
  for the current year, a custom January → December for a past one. Until then January was the starting valuation and the
  window one month shorter. Storico's year-over-year rows read the same history. `__tests__/pdfYearlyWindow.test.ts`.
- **A verdict over tiles** (2026-09-01): the cover is the report's verdict, not a frontispiece, and every section is
  eyebrow · scope · reading · figures. Words from `lib/utils/pdfNarrative.ts`, chrome from
  `components/pdf/primitives/PDFTile.tsx` (`PDFPage`, `PDFSection`, `PDFMetrics`, `PDFRankedRows`, `PDFNarrative`,
  `PDFNote`, `PDFHero`, `PDFVerdict`), colours from `printTokens`. The `#3B82F6` accent is gone from every page.
- **`PDF_RAMP` is DESIGN.md's ramp divided by 4/3**: react-pdf measures in POINTS (72/inch), the spec in CSS pixels
  (96/inch). A4 is 595×842pt on a 44pt margin, leaving a 507pt column.
- **Patrimonio weighs and counts as the page does** (owner, 2026-12-28): `preparePortfolioData` on `lib/utils/ownedWeight.ts` and
  `countHoldings` — «12 strumenti, 2 conti e 1 prestito» on the cover, in the section and in the Riepilogo, a debt «debito» in the Peso
  column and never among the «Voci principali», a sold-out position in the inventory and in no count (`pdfPortfolioData.test.ts`).
- **«Distanza dal piano» reads the SAVED targets** (`settings.targets`): with the allocation driven by the life goals, Allocazione's
  own (`resolveEffectiveTargets`) may differ. Known, left as is on 2026-12-29.
- **The report prints no measure nobody made** (2026-12-29): in the Riepilogo what the assets alone can say (value, gain, TER, the
  distance from the plan) is computed even with its section left out; the FIRE progress, the income over spending and the count
  of the movements are «—» with their reason («sezione FIRE non inclusa»), and the sentence names only what was measured.
  Exported alone it read «100 / 100», «0,0%» and «0,00×». The unrealized gain is measured on the price of carry
  (`summarizeUnrealizedGains`, Patrimonio's Rendimento figure), no longer on the net worth; with no price of carry, or no TER,
  both sections print «—» (`components/pdf/pdfMetrics.ts`). The other sections follow: no growth rate from a base of zero or below,
  no income over spending with nothing spent, no dividends «0 €» without their category, no «Oggi vale 0 €» with nothing recorded,
  no year in «Anno per anno» made of one snapshot alone, no distance from the plan with the debts over what is invested. The expenses
  are never kept from one report to the next.
- **There is no monospace and no typographic minus.** react-pdf ships only the standard PDF families unless font
  files are registered, and Geist arrives through `next/font/google` — so figures are Helvetica and their alignment
  comes from fixed-width right-aligned COLUMNS (a declared exception to the Mono Mandate, in `PDF_FONTS`). WinAnsi
  has no U+2212 and react-pdf drops what it cannot encode **silently**: the Allocazione gaps printed «620» where they
  meant «−620 €». `pdfSafeText` converts it at the boundary — every PDF text node goes through it.
- **The engine is loaded at the press, not with the page** (2026-09-30): `lib/utils/pdfGenerator.tsx` — and
  with it `@react-pdf/renderer`, pdfkit, `components/pdf/*` and `pdfDataService` — is reached only by the `import()` in
  `loadPDFGenerator` (`components/pdf/pdfGeneratorLoader.ts`): ONE promise for the session, started by «Esporta PDF»,
  awaited by «Genera PDF», forgotten on failure so the next press retries. Nothing but `components/pdf/pdfGeneratorLoader.ts`
  may be imported statically from `components/pdf/*`, and nothing may import `pdfGenerator` statically, or 513 KB gz go
  back into Storico's first paint — `e2e/bundle.lazy.spec.ts` and `__tests__/lazyDialogs.test.ts` go red.
  `printTokens.ts` stays where it is (the emails read it on the server; it is small). Seen on the mirror: the modal in
  ~110 ms, a 13-page report downloaded 3,5 s after the press.
- **Sub-tiles are a `--muted` fill with no border**: on white paper a 1px rule at 0.92 lightness is invisible, and a
  4%-ink fill survives a photocopy.
- **A section's reading must not mix two windows.** `HistoryData` carries `netWorthEvolution` (the filtered series the
  page tabulates) AND `totalGrowth` (measured between `oldestSnapshot` and `latestSnapshot`); they coincide today
  because `prepareHistoryData` receives already-filtered snapshots, but the first draft of the reading took its
  endpoints from one and its delta from the other and printed three numbers that could not all be true.
- **Verifying it means rendering it.** `renderToFile` from `@react-pdf/renderer` works under Vitest; inflating the
  content streams and collecting every `scn` operand is what proved no colour outside `printTokens` reaches the page,
  and reading the extracted text is what caught the missing minus signs. `tsc` catches neither. The text comes out as
  hex WinAnsi (`<53746f72>` = «Stor») inside kerned `TJ` arrays that split words, and the metric labels are printed
  uppercase: compare space-free and case-insensitively. **And render with the REAL data path too** (2026-09-07): a
  section rendered from hand-typed metrics passed every word while the owner's own export still ran
  `preparePerformanceData` without the ledger (a return about a point off the page's) — call `fetchPDFData` through the
  client SDK on the emulators (a `globalThis.fetch` shim prefixes the tour server's origin to the relative yield
  routes) and compare its metrics with `getAllPerformanceData`'s.
- **The note under «Risparmio netto»** is `describeNetSavingsNote(income, spending)` (`pdfNarrative.ts`, 2026-11-12):
  «28,2% di quanto è entrato», «−30,0% …» with the typographic minus, no note without income or below the savings
  floor (`meaningfulSavingsRate`) — the euro figure above it says it. Pinned by `__tests__/pdfNarrative.test.ts`.

## Periodic Emails (`lib/server/monthlyEmailService.ts`)

- **Two emails, about a CLOSED period, the day after it ends, once** (2026-11-28). The monthly leaves on the 1st
  for the month just closed, the yearly on 1 January for the year just closed; the 2nd and the 3rd are catch-up days
  (`emailsDueOn`, `EMAIL_CATCH_UP_DAYS`, `lib/utils/emailSchedule.ts`). Why: an email sent on the last day was
  about a period still running — its last evening's expenses and the dividends credited overnight were missing.
- **Their own cron, an hour after the snapshot's**: `/api/cron/periodic-emails` at `0 19 * * *` UTC (`vercel.json`),
  20:00 or 21:00 in Rome — the same Italian day. Twenty-seven days a month it reads nothing and answers
  `{ emails: { sent: 0, skipped: 0, errors: 0 } }`. It reads the CLOSED month's snapshot, last written by the
  snapshot cron on that month's last evening, so the two crons' order on the 1st does not matter. On 1 January the
  two comments are written side by side (`Promise.all`): two `high` requests in a row do not fit `maxDuration` 300 s.
- **The ledger `emailDeliveries/{userId}_{kind}_{periodKey}`** (server-only, `allow read, write: if false`;
  `lib/server/emailDeliveries.ts`): a run CLAIMS (`status: 'sending'`, a transaction that reads before it writes),
  SENDS, CONFIRMS (`'sent'`). A send that throws, or one with nothing to send (no snapshot), RELEASES the claim for
  the next run; a confirm that fails after the email went out does NOT release — the email would leave twice the
  same day. A claim older than `EMAIL_CLAIM_STALE_MS` (30 minutes) is a crashed run and can be claimed again. The kinds:
  `monthly`, `yearly`, `spending-review` and, since 2026-12-20, `month-note`, which is no email (doc/guide/nota-ai.md).
- **The window is the period's Italian bounds**: `buildPeriodEmailData` and `emailPeriodComparison` read expenses and
  dividends from `getItalyMonthBoundsUtc(year, startMonth).start` to `getItalyMonthBoundsUtc(year, month).end` — a
  row dated 1 November 00:00 in Rome is November's, one dated 31 October 23:30 is October's, in every zone the
  server runs in.
- **«Dividendi e cedole» sums a bond's rateo and never counts it** (owner's rule of 2026-12-02 in Dividendi):
  `aggregateDividends` keeps it in `dividendTotal`, out of `dividendCount`, and alone in `accruedTotal`; the tile
  (`describeDividendsTile`) says «ratei di cedola compresi», names the rateos when they outweigh the payments or stand
  alone, and the AI comment is told what the total comprises.
- **«Invia ora»** (`POST /api/user/monthly-email/send`, `{ periodType: 'monthly' | 'yearly' }`, absent = monthly,
  any other value 400 before any read, the demo 403) sends the LAST CLOSED period (`lastClosedMonth` /
  `lastClosedYear`), never the month in progress, even if the cron already sent it; the send is recorded with
  `manual: true`, so the cron does not send that period again. A failed record is logged, the email still counts.
- **One link back to the app** (`emailAppLink`, `lib/server/emailHtml.ts`): a table-cell button «Apri Net Worth
  Tracker» → `{NEXT_PUBLIC_APP_URL}/dashboard`, right under the verdict, in print-token colours; `''` when the URL
  is absent or not `https://` — a dev or emulator URL in a real inbox is a link to nowhere.
- **A year takes its article** (2026-11-28): `periodBaselineAfter` writes «sul 2025» and «Rispetto al 2025» where the
  yearly email printed «su il 2025» and «Rispetto a il 2025»; a month keeps none («su settembre»). Pinned in
  `__tests__/emailNarrative.test.ts`.

- **A verdict over tiles, out of the DOM** (2026-09-01). Both messages open on a RULE-GENERATED
  verdict from `lib/utils/emailNarrative.ts` — never on the AI comment, whose generation is
  non-blocking and can simply be absent, which is why an email that opened on it opened on a number
  whenever Anthropic was unavailable. The comment is a tile on `--muted` in SECOND position (the spending review: after its tiles, § Revisione delle spese). The
  verdict's headline is also the hidden **preheader**, so the inbox preview answers the question.
- **Every hex comes from `lib/constants/printTokens.ts`** and nothing else (DESIGN → *The Out-Of-DOM
  Token Rule*). The chrome — shell, verdict, tile, hero, KPI row, ranked rows, budget track,
  comparison table, alert rows — lives in `lib/server/emailHtml.ts`, and **every layout is a nested
  table**: Outlook on Windows renders through Word, so flex and grid do not exist there.
- **ONE template serves the two period types.** They differ only in labels (resolved from the
  period by `emailNarrative`) and in which tiles exist: Budget and the Hall of Fame standing are
  monthly, the income Top 10 is yearly, and **«Rispetto a un anno fa» is ABSENT on a yearly email**
  (`previousEqualsYoy`) because there the two baselines are the same window and every figure in it
  is already printed above (The One-Tile-One-Question Rule). The old «Confronti» table printed both
  columns unconditionally.
- **The yearly email invites the budget review** (2026-12-17, doc/guide/revisione-budget.md § Gli inviti): the tile
  «Revisione dei budget» (`buildBudgetReviewTile`, scope the year, right after the budget tile's slot) says «Dal 4
  gennaio puoi rivedere i budget sul 2025 con l'Assistente: l'invito ti aspetta in Cashflow › Budget.» — the email
  leaves on 1–3 January, before the invites show. Three conditions, read by `readBudgetReviewInviteYear` into
  `MonthlyEmailData.budgetReviewYear`: the account holds an expense budget above 0 € and the year is not reviewed
  (`budgetReviewEmailYear` on the raw `budgets/{uid}`), the Assistente is reachable (the flag not `'false'`,
  `ANTHROPIC_API_KEY` set), and today lies between 1 January and the end of February with the email's year the
  closed one («Invia ora» sends the closed year on any day). Never the monthly email; a failed read is logged and the
  email leaves without it; the AI comment and the PDF never see the field.
- **The class labels are the app's** (`ASSET_CLASS_LABELS` from `allocationUtils`): the local copy
  that used to live in `monthlyEmailService.ts` said «Crypto» and «Materie prime» where every screen
  says «Criptovalute» and «Materie Prime».
- **`signedPct` and `signedEur` are it-IT** (the Comma Rule reaches the email too): they printed
  `+6.8%` with a dot and `-498 €` with an ASCII hyphen until 2026-09-01.
- **A ranked list shows six rows and a residual.** The categories are ranked BY AMOUNT, so a
  catch-all category outranks real ones — that is correct, and the residual row is what keeps the
  shares reaching 100%.
- **Income targets have their own tile** (`Obiettivi di entrata`): «am I within my budgets?» and «did what I expected arrive?» are two questions, and only the first has a limit to breach. The budget track carries **today's mark on the row's own window** — day of month for a monthly budget, day of year for an annual one — drawn as a split table row, because out of the DOM there is no positioning to overlay it with.
- **Comparison data is deterministic, AI only interprets**: **net worth = end-of-period snapshots (point-in-time);
  income/expenses/savings = flows over the window**, made explicit in the caption. The Hall of Fame mention is likewise
  deterministic, ranked with `lib/utils/hallOfFameRecords.ts` — the SAME definition as the in-app page.
- **The email AI comment is a DEDICATED Anthropic call**, not the assistant pipeline; AI and comparison failures are
  both non-blocking — and so is the context bundle, built inside the same `try`.
- **The comment's markdown becomes HTML in `emailMarkdownToHtml`** (`lib/server/emailHtml.ts`, 2026-11-28): bold,
  italics, headings, bullet and numbered lists with one level of indented sub-items (`foldSubLists` hangs them on the
  item above as a nested `<ul>`), and tables. A table becomes an email `<table>` with a right-aligned
  column of figures. A list and a table are written on ONE line, because a newline inside them would become a `<br/>`.
  The October 2026 email on Opus 5.5 printed its tables as pipes and an empty line between every bullet, and both
  models' sub-items as «  - voce»; the tests are in `__tests__/emailHtml.test.ts`.
- **The comment's contract** (`buildEmailPeriodicFormatContract`, owner, phase F, 2026-11-28): a year has ONE
  comparison section, «Rispetto all'anno precedente», because its previous period IS the previous year (with two,
  both models wrote two paragraphs saying the 2024 was missing). The contract closes on the email rule: no offer to
  act («se vuoi, preparo…»), no name of the app's data blocks («dati sulla Hall of Fame non ce ne sono»), and a goal,
  instrument, category or account called by its exact name, never shortened (Sonnet dropped a goal's first word). The
  yearly subject is «Riepilogo annuale 2025 — Net Worth Tracker». Pinned in `__tests__/assistantPromptBundle.test.ts`
  and `__tests__/monthlyEmailService.test.ts`.
- **Only a reply that ended on `end_turn` is a comment** (2026-10-12): the comment is read through
  `readCompleteEmailComment` (`lib/server/emailAiComment.ts`). A decline is an HTTP 200 with
  `stop_reason: 'refusal'` that can follow some text, a `max_tokens` cut stops mid-sentence, a `pause_turn` is the
  server-tool loop paused: each is a fragment, and an email cannot say «incompleto» the way Rendimenti's dialog does, so
  it goes out WITHOUT the AI tile, as when the call fails (the log says why). The call runs with the server-side fallback
  (`betas: [SERVER_SIDE_FALLBACK_BETA]` + `fallbacks: 'default'` on `anthropic.beta.messages`, `lib/constants/aiModels.ts`):
  a decline of a category that has a route (the table in that file) is rewritten by the fallback model in the same call, and the email names no
  model; the log line says which one wrote the comment. Pinned by `generateEmailAiComment` in
  `__tests__/monthlyEmailService.test.ts` (exported for that; refusal and cut seen red before the fix).
- **Sonnet 5.6, streamed, read whole** (owner, 2026-12-22; Sonnet 5.5 from 2026-11-28, Opus 5.5 from 2026-11-23): `EMAIL_ANALYSIS_MODEL =
  'claude-sonnet-5-6'`, adaptive thinking, `effort: 'high'`, through `anthropic.beta.messages.stream({…}).finalMessage()`. The SDK refuses a
  NON-streamed request above 21.333 `max_tokens` («Streaming is required»), and the yearly asks 24.000: sent with
  `create`, it would always leave without its comment. Pinned by the spy on `stream` (`create` answers nothing).
  Why not Opus: on the mirror (phase F, 2026-11-28) Opus 5.5 at `high` took 168–204 s for a monthly and 174 s for a
  yearly, and on 1 January the cron sends both in ONE call under `maxDuration = 300` — the yearly would be killed,
  left «sending», and sent on the 2nd by the stale claim (or twice, if the kill fell between Resend and the confirm).
  Sonnet 5.6, monthly and yearly together as the cron sends them (2026-12-22, an invented account): 45 and 71 s at `high`, 26 and
  28 s at `medium`; the owner kept `high`. With the web search on, 55 and 79 s: it is asked directly (`allowed_callers: ['direct']`,
  owner, 2026-12-22), because the search's own filter code could stop for 90 s at a time (doc/guide/assistente-strumenti.md).
- **The AI comment reads the CASHFLOW 12 MESI block** (owner, 2026-11-07, doc/guide/assistente-contesto.md §
  Prompt builders): `generateEmailAiComment` reads it at the send instant through `readCashflowBlockForPrompt`; it closes
  the periodic user turn, `system` untouched. A failed read sends the email WITHOUT the comment and spends no call —
  never a comment on a silent empty cashflow.
- **The prompt BODY is the assistant's own block**: `buildEmailAiPrompt` = `formatBundleForPrompt(bundle, label)` +
  the sections only the email has (market effect, comparisons, category deltas, Hall of Fame, budget alerts,
  household split), then the CASHFLOW 12 MESI block under its note — the one figure that is not the window's. Do not
  re-list what the bundle already carries — the largest single expenses are the standing example — and do not add a
  second cashflow computation: `resolveEmailPeriodRange` hands the email's own window to the range builder, whose
  baseline is by construction the same snapshot the email calls `previousNetWorth`. It is `null` only without a snapshot of the period JUST before (a 0 € one is a figure, 2027-01-02): a skipped month still reads «è il primo periodo registrato», an older limit.
- **The email's «mercato» is measured, Storico's own** (owner, 2026-12-16; `buildPeriodSplit` in `monthlyEmailService.ts`):
  the period's change goes through the Driver's meter (`createGrowthDriverMeter`, doc/guide/storico.md § the Driver) — one
  pair of snapshots for a month, the sum of the consecutive ones for a year — so email, Driver and Assistente print one market.
  Until then it was `Δ − risparmio + tasse − flussi`, a residual: a house the mortgage paid for, or a balance corrected by
  hand, read as «mercato». `periodDrivers` is null without `byAsset` on a snapshot or on a failed read (never blocking): then
  nothing is attributed to the market, the headline names no cause and the Patrimonio tile says «Quanto della variazione viene
  dal mercato non è misurabile per questo periodo.».
- **The verdict names every part, and they add up to Δ**: market, savings, «dalle tasse sulle vendite» (`periodSales`),
  each debt and the pension contributions (`periodFlows`; `pensionReturnStartMonth` read by `getSettingsAdmin`, the seventh
  place, doc/guide/impostazioni.md), then what is left by cause, the Panoramica's (`unexplainedCauses` in `emailNarrative.ts`):
  rows not yet on the accounts (`pendingCashflowOf`: an email sent mid-month), the value of the properties, an untracked
  pension fund, quantities outside the ledger, and the account balances as the remainder. The sentence says a cause only when
  material (`isMaterialOtherChange`), the tile's footer says them all. Flows are uncoloured.
- **The headline credits the market only for at least half of the growth**, says «nonostante il mercato» only when the market
  LOST, and otherwise stops at «Agosto è cresciuto.»; a fall reads the Panoramica's `resolveDeclineCause` with the user's own
  flows weighed («più per le uscite che per il mercato»). A tax the owner ALSO records as an expense is counted twice
  (doc/guide/panoramica.md § Per-page blind spots).
- **The AI comment reads the same split**: `buildEmailAiPrompt` puts `periodDrivers` in the bundle's «DA DOVE VIENE LA
  VARIAZIONE», so the prompt holds one market; without a measure the block «EFFETTO MERCATO» tells the model not to estimate
  it by difference. Pinned by `__tests__/{emailNarrative,monthlyEmailService}.test.ts`.
- **Every email cap is stated in the prompt**: `MAX_CATEGORY_DELTAS` (12) is named in the section header together with
  how many categories were left out. The selection is by SPEND, not by size of variation — describe it as it is.
- **The periodic comment's contract names the spending types as the app prints them** (2026-11-12):
  «Spese Necessarie/Spese Non Necessarie/Debiti» (`buildEmailPeriodicFormatContract`, `lib/server/assistant/prompts.ts`), never
  the labels retired on 2026-10-20.
- **`max_tokens` scales with the period** (`EMAIL_AI_MAX_TOKENS`: 16.000 monthly, 24.000 yearly, thinking included), and the format contract names the period in its
  length line instead of a word count. Web search is offered only when `includeMacroContext` allows it, like the
  assistant's structured analyses.
- **A deficit without a baseline reads as the Cashflow tile reads it** (2026-11-12): the period verdict's fallback
  (no snapshot before the period) says «Sono usciti 600 € più di quanto è entrato.», never «Hai messo da parte −600 €, il
  −30,0%»; a surplus keeps its share, from `meaningfulSavingsRate`, as `describeCashflowTile` does. Pinned by
  `__tests__/emailNarrative.test.ts`. Both «Hai messo da parte» sentences take the article from the figure as printed
  («l'81,0%», The Comma Rule, 2026-11-14), and so does the income tile's ranked category («Stipendio copre l'86,1%»,
  the share passed to the lead-in as a number).

## Revisione delle spese (`lib/utils/spendingReview.ts`, `lib/server/spendingReviewEmailService.ts`)

A third email (owner, 2026-11-23; built 2026-11-29), on its own switch `spendingReviewEmailEnabled` (off by default) and the same
recipients: the month just closed, row by row, with three to five cuts proposed by the AI.

- **Code computes, the model only proposes.** `buildSpendingReview` reads the month and up to twelve months before it
  with the Assistente's queries (`totalsBy`, `listRows`, the `QueryClock` with its `cashflowHistoryStartYear` floor):
  classification by `type`, transfers never counted, a refund counted as spending, the Italian day. It gives the
  total against the «typical month» (the MEDIAN, `lib/utils/median.ts`, of the monthly totals from the first month that holds a spending row,
  the empty months after it at zero — a median, so one month with a car repair does not raise the bar), each category
  against its own average (matched by ID: a rename keeps the history), what rose, what is new, the subcategories with
  four rows or more («Voci che si ripetono»), the largest rows, the committed total (rows of a series or an
  instalment plan, whatever their type). The verdict (`describeReviewVerdict`), every tile and the cuts' closing
  line are code; the model writes only the cut cards. The yearly budget review in the Assistente (2026-12-16) is the
  second surface built this way, and the first whose prose is checked: each sentence passes a code gate on its
  proposal's numbers and direction or is dropped (doc/guide/revisione-budget.md § L'Assistente).
- **The cuts close on what their sum weighs** (owner, 2026-12-07; `describeCutsClosing`, two parts): `total`, «In
  tutto: 180 € al mese, 2160 € in un anno, il 9% delle spese di ottobre.» — the sum against the month's spending — and
  `effect`, «Con questi tagli avresti messo da parte 1380 € invece di 1200 €, il 15% in più: il tasso di risparmio
  sarebbe salito dal 37,5% al 43,1%.» — against the month's income (`SpendingReview.income`, `totalsBy` kind
  `income`). Without income there is no `effect`; a month that saved less than one euro (`REVIEW_SAVED_MIN_EUR`) has
  no «in più» and no rate — a percentage of a saving that is not there — and says where it would have closed («si
  sarebbe chiuso a −120 € invece di −300 €»); the rate obeys the app's rule (`meaningfulSavingsRate`). The email sets
  `total` in the numeric face and `effect` as prose under it (`emailCards`' `closingNote`): the whole paragraph in
  mono bold was six lines at 390.
- **The thresholds**: a category «risen» needs BOTH +20 € and +15% over its average (`REVIEW_RISE_MIN_EUR`,
  `REVIEW_RISE_MIN_SHARE`) — the euro alone flags a 2% drift on the rent, the share alone flags 3 € on 10 €; «new»
  is a category absent from the history (one rounding to 0,00 is not); with fewer than three months of history
  (`REVIEW_MIN_HISTORY_MONTHS`) there is no typical month, no «new» and no «risen», and the verdict says so.
- **The budget tile** (`readOverBudget`, over `computeBudgetState` through `buildAssistantToolContext`): only the
  spending lines over their ceiling — a monthly line against the month («nel mese»), an annual one against the year
  up to that month («nell'anno fino a ottobre»); income targets are not in it. An unreadable budget drops the tile,
  never the email.
- **The request**: one `beta.messages.stream` to `EMAIL_ANALYSIS_MODEL` (Sonnet 5.6), adaptive thinking, effort
  `high`, `max_tokens` 16.000 (`SPENDING_REVIEW_MAX_TOKENS`, the monthly's value of `EMAIL_AI_MAX_TOKENS`), the answer as `output_config.format` json_schema — NO `tool_choice` (refused with
  adaptive thinking), no tool loop: the static system `SPENDING_REVIEW_SYSTEM` and one message holding the review and
  every row of the month (at most `REVIEW_ROWS_CAP` = 400, the omission declared, «IMPEGNI RICORRENTI: non
  calcolati» then).
- **The gate `keepValidCuts`**: a cut is dropped when its category is not in the month (matched by the folded LABEL
  the model read, then spelt as the data's), when the category is made only of instalments (`debtOnly`), when it saves
  zero or more than the category spent, or repeats a category; at most five, fewer than three allowed. Each cut is
  parsed alone (`safeParse` per cut): one malformed cut does not cost the others.
- **What comes back is never a cut** (owner, 2026-11-29, seen in the guided tour on the owner's own month: a purchase for someone else,
  refunded, was proposed as a cut): each category's `refunded` = its rows «Fuori dal budget» plus, for each
  subcategory an income row of the month names («Rimborsi › Acquisto per altri» against «Altro › Acquisto per
  altri»), its rows still in the budget up to that refund; `keepValidCuts` caps a cut at `month − refunded`. The
  prompt lists «RIMBORSI DEL MESE», marks the rows «fuori budget» / «rimborsata» (`RowLine.outsideBudget`, set by
  `listRows` only when true) and says «ne rientrano X» per category; the system forbids cutting them and forbids a
  cut resting on one row under 100 € (`REVIEW_SINGLE_ROW_MIN_EUR`), even bundled with rows of another kind — a
  single row of 100 € or more may be a cut (the prompt's rule alone: a cut names a category, not its rows).
- **The failure modes**: the model throwing, a stop other than `end_turn`, invalid JSON or no valid cut → the email
  leaves with its tiles and «Questo mese l'AI non ha proposto tagli.» in the AI's tile — never a silent nothing,
  never a cut made up by code. No spending row in the month → nothing leaves (the cron releases the claim,
  «Invia ora» answers 404).
- **The order is the declared exception to «the AI comment in SECOND position»** (owner, 2026-11-23): verdict → «Apri Net
  Worth Tracker» → «Dove sono andati» → «Cosa è salito» → «Voci che si ripetono» → «Budget» → «Le spese più grandi»
  → the `--muted` tile «Tagli proposti dall'AI» with «Dove puoi tagliare» (one card per cut, `emailCards` in
  `lib/server/emailHtml.ts`) and the footer «Generato da Assistente AI…». Here the AI follows the tiles it cites.
- **The cron** `/api/cron/spending-review` at `0 20 * * *` UTC (owner, 2026-11-23: one cron per email family,
  each in its own hour), `maxDuration = 300`: `spendingReviewDueOn` gives the month just closed on the 1st–3rd and null otherwise
  (no read at all); per account the switch and the recipients are read BEFORE the claim (an account with the review
  off leaves no trace in the ledger), then claim → send → confirm in its own `try`, kind `SPENDING_REVIEW_KIND`.
  «Invia ora» (`periodType: 'spending-review'`) sends the last closed month and confirms with `manual: true`.

## Verifying a surface with no DOM

Moved here whole from `AGENTS.md` → *Commands* on 2026-09-20; the bullet «Verifying it means rendering it» above is the
PDF half seen from inside the section, this is the recipe for both surfaces.

- **A surface with no DOM is verified by RENDERING it** — `tsc` and Vitest see neither a dropped glyph nor an off-token
  colour. PDF: `renderToFile` from `@react-pdf/renderer` under Vitest, inflate the content streams with `zlib`, collect
  every `scn` operand (no colour outside `printTokens`), read the hex text runs (silently dropped characters). Emails:
  open the rendered HTML in Chromium (`chromium.launch()`, `file://`) at 390 / 600 / 1440 and assert
  `documentElement.scrollWidth === clientWidth`. Both are throwaway scripts run from INSIDE the repo (or `playwright`
  and the `@/` alias do not resolve); neither check lives in the suite. **A render with hand-built data proves the
  WORDS, not the data path** (2026-09-07: the Rendimenti section rendered 10/10 with typed-in metrics while the real
  export still ran the base without the ledger): run `fetchPDFData` itself through
  the client SDK on the emulators, with `globalThis.fetch` prefixing the tour server's origin to the relative `/api/…`
  routes the services call, and compare with the page's payload.

- **A ranked row's amount is an inert colour unless it asks for one** (2026-09-22, seen in a render).
  `EmailRankedRow.trailingSign` colours the optional THIRD column, not the amount; a list that
  passes no `trailing` — «Spese in comune» is one — printed every amount in the plain foreground,
  so a person who came up short looked exactly like one who did not. The amount takes a sign only
  through **`amountSign`**, and only where the amount IS a gain or a loss: a ranked category total
  is a magnitude, and colouring it would assert a verdict the list has no baseline for.
- **«Spese in comune» leads with the BOOKED residual**, like the tile on the page, and carries the
  calendar in its caption («Con le spese ancora in calendario mancano 500 €»). The amount and the
  caption come from two different calls, so leading with the period's figure would make the row
  contradict its own second line — which is how the divergence was found. doc/guide/cashflow-divisione.md.
- **The recipe, run for real on 2026-09-22**: `npx tsx --conditions=react-server <script>.tmp.mts`
  from the repo root, calling `buildPeriodEmailData` itself on the emulators and handing the result
  to `generateEmailHtml`. Two things the script has to do or it will not start: `--conditions=react-server`
  (the `server-only` marker throws on a plain Node import) and the four `NEXT_PUBLIC_FIREBASE_*`
  variables (the module graph reaches the CLIENT SDK, which refuses an absent API key). The email
  also refuses to build without a monthly snapshot for its window (`realCurrentDocs.length === 0
  → null`), so a fixture about expenses needs one planted for the render and removed after.

## Per-page blind spots

- **The yearly email is 411 px wide in a 390 px window** (seen 2026-12-17, rendered in Chromium before and after the
  budget review's tile, identical): the shell's header table sets the width, not a tile. Not fixed; a phone client
  scales the message to fit.
- **Storico's growth in a yearly PDF is from the year's first snapshot** (2026-12-04): it describes the rows printed under it;
  the year-over-year row below opens on the previous December, so the two figures differ by January's change.
- **An email with an AI comment reads the cashflow twice** (2026-11-07): the bundle on its window and the CASHFLOW 12
  MESI block on the whole history — two queries apart, accepted for a cron that sends a handful. The block is read at
  the send, so on the 1st the new month's first day is already in it.
- **After the third day of the month only «Invia ora» sends** (2026-11-28): a cron that missed the 1st, the 2nd and the
  3rd leaves no trace and no notice; a period without a snapshot is retried on the 2nd and the 3rd, then silently
  dropped.
- **The ledger does not stop a manual send**: «Invia ora» sends the closed period again even when the cron sent it.
- **A confirm that fails after the email went out** leaves the claim «sending»: the same day nothing leaves again, but
  past `EMAIL_CLAIM_STALE_MS` the next day's run claims it and sends the period a second time.
- **On 1 January the two emails arrive in no fixed order**: the two comments are written side by side.
- **The spending review** (2026-11-29): a month above 400 rows is reviewed on its first 400 by date — the last days
  are the ones the model does not read, the totals still count them; a category made of instalments only is never a
  cut, while taxes and medical rows are kept out by the prompt alone; a cut on a subcategory's name is dropped (a cut
  names a category); the cuts are proposals on one month, not a plan, and whether one was followed is not tracked;
  there is no yearly review (a year is some 50 thousand tokens of rows: a different shape) and no review inside the
  app (the Assistente answers the same question with its tools); with less than three months recorded there is no
  «typical month», no «new» and no «risen»; past sixty categories in the history the smallest read as new; a run cut
  by the function's timeout after the send leaves a stale claim, and the next day's run sends the review again.
  A refund is matched by its subcategory's NAME and only inside the same month: one recorded in the next month, or
  under another subcategory name, leaves the purchase cuttable unless the row is marked «Fuori dal budget»; a
  one-off under 100 € spent for a reason the data does not hold is kept out only by the prompt (seen in phase F:
  the model bundled one such row with rows of another kind to pass «at least two rows», which the rule now names).
- **The comment keeps its six sections**, not the Assistente's one form (an email is scanned by section; the owner
  asked for the form in the chat). **No unsubscribe link**: the recipients are the owner's own list in Impostazioni.
- **An email request carries no tool** (2026-11-30): the Assistente's nine — the ledger, the dividends and the
  net-worth history by month and by day included — are the chat's alone, and no email reads the ULTIMI 30 GIORNI block.
- **Fuori dal DOM restano tre punti ciechi**: le email non rispecchiano i cinque temi nominati (scelta — si leggono su una scheda bianca); «un hex sta solo in `printTokens`» è documentato ma **non applicato da un linter**; e `@react-pdf/renderer` scarta in SILENZIO ogni carattere fuori da WinAnsi (`pdfSafeText` copre U+2212; frecce, simboli ed emoji no). Le tre superfici si verificano solo renderizzandole, e **nessuna di quelle verifiche è nella suite**. doc/guide/email-pdf.md. (moved from `CLAUDE.md` → Known Issues on 2026-09-19)
