# Stati: caricamento, vuoto, zero, errore

> **When to open this guide** — anyone touching `lib/utils/statesNarrative.ts` (`AbsenceKind`, `resolveSurfaceState`, `describeReadFailure`, `describeLastSuccessfulRead`, `describeFreshness`), `lib/utils/freshness.ts` + `lib/hooks/useFreshness.ts` (the «old but present» reading), `components/ui/{skeleton,empty-state,error-notice,tile-grid-skeleton,verdict-skeleton}.tsx`, `components/ui/sonner.tsx` (the severity of a toast), or wiring a loading · empty · zero · failed branch on any surface. `AGENTS.md` keeps the stub with the essentials; here is the full rule. File: § *Files* below.

## Files

Moved here from `CLAUDE.md` → *Key Files* on 2026-09-19.

- **Stati**: `lib/utils/statesNarrative.ts` (`resolveSurfaceState` = the one wait/failure decision), `components/ui/{skeleton,empty-state,error-notice}.tsx`, `components/ui/sonner.tsx` — doc/guide/stati.md
- **The fourth reading** (2026-09-29): `lib/utils/freshness.ts` (`resolveFreshness`), `lib/hooks/useFreshness.ts`, `describeFreshness` in `statesNarrative.ts`, the `freshness` prop of `components/layout/PageHeader.tsx`; the persisted cache behind it in `lib/constants/persistCache.ts` (doc/guide/cache-persistita.md); `e2e/freshness.spec.ts`

## Stati: caricamento, vuoto, zero, errore

- **An absence has three names, and they are not interchangeable** (DESIGN.md → The Absence-Has-Three-Names Rule):
  `missing` (nothing recorded) · `zero` (something is, and it is zero) · `failed` (the read did not happen). The
  `AbsenceKind` union in `statesNarrative.ts` exists so a component cannot collapse them into a boolean.
  The Panoramica's «nothing recorded» (2026-12-14): «Non hai ancora registrato nessuno strumento.», «Nessuno strumento
  registrato.» and «Nessun movimento registrato.», gated on payload flags that are `false`/`0` only when the server read
  them — an absent flag (an older summary, a failed probe) renders today's page (doc/guide/panoramica.md).
  **The action of an absence belongs to the surface that owns the thing** (2026-12): Tracciamento's empty PERIOD
  draws one ghost button «Aggiungi una voce» (`EmptyPeriodAddButton`, the `cashflow:add-expense` event, drawn by
  `emptyAction` on the feed and the table ONLY with no filter active — a filter with no match keeps its own sentence,
  «Nessun movimento passa i filtri applicati…», and no button); a PAGE that only reads the missing thing carries ONE
  link under its verdict — «Apri lo Storico» on Rendimenti (the account holds < 2 snapshots) and on Hall of Fame (no
  records), «Apri Patrimonio» on Allocazione (no assets) — never the owner's action itself. The three links share
  `EMPTY_OWNER_LINK_CLASS` (`components/ui/empty-state.tsx`: 44px high on a phone, the compact 32px from `desktop:`),
  held by `__tests__/emptyOwnerLinks.test.ts`; the Primi passi screens (doc/guide/primi-passi.md § Stati vuoti).
- **A costume may draw beside an absence and in a wait, never in place of either** (2027-01-01, temi.md § Il costume): 64px on the left of
  `EmptyState`'s words, which do not change; a drawing at the right of the verdict's bars of `TileGridSkeleton`, from `tablet:` up, inside the one
  `role="status"` and `aria-hidden`. In a theme without a drawing `EmptyState`'s DOM is what it was, and the skeleton's bars stand alone in a row. «Measured zero» and `ErrorNotice` keep their form in every theme.
- **`resolveSurfaceState({ loading, failed })` is the ONE decision on which of the four states a surface is in**, and
  `loading` wins over `failed` because React Query re-enters `isLoading` while it retries — a retry is an attempt, not
  a verdict. What it exists to stop is `loading || !data`, the collapse that made the Panoramica pulse **forever** on a
  failed read (fixed 2026-09-01); the E2E probe that catches it asserts the skeleton's `role="status"` is GONE once the
  alert is up.
- **An additive reading with its own fallback is not part of the page's gate** (2026-11-30): the daily archive on the
  hero's «3M» and in Rendimenti's «Sui giorni» — pending or failed, the surface shows what it showed before (the monthly
  line, the monthly tile), never a skeleton or an error state for the page.
- **A page may load in two stages: the answer, then the grid whole** (2026-12-28, Patrimonio, `lib/utils/patrimonioStages.ts`):
  the verdict as soon as ITS reads are in, `TileGridSkeleton verdict={false}` under it until the tiles' are — never a state
  per tile. Three rules: the stage is ONE pure function of the loading flags, and a read it leaves out is named there with its
  reason (Patrimonio's trades: the tile says it is reading them); the verdict is the same node in both stages
  and nothing in it moves (what arrives with the tiles keeps its room, `invisible`); a control live in the first stage is
  not taken back in the second. Worth it only with a measure (doc/guide/velocita.md). The first stage of Storico and Analisi is the server's summary,
  used only while their reads load (2026-12-29, doc/guide/storico.md and cashflow-analisi.md § The summary stage); the
  Panoramica's is in the HTML, before Auth (2026-12-30, panoramica.md § The figures in the HTML).
- **A wait that holds only the NEXT step is said on its control, not by a skeleton** (2026-12-27): Compravendita opens
  without the expenses and «Avanti» on the house screen reads «Leggo i movimenti…», disabled, with its sentence in the
  status line; a screen that cannot be drawn without them keeps the path's skeleton (doc/guide/compravendita.md).
- **A failed read is checked BEFORE the empty branch, always.** Every query in this app defaults to `[]` or
  `undefined`, so a dropped connection is byte-identical to a new account — and the empty branch would then print a
  verdict about a set that was never read («non hai nessun centro di costo», to someone with eight).
- **A list the server did not answer is a failed read** (2026-12-29, `readList`, `lib/services/readList.ts`): after about ten seconds without the server
  Firestore's `getDocs` resolves from the browser's own copy. On a browser that never read those rows it is EMPTY, and every page said «nothing recorded»
  to an account full of rows; after a visit to Cashflow it held two months of a year, and Analisi printed «+212%» on them. An empty copy is refused
  always, one that may hold a part (`readInParts`: expenses, trades, contributions, dividends, and every read whose rows are then rewritten or counted) too. No
  service calls `getDocs` itself (`__tests__/readList.test.ts`). **A read paused by the network is a wait** (`composeReadState`, or `isPending`):
  `isLoading` is false then, and a «Riprova» pressed offline drew the empty page the notice had just denied.
- **`describeReadFailure` requires its `consequence`.** There is no generic fallback on purpose: a shared module does
  not know the Italian agreement of a subject it was handed («Classi non è stato letto» is wrong), and a sentence that
  claims nothing is worse than no sentence. The caller knows what it lost. `untouched` is optional and defaults to
  «Nessun dato registrato è stato toccato»; `canRetry` and `onRetry` travel together, so no button is ever offered
  that does nothing: without the pair the one action is «Ricarica», which reloads the page. The second sentence opens with
  «Ricarica la pagina per riprovare» only there: beside «Riprova» it says what was not touched and nothing else.
- **The reassurance is said once per page**: `compact` drops it inside a cell of 4 columns or fewer, because three
  lines in a 3/12 cell make the notice taller than the tiles beside it. On a page where several queries fail together
  at least one of them is wide, so the sentence survives.
- **A service must not swallow its own failure into zeros.** `getAnnualCashflowData` did (a `catch` returning
  `annualSavings: 0`), which meant the FIRE calculator answered a dropped connection with «servono spese registrate
  nel Cashflow» — a sentence about the reader's data, told about data nobody read. It rejected from then on; since
  2026-09-29 the figure is `computeAnnualCashflowData` over the expenses key (the FIRE page's recent window since
  2026-09-30, doc/guide/fire.md), and the failure is that key's
  `isError`, which the three FIRE tabs route to their `ErrorNotice`. When wiring a new surface, check the service too: an
  `isError` branch above a service that never rejects is decoration.
- **The auth wait is a skeleton too, and it is in the HTML** (2026-09-28). `ProtectedRoute` renders its
  `fallback` — the dashboard layout passes `<AuthWaitFallback />`, a header's silhouette over `TileGridSkeleton label="Verifica dell'accesso"`
  — while `useAuth().loading` and through the redirect to `/login`; on the server `loading` is always true, so
  that skeleton is what every prerendered dashboard route carries. The spinner it replaced (`border-gray-300
  border-t-blue-600`, the last hardcoded chrome) is gone. `TileGridSkeleton` takes a `label` so a screen reader hears
  WHICH wait it is: the auth wait says «Verifica dell'accesso», a page's own skeleton stays «Caricamento» — and the
  benchmark's auth marker reads that label (`scripts/perfBenchmark.mjs`, `isAuthPending`). The cold-load sequence is
  generic skeleton (SSR, the default cells at 1920) → page skeleton (mount, its own cells, the same primitive and
  width) → data; the page header's WORDS are the page's and arrive with it, but its silhouette is in the fallback
  (`PageHeaderSkeleton`, `components/layout/PageHeader.tsx`: the same boxes at the same heights, no `h1`), because
  without it the grid moved down 56px at 1440 and 65px at 390 when the page mounted (measured 2026-09-28).
- **`Skeleton` (`components/ui/skeleton.tsx`) is the only muted placeholder.** `motion-safe:animate-pulse` — Tailwind's
  bare `animate-pulse` has no reduced-motion guard, and it was hand-written in eight files at six different heights —
  and `aria-hidden`, so the wait is announced once by `TileGridSkeleton`'s `role="status"`. `animate-spin` is
  deliberately left alone: a spinner IS the "in flight" signal, and at 16px it is not the vestibular problem the
  preference is about.
- **Reduced motion reduces the MOTION, not the content.** `shouldShowSavingsBadge` used to take `reducedMotion` as a
  show condition, so a reader who had asked the OS for stillness was never told their savings rate. It now governs the
  entrance transition only, in the component. No surface fires confetti any more (Storico's burst went on 2026-09-13, the
  FIRE Calcolatore's on 2026-09-22 with its critique), so `celebrationUtils` keeps only the once-per-milestone record.
- **Code that did not download is a failure too, and says it** (owner, 2026-12-27, `components/ui/chunk-failure.tsx`): a
  chart's box used to stay empty, or its skeleton to go on, until a reload. «Il grafico non si è scaricato. Se «Riprova» non
  basta, ricarica la pagina.» stands in the plot's own box, which keeps its size; a «Dettaglio», Analisi's Flusso or a whole TAB (FIRE's four, Cashflow's four, Impostazioni's five, Andamento, Accumulo) says
  «Questa parte della pagina non si è scaricata.» in a tile of its own. Not an `ErrorNotice`: the figures around it were read.
  One «Riprova» asks again for every notice on screen (their downloads fail together); while it runs, 0,4 s at least, the
  button reads «Riprovo…» and keeps the focus, which passes to the nearest place still in the page when the code lands; each notice is a
  `role="status"` of its own, so two charts that fail together are announced twice; a build replaced by a deploy answers no retry, hence the sentence on the reload. The words
  are in `statesNarrative.ts`. A dialog, a small part of a page (the sold instruments' group, «Primi passi») and the sparkline of an instrument's row stay
  without a word; a proposal of Registra has the notice. Impostazioni's notice sits in the tab's own panel (`failureOf`), or it would show under every other tab. Held by
  `__tests__/chunkFailure.test.tsx`, `e2e/bundle.lazy.spec.ts` (Storico, FIRE, Cashflow) and `e2e/settings.lazy-tabs.spec.ts`.
- **A toast's severity is the icon and a 2px leading rule, never the surface.** Sonner maps `--normal-bg` for every
  type, so before this an error and a success were the same grey tile with a different 16px glyph. The tint variant was
  rejected: `bg-*/10` washes the fill with the text's own hue and this project already records those combinations as
  structurally below AA.
- **A failed WRITE speaks `describeWriteError`, on a toast exactly as in a modal.** Thirteen call sites passed
  `(err as Error).message` straight through — the thing that module exists to prevent. Where the message really is the
  product's own Italian (the assistant hooks' `payload?.error ?? '<italiano>'`), the throw is marked with
  `userFacingError` so the translation keeps it; everything unmarked takes the generic sentence. The assistant's SSE
  route no longer forwards the Anthropic SDK's English message to the client either — that string is a log line.
- **Below `desktop:` an `ErrorNotice` IS the tile's closed row, and it is silent** (2026-10-10, `components/ui/error-notice.tsx`):
  with `collapse` (from `useMobileSections().collapse(id)`, the section marked `failed: true`) it takes the row's
  structure — `section[id]` → `h3` → trigger with `aria-controls` — the red eyebrow («Benchmark · lettura fallita») with
  its `AlertTriangle` as the trigger, open on every visit until the reader closes it, message, reassurance and «Riprova» or «Ricarica»
  in the panel; `live={!sections.compact}` drops its `role="alert"` there, because the page's ONE live node for failed
  reads is `PageRest`'s `describeFailedSections` («Una sezione non è stata letta: Benchmark.» / «2 sezioni non sono state
  lette: Benchmark, Contributi.» / `null`). At 1440 nothing changes: `collapse` is `undefined`, `live` true. Hall of Fame's
  rankings are one payload, with neither a row nor an announcement for a failure (its second read, the app's month
  notes, says a first failed read inside the Note tile, `role="status"` with «Riprova», outside `PageRest`'s count); the first row in error is Dividendi's
  Rendimento (since 2026-10-12), then Rendimenti's Benchmark and Plusvalenze realizzate (since 2026-10-14: every one
  of the six model series failed, or the ledger's meta failed with no document to show — `ErrorNotice` in the cell at
  every width, a failed row below `desktop:`; doc/guide/rendimenti.md § Composizione mobile), then Allocazione's
  Esposizione and the four rows of Previdenza (since 2026-10-15: the Esposizione's profiles failed on their first
  read — a failed «Aggiorna» over profiles already read keeps the tile with its own notice; doc/guide/allocazione.md and
  doc/guide/previdenza.md § Composizione mobile). The five FIRE tabs keep a failed read as the WHOLE tab's notice: no row
  there carries `failed`. **A failed read of a WHOLE tab is
  the verdict's `pending` notice** (`PageVerdict.pending`, `{ kind: 'failed', notice }`, since 2026-10-12: Tracciamento,
  Divisione and — from the spec's retirement — Centri di Costo, whose empty summary's verdict «Nessun centro di costo.»
  stood above the notice until then): the `section` stays, the axis keeps its slot and its focus, the notice takes the
  sentence's place; `VerdictSkeleton`'s gap (its pieces `VerdictSkeletonHeadline` and `VerdictSkeletonLines`, which `PageVerdict.pending` reuses) went from 2,5 to 2 that day so the wait matches the verdict it stands for,
  on every page's `TileGridSkeleton`. `compact` (the cell width, drops the reassurance) is NOT
  `sections.compact` (the composition's width): write the latter in full at the call site.
- **Where the 20 surfaces are**: `app/dashboard/{page,assets,history,performance,allocation,hall-of-fame,settings}`,
  the five Cashflow tabs (the `loadFailed` prop is threaded from `app/dashboard/{cashflow,analisi}/page.tsx`, because
  the tabs do not own their queries), Dividendi, the five FIRE tabs, Previdenza and Centri di Costo. Adding a
  twenty-first means: read the query's `isError`, branch with `resolveSurfaceState`, and write the `consequence`.

## The fourth reading: old but present (2026-09-29)

- **A figure can be on screen and not be current.** Since 2026-09-29 the query cache is persisted to IndexedDB and
  restored before the first fetch (doc/guide/cache-persistita.md), so a reload paints the last known figures at once and
  refetches behind them. That is a fourth state beside the three absences, and it has its own sentence: «Aggiornato
  alle 18:42, sto rileggendo…» — `describeFreshness` (`statesNarrative.ts`): the hour alone on the same Italian
  calendar day, «ieri» the day before, «il 27 settembre» further back (up to a week, the retention, 2026-12-30); Italy's clock through `Intl` with a `timeZone`,
  whatever the machine's zone, and no Firebase import. `null` when
  nothing on screen is old — the clause disappears, never a placeholder.
- **When nobody answers the reread, the sentence changes its end instead of going** (owner, 2026-12-29): «Aggiornato alle 18:42, il server non ha
  risposto.», also with no network at all (React Query pauses the reread), on the same line (further back than yesterday the date alone, or a phone would cut the end), until a reread is answered or the next one starts. `keepHeldList` hands the page back what it held, which is a
  success to React Query, and asks the server alone when it holds a list (`answeredOnly`), so it marks the list itself (`lib/query/unansweredRereads.ts`, by the data's identity) and `resolveFreshness` reads the mark
  (`unanswered`), the oldest list deciding the hour. The rows' actions are not held then: the edit and the deletion of an expense or a contribution read it again
  (doc/guide/cashflow.md). Held by `__tests__/{freshness,readList}.test.ts` and `e2e/freshness.spec.ts`.
- **Every load rereads what it restored.** The restore marks the restored queries invalidated (`onSuccess` of the
  provider, `refetchType: 'none'`): every hook that mounts on them, and every `fetchQuery`, refetches whatever their
  age — stale-while-revalidate, not stale-instead-of-fresh. Without it a reload within `staleTime` painted the
  restored figures and read NOTHING for five minutes (the full suite found it on 2026-09-29: an Admin write between
  two `goto` stayed invisible), and an F5 asked to refresh would have refreshed nothing — the one behaviour the
  in-memory cache never had.
- **While it says «sto rileggendo…», the rows' write actions wait** (2026-11-26): «Modifica», «Elimina» and every other
  control that writes from a row of that list are `disabled` on the same reading, so nothing is edited from a copy
  about to be replaced — `components/ui/row-actions-hold.tsx`, doc/guide/cache-persistita.md § Every load rereads what
  it restored. No sentence of its own: the header already says why, and the wait is the reread's.
- **The decision is `resolveFreshness`** (`lib/utils/freshness.ts`): a query is «old» when it is REFETCHING a figure
  it already has (`isFetching` and not `isLoading`) AND that figure was either read BEFORE this page load
  (`dataUpdatedAt < performance.timeOrigin`: it came out of the persisted cache, another load's reading of the world,
  however young) or is older than the query's own `staleTime` — the global five minutes
  (`lib/query/queryDefaults.ts`), the overview's minute. So a reload thirty seconds after the first visit says
  «Aggiornato alle…» (true: the figures are from another load), while an invalidation after a save rereads a
  two-minute-old list in silence, exactly as the app always did. The page's OLDEST such figure is the one dated; the
  overview's payload dates its own content (`freshness.updatedAt`), and the older of the two wins.
- **The line lives in the page HEADER, not under the verdict** (owner, 2026-09-29): on `desktop:` after the
  description in the same fixed-height row («Cashflow · Traccia e analizza… · Aggiornato alle 18:42, sto
  rileggendo…»), below it in the description's line, which the sentence takes while it lasts and the description gets
  back — so nothing under it moves when the sentence goes (a reserved 16px slot under every verdict, or a 16px jump
  when it emptied, were the alternatives). ONE stable `role="status" aria-live="polite" aria-atomic` node per width,
  marked `data-freshness`, that changes text and EMPTIES — never a node that appears and disappears
  (doc/guide/dialog.md). The mark is looked for on every read a mounted component draws from (`lib/query/unansweredOnPage.ts`,
  2026-12-30), named to the header or not: Centri di Costo, Budget, Divisione, Accumulo, Andamento and the month's notes kept yesterday's rows in silence. Offline a read only waits and nothing marks it: there the mounted reads that wait count too. A page passes its `useQuery` results to `useFreshness` and the reading to `PageHeader`
  (`freshness`); a tab that owns the header takes it as a prop (Analisi); a page whose queries live in its component
  reads the same hooks itself (Previdenza, FIRE: the same cache entries, no second read).
- **The skeleton is for a FIRST read only.** During the restore every query is `pending` and not fetching —
  `isLoading` false, `data` undefined — and a page mounted then would print «nothing recorded» about a set it is
  about to receive: `ProtectedRoute` keeps the auth fallback («Verifica dell'accesso»), and the Panoramica's `PanoramicaGate` its page behind the same wait or the server's figures, until `useIsRestoring()` is
  false as well, so no page ever sees that frame. With a restored figure the page skips its own skeleton and opens
  on the header's sentence; `e2e/freshness.spec.ts` pins the three facts on Cashflow (no page skeleton on the reload,
  the node HAD the sentence, the node is empty once the fresh read landed).
- **Impostazioni's document is dated like the lists** (2026-12-30, `useSettings`); «Salva» and «Annulla modifiche» read it again
  from the server or fail (`readSettingsNow`). Rendimenti carries the sentence: it reads
  the shared hooks and its two payloads are persisted, so its reload shows the sentence over restored figures
  (doc/guide/rendimenti.md § every collection read once).

## Per-page blind spots

- **A copy that holds rows of a collection always read whole is still served when the server is silent** (2026-12-29: assets, snapshots, categories, cost centres, month notes, plans, shared accounts; a write that decides on the first or the third asks `answeredOnly`): it is the list as this browser last saw it, and nothing on the page says so. Only when the page holds no list of its own (the query cache expired or emptied, the SDK's copy not): with one in hand the copy is refused and the header speaks.
- **«il server non ha risposto» left on a page open past midnight keeps its hour without «ieri»** (2026-12-29): the day is worked out when the page draws, and nothing draws a page nobody touches. A single document (Hall of Fame's records, the settings, the goals, the model portfolio) follows the same rule since 2026-12-30 (`readDocument`); the Panoramica asks a route of ours: a reread that fails there is its notice, in place of the figures. And after a save the server confirmed, a reread it does not answer leaves the list as it was BEFORE the save, dated. With nothing in hand (the persisted cache expired after a week away) the instruments, the snapshots, the categories, the centres, the notes, the plans and the single documents are drawn from the SDK's copy of the last visit, with nothing said and dated of that instant: a later reread nobody answers names THAT hour. Beside them the trades and the cashflow fail and say so.
- **Il ramo `isError` copre 20 superfici, non ogni query**: cablate quelle da cui dipende il verdetto o l'inventario, non le secondarie (prezzi, FX) — una di quelle che fallisce degrada ancora in silenzio; i sei benchmark di Rendimenti lo fanno solo quando falliscono TUTTI (dal 2026-10-14: una serie sola mancante resta un «—» nella riga del modello). (moved from `CLAUDE.md` → Known Issues on 2026-09-19)
