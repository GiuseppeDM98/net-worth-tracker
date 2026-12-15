# ESP-46 — Temi: Orbita, the costume whole

> Series `doc/esperienza/` (index: [README.md](README.md)). Depends on ESP-39, ESP-40, ESP-41 and ESP-42 (the
> contract: sixty-three scope properties, a lazy module per costume, the piece's slot, the two drawings, the hand of
> the icons). Written on 2026-12-05; every `file:line` is cited @ a17ae44d. Decision **95**: the comp is
> approved whole — [comp/02-orbita-panoramica.html](comp/02-orbita-panoramica.html) and [comp/02-orbita-tavola.html](comp/02-orbita-tavola.html), dark first, then «Di giorno» (light). The code of § 4 is in two files of
> this dossier, generated from the comp's own data and checked against it: [costumi/orbita.css.txt](costumi/orbita.css.txt),
> [costumi/orbita.tsx.txt](costumi/orbita.tsx.txt). Its drawn
> interface icons are ESP-47.

## 1. The problem today (evidence on the code)

- **Orbita draws one planet on every page.** `lib/constants/themeCostume.ts:174` — `orbita: { fallback: ORBITA_PLANET, pages: {} }` @ a17ae44d; in the code this session starts from, `components/costumes/orbita.tsx` with the planet as `fallback` and as `pages.panoramica`, and no other page. The comp gives each of the twelve pages its own two-tone mark.
- **Its charts are Default's in Orbita's colours**, its tooltip a plain card, an empty tile and a loading page carry no drawing; the scope blocks (`app/globals.css:956-997`) hold the twenty-three properties of 2026-11-22 and the forty others at «off».
- **The labels are 10px and the hand of the icons is lucide's** (2px, round): the comp sets the tile eyebrows at 12px, the page label at 13px, the wordmark at 16px, and squares the icons' caps.

## 2. Goal and acceptance criteria

1. `orbita` wears the comp's costume in both faces, inside the dashboard and its dialogs: the star ground in dark, the console corner marks on tiles, dialogs and tooltips, Chakra Petch on headings and labels at the comp's sizes, square caps on every icon, the charts on a fine grid with a square end point. Proof: X1, § 7.C.
2. Its two scope blocks declare the sixty-three properties and every gate that measures a theme is green on it.
   Proof: U1, U5.
3. On the Panoramica at ≥ 1440 it draws its piece, «Quadro rapido»: the resource bar of today, four figures the tiles already print, its labels in the costume's eyebrow as the comp draws them. Below `desktop:` nothing of
   it exists. Proof: U3, U4, X1.
4. An absence carries its drawing beside the words and a wait its five steps: an empty orbit with a crosshair where the planet would be; five notches. Proof: U2, U4.
5. The emails, the PDF, a print, the landing and the access pages do not change. Proof: § 7.E.
6. No route's first load grows by more than 0.3 KB gz; the costume's faces are fetched only when a heading or an
   eyebrow paints with them. Proof: § 7.A.
7. Nothing Orbita shows today is lost: the resource bar, the corner marks, the star ground, the primary glow in dark, the zero radii. Proof: X1.

## 3. Decisions

**Owner's.** 95 (the comp, whole); 83 and 88 (the charts in the costume, the drawings beside
the words); the Costume Rule's five limits, kept.

**Adopted, reversible.**
- The crosshairs are drawn under the hero curve only, at the quarters of the plot (the comp draws them at every crossing of its grid): the hero has no grid of its own, and `heroArea` is clipped to the area. Their horizontal arm is 1.6 plot units — the plot is stretched, so it measures 7–13px across the hero's widths; the vertical one is 7 units, 7px on a 180px plot and in proportion on a shorter or taller one.
- Bars carry no lit top edge (the comp's card shows one): a bar's stroke goes all the way round, and a top edge alone would need a second mark on every bar of every chart.
- The bar's box is 58px (59 today): the labels at the comp's 11px on a 16px line.
- The comp's baseline under the plots, its tooltip title in the heading face and its figures at weight 500 are not drawn: the charts keep their axes, the tooltip its label, the bar its figures' semibold; the hero curve keeps its round cap (an attribute the charts' dress does not reach).
- The light face has no primary glow and no stars, as today.
- `--costume-page-generated-fill` stays `initial`, as today.
- The ring's ornament sits at 69 % of the ring's radius: the comp draws it inside its own, smaller ring; here the free band is 61–77 % (the figure inside, the arcs outside).
- The comp's values are taken as written (sizes in px, colours in oklch); where a colour of the dress equals a token of the theme it is written as that token, so the other face follows without a second declaration — except `--costume-ornament`, equal to `--primary` in both faces but written as its two oklch literals, because the contrast gates read it as one.

**Overturned.** Nothing.

## 4. Solution

### 4.1 The registry and the faces

`COLOR_THEME_META['orbita']` becomes

```ts
  orbita: { name: 'Orbita', description: 'Spazio profondo e ambra', costume: { piece: { height: 58 }, emptyArt: true, waitArt: true } },
```

The loader's line exists (`COSTUME_LOADERS`, `contexts/ColorThemeContext.tsx`). No new face: the costume keeps the one it has.

### 4.2 The palette

Unchanged: the two palette blocks of `app/globals.css` (872–953) stay as they are.

### 4.3 The scope blocks — [costumi/orbita.css.txt](costumi/orbita.css.txt)

The file's two blocks replace the theme's two scope blocks of today (`app/globals.css` 956–997). What the sixty-three values draw:

| Part | The dress |
| --- | --- |
| Ground | dark: five still stars and a far glow over `--background`; light: the plain background |
| Tile, dialog | radius 0; the 1px border of the theme; four corner marks, 14 × 2px, in the ornament (the primary's blue) |
| Headings | Chakra Petch 600, uppercase, +0.02em, 28px at ≥ 1440; wordmark 16px |
| Eyebrows | Chakra Petch 500, uppercase, +0.08em, 12px, amber; the page label 13px, the shell's group labels 11px |
| Band | none |
| Controls | every radius 0 (frame, pill, chip); the primary button glows in dark |
| Charts | grid: solid, 1px, the ornament at 20 %; lines square-capped, mitred; the hero curve 1.8 wide over a flat 12 % area; bars without a stroke |
| Ring | a 1px circle at 69 % of the radius, the ornament at 50 %, and four amber ticks across it |
| Tooltip | the card with the tile's corner marks and a 20px glow of the ornament at 22 % |
| Icons' hand | stroke 1.8, square caps, mitre joins |

The light block holds all sixty-three; the dark block only what differs (the list's rule, `lib/constants/themeCostume.ts`).

### 4.4 The module — [costumi/orbita.tsx.txt](costumi/orbita.tsx.txt) → `components/costumes/orbita.tsx`

Copied as it is. It holds: the twelve page emblems (the planet as the fallback and, the same art, as `pages.panoramica` — the navigation reads `pages` alone —, then station, routes, radar, trajectory, orbits, nova, constellation, rocket, capsule, probe, dial — the second tone is the labels' amber); the hero curve's parts (crosshairs under the curve where a fine grid would cross, and a square end point with two side ticks); the
drawing beside an absence (a dashed, empty orbit with an amber crosshair at its centre); the wait's five steps (five square notches, lit one after another); the piece's component. Every paint
is a token of `COSTUME_PAINT`, `chartPaint` or `paintAt`: no literal colour.

### 4.5 The piece — «Quadro rapido»

The bar stays the piece it is (`components/dashboard/overview/ResourceBar.tsx`, `selectResourceBar` in `lib/utils/costumePiece.ts`): same four figures, same reasons when one is missing. Two things change, from the comp: its labels are the costume's eyebrows (amber, Chakra Petch) at 11px, no longer muted; its box is 58px. In `ResourceBar.tsx` the `dt` and the `dd` become

```tsx
            <dt className={TILE_EYEBROW_CLASS} style={{ fontSize: 11, lineHeight: '16px' }}>{figure.label}</dt>
            <dd className="mt-0.5 text-[18px] leading-none">
```

(an inline size: the gated `.tile-eyebrow` rule is unlayered and beats a utility; 1 + 10 + 16 + 2 + 18 + 10 + 1 = 58) and the cell's padding `px-4 py-2.5`. `cn` leaves the file's imports: nothing else there uses it.

The slot is 58px high (`COLOR_THEME_META`, and the scope's `--costume-piece-height`: `__tests__/costumeParts.test.ts` holds them equal).

### 4.6 What else moves

- **The planet.** It stays the fallback and the Panoramica's mark (`pages.panoramica`), redrawn square-capped as the comp has it (`rx` 9.5, `ry` 3.2).
- **The piece's height.** `orbita`'s `piece.height` 59 → 58 in the registry and `--costume-piece-height: 58px` in the scope block (the attachment); `__tests__/costumeParts.test.ts` holds the two equal, and `e2e/theme.orbita.spec.ts` reads the slot's height from `COLOR_THEME_META.orbita.costume.piece.height`, never a literal.

## 5. Constraints and traps

- **The labels of this series never enter the code** (index rule 2).
- **No literal colour under `components/costumes/`** (the scan of `__tests__/costumeParts.test.ts`): a tone the costume needs and no token gives is `--costume-accent`, declared in the scope blocks.
- **Every figure stays Geist Mono**, a digit inside a heading included (`.costume-figure`, `components/ui/heading-text.tsx`); a piece prints its figures in `font-mono`, outside any heading.
- **The faces are `preload: false`** and named only by the scope's properties: a `className` that names one elsewhere fetches it for every theme.
- **The print reset wins**: on paper the costume is the default one; nothing here adds a rule outside the gated section.
- **The amber is ONE tone**: the eyebrow ink, the accent, the second tone of the emblems. `--costume-accent: var(--costume-eyebrow-color)` — never a second literal.
- **`--costume-eyebrow-size` reaches every `.tile-eyebrow`**, the bar's labels included: hence the inline size on the bar's `dt`.
- **The 12px eyebrows are 3px taller than today's on every tile** (12px on the inherited 1.5 line, 18px for 15px): no Orbita spec holds a tile's height; the costume suites' no-overflow guards run at 390 and on both tablet viewports.

## 6. Tests per level (each with the mutation that proves it)

| # | File | Asserts | Mutation that must turn it red |
| --- | --- | --- | --- |
| U1 | `__tests__/themeCostume.test.ts` (its loop over `COSTUME_THEMES`) | `orbita`'s light scope block (`[data-theme="orbita"] [data-costume-scope]`) declares every one of the sixty-three properties | delete `--costume-icon-join` from the block |
| U2 | `__tests__/costumeParts.test.ts` (its loops) | the module's `piece`, `empty`, `wait` agree with the registry; the wait has five steps within `WAIT_ART_BOX`; no file of `components/costumes/` holds a literal colour | set `waitArt: false` in the registry |
| U3 | `__tests__/resourceBar.test.tsx` (extended) | the four cells in order; each label carries `tile-eyebrow` and no `text-muted-foreground`; a missing figure prints its reason | put `text-muted-foreground` back on the `dt` |
| U4 | `__tests__/costumeOrbita.test.tsx` (new, `dom`) | the module renders: twelve emblems, each an `svg` child with no `oklch(` in its markup; the piece, given a payload built in the test (the shape of `makeOverview` in `__tests__/overviewSummary.test.ts`), — one asset, a total above zero, the four figures measured —, is a `dl` named «Quadro rapido» with four cells; the absence's art and the wait's five steps render | empty the module's `pages` (one emblem, not twelve) |
| U5 | `__tests__/{chartPaletteDistinctness,mutedForegroundContrast,actionColorContrast,themeContrast,themeCostumeContrast,chartColorsContext}.test.ts` (their loops) | green on `orbita`, both faces: K1–K8 on the costume's ground, eyebrow ink, ornament, accent — K8's navigation case measures a costume for the first time here (the module draws its own page emblems and names `COSTUME_PAINT.accent` and `.primary`) | set the light `--costume-eyebrow-color` to `oklch(0.70 0.115 60)` (K1 under 4.5:1 on the card) |
| U6 | `__tests__/costumeParts.test.ts` (its loop over `COSTUME_THEMES`) | the registry's flags equal the module's parts for `orbita`: `Boolean(parts.piece)` equals `meta.piece !== null`, `Boolean(parts.empty)` equals `meta.emptyArt`, `Boolean(parts.wait)` equals `meta.waitArt` | set `emptyArt: false` in the registry |
| X1 | `e2e/theme.orbita.spec.ts`, `theme.orbita.mobile.spec.ts`, `theme.orbita.tablet.spec.ts` (extended) | at 1440, light and dark: the first tile's four corner marks and 0 radius; a tile eyebrow at 12px in Chakra Petch; the page label at 13px; the sidebar's eleven route links and, with the account menu open, its «Impostazioni» each hold one `svg` without the `lucide` class, and the twelve markups are pairwise distinct; the hero curve's end mark an `svg` of 16px; a ring's `::before` background not `none`; a tooltip's `box-shadow` not `none`; an icon's computed `stroke-linecap` `square`; the piece in its slot, 58px, and `layoutShiftSince` 0 with the module's chunk held; at 390 and on both tablet viewports no piece, no horizontal overflow, the heading in its face | empty `pages` in the module (the planet everywhere) |
| X2 | `e2e/theme.costume{,.mobile,.tablet,.analisi,.hof}.spec.ts`, `e2e/shell.boot*.spec.ts` (their loops over the registry) | green with `orbita` among the costumes: the face, the scope, the portalled surfaces, the wait's drawing, the boot without a flash | delete this theme's line in `COSTUME_LOADERS` (`contexts/ColorThemeContext.tsx`): the loop's turn for it finds no emblem and no drawing |

## 7. Guided verification (WORKFLOW.md § 2)

A. `npx tsc --noEmit`, `npm run lint`, Vitest under the three zones, `npx knip`, `npm run build`. Detached:
`npm run perf:build`, `npm run perf:serve`, `npm run perf:budget -- --dist=.next-perf --serve-url=http://localhost:3200`
— no route more than 0.3 KB gz above the starting commit (the estimate; a ceiling that would be crossed follows
doc/guide/velocita.md § Il ratchet e il tetto alzato); the costume's module is a chunk no route loads first; the root CSS grows by this costume's blocks only
(its size before and after goes in the session's notes and in `doc/guide/velocita.md` § Il budget). `npm run mobile:census --
--email=census@example.com` and `npm run mobile:budget`: green (the census runs in the default theme). B. `npx
playwright test e2e/theme e2e/shell.boot e2e/settings e2e/overview`, headless, in the app's Terminal panel. C. **The
comp, side by side**: a throwaway Playwright script on the fixtures opens the Panoramica at 1440 in `orbita`, light and
dark, and `comp/02-orbita-panoramica.html` beside it; then, card by card, `comp/02-orbita-tavola.html` against the app — the emblems in the sidebar and
beside each page's name, a chart of every family (the hero curve, a line, a bar, a ring) with its tooltip open, an
empty tile, the loading skeleton, a dialog, a dropdown, the drawer at 390. The star ground is checked in dark on the Panoramica and inside a dialog (a dialog has no ground). Each difference from the comp
is either one of § 3's adopted choices or a defect to fix; the list is shown to the owner. D. The impeccable
detector on the Panoramica and on Impostazioni in `orbita`, both faces. E. A print preview of the Panoramica and of the
Consulente's book, an email preview and the PDF export from `orbita`: the default costume. F. **The owner, in production
after the PR to `main`**: picks «Orbita» in Impostazioni › Aspetto on his desktop — the Panoramica
with its piece (it exists from 1440 up) — and on his phone, where no piece is drawn: a second page and a dialog on each, in both faces. G. Throwaway scripts deleted; processes stopped by PID.

## 8. Putting it into service

No rules, no index, no migration, no environment variable.

## 9. Documentation

- `doc/guide/temi-costumi.md` (the costumes' guide since the split of `temi.md`, decision 114) — Orbita's entry rewritten — its ground, frame, faces, band, charts' dress, piece, drawings; its blind spots (the crosshairs live under the curve only; the bar's labels are sized inline; the light face has no stars and no glow); § Files gains `components/costumes/orbita.tsx`; «Suites to run» gains `costumeOrbita`, `e2e/theme.orbita*`.
- `doc/guide/panoramica.md` — «The costume's piece»: one line for «Quadro rapido» and the data it reads.
- DESIGN.md — no change by hand: the sentence that names the costume themes (line 258 @ a17ae44d) already names Orbita and line 146 carries its radii; The Costume Rule names no costume.
- README.md — the themes' list: Orbita's line gains its emblem beside each page's name (a planet, a station on Patrimonio, routes on Cashflow…), its drawn empty states and waits, and the charts' dress.
- `doc/guide/velocita.md` — § Il budget: one line with the root CSS's gz size before and after this costume's blocks (no ceiling moves: `perf:budget` counts JavaScript only).
- `Draft Release Temp.md` — prepended: one line for the user on the theme as it looks now (its name, its world, its piece on the Panoramica).
- CLAUDE.md — «Latest» replaced; the Themes line.
- `doc/esperienza/README.md` § 6 — the row of 46 to `implemented`.

## 10. Declared out of scope

- Orbita's drawn interface icons (ESP-47): until then every icon is lucide's in Orbita's hand.
- The seasonal layers (ESP-68, ESP-69), «Cambia tema ogni mese» (ESP-70) and the README's screenshots (ESP-71): their own specs.
- A lit top edge on bars.
- A piece other than the resource bar.

## 11. The prompt that implements it

```
Ciao, in questa sessione vorrei implementare la spec doc/esperienza/ESP-46-temi-orbita.md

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
  (doc/esperienza/comp/02-orbita-panoramica.html e 02-orbita-tavola.html) e i file del dossier
  doc/esperienza/costumi/orbita.*.txt, e doc/guide/panoramica.md § The costume's piece (il pezzo
  di Orbita esiste già: qui cambiano le etichette e l'altezza, non le figure)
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
palette (§ 4.2) non si tocca; i blocchi di scope copiati da `costumi/orbita.css.txt` (§ 4.3) con U1
e U5; il modulo copiato da `costumi/orbita.tsx.txt` (§ 4.4, § 4.5) con U2, U3 e U4; ciò che altro si
muove (§ 4.6) con gli altri test U del § 6; poi X1 e X2, la misura del § 7.A, il confronto col comp
del § 7.C, i documenti del § 9 (DESIGN.md a mano, prima/dopo) e la riga 46 di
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
Estimated size: M (the code is written in the dossier: `app/globals.css` has two blocks replaced,
the costume's module rewritten, 1 new Vitest file and 1 extended, 3 E2E files extended, 7 documents).
