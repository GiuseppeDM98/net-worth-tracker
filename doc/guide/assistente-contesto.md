# Assistente — the context the model reads

> **When to open this guide** — whoever touches what the Assistente's model is given to read: the period's
> context `lib/services/assistantMonthContextService.ts`, the prompt builders `lib/server/assistant/prompts.ts`,
> the portfolio block `lib/utils/assistantPortfolioContext.ts`, the CASHFLOW 12 MESI block `lib/utils/cashflowBlock.ts`
> and the 30-day block `lib/utils/dailyBlock.ts`. Split from doc/guide/assistente.md on 2026-12-17, past 500 lines;
> the page, the router, the stream, threads, memory and goals stay there, the form of the answer in
> doc/guide/assistente-risposta.md, the tools in doc/guide/assistente-strumenti.md, Registra in
> doc/guide/assistente-registra.md.

## Files

- **The portfolio block** (2026-10-20): pure `lib/utils/assistantPortfolioContext.ts` (`buildAssistantPortfolioContext`, `emptyAssistantPortfolioContext` for the fixtures), printed by `formatPortfolioForPrompt` in `prompts.ts`; the Italian month bounds `getItalyMonthBoundsUtc`/`getItalyMonthRangeBoundsUtc` in `lib/utils/dateHelpers.ts`. The Consulente of Allocazione is its own guide: doc/guide/consulente.md.
- **Suites to run after a change here**: `assistantMonthContextService`, `assistantPortfolioContext`,
  `assistantTargetsBlock`, `assistantPromptBundle`, `cashflowBlock`, `assistantNetWorthDrivers`, `dateHelpers`; the
  rest of the Assistente's suites in doc/guide/assistente.md § Files.

## Context service (`lib/services/assistantMonthContextService.ts`)
- Runs server-side — `adminDb` directly, never the client SDK. `selector.month`: `>0` monthly, `0` year, `-1` YTD, `-2`
  history. A history whose only snapshot is the closing one has no baseline (`start` and `delta` null, a note says why): measured
  against itself it gave the model a change of 0 € nobody measured (2026-12-23). In every period without a baseline
  `allocationChanges` carries the closing values and `absoluteChange` null: from zero, the whole patrimony read as a gain.
- **Every mode must map to its own builder in `stream/route.ts`** — a mode with a prompt builder but no branch silently
  falls through to the monthly builder and is answered on one month of data.
- **`buildAssistantPeriodRangeContext` is the FIFTH builder** (any run of months inside one year: quarters, semesters,
  every periodic email). The `{year, month}` selector cannot encode a range, so its `selector` is the window's CLOSING
  month and the window travels as the first `dataQuality.notes` entry plus `formatBundleForPrompt`'s `periodLabel` —
  never as a new bundle field, which all four other builders would then have to fill.
- **One aggregator per block, not two**: every figure of the BUNDLE comes from a single `buildCashflowBreakdown` call
  per builder, so `Σ expensesByCategory[].total === cashflow.totalExpenses` holds structurally. `transactionCount`
  **excludes transfers**, and a new required bundle field means updating ALL 5 builders (month/year/ytd/history/period range). The
  CASHFLOW 12 MESI block every prompt carries beside the bundle (2026-11, every mode but the budget review since 2026-11-07) is built by
  `buildCashflowBlock` on its own read of the whole history (`fetchCashflowBlockInputs`) and never enters the bundle
  nor the `context` SSE event.
- **Removing an `AssistantMode` ripples past the WARNING checklist in `types/assistant.ts`**: grep `Record<AssistantMode,
  …>` too (`prompts.ts`'s `PERIOD_LINES` is the live site since 2026-11-25).

## Prompt builders (`lib/server/assistant/prompts.ts`)
- `system` is byte-identical across users and requests of that mode — **never interpolate per-request data into it**;
  mode-specific conditionals stay generic and the concrete note lives in `userContent`.
- **`cache_control` is deliberately NOT used** here: cache writes cost 1.25× and only pay off within the 5-minute TTL,
  against sporadic single-user traffic.
- Always include `--- ALLOCAZIONE CORRENTE ---` before the movers section, or Claude hallucinates "unclassified" gaps.
  `formatBundleForPrompt` destructures named fields only — a new bundle field is silently missing unless added, and
  `--- CATEGORIE DI SPESA CONFIGURATE ---` is not redundant: it lists what *exists*, unused categories included.
- **A silent cap in a context builder becomes a hallucinated "N/D"** — an LLM cannot distinguish *absent from the data I
  was sent* from *absent from the world*, and the data-integrity rules then forbid speculation. **Rule: a cap either does
  not exist, or is stated in the text the model reads.** Once a block is exhaustive the system prompt must say so, and
  must tell the model that a missing item means *no spending recorded*, not *no data*. `buildEmailAiPrompt` reuses
  `ASSISTANT_SYSTEM_CORE`: extend the shared core, do not duplicate the guardrail text.
- **`ASSISTANT_SYSTEM_CORE` is shared with `buildEmailAiPrompt`**, so its phrasing about the goals block stays
  conditional: **check every consumer before extending the core unconditionally**, or a surface starts talking about
  data it was never given.
- **Every builder takes the CASHFLOW 12 MESI block** (2026-11; every surface since 2026-11-07): the
  four analyses as their fifth argument, printed after the numeric block and before «Domanda dell'utente»; the chat
  as its seventh, right before «Richiesta utente» with or without a period; `buildEmailAiPrompt` as its sixth, at
  the end of the user turn; `buildRegisterPrompt` as its fifth
  (`string | null`), after the register block and right before «Richiesta utente»; the Consulente's
  strategy after its data block (doc/guide/consulente.md § The run). ONE note over it everywhere
  (`formatCashflowBlockSection`): the block is the whole recorded history whatever the period, a
  period's figures stay its bundle's. `system` is the same with or without it. The route and the periodic comment
  read it through `readCashflowBlockForPrompt` (lib/server/assistant/cashflowBlockPrompt.ts): a
  failed read answers 500 on the stream and sends an email without its AI comment — never a silent empty block.

## The portfolio block — the assistant sees everything (2026-10-20)
- **`bundle.portfolio` is REQUIRED and built by ONE pure function**, `buildAssistantPortfolioContext`
  (`lib/utils/assistantPortfolioContext.ts`), from the documents every builder fetches beside the assets
  (`fetchPortfolioDocuments`: `assetTransactions`, `dividends`, `pensionContributions`) and the period's expenses:
  every held instrument with class, sub-category, ROLE, quantity, value, fee-free PMC and G/P in euro, a bond's final
  premium with its units and gross amount until the day before maturity (2026-12-04, `outstandingPremiumOf`), owner
  (`describeAssetOwnerLabel`), liquidity; the allocation on the Allocazione page's base; the ledger (a fee with its
  spending row prints «commissioni X (già fra le spese)», `feeIsSpendingRow`, 2026-11-12, so the AI never counts it
  twice beside the cashflow block); the dividend
  registry in its two halves and the coupon of every bond held; the pension funds with their contributions by tax
  year and nature and, in a bundle with a period, `paidInPeriod`: the contributions that moved the fund's value in
  the period, by the month they were RECORDED (`valueEffectMonth`: of its date when the value already held it; the rule of Previdenza and of the Panoramica's
  «versati nel fondo pensione»), each with its competence date and the day it was recorded, and one prompt rule —
  take the paid-in out before blaming the market for a fund's change or its class's (owner, 2026-11-16: September's
  contributions recorded in October read as an unexplained October jump of the bond class). Each builder passes its
  months through `portfolioPeriod`, a running year up to today's month («gennaio–novembre 2026») (`assistantMonthContextService.ts`); the portfolio of today carries none;
  and every analysis bundle carries `netWorthDrivers` (2026-11-16, owner: «Il sistema non scompone la variazione»):
  the period's change split as Storico's Driver splits it (`buildAssistantNetWorthDrivers`,
  `lib/utils/assistantNetWorthDrivers.ts`, over `buildMonthlyGrowthDrivers` + `sumGrowthDrivers`), from the snapshot
  before the period to the one it closes on, printed after PATRIMONIO as «DA DOVE VIENE LA VARIAZIONE» with the rule
  «non stimarlo per differenza»; null without both snapshots or across a month with none (the parts would no
  longer add up); each class of «VARIAZIONI ALLOCAZIONE» carries `pension` (2026-11-16): the funds' change in it from
  both snapshots' `pension.byAssetClass` and the contributions recorded in the period split by each fund's
  `composition` (`pensionPaidInByClass`), printed as «› di cui fondi pensione: Δ …, di cui versati …; il resto della
  classe: Δ …» — null when a snapshot does not record the funds' part (old and hand-entered ones); the income
  categories carry their subcategories (`IncomeCategoryBreakdown.subCategories`, only when a row names one) and the
  prompt prints them like the expenses'; the loans; the household (`familyMembers`, `userAge`). `formatPortfolioForPrompt` prints every
  list whole or declares the cut (`PORTFOLIO_LEDGER_ROW_CAP` 300, `PORTFOLIO_DIVIDEND_ROW_CAP` 150, the oldest rows
  dropped, the omission written) — the silent-cap rule above. A bond's rateo among the received rows is called by its
  sign, «rateo pagato con un acquisto, non un incasso» (`receivedLabel`, 2026-12-02). A full portfolio fits in a few thousand tokens.
- **A free question with NO context still gets the portfolio of today** (owner's run, 2026-10-20: with «Nessuno» the
  assistant answered «non c'è il blocco STRUMENTI» to «quali strumenti ho liberi da obiettivi?», because the route built
  a bundle only for a chosen period). `buildAssistantTodayContext(userId)` returns `AssistantTodayContext` — the
  bundle's `portfolio`, `goals`, `targetAllocation`, `targetAllocationSource`, from the same documents and the
  same pure functions as the five period builders (no expenses: the loans' «ultima rata nel periodo» needs a period;
  no snapshot, no cashflow). `formatTodayContextForPrompt` prints it under «=== DATI FINANZIARI: PORTAFOGLIO DI OGGI
  (nessun periodo selezionato) ===» with a line naming what is NOT there (income, outflows, snapshot, comparison between
  dates: «chiedi all'utente di selezionare il periodo, non stimare»); `buildChatPrompt` takes it as its sixth argument
  and uses it only when there is no bundle. The route passes it as `todayContext` to `streamAssistantResponse` and
  sends NO `context` SSE event: the page's tiles are a period's, and «Patrimonio oggi» already stands in.
- **The allocation the model reads is the PAGE's base, never the snapshot's whole patrimony** (owner's decision):
  `partitionByAllocationRole` + `buildHoldings` with the debts (`includeDebts`), tradable + frozen as the base,
  the excluded group listed apart, the fixed cash amount carved out before the other targets apply
  (`toLegacyAllocationResult`'s reading, rebuilt in `buildTargetRows`). Until then the prompt stood the manual
  targets against `currentSnapshot.byAssetClass` — the home, the mortgage and the pension funds included — and
  the model saw «Immobili 22%» on a page that shows no real estate. The snapshot's block stays, renamed
  «PATRIMONIO PER CLASSE A FINE PERIODO», and the system core tells the model which is which; the old
  «ALLOCAZIONE TARGET vs CORRENTE» block on the snapshot is gone. Since 2026-12-02 the block has the user's third level: a row's
  «strumento voluto» (its code) and one «·» line per specific asset, with its weight in the sub-category and «posseduto» or not
  (`listTargetLeaves`, `findLeafAsset`); the sentence that explains them is printed only when there are some. Since 2026-12-03 a holding with leverage says its exposure per
  100 €, and with leverage (or targets above 100) the block compares exposure with exposure (`targetsAreExposure`); without, it reads as before.
- **A goal carries its instruments** (`goals.items[].assignments`: name, ticker, the quota as written — «50%»,
  «273 quote» through `formatOwnerSlice` — and its euro today) **and its id** (`[id …]` on the goal's line: the handle a
  ```goal-proposal block names to MODIFY it). **Every holding says what the goals hold of it** (owner, same day: «vede
  anche gli asset liberi?»): with Goal-Based Investing on, `goalAssignedPct`/`goalFreeEur` on each row («obiettivi:
  assegnato 50,0%, libero 6000 €» / «libero da obiettivi») and `portfolio.goalCoverage` closing the OBIETTIVI block
  («Non assegnato a nessun obiettivo: X € su Y €») — FIRE › Obiettivi' own arithmetic, a property NET of the loan that
  finances it (`lib/utils/goalAssetValue.ts`), a loan never a holding a goal can take; with the feature off nothing of
  it is printed (a feature not in use, never a zero). The free figure is printed EVEN when no goal touches the
  instrument («libero da obiettivi (50.000 €)»): without it the model summed the gross values, found the total short
  of the mortgage and called the data inconsistent (the owner's run, 2026-10-20); the coverage line says the property
  is net and tells it to sum the rows' free figures, not the values.
- **The email gets the block too** (owner's decision): `buildEmailAiPrompt` reuses `formatBundleForPrompt`, so the
  periodic comment reads the instruments and the ledger; `__tests__/monthlyEmailService.test.ts` pins it.
- **Every expense window is an ITALIAN calendar window** (`getItalyMonthBoundsUtc`, `getItalyMonthRangeBoundsUtc`,
  `lib/utils/dateHelpers.ts`): the rows are dated at Italian midnight and Vercel runs in UTC, so
  `new Date(year, month - 1, 1)` filed the 1st of a month under the month before — every row dated on
  a 1st sat in the wrong month for the assistant while Tracciamento had them right. Pinned by
  `__tests__/assistantMonthContextService.test.ts` on ISO instants (green under `TZ=UTC` too).
- **«Entrate» is Tracciamento's figure** (owner's decision): the prompt prints
  `Entrate: X (di cui dividendi e cedole Y; è lo stesso totale della pagina Cashflow)` and the Cashflow tile prints
  Entrate = `totalIncome + totalDividends` with a «di cui dividendi» row — until then the tile printed the income
  WITHOUT the coupons under the same label as the page, and the two disagreed by the month's coupons.
  `cashflow.totalIncome` itself keeps excluding dividends (Σ incomeByCategory === totalIncome).

## The last 30 days (2026-11-30)
- Every mode but Registra and the budget review: the route reads the daily archive's last 30 Italian days beside `readAssistantTurnData`
  and appends `formatDailyBlockForPrompt` (`lib/utils/dailyBlock.ts`) after the CASHFLOW 12 MESI block, under the
  same note — the block names itself («--- ULTIMI 30 GIORNI …»). Three states: the days (net worth, liquid, by
  class); fewer than `DAILY_BLOCK_MIN_POINTS` = 5 days, «troppo pochi»; a failed read, «L'archivio giornaliero non è
  stato letto: usa la storia mensile.» — never a 500. Registra reads no day; the periodic emails get no block. The
  Consulente reads the same block (doc/guide/consulente.md § The run).

## Per-page blind spots

- **The Assistant's cashflow figures changed on 2026-07-29 and again on 2026-10-20** (the Italian month bounds, «Entrate» with the coupons inside); saved threads are prose and are not regenerated (moved here from CLAUDE.md → Known Issues on 2026-09-18: it is this page's blind spot, not a cross-cutting one).
- **The portfolio block is TODAY's, whatever the period** (2026-10-20): the instruments, the allocation on the base, the ledger and the registers describe the portfolio at the time of the question; only the snapshot blocks and the cashflow are the period's. A question about a past month reads today's holdings beside that month's figures — the system core says so.
- **Every message reads the whole cashflow history** (owner, 2026-11-07): the route's
  `readCashflowBlockForPrompt` (every mode but Registra and the budget review: `readAssistantTurnData`, the same read shared with the tools
  since 2026-11-26) reads every expense row up to the Italian end of the month 12 ahead, in every mode but the budget review,
  apart from the period's own read — a period's rows are read twice, and the read grows with the history. Accepted:
  one Admin query per message, off the browser; the block is never cached across messages, so a row confirmed a
  minute ago is in the next answer.
