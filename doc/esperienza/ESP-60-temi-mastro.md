# ESP-60 — Temi: Mastro, the costume whole

> Series `doc/esperienza/` (index: [README.md](README.md)). Depends on ESP-39, ESP-40, ESP-41 and ESP-42 (the
> contract: sixty-three scope properties, a lazy module per costume, the piece's slot, the two drawings, the hand of
> the icons). Written on 2026-12-05; every `file:line` is cited @ a17ae44d. Decision **96**: the comp is
> approved whole — [comp/03-mastro-panoramica.html](comp/03-mastro-panoramica.html) and [comp/03-mastro-tavola.html](comp/03-mastro-tavola.html), light first, then «A lume di candela» (dark). The code of § 4 is in three files of
> this dossier, generated from the comp's own data and checked against it: [costumi/mastro.css.txt](costumi/mastro.css.txt),
> [costumi/mastro.tsx.txt](costumi/mastro.tsx.txt), [costumi/mastro.piece.ts.txt](costumi/mastro.piece.ts.txt). Its drawn
> interface icons are ESP-61.

## 1. The problem today (evidence on the code)

- **There is no theme `mastro`.** `COLOR_THEMES` holds eight ids (`lib/constants/colorTheme.ts:17-26`) and `app/globals.css` no block for it. Decisions 76 and 89 add «Mastro»; decision 96 approves its comp whole.
- **Its colours are new too**: a theme's palette is forty tokens in light (`--radius` included) and thirty-nine in dark, the nine chart slots included, and every one is held by a gate (contrast, distance between the chart colours: `doc/guide/temi.md` § Adding a theme).

## 2. Goal and acceptance criteria

1. `mastro` wears the comp's costume in both faces, inside the dashboard and its dialogs: the ledger's ruling on the ground, a double rule and a red margin on every tile and dialog, IM Fell English on headings — with a red initial — and its small capitals on labels, a pen's thin stroke on every icon, the charts on ruled lines with a dot of ink on every month. Proof: X1, § 7.C.
2. Its two scope blocks declare the sixty-three properties and every gate that measures a theme is green on it.
   Proof: U1, U5.
3. On the Panoramica at ≥ 1440 it draws its piece, «Il conto del mese»: the month as a ledger account of two sides — «Dare» (the month's spending and, when income is higher, what was saved) and «Avere» (the month's income and, when spending is higher, the shortfall) — closed on the same total, to the cent. Below `desktop:` nothing of
   it exists. Proof: U3, U4, X1.
4. An absence carries its drawing beside the words and a wait its five steps: the ledger open on two blank pages with the quill laid on it; a line of handwriting that advances. Proof: U2, U4.
5. The emails, the PDF, a print, the landing and the access pages do not change. Proof: § 7.E.
6. No route's first load grows by more than 0.3 KB gz; the costume's faces are fetched only when a heading or an
   eyebrow paints with them. Proof: § 7.A.
7. «Mastro» is a theme anyone can pick in Impostazioni › Aspetto, on every account type. Proof: U6, X2.

## 3. Decisions

**Owner's.** 96 (the comp, whole); 83 and 88 (the charts in the costume, the drawings beside
the words); the Costume Rule's five limits, kept; **136** (2026-12-06): a figure a tile prints keeps the tile's rounding in a piece — the month's income and spending are whole euros, as the cashflow tile and the comp print them.

**Adopted, reversible.**
- The balancing entry is the difference of the two printed amounts, so each side adds up to its total as printed; it can differ by one euro from the cashflow tile's net, which is rounded on its own.
- A failed read of the month's expenses (`expenseStats` is `null`: the server caught it, and the Panoramica hides its cashflow tiles) is named in the slot — «Il conto di agosto non si apre: le entrate e le spese del mese non sono state lette.» —, never shown as an empty month (DESIGN.md → The Absence-Has-Three-Names Rule).
- The stroke that closes an empty line stands between the rows' `dl` and the total's: a `div` inside a `dl` groups terms and values, and the stroke is neither.
- Buttons and the sidebar's rows take the comp's 2px through `--costume-control-button-radius` (the scope's `--radius` 2px would square them).
- The dark tooltip's shadow is a dark literal (the comp shows no dark tooltip): a shadow in the dark face's pale ink would be a halo.
- The month of the piece is the one the payload was computed in (`freshness.computedAt`, Italian clock), not the browser's: the label and the figures are of the same month even in the minutes after midnight on the first.
- When spending is higher the balancing entry is «Disavanzo, a pareggio», on the income's side (the comp shows the month in surplus only).
- The tile's rules follow `--costume-ornament` and the margin `--costume-accent` at 50 % in both faces (the comp's dark margin is a slightly deeper red at 60 %): one line of the scope serves both.
- The tooltip's month is not set in italics (the comp's note): a tooltip's text is the chart's, and the dress has the slip and its rule.
- The ring carries its two hairlines in the free band, at 68 % and 71 % (the comp draws them nearer the middle, where the figure is).
- The double rule under the hero curve is two lines 3 units of the plot apart: the plot is stretched, so the gap follows its height.
- The wait is the comp's line of handwriting cut in five strokes: the first is the pen's entry and one loop, the others two loops each.
- `--costume-page-generated-fill` is `var(--card)`: the one fill the AI accent is measured on in a costume (K7).
- The ring's ornament sits at 68 % and 71 % of the ring's radius: the comp draws it inside its own, smaller ring; here the free band is 61–77 % (the figure inside, the arcs outside).
- The comp's values are taken as written (sizes in px, colours in oklch); where a colour of the dress equals a token of the theme it is written as that token, so the other face follows without a second declaration — except `--costume-ornament`, written as its oklch literal in each face: the contrast gates (`__tests__/themeCostumeContrast.test.ts`) read it as one.

**Overturned.** Nothing.

## 4. Solution

### 4.1 The registry and the faces

`COLOR_THEMES` gains `'mastro'` (at the end of the list); `COLOR_THEME_META` gains

```ts
  mastro: { name: 'Mastro', description: 'Libro mastro, penna e inchiostro', costume: { piece: { height: 149 }, emptyArt: true, waitArt: true } },
```

`contexts/ColorThemeContext.tsx` — the parts' loaders gain `mastro: () => import('@/components/costumes/mastro'),`. `app/layout.tsx`: the import from `next/font/google` gains `IM_Fell_English`, `IM_Fell_English_SC`, and

```ts
// The Mastro costume's heading face, a seventeenth-century printer's roman: named only by `--costume-heading-font` (doc/guide/temi.md § Il costume).
const imFellEnglish = IM_Fell_English({ weight: '400', subsets: ['latin'], variable: '--font-im-fell-english', preload: false });

// The Mastro costume's label face, the same roman's small capitals: named only by `--costume-eyebrow-font`.
const imFellEnglishSc = IM_Fell_English_SC({ weight: '400', subsets: ['latin'], variable: '--font-im-fell-english-sc', preload: false });
```

with `imFellEnglish.variable` and `imFellEnglishSc.variable` added to the `<html>` class list beside the other faces. IM Fell English: OFL, Igino Marini; IM Fell English SC: OFL, Igino Marini; served by `next/font` from the app's own origin, no new dependency.

### 4.2 The palette

New. The two palette blocks open [costumi/mastro.css.txt](costumi/mastro.css.txt): every token a theme declares (the list of Egeo's block, `app/globals.css:750-791`) in both faces, the nine chart slots included. Pitched here on 2026-12-05 and held by the gates: the floors of contrast (`mutedForegroundContrast`, `themeContrast` — every chart slot at 3:1 on the card included —, `actionColorContrast`, `themeCostumeContrast`) and of distance (`chartPaletteDistinctness`: ΔE00 ≥ 14 between any two slots and from `--muted-foreground`, the lightness bounds, the hue kept across the two faces) — measured with the blocks inserted in `app/globals.css` and the id in the registry, then removed. The comp shows six chart colours: they keep hue and chroma; re-pitched in lightness alone, as the rule of 2026-12-04 has it: slot 6 0.55 → 0.54. Slots 7–9, which the comp does not show, were found by search inside those floors.

### 4.3 The scope blocks — [costumi/mastro.css.txt](costumi/mastro.css.txt)

The file's four blocks go after the last costume theme's and before the banner «Theme costume» (`app/globals.css:999`). What the sixty-three values draw:

| Part | The dress |
| --- | --- |
| Ground | a ledger's ruling: a 1px line every 28px, the border's colour at 28 %, over `--background` |
| Tile, dialog | radius 2px, the theme's 1px border; a double rule along the top edge (two 1px lines of the ornament, 2px apart) and the margin's line, the accent at 50 %, 11px from the left edge |
| Headings | IM Fell English 400, 36px at ≥ 1440, with a red initial 2.5 times the size, floated; wordmark 21px |
| Eyebrows | IM Fell English SC 400 (small capitals, no `uppercase`), +0.05em, 14px, a brown ink; the page label 13px, the shell's group labels 11px |
| Band | a double rule, 4px |
| Controls | frame 2px; bars and tracks square (the pill radius, as the comp draws them); chips 2px; buttons and the sidebar's rows 2px (`--costume-control-button-radius`) |
| Charts | grid: solid, 1px, the ornament at 26 %; lines round-capped, round-joined; the hero curve 1.6 wide over a flat 8 % area; every bar outlined with 1px of the ornament |
| Ring | two hairlines of the ornament, at 68 % and 71 % of the radius |
| Tooltip | a slip of paper: the card under the double rule, and a soft shadow — of the ink in light, a dark literal in dark |
| Icons' hand | stroke 1.4, round caps, round joins |

The light block holds all sixty-three; the dark block only what differs (the list's rule, `lib/constants/themeCostume.ts`).

### 4.4 The module — [costumi/mastro.tsx.txt](costumi/mastro.tsx.txt) → `components/costumes/mastro.tsx`

Copied as it is. It holds: the twelve page emblems (the open ledger on the Panoramica and as the fallback, then strongbox, abacus, dividers, merchant's ship, hourglass, seal, piles of coins, candle, key, quill, inkwell — one tone, the ink); the hero curve's parts (the ledger's double rule under the curve, a dot of ink on every month (up to 24; each in an `svg` of its own, since the marks are HTML children of the plot), and a ringed dot on the last point); the
drawing beside an absence (the ledger open on two blank pages and, laid across it, the quill in the red); the wait's five steps (a line of handwriting that advances in five strokes); the piece's component. Every paint
is a token of `COSTUME_PAINT`, `chartPaint` or `paintAt`: no literal colour.

### 4.5 The piece — «Il conto del mese»

What it reads: `overview.expenseStats.currentMonth` — `income` and `expenses`, both positive, the whole month as it is recorded (the rows dated in the days still to come are in it, as on the Panoramica's cashflow tile) — and `overview.freshness.computedAt` for the month's name (the Italian month the figures were computed in, so the label and the figures never disagree). What it draws: a ledger account on paper, two sides divided by a stem in the ornament; on each side a label in the costume's small capitals, the rows with their amounts in Geist Mono, in whole euros as the cashflow tile prints them (`cachedFormatCurrencyEUR(amount, true)`: decision 136), and the total between a rule and a double rule.

| Case | Dare | Avere |
| --- | --- | --- |
| income above spending | «Uscite di agosto 1780 €» · «Risparmio, a pareggio 1200 €» · «Totale 2980 €» | «Entrate di agosto 2980 €» · a slanting stroke · «Totale 2980 €» |
| spending above income | «Uscite di agosto 3250 €» · a slanting stroke · «Totale 3250 €» | «Entrate di agosto 2980 €» · «Disavanzo, a pareggio 270 €» · «Totale 3250 €» |
| the two equal | one row and the stroke | one row and the stroke |
| nothing recorded in the month (`expenseStats.currentMonth`: income and spending both zero) | «Il conto di agosto si apre con la prima entrata o la prima spesa del mese.» | |
| the month's expenses could not be read (`expenseStats` is `null`: a failed read, never an empty month) | «Il conto di agosto non si apre: le entrate e le spese del mese non sono state lette.» | |

**The stroke.** A bookkeeper closes an empty line with a slanting stroke so nothing can be added: the side with one row carries it in place of the second, and the two totals stay on the same line. It is decoration (`aria-hidden`), a block of its own between the rows' `dl` and the total's.

**To the euro.** Income and spending are rounded to whole euros once, in the selector (`Math.round`: the figures the cashflow tile prints), and the balancing entry is their difference: the rows of a side always add up to its total as printed. Amounts rounded apart would not (1.780 + 1.200 can print beside 2.981).

The slot: 1 + 10 + 18 + 34 + 35 + 38 + 12 + 1 = 149 — the border, the padding, the label, a row (the comp's 7px above and below a 20px line), a row with its rule, the total with its two rules; the stroke's block is as high as a second row (35).

The pure selector is [costumi/mastro.piece.ts.txt](costumi/mastro.piece.ts.txt) → `components/costumes/mastro.piece.ts`; the
component (in the module) only draws its model. The slot is 149px high (`COLOR_THEME_META`, and the scope's `--costume-piece-height`: `__tests__/costumeParts.test.ts` holds them equal).

### 4.6 What else moves

- **The theme's id.** `COLOR_THEMES` gains `'mastro'` at the end of the list; the init script's lists, Aspetto's swatches and the validation of a stored theme derive from the registry and need no line of their own.
- **The counts in the words.** README.md:138 (the number word of «… selectable color themes» → twelve), `doc/guide/temi.md:3` and `:9` (the theme blocks → twenty-four, the themes → twelve), `doc/guide/temi.md:136` and CLAUDE.md's Themes line name or count the themes: each gains this one (§ 9).

## 5. Constraints and traps

- **The labels of this series never enter the code** (index rule 2).
- **A four-digit amount has no thousands dot**: `Intl`'s it-IT groups from five digits («1780 €», «25.720 €»). The comp writes «1.780 €»; the app's formatters, which the piece calls, do not.
- **No literal colour under `components/costumes/`** (the scan of `__tests__/costumeParts.test.ts`): a tone the costume needs and no token gives is `--costume-accent`, declared in the scope blocks.
- **Every figure stays Geist Mono**, a digit inside a heading included (`.costume-figure`, `components/ui/heading-text.tsx`); a piece prints its figures in `font-mono`, outside any heading.
- **The faces are `preload: false`** and named only by the scope's properties: a `className` that names one elsewhere fetches it for every theme.
- **The print reset wins**: on paper the costume is the default one; nothing here adds a rule outside the gated section.
- **`expenses` is positive in the payload** (`summarizeExpenses`, `lib/services/dashboardOverviewService.ts:216`: `net = income − expenses`): the selector subtracts, it never adds.
- **The month's name comes from the payload's `computedAt`**, read through `getItalyMonth` (it takes the ISO string): never `new Date()` in the selector — it is pure — and never the string's own month (`2026-08-31T22:30:00Z` is September in Italy).
- **`.tile-eyebrow` beats a utility under a costume** (the gated rules are unlayered): the two labels take their line height from `style`.
- **A 1px `double` border is a single line**: the total's row is `border-t` (1px) and `border-b-[3px]`, both `border-double` — only the 3px one shows two lines.
- **The red initial floats**: a heading of one short line next to a control must not wrap under it — the costume suites' no-overflow guards run at 390 and on both tablet viewports. The piece wears no `costume-heading`.
- **IM Fell is rough at small sizes by design**: nothing but headings and eyebrows wears it; a row, a figure, a button keep Geist.

## 6. Tests per level (each with the mutation that proves it)

| # | File | Asserts | Mutation that must turn it red |
| --- | --- | --- | --- |
| U1 | `__tests__/themeCostume.test.ts` (its loop over `COSTUME_THEMES`) | `mastro`'s light scope block (`[data-theme="mastro"] [data-costume-scope]`) declares every one of the sixty-three properties | delete `--costume-icon-join` from the block |
| U2 | `__tests__/costumeParts.test.ts` (its loops) | the module's `piece`, `empty`, `wait` agree with the registry; the wait has five steps within `WAIT_ART_BOX`; no file of `components/costumes/` holds a literal colour | set `waitArt: false` in the registry |
| U3 | `__tests__/costumePieceMastro.test.ts` (new) | income 2980 and spending 1780 in a payload computed on `2026-08-27T10:00:00Z`: «agosto», Dare «Uscite di agosto» 1780 + «Risparmio, a pareggio» 1200, Avere «Entrate di agosto» 2980, total 2980; spending 3250: Avere gains «Disavanzo, a pareggio» 270, Dare has one row, total 3250; the two equal: one row a side; 1780.5 and 2980.4: «Uscite» 1781, «Entrate» 2980, «Risparmio» 1199 — whole euros, Dare's rows adding up to the total exactly; both zero: `blank`; `expenseStats` `null`: `unread`, not `blank`; a payload computed on `2026-08-31T22:30:00Z`: «settembre» (the Italian clock) | enter the balance on the heavier side (swap the two `push`) |
| U4 | `__tests__/costumeMastro.test.tsx` (new, `dom`) | the module renders: twelve emblems, each an `svg` child with no `oklch(` in its markup; the piece, given a payload built in the test (the shape of `makeOverview` in `__tests__/overviewSummary.test.ts`), is a `section` named «Il conto del mese» with the two labels «Dare» and «Avere», each side's amounts (`dd`) in `font-mono` and in whole euros, its terms (`dt`) not, the two «Totale» equal; a side with one row carries the stroke (an `svg` inside an `[aria-hidden="true"]` block between its two `dl`); `blank`: the sentence and no `dl`; `unread`: «… non sono state lette» and no `dl`; the absence's art and the wait's five steps render | return `null` from the piece's component |
| U5 | `__tests__/{chartPaletteDistinctness,mutedForegroundContrast,actionColorContrast,themeContrast,themeCostumeContrast,chartColorsContext}.test.ts` (their loops) | green on `mastro`, both faces: K1–K8 on the costume's ground, eyebrow ink, ornament, accent | set the light `--costume-eyebrow-color` to `oklch(0.56 0.07 55)` |
| U6 | `__tests__/colorTheme.test.ts`, `__tests__/aspettoTab.test.tsx` (their loops) | the registry has `mastro` named «Mastro»; `isColorTheme('mastro')` is true; the init script accepts it; Aspetto lists its swatch | rename the id |
| X1 | `e2e/theme.mastro.spec.ts`, `theme.mastro.mobile.spec.ts`, `theme.mastro.tablet.spec.ts` (new) | at 1440, light and dark: the first tile's three background layers (the double rule and the margin) and 2px radius; a tile eyebrow at 14px in IM Fell English SC, the verdict heading in IM Fell English with its `::first-letter` floated and in the accent; the header band 4px high; an emblem in every link of the sidebar and on «Impostazioni» in the account menu (as many as the navigation shows: the Assistente's link follows its flag), each an `svg` without the `lucide` class; a recharts bar with a `stroke`; the hero curve's per-month marks — each an `svg` of 10px whose `circle` has a rendered box — and its end mark; the page's primary button and a sidebar row with a 2px radius; a ring's `::before` background not `none`; an icon's computed `stroke-width` `1.4px` (the hand's stroke, in the units of lucide's 24 grid, whatever the icon's box); the piece in its slot, 149px, and `layoutShiftSince` 0 with the module's chunk held; at 390 and on both tablet viewports no piece, no horizontal overflow, the heading in its face | drop the third layer (the margin) from `--costume-tile-image` |
| X2 | `e2e/theme.costume{,.mobile,.tablet,.analisi,.hof}.spec.ts`, `e2e/shell.boot*.spec.ts` (their loops over the registry; the hand-keyed tables read through `rowOf` — `RADII`, `EMBLEM`, `FRAME_RADIUS`, `HEADLINE_SIZE`, the mobile `FRAME` and `DRAWER_RADIUS`, the tablet's `RAIL`, `TAB` and `FRAME` — gain this costume's row, its values the scope block's, measured on the page in this session) | green with `mastro` among the costumes: the face, the scope, the portalled surfaces, the wait's drawing, the boot without a flash | leave this costume's row out of `RADII` (`rowOf` throws on the loop's turn for it) |

## 7. Guided verification (WORKFLOW.md § 2)

A. `npx tsc --noEmit`, `npm run lint`, Vitest under the three zones, `npx knip`, `npm run build`. Detached:
`npm run perf:build`, `npm run perf:serve`, `npm run perf:budget -- --dist=.next-perf --serve-url=http://localhost:3200`
— no route more than 0.3 KB gz above the starting commit (the estimate; a ceiling that would be crossed follows
doc/guide/velocita.md § Il ratchet e il tetto alzato); the costume's module is a chunk no route loads first; the root CSS grows by this costume's blocks only
(its size before and after goes in the session's notes and in `doc/guide/velocita.md` § Il budget). `npm run mobile:census --
--email=census@example.com` and `npm run mobile:budget`: green (the census runs in the default theme). B. `npx
playwright test e2e/theme e2e/shell.boot e2e/settings e2e/overview`, headless, in the app's Terminal panel. C. **The
comp, side by side**: a throwaway Playwright script on the fixtures opens the Panoramica at 1440 in `mastro`, light and
dark, and `comp/03-mastro-panoramica.html` beside it; then, card by card, `comp/03-mastro-tavola.html` against the app — the emblems in the sidebar and
beside each page's name, a chart of every family (the hero curve, a line, a bar, a ring) with its tooltip open, an
empty tile, the loading skeleton, a dialog, a dropdown, the drawer at 390. The piece is checked on the fixtures' account against the Panoramica's cashflow tile (the same income and spending, here to the cent), then with a spending planted above the income (the shortfall on the income's side) and on an account with no row in the month (the sentence). Each difference from the comp
is either one of § 3's adopted choices or a defect to fix; the list is shown to the owner. D. The impeccable
detector on the Panoramica and on Impostazioni in `mastro`, both faces. E. A print preview of the Panoramica and of the
Consulente's book, an email preview and the PDF export from `mastro`: the default costume. F. **The owner, in production
after the PR to `main`**: picks «Mastro» in Impostazioni › Aspetto on his desktop — the Panoramica
with its piece (it exists from 1440 up) — and on his phone, where no piece is drawn: a second page and a dialog on each, in both faces. G. Throwaway scripts deleted; processes stopped by PID.

## 8. Putting it into service

No rules, no index, no migration, no environment variable.

## 9. Documentation

- `doc/guide/temi-costumi.md` (the costumes' guide since the split of `temi.md`, decision 114) gains «Mastro»: its ground, frame, faces, band, charts' dress, piece, drawings; its blind spots (the balancing entry is the difference of the two rounded amounts and can differ by one euro from the cashflow tile's net; a failed read of the month's expenses is named in the slot, where the Panoramica hides its cashflow tiles; the month's rows dated ahead are in the account, as on the cashflow tile; the saving is the difference of the month, not the saving rate of the verdict; the month is the payload's, so a payload kept from yesterday night still says last month until it is refreshed); § Files gains `components/costumes/mastro.tsx` and `mastro.piece.ts`; «Suites to run» gains `costumeMastro`, `costumePieceMastro`, `e2e/theme.mastro*`.
- `doc/guide/panoramica.md` — «The costume's piece»: one line for «Il conto del mese» and the data it reads.
- DESIGN.md — by hand, before and after shown in the PR: the sentence that names the themes (line 258 @ a17ae44d: the palette themes, then «Egeo and Orbita are costume themes»; The Costume Rule itself names no costume) gains «Mastro» with its world in one line; line 146's comment on the radii gains this theme's.
- README.md — the themes' list: «Mastro» added, the count's number word → «Twelve».
- `doc/guide/temi.md` — the opening note and § Files: the theme blocks → twenty-four, the themes → twelve; the list of themes (line 136 @ a17ae44d) gains Mastro.
- `doc/guide/velocita.md` — § Il budget: one line with the root CSS's gz size before and after this costume's blocks (no ceiling moves: `perf:budget` counts JavaScript only).
- `Draft Release Temp.md` — prepended: one line for the user on the theme as it looks now (its name, its world, its piece on the Panoramica).
- CLAUDE.md — «Latest» replaced; the Themes line: the theme blocks → twenty-four, Mastro named among the costumes.
- `doc/esperienza/README.md` § 6 — the row of 60 to `implemented`.

## 10. Declared out of scope

- Mastro's drawn interface icons (ESP-61): until then every icon is lucide's in Mastro's hand.
- The seasonal layers (ESP-68, ESP-69), «Cambia tema ogni mese» (ESP-70) and the README's screenshots (ESP-71): their own specs.
- Italics on the tooltip's month.
- An account per category, or a link from a row to Cashflow: the piece opens nothing.

## 11. The prompt that implements it

```
Ciao, in questa sessione vorrei implementare la spec doc/esperienza/ESP-60-temi-mastro.md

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
  (doc/esperienza/comp/03-mastro-panoramica.html e 03-mastro-tavola.html) e i file del dossier
  doc/esperienza/costumi/mastro.*.txt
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
palette (§ 4.2): i due blocchi nuovi, che aprono il file `costumi/mastro.css.txt`; i blocchi di
scope copiati da `costumi/mastro.css.txt` (§ 4.3) con U1 e U5; il modulo copiato da
`costumi/mastro.tsx.txt` e il selettore da `costumi/mastro.piece.ts.txt` (§ 4.4, § 4.5) con U2, U3 e
U4; ciò che altro si muove (§ 4.6) con gli altri test U del § 6; poi X1 e X2, la misura del § 7.A,
il confronto col comp del § 7.C, i documenti del § 9 (DESIGN.md a mano, prima/dopo) e la riga 60 di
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
