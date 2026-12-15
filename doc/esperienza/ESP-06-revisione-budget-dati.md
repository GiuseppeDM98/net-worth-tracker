# ESP-06 — Yearly budget review, the data: the configuration's key, `reviewedYear`, the per-item history, the server's input

> Series `doc/esperienza/` (index: [README.md](README.md)). Depends on: ESP-05 (`BudgetReviewInput`,
> `getItalyYearBoundsUtc`). Feeds ESP-07 (the server's input, `markBudgetReviewed`), ESP-08 (the key the card
> invalidates) and ESP-09 (`reviewedYear` on both invites) through contracts C7 (the configuration's key and
> `reviewedYear`) and C8 (`lib/server/budgetReviewService.ts`). Written on 2026-12-05; every `file:line` is cited
> @ a17ae44d (the function's name is the anchor). Owner's point 6; decisions 28, 35.

## 1. The problem today (evidence on the code)

- **The budget configuration has no query key.** `lib/hooks/useBudgetConfig.ts › useBudgetConfig` reads it with an
  imperative `getBudgetConfig(userId)` inside an effect (69–90); `lib/query/queryKeys.ts` has `budgetHistory` (84)
  and nothing for `budgets/{ownerId}`. AGENTS.md § React Query (186–200) asks for a hook per collection, for a
  writer that invalidates its readers' key and for a form that observes its hook: a second writer (ESP-08's card)
  has nothing to invalidate, and another page (the Assistente) has no hook to read the document through.
- **A failed read loads the tab EMPTY and the next edit erases the stored budgets.** The effect's `.catch` only
  toasts (83) and its `.finally` marks the user as loaded (84–86): `loading` turns false with `savedItems` `[]`;
  the first edit then reaches `saveBudgetConfig(userId, items, …)` (129), a whole-document `setDoc`
  (`lib/services/budgetService.ts › saveBudgetConfig`, 85). `components/cashflow/BudgetTab.tsx` cannot say it:
  its `loadFailed` is `categoriesFailed || expensesFailed` (207).
- **No field can live beside the items.** `saveBudgetConfig` writes `userId`, `items`, `updatedAt` and three named
  settings (76–83): anything else in the document is erased by the tab's next autosave. `types/budget.ts ›
  BudgetConfig` (47–58) has no field that says a year was reviewed.
- **The per-item amounts of `budgetHistory` are written and never read.** `lib/utils/budgetHistory.ts ›
  resolveMonthCeilings` (56–73) reads `overallMonthlyAmount` only; the one reader of the collection is the
  client's `lib/services/budgetHistoryService.ts › getBudgetHistory` (18–35). No server code reads it.
- **No server function assembles a year for the review.** In `lib/services/assistantMonthContextService.ts`
  `fetchExpenses` (157–180) and `fetchExpenseCategories` (433) are module-private; `fetchBudgetConfig` (235–244)
  is exported and already spreads the whole document.

## 2. Goal and acceptance criteria

The configuration gets a key and a read-only hook; the Budget tab's form observes it without ever seeding from a
cached copy, never saves after a failed read and carries `reviewedYear` through every autosave; the server can
assemble the review's input for a year and mark the year as reviewed. Nothing the user sees changes, except the
failed read.

1. `queryKeys.budgetConfig.byOwner(ownerId)` is `['budget-config', ownerId]` and is not persisted to IndexedDB.
   Proof: U1.
2. `useBudgetConfig` reports `loading` until a read made AFTER its mount has settled, then seeds the form; a
   fresher read re-seeds it only while no edit is waiting for its write. Proof: H1, H2, H3, H4.
3. After a failed first read the hook reports `loadFailed`, never calls `saveBudgetConfig`, and the Budget tab
   shows its `ErrorNotice` with a sentence about the budgets. Proof: H5.
4. `BudgetConfig.reviewedYear` is read by `getBudgetConfig`, written by `saveBudgetConfig` when set, carried by the
   tab's autosave, and absent from `budgetHistory`. Proof: U2, H6, U3 (the record's shape is unchanged).
5. `changedBudgetItemIds` names today's items whose amount differed in a recorded month of the year. Proof: U3.
6. `readBudgetHistoryYear` returns the existing records of a year's twelve months, read with Admin. Proof: U4.
7. `fetchBudgetReviewInput(ownerUid, year)` returns a `BudgetReviewInput` (`lib/utils/budgetReview.ts`, contract C4) with the rows of the year
   and of the year before by the Italian calendar; a failed read of the history gives an empty set, never a
   failed review. `markBudgetReviewed` merges `reviewedYear` into `budgets/{ownerUid}`. Proof: U5.
8. `e2e/cashflow.budget.spec.ts`, `e2e/cashflow.budget.mobile.spec.ts` and
   `e2e/mobile-composition.cashflow.mobile.spec.ts` stay green; Vitest is green
   under `TZ=Europe/Rome`, the machine's zone and `TZ=UTC`. Proof: the runs.

## 3. Decisions

**The owner's (index § 3):** 28 (the invite is derived from a field of the configuration, read by two pages) · 35
(«il budget di oggi» from `budgetHistory`, silent when the history is missing).

**Adopted here, reversible (index § 4):**

- (a) The key is NOT persisted and its `staleTime` is 0: the form replaces the document whole, so it is seeded only
  from a read made after its mount — today's guarantee, kept.
- (b) After its own write the tab SETS the cache (`setQueryData`) instead of invalidating: no second read per
  autosave.
- (c) A failed first read is a failed surface: the tab shows «I budget non sono stati letti: la pagina non può
  mostrarli né modificarli.» and the toast «Errore nel caricamento del budget» is removed.
- (d) An item absent from a month's record (created later in the year) is NOT «changed»: only a different recorded
  amount or period is (100 € a month that became 100 € a year is not the budget the year was measured on:
  decision 35's «il budget di oggi» covers it).
- (e) `reviewedYear` is written by the SERVER when the review's answer is stored (ESP-07), with Admin and `merge`.
- (f) The server's reader of the history is twelve `get()` in parallel, as the client's reader is.

**Overturned:** nothing.

## 4. Solution

### 4.1 The type and the service — `types/budget.ts`, `lib/services/budgetService.ts`

`BudgetConfig` gains, after `alertThresholds`:

```ts
  // The last closed Italian year whose yearly review was answered (doc/guide/revisione-budget.md). Written by
  // the server when the review's answer is stored; every client writer carries it, or its full replace erases it.
  reviewedYear?: number;
```

`budgetService.ts`: `BudgetConfigSettings` gains `reviewedYear?: number;`; `getBudgetConfig` returns
`reviewedYear: typeof data.reviewedYear === 'number' ? data.reviewedYear : undefined,` after `alertThresholds`;
`saveBudgetConfig` adds, after the `alertThresholds` line, `if (settings.reviewedYear != null) payload.reviewedYear
= settings.reviewedYear;`. Nothing else changes: `lib/utils/budgetHistory.ts › buildBudgetHistoryRecord` names its
fields, so the history never carries the new one; `fetchBudgetConfig` (server) already spreads it.

### 4.2 The key and the read-only hook (contract C7)

`lib/query/queryKeys.ts`, above `budgetHistory`:

```ts
  // Budget — the configuration document, budgets/{ownerId}. NOT persisted (lib/constants/persistCache.ts): the
  // Budget tab's form replaces the document whole and is seeded only from a read made after its mount.
  budgetConfig: {
    byOwner: (ownerId: string) => ['budget-config', ownerId] as const,
  },
```

`lib/hooks/useBudgetConfigQuery.ts` (new):

```ts
'use client';

import { useQuery } from '@tanstack/react-query';
import { queryKeys } from '@/lib/query/queryKeys';
import { getBudgetConfig } from '@/lib/services/budgetService';

/**
 * The budget configuration of an owner, `budgets/{ownerId}`; `null` when the owner has none.
 *
 * `staleTime: 0`: the CURRENT document is the point — the Budget tab's form replaces it whole, the yearly
 * review's card re-reads it before it writes. Writers: the tab's autosave (sets this key), the review's card
 * (invalidates it), the server when a review is answered (the Assistente invalidates it).
 */
export function budgetConfigQueryOptions(ownerId: string) {
  return {
    queryKey: queryKeys.budgetConfig.byOwner(ownerId),
    queryFn: () => getBudgetConfig(ownerId),
    staleTime: 0,
  };
}

export function useBudgetConfigQuery(ownerId: string | undefined, enabled = true) {
  return useQuery({ ...budgetConfigQueryOptions(ownerId ?? ''), enabled: !!ownerId && enabled });
}
```

`PERSISTED_QUERY_PREFIXES` is not touched.

### 4.3 `lib/hooks/useBudgetConfig.ts` — the form observes the hook

The load effect (68–90) and `loadedUserId` (57–59) are deleted; `toast` stays for the save's failure. The autosave
effect keeps its shape, its 800 ms and its dependency on `isWritten`. The body becomes (the returned setters are
unchanged and not repeated here):

```ts
export function useBudgetConfig({ userId, categories, disabled }: UseBudgetConfigArgs): UseBudgetConfigResult {
  const queryClient = useQueryClient();
  const query = useBudgetConfigQuery(userId);

  // The saved items as loaded; `items` below is this list reconciled against the live categories.
  const [savedItems, setSavedItems] = useState<BudgetItem[]>([]);
  const [overallMonthlyAmount, setOverallState] = useState<number | undefined>(undefined);
  const [alertsEnabled, setAlertsEnabledState] = useState(true);
  const [alertThresholds, setAlertThresholdsState] = useState<number[]>(DEFAULT_ALERT_THRESHOLDS);
  // Never edited here: read, and carried through every save (a full replace would erase it).
  const [reviewedYear, setReviewedYear] = useState<number | undefined>(undefined);

  const [editSeq, setEditSeq] = useState(0);
  const [lastWrite, setLastWrite] = useState<{ seq: number; status: 'saved' | 'error' } | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isWritten = lastWrite?.seq === editSeq && lastWrite.status === 'saved';

  // The seed, settled during render (AGENTS.md § React Query: a form seeded from a document observes its hook).
  // Only a read made AFTER this mount counts: a copy left in the cache by an earlier visit never seeds a form
  // that replaces the document whole. A fresher read re-seeds only while no edit is waiting for its write.
  const stamp = query.isFetchedAfterMount && query.isSuccess ? query.dataUpdatedAt : 0;
  const [seed, setSeed] = useState<{ userId: string; stamp: number } | null>(null);
  const seededHere = seed !== null && seed.userId === userId;
  if (stamp !== 0 && (!seededHere || seed.stamp !== stamp)) {
    setSeed({ userId, stamp });
    if (!seededHere || editSeq === 0 || isWritten) {
      const config = query.data ?? null;
      setSavedItems(config ? config.items : []);
      setOverallState(config ? config.overallMonthlyAmount : undefined);
      setAlertsEnabledState(config?.alertsEnabled ?? true);
      setAlertThresholdsState(config?.alertThresholds ?? DEFAULT_ALERT_THRESHOLDS);
      setReviewedYear(config ? config.reviewedYear : undefined);
    }
  }
  const loading = !!userId && !seededHere && !query.isError;
  // The first read failed: nothing was seeded, so nothing may be saved (a save would replace the stored budgets
  // with an empty list). A failed RE-read after a seed changes nothing: the form keeps what it has.
  const loadFailed = !!userId && !seededHere && query.isError;

  const items = useMemo(() => { /* unchanged */ }, [categories, loading, savedItems]);
  const validation = useMemo(() => validateBudgetAllocation(items, overallMonthlyAmount), [items, overallMonthlyAmount]);

  const saveStatus: BudgetSaveStatus =
    loading || loadFailed || disabled || editSeq === 0
      ? 'idle'
      : lastWrite?.seq === editSeq
        ? lastWrite.status
        : validation.valid
          ? 'saving'
          : 'invalid';

  useEffect(() => {
    if (loading || loadFailed || disabled || editSeq === 0 || isWritten || !validation.valid) return;
    const seqToWrite = editSeq;
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(async () => {
      try {
        await saveBudgetConfig(userId, items, { overallMonthlyAmount, alertsEnabled, alertThresholds, reviewedYear });
        // The writer keeps its readers' key current without a second read.
        queryClient.setQueryData<BudgetConfig | null>(queryKeys.budgetConfig.byOwner(userId), {
          userId, items, overallMonthlyAmount, alertsEnabled, alertThresholds, reviewedYear, updatedAt: new Date(),
        });
        setLastWrite({ seq: seqToWrite, status: 'saved' });
      } catch {
        setLastWrite({ seq: seqToWrite, status: 'error' });
        toast.error('Errore nel salvataggio del budget');
      }
    }, AUTOSAVE_DELAY_MS);
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, [items, overallMonthlyAmount, alertsEnabled, alertThresholds, reviewedYear, validation.valid, loading, loadFailed, disabled, userId, editSeq, isWritten, queryClient]);

  // …the returned object gains `loadFailed` and `reviewedYear`.
}
```

`UseBudgetConfigResult` gains `loadFailed: boolean;` and `reviewedYear: number | undefined;`. The `setQueryData`
moves the stamp: the next render marks it seen and, the write being the latest edit, re-seeds the form with the
very values it wrote — the reconciled `items` become the saved list, which is what the document now holds.

### 4.4 `components/cashflow/BudgetTab.tsx` — the failed read

The existing branch (282) becomes `if (resolveSurfaceState({ loading: loading || budget.loading, failed:
loadFailed || budget.loadFailed }) === 'failed')` — `loading` still wins over `failed` (DESIGN.md → The
Absence-Has-Three-Names Rule) — and inside it, before today's notice:

```tsx
  if (budget.loadFailed) {
    return (
      <ErrorNotice
        className="max-w-[920px]"
        notice={describeReadFailure({
          consequence: 'I budget non sono stati letti: la pagina non può mostrarli né modificarli.',
          untouched: 'Budget e movimenti registrati non sono stati toccati.',
        })}
      />
    );
  }
```

### 4.5 The history per item

`lib/utils/budgetHistory.ts`, at the end (it imports `BudgetItem` as a type and `roundToCents` from
`@/lib/utils/cents`):

```ts
/**
 * Today's items whose amount or period, in a RECORDED month of `year`, was not today's — the yearly review then says
 * «il budget di oggi». A month with no record says nothing (the history begins on 2026-08-23); an item a
 * record does not hold was created later, which is not a change of amount.
 */
export function changedBudgetItemIds(records: readonly BudgetHistoryRecord[], items: readonly BudgetItem[], year: number): Set<string> {
  const changed = new Set<string>();
  const prefix = `${year}-`;
  for (const record of records) {
    if (!record.month.startsWith(prefix)) continue;
    for (const item of items) {
      const then = record.items.find((candidate) => candidate.id === item.id);
      if (then && (then.period !== item.period || roundToCents(then.amount) !== roundToCents(item.amount))) changed.add(item.id);
    }
  }
  return changed;
}
```

`lib/server/budgetHistoryService.ts`, at the end (it imports `BudgetHistoryRecord` and `DEFAULT_ALERT_THRESHOLDS`
from `@/types/budget` and `toDate` from `@/lib/utils/dateHelpers`):

```ts
/** The records of the twelve months of `year` that exist, January first. Twelve reads by id: a missing month is no record. */
export async function readBudgetHistoryYear(userId: string, year: number): Promise<BudgetHistoryRecord[]> {
  const months = adminDb.collection('budgetHistory').doc(userId).collection('months');
  const keys = Array.from({ length: 12 }, (_, index) => `${year}-${String(index + 1).padStart(2, '0')}`);
  const snaps = await Promise.all(keys.map((key) => months.doc(key).get()));
  const records: BudgetHistoryRecord[] = [];
  snaps.forEach((snap, index) => {
    const data = snap.data();
    if (!snap.exists || !data) return;
    const record: BudgetHistoryRecord = {
      userId,
      month: keys[index],
      items: ((data.items ?? []) as Array<BudgetItem & { monthlyAmount?: number }>).map(normalizeBudgetItem),
      alertsEnabled: data.alertsEnabled ?? true,
      alertThresholds: data.alertThresholds ?? DEFAULT_ALERT_THRESHOLDS,
      capturedAt: toDate(data.capturedAt),
    };
    if (typeof data.overallMonthlyAmount === 'number') record.overallMonthlyAmount = data.overallMonthlyAmount;
    records.push(record);
  });
  return records;
}
```

### 4.6 The server's input (contract C8)

`lib/services/assistantMonthContextService.ts`: `fetchExpenses` (157) and `fetchExpenseCategories` (433) become
`export async function`. Nothing else changes in the module.

`lib/server/budgetReviewService.ts` (new):

```ts
/**
 * The yearly budget review, server side: the input of `buildBudgetReview` (lib/utils/budgetReview.ts) read
 * with Admin, and the mark that a year was reviewed. Server-only: imports firebase-admin.
 */

import { adminDb } from '@/lib/firebase/admin';
import { fetchBudgetConfig, fetchExpenseCategories, fetchExpenses } from '@/lib/services/assistantMonthContextService';
import { readBudgetHistoryYear } from '@/lib/server/budgetHistoryService';
import { changedBudgetItemIds } from '@/lib/utils/budgetHistory';
import type { BudgetReviewInput } from '@/lib/utils/budgetReview';
import { getItalyYearBoundsUtc } from '@/lib/utils/dateHelpers';

/** The rows of `year` and of the year before (Italian calendar), the configuration, the categories, the changed items. */
export async function fetchBudgetReviewInput(ownerUid: string, year: number): Promise<BudgetReviewInput> {
  const start = getItalyYearBoundsUtc(year - 1).start;
  const end = getItalyYearBoundsUtc(year).end;
  const [config, categories, expenses, history] = await Promise.all([
    fetchBudgetConfig(ownerUid),
    fetchExpenseCategories(ownerUid),
    fetchExpenses(ownerUid, start, end),
    // The history only feeds «il budget di oggi»: a failed read drops the clause, never the review.
    readBudgetHistoryYear(ownerUid, year).catch((error) => {
      console.error(`[budget-review] history read failed for ${ownerUid}:`, error);
      return [];
    }),
  ]);
  return { year, config, categories, expenses, changedItemIds: changedBudgetItemIds(history, config?.items ?? [], year) };
}

/** Marks `year` as reviewed on `budgets/{ownerUid}`. A merge: the items are never touched; an owner with no budgets gets a document with no items. */
export async function markBudgetReviewed(ownerUid: string, year: number): Promise<void> {
  await adminDb.collection('budgets').doc(ownerUid).set({ userId: ownerUid, reviewedYear: year, updatedAt: new Date() }, { merge: true });
}
```

A document with `reviewedYear` and no `items` is read as an empty list by all four readers: `getBudgetConfig`
(`data.items || []`), `fetchBudgetConfig` (`data.items ?? []`), `captureBudgetHistory` (`data.items ?? []`) and
`monthlyEmailService.ts › buildBudgetAlertsForMonth` (876–904).

## 5. Constraints and traps

- **A form seeded from a document observes its hook and settles the seed during render** (AGENTS.md § React Query,
  195–197). Here it means: no effect sets the form's state; the `if (stamp …)` block sits before every other
  statement that could return.
- **`react-hooks/set-state-in-effect`** (AGENTS.md, 668–674), answer (3): the seed is dependent state settled
  during render; the lint stays at zero.
- **React Compiler**: the `try` of the autosave holds no conditional and no optional chain (`config?.` is outside).
- **Full replacement** (`budgetService.ts` header): every client writer sends the items AND the four settings.
  Here it means: `reviewedYear` is in the save call and in the effect's dependencies.
- **Never reconcile while `categories.length === 0`** (`useBudgetConfig.ts`, 92–103): the `items` memo is not
  touched.
- **`refetchOnWindowFocus` is off app-wide** (`lib/providers/QueryClientProvider.tsx`, 89): a re-seed happens only
  on mount and on an invalidation.
- **Persisted cache** (`lib/constants/persistCache.ts`): the key is outside `PERSISTED_QUERY_PREFIXES`; no bump of
  `PERSIST_CACHE_VERSION`.
- **Demo**: `disabled` keeps the demo from saving, as today; the read is the demo account's own.
- **Shared account**: `userId` is the owner's id (`CashflowPageClient.tsx`, 478); `firestore.rules` (262–272) asks
  `request.resource.data.userId == userId`, which every payload here carries.
- **Mirror**: `budgetHistory` is in `TOUR_ONLY_DOCS` (`scripts/mirrorCollections.ts`, 19): a tour on the mirror has
  no history, so no «il budget di oggi».
- **No owner data**: invented names and round figures in every fixture.

## 6. Tests per level (each with the mutation that proves it)

Unit (`__tests__/*.test.ts`) and dom (`__tests__/useBudgetConfig.test.tsx`, new, Testing Library under jsdom, a
`QueryClientProvider` per test with `retry: false`, `@/lib/services/budgetService` mocked; real timers for the read and the seed, `vi.useFakeTimers()` only after
the seed has settled and `await vi.advanceTimersByTimeAsync(800)` for the autosave, real timers restored in
`afterEach` — `waitFor` under full fake timers can hang on React Query's notifications).

| # | File | Asserts | Mutation that must turn it red |
| --- | --- | --- | --- |
| U1 | persistCache | `isPersistableQuery(queryKeys.budgetConfig.byOwner(OWNER), DEMO)` is false; the key equals `['budget-config', OWNER]` | add `['budget-config']` to the prefixes |
| U2 | budgetService (new; `firebase/firestore` and `@/lib/firebase/config` mocked) | `saveBudgetConfig` with `reviewedYear: 2026` sends it in the `setDoc` payload, without it the key is absent; `getBudgetConfig` returns the number and returns `undefined` for a string | drop the payload line |
| U3 | budgetHistory | `changedBudgetItemIds`: a 2026-09 record at 300 against today's 400 → the id; equal amounts → none; a 2026-09 record at 100 monthly against today's 100 annual → the id; 400,004 against 400 → none; records of 2025-12 and 2027-01 → ignored; an item the record does not hold → none. `buildBudgetHistoryRecord` on a config with `reviewedYear` returns no such field | compare without the year's prefix; compare the amount alone |
| U4 | budgetHistoryService | `readBudgetHistoryYear('u', 2026)` reads exactly `budgetHistory/u/months/2026-01` … `2026-12`, returns the existing ones January first, back-fills a legacy `monthlyAmount`, leaves `overallMonthlyAmount` absent when the record has none | start the months at index 0 |
| U5 | budgetReviewService (new; the context service, the history service and `@/lib/firebase/admin` mocked) | `fetchExpenses` is asked from the Italian midnight of 1 January 2025 to the last millisecond of 31 December 2026; a rejected history gives an empty `changedItemIds` and the input all the same; a null config gives `config: null`; `markBudgetReviewed('u', 2026)` sets `budgets/u` with `{ userId: 'u', reviewedYear: 2026, updatedAt }` and `{ merge: true }` | read from 1 January of the year itself |
| H1 | useBudgetConfig (new; dom) | `loading` until the read resolves, then the items, the ceiling and `reviewedYear` of the document; a null document seeds an empty form | return `loading: false` before the seed |
| H2 | useBudgetConfig | with configuration A already in the client's cache and the service answering B, the hook is `loading` until B and never exposes A | seed from `query.data` without `isFetchedAfterMount` |
| H3 | useBudgetConfig | an edit, then an invalidation answered with C before the 800 ms: the form keeps the edit, the save sends the edit, the cache then holds what was written | re-seed whatever `editSeq` says |
| H4 | useBudgetConfig | no edit pending, an invalidation answered with C → the form shows C | never re-seed after the first seed |
| H5 | useBudgetConfig | the read rejects → `loadFailed` true, `loading` false, `saveStatus` `idle`; `upsertItem` then 800 ms → `saveBudgetConfig` never called | drop `loadFailed` from the autosave's guard |
| H6 | useBudgetConfig | a document with `reviewedYear: 2026`; `upsertItem`, 800 ms → the save's settings hold `reviewedYear: 2026` | omit it from the save call |

## 7. Guided verification (WORKFLOW.md § 2)

A. Invariance: `npx tsc --noEmit`, `npm run lint`, the whole Vitest suite under the three zones, `npx playwright
test e2e/cashflow.budget.spec.ts e2e/cashflow.budget.mobile.spec.ts e2e/mobile-composition.cashflow.mobile.spec.ts`,
`npm run perf:budget` (Cashflow's ceilings unchanged); `mobile:census` + `mobile:budget` are not owed and declared
so: the Budget tab's first screen shows the same content after the same single read of `budgets/{ownerId}` (index
§ 8 rule 8). B. Desktop, on the emulators, a throwaway Playwright script deleted in G — expected: (1) the
Budget tab opens, an amount edited reads «Salvato», a reload shows it; (2) with `reviewedYear: 2026` planted on
`budgets/{uid}` through the emulator's REST, an edit in the tab is saved and a REST GET still shows `reviewedYear:
2026`; (3) with no `budgets` document the tab shows its empty state and «Aggiungi budget» creates the document.
C. 390 px: step (1) on the mobile project. D. Under the UI: the REST GET of step (2) lists exactly `userId`,
`items`, `updatedAt`, the settings that were set and `reviewedYear`. E. Demo: the tab reads, an edit is refused as
today (`disabled`). F. Not owed: nothing the owner sees changes; the failed read cannot be staged alone in a
browser (one channel carries every Firestore read) and H5 is its proof — declared. G. The throwaway script and the
planted field are removed.

## 8. Putting it into service

No rule, no index, no migration: `reviewedYear` is absent until the first review. `npm run perf:budget` green.
With the commit in `develop`, the owner opens the PR `develop` → `main`.

## 9. Documentation

- `doc/guide/cashflow-budget.md` — § Files and the hook's paragraph: the configuration has a key, the form observes
  it and is seeded only from a read after its mount, the failed read, `reviewedYear` carried by every save; § Per-page
  blind spots: two windows editing the budgets still overwrite each other (the last writer wins).
- `doc/guide/revisione-budget.md` — new § I dati: `reviewedYear` and who writes it, `changedBudgetItemIds` and its
  two silences (no record, item created later), `fetchBudgetReviewInput`, the mirror with no history.
- AGENTS.md § React Query (186–200) — `useBudgetConfigQuery` joins the list of hooks; beside «Every writer
  invalidates…»: the Budget tab's autosave SETS `queryKeys.budgetConfig.byOwner` with what it wrote
  (doc/guide/cashflow-budget.md).
- `doc/guide/cache-persistita.md` § What is persisted — the out-by-design list gains «the budget configuration
  (`['budget-config', ownerId]`: the Budget tab's form replaces the document whole)».
- CLAUDE.md — «Latest» REPLACED whole; its length in characters, counted with `node`, goes in the session's summary (index § 8 rule 10). `Draft Release Temp.md` — one line: a failed read
  of the budgets no longer opens an empty page.
- `doc/esperienza/README.md` § 6 — the row of 06 to `implemented`.

## 10. Declared out of scope

- The Assistente's mode that calls `fetchBudgetReviewInput` and `markBudgetReviewed` → ESP-07. The card that
  invalidates the key → ESP-08. The two invites that read `reviewedYear` → ESP-09.
- Two windows editing the budgets at once → not planned (declared blind spot in the guide).
- The Budget tab reading a closed month against the per-item amounts it had → not planned.
- Persisting the key → not planned (adopted (a)).

## 11. The prompt that implements it

```
Ciao, in questa sessione vorrei implementare la spec doc/esperienza/ESP-06-revisione-budget-dati.md

Contesto, prima di toccare qualsiasi file (le regole del repo cambiano il modo di lavorare):
- Leggi WORKFLOW.md (regole di sessione e di collaudo; l'ultima sezione dice come si
  applicano in questo repo)
- Leggi AGENTS.md (pattern, convenzioni, gotcha)
- CLAUDE.md (l'indice: che cos'è e dove sta ogni cosa, lo stato corrente) è già nel
  contesto: usalo per trovare la guida giusta
- Leggi la spec per intero e l'indice della serie doc/esperienza/README.md (decisioni, contratti
  condivisi, regole della serie)
- Leggi doc/guide/cashflow-budget.md, doc/guide/revisione-budget.md, doc/guide/cache-persistita.md e
  doc/guide/stati.md PRIMA di scrivere codice in quei domini
- Se tocca la UI: leggi DESIGN.md (regole citate per nome) — qui solo l'ErrorNotice della lettura fallita
  (The Absence-Has-Three-Names Rule)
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

Implementa la spec così com'è scritta, nell'ordine: il tipo e il servizio (§ 4.1; U2), la chiave e
useBudgetConfigQuery (§ 4.2; U1), useBudgetConfig (§ 4.3, il corpo è già scritto; H1–H6), la lettura
fallita in BudgetTab (§ 4.4), changedBudgetItemIds e readBudgetHistoryYear (§ 4.5; U3, U4), i due export
e lib/server/budgetReviewService.ts (§ 4.6, già scritto; U5), i documenti del § 9 e la riga 06 di
doc/esperienza/README.md § 6 a `implemented`. OGNI test del § 6 va visto rosso con la sua mutazione
prima di tenerlo; l'intera suite gira sotto TZ=Europe/Rome, nel fuso della macchina e sotto TZ=UTC.

Fermati e chiedimi se: ESP-05 non è in develop (mancano BudgetReviewInput o getItalyYearBoundsUtc);
`query.isFetchedAfterMount` non si comporta come il § 4.3 assume sulla versione di React Query del
repo (H2 lo dice); il lint segnala il seed in render; uno dei tre spec Playwright del Budget diventa
rosso.

Collaudo: § 7 (A–E e G; F non è dovuta e la spec dice perché). Un branch, un commit, solo dopo il mio OK
con il riassunto del diff. SESSION_NOTES.md non si committa. A commit in develop, ricordami la PR
develop → main (regola dell'indice § 8).

Oltre ad automatizzare le fasi A–E del collaudo, automatizza anche la F, il giro guidato di
WORKFLOW.md § 3, sul mirror: all'inizio della sessione, prima di toccare il codice, cattura sulla
base di partenza le schermate di ciò che cambierà; a lavoro finito ricatturale identiche, con le
fixture ancora vive. Poi dammi l'esito del collaudo in un artifact che spieghi il collaudo fase per
fase e, per ogni schermata, mostri il prima e il dopo come una coppia: al clic si aprono insieme a
schermo intero, alla stessa scala, con un cursore da trascinare per confrontarle e la barra
spaziatrice per alternarle sullo stesso punto.
```

Model: **Opus 5.5**, effort **medium** — an M spec that founds two shared contracts (C7, C8) and rewrites the
loader of a form that replaces its document whole (a wrong seed erases the stored budgets). Estimated size: M
(two new source files, three new test files — budgetService, budgetReviewService, useBudgetConfig — eight source files and
three test files touched, 11 tests).
