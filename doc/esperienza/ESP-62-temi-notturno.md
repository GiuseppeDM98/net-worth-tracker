# ESP-62 — Temi: Notturno, the costume whole

> Series `doc/esperienza/` (index: [README.md](README.md)). Depends on ESP-39, ESP-40, ESP-41 and ESP-42 (the
> contract: sixty-three scope properties, a lazy module per costume, the piece's slot, the two drawings, the hand of
> the icons) and on ESP-50 (the neutrality suite's test «the baseline holds the palette themes and no other», which U7 reads). Written on 2026-12-05; every `file:line` is cited @ a17ae44d. Decision **103**: the comp is
> approved whole — [comp/10-notturno-panoramica.html](comp/10-notturno-panoramica.html) and [comp/10-notturno-tavola.html](comp/10-notturno-tavola.html), dark first, then «Di giorno» (light). The code of § 4 is in three files of
> this dossier, generated from the comp's own data and checked against it: [costumi/midnight-bloom.css.txt](costumi/midnight-bloom.css.txt),
> [costumi/midnight-bloom.tsx.txt](costumi/midnight-bloom.tsx.txt), [costumi/midnight-bloom.piece.ts.txt](costumi/midnight-bloom.piece.ts.txt). Its drawn
> interface icons are ESP-63.

## 1. The problem today (evidence on the code)

- **`midnight-bloom` is a palette theme: colours and a radius.** `COLOR_THEME_META` says `costume: null` and names it «Midnight Bloom» (`lib/constants/colorTheme.ts:50`); its two blocks in `app/globals.css` (662–747) hold the tokens and nothing else. Decision 79 makes it a whole costume, decision 90 gives it an Italian name and keeps its colours.
- **Its palette was never measured as a costume's.** The costume gates (`__tests__/themeCostumeContrast.test.ts`: the signs at 4.5:1 on the card, the page and the pill; the ON track at 3:1; the navigation's glyph at 3:1 on the active row) run over `COSTUME_THEMES` only, and nine of today's `midnight-bloom` tokens fail them. Decision 111 takes the smallest re-pitch that turns them green (§ 4.2).
- **Nothing of the comp exists**: no face for its headings, no ground, no frame, no band, no emblem, no piece, no drawing beside an absence or in a wait; its charts are Default's in other colours.

## 2. Goal and acceptance criteria

1. `midnight-bloom` wears the comp's costume in both faces, inside the dashboard and its dialogs: two glows on the dark ground and one in the corner of every tile and dialog, a petal's corners, Instrument Serif on headings and its italic on labels, a medium round stroke on every icon, the charts on a dotted grid with a halo round the lines and a full moon on the last point. Proof: X1, § 7.C.
2. Its two scope blocks declare the sixty-three properties and every gate that measures a theme is green on it.
   Proof: U1, U5.
3. On the Panoramica at ≥ 1440 it draws its piece, «La luna del mese»: a moon lit for the share of the month's income that was kept — full when everything stays, new when nothing does — with the share, the two amounts and the rule in one sentence. Below `desktop:` nothing of
   it exists. Proof: U3, U4, X1.
4. An absence carries its drawing beside the words and a wait its five steps: a flower still closed under the crescent; five moons that fill one phase after another. Proof: U2, U4.
5. The emails, the PDF, a print, the landing and the access pages do not change — but for § 4.2's re-pitched tokens,
   which are the palette's and read wherever the theme is. Proof: § 7.E.
6. No route's first load grows by more than 0.3 KB gz; the costume's faces are fetched only when a heading or an
   eyebrow paints with them. Proof: § 7.A.
7. The theme is called «Notturno»; its stored id stays `midnight-bloom`, so nobody loses the theme they picked. Proof: U6.

## 3. Decisions

**Owner's.** 103 (the comp, whole); 79 and 90 (a palette theme becomes a costume, with an Italian name and its id); 111 (the smallest re-pitch of the palette the costume gates ask); 83 and 88 (the charts in the costume, the drawings beside
the words); the Costume Rule's five limits, kept; **141** (2026-12-06): `--chart-3` moves to a hue of 56.3° in both faces — an exception to decision 111's «no chart slot moves», so that COMPRA stands 30° from the red; the comp keeps today's slot, a declared difference.

**Adopted, reversible.**
- `--costume-ornament` is the emblems' first tone — the lilac in dark, the theme's violet in light — and `--costume-accent` the second, the moonlight: a pale yellow in dark, an ochre in light. The violet of the glows (`oklch(0.5676 0.2021 283.0838)`, the primary of today) is a literal of the dress: the gate reads the ground's literals.
- The glow in a tile's corner is at 24 % in dark (the comp: 30 %): the strongest at which the quiet ink and the two sign tones still read 4.5:1 at the corner itself.
- The light face — the comp shows a tile only — has the violet glow alone on its ground, at 14 %, no glow on the primary button, and a tooltip with a soft shadow instead of a halo.
- The halo is on the recharts lines (`--costume-chart-line-filter`, a `drop-shadow` of the ornament); the hero curve, which is not one, has none (the comp blurs it).
- The tooltip is the card's colour (the comp's is a step lighter).
- The sidebar keeps the palette's opaque `--sidebar` (the comp lets the ground show through it at 30 %).
- The ring carries an orbit with a full moon in the free band (the comp sets a crescent in the middle of its ring: here the middle is the figure's).
- Bars keep their corners (the comp rounds their heads): the dress of a bar is its outline.
- The unlit part of the moon is the border's colour, and its seas the page's colour at 20 % over the light (the comp's two literals): a drawing has no literal.
- The piece counts the whole month as recorded — the cashflow tile's income and spending — and shows a new moon whenever nothing was kept, with the words that say why.
- `--costume-page-generated-fill` is `var(--card)`: the one fill the AI accent is measured on in a costume (K7).
- The ring's ornament sits at 69 % of the ring's radius: the comp draws it inside its own, smaller ring; here the free band is 61–77 % (the figure inside, the arcs outside).
- The comp's values are taken as written (sizes in px, colours in oklch); where a colour of the dress equals a token of the theme it is written as that token, so the other face follows without a second declaration — except `--costume-ornament` and `--costume-eyebrow-color`, written as oklch literals in each face: the contrast gates (`__tests__/themeCostumeContrast.test.ts`) read them as such.
- The light eyebrow ink is `oklch(0.513 0.2021 283.0838)`, not the comp's violet `oklch(0.5676 0.2021 283.0838)`: on `--muted` the comp's reads about 3.6:1 and K1 asks 4.5:1; 0.513 is the lightest that passes (about 4.6:1).
- Buttons and the sidebar's rows take the comp's petal through `--costume-control-button-radius`; a tooltip keeps the site's corners (the comp gives it the petal: the contract gives a tooltip no radius).
- The grid's dots are square 1px dashes (the comp rounds them): a chart's grid has no cap property.
- The moon is hidden from a screen reader (the comp names it as an image): the headline and the sentence beside it already say its share.
- A failed read of the month's expenses (`expenseStats` is `null`: the server caught it, and the Panoramica hides its cashflow tiles) is a covered moon — «Luna coperta», «Le entrate e le spese del mese non sono state lette: la luna torna quando si leggono.» —, never a new moon (DESIGN.md → The Absence-Has-Three-Names Rule).

**Overturned.** Nothing.

## 4. Solution

### 4.1 The registry and the faces

`COLOR_THEME_META['midnight-bloom']` becomes

```ts
  'midnight-bloom': { name: 'Notturno', description: 'Giardino di notte e luna', costume: { piece: { height: 92 }, emptyArt: true, waitArt: true } },
```

`contexts/ColorThemeContext.tsx` — the parts' loaders gain `'midnight-bloom': () => import('@/components/costumes/midnight-bloom'),`. `app/layout.tsx`: the import from `next/font/google` gains `Instrument_Serif`, and

```ts
// The Notturno costume's face, a condensed display serif — roman on headings, italic on labels: named only by `--costume-heading-font` (doc/guide/temi.md § Il costume).
const instrumentSerif = Instrument_Serif({ weight: '400', style: ['normal', 'italic'], subsets: ['latin'], variable: '--font-instrument-serif', preload: false });
```

with `instrumentSerif.variable` added to the `<html>` class list beside the other faces. Instrument Serif: OFL, Rodrigo Fuenzalida; served by `next/font` from the app's own origin, no new dependency.

### 4.2 The palette

The two blocks of `app/globals.css` (662–747) keep every token and every chart slot but these (decision 111, which amends decision 90's «the colours do not change»: the smallest re-pitch the costume gates ask, a sign's lightness first):

| Face | Token | Today | Becomes | Why |
| --- | --- | --- | --- | --- |
| light | `--positive` | — (Default's `oklch(0.482 0.194 149.214)`, inherited) | `oklch(0.477 0.134 149.214)` | 4.5:1 on the card, the page and the pill; a new line in the block |
| light | `--destructive` | `oklch(0.5880 0.2078 25.3313)` | `oklch(0.518 0.2078 25.3313)` | 4.5:1 on the card, the page and the pill |
| light | `--chart-3` | `oklch(0.5840 0.1700 27.9000)` | `oklch(0.584 0.14 56.3)` | COMPRA 30° of hue from the red (decision 141: today's slot sits 2° from it) |
| light | `--sidebar-accent` | `oklch(0.8214 0.0720 249.3482)` | `oklch(0.92 0.03 285)` | the active row as the comp draws it: a quiet tint the nav's glyph reads on (K8) |
| dark | `--primary` | `oklch(0.5676 0.2021 283.0838)` | `oklch(0.608 0.2021 283.0838)` | the ON track at 3:1 on the card (K5) |
| dark | `--positive` | — (Default's `oklch(0.740 0.156 148.655)`, inherited) | `oklch(0.745 0.156 148.655)` | 4.5:1 on the card, the page and the pill; a new line in the block |
| dark | `--destructive` | `oklch(0.7521 0.2078 25.3313)` | `oklch(0.777 0.1278 25.3313)` | 4.5:1 on the card, the page and the pill |
| dark | `--chart-3` | `oklch(0.6400 0.1980 26.8000)` | `oklch(0.7 0.148 56.3)` | COMPRA 30° of hue from the red (decision 141) |
| dark | `--sidebar-accent` | `oklch(0.3390 0.1793 301.6848)` | `oklch(0.3867 0.025 270)` | the active row as the comp draws it: a quiet tint the nav's glyph reads on (K8) |

A row whose «Today» is a dash is a new line in the block: the theme inherited the token from Default, and a theme that declares it in one face declares it in the other (its light block is read in dark too, above Default's dark one). Measured on 2026-12-05 with these values written into the file, and the file restored: the six suites that measure a theme green, midnight-bloom among the costumes (`themeCostumeContrast`, `chartPaletteDistinctness`, `mutedForegroundContrast`, `actionColorContrast`, `themeContrast`, `chartColorsContext` — 729 tests). The costume's own tones live in the scope only (`--costume-ornament`, `--costume-eyebrow-color`, `--costume-accent`).

### 4.3 The scope blocks — [costumi/midnight-bloom.css.txt](costumi/midnight-bloom.css.txt)

The file's two blocks go right after the theme's two palette blocks, under the comment they open with. What the sixty-three values draw:

| Part | The dress |
| --- | --- |
| Ground | in dark two glows over `--background`: the violet at 34 % from the top right, fading over 460px, and a pink at 13 % from the bottom left, over 420px; in light the violet alone, at 14 % |
| Tile, dialog | a petal's corners — 18px top-left and bottom-right, 6px the other two; the theme's 1px border; a violet glow in the top-left corner, 190 × 120px, at 24 % in dark and 14 % in light |
| Headings | Instrument Serif 400, −0.005em, 46px at ≥ 1440; wordmark 26px |
| Eyebrows | Instrument Serif italic 400, +0.005em, 18px, no capitals — the lilac in dark, a deep violet in light; the page label 20px, the shell's group labels 16px |
| Band | 16px: two lines of the ornament that fade towards the edges, a crescent in the accent between them |
| Controls | `--radius` 6px inside the scope; buttons and the sidebar's rows the petal, 18px 6px 18px 6px (`--costume-control-button-radius`); pills and chips keep the site's radii; in dark a primary button glows (20px of the primary at 55 %) |
| Charts | grid: dots every 6px (square 1px dashes), the ornament at 20 %; lines round-capped, round-joined, with a 3px halo of the ornament; the hero curve 2.1 wide over an area that fades from 42 % to nothing; bars without a stroke |
| Ring | an orbit at 69 % of the radius, the accent at 45 %, with a full moon of 5px on it at twelve o'clock |
| Tooltip | the card inside a 1px line of the primary and a glow of it — 24px at 50 % in dark, a soft shadow at 22 % in light |
| Icons' hand | stroke 1.6, round caps, round joins |

The light block holds all sixty-three; the dark block only what differs (the list's rule, `lib/constants/themeCostume.ts`).

### 4.4 The module — [costumi/midnight-bloom.tsx.txt](costumi/midnight-bloom.tsx.txt) → `components/costumes/midnight-bloom.tsx`

Copied as it is. It holds: the twelve page emblems (the crescent with its star on the Panoramica and as the fallback, then house with a lit window, tide, owl, climbing jasmine, the moon's phases, a flower that opens in the dark, six-petalled flower, paper lantern, nest, firefly, the garden's key — the second tone is the moonlight); the hero curve's parts (a base line in the ornament under the curve, and a full moon with its halo on the last point); the
drawing beside an absence (a flower still closed on its stem, and the crescent above it in the accent); the wait's five steps (five moons that fill one phase after another, from a crescent to the full disc); the piece's component. Every paint
is a token of `COSTUME_PAINT`, `chartPaint` or `paintAt`: no literal colour.

### 4.5 The piece — «La luna del mese»

What it reads: `overview.expenseStats.currentMonth` — `income` and `expenses`, both positive, the whole month as it is recorded (the rows dated in the days still to come are in it, as on the Panoramica's cashflow tile) — and `overview.freshness.computedAt` for the month's name (the Italian month the figures were computed in). What it draws: a moon of 84px with a soft halo; its lit part — in the accent, waxing from the right, with three seas — is the share of the month's income that was kept; the rest of the disc is the border's colour. Beside it the label «La luna di agosto», a headline and one sentence, the amounts in Geist Mono — whole euros, as the cashflow tile prints them (`formatCurrency(amount, 'EUR', 0)`) — and the share to one decimal (`formatPercentageIt`).

| Case | The moon | The words |
| --- | --- | --- |
| income above spending | lit for (income − spending) / income | «Illuminata al 40,3%» (the share in the positive tone) · «È la parte delle entrate che il mese ha messo da parte: 1200 € su 2980 €. Luna piena quando resta tutto, luna nuova quando non resta niente.» |
| nothing spent | full | «Illuminata al 100,0%» · the same sentence, «2980 € su 2980 €» |
| spending at or above income | new: the disc and its rim | «Luna nuova» · «Il mese non ha messo da parte niente: 3250 € di uscite su 2980 € di entrate. Luna piena quando resta tutto, luna nuova quando non resta niente.» |
| spending and no income | new | «Luna nuova» · «Nessuna entrata registrata nel mese, e 1780 € di uscite: la luna si accende con la parte delle entrate che resta.» |
| nothing recorded in the month (`currentMonth`: income and spending both 0) | new | «Luna nuova» · «Ancora nessun movimento nel mese: la luna si accende con la parte delle entrate che resta.» |
| the month's expenses could not be read (`expenseStats` is `null`: a failed read, never an empty month) | the disc and its rim | «Luna coperta» · «Le entrate e le spese del mese non sono state lette: la luna torna quando si leggono.» |

**The lit part.** One path: the right limb of the disc, then the terminator — an elliptical arc whose horizontal radius is `R × |1 − 2f|`, bulging left past the half and right before it. At 0 the path has no area, at 1 it is the disc. The seas are three circles clipped to that path (`clipPath`, its id from `useId`, as the hero curve's gradient): on a thin crescent they show only where the light is.

The drawing is hidden from a screen reader: the headline and the sentence say what it shows. The slot: 20 + 6 + 20 + 3 + 40 = 89 of text beside the moon's 84, in 92.

The pure selector is [costumi/midnight-bloom.piece.ts.txt](costumi/midnight-bloom.piece.ts.txt) → `components/costumes/midnight-bloom.piece.ts`; the
component (in the module) only draws its model. The slot is 92px high (`COLOR_THEME_META`, and the scope's `--costume-piece-height`: `__tests__/costumeParts.test.ts` holds them equal).

### 4.6 What else moves

- **The name.** «Midnight Bloom» → «Notturno» in the registry only: Aspetto's swatch and the settings' sentence (`describeColorTheme`) read it from there. `__tests__/settingsNarrative.test.ts:1040` passes a name of its own and does not change.
- **The neutrality baseline.** `e2e/themeNeutral.baseline.json` loses the keys `midnight-bloom·light` and `midnight-bloom·dark` under every page of both viewports: the suite measures palette themes, and `midnight-bloom` is no longer one. A key left behind turns red «the baseline holds the palette themes and no other», a test of `describeThemeNeutrality` (`e2e/themeNeutral.ts`) since Velluto's session.
- **The words that list the palette themes.** DESIGN.md:258 and README.md:138 name «Midnight Bloom» among the palette themes: it moves to the costumes, by hand (§ 9).

## 5. Constraints and traps

- **The labels of this series never enter the code** (index rule 2).
- **A four-digit amount has no thousands dot**: `Intl`'s it-IT groups from five digits («1780 €», «25.720 €»). The comp writes «1.780 €»; the app's formatters, which the piece calls, do not.
- **No literal colour under `components/costumes/`** (the scan of `__tests__/costumeParts.test.ts`): a tone the costume needs and no token gives is `--costume-accent`, declared in the scope blocks.
- **Every figure stays Geist Mono**, a digit inside a heading included (`.costume-figure`, `components/ui/heading-text.tsx`); a piece prints its figures in `font-mono`, outside any heading.
- **The faces are `preload: false`** and named only by the scope's properties: a `className` that names one elsewhere fetches it for every theme.
- **The print reset wins**: on paper the costume is the default one; nothing here adds a rule outside the gated section.
- **§ 4.2's tokens are the palette's, not the costume's**: they are edited in the theme's two palette blocks and nowhere else; no other token of those blocks is touched, and no value is «improved» beyond the table (decision 111 is the smallest re-pitch).
- **The module never names `COSTUME_PAINT.primary`**: this theme's dark `--primary` reads under 3:1 on the sidebar's active row, and K8 measures `--primary` there only for a module that paints with it (`__tests__/themeCostumeContrast.test.ts`). The drawings' first tone is the ornament.
- **The module never draws in the primary**: decision 111 leaves the dark `--primary` under 3:1 on the active row of the sidebar, so the emblems' tones are the ornament and the accent only.
- **The glows of the ground are measured** (K1, K2): each is a `radial-gradient` whose first `px` is its reach (460, 420), composited at its strength over `--background`. Do not write a `px` before it in the layer.
- **The glow of a tile is not measured by a gate**: 24 % and 14 % are this spec's — the quiet ink reads 4.55:1 on the dark corner, 5.2:1 on the light one. Do not raise them.
- **A filter on a line is a function** (`drop-shadow(…)`), never `url(#…)`; it is on `.recharts-line-curve` and `.recharts-area-curve` only — never on a bar, an area's fill or a whole chart.
- **The clip's id comes from `useId`** and is referenced as `'url(#' + id + ')'`: a fixed id would be shared by two pieces in one document.
- **The 18px italic label is 8px taller than Default's eyebrows** and the heading is 46px: a tile's header grows; the costume suites' no-overflow guards run at 390 and on both tablet viewports.
- **The month's name comes from the payload's `computedAt`**, through `getItalyMonth`: the selector is pure and never reads the clock.

## 6. Tests per level (each with the mutation that proves it)

| # | File | Asserts | Mutation that must turn it red |
| --- | --- | --- | --- |
| U1 | `__tests__/themeCostume.test.ts` (its loop over `COSTUME_THEMES`) | `midnight-bloom`'s light scope block (`[data-theme="midnight-bloom"] [data-costume-scope]`) declares every one of the sixty-three properties | delete `--costume-icon-join` from the block |
| U2 | `__tests__/costumeParts.test.ts` (its loops) | the module's `piece`, `empty`, `wait` agree with the registry; the wait has five steps within `WAIT_ART_BOX`; no file of `components/costumes/` holds a literal colour | set `waitArt: false` in the registry |
| U3 | `__tests__/costumePieceMidnightBloom.test.ts` (new) | income 2980 and spending 1780 in a payload computed on `2026-08-27T10:00:00Z`: «agosto», `saved`, lit 1200/2980, saved 1200; spending 0: lit 1; spending 3250: `spent`, lit 0, saved 0; spending equal to income: `spent`; income 0 and spending 1780: `noIncome`; both 0: `blank`; `expenseStats` `null`: `unread`, lit 0; a payload computed on `2026-08-31T22:30:00Z`: «settembre» | light the moon for spending over income (`spending / income`) |
| U4 | `__tests__/costumeMidnightBloom.test.tsx` (new, `dom`) | the module renders: twelve emblems, each an `svg` child with no `oklch(` in its markup; the piece, given a payload built in the test (the shape of `makeOverview` in `__tests__/overviewSummary.test.ts`), is a `section` named «La luna del mese» with «La luna di agosto», «Illuminata al» and the share in `font-mono` with `text-positive`, the two amounts in `font-mono`; `spent`: «Luna nuova» and no `text-positive`; `unread`: «Luna coperta», «… non sono state lette» and no amount; the lit path's `d` at a share of one half ends its terminator with a radius of `0.0`; the absence's art and the wait's five steps render | return `null` from the piece's component |
| U5 | `__tests__/{chartPaletteDistinctness,mutedForegroundContrast,actionColorContrast,themeContrast,themeCostumeContrast,chartColorsContext}.test.ts` (their loops) | green on `midnight-bloom`, both faces: K1–K8 on the costume's ground, eyebrow ink, ornament, accent | raise the dark ground's first glow to 60 % (K2: the quiet ink under 4.5:1 on it) |
| U6 | `__tests__/colorTheme.test.ts`, `__tests__/aspettoTab.test.tsx` (their loops) | the registry names `midnight-bloom` «Notturno» with a costume; a stored `midnight-bloom` still resolves to it; no test names «Midnight Bloom» | rename the id |
| U7 | `e2e/themeNeutral.baseline.json`, `e2e/themeNeutral.ts` | the keys `midnight-bloom·light` and `midnight-bloom·dark` are deleted from every page of both viewports of the baseline (the neutrality suite reads the palette themes from the registry and no longer visits `midnight-bloom`); «the baseline holds the palette themes and no other» is green on both viewports | leave one `midnight-bloom·dark` key in the file |
| X1 | `e2e/theme.midnight-bloom.spec.ts`, `theme.midnight-bloom.mobile.spec.ts`, `theme.midnight-bloom.tablet.spec.ts` (new) | at 1440, light and dark: the first tile's `border-radius` of four values (18px 6px 18px 6px) and its corner glow (a `background-image` with a `radial-gradient`); a tile eyebrow at 18px in Instrument Serif italic, the verdict heading in Instrument Serif; the header band 16px high; an emblem in every link of the sidebar and on «Impostazioni» in the account menu (as many as the navigation shows: the Assistente's link follows its flag), each an `svg` without the `lucide` class; the page's primary button and a sidebar row with the petal's four radii; a recharts line with a `filter` that is not `none`; the hero's end mark; a ring's `::before` background not `none`; an icon's computed `stroke-width` `1.6px` (the hand's stroke, in the units of lucide's 24 grid, whatever the icon's box); the piece in its slot, 92px, and `layoutShiftSince` 0 with the module's chunk held; at 390 and on both tablet viewports no piece, no horizontal overflow, the heading in its face | set `--costume-tile-radius` to `var(--radius-2xl)` |
| X2 | `e2e/theme.costume{,.mobile,.tablet,.analisi,.hof}.spec.ts`, `e2e/shell.boot*.spec.ts` (their loops over the registry; the hand-keyed tables read through `rowOf` — `RADII`, `EMBLEM`, `FRAME_RADIUS`, `HEADLINE_SIZE`, the mobile `FRAME` and `DRAWER_RADIUS`, the tablet's `RAIL`, `TAB` and `FRAME` — gain this costume's row, its values the scope block's, measured on the page in this session) | green with `midnight-bloom` among the costumes: the face, the scope, the portalled surfaces, the wait's drawing, the boot without a flash | leave this costume's row out of `RADII` (`rowOf` throws on the loop's turn for it) |

## 7. Guided verification (WORKFLOW.md § 2)

A. `npx tsc --noEmit`, `npm run lint`, Vitest under the three zones, `npx knip`, `npm run build`. Detached:
`npm run perf:build`, `npm run perf:serve`, `npm run perf:budget -- --dist=.next-perf --serve-url=http://localhost:3200`
— no route more than 0.3 KB gz above the starting commit (the estimate; a ceiling that would be crossed follows
doc/guide/velocita.md § Il ratchet e il tetto alzato); the costume's module is a chunk no route loads first; the root CSS grows by this costume's blocks only
(its size before and after goes in the session's notes and in `doc/guide/velocita.md` § Il budget). `npm run mobile:census --
--email=census@example.com` and `npm run mobile:budget`: green (the census runs in the default theme). B. `npx
playwright test e2e/theme e2e/shell.boot e2e/settings e2e/overview`, headless, in the app's Terminal panel. C. **The
comp, side by side**: a throwaway Playwright script on the fixtures opens the Panoramica at 1440 in `midnight-bloom`, light and
dark, and `comp/10-notturno-panoramica.html` beside it; then, card by card, `comp/10-notturno-tavola.html` against the app — the emblems in the sidebar and
beside each page's name, a chart of every family (the hero curve, a line, a bar, a ring) with its tooltip open, an
empty tile, the loading skeleton, a dialog, a dropdown, the drawer at 390. The piece is checked on the fixtures' account against the Panoramica's cashflow tile (the same income and spending), with a spending planted above the income (a new moon and its sentence) and on an account with no row in the month. The halo of the lines is checked on Rendimenti in dark with the browser's paint flashing on: moving the pointer over a chart repaints the tooltip and the active dot, not the lines. Each difference from the comp
is either one of § 3's adopted choices or a defect to fix; the list is shown to the owner. D. The impeccable
detector on the Panoramica and on Impostazioni in `midnight-bloom`, both faces. E. A print preview of the Panoramica and of the
Consulente's book, an email preview and the PDF export from `midnight-bloom`: the default costume. F. **The owner, in production
after the PR to `main`**: picks «Notturno» in Impostazioni › Aspetto on his desktop — the Panoramica
with its piece (it exists from 1440 up) — and on his phone, where no piece is drawn: a second page and a dialog on each, in both faces. G. Throwaway scripts deleted; processes stopped by PID.

## 8. Putting it into service

No rules, no index, no migration, no environment variable. The stored id `midnight-bloom` does not change: an account that picked «Midnight Bloom» opens in «Notturno».

## 9. Documentation

- `doc/guide/temi-costumi.md` (the costumes' guide since the split of `temi.md`, decision 114) gains «Notturno»: its ground, frame, faces, band, charts' dress, piece, drawings; its blind spots (the moon counts the whole month as recorded, the rows dated ahead included, so its share is not the verdict's «so far»; a month that kept nothing and a month with no income both show a new moon, told apart by the words; a failed read of the month's expenses is a covered moon, where the Panoramica hides its cashflow tiles; COMPRA's orange (`--chart-3`) is not the comp's red-orange; the hero curve has no halo; the month is the payload's); § Files gains `components/costumes/midnight-bloom.tsx` and `midnight-bloom.piece.ts`; «Suites to run» gains `costumeMidnightBloom`, `costumePieceMidnightBloom`, `e2e/theme.midnight-bloom*`.
- `doc/guide/panoramica.md` — «The costume's piece»: one line for «La luna del mese» and the data it reads.
- DESIGN.md — by hand, before and after shown in the PR: the sentence that names the themes (line 258 @ a17ae44d: the palette themes, then «Egeo and Orbita are costume themes»; The Costume Rule itself names no costume) gains «Notturno» with its world in one line; in the same sentence the palette themes' count drops by one and their list loses «Midnight Bloom»; line 146's comment on the radii gains this theme's.
- README.md — the themes' list: «Midnight Bloom» → «Notturno».
- The old name, wherever the documents write it: «Midnight Bloom» → «Notturno» in DESIGN.md (by hand, before and after shown in the PR), in `doc/guide/temi.md` and in the guides that name the theme; `.impeccable/design.json`'s copies follow DESIGN.md (script-checked, never rewritten whole). At the end `grep -rn "Midnight Bloom" DESIGN.md README.md doc/guide .impeccable/design.json` finds the old name only in a sentence that tells the renaming.
- `doc/guide/velocita.md` — § Il budget: one line with the root CSS's gz size before and after this costume's blocks (no ceiling moves: `perf:budget` counts JavaScript only).
- `Draft Release Temp.md` — prepended: one line for the user on the theme as it looks now (its name, its world, its piece on the Panoramica).
- CLAUDE.md — «Latest» replaced; the Themes line.
- `doc/esperienza/README.md` § 6 — the row of 62 to `implemented`.

## 10. Declared out of scope

- Notturno's drawn interface icons (ESP-63): until then every icon is lucide's in Notturno's hand.
- The seasonal layers (ESP-68, ESP-69), «Cambia tema ogni mese» (ESP-70) and the README's screenshots (ESP-71): their own specs.
- A halo on the hero curve.
- The real moon's phase of the day: the moon is the month's saving.
- Rounded heads on bars.

## 11. The prompt that implements it

```
Ciao, in questa sessione vorrei implementare la spec doc/esperienza/ESP-62-temi-notturno.md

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
  (doc/esperienza/comp/10-notturno-panoramica.html e 10-notturno-tavola.html) e i file del dossier
  doc/esperienza/costumi/midnight-bloom.*.txt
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
palette (§ 4.2): i SOLI token elencati lì, nei due blocchi che il tema ha già (decisione 111), `--chart-3` compreso
(decisione 141) — nessun altro token e nessun altro slot dei grafici; i blocchi di scope copiati da
`costumi/midnight-bloom.css.txt` (§ 4.3) con U1 e U5; il modulo copiato da
`costumi/midnight-bloom.tsx.txt` e il selettore da `costumi/midnight-bloom.piece.ts.txt` (§ 4.4, §
4.5) con U2, U3 e U4; ciò che altro si muove (§ 4.6) con gli altri test U del § 6; poi X1 e X2, la
misura del § 7.A, il confronto col comp del § 7.C, i documenti del § 9 (DESIGN.md a mano,
prima/dopo) e la riga 62 di doc/esperienza/README.md § 6 a `implemented`. OGNI test del § 6 va visto
rosso con la sua mutazione prima di tenerlo; l'intera suite gira sotto TZ=Europe/Rome, nel fuso
della macchina e sotto TZ=UTC. Il codice è già scritto nei file del dossier: copialo, non
riscriverlo; un valore che ti sembra sbagliato me lo dici, non lo ritocchi.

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

Oltre ad automatizzare le fasi A–E del collaudo, automatizza anche la F, il giro guidato di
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
