# ESP-60 — Temi: Mastro, the costume whole

> Series `doc/esperienza/` (index: [README.md](README.md)). Depends on ESP-39, ESP-40, ESP-41 and ESP-42 (the
> contract: sixty-one scope properties, a lazy module per costume, the piece's slot, the two drawings, the hand of
> the icons). Written on 2026-12-05; every `file:line` is cited @ a17ae44d. Decision **96**: the comp is
> approved whole — [comp/03-mastro-panoramica.html](comp/03-mastro-panoramica.html) and [comp/03-mastro-tavola.html](comp/03-mastro-tavola.html), light first, then «A lume di candela» (dark). The code of § 4 is in three files of
> this dossier, generated from the comp's own data and checked against it: [costumi/mastro.css.txt](costumi/mastro.css.txt),
> [costumi/mastro.tsx.txt](costumi/mastro.tsx.txt), [costumi/mastro.piece.ts.txt](costumi/mastro.piece.ts.txt). Its drawn
> interface icons are ESP-61.

## 1. The problem today (evidence on the code)

- **There is no theme `mastro`.** `COLOR_THEMES` holds eight ids (`lib/constants/colorTheme.ts:17-26`) and `app/globals.css` no block for it. Decisions 76 and 89 add «Mastro»; decision 96 approves its comp whole.
- **Its colours are new too**: a theme's palette is some forty-five tokens a face, the nine chart slots included, and every one is held by a gate (contrast, distance between the chart colours: `doc/guide/temi.md` § Adding a theme).

## 2. Goal and acceptance criteria

1. `mastro` wears the comp's costume in both faces, inside the dashboard and its dialogs: the ledger's ruling on the ground, a double rule and a red margin on every tile and dialog, IM Fell English on headings — with a red initial — and its small capitals on labels, a pen's thin stroke on every icon, the charts on ruled lines with a dot of ink on every month. Proof: X1, § 7.C.
2. Its two scope blocks declare the sixty-one properties and every gate that measures a theme is green on it.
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
the words); the Costume Rule's five limits, kept.

**Adopted, reversible.**
- The piece prints cents (the comp: whole euros): an account closes to the cent, and three amounts rounded apart would not add up.
- The month of the piece is the one the payload was computed in (`freshness.computedAt`, Italian clock), not the browser's: the label and the figures are of the same month even in the minutes after midnight on the first.
- When spending is higher the balancing entry is «Disavanzo, a pareggio», on the income's side (the comp shows the month in surplus only).
- The tile's rules follow `--costume-ornament` and the margin `--costume-accent` at 50 % in both faces (the comp's dark margin is a slightly deeper red at 60 %): one line of the scope serves both.
- The tooltip's month is not set in italics (the comp's note): a tooltip's text is the chart's, and the dress has the slip and its rule.
- The ring carries its two hairlines in the free band, at 68 % and 71 % (the comp draws them nearer the middle, where the figure is).
- The double rule under the hero curve is two lines 3 units of the plot apart: the plot is stretched, so the gap follows its height.
- The wait is the comp's line of handwriting cut in five strokes: the first is the pen's entry and one loop, the others two loops each.
- `--costume-page-generated-fill` is `var(--card)`: the one fill the AI accent is measured on in a costume (K7).
- The ring's ornament sits at 68 % and 71 % of the ring's radius: the comp draws it inside its own, smaller ring; here the free band is 61–77 % (the figure inside, the arcs outside).
- The comp's values are taken as written (sizes in px, colours in oklch); where a colour of the dress equals a token of the theme it is written as that token, so the other face follows without a second declaration.

**Overturned.** Nothing.

## 4. Solution

### 4.1 The registry and the faces

`COLOR_THEMES` gains `'mastro'` (at the end of the list); `COLOR_THEME_META` gains

```ts
  mastro: { name: 'Mastro', description: 'Libro mastro, penna e inchiostro', costume: { piece: { height: 125 }, emptyArt: true, waitArt: true } },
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

The file's four blocks go after the last costume theme's and before the banner «Theme costume» (`app/globals.css:999`). What the sixty-one values draw:

| Part | The dress |
| --- | --- |
| Ground | a ledger's ruling: a 1px line every 28px, the border's colour at 28 %, over `--background` |
| Tile, dialog | radius 2px, the theme's 1px border; a double rule along the top edge (two 1px lines of the ornament, 2px apart) and the margin's line, the accent at 50 %, 11px from the left edge |
| Headings | IM Fell English 400, 36px at ≥ 1440, with a red initial 2.5 times the size, floated; wordmark 21px |
| Eyebrows | IM Fell English SC 400 (small capitals, no `uppercase`), +0.05em, 14px, a brown ink; the page label 13px, the shell's group labels 11px |
| Band | a double rule, 4px |
| Controls | frame 2px, pill 2px, chip square |
| Charts | grid: solid, 1px, the ornament at 26 %; lines round-capped, round-joined; the hero curve 1.6 wide over a flat 8 % area; every bar outlined with 1px of the ornament |
| Ring | two hairlines of the ornament, at 68 % and 71 % of the radius |
| Tooltip | a slip of paper: the card under the double rule, and a soft shadow of the ink |
| Icons' hand | stroke 1.4, round caps, round joins |

The light block holds all sixty-one; the dark block only what differs (the list's rule, `lib/constants/themeCostume.ts`).

### 4.4 The module — [costumi/mastro.tsx.txt](costumi/mastro.tsx.txt) → `components/costumes/mastro.tsx`

Copied as it is. It holds: the twelve page emblems (the open ledger on the Panoramica and as the fallback, then strongbox, abacus, dividers, merchant's ship, hourglass, seal, piles of coins, candle, key, quill, inkwell — one tone, the ink); the hero curve's parts (the ledger's double rule under the curve, a dot of ink on every month (up to 24), and a ringed dot on the last point); the
drawing beside an absence (the ledger open on two blank pages and, laid across it, the quill in the red); the wait's five steps (a line of handwriting that advances in five strokes); the piece's component. Every paint
is a token of `COSTUME_PAINT`, `chartPaint` or `paintAt`: no literal colour.

### 4.5 The piece — «Il conto del mese»

What it reads: `overview.expenseStats.currentMonth` — `income` and `expenses`, both positive, the whole month as it is recorded (the rows dated in the days still to come are in it, as on the Panoramica's cashflow tile) — and `overview.freshness.computedAt` for the month's name (the Italian month the figures were computed in, so the label and the figures never disagree). What it draws: a ledger account on paper, two sides divided by a stem in the ornament; on each side a label in the costume's small capitals, the rows with their amounts in Geist Mono to the cent (`formatCurrency(amount)`), and the total between a rule and a double rule.

| Case | Dare | Avere |
| --- | --- | --- |
| income above spending | «Uscite di agosto 1.780,00 €» · «Risparmio, a pareggio 1.200,00 €» · «Totale 2.980,00 €» | «Entrate di agosto 2.980,00 €» · a slanting stroke · «Totale 2.980,00 €» |
| spending above income | «Uscite di agosto 3.250,00 €» · a slanting stroke · «Totale 3.250,00 €» | «Entrate di agosto 2.980,00 €» · «Disavanzo, a pareggio 270,00 €» · «Totale 3.250,00 €» |
| the two equal | one row and the stroke | one row and the stroke |
| nothing recorded in the month, or no cashflow at all (`expenseStats` is `null`) | «Il conto di agosto si apre con la prima entrata o la prima spesa del mese.» | |

**The stroke.** A bookkeeper closes an empty line with a slanting stroke so nothing can be added: the side with one row carries it in place of the second, and the two totals stay on the same line. It is decoration (`aria-hidden`).

**To the cent.** The three amounts are rounded to cents once, in the selector (`roundToCents`, `lib/utils/cents.ts`), and the balancing entry is their difference: the rows of a side always add up to its total as printed. Whole euros would not (1.780 + 1.200 can print beside 2.981).

The slot: 1 + 10 + 18 + 26 + 27 + 30 + 12 + 1 = 125 — the border, the padding, the label, a row, a row with its rule, the total with its two rules.

The pure selector is [costumi/mastro.piece.ts.txt](costumi/mastro.piece.ts.txt) → `components/costumes/mastro.piece.ts`; the
component (in the module) only draws its model. The slot is 125px high (`COLOR_THEME_META`).

### 4.6 What else moves

- **The theme's id.** `COLOR_THEMES` gains `'mastro'` at the end of the list; the init script's lists, Aspetto's swatches and the validation of a stored theme derive from the registry and need no line of their own.
- **The counts in the words.** README.md:138 («Eight selectable color themes») and `doc/guide/temi.md:136` name the themes: each gains this one (§ 9).

## 5. Constraints and traps

- **The labels of this series never enter the code** (index rule 2).
- **No literal colour under `components/costumes/`** (ESP-39's scan): a tone the costume needs and no token gives is `--costume-accent`, declared in the scope blocks.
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
| U1 | `__tests__/themeCostume.test.ts` (its loop over `COSTUME_THEMES`) | `mastro`'s light scope block declares the sixty-one properties in the list's order; its selectors are the two of § 4.3 | delete `--costume-icon-join` from the block |
| U2 | `__tests__/costumeParts.test.ts` (its loops) | the module's `piece`, `empty`, `wait` agree with the registry; the wait has five steps within `WAIT_ART_BOX`; no file of `components/costumes/` holds a literal colour | set `waitArt: false` in the registry |
| U3 | `__tests__/costumePieceMastro.test.ts` (new) | income 2980 and spending 1780 in a payload computed on `2026-08-27T10:00:00Z`: «agosto», Dare «Uscite di agosto» 1780 + «Risparmio, a pareggio» 1200, Avere «Entrate di agosto» 2980, total 2980; spending 3250: Avere gains «Disavanzo, a pareggio» 270, Dare has one row, total 3250; the two equal: one row a side; 1780.455 and 2980.1: every amount at two decimals and Dare's rows adding up to the total; both zero, and `expenseStats` `null`: `blank`; a payload computed on `2026-08-31T22:30:00Z`: «settembre» (the Italian clock) | enter the balance on the heavier side (swap the two `push`) |
| U4 | `__tests__/costumeMastro.test.tsx` (new, `dom`) | the module renders: twelve emblems, each an `svg` child with no `oklch(` in its markup; the piece, given the fixture payload, is a `section` named «Il conto del mese» with the two labels «Dare» and «Avere», each side's terms and amounts in `font-mono`, the two «Totale» equal; a side with one row carries the stroke (`svg[aria-hidden]` inside it); `blank`: the sentence and no `dl`; the absence's art and the wait's five steps render | return `null` from the piece when its model is complete |
| U5 | `__tests__/{chartPaletteDistinctness,mutedForegroundContrast,actionColorContrast,themeContrast,themeCostumeContrast}.test.ts` (their loops) | green on `mastro`, both faces: K1–K8 on the costume's ground, eyebrow ink, ornament, accent | set the light `--costume-eyebrow-color` to `oklch(0.56 0.07 55)` |
| U6 | `__tests__/colorTheme.test.ts`, `__tests__/aspettoTab.test.tsx` (their loops) | the registry has `mastro` named «Mastro»; `isColorTheme('mastro')` is true; the init script accepts it; Aspetto lists its swatch | rename the id |
| X1 | `e2e/theme.mastro.spec.ts`, `theme.mastro.mobile.spec.ts`, `theme.mastro.tablet.spec.ts` (new) | at 1440, light and dark: the first tile's three background layers (the double rule and the margin) and 2px radius; a tile eyebrow at 14px in IM Fell English SC, the verdict heading in IM Fell English with its `::first-letter` floated and in the accent; the header band 4px high; the sidebar's twelve emblems; a recharts bar with a `stroke`; the hero curve's per-month marks and its end mark; a ring's `::before` background not `none`; an icon's computed `stroke-width` 1.4 × its box / 24; the piece in its slot, 125px, and `layoutShiftSince` 0 with the module's chunk held; at 390 and on both tablet viewports no piece, no horizontal overflow, the heading in its face | drop the third layer (the margin) from `--costume-tile-image` |
| X2 | `e2e/theme.costume{,.mobile,.tablet,.analisi,.hof}.spec.ts`, `e2e/shell.boot*.spec.ts` (their loops over the registry) | green with `mastro` among the costumes: the face, the scope, the portalled surfaces, the boot without a flash | — (the loops name no theme) |

## 7. Guided verification (WORKFLOW.md § 2)

A. `npx tsc --noEmit`, `npm run lint`, Vitest under the three zones, `npx knip`, `npm run build`. Detached:
`npm run perf:build`, `npm run perf:budget -- --dist=.next-perf` — no route more than 0.3 KB gz above the starting
commit; the costume's module is a chunk no route loads first; the root CSS grows by this costume's blocks only
(its size before and after goes in the session's notes and in `doc/guide/velocita.md`). `npm run mobile:census --
--email=census@example.com` and `npm run mobile:budget`: green (the census runs in the default theme). B. `npx
playwright test e2e/theme e2e/shell.boot e2e/settings e2e/overview`, headless, in the app's Terminal panel. C. **The
comp, side by side**: a throwaway Playwright script on the fixtures opens the Panoramica at 1440 in `mastro`, light and
dark, and `comp/03-mastro-panoramica.html` beside it; then, card by card, `comp/03-mastro-tavola.html` against the app — the emblems in the sidebar and
beside each page's name, a chart of every family (the hero curve, a line, a bar, a ring) with its tooltip open, an
empty tile, the loading skeleton, a dialog, a dropdown, the drawer at 390. The piece is checked on the fixtures' account against the Panoramica's cashflow tile (the same income and spending, here to the cent), then with a spending planted above the income (the shortfall on the income's side) and on an account with no row in the month (the sentence). Each difference from the comp
is either one of § 3's adopted choices or a defect to fix; the list is shown to the owner. D. The impeccable
detector on the Panoramica and on Impostazioni in `mastro`, both faces. E. A print preview of the Panoramica and of the
Consulente's book, an email preview and the PDF export from `mastro`: the default costume. F. **The owner, in production
after the PR to `main`**: picks «Mastro» in Impostazioni › Aspetto on his desktop and on his phone — the Panoramica
with its piece, a second page, a dialog — in both faces. G. Throwaway scripts deleted; processes stopped by PID.

## 8. Putting it into service

No rules, no index, no migration, no environment variable.

## 9. Documentation

- `doc/guide/temi.md` — § Il costume gains «Mastro»: its ground, frame, faces, band, charts' dress, piece, drawings; its blind spots (the piece prints cents where the tiles print whole euros; the month's rows dated ahead are in the account, as on the cashflow tile; the saving is the difference of the month, not the saving rate of the verdict; the month is the payload's, so a payload kept from yesterday night still says last month until it is refreshed); § Files gains `components/costumes/mastro.tsx` and `mastro.piece.ts`; «Suites to run» gains `costumeMastro`, `costumePieceMastro`, `e2e/theme.mastro*`.
- `doc/guide/panoramica.md` — «The costume's piece»: one line for «Il conto del mese» and the data it reads.
- DESIGN.md → The Costume Rule — by hand, before and after shown in the PR: the costumes' list gains «Mastro» with its world in one line; line 146's comment on the radii gains this theme's.
- README.md — the themes' list: «Mastro» added.
- CLAUDE.md — «Latest» replaced; the Themes line.
- `doc/esperienza/README.md` § 6 — the row of 60 to `implemented`.

## 10. Declared out of scope

- Mastro's drawn interface icons (ESP-61): until then every icon is lucide's in Mastro's hand.
- The seasonal layers, «Cambia tema ogni mese» and the README's screenshots: their own specs.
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
- Leggi doc/guide/temi.md (§ Il costume, § Adding a theme), doc/guide/panoramica.md (il payload che
  il pezzo legge), doc/guide/velocita.md (§ Registro: dove va la misura del CSS radice),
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

Tre cose PRIMA di scrivere codice. Uno: controlla nell'indice § 6 che ESP-39, ESP-40, ESP-41 e
ESP-42 siano `implemented` (il costume si appoggia al loro contratto: se non lo sono, fermati e
dimmelo). Due: misura il punto di partenza — `npm run perf:build` e `npm run perf:budget --
--dist=.next-perf` sul commit di partenza, e la dimensione gz del CSS radice — e tieni il file. Tre:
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
A commit in develop, ricordami la PR develop → main (regola dell'indice § 8).
```

Model: **Opus 5.5**, effort **medium** — a costume lands on a shared contract (the scope's sixty-one
properties, the gates, the first-load budget) and closes on a side-by-side reading of its comp.
Estimated size: M (the code is written in the dossier: `app/globals.css` gains four blocks, 2 new
source files, 3 touched, 2 new Vitest files, 3 new E2E files, 6 documents).
