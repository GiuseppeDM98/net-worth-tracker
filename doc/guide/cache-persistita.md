# Persisted query cache

> **When to open this guide** — anyone touching `lib/constants/persistCache.ts` (`PERSISTED_QUERY_PREFIXES`, `PERSIST_CACHE_VERSION`, the retention, the throttle, the rollback flag), `lib/query/queryPersister.ts`, `lib/query/persistedQueryDefaults.ts` (`applyPersistedQueryDefaults`), `lib/providers/QueryClientProvider.tsx` (`SignOutCacheGuard`, the restore's invalidation), `lib/utils/queryPersistence.ts` (dates across the store), `lib/utils/demoAccount.ts` (`isDemoUid`), `lib/query/queryKeys.ts` (the owner's uid right after a persisted prefix), a read hook in `lib/hooks/`, `ProtectedRoute` (`useIsRestoring()`) or `useFreshness` — or anyone who renames, removes or retypes a field of a persisted payload. `AGENTS.md` keeps the stub in § Caching; here is the full rule. Files: § *Files* below. What the reader sees («Aggiornato alle…») is `doc/guide/stati.md § The fourth reading`. Exercised by `e2e/freshness.spec.ts`, `__tests__/persistCache.test.ts`, `__tests__/persistedQueryDefaults.test.ts`, `__tests__/queryPersistence.test.ts` and `__tests__/freshness.test.ts`.

## Files

Moved here from `AGENTS.md` § Caching on 2026-09-30.

- **The persister**: `lib/constants/persistCache.ts` (`PERSISTED_QUERY_PREFIXES`, `PERSIST_CACHE_VERSION`, `PERSIST_CACHE_MAX_AGE_MS`, `PERSIST_CACHE_THROTTLE_MS`, `isQueryPersistenceEnabled` = the rollback flag, `isPersistableQuery`, `shouldPersistQuery` = the one test of what is written, `pruneExpiredQueries`), `lib/query/queryPersister.ts` (`createQueryPersister`, `deserializePersistedClient`, `clearPersistedQueries`), `lib/query/persistedQueryDefaults.ts` (`applyPersistedQueryDefaults`), `lib/providers/QueryClientProvider.tsx` (`SignOutCacheGuard`, the `onSuccess` invalidation, the plain-provider branch), `lib/utils/queryPersistence.ts` (`serializeForPersist`, `deserializeFromPersist`), `lib/query/queryKeys.ts` (the warning on the owner's uid)
- **The demo**: `lib/utils/demoAccount.ts` (`isDemoUid`), read by `lib/hooks/useDemoMode.ts` and by `isPersistableQuery` — doc/guide/account-condiviso-demo.md
- **The restore gate**: `components/ProtectedRoute.tsx` (`useIsRestoring()`) and, for the Panoramica, `PanoramicaGate` (`components/dashboard/overview/PanoramicaClient.tsx`)
- **The freshness reading**: `lib/hooks/useFreshness.ts`, `lib/utils/freshness.ts` (`resolveFreshness`, the «old» rule), `describeFreshness` in `lib/utils/statesNarrative.ts` — doc/guide/stati.md
- **Tests**: `__tests__/persistCache.test.ts`, `__tests__/persistRetention.test.ts` (the age, the superseded key), `__tests__/queryClientProvider.test.tsx` (the provider asks the rule), `__tests__/overviewDay.test.ts` (`lib/utils/overviewDay.ts`, § Retention), `__tests__/heldDocumentHooks.test.tsx`, `__tests__/persistedQueryDefaults.test.ts`, `__tests__/queryPersistence.test.ts`, `__tests__/freshness.test.ts`; `e2e/freshness.spec.ts` (Cashflow, a return after two and after eight days; the Panoramica in a new month), `e2e/accumulo.persisted.spec.ts` and the reload test of `e2e/performance.degraded.spec.ts` (Rendimenti), over `e2e/freshnessProbe.ts` (a helper: what a load showed, what is on disk), and `e2e/persistedCache.ts` (a helper, not a spec: it strips the persisted database from the parked sessions, and `agePersistedRecord` makes the record older)

## The React Query cache is persisted to IndexedDB and restored before the first fetch

(2026-09-29: `lib/constants/persistCache.ts`, `lib/query/queryPersister.ts`, `lib/providers/QueryClientProvider.tsx`).

### What is persisted, and what is out by design

- ONLY the keys of `PERSISTED_QUERY_PREFIXES` — the owner's collections read through the hooks of
  AGENTS.md § React Query and Derived State, plus the ledger's meta document Patrimonio gates its trades on — only
  successful reads, and NEVER the demo uid (`isDemoUid`, `lib/utils/demoAccount.ts`, the ONE rule `useDemoMode` reads
  too); out by design: the assistant, benchmarks/FX/the ECB deposit rate, the Esposizione's profiles, the budget history,
  the budget configuration (`['budget-config', ownerId]`: the Budget tab's form replaces the document whole, 2026-12-16). Since
  2026-10-04 also Rendimenti's two COMPUTED payloads, `['performance', 'data', uid, cacheKey]` and
  `['performance', 'yields', uid, windows]` (the owner's decision): the metrics also live in `performance-cache/{uid}`,
  but that is a round trip, and with only the collections restored the reload painted a skeleton under «Aggiornato
  alle…». The metrics are named by the cache key of the inputs they were computed from, so restored inputs and
  restored metrics are one consistent pair; of an owner only the NEWEST key is written (§ Retention).
  Measured on the mirror (2026-10-04, one visit to Rendimenti): the metrics are ~40 KB and the yields ~3 KB of a
  136 KB record whose snapshots are 55.

- **The daily archive** (2026-11-23): `['daily-snapshots']` is persisted, one query per month and one for the archive's first month (`'first'`, 2027-01-01). A month copy fetched on
  an Italian day after the month's last is FINAL (`isDailyMonthFinal`, `lib/utils/dailySnapshot.ts`) and takes
  `staleTime: Infinity`; the month in course, and a past month whose copy was fetched while it was still open, take the
  global five minutes. A restored query keeps its `dataUpdatedAt`, which is what the rule reads: a copy taken on the
  20th is read again after the month closes, a copy taken after it is not read twice in one load. The next load
  rereads it like everything restored (§ Every load rereads what it restored: `isInvalidated` beats any `staleTime`). A new
  prefix renames nothing, so no `PERSIST_CACHE_VERSION` bump.

- **The ten-year BTP's yield** (2026-12-07): `['btp-yield', ownerId]` is persisted, though the series is public and
  the same for everybody. It is an INPUT of Rendimenti's cache key (doc/guide/rendimenti.md § the risk-free rate of a
  period): with the metrics restored and the series not, a reload would wait on the route under figures already on
  screen. Keyed by the owner so the one rule holds — a persisted key carries the owner right after its prefix
  (`OWNER_KEYED_BUILDERS` in `__tests__/persistCache.test.ts`) — and the demo uid stays out like every other.
- **The viewer's own preferences** (2026-12-15): `['user-preferences', uid]` (`queryKeys.userPreferences.byUser`) is
  persisted, keyed by the VIEWER's uid (`user.uid`, never the owner's: the document is theirs). Without it the
  Panoramica's «Primi passi» of a new account would arrive a read after the page (doc/guide/primi-passi.md § La
  tile). A new key, no shape changed: no `PERSIST_CACHE_VERSION` bump. Read only while the tile could show;
  `ColorThemeContext` keeps its own read of the same document, outside React Query, by choice (2026-12-15): the
  theme is read on every page once Auth has resolved, the tile only while it could show.

- **The months' notes** (2026-12-21): `['month-notes', ownerId]`, one read of `monthNotes/{uid}/months`. Persisted so that a marker or a
  row does not arrive after the page it sits on. A new key: no `PERSIST_CACHE_VERSION` bump. Never read, so never persisted,
  in demo or with the AI switched off.

- **The model portfolio** (2026-12-30): `['model-portfolio', ownerId]`. Accumulo's verdict reads whether a model exists, and waited for
  that one read on every warm load: on `4g-lento` 811 ms after Auth, 0 since (doc/guide/velocita.md). Its actions are held during the
  reread, and the plan's path never opens on a restored copy (doc/guide/ottimizzatore.md). A new key: no `PERSIST_CACHE_VERSION` bump.

### Retention: seven days, for the record and for each copy

- **Seven days** (owner, decided on 2026-12-05, built on 2026-12-30; 24 hours before): `PERSIST_CACHE_MAX_AGE_MS` is the record's `maxAge` and the `gcTime` set PER
  PREFIX by `applyPersistedQueryDefaults` — the global ten minutes would drop an inactive query from the next save; a hook never sets its
  own. The ceiling is a timer's: past 2 ** 31 − 1 ms (24,8 days) a `setTimeout` fires at once and empties the cache.
- **Each copy has the same age limit.** The record's date is its last SAVE, renewed by every visit: on a browser opened every day it never
  expires, and a key nobody asks for again (a month's window of expenses, a day's yields) stayed in it for ever. `shouldPersistQuery` does not write a
  copy past seven days and `deserializePersistedClient` drops it at the restore — on the parsed record, never on the live cache, where a
  query removed under a hook that observes it is detached from that hook.
- **Of the keys named by their inputs an owner's newest alone is written** (`SUPERSEDED_BY_NEWER`: `['performance', 'data']`). An input put back as it was
  within minutes (the risk-free rate, a switch of the base) shows the older key again, which is not on disk: the next load waits for one read. Three series of snapshots in one browser left three keys before, one now. The filter runs at every cache event:
  the other queries are looked at only for a key of such a family.
- What a page opens on can therefore be a week old for the time of a reread, and its header names the day («Aggiornato il 24 dicembre alle 18:42,
  sto rileggendo…»). **A payload that says «this month» without naming it is read with ITS date, never the clock's** (`overviewDay`, the overview's
  `freshness.updatedAt`; Panoramica, Patrimonio's verdict, the Assistente's; the chips, the strip and the empty copies say «a dicembre» and, of another year, «nel 2026» through `overviewMonthWords`, the snapshot line goes and the savings badge waits. A tab left open across the month's end is not reread by itself: it keeps «questo mese» until the page changes or reloads, the network comes back, or a write invalidates it; «Crea snapshot» waits for the reread, or it would ask to overwrite on last month's word): reopened in January, December's figures read «Gennaio sta andando
  bene.» and projected a month over three days. A window of the expenses is a new key, and a wait, when its dates
  move: Tracciamento every month, Budget from January to June, FIRE every new year.
- A copy dated in the FUTURE (a clock that was ahead) is neither written nor restored.

### The `PERSIST_CACHE_VERSION` bump rule

- **Bump `PERSIST_CACHE_VERSION` (the `buster`) on any change that RENAMES, REMOVES or retypes a field of a persisted
  payload** — everything under `PERSISTED_QUERY_PREFIXES`: an asset (the mortgage instalments under its key too), an
  expense, a snapshot, a category, the settings document, a contribution, a trade, the ledger's meta document, a cost
  centre, the Hall of Fame rankings, a month's note, a goal, a receipt, the model portfolio, an accumulation plan (`accumulation-plans`, persisted since 2026-11-17 so the Piano's note is on a
  warm load's first paint), the overview, Rendimenti's `PerformanceData` and its yields, a month of the daily archive,
  the BTP's yield, the viewer's preferences (the list is `PERSISTED_QUERY_PREFIXES`, which wins over this sentence) —
  or a client restores the old shape and reads it
  as truth until the refetch lands; a new optional field whose absence means the default does not need it.
- **The page summaries of Storico and Analisi are NOT persisted** (`queryKeys.{history,analisi}.summary`, 2026-12-29): with its reads restored the page does
  not ask for one, and a stored one would be a second copy of the same figures.

### Dates by value

- Dates cross the store by VALUE (`lib/utils/queryPersistence.ts`: `Date`, a `Timestamp` and a bare
  `{ seconds, nanoseconds }` become one tagged ISO and come back a `Date`), never through a list of date fields per
  key.

### The three traps

Three traps, each paid for on 2026-09-29:

- during the restore every query is `pending` and NOT fetching, so `isLoading` is false and `data` undefined —
  `ProtectedRoute` holds the pages on the auth fallback until `useIsRestoring()` is false, and a surface mounted
  outside it must gate on that hook itself;
- the cache is forgotten at sign-out by the PROVIDER on the user→null transition (`SignOutCacheGuard`), never in the
  sign-out handler — a `clear()` under still-mounted hooks is rebuilt, refetched with the outgoing session and back on
  disk a second later (five keys, measured);
- and the persister writes on a one-second throttle whose FIRST call is immediate, so the record on disk can hold the
  settings alone while the expenses are still a second away (`e2e/freshness.spec.ts` polls for the key it needs).

### Rollback flag

- Rollback: `NEXT_PUBLIC_PERSIST_QUERIES=false` (never set on the Playwright server); the flag and the plain-provider
  branch stay until the release that carries the persister has run in production.

### Every load rereads what it restored

- **The restore INVALIDATES what it restored** (`onSuccess`, `refetchType: 'none'`): every load rereads,
  stale-while-revalidate — without it a reload within `staleTime` painted the restored figures and read nothing for
  five minutes (an Admin write between two `goto` stayed invisible to four specs).
- **No write starts from a row of a restored copy still being reread** (2026-11-26; Movimenti alone since
  2026-11-24). The copy may predate the last save — another device's, a co-owner's, this browser's own last second
  (the persister writes at most once a second) — and what starts from it goes wrong in four ways: a dialog keeps the
  old values and saves them over the newer ones (an expense, an asset, a cost centre, a category: last writer wins);
  FIRE › Obiettivi rewrites its WHOLE document from the list in memory, erasing a goal saved elsewhere; a pointer on
  the row names a document that is gone (the fee of a transfer, doc/guide/cashflow.md); a write that carries a
  version is refused (409, doc/guide/registro-operazioni.md § Concurrency). So every control that writes from a row
  is `disabled` on the reading the header takes for «Aggiornato alle…, sto rileggendo…» (on Allocazione of the tab's queries, which its header does not name): the SAME reading,
  `resolveFreshness(...).stale` with `openedAt`, never `isFetching` alone — a refetch of a list read in this load (the
  invalidation after a save) holds nothing. ONE place, `components/ui/row-actions-hold.tsx`: the area that owns the
  queries mounts `<RowActionsHold queries={[…]}>` (or hands it the reading it took with `useRestoredCopyReread`), and a
  control anywhere below — a row, a tile, a dialog: a portal keeps React's tree — adds `useRowActionsHeld()` to its
  `disabled`. Mounted on Patrimonio (the assets), Cashflow (the window of expenses; Centri di Costo adds the centres
  and the whole expenses), Previdenza (the contributions), FIRE › Obiettivi (the goals: «Nuovo obiettivo» too),
  Allocazione › Accumulo (the plans; the model portfolio's tile on the model too), Hall of Fame and Storico (a note's «Modifica», the snapshot note's «Salva»),
  Impostazioni › Spese (the categories). Not held, on purpose: a control that writes nothing («Ignora», «Annulla», a
  link to the path, which rereads on mount), a create form that reads no row, and Impostazioni's draft, which is
  reseeded by a fresher read while no tab is dirty. **A new control that edits or deletes a row of a persisted list
  reads `useRowActionsHeld()`**; a new persisted list with such rows mounts the provider. Held by
  `__tests__/rowActionsHold.test.tsx` (the rule, and the controls a test mounts alone), a case in
  `strumentiTile.test.tsx` and `questoMeseTile.test.tsx`, `assetMovementsDialogReread.test.tsx`, and in the browser
  by `e2e/cashflow.reread-hold.spec.ts`, which holds Firestore's channel behind a gate.

### The freshness reading

- The reader is told when a figure from BEFORE this load is being reread — «Aggiornato alle 18:42, sto rileggendo…»
  in the page header, `useFreshness` + `describeFreshness`, «old» being `dataUpdatedAt < performance.timeOrigin` or
  older than the query's own `staleTime` — doc/guide/stati.md § The fourth reading.

### A reread nobody answers

- **What the page holds stays, with its own date** (`keepHeldList`, `lib/query/keepHeldList.ts`, 2026-12-29): the hooks over a list of Firestore pass their
  read through it, because `readList` now refuses an answer the server did not give (doc/guide/stati.md) and the refusal would take restored
  figures off the screen. The query keeps the date the list was read on and stays due, so the next mount asks again, and the header says it meanwhile
  (doc/guide/stati.md § The fourth reading). The metrics «Aggiorna» asks for
  on Rendimenti do not pass through it: unanswered, it says so (its five lists do, so a server back half way through recomputes on the ones held).

## Per-page blind spots

- **On Allocazione the header names the page's own reads, not the tab's** (2026-12-30): with the assets answered and the plans or the model still
  on their way, Accumulo's actions wait for a moment with no sentence above them.
- **A reread nobody answers gives the actions back** (the rule of every held list): the model on screen is then the last known one, dated by the
  header, and «Modifica a mano» saves the whole model over whatever is there. A «no model» is not kept: nothing could date it
  (`unansweredRereads.ts` marks objects, not `null`), so the read fails (offline it waits, and counts as failed) and the tile says it, with no action that saves a model.
- **On a slow link the first figure of Analisi and Storico is no sooner after two days, up to 0,2 s later** (2026-12-30): the restore of the
  whole record comes before it, where an empty browser asked the server's summary. The two pages whole arrive in 1,1 and 1,2 s instead of 9,3 and 11,4.
- **Every window of the expenses is a payload of its own in the ONE record** (2026-09-30): after a tour of
  Tracciamento, Budget, Divisione, FIRE and Storico on the owner's mirror the record held six `expenses.*` keys and
  close to three times the rows and the megabytes of the whole collection held once before the windows, and the auth wait that
  contains the restore rose on every page — measured on the Panoramica. The rows are the same rows several times:
  a window is a slice of the collection, not new data. Counting the keys of that record after a tour is part of
  giving a page a window (`doc/guide/cashflow.md § Expenses by window`); merging the slices into one list is not
  written. The deferred items of the persister's retirement review (one persisted record holding every key, the demo never seen in a browser) are in `doc/guide/velocita.md` § Revisit and `doc/guide/account-condiviso-demo.md` § Per-page blind spots.
