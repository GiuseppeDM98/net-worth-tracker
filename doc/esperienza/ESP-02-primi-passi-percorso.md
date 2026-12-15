# ESP-02 — «Primi passi», the path: one question per screen, each opening the dialog that already writes the answer

> Series `doc/esperienza/` (index: [README.md](README.md)). Depends on: ESP-01 (contract C1: `flags.assetDocCount`,
> `instrumentDocCount`, `instrumentHeldCount`, `snapshotCount`, `hasExpenses`; contract C2: `lib/utils/primiPassi.ts › resolvePrimiPassi`). Feeds ESP-03 (the
> tile's action opens this route) through contract C3 (`lib/utils/primiPassiNarrative.ts`). Written on 2026-12-05;
> every `file:line` is cited @ a17ae44d (a line number is a hint, the function's name is the anchor). Owner's
> point 1; decisions 5, 6, 11, 12, 14.

## 1. The problem today (evidence on the code)

- **A new account has nowhere to be walked through its first data.** The three things it needs are written by
  three dialogs on three pages: `AssetDialog` (`components/assets/AssetDialog.tsx`, hosted by
  `app/dashboard/assets/page.tsx`, 1012 — and, for their own flows, by `PianoWizard.tsx`, 297,
  `PortafoglioModelloTile.tsx`, 340, and `TradeProposalCard.tsx`, 515), `ExpenseDialog` (`components/expenses/ExpenseDialog.tsx`, hosted by
  Cashflow) and the snapshot button of the Panoramica (`app/dashboard/page.tsx › createSnapshot`, 343–361), which is
  disabled at `assetCount === 0` (369–373).
- **The guided paths that exist are the model.** `components/ui/path-card.tsx › PathCard` (29–44: `step`,
  `question`, `help`, `children`, `back`, `restart`, `status`, `primary`) and `PathDoneCard` (98–113) carry
  Compravendita and the plan of accumulation; both are thin static pages
  (`app/dashboard/assets/compravendita/page.tsx`, `app/dashboard/allocation/piano/page.tsx`) with a ceiling in
  `perf/budget.json`, outside `lib/constants/navigation.ts`, and both refuse the demo with an `EmptyState`
  (`CompravenditaClient.tsx`, 90–94).
- **The trade ledger's meta is born on the first visit to Patrimonio.** `app/dashboard/assets/page.tsx` (252–270)
  fires `migrateAssetLedger(ownerId)` once when `useAssetLedgerMeta` answers `null`. A ledger instrument created
  from anywhere else before that visit takes `AssetDialog`'s classic create (quantity and average cost typed in the
  form, no trade row: `AssetDialog.tsx › ledgerCreateFlow`, 1586–1589, 1683–1685).
- **A purchase needs a second dialog.** After a ledger create `AssetDialog` shows «Strumento creato: ora registra
  il primo acquisto.» and calls `onRegisterTrade` (1679–1681, 1701), «only wired where a TransactionDialog host
  exists» (prop comment, 516–520).
- **`AssetDialog`'s classic create invalidates nothing on the client** (1683–1686): the host owes the refresh.
- **The cron's hour is 18:00 UTC** (`vercel.json`, `0 18 * * *`): Vercel fires a daily cron anywhere inside
  its hour (`__tests__/vercelConfig.test.ts`, 54–55), so «stasera» is true before 20:00 CET / 21:00 CEST and
  false after.

## 2. Goal and acceptance criteria

A route `/dashboard/primi-passi` walks the three steps of contract C2, one screen each; every screen opens the
existing dialog of its step and writes nothing by itself; the last card says the steps are done.

1. The route is prerendered, reads no `searchParams`, is in neither `lib/constants/navigation.ts` nor
   `perf/routes.json`, and has its ceiling in `perf/budget.json`. Proof: `npm run perf:budget` green with the new
   entry; `__tests__/perfRoutes.test.ts` green unchanged.
2. It opens on the first step not done (`resolvePrimiPassi(...).next`); with every step done it shows the done
   card. Proof: D1, D6.
3. Screen 1 opens `AssetDialog` in create mode; once a ledger instrument is created the trade form opens; with an
   instrument created and never bought the primary reads «Registra il primo acquisto» and opens `TransactionDialog`
   on it (decision 11). Proof: D2, D3, P1.
4. Until the ledger meta exists the door of screen 1 waits («Preparo il registro delle operazioni…»); the wait ends
   on the meta or on a failed migration. Proof: H1, D4.
5. Screen 2 opens `ExpenseDialog` in create mode. Proof: P1.
6. Screen 3 saves the snapshot with one press; while the instrument step is not done its primary is disabled and
   the card says «Prima serve il primo strumento.» (decision 12); its help line says «stasera» or «domani sera» by
   the Italian clock against the 18:00 UTC run. Proof: U1, D5, P1.
7. Every dialog's close refreshes `assets.all`, `expenses.all`, `expenses.categories` and `dashboard.overview` of
   the owner. Proof: D7.
8. The done card carries the 60/40 sentence only while the targets are the starting ones (decision 14). Proof:
   U2, D6.
9. The demo gets an `EmptyState` and no door; a failed or unknown read gets an `ErrorNotice` with «Nulla è stato
   scritto.». Proof: D8.
10. No horizontal scroll at 390 on any screen. Proof: P2.
11. Patrimonio behaves as before with the migration effect moved into the hook. Proof: H1, the existing
    `e2e/assets*.spec.ts` green.

## 3. Decisions

**The owner's (index § 3):** 5 (doors on the existing dialogs: no draft, no executor) · 6 (three steps, the
allocation is not one) · 11 («Creato, non ancora comprato») · 12 (the snapshot waits for the instrument) · 14 (the
60/40 start is said only on the path's last card, with «Apri Allocazione»).

**Adopted here, reversible (index § 4):**

- (a) `PathCard` unchanged but for an optional `primary.ref` (§ 4.3): «Ricomincia» stays and returns to the first
  step not done.
- (b) One primary per card: the door while the step is open, «Avanti» once it is done. A ghost «Più tardi» moves to
  the next open step without doing the current one.
- (c) The snapshot screen has no choice list: one primary «Salva lo snapshot» and the time-aware help line.
- (d) No Registra, no Assistente inside the path.
- (e) The 60/40 sentence shows only when the stored targets equal `getDefaultTargets()` at class level; otherwise
  the card keeps the link alone.
- (f) The ledger's migration effect moves to `lib/hooks/useEnsureAssetLedger.ts`, shared with Patrimonio.
- (g) The emblem is the Panoramica's (`emblem="panoramica"`), as Compravendita takes Patrimonio's.
- (h) Copy written here (§ 4.2); the owner reads it in the guided tour.

**Overturned:** none.

## 4. Solution

### 4.1 The hook — `lib/hooks/useEnsureAssetLedger.ts` (new, written here)

```ts
'use client';

import { useEffect, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { queryKeys } from '@/lib/query/queryKeys';
import { useAssetLedgerMeta } from '@/lib/hooks/useAssetLedgerMeta';
import { migrateAssetLedger } from '@/lib/services/assetTransactionService';

/**
 * The trade ledger's meta document, created the first time a host that records instruments meets an
 * owner without one (the idempotent one-shot migration). Until 2026-12 the effect lived in Patrimonio
 * alone, so an instrument created from another page before the first visit there took the classic
 * create and never had an opening trade.
 *
 * `settling` is true from the first read until the meta exists or the migration has failed: a host
 * that must not create a ledger instrument without a meta waits on it. On a failure the host degrades
 * as Patrimonio always has — no ledger, the classic create.
 */
export function useEnsureAssetLedger(ownerId: string | undefined) {
  const queryClient = useQueryClient();
  const metaQuery = useAssetLedgerMeta(ownerId);
  const { data: ledgerMeta, isLoading, isError } = metaQuery;
  // Keyed by owner, so switching account re-arms it.
  const attemptedRef = useRef<string | null>(null);
  const [failedFor, setFailedFor] = useState<string | null>(null);

  useEffect(() => {
    if (!ownerId || isLoading) return;
    if (ledgerMeta !== null) return;
    if (attemptedRef.current === ownerId) return;
    attemptedRef.current = ownerId;

    migrateAssetLedger(ownerId)
      .then(() => {
        queryClient.invalidateQueries({ queryKey: queryKeys.assetTransactions.meta(ownerId) });
        queryClient.invalidateQueries({ queryKey: queryKeys.assets.all(ownerId) });
      })
      .catch((error) => {
        console.error('[useEnsureAssetLedger] Ledger migration failed:', error);
        setFailedFor(ownerId);
      });
  }, [ownerId, isLoading, ledgerMeta, queryClient]);

  const migrationFailed = failedFor !== null && failedFor === ownerId;
  const settling = !!ownerId && !isError && !migrationFailed && !ledgerMeta;
  return { ledgerMeta, isLoading, isError, settling };
}
```

`app/dashboard/assets/page.tsx` replaces lines 252–270 with
`const { data… }` → `const { ledgerMeta, isLoading: isLedgerMetaLoading, isError: ledgerMetaError } = useEnsureAssetLedger(ownerId);`
and keeps `ledgerReady`, the average-cost backfill effect (281–295) and `movimentiFailed` as they are. Behaviour on
that page is byte-identical (the effect was never gated on the demo and still is not).

### 4.2 The words — `lib/utils/primiPassiNarrative.ts` (new, written here; contract C3)

```ts
import { getItalyDateIso } from '@/lib/utils/dateHelpers';
import type { PrimoPassoId, PrimoPassoState } from '@/lib/utils/primiPassi';
import type { AssetAllocationTarget } from '@/types/assets';

/** The path's route; the tile's action and the done card's links read it from here. */
export const PRIMI_PASSI_ROUTE = '/dashboard/primi-passi';

export const PRIMI_PASSI_TITLE = 'Primi passi';
export const PRIMI_PASSI_DESCRIPTION = 'Tre cose per cominciare: uno strumento, una voce, uno snapshot.';
export const PRIMI_PASSI_DEMO = 'I primi passi non servono nell\'account demo: qui i dati ci sono già.';

/** The step's name as a row of the tile and of the path. */
export const PRIMO_PASSO_LABEL: Record<PrimoPassoId, string> = {
  strumento: 'Il primo strumento',
  voce: 'La prima voce del Cashflow',
  snapshot: 'Il primo snapshot',
};

/** «Passo 1 di 3 · lo strumento»: PathCard's theme, lower case as the other paths'. */
export const PRIMO_PASSO_THEME: Record<PrimoPassoId, string> = {
  strumento: 'lo strumento',
  voce: 'la voce',
  snapshot: 'lo snapshot',
};

export const PRIMO_PASSO_STATE_LABEL: Record<PrimoPassoState, string> = {
  done: 'Fatto',
  todo: 'Da fare',
  'created-not-bought': 'Creato, non ancora comprato',
  'after-instrument': 'Dopo il primo strumento',
};

export const PRIMO_PASSO_QUESTION: Record<PrimoPassoId, string> = {
  strumento: 'Cosa possiedi oggi?',
  voce: 'Qual è l\'ultima spesa o entrata che ricordi?',
  snapshot: 'Vuoi fotografare il patrimonio adesso?',
};

/** The door's label while the step is open. */
export function describePrimoPassoDoor(id: PrimoPassoId, state: PrimoPassoState): string {
  if (id === 'strumento') return state === 'created-not-bought' ? 'Registra il primo acquisto' : 'Aggiungi il primo strumento';
  if (id === 'voce') return 'Aggiungi la prima voce';
  return 'Salva lo snapshot';
}

/** The hour of `/api/cron/monthly-snapshot` in `vercel.json` (`0 18 * * *`), pinned by a test. */
export const SNAPSHOT_CRON_UTC_HOUR = 18;

/**
 * «stasera» while the next nightly run falls on today's Italian date, «domani sera» once it has passed.
 * The run may fall anywhere inside its hour, so «stasera» holds until the hour is OVER: 19:00 UTC is 20:00
 * in winter and 21:00 in summer, and after midnight in Italy the UTC day is still yesterday's — so the
 * run's Italian DATE is compared, never the UTC hour alone.
 */
export function describeSnapshotWait(now: Date): string {
  const next = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), SNAPSHOT_CRON_UTC_HOUR + 1));
  if (now.getTime() >= next.getTime()) next.setUTCDate(next.getUTCDate() + 1);
  const when = getItalyDateIso(next) === getItalyDateIso(now) ? 'stasera' : 'domani sera';
  return `Se non lo fai tu, ne viene salvato uno da solo ${when}.`;
}

export function describePrimoPassoHelp(id: PrimoPassoId, state: PrimoPassoState, now: Date, emptyAssetName: string | null): string {
  if (state === 'done') return 'Fatto.';
  if (id === 'strumento') {
    return state === 'created-not-bought' && emptyAssetName
      ? `${emptyAssetName} è creato, non ancora comprato: registra il primo acquisto.`
      : 'Un conto, un investimento, una casa: comincia da uno, gli altri li aggiungi dal Patrimonio.';
  }
  if (id === 'voce') return 'Basta una voce: la categoria la crei mentre la scrivi.';
  return describeSnapshotWait(now);
}

export const PRIMI_PASSI_LEDGER_WAIT = 'Preparo il registro delle operazioni…';
export const PRIMI_PASSI_SNAPSHOT_BLOCKED = 'Prima serve il primo strumento.';
export const PRIMI_PASSI_SNAPSHOT_SAVING = 'Salvo lo snapshot…';
export const PRIMI_PASSI_SNAPSHOT_FAILED = 'Lo snapshot non è stato salvato: riprova.';
export const PRIMI_PASSI_LATER = 'Più tardi';

export const PRIMI_PASSI_DONE_HEADLINE = 'I primi passi sono fatti.';
export const PRIMI_PASSI_DONE_HELP = 'Da qui in poi la Panoramica racconta il mese da sola.';
export const PRIMI_PASSI_STARTING_TARGETS = 'L\'allocazione parte da 60% azioni e 40% obbligazioni finché non la cambi.';

/** The class-level targets are still the ones signup wrote (`getDefaultTargets`): 60 equity, 40 bonds, the rest 0. */
export function usesStartingTargets(targets: AssetAllocationTarget | null | undefined, starting: AssetAllocationTarget): boolean {
  if (!targets) return false;
  const classes = new Set([...Object.keys(starting), ...Object.keys(targets)]);
  for (const assetClass of classes) {
    const stored = targets[assetClass]?.targetPercentage ?? 0;
    const initial = starting[assetClass]?.targetPercentage ?? 0;
    if (stored !== initial) return false;
  }
  return true;
}
```

The caller passes `getDefaultTargets()` (`lib/services/assetAllocationService.ts › getDefaultTargets`) as `starting`: the
narrative module imports no service.

### 4.3 The route — `app/dashboard/primi-passi/page.tsx`, `components/primi-passi/PrimiPassiClient.tsx` (new)

`page.tsx` is the thin static page of the other paths: `export default function PrimiPassiPage() { return
<PrimiPassiClient />; }`, with a docblock naming the question («cosa mi manca per cominciare?») and this guide.

`PrimiPassiClient` (a client component) follows `CompravenditaClient`:

- reads `useAuth`, `useActiveAccount` (`ownerId`), `useDemoMode`, `useDashboardOverview(ownerId)`,
  `useAssets(ownerId)`, `useSettings(ownerId)` and `useEnsureAssetLedger(isDemo ? undefined : ownerId)`; `now` is
  read once with `useState(() => new Date())` (a render never reads the clock);
- header: `<PageHeader emblem="panoramica" label="Panoramica" title={PRIMI_PASSI_TITLE}
  description={PRIMI_PASSI_DESCRIPTION} actions={<Button asChild variant="outline" className="hidden h-8 px-2.5
  text-xs desktop:inline-flex"><Link href="/dashboard">Torna alla Panoramica</Link></Button>} />`;
- states, in this order (a failed read before any empty reading): no user / no owner / `composeReadState([overview,
  assets, settings]).loading` → `TileGridSkeleton` with the one tall cell; demo → `EmptyState
  message={PRIMI_PASSI_DEMO}`; `loadFailed`, or `resolvePrimiPassi(overview.flags) === null` → `ErrorNotice` with
  `describeReadFailure({ consequence: 'I dati dell\'account non sono stati letti: senza di essi non so quali passi
  mancano.', untouched: 'Nulla è stato scritto.', canRetry: true })` refetching the three queries; otherwise
  `<PrimiPassiWizard … />`.

`components/primi-passi/PrimiPassiWizard.tsx` (new) receives `ownerId`, `passi`, `assets`, `targets`, `now`,
`ledgerSettling`:

- **Which screen.** `const [chosen, setChosen] = useState<PrimoPassoId | null>(null)`; the screen is `chosen ??
  passi.next`. When that is `null` (every step done and nothing chosen) the done card renders. «Indietro» sets the
  previous id (disabled on `strumento`); «Avanti» (primary of a done step) and «Più tardi» set the next id in
  order, or clear `chosen` after `snapshot` (the done card when everything is done, otherwise back to
  `passi.next`); «Ricomincia» clears `chosen`. A door pins its screen: `openDoor` calls `setChosen(id)` before
  opening, so once the refreshed payload marks the step done the same screen reads «Fatto.» with «Avanti»; the
  snapshot's success, after `refresh()`, calls `setChosen(null)`, so the done card follows when every step is
  done (otherwise the first step still open).
- **The card.** `<PathCard step={{ index, total: 3, theme: PRIMO_PASSO_THEME[id] }}
  question={PRIMO_PASSO_QUESTION[id]} help={describePrimoPassoHelp(id, state, now, emptyAsset?.name ?? null)}
  back={{ onClick: previous, disabled: id === 'strumento' }}
  restart={{ onConfirm: () => setChosen(null), disabled: chosen === null }} status={…} primary={…}>` with, as children, the ghost button `PRIMI_PASSI_LATER` (class
  `PATH_BUTTON_CLASS`, `variant="ghost"`) only while the step is not done.
- **The primary.** Step done → `{ label: 'Avanti', onClick: next, disabled: false }`. Step open → `{ label:
  describePrimoPassoDoor(id, state), onClick: openDoor, disabled }` where `disabled` is `ledgerSettling` on
  `strumento`, `state === 'after-instrument' || saving` on `snapshot`, false on `voce`.
- **The status** (`PathCard`'s `status`, one at a time): `strumento` while `ledgerSettling` → `{ tone: 'warning',
  text: PRIMI_PASSI_LEDGER_WAIT }`; `snapshot` at `after-instrument` → `{ tone: 'warning', text:
  PRIMI_PASSI_SNAPSHOT_BLOCKED }`; `snapshot` while saving → `{ tone: 'warning', text:
  PRIMI_PASSI_SNAPSHOT_SAVING }`; after a failed save → `{ tone: 'failure', text: PRIMI_PASSI_SNAPSHOT_FAILED }`;
  otherwise `null`.
- **The doors.**
  - `strumento`, state `todo`: `AssetDialog` in create mode (`open`, `onClose`, `onRegisterTrade={setTradeAsset}`,
    `returnFocusTo={primaryRef}`, `onExitComplete`). `components/ui/path-card.tsx`'s `primary` gains an optional
    `ref?: React.Ref<HTMLButtonElement>` passed to its Button (additive: the other paths pass none); the same
    `primaryRef` is the `returnFocusTo` of `TransactionDialog` and of `ExpenseDialog`.
  - `strumento`, state `created-not-bought`: `emptyAsset` is the most recently created asset (`createdAt`
    descending) among the ones with `createdEmpty: true` at quantity 0 that are not a `loan` — the definition of
    «mai comprato»; an instrument sold out, a property whose purchase is dated ahead and a loan born at zero are
    never it. A ledger type (`isLedgerAssetType(emptyAsset.type)`, `types/assetTransactions.ts`,
    21) opens `TransactionDialog` on it (`open`, `onClose`, `asset={emptyAsset}`, no `prefill`); any other type
    opens `AssetDialog` in edit mode on it (`asset={emptyAsset}`). The door's label is the same in both cases.
    When the list holds no such asset (the assets read and the summary disagree for a moment, or every
    instrument at zero was held once), the screen behaves as at `todo`: the label, the help line and the door
    are the ones of creation (`describePrimoPassoDoor` and `describePrimoPassoHelp` receive `'todo'`).
  - a trade asked by `AssetDialog` (`onRegisterTrade`): `TransactionDialog` on that asset.
  - `voce`: `ExpenseDialog` (`open`, `onClose`, no `expense`, no `initialValues`, `returnFocusTo`).
  - `snapshot`: no dialog. `useCreateSnapshot(ownerId).mutateAsync({})`, then `updateHallOfFame(ownerId)` inside
    its own `try` with an empty `catch` (non-critical, as on the Panoramica); `saving` and `failed` are component
    state; no toast (the card's status is the one live node). Under the React Compiler: no optional chain inside
    the `try`, no `finally` — `setSaving(false)` after the `try/catch`.
- **Lazy dialogs.** The three dialogs are module-level `lazyComponent` wrappers
  (`components/ui/lazy-component.tsx`) over their named exports, as `components/allocation/piano/PianoWizard.tsx:69`
  does: `const AssetDialog = lazyComponent(() => import('@/components/assets/AssetDialog').then((m) =>
  m.AssetDialog));` and the same for `TransactionDialog` and `ExpenseDialog`; each is rendered with the wrapper's
  required `fallback={null}`. None of them enters the route's initial JavaScript. `AssetDialog` mounts only while
  open, with the `mounted` + `onExitComplete` pattern of `app/dashboard/assets/page.tsx` (335–341, 549–561);
  `TransactionDialog` and `ExpenseDialog` have no `onExitComplete` prop and are mounted conditionally, as
  Patrimonio mounts its trade form (`{tradeAsset && <TransactionDialog open … />}`, 1036): `{tradeAsset && …}` and
  `{expenseOpen && …}`.
- **The refresh.** ONE `refresh()` called from every dialog's `onClose` and after the snapshot:
  `invalidateQueries` on `queryKeys.assets.all(ownerId)`, `queryKeys.expenses.all(ownerId)`,
  `queryKeys.expenses.categories(ownerId)` and `queryKeys.dashboard.overview(ownerId)`. The steps on screen come
  from the refetched payload; nothing is tracked locally.
- **The done card.** `<PathDoneCard ariaLabel={PRIMI_PASSI_TITLE} headline={PRIMI_PASSI_DONE_HEADLINE} help={[PRIMI_PASSI_DONE_HELP,
  …(usesStartingTargets(targets, getDefaultTargets()) ? [PRIMI_PASSI_STARTING_TARGETS] : [])]}>` with two
  children: `<Button asChild><Link href="/dashboard">Vai alla Panoramica</Link></Button>` and `<Button asChild
  variant="outline"><Link href="/dashboard/allocation">Apri Allocazione</Link></Button>`, both `PATH_BUTTON_CLASS`.

No draft in `localStorage`, no `searchParams`, no rail, no slide, no `VerdictStrip`, no closed rows: a path is not
a composed page.

### 4.4 The budget and the emblem

- `perf/budget.json`: a new entry `/dashboard/primi-passi` with `initialJsGzKB` set to the value `npm run
  perf:budget` measures on this commit, rounded up to the next integer as the file's other entries are; expected
  within 2 KB gz of `/dashboard/assets/compravendita` (602 on 2026-12-05), since the dialogs are lazy. A measure
  above 610 means a dialog entered the initial chunk: fix the import, do not raise the entry.
- `__tests__/themeCostume.test.ts` (486–511): `components/primi-passi/PrimiPassiClient.tsx` added to the hand list
  of page headers that name their emblem.
- `__tests__/vercelConfig.test.ts`: one assertion that the schedule of `/api/cron/monthly-snapshot` is
  `` `0 ${SNAPSHOT_CRON_UTC_HOUR} * * *` ``.

## 5. Constraints and traps

- **The Path-Scene Rule** (DESIGN.md): a path outside the Consulente is `PathCard` — 720px, «Passo n di N · tema»
  as its only eyebrow, no rail, no slide. Here it means the three screens are three `PathCard`s and nothing else.
- **AGENTS.md «A guided path renders PathCard»** (129–134): the 720px card, «Passo n di N · tema», one primary
  button, «Ricomincia» armed. The practice of the existing paths, not written in AGENTS.md
  (`components/ui/path-card.tsx`, 25, 98; `CompravenditaWizard`): `PathDoneCard` for the end, `PATH_BUTTON_CLASS`
  on every button.
- **AGENTS.md «A page never reads searchParams for a UI-only parameter»**: here the route has none at all — the
  screen is derived from the data, so a link to the path never names a step.
- **The Absence-Has-Three-Names Rule**: a failed read is checked before any «to do». Here it means
  `resolvePrimiPassi(...) === null` is an `ErrorNotice`, never three steps «Da fare».
- **Shared account** (`doc/guide/account-condiviso-demo.md`): every hook takes `ownerId`; a co-owner walks the
  owner's steps and the dialogs write on the owner's account, as they do from their own pages.
- **Demo**: `useDemoMode()` is the ONE rule; the demo's `EmptyState` renders before any door mounts, and
  `useEnsureAssetLedger` receives `undefined`, so the path never writes there.
- **`AssetDialog` without a ledger meta takes the classic create**: here it means the door of screen 1 is disabled
  while `ledgerSettling`, and enabled again when the migration failed (the degradation Patrimonio has).
- **`AssetDialog`'s classic branch invalidates nothing**: the host's `refresh()` on close is what moves the step.
- **`ExpenseDialog` creates «Trasferimenti» when the type «Trasferimento» is picked, even on cancel** (1736–1759):
  harmless here — categories are never a signal (`flags.hasExpenses` reads a row of any type: doc/guide/panoramica.md
  § The materialized summary).
- **React Compiler** (`__tests__/reactCompilerCoverage.test.ts`): every new component and hook compiles — no
  `try…finally`, no conditional or optional chain inside a `try`.
- **Lazy dialogs on a new route** (the precedent of `PianoWizard.tsx:69` and `TradeProposalCard.tsx:72-73`;
  AGENTS.md § Dynamic Imports and Module Hygiene rules charts and tabs, not dialogs): the three dialogs stay out of
  the initial chunk of `/dashboard/primi-passi`, held by the ceiling of § 4.4.
- **E2E** (`doc/guide/e2e-playwright.md`): the FILENAME picks the project; a spec that signs in by itself starts
  from an empty `storageState`; `test@example.com` is never emptied; a throwaway user is created BEFORE it signs
  in and is never re-seeded.
- **No owner data in a tracked file**: the walk uses «Conto Prova» at 1.000 € and one expense of 10 € in a
  category «Prova».
- **A spec's label never enters the code**; comments carry the date.

## 6. Tests per level (each with the mutation that proves it)

| # | Level · file | Asserts | Mutation that must turn it red |
| --- | --- | --- | --- |
| U1 | unit · `__tests__/primiPassiNarrative.test.ts` (new) | `describeSnapshotWait`: 2026-01-15 12:00 Rome → «stasera»; 18:59 Rome → «stasera»; 19:00 Rome → «stasera»; 19:59 Rome → «stasera»; 20:00 Rome → «domani sera»; 2026-01-16 00:30 Rome → «stasera»; 2026-07-15 20:30 Rome → «stasera»; 21:00 Rome → «domani sera». Fixtures built as UTC instants, green under the three zones | compare `now.getUTCHours() < 19` alone (the 00:30 case turns red); compare with the START of the hour (the 19:00 case turns red) |
| U2 | unit · same (`getDefaultTargets` imported from the service with `@/lib/firebase/config`, `@/lib/services/dashboardOverviewInvalidation` and `@/lib/services/assetService` mocked, as `__tests__/effectiveTargets.test.ts` does) | `usesStartingTargets`: `getDefaultTargets()` → true; equity 70 / bonds 30 → false; a class added at 5 → false; null → false; sub-category changes only → true | compare the whole object with `JSON.stringify` |
| U3 | unit · same | `describePrimoPassoDoor` and `describePrimoPassoHelp` for every id × state; the `created-not-bought` help names the asset; a done step reads «Fatto.» | return the create label at `created-not-bought` |
| U4 | unit · `__tests__/vercelConfig.test.ts` | the snapshot cron's schedule equals the constant | change the constant to 0 |
| H1 | hook · `__tests__/useEnsureAssetLedger.test.tsx` (new, `dom` project) | meta `null` → `migrateAssetLedger` called once for the owner, `settling` true, then false after the invalidated read returns a meta; meta present → never called; a rejected migration → `settling` false; a second owner re-arms | drop the `attemptedRef` guard (two calls); keep `settling` true after a rejection |
| D1 | dom · `__tests__/primiPassiWizard.test.tsx` (new; dialogs and hooks mocked) | untouched account → screen 1, eyebrow «Passo 1 di 3 · lo strumento», primary «Aggiungi il primo strumento», «Indietro» disabled; instrument done, no expense → opens on screen 2 | open always on screen 1 |
| D2 | dom · same | pressing the door of screen 1 mounts `AssetDialog` with no `asset`; its `onRegisterTrade(asset)` mounts `TransactionDialog` with that asset; after the dialog closes on a done step the screen stays on step 1, reads «Fatto.» and the primary is «Avanti» | forget `onRegisterTrade`; drop the `setChosen(id)` of `openDoor` |
| D3 | dom · same | `created-not-bought` with an ETF at quantity 0 → primary «Registra il primo acquisto» mounts `TransactionDialog`; with a cash account at 0 → `AssetDialog` receives `asset`; `created-not-bought` with no `createdEmpty` asset at 0 in `assets` (an ETF sold out, a loan at 0) → the creation label and `AssetDialog` with no `asset` | always open the create dialog; pick any asset at quantity 0 |
| D4 | dom · same | `ledgerSettling` → the door disabled and the status «Preparo il registro delle operazioni…» with `role="status"`; not settling → enabled, no status | ignore `ledgerSettling` |
| D5 | dom · same | screen 3 at `after-instrument` → primary disabled, status «Prima serve il primo strumento.»; at `todo` → pressing calls the snapshot mutation once, then `updateHallOfFame`; a rejected mutation → the failure status and the primary enabled again | enable the primary at `after-instrument` |
| D6 | dom · same | every step done → `PathDoneCard` with the headline, the two links, and the 60/40 line only with the starting targets | show the line always |
| D7 | dom · same | each dialog's `onClose` invalidates the four keys of the owner | invalidate `assets.all` alone |
| D8 | dom · `__tests__/primiPassiClient.test.tsx` (new) | demo → the `EmptyState`, no primary, `useEnsureAssetLedger` called with `undefined`; flags without `hasExpenses` → the `ErrorNotice` with «Nulla è stato scritto.» | render the wizard on a null `passi` |
| P1 | e2e · `e2e/primi-passi.spec.ts` (new; empty `storageState`; a throwaway user created through the Auth emulator's REST API — Auth is shared across workers; before it signs in, the spec writes through the Admin SDK in the worker's project (`FIRESTORE_DOCUMENTS`) the two documents registration writes, `users/{uid}` with `email`, `displayName`, `createdAt` and the settings with `targets: getDefaultTargets()`, as `contexts/AuthContext.tsx › signUp` does; the account and every document of the user deleted in `afterAll`) | sign in → `/dashboard/primi-passi` opens on step 1 → create «Conto Prova» (type «Liquidità», 1.000 €) → the screen reads «Fatto.» → «Avanti» → add an expense of 10 € creating the category «Prova» → «Avanti» → «Salva lo snapshot» → the done card with the 60/40 line | skip the refresh on close (the screen stays «Da fare») |
| P2 | e2e · `e2e/primi-passi.mobile.spec.ts` (new; `patchOverview` drives the flags) | at 390: each of the three screens and the done card has no horizontal scroll; the footer buttons are ≥ 44px high | give the card a fixed width |

## 7. Guided verification (WORKFLOW.md § 2)

Expected outcome declared first. On the emulators, phases B–E by a throwaway Playwright script at 1440 and 390 on
a throwaway user (created through the Auth emulator's REST API, with the two documents registration writes, as
in P1):

- A. Invariance: `test@example.com` on Patrimonio — the instruments' table, «Registra operazione» and a new
  ledger instrument behave as before (the migration effect moved, nothing else). On `/dashboard/primi-passi` the
  same account lands on the done card.
- B. The throwaway user on `/dashboard/primi-passi`: screen 1; for a moment the door waits on «Preparo il registro
  delle operazioni…», then enables; the `assetTransactionsMeta` document of the user exists.
- C. The walk: an ETF created through the door → the trade form opens by itself → closed WITHOUT saving → screen 1
  reads «… è creato, non ancora comprato» and the door «Registra il primo acquisto»; the purchase saved → «Fatto.».
  Screen 3 before any instrument (a second throwaway user): the primary disabled, «Prima serve il primo
  strumento.». The help line of screen 3 says «stasera» or «domani sera» according to the hour of the run: the
  script prints the hour and the sentence.
- D. Under the UI: after the walk the user holds exactly one asset, one trade, one expense, one category, one
  monthly snapshot; nothing was written by the path's own code (no new collection, no document keyed to the path).
- E. Negative: a third throwaway user, created fresh for this phase; the script's server started with
  `NEXT_PUBLIC_DEMO_USER_ID` set to that user's uid (what the UI's `useDemoMode()` reads) AND the custom claim
  `{ demo: true }` set on it through the Auth emulator, then signed in again so the token carries it (what
  `firestore.rules`' `isDemo()` reads since 2026-12-07 — the pattern of `e2e/demo.rules.spec.ts`); signed in as
  that user, the route shows the demo's `EmptyState`, that user's `assetTransactionsMeta` document is NOT
  created, and a client write the script attempts with that token (e.g. the category of
  `e2e/demo.rules.spec.ts`) answers 403 from the rules.
- F. The owner, on the emulators with the credentials the script hands over: walks the three screens at 1440 and
  at 390 and reads the copy of § 4.2. On production his own account lands on the done card: expected.
- G. The throwaway users and their documents deleted; the script deleted; the env var restored.

## 8. Putting it into service

No rule, no index, no migration. The route is reachable by its URL only until ESP-03 links it from the Panoramica:
expected. Measure: `npm run perf:budget` with the new entry (§ 4.4) and `/dashboard/assets` inside its ceiling
(the hook moved, no growth expected); a ceiling is raised by no more than 1 KB gz and only with its `raisedBy` and
the register row. `mobile:census` and `mobile:budget` are not owed: no composed page changes its first screen.
With phases A–E closed and the commit in `develop`, the owner opens the PR `develop` → `main`; phase F follows it.

## 9. Documentation

- `doc/guide/primi-passi.md` (new) — the question, the three steps and their rule (pointer to
  `lib/utils/primiPassi.ts`), the path's screens and doors, the ledger wait, the refresh on close, the snapshot
  line's clock, § Files, § Per-page blind spots: a co-owner walks the owner's steps; closing the trade form
  without saving leaves «Creato, non ancora comprato»; with every instrument at zero and none of them «mai
  comprato» (sold out, a purchase dated ahead) screen 1 offers creation; the route has no phone composition by design; the path
  writes nothing by itself; the test snapshot generator (dev only) refreshes nothing.
- AGENTS.md § 3 — the stub of the new guide; the stub of `patrimonio.md` at equal or shorter length (the hook).
- `doc/guide/patrimonio.md` and `doc/guide/registro-operazioni.md` — one line in each: the ledger meta is
  ensured by `useEnsureAssetLedger`, from Patrimonio and from the path.
- `doc/guide/velocita.md` § Registro dei tetti alzati — one row for the new route `/dashboard/primi-passi` with
  its measure and ceiling, as the plan's path (2026-11-20) and Compravendita (2026-11-03) got theirs; a second
  row only if another ceiling was raised.
- `doc/guide/temi.md` § Il costume — the path takes the Panoramica's emblem.
- CLAUDE.md — the «Latest» entry REPLACED whole; a Key Features line for «Primi passi» is added by ESP-03, not
  here; its length in characters, counted with `node`, goes in the session's summary (index § 8 rule 10).
- `Draft Release Temp.md` — nothing: the path is not linked yet (ESP-03 writes the entry for the whole feature).
- `doc/esperienza/README.md` § 6 — the row of 02 to `implemented`.

## 10. Declared out of scope

- The tile on the Panoramica and its link to this route → ESP-03.
- `ExpenseDialog` selecting the category it has just created, and the empty states' buttons → ESP-04.
- A path that asks the amounts itself and writes at «Conferma» → not planned (decision 5).
- A choice «adesso / stasera» on the snapshot screen → not planned (choice c).
- `PathCard` without «Ricomincia» → not planned (choice a).
- A phone composition for the path → not planned, as for Compravendita.

## 11. The prompt that implements it

```
Ciao, in questa sessione vorrei implementare la spec doc/esperienza/ESP-02-primi-passi-percorso.md

Contesto, prima di toccare qualsiasi file (le regole del repo cambiano il modo di lavorare):
- Leggi WORKFLOW.md (regole di sessione e di collaudo; l'ultima sezione dice come si
  applicano in questo repo)
- Leggi AGENTS.md (pattern, convenzioni, gotcha)
- CLAUDE.md (l'indice: che cos'è e dove sta ogni cosa, lo stato corrente) è già nel
  contesto: usalo per trovare la guida giusta
- Leggi la spec per intero e l'indice della serie doc/esperienza/README.md (decisioni, contratti
  condivisi, regole della serie)
- Leggi doc/guide/panoramica.md, doc/guide/compravendita.md, doc/guide/patrimonio.md,
  doc/guide/registro-operazioni.md, doc/guide/cashflow.md, doc/guide/dialog.md,
  doc/guide/account-condiviso-demo.md, doc/guide/stati.md, doc/guide/velocita.md, doc/guide/temi.md,
  doc/guide/e2e-emulatori.md e doc/guide/e2e-playwright.md PRIMA di scrivere codice in quei domini
- Tocca la UI: leggi DESIGN.md (The Path-Scene Rule, The Absence-Has-Three-Names Rule, The
  Status-Is-The-Reading Rule) e PRODUCT.md prima di disegnare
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

Implementa la spec così com'è scritta, nell'ordine: lib/hooks/useEnsureAssetLedger.ts e Patrimonio
che lo usa (§ 4.1, il codice è già scritto: copialo; H1), lib/utils/primiPassiNarrative.ts (§ 4.2, già
scritto; U1–U4), la pagina, il client e il wizard coi dialoghi lazy (§ 4.3; D1–D8), il tetto in
perf/budget.json, l'emblema e il test di vercel.json (§ 4.4), i due spec e2e (P1, P2), perf:budget, i
documenti del § 9 e la riga 02 di doc/esperienza/README.md § 6 a `implemented`. OGNI test del § 6 va
visto rosso con la sua mutazione prima di tenerlo.

Fermati e chiedimi se: il segnale di ESP-01 non è nel codice come lo descrive doc/guide/panoramica.md
§ The materialized summary (mancano
flags.assetDocCount / instrumentDocCount / instrumentHeldCount / snapshotCount / hasExpenses o
lib/utils/primiPassi.ts con resolvePrimiPassi);
PathCard o PathDoneCard non hanno più le props del § 1; AssetDialog, TransactionDialog o
ExpenseDialog chiedono un contesto che solo la loro pagina fornisce (un provider, un evento) e non
si montano da un'altra route; il tetto misurato di /dashboard/primi-passi supera 610 KB gz; un altro
tetto di perf:budget si alzerebbe di più di 1 KB gz.

Collaudo: § 7, fasi A–E e G in questa sessione sugli emulatori, con gli utenti usa e getta; la F è automatica (sotto).
Un branch, un commit, solo dopo il mio OK con il riassunto del diff. SESSION_NOTES.md non si
committa. A commit in develop, ricordami la PR develop → main (regola dell'indice § 8).

Oltre ad automatizzare le fasi A–E del collaudo, automatizza anche la F, il giro guidato di
WORKFLOW.md § 3, sul mirror: all'inizio della sessione, prima di toccare il codice, cattura sulla
base di partenza le schermate di ciò che cambierà; a lavoro finito ricatturale identiche, con le
fixture ancora vive. Poi dammi l'esito del collaudo in un artifact che spieghi il collaudo fase per
fase e, per ogni schermata, mostri il prima e il dopo come una coppia: al clic si aprono insieme a
schermo intero, alla stessa scala, con un cursore da trascinare per confrontarle e la barra
spaziatrice per alternarle sullo stesso punto.
```

Model: **Opus 5.5**, effort **medium** — an M spec that moves a shared effect out of Patrimonio and hosts three
shared dialogs from a new route (a shared contract, a performance ceiling). Estimated size: M (five new files,
about eight touched, 16 tests).
