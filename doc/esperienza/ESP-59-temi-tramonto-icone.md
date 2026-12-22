# ESP-59 — Temi: Tramonto, its drawn icons — «Al tramonto»

> Series `doc/esperienza/` (index: [README.md](README.md)). Depends on ESP-43 (the icon door, the set's store,
> `npm run icons:sheet`) and ESP-58 (Tramonto whole: its hand, its tokens). Written on 2026-12-05. Decisions **87**,
> **109** (every costume redraws all the interface icons; the owner approves them on a sheet with the lucide glyph
> beside each drawing) and **101** (the comp's card «Al tramonto», [comp/08-tramonto-tavola.html](comp/08-tramonto-tavola.html):
> twelve specimen signs and the set's rule).

## 1. The problem today (evidence on the code)

- **Tramonto draws none of the interface icons.** Every icon in Tramonto is lucide's glyph in the costume's
  hand (`--costume-icon-stroke: 1.75`, `round` caps, `round` joins); the door's set for `solar-dusk` does not
  exist (`COSTUME_ICON_THEMES`, `contexts/ColorThemeContext.tsx`).
- **The comp fixes the set's rule and twelve signs, not the set.** All curves and no corner: the check and the arrows' tips are arcs, the spinner is a sun lighting its rays, the tray of the download is the horizon. The other names are drawn in this
  session, by that rule.

## 2. Goal and acceptance criteria

1. `components/costumes/solar-dusk.icons.ts` draws every glyph of the door (the canonical names of `components/icons/` on the day) but
   the ones § 3 leaves to lucide; each glyph is one path of strokes (and, where it has solid dots, one of fills) on
   the 24-unit grid. Proof: U1, U2.
2. In Tramonto, inside the dashboard and its dialogs, an interface icon is its drawing at the caller's size and colour;
   outside the scope, in Default and in every other costume it is what it was — lucide's, or that costume's own set. Proof: X1.
3. The sheet the owner approves with the page — every name, lucide's glyph beside the drawing, at 24 and at 16, on Tramonto's
   card in both faces. Proof: § 4, the order of work (4).
4. The set's module is fetched only in Tramonto; no route's first load grows. Proof: § 7.A.

## 3. Decisions

**Owner's.** 87, 109, 101. The sheet is approved by him, sign by sign: a sign he rejects is redrawn and the sheet
shown again.

**Adopted, reversible.**
- The set's hand is the comp's: stroke 1.8, `round` caps, `round` joins.
- The comp's specimens are the set's first glyphs, as drawn (§ 4): `Plus`, `X`, `Check`, `ChevronDown`, `Trash2`, `Pencil`, `LoaderCircle`, `Search`, `Calendar`, `TrendingUp`, `Download` — eleven of its twelve. The twelfth, `Eye`, is not a name the app imports on 2026-12-06 (nor are `EyeOff`, `Lock`, `Unlock`): it is not on the sheet (the sheet lists the door's names) and cannot wait in the module — a glyph the door does not know turns U2 red, and a commented one is dead code. Its string, as the comp draws it, waits in `doc/guide/temi-icone.md` under this set (§ 9): the session that adds the name to the door meets U1 red in every set's test (the name neither drawn nor listed as lucide's) and takes it from there.
- Families are drawn together so they agree: the four chevrons and the four arrows are one sign turned; `ChevronsUpDown`, `ArrowUpDown`, `ArrowDownUp`, `ArrowRightLeft`, `ArrowLeftRight` are built from them; `Plus`/`Minus`/`X`, `Check`/`CircleCheck`/`Circle` share their body; `SquarePen` (the app's `Edit`) is the set's `Pencil` over a sheet's frame — a sign of its own, in the pen's family.
- A name is left to lucide only when the app never draws it inside the scope (the Toaster's) or draws it only in the navigation, where the costume's emblems stand (`LayoutDashboard`, `CalendarRange`, `Bot` on 2026-12-06): each is listed in the module's comment and in U1 with its reason, and the sheet shows it as «lucide, nella mano del costume». Every other name is drawn (decision 109).
- The glyphs are named as the door names them, by lucide's canonical name: `LoaderCircle` for the app's `Loader2`, `ChartColumn` for `BarChart3`, `House` for `Home`; an alias (`CheckIcon`, `XIcon`) draws its canonical glyph and needs no key of its own.
- A route's icon that is an interface icon elsewhere (`TrendingUp`, `Wallet`, `ArrowRightLeft`, `Trophy`, `Flame`, `PiggyBank`, `Settings` and the two charts) is drawn: the navigation draws the emblems, the rest of the app the set.
- Legibility wins over the rule at 16px: a sign that closes up at 16 loses a detail, not a pixel of its box (2 units of margin on every side).

**Overturned.** Nothing.

## 4. Solution

`components/costumes/solar-dusk.icons.ts` (new):

```ts
import type { CostumeIconSet } from '@/lib/constants/themeCostume';

/**
 * Tramonto's drawn interface icons — «Al tramonto» (DESIGN.md → The Costume Rule). One path of strokes per sign on
 * lucide's 24-unit grid; a name that is not here is lucide's glyph in the costume's hand.
 */
const set: CostumeIconSet = {
  hand: { strokeWidth: 1.8, strokeLinecap: 'round', strokeLinejoin: 'round' },
  glyphs: {
    Plus: 'M12 5V19M5 12H19',
    X: 'M6.5 6.5L17.5 17.5M17.5 6.5L6.5 17.5',
    Check: 'M4.5 12.5C6.5 13.5 8 15.5 9.5 17.5C12 12 15.5 8.5 19.5 6.5',
    ChevronDown: 'M5.5 9.5C8 11 10.5 13 12 15C13.5 13 16 11 18.5 9.5',
    Trash2: 'M5 7H19M9.5 7C9.5 3.5 14.5 3.5 14.5 7M6.5 7L7.5 18C7.7 19.5 8.5 20.5 10 20.5H14C15.5 20.5 16.3 19.5 16.5 18L17.5 7M10.5 11V16.5M13.5 11V16.5',
    Pencil: 'M4.5 19.5L5.5 15L15.5 5C16.5 4 18 4 19 5C20 6 20 7.5 19 8.5L9 18.5ZM13.5 7L17 10.5',
    LoaderCircle: 'M12 8A4 4 0 1 0 12 16A4 4 0 1 0 12 8M12 2.5V4.5M19 5L17.5 6.5M21.5 12H19.5M19 19L17.5 17.5M12 21.5V19.5',
    Search: 'M4.5 10.5A6 6 0 1 0 16.5 10.5A6 6 0 1 0 4.5 10.5M15 15L20 20',
    Calendar: 'M6 6H18A2 2 0 0 1 20 8V18A2 2 0 0 1 18 20H6A2 2 0 0 1 4 18V8A2 2 0 0 1 6 6ZM4 11H20M8.5 3.5V7.5M15.5 3.5V7.5',
    TrendingUp: 'M3 18C8 17 13 13 17 6.5M12.5 6H17.5V11',
    Download: 'M12 3.5V14.5M7 10C9 11 11 12.5 12 15C13 12.5 15 11 17 10M4 19.5H20',
    // …every other name of the door, drawn by the rule below…
  },
};

export default set;
```

`contexts/ColorThemeContext.tsx` — the icons' store gains `'solar-dusk': () => import('@/components/costumes/solar-dusk.icons'),`.

**The rule of the set.** The comp's card says: «La mano arriva subito su tutte le icone dell'app: un tratto medio e tondo. Il set al tramonto sostituisce quelle d'interfaccia: tutto curve e niente spigoli; la spunta e le punte delle frecce sono archi, l'attesa è un sole che accende i raggi, il vassoio dello scarico è l'orizzonte.» As a method:

- Every sign is lucide's skeleton at stroke 1.8, round caps and joins, with no corner left: where two strokes meet at an angle the meeting becomes a curve (the specimens' check, `M4.5 12.5C6.5 13.5 8 15.5 9.5 17.5C12 12 15.5 8.5 19.5 6.5`).
- The tip of an arrow or a chevron is two arcs that meet (`M5.5 9.5C8 11 10.5 13 12 15C13.5 13 16 11 18.5 9.5`), never two straight strokes; a stroke stays straight only where it is an axis — the plus, the cross, a stem.
- A box takes a radius of 2 units (the calendar); a line under a sign is the horizon, one straight stroke as wide as the sign (the download's `M4 19.5H20`).
- The spinner is a sun — a circle of radius 4 with five rays, 45° apart, over half the turn (from the top to the bottom, on the right side); it turns as lucide's does (the door keeps the caller's `animate-spin`).

**The order of work.** (1) `npm run icons:sheet -- solar-dusk` with the eleven specimens of the set: the sheet's first
state. (2) The names by family, each family drawn, put on the sheet and looked at at 16px before the next. (3) The
tests' lists are frozen. (4) The whole sheet goes on the page of the verification, beside the pairs: the owner's «ok»
approves it; a sign the owner rejects is redrawn with its row in the lists, and the same page is brought up to date
(decision 109; amended on 2026-12-17, one «ok» a spec).

## 5. Constraints and traps

- **The labels of this series never enter the code** (index rule 2).
- **A glyph is data, not JSX, and has no colour**: it takes `currentColor` from its caller, as lucide's does.
- **A theme copies no existing product's icons**: the signs are drawn here, from the rule; no icon font, no library, no new dependency.
- **The sheet is never tracked** (`.icons-sheet/` is gitignored) and shows no figure: it holds icons only.
- **`icon-own-stroke`** keeps lucide's glyph (the door's rule, `components/icons/costumeIcon.tsx`): the 10px check of `MilestoneTile` does not change.

## 6. Tests per level (each with the mutation that proves it)

| # | File | Asserts | Mutation that must turn it red |
| --- | --- | --- | --- |
| U1 | `__tests__/costumeIconsSolarDusk.test.ts` (new) | every glyph's `d` holds only absolute commands (`M L H V C S Q T A Z`, upper case, as the comp's specimens) and numbers, every point — an end point or a control point: an arc's radii and flags are not points — within 2–22, § 3's margin; no glyph holds a colour; the set's hand is § 3's; the names drawn plus the names left to lucide (a list in the test, each with its reason) are exactly the door's canonical names (the first arguments of `costumeIcon(` across `components/icons/`) | draw a point at x = 1 |
| U2 | `__tests__/costumeParts.test.ts` (unchanged code: its loop over `COSTUME_ICON_THEMES` takes the theme from the loader's line) | `unknownGlyphNames` is empty for `solar-dusk` | add a glyph named `Chek` |
| X1 | `e2e/theme.solar-dusk.spec.ts` (one test more) | in `solar-dusk` at 1440: on Cashflow › Tracciamento the `Plus` of «Nuova Spesa» is an `svg.costume-icon` with `data-icon="Plus"`, the caller's 16px box and `currentColor`; in the dialog the button opens, the close button's glyph carries `data-icon="X"` and, with one of the form's Selects open, the chosen option's mark `data-icon="Check"` (a dialog and a portalled list: the scope reaches both); in Default the three carry the `lucide` class; the `Plus` is asserted at the set's hand (its computed `stroke-width`), and the costume's own check of the hand in the same file (an icon's computed `stroke-width`, and its cap where that test reads one) is read from this session on from an icon the set does not draw — a category icon of a row —, which still wears the costume's hand; `e2e/theme.costume.spec.ts`'s header-icon test follows `COSTUME_ICON_THEMES` (lucide's glyph outside it, an `svg.costume-icon` with the same `data-icon` inside: re-pointed by the first set's session, a loop since); the set's chunk — found by `probeChunks` on a new entry of `CHUNK_SIGNATURES` (`e2e/chunkProbe.ts`: a `d` string of this set that no other source file holds, chosen on the day, held by `__tests__/chunkSignatures.test.ts`) — is matched in `solar-dusk` only | remove the loader's line |

## 7. Verification (WORKFLOW.md § 2)

A. `npx tsc --noEmit`, `npm run lint`, Vitest twice, under `TZ=Europe/Rome` and under `TZ=UTC`, `npx knip`, `npm run build`; as a long run
(WORKFLOW.md § 2), on the starting commit and at the end, `npm run perf:build`, `npm run perf:serve` and
`npm run perf:budget -- --dist=.next-perf --serve-url=http://localhost:3200`: no route grows by more than 0.3 KB gz (the
loader's line; the set itself is a lazy chunk, and its size, gz, goes in `doc/guide/velocita.md` § Il budget);
`npm run mobile:census -- --email=census@example.com` and `npm run mobile:budget` on the same build: green (the census
runs in the default theme). B. `npx playwright test e2e/theme e2e/settings`, headless. C. A throwaway Playwright script
on the fixtures, `solar-dusk` in both faces, at 1440 and 390: the Panoramica, Cashflow with a dialog open, Impostazioni,
the «Altro» drawer — screenshots for the owner beside the sheet. D. The sheet at 100 % and at 200 % zoom, and at 75 %
(its 16px row at 12px, the smallest size the app draws an interface icon at, `h-3 w-3`): no sign closes up at 12px, no
stroke leaves its box. E. Default and one other costume: no icon changed. F. **Before and after** (obligation 5): the
sheet, lucide's signs beside the new ones, and three pages in Tramonto at 1440 and 390 × 844. The «ok» to this page
approves the sheet too: a choice of taste, the owner's. G. Throwaway scripts deleted; `.icons-sheet/` untracked.

## 8. Putting it into service

No rules, no index, no migration, no environment variable.

## 9. Documentation

- `doc/guide/temi-icone.md` (the icons' guide since the split of `temi.md`, decision 114) — «Tramonto: Al tramonto»: the rule in three lines, the names left to lucide and why; «Suites to run» gains `costumeIconsSolarDusk`. Under the set, the signs approved and waiting for their name: `Eye` — `M2.5 12C6 6.5 18 6.5 21.5 12C18 17.5 6 17.5 2.5 12ZM9.5 12A2.5 2.5 0 1 0 14.5 12A2.5 2.5 0 1 0 9.5 12`.
- `doc/guide/velocita.md` — § Il budget: the set's lazy chunk, gz, as measured in § 7.A.
- `doc/guide/e2e-playwright.md` — the signatures' list gains this set's entry.
- `Draft Release Temp.md` — prepended: one line for the user on the theme's own interface icons.
- CLAUDE.md — «Latest» replaced.
- `doc/esperienza/README.md` § 6 — the row of 59 to `merged`.

## 10. Declared out of scope

- The 121 category icons (`CATEGORY_ICON_NAMES`, counted by `__tests__/categoryIcons.test.ts`) and the navigation's emblems.
- Any other costume's set; a change to the door.
- A second tone inside an interface icon.

## 11. How it is implemented

`/implementa doc/esperienza/ESP-59-temi-tramonto-icone.md`

Model: **Fable 5.2**, effort **medium** — taste work: about a hundred signs drawn by one rule,
judged by eye at 16px and approved on a sheet.
Estimated size: L (1 new source file of about a hundred glyphs, 1 loader line, 1 new Vitest file,
1 E2E test and the chunk's signature, 5 documents).

Oltre ai passi del comando, questa spec chiede:

Leggi doc/guide/temi-icone.md (la porta delle icone), doc/guide/temi-costumi.md (questo costume),
doc/guide/e2e-playwright.md (le firme dei chunk) e DESIGN.md → The Costume Rule; apri la tavola del
comp (doc/esperienza/comp/08-tramonto-tavola.html: la scheda del set, i dodici segni e la regola) e
`components/icons/index.ts` (i nomi della porta, quel giorno).

Tre cose PRIMA di disegnare. Uno: controlla che la spec che precede questa nell'ordine sia unita (il
suo file non è più in doc/esperienza/) e che la porta e il costume siano nel codice
(components/icons/, `npm run icons:sheet`, il modulo del costume in components/costumes/): se manca
qualcosa, fermati e dimmelo. Due: lancia `npm run icons:sheet -- solar-dusk` con gli undici segni
del § 4 e guarda il foglio: è il punto di partenza, e il comp è già approvato (decisione 101). Tre:
conta i nomi della porta quel giorno e dimmi quanti ne disegni e quali lasci a lucide, ciascuno con
la sua ragione.

Implementa la spec così com'è scritta, nell'ordine del § 4 («The order of work»): gli undici segni
del comp come sono, poi i nomi per famiglia — ogni famiglia disegnata, messa sul foglio e guardata a
16px prima della successiva — poi congeli la lista del test U1, aggiungi X1 con la firma del chunk,
misuri (§ 7.A), fai gli screenshot del § 7.C, scrivi i documenti del § 9 e porti la riga 59 di
doc/esperienza/README.md § 6 a `merged`. OGNI test del § 6 va visto rosso con la sua mutazione prima
di tenerlo. Niente agenti per disegnare: i segni di una famiglia li disegna una mano sola, la tua.

Nessun modello si chiama in questa sessione.

Un segno che non si legge a 16px nemmeno togliendo un dettaglio non ti ferma: tieni la variante
migliore e metti l'altra accanto sulla pagina, come domanda di «chiedo».

Fermati e chiedimi se: la regola del set non si applica a una famiglia intera; un segno somiglia a
quello di un prodotto esistente; la porta ha un nome che non sai se è d'interfaccia o di rotta; una
rotta cresce di più di 0,3 KB gz nel primo caricamento; un'icona cambia in un altro tema.
