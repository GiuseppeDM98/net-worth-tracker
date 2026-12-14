# ESP-48 — Temi: Vetta, the costume whole

> Series `doc/esperienza/` (index: [README.md](README.md)). Depends on ESP-39, ESP-40, ESP-41, ESP-42 and ESP-44 (the
> contract: sixty-three scope properties, a lazy module per costume, the piece's slot, the two drawings, the hand of
> the icons). Written on 2026-12-05; every `file:line` is cited @ a17ae44d. Decision **98**: the comp is
> approved whole — [comp/05-vetta-panoramica.html](comp/05-vetta-panoramica.html) and [comp/05-vetta-tavola.html](comp/05-vetta-tavola.html), light first, then «Di notte al rifugio» (dark). The code of § 4 is in three files of
> this dossier, generated from the comp's own data and checked against it: [costumi/vetta.css.txt](costumi/vetta.css.txt),
> [costumi/vetta.tsx.txt](costumi/vetta.tsx.txt), [costumi/vetta.piece.ts.txt](costumi/vetta.piece.ts.txt). Its drawn
> interface icons are ESP-49.

## 1. The problem today (evidence on the code)

- **There is no theme `vetta`.** `COLOR_THEMES` holds eight ids (`lib/constants/colorTheme.ts:17-26`) and `app/globals.css` no block for it. Decisions 76 and 89 add «Vetta»; decision 98 approves its comp whole.
- **Its colours are new too**: a theme's palette is forty tokens in light (`--radius` included) and thirty-nine in dark, the nine chart slots included, and every one is held by a gate (contrast, distance between the chart colours: `doc/guide/temi.md` § Adding a theme).

## 2. Goal and acceptance criteria

1. `vetta` wears the comp's costume in both faces, inside the dashboard and its dialogs: contour lines on the ground, the trail marker's tab on every tile, dialog and tooltip, Barlow Semi Condensed on headings and Barlow Condensed on labels, a full round stroke on every icon, the charts with a flag on the last point. Proof: X1, § 7.C.
2. Its two scope blocks declare the sixty-three properties and every gate that measures a theme is green on it.
   Proof: U1, U5.
3. On the Panoramica at ≥ 1440 it draws its piece, «Il profilo dell'anno»: the year as an altimetric profile, from the base camp of last December to the current month, a flag on the highest month. Below `desktop:` nothing of
   it exists. Proof: U3, U4, X1.
4. An absence carries its drawing beside the words and a wait its five steps: a trail sign still without its words; a path of five stages up to the flag. Proof: U2, U4.
5. The emails, the PDF, a print, the landing and the access pages do not change. Proof: § 7.E.
6. No route's first load grows by more than 0.3 KB gz; the costume's faces are fetched only when a heading or an
   eyebrow paints with them. Proof: § 7.A.
7. «Vetta» is a theme anyone can pick in Impostazioni › Aspetto, on every account type. Proof: U6, X2.

## 3. Decisions

**Owner's.** 98 (the comp, whole); 83 and 88 (the charts in the costume, the drawings beside
the words); the Costume Rule's five limits, kept, and widened by **136** (2026-12-06): a piece may print the year's monthly totals where its approved comp prints them, in whole euros — here last December's total and the year's highest month; a figure a tile prints keeps the tile's rounding.

**Adopted, reversible.**
- The accent is the marker's orange at L 0.60 (the comp's 0.62 reads 2.87:1 on the sidebar's active row; the navigation's emblems wear it there).
- The scale's ticks are drawn under the hero curve only, on its left edge (the comp draws them on the plot's edge): `heroArea` is clipped to the area.
- Bars carry no dark ridge (the comp's card shows one): the dress of a bar is an outline all the way round, never its top alone, and Vetta draws none (`--costume-chart-bar-stroke: none`).
- The comp's solid ground line is drawn under the hero curve only (`heroArea`): the bars keep the chart's own axis, the contract gives a chart no base line.
- The dark ground keeps the contour lines in a pale blue at 12 % (the comp's second card shows the tile only, its note says «il cielo sopra il rifugio, la neve ai tratti»).
- The piece's labels sit on a veil of the card (80 %), so a label never reads through the profile's line; the piece's own ground is the card at 82 %, the comp's.
- With one stop only — a first month, or a January whose December has no snapshot — the piece says «Il profilo dell'anno parte dal secondo mese con uno snapshot.»: one sentence, true in both cases. Without a December the base camp is the first month with a total.
- The profile's name for a reader carries the two months, as the comp's does: «…dal campo base di dicembre, …, alla vetta di agosto, …».
- `--costume-page-generated-fill` is `var(--card)`: the one fill the AI accent is measured on in a costume (K7).
- The ring's ornament sits at 64–74 % of the ring's radius: the comp draws it inside its own, smaller ring; here the free band is 61–77 % (the figure inside, the arcs outside).
- The comp's values are taken as written (sizes in px, colours in oklch); where a colour of the dress equals a token of the theme it is written as that token, so the other face follows without a second declaration — except `--costume-ornament`, written as its oklch literal in each face: the contrast gates (`__tests__/themeCostumeContrast.test.ts`) read it as one.

**Overturned.** Nothing.

## 4. Solution

### 4.1 The registry and the faces

`COLOR_THEMES` gains `'vetta'` (at the end of the list); `COLOR_THEME_META` gains

```ts
  vetta: { name: 'Vetta', description: 'Carta topografica e segnavia', costume: { piece: { height: 104 }, emptyArt: true, waitArt: true } },
```

`contexts/ColorThemeContext.tsx` — the parts' loaders gain `vetta: () => import('@/components/costumes/vetta'),`. `app/layout.tsx`: the import from `next/font/google` gains `Barlow_Semi_Condensed`, `Barlow_Condensed`, and

```ts
// The Vetta costume's heading face: named only by `--costume-heading-font` (doc/guide/temi.md § Il costume).
const barlowSemiCondensed = Barlow_Semi_Condensed({ weight: '600', subsets: ['latin'], variable: '--font-barlow-semi-condensed', preload: false });

// The Vetta costume's label face, a trail sign's: named only by `--costume-eyebrow-font`.
const barlowCondensed = Barlow_Condensed({ weight: '600', subsets: ['latin'], variable: '--font-barlow-condensed', preload: false });
```

with `barlowSemiCondensed.variable` and `barlowCondensed.variable` added to the `<html>` class list beside the other faces. Barlow Semi Condensed: OFL, Jeremy Tribby; Barlow Condensed: OFL, Jeremy Tribby; served by `next/font` from the app's own origin, no new dependency.

### 4.2 The palette

New. The two palette blocks open [costumi/vetta.css.txt](costumi/vetta.css.txt): every token a theme declares (the list of Egeo's block, `app/globals.css:750-791`) in both faces, the nine chart slots included. Pitched here on 2026-12-05 and held by the gates: the floors of contrast (`mutedForegroundContrast`, `themeContrast` — every chart slot at 3:1 on the card included —, `actionColorContrast`, `themeCostumeContrast`) and of distance (`chartPaletteDistinctness`: ΔE00 ≥ 14 between any two slots and from `--muted-foreground`, the lightness bounds, the hue kept across the two faces) — measured with the blocks inserted in `app/globals.css` and the id in the registry, then removed. The comp shows six chart colours: they keep hue and chroma; re-pitched in lightness alone, as the rule of 2026-12-04 has it: slot 3 0.66 → 0.65; the trail-marker orange of the accent 0.62 → 0.60, for 3:1 on the active row of the sidebar. Slots 7–9, which the comp does not show, were found by search inside those floors.

### 4.3 The scope blocks — [costumi/vetta.css.txt](costumi/vetta.css.txt)

The file's four blocks go after the last costume theme's and before the banner «Theme costume» (`app/globals.css:999`). What the sixty-three values draw:

| Part | The dress |
| --- | --- |
| Ground | contour lines, 1px every 38px, round a summit off the top-right corner — a fir green at 26 % in light, a pale blue at 12 % in dark — over `--background` |
| Tile, dialog | radius 6px, the theme's 1px border; a trail marker's tab on the top edge, 20px in: 24 × 4px, orange · white · orange (in dark the white is the foreground) |
| Headings | Barlow Semi Condensed 600, −0.005em, 36px at ≥ 1440; wordmark 20px |
| Eyebrows | Barlow Condensed 600, uppercase, +0.09em, 14px, the marker's rust; the page label 13px, the shell's group labels 11px |
| Band | a map's scale, 8px: a line, a long tick every 60px, a short one every 12px |
| Controls | frame 6px, pill 6px, chip 2px |
| Charts | grid: solid, 1px, the ornament at 24 %; lines round-capped, mitred; the hero curve 1.9 wide over a flat 11 % area; bars without a stroke |
| Ring | three contour lines at 74, 69 and 64 % of the radius, the ornament at 60, 35 and 20 % |
| Tooltip | the card with the marker's tab 12px in, and a 16px shadow of the foreground at 16 % |
| Icons' hand | stroke 2.3, round caps, round joins |

The light block holds all sixty-three; the dark block only what differs (the list's rule, `lib/constants/themeCostume.ts`).

### 4.4 The module — [costumi/vetta.tsx.txt](costumi/vetta.tsx.txt) → `components/costumes/vetta.tsx`

Copied as it is. It holds: the twelve page emblems (the peak with its flag as the fallback and, the same art, as `pages.panoramica`, then hut, stream, compass, rising trail, contour lines, summit cross, folded map, campfire, rucksack, binoculars, ice axe — the second tone is the marker's orange); the hero curve's parts (the scale's ticks on the left edge and the ground line under the curve, and a flag on the last point); the
drawing beside an absence (a trail sign with no words on it, an orange band on its post); the wait's five steps (a path of five stages that fill one after another — the stage just reached is a ring, the ones behind it are full —, the last one the flag); the piece's component. Every paint
is a token of `COSTUME_PAINT`, `chartPaint` or `paintAt`: no literal colour.

### 4.5 The piece — «Il profilo dell'anno»

What it reads: the monthly points of the payload (`sparklineData`) through `selectCostumeYear` (`lib/utils/costumeYear.ts`) — last December's snapshot, then one stop per month of the current year, the current month at its live value. What it draws: the profile from the first stop to the current month over a solid ground line, the months to come as a dotted one; a dashed level at the base camp's height; a flag on the highest stop. It prints two figures: «campo base 161.700 €» and «vetta dell'anno 187.420 €» (whole euros). The words:

| Case | What it shows |
| --- | --- |
| two stops or more | the profile, «campo base {amount}», «vetta dell'anno {amount}» |
| the highest stop IS the first (a year that only fell) | one label: «campo base e vetta dell'anno {amount}» |
| no December snapshot | the profile from the first month with a total; «campo base {amount}» is that month's total |
| fewer than two stops (a first month; a January without its December) | the frame and «Il profilo dell'anno parte dal secondo mese con uno snapshot.» |
| a payload without `sparklineData` (an old cached document) | the frame and the same sentence: the slot never collapses |

The plot is an svg stretched across the piece (`preserveAspectRatio="none"`, non-scaling strokes, 66px high so a unit down is a pixel, as the comp's 84-unit drawing at 1440 is: the ground at 64, the profile between 12 and 56); the labels and the thirteen month names are HTML over it, so no text is ever stretched. The slot: 1 + 10 + 66 + 4 + 14 + 8 + 1 = 104.

The pure selector is [costumi/vetta.piece.ts.txt](costumi/vetta.piece.ts.txt) → `components/costumes/vetta.piece.ts`; the
component (in the module) only draws its model. The slot is 104px high (`COLOR_THEME_META`, and the scope's `--costume-piece-height`: `__tests__/costumeParts.test.ts` holds them equal).

### 4.6 What else moves

- **The theme's id.** `COLOR_THEMES` gains `'vetta'` at the end of the list; the init script's lists, Aspetto's swatches and the validation of a stored theme derive from the registry and need no line of their own.
- **The counts in the words.** README.md:138 («Eight selectable color themes» → nine), `doc/guide/temi.md:3` and `:9` («sixteen theme blocks», «eight themes» → eighteen, nine), `doc/guide/temi.md:136` and CLAUDE.md's Themes line name or count the themes: each gains this one (§ 9).

## 5. Constraints and traps

- **The labels of this series never enter the code** (index rule 2).
- **No literal colour under `components/costumes/`** (the scan of `__tests__/costumeParts.test.ts`): a tone the costume needs and no token gives is `--costume-accent`, declared in the scope blocks.
- **Every figure stays Geist Mono**, a digit inside a heading included (`.costume-figure`, `components/ui/heading-text.tsx`); a piece prints its figures in `font-mono`, outside any heading.
- **The faces are `preload: false`** and named only by the scope's properties: a `className` that names one elsewhere fetches it for every theme.
- **The print reset wins**: on paper the costume is the default one; nothing here adds a rule outside the gated section.
- **`selectCostumeYear` (`lib/utils/costumeYear.ts`) is already in the code**: Egeo's session wrote it. A month with no snapshot is `null` there, never zero.
- **The plot is stretched**: nothing with a shape of its own (a circle, a text) goes inside the svg; the flag is a triangle 12 units wide on a 1200-unit plot and stays a flag at every width.
- **The 14px eyebrows are 6px taller than Default's** (14px on the inherited 1.5 line, 21px for 15px): a tile's header grows; the costume suites' no-overflow guards run at 390 and on both tablet viewports.
- **White is a literal in the light tab** (`oklch(1 0 0)`): the dark block declares its own tile image with `var(--foreground)`.

## 6. Tests per level (each with the mutation that proves it)

| # | File | Asserts | Mutation that must turn it red |
| --- | --- | --- | --- |
| U1 | `__tests__/themeCostume.test.ts` (its loop over `COSTUME_THEMES`) | `vetta`'s light scope block (`[data-theme="vetta"] [data-costume-scope]`) declares every one of the sixty-three properties | delete `--costume-icon-join` from the block |
| U2 | `__tests__/costumeParts.test.ts` (its loops) | the module's `piece`, `empty`, `wait` agree with the registry; the wait has five steps within `WAIT_ART_BOX`; no file of `components/costumes/` holds a literal colour | set `waitArt: false` in the registry |
| U3 | `__tests__/costumePieceVetta.test.ts` (new) | a fixture of December + eight months: nine stops, `base` the December, `peak` the highest and the earliest on a tie; a month without a snapshot is skipped, not zero; no December: the first stop is the first month; one stop: `null`; a payload without `sparklineData`: `null` | take the LAST stop on a tie (`>=`) |
| U4 | `__tests__/costumeVetta.test.tsx` (new, `dom`) | the module renders: twelve emblems, each an `svg` child with no `oklch(` in its markup; the piece, given a payload built in the test (the shape of `makeOverview` in `__tests__/overviewSummary.test.ts`), is a `section` named «Il profilo dell'anno» printing «campo base» and «vetta dell'anno» once each, thirteen month names, and its `role="img"` named with the base's and the peak's months; with one stop, the sentence; the absence's art and the wait's five steps render | return `null` from `YearProfilePiece` |
| U5 | `__tests__/{chartPaletteDistinctness,mutedForegroundContrast,actionColorContrast,themeContrast,themeCostumeContrast,chartColorsContext}.test.ts` (their loops) | green on `vetta`, both faces: K1–K8 on the costume's ground, eyebrow ink, ornament, accent | set the light `--costume-eyebrow-color` to `oklch(0.62 0.14 42)` |
| U6 | `__tests__/colorTheme.test.ts`, `__tests__/aspettoTab.test.tsx` (their loops) | the registry has `vetta` named «Vetta»; `isColorTheme('vetta')` is true; the init script accepts it; Aspetto lists its swatch | rename the id |
| X1 | `e2e/theme.vetta.spec.ts`, `theme.vetta.mobile.spec.ts`, `theme.vetta.tablet.spec.ts` (new) | at 1440, light and dark: the first tile's tab (its `background-image` holds three stops) and 6px radius; a tile eyebrow at 14px in Barlow Condensed, the verdict heading in Barlow Semi Condensed; the header band 8px high; an emblem in every link of the sidebar and on «Impostazioni» in the account menu (as many as the navigation shows: the Assistente's link follows its flag), each an `svg` without the `lucide` class; the hero's end mark; a ring's `::before` background not `none`; an icon's computed `stroke-width` `2.3px` (the hand's stroke, in the units of lucide's 24 grid, whatever the icon's box); after `document.fonts.ready` a `Barlow Semi Condensed` and a `Barlow Condensed` face are `loaded` on `/dashboard` in `vetta`, and none of either family in Default; the piece in its slot, 104px, and `layoutShiftSince` 0 with the module's chunk held; at 390 and on both tablet viewports no piece, no horizontal overflow, the heading in its face | drop `--costume-eyebrow-font` back to the heading face |
| X2 | `e2e/theme.costume{,.mobile,.tablet,.analisi,.hof}.spec.ts`, `e2e/shell.boot*.spec.ts` (their loops over the registry; the hand-keyed tables read through `rowOf` — `RADII`, `EMBLEM`, `FRAME_RADIUS`, `HEADLINE_SIZE`, the mobile `FRAME` and `DRAWER_RADIUS`, the tablet's `RAIL`, `TAB` and `FRAME` — gain this costume's row, its values the scope block's, measured on the page in this session) | green with `vetta` among the costumes: the face, the scope, the portalled surfaces, the wait's drawing, the boot without a flash | leave this costume's row out of `RADII` (`rowOf` throws on the loop's turn for it) |

## 7. Guided verification (WORKFLOW.md § 2)

A. `npx tsc --noEmit`, `npm run lint`, Vitest under the three zones, `npx knip`, `npm run build`. Detached:
`npm run perf:build`, `npm run perf:serve`, `npm run perf:budget -- --dist=.next-perf --serve-url=http://localhost:3200`
— no route more than 0.3 KB gz above the starting commit (the estimate; a ceiling that would be crossed follows
doc/guide/velocita.md § Il ratchet e il tetto alzato); the costume's module is a chunk no route loads first; the root CSS grows by this costume's blocks only
(its size before and after goes in the session's notes and in `doc/guide/velocita.md` § Il budget). `npm run mobile:census --
--email=census@example.com` and `npm run mobile:budget`: green (the census runs in the default theme). B. `npx
playwright test e2e/theme e2e/shell.boot e2e/settings e2e/overview`, headless, in the app's Terminal panel. C. **The
comp, side by side**: a throwaway Playwright script on the fixtures opens the Panoramica at 1440 in `vetta`, light and
dark, and `comp/05-vetta-panoramica.html` beside it; then, card by card, `comp/05-vetta-tavola.html` against the app — the emblems in the sidebar and
beside each page's name, a chart of every family (the hero curve, a line, a bar, a ring) with its tooltip open, an
empty tile, the loading skeleton, a dialog, a dropdown, the drawer at 390. The contour lines are checked on the Panoramica in both faces; the piece is checked on the fixtures' account and on a month-old one (one stop: the sentence). Each difference from the comp
is either one of § 3's adopted choices or a defect to fix; the list is shown to the owner. D. The impeccable
detector on the Panoramica and on Impostazioni in `vetta`, both faces. E. A print preview of the Panoramica and of the
Consulente's book, an email preview and the PDF export from `vetta`: the default costume. F. **The owner, in production
after the PR to `main`**: picks «Vetta» in Impostazioni › Aspetto on his desktop — the Panoramica
with its piece (it exists from 1440 up) — and on his phone, where no piece is drawn: a second page and a dialog on each, in both faces. G. Throwaway scripts deleted; processes stopped by PID.

## 8. Putting it into service

No rules, no index, no migration, no environment variable.

## 9. Documentation

- `doc/guide/temi-costumi.md` (the costumes' guide since the split of `temi.md`, decision 114) gains «Vetta»: its ground, frame, faces, band, charts' dress, piece, drawings; its blind spots (the ticks live under the curve only; the piece prints two amounts the tiles do not (last December's total, the year's highest month); a first month shows a sentence, not a profile); § Files gains `components/costumes/vetta.tsx` and `vetta.piece.ts`; «Suites to run» gains `costumeVetta`, `costumePieceVetta`, `e2e/theme.vetta*`.
- `doc/guide/panoramica.md` — «The costume's piece»: one line for «Il profilo dell'anno» and the data it reads.
- DESIGN.md — by hand, before and after shown in the PR: the sentence that names the themes (line 258 @ a17ae44d: the palette themes, then «Egeo and Orbita are costume themes»; The Costume Rule itself names no costume) gains «Vetta» with its world in one line; line 146's comment on the radii gains this theme's. The Costume Rule (363) is widened as decision 136 says: «a piece of its own, drawn from figures its tiles print, each with the tile's rounding» gains «, or from the year's own monthly totals where the costume's approved comp prints them, in whole euros».
- README.md — the themes' list: «Vetta» added, the count «Eight» → «Nine».
- `doc/guide/temi.md` — the opening note and § Files: «sixteen theme blocks» → «eighteen», «eight themes» → «nine»; the list of themes (line 136 @ a17ae44d) gains Vetta.
- `doc/guide/velocita.md` — § Il budget: one line with the root CSS's gz size before and after this costume's blocks (no ceiling moves: `perf:budget` counts JavaScript only).
- `Draft Release Temp.md` — prepended: one line for the user on the theme as it looks now (its name, its world, its piece on the Panoramica).
- CLAUDE.md — «Latest» replaced; the Themes line: «sixteen theme blocks» → «eighteen», Vetta named among the costumes.
- `doc/esperienza/README.md` § 6 — the row of 48 to `implemented`.

## 10. Declared out of scope

- Vetta's drawn interface icons (ESP-49): until then every icon is lucide's in Vetta's hand.
- The seasonal layers (ESP-68, ESP-69), «Cambia tema ogni mese» (ESP-70) and the README's screenshots (ESP-71): their own specs.
- A ridge on bars.
- A hover on the profile: the piece opens nothing.

## 11. The prompt that implements it

```
Ciao, in questa sessione vorrei implementare la spec doc/esperienza/ESP-48-temi-vetta.md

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
  (doc/esperienza/comp/05-vetta-panoramica.html e 05-vetta-tavola.html) e i file del dossier
  doc/esperienza/costumi/vetta.*.txt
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
palette (§ 4.2): i due blocchi nuovi, che aprono il file `costumi/vetta.css.txt`; i blocchi di scope
copiati da `costumi/vetta.css.txt` (§ 4.3) con U1 e U5; il modulo copiato da `costumi/vetta.tsx.txt`
e il selettore da `costumi/vetta.piece.ts.txt` (§ 4.4, § 4.5) con U2, U3 e U4; ciò che altro si
muove (§ 4.6) con gli altri test U del § 6; poi X1 e X2, la misura del § 7.A, il confronto col comp
del § 7.C, i documenti del § 9 (DESIGN.md a mano, prima/dopo) e la riga 48 di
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
