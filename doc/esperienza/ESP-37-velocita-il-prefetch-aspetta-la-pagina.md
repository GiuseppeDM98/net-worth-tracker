# ESP-37 — The shell's links prefetch the other pages only once this page has its figures

> Series `doc/esperienza/` (index: [README.md](README.md)). Depends on nothing. Written on 2026-12-05; every
> `file:line` is cited @ a17ae44d. Owner's point 2 (Velocità), move 4; **decision 71** (the A/B taken in this
> session). The «before» and the probe are in `perf/misure/2026-12-05-a17ae44d/ab-prefetch/`
> (`tempi-4g-lento-A.json` the build as it stands, `-B.json` the same commit with `prefetch={false}`).

## 1. The problem today (evidence on the code)

- **Every link of the shell is a `next/link` with the default prefetch** (`components/layout/SceneLink.tsx:27`,
  used by the sidebar, the tablet rail, the bottom pill and the «Altro» drawer): as soon as the page hydrates,
  Next fetches the route of every link in view, client chunks included (doc/guide/velocita.md:346-350,
  AGENTS.md:323-325).
- **On a slow link that download shares the line with the page's own reads.** Measured at 390 on `4g-lento`,
  where the links in view are the three of the bottom pill: with the prefetch off the first figure arrives
  1046 ms earlier on Cashflow, 2216 on Storico, 2285 on FIRE, 2379 on Compravendita (its `calm`: the path's first
  screen has no figure), 2481 on Previdenza, 2607 on
  Rendimenti; 210–580 KB of other routes' code are not transferred before it; Auth does not move.
- **The probe is not a design**: with the prefetch off for good, the next page pays its code at the tap.

## 2. Goal and acceptance criteria

| `4g-lento`, 390, first access — first figure (Compravendita: `calm`) | A @ a17ae44d | Probe B @ a17ae44d | Bound |
| --- | --- | --- | --- |
| Cashflow | 10304 ms | 9258 | ≤ the day's B + 300 ms |
| Rendimenti | 9863 | 7256 | ≤ the day's B + 300 ms |
| Storico | 18142 | 15926 | ≤ the day's B + 300 ms |
| FIRE | 13223 | 10938 | ≤ the day's B + 300 ms |
| Previdenza | 8713 | 6232 | ≤ the day's B + 300 ms |
| Compravendita | 14798 | 12419 | ≤ the day's B + 300 ms |
| Accumulo (`?tab=accumulo`), the verdict | measured in § 7 A | — | ≤ the day's before + 300 ms |
| A tap on a pill link 5 s after the figures → the next page's first figure (scenario `navigazione`) | measured in § 7 A | — | ≤ the day's before + 10% |

The two columns @ a17ae44d are the evidence the move was planned on, not the bound: the specs implemented before
this one move these very surfaces. The bound is read on the day (criterion 5).

1. No route is prefetched for being in view before the page has been quiet — signed in, the cache restored, no
   query fetching — for one second (an intent, criterion 3, is the exception). Proof: U1, U2, X1.
2. From then on Next prefetches the links in view exactly as today, for the rest of the document's life.
   Proof: U2, X1.
3. A pointer entering a link, a touch starting on it or the keyboard focusing it prefetches that route at
   once, ready or not. Proof: U2.
4. A page that never falls quiet is ready all the same after twenty seconds. Proof: U1.
5. The bounds are re-based on the day: on `develop`, before any change, the before (A) and the probe B (the one
   token `prefetch={false}` on `SceneLink`'s `<Link>`, built with `perf:build`, taken out with the inverse edit
   after the run) are measured with the same command; each surface's after is within 300 ms of that day's B.
   Proof: phase A.

## 3. Decisions

**Owner's.** 71 (measure it now).

**Adopted, reversible.**
(a) «The page has its figures» is read where every page reads: React Query. No page declares anything.
(b) Next keeps doing the prefetch: the link only holds its `prefetch` prop at `false` until the shell is ready.
(c) One second of quiet; twenty seconds at most.
(d) Ready once per document: a navigation inside the app finds the links already prefetching.

**Overturned.** Nothing.

## 4. Solution

### 4.1 `lib/utils/shellPrefetch.ts` (new)

```ts
/** How long no query must have been fetching before the shell may prefetch. */
export const SHELL_PREFETCH_QUIET_MS = 1000;
/** A page that never falls quiet (a read retried for ever) does not hold the prefetch for good. */
export const SHELL_PREFETCH_MAX_WAIT_MS = 20_000;

let ready = false;
const listeners = new Set<() => void>();

export function isShellPrefetchReady(): boolean {
  return ready;
}

/** Once per document; never goes back. */
export function markShellPrefetchReady(): void {
  if (ready) return;
  ready = true;
  listeners.forEach((listener) => listener());
}

export function subscribeShellPrefetch(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** For the tests only. */
export function resetShellPrefetchForTests(): void {
  ready = false;
  listeners.clear();
}
```

### 4.2 `components/layout/ShellPrefetchGate.tsx` (new, `'use client'`), mounted in `app/dashboard/layout.tsx` beside `BottomNavigation`

```tsx
export function ShellPrefetchGate() {
  const { user, loading } = useAuth();
  const isRestoring = useIsRestoring();
  const fetching = useIsFetching();
  const open = !loading && !!user && !isRestoring;
  const quiet = open && fetching === 0;

  // The quiet second: any query that starts fetching begins it again.
  useEffect(() => {
    if (!quiet || isShellPrefetchReady()) return;
    const id = window.setTimeout(markShellPrefetchReady, SHELL_PREFETCH_QUIET_MS);
    return () => window.clearTimeout(id);
  }, [quiet]);

  // The ceiling, from the moment the page is let through.
  useEffect(() => {
    if (!open || isShellPrefetchReady()) return;
    const id = window.setTimeout(markShellPrefetchReady, SHELL_PREFETCH_MAX_WAIT_MS);
    return () => window.clearTimeout(id);
  }, [open]);

  return null;
}
```

### 4.3 `components/layout/SceneLink.tsx`

```tsx
export function SceneLink({ href, onClick, onPointerEnter, onTouchStart, onFocus, prefetch, ...rest }: SceneLinkProps) {
  const navigate = useSceneNavigation();
  const router = useRouter();
  // `false` on the server and until the shell says the page has its figures; then Next's own default.
  const ready = useSyncExternalStore(subscribeShellPrefetch, isShellPrefetchReady, () => false);
  const intent = () => {
    if (!ready && prefetch !== false) router.prefetch(href);
  };
  // …handleClick as today…
  return (
    <Link
      href={href}
      onClick={handleClick}
      prefetch={prefetch ?? (ready ? undefined : false)}
      onPointerEnter={(event) => { onPointerEnter?.(event); intent(); }}
      onTouchStart={(event) => { onTouchStart?.(event); intent(); }}
      onFocus={(event) => { onFocus?.(event); intent(); }}
      {...rest}
    />
  );
}
```

The component's comment says what it now holds. Next's link registers itself again when the prop changes
(`node_modules/next/dist/client/app-dir/link.js:269-282`: its ref callback depends on `prefetchEnabled`).

## 5. Constraints and traps

- **`useIsFetching()` counts every query**, the background rereads of a restored copy too: on a second access
  the prefetch waits for them as well — the code is in the HTTP cache then, and nothing is lost.
- **A lazy tab between two reads** (Allocazione › Accumulo: the tab's chunk, then its queries) can leave more
  than a second of quiet on a slow link: the prefetch starts and shares the line with that tab's reads. Not
  closed here; the measure of § 7 A includes `accumulo`, the table's row bounds it (≤ the day's before + 300
  ms on the verdict), and the measured delay is written in doc/guide/accumulo.md § Per-page blind spots.
- **Panoramica is a dynamic route** (the page with its figures in the HTML): what Next prefetches for it is its
  `loading.tsx` boundary; a tap before ready waits for the server, as any tap before a prefetch does.
- **In development Next never prefetches**: every proof is on the production build.
- **The store is module state**: one per document, `false` on the server; a test resets it.
- **`router.prefetch` on intent** asks for what Next would have asked: no new request once ready.
- **The public pages do not use `SceneLink`.**
- **A change to what a composed page shows first**: nothing; `mobile:census` and `mobile:budget` green.
- **No dependency upgrade.**

## 6. Tests per level (each with the mutation that proves it)

| # | File | Asserts | Mutation that must turn it red |
| --- | --- | --- | --- |
| U0 | `__tests__/shellPrefetch.test.ts` (new) | `markShellPrefetchReady()` notifies each listener once and never again; an unsubscribed listener is not called; `resetShellPrefetchForTests()` returns to not ready | drop the `if (ready) return;` guard |
| U1 | `__tests__/shellPrefetchGate.test.tsx` (new, `dom`, fake timers; Auth, `useIsRestoring` and `useIsFetching` mocked) | not ready while Auth loads, while restoring, while a query fetches; ready 1000 ms after the quiet begins, not at 999; a fetch that starts at 600 ms begins the second again; never quiet → ready at 20 000 ms from the gate; ready stays ready | start the quiet second while restoring |
| U2 | `__tests__/sceneLink.test.tsx` (new, `dom`; `next/link` stubbed to record its props, `useRouter` mocked) | before ready the link gets `prefetch={false}`; after `markShellPrefetchReady()` it gets `undefined`; a caller's `prefetch={false}` stays `false`; before ready a pointer enter, a touch start and a focus each call `router.prefetch(href)`, after ready none does; the caller's own handlers still run | pass `prefetch` through unchanged |
| X1 | `e2e/shell.prefetch.spec.ts` (new; production build only — it opens with `test.skip(!E2E_ON_BUILD, 'next dev never prefetches')`, the flag of `e2e/emulator.ts:35`; every Firestore request held at the gate of `e2e/cashflow.reread-hold.spec.ts:49-54`) | on Cashflow, while the reads are held — watched for 10 s, under the gate's 20 s ceiling — no request carries the header `next-router-prefetch` nor an `_rsc` of another route; released, within 5 s there is one for each link in view | `SceneLink` passes `prefetch` through unchanged (a `next-router-prefetch` request inside the held window) |

## 7. Guided verification (WORKFLOW.md § 2)

A. `npx tsc --noEmit`, `npm run lint`, Vitest under the three zones, `npx knip`, `npm run build`. Detached:
`npm run perf:build`, `npm run perf:serve`, `npm run perf:budget -- --dist=.next-perf
--serve-url=http://localhost:3200` (the estimate: no route moves more than 0.5 KB gz; a ceiling that would be
crossed follows doc/guide/velocita.md § Il ratchet e il tetto alzato — up to 1 KB gz it rises with its
`raisedBy` and the register's row, beyond that the session stops), emulators + `e2e:seed:census` +
`--step=seed`, then the measure's script — the most recent `misura.mjs` under `perf/misure/`, copied (index §
7, C27) — on `develop` first, on the probe build of criterion 5 (`--label=esp-37-sonda`) and on the branch
after: `--step=times --runs=3 --profiles=4g-lento --scenarios=primo
--surfaces=fire,cashflow,rendimenti,previdenza,storico,compravendita,accumulo --label=esp-37-prima|esp-37-dopo`
and the scenario added to the copy, `--scenarios=navigazione` (signed in on Panoramica at 390, the figures
settled, five seconds, a tap on the pill's Cashflow link: from the tap to Cashflow's first figure; it starts cold, as `primo` does — a
new context, IndexedDB cleared, the HTTP cache empty — on the before and on the after); the table
of § 2 in the folder's `README.md`. `mobile:census` + `mobile:budget` green. B. `npx playwright test e2e/shell
e2e/bundle.lazy` (X1 skips itself on `next dev`), then `npm run test:e2e -- e2e/shell.prefetch` for X1 on the
production build, headless, in the app's Terminal panel. C. A throwaway Playwright script on the
production build at 390 and 1440, `4g-lento`: the list of requests with their times — none for another route
before the first figure, the routes in view after it; a tap on a link before ready still lands. D. Nothing
visual. E. Keyboard: Tab onto a sidebar link before ready prefetches it. F. The owner on his phone, after the
merge: Cashflow and Storico opened cold. G. Throwaway scripts deleted; processes stopped by PID.

## 8. Putting it into service

No rules, no index, no migration, no flag. PR `develop` → `main`.

## 9. Documentation

- `doc/guide/velocita.md`, the paragraph «Il prefetch dei link della shell» (in § Baseline in vigore) —
  rewritten: the prefetch waits for the page: the signal, the second, the ceiling, the A/B's table; a row on top
  of the table «Le sessioni della velocità (2026-12)». `doc/guide/accumulo.md` § Per-page blind spots — the
  lazy tab's quiet gap, with the measured delay.
- AGENTS.md (323–325) — «Next prefetches every shell link's route, client chunks included» gains «once the page
  has been quiet for a second (`ShellPrefetchGate`)».
- `doc/guide/shell.md` — § Navigation: a `SceneLink` holds Next's prefetch at `false` until `ShellPrefetchGate`
  marks the page quiet, and prefetches on intent before; § Files: `components/layout/ShellPrefetchGate.tsx`,
  `lib/utils/shellPrefetch.ts`.
- CLAUDE.md — «Latest» replaced. DESIGN.md, README.md — nothing.
- `doc/esperienza/README.md` § 6 — the row of 37 to `implemented`, with the measured afters.

## 10. Declared out of scope

- Prefetching by the page's own declaration. A lazy tab's quiet gap (§ 5): measured in § 7 A on `accumulo`; its
  heir is doc/guide/accumulo.md § Per-page blind spots.
- Links outside the shell (a tile's link to another page keeps Next's default).

## 11. The prompt that implements it

```
Ciao, in questa sessione vorrei implementare la spec doc/esperienza/ESP-37-velocita-il-prefetch-aspetta-la-pagina.md

Contesto, prima di toccare qualsiasi file (le regole del repo cambiano il modo di lavorare):
- Leggi WORKFLOW.md (regole di sessione e di collaudo; l'ultima sezione dice come si
  applicano in questo repo)
- Leggi AGENTS.md (pattern, convenzioni, gotcha)
- CLAUDE.md (l'indice: che cos'è e dove sta ogni cosa, lo stato corrente) è già nel
  contesto: usalo per trovare la guida giusta
- Leggi la spec per intero e l'indice della serie doc/esperienza/README.md (decisioni, contratti
  condivisi, regole della serie)
- Leggi doc/guide/velocita.md (il paragrafo «Il prefetch dei link della shell»), doc/guide/shell.md,
  doc/guide/e2e-playwright.md e il README di perf/misure/2026-12-05-a17ae44d/ (§ The A/B on the
  links' prefetch) PRIMA di scrivere codice in quei domini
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

Due cose PRIMA di scrivere codice. Uno: la misura del «prima» e quella della sonda B (criterio 5) si
prendono su develop lo stesso giorno, sulla stessa macchina, con la `misura.mjs` più recente copiata nella
cartella nuova e lo scenario `navigazione` aggiunto (§ 7 A). Due: ricordati che la misura occupa la macchina: dimmi quando stai
per lanciarla, niente altro in esecuzione, la catena staccata e seguita come dice WORKFLOW.md § 3.

Implementa la spec così com'è scritta, nell'ordine: lo scenario `navigazione` nello script e la
misura del «prima» e della sonda, il modulo con U0 (§ 4.1), il componente nel layout con U1 (§ 4.2), `SceneLink` con U2
(§ 4.3), X1; poi la misura del «dopo», i documenti del § 9 e la riga 37 di doc/esperienza/README.md
§ 6 a `implemented` con i dopo misurati. OGNI test nuovo del § 6 (X1 compreso, sulla build) va visto rosso con la sua
mutazione prima di tenerlo. Il codice del § 4 è già scritto nella spec: copialo.

Nessun modello si chiama in questa sessione.

Fermati e chiedimi se: una superficie della tabella del § 2 resta a più di 300 ms dalla sonda B del giorno; il
tocco su un link cinque secondi dopo le cifre costa più del 10% in più del prima del giorno; un tetto di
perf/budget.json dovrebbe salire di più di 1 KB gz; dopo il segnale Next
non prefetcha i link in vista; un link della shell non naviga più come scena; il verdetto di
Accumulo arriva più di 300 ms dopo il prima del giorno; una spec di e2e/shell o
e2e/bundle.lazy diventa rossa.

Collaudo: § 7 (A–E da te, con script usa-e-getta; F la faccio io quando mi dici «pronto»). Un
branch, un commit, solo dopo il mio OK con il riassunto del diff. SESSION_NOTES.md non si committa.
Con il commit in develop ricordami la PR develop → main (regola dell'indice § 8): la mia fase F è in
produzione, dopo il merge.

Oltre ad automatizzare le fasi A–E del collaudo, automatizza anche la F, il giro guidato di
WORKFLOW.md § 3, sul mirror: all'inizio della sessione, prima di toccare il codice, cattura sulla
base di partenza le schermate di ciò che cambierà; a lavoro finito ricatturale identiche, con le
fixture ancora vive. Poi dammi l'esito del collaudo in un artifact che spieghi il collaudo fase per
fase e, per ogni schermata, mostri il prima e il dopo come una coppia: al clic si aprono insieme a
schermo intero, alla stessa scala, con un cursore da trascinare per confrontarle e la barra
spaziatrice per alternarle sullo stesso punto.
```

Model: **Sonnet 5.5**, effort **medium** — one small store, one component, one link, a measure
before and after.
Estimated size: S (4 files of code, 3 Vitest files, 1 E2E spec, three measure chains, 4 guides).
