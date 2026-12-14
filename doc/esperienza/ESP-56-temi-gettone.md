# ESP-56 — Temi: Gettone, the costume whole

> Series `doc/esperienza/` (index: [README.md](README.md)). Depends on ESP-39, ESP-40, ESP-41, ESP-42 and ESP-44 (the
> contract: sixty-three scope properties, a lazy module per costume, the piece's slot, the two drawings, the hand of
> the icons; `selectCostumeYear`) and on ESP-50 (the neutrality suite's test «the baseline holds the palette themes and no other», which U7 reads). Written on 2026-12-05; every `file:line` is cited @ a17ae44d. Decision **105**: the comp is
> approved whole — [comp/12-gettone-panoramica.html](comp/12-gettone-panoramica.html) and [comp/12-gettone-tavola.html](comp/12-gettone-tavola.html), light first, then «A sala buia» (dark). The code of § 4 is in three files of
> this dossier, generated from the comp's own data and checked against it: [costumi/retro-arcade.css.txt](costumi/retro-arcade.css.txt),
> [costumi/retro-arcade.tsx.txt](costumi/retro-arcade.tsx.txt), [costumi/retro-arcade.piece.ts.txt](costumi/retro-arcade.piece.ts.txt). Its drawn
> interface icons are ESP-57.

## 1. The problem today (evidence on the code)

- **`retro-arcade` is a palette theme: colours and a radius.** `COLOR_THEME_META` says `costume: null` and names it «Retro Arcade» (`lib/constants/colorTheme.ts:52`); its two blocks in `app/globals.css` (305–396) hold the tokens and nothing else. Decision 79 makes it a whole costume, decision 90 gives it an Italian name and keeps its colours.
- **Its palette was never measured as a costume's.** The costume gates (`__tests__/themeCostumeContrast.test.ts`: the signs at 4.5:1 on the card, the page and the pill; the ON track at 3:1; the navigation's glyph at 3:1 on the active row) run over `COSTUME_THEMES` only, and seven of today's `retro-arcade` tokens fail them. Decision 111 takes the smallest re-pitch that turns them green (§ 4.2).
- **Nothing of the comp exists**: no face for its headings, no ground, no frame, no band, no emblem, no piece, no drawing beside an absence or in a wait; its charts are Default's in other colours.

## 2. Goal and acceptance criteria

1. `retro-arcade` wears the comp's costume in both faces, inside the dashboard and its dialogs: the checkerboard on the ground, a dark frame with a solid step under every tile and dialog, square corners everywhere, Pixelify Sans on headings and labels, a full square stroke on every icon, the charts on a dotted grid with a pixel on every month. Proof: X1, § 7.C.
2. Its two scope blocks declare the sixty-three properties and every gate that measures a theme is green on it.
   Proof: U1, U5.
3. On the Panoramica at ≥ 1440 it draws its piece, «Il tabellone»: a scoreboard of three cells — «Punteggio» (the net worth today), «Record dell'anno» (the year's highest month, and whether this month beat it), «Serie positiva» (the months in a row that closed higher). Below `desktop:` nothing of
   it exists. Proof: U3, U4, X1.
4. An absence carries its drawing beside the words and a wait its five steps: the slot that waits for its first token; five tokens that light one after another. Proof: U2, U4.
5. The emails, the PDF, a print, the landing and the access pages do not change — but for § 4.2's re-pitched tokens,
   which are the palette's and read wherever the theme is. Proof: § 7.E.
6. No route's first load grows by more than 0.3 KB gz; the costume's faces are fetched only when a heading or an
   eyebrow paints with them. Proof: § 7.A.
7. The theme is called «Gettone»; its stored id stays `retro-arcade`, so nobody loses the theme they picked. Proof: U6.

## 3. Decisions

**Owner's.** 105 (the comp, whole); 79 and 90 (a palette theme becomes a costume, with an Italian name and its id); 111 (the smallest re-pitch of the palette the costume gates ask); 83 and 88 (the charts in the costume, the drawings beside
the words); the Costume Rule's five limits, kept; **136** (2026-12-06): a piece may print a month's total, in whole euros, when its approved comp prints it; a figure a tile prints keeps the tile's rounding — «Punteggio» is the hero's net worth, with its cents.

**Adopted, reversible.**
- `--costume-ornament` is the emblems' first tone, the theme's magenta, and `--costume-accent` the second: the orange in light (the palette's own `--accent`), the lime in dark. The comp's dark ink is `--foreground`.
- The frame of a tile is `--costume-tile-border-color`, the ink; the step is a shadow without spread under it (the comp draws frame and step as two shadows: here the frame is the tile's border).
- The dark face has no step (the comp's second card shows the frame alone).
- The area under the hero curve is a flat 21 % (the comp dithers it, half the pixels at 42 %): the plot is stretched across its tile and a pattern would stretch with it.
- The ring carries twelve pixels on a circle (the comp sets a pixel token in the middle of its ring: here the middle is the figure's).
- The board's labels are the page's colour (the comp's are lime): no token is a lime in the light face, and a piece holds no literal. The board inverts with the face: dark on light in dark.
- The slot of the absence's drawing is in the ornament (the comp: the ink): a drawing's first line is the ornament.
- The run of «Serie positiva» is counted on the whole series, so it crosses the new year; «Record dell'anno» is the current year's.
- `--costume-page-generated-fill` is `var(--card)`: the one fill the AI accent is measured on in a costume (K7).
- The ring's ornament sits at 69 % of the ring's radius: the comp draws it inside its own, smaller ring; here the free band is 61–77 % (the figure inside, the arcs outside).
- The comp's values are taken as written (sizes in px, colours in oklch); where a colour of the dress equals a token of the theme it is written as that token, so the other face follows without a second declaration — except `--costume-ornament` and `--costume-eyebrow-color`, written as oklch literals in each face (the contrast gates, `__tests__/themeCostumeContrast.test.ts`, read them as such), and the ground's checker, whose share of the ink differs by face.
- The record that today only equals stands: «pari a maggio», no amount (the comp shows the beaten and the standing record alone).
- A year whose first recorded month is not January says «il primo mese registrato quest'anno»; «il primo mese dell'anno» is January's alone.

**Overturned.** Nothing.

## 4. Solution

### 4.1 The registry and the faces

`COLOR_THEME_META['retro-arcade']` becomes

```ts
  'retro-arcade': { name: 'Gettone', description: 'Sala giochi a pixel', costume: { piece: { height: 87 }, emptyArt: true, waitArt: true } },
```

`contexts/ColorThemeContext.tsx` — the parts' loaders gain `'retro-arcade': () => import('@/components/costumes/retro-arcade'),`. `app/layout.tsx`: the import from `next/font/google` gains `Pixelify_Sans`, and

```ts
// The Gettone costume's face, set on a pixel grid: named only by `--costume-heading-font` (doc/guide/temi.md § Il costume).
const pixelifySans = Pixelify_Sans({ weight: '600', subsets: ['latin'], variable: '--font-pixelify-sans', preload: false });
```

with `pixelifySans.variable` added to the `<html>` class list beside the other faces. Pixelify Sans: OFL, Stefie Justprince; served by `next/font` from the app's own origin, no new dependency.

### 4.2 The palette

The two blocks of `app/globals.css` (305–396) keep every token and every chart slot but these (decision 111, which amends decision 90's «the colours do not change»: the smallest re-pitch the costume gates ask, a sign's lightness first):

| Face | Token | Today | Becomes | Why |
| --- | --- | --- | --- | --- |
| light | `--muted` | `oklch(0.6979 0.0159 196.7940)` | `oklch(0.87 0.03 95)` | the comp's pill: a sign cannot reach 4.5:1 on today's mid grey |
| light | `--positive` | — (Default's `oklch(0.482 0.194 149.214)`, inherited) | `oklch(0.457 0.124 149.214)` | 4.5:1 on the card, the page and the pill; a new line in the block |
| light | `--destructive` | `oklch(0.5396 0.2064 27.1172)` | `oklch(0.495 0.2014 27.1172)` | 4.5:1 on the card, the page and the pill |
| light | `--sidebar-accent` | `oklch(0.6437 0.1019 187.3840)` | `oklch(0.88 0.075 102)` | the active row as the comp draws it: a quiet tint the nav's glyph reads on (K8) |
| light | `--sidebar-accent-foreground` | `oklch(0.14 0.05 187.4)` | `oklch(0.3092 0.0518 219.6516)` | the active row's ink: the sidebar's |
| dark | `--primary` | `oklch(0.5924 0.2025 355.8943)` | `oklch(0.607 0.2025 355.8943)` | the ON track at 3:1 on the card (K5) |
| dark | `--destructive` | `oklch(0.7367 0.2064 27.1172)` | `oklch(0.752 0.1464 27.1172)` | 4.5:1 on the card, the page and the pill |
| dark | `--positive` | — (Default's `oklch(0.740 0.156 148.655)`, inherited) | `oklch(0.740 0.156 148.655)` | declared here because the light face now declares its own |
| dark | `--sidebar-accent` | `oklch(0.50 0.14 187.38)` | `oklch(0.35 0.05 220)` | the active row as the comp draws it: a quiet tint the nav's glyph reads on (K8) |
| dark | `--sidebar-accent-foreground` | `oklch(1.0000 0 0)` | `oklch(0.7359 0.0159 196.7940)` | the active row's ink: the sidebar's |

A row whose «Today» is a dash is a new line in the block: the theme inherited the token from Default, and a theme that declares it in one face declares it in the other (its light block is read in dark too, above Default's dark one). Measured on 2026-12-05 with these values written into the file, and the file restored: the six suites that measure a theme green, retro-arcade among the costumes (`themeCostumeContrast`, `chartPaletteDistinctness`, `mutedForegroundContrast`, `actionColorContrast`, `themeContrast`, `chartColorsContext` — 729 tests). The costume's own tones live in the scope only (`--costume-ornament`, `--costume-eyebrow-color`, `--costume-accent`).

### 4.3 The scope blocks — [costumi/retro-arcade.css.txt](costumi/retro-arcade.css.txt)

The file's two blocks go right after the theme's two palette blocks, under the comment they open with. What the sixty-three values draw:

| Part | The dress |
| --- | --- |
| Ground | a checkerboard of 14px squares — the ink at 4.5 % in light, a pale grey at 4 % in dark — over `--background` |
| Tile, dialog | radius 0; a 1px frame in the ink (`--costume-tile-border-color`); in light a solid step of the ink, 5px down and right; in dark the frame alone |
| Headings | Pixelify Sans 600, +0.005em, 34px at ≥ 1440; wordmark 20px |
| Eyebrows | Pixelify Sans 600, uppercase, +0.08em, 13.5px — a dark magenta in light, the lime in dark; the page label 13px, the shell's group labels 11px |
| Band | 21px: a row of 8px dashes in the ink, a pixel token in the middle |
| Controls | `--radius` 0 inside the scope: frame, pill and chip square; a primary button carries a 2px frame and a step of the ink |
| Charts | grid: 2px dots every 10px, the ink at 30 %; lines square-capped, mitred; the hero curve 2.4 wide over a flat 21 % area; every bar framed with 2px of ink |
| Ring | twelve 4px pixels of the accent at 69 % of the radius |
| Tooltip | the page's colour, framed in ink, with a 3px step |
| Icons' hand | stroke 2.2, square caps, mitred joins |

The light block holds all sixty-three; the dark block only what differs (the list's rule, `lib/constants/themeCostume.ts`).

### 4.4 The module — [costumi/retro-arcade.tsx.txt](costumi/retro-arcade.tsx.txt) → `components/costumes/retro-arcade.tsx`

Copied as it is. It holds: the twelve page emblems (a pixel figure per page on an eleven-square grid: the joystick on the Panoramica and as the fallback, then chest, two arrows, bars, staircase, hourglass, cup, blocks, flame, diskette, robot, directional pad — the second tone is `--costume-accent`: the orange in light, the lime in dark); the hero curve's parts (a floor line in the ink under the curve, a 5px pixel on every month (up to 24; each in an `svg` of its own, since the marks are HTML children of the plot), and a larger one, framed in ink, on the last point); the
drawing beside an absence (a cabinet's slot and, above it, the token it waits for); the wait's five steps (five pixel tokens that light one after another); the piece's component. Every paint
is a token of `COSTUME_PAINT`, `chartPaint` or `paintAt`: no literal colour.

### 4.5 The piece — «Il tabellone»

What it reads: `overview.metrics.totalValue`; the year month by month through `selectCostumeYear` (`lib/utils/costumeYear.ts`); the whole monthly series (`sparklineData`) for the run. What it draws: a dark board (the ink as its ground, the page's colour as its text) with a step of the ornament under it, three cells divided by dashed lines; labels in the costume's face, values in Geist Mono at 20px, a note of 12px under each.

| Cell | Value | Note |
| --- | --- | --- |
| Punteggio | the net worth today, as the hero tile prints it (`formatCurrency`, with its cents: decision 136) | «il patrimonio di oggi» |
| Record dell'anno | the highest month of the current year, the current month at its live total, in whole euros (a month's total: decision 136) | today above every closed month: «battuto ad agosto: era 184.240 €» (the best closed month) · today equal to the best closed month: the record stands, «pari a maggio» (no amount) · a closed month still higher: «segnato a maggio: mancano 1200 €» · no closed month this year: «il primo mese dell'anno» in January, «il primo mese registrato quest'anno» in any other month · no series: «—», «si segna dal primo mese registrato» |
| Serie positiva | «5 mesi» («1 mese», «0 mesi») | «in salita da aprile» (with the year when the run began before this one: «in salita da novembre 2025») · none: «si riparte dal prossimo mese in salita» |

**The run.** A month rises when it is the month right after the point before it and its total is higher. The run is counted backwards from today: the current month counts only while it is above the last closed one; when it is not, the run is the closed months' and the current month does not break it until it closes lower. A missing month ends the run — the month right before the current one included: the run is then 0, whatever rose before the gap. **«ad» before a vowel**: «ad agosto», «ad aprile», «ad ottobre»; «a» otherwise.

The slot: the board's 82px (10 + 16 + 3 + 24 + 2 + 16 + 11) and the 5px of its step = 87.

The pure selector is [costumi/retro-arcade.piece.ts.txt](costumi/retro-arcade.piece.ts.txt) → `components/costumes/retro-arcade.piece.ts`; the
component (in the module) only draws its model. The slot is 87px high (`COLOR_THEME_META`, and the scope's `--costume-piece-height`: `__tests__/costumeParts.test.ts` holds them equal).

### 4.6 What else moves

- **The name.** «Retro Arcade» → «Gettone» in the registry only: Aspetto's swatch and the settings' sentence (`describeColorTheme`) read it from there. `__tests__/settingsNarrative.test.ts:1040` passes a name of its own and does not change.
- **The neutrality baseline.** `e2e/themeNeutral.baseline.json` loses the keys `retro-arcade·light` and `retro-arcade·dark` under every page of both viewports: the suite measures palette themes, and `retro-arcade` is no longer one. A key left behind turns red «the baseline holds the palette themes and no other», a test of `describeThemeNeutrality` (`e2e/themeNeutral.ts`) since Velluto's session.
- **The words that list the palette themes.** DESIGN.md:258 and README.md:138 name «Retro Arcade» among the palette themes: it moves to the costumes, by hand (§ 9).

## 5. Constraints and traps

- **The labels of this series never enter the code** (index rule 2).
- **A four-digit amount has no thousands dot**: `Intl`'s it-IT groups from five digits («1780 €», «25.720 €»). The comp writes «1.780 €»; the app's formatters, which the piece calls, do not.
- **No literal colour under `components/costumes/`** (the scan of `__tests__/costumeParts.test.ts`): a tone the costume needs and no token gives is `--costume-accent`, declared in the scope blocks.
- **Every figure stays Geist Mono**, a digit inside a heading included (`.costume-figure`, `components/ui/heading-text.tsx`); a piece prints its figures in `font-mono`, outside any heading.
- **The faces are `preload: false`** and named only by the scope's properties: a `className` that names one elsewhere fetches it for every theme.
- **The print reset wins**: on paper the costume is the default one; nothing here adds a rule outside the gated section.
- **§ 4.2's tokens are the palette's, not the costume's**: they are edited in the theme's two palette blocks and nowhere else; no other token of those blocks is touched, and no value is «improved» beyond the table (decision 111 is the smallest re-pitch).
- **The module never names `COSTUME_PAINT.primary`**: this theme's dark `--primary` reads under 3:1 on the sidebar's active row, and K8 measures `--primary` there only for a module that paints with it (`__tests__/themeCostumeContrast.test.ts`). The drawings' first tone is the ornament.
- **`selectCostumeYear` (`lib/utils/costumeYear.ts`) is already in the code**: Egeo's session wrote it. `MONTH_NAMES` is `lib/constants/months.ts`'s, capitalised: the notes lower-case it.
- **`.tile-eyebrow` beats a utility under a costume** (the gated rules are unlayered): the board's labels take their colour and size from `style`, not from a class.
- **`crispEdges` is part of the hand** of the emblems and of the wait: without it a 2px stroke on a half-pixel blurs.
- **The step is outside the box**: 5px to the right and below every tile. A tile at the right edge of `#page-main` must not open a horizontal scroll — the costume suites' no-overflow guards run at 390 and on both tablet viewports — and the piece keeps 5px of its slot for it.
- **No sprite, name or screen of an existing game** (doc/guide/temi.md): every figure is drawn here on a plain grid.

## 6. Tests per level (each with the mutation that proves it)

| # | File | Asserts | Mutation that must turn it red |
| --- | --- | --- | --- |
| U1 | `__tests__/themeCostume.test.ts` (its loop over `COSTUME_THEMES`) | `retro-arcade`'s light scope block (`[data-theme="retro-arcade"] [data-costume-scope]`) declares every one of the sixty-three properties | delete `--costume-icon-join` from the block |
| U2 | `__tests__/costumeParts.test.ts` (its loops) | the module's `piece`, `empty`, `wait` agree with the registry; the wait has five steps within `WAIT_ART_BOX`; no file of `components/costumes/` holds a literal colour | set `waitArt: false` in the registry |
| U3 | `__tests__/costumePieceRetroArcade.test.ts` (new) | a fixture of December + eight months, the eighth (current) the highest and five in a row rising: record = today, «battuto ad agosto: era» with the best closed month, streak 5 «in salita da aprile»; today below May: record May's, «segnato a maggio: mancano» with the difference; today equal to May: record today's, «pari a maggio» with no amount; January alone: «il primo mese dell'anno»; June alone: «il primo mese registrato quest'anno»; the current month below the last closed one and four closed months rising before it: streak 4; a run begun in November of the year before: «in salita da novembre» + that year; a missing month inside the run ends it; the month right before the current one missing and four closed months rising before the gap: streak 0; no series: record `null`, streak 0 | count the current month in the run whatever its direction |
| U4 | `__tests__/costumeRetroArcade.test.tsx` (new, `dom`) | the module renders: twelve emblems, each an `svg` child with no `oklch(` in its markup; the piece, given a payload built in the test (the shape of `makeOverview` in `__tests__/overviewSummary.test.ts`), is a `section` named «Il tabellone» with three terms — Punteggio, Record dell'anno, Serie positiva — each value in `font-mono` — «Punteggio» with its cents, the record in whole euros —, the note's amount in `font-mono`; the absence's art and the wait's five steps render | return `null` from the piece's component |
| U5 | `__tests__/{chartPaletteDistinctness,mutedForegroundContrast,actionColorContrast,themeContrast,themeCostumeContrast,chartColorsContext}.test.ts` (their loops) | green on `retro-arcade`, both faces: K1–K8 on the costume's ground, eyebrow ink, ornament, accent | put the light `--muted` back to `oklch(0.6979 0.0159 196.7940)` (a sign under 4.5:1 on the pill) |
| U6 | `__tests__/colorTheme.test.ts`, `__tests__/aspettoTab.test.tsx` (their loops) | the registry names `retro-arcade` «Gettone» with a costume; a stored `retro-arcade` still resolves to it; no test names «Retro Arcade» | rename the id |
| U7 | `e2e/themeNeutral.baseline.json`, `e2e/themeNeutral.ts` | the keys `retro-arcade·light` and `retro-arcade·dark` are deleted from every page of both viewports of the baseline (the neutrality suite reads the palette themes from the registry and no longer visits `retro-arcade`); «the baseline holds the palette themes and no other» is green on both viewports | leave one `retro-arcade·dark` key in the file |
| X1 | `e2e/theme.retro-arcade.spec.ts`, `theme.retro-arcade.mobile.spec.ts`, `theme.retro-arcade.tablet.spec.ts` (new) | at 1440, light and dark: the first tile's `border-color` equal to the computed `--foreground` and 0 radius; its step (`box-shadow` 5px 5px 0 0) in light, `none` in dark; a tile eyebrow at 13.5px in Pixelify Sans, the verdict heading in Pixelify Sans; the header band 21px high; an emblem in every link of the sidebar and on «Impostazioni» in the account menu (as many as the navigation shows: the Assistente's link follows its flag), each with `shape-rendering` `crispEdges`; a recharts bar with a `stroke`; the hero curve's per-month marks, each an `svg` of 10px whose `rect` has a rendered box of 5 × 5; a chart's tooltip with a `border-color` equal to the computed `--foreground`; a ring's `::before` background not `none`; an icon's computed `stroke-width` `2.2px` (the hand's stroke, in the units of lucide's 24 grid, whatever the icon's box) and `stroke-linecap` `square`; the piece in its slot, 87px, and `layoutShiftSince` 0 with the module's chunk held; at 390 and on both tablet viewports no piece, no horizontal overflow, the heading in its face | drop `--costume-tile-border-color` back to `var(--border)` |
| X2 | `e2e/theme.costume{,.mobile,.tablet,.analisi,.hof}.spec.ts`, `e2e/shell.boot*.spec.ts` (their loops over the registry; the hand-keyed tables read through `rowOf` — `RADII`, `EMBLEM`, `FRAME_RADIUS`, `HEADLINE_SIZE`, the mobile `FRAME` and `DRAWER_RADIUS`, the tablet's `RAIL`, `TAB` and `FRAME` — gain this costume's row, its values the scope block's, measured on the page in this session) | green with `retro-arcade` among the costumes: the face, the scope, the portalled surfaces, the wait's drawing, the boot without a flash | leave this costume's row out of `RADII` (`rowOf` throws on the loop's turn for it) |

## 7. Guided verification (WORKFLOW.md § 2)

A. `npx tsc --noEmit`, `npm run lint`, Vitest under the three zones, `npx knip`, `npm run build`. Detached:
`npm run perf:build`, `npm run perf:serve`, `npm run perf:budget -- --dist=.next-perf --serve-url=http://localhost:3200`
— no route more than 0.3 KB gz above the starting commit (the estimate; a ceiling that would be crossed follows
doc/guide/velocita.md § Il ratchet e il tetto alzato); the costume's module is a chunk no route loads first; the root CSS grows by this costume's blocks only
(its size before and after goes in the session's notes and in `doc/guide/velocita.md` § Il budget). `npm run mobile:census --
--email=census@example.com` and `npm run mobile:budget`: green (the census runs in the default theme). B. `npx
playwright test e2e/theme e2e/shell.boot e2e/settings e2e/overview`, headless, in the app's Terminal panel. C. **The
comp, side by side**: a throwaway Playwright script on the fixtures opens the Panoramica at 1440 in `retro-arcade`, light and
dark, and `comp/12-gettone-panoramica.html` beside it; then, card by card, `comp/12-gettone-tavola.html` against the app — the emblems in the sidebar and
beside each page's name, a chart of every family (the hero curve, a line, a bar, a ring) with its tooltip open, an
empty tile, the loading skeleton, a dialog, a dropdown, the drawer at 390. The board is checked on the fixtures' account (a record beaten this month, a run of five) and on one whose current month is below the last closed one (the record stands, «mancano»); the step is checked at 390 on a page of stacked tiles (no horizontal scroll). Each difference from the comp
is either one of § 3's adopted choices or a defect to fix; the list is shown to the owner. D. The impeccable
detector on the Panoramica and on Impostazioni in `retro-arcade`, both faces. E. A print preview of the Panoramica and of the
Consulente's book, an email preview and the PDF export from `retro-arcade`: the default costume. F. **The owner, in production
after the PR to `main`**: picks «Gettone» in Impostazioni › Aspetto on his desktop — the Panoramica
with its piece (it exists from 1440 up) — and on his phone, where no piece is drawn: a second page and a dialog on each, in both faces. G. Throwaway scripts deleted; processes stopped by PID.

## 8. Putting it into service

No rules, no index, no migration, no environment variable. The stored id `retro-arcade` does not change: an account that picked «Retro Arcade» opens in «Gettone».

## 9. Documentation

- `doc/guide/temi-costumi.md` (the costumes' guide since the split of `temi.md`, decision 114) gains «Gettone»: its ground, frame, faces, band, charts' dress, piece, drawings; its blind spots (the board prints two amounts the tiles do not — the best closed month of the year, the gap to the record — in whole euros, beside a «Punteggio» with the hero's cents; a record today only equals reads «pari a …»; the current month enters the run only while it is above the last closed one; a missing month ends the run; in dark the tiles have no step); § Files gains `components/costumes/retro-arcade.tsx` and `retro-arcade.piece.ts`; «Suites to run» gains `costumeRetroArcade`, `costumePieceRetroArcade`, `e2e/theme.retro-arcade*`.
- `doc/guide/panoramica.md` — «The costume's piece»: one line for «Il tabellone» and the data it reads.
- DESIGN.md — by hand, before and after shown in the PR: the sentence that names the themes (line 258 @ a17ae44d: the palette themes, then «Egeo and Orbita are costume themes»; The Costume Rule itself names no costume) gains «Gettone» with its world in one line; in the same sentence the palette themes' count drops by one and their list loses «Retro Arcade»; line 146's comment on the radii gains this theme's.
- README.md — the themes' list: «Retro Arcade» → «Gettone».
- The old name, wherever the documents write it: «Retro Arcade» → «Gettone» in DESIGN.md (by hand, before and after shown in the PR), in `doc/guide/temi.md` and in the guides that name the theme; `.impeccable/design.json`'s copies follow DESIGN.md (script-checked, never rewritten whole). At the end `grep -rn "Retro Arcade" DESIGN.md README.md doc/guide .impeccable/design.json` finds the old name only in a sentence that tells the renaming.
- `doc/guide/velocita.md` — § Il budget: one line with the root CSS's gz size before and after this costume's blocks (no ceiling moves: `perf:budget` counts JavaScript only).
- `Draft Release Temp.md` — prepended: one line for the user on the theme as it looks now (its name, its world, its piece on the Panoramica).
- CLAUDE.md — «Latest» replaced; the Themes line.
- `doc/esperienza/README.md` § 6 — the row of 56 to `implemented`.

## 10. Declared out of scope

- Gettone's drawn interface icons (ESP-57): until then every icon is lucide's in Gettone's hand.
- The seasonal layers (ESP-68, ESP-69), «Cambia tema ogni mese» (ESP-70) and the README's screenshots (ESP-71): their own specs.
- A dithered area under the curve.
- A sound, a blink, a score that counts up: the board is still.

## 11. The prompt that implements it

```
Ciao, in questa sessione vorrei implementare la spec doc/esperienza/ESP-56-temi-gettone.md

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
  (doc/esperienza/comp/12-gettone-panoramica.html e 12-gettone-tavola.html) e i file del dossier
  doc/esperienza/costumi/retro-arcade.*.txt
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
`CostumeWait`, `NavGlyph`, la porta components/icons/ e `selectCostumeYear` in lib/utils/costumeYear.ts
esistono) e che doc/guide/temi-costumi.md esista: se manca qualcosa, fermati e dimmelo. Due: misura il
punto di partenza — `npm run perf:build`, `npm run perf:serve` e `npm run perf:budget -- --dist=.next-perf
--serve-url=http://localhost:3200` sul commit di partenza, e la dimensione gz
del CSS radice — e tieni il file. Tre: la corsa E2E intera deve essere verde sul codice di partenza
prima che tu tocchi `app/globals.css`.

Implementa la spec così com'è scritta, nell'ordine: il registro, i caricatori e le facce (§ 4.1); la
palette (§ 4.2): i SOLI token elencati lì, nei due blocchi che il tema ha già (decisione 111) —
nessun altro token e nessuno slot dei grafici; i blocchi di scope copiati da
`costumi/retro-arcade.css.txt` (§ 4.3) con U1 e U5; il modulo copiato da
`costumi/retro-arcade.tsx.txt` e il selettore da `costumi/retro-arcade.piece.ts.txt` (§ 4.4, § 4.5)
con U2, U3 e U4; ciò che altro si muove (§ 4.6) con gli altri test U del § 6; poi X1 e X2, la misura
del § 7.A, il confronto col comp del § 7.C, i documenti del § 9 (DESIGN.md a mano, prima/dopo) e la
riga 56 di doc/esperienza/README.md § 6 a `implemented`. OGNI test del § 6 va visto rosso con la sua
mutazione prima di tenerlo; l'intera suite gira sotto TZ=Europe/Rome, nel fuso della macchina e
sotto TZ=UTC. Il codice è già scritto nei file del dossier: copialo, non riscriverlo; un valore che
ti sembra sbagliato me lo dici, non lo ritocchi.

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
