# ESP-51 — Temi: Velluto, its drawn icons — «A gioiello»

> Series `doc/esperienza/` (index: [README.md](README.md)). Depends on ESP-43 (the icon door, the set's store,
> `npm run icons:sheet`) and ESP-50 (Velluto whole: its hand, its tokens). Written on 2026-12-05. Decisions **87**,
> **109** (every costume redraws all the interface icons; the owner approves them on a sheet with the lucide glyph
> beside each drawing) and **102** (the comp's card «A gioiello», [comp/09-velluto-tavola.html](comp/09-velluto-tavola.html):
> twelve specimen signs and the set's rule).

## 1. The problem today (evidence on the code)

- **Velluto draws none of the interface icons.** After ESP-50 every icon in Velluto is lucide's glyph in the costume's
  hand (`--costume-icon-stroke: 1.35`, `round` caps, `round` joins); the door's set for `elegant-luxury` does not
  exist (`COSTUME_ICON_THEMES`, `contexts/ColorThemeContext.tsx`).
- **The comp fixes the set's rule and twelve signs, not the set.** A thin round line, an engraver's, with a brilliant — a small rhombus — where the sign pivots: the crossing of the plus, the elbow of the check, the arrow's tip, the pupil. The other names are drawn in this
  session, by that rule.

## 2. Goal and acceptance criteria

1. `components/costumes/elegant-luxury.icons.ts` draws every name of the door (`components/icons/index.ts` on the day) but
   the ones § 3 leaves to lucide; each glyph is one path of strokes (and, where it has solid dots, one of fills) on
   the 24-unit grid. Proof: U1, U2.
2. In Velluto, inside the dashboard and its dialogs, an interface icon is its drawing at the caller's size and colour;
   in every other theme and outside the scope it is lucide's. Proof: X1.
3. The owner has approved the sheet — every name, lucide's glyph beside the drawing, at 24 and at 16, on Velluto's
   card in both faces. Proof: § 7.F.
4. The set's module is fetched only in Velluto; no route's first load grows. Proof: § 7.A.

## 3. Decisions

**Owner's.** 87, 109, 102. The sheet is approved by him, sign by sign: a sign he rejects is redrawn and the sheet
shown again.

**Adopted, reversible.**
- The set's hand is the comp's: stroke 1.35, `round` caps, `miter` joins.
- The comp's specimens are the set's first glyphs, as drawn (§ 4): `Plus`, `X`, `Check`, `ChevronDown`, `Trash2`, `Pencil`, `Loader2`, `Search`, `Calendar`, `TrendingUp`, `Download` — eleven of its twelve. The twelfth, `Eye`, is not a name the app imports on 2026-12-06 (nor are `EyeOff`, `Lock`, `Unlock`): the sheet shows it as a specimen, and it enters the set the day the door has the name — until then a glyph the door does not know turns U2 red.
- Families are drawn together so they agree: the four chevrons and the four arrows are one sign turned; `ChevronsUpDown`, `ArrowUpDown`, `ArrowRightLeft` are built from them; `Plus`/`Minus`/`X`, `Check`/`CheckCircle2`/`Circle` share their body.
- A name whose lucide glyph already obeys the set's rule stays lucide's in the hand and is listed in the module's comment; the sheet shows it as «lucide, nella mano del costume».
- The twelve route icons are not in the set: the navigation draws the emblems (ESP-42).
- Legibility wins over the rule at 16px: a sign that closes up at 16 loses a detail, not a pixel of its box (2 units of margin on every side).

**Overturned.** Nothing.

## 4. Solution

`components/costumes/elegant-luxury.icons.ts` (new):

```ts
import type { CostumeIconSet } from '@/lib/constants/themeCostume';

/**
 * Velluto's drawn interface icons — «A gioiello» (DESIGN.md → The Costume Rule). One path of strokes per sign on
 * lucide's 24-unit grid; a name that is not here is lucide's glyph in the costume's hand.
 */
const set: CostumeIconSet = {
  hand: { strokeWidth: 1.35, strokeLinecap: 'round', strokeLinejoin: 'miter' },
  glyphs: {
    Plus: 'M12 4V9.6M12 14.4V20M4 12H9.6M14.4 12H20M12 9.6L14.4 12L12 14.4L9.6 12Z',
    X: 'M5.5 5.5L10.3 10.3M13.7 13.7L18.5 18.5M18.5 5.5L13.7 10.3M10.3 13.7L5.5 18.5M12 9.6L14.4 12L12 14.4L9.6 12Z',
    Check: 'M4.5 12L8 15.5M11 15.5L19.5 7M9.5 14.8L11.7 17L9.5 19.2L7.3 17Z',
    ChevronDown: 'M5 8.5L10.5 14M13.5 14L19 8.5M12 13.3L14.2 15.5L12 17.7L9.8 15.5Z',
    Trash2: 'M4.5 6.5H19.5M9 6.5V4H15V6.5M6.5 6.5L7.5 20H16.5L17.5 6.5M12 10.5L14.2 13.3L12 16.1L9.8 13.3Z',
    Pencil: 'M14.5 5.5L18.5 9.5L9 19L4.5 19.5L5 15ZM12.5 7.5L16.5 11.5',
    Loader2: 'M12 3.5A8.5 8.5 0 1 1 3.5 12M12 1.3L14.2 3.5L12 5.7L9.8 3.5Z',
    Search: 'M4.5 10.5A6 6 0 1 0 16.5 10.5A6 6 0 1 0 4.5 10.5M15 15L20 20M10.5 8.3L12.7 10.5L10.5 12.7L8.3 10.5Z',
    Calendar: 'M4.5 6.5H19.5V20H4.5ZM4.5 10.5H19.5M8.5 3.5V8M15.5 3.5V8M12 12.9L14.2 15.1L12 17.3L9.8 15.1Z',
    TrendingUp: 'M3.5 17L9 11.5L13 15.5L17.8 10.2M19.5 6.3L21.7 8.5L19.5 10.7L17.3 8.5Z',
    // The comp's «Eye», for the day the app imports the name: 'M2.5 12C6 6.5 18 6.5 21.5 12C18 17.5 6 17.5 2.5 12ZM12 9.2L14.8 12L12 14.8L9.2 12Z'
    Download: 'M12 3.5V10.8M12 10.8L14.2 13L12 15.2L9.8 13ZM6.5 10.5L9.3 13.3M14.7 13.3L17.5 10.5M4.5 17V20H19.5V17',
    // …every other name of the door, drawn by the rule below…
  },
};

export default set;
```

`contexts/ColorThemeContext.tsx` — the icons' store gains `'elegant-luxury': () => import('@/components/costumes/elegant-luxury.icons'),`.

**The rule of the set.** The comp's card says: «La mano arriva subito su tutte le icone dell'app: un filo sottile e tondo, da incisione. Il set a gioiello sostituisce quelle d'interfaccia: lo stesso filo, con un brillante nel punto dove il segno fa perno (l'incrocio del più, il gomito della spunta, la punta della freccia, la pupilla).» As a method:

- Every sign is lucide's skeleton at stroke 1.35 with ONE brilliant: a rhombus of 2.2–2.8 units on the point the sign turns on (a crossing, an elbow, a tip, a centre). A sign with no such point (a plain line, `Minus`) has none.
- The line stops 0.3 units short of the brilliant on each side, so the stone reads at 16px (the specimens' `M12 4V9.6M12 14.4V20`).
- Closed shapes keep lucide's curves; the brilliant sits inside them (the bin, the calendar) or on their handle (the search).
- The spinner is three quarters of a circle with the brilliant at its open end; it turns as lucide's does (the door keeps the caller's `animate-spin`).

**The order of work.** (1) `npm run icons:sheet -- elegant-luxury` with the eleven specimens of the set: the sheet's first state. (2) The
names by family, each family drawn, put on the sheet and looked at at 16px before the next. (3) The whole sheet to the
owner; his remarks; the redraws; the sheet again, until he approves it. (4) Only then the tests' lists are frozen.

## 5. Constraints and traps

- **The labels of this series never enter the code** (index rule 2).
- **A glyph is data, not JSX, and has no colour**: it takes `currentColor` from its caller, as lucide's does.
- **A theme copies no existing product's icons**: the signs are drawn here, from the rule; no icon font, no library, no new dependency.
- **The sheet is never tracked** (`.icons-sheet/` is gitignored) and shows no figure: it holds icons only.
- **`icon-own-stroke`** keeps lucide's glyph (ESP-43): the 10px check of `MilestoneTile` does not change.

## 6. Tests per level (each with the mutation that proves it)

| # | File | Asserts | Mutation that must turn it red |
| --- | --- | --- | --- |
| U1 | `__tests__/costumeIconsElegantLuxury.test.ts` (new) | every glyph's `d` holds only path commands and numbers, every coordinate within 0–24; no glyph holds a colour; the set's hand is § 3's; the names drawn plus the names left to lucide (a list in the test, each with its reason) are exactly the door's names minus the twelve route icons | draw a point at x = 25 |
| U2 | `__tests__/costumeParts.test.ts` (ESP-43's loop) | `unknownGlyphNames` is empty for `elegant-luxury` | add a glyph named `Chek` |
| X1 | `e2e/theme.elegant-luxury.spec.ts` (one test more) | in `elegant-luxury` at 1440: a tile's action icon is an `svg.costume-icon` with its `data-icon`, the caller's box and `currentColor`; the same icon in a dialog and in a dropdown; in Default it has the `lucide` class; the set's chunk is requested in `elegant-luxury` only | remove the loader's line |

## 7. Guided verification (WORKFLOW.md § 2)

A. `npx tsc --noEmit`, `npm run lint`, Vitest under the three zones, `npx knip`, `npm run build`; detached,
`npm run perf:build` and `npm run perf:budget -- --dist=.next-perf`: no route moves (the set is a lazy chunk; its
size, gz, goes in `doc/guide/velocita.md`). B. `npx playwright test e2e/theme e2e/settings`, headless. C. A throwaway
Playwright script on the fixtures, `elegant-luxury` in both faces, at 1440 and 390: the Panoramica, Cashflow with a dialog
open, Impostazioni, the «Altro» drawer — screenshots for the owner beside the sheet. D. The sheet at 100 % and at
200 % zoom: no sign closes up at 16px, no stroke leaves its box. E. Default and one other costume: no icon changed.
F. **The owner**: approves the sheet (in chat, on the file the session opens for him), then, in production after the
PR to `main`, looks at Velluto on his desktop and his phone. G. Throwaway scripts deleted; `.icons-sheet/` untracked.

## 8. Putting it into service

No rules, no index, no migration, no environment variable.

## 9. Documentation

- `doc/guide/temi.md` § La porta delle icone — «Velluto: A gioiello»: the rule in three lines, the names left to lucide and why; «Suites to run» gains `costumeIconsElegantLuxury`.
- CLAUDE.md — «Latest» replaced.
- `doc/esperienza/README.md` § 6 — the row of 51 to `implemented`.

## 10. Declared out of scope

- The 122 category icons and the navigation's emblems.
- Any other costume's set; a change to the door.
- A second tone inside an interface icon.

## 11. The prompt that implements it

```
Ciao, in questa sessione vorrei implementare la spec doc/esperienza/ESP-51-temi-velluto-icone.md

Contesto, prima di toccare qualsiasi file (le regole del repo cambiano il modo di lavorare):
- Leggi WORKFLOW.md (regole di sessione e di collaudo; l'ultima sezione dice come si
  applicano in questo repo)
- Leggi AGENTS.md (pattern, convenzioni, gotcha)
- CLAUDE.md (l'indice: che cos'è e dove sta ogni cosa, lo stato corrente) è già nel
  contesto: usalo per trovare la guida giusta
- Leggi la spec per intero e l'indice della serie doc/esperienza/README.md (decisioni, contratti
  condivisi, regole della serie)
- Leggi doc/guide/temi.md (§ La porta delle icone, § Il costume) e DESIGN.md → The Costume Rule;
  apri la tavola del comp (doc/esperienza/comp/09-velluto-tavola.html: la scheda del set, i dodici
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

Tre cose PRIMA di disegnare. Uno: controlla nell'indice § 6 che ESP-43 e ESP-50 siano `implemented`
(la porta e il costume: se non lo sono, fermati e dimmelo). Due: lancia `npm run icons:sheet --
elegant-luxury` con gli undici segni del § 4 e aprimi il foglio: è il punto di partenza, che approvo o
correggo prima che tu disegni gli altri. Tre: conta i nomi della porta quel giorno e dimmi quanti ne
disegni e quali lasci a lucide, ciascuno con la sua ragione.

Implementa la spec così com'è scritta, nell'ordine del § 4 («The order of work»): gli undici segni del
comp come sono, poi i nomi per famiglia — ogni famiglia disegnata, messa sul foglio e guardata a
16px prima della successiva — poi il foglio intero a me; i miei rilievi, i ridisegni, il foglio di
nuovo, finché lo approvo. SOLO dopo il mio sì congeli le liste dei test (U1, U2), aggiungi X1,
misuri (§ 7.A), fai gli screenshot del § 7.C, scrivi i documenti del § 9 e porti la riga 51 di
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
