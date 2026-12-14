# ESP-64 — Temi: Neon, the costume whole

> Series `doc/esperienza/` (index: [README.md](README.md)). Depends on ESP-39, ESP-40, ESP-41 and ESP-42 (the
> contract: sixty-three scope properties, a lazy module per costume, the piece's slot, the two drawings, the hand of
> the icons) and on ESP-50 (the neutrality suite's test «the baseline holds the palette themes and no other», which U7 reads). Written on 2026-12-05; every `file:line` is cited @ a17ae44d. Decision **104**: the comp is
> approved whole — [comp/11-neon-panoramica.html](comp/11-neon-panoramica.html) and [comp/11-neon-tavola.html](comp/11-neon-tavola.html), dark first, then «Di giorno» (light). The code of § 4 is in three files of
> this dossier, generated from the comp's own data and checked against it: [costumi/cyberpunk.css.txt](costumi/cyberpunk.css.txt),
> [costumi/cyberpunk.tsx.txt](costumi/cyberpunk.tsx.txt), [costumi/cyberpunk.piece.ts.txt](costumi/cyberpunk.piece.ts.txt). Its drawn
> interface icons are ESP-65.

## 1. The problem today (evidence on the code)

- **`cyberpunk` is a palette theme: colours and a radius.** `COLOR_THEME_META` says `costume: null` and names it «Cyberpunk» (`lib/constants/colorTheme.ts:51`); its two blocks in `app/globals.css` (399–482) hold the tokens and nothing else. Decision 79 makes it a whole costume, decision 90 gives it an Italian name and keeps its colours.
- **Its palette was never measured as a costume's.** The costume gates (`__tests__/themeCostumeContrast.test.ts`: the signs at 4.5:1 on the card, the page and the pill; the ON track at 3:1; the navigation's glyph at 3:1 on the active row) run over `COSTUME_THEMES` only, and four of today's `cyberpunk` tokens fail them; the dark active row's ink follows its new tint (§ 4.2). Decision 111 takes the smallest re-pitch that turns them green (§ 4.2).
- **Nothing of the comp exists**: no face for its headings, no ground, no frame, no band, no emblem, no piece, no drawing beside an absence or in a wait; its charts are Default's in other colours.

## 2. Goal and acceptance criteria

1. `cyberpunk` wears the comp's costume in both faces, inside the dashboard and its dialogs: the brick wall and its two glows on the ground, a lit tube round every tile and dialog, Tilt Neon on headings and labels with their halo, a full round stroke on every icon, the charts with a halo round the lines and a lit point at the end. Proof: X1, § 7.C.
2. Its two scope blocks declare the sixty-three properties and every gate that measures a theme is green on it.
   Proof: U1, U5.
3. On the Panoramica at ≥ 1440 it draws its piece, «Il tracciato»: the net worth day by day over the last ninety days, as one lit line that ends on today's total — read from the daily archive, only where the piece is drawn. Below `desktop:` nothing of
   it exists. Proof: U3, U4, X1.
4. An absence carries its drawing beside the words and a wait its five steps: a sign still off, its plug out; five letters that light one after another. Proof: U2, U4.
5. The emails, the PDF, a print, the landing and the access pages do not change — but for § 4.2's re-pitched tokens,
   which are the palette's and read wherever the theme is. Proof: § 7.E.
6. No route's first load grows by more than 0.3 KB gz; the costume's faces are fetched only when a heading or an
   eyebrow paints with them. Proof: § 7.A.
7. The theme is called «Neon»; its stored id stays `cyberpunk`, so nobody loses the theme they picked. Proof: U6.

## 3. Decisions

**Owner's.** 104 (the comp, whole); 79 and 90 (a palette theme becomes a costume, with an Italian name and its id); 111 (the smallest re-pitch of the palette the costume gates ask); 83 and 88 (the charts in the costume, the drawings beside
the words); the Costume Rule's five limits, kept.

**Adopted, reversible.**
- The two glows of the dark ground are quieter than the comp's (20 % and 12 %): the pink at 16 %, the mint at 8 %. At the comp's strength the quiet ink reads 4.32:1 on the mint and the red 4.41:1; at these, 4.79 and 4.76 the quiet ink, 4.90 and 4.87 the red.
- `--costume-ornament` is the emblems' first tone, the theme's pink, and `--costume-accent` the second tube: the mint in dark, a deep sea green in light. Both are the palette's own colours.
- The frame of a tile is `--costume-tile-border-color`, the ornament at 55 %; the theme's `--border` stays what it is for rows, inputs and chips.
- The light face — the comp shows a tile only — has the wall without glows, no halo on headings, labels, lines and the primary button, and a tooltip with a soft shadow: by day the tubes are off and stay a border.
- The halo of a chart line is light itself (the ink at 45 %), the same for every series: a filter cannot take a line's own colour. The white wire inside each line is not drawn; in the piece, which draws its own line, it is.
- The band has no halo (the comp glows it): a band is a background.
- The ring carries its two tubes in the free band, both solid (the comp dashes the inner one, nearer the middle).
- Bars keep their corners and carry no lit cap (the comp): the dress of a bar is its outline.
- The sidebar keeps the palette's opaque `--sidebar` (the comp lets the wall show through it).
- The piece reads the daily archive itself — the first piece that reads more than the Panoramica's payload — and only at ≥ 1440; it needs twenty archived days, as the hero's «3M» does, and until then says how many it has.
- Today's point of the piece is the live total, as the hero's figure; the archive's row for today, when the evening run has already written it, is not drawn.
- In light the module's own drawings — the emblems, the piece's line and its lit point, the hero curve's end mark, the absence's cable and the wait's lit steps — keep their halo, in their own colour: a drawing's hand is one object for both faces; the halos the light face drops are the scope's (headings, labels, chart lines, the primary button, the tile).
- The comp's own inks — the quiet text at `oklch(0.76 0.045 278)`, the gain and the loss — are not taken: the palette keeps today's tokens (decision 104, «today's colours»; decision 111 moves only § 4.2's).
- The base tube under the hero curve has no halo (the comp glows it): a base line is not a series.
- A tooltip's border is the tile's tube in both faces (`--costume-tip-border`), as the comp frames it.
- The light eyebrow is `oklch(0.48 0.205 341)`: the comp's `oklch(0.48 0.24 341)` lies outside sRGB, and its chroma is taken to the gamut's edge.
- The light active row is white: the comp shows no light sidebar, and white is the quiet tint the nav's glyph reads on there (K8).
- The piece reads the Italian day at every render, as the archive's reader does (`useDailySnapshots`): past midnight the two keep the same today.
- `--costume-page-generated-fill` is `var(--card)`: the one fill the AI accent is measured on in a costume (K7).
- The ring's ornament sits at 65 % and 71 % of the ring's radius: the comp draws it inside its own, smaller ring; here the free band is 61–77 % (the figure inside, the arcs outside).
- The comp's values are taken as written (sizes in px, colours in oklch); where a colour of the dress equals a token of the theme it is written as that token, so the other face follows without a second declaration — except `--costume-ornament` and `--costume-eyebrow-color`, written as oklch literals in each face: the contrast gates (`__tests__/themeCostumeContrast.test.ts`) read them as such.

**Overturned.** Nothing.

## 4. Solution

### 4.1 The registry and the faces

`COLOR_THEME_META['cyberpunk']` becomes

```ts
  cyberpunk: { name: 'Neon', description: 'Insegne al neon nella notte', costume: { piece: { height: 64 }, emptyArt: true, waitArt: true } },
```

`contexts/ColorThemeContext.tsx` — the parts' loaders gain `cyberpunk: () => import('@/components/costumes/cyberpunk'),`. `app/layout.tsx`: the import from `next/font/google` gains `Tilt_Neon`, and

```ts
// The Neon costume's face, a sign's bent tube: named only by `--costume-heading-font` (doc/guide/temi.md § Il costume).
const tiltNeon = Tilt_Neon({ subsets: ['latin'], variable: '--font-tilt-neon', preload: false });
```

with `tiltNeon.variable` added to the `<html>` class list beside the other faces. Tilt Neon: OFL, Andy Clymer; served by `next/font` from the app's own origin, no new dependency.

### 4.2 The palette

The two blocks of `app/globals.css` (399–482) keep every token and every chart slot but these (decision 111, which amends decision 90's «the colours do not change»: the smallest re-pitch the costume gates ask, a sign's lightness first):

| Face | Token | Today | Becomes | Why |
| --- | --- | --- | --- | --- |
| light | `--destructive` | `oklch(0.5891 0.2348 34.0370)` | `oklch(0.559 0.1998 34.037)` | 4.5:1 on the card, the page and the pill |
| light | `--sidebar-accent` | `oklch(0.8903 0.1739 171.2690)` | `oklch(1 0 0)` | a quiet tint the nav's glyph reads on (K8); white, the comp showing no light sidebar |
| dark | `--destructive` | `oklch(0.6535 0.2348 34.0370)` | `oklch(0.659 0.2248 34.037)` | 4.5:1 on the card, the page and the pill |
| dark | `--sidebar-accent` | `oklch(0.8903 0.1739 171.2690)` | `oklch(0.3279 0.0832 280.7890)` | the active row as the comp draws it: a quiet tint the nav's glyph reads on (K8) |
| dark | `--sidebar-accent-foreground` | `oklch(0.1649 0.0352 281.8285)` | `oklch(0.9513 0.0074 260.7315)` | the active row's ink: the sidebar's |

Measured on 2026-12-05 with these values written into the file, and the file restored: the six suites that measure a theme green, cyberpunk among the costumes (`themeCostumeContrast`, `chartPaletteDistinctness`, `mutedForegroundContrast`, `actionColorContrast`, `themeContrast`, `chartColorsContext` — 729 tests). The costume's own tones live in the scope only (`--costume-ornament`, `--costume-eyebrow-color`, `--costume-accent`).

### 4.3 The scope blocks — [costumi/cyberpunk.css.txt](costumi/cyberpunk.css.txt)

The file's two blocks go right after the theme's two palette blocks, under the comment they open with. What the sixty-three values draw:

| Part | The dress |
| --- | --- |
| Ground | a brick wall, 56 × 44px, its joints at 5 % of white in dark and 4 % of black in light, over `--background`; in dark two glows over it — the pink at 16 % from the top left, the mint at 8 % from the bottom right, each fading over 520px |
| Tile, dialog | radius 14px; a 1px tube, the ornament at 55 % (`--costume-tile-border-color`); in dark a halo of the ornament round the tile (22px at 24 %) and inside it (26px at 7 %); in light the tube alone |
| Headings | Tilt Neon 400, +0.005em, 38px at ≥ 1440, in dark with a 16px halo of the ornament; wordmark 21px |
| Eyebrows | Tilt Neon 400, uppercase, +0.13em, 13px — the mint in dark with a 10px halo of itself, a deep pink in light; the page label 13px, the shell's group labels 11px |
| Band | a tube of 2px: the ornament, a break, a short stretch of the accent, a break, the ornament |
| Controls | frame 14px; a button and a sidebar row 14px as the comp draws them (`--costume-control-button-radius`, where the site's rule would give 12px); pills and chips keep the site's radii; in dark a primary button glows (20px of the primary at 70 %) |
| Charts | grid: solid, 1px, the ink at 9 %; lines round-capped, round-joined, in dark with a 4px halo of light; the hero curve 2.4 wide over a flat 7 % area; bars without a stroke |
| Ring | two tubes: the accent at 71 % of the radius, the ornament at 65 % |
| Tooltip | in dark the pill's dark fill with an 18px halo of the ornament; in light the card with a soft shadow of it; in both the tile's tube as its border |
| Icons' hand | stroke 1.9, round caps, round joins |

The light block holds all sixty-three; the dark block only what differs (the list's rule, `lib/constants/themeCostume.ts`).

### 4.4 The module — [costumi/cyberpunk.tsx.txt](costumi/cyberpunk.tsx.txt) → `components/costumes/cyberpunk.tsx`

Copied as it is. It holds: the twelve page emblems (a neon sign per page: the skyline on the Panoramica and as the fallback, then safe, two arrows, equaliser, rising arrow, rewind, star, pie, flame, umbrella, speech balloon, sliders — the second tube is the mint; every emblem wears a 3px halo of the ornament); the hero curve's parts (a tube of the accent as the base line under the curve, and a lit point — white inside the ornament, with its halo — on the last point); the
drawing beside an absence (a sign still off (dashed), its cable in the ornament and the plug, out, in the accent); the wait's five steps (five letters of a sign that light one after another); the piece's component. Every paint
is a token of `COSTUME_PAINT`, `chartPaint` or `paintAt`: no literal colour.

### 4.5 The piece — «Il tracciato»

What it reads: the daily archive (doc/guide/storico.md § The daily archive) through `useDeferredDailySnapshots(ownerId, SPARKLINE_DAILY_DAYS)` — the same window and the same query keys as the hero's «3M» (`lib/hooks/useHeroSparkline.ts`), so the two share one copy — and `overview.metrics.totalValue` for today. `ownerId` is `useActiveAccount()`'s. What it draws: the label «Il tracciato · 90 giorni» and, in a box of 64px with the tube's border, a line every seven days and the net worth of the last ninety days as one lit line — the accent with its halo and a white wire inside — that ends on a lit point, today's total; «90 giorni fa» and «oggi» in Geist Mono at its two ends.

| Case | What it shows |
| --- | --- |
| twenty archived days or more among the 89 before today | the line, from the first held day to today's live total; a day the archive missed has no point and the line crosses it |
| fewer than twenty | «Il tracciato si accende con 20 giorni di archivio: finora ne ha 13.» |
| the read still in course | the box with its weekly lines |
| a month of the window failed and no copy of it is held, even if the others answered (`isError`, which can be true beside `data`) | «L'archivio dei giorni non risponde: il tracciato torna alla prossima lettura.» alone: no line on a part of the window |
| below 1440px | nothing is read (the slot is not shown there) |

**The scale.** x is the day (0 at 89 days ago, 1 today), so the line keeps its dates when days are missing; y runs between the lowest and the highest value drawn, 46 of the box's 62 units; a flat series sits in the middle. The svg is stretched to the box's width (`preserveAspectRatio="none"`, strokes non-scaling), so the lit point and the two labels are HTML over it, as the hero curve's marks are.

**The cost.** One read of the archive's months of the last 92 days — three or four documents, each persisted and a closed month never read again (`isDailyMonthFinal`) — on a Panoramica opened at ≥ 1440 in this theme; the reader's chunk (~2.4 KB gz) loads on demand, off the first screen. No route, no model. The threshold is the hero's own, `MIN_DAILY_POINTS`.

The slot: the box's 64px.

The pure selector is [costumi/cyberpunk.piece.ts.txt](costumi/cyberpunk.piece.ts.txt) → `components/costumes/cyberpunk.piece.ts`; the
component (in the module) only draws its model. The slot is 64px high (`COLOR_THEME_META`, and the scope's `--costume-piece-height`: `__tests__/costumeParts.test.ts` holds them equal).

### 4.6 What else moves

- **The name.** «Cyberpunk» → «Neon» in the registry only: Aspetto's swatch and the settings' sentence (`describeColorTheme`) read it from there. `__tests__/settingsNarrative.test.ts:1040` passes a name of its own and does not change.
- **The neutrality baseline.** `e2e/themeNeutral.baseline.json` loses the keys `cyberpunk·light` and `cyberpunk·dark` under every page of both viewports: the suite measures palette themes, and `cyberpunk` is no longer one. A key left behind turns red «the baseline holds the palette themes and no other», a test of `describeThemeNeutrality` (`e2e/themeNeutral.ts`) since Velluto's session.
- **The words that list the palette themes.** DESIGN.md:258 and README.md:138 name «Cyberpunk» among the palette themes: it moves to the costumes, by hand (§ 9).
- **A piece may read.** The rule of the piece's slot (`doc/guide/temi.md` § Il costume) «a piece reads the Panoramica's payload and nothing else it is handed» keeps its letter — the props do not change — and `doc/guide/temi.md` § Il costume gains the sentence: a piece that needs more makes its own read through a deferred hook, only where its slot is shown, and its guide names the cost.
- **The suites' theme without a costume** (U8): `cyberpunk` stops being one.

## 5. Constraints and traps

- **The labels of this series never enter the code** (index rule 2).
- **No literal colour under `components/costumes/`** (the scan of `__tests__/costumeParts.test.ts`): a tone the costume needs and no token gives is `--costume-accent`, declared in the scope blocks.
- **Every figure stays Geist Mono**, a digit inside a heading included (`.costume-figure`, `components/ui/heading-text.tsx`); a piece prints its figures in `font-mono`, outside any heading.
- **The faces are `preload: false`** and named only by the scope's properties: a `className` that names one elsewhere fetches it for every theme.
- **The print reset wins**: on paper the costume is the default one; nothing here adds a rule outside the gated section.
- **§ 4.2's tokens are the palette's, not the costume's**: they are edited in the theme's two palette blocks and nowhere else; no other token of those blocks is touched, and no value is «improved» beyond the table (decision 111 is the smallest re-pitch).
- **The read is gated on the width, with a query of its own**: `useMediaQuery('(width >= 1440px)')` is false on the server and while the page hydrates, so a phone never starts the read. `useCompactLayout()` is the opposite query and would answer «not compact» for that first frame.
- **The window is `SPARKLINE_DAILY_DAYS` (92), not 90**: the reader is keyed by owner and window, and the hero's «3M» uses 92 — the same key is one reader, one copy. The selector keeps the last ninety.
- **`daily.reader` must be rendered** (it is the component that makes the read) and only once: inside the piece's section.
- **The day arithmetic is in UTC** (`Date.UTC` on the ISO day): two local midnights are not a whole number of days apart across the change of the clock.
- **The svg is stretched**: every stroke is `non-scaling-stroke`, and nothing round is drawn inside it — the lit point is a `span`.
- **Glows are static**: a `text-shadow` on headings and labels, one `drop-shadow` per emblem, per chart line and on the piece's line. None animates, and none is on a bar, an area's fill or a container.
- **The glows of the ground are measured** (K1, K2): each `radial-gradient` has its reach (520px) as its first `px`. The bricks are a `url()` layer the gate does not read: their stroke stays at 5 % and 4 %.
- **Tilt Neon has one weight and a variable file**: `Tilt_Neon({ subsets: ['latin'], variable: '--font-tilt-neon', preload: false })`, no `weight` option. The suites' no-overflow guards run at 390 and on both tablet viewports with the +0.13em labels.

## 6. Tests per level (each with the mutation that proves it)

| # | File | Asserts | Mutation that must turn it red |
| --- | --- | --- | --- |
| U1 | `__tests__/themeCostume.test.ts` (its loop over `COSTUME_THEMES`) | `cyberpunk`'s light scope block (`[data-theme="cyberpunk"] [data-costume-scope]`) declares every one of the sixty-three properties | delete `--costume-icon-join` from the block |
| U2 | `__tests__/costumeParts.test.ts` (its loops) | the module's `piece`, `empty`, `wait` agree with the registry; the wait has five steps within `WAIT_ART_BOX`; no file of `components/costumes/` holds a literal colour | set `waitArt: false` in the registry |
| U3 | `__tests__/costumePieceCyberpunk.test.ts` (new) | thirty rows ending yesterday and a live total: `ready`, thirty-one points, the last at x 1 and at the live total, y between 0 and 1 with the lowest at 0 and the highest at 1; a row dated today is dropped for the live total; rows older than 89 days are dropped; a missing day leaves a gap in x (two points two days apart are 2/89 apart); a flat series: every y 0.5; nineteen rows: `short` with `held` 19; a window across the change of the clock (`2026-10-20` → `2026-10-30`) keeps whole days | count today's archived row among the days held (`day.index <= TRACE_DAYS - 1`) |
| U4 | `__tests__/costumeCyberpunk.test.tsx` (new, `dom`) | the module renders: twelve emblems, each an `svg` child with no `oklch(` in its markup; the piece, given a payload built in the test (the shape of `makeOverview` in `__tests__/overviewSummary.test.ts`), is with `useDeferredDailySnapshots`, `useMediaQuery` and `useActiveAccount` stubbed: at ≥ 1440 the hook is called with the owner and `SPARKLINE_DAILY_DAYS`, the svg has `role="img"` and a name with the two amounts, the labels «90 giorni fa» and «oggi» are there; with nineteen days, the sentence and its two numbers in `font-mono`; with `useMediaQuery` false the hook is called with `undefined`; with `isError`, the sentence alone — with twenty-five days held too: no line beside it; the absence's art and the wait's five steps render | return `null` from the piece's component |
| U5 | `__tests__/{chartPaletteDistinctness,mutedForegroundContrast,actionColorContrast,themeContrast,themeCostumeContrast,chartColorsContext}.test.ts` (their loops) | green on `cyberpunk`, both faces: K1–K8 on the costume's ground, eyebrow ink, ornament, accent | raise the dark ground's pink glow to 60 % (K2: the quiet ink under 4.5:1 on it) |
| U6 | `__tests__/colorTheme.test.ts`, `__tests__/aspettoTab.test.tsx` (their loops) | the registry names `cyberpunk` «Neon» with a costume; a stored `cyberpunk` still resolves to it; no test names «Cyberpunk» | rename the id |
| U7 | `e2e/themeNeutral.baseline.json`, `e2e/themeNeutral.ts` | the keys `cyberpunk·light` and `cyberpunk·dark` are deleted from every page of both viewports of the baseline (the neutrality suite reads the palette themes from the registry and no longer visits `cyberpunk`); «the baseline holds the palette themes and no other» is green on both viewports | leave one `cyberpunk·dark` key in the file |
| U8 | `__tests__/colorTheme.test.ts` (its case at line 103), `__tests__/costumeScope.test.tsx`, `__tests__/themeCostume.test.ts`, `__tests__/resourceBar.test.tsx`, `e2e/shellBoot.ts` | `cyberpunk` was the suites' theme without a costume. `colorTheme.test.ts:103` («the theme and the costume for egeo, and only the theme for cyberpunk»): its palette theme becomes the first id of `COLOR_THEMES` that is not `default` and has no costume in the registry; when none is left — this is the last of the five promotions — the second half of the case and of its title is deleted, and `cyberpunk` joins the first. The other four stay as they are: `costumeScope.test.tsx` and `themeCostume.test.ts:529` hand the id a costume of their own, `resourceBar.test.tsx:67` asks only that the theme has no resource bar, `e2e/shellBoot.ts:15` only an id that is not the default | in `colorTheme.test.ts`, expect `cyberpunk` not to set the costume attribute |
| X1 | `e2e/theme.cyberpunk.spec.ts`, `theme.cyberpunk.mobile.spec.ts`, `theme.cyberpunk.tablet.spec.ts` (new) | at 1440, light and dark: the first tile's `border-color` (not the computed `--border`), its 14px radius and, in dark, a `box-shadow` of two layers; in dark the verdict heading and a tile eyebrow with a `text-shadow` that is not `none`, both in Tilt Neon, the eyebrow at 13px; in light both `text-shadow` `none`; the header band 2px high; an emblem in every link of the sidebar and on «Impostazioni» in the account menu (as many as the navigation shows: the Assistente's link follows its flag), each with a `filter`; a recharts line with a `filter` that is not `none` in dark; the hero's end mark; a ring's `::before` background not `none`; an icon's computed `stroke-width` `1.9px` (the hand's stroke, in the units of lucide's 24 grid, whatever the icon's box); at 1440 with twenty-five planted days of the archive the piece's svg has `role="img"`, and at 390 no request for `dailySnapshots` leaves the page; the piece in its slot, 64px, and `layoutShiftSince` 0 with the module's chunk held; at 390 and on both tablet viewports no piece, no horizontal overflow, the heading in its face | drop `!compact` from `CostumePieceSlot` and pass `ownerId` to `useDeferredDailySnapshots` whatever the width (the two gates together: the piece's own gate alone is U4's) |
| X2 | `e2e/theme.costume{,.mobile,.tablet,.analisi,.hof}.spec.ts`, `e2e/shell.boot*.spec.ts` (their loops over the registry; the hand-keyed tables read through `rowOf` — `RADII`, `EMBLEM`, `FRAME_RADIUS`, `HEADLINE_SIZE`, the mobile `FRAME` and `DRAWER_RADIUS`, the tablet's `RAIL`, `TAB` and `FRAME` — gain this costume's row, its values the scope block's, measured on the page in this session) | green with `cyberpunk` among the costumes: the face, the scope, the portalled surfaces, the wait's drawing, the boot without a flash | leave this costume's row out of `RADII` (`rowOf` throws on the loop's turn for it) |

## 7. Guided verification (WORKFLOW.md § 2)

A. `npx tsc --noEmit`, `npm run lint`, Vitest under the three zones, `npx knip`, `npm run build`. Detached:
`npm run perf:build`, `npm run perf:serve`, `npm run perf:budget -- --dist=.next-perf --serve-url=http://localhost:3200`
— no route more than 0.3 KB gz above the starting commit (the estimate; a ceiling that would be crossed follows
doc/guide/velocita.md § Il ratchet e il tetto alzato); the costume's module is a chunk no route loads first; the root CSS grows by this costume's blocks only
(its size before and after goes in the session's notes and in `doc/guide/velocita.md` § Il budget). `npm run mobile:census --
--email=census@example.com` and `npm run mobile:budget`: green (the census runs in the default theme). B. `npx
playwright test e2e/theme e2e/shell.boot e2e/settings e2e/overview`, headless, in the app's Terminal panel. C. **The
comp, side by side**: a throwaway Playwright script on the fixtures opens the Panoramica at 1440 in `cyberpunk`, light and
dark, and `comp/11-neon-panoramica.html` beside it; then, card by card, `comp/11-neon-tavola.html` against the app — the emblems in the sidebar and
beside each page's name, a chart of every family (the hero curve, a line, a bar, a ring) with its tooltip open, an
empty tile, the loading skeleton, a dialog, a dropdown, the drawer at 390. The piece is checked on the fixtures' account with ninety planted days (the line ends on the hero's figure), with twelve (the sentence and the count), and with the «3M» of the hero opened after it (the network panel shows no second read of the same months). The halos are checked on Rendimenti in dark with the browser's paint flashing on: moving the pointer over a chart repaints the tooltip and the active dot, not the lines. Each difference from the comp
is either one of § 3's adopted choices or a defect to fix; the list is shown to the owner. D. The impeccable
detector on the Panoramica and on Impostazioni in `cyberpunk`, both faces. E. A print preview of the Panoramica and of the
Consulente's book, an email preview and the PDF export from `cyberpunk`: the default costume. F. **The owner, in production
after the PR to `main`**: picks «Neon» in Impostazioni › Aspetto on his desktop — the Panoramica
with its piece (it exists from 1440 up) — and on his phone, where no piece is drawn: a second page and a dialog on each, in both faces. G. Throwaway scripts deleted; processes stopped by PID.

## 8. Putting it into service

No rules, no index, no migration, no environment variable. The stored id `cyberpunk` does not change: an account that picked «Cyberpunk» opens in «Neon».

## 9. Documentation

- `doc/guide/temi-costumi.md` (the costumes' guide since the split of `temi.md`, decision 114) gains «Neon»: its ground, frame, faces, band, charts' dress, piece, drawings; its blind spots (the piece needs twenty archived days and says so until then; a day the evening run missed is a straight stretch of the line; today's point is the live total, so the line's last step moves during the day; the piece makes a read of its own, at ≥ 1440 only; the scope's halos are the dark face's — by day the tubes are off — and the module's drawings keep theirs); § Files gains `components/costumes/cyberpunk.tsx` and `cyberpunk.piece.ts`; «Suites to run» gains `costumeCyberpunk`, `costumePieceCyberpunk`, `e2e/theme.cyberpunk*`.
- `doc/guide/panoramica.md` — «The costume's piece»: one line for «Il tracciato» and the data it reads.
- DESIGN.md — by hand, before and after shown in the PR: the sentence that names the themes (line 258 @ a17ae44d: the palette themes, then «Egeo and Orbita are costume themes»; The Costume Rule itself names no costume) gains «Neon» with its world in one line; the same sentence no longer lists palette themes — this is the last of the five promotions, and Default is the one theme without a costume —, and `doc/guide/temi.md` § Adding a theme says the same of the themes today; line 146's comment on the radii gains this theme's.
- README.md — the themes' list: «Cyberpunk» → «Neon».
- The old name, wherever the documents write it: «Cyberpunk» → «Neon» in DESIGN.md (by hand, before and after shown in the PR), in `doc/guide/temi.md` and in the guides that name the theme; `.impeccable/design.json`'s copies follow DESIGN.md (script-checked, never rewritten whole). At the end `grep -rn "Cyberpunk" DESIGN.md README.md doc/guide .impeccable/design.json` finds the old name only in a sentence that tells the renaming.
- `doc/guide/velocita.md` — § Il budget: one line with the root CSS's gz size before and after this costume's blocks (no ceiling moves: `perf:budget` counts JavaScript only).
- `Draft Release Temp.md` — prepended: one line for the user on the theme as it looks now (its name, its world, its piece on the Panoramica).
- CLAUDE.md — «Latest» replaced; the Themes line.
- `doc/esperienza/README.md` § 6 — the row of 64 to `implemented`.

## 10. Declared out of scope

- Neon's drawn interface icons (ESP-65): until then every icon is lucide's in Neon's hand.
- The seasonal layers (ESP-68, ESP-69), «Cambia tema ogni mese» (ESP-70) and the README's screenshots (ESP-71): their own specs.
- A halo on the header band, a white wire inside the chart lines, lit caps on bars.
- A flicker, a hum, any animation of a tube.
- A hover on the trace: the piece opens nothing — the hero's «3M» is the chart to read.

## 11. The prompt that implements it

```
Ciao, in questa sessione vorrei implementare la spec doc/esperienza/ESP-64-temi-neon.md

Contesto, prima di toccare qualsiasi file (le regole del repo cambiano il modo di lavorare):
- Leggi WORKFLOW.md (regole di sessione e di collaudo; l'ultima sezione dice come si
  applicano in questo repo)
- Leggi AGENTS.md (pattern, convenzioni, gotcha)
- CLAUDE.md (l'indice: che cos'è e dove sta ogni cosa, lo stato corrente) è già nel
  contesto: usalo per trovare la guida giusta
- Leggi la spec per intero e l'indice della serie doc/esperienza/README.md (decisioni, contratti
  condivisi, regole della serie)
- Leggi doc/guide/temi.md (§ Il costume, § Adding a theme), doc/guide/temi-costumi.md (dove scrive
  ogni costume), doc/guide/panoramica.md (il payload che
  il pezzo legge), doc/guide/velocita.md (§ Il budget: dove va la misura del CSS radice),
  doc/guide/e2e-playwright.md e DESIGN.md → The Costume Rule; apri i due comp
  (doc/esperienza/comp/11-neon-panoramica.html e 11-neon-tavola.html) e i file del dossier
  doc/esperienza/costumi/cyberpunk.*.txt, e doc/guide/storico.md § The daily archive (il pezzo legge
  l'archivio giornaliero, con la stessa finestra del «3M» dell'eroe)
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

Tre cose PRIMA di scrivere codice. Uno: controlla che la spec che precede questa nell'ordine sia
implementata e ritirata (la sua riga non è più nell'indice § 6 e il ritiro è nel git log di develop), che
il contratto dei costumi sia nel codice (`COSTUME_SCOPE_PROPERTIES` ha sessantatré nomi; `CostumePieceSlot`,
`CostumeWait`, `NavGlyph` e la porta components/icons/ esistono) e che doc/guide/temi-costumi.md esista: se
manca qualcosa, fermati e dimmelo. Due: misura il punto di partenza — `npm run perf:build`, `npm run
perf:serve` e `npm run perf:budget -- --dist=.next-perf --serve-url=http://localhost:3200` sul commit di
partenza, e la dimensione gz del CSS radice — e tieni il file. Tre:
la corsa E2E intera deve essere verde sul codice di partenza prima che tu tocchi `app/globals.css`.

Implementa la spec così com'è scritta, nell'ordine: il registro, i caricatori e le facce (§ 4.1); la
palette (§ 4.2): i SOLI token elencati lì, nei due blocchi che il tema ha già (decisione 111) —
nessun altro token e nessuno slot dei grafici; i blocchi di scope copiati da
`costumi/cyberpunk.css.txt` (§ 4.3) con U1 e U5; il modulo copiato da `costumi/cyberpunk.tsx.txt` e
il selettore da `costumi/cyberpunk.piece.ts.txt` (§ 4.4, § 4.5) con U2, U3 e U4; ciò che altro si
muove (§ 4.6) con gli altri test U del § 6; poi X1 e X2, la misura del § 7.A, il confronto col comp
del § 7.C, i documenti del § 9 (DESIGN.md a mano, prima/dopo) e la riga 64 di
doc/esperienza/README.md § 6 a `implemented`. OGNI test del § 6 va visto rosso con la sua mutazione
prima di tenerlo; l'intera suite gira sotto TZ=Europe/Rome, nel fuso della macchina e sotto TZ=UTC.
Il codice è già scritto nei file del dossier: copialo, non riscriverlo; un valore che ti sembra
sbagliato me lo dici, non lo ritocchi.

Nessun modello si chiama in questa sessione.

Fermati e chiedimi se: un cancello di contrasto o di distanza è rosso sui valori dei file (non
ritoccare un colore: dimmelo, col numero misurato); una rotta cresce di più di 0,3 KB gz, o il
modulo del costume entra nel primo caricamento di una rotta; il confronto col comp mostra una
differenza che non è tra le scelte adottate del § 3; una faccia non arriva da `next/font` o viene
scaricata fuori dal suo tema; il pezzo sposta il layout (`layoutShiftSince` sopra 0) o compare sotto
1440; un altro token della palette deve muoversi, o lo screenshot di un altro tema cambia di un
pixel; la corsa E2E intera diventa rossa su una spec che era verde in partenza.

Collaudo: § 7 (A–E da te, con script usa-e-getta; F la faccio io quando mi dici «pronto»). Un
branch, un commit, solo dopo il mio OK con il riassunto del diff. SESSION_NOTES.md non si committa.
Con il commit in develop ricordami la PR develop → main (regola dell'indice § 8): la mia fase F è in
produzione, dopo il merge.

Oltre ad automatizzare le fasi B–E del collaudo, automatizza anche la F, il giro guidato di
WORKFLOW.md § 3, sul mirror: all'inizio della sessione, prima di toccare il codice, cattura sulla
base di partenza le schermate di ciò che cambierà; a lavoro finito ricatturale identiche, con le
fixture ancora vive. Poi dammi l'esito del collaudo in un artifact che spieghi il collaudo fase per
fase e, per ogni schermata, mostri il prima e il dopo come una coppia: al clic si aprono insieme a
schermo intero, alla stessa scala, con un cursore da trascinare per confrontarle e la barra
spaziatrice per alternarle sullo stesso punto.
```

Model: **Opus 5.5**, effort **medium** — a costume lands on a shared contract (the scope's sixty-three
properties, the gates, the first-load budget) and closes on a side-by-side reading of its comp.
Estimated size: M (the code is written in the dossier: `app/globals.css` gains two blocks and moves
a few tokens, 2 new source files, 3 touched, 2 new Vitest files and the neutrality baseline, 3 new
E2E files, 8 documents).
