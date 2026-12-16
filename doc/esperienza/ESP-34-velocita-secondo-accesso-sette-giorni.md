# ESP-34 — A return within seven days opens on the last known figures; Accumulo's verdict no longer waits for the model

> Series `doc/esperienza/` (index: [README.md](README.md)). Depends on nothing. Written on 2026-12-05; every
> `file:line` is cited @ a17ae44d. Owner's point 2 (Velocità), move 4 (the second access); **decision 66**
> (`maxAge` 24 h → 7 days). The «before» is the photograph `perf/misure/2026-12-05-a17ae44d/`
> (`tempi-4g-lento.json`, `tempi-4g-buono.json`, scenario `secondo`).

## 1. The problem today (evidence on the code)

- **A second access within a day opens every page in about a second** on `4g-lento` (Storico 1583 ms, Analisi
  1247, Cashflow 1174: the persisted record restored); **a return after more than 24 hours reads everything
  again** — the record is discarded whole (`PERSIST_CACHE_MAX_AGE_MS = 24 * 60 * 60 * 1000`,
  `lib/constants/persistCache.ts:36`; the library's test is on the RECORD's timestamp,
  `node_modules/@tanstack/query-persist-client-core/build/modern/persist.js`, `expired = Date.now() -
  persistedClient.timestamp > maxAge`). Storico then waits 13.5 s after Auth, Analisi 11.8 (the `primo` column
  of the photograph, less the code already in the HTTP cache).
- **Nothing ages a single query.** The record's timestamp is the last SAVE; a restored query nobody mounts keeps
  its `gcTime` clock from the restore (`Query`'s constructor calls `scheduleGc()`), so on a browser opened every
  day a key read once stays in the record for ever: the expenses' window of a month gone
  (`expenses.range(uid, from, to)`, `lib/utils/expenseWindows.ts:102-192`), the yields named by the day
  (`describeYieldPeriods`, `lib/query/performanceQueries.ts:36-40`), Rendimenti's metrics named by a cache key
  that is new whenever an input changes (~40 KB each, doc/guide/cache-persistita.md:29-31, which says «until its
  24 hours pass»: it is not what the code does).
- **Accumulo's verdict waits for one read that is not persisted**: the tab is a skeleton while
  `modelQuery.isLoading` (`components/allocation/AccumuloTab.tsx:239`), and `['model-portfolio', uid]`
  (`lib/query/queryKeys.ts:158-161`) is not in `PERSISTED_QUERY_PREFIXES` (`persistCache.ts:70-94`). Second
  access, verdict − Auth: 994 ms on `4g-lento` (1939 − 945), 548 on `4g-buono`, 192 on desktop.
- **No control that writes the model waits for a reread** (the rule of doc/guide/cache-persistita.md:85-92):
  `PortafoglioModelloTile`'s four actions (299–311), and `RowActionsHold` in the tab holds on the plans only
  (`AccumuloTab.tsx:262`). The path `/dashboard/allocation/piano` builds its wizard from `modelQuery.data`
  (`components/allocation/piano/PianoClient.tsx:87,126`) and waits for a read after mount of the plans only (97,
  170).

## 2. Goal and acceptance criteria

| | Today | Expected | Bound |
| --- | --- | --- | --- |
| A return 48 h later, first figure, `4g-lento` (Storico · Analisi · Cashflow · Panoramica) | everything read again (measured in § 7 A, on `develop`) | the `secondo` column: ≈ 1583 · 1247 · 1174 · 1005 ms | ≤ the same day's `secondo` + 20% on each |
| Accumulo, second access, verdict − Auth, `4g-lento` | 994 ms | the tab's chunk from the HTTP cache: ≈ 300–500 ms | ≤ 600 ms |
| Accumulo, second access, verdict − Auth, `4g-buono` | 548 ms | ≈ 150–300 ms | ≤ 350 ms |
| The record after a simulated week of daily visits (keys under `performance/data` per owner) | one per cache key seen | 1 | 1 |
| The path of the plan, second access, calm, `4g-lento` | the same day's `secondo` on `develop` | unchanged (the model's reread runs beside the plans') | ≤ that + 10% |

Accumulo's two bounds are read on the same-day `develop` measure, not on the photograph: ≤ 600 / ≤ 350 ms, and in
any case ≥ 300 ms earlier on `4g-lento`; a value above 600 ms that is still ≥ 300 ms earlier stops the session
and is asked.

1. The record is kept seven days; a query's copy older than seven days is neither written nor restored. Proof:
   U1, U2 (not written), U5 (not restored: the prune in `deserialize`), X2 (the record's age in the browser).
2. Of Rendimenti's metrics, only the newest key of an owner is written. Proof: U2.
3. The model portfolio is persisted, per owner, never the demo's. Proof: U1, X1.
4. While the model is a restored copy being reread, the tile's actions are disabled (three with a model, the
   fourth, «Usa i pesi del piano», without one); the path of the plan
   opens only on a model read after mount. Proof: U3, X1, X3.
5. A copy six days old says its date in the header («Aggiornato il 29 novembre alle 18:42, sto rileggendo…») and
   falls silent when the reread lands. Proof: U4, X2.
6. The bounds of the table; Accumulo's persistence is kept only if its verdict arrives ≥ 300 ms earlier on
   `4g-lento` (otherwise the session stops and asks the owner; if he drops it, what leaves is the
   `['model-portfolio']` prefix of § 4.1 with its U1 lines, § 4.3, § 4.4, U6, X1 and X3 — § 4.5 stays — and the
   index § 6 says «misurata, scartata» with the number). Proof: phase A.

## 3. Decisions

**Owner's.** 66 — seven days.

**Adopted, reversible.**
(a) Seven days is also the age of each copy, not only of the record: what a page shows from the cache is never
older than a week, on a browser opened every day too.
(b) A closed month of the daily archive follows the same rule: read once and kept — for a week, then read
again (one small document a month; the record stays bounded).
(c) Rendimenti's metrics: one key per owner in the record, the newest. The yields keep the age rule only (≈ 3 KB
a day).
(d) The model's hold covers the tile's four actions, «Ricalcola» included: one rule, a few hundred
milliseconds.
(e) The path of the plan reads the model again on mount, as it does the plans.
(f) Not persisted, as today: the Consulente's document (`lib/query/queryKeys.ts:28-29`, −661 ms on its own page,
a run rewritten at every stage), the dividends' statistics, the budget's configuration (`['budget-config', ownerId]`, doc/guide/cache-persistita.md).

**Overturned.** The sentences «24 hours» in the guide and in four comments (§ 9).

## 4. Solution

### 4.1 The retention — `lib/constants/persistCache.ts`

```ts
/** A persisted cache older than this is discarded whole on restore — and so is each copy in it (below). */
export const PERSIST_CACHE_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

/** Whether a copy read at `dataUpdatedAt` may still be written and shown: not older than the max age. */
export function isWithinRetention(dataUpdatedAt: number, now: number): boolean {
  return dataUpdatedAt > 0 && now - dataUpdatedAt <= PERSIST_CACHE_MAX_AGE_MS;
}

/** Prefixes whose key is NAMED BY ITS INPUTS: a newer key of the same owner replaces the older for good. */
const SUPERSEDED_BY_NEWER: readonly (readonly string[])[] = [['performance', 'data']];

export interface PersistCandidate {
  queryKey: readonly unknown[];
  dataUpdatedAt: number;
}

/** Whether a newer key of the same family and owner exists: the older is never asked again. */
export function isSupersededQuery(candidate: PersistCandidate, family: () => readonly PersistCandidate[]): boolean {
  const prefix = SUPERSEDED_BY_NEWER.find((entry) => matchesPrefix(candidate.queryKey, entry));
  if (!prefix) return false;
  const owner = candidate.queryKey[prefix.length];
  return family().some(
    (other) => matchesPrefix(other.queryKey, prefix) && other.queryKey[prefix.length] === owner && other.dataUpdatedAt > candidate.dataUpdatedAt,
  );
}

/** The ONE test of what is written: a successful read of the allowlist, within the retention, not superseded. */
export function shouldPersistQuery(
  candidate: PersistCandidate & { status: string },
  family: () => readonly PersistCandidate[],
  now: number,
  demoUid: string | undefined = process.env.NEXT_PUBLIC_DEMO_USER_ID,
): boolean {
  return (
    candidate.status === 'success' &&
    isPersistableQuery(candidate.queryKey, demoUid) &&
    isWithinRetention(candidate.dataUpdatedAt, now) &&
    !isSupersededQuery(candidate, family)
  );
}

/** A restored client without the copies older than the retention (the record's own timestamp is the last SAVE). */
export function pruneExpiredQueries<T extends { clientState?: { queries?: Array<{ state?: { dataUpdatedAt?: number } }> } }>(client: T, now: number): T {
  const queries = client.clientState?.queries;
  if (!queries) return client;
  return { ...client, clientState: { ...client.clientState, queries: queries.filter((query) => isWithinRetention(query.state?.dataUpdatedAt ?? 0, now)) } };
}
```

`PERSISTED_GC_TIME_MS` stays `= PERSIST_CACHE_MAX_AGE_MS` (44). The prefix `['model-portfolio']` joins
`PERSISTED_QUERY_PREFIXES` after `['accumulation-plans']`, with the comment «The model portfolio: Accumulo's
verdict reads `hasModel`, and waited for this one read on every warm load (2026-12)». The header's WARNING
(20–27) names «the model portfolio» among the payloads.

- `lib/providers/QueryClientProvider.tsx:122` becomes
  `shouldDehydrateQuery: (query) => shouldPersistQuery({ queryKey: query.queryKey, dataUpdatedAt:
  query.state.dataUpdatedAt, status: query.state.status }, () => queryClient.getQueryCache().getAll().map((other)
  => ({ queryKey: other.queryKey, dataUpdatedAt: other.state.dataUpdatedAt })), Date.now()),`.
- `lib/query/queryPersister.ts` gains an exported
  `deserializePersistedClient(text: string, now: number): PersistedClient` =
  `pruneExpiredQueries(deserializeFromPersist<PersistedClient>(text), now)` (`PersistedClient` from
  `@tanstack/react-query-persist-client`), and line 48 becomes
  `deserialize: (text) => deserializePersistedClient(text, Date.now()),` — exported so that a test reaches it
  without mocking IndexedDB.

### 4.2 What the header says

Nothing changes: `describeFreshness` (`lib/utils/statesNarrative.ts:170-178`) already names the day beyond
yesterday, without the year — seven days never need one.

### 4.3 The model's hold — `components/allocation/AccumuloTab.tsx`, `tiles/PortafoglioModelloTile.tsx`

- In `AccumuloTab.tsx` the model's tile is wrapped in its own `<RowActionsHold queries={[modelQuery]}>`; the
  tab's hold above it (262) stays on the plans, so the plans' actions never wait for the model.
- `PortafoglioModelloTile`: `const held = useRowActionsHeld();` (`@/components/ui/row-actions-hold`) and `|| held`
  in the `disabled` of the four buttons (299, 303, 307, 310).

The two dialogs that save a model (`ModelEditDialog`, `IdealCompositionDialog`) open only from those buttons.

### 4.4 The path of the plan — `lib/hooks/useModelPortfolio.ts`, `components/allocation/piano/PianoClient.tsx`

```ts
export function useModelPortfolio(ownerId: string | undefined, options: { refetchOnMount?: 'always' } = {}) {
  return useQuery({
    queryKey: queryKeys.modelPortfolio.byOwner(ownerId || ''),
    queryFn: () => getModelPortfolio(ownerId!),
    enabled: !!ownerId,
    ...options,
  });
}
```

`PianoClient.tsx:87`: `useModelPortfolio(ownerId ?? undefined, { refetchOnMount: 'always' })`; line 97 stays
(`plansFresh`, still read by `activePlan`, 115); below it
`const readsFresh = plansFresh && modelQuery.isFetchedAfterMount;`, and line 170 tests `!readsFresh` instead of
`!plansFresh`; the file's header (11) says «the plans and the model also fetched AFTER mount».

### 4.5 The comments that say a day

`QueryClientProvider.tsx:8` («seven days on the persisted keys») and `:65` («by a week»);
`lib/hooks/useExpenses.ts:62`; `lib/query/queryKeys.ts:2`.

### 4.6 The measure

- `e2e/persistedCache.ts` gains `agePersistedRecord(page, ms)`: it opens the store read-write, parses the record
  (a string), subtracts `ms` from `timestamp` and from every `clientState.queries[i].state.dataUpdatedAt`, and
  writes it back; `0` queries or no record → it throws.
- The measure's copy of `misura.mjs` (index § 7: the after is measured with the photograph's script) gains the
  scenario `ritorno` and `--record-age-h=48`: the `secondo` tour (lines 571, 614), after which the record is read once and
  kept as text; before EACH surface's measured navigation the script writes that text back aged by
  `--record-age-h` (the same twelve lines as `agePersistedRecord`, inlined: a `.mjs` cannot import the helper),
  then reloads that surface under the throttle — the surfaces are measured in a row in one context, and a
  reread would otherwise refresh the record for the next one. The copy is of the most recent `misura.mjs`
  under `perf/misure/` (index § 7, C27).

## 5. Constraints and traps

- **No `PERSIST_CACHE_VERSION` bump**: a new prefix renames nothing, and a record written under the 24 hours is
  read as it is.
- **`setTimeout` holds 24.8 days at most**: a `gcTime` above 2 147 483 647 ms fires at once and empties the
  cache; seven days is 604 800 000. U1 pins the ceiling.
- **The filter runs at every cache event** (`persistQueryClientSave` dehydrates before the throttle): the family
  is read lazily, only for a key under `SUPERSEDED_BY_NEWER`.
- **The prune is on the parsed record, before `hydrate`**: nothing is removed from a live cache (a query removed
  under a hook that already built its observer is detached from it).
- **A closed daily month** is read again a week after its copy (decision (b)): `isDailyMonthFinal` is untouched.
- **A copy a week old is on screen for the time of a reread**: prices and totals of that day, said by the
  header. The demo is never persisted; the sign-out still empties everything (`SignOutCacheGuard`).
- **The header of Allocazione does not read the tab's queries** (`app/dashboard/allocation/page.tsx:232`): the
  hold on the model, like the one on the plans, has no sentence above it. Not changed here.
- **A change to what a composed page shows first**: Accumulo's settled first screen is the same;
  `mobile:census` and `mobile:budget` green.
- **No owner data in fixtures. No dependency upgrade.**

## 6. Tests per level (each with the mutation that proves it)

| # | File | Asserts | Mutation that must turn it red |
| --- | --- | --- | --- |
| U1 | `__tests__/persistCache.test.ts` (extended) | `queryKeys.modelPortfolio.byOwner(OWNER)` is persistable, the demo's is not, the list's length equals the prefixes'; `'modelPortfolio.byOwner'` in `OWNER_KEYED_BUILDERS`; `PERSIST_CACHE_MAX_AGE_MS` is seven days; `PERSISTED_GC_TIME_MS` ≥ it and < 2 ** 31 | take the prefix out; set 30 days |
| U2 | `__tests__/persistRetention.test.ts` (new) | `isWithinRetention`: seven days less a second yes, plus a second no, `0` no; `shouldPersistQuery`: an error no, the demo no, an old copy no; two `performance/data` keys of one owner → only the newer, two owners → one each; two `performance/yields` keys → both; `pruneExpiredQueries` on a client with a copy 6 days old and one 8 days old → the first only, `timestamp` and `buster` untouched | drop the owner test (`other.queryKey[prefix.length] === owner`); compare `dataUpdatedAt` with `<`; prune on the record's `timestamp` instead of each query's `dataUpdatedAt` |
| U3 | `__tests__/portafoglioModelloTile.test.tsx` (extended: a `describe` added, the existing mocks reused) | inside `<RowActionsHold held>`: with a model, «Ricalcola», «Modifica a mano» (`MODEL_ACTION_EDIT`) and «Aggiungi strumento da valutare» are disabled; without a model and with an active plan, «Usa i pesi del piano» is disabled; outside the hold, the same two fixtures have them enabled | drop `held` from one button |
| U4 | `__tests__/statesNarrative.test.ts` (case added) | a copy six days old at 18:42 Rome reads «Aggiornato il 23 settembre alle 18:42, sto rileggendo…» | `describeFreshness` answers « ieri» for any day before today (the ` il ${day}` branch dropped) |
| U5 | `__tests__/queryPersistence.test.ts` (case added) | the fixture client serialised, parsed through `deserializePersistedClient` at a `now` eight days later → no query; at a `now` one day later → all of them | drop the prune from `deserializePersistedClient` |
| U6 | `__tests__/pianoClient.test.tsx` (mock extended) | the model's mock carries `isFetchedAfterMount: state.modelFresh` (default `true`: without it every case of the file lands on the skeleton); a case: plans fresh, model restored (`modelFresh: false`) → the skeleton, never the wizard | test `plansFresh` alone at line 170 |
| X1 | `e2e/accumulo.persisted.spec.ts` (new) | Accumulo opened, `readPersistedQuery(page, ['model-portfolio'])` not null; reload with the Firestore channel held (the gate of `e2e/cashflow.reread-hold.spec.ts:49-54`): the verdict's text is on screen, «Modifica a mano» of the model is disabled; released → enabled | take `['model-portfolio']` out of the persisted prefixes (the query read is null) |
| X2 | `e2e/freshness.spec.ts` (two cases added) | the record aged 2 days → the reload paints the month with no page skeleton, the header has said «Aggiornato il», then is empty; aged 8 days → the page skeleton was seen and the record holds no key of before | `PERSIST_CACHE_MAX_AGE_MS` back to one day (the 2-day case sees the skeleton) |
| X3 | `e2e/accumulo.piano.spec.ts` (case added) | the model changed by an Admin write between two `goto` of the path: the wizard shows the new weights, never the restored ones | drop `{ refetchOnMount: 'always' }` from the path's `useModelPortfolio` |

## 7. Guided verification (WORKFLOW.md § 2)

A. `npx tsc --noEmit`, `npm run lint`, Vitest under the three zones, `npx knip`, `npm run build`. Detached, on
`develop` first and on the branch after, the same day: `npm run perf:build` (`perf:serve` stopped by PID first),
emulators + `perf:serve` + `e2e:seed:census` +
`--step=seed`, the measure's script `--step=times --runs=3 --profiles=4g-lento,4g-buono
--scenarios=secondo,ritorno --record-age-h=48 --surfaces=storico,analisi,cashflow,panoramica,accumulo,piano
--label=esp-34-prima|esp-34-dopo`, `--step=unseed`; the table of § 2 with the measured values and the record's
KB in the folder's `README.md`. `npm run perf:budget -- --dist=.next-perf` unchanged (the four new functions of `persistCache.ts` sit in the
shared chunk: a route within a few tenths of its ceiling follows doc/guide/velocita.md § Il ratchet e il tetto
alzato — up to 1 KB gz the ceiling rises with its `raisedBy` and the register's row, beyond that the session
stops); `mobile:census` +
`mobile:budget` green. B. `npx playwright test e2e/freshness e2e/accumulo e2e/performance.degraded
e2e/cashflow.reread-hold e2e/cashflow.mortgage e2e/assets.ledger-meta`, headless, in the app's Terminal panel.
C. A throwaway Playwright script on the production build: a tour, the record aged 6 days, every page of the
shell reloaded — a screenshot of each with its header sentence; the record's keys before and after a Rendimenti
visit with a snapshot added (one `performance/data` key); aged 8 days → every page reads. D. Nothing visual
changes: the detector on Accumulo only. E. Keyboard: the model's held buttons are skipped and come back. F. The
owner, in the 390 × 844 window the session opens on the mirror (WORKFLOW.md § 2; his
phone cannot reach emulators bound to 127.0.0.1): the app closed on one day and opened two days later (the aged record is
phase C's). G. Throwaway scripts deleted; processes stopped by PID; the mirror removed.

## 8. Putting it into service

No rules, no index, no migration, no flag (`NEXT_PUBLIC_PERSIST_QUERIES=false` remains the rollback). PR
`develop` → `main`; the first week after the deploy is the first in which a return after two days restores.

## 9. Documentation

- `doc/guide/cache-persistita.md` — § Retention rewritten (seven days, the copy's age, the prune at restore, the
  superseded key); lines 29, 37, 42 corrected; the model among the payloads and in the bump rule; § Per-page blind
  spots: a closed daily month is read again weekly; the Allocazione header says nothing of the tab's rereads.
- `doc/guide/accumulo.md`, `doc/guide/ottimizzatore.md` — the model persisted, its actions held, the path reads it
  after mount. `doc/guide/stati.md` § The fourth reading — a copy up to a week old.
- AGENTS.md § Caching — «seven days». `doc/guide/cashflow.md` (line 83) and `doc/guide/cashflow-tracciamento.md`
  (line 32) — «in the last 24 hours» becomes «in the last seven days». `doc/guide/velocita.md` — a row on top of
  the table «Le sessioni della velocità (2026-12)» and the scenario `ritorno`.
  `doc/guide/e2e-playwright.md` — `agePersistedRecord`.
- CLAUDE.md — «Latest» replaced. DESIGN.md, README.md — nothing.
- `doc/esperienza/README.md` § 6 — the row of 34 to `implemented`, with the measured afters.

## 10. Declared out of scope

- Persisting the Consulente's document, the dividends' statistics, the budget's configuration («misurate,
  scartate» in the index).
- Dropping the path's wait for a read after mount («misurata, scartata»: −1271 ms against a draft another tab
  activated).
- A record per route, or a restore started before hydration (≤ 81 ms at CPU 1×, «misurata, scartata»).
- Opening the gate before Firebase Auth's round trip («misurata, scartata»).
- An account switched without a sign-out (no path in the UI produces one).
- The token refresh of a return hours later: not measured by the emulators.

## 11. The prompt that implements it

```
Ciao, in questa sessione vorrei implementare la spec doc/esperienza/ESP-34-velocita-secondo-accesso-sette-giorni.md

Contesto, prima di toccare qualsiasi file (le regole del repo cambiano il modo di lavorare):
- Leggi WORKFLOW.md (regole di sessione e di collaudo; l'ultima sezione dice come si
  applicano in questo repo)
- Leggi AGENTS.md (pattern, convenzioni, gotcha)
- CLAUDE.md (l'indice: che cos'è e dove sta ogni cosa, lo stato corrente) è già nel
  contesto: usalo per trovare la guida giusta
- Leggi la spec per intero e l'indice della serie doc/esperienza/README.md (decisioni, contratti
  condivisi, regole della serie)
- Leggi doc/guide/cache-persistita.md e doc/guide/stati.md (per intero), doc/guide/accumulo.md,
  doc/guide/ottimizzatore.md, doc/guide/velocita.md, doc/guide/e2e-playwright.md e il README di
  perf/misure/2026-12-05-a17ae44d/ PRIMA di scrivere codice in quei domini
- Leggi COMMENTS.md e DEVELOPMENT_GUIDELINES.md: il codice che scrivi li segue

Prima di tutto: lancia `node ~/.claude/processi-collaudo.mjs` (conta gli script di collaudo e i servizi
che questo repo usa — emulatori Firebase, server Next — ancora accesi; la seconda riga dell'output
dice quali servizi ha cercato). Se trova qualcosa non è di
questa sessione, che è appena iniziata: quelli «di un'altra sessione aperta» non si toccano; quelli
«di nessuna sessione nota» me li nomini (cosa, da quanto) e li chiudi con `--chiudi --anche-ignote`
solo dopo il mio sì. Dimmelo in una riga: «processi: nessuno» oppure l'elenco.

Se il repo ha un lockfile: lancia l'audit del gestore di pacchetti e confrontalo con
doc/guide/dipendenze.md (regola 8 di WORKFLOW.md). Rispondimi in una riga: invariate dal
<data>, oppure gli avvisi nuovi; quelli nuovi li registriamo nella guida con una decisione,
non si aggiorna nulla in questa sessione. Se la guida manca, creala.

Prima della prima modifica: controlla il branch attivo (git branch --show-current) e crea
il branch di sessione da lì. Mai modificare un file sul branch di integrazione.

Crea SESSION_NOTES.md per tracciare il lavoro (non tracciato: a fine sessione si riversa
nei documenti e si cancella).

Ogni dubbio o scelta che spetta a me me la chiedi SUBITO con AskUserQuestion, una scelta
per domanda, a gruppi di quattro: mai un «da decidere» lasciato nel codice, nei documenti o
nel riassunto. Se serve un comando che solo io posso lanciare (produzione, un login
interattivo), dammelo una riga alla volta con l'esito atteso.

Due cose PRIMA di scrivere codice. Uno: la misura del «prima» si prende su develop lo stesso giorno,
sulla stessa macchina, con lo script della fotografia copiato nella cartella nuova e lo scenario
`ritorno` aggiunto (§ 4.6). Due: di' che giorno del mese è oggi in Italia (il censimento gira dal 5
al penultimo giorno) e ricordati che la misura occupa la macchina: dimmi quando stai per lanciarla,
niente altro in esecuzione, la catena staccata e seguita come dice WORKFLOW.md § 3.

Implementa la spec così com'è scritta, un pezzo alla volta, con `npx tsc --noEmit` dopo ognuno:
l'invecchiamento del record nello script e in e2e/persistedCache.ts e la misura del «prima» (§ 4.6),
la conservazione con U1, U2 e U5 (§ 4.1), U4 (§ 4.2), il modello persistito con il suo fermo e U3 (§
4.3), il percorso del piano (§ 4.4), i commenti (§ 4.5), X1–X3; poi la misura del «dopo», i
documenti del § 9 e la riga 34 di doc/esperienza/README.md § 6 a `implemented` con i dopo misurati.
OGNI test nuovo del § 6 va visto rosso con la sua mutazione prima di tenerlo. Il codice del § 4 è
già scritto nella spec: copialo.

Nessun modello si chiama in questa sessione.

Fermati e chiedimi se: il verdetto di Accumulo arriva meno di 300 ms prima su 4g-lento (criterio 6:
decido io se togliere il prefisso del modello (§ 4.1), i §§ 4.3–4.4, U6, X1 e X3); un ritorno a 48 ore resta sopra il «secondo» + 20% su una
superficie; il percorso del piano peggiora di oltre il 10% su 4g-lento; il record dopo un giro pesa più del 10% in più di prima; una pagina mostra una copia più
vecchia di sette giorni; il percorso del piano parte da un modello ripristinato; una voce di
perf/mobile-budget.json si muove; una spec di e2e/freshness, e2e/accumulo o e2e/cashflow.reread-hold
diventa rossa.

Collaudo: § 7 (A–E da te, con script usa-e-getta; F la faccio io quando mi dici «pronto»). Un
branch, un commit, solo dopo il mio OK con il riassunto del diff. SESSION_NOTES.md non si committa.
Chiusa la fase F e con il commit in develop, ricordami la PR develop → main (regola dell'indice § 8).

Oltre ad automatizzare le fasi A–E del collaudo, automatizza anche la F, il giro guidato di
WORKFLOW.md § 3, sul mirror: all'inizio della sessione, prima di toccare il codice, cattura sulla
base di partenza le schermate di ciò che cambierà; a lavoro finito ricatturale identiche, con le
fixture ancora vive. Poi dammi l'esito del collaudo in un artifact che spieghi il collaudo fase per
fase e, per ogni schermata, mostri il prima e il dopo come una coppia: al clic si aprono insieme a
schermo intero, alla stessa scala, con un cursore da trascinare per confrontarle e la barra
spaziatrice per alternarle sullo stesso punto.
```

Model: **Opus 5.5**, effort **medium** — the retention of the persisted cache is a contract every
page reads through, and a write rule (the hold) is extended.
Estimated size: M (≈ 9 files of code, 6 Vitest files, 3 E2E files, two measure chains, 8 guides).
