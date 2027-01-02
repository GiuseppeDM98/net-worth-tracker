# ESP-45 — Temi: Egeo, its drawn icons — «Inciso»

> Series `doc/esperienza/` (index: [README.md](README.md)). Depends on ESP-43 (the icon door, the set's store,
> `npm run icons:sheet`) and ESP-44 (Egeo whole: its hand, its tokens). Written on 2026-12-05. Decisions **87**,
> **109** (every costume redraws all the interface icons; the owner approves them on a sheet with the lucide glyph
> beside each drawing) and **91** (the comp's card «Inciso», [comp/01-egeo-tavola.html](comp/01-egeo-tavola.html):
> twelve specimen signs and the set's rule).

## 1. The problem today (evidence on the code)

- **Egeo draws none of the interface icons.** Every icon in Egeo is lucide's glyph in the costume's
  hand (`--costume-icon-stroke: 1.6`, `round` caps, `round` joins); the door's set for `egeo` does not
  exist (`COSTUME_ICON_THEMES`, `contexts/ColorThemeContext.tsx`).
- **The comp fixes the set's rule and twelve signs, not the set.** An inscription's stroke: butt caps, mitred corners, a small serif across the free end of every straight stroke; the bin is a krater with its lid. The other names are drawn in this
  session, by that rule.

## 2. Goal and acceptance criteria

1. `components/costumes/egeo.icons.ts` draws every glyph of the door (the canonical names of `components/icons/` on the day) but
   the ones § 3 leaves to lucide; each glyph is one path of strokes (and, where it has solid dots, one of fills) on
   the 24-unit grid. Proof: U1, U2.
2. In Egeo, inside the dashboard and its dialogs, an interface icon is its drawing at the caller's size and colour;
   outside the scope, in Default and in every other costume it is what it was — lucide's, or that costume's own set. Proof: X1.
3. The sheet the owner approves with the page — every name, lucide's glyph beside the drawing, at 24 and at 16, on Egeo's
   card in both faces. Proof: § 4, the order of work (4).
4. The set's module is fetched only in Egeo; no route's first load grows. Proof: § 7.A.

## 3. Decisions

**Owner's.** 87, 109, 91. The sheet is approved by him, sign by sign: a sign he rejects is redrawn and the sheet
shown again.

**Adopted, reversible.**
- The set's hand is the comp's: stroke 1.6, `butt` caps, `miter` joins.
- The comp's specimens are the set's first glyphs, as drawn (§ 4): `Plus`, `X`, `Check`, `ChevronDown`, `Trash2`, `Pencil`, `LoaderCircle`, `Search`, `Calendar`, `TrendingUp`, `Download` — eleven of its twelve. The twelfth, `Eye`, is not a name the app imports on 2026-12-06 (nor are `EyeOff`, `Lock`, `Unlock`): it is not on the sheet (the sheet lists the door's names) and cannot wait in the module — a glyph the door does not know turns U2 red, and a commented one is dead code. Its string, as the comp draws it, waits in `doc/guide/temi-icone.md` under this set (§ 9): the session that adds the name to the door meets U1 red in every set's test (the name neither drawn nor listed as lucide's) and takes it from there.
- Families are drawn together so they agree: the four chevrons and the four arrows are one sign turned; `ChevronsUpDown`, `ArrowUpDown`, `ArrowDownUp`, `ArrowRightLeft`, `ArrowLeftRight` are built from them; `Plus`/`Minus`/`X`, `Check`/`CircleCheck`/`Circle` share their body; `SquarePen` (the app's `Edit`) is the set's `Pencil` over a sheet's frame — a sign of its own, in the pen's family.
- A name is left to lucide only when the app never draws it inside the scope (the Toaster's) or draws it only in the navigation, where the costume's emblems stand (`LayoutDashboard`, `CalendarRange`, `Bot` on 2026-12-06): each is listed in the module's comment and in U1 with its reason, and the sheet shows it as «lucide, nella mano del costume». Every other name is drawn (decision 109).
- The glyphs are named as the door names them, by lucide's canonical name: `LoaderCircle` for the app's `Loader2`, `ChartColumn` for `BarChart3`, `House` for `Home`; an alias (`CheckIcon`, `XIcon`) draws its canonical glyph and needs no key of its own.
- A route's icon that is an interface icon elsewhere (`TrendingUp`, `Wallet`, `ArrowRightLeft`, `Trophy`, `Flame`, `PiggyBank`, `Settings` and the two charts) is drawn: the navigation draws the emblems, the rest of the app the set.
- Legibility wins over the rule at 16px: a sign that closes up at 16 loses a detail, not a pixel of its box (no ink nearer than 1.5 units to the box's edge: the spinner's serif, `M12 1.5V4.5`, is the nearest).

**Overturned.** Nothing.

## 4. Solution

`components/costumes/egeo.icons.ts` (new):

```ts
import type { CostumeIconSet } from '@/lib/constants/themeCostume';

/**
 * Egeo's drawn interface icons — «Inciso» (DESIGN.md → The Costume Rule). One path of strokes per sign on
 * lucide's 24-unit grid; a name that is not here is lucide's glyph in the costume's hand.
 */
const set: CostumeIconSet = {
  hand: { strokeWidth: 1.6, strokeLinecap: 'butt', strokeLinejoin: 'miter' },
  glyphs: {
    Plus: 'M12 5V19M5 12H19M10.5 5H13.5M10.5 19H13.5M5 10.5V13.5M19 10.5V13.5',
    X: 'M6 6L18 18M18 6L6 18M5 7L7 5M17 19L19 17M17 5L19 7M5 17L7 19',
    Check: 'M4.5 12.5L9.5 17.5L19.5 6.5M18.4 5.4L20.6 7.6',
    ChevronDown: 'M6 9L12 15L18 9M5 10L7 8M17 8L19 10',
    Trash2: 'M4 7H20M9 7V4H15V7M6.5 7C6.5 13 8 17 9.5 20.5H14.5C16 17 17.5 13 17.5 7M8 20.5H16',
    Pencil: 'M4 20L5.5 15L16.5 4L20 7.5L9 18.5ZM14.5 6L18 9.5',
    LoaderCircle: 'M12 3A9 9 0 1 0 21 12M12 1.5V4.5',
    Search: 'M4 10.5A6.5 6.5 0 1 0 17 10.5A6.5 6.5 0 1 0 4 10.5M15.5 15.5L20.5 20.5M19.4 21.6L21.6 19.4',
    Calendar: 'M4 5H20V20H4ZM4 10H20M8 2.5V7M16 2.5V7M6.5 2.5H9.5M14.5 2.5H17.5',
    TrendingUp: 'M3 17L9 11L13 15L21 7M15 7H21V13',
    Download: 'M12 3V15M7 10L12 15L17 10M4 15V20H20V15M10.5 3H13.5M2.5 15H5.5M18.5 15H21.5',
    // …every other name of the door, drawn by the rule below…
  },
};

export default set;
```

`contexts/ColorThemeContext.tsx` — the icons' store gains `egeo: () => import('@/components/costumes/egeo.icons'),`.

**The rule of the set.** The comp's card says: «La mano arriva subito su tutte le icone dell'app. Il set inciso sostituisce quelle d'interfaccia: tratto da iscrizione, angoli vivi, una piccola grazia in fondo ai tratti dritti; il cestino diventa un cratere con il coperchio.» As a method:

- A free end of a straight stroke carries a serif: a 3-unit stroke across it, centred on the end (`M10.5 5H13.5` closes `M12 5V19`); on a diagonal the serif is perpendicular to it (`M5 7L7 5`). An end that meets another stroke carries none. Where this rule and a specimen of the comp disagree, the specimen stands as drawn (decision 91: the comp is approved whole): `Check` carries its serif on the long end alone, `TrendingUp` and the bin's lid none. The signs drawn after them follow those three precedents — the short leg of a tick, a trace with two bends or more (and its head), a lid or a rim that is already a cross stroke carry no serif.
- A curve stays where the object is round (the lens, the eye, the krater's belly), as `C` or `A`; a corner is never rounded — lucide's rounded rectangles become rectangles.
- Stroke 1.6, butt: a stroke ends on its point, so a serif may sit 1.5 units from the box's edge and no nearer.
- The families: a chevron carries a serif on each end; an arrow one on its tail (a straight shaft: `ArrowRight`, `ArrowUp`, `Download`; a trace with bends, as `TrendingUp`, none); a closed shape none; a vessel (the bin, the tray, the cup) a rim wider than its body.
- The spinner is the open circle of the specimen with a serif at its start; it turns as lucide's does (the door keeps the caller's `animate-spin`).

**The order of work.** (1) `npm run icons:sheet -- egeo` with the eleven specimens of the set: the sheet's first state.
(2) The names by family, each family drawn, put on the sheet and looked at at 16px before the next. (3) The tests' lists
are frozen. (4) The whole sheet goes on the page of the verification, beside the pairs: the owner's «ok» approves it; a
sign the owner rejects is redrawn with its row in the lists, and the same page is brought up to date (decision 109;
amended on 2026-12-17, one «ok» a spec).

## 5. Constraints and traps

- **The labels of this series never enter the code** (index rule 2).
- **A glyph is data, not JSX, and has no colour**: it takes `currentColor` from its caller, as lucide's does.
- **A theme copies no existing product's icons**: the signs are drawn here, from the rule; no icon font, no library, no new dependency.
- **The sheet is never tracked** (`.icons-sheet/` is gitignored) and shows no figure: it holds icons only.
- **`icon-own-stroke`** keeps lucide's glyph (the door's rule, `components/icons/costumeIcon.tsx`): the 10px check of `MilestoneTile` does not change.

## 6. Tests per level (each with the mutation that proves it)

| # | File | Asserts | Mutation that must turn it red |
| --- | --- | --- | --- |
| U1 | `__tests__/costumeIconsEgeo.test.ts` (new) | every glyph's `d` holds only absolute commands (`M L H V C S Q T A Z`, upper case, as the comp's specimens) and numbers, every coordinate within 0–24; no glyph holds a colour; the set's hand is § 3's; the names drawn plus the names left to lucide (a list in the test, each with its reason) are exactly the door's canonical names (the first arguments of `costumeIcon(` across `components/icons/`) | draw a point at x = 25 |
| U2 | `__tests__/costumeParts.test.ts` (unchanged code: its loop over `COSTUME_ICON_THEMES` takes the theme from the loader's line) | `unknownGlyphNames` is empty for `egeo` | add a glyph named `Chek` |
| X1 | `e2e/theme.egeo.spec.ts` (one test more) | in `egeo` at 1440: on Cashflow › Tracciamento the `Plus` of «Nuova Spesa» is an `svg.costume-icon` with `data-icon="Plus"`, the caller's 16px box and `currentColor`; in the dialog the button opens, the close button's glyph carries `data-icon="X"` and, with one of the form's Selects open, the chosen option's mark `data-icon="Check"` (a dialog and a portalled list: the scope reaches both); in Default the three carry the `lucide` class; the `Plus` is asserted at the set's hand (its computed `stroke-width`), and the costume's own check of the hand in the same file (an icon's computed `stroke-width`, and its cap where that test reads one) is read from this session on from an icon the set does not draw — a category icon of a row —, which still wears the costume's hand; ESP-42's «the hand of the icons» test in `e2e/theme.costume.spec.ts` reads `#page-main [data-tile] svg.lucide` in every costume, which Egeo's drawn set no longer has: it reads an icon the set does not draw; `e2e/theme.costume.spec.ts`'s header-icon test follows `COSTUME_ICON_THEMES` (lucide's glyph outside it, an `svg.costume-icon` with the same `data-icon` inside: re-pointed by the first set's session, a loop since); the set's chunk — found by `probeChunks` on a new entry of `CHUNK_SIGNATURES` (`e2e/chunkProbe.ts`: a `d` string of this set that no other source file holds, chosen on the day, held by `__tests__/chunkSignatures.test.ts`) — is matched in `egeo` only | remove the loader's line |

## 7. Verification (WORKFLOW.md § 2)

A. `npx tsc --noEmit`, `npm run lint`, Vitest twice, under `TZ=Europe/Rome` and under `TZ=UTC`, `npx knip`, `npm run build`; as a long run
(WORKFLOW.md § 2), on the starting commit and at the end, `npm run perf:build`, `npm run perf:serve` and
`npm run perf:budget -- --dist=.next-perf --serve-url=http://localhost:3200`: no route grows by more than 0.3 KB gz (the
loader's line; the set itself is a lazy chunk, and its size, gz, goes in `doc/guide/velocita.md` § Il budget);
`npm run mobile:census -- --email=census@example.com` and `npm run mobile:budget` on the same build: green (the census
runs in the default theme). B. `npx playwright test e2e/theme e2e/settings`, headless. C. A throwaway Playwright script
on the fixtures, `egeo` in both faces, at 1440 and 390: the Panoramica, Cashflow with a dialog open, Impostazioni, the
«Altro» drawer — screenshots for the owner beside the sheet. D. The sheet at 100 % and at 200 % zoom, and at 75 % (its
16px row at 12px, the smallest size the app draws an interface icon at, `h-3 w-3`): no sign closes up at 12px, no stroke
leaves its box. E. Default and one other costume: no icon changed. F. **Before and after** (obligation 5): the sheet,
lucide's signs beside the new ones, and three pages in Egeo at 1440 and 390 × 844. The «ok» to this page approves the
sheet too: a choice of taste, the owner's. G. Throwaway scripts deleted; `.icons-sheet/` untracked.

## 8. Putting it into service

No rules, no index, no migration, no environment variable.

## 9. Documentation

- `doc/guide/temi-icone.md` (the icons' guide since the split of `temi.md`, decision 114) — «Egeo: Inciso»: the rule in three lines, the names left to lucide and why; «Suites to run» gains `costumeIconsEgeo`. Under the set, the signs approved and waiting for their name: `Eye` — `M2 12C5.5 7 9 5.5 12 5.5S18.5 7 22 12C18.5 17 15 18.5 12 18.5S5.5 17 2 12ZM9 12A3 3 0 1 0 15 12A3 3 0 1 0 9 12`.
- `doc/guide/velocita.md` — § Il budget: the set's lazy chunk, gz, as measured in § 7.A.
- `doc/guide/e2e-playwright.md` — the signatures' list gains this set's entry.
- `Draft Release Temp.md` — prepended: one line for the user on the theme's own interface icons.
- CLAUDE.md — «Latest» replaced.
- `doc/esperienza/README.md` § 6 — the row of 45 to `merged`.

## 10. Declared out of scope

- The 121 category icons (`CATEGORY_ICON_NAMES`, counted by `__tests__/categoryIcons.test.ts`) and the navigation's emblems.
- Any other costume's set; a change to the door.
- A second tone inside an interface icon.

## 11. How it is implemented

`/implementa doc/esperienza/ESP-45-temi-egeo-icone.md`

Model: **Fable 5.2**, effort **medium** — taste work: about a hundred signs drawn by one rule,
judged by eye at 16px and approved on a sheet.
Estimated size: L (1 new source file of about a hundred glyphs, 1 loader line, 1 new Vitest file,
1 E2E test and the chunk's signature, 5 documents).

Oltre ai passi del comando, questa spec chiede:

Leggi doc/guide/temi-icone.md (la porta delle icone), doc/guide/temi-costumi.md (questo costume),
doc/guide/e2e-playwright.md (le firme dei chunk) e DESIGN.md → The Costume Rule; apri la tavola del
comp (doc/esperienza/comp/01-egeo-tavola.html: la scheda del set, i dodici segni e la regola) e
`components/icons/index.ts` (i nomi della porta, quel giorno).

Tre cose PRIMA di disegnare. Uno: controlla che la spec che precede questa nell'ordine sia unita (il
suo file non è più in doc/esperienza/) e che la porta e il costume siano nel codice
(components/icons/, `npm run icons:sheet`, il modulo del costume in components/costumes/): se manca
qualcosa, fermati e dimmelo. Due: lancia `npm run icons:sheet -- egeo` con gli undici segni del § 4
e guarda il foglio: è il punto di partenza, e il comp è già approvato (decisione 91). Tre: conta i
nomi della porta quel giorno e dimmi quanti ne disegni e quali lasci a lucide, ciascuno con la sua
ragione.

Implementa la spec così com'è scritta, nell'ordine del § 4 («The order of work»): gli undici segni
del comp come sono, poi i nomi per famiglia — ogni famiglia disegnata, messa sul foglio e guardata a
16px prima della successiva — poi congeli la lista del test U1, aggiungi X1 con la firma del chunk,
misuri (§ 7.A), fai gli screenshot del § 7.C, scrivi i documenti del § 9 e porti la riga 45 di
doc/esperienza/README.md § 6 a `merged`. OGNI test del § 6 va visto rosso con la sua mutazione prima
di tenerlo. Niente agenti per disegnare: i segni di una famiglia li disegna una mano sola, la tua.

Nessun modello si chiama in questa sessione.

Un segno che non si legge a 16px nemmeno togliendo un dettaglio non ti ferma: tieni la variante
migliore e metti l'altra accanto sulla pagina, come domanda di «chiedo».

Fermati e chiedimi se: la regola del set non si applica a una famiglia intera; un segno somiglia a
quello di un prodotto esistente; la porta ha un nome che non sai se è d'interfaccia o di rotta; una
rotta cresce di più di 0,3 KB gz nel primo caricamento; un'icona cambia in un altro tema.
