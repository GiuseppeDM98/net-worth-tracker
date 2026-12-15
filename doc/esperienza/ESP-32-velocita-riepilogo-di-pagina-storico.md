# ESP-32 — Storico answers from a page summary kept by the server (the shared contract «a page summary»)

> Series `doc/esperienza/` (index: [README.md](README.md)). Depends on ESP-29 (Storico's files: the plot on demand),
> on ESP-14 and ESP-20 (the same page: the month notes, the composed verdict) and on ESP-22. Written on 2026-12-05; every `file:line` is cited @ a17ae44d. Owner's point 2 (Velocità), move 2
> «the server prepares what the first screen shows»; **decision 65** (a server summary only for Storico and
> Analisi). It introduces the contract ESP-33 reuses (index § 7 «A page summary»). The «before» is the photograph
> `perf/misure/2026-12-05-a17ae44d/` (`tempi-4g-lento.json`, `tempi-4g-buono.json`).

## 1. The problem today (evidence on the code)

- **Storico is the slowest first figure of the app**: on `4g-lento` 19285 ms after navigation, 13461 ms after
  Auth (5824); on `4g-buono` 8330 (6882 after Auth). Panoramica, fed by a summary the server keeps, prints 383 ms
  after Auth on the same link.
- **Six whole reads gate the page** (`app/dashboard/history/page.tsx:189-202`, skeleton 489–496): every
  snapshot, every asset, the settings, every expense ever recorded, the whole ledger, every pension
  contribution.
- **The first screen needs all six at every width**: the verdict, the header and Evoluzione read the snapshots
  alone (264–290), but the strip's «Risparmio {anno}» cell on a phone (405–413) and the Driver tile at 1440
  need the expenses, the ledger, the assets, the contributions and the settings (`driverContext`, 299–312).
- **The materialised summary exists for one page only and is not reusable**: `isSummaryStale` (505–524) and
  `persistSummaryAfterResponse` (609–644) of `lib/services/dashboardOverviewService.ts` are private and
  hard-wired to the overview's collection, version and TTL
  (`lib/services/dashboardOverviewConstants.ts:1,69,76`); the two invalidation helpers write one collection
  (`lib/services/dashboardOverviewInvalidation.server.ts:13-30`).
- **Four writers of Storico's inputs mark nothing stale**: a snapshot's note
  (`lib/services/snapshotService.ts:147-185`), `cashflowHistoryStartYear` (absent from
  `settingsAffectDashboardOverview`, `lib/services/assetAllocationService.ts:14-26`), the cleanup of a final
  premium that deletes its expense (`lib/services/dividendService.ts:558-580`), the dummy snapshots
  (`lib/services/dummySnapshotGenerator.ts:233-240`, `lib/services/dummyDataService.ts:91-110`).

## 2. Goal and acceptance criteria

| Storico, first figure, first visit | Today | Expected | Bound |
| --- | --- | --- | --- |
| `4g-lento`, summary fresh | 19285 ms (Auth + 13461) | Auth + ≈ 400–1000 ms | ≤ Auth + 1500 ms |
| `4g-lento`, summary stale (recompute) | — | Auth + ≈ 1500–3000 ms | ≤ Auth + 4000 ms |
| `4g-buono`, summary fresh | 8330 ms (Auth + 6882) | Auth + ≈ 300–600 ms | ≤ Auth + 900 ms |
| `4g-buono`, summary stale (recompute) | — | Auth + ≈ 800–1800 ms | no bound: measured and written in the README |
| `4g-lento` / `4g-buono`, the page's own figures (`skeletonGone`) | 19285 / 8330 ms | unchanged | ≤ today + 300 ms |

The first figure is the harness's `data` mark. The bounds hold with the shell's prefetch as it is today (it
shares the link with the summary's request until ESP-37) and are judged on the emulators; production's
`Server-Timing` is a reading without a threshold (§ 8).

1. `lib/server/materializedSummary.ts` holds the stale rule and the write-after-response for any summary; the
   overview runs on it with its tests unchanged. Proof: U1, U2.
2. `GET /api/history/summary?userId=` answers the first screen of Storico for the owner or a member of the
   account, 401 without a token, 403 for anyone else. Proof: U5.
3. While its own six reads are loading, Storico shows the header's line, the verdict, the strip (said, not
   pressable) and Evoluzione from the summary, over the skeleton of the rest; when the reads land, the page's
   own values replace them and are the same figures. Proof: U3, X1.
4. With the reads already in the browser (a second access), the summary is not requested. Proof: X1.
5. Every invalidation of the overview marks every page summary of the owner; the four writers of § 1 invalidate.
   Proof: U6, U7 (the dummy data's two writers included).
6. The summary's collection is copied and removed by the mirror. Proof: U9.
7. The bounds of the table. Proof: phase A.

## 3. Decisions

**Owner's.** 65 — a server summary for Storico and Analisi only.

**Adopted, reversible.**
(a) **One summary document per page and owner**, a collection per page (`storicoSummaries/{uid}`), Admin only:
no rules block (the catch-all of `firestore.rules:364-366` denies it), no index (read by id).
(b) **The payload is what the page's own pure builders return** for the verdict, the strip and THE tile — the
server calls the same functions on the same rows; no figure is computed twice in two ways.
(c) **The page uses the summary only while its own reads are loading**; it is not persisted and never replaces
a value the page computed.
(d) **One invalidation for every summary**: the two existing helpers keep their names and mark every kind of
`PAGE_SUMMARY_KINDS`. A writer never chooses which page it touches; the cost is a recompute that was not
strictly needed.
(e) **The same freshness rule as the overview**: version, no `invalidatedAt`, the same Italian day, 6 hours.
(f) A recompute reads the whole cashflow on the server (Admin, same region as the database): once per day and
after a write, only when Storico is opened cold.
(g) `VerdictStrip` without `onOpen` renders its figures as text: in the summary stage the sections a cell opens
do not exist yet.

**Overturned.** Nothing.

## 4. Solution

### 4.1 `lib/services/pageSummaryKinds.ts` (new — constants only, importable by client and server)

```ts
import {
  DASHBOARD_OVERVIEW_SOURCE_VERSION,
  DASHBOARD_OVERVIEW_SUMMARY_COLLECTION,
  DASHBOARD_OVERVIEW_SUMMARY_TTL_MS,
} from '@/lib/services/dashboardOverviewConstants';

/** A materialised summary the server keeps for one page of one owner (doc id = owner uid). */
export interface PageSummaryKind {
  /** Firestore collection, Admin only. A new one is added to scripts/mirrorCollections.ts too. */
  collection: string;
  /** Bumped whenever the stored payload's shape or the meaning of a figure changes. */
  sourceVersion: number;
  /** The safety net for an input no invalidation sees. */
  ttlMs: number;
  /** For the logs. */
  label: string;
}

export const OVERVIEW_SUMMARY_KIND: PageSummaryKind = {
  collection: DASHBOARD_OVERVIEW_SUMMARY_COLLECTION,
  sourceVersion: DASHBOARD_OVERVIEW_SOURCE_VERSION,
  ttlMs: DASHBOARD_OVERVIEW_SUMMARY_TTL_MS,
  label: 'dashboardOverviewService',
};

/** 1 (2026-12): the first screen of Storico — header line, verdict, strip, Evoluzione. */
export const STORICO_SUMMARY_SOURCE_VERSION = 1;

export const STORICO_SUMMARY_KIND: PageSummaryKind = {
  collection: 'storicoSummaries',
  sourceVersion: STORICO_SUMMARY_SOURCE_VERSION,
  ttlMs: DASHBOARD_OVERVIEW_SUMMARY_TTL_MS,
  label: 'storicoSummaryService',
};

/** Every summary an invalidation marks stale. A new page summary joins here — nowhere else. */
export const PAGE_SUMMARY_KINDS: readonly PageSummaryKind[] = [OVERVIEW_SUMMARY_KIND, STORICO_SUMMARY_KIND];
```

### 4.2 `lib/server/materializedSummary.ts` (new)

```ts
import { after } from 'next/server';
import { adminDb } from '@/lib/firebase/admin';
import type { PageSummaryKind } from '@/lib/services/pageSummaryKinds';
import { getItalyDateIso, toDate } from '@/lib/utils/dateHelpers';

type StoredDate = FirebaseFirestore.Timestamp | Date | string;

export interface StoredPageSummary<Payload> {
  userId: string;
  payload: Payload;
  updatedAt: StoredDate;
  computedAt: StoredDate;
  sourceVersion: number;
  invalidatedAt?: StoredDate | null;
  lastInvalidationReason?: string | null;
  debug?: Record<string, number>;
}

export function normalizeSummaryDate(value: unknown): Date {
  return toDate(value as Parameters<typeof toDate>[0]);
}

/**
 * Whether a stored summary may be served at `now`: it has a payload, it was written by this version of
 * the code, nothing invalidated it, it was computed on this Italian day and less than the kind's TTL
 * ago. The day test is the one no invalidation can replace: a payload reads «today», and nothing
 * writes when midnight passes.
 */
export function isPageSummaryStale(summary: StoredPageSummary<unknown>, kind: PageSummaryKind, now: Date): boolean {
  if (!summary.payload || !summary.computedAt) return true;
  if (summary.sourceVersion !== kind.sourceVersion) return true;
  if (summary.invalidatedAt) return true;
  const computedAt = normalizeSummaryDate(summary.computedAt);
  if (getItalyDateIso(computedAt) !== getItalyDateIso(now)) return true;
  return now.getTime() - computedAt.getTime() > kind.ttlMs;
}

/** The stored summary and the write time of the read that found it (the precondition of the rewrite). */
export async function readPageSummary<Payload>(
  kind: PageSummaryKind,
  userId: string,
): Promise<{ summary: StoredPageSummary<Payload> | null; readUpdateTime: FirebaseFirestore.Timestamp | null }> {
  const doc = await adminDb.collection(kind.collection).doc(userId).get();
  if (!doc.exists) return { summary: null, readUpdateTime: null };
  return { summary: (doc.data() as StoredPageSummary<Payload> | undefined) ?? null, readUpdateTime: doc.updateTime ?? null };
}

/** gRPC codes of a precondition the summary write lost: something wrote the document after our read. */
const LOST_WRITE_RACE_CODES = new Set([6 /* ALREADY_EXISTS */, 9 /* FAILED_PRECONDITION */]);

/**
 * Persists a recomputed summary AFTER the response is sent, and only if nothing touched the document
 * since the read that found it stale: an invalidation landing during the recompute must survive it
 * (`lastUpdateTime` for an existing document, `create` for a missing one).
 */
export function persistPageSummaryAfterResponse<Payload>(
  kind: PageSummaryKind,
  userId: string,
  summaryDoc: StoredPageSummary<Payload>,
  readUpdateTime: FirebaseFirestore.Timestamp | null,
): void {
  after(async () => {
    const summaryRef = adminDb.collection(kind.collection).doc(userId);
    try {
      if (readUpdateTime) {
        await summaryRef.update({ ...summaryDoc }, { lastUpdateTime: readUpdateTime });
      } else {
        await summaryRef.create(summaryDoc);
      }
    } catch (error) {
      const code = (error as { code?: unknown } | null)?.code;
      if (typeof code === 'number' && LOST_WRITE_RACE_CODES.has(code)) {
        console.info(`[${kind.label}] Summary changed during the recompute, not persisted:`, userId);
        return;
      }
      console.warn(`[${kind.label}] Failed to persist materialized summary:`, error);
    }
  });
}

/** Marks every page summary of the owner stale. Never throws: a failed mark is logged, the write stands. */
export async function markPageSummariesStale(kinds: readonly PageSummaryKind[], userId: string, reason: string): Promise<void> {
  await Promise.all(
    kinds.map(async (kind) => {
      try {
        await adminDb
          .collection(kind.collection)
          .doc(userId)
          .set({ userId, sourceVersion: kind.sourceVersion, invalidatedAt: new Date(), lastInvalidationReason: reason }, { merge: true });
      } catch (error) {
        console.warn(`[${kind.label}] Failed to mark summary stale:`, error);
      }
    }),
  );
}
```

### 4.3 The overview on the generic module

In `lib/services/dashboardOverviewService.ts`: `StoredDashboardOverviewSummary` (64–76) becomes
`StoredPageSummary<Omit<DashboardOverviewPayload, 'freshness'>>`; `isSummaryStale` (505–524),
`LOST_WRITE_RACE_CODES` and `persistSummaryAfterResponse` (609–644) are deleted, their callers use
`isPageSummaryStale(summary, OVERVIEW_SUMMARY_KIND, now)` and
`persistPageSummaryAfterResponse(OVERVIEW_SUMMARY_KIND, userId, …, readUpdateTime)`; `getDashboardOverview`
(714–738) reads through `readPageSummary`. The comment of 500–504 moves to the generic function. The log lines
keep their text (`[dashboardOverviewService] …`): the tests of `__tests__/dashboardOverviewService.test.ts:791-823`
read them.

`lib/services/dashboardOverviewInvalidation.server.ts`: the body becomes
`await markPageSummariesStale(PAGE_SUMMARY_KINDS, userId, reason);`; the header says «every page summary of the
owner». The name stays (nine server writers and the invalidate route call it; nine client writers reach it
through the client helper). The client helper and the POST route are unchanged: they
reach this function.

### 4.4 `lib/server/pageSummaryReads.ts` (new)

`getAssetsForUser`, `getSnapshotsForUser`, `getSettingsForUser` move here verbatim from
`dashboardOverviewService.ts` (93–170), exported; the overview imports them. New beside them:

```ts
/** Every expense of the owner, newest first — the whole collection, for a summary that splits every year. */
export async function getAllExpensesForUser(userId: string): Promise<Expense[]> {
  const snapshot = await adminDb.collection('expenses').where('userId', '==', userId).orderBy('date', 'desc').get();
  return snapshot.docs.map((doc) => {
    const data = doc.data();
    return { id: doc.id, ...data, date: toDate(data.date), createdAt: toDate(data.createdAt), updatedAt: toDate(data.updatedAt) };
  }) as Expense[];
}
```

(the row mapper of `getExpensesForMonth`, 172–194; the index `userId` + `date desc` is the one the client's
`getAllExpenses` already uses).

### 4.5 `lib/utils/storicoFirstScreen.ts` (new, pure)

```ts
/** What Storico shows before its own reads land: plain JSON, built by the page's own functions. */
export interface StoricoFirstScreen {
  /** `describeStoricoHeader(growth)`. */
  headerDescription: string | undefined;
  verdict: PageVerdictModel;
  /** `selectStoricoStrip(…)`; empty with fewer than two snapshots. */
  strip: StripFigure[];
  /** Evoluzione's props; null with no snapshot (the verdict alone, the page's empty branch). */
  evoluzione: { aside: string; reading: Narrative | null; growth: GrowthSummary; pace: GrowthPace; points: EvolutionPoint[]; noteCount: number } | null;
}

/** The values the first screen is composed from — the page computes them in its memos, the server here. */
export interface StoricoFirstScreenParts {
  growth: GrowthSummary | null;
  moves: MonthlyMoves;
  ath: AllTimeHigh | null;
  pace: GrowthPace;
  lastDoublingEnd: DoublingMilestone['endDate'] | null;
  evolutionPoints: EvolutionPoint[];
  noteCount: number;
  featuredDriverYear: { row: YearlyGrowthDrivers; isRunning: boolean } | null;
}

export interface StoricoFirstScreenInputs {
  snapshots: MonthlySnapshot[];
  expenses: Expense[];
  transactions: AssetTransaction[];
  assets: Asset[];
  pensionContributions: PensionContribution[];
  settings: Pick<AssetAllocationSettings, 'cashflowHistoryStartYear' | 'pensionReturnStartMonth'> | null;
  /** The request's instant: which year is running, which rows are still in calendar. */
  now: Date;
}

/** `DEFAULT_CASHFLOW_START_YEAR` of the page (155) moves here and the page imports it. */
export const DEFAULT_CASHFLOW_START_YEAR = 2025;

export function computeStoricoFirstScreenParts(inputs: StoricoFirstScreenInputs): StoricoFirstScreenParts {
  const ordered = sortSnapshots(inputs.snapshots);
  const growth = summarizeGrowth(ordered);
  const lastDoubling = prepareDoublingTimeData(ordered, 'geometric').milestones.at(-1) ?? null;
  const startYear = inputs.settings?.cashflowHistoryStartYear ?? DEFAULT_CASHFLOW_START_YEAR;
  const driverContext: GrowthDriverContext = {
    expenses: inputs.expenses,
    transactions: inputs.transactions,
    assets: inputs.assets,
    pension: { contributions: inputs.pensionContributions, startMonth: resolvePensionReturnStart(inputs.pensionContributions, inputs.settings?.pensionReturnStartMonth) },
    today: inputs.now,
  };
  const driverYears = selectDriverYears(buildYearlyGrowthDrivers(ordered, driverContext), startYear);
  return {
    growth,
    moves: summarizeMonthlyMoves(ordered),
    ath: summarizeAllTimeHigh(ordered),
    pace: summarizeGrowthPace(ordered),
    lastDoublingEnd: lastDoubling ? lastDoubling.endDate : null,
    evolutionPoints: withMonthDeltas(prepareNetWorthHistoryData(ordered)),
    noteCount: ordered.filter((s) => s.note && s.note.trim() !== '').length,
    featuredDriverYear: resolveFeaturedDriverYear(driverYears, getItalyMonthYear(inputs.now).year),
  };
}

export function composeStoricoFirstScreen(parts: StoricoFirstScreenParts): StoricoFirstScreen {
  const { growth, moves, ath, pace, featuredDriverYear } = parts;
  const strip =
    growth && growth.snapshotCount >= 2
      ? selectStoricoStrip({
          pace,
          featured: featuredDriverYear,
          ledger: featuredDriverYear ? buildDriverLedger(featuredDriverYear.row) : [],
          window: featuredDriverYear?.isRunning ? describeRunningWindowShort(featuredDriverYear.row) : null,
        })
      : [];
  return {
    headerDescription: describeStoricoHeader(growth),
    verdict: buildStoricoVerdict({ growth, moves, pace, lastDoubling: parts.lastDoublingEnd }),
    strip,
    evoluzione: growth
      ? { aside: describeEvolutionAside(growth), reading: describeEvolution({ ath, moves }), growth, pace, points: parts.evolutionPoints, noteCount: parts.noteCount }
      : null,
  };
}
```

`DoublingMilestone` is `types/assets.ts:793`; `YearlyGrowthDrivers` is imported from `@/lib/utils/growthDrivers`
(103: what `buildYearlyGrowthDrivers` returns; no alias is declared). `getItalyMonthYear` takes
the date (`lib/utils/dateHelpers.ts:110`).

**The composer now runs on the server (UTC) too**: `lib/utils/pensionReturn.ts › valueEffectMonth` (214–217) and
`resolvePensionReturnStart` (336) read the month with `getItalyMonthYear(date)` in place of
`getFullYear()`/`getMonth()` — a contribution dated at the Italian midnight of the 1st would fall in the month
before on the server, and the summary's Driver cell would differ from the page's.
`__tests__/pensionReturn.test.ts` gains the case (a date at 23:30 UTC of a month's last day → the NEXT month's
key), red under `TZ=UTC` without the change. The Admin readers return rows in another order than the browser's:
no function of the composer depends on it, and U3 composes twice with the contributions and the trades reversed.

**The page calls `composeStoricoFirstScreen` too**: `verdict` (279), `strip` (405–413), the header's
description (465) and Evoluzione's `aside`/`reading` (566–567) become fields of
`const firstScreen = useMemo(() => composeStoricoFirstScreen({ growth, moves, ath, pace, lastDoublingEnd:
lastDoubling ? lastDoubling.endDate : null, evolutionPoints, noteCount: notes.length, featuredDriverYear }),
[…])` — its memos stay as they are and feed it, so nothing is computed twice.

### 4.6 `lib/services/storicoSummaryService.ts` (new, server)

```ts
export type StoricoSummaryPayload = StoricoFirstScreen & {
  freshness: { source: 'materialized_summary' | 'live_recompute'; computedAt: string; sourceVersion: number };
};

export async function getStoricoSummary(userId: string, options: { now?: Date; timing?: ServerTimingRecorder } = {}): Promise<StoricoSummaryPayload> {
  const { now = new Date(), timing } = options;
  const { summary, readUpdateTime } = await readPageSummary<StoricoFirstScreen>(STORICO_SUMMARY_KIND, userId);
  timing?.mark('db');
  if (summary && !isPageSummaryStale(summary, STORICO_SUMMARY_KIND, now)) {
    timing?.mark('compute');
    return { ...summary.payload, freshness: { source: 'materialized_summary', computedAt: normalizeSummaryDate(summary.computedAt).toISOString(), sourceVersion: STORICO_SUMMARY_SOURCE_VERSION } };
  }

  // ONE round of reads, every one required: a first screen with a missing input is not served.
  const [snapshots, assets, settings, expenses, transactions, pensionContributions] = await Promise.all([
    getSnapshotsForUser(userId),
    getAssetsForUser(userId),
    getSettingsForUser(userId),
    getAllExpensesForUser(userId),
    getAssetTransactionsAdmin(userId),
    getPensionContributionsAdmin(userId),
  ]);
  timing?.mark('db');
  const payload = composeStoricoFirstScreen(computeStoricoFirstScreenParts({ snapshots, expenses, transactions, assets, pensionContributions, settings, now }));
  timing?.mark('compute');

  persistPageSummaryAfterResponse(STORICO_SUMMARY_KIND, userId, {
    userId,
    // Firestore refuses `undefined`: the header's line of an empty account is absent, not undefined.
    payload: removeUndefinedDeep(payload),
    updatedAt: now,
    computedAt: now,
    sourceVersion: STORICO_SUMMARY_SOURCE_VERSION,
    invalidatedAt: null,
    lastInvalidationReason: null,
    debug: { snapshotCount: snapshots.length, expenseCount: expenses.length },
  }, readUpdateTime);

  return { ...payload, freshness: { source: 'live_recompute', computedAt: now.toISOString(), sourceVersion: STORICO_SUMMARY_SOURCE_VERSION } };
}
```

`getAssetTransactionsAdmin` and `getPensionContributionsAdmin` are the readers the overview's
`readOverviewInputs` already uses (568–591).

### 4.7 `app/api/history/summary/route.ts` (new)

The overview's route (`app/api/dashboard/overview/route.ts:27-53`) copied for this service: `userId` from the
query, `requireFirebaseAuth(request)`, `assertCanAccessAccount(decodedToken, userId)`, `getStoricoSummary(userId,
{ timing })`, `NextResponse.json(payload)` with the `Server-Timing` header and `Cache-Control: private,
no-store`; an `ApiAuthError` through `getApiAuthErrorResponse`, anything else 500 `{ error: 'Failed to fetch
history summary' }`. No fallback to the token's uid, ever.

### 4.8 The browser

- `lib/query/queryKeys.ts`: `history: { summary: (userId: string) => ['history', 'summary', userId] as const }`.
  Not in `PERSISTED_QUERY_PREFIXES`.
- `lib/hooks/useStoricoSummary.ts` (new): `useQuery({ queryKey: queryKeys.history.summary(userId ?? ''),
  enabled: !!userId && enabled, staleTime: 60_000, retry: false, queryFn })`, the fetch through
  `authenticatedFetch('/api/history/summary?userId=…')` as `useDashboardOverview` does; a failed request is no
  error for the page (the skeleton stays until the reads land).
- `components/ui/verdict-strip.tsx`: `onOpen` optional (`eyebrows` already is); without `onOpen` a cell is a
  `div` with the same classes, no `active:`/focus styles and no `sr-only` «, apre …» (it opens nothing).
- `app/dashboard/history/page.tsx`:
  `const summaryQuery = useStoricoSummary(ownerId, loading);` after `composeReadState` (199–202);
  `reloadData` (213–225) also invalidates `queryKeys.history.summary(ownerId)`.
  The loading branch (489–496) becomes: with `summaryQuery.data` — the header with
  `description={summary.headerDescription}`, then the stage of the ready render (`STAGE_WRAPPER_CLASS`,
  `STAGE_CLASS`, the verdict's cell) holding `<PageVerdict verdict={summaryClosedVerdict} ariaLabel="Verdetto sullo
  storico" strip={<VerdictStrip figures={summary.strip} />} restCollapse={restCollapse} />` — the stage composes
  as the ready render does, `const summaryClosedVerdict = composeClosedVerdict(summary.verdict, summary.strip);`,
  and passes the controller's `sections.collapse(VERDICT_REST_SECTION)`, computed before the early returns:
  below `desktop:` the lead stands alone over «Il perché» as in the ready render, and a rest opened during the
  summary stage stays open when the reads land — and the grid wrappers
  (`COMPACT_GRID_WRAPPER_CLASS`, `COMPACT_GRID_CLASS` + `desktop:grid-rows-[1fr_auto]`) holding: the lead cell
  of 561 with `<EvoluzioneTile id={STORICO_EVOLUZIONE_ID}
  liftedFigures={[...liftedBlocks(summary.strip, STORICO_EVOLUZIONE_ID).filter(isEvoluzioneLiftedBlock),
  ...(splitVerdict(summaryClosedVerdict).lead.length > 0 ? (['growth', 'cagr'] as const) : [])]}
  {...summary.evoluzione} onAddNote={() => {}} disabled />` (the ready render's formula; no `monthNoteLegend`,
  and the server's points carry no `monthNote`: the AI's month notes are a read of their own, `useMonthNotes`,
  and arrive with the page, whose own call of `composeStoricoFirstScreen` keeps feeding
  `withMonthNotes(withMonthDeltas(…), monthNoteViews)`); a cell `desktop:col-span-4 desktop:row-start-1` with `<TileGridSkeleton verdict={false} cells={[{ span:
  12, lines: 7 }, { span: 12, lines: 12 }]} />`; a cell `col-span-full` with `<TileGridSkeleton verdict={false}
  cells={[{ span: 8, lines: 9 }, { span: 12, lines: 6 }]} />`. Without `summaryQuery.data`: today's skeleton.
  With `summary.evoluzione === null` (no snapshot) the summary stage is the page's empty branch: the header,
  `<PageVerdict verdict={summary.verdict} ariaLabel="Verdetto sullo storico" />` and nothing else — no grid
  wrappers, no skeleton cells.
  The summary stage's `STAGE_CLASS` div takes `ref={stageRef}` (the callback ref re-attaches when the ready branch
  mounts its own stage; one branch renders at a time) and its two skeleton cells sit inside a
  `<div className={INDEX_CLASS}>`: in landscape the verdict and Evoluzione keep the left column and the skeleton
  the index's place.

### 4.9 The invalidations that were missing

- `updateSnapshotNote` (`snapshotService.ts:147-185`): after the write,
  `await invalidateDashboardOverviewSummary(userId, 'snapshot_note_updated');`.
- `settingsAffectDashboardOverview` (`assetAllocationService.ts:14-26`): add
  `'cashflowHistoryStartYear' in settings`; its comment says the predicate now covers every page summary.
- `deleteUpcomingFinalPremiumForAsset` (`dividendService.ts:558-580`): when the batch deleted at least one
  linked expense, `await invalidateDashboardOverviewSummaryServer(userId, 'final_premium_expense_removed');`.
- `generateDummySnapshots`: the client helper after its write loop (`dummySnapshotGenerator.ts:235-240`: one
  `setDoc` per snapshot, no batch); `deleteAllDummyData`: after its batches. Reasons `'dummy_snapshots_created'`,
  `'dummy_data_deleted'`.

### 4.10 Tooling

- `scripts/mirrorCollections.ts` (10): `'storicoSummaries'` joins `PER_USER_DOCS`; `scripts/mirrorProdAccount.mts`
  (86) skips it beside `dashboardOverviewSummaries` (recomputed by the app, never copied from production);
  `scripts/seedCensusE2E.mts` (77) adds it to its own `PER_USER_DOCS`, so every census seed deletes it;
  `scripts/seedDemoAccount.mts` (since 2026-12-07) deletes every per-account document of the lists of
  `scripts/mirrorCollections.ts` for the demo uid, so the `PER_USER_DOCS` entry above is what clears the demo's
  summary at each reseed — no line of its own.
- The measure: `perf/misure/<date>-<commit>/misura.mjs` is a copy of the photograph's script whose seed and
  unseed (185, 202) also delete `storicoSummaries/{uid}`; a flag `--summary=fresh|stale` (default `stale`: the
  document deleted before each run; `fresh`: one warm-up request before the timed run); for `storico` the copy
  keeps `ready: ['h1', 'data']` as the first figure, then also waits for `skeletonGone` (up to
  `SETTLE_TIMEOUT_MS`) before reading the marks, so each run records both the summary's figure and the instant
  the page's own reads land. The later speed sessions copy THIS script, the most recent one (index § 7, C27).

## 5. Constraints and traps

- **Security**: the route authorises the OWNER id of the query against the token with `assertCanAccessAccount`
  (doc/guide/server.md:12-15); the summary is written and read with the Admin SDK only; the response is
  `private, no-store`; nothing of the payload is logged.
- **The payload must be plain JSON and free of `undefined`**: Firestore refuses `undefined`, and `after()`
  would only log the failed write — the summary would be recomputed at every request. `removeUndefinedDeep`
  before the write, U3 for the round trip.
- **`now` is one instant per request**, passed down: the composer never reads the clock.
- **A bump of `STORICO_SUMMARY_SOURCE_VERSION`** whenever `StoricoFirstScreen`, the verdict's words or a strip
  cell change: a stored summary would carry the old ones for up to a day.
- **The summary can be one write behind** only if a writer does not invalidate: a new writer of a snapshot, an
  expense, a trade, a contribution or the two settings owes the helper in the same commit (AGENTS.md:281-284).
  The rename of a sub-category propagated to the instruments at «Salva» (`lib/services/subCategoryRenameService.ts
  › applySubCategoryRenames`, since 2026-12-07) already calls `invalidateDashboardOverviewSummary` (reason
  `'sub_category_renamed'`), so it marks every page summary once § 4.3's helper does.
- **Demo and the shared account**: the route serves whoever `assertCanAccessAccount` admits; the demo account
  reads like any other — a GET, so no `assertNotDemo` (`lib/server/apiAuth.ts`, the guard of the mutating and
  model-call routes since 2026-12-07); it writes nothing (the rules and that guard refuse it), the summary is
  written by the Admin SDK as the overview's is.
- **The overview's tests are the proof of § 4.3**: not one assertion of
  `__tests__/dashboardOverviewService.test.ts` changes.
- **A change to what a composed page shows first** (the summary stage): the settled first screen is the same;
  `mobile:census` and `mobile:budget` green.
- **No owner data in fixtures. No dependency upgrade.**

## 6. Tests per level (each with the mutation that proves it)

| # | File | Asserts | Mutation that must turn it red |
| --- | --- | --- | --- |
| U1 | `__tests__/materializedSummary.test.ts` (new) | `isPageSummaryStale` on a kind with version 3 and TTL 1 h: no payload, another version, `invalidatedAt`, 23:50 yesterday asked at 00:10 (Rome), 61 minutes old → stale; 59 minutes old today → fresh. `persistPageSummaryAfterResponse`: `update` with `lastUpdateTime` when a read time is given, `create` otherwise, only inside `after()`; codes 6 and 9 → `console.info`, another error → `console.warn`. `markPageSummariesStale`: one merge-set per kind with that kind's version; the first kind failing does not stop the second | drop the day test |
| U2 | `__tests__/dashboardOverviewService.test.ts` (unchanged), the existing cases of `__tests__/apiAuthRoutes.test.ts` (unchanged; U5 adds its own) | green | — (the proof of § 4.3 is that no assertion changes) |
| U3 | `__tests__/storicoFirstScreen.test.ts` (new) | on a fixture of 14 snapshots, 2 notes, expenses over two years, 3 trades: `composeStoricoFirstScreen(computeStoricoFirstScreenParts(f))` has `verdict` equal to `buildStoricoVerdict` on the same parts, a strip of two figures whose second label names the running year, `evoluzione.points.length` 14, `noteCount` 2; `JSON.parse(JSON.stringify(x))` equals `removeUndefinedDeep(x)`; the same result with the contributions and the trades in reverse order; no snapshot → `evoluzione` null, `strip` empty; `now` on 1 January 00:30 Rome picks the new year | read `new Date()` instead of `inputs.now` |
| U4 | `__tests__/storicoSummaryService.test.ts` (new; Admin mocked as the overview's test does) | fresh → served with ONE read, `source` `materialized_summary`; stale → six reads in one round, `live_recompute`, the write only in `after()` with the read's `updateTime`; invalidated → recompute; a read failing → the request fails and nothing is written | serve a summary whose `invalidatedAt` is set |
| U5 | `__tests__/apiAuthRoutes.test.ts` (cases added) | `GET /api/history/summary`: no header → 401 and no read; a token of another account → 403; the owner → 200; a member listed in the owner's `account-access` → 200 on the owner's id; `Cache-Control: private, no-store`, `Server-Timing` | drop `assertCanAccessAccount` |
| U6 | `__tests__/pageSummaryInvalidation.test.ts` (new) | `invalidateDashboardOverviewSummaryServer('u1', 'r')` writes `dashboardOverviewSummaries/u1` and `storicoSummaries/u1`, each with its own `sourceVersion` | remove the Storico kind from `PAGE_SUMMARY_KINDS` |
| U7 | `__tests__/settingsRoundTrip.test.ts`, `__tests__/snapshotNoteInvalidation.test.ts` (new), `__tests__/dividendFinalPremiumInvalidation.test.ts` (new), `__tests__/dummyDataInvalidation.test.ts` (new) | `generateDummySnapshots` calls the client helper once after its write loop with `'dummy_snapshots_created'`, `deleteAllDummyData` once after its batches with `'dummy_data_deleted'`; a settings write that changes `cashflowHistoryStartYear` calls the helper; a note written or removed calls it with `'snapshot_note_updated'`; the premium cleanup calls the server helper only when an expense was deleted | drop each call |
| U8 | `__tests__/verdictStripView.test.tsx` (cases added; the component's DOM test) | without `onOpen` no `button` is rendered, the figures are and no «, apre …» text is; with it, today's buttons | always render buttons |
| U9 | `__tests__/mirrorCollections.test.ts` (case added) | every `collection` of `PAGE_SUMMARY_KINDS` is in `PER_USER_DOCS` | remove `'storicoSummaries'` |
| X1 | `e2e/history.summary.spec.ts` (new, 1440) and `e2e/history.summary.mobile.spec.ts` (new, 390); each test first deletes `storicoSummaries/{uid}` through the emulator's Admin REST (as `e2e/daily-snapshots.rules.spec.ts` deletes `dashboardOverviewSummaries/{uid}`), so the first request recomputes on the data the page reads | at 1440: cold (no persisted cache), the six Firestore reads held: the verdict's headline and Evoluzione's figure are on screen, the «Nota» action is disabled; the verdict's text is recorded; released → the same text; warm (persisted cache): no request to `/api/history/summary`. At 390: the same hold, the strip's figures are not buttons; released → they are | `useStoricoSummary(ownerId, false)` (the held stage shows the skeleton only); `onOpen` required again (buttons while held) |
| X2 | `e2e/history.summary.spec.ts` | a note saved, the persisted cache cleared, the page reloaded with the reads held → Evoluzione from the summary shows the «con nota» legend (the invalidation reached the summary) | drop the helper's call from `updateSnapshotNote` |

## 7. Guided verification (WORKFLOW.md § 2)

A. `npx tsc --noEmit`, `npm run lint`, Vitest under the three zones, `npx knip`, `npm run build`. Detached:
`npm run perf:build`, `npm run perf:budget -- --dist=.next-perf` (no route above its ceiling), emulators +
`perf:serve` + `e2e:seed:census` + `misura.mjs --step=seed`, then with the copied script
`--step=times --runs=3 --profiles=4g-lento,4g-buono --scenarios=primo,secondo --surfaces=storico,panoramica
--summary=stale --label=esp-32-stale` and the same with `--summary=fresh --label=esp-32-fresh`, `--step=unseed`;
the bounds of § 2; the `Server-Timing` of one recompute (db, compute) copied into the folder's `README.md` with
the table. `mobile:census` + `mobile:budget` green. B. `npx playwright test e2e/history
e2e/mobile-composition.history e2e/overview e2e/bundle.lazy`, headless, in the app's Terminal panel. C. A throwaway Playwright script, production build on
the emulators, `4g-lento`: screenshots of the summary stage and of the settled page at 390, 768, 1024
landscape, 1440 (Evoluzione in the same place); an expense added in Cashflow, Storico opened cold → the strip's
«Risparmio» already counts it; the route called with no token, with another account's token (401, 403); an
empty account (the verdict alone). D. The impeccable detector on the summary stage at 390 and 1440. E.
Keyboard and screen reader: the verdict's section is re-mounted when the reads land — it has no live region, so
nothing is spoken twice (the accessibility tree read before and after); the focus, if it was on the page's
header actions, stays there. F. The owner, in the 390 × 844 window the session opens on the mirror
(`npm run mirror:seed -- <email>`, `mirror:remove` at the end; WORKFLOW.md § 2: his phone cannot reach
emulators bound to 127.0.0.1): Storico cold, then after adding a movement. G. Throwaway scripts deleted; processes stopped by PID; the
mirror removed.

## 8. Putting it into service

No rules deploy (Admin-only collection), no index, no migration: the first request of each owner creates the
document. PR `develop` → `main`; after the deploy the owner opens Storico once on production and reads the
`Server-Timing` of the request in the browser's network panel (a recompute, then a fresh read).

## 9. Documentation

- AGENTS.md (281–284) — the contract «a page summary»: the kinds, the generic module, «a new writer of an input
  owes the invalidation in the same commit», «a new summary = a kind, a pure first-screen module, a service, a
  route, the mirror».
- `doc/guide/storico.md` — § the reads: the summary stage; § Files; § Per-page blind spots — «the first figures
  can be the server's for a moment: same functions, same figures».
- `doc/guide/panoramica.md` (144–176, 345–350) — the overview runs on the generic module; the list of «three writers»
  that do not invalidate (345–348) loses the final-premium cleanup and the dummy data: `migrateAssetLedger` and
  `deleteUpcomingCoupons` stay (two writers). The snapshot note and `cashflowHistoryStartYear` were never in it.
- `doc/guide/server.md` — the route; `doc/guide/cache-persistita.md` — the summary is not persisted;
  `doc/guide/e2e-emulatori.md` — the mirror's collection; `doc/guide/velocita.md` — a row
  on top of the table «Le sessioni della velocità (2026-12)».
- SETUP.md — nothing (no env, no rules). CLAUDE.md — «Latest» replaced; Architecture Snapshot names the page
  summaries. DESIGN.md, README.md — nothing.
- `doc/esperienza/README.md` § 6 — the row of 32 to `implemented`, with the measured afters; § 7 — the contract
  marked «introduced».

## 10. Declared out of scope

- Analisi's summary → ESP-33.
- Summaries for FIRE, Rendimenti, Cashflow, Previdenza: decision 65 («misurato, non scelto»).
- Persisting the summary in the browser; serving Storico's HTML with figures (decision 70: Panoramica only).
- A cron that recomputes summaries ahead of the visit.

## 11. The prompt that implements it

```
Ciao, in questa sessione vorrei implementare la spec doc/esperienza/ESP-32-velocita-riepilogo-di-pagina-storico.md

Contesto, prima di toccare qualsiasi file (le regole del repo cambiano il modo di lavorare):
- Leggi WORKFLOW.md (regole di sessione e di collaudo; l'ultima sezione dice come si
  applicano in questo repo)
- Leggi AGENTS.md (pattern, convenzioni, gotcha)
- CLAUDE.md (l'indice: che cos'è e dove sta ogni cosa, lo stato corrente) è già nel
  contesto: usalo per trovare la guida giusta
- Leggi la spec per intero e l'indice della serie doc/esperienza/README.md (decisioni, contratti
  condivisi, regole della serie)
- Leggi doc/guide/storico.md, doc/guide/panoramica.md e doc/guide/server.md (per intero),
  doc/guide/cache-persistita.md, doc/guide/velocita.md, doc/guide/e2e-playwright.md,
  doc/guide/e2e-emulatori.md e il README di perf/misure/2026-12-05-a17ae44d/ PRIMA di scrivere
  codice in quei domini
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

Due cose PRIMA di scrivere codice. Uno: controlla che ESP-29, ESP-14 e ESP-20 siano implementate e ritirate (le loro
righe non sono più nell'indice § 6; app/dashboard/history/page.tsx disegna `composeClosedVerdict` e
`withMonthNotes`); poi
`npm run perf:build` e `npm run perf:budget -- --dist=.next-perf` su develop: è il tuo «prima»,
tieni l'output. Due: di' che giorno del mese è oggi in Italia (il censimento gira dal 5 al penultimo
giorno) e ricordati che la misura occupa la macchina: dimmi quando stai per lanciarla, niente altro
in esecuzione, la catena staccata e seguita come dice WORKFLOW.md § 3.

Implementa la spec così com'è scritta, un pezzo alla volta, con `npx tsc --noEmit` dopo ognuno: i
tipi e le costanti dei riepiloghi (§ 4.1), `lib/server/materializedSummary.ts` e la Panoramica
portata sopra SENZA toccare un suo test (§§ 4.2, 4.3: i test esistenti verdi sono la prova), i
lettori spostati (§ 4.4), il modulo puro della prima schermata con la pagina che lo chiama (§ 4.5),
il servizio e la route (§§ 4.6, 4.7), la chiave, l'hook e lo stadio della pagina (§ 4.8), le
invalidazioni mancanti (§ 4.9), il mirror e lo script della misura (§ 4.10); poi i test del § 6, la
misura del § 7 A, i documenti del § 9 (il contratto «a page summary» in AGENTS.md) e la riga 32 di
doc/esperienza/README.md § 6 a `implemented` con i dopo misurati. OGNI test nuovo del § 6 va visto
rosso con la sua mutazione prima di tenerlo. Un blocco che la spec dice «verbatim» si sposta senza
riscriverlo. La fase F è sul mirror (`npm run mirror:seed`, `mirror:remove` alla fine): niente cifre
mie in un file tracciato.

Nessun modello si chiama in questa sessione.

Fermati e chiedimi se: un test della Panoramica va cambiato per restare verde; il documento scritto
contiene un `undefined` o una data che non torna uguale dal JSON; una cifra del riepilogo è diversa
da quella che la pagina mostra a letture arrivate, su qualunque fixture; uno dei limiti del § 2 non
è rispettato; una voce di perf/mobile-budget.json si muove; trovi uno scrittore di ciò che la prima
schermata di Storico legge che non passa dall'invalidazione e che la spec non elenca; una spec di
e2e/history, e2e/mobile-composition.history o e2e/overview diventa rossa.

Collaudo: § 7 (A–E da te, con script usa-e-getta; F la faccio io quando mi dici «pronto»). Un
branch, un commit, solo dopo il mio OK con il riassunto del diff. SESSION_NOTES.md non si committa.
Chiusa la fase F e con il commit in develop, ricordami la PR develop → main (regola dell'indice § 8).

Oltre ad automatizzare le fasi A–E del collaudo, automatizza anche la F, il giro guidato di
WORKFLOW.md § 3, sul mirror: all'inizio della sessione, prima di toccare il codice, cattura sulla
base di partenza le schermate di ciò che cambierà; a lavoro finito ricatturale identiche, con le
fixture ancora vive. Poi dammi l'esito del collaudo in un artifact che spieghi il collaudo fase per
fase e, per ogni schermata, mostri il prima e il dopo come una coppia: al clic si aprono insieme a
schermo intero, alla stessa scala, con un cursore da trascinare per confrontarle e la barra
spaziatrice per alternarle sullo stesso punto.
```

Model: **Opus 5.5**, effort **medium** — a shared server contract extracted from the overview's and
reused, a new authorised route, invalidation across writers, performance bounds to hold.
Estimated size: L (≈ 21 files of code, 10 Vitest files, 3 E2E tests, the measure chain with the
census, 7 guides).
