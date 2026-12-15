# ESP-43 — Temi: the icon door — every interface icon through one place a costume's drawn set can answer

> Series `doc/esperienza/` (index: [README.md](README.md)). Depends on ESP-39 (the lazy store of a costume's
> parts) and ESP-42 (the hand of the lucide icons, which stays the dress of every icon a set does not draw), both
> retired. Written on 2026-12-05; every `file:line` is cited @ a17ae44d. Decisions **87** (second half), **109**
> (every costume redraws all the interface icons, approved on a sheet with the lucide glyph beside each drawing),
> **110** (the door's cost is accepted: the ceilings of `perf:budget` are raised by hand by what is measured) and
> **116** (the lighter shape: the glyph store outside the theme's context, inside +0.2 … +1.1 KB gz per route, or
> the session stops and asks).
> No set is drawn here: this spec builds the door, the store, the validator and the sheet; the first set is
> Egeo's (ESP-45).

## 1. The problem today (evidence on the code)

- **An icon is imported from the library, in 161 files.** 119 names and two types (`LucideIcon`, `LucideProps`)
  come straight `from 'lucide-react'`; no import is aliased, none is a namespace import. Icons travel as values
  (`lib/constants/navigation.ts:23-52`, the tab definitions), so «swap the glyph» cannot be done at the call site.
- **Eight of those files carry no `'use client'`** and sit in client graphs today:
  `components/ui/{checkbox,error-notice,link-banner,multi-select,page-verdict,tile}.tsx`,
  `lib/constants/navigation.ts`, `components/expenses/categoryIconLoaders.ts`.
- **Twenty-two of the 119 names are lucide's aliases** — the shadcn primitives' `CheckIcon`, `ChevronDownIcon`,
  `ChevronRightIcon`, `ChevronUpIcon`, `CircleIcon`, `InfoIcon`, `SearchIcon`, `XIcon`, `PanelLeftIcon`; `Home` for
  `House`; `Loader2` and `Loader2Icon` for `LoaderCircle`; `BarChart3` for `ChartColumn`, `PieChart` for
  `ChartPie`, `AlertTriangle`, `AlertCircle`, `HelpCircle`, `CheckCircle2`, `XCircle`, `Edit`, `MoreHorizontal`,
  `MoreVertical` — and ten of them name a glyph the app also imports under another name: 109 glyphs. Lucide
  names the glyph itself — a component's `displayName` is its canonical name
  (`node_modules/lucide-react/dist/esm/createLucideIcon.js`).
- **The 121 category icons have their own door** (`components/expenses/categoryIconLoaders.ts:23-…`, one
  `import('lucide-react/dist/esm/icons/<name>.js')` each, held by `__tests__/categoryIcons.test.ts`): by
  decision 87 they stay lucide, in the costume's hand.
- **What a door costs was measured** (2026-12-05, a probe built with `perf:build` and read with `perf:budget`,
  undone; `perf/misure/2026-12-05-a17ae44d/icon-door.txt`). A barrel of plain re-exports costs nothing. One
  module holding the 119 wrappers costs every route all of them (+6.3 … +8.9 KB gz): Turbopack does not drop an
  unused wrapper. One module per icon behind a barrel costs the same — until the folder says
  `"sideEffects": false`: then a route pays only the wrappers it uses, +0.2 … +1.1 KB gz with a bare wrapper.
  With the wrapper reading a hook of `ColorThemeContext` the cost is the table of § 4.6, +1.1 … +2.0 KB gz per
  route: the shape decision 116 sets aside.

## 2. Goal and acceptance criteria

1. Every interface icon is imported from `@/components/icons`; the only other importers of `lucide-react` are
   the door itself, the category loaders and the declaration of lucide's per-icon modules
   (`types/lucide-icon-modules.d.ts`); lint holds it. Proof: U2, lint.
2. With no set loaded — every theme, the day this spec lands — an icon is the lucide `svg` it was, plus one
   `data-icon` attribute: no page changes by a pixel. Proof: U1, § 7.C.
3. With a set loaded, inside the scope, an icon the set draws is the set's glyph in the set's hand, with the
   caller's size, class, colour, ref and name; an icon it does not draw is lucide's, in the costume's hand (the
   three `--costume-icon-*` properties). Proof: U1.
4. A set's module is fetched only by who wears that costume; a set that names an icon the door does not have
   fails a test. Proof: U3, U4; the download per costume is proved by the first set's own spec, with a signature
   of its chunk.
5. No route's weight grows by more than +1.1 KB gz (decision 116); the ceilings are raised by hand and
   registered. Proof: § 7.A.
6. A sheet shows, for one costume, every door icon: lucide's glyph beside the drawn one, at 24 and at 16, on the
   costume's card in light and in dark. Proof: § 7.D.
7. A module that draws an icon imports nothing of `contexts/`: a test renders one with no mock. Proof: U1, U2.

## 3. Decisions

**Owner's.** 87, 109, 110, 116. No new dependency. Default keeps today's icons.

**Adopted, reversible.**
- The measured shape: one client module per icon, a barrel of re-exports, `package.json` with
  `"sideEffects": false` in the folder. The 160 moved files change one import path each.
- The glyph store is a module of the door (`components/icons/glyphStore.ts`): the wrapper reads it, the theme's
  provider writes it, and `CostumeScopeContext` moves there (§ 4.2) — the shape decision 116 asks to try first.
- An alias of lucide is one glyph: the door names it by lucide's canonical name. The module of an alias keeps its
  file and its export and passes the canonical name — `export const CheckIcon = /*#__PURE__*/ costumeIcon('Check',
  LucideCheckIcon);` — so a set draws `Check` once and `data-icon` says `Check` for both. A set's keys, the
  sheet's rows and `data-icon` are canonical names: `LoaderCircle` for the app's `Loader2`, `ChartColumn` for
  `BarChart3`.
- The door answers every name, the route icons' included: a set draws a route's name where the app uses it
  outside the navigation (decision 109); in the navigation a costume with page emblems draws the emblem
  (`NavGlyph`) and one without draws what the door answers.
- A drawn glyph is data: one `d` for its strokes and, where it needs solid dots, one `d` for its fills, on
  lucide's 24-unit grid, in `currentColor`. A set is a map of those — no JSX, no colour, no second tone: an
  interface icon takes the colour of the text it sits in, as lucide's does.
- A drawn glyph ignores the caller's `strokeWidth`: the set's hand is the costume's pen. An icon whose width
  is its meaning says so with the `icon-own-stroke` class (`app/globals.css`; `MilestoneTile`'s 10px check) and stays
  lucide's glyph at its own width, whatever the set draws under that name.
- The set arrives in a module of its own, beside the costume's parts and after them: emblems, piece and
  drawings first; until it arrives an icon is lucide's in the costume's hand, in the same box.
- The sheet is a static HTML file written by a script into a gitignored folder; it is shown to the owner by the
  session that draws the set and is never tracked.

**Overturned.** Nothing.

## 4. Solution

### 4.1 `lib/constants/themeCostume.ts`

```ts
/** A drawn icon on lucide's 24-unit grid: its strokes' path, or strokes and solid fills. Never a colour. */
export type CostumeGlyph = string | { stroke?: string; fill?: string };

/** A costume's drawn set of the interface icons; a name it does not hold stays lucide's, in the costume's hand. */
export interface CostumeIconSet {
  hand: Pick<CostumeHand, 'strokeWidth' | 'strokeLinecap' | 'strokeLinejoin'>;
  glyphs: Readonly<Partial<Record<string, CostumeGlyph>>>;
}

/** The names of `set` the door does not have — a typo, or an icon the app stopped using. */
export function unknownGlyphNames(set: CostumeIconSet, doorNames: readonly string[]): string[] {
  return Object.keys(set.glyphs).filter((name) => !doorNames.includes(name));
}
```

### 4.2 A second store, and the glyphs' own module

`contexts/ColorThemeContext.tsx` — the factory of the costume's parts (`createCostumeStore`, in this file) is
used a second time, and `loadCostume` chains the two:

```ts
// A costume's drawn icons: `components/costumes/<id>.icons.ts`, one line here per costume that has a set.
const costumeIcons = createCostumeStore<CostumeIconSet>({});

/** The costume's parts, then its icons: the emblems and the piece are on the first screen, an icon can wait a beat. */
export const loadCostume = (theme: ColorTheme): Promise<void> =>
  costumeStore.load(theme).then(() => costumeIcons.load(theme));

export const COSTUME_ICON_THEMES = costumeIcons.themes;
```

The provider hands the active set to the door — the one place the two modules meet:

```ts
  const iconSet = useSyncExternalStore(
    costumeIcons.subscribe,
    () => costumeIcons.get(colorTheme),
    () => null,
  );
  useEffect(() => {
    setActiveIconSet(iconSet);
  }, [iconSet]);
```

`components/icons/glyphStore.ts` (new) is what an icon reads: React and two types, nothing of the theme's
context. A module that draws an icon does not import `AuthContext` and Firebase with it — in the bundle (decision
116) and in a test, which needs no mock to render one:

```ts
'use client';

import { createContext, useContext, useSyncExternalStore } from 'react';
import type { CostumeGlyph, CostumeIconSet } from '@/lib/constants/themeCostume';

/**
 * Where a costume may be worn: `true` inside `CostumeScope` and inside a `ResponsiveModal` opened there. It lives
 * here since the icon door: every icon reads it, and an icon must not import the theme's context.
 */
export const CostumeScopeContext = createContext(false);

let activeSet: CostumeIconSet | null = null;
const listeners = new Set<() => void>();

/** The active costume's drawn set, or `null`: written by `ColorThemeProvider` alone. */
export function setActiveIconSet(set: CostumeIconSet | null): void {
  if (set === activeSet) return;
  activeSet = set;
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
const readSet = (): CostumeIconSet | null => activeSet;
const readServerSet = (): null => null;

/** The drawn glyph of `name` in the active costume's set, with the set's hand; `null` out of scope, in a theme
 *  without a set, while the set loads and for a name the set does not draw. */
export function useCostumeGlyph(name: string): { hand: CostumeIconSet['hand']; glyph: CostumeGlyph } | null {
  const inScope = useContext(CostumeScopeContext);
  const set = useSyncExternalStore(subscribe, readSet, readServerSet);
  const glyph = inScope && set ? set.glyphs[name] : undefined;
  return set && glyph ? { hand: set.hand, glyph } : null;
}
```

`contexts/ColorThemeContext.tsx` no longer creates `CostumeScopeContext`: it re-exports it
(`export { CostumeScopeContext } from '@/components/icons/glyphStore';`), so its readers keep their import. A
module of its own for that context split a shared chunk once (+0.8 KB gz on every route, 2026-11-21, the comment
above it): that is why § 4.6 is measured right after the codemod, before anything else is built on this shape.

### 4.3 The door — `components/icons/`

`components/icons/package.json`:

```json
{ "sideEffects": false }
```

`components/icons/costumeIcon.tsx`:

```tsx
'use client';

import { forwardRef } from 'react';
import type { LucideIcon, LucideProps } from 'lucide-react';
import { useCostumeGlyph } from './glyphStore';

/** A caller that names its icon (`aria-label`, `role`, `title`, a `<title>` child) is not hidden — lucide's rule. */
const NAMING_PROP = /^(aria-|role$|title$)/;

/**
 * An interface icon behind the door: lucide's glyph, or the active costume's drawing of it (DESIGN.md → The
 * Costume Rule). The same props either way; `data-icon` is the icon's name for a test, in both.
 */
export function costumeIcon(name: string, Lucide: LucideIcon): LucideIcon {
  const Icon = forwardRef<SVGSVGElement, LucideProps>((props, ref) => {
    const drawn = useCostumeGlyph(name);
    // `icon-own-stroke`: the caller's width is the icon's meaning, so the glyph stays lucide's (globals.css).
    if (!drawn || props.className?.includes('icon-own-stroke')) return <Lucide ref={ref} data-icon={name} {...props} />;
    // The set's hand is the pen: the caller's stroke width belongs to lucide's glyph.
    const { size = 24, color = 'currentColor', strokeWidth, absoluteStrokeWidth, className, children, ...rest } = props;
    void strokeWidth;
    void absoluteStrokeWidth;
    const { glyph, hand } = drawn;
    const stroke = typeof glyph === 'string' ? glyph : glyph.stroke;
    const fill = typeof glyph === 'string' ? undefined : glyph.fill;
    const named = Boolean(children) || Object.keys(rest).some((key) => NAMING_PROP.test(key));
    return (
      <svg
        ref={ref}
        xmlns="http://www.w3.org/2000/svg"
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        stroke={color}
        aria-hidden={named ? undefined : 'true'}
        data-icon={name}
        {...hand}
        {...rest}
        className={className ? `costume-icon ${className}` : 'costume-icon'}
      >
        {stroke && <path d={stroke} />}
        {fill && <path d={fill} fill={color} stroke="none" />}
        {children}
      </svg>
    );
  });
  Icon.displayName = name;
  return Icon as LucideIcon;
}
```

One module per icon, `components/icons/<Name>.ts`, all of this form:

```ts
'use client';

import { Check as LucideCheck } from 'lucide-react';
import { costumeIcon } from './costumeIcon';

export const Check = /*#__PURE__*/ costumeIcon('Check', LucideCheck);
```

(an alias: `export const Home = /*#__PURE__*/ costumeIcon('House', LucideHome);`)

and `components/icons/index.ts`, re-exports only, sorted:

```ts
export { ArrowDown } from './ArrowDown';
// …one line per icon…
export type { LucideIcon, LucideProps } from 'lucide-react';
```

### 4.4 The move — a throwaway codemod, run once

`scripts/iconDoorCodemod.mjs`, deleted before the commit:

```js
// node scripts/iconDoorCodemod.mjs — moves every `from 'lucide-react'` to the door and writes the door's modules.
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import * as lucide from 'lucide-react';

const ROOTS = ['app', 'components', 'lib', 'contexts'];
// An alias of lucide is the glyph of its canonical name: lucide writes it on the component.
const glyphOf = (name) => lucide[name].displayName;
const KEEP = [join('components', 'icons'), join('components', 'expenses', 'categoryIconLoaders.ts')];
const FROM = /from\s+(['"])lucide-react\1/g;
const IMPORT = /import\s+(type\s+)?\{([^}]*)\}\s+from\s+['"]lucide-react['"]/g;

const walk = (dir, out = []) => {
  for (const name of existsSync(dir) ? readdirSync(dir) : []) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) walk(path, out);
    else if (/\.tsx?$/.test(name) && !KEEP.some((kept) => path.startsWith(kept))) out.push(path);
  }
  return out;
};

const names = new Set();
let moved = 0;
for (const file of ROOTS.flatMap((root) => walk(root))) {
  const source = readFileSync(file, 'utf8');
  if (!FROM.test(source)) continue;
  FROM.lastIndex = 0;
  for (const match of source.matchAll(IMPORT)) {
    for (const raw of match[2].split(',')) {
      const spec = raw.trim();
      if (!spec || match[1] || spec.startsWith('type ')) continue;
      if (/\sas\s/.test(spec)) throw new Error(`aliased import in ${file}: ${spec}`);
      names.add(spec);
    }
  }
  writeFileSync(file, source.replace(FROM, 'from $1@/components/icons$1'));
  moved += 1;
}

const dir = join('components', 'icons');
mkdirSync(dir, { recursive: true });
const sorted = [...names].sort();
for (const name of sorted) {
  writeFileSync(
    join(dir, `${name}.ts`),
    `'use client';\n\nimport { ${name} as Lucide${name} } from 'lucide-react';\nimport { costumeIcon } from './costumeIcon';\n\nexport const ${name} = /*#__PURE__*/ costumeIcon('${glyphOf(name)}', Lucide${name});\n`,
  );
}
writeFileSync(
  join(dir, 'index.ts'),
  `${sorted.map((name) => `export { ${name} } from './${name}';`).join('\n')}\nexport type { LucideIcon, LucideProps } from 'lucide-react';\n`,
);
console.log(moved, 'files moved,', sorted.length, 'icons,', new Set(sorted.map(glyphOf)).size, 'glyphs');
```

It prints `160 files moved, 119 icons, 109 glyphs` on the commit this spec was written on (the 161 importers of
§ 1 less `categoryIconLoaders.ts`, which keeps its own import); the day's counts are the app's and are the ones
that count — the session writes them in the guide (§ 9) and in its summary. The codemod does not touch
`components/icons/glyphStore.ts` and `costumeIcon.tsx`, written by hand before it runs. A moved file keeps its line endings (only the path inside the quotes
changes); the new modules are written LF and git normalises them (`text=auto`). `git diff --stat` after it
shows one or two changed lines per moved file, never a whole file.

### 4.5 Lint, the E2E selector, the sheet

`eslint.config.mjs`, after `...nextTs`:

```js
  {
    files: ["**/*.{ts,tsx}"],
    ignores: ["components/icons/**", "components/expenses/categoryIconLoaders.ts", "types/lucide-icon-modules.d.ts", "__tests__/**", "scripts/**"],
    rules: {
      "no-restricted-imports": ["error", {
        paths: [{
          name: "lucide-react",
          message: "Import icons from '@/components/icons': the door a costume's drawn set answers through (doc/guide/temi.md).",
        }],
      }],
    },
  },
```

`e2e/settings.mobile.spec.ts:73`: `page.locator('svg.lucide-rotate-ccw')` → `page.locator('[data-icon="RotateCcw"]')`.

`scripts/iconSheet.mts` and `"icons:sheet": "tsx scripts/iconSheet.mts"` in `package.json`; `.icons-sheet/` in
`.gitignore`:

```ts
// npm run icons:sheet -- <theme>  →  .icons-sheet/<theme>.html: every door icon, lucide's glyph beside the
// costume's drawing, at 24 and at 16, on the costume's card in light and in dark. Never tracked.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import * as lucide from 'lucide-react';
import type { CostumeGlyph, CostumeIconSet } from '../lib/constants/themeCostume';

const theme = process.argv[2];
if (!theme) throw new Error('npm run icons:sheet -- <theme>');

const exported = [...readFileSync('components/icons/index.ts', 'utf8').matchAll(/^export \{ (\w+) \}/gm)].map((m) => m[1]);
// An alias of lucide (`CheckIcon`, `Home`) is the glyph of its canonical name: one row per glyph.
const names = [...new Set(exported.map((name) => (lucide as unknown as Record<string, { displayName: string }>)[name].displayName))].sort();
const set: CostumeIconSet = (await import(`../components/costumes/${theme}.icons.ts`)).default;
const css = readFileSync('app/globals.css', 'utf8');

/** A token of the theme's own block, light or dark (`[data-theme="x"] {` / `.dark[data-theme="x"] {`). */
function token(dark: boolean, name: string): string {
  const header = `${dark ? '.dark' : ''}[data-theme="${theme}"] {`;
  const start = css.indexOf(`\n${header}`);
  const body = css.slice(start, css.indexOf('\n}', start));
  const match = body.match(new RegExp(`${name}:\\s*([^;]+);`));
  if (start < 0 || !match) throw new Error(`${name} not found in ${header}`);
  return match[1];
}

const hand = Object.entries({ 'stroke-width': set.hand.strokeWidth, 'stroke-linecap': set.hand.strokeLinecap, 'stroke-linejoin': set.hand.strokeLinejoin })
  .filter(([, value]) => value !== undefined)
  .map(([key, value]) => `${key}="${value}"`)
  .join(' ');

function drawn(glyph: CostumeGlyph, size: number): string {
  const stroke = typeof glyph === 'string' ? glyph : glyph.stroke;
  const fill = typeof glyph === 'string' ? undefined : glyph.fill;
  return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" ${hand}>${stroke ? `<path d="${stroke}"/>` : ''}${fill ? `<path d="${fill}" fill="currentColor" stroke="none"/>` : ''}</svg>`;
}

function row(name: string): string {
  const Lucide = (lucide as unknown as Record<string, typeof lucide.Check>)[name];
  const glyph = set.glyphs[name];
  const cells = [24, 16].map((size) => renderToStaticMarkup(createElement(Lucide, { size }))).join('');
  const mine = glyph ? [24, 16].map((size) => drawn(glyph, size)).join('') : '<span>lucide, nella mano del costume</span>';
  return `<tr><th>${name}</th><td>${cells}</td><td>${mine}</td></tr>`;
}

const table = `<table><thead><tr><th>Icona</th><th>lucide</th><th>${theme}</th></tr></thead><tbody>${names.map(row).join('')}</tbody></table>`;
const side = (dark: boolean) =>
  `<section style="background:${token(dark, '--card')};color:${token(dark, '--foreground')};border:1px solid ${token(dark, '--border')}">${table}</section>`;
const html = `<!doctype html><meta charset="utf-8"><title>Icone · ${theme}</title><style>body{margin:0;display:grid;grid-template-columns:1fr 1fr;font:13px/1.4 system-ui}section{padding:24px}table{border-collapse:collapse;width:100%}th{text-align:left;font-weight:500;padding:6px 12px 6px 0}td{padding:6px 12px 6px 0}td svg{margin-right:14px;vertical-align:middle}span{opacity:.6}</style>${side(false)}${side(true)}`;

mkdirSync('.icons-sheet', { recursive: true });
writeFileSync(`.icons-sheet/${theme}.html`, html);
console.log(`${names.length} icons, ${Object.keys(set.glyphs).length} drawn → .icons-sheet/${theme}.html`);
```

It imports the set's module and the index's text, never the door's modules: those pull the theme context and
Firebase with it.

### 4.6 The weight, measured

`perf:budget -- --dist=.next-perf`, gz KB, @ a17ae44d → with a door whose wrapper read a hook of
`ColorThemeContext`, and no set (`perf/misure/2026-12-05-a17ae44d/budget.txt` and `icon-door.txt`) — the shape
decision 116 sets aside, kept as the measure the lighter one must stay under:

| Route | Before | After | Δ |
| --- | --- | --- | --- |
| (shared) | 538.5 | 539.9 | +1.4 |
| `/` | 526.9 | 528.0 | +1.1 |
| `/dashboard` | 639.7 | 641.2 | +1.5 |
| `/dashboard/allocation` | 617.6 | 619.2 | +1.6 |
| `/dashboard/allocation/piano` | 687.0 | 688.5 | +1.5 |
| `/dashboard/analisi` | 661.7 | 663.3 | +1.6 |
| `/dashboard/assets` | 765.4 | 767.1 | +1.7 |
| `/dashboard/assets/compravendita` | 604.3 | 605.9 | +1.6 |
| `/dashboard/assistant` | 764.8 | 766.6 | +1.8 |
| `/dashboard/cashflow` | 800.9 | 802.9 | +2.0 |
| `/dashboard/fire-simulations` | 747.2 | 748.8 | +1.6 |
| `/dashboard/hall-of-fame` | 628.1 | 629.7 | +1.6 |
| `/dashboard/history` | 784.3 | 785.9 | +1.6 |
| `/dashboard/pension` | 609.1 | 610.6 | +1.5 |
| `/dashboard/performance` | 661.7 | 663.3 | +1.6 |
| `/dashboard/settings` | 741.9 | 743.8 | +1.9 |
| `/login` | 479.1 | 480.2 | +1.1 |
| `/register` | 480.4 | 481.5 | +1.1 |

The session measures its own before and after on the shape of § 4.2–4.3, right after the codemod and before any
other step (the bare wrapper of `icon-door.txt` measured +0.2 … +1.1 KB gz). With every route's Δ at or under
+1.1 KB gz, a route whose value is now above its ceiling in `perf/budget.json` has the ceiling raised by hand to
the value rounded up, its `raisedBy` (`sharedRaisedBy` for the shared chunks) rewritten with the measure before →
after and the reason, and one row in `doc/guide/velocita.md` § Registro dei tetti alzati («the icon door: one
wrapper per icon a route draws, the glyph store in the shared chunk; decisions 110 and 116») — decision 110 is
the owner's yes for a rise above the guide's 1 KB. With any route's Δ above +1.1 KB gz the session stops, raises
nothing and asks the owner with the day's table (decision 116). A route already above its ceiling on the starting
commit stops the session before the codemod: the base is not green (index § 5).

## 5. Constraints and traps

- **The labels of this series never enter the code** (index rule 2).
- **`"sideEffects": false` is a promise.** A module of `components/icons/` does nothing at import but define its
  export; a side effect added there later is dropped silently by the bundler. U2 holds the folder's shape.
- **`/*#__PURE__*/` and one export per module are the measured shape.** A second export in an icon's module, or
  a wrapper written without the annotation, brings back the +6 … +9 KB of the unsplit door.
- **Every icon module is a client module.** `costumeIcon` reads a hook; a module without `'use client'` that
  calls it at import fails a server render («attempted to call … from the server»). The seven moved files of
  § 1 without the directive import client references and render them: that is allowed.
- **An icon imports nothing of the theme's context.** `ColorThemeContext` imports `AuthContext`, and with it
  `lib/firebase/config`: an icon that read a hook from there would pull Firebase into every test that renders a
  tile. `costumeIcon.tsx` reads `./glyphStore` (React and types): a component test that renders an icon needs no
  mock and gets lucide's glyph. U2 holds that no module of `components/icons/` imports from `@/contexts/`.
- **The store is module state, written by one provider.** `setActiveIconSet` is called by `ColorThemeProvider`
  alone; a test that sets a stub resets it to `null` in `afterEach`.
- **`e2e` and `__tests__` never select an icon by a `lucide-` class again**: a drawn glyph has none; `data-icon`
  is on both.
- **A drawn glyph has no `lucide` class** on purpose: the rule of the icons' hand (`.lucide:not(.icon-own-stroke)`,
  `app/globals.css`) must not repaint it with the lucide hand.
- **The category icons do not pass through the door.** `DynamicIcon` and the picker keep
  `categoryIconLoaders.ts`; `__tests__/categoryIcons.test.ts` is not touched.
- **A story is a file under `components/` like any other**: none imports an icon today; one that does imports
  it from the door, and the lint rule holds it; `.storybook/` imports no icon.
- **The wrapper is a component made by a factory.** `__tests__/reactCompilerCoverage.test.ts` scans
  `components/`: a skipped function in `components/icons/` is a red test and a stop, not an exemption.
- **The nested `package.json` has no `name`**: it is a bundler hint, not a workspace. `next build`, `tsc` and the
  budget script read it as such (the probe); `npx knip` is part of § 7.A and a finding there is a stop.

## 6. Tests per level (each with the mutation that proves it)

| # | File | Asserts | Mutation that must turn it red |
| --- | --- | --- | --- |
| U1 | `__tests__/iconDoor.test.tsx` (new, `dom`) | no set: `Check` renders an `svg` with the `lucide` class, `data-icon="Check"`, the `className` and `size` passed, `aria-hidden="true"`; with `setActiveIconSet(<a stub set>)` under `<CostumeScopeContext.Provider value>` — no `vi.mock` in the file: the door imports no context of the app —: an `svg.costume-icon` on `0 0 24 24`, the set's `stroke-width`, one `path` with the glyph's `d` (two for `{ stroke, fill }`, the second `stroke="none"`), `data-icon`, the `className`, `size`, `color` and `ref` honoured, the caller's `strokeWidth` absent, `aria-hidden` dropped when `aria-label` is passed; with `className="icon-own-stroke"` and `strokeWidth={3}`: lucide's `svg`, `stroke-width="3"`; the same set out of the scope: lucide's; `CheckIcon` (an alias) draws the glyph the set names `Check` and carries `data-icon="Check"` | spread `rest` before the hand and pass `strokeWidth` through; pass the export's name instead of the canonical one in `CheckIcon.ts` |
| U2 | `__tests__/iconDoorSource.test.ts` (new) | a scan of `app`, `components`, `lib`, `contexts`: `lucide-react` is imported only under `components/icons/` and by `categoryIconLoaders.ts`; every icon module of `components/icons/` (every `.ts` but `index.ts` and `glyphStore.ts`) opens with `'use client'`, holds exactly one export, named as its file, written with `/*#__PURE__*/ costumeIcon('<glyph>', Lucide<Name>)` where `<glyph>` is the `displayName` of lucide's export `<Name>`; `index.ts` re-exports each file once and nothing else but the two types; `package.json` is `{ "sideEffects": false }`; no file of the folder imports from `@/contexts/` | add a second export to one icon's module; import `useCostumeScope` from `@/contexts/ColorThemeContext` in `glyphStore.ts` |
| U3 | `__tests__/costumeParts.test.ts` (extended) | for every `COSTUME_ICON_THEMES` member: the loader's default has a `hand` and `unknownGlyphNames(set, names)` is empty, `names` the first arguments of `costumeIcon(` across the folder (the canonical names); `unknownGlyphNames` on a stub with a typo returns the typo | — (seen red with a stub set holding `Chek`) |
| U4 | `__tests__/costumeScope.test.tsx` (extended) | for every `COSTUME_ICON_THEMES` member — none until the first set: seen red in this session on the § 7.D probe, committed green on the empty list — under the provider, after `loadCostume(theme)`, an icon in scope draws the set's glyph, and lucide's again after a change to Default; `CostumeScopeContext` imported from `ColorThemeContext` and from the door is one object | drop `.then(() => costumeIcons.load(theme))`; drop the provider's `setActiveIconSet` effect |
| U5 | `__tests__/themeCostume.test.ts` (the scan of the icons' hand, re-pointed) | the scan «no JSX element holds both an icon's name and `style={{ strokeWidth`» reads the names imported from `@/components/icons` (no file imports them from `lucide-react` any more) and still finds `MilestoneTile`'s `Check` among them | write `style={{ strokeWidth: 3 }}` on an icon imported from the door |
| X1 | `e2e/settings.mobile.spec.ts` (the selector), `e2e/theme.costume.spec.ts` (one test more) | «Ripristina default» is found by `data-icon`; on `/dashboard` in Default and in every costume an icon of the header carries `data-icon` and the `lucide` class (no set exists yet) | drop `data-icon` from the lucide branch |

## 7. Guided verification (WORKFLOW.md § 2)

A. `npx tsc --noEmit`, `npm run lint` (the new rule green on the whole tree), Vitest under the three zones,
`npx knip`, `npm run build`; `__tests__/reactCompilerCoverage.test.ts` is in that run and names no function of
`components/icons/`. Detached, three times — on the starting commit, right after the codemod and at the end:
`npm run perf:build`, `npm run perf:serve`, `npm run perf:budget -- --dist=.next-perf --serve-url=http://localhost:3200`;
the Δ per route against decision 116's +1.1, the ceilings and the register as § 4.6 says. `npm run mobile:census -- --email=census@example.com` and `npm run mobile:budget`: green. B. The full
Playwright run (`npm run test:e2e`), headless, in the app's Terminal panel, nothing else running: every page
draws icons. C. A throwaway Playwright script on the fixtures, before and after, Default, Egeo and Orbita, light
and dark, at 1440, 1024×768, 768×1024 and 390, on every route of `perf/routes.json`, a dialog and the «Altro»
drawer: pixel by pixel, no difference. D. `npm run icons:sheet -- egeo` with a probe set of three glyphs written as
`components/costumes/egeo.icons.ts` and its loader's line (both undone by the inverse edit): the sheet opens, one
row per glyph (109 on the spec's day), three drawn; in the app, in Egeo, those three icons are the drawings, at the callers' sizes and colours,
and in Default they are lucide's. U3 and U4 are seen red on this probe. E. The same probe with the set's
chunk held (`holdChunks(page, <the first probe glyph's d string>)`: a chunk is known by a literal it holds, never
by its name): the icons are lucide's until it is released, and no box moves. F. **The owner, in production after the PR to `main`**:
nothing to see — his pages as before, on his phone and on his desktop. G. The codemod, the probe set and the
throwaway scripts deleted; `.icons-sheet/` untracked; processes stopped by PID.

## 8. Putting it into service

No rules, no index, no migration, no environment variable. `perf/budget.json` carries the raised ceilings in the
same commit as the door.

## 9. Documentation

- `doc/guide/temi.md` — new «§ La porta delle icone» (the session after this one splits the guide: decision
  114): the folder's shape and why (the measures, the day's counts of files, names and glyphs), the wrapper and
  the glyph store (why an icon imports no context), an alias and its canonical name, `CostumeIconSet` and the
  glyph's form, the second lazy module and its loader's line, `data-icon`, the lint rule, what does not pass (the
  category icons, the navigation's emblems), `npm run icons:sheet`; § Files — «Suites to run after a change
  here» gains `iconDoor`, `iconDoorSource`.
- `doc/guide/velocita.md` § Registro dei tetti alzati — the row of § 4.6.
- `AGENTS.md` § Commands — `npm run icons:sheet -- <theme>`; § conventions: «an icon is imported from
  `@/components/icons`; adding one = running nothing: write its module by the form of its neighbours — its first
  argument is lucide's canonical name — and its line in the barrel».
- `doc/guide/e2e-playwright.md` — one line: an icon is found by `[data-icon="<Name>"]`, never by a `lucide-` class.
- DESIGN.md, by hand, before/after. **The Costume Rule** (363): after «the hand of every icon (its
  stroke's width, caps and joins)» → adds «, or its own drawing of an interface icon, in the text's colour».
- CLAUDE.md — «Latest» replaced; Key Files › Shared primitives gains `components/icons/` (the ONE door to
  lucide, beside `components/ui/charts/recharts.ts`).
- `doc/esperienza/README.md` § 6 — the row of 43 to `implemented`.

## 10. Declared out of scope

- Any drawn set: each costume's icon spec (ESP-45 … ESP-67), each closing on the sheet the owner approves.
- The 121 category icons, the navigation's glyphs (`NavGlyph`), the Toaster's icons, the emails and the PDF.
- A second tone or a colour inside an interface icon.
- Removing lucide: it stays the glyph of Default and of every name a set does not draw.

## 11. The prompt that implements it

```
Ciao, in questa sessione vorrei implementare la spec doc/esperienza/ESP-43-temi-porta-delle-icone.md

Contesto, prima di toccare qualsiasi file (le regole del repo cambiano il modo di lavorare):
- Leggi WORKFLOW.md (regole di sessione e di collaudo; l'ultima sezione dice come si
  applicano in questo repo)
- Leggi AGENTS.md (pattern, convenzioni, gotcha)
- CLAUDE.md (l'indice: che cos'è e dove sta ogni cosa, lo stato corrente) è già nel
  contesto: usalo per trovare la guida giusta
- Leggi la spec per intero e l'indice della serie doc/esperienza/README.md (decisioni, contratti
  condivisi, regole della serie)
- Leggi doc/guide/temi.md (§ Il costume), doc/guide/velocita.md per
  intero (il budget, il registro dei tetti alzati, come si misura), doc/guide/e2e-playwright.md e
  doc/guide/e2e-suite.md (la corsa intera) PRIMA di scrivere codice in quei domini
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

Tre cose PRIMA di scrivere codice. Uno: controlla che ESP-39 ed ESP-42 siano implementate e ritirate
(le loro righe non sono più nell'indice § 6 e i ritiri sono nel git log di develop; il codice ha
`createCostumeStore` e `loadCostume` in contexts/ColorThemeContext.tsx e la classe `icon-own-stroke` in
app/globals.css): se manca qualcosa, fermati e dimmelo. Due: misura il punto di partenza — `npm run
perf:build`, `npm run perf:serve` e `npm run perf:budget -- --dist=.next-perf
--serve-url=http://localhost:3200` sul commit di partenza, e tieni il file: i tetti si alzano del
misurato; se una rotta è già sopra il suo tetto, fermati e dimmelo: la base non è verde. Tre: la corsa
E2E intera deve essere verde sul codice di partenza prima che tu sposti un import.

Implementa la spec così com'è scritta, nell'ordine: i tipi e `unknownGlyphNames` (§ 4.1), il
secondo store, `components/icons/glyphStore.ts` e l'effetto del provider (§ 4.2), `costumeIcon.tsx` e il
`package.json` della cartella (§ 4.3) con U1, il codemod lanciato UNA volta (§ 4.4) e poi cancellato,
con U2 e U5, e SUBITO l'intera suite Vitest e la misura del § 4.6 (decisione 116: se una rotta sale di
più di 1,1 KB gz ti fermi e torni da me con la tabella del giorno, senza alzare tetti); poi la regola
di lint, il selettore E2E e lo script del foglio (§ 4.5) con X1, U3 e U4 visti rossi sulla sonda del
§ 7.D; poi i tetti e la riga nel registro, la corsa E2E intera, il confronto pixel per pixel, i documenti del §
9 (DESIGN.md a mano, prima/dopo) e la riga 43 di doc/esperienza/README.md § 6 a `implemented`. OGNI
test del § 6 va visto rosso con la sua mutazione prima di tenerlo; l'intera suite gira sotto
TZ=Europe/Rome, nel fuso della macchina e sotto TZ=UTC. Il codice del § 4 è già scritto nella spec:
copialo.

Nessun modello si chiama in questa sessione.

Fermati e chiedimi se: il delta di una rotta supera 1,1 KB gz (decisione 116: non alzare il tetto);
`npx knip`, Storybook o Vitest inciampano sul `package.json` della cartella; un test che rende
un'icona chiede un mock di Firebase o di AuthContext; `reactCompilerCoverage` nomina una funzione di
components/icons/; il codemod trova un import con alias (`X as Y`: i conti del giorno — file, nomi,
glifi — sono quelli attesi e me li scrivi nel riassunto); uno screenshot differisce di un pixel; un render sul server
fallisce su un'icona; la corsa E2E intera diventa rossa su una spec che era verde in partenza.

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

Model: **Opus 5.5**, effort **medium** — a migration of 160 files behind one door, a bundle shape
that only holds if every module keeps it, ceilings raised by measure.
Estimated size: L (about 123 new small source files, 121 of them written by a codemod, 160 files with one
import path changed, 2 new Vitest files and 3 extended, 2 E2E files, 1 script, 6 documents).
