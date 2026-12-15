# ESP-15 — The verdict's drawing on a phone: a packed strip, «Il perché» for the visit, the verdict's height in the budget

> Series `doc/esperienza/` (index: [README.md](README.md)). Depends on nothing; ESP-16…20 depend on it (the
> height recorded here is the ceiling their cuts are measured against). Written on 2026-12-05; every `file:line`
> is cited @ a17ae44d. Owner's point 5; decisions 20, 21, 22, 23, 25, 131.

## 1. The problem today (evidence on the code)

- **A value over nine characters takes a whole row of the strip.** `components/ui/verdict-strip.tsx ›
  VerdictStrip`: `WIDE_CELL_CHARS = 9` (29), `wide = text.length > WIDE_CELL_CHARS` (50), cell class
  `wide ? 'basis-full tablet:basis-0' : twoByTwo ? 'basis-[calc(50%-0.25rem)] tablet:basis-0' : 'basis-0'` (55).
  A `null` cell's reason counts the same way. Each extra row is a 44px button plus the 8px gap: Patrimonio's
  «+9183,42 €» sits alone above «Liquidità» (`perf/mobile-budget.json`, `patrimonio` 390, `raisedBy`
  2026-10-14), Panoramica's «+3000,00 €» the same (`panoramica` 390, `raisedBy` 2026-10-11).
- **The figure is 22px** (`text-[22px] leading-none tabular-nums @max-[110px]:text-[18px]`, 64) in a mono face
  whose glyph is 0,6em wide: ten glyphs need 132px, a third of a phone's 358px is 114px.
- **The strip carries 8px under it** (`my-2`, 46) before a 44px button whose text is centred.
- **«Il perché» is a row of the device's memory.** `lib/hooks/useMobileSections.ts › useMobileSections`:
  `known = [...sections ids, restId]` (194), `createSectionHandler` writes the stored list ± the id (134–137),
  `lib/utils/mobileSections.ts › VERDICT_REST_SECTION` (18, «so the memory remembers it»). A device that opened
  it once reads the whole paragraph on the first screen at every visit, on every page: pinned by
  `e2e/mobile-composition.hof.mobile.spec.ts` («is remembered across a reload», 184–195) and
  `__tests__/mobileSections.test.ts` («should remember the verdict rest as a row», 75–77; the three
  `nextSectionsForAll` tests, 93–111).
- **Two strip cells write that memory with nothing to show.** `components/allocation/AccumuloTab.tsx ›
  handleStripOpen` (224–228) and `components/assets/AndamentoTab.tsx › handleStripOpen` (278–284) call
  `restCollapse?.onOpenChange(true)` without checking that a rest exists; `app/dashboard/page.tsx` (453, 471–476)
  and `app/dashboard/history/page.tsx › handleStripOpen` do check (`hasRest`).
- **No budget holds the verdict's height.** `scripts/mobileCensus.mjs` writes it as a diagnostic
  (`diagnostics.verdict.height`, 222); `lib/utils/mobileBudget.ts › MobileMetrics` (35–44) and `CEILING_METRICS`
  (27) do not know it; `doc/guide/prima-schermata.md` (93–94) calls it «non vincolante». Measured at 390 on the
  census fixture on 2026-11-24 (an untracked local run): from 80px (Obiettivi) to 390px (Analisi).
- **The re-render census never taps «Il perché».** In `scripts/perfRenderCensus.mjs › scenarioRunners`
  (238–332) the only scenario that taps on Hall of Fame is `'hall-of-fame'` (291–310: the Anni row, `--mobile`
  only); its contract («never … `PageVerdict` or `VerdictStrip`», 49–55)
  is prose read by hand, the baseline «20 components per tap» is in `doc/guide/velocita-census.md` (40–47).
- **The scope line is already small**: 13px/1,45 on the Cashflow tabs (`AnalisiTab.tsx:866`,
  `ExpenseSplitTab.tsx:211`, `ExpenseTrackingTab.tsx:996`), 12px/1,5 on FIRE
  (`components/fire-simulations/FireLockScope.tsx`, 9–11) and Rendimenti (`app/dashboard/performance/page.tsx`,
  868–875). `PageVerdict` gives it no class of its own (`components/ui/page-verdict.tsx`, 118–119, 130, 157).

## 2. Goal and acceptance criteria

On a phone the verdict takes less room without losing a word: the strip packs its cells in halves, thirds and
quarters of a row, the space under it goes, «Il perché» closes again at every visit, and the verdict's height
becomes a ceiling of `mobile:budget` — recorded at today's values first, then at the new ones. From 768 up
nothing is redrawn.

1. Below `tablet:` the strip is a twelve-column grid and each cell takes the span `stripCellSpans` gives it;
   from `tablet:` every cell shares one row as today. Proof: U1, U2, D1, X1.
2. Below `tablet:` a figure is 18px, 16px in a cell narrower than 100px; from `tablet:` 22px (18px in a cell
   narrower than 110px) as today. No figure and no label is wider than its cell at 390 and at 360 — 360px is the
   narrowest phone the app declares (decision 131). Proof: D1, X1.
3. Below `tablet:` the strip has no bottom margin; from `tablet:` it keeps its 8px. Proof: D1.
4. «Il perché» opens for the visit: a tap writes nothing to `localStorage`, a reload finds it closed, an id
   remembered before this spec is ignored at read and removed at the first write of a row. Proof: U3, H1, X2.
5. A strip cell that opens «Il perché» on Accumulo and Andamento opens it only when a rest exists; otherwise the
   focus goes to the verdict. Proof: D2, D3.
6. `verdictHeight` is a ceiling of the budget on the 63 entries (21 surfaces × 390, 768, 1024), at zero
   tolerance: a taller verdict is red, an entry without the value is red. Proof: U4, U5, U6, the census selftest.
7. On the same machine and day, every `verdictHeight` measured after the drawing is ≤ the one measured before
   it; the two columns are in `doc/guide/prima-schermata-misure.md`. Proof: phase A.
8. `npm run perf:census -- --mobile --scenario=hall-of-fame-perche` exists; a tap on «Il perché» renders at most
   20 components, none of them a tile or `VerdictStrip`; the measure is in `doc/guide/velocita-census.md`.
   Proof: phase A.
9. `mobile:census` + `mobile:budget` and `perf:budget` close green; an entry widens only on `figuresAboveFold` or
   `figuresOutsideVerdict`, each with its `raisedBy` and its register line (decision 25). Proof: phase A.
10. DESIGN.md says the new packing and the visit-only «Il perché»; the sidecar's copies are identical. Proof: the
    node check of § 4.8.

## 3. Decisions

**The owner's** (index § 3): 20 (the headline stays 24px: nothing here touches it) · 21 (the strip packed in
thirds and quarters, figures 18px, 16px on a narrow cell) · 22 (the caption at 13px, the margin under the strip
removed, the sentence's leading stays 1,6) · 23 («Il perché» for the visit only) · 25 (a session tightens freely
and widens only `figuresAboveFold` / `figuresOutsideVerdict`, with `raisedBy` and a register line; any other
worsening stops it) · 131 (360px is the declared minimum width: written in DESIGN.md and in the guide; nothing
is computed or tested below it).

**Adopted, reversible** (declared in the index § 4):
- (a) The verdict's height is a zero-tolerance ceiling of `mobile:budget`, recorded at today's values before the
  drawing changes (the owner delegated the choice, Q9); the loading skeleton keeps its shape (Q11).
- (b) A cell's span comes from the length of what it prints, by constants computed for a 360px phone (328px of
  content, 8px gaps, mono glyph 0,6em): a figure of ≤ 7 glyphs fits a quarter, ≤ 9 a third, ≤ 14 a half; a
  reason (13px, two lines) of ≤ 18 characters a quarter, ≤ 24 a third, ≤ 44 a half.
- (c) Four cells that would fall three and one become two and two.
- (d) In a row the figures share the bottom edge (`justify-end`): a label on two lines never lowers its figure.
- (e) From `tablet:` nothing is redrawn — one row, 22px, the 8px under the strip.
- (f) «For the visit» means while the page (or the tab) stays mounted; the state is the hook's, in memory.
  `resolveOpenSections` keeps its signature: the hook stops listing the rest among `known`.
- (g) The guard of criterion 5 moves the focus to the verdict (`acc-verdetto`, `and-verdetto`), as the Panoramica
  does.
- (h) A surface without a verdict records `verdictHeight: 0`.
- (j) This session records the new metric and tightens nothing it did not move (§ 4.7): `--tighten` rewrites
  every metric that reads better, so after it every other metric is put back to its value in HEAD — a `screens`
  that oscillates (decision 72, `cashflow-budget` @ 390) would be red at the next run.
- (k) `verdictHeight` stays at zero tolerance although a verdict names months and years and can grow a line on
  another day with the code unchanged. A later session that reads it red on a surface its diff does not touch
  proves it on the starting code the same day (the stash proof of doc/guide/prima-schermata.md for a value that
  flips), widens the entry with `raisedBy` naming the day and its register line, and goes on: it is the one
  widening outside decision 25's two metrics, and only with that proof.
- (l) A cell's label breaks inside its cell (`[overflow-wrap:anywhere]`): a one-word label wider than a quarter
  never widens the cell; the span stays computed on the figure or the reason.
- (i) The new re-render scenario has no threshold, like the others: it is read by hand; 20 per tap is its
  ceiling, widened only with a line in `doc/guide/velocita-census.md`.

**Overturned** (index § 4): decision 22 asked for «la riga di ambito a 13px» on the premise that it was larger.
It is 13px on the Cashflow tabs and 12px on FIRE and Rendimenti (§ 1): no scope line changes size here, and no
shared scope component is born. The saving of that decision is the margin alone.

## 4. Solution

### 4.1 Pure — `lib/utils/verdictStrip.ts` (contract C19)

```ts
export type StripSpan = 'full' | 'half' | 'third' | 'quarter';

/** Columns of the phone's twelve-column strip. */
const SPAN_COLUMNS: Record<StripSpan, number> = { full: 12, half: 6, third: 4, quarter: 3 };

/**
 * The longest printed FIGURE each span holds, in glyphs (spaces not counted: the unit sits at 0.2em). Computed at
 * 360px — 328px of content, 8px gaps, a mono glyph 0.6em wide: a quarter is 76px (7 glyphs at 16px), a third
 * 104px (9 at 18px), a half 160px (14 at 18px). Held by e2e/verdict-strip.mobile.spec.ts.
 */
export const STRIP_FIGURE_MAX_GLYPHS = { quarter: 7, third: 9, half: 14 } as const;

/** The longest REASON of a `null` cell each span holds on two lines of 13px, in characters. */
export const STRIP_REASON_MAX_CHARS = { quarter: 18, third: 24, half: 44 } as const;

/** The narrowest span that holds what the cell prints: its figure, or its reason. */
export function minStripSpan(figure: StripFigure): StripSpan {
  const segment = formatStripFigure(figure);
  const length = segment ? segment.text.replace(/\s/g, '').length : (figure.reason ?? '').length;
  const caps = segment ? STRIP_FIGURE_MAX_GLYPHS : STRIP_REASON_MAX_CHARS;
  if (length <= caps.quarter) return 'quarter';
  if (length <= caps.third) return 'third';
  if (length <= caps.half) return 'half';
  return 'full';
}

/**
 * The span of each cell below `tablet:`, in the cells' own order (the DOM order is the reading order). Rows are
 * filled greedily: a cell joins the row while the row's needs fit twelve columns; then the row is drawn whole —
 * one cell full, two as halves, three as thirds (or a half and two quarters when one needs the half), four as
 * quarters. Three and one read worse than two and two: a lone figure on its own row.
 */
export function stripCellSpans(figures: readonly StripFigure[]): StripSpan[] {
  const needs = figures.map((figure) => SPAN_COLUMNS[minStripSpan(figure)]);
  const rows: number[][] = [];
  let used = 0;
  needs.forEach((need, index) => {
    const row = rows[rows.length - 1];
    if (!row || used + need > 12) {
      rows.push([index]);
      used = need;
    } else {
      row.push(index);
      used += need;
    }
  });
  if (rows.length === 2 && rows[0].length === 3 && rows[1].length === 1 && needs.every((need) => need <= 6)) {
    rows.splice(0, 2, [0, 1], [2, 3]);
  }
  const spans: StripSpan[] = [];
  for (const row of rows) {
    const half = row.findIndex((index) => needs[index] === 6);
    row.forEach((index, position) => {
      spans[index] =
        row.length === 1 ? 'full' : row.length === 2 ? 'half' : row.length === 4 ? 'quarter' : half === -1 ? 'third' : position === half ? 'half' : 'quarter';
    });
  }
  return spans;
}
```

A row of three holds a half only as (6, 3, 3) in some order — any other need would pass twelve — so the half
and two quarters always fit.

### 4.2 The strip — `components/ui/verdict-strip.tsx`

`WIDE_CELL_CHARS` and `twoByTwo` are deleted with their comments. The docblock says the new packing.

```tsx
/** Literal classes: Tailwind reads them from the source. */
const SPAN_CLASS: Record<StripSpan, string> = {
  full: 'max-tablet:col-span-12',
  half: 'max-tablet:col-span-6',
  third: 'max-tablet:col-span-4',
  quarter: 'max-tablet:col-span-3',
};

export function VerdictStrip({ figures, onOpen, eyebrows }: VerdictStripProps) {
  if (figures.length === 0) return null;
  const spans = stripCellSpans(figures);

  return (
    <ul aria-label="Le cifre del verdetto" className="mt-2 mb-2 flex gap-2 max-tablet:mb-0 max-tablet:grid max-tablet:grid-cols-12 desktop:hidden">
      {figures.map((figure, index) => {
        const segment = formatStripFigure(figure);
        const target = eyebrows?.[figure.opens] ?? figure.label;
        return (
          <li key={figure.opens} data-span={spans[index]} className={cn('@container min-w-0 flex-1 basis-0', SPAN_CLASS[spans[index]])}>
            <button
              type="button"
              onClick={() => onOpen(figure.opens)}
              className="flex h-full min-h-11 w-full flex-col items-start justify-end gap-0.5 rounded-lg py-1 text-left active:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <span className={cn(TILE_SUB_EYEBROW_CLASS, 'max-w-full [overflow-wrap:anywhere]')}>{figure.label}</span>
              {segment ? (
                <span className="leading-none tabular-nums max-tablet:text-[18px] max-tablet:@max-[100px]:text-[16px] tablet:text-[22px] tablet:@max-[110px]:text-[18px]">
                  <NarrativeSegments segments={[segment]} />
                </span>
              ) : (
                <span className="text-[13px] leading-[1.3] text-muted-foreground">{figure.reason}</span>
              )}
              <span className="sr-only">, apre {target}</span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}
```

The `ul`'s `aria-label`, the `key`, the 44px button, `onOpen` and the `sr-only` target are unchanged: the census
(`scripts/mobileCensus.mjs`, 139), the e2e locators and the handlers keep working.

### 4.3 «Il perché» for the visit — `lib/utils/mobileSections.ts`, `lib/hooks/useMobileSections.ts` (contract C21)

`mobileSections.ts`:

```ts
/** The id of the verdict's «Il perché» — its panel's id, never a row of the memory since 2026-12: it opens for the visit. */
export const VERDICT_REST_SECTION = 'perche';

/** What «Apri tutte» / «Chiudi tutte» writes: every row, or none. */
export function nextSectionsForAll(known: readonly string[], open: boolean): string[] {
  return open ? [...known] : [];
}
```

`ResolveOpenSectionsInput.known`'s comment becomes «Every row of the page; the verdict's rest is not among them
(it opens for the visit, since 2026-12)». `resolveOpenSections` itself is unchanged: an id it does not know — a `perche` remembered before this
spec — is already dropped (68: `chosen.filter((id) => known.includes(id))`).

`useMobileSections.ts`:

```ts
// createSectionHandler gains `restId` (a constant of the page, like the key) between `defaults` and `setVisited`:
    const chosen = new Set(parseStoredSections(readStoredSections(key)) ?? defaults);
    // A device that remembered «Il perché» before 2026-12 forgets it at its first write.
    chosen.delete(restId);
    if (nextOpen) chosen.add(id);
    else chosen.delete(id);
    writeStoredSections(key, chosen);
```

`CachedRow` and `RebuildInput` gain `restId: string`; `sameBinding` also requires `prev.restId === restId`. In
the hook:

```ts
  const [restOpen, setRestOpen] = useState(false);

  const rowIds = sections.map((section) => section.id);
  const failedIds = sections.filter((section) => section.failed).map((section) => section.id);
  const failed = new Set(failedIds);
  const open = resolveOpenSections({ stored, known: rowIds, defaults: defaultOpen, failed: failedIds, dismissed });
  const openRows = rowIds.filter((id) => open.has(id));
  const eyebrows = Object.fromEntries(sections.map((section) => [section.id, section.eyebrow]));

  const [rowsCache, setRowsCache] = useState<ReadonlyMap<string, CachedRow>>(() => new Map());
  const current = rebuildRows(rowsCache, { known: rowIds, open, visited, failed, key, defaults: defaultOpen, restId, setVisited, setDismissed });
  if (current !== rowsCache) setRowsCache(current);

  // The verdict's rest: this visit's state, never the memory's. Pattern (3) again: ONE object until `open` changes,
  // and its handler is the state's own setter — born once, holding no render value.
  const [restRow, setRestRow] = useState<TileCollapse>(() => ({ id: restId, open: false, mounted: true, failed: false, onOpenChange: setRestOpen }));
  const rest: TileCollapse =
    restRow.id === restId && restRow.open === restOpen ? restRow : { id: restId, open: restOpen, mounted: true, failed: false, onOpenChange: setRestOpen };
  if (rest !== restRow) setRestRow(rest);

  const collapse = (id: string): TileCollapse | undefined => (!compact ? undefined : id === restId ? rest : current.get(id)?.collapse);
```

`reveal` passes `restId` to `createSectionHandler`; `setAll` uses `rowIds` where it used `rows`, drops its
`chosen` read and writes `nextSectionsForAll(rowIds, nextOpen)`; `allOpen` is `rowIds.every((id) =>
open.has(id))`. The file's header comment and `MobileSections.collapse`'s doc say that the rest is the visit's.

### 4.4 The two guards — `components/allocation/AccumuloTab.tsx`, `components/assets/AndamentoTab.tsx`

AccumuloTab: `const hasRest = splitVerdict(verdict).rest.length > 0;` beside `restCollapse` (205; `verdict` is the
memo at 188). AndamentoTab: `verdict` exists only after the early returns (339), so the line goes right after it and
`handleStripOpen` (278–284) moves below that line. In both files `splitVerdict` is imported from
`@/lib/utils/narrative` (neither imports that module today). In both, in `handleStripOpen`:

```ts
    if (section === VERDICT_REST_SECTION) {
      if (restCollapse && hasRest) restCollapse.onOpenChange(true);
      else document.getElementById(ACCUMULO_VERDICT_ID)?.focus({ preventScroll: true });   // ANDAMENTO_VERDICT_ID there
      return;
    }
```

- AccumuloTab: `const ACCUMULO_VERDICT_ID = 'acc-verdetto';` at module level; the existing
  `<div data-stage="verdict" …>` (269) gains `id={ACCUMULO_VERDICT_ID} tabIndex={-1}` and `outline-none` in its
  class list.
- AndamentoTab: `const ANDAMENTO_VERDICT_ID = 'and-verdetto';`; `PageVerdict` (368–374) is wrapped in
  `<div id={ANDAMENTO_VERDICT_ID} tabIndex={-1} className="outline-none">`.

### 4.5 The metric — `scripts/mobileCensus.mjs`, `lib/utils/mobileBudget.ts`, `scripts/mobileBudget.mts` (contract C20)

- `mobileCensus.mjs › measureFirstScreen`, in `metrics` (206–214), after `figuresOutsideVerdict`:
  `verdictHeight: verdict ? Math.round(verdict.getBoundingClientRect().height) : 0,`. The diagnostic
  `verdict.height` stays. `SELFTEST_EXPECTED` gains `verdictHeight: 200` and `actual` reads
  `metrics.verdictHeight` (the selftest's visible verdict is `height:200px`).
- `mobileBudget.ts`:
  ```ts
  export const CEILING_METRICS = ['screens', 'figuresAboveFold', 'figuresOutsideVerdict', 'verdictHeight'] as const;

  // MobileMetrics, after figuresOutsideVerdict:
    /** The verdict's box in px with «Il perché» closed; 0 where the surface has no verdict. A ceiling since 2026-12. */
    verdictHeight: number;

  // MobileViolation gains:
    | { kind: 'metric-not-recorded'; surface: string; viewport: MobileViewport; metric: CeilingMetric }

  // compareEntry, first line of the ceiling loop:
      if (typeof entry[metric] !== 'number') {
        violations.push({ kind: 'metric-not-recorded', surface, viewport, metric });
        continue;
      }

  // widenedMetrics, the ceiling line — a first recording is not a widening:
    for (const metric of CEILING_METRICS) if (typeof previous[metric] === 'number' && entry[metric] > previous[metric]) widened.push(metric);

  // tightenEntry — a value the entry does not have yet takes the measure:
    const pick = <M extends NumericMetric>(metric: M, better: (a: number, b: number) => number) =>
      current && typeof current[metric] === 'number' ? better(measured[metric], current[metric]) : measured[metric];
    // …and, after figuresOutsideVerdict:
      verdictHeight: pick('verdictHeight', Math.min),
  ```
  `describeMobileViolation` gains, before the switch closes, ``case 'metric-not-recorded': return `${where}:
  ${v.metric} non è nel budget — si registra con --tighten su una corsa completa`;`` (`where` is the
  `${v.surface} @ ${v.viewport}` already declared at 356).
- `mobileBudget.mts`: the table gains the column «verdetto px» after «screens» (`m ? m.verdictHeight : '-'`).

### 4.6 The re-render scenario — `scripts/perfRenderCensus.mjs`

In `scenarioRunners`, after `'hall-of-fame'`, and one paragraph in the header (40–55) beside that scenario's:

```js
  async 'hall-of-fame-perche'(page, cdp) {
    if (!MOBILE) throw new Error('hall-of-fame-perche: «Il perché» exists only below 1440 — run with --mobile');
    await page.goto(`${BASE}/dashboard/hall-of-fame`, { waitUntil: 'load' });
    await page.waitForFunction(isPageSettled, { previousHeading: null, needsEuro: true }, { timeout: 30_000, polling: 100 });
    const perche = page.locator('main button[aria-controls="perche-panel"]');
    await perche.waitFor({ state: 'visible', timeout: 30_000 });
    await page.waitForTimeout(1_000);
    // Two taps first, as `hall-of-fame` does: every measured tap toggles a state already visited.
    await perche.click();
    await page.waitForTimeout(600);
    await perche.click();
    await page.waitForTimeout(600);
    return record(page, cdp, 4, async () => {
      for (let i = 0; i < 4; i++) {
        await perche.click();
        await page.waitForTimeout(400);
      }
    });
  },
```

Its contract, written in the header: a tap on «Il perché» renders the page that holds the controller,
`PageVerdict` with what it prints, and `PageRest` — never a tile, never `VerdictStrip`; at most 20 components.
It runs on `census@example.com` (its 47 snapshots give Hall of Fame's verdict a rest).

### 4.7 The two measures and the table

The order is the proof of criterion 7, on ONE machine in ONE day, between the 5th and the second-to-last day of
the month (`mobileCensus.mjs`, 388–395):

1. Implement § 4.5 only. `perf:build`, `perf:serve`, `npm run mobile:census -- --email=census@example.com`,
   `npm run mobile:budget -- --tighten`, then restore by hand every metric other than `verdictHeight` to its
   value in HEAD (`git diff perf/mobile-budget.json` shows only `verdictHeight` added on the 63 entries): this
   session records the new metric and tightens nothing else. Copy `.mobile-census/last-run.json` to the scratch folder: it is the «prima» column.
2. Implement § 4.1–4.4. Stop `perf:serve`, rebuild, serve, census again, `--tighten`, then restore by hand every
   metric other than `verdictHeight`, `figuresAboveFold`, `figuresOutsideVerdict`, `tilesAboveFold` and
   `tilesFullyAboveFold` on the surfaces whose verdict moved (`cashflow-budget` @ 390 `screens` stays 1.86).
   Every `verdictHeight` is ≤ its «prima». An entry that would widen on `figuresAboveFold` or `figuresOutsideVerdict` (THE tile rose) is
   widened by hand with `raisedBy: "<date>: ESP-15, …"` chained to the reasons it had, and gets its line in the
   register; any other red is a stop.
3. `npm run mobile:budget` and `npm run perf:budget` green.
4. A profile build with the names kept (`npm run perf:build -- --profile --no-mangling`: on `--profile` alone
   `byName` reads mangled names, `scripts/perfRenderCensus.mjs`, 54), then
   `npm run perf:census -- --mobile --runs=3 --email=census@example.com --scenario=hall-of-fame,hall-of-fame-perche`:
   read `byName` for both scenarios.

`doc/guide/prima-schermata-misure.md` gains, above the register, «## L'altezza del verdetto»: ONE table, a row
per surface, the columns «390 prima / dopo», «768 prima / dopo», «1024 prima / dopo» in px, and under it one line
with the date, the two commits and the machine as the register's lines name it (never the owner's own name for
it).

### 4.8 DESIGN.md, by hand (never regenerated)

Each change in the form «(amended <date of the session> — before: …; after: …)», as the Generated Markdown
bullet does (451).

- **Page Verdict bullet** (514): «`strip` (`VerdictStrip`, at most four cells, a long cell on a row of its own
  below `tablet:`)» → «`strip` (`VerdictStrip`, at most four cells; below `tablet:` packed in halves, thirds and
  quarters of a row by what each cell prints — `stripCellSpans` —, figures at 18px, 16px in a cell narrower than
  100px; the spans are computed for a 360px phone, the narrowest the app declares; amended <date> — before: a value over nine characters took a row of its own and figures were 22px)». The
  same in the sidecar's `components[0].description`.
- **Small-Screen Composition diagram** (563): `[strip — ≤ 4 cells, 44px each]                one row from tablet:`
  → `[strip — ≤ 4 cells, 44px each]                packed below tablet:, one row from it`.
- **The Closed-Row Rule** (578), after «…absent or unreadable storage means the page's defaults.»: «The verdict's
  «Il perché» is not a row of that memory (amended <date> — before: it was remembered as the row `perche`): it
  opens for the visit and the next one finds it closed.» The same in the sidecar's `narrative.rules[30].body`.
- **Small-Screen Composition**, its opening paragraph, one sentence added (decision 131): «The narrowest phone the
  app is composed for is 360px wide: below it nothing is promised.» The same sentence in
  `doc/guide/prima-schermata.md` (§ 9).
- The check (texts patched with the Edit tool, never inside a shell string):
  `node -e "const md=require('fs').readFileSync('DESIGN.md','utf8');const j=require('./.impeccable/design.json');console.log(md.includes(j.narrative.rules[30].body), md.includes(j.components[0].description.slice(-200)), md.includes('stripCellSpans'))"`
  prints `true true true`.

## 5. Constraints and traps

- **The First-Screen Rule**: here it means that a shorter verdict lifts THE tile and its figures above the pill.
  The session tightens what improves and widens only the two figure counts, each with a reason (decision 25); a
  `screens`, a tile floor or a closed row that worsens stops it.
- **One composition below 1440**: the packing is CSS (`max-tablet:`) on one DOM; nothing reads the width in
  JavaScript, so nothing can paint twice.
- **The census's selectors**: `ul[aria-label="Le cifre del verdetto"]` and the `page-verdict` view-transition
  name are not renamed; `data-span` is the only new attribute.
- **The hook's TWO RULES** (`useMobileSections.ts`, 15–24): `collapse(id)` answers the same object until that
  row changes — the rest's object too — and a handler holds no render value. No ref is read in render; the
  rest's cache settles during render like the rows' (AGENTS.md § React Compiler, pattern 3).
- **`sections` and `defaultOpen`** stay module-level constants at every call site; no call site changes.
- **Targets**: every cell and «Il perché» stay 44px high (`min-h-11`).
- **The reference machine**: before the first `--tighten` the session asks the owner whether this is the
  budget's machine (`doc/guide/prima-schermata.md`, 183–185); `--tighten` runs only on a complete run of
  `census@example.com` with no Yahoo answer.
- **Windows**: `perf:serve` is stopped before `perf:build`; the build → serve → census chain starts detached
  (WORKFLOW.md § 3); a process is stopped by PID with `taskkill`, never `pkill`.
- **No owner data**: every figure in a test and in the table comes from the fixtures.
- **No dependency upgrade.**

## 6. Tests per level (each with the mutation that proves it)

| # | File | Asserts | Mutation that must turn it red |
| --- | --- | --- | --- |
| U1 | verdictStrip | `minStripSpan`: a figure of 7 glyphs → quarter, 8–9 → third, 10–14 → half, 15 → full, the space before «€» not counted; a reason of 18 / 24 / 44 / 45 characters → quarter / third / half / full | count the space |
| U2 | verdictStrip | `stripCellSpans`: [«+3000,00 €», «+12,34%», «45%»] → three thirds; [«+9183,42 €», «12,3%»] → two halves; [«+123.456,78 €», «+12,34%», «45%»] → half, quarter, quarter in that order; four of ≤ 7 glyphs → quarters; needs (4, 3, 3, 3) → four halves; a full among four keeps its row; one cell → full; none → `[]` | drop the two-and-two rule |
| U3 | mobileSections | `nextSectionsForAll(known, true)` is the rows, `false` is `[]`; `resolveOpenSections` with `stored: ['perche', 'hof-anni']` and `known` without the rest opens `hof-anni` only | `resolveOpenSections` without the `known.includes` filter (the stored `perche` opens); `nextSectionsForAll` returning `[...known, VERDICT_REST_SECTION]` when `open`. (In `__tests__/mobileSections.test.ts` the three tests of `describe('nextSectionsForAll')` (93–111), all on the four-argument signature § 4.3 removes, are replaced by the two cases above; «should remember the verdict rest as a row» (75–77) is deleted; `KNOWN` (26) loses `VERDICT_REST_SECTION`; the header comment's sentence on `restId` (6–7) goes) |
| U4 | mobileBudget | a `verdictHeight` one px over its entry → `over-ceiling`; equal → green | take the metric out of `CEILING_METRICS` |
| U5 | mobileBudget | an entry without `verdictHeight` → `metric-not-recorded`; against a HEAD entry without it, recording it is no `widened-without-reason`; raising it later without `raisedBy` is | compare `undefined` as a number |
| U6 | mobileBudget | `tightenBudget`: an entry without the value takes the measure; a lower measure lowers it; a higher one leaves it | `Math.max` |
| D1 | verdictStripView (new, `.test.tsx`) | three cells render `data-span` from `stripCellSpans`, the matching `max-tablet:col-span-*`, the `ul` with `max-tablet:mb-0` and `max-tablet:grid-cols-12`, the button with `justify-end`, the label with `[overflow-wrap:anywhere]`; a `null` cell prints its reason; a click calls `onOpen` with `opens` | hard-code `col-span-6` |
| H1 | useMobileSections (new, `.test.tsx`; `useCompactLayout` mocked true) | opening the rest: `collapse(restId).open` true, `localStorage` untouched, a row's `collapse` the SAME object as before; a remount finds it closed; storage `["perche","row-a"]` → rest closed, `row-a` open; toggling `row-b` writes `["row-a","row-b"]`; `setAll(true)` writes the rows only | put `restId` back in `known` |
| D2 | accumuloTab (new, `.test.tsx`; the data hooks mocked as `__tests__/andamentoTab.test.tsx` does, `useCompactLayout` true, and `describeAccumuloVerdict` / `selectAccumuloStrip` mocked to return a verdict with no rest and one cell opening `VERDICT_REST_SECTION`) | the cell calls no `onOpenChange` and focuses `#acc-verdetto`; with a rest it opens | remove `hasRest` |
| D3 | andamentoTab (`.test.tsx`) | the same on `#and-verdetto` | remove `hasRest` |
| X1 | `e2e/verdict-strip.mobile.spec.ts` (new) | Panoramica, Patrimonio, Previdenza and Monte Carlo of the base account at 390, then with the viewport set to 360×780: every `li` of the strip has `scrollWidth <= clientWidth`; a figure's `font-size` is 18px, or 16px where the `li` is under 100px wide; Patrimonio's two cells share one `top`. Hall of Fame's strip is checked the same way in `e2e/mobile-composition.hof.mobile.spec.ts` (project `hof-mobile`, after «Aggiorna i record») | — |
| X1t | `e2e/verdict-strip.tablet.spec.ts` (new) | Panoramica, Patrimonio, Previdenza and Monte Carlo of the base account, at 768×1024 and 1024×768: the strip's cells share one `top` and every figure is 22px | — |
| X2 | `e2e/mobile-composition.hof.mobile.spec.ts` | the test «is remembered across a reload» is rewritten: after the tap the panel is open and `localStorage` holds no `perche`; after the reload «Il perché» is `aria-expanded="false"`; with `["perche","hof-anni"]` planted before the load, Anni is open and «Il perché» closed | — |

## 7. Guided verification (WORKFLOW.md § 2)

A. Invariance and measures: `npx tsc --noEmit`, `npm run lint`, Vitest under the three zones, `npx knip`,
`npm run build`; `npm run mobile:census -- --selftest`; then § 4.7 in its order — the two censuses, the table, the
register lines, `mobile:budget` and `perf:budget` green, the profile build (`--profile --no-mangling`) and the two scenarios read in `byName`.
B. The whole E2E suite, headless, in the app's Terminal panel (`npm run test:e2e`): the strip is on every
composed page. C. A throwaway Playwright script: the first screen at 390 and at 360 of the 21 surfaces, before and
after, side by side, on the census fixture; `npx impeccable detect` on `verdict-strip.tsx`. D. The node check of
§ 4.8 prints `true true true`. E. Reduced motion and keyboard: «Il perché» and each cell with Tab, Enter and
Space at 390; a screen reader's name for a cell is unchanged («…, apre Anni»). F. The owner, in the 390 × 844 window the session opens on the emulator (WORKFLOW.md § 2; his
phone cannot reach emulators bound to 127.0.0.1):
Panoramica, Patrimonio, Previdenza and two pages he picks — the packed strip, the smaller figures, «Il perché»
closed again after leaving the page; and the table of § 4.7. G. Throwaway scripts, screenshots and the copied
run deleted.

## 8. Putting it into service

No rule, no index, no migration: a device's stored `perche` is ignored from the first load and removed at its
first write. PR `develop` → `main` at the end of this spec.

## 9. Documentation

- `doc/guide/prima-schermata.md` — `verdictHeight` among the metrics (the table, its direction, zero tolerance,
  `metric-not-recorded`); the sentence at 93–94 no longer calls the height non-binding; the rule of choice (k)
  (a `verdictHeight` red on an untouched surface: the stash proof, then `raisedBy`); the sentence on the 360px
  minimum (decision 131).
- `doc/guide/prima-schermata-misure.md` — «L'altezza del verdetto» (§ 4.7); the fixture table rewritten
  from the JSON; a register line per widened entry, the newest first.
- `doc/guide/velocita-census.md` — the scenario, its contract, its measure (medians of 3) beside Hall of Fame's.
- `doc/guide/hall-of-fame.md` § Composizione mobile — the strip's packing (the sample page), «The memory» line,
  the second scenario.
- «The memory» line of `allocazione.md` (231), `cashflow-analisi.md` (273), `cashflow-budget.md` (158),
  `cashflow-dividendi.md` (420), `cashflow-divisione.md` (165), `cashflow-tracciamento.md` (260),
  `centri-di-costo.md` (176), `fire.md` (294), `fire-coast.md` (106), `fire-monte-carlo.md` (74),
  `fire-what-if.md` (58), `panoramica.md` (323, and 315: the strip no longer on two lines),
  `patrimonio.md` (416), `previdenza.md` (228), `rendimenti.md` (282), `storico.md` (155): «Il perché» is the
  visit's, never the memory's.
- `doc/guide/allocazione.md` and `doc/guide/patrimonio-andamento.md` — the guard and the verdict's id.
- AGENTS.md — nothing (it does not describe the rest's memory).
- DESIGN.md and `.impeccable/design.json` — § 4.8.
- AGENTS.md — where it describes `useMobileSections`, the rest as the visit's state.
- CLAUDE.md — «Latest» replaced. README.md — nothing (no user-visible feature named there changes).
- `doc/esperienza/README.md` § 6 — the row of 15 to `implemented`; § 7 — C19, C20, C21 as built.

## 10. Declared out of scope

- Which words the closed verdict keeps, the binding line, the cuts of Budget, Centri, Dividendi, Obiettivi,
  Previdenza → ESP-16…20.
- The headline's size → never (decision 20). The sentence's leading → never (decision 22).
- A below-`desktop:` skeleton shape → never (adopted (a)).
- A threshold inside `perf:census` → not planned (adopted (i)).
- The strip from `tablet:` up → not planned (adopted (e)).

## 11. The prompt that implements it

```
Ciao, in questa sessione vorrei implementare la spec doc/esperienza/ESP-15-verdetti-disegno.md

Contesto, prima di toccare qualsiasi file (le regole del repo cambiano il modo di lavorare):
- Leggi WORKFLOW.md (regole di sessione e di collaudo; l'ultima sezione dice come si
  applicano in questo repo)
- Leggi AGENTS.md (pattern, convenzioni, gotcha)
- CLAUDE.md (l'indice: che cos'è e dove sta ogni cosa, lo stato corrente) è già nel
  contesto: usalo per trovare la guida giusta
- Leggi la spec per intero e l'indice della serie doc/esperienza/README.md (decisioni, contratti
  condivisi, regole della serie)
- Leggi doc/guide/prima-schermata.md e doc/guide/prima-schermata-misure.md (per intero: il censimento,
  il budget, la macchina di riferimento, il registro), doc/guide/velocita-census.md,
  doc/guide/hall-of-fame.md § Composizione mobile, doc/guide/e2e-playwright.md, doc/guide/e2e-suite.md e,
  in DESIGN.md, «Page Verdict» e «Small-Screen Composition» PRIMA di scrivere codice in quei domini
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

Due cose PRIMA di scrivere codice. Uno: di' che giorno del mese è oggi in Italia — il censimento gira
solo dal 5 al penultimo giorno: fuori da quella finestra la sessione non si può chiudere, dimmelo e
fermati. Due: chiedimi con AskUserQuestion se questa è la macchina di riferimento del budget
(doc/guide/prima-schermata.md): senza il mio sì non si lancia nessun `--tighten`.

Implementa la spec così com'è scritta, nell'ORDINE del § 4.7, che è la prova del criterio 7: prima la
sola metrica (§ 4.5; U4, U5, U6, il selftest) e la PRIMA misura con `--tighten` sul disegno di oggi
(tieni una copia della corsa: è la colonna «prima»); poi il puro e la striscia (§ 4.1, § 4.2; U1, U2,
D1), «Il perché» per la visita (§ 4.3; U3, H1), le due guardie (§ 4.4; D2, D3), lo scenario (§ 4.6), gli
E2E (X1, X1t, X2); poi la SECONDA misura, la tabella, il registro, mobile:budget e perf:budget verdi,
la build di profilo (`--profile --no-mangling`) e i due scenari letti in byName; infine DESIGN.md a mano con il suo sidecar
(§ 4.8), i documenti del § 9 e la riga 15 di doc/esperienza/README.md § 6 a `implemented`. OGNI test
nuovo del § 6 va visto rosso con la sua mutazione prima di tenerlo. Le suite E2E e le catene
build → serve → censimento si lanciano headless e staccate (WORKFLOW.md § 3), nel pannello Terminale
dell'app; `perf:serve` si ferma prima di ogni `perf:build`. DESIGN.md non si rigenera: si modifica a
mano nei punti del § 4.8.

Nessun modello si chiama in questa sessione.

Fermati e chiedimi se: una `verdictHeight` dopo il disegno è PIÙ ALTA di prima (mi mostri superficie,
viewport e i due numeri); una voce del budget peggiora su una metrica che non sia figuresAboveFold o
figuresOutsideVerdict (quelle due le allarghi tu, con raisedBy e riga di registro; un altro tetto non
si alza senza di me); una cifra della striscia esce dalla sua cella a 390 o a 360 (mi mostri la cella:
le soglie di § 4.1 sono una scelta reversibile, la cambio io); lo scenario hall-of-fame-perche conta
più di 20 componenti per tap o nomina una tessera o VerdictStrip; il bottone «Il perché» non esiste
su Hall of Fame per census@example.com; un test E2E esistente cambia esito per una ragione che non
sia la striscia o la memoria di «Il perché».

Collaudo: § 7 (A–E da te, con script usa-e-getta; F la faccio io quando mi dici «pronto»). Un
branch, un commit, solo dopo il mio OK con il riassunto del diff. SESSION_NOTES.md non si committa.
A commit in develop, ricordami la PR develop → main (regola dell'indice § 8).

Oltre ad automatizzare le fasi A–E del collaudo, automatizza anche la F, il giro guidato di
WORKFLOW.md § 3, sul mirror: all'inizio della sessione, prima di toccare il codice, cattura sulla
base di partenza le schermate di ciò che cambierà; a lavoro finito ricatturale identiche, con le
fixture ancora vive. Poi dammi l'esito del collaudo in un artifact che spieghi il collaudo fase per
fase e, per ogni schermata, mostri il prima e il dopo come una coppia: al clic si aprono insieme a
schermo intero, alla stessa scala, con un cursore da trascinare per confrontarle e la barra
spaziatrice per alternarle sullo stesso punto.
```

Model: **Opus 5.5**, effort **medium** — an L spec that changes two shared contracts (the strip every composed
page draws, the controller every page holds) and a budget every later session closes on, with a performance
proof of its own; no taste call is left to the session (the owner judges the drawing in phase F). Estimated
size: L (11 files of code, 13 tests, two full censuses and a profile build, about 19 guides touched by one line).
