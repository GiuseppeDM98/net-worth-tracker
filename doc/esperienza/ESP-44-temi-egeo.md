# ESP-44 — Temi: Egeo, the costume whole

> Series `doc/esperienza/` (index: [README.md](README.md)). Depends on ESP-39, ESP-40, ESP-41 and ESP-42 (the
> contract: sixty-three scope properties, a lazy module per costume, the piece's slot, the two drawings, the hand of
> the icons). Written on 2026-12-05; every `file:line` is cited @ a17ae44d. Decision **91**: the comp is
> approved whole — [comp/01-egeo-panoramica.html](comp/01-egeo-panoramica.html) and [comp/01-egeo-tavola.html](comp/01-egeo-tavola.html), light first, then «Di notte» (dark). The code of § 4 is in four files of
> this dossier, generated from the comp's own data and checked against it: [costumi/egeo.css.txt](costumi/egeo.css.txt),
> [costumi/egeo.tsx.txt](costumi/egeo.tsx.txt), [costumi/egeo.piece.ts.txt](costumi/egeo.piece.ts.txt), [costumi/costumeYear.ts.txt](costumi/costumeYear.ts.txt). Its drawn
> interface icons are ESP-45.

## 1. The problem today (evidence on the code)

- **Egeo has no piece.** `COLOR_THEME_META` says `egeo: { …, costume: { resourceBar: false } }` (`lib/constants/colorTheme.ts:53` @ a17ae44d; `piece: null` in the registry this session starts from). The comp draws one under the Panoramica's header: the frieze of the year, twelve metopes.
- **Its charts are Default's in Egeo's colours**, its tooltip a plain card, an empty tile and a loading page carry no drawing; the scope blocks (`app/globals.css:836-869`) hold the twenty-three properties of 2026-11-22 and the forty others at «off».
- **The labels are 10px and the hand of the icons is lucide's** (2px): the comp sets the tile eyebrows at 12px, the page label at 13px, the wordmark at 19px, and thins every icon to 1.6.
- **Nothing turns the payload's monthly points into a year.** `sparklineData` (`types/dashboardOverview.ts:171`, built at `lib/services/dashboardOverviewService.ts:477-482`) is every snapshot plus the live total; four pieces of this series draw the current year from it (this frieze, then Vetta's, Vetrata's and Gettone's), and each would otherwise find its own Decembers and gaps.

## 2. Goal and acceptance criteria

1. `egeo` wears the comp's costume in both faces, inside the dashboard and its dialogs: the marble ground in light, the gold cap on tiles, dialogs and tooltips, Marcellus on headings and labels at the comp's sizes, a 1.6 stroke on every icon, the charts on a dashed gold grid with a rhombus on the last point. Proof: X1, § 7.C.
2. Its two scope blocks declare the sixty-three properties and every gate that measures a theme is green on it.
   Proof: U1, U5.
3. On the Panoramica at ≥ 1440 it draws its piece, «Il fregio dell'anno»: twelve metopes, January to December — a laurel on a month that closed higher than the one before, a wave on one that closed lower, nothing on a month to come, the current month framed. It prints no figure. Below `desktop:` nothing of
   it exists. Proof: U3, U4, X1.
4. An absence carries its drawing beside the words and a wait its five steps: an amphora on its side; a meander of five modules. Proof: U2, U4.
5. The emails, the PDF, a print, the landing and the access pages do not change. Proof: § 7.E.
6. No route's first load grows by more than 0.3 KB gz; the costume's faces are fetched only when a heading or an
   eyebrow paints with them. Proof: § 7.A.
7. Nothing Egeo shows today is lost: the marble ground, the gold cap, Marcellus, the dashed band on every page but the Panoramica at ≥ 1440, the twelve emblems as they are drawn today, the round pills, the generated sub-tiles on the card. Proof: X1.

## 3. Decisions

**Owner's.** 91 (the comp, whole); 83 and 88 (the charts in the costume, the drawings beside
the words); the Costume Rule's five limits, kept; **135** (2026-12-06): a month to come keeps its name at full opacity — only its empty box is dimmed, at 55 %. The comp dims the whole metope, name included: a difference from the comp, the owner's.

**Adopted, reversible.**
- The frieze stands in the band's place on the Panoramica at ≥ 1440 (one rule of the gated section, § 4.5): the comp draws the frieze alone under the header; a band of dashes above two gold rules would be the same ornament twice.
- A month that closed at the same total carries a level stroke, and a month whose month before has no snapshot is empty: the comp shows neither case.
- A past month without a snapshot is empty and not dimmed, and so are the twelve of a payload without the monthly series: their sentence is «nessuno snapshot», never «non ancora chiuso».
- The band is hidden by CSS alone, on the theme and on the slot's presence: the registry carries no flag for it and the slot writes none (the theme is unknown to the server's HTML, and an attribute written at hydration would show the band and then take it away).
- The gold base line is drawn under the hero curve only: the other charts keep their own axis (the contract gives a chart its grid, stroke, bars and tooltip, no base line).
- A bar keeps the chart's own corners (the comp squares them) and the tooltip's month stays in the app's face (the comp sets it in Marcellus): the charts' dress has no property for either.
- Pills, tracks and chips keep the site's radii, as today: the comp rounds its pills fully and squares its tracks to 2px, and the two read one property.
- `--costume-accent` is `var(--primary)`: Egeo's drawings are one tone, and the current month's frame is the primary — the sea in light, gold in dark.
- The scope keeps today's `--radius` (0.3125rem) and `--radius-2xl` (0.25rem): the comp's 4px is the second.
- The ring's ornament sits at 69 % of the ring's radius: the comp draws it inside its own, smaller ring; here the free band is 61–77 % (the figure inside, the arcs outside).
- The comp's values are taken as written (sizes in px, colours in oklch); where a colour of the dress equals a token of the theme it is written as that token, so the other face follows without a second declaration — except `--costume-ornament`, written as its oklch literal in each face: the contrast gates (`__tests__/themeCostumeContrast.test.ts`) read it as one.

**Overturned.** Nothing.

## 4. Solution

### 4.1 The registry and the faces

`COLOR_THEME_META['egeo']` becomes

```ts
  egeo: { name: 'Egeo', description: 'Marmo, mare e oro', costume: { piece: { height: 58 }, emptyArt: true, waitArt: true } },
```

The loader's line exists (`COSTUME_LOADERS`, `contexts/ColorThemeContext.tsx`). No new face: the costume keeps the one it has.

### 4.2 The palette

Unchanged: the two palette blocks of `app/globals.css` (750–833) stay as they are.

### 4.3 The scope blocks — [costumi/egeo.css.txt](costumi/egeo.css.txt)

The file's two blocks replace the theme's two scope blocks of today (`app/globals.css` 836–869). What the sixty-three values draw:

| Part | The dress |
| --- | --- |
| Ground | light: the marble's veins, three tones of the page every 9px at 92°; dark: the plain background — as today |
| Tile, dialog | radius 4px, the theme's 1px border; a gold cap on the top edge, 4px (3px show) — as today |
| Headings | Marcellus 400, +0.01em, 34px at ≥ 1440; wordmark 19px |
| Eyebrows | Marcellus 400, uppercase, +0.08em, 12px, the dark gold; the page label 13px, the shell's group labels 11px |
| Band | gold dashes, 9px on and 6px off, 7px high — as today; not on the Panoramica at ≥ 1440, where the frieze stands in its place |
| Controls | frame 4px; pills and chips keep the site's radii — as today |
| Charts | grid: gold at 45 %, dashed 9 6, 1px; lines round-capped, round-joined; the hero curve 1.8 wide over a flat 9 % area; bars without a stroke |
| Ring | a 1px gold circle at 69 % of the radius |
| Tooltip | the card under a 3px gold cap, and a 16px shadow of the foreground at 12 % |
| Icons' hand | stroke 1.6, round caps, round joins |

The light block holds all sixty-three; the dark block only what differs (the list's rule, `lib/constants/themeCostume.ts`).

### 4.4 The module — [costumi/egeo.tsx.txt](costumi/egeo.tsx.txt) → `components/costumes/egeo.tsx`

Copied as it is. It holds: the twelve page emblems (today's twelve, redrawn nowhere: temple (the fallback, and `pages.panoramica` beside it, as the navigation reads it), amphora, waves, balance, laurel, scroll, wreath, meander, flame, shield, lamp, column — one tone, the ornament); the hero curve's parts (a gold base line under the curve, and a rhombus on the last point); the
drawing beside an absence (the Patrimonio's amphora lying on its side, on a ground line); the wait's five steps (a meander of five modules that light one after another); the piece's component. Every paint
is a token of `COSTUME_PAINT`, `chartPaint` or `paintAt`: no literal colour.

### 4.5 The piece — «Il fregio dell'anno»

What it reads: the year month by month from `selectCostumeYear` — a new pure module, [costumi/costumeYear.ts.txt](costumi/costumeYear.ts.txt) → `lib/utils/costumeYear.ts`, which the pieces of Vetta, Vetrata and Gettone read too. It turns the payload's monthly points (`sparklineData`: every snapshot, then the current month at its live total) into last December's total and twelve months, each with its closing total and its change from the month right before; a month without a snapshot is `null`, never zero, and so is the change of the month after it.

What it draws, one metope a month:

| The month | The metope | Its words (the hover's sentence and the screen reader's) |
| --- | --- | --- |
| closed above the month before | a laurel branch, in the ornament | «in crescita» |
| closed below it | a wave, in the muted ink | «in calo» |
| closed at the same total | a level stroke, in the muted ink | «invariato» |
| has a total, the month before has none | empty | «senza il mese prima a confronto» |
| past, without a snapshot | empty, not dimmed | «nessuno snapshot» |
| to come | empty, its box at 55 %; its name at full opacity (decision 135) | «non ancora chiuso» |
| the current one | its mark from the live total; a tint of chart slot 4 at 22 % and a 1px frame in the primary (the sea in light, gold in dark) | …«, mese in corso», in the hover's sentence and in the reader's |

The frieze is an `ol` named «L'anno, mese per mese» between two 2px gold rules on the card at 70 %; the months are the eyebrow at 10px on a 13px line. It prints no amount: every figure of the year is already on the page (owner, decision 91). The slot: 2 + 8 + 13 + 4 + 22 + 7 + 2 = 58.

**The frieze stands in the band's place.** The comp draws no dashed band above it. The registry and the slot do not change (`CostumePieceMeta` stays `{ height }`, `CostumePieceSlot` stays as it is): the gated section of `app/globals.css` gains, after the band's two rules, the one rule

```css
/* Egeo's frieze stands in the band's place: where the piece's slot is in the page and shows, no band above it. */
@media screen and (min-width: 1440px) {
  [data-costume] [data-costume-scope]:has(.costume-piece-slot) .costume-header-band:is([data-theme="egeo"] *) { display: none; }
}
```

It opens with the gate, as every selector of the section must (`__tests__/themeCostume.test.ts`), and names the theme through `:is()`: the first rule of the section that belongs to one costume. `data-theme` is on `<html>` before the first paint (the boot script) and the slot's box is in the server's HTML — on the Panoramica, in its seeded stage and in the auth wait of `/dashboard` — so the band never shows and then leaves. On every other page, and below 1440, the band is today's.

The pure selector is [costumi/egeo.piece.ts.txt](costumi/egeo.piece.ts.txt) → `components/costumes/egeo.piece.ts`; the
component (in the module) only draws its model. The slot is 58px high (`COLOR_THEME_META`, and the scope's `--costume-piece-height`: `__tests__/costumeParts.test.ts` holds them equal).

### 4.6 What else moves

- **The year's module.** `lib/utils/costumeYear.ts` (new, the attachment) with its test file; `knip` sees it used by this costume's selector alone until the next one lands.
- **The band's rule.** The gated section gains the one `:has()` rule of § 4.5 and `__tests__/themeCostume.test.ts` a case that reads it (U8). The slot's component and `__tests__/costumePieceSlot.test.tsx` do not change: the slot's height is the scope's `--costume-piece-height`, 58px in the attachment.
- **The emblems stay, unchanged.** Egeo's twelve marks already live in `components/costumes/egeo.tsx`, the temple under `pages.panoramica` too: the attachment replaces that file and draws the same twelve paths.
- **Egeo's Playwright heights.** The 12px eyebrows are 3px taller than today's on every tile (12px on the inherited 1.5 line), and the Panoramica at ≥ 1440 gains the 58px slot with its 16px margin and loses the band's 23px: X1 re-records what `e2e/theme.egeo*.spec.ts` holds.

## 5. Constraints and traps

- **The labels of this series never enter the code** (index rule 2).
- **No literal colour under `components/costumes/`** (the scan of `__tests__/costumeParts.test.ts`): a tone the costume needs and no token gives is `--costume-accent`, declared in the scope blocks.
- **Every figure stays Geist Mono**, a digit inside a heading included (`.costume-figure`, `components/ui/heading-text.tsx`); a piece prints its figures in `font-mono`, outside any heading.
- **The faces are `preload: false`** and named only by the scope's properties: a `className` that names one elsewhere fetches it for every theme.
- **The print reset wins**: on paper the costume is the default one; nothing here adds a rule outside the gated section.
- **The frieze prints no figure.** Its sentences live in `title` and in an `sr-only` span; a number there would be a figure printed twice.
- **`--costume-eyebrow-size` reaches every `.tile-eyebrow`**, the frieze's month names included: hence their inline size.
- **`:has()` matches while the slot is in the DOM**, hidden or not: the rule lives under `screen and (min-width: 1440px)`, where the slot shows. An account with nothing to draw has no slot (`hasCostumePiece`), and its band is back. On such an account the first load at ≥ 1440 draws the reserved slot without the band, then the slot leaves and the band (7px + 16px) comes: one shift, the one the slot's close already makes; X1 measures `layoutShiftSince` on the fixtures' account only.
- **The live month moves during the month**: its mark compares the live total with last month's snapshot, so a laurel can turn into a wave before the month closes. The sentence says «mese in corso».
- **`sparklineData` is optional** (an old cached document): `selectCostumeYear` answers `null` and the frieze draws twelve empty metopes in its slot — the slot never collapses for a costume.

## 6. Tests per level (each with the mutation that proves it)

| # | File | Asserts | Mutation that must turn it red |
| --- | --- | --- | --- |
| U1 | `__tests__/themeCostume.test.ts` (its loop over `COSTUME_THEMES`) | `egeo`'s light scope block (`[data-theme="egeo"] [data-costume-scope]`) declares every one of the sixty-three properties | delete `--costume-icon-join` from the block |
| U2 | `__tests__/costumeParts.test.ts` (its loops) | the module's `piece`, `empty`, `wait` agree with the registry; the wait has five steps within `WAIT_ART_BOX`; no file of `components/costumes/` holds a literal colour | set `waitArt: false` in the registry |
| U3 | `__tests__/costumePieceEgeo.test.ts` (new) | a fixture of December + January…August (the live month) with one lower month and one equal: the marks in order, the current month flagged, September…December `toCome` and empty; a month without a snapshot is empty and so is the one after it, with their two sentences; no December: January is empty; a payload without `sparklineData`: twelve empty metopes, none `toCome`, each saying «nessuno snapshot» | measure every month against last December (`year.base`) instead of the month before |
| U4 | `__tests__/costumeEgeo.test.tsx` (new, `dom`) | the module renders: twelve emblems, each an `svg` child with no `oklch(` in its markup; the piece, given a payload built in the test (the shape of `makeOverview` in `__tests__/overviewSummary.test.ts`), is an `ol` named «L'anno, mese per mese» with twelve items, a `path` in each marked month and none in the others, the current one with an inline `box-shadow` and «, mese in corso» in its `sr-only` text, a month to come with `opacity-55` on its `svg` and not on its `li`; no digit in the piece's text content (the titles' year apart); the absence's art and the wait's five steps render | return `null` from `YearFriezePiece` |
| U5 | `__tests__/{chartPaletteDistinctness,mutedForegroundContrast,actionColorContrast,themeContrast,themeCostumeContrast,chartColorsContext}.test.ts` (their loops) | green on `egeo`, both faces: K1–K8 on the costume's ground, eyebrow ink, ornament, accent | set the dark `--costume-eyebrow-color` to `oklch(0.60 0.09 82)` (K1 under 4.5:1 on the muted fill) |
| U6 | `__tests__/costumeParts.test.ts` (its loop over `COSTUME_THEMES`) | the registry's flags equal the module's parts for `egeo`: `Boolean(parts.piece)` equals `meta.piece !== null`, `Boolean(parts.empty)` equals `meta.emptyArt`, `Boolean(parts.wait)` equals `meta.waitArt` | set `emptyArt: false` in the registry |
| U7 | `__tests__/costumeYear.test.ts` (new) | the year and the current month are the last point's; `base` is the December before, `null` without it; twelve months; a month's `change` is its total minus the month before's, January's minus `base`; a gap gives `null` to itself and to the change after it; the months to come are `null`; an empty or missing series gives `null`; two years of points: only the last year's months | read the base from the first point of the series |
| U8 | `__tests__/themeCostume.test.ts` (a new case) | the gated section holds, under `@media screen and (min-width: 1440px)`, the rule whose selector is `[data-costume] [data-costume-scope]:has(.costume-piece-slot) .costume-header-band:is([data-theme="egeo"] *)` and whose only declaration is `display: none`; no other rule of the section names a theme | drop the `@media` around the rule (the band leaves at every width) |
| X1 | `e2e/theme.egeo.spec.ts`, `theme.egeo.mobile.spec.ts`, `theme.egeo.tablet.spec.ts` (extended) | at 1440, light and dark: the first tile's gold cap and 4px radius; a tile eyebrow at 12px in Marcellus; the page label at 13px, the wordmark at 19px; a chart's grid line with `stroke-dasharray` `9 6`; the hero curve's end mark an `svg` of 16px; a ring's `::before` background not `none`; a tooltip's `background-image` not `none`; an icon's computed `stroke-width` `1.6px` (the hand's stroke, in the units of lucide's 24 grid, whatever the icon's box); on the Panoramica the band's `display` is `none` and the frieze has twelve items, on Patrimonio the band is 7px high; the piece in its slot, 58px, and `layoutShiftSince` 0 with the module's chunk held; at 390 and on both tablet viewports no piece, no horizontal overflow, the heading in its face | delete the `:has()` rule of § 4.5 (the band shows above the frieze) |
| X2 | `e2e/theme.costume{,.mobile,.tablet,.analisi,.hof}.spec.ts`, `e2e/shell.boot*.spec.ts` (their loops over the registry) | green with `egeo` among the costumes: the face, the scope, the portalled surfaces, the wait's drawing, the boot without a flash | delete this theme's line in `COSTUME_LOADERS` (`contexts/ColorThemeContext.tsx`): the loop's turn for it finds no emblem and no drawing |

## 7. Guided verification (WORKFLOW.md § 2)

A. `npx tsc --noEmit`, `npm run lint`, Vitest under the three zones, `npx knip`, `npm run build`. Detached:
`npm run perf:build`, `npm run perf:serve`, `npm run perf:budget -- --dist=.next-perf --serve-url=http://localhost:3200`
— no route more than 0.3 KB gz above the starting commit (the estimate; a ceiling that would be crossed follows
doc/guide/velocita.md § Il ratchet e il tetto alzato); the costume's module is a chunk no route loads first; the root CSS grows by this costume's blocks only
(its size before and after goes in the session's notes and in `doc/guide/velocita.md` § Il budget). `npm run mobile:census --
--email=census@example.com` and `npm run mobile:budget`: green (the census runs in the default theme). B. `npx
playwright test e2e/theme e2e/shell.boot e2e/settings e2e/overview`, headless, in the app's Terminal panel. C. **The
comp, side by side**: a throwaway Playwright script on the fixtures opens the Panoramica at 1440 in `egeo`, light and
dark, and `comp/01-egeo-panoramica.html` beside it; then, card by card, `comp/01-egeo-tavola.html` against the app — the emblems in the sidebar and
beside each page's name, a chart of every family (the hero curve, a line, a bar, a ring) with its tooltip open, an
empty tile, the loading skeleton, a dialog, a dropdown, the drawer at 390. The frieze is checked against the comp on the fixtures' account (a year with a falling month) and on an account created this month, with no snapshot of an earlier month (one metope framed, no mark). Each difference from the comp
is either one of § 3's adopted choices or a defect to fix; the list is shown to the owner. D. The impeccable
detector on the Panoramica and on Impostazioni in `egeo`, both faces. E. A print preview of the Panoramica and of the
Consulente's book, an email preview and the PDF export from `egeo`: the default costume. F. **The owner, in production
after the PR to `main`**: picks «Egeo» in Impostazioni › Aspetto on his desktop — the Panoramica
with its piece (it exists from 1440 up) — and on his phone, where no piece is drawn: a second page and a dialog on each, in both faces. G. Throwaway scripts deleted; processes stopped by PID.

## 8. Putting it into service

No rules, no index, no migration, no environment variable.

## 9. Documentation

- `doc/guide/temi-costumi.md` (the costumes' guide since the split of `temi.md`, decision 114) — Egeo's entry rewritten — its ground, frame, faces, band, charts' dress, piece, drawings; its blind spots (the frieze prints no figure and its current month can change mark before it closes; a month with no snapshot is empty and empties the next one's mark; the base line lives under the hero curve only; the Panoramica at ≥ 1440 has no dashed band); § Files gains `components/costumes/egeo.tsx` and `egeo.piece.ts`; «Suites to run» gains `costumeEgeo`, `costumePieceEgeo`, `e2e/theme.egeo*`.
- `doc/guide/panoramica.md` — «The costume's piece»: one line for «Il fregio dell'anno» and the data it reads.
- DESIGN.md — no change by hand: the sentence that names the costume themes (line 258 @ a17ae44d) already names Egeo and line 146 carries its radii; The Costume Rule names no costume.
- `doc/guide/panoramica.md` — § Files gains `lib/utils/costumeYear.ts`: the current year month by month, for the costumes' pieces.
- README.md — the themes' list: Egeo's line gains its piece.
- `doc/guide/velocita.md` — § Il budget: one line with the root CSS's gz size before and after this costume's blocks (no ceiling moves: `perf:budget` counts JavaScript only).
- `Draft Release Temp.md` — prepended: one line for the user on the theme as it looks now (its name, its world, its piece on the Panoramica).
- CLAUDE.md — «Latest» replaced; the Themes line.
- `doc/esperienza/README.md` § 6 — the row of 44 to `implemented`.

## 10. Declared out of scope

- Egeo's drawn interface icons (ESP-45): until then every icon is lucide's in Egeo's hand.
- The seasonal layers (ESP-68, ESP-69), «Cambia tema ogni mese» (ESP-70) and the README's screenshots (ESP-71): their own specs.
- A base line on every chart, square bar corners, the tooltip's title in Marcellus.
- A figure in the frieze, or a link from a metope to its month.

## 11. The prompt that implements it

```
Ciao, in questa sessione vorrei implementare la spec doc/esperienza/ESP-44-temi-egeo.md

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
  (doc/esperienza/comp/01-egeo-panoramica.html e 01-egeo-tavola.html) e i file del dossier
  doc/esperienza/costumi/egeo.*.txt, e `doc/esperienza/costumi/costumeYear.ts.txt` (l'anno mese per
  mese: questa spec lo crea, Vetta, Vetrata e Gettone lo useranno)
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

Implementa la spec così com'è scritta, nell'ordine: il registro (§ 4.1: il caricatore c'è già, nessuna
faccia nuova); la
palette (§ 4.2) non si tocca; i blocchi di scope copiati da `costumi/egeo.css.txt` (§ 4.3) con U1 e
U5; il modulo copiato da `costumi/egeo.tsx.txt` e il selettore da `costumi/egeo.piece.ts.txt` (§
4.4, § 4.5) con U2, U3 e U4; ciò che altro si muove (§ 4.6) con gli altri test U del § 6; poi X1 e
X2, la misura del § 7.A, il confronto col comp del § 7.C, i documenti del § 9 (DESIGN.md a mano,
prima/dopo) e la riga 44 di doc/esperienza/README.md § 6 a `implemented`. OGNI test del § 6 va visto
rosso con la sua mutazione prima di tenerlo; l'intera suite gira sotto TZ=Europe/Rome, nel fuso
della macchina e sotto TZ=UTC. Il codice è già scritto nei file del dossier: copialo, non
riscriverlo; un valore che ti sembra sbagliato me lo dici, non lo ritocchi.

Nessun modello si chiama in questa sessione.

Fermati e chiedimi se: un cancello di contrasto o di distanza è rosso sui valori dei file (non
ritoccare un colore: dimmelo, col numero misurato); una rotta cresce di più di 0,3 KB gz, o il
modulo del costume entra nel primo caricamento di una rotta; il confronto col comp mostra una
differenza che non è tra le scelte adottate del § 3; una faccia non arriva da `next/font` o viene
scaricata fuori dal suo tema; il pezzo sposta il layout (`layoutShiftSince` sopra 0) o compare sotto
1440; un valore di oggi che la spec non nomina cambia (lo screenshot di un altro tema, o di questo
fuori dal vestito nuovo); la corsa E2E intera diventa rossa su una spec che era verde in partenza.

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
Estimated size: M (the code is written in the dossier: `app/globals.css` has two blocks replaced and one rule
added, the costume's module rewritten, 3 new Vitest files and 1 extended, 3 E2E files extended, 8 documents).
