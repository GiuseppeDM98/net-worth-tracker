# ESP-52 — Temi: Erbario, the costume whole

> Series `doc/esperienza/` (index: [README.md](README.md)). Depends on ESP-39, ESP-40, ESP-41 and ESP-42 (the
> contract: sixty-one scope properties, a lazy module per costume, the piece's slot, the two drawings, the hand of
> the icons). Written on 2026-12-05; every `file:line` is cited @ a17ae44d. Decision **97**: the comp is
> approved whole — [comp/04-erbario-panoramica.html](comp/04-erbario-panoramica.html) and [comp/04-erbario-tavola.html](comp/04-erbario-tavola.html), light first, then «La serra di notte» (dark). The code of § 4 is in three files of
> this dossier, generated from the comp's own data and checked against it: [costumi/erbario.css.txt](costumi/erbario.css.txt),
> [costumi/erbario.tsx.txt](costumi/erbario.tsx.txt), [costumi/erbario.piece.ts.txt](costumi/erbario.piece.ts.txt). Its drawn
> interface icons are ESP-53.

## 1. The problem today (evidence on the code)

- **There is no theme `erbario`.** `COLOR_THEMES` holds eight ids (`lib/constants/colorTheme.ts:17-26`) and `app/globals.css` no block for it. Decisions 76 and 89 add «Erbario»; decision 97 approves its comp whole.
- **Its colours are new too**: a theme's palette is some forty-five tokens a face, the nine chart slots included, and every one is held by a gate (contrast, distance between the chart colours: `doc/guide/temi.md` § Adding a theme).

## 2. Goal and acceptance criteria

1. `erbario` wears the comp's costume in both faces, inside the dashboard and its dialogs: the dotted paper on the ground, a specimen plate's inner line on every tile and dialog, Cormorant Garamond italic on headings and Cormorant small capitals on labels, a fine round stroke on every icon, the charts on a dotted grid with a leaf on the last point. Proof: X1, § 7.C.
2. Its two scope blocks declare the sixty-one properties and every gate that measures a theme is green on it.
   Proof: U1, U5.
3. On the Panoramica at ≥ 1440 it draws its piece, «La serra degli obiettivi»: one potted plant per goal in progress, taller the closer the goal: one pair of leaves under 50 %, two up to 75 %, three and a bud beyond; an account with no goal in progress has no slot. Below `desktop:` nothing of
   it exists. Proof: U3, U4, X1.
4. An absence carries its drawing beside the words and a wait its five steps: a pot with its soil and no plant, a seed beside it; five sprouts that grow one after another. Proof: U2, U4.
5. The emails, the PDF, a print, the landing and the access pages do not change. Proof: § 7.E.
6. No route's first load grows by more than 0.3 KB gz; the costume's faces are fetched only when a heading or an
   eyebrow paints with them. Proof: § 7.A.
7. «Erbario» is a theme anyone can pick in Impostazioni › Aspetto, on every account type. Proof: U6, X2.

## 3. Decisions

**Owner's.** 97 (the comp, whole); 83 and 88 (the charts in the costume, the drawings beside
the words); the Costume Rule's five limits, kept.

**Adopted, reversible.**
- The piece shows the first four goals and counts the rest («e 2 altri»): four pots keep each name legible at 1440.
- A goal's name wears the heading face through the scope's properties, at 19px: the class `costume-heading` would give it the page heading's 40px.
- The bud is the accent — the seed's amber — at 55 % inside its own outline (the comp fills it with the third chart colour: a drawing borrows no chart slot for an ornament).
- The grid's dots are short dashes (1.2 on, 3.9 off): the comp's round dots need a round cap, and the charts' dress has none for the grid.
- The ring's circle is a hairline (the comp dots it): a dotted circle is not one gradient.
- The sprig of the band is an image with its stroke spelled out, one per face; the two hairlines follow `--costume-ornament`.
- In dark the plate's line follows `--costume-ornament` (the comp uses the label's lighter green).
- `--costume-page-generated-fill` is `var(--card)`: the one fill the AI accent is measured on in a costume (K7).
- The ring's ornament sits at 69 % of the ring's radius: the comp draws it inside its own, smaller ring; here the free band is 61–77 % (the figure inside, the arcs outside).
- The comp's values are taken as written (sizes in px, colours in oklch); where a colour of the dress equals a token of the theme it is written as that token, so the other face follows without a second declaration.

**Overturned.** Nothing.

## 4. Solution

### 4.1 The registry and the faces

`COLOR_THEMES` gains `'erbario'` (at the end of the list); `COLOR_THEME_META` gains

```ts
  erbario: { name: 'Erbario', description: 'Tavola botanica e serra', costume: { piece: { height: 76, needs: 'goals' }, emptyArt: true, waitArt: true } },
```

`contexts/ColorThemeContext.tsx` — the parts' loaders gain `erbario: () => import('@/components/costumes/erbario'),`. `app/layout.tsx`: the import from `next/font/google` gains `Cormorant_Garamond`, `Cormorant_SC`, and

```ts
// The Erbario costume's heading face, a herbarium's hand: named only by `--costume-heading-font` (doc/guide/temi.md § Il costume).
const cormorantGaramond = Cormorant_Garamond({ weight: '500', style: 'italic', subsets: ['latin'], variable: '--font-cormorant-garamond', preload: false });

// The Erbario costume's label face, a specimen's small capitals: named only by `--costume-eyebrow-font`.
const cormorantSc = Cormorant_SC({ weight: '500', subsets: ['latin'], variable: '--font-cormorant-sc', preload: false });
```

with `cormorantGaramond.variable` and `cormorantSc.variable` added to the `<html>` class list beside the other faces. Cormorant Garamond: OFL, Catharsis Fonts; Cormorant SC: OFL, Catharsis Fonts; served by `next/font` from the app's own origin, no new dependency.

### 4.2 The palette

New. The two palette blocks open [costumi/erbario.css.txt](costumi/erbario.css.txt): every token a theme declares (the list of Egeo's block, `app/globals.css:750-791`) in both faces, the nine chart slots included. Pitched here on 2026-12-05 and held by the gates: the floors of contrast (`mutedForegroundContrast`, `themeContrast` — every chart slot at 3:1 on the card included —, `actionColorContrast`, `themeCostumeContrast`) and of distance (`chartPaletteDistinctness`: ΔE00 ≥ 14 between any two slots and from `--muted-foreground`, the lightness bounds, the hue kept across the two faces) — measured with the blocks inserted in `app/globals.css` and the id in the registry, then removed. The comp shows six chart colours: they keep hue and chroma; re-pitched in lightness alone, as the rule of 2026-12-04 has it: slot 3 0.68 → 0.65. Slots 7–9, which the comp does not show, were found by search inside those floors.

### 4.3 The scope blocks — [costumi/erbario.css.txt](costumi/erbario.css.txt)

The file's four blocks go after the last costume theme's and before the banner «Theme costume» (`app/globals.css:999`). What the sixty-one values draw:

| Part | The dress |
| --- | --- |
| Ground | a pressing paper's dots, 1px every 22px — a grey green at 38 % in light, a pale green at 22 % in dark — over `--background` |
| Tile, dialog | radius 3px, the theme's 1px border; a specimen plate's hairline 4px inside the edge, the ornament at 55 % |
| Headings | Cormorant Garamond italic 500, 40px at ≥ 1440; wordmark 23px |
| Eyebrows | Cormorant SC 500 (small capitals, no `uppercase`), +0.06em, 15px, the dark green; the page label 13px, the shell's group labels 11px |
| Band | 14px: a hairline, a sprig of two leaves in the middle, a hairline |
| Controls | frame 3px; pills and chips keep the site's radii |
| Charts | grid: dots of 1.2px every 5.1px, the ornament at 55 %; lines round-capped, round-joined; the hero curve 1.7 wide over a flat 9 % area; bars without a stroke |
| Ring | a hairline at 69 % of the radius, the ornament at 70 % |
| Tooltip | a specimen's tag: the card with a hairline 3px in, and a 16px shadow of the foreground at 14 % |
| Icons' hand | stroke 1.4, round caps, round joins |

The light block holds all sixty-one; the dark block only what differs (the list's rule, `lib/constants/themeCostume.ts`).

### 4.4 The module — [costumi/erbario.tsx.txt](costumi/erbario.tsx.txt) → `components/costumes/erbario.tsx`

Copied as it is. It holds: the twelve page emblems (the greenhouse on the Panoramica and as the fallback, then tree, watering can, lens on a leaf, sprout, a trunk's rings, flower, flower beds, sun, acorn, bee, trowel — one tone, the ornament); the hero curve's parts (a ground line in the ornament under the curve, and a leaf on the last point); the
drawing beside an absence (a pot with its soil and no plant, and a seed beside it in the accent); the wait's five steps (five sprouts, each taller than the one before, that grow one after another; the last one carries a bud); the piece's component. Every paint
is a token of `COSTUME_PAINT`, `chartPaint` or `paintAt`: no literal colour.

### 4.5 The piece — «La serra degli obiettivi»

What it reads: the goals in progress the payload already holds (`goalProgressList`, built by `rankGoalProgress`, `lib/utils/dashboardOverviewUtils.ts:344`: priority first, then the furthest along; a goal at 100 % or without a target amount is not in it). What it draws: a pot per goal, its name in the heading face at 19px and its progress in Geist Mono («82,7%», one decimal, `formatPercentageIt`):

| Progress | The plant |
| --- | --- |
| under 50 % | one pair of leaves |
| 50 % to under 75 % | two pairs |
| 75 % to under 100 % | three pairs and a bud |

| Case | What it shows |
| --- | --- |
| one to four goals in progress | a pot each, sharing the width |
| more than four | the first four, then «e 2 altri» («e 1 altro») |
| no goal in progress (the feature off, none set, every one reached) | no slot at all: the registry's piece says `needs: 'goals'` |

**The comp's flower at 100 % is not drawn**: a reached goal leaves the list, so the bud is the plant's last stage. The slot: 1 + 8 + 56 + 10 + 1 = 76.

**The gate.** `CostumePieceMeta` gains `needs?: 'goals'` (`lib/constants/colorTheme.ts`, pure data); `lib/utils/overviewSummary.ts` gains

~~~ts
/** The goals in progress, in the Panoramica's order: the list, or the single goal of a payload older than it. */
export function goalsInProgress(overview: DashboardOverviewPayload): DashboardOverviewGoalProgress[] {
  return overview.goalProgressList ?? (overview.goalProgress ? [overview.goalProgress] : []);
}
~~~

which `describeOverviewAsides` (its line 184 today) and the selector read; and `CostumePieceSlot`'s gate becomes

~~~tsx
  if (!meta || (overview && (!hasCostumePiece(overview) || (meta.needs === 'goals' && goalsInProgress(overview).length === 0)))) return null;
~~~

While the page waits for its data the slot is there, as for every piece; it leaves when the data says there is no goal.

The pure selector is [costumi/erbario.piece.ts.txt](costumi/erbario.piece.ts.txt) → `components/costumes/erbario.piece.ts`; the
component (in the module) only draws its model. The slot is 76px high (`COLOR_THEME_META`).

### 4.6 What else moves

- **The theme's id.** `COLOR_THEMES` gains `'erbario'` at the end of the list; the init script's lists, Aspetto's swatches and the validation of a stored theme derive from the registry and need no line of their own.
- **The counts in the words.** README.md:138 («Eight selectable color themes») and `doc/guide/temi.md:136` name the themes: each gains this one (§ 9).
- **The piece's gate** (§ 4.5): `needs` in the registry's type, `goalsInProgress` in `lib/utils/overviewSummary.ts`, the slot's condition in `components/dashboard/overview/CostumePieceSlot.tsx`. No other costume declares `needs`.

## 5. Constraints and traps

- **The labels of this series never enter the code** (index rule 2).
- **No literal colour under `components/costumes/`** (ESP-39's scan): a tone the costume needs and no token gives is `--costume-accent`, declared in the scope blocks.
- **Every figure stays Geist Mono**, a digit inside a heading included (`.costume-figure`, `components/ui/heading-text.tsx`); a piece prints its figures in `font-mono`, outside any heading.
- **The faces are `preload: false`** and named only by the scope's properties: a `className` that names one elsewhere fetches it for every theme.
- **The print reset wins**: on paper the costume is the default one; nothing here adds a rule outside the gated section.
- **Never `costume-heading` inside a piece**: at ≥ 1440 the class sets the page heading's size, and the piece lives only there.
- **A goal's name is the user's text**: it goes through `HeadingText`, so a digit in it stays Geist Mono, and it truncates instead of wrapping.
- **The 15px small capitals are 5px taller than Default's eyebrows**: a tile's header grows; the costume suites' no-overflow guards run at 390 and on both tablet viewports.
- **Cormorant is light at small sizes**: nothing but headings, eyebrows and the piece's names wears it; a row, a figure, a button keep Geist.
- **The sprig's colour is written twice** (the data URI of each face) and must equal that face's `--costume-ornament`: U1's loop does not see inside a URI, X1 does.

## 6. Tests per level (each with the mutation that proves it)

| # | File | Asserts | Mutation that must turn it red |
| --- | --- | --- | --- |
| U1 | `__tests__/themeCostume.test.ts` (its loop over `COSTUME_THEMES`) | `erbario`'s light scope block declares the sixty-one properties in the list's order; its selectors are the two of § 4.3 | delete `--costume-icon-join` from the block |
| U2 | `__tests__/costumeParts.test.ts` (its loops) | the module's `piece`, `empty`, `wait` agree with the registry; the wait has five steps within `WAIT_ART_BOX`; no file of `components/costumes/` holds a literal colour | set `waitArt: false` in the registry |
| U3 | `__tests__/costumePieceErbario.test.ts` (new) | three goals at 82.7 / 39.4 / 72.5 %: three pots with 3 pairs + bud, 1 pair, 2 pairs, in the payload's order; 50 % is two pairs, 75 % three and a bud, 49.99 % one; six goals: four pots and `more` 2; a payload with `goalProgress` only (no list): one pot; none: `null` | give the bud from 50 % (`progress >= 50`) |
| U4 | `__tests__/costumeErbario.test.tsx` (new, `dom`) | the module renders: twelve emblems, each an `svg` child with no `oklch(` in its markup; the piece, given the fixture payload, is a `section` named «La serra degli obiettivi» with a list item per goal, each name and its percentage in `font-mono`; with six goals, «e 2 altri»; the absence's art and the wait's five steps render | return `null` from the piece when its model is complete |
| U5 | `__tests__/{chartPaletteDistinctness,mutedForegroundContrast,actionColorContrast,themeContrast,themeCostumeContrast}.test.ts` (their loops) | green on `erbario`, both faces: K1–K8 on the costume's ground, eyebrow ink, ornament, accent | set the light `--costume-eyebrow-color` to `oklch(0.58 0.09 150)` |
| U6 | `__tests__/colorTheme.test.ts`, `__tests__/aspettoTab.test.tsx` (their loops) | the registry has `erbario` named «Erbario»; `isColorTheme('erbario')` is true; the init script accepts it; Aspetto lists its swatch | rename the id |
| U7 | `__tests__/costumePieceSlot.test.tsx` (extended), `__tests__/overviewSummary.test.ts` (extended) | a costume whose piece says `needs: 'goals'`: with a goal in progress the slot is there at the registry's height; with none it is not rendered; `overview: null` → the slot; a costume without `needs` keeps its slot on an account with no goal; `goalsInProgress` returns the list, the single goal of an old payload, or `[]` | drop the `needs` clause from the slot's gate |
| X1 | `e2e/theme.erbario.spec.ts`, `theme.erbario.mobile.spec.ts`, `theme.erbario.tablet.spec.ts` (new) | at 1440, light and dark: the first tile's inner hairline (an inset `box-shadow`) and 3px radius; a tile eyebrow at 15px in Cormorant SC, the verdict heading in Cormorant Garamond italic; the header band 14px high, its sprig's stroke equal to the computed `--costume-ornament`; the sidebar's twelve emblems; the hero's end mark; a ring's `::before` background not `none`; an icon's computed `stroke-width` 1.4 × its box / 24; the piece in its slot, 76px, and `layoutShiftSince` 0 with the module's chunk held; at 390 and on both tablet viewports no piece, no horizontal overflow, the heading in its face | drop `--costume-eyebrow-font` back to the heading face |
| X2 | `e2e/theme.costume{,.mobile,.tablet,.analisi,.hof}.spec.ts`, `e2e/shell.boot*.spec.ts` (their loops over the registry) | green with `erbario` among the costumes: the face, the scope, the portalled surfaces, the boot without a flash | — (the loops name no theme) |

## 7. Guided verification (WORKFLOW.md § 2)

A. `npx tsc --noEmit`, `npm run lint`, Vitest under the three zones, `npx knip`, `npm run build`. Detached:
`npm run perf:build`, `npm run perf:budget -- --dist=.next-perf` — no route more than 0.3 KB gz above the starting
commit; the costume's module is a chunk no route loads first; the root CSS grows by this costume's blocks only
(its size before and after goes in the session's notes and in `doc/guide/velocita.md`). `npm run mobile:census --
--email=census@example.com` and `npm run mobile:budget`: green (the census runs in the default theme). B. `npx
playwright test e2e/theme e2e/shell.boot e2e/settings e2e/overview`, headless, in the app's Terminal panel. C. **The
comp, side by side**: a throwaway Playwright script on the fixtures opens the Panoramica at 1440 in `erbario`, light and
dark, and `comp/04-erbario-panoramica.html` beside it; then, card by card, `comp/04-erbario-tavola.html` against the app — the emblems in the sidebar and
beside each page's name, a chart of every family (the hero curve, a line, a bar, a ring) with its tooltip open, an
empty tile, the loading skeleton, a dialog, a dropdown, the drawer at 390. The piece is checked on the fixtures' account with three goals planted at 82.7, 39.4 and 72.5 % (the comp's), with six, and with none (no slot, the header band right above the verdict). Each difference from the comp
is either one of § 3's adopted choices or a defect to fix; the list is shown to the owner. D. The impeccable
detector on the Panoramica and on Impostazioni in `erbario`, both faces. E. A print preview of the Panoramica and of the
Consulente's book, an email preview and the PDF export from `erbario`: the default costume. F. **The owner, in production
after the PR to `main`**: picks «Erbario» in Impostazioni › Aspetto on his desktop and on his phone — the Panoramica
with its piece, a second page, a dialog — in both faces. G. Throwaway scripts deleted; processes stopped by PID.

## 8. Putting it into service

No rules, no index, no migration, no environment variable.

## 9. Documentation

- `doc/guide/temi.md` — § Il costume gains «Erbario»: its ground, frame, faces, band, charts' dress, piece, drawings; its blind spots (a reached goal leaves the greenhouse (no flower is ever drawn); an account without a goal in progress has no piece; beyond four goals the rest is a count); § Files gains `components/costumes/erbario.tsx` and `erbario.piece.ts`; «Suites to run» gains `costumeErbario`, `costumePieceErbario`, `e2e/theme.erbario*`.
- `doc/guide/panoramica.md` — «The costume's piece»: one line for «La serra degli obiettivi» and the data it reads.
- DESIGN.md → The Costume Rule — by hand, before and after shown in the PR: the costumes' list gains «Erbario» with its world in one line; line 146's comment on the radii gains this theme's.
- README.md — the themes' list: «Erbario» added.
- CLAUDE.md — «Latest» replaced; the Themes line.
- `doc/esperienza/README.md` § 6 — the row of 52 to `implemented`.

## 10. Declared out of scope

- Erbario's drawn interface icons (ESP-53): until then every icon is lucide's in Erbario's hand.
- The seasonal layers, «Cambia tema ogni mese» and the README's screenshots: their own specs.
- The flower of a reached goal.
- A link from a pot to the goal: the piece opens nothing.

## 11. The prompt that implements it

```
Ciao, in questa sessione vorrei implementare la spec doc/esperienza/ESP-52-temi-erbario.md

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
  (doc/esperienza/comp/04-erbario-panoramica.html e 04-erbario-tavola.html) e i file del dossier
  doc/esperienza/costumi/erbario.*.txt, e doc/guide/fire-obiettivi.md (gli obiettivi che il pezzo
  disegna)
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
palette (§ 4.2): i due blocchi nuovi, che aprono il file `costumi/erbario.css.txt`; i blocchi di
scope copiati da `costumi/erbario.css.txt` (§ 4.3) con U1 e U5; il modulo copiato da
`costumi/erbario.tsx.txt` e il selettore da `costumi/erbario.piece.ts.txt` (§ 4.4, § 4.5) con U2, U3
e U4; ciò che altro si muove (§ 4.6) con gli altri test U del § 6; poi X1 e X2, la misura del § 7.A,
il confronto col comp del § 7.C, i documenti del § 9 (DESIGN.md a mano, prima/dopo) e la riga 52 di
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
