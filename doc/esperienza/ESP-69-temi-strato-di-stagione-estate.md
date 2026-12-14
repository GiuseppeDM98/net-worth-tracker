# ESP-69 — Temi: the seasonal layer «Estate»

> Series `doc/esperienza/` (index: [README.md](README.md)). Depends on ESP-68 (the seasonal layer: the gate
> `data-season`, the switch, the module per season, the section «Season layer» of `app/globals.css`). Written on
> 2026-12-06; every `file:line` is cited @ a17ae44d, and what the layer's first session created is cited by its name in the code. Decisions
> **77**, **78**, **94** (August only, from its first day to its last, Italian clock), **107** (the comp, whole:
> [comp/14-estate-default.html](comp/14-estate-default.html), [comp/14-estate-notturno.html](comp/14-estate-notturno.html),
> [comp/14-estate-vetrata.html](comp/14-estate-vetrata.html), [comp/14-estate-tavola.html](comp/14-estate-tavola.html))
> and **112** (below 768px the string is two-thirds its size).

## 1. The problem today (evidence on the code, after ESP-68)

- **The mechanism knows one season.** `SEASONS` is `['natale']` and `SEASON_MONTH` `{ natale: 12 }`
  (`lib/constants/colorTheme.ts` § The seasonal layer); `SEASON_LOADERS` has one line
  (`contexts/ColorThemeContext.tsx` § The seasonal layer); the section «Season layer» of `app/globals.css` gives
  a height and a tile ornament to `html[data-season='natale']` only.
- **The shell needs nothing more.** `SeasonTop` and `SeasonSide` (`components/layout/SeasonLayer.tsx`) draw
  whatever `SeasonParts` the month's module exports; the switch, its sync and the pre-paint script read the
  registry. A second season is a name, a month, a module and its rules.
- **The page's grids leave 12px between two tiles** (`gap-3`: `components/assets/AndamentoTab.tsx:328`, `:382`,
  `components/allocation/AllocazioneDettaglio.tsx:134`) **and a tile is padded by 20px** (`p-5`,
  `components/ui/tile.tsx:282`; `px-5 pb-5` on an opened row, `:227`): the room a thing resting on a tile's top
  edge has above it.

## 2. Goal and acceptance criteria

1. In August (Italian clock), for a person who has not turned the switch off, the dashboard wears «Estate» over
   whatever theme is on: a string of pennants at the top of the page in the theme's chart colours; one thing left
   on the top edge of every open page tile — in turn a shell, a paper boat, a starfish; a parasol in the
   sidebar's empty stretch. Proof: X1, § 7.C.
2. Colours, faces, charts, figures and words do not change, and December's layer is what it was: its E2E specs
   (`e2e/season.natale*`) pass as they are; of its Vitest assertions two change — `seasonOfMonth`'s «every other
   month `null`» (now ten months, U1) and the third reading of `describeSeasonLayer` (U4). Proof: U3, X1, X4.
3. Below 768px the string is 29px high — the page's content starts 17px lower than without the layer — the things
   on the tiles are two-thirds their size, and neither the parasol nor a closed row's thing exists. Proof: X2.
4. The pennants sway by a rotation of five degrees at most, each at its own pace, and hang still under reduced
   motion; nothing else moves. Proof: U3.
5. No route's first load grows by more than 0.1 KB gz of JavaScript; the summer's module is fetched in August
   only, and December's is not fetched in August. Proof: U5, § 7.A.
6. Impostazioni › Aspetto says «Estate è accesa» in August, and names both months when no layer is on. Proof: U4.

## 3. Decisions

**Owner's.** 77, 78, 94, 107, 112.

**Adopted, reversible.**
- The string is 44px high from 768px (the comp: 56px to the content, 44 + 12) and 29px below (two-thirds, to the
  pixel); the grid of swags, its three limits and its negative margins are the mechanism's, unchanged.
- A pennant's tilt is fixed: the cord's slope where it hangs on a swag 137px wide — near the widest the grid
  gives from 768px (118–138px; a phone's swags are the same shape at two-thirds) — so it hangs square to its
  cord within two degrees at the narrowest.
- The three things take their turn by the place of the tile's cell among the cells of its parent that hold a
  tile (`:nth-child(3n + 2 of :has(> [data-tile])) >` the boat, `:nth-child(3n of :has(> [data-tile])) >` the
  starfish, the shell otherwise): a sibling that is no cell — `PageRest`'s two nodes in the Panoramica's index
  — is not counted, so a page's first three tiles read shell, boat, starfish, as the comp's do. The thing a
  tile wears is decided by its cell's place: the first cell of a parent wears the shell.
- The reading names the shell alone («una conchiglia sulle tessere»), the comp's own words, though three things
  take their turn.
- A thing rests ON the tile's top edge and stands 19px above it: over the 12px between two tiles and at most
  7px of the padding of the tile above, which is 20px and empty. Below 768px it follows the string's scale
  (23 × 13px, 13px above the edge).
- The sand's two colours are literals in `components/seasons/estate.tsx`; the shell's, the boat's and the
  starfish's are literals in the three data URIs of `app/globals.css`. They are what has a colour of its own in
  the world; the pennants, the parasol's cloth and the sun take the chart slots, the cord and the pole the ink.
- The reading's words: «Estate è accesa fino al 31 agosto: bandierine in cima alla pagina e una conchiglia sulle
  tessere.»; with no layer on, «Accese: ad agosto e a dicembre arrivano da sole le decorazioni di stagione.»

**Overturned.** The third reading of `describeSeasonLayer` («Accese: a dicembre arrivano da sole le decorazioni
di Natale.») is replaced by the one above.

## 4. Solution

### 4.1 `lib/constants/colorTheme.ts`

```ts
export const SEASONS = ['natale', 'estate'] as const;

/** The Italian month each layer lies over the app, from its first day to its last. */
export const SEASON_MONTH: Record<Season, number> = { natale: 12, estate: 8 };
```

Nothing else of the module changes: `seasonOfMonth`, `resolveSeason` and the `<head>` script read the two
constants.

### 4.2 `contexts/ColorThemeContext.tsx`

`SEASON_LOADERS` gains `estate: () => import('@/components/seasons/estate'),`.

### 4.3 `components/seasons/estate.tsx` (new)

```tsx
/** The summer layer's drawings (DESIGN.md → The Season Rule): a swag of pennants, and the parasol. */
import { chartPaint, type SeasonParts } from '@/lib/constants/themeCostume';

/** The sand: this module's only colours of its own (the three things left on the tiles are in app/globals.css). */
const SAND = 'oklch(0.89 0.055 85)';
const SAND_EDGE = 'oklch(0.7 0.07 78)';

/**
 * The five pennants of a swag: where each hangs along the cord, the chart slot it takes, and its tilt — the
 * cord's slope there on a swag 137px wide, near the widest the grid gives, so a pennant hangs square to its
 * cord within two degrees at the narrowest.
 */
const PENNANTS = [
  { at: 0.14, slot: 1, tilt: 13 },
  { at: 0.32, slot: 3, tilt: 6.6 },
  { at: 0.5, slot: 5, tilt: 0 },
  { at: 0.68, slot: 2, tilt: -6.6 },
  { at: 0.86, slot: 4, tilt: -13 },
] as const;
/** The cord: a quadratic from (0, 1) to (100, 1) with its control point at (50, 23), on a 100 × 44 box — 11 units of sag at its middle (y = 12). */
const cordY = (at: number) => 1 + 2 * (1 - at) * at * 22;

function Swag({ index }: { index: number }) {
  return (
    <div className="season-swag">
      {PENNANTS.map(({ at, slot, tilt }, place) => (
        <svg
          key={at}
          className="season-pennant"
          viewBox="-7 0 14 16"
          style={{
            left: `${at * 100}%`,
            top: `${(cordY(at) / 44) * 100}%`,
            rotate: `${tilt}deg`,
            animationDelay: `${(((index * PENNANTS.length + place) * 7) % 10) * -0.5}s`,
          }}
          focusable="false"
        >
          <path d="M-7 0h14l-7 16z" fill={chartPaint(slot)} />
        </svg>
      ))}
      {/* The cord is drawn last: it lies over the pennants' top edge. */}
      <svg viewBox="0 0 100 44" preserveAspectRatio="none" className="absolute inset-0 h-full w-full" fill="none" focusable="false">
        <path d="M0 1Q50 23 100 1" stroke="currentColor" strokeWidth={1.3} opacity={0.6} vectorEffect="non-scaling-stroke" />
      </svg>
    </div>
  );
}

/** The parasol's rim: five points of a half circle of radius 40 around (70, 62). */
const RIM = [[30, 62], [41.7, 33.7], [70, 22], [98.3, 33.7], [110, 62]] as const;
/** The chart slots the cloth's four slices take, left to right. */
const CLOTH_SLOTS = [1, 5, 2, 4] as const;

/** The parasol, in the sidebar's own ink; its cloth and the sun take the chart slots. */
function Side() {
  return (
    <svg width={132} height={148} viewBox="0 0 132 148" fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" focusable="false">
      <g stroke={chartPaint(3)} strokeWidth={1.6}>
        <circle cx={24} cy={24} r={8} fill={chartPaint(3)} stroke="none" />
        <path d="M24 9.5v-4M24 42.5v-4M9.5 24h-4M42.5 24h-4M13.7 13.7l-2.8-2.8M37.1 37.1l-2.8-2.8M13.7 34.3l-2.8 2.8M37.1 10.9l-2.8 2.8" />
      </g>
      <path d="M12 134c14-9 34-11 52-7 16-5 36-3 56 7z" fill={SAND} stroke={SAND_EDGE} strokeWidth={1} />
      <g transform="rotate(-11 70 128)">
        <path d="M70 62V130" opacity={0.72} />
        {CLOTH_SLOTS.map((slot, slice) => (
          <path
            key={slot}
            d={`M70 62L${RIM[slice][0]} ${RIM[slice][1]}A40 40 0 0 1 ${RIM[slice + 1][0]} ${RIM[slice + 1][1]}Z`}
            fill={chartPaint(slot)}
            stroke="none"
          />
        ))}
        <path d="M30 62A40 40 0 0 1 110 62Z" opacity={0.72} />
        <path d="M70 22v-5" opacity={0.72} />
      </g>
      <g opacity={0.55} strokeWidth={1.3}>
        <path d="M84 112q4.5-4.5 9 0t9 0 9 0 9 0" />
        <path d="M92 121q4.5-4.5 9 0t9 0 9 0" />
      </g>
    </svg>
  );
}

const parts: SeasonParts = { Swag, Side };

export default parts;
```

The paths are the comp's (`comp/14-estate-tavola.html`), number for number.

### 4.4 `app/globals.css` — inside the section «Season layer»

Beside `@keyframes season-bulb`:

```css
@keyframes season-pennant {
  0%, 100% { transform: rotate(-5deg); }
  50% { transform: rotate(5deg); }
}
```

Inside the section's `@media screen`, beside Natale's two heights:

```css
  html[data-season='estate'] {
    --season-top-height: 29px;
  }
  @media (width >= 768px) {
    html[data-season='estate'] {
      --season-top-height: 44px;
    }
  }
```

after the bulb's rules:

```css
  /* A pennant hangs from the cord by the middle of its top edge: the tilt (inline, `rotate`) and the sway
     (`transform`) both turn around that point. */
  html[data-season] .season-pennant {
    position: absolute;
    width: calc(14px * var(--season-scale));
    height: calc(16px * var(--season-scale));
    translate: -50% 0;
    transform-origin: 50% 0;
  }
  @media (prefers-reduced-motion: no-preference) {
    html[data-season='estate'] .season-pennant {
      animation: season-pennant 5s ease-in-out infinite;
    }
  }
```

and after Natale's drift:

```css
  /* Estate: one thing left on the top edge of an open page tile — a shell, a paper boat, a starfish in turn,
     by the place of the tile's cell among the cells that hold a tile. It stands over the gap between two
     tiles, never over a word. */
  html[data-season='estate'] #page-main [data-tile]:not([data-state='closed'])::before {
    content: '';
    position: absolute;
    top: calc(-19px * var(--season-scale));
    left: 26px;
    width: calc(35px * var(--season-scale));
    height: calc(20px * var(--season-scale));
    background: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 28 16' fill='none' stroke-linejoin='round' stroke-linecap='round'%3E%3Cpath d='M2 15C2 6.5 7.5 1 14 1s12 5.5 12 14z' fill='oklch(0.76 0.12 35)' stroke='oklch(0.55 0.14 32)'/%3E%3Cpath d='M14 15V1.5M14 15L8 3M14 15l6-12M14 15L3.5 8M14 15l10.5-7' stroke='oklch(0.55 0.14 32)' stroke-width='.9'/%3E%3C/svg%3E") 0 0 / 100% 100% no-repeat;
    pointer-events: none;
  }
  html[data-season='estate'] #page-main :nth-child(3n + 2 of :has(> [data-tile])) > [data-tile]:not([data-state='closed'])::before {
    left: auto;
    right: 30px;
    background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 28 16' fill='none' stroke-linejoin='round' stroke-linecap='round'%3E%3Cpath d='M14 1l6.5 8h-13z' fill='oklch(0.972 0.012 235)' stroke='oklch(0.6 0.05 240)'/%3E%3Cpath d='M2 9h24l-5 6.5H7z' fill='oklch(0.972 0.012 235)' stroke='oklch(0.6 0.05 240)'/%3E%3Cpath d='M14 1v8' stroke='oklch(0.6 0.05 240)' stroke-width='.9'/%3E%3C/svg%3E");
  }
  html[data-season='estate'] #page-main :nth-child(3n of :has(> [data-tile])) > [data-tile]:not([data-state='closed'])::before {
    left: 44%;
    background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 28 16' fill='none' stroke-linejoin='round' stroke-linecap='round'%3E%3Cpath d='M14 1.2l2.3 5.6 6-.4-4.2 4.3 2.9 5.3H7l2.9-5.3-4.2-4.3 6 .4z' fill='oklch(0.82 0.13 72)' stroke='oklch(0.6 0.13 58)'/%3E%3Cpath d='M14 5v.01M14 8.5v.01M11.5 11v.01M16.5 11v.01' stroke='oklch(0.6 0.13 58)' stroke-width='1.3'/%3E%3C/svg%3E");
  }
```

The section's opening comment gains «the string is lights in December and pennants in August». Nothing of
Natale's rules, of the string's grid or of the sidebar's stretch changes.

On a phone the page's content starts at 29 + 4 = 33px from the top of `<main>` in place of 16: 17px lower
(decision 112). From 768px it starts at 44 + 12 = 56px, as the comp draws it.

### 4.5 `lib/utils/settingsNarrative.ts`

```ts
/** Aspetto's «Stagione» tile: the switch, and the layer that is on today. */
export function describeSeasonLayer(enabled: boolean, season: Season | null): Narrative {
  if (!enabled) return [prose('Decorazioni spente: il tema resta com\'è tutto l\'anno.')];
  if (season === 'natale') return [prose('Natale è acceso fino al 31 dicembre: luci in cima alla pagina e neve sulle tessere.')];
  if (season === 'estate') return [prose('Estate è accesa fino al 31 agosto: bandierine in cima alla pagina e una conchiglia sulle tessere.')];
  return [prose('Accese: ad agosto e a dicembre arrivano da sole le decorazioni di stagione.')];
}
```

`components/settings/tabs/AspettoTab.tsx` does not change.

### 4.6 The E2E specs

`wearSeason` (`e2e/seasonLayer.ts`) takes the instant: the summer's specs pass
`2026-08-15T12:00:00+02:00`. No helper changes. `CHUNK_SIGNATURES` (`e2e/chunkProbe.ts`) gains `seasonEstate`:
the sand's `oklch(0.89 0.055 85)`, which no other source file and no CSS holds, module
`components/seasons/estate.tsx`, held by `__tests__/chunkSignatures.test.ts` — beside December's
`seasonNatale`.

## 5. Constraints and traps

- **The labels of this series never enter the code** (index rule 2).
- **Everything the layer's guide forbids holds** (`doc/guide/temi-stagioni.md`): no theme token, `#page-main` on
  every tile rule, `:not([data-state='closed'])`, screen only, hidden swags are `display: none`.
- **A pennant has three turns and one origin.** `translate` centres it on its point of the cord, the inline
  `rotate` tilts it, the keyframes' `transform` sways it — applied in that order, all around
  `transform-origin: 50% 0`. An animation on `rotate` would overwrite the tilt; a `transform` in the inline style
  would be overwritten by the keyframes.
- **The cord is the swag's last child**: drawn after the pennants, as the comp draws it.
- **The three turns are `3n + 2`, `3n` and the rest**, on the CELL (`:nth-child(… of :has(> [data-tile])) >`),
  never on the tile: the `of` clause keeps the count on the cells that hold a tile. Where tiles are siblings in
  one box with no cell (the Assistente's companion column, `components/assistant/AssistantPageClient.tsx`) they
  all wear the thing of that box's place — accepted, a blind spot of the guide.
- **A thing stands 19px above its tile**: where a page puts less than 12px between a tile and what is above it,
  the thing lies over that neighbour's last pixels. § 7.C looks at every page for a thing over a word or a
  figure; one that is, is shown to the owner — it is not moved by a rule for that page.
- **The data URIs encode only `<` and `>`**, are wrapped in double quotes and use single quotes inside: no `#`
  (the colours are `oklch()`), no double quote. Copy them whole.
- **`SEASON_LOADER_NAMES` must equal `SEASONS`** (`__tests__/seasonStore.test.tsx`): a season without a loader is a type error first
  (`Record<Season, …>`).
- **August's theme of the month** (ESP-70) is Orbita, whose piece is a bar inside the Panoramica: the string is
  `<main>`'s first child, above the page, and the two never share a row.

## 6. Tests per level (each with the mutation that proves it)

| # | File | Asserts | Mutation that must turn it red |
| --- | --- | --- | --- |
| U1 | `__tests__/season.test.ts` (extended; December's «every other month `null`» becomes «the other ten months `null`») | `seasonOfMonth(8)` is `'estate'`, `(12)` `'natale'`, the other ten months `null`; `resolveSeason` is `'estate'` on `2026-07-31T22:30:00Z` and on `2026-08-31T21:59:00Z`, `null` on `2026-07-31T21:59:00Z` and on `2026-08-31T22:00:00Z` (key `'on'`); the `<head>` script in the VM sets `data-season="estate"` with the `Date` fixed on 15 August and nothing on 15 September | `estate: 7` in `SEASON_MONTH` |
| U2 | `__tests__/seasonLayer.test.tsx` (extended) | `SeasonTop` with the summer's parts: thirty-two `.season-swag`, five `.season-pennant` each, the fills `var(--chart-1)`, `-3`, `-5`, `-2`, `-4` and the inline `rotate` `13deg`, `6.6deg`, `0deg`, `-6.6deg`, `-13deg` in that order; the cord is each swag's last child; no element with a `tabindex` or a role; `SeasonSide`: one `svg` of 132 × 148 with four slices filled `var(--chart-1)`, `-5`, `-2`, `-4` and a sun filled `var(--chart-3)` | negate `tilt` in the inline style |
| U3 | `__tests__/themeSeason.test.ts` (extended) | in the section «Season layer»: the summer's phone height (29px) is two-thirds of the wide one (44px) to the pixel; `season-pennant` moves `transform` only, by `rotate()` of 5deg at most; no keyframes of the section move anything but `opacity` or a `rotate()`; the pennant's `animation` is inside `(prefers-reduced-motion: no-preference)`; the three summer tile rules name `#page-main` and `:not([data-state='closed'])`, the second and the third through `:nth-child(3n + 2 of :has(> [data-tile])) >` and `:nth-child(3n of :has(> [data-tile])) >`; every `url(` of the section holds no `#` and no `"` inside its quotes; Natale's heights are still 23px and 34px and its drift's rule still names `natale` | move the pennant's `animation` out of the reduced-motion block |
| U4 | `__tests__/settingsNarrative.test.ts` (extended; December's third reading is replaced) | the four readings of `describeSeasonLayer`: off; on in December; on in August («Estate è accesa fino al 31 agosto…»); on in any other month («ad agosto e a dicembre») | drop the `'estate'` branch |
| U5 | `__tests__/seasonStore.test.tsx` (extended) | with the clock on 15 August and the key `'on'`: `season` is `'estate'`, the attribute is `estate`, the summer's loader ran once and December's never; `SEASON_LOADER_NAMES` equals `SEASONS` | point the `estate` loader at `@/components/seasons/natale` |
| X1 | `e2e/season.estate.spec.ts` (new) | at 1440 × 1200 on 15 August with the layer worn: `html[data-season="estate"]`; `.season-top` 44px high at the top of `<main>` with at least nine swags shown; on the Panoramica the `::before` of Sintesi, Cashflow and Composizione — the index's first three cells that hold a tile — have three different background images (shell, boat, starfish), each 35 × 20px with a top of −19px; a dialog opened from the page has no `::before` content; the parasol is shown, and hidden at 1440 × 700; `layoutShiftSince` 0 while the layer's chunk (`CHUNK_SIGNATURES.seasonEstate`) is held and then released; no request for December's chunk (`seasonNatale`); under `emulateMedia({ media: 'print' })` the string is `display: none`; with `reducedMotion: 'reduce'` a pennant's computed `animation-name` is `none`; the switch turned off removes all three; on 15 September nothing is there | drop the `:nth-child(3n of …)` rule |
| X2 | `e2e/season.estate.mobile.spec.ts` (new) | at 390: `.season-top` 29px high; the page header's top is 17px lower than in the same page with the layer off; an opened row's thing is 23 × 13px (to the rounded pixel) and a closed row has none; no `.season-side` is displayed; no horizontal overflow | set `--season-top-height` to 44px below 768px |
| X3 | `e2e/season.estate.tablet.spec.ts` (new) | on both tablet viewports: the string 44px high, the page's content 40px lower than with the layer off, no horizontal overflow (the parasol is not asserted: below 1440px the sidebar is a sheet the tablet does not open) | set the summer's wide height to 34px |
| X4 | December's suites (`e2e/season.natale*`), every existing suite, `npm run mobile:census`, `npm run mobile:budget` | green and unchanged | — |

## 7. Guided verification (WORKFLOW.md § 2)

A. `npx tsc --noEmit`, `npm run lint`, Vitest under the three zones, `npx knip`, `npm run build`. Detached:
`npm run perf:build`, `npm run perf:serve`, `npm run perf:budget -- --dist=.next-perf --serve-url=http://localhost:3200` — no route more than 0.1 KB gz of JavaScript
above the starting commit, the summer's module a chunk no route loads first, the root CSS larger by this spec's
rules alone (before and after in the session's notes and in `doc/guide/velocita.md` § Il budget);
`npm run mobile:census -- --email=census@example.com` and `npm run mobile:budget`: green, with no entry moved.
B. `npx playwright test e2e/season e2e/theme e2e/shell.boot e2e/settings e2e/overview`, headless, in the app's
Terminal panel. C. **The comp, side by side**: a throwaway Playwright script on the fixtures, the clock on 15
August and the layer worn, opens the Panoramica at 1440 in Default and in every costume the repo has that day,
light and dark, beside `comp/14-estate-default.html` (and `-notturno`, `-vetrata` where those costumes exist),
then `comp/14-estate-tavola.html` card by card; then EVERY dashboard page at 1440, at 768 and at 390, looking
for a thing that lies over a word, a figure or a control of what is above its tile — the list, with its
screenshots, is shown to the owner as it is; then at 390 the first screen of every composed page with the layer
on and off, side by side (decision 112 accepts the 17px). D. The impeccable detector on the Panoramica and on
Impostazioni with the layer on. E. A print preview of the Panoramica, an email preview, the PDF export, the
landing and `/login` on 15 August with the layer worn: nothing of it; the Panoramica on 15 December: Natale as
before, compared with a screenshot taken on the starting commit. F. **The owner, in production after the PR to
`main`**: in August he sees it by itself; in any other month he sets his device's date to 15 August (the layer
follows the device's clock), looks on his desktop and his phone, and puts the date back. G. Throwaway scripts
deleted; processes stopped by PID.

## 8. Putting it into service

No rules, no index, no migration, no environment variable, no new stored field: the one switch governs both
layers.

## 9. Documentation

- `doc/guide/temi-stagioni.md` (the seasonal layer's guide) — «Estate»: its month, its three things, the
  pennant's three turns and one origin, the turn of the things by the cell's place, the heights (44px, 29px); §
  Files gains `components/seasons/estate.tsx`; «Suites to run» gains `e2e/season.estate*`; blind spots: a
  pennant's tilt is fixed (two degrees off its cord at the grid's narrowest), a tile with less than 12px above it
  carries its thing over its neighbour's last pixels, tiles that are siblings with no cell wear one thing, the
  reading names the shell alone.
- `doc/guide/velocita.md` — § Il budget: one line with the root CSS's gz size before and after.
- `doc/guide/e2e-playwright.md` — `CHUNK_SIGNATURES.seasonEstate` beside the other signatures.
- `Draft Release Temp.md` — prepended: «Ad agosto la dashboard si veste d'estate: bandierine in cima alla
  pagina, una conchiglia, una barchetta o una stella marina sulle tessere, un ombrellone nella barra laterale;
  si spengono in Impostazioni › Aspetto.»
- DESIGN.md — by hand, before and after shown in the PR: in The Season Rule, «a colour of their own only for
  what has one in the world (snow)» becomes «(snow, sand, a shell, a paper boat, a starfish)», and «a string at
  the top of the page» gains «— lights in December, pennants in August —».
- README.md — the seasonal layer's line names both months.
- CLAUDE.md — the Themes line; «Latest» replaced.
- `doc/esperienza/README.md` § 6 — the row of 69 to `implemented`.

## 10. Declared out of scope

- «Cambia tema ogni mese» (ESP-70).
- A third season, a layer for a single day, a date range other than the month (decision 94).
- A thing on a closed row, on a dialog, on the string; a wave that moves, a sun that turns, a sound.
- A pennant whose tilt follows the swag's real width (a measure in JavaScript for two degrees).
- Moving a thing on one page by a rule of that page: what § 7.C finds is the owner's to judge.

## 11. The prompt that implements it

```
Ciao, in questa sessione vorrei implementare la spec doc/esperienza/ESP-69-temi-strato-di-stagione-estate.md

Contesto, prima di toccare qualsiasi file (le regole del repo cambiano il modo di lavorare):
- Leggi WORKFLOW.md (regole di sessione e di collaudo; l'ultima sezione dice come si
  applicano in questo repo)
- Leggi AGENTS.md (pattern, convenzioni, gotcha)
- CLAUDE.md (l'indice: che cos'è e dove sta ogni cosa, lo stato corrente) è già nel
  contesto: usalo per trovare la guida giusta
- Leggi la spec per intero e l'indice della serie doc/esperienza/README.md (decisioni, contratti
  condivisi, regole della serie)
- Leggi doc/guide/temi-stagioni.md (lo strato di stagione), doc/guide/velocita.md (§ Il budget),
  doc/guide/e2e-playwright.md (`wearSeason`, `CHUNK_SIGNATURES`) e DESIGN.md → The Season Rule; apri i
  quattro comp (doc/esperienza/comp/14-estate-default.html, -notturno, -vetrata, -tavola) e rileggi il
  codice dello strato (`contexts/ColorThemeContext.tsx` § The seasonal layer,
  `components/seasons/natale.tsx`, la sezione «Season layer» di `app/globals.css`): questa spec aggiunge
  una stagione al suo meccanismo e non ne cambia nulla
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

Tre cose PRIMA di scrivere codice. Uno: controlla che la spec che precede questa nell'ordine sia
implementata e ritirata (la sua riga non è più nell'indice § 6 e il ritiro è nel git log di develop) e che
`components/seasons/natale.tsx`, `components/layout/SeasonLayer.tsx` e la sezione «Season layer» di
`app/globals.css` esistano: se manca qualcosa, fermati e dimmelo. Due: misura il punto di partenza — `npm
run perf:build`, `npm run perf:serve` e `npm run perf:budget -- --dist=.next-perf
--serve-url=http://localhost:3200` sul commit di partenza, e la dimensione gz del CSS radice — e
tieni il file; fai uno screenshot della Panoramica a 1440 con l'orologio al 15 dicembre e lo strato
acceso: è il Natale di partenza, che alla fine deve essere identico. Tre: le suite
`e2e/season.natale*` devono essere verdi sul codice di partenza.

Implementa la spec così com'è scritta, nell'ordine: il nome e il mese (§ 4.1) con U1; il caricatore
(§ 4.2) e il modulo (§ 4.3) con U2 e U5; le regole nella sezione «Season layer» (§ 4.4) con U3; la
lettura di Aspetto (§ 4.5) con U4; la firma del chunk (§ 4.6) e X1, X2, X3; poi le suite di Natale, la corsa intera, il
censimento e i budget (X4), la misura del § 7.A, il giro di TUTTE le pagine del § 7.C (l'elenco
delle cose finite sopra una parola me lo mostri com'è, con gli screenshot), i documenti del § 9
(DESIGN.md a mano, prima/dopo) e la riga 69 di doc/esperienza/README.md § 6 a `implemented`. OGNI
test del § 6 va visto rosso con la sua mutazione prima di tenerlo; l'intera suite gira sotto
TZ=Europe/Rome, nel fuso della macchina e sotto TZ=UTC. Il codice e i tre data URI sono scritti
nella spec: copiali interi, non riscriverli.

Nessun modello si chiama in questa sessione.

Fermati e chiedimi se: una regola di Natale o del filo deve cambiare perché l'estate funzioni; una
rotta cresce di più di 0,1 KB gz o il modulo dell'estate entra nel primo caricamento; in agosto
parte la richiesta del modulo di Natale; una bandierina esce dal suo riquadro o non pende dal filo a
una larghezza della griglia; una cosa sulle tessere copre una parola, una cifra o un controllo (non
spostarla con una regola di pagina: mostramela); il Natale del 15 dicembre non è identico allo
screenshot di partenza.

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

Model: **Sonnet 5.5**, effort **medium** — one more season on a mechanism that exists: a name, a
module, its rules, written in the dossier.
Estimated size: M (1 new source file, 4 touched, `app/globals.css` gains seven rules and a keyframes,
5 Vitest files extended, 3 new E2E files and a line in `e2e/chunkProbe.ts`, 7 documents).
