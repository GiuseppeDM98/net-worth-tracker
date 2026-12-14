# ESP-54 — Temi: Vetrata, the costume whole

> Series `doc/esperienza/` (index: [README.md](README.md)). Depends on ESP-39, ESP-40, ESP-41, ESP-42 and ESP-44 (the
> contract: sixty-three scope properties, a lazy module per costume, the piece's slot, the two drawings, the hand of
> the icons). Written on 2026-12-05; every `file:line` is cited @ a17ae44d. Decision **100**: the comp is
> approved whole — [comp/07-vetrata-panoramica.html](comp/07-vetrata-panoramica.html) and [comp/07-vetrata-tavola.html](comp/07-vetrata-tavola.html), light first, then «Nella navata» (dark). The code of § 4 is in three files of
> this dossier, generated from the comp's own data and checked against it: [costumi/vetrata.css.txt](costumi/vetrata.css.txt),
> [costumi/vetrata.tsx.txt](costumi/vetrata.tsx.txt), [costumi/vetrata.piece.ts.txt](costumi/vetrata.piece.ts.txt). Its drawn
> interface icons are ESP-55.

## 1. The problem today (evidence on the code)

- **There is no theme `vetrata`.** `COLOR_THEMES` holds eight ids (`lib/constants/colorTheme.ts:17-26`) and `app/globals.css` no block for it. Decision 92 adds «Vetrata», a twelfth costume; decision 100 approves its comp whole.
- **Its colours are new too**: a theme's palette is forty tokens in light (`--radius` included) and thirty-nine in dark, the nine chart slots included, and every one is held by a gate (contrast, distance between the chart colours: `doc/guide/temi.md` § Adding a theme).

## 2. Goal and acceptance criteria

1. `vetrata` wears the comp's costume in both faces, inside the dashboard and its dialogs: the lozenge lattice on the stone, every tile a pane with an arched top, a strip of coloured glass and 2.5px of lead round it — a dialog takes the arched top and the strip over its own 1px border of lead and the Float shadow (DESIGN.md → The Modal-Is-A-Tile Rule) —, the buttons and the sidebar's rows arched like the panes (decision 139), Texturina on headings and Cinzel on labels, the fullest stroke of the series on every icon, the charts leaded month by month with an amber disc on the last point. Proof: X1, § 7.C.
2. Its two scope blocks declare the sixty-three properties and every gate that measures a theme is green on it.
   Proof: U1, U5.
3. On the Panoramica at ≥ 1440 it draws its piece, «Il rosone dell'anno»: a rose window of twelve panes, January at the top and clockwise — amber on a month that closed higher than the one before, ruby on one that closed lower, grey on one that closed level or has no change to read, clear glass on the months to come, the current month clear and framed —, one sentence that counts them and a key of five glasses (decision 140). Below `desktop:` nothing of
   it exists. Proof: U3, U4, X1.
4. An absence carries its drawing beside the words and a wait its five steps: a window still without its glass, the first piece laid at its foot; five lancets glazed one after another. Proof: U2, U4.
5. The emails, the PDF, a print, the landing and the access pages do not change. Proof: § 7.E.
6. No route's first load grows by more than 0.3 KB gz; the costume's faces are fetched only when a heading or an
   eyebrow paints with them. Proof: § 7.A.
7. «Vetrata» is a theme anyone can pick in Impostazioni › Aspetto, on every account type. Proof: U6, X2.

## 3. Decisions

**Owner's.** 100 (the comp, whole); 83 and 88 (the charts in the costume, the drawings beside
the words); the Costume Rule's five limits, kept; **139** (2026-12-06): the buttons and the sidebar's rows take the comp's arched top — `--costume-control-button-radius: 14px 14px 2px 2px`, the scope property ESP-39 added for it (`COSTUME_BUTTON_RADIUS_CLASS`, `lib/constants/themeCostume.ts`); **140** (2026-12-06): the rose's key says «da chiudere» of the months to come only, and a fifth entry, «senza variazione», names a month that closed level or has no change to read — the key differs from the comp's four.

**Adopted, reversible.**
- The lead of the dress is the theme's `--border` (the lead grey in light, near black in dark); `--costume-ornament` — the emblems' line — is the same lead in light and a pale blue in dark, where a black line on dark glass reads 1.2:1.
- The glass is the chart's own colours (`--chart-1`…`--chart-4`), in the tile's strip and in the drawings: in dark it lightens with them. The comp's amber (`oklch(0.80 0.14 80)`) lives on only in the light band's quatrefoil; the dark one is filled with the dark `--chart-3`.
- The accent is the sapphire in light and the amber in dark — the primary of each face (the amber on the light stone reads 1.5:1).
- Inside the scope `--radius` is 2px (the comp's pills); outside it the theme keeps its 0.5rem.
- The ring carries two circles of lead and not the cuts between the wedges (the comp draws them): they depend on the data, and a ring's ornament is an image.
- The leads under the hero curve stop at 24 points, like the per-point marks (`HERO_POINT_MARKS_MAX`, `lib/constants/themeCostume.ts`, which the module imports): beyond, the base line alone.
- The current month's pane is clear and framed, whatever its direction so far (the comp's «in corso»).
- A month that closed level to the euro, a month without a snapshot and the one right after it take a grey glass — `--muted-foreground`, full inside and at 45 % outside: the one colour every chart slot is already held distant from (`chartPaletteDistinctness`) — under the key's fifth entry, «senza variazione»; the sentence counts them after the falls («uno senza variazione»). The comp's key has four entries and its sentence two counts.
- Texturina is loaded as the variable face with its optical-size axis, as the comp loads it; the headings' weight stays 600 (`--costume-heading-weight`).
- The tooltip's shadow is a dark literal in both faces: a shadow does not turn light in dark.
- `--costume-page-generated-fill` is `var(--card)`: the one fill the AI accent is measured on in a costume (K7).
- The ring's ornament sits at 62 % and 76 % of the ring's radius: the comp draws it inside its own, smaller ring; here the free band is 61–77 % (the figure inside, the arcs outside).
- The comp's values are taken as written (sizes in px, colours in oklch); where a colour of the dress equals a token of the theme it is written as that token, so the other face follows without a second declaration — except `--costume-ornament`, written as its oklch literal in each face: the contrast gates (`__tests__/themeCostumeContrast.test.ts`) read it as one.

**Overturned.** Nothing.

## 4. Solution

### 4.1 The registry and the faces

`COLOR_THEMES` gains `'vetrata'` (at the end of the list); `COLOR_THEME_META` gains

```ts
  vetrata: { name: 'Vetrata', description: 'Vetri colorati e piombo', costume: { piece: { height: 100 }, emptyArt: true, waitArt: true } },
```

`contexts/ColorThemeContext.tsx` — the parts' loaders gain `vetrata: () => import('@/components/costumes/vetrata'),`. `app/layout.tsx`: the import from `next/font/google` gains `Texturina`, `Cinzel`, and

```ts
// The Vetrata costume's heading face, a blackletter that still reads: named only by `--costume-heading-font` (doc/guide/temi.md § Il costume).
const texturina = Texturina({ subsets: ['latin'], axes: ['opsz'], variable: '--font-texturina', preload: false });

// The Vetrata costume's label face, carved capitals: named only by `--costume-eyebrow-font`.
const cinzel = Cinzel({ weight: '600', subsets: ['latin'], variable: '--font-cinzel', preload: false });
```

with `texturina.variable` and `cinzel.variable` added to the `<html>` class list beside the other faces. Texturina: OFL, Omnibus-Type; Cinzel: OFL, Natanael Gama; served by `next/font` from the app's own origin, no new dependency.

### 4.2 The palette

New. The two palette blocks open [costumi/vetrata.css.txt](costumi/vetrata.css.txt): every token a theme declares (the list of Egeo's block, `app/globals.css:750-791`) in both faces, the nine chart slots included. Pitched here on 2026-12-05 and held by the gates: the floors of contrast (`mutedForegroundContrast`, `themeContrast` — every chart slot at 3:1 on the card included —, `actionColorContrast`, `themeCostumeContrast`) and of distance (`chartPaletteDistinctness`: ΔE00 ≥ 14 between any two slots and from `--muted-foreground`, the lightness bounds, the hue kept across the two faces) — measured with the blocks inserted in `app/globals.css` and the id in the registry, then removed. The comp shows six chart colours: they keep hue and chroma; re-pitched in lightness alone, as the rule of 2026-12-04 has it: slot 3 0.78 → 0.65 (its chroma 0.14 → 0.13, the gamut's edge at that lightness: 3:1 on the card), slot 5 0.52 → 0.50, slot 6 0.68 → 0.64; `--positive` keeps lightness and hue, its chroma 0.13 → 0.11 (the comp's is outside sRGB at that lightness). Slots 7–9, which the comp does not show, were found by search inside those floors.

### 4.3 The scope blocks — [costumi/vetrata.css.txt](costumi/vetrata.css.txt)

The file's four blocks go after the last costume theme's and before the banner «Theme costume» (`app/globals.css:999`). What the sixty-three values draw:

| Part | The dress |
| --- | --- |
| Ground | a lattice of lozenges: two families of 1px lines at ±60°, every 40px — the lead at 9 % in light, a pale blue at 8 % in dark — over `--background` |
| Tile, dialog | radius 14px 14px 2px 2px (an arched top); the theme's 1px border and 1.5px more of it outside — 2.5px of lead; on the top edge a 7px strip of glass in the first four chart colours, cut unevenly, and 2px of lead under it; in dark a deep-blue light from the top inside the pane; a dialog keeps its own 1px border and the Float shadow in place of the outer ring (The Modal-Is-A-Tile Rule) |
| Headings | Texturina 600, −0.005em, 38px at ≥ 1440; wordmark 19px |
| Eyebrows | Cinzel 600, uppercase, +0.14em, 12px — the sapphire in light, the amber in dark; the page label 13px, the shell's group labels 11px |
| Band | 20px: 2px of lead, an amber quatrefoil in the middle, 2px of lead |
| Controls | `--radius` 2px inside the scope: frame 2px, pill 2px, chip 0; a button and a sidebar row arched like a pane, 14px 14px 2px 2px (`--costume-control-button-radius`, decision 139); a primary button is ringed with lead |
| Charts | grid: solid, 1px, the ornament at 14 %; lines round-capped, round-joined; the hero curve 2.4 wide over a flat 26 % area; every bar ringed with 1.6px of lead |
| Ring | two circles of lead, 1.8px, at 76 % and 62 % of the radius |
| Tooltip | the card under a 4px strip of the same glass and its lead, ringed with lead, over a soft dark shadow |
| Icons' hand | stroke 2.5, round caps, round joins |

The light block holds all sixty-three; the dark block only what differs (the list's rule, `lib/constants/themeCostume.ts`).

### 4.4 The module — [costumi/vetrata.tsx.txt](costumi/vetrata.tsx.txt) → `components/costumes/vetrata.tsx`

Copied as it is. It holds: the twelve page emblems (a glass medallion per page, the lead round it and one piece of colour inside: the rose on the Panoramica and as the fallback, then façade, two-light window, quatrefoil, spire, bell, crown, panelled window, lantern, arch with its keystone, star, the glazier's compass — the fills are chart slots: glass, not meaning); the hero curve's parts (under the curve a lead from each month's point down to a thick base line (up to 24 points), and an amber disc ringed with lead on the last point); the
drawing beside an absence (a window drawn in dashes, with no glass yet, and the first amber piece laid at its foot); the wait's five steps (five lancets that take their glass one after another — ruby, amber, sapphire, emerald, amber); the piece's component. Every paint
is a token of `COSTUME_PAINT`, `chartPaint` or `paintAt`: no literal colour.

### 4.5 The piece — «Il rosone dell'anno»

What it reads: the year month by month through `selectCostumeYear` (`lib/utils/costumeYear.ts`) — the same data as Egeo's frieze. What it draws: a rose of twelve panes, January at the top and clockwise, each of two pieces of glass (the inner one full, the outer one lighter), all held by the lead; a sapphire hub with an amber eye; the current month framed in the accent. Beside it the label, one sentence and the key of the five glasses. It prints no figure.

| A month | Its glass |
| --- | --- |
| closed above the month before | amber (`--chart-3`) |
| closed below it | ruby (`--chart-2`) |
| the current month | clear, framed in the accent — its direction is not shown before it closes |
| closed level to the euro · without a snapshot, or right after one | grey (`--muted-foreground`) — the key's «senza variazione» |
| to come | clear — the key's «da chiudere» |

The sentence: «Un vetro per mese, da gennaio in cima e in senso orario: sei mesi chiusi in salita, uno in discesa, agosto in corso.» — the counts in words (`describeYearRose`: «un mese chiuso in salita», «due mesi chiusi in discesa», «uno senza variazione» — «un mese senza variazione» when nothing rose or fell —, only the parts that are not zero, then the month in progress). A payload without the series: «Il rosone dell'anno si compone dal primo mese registrato.» The slot: the rose's 100px.

The pure selector is [costumi/vetrata.piece.ts.txt](costumi/vetrata.piece.ts.txt) → `components/costumes/vetrata.piece.ts`; the
component (in the module) only draws its model. The slot is 100px high (`COLOR_THEME_META`, and the scope's `--costume-piece-height`: `__tests__/costumeParts.test.ts` holds them equal).

### 4.6 What else moves

- **The theme's id.** `COLOR_THEMES` gains `'vetrata'` at the end of the list; the init script's lists, Aspetto's swatches and the validation of a stored theme derive from the registry and need no line of their own.
- **The counts in the words.** README.md:138 (the number word of «… selectable color themes» → eleven), `doc/guide/temi.md:3` and `:9` (the theme blocks → twenty-two, the themes → eleven), `doc/guide/temi.md:136` and CLAUDE.md's Themes line name or count the themes: each gains this one (§ 9).

## 5. Constraints and traps

- **The labels of this series never enter the code** (index rule 2).
- **No literal colour under `components/costumes/`** (the scan of `__tests__/costumeParts.test.ts`): a tone the costume needs and no token gives is `--costume-accent`, declared in the scope blocks.
- **Every figure stays Geist Mono**, a digit inside a heading included (`.costume-figure`, `components/ui/heading-text.tsx`); a piece prints its figures in `font-mono`, outside any heading.
- **The faces are `preload: false`** and named only by the scope's properties: a `className` that names one elsewhere fetches it for every theme.
- **The print reset wins**: on paper the costume is the default one; nothing here adds a rule outside the gated section.
- **`selectCostumeYear` (`lib/utils/costumeYear.ts`) is already in the code**: Egeo's session wrote it. `MONTH_NAMES` is `lib/constants/months.ts`'s, capitalised: the sentence lower-cases it.
- **The tile's radius has four values**: `--costume-tile-radius` is `14px 14px 2px 2px`, and nothing derives a single radius from it.
- **2.5px of lead is 1px of border and a 1.5px ring outside it** (`--costume-tile-shadow`): two tiles 16px apart keep 13px between their leads; the costume suites' no-overflow guards run at 390 and on both tablet viewports (a ring outside the box is not layout, but a clipped parent cuts it).
- **The quatrefoil's colours are written in the data URI of each face**: U1's loop does not see inside a URI, X1 does.
- **The icons' hand is 2.5**: a 16px icon carries a 1.67px stroke; a sign that closes up at that weight is ESP-55's to redraw, not a reason to thin the hand.

## 6. Tests per level (each with the mutation that proves it)

| # | File | Asserts | Mutation that must turn it red |
| --- | --- | --- | --- |
| U1 | `__tests__/themeCostume.test.ts` (its loop over `COSTUME_THEMES`) | `vetrata`'s light scope block (`[data-theme="vetrata"] [data-costume-scope]`) declares every one of the sixty-three properties | delete `--costume-icon-join` from the block |
| U2 | `__tests__/costumeParts.test.ts` (its loops) | the module's `piece`, `empty`, `wait` agree with the registry; the wait has five steps within `WAIT_ART_BOX`; no file of `components/costumes/` holds a literal colour | set `waitArt: false` in the registry |
| U3 | `__tests__/costumePieceVetrata.test.ts` (new) | a fixture of December + eight months, the third lower: panes rise, rise, fall, rise ×4, now, open ×4 and the summary «sei mesi chiusi in salita, uno in discesa, agosto in corso»; a month without a snapshot is `level` and so is the one after it; a level month is `level`, and the summary counts them («sei mesi chiusi in salita, uno in discesa, due senza variazione, novembre in corso»); a month after the current one is `open` whatever the payload holds for it; only level months: «due mesi senza variazione, marzo in corso»; January alone: «gennaio in corso»; only falls: «due mesi chiusi in discesa, marzo in corso»; no series: `null` | show the current month's direction (drop the `month.current` line); a second one: return `open` for a level month |
| U4 | `__tests__/costumeVetrata.test.tsx` (new, `dom`) | the module renders: twelve emblems, each an `svg` child with no `oklch(` in its markup; the piece, given a payload built in the test (the shape of `makeOverview` in `__tests__/overviewSummary.test.ts`), is a `section` named «Il rosone dell'anno» with twenty-four panes, the sentence and five keys, «senza variazione» among them; without the series, the sentence «Il rosone dell'anno si compone…»; the absence's art and the wait's five steps render | return `null` from the piece's component |
| U5 | `__tests__/{chartPaletteDistinctness,mutedForegroundContrast,actionColorContrast,themeContrast,themeCostumeContrast,chartColorsContext}.test.ts` (their loops) | green on `vetrata`, both faces: K1–K8 on the costume's ground, eyebrow ink, ornament, accent | set the dark `--costume-ornament` to the lead (`oklch(0.07 0.02 265)`) |
| U6 | `__tests__/colorTheme.test.ts`, `__tests__/aspettoTab.test.tsx` (their loops) | the registry has `vetrata` named «Vetrata»; `isColorTheme('vetrata')` is true; the init script accepts it; Aspetto lists its swatch | rename the id |
| X1 | `e2e/theme.vetrata.spec.ts`, `theme.vetrata.mobile.spec.ts`, `theme.vetrata.tablet.spec.ts` (new) | at 1440, light and dark: the first tile's glass strip (a `background-image` of two layers in light, three in dark — the strip, its lead and, in dark, the deep-blue light), its `border-radius` `14px 14px 2px 2px` and its 1.5px ring; a tile eyebrow at 12px in Cinzel, the verdict heading in Texturina; the header band 20px high, its `background-image` naming the quatrefoil of that face (light `fill='oklch(0.80 0.14 80)'` with `stroke='oklch(0.22 0.02 265)'`, dark `fill='oklch(0.84 0.13 76)'` with `stroke='oklch(0.07 0.02 265)'`); the page's primary button and a sidebar row with `border-radius` `14px 14px 2px 2px`; an emblem in every link of the sidebar and on «Impostazioni» in the account menu (as many as the navigation shows: the Assistente's link follows its flag), each an `svg` without the `lucide` class; on Storico with «Dettaglio» open (`components/history/StoricoDettaglio.tsx`), a recharts bar with a `stroke` that is not `none`; the hero's end mark; a ring's `::before` background not `none`; an icon's computed `stroke-width` `2.5px` (the hand's stroke, in the units of lucide's 24 grid, whatever the icon's box); the piece in its slot, 100px, and `layoutShiftSince` 0 with the module's chunk held; at 390 and on both tablet viewports no piece, no horizontal overflow, the heading in its face | set `--costume-tile-radius` to `var(--radius-2xl)` |
| X2 | `e2e/theme.costume{,.mobile,.tablet,.analisi,.hof}.spec.ts`, `e2e/shell.boot*.spec.ts` (their loops over the registry; the hand-keyed tables read through `rowOf` — `RADII`, `EMBLEM`, `FRAME_RADIUS`, `HEADLINE_SIZE`, the mobile `FRAME` and `DRAWER_RADIUS`, the tablet's `RAIL`, `TAB` and `FRAME` — gain this costume's row, its values the scope block's, measured on the page in this session) | green with `vetrata` among the costumes: the face, the scope, the portalled surfaces, the wait's drawing, the boot without a flash | leave this costume's row out of `RADII` (`rowOf` throws on the loop's turn for it) |

## 7. Guided verification (WORKFLOW.md § 2)

A. `npx tsc --noEmit`, `npm run lint`, Vitest under the three zones, `npx knip`, `npm run build`. Detached:
`npm run perf:build`, `npm run perf:serve`, `npm run perf:budget -- --dist=.next-perf --serve-url=http://localhost:3200`
— no route more than 0.3 KB gz above the starting commit (the estimate; a ceiling that would be crossed follows
doc/guide/velocita.md § Il ratchet e il tetto alzato); the costume's module is a chunk no route loads first; the root CSS grows by this costume's blocks only
(its size before and after goes in the session's notes and in `doc/guide/velocita.md` § Il budget). `npm run mobile:census --
--email=census@example.com` and `npm run mobile:budget`: green (the census runs in the default theme). B. `npx
playwright test e2e/theme e2e/shell.boot e2e/settings e2e/overview`, headless, in the app's Terminal panel. C. **The
comp, side by side**: a throwaway Playwright script on the fixtures opens the Panoramica at 1440 in `vetrata`, light and
dark, and `comp/07-vetrata-panoramica.html` beside it; then, card by card, `comp/07-vetrata-tavola.html` against the app — the emblems in the sidebar and
beside each page's name, a chart of every family (the hero curve, a line, a bar, a ring) with its tooltip open, an
empty tile, the loading skeleton, a dialog, a dropdown, a primary button and the sidebar's rows (the arch of decision 139), the drawer at 390. The rose is checked on the fixtures' account (a year with a falling month) and on a month-old one (one pane framed, the months before it grey, the months after it clear). The 2.5px of lead is checked at 390 on a page of stacked tiles. Each difference from the comp
is either one of § 3's adopted choices or a defect to fix; the list is shown to the owner. D. The impeccable
detector on the Panoramica and on Impostazioni in `vetrata`, both faces. E. A print preview of the Panoramica and of the
Consulente's book, an email preview and the PDF export from `vetrata`: the default costume. F. **The owner, in production
after the PR to `main`**: picks «Vetrata» in Impostazioni › Aspetto on his desktop — the Panoramica
with its piece (it exists from 1440 up) — and on his phone, where no piece is drawn: a second page and a dialog on each, in both faces. G. Throwaway scripts deleted; processes stopped by PID.

## 8. Putting it into service

No rules, no index, no migration, no environment variable.

## 9. Documentation

- `doc/guide/temi-costumi.md` (the costumes' guide since the split of `temi.md`, decision 114) gains «Vetrata»: its ground, frame, faces, band, charts' dress, piece, drawings; its blind spots (the rose prints no figure and the current month shows no direction until it closes; a level month, a month without a snapshot and the one after it are grey glass under «senza variazione» — the last two have no change to read, not a change of zero; the glass of the dress follows the chart slots, so it lightens in dark; the ring has no cuts between its wedges); § Files gains `components/costumes/vetrata.tsx` and `vetrata.piece.ts`; «Suites to run» gains `costumeVetrata`, `costumePieceVetrata`, `e2e/theme.vetrata*`.
- `doc/guide/panoramica.md` — «The costume's piece»: one line for «Il rosone dell'anno» and the data it reads.
- DESIGN.md — by hand, before and after shown in the PR: the sentence that names the themes (line 258 @ a17ae44d: the palette themes, then «Egeo and Orbita are costume themes»; The Costume Rule itself names no costume) gains «Vetrata» with its world in one line; line 146's comment on the radii gains this theme's.
- README.md — the themes' list: «Vetrata» added, the count's number word → «Eleven».
- `doc/guide/temi.md` — the opening note and § Files: the theme blocks → twenty-two, the themes → eleven; the list of themes (line 136 @ a17ae44d) gains Vetrata.
- `doc/guide/velocita.md` — § Il budget: one line with the root CSS's gz size before and after this costume's blocks (no ceiling moves: `perf:budget` counts JavaScript only).
- `Draft Release Temp.md` — prepended: one line for the user on the theme as it looks now (its name, its world, its piece on the Panoramica).
- CLAUDE.md — «Latest» replaced; the Themes line: the theme blocks → twenty-two, Vetrata named among the costumes.
- `doc/esperienza/README.md` § 6 — the row of 54 to `implemented`.

## 10. Declared out of scope

- Vetrata's drawn interface icons (ESP-55): until then every icon is lucide's in Vetrata's hand.
- The seasonal layers (ESP-68, ESP-69), «Cambia tema ogni mese» (ESP-70) and the README's screenshots (ESP-71): their own specs.
- The cuts of lead between a ring's wedges.
- A hover on a pane: the piece opens nothing.

## 11. The prompt that implements it

```
Ciao, in questa sessione vorrei implementare la spec doc/esperienza/ESP-54-temi-vetrata.md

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
  (doc/esperienza/comp/07-vetrata-panoramica.html e 07-vetrata-tavola.html) e i file del dossier
  doc/esperienza/costumi/vetrata.*.txt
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
palette (§ 4.2): i due blocchi nuovi, che aprono il file `costumi/vetrata.css.txt`; i blocchi di
scope copiati da `costumi/vetrata.css.txt` (§ 4.3) con U1 e U5; il modulo copiato da
`costumi/vetrata.tsx.txt` e il selettore da `costumi/vetrata.piece.ts.txt` (§ 4.4, § 4.5) con U2, U3
e U4; ciò che altro si muove (§ 4.6) con gli altri test U del § 6; poi X1 e X2, la misura del § 7.A,
il confronto col comp del § 7.C, i documenti del § 9 (DESIGN.md a mano, prima/dopo) e la riga 54 di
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
Estimated size: M (the code is written in the dossier: `app/globals.css` gains four blocks, 2 new
source files, 3 touched, 2 new Vitest files, 3 new E2E files, 8 documents).
