# ESP-28 — Hall of Fame, Storico and Assistente load their dialogs when they are needed

> Series `doc/esperienza/` (index: [README.md](README.md)). Depends on ESP-26 (`useOpenedOnce`, the rule «a
> dialog on demand» complete). Written on 2026-12-05; every `file:line` is cited @ a17ae44d. Owner's point 2
> (Velocità), move 3 «load only when needed». The «before» is the photograph
> `perf/misure/2026-12-05-a17ae44d/` (`budget.txt`).

> **One `import()` target per page** (2026-12-25, AGENTS.md § Dynamic Imports and Module Hygiene): the code of § 4 below gives each
> dialog its own `import()`; write ONE `export … from` module instead and import from it, or other routes grow by
> 0,8–2,8 KB gz (measured on Patrimonio; Cashflow reads 715,9 of its 731 since 2026-12-26). While the code is on its way the page stays pressable: the latest press wins.

## 1. The problem today (evidence on the code)

Three pages mount, closed, dialogs whose code is in their first load:

- **Hall of Fame** — `app/dashboard/hall-of-fame/page.tsx` imports `HallOfFameNoteDialog` and
  `HallOfFameNoteViewDialog` and mounts the second always, the first behind `data &&`: 34.5 KB gz of the route's 628.1 (ceiling 629) — computed in the planning session on the analyzer's
  export, not a file of the photograph; the proof of the after is the route's weight read by `perf:budget`.
  The note sessions add a third, `MonthNoteDialog` (`components/month-notes/MonthNoteDialog.tsx`), mounted
  closed in the page's `dialogs` — and the same on Storico.
- **Storico** — `app/dashboard/history/page.tsx` imports `ExportPDFButton` (113), `CreateManualSnapshotModal`
  (114), `SnapshotSearchDialog` (115); the two modals are mounted closed (481, 483) and the button mounts
  `PDFExportDialog` closed (`components/dashboard/ExportPDFButton.tsx:14, 54-60`), from whose file it also takes
  the value `loadPDFGenerator` (`components/pdf/PDFExportDialog.tsx:60-66`). The planning session estimated
  these three with Dettaglio's chart at 37.2 KB gz together (route 784.3, ceiling 788; same source); the chart
  is ESP-29's.
- **Assistente** — `components/assistant/AssistantPageClient.tsx` imports `AssistantModals` and
  `AssistantRouteChooser` (17–18) and mounts both always (614, 640): 27.9 KB gz of 764.8 (ceiling 765), same source.

## 2. Goal and acceptance criteria

| Route | Today (KB gz) | Expected | Ceiling |
| --- | --- | --- | --- |
| `/dashboard/hall-of-fame` | 636.5 (2026-12-21) | read on the «before» | 640 → the measure + 2% after `--write` |
| `/dashboard/assistant` | 764.8 | ≈ 737 | 765 → ≈ 752 after `--write` |
| `/dashboard/history` | 784.3 | lower; measured, no threshold (the split from the chart is not in the photograph) | 793 → the measure + 2% after `--write`, only if lower |

The three «today» are the photograph's: the session's «before» is read on `develop` at its start, with the note
sessions' dialog in it, and the two thresholds of criterion 4 are read against that.

1. No static route from each page reaches its dialogs' files. Proof: U1.
2. Each dialog is rendered from its first opening on (`useOpenedOnce`) and preloaded while idle after the page's
   data. Proof: X1, phase C.
3. «Esporta PDF» still starts the engine's download at the press. Proof: U2, phase C.
4. Hall of Fame loses ≥ 28 KB gz, Assistente ≥ 22; Storico does not grow; the three ceilings drop with
   `--write`, no other entry moves. Storico's part is committed whatever it loses — one recipe on three pages,
   two of them above the series' threshold — and its two numbers go in the row of § 6. Proof: phase A.

## 3. Decisions

**Owner's.** None beyond the series' rules.

**Adopted, reversible.**
(a) One lazy module per page.
(b) `loadPDFGenerator` moves to `components/pdf/pdfGeneratorLoader.ts`; the button stays static (it owns the
trigger) and also calls `LazyPDFExportDialog.preload()` at the press.
(c) Assistente's two are preloaded once the conversations list is read (`!loadingThreads`).
(d) Rendimenti's `CustomDateRangeDialog` (13.7 KB) and the shell's `LogoutDialog` / `SecondaryMenuDrawer` (5.1)
are under the series' threshold: measured, not moved.

**Overturned.** Nothing.

## 4. Solution

### 4.1 Hall of Fame

`components/hall-of-fame/lazyHallOfFameDialogs.tsx` (new), in the shape of `components/assets/lazyAssetDialogs.tsx`:
`LazyHallOfFameNoteDialog`, `LazyHallOfFameNoteViewDialog`, `LazyMonthNoteDialog`
(`import('@/components/month-notes/MonthNoteDialog')`), `HALL_OF_FAME_DIALOGS` — the note session did NOT create this module (2026-12-21: the
static import stayed and the ceiling was raised to 637, because `LazyMonthNoteDialog` alone pushed
`/dashboard/primi-passi` over its ceiling; measure every route after the change). In the page: import
them; beside the two dialogs' states `const noteViewMounted = useOpenedOnce(noteViewOpen);`,
`const noteEditMounted = useOpenedOnce(noteEditOpen);`, `usePreloadWhenIdle(HALL_OF_FAME_DIALOGS, !loading);` —
above `if (loading)`; `{noteViewMounted && <LazyHallOfFameNoteViewDialog fallback={null} … />}`, then
`{data && noteEditMounted && <LazyHallOfFameNoteDialog fallback={null} … />}`; the month note's dialog,
wherever the page's `dialogs` render it: `const monthNoteMounted = useOpenedOnce(monthNoteOpen);` and
`{monthNoteMounted && <LazyMonthNoteDialog fallback={null} … />}` inside its `RowActionsHold`, the same props.

### 4.2 Storico

- `components/pdf/pdfGeneratorLoader.ts` (new): the type `PDFGeneratorModule`, `pdfGeneratorLoad` and
  `loadPDFGenerator` with its comment, verbatim from `PDFExportDialog.tsx` (47–66); the dialog imports it.
- `components/history/lazyHistoryDialogs.tsx` (new): `LazyPDFExportDialog`
  (`import('@/components/pdf/PDFExportDialog')`), `LazyCreateManualSnapshotModal`
  (`import('@/components/CreateManualSnapshotModal')`), `LazySnapshotSearchDialog`
  (`import('./SnapshotSearchDialog')`), `LazyMonthNoteDialog`
  (`import('@/components/month-notes/MonthNoteDialog')`), `HISTORY_DIALOGS` — a module the note session may
  already have created with `LazyMonthNoteDialog` alone: extended, never duplicated.
- `components/dashboard/ExportPDFButton.tsx`: imports `loadPDFGenerator` from the loader and
  `LazyPDFExportDialog` from the lazy module; `const dialogMounted = useOpenedOnce(dialogOpen);`; the press runs
  `loadPDFGenerator().catch(() => {}); LazyPDFExportDialog.preload().catch(() => {}); setDialogOpen(true);`; the
  dialog becomes `{dialogMounted && <LazyPDFExportDialog fallback={null} … />}`.
- `app/dashboard/history/page.tsx`: 114–115 import the two lazies; beside the states (227–228)
  `const manualSnapshotMounted = useOpenedOnce(showManualSnapshotModal);`,
  `const noteSearchMounted = useOpenedOnce(noteDialogOpen);`, `usePreloadWhenIdle(HISTORY_DIALOGS, !loading);` —
  above `if (loading)` (489); 481 and 483 behind the two flags, `fallback={null}`, the `RowActionsHold` kept; the
  month note's dialog as on Hall of Fame (`monthNoteMounted`, `LazyMonthNoteDialog`, the same props).

### 4.3 Assistente

`components/assistant/lazyAssistantDialogs.tsx` (new): `LazyAssistantModals`, `LazyAssistantRouteChooser`,
`ASSISTANT_DIALOGS`. In `AssistantPageClient.tsx`: 17–18 import them; beside the states (170–174)
`const modalsMounted = useOpenedOnce(isThreadsOpen || isMemoryOpen || isPreferencesOpen);`,
`const chooserMounted = useOpenedOnce(isChooserOpen);`; right after the threads query (`useAssistantThreads`,
182–189, where `loadingThreads` is declared) `usePreloadWhenIdle(ASSISTANT_DIALOGS, !loadingThreads);` — all
three above the first conditional return (`if (loadingThreads)`, 541); 614 and 640 behind the two flags, `fallback={null}`, same props.

### 4.4 The probe (`e2e/chunkProbe.ts`)

```ts
/** Dialogs on demand since 2026-12: one per page is enough to prove the page's module. */
hallOfFameNoteDialog: { text: 'Premi di nuovo per eliminare la nota', module: 'components/hall-of-fame/HallOfFameNoteDialog.tsx' },
snapshotSearchDialog: { text: 'Cerca per mese o anno', module: 'components/history/SnapshotSearchDialog.tsx' },
assistantModals: { text: 'Riprendi una conversazione', module: 'components/assistant/AssistantModals.tsx' },
```

## 5. Constraints and traps

- **Hall of Fame passes from the view to the edit in one handler** (`onEditClick`): the edit dialog's
  first mount is already open, with `editingNote` set — its fields must carry the note (phase C).
- **`AssistantModals` is three modals in one component**: one flag for the three; the «⋯» menu returns the focus
  through `modalReturnRef` (637) as today.
- **Assistente in demo and without `ANTHROPIC_API_KEY`** renders `AssistantLockedState` inside the same return,
  after the modals (`AssistantPageClient.tsx:649-658`): the only early return is `if (loadingThreads)` (541), the
  hooks stay above it and the preload runs anyway (27.9 KB while idle). With the flag off the route is a 404
  (`app/dashboard/assistant/page.tsx:13-15`) and nothing is preloaded.
- **`loadPDFGenerator` keeps ONE promise for the session**: it moves as a module-level variable, never copied.
- **`--write` once, on the committed build, and only the three routes of § 2 move** (index § 10: any other entry
  the write lowered is restored by hand and named in the summary). **No owner data. No dependency upgrade.**

## 6. Tests per level (each with the mutation that proves it)

| # | File | Asserts | Mutation that must turn it red |
| --- | --- | --- | --- |
| U1 | `__tests__/lazyDialogs.test.ts` (cases added) | no static route: Hall of Fame's page → its two dialogs and `components/month-notes/MonthNoteDialog.tsx`; Storico's page → `PDFExportDialog.tsx`, `CreateManualSnapshotModal.tsx`, `SnapshotSearchDialog.tsx`, `MonthNoteDialog.tsx`; `app/dashboard/assistant/page.tsx` → `AssistantModals.tsx`, `AssistantRouteChooser.tsx` (every target written with its repo-relative path, as `staticRouteTo` compares them) | import `PDFExportDialog` statically in `components/dashboard/ExportPDFButton.tsx` again and render it in place of the lazy one |
| U2 | `__tests__/exportPdfButton.test.tsx` (new, `dom`; the loader and the lazy module mocked) | before the press the dialog is not rendered and `loadPDFGenerator` was not called; the press calls it once and `preload` once, and renders the dialog with `open` | drop the `loadPDFGenerator()` call from the press |
| U3 | `__tests__/chunkSignatures.test.ts` (unchanged code) | the three entries | point `assistantModals.module` at `components/assistant/AssistantRouteChooser.tsx` |
| U4 | `__tests__/assistantCompanionScene.test.tsx` (unchanged assertions; the file renders `AssistantPageClient` with the real modals) | the chooser and the three modals still open, take the focus and return it as today, now mounted on their first opening; if a `findByRole('dialog')` times out on the `import()`, a `beforeAll` awaits `LazyAssistantRouteChooser.preload()` and `LazyAssistantModals.preload()` — never a longer timeout | `chooserMounted` held at `false` |
| X1 | `e2e/bundle.lazy.spec.ts` (three tests added) | on each of the three pages: the signature is not in the scripts at `DOMContentLoaded`; it arrives with no click once the page's first figure (Assistente: the page's header after the conversations are read — the composer needs `ANTHROPIC_API_KEY` and the preload does not) is on screen; the trigger then opens the dialog | import `HallOfFameNoteViewDialog`, `SnapshotSearchDialog` and `AssistantModals` statically again, one page at a time (each absence at `DOMContentLoaded` turns red) |

## 7. Verification (WORKFLOW.md § 2)

A. `npx tsc --noEmit`, `npm run lint`, Vitest twice, under `TZ=Europe/Rome` and under `TZ=UTC`, `npx knip`, `npm run build`. As a long run
(WORKFLOW.md § 2): `npm run perf:build`, `npm run perf:budget -- --dist=.next-perf --top=40` (criterion 4 against
the session's «before»), `npm run perf:budget -- --dist=.next-perf --write`; emulators + `perf:serve` +
`e2e:seed:census`, `perf/misure/2026-12-05-a17ae44d/misura.mjs` copied into the new folder
`perf/misure/<date>-<commit>/` (index § 7, C27) and the copy run: `misura.mjs --step=times --runs=3
--profiles=4g-lento --scenarios=primo --surfaces=hall-of-fame,storico,panoramica --label=esp-28` (`panoramica` is
the control) between `seed` and `unseed`, and `--step=weights` for the three routes (Assistente has no timed
surface); a `README.md` with the table of § 2. `mobile:census` + `mobile:budget` green. B. `npx playwright test
e2e/hall-of-fame e2e/history e2e/assistant e2e/bundle.lazy`, headless, in the app's Terminal panel. C. A throwaway
Playwright script, production build: Hall of Fame — a note opened, «Modifica» (the fields carry it), saved, deleted
with the double press; Storico — «Esporta PDF» pressed and a PDF generated (the engine's request starts at the
press: read on the network log), a manual snapshot created, a note saved from the search; Assistente —
Conversazioni, Memoria, Preferenze from «⋯», the route chooser from «cambia»; each closed with Esc, the focus back
on its opener. D. Nothing to detect. E. Keyboard on each. F. **Before and after** (obligation 5), at 390 × 844 on
the emulator, every control used by the session: one dialog per page. G. Throwaway scripts deleted; processes
stopped by PID.

## 8. Putting it into service

No rule, no index, no migration. No model is called (Assistente's modals only). PR `develop` → `main` at the end
of this spec.

## 9. Documentation

- `doc/guide/hall-of-fame.md`, `storico.md`, `assistente.md` § Files — each page's lazy module.
- `doc/guide/storico.md` § Storico — a verdict over tiles (131–134): `loadPDFGenerator` lives in
  `components/pdf/pdfGeneratorLoader.ts`, and the dialog itself is on demand (rendered from its first opening,
  preloaded while idle, `LazyPDFExportDialog.preload()` at the press). `doc/guide/email-pdf.md` (43–45) — the
  loader's new file, and the rule reads «nothing but `components/pdf/pdfGeneratorLoader.ts` may be imported
  statically from `components/pdf/*`, and nothing may import `pdfGenerator` statically».
- `doc/guide/velocita.md` — a row on top of the table «Le sessioni della velocità (2026-12)».
  `doc/guide/e2e-playwright.md` — the three tests and signatures, and (146) «the PDF engine in
  `pdfGeneratorLoader`».
- CLAUDE.md — «Latest» replaced. AGENTS.md, DESIGN.md, README.md — nothing.
- `doc/esperienza/README.md` § 6 — the row of 28 to `merged`, with the three measured afters.

## 10. Declared out of scope

- Storico's charts (Evoluzione, Dettaglio) → ESP-29.
- Rendimenti's `CustomDateRangeDialog`, the shell's `LogoutDialog` and `SecondaryMenuDrawer`: measured, under
  the threshold (index, «misurate, scartate»).
- Consulente's report (−96.9, state-dependent) and Piano's wizard body (−47.4): the page's own content, not
  dialogs (index, «misurate, scartate»).

## 11. How it is implemented

`/implementa doc/esperienza/ESP-28-velocita-dialog-a-richiesta-tre-pagine.md`

Model: **Sonnet 5.5**, effort **medium** — three pages, one recipe already written by ESP-25 and
ESP-26.
Estimated size: M (9 files of code, 3 Vitest files, 3 E2E tests, one measure chain, 6 guides).

Oltre ai passi del comando, questa spec chiede:

Leggi doc/guide/hall-of-fame.md, doc/guide/storico.md, doc/guide/assistente.md e doc/guide/dialog.md
(per intero), doc/guide/velocita.md (il ratchet), doc/guide/e2e-playwright.md e il README di
perf/misure/2026-12-05-a17ae44d/ PRIMA di scrivere codice in quei domini.

Due cose PRIMA di scrivere codice. Uno: controlla che ESP-26 sia unita (il suo file non è più in
doc/esperienza/ e `useOpenedOnce` è in components/ui/lazy-component.tsx); poi `npm run perf:build` e
`npm run perf:budget -- --dist=.next-perf` su develop: è il tuo «prima», tieni l'output. Due: di'
che giorno del mese è oggi in Italia (il censimento gira dal 5 al penultimo giorno) e ricordati che
la misura occupa la macchina: dimmelo in una riga quando la lanci, senza aspettare risposta; niente
altro in esecuzione, la catena con `corsa.mjs` (WORKFLOW.md § 2).

Implementa la spec così com'è scritta, una pagina alla volta: Hall of Fame (§ 4.1), Storico con il
loader del PDF e U2 (§ 4.2), Assistente (§ 4.3); poi U1, le tre firme e X1 (§ 4.4), la misura del §
7 A con `--write` una volta sola alla fine, i documenti del § 9 e la riga 28 di
doc/esperienza/README.md § 6 a `merged` con i tre dopo misurati. OGNI test nuovo del § 6 va visto
rosso con la sua mutazione prima di tenerlo.

Nessun modello si chiama in questa sessione: dell'Assistente si toccano solo i modali, e il collaudo
li apre senza mandare un messaggio.

Fermati e chiedimi se: U1 trova un import di valore da uno dei file dei dialog; Hall of Fame perde
meno di 28 KB gz o Assistente meno di 22, o Storico cresce; un'altra route sale sopra il suo tetto;
«Esporta PDF» non fa più partire lo scaricamento del motore al clic; il dialog di modifica di Hall
of Fame si apre senza la nota; una spec di e2e/hall-of-fame, e2e/history o e2e/assistant diventa
rossa.
