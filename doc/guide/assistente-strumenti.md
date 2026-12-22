# Assistente — the tools on the data

> **When to open this guide** — whoever touches the tools the Assistente calls on the user's data:
> `lib/server/assistant/tools/*`, the pure queries `lib/utils/{assistantExpenseQueries,assistantPortfolioQueries}.ts`, the tool loop of
> `streamAssistantResponse` (`lib/server/assistant/anthropicStream.ts`), `TOOLS_SECTION` in
> `lib/server/assistant/prompts.ts`, the `computing` status. Split from doc/guide/assistente.md on 2026-11-26,
> past 500 lines; the page, the router and the stream stay there, the form of the answer in
> doc/guide/assistente-risposta.md, Registra in doc/guide/assistente-registra.md.

## Files

- Pure `lib/utils/assistantExpenseQueries.ts` (`totalsBy`, `comparePeriods`, `listRows`, `unknownNames`, `foldName`,
  `queryClockOf`; the caps `GROUPS_CAP` 60, `COMPARE_CAP` 40, `ROWS_CAP` 100).
- Pure `lib/utils/assistantPortfolioQueries.ts` (2026-11-30: `resolveInstruments`, `listTrades`, `dividendTotals`,
  `netWorthMonths`, `instrumentMonths`, `netWorthDays`, `instrumentDays`; the caps `TRADES_CAP` 100, `MONTHS_CAP`
  60, `DAYS_CAP` 120) and `lib/utils/dailyBlock.ts` (the 30-day block, doc/guide/assistente-contesto.md § The last 30 days).
- `lib/server/assistant/tools/`: `define.ts` (`defineAssistantTool`, `AssistantToolContext`, `AssistantToolError`,
  `UNREADABLE`, `AssistantPortfolioReads`), `registry.ts` (`ASSISTANT_TOOLS`, `ASSISTANT_TOOL_DEFINITIONS`,
  `runAssistantTool`; it re-exports `define.ts`), `filters.ts` (the day, the period, the filters by name),
  `instrumentFilters.ts` (the month, the instrument's name, the two «titolo» errors), one file per tool
  (`cashflowTotals`, `cashflowCompare`, `cashflowRows`, `budgetState`, `costCentersState`, `tradeLedger`,
  `dividendSums`, `netWorthHistory`, `netWorthDaily`), `context.ts` (`readAssistantTurnData`, the one read of a turn,
  and `lazyPortfolioReads`).
- Suites: `assistantExpenseQueries` (Rome and UTC), `assistantPortfolioQueries`, `dailyBlock`, `assistantTools`, `anthropicStream` (§ the tool loop),
  `assistantRoutes`, `assistantPromptBundle`, `monthlyEmailService` (the email has no tools), `assistantChatNarrative`,
  and on the `dom` project `useAssistantStreaming`.

## The tools (2026-11-26)

- **One registry; the first five tools** (the portfolio's four: § The portfolio tools): `cashflow_totali` (sums by category, subcategory, type, month or
  centre over any period), `cashflow_confronto` (two periods side by side), `cashflow_righe` (the rows behind a
  figure), `budget_stato` (the Budget page's measure for a year or a month), `centri_di_costo` (the centres as their
  page reads them). A tool is a `defineAssistantTool({ name, description, input, run })` in its own file: the zod
  schema is the one gate, the JSON schema sent to the model is generated from it (no `$schema` key, a `.describe()`
  in Italian on every property, no `strict`). **A later tool is ONE more entry of `ASSISTANT_TOOLS`**, never a
  change to the loop. The types live in `define.ts`, apart from `registry.ts`, so the tool modules and the registry
  form no import cycle.
- **`runAssistantTool` never throws**: an unknown tool, a refused input («Parametri non validi: …»), an
  `AssistantToolError` (an unknown name, with «Esistono: …» listing at most 40; a period ending before it starts;
  an unreadable budget or centres) are an `is_error` result the model can act on; any other throw is logged
  (`[assistant] tool X failed`) and answered «Lo strumento non ha risposto…».
- **The cashflow context is read ONCE per message**, before the first round (`readAssistantTurnData`; the portfolio and
  the daily archive only when a tool asks, § The portfolio tools): the whole recorded
  cashflow is the read the CASHFLOW 12 MESI block already makes, so the block and the tools share it; the centres
  and the budget are read beside it with `Promise.allSettled` — a failure of either is `UNREADABLE` for its tool
  alone, a failure of the expenses is the route's 500, as before. Registra reads none of it (`readCashflowBlockForPrompt`
  as before) and sends no tool. The account is the route's `body.userId` after `assertCanAccessAccount` — the
  owner's, also for a co-owner — never a tool input.
- **The cashflow rules are the app's**: the Italian day (`getItalyDateIso`), transfers never, spending positive,
  income the signed sum, groups keyed by id (`getCategoryKey`/`getSubCategoryKey`) and labelled through
  `resolveDisplayLabels`, a name filter folded (case and accents) and matched against the taxonomy AND the names
  written on the rows, `countsTowardBudget` only under `budgetOnly` and in `budget_stato`, the rows after today out
  unless `includeScheduled`, the history's floor (`cashflowHistoryStartYear`) applied with a `beforeFloorRows` count.
  `budget_stato` measures as the Budget page (`ceiling`, `ceilingToDate`, `scheduled`); `centri_di_costo` groups
  through `groupExpensesByCostCenter`, a refund in no figure, the centres off in settings → `{ enabled: false }`.
- **The loop** (`streamAssistantResponse` with a `toolContext`, every mode but Registra and the budget review): `beta.messages.stream`
  + `finalMessage()`, each round a full request; the assistant turn pushed back whole (thinking blocks included),
  all the results of a round in ONE user message; a `max_tokens` or `refusal` turn runs no call; `pause_turn` is
  sent back as it is, three times at most. **The cap**: `ASSISTANT_TOOL_ROUNDS_MAX` = 8 rounds, or
  `ASSISTANT_TOOL_DEADLINE_MS` = 200 s from the first request (read when a request ENDS, against `maxDuration =
  300`); past either, the calls are answered «Limite di calcoli raggiunto…» as `is_error` for two closing requests,
  then the loop stops — with no text written the answer is «*Non sono riuscito a chiudere i conti…*». **A text that
  ends on anything but `end_turn`** (a pause too many, the cap on the rounds, a reason unknown today) carries `INTERRUPTED_NOTICE`; `max_tokens`, and a refusal with no text, keep notices of their own, and on the
  client a stream that ends without `done` is an interrupted answer (2026-12-22). **ONE `tools`
  list per answer**: never changed between rounds (the thinking blocks are bound to it); no `tool_choice`
  (a 400 on Opus 5.6). Without a context the request is the single `create` of before.
- **The web search is called directly** (`allowed_callers: ['direct']`, owner, 2026-12-22; Rendimenti's report too): by default
  this tool runs inside code that filters its results, and on real calls four of those runs hung for 90 s each — one answer took
  311 s, past the route's 300; directly, the same question took 16 s and Rendimenti's report 48 s instead of 149. The
  Consulente keeps the filter: up to thirty searches a request, and none of its runs hung.
- **The prompt**: `TOOLS_SECTION` («# Gli strumenti sui tuoi dati»), joined by `buildAssistantSystem` after
  `ANSWER_CONTRACT` — never in `ASSISTANT_SYSTEM_CORE`, which Registra and the emails read. Static: no date, no name.
- **The status**: `onStatus('computing')` before the tools run, `'writing'` again at the text that follows; the
  wait reads «Faccio i conti sui tuoi dati…» / «Controllo le cifre…» whatever the reading, and comes back under an
  answer already begun (as the web search's). The route logs `[assistant] tools: N calls, R rounds, S s` for every
  answer that could call them, zero included: the measure of the first weeks. Since 2026-11-30 the line ends with
  the calls grouped by name in the order they first came — `(operazioni_registro×1, cashflow_totali×2)` — from the
  loop's `toolNames`.

## The portfolio tools (2026-11-30)

- **Four more entries of `ASSISTANT_TOOLS`**, after the five: `operazioni_registro` (the ledger's buys, sells and
  adjustments in a period, by instrument and type; each row's euro price, value, fees, taxes, the statement's
  total, a sale's realised result, a bond's rateo signed by the cash it moved — `accruedEur`, 2026-12-01; the totals of EVERY matching row, the list capped at `limit` ≤ 100),
  `dividendi_cedole` (dividends and coupons by payment day, grouped by instrument, month, year or kind; gross,
  withheld, net; a bond's rateo a negative row of kind «Rateo»; **received** — paid up to today — and **announced** always two figures; notes for rows in a
  currency without their euro amounts and for provisional inflation-linked coupons), `patrimonio_storia` (the
  month-end snapshots between two months, at most 60: net worth, liquid, by class; or one instrument's quantity,
  unit price and value), `patrimonio_giorni` (the daily archive's last 1–120 days, the same two shapes). Their
  descriptions say «titolo» for a security — in the prompt «strumenti» are the tools.
- **Read lazily, once per request**: `context.portfolio()` keeps the PROMISE of one `Promise.all` of assets,
  trades, snapshots (`assetAdminRepository`) and dividends (`getAllDividends`), started by the first tool that asks
  — the calls of a round share it, a message that asks no portfolio tool reads nothing; `context.daily(from, to)`
  keeps one promise per window over `readDailyPoints`. A rejected promise leaves its memo: the next call reads again.
  `patrimonio_giorni` reads the portfolio only when an instrument is named.
- **The dummy snapshots** follow the user's preference (`includeDummySnapshots`, from the route's preferences,
  default false), as the message's bundle reads them.
- **A name**: folded (case, accents), equal to an instrument's name, ticker, ticker before its exchange suffix
  («MOND» for «MOND.DE», the owner's collaudo of 2026-11-30) or display ticker, else contained in a name; nothing found → «Nessun
  titolo si chiama «X». Esistono: …» (the first 40); two where one is wanted → ««X» corrisponde a più titoli: A, B.
  Scegline uno.». The period's error is the one every tool with a period shares (`assertPeriod`, `filters.ts`): «Il periodo finisce
  prima di iniziare.».
- **The prompt** (`TOOLS_SECTION`): the first sentence names the ledger, the dividends and the net-worth history;
  the closing reads «non nominare mai queste funzioni di calcolo nella risposta (i titoli e i conti dell'utente
  invece si nominano)»; one sentence: received and announced dividends never summed as received.

## Per-page blind spots

- **The tool results are not saved with the thread**: a follow-up asks again.
- **A renamed category filters by its current name and by the name still written on its old rows.**
- **The web search's `max_uses` is per request**: an answer of several rounds may search more than three times.
- **Between two tool rounds the model may write nothing**: the wait line is all the user sees.
- **The rows ahead are read up to twelve months** (the block's read): `includeScheduled` sees no further.
- **A request in flight is never cut by the deadline**: it is read when a request ends.
- **Prompt caching across the rounds is off**: each round re-sends the system and the data block; the log line is
  what a later change is measured against.
- **No history floor set → no floor** for the tools, as for the CASHFLOW block, while Cashflow › Analisi starts at
  `DEFAULT_HISTORY_START_YEAR`: on such an account a tool total may include years Analisi does not show.
- **The cap's count**: eight rounds run their tools, the next two requests get «stop» — eleven requests at most.
- **No ceiling on the input tokens of one answer**: a long thread replayed through eleven requests is sent eleven
  times, each with the tool results gathered so far; nothing counts or cuts it. The log line is the measure.
- **`budget_stato` counts the rows in the calendar inside `spent` and names them in `scheduled`** — the tool's
  description says so — while Cashflow › Budget prints what is booked up to today with «+ N € in calendario» beside
  it (2026-11-27): the page's figure is the tool's `spent` − `scheduled`. An annual line asked for a MONTH is
  summed by `getMonthlyActualsForItem`, a function of `budgetUtils.ts` the page itself does not call.
- **The figure is the code's, the words around it the model's** (the owner's tour, 2026-11-26: four answers right to
  the cent): the model may still paraphrase a window or a row's date loosely — «up to today» for a total that
  includes the rows still scheduled, a row's day read one off. The tool result is right; the prompt does not police it.
- **The realised result is fee-free** (the sale's price against the average cost), the fees a column apart.
- **An adjustment has no total**: its quantity is the new position, its price the new average cost.
- **A deleted instrument's trades read «Strumento eliminato»** and it cannot be asked by name.
- **The pension contributions have no tool**: the fund's value is in the snapshots, its contributions are not asked.
- **The days start at the archive's first day**: before it `patrimonio_giorni` has nothing, and says so.
- **«Incassato» is by the payment DAY**, not the ex-date: a dividend paid tomorrow is announced today.
- **A foreign dividend without its euro amounts counts at its native amount**, as everywhere in the app; the note
  says how many.
- **A trade's price is the ledger's**: an inflation-linked bond's as it was typed, not re-indexed.
- **What has no market price has no unit price** (accounts, pension funds, property, loans): only the value.
- **A day is checked against the calendar, a month by its shape only**: `operazioni_registro` and `dividendi_cedole`
  take the cashflow tools' `isoDay` (no «2026-02-30»), `patrimonio_storia`'s `isoMonth` is a pattern, so «2026-13»
  passes and is compared as text — at worst a window with no snapshot past December, never a wrong figure.
