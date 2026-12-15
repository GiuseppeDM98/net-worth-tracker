# ESP-39 — Temi: the costume on demand, and a contract wide enough for twelve

> Series `doc/esperienza/` (index: [README.md](README.md)). The first spec of point 4 (the themes): every later
> theme spec (40–70) reads what this one writes. Depends on ESP-22 (a green base). Written on 2026-12-05; every
> `file:line` is cited @ a17ae44d. Decisions **76, 79, 80, 81, 92** (twelve costumes beside Default), **95, 100**
> (emblems in two tones, with a filled pane), **139** (a shape for the buttons and the sidebar's rows) and the
> twelve approved comps in [`comp/`](comp/). No theme is added
> here: Egeo and Orbita render as they do today.

## 1. The problem today (evidence on the code)

- **A costume's drawings ship to everyone.** `THEME_EMBLEMS` (`lib/constants/themeCostume.ts:157`) holds Egeo's
  twelve arts and Orbita's planet as constants of a module `components/ui/theme-costume.tsx:12` imports
  statically: they sit in the shared chunks of every dashboard route, read or not. Twelve costumes × (twelve
  emblems, a piece on the Panoramica, two drawings, a chart dress, ~105 icons) cannot follow that road.
- **The contract cannot say what the approved comps show.** `COSTUME_SCOPE_PROPERTIES`
  (`lib/constants/themeCostume.ts:14`, 23 names) has ONE radius for a tile (`--radius-2xl`: Notturno's leaf is
  `18px 6px 18px 6px`, Vetrata's arch `14px 14px 2px 2px`), no border of the tile's own (Vetrata's lead is
  2.5px), a heading that is never italic and never lit (Erbario, Neon), no initial (Mastro), and an eyebrow that
  borrows the heading's face at 10px upper-case (`components/ui/tile.tsx:75`; `app/globals.css:1032`) — five
  comps give the eyebrow a companion face, Notturno a lower-case italic at 18px.
- **An emblem is a stroke in one of three tones** (`EmblemShape`, `themeCostume.ts:66`; `EMBLEM_TONE_COLOR`, 83):
  no fill, no second colour of the costume's own. Orbita's twelve emblems are two-tone, Vetrata's carry a pane.
- **Four files name the themes by hand** and turn red, or go stale, at every theme added:
  `__tests__/colorTheme.test.ts:103-117` (egeo, orbita, cyberpunk), `__tests__/aspettoTab.test.tsx:42-46`
  (`toHaveLength(8)`, «Colore 8 di 8: Orbita»), `e2e/themeCostume.ts:8,13` (`COSTUMES`, `COSTUME_FACE`),
  `e2e/shellBoot.ts:15` (`NON_DEFAULT_THEME = 'cyberpunk'`, a palette theme that decision 104 makes a costume).

## 2. Goal and acceptance criteria

1. A costume's React parts live in ONE module per costume, fetched only by who wears it; `THEME_EMBLEMS` leaves
   the shared chunks. Proof: U2, X1, phase A (`perf:budget`: no route grows by more than 0.3 KB gz).
2. The emblem's box is held from the first client render of a costume theme: the page's label does not move when
   the art arrives. Proof: U3, X1.
3. The contract has the twenty-one new properties of §§ 4.1 and 4.5, each with an «off» value, a gated rule (the button radius: a `var()` with today's value as its fallback) and its line in the
   print reset; Egeo and Orbita declare them at today's values and paint as today. Proof: U1, X2, phase C.
4. An emblem is JSX whose paint is a scope token, never a literal; a second tone, `--costume-accent`, and a fill
   are available. Proof: U2, U4.
5. No test and no helper names a theme by hand where the registry can say it. Proof: U5, X3.

## 3. Decisions

**Owner's.** 76, 79, 80, 81, 92, 95, 100, 139; the comps approved whole (91, 95–105).

**Adopted, reversible.**
(a) One lazy module per costume, `components/costumes/<id>.tsx`, default-exporting its `CostumeParts`; the
loaders and the store live in `contexts/ColorThemeContext.tsx`, the module every page already loads (a module of
their own cut a shared chunk on 2026-11-21: +0,8 KB gz on every route). The provider is in the root layout: who
wears a costume fetches its parts on the public pages too, where no emblem shows — the dashboard that follows
finds them ready.
(b) An emblem's art is JSX (`body`), its hand (width, caps, joins) the module's, its paint a scope token.
(c) While the parts load the emblem's box is empty and already sized: nothing shifts, nothing is announced.
(d) A failed fetch of the parts leaves the costume's CSS dress and an empty box; the next theme change or mount
tries again. No message: an ornament carries no meaning.
(e) A tile's shape is a property of its own, `--costume-tile-radius`; `--radius-2xl` stays one length (rows,
frames and the census read it).
(f) The Two-Font Rule gains «and at most ONE companion face for the eyebrows»: five approved comps carry one.
(g) `--costume-accent` is the second tone of a costume's drawings (off: `var(--primary)`).
(h) The initial is the heading's `::first-letter`; a headline that opens on a figure shows that digit as its
initial, in Geist Mono (the rule sets no family).
(i) The shape of a button and of a sidebar row is a property of the scope, `--costume-control-button-radius`
(decision 139), read like the other three control radii: through a `var()` whose fallback is today's value.

**Overturned.** `EmblemShape`, `EMBLEM_TONE_COLOR`, `THEME_EMBLEMS` and the three-argument `resolveEmblem` are
deleted; `COSTUME_FACE` (`e2e/themeCostume.ts`) is deleted (its ten assertions read the face from the page).

## 4. Solution

### 4.1 `lib/constants/themeCostume.ts`

The list gains twenty-one names after `'--costume-tile-shadow'`, `'--costume-heading-size'`,
`'--costume-eyebrow-weight'`, `'--costume-control-chip-radius'` and `'--costume-page-generated-fill'`, in this
order (forty-four in all):

```ts
  '--costume-tile-shadow',
  '--costume-tile-radius',
  '--costume-tile-border-width',
  '--costume-tile-border-color',
  // …the five --costume-heading-* of today…
  '--costume-heading-style',
  '--costume-heading-shadow',
  '--costume-heading-initial-float',
  '--costume-heading-initial-size',
  '--costume-heading-initial-leading',
  '--costume-heading-initial-padding',
  '--costume-heading-initial-color',
  '--costume-eyebrow-color',
  '--costume-eyebrow-weight',
  '--costume-eyebrow-font',
  '--costume-eyebrow-size',
  '--costume-eyebrow-tracking',
  '--costume-eyebrow-case',
  '--costume-eyebrow-style',
  '--costume-eyebrow-shadow',
  '--costume-header-label-size',
  '--costume-shell-eyebrow-size',
  '--costume-wordmark-size',
  // …band, glow, the frame, pill and chip radii…
  '--costume-control-button-radius',
  // …the switch, the generated fill…
  '--costume-accent',
```

Beside `COSTUME_PILL_RADIUS_CLASS`:

```ts
/** `rounded-md` unless a costume shapes its buttons and its sidebar rows (decision 139). Same computed value as today. */
export const COSTUME_BUTTON_RADIUS_CLASS = 'rounded-[var(--costume-control-button-radius,calc(var(--radius)_-_2px))]';
```

`components/ui/button.tsx` reads it in place of `rounded-md` in its base class (8) and in the size variants that
repeat it (25–29); `components/layout/Sidebar.tsx` in place of its four `rounded-md` (66, 126, 137, 233). A caller
that passes a radius of its own (`rounded-full`) still wins through `cn()`.

The emblem types and the map (lines 64–187) are replaced by what follows; the `import type { ColorTheme }` of
line 7 leaves the file (nothing else read it) and the `react` import below takes its place at the top:

```ts
import type { ReactNode, SVGProps } from 'react';

/** An emblem's drawing on its own box; `body` is JSX whose paint is a scope token, never a literal. */
export interface EmblemArt {
  viewBox: string;
  body: ReactNode;
}

/** The scope tokens a costume's drawing may paint with (The Data Owns Color Rule). */
export const COSTUME_PAINT = {
  ornament: 'var(--costume-ornament)',
  accent: 'var(--costume-accent)',
  eyebrow: 'var(--costume-eyebrow-color)',
  primary: 'var(--primary)',
  primaryForeground: 'var(--primary-foreground)',
  foreground: 'var(--foreground)',
  muted: 'var(--muted-foreground)',
  background: 'var(--background)',
  card: 'var(--card)',
  border: 'var(--border)',
  positive: 'var(--positive)',
  destructive: 'var(--destructive)',
} as const;

/** A chart slot's colour, for a drawing that shows the classes (The Data Owns Color Rule). */
export const chartPaint = (slot: 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9): string => `var(--chart-${slot})`;

/** A paint at an alpha: the token mixed with nothing, so it follows the theme and the mode. */
export const paintAt = (paint: string, percent: number): string => `color-mix(in oklch, ${paint} ${percent}%, transparent)`;

export interface CostumeEmblems {
  /** The hand of every emblem: width, caps, joins, never a colour. */
  hand: Pick<SVGProps<SVGSVGElement>, 'strokeWidth' | 'strokeLinecap' | 'strokeLinejoin' | 'shapeRendering' | 'style'>;
  /** The mark of a page without its own. */
  fallback: EmblemArt;
  pages: Partial<Record<EmblemPage, EmblemArt>>;
}

/** What a costume draws with React: fetched with `import()` only by who wears it (ColorThemeContext). */
export interface CostumeParts {
  emblems: CostumeEmblems;
}

/** The art beside a page's name: the page's own over the costume's; none while the parts load. */
export function resolveEmblem(parts: CostumeParts | null, page: EmblemPage | undefined): EmblemArt | null {
  if (!parts) return null;
  return (page && parts.emblems.pages[page]) || parts.emblems.fallback;
}
```

`import type` only: the module stays safe on the server and in the node tests. `EmblemPage` is unchanged.

### 4.2 `components/costumes/egeo.tsx`, `components/costumes/orbita.tsx` (new)

Today's arts, moved as they are: every `d` string of `themeCostume.ts:92–142` goes into Egeo's module, the
planet (148–149) into Orbita's.

```tsx
/** Egeo's parts (DESIGN.md → The Costume Rule): a mark per page, one stroked ornament on the 22 × 22 box. */
import type { CostumeParts, EmblemArt } from '@/lib/constants/themeCostume';

const mark = (d: string): EmblemArt => ({ viewBox: '0 0 22 22', body: <path d={d} /> });

const parts: CostumeParts = {
  emblems: {
    hand: { strokeWidth: 1.6, strokeLinecap: 'round', strokeLinejoin: 'round' },
    /** A pediment on four columns: the Panoramica, and any page without its own. */
    fallback: mark('M2 8 L11 2 L20 8 M4 8 V18 M8 8 V18 M14 8 V18 M18 8 V18 M2 20 H20'),
    pages: {
      patrimonio: mark(/* the amphora */),
      // cashflow, analisi, rendimenti, storico, allocazione, fire, hall-of-fame, assistente, impostazioni:
      // each `mark(<today's d>)`, with today's one-line comment naming the object.
      previdenza: { viewBox: '0 0 22 22', body: <><circle cx={11} cy={11} r={8} /><circle cx={11} cy={11} r={3} /></> },
    },
  },
};

export default parts;
```

```tsx
/** Orbita's parts: a planet with a tilted ring on every page. */
import { COSTUME_PAINT, type CostumeParts } from '@/lib/constants/themeCostume';

const parts: CostumeParts = {
  emblems: {
    hand: { strokeWidth: 1.6, strokeLinecap: 'round', strokeLinejoin: 'round' },
    fallback: {
      viewBox: '0 0 22 22',
      body: (
        <>
          <circle cx={11} cy={11} r={5} stroke={COSTUME_PAINT.primary} />
          <ellipse cx={11} cy={11} rx={10} ry={3.6} transform="rotate(-24 11 11)" stroke={COSTUME_PAINT.accent} strokeWidth={1.3} />
        </>
      ),
    },
    pages: {},
  },
};

export default parts;
```

### 4.3 `contexts/ColorThemeContext.tsx`

After `applyThemeAttribute`:

```ts
// ─── A costume's React parts, on demand ──────────────────────────────────────
//
// One module per costume (components/costumes/<id>.tsx), fetched only by who wears it. The loaders and the
// store live HERE for the reason `CostumeScopeContext` does: a module of their own in the shared graph cuts a
// new shared chunk on every route.

/** A store of lazily fetched parts over a set of loaders: each fetched once; a failed fetch is forgotten, so
 *  the next call tries again. A factory, so a test builds one on loaders of its own. */
export function createCostumeStore<T>(loaders: Partial<Record<ColorTheme, () => Promise<{ default: T }>>>) {
  const loaded = new Map<ColorTheme, T>();
  const pending = new Map<ColorTheme, Promise<void>>();
  const listeners = new Set<() => void>();
  return {
    themes: Object.keys(loaders) as ColorTheme[],
    get: (theme: ColorTheme): T | null => loaded.get(theme) ?? null,
    subscribe(listener: () => void): () => void {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    load(theme: ColorTheme): Promise<void> {
      const loader = loaders[theme];
      if (!loader || loaded.has(theme)) return Promise.resolve();
      let fetching = pending.get(theme);
      if (!fetching) {
        fetching = loader().then(
          (module) => {
            loaded.set(theme, module.default);
            listeners.forEach((listener) => listener());
          },
          () => {
            pending.delete(theme);
          },
        );
        pending.set(theme, fetching);
      }
      return fetching;
    },
  };
}

const COSTUME_LOADERS: Partial<Record<ColorTheme, () => Promise<{ default: CostumeParts }>>> = {
  egeo: () => import('@/components/costumes/egeo'),
  orbita: () => import('@/components/costumes/orbita'),
};

const costumeStore = createCostumeStore(COSTUME_LOADERS);

/** Fetches a costume's parts once: the CSS dress does not depend on it, and an ornament that is missing is not
 *  an error to show. */
export const loadCostume = (theme: ColorTheme): Promise<void> => costumeStore.load(theme);

/** The themes that have parts to fetch — the registry's costume themes, held equal by a test. */
export const COSTUME_LOADER_THEMES = costumeStore.themes;
```

`writeStoredTheme` calls `void loadCostume(theme);` right after `applyThemeAttribute(theme)`; the provider's
attribute effect becomes

```ts
  useEffect(() => {
    applyThemeAttribute(colorTheme);
    void loadCostume(colorTheme);
  }, [colorTheme]);
```

and, after `useThemeCostume`:

```ts
/** The active costume's parts where one may be worn; `null` out of scope, in a palette theme and while they load. */
export function useCostumeParts(): CostumeParts | null {
  const inScope = useCostumeScope();
  const { colorTheme } = useColorTheme();
  const parts = useSyncExternalStore(
    costumeStore.subscribe,
    () => costumeStore.get(colorTheme),
    () => null,
  );
  return inScope ? parts : null;
}
```

(`import type { CostumeParts } from '@/lib/constants/themeCostume'`.)

### 4.4 `components/ui/theme-costume.tsx`

```tsx
import { useCostumeParts, useThemeCostume } from '@/contexts/ColorThemeContext';
import { COSTUME_PAINT, resolveEmblem, type CostumeEmblems, type EmblemArt, type EmblemPage } from '@/lib/constants/themeCostume';

/** An emblem's art: decorative, hidden from the reader, painted with the scope's tokens. */
export function EmblemSvg({ art, hand, size }: { art: EmblemArt; hand: CostumeEmblems['hand']; size: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox={art.viewBox}
      aria-hidden="true"
      focusable="false"
      fill="none"
      stroke={COSTUME_PAINT.ornament}
      {...hand}
      // Never on paper: the print reset is CSS and cannot reach a React mark.
      className="shrink-0 self-center print:hidden"
    >
      {art.body}
    </svg>
  );
}

/** The emblem's box while its art is on the way: sized, empty, so the label beside it never moves. */
function EmblemBox({ size }: { size: number }) {
  return <span aria-hidden="true" className="shrink-0 self-center print:hidden" style={{ width: size, height: size }} />;
}

/** The active costume's emblem for a page; its empty box while the parts load; nothing in a palette theme or out of scope. */
export function ThemeEmblem({ page, size }: { page?: EmblemPage; size: number }) {
  const costume = useThemeCostume();
  const parts = useCostumeParts();
  if (!costume) return null;
  const art = resolveEmblem(parts, page);
  return art && parts ? <EmblemSvg art={art} hand={parts.emblems.hand} size={size} /> : <EmblemBox size={size} />;
}

/** A heading with the emblem before it; without a costume the heading alone, the DOM of a palette theme. */
export function ThemeEmblemLead({ page, size, children }: { page?: EmblemPage; size: number; children: ReactNode }) {
  const costume = useThemeCostume();
  if (!costume) return <>{children}</>;
  // A `div`: it wraps an `h1`.
  return (
    <div className="flex min-w-0 items-center gap-2">
      <ThemeEmblem page={page} size={size} />
      {children}
    </div>
  );
}
```

`useColorTheme` leaves the file's imports. `ThemeHeaderBand` and the re-export of `HeadingText` are unchanged.

### 4.5 `app/globals.css`

**Hooks.** `components/layout/PageHeader.tsx:80`: the label's `<p>` gains the class `costume-header-label`
(through the `cn()` already there). No other markup changes: `.costume-shell-eyebrow`, `.costume-wordmark`,
`.costume-heading`, `.tile-eyebrow`, `[data-tile]` and `[data-costume-frame]` exist.

**Gated rules**, before the closing banner (the heading and the eyebrow rules of lines 1020–1036 gain their new
lines in place):

```css
/* A tile's own shape and border: `--radius-2xl` stays one length (rows, frames, the census). A generated tile
   keeps the AI accent's border; a drawer keeps its two top corners. */
[data-costume] [data-costume-scope] [data-tile],
[data-costume] [data-costume-scope][data-slot="dialog-content"][data-costume-frame],
[data-costume] [data-costume-scope][data-slot="alert-dialog-content"][data-costume-frame] {
  border-radius: var(--costume-tile-radius);
}
[data-costume] [data-costume-scope] [data-tile]:not([data-generated]) {
  border-width: var(--costume-tile-border-width);
  border-color: var(--costume-tile-border-color);
}
[data-costume] [data-costume-scope] .costume-heading {
  /* …today's five lines… */
  font-style: var(--costume-heading-style);
  text-shadow: var(--costume-heading-shadow);
}
/* The initial. No font-family: a headline that opens on a figure keeps that digit in Geist Mono. */
[data-costume] [data-costume-scope] .costume-heading::first-letter {
  float: var(--costume-heading-initial-float);
  font-size: var(--costume-heading-initial-size);
  line-height: var(--costume-heading-initial-leading);
  padding: var(--costume-heading-initial-padding);
  color: var(--costume-heading-initial-color);
}
[data-costume] [data-costume-scope] .tile-eyebrow {
  font-family: var(--costume-eyebrow-font);
  font-weight: var(--costume-eyebrow-weight);
  font-size: var(--costume-eyebrow-size);
  letter-spacing: var(--costume-eyebrow-tracking);
  text-transform: var(--costume-eyebrow-case);
  font-style: var(--costume-eyebrow-style);
  text-shadow: var(--costume-eyebrow-shadow);
  font-synthesis: none;
}
/* After `.tile-eyebrow`: the page's label and the shell's group labels are eyebrows at a size of their own, and
   the resource bar's labels keep the tracking they have today. */
[data-costume] [data-costume-scope] .costume-header-label { font-size: var(--costume-header-label-size); }
[data-costume] [data-costume-scope] .costume-shell-eyebrow { font-size: var(--costume-shell-eyebrow-size); }
[data-costume] [data-costume-scope] .costume-resource-label { letter-spacing: 0.12em; }
```

`components/dashboard/overview/ResourceBar.tsx:24`: the `dt` gains the class `costume-resource-label` and loses
the `tracking-[0.12em]` utility, which the unlayered `.tile-eyebrow` rule would now beat.

and the wordmark's rule (1068) gains `font-size: var(--costume-wordmark-size); font-style:
var(--costume-heading-style);`. The existing `.costume-shell-eyebrow { color: … }` rule (1063) stays as it
is; the size is the new rule of the block above, after `.tile-eyebrow`.

**Egeo's and Orbita's light scope blocks** gain, each, today's values:

```css
  --costume-tile-radius: var(--radius-2xl);
  --costume-tile-border-width: 1px;
  --costume-tile-border-color: var(--border);
  --costume-heading-style: normal;
  --costume-heading-shadow: none;
  --costume-heading-initial-float: none;
  --costume-heading-initial-size: 1em;
  --costume-heading-initial-leading: initial;
  --costume-heading-initial-padding: 0;
  --costume-heading-initial-color: initial;
  --costume-eyebrow-font: var(--costume-heading-font);
  --costume-eyebrow-size: 10px;
  --costume-eyebrow-tracking: 0.1em;
  --costume-eyebrow-case: uppercase;
  --costume-eyebrow-style: normal;
  --costume-eyebrow-shadow: none;
  --costume-header-label-size: 10px;
  --costume-shell-eyebrow-size: 10px;
  --costume-wordmark-size: 13px;
  --costume-control-button-radius: initial;
  --costume-accent: var(--primary);            /* Egeo */
  --costume-accent: var(--costume-eyebrow-color); /* Orbita: the amber of its labels, the ring's tone today */
```

`--costume-heading-initial-leading` and `--costume-heading-initial-color` are `initial` when off, never `inherit`:
a CSS-wide keyword in a custom property applies to the property itself, while `initial` makes it
guaranteed-invalid, so the `::first-letter` declaration that reads it is `unset` — inherited, the letter's own
line-height and colour.

**The print reset** (1084) gains the same twenty-one lines with `!important`, at their «off»: the list above with
`--costume-eyebrow-font: var(--font-geist-sans), system-ui, sans-serif` and `--costume-accent: var(--primary)`.

**The «off» table** of the guide (§ 9) is the block above: what a palette theme paints.

### 4.6 The tests that named a theme

- `__tests__/colorTheme.test.ts:103-117` — the two hand-named cases become one loop: every `COSTUME_THEMES`
  member sets both attributes, every other non-default theme the theme alone; lines 45–71 read
  `NON_DEFAULT = COLOR_THEMES.find((theme) => theme !== DEFAULT_COLOR_THEME)!` in place of `'cyberpunk'`.
- `__tests__/aspettoTab.test.tsx:42-46` — the count is `COLOR_THEMES.length`; the last swatch is read from the
  registry (`COLOR_THEMES.at(-1)`, its `name` and `description` from `COLOR_THEME_META`).
- `e2e/themeCostume.ts` — `import { COSTUME_THEMES, type ColorTheme } from '../lib/constants/colorTheme'` (as
  `e2e/themeNeutral.ts:27` imports it); `export const COSTUMES = COSTUME_THEMES; export type Costume =
  ColorTheme;` (`COSTUME_THEMES` is a filtered `ColorTheme[]`: a narrower type cannot be derived from it);
  `COSTUME_FACE` is replaced by

```ts
/** The costume's own face: the verdict headline's first family, a loaded face that is not Geist. */
export async function costumeFaceOf(page: Page): Promise<string> {
  const face = await page.evaluate(async () => {
    await document.fonts.ready;
    const heading = document.querySelector('#page-main .costume-heading');
    const first = heading ? getComputedStyle(heading).fontFamily.split(',')[0].trim() : '';
    return { first, loaded: [...document.fonts].some((font) => font.status === 'loaded' && first.includes(font.family.replace(/"/g, ''))) };
  });
  expect(face.first).not.toMatch(/Geist/);
  expect(face.loaded, face.first).toBe(true);
  return face.first;
}

/** A costume's row of a hand-keyed table of measures; a costume of the registry with no row is a red test. */
export function rowOf<T>(table: Partial<Record<Costume, T>>, costume: Costume): T {
  const row = table[costume];
  if (row === undefined) throw new Error(`no row for ${costume}`);
  return row;
}
```

  Each of the ten assertions on `COSTUME_FACE` (`grep -rn "COSTUME_FACE" e2e`: five in `theme.costume.spec.ts`,
  five in `theme.costume.mobile.spec.ts`; they read the sidebar's group label, a tile's eyebrow, a dialog's
  title, not the verdict) compares its own element's first family with `await costumeFaceOf(page)`. The
  per-costume tables of `e2e/theme.costume{,.mobile,.tablet}.spec.ts` stay hand-keyed — they are measures — and
  become `Partial<Record<Costume, …>>` read through `rowOf`: each later theme spec adds its row, and a missing
  one is a red test, not a `tsc` error.
- `e2e/shellBoot.ts:15` — `const NON_DEFAULT_THEME = COLOR_THEMES.find((theme) => theme !== 'default')!;`
  (the same import). The helper asserts `data-theme` alone, so a costume theme serves it too.
- `__tests__/costumeScope.test.tsx` — the stale header sentence (7, «no theme has one yet») is rewritten: the
  file stubs the registry so the mechanism is tested without a real costume. Its
  `vi.mock('@/lib/constants/themeCostume', …)` (31–41) is deleted: the stubbed costume theme has no loader, so it
  draws its EMPTY box — the case of lines 91–110 asserts, in scope, a `span[aria-hidden="true"]` of 18px and no
  `svg`, out of scope the `h1` alone. The art itself is U3's (Egeo and Orbita, the real modules).

## 5. Constraints and traps

- **The store lives in `ColorThemeContext.tsx`.** Not a new module: measured on 2026-11-21, a module shared by
  the layout, the header and the modal cut a shared chunk (+0,8 KB gz on every route). `components/costumes/*`
  is imported by `import()` only, and only from that file (U2 scans it).
- **`getSnapshot` is keyed by the theme**: after a theme change the previous costume's parts are never drawn
  while the new ones load.
- **Every probe of the emblem waits for the art**: the empty box is a `span`, never an `svg`. `desktopEmblem`
  (`e2e/themeCostume.ts:31`) first awaits `page.locator('#page-main svg[aria-hidden="true"][width="22"]')
  .first().waitFor()`; `e2e/theme.egeo{,.mobile}.spec.ts` and `e2e/theme.orbita{,.mobile}.spec.ts`, which read the
  eyebrow's or the `h1`'s previous sibling, wrap that read in `expect.poll(…).toEqual(…)`;
  `e2e/theme.costume.spec.ts:323` (print) waits for the `svg` before `emulateMedia`; `e2e/theme.costume.hof.spec.ts`
  reads through `desktopEmblem`. In jsdom, `__tests__/costumeScopeEgeo.test.tsx:57` uses `findBy…` after the
  dynamic import resolves.
- **The store never empties**: within one test file a costume fetched by a case stays fetched for the next.
- **A test of the emblem mounts the real provider with the theme in `localStorage`** (doc/guide/temi.md): the
  parts arrive after `await` — `vi.mock('@/components/costumes/egeo', …)` is not needed, the real module loads.
- **Unlayered beats every utility**: the new radius and border rules exclude what a utility must keep
  (`[data-generated]`; the drawer). `--costume-tile-radius` is read bare: every costume declares it.
- **`::first-letter` at «off» is a no-op by value** (`float: none`, `1em`, an invalid `line-height`, `0`, an
  invalid `color`: the two invalid declarations are `unset`); X2 holds
  the headline's box in Egeo and Orbita equal to today's.
- **A new scope property goes in the print reset in the same commit** (U1 fails otherwise).
- **A doc or a comment never quotes a Tailwind class with a placeholder in its value** (temi.md: every page a 500).
- **`PageHeader.tsx` stays without `'use client'` and without hooks.**
- **No dependency. No font is added here. Invented figures only in any screenshot.**

## 6. Tests per level (each with the mutation that proves it)

| # | File | Asserts | Mutation that must turn it red |
| --- | --- | --- | --- |
| U1 | `__tests__/themeCostume.test.ts` (extended; its `describe('resolveEmblem')`, 526–545, and the `resolveEmblem`, `ThemeEmblems` imports leave the file — the new `resolveEmblem(parts, page)` is U2's — and the header's «the emblem case with `resolveEmblem` ignoring `inScope`» is struck) | the list has forty-four names in the order of § 4.1; `COSTUME_BUTTON_RADIUS_CLASS` falls back on `calc(var(--radius)_-_2px)`; every `COSTUME_THEMES` member declares all of them in its light scope block; the print block resets each, `!important`; every selector of the section starts with the gate; the radius rule names `[data-tile]` and the two dialog slots and not the drawer; the border rule excludes `[data-generated]` | drop `--costume-accent` from the print block; drop `:not([data-generated])` |
| U2 | `__tests__/costumeParts.test.ts` (new; it opens with the three mocks of temi.md — `@/lib/firebase/config`, `@/contexts/AuthContext`, `@/lib/services/userPreferencesService` — because `ColorThemeContext` imports them) | `[...COSTUME_LOADER_THEMES].sort()` equals `[...COSTUME_THEMES].sort()`; each costume's parts — `(await import(`../components/costumes/${theme}.tsx`)).default`, for every `COSTUME_LOADER_THEMES` member — have a `fallback` with a `viewBox` and a `body`; `chartPaint(3)` is `'var(--chart-3)'` and `paintAt(COSTUME_PAINT.accent, 40)` is `'color-mix(in oklch, var(--costume-accent) 40%, transparent)'`; `resolveEmblem(null, …)` is `null`, the page's art wins over the fallback; a source scan: no file under `components/costumes/` holds `oklch(`, `#` followed by three or six hex digits, or `rgb(`; no file but `contexts/ColorThemeContext.tsx` imports `components/costumes/` | add a costume to the registry without a loader; paint a path with a literal; swap the arguments of `color-mix` |
| U3 | `__tests__/costumeScopeEgeo.test.tsx`, `costumeScopeOrbita.test.tsx` (rewritten on the new shape) | in the file's FIRST case (named «before the parts arrive»: the store never empties, so no later case can see it), in scope, the header holds a 22px empty `span` and no `svg`; every later case awaits the art (`findAllBy…`, `waitFor`): after the parts resolve the same place holds the temple's `svg` (Orbita: a circle in `var(--primary)`, an ellipse in `var(--costume-accent)`); twelve distinct arts in Egeo; outside the scope neither box nor art; in the default theme the `h1` alone | return `null` from `ThemeEmblem` while the parts load |
| U4 | `__tests__/costumeScope.test.tsx` (extended) | a store built by `createCostumeStore` on `vi.fn` loaders: two `load` calls → one loader call; a loader rejected once → the next `load` calls it again; `get` is `null` before and the parts after, with one listener call; `useCostumeParts` is `null` out of scope and after a change to a theme not yet loaded | keep the rejected promise in `pending` |
| U5 | `__tests__/colorTheme.test.ts`, `__tests__/aspettoTab.test.tsx` (rewritten as § 4.6) | the loops over the registry; a stubbed ninth theme needs no edit | set `orbita`'s `costume` to `null` in `COLOR_THEME_META` (the costume branch of `colorTheme.test.ts`'s loop goes red); render `AspettoTab`'s swatches from `COLOR_THEMES.slice(0, -1)` (the count of `aspettoTab.test.tsx` goes red) |
| X1 | `e2e/theme.costume.spec.ts` (one test more) | Egeo at 1440 on `/dashboard`: the costume's chunk is recognised by its content, under `next dev` and under the production build alike — `page.route('**/_next/static/chunks/**/*.js', …)` fetches each response (`route.fetch()`) and holds the one whose body holds Egeo's temple, `M2 8 L11 2 L20 8`; the label's left edge is read; released, the emblem's `svg` appears and the label's left edge is the same; in the default theme no response body holds that string. One case more in `e2e/theme.costume.mobile.spec.ts`: at 390 the `h1`'s left edge is the same before and after the art | remove `EmblemBox` |
| X2 | `e2e/theme.egeo.spec.ts`, `e2e/theme.orbita.spec.ts` (extended) | the verdict headline's box, the first tile's radius, border width and colour, the eyebrow's size, tracking and case, the wordmark's size: a primary button's and a sidebar row's radius: each equal to the value recorded before this spec's CSS (written in the spec file as a table) | set `--costume-eyebrow-size: 11px` in Egeo |
| X3 | `e2e/theme.costume{,.mobile,.tablet}.spec.ts`, `e2e/theme.costume.hof.spec.ts`, `e2e/theme.egeo{,.mobile}.spec.ts`, `e2e/theme.orbita{,.mobile}.spec.ts`, `e2e/shell.boot*.spec.ts` | green on `COSTUMES` from the registry, on `costumeFaceOf` and `rowOf`, and on the probes that wait for the art (§ 5) | name Geist in Egeo's `--costume-heading-font` |

## 7. Guided verification (WORKFLOW.md § 2)

A. `npx tsc --noEmit`, `npm run lint`, Vitest under the three zones, `npx knip`, `npm run build`. Detached:
`npm run perf:build`, `npm run perf:serve`, `npm run perf:budget -- --dist=.next-perf
--serve-url=http://localhost:3200` — no route more than 0.3 KB gz above its value on the starting commit (a
ceiling that would be crossed: doc/guide/velocita.md § Il ratchet e il tetto alzato), and the two costume
modules are chunks no route loads first: the temple's `d` (`M2 8 L11 2 L20 8`) and the planet's `rotate(-24 11
11)` are each found in exactly one file of `.next-perf/static/chunks/` (`grep -rl`), and neither file is among
the initial chunks `perf:budget` reads for any route. B. `npx playwright
test e2e/theme e2e/shell.boot e2e/settings`, headless, in the app's Terminal panel. C. A throwaway Playwright
script on the fixtures: Panoramica, Storico, Cashflow and Impostazioni at 1440 and 390, Egeo and Orbita, light
and dark, before (the starting commit) and after — the screenshots compared pixel by pixel: the only accepted
difference is none. A dialog and a drawer in each. D. The impeccable detector on the Panoramica in Egeo. E. A
print preview of the Consulente's book from Egeo: Geist, no cap, no emblem. F. **The owner, in production after
the PR to `main`**: his theme as before; with Egeo, a reload of Panoramica — the temple beside «Panoramica», the
label still. G. Throwaway scripts deleted; processes stopped by PID.

## 8. Putting it into service

No rules, no index, no migration, no environment variable. The stored theme ids do not change.

## 9. Documentation

- `doc/guide/temi.md` § Il costume — the forty-four properties and their «off» (the table gains twenty-one
  rows); the «Emblems» bullet (`THEME_EMBLEMS`, `resolveEmblem(theme, page, inScope)`, `EMBLEM_TONE_COLOR`) is
  replaced, not extended, by the new one (the guide is split by the session index § 5 names after ESP-43:
  decision 114);
  «A costume's parts on demand» (the module per costume, the loaders' home and why, the empty box, a failed
  fetch); the emblem as JSX and `COSTUME_PAINT`; «Egeo draws twelve emblems, Orbita one» points to
  `components/costumes/`; § Files and «Suites to run» gain `costumeParts.test.ts`. `AGENTS.md` § 3 stub — one line.
- DESIGN.md, by hand, before/after. **The Costume Rule** (363): after «a frame on the tiles (radius, a cap line,
  corner marks, a shadow» → «a frame on the tiles (a shape, a border, a cap line, corner marks, a shadow»; after
  «a heading font for the verdict's headline, the eyebrows, the wordmark and a modal's title» → adds «— which may
  be italic, lit, or open on an initial — and a companion face, size and case for the eyebrows»; after «an emblem
  beside the page's name» → adds «(drawn in the costume's tokens, in up to two tones)». **The Two-Font Rule**
  (459): both sentences «a costume theme adds ONE heading face» → «a costume theme adds ONE heading face and at
  most ONE companion face for its eyebrows». Radius line (286): «set by a costume theme inside the dashboard» →
  «set, and shaped, by a costume theme inside the dashboard».
- CLAUDE.md — «Latest» replaced; the Themes line: «a costume's parts on demand (`components/costumes/`)».
- `doc/esperienza/README.md` § 6 — the row of 39 to `implemented`.

## 10. Declared out of scope

- The charts' dress → ESP-40. The piece on the Panoramica, the drawn empty state and wait → ESP-41. The icons'
  hand and the navigation glyphs → ESP-42. The icon door → ESP-43.
- Any new theme, any new font, Orbita's twelve emblems, the five promotions → ESP-44…67, one costume per spec.
- The seasonal layers and the monthly rotation → ESP-68…70.
- The toasts, the landing, the access pages, the emails, the PDF: no costume (decision 80; temi.md § Per-page
  blind spots).

## 11. The prompt that implements it

```
Ciao, in questa sessione vorrei implementare la spec doc/esperienza/ESP-39-temi-costume-a-richiesta.md

Contesto, prima di toccare qualsiasi file (le regole del repo cambiano il modo di lavorare):
- Leggi WORKFLOW.md (regole di sessione e di collaudo; l'ultima sezione dice come si
  applicano in questo repo)
- Leggi AGENTS.md (pattern, convenzioni, gotcha)
- CLAUDE.md (l'indice: che cos'è e dove sta ogni cosa, lo stato corrente) è già nel
  contesto: usalo per trovare la guida giusta
- Leggi la spec per intero e l'indice della serie doc/esperienza/README.md (decisioni, contratti
  condivisi, regole della serie)
- Leggi doc/guide/temi.md per intero (§ Il costume è il contratto che questa spec allarga),
  doc/guide/shell.md, doc/guide/velocita.md (il budget e il registro dei tetti), la Costume Rule e
  la Two-Font Rule in DESIGN.md e doc/guide/e2e-playwright.md PRIMA di scrivere codice in quei
  domini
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

Due cose PRIMA di scrivere codice. Uno: misura il punto di partenza — `npm run perf:build`, `npm run
perf:serve` e `npm run perf:budget -- --dist=.next-perf --serve-url=http://localhost:3200` sul commit di
partenza, e tieni il file: il § 7.A confronta
con quello. Due: fai gli screenshot «prima» del § 7.C (Egeo e Orbita, chiaro e scuro, 1440 e 390,
sulle fixture) prima di toccare il CSS: questa spec non deve cambiare un pixel.

Implementa la spec così com'è scritta, nell'ordine: la lista delle proprietà e i tipi (§ 4.1) con
U1, i due moduli dei costumi (§ 4.2) con U2, i caricatori e lo store in ColorThemeContext (§ 4.3)
con U4, i componenti dell'emblema (§ 4.4) con U3, il CSS (§ 4.5), i test che nominavano un tema (§
4.6) con U5, poi X1–X3; poi il budget, il confronto pixel per pixel, i documenti del § 9 (DESIGN.md
a mano, prima/dopo) e la riga 39 di doc/esperienza/README.md § 6 a `implemented`. OGNI test del § 6
va visto rosso con la sua mutazione prima di tenerlo; l'intera suite gira sotto TZ=Europe/Rome, nel
fuso della macchina e sotto TZ=UTC. Il codice del § 4 è già scritto nella spec: copialo.

Nessun modello si chiama in questa sessione.

Fermati e chiedimi se: uno screenshot di Egeo o di Orbita differisce di un pixel dal «prima»; una
rotta sale di più di 0,3 KB gz o nasce un chunk condiviso nuovo; l'etichetta accanto all'emblema si
sposta quando l'emblema arriva; un test che nominava un tema a mano non si lascia derivare dal
registro; DESIGN.md dice una cosa diversa da quella che il § 9 cita come «prima».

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

Model: **Opus 5.5**, effort **medium** — a shared contract (forty-four scope properties, the lazy
module per costume, the store) that eleven later specs build on, with a zero-pixel and a 0.3 KB
bound.
Estimated size: L (2 new source files, about 12 touched, 1 new Vitest file and 6 rewritten or
extended, 9 E2E files, 4 documents).
