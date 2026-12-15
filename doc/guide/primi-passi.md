# Primi passi — the path

> **When to open this guide** — whoever touches `app/dashboard/primi-passi/*`, `components/primi-passi/*`,
> `lib/utils/primiPassiNarrative.ts`, `lib/hooks/useEnsureAssetLedger.ts`, or the `primary.ref` of
> `components/ui/path-card.tsx`. Born on 2026-12-15. The rule of the three steps (which is done, which is next)
> is not here: it is `lib/utils/primiPassi.ts › resolvePrimiPassi`, on the overview payload's five flags
> (doc/guide/panoramica.md § The materialized summary). In `AGENTS.md` the stub; here the whole rule.

*The question it answers: «cosa mi manca per cominciare?»* A new account needs three things before the
Panoramica can tell its month: an instrument, a Cashflow row, a snapshot. Each is written by a dialog that
already exists on its own page; the path walks the three in order, one screen each, and every screen opens that
dialog. The path writes nothing by itself and remembers nothing: which steps are done comes from the payload,
read again when a dialog closes.

## Files

- **Page**: `app/dashboard/primi-passi/page.tsx` (thin, static, no `searchParams`), `components/primi-passi/PrimiPassiClient.tsx`
  (the reads — overview, assets, settings —, the ledger hook, the demo gate, the failed read, `now` read once),
  `PrimiPassiWizard.tsx` (the screen, the card, the doors, the done card; the three dialogs lazy). Reached from
  nowhere yet: not in `lib/constants/navigation.ts`, not in `perf/routes.json`; its ceiling in `perf/budget.json`.
  The header carries the Panoramica's emblem and «Torna alla Panoramica» (doc/guide/temi.md § Il costume).
- **Pure**: `lib/utils/primiPassiNarrative.ts` — every sentence of the path (title, questions, doors, help lines,
  status lines, the done card), `SNAPSHOT_CRON_UTC_HOUR` and `usesStartingTargets`.
- **Hook**: `lib/hooks/useEnsureAssetLedger.ts` — reads the trade ledger's meta and creates it once when it is
  missing (`migrateAssetLedger`); `settling` while it is being created. Patrimonio calls it with `canMigrate =
  !isDemo`, the path with `undefined` as owner in demo.
- **Shared**: `PathCard`/`PathDoneCard` (`components/ui/path-card.tsx`), whose `primary` takes an optional `ref`
  (the door every dialog hands the focus back to).
- **Suites to run after a change here**: `primiPassiNarrative`, `primiPassiWizard`, `primiPassiClient`,
  `useEnsureAssetLedger`, `primiPassi`, `vercelConfig` (the cron's hour), `themeCostume`, `reactCompilerCoverage` ·
  **Browser** `e2e/primi-passi.spec.ts` (a throwaway account walks the three steps to the done card) and
  `e2e/primi-passi.mobile.spec.ts` (390, the flags patched on the wire), plus `e2e/assets*.spec.ts` after a change to
  the hook.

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

## Composizione mobile

No composition, by design: like Compravendita and the plan of accumulation the content is a path — one column at
720px, one card per screen, 44px buttons below `desktop:`; no strip, no closed rows. Not among `mobile:census`'s
surfaces (the route is not in `navigation.ts`); `e2e/primi-passi.mobile.spec.ts` holds the width at 390.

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
- **The test snapshot generator (Impostazioni, dev only) refreshes nothing**: the path learns of those snapshots at
  the next read of the payload.
