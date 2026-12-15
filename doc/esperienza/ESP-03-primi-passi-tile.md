# ESP-03 — «Primi passi», the tile: what is missing on the Panoramica, until the steps are done

> Series `doc/esperienza/` (index: [README.md](README.md)). Depends on: ESP-01 (contracts C1, C2), ESP-02 (the
> route `/dashboard/primi-passi`, contract C3 `lib/utils/primiPassiNarrative.ts`). Written on 2026-12-05; every
> `file:line` is cited @ a17ae44d (the function's name is the anchor). Owner's point 1; decisions 7, 9, 10, 16, 118, 119, 120.

## 1. The problem today (evidence on the code)

- **After ESP-01 and ESP-02 the Panoramica of a new account is honest and the path exists, but nothing links
  them**: the route is reachable by URL only: the path's session left it unlinked on purpose.
- **The Panoramica's rows are a module-level list** — `app/dashboard/page.tsx › OVERVIEW_SECTIONS` (133–143),
  filtered by `resolveOverviewSections` (146–154) on what the payload holds; their ids live in
  `lib/utils/overviewSummary.ts › OVERVIEW_SECTION_IDS` (35–46), and two `Record<OverviewSectionId, …>` must name
  every id: `describeOverviewAsides` (182) and `describeOverviewClosedAnswers` (230).
- **The desktop grid is sparse** (`lib/utils/tabletComposition.ts › COMPACT_GRID_CLASS`: `desktop:grid-cols-12`,
  no `grid-flow-dense`): THE tile is `desktop:col-span-5 desktop:row-span-2` (page.tsx, 549); a full-width cell
  placed after it in the DOM would land on row 3 and push Sintesi and Cashflow to row 4, leaving the seven columns
  beside THE tile empty.
- **A user's own preferences have one reader**: `contexts/ColorThemeContext.tsx` calls `getUserPreferences` once per
  uid; `lib/services/userPreferencesService.ts › UserPreferences` holds `colorTheme` alone; `setUserPreferences`
  merges (`setDoc(..., { merge: true })`); `firestore.rules` (276–280) lets the document's owner read it and write it
  through `ownerCanWrite`, with no field list — never the demo (`isDemo()`, the token's claim `demo`, since
  2026-12-07), whose `setColorTheme` (`ColorThemeContext.tsx`, 113–120) skips the write (`isDemoUid`) and keeps the
  theme in the browser.
- **PRODUCT.md:44** says «Onboarding is not a guided wizard: per-surface empty states name the single next action».
- **DESIGN.md → The First-Screen Rule** (574) already says «A page with nothing recorded keeps its empty state as on
  the desktop: no strip, no «Il resto della pagina»»; the Panoramica has no such empty state today.

## 2. Goal and acceptance criteria

While a step is open, the Panoramica shows a tile «Primi passi» with the three steps, what is next and one action
that opens the path; the viewer can hide it for good on every device; it ends by itself.

1. The tile shows only when `shouldShowPrimiPassi` says so (contract C2): never in the demo, never while the flags
   or the viewer's choice are unknown, never with every step done, never at ≥ 3 monthly snapshots. Proof: D2, D4,
   and the `shouldShowPrimiPassi` block of `__tests__/primiPassi.test.ts`.
2. Below `desktop:` it is the FIRST closed row of the index, its closed aside «Prossimo: …» (decisions 16, 119), no
   answer in the landscape index. Proof: U1, P2, P3.
3. Below `desktop:`, while NO step is «Fatto» (decision 120: decision 7 to the letter — an instrument created and
   never bought, or a first row deleted again, still reads the first-run screen), the page is: the verdict with
   no strip and no «Il perché», THE tile, «Primi passi» OPEN — no «Il resto della pagina», no other row. Proof:
   D2 (`firstRun`), P2 (390), P3 (768 and 1024×768).
4. At 1440 the tile sits on the first grid row beside THE tile (seven columns), the rest of the grid one row lower,
   no empty cell beside THE tile. Proof: P1.
5. The action reads «Comincia», «Continua» once a step is done, and opens `/dashboard/primi-passi`. Proof: U1, D1.
6. «Nascondi» writes `primiPassiHidden: true` on the VIEWER's `userPreferences`, the tile leaves at once, the focus
   lands on the verdict, and it does not come back on reload nor on another device (decision 9), on any account
   that viewer sees (decision 118). Proof: H1, D3, P4 (the write, the focus, the reload); the toast of a failed
   write: § 7 D.
7. An account with every step done, or with three monthly snapshots or more, sees no tile and makes no extra
   Firestore read (the preferences read is not even enabled); an older account with fewer than three snapshots
   and a step open sees the tile like a new one. Proof: D4 (every step done), D2 (three snapshots → the service
   never called).
8. `mobile:census` and `mobile:budget` green with `perf/mobile-budget.json` untouched; `perf:budget` green. Proof:
   the three commands.

## 3. Decisions

**The owner's (index § 3):** 7 (the empty account below desktop; the DESIGN sentence by hand) · 9 (one tap, every
device, the viewer's own choice) · 10 (ends by itself at three monthly snapshots) · 16 (the closed row says
«Prossimo: …») · 118 («Nascondi» is per person: one choice on the viewer's own document, for every account they
see) · 119 (with instruments created and none bought the closed row reads «Prossimo: il primo acquisto», a fourth
wording beside 16's three) · 120 (the first-run composition below desktop holds while no step is «Fatto»).

**Adopted here, reversible (index § 4):**

- (a) At 1440 the tile is a seven-column cell on row 1 and THE tile spans three rows while it shows — the jury's
  «own full-width row after THE tile» leaves a hole in a sparse grid (§ 1).
- (b) The viewer's choice is read through React Query (`useUserPreferences`), persisted to IndexedDB, and only when
  the tile could show; `ColorThemeContext` keeps its own read.
- (c) No reopening: a hidden tile is gone; the path stays reachable by its URL.
- (d) No count anywhere («2 di 3»): the closed aside and the reading are words.
- (e) The tile is not measured by `mobile:budget`: the census fixture is a complete account (recorded in
  `doc/guide/prima-schermata-misure.md`).
- (f) A failed write of «Nascondi» is a toast; the tile stays.

**Overturned:** the jury's `localStorage` dismissal (by decision 9); the jury's «own full-width row after THE
tile» (by choice (a): in a sparse grid it leaves seven empty columns beside THE tile).

## 4. Solution

### 4.1 The viewer's choice — service, hook, cache

`lib/services/userPreferencesService.ts`:

```ts
export interface UserPreferences {
  colorTheme?: ColorTheme;
  /** The viewer hid «Primi passi» (2026-12): theirs, on every device; absent = not hidden. */
  primiPassiHidden?: boolean;
}
```

`lib/query/queryKeys.ts`: `userPreferences: { byUser: (userId: string) => ['user-preferences', userId] as const }`.
`lib/constants/persistCache.ts › PERSISTED_QUERY_PREFIXES` gains `['user-preferences']` with the comment «the
viewer's own preferences: without them the tile of a new account arrives a read after the page»; the header's list
of persisted payloads names it. No `PERSIST_CACHE_VERSION` bump (a new key, no shape changed).

`lib/hooks/useUserPreferences.ts` (new, written here):

```ts
'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { queryKeys } from '@/lib/query/queryKeys';
import type { UserPreferences } from '@/lib/services/userPreferencesService';

/**
 * The signed-in user's own preferences document, by THEIR uid — never the owner's of a shared account.
 * `enabled` lets a reader skip the read when nothing on screen depends on it.
 *
 * The service is loaded with `import()`, never statically: it imports `firebase/firestore`, and this hook
 * sits in the Panoramica's static graph.
 */
export function useUserPreferences(userId: string | undefined, enabled: boolean) {
  return useQuery({
    queryKey: queryKeys.userPreferences.byUser(userId ?? ''),
    queryFn: async () => (await import('@/lib/services/userPreferencesService')).getUserPreferences(userId as string),
    enabled: !!userId && enabled,
    staleTime: 5 * 60 * 1000,
  });
}

/** Hides «Primi passi» for this user on every device; the cache is written on success, never before. */
export function useHidePrimiPassi(userId: string | undefined) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async () => {
      if (!userId) throw new Error('No signed-in user');
      const { setUserPreferences } = await import('@/lib/services/userPreferencesService');
      await setUserPreferences(userId, { primiPassiHidden: true });
    },
    onSuccess: () => {
      if (!userId) return;
      queryClient.setQueryData<UserPreferences>(queryKeys.userPreferences.byUser(userId), (previous) => ({
        ...(previous ?? {}),
        primiPassiHidden: true,
      }));
    },
  });
}
```

H1 and D2 mock the module with `vi.mock`, which also covers `import()`. `scripts/mirrorCollections.ts` and
`scripts/seedCensusE2E.mts` already carry `userPreferences`: untouched.
`firestore.rules`: untouched (no field list on the document).

### 4.2 The words — additions to `lib/utils/primiPassiNarrative.ts` (contract C3, written here)

```ts
// Merged into the file's existing import from '@/lib/utils/primiPassi', not a second line:
import type { Narrative } from '@/lib/utils/narrative';
import type { PrimiPassi, PrimoPasso, PrimoPassoId, PrimoPassoState } from '@/lib/utils/primiPassi';

export const PRIMI_PASSI_EYEBROW = 'Primi passi';
export const PRIMI_PASSI_HIDE = 'Nascondi';
export const PRIMI_PASSI_HIDE_FAILED = 'Errore nel nascondere i primi passi';

const NEXT_OBJECT: Record<PrimoPassoId, string> = {
  strumento: 'il primo strumento',
  voce: 'la prima voce',
  snapshot: 'il primo snapshot',
};

/**
 * The closed row's aside (The Closed-Row Rule: words, no count). Empty when nothing is left. With
 * instruments created and none bought the next thing is the purchase, not the instrument.
 */
export function describePrimiPassiAside(passi: PrimiPassi): string {
  if (!passi.next) return '';
  const createdNotBought = passi.next === 'strumento' && passi.steps[0].state === 'created-not-bought';
  return `Prossimo: ${createdNotBought ? 'il primo acquisto' : NEXT_OBJECT[passi.next]}`;
}

function missingName(step: PrimoPasso): string {
  if (step.id === 'strumento') return step.state === 'created-not-bought' ? 'il primo acquisto' : 'il primo strumento';
  if (step.id === 'voce') return 'la prima voce del Cashflow';
  return 'il primo snapshot';
}

/** «Manca …» / «Mancano … e …» / «Mancano …, … e ….»: the tile's reading, in the steps' order. */
export function describePrimiPassiReading(passi: PrimiPassi): Narrative {
  const missing = passi.steps.filter((step) => step.state !== 'done').map(missingName);
  if (missing.length === 0) return [{ text: PRIMI_PASSI_DONE_HEADLINE }];
  if (missing.length === 1) return [{ text: `Manca ${missing[0]}.` }];
  const last = missing[missing.length - 1];
  return [{ text: `Mancano ${missing.slice(0, -1).join(', ')} e ${last}.` }];
}

/** «Comincia» at zero progress, «Continua» once a step is done. */
export function describePrimiPassiAction(passi: PrimiPassi): string {
  return passi.steps.some((step) => step.state === 'done') ? 'Continua' : 'Comincia';
}
```

### 4.3 The row's id and its two records — `lib/utils/overviewSummary.ts`

- `OVERVIEW_SECTION_IDS` gains, FIRST, `primiPassi: 'panoramica-primi-passi'` with the comment «present only while
  a first step is open and the viewer has not hidden it (`shouldShowPrimiPassi`)».
- `describeOverviewAsides`: `[OVERVIEW_SECTION_IDS.primiPassi]: passi ? describePrimiPassiAside(passi) : ''` with
  `const passi = resolvePrimiPassi(overview.flags)`.
- `describeOverviewClosedAnswers`: `[OVERVIEW_SECTION_IDS.primiPassi]: null` (the aside is the answer: no figure
  exists).

### 4.4 The tile — `components/dashboard/overview/PrimiPassiTile.tsx` (new)

Props: `{ passi: PrimiPassi; collapse?: TileCollapse; onHide(): void; hiding: boolean; className?: string }`.

`<Tile eyebrow={PRIMI_PASSI_EYEBROW} reading={describePrimiPassiReading(passi)} {...(collapse ? { collapse,
asideWhenClosed: describePrimiPassiAside(passi) } : { id: OVERVIEW_SECTION_IDS.primiPassi })}>` — `collapse` and
`id` are exclusive in `TileProps` (`components/ui/tile.tsx`, 57–58), so the branch is a spread, as in
`components/assets/StrumentiTile.tsx:668` — holding:

- an `<ol>` of the three steps, `mt-3 divide-y divide-border` — below `desktop:` one under the other, from
  `desktop:` three columns (`desktop:grid desktop:grid-cols-3 desktop:divide-x desktop:divide-y-0`); each item:
  the label (`PRIMO_PASSO_LABEL[id]`, 13px, `text-foreground`) and under it the state
  (`PRIMO_PASSO_STATE_LABEL[state]`, 12px, `text-muted-foreground`; `done` in `text-foreground` with a `Check`
  icon, `aria-hidden`). No colour carries the state alone (DESIGN → The Status-Is-The-Reading Rule);
- a footer `mt-auto flex items-center justify-between gap-3 pt-3`: `<Button asChild size="sm" className="h-11
  desktop:h-8"><Link href={PRIMI_PASSI_ROUTE}>{describePrimiPassiAction(passi)}</Link></Button>` and a text button
  `PRIMI_PASSI_HIDE` with `TILE_FOOTER_ACTION_CLASS`, `disabled={hiding}`, `onClick={onHide}`.

No figure, no chart, no `generated`. The file is loaded at module level in `app/dashboard/page.tsx` with `const
PrimiPassiTile = lazyComponent(() => import('@/components/dashboard/overview/PrimiPassiTile').then((m) =>
m.PrimiPassiTile));` (`components/ui/lazy-component.tsx`: the loader resolves to the component) and rendered with
the wrapper's required `fallback={null}` — the cell is empty for the chunk's one round trip, on an account whose
page has nothing else to move: an account past its first steps never downloads it.

### 4.5 The page — `app/dashboard/page.tsx`

- **Visibility.** One hook, `lib/hooks/usePrimiPassiTile.ts` (new, written here), so the rule is tested without
  mounting the page (the Panoramica has no dom test of its own):

  ```ts
  'use client';

  import { useHidePrimiPassi, useUserPreferences } from '@/lib/hooks/useUserPreferences';
  import { resolvePrimiPassi, shouldShowPrimiPassi, type PrimiPassi, type PrimiPassiFlags } from '@/lib/utils/primiPassi';

  export interface PrimiPassiTileState {
    passi: PrimiPassi | null;
    /** The tile is on the page. */
    show: boolean;
    /** The tile is on the page AND no step is done yet: the first-run screen below `desktop:`. */
    firstRun: boolean;
    /** Resolves true when the choice was stored, false when the write failed. */
    hide(): Promise<boolean>;
    hiding: boolean;
  }

  /**
   * «Primi passi» on the Panoramica: the OWNER's steps (the flags come from the overview payload, read on
   * `ownerId`) and the VIEWER's choice to hide them (`viewerId`, their own preferences document). The
   * preferences are read only while the tile could show, so an account past its first steps pays nothing.
   */
  export function usePrimiPassiTile(flags: PrimiPassiFlags | null | undefined, viewerId: string | undefined, isDemo: boolean): PrimiPassiTileState {
    const passi = resolvePrimiPassi(flags);
    const snapshotCount = flags ? flags.snapshotCount : undefined;
    const couldShow = shouldShowPrimiPassi({ passi, snapshotCount, hidden: false, isDemo });
    const preferences = useUserPreferences(viewerId, couldShow);
    const hidden = preferences.data ? preferences.data.primiPassiHidden === true : undefined;
    const show = shouldShowPrimiPassi({ passi, snapshotCount, hidden, isDemo });
    const mutation = useHidePrimiPassi(viewerId);

    const hide = async (): Promise<boolean> => {
      try {
        await mutation.mutateAsync();
        return true;
      } catch {
        return false;
      }
    };

    const noStepDone = passi !== null && passi.steps.every((step) => step.state !== 'done');
    return { passi, show, firstRun: show && noStepDone, hide, hiding: mutation.isPending };
  }
  ```

  The page calls `usePrimiPassiTile(overview?.flags, user?.uid, isDemo)` — `user.uid` is the VIEWER, never
  `ownerId`; `isDemo` from `useDemoMode()` — and reads `passi` from it (the page's `useMemo` that builds `passi`, there since the signal's session, is replaced
  by the hook's `passi`; below, `primiPassi`, `showPrimiPassi` and `firstRun` are its `passi`, `show` and
  `firstRun`). A failed preferences read leaves `data` undefined: the tile stays hidden.
- **The rows.** `OVERVIEW_SECTIONS` gains `{ id: OVERVIEW_SECTION_IDS.primiPassi, eyebrow: 'Primi passi' }` FIRST;
  `resolveOverviewSections(present: { primiPassi: boolean; firstRun: boolean; costs: boolean; goals: boolean;
  expenseStats: boolean; ownership: boolean })` returns `[]` when `present.firstRun` and keeps the «Primi passi»
  row only when `present.primiPassi`; the page's `useMemo` passes `primiPassi: showPrimiPassi, firstRun` and lists
  both in its dependencies — so `useMobileSections` knows no row, `PageRest` is not rendered and the tile gets no
  `collapse`. `const firstScreenOnly = firstRun && sections.compact;`.
- **The first-run screen** (`firstScreenOnly`): `OverviewVerdict` receives no `strip` and no `restCollapse`;
  `PageRest` and every row cell but the tile's are not rendered (`{!firstScreenOnly && …}` around `PageRest` and
  each cell; the cells stay in the DOM order they have). At 1440 `firstScreenOnly` is false: the whole grid renders.
- **The cell.** First child of the index (`<div className={INDEX_CLASS}>`), after `PageRest`, before Sintesi:

  ```tsx
  {showPrimiPassi && primiPassi && (
    <motion.div variants={cardItem} className={cn(TILE_ROW_CELL_CLASS, firstRun ? WIDE_CELL_CLASS : tablet.cellClass(OVERVIEW_SECTION_IDS.primiPassi), 'desktop:col-span-7')}>
      <PrimiPassiTile fallback={null} passi={primiPassi} collapse={sections.collapse(OVERVIEW_SECTION_IDS.primiPassi)} onHide={hidePrimiPassi} hiding={hiding} />
    </motion.div>
  )}
  ```

  THE tile's cell: `showPrimiPassi ? 'desktop:row-span-3' : 'desktop:row-span-2'` beside `desktop:col-span-5` (two
  literals, never a concatenated class). Auto-placement then reads: THE tile columns 1–5 rows 1–3 · the tile
  columns 6–12 row 1 · Sintesi and Cashflow row 2 · Composizione, Costi, Obiettivo row 3 — the right block as
  today, one row lower.
- **«Nascondi».** `hidePrimiPassi` awaits the hook's `hide()`: `false` → `toast.error(PRIMI_PASSI_HIDE_FAILED)`;
  `true` → `document.getElementById(OVERVIEW_VERDICT_ID)?.focus({ preventScroll: true })`. The tile receives
  `onHide={hidePrimiPassi}` and `hiding`. No exit animation: the cell leaves.
- The docblock's layout sketch (100–110) gains the tile's line for both widths.

### 4.6 The hand-written rule texts

- **DESIGN.md → The First-Screen Rule**, after «…no strip, no «Il resto della pagina» (The
  Absence-Has-Three-Names Rule)»: add by hand «— on the Panoramica that empty state is the «Primi passi» tile,
  open after THE tile, until the first step is done (2026-12)».
- **DESIGN.md → The Tile Grid Rule**, the Panoramica's spans, by hand: «Spans on the Panoramica: Patrimonio 5 (2
  rows; 3 while «Primi passi» shows) · Primi passi 7 (row 1, only while a first step is open) · Sintesi 3 ·
  Cashflow 4 / Composizione 3 · Costi 2 · Obiettivi 2 / Spese 4 · Entrate 4 · Asset principali 4 / Intestatari
  12» (the last row is also corrected to what the code holds today: 4 · 4 · 4). Nothing else in DESIGN.md
  changes; the file is never regenerated.
- **PRODUCT.md:44** rewritten: «Onboarding is three first steps — an instrument, a Cashflow row, a snapshot —
  derived from the data and never stored: a «Primi passi» tile on the Panoramica until they are done (hidden with
  one tap, gone by itself after three monthly snapshots), a path of one question per screen that opens the
  dialogs the app already has, and empty states that name the single next action. There is no asset or snapshot
  migration path — only expenses have a CSV importer.»

## 5. Constraints and traps

- **The First-Screen Rule**: one sequence, the DOM order is the reading order, never a CSS `order`; the desktop
  places with spans. Here it means the tile is in the DOM where a phone reads it (first row of the index) and the
  1440 layout comes from spans alone.
- **The Closed-Row Rule**: a closed row's aside is words. Here: «Prossimo: …», no «2 di 3», no amount.
- **The Absence-Has-Three-Names Rule**: unknown is not «to do». Here: an absent flag, an unread or failed
  preferences document and a restored payload without the flags all hide the tile.
- **Shared account**: the steps are the OWNER's (the payload is read on `ownerId`), the choice to hide is the
  VIEWER's (`user.uid`): a co-owner who hides it hides it for themself only, and on every account they see —
  their own included (decision 118).
- **Demo**: `useDemoMode()`; the preferences read is not even enabled.
- **Persisted cache** (`doc/guide/cache-persistita.md`): a key under a persisted prefix carries a uid right after
  the prefix (`resolvePersistedOwner`) — `['user-preferences', uid]` does; `__tests__/persistCache.test.ts` lists
  the prefixes.
- **A class is a literal** (`lib/utils/tabletComposition.ts` header): no class built by concatenation.
- **React Compiler**: no `try…finally`, no optional chain inside a `try`; `OVERVIEW_SECTIONS` stays module-level.
- **`describeOverviewAsides` runs on a payload without the flags** (a restored copy): `passi` null → `''`.
- **No owner data in a tracked file**; a spec's label never enters the code.

## 6. Tests per level (each with the mutation that proves it)

| # | Level · file | Asserts | Mutation that must turn it red |
| --- | --- | --- | --- |
| U1 | unit · `__tests__/primiPassiNarrative.test.ts` | aside for each `next` («Prossimo: il primo strumento / la prima voce / il primo snapshot»), «Prossimo: il primo acquisto» at `created-not-bought`, `''` when done; reading with three, two, one missing and with `created-not-bought` («il primo acquisto»); action «Comincia» at zero, «Continua» with one done | join the last name with a comma; read `NEXT_OBJECT` alone for the aside |
| U2 | unit · `__tests__/overviewSummary.test.ts` | both records carry the new id: aside from the flags, `''` on a payload without them; closed answer `null` | read absent flags as zeros |
| U3 | unit · `__tests__/persistCache.test.ts` | `['user-preferences', 'u1']` resolves owner `u1`; the demo uid is not persisted | drop the prefix |
| H1 | hook · `__tests__/useUserPreferences.test.tsx` (new, `dom`) | disabled → the service is never called; enabled → `data`; `useHidePrimiPassi` writes `{ primiPassiHidden: true }` for the user and sets the cache only after the write resolves; a rejected write leaves the cache as it was | set the cache before the write |
| D1 | dom · `__tests__/primiPassiTile.test.tsx` (new) | three items with label and state for a mixed `passi`; the link's `href` is `PRIMI_PASSI_ROUTE` and its label follows the progress; «Nascondi» calls `onHide`, disabled while `hiding` | hard-code «Comincia» |
| D2 | hook · `__tests__/usePrimiPassiTile.test.tsx` (new, `dom`; the preferences service mocked) | untouched flags + preferences `{}` → `show` and `firstRun` true; an instrument created and never bought, nothing else → `firstRun` still true; one instrument held → `show` true, `firstRun` false; one step open with `snapshotCount` 3 → `show` false and the service never called; preferences still loading → `show` false; `primiPassiHidden: true` → `show` false; demo → `show` false and the service never called | read an unread document as «not hidden»; derive `firstRun` from `passi.untouched` |
| D3 | hook · same | `hide()` writes on the uid passed as `viewerId` and resolves true, after which `show` is false; a rejected write resolves false and `show` stays true | resolve true on a rejection |
| D4 | hook · same | complete flags (every step done) → the preferences service is never called | enable the read always |
| P1 | e2e · `e2e/overview.spec.ts` (`patchOverview` with the untouched flags, written whole: `flags: { assetCount: 0, assetDocCount: 0, instrumentDocCount: 0, instrumentHeldCount: 0, snapshotCount: 0, hasExpenses: false }` — `patchOverview` merges onto the real flags of `test@example.com`, whose steps are all done) | at 1440: the tile's box is right of THE tile's and top-aligned with it; Sintesi's top is below the tile's bottom; no grid cell beside THE tile is empty (THE tile's bottom ≥ Composizione's bottom − 1) | give the cell `desktop:col-span-12` |
| P2 | e2e · `e2e/overview.mobile.spec.ts` | at 390, the untouched flags of P1: no «Il resto della pagina», the tile open with «Comincia»; with one instrument held (`flags: { assetCount: 1, assetDocCount: 1, instrumentDocCount: 1, instrumentHeldCount: 1, snapshotCount: 0, hasExpenses: false }`): the tile is the first closed row, aside «Prossimo: la prima voce»; no horizontal scroll | put the row after Sintesi |
| P3 | e2e · `e2e/overview.tablet.spec.ts` | 768, the untouched flags of P1: the open tile spans both columns; 1024×768, untouched: the index holds the open tile alone — no «Il resto della pagina», no other row — and the verdict has no strip; 1024×768, the one-instrument flags of P2: the row is the first of the index and shows its aside | drop `WIDE_CELL_CLASS`; render `PageRest` when `firstRun` |
| P4 | e2e · `e2e/primi-passi.spec.ts` (a test of its own with a SECOND throwaway user, created as the file's walk creates its own (`credentials('signUp')`, `writeDoc`, `purge`) — the Auth emulator's REST API, the two documents registration writes — and deleted with its documents in `afterAll`; never the user that walk completes) | the fresh user's Panoramica shows the tile → «Comincia» lands on the path → back → «Nascondi» → the tile is gone and the focused element is the verdict's box (`#panoramica-verdetto`, `OVERVIEW_VERDICT_ID`) → reload → still gone; `userPreferences/{uid}.primiPassiHidden` is true | write to `localStorage` instead; drop the focus call |

## 7. Guided verification (WORKFLOW.md § 2)

Expected outcome declared first. Emulators; phases B–E by a throwaway Playwright script at 1440, 768, 1024×768 and
390 on throwaway users.

- A. Invariance: `test@example.com` — the Panoramica at the four widths is pixel-identical to `develop` (no tile,
  THE tile on two rows); the network shows no `userPreferences` read from the page beyond the theme's.
- B. A fresh user: at 390 the first-run screen (verdict «Non hai ancora registrato nessuno strumento.», THE tile,
  «Primi passi» open, nothing else); at 1440 the tile beside THE tile, the grid below.
- C. The same user after an account of 1.000 € created through the path: at 390 the strip and «Il resto» are back,
  the tile is the first closed row «Prossimo: la prima voce»; the action reads «Continua». After the expense and
  the snapshot: no tile.
- D. Under the UI: «Nascondi» on a second fresh user writes `primiPassiHidden: true` on that user's
  `userPreferences` and nothing else; `colorTheme`, if present, is intact (merge). The failed write: on a third
  fresh user the script aborts the page's Firestore write requests with `page.route` for the click — the toast
  «Errore nel nascondere i primi passi» shows and the tile stays (no test of § 6 covers the toast).
- E. Negative: shared account — a co-owner of the second user's account (granted through the emulator) sees the
  tile again (their own choice is unset) while the owner does not; the demo uid sees none. A third fresh user with
  three monthly snapshots planted and no expense: no tile.
- F. The owner, on the emulators with the credentials handed over: the first-run screen at 390 and at 1440, the
  walk, «Nascondi». On production his account shows no tile: expected.
- G. Throwaway users, their documents and the script deleted.

## 8. Putting it into service

No rule, no index, no migration. Measures: `npm run perf:budget` (`/dashboard` inside its ceiling: the tile is a
lazy chunk; a raise of at most 1 KB gz with `raisedBy` and the register row), then `npm run mobile:census --
--email=census@example.com` and `npm run mobile:budget` on the same :3200 build — expected unchanged, the fixture
being a complete account. Phases A–E in the session, phase F by the owner on the emulators; once F is closed and
the commit is in `develop`, the owner opens the PR `develop` → `main` (index § 8 rule 14).

## 9. Documentation

- `doc/guide/primi-passi.md` — § La tile: when it shows (the four endings), the two compositions, the viewer's
  choice and where it is stored, § Per-page blind spots: a restored copy of the preferences can show the tile for
  one read on a device where it was hidden elsewhere; hidden is for good; a co-owner's choice is their own and
  holds on every account they see, their own included (decision 118); the tile's chunk is lazy, so its cell is
  empty for one round trip; an
  account that follows its net worth alone loses the tile at the third snapshot; deleting the last expense of a
  young account brings the step back.
- `doc/guide/panoramica.md` — the row in § Composizione mobile (first row, the first-run screen), the 1440 layout
  line, § Files.
- `doc/guide/prima-schermata-misure.md` — the tile recorded as not measured (the fixture is complete), with the
  reason.
- `doc/guide/cache-persistita.md` — the new persisted prefix.
- `doc/guide/velocita.md` § Registro dei tetti alzati — the row of `/dashboard` only if its ceiling was raised
  (with its `raisedBy`).
- `doc/guide/account-condiviso-demo.md` — one line: the steps are the owner's, the choice to hide the viewer's.
- DESIGN.md and PRODUCT.md — § 4.6, by hand.
- AGENTS.md § 3 — the stubs touched, at equal or shorter length.
- CLAUDE.md — a Key Features line «**Primi passi**: «cosa mi manca per cominciare?» … doc/guide/primi-passi.md»;
  «Latest» REPLACED whole; its length in characters, counted with `node`, goes in the session's summary (index § 8 rule 10).
- README.md — the feature in the list of what the user sees; `Draft Release Temp.md` — the entry for the whole
  feature (signal, path, tile).
- `doc/esperienza/README.md` § 6 — the row of 03 to `implemented`.

## 10. Declared out of scope

- The empty states' actions and the category selected in `ExpenseDialog` → ESP-04.
- A way to show the tile again after «Nascondi» → not planned (choice c).
- The tile in `mobile:budget` → not planned (choice e).
- `ColorThemeContext` reading through the new hook → not planned (choice b).

## 11. The prompt that implements it

```
Ciao, in questa sessione vorrei implementare la spec doc/esperienza/ESP-03-primi-passi-tile.md

Contesto, prima di toccare qualsiasi file (le regole del repo cambiano il modo di lavorare):
- Leggi WORKFLOW.md (regole di sessione e di collaudo; l'ultima sezione dice come si
  applicano in questo repo)
- Leggi AGENTS.md (pattern, convenzioni, gotcha)
- CLAUDE.md (l'indice: che cos'è e dove sta ogni cosa, lo stato corrente) è già nel
  contesto: usalo per trovare la guida giusta
- Leggi la spec per intero e l'indice della serie doc/esperienza/README.md (decisioni, contratti
  condivisi, regole della serie)
- Leggi doc/guide/primi-passi.md, doc/guide/panoramica.md, doc/guide/prima-schermata.md,
  doc/guide/prima-schermata-misure.md, doc/guide/cache-persistita.md,
  doc/guide/account-condiviso-demo.md, doc/guide/stati.md, doc/guide/velocita.md,
  doc/guide/e2e-emulatori.md e doc/guide/e2e-playwright.md PRIMA di scrivere codice in quei domini
- Tocca la UI: leggi DESIGN.md (The First-Screen Rule, The Closed-Row Rule, The Tile Grid Rule, The
  Absence-Has-Three-Names Rule, The Status-Is-The-Reading Rule) e PRODUCT.md prima di disegnare.
  DESIGN.md è normativo e non si rigenera: l'unica modifica è la frase del § 4.6, a mano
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

Implementa la spec così com'è scritta, nell'ordine: il campo, la chiave, il prefisso persistito e
lib/hooks/useUserPreferences.ts (§ 4.1, già scritto; U3, H1), le parole (§ 4.2, già scritte; U1), l'id
della riga e i due record (§ 4.3; U2), la tile (§ 4.4; D1), la pagina (§ 4.5; D2–D4), i test e2e
(P1–P4), le due frasi a mano (§ 4.6), perf:budget, mobile:census e mobile:budget, i documenti del § 9
e la riga 03 di doc/esperienza/README.md § 6 a `implemented`. OGNI test del § 6 va visto rosso con la
sua mutazione prima di tenerlo.

Fermati e chiedimi se: ESP-01 (ritirata: doc/guide/panoramica.md § The materialized summary) o ESP-02 (ritirata:
doc/guide/primi-passi.md) non sono in develop come li descrivono le due guide (mancano
resolvePrimiPassi / shouldShowPrimiPassi, la route /dashboard/primi-passi o
lib/utils/primiPassiNarrative.ts); a 1440 la griglia del § 4.5 lascia una cella vuota accanto a
Patrimonio (P1 rosso con le classi della spec); mobile:budget diventa rosso sulla Panoramica; un
tetto di perf:budget si alzerebbe di più di 1 KB gz.

Collaudo: § 7, fasi A–E e G in questa sessione sugli emulatori, con utenti usa e getta; la F è automatica (sotto).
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

Model: **Opus 5.5**, effort **medium** — an M spec on a composed first screen (the mobile budget, the tablet
stage, the desktop grid) with a persisted-cache key and the shared account's viewer/owner split. Estimated size: M
(three new files, about ten touched, 12 tests).
