# ESP-47 — Temi: Orbita, its drawn icons — «Da console»

> Series `doc/esperienza/` (index: [README.md](README.md)). Depends on ESP-43 (the icon door, the set's store,
> `npm run icons:sheet`) and ESP-46 (Orbita whole: its hand, its tokens). Written on 2026-12-05. Decisions **87**,
> **109** (every costume redraws all the interface icons; the owner approves them on a sheet with the lucide glyph
> beside each drawing) and **95** (the comp's card «Da console», [comp/02-orbita-tavola.html](comp/02-orbita-tavola.html):
> twelve specimen signs and the set's rule).

## 1. The problem today (evidence on the code)

- **Orbita draws none of the interface icons.** Every icon in Orbita is lucide's glyph in the costume's
  hand (`--costume-icon-stroke: 1.8`, `square` caps, `miter` joins); the door's set for `orbita` does not
  exist (`COSTUME_ICON_THEMES`, `contexts/ColorThemeContext.tsx`).
- **The comp fixes the set's rule and twelve signs, not the set.** Only straight lines and circles; corners cut at 45°, no curve but a full circle or its arc; the arrow that opens is a sighting bracket, the lens carries a crosshair, the eye is a sensor. The other names are drawn in this
  session, by that rule.

## 2. Goal and acceptance criteria

1. `components/costumes/orbita.icons.ts` draws every glyph of the door (the canonical names of `components/icons/` on the day) but
   the ones § 3 leaves to lucide; each glyph is one path of strokes (and, where it has solid dots, one of fills) on
   the 24-unit grid. Proof: U1, U2.
2. In Orbita, inside the dashboard and its dialogs, an interface icon is its drawing at the caller's size and colour;
   outside the scope, in Default and in every other costume it is what it was — lucide's, or that costume's own set. Proof: X1.
3. The sheet the owner approves with the page — every name, lucide's glyph beside the drawing, at 24 and at 16, on Orbita's
   card in both faces. Proof: § 4, the order of work (4).
4. The set's module is fetched only in Orbita; no route's first load grows. Proof: § 7.A.

## 3. Decisions

**Owner's.** 87, 109, 95. The sheet is approved by him, sign by sign: a sign he rejects is redrawn and the sheet
shown again.

**Adopted, reversible.**
- The set's hand is the comp's: stroke 1.7, `square` caps, `miter` joins.
- The comp's specimens are the set's first glyphs, as drawn (§ 4): `Plus`, `X`, `Check`, `ChevronDown`, `Trash2`, `Pencil`, `LoaderCircle`, `Search`, `Calendar`, `TrendingUp`, `Download` — eleven of its twelve. The twelfth, `Eye`, is not a name the app imports on 2026-12-06 (nor are `EyeOff`, `Lock`, `Unlock`): it is not on the sheet (the sheet lists the door's names) and cannot wait in the module — a glyph the door does not know turns U2 red, and a commented one is dead code. Its string, as the comp draws it, waits in `doc/guide/temi-icone.md` under this set (§ 9): the session that adds the name to the door meets U1 red in every set's test (the name neither drawn nor listed as lucide's) and takes it from there.
- Families are drawn together so they agree: the four chevrons and the four arrows are one sign turned; `ChevronsUpDown`, `ArrowUpDown`, `ArrowDownUp`, `ArrowRightLeft`, `ArrowLeftRight` are built from them; `Plus`/`Minus`/`X`, `Check`/`CircleCheck`/`Circle` share their body; `SquarePen` (the app's `Edit`) is the set's `Pencil` over a sheet's frame — a sign of its own, in the pen's family.
- A name is left to lucide only when the app never draws it inside the scope (the Toaster's) or draws it only in the navigation, where the costume's emblems stand (`LayoutDashboard`, `CalendarRange`, `Bot` on 2026-12-06): each is listed in the module's comment and in U1 with its reason, and the sheet shows it as «lucide, nella mano del costume». Every other name is drawn (decision 109).
- The glyphs are named as the door names them, by lucide's canonical name: `LoaderCircle` for the app's `Loader2`, `ChartColumn` for `BarChart3`, `House` for `Home`; an alias (`CheckIcon`, `XIcon`) draws its canonical glyph and needs no key of its own.
- A route's icon that is an interface icon elsewhere (`TrendingUp`, `Wallet`, `ArrowRightLeft`, `Trophy`, `Flame`, `PiggyBank`, `Settings` and the two charts) is drawn: the navigation draws the emblems, the rest of the app the set.
- Legibility wins over the rule at 16px: a sign that closes up at 16 loses a detail, not a pixel of its box (the rule of § 4 keeps a free end 2.85 units inside it; the comp's specimens stand as drawn).

**Overturned.** Nothing.

## 4. Solution

`components/costumes/orbita.icons.ts` (new):

```ts
import type { CostumeIconSet } from '@/lib/constants/themeCostume';

/**
 * Orbita's drawn interface icons — «Da console» (DESIGN.md → The Costume Rule). One path of strokes per sign on
 * lucide's 24-unit grid; a name that is not here is lucide's glyph in the costume's hand.
 */
const set: CostumeIconSet = {
  hand: { strokeWidth: 1.7, strokeLinecap: 'square', strokeLinejoin: 'miter' },
  glyphs: {
    Plus: 'M12 5V19M5 12H19',
    X: 'M6 6L18 18M18 6L6 18',
    Check: 'M4 12L9 17L20 6',
    ChevronDown: 'M4 9H6.5L12 14.5L17.5 9H20',
    Trash2: 'M3 6H21M9 6V3H15V6M5 6V19L7 21H17L19 19V6M10 10V17M14 10V17',
    Pencil: 'M4 20V16L15 5L19 9L8 20ZM13 7L17 11',
    LoaderCircle: 'M12 3A9 9 0 0 1 21 12M12 21A9 9 0 0 1 3 12',
    Search: 'M4 10.5A6.5 6.5 0 1 0 17 10.5A6.5 6.5 0 1 0 4 10.5M15.5 15.5L20.5 20.5M10.5 8V13M8 10.5H13',
    Calendar: 'M3 5H21V19L19 21H3ZM3 10H21M8 2V7M16 2V7',
    TrendingUp: 'M3 17L9 11L13 15L21 7M15 7H21V13',
    Download: 'M12 3V15M7 10L12 15L17 10M3 15V19L5 21H19L21 19V15',
    // …every other name of the door, drawn by the rule below…
  },
};

export default set;
```

`contexts/ColorThemeContext.tsx` — the icons' store gains `orbita: () => import('@/components/costumes/orbita.icons'),`.

**The rule of the set.** The comp's card says: «La mano arriva subito su tutte le icone dell'app: punte squadrate, giunti a spigolo. Il set da console sostituisce quelle d'interfaccia: solo rette e cerchi, angoli smussati a 45°, nessuna curva; la freccia che apre diventa una staffa di puntamento, la lente ha il mirino, l'occhio è un sensore.» As a method:

- A rounded corner of lucide's becomes a 45° cut of 2 units (`H19V19L17 21`); a rounded rectangle that stands on a base (a bin, a tray) cuts its two bottom corners, as `Trash2` and `Download` do; a card or a sheet (the calendar, a file, a panel) cuts its bottom-right corner only, as `Calendar` does; a free-standing rounded square (a badge, a key) becomes an octagon.
- A curve that is not a circle becomes two or three straight segments; a circle stays a circle (`A` arcs only with equal radii).
- Every free end is square: no dot, no serif. Stroke 1.7: a square cap reaches 0.85 beyond an axis-aligned end and about 1.2 per axis beyond a 45° end, so an axis-aligned end stays 2.85 units from the edge and a 45° end 3.2. Where this rule and a specimen of the comp disagree (`Calendar`'s rings at y = 2, `TrendingUp`'s diagonal ends at x = 3 and 21), the specimen stands as drawn (decision 95: the comp is approved whole); the signs drawn after them keep the rule.
- The families: chevrons are the bracket of `ChevronDown` (`M4 9H6.5L12 14.5L17.5 9H20`) turned; arrows a shaft with a 45° head; the «more» dots three small squares.

**The order of work.** (1) `npm run icons:sheet -- orbita` with the eleven specimens of the set: the sheet's first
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
| U1 | `__tests__/costumeIconsOrbita.test.ts` (new) | every glyph's `d` holds only absolute commands (`M L H V A Z`, upper case: the set has no curve but the circle's arc, its two radii equal) and numbers, every coordinate within 0–24; no glyph holds a colour; the set's hand is § 3's; the names drawn plus the names left to lucide (a list in the test, each with its reason) are exactly the door's canonical names (the first arguments of `costumeIcon(` across `components/icons/`) | draw a point at x = 25 |
| U2 | `__tests__/costumeParts.test.ts` (unchanged code: its loop over `COSTUME_ICON_THEMES` takes the theme from the loader's line) | `unknownGlyphNames` is empty for `orbita` | add a glyph named `Chek` |
| X1 | `e2e/theme.orbita.spec.ts` (one test more) | in `orbita` at 1440: on Cashflow › Tracciamento the `Plus` of «Nuova Spesa» is an `svg.costume-icon` with `data-icon="Plus"`, the caller's 16px box and `currentColor`; in the dialog the button opens, the close button's glyph carries `data-icon="X"` and, with one of the form's Selects open, the chosen option's mark `data-icon="Check"` (a dialog and a portalled list: the scope reaches both); in Default the three carry the `lucide` class; the `Plus` is asserted at the set's hand (its computed `stroke-width`), and the costume's own check of the hand in the same file (an icon's computed `stroke-width`, and its cap where that test reads one) is read from this session on from an icon the set does not draw — a category icon of a row —, which still wears the costume's hand; `e2e/theme.costume.spec.ts`'s header-icon test follows `COSTUME_ICON_THEMES` (lucide's glyph outside it, an `svg.costume-icon` with the same `data-icon` inside: re-pointed by the first set's session, a loop since); the set's chunk — found by `probeChunks` on a new entry of `CHUNK_SIGNATURES` (`e2e/chunkProbe.ts`: a `d` string of this set that no other source file holds, chosen on the day, held by `__tests__/chunkSignatures.test.ts`) — is matched in `orbita` only | remove the loader's line |

## 7. Verification (WORKFLOW.md § 2)

A. `npx tsc --noEmit`, `npm run lint`, Vitest twice, under `TZ=Europe/Rome` and under `TZ=UTC`, `npx knip`, `npm run build`; as a long run
(WORKFLOW.md § 2), on the starting commit and at the end, `npm run perf:build`, `npm run perf:serve` and
`npm run perf:budget -- --dist=.next-perf --serve-url=http://localhost:3200`: no route grows by more than 0.3 KB gz (the
loader's line; the set itself is a lazy chunk, and its size, gz, goes in `doc/guide/velocita.md` § Il budget);
`npm run mobile:census -- --email=census@example.com` and `npm run mobile:budget` on the same build: green (the census
runs in the default theme). B. `npx playwright test e2e/theme e2e/settings`, headless. C. A throwaway Playwright script
on the fixtures, `orbita` in both faces, at 1440 and 390: the Panoramica, Cashflow with a dialog open, Impostazioni, the
«Altro» drawer — screenshots for the owner beside the sheet. D. The sheet at 100 % and at 200 % zoom, and at 75 % (its
16px row at 12px, the smallest size the app draws an interface icon at, `h-3 w-3`): no sign closes up at 12px, no stroke
leaves its box. E. Default and one other costume: no icon changed. F. **Before and after** (obligation 5): the sheet,
lucide's signs beside the new ones, and three pages in Orbita at 1440 and 390 × 844. The «ok» to this page approves the
sheet too: a choice of taste, the owner's. G. Throwaway scripts deleted; `.icons-sheet/` untracked.

## 8. Putting it into service

No rules, no index, no migration, no environment variable.

## 9. Documentation

- `doc/guide/temi-icone.md` (the icons' guide since the split of `temi.md`, decision 114) — «Orbita: Da console»: the rule in three lines, the names left to lucide and why; «Suites to run» gains `costumeIconsOrbita`. Under the set, the signs approved and waiting for their name: `Eye` — `M2 12L7 6H17L22 12L17 18H7ZM9 12A3 3 0 1 0 15 12A3 3 0 1 0 9 12`.
- `doc/guide/velocita.md` — § Il budget: the set's lazy chunk, gz, as measured in § 7.A.
- `doc/guide/e2e-playwright.md` — the signatures' list gains this set's entry.
- `Draft Release Temp.md` — prepended: one line for the user on the theme's own interface icons.
- CLAUDE.md — «Latest» replaced.
- `doc/esperienza/README.md` § 6 — the row of 47 to `merged`.

## 10. Declared out of scope

- The 121 category icons (`CATEGORY_ICON_NAMES`, counted by `__tests__/categoryIcons.test.ts`) and the navigation's emblems.
- Any other costume's set; a change to the door.
- A second tone inside an interface icon.

## 11. How it is implemented

`/implementa doc/esperienza/ESP-47-temi-orbita-icone.md`

Model: **Fable 5.2**, effort **medium** — taste work: about a hundred signs drawn by one rule,
judged by eye at 16px and approved on a sheet.
Estimated size: L (1 new source file of about a hundred glyphs, 1 loader line, 1 new Vitest file,
1 E2E test and the chunk's signature, 5 documents).

Oltre ai passi del comando, questa spec chiede:

Leggi doc/guide/temi-icone.md (la porta delle icone), doc/guide/temi-costumi.md (questo costume),
doc/guide/e2e-playwright.md (le firme dei chunk) e DESIGN.md → The Costume Rule; apri la tavola del
comp (doc/esperienza/comp/02-orbita-tavola.html: la scheda del set, i dodici segni e la regola) e
`components/icons/index.ts` (i nomi della porta, quel giorno).

Tre cose PRIMA di disegnare. Uno: controlla che la spec che precede questa nell'ordine sia unita (il
suo file non è più in doc/esperienza/) e che la porta e il costume siano nel codice
(components/icons/, `npm run icons:sheet`, il modulo del costume in components/costumes/): se manca
qualcosa, fermati e dimmelo. Due: lancia `npm run icons:sheet -- orbita` con gli undici segni del §
4 e guarda il foglio: è il punto di partenza, e il comp è già approvato (decisione 95). Tre: conta i
nomi della porta quel giorno e dimmi quanti ne disegni e quali lasci a lucide, ciascuno con la sua
ragione.

Implementa la spec così com'è scritta, nell'ordine del § 4 («The order of work»): gli undici segni
del comp come sono, poi i nomi per famiglia — ogni famiglia disegnata, messa sul foglio e guardata a
16px prima della successiva — poi congeli la lista del test U1, aggiungi X1 con la firma del chunk,
misuri (§ 7.A), fai gli screenshot del § 7.C, scrivi i documenti del § 9 e porti la riga 47 di
doc/esperienza/README.md § 6 a `merged`. OGNI test del § 6 va visto rosso con la sua mutazione prima
di tenerlo. Niente agenti per disegnare: i segni di una famiglia li disegna una mano sola, la tua.

Nessun modello si chiama in questa sessione.

Un segno che non si legge a 16px nemmeno togliendo un dettaglio non ti ferma: tieni la variante
migliore e metti l'altra accanto sulla pagina, come domanda di «chiedo».

Fermati e chiedimi se: la regola del set non si applica a una famiglia intera; un segno somiglia a
quello di un prodotto esistente; la porta ha un nome che non sai se è d'interfaccia o di rotta; una
rotta cresce di più di 0,3 KB gz nel primo caricamento; un'icona cambia in un altro tema.
