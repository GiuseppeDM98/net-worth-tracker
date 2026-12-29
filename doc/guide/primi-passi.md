# Primi passi — the path and the tile

> **When to open this guide** — whoever touches `app/dashboard/primi-passi/*`, `components/primi-passi/*`,
> `lib/utils/primiPassiNarrative.ts`, `lib/hooks/useEnsureAssetLedger.ts`, the `primary.ref` of
> `components/ui/path-card.tsx`, or the Panoramica's tile (`components/dashboard/overview/PrimiPassiTile.tsx`,
> `lib/hooks/{usePrimiPassiTile,useUserPreferences}.ts`). Born on 2026-12-15; the tile the same day. The rule of the three steps (which is done, which is next)
> is not here: it is `lib/utils/primiPassi.ts › resolvePrimiPassi`, on the overview payload's five flags
> (doc/guide/panoramica.md § The materialized summary). In `AGENTS.md` the stub; here the whole rule.

*The question it answers: «cosa mi manca per cominciare?»* A new account needs three things before the
Panoramica can tell its month: an instrument, a Cashflow row, a snapshot. Each is written by a dialog that
already exists on its own page; the path walks the three in order, one screen each, and every screen opens that
dialog. The path writes nothing by itself and remembers nothing: which steps are done comes from the payload,
read again when a dialog closes. The Panoramica's tile «Primi passi» says what is missing and opens the path
(§ La tile).

## Files

- **Page**: `app/dashboard/primi-passi/page.tsx` (thin, static, no `searchParams`), `components/primi-passi/PrimiPassiClient.tsx`
  (the reads — overview, assets, settings —, the ledger hook, the demo gate, the failed read, `now` read once),
  `PrimiPassiWizard.tsx` (the screen, the card, the doors, the done card; the three dialogs lazy). Reached from
  the Panoramica's tile (§ La tile) and by its URL: not in `lib/constants/navigation.ts`, not in `perf/routes.json`;
  its ceiling in `perf/budget.json`.
  The header carries the Panoramica's emblem and «Torna alla Panoramica» (doc/guide/temi.md § Il costume).
- **Pure**: `lib/utils/primiPassiNarrative.ts` — every sentence of the path (title, questions, doors, help lines,
  status lines, the done card), `SNAPSHOT_CRON_UTC_HOUR` and `usesStartingTargets`; and the tile's («Nascondi»,
  `describePrimiPassiReading`, `describePrimiPassiAction`). The eyebrow, the toast and `describePrimiPassiAside` live in
  `lib/utils/primiPassiRow.ts` (the first and the last re-exported from here): the Panoramica's static code and `overviewSummary.ts` read
  them, and importing this module there carried every sentence of the path into the initial JS of the Panoramica
  and of the Assistente (+1,5 and +1,2 KB gz; doc/guide/velocita.md § Registro dei tetti alzati).
- **The tile**: `components/dashboard/overview/PrimiPassiTile.tsx` (a `lazyComponent` of the Panoramica),
  `lib/hooks/usePrimiPassiTile.ts` (the owner's flags, the viewer's choice, `show` and `firstRun`),
  `lib/hooks/useUserPreferences.ts` (`useUserPreferences`, `useHidePrimiPassi`; the key
  `queryKeys.userPreferences.byUser`, persisted: doc/guide/cache-persistita.md); the row's id
  `OVERVIEW_SECTION_IDS.primiPassi` (`panoramica-primi-passi`) in `lib/utils/overviewSummary.ts`.
- **Hook**: `lib/hooks/useEnsureAssetLedger.ts` — reads the trade ledger's meta and creates it once when it is
  missing (`migrateAssetLedger`); `settling` while it is being created. Patrimonio calls it with `canMigrate =
  !isDemo`, the path with `undefined` as owner in demo.
- **Shared**: `PathCard`/`PathDoneCard` (`components/ui/path-card.tsx`), whose `primary` takes an optional `ref`
  (the door every dialog hands the focus back to).
- **Suites to run after a change here**: **the header's way out** `e2e/paths.back.{mobile,tablet}.spec.ts` ·
  `primiPassiNarrative`, `primiPassiWizard`, `primiPassiClient`,
  `useEnsureAssetLedger`, `primiPassi`, `vercelConfig` (the cron's hour), `themeCostume`, `reactCompilerCoverage` ·
  **the tile** `primiPassiTile`, `usePrimiPassiTile`, `useUserPreferences`, `overviewSummary`, `persistCache` ·
  **Browser** `e2e/primi-passi.spec.ts` (a throwaway account walks the three steps to the done card) and
  `e2e/primi-passi.mobile.spec.ts` (390, the flags patched on the wire), plus `e2e/assets*.spec.ts` after a change to
  the hook; for the tile `e2e/overview.{,mobile.,tablet.}spec.ts` (the «Primi passi» blocks) and the second block of
  `e2e/primi-passi.spec.ts` (tile → path → «Nascondi» → reload).

## The path

- **Which screen.** `chosen ?? passi.next`: with nothing chosen the path stands on the first step not done, or on
  the done card. «Indietro» goes to the previous step (disabled on the first); «Avanti» (the primary of a step
  done) and the ghost «Più tardi» (only while the step is open) go to the next step in order, and after the last
  back to the first one still open; «Ricomincia» clears the choice.
- **The doors** (one primary per card: the door while the step is open, «Avanti» once it is done):
  - *Lo strumento* — «Aggiungi il primo strumento» opens `AssetDialog` in create mode; a ledger type created
    there opens the trade form by itself (`onRegisterTrade`). With an instrument «Creato, non ancora comprato»
    (`createdEmpty`, quantity 0, not a loan — the most recent) the door reads «Registra il primo acquisto» and
    opens `TransactionDialog` on it, or `AssetDialog` in edit mode for a type with no ledger.
  - *La voce* — «Aggiungi la prima voce» opens `ExpenseDialog` in create mode; the category can be created inside
    it (the form does not select it by itself: it is chosen from the list).
  - *Lo snapshot* — «Salva lo snapshot» saves it with one press (and the Hall of Fame, as the Panoramica does).
    Disabled until the instrument step is done, the card saying «Prima serve il primo strumento.».
- **A door pins its screen**: once the refreshed payload marks the step done, the same screen reads «Fatto.» with
  «Avanti». The snapshot's success clears the choice, so the done card follows.
- **The refresh on close**: every dialog's close, and the snapshot, invalidate `assets.all`, `expenses.all`,
  `expenses.categories` and `dashboard.overview` of the owner. `AssetDialog`'s classic create invalidates nothing
  by itself: the host owes it.
- **The ledger wait**: until the meta exists the instrument's door is disabled and the card says «Preparo il
  registro delle operazioni…» — a ledger instrument created before the meta would skip the ledger (the classic
  create). The wait ends on the meta, on a failed read or on a failed migration (the door then opens anyway).
- **The snapshot line's clock**: the cron runs at 18:00 UTC and Vercel fires it anywhere inside that hour, so the
  help line says «stasera» while 19:00 UTC of the same Italian day is ahead, else «domani sera»
  (`describeSnapshotWait`, `now` read once by the page). `__tests__/vercelConfig.test.ts` holds the constant to
  `vercel.json`.
- **The done card**: «I primi passi sono fatti.», «Vai alla Panoramica» and «Apri Allocazione»; the line on the
  60/40 start only while every class's target is still the starting one (`usesStartingTargets` against
  `getDefaultTargets()`).
- **The demo** gets an `EmptyState` and no door; a failed read, or a payload without the five flags, an
  `ErrorNotice` with «Nulla è stato scritto.» and «Riprova».

## La tile

The Panoramica's tile «Primi passi»: the three steps (each «Fatto» or what it lacks), what is missing in words
(«Manca …» / «Mancano … e …», `describePrimiPassiReading`), one action that opens the path — «Comincia», «Continua»
once a step is done — and «Nascondi». No count anywhere: the aside and the reading are words.

- **When it shows** — `shouldShowPrimiPassi` (`lib/utils/primiPassi.ts`) through `usePrimiPassiTile`; four endings:
  every step done; three monthly snapshots or more (`PRIMI_PASSI_AUTO_END_SNAPSHOTS`, an older account with fewer
  and a step open sees it like a new one); «Nascondi»; the demo, which never sees it. Never while the flags or the
  viewer's choice are unknown. The preferences read is ENABLED only while the tile could show: an account past its
  first steps makes no extra Firestore read.
- **Below `desktop:`** it is the FIRST row of the index, closed, its aside «Prossimo: …» (`describePrimiPassiAside`:
  «il primo strumento», «il primo acquisto» with instruments created and none bought, «la prima voce», «il primo
  snapshot»), no answer in the landscape index (`describeOverviewClosedAnswers` → `null`: the aside is the answer).
  **While no step is «Fatto»** (`firstRun`; an instrument created and never bought, or a first row deleted again,
  still counts as none) the page is the first-run screen: the verdict with no strip and no «Il perché», THE tile,
  «Primi passi» OPEN on a wide cell — no «Il resto della pagina», no other row (DESIGN.md → The First-Screen Rule).
- **At 1440** a seven-column cell on the first grid row beside THE tile, which spans three rows while the tile
  shows; the rest of the grid one row lower (the grid is sparse: a full-width row after THE tile would leave seven
  empty columns beside it). The steps sit in three columns there, one under the other below.
- **«Nascondi»** writes `primiPassiHidden: true` on the VIEWER's `userPreferences/{user.uid}` (merge: `colorTheme`
  stays), never the owner's: the steps are the owner's, the choice the viewer's, and it holds on every account that
  viewer sees and on every device. The tile leaves at once (`setQueryData` on success), the focus lands on the
  verdict (`OVERVIEW_VERDICT_ID`); a failed write is the toast «Errore nel nascondere i primi passi» and the tile
  stays. There is no way to show it again: the path stays reachable by its URL.

## Composizione mobile

No composition, by design: like Compravendita and the plan of accumulation the content is a path — one column at
720px, one card per screen, 44px buttons below `desktop:`; no strip, no closed rows. Not among `mobile:census`'s
surfaces (the route is not in `navigation.ts`); `e2e/primi-passi.mobile.spec.ts` holds the width at 390.

## Stati vuoti (2026-12)

Which surface carries which action when the thing is missing: the three screens here OPEN the dialog that writes the step (the path owns the writing); the Panoramica's tile points at the path; Tracciamento's empty period draws «Aggiungi una voce» (the same form, the event of the page); Rendimenti and Hall of Fame without snapshots link to Storico, Allocazione without assets to Patrimonio — pages that only READ link, they never write (DESIGN → The Absence-Has-Three-Names Rule; doc/guide/stati.md). `e2e/primi-passi.spec.ts` walks the three links.

## Per-page blind spots

- **A co-owner walks the owner's steps**: the path reads and writes the active account (`useActiveAccount`), as
  every page does; what a co-owner adds is the owner's.
- **Closing the trade form without saving leaves «Creato, non ancora comprato»**: the instrument exists at zero;
  the door then reads «Registra il primo acquisto» and opens the trade form on it.
- **Every instrument at zero, none «mai comprato»** (sold out, a property whose purchase is dated ahead): the
  payload says created-not-bought, no asset fits the definition, and screen 1 offers creation.
- **The route has no phone composition**: by design (§ Composizione mobile).
- **The path writes nothing by itself**: every write is the dialog's (or the snapshot route's); the path only
  reads the payload again.
- **A restored copy of the preferences can show the tile for one read** on a device where it was hidden elsewhere:
  the persisted copy arrives first, the read that follows removes it.
- **Hidden is for good**: nothing in the app shows the tile again (`primiPassiHidden` is only ever written true).
- **A co-owner's choice is their own** and holds on every account they see, their own included: hiding the
  owner's steps hides theirs too.
- **The tile's cell is empty for one round trip**: its chunk is lazy (`lazyComponent`, `fallback={null}`).
- **A failed read of the preferences shows no tile**: the choice is unknown, and an unknown choice never shows it.
- **An account that follows its net worth alone loses the tile at the third snapshot**, with the Cashflow step
  still open.
- **Deleting the last expense of a young account brings the step back**: the flags are read again, the tile with them.
- **`useUserPreferences` loads its service through a module-level `import()`**: the React Compiler cannot lower an
  `import()` written inside a hook (`reactCompilerCoverage` reads «Handle Import expressions»).
- **The test snapshot generator (Impostazioni, dev only) refreshes nothing**: the path learns of those snapshots at
  the next read of the payload.
