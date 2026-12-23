# La nota del mese: la regola, il lavoro che la scrive, la lettura e la modifica

> **When to open this guide** — you are editing `lib/utils/monthShock.ts` (which «scossoni» a closed month holds) or
> `lib/utils/monthNoteNarrative.ts` (their Italian sentences), the cron `/api/cron/month-notes`, `lib/server/monthNote*.ts`,
> `lib/utils/monthNoteText.ts` (the two prompts and what is kept of their answers), `npm run month-note`, or how a note is
> read and changed (`lib/utils/monthNoteView.ts`, `components/month-notes/`, `/api/month-notes/[period]`). Since
> 2026-12-20 the note is WRITTEN, into a store of its own; since 2026-12-21 the client can read and change it, and Hall of Fame
> shows it (doc/guide/hall-of-fame.md), and since 2026-12-22 Storico too (doc/guide/storico.md): the whole series is implemented. The Driver it is read on is `doc/guide/storico.md`.

## Files

- **The rule**: `lib/utils/monthShock.ts` — `detectMonthShocks(input)`, pure, the `SHOCK_*` thresholds, the types of
  its input and result. The caller gathers the two snapshots, the Driver's two readings (`meter.measure`,
  `meter.marketByAsset`), the assets, the cashflow rows from twelve months before to the month's end, the whole ledger.
- **The sentences**: `lib/utils/monthNoteNarrative.ts` — `describeShockHeadline` (month and largest jolt),
  `describeShockDetail` (what it is made of, or where to look), `describeShockAlso` (the houses bought, then the other jolts),
  `describeShockClause`, `describeShockMonth`, `describeMarketFact` and `describeMarketFactSource` (the press). Every figure comes from the result; the words are fixed and rendered at READ time.
- **The job** (§ Il lavoro): `app/api/cron/month-notes/route.ts`; `lib/utils/monthNoteSchedule.ts` (which month, which days);
  `lib/server/monthNoteReader.ts` (one month of one account as the rule's input), `monthNoteModel.ts` (the two calls),
  `monthNoteService.ts` (read → rule → model → store), `monthNoteStore.ts`; `lib/utils/monthNoteText.ts` (pure: prompts and
  checks); `types/monthNote.ts`; `scripts/monthNote.mts`. Tests: `__tests__/monthNote{Schedule,Text,Reader,Model,Store,Service}.test.ts`,
  `__tests__/cronMonthNotes.test.ts`.
- **The reading and the changes** (§ Leggere e cambiare una nota): `lib/utils/monthNoteView.ts` (pure), `lib/services/monthNotesService.ts`,
  `lib/hooks/useMonthNotes.ts` (`useMonthNotes`, `useMonthNoteActions`), `components/month-notes/{MonthNoteReading,MonthNoteDialog}.tsx`,
  `app/api/month-notes/[period]/route.ts` over `monthNoteStore.ts`. Tests: `__tests__/{monthNoteView,monthNotesRoute,monthNotesService}.test.ts`,
  `__tests__/{useMonthNotes,monthNoteDialog}.test.tsx`, on the notes of `__tests__/fixtures/monthNotes.ts`.
- **What they share**: `lib/utils/median.ts` (0 on an empty list; also `spendingReview.ts` and `budgetReview.ts`, where
  each had its own until 2026-12-19) and `GrowthDriverMeter.marketByAsset` (`growthDrivers.ts`).
- **Tests**: `__tests__/{monthShock,monthNoteNarrative,median}.test.ts` on the stories of
  `__tests__/fixtures/monthShockStories.ts` — one invented household, one December per story, built through the REAL
  meter, so a change to the Driver that breaks the rule goes red here.

## La regola

Five jolts, each on a base of its own; at most three per month, the largest first; an ordinary month has none.

| Jolt | Fires at | On |
| --- | --- | --- |
| `market` | ±7% of the base AND the larger of 1.000 € and 1% of the previous net worth | instruments whose price updates by itself (`requiresManualPricing` leaves out the others, an ETF with the update off too); the base is last month's value plus the month's NEW money for the days it was invested |
| `spending` | the larger of 5.000 € and 1% above the typical month, AND at least its double | `fixed` + `variable` rows against the median of the last 12 months, from the first that holds one; 3 at least |
| `income` | the same | `income` rows, their own history |
| `property` | the larger of 5.000 € and 5% of its value | one per property, beyond its transfers |
| `unexplained` | 5% of the previous net worth | what is left of the month |

Thresholds are compared in cents: `0.07 × 20.000` is 1400,0000000000002 in floating point.

- **The identity.** `Δ = savings + market − taxes + pension + debtPrincipal + properties + unexplained`
  (`MonthShockParts`), whatever the month. The Driver's «altre» is NOT the unexplained part: a mortgage closed with the
  price of a sale reads there as `+mutuo` against an equal and opposite «altre».
- **Not read at all** (`skipped`): a pair of snapshots that is not one month apart, a dummy one, a previous net worth
  that is not positive. Before `cashflowHistoryStartYear` only market and property are read, and those months are not in
  the median: in the first three months after it no spending or income jolt can fire. Without `byAsset` on both snapshots
  (an unmeasured market) only spending and income are.
- **A property SOLD** — its value went to zero and a transfer of the month left it — counts the equity: the debt that
  closed comes off, the principal its instalments repaid does not count twice; the deposits received in the twelve
  months before and the works paid into it in the month go into the registered value and the price. What is paid INTO
  the property is deposits given back when it is the amount of some of them, or the double; works
  otherwise (`depositsOf`). **A price the transfers do not tell alone** (2026-12-20, `settleSales`) is read against what the
  ACCOUNTS do not add up to, never the instruments, the funds, the other properties or their loans. The loans linked to no house and
  closed in the month go into the price of its one sale, when no loan names that house and they explain the accounts to
  within a tenth (`SHOCK_DEBT_MATCH_SHARE`). A sale at least 20% below its value (`SHOCK_SALE_DOUBT_SHARE`) while the accounts
  hold, with no row, half of what it misses or more (a deposit of the month, the rest typed by hand; never a purchase settled on no account, nor the month's tax) is not told, and its move
  joins the unexplained part. Any other gap leaves the sale as its rows tell it. **One NOT
  sold counts its gross value alone** (owner, 2026-12-19: a debt corrected by hand is not a revaluation; it stays
  unexplained); its registered value is last month's plus what the month's transfers moved on it. Skipped when it was not there a month ago (a property typed in by hand is unexplained), when a loan financing it was born in the month, or grew by at least half of its rise (`SHOCK_LOAN_FINANCED_SHARE`).
- **Blocked** — neither property nor unexplained told: a legacy `outstandingDebt`, a property's dated effect still
  waiting at the month's end, a loan row with no asset today, a row of the previous snapshot worth something whose asset
  is gone, a transfer on a property changed after the photo that held it.
- **The photos rule over the dates** (`gapsOf`) for the savings, the principal, the properties and the unexplained part;
  the two jolts of the cashflow are told by the rows' own date, as Cashflow shows them. A row typed after the photo of its month is in the NEXT photo: its
  money moves with it (`missing`, `carried`), only a row that moved an account counts, and a sale is told in the month
  whose photo first holds its deed. One typed after both photos is in neither. One changed after its photo
  (`updatedAt`) moved the account by an amount nobody knows: its whole amount is allowed for before the unexplained part
  is told. A trade dated before the month and
  written or corrected between the two photos, or dated in the month and written after this one, silences the unexplained part. The market leaves out the
  INSTRUMENT of a trade of the month written after the photo, and is silent only when those left out weigh more than 10%
  (`SHOCK_UNREAD_MAX_SHARE`; 2026-12-20); a trade on an instrument priced by hand changes nothing there.
- **The market is the meter's**, instrument by instrument, never a live price; a split is no market there
  (doc/guide/registro-operazioni.md § A split is told by its cost).
- **The new money counts for the days it was invested** (owner, 2026-12-20; `newMoneyOf`): 50.000 € of the 30th are
  3.226 € of base, so they do not dilute a fall they never saw, and a switch from one fund to another weighs the days
  between its two trades. The base is never less than the most the month's trades held at once: a first purchase of
  90.000 € of the 30th on 10.000 € held would read a fall of 10% as −63%.

**The sentences** name no gender for a property (owner, 2026-12-19): «vendita di Casa a 145.000 €, 15.000 € sopra il
valore registrato (130.000 €)», «il nuovo valore di Casa è …». The detail names two instruments or three categories at
most, each at least a quarter of the jolt. The unexplained part says where to look (accounts, loans and properties ·
the instruments and the ledger · Previdenza), never a why.

- **The houses BOUGHT** (`purchases`, 2026-12-20) are a fact beside the jolts, never a jolt: they open the line «Nello
  stesso mese: acquisto di Casa nuova; …» and are among the facts the model reads. Told on three signs together: a loan
  financing the house born between the two photos, a value at least doubled (`SHOCK_PURCHASE_MIN_RISE`), a transfer onto
  it in the month or the twelve before. Silence rather than a wrong «acquisto».
- **What the result says of itself** (2026-12-20), so that the prompt does not pass an estimate for a measure:
  `isMarketMeasured` (false = the market is the month's residual), `isRestRead` (false = the unexplained part says
  nothing), `rowsShift` (the euros that spending and income, told by date, and the savings, told by the photo, disagree by).

## Il lavoro

- **The cron** `/api/cron/month-notes`, `0 21 * * *` UTC (the same Italian day, an hour after the spending review): on the
  first three Italian days of a month it reads the month just closed for every account, one after the other. It does
  nothing at all after the third day, with `NEXT_PUBLIC_ASSISTANT_AI_ENABLED=false` or with no `ANTHROPIC_API_KEY`, and skips the
  demo (owner: no job, no note). It stops CLAIMING accounts after 200 s of its 300 and logs how many it left.
- **Once per month** is the emails' ledger, `emailDeliveries` with the kind `month-note` (doc/guide/email-pdf.md): a written
  note and a quiet month confirm it; a missing snapshot, a failed text, a search still pending or a throw releases it for tomorrow. After the
  claim the route looks for the note itself: one written by a run whose confirm failed is never written over, since
  the user may have edited it.
- **Three attempts, one a day.** A text that fails its checks on days 1 and 2 writes nothing. A search that
  FAILED (a throw, a deadline, an answer cut short, a broken search, a clause the checks refuse: `'failed'`, which is not
  «nothing found») keeps the good text: the note is written with `marketFactPending`, the month freed, and the next day the
  search ALONE is asked again (`completeMarketFact`) — never on a note its user has edited or removed. On day 3 it closes
  with what there is: without the text, `origin: 'app'` — the code's
  lines, no market sentence, no AI label; without the search alone, no market sentence.
- **Every request has a deadline** (2026-12-20): 40 s the prose, 50 s the search, the retry included, raced in `answerWithin`;
  the probes' whole calls took 4 to 11 s (2026-12-20, the dev server's log); on Sonnet 5.6 the prose 5–7 s, the search 6–10 s (2026-12-22). The SDK's own `timeout` is ten minutes: past 300 s the function dies with no note, no
  release and no log line, and on day 3 the month is lost.
- **The store** `monthNotes/{ownerUid}/months/{yyyy-mm}` (`MonthNote`): written by the server only, read by whoever can access
  the account (`firestore.rules`). It holds the FACTS, not the lines: headline and details are rendered at read time. The
  model's words reach this one place, never `monthly-snapshots.note` nor Hall of Fame's notes: the written exception
  to «the AI never writes» (owner, doc/guide/assistente.md).
- **Two calls** to Sonnet 5.6 (`MONTH_NOTE_MODEL`, adaptive, `high`), both read only on `end_turn`. **The prose**: no tools; kept by
  `readMonthNoteProse` when it is one to three sentences, 400 characters at most, with no figure (digits or words),
  Markdown, list, link or world event (`MONTH_NOTE_WORLD_WORDS`). A name the user gave («Trilocale 2», `namesIn`) is blanked
  before the checks, and a number of a name passes after a word of the same name («S&P 500» of «Vanguard S&P 500 UCITS
  ETF», never «2 case» for «Trilocale 2»). **The fact**, only when the month's LARGEST jolt is the market: web search, two at
  most, on `MONTH_NOTE_NEWS_DOMAINS`; asked once per run, month and direction, and shared by every account of the run; and only when the
  SHARES made at least half of the jolt, the same way (`marketFactDirection`): with the crypto down and the funds up,
  «le borse sono scese» would be false.
  Code lays it inside «È il mese in cui …»: a coincidence, never a cause.
- **The source is an address the code verifies** (owner, 2026-12-20). The model writes the clause and, on the line under
  it, the address of its source; `readMarketFactAnswer` keeps the fact only when the search of that same answer returned
  exactly that address and its host is on the list. The API's citations were the first design and never came: asked
  for one bare clause, the model cited nothing, with the results filtered by its code and without
  (`allowed_callers: ['direct']`, kept so that it reads the addresses themselves). Then 15–120 characters
  (the prompt asks for 110: `MARKET_FACT_ASKED_MAX_CHARS`; good clauses were thrown away for one letter, 2026-12-22), no figure, no word
  about the reader, and ONE form (`saysTheMarketsWent`): the markets open the clause and their own verb says at once that
  they went the month's way, with a cause right after it (`GOES_ON`: «hanno perso il timore dei dazi» is no fall), and no «ma», «poi», opposite verb,
  second market, other month or outlet's name in the rest. Words of direction looked for anywhere were
  the first two versions, and read the cause's: «il calo dell'inflazione ha spinto le borse» passed in a month of falls.
  A clause that tells a STRETCH of the month («tra la seconda e la terza settimana», «fra lunedì e venerdì») is refused too
  (`PART_OF_MONTH`, 2026-12-22): «È il mese in cui …» would tell it as the whole month. Its limit: it reads any «tra X e Y»
  whose two ends are an order or a day word, so a good cause in that shape is lost as well («tra le prime tensioni e le
  ultime notizie»).
  A refused clause is a failed search, so it is asked again the next day; only the model's «NESSUNO» closes the month.
- **One host that refuses the crawler fails the whole search** with a 400 that names it: `reuters.com` and `apnews.com` do
  (2026-12-20), so they are not on the list; `euronews.com` took their place (owner). Try a new host with one real call.
- **What it costs** (measured 2026-12-20, about 0,20 $ for all the probes): the prose 0,007 $ (640 tokens in, 490–570 out), the
  fact 0,05–0,06 $ (20–24 thousand tokens in, one search). Every answer logs `[month-note] usage: …`; a fact dropped
  logs the answer, which is about the press and holds nothing of an account.
- **By hand**: `npm run month-note -- <email> <yyyy-mm>` prints the jolts and the headline (no model, no write); `--yes` SPENDS and
  writes, `--replace` writes over an existing note, `--port=`. It speaks to `localhost` alone and the route's POST answers a
  development server only, 404 elsewhere (owner, 2026-12-06: no new public surface). It has one attempt, so a failed
  text writes the `'app'` note on a month with none; over a note that exists a failed request writes nothing, and a month that reads no jolt any more answers `stale`
  and keeps its note: a row was corrected, or an instrument deleted since. `--remove` takes it away (`removedAt`, the document stays). `npm run dev` writes on the database of `.env.local`, which may be production: every result names the
  database, and a write on one that is not the emulators is refused without `--real`.

## Leggere e cambiare una nota

(2026-12-21; the owner's decisions of 2026-12-05 and 2026-12-06)

- **What is whose.** `toMonthNoteView` renders the headline, the detail and «Nello stesso mese» from the facts, at read
  time: the code's, never editable. The BODY is the model's text followed by «È il mese in cui …»; «Modifica» opens on it
  and what the user saves takes its place (`editedText`; the model's text stays in the document).
- **Four eyebrows, the same for every member of the account** (`editedBy` is stored, never printed): «Scritta dall'AI» ·
  «Scritta dall'AI, testo cambiato» · «Rilevato dall'app» · «Rilevato dall'app, con una nota». Only the first wears the AI's
  accent (DESIGN.md → The AI-Accent Rule). The accessible name follows who wrote the note first, for good:
  «Nota dell'AI su …», «Nota dell'app su …».
- **One unreadable note never takes the page down** (2026-12-23): a note stored without a field the code takes for granted
  (`facts`, `shocks`, `movers`, `rows`) is skipped by `toMonthNoteView`, the others stay, and the console names its year and
  month, never its content; a removed one is skipped first, silently. The app writes none like it.
- **The source follows its sentence**: «Fonte: <dominio>» stays while the body holds the market sentence word for word; an
  edit that drops or touches it drops the source.
- **Nothing at all** in demo and with `NEXT_PUBLIC_ASSISTANT_AI_ENABLED=false` (`isMonthNotesShown`): the client does not read,
  the route answers 403.
- **The three writes**, `PATCH` (1 to 600 characters, trimmed: an empty text is a removal, not an edit), `DELETE`, `POST` on `/api/month-notes/[period]`: the owner or a
  member of the account, each in a transaction, the last one wins. Only the last text is kept, with who and when: no history.
  Removal asks no confirmation, the toast is the way back; it is soft (`removedAt`, `removedBy`): the job never writes the
  month again and `POST` takes it back. A removed note cannot be edited (404). `assertNotDemo` is spelled out in each
  handler, not in a helper they share: `__tests__/demoGuard.test.ts` reads the handlers one by one.
- **The cache**: `['month-notes', ownerId]`, persisted (doc/guide/cache-persistita.md). The server answers first, then the cached list is
  patched and reread behind; a refusal patches nothing and rereads too, because the note may be gone or the write may have
  landed after its deadline.
- **The dialog keeps itself open while a write is in flight** (`dismissible`, doc/guide/dialog.md): its failure has nowhere else to
  speak. So a request ends by itself after 20 s (`WRITE_TIMEOUT_MS`; an expired token is renewed first, under Firebase Auth's own
  limit) and the text is still in the field.
- **A write that lands after its deadline is told as failed, then recovered from the reread**: the same text can be saved again, and closing
  on a note that went away offers «Annulla» all the same, from the editing too. Not after a refusal alone (`mayHaveLanded`): there the
  note went away by another hand. With no network the dialog names it (`unavailable`). If the write lands after the reread too, the list stays old until the next one; and a
  removal told as failed offers no «Annulla» when the dialog was closed before the reread came.
- **The dialog holds the last note it was given**: the host's `view` turns null as soon as the cache drops the note, here or from
  another member. While reading, it then says «Questa nota è stata rimossa.» and offers no write; while editing the text stays and
  «Salva» is refused («Questo elemento non esiste più…»). It does not clear it in `onExitComplete`, which also
  comes when a rotation swaps the drawer for the dialog: the text being typed went with it. «Modifica» seeds the text again, from
  what the note holds at that moment.
- **The second click of a double one that began elsewhere is ignored** on «Rimuovi», «Chiudi» and, since 2026-12-22, «Modifica»: a double click on
  «Annulla» or on «Salva» landed on them, since the reading footer takes the place of the editing one. One that began on the same button is a retry, and
  counts, until the window starts leaving: from then on a click on any of the footer's writes is dropped.
- **A host** passes the note's `view` and `seed`, its name for the eyebrow, and `returnFocusTo`: the opener while the note exists, an
  element that stays once `view` is null, or after a removal the focus falls on `body`. `open` is the page's own state, never tied to
  `view`: a dialog closed by the page loses the text being typed and the «Annulla» of a late removal. It wraps the dialog in `RowActionsHold` with the notes' query.

## Storico

The ring on the Evoluzione curve, the tooltip's block and Dettaglio › Note's list and dialog: `doc/guide/storico.md`.

## Per-page blind spots

- **A «Rimuovi» that failed without network leaves its «Annulla» pending** until a save goes through or the window opens again: if another
  member removes the note meanwhile, «Chiudi» offers an «Annulla» that brings it back (known since 2026-12-21, left so on 2026-12-22).
- **A «Rimuovi» that timed out could still land after a «Salva»** (the server's `removeMonthNote` checks no version): the note just
  saved goes away with no «Annulla». It takes a removal in flight for longer than the 20 s of the client and the typing after it.
- **A removed note comes back only from the toast**, for ten seconds («Riprova» gives ten more when the undo fails); there is no list of
  the removed ones. After that, `npm run month-note … --yes --replace` writes the month afresh.
- **`--replace` starts the note afresh**: it drops a person's rewrite, or brings a removed month back, and does not say so.
- **A co-owner's change shows after the reread**: until then this browser holds the copy it read last.
- **The words under «Scritta dall'AI, testo cambiato» may be wholly the user's**, and a figure typed there is not checked against
  the app's lines above it.
- **A house is not told as bought** when it was paid with no mortgage (its rows read as a deposit's), when its deposits
  had passed half of the price, when the mortgage paid all of it with no transfer, or when a photo lists no asset.
- **A quiet month leaves a ledger row and no document**: «no note» does not say whether the month was read.
- **No note at all for a month** whose account was left out on all three days, or whose snapshot was written after the
  third, or whose read failed on the third: only the command, from a development server, writes it.
- **A note does not follow later corrections** of its month's snapshot or rows; `--yes --replace` writes it again. A month read as quiet on
  day 1 is closed: a row of that month typed on the 2nd or the 3rd is not seen.
- **The checks refuse good texts too**: an index with a digit that is no given name, a cause brought in by words not on the list, a clause that opens with
  the cause («i dazi hanno affossato le borse»), tells a month of two halves, or uses a market verb not on the list. Three refusals leave the `'app'`
  note, or the note with no market sentence. The lists are no grammar: a world event by a name they do not hold passes in the prose, and a
  turn told in words not on the list passes in the clause, whose own verb is always the month's.
- **The prose's direction is not checked**: the model receives the signed parts (the market of the jolt apart from what it does not
  count, pension funds and hand-priced instruments, 2026-12-20), and a sentence that got one wrong would
  stand under the code's right figures.
- **A wrong link between two true facts passes**, and so does a small number in words («il doppio», «tre volte»): the
  model's sentence is labelled as the AI's, and the figures above it are the code's.
- **The direction is the account's**: one share that fell in a month of rising markets asks the press why they fell; the
  prompt lets the model answer that no source says so.
- **With a slow API the last accounts of the run are always the same**: the order does not change from day to day, and
  about five notes that each wait for their deadline fill the 200 s.
- **The address is verified, the clause is not**: that the page says what the clause says, and of that
  month, is the model's word.

- **A sale whose debt takes the whole price** has no transfer, so no price: it reads as unexplained. So does a property
  typed to zero by hand, even after a deposit of months before (owner, 2026-12-20: the price is recorded nowhere).
- **A sale price is the transfers' alone** when the accounts say nothing against it (a deposit of the month, the house
  typed to zero and the rest of the price nowhere), when another gap of the accounts hides the debt, with two sales
  and a mortgage linked to neither, when the deposit and the debt already make 80% of the value, and in a month whose unexplained part is not read (a late trade, a row
  changed after its photo, a month before the cashflow's first year).
- **A full-price transfer with the mortgage zeroed by hand** in the same month adds the debt to the price: a gap of
  that size can be any other.
- **A true sale 20% or more below its value is lost** beside as much as half of that difference typed by hand on an
  account: it joins the unexplained part, which may then stay under its own threshold and say nothing.
- **A personal loan typed to zero** in the month of a sale whose house no loan names goes into the price.
- **Works of the very amount of a deposit** read as that deposit given back, and a part of one given back as works:
  registered value and price are both off by it, the difference is right.
- **Money of the last days falls whole and weighs little**: 50.000 € held and 50.000 € bought on the 30th, all down by 4%,
  read −7,5%. **Money taken out early stays in the base**: half sold on the 2nd, the other half down by 10%, reads −5%.
- **A deposit older than twelve months** is outside the rows read: price and registered value are both short of it.
- **A new loan whose money reached no account** — the life policy Compravendita finances, which writes no premium row
  on purpose (doc/guide/compravendita.md, «The policies») — reads as unexplained, by the premium.
- **A touch that moves no money silences too**: renaming a category or editing a note rewrites `updatedAt`, and the row
  does not say what changed. The unexplained part may stay untold, and, after a touched deposit, a property's sale.
- **The market of a month with a small late trade** is short of that instrument, by its own market.
- **An instrument deleted since** is outside the market jolt: its type is not known any more.
