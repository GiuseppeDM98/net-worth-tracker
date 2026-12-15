# ESP-68 — Temi: the seasonal layer, and «Natale»

> Series `doc/esperienza/` (index: [README.md](README.md)). Depends on ESP-39 (the theme's module as the home of
> an on-demand store, `chartPaint` in `lib/constants/themeCostume.ts`), on ESP-23 (the preferences' service behind
> `import()`: `loadUserPreferences`) and on ESP-38 (the second script in `<head>`, Aspetto's «App» tile). Written on 2026-12-06; every `file:line`
> is cited @ a17ae44d. Decisions **77**, **78**, **94** (a layer over every theme, switched on by the Italian
> month, with a switch per person), **106** (the comp, whole: [comp/13-natale-default.html](comp/13-natale-default.html),
> [comp/13-natale-notturno.html](comp/13-natale-notturno.html), [comp/13-natale-vetrata.html](comp/13-natale-vetrata.html),
> [comp/13-natale-tavola.html](comp/13-natale-tavola.html)) and **112** (below 768px the string is two-thirds its
> size). ESP-69 adds «Estate» on this mechanism.

## 1. The problem today (evidence on the code)

- **Nothing in the app follows the calendar.** A theme is what the person picked and nothing else:
  `contexts/ColorThemeContext.tsx:65-84` reads and writes one key, `COLOR_THEME_STORAGE_KEY`, and the script in
  `<head>` (`lib/constants/colorTheme.ts:80-92`, inlined at `app/layout.tsx:112`) sets `data-theme` and
  `data-costume` only.
- **The person's preferences hold two fields.** `UserPreferences` is `{ colorTheme?, primiPassiHidden? }`
  (`lib/services/userPreferencesService.ts › UserPreferences`; the second since 2026-12-15, the Panoramica's
  «Nascondi»); `firestore.rules:276-280` lets the owner of `userPreferences/{uid}` write any field, so a third one
  needs no rule (never the demo: `ownerCanWrite` refuses
  its token's claim `demo` since 2026-12-07).
- **The shell has the three places and none is drawn on.** `<main id="page-main">` is the page's scroller, with
  16px of padding and 20px from `desktop:` (`app/dashboard/layout.tsx:90-97`); every page tile is a
  `section[data-tile]` (`components/ui/tile.tsx:193`, `:282`), and a closed row of a phone's composition is the
  same element with Radix's `data-state="closed"` (`Collapsible asChild`, `:192`); the sidebar's navigation is a
  flex column that ends where its last group ends (`components/layout/Sidebar.tsx:158-194`).
- **Every measure the repo takes runs on an emulator build** (`NEXT_PUBLIC_USE_FIREBASE_EMULATOR=true`:
  `package.json:21`, `:38`, `scripts/e2eBuild.mjs:36`) and 123 spec files import
  `test` from `@playwright/test` directly, with no shared fixture: a layer that switched itself on in December
  would move the first screen under the census, the budgets and the neutrality baseline for a month.

## 2. Goal and acceptance criteria

1. In December (Italian clock), for a person who has not turned the switch off, the dashboard wears «Natale» over
   whatever theme is on: a string of lights at the top of the page whose bulbs take the theme's chart colours, a
   drift of snow on the top edge of every open page tile, a fir in the sidebar's empty stretch. Proof: X1, § 7.C.
2. Colours, faces, charts, figures and words do not change; no dialog, dropdown, email, PDF, print, landing or
   access page wears it. Proof: U4, X1, § 7.E.
3. Below 768px the string is two-thirds its size — the page's content starts 11px lower than without the layer —
   and neither the fir nor a closed row's drift exists. Proof: X2.
4. The string's height is reserved before the first paint and its module's arrival moves nothing. Proof: U2, X1.
5. A switch «Decorazioni di stagione» in Impostazioni › Aspetto turns the layers off and on, for the person, on
   every device. Proof: U5, U6, X1.
6. On an emulator build the layer is off until an account asks for it: every existing suite, the census and the
   budgets read the same in any month. Proof: U1, X4, § 7.A.
7. The lights breathe by opacity alone and stand still under reduced motion; the snow never falls. Proof: U4.
8. No route's first load grows by more than 0.4 KB gz of JavaScript; the layer's module is fetched in its month
   only, by who wears it. Proof: § 7.A.

## 3. Decisions

**Owner's.** 77, 78, 94, 106; **112** (2026-12-06): on a phone the string at the top is two-thirds its size — he
chose it over the comp's full size (about 30px of the first screen) and over no string at all.

**Adopted, reversible.**
- The layer is ON for a person who never touched the switch (decision 78: «switched on by the date, with a switch
  to turn it off»), and OFF by default on an emulator build: the suites, the census and the benchmarks are the
  same in every month, and the season's own specs turn it on for their account.
- The switch is stored like the theme: `userPreferences/{uid}.seasonalLayer` (a boolean, absent = the default)
  and the key `seasonal-layer` (`'on'` / `'off'`) in `localStorage`, which the `<head>` script reads.
- The month is the device's instant read on the Italian clock (`Intl`, `Europe/Rome`), in the `<head>` script and
  in the store alike: 1 December 00:00 in Italy to 31 December 23:59. A tab left open across that midnight takes
  the layer at its next render or load.
- A closed row carries no drift: it is 52px high, and a drift on each would lie on the row above. The drift is on
  an open tile — plain, or a row once opened.
- The drift sits left on a tile and, mirrored, right on a tile whose parent is an even child of its own parent
  (`:nth-child(even) > [data-tile]`): the comp alternates by the tile's index, which the page's cells do not give.
- The string is thirty-two swags laid in a grid that shows as many as fit (`auto-fill`), each between 118px and
  about 138px wide (79px and up below 768px): the wire stretches, the bulbs keep their shape. Beyond a page
  3 776px wide the string ends short.
- The fir stands only when the sidebar's stretch is at least 164px high and 150px wide (a container query): not
  in the icon rail, not when the navigation fills the column, never below 1440px.
- The season's constants live in `lib/constants/colorTheme.ts`, not in a module of their own: the root layout and
  the client store already share that module, and a new one shared by both risks a new shared chunk (the lesson
  of `CostumeScopeContext`, `contexts/ColorThemeContext.tsx:133-138`).
- The snow's white and its cold edge are the layer's only colours of its own; they are literals in
  `components/seasons/natale.tsx` and in the drift's data URI, which no scan of `components/costumes/` reads.
- The switch's words: «Decorazioni di stagione»; the tile's label «Stagione».
- A phone held sideways is 768px wide or more and takes the full string: decision 112 is written on the width, as every breakpoint of the shell is.
- Under Vitest the layer is off too: the build's default is ON there (no emulator variable), so `__tests__/domSetup.ts` stores `'off'` under `seasonal-layer` before each test and the suites that render `ColorThemeProvider` read the same in every month; a test that wants the layer stores `'on'`.
- The layer has a guide of its own, `doc/guide/temi-stagioni.md`: `temi.md` is at its ~500 lines since the costumes (decision 114 split it once already), and keeps a stub.

**Overturned.** Nothing.

## 4. Solution

### 4.1 `lib/constants/colorTheme.ts` — the season's names, month, key and script

After `COLOR_THEME_INIT_SCRIPT`:

```ts
// ─── The seasonal layer ──────────────────────────────────────────────────────
// A LAYER over whatever theme is on (DESIGN.md → The Season Rule): it changes no token. Here for the reason
// the theme's own constants are: the root layout inlines the script below from a Server Component.

export const SEASONS = ['natale'] as const;
export type Season = (typeof SEASONS)[number];

/** The Italian month each layer lies over the app, from its first day to its last. */
export const SEASON_MONTH: Record<Season, number> = { natale: 12 };

export const SEASON_ATTRIBUTE = 'data-season';
/** `'on'` or `'off'`; absent = the build's default. */
export const SEASON_STORAGE_KEY = 'seasonal-layer';

/**
 * A person who never touched the switch sees the layers — except on a build that talks to the emulators (the
 * suites, the census, the benchmarks), where a layer is off until an account asks for it: a measure taken in
 * December must equal one taken in March.
 */
export const SEASON_DEFAULT_ON = process.env.NEXT_PUBLIC_USE_FIREBASE_EMULATOR !== 'true';

const ITALY_MONTH = new Intl.DateTimeFormat('en-US', { timeZone: 'Europe/Rome', month: 'numeric' });

/** The Italian calendar month of an instant, 1–12: `getItalyMonth` without its date library, for the shell. */
export function italyMonthOf(date: Date): number {
  return Number(ITALY_MONTH.format(date));
}

export function seasonOfMonth(month: number): Season | null {
  return SEASONS.find((season) => SEASON_MONTH[season] === month) ?? null;
}

/** The switch as stored: `'on'` and `'off'` win, anything else is the build's default. */
export function isSeasonEnabled(stored: string | null, defaultOn: boolean = SEASON_DEFAULT_ON): boolean {
  if (stored === 'on') return true;
  if (stored === 'off') return false;
  return defaultOn;
}

/** The layer to wear at an instant, or `null`. */
export function resolveSeason(now: Date, stored: string | null, defaultOn: boolean = SEASON_DEFAULT_ON): Season | null {
  return isSeasonEnabled(stored, defaultOn) ? seasonOfMonth(italyMonthOf(now)) : null;
}

/**
 * The script for `<head>`: `data-season` on `<html>` before the first paint, so the page reserves the string's
 * height and nothing moves when the layer's module arrives. The same rule as `resolveSeason`, spelled without a
 * module; a storage that throws wears no layer. Exported for the VM test.
 */
export function buildSeasonInitScript(seasonMonths: Readonly<Record<string, number>>, defaultOn: boolean): string {
  return (
    '(function(){try{' +
    `var s=localStorage.getItem(${JSON.stringify(SEASON_STORAGE_KEY)});` +
    `if(s==='off'||(s!=='on'&&!${defaultOn}))return;` +
    "var m=Number(new Intl.DateTimeFormat('en-US',{timeZone:'Europe/Rome',month:'numeric'}).format(new Date()));" +
    `var t=${JSON.stringify(seasonMonths)};` +
    `for(var k in t)if(t[k]===m)document.documentElement.setAttribute(${JSON.stringify(SEASON_ATTRIBUTE)},k)` +
    '}catch(e){}})()'
  );
}

export const SEASON_INIT_SCRIPT = buildSeasonInitScript(SEASON_MONTH, SEASON_DEFAULT_ON);
```

`app/layout.tsx`: a `<script dangerouslySetInnerHTML={{ __html: SEASON_INIT_SCRIPT }} />` right after the
theme's (line 112 @ a17ae44d), in `<head>`, and before the capture of the install offer (`INSTALL_PROMPT_CAPTURE_SCRIPT`, there since the installable app): the order is theme, season, capture — the two the first paint reads, then the one that only listens. `suppressHydrationWarning` on `<html>` already covers the attribute.

### 4.2 `lib/constants/themeCostume.ts` — what a layer draws

```ts
import type { ComponentType } from 'react';

/** What a seasonal layer draws with React: fetched with `import()` only in its month (ColorThemeContext). */
export interface SeasonParts {
  /** One swag of the string at the top of the page; the shell repeats it. `index` staggers colours and delays. */
  Swag: ComponentType<{ index: number }>;
  /** The drawing in the sidebar's empty stretch, on a 132 × 148 box. */
  Side: ComponentType;
}

/** The swags the shell lays out; the grid shows as many as fit the page. */
export const SEASON_SWAGS = 32;
```

### 4.3 `lib/services/userPreferencesService.ts`

`UserPreferences` gains `/** The seasonal layers: absent = the build's default (lib/constants/colorTheme.ts). */
seasonalLayer?: boolean;`.

### 4.4 `contexts/ColorThemeContext.tsx` — the switch, the season, the parts

After the costume's on-demand stores (the parts' and the icons', made by `createCostumeStore`, whose keys are `ColorTheme`: the season keeps a store of its own):

```ts
// ─── The seasonal layer ──────────────────────────────────────────────────────
//
// Which layer lies over the theme now: the Italian month and the person's switch, read through an external
// store like the theme — the server knows neither the reader's date nor their storage. The layer's drawings
// are a module per season (components/seasons/<name>.tsx), fetched in its month only.

const seasonListeners = new Set<() => void>();

function subscribeSeason(listener: () => void): () => void {
  seasonListeners.add(listener);
  return () => {
    seasonListeners.delete(listener);
  };
}

/** The switch as the device holds it; a storage that throws wears no layer, as the `<head>` script decides. */
function readSeasonSwitch(): boolean {
  try {
    return isSeasonEnabled(localStorage.getItem(SEASON_STORAGE_KEY));
  } catch {
    return false;
  }
}

/** The layer worn now: the rule U1 holds (`resolveSeason`), on the device's instant and key. */
const readSeason = (): Season | null => {
  try {
    return resolveSeason(new Date(), localStorage.getItem(SEASON_STORAGE_KEY));
  } catch {
    return null;
  }
};
const readServerSeason = (): Season | null => null;
const readServerSeasonSwitch = (): boolean => SEASON_DEFAULT_ON;

function applySeasonAttribute(season: Season | null) {
  const root = document.documentElement;
  if (season) root.setAttribute(SEASON_ATTRIBUTE, season);
  else root.removeAttribute(SEASON_ATTRIBUTE);
}

/** Persists the switch and applies it to the document at once — before React re-renders. */
function writeSeasonSwitch(on: boolean) {
  localStorage.setItem(SEASON_STORAGE_KEY, on ? 'on' : 'off');
  applySeasonAttribute(readSeason());
  seasonListeners.forEach((listener) => listener());
}

const SEASON_LOADERS: Record<Season, () => Promise<{ default: SeasonParts }>> = {
  natale: () => import('@/components/seasons/natale'),
};

const loadedSeasons = new Map<Season, SeasonParts>();
const pendingSeasons = new Map<Season, Promise<void>>();

/** Fetches a layer's drawings once. A failed fetch is forgotten, so the next call tries again: the reserved
 *  height stays empty meanwhile, and a missing ornament is not an error to show. */
export function loadSeason(season: Season): Promise<void> {
  if (loadedSeasons.has(season)) return Promise.resolve();
  let pending = pendingSeasons.get(season);
  if (!pending) {
    pending = SEASON_LOADERS[season]().then(
      (module) => {
        loadedSeasons.set(season, module.default);
        seasonListeners.forEach((listener) => listener());
      },
      () => {
        pendingSeasons.delete(season);
      },
    );
    pendingSeasons.set(season, pending);
  }
  return pending;
}

/** The seasons that have drawings to fetch — the registry's, held equal by a test. */
export const SEASON_LOADER_NAMES = Object.keys(SEASON_LOADERS) as Season[];
```

`ColorThemeContextType` gains `season: Season | null`, `seasonEnabled: boolean`,
`setSeasonEnabled: (on: boolean) => void` (defaults `null`, `SEASON_DEFAULT_ON`, a no-op). In the provider:

```ts
  const season = useSyncExternalStore(subscribeSeason, readSeason, readServerSeason);
  const seasonEnabled = useSyncExternalStore(subscribeSeason, readSeasonSwitch, readServerSeasonSwitch);

  // The attribute the `<head>` script set, kept in step; the layer's drawings, fetched in its month.
  useEffect(() => {
    applySeasonAttribute(season);
    if (season) void loadSeason(season);
  }, [season]);
```

the Firestore sync (line 103 @ a17ae44d; it reads the service through `loadUserPreferences()` since Firestore left the root) gains, beside the theme's line,
`if (typeof prefs.seasonalLayer === 'boolean') writeSeasonSwitch(prefs.seasonalLayer);` — a preference without
the field leaves the device's key alone — and the provider declares

```ts
  function setSeasonEnabled(on: boolean) {
    writeSeasonSwitch(on);
    // The demo's switch stays on this device, as its theme does: the rules refuse its write (since 2026-12-07).
    if (user && !isDemoUid(user.uid)) {
      // The service arrives on demand, as for the theme's write: a static import puts Firestore back in the root.
      void loadUserPreferences().then(({ setUserPreferences }) => setUserPreferences(user.uid, { seasonalLayer: on }));
    }
  }
```

(`loadUserPreferences` is the module's `() => import('@/lib/services/userPreferencesService')`, which the theme's sync and write already use.)

After `useCostumeParts`:

```ts
/** The layer's drawings in its month, for who wears it; `null` out of season and while they load. */
export function useSeasonParts(): SeasonParts | null {
  const { season } = useColorTheme();
  return useSyncExternalStore(
    subscribeSeason,
    () => (season ? loadedSeasons.get(season) ?? null : null),
    () => null,
  );
}
```

### 4.5 `components/layout/SeasonLayer.tsx` (new)

```tsx
'use client';

import { useSeasonParts } from '@/contexts/ColorThemeContext';
import { SEASON_SWAGS } from '@/lib/constants/themeCostume';

const SWAG_INDEXES = Array.from({ length: SEASON_SWAGS }, (_, index) => index);

/**
 * The string at the top of the page (DESIGN.md → The Season Rule). The box is always in the DOM and shown by
 * `data-season` alone, so the page reserves its height before the layer's module arrives; the swags fill it.
 * Decoration: hidden from the reader, never a tab stop.
 */
export function SeasonTop() {
  const parts = useSeasonParts();
  return (
    <div className="season-top" aria-hidden="true">
      {parts && SWAG_INDEXES.map((index) => <parts.Swag key={index} index={index} />)}
    </div>
  );
}

/** The drawing in the sidebar's empty stretch: shown only when the stretch can hold it (a container query). */
export function SeasonSide() {
  const parts = useSeasonParts();
  return (
    <div className="season-side" aria-hidden="true">
      {parts && <parts.Side />}
    </div>
  );
}
```

`app/dashboard/layout.tsx`: `<SeasonTop />` is `<main>`'s first child, before `<ProtectedRoute>` (line 103).
`components/layout/Sidebar.tsx`: `<SeasonSide />` is `SidebarContent`'s last child (before line 194).

### 4.6 `components/seasons/natale.tsx` (new)

```tsx
/** The Christmas layer's drawings (DESIGN.md → The Season Rule): a swag of lights, and the fir. */
import { chartPaint, type SeasonParts } from '@/lib/constants/themeCostume';

/** The snow's white and its cold edge: the layer's only colours of its own. */
const SNOW = 'oklch(0.972 0.014 235)';
const SNOW_EDGE = 'oklch(0.74 0.04 240)';

const BULB_AT = [0.2, 0.4, 0.6, 0.8] as const;
/** The chart slots the bulbs take in turn. */
const BULB_SLOTS = [1, 3, 2, 5, 4] as const;
/** The wire: a quadratic from (0, 1) to (100, 1) with its control point at (50, 27), on a 100 × 34 box — 13 units of sag at its middle (y = 14). */
const wireY = (at: number) => 1 + 2 * (1 - at) * at * 26;

function Swag({ index }: { index: number }) {
  return (
    <div className="season-swag">
      <svg viewBox="0 0 100 34" preserveAspectRatio="none" className="absolute inset-0 h-full w-full" fill="none" focusable="false">
        <path d="M0 1Q50 27 100 1" stroke="currentColor" strokeWidth={1.2} opacity={0.55} vectorEffect="non-scaling-stroke" />
      </svg>
      {BULB_AT.map((at, place) => {
        const bulb = index * BULB_AT.length + place;
        return (
          <svg
            key={at}
            className="season-bulb"
            viewBox="-4 0 8 13"
            style={{ left: `${at * 100}%`, top: `${(wireY(at) / 34) * 100}%`, animationDelay: `${((bulb * 7) % 10) * -0.42}s` }}
            focusable="false"
          >
            <path d="M0 0.5v2.6" stroke="currentColor" strokeWidth={2.2} opacity={0.6} />
            <path d="M0 3c2.7 0 3.6 2.4 3.6 4.4c0 2.5-1.6 4.4-3.6 4.4s-3.6-1.9-3.6-4.4c0-2 .9-4.4 3.6-4.4z" fill={chartPaint(BULB_SLOTS[bulb % BULB_SLOTS.length])} />
          </svg>
        );
      })}
    </div>
  );
}

/** The fir, in the sidebar's own ink; the star and the baubles take the chart slots. */
function Side() {
  return (
    <svg width={132} height={148} viewBox="0 0 132 148" fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" focusable="false">
      <g opacity={0.72}>
        <path d="M66 22L46 52h10L36 82h12L26 114h80L84 82h12L76 52h10z" />
        <path d="M60 114v14h12v-14" />
      </g>
      <path d="M66 6l2.6 6.4 6.9.5-5.3 4.4 1.7 6.7L66 20.3 60.1 24l1.7-6.7-5.3-4.4 6.9-.5z" fill={chartPaint(3)} stroke="none" />
      <g stroke="none">
        <circle cx={58} cy={46} r={3.2} fill={chartPaint(5)} />
        <circle cx={76} cy={64} r={3.2} fill={chartPaint(1)} />
        <circle cx={52} cy={74} r={3.2} fill={chartPaint(2)} />
        <circle cx={68} cy={92} r={3.2} fill={chartPaint(5)} />
        <circle cx={46} cy={102} r={3.2} fill={chartPaint(3)} />
        <circle cx={88} cy={100} r={3.2} fill={chartPaint(4)} />
      </g>
      <g fill={SNOW} stroke={SNOW_EDGE} strokeWidth={1}>
        <path d="M47 52c3-3.5 6-1.5 9-3.5s5 1.5 8-.5 5-.5 7 1.5l5 2.5z" />
        <path d="M37 82c4-4 8-1.5 12-4s7 2 11-.5 8 .5 11 1.5 9 .5 13 3z" />
        <path d="M8 132c12-7 26-8 40-5 12-5 30-5 42 0 12-3 24-2 34 5z" />
      </g>
      <g stroke={SNOW_EDGE} strokeWidth={1.2}>
        <path d="M18 30v8M14 34h8M15.2 31.2l5.6 5.6M20.8 31.2l-5.6 5.6" />
        <path d="M110 48v7M106.5 51.5h7M107.5 49l5 5M112.5 49l-5 5" />
        <path d="M100 14v5M97.5 16.5h5" />
        <path d="M26 66v5M23.5 68.5h5" />
      </g>
    </svg>
  );
}

const parts: SeasonParts = { Swag, Side };

export default parts;
```

The paths are the comp's (`comp/13-natale-tavola.html`), number for number.

### 4.7 `app/globals.css` — the section «Season layer»

After the costume section's closing banner (line 1102):

```css
/* ─── Season layer (DESIGN.md → The Season Rule) ── */
/* A layer over whatever theme is on, in its Italian month, for who keeps the switch on
   (doc/guide/temi-stagioni.md). `data-season` on <html> is its one gate: it declares no theme token and paints no
   surface. Three things: the string at the top of the page, one thing on the top edge of an open page tile, a
   drawing in the sidebar's empty stretch. Screen only; below 768px the string is two-thirds its size. */
.season-top,
.season-side {
  display: none;
}
@keyframes season-bulb {
  0%, 100% { opacity: 1; }
  50% { opacity: 0.38; }
}
/* Below the utilities, so a tile that is `sticky` or `absolute` keeps its own position — and is a containing
   block all the same. */
@layer base {
  html[data-season] #page-main [data-tile]:not([data-state='closed']) {
    position: relative;
  }
}
@media screen {
  html[data-season] {
    --season-scale: 0.667;
    --season-top-gap: 4px;
  }
  html[data-season='natale'] {
    --season-top-height: 23px;
  }
  @media (width >= 768px) {
    html[data-season] {
      --season-scale: 1;
      --season-top-gap: 12px;
    }
    html[data-season='natale'] {
      --season-top-height: 34px;
    }
  }

  /* The string: a row of swags, as many as fit; the rest fall into rows of no height. The negative margins
     cancel <main>'s padding (1rem, 1.25rem from `desktop:`), so the string hangs from the page's top edge. */
  html[data-season] .season-top {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(calc(118px * var(--season-scale)), 1fr));
    grid-template-rows: var(--season-top-height);
    grid-auto-rows: 0;
    height: var(--season-top-height);
    margin: -1rem -1rem var(--season-top-gap);
    overflow: hidden;
    color: var(--foreground);
    pointer-events: none;
  }
  @media (width >= 1440px) {
    html[data-season] .season-top {
      margin: -1.25rem -1.25rem var(--season-top-gap);
    }
  }
  html[data-season] .season-swag {
    position: relative;
    min-width: 0;
  }
  /* A swag that cannot fit is not drawn — and so does not animate. */
  @media (width < 1100px) {
    html[data-season] .season-swag:nth-child(n + 11) { display: none; }
  }
  @media (width >= 1100px) and (width < 1800px) {
    html[data-season] .season-swag:nth-child(n + 16) { display: none; }
  }
  @media (width >= 1800px) and (width < 2700px) {
    html[data-season] .season-swag:nth-child(n + 23) { display: none; }
  }
  html[data-season] .season-bulb {
    position: absolute;
    width: calc(8px * var(--season-scale));
    height: calc(13px * var(--season-scale));
    translate: -50% 0;
  }
  @media (prefers-reduced-motion: no-preference) {
    html[data-season='natale'] .season-bulb {
      animation: season-bulb 4.2s ease-in-out infinite;
    }
  }

  /* Natale: a drift of snow on the top edge of an open page tile — left, and mirrored on the right in turn. */
  html[data-season='natale'] #page-main [data-tile]:not([data-state='closed'])::before {
    content: '';
    position: absolute;
    top: -8px;
    left: 18px;
    width: 42%;
    max-width: 230px;
    height: 11px;
    background: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 200 13' preserveAspectRatio='none'%3E%3Cpath d='M0 13C3 6 14 3 26 6.5C33 .8 52 .5 61 5.5C71 1.5 92 2 101 6.5C112 2.5 131 3 139 7.5C151 4.5 168 5.5 177 8.5C187 7 196 9.5 200 13Z' fill='oklch(0.972 0.014 235)' stroke='oklch(0.74 0.04 240)' stroke-width='1' vector-effect='non-scaling-stroke'/%3E%3C/svg%3E") 0 0 / 100% 100% no-repeat;
    pointer-events: none;
  }
  html[data-season='natale'] #page-main :nth-child(even) > [data-tile]:not([data-state='closed'])::before {
    left: auto;
    right: 20px;
    width: 34%;
    scale: -1 1;
  }

  /* The sidebar's drawing: the stretch takes what the navigation leaves, and shows the drawing only when it
     can hold it — not in the icon rail (too narrow), not when the navigation fills the column. */
  @media (width >= 1440px) {
    html[data-season] .season-side {
      display: flex;
      flex: 1 1 0;
      min-height: 0;
      align-items: center;
      justify-content: center;
      overflow: hidden;
      container-type: size;
      color: var(--sidebar-foreground);
      pointer-events: none;
    }
    html[data-season] .season-side > svg {
      display: none;
    }
    @container (min-height: 164px) and (min-width: 150px) {
      html[data-season] .season-side > svg {
        display: block;
      }
    }
  }
}
/* ─── End of season layer ── */
```

On a phone the page's content starts at 23 + 4 = 27px from the top of `<main>` in place of 16: 11px lower
(decision 112). From 768px it starts at 34 + 12 = 46px, as the comp draws it.

### 4.8 Impostazioni › Aspetto

`lib/utils/settingsNarrative.ts` gains

```ts
/** Aspetto's «Stagione» tile: the switch, and the layer that is on today. */
export function describeSeasonLayer(enabled: boolean, season: Season | null): Narrative {
  if (!enabled) return [prose('Decorazioni spente: il tema resta com\'è tutto l\'anno.')];
  if (season === 'natale') return [prose('Natale è acceso fino al 31 dicembre: luci in cima alla pagina e neve sulle tessere.')];
  return [prose('Accese: a dicembre arrivano da sole le decorazioni di Natale.')];
}
```

(`import type { Season } from '@/lib/constants/colorTheme'`; `prose` is the module's own helper.) In
`components/settings/tabs/AspettoTab.tsx`, after the «Tema colori» cell, the tab's last in the source (it closes at line 118 @ a17ae44d; since the «App» tile that cell sits on the right over two rows, so from `desktop:` «Stagione» falls in the left column under «Modalità» and «App»):

```tsx
      {/* Stagione — the seasonal layers' switch, synced on the account */}
      <div className={cn(TILE_CELL_CLASS, 'desktop:col-span-4')}>
        <Tile eyebrow="Stagione" aside="tutti i dispositivi" reading={describeSeasonLayer(seasonEnabled, season)}>
          <label className="mt-3.5 flex min-h-11 items-center justify-between gap-3 text-[13px] font-medium">
            Decorazioni di stagione
            <Switch checked={seasonEnabled} onCheckedChange={setSeasonEnabled} />
          </label>
          <div className="mt-auto border-t border-border pt-3 text-[11px] leading-[1.45] text-muted-foreground">
            Uno strato sopra il tema, nel suo mese: colori, grafici e cifre non cambiano. La scelta si salva da sola
            sull&apos;account.
          </div>
        </Tile>
      </div>
```

with `const { colorTheme, setColorTheme, season, seasonEnabled, setSeasonEnabled } = useColorTheme();` and
`Switch` from `@/components/ui/switch`. Like the theme, the switch saves itself and marks no tab; the file's header says so: «both choices save themselves (the mode through next-themes, per device; the theme through `ColorThemeContext`, on the account)» becomes «the three choices save themselves (the mode through next-themes, per device; the theme and the seasonal layers' switch through `ColorThemeContext`, on the account)», the sentence on the «App» tile kept.

### 4.9 The E2E helper — `e2e/seasonLayer.ts` (new)

`wearSeason(page, uid, instant)`: reads `userPreferences/{uid}` on the emulator, PATCHes `seasonalLayer: true`
with an `updateMask` (the pattern of `e2e/themeEgeo.ts:16-33`), adds a `page.addInitScript` that writes `'on'`
under `seasonal-layer` ONLY when the key is absent — so the `<head>` script reserves the string on the first
paint of an emulator build, and a switch turned off in Aspetto survives X1's reload —, calls
`page.clock.setFixedTime(instant)` (the call `e2e/mobile-composition.hof.mobile.spec.ts:50` already uses) and
returns a function that puts the document back; a spec calls it in `try`/`finally`. The instant of the specs is `2026-12-15T12:00:00+01:00`.

## 5. Constraints and traps

- **The labels of this series never enter the code** (index rule 2).
- **The layer declares no theme token.** The only custom properties of its section start with `--season-`; a
  colour of a drawing is `currentColor`, a chart slot, or one of the snow's two literals.
- **`#page-main` scopes the tile rule**: a dialog, a dropdown and a sheet are portalled outside `<main>`, so none
  wears a drift. Never widen the selector to `[data-tile]` alone.
- **The tile's `position: relative` sits in `@layer base`**: unlayered, it would beat a `sticky` or `absolute`
  utility on a tile. Nothing else of the section is layered.
- **`SEASON_DEFAULT_ON` is a build-time constant** (`NEXT_PUBLIC_…` is inlined): the script in `<head>` and the
  store must agree on it, so both read the one export. A test that needs the layer passes `defaultOn` or stores
  `'on'`; none sets the environment variable.
- **The store's snapshot is a primitive** (`'natale'` or `null`, a boolean): `useSyncExternalStore` compares by
  identity, and a new object per read loops. `new Date()` is read inside the snapshot on purpose — it is how a
  tab crosses midnight — and never in a render.
- **`italyMonthOf` is not `getItalyMonth`**: the context must not import `lib/utils/dateHelpers.ts` (its date
  library would enter every route's first load). U1 holds the two equal.
- **The string is before `<ProtectedRoute>`**: it is there during the auth wait too, so the skeleton and the page
  start at the same height. It is inside `<main>`, so the page scene (`viewTransitionName: 'page-main'`) carries
  it and the sticky phone header (`components/layout/PageHeader.tsx:50-53`) scrolls over it unchanged.
- **Hidden swags must be `display: none`**, not clipped: a clipped bulb still animates. The three `nth-child`
  limits are above the widest page of their range (10 below 1100px, 15 below 1800px, 22 below 2700px).
- **The costume section's scan** (`__tests__/themeCostume.test.ts:63-80`) reads what is between its two banners
  and, outside them, only declarations that read `var(--costume-`: the season's section is after the closing
  banner and reads none.
- **Print**: everything but the two `display: none` and the keyframes is inside `@media screen`; the book's print
  shell (`app/globals.css:1237-1241`) needs no line.
- **The demo account and a shared account** follow the theme's path: the switch is the viewer's (`user.uid`). A
  co-owner writes their own `userPreferences/{uid}`, one call per gesture; in demo the setter writes nothing
  (`isDemoUid`, as `setColorTheme` since 2026-12-07; the rules refuse the demo's write through `ownerCanWrite`),
  so the switch stays on the visitor's device and one visitor's choice never reaches the next.
- **The preferences' service stays behind `import()`** (`loadUserPreferences`): a static import of
  `userPreferencesService` in the context puts Firestore back in every route's first load;
  `__tests__/firestoreOffTheRoot.test.ts` holds it and is in § 7.A's Vitest run.
- **Vitest is not an emulator build**: `SEASON_DEFAULT_ON` is `true` there, so `__tests__/domSetup.ts` stores
  `'off'` under `seasonal-layer` before each test (§ 3); U3, U5 and U6 store `'on'` themselves where they want
  the layer.
- **`position: relative` on every open tile** moves the containing block of an `absolute` descendant that
  today hangs from an ancestor outside the tile: § 7.C reads every composed page with the layer on and off.

## 6. Tests per level (each with the mutation that proves it)

| # | File | Asserts | Mutation that must turn it red |
| --- | --- | --- | --- |
| U1 | `__tests__/season.test.ts` (new) | `italyMonthOf` equals `getItalyMonth` on `2026-11-30T23:30:00Z` (12), `2026-12-31T23:30:00Z` (1), `2026-07-31T22:30:00Z` (8), `2026-08-31T21:59:00Z` (8), `2026-03-15T12:00:00Z` (3); `seasonOfMonth(12)` is `'natale'`, every other month `null`; `isSeasonEnabled`: `'on'` true and `'off'` false under both defaults, `null` and `'x'` the default; `resolveSeason` in December: `'natale'` with `null` + default on, `null` with `'off'`, `null` with `null` + default off, `'natale'` with `'on'` + default off | read the month with `date.getUTCMonth() + 1` |
| U2 | `__tests__/season.test.ts` | the script run in a VM (`runInNewContext`, as `__tests__/colorTheme.test.ts:31`) with a `Date` fixed on 15 December: sets `data-season="natale"` for a `null` key and default on, for `'on'` and default off; sets nothing for `'off'`, for a `null` key and default off, on 15 March, and when `localStorage.getItem` throws | drop `s!=='on'&&` from the script |
| U3 | `__tests__/seasonLayer.test.tsx` (new, `dom`) | `SeasonTop` without parts: an empty `.season-top[aria-hidden="true"]`; with Natale's parts: thirty-two `.season-swag`, four `.season-bulb` each, the fills `var(--chart-1)`, `-3`, `-2`, `-5`, `-4` in that order along the string, no element with a `tabindex` or a role; `SeasonSide`: one `svg` of 132 × 148 with six baubles | read the slot as `BULB_SLOTS[place]` |
| U4 | `__tests__/themeSeason.test.ts` (new) | the section between «Season layer» and «End of season layer»: every style rule's selector but the reset's starts with `html[data-season` (the frames of `@keyframes season-bulb` are not style rules); the only custom properties declared start with `--season-`; no `var(--costume-`; every `animation:` is inside `(prefers-reduced-motion: no-preference)`; every rule but the reset, the keyframes and the `@layer base` rule is inside `@media screen`; the tile rules name `#page-main` and `:not([data-state='closed'])`; the phone's height (23px) is two-thirds of the wide one (34px) to the pixel | move the bulb's `animation` out of the reduced-motion block |
| U5 | `__tests__/aspettoTab.test.tsx` (extended; the file renders the real provider) | the tile «Stagione»: a switch named «Decorazioni di stagione», unchecked with the key `'off'` and checked with `'on'`; a click on the checked switch writes `'off'` under `seasonal-layer` | pass `!seasonEnabled` to `checked` |
| U5b | `__tests__/settingsNarrative.test.ts` (extended) | the three readings of `describeSeasonLayer`: off, on in December, on in any other month | drop the `'natale'` branch |
| U6 | `__tests__/seasonStore.test.tsx` (new, `dom`) | with the clock on 15 December (`vi.setSystemTime`) and the key `'on'`: the provider gives `season` `'natale'`, sets the attribute and calls the loader once; `setSeasonEnabled(false)` writes `'off'`, removes the attribute and calls `setUserPreferences(uid, { seasonalLayer: false })` (awaited with `waitFor`: the service arrives by `import()`); a synced `seasonalLayer: true` writes `'on'`; a preference without the field leaves the key alone; on 15 March the season is `null` and no loader runs; `SEASON_LOADER_NAMES` equals `SEASONS` | write the preference without the key (`writeSeasonSwitch` removed from the setter) |
| X1 | `e2e/season.natale.spec.ts` (new) | at 1440 × 1200 on 15 December with the layer worn: `html[data-season="natale"]`; `.season-top` 34px high at the top of `<main>` with at least nine swags shown; the first tile's `::before` has a background image and a top of −8px; a dialog opened from the page has no `::before` content; the fir is shown, and hidden at 1440 × 700; `layoutShiftSince` 0 while the layer's chunk — known by `CHUNK_SIGNATURES.seasonNatale`, new in `e2e/chunkProbe.ts` (the fir's path `M66 22L46 52h10L36 82h12L26 114h80L84 82h12L76 52h10z`, which no other source file holds; module `components/seasons/natale.tsx`; held by `__tests__/chunkSignatures.test.ts`) — is held and then released; under `emulateMedia({ media: 'print' })` the string is `display: none` and the tile's `::before` has no content; the switch turned off in Aspetto removes all three and a reload keeps them off; on 15 March nothing is there | remove `<SeasonTop />` from the layout |
| X2 | `e2e/season.natale.mobile.spec.ts` (new) | at 390: `.season-top` 23px high; the page header's top is 11px lower than in the same page with the layer off; a closed row has no `::before` content and an opened one has; no `.season-side` is displayed; a bulb's box is 5 × 9px, to the rounded pixel (`--season-scale`); no horizontal overflow | set `--season-top-height` to 34px below 768px |
| X3 | `e2e/season.natale.tablet.spec.ts` (new) | on both tablet viewports: the string 34px high, the page's content 30px lower than with the layer off, no horizontal overflow (the fir is not asserted: below 1440px the sidebar is a sheet the tablet does not open) | set `--season-top-height` to 23px from 768px |
| X4 | every existing suite, `npm run mobile:census`, `npm run mobile:budget` | green and unchanged: on an emulator build no account wears the layer | — (the default under the emulators is what they prove) |

## 7. Guided verification (WORKFLOW.md § 2)

A. `npx tsc --noEmit`, `npm run lint`, Vitest under the three zones, `npx knip`, `npm run build`. Detached:
`npm run perf:build`, `npm run perf:serve`, `npm run perf:budget -- --dist=.next-perf --serve-url=http://localhost:3200` — no route more than 0.4 KB gz of JavaScript
above the starting commit, the layer's module a chunk no route loads first, the root CSS larger by the section
alone (before and after in the session's notes and in `doc/guide/velocita.md` § Il budget); `npm run mobile:census
-- --email=census@example.com` and `npm run mobile:budget`: green, with no entry moved. B. `npx playwright test
e2e/season e2e/theme e2e/shell.boot e2e/settings e2e/overview`, headless, in the app's Terminal panel. C. **The
comp, side by side**: a throwaway Playwright script on the fixtures, the clock on 15 December and the layer
worn, opens the Panoramica at 1440 in Default and in every costume the repo has that day, light and dark, beside
`comp/13-natale-default.html` (and `-notturno`, `-vetrata` where those costumes exist), then `comp/13-natale-tavola.html`
card by card; then every composed page at 1440 and at 390 with the layer on and off, side by side: an element that moved by more than the string's height is an `absolute` descendant that lost its containing block, and stops the session; at 390 the first screen of each — the
list of pages whose first open tile ends below the fold with the layer on is shown to the owner as it is
(decision 112 accepts the 11px). D. The impeccable detector on the Panoramica and on Impostazioni with the layer
on. E. A print preview of the Panoramica and of the Consulente's book, an email preview, the PDF export, the
landing and `/login` on 15 December with the layer worn: nothing of it. F. **The owner, in production after the
PR to `main`**: in December he sees it by itself on his desktop and his phone; in any other month he sets his
device's date to 15 December (the layer follows the device's clock), looks, turns the switch off and on, and
puts the date back. G. Throwaway scripts deleted; processes stopped by PID.

## 8. Putting it into service

No rules (`userPreferences/{uid}` already takes any field of its owner), no index, no migration, no environment
variable. Nobody's stored theme changes; a person who wants no layer turns the switch off once.

## 9. Documentation

- `doc/guide/temi-stagioni.md` (new) — the seasonal layer: the gate (`data-season`), the three places, the month
  and the switch (the key, the field, the default and why it is off under the emulators and under Vitest), the
  module per season, what a layer may never do; § Files; «Suites to run»: `season`, `seasonLayer`, `seasonStore`,
  `themeSeason`, `e2e/season.natale*`; § Per-page blind spots: a tab open across the month's midnight, a page
  wider than 3 776px, a tile inside a box that clips its overflow shows the drift's lower edge only, the fir
  needs 164px of empty sidebar, a phone held sideways takes the full string, in demo the switch is per device
  (nothing is written for the demo), and a device that has never stored the switch wears the layer on its first paint in December even
  when the account turned it off elsewhere — the string leaves, and the page rises by its height, when the
  account's preference arrives after sign-in.
- `doc/guide/temi.md` — a three-line stub § «Lo strato di stagione» that points to the new guide; AGENTS.md § 3
  — the guide's stub line.
- `doc/guide/shell.md` — `<main>`'s first child and the sidebar's last: what they are, that they are empty and
  hidden out of season.
- `doc/guide/impostazioni.md` — Aspetto: a third control that saves itself and marks no tab.
- `doc/guide/e2e-playwright.md` — «the layer is off on an emulator build»; `wearSeason`; `CHUNK_SIGNATURES.seasonNatale`.
- `Draft Release Temp.md` — prepended: «A dicembre la dashboard si veste di Natale: luci in cima alla pagina,
  neve sulle tessere, un abete nella barra laterale; si spengono in Impostazioni › Aspetto, «Decorazioni di
  stagione».»
- `doc/guide/velocita.md` — § Il budget: one line with the root CSS's gz size before and after the section; §
  Registro dei tetti alzati: a ceiling raised, if one is, with its row.
- DESIGN.md — by hand, before and after shown in the PR. A new named rule after The Costume Rule: «**The Season
  Rule.** A season is a LAYER over whatever theme is on, in its Italian month, for who keeps the switch on: a
  string at the top of the page, one small thing on the top edge of an open page tile, a drawing in the
  sidebar's empty stretch. It declares no token and changes no colour, face, chart, figure or word; its drawings
  take the theme's chart colours and its ink, and a colour of their own only for what has one in the world
  (snow). Never inside a dialog, a dropdown, an email, the PDF, a print, the landing or the access pages. Only
  opacity or a small rotation moves, never under reduced motion; nothing falls, nothing crosses the page. Below
  768px the string is two-thirds its size and the sidebar's drawing does not exist.»
- README.md — the themes' paragraph: one line on the seasonal layer and its switch.
- CLAUDE.md — the Themes line; «Latest» replaced.
- `doc/esperienza/README.md` § 6 — the row of 68 to `implemented`.

## 10. Declared out of scope

- «Estate» (ESP-69) and «Cambia tema ogni mese» (ESP-70).
- Snow that falls, a sound, a countdown, a greeting: the layer is three still ornaments and a breath of light.
- A layer on the landing, the access pages, the emails or the PDF.
- A date range other than the month (decision 94 replaced 85 and 86), or a layer chosen by hand out of season.
- A drift on a closed row, on a dialog, on a tile inside a dropdown.

## 11. The prompt that implements it

```
Ciao, in questa sessione vorrei implementare la spec doc/esperienza/ESP-68-temi-strato-di-stagione-natale.md

Contesto, prima di toccare qualsiasi file (le regole del repo cambiano il modo di lavorare):
- Leggi WORKFLOW.md (regole di sessione e di collaudo; l'ultima sezione dice come si
  applicano in questo repo)
- Leggi AGENTS.md (pattern, convenzioni, gotcha)
- CLAUDE.md (l'indice: che cos'è e dove sta ogni cosa, lo stato corrente) è già nel
  contesto: usalo per trovare la guida giusta
- Leggi la spec per intero e l'indice della serie doc/esperienza/README.md (decisioni, contratti
  condivisi, regole della serie)
- Leggi doc/guide/temi.md (§ Il costume: lo strato NON è un costume, ma vive accanto alle sue
  regole; la guida dello strato, doc/guide/temi-stagioni.md, la crei tu: § 9), doc/guide/shell.md,
  doc/guide/impostazioni.md (Aspetto: ciò che si salva da solo), doc/guide/velocita.md (§ Il budget,
  § Registro dei tetti alzati), doc/guide/prima-schermata.md, doc/guide/e2e-playwright.md e
  DESIGN.md → The Costume Rule; apri i quattro comp (doc/esperienza/comp/13-natale-default.html,
  -notturno, -vetrata, -tavola)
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
implementata e ritirata (la sua riga non è più nell'indice § 6 e il ritiro è nel git log di develop), che
`chartPaint` sia esportata da `lib/constants/themeCostume.ts` e che `contexts/ColorThemeContext.tsx` carichi
il servizio delle preferenze con `loadUserPreferences`: se manca qualcosa, fermati e dimmelo. Due: misura il
punto di partenza — `npm run perf:build`, `npm run perf:serve` e `npm run perf:budget -- --dist=.next-perf
--serve-url=http://localhost:3200` sul commit di partenza, la dimensione gz del CSS radice, `npm run
mobile:census -- --email=census@example.com` e `npm run mobile:budget` — e tieni i file. Tre: la corsa E2E intera
deve essere verde sul codice di partenza prima che tu tocchi `app/globals.css` o
`app/dashboard/layout.tsx`.

Implementa la spec così com'è scritta, nell'ordine: le costanti e lo script (§ 4.1) con U1 e U2; il
tipo `SeasonParts` e il campo della preferenza (§ 4.2, § 4.3); lo store, l'interruttore e il
caricatore (§ 4.4) con U6; i due componenti della shell e il loro posto (§ 4.5) e il modulo di
Natale (§ 4.6) con U3; la sezione «Season layer» di `app/globals.css` (§ 4.7) con U4; la tessera
«Stagione» di Aspetto (§ 4.8) con U5 e U5b; l'helper E2E (§ 4.9) e X1, X2, X3; poi la corsa intera, il
censimento e i budget (X4), la misura del § 7.A, il confronto coi comp del § 7.C, i documenti del §
9 (DESIGN.md a mano, prima/dopo: The Season Rule col testo del § 9) e la riga 68 di
doc/esperienza/README.md § 6 a `implemented`. OGNI test del § 6 va visto rosso con la sua mutazione
prima di tenerlo; l'intera suite gira sotto TZ=Europe/Rome, nel fuso della macchina e sotto TZ=UTC.
Il codice è scritto nella spec: copialo, non riscriverlo; un valore che ti sembra sbagliato me lo
dici, non lo ritocchi.

Nessun modello si chiama in questa sessione.

Fermati e chiedimi se: nasce un chunk condiviso nuovo, o una rotta cresce di più di 0,4 KB gz, o il
modulo di Natale entra nel primo caricamento di una rotta; una suite esistente, il censimento o un
budget si muove (su una build degli emulatori lo strato deve essere spento: se si muove, il default
non è quello della spec); `layoutShiftSince` è sopra 0 all'arrivo del modulo; una tessera perde la
sua posizione (`sticky`, `absolute`) per via del `position: relative` dello strato, o un elemento assoluto
dentro una tessera si sposta con lo strato acceso; la neve finisce
sopra una parola o una cifra in una pagina; lo strato compare in una finestra di dialogo, in una
stampa, in un'email, nella landing o nelle pagine d'accesso; il confronto coi comp mostra una
differenza che non è tra le scelte adottate del § 3.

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

Model: **Opus 5.5**, effort **medium** — a new shared contract in the shell (a pre-paint attribute,
a store, a lazy module, a section of the root CSS) that must leave every measure of the repo where
it was.
Estimated size: L (2 new source files, 10 touched (`__tests__/domSetup.ts` among them), `app/globals.css` gains one section, 4 new Vitest
files and 2 extended, 3 new E2E files, a helper and a line in `e2e/chunkProbe.ts`, 11 documents).
