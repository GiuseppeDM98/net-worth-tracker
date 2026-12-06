# ESP-65 — Temi: Neon, its drawn icons — «Al neon»

> Series `doc/esperienza/` (index: [README.md](README.md)). Depends on ESP-43 (the icon door, the set's store,
> `npm run icons:sheet`) and ESP-64 (Neon whole: its hand, its tokens). Written on 2026-12-05. Decisions **87**,
> **109** (every costume redraws all the interface icons; the owner approves them on a sheet with the lucide glyph
> beside each drawing) and **104** (the comp's card «Al neon», [comp/11-neon-tavola.html](comp/11-neon-tavola.html):
> twelve specimen signs and the set's rule).

## 1. The problem today (evidence on the code)

- **Neon draws none of the interface icons.** After ESP-64 every icon in Neon is lucide's glyph in the costume's
  hand (`--costume-icon-stroke: 1.9`, `round` caps, `round` joins); the door's set for `cyberpunk` does not
  exist (`COSTUME_ICON_THEMES`, `contexts/ColorThemeContext.tsx`).
- **The comp fixes the set's rule and twelve signs, not the set.** A full round stroke, a tube's — and the tube breaks where it would turn behind itself, so every sign has a gap: the elbow of the check, the tip of the arrow, the corners of the eye. The other names are drawn in this
  session, by that rule.

## 2. Goal and acceptance criteria

1. `components/costumes/cyberpunk.icons.ts` draws every name of the door (`components/icons/index.ts` on the day) but
   the ones § 3 leaves to lucide; each glyph is one path of strokes (and, where it has solid dots, one of fills) on
   the 24-unit grid. Proof: U1, U2.
2. In Neon, inside the dashboard and its dialogs, an interface icon is its drawing at the caller's size and colour;
   in every other theme and outside the scope it is lucide's. Proof: X1.
3. The owner has approved the sheet — every name, lucide's glyph beside the drawing, at 24 and at 16, on Neon's
   card in both faces. Proof: § 7.F.
4. The set's module is fetched only in Neon; no route's first load grows. Proof: § 7.A.

## 3. Decisions

**Owner's.** 87, 109, 104. The sheet is approved by him, sign by sign: a sign he rejects is redrawn and the sheet
shown again.

**Adopted, reversible.**
- The set's hand is the comp's: stroke 1.9, `round` caps, `round` joins.
- The comp's specimens are the set's first glyphs, as drawn (§ 4): `Plus`, `X`, `Check`, `ChevronDown`, `Trash2`, `Pencil`, `Loader2`, `Search`, `Calendar`, `TrendingUp`, `Download` — eleven of its twelve. The twelfth, `Eye`, is not a name the app imports on 2026-12-06 (nor are `EyeOff`, `Lock`, `Unlock`): the sheet shows it as a specimen, and it enters the set the day the door has the name — until then a glyph the door does not know turns U2 red.
- Families are drawn together so they agree: the four chevrons and the four arrows are one sign turned; `ChevronsUpDown`, `ArrowUpDown`, `ArrowRightLeft` are built from them; `Plus`/`Minus`/`X`, `Check`/`CheckCircle2`/`Circle` share their body.
- A name whose lucide glyph already obeys the set's rule stays lucide's in the hand and is listed in the module's comment; the sheet shows it as «lucide, nella mano del costume».
- The twelve route icons are not in the set: the navigation draws the emblems (ESP-42).
- Legibility wins over the rule at 16px: a sign that closes up at 16 loses a detail, not a pixel of its box (2 units of margin on every side).

**Overturned.** Nothing.

## 4. Solution

`components/costumes/cyberpunk.icons.ts` (new):

```ts
import type { CostumeIconSet } from '@/lib/constants/themeCostume';

/**
 * Neon's drawn interface icons — «Al neon» (DESIGN.md → The Costume Rule). One path of strokes per sign on
 * lucide's 24-unit grid; a name that is not here is lucide's glyph in the costume's hand.
 */
const set: CostumeIconSet = {
  hand: { strokeWidth: 1.9, strokeLinecap: 'round', strokeLinejoin: 'round' },
  glyphs: {
    Plus: 'M12 5V19M5 12H9M15 12H19',
    X: 'M6.5 6.5L17.5 17.5M17.5 6.5L14 10M10 14L6.5 17.5',
    Check: 'M4.5 12.5L8 16M11 16.5L19.5 7',
    ChevronDown: 'M5.5 9L10 13.5M14 13.5L18.5 9',
    Trash2: 'M5 6.5H19M9.5 6.5V4H14.5V6.5M6.7 10L7.5 20H16.5L17.3 10M10.5 12.5V17M13.5 12.5V17',
    Pencil: 'M12 8L5 15L4.5 19.5L9 19L19 9C20 8 20 6.5 19 5.5C18 4.5 16.5 4.5 15.5 5.5L14.5 6.5',
    Loader2: 'M12 3.5A8.5 8.5 0 0 1 20.5 12M19.9 15.5A8.5 8.5 0 1 1 8.5 4.3',
    Search: 'M4.5 10.5A6 6 0 1 0 16.5 10.5A6 6 0 1 0 4.5 10.5M16.8 16.8L20 20',
    Calendar: 'M4.5 7.5H19.5V20H4.5ZM4.5 12H19.5M8.5 3V5M15.5 3V5',
    TrendingUp: 'M3.5 17L9 11.5L13 15.5L17.3 10.9M15.5 6.5H20.5V11.5',
    // The comp's «Eye», for the day the app imports the name: 'M4.5 10C8 5.8 16 5.8 19.5 10M4.5 14C8 18.2 16 18.2 19.5 14M9.5 12A2.5 2.5 0 1 0 14.5 12A2.5 2.5 0 1 0 9.5 12'
    Download: 'M12 3.5V11M7 10.5L12 15.5L17 10.5M5 20H19',
    // …every other name of the door, drawn by the rule below…
  },
};

export default set;
```

`contexts/ColorThemeContext.tsx` — the icons' store gains `cyberpunk: () => import('@/components/costumes/cyberpunk.icons'),`.

**The rule of the set.** The comp's card says: «La mano arriva subito su tutte le icone dell'app: un tratto pieno e tondo, da tubo. Il set al neon sostituisce quelle d'interfaccia: il tubo si interrompe dove girerebbe dietro, così ogni segno ha uno stacco (il gomito della spunta, la punta della freccia, gli angoli dell'occhio).» As a method:

- Every sign is lucide's skeleton at stroke 1.9, round caps and joins, with ONE or TWO gaps of 2 to 3 units where the tube would bend sharply or cross itself: the crossing of the plus loses one arm's middle (`M12 5V19M5 12H9M15 12H19`), the check breaks at its elbow (`M4.5 12.5L8 16M11 16.5L19.5 7`), a chevron at its tip.
- A gap never falls on a stroke's end and never splits a sign into more than three pieces; at 16px each piece is 3 units long at least.
- A closed shape that stands for a container (the calendar, the bin's body, the lens) stays closed: its gap, if it has one, is where the handle or the lid meets it.
- The spinner is a ring in two arcs with two gaps (`M12 3.5A8.5 8.5 0 0 1 20.5 12M19.9 15.5A8.5 8.5 0 1 1 8.5 4.3`); it turns as lucide's does (the door keeps the caller's `animate-spin`).

**The order of work.** (1) `npm run icons:sheet -- cyberpunk` with the eleven specimens of the set: the sheet's first state. (2) The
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
| U1 | `__tests__/costumeIconsCyberpunk.test.ts` (new) | every glyph's `d` holds only path commands and numbers, every coordinate within 0–24; no glyph holds a colour; the set's hand is § 3's; the names drawn plus the names left to lucide (a list in the test, each with its reason) are exactly the door's names minus the twelve route icons | draw a point at x = 25 |
| U2 | `__tests__/costumeParts.test.ts` (ESP-43's loop) | `unknownGlyphNames` is empty for `cyberpunk` | add a glyph named `Chek` |
| X1 | `e2e/theme.cyberpunk.spec.ts` (one test more) | in `cyberpunk` at 1440: a tile's action icon is an `svg.costume-icon` with its `data-icon`, the caller's box and `currentColor`; the same icon in a dialog and in a dropdown; in Default it has the `lucide` class; the set's chunk is requested in `cyberpunk` only | remove the loader's line |

## 7. Guided verification (WORKFLOW.md § 2)

A. `npx tsc --noEmit`, `npm run lint`, Vitest under the three zones, `npx knip`, `npm run build`; detached,
`npm run perf:build` and `npm run perf:budget -- --dist=.next-perf`: no route moves (the set is a lazy chunk; its
size, gz, goes in `doc/guide/velocita.md`). B. `npx playwright test e2e/theme e2e/settings`, headless. C. A throwaway
Playwright script on the fixtures, `cyberpunk` in both faces, at 1440 and 390: the Panoramica, Cashflow with a dialog
open, Impostazioni, the «Altro» drawer — screenshots for the owner beside the sheet. D. The sheet at 100 % and at
200 % zoom: no sign closes up at 16px, no stroke leaves its box. E. Default and one other costume: no icon changed.
F. **The owner**: approves the sheet (in chat, on the file the session opens for him), then, in production after the
PR to `main`, looks at Neon on his desktop and his phone. G. Throwaway scripts deleted; `.icons-sheet/` untracked.

## 8. Putting it into service

No rules, no index, no migration, no environment variable.

## 9. Documentation

- `doc/guide/temi.md` § La porta delle icone — «Neon: Al neon»: the rule in three lines, the names left to lucide and why; «Suites to run» gains `costumeIconsCyberpunk`.
- CLAUDE.md — «Latest» replaced.
- `doc/esperienza/README.md` § 6 — the row of 65 to `implemented`.

## 10. Declared out of scope

- The 122 category icons and the navigation's emblems.
- Any other costume's set; a change to the door.
- A second tone inside an interface icon.

## 11. The prompt that implements it

```
Ciao, in questa sessione vorrei implementare la spec doc/esperienza/ESP-65-temi-neon-icone.md

Contesto, prima di toccare qualsiasi file (le regole del repo cambiano il modo di lavorare):
- Leggi WORKFLOW.md (regole di sessione e di collaudo; l'ultima sezione dice come si
  applicano in questo repo)
- Leggi AGENTS.md (pattern, convenzioni, gotcha)
- CLAUDE.md (l'indice: che cos'è e dove sta ogni cosa, lo stato corrente) è già nel
  contesto: usalo per trovare la guida giusta
- Leggi la spec per intero e l'indice della serie doc/esperienza/README.md (decisioni, contratti
  condivisi, regole della serie)
- Leggi doc/guide/temi.md (§ La porta delle icone, § Il costume) e DESIGN.md → The Costume Rule;
  apri la tavola del comp (doc/esperienza/comp/11-neon-tavola.html: la scheda del set, i dodici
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

Tre cose PRIMA di disegnare. Uno: controlla nell'indice § 6 che ESP-43 e ESP-64 siano `implemented`
(la porta e il costume: se non lo sono, fermati e dimmelo). Due: lancia `npm run icons:sheet --
cyberpunk` con gli undici segni del § 4 e aprimi il foglio: è il punto di partenza, che approvo o
correggo prima che tu disegni gli altri. Tre: conta i nomi della porta quel giorno e dimmi quanti ne
disegni e quali lasci a lucide, ciascuno con la sua ragione.

Implementa la spec così com'è scritta, nell'ordine del § 4 («The order of work»): gli undici segni del
comp come sono, poi i nomi per famiglia — ogni famiglia disegnata, messa sul foglio e guardata a
16px prima della successiva — poi il foglio intero a me; i miei rilievi, i ridisegni, il foglio di
nuovo, finché lo approvo. SOLO dopo il mio sì congeli le liste dei test (U1, U2), aggiungi X1,
misuri (§ 7.A), fai gli screenshot del § 7.C, scrivi i documenti del § 9 e porti la riga 65 di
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
