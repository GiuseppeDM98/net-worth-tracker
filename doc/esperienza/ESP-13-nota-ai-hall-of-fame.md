# ESP-13 — The AI's note on Hall of Fame: a marker on the month's rows, a list in the Note tile, the dialog

> Series `doc/esperienza/` (index: [README.md](README.md)). Depends on: ESP-12 (C16 the view, C17 the hook, C18
> the dialog), and through it on ESP-10 and ESP-11. Independent of ESP-14. Written on 2026-12-05; every
> `file:line` is cited @ a17ae44d. Owner's point 7; decisions 37, 38, 50, 127, 128, 129, 130.

## 1. The problem today (evidence on the code)

- **Hall of Fame shows one kind of note, the user's.** `components/hall-of-fame/NoteTrigger.tsx › NoteTrigger`
  (61–105) looks a row up with `getNotesForPeriod(notes, sectionKey, year, month)` and draws the amber
  `NotebookPen` («Leggi la nota di marzo 2024») or the «+» («Aggiungi una nota a marzo 2024»); it is mounted by
  `components/hall-of-fame/RecordRows.tsx` (146–155) on the tiles and by
  `components/hall-of-fame/HallOfFameDettaglio.tsx` (247–255, `alwaysVisible`) in the table's «Nota» column.
- **The marker's box is 28px under a mouse and 44px on touch** (`MARKER_CLASS`, `components/hall-of-fame/NoteTrigger.tsx`, 41–42); the «+» is hidden on a
  coarse pointer unless `alwaysVisible`; a row of a 390px tile has room for one 44px marker.
- **The Note tile lists the user's notes only** (`components/hall-of-fame/tiles/NoteTile.tsx`, 30–95: `<ul
  aria-label="Le tue note">`), its closed-row aside is `describeClosedNotesAside` («nessuna nota» / «una nota» /
  «4 note», `lib/utils/hallOfFameNarrative.ts`, 452).
- **The page** (`app/dashboard/hall-of-fame/page.tsx`) holds the note dialogs inside `<RowActionsHold
  queries={[hallOfFameQuery]}>` (374–411), remembers the opener for the focus return (`rememberOpener`, 297–300)
  and passes `disabled={isDemo}` to the Note tile only (593).
- **The user's notes have no demo gate past two buttons**: «Aggiungi una nota» in the header (336) and the Note
  tile's «Aggiungi» (593) are disabled in demo; the row markers' «+», «Modifica» in
  `HallOfFameNoteViewDialog.tsx` (64: held only) and `handleNoteSave` / `handleNoteDelete` (270–295: `if (!user
  || !ownerId) return;`) are not. The server already refuses them: since 2026-12-07 `firestore.rules` (198–209)
  writes `hall-of-fame/{userId}` through `canWrite`, which refuses the demo (`isDemo()`, the token's claim `demo`,
  set by `scripts/seedDemoAccount.mts`) — so a demo write reaches the rules and fails; the gates this spec closes
  are UI-only (no button that fails on press).
- **Hall of Fame is a composed page** (doc/guide/hall-of-fame.md § Composizione mobile, 34–52): what its first
  screen shows is under `perf/mobile-budget.json`; the E2E fixture is `hof@example.com`
  (`scripts/seedHallOfFameE2E.mts`: 47 months, the best month March 2024, the second November 2024).

## 2. Goal and acceptance criteria

A month the app annotated shows a second marker on its monthly rows and a row in the Note tile; both open ESP-12's
dialog, where the note is read, rewritten, removed and restored. Nothing in demo or with the AI off. The demo
gates of the user's own notes are closed on the way.

1. A monthly row whose month has a visible note shows a marker, a hollow ring (decisions 38, 127): in
   `--ai-accent` while the text is the model's, muted once rewritten or for a code-only note. Its name follows
   who wrote the note first (ESP-12 (k)): «Nota dell'AI su novembre 2024» for a note the model wrote, rewritten
   or not, «Nota dell'app su novembre 2024» for a code-only one. A yearly row never. Proof: D1, X1.
2. The marker is in every monthly ranking that lists the month (the note is of the month, not of a ranking).
   Proof: D1.
3. On a coarse pointer a row shows one marker: the AI's is hidden where the row already draws the user's marker
   or the «+» (the Dettaglio's table always, a tile row with a user's note). Proof: D2, X3.
4. The Note tile lists the annotated months under the user's notes — «Mesi movimentati» — newest first, each row
   the period and the code's headline, opening the dialog; a failed read of the notes says so there with
   «Riprova»; with no annotated month the block is absent. The tile's reading counts the app's notes too
   (decision 130). Proof: D3, N1, X1.
5. The dialog opens from a marker or a row with the page's eyebrow «Hall of Fame · Novembre 2024»; «Modifica» →
   «Salva» changes the note in place and the marker turns muted; «Rimuovi» removes marker and row; the toast's
   «Annulla» brings them back; after «Salva» and «Chiudi» the focus returns to the opener, after «Rimuovi» — the
   opener is gone — to the Note tile's cell. Proof: X1, X2.
6. In demo and with `NEXT_PUBLIC_ASSISTANT_AI_ENABLED=false`: no read, no marker, no block. Proof: D4.
7. In demo the user's own notes cannot be written: no «+» on the rows, «Modifica» disabled in the view dialog,
   `handleNoteSave` and `handleNoteDelete` return at once. Proof: D5.
8. The page's first screen at 390, 768 and 1024 is unchanged for an account with no month note:
   `npm run mobile:census` and `npm run mobile:budget` green with no entry touched; `npm run perf:budget` green.
   Proof: phase A.

## 3. Decisions

**The owner's** (index § 3): 37 (the note is marked as the AI's, editable and removable with one tap) · 38 (a
hollow ring in the AI's colour; amber stays the user's) · 50 (demo, AI off: nothing at all) · 127 (the hollow ring
on Hall of Fame's rows too: lucide's `Circle`, stroke only, in `--ai-accent` while the words are the model's, in
`--muted-foreground` otherwise) · 128 (decision 37's «drawer of its own» is the block «Mesi movimentati» inside
the Note tile) · 129 (with no ranking the page stays its empty verdict: the app's notes are not shown there) ·
130 (the Note tile's reading counts the app's notes too; the block stays apart).

**Adopted, reversible** (declared in the index § 4):
- (a) The marker is on every MONTHLY row of the month, in all five monthly rankings; never on a yearly row.
- (b) One mark, two colours (decision 127): `Circle` (lucide-react, `h-3.5 w-3.5`, stroke only) in `--ai-accent`
  for a model's untouched text, in `--muted-foreground` otherwise.
- (c) The accessible names are «Nota dell'AI su <mese anno>» / «Nota dell'app su <mese anno>», by who wrote the
  note first (ESP-12 (k)) — never «Leggi la nota di …», the user's marker's name (a Playwright name is a
  substring match).
- (d) One marker per row on touch, the user's first; the AI's note stays reachable from the Note tile.
- (e) The Note tile's block is titled «Mesi movimentati». The tile's reading counts the app's notes too (decision
  130), in these words — mine, reversible: with no app note, today's sentences; with none of the user's and n of
  the app, «Nessuna nota tua; n note dell'app.» («una nota dell'app» at one); with both, today's sentence
  followed by « L'app ne ha scritte n.» (« L'app ne ha scritta una.» at one). The closed row's aside is
  unchanged: it counts the user's notes.
- (f) A failed read of the month notes never fails the page: it is told inside the Note tile only.
- (g) The demo gates of the user's notes are closed here (the heir of the first jury's finding) — in the UI: the
  rules refuse the demo's writes already (since 2026-12-07, `__tests__/firestoreRulesDemo.test.ts`,
  `e2e/demo.rules.spec.ts`), so these gates spare the visitor a button that fails, they are not the protection.
- (h) A note that disappears while its dialog is open — removed by another member, on another device — closes the
  dialog for good: restored later, it does not reopen by itself.
- (i) After «Rimuovi» the focus goes to the Note tile's cell (the dialog's host passes another
  `returnFocusTo` once the note is removed).

## 4. Solution

### 4.1 Sentences

The marker's name is `describeMonthNoteName(view)` and the block's sub-eyebrow
`describeMonthNotesEyebrow(count)`, both of `lib/utils/monthNoteView.ts` (C16, ESP-12). One sentence changes:
`lib/utils/hallOfFameNarrative.ts › describeNotes` (429) takes the count of the app's visible notes (decision 130):

```ts
/**
 * «Hai annotato 4 periodi con 6 note; il più recente è gennaio 2026. L'app ne ha scritte 2.»
 * `appNotes` is the count of the app's visible month notes (doc/guide/nota-ai.md): 0 leaves the sentence as it was.
 */
export function describeNotes(summary: NotesSummary, appNotes = 0): Narrative {
  if (summary.total === 0) {
    if (appNotes === 0) return [prose('Nessuna nota, per ora.')];
    return appNotes === 1
      ? [prose("Nessuna nota tua; una nota dell'app.")]
      : [prose('Nessuna nota tua; '), figure(`${appNotes}`), prose(" note dell'app.")];
  }
  // … today's sentence, unchanged, up to its closing `prose('.')` …
  if (appNotes === 1) narrative.push(prose(" L'app ne ha scritta una."));
  if (appNotes > 1) narrative.push(prose(" L'app ne ha scritte "), figure(`${appNotes}`), prose('.'));
  return narrative;
}
```

Its docblock keeps the paragraph on «the most recent».

### 4.2 The marker — `components/hall-of-fame/NoteTrigger.tsx`

A second export in the same file (it shares `MARKER_CLASS` and `HOVER_ONLY_CLASS`):

```tsx
interface MonthNoteTriggerProps {
  view: MonthNoteView;
  onOpen: (view: MonthNoteView, trigger: HTMLElement | null) => void;
  /** The row already draws another marker on touch (the user's note, or the «+» of the Dettaglio's table). */
  hiddenOnTouch: boolean;
  alwaysVisible?: boolean;
}

/** The marker of a month the app annotated: a hollow ring (decisions 38, 127), in the AI's accent while the words are the model's. */
export function MonthNoteTrigger({ view, onOpen, hiddenOnTouch, alwaysVisible = false }: MonthNoteTriggerProps) {
  return (
    <button
      type="button"
      onClick={(event) => onOpen(view, event.currentTarget)}
      aria-label={describeMonthNoteName(view)}
      data-month-note-marker={view.periodKey}
      className={cn(
        MARKER_CLASS,
        view.accented ? AI_GENERATED_EYEBROW_CLASS : 'text-muted-foreground',
        !alwaysVisible && HOVER_ONLY_CLASS,
        hiddenOnTouch && '[@media(pointer:coarse)]:hidden',
      )}
    >
      <Circle className="h-3.5 w-3.5" aria-hidden="true" />
    </button>
  );
}
```

`AI_GENERATED_EYEBROW_CLASS` (`lib/constants/aiAccent.ts`) is the accent as a text colour: the ring's stroke
inherits it through `currentColor` (`Circle` from `lucide-react`, no fill).

### 4.3 The rows

- `components/hall-of-fame/RecordRows.tsx`: two optional props, `monthNotes?: readonly MonthNoteView[]` and
  `onMonthNoteClick?: (view: MonthNoteView, trigger: HTMLElement | null) => void`. The lookup is a module-level
  helper, called once per row (`const monthNote = monthNoteOfRow(monthNotes, row.year, row.month);` in the map's
  body); the marker goes right after the `NoteTrigger` block (146–155):
  ```tsx
  /** The month note of a ranked row; a yearly row (no month) has none. */
  export function monthNoteOfRow(views: readonly MonthNoteView[] | undefined, year: number, month: number | undefined): MonthNoteView | null {
    return views && month !== undefined ? monthNoteViewOf(views, year, month) : null;
  }
  ```
  ```tsx
  {monthNote && onMonthNoteClick && (
    <MonthNoteTrigger
      view={monthNote}
      onOpen={onMonthNoteClick}
      hiddenOnTouch={Boolean(notes && sectionKey && getNotesForPeriod(notes, sectionKey, row.year, row.month).length > 0)}
    />
  )}
  ```
- `components/hall-of-fame/tiles/RecordPatrimonioTile.tsx` and `RecordBoardTile.tsx`: the two props passed
  through to `RecordRows` beside `notes` and `onNoteClick`.
- `components/hall-of-fame/HallOfFameDettaglio.tsx`: the same two props; in the «Nota» cell (247–255) the
  `MonthNoteTrigger` sits after the `NoteTrigger` inside one `flex items-center justify-end` wrapper, with
  `alwaysVisible` and `hiddenOnTouch` (the cell always draws the user's marker or the «+»); the row's view is
  `monthNoteOfRow(monthNotes, row.year, row.month)`, imported from `RecordRows.tsx` beside
  `formatRecordPercentage`, so a yearly row draws none.

### 4.4 The Note tile — `components/hall-of-fame/tiles/NoteTile.tsx`

New props: `monthNotes: readonly MonthNoteView[]`, `monthNotesFailed: boolean`, `onRetryMonthNotes: () => void`,
`onOpenMonthNote: (view: MonthNoteView, trigger: HTMLElement | null) => void`. After the user's list (or its empty
sentence) and before the footer:

- when `monthNotesFailed`: `<p role="status" className="mt-4 text-[13px] text-muted-foreground">Le note dell'app
  sui mesi movimentati non si sono caricate. <button type="button" onClick={onRetryMonthNotes}
  className="underline underline-offset-2 hover:text-foreground">Riprova</button></p>`;
- else when `monthNotes.length > 0`: a block `mt-4` with the sub-eyebrow `<h4
  className={TILE_SUB_EYEBROW_CLASS}>{describeMonthNotesEyebrow(monthNotes.length)}</h4>` and `<ul
  className="mt-1.5 flex flex-col divide-y divide-border" aria-label="Mesi annotati dall'app">`, one `<li>` per
  view with a button of the SAME classes as the user's rows (57–82): the icon of § 4.2 (`mt-0.5 h-3.5 w-3.5
  shrink-0`, the ring in accent or muted), the period in the mono column (`view.period`), `view.headline` in the text
  column (`line-clamp-2`); `aria-label={`${describeMonthNoteName(view)}: ${view.headline}`}`;
- else nothing.

### 4.5 The page — `app/dashboard/hall-of-fame/page.tsx`

```tsx
const monthNotesShown = isMonthNotesShown(isDemo);
const { query: monthNotesQuery, notes: monthNotes, views: monthNoteViews } = useMonthNotes(ownerId, monthNotesShown);
const monthNoteActions = useMonthNoteActions(ownerId, user?.uid);
const [monthNoteOpen, setMonthNoteOpen] = useState(false);
const [monthNotePeriod, setMonthNotePeriod] = useState<{ year: number; month: number } | null>(null);

// The open note is read from the live list, so an edit shows at once and a removal empties the dialog.
const openMonthNoteView = monthNotePeriod ? monthNoteViewOf(monthNoteViews, monthNotePeriod.year, monthNotePeriod.month) : null;
const openMonthNote = monthNotePeriod ? monthNotes.find((note) => note.year === monthNotePeriod.year && note.month === monthNotePeriod.month) : undefined;

const handleMonthNoteClick = (view: MonthNoteView, trigger: HTMLElement | null) => {
  rememberOpener(trigger);
  setMonthNotePeriod({ year: view.year, month: view.month });
  setMonthNoteOpen(true);
};
```

- `monthNotes={monthNoteViews}` and `onMonthNoteClick={handleMonthNoteClick}` go to `RecordPatrimonioTile`, to
  the two MONTHLY `RecordBoardTile`s (Entrate, Risparmio — never «Anni») and to `HallOfFameDettaglio`.
- `NoteTile` receives `monthNotes={monthNoteViews}`, `monthNotesFailed={monthNotesShown &&
  monthNotesQuery.isError && monthNoteViews.length === 0}`, `onRetryMonthNotes={() => void
  monthNotesQuery.refetch()}`, `onOpenMonthNote={handleMonthNoteClick}`, and its reading becomes
  `reading={describeNotes(summary.notes, monthNoteViews.length)}`. A failed reread over a restored list keeps the
  list (doc/guide/stati.md: an additive reading shows what it showed before).
- Right after `openMonthNote`, settled during render (AGENTS.md § React Compiler and the hooks rules, answer 3):
  `if (monthNoteOpen && openMonthNoteView === null) setMonthNoteOpen(false);` — a note that disappears while its
  dialog is open closes it for good (decision (h)).
- The Note tile's cell (the `div` at 586) takes `ref={noteCellRef}`, `tabIndex={-1}` and `data-hof-note-cell`
  (`const noteCellRef = useRef<HTMLDivElement | null>(null);`, `outline-none` on the cell): where the focus goes
  when the opener is gone.
- In `dialogs`, after the existing `RowActionsHold`:
  ```tsx
  <RowActionsHold queries={[monthNotesQuery]}>
    <MonthNoteDialog
      open={monthNoteOpen && openMonthNoteView !== null}
      onOpenChange={setMonthNoteOpen}
      view={openMonthNoteView}
      seed={openMonthNote ? monthNoteEditSeed(openMonthNote) : ''}
      context="Hall of Fame"
      actions={monthNoteActions}
      returnFocusTo={openMonthNoteView ? noteOpenerRef : noteCellRef}
    />
  </RowActionsHold>
  ```
- **The demo gates of the user's notes**: `handleNoteSave` and `handleNoteDelete` open with `if (!user ||
  !ownerId || isDemo) return;`; `onAddNote={isDemo ? undefined : handleAddNoteForRow}` wherever the page passes
  it (the four record tiles — `RecordPatrimonioTile` 509, the three `RecordBoardTile` 529, 558, 581 — and the
  Dettaglio 604: `NoteTrigger` draws no «+» without it, 74). To compile, `onAddNote` becomes optional (`onAddNote?:
  (prefill: NotePrefill, trigger: HTMLElement | null) => void;`) on `RecordPatrimonioTileProps`,
  `RecordBoardTileProps` and `HallOfFameDettaglioProps`: each only forwards it to `RecordRows`/`NoteTrigger`, where
  it is optional already; 
  `HallOfFameNoteViewDialog` gains `disabled?: boolean` — «Modifica» is `disabled={held || disabled}` with the
  aria-label «Modifica — non disponibile in modalità demo» when `disabled` — and the page passes
  `disabled={isDemo}`.
- The month notes are NOT added to the page's read state: the page takes `isLoading`/`isError` from
  `hallOfFameQuery` alone (167) and its freshness from `useFreshness([hallOfFameQuery])` (170); the notes' query
  joins neither. A failed or slow read of them never changes the page's state (decision (f)).

### 4.6 The E2E fixture — `scripts/seedHallOfFameE2E.mts`

Two documents under `monthNotes/{uid}/months/`, invented and round, written by the seed after the snapshots.
Each is a whole `MonthNote` written with `set` (no merge): `userId: 'hof-user'`, `year`, `month`, `origin`,
`facts: { year, month, netWorth: { start, end, delta }, shocks, parts }` (the same year and month inside `facts`:
the headline reads them), `text`, `marketFact`, `model`, `writtenAt`; for 2024-11 `netWorth: { start: 300000, end:
314200, delta: 14200 }`, for 2023-05 `netWorth: { start: 200000, end: 194000, delta: -6000 }` with `parts.savings:
-6000` and the rest 0.

- `2024-11` — `origin: 'ai'`, `facts` with one `market` jolt (`amount: 11000`, `base: 137500`, `share: 0.08`,
  `movers: [{ label: 'ETF Azionario Mondo', amount: 9000 }]`), `netWorth` and `parts` adding up to the month's
  seeded difference of 14.200 € (`savings: 3200`, `market: 11000`, the rest 0 — invented: they agree with
  `DIFF_OVERRIDES` only, not with the seed's own cashflow of the month; the note is written as a document, never
  recomputed by the rule), `text: 'I mercati hanno spinto il
  mese più del risparmio, che è rimasto nella norma.'`, `marketFact: { text: 'le borse sono salite dopo le
  elezioni americane', sourceUrl: 'https://www.reuters.com/markets/', sourceDomain: 'reuters.com' }`, `model:
  'claude-sonnet-5-5'`, `writtenAt` 1 December 2024 noon Rome.
- `2023-05` — `origin: 'app'`, one `spending` jolt (`total: 9000`, `typical: 3000`, `amount: 6000`, `rows:
  [{ label: 'Casa', amount: 6000 }]`), `text: null`, `marketFact: null`, `model: null` (invented too: the seed's own expenses of that month are lower).

The seed's header names the two notes; the `hof@example.com` row of the fixture table in `doc/guide/collaudo.md`
(§ Getting in) gains them, and so does its short copy in WORKFLOW.md § 3.

## 5. Constraints and traps

- **The AI-Accent Rule** (as amended by ESP-12): the accent is the ring's colour of an untouched `'ai'` note
  only — a text colour, never a fill, never on the muted marker.
- **The First-Screen Rule / Small-Screen Composition**: the rows gain a marker box only where a note exists; the
  closed rows, their asides, the strip and THE tile's reading are untouched. Here it means `mobile:census` and
  `mobile:budget` close green with NO entry of `perf/mobile-budget.json` edited (the census fixture has no month
  note).
- **Touch targets** (doc/guide/accessibilita.md): one 44px marker per row on a coarse pointer — hence
  `hiddenOnTouch`.
- **A Playwright name is a substring**: the existing locators «Leggi la nota di marzo 2024» and «Aggiungi una
  nota a marzo 2024» must keep matching one element — hence the AI marker's different name.
- **States**: the month notes' controls wait on `monthNotesQuery` through their own `RowActionsHold`, not on
  `hallOfFameQuery`.
- **React Compiler**: the row's lookup is a module-level helper; no IIFE and no hook inside the rows' map.
- **`perf:budget`**: the page imports the dialog statically, as its two note dialogs. If the page's first-load
  figure passes its ceiling, `MonthNoteDialog` is loaded through `lazyComponent`
  (`components/ui/lazy-component.tsx`) declared in a new `components/hall-of-fame/lazyHallOfFameDialogs.tsx` as
  `LazyMonthNoteDialog`, the module ESP-28 extends with the two note dialogs; the figure is re-measured; the
  ceiling is not raised, and if it is still passed the session stops and asks.
- **No owner data**: the two seeded notes are invented; screenshots, if any, on the fixture.

## 6. Tests per level (each with the mutation that proves it)

| # | File | Asserts | Mutation that must turn it red |
| --- | --- | --- | --- |
| D1 | recordRows (`.test.tsx`; new cases) | a monthly row whose month has a view draws the marker with its name and `AI_GENERATED_EYEBROW_CLASS`; an edited view draws it muted and keeps the name «Nota dell'AI su …»; the mark is one `svg` with no fill (`Circle`); a row of another month and a yearly row draw none; the same month in two rankings draws it in both | look the note up by section |
| D2 | recordRows; hallOfFameDettaglio (new, `.test.tsx`) | the marker carries `[@media(pointer:coarse)]:hidden` when the row has a user's note, and always in the Dettaglio's cell; not on a tile row with the AI's note alone; an annual board of the Dettaglio draws no month-note marker | never hide on touch |
| D3 | noteTile (new, `.test.tsx`) | two views → the sub-eyebrow «Mesi movimentati · 2», the list in the given order, each button named «Nota … su …: <headline>» and calling `onOpenMonthNote` with its view; `monthNotesFailed` → the sentence and «Riprova» calling `onRetryMonthNotes`, no list; `monthNotesFailed` false with views → the list; no views → no block | show the block with zero views |
| N1 | hallOfFameNarrative (new cases) | `describeNotes(summary, 0)` → today's sentences, both branches; no user's note and 1 → «Nessuna nota tua; una nota dell'app.»; no user's note and 3 → «Nessuna nota tua; 3 note dell'app.»; the user's sentence and 2 → it ends « L'app ne ha scritte 2.», and 1 → « L'app ne ha scritta una.» | ignore `appNotes` when the user has notes |
| D4 | hallOfFamePage (new, `.test.tsx`; the data hooks mocked) | demo → `useMonthNotes` called with `shown: false`, no marker, no block; the flag `'false'` → the same | read the notes in demo |
| D5 | hallOfFamePage (D4's file); hallOfFameNoteViewDialog (new, `.test.tsx`) | demo → the rows draw no «+», «Modifica» is disabled with its demo name, `HallOfFameNoteDialog` is mocked with a stub that records its props; the test calls the recorded `onSave({ text: 'x', sections: ['bestMonthsByNetWorthGrowth'], year: 2024, month: 3 })` and `onDelete('n1')` and asserts `addHallOfFameNote`, `updateHallOfFameNote`, `deleteHallOfFameNote` were never called | gate the button and not the handler |
| X1 | `e2e/hall-of-fame.hof.spec.ts` | the November 2024 row of «Record del patrimonio»: hover → «Nota dell'AI su novembre 2024» → the dialog «Hall of Fame · Novembre 2024» with «Scritta dall'AI», the headline «Novembre 2024: i mercati hanno aggiunto 11.000 € agli investimenti (+8,0%).», the text, «È il mese in cui le borse sono salite dopo le elezioni americane.», the link «Fonte: reuters.com»; the Note tile lists «Mesi movimentati · 2» with May 2023 as «Nota dell'app su maggio 2023» | — |
| X2 | `e2e/hall-of-fame.hof.spec.ts` | «Modifica» → a new text → «Salva»: the dialog shows «Scritta dall'AI, rivista» and the text, the document `monthNotes/hof-user/months/2024-11` holds `editedText` (a new helper `readMonthNote(id)` beside `readDocument`: the same `OWNER_HEADERS`, `` fetch(`${FIRESTORE}/monthNotes/${UID}/months/${id}`) ``, status 200, its `fields`), the row's marker keeps its name «Nota dell'AI su novembre 2024» and loses the accent class; after «Salva» and «Chiudi» the focus is back on the marker; «Rimuovi»: the dialog closes, the marker and the row are gone, the toast «Nota rimossa», the focus on `[data-hof-note-cell]`; «Annulla»: both back, the document has no `removedAt` | — |
| X3 | `e2e/hall-of-fame.hof.mobile.spec.ts` | at 390: the Note row opened, «Nota dell'AI su novembre 2024» in its list opens the dialog as a drawer; in the Dettaglio's table the AI marker is not visible; no horizontal overflow (the file's guard) | — |

X2 runs last in its file and restores what it changed (the edit is undone by re-seeding the one document through
the Admin SDK in `afterAll`), so the fixture's other specs read the seeded note.

## 7. Guided verification (WORKFLOW.md § 2)

A. Invariance: `npx tsc --noEmit`, `npm run lint`, Vitest under the three zones, `npx knip` (ESP-12's exports now
have a caller), `npm run build`, `npm run perf:budget`, `npm run mobile:census -- --email=census@example.com` and
`npm run mobile:budget` — all green, no budget entry edited. B. `npm run e2e:seed:hof`, then `npx playwright test
e2e/hall-of-fame e2e/mobile-composition.hof e2e/theme.costume.hof` (projects `hof` and `hof-mobile`, picked by
filename; no tablet project reads this fixture) green. C. A throwaway Playwright script on the
fixture: screenshots of the row with both markers, of the Note tile and of the dialog (reading, editing) at 1440,
768 and 390, in the default theme light and dark and in one costume (Egeo); `npx impeccable detect` on the touched
components. D. In demo (`NEXT_PUBLIC_DEMO_USER_ID` set to the fixture's uid on a throwaway run): no request to
`monthNotes`, no «+» on the rows, «Modifica» disabled — the UI half only: the env swap does not give the fixture
the claim `demo`, so the rules would still let it write; the server half (the rules refuse every demo write) is
S1's, proved by `__tests__/firestoreRulesDemo.test.ts` and `e2e/demo.rules.spec.ts` (since 2026-12-07), and is
not re-proved here. E. The emulator's Firestore after X2: one edited, restored
note. F. The owner looks at the fixture's page on his screen and in the 390 × 844 window the session opens on the emulator (WORKFLOW.md § 2; his phone cannot reach emulators bound to 127.0.0.1): the ring in its two colours, the dialog, the Note tile's reading with the app's notes, the words of
«Mesi movimentati» — his to judge. G. Throwaway scripts and screenshots deleted.

## 8. Putting it into service

No rule, no index, no migration. With the deploy an account sees its notes on Hall of Fame from the first one the
job writes (ESP-11). PR `develop` → `main` at the end of this spec.

## 9. Documentation

- `doc/guide/hall-of-fame.md` — the month note's marker (where, the ring and its two colours, the names by who wrote the note first, one marker
  on touch), the Note tile's reading that counts the app's notes (decision 130),
  the Note tile's block, the dialog and its hold, the demo gates of the user's notes; § Composizione mobile: the
  marker on touch and that the closed row's aside counts the user's notes only; the Playwright locators («Nota
  dell'AI su …», «Mesi annotati dall'app»); § Per-page blind spots: a month annotated by the app and by the user
  shows one marker on touch; a yearly row never shows the month's note; a failed read of the month notes is told
  in the Note tile only; with no ranking the page is its empty verdict and shows no app note (decision 129); a
  note removed elsewhere closes its open dialog for good; the closed Note row's aside counts the user's notes
  only, the tile's reading both.
- DESIGN.md (by hand) and `.impeccable/design.json` `narrative.rules[32].body` — in The AI-Accent Rule, after
  ESP-12's month-note sentence: «On Hall of Fame the marker of a month note and its row in the Note tile carry
  the accent as the RING's colour, at rest, while the text is the model's — the one control that wears it without
  asking a model, because it points at a model's words; its hover keeps `bg-muted` (a 3:1 graphic, not text).»;
  then ESP-12's node check prints `true`.
- SETUP.md (Step 7, the `e2e:seed:hof` row) — the two seeded month notes (2024-11 by the AI, 2023-05 by the app).
- `doc/guide/nota-ai.md` — § Hall of Fame, pointing to the page's guide.
- `doc/guide/account-condiviso-demo.md` — the demo's notes offer no write control since this spec (the rules
  refuse the write since 2026-12-07).
- `doc/guide/collaudo.md` — the `hof@example.com` fixture row: the two seeded notes (the same words in
  WORKFLOW.md § 3's fixture table).
- README.md § Hall of Fame — one sentence on the app's notes. CLAUDE.md — «Latest» replaced; the Hall of Fame
  line gains «the app's note on a month that jolted (doc/guide/nota-ai.md)».
- `doc/esperienza/README.md` § 6 — the row of 13 to `implemented`.

## 10. Declared out of scope

- Storico's ring, tooltip and legend → ESP-14.
- A note on a yearly row, a yearly note → not planned (the note is of a month).
- Counting the app's notes in the closed row's aside → not planned (decision (e): the reading counts them, the
  aside does not).
- The app's notes on the page's empty state (no ranking yet) → not planned (decision 129).
- The month note in the PDF or the emails → not planned.
- The two `updateHallOfFame` writers and the `hall-of-fame` document → untouched (the notes live in their own
  store).

## 11. The prompt that implements it

```
Ciao, in questa sessione vorrei implementare la spec doc/esperienza/ESP-13-nota-ai-hall-of-fame.md

Contesto, prima di toccare qualsiasi file (le regole del repo cambiano il modo di lavorare):
- Leggi WORKFLOW.md (regole di sessione e di collaudo; l'ultima sezione dice come si
  applicano in questo repo)
- Leggi AGENTS.md (pattern, convenzioni, gotcha)
- CLAUDE.md (l'indice: che cos'è e dove sta ogni cosa, lo stato corrente) è già nel
  contesto: usalo per trovare la guida giusta
- Leggi la spec per intero e l'indice della serie doc/esperienza/README.md (decisioni, contratti
  condivisi, regole della serie)
- Leggi doc/guide/hall-of-fame.md (per intero, § Composizione mobile compresa), doc/guide/nota-ai.md,
  doc/guide/stati.md, doc/guide/dialog.md, doc/guide/e2e-playwright.md, doc/guide/prima-schermata.md e,
  in DESIGN.md, «AI Surfaces» e «Small-Screen Composition» PRIMA di scrivere codice in quei domini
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

Implementa la spec così com'è scritta, nell'ordine: il marcatore (§ 4.2) e le
righe (§ 4.3; D1, D2), la tile Note (§ 4.4; D3), la pagina con i cancelli demo (§ 4.5; D4, D5), il
seed (§ 4.6) e gli E2E (X1–X3), i documenti del § 9 e la riga 13 di doc/esperienza/README.md § 6 a
`implemented`. OGNI test nuovo del § 6 va visto rosso con la sua mutazione prima di tenerlo. La
suite E2E si lancia headless, nel pannello Terminale dell'app.

Nessun modello si chiama in questa sessione: le note del seed sono scritte a mano, con cifre
inventate.

Fermati e chiedimi se: mobile:budget o perf:budget diventano rossi (mi mostri la voce e il numero:
un tetto non si alza senza di me; per perf:budget la spec dice già che cosa fare al § 5); una riga a
390px va in overflow con il marcatore; un test E2E esistente della Hall of Fame cambia esito; una
parola nuova («Mesi movimentati», i due nomi del marcatore) ti sembra sbagliata (le parole sono mie).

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

Model: **Sonnet 5.5**, effort **medium** — an M spec in one area (Hall of Fame), on contracts already built and
tested by ESP-12, every criterion closed by a dom test or an E2E. Estimated size: M (9 files touched, 1 seed, 10
tests).
