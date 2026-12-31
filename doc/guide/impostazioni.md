# Impostazioni

> **Quando aprire questa guida** — chi tocca `app/dashboard/settings/page.tsx`, `components/settings/*`, `lib/utils/settingsNarrative.ts`. Il fan-out di scrittura di un setting (le CINQUE/SEI/SETTE sedi) vive QUI, in § Settings — the FIVE places. In `AGENTS.md` resta lo stub con l'essenziale; qui c'è la regola completa. File: § *Files*, sotto.

## Files

Moved here from `CLAUDE.md` → *Key Files* on 2026-09-19.

- **Impostazioni**: `app/dashboard/settings/page.tsx` (the orchestrator, one form per account since 2026-12-19: the draft's `useReducer`, the observed read, the one «Salva», the bar, the tab), the six views `components/settings/tabs/{Generale,Allocazione,Spese,Dividendi,Condivisione,Aspetto}Tab.tsx` (+ `shared.tsx`: `SettingsTabPanel`, `DeclarationRow`, `runGuarded` re-exported from `lib/utils/runGuarded.ts`, `INTERACTIVE_CONTROL_CLASS`; `CategoryRow` lives in `SpeseTab`, `SyncDividendsButton` in `DividendiTab`, the theme swatches in `AspettoTab`; `lazySettingsTabs.tsx`: every tab but Allocazione is a chunk of its own, 2026-12-26, see § The tabs on demand), `components/settings/allocation/{AllocationClassEditor,SubTargetEditor}.tsx`, `components/settings/{ExpenseImportSection,AccountSharingSection}.tsx`, pure `lib/utils/settingsDraft.ts` (the reducer, `sliceSettings`, `composeSettingsDocument`, `isSliceDirty`, `revealTargetProblem`, `targetFieldId`, `SETTINGS_CLASS_ORDER`) and `lib/utils/{settingsNarrative,spendingRoles,equityBondsAutoTargets,allocationTargetValidation}.ts`, `lib/services/assetAllocationService.ts` (`getSettings`/`setSettings`, the FIVE places); browser `e2e/settings{,.mobile,.roles,.draft,.retype,.lazy-tabs,.import}.spec.ts` and `e2e/bundle.lazy.spec.ts`; Vitest `__tests__/{lazySettingsTabs.test.tsx,lazyDialogs.test.ts}`; the tile «App» (§ The tile «App»): `lib/utils/installPrompt.ts`, `lib/hooks/useInstallState.ts`, `__tests__/{installPrompt.test.ts,aspettoTab.test.tsx}`
- **Suites to run after a change here — Impostazioni** (moved from `AGENTS.md` § Commands on 2026-09-30): **Bozza** `settingsDraft` (the identity `compose ∘ slice`, on the fixtures of `__tests__/fixtures/storedSettings.ts`) · **Letture** `settingsNarrative` · **Round-trip** `settingsRoundTrip` · **Target e «Ticker o ISIN»** `allocationTargetValidation`, `subTargetEditor`, `targetInstruments` · **Formula** `equityBondsAutoTargets` · **Sblocco** `pensionUnlock` · **Selettore delle categorie** `compravenditaCategoryField` (`RealEstateDefaultsTile` mounts Compravendita's picker, never its plan: +12 KB gz on 2026-12-05) · and the compiler map `reactCompilerCoverage`

## Impostazioni — tessere senza verdetto (`app/dashboard/settings/page.tsx`, `lib/utils/settingsNarrative.ts`)

- **The page has NO verdict and must not grow one.** A configuration page measures nothing, so there is no question for
  a sentence to answer; what it keeps is the CADENCE — compact header + `PageTabBar`, then a 12-column grid where every
  group of settings is a `Tile`: eyebrow = the group, ONE reading line stating the current state in words, controls
  below. `settingsNarrative.ts` therefore exports 30 `describe*` functions (counted 2026-12-07, `describeRiskFreeMode` and `describeBtpNow` the newest) and NO `build*Verdict`.
- **A reading declares the effect DOWNSTREAM, not the control under it.** «Base gestita: fondi pensione e asset esclusi
  restano fuori» beats «due interruttori»: the reader is deciding, and a setting they cannot place is one they will not
  trust. The Narrative Honesty Rule holds — a missing input drops its clause and says what stalls without it («senza il
  risk-free rate l'auto-calcolo dei target non parte»), never a placeholder.
- **A field another page OWNS is DECLARED, never edited here** (The Declaration-Tile Rule, DESIGN.md). «Parametri del
  piano» and «Assistente» are read-only tiles: label · mono value rows (`DeclarationRow`) and a footer that LINKS the
  write surface. Two reasons, both structural: the FIRE parameters save from FIRE › Calcolatore/Coast FIRE, and a
  second surface would be a second write path (see the Dividendi Save in § Settings — the FIVE places); the assistant's preferences live in its
  memory document (read and changed from the Assistente, its «⋯» menu → Preferenze, a modal since 2026-11-12) and the settings doc is a MIRROR THAT LOSES ON READ (`lib/server/assistant/store.ts` prefers the
  stored value), so an edit made here would be silently overwritten. A never-synced mirror prints no default — the
  reading says where the truth lives instead. «Criteri del modello» (`idealAllocation`, 2026-11-17) is the third: a
  read-only summary on the Allocazione tab (`IdealAllocationSummary`) linking Allocazione › Accumulo, where the
  criteria are edited; the field is carried through `composeSettingsDocument` untouched, its default from
  `lib/constants/idealAllocation.ts` (doc/guide/ottimizzatore.md).
- **The applicative default is named as a default**: «pensione INPS a 67 anni (predefinita)» — printing 67 like a saved
  choice tells the reader they decided something they did not. The RITA age is never derived here: it comes from
  `resolveRitaUnlockAge`, the app's one unlock rule.
- **The color theme saves itself, the rest waits for Salva.** `setColorTheme` writes through `ColorThemeContext` and the
  Modalità pill through next-themes, both outside `handleSave` — say so in the tile's footer, or the page promises a
  save that never happens. The Modalità reading is `null` before hydration (`useSyncExternalStore`, the ThemePicker
  guard): the mode genuinely does not exist server-side, and guessing it is a hydration mismatch.
- **ONE draft, six views** (2026-10-08). The page holds every field «Salva» writes in a single
  `useReducer(settingsDraftReducer)` (`lib/utils/settingsDraft.ts`) and each tab is a module-level CONTROLLED view of
  its slice (`components/settings/tabs/*Tab.tsx`): `slice` in, `onChange(patch)` out, NO form state of its own — Radix
  unmounts the content of an inactive panel, so a view holding its fields would lose them at the first tab change and
  a «Salva» from another tab would never see them (`e2e/settings.draft.spec.ts`, seen red with a `useState` planted
  inside the panel). What may stay local is ephemeral UI: a recipient being typed, a send or a sync in flight, the
  category dialogs and the CSV import under way or done (they live in `SpeseTab`, above the panel that unmounts). A slice holds the fields of the TAB THAT EDITS THEM;
  Condivisione and Aspetto have none (they write where they act). `sliceSettings(document, fallbackTargets)` seeds
  the slices (the old `loadTargets`, defaults included), `composeSettingsDocument(slices, current)` rebuilds the
  document or names the first broken target rule WITH its place, `isSliceDirty(tab, draft, saved)` is the dot:
  `__tests__/settingsDraft.test.ts` pins `compose ∘ slice ≡ document` on a fixture carrying EVERY written field
  (`FULL_PAGE_SETTINGS`) and on the round-trip fixture — a field one view forgets is a default with a green toast, the
  bug of 2026-09-25, and the identity is where it shows. The reducer settles the auto-calculated Azioni/Obbligazioni
  pair on every allocation action AND on reset (the formula, `calculateFormulaEquityPercentage`, is pure in
  `equityBondsAutoTargets.ts`); a class's rows are patched BY COPY — after a read `saved === slices`, and a row mutated
  in place would move the baseline with it.
- **The page's read is OBSERVED, not fetched** (2026-10-08, the owner's decision of 2026-09-29): `useSettings(ownerId)`
  seeds the draft DURING render on the read's `dataUpdatedAt` — on a warm visit the persisted cache hands
  the document at once and there is no page skeleton; the fresh read lands behind, «Aggiornato alle…» in the header
  meanwhile (`useFreshness` over the settings, categories and accounts queries), and RE-SEEDS the draft only while no
  tab is dirty: a co-owner's save never overwrites what the reader is typing. «Annulla» then shows it;
  «Salva» writes the draft OVER it, every field of the page: the last one to save wins. A reseed keeps the open groups and asset lists open (2026-12-19,
  the reset's `keepOpen`: classes by id, rows by name): it lands moments after a warm visit and after every «Salva», and
  closed the group under the reader's hands. «Annulla» and another account still close them. **«Salva» puts the document it
  wrote in the cache before the baseline moves**: the cache held the pre-read, the form went back to the OLD values until
  the next read, and an edit made in that instant saved them again. **One form per account** (`SettingsForm`, keyed by the owner): a switch drops
  the draft, edits included; kept, the form held the first account's values and «Salva» wrote them into the second, and
  so did a «Salva» or an «Annulla» still in flight. The panels are `inert` while a save is in flight, and offline «Salva» says so
  instead of waiting. Blind spots: an account left and opened again within a save in flight starts from the values of
  before it, and an edit then holds the new ones back; a message of that save appears on the account open by then; a family
  row still without a name is no edit, and a fresh read takes it away; the sub-category and instrument rows are keyed by index, so a read that reorders them can leave the focus on another row;
  «Salva» asks `navigator.onLine` at the click alone, so a network lost during the save keeps the panels `inert` until it
  returns, and «Annulla» offline waits with no word. The page skeleton is the first visit of an account (`data === undefined`, not failed);
  a failed FIRST read is the `ErrorNotice` with «Riprova» (`refetch`), never a form of defaults.
- **One «Salva», so the SAVE STATE is per tab** (critique of 2026-09-22). A tab holding edits carries a dot
  (`TabDef.unsaved` in `PageTabBar`, also in its accessible name) and a bar sticky to the bottom of `<main>` names
  them (`describeUnsavedChanges`) with «Annulla modifiche» beside «Salva». «Annulla» RE-READS the saved document
  (`readSettingsNow`, then `reset`) instead of keeping a second copy, so a
  co-owner's save comes back too; a failed re-read keeps the draft and says so in a toast. A reload or a closed tab
  asks first (`beforeunload`); an in-app link does not — the App Router has no guard, the bar is the reminder.
  «Ripristina default» is the FACTORY targets (`allocazione/replaceTargets`), a different act; the header chip
  «Anteprima attiva» is gone. The `?tab=` is canonicalised on mount ONLY when absent or invalid (as Cashflow does):
  an unconditional `router.replace` re-rendered every `useSearchParams` consumer of the shell.
- **The target rules live in `lib/utils/allocationTargetValidation.ts`, and they say WHERE they failed.**
  `findTargetProblem` returns the first broken rule (total, then each class top to bottom, subcategories before
  their assets) with its class/row indices; `describeTargetProblem` is its sentence, in the Target per classe
  reading live and in the toast «Salva» raises. **The focus crosses the tabs THROUGH THE DRAFT** (2026-10-08):
  `revealTargetProblem` (pure, `settingsDraft.ts`) returns the slice with the class's group opened (and the
  subcategory's asset list, for an asset rule — `expanded` flags on the rows, stripped from the dirty check and the
  document) and the id of the field (`targetFieldId`); the page dispatches it, sets `pendingFocus` and activates
  Allocazione; the view focuses the field an animation frame after the commit that mounted it and dispatches
  `focusConsumed`. No `useImperativeHandle` across an unmounted panel; seen red with the group left closed
  (`settings.spec.ts` › «porta il fuoco sul campo»). A collapsed group or asset list is NOT in the DOM
  (`CollapsibleContent` without `forceMount`, `AllocationClassEditor`/`SubTargetEditor`): a keystroke elsewhere renders
  no hidden editor. A group that does not add up prints its sum ON THE CLASS ROW, closed or open. Unnamed
  subcategory rows are dropped before validating (`cleanAllocazioneSlice` → `dropUnnamedSubTargets`) — the tree
  validated is the tree written. `validateSpecificAssets` (English messages, straight into a toast) was deleted from
  the service.
- **Età and risk-free rate live in the Auto-calcolo tile** (Allocazione, since 2026-09-22), beside the switch they
  unlock, and Calcolo dei rendimenti points back to it. Their dirty snapshot is therefore the allocation one.
- **«Risk-free di riferimento» is one choice with two readers** (owner, 2026-12-07; `riskFreeMode`, `AllocazioneSlice`):
  «BTP a 10 anni» — the default, also for an account that already stored a rate — or «Un mio valore», in a `Select`
  like every choice of the page (a `SegmentedPill`, measured: +1,2 KB gz on this route, where nothing else uses it,
  and the shared chunks regrouped — Assistente over its ceiling, Cashflow and Analisi +0,9). What it decides
  is on Rendimenti (Sharpe and Sortino of each period on the BTP's average over those months, or on the fixed value:
  doc/guide/rendimenti.md § the risk-free rate of a period) and the reading under the label says so
  (`describeRiskFreeMode`). **The formula never follows the BTP by itself**: on the BTP the row «Risk-free della
  formula» shows the stored `riskFreeRate` (`#riskFreeFormulaRate`, a dash without one) beside «BTP ora 4,40%
  (dicembre 2026)» (`describeBtpNow`) and the button «Aggiorna», which copies the last published yield at two
  decimals (`riskFreeForFormula`) into the DRAFT — the targets move only on «Salva», and saving another setting never
  moves them. The button leaves when the two figures agree. On «Un mio valore» the field `#riskFreeRate` is back and
  holds the same stored rate. `latestBtp` has three states — `undefined` not read yet (no line), `null` unreadable or
  empty («Il rendimento del BTP non è leggibile ora: la formula resta sul valore salvato», no button), a month —
  and the page never waits for it (`useBtpYield`, not a gate). `riskFreeMode` is written only when defined and never
  deleted: `composeSettingsDocument` always writes it, so the first «Salva» of an account that never chose stores
  `'btp10y'` explicitly. The link to investing.com is gone with the field's old caption.
- **A failed read on this page is never an empty list.** The members (`AccountSharingSection`), the categories and
  the cash accounts each keep `loading`/`failed` and branch through `resolveSurfaceState`: Condivisione, Categorie,
  Conti di default and Entrate da dividendi give way to an `ErrorNotice` with «Riprova», and the Cashflow reading
  takes `categoriesUnread`. «Nessun accesso condiviso» about a list nobody read was the worst of them.
- **Every two-press confirm is `useArmedDelete`** — category delete (`CategoryRow`: with movements the reassignment
  dialog IS the confirmation, without them the row arms), dividend sync (`SyncDividendsButton`, armed in the primary
  tint: it writes, it does not destroy) and the revoke of an access (`MemberRow`, the row says what is taken away).
  One live region per list.
- **The Categorie tile counts the spending categories by type in the type's own words** (`describeExpenseCategories`): «3 necessarie, 1 non necessaria» — the old «fisse / variabili» renamed on 2026-11-15 (owner, 2026-11-12: the old type words go wherever the owner reads them; the ids `fixed`/`variable` unchanged; test `__tests__/settingsNarrative.test.ts`).
- **«Ruoli 50/30/20» is its own tile in Spese**, under the two the expense form reads — not a row of Categorie,
  because that tile gives way to an `ErrorNotice` when the categories fail, and the switch and its reading must not.
  It is the LAST cell of Spese's left column and grows (`TILE_COLUMN_END_CLASS`, owner 2026-11-23) so the column ends
  with the import tile beside it (`e2e/settings.spec.ts`, E3).
  The reading (`describeSpendingRolesSetting`) counts the classified spending categories
  (`summarizeCategoryClassification`) and says «non letti» on a failed read, never «0 classificate». Its spec builds
  the expected sentence from the counts it reads off the emulator at the assertion: the base account is shared, and
  other specs plant spending categories of their own. With the switch
  on, each `CategoryRow` badge wears its role's colour (`categoryRoleColor`: income `--positive`, a transfer its saved
  hue), and the category dialog shows the role picker. The flag's dirty snapshot is Spese's.
- **An import writes all its rows or none** (2026-12-29, `commitImportPlan`): over 400 rows it is several batches, and when one is refused
  the others are taken back; until then a second «Importa» wrote them twice. After a failure the tile goes back to the file, because the plan
  may name categories the attempt has already created. If the rows cannot be taken back (`ImportInterruptedError`) the tile
  says «Importazione interrotta» and offers only «Annulla import», until the page is left (the import under way or done lives in `SpeseTab`, `ImportRun`, which a change of tab keeps and the tile does not: one at a time, so a second never starts over the first); the categories created stay either way.
- **A category write invalidates what Analisi reads, where the write happens** (2026-09-27): the page used to keep
  its own category list (`loadExpenseCategories`, a private read until 2026-09-29 — now the page reads
  `useExpenseCategories` like Analisi and `loadExpenseCategories` IS the invalidation of that key), while Analisi
  reads `queryKeys.expenses.categories` under the global 5-minute staleTime, so a role set here reached its Flusso
  minutes later. `invalidateCategoryCaches`
  (`components/expenses/CategoryManagementDialog.tsx`) invalidates `expenses.categories` after the dialog's create or
  update — the dialog is also what `ExpenseDialog`, `CategoryMoveDialog` and `CategoryDeleteConfirmDialog` mount — and
  `expenses.all` too, with the assets and the Panoramica since 2026-12-04 (a change of type moves accounts and loans,
  doc/guide/cashflow.md § Expense Sign Convention), when the rows were rewritten: a rename or a type change (the cascades inside `updateCategory`), a
  subcategory's move or reassignment. The page's own move and delete handlers call it with the rows rewritten (the
  armed zero-row delete without). Pinned in the browser by `e2e/settings.roles.spec.ts` (Analisi reached client-side,
  back, the role saved, forward: the node is there).
- **`ExpenseImportSection` and `AccountSharingSection` render their own `Tile`** — the page places them in a grid cell
  and passes nothing but their props. Their reading lines come from the same pure module, so the wizard's phase
  («142 voci da importare, 6 righe scartate, 3 categorie da creare») and the grant list are stated in words before the
  controls, like every other tile.

## The tile «App» (Aspetto, 2026-12-31)

The one way the app offers to install itself (owner, 2026-12-05: no banner, no prompt that appears by itself); the
capture of the browser's offer is doc/guide/shell.md § L'app installata. It is for this device and writes nothing, so it
has no slice of the settings draft, marks no tab and shows in the demo.

- **Five states** (`resolveInstallState`): `installed` (standalone window, or Safari's `navigator.standalone`) ·
  `installedHere` (this document just installed: without it the tile would tell someone who has just installed to use the
  menu) · `prompt` (the button «Installa l'app») · `ios` (the three steps, iPad included) · `manual` (the browser's menu).
- **One press, one dialog**: the parked offer is taken off the window before `prompt()`, so the button leaves at the
  press. An accepted offer is `installedHere` at once (`appinstalled` comes seconds later); a refused one leaves the
  menu line. The focus moves to the tile's cell (`tabIndex={-1}`), or it would fall to the page with the button.
- **The promise is conditional in `manual`** («Se il browser lo permette, …»): a browser may not install web apps at all.
- **Three places in the grid**: a phone stacks Modalità · App · Tema colori; from `tablet:` App sits beside Modalità;
  from `desktop:` under it, «Tema colori» taking columns 5-12 over two rows (`desktop:col-start-5 desktop:row-start-1
  desktop:row-span-2`): a fourth cell in the left column needs that span widened.
- The selector of «Modalità» and the swatch grid carry `my-3.5`: without a bottom margin the footer's rule (`mt-auto`)
  touched them where the tile has no spare height (`e2e/settings.mobile.spec.ts`, 390).

## Settings — the FIVE places
- A new setting must be added to all five or it silently disappears: the type (`types/assets.ts`), the read mapping in
  `assetAllocationService.getSettings`, **BOTH** write chains in `setSettings` (the `targets` branch uses `setDoc` with
  no merge), and the draft wiring — since 2026-10-08 the slice of the tab that edits it in `lib/utils/settingsDraft.ts`
  (the field in the slice type, in `sliceSettings`, in `composeSettingsDocument` and, through the slice, in
  `isSliceDirty`) plus the control in that tab's view (`components/settings/tabs/<Tab>.tsx`, `onChange({ field })`) —
  but a FIRE-only toggle wires from `FireCalculatorTab.tsx` instead: the 5th place is "wherever the field's own save
  button lives". Guarded by `settingsRoundTrip`, whose `STORED_SETTINGS` fixture must carry the new field, or the
  round-trip stays green while the read mapping is still broken, AND by `settingsDraft` (`compose ∘ slice ≡ document`
  on `FULL_PAGE_SETTINGS`, `__tests__/fixtures/storedSettings.ts`, which must carry it at a non-default value — and the
  `WRITTEN_KEYS` checklist of that test names it). Worked example (2026-09-07): `performanceExcludesCash` («Liquidità
  fuori dalla base») — type, `getSettings`, both `setSettings` branches, the generale slice (`sliceSettings` default
  `?? false`, `composeSettingsDocument`), the Switch in `GeneraleTab`, the reading's `excludesCash` clause in
  `describePerformanceBase`, the two fixtures; its consumer is `resolvePerformanceBaseOptions` (Rendimenti + PDF), which
  reads it with the same `?? false` default as the two toggles beside it.
- **A user-clearable field needs a different shape per branch**: `delete docData.x` in the no-merge branch,
  `deleteField()` in the merge branch — and the guard is `'x' in settings`, not `x !== undefined`. **The bug this
  prevents is invisible until a hard refresh**: the write succeeds, the toast says «salvate», the form still shows the
  cleared field — and the old value comes back on the next load, because the no-merge branch rebuilds the document from
  `...existingData` and `!== undefined` never overwrites it. On 2026-08-29 four fields were found without the guard and
  fixed — `userAge`, `riskFreeRate`, `dividendIncomeCategoryId`, `dividendIncomeSubCategoryId` — with the round-trip
  cases added to `settingsRoundTrip` (they fail on the pre-fix service, checked). **Adding the guard is safe only
  because `getSettings` returns EVERY key**: the callers that spread `...settings` (the FIRE tabs, Coast, Monte Carlo)
  carry the current value, so the guard rewrites it unchanged or deletes an already-absent field; callers that build a
  fresh object (registration) omit the key entirely. Re-check that before guarding a new field.
- **Only a hard refresh proves a setting was saved.** Reading the value back from Firestore proves the WRITE landed;
  it says nothing about whether `getSettings` maps the field back into the form. Verify a settings change by reloading
  the page and reading the FORM — that is the half of the round trip where the historical bugs live.
- **There is a SIXTH place for any setting the SERVER reads**: the settings mapper in
  `lib/services/dashboardOverviewService.ts` re-lists the same fields from the admin doc, independently of
  `getSettings`. `settingsRoundTrip` does not cover it — check it by hand. **And a SEVENTH for anything the periodic
  emails read**: `getSettingsAdmin` in `lib/server/monthlyEmailService.ts` is a third independent re-listing, narrow by
  default (it used to carry only the email fields). `familyMembers` was missing from BOTH server mappers until
  2026-08-31 and there is no type error for it — an absent field is simply `undefined` server-side. **And an EIGHTH
  for the Assistente**: `fetchSettings` in `lib/services/assistantMonthContextService.ts`, narrow too (each new reader
  adds its fields; Registra added its own in 2026-11), read since 2026-11-19 by the Consulente's plan stage too, which
  added `investmentCashAssetId` and `idealAllocation` (doc/guide/consulente-piano.md).
  `pensionReturnStartMonth` joined it on 2026-10-14 (the email names the month's pension contributions only from
  there, doc/guide/email-pdf.md); the EIGHTH returns it since 2026-12-20, for the Driver of the Assistente and of the
  month's note.
- **«Email periodiche» has three rows** (2026-11-28; the third 2026-11-29, doc/guide/email-pdf.md): «Mensile» («Il 1°
  di ogni mese, sul mese appena chiuso»), «Annuale» («Il 1° gennaio, sull'anno appena chiuso») and «Revisione delle
  spese» (`spendingReviewEmailEnabled`, off by default; «Il 1° di ogni mese: le spese del mese appena chiuso, riga per
  riga, con i tagli proposti dall'AI», its button «Invia ora la revisione di ottobre 2026»), each with its switch and, when the switch
  is on IN THE SAVED SETTINGS, its «Invia ora» naming the last CLOSED period («Invia ora il riepilogo di ottobre 2026» /
  «… del 2025», from `lastClosedMonth` / `lastClosedYear` on the Italian day); the recipients field is shared. The
  route reads the stored document, so the button reads `draft.saved.generale` (the tab's `saved` prop) and waits,
  disabled, with «Salva prima le impostazioni: «Invia ora» spedisce quelle salvate.» while a switch or a recipient
  carries an unsaved edit (owner, 2026-11-28: it followed the draft, and a recipient just typed was not sent to;
  `__tests__/generaleTab.email.test.tsx`). `quarterlyEmailEnabled`,
  `semiAnnualEmailEnabled` and `weeklyBudgetEmailEnabled` left all five places and `getSettingsAdmin` that day;
  the values already stored stay in the documents, read by nothing.
- **Store a boolean explicitly, never derive it** from other fields. All feature toggles live in
  `AssetAllocationSettings`, never in `UserPreferences`, and dirty-state snapshot keys contain **only persisted
  fields**, captured *after* the Firestore state is applied.
- **One Save button validates the whole page** — `handleSave` returns early when `composeSettingsDocument` names a broken
  target rule (before any read: a refused save costs no round trip), and must `invalidateQueries(queryKeys.settings.all(ownerId))`,
  the ONE settings key every reader shares (2026-09-29). The page's own reads go through the keys too: the form is seeded
  from `useSettings` (observed, 2026-10-08), «Annulla» re-reads with `readSettingsNow` (2026-12-30: the server's answer or a failure, never the copy
  `keepHeldList` hands back) and so does the pre-read of «Salva» (the CURRENT document, for the two FIRE fields the write carries
  through), the cash accounts come from `useAssets` and the categories from `useExpenseCategories`. **A tab must not grow a second Save**: the
  Dividendi one was deleted on 2026-08-29 because `handleSave` already persisted its two fields, so the tab's own button
  was a second write path for the same data (it also re-read the doc first, and could therefore clobber a concurrent edit).
- **A field's slice must follow the TAB THAT EDITS IT, not the tab that consumes it**: `userAge`/`riskFreeRate`
  moved to the generale snapshot when the Profilo tile moved to Preferenze, and BACK to the allocation one on
  2026-09-22 when they moved into the Auto-calcolo tile (today `AllocazioneSlice`); the default debit/credit accounts sit
  in `SpeseSlice` because Spese edits them. Get this wrong and the dot lands on the wrong tab, or on none, over an
  edited field.
- `cashflowHistoryStartYear` is shared (Cashflow / Storico / Assistant / overview) — never rename it page-specifically.
- **«Compravendita»** (Spese, 2026-10-21, `components/settings/RealEstateDefaultsTile.tsx`): `realEstateCostCategories`,
  the default category of each kind of cost of Patrimonio › Compravendita (doc/guide/compravendita.md). A LIST of
  `{ kind, categoryId, subCategoryId? }`, never a map: the no-`targets` branch writes with `merge: true`, which merges a
  map key by key and would keep a default the owner removed, while an array is replaced whole; serialised without an
  `undefined` subcategory (Firestore refuses one inside an array element). User-clearable (`'x' in settings`, both
  branches); in the `spese` slice in `REAL_ESTATE_COST_KINDS` order (`orderRealEstateDefaults`, so the JSON snapshot
  does not read a reorder as an edit); read only by the path (no server mapper). Pinned by `settingsRoundTrip` and
  `settingsDraft` (both fixtures carry it).
- **«Commissioni bancarie»** (Spese, 2026-09-25 as «Commissioni sui trasferimenti»; the fee of ANY row since 2026-10-10, doc/guide/cashflow.md — the keys keep their name): `transferFeeCategoryId` / `transferFeeSubCategoryId`, both
  user-clearable (`'x' in settings` in both `setSettings` branches), in the `spese` snapshot, read by the expense
  form and, since 2026-11, mapped by the Assistente's `fetchSettings` (the eighth place above) for Registra. The Select lists the spending categories grouped by type — the fee row takes the category's
  type. `e2e/cashflow.transfer-fee.spec.ts` WRITES the fee fields (the other writers: § Per-page blind spots): it picks the category,
  presses «Salva», reloads, and restores the WHOLE settings document in `afterAll`: «Salva» rewrites every field the page
  holds, and on the base seed it drops the allocation sub-targets (the seed's shape is not the page's), so restoring the
  two fee fields alone left `e2e/allocation.spec.ts` with no class row to open (seen red in the full run, 2026-09-25).
- **«Conto per gli investimenti»** (Spese, 2026-11-19, the third row of the default accounts): `investmentCashAssetId`,
  the account a plan of accumulation draws from by default. User-clearable (`'x' in settings`: `delete` on the no-merge
  branch, `deleteField()` on the merge one), in `SpeseSlice` (`|| NO_SELECTION`), named in the tile's narrative
  («Il piano di accumulo attinge da X.», `describeDefaultAccounts`). Its only reader is Accumulo's new plan
  (`resolveInvestmentAccountId`, doc/guide/accumulo.md), which ticks it while it is still a plan source account; Registra,
  the trade dialog and the server do not read it. Pinned by `settingsRoundTrip` (written, read back, cleared),
  `settingsDraft` (both fixtures carry `'cash-invest'`) and `e2e/settings.draft.spec.ts`.

### The «Ticker o ISIN» of a leaf

- **`instrument`** (owner, 2026-11-23), inside `targets`: not a sixth place of its own, because the targets travel whole. On
  the LEAVES only — a class without sub-categories (in its opened group), a sub-category without specific assets, each
  specific asset —, never on Liquidità and Immobili (`hasInstrumentField`). One component, `InstrumentCodeField`; below
  `desktop:` it takes the row's second line (`INSTRUMENT_CODE_ROW_CLASS`), 44px high.
- The field upper-cases on blur and `composeTargets` (`settingsDraft.ts`) normalises again on save; a malformed code blocks «Salva»
  (`findTargetProblem` → `instrument-invalid`), which opens its group and focuses it. A sub-category with no code is still
  stored as a NUMBER: a document that never had a code is written as before. The code of a level that stops being a leaf is
  kept in the draft and not stored.
- What the Consulente does with it: doc/guide/consulente-strumenti.md. It weighs nothing: the model is not «superato» by it
  (doc/guide/ottimizzatore.md).

## The tabs on demand (`components/settings/tabs/lazySettingsTabs.tsx`, 2026-12-26)

Allocazione is the page's; the other five tabs are `lazyComponent`s (`/dashboard/settings` 734,6 → 602,9 KB gz,
`perf/misure/2026-12-26-ef4b3206/`). The page still mounts a tab only once it is opened and preloads the five while
idle, once the settings are read (`!loading && !loadFailed`). Until a tab's code lands its panel is
`SettingsTabFallback`: the SAME `SettingsTabPanel` (id and label, held equal by `__tests__/lazySettingsTabs.test.tsx`)
with the page's skeleton in it, and not focusable — the real panel is another node, and a focus left in the stand-in
would fall to the page. **Every press of a tab asks for its code again** (`preloadSettingsTab`, the open tab
included): a mounted tab never retries by itself, so a failed download needs a press: the tab's or «Riprova»'s (`failureOf`, the notice in the tab's own panel, 2026-12-27). Five
`import()` targets, not one as a page's dialogs: with one, two routes went over their ceiling. Settings — the FIVE
places is unchanged by this. No permanent test holds the draft across a tab still on its way, nor the focus staying on
the pressed tab: both follow from the draft and the tab bar living in the page, outside the chunks (both checked by a
throwaway script on 2026-12-26). Tests: `e2e/settings.lazy-tabs.spec.ts`, `e2e/bundle.lazy.spec.ts`, `__tests__/lazyDialogs.test.ts`.

## Allocazione — the conversion to exposure, the rename, two refusals (2026-12-07)

- **«Converti in esposizione»** (`lib/utils/targetsExposure.ts` `readTargetsAsExposure`,
  `components/settings/allocation/TargetsExposureNote.tsx` — a lazy chunk —, the sentences in `lib/utils/targetsExposureNarrative.ts`, which only the note imports: in
  `settingsNarrative.ts` they rode on the page's first load). The
  targets are EXPOSURE (owner, 2026-12-03); a plan typed as MONEY — classes summing 100 but for a fixed cash — whose
  pinned, HELD instrument carries a mix or a leverage reads wrong on Allocazione. The note appears on SAVED targets of that
  shape, says the leverage the plan implies and rewrites the FORM (classes and sub-targets, a new sub-row for a leg that
  lands in another class, named by the leg's sub-category); it never saves — «Salva» does. Built on the Consulente's own
  `computeProposalExposure` / `buildAppliedTargets`. Hidden while the formula is on or the tab is dirty.
  **Two plans it refuses to convert**, with a sentence in place of the button (`TargetsExposureReading.obstacle`,
  `describeTargetsExposureObstacle`; review of 2026-12-07; the first is `findAppliedTargetsObstacle` of
  `proposalExposure.ts`, the rule the Consulente's «Applica» reads too): `unnamed-leg` — a recorded leg with NO sub-category lands in
  a class the targets divide, and the conversion would name a sleeve after the fund's own that no instrument carries (0 €
  held, «compra» for ever, money sent to it by «Versa»): the cure is in Patrimonio, name the leg (the Consulente's
  «Applica» names it itself, since the same day; this note rewrites a FORM and writes no asset, so it keeps refusing); `below-100` — a leg in a
  cash held as a fixed amount has no percentage to land on, the classes would sum under 100 and «Salva» would refuse them.
- **A renamed sub-category reaches the instruments at «Salva»** (owner, 2026-12-07): `SubTargetDraft.savedName` (set at
  read and at `saved`, outside the dirty check) tells a rename from a new row; `lib/utils/subCategoryRename.ts` finds
  them, plans the writes and writes the sentence (pure, tested); `lib/services/subCategoryRenameService.ts` rewrites
  `subCategory` and `composition[].subCategory` of the owner's instruments in one batch and marks the page summaries
  stale. The page fetches the service when a save carries a rename (`loadSubCategoryService`, a module-scope loader as
  in `ConsulenteReport`): a chunk that fails to load is the rename failing. The toast says how many: «"World" ora è "Globale" anche su 3 strumenti.». A failure leaves the targets saved and
  says so. Nothing was added to `setSettings`: signup writes as before. The batch itself is
  `applyAssetSubCategoryPatches(ownerId, plan, reason)` — the server's copy of the assets, the patches a pure `plan`
  returns, one batch, the page summaries marked stale — which the Consulente's «Applica» uses to name a held fund's leg
  (doc/guide/consulente-strumenti.md); `applySubCategoryRenames` is that function with the rename's own plan.
- **Two refusals** (`allocationTargetValidation.ts`, the sentences in `describeTargetProblem`): a negative figure
  (`negative-target`, before the total), and one ticker or ISIN on two rows (`instrument-duplicate`: the second row, the
  first named, the field revealed).

## Composizione mobile

No composition, by design: a configuration page has no verdict and no question to answer first (DESIGN.md → The Declaration-Tile Rule), and every tile is a form the reader came to edit — a closed row would hide the control they came for. Below `desktop:` each tab keeps its grid in one column, two from `tablet:`; no strip, no closed row, no `mobile-sections:` key. `mobile:census` measures it as `target: false` (`perf/mobile-budget.json`), its screens a ceiling and not a goal.

## Per-page blind spots

- **A tab opened in the first instant shows the page's skeleton, and its tiles may move when the code lands**: the
  skeleton (5 + 7, then one full block) is the shape of no tab: on a desktop Spese stacks three tiles in the left
  column and closes with two full ones, Preferenze opens 6 + 6, Dividendi and Condivisione 7 + 5, Aspetto 4 + 8 (two tiles stacked on the left since the tile «App»).
- **On a first visit a deep link's code starts after the settings are read**: the panel shows the skeleton until it lands.
- **After a deploy, a page left open asks for chunks that no longer exist**: a press retries the same address; only a
  reload picks up the new build (as every `lazyComponent`).
- **«Converti in esposizione» cannot tell a converted plan when its fund has no leverage** (2026-12-07): the note reads
  «money» from the classes summing 100. A 60/40 fund with leverage 1 moves weight between classes and leaves the total at
  100, so after a conversion and a save the note is still there, and a second press converts again. With a leveraged fund
  the total goes above 100 and the note goes.
- **A rename is told by `savedName`, so a row deleted and typed again under another name is a NEW row**: nothing is
  propagated, and the instruments under the old name read as rows without a target on Allocazione until they are renamed too.

- **Impostazioni**: `e2e/settings{,.mobile}.spec.ts` since 2026-09-22 — their tests do not WRITE (they edit and «Annulla», or press «Salva» on a tree the validation refuses, and compare the settings document's `updateTime`; «Installa l'app» writes nothing), except «Email periodiche» in `settings.spec.ts` (2026-11-28), which saves «Annuale», reads the field on the emulator and puts the whole document back in a `finally`, and «Ticker o ISIN» (2026-12-02), which does the same with a code and holds the group open after «Salva» and a reload (2026-12-19), and the switch of account (2026-12-19), which plants a second account and removes it; `settings.roles.spec.ts` and `settings.draft.spec.ts` (2026-10-08) DO write, and restore the whole document in `afterAll`; the dialogs opened from here take the 2026-08-31 modal vocabulary; «Parametri del piano» and «Assistente» are READ-ONLY and list only the fields already saved — the assistant's mirror loses on read, so a never-synced preference makes the tile say where the truth lives instead of printing a default; the colour theme and the light/dark mode save themselves, outside the page's Salva, and mark no tab; the Costi tile shows the rate and the checking subcategory only with the duty on; the category count ignores types outside the four listed (transfers); the Allocazione panel's CONTENT unmounts on another tab (Radix keeps only the panel `div`), which is why an Auto-calcolo field is not in the DOM while Preferenze is open; the page never says WHOSE settings «Salva» writes when a co-owner is viewing another account (the readings no longer say «Hai …», but the header does not name the account); the tab pill measured 38×32 on touch until 2026-10-10, when `PageTabBar` grew to 44×44 (doc/guide/shell.md § Navigation; the switches got their 44×44 target on 2026-10-08). **Since 2026-10-08 a reload paints the form from the persisted document at once** (the skeleton was the page's until then, ~244 ms on the mirror, and its cells `[5], [7], [12×8]` did not match the tab's tiles): the header's line dates the settings document too while the fresh read is in flight, and that read RE-SEEDS the draft only while no tab is dirty — so an edit typed before the fresh document lands is kept, and a co-owner's change made meanwhile shows at «Annulla», and is overwritten by «Salva». The page skeleton remains for an account never read on this device; a tab other than Allocazione draws it inside its panel until its code lands. A view's own component stays mounted while its tab is inactive (only the panel's children unmount), so a `useState` at a view's ROOT would survive a tab change — which is why the rule says a view holds no FORM state at all, not «no state that would be lost»: `e2e/settings.draft.spec.ts` plants its falsification inside the panel. The dev-only snapshot tools (`NEXT_PUBLIC_ENABLE_TEST_SNAPSHOTS`) sit at the end of Preferenze as a full-width grid cell, inside the tab's panel.
- **«Sincronizza» (Dividendi) skips a bond's rateo** (2026-12-01): its Cashflow row is written with its trade, or
  not at all when no dividend category was named then.
- **«App» says «installata» for this document only**: after a reload, in the browser's tab, the flag is gone and the tile
  offers the install again (or names the menu). An install accepted that then fails (no network, no room) keeps
  «L'app è installata» until a reload; an uninstall with the tab open may too. An app window in full screen (F11) was
  not tried: the standalone query may answer no.
- **While the browser's install dialog is open the tile behind it already names the menu**: the button leaves at the
  press (one offer answers one `prompt()`), and what follows is known only at the answer. A screen reader hears that line at the press (the cell is `aria-live`), and after a refusal hears nothing new.
- **The recipients are shared by the three emails** (2026-11-29): one list for «Mensile», «Annuale» and «Revisione
  delle spese»; there is no per-recipient switch, so a co-owner who should receive the monthly summary but not the
  review cannot be told apart.
