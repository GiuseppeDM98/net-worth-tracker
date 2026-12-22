# ESP-57 — Temi: Gettone, its drawn icons — «A pixel»

> Series `doc/esperienza/` (index: [README.md](README.md)). Depends on ESP-43 (the icon door, the set's store,
> `npm run icons:sheet`) and ESP-56 (Gettone whole: its hand, its tokens). Written on 2026-12-05. Decisions **87**,
> **109** (every costume redraws all the interface icons; the owner approves them on a sheet with the lucide glyph
> beside each drawing) and **105** (the comp's card «A pixel», [comp/12-gettone-tavola.html](comp/12-gettone-tavola.html):
> twelve specimen signs and the set's rule).

## 1. The problem today (evidence on the code)

- **Gettone draws none of the interface icons.** Every icon in Gettone is lucide's glyph in the costume's
  hand (`--costume-icon-stroke: 2.2`, `square` caps, `miter` joins); the door's set for `retro-arcade` does not
  exist (`COSTUME_ICON_THEMES`, `contexts/ColorThemeContext.tsx`).
- **The comp fixes the set's rule and twelve signs, not the set.** Every sign is redrawn on a grid of twelve squares, with no curve: horizontal strokes as thick as a pixel, stacked. The other names are drawn in this
  session, by that rule.

## 2. Goal and acceptance criteria

1. `components/costumes/retro-arcade.icons.ts` draws every glyph of the door (the canonical names of `components/icons/` on the day) but
   the ones § 3 leaves to lucide; each glyph is one path of strokes (and, where it has solid dots, one of fills) on
   the 24-unit grid. Proof: U1, U2.
2. In Gettone, inside the dashboard and its dialogs, an interface icon is its drawing at the caller's size and colour;
   outside the scope, in Default and in every other costume it is what it was — lucide's, or that costume's own set. Proof: X1.
3. The sheet the owner approves with the page — every name, lucide's glyph beside the drawing, at 24 and at 16, on Gettone's
   card in both faces. Proof: § 4, the order of work (4).
4. The set's module is fetched only in Gettone; no route's first load grows. Proof: § 7.A.

## 3. Decisions

**Owner's.** 87, 109, 105. The sheet is approved by him, sign by sign: a sign he rejects is redrawn and the sheet
shown again.

**Adopted, reversible.**
- The set's hand is the comp's: stroke 2, `butt` caps, `miter` joins, `shape-rendering: crispEdges`.
- The comp's specimens are the set's first glyphs, as drawn (§ 4): `Plus`, `X`, `Check`, `ChevronDown`, `Trash2`, `Pencil`, `LoaderCircle`, `Search`, `Calendar`, `TrendingUp`, `Download` — eleven of its twelve. The twelfth, `Eye`, is not a name the app imports on 2026-12-06 (nor are `EyeOff`, `Lock`, `Unlock`): it is not on the sheet (the sheet lists the door's names) and cannot wait in the module — a glyph the door does not know turns U2 red, and a commented one is dead code. Its string, as the comp draws it, waits in `doc/guide/temi-icone.md` under this set (§ 9): the session that adds the name to the door meets U1 red in every set's test (the name neither drawn nor listed as lucide's) and takes it from there.
- Families are drawn together so they agree: the four chevrons and the four arrows are one sign turned; `ChevronsUpDown`, `ArrowUpDown`, `ArrowDownUp`, `ArrowRightLeft`, `ArrowLeftRight` are built from them; `Plus`/`Minus`/`X`, `Check`/`CircleCheck`/`Circle` share their body; `SquarePen` (the app's `Edit`) is the set's `Pencil` over a sheet's frame — a sign of its own, in the pen's family.
- A name is left to lucide only when the app never draws it inside the scope (the Toaster's) or draws it only in the navigation, where the costume's emblems stand (`LayoutDashboard`, `CalendarRange`, `Bot` on 2026-12-06): each is listed in the module's comment and in U1 with its reason, and the sheet shows it as «lucide, nella mano del costume». Every other name is drawn (decision 109).
- The glyphs are named as the door names them, by lucide's canonical name: `LoaderCircle` for the app's `Loader2`, `ChartColumn` for `BarChart3`, `House` for `Home`; an alias (`CheckIcon`, `XIcon`) draws its canonical glyph and needs no key of its own.
- A route's icon that is an interface icon elsewhere (`TrendingUp`, `Wallet`, `ArrowRightLeft`, `Trophy`, `Flame`, `PiggyBank`, `Settings` and the two charts) is drawn: the navigation draws the emblems, the rest of the app the set.
- Legibility wins over the rule at 16px: a sign that closes up at 16 loses a detail, not a pixel of its box: the twelve rows fill the 24 units, and a sign may reach the box's edge, as the comp's `Download` does.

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
  hand: { strokeWidth: 2, strokeLinecap: 'butt', strokeLinejoin: 'miter', shapeRendering: 'crispEdges' },
  /** The hourglass does not turn. */
  still: ['LoaderCircle'],
  glyphs: {
    Plus: 'M10 5H14M10 7H14M10 9H14M4 11H20M4 13H20M10 15H14M10 17H14M10 19H14',
    X: 'M4 5H8M16 5H20M4 7H10M14 7H20M6 9H18M8 11H16M8 13H16M6 15H18M4 17H10M14 17H20M4 19H8M16 19H20',
    Check: 'M18 5H22M16 7H22M14 9H20M2 11H6M12 11H18M2 13H8M10 13H16M4 15H14M6 17H12M8 19H10',
    ChevronDown: 'M2 7H6M18 7H22M2 9H8M16 9H22M4 11H10M14 11H20M6 13H18M8 15H16M10 17H14',
    Trash2: 'M8 3H16M2 5H22M4 9H20M4 11H6M8 11H10M14 11H16M18 11H20M4 13H6M8 13H10M14 13H16M18 13H20M4 15H6M8 15H10M14 15H16M18 15H20M4 17H6M8 17H10M14 17H16M18 17H20M4 19H20',
    Pencil: 'M16 3H20M14 5H22M12 7H20M10 9H18M8 11H16M6 13H14M4 15H12M2 17H4M6 17H10M2 19H8',
    LoaderCircle: 'M4 3H20M4 5H6M18 5H20M6 7H8M16 7H18M8 9H16M10 11H14M10 13H14M8 15H10M14 15H16M6 17H8M10 17H14M16 17H18M4 19H6M8 19H16M18 19H20M4 21H20',
    Search: 'M6 3H14M4 5H6M14 5H16M2 7H4M16 7H18M2 9H4M16 9H18M2 11H4M16 11H18M4 13H6M14 13H16M6 15H16M14 17H20M16 19H22M18 21H22',
    Calendar: 'M6 3H8M16 3H18M2 5H22M2 7H22M2 9H4M20 9H22M2 11H4M6 11H10M12 11H16M20 11H22M2 13H4M20 13H22M2 15H4M6 15H10M12 15H16M20 15H22M2 17H4M20 17H22M2 19H22',
    TrendingUp: 'M12 3H22M16 5H22M14 7H22M12 9H18M20 9H22M10 11H16M20 11H22M2 13H4M8 13H14M2 15H12M4 17H10M6 19H8',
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
- Butt caps and `crispEdges`: the hand of the set is `{ strokeWidth: 2, strokeLinecap: 'butt', strokeLinejoin: 'miter', shapeRendering: 'crispEdges' }` — the emblems' `crispEdges`, as a key of the hand (§ 5).
- One empty cell at least between two parts of a sign, at every size; the spinner is the hourglass of the specimen and does not turn — the door drops `animate-spin` for a name the set lists in `still` (§ 5).

**The order of work.** (0) The door's two keys (§ 5) with U3: the sheet needs the hand's `shape-rendering` to show the
set as the app draws it. (1) `npm run icons:sheet -- retro-arcade` with the eleven specimens of the set: the sheet's
first state. (2) The names by family, each family drawn, put on the sheet and looked at at 16px before the next. (3) The
tests' lists are frozen. (4) The whole sheet goes on the page of the verification, beside the pairs: the owner's «ok»
approves it; a sign the owner rejects is redrawn with its row in the lists, and the same page is brought up to date
(decision 109; amended on 2026-12-17, one «ok» a spec).

## 5. Constraints and traps

- **The labels of this series never enter the code** (index rule 2).
- **A glyph is data, not JSX, and has no colour**: it takes `currentColor` from its caller, as lucide's does.
- **A theme copies no existing product's icons**: the signs are drawn here, from the rule; no icon font, no library, no new dependency.
- **The sheet is never tracked** (`.icons-sheet/` is gitignored) and shows no figure: it holds icons only.
- **`icon-own-stroke`** keeps lucide's glyph (the door's rule, `components/icons/costumeIcon.tsx`): the 10px check of `MilestoneTile` does not change.
- **The door gains two keys** (the icon door's contract, amended by this session: the index § 7, C43): in `lib/constants/themeCostume.ts` `CostumeIconSet.hand` becomes `Pick<CostumeHand, 'strokeWidth' | 'strokeLinecap' | 'strokeLinejoin' | 'shapeRendering'>` and `CostumeIconSet` gains `still?: readonly string[]` — the names whose glyph does not take the caller's spin (here `LoaderCircle`); `useCostumeGlyph(name)` (`components/icons/glyphStore.ts`) returns `{ hand, glyph, still }`, `still` being `set.still?.includes(name) ?? false`; `costumeIcon` (`components/icons/costumeIcon.tsx`) drops from `className` every token that ends in `animate-spin` (`motion-safe:animate-spin` included) when `still` is true — the hand is spread on the `svg`, so `shapeRendering` needs no line of its own; `scripts/iconSheet.mts` writes `shape-rendering` when the hand has it. No other set names either key: its glyphs draw as before (U3).

## 6. Tests per level (each with the mutation that proves it)

| # | File | Asserts | Mutation that must turn it red |
| --- | --- | --- | --- |
| U1 | `__tests__/costumeIconsRetroArcade.test.ts` (new) | every glyph's `d` is a sequence of `M{x} {y}H{x2}` runs and nothing else, every x even within 0–24, every y odd within 1–23; no glyph holds a colour; the set's hand is § 3's and `still` is `['LoaderCircle']`; the names drawn plus the names left to lucide (a list in the test, each with its reason) are exactly the door's canonical names (the first arguments of `costumeIcon(` across `components/icons/`) | draw a run at y = 24 |
| U2 | `__tests__/costumeParts.test.ts` (unchanged code: its loop over `COSTUME_ICON_THEMES` takes the theme from the loader's line) | `unknownGlyphNames` is empty for `retro-arcade` | add a glyph named `Chek` |
| U3 | `__tests__/iconDoor.test.tsx` (extended) | a stub set whose `still` names the icon: with `className="h-4 w-4 animate-spin"` the drawn `svg` keeps `h-4 w-4` and holds no `animate-spin`, and `motion-safe:animate-spin` leaves too; the same icon out of the scope keeps the class (lucide's turns); a set without `still` keeps the class on its drawing; a stub hand with `shapeRendering: 'crispEdges'` puts `shape-rendering="crispEdges"` on the `svg` | ignore `still` in `costumeIcon` |
| X1 | `e2e/theme.retro-arcade.spec.ts` (one test more) | in `retro-arcade` at 1440: on Cashflow › Tracciamento the `Plus` of «Nuova Spesa» is an `svg.costume-icon` with `data-icon="Plus"`, the caller's 16px box and `currentColor`; in the dialog the button opens, the close button's glyph carries `data-icon="X"` and, with one of the form's Selects open, the chosen option's mark `data-icon="Check"` (a dialog and a portalled list: the scope reaches both); in Default the three carry the `lucide` class; the `Plus` is asserted at the set's hand (its computed `stroke-width`, and `shape-rendering` `crispEdges`), and the costume's own check of the hand in the same file (an icon's computed `stroke-width`, and its cap where that test reads one) is read from this session on from an icon the set does not draw — a category icon of a row —, which still wears the costume's hand; `e2e/theme.costume.spec.ts`'s header-icon test follows `COSTUME_ICON_THEMES` (lucide's glyph outside it, an `svg.costume-icon` with the same `data-icon` inside: re-pointed by the first set's session, a loop since); the set's chunk — found by `probeChunks` on a new entry of `CHUNK_SIGNATURES` (`e2e/chunkProbe.ts`: a `d` string of this set that no other source file holds, chosen on the day, held by `__tests__/chunkSignatures.test.ts`) — is matched in `retro-arcade` only | remove the loader's line |

## 7. Verification (WORKFLOW.md § 2)

A. `npx tsc --noEmit`, `npm run lint`, Vitest twice, under `TZ=Europe/Rome` and under `TZ=UTC`, `npx knip`, `npm run build`; as a long run
(WORKFLOW.md § 2), on the starting commit and at the end, `npm run perf:build`, `npm run perf:serve` and
`npm run perf:budget -- --dist=.next-perf --serve-url=http://localhost:3200`: no route grows by more than 0.3 KB gz (the
loader's line; the set itself is a lazy chunk, and its size, gz, goes in `doc/guide/velocita.md` § Il budget);
`npm run mobile:census -- --email=census@example.com` and `npm run mobile:budget` on the same build: green (the census
runs in the default theme). B. `npx playwright test e2e/theme e2e/settings`, headless. C. A throwaway Playwright script
on the fixtures, `retro-arcade` in both faces, at 1440 and 390: the Panoramica, Cashflow with a dialog open,
Impostazioni, the «Altro» drawer — screenshots for the owner beside the sheet. D. The sheet at 100 % and at 200 % zoom,
and at 75 % (its 16px row at 12px, the smallest size the app draws an interface icon at, `h-3 w-3`): no sign closes up
at 12px, no stroke leaves its box. E. Default and one other costume: no icon changed. F. **Before and after**
(obligation 5): the sheet, lucide's signs beside the new ones, and three pages in Gettone at 1440 and 390 × 844. The
«ok» to this page approves the sheet too: a choice of taste, the owner's. G. Throwaway scripts deleted; `.icons-sheet/`
untracked.

## 8. Putting it into service

No rules, no index, no migration, no environment variable.

## 9. Documentation

- `doc/guide/temi-icone.md` (the icons' guide since the split of `temi.md`, decision 114) — «Gettone: A pixel»: the rule in three lines, the names left to lucide and why; the door's two keys (`hand.shapeRendering`, `still`) where the guide describes a set; «Suites to run» gains `costumeIconsRetroArcade`. Under the set, the signs approved and waiting for their name: `Eye` — `M6 5H18M4 7H6M18 7H20M2 9H4M8 9H16M20 9H22M2 11H4M8 11H16M20 11H22M2 13H4M8 13H16M20 13H22M4 15H6M18 15H20M6 17H18`.
- `doc/guide/velocita.md` — § Il budget: the set's lazy chunk, gz, as measured in § 7.A.
- `doc/guide/e2e-playwright.md` — the signatures' list gains this set's entry.
- `Draft Release Temp.md` — prepended: one line for the user on the theme's own interface icons.
- CLAUDE.md — «Latest» replaced.
- `doc/esperienza/README.md` § 6 — the row of 57 to `merged`; § 7 — the icon door's row (C43) reads the two keys as
  written.

## 10. Declared out of scope

- The 121 category icons (`CATEGORY_ICON_NAMES`, counted by `__tests__/categoryIcons.test.ts`) and the navigation's emblems.
- Any other costume's set; any change to the door beyond the two keys of § 5.
- A second tone inside an interface icon.

## 11. How it is implemented

`/implementa doc/esperienza/ESP-57-temi-gettone-icone.md`

Model: **Fable 5.2**, effort **medium** — taste work: about a hundred signs drawn by one rule,
judged by eye at 16px and approved on a sheet.
Estimated size: L (1 new source file of about a hundred glyphs, 1 loader line, the door's two keys in 4 files, 1 new Vitest file and 1 extended,
1 E2E test and the chunk's signature, 5 documents).

Oltre ai passi del comando, questa spec chiede:

Leggi doc/guide/temi-icone.md (la porta delle icone), doc/guide/temi-costumi.md (questo costume),
doc/guide/e2e-playwright.md (le firme dei chunk) e DESIGN.md → The Costume Rule; apri la tavola del
comp (doc/esperienza/comp/12-gettone-tavola.html: la scheda del set, i dodici segni e la regola) e
`components/icons/index.ts` (i nomi della porta, quel giorno).

Tre cose PRIMA di disegnare. Uno: controlla che la spec che precede questa nell'ordine sia unita (il
suo file non è più in doc/esperienza/) e che la porta e il costume siano nel codice
(components/icons/, `npm run icons:sheet`, il modulo del costume in components/costumes/): se manca
qualcosa, fermati e dimmelo. Due: scrivi le due chiavi della porta (§ 5) con U3, poi lancia
`npm run icons:sheet -- retro-arcade` con gli undici segni del § 4 e guarda il foglio: è il punto di
partenza, e il comp è già approvato (decisione 105). Tre: conta i nomi della porta quel giorno e
dimmi quanti ne disegni e quali lasci a lucide, ciascuno con la sua ragione.

Implementa la spec così com'è scritta, nell'ordine del § 4 («The order of work»): gli undici segni
del comp come sono, poi i nomi per famiglia — ogni famiglia disegnata, messa sul foglio e guardata a
16px prima della successiva — poi congeli la lista del test U1, aggiungi X1 con la firma del chunk,
misuri (§ 7.A), fai gli screenshot del § 7.C, scrivi i documenti del § 9 e porti la riga 57 di
doc/esperienza/README.md § 6 a `merged`. OGNI test del § 6 va visto rosso con la sua mutazione prima
di tenerlo. Niente agenti per disegnare: i segni di una famiglia li disegna una mano sola, la tua.

Nessun modello si chiama in questa sessione.

Un segno che non si legge a 16px nemmeno togliendo un dettaglio non ti ferma: tieni la variante
migliore e metti l'altra accanto sulla pagina, come domanda di «chiedo».

Fermati e chiedimi se: la regola del set non si applica a una famiglia intera; un segno somiglia a
quello di un prodotto esistente; la porta ha un nome che non sai se è d'interfaccia o di rotta; una
rotta cresce di più di 0,3 KB gz nel primo caricamento; un'icona cambia in un altro tema.
