# ESP-50 — Temi: Velluto, the costume whole

> Series `doc/esperienza/` (index: [README.md](README.md)). Depends on ESP-39, ESP-40, ESP-41 and ESP-42 (the
> contract: sixty-three scope properties, a lazy module per costume, the piece's slot, the two drawings, the hand of
> the icons). Written on 2026-12-05; every `file:line` is cited @ a17ae44d. Decision **102**: the comp is
> approved whole — [comp/09-velluto-panoramica.html](comp/09-velluto-panoramica.html) and [comp/09-velluto-tavola.html](comp/09-velluto-tavola.html), light first, then «A luci spente» (dark). The code of § 4 is in three files of
> this dossier, generated from the comp's own data and checked against it: [costumi/elegant-luxury.css.txt](costumi/elegant-luxury.css.txt),
> [costumi/elegant-luxury.tsx.txt](costumi/elegant-luxury.tsx.txt), [costumi/elegant-luxury.piece.ts.txt](costumi/elegant-luxury.piece.ts.txt). Its drawn
> interface icons are ESP-51.

## 1. The problem today (evidence on the code)

- **`elegant-luxury` is a palette theme: colours and a radius.** `COLOR_THEME_META` says `costume: null` and names it «Elegant Luxury» (`lib/constants/colorTheme.ts:49`); its two blocks in `app/globals.css` (577–659) hold the tokens and nothing else. Decision 79 makes it a whole costume, decision 90 gives it an Italian name and keeps its colours.
- **Its palette was never measured as a costume's.** The costume gates (`__tests__/themeCostumeContrast.test.ts`: the signs at 4.5:1 on the card, the page and the pill; the ON track at 3:1; the navigation's glyph at 3:1 on the active row) run over `COSTUME_THEMES` only, and two of today's `elegant-luxury` tokens fail them. Decision 111 takes the smallest re-pitch that turns them green (§ 4.2).
- **Nothing of the comp exists**: no face for its headings, no ground, no frame, no band, no emblem, no piece, no drawing beside an absence or in a wait; its charts are Default's in other colours.

## 2. Goal and acceptance criteria

1. `elegant-luxury` wears the comp's costume in both faces, inside the dashboard and its dialogs: the striped wallpaper on the ground, a gilt frame with its frieze on every tile and dialog, Bodoni Moda on headings and labels, a thin round stroke on every icon, the charts on a gold-thread grid with a pearl on the last point. Proof: X1, § 7.C.
2. Its two scope blocks declare the sixty-three properties and every gate that measures a theme is green on it.
   Proof: U1, U5.
3. On the Panoramica at ≥ 1440 it draws its piece, «La platea»: one hundred seats, one per hundredth of the net worth, each in its asset class's colour, and the count per class in words. Below `desktop:` nothing of
   it exists. Proof: U3, U4, X1.
4. An absence carries its drawing beside the words and a wait its five steps: the curtain open on a music stand still empty; five footlights that light one after another. Proof: U2, U4.
5. The emails, the PDF, a print, the landing and the access pages do not change — but for § 4.2's re-pitched tokens,
   which are the palette's and read wherever the theme is. Proof: § 7.E.
6. No route's first load grows by more than 0.3 KB gz; the costume's faces are fetched only when a heading or an
   eyebrow paints with them. Proof: § 7.A.
7. The theme is called «Velluto»; its stored id stays `elegant-luxury`, so nobody loses the theme they picked. Proof: U6.

## 3. Decisions

**Owner's.** 102 (the comp, whole); 79 and 90 (a palette theme becomes a costume, with an Italian name and its id); 111 (the smallest re-pitch of the palette the costume gates ask); 83 and 88 (the charts in the costume, the drawings beside
the words); the Costume Rule's five limits, kept; **137** (2026-12-06): the seats, like the Composizione's ring, are coloured by CLASS, the app's map — the comp colours them by position in the list: a difference from the comp, declared; **144** (2026-12-06): the dark `--sidebar-accent` changes in lightness only, and `--sidebar-accent-foreground` stays what it is.

**Adopted, reversible.**
- `--costume-ornament` is the emblems' first tone — the theme's red in light, gold in dark — and `--costume-accent` the second: gilt in light, a lighter red in dark. The comp's brighter gold (`oklch(0.76 0.105 85)`) is a literal of the dress (ground, frieze, band, pearls, grid, tooltip): it is the same in both faces.
- In the drawings (the stage line of the piece, the pearl, the footlights) the comp's bright gold is the accent: a drawing has no literal.
- The frame of a tile is `--costume-tile-border-color`; the theme's `--border` stays what it is for rows, inputs and chips.
- Bars carry no gold cap (the comp gilds their top): the cap becomes the bar's outline, the dress a bar has — `--costume-chart-bar-stroke: oklch(0.76 0.105 85)`, 1px.
- The tooltip's border is the tile's gilt frame (`--costume-tip-border: 1px solid var(--costume-tile-border-color)`), as the comp draws it.
- Bodoni Moda is loaded with its optical-size axis (the whole weight range in one file): the 40px heading takes its display cut and the 11.5px eyebrow its text cut, as in the comp.
- The dark ground keeps the wallpaper with the thread at 16 % (the comp's second card shows a tile only).
- The pearls are twenty-four dots drawn as gradients, one layer each: a ring's ornament is an image.
- The band is 12px with its line inside (the comp: 12px under a 1px line).
- `--costume-page-generated-fill` is `var(--card)`: the one fill the AI accent is measured on in a costume (K7).
- The ring's ornament sits at 69 % of the ring's radius: the comp draws it inside its own, smaller ring; here the free band is 61–77 % (the figure inside, the arcs outside).
- The comp's values are taken as written (sizes in px, colours in oklch); where a colour of the dress equals a token of the theme it is written as that token, so the other face follows without a second declaration — except `--costume-ornament`, and `--costume-eyebrow-color`, written as oklch literals in each face (the light ones equal `--primary`): the contrast gates (`__tests__/themeCostumeContrast.test.ts`) read them as such.

**Overturned.** Nothing.

## 4. Solution

### 4.1 The registry and the faces

`COLOR_THEME_META['elegant-luxury']` becomes

```ts
  'elegant-luxury': { name: 'Velluto', description: 'Sala di teatro, velluto e oro', costume: { piece: { height: 92 }, emptyArt: true, waitArt: true } },
```

`contexts/ColorThemeContext.tsx` — the parts' loaders gain `'elegant-luxury': () => import('@/components/costumes/elegant-luxury'),`. `app/layout.tsx`: the import from `next/font/google` gains `Bodoni_Moda`, and

```ts
// The Velluto costume's face, a playbill's: named only by `--costume-heading-font` (doc/guide/temi.md § Il costume).
const bodoniModa = Bodoni_Moda({ axes: ['opsz'], subsets: ['latin'], variable: '--font-bodoni-moda', preload: false });
```

with `bodoniModa.variable` added to the `<html>` class list beside the other faces. Bodoni Moda: OFL, Indestructible Type; served by `next/font` from the app's own origin, no new dependency.

### 4.2 The palette

The two blocks of `app/globals.css` (577–659) keep every token and every chart slot but these (decision 111, which amends decision 90's «the colours do not change»: the smallest re-pitch the costume gates ask, a sign's lightness first):

| Face | Token | Today | Becomes | Why |
| --- | --- | --- | --- | --- |
| dark | `--primary` | `oklch(0.5054 0.1905 27.5181)` | `oklch(0.565 0.1905 27.5181)` | the ON track at 3:1 on the card (K5) |
| dark | `--sidebar-accent` | `oklch(0.5553 0.1455 48.9975)` | `oklch(0.42 0.1455 48.9975)` | the lightness that brings the navigation's second tone (`--costume-accent`, `oklch(0.7 0.15 25)`) to 3:1 on the active row (K8): 3.12:1 at 0.42, 3.00 at 0.43, 1.76 today — hue and chroma kept (decision 144) |

The first row was measured on 2026-12-05 with its value written into the file, and the file restored. The second is computed on 2026-12-06 (WCAG contrast, sRGB): U5 measures it with the gate, and a K8 still red at 0.42 stops the session (§ 11) — the value is the owner's to move. The costume's own tones live in the scope only (`--costume-ornament`, `--costume-eyebrow-color`, `--costume-accent`).

### 4.3 The scope blocks — [costumi/elegant-luxury.css.txt](costumi/elegant-luxury.css.txt)

The file's two blocks go right after the theme's two palette blocks, under the comment they open with. What the sixty-three values draw:

| Part | The dress |
| --- | --- |
| Ground | a wallpaper of stripes 44px wide: a gold thread (26 % in light, 16 % in dark) between them, a faint tint on every other one — over `--background` |
| Tile, dialog | radius 6px; a 1px gilt frame (`--costume-tile-border-color`, lighter in light, darker in dark); a gold frieze 72 × 3px in the middle of the top edge; in light a soft shadow of the primary under the tile |
| Headings | Bodoni Moda 500, −0.012em, 40px at ≥ 1440; wordmark 21px |
| Eyebrows | Bodoni Moda 600, uppercase, +0.18em, 11.5px — the theme's red in light, gold in dark; the page label 13px, the shell's group labels 11px |
| Band | a festoon, 12px: a gold line and its scallops, one every 24px |
| Controls | frame 6px, pill 3px, chip 3px; a primary button wears a gold thread round it |
| Charts | grid: solid, 1px, gold at 45 %; lines round-capped, round-joined; the hero curve 1.7 wide over a flat 11 % area; bars outlined in gold, 1px |
| Ring | twenty-four gold pearls of 2.5px at 69 % of the radius |
| Tooltip | the card inside a gold thread 3px in, the tile's gilt border, and a shadow of the primary |
| Icons' hand | stroke 1.35, round caps, round joins |

The light block holds all sixty-three; the dark block only what differs (the list's rule, `lib/constants/themeCostume.ts`).

### 4.4 The module — [costumi/elegant-luxury.tsx.txt](costumi/elegant-luxury.tsx.txt) → `components/costumes/elegant-luxury.tsx`

Copied as it is. It holds: the twelve page emblems (the curtain as the fallback and, the same art, as `pages.panoramica`, then casket, ticket, opera glasses, rising notes, metronome, rosette, stalls, candelabrum, pocket watch, prompter's box, tuning fork — the second tone is the gilt); the hero curve's parts (a base line in the ornament under the curve, and a pearl on the last point); the
drawing beside an absence (the curtain open on a music stand with nothing on it); the wait's five steps (five footlights on the stage's edge that light one after another); the piece's component. Every paint
is a token of `COSTUME_PAINT`, `chartPaint` or `paintAt`: no literal colour.

### 4.5 The piece — «La platea»

What it reads: `overview.charts.assetClassData` — the Composizione tile's own rows (`prepareAssetClassDistributionData`, `lib/services/chartService.ts:42`: one per class, largest first, each with its raw `assetClass`). What it draws: a hundred seats in five rows of twenty, an aisle in the middle, bowed towards a gilt stage line; each seat takes its class's chart colour (`ASSET_CLASS_CHART_INDEX` + 1, the slot the ring of the Composizione uses; a class without an index — none of today's eight — takes slot 9 here, where the ring falls back to slot 1). Beside it the label «La platea» and one sentence, the counts in Geist Mono:

| Case | What it shows |
| --- | --- |
| one class or more worth something | the hundred seats and «Cento poltrone, una per ogni centesimo del patrimonio: 58 alle azioni, 18 alle obbligazioni, 12 alla liquidità, 7 agli immobili, 3 alle criptovalute, 2 alle materie prime.» |
| a class whose largest-remainder share comes to zero seats | it has no seat and is not named |
| a class its debts outweigh (value ≤ 0) | it takes no part: the shares are of the classes worth more than zero |
| nothing held | no slot (`hasCostumePiece` is false): nothing is drawn; the component's own sentence, «La platea si riempie col primo asset registrato.», answers only a `null` model, which the slot never hands it |

The seats are shared by largest remainders (whole parts first, then one seat each to the largest fractions, the larger class first on a tie): they always add up to a hundred, where rounding each share would give 99 or 101. The class's words («alle azioni», «agli immobili»…) are a table in the selector, by the raw class; a class the table does not know reads «a» and its label in lower case. The svg's name carries the same counts for a screen reader. The slot: the svg's 92px.

The pure selector is [costumi/elegant-luxury.piece.ts.txt](costumi/elegant-luxury.piece.ts.txt) → `components/costumes/elegant-luxury.piece.ts`; the
component (in the module) only draws its model. The slot is 92px high (`COLOR_THEME_META`, and the scope's `--costume-piece-height`: `__tests__/costumeParts.test.ts` holds them equal).

### 4.6 What else moves

- **The name.** «Elegant Luxury» → «Velluto» in the registry only: Aspetto's swatch and the settings' sentence (`describeColorTheme`) read it from there. `__tests__/settingsNarrative.test.ts:1040` passes a name of its own and does not change.
- **The neutrality baseline.** `e2e/themeNeutral.baseline.json` loses the keys `elegant-luxury·light` and `elegant-luxury·dark` under every page of both viewports: the suite measures palette themes, and `elegant-luxury` is no longer one. Nothing in the suite counts the baseline's keys on 2026-12-06 (`e2e/themeNeutral.ts:173-175` loops the registry, `:238-240` reads the baseline by key), so a key left behind would pass unseen: `describeThemeNeutrality` gains one test per viewport, «the baseline holds the palette themes and no other» — for every path of `PAGES`, the sorted keys of the baseline equal the sorted keys of `PALETTE_THEMES` × `MODES` (`THEME_MODE_KEY`); it is skipped while `THEME_NEUTRAL_RECORD=1`. The four later costumes that leave the palette themes (Gettone, Tramonto, Notturno, Neon) are held by it.
- **The words that list the palette themes.** DESIGN.md:258 and README.md:138 name «Elegant Luxury» among the palette themes: it moves to the costumes, by hand (§ 9).

## 5. Constraints and traps

- **The labels of this series never enter the code** (index rule 2).
- **No literal colour under `components/costumes/`** (the scan of `__tests__/costumeParts.test.ts`): a tone the costume needs and no token gives is `--costume-accent`, declared in the scope blocks.
- **Every figure stays Geist Mono**, a digit inside a heading included (`.costume-figure`, `components/ui/heading-text.tsx`); a piece prints its figures in `font-mono`, outside any heading.
- **The faces are `preload: false`** and named only by the scope's properties: a `className` that names one elsewhere fetches it for every theme.
- **The print reset wins**: on paper the costume is the default one; nothing here adds a rule outside the gated section.
- **§ 4.2's tokens are the palette's, not the costume's**: they are edited in the theme's two palette blocks and nowhere else; no other token of those blocks is touched, and no value is «improved» beyond the table (decision 111 is the smallest re-pitch).
- **The module never names `COSTUME_PAINT.primary`**: this theme's dark `--primary` reads under 3:1 on the sidebar's active row, and K8 measures `--primary` there only for a module that paints with it (`__tests__/themeCostumeContrast.test.ts`). The drawings' first tone is the ornament.
- **The hundred seats must add up**: never round a share on its own. The selector is the only place that counts.
- **A seat's colour is the class's chart slot**, the one `ASSET_CLASS_CHART_INDEX` gives the Composizione's ring: never the position in the list.
- **Bodoni Moda's hairlines are thin at 11.5px**: the eyebrow is weight 600 and the gate measures its ink at 4.5:1; do not lighten either.
- **The 40px heading is the widest of the series' serif faces**: the costume suites' no-overflow guards run at 390 and on both tablet viewports.

## 6. Tests per level (each with the mutation that proves it)

| # | File | Asserts | Mutation that must turn it red |
| --- | --- | --- | --- |
| U1 | `__tests__/themeCostume.test.ts` (its loop over `COSTUME_THEMES`) | `elegant-luxury`'s light scope block (`[data-theme="elegant-luxury"] [data-costume-scope]`) declares every one of the sixty-three properties | delete `--costume-icon-join` from the block |
| U2 | `__tests__/costumeParts.test.ts` (its loops) | the module's `piece`, `empty`, `wait` agree with the registry; the wait has five steps within `WAIT_ART_BOX`; no file of `components/costumes/` holds a literal colour | set `waitArt: false` in the registry |
| U3 | `__tests__/costumePieceElegantLuxury.test.ts` (new) | six classes at 57.6 / 18.4 / 12.3 / 6.9 / 2.9 / 1.9 % give 58, 18, 12, 7, 3, 2 and a hundred slots in that order; three classes at a third each give 34, 33, 33 (the first on the tie); two classes at 59.7 and 40 % and a third at 0.3 % give 60 and 40 and no row for the third; a class with a negative value takes no part and the others still fill a hundred; no class: `null`; an unknown class reads «a …» and takes slot 9 | round each share (`Math.round`) instead of sharing the remainders |
| U4 | `__tests__/costumeElegantLuxury.test.tsx` (new, `dom`) | the module renders: twelve emblems, each an `svg` child with no `oklch(` in its markup; the piece, given a payload built in the test (the shape of `makeOverview` in `__tests__/overviewSummary.test.ts`), is a `section` named «La platea» with one hundred `rect`, the sentence with a count per class in `font-mono`; with a `null` model, the sentence «La platea si riempie…»; the absence's art and the wait's five steps render | return `null` from the piece's component |
| U5 | `__tests__/{chartPaletteDistinctness,mutedForegroundContrast,actionColorContrast,themeContrast,themeCostumeContrast,chartColorsContext}.test.ts` (their loops) | green on `elegant-luxury`, both faces: K1–K8 on the costume's ground, eyebrow ink, ornament, accent | put the dark `--primary` back to `oklch(0.5054 0.1905 27.5181)` (K5: the ON track under 3:1 on the card) |
| U6 | `__tests__/colorTheme.test.ts`, `__tests__/aspettoTab.test.tsx` (their loops) | the registry names `elegant-luxury` «Velluto» with a costume; a stored `elegant-luxury` still resolves to it; no test names «Elegant Luxury» | rename the id |
| U7 | `e2e/themeNeutral.baseline.json`, `e2e/themeNeutral.ts` | the keys `elegant-luxury·light` and `elegant-luxury·dark` are deleted from every page of both viewports of the baseline (the neutrality suite reads the palette themes from the registry and no longer visits `elegant-luxury`); the new test «the baseline holds the palette themes and no other» (§ 4, The neutrality baseline) is green on both viewports | leave one `elegant-luxury·dark` key in the file |
| X1 | `e2e/theme.elegant-luxury.spec.ts`, `theme.elegant-luxury.mobile.spec.ts`, `theme.elegant-luxury.tablet.spec.ts` (new) | at 1440, light and dark: the first tile's frieze (a `background-image`), its gilt `border-color` and 6px radius; a tile eyebrow at 11.5px in Bodoni Moda, the verdict heading in Bodoni Moda; the header band 12px high; an emblem in every link of the sidebar and on «Impostazioni» in the account menu (as many as the navigation shows: the Assistente's link follows its flag), each an `svg` without the `lucide` class; the hero's end mark; a ring's `::before` background not `none`; an icon's computed `stroke-width` `1.35px` (the hand's stroke, in the units of lucide's 24 grid, whatever the icon's box); the piece in its slot, 92px, and `layoutShiftSince` 0 with the module's chunk held; at 390 and on both tablet viewports no piece, no horizontal overflow, the heading in its face | drop `--costume-tile-border-color` back to `var(--border)` |
| X2 | `e2e/theme.costume{,.mobile,.tablet,.analisi,.hof}.spec.ts`, `e2e/shell.boot*.spec.ts` (their loops over the registry; the hand-keyed tables read through `rowOf` — `RADII`, `EMBLEM`, `FRAME_RADIUS`, `HEADLINE_SIZE`, the mobile `FRAME` and `DRAWER_RADIUS`, the tablet's `RAIL`, `TAB` and `FRAME` — gain this costume's row, its values the scope block's, measured on the page in this session) | green with `elegant-luxury` among the costumes: the face, the scope, the portalled surfaces, the wait's drawing, the boot without a flash | leave this costume's row out of `RADII` (`rowOf` throws on the loop's turn for it) |

## 7. Guided verification (WORKFLOW.md § 2)

A. `npx tsc --noEmit`, `npm run lint`, Vitest under the three zones, `npx knip`, `npm run build`. Detached:
`npm run perf:build`, `npm run perf:serve`, `npm run perf:budget -- --dist=.next-perf --serve-url=http://localhost:3200`
— no route more than 0.3 KB gz above the starting commit (the estimate; a ceiling that would be crossed follows
doc/guide/velocita.md § Il ratchet e il tetto alzato); the costume's module is a chunk no route loads first; the root CSS grows by this costume's blocks only
(its size before and after goes in the session's notes and in `doc/guide/velocita.md` § Il budget). `npm run mobile:census --
--email=census@example.com` and `npm run mobile:budget`: green (the census runs in the default theme). B. `npx
playwright test e2e/theme e2e/shell.boot e2e/settings e2e/overview`, headless, in the app's Terminal panel. C. **The
comp, side by side**: a throwaway Playwright script on the fixtures opens the Panoramica at 1440 in `elegant-luxury`, light and
dark, and `comp/09-velluto-panoramica.html` beside it; then, card by card, `comp/09-velluto-tavola.html` against the app — the emblems in the sidebar and
beside each page's name, a chart of every family (the hero curve, a line, a bar, a ring) with its tooltip open, an
empty tile, the loading skeleton, a dialog, a dropdown, the drawer at 390. The piece is checked on the fixtures' account (its counts against the Composizione tile's percentages); on an empty account the Panoramica has no slot at all. Each difference from the comp
is either one of § 3's adopted choices or a defect to fix; the list is shown to the owner. D. The impeccable
detector on the Panoramica and on Impostazioni in `elegant-luxury`, both faces. E. A print preview of the Panoramica and of the
Consulente's book, an email preview and the PDF export from `elegant-luxury`: the default costume. F. **The owner, in production
after the PR to `main`**: picks «Velluto» in Impostazioni › Aspetto on his desktop — the Panoramica
with its piece (it exists from 1440 up) — and on his phone, where no piece is drawn: a second page and a dialog on each, in both faces. G. Throwaway scripts deleted; processes stopped by PID.

## 8. Putting it into service

No rules, no index, no migration, no environment variable. The stored id `elegant-luxury` does not change: an account that picked «Elegant Luxury» opens in «Velluto».

## 9. Documentation

- `doc/guide/temi-costumi.md` (the costumes' guide since the split of `temi.md`, decision 114) gains «Velluto»: its ground, frame, faces, band, charts' dress, piece, drawings; its blind spots (the seats are hundredths of the classes worth more than zero, by largest remainders: a count can differ by one from the Composizione's rounded percentage, and by more when a class its debts outweigh lowers the total the Composizione divides by; a class whose largest-remainder share comes to zero seats is not named; the seats are coloured by class, where the comp colours them by position; the gold of the dress is a literal and does not follow the palette); § Files gains `components/costumes/elegant-luxury.tsx` and `elegant-luxury.piece.ts`; «Suites to run» gains `costumeElegantLuxury`, `costumePieceElegantLuxury`, `e2e/theme.elegant-luxury*`.
- `doc/guide/panoramica.md` — «The costume's piece»: one line for «La platea» and the data it reads.
- DESIGN.md — by hand, before and after shown in the PR: the sentence that names the themes (line 258 @ a17ae44d: the palette themes, then «Egeo and Orbita are costume themes»; The Costume Rule itself names no costume) gains «Velluto» with its world in one line; in the same sentence the palette themes' count drops by one and their list loses «Elegant Luxury»; line 146's comment on the radii gains this theme's.
- README.md — the themes' list: «Elegant Luxury» → «Velluto».
- The old name, wherever the documents write it: «Elegant Luxury» → «Velluto» in DESIGN.md (by hand, before and after shown in the PR), in `doc/guide/temi.md` and in the guides that name the theme; `.impeccable/design.json`'s copies follow DESIGN.md (script-checked, never rewritten whole). At the end `grep -rn "Elegant Luxury" DESIGN.md README.md doc/guide .impeccable/design.json` finds the old name only in a sentence that tells the renaming.
- `doc/guide/velocita.md` — § Il budget: one line with the root CSS's gz size before and after this costume's blocks (no ceiling moves: `perf:budget` counts JavaScript only).
- `Draft Release Temp.md` — prepended: one line for the user on the theme as it looks now (its name, its world, its piece on the Panoramica).
- CLAUDE.md — «Latest» replaced; the Themes line: Velluto named among the costumes.
- `e2e/themeNeutral.ts`, `e2e/theme.neutral.spec.ts` — their header comments count the palette themes from the registry («every palette theme × two modes»), no number written.
- `doc/esperienza/README.md` § 6 — the row of 50 to `implemented`.

## 10. Declared out of scope

- Velluto's drawn interface icons (ESP-51): until then every icon is lucide's in Velluto's hand.
- The seasonal layers (ESP-68, ESP-69), «Cambia tema ogni mese» (ESP-70) and the README's screenshots (ESP-71): their own specs.
- A gold cap on the bars' top alone.
- A hover on a seat: the piece opens nothing.

## 11. The prompt that implements it

```
Ciao, in questa sessione vorrei implementare la spec doc/esperienza/ESP-50-temi-velluto.md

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
  (doc/esperienza/comp/09-velluto-panoramica.html e 09-velluto-tavola.html) e i file del dossier
  doc/esperienza/costumi/elegant-luxury.*.txt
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
`costumi/elegant-luxury.css.txt` (§ 4.3) con U1 e U5; il modulo copiato da
`costumi/elegant-luxury.tsx.txt` e il selettore da `costumi/elegant-luxury.piece.ts.txt` (§ 4.4, §
4.5) con U2, U3 e U4; ciò che altro si muove (§ 4.6) con gli altri test U del § 6; poi X1 e X2, la
misura del § 7.A, il confronto col comp del § 7.C, i documenti del § 9 (DESIGN.md a mano,
prima/dopo) e la riga 50 di doc/esperienza/README.md § 6 a `implemented`. OGNI test del § 6 va visto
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
E2E files, 9 documents).
