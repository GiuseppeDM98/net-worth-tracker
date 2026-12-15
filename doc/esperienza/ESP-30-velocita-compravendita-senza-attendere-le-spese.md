# ESP-30 — Compravendita opens without waiting for the whole cashflow

> Series `doc/esperienza/` (index: [README.md](README.md)). Depends on ESP-22 (a green base). Written on
> 2026-12-05; every `file:line` is cited @ a17ae44d. Owner's point 2 (Velocità), move 1 «the first screen waits
> only for what it shows». The «before» is the photograph `perf/misure/2026-12-05-a17ae44d/`
> (`tempi-4g-lento.json`, `tempi-4g-buono.json`).

## 1. The problem today (evidence on the code)

- **The first question of the path waits for every movement the account ever recorded.**
  `components/assets/compravendita/CompravenditaClient.tsx` reads five things (42–46: assets, settings,
  categories, cost centres, `useExpenses(ownerId)` — the whole collection) and shows the skeleton until all five
  are in (50, 81–87).
- **The first two screens read no expense.** `context.expenses` is read in four places, all after the property
  is chosen: `screensFor` (whether the screen «serie» exists, `lib/utils/realEstateOperationDraft.ts:74`), the
  prefill on leaving «immobile» (193–195: the deposits received, the series to stop), the plan
  (`lib/utils/realEstateOperationPlan.ts:576`) and the screen «serie»
  (`components/assets/compravendita/CompravenditaScreens.tsx:425`).
- On `4g-lento` the path is calm 15527 ms after navigation, 10930 ms after Auth (4597); on `4g-buono` the gap is
  3526 ms. A page that reads no expense waits 2892 ms after Auth on the same account and link (Patrimonio).

## 2. Goal and acceptance criteria

| | Today | Expected | Bound |
| --- | --- | --- | --- |
| Compravendita calm, `4g-lento`, first visit | 15527 ms | ≈ 7500 ms | ≤ 9500 ms |
| The same, `4g-buono` | 4773 ms | ≈ 2200 ms | ≤ 3300 ms |

1. The first screen is on screen once assets, settings, categories and cost centres are read; the expenses keep
   loading behind it. Proof: U2, phase A.
2. «Avanti» on «immobile» waits for the expenses: its label reads «Leggo i movimenti…», it is disabled, and it
   becomes «Avanti» when they land; the reducer refuses `next` from «immobile» without them. Proof: U1, U2.
3. A draft restored on a screen after «immobile» shows the path's skeleton until the expenses are in. Proof: U2.
4. A failed read of the expenses is the page's notice, as today. Proof: U2.
5. The plan, the summary and what «Conferma» writes are unchanged for every (kind, event). Proof: the existing
   Vitest of the plan and the draft, `e2e/assets.compravendita.spec.ts`.

## 3. Decisions

**Owner's.** None beyond the series' rules.

**Adopted, reversible.**
(a) One rule, whatever the operation: the two screens before the property is confirmed («operazione»,
«immobile») need no expense; everything after has them all. Not «only a sale at its rogito waits»: a rule per
(kind, event) would have to follow every future reader of `context.expenses`.
(b) «Passo n di N» may gain a step when the expenses land on one of the first two screens (the screen «serie» of
a sale): the list of screens already moves with the answers.
(c) The wait is on the button, with words, not a second skeleton.

**Overturned.** Nothing.

## 4. Solution

### 4.1 `lib/utils/realEstateOperationPlan.ts`

`RealEstatePlanContext` (52–63) gains, after `expenses`:

```ts
  /**
   * Whether `expenses` is the account's whole cashflow or still an empty stand-in: the path opens
   * before the read lands (2026-12) and nothing past the property screen may run without it.
   */
  expensesReady: boolean;
```

### 4.2 `lib/utils/realEstateOperationDraft.ts`

```ts
/** The screens answered before the expenses are read: they ask what and which house, and read no movement. */
const SCREENS_BEFORE_EXPENSES: readonly RealEstateOperationScreen[] = ['operazione', 'immobile'];

/** Whether a screen can be shown without the account's expenses. */
export function screenNeedsExpenses(screen: RealEstateOperationScreen): boolean {
  return !SCREENS_BEFORE_EXPENSES.includes(screen);
}

/** Whether «Avanti» on this screen must wait for the expenses: the next screen, or the prefill, reads them. */
export function nextWaitsForExpenses(screen: RealEstateOperationScreen, context: RealEstatePlanContext): boolean {
  return screen === 'immobile' && !context.expensesReady;
}
```

In the reducer's `case 'next'` (234), first line:
`if (nextWaitsForExpenses(draft.screen, action.context)) return draft;`.

### 4.3 `components/assets/compravendita/CompravenditaClient.tsx`

- Line 50: `const { loading, loadFailed: gateFailed } = composeReadState([assetsQuery, settingsQuery,
  categoriesQuery, costCentersQuery]);` and `const loadFailed = gateFailed || expensesQuery.isError;`.
- In `context` (52–65): `expensesReady: expensesQuery.data !== undefined,` after `expenses`, and
  `expensesQuery.data` stays in the dependencies.
- The notice and its retry (99–119) are unchanged: they already name the movements and refetch the five.

### 4.4 `components/assets/compravendita/CompravenditaWizard.tsx`

- After the component's last hook, `const plan = useMemo(…)` (66), and before `if (run.kind === 'done')` (101):
  if `screenNeedsExpenses(screen) && !context.expensesReady`, the wizard returns
  `<TileGridSkeleton cells={[{ span: 12, rows: 2 }]} />`. Never right after line 57: the two `useMemo` of 58 and
  66 would become conditional.
- Right after `const running = run.kind === 'running';` (117) and before `statusText`:
  `const waitingForExpenses = nextWaitsForExpenses(screen, context);`.
- `statusText` (118) becomes `run.kind === 'failed' ? run.message : block ?? refusal ?? (waitingForExpenses ? 'Sto
  leggendo i movimenti del conto: serve per sapere quali serie toccano questa casa.' : null)` — the card's
  status line is already a live region.
- The primary (119–122) becomes `{ label: waitingForExpenses ? 'Leggo i movimenti…' : 'Avanti', onClick: () =>
  dispatch({ type: 'next', context }), disabled: block !== null || waitingForExpenses }`.

## 5. Constraints and traps

- **`readStoredDraft` runs in the reducer's initialiser** (48): the restored screen is known at the first
  render, so criterion 3 needs no effect.
- **`prefillForProperty` runs on leaving «immobile»** (238–241) and reads the deposits: that is why the wait is
  on that button and not on the next screen.
- **`initialAnswers(context)` reads no expense** — if a future default does, it belongs after «immobile».
- **The one test fixture that builds the context, `makeContext` (`__tests__/fixtures/realEstateOperation.ts`,
  71–83), gains `expensesReady: true`**; every existing test reads it through `makeContext` or a spread of it.
- **The copy is Italian and names what is being read.** The wait of a screen that cannot be drawn stays the
  skeleton (DESIGN → The Absence-Has-Three-Names Rule: «a wait is a fourth state», `TileGridSkeleton`); a wait
  that holds only the NEXT step is said on its control, as a row's write actions already wait on a read
  (`components/ui/row-actions-hold.tsx`, doc/guide/stati.md). DESIGN.md is not amended.
- **A failed expense read while the first two screens are being answered** replaces the card with the page's
  notice, as any failed read of the path does today: the draft is stored in the browser and «Riprova» reads again.
- **No owner data. No dependency upgrade.**

## 6. Tests per level (each with the mutation that proves it)

| # | File | Asserts | Mutation that must turn it red |
| --- | --- | --- | --- |
| U1 | `__tests__/realEstateOperationDraft.test.ts` (cases added) | `screenNeedsExpenses`: false for «operazione» and «immobile», true for each of the other ten; the reducer's `next` from «immobile» with `expensesReady: false` returns the same draft (same reference), with `true` it advances and prefills; `next` from «operazione» advances either way | drop the guard from `case 'next'` |
| U2 | `__tests__/compravenditaClient.test.tsx` (new, `dom`; `useAssets`, `useSettings`, `useExpenseCategories`, `useCostCenters`, `useExpenses`, `useAuth`, `useActiveAccount`, `useDemoMode` and `@/lib/services/realEstateOperationService` mocked with `vi.mock`, the modules of `lib/firebase/` stubbed as in `__tests__/accruedRowLocks.test.tsx`, the tree inside a `QueryClientProvider` — the wizard calls `useQueryClient`) | four reads in and the expenses pending → the first question is rendered; on «immobile» the button reads «Leggo i movimenti…» and is disabled, then «Avanti» when the mock lands; a stored draft on «costi» → the skeleton, then the screen; the expenses failed → the page's notice | put `expensesQuery` back into `composeReadState` |
| U3 | the existing tests of the plan and of the draft | green with `expensesReady: true` in `makeContext` | `expensesReady: false` in `makeContext` (the draft's `next` from «immobile» no longer advances) |

## 7. Guided verification (WORKFLOW.md § 2)

A. `npx tsc --noEmit`, `npm run lint`, Vitest under the three zones, `npx knip`, `npm run build`. Detached:
`npm run perf:build`, `npm run perf:budget -- --dist=.next-perf` (no route above its ceiling; nothing to write),
emulators + `perf:serve` + `e2e:seed:census`; `perf/misure/2026-12-05-a17ae44d/misura.mjs` copied into the new
folder `perf/misure/<date>-<commit>/` (index § 7, C27) and the copy run: `--step=seed`, then
`node perf/misure/<date>-<commit>/misura.mjs --step=times --runs=3 --profiles=4g-lento,4g-buono --scenarios=primo --surfaces=compravendita,patrimonio --label=esp-30`
(`patrimonio` is the control); a `README.md` with the table of § 2. The volume stays seeded for C. B. `npx playwright test
e2e/assets.compravendita`, headless, in the app's Terminal panel. C. A throwaway Playwright script, production build,
the `4g-lento` throttle on the seeded volume: the first question answered and «immobile» reached before the
expenses land (the button reads «Leggo i movimenti…», then «Avanti»: it never advances by itself); a sale at its rogito of the fixture's house, after the script has added through the Admin SDK on the emulator
one monthly series linked to it (`recurringParentId`, `linkedCashAssetId` = the house, a round invented amount,
occurrences from next month — the census fixture has no series): the screen «serie» lists it and the
summary stops it; a purchase end to end; a draft left on «costi», the page reloaded; a screenshot at 390 and at
768 with the button waiting (one line, the card does not move when «Avanti» comes back). Then
`misura.mjs --step=unseed` and `npm run e2e:seed:census` again (C's runs write on the census fixture). D. The impeccable detector
on the card with the waiting button. E. Keyboard: Enter on the disabled button does nothing; the status line is
announced once. F. The owner, in the 390 × 844 window the session opens on the emulator (WORKFLOW.md § 2; his
phone cannot reach emulators bound to 127.0.0.1): a purchase to the summary. G. Throwaway
scripts deleted; processes stopped by PID.

## 8. Putting it into service

No rule, no index, no migration. PR `develop` → `main` at the end of this spec.

## 9. Documentation

- `doc/guide/compravendita.md` — § Files (line 14, «the five reads»): four gate the path, the expenses gate the
  third screen on;
  § Per-page blind spots — «Passo n di N» can gain a step on the first two screens; the button that waits.
- `doc/guide/stati.md` — the path as an example of a wait said on the control.
- `doc/guide/velocita.md` — a row on top of the table «Le sessioni della velocità (2026-12)»: the two rows
  of § 2 before → after (median of three, `4g-lento` and `4g-buono`, `primo`), Patrimonio as the control, the
  folder of the measure. CLAUDE.md — «Latest» replaced. AGENTS.md, DESIGN.md, README.md — nothing.
- `doc/esperienza/README.md` § 6 — the row of 30 to `implemented`, with the measured after.

## 10. Declared out of scope

- Reading the expenses by window on this path (the series to stop can be anywhere in the future, the deposits
  anywhere in the past).
- Piano's and Consulente's gates (measured: the `load` event at 427 and 450 ms on a second access, `4g-lento` —
  `tempi-4g-lento.json`; neither reads an expense).

## 11. The prompt that implements it

```
Ciao, in questa sessione vorrei implementare la spec doc/esperienza/ESP-30-velocita-compravendita-senza-attendere-le-spese.md

Contesto, prima di toccare qualsiasi file (le regole del repo cambiano il modo di lavorare):
- Leggi WORKFLOW.md (regole di sessione e di collaudo; l'ultima sezione dice come si
  applicano in questo repo)
- Leggi AGENTS.md (pattern, convenzioni, gotcha)
- CLAUDE.md (l'indice: che cos'è e dove sta ogni cosa, lo stato corrente) è già nel
  contesto: usalo per trovare la guida giusta
- Leggi la spec per intero e l'indice della serie doc/esperienza/README.md (decisioni, contratti
  condivisi, regole della serie)
- Leggi doc/guide/compravendita.md e doc/guide/stati.md (per intero), doc/guide/velocita.md e il
  README di perf/misure/2026-12-05-a17ae44d/ PRIMA di scrivere codice in quei domini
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

Due cose PRIMA di scrivere codice. Uno: controlla che ESP-22 e ESP-29 siano implementate e ritirate (le loro righe non sono più nell'indice § 6 e
il ritiro è nel git log di develop). Due:
ricordati che la misura occupa la macchina: dimmi quando stai per lanciarla, niente altro in
esecuzione, la catena staccata e seguita come dice WORKFLOW.md § 3; il «prima» è la fotografia
(tempi-4g-lento.json, tempi-4g-buono.json), il «dopo» lo misuri tu con lo stesso script.

Implementa la spec così com'è scritta, nell'ordine: il campo del contesto (§ 4.1) e la fixture
`makeContext`, le due funzioni e la guardia del reducer con U1 (§ 4.2), il client (§ 4.3), il wizard
(§ 4.4), U2; poi la misura del § 7 A, i documenti del § 9 e la riga 30 di doc/esperienza/README.md §
6 a `implemented` con il dopo misurato. OGNI test nuovo del § 6 va visto rosso con la sua mutazione
prima di tenerlo. Il codice del § 4 è già scritto nella spec: copialo.

Nessun modello si chiama in questa sessione.

Fermati e chiedimi se: trovi un quinto lettore di `context.expenses` che gira sulle prime due
schermate; il piano o il riepilogo di una vendita al rogito cambiano rispetto a prima; il percorso
resta sopra 9500 ms su 4g-lento o sopra 3300 ms su 4g-buono; e2e/assets.compravendita.spec.ts diventa rossa.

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

Model: **Sonnet 5.5**, effort **medium** — one path, one flag through a pure reducer, a measure at
the end.
Estimated size: S (4 files of code, 2 Vitest files, one measure chain, 3 guides).
