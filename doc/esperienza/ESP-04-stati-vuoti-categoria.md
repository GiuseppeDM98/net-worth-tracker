# ESP-04 — The empty states name their next step, and the expense form keeps the category it has just created

> Series `doc/esperienza/` (index: [README.md](README.md)). Depends on: ESP-02 (its throwaway-user E2E spec and
> `doc/guide/primi-passi.md`, both extended here). It reads no shared contract: each empty branch already knows
> its absence. Written on 2026-12-05; every `file:line` is cited @ a17ae44d
> (the function's name is the anchor). Owner's point 1 («ogni stato vuoto porta il pulsante del passo che lo
> riempie»); decisions 8, 15.

## 1. The problem today (evidence on the code)

- **Tracciamento's empty feed says «aggiungi la prima voce» and offers no control beside it.**
  `components/cashflow/TransactionFeed.tsx` (547–556) and `components/expenses/ExpenseTable.tsx` (542–551) render
  `EmptyState` with a message and no `action`. The add control lives elsewhere and changes with the width: «Nuova
  Spesa» in the header from `desktop:` only (`CashflowPageClient.tsx`, 280–291) and the FAB of the bottom
  navigation in portrait (`BottomNavigation.tsx`, 62) dispatch the window event `cashflow:add-expense`, which the
  tab handles and refuses in the demo (`ExpenseTrackingTab.tsx`, 376–384); «Aggiungi» in the axis on a tablet in
  landscape opens the form directly (`handleAddExpense`, 518–521, wired at 963).
- **Three pages that only READ the missing thing name another page in words and carry no link**: Rendimenti with
  fewer than two monthly snapshots (`app/dashboard/performance/page.tsx`, the `hasInsufficientData` branch, 812 —
  «Crea uno snapshot dalla Panoramica, o cambia periodo.»), Hall of Fame with no record
  (`app/dashboard/hall-of-fame/page.tsx`, `!summary.hasRecords`, 442–451, whose verdict is built by
  `lib/utils/hallOfFameNarrative.ts`, 158–166 — «…oppure aggiungi un mese passato dallo Storico.»), Allocazione with no asset (`app/dashboard/allocation/page.tsx`, 584–592, the verdict of
  `lib/utils/allocazioneNarrative.ts › buildAllocazioneVerdict`, 215–229 — «Aggiungi un asset in Patrimonio…»).
- **DESIGN.md → The Absence-Has-Three-Names Rule** (262): «The action belongs to the tile that owns the absence,
  and to no other». A page that does not own the missing thing has no rule for pointing at the one that does.
- **A category created from inside the expense form is not selected.** `ExpenseDialog.tsx › handleCategoryCreated`
  (1995–2000) reloads the list and never calls `setValue('categoryId', …)`; `CategoryManagementDialog` calls
  `onSuccess?.()` with no argument (803) although `createCategory` returns the new id
  (`lib/services/expenseCategoryService.ts`, 122–141). `categoryId` is required (`expenseSchema`, 157): the user
  must reopen the combobox and pick what they have just typed.

## 2. Goal and acceptance criteria

1. Tracciamento's empty period (no filters active) shows ONE button «Aggiungi una voce» under its sentence, at every
   width, opening the add form; with filters active, no button. Proof: D1, P1.
2. In the demo the button is disabled and named «Aggiungi una voce — non disponibile in modalità demo». Proof: D1.
3. Rendimenti without enough snapshots and Hall of Fame without records show one link «Apri lo Storico»; Allocazione
   with no asset shows one link «Apri Patrimonio». Proof: D2, P2.
4. Analisi and every tile that states an absence it does not own stay as they are. Proof: the existing specs green.
5. A category created from the expense form is selected in the form when its type is the form's; the sub-category
   is cleared; the list still reloads. Proof: D3, P3.
6. A category EDITED from the expense form, or created from any other host, changes nothing in those hosts. Proof:
   D4.
7. `mobile:census` and `mobile:budget` green with `perf/mobile-budget.json` untouched (Tracciamento's first screen
   on the fixture has rows: the button is not drawn there). Proof: the two commands.

## 3. Decisions

**The owner's (index § 3):** 8 (Tracciamento a button; Rendimenti and Hall of Fame a link to Storico; Allocazione a
link to Patrimonio; the corollary written by hand; Analisi nothing) · 15 (the form selects the category it
created).

**Adopted here, reversible (index § 4):**

- (a) The button reads «Aggiungi una voce» — never «la prima»: the same branch is an empty MONTH of an old account —
  and dispatches the existing `cashflow:add-expense` event.
- (b) The links are `Button asChild variant="outline"` under the verdict, 44px below `desktop:` and 32px from it.
- (c) The sentences that name the other page in words stay as they are.
- (d) The selection happens only when the created category's type equals the form's current type.
- (e) The empty sentence of both lists loses its invitation: «Nessun movimento registrato nel periodo.» — the
  button carries the action, and «la prima voce» is false on an empty month of an old account.
- (f) Rendimenti's link shows only when the ACCOUNT holds fewer than two snapshots; a short window on a full
  account keeps «cambia periodo» and no link.
- (g) On desktop, after a save from the empty period's button the focus falls on `body`: the button unmounts with
  the empty state and the saved-row landing is the phone feed's (`focusRowRef`). It is the modal's known gap
  (CLAUDE.md § Known Issues), declared in the guide's blind spots; a cancelled form returns the focus to the
  button, still mounted.

**Overturned:** none.

## 4. Solution

### 4.1 Tracciamento — `components/cashflow/TransactionFeed.tsx`, `components/expenses/ExpenseTable.tsx`, `components/cashflow/ExpenseTrackingTab.tsx`

- Both lists gain `emptyAction?: ReactNode`, documented «the one action of an empty period, drawn only with no
  filter active (The Absence-Has-Three-Names Rule: the surface that owns the absence)», and pass
  `action={hasActiveFilters ? undefined : emptyAction}` to `EmptyState`.
- The empty sentence becomes «Nessun movimento registrato nel periodo.» in its three places: `TransactionFeed`'s
  `emptyHint` default (475), the tab's `emptyHint` (1084) and `ExpenseTable`'s literal (548).
- A new client component `components/cashflow/EmptyPeriodAddButton.tsx` exports the button below;
  `ExpenseTrackingTab` builds `const emptyAction = <EmptyPeriodAddButton isDemo={isDemo} />` once and hands it to
  its `TransactionFeed` (1063) and its `ExpenseTable` (1395):

  ```tsx
  export function EmptyPeriodAddButton({ isDemo }: Readonly<{ isDemo: boolean }>) {
    return (
    <Button
      type="button"
      variant="ghost"
      className="h-11 w-full justify-center desktop:h-8 desktop:w-auto desktop:px-2.5 desktop:text-xs"
      disabled={isDemo}
      aria-label={isDemo ? 'Aggiungi una voce — non disponibile in modalità demo' : undefined}
      onClick={() => window.dispatchEvent(new CustomEvent('cashflow:add-expense'))}
    >
      Aggiungi una voce
    </Button>
    );
  }
  ```

  The event is the one the header button and the FAB already fire; its handler (376–384) opens the dialog and
  refuses the demo.

### 4.2 The three links — `performance/page.tsx`, `hall-of-fame/page.tsx`, `allocation/page.tsx`

One shared class, exported from `components/ui/empty-state.tsx` beside the primitive:

```ts
/** A link from a page that only READS a missing thing to the page that owns it (The Absence-Has-Three-Names Rule, 2026-12). */
export const EMPTY_OWNER_LINK_CLASS = 'h-11 w-full justify-center desktop:h-8 desktop:w-auto desktop:px-2.5 desktop:text-xs';
```

- Rendimenti, `hasInsufficientData` branch: after the `div` that holds the verdict and the axis, rendered only
  when `cachedSnapshots.length < 2` (the account, not the window, lacks snapshots: the branch also serves a full
  account on a window too short, whose sentence already says «cambia periodo»),
  `<div className="pt-3"><Button asChild variant="outline" className={EMPTY_OWNER_LINK_CLASS}><Link
  href="/dashboard/history">Apri lo Storico</Link></Button></div>`.
- Hall of Fame, `!summary.hasRecords` branch: the same block after the verdict's `div`, before the phone's
  `headerActions`; the page gains `import Link from 'next/link'` (Rendimenti and Allocazione import it already).
- Each of the three pages imports `EMPTY_OWNER_LINK_CLASS` from `@/components/ui/empty-state`.
- Allocazione, the branch at 584: the same block with `href="/dashboard/assets"` and «Apri Patrimonio», rendered
  only when `!hasAssets` (the branch also serves a page whose derived data are not ready), before `mobileAction`.

A link, never the owner's action: none of the three opens a dialog of another page.

### 4.3 The rule's corollary — DESIGN.md, by hand

In **The Absence-Has-Three-Names Rule**, at the end of the first corollary («…asking four times for one thing is
not four affordances.»), add: «A PAGE that only reads the missing thing — Rendimenti and Hall of Fame without
snapshots, Allocazione without assets — carries one LINK to the page that owns it, under its verdict («Apri lo
Storico», «Apri Patrimonio»): a link, never the owner's action (2026-12).» The count of corollaries in the rule's
text stays «Five». Nothing else changes; the file is never regenerated.

### 4.4 The category — `components/expenses/CategoryManagementDialog.tsx`, `components/expenses/ExpenseDialog.tsx`

- `CategoryManagementDialogProps.onSuccess?: (created?: { id: string; type: ExpenseType }) => void`, documented
  «`created` only when the dialog CREATED a category; an edit calls it with nothing». In `save`:

  ```ts
  let created: { id: string; type: ExpenseType } | undefined;
  if (category) {
    await updateCategory(category.id, categoryData, ownerId);
    toast.success('Categoria aggiornata');
  } else {
    const id = await createCategory(ownerId, categoryData);
    created = { id, type: data.type };
    toast.success('Categoria creata');
  }
  …
  onSuccess?.(created);
  ```

  The other three hosts (`CategoryDeleteConfirmDialog`, `CategoryMoveDialog`, `SpeseTab`) pass callbacks that take
  no argument: unchanged.
- `ExpenseDialog.handleCategoryCreated`:

  ```ts
  const handleCategoryCreated = async (created?: { id: string; type: ExpenseType }) => {
    await loadCategories();
    // The category just created from this form is the one being asked for (2026-12): select it, as the
    // combobox would, when it is of the form's type — a category created under another type is not offered here.
    if (created && created.type === selectedType) {
      setValue('categoryId', created.id, { shouldValidate: true, shouldDirty: true });
      setValue('subCategoryId', '');
    }
    setCategoryEditTarget(null);
    setSubCategoryInitialName('');
    setCategoryInitialName('');
  };
  ```

  The selection follows the reload, so the combobox finds the option it shows.

## 5. Constraints and traps

- **The Absence-Has-Three-Names Rule**: at most ONE action, on the surface that owns the absence. Here: the button
  on the feed only (not on «Spese per categoria», which states the same absence at 1344), and links — not actions —
  on the three reading pages.
- **A filtered-empty list is not an empty period**: «Nessun movimento passa i filtri applicati» keeps no button.
- **Demo**: `useDemoMode()` is the one rule; a disabled control says why in its accessible name («… — non
  disponibile in modalità demo», the wording of `AssetProposalCard`).
- **`EmptyState`'s action below `desktop:` is a 44px full-width row** (DESIGN.md § EmptyState).
- **`ExpenseDialog`'s transfer effect** (1736–1759) fills the category by itself for a transfer: the new selection
  never fights it, because the effect returns at once when the current `categoryId` is already a transfer category
  (1738–1741) — and a second transfer category created from the form is exactly the one the user asked for.
- **React Compiler**: `CategoryManagementDialog.save` is awaited inside a `try`; the new `let` and its assignment
  live in `save`, outside the `try` (no conditional inside it).
- **`mobile:budget`**: the first screen of Tracciamento on the census fixture has rows; an empty period is not a
  measured surface.
- **No owner data in a tracked file**; a spec's label never enters the code.

## 6. Tests per level (each with the mutation that proves it)

| # | Level · file | Asserts | Mutation that must turn it red |
| --- | --- | --- | --- |
| D1 | dom · `__tests__/transactionFeedEmpty.test.tsx` (new) | no rows, no filters, an `emptyAction` → the button is rendered; filters active → not rendered; `ExpenseTable` the same; both print «Nessun movimento registrato nel periodo.»; `EmptyPeriodAddButton` rendered alone dispatches `cashflow:add-expense` once on press; with `isDemo` it is disabled and named «Aggiungi una voce — non disponibile in modalità demo» | pass `action` regardless of the filters |
| D2 | node · `__tests__/emptyOwnerLinks.test.ts` (new, source-reading as `themeCostume.test.ts` does) | each of the three page files holds exactly one `Apri lo Storico` / `Apri Patrimonio` link with the expected `href` and `EMPTY_OWNER_LINK_CLASS` | point Hall of Fame's link to `/dashboard` |
| D3 | dom · `__tests__/expenseDialogCategory.test.tsx` (new; services mocked) | the nested dialog's `onSuccess({ id: 'c1', type: 'variable' })` on a form of type `variable` → `categoryId` is `c1`, `subCategoryId` empty — `QueryClient.invalidateQueries` is spied to return a promise the test resolves by hand: before it resolves `categoryId` is still empty, after it `categoryId` is `c1` (the mocked `useExpenseCategories` lists `c1` from then on); the nested dialog is mocked (`vi.mock('@/components/expenses/CategoryManagementDialog')`) to capture `onSuccess`; with `type: 'income'` on the same form → `categoryId` unchanged | select before the reload; drop the type check |
| D4 | dom · `__tests__/categoryManagementDialog.test.tsx` (new; no test of this dialog exists @ a17ae44d) | create → `onSuccess` receives `{ id, type }` with the id `createCategory` returned; edit → `onSuccess` receives `undefined` | pass `created` on an edit |
| P1 | e2e · `e2e/cashflow-empty.mobile.spec.ts` (new; `test@example.com` on a period with no rows — a year before the seed's first row, picked through the period picker) | at 390: open «Il resto della pagina», then the Movimenti row (as `e2e/cashflow.mobile.spec.ts` does); inside it the sentence and «Aggiungi una voce»; pressing it opens the add form; closing it without saving leaves no row; no horizontal scroll | dispatch another event name |
| P2 | e2e · `e2e/primi-passi.spec.ts` (a throwaway user of its own, created in the `beforeAll` of its own `test.describe` as the walk's `test.describe` creates its user (`credentials('signUp')`, `writeDoc`, `purge`) and deleted with its documents in `afterAll` — never the user the path's walk fills) | the fresh user's Rendimenti and Hall of Fame show «Apri lo Storico» landing on `/dashboard/history`; Allocazione shows «Apri Patrimonio» landing on `/dashboard/assets` | point Allocazione's link to `/dashboard/allocation` (the landing assertion turns red); the absence on a populated page is phase A's |
| P3 | e2e · `e2e/cashflow-category.spec.ts` (new; `test@example.com`) | «Nuova Spesa» → type → «Aggiungi categoria» with the name «Prova categoria» → save → the form shows «Prova categoria» selected; the test deletes the category in `afterAll` through the Firestore emulator's REST API, in the worker's project | leave the selection out |

## 7. Guided verification (WORKFLOW.md § 2)

Expected outcome declared first. Emulators; phases B–E by a throwaway Playwright script at 1440 and 390.

- A. Invariance: `test@example.com` — Tracciamento on the current month (rows present), Rendimenti, Hall of Fame and
  Allocazione are unchanged; a period with filters that match nothing shows the filter sentence and no button.
- B. A throwaway user: Tracciamento's empty month shows the button at 1440, 390, 768×1024 and 1024×768 (on the
  tablet, inside the Movimenti row opened in place); Rendimenti, Hall of Fame and
  Allocazione show their link.
- C. The button opens the form; a category created inside it is selected on return; the expense saves with it.
- D. Under the UI: the saved expense holds the new category's id and name; no document beside the category and the
  expense was written.
- E. Negative: the demo uid sees the button disabled with its accessible name; a category created under another
  type from the nested dialog (the dialog's own type select changed) is NOT selected; editing a category from the
  form leaves the selection as it was.
- F. The owner, on the emulators: the four empty states at 390 and 1440, and the category round trip. On production
  his account is populated: the round trip only.
- G. The throwaway user, its documents and the script deleted; «Prova categoria» deleted.

## 8. Putting it into service

No rule, no index, no migration. `npm run perf:budget` (no ceiling expected to move: one class, one prop, two
callbacks); `npm run mobile:census -- --email=census@example.com` and `npm run mobile:budget` — expected unchanged.
With phases A–E closed and the commit in `develop`, the owner opens the PR `develop` → `main`; phase F follows it.

## 9. Documentation

- DESIGN.md — § 4.3, by hand.
- `doc/guide/stati.md` — the corollary with its three pages and the class; the button on Tracciamento.
- `doc/guide/cashflow-tracciamento.md` — the empty period's button (one event, two sources and now three), the
  filtered-empty case without it; § Per-page blind spots: on desktop a save from that button leaves the focus on
  `body` (choice g).
- `doc/guide/cashflow.md` — the form selects the category it created (the type condition).
- `doc/guide/rendimenti.md`, `hall-of-fame.md`, `allocazione.md` — one line each: the link of the empty page.
- `doc/guide/primi-passi.md` — § Stati vuoti: which surface carries what.
- AGENTS.md § 3 — the stubs touched, at equal or shorter length.
- CLAUDE.md — «Latest» REPLACED whole; its length in characters, counted with `node`, goes in the session's summary (index § 8 rule 10). `Draft Release Temp.md` — the two user-facing
  changes.
- `doc/esperienza/README.md` § 6 — the row of 04 to `implemented`.

## 10. Declared out of scope

- A button on Analisi, on Budget, on Centri di Costo and on the tiles that state an absence they do not own → not
  planned (decision 8; the rule forbids asking twice).
- Rewording the sentences that name the other page → not planned (choice c).
- Selecting a sub-category created from the form → not planned: the sub-category combobox already offers it in
  place.

## 11. The prompt that implements it

```
Ciao, in questa sessione vorrei implementare la spec doc/esperienza/ESP-04-stati-vuoti-categoria.md

Contesto, prima di toccare qualsiasi file (le regole del repo cambiano il modo di lavorare):
- Leggi WORKFLOW.md (regole di sessione e di collaudo; l'ultima sezione dice come si
  applicano in questo repo)
- Leggi AGENTS.md (pattern, convenzioni, gotcha)
- CLAUDE.md (l'indice: che cos'è e dove sta ogni cosa, lo stato corrente) è già nel
  contesto: usalo per trovare la guida giusta
- Leggi la spec per intero e l'indice della serie doc/esperienza/README.md (decisioni, contratti
  condivisi, regole della serie)
- Leggi doc/guide/stati.md, doc/guide/cashflow.md, doc/guide/cashflow-tracciamento.md,
  doc/guide/rendimenti.md, doc/guide/hall-of-fame.md, doc/guide/allocazione.md, doc/guide/dialog.md,
  doc/guide/account-condiviso-demo.md, doc/guide/primi-passi.md, doc/guide/e2e-emulatori.md e
  doc/guide/e2e-playwright.md PRIMA
  di scrivere codice in quei domini
- Tocca la UI: leggi DESIGN.md (The Absence-Has-Three-Names Rule, § EmptyState) e PRODUCT.md prima di
  disegnare. DESIGN.md è normativo e non si rigenera: l'unica modifica è la frase del § 4.3, a mano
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

Implementa la spec così com'è scritta, nell'ordine: il pulsante di Tracciamento (§ 4.1; D1, P1), i
tre link e la classe condivisa (§ 4.2; D2, P2), la frase a mano in DESIGN.md (§ 4.3), la categoria
selezionata (§ 4.4; D3, D4, P3), perf:budget, mobile:census e mobile:budget, i documenti del § 9 e la
riga 04 di doc/esperienza/README.md § 6 a `implemented`. OGNI test del § 6 va visto rosso con la sua
mutazione prima di tenerlo.

Fermati e chiedimi se: ESP-02 non è in develop (mancano e2e/primi-passi.spec.ts o
doc/guide/primi-passi.md); l'evento cashflow:add-expense non apre più il dialogo da ExpenseTrackingTab;
uno dei tre rami vuoti (Rendimenti, Hall of Fame, Allocazione) non è più dove lo descrive il § 1;
createCategory non restituisce più l'id; mobile:budget diventa rosso su Tracciamento.

Collaudo: § 7, fasi A–E e G in questa sessione sugli emulatori; la F è automatica (sotto). Un branch, un commit,
solo dopo il mio OK con il riassunto del diff. SESSION_NOTES.md non si committa. A commit in develop,
ricordami la PR develop → main (regola dell'indice § 8).

Oltre ad automatizzare le fasi A–E del collaudo, automatizza anche la F, il giro guidato di
WORKFLOW.md § 3, sul mirror: all'inizio della sessione, prima di toccare il codice, cattura sulla
base di partenza le schermate di ciò che cambierà; a lavoro finito ricatturale identiche, con le
fixture ancora vive. Poi dammi l'esito del collaudo in un artifact che spieghi il collaudo fase per
fase e, per ogni schermata, mostri il prima e il dopo come una coppia: al clic si aprono insieme a
schermo intero, alla stessa scala, con un cursore da trascinare per confrontarle e la barra
spaziatrice per alternarle sullo stesso punto.
```

Model: **Sonnet 5.5**, effort **medium** — an S/M spec on one area at a time, no shared contract (one optional
callback argument, backward compatible), every criterion closed by a test. Estimated size: S–M (no new module,
about nine files touched, 7 tests).
