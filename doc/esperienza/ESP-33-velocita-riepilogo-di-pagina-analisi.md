# ESP-33 — Analisi answers its default period from a page summary kept by the server

> Series `doc/esperienza/` (index: [README.md](README.md)). Depends on ESP-32 (the contract «a page summary»:
> `lib/server/materializedSummary.ts`, `PAGE_SUMMARY_KINDS`, the invalidation that reaches every kind,
> `VerdictStrip` without `onOpen`). Written on 2026-12-05; every `file:line` is cited @ a17ae44d. Owner's point 2
> (Velocità), move 2; **decision 65**. The «before» is the photograph `perf/misure/2026-12-05-a17ae44d/`
> (`tempi-4g-lento.json`, `tempi-4g-buono.json`).

## 1. The problem today (evidence on the code)

- **Analisi prints its first figure 16822 ms after navigation on `4g-lento`**, 11806 ms after Auth (5016); on
  `4g-buono` 6545 (5111 after Auth); 3556 ms of long tasks.
- **It waits for every expense ever recorded** (`app/dashboard/analisi/page.tsx:38`, gate 70) — the owner's
  decision of 2026-09-30 for the Scheda, the Confronto, the Dettaglio and the search
  (doc/guide/cashflow-analisi.md:21-26) — **while the default view reads two calendar years**: the period is
  «Anno corrente» (`components/cashflow/AnalisiTab.tsx:299-317`), its pacing compares against the year before
  (526–541), its anomalies read the six months before today's (516–519; `resolveSingleMonth`,
  `lib/utils/analisiSummary.ts:66-76`).
- **The first screen is the verdict, the strip, the calendar line and «Dove vanno i soldi»** (861–892); it reads
  the expenses and one setting, the floor `cashflowHistoryStartYear` — not the categories.
- **Its figures are twenty `useMemo`s inside the component** (429–548, the verdict 606–625), with the resolvers
  `monthOf` / `dayOf` as module constants of the tab (236–245): nothing a server can call.
- **One writer of what the tile shows marks nothing stale**: `reassignExpensesSubCategory`
  (`lib/services/expenseService.ts:1185-1234`).
- The page's default floor reads the browser's clock (`new Date().getFullYear() - 1`, `page.tsx:33`), not the
  Italian year.

## 2. Goal and acceptance criteria

| Analisi, first figure, first visit, default period | Today | Expected | Bound |
| --- | --- | --- | --- |
| `4g-lento`, summary fresh | 16822 ms (Auth + 11806) | Auth + ≈ 400–1000 ms | ≤ Auth + 1500 ms |
| `4g-lento`, summary stale (recompute) | — | Auth + ≈ 800–1800 ms | ≤ Auth + 2500 ms |
| `4g-buono`, summary fresh | 6545 ms (Auth + 5111) | Auth + ≈ 300–600 ms | ≤ Auth + 900 ms |

1. The period's figures and the verdict come from ONE pure function, `computeAnalisiFigures`, that the tab and
   the server both call; the tab's output is unchanged for the four period modes. Proof: U1, the existing tests,
   `e2e/analisi*`.
2. `GET /api/analisi/summary?userId=` answers the default period's first screen; 401 without a token, 403 for
   another account. Proof: U4.
3. While the page's reads are loading, on the default period with no focus in the URL, Analisi shows the
   verdict with the period control, the strip (said, not pressable), the calendar line and «Dove vanno i soldi»
   from the summary, over the skeleton of the rest; when the rows land the tab's own values replace them and are
   the same. Proof: U2, X1.
4. A period or an entity chosen before the rows land shows today's skeleton until they do. Proof: X1.
5. With the rows already in the browser the summary is not requested. Proof: X1.
6. A sub-category reassigned invalidates. Proof: U5.
7. The bounds of the table. Proof: phase A.

## 3. Decisions

**Owner's.** 65.

**Adopted, reversible.**
(a) The summary covers ONLY the default period («Anno corrente», no month, no focus): every other view waits
for the rows as today. One document per owner, `analisiSummaries/{uid}`.
(b) The server reads a window, not the collection: 1 January of last year → 31 December of this year (Italian
calendar): everything the default view reads.
(c) The page still reads the whole collection behind the summary (the owner's decision of 2026-09-30 stands);
reading it by window is «misurata, non scelta» in the index (−3.6 s on `4g-lento` against the summary's −11).
(d) The floor's default becomes the Italian year on both sides.
(e) The same freshness rule and the same invalidation as every page summary.

**Overturned.** Nothing.

## 4. Solution

### 4.1 `lib/utils/analisiFigures.ts` (new, pure)

The tab's memos from the rows to the verdict move here verbatim, as ONE function:

```ts
/** An expense's Italian month, and the same with the day — the resolvers the pure layer is handed. */
export const monthOf = (expense: Expense): MonthRef => { /* AnalisiTab.tsx 236–239, verbatim */ };
export const dayOf = (expense: Expense): MonthRef & { day: number } => { /* 242–245, verbatim */ };

/** `resolvePeriodLabel` of the tab (320–324), verbatim. */
export function resolvePeriodLabel(period: AnalisiPeriod): string;

export interface AnalisiFiguresInput {
  /** Every row the period, its baseline and its anomalies may read (the page: the whole collection). */
  expenses: Expense[];
  period: AnalisiPeriod;
  /** Today in the Italian calendar, and its day of the month. */
  today: MonthRef;
  dayOfMonth: number;
  /** The same clock as an instant: what splits happened from scheduled. */
  now: Date;
  historyStartYear: number;
}

export interface AnalisiFigures {
  baseExpenses: Expense[];
  periodExpenses: Expense[];
  scheduled: ScheduledSlice;
  totals: PeriodCashflowTotals;
  expenseSlices: CategorySlice[];
  subCategorySlices: ReturnType<typeof buildSubCategoryRanking>;
  flow: ReturnType<typeof summarizeFlow>;
  singleMonth: MonthRef | null;
  anomalies: SpendingAnomaly[];
  comparisonYear: number | null;
  scope: ComparisonMonthScope | null;
  pacing: TotalsPacing | null;
  baseline: string | null;
  comparisonRows: CategoryDeltaRow[] | null;
  movers: ReturnType<typeof resolveCategoryMovers>;
  verdict: PageVerdictModel;
}

export function computeAnalisiFigures(input: AnalisiFiguresInput): AnalisiFigures;
```

Its body is, in order and unchanged but for the names of the inputs: `baseExpenses` (429), `periodExpenses`
(481–492), `scheduled` (496), `totals` (500), `expenseSlices`, `subCategorySlices` (503–504), `flow` (506),
`singleMonth`, `anomalies` (515–519, on `input.expenses`), `comparisonYear`, `scope`, `pacing`, `baseline`
(526–533), `comparisonRows`, `movers` (536–540), `verdict` (606–625).

In the tab, one memo replaces them:
`const figures = useMemo(() => computeAnalisiFigures({ expenses: allExpenses, period, today, dayOfMonth:
calendar.dayOfMonth, now: nowDate, historyStartYear }), [allExpenses, period, today, calendar.dayOfMonth,
nowDate, historyStartYear]);` and the names it used are destructured from it; what is not in the function
(`topExpenses`, `incomeSlices`, `spendingRolesFlow`, `missingBaseline`, `changes`, `monthsAhead`,
`comparisonPhrase`, 502–548) stays in the tab, reading the destructured values.

### 4.2 `lib/utils/analisiFirstScreen.ts` (new, pure)

```ts
/** What Analisi shows of its default period before its rows land: plain JSON, from the tab's own functions. */
export interface AnalisiFirstScreen {
  /** The Italian year the summary is about; the tab uses it only on that year's «Anno corrente». */
  year: number;
  /** Whether the two years hold a row: without one the page keeps its skeleton (it cannot tell an empty account). */
  hasRows: boolean;
  verdict: PageVerdictModel;
  strip: StripFigure[];
  /** `describeAnalisiScope(…)`: the calendar line under the strip. */
  scope: ReturnType<typeof describeAnalisiScope>;
  classifica: {
    eyebrow: string;
    categories: CategorySlice[];
    subCategories: AnalisiFigures['subCategorySlices'];
    typeShares: AnalisiFigures['flow']['typeShares'];
    spending: number;
    reading: ReturnType<typeof describeSpendingRanking>;
  };
}

/** The default period of a day: «Anno corrente», the whole year, no month. */
export function defaultAnalisiPeriod(today: MonthRef): AnalisiPeriod {
  return { mode: 'current', year: today.year, month: null };
}

/** `toRanking` of the tab (630–634) moves here, exported, and the tab imports it. */
export function toRanking(slices: CategorySlice[]) { /* verbatim */ }

export function composeAnalisiFirstScreen(figures: AnalisiFigures, period: AnalisiPeriod, today: MonthRef, historyStartYear: number): AnalisiFirstScreen {
  return {
    year: today.year,
    hasRows: figures.periodExpenses.length > 0,
    verdict: figures.verdict,
    strip: selectAnalisiStrip(figures.totals, { notStarted: describeAnalisiSubject(period, today, historyStartYear).future }),
    scope: describeAnalisiScope({ scheduled: figures.scheduled, period, today }),
    classifica: {
      eyebrow: `Dove vanno i soldi · ${resolvePeriodLabel(period)}`,
      categories: figures.expenseSlices,
      subCategories: figures.subCategorySlices,
      typeShares: figures.flow.typeShares,
      spending: figures.flow.expensesTotal,
      reading: describeSpendingRanking(toRanking(figures.expenseSlices), figures.flow),
    },
  };
}
```

The tab's own `strip` (836), `scheduledScope` (837) and the tile's props (878–886) become fields of
`composeAnalisiFirstScreen(figures, period, today, historyStartYear)`.

### 4.3 The server

- `lib/services/pageSummaryKinds.ts`: `ANALISI_SUMMARY_SOURCE_VERSION = 1`; `ANALISI_SUMMARY_KIND = { collection:
  'analisiSummaries', sourceVersion: 1, ttlMs: DASHBOARD_OVERVIEW_SUMMARY_TTL_MS, label: 'analisiSummaryService'
  }`; it joins `PAGE_SUMMARY_KINDS`.
- `lib/server/pageSummaryReads.ts`: `getExpensesBetween(userId, start, end)` — the query of `getExpensesForMonth`
  with the two bounds as parameters (the overview's function calls it with its month range).
- `lib/services/analisiSummaryService.ts` (new): `getAnalisiSummary(userId, { now, timing })`, the shape of
  `getStoricoSummary` (ESP-32 § 4.6): fresh → served; otherwise ONE round —
  `getSettingsForUser(userId)` and `getExpensesBetween(userId, start, end)` with `start` = 1 January 00:00 of
  `today.year - 1` and `end` = 31 December 23:59:59.999 of `today.year`, both through `fromZonedTime(…,
  ITALY_TIMEZONE)` as `getMonthDateRangeInItaly` builds its own (82–91) — then
  `const today = getItalyMonthYear(now); const period = defaultAnalisiPeriod(today); const historyStartYear =
  settings?.cashflowHistoryStartYear ?? today.year - 1;`
  `composeAnalisiFirstScreen(computeAnalisiFigures({ expenses, period, today, dayOfMonth:
  getItalyDate(now).getDate(), now, historyStartYear }), period, today, historyStartYear)`, persisted with
  `removeUndefinedDeep`, `debug: { expenseCount }`.
- `app/api/analisi/summary/route.ts` (new): ESP-32 § 4.7 for this service; 500 `{ error: 'Failed to fetch
  analisi summary' }`.

### 4.4 The browser

- `lib/query/queryKeys.ts`: `analisi: { summary: (userId: string) => ['analisi', 'summary', userId] as const }`;
  not persisted. `lib/hooks/useAnalisiSummary.ts` (new): the shape of `useStoricoSummary`.
- `app/dashboard/analisi/page.tsx`: line 33 becomes `getItalyMonthYear().year - 1`;
  `const summaryQuery = useAnalisiSummary(ownerId, loading);` and `firstScreen={summaryQuery.data ?? null}` to
  the tab.
- `AnalisiTab` (new prop `firstScreen: AnalisiFirstScreen | null`): `periodControls` (820–830) moves above the
  loading branch — it is no hook and reads `periodMode`, `selectedYear`, `selectedMonth`, `pastYears` and the
  handlers, all declared before 800. The loading branch (800–807) then first tests
  `firstScreen && firstScreen.hasRows && firstScreen.year === today.year && periodMode === 'current' &&
  selectedMonth === null && focus === null`. When true it returns the header and the ready render's stage:
  `PageVerdict verdict={firstScreen.verdict} ariaLabel="Verdetto del periodo" axis={periodControls}
  strip={<VerdictStrip figures={firstScreen.strip} />} scope={…the NarrativeText of 867 on firstScreen.scope}`,
  the desktop copy of `periodControls` (871), then the grid wrappers with the lead cell (877) holding
  `<ClassificaTile id={ANALISI_CLASSIFICA_ID} ariaLabel="Dove vanno i soldi" {...firstScreen.classifica}
  ringSize={sections.compact ? 120 : 150} activeKey={null} activeSubKey={null} onSelect={handleEntitySelect}
  />` and two skeleton cells — `desktop:col-span-5` with `cells={[{ span: 12, lines: 10 }]}` and `col-span-full`
  with `cells={SKELETON_CELLS.slice(2)}`. Otherwise today's skeleton.

### 4.5 The missing invalidation

`reassignExpensesSubCategory` (`expenseService.ts:1185-1234`): after `batch.commit()`, when `count > 0`,
`await invalidateDashboardOverviewSummary(userId, 'expenses_subcategory_reassigned');`.

### 4.6 Tooling

`scripts/mirrorCollections.ts`: `'analisiSummaries'` in `PER_USER_DOCS`. The measure's copy of `misura.mjs`
(ESP-32 § 4.10) deletes it too.

## 5. Constraints and traps

- **ESP-32's constraints hold word for word**: the route's authorisation, `private, no-store`, plain JSON
  without `undefined`, one `now` per request, a version bump on any change of the payload or of the verdict's
  words, a new writer owes the invalidation.
- **The move of § 4.1 is verbatim**: a memo body is not rewritten while it is moved; `e2e/analisi.spec.ts:61-89`
  pins the default verdict's text and the Periodo's figures, `__tests__/analisiSummary.test.ts` and
  `analisiNarrative.test.ts` the pure layer.
- **One memo instead of twenty**: every figure now recomputes when the period changes — they all did already
  (each read `periodExpenses`); `nowDate` and `calendar` are constant for the mount.
- **`?year=` below the floor is corrected during render once the rows land** (447–454): untouched, and it is
  never the default period.
- **The summary stage keeps the tab's hooks**: the branch sits where the loading branch is, after every hook.
- **A change to what a composed page shows first**: the settled first screen is the same; `mobile:census` and
  `mobile:budget` green.
- **The guide's «three modes» sentence** (doc/guide/cashflow-analisi.md:27) is wrong against the code (four):
  corrected in § 9.
- **No owner data in fixtures. No dependency upgrade.**

## 6. Tests per level (each with the mutation that proves it)

| # | File | Asserts | Mutation that must turn it red |
| --- | --- | --- | --- |
| U1 | `__tests__/analisiFigures.test.ts` (new) | on a fixture of two years (invented, round figures): the default period's `totals`, `pacing.expenses.delta`, the first `expenseSlices` row, `anomalies` of a month 60% above its six-month mean, `verdict.headline`; `mode: 'ytd'` cuts at today's month; `mode: 'history'` has no pacing; a floor above last year → `comparisonYear` null; rows dated after `now` are in `scheduled` and in the totals | read `baseExpenses` instead of `input.expenses` for the anomalies |
| U2 | `__tests__/analisiFirstScreen.test.ts` (new) | `composeAnalisiFirstScreen` on the same fixture: the strip equals `selectAnalisiStrip` on the same totals, the eyebrow names the year, `hasRows` false on an empty window; JSON round trip equals `removeUndefinedDeep`; **the window is enough**: the first screen computed from the rows of the two years equals the one computed from the same rows plus five older years | start the window at 1 January of THIS year |
| U3 | `__tests__/analisiSummaryService.test.ts` (new) | fresh → one read; stale → settings + ONE ranged query whose bounds are 1 Jan (year−1) 00:00 and 31 Dec (year) 23:59:59.999 Rome, asked at 00:30 Rome of 1 January; the write only in `after()` | use `new Date()` in place of `now` |
| U4 | `__tests__/apiAuthRoutes.test.ts` (cases added) | `GET /api/analisi/summary`: 401, 403, 200 with the two headers | drop `assertCanAccessAccount` |
| U5 | `__tests__/expenseCategoryRewriteInvalidation.test.ts` (case added), `__tests__/pageSummaryInvalidation.test.ts` (extended), `__tests__/mirrorCollections.test.ts` (unchanged code) | `reassignExpensesSubCategory` with a row moved calls the helper, with none does not; the server helper writes three collections | drop the call |
| X1 | `e2e/analisi.summary.spec.ts` (new; the Analisi fixture, cold, the Firestore reads held) | the default verdict's text of `e2e/analisi.spec.ts:61-89` and the ring of «Dove vanno i soldi» are on screen, the strip's figures are not buttons; «Storico» chosen → the skeleton; back to «Anno corrente» → the summary again; released → the same verdict text, the strip's cells are buttons; warm → no request to `/api/analisi/summary`; `?focusCat=…` cold → the skeleton, never the summary | — |

## 7. Guided verification (WORKFLOW.md § 2)

A. `npx tsc --noEmit`, `npm run lint`, Vitest under the three zones, `npx knip`, `npm run build`. Detached:
`npm run perf:build`, `npm run perf:budget -- --dist=.next-perf`, emulators + `perf:serve` + `e2e:seed:census` +
`--step=seed`, then with the measure's script `--step=times --runs=3 --profiles=4g-lento,4g-buono
--scenarios=primo,secondo --surfaces=analisi,panoramica --summary=stale --label=esp-33-stale` and
`--summary=fresh --label=esp-33-fresh`, `--step=unseed`; the bounds of § 2 and one recompute's `Server-Timing` in
the folder's `README.md`. `mobile:census` + `mobile:budget` green. B. `npx playwright test e2e/analisi
e2e/classifica e2e/mobile-composition.analisi e2e/bundle.lazy`, headless, in the app's Terminal panel. C. A
throwaway Playwright script, production build on the emulators, `4g-lento`: screenshots of the summary stage
and of the settled page at 390, 768, 1024 landscape, 1440 (the verdict and the tile in the same place); a row
added in Cashflow, Analisi opened cold → the tile counts it; a category tapped in the summary stage → the
skeleton, then its Scheda; the two refusals of the route. D. The impeccable detector on the summary stage. E.
Keyboard: the period control is reachable in the summary stage and a change is not lost when the rows land. F.
The owner on his phone, on the mirror: Analisi cold. G. Throwaway scripts deleted; processes stopped by PID;
the mirror removed.

## 8. Putting it into service

No rules, no index (the ranged query on `userId` + `date` is the one `getExpensesForMonth` already runs), no
migration. PR `develop` → `main`; the owner opens Analisi once on production and reads the request's
`Server-Timing`.

## 9. Documentation

- `doc/guide/cashflow-analisi.md` — the summary stage; `analisiFigures.ts` and `analisiFirstScreen.ts` in
  § Files; line 27 corrected to four modes; § Per-page blind spots — the summary covers the default period only.
- `doc/guide/cashflow.md` § Expenses by window — the server reads Analisi's default view by window; the page
  still reads the collection.
- AGENTS.md — the third kind in the contract's list. `doc/guide/server.md` — the route.
  `doc/guide/e2e-emulatori.md` — the mirror's collection. `doc/guide/velocita.md` — the row.
- CLAUDE.md — «Latest» replaced. DESIGN.md, README.md — nothing.
- `doc/esperienza/README.md` § 6 — the row of 33 to `implemented`, with the measured afters.

## 10. Declared out of scope

- A summary for the other three period modes, the Scheda or the Confronto.
- Reading Analisi's expenses by window on the client («misurata, non scelta»).
- `expenseService`'s four `doc.data()` copies per row («misurata, scartata» in the index).

## 11. The prompt that implements it

```
Ciao, in questa sessione vorrei implementare la spec doc/esperienza/ESP-33-velocita-riepilogo-di-pagina-analisi.md

Contesto, prima di toccare qualsiasi file (le regole del repo cambiano il modo di lavorare):
- Leggi WORKFLOW.md (regole di sessione e di collaudo; l'ultima sezione dice come si
  applicano in questo repo)
- Leggi AGENTS.md (pattern, convenzioni, gotcha)
- CLAUDE.md (l'indice: che cos'è e dove sta ogni cosa, lo stato corrente) è già nel
  contesto: usalo per trovare la guida giusta
- Leggi la spec per intero e l'indice della serie doc/esperienza/README.md (decisioni, contratti
  condivisi, regole della serie)
- Leggi doc/guide/cashflow-analisi.md e doc/guide/cashflow.md (per intero), doc/guide/server.md,
  doc/guide/velocita.md, doc/guide/prima-schermata.md, doc/guide/e2e-playwright.md, la spec ESP-32
  (il contratto su cui questa poggia) e il README di perf/misure/2026-12-05-a17ae44d/ PRIMA di
  scrivere codice in quei domini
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

Due cose PRIMA di scrivere codice. Uno: controlla che ESP-32 sia `implemented` nell'indice § 6 e che
`lib/server/materializedSummary.ts` esista con `PAGE_SUMMARY_KINDS`. Due: di' che giorno del mese è
oggi in Italia (il censimento gira dal 5 al penultimo giorno) e ricordati che la misura occupa la
macchina: dimmi quando stai per lanciarla, niente altro in esecuzione, la catena staccata e seguita
come dice WORKFLOW.md § 3.

Implementa la spec così com'è scritta, un pezzo alla volta, con `npx tsc --noEmit` dopo ognuno:
`lib/utils/analisiFigures.ts` con il tab che lo chiama in un solo memo e U1 (§ 4.1) — a questo punto
`npx playwright test e2e/analisi` deve essere verde senza toccare una spec —,
`lib/utils/analisiFirstScreen.ts` con U2 (§ 4.2), il tipo, il lettore a finestra, il servizio e la
route (§ 4.3), la chiave, l'hook, la pagina e lo stadio del tab (§ 4.4), l'invalidazione (§ 4.5), il
mirror e lo script (§ 4.6); poi X1, la misura del § 7 A, i documenti del § 9 e la riga 33 di
doc/esperienza/README.md § 6 a `implemented` con i dopo misurati. OGNI test Vitest del § 6 va visto
rosso con la sua mutazione prima di tenerlo. Un blocco che la spec dice «verbatim» si sposta senza
riscriverlo. La fase F è sul mirror: niente cifre mie in un file tracciato.

Nessun modello si chiama in questa sessione.

Fermati e chiedimi se: il testo del verdetto o una cifra del Periodo cambiano dopo lo spostamento
del § 4.1; una cifra del riepilogo è diversa da quella del tab a righe arrivate; la finestra dei due
anni non basta a una cifra della vista predefinita (U2 rosso senza mutazione); uno dei limiti del §
2 non è rispettato; una voce di perf/mobile-budget.json si muove; la query a intervallo chiede un
indice che non c'è; una spec di e2e/analisi o e2e/classifica diventa rossa.

Collaudo: § 7 (A–E da te, con script usa-e-getta; F la faccio io quando mi dici «pronto»). Un
branch, un commit, solo dopo il mio OK con il riassunto del diff. SESSION_NOTES.md non si committa.
A commit in develop, ricordami la PR develop → main (regola dell'indice § 8).
```

Model: **Opus 5.5**, effort **medium** — twenty memos moved into one pure function shared with the
server, a second kind on the page-summary contract, performance bounds to hold.
Estimated size: L (≈ 12 files of code, 5 Vitest files, 1 E2E spec, the measure chain with the
census, 6 guides).
