# ESP-66 — Temi: Déco, the costume whole

> Series `doc/esperienza/` (index: [README.md](README.md)). Depends on ESP-39, ESP-40, ESP-41 and ESP-42 (the
> contract: sixty-three scope properties, a lazy module per costume, the piece's slot, the two drawings, the hand of
> the icons). Written on 2026-12-05; every `file:line` is cited @ a17ae44d. Decision **99**: the comp is
> approved whole — [comp/06-deco-panoramica.html](comp/06-deco-panoramica.html) and [comp/06-deco-tavola.html](comp/06-deco-tavola.html), dark first, then «Di giorno» (light). The code of § 4 is in three files of
> this dossier, generated from the comp's own data and checked against it: [costumi/deco.css.txt](costumi/deco.css.txt),
> [costumi/deco.tsx.txt](costumi/deco.tsx.txt), [costumi/deco.piece.ts.txt](costumi/deco.piece.ts.txt). Its drawn
> interface icons are ESP-67.

## 1. The problem today (evidence on the code)

- **There is no theme `deco`.** `COLOR_THEMES` holds eight ids (`lib/constants/colorTheme.ts:17-26`) and `app/globals.css` no block for it. Decisions 76 and 89 add «Déco»; decision 99 approves its comp whole.
- **Its colours are new too**: a theme's palette is forty tokens in light (`--radius` included) and thirty-nine in dark, the nine chart slots included, and every one is held by a gate (contrast, distance between the chart colours: `doc/guide/temi.md` § Adding a theme).

## 2. Goal and acceptance criteria

1. `deco` wears the comp's costume in both faces, inside the dashboard and its dialogs: a sunburst on the ground, a stepped frame inside every tile and dialog, square corners everywhere, Poiret One on headings and Josefin Sans on labels, a thin square-cut stroke on every icon, the charts on a brass grid with a pinstriped area and a star on the last point. Proof: X1, § 7.C.
2. Its two scope blocks declare the sixty-three properties and every gate that measures a theme is green on it.
   Proof: U1, U5.
3. On the Panoramica at ≥ 1440 it draws its piece, «Il nastro del mese»: the month on a ticker tape — up to three asset classes the market moved, each with its arrow and its signed euros, then what was paid into the pension fund and what the month saved or overspent. Below `desktop:` nothing of
   it exists. Proof: U3, U4, X1.
4. An absence carries its drawing beside the words and a wait its five steps: the tape machine under its glass bell, the tape still blank; a half sunburst whose rays light two at a time. Proof: U2, U4.
5. The emails, the PDF, a print, the landing and the access pages do not change. Proof: § 7.E.
6. No route's first load grows by more than 0.3 KB gz; the costume's faces are fetched only when a heading or an
   eyebrow paints with them. Proof: § 7.A.
7. «Déco» is a theme anyone can pick in Impostazioni › Aspetto, on every account type. Proof: U6, X2.

## 3. Decisions

**Owner's.** 99 (the comp, whole); 83 and 88 (the charts in the costume, the drawings beside
the words); 136 (a piece prints the month's totals in whole euros when its comp does: the tape's figures are to the euro); the Costume Rule's five limits, kept.

**Adopted, reversible.**
- The tape prints in one ink (the comp tints its arrows green and red): the theme's `--positive` and `--destructive` are pitched for the page and the card, and on the tape's ivory the night's green reads 1.5:1. The arrow's shape and the figure's sign say the direction.
- The tape is `--foreground` printed in `--background` in both faces: ivory and black at night, as the comp draws it, and black printed in ivory by day (the comp shows the day on a tile only).
- The tape's second flow is «Fondo pensione» (the comp: «Versamenti»): the name the emails and the Panoramica's split give to `monthFlows.pensionPaidIn`, and the only money paid in the payload carries beside the cashflow.
- The month of the piece is the one the payload was computed in (`freshness.computedAt`, Italian clock), not the browser's.
- The area keeps a flat 8 % under the hero's pinstripes (the comp: pinstripes alone): the scope's two opacities dress every area of the app, and a stacked chart needs its fills. The pinstripes take the curve's own colour at 34 %.
- The wait has ten rays (the comp: seven): five steps light two rays each, from left to right.
- The ground's rays and the tile's frame follow `--costume-ornament` in both faces — 5 % on the ground, 45 % and 70 % on the frame: no literal but the two drawings of the band and the ring, which a `url()` cannot hand a variable.
- A bar keeps its square head (the comp steps it): the charts' dress has a stroke for a bar and no cap.
- `--costume-page-generated-fill` is `var(--card)`: the one fill the AI accent is measured on in a costume (K7).
- The ring's ornament sits at 63 % to 75 % of the ring's radius: the comp draws it inside its own, smaller ring; here the free band is 61–77 % (the figure inside, the arcs outside).
- The comp's values are taken as written (sizes in px, colours in oklch); where a colour of the dress equals a token of the theme it is written as that token, so the other face follows without a second declaration — except `--costume-ornament` and `--costume-eyebrow-color`, written as oklch literals in each face: the contrast gates (`__tests__/themeCostumeContrast.test.ts`) read them as such.
- The tooltip sits on the card (the comp: a fill a step lighter, `oklch(0.25 0.015 75)` at night), so its 3px margin is the card's own and the hairline alone draws the second frame; its month is the chart's text in Geist (the comp: Poiret One at 13px in brass — the hairline face is kept to headings and titles).
- A dialog's title wears Poiret One at its own 20px (an alert's 18px): the scope's rule for every costume (`.costume-title`); the comp shows no dialog, and § 7.C reads the title on «Nuova Spesa» in both faces.
- Dark slot 6 moves in chroma too (`oklch(0.80 0.015 240)` in the comp, `oklch(0.85 0.02 240)` here): the pair the gates were measured green on (§ 4.2).
- A month whose income and spending were not read (`expenseStats` `null`: the read failed) prints no cashflow item; with nothing else to print the tape says so — «Il nastro di agosto non si stampa: le entrate e le spese del mese non sono state lette.» —, never «ancora bianco».
- The tape's movers and pension item span what the payload spans — since the previous month's snapshot, as the hero's «Mercato:» line — and its cashflow the calendar month: a blind spot of the guide (§ 9), not a second computation.

**Overturned.** Nothing.

## 4. Solution

### 4.1 The registry and the faces

`COLOR_THEMES` gains `'deco'` (at the end of the list); `COLOR_THEME_META` gains

```ts
  deco: { name: 'Déco', description: 'Ottone, avorio e raggiere', costume: { piece: { height: 34 }, emptyArt: true, waitArt: true } },
```

`contexts/ColorThemeContext.tsx` — the parts' loaders gain `deco: () => import('@/components/costumes/deco'),`. `app/layout.tsx`: the import from `next/font/google` gains `Poiret_One`, `Josefin_Sans`, and

```ts
// The Déco costume's heading face, a geometric sign-painter's letter: named only by `--costume-heading-font` (doc/guide/temi.md § Il costume).
const poiretOne = Poiret_One({ weight: '400', subsets: ['latin'], variable: '--font-poiret-one', preload: false });

// The Déco costume's label face, a geometric sans of the Twenties: named only by `--costume-eyebrow-font`.
const josefinSans = Josefin_Sans({ weight: '600', subsets: ['latin'], variable: '--font-josefin-sans', preload: false });
```

with `poiretOne.variable` and `josefinSans.variable` added to the `<html>` class list beside the other faces. Poiret One: OFL, Denis Masharov; Josefin Sans: OFL, Santiago Orozco; served by `next/font` from the app's own origin, no new dependency.

### 4.2 The palette

New. The two palette blocks open [costumi/deco.css.txt](costumi/deco.css.txt): every token a theme declares (the list of Egeo's block, `app/globals.css:750-791`) in both faces, the nine chart slots included. Pitched here on 2026-12-05 and held by the gates: the floors of contrast (`mutedForegroundContrast`, `themeContrast` — every chart slot at 3:1 on the card included —, `actionColorContrast`, `themeCostumeContrast`) and of distance (`chartPaletteDistinctness`: ΔE00 ≥ 14 between any two slots and from `--muted-foreground`, the lightness bounds, the hue kept across the two faces) — measured with the blocks inserted in `app/globals.css` and the id in the registry, then removed. The comp shows six chart colours: they keep their hue; re-pitched in lightness, as the rule of 2026-12-04 has it — slot 3 0.87 → 0.90 in dark — and slot 6 in lightness and chroma, `oklch(0.80 0.015 240)` → `oklch(0.85 0.02 240)` in dark. Slots 7–9, which the comp does not show, were found by search inside those floors.

### 4.3 The scope blocks — [costumi/deco.css.txt](costumi/deco.css.txt)

The file's four blocks go after the last costume theme's and before the banner «Theme costume» (`app/globals.css:999`). What the sixty-three values draw:

| Part | The dress |
| --- | --- |
| Ground | a sunburst from beyond the top right corner (88 %, −6 %): a ray of 0.8° every 4°, the ornament at 5 %, over `--background` |
| Tile, dialog | square, the theme's 1px border; inside it, 5px from the edge, a hairline of the ornament (45 % at night, 70 % by day) whose four corners step inward by 6px |
| Headings | Poiret One 400, +0.01em, 40px at ≥ 1440; wordmark 23px |
| Eyebrows | Josefin Sans 600, uppercase, +0.2em, 12px — brass at night, a deep brass by day; the page label 13px, the shell's group labels 11px |
| Band | a half sunburst of seven rays, 44 × 17px, between two double rules (the ornament, and under it the ornament at 50 %) |
| Controls | square: frame, pill and chip at 0 |
| Charts | grid: solid, 1px, the ornament at 20 %; lines butt-capped, mitre-joined; the hero curve 1.8 wide over a flat 8 % area and its pinstripes; bars without a stroke |
| Ring | sixteen rays of the ornament at 60 %, between 63 % and 75 % of the radius |
| Tooltip | a double frame: the card, 3px of it as a margin, then a hairline of the ornament (55 % at night, 70 % by day), and a shadow under it |
| Icons' hand | stroke 1.3, butt caps, mitre joins |

The light block holds all sixty-three; the dark block only what differs (the list's rule, `lib/constants/themeCostume.ts`).

### 4.4 The module — [costumi/deco.tsx.txt](costumi/deco.tsx.txt) → `components/costumes/deco.tsx`

Copied as it is. It holds: the twelve page emblems (a sign off a shopfront of the Twenties per page: the sunburst on the Panoramica and as the fallback, then stepped tower, fountain, fan, staircase, mantel clock, cup, brilliant, torch, armchair, radio microphone, dial — the second tone is the jade); the hero curve's parts (pinstripes in the curve's own colour under the curve, over a double brass rule at the base, and a four-pointed star on the last point); the
drawing beside an absence (the tape machine under its glass bell and, coming out of it, the blank tape in the accent); the wait's five steps (a half sunburst whose ten rays light two at a time, from left to right); the piece's component. Every paint
is a token of `COSTUME_PAINT`, `chartPaint` or `paintAt`: no literal colour.

### 4.5 The piece — «Il nastro del mese»

What it reads, all from the payload: `overview.topMovers` (every asset class whose market price moved since the previous month's snapshot, largest effect first, the user's own buys and sells excluded — the «Mercato:» digest under the hero), `overview.monthFlows.pensionPaidIn` (what went into the pension funds in the same span), `overview.expenseStats.currentMonth` (`income` and `expenses`, both positive, the whole month as it is recorded; `expenseStats` is `null` when its read failed — `lib/services/dashboardOverviewService.ts:672-679` —, and the Panoramica then hides its cashflow tiles) and `overview.freshness.computedAt` for the month's name. What it draws: the label «Il nastro di agosto» in the costume's eyebrow, 11px, and beside it a strip 34px high with two notched ends — the theme's ink as the paper and the page's colour as the print, so the tape is ivory printed in black at night and black printed in ivory by day — carrying up to five items in Geist Mono, uppercase, 12px, spread along it.

| Item | When | Printed |
| --- | --- | --- |
| a class the market moved (up to three) | `topMovers` has it and its effect prints as at least one euro | «AZIONI ▲ +2140 €», «OBBLIGAZIONI ▼ −190 €» — the label is the payload's, the arrow follows the sign, the amount is `formatSignedEuro(delta, true)` |
| the pension fund | `pensionPaidIn` prints above zero | «FONDO PENSIONE 820 €» |
| the month's cashflow | the month has income or spending | «RISPARMIO 1200 €» when income covers spending (also at zero), «DISAVANZO 270 €» when it does not |
| nothing | none of the three, the month read | «Il nastro di agosto è ancora bianco: si stampa col primo movimento del mese.» |
| nothing, the month unread | none of the first two and `expenseStats` `null` | «Il nastro di agosto non si stampa: le entrate e le spese del mese non sono state lette.» |

**One ink.** The arrows and the figures are the tape's print, not the theme's green and red: those are pitched to read on the page and the card, and the tape is neither. The direction is said twice without colour — the arrow's shape and the figure's sign.

**The section's name** is the visible label (`aria-labelledby`); the arrows are decoration. The list is a `ul`: a reader hears five items, each with its figure.

The slot is the tape's own height, 34px.

The pure selector is [costumi/deco.piece.ts.txt](costumi/deco.piece.ts.txt) → `components/costumes/deco.piece.ts`; the
component (in the module) only draws its model. The slot is 34px high (`COLOR_THEME_META`, and the scope's `--costume-piece-height`: `__tests__/costumeParts.test.ts` holds them equal).

### 4.6 What else moves

- **The theme's id.** `COLOR_THEMES` gains `'deco'` at the end of the list; the init script's lists, Aspetto's swatches and the validation of a stored theme derive from the registry and need no line of their own.
- **The counts in the words.** README.md:138 (the number word of «… selectable color themes» → thirteen), `doc/guide/temi.md:3` and `:9` (the theme blocks → twenty-six, the themes → thirteen), `doc/guide/temi.md:136` and CLAUDE.md's Themes line name or count the themes: each gains this one (§ 9).

## 5. Constraints and traps

- **The labels of this series never enter the code** (index rule 2).
- **A four-digit amount has no thousands dot**: `Intl`'s it-IT groups from five digits («1780 €», «25.720 €»). The comp writes «1.780 €»; the app's formatters, which the piece calls, do not.
- **No literal colour under `components/costumes/`** (the scan of `__tests__/costumeParts.test.ts`): a tone the costume needs and no token gives is `--costume-accent`, declared in the scope blocks.
- **Every figure stays Geist Mono**, a digit inside a heading included (`.costume-figure`, `components/ui/heading-text.tsx`); a piece prints its figures in `font-mono`, outside any heading.
- **The faces are `preload: false`** and named only by the scope's properties: a `className` that names one elsewhere fetches it for every theme.
- **The print reset wins**: on paper the costume is the default one; nothing here adds a rule outside the gated section.
- **The frame is twelve background layers on the tile**: a child that paints edge to edge (a table's sticky header, a full-bleed chart, a dialog's footer bar) covers the stretch behind it. The costume suites' screenshots of Patrimonio › Strumenti and of a dialog with a footer are the check; where a child must bleed, it gets `bg-transparent`, never a second frame.
- **`--costume-tile-image-position` and `-size` have twelve entries each, in the layers' order**: a list one entry short repeats from the start and draws a stray line.
- **The ground is a `repeating-conic-gradient`**: no gate reads it. Its strength is measured by hand here — on a ray the quiet ink reads 8.7:1 at night (9.3 beside it) and 7.4:1 by day (7.9), the red 7.3 and 5.8 — and the rays stay at 5 %.
- **Square corners come from `--radius: 0px`**, with its unit: a bare `0` breaks every `calc()` that adds to it.
- **Poiret One is hairline-thin**: it wears the verdict and the path's headline (24px, 40px at ≥ 1440), the wordmark (23px) and every dialog's title (20px, an alert's 18px), nothing smaller; labels are Josefin Sans, rows and figures Geist.
- **The tape clips its overflow**: five items fit from 1440 up with the longest labels the payload has («Materie prime», «Criptovalute», «Obbligazioni»); the list never wraps, and the piece has no other width to live at.
- **`topMovers` and `monthFlows` are optional** (an old payload has neither) **and `expenseStats` is `null` on a failed read**: each item checks its own source; the tape with none is one of the two sentences (`MonthTape.unread`).

## 6. Tests per level (each with the mutation that proves it)

| # | File | Asserts | Mutation that must turn it red |
| --- | --- | --- | --- |
| U1 | `__tests__/themeCostume.test.ts` (its loop over `COSTUME_THEMES`) | `deco`'s light scope block (`[data-theme="deco"] [data-costume-scope]`) declares every one of the sixty-three properties | delete `--costume-icon-join` from the block |
| U2 | `__tests__/costumeParts.test.ts` (its loops) | the module's `piece`, `empty`, `wait` agree with the registry; the wait has five steps within `WAIT_ART_BOX`; no file of `components/costumes/` holds a literal colour | set `waitArt: false` in the registry |
| U3 | `__tests__/costumePieceDeco.test.ts` (new) | three movers (equity +2140, crypto +410, bonds −190), `pensionPaidIn` 820 and a month of 2980 in and 1780 out, computed on `2026-08-27T10:00:00Z`: «agosto» and five items in that order, the three movers `moved` with their signed amounts, «Fondo pensione» 820, «Risparmio» 1200; five movers: the first three only; a mover of 0.4: not printed; `pensionPaidIn` 0, 0.3 and −300: no pension item; a month of 2980 in and 3250 out: «Disavanzo» 270; income equal to spending: «Risparmio» 0; no `topMovers`, no `monthFlows` and `expenseStats` `null`: no items and `unread` true; the same with a month read and empty: no items and `unread` false; movers and `expenseStats` `null`: the movers alone and `unread` true; a payload computed on `2026-08-31T22:30:00Z`: «settembre» (the Italian clock) | label the cashflow by the sign of `month.expenses - month.income` |
| U4 | `__tests__/costumeDeco.test.tsx` (new, `dom`) | the module renders: twelve emblems, each an `svg` child with no `oklch(` in its markup; the piece, given a payload built in the test (the shape of `makeOverview` in `__tests__/overviewSummary.test.ts`), is a `section` named «Il nastro di agosto» by its visible label, a `ul` of five `li`; a risen class has an `svg[aria-hidden]` and the text «+2140 €», a fallen one «−190 €»; the two flows have no `svg`; the list's inline `background` and `color` are `var(--foreground)` and `var(--background)`; no items: the sentence «…è ancora bianco…» and no `ul`; no items and `unread`: the sentence «…non si stampa…»; the absence's art and the wait's five steps render | return `null` from the piece's component |
| U5 | `__tests__/{chartPaletteDistinctness,mutedForegroundContrast,actionColorContrast,themeContrast,themeCostumeContrast,chartColorsContext}.test.ts` (their loops) | green on `deco`, both faces: K1–K8 on the costume's ground, eyebrow ink, ornament, accent | set the dark `--costume-eyebrow-color` to `oklch(0.50 0.06 85)` |
| U6 | `__tests__/colorTheme.test.ts`, `__tests__/aspettoTab.test.tsx` (their loops) | the registry has `deco` named «Déco»; `isColorTheme('deco')` is true; the init script accepts it; Aspetto lists its swatch | rename the id |
| X1 | `e2e/theme.deco.spec.ts`, `theme.deco.mobile.spec.ts`, `theme.deco.tablet.spec.ts` (new) | at 1440, light and dark: the first tile's twelve background layers and its 0px radius; a tile eyebrow at 12px in Josefin Sans, the verdict heading in Poiret One; the header band 17px high; an emblem in every link of the sidebar and on «Impostazioni» in the account menu (as many as the navigation shows: the Assistente's link follows its flag), each an `svg` without the `lucide` class; a recharts line with `stroke-linecap: butt`; the hero curve's end mark; a ring's `::before` background not `none`; an icon's computed `stroke-width` `1.3px` (the hand's stroke, in the units of lucide's 24 grid, whatever the icon's box); the piece in its slot, 34px, and `layoutShiftSince` 0 with the module's chunk held; at 390 and on both tablet viewports no piece, no horizontal overflow, the heading in its face | drop the last eight layers (the corners' steps) from `--costume-tile-image` |
| X2 | `e2e/theme.costume{,.mobile,.tablet,.analisi,.hof}.spec.ts`, `e2e/shell.boot*.spec.ts` (their loops over the registry; the hand-keyed tables read through `rowOf` — `RADII`, `EMBLEM`, `FRAME_RADIUS`, `HEADLINE_SIZE`, the mobile `FRAME` and `DRAWER_RADIUS`, the tablet's `RAIL`, `TAB` and `FRAME` — gain this costume's row, its values the scope block's, measured on the page in this session) | green with `deco` among the costumes: the face, the scope, the portalled surfaces, the wait's drawing, the boot without a flash | leave this costume's row out of `RADII` (`rowOf` throws on the loop's turn for it) |

## 7. Guided verification (WORKFLOW.md § 2)

A. `npx tsc --noEmit`, `npm run lint`, Vitest under the three zones, `npx knip`, `npm run build`. Detached:
`npm run perf:build`, `npm run perf:serve`, `npm run perf:budget -- --dist=.next-perf --serve-url=http://localhost:3200`
— no route more than 0.3 KB gz above the starting commit (the estimate; a ceiling that would be crossed follows
doc/guide/velocita.md § Il ratchet e il tetto alzato); the costume's module is a chunk no route loads first; the root CSS grows by this costume's blocks only
(its size before and after goes in the session's notes and in `doc/guide/velocita.md` § Il budget). `npm run mobile:census --
--email=census@example.com` and `npm run mobile:budget`: green (the census runs in the default theme). B. `npx
playwright test e2e/theme e2e/shell.boot e2e/settings e2e/overview`, headless, in the app's Terminal panel. C. **The
comp, side by side**: a throwaway Playwright script on the fixtures opens the Panoramica at 1440 in `deco`, light and
dark, and `comp/06-deco-panoramica.html` beside it; then, card by card, `comp/06-deco-tavola.html` against the app — the emblems in the sidebar and
beside each page's name, a chart of every family (the hero curve, a line, a bar, a ring) with its tooltip open, an
empty tile, the loading skeleton, a dialog, a dropdown, the drawer at 390. The piece is checked on the fixtures' account against the hero's «Mercato:» line (the same classes and amounts, the first three) and the cashflow tile (the saving), then with a spending planted above the income («Disavanzo») and on an account with no snapshot and no row in the month (the sentence). The frame is checked on Patrimonio › Strumenti and on «Nuova Spesa» in both faces. Each difference from the comp
is either one of § 3's adopted choices or a defect to fix; the list is shown to the owner. D. The impeccable
detector on the Panoramica and on Impostazioni in `deco`, both faces. E. A print preview of the Panoramica and of the
Consulente's book, an email preview and the PDF export from `deco`: the default costume. F. **The owner, in production
after the PR to `main`**: picks «Déco» in Impostazioni › Aspetto on his desktop — the Panoramica
with its piece (it exists from 1440 up) — and on his phone, where no piece is drawn: a second page and a dialog on each, in both faces. G. Throwaway scripts deleted; processes stopped by PID.

## 8. Putting it into service

No rules, no index, no migration, no environment variable.

## 9. Documentation

- `doc/guide/temi-costumi.md` (the costumes' guide since the split of `temi.md`, decision 114) gains «Déco»: its ground, frame, faces, band, charts' dress, piece, drawings; its blind spots (the tape names three classes at most, the hero's line all of them; the movers and the pension item are measured since the previous month's snapshot, as the hero's «Mercato:» line, and the cashflow on the calendar month: with a snapshot two months old the tape «di agosto» carries two months of market beside one of cashflow; a month whose cashflow was not read prints no cashflow item; a month in which nothing was paid into the pension fund, or more left it than entered, prints no pension item; the principal repaid on a loan is not on the tape; the saving is the month's difference with the rows dated ahead in it, as on the cashflow tile; the month is the payload's); § Files gains `components/costumes/deco.tsx` and `deco.piece.ts`; «Suites to run» gains `costumeDeco`, `costumePieceDeco`, `e2e/theme.deco*`.
- `doc/guide/panoramica.md` — «The costume's piece»: one line for «Il nastro del mese» and the data it reads.
- DESIGN.md — by hand, before and after shown in the PR: the sentence that names the themes (line 258 @ a17ae44d: the palette themes, then «Egeo and Orbita are costume themes»; The Costume Rule itself names no costume) gains «Déco» with its world in one line; line 146's comment on the radii gains this theme's.
- README.md — the themes' list: «Déco» added, the count's number word → «Thirteen».
- `doc/guide/temi.md` — the opening note and § Files: the theme blocks → twenty-six, the themes → thirteen; the list of themes (line 136 @ a17ae44d) gains Déco.
- `doc/guide/velocita.md` — § Il budget: one line with the root CSS's gz size before and after this costume's blocks (no ceiling moves: `perf:budget` counts JavaScript only).
- `Draft Release Temp.md` — prepended: one line for the user on the theme as it looks now (its name, its world, its piece on the Panoramica).
- CLAUDE.md — «Latest» replaced; the Themes line: the theme blocks → twenty-six, Déco named among the costumes.
- `doc/esperienza/README.md` § 6 — the row of 66 to `implemented`.

## 10. Declared out of scope

- Déco's drawn interface icons (ESP-67): until then every icon is lucide's in Déco's hand.
- The seasonal layers (ESP-68, ESP-69), «Cambia tema ogni mese» (ESP-70) and the README's screenshots (ESP-71): their own specs.
- A stepped head on the bars.
- A tape that scrolls: it is still, and holds five items.
- Green and red on the tape; a link from an item to its page.

## 11. The prompt that implements it

```
Ciao, in questa sessione vorrei implementare la spec doc/esperienza/ESP-66-temi-deco.md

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
  (doc/esperienza/comp/06-deco-panoramica.html e 06-deco-tavola.html) e i file del dossier
  doc/esperienza/costumi/deco.*.txt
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
palette (§ 4.2): i due blocchi nuovi, che aprono il file `costumi/deco.css.txt`; i blocchi di scope
copiati da `costumi/deco.css.txt` (§ 4.3) con U1 e U5; il modulo copiato da `costumi/deco.tsx.txt` e
il selettore da `costumi/deco.piece.ts.txt` (§ 4.4, § 4.5) con U2, U3 e U4; ciò che altro si muove
(§ 4.6) con gli altri test U del § 6; poi X1 e X2, la misura del § 7.A, il confronto col comp del §
7.C, i documenti del § 9 (DESIGN.md a mano, prima/dopo) e la riga 66 di doc/esperienza/README.md § 6
a `implemented`. OGNI test del § 6 va visto rosso con la sua mutazione prima di tenerlo; l'intera
suite gira sotto TZ=Europe/Rome, nel fuso della macchina e sotto TZ=UTC. Il codice è già scritto nei
file del dossier: copialo, non riscriverlo; un valore che ti sembra sbagliato me lo dici, non lo
ritocchi.

Nessun modello si chiama in questa sessione.

Fermati e chiedimi se: un cancello di contrasto o di distanza è rosso sui valori dei file (non
ritoccare un colore: dimmelo, col numero misurato); una rotta cresce di più di 0,3 KB gz, o il
modulo del costume entra nel primo caricamento di una rotta; il confronto col comp mostra una
differenza che non è tra le scelte adottate del § 3; una faccia non arriva da `next/font` o viene
scaricata fuori dal suo tema; il pezzo sposta il layout (`layoutShiftSince` sopra 0) o compare sotto
1440; la corsa E2E intera diventa rossa su una spec che era verde in partenza.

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
Estimated size: M (the code is written in the dossier: `app/globals.css` gains four blocks, 2 new
source files, 3 touched, 2 new Vitest files, 3 new E2E files, 8 documents).
