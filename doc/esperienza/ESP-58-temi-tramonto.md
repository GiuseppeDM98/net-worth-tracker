# ESP-58 — Temi: Tramonto, the costume whole

> Series `doc/esperienza/` (index: [README.md](README.md)). Depends on ESP-39, ESP-40, ESP-41 and ESP-42 (the
> contract: sixty-three scope properties, a lazy module per costume, the piece's slot, the two drawings, the hand of
> the icons) and on ESP-50 (the neutrality suite's test «the baseline holds the palette themes and no other», which U7 reads). Written on 2026-12-05; every `file:line` is cited @ a17ae44d. Decision **101**: the comp is
> approved whole — [comp/08-tramonto-panoramica.html](comp/08-tramonto-panoramica.html) and [comp/08-tramonto-tavola.html](comp/08-tramonto-tavola.html), light first, then «Dopo il tramonto» (dark). The code of § 4 is in three files of
> this dossier, generated from the comp's own data and checked against it: [costumi/solar-dusk.css.txt](costumi/solar-dusk.css.txt),
> [costumi/solar-dusk.tsx.txt](costumi/solar-dusk.tsx.txt), [costumi/solar-dusk.piece.ts.txt](costumi/solar-dusk.piece.ts.txt). Its drawn
> interface icons are ESP-59.

## 1. The problem today (evidence on the code)

- **`solar-dusk` is a palette theme: colours and a radius.** `COLOR_THEME_META` says `costume: null` and names it «Solar Dusk» (`lib/constants/colorTheme.ts:48`); its two blocks in `app/globals.css` (490–574) hold the tokens and nothing else. Decision 79 makes it a whole costume, decision 90 gives it an Italian name and keeps its colours.
- **Its palette was never measured as a costume's.** The costume gates (`__tests__/themeCostumeContrast.test.ts`: the signs at 4.5:1 on the card, the page and the pill; the ON track at 3:1; the navigation's glyph at 3:1 on the active row) run over `COSTUME_THEMES` only, and two of today's `solar-dusk` tokens fail them: the `--sidebar-accent` of each face, on which the evening's blue reads 1.77:1 in light and 1.00:1 in dark (K8). Decision 111 takes the smallest re-pitch that turns them green (§ 4.2).
- **Nothing of the comp exists**: no face for its headings, no ground, no frame, no band, no emblem, no piece, no drawing beside an absence or in a wait; its charts are Default's in other colours.

## 2. Goal and acceptance criteria

1. `solar-dusk` wears the comp's costume in both faces, inside the dashboard and its dialogs: the low striped sun on the ground, a strip of dusk along the top of every tile and dialog, Fraunces on headings and labels, a medium round stroke on every icon, the charts on a dotted grid with an area that fades towards the horizon and a small sun on the last point. Proof: X1, § 7.C.
2. Its two scope blocks declare the sixty-three properties and every gate that measures a theme is green on it.
   Proof: U1, U5.
3. On the Panoramica at ≥ 1440 it draws its piece, «L'arco dell'anno»: the year as one arc from 1 January to 31 December, the sun where today falls on it, the year's change beside it and one sentence — how much of the arc is behind, how many days are left. Below `desktop:` nothing of
   it exists. Proof: U3, U4, X1.
4. An absence carries its drawing beside the words and a wait its five steps: the horizon with a sun that has not risen yet; five half suns that rise one after another. Proof: U2, U4.
5. The emails, the PDF, a print, the landing and the access pages do not change — but for § 4.2's re-pitched tokens,
   which are the palette's and read wherever the theme is. Proof: § 7.E.
6. No route's first load grows by more than 0.3 KB gz; the costume's faces are fetched only when a heading or an
   eyebrow paints with them. Proof: § 7.A.
7. The theme is called «Tramonto»; its stored id stays `solar-dusk`, so nobody loses the theme they picked. Proof: U6.

## 3. Decisions

**Owner's.** 101 (the comp, whole); 79 and 90 (a palette theme becomes a costume, with an Italian name and its id); 111 (the smallest re-pitch of the palette the costume gates ask); 83 and 88 (the charts in the costume, the drawings beside
the words); the Costume Rule's five limits, kept; **136** (2026-12-06): a figure a tile prints keeps the tile's rounding in a piece — the year's change is the hero chip's, with its cents; **142** (2026-12-06): the active row of the sidebar follows the comp in hue and chroma too, not in lightness alone — an exception to decision 111 for decision 101; **143** (2026-12-06): the dark primary's ink is the comp's — the one row of § 4.2 no gate asks for, a second exception to decision 111.

**Adopted, reversible.**
- `--costume-ornament` is the emblems' first tone, the theme's orange, and `--costume-accent` the second, the evening's blue (`--chart-2`'s in light, today's `--sidebar-accent` in dark). The comp's gold (`oklch(0.78 0.14 75)`) is a literal of the dress — the strip of dusk, the band's half sun — and is the same in both faces.
- In the drawings (the sun of the piece, the last point's, the wait's half suns) the gold is chart slot 3, the palette's ochre: a drawing has no literal.
- The area under the hero curve fades in the curve's own colour, 36 % to 5 % (the comp ends it on the gold): the two stops of a costume's area are opacities.
- The ring carries a corona in the free band (the comp sets a striped sun in the middle of its ring: here the middle is the figure's).
- Bars carry no gold cap and keep their corners (the comp lights their top and rounds it by 3px): the dress of a bar is its outline, all the way round.
- The arc of the piece is 54 high (the comp: 58), so the sun's rays stay inside the drawing at midsummer; near 1 January and 31 December the sun is cut by the horizon instead of crossing the labels.
- The percent of the piece is rounded down (the comp's 65 % is 239/365 either way): it reads 100 only on the last day.
- The sun of the ground is at 18 % in light (the comp: 30 %) and at 8 % in dark, the afterglow (the comp's second card shows a tile only): the strongest at which the quiet ink, the label and the two sign tones still read 4.5:1 on the disc — at 30 % the quiet ink reads 4.13:1, and at 16 % the dark loss tone 4.00:1.
- The light eyebrow is the orange a step darker, `oklch(0.53 0.1405 48.9975)` (the comp: the primary): the primary reads 4.16:1 on the pill and the sidebar, the eyebrow 4.63:1.
- The wait's unlit half suns are the ornament at 35 % (the comp: a literal grey-gold): a drawing has no literal.
- At a change of exactly zero the piece prints the chip's «+0,00 €», in the chip's tone.
- Fraunces is loaded with its optical-size axis (`axes: ['opsz']`, the whole weight range in one file): the 38px heading takes its display cut and the 12.5px label its text cut, as in the comp.
- `--costume-page-generated-fill` is `var(--card)`: the one fill the AI accent is measured on in a costume (K7).
- The ring's ornament sits at 63–74 % of the ring's radius: the comp draws it inside its own, smaller ring; here the free band is 61–77 % (the figure inside, the arcs outside).
- The comp's values are taken as written (sizes in px, colours in oklch); where a colour of the dress equals a token of the theme it is written as that token, so the other face follows without a second declaration — except `--costume-ornament` and `--costume-eyebrow-color`, written as oklch literals in each face: the contrast gates (`__tests__/themeCostumeContrast.test.ts`) read them as such.

**Overturned.** Nothing.

## 4. Solution

### 4.1 The registry and the faces

`COLOR_THEME_META['solar-dusk']` becomes

```ts
  'solar-dusk': { name: 'Tramonto', description: "L'ora d'oro sull'orizzonte", costume: { piece: { height: 88 }, emptyArt: true, waitArt: true } },
```

`contexts/ColorThemeContext.tsx` — the parts' loaders gain `'solar-dusk': () => import('@/components/costumes/solar-dusk'),`. `app/layout.tsx`: the import from `next/font/google` gains `Fraunces`, and

```ts
// The Tramonto costume's face, a soft old-style serif with its optical sizes: named only by `--costume-heading-font` (doc/guide/temi.md § Il costume).
const fraunces = Fraunces({ axes: ['opsz'], subsets: ['latin'], variable: '--font-fraunces', preload: false });
```

with `fraunces.variable` added to the `<html>` class list beside the other faces. Fraunces: OFL, Undercase Type; served by `next/font` from the app's own origin, no new dependency.

### 4.2 The palette

The two blocks of `app/globals.css` (490–574) keep every token and every chart slot but these (decision 111, which amends decision 90's «the colours do not change»: the smallest re-pitch the costume gates ask, a sign's lightness first):

| Face | Token | Today | Becomes | Why |
| --- | --- | --- | --- | --- |
| light | `--sidebar-accent` | `oklch(0.46 0.13 66.44)` | `oklch(0.9000 0.0500 74.9889)` | the active row as the comp draws it, in hue and chroma too (decision 142): a quiet tint the nav's glyph reads on (K8) |
| light | `--sidebar-accent-foreground` | `oklch(1.0000 0 0)` | `oklch(0.3660 0.0251 49.6085)` | the active row's ink: the sidebar's |
| dark | `--sidebar-accent` | `oklch(0.6847 0.1479 237.3225)` | `oklch(0.34 0.03 50)` | the active row as the comp draws it, in hue and chroma too (decision 142): a quiet tint the nav's glyph reads on (K8) |
| dark | `--sidebar-accent-foreground` | `oklch(0.2839 0.0734 254.5378)` | `oklch(0.9699 0.0013 106.4238)` | the active row's ink: the sidebar's |
| dark | `--primary-foreground` | `oklch(1.0000 0 0)` | `oklch(0.2161 0.020 56.0434)` | the comp's ink on the lit orange (decision 143): today's white reads 2.80:1 on it |

The comment above the light `--sidebar-accent` (white text on today's `L=0.46`) is replaced by one line: the active row is the comp's quiet tint, its ink the sidebar's. Measured on 2026-12-05 with these values written into the file, and the file restored: the six suites that measure a theme green, solar-dusk among the costumes (`themeCostumeContrast`, `chartPaletteDistinctness`, `mutedForegroundContrast`, `actionColorContrast`, `themeContrast`, `chartColorsContext` — 729 tests). K8 did not exist on that day: by its formula the evening's blue reads 3.44:1 on `--sidebar` and 3.07:1 on the new `--sidebar-accent` in light, 5.50:1 and 4.28:1 in dark. The costume's own tones live in the scope only (`--costume-ornament`, `--costume-eyebrow-color`, `--costume-accent`).

### 4.3 The scope blocks — [costumi/solar-dusk.css.txt](costumi/solar-dusk.css.txt)

The file's two blocks go right after the theme's two palette blocks, under the comment they open with. What the sixty-three values draw:

| Part | The dress |
| --- | --- |
| Ground | a sun low at the top right — a disc 210px in radius, an orange at 18 % in light and 8 % in dark — cut by stripes of the page's colour, 7px every 22px, over `--background` |
| Tile, dialog | radius 5px; the theme's `--border`; a strip of dusk 3px high along the top edge, gold to orange to plum, the same in both faces |
| Headings | Fraunces 500, −0.012em, 38px at ≥ 1440; wordmark 21px |
| Eyebrows | Fraunces 600, uppercase, +0.1em, 12.5px — the theme's orange, a step darker in light; the page label 13px, the shell's group labels 11px |
| Band | 14px: a line in the ornament and, in its middle, a half sun — gold at 55 %, two stripes of the page's colour across it |
| Controls | frame 5px, pill and bar fully round, chip round |
| Charts | grid: dots every 6px, round, the orange at 18 %; lines round-capped, round-joined; the hero curve 2.1 wide over an area that fades from 36 % to 5 %; bars without a stroke |
| Ring | a corona of twenty-four rays between 63 % and 74 % of the radius, the ornament at 50 % |
| Tooltip | the page's colour under the same strip of dusk, and a soft shadow of the ink |
| Icons' hand | stroke 1.75, round caps, round joins |

The light block holds all sixty-three; the dark block only what differs (the list's rule, `lib/constants/themeCostume.ts`).

### 4.4 The module — [costumi/solar-dusk.tsx.txt](costumi/solar-dusk.tsx.txt) → `components/costumes/solar-dusk.tsx`

Copied as it is. It holds: the twelve page emblems (the sun on the horizon on the Panoramica and as the fallback, then farmhouse with its cypress, swallows that go and come back, sundial, kite, the day's arc, the first star, striped sun, full sun, hammock, lighthouse, shutters — the second tone is the evening's blue); the hero curve's parts (the horizon — a base line in the ornament under the curve — and a small sun with its halo on the last point); the
drawing beside an absence (the horizon with a sun still to rise (a dotted half disc), its reflection in the evening's blue and a swallow above); the wait's five steps (five half suns on the horizon that rise one after another); the piece's component. Every paint
is a token of `COSTUME_PAINT`, `chartPaint` or `paintAt`: no literal colour.

### 4.5 The piece — «L'arco dell'anno»

What it reads: the Italian day (`getItalyDateIso`, `lib/utils/dateHelpers.ts`, read once when the piece mounts and handed to the selector) and `overview.variations.yearly` — the hero's own year-to-date change (`calculateYearlyChange`, `lib/services/snapshotService.ts:105`: against December of the year before, or the year's first snapshot). What it draws: the horizon, an arc from 1 January at the left to 31 December at the right with thirteen ticks, one per twelfth; the part behind is a solid line, the part ahead a dotted one; the sun — a disc in chart slot 3 with eight rays — sits at the day of the year over the year's days. Beside it the label «L'arco dell'anno», the year's change in Geist Mono and in its sign's tone, and one sentence.

| Case | What it shows |
| --- | --- |
| a day of the year (27 August, day 239 of 365) | the sun at 65 % of the arc; «+25.720,00 € da inizio anno · +15,91%»; «Al 27 agosto il sole ha percorso il 65% del suo arco: all'orizzonte di dicembre mancano 126 giorni.» |
| no baseline for the year (`variations.yearly` is `null`) | the arc and the sentence, without the line of figures |
| a change below zero | the same line in the destructive tone: «−4300,00 € da inizio anno · −2,61%» |
| a change of exactly zero | «+0,00 € da inizio anno · 0,00%», in the positive tone: the chip's form |
| 1–3 January (the percent rounds down to 0) | «Al 2 gennaio il sole è appena sorto: all'orizzonte di dicembre mancano 363 giorni.» |
| 30 December | «… il 99% del suo arco: all'orizzonte di dicembre manca 1 giorno.» |
| 31 December | the sun half under the horizon at the right end; «Al 31 dicembre il sole tocca l'orizzonte: l'arco dell'anno è compiuto.» |
| a leap year | 366 days: 27 August is day 240 |

**The words.** The percent is rounded down. Its article follows the sound: «l'» before 1, 8, 11 and 80–89, «il» otherwise. The day reads «Al 27 agosto», «All'8 marzo», «All'11 maggio», «Al 1º gennaio». The change is printed as the hero's year chip prints it (`components/dashboard/overview/PatrimonioTile.tsx`) — the amount with its cents (`cachedFormatCurrencyEUR(Math.abs(value))`, «+» when `value >= 0` and «−» below) and `formatSignedPercentIt(percentage, 2)` — and toned by `signTextClass` (`lib/utils/metricColors.ts`): the chip's figure, with the chip's rounding (decision 136).

**The sun on the horizon.** The sun and its rays are inside an inner `svg` whose viewport ends on the horizon: in the first and last days of the year only what is above the line shows, and the labels «gen» and «dic» under it stay clear. The drawing itself is hidden from a screen reader: the sentence says what it shows.

The slot: the svg's 88px.

The pure selector is [costumi/solar-dusk.piece.ts.txt](costumi/solar-dusk.piece.ts.txt) → `components/costumes/solar-dusk.piece.ts`; the
component (in the module) only draws its model. The slot is 88px high (`COLOR_THEME_META`, and the scope's `--costume-piece-height`: `__tests__/costumeParts.test.ts` holds them equal).

### 4.6 What else moves

- **The name.** «Solar Dusk» → «Tramonto» in the registry only: Aspetto's swatch and the settings' sentence (`describeColorTheme`) read it from there. `__tests__/settingsNarrative.test.ts:1040` passes a name of its own and does not change.
- **The neutrality baseline.** `e2e/themeNeutral.baseline.json` loses the keys `solar-dusk·light` and `solar-dusk·dark` under every page of both viewports: the suite measures palette themes, and `solar-dusk` is no longer one. A key left behind turns red «the baseline holds the palette themes and no other», a test of `describeThemeNeutrality` (`e2e/themeNeutral.ts`) since Velluto's session.
- **The words that list the palette themes.** DESIGN.md:258, README.md:138 and `doc/guide/temi.md:136` (§ Adding a theme) name «Solar Dusk» among the palette themes: it moves to the costumes as «Tramonto», by hand (§ 9).

## 5. Constraints and traps

- **The labels of this series never enter the code** (index rule 2).
- **A four-digit amount has no thousands dot**: `Intl`'s it-IT groups from five digits («1780 €», «25.720 €»). The comp writes «1.780 €»; the app's formatters, which the piece calls, do not.
- **No literal colour under `components/costumes/`** (the scan of `__tests__/costumeParts.test.ts`): a tone the costume needs and no token gives is `--costume-accent`, declared in the scope blocks.
- **Every figure stays Geist Mono**, a digit inside a heading included (`.costume-figure`, `components/ui/heading-text.tsx`); a piece prints its figures in `font-mono`, outside any heading.
- **The faces are `preload: false`** and named only by the scope's properties: a `className` that names one elsewhere fetches it for every theme.
- **The print reset wins**: on paper the costume is the default one; nothing here adds a rule outside the gated section.
- **§ 4.2's tokens are the palette's, not the costume's**: they are edited in the theme's two palette blocks and nowhere else; no other token of those blocks is touched, and no value is «improved» beyond the table (decision 111 is the smallest re-pitch).
- **The day is the Italian one and is read once**: `useState(() => getItalyDateIso())`, the form `components/allocation/consulente/ConsulenteReport.tsx` uses for `todayIso` — never `new Date()` in the render (the React Compiler is on), never the UTC date (from 22:00 or 23:00 it is still yesterday's). The selector takes the day as an argument and is pure.
- **The day arithmetic is in UTC** (`Date.UTC`): the difference of two local midnights is not a whole number of days across the change of the clock.
- **The sun of the ground is measured, and only if its position has no `px`**: the costume gate takes the first `px` of a radial layer as its size (a star is 2px or less) and composites a larger one over `--background`. The position is written `97% 0` — `0px` there would make the sun a star the gate does not read.
- **The inner `svg` is the clip**: its viewport ends on the horizon (`height={70}`), with no `clipPath` and no id. Do not give it `overflow="visible"`.
- **The half sun of the band and the corona are data-URI drawings**: a `var()` does not resolve inside one, so each face spells its stroke; a `%` inside the URI would end the escape — the opacities are `fill-opacity` and `stroke-opacity`.
- **Fraunces with `axes` takes no `weight`** (next/font: a variable font with extra axes is loaded whole). The suites' no-overflow guards run at 390 and on both tablet viewports with the 38px heading.

## 6. Tests per level (each with the mutation that proves it)

| # | File | Asserts | Mutation that must turn it red |
| --- | --- | --- | --- |
| U1 | `__tests__/themeCostume.test.ts` (its loop over `COSTUME_THEMES`) | `solar-dusk`'s light scope block (`[data-theme="solar-dusk"] [data-costume-scope]`) declares every one of the sixty-three properties | delete `--costume-icon-join` from the block |
| U2 | `__tests__/costumeParts.test.ts` (its loops) | the module's `piece`, `empty`, `wait` agree with the registry; the wait has five steps within `WAIT_ART_BOX`; no file of `components/costumes/` holds a literal colour | set `waitArt: false` in the registry |
| U3 | `__tests__/costumePieceSolarDusk.test.ts` (new) | `2026-08-27`: travelled 239/365, «Al 27 agosto il sole ha percorso il 65% del suo arco: all'orizzonte di dicembre mancano 126 giorni.»; `2026-01-02`: «il sole è appena sorto», 363 days; `2026-12-30`: «il 99%», «manca 1 giorno»; `2026-12-31`: travelled 1 and the closing sentence; `2028-08-27`: travelled 240/366; `2026-01-30` (8 %): «l'8%»; `2026-10-20` (80 %): «l'80%»; `2026-03-08`: «All'8 marzo»; `2026-05-11`: «All'11 maggio»; `2026-04-01`: «Al 1º aprile»; `variations.yearly` `null`: `change` `null` | round the percent (`Math.round`) instead of rounding it down: 30 December reads 100 with a day left |
| U4 | `__tests__/costumeSolarDusk.test.tsx` (new, `dom`) | the module renders: twelve emblems, each an `svg` child with no `oklch(` in its markup; the piece, given a payload built in the test (the shape of `makeOverview` in `__tests__/overviewSummary.test.ts`), is under a fixed clock (`vi.setSystemTime`), a `section` named «L'arco dell'anno» with the year's change in two `font-mono` spans carrying `text-positive` — the amount with its cents, as the chip —, and the sentence; at zero, «+0,00 €»; with a negative change, `text-destructive`; with `variations.yearly` `null`, no `font-mono` span; the absence's art and the wait's five steps render | return `null` from the piece's component |
| U5 | `__tests__/{chartPaletteDistinctness,mutedForegroundContrast,actionColorContrast,themeContrast,themeCostumeContrast,chartColorsContext}.test.ts` (their loops) | green on `solar-dusk`, both faces: K1–K8 on the costume's ground, eyebrow ink, ornament, accent | raise the light sun of `--costume-ground` to the comp's 30 % (K1, K2: the quiet ink at 4.13:1 on the disc) |
| U6 | `__tests__/colorTheme.test.ts`, `__tests__/aspettoTab.test.tsx` (their loops) | the registry names `solar-dusk` «Tramonto» with a costume; a stored `solar-dusk` still resolves to it; no test names «Solar Dusk» but `__tests__/settingsNarrative.test.ts:1040`, which passes the name as an argument | rename the id |
| U7 | `e2e/themeNeutral.baseline.json`, `e2e/themeNeutral.ts` | the keys `solar-dusk·light` and `solar-dusk·dark` are deleted from every page of both viewports of the baseline (the neutrality suite reads the palette themes from the registry and no longer visits `solar-dusk`); «the baseline holds the palette themes and no other» is green on both viewports | leave one `solar-dusk·dark` key in the file |
| X1 | `e2e/theme.solar-dusk.spec.ts`, `theme.solar-dusk.mobile.spec.ts`, `theme.solar-dusk.tablet.spec.ts` (new) | at 1440, light and dark: the first tile's strip of dusk (a `background-image` with a `linear-gradient`) and 5px radius; a tile eyebrow at 12.5px in Fraunces, the verdict heading in Fraunces; the header band 14px high; an emblem in every link of the sidebar and on «Impostazioni» in the account menu (as many as the navigation shows: the Assistente's link follows its flag), each an `svg` without the `lucide` class; the hero's end mark; a ring's `::before` background not `none`; the ground's `background-image` naming a `radial-gradient`; an icon's computed `stroke-width` `1.75px` (the hand's stroke, in the units of lucide's 24 grid, whatever the icon's box); the piece in its slot, 88px, and `layoutShiftSince` 0 with the module's chunk held; at 390 and on both tablet viewports no piece, no horizontal overflow, the heading in its face | drop `--costume-tile-image` from the scope block |
| X2 | `e2e/theme.costume{,.mobile,.tablet,.analisi,.hof}.spec.ts`, `e2e/shell.boot*.spec.ts` (their loops over the registry; the hand-keyed tables read through `rowOf` — `RADII`, `EMBLEM`, `FRAME_RADIUS`, `HEADLINE_SIZE`, the mobile `FRAME` and `DRAWER_RADIUS`, the tablet's `RAIL`, `TAB` and `FRAME` — gain this costume's row, its values the scope block's, measured on the page in this session) | green with `solar-dusk` among the costumes: the face, the scope, the portalled surfaces, the wait's drawing, the boot without a flash | leave this costume's row out of `RADII` (`rowOf` throws on the loop's turn for it) |

## 7. Guided verification (WORKFLOW.md § 2)

A. `npx tsc --noEmit`, `npm run lint`, Vitest under the three zones, `npx knip`, `npm run build`. Detached:
`npm run perf:build`, `npm run perf:serve`, `npm run perf:budget -- --dist=.next-perf --serve-url=http://localhost:3200`
— no route more than 0.3 KB gz above the starting commit (the estimate; a ceiling that would be crossed follows
doc/guide/velocita.md § Il ratchet e il tetto alzato); the costume's module is a chunk no route loads first; the root CSS grows by this costume's blocks only
(its size before and after goes in the session's notes and in `doc/guide/velocita.md` § Il budget). `npm run mobile:census --
--email=census@example.com` and `npm run mobile:budget`: green (the census runs in the default theme). B. `npx
playwright test e2e/theme e2e/shell.boot e2e/settings e2e/overview`, headless, in the app's Terminal panel. C. **The
comp, side by side**: a throwaway Playwright script on the fixtures opens the Panoramica at 1440 in `solar-dusk`, light and
dark, and `comp/08-tramonto-panoramica.html` beside it; then, card by card, `comp/08-tramonto-tavola.html` against the app — the emblems in the sidebar and
beside each page's name, a chart of every family (the hero curve, a line, a bar, a ring) with its tooltip open, an
empty tile, the loading skeleton, a dialog, a dropdown, the drawer at 390. The piece is checked on the fixtures' account against the hero's year-to-date chip (the same amount, the same percent) and, with the browser's clock set to 31 December and to 2 January, for the sun on the horizon and the two sentences. Each difference from the comp
is either one of § 3's adopted choices or a defect to fix; the list is shown to the owner. D. The impeccable
detector on the Panoramica and on Impostazioni in `solar-dusk`, both faces. E. A print preview of the Panoramica and of the
Consulente's book, an email preview and the PDF export from `solar-dusk`: the default costume. F. **The owner, in production
after the PR to `main`**: picks «Tramonto» in Impostazioni › Aspetto on his desktop — the Panoramica
with its piece (it exists from 1440 up) — and on his phone, where no piece is drawn: a second page and a dialog on each, in both faces. G. Throwaway scripts deleted; processes stopped by PID.

## 8. Putting it into service

No rules, no index, no migration, no environment variable. The stored id `solar-dusk` does not change: an account that picked «Solar Dusk» opens in «Tramonto».

## 9. Documentation

- `doc/guide/temi-costumi.md` (the costumes' guide since the split of `temi.md`, decision 114) gains «Tramonto»: its ground, frame, faces, band, charts' dress, piece, drawings; its blind spots (the day is read when the piece mounts: a tab left open past midnight shows yesterday's sun until the Panoramica is opened again; the percent is rounded down; the year's change is the hero's (against December of the year before, or the first snapshot of the year), so it is missing where the hero's chip is; on 1 January before 01:00 Italian time the server still counts the year in UTC (`calculateYearlyChange` reads `new Date().getFullYear()`, `lib/services/snapshotService.ts:116`), so the piece can print last year's change beside «Al 1º gennaio il sole è appena sorto» — the hero's chip shows the same figure, and the cure is the service's, not the piece's; the gold of the dress is a literal and does not follow the palette); § Files gains `components/costumes/solar-dusk.tsx` and `solar-dusk.piece.ts`; «Suites to run» gains `costumeSolarDusk`, `costumePieceSolarDusk`, `e2e/theme.solar-dusk*`.
- `doc/guide/panoramica.md` — «The costume's piece»: one line for «L'arco dell'anno» and the data it reads.
- DESIGN.md — by hand, before and after shown in the PR: the sentence that names the themes (line 258 @ a17ae44d: the palette themes, then «Egeo and Orbita are costume themes»; The Costume Rule itself names no costume) gains «Tramonto» with its world in one line; in the same sentence the palette themes' count drops by one and their list loses «Solar Dusk»; line 146's comment on the radii gains this theme's.
- README.md — the themes' list: «Solar Dusk» → «Tramonto».
- The old name, wherever the documents write it: «Solar Dusk» → «Tramonto» in DESIGN.md (by hand, before and after shown in the PR), in `doc/guide/temi.md` and in the guides that name the theme; `.impeccable/design.json`'s copies follow DESIGN.md (script-checked, never rewritten whole). At the end `grep -rn "Solar Dusk" DESIGN.md README.md doc/guide .impeccable/design.json` finds the old name only in a sentence that tells the renaming.
- `doc/guide/velocita.md` — § Il budget: one line with the root CSS's gz size before and after this costume's blocks (no ceiling moves: `perf:budget` counts JavaScript only).
- `Draft Release Temp.md` — prepended: one line for the user on the theme as it looks now (its name, its world, its piece on the Panoramica).
- CLAUDE.md — «Latest» replaced; the Themes line.
- `doc/esperienza/README.md` § 6 — the row of 58 to `implemented`.

## 10. Declared out of scope

- Tramonto's drawn interface icons (ESP-59): until then every icon is lucide's in Tramonto's hand.
- The seasonal layers (ESP-68, ESP-69), «Cambia tema ogni mese» (ESP-70) and the README's screenshots (ESP-71): their own specs.
- A gold cap on bars.
- A sun that moves during the day, or a sky that follows the hour: the arc is the year's.

## 11. The prompt that implements it

```
Ciao, in questa sessione vorrei implementare la spec doc/esperienza/ESP-58-temi-tramonto.md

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
  (doc/esperienza/comp/08-tramonto-panoramica.html e 08-tramonto-tavola.html) e i file del dossier
  doc/esperienza/costumi/solar-dusk.*.txt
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
`costumi/solar-dusk.css.txt` (§ 4.3) con U1 e U5; il modulo copiato da `costumi/solar-dusk.tsx.txt`
e il selettore da `costumi/solar-dusk.piece.ts.txt` (§ 4.4, § 4.5) con U2, U3 e U4; ciò che altro si
muove (§ 4.6) con gli altri test U del § 6; poi X1 e X2, la misura del § 7.A, il confronto col comp
del § 7.C, i documenti del § 9 (DESIGN.md a mano, prima/dopo) e la riga 58 di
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
