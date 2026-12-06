# ESP-57 — Temi: Gettone, its drawn icons — «A pixel»

> Series `doc/esperienza/` (index: [README.md](README.md)). Depends on ESP-43 (the icon door, the set's store,
> `npm run icons:sheet`) and ESP-56 (Gettone whole: its hand, its tokens). Written on 2026-12-05. Decisions **87**,
> **109** (every costume redraws all the interface icons; the owner approves them on a sheet with the lucide glyph
> beside each drawing) and **105** (the comp's card «A pixel», [comp/12-gettone-tavola.html](comp/12-gettone-tavola.html):
> twelve specimen signs and the set's rule).

## 1. The problem today (evidence on the code)

- **Gettone draws none of the interface icons.** After ESP-56 every icon in Gettone is lucide's glyph in the costume's
  hand (`--costume-icon-stroke: 2.2`, `square` caps, `miter` joins); the door's set for `retro-arcade` does not
  exist (`COSTUME_ICON_THEMES`, `contexts/ColorThemeContext.tsx`).
- **The comp fixes the set's rule and twelve signs, not the set.** Every sign is redrawn on a grid of twelve squares, with no curve: horizontal strokes as thick as a pixel, stacked. The other names are drawn in this
  session, by that rule.

## 2. Goal and acceptance criteria

1. `components/costumes/retro-arcade.icons.ts` draws every name of the door (`components/icons/index.ts` on the day) but
   the ones § 3 leaves to lucide; each glyph is one path of strokes (and, where it has solid dots, one of fills) on
   the 24-unit grid. Proof: U1, U2.
2. In Gettone, inside the dashboard and its dialogs, an interface icon is its drawing at the caller's size and colour;
   in every other theme and outside the scope it is lucide's. Proof: X1.
3. The owner has approved the sheet — every name, lucide's glyph beside the drawing, at 24 and at 16, on Gettone's
   card in both faces. Proof: § 7.F.
4. The set's module is fetched only in Gettone; no route's first load grows. Proof: § 7.A.

## 3. Decisions

**Owner's.** 87, 109, 105. The sheet is approved by him, sign by sign: a sign he rejects is redrawn and the sheet
shown again.

**Adopted, reversible.**
- The set's hand is the comp's: stroke 2, `butt` caps, `miter` joins, `shape-rendering: crispEdges`.
- The comp's specimens are the set's first glyphs, as drawn (§ 4): `Plus`, `X`, `Check`, `ChevronDown`, `Trash2`, `Pencil`, `Loader2`, `Search`, `Calendar`, `TrendingUp`, `Download` — eleven of its twelve. The twelfth, `Eye`, is not a name the app imports on 2026-12-06 (nor are `EyeOff`, `Lock`, `Unlock`): the sheet shows it as a specimen, and it enters the set the day the door has the name — until then a glyph the door does not know turns U2 red.
- Families are drawn together so they agree: the four chevrons and the four arrows are one sign turned; `ChevronsUpDown`, `ArrowUpDown`, `ArrowRightLeft` are built from them; `Plus`/`Minus`/`X`, `Check`/`CheckCircle2`/`Circle` share their body.
- A name whose lucide glyph already obeys the set's rule stays lucide's in the hand and is listed in the module's comment; the sheet shows it as «lucide, nella mano del costume».
- The twelve route icons are not in the set: the navigation draws the emblems (ESP-42).
- Legibility wins over the rule at 16px: a sign that closes up at 16 loses a detail, not a pixel of its box (2 units of margin on every side).

**Overturned.** Nothing.

## 4. Solution

`components/costumes/retro-arcade.icons.ts` (new):

```ts
import type { CostumeIconSet } from '@/lib/constants/themeCostume';

/**
 * Gettone's drawn interface icons — «A pixel» (DESIGN.md → The Costume Rule). One path of strokes per sign on
 * lucide's 24-unit grid; a name that is not here is lucide's glyph in the costume's hand.
 */
const set: CostumeIconSet = {
  hand: { strokeWidth: 2, strokeLinecap: 'butt', strokeLinejoin: 'miter' },
  glyphs: {
    Plus: 'M10 5H14M10 7H14M10 9H14M4 11H20M4 13H20M10 15H14M10 17H14M10 19H14',
    X: 'M4 5H8M16 5H20M4 7H10M14 7H20M6 9H18M8 11H16M8 13H16M6 15H18M4 17H10M14 17H20M4 19H8M16 19H20',
    Check: 'M18 5H22M16 7H22M14 9H20M2 11H6M12 11H18M2 13H8M10 13H16M4 15H14M6 17H12M8 19H10',
    ChevronDown: 'M2 7H6M18 7H22M2 9H8M16 9H22M4 11H10M14 11H20M6 13H18M8 15H16M10 17H14',
    Trash2: 'M8 3H16M2 5H22M4 9H20M4 11H6M8 11H10M14 11H16M18 11H20M4 13H6M8 13H10M14 13H16M18 13H20M4 15H6M8 15H10M14 15H16M18 15H20M4 17H6M8 17H10M14 17H16M18 17H20M4 19H20',
    Pencil: 'M16 3H20M14 5H22M12 7H20M10 9H18M8 11H16M6 13H14M4 15H12M2 17H4M6 17H10M2 19H8',
    Loader2: 'M4 3H20M4 5H6M18 5H20M6 7H8M16 7H18M8 9H16M10 11H14M10 13H14M8 15H10M14 15H16M6 17H8M10 17H14M16 17H18M4 19H6M8 19H16M18 19H20M4 21H20',
    Search: 'M6 3H14M4 5H6M14 5H16M2 7H4M16 7H18M2 9H4M16 9H18M2 11H4M16 11H18M4 13H6M14 13H16M6 15H16M14 17H20M16 19H22M18 21H22',
    Calendar: 'M6 3H8M16 3H18M2 5H22M2 7H22M2 9H4M20 9H22M2 11H4M6 11H10M12 11H16M20 11H22M2 13H4M20 13H22M2 15H4M6 15H10M12 15H16M20 15H22M2 17H4M20 17H22M2 19H22',
    TrendingUp: 'M12 3H22M16 5H22M14 7H22M12 9H18M20 9H22M10 11H16M20 11H22M2 13H4M8 13H14M2 15H12M4 17H10M6 19H8',
    // The comp's «Eye», for the day the app imports the name: 'M6 5H18M4 7H6M18 7H20M2 9H4M8 9H16M20 9H22M2 11H4M8 11H16M20 11H22M2 13H4M8 13H16M20 13H22M4 15H6M18 15H20M6 17H18'
    Download: 'M10 1H14M10 3H14M10 5H14M2 7H6M10 7H14M18 7H22M4 9H8M10 9H14M16 9H20M6 11H18M8 13H16M10 15H14M2 19H22M2 21H22',
    // …every other name of the door, drawn by the rule below…
  },
};

export default set;
```

`contexts/ColorThemeContext.tsx` — the icons' store gains `'retro-arcade': () => import('@/components/costumes/retro-arcade.icons'),`.

**The rule of the set.** The comp's card says: «La mano arriva subito su tutte le icone dell'app: tratto pieno, punte squadrate, spigoli vivi. Il set a pixel sostituisce quelle d'interfaccia: ogni segno è ridisegnato su una griglia di dodici quadretti, senza curve.» As a method:

- A sign is twelve rows of twelve cells; each run of filled cells in a row is one horizontal stroke 2 units thick (`M{x} {y}H{x2}`, the specimens' form): the glyph is a single path of such strokes on the 24-unit grid.
- No curve and no diagonal stroke: a slope is a staircase of cells, a circle an octagon of runs.
- Butt caps and `crispEdges`: the hand of the set is `{ strokeWidth: 2, strokeLinecap: 'butt' }` and the door adds `shape-rendering: crispEdges` for this set (a key of the set's hand, as the emblems').
- One empty cell at least between two parts of a sign, at every size; the spinner is the hourglass of the specimen and does not turn — the door drops `animate-spin` for a glyph the set marks still.

**The order of work.** (1) `npm run icons:sheet -- retro-arcade` with the eleven specimens of the set: the sheet's first state. (2) The
names by family, each family drawn, put on the sheet and looked at at 16px before the next. (3) The whole sheet to the
owner; his remarks; the redraws; the sheet again, until he approves it. (4) Only then the tests' lists are frozen.

## 5. Constraints and traps

- **The labels of this series never enter the code** (index rule 2).
- **A glyph is data, not JSX, and has no colour**: it takes `currentColor` from its caller, as lucide's does.
- **A theme copies no existing product's icons**: the signs are drawn here, from the rule; no icon font, no library, no new dependency.
- **The sheet is never tracked** (`.icons-sheet/` is gitignored) and shows no figure: it holds icons only.
- **`icon-own-stroke`** keeps lucide's glyph (ESP-43): the 10px check of `MilestoneTile` does not change.
- **The set's hand has a fourth key and a still glyph**: `CostumeIconSet.hand` gains the optional `shapeRendering` (the type `CostumeHand` already has it) and the set an optional `still: string[]` — the names whose glyph does not take the caller's `animate-spin` (here `Loader2`). Both are added to ESP-43's contract by this session, with a test each (U1).

## 6. Tests per level (each with the mutation that proves it)

| # | File | Asserts | Mutation that must turn it red |
| --- | --- | --- | --- |
| U1 | `__tests__/costumeIconsRetroArcade.test.ts` (new) | every glyph's `d` holds only path commands and numbers, every coordinate within 0–24; no glyph holds a colour; the set's hand is § 3's; the names drawn plus the names left to lucide (a list in the test, each with its reason) are exactly the door's names minus the twelve route icons | draw a point at x = 25 |
| U2 | `__tests__/costumeParts.test.ts` (ESP-43's loop) | `unknownGlyphNames` is empty for `retro-arcade` | add a glyph named `Chek` |
| X1 | `e2e/theme.retro-arcade.spec.ts` (one test more) | in `retro-arcade` at 1440: a tile's action icon is an `svg.costume-icon` with its `data-icon`, the caller's box and `currentColor`; the same icon in a dialog and in a dropdown; in Default it has the `lucide` class; the set's chunk is requested in `retro-arcade` only | remove the loader's line |

## 7. Guided verification (WORKFLOW.md § 2)

A. `npx tsc --noEmit`, `npm run lint`, Vitest under the three zones, `npx knip`, `npm run build`; detached,
`npm run perf:build` and `npm run perf:budget -- --dist=.next-perf`: no route moves (the set is a lazy chunk; its
size, gz, goes in `doc/guide/velocita.md`). B. `npx playwright test e2e/theme e2e/settings`, headless. C. A throwaway
Playwright script on the fixtures, `retro-arcade` in both faces, at 1440 and 390: the Panoramica, Cashflow with a dialog
open, Impostazioni, the «Altro» drawer — screenshots for the owner beside the sheet. D. The sheet at 100 % and at
200 % zoom: no sign closes up at 16px, no stroke leaves its box. E. Default and one other costume: no icon changed.
F. **The owner**: approves the sheet (in chat, on the file the session opens for him), then, in production after the
PR to `main`, looks at Gettone on his desktop and his phone. G. Throwaway scripts deleted; `.icons-sheet/` untracked.

## 8. Putting it into service

No rules, no index, no migration, no environment variable.

## 9. Documentation

- `doc/guide/temi.md` § La porta delle icone — «Gettone: A pixel»: the rule in three lines, the names left to lucide and why; «Suites to run» gains `costumeIconsRetroArcade`.
- CLAUDE.md — «Latest» replaced.
- `doc/esperienza/README.md` § 6 — the row of 57 to `implemented`.

## 10. Declared out of scope

- The 122 category icons and the navigation's emblems.
- Any other costume's set; a change to the door.
- A second tone inside an interface icon.

## 11. The prompt that implements it

```
Ciao, in questa sessione vorrei implementare la spec doc/esperienza/ESP-57-temi-gettone-icone.md

Contesto, prima di toccare qualsiasi file (le regole del repo cambiano il modo di lavorare):
- Leggi WORKFLOW.md (regole di sessione e di collaudo; l'ultima sezione dice come si
  applicano in questo repo)
- Leggi AGENTS.md (pattern, convenzioni, gotcha)
- CLAUDE.md (l'indice: che cos'è e dove sta ogni cosa, lo stato corrente) è già nel
  contesto: usalo per trovare la guida giusta
- Leggi la spec per intero e l'indice della serie doc/esperienza/README.md (decisioni, contratti
  condivisi, regole della serie)
- Leggi doc/guide/temi.md (§ La porta delle icone, § Il costume) e DESIGN.md → The Costume Rule;
  apri la tavola del comp (doc/esperienza/comp/12-gettone-tavola.html: la scheda del set, i dodici
  segni e la regola) e `components/icons/index.ts` (i nomi della porta, quel giorno)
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

Tre cose PRIMA di disegnare. Uno: controlla nell'indice § 6 che ESP-43 e ESP-56 siano `implemented`
(la porta e il costume: se non lo sono, fermati e dimmelo). Due: lancia `npm run icons:sheet --
retro-arcade` con gli undici segni del § 4 e aprimi il foglio: è il punto di partenza, che approvo o
correggo prima che tu disegni gli altri. Tre: conta i nomi della porta quel giorno e dimmi quanti ne
disegni e quali lasci a lucide, ciascuno con la sua ragione.

Implementa la spec così com'è scritta, nell'ordine del § 4 («The order of work»): gli undici segni del
comp come sono, poi i nomi per famiglia — ogni famiglia disegnata, messa sul foglio e guardata a
16px prima della successiva — poi il foglio intero a me; i miei rilievi, i ridisegni, il foglio di
nuovo, finché lo approvo. SOLO dopo il mio sì congeli le liste dei test (U1, U2), aggiungi X1,
misuri (§ 7.A), fai gli screenshot del § 7.C, scrivi i documenti del § 9 e porti la riga 57 di
doc/esperienza/README.md § 6 a `implemented`. OGNI test del § 6 va visto rosso con la sua mutazione
prima di tenerlo. Niente agenti per disegnare: i segni di una famiglia li disegna una mano sola, la
tua.

Nessun modello si chiama in questa sessione.

Fermati e chiedimi se: un segno non si legge a 16px nemmeno togliendo un dettaglio (mostrami due
varianti sul foglio); la regola del set non si applica a una famiglia intera; un segno somiglia a
quello di un prodotto esistente; la porta ha un nome che non sai se è d'interfaccia o di rotta; una
rotta cresce nel primo caricamento; un'icona cambia in un altro tema.

Collaudo: § 7 (A–E da te, con script usa-e-getta; F la faccio io quando mi dici «pronto»). Un
branch, un commit, solo dopo il mio OK con il riassunto del diff. SESSION_NOTES.md non si committa.
A commit in develop, ricordami la PR develop → main (regola dell'indice § 8).
```

Model: **Fable 5.2**, effort **medium** — taste work: about a hundred signs drawn by one rule,
judged by eye at 16px and approved on a sheet.
Estimated size: L (1 new source file of about a hundred glyphs, 1 loader line, 1 new Vitest file and
1 extended, 1 E2E test, 3 documents).
