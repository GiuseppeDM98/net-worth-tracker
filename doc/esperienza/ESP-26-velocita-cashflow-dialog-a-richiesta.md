# ESP-26 — Cashflow's expense dialogs load when they are needed

> Series `doc/esperienza/` (index: [README.md](README.md)). Depends on ESP-25 (the rule «a dialog on demand»,
> `__tests__/lazyDialogs.test.ts`). Written on 2026-12-05; every `file:line` is cited @ a17ae44d. Owner's
> point 2 (Velocità), move 3 «load only when needed». The «before» is the photograph
> `perf/misure/2026-12-05-a17ae44d/` (`budget.txt`, `tempi-4g-lento.json`).

## 1. The problem today (evidence on the code)

- **Tracciamento, the default tab, carries three dialogs in the page's first load.**
  `components/cashflow/ExpenseTrackingTab.tsx` imports `ExpenseDialog` (72), `SeriesDeleteDialog` (76) and
  `LinkSeriesDialog` (77) statically; `ExpenseDialog` brings `CategoryManagementDialog` with it
  (`components/expenses/ExpenseDialog.tsx:73`). Together 89.4 KB gz of `/dashboard/cashflow`'s 800.9, the
  heaviest route of the app.
- **Unlike Patrimonio's, they are mounted while closed**: `<ExpenseDialog open={dialogOpen} …>` (1010–1016),
  `<SeriesDeleteDialog request={seriesRequest} …>` (1019–1034), `<LinkSeriesDialog request={linkRequest} …>`
  behind `ownerId &&` (1037–1048). A `lazyComponent` mounted closed downloads its chunk at once
  (`components/ui/lazy-component.tsx:68-70`), during the Firestore wait.
- **Two things that are not dialogs live in a dialog's file**: `resolveSeriesDeleteMode` and the type
  `SeriesDeleteRequest` (`components/expenses/SeriesDeleteDialog.tsx:23-35`), imported as values by
  `ExpenseTrackingTab.tsx:76`, `components/cashflow/TransactionFeed.tsx:41` and
  `components/expenses/ExpenseTable.tsx:67` — and `ExpenseTable` renders a `SeriesDeleteDialog` of its own
  (686–695).
- On `4g-lento` Cashflow hydrates at 6012 ms.

## 2. Goal and acceptance criteria

| | Today | Expected |
| --- | --- | --- |
| `/dashboard/cashflow` initial JS (KB gz) | 800.9 | ≈ 712 |
| Ceiling | 803 | ≈ 726 after `--write` |
| Hydrated / Auth, `4g-lento` | 6012 ms | ≈ 5420 ms |

1. From `app/dashboard/cashflow/page.tsx` no static route reaches `ExpenseDialog.tsx`,
   `SeriesDeleteDialog.tsx`, `LinkSeriesDialog.tsx`, `CategoryManagementDialog.tsx`. Proof: U1.
2. A dialog is not rendered until its first opening and stays mounted after it, so its exit, its focus return
   and its state between two openings are what they are today. Proof: U2, phase C.
3. The three chunks are not in the first JavaScript, arrive while idle after the data, and «Nuova Spesa»
   pressed before that still opens the dialog. Proof: X1.
4. The route loses at least 75 KB gz; the ceiling drops with `--write`. Proof: phase A.

## 3. Decisions

**Owner's.** None beyond the series' rules.

**Adopted, reversible.**
(a) `useOpenedOnce(open)` in `components/ui/lazy-component.tsx`: `false` until the first `true`, then `true`
for the life of the host. It is the recipe for every dialog that today is mounted closed (ESP-28 reuses it).
(b) The pure rule and its types move to `lib/utils/seriesDelete.ts`; no re-export from the dialog (knip).
(c) `ExpenseTable`'s own `SeriesDeleteDialog` goes through the same lazy module.
(d) `components/cashflow/CostCenterDetail.tsx:111` keeps its static `ExpenseDialog`: it lives in a tab that is
already a chunk on demand.
(e) `MobileFiltersDrawer` stays static: it owns its trigger (2.7 KB gz).

**Overturned.** Nothing.

## 4. Solution

### 4.1 `lib/utils/seriesDelete.ts` (new)

`SeriesDeleteMode`, `SeriesDeleteRequest` and `resolveSeriesDeleteMode` move here verbatim, with the comment of
line 30. `SeriesDeleteDialog.tsx` imports the two types from it; `ExpenseTrackingTab.tsx:76`,
`TransactionFeed.tsx:41`, `ExpenseTable.tsx:67` and `LinkSeriesDialog.tsx:36` (`SeriesDeleteMode`) change path.

### 4.2 `components/ui/lazy-component.tsx`

```ts
/**
 * Whether something has been opened at least once. A dialog on demand is rendered behind it: not
 * before its first opening (a mounted `lazyComponent` downloads its chunk at once), and for good
 * after it, so the exit animation, the focus return and what the dialog remembers stay its own.
 */
export function useOpenedOnce(open: boolean): boolean {
  const [opened, setOpened] = useState(open);
  if (open && !opened) setOpened(true);
  return open || opened;
}
```

### 4.3 `components/expenses/lazyExpenseDialogs.tsx` (new)

```tsx
'use client';

/**
 * The three dialogs of a movement, each a chunk of its own (2026-12, doc/guide/velocita.md): 89 KB gz
 * of Cashflow's first load for something nobody had opened. Rendered behind `useOpenedOnce`,
 * preloaded once Tracciamento's rows are in (`EXPENSE_DIALOGS`).
 */

import { lazyComponent } from '@/components/ui/lazy-component';

export const LazyExpenseDialog = lazyComponent(() => import('./ExpenseDialog').then((module) => module.ExpenseDialog));
export const LazySeriesDeleteDialog = lazyComponent(() => import('./SeriesDeleteDialog').then((module) => module.SeriesDeleteDialog));
export const LazyLinkSeriesDialog = lazyComponent(() => import('./LinkSeriesDialog').then((module) => module.LinkSeriesDialog));

/** Module-level, for `usePreloadWhenIdle`. */
export const EXPENSE_DIALOGS = [LazyExpenseDialog, LazySeriesDeleteDialog, LazyLinkSeriesDialog] as const;
```

### 4.4 `components/cashflow/ExpenseTrackingTab.tsx`

- Lines 72, 76, 77: `import type { SavedExpense }` and `import type { LinkSeriesRequest }` stay on the dialogs'
  files; the three components come from `lazyExpenseDialogs`; the rule and its type from
  `@/lib/utils/seriesDelete`.
- Beside the three states (`dialogOpen` 348, `seriesRequest`, `linkRequest` 388):
  `const expenseDialogMounted = useOpenedOnce(dialogOpen);`,
  `const seriesDialogMounted = useOpenedOnce(seriesRequest !== null);`,
  `const linkDialogMounted = useOpenedOnce(linkRequest !== null);`, and
  `usePreloadWhenIdle(EXPENSE_DIALOGS, !loading);` — all above the first early return (1052).
- In `dialogs` (1007–1049): `{expenseDialogMounted && <LazyExpenseDialog fallback={null} open={dialogOpen} … />}`,
  `{seriesDialogMounted && <LazySeriesDeleteDialog fallback={null} request={seriesRequest} … />}`,
  `{ownerId && linkDialogMounted && <LazyLinkSeriesDialog fallback={null} request={linkRequest} … />}` — same
  props.

### 4.5 `components/expenses/ExpenseTable.tsx`

Line 67 as above; `const seriesDialogMounted = useOpenedOnce(seriesRequest !== null);` beside the state (323);
686–695 becomes `{seriesDialogMounted && <LazySeriesDeleteDialog fallback={null} … />}`.

### 4.6 The probe (`e2e/chunkProbe.ts`)

```ts
/** A movement's dialogs, on demand since 2026-12 (components/expenses/lazyExpenseDialogs.tsx). */
expenseDialog: { text: 'Campi rate incompleti o non validi', module: 'components/expenses/ExpenseDialog.tsx' },
seriesDeleteDialog: { text: 'Elimina una rata o il piano', module: 'components/expenses/SeriesDeleteDialog.tsx' },
linkSeriesDialog: { text: 'Movimenti · Serie', module: 'components/expenses/LinkSeriesDialog.tsx' },
```

## 5. Constraints and traps

- **A dialog that mounts already open**: `ExpenseDialog` was always there and saw `open` go false → true; now
  its first render has `open` true, with `expense` already set on an edit. Whatever it initialises on opening
  must also run on mount — phase C opens a row in edit as the very first opening and reads its fields.
- **`useOpenedOnce` sets state during render** (the derived-state pattern React allows, once): never in an
  effect — an effect would mount the dialog one frame late, closed.
- **The hooks above the early return** (`surface !== 'ready'`, 1052), or the order changes between renders.
- **The focus return on a phone goes to the saved row** (`returnFocusTo={savedRowRef}`, 1015): unchanged.
- **Assistente's proposal card imports only types from `ExpenseDialog`** (`ExpenseProposalCard.tsx:43`): it does
  not change.
- **`--write` once, on the committed build; `perf:serve` stopped by PID before each `perf:build`.**
- **No owner data. No dependency upgrade.**

## 6. Tests per level (each with the mutation that proves it)

| # | File | Asserts | Mutation that must turn it red |
| --- | --- | --- | --- |
| U1 | `__tests__/lazyDialogs.test.ts` (cases added) | from `app/dashboard/cashflow/page.tsx` no static route reaches the four files of criterion 1 | import `resolveSeriesDeleteMode` from `SeriesDeleteDialog` again in `TransactionFeed.tsx` |
| U2 | `__tests__/useOpenedOnce.test.tsx` (new, `dom` project) | `false` before the first opening; `true` on the render that opens (no frame in between: read in the same `render`); still `true` after it closes; a host born open returns `true` | return `open` alone |
| U3 | `__tests__/seriesDelete.test.ts` (new: the function has no test today) | an instalment row with its parent → `'installment'`; a recurring row with its parent → `'recurring'`; a row flagged but with no parent id → `null`; a plain row → `null`; a row that is both → `'installment'` | swap the two `if`s |
| U4 | `__tests__/chunkSignatures.test.ts` (unchanged code) | the three entries | — |
| X1 | `e2e/bundle.lazy.spec.ts` (one test added) | on `/dashboard/cashflow`: none of the three signatures in the scripts at `DOMContentLoaded`; with the chunks held (`holdChunks`) and the rows on screen, «Nuova Spesa» pressed → released → the dialog opens once, focus inside; without holding, the three arrive with no click | — |

## 7. Guided verification (WORKFLOW.md § 2)

A. `npx tsc --noEmit`, `npm run lint`, Vitest under the three zones, `npx knip`, `npm run build`. Detached:
`npm run perf:build`, `npm run perf:budget -- --dist=.next-perf --top=40` (the route ≥ 75 KB gz under the
session's «before»; no route above its ceiling), `--write`; then
`node perf/misure/2026-12-05-a17ae44d/misura.mjs --step=times --runs=3 --profiles=4g-lento --scenarios=primo --surfaces=cashflow,panoramica --out=perf/misure/<date>-<commit> --label=esp-26`
between `--step=seed` and `--step=unseed`, a `README.md` in the folder with the table of § 2;
`mobile:census` + `mobile:budget` green. B. `npx playwright test e2e/cashflow e2e/bundle.lazy`,
headless, in the app's Terminal panel. C. A throwaway Playwright script, production build: the first opening of
the session is an EDIT of a row (the fields carry the row); then new expense → save → the focus on the saved
row at 390; a recurring row deleted from the feed and from the table («Solo questa o tutta la serie?»);
«Collega la serie a un conto»; each closed with Esc, reopened, the exit animation seen (a screenshot mid-exit).
D. Nothing to detect. E. Keyboard on the three. F. The owner on his phone: add an expense, edit it, delete one
row of a series. G. Throwaway scripts deleted; processes stopped by PID.

## 8. Putting it into service

No rule, no index, no migration. PR `develop` → `main` at the end of this spec.

## 9. Documentation

- AGENTS.md § «A dialog on demand» (ESP-25) — one sentence: a dialog that was mounted closed is rendered behind
  `useOpenedOnce`.
- `doc/guide/cashflow-tracciamento.md` § Files — `lazyExpenseDialogs.tsx`, `lib/utils/seriesDelete.ts`;
  § Per-page blind spots — the first opening on a slow link.
- `doc/guide/dialog.md` — `useOpenedOnce`. `doc/guide/velocita.md` — the row. `doc/guide/e2e-playwright.md` —
  the test and the three signatures.
- CLAUDE.md — «Latest» replaced. DESIGN.md, README.md — nothing.
- `doc/esperienza/README.md` § 6 — the row of 26 to `implemented`, with the measured after.

## 10. Declared out of scope

- `CostCenterDetail`'s dialog; the Budget, Dividendi and Divisione tabs' own dialogs (already inside chunks on
  demand).
- Impostazioni → ESP-27; Hall of Fame, Storico, Assistente → ESP-28.

## 11. The prompt that implements it

```
Ciao, in questa sessione vorrei implementare la spec doc/esperienza/ESP-26-velocita-cashflow-dialog-a-richiesta.md

Contesto, prima di toccare qualsiasi file (le regole del repo cambiano il modo di lavorare):
- Leggi WORKFLOW.md (regole di sessione e di collaudo; l'ultima sezione dice come si
  applicano in questo repo)
- Leggi AGENTS.md (pattern, convenzioni, gotcha)
- CLAUDE.md (l'indice: che cos'è e dove sta ogni cosa, lo stato corrente) è già nel
  contesto: usalo per trovare la guida giusta
- Leggi la spec per intero e l'indice della serie doc/esperienza/README.md (decisioni, contratti
  condivisi, regole della serie)
- Leggi doc/guide/cashflow-tracciamento.md, doc/guide/cashflow.md e doc/guide/dialog.md (per
  intero), doc/guide/velocita.md (il ratchet), doc/guide/e2e-playwright.md e il README di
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

Due cose PRIMA di scrivere codice. Uno: controlla che ESP-25 sia `implemented` nell'indice § 6; poi
`npm run perf:build` e `npm run perf:budget -- --dist=.next-perf` su develop: è il tuo «prima»,
tieni l'output. Due: di' che giorno del mese è oggi in Italia (il censimento gira dal 5 al penultimo
giorno) e ricordati che la misura occupa la macchina: dimmi quando stai per lanciarla, niente altro
in esecuzione, la catena staccata e seguita come dice WORKFLOW.md § 3.

Implementa la spec così com'è scritta, nell'ordine: lib/utils/seriesDelete.ts con U3 (§ 4.1),
useOpenedOnce con U2 (§ 4.2), il modulo dei tre (§ 4.3), la tab e la tabella (§§ 4.4–4.5), U1, le
tre firme e X1 (§ 4.6), poi la misura del § 7 A con `--write` una volta sola alla fine, i documenti
del § 9 e la riga 26 di doc/esperienza/README.md § 6 a `implemented` con il dopo misurato. OGNI test
Vitest del § 6 va visto rosso con la sua mutazione prima di tenerlo. Il codice del § 4 è già scritto
nella spec: copialo.

Nessun modello si chiama in questa sessione.

Fermati e chiedimi se: U1 trova un altro import di valore da uno dei quattro file sul grafo della
pagina; ExpenseDialog aperto per la prima volta in modifica non porta i valori della riga; la route
perde meno di 75 KB gz; un'altra route sale sopra il suo tetto; il fuoco a 390 non torna sulla riga
salvata; una spec di e2e/cashflow diventa rossa.

Collaudo: § 7 (A–E da te, con script usa-e-getta; F la faccio io quando mi dici «pronto»). Un
branch, un commit, solo dopo il mio OK con il riassunto del diff. SESSION_NOTES.md non si committa.
A commit in develop, ricordami la PR develop → main (regola dell'indice § 8).
```

Model: **Sonnet 5.5**, effort **medium** — one tab and its table, a pure helper moved, one small
hook, a measure at the end.
Estimated size: M (6 files of code, 3 Vitest files, 1 E2E test, one measure chain, 5 guides).
