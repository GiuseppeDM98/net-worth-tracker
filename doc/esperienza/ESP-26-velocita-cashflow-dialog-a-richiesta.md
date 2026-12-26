# ESP-26 — Cashflow's expense dialogs load when they are needed

> Series `doc/esperienza/` (index: [README.md](README.md)). Depends on ESP-25 (the rule «a dialog on demand»,
> `__tests__/lazyDialogs.test.ts`). Written on 2026-12-05; every `file:line` is cited @ a17ae44d. Owner's
> point 2 (Velocità), move 3 «load only when needed». The «before» is the photograph
> `perf/misure/2026-12-05-a17ae44d/` (`budget.txt`, `tempi-4g-lento.json`).

> **One `import()` target per page** (2026-12-25, AGENTS.md § Dynamic Imports and Module Hygiene): the code of § 4 below gives each
> dialog its own `import()`; write ONE `export … from` module instead and import from it, or other routes grow by
> 0,8–2,8 KB gz (measured on Patrimonio; Cashflow reads 806,6 of its 807). While the code is on its way the page stays pressable: the latest press wins, a tab switch drops
> what is waiting, and a row's delete drops that row's own, at the confirm and again once deleted (`dropDialogsOf` in
> `app/dashboard/assets/page.tsx`).

## 1. The problem today (evidence on the code)

- **Tracciamento, the default tab, carries three dialogs in the page's first load.**
  `components/cashflow/ExpenseTrackingTab.tsx` imports `ExpenseDialog` (72), `SeriesDeleteDialog` (76) and
  `LinkSeriesDialog` (77) statically; `ExpenseDialog` brings `CategoryManagementDialog` with it
  (`components/expenses/ExpenseDialog.tsx:73`). Together 89.4 KB gz of `/dashboard/cashflow`'s 800.9 — the
  modules of the first load that only these four reach, computed in the planning session on the analyzer's export
  and scaled as `composizione.json` scales the route (no file of the photograph carries the figure: the proof of
  the after is the route's weight read by `perf:budget`) — on the heaviest route of the app.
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
| Hydrated / Auth, `4g-lento` (first) | 6012 ms | ≈ 5420 ms, an estimate (the transfer of 89 KB gz at 1.6 Mbps plus its parse under the slowed CPU); the bound is ≤ 5700 ms |
| Ready, `4g-lento` (first) | 10770 ms | not above 10770 ms |
| JS KB transferred until ready, `4g-lento` | 1114 | ≈ 1025 |

1. From `app/dashboard/cashflow/page.tsx` no static route reaches `ExpenseDialog.tsx`,
   `SeriesDeleteDialog.tsx`, `LinkSeriesDialog.tsx`, `CategoryManagementDialog.tsx`. Proof: U1.
2. A dialog is not rendered until its first opening and stays mounted after it, so its exit, its focus return
   and its state between two openings are what they are today. Proof: U2, phase C.
3. The three chunks are not in the first JavaScript, arrive while idle after the data, and «Nuova Spesa»
   pressed before that still opens the dialog. Proof: X1.
4. The route loses at least 75 KB gz; its ceiling drops with `--write`, no other entry moves. Proof: phase A.
5. On `4g-lento`, scenario `primo`, median of three (C27), Cashflow's auth is at most 5700 ms and its ready is
   not above today's 10770 ms. Proof: phase A, the README of the after folder.

## 3. Decisions

**Owner's.** None beyond the series' rules.

**Adopted, reversible.**
(a) `useOpenedOnce(open)` in `components/ui/lazy-component.tsx`: `false` until the first `true`, then `true`
for the life of the host. It is the recipe for every dialog that today is mounted closed (ESP-28 reuses it).
(b) The pure rule and its types move to `lib/utils/seriesDelete.ts`; no re-export from the dialog (knip).
(c) `ExpenseTable`'s own `SeriesDeleteDialog` goes through the same lazy module.
(d) `components/cashflow/CostCenterDetail.tsx:111` keeps its static `ExpenseDialog`: it lives in a tab that is
already a chunk on demand.
(e) `MobileFiltersDrawer` stays static: it owns its trigger (2.7 KB gz, from the same computation as § 1's).

**Overturned.** Nothing.

## 4. Solution

### 4.1 `lib/utils/seriesDelete.ts` (new)

`SeriesDeleteMode`, `SeriesDeleteRequest` and `resolveSeriesDeleteMode` move here verbatim, with the comment of
line 30. `SeriesDeleteDialog.tsx` imports the two types from it; `ExpenseTrackingTab.tsx:76`,
`TransactionFeed.tsx:41`, `ExpenseTable.tsx:67` and `LinkSeriesDialog.tsx:36` (`SeriesDeleteMode`) change path.

### 4.2 `components/ui/lazy-component.tsx`

Add `useState` to the file's `react` import (line 24), then:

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
  `usePreloadWhenIdle(EXPENSE_DIALOGS, !loading && !loadFailed);` (the parent's own rule,
  `CashflowPageClient.tsx:191`) — all above the first early return (1052).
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
- **`--write` once, on the committed build, and only the `/dashboard/cashflow` entry is kept from it** (index
  § 10: any other line the write changed is put back by hand and named to the owner); **`perf:serve` stopped by
  PID before each `perf:build`.**
- **No owner data. No dependency upgrade.**

## 6. Tests per level (each with the mutation that proves it)

| # | File | Asserts | Mutation that must turn it red |
| --- | --- | --- | --- |
| U1 | `__tests__/lazyDialogs.test.ts` (cases added) | from `app/dashboard/cashflow/page.tsx` no static route reaches the four files of criterion 1 | put `import { SeriesDeleteDialog } from '@/components/expenses/SeriesDeleteDialog'` back in `ExpenseTable.tsx` and render it in place of `LazySeriesDeleteDialog` |
| U2 | `__tests__/useOpenedOnce.test.tsx` (new, `dom` project) | `false` before the first opening; `true` on the render that opens (no frame in between: read in the same `render`); still `true` after it closes; a host born open returns `true` | return `open` alone |
| U3 | `__tests__/seriesDelete.test.ts` (new: the function has no test today) | an instalment row with its parent → `'installment'`; a recurring row with its parent → `'recurring'`; a row flagged but with no parent id → `null`; a plain row → `null`; a row that is both → `'installment'` | swap the two `if`s |
| U4 | `__tests__/chunkSignatures.test.ts` (unchanged code) | the three entries | set `expenseDialog.text` to a string `ExpenseDialog.tsx` does not carry |
| X1 | `e2e/bundle.lazy.spec.ts` (one test added) | on `/dashboard/cashflow`: none of the three signatures in the scripts at `DOMContentLoaded`; with `expenseDialog`'s chunk held (`holdChunks`, `held()` > 0) and Tracciamento's verdict on screen (it is there with or without rows), «Nuova Spesa» pressed → no dialog while held → released → the dialog opens once, focus inside; without holding, the three arrive with no click | put the static `import { ExpenseDialog }` back in `ExpenseTrackingTab.tsx` (the absence at `DOMContentLoaded` turns red) |

## 7. Verification (WORKFLOW.md § 2)

A. `npx tsc --noEmit`, `npm run lint`, Vitest twice, under `TZ=Europe/Rome` and under `TZ=UTC`, `npx knip`, `npm run build`. As a long run
(WORKFLOW.md § 2): `npm run perf:build`, `npm run perf:budget -- --dist=.next-perf --top=40` (the route ≥ 75 KB gz
under the session's «before»; no route above its ceiling), `npm run perf:budget -- --dist=.next-perf --write` (once,
on that same `.next-perf` build); then emulators + `perf:serve` + `e2e:seed:census`,
`perf/misure/2026-12-05-a17ae44d/misura.mjs` copied into the new folder `perf/misure/<date>-<commit>/` (index § 7,
C27) and the copy run: `node perf/misure/<date>-<commit>/misura.mjs --step=times --runs=3 --profiles=4g-lento
--scenarios=primo --surfaces=cashflow,panoramica --label=esp-26` between `--step=seed` and `--step=unseed`, a
`README.md` in the folder with the table of § 2 and a control row for Panoramica (today auth 4879 ms, ready 5262 ms
on `4g-lento` first), which this spec does not touch: if it moves by more than 150 ms the session's two measures are
not comparable and the chain is run again; `mobile:census` + `mobile:budget` green. B.
`npx playwright test e2e/cashflow e2e/bundle.lazy`, headless, in the app's Terminal panel. C. A throwaway Playwright
script, production build: the first opening of the session is an EDIT of a row (the fields carry the row); then new
expense → save → the focus on the saved row at 390; a recurring row deleted from the feed and from the table (the
dialog «Elimina una voce o la serie», «Solo questa»); «Collega la serie a un conto»; each closed with Esc, reopened,
the exit animation seen (a screenshot mid-exit). D. Nothing to detect. E. Keyboard on the three. F. **Before and
after** (obligation 5), at 390 × 844 on the emulator, every control used by the session: add an expense, edit it,
delete one row of a series. G. Throwaway scripts deleted; processes stopped by PID.

## 8. Putting it into service

No rule, no index, no migration. PR `develop` → `main` at the end of this spec.

## 9. Documentation

- AGENTS.md § «A dialog on demand» — one sentence: a dialog that was mounted closed is rendered behind
  `useOpenedOnce`.
- `doc/guide/cashflow-tracciamento.md` § Files — `lazyExpenseDialogs.tsx`, `lib/utils/seriesDelete.ts`;
  § Per-page blind spots — the first opening on a slow link.
- `doc/guide/dialog.md` — `useOpenedOnce`. `doc/guide/velocita.md` — a row on top of the table «Le sessioni della
  velocità (prima → dopo)». `doc/guide/e2e-playwright.md` —
  the test and the three signatures.
- CLAUDE.md — «Latest» replaced. DESIGN.md, README.md — nothing.
- `doc/esperienza/README.md` § 6 — the row of 26 to `merged`, with the measured after.

## 10. Declared out of scope

- `CostCenterDetail`'s dialog; the Budget, Dividendi and Divisione tabs' own dialogs (already inside chunks on
  demand).
- Impostazioni → ESP-27; Hall of Fame, Storico, Assistente → ESP-28.

## 11. How it is implemented

`/implementa doc/esperienza/ESP-26-velocita-cashflow-dialog-a-richiesta.md`

Model: **Sonnet 5.5**, effort **medium** — one tab and its table, a pure helper moved, one small
hook, a measure at the end.
Estimated size: M (9 files of code — 2 new —, 3 Vitest files, 1 E2E test, one measure chain, 5 guides).

Oltre ai passi del comando, questa spec chiede:

Leggi doc/guide/cashflow-tracciamento.md, doc/guide/cashflow.md e doc/guide/dialog.md (per intero),
doc/guide/velocita.md (il ratchet), doc/guide/e2e-playwright.md e il README di
perf/misure/2026-12-05-a17ae44d/ PRIMA di scrivere codice in quei domini.

Due cose PRIMA di scrivere codice. Uno: controlla che ESP-25 sia unita (il suo file non è più in
doc/esperienza/, e `components/assets/lazyAssetDialogs.tsx` e `__tests__/lazyDialogs.test.ts` sono
nel codice); poi `npm run perf:build` e `npm run perf:budget -- --dist=.next-perf` su develop: è il
tuo «prima», tieni l'output. Due: di' che giorno del mese è oggi in Italia (il censimento gira dal 5
al penultimo giorno) e ricordati che la misura occupa la macchina: dimmelo in una riga quando la
lanci, senza aspettare risposta; niente altro in esecuzione, la catena con `corsa.mjs` (WORKFLOW.md
§ 2).

Implementa la spec così com'è scritta, nell'ordine: lib/utils/seriesDelete.ts con U3 (§ 4.1),
useOpenedOnce con U2 (§ 4.2), il modulo dei tre (§ 4.3), la tab e la tabella (§§ 4.4–4.5), U1, le
tre firme e X1 (§ 4.6), poi la misura del § 7 A con `--write` una volta sola alla fine, i documenti
del § 9 e la riga 26 di doc/esperienza/README.md § 6 a `merged` con il dopo misurato. OGNI test
nuovo del § 6 va visto rosso con la sua mutazione prima di tenerlo. Il codice del § 4 è già scritto
nella spec: copialo.

Nessun modello si chiama in questa sessione.

Fermati e chiedimi se: U1 trova un altro import di valore da uno dei quattro file sul grafo della
pagina; ExpenseDialog aperto per la prima volta in modifica non porta i valori della riga; la route
perde meno di 75 KB gz; un'altra route sale sopra il suo tetto; l'auth di Cashflow su 4g-lento resta sopra
5700 ms o il suo ready supera 10770 ms; il fuoco a 390 non torna sulla riga
salvata; una spec di e2e/cashflow diventa rossa.
