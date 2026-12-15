# ESP-67 — Temi: Déco, its drawn icons — «Déco»

> Series `doc/esperienza/` (index: [README.md](README.md)). Depends on ESP-43 (the icon door, the set's store,
> `npm run icons:sheet`) and ESP-66 (Déco whole: its hand, its tokens). Written on 2026-12-05. Decisions **87**,
> **109** (every costume redraws all the interface icons; the owner approves them on a sheet with the lucide glyph
> beside each drawing) and **99** (the comp's card «Déco», [comp/06-deco-tavola.html](comp/06-deco-tavola.html):
> twelve specimen signs and the set's rule).

## 1. The problem today (evidence on the code)

- **Déco draws none of the interface icons.** Every icon in Déco is lucide's glyph in the costume's
  hand (`--costume-icon-stroke: 1.3`, `butt` caps, `miter` joins); the door's set for `deco` does not
  exist (`COSTUME_ICON_THEMES`, `contexts/ColorThemeContext.tsx`).
- **The comp fixes the set's rule and twelve signs, not the set.** A sign-painter's line: thin, square-cut, with one straight stroke of most signs doubled — «elimina» is a stepped vase, the spinner a sunburst, the rising trend a flight of steps. The other names are drawn in this
  session, by that rule.

## 2. Goal and acceptance criteria

1. `components/costumes/deco.icons.ts` draws every glyph of the door (the canonical names of `components/icons/` on the day) but
   the ones § 3 leaves to lucide; each glyph is one path of strokes (and, where it has solid dots, one of fills) on
   the 24-unit grid. Proof: U1, U2.
2. In Déco, inside the dashboard and its dialogs, an interface icon is its drawing at the caller's size and colour;
   outside the scope, in Default and in every other costume it is what it was — lucide's, or that costume's own set. Proof: X1.
3. The owner has approved the sheet — every name, lucide's glyph beside the drawing, at 24 and at 16, on Déco's
   card in both faces. Proof: § 4, the order of work (3).
4. The set's module is fetched only in Déco; no route's first load grows. Proof: § 7.A.

## 3. Decisions

**Owner's.** 87, 109, 99. The sheet is approved by him, sign by sign: a sign he rejects is redrawn and the sheet
shown again.

**Adopted, reversible.**
- The set's hand is the comp's: stroke 1.4, `butt` caps, `miter` joins.
- The comp's specimens are the set's first glyphs, as drawn (§ 4): `Plus`, `X`, `Check`, `ChevronDown`, `Trash2`, `Pencil`, `LoaderCircle`, `Search`, `Calendar`, `TrendingUp`, `Download` — eleven of its twelve. The twelfth, `Eye`, is not a name the app imports on 2026-12-06 (nor are `EyeOff`, `Lock`, `Unlock`): it is not on the sheet (the sheet lists the door's names) and cannot wait in the module — a glyph the door does not know turns U2 red, and a commented one is dead code. Its string, as the comp draws it, waits in `doc/guide/temi-icone.md` under this set (§ 9): the session that adds the name to the door meets U1 red in every set's test (the name neither drawn nor listed as lucide's) and takes it from there.
- Families are drawn together so they agree: the four chevrons and the four arrows are one sign turned; `ChevronsUpDown`, `ArrowUpDown`, `ArrowDownUp`, `ArrowRightLeft`, `ArrowLeftRight` are built from them; `Plus`/`Minus`/`X`, `Check`/`CircleCheck`/`Circle` share their body; `SquarePen` (the app's `Edit`) is the set's `Pencil` over a sheet's frame — a sign of its own, in the pen's family.
- A name is left to lucide only when the app never draws it inside the scope (the Toaster's) or draws it only in the navigation, where the costume's emblems stand (`LayoutDashboard`, `CalendarRange`, `Bot` on 2026-12-06): each is listed in the module's comment and in U1 with its reason, and the sheet shows it as «lucide, nella mano del costume». Every other name is drawn (decision 109).
- The glyphs are named as the door names them, by lucide's canonical name: `LoaderCircle` for the app's `Loader2`, `ChartColumn` for `BarChart3`, `House` for `Home`; an alias (`CheckIcon`, `XIcon`) draws its canonical glyph and needs no key of its own.
- A route's icon that is an interface icon elsewhere (`TrendingUp`, `Wallet`, `ArrowRightLeft`, `Trophy`, `Flame`, `PiggyBank`, `Settings` and the two charts) is drawn: the navigation draws the emblems, the rest of the app the set.
- Legibility wins over the rule at 16px: a sign that closes up at 16 loses a detail, not a pixel of its box (2 units of margin on every side).

**Overturned.** Nothing.

## 4. Solution

`components/costumes/deco.icons.ts` (new):

```ts
import type { CostumeIconSet } from '@/lib/constants/themeCostume';

/**
 * Déco's drawn interface icons — «Déco» (DESIGN.md → The Costume Rule). One path of strokes per sign on
 * lucide's 24-unit grid; a name that is not here is lucide's glyph in the costume's hand.
 */
const set: CostumeIconSet = {
  hand: { strokeWidth: 1.4, strokeLinecap: 'butt', strokeLinejoin: 'miter' },
  glyphs: {
    Plus: 'M10.8 4V20M13.2 4V20M4 12H20',
    X: 'M5.2 6.8L17.2 18.8M6.8 5.2L18.8 17.2M18 6L6 18',
    Check: 'M4 12L9.5 17.5L20 7M7.8 15.8L18.3 5.3',
    ChevronDown: 'M5 8L12 15L19 8M9 8L12 11L15 8',
    Trash2: 'M4 6H20M9 6V3.5H15V6M6 6V10H7.5V15H9V20.5H15V15H16.5V10H18V6M12 10V17',
    Pencil: 'M4 20L5.5 14.5L16 4L20 8L9.5 18.5ZM13.5 6.5L17.5 10.5M8.3 15.7L15 9',
    LoaderCircle: 'M12 3V7M18.4 5.6L15.5 8.5M21 12H17M18.4 18.4L15.5 15.5M12 21V17',
    Search: 'M4 10.5A6.5 6.5 0 1 0 17 10.5A6.5 6.5 0 1 0 4 10.5M15 16.4L19.6 21M16.4 15L21 19.6',
    Calendar: 'M4 6H20V20H4ZM4 10H20M4 12.4H20M8 3V6M16 3V6',
    TrendingUp: 'M3 19H8V14H13V9H18V2M14.5 5.5L18 2L21.5 5.5',
    Download: 'M10.8 3V13.5M13.2 3V13.5M6.5 10L12 15.5L17.5 10M3 17H6V20.5H18V17H21',
    // …every other name of the door, drawn by the rule below…
  },
};

export default set;
```

`contexts/ColorThemeContext.tsx` — the icons' store gains `deco: () => import('@/components/costumes/deco.icons'),`.

**The rule of the set.** The comp's card says: «La mano arriva subito su tutte le icone dell'app: un filo sottile, spigoli vivi, punte tagliate dritte. Il set Déco sostituisce quelle d'interfaccia: un tratto dritto di ogni segno è a doppio filo (da vicino due linee, da piccolo un pieno accanto a un sottile, come nei caratteri delle insegne), il cestino è un vaso a gradoni, l'attesa una raggiera.» As a method:

- Every sign is lucide's skeleton at stroke 1.4 with butt caps and mitre joins: an arc that lucide rounds at a corner becomes the corner.
- One straight stroke of most signs is doubled: two parallel lines 2.4 units apart on a horizontal or vertical stroke (the specimens' plus, `M10.8 4V20M13.2 4V20M4 12H20`, the calendar, the download), 2 to 2.4 measured square on a diagonal (the cross, the check, the lens's handle); a chevron is doubled whole by a smaller chevron inside it (the specimen `M5 8L12 15L19 8M9 8L12 11L15 8`); a sign whose object changes (below) doubles none. At 24px they read as two lines, at 16px as a thick stroke beside a thin one. Never more than one doubled stroke a sign, and never a curve. Where this rule and a specimen of the comp disagree, the specimen stands as drawn (decision 99: the comp is approved whole), and the signs drawn after it follow it.
- A sign made of curves alone (the eye, the search lens) doubles its one straight part — the lens's handle — or none.
- Three signs change their object: «elimina» is a stepped vase, the spinner a sunburst of five rays over half a turn, the rising trend a flight of steps with the arrow on top — the comp's drawing, kept though the page emblem of Rendimenti is a staircase too: an emblem lives in the navigation and beside a page's name, the sign in a row; it turns as lucide's does (the door keeps the caller's `animate-spin`).

**The order of work.** (1) `npm run icons:sheet -- deco` with the eleven specimens of the set: the sheet's first state. (2) The
names by family, each family drawn, put on the sheet and looked at at 16px before the next. (3) The whole sheet to the
owner; his remarks; the redraws; the sheet again, until he approves it. (4) Only then the tests' lists are frozen.

## 5. Constraints and traps

- **The labels of this series never enter the code** (index rule 2).
- **A glyph is data, not JSX, and has no colour**: it takes `currentColor` from its caller, as lucide's does.
- **A theme copies no existing product's icons**: the signs are drawn here, from the rule; no icon font, no library, no new dependency.
- **The sheet is never tracked** (`.icons-sheet/` is gitignored) and shows no figure: it holds icons only.
- **`icon-own-stroke`** keeps lucide's glyph (the door's rule, `components/icons/costumeIcon.tsx`): the 10px check of `MilestoneTile` does not change.

## 6. Tests per level (each with the mutation that proves it)

| # | File | Asserts | Mutation that must turn it red |
| --- | --- | --- | --- |
| U1 | `__tests__/costumeIconsDeco.test.ts` (new) | every glyph's `d` holds only absolute commands (`M L H V C S Q T A Z`, upper case, as the comp's specimens) and numbers, every point — an end point or a control point: an arc's radii and flags are not points — within 2–22, § 3's margin; no glyph holds a colour; the set's hand is § 3's; the names drawn plus the names left to lucide (a list in the test, each with its reason) are exactly the door's canonical names (the first arguments of `costumeIcon(` across `components/icons/`) | draw a point at x = 1 |
| U2 | `__tests__/costumeParts.test.ts` (unchanged code: its loop over `COSTUME_ICON_THEMES` takes the theme from the loader's line) | `unknownGlyphNames` is empty for `deco` | add a glyph named `Chek` |
| X1 | `e2e/theme.deco.spec.ts` (one test more) | in `deco` at 1440: on Cashflow › Tracciamento the `Plus` of «Nuova Spesa» is an `svg.costume-icon` with `data-icon="Plus"`, the caller's 16px box and `currentColor`; in the dialog the button opens, the close button's glyph carries `data-icon="X"` and, with one of the form's Selects open, the chosen option's mark `data-icon="Check"` (a dialog and a portalled list: the scope reaches both); in Default the three carry the `lucide` class; the `Plus` is asserted at the set's hand (its computed `stroke-width`), and the costume's own check of the hand in the same file (an icon's computed `stroke-width`, and its cap where that test reads one) is read from this session on from an icon the set does not draw — a category icon of a row —, which still wears the costume's hand; `e2e/theme.costume.spec.ts`'s header-icon test follows `COSTUME_ICON_THEMES` (lucide's glyph outside it, an `svg.costume-icon` with the same `data-icon` inside: re-pointed by the first set's session, a loop since); the set's chunk — found by `probeChunks` on a new entry of `CHUNK_SIGNATURES` (`e2e/chunkProbe.ts`: a `d` string of this set that no other source file holds, chosen on the day, held by `__tests__/chunkSignatures.test.ts`) — is matched in `deco` only | remove the loader's line |

## 7. Guided verification (WORKFLOW.md § 2)

A. `npx tsc --noEmit`, `npm run lint`, Vitest under the three zones, `npx knip`, `npm run build`; detached, on the
starting commit and at the end, `npm run perf:build`, `npm run perf:serve` and `npm run perf:budget --
--dist=.next-perf --serve-url=http://localhost:3200`: no route grows by more than 0.3 KB gz (the loader's line;
the set itself is a lazy chunk, and its size, gz, goes in `doc/guide/velocita.md` § Il budget); `npm run mobile:census -- --email=census@example.com` and `npm run mobile:budget` on the same build: green (the census runs in the default theme). B. `npx playwright test e2e/theme e2e/settings`, headless. C. A throwaway
Playwright script on the fixtures, `deco` in both faces, at 1440 and 390: the Panoramica, Cashflow with a dialog
open, Impostazioni, the «Altro» drawer — screenshots for the owner beside the sheet. D. The sheet at 100 % and at
200 % zoom, and at 75 % (its 16px row at 12px, the smallest size the app draws an interface icon at, `h-3 w-3`):
no sign closes up at 12px, no stroke leaves its box; and, in § 7.C's screenshots, the icons the app draws at 12–14px (`h-3 w-3`, `size-3`, `h-3.5 w-3.5`): a doubled stroke may read there as one thick line, which the rule accepts; a sign that becomes a blot at 12px loses a detail, as one at 16px does, and the session shows it to the owner beside the sheet. E. Default and one other costume: no icon changed.
F. **The owner**, in production after the PR to `main` — the sheet he approved in chat, at step 3 of the
order of work —, looks at Déco on his desktop and his phone. G. Throwaway scripts deleted; `.icons-sheet/` untracked.

## 8. Putting it into service

No rules, no index, no migration, no environment variable.

## 9. Documentation

- `doc/guide/temi-icone.md` (the icons' guide since the split of `temi.md`, decision 114) — «Déco: Déco»: the rule in three lines, the names left to lucide and why; «Suites to run» gains `costumeIconsDeco`. Under the set, the signs approved and waiting for their name: `Eye` — `M2 12C6 5.5 18 5.5 22 12C18 18.5 6 18.5 2 12ZM9.2 12A2.8 2.8 0 1 0 14.8 12A2.8 2.8 0 1 0 9.2 12`.
- `doc/guide/velocita.md` — § Il budget: the set's lazy chunk, gz, as measured in § 7.A.
- `doc/guide/e2e-playwright.md` — the signatures' list gains this set's entry.
- `Draft Release Temp.md` — prepended: one line for the user on the theme's own interface icons.
- CLAUDE.md — «Latest» replaced.
- `doc/esperienza/README.md` § 6 — the row of 67 to `implemented`.

## 10. Declared out of scope

- The 121 category icons (`CATEGORY_ICON_NAMES`, counted by `__tests__/categoryIcons.test.ts`) and the navigation's emblems.
- Any other costume's set; a change to the door.
- A second tone inside an interface icon.

## 11. The prompt that implements it

```
Ciao, in questa sessione vorrei implementare la spec doc/esperienza/ESP-67-temi-deco-icone.md

Contesto, prima di toccare qualsiasi file (le regole del repo cambiano il modo di lavorare):
- Leggi WORKFLOW.md (regole di sessione e di collaudo; l'ultima sezione dice come si
  applicano in questo repo)
- Leggi AGENTS.md (pattern, convenzioni, gotcha)
- CLAUDE.md (l'indice: che cos'è e dove sta ogni cosa, lo stato corrente) è già nel
  contesto: usalo per trovare la guida giusta
- Leggi la spec per intero e l'indice della serie doc/esperienza/README.md (decisioni, contratti
  condivisi, regole della serie)
- Leggi doc/guide/temi-icone.md (la porta delle icone), doc/guide/temi-costumi.md (questo costume),
  doc/guide/e2e-playwright.md (le firme dei chunk) e DESIGN.md → The Costume Rule;
  apri la tavola del comp (doc/esperienza/comp/06-deco-tavola.html: la scheda del set, i dodici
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

Tre cose PRIMA di disegnare. Uno: controlla che la spec che precede questa nell'ordine sia
implementata e ritirata (la sua riga non è più nell'indice § 6 e il ritiro è nel git log di develop) e che la
porta e il costume siano nel codice (components/icons/, `npm run icons:sheet`, il modulo del costume in
components/costumes/): se manca qualcosa, fermati e dimmelo. Due: lancia `npm run icons:sheet --
deco` con gli undici segni del § 4 e aprimi il foglio: è il punto di partenza, che approvo o correggo
prima che tu disegni gli altri. Tre: conta i nomi della porta quel giorno e dimmi quanti ne disegni
e quali lasci a lucide, ciascuno con la sua ragione.

Implementa la spec così com'è scritta, nell'ordine del § 4 («The order of work»): gli undici segni del
comp come sono, poi i nomi per famiglia — ogni famiglia disegnata, messa sul foglio e guardata a
16px prima della successiva — poi il foglio intero a me; i miei rilievi, i ridisegni, il foglio di
nuovo, finché lo approvo. SOLO dopo il mio sì congeli la lista del test U1, aggiungi X1 con la firma del chunk,
misuri (§ 7.A), fai gli screenshot del § 7.C, scrivi i documenti del § 9 e porti la riga 67 di
doc/esperienza/README.md § 6 a `implemented`. OGNI test del § 6 va visto rosso con la sua mutazione
prima di tenerlo. Niente agenti per disegnare: i segni di una famiglia li disegna una mano sola, la
tua.

Nessun modello si chiama in questa sessione.

Fermati e chiedimi se: un segno non si legge a 16px nemmeno togliendo un dettaglio (mostrami due
varianti sul foglio); la regola del set non si applica a una famiglia intera; un segno somiglia a
quello di un prodotto esistente; la porta ha un nome che non sai se è d'interfaccia o di rotta; una
rotta cresce di più di 0,3 KB gz nel primo caricamento; un'icona cambia in un altro tema.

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

Model: **Fable 5.2**, effort **medium** — taste work: about a hundred signs drawn by one rule,
judged by eye at 16px and approved on a sheet.
Estimated size: L (1 new source file of about a hundred glyphs, 1 loader line, 1 new Vitest file,
1 E2E test and the chunk's signature, 5 documents).
