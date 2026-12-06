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
- Line 122: `const waitingForExpenses = nextWaitsForExpenses(screen, context);` and the primary becomes
  `{ label: waitingForExpenses ? 'Leggo i movimenti…' : 'Avanti', onClick: () => dispatch({ type: 'next',
  context }), disabled: block !== null || waitingForExpenses }`.
- `statusText` (119): `run.kind === 'failed' ? run.message : block ?? refusal ?? (waitingForExpenses ? 'Sto
  leggendo i movimenti del conto: serve per sapere quali serie toccano questa casa.' : null)` — the card's
  status line is already a live region.

## 5. Constraints and traps

- **`readStoredDraft` runs in the reducer's initialiser** (48): the restored screen is known at the first
  render, so criterion 3 needs no effect.
- **`prefillForProperty` runs on leaving «immobile»** (238–241) and reads the deposits: that is why the wait is
  on that button and not on the next screen.
- **`initialAnswers(context)` reads no expense** — if a future default does, it belongs after «immobile».
- **Every test fixture that builds a `RealEstatePlanContext` gains `expensesReady: true`**: `tsc` lists them.
- **The copy is Italian and names what is being read** (DESIGN → The Absence-Has-Three-Names Rule: loading is
  said, not drawn twice).
- **No owner data. No dependency upgrade.**

## 6. Tests per level (each with the mutation that proves it)

| # | File | Asserts | Mutation that must turn it red |
| --- | --- | --- | --- |
| U1 | `__tests__/realEstateOperationDraft.test.ts` (cases added) | `screenNeedsExpenses`: false for «operazione» and «immobile», true for each of the other ten; the reducer's `next` from «immobile» with `expensesReady: false` returns the same draft (same reference), with `true` it advances and prefills; `next` from «operazione» advances either way | drop the guard from `case 'next'` |
| U2 | `__tests__/compravenditaClient.test.tsx` (new, `dom`; the five hooks mocked) | four reads in and the expenses pending → the first question is rendered; on «immobile» the button reads «Leggo i movimenti…» and is disabled, then «Avanti» when the mock lands; a stored draft on «costi» → the skeleton, then the screen; the expenses failed → the page's notice | put `expensesQuery` back into `composeReadState` |
| U3 | the existing tests of the plan and of the draft | green with `expensesReady: true` in their contexts | — |

## 7. Guided verification (WORKFLOW.md § 2)

A. `npx tsc --noEmit`, `npm run lint`, Vitest under the three zones, `npx knip`, `npm run build`. Detached:
`npm run perf:build`, `npm run perf:budget -- --dist=.next-perf` (no route above its ceiling; nothing to write),
emulators + `perf:serve` + `e2e:seed:census` + `misura.mjs --step=seed`, then
`node perf/misure/2026-12-05-a17ae44d/misura.mjs --step=times --runs=3 --profiles=4g-lento,4g-buono --scenarios=primo --surfaces=compravendita,patrimonio --out=perf/misure/<date>-<commit> --label=esp-30`
(`patrimonio` is the control), `--step=unseed`; a `README.md` with the table of § 2. B. `npx playwright test
e2e/assets.compravendita`, headless, in the app's Terminal panel. C. A throwaway Playwright script, production build,
the `4g-lento` throttle on the seeded volume: the first question answered and «immobile» reached before the
expenses land (the button reads «Leggo i movimenti…», then «Avanti»: it never advances by itself); a sale at its rogito of a house with a recurring series: the screen «serie» lists it and the
summary stops it; a purchase end to end; a draft left on «costi», the page reloaded. D. The impeccable detector
on the card with the waiting button. E. Keyboard: Enter on the disabled button does nothing; the status line is
announced once. F. The owner on his phone, on the emulator build: a purchase to the summary. G. Throwaway
scripts deleted; processes stopped by PID.

## 8. Putting it into service

No rule, no index, no migration. PR `develop` → `main` at the end of this spec.

## 9. Documentation

- `doc/guide/compravendita.md` — § Files (line 14, «the five reads»): four gate the path, the expenses gate the
  third screen on;
  § Per-page blind spots — «Passo n di N» can gain a step on the first two screens; the button that waits.
- `doc/guide/stati.md` — the path as an example of a wait said on the control.
- `doc/guide/velocita.md` — the row. CLAUDE.md — «Latest» replaced. AGENTS.md, DESIGN.md, README.md — nothing.
- `doc/esperienza/README.md` § 6 — the row of 30 to `implemented`, with the measured after.

## 10. Declared out of scope

- Reading the expenses by window on this path (the series to stop can be anywhere in the future, the deposits
  anywhere in the past).
- Piano's and Consulente's gates (measured: 427–450 ms on a second access, no expense read).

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

Due cose PRIMA di scrivere codice. Uno: controlla che ESP-22 sia `implemented` nell'indice § 6. Due:
ricordati che la misura occupa la macchina: dimmi quando stai per lanciarla, niente altro in
esecuzione, la catena staccata e seguita come dice WORKFLOW.md § 3; il «prima» è la fotografia
(tempi-4g-lento.json, tempi-4g-buono.json), il «dopo» lo misuri tu con lo stesso script.

Implementa la spec così com'è scritta, nell'ordine: il campo del contesto (§ 4.1) e le fixture che
`tsc` elenca, le due funzioni e la guardia del reducer con U1 (§ 4.2), il client (§ 4.3), il wizard
(§ 4.4), U2; poi la misura del § 7 A, i documenti del § 9 e la riga 30 di doc/esperienza/README.md §
6 a `implemented` con il dopo misurato. OGNI test Vitest del § 6 va visto rosso con la sua mutazione
prima di tenerlo. Il codice del § 4 è già scritto nella spec: copialo.

Nessun modello si chiama in questa sessione.

Fermati e chiedimi se: trovi un quinto lettore di `context.expenses` che gira sulle prime due
schermate; il piano o il riepilogo di una vendita al rogito cambiano rispetto a prima; il percorso
su 4g-lento resta sopra 9500 ms; e2e/assets.compravendita.spec.ts diventa rossa.

Collaudo: § 7 (A–E da te, con script usa-e-getta; F la faccio io quando mi dici «pronto»). Un
branch, un commit, solo dopo il mio OK con il riassunto del diff. SESSION_NOTES.md non si committa.
A commit in develop, ricordami la PR develop → main (regola dell'indice § 8).
```

Model: **Sonnet 5.5**, effort **medium** — one path, one flag through a pure reducer, a measure at
the end.
Estimated size: S (4 files of code, 2 Vitest files, one measure chain, 3 guides).
