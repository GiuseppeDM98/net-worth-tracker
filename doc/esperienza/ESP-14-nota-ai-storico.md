# ESP-14 — The AI's note on Storico: a hollow ring on Evoluzione, its lines in the tooltip, a list in Dettaglio › Note

> Series `doc/esperienza/` (index: [README.md](README.md)). Depends on: ESP-12 (C16 the view, C17 the hook, C18
> the dialog), and through it on ESP-10 and ESP-11. Independent of ESP-13. Written on 2026-12-05; every
> `file:line` is cited @ a17ae44d. Owner's point 7; decisions 37, 38, 50, 130.

## 1. The problem today (evidence on the code)

- **Evoluzione marks one kind of note, the user's.** `components/history/tiles/EvoluzioneTile.tsx › NoteDot`
  (95–100) draws a filled amber circle (`r 4.5`, `var(--warning-foreground)`, a `var(--card)` halo) on a point
  whose `payload.note` is set; it is the `dot` of the chart's only `<Area>` (243–255). The tooltip
  (`EvolutionTooltip`, 116–137, `maxWidth: 260`) prints the note under a rule; the legend entry «con nota»
  (213–218) is `aria-hidden`; the chart's `aria-label` (230) names no note.
- **A point carries the snapshot's own note and nothing else**: `lib/utils/storicoSummary.ts › EvolutionPoint`
  (206–213), built by `lib/services/chartService.ts › prepareNetWorthHistoryData` (126–143) and
  `withMonthDeltas` (216) in `app/dashboard/history/page.tsx` (281–282).
- **Dettaglio › Note lists the user's notes** (`components/history/StoricoDettaglio.tsx › NotesTile`, 386–415:
  period and text, no control per row); its footer says «Le note sono i punti ambrati sul grafico Evoluzione …»
  (415). A note is written through `SnapshotSearchDialog` inside `<RowActionsHold queries={[snapshotsQuery]}>`
  (page.tsx, 479–486).
- **The page forbids a second reading device on the chart**: «No scrub, no confetti … the Recharts tooltip is the
  whole hover reading» (doc/guide/storico.md:141). A dot is not a control.
- **DESIGN.md excludes the accent from «a chart series»** (The AI-Accent Rule, 586) and describes Storico's
  markers in one clause — «the net-worth series with the notes as markers on the line» (260, copied in
  `.impeccable/design.json`'s `narrative.overview`, 901); no named rule covers a marker.
- **The contrast of the two inks is already held on every theme block**: `--ai-accent` ≥ 4,5:1 on `--card`
  (`__tests__/themeContrast.test.ts`, 27–30), `--muted-foreground` by `__tests__/mutedForegroundContrast.test.ts`.
- **Storico is a composed page**: Evoluzione is THE tile, open at every width, its curve 120px below `desktop:`
  (doc/guide/storico.md:147); the first screen is the `storico` surface of `perf/mobile-budget.json`.

## 2. Goal and acceptance criteria

A month the app annotated carries a hollow ring on the Evoluzione line — in the AI's colour while the words are
the model's — its lines in the tooltip, and a row in Dettaglio › Note that opens ESP-12's dialog. The user's
filled amber dot is untouched. Nothing in demo or with the AI off.

1. A point whose month has a visible note draws a hollow ring: a 1,5px stroke in `--ai-accent` when the note is
   accented, in `--muted-foreground` otherwise, filled with `--card`; a point with the user's note too keeps the
   amber dot inside a wider ring. A point with neither draws nothing. Proof: U1, D1.
2. The tooltip prints, after the user's note when there is one, the note's eyebrow (accented or not), the code's
   headline and the body clamped to four lines. Proof: D2.
3. The legend gains ONE entry beside «con nota» — named by who wrote the notes first (ESP-12 (k)): «nota dell'AI»
   when any visible note is the model's, rewritten or not, else «nota dell'app»; its ring is in the accent while
   any visible note is accented, muted otherwise; none without visible notes. Proof: U2, D3.
4. Dettaglio › Note lists the annotated months under the user's notes — «Mesi movimentati · n», newest first,
   each a button with the period and the headline that opens the dialog with the eyebrow «Storico · <Mese
   anno>»; a read that never succeeded says so there with «Riprova»; the tile's reading counts the app's notes too
   (decision 130). Proof: D4, N1, X1.
5. Edit, remove and undo work from that dialog: an edited note's ring turns muted, a removed note's ring and row
   disappear, «Annulla» brings them back; after «Rimuovi» the focus goes to «Aggiungi una nota». Proof: X1.
6. In demo and with `NEXT_PUBLIC_ASSISTANT_AI_ENABLED=false`: no read, no ring, no legend entry, no block.
   Proof: D5.
7. For an account with no month note the first screen at 390, 768 and 1024 is unchanged: `mobile:census` and
   `mobile:budget` green with no entry touched; `perf:budget` green. Proof: phase A.
8. DESIGN.md says what the ring is; the sidecar's copies are identical. Proof: the node check of § 4.6.

## 3. Decisions

**The owner's** (index § 3): 37 · 38 (a hollow ring in the AI's colour; amber stays the user's) · 50 · 130 (the
Note tile's reading counts the app's notes too; the block stays apart). DESIGN.md is amended by hand by the
series' rule 10 (index § 8); the contrast is choice (f) below.

**Adopted, reversible** (declared in the index § 4):
- (a) The ring is `r 5.5` alone and `r 8` around the user's dot (whose radius stays 4.5), stroke 1,5px, fill
  `--card`.
- (b) A note that is no longer the model's untouched text (edited, or code-only) keeps a ring, in
  `--muted-foreground` — the same split as Hall of Fame's ring (decision 127).
- (c) One legend entry for both kinds, so the row never wraps to a third item at 390.
- (d) The ring is not a control: the note is opened from Dettaglio › Note (the page's rule «the tooltip is the
  whole hover reading» stands).
- (e) The tooltip clamps the body to four lines; the whole note is in the dialog.
- (f) No new contrast test: both inks are already held at 4,5:1 on `--card` in every theme block, above the 3:1
  a graphic needs; the ring's `--card` fill gives it that ground over the area's gradient.
- (g) A failed read of the month notes never fails the page: it is told in Dettaglio › Note only, and only when
  no copy exists — a failed REREAD of a restored copy keeps the list, the rings and the legend (old but present;
  the header's freshness line does not include this key).
- (h) The chart's `aria-label` is unchanged (it names no note today); the list in Dettaglio is the accessible path.
- (i) The words of decision 130 — mine, reversible: with no app note, today's sentences; with none of the user's
  and n of the app, «Nessuna nota tua; n note dell'app su m rilevazioni.» («una nota dell'app su m rilevazioni»
  at one); with both, today's sentence followed by « L'app ne ha scritte n.» (« L'app ne ha scritta una.» at one).
- (j) After «Rimuovi» the focus goes to the Note tile's «Aggiungi una nota» (the dialog's host passes another
  `returnFocusTo` once the note is removed); a note that disappears while its dialog is open closes it for good,
  as on Hall of Fame (ESP-13 (h)).
- (k) If the page's first-load figure passes its ceiling, `MonthNoteDialog` is loaded on demand (§ 5).

## 4. Solution

### 4.1 Pure — `lib/utils/storicoSummary.ts` and `lib/utils/storicoNarrative.ts`

```ts
// storicoSummary.ts — EvolutionPoint gains one optional field
import type { MonthNoteView } from '@/lib/utils/monthNoteView';

export interface EvolutionPoint extends PeriodMonth {
  /** The axis key, `MM/YY`, as `prepareNetWorthHistoryData` emits it. */
  date: string;
  totalNetWorth: number;
  note?: string;
  /** The note the app wrote on this month; absent for a month it never annotated. */
  monthNote?: MonthNoteView;
  /** Change against the previous CALENDAR month; `null` on the first point or after a gap. */
  delta: number | null;
}

/** The points with the app's month notes attached by (year, month). */
export function withMonthNotes(points: readonly EvolutionPoint[], views: readonly MonthNoteView[]): EvolutionPoint[] {
  if (views.length === 0) return [...points];
  const byMonth = new Map(views.map((view) => [`${view.year}-${view.month}`, view]));
  return points.map((point) => {
    const monthNote = byMonth.get(`${point.year}-${point.month}`);
    return monthNote ? { ...point, monthNote } : point;
  });
}
```

```ts
// storicoNarrative.ts
import { describeMonthNoteName, type MonthNoteView } from '@/lib/utils/monthNoteView';

/**
 * The legend's one entry for the app's notes. The label follows who wrote them first (ESP-12 (k)): the AI's while
 * any note is the model's, rewritten or not. The ring's colour follows the text: accented while any is untouched.
 * Null with none.
 */
export function describeMonthNoteLegend(views: readonly Pick<MonthNoteView, 'accented' | 'origin'>[]): { label: string; accented: boolean } | null {
  if (views.length === 0) return null;
  return {
    label: views.some((view) => view.origin === 'ai') ? "nota dell'AI" : "nota dell'app",
    accented: views.some((view) => view.accented),
  };
}

/** The row's accessible name in Dettaglio › Note: «Nota dell'AI su novembre 2024: <headline>». */
export function describeMonthNoteRow(view: Pick<MonthNoteView, 'origin' | 'period' | 'headline'>): string {
  return describeMonthNoteName(view) + ': ' + view.headline;
}

/** «4 note su 83 rilevazioni; l'ultima a febbraio 2025. L'app ne ha scritte 2.» — `appNotes` is the count of the app's visible month notes; 0 leaves the sentence as it was. */
export function describeNotes(count: number, snapshotCount: number, last: PeriodMonth | null, appNotes = 0): Narrative {
  if (count === 0 || !last) {
    if (appNotes === 0) return [prose('Nessuna nota: segna qui un evento che spiega un salto del grafico.')];
    return appNotes === 1
      ? [prose("Nessuna nota tua; una nota dell'app su "), figure(String(snapshotCount)), prose(' rilevazioni.')]
      : [prose('Nessuna nota tua; '), figure(String(appNotes)), prose(" note dell'app su "), figure(String(snapshotCount)), prose(' rilevazioni.')];
  }
  const own: Narrative = /* today's two branches (751–755), unchanged */;
  if (appNotes === 1) return [...own, prose(" L'app ne ha scritta una.")];
  return appNotes > 1 ? [...own, prose(" L'app ne ha scritte "), figure(String(appNotes)), prose('.')] : own;
}
```

`describeNotes` is the existing function (751) with one more optional argument; its docblock keeps the sentence on
the snapshots.

The sub-eyebrow is `describeMonthNotesEyebrow(count)` and the name `describeMonthNoteName(view)`, both of
`lib/utils/monthNoteView.ts` (C16, ESP-12).

### 4.2 The marker — `components/history/tiles/EvoluzioneTile.tsx`

`NoteDot` (95–100) becomes, exported for its test:

```tsx
const MONTH_NOTE_RING = { alone: 5.5, aroundDot: 8, stroke: 1.5 } as const;

/** A note is a marker on the line: the user's a filled amber dot, the app's a hollow ring (the AI's accent while the words are the model's). A month without one draws nothing. */
export function EvolutionNoteMarker(props: { cx?: number; cy?: number; payload?: EvolutionPoint }) {
  const { cx, cy, payload } = props;
  if (cx === undefined || cy === undefined || !payload) return null;
  const { note, monthNote } = payload;
  if (!note && !monthNote) return null;
  return (
    <g>
      {monthNote && (
        <circle
          cx={cx}
          cy={cy}
          r={note ? MONTH_NOTE_RING.aroundDot : MONTH_NOTE_RING.alone}
          fill="var(--card)"
          stroke={monthNote.accented ? 'var(--ai-accent)' : 'var(--muted-foreground)'}
          strokeWidth={MONTH_NOTE_RING.stroke}
          data-month-note-ring={monthNote.periodKey}
        />
      )}
      {note && <circle cx={cx} cy={cy} r={4.5} fill="var(--warning-foreground)" stroke="var(--card)" strokeWidth={2} />}
    </g>
  );
}
```

`renderNoteDot` returns `<EvolutionNoteMarker key={key ?? undefined} {...rest} />`.

### 4.3 The tooltip and the legend — same file

`EvoluzioneTile.tsx` imports `AI_GENERATED_EYEBROW_CLASS` from `@/lib/constants/aiAccent`; `cn` and
`TILE_SUB_EYEBROW_CLASS` are imported already (24–25). `EvolutionTooltip` (exported for its test), after the user's
note line (134):

```tsx
{point.monthNote && (
  <span className="flex flex-col gap-1 border-t border-border pt-1">
    <span className={cn('font-mono text-[10px] font-semibold uppercase tracking-[0.08em]', point.monthNote.accented ? AI_GENERATED_EYEBROW_CLASS : 'text-muted-foreground')}>
      {point.monthNote.eyebrow}
    </span>
    <span className="font-medium text-card-foreground">{point.monthNote.headline}</span>
    {point.monthNote.body && <span className="line-clamp-4 text-card-foreground">{point.monthNote.body}</span>}
  </span>
)}
```

The legend (213–218): the tile takes a new optional prop `monthNoteLegend?: { label: string; accented: boolean } |
null` (default `null`), so `__tests__/evoluzioneTileChips.test.ts` compiles unchanged;
the two entries share one wrapper, rendered when `noteCount > 0 || monthNoteLegend`:

```tsx
<span className="flex items-center gap-3 text-[10px] text-muted-foreground" aria-hidden="true">
  {noteCount > 0 && (
    <span className="flex items-center gap-1.5">
      <span className="inline-block h-2 w-2 rounded-full" style={{ background: 'var(--warning-foreground)' }} />
      con nota
    </span>
  )}
  {monthNoteLegend && (
    <span className="flex items-center gap-1.5">
      <span className="inline-block h-2 w-2 rounded-full border-[1.5px] bg-card" style={{ borderColor: monthNoteLegend.accented ? 'var(--ai-accent)' : 'var(--muted-foreground)' }} />
      {monthNoteLegend.label}
    </span>
  )}
</span>
```

`__tests__/themeCostume.test.ts` › ONE_ROUND_THING holds EvoluzioneTile to ONE literal `rounded-full`: its entry
becomes two round things — the amber dot's swatch and the ring's swatch (`stays: ['inline-block h-2 w-2
rounded-full', 'inline-block h-2 w-2 rounded-full border-[1.5px] bg-card']`, `toHaveLength(2)`), the other entries
unchanged; seen red before the edit.

### 4.4 Dettaglio › Note — `components/history/StoricoDettaglio.tsx`

`StoricoDettaglioProps` and `NotesTile` gain `monthNotes: readonly MonthNoteView[]`, `monthNotesFailed: boolean`,
`onRetryMonthNotes: () => void`, `onOpenMonthNote: (view: MonthNoteView, trigger: HTMLElement | null) => void`,
and the optional `notesAddRef?: RefObject<HTMLButtonElement | null>`, set as the `ref` of «Aggiungi una nota»
(where the focus goes after a removal). The file's tile import (32) gains `TILE_SUB_EYEBROW_CLASS`, and it imports
`AI_GENERATED_EYEBROW_CLASS` from `@/lib/constants/aiAccent` and `type MonthNoteView`, `describeMonthNotesEyebrow`
from `@/lib/utils/monthNoteView`; the storicoNarrative import (21) gains `describeMonthNoteRow`. The tile's reading
becomes `describeNotes(notes.length, snapshotCount, notes[0] ?? null, monthNotes.length)` (decision 130). In
`NotesTile`, after the user's list and before the footer:

- `monthNotesFailed` → `<p role="status" className="mt-4 text-[13px] text-muted-foreground">Le note dell'app sui
  mesi movimentati non si sono caricate. <button type="button" onClick={onRetryMonthNotes} className="underline
  underline-offset-2 hover:text-foreground">Riprova</button></p>`;
- else, with at least one view: `<h4 className={cn(TILE_SUB_EYEBROW_CLASS, 'mt-4')}>` with
  `describeMonthNotesEyebrow(n)` and `<ul className="mt-1.5 flex flex-col divide-y divide-border border-t
  border-border" aria-label="Mesi annotati dall'app">`; each `<li>` one button — `flex min-h-[44px] w-full
  flex-col items-start gap-1 py-2.5 text-left transition-colors hover:bg-muted/40 focus-visible:outline-none
  focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring` — with the period in the row's mono line
  (`font-mono text-[11px] tabular-nums`, in `AI_GENERATED_EYEBROW_CLASS` when accented, else
  `text-muted-foreground`) followed by ` · ${view.eyebrow}`, and `view.headline` (`text-[13px] leading-[1.45]
  text-foreground`); `aria-label={describeMonthNoteRow(view)}`, `onClick={(event) => onOpenMonthNote(view,
  event.currentTarget)}`.
- The footer sentence (415) becomes: «Le note sono i punti ambrati sul grafico Evoluzione: un evento che spiega
  un salto, scritto nel mese in cui è successo. Gli anelli sono i mesi che l'app ha annotato da sola.» — the
  second sentence only when `monthNotes.length > 0`.

### 4.5 The page — `app/dashboard/history/page.tsx`

Imports: line 34 becomes `import { useMemo, useRef, useState } from 'react';`; `isMonthNotesShown`,
`monthNoteEditSeed`, `monthNoteViewOf` and `type MonthNoteView` from `@/lib/utils/monthNoteView`; `useMonthNotes`
and `useMonthNoteActions` from `@/lib/hooks/useMonthNotes`; `MonthNoteDialog` from
`@/components/month-notes/MonthNoteDialog`; `withMonthNotes` from `@/lib/utils/storicoSummary` and
`describeMonthNoteLegend` from `@/lib/utils/storicoNarrative` (§ 4.1). `RowActionsHold` is imported already (104).

```tsx
const monthNotesShown = isMonthNotesShown(isDemo);
const { query: monthNotesQuery, notes: monthNotes, views: monthNoteViews } = useMonthNotes(ownerId, monthNotesShown);
const monthNoteActions = useMonthNoteActions(ownerId, user?.uid);
const [monthNoteOpen, setMonthNoteOpen] = useState(false);
const [monthNotePeriod, setMonthNotePeriod] = useState<{ year: number; month: number } | null>(null);
const monthNoteOpenerRef = useRef<HTMLElement | null>(null);

const evolutionPoints = useMemo(() => withMonthNotes(withMonthDeltas(netWorthHistory), monthNoteViews), [netWorthHistory, monthNoteViews]);   // replaces line 282
const monthNoteLegend = useMemo(() => describeMonthNoteLegend(monthNoteViews.filter((view) => evolutionPoints.some((point) => point.year === view.year && point.month === view.month))), [monthNoteViews, evolutionPoints]);

const openMonthNoteView = monthNotePeriod ? monthNoteViewOf(monthNoteViews, monthNotePeriod.year, monthNotePeriod.month) : null;
const openMonthNote = monthNotePeriod ? monthNotes.find((note) => note.year === monthNotePeriod.year && note.month === monthNotePeriod.month) : undefined;

// An event handler, not render: the ref is written on a click (React Compiler).
const handleMonthNoteClick = (view: MonthNoteView, trigger: HTMLElement | null) => {
  monthNoteOpenerRef.current = trigger;
  setMonthNotePeriod({ year: view.year, month: view.month });
  setMonthNoteOpen(true);
};
```

- `EvoluzioneTile` receives `monthNoteLegend={monthNoteLegend}` (562–574).
- `StoricoDettaglio` receives `monthNotes={monthNoteViews}`, `monthNotesFailed={monthNotesShown &&
  monthNotesQuery.isError && monthNotesQuery.data === undefined}`, `onRetryMonthNotes={() => { if (ownerId) void
  queryClient.invalidateQueries({ queryKey: queryKeys.monthNotes.all(ownerId) }); }}` (the page's own rule, 212:
  «Riprova» invalidates the key, never a bare refetch), `onOpenMonthNote={handleMonthNoteClick}` and
  `notesAddRef={notesAddRef}` (`const notesAddRef = useRef<HTMLButtonElement | null>(null);`) (647).
- Right after `openMonthNote`, settled during render (AGENTS.md § React Compiler and the hooks rules, answer 3):
  `if (monthNoteOpen && openMonthNoteView === null) setMonthNoteOpen(false);` (decision (j)).
- In `dialogs` (479–486), after the existing `RowActionsHold`:
  ```tsx
  <RowActionsHold queries={[monthNotesQuery]}>
    <MonthNoteDialog
      open={monthNoteOpen && openMonthNoteView !== null}
      onOpenChange={setMonthNoteOpen}
      view={openMonthNoteView}
      seed={openMonthNote ? monthNoteEditSeed(openMonthNote) : ''}
      context="Storico"
      actions={monthNoteActions}
      returnFocusTo={openMonthNoteView ? monthNoteOpenerRef : notesAddRef}
    />
  </RowActionsHold>
  ```
- The month notes are NOT added to `useFreshness` / `composeReadState` (198–202): decision (g).

### 4.6 DESIGN.md, by hand (never regenerated)

- Line 260, the Storico clause: «… the net-worth series with the notes as markers on the line …» → «… the
  net-worth series with the notes as markers on the line — the user's a filled amber dot, the app's month note a
  hollow ring (doc/guide/nota-ai.md) …». The same insertion in `.impeccable/design.json` where the clause is
  copied (`narrative.overview`, 901).
- The AI-Accent Rule (586), in «**Never accented**», the item «a chart series (Violet Risk, `--chart-4`, keeps
  its slot);» → «a chart series (Violet Risk, `--chart-4`, keeps its slot) — the hollow ring of a month the AI
  annotated on Storico's Evoluzione is a marker, not a series: a 1.5px `--ai-accent` stroke on a `--card` fill
  while the note's words are the model's, `--muted-foreground` afterwards, never filled;». The same in
  `narrative.rules[32].body`.
- The check (the text patched with the Edit tool, never inside a shell string):
  `node -e "const md=require('fs').readFileSync('DESIGN.md','utf8');const j=require('./.impeccable/design.json');console.log(md.includes(j.narrative.rules[32].body), md.includes('the app\'s month note a hollow ring'), JSON.stringify(j).includes('month note a hollow ring'))"`
  prints `true true true`.

## 5. Constraints and traps

- **The AI-Accent Rule** (as amended): the accent on Storico is a 1,5px stroke and the tooltip's eyebrow — never
  a fill, never the line, never the legend's text.
- **Data Owns Color / chart slots**: the ring uses no `--chart-N`; the Area keeps `--chart-1`.
- **«The tooltip is the whole hover reading»** (doc/guide/storico.md:141): no click handler on the ring, no
  second overlay; the tooltip stays non-interactive (the «Fonte» link is in the dialog, not here).
- **Recharts through the one door** (`components/ui/charts/recharts.ts`); the custom `dot` renders plain SVG.
  Under jsdom a chart has no size: the marker and the tooltip are tested as components, the chart in the E2E.
- **The First-Screen Rule**: the legend row gains at most one short entry and only for an account with a month
  note; the curve's height and the reading are untouched; `mobile:census` and `mobile:budget` close green with
  no entry edited (the census fixture has no month note).
- **React Compiler**: the opener's ref is written in the click handler only; `withMonthNotes` and the legend are
  memoised on stable inputs.
- **States**: the dialog's controls wait on `monthNotesQuery` in their own `RowActionsHold`.
- **The marker outlives the plot on demand**: ESP-29 moves this chart into `EvoluzionePlot.tsx` and draws the
  notes as `ReferenceDot`s; it carries `EvolutionNoteMarker` whole — one `ReferenceDot` per point with `note` OR
  `monthNote`, `shape` rendering `EvolutionNoteMarker` with that point as `payload` — and `e2e/history.spec.ts`'s
  `[data-month-note-ring]` stays green (ESP-29, which moves the chart on demand, keeps the marker and holds it by a test of its own).
- **`perf:budget`**: the page imports the dialog statically. If the page's first-load figure passes its ceiling
  (Storico's margin is under 4 KB gz), `MonthNoteDialog` is loaded through `lazyComponent`
  (`components/ui/lazy-component.tsx`) declared in a new `components/history/lazyHistoryDialogs.tsx` as
  `LazyMonthNoteDialog`, the module ESP-28 extends with the page's other dialogs; the figure is re-measured; the
  ceiling is not raised, and if it is still passed the session stops and asks.
- **Out-of-DOM surfaces**: the PDF's Storico section (`components/pdf/sections/HistorySection.tsx`) and the CSV
  print no note today and stay so.
- **No owner data**: the E2E plants an invented note; screenshots on the fixture.

## 6. Tests per level (each with the mutation that proves it)

| # | File | Asserts | Mutation that must turn it red |
| --- | --- | --- | --- |
| U1 | storicoSummary | `withMonthNotes`: with points 10/2024 and 10/2025 and one view of 10/2025, the view lands on 10/2025 alone; a view of a month with no point is dropped; no views → the points unchanged | key the map by month alone |
| U2 | storicoNarrative | `describeMonthNoteLegend`: none → null; one accented among three → «nota dell'AI», accented; one rewritten `'ai'` note alone → «nota dell'AI», not accented; `'app'` notes alone → «nota dell'app», not accented; `describeMonthNoteRow` names a rewritten `'ai'` note «Nota dell'AI su …: <headline>» | `every` in place of `some` |
| N1 | storicoNarrative | `describeNotes` with `appNotes`: 0 → today's three sentences; no user's note and 1 → «Nessuna nota tua; una nota dell'app su 83 rilevazioni.»; no user's note and 3 → «Nessuna nota tua; 3 note dell'app su 83 rilevazioni.»; the user's sentence and 2 → it ends « L'app ne ha scritte 2.», and 1 → « L'app ne ha scritta una.» | ignore `appNotes` when the user has notes |
| D1 | evolutionNoteMarker (new, `.test.tsx`) | a month note alone → one circle `r 5.5`, `fill var(--card)`, stroke `var(--ai-accent)`; not accented → `var(--muted-foreground)`; with the user's note → the ring `r 8` FIRST and the amber dot `r 4.5` after it (painted on top); the user's note alone → the dot only, as today; neither → nothing | paint the ring over the dot |
| D2 | evolutionTooltip (new, `.test.tsx`) | a point with both notes: the user's note, then the eyebrow (with `AI_GENERATED_EYEBROW_CLASS` only when accented), the headline, the body with `line-clamp-4`; an untouched `'app'` view (`body: null`, not accented) → the eyebrow «Rilevato dall'app» without `AI_GENERATED_EYEBROW_CLASS`, the headline, and NO `line-clamp-4` element; a point with no month note renders as today | print the body for a null body |
| D3 | evoluzioneTile (`.test.tsx`; the chart mocked out) | `monthNoteLegend` given → its label beside «con nota»; null → «con nota» alone; both absent → no legend wrapper | render the entry for null |
| D4 | storicoDettaglio (`.test.tsx`) | Note with two views: the sub-eyebrow, two buttons named by `describeMonthNoteRow`, a click calls `onOpenMonthNote` with the view; `monthNotesFailed` → the sentence and «Riprova»; no views → no block and the footer's first sentence alone; the reading with no user's note and two views is «Nessuna nota tua; 2 note dell'app su … rilevazioni.»; `notesAddRef.current` is the «Aggiungi una nota» button | add the footer's second sentence always |
| D5 | historyPage (new, `.test.tsx`; the data hooks mocked) | demo → `useMonthNotes` called with `shown: false`, the tile receives `monthNoteLegend: null`, Dettaglio no views; the flag `'false'` → the same | read the notes in demo |
| X1 | `e2e/history.spec.ts` | a note planted through the Admin SDK on the base account's latest snapshot month (one invented `spending` jolt, `origin: 'ai'`, a text): the chart holds one `[data-month-note-ring]`; hovering it shows the tooltip with «Scritta dall'AI» and the headline; Dettaglio › Note lists «Mesi movimentati · 1»; its row opens «Storico · <Mese anno>»; «Modifica» → «Salva» → the ring's stroke is `var(--muted-foreground)` and the legend still reads «nota dell'AI»; «Rimuovi» → no ring, no block, the focus on «Aggiungi una nota»; «Annulla» → both back | — |
| X2 | `e2e/history.mobile.spec.ts` | at 390 with the same planted note AND a user's note written through the Admin SDK on the base account's previous snapshot (`note` field, removed in `afterAll`), so the row holds both legend entries: the sub-eyebrow and every legend entry sit on ONE line — each entry's `getBoundingClientRect().top` lies inside the sub-eyebrow's line box and the row's height is below twice the legend's line height —, no horizontal overflow, the row in Dettaglio › Note opens the dialog as a drawer | — |

X1 and X2 plant in `beforeAll` and delete the document in `afterAll` (the base account is shared by other specs).

## 7. Guided verification (WORKFLOW.md § 2)

A. Invariance: `npx tsc --noEmit`, `npm run lint`, Vitest under the three zones, `npx knip`, `npm run build`,
`npm run perf:budget`, `npm run mobile:census -- --email=census@example.com` and `npm run mobile:budget` — green,
no budget entry edited. B. `npx playwright test e2e/history` green (the desktop and mobile projects; Storico has no tablet spec). C. A
throwaway Playwright script on `census@example.com` (47 snapshots; `npm run mobile:census` re-seeds it afterwards)
plants through the Admin SDK three month notes on its last three snapshot months (one accented alone, one accented
on a month whose snapshot also gets an invented user's `note`, one edited) and deletes them, and the `note`, in G:
screenshots of Evoluzione at 1440, 768 and 390 in EACH of the sixteen theme
blocks (eight themes × light and dark), cropped to the chart — the ring is told from the line, from the area and
from the amber dot in every one; `npx impeccable detect` on the touched components. D. The node check of § 4.6
prints `true true true`. E. In demo (a throwaway run with the fixture's uid as `NEXT_PUBLIC_DEMO_USER_ID`): no
request to `monthNotes`, no ring — a UI check only (the env swap gives the fixture no claim `demo`; the server
half, the rules refusing every demo write, is S1's of 2026-12-07, proved by `__tests__/firestoreRulesDemo.test.ts`
and `e2e/demo.rules.spec.ts`). F. The owner looks at the chart on his screen and in the 390 × 844 window the session opens on the emulator (WORKFLOW.md § 2; his phone cannot reach emulators bound to 127.0.0.1), in his own theme and
in two others he picks: the ring's size and colours are his to judge (decision 38). G. Throwaway scripts,
planted notes and screenshots deleted.

## 8. Putting it into service

No rule, no index, no migration. PR `develop` → `main` at the end of this spec: with it the series of the note
(ESP-10…14) is whole in production, and the first automatic note is the next 1st of a month after ESP-11's deploy.

## 9. Documentation

- `doc/guide/storico.md` — the two markers of Evoluzione (the dot, the ring: radii, inks, the `--card` fill, the
  ring under the dot), the tooltip's block, the legend's one entry, Dettaglio › Note's block and its dialog with
  its own hold; § Composizione mobile: the legend stays one line; § Per-page blind spots: the ring is not a
  control (the note opens from Dettaglio); a month annotated but with no snapshot point shows no ring and still
  has its row; the PDF, the CSV and the emails print no note; the ring is drawn on Storico only — Panoramica's hero
  and Patrimonio › Andamento carry none (doc/guide/nota-ai.md); a failed reread of the notes keeps what was shown;
  the Note tile's reading counts the app's notes (decision 130); after a removal the focus is on «Aggiungi una
  nota».
- `doc/guide/nota-ai.md` — § Storico, pointing to the page's guide; the guide's opening now lists the whole
  series as implemented.
- DESIGN.md and `.impeccable/design.json` — § 4.6.
- README.md › Historical Analysis, the «Evoluzione» bullet — one sentence. `Draft Release Temp.md` — one entry
  prepended (the app's note on a month that jolted, as a ring on Storico and a row in Dettaglio › Note). CLAUDE.md — «Latest» replaced; the Storico line gains «the app's note on a
  month that jolted as a hollow ring (doc/guide/nota-ai.md)».
- `doc/esperienza/README.md` § 6 — the row of 14 to `implemented`.

## 10. Declared out of scope

- Opening a note from the chart → never on this page (decision (d)).
- The ring on Panoramica's hero or Patrimonio › Andamento → not planned (the note is told where the months are
  read one by one: Storico and Hall of Fame).
- The note in the PDF, the CSV, the emails → not planned.
- A new contrast test → not needed (decision (f)).

## 11. The prompt that implements it

```
Ciao, in questa sessione vorrei implementare la spec doc/esperienza/ESP-14-nota-ai-storico.md

Contesto, prima di toccare qualsiasi file (le regole del repo cambiano il modo di lavorare):
- Leggi WORKFLOW.md (regole di sessione e di collaudo; l'ultima sezione dice come si
  applicano in questo repo)
- Leggi AGENTS.md (pattern, convenzioni, gotcha)
- CLAUDE.md (l'indice: che cos'è e dove sta ogni cosa, lo stato corrente) è già nel
  contesto: usalo per trovare la guida giusta
- Leggi la spec per intero e l'indice della serie doc/esperienza/README.md (decisioni, contratti
  condivisi, regole della serie)
- Leggi doc/guide/storico.md (per intero, § Composizione mobile compresa), doc/guide/nota-ai.md,
  doc/guide/stati.md, doc/guide/temi.md, doc/guide/e2e-playwright.md, doc/guide/prima-schermata.md e,
  in DESIGN.md, «AI Surfaces», «Data Owns Color» e «Small-Screen Composition» PRIMA di scrivere codice
  in quei domini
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

Implementa la spec così com'è scritta, nell'ordine: il puro (§ 4.1; U1, U2), il marcatore (§ 4.2;
D1), il tooltip e la legenda (§ 4.3; D2, D3), Dettaglio › Note (§ 4.4; D4), la pagina (§ 4.5; D5), gli
E2E (X1, X2), DESIGN.md a mano con il suo sidecar (§ 4.6), i documenti del § 9 e la riga 14 di
doc/esperienza/README.md § 6 a `implemented`. OGNI test nuovo del § 6 va visto rosso con la sua
mutazione prima di tenerlo. La suite E2E si lancia headless, nel pannello Terminale dell'app.
DESIGN.md non si rigenera: si modifica a mano nei due punti del § 4.6.

Nessun modello si chiama in questa sessione: le note dei test sono scritte a mano, con cifre
inventate.

Fermati e chiedimi se: in uno dei sedici blocchi tema l'anello non si distingue dalla linea,
dall'area o dal punto ambrato (mi mostri il ritaglio: raggi e colori sono una scelta reversibile, la
cambio io); mobile:budget o perf:budget diventano rossi (mi mostri la voce e il numero: un tetto non
si alza senza di me); la legenda va su due righe a 390px; un test E2E esistente di Storico cambia
esito; una parola nuova ti sembra sbagliata (le parole sono mie).

Collaudo: § 7 (A–E da te, con script usa-e-getta; F la faccio io quando mi dici «pronto»). Un
branch, un commit, solo dopo il mio OK con il riassunto del diff. SESSION_NOTES.md non si committa.
A commit in develop, ricordami la PR develop → main (regola dell'indice § 8).

Oltre ad automatizzare le fasi B–E del collaudo, automatizza anche la F, il giro guidato di
WORKFLOW.md § 3, sul mirror: all'inizio della sessione, prima di toccare il codice, cattura sulla
base di partenza le schermate di ciò che cambierà; a lavoro finito ricatturale identiche, con le
fixture ancora vive. Poi dammi l'esito del collaudo in un artifact che spieghi il collaudo fase per
fase e, per ogni schermata, mostri il prima e il dopo come una coppia: al clic si aprono insieme a
schermo intero, alla stessa scala, con un cursore da trascinare per confrontarle e la barra
spaziatrice per alternarle sullo stesso punto.
```

Model: **Sonnet 5.5**, effort **medium** — an M spec in one area (Storico), on contracts already built and
tested by ESP-12, every criterion closed by a dom test or an E2E; the one judgement of taste (the ring on sixteen
themes) is the owner's in phase F. Estimated size: M (8 files touched, 10 tests, 2 hand edits of DESIGN.md).
