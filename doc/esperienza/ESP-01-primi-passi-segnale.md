# ESP-01 — «Primi passi», the signal: the overview payload knows what a new account still lacks, and the Panoramica says «nothing recorded» instead of zeros

> Series `doc/esperienza/` (index: [README.md](README.md)). Depends on: ESP-22 implemented (the green base:
> `perf:budget` and `mobile:budget` green on `develop`, index § 5); no contract. Feeds ESP-02 (the path) and
> ESP-03 (the tile) through contracts C1 and C2 of the index § 7; ESP-04 (the empty states' actions) follows
> ESP-02 and reads neither. Written on 2026-12-05; every `file:line` is cited @ a17ae44d (a line number is a
> hint, the function's name is the anchor). Owner's point 1; decisions 6, 7, 9, 10, 11, 12, 13, 117.

## 1. The problem today (evidence on the code)

- **The app has no notion of a new account.** A grep for `Primi passi|primiPassi|onboarding|isNewAccount|welcome`
  over `app`, `components`, `lib` and `types` finds nothing. Signup (`contexts/AuthContext.tsx › signUp`, 313–325;
  `registerGoogleUser`, 136–199) writes `users/{uid}` and `assetAllocationTargets/{uid}` (60/40 from
  `getDefaultTargets`) and nothing else.
- **The Panoramica reads ONE payload and that payload cannot tell «nothing recorded» from «zero».**
  `types/dashboardOverview.ts › flags` (152–158) carries `assetCount` (assets at quantity > 0,
  `dashboardOverviewService.ts › buildLiveOverviewPayload`, 459) and `currentMonthSnapshotExists`; nothing about
  asset documents at quantity 0, the number of snapshots, or whether a cashflow row was ever written.
  `readOverviewInputs` (568–591) reads the expenses of the current and the previous Italian month only.
- **A new account reads measured zeros.** `overviewNarrative.ts › buildOverviewVerdict` (407) opens every sentence
  with `Il patrimonio vale <totale>` with no zero check: «Il patrimonio vale 0,00 €.». `PatrimonioTile` prints the
  animated `0,00 €` and the plain line «Aggiungi asset per iniziare» (258). `buildExpenseStats` (280–316) always
  returns an object, so `CashflowTile` prints three zeros, the «Risparmio» one in `text-foreground`
  (`CashflowTile.tsx`, 104–128). DESIGN.md → The Absence-Has-Three-Names Rule calls this a measured zero standing
  in for «nothing recorded».
- **A guide and a comment state the opposite of the code.** `doc/guide/panoramica.md › Per-page blind spots`
  (343) and the comment at `app/dashboard/page.tsx:601-602` say «`expenseStats: null` is a month with no rows OR a
  failed read»: it is a failed read only. `lib/utils/overviewSummary.ts › describeOverviewAsides` (188) acts on
  the same reading in code: a null `expenseStats` closes the Cashflow row on «nessun dato questo mese».
- **Stale comments about the cron's hour.** `vercel.json` runs `/api/cron/monthly-snapshot` at `0 18 * * *` (UTC);
  `app/api/portfolio/snapshot/route.ts:184` and `app/api/cron/daily-dividend-processing/route.ts:17` say
  «00:00 UTC»; the docblock of `lib/hooks/useSnapshots.ts › useCreateSnapshot` (67) lists two of the four keys it
  invalidates.

## 2. Goal and acceptance criteria

The overview payload carries the three facts the first steps are derived from; a pure module turns them into the
state of each step; on an account with no instrument the Panoramica's verdict, its Patrimonio tile and its Cashflow
tile say «nothing recorded». No tile «Primi passi» yet (ESP-03), no path (ESP-02).

1. `flags.assetDocCount`, `flags.instrumentDocCount`, `flags.instrumentHeldCount`, `flags.snapshotCount` and
   `flags.hasExpenses` exist, all optional. `hasExpenses` is absent when its probe failed. Proof: S1, S2.
2. `DASHBOARD_OVERVIEW_SOURCE_VERSION` is 28; the tests read the constant and follow with no edit. Proof: S3 (a pin
   on the value).
3. `resolvePrimiPassi` gives the state of the three steps, in the order instrument · first cashflow row · snapshot
   (decision 6), and `null` when any optional flag is absent. Proof: U1–U4.
4. On an account with no asset document and no snapshot the verdict reads «Non hai ancora registrato nessuno
   strumento.» and never prints `0,00 €`; a savings clause, when one exists, still follows. An account that
   deleted every instrument keeps its history and today's verdict. Proof: U2, U3, U5.
5. On the same account the Patrimonio tile of the Panoramica reads «Nessuno strumento registrato.» with no figure,
   chip, curve or count line. The landing and Patrimonio's own page are unchanged. Proof: D1, P1.
6. With `hasExpenses === false` the Cashflow tile reads «Nessun movimento registrato.» with no figure and no
   action; with `hasExpenses` absent (older summary, failed probe) today's tile renders. Proof: P1, P2.
7. An account with an instrument created and never bought (asset documents, all at quantity 0) keeps today's
   verdict and tile: its zero is measured. Proof: U5, P3.
8. A payload restored from IndexedDB without the new flags renders exactly as before this change. Proof: P2.
9. `mobile:census` + `mobile:budget` green with `perf/mobile-budget.json` untouched; `perf:budget` green. Proof:
   the three commands (§ 8).

## 3. Decisions

**The owner's (index § 3):** 6 (three basic steps: instrument, first cashflow row, snapshot; the target allocation
is not a step) · 7 (an empty account reads an honest verdict and «Nessuno strumento registrato.»; the part of 7
that replaces strip, «Il resto della pagina» and rows below desktop belongs to ESP-03) · 9 and 10 (the rule only:
`shouldShowPrimiPassi` reads the viewer's choice and ends at `PRIMI_PASSI_AUTO_END_SNAPSHOTS`; their wiring is
ESP-03's) · 11 (the instrument step is done with a held position; instruments all at zero read «Creato, non
ancora comprato») · 117 (a `loan` is never the first instrument: it counts neither as created nor as held; a
`cash` account at a quantity other than 0, a current account in the red included, is held) · 12 (the snapshot
step is done when a snapshot exists AND the instrument step is done) · 13 (Cashflow tile: «Nessun movimento
registrato.»; unknown keeps today's tile).

**Adopted here, reversible (index § 4):**

- (a) «First cashflow row» = at least one document in `expenses` of any type, ever (an income and a transfer
  count). «Trasferimenti», the category four writers create by themselves, is never a signal: categories are not
  read.
- (b) The probe is one `limit(1)` Admin read beside the other settled reads; a failure leaves the flag out (unknown),
  never `false`.
- (c) `snapshotCount` counts every stored monthly snapshot, the test ones (`isDummy`) included.
- (d) Absent flag = unknown: `resolvePrimiPassi` returns `null`, every reader keeps today's rendering. No
  `PERSIST_CACHE_VERSION` bump.
- (e) The verdict's second sentence on an empty account: «Il patrimonio si conta dal primo: un conto, un
  investimento, una casa.» (the owner approved the headline; this sentence is this spec's).
- (f) «Asset principali» and «Composizione» keep their sentences («Aggiungi asset per iniziare.», «Aggiungi asset
  per vedere la composizione.»): they are text, not actions, and below desktop ESP-03 removes their rows on an
  empty account.
- (g) Nothing is seeded at signup.
- (h) On a shared account the co-owner reads the same second-person headline, as every other sentence of the
  verdict («Hai messo da parte…»).
- (i) «Nothing recorded» needs no asset document AND no snapshot: an account that deleted every instrument keeps
  its history, so its zero is measured.
- (j) An account holding only a `loan` is not «nothing recorded» (its net worth is a measured negative) and its
  instrument step is `todo`.

**Overturned:** none.

## 4. Solution

### 4.1 The payload — `types/dashboardOverview.ts`, `lib/services/dashboardOverviewService.ts` (contract C1)

`types/dashboardOverview.ts › flags` gains:

```ts
    /**
     * Every asset DOCUMENT of the account, the ones at quantity 0 included (`assetCount` counts only what is
     * held). Absent on a summary computed before source version 28: unknown, never 0.
     */
    assetDocCount?: number;
    /**
     * The asset documents that are not a `loan`: a debt is never the account's first instrument. Absent on an
     * older summary.
     */
    instrumentDocCount?: number;
    /**
     * Of those, the ones at a quantity other than 0 — `!== 0`, not `> 0`: a current account in the red is held.
     * Absent on an older summary.
     */
    instrumentHeldCount?: number;
    /** The monthly snapshots stored, the current month's and the test ones included. Absent on an older summary. */
    snapshotCount?: number;
    /**
     * A row of any type exists in `expenses`. Absent on an older summary AND when the probe failed: unknown,
     * never «none» (DESIGN.md → The Absence-Has-Three-Names Rule: a failed read is not an empty account).
     */
    hasExpenses?: boolean;
```

`dashboardOverviewService.ts`:

- beside `getExpensesForMonth` (173):

```ts
/** One document is enough: the Panoramica asks «was a row ever written?», not which. No composite index. */
async function hasAnyExpense(userId: string): Promise<boolean> {
  const snapshot = await adminDb.collection('expenses').where('userId', '==', userId).limit(1).get();
  return !snapshot.empty;
}
```

- `OverviewInputs` (548) gains `anyExpenseRead: PromiseSettledResult<boolean>`; `readOverviewInputs` adds
  `hasAnyExpense(userId)` as the FOURTH entry of its `Promise.allSettled` (same round trip, never in series) and
  returns it. Its docblock names the fourth settled read and what its failure costs (the flag is left out).
- `buildLiveOverviewPayload › flags` (459) adds `assetDocCount: assets.length`, `snapshotCount: snapshots.length`
  and, from `const instruments = assets.filter((asset) => asset.type !== LOAN_ASSET_TYPE)` (`types/assets.ts`),
  `instrumentDocCount: instruments.length` and
  `instrumentHeldCount: instruments.filter((asset) => asset.quantity !== 0).length`. `assetCount` is untouched.
- `recomputeDashboardOverview`, after the `expenseStats` block (672–679):

```ts
  // Unknown when the probe failed: the key is left out, never written as false or undefined (the Admin SDK
  // refuses `undefined`, and «no row» would hide the difference between an empty account and a dropped read).
  const hasExpenses = anyExpenseRead.status === 'fulfilled' ? anyExpenseRead.value : undefined;
  if (anyExpenseRead.status === 'rejected') {
    console.warn('[dashboardOverviewService] Failed to probe the expenses, hasExpenses left out:', anyExpenseRead.reason);
  }
  const live = buildLiveOverviewPayload(now, assets, snapshots, settings, expenseStats, goalData, pensionContributions, transactions);
  const payloadWithoutFreshness = {
    ...live,
    flags: { ...live.flags, ...(hasExpenses === undefined ? {} : { hasExpenses }) },
    monthSales,
  };
```

- `dashboardOverviewConstants.ts`: `DASHBOARD_OVERVIEW_SOURCE_VERSION = 28`, with its comment in the file's form
  («Bumped from 27→28: flags.assetDocCount / instrumentDocCount / instrumentHeldCount / snapshotCount /
  hasExpenses (<date>) — the first steps of a new account are derived from them; a stored summary would read
  unknown until its next recompute»). No test literal changes: the suites import the constant
  (`__tests__/apiAuthRoutes.test.ts`, `__tests__/dashboardOverviewService.test.ts`); the two old fixtures
  (`sourceVersion: 1` in `dashboardOverviewService.test.ts`, `sourceVersion: 19` in `overviewSummary.test.ts`)
  stay as they are.

No new invalidation: every writer that creates or deletes a row through the app already invalidates the summary
whatever the row's date (`lib/services/expenseService.ts`, sixteen `invalidateDashboardOverviewSummary` calls:
`expense_created`, `expense_deleted`, `expense_updated`, …), `createAsset` does (`asset_created`), and the
snapshot route's client mutation invalidates `dashboard.overview` (`useCreateSnapshot`). Two exceptions stay as
declared blind spots: `lib/services/dividendService.ts › deleteUpcomingFinalPremiumForAsset` deletes the row
linked to an upcoming final premium with no invalidation (such a row exists only for a premium dated today or
earlier; ESP-32 adds the invalidation), and the dev-only dummy generators
(`lib/services/dummySnapshotGenerator.ts`, `dummyDataService.ts`) invalidate nothing. The demo's seed
(`scripts/seedDemoAccount.mts`, since 2026-12-07) writes outside the app and needs no invalidation: it deletes
`dashboardOverviewSummaries/{demoUid}` with the rest of the lists of `scripts/mirrorCollections.ts`, and the app
recomputes it.

### 4.2 The rule — `lib/utils/primiPassi.ts` (new, written here; contract C2)

```ts
/**
 * The first steps of a new account, derived from the overview payload and never stored: a step is done
 * because its data exist, so an account older than this module reads «done» with nothing to migrate.
 *
 * `null` means UNKNOWN (a summary computed before the flags existed, a failed probe): every reader then
 * renders as if this module did not exist. Unknown is never «to do» — a dropped read is byte-identical to
 * an empty account, and a restored copy of the cache would flash the steps at every returning user.
 */

export type PrimoPassoId = 'strumento' | 'voce' | 'snapshot';

/**
 * - `created-not-bought`: instruments exist, all at quantity 0 (created empty, the purchase not recorded yet);
 * - `after-instrument`: the snapshot waits for the instrument — a snapshot of nothing is a measured zero, not a step.
 */
export type PrimoPassoState = 'done' | 'todo' | 'created-not-bought' | 'after-instrument';

/**
 * A loan is not an instrument here: `instrumentDocCount` and `instrumentHeldCount` leave it out, so an
 * account that recorded only a mortgage still has its first instrument to add. `assetDocCount` counts it:
 * that account's net worth is a measured negative, not «nothing recorded».
 */
export interface PrimiPassiFlags {
  assetDocCount?: number;
  instrumentDocCount?: number;
  instrumentHeldCount?: number;
  snapshotCount?: number;
  hasExpenses?: boolean;
}

export interface PrimoPasso {
  id: PrimoPassoId;
  state: PrimoPassoState;
}

export interface PrimiPassi {
  /** Always the three steps, in the order they are asked. */
  steps: readonly [PrimoPasso, PrimoPasso, PrimoPasso];
  /** The first step not done, in order; null when every step is done. */
  next: PrimoPassoId | null;
  /**
   * No asset document and no snapshot: the account's net worth was never recorded, not zero. An account that
   * deleted every instrument keeps its history, so it keeps today's verdict (a measured zero).
   */
  nothingRecorded: boolean;
}

/** The tile ends by itself once the account holds this many monthly snapshots, whatever is left to do. */
export const PRIMI_PASSI_AUTO_END_SNAPSHOTS = 3;

export function resolvePrimiPassi(flags: PrimiPassiFlags | null | undefined): PrimiPassi | null {
  if (!flags) return null;
  const { assetDocCount, instrumentDocCount, instrumentHeldCount, snapshotCount, hasExpenses } = flags;
  if (
    assetDocCount === undefined ||
    instrumentDocCount === undefined ||
    instrumentHeldCount === undefined ||
    snapshotCount === undefined ||
    hasExpenses === undefined
  ) {
    return null;
  }

  const strumento: PrimoPassoState =
    instrumentHeldCount > 0 ? 'done' : instrumentDocCount > 0 ? 'created-not-bought' : 'todo';
  const voce: PrimoPassoState = hasExpenses ? 'done' : 'todo';
  const snapshot: PrimoPassoState =
    strumento !== 'done' ? 'after-instrument' : snapshotCount > 0 ? 'done' : 'todo';

  const steps = [
    { id: 'strumento', state: strumento },
    { id: 'voce', state: voce },
    { id: 'snapshot', state: snapshot },
  ] as const;
  const next = steps.find((step) => step.state !== 'done')?.id ?? null;

  return {
    steps,
    next,
    nothingRecorded: assetDocCount === 0 && snapshotCount === 0,
  };
}

export interface PrimiPassiVisibility {
  passi: PrimiPassi | null;
  snapshotCount: number | undefined;
  /** The viewer's stored choice; undefined while it is being read. */
  hidden: boolean | undefined;
  isDemo: boolean;
}

/**
 * Whether «Primi passi» shows. Hidden whenever anything is unknown; hidden for good once every step is
 * done, once the viewer hid it, once the account holds `PRIMI_PASSI_AUTO_END_SNAPSHOTS` monthly snapshots
 * (an account that follows its net worth alone never records a cashflow row), and in the demo.
 */
export function shouldShowPrimiPassi({ passi, snapshotCount, hidden, isDemo }: PrimiPassiVisibility): boolean {
  if (isDemo || !passi || snapshotCount === undefined || hidden !== false) return false;
  if (passi.next === null) return false;
  return snapshotCount < PRIMI_PASSI_AUTO_END_SNAPSHOTS;
}
```

`shouldShowPrimiPassi` and `PRIMI_PASSI_AUTO_END_SNAPSHOTS` have no caller in the app until ESP-03; they are
written and tested here because the contract is one module (U4 is their reader; `knip` is not a gate of this repo —
`package.json` has no script for it — and its Vitest plugin counts a test as a reader).

### 4.3 The verdict — `lib/utils/overviewNarrative.ts`, `app/dashboard/page.tsx`

`OverviewVerdictInput` gains:

```ts
  /**
   * The account holds no asset document (`resolvePrimiPassi(...).nothingRecorded`): the verdict says so
   * instead of «Il patrimonio vale 0,00 €». Absent or false keeps the sentence — an instrument created and
   * never bought is a measured zero, and an unknown is never an empty account.
   */
  nothingRecorded?: boolean;
```

`buildOverviewVerdict` opens with:

```ts
export const NOTHING_RECORDED_HEADLINE = 'Non hai ancora registrato nessuno strumento.';
export const NOTHING_RECORDED_SENTENCE = 'Il patrimonio si conta dal primo: un conto, un investimento, una casa.';

  if (input.nothingRecorded) {
    // No total, no variation, no market: only what was lived in the cashflow can still be said.
    const sentence: Narrative = [prose(NOTHING_RECORDED_SENTENCE)];
    const savedSoFar = describeSavedSoFar(input.savingsRate, input.cashflow);
    if (savedSoFar.length > 0) sentence.push(...savedSoFar, prose('.'));
    return { headline: NOTHING_RECORDED_HEADLINE, tone: 'neutral', sentence };
  }
```

No `leadLength`: the sentence is short and reads whole on a phone. The strip is NOT necessarily empty there:
`overviewSummary.ts › selectOverviewStrip` (100–130) never reads `assetCount`, and its third cell «Messo da parte
finora» has a value whenever the month has cashflow — the same figure `describeSavedSoFar` adds to the sentence.

`app/dashboard/page.tsx`: `const primiPassi = useMemo(() => resolvePrimiPassi(overview?.flags), [overview])`;
`verdictInput` passes `nothingRecorded: primiPassi?.nothingRecorded ?? false`; `PatrimonioTile` receives
`nothingRecorded={primiPassi?.nothingRecorded ?? false}`.

`lib/utils/assistantNarrative.ts › toNoContextVerdictInput` (313) passes the same field —
`nothingRecorded: resolvePrimiPassi(overview.flags)?.nothingRecorded ?? false` — so the Assistente's free question
with no period keeps reading the Panoramica's verdict verbatim («come va?» has one answer per account): U7.

### 4.4 The Patrimonio tile — `components/dashboard/overview/PatrimonioTile.tsx`

New prop:

```ts
  /**
   * The account holds no instrument at all: the tile says so and prints no figure (DESIGN.md → The
   * Absence-Has-Three-Names Rule). The Panoramica passes it; the landing and Patrimonio never do. No action
   * here: the tile that owns the absence is Patrimonio's «Strumenti», and «Primi passi» carries the step.
   */
  nothingRecorded?: boolean;
```

When true the component returns, before anything else:

```tsx
    <OverviewTile eyebrow="Patrimonio totale lordo" className={className} ariaLabel="Patrimonio" id={id}>
      <p className="mt-3 text-[13px] text-muted-foreground">Nessuno strumento registrato.</p>
    </OverviewTile>
```

Same eyebrow, same `id` (the phone's THE tile and the strip's scroll target keep working), no animated currency,
no chips, no curve, no digest, no count line.

### 4.5 The Cashflow tile — `app/dashboard/page.tsx`

The branch at 589–608 becomes three-way; `CashflowTile` itself is untouched:

```tsx
            {expenseStats && overview.flags.hasExpenses !== false ? (
              <CashflowTile … />
            ) : (
              // Two absences, two sentences: no row was ever written (the probe says so), or the month's
              // expenses could not be read (`expenseStats` is null ONLY on a failed read: `buildExpenseStats`
              // returns zeros on an empty month).
              <OverviewTile eyebrow="Cashflow" collapse={…} asideWhenClosed={…}>
                <p className="mt-3 text-[13px] text-muted-foreground">
                  {overview.flags.hasExpenses === false ? 'Nessun movimento registrato.' : 'Nessun dato questo mese.'}
                </p>
              </OverviewTile>
            )}
```

«Nessun dato questo mese.» keeps its words (its rewording as a failed read is not this spec's: § 10). The desktop
span of «Asset principali» (`expenseStats ? 4 : 12`, 708) keeps reading `expenseStats`.

On the same gate the Cashflow row's two closed readings follow the tile (`lib/utils/overviewSummary.ts`): with
`overview.flags.hasExpenses === false`, `describeOverviewAsides` returns «nessun movimento registrato» for
`OVERVIEW_SECTION_IDS.cashflow` (a null `expenseStats` keeps «nessun dato questo mese», every other word is
unchanged) and `describeOverviewClosedAnswers` returns `null` for the Cashflow row (no «a fine mese ~0 €»). Both
take the flag as a new optional argument the page passes; absent, today's words. Proof: U6.

### 4.6 Comments and guide lines corrected in this commit

- `doc/guide/panoramica.md:343` and `app/dashboard/page.tsx:601-602` (rewritten by § 4.5): `expenseStats: null`
  is a failed read; an empty month is zeros; «no row ever» is `flags.hasExpenses === false`.
  `lib/utils/overviewSummary.ts › describeOverviewAsides` (188) gains a comment saying the same above its Cashflow
  entry; its words change only for `hasExpenses === false` (§ 4.5).
- `app/api/portfolio/snapshot/route.ts:184` and `app/api/cron/daily-dividend-processing/route.ts:17`: 18:00 UTC
  (19:00 CET / 20:00 CEST), as `vercel.json` says.
- `lib/hooks/useSnapshots.ts:67`: the docblock names the four keys `useCreateSnapshot` invalidates.

## 5. Constraints and traps

- **The Absence-Has-Three-Names Rule — a failed read is checked BEFORE the empty branch** (DESIGN.md,
  `doc/guide/stati.md`): here it means `hasExpenses` is `false` only when the probe answered, and
  `nothingRecorded` only when `assetDocCount` is a number. An `undefined` renders today's page.
- **At most one action, on the tile that owns the absence**: here it means neither sentence added by this spec
  carries a button or a link.
- **Dashboard Data Isolation** (`doc/guide/panoramica.md`, 20–23): one endpoint, no page-level fan-out. Here it
  means the three facts travel in the payload; the page never calls `useExpenseBounds`, `useAssets` or
  `useSnapshots`.
- **«A new writer of an input owes its invalidation in the same commit»**: here there is no new writer; § 4.1 names
  the existing invalidations the flags ride on.
- **Persisted cache** (`lib/constants/persistCache.ts` header): a new optional field needs no buster only if its
  absence means the default. Here the default of «absent» is «unknown → render as before», never «not done».
- **The Admin SDK refuses `undefined`**: the summary is persisted (`persistSummaryAfterResponse`), so the unknown
  flag is an absent key.
- **`PatrimonioTile` is shared** with Patrimonio (`app/dashboard/assets/page.tsx`, 803–822) and the landing
  (`app/page.tsx`, 281): the new prop defaults to false and neither passes it. `landingSampleData.ts` has no flags
  and does not change.
- **Every sentence on the page is generated by rules in `overviewNarrative.ts`**: the two verdict strings are
  exported constants of that module; the two tile sentences are literals in their components, as the sentences
  they replace are.
- **React Compiler**: no conditional or optional chain inside a `try`; `resolvePrimiPassi` is called in a `useMemo`
  outside any `try`.
- **Tests** (index § 8): green under `TZ=Europe/Rome`, the machine's zone and `TZ=UTC`; every mutation seen red.
- **No owner data in a tracked file**: fixtures use invented round figures (an account at 0, one ETF «ETF Prova»
  at quantity 0).
- **A spec's label never enters the code**: comments carry the date, never «ESP-01».
- **Budgets**: `/dashboard` grows by the pure module and two branches; a ceiling is raised by no more than 1 KB gz
  and only with its `raisedBy` and the register row in `doc/guide/velocita.md`.

## 6. Tests per level (each with the mutation that proves it)

| # | Level · file | Asserts | Mutation that must turn it red |
| --- | --- | --- | --- |
| U1 | unit · `__tests__/primiPassi.test.ts` (new) | `resolvePrimiPassi`: `null`/`undefined` flags → null; each of the five flags absent in turn → null | read an absent flag as `0`/`false` |
| U2 | unit · same | all zero and `hasExpenses: false` → states `todo`, `todo`, `after-instrument`; `next` `'strumento'`; `nothingRecorded` true; `assetDocCount 0, snapshotCount 2` → `nothingRecorded` false | make the snapshot `todo` when the instrument is not done; derive `nothingRecorded` from `assetDocCount` alone |
| U3 | unit · same | `instrumentHeldCount 0, instrumentDocCount 2, assetDocCount 2` → `created-not-bought`, snapshot `after-instrument` even with `snapshotCount 1`, `nothingRecorded` false; a loan alone (`assetDocCount 1, instrumentDocCount 0, instrumentHeldCount 0`) → `todo`, `nothingRecorded` false; `instrumentHeldCount 1, snapshotCount 0, hasExpenses true` → `done`, `done`, `todo`, `next` `'snapshot'`; everything done → `next` null | count `instrumentDocCount` as held; read `assetDocCount` for the instrument step; accept a snapshot before the instrument |
| U4 | unit · same | `shouldShowPrimiPassi`: demo → false; `passi` null → false; `hidden` undefined → false; `hidden` true → false; every step done → false; one step open with `snapshotCount` 2 → true, with 3 → false | drop the `hidden !== false` test; `<=` instead of `<` |
| U5 | unit · `__tests__/overviewNarrative.test.ts` | `nothingRecorded: true` → the headline constant, tone neutral, a sentence with no figure segment and no «0,00»; with a lived cashflow the savings clause follows; `nothingRecorded` absent at total 0 → «Il patrimonio vale 0,00 €.» as today | drop the early return; return without the savings clause |
| U6 | unit · `__tests__/overviewSummary.test.ts` | `hasExpenses: false` → the Cashflow aside «nessun movimento registrato» and a null closed answer; the argument absent → today's words | read the gate from `expenseStats` |
| U7 | unit · `__tests__/assistantNarrative.test.ts` | the flags of an empty account (`assetDocCount 0, snapshotCount 0`) → the no-context verdict's headline is `NOTHING_RECORDED_HEADLINE` | drop the field from `toNoContextVerdictInput` |
| S1 | server · `__tests__/dashboardOverviewService.test.ts` (the `expenses` branch of the `adminDb` mock gains `where(...).limit(1).get` on a mock of its own, `expensesProbeGetMock`, beside today's three-`where` chain) | a recompute with four asset docs (an ETF at quantity 0, an ETF held, a `cash` account at −200, a `loan`), three snapshots and the probe answering true → `flags.assetCount 2`, `assetDocCount 4`, `instrumentDocCount 3`, `instrumentHeldCount 2`, `snapshotCount 3`, `hasExpenses true`; the probe answering empty → `false` | `assets.filter(q > 0).length` for `assetDocCount`; `quantity > 0` for `instrumentHeldCount`; count the loan |
| S2 | server · same | the probe rejecting (`expensesProbeGetMock` rejects) → the payload has NO `hasExpenses` key (`'hasExpenses' in flags` false), the stored summary neither, the route still answers | write `false` on a rejection |
| S3 | server · `__tests__/dashboardOverviewService.test.ts` | a pin: `DASHBOARD_OVERVIEW_SOURCE_VERSION` is 28, and a stored summary at 27 is recomputed | leave the constant at 27 |
| D1 | dom · `__tests__/patrimonioTileNothingRecorded.test.tsx` (new) | `nothingRecorded` → the sentence, the eyebrow and the `id`; no text matching `/€/`, no «asset in portafoglio», no «Andamento»; without the prop at total 0 → today's «Aggiungi asset per iniziare» | render the hero under the sentence |
| P1 | e2e · `e2e/overview.spec.ts` (new test «account senza strumenti», the scenario below with `flags` `{ assetCount: 0, assetDocCount: 0, instrumentDocCount: 0, instrumentHeldCount: 0, snapshotCount: 0, hasExpenses: false }`) | the verdict's headline; the Patrimonio tile's sentence; the Cashflow tile's «Nessun movimento registrato.»; no «0,00 €» inside those three | pass `nothingRecorded` to the verdict only |
| P2 | e2e · same file (test «payload senza i nuovi flag»: the same scenario through a `dropFlags` option added to `patchOverview` (`e2e/overviewFixture.ts`) that DELETES the five flags from the patched `flags` — `patchOverview` spreads the real body's flags, which carry them after this spec) | «Il patrimonio vale 0,00 €.», the three zeros of the Cashflow tile | read an absent `hasExpenses` as false |
| P3 | e2e · same file (test «creato, mai comprato») | the same scenario with `flags: { assetCount: 0, assetDocCount: 1, instrumentDocCount: 1, instrumentHeldCount: 0, snapshotCount: 0, hasExpenses: false }` → today's verdict and Patrimonio tile (0,00 €) | derive `nothingRecorded` from `instrumentHeldCount` |

The scenario of P1–P3, stated once: `patchOverview(page, { metrics: { totalValue: 0 }, variations: { monthly: null,
yearly: null }, expenseStats: <the `BASE_EXPENSE_STATS` shape with every amount at 0 and both category lists
empty>, flags: … })`.

## 7. Guided verification (WORKFLOW.md § 2)

Expected outcome declared first. On the emulators (`npm run emulators`, `emulators:seed`, `dev:emulator`), phases
B–E by a throwaway Playwright script at 1440 and 390, on a throwaway user the script creates through the Auth
emulator's REST API (the pattern of `e2e/daily-snapshots.rules.spec.ts`, 74–83) and signs in through the login
page:

- A. Invariance: `test@example.com` — the Panoramica reads as before (verdict, tiles, strip), in both widths.
- B. The throwaway user, just created: `GET /api/dashboard/overview` answers `assetDocCount 0`,
  `instrumentDocCount 0`, `instrumentHeldCount 0`, `snapshotCount 0`, `hasExpenses false`.
- C. The same user on the Panoramica: the headline «Non hai ancora registrato nessuno strumento.», the tile
  «Nessuno strumento registrato.», the Cashflow tile «Nessun movimento registrato.»; no `0,00 €` in the three.
  Then the script adds one expense through the app: the Cashflow tile shows its figures. Then one instrument
  created empty (the path `/dashboard/allocation/piano`, whose «Nuovo strumento…» opens `AssetDialog` with
  `createEmpty`: quantity 0, `createdEmpty: true`): the verdict returns to «Il patrimonio vale 0,00 €.»
  (measured zero). Then one held instrument: the usual page.
- D. Under the UI: the stored summary document of the throwaway user carries `sourceVersion: 28` and the five
  flags. The failed probe cannot be produced on the emulators: it is S2's alone, and the script does not try.
- E. Negative: another user's overview is refused as before (`apiAuthRoutes` covers it; no new route).
- F. The owner, on the emulators with the throwaway user's credentials handed by the script (WORKFLOW.md § 3,
  obligation 5): looks at the empty Panoramica at 1440 and at 390. On production his own account shows nothing
  new: expected.
- G. The throwaway user and its documents deleted through the emulator's REST API; the script deleted.

## 8. Putting it into service

No rule, no index (an equality filter with `limit(1)` needs none), no backfill: a stored summary of version 27 is
stale by its version and recomputes on its next read. Measure: `npm run perf:budget` (`/dashboard` inside its
ceiling), then `npm run mobile:census -- --email=census@example.com` and `npm run mobile:budget` on the same :3200
build — expected unchanged, the census account is populated; the census refuses days 1–4 and the last day of the
month. Phases A–E in the session, phase F by the owner on the emulators; once F is closed and the commit is in
`develop`, the owner opens the PR `develop` → `main` (index § 8 rule 14); his look at production follows the
merge.

## 9. Documentation

- `doc/guide/panoramica.md` — § The materialized summary: the five flags, the fourth settled read that writes
  `hasExpenses`, «absent = unknown», source version 28; § Per-page blind spots: line 343 corrected (§ 4.6); the
  line that lists the coupon cleanup among the writers that delete rows corrected (since 2026-11-24 only the
  final-premium cleanup deletes one); new lines: a test snapshot counts in `snapshotCount`; deleting the last row
  sends `hasExpenses` back to false; the dummy generator (dev only) invalidates nothing; an instrument created and
  never bought keeps the measured zero; a loan is never the first instrument and a current account in the red is
  held (decision 117); an account that deleted every instrument keeps today's verdict. § Files:
  `lib/utils/primiPassi.ts`.
- `doc/guide/stati.md` — one line under «nothing recorded»: the Panoramica's three sentences and their gate.
- AGENTS.md § 3 — the stubs of the guides touched rewritten at equal or shorter length.
- CLAUDE.md — the Panoramica line unchanged; the «Latest» entry REPLACED whole (the date, this spec in one
  sentence, «Open: doc/esperienza/ (README § 6)», «Next: the retirement of ESP-01»); its length in characters,
  counted with `node`, goes in the session's summary (index § 8 rule 10).
- `Draft Release Temp.md` — one entry prepended in `## 🔧 Improvements`, in the file's form: «**Panoramica — un
  account nuovo non legge più zeri** — Without an instrument the Panoramica says «Non hai ancora registrato nessuno
  strumento.» and the Cashflow tile «Nessun movimento registrato.» instead of 0,00 €.»
- `doc/esperienza/README.md` § 6 — the row of 01 to `implemented`.
- PRODUCT.md and README.md: not here (the tile is ESP-03's; PRODUCT.md:44 is rewritten there).

## 10. Declared out of scope

- The tile «Primi passi», the storage and the button of its dismissal, the wiring of its end after three
  snapshots (the rule is written here, § 4.2), the phone composition of an untouched account → ESP-03.
- The path `/dashboard/primi-passi` → ESP-02.
- Buttons and links on the empty states of Tracciamento, Rendimenti, Hall of Fame and Allocazione → ESP-04.
- «Nessun dato questo mese.» reworded as a failed read (`describeReadFailure`) → not planned; the branch and its
  true cause are documented in `doc/guide/panoramica.md` § Per-page blind spots by this spec.
- «Aggiungi asset per iniziare.» on «Asset principali» and «Composizione» → not planned (adopted choice f).
- Patrimonio's own page on an empty account → not planned: its «Strumenti» tile already owns the absence and its
  button.
- The cron writing a 0 € snapshot for an account with only empty instruments → not planned; the step's rule
  (decision 12) ignores it.

## 11. The prompt that implements it

```
Ciao, in questa sessione vorrei implementare la spec doc/esperienza/ESP-01-primi-passi-segnale.md

Contesto, prima di toccare qualsiasi file (le regole del repo cambiano il modo di lavorare):
- Leggi WORKFLOW.md (regole di sessione e di collaudo; l'ultima sezione dice come si
  applicano in questo repo)
- Leggi AGENTS.md (pattern, convenzioni, gotcha)
- CLAUDE.md (l'indice: che cos'è e dove sta ogni cosa, lo stato corrente) è già nel
  contesto: usalo per trovare la guida giusta
- Leggi la spec per intero e l'indice della serie doc/esperienza/README.md (decisioni, contratti
  condivisi, regole della serie)
- Leggi doc/guide/panoramica.md, doc/guide/stati.md, doc/guide/cache-persistita.md,
  doc/guide/server.md, doc/guide/velocita.md, doc/guide/prima-schermata.md,
  doc/guide/e2e-emulatori.md e doc/guide/e2e-playwright.md PRIMA di scrivere codice in quei domini
- Tocca la UI: leggi DESIGN.md (The Absence-Has-Three-Names Rule, The First-Screen Rule) e PRODUCT.md
  prima di disegnare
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

Implementa la spec così com'è scritta, nell'ordine: il tipo e il servizio del payload con la versione
28 (§ 4.1; S1–S3), lib/utils/primiPassi.ts (§ 4.2, il codice è già scritto:
copialo; U1–U4), il verdetto e quello dell'Assistente (§ 4.3; U5, U7), la tessera Patrimonio (§ 4.4;
D1), la tessera Cashflow e le due letture chiuse della sua riga (§ 4.5; U6), i commenti e le righe di guida del § 4.6, i tre test e2e (P1–P3), perf:budget, mobile:census
e mobile:budget, i documenti del § 9 e la riga 01 di doc/esperienza/README.md § 6 a `implemented`.
OGNI test del § 6 va visto rosso con la sua mutazione prima di tenerlo.

Fermati e chiedimi se: readOverviewInputs non ha più la forma descritta al § 4.1 (un Promise.all con
un Promise.allSettled di tre letture); un writer di `expenses` non invalida il riepilogo della
Panoramica, oltre ai due già dichiarati al § 4.1 (la pulizia del premio finale di dividendService e i
generatori dummy); describeSavedSoFar non esiste più in overviewNarrative.ts; mobile:budget diventa rosso
(l'account del censimento è popolato: qui non deve cambiare nulla); un tetto di perf:budget si
alzerebbe di più di 1 KB gz.

Collaudo: § 7, fasi A–E e G in questa sessione sugli emulatori, con l'utente usa e getta; la fase F è
mia. Un branch, un commit, solo dopo il mio OK con il riassunto del diff. SESSION_NOTES.md non si
committa. Chiusa la fase F e con il commit in develop, ricordami la PR develop → main (regola
dell'indice § 8).

Oltre ad automatizzare le fasi A–E del collaudo, automatizza anche la F, il giro guidato di
WORKFLOW.md § 3, sul mirror: all'inizio della sessione, prima di toccare il codice, cattura sulla
base di partenza le schermate di ciò che cambierà; a lavoro finito ricatturale identiche, con le
fixture ancora vive. Poi dammi l'esito del collaudo in un artifact che spieghi il collaudo fase per
fase e, per ogni schermata, mostri il prima e il dopo come una coppia: al clic si aprono insieme a
schermo intero, alla stessa scala, con un cursore da trascinare per confrontarle e la barra
spaziatrice per alternarle sullo stesso punto.
```

Model: **Opus 5.5**, effort **medium** — an M spec, but it lays a shared contract (the payload's flags and
`primiPassi.ts`, read by ESP-02 and ESP-03) and bumps the summary's source version. Estimated size: M (one
new module, about twelve files touched, 14 tests).
