/**
 * The costume contract, read statically (DESIGN.md → The Costume Rule, doc/guide/temi.md § Il costume,
 * 2026-11-21). A palette theme declares no costume; every rule that paints with a costume token sits
 * in the «Theme costume» section of `app/globals.css` and is gated by `[data-costume] [data-costume-scope]`,
 * so outside a costume theme — and outside the dashboard and its dialogs — nothing changes.
 *
 * Seen red on 2026-11-21: the palette-theme case with `--costume-ground` declared in `:root`; the gate
 * case with the gate stripped off one selector, with `:not(.ai-control)` dropped, and with a
 * `box-shadow: var(--costume-tile-shadow)` outside the banners; the scope-property case with a 19th
 * string in the list; the eyebrow case with the colour losing its fallback.
 *
 * The controls (2026-11-22): four more scope properties, read ONLY through a `var()` whose fallback is today's
 * value — `COSTUME_PILL_RADIUS_CLASS`, `COSTUME_FRAME_RADIUS_CLASS`, the chip sites' arbitrary radius on the chip property, the
 * popper sheet's top corners, the dark switch track. Seen red that day: the popper-sheet case with a bare
 * `var(--costume-control-frame-radius)`; the count with a 23rd string; the light-block case with
 * `--costume-control-chip-radius` deleted from Orbita's; the class case with the fallback `9999px`; the site scan
 * with `segmented-pill.tsx`'s indicator back to `rounded-full` and `choice-list.tsx` back to `rounded-xl`; the
 * hsl() scan with `sidebar.tsx`'s `hsl(var(--sidebar-border))` restored; the switch case with the fallback dropped.
 * `chip.tsx` joined the site scan the same day, at the retirement, seen red on its `rounded-full`.
 *
 * The dialogs and the pages beyond the first three (2026-11-23): a 23rd scope property, the generated fill, read
 * through `COSTUME_GENERATED_FILL_CLASS`; a print block that hands every scope property back to «off»; the boxes
 * inside a tile or a modal as frames, the Recharts tooltips too; the bars, pills and chips of the nine pages on
 * the control radii; an emblem id on every page header. Seen red that day: the print case with `--costume-ground`
 * deleted from the block; the emblem class without `print:hidden`; the frame scan with `question-card.tsx` and
 * `ExpenseProposalCard.tsx` back to `rounded-xl`, a tooltip back to `borderRadius: 8`, a proposal card back to
 * `bg-muted/40`, the model dialog's options back to `max-desktop:rounded-xl`; the pill scan with `RecordRows.tsx`
 * and `CambiatoTile.tsx` back to `rounded-full` and `RendimentoTile.tsx`'s chip back to a literal 9px; the
 * header case with the plan path's `emblem` dropped.
 *
 * The selector sheets (2026-11-23, found by the closing read of the dialogs' pass): the title of the period
 * picker's, the searchable combobox's and the multi-select's drawer takes `.costume-title` and prints through
 * `HeadingText`, as `ResponsiveModal`'s. Seen red that day on the three files as they were (a bare `DrawerTitle`).
 *
 * The contract widened for the costumes to come (2026-12-31): a tile's shape and border, a heading's style, light and
 * initial, an eyebrow's own face, size and case, the buttons' radius, a second tone. Seen red that day: the print
 * case with `--costume-accent` out of the print block; the frame case with `:not([data-generated])` dropped from the
 * border rule and with the drawer's slot added to the radius rule; the button scan with `rounded-md` back on `sidebar.tsx`'s row;
 * the flat tiles' cases with the `!` taken off the index and the Memoria; the hook's case with `data-tile` off `PianoClient`; the initial's case with its `@container` dropped.
 *
 * The charts' dress (2027-01-01): fifteen more properties, painted on recharts' own classes, on the ring and on the
 * tooltips (the tooltips' objects are `chartTip.test.ts`'s, the classes' existence `chartDress.test.tsx`'s). Seen red that
 * day: the class case with `.recharts-line-curve` renamed in the CSS; the tooltips' case with a bare
 * `var(--costume-tip-shadow)` in `chartTip.ts`; the «off» case with Orbita's grid at `1 5`; the filter case with a
 * `url(#glow)` in Egeo's block; the series' case with a `stroke-width` on the curves; the ring's case with the mask's hole at 100 %.
 *
 * The hand of the icons (2027-01-02): three more properties and one rule. Seen red that day with `:not(.icon-own-stroke)`
 * dropped, with an icon given an inline stroke, with Orbita's stroke at 1, with Egeo's cap at `butt` and with a
 * `strokeWidth` without the class.
 *
 * The piece's slot and the wait's steps (2027-01-01): the sixtieth property, and the one loop a costume has. Seen red that
 * day: the motion case with one `animation:` moved out of its media query; the slot's case with its margin written `1rem`; the motion case with two steps' thresholds swapped; the gate case with the gate off the steps' first rule.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { COLOR_THEMES, COLOR_THEME_META, COSTUME_THEMES } from '@/lib/constants/colorTheme';
import { AI_CONTROL_ACCENT_CLASS } from '@/lib/constants/aiAccent';
import { COSTUME_BUTTON_RADIUS_CLASS } from '@/lib/constants/costumeButtonRadius';
import {
  COSTUME_FRAME_RADIUS_CLASS,
  COSTUME_GENERATED_FILL_CLASS,
  COSTUME_PILL_RADIUS_CLASS,
  COSTUME_SCOPE_PROPERTIES,
} from '@/lib/constants/themeCostume';
import { buttonVariants } from '@/components/ui/button';
import { TILE_EYEBROW_CLASS } from '@/components/ui/tile';
import { cn } from '@/lib/utils';
import { INDEX_CLASS, PLACEHOLDER_INDEX_CLASS } from '@/lib/utils/tabletComposition';
import { GLOBALS_CSS, themeBlockBody, themeBlockHeader } from './themeBlocks';

const ROOT = resolve(__dirname, '..');
const source = (file: string) => readFileSync(resolve(ROOT, file), 'utf8');
/** Every `.ts`/`.tsx` under a folder of the repo, as repo-relative paths. */
function listFiles(folder: string): string[] {
  return readdirSync(resolve(ROOT, folder), { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile() && /\.tsx?$/.test(entry.name))
    .map((entry) => relative(ROOT, join(entry.parentPath, entry.name)).replace(/\\/g, '/'));
}

const OPEN_BANNER = '/* ─── Theme costume (DESIGN.md → The Costume Rule) ── */';
const CLOSE_BANNER = '/* ─── End of theme costume ── */';
const GATE = '[data-costume] [data-costume-scope]';
const SCOPE_BLOCK = /^(?:\.dark)?\[data-theme="[^"]+"\] \[data-costume-scope\]$/;

const stripComments = (css: string) => css.replace(/\/\*[\s\S]*?\*\//g, '');

/** The section between the two banners, and the stylesheet without it. */
function splitSection(): { section: string; outside: string } {
  const start = GLOBALS_CSS.indexOf(OPEN_BANNER);
  const end = GLOBALS_CSS.indexOf(CLOSE_BANNER);
  expect(start, 'the opening banner').toBeGreaterThan(-1);
  expect(end, 'the closing banner, after the opening one').toBeGreaterThan(start);
  return {
    section: stripComments(GLOBALS_CSS.slice(start + OPEN_BANNER.length, end)),
    outside: stripComments(GLOBALS_CSS.slice(0, start) + GLOBALS_CSS.slice(end + CLOSE_BANNER.length)),
  };
}

interface Declaration { selectors: string[]; property: string; value: string }
interface Rule { selector: string; atRule: string | null }

/** A small walk over the CSS: every style rule (with its enclosing at-rule) and every declaration with its block stack. */
function walk(css: string): { rules: Rule[]; declarations: Declaration[] } {
  const rules: Rule[] = [];
  const declarations: Declaration[] = [];
  const stack: string[] = [];
  let buffer = '';
  for (const char of css) {
    if (char === '{') {
      const header = buffer.trim();
      const enclosing = stack[stack.length - 1] ?? null;
      // A step of `@keyframes` («0%», «16.67%, 100%») is not a selector.
      if (!header.startsWith('@') && !enclosing?.startsWith('@keyframes')) rules.push({ selector: header, atRule: enclosing?.startsWith('@') ? enclosing : null });
      stack.push(header);
      buffer = '';
    } else if (char === '}' || char === ';') {
      const text = buffer.trim();
      const colon = text.indexOf(':');
      if (text && colon > 0 && stack.length > 0 && !text.startsWith('@')) {
        declarations.push({ selectors: [...stack], property: text.slice(0, colon).trim(), value: text.slice(colon + 1).trim() });
      }
      if (char === '}') stack.pop();
      buffer = '';
    } else {
      buffer += char;
    }
  }
  return { rules, declarations };
}

const PALETTE_THEMES = COLOR_THEMES.filter((theme) => COLOR_THEME_META[theme].costume === null);

describe('a palette theme wears no costume', () => {
  it.each(PALETTE_THEMES.flatMap((theme) => (['light', 'dark'] as const).map((mode) => ({ theme, mode }))))(
    '$theme · $mode: no scope block, no costume property',
    ({ theme, mode }) => {
      const header = themeBlockHeader(theme, mode);
      // The default's light header is a list: its scope block would be written for each half.
      for (const single of header.split(', ')) expect(GLOBALS_CSS).not.toContain(`\n${single} [data-costume-scope] {`);
      expect(themeBlockBody(header)).not.toContain('--costume-');
    },
  );
});

describe('every costume rule is gated, and nothing outside the section paints with one', () => {
  const { section, outside } = splitSection();
  const { rules } = walk(section);

  it('has rules between the banners', () => {
    expect(rules.length).toBeGreaterThan(0);
  });

  it('starts every selector of the section with the gate, inside @media too', () => {
    for (const { selector } of rules) {
      // A comma inside `:is(…)` separates no selector.
      for (const item of selector.split(/,(?![^(]*\))/)) expect(item.trim(), selector).toMatch(new RegExp(`^${GATE.replace(/[[\]]/g, '\\$&')}`));
    }
  });

  it('keeps the primary glow off a focused control and off a control that asks a model', () => {
    const glow = rules.filter(({ selector }) => selector.includes('[data-variant="default"]'));
    expect(glow).toHaveLength(1);
    expect(glow[0].selector.trim().endsWith(':not(.ai-control):not(:focus-visible)')).toBe(true);
    expect(AI_CONTROL_ACCENT_CLASS.split(' ')[0]).toBe('ai-control');
  });

  it('reads a costume token outside the section only inside a scope block, to compose another costume token — and in the popper sheet’s radius', () => {
    const readers = walk(outside).declarations.filter(({ value }) => value.includes('var(--costume-'));
    const painters = readers.filter(({ selectors }) => !SCOPE_BLOCK.test(selectors[selectors.length - 1]));
    // The ONE rule outside the banners that paints with a scope property, always with today's value as fallback.
    expect(painters.map(({ selectors, property, value }) => `${selectors[selectors.length - 1]} { ${property}: ${value} }`)).toEqual([
      `[data-popper-sheet] { border-radius: ${POPPER_SHEET_RADIUS} }`,
    ]);
    for (const { selectors, property } of readers.filter((reader) => !painters.includes(reader))) {
      const block = selectors[selectors.length - 1];
      expect(property.startsWith('--costume-'), `${block} { ${property} }`).toBe(true);
    }
  });
});

/** The popper sheet's top corners: the costume's frame radius, else the 10px of every palette theme. */
const POPPER_SHEET_RADIUS = 'var(--costume-control-frame-radius, 10px) var(--costume-control-frame-radius, 10px) 0 0';

describe('the scope properties', () => {
  it('lists the sixty-three properties in the contract order', () => {
    expect(COSTUME_SCOPE_PROPERTIES).toHaveLength(63);
    expect(COSTUME_SCOPE_PROPERTIES).toEqual([
      '--radius',
      '--radius-2xl',
      '--costume-ground',
      '--costume-ornament',
      '--costume-tile-image',
      '--costume-tile-image-position',
      '--costume-tile-image-size',
      '--costume-tile-shadow',
      '--costume-tile-radius',
      '--costume-tile-border-width',
      '--costume-tile-border-color',
      '--costume-heading-font',
      '--costume-heading-weight',
      '--costume-heading-tracking',
      '--costume-heading-case',
      '--costume-heading-size',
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
      '--costume-header-band',
      '--costume-header-band-height',
      '--costume-primary-glow',
      '--costume-control-frame-radius',
      '--costume-control-pill-radius',
      '--costume-control-chip-radius',
      '--costume-control-button-radius',
      '--costume-control-switch-on',
      '--costume-page-generated-fill',
      '--costume-accent',
      '--costume-chart-grid',
      '--costume-chart-grid-dash',
      '--costume-chart-grid-width',
      '--costume-chart-line-cap',
      '--costume-chart-line-join',
      '--costume-chart-line-filter',
      '--costume-chart-bar-stroke',
      '--costume-chart-bar-stroke-width',
      '--costume-chart-area-top',
      '--costume-chart-area-bottom',
      '--costume-chart-hero-width',
      '--costume-ring-image',
      '--costume-tip-background',
      '--costume-tip-border',
      '--costume-tip-shadow',
      '--costume-piece-height',
      '--costume-icon-stroke',
      '--costume-icon-cap',
      '--costume-icon-join',
    ]);
  });

  it('has every costume theme declare all of them in its light scope block', () => {
    for (const theme of COSTUME_THEMES) {
      const body = themeBlockBody(`[data-theme="${theme}"] [data-costume-scope]`);
      expect(body, `${theme}'s light scope block`).not.toBeNull();
      for (const property of COSTUME_SCOPE_PROPERTIES) expect(body, `${theme}: ${property}`).toContain(`${property}:`);
    }
  });
});

describe('the hand of the icons', () => {
  const HAND = ['--costume-icon-stroke', '--costume-icon-cap', '--costume-icon-join'];

  it('is never thinner than 1.3 in any scope block that declares it', () => {
    for (const theme of COSTUME_THEMES) {
      for (const header of [`[data-theme="${theme}"] [data-costume-scope]`, `.dark[data-theme="${theme}"] [data-costume-scope]`]) {
        const declared = /--costume-icon-stroke:\s*([^;]+);/.exec(themeBlockBody(header) ?? '')?.[1];
        if (declared !== undefined) expect(Number(declared), header).toBeGreaterThanOrEqual(1.3);
      }
    }
  });

  it.each(['egeo', 'orbita'])('%s keeps lucide’s own pen, in both modes', (theme) => {
    const light = themeBlockBody(`[data-theme="${theme}"] [data-costume-scope]`)!;
    for (const [property, off] of [['--costume-icon-stroke', '2'], ['--costume-icon-cap', 'round'], ['--costume-icon-join', 'round']]) {
      expect(new RegExp(`${property}:\\s*([^;]+);`).exec(light)?.[1], property).toBe(off);
      expect(themeBlockBody(`.dark[data-theme="${theme}"] [data-costume-scope]`) ?? '').not.toContain(property);
    }
  });

  // The rule beats the attribute, so a `strokeWidth` prop is silently lost in a costume without the class.
  it('is asked to keep every lucide stroke width a component sets, but outside the scope', () => {
    const lost: string[] = [];
    // A scan that finds nothing passes on nothing: the milestone's check is the one it must see.
    const seen: string[] = [];
    for (const file of [...listFiles('app'), ...listFiles('components')]) {
      // The registration's checklist is not in the scope: a costume never reaches it.
      if (file === 'components/auth/PasswordRequirements.tsx') continue;
      const text = source(file);
      const names = [...text.matchAll(/import\s*\{([^}]*)\}\s*from\s*['"]lucide-react['"]/g)].flatMap((match) =>
        match[1].split(',').map((name) => name.trim().split(/\s+as\s+/).pop()!).filter(Boolean),
      );
      for (const name of names) {
        for (const element of text.matchAll(new RegExp(`<${name}\\b[^<]*?\\sstrokeWidth=[^<]*`, 'g'))) {
          seen.push(`${file}: ${name}`);
          if (!element[0].includes('icon-own-stroke')) lost.push(`${file}: ${name}`);
        }
      }
    }
    expect(seen).toContain('components/goals/tiles/MilestoneTile.tsx: Check');
    expect(lost).toEqual([]);
  });

  it('is handed back to lucide on paper', () => {
    const print = walk(splitSection().section).declarations.filter(({ selectors }) => selectors[0] === '@media print');
    const values = Object.fromEntries(print.map(({ property, value }) => [property, value]));
    for (const property of HAND) expect(values[property], property).toBe('initial !important');
  });

  it('reaches every lucide icon in scope but one that keeps its own stroke, lucide’s values as the fallbacks', () => {
    const rule = walk(splitSection().section).declarations.filter(({ selectors }) => selectors[selectors.length - 1].includes('.lucide'));
    expect([...new Set(rule.map(({ selectors }) => selectors.join(' › ')))]).toEqual([`${GATE} .lucide:not(.icon-own-stroke)`]);
    expect(Object.fromEntries(rule.map(({ property, value }) => [property, value]))).toEqual({
      'stroke-width': 'var(--costume-icon-stroke, 2)',
      'stroke-linecap': 'var(--costume-icon-cap, round)',
      'stroke-linejoin': 'var(--costume-icon-join, round)',
    });
  });

  it('is escaped by no lucide icon with an inline stroke, and kept out by the milestone’s check', () => {
    const offenders: string[] = [];
    for (const file of [...listFiles('app'), ...listFiles('components')]) {
      const text = source(file);
      const names = [...text.matchAll(/import\s*\{([^}]*)\}\s*from\s*['"]lucide-react['"]/g)].flatMap((match) =>
        match[1].split(',').map((name) => name.trim().split(/\s+as\s+/).pop()!).filter(Boolean),
      );
      for (const name of names) {
        for (const element of text.matchAll(new RegExp(`<${name}\\b[^<]*`, 'g'))) {
          if (/style=\{\{[^}]*strokeWidth/.test(element[0])) offenders.push(`${file}: ${name}`);
        }
      }
    }
    expect(offenders).toEqual([]);
    expect(source('components/goals/tiles/MilestoneTile.tsx')).toMatch(/<Check className="icon-own-stroke [^"]*"[^>]*strokeWidth=\{3\}/);
  });
});

describe('a tile’s own shape and border', () => {
  const { rules } = walk(splitSection().section);
  const selectorsOf = (part: string) => rules.filter(({ selector }) => selector.includes(part)).map(({ selector }) => selector.split(',').map((item) => item.trim()));
  const declarationsOf = (property: string) => walk(splitSection().section).declarations.filter((declaration) => declaration.property === property && !declaration.selectors.includes('@media print'));

  it('shapes a tile, a dialog and an alert dialog, never a drawer', () => {
    const shaped = declarationsOf('border-radius');
    expect(shaped.map(({ value }) => value)).toEqual(['var(--costume-tile-radius)']);
    expect(shaped[0].selectors[0].split(',').map((item) => item.trim())).toEqual([
      `${GATE} [data-tile]`,
      `${GATE}[data-slot="dialog-content"][data-costume-frame]`,
      `${GATE}[data-slot="alert-dialog-content"][data-costume-frame]`,
    ]);
    expect(selectorsOf('drawer')).toEqual([]);
  });

  it('leaves a generated tile the AI accent’s border', () => {
    const bordered = (property: string) => declarationsOf(property).flatMap(({ selectors }) => selectors[0].split(',').map((item) => item.trim()));
    expect(bordered('border-width')).toEqual([`${GATE} [data-tile]:not([data-generated])`]);
    // A modal, dialog and drawer alike, takes the frame's colour on its own 1px.
    expect(bordered('border-color')).toEqual([`${GATE} [data-tile]:not([data-generated])`, `${GATE}[data-costume-frame]`]);
  });

  // The rules above are unlayered: only an important utility keeps a tile without its card.
  it('leaves flat the tiles that give their card up: the landscape index’s rows and its placeholders', () => {
    for (const classes of [INDEX_CLASS, PLACEHOLDER_INDEX_CLASS]) {
      const flattened = classes.split(' ').filter((token) => /\]:(?:rounded-none|border-0|shadow-none)!?$/.test(token));
      expect(flattened).toHaveLength(3);
      for (const token of flattened) expect(token.endsWith('!'), token).toBe(true);
    }
  });

  /** Every opening tag of one of `names`, whole: a `>` inside braces or a string (an arrow, a nested element) does not close it. */
  function openingTags(text: string, names: string): string[] {
    return [...text.matchAll(new RegExp(`<(?:${names})(?=[\\s/>])`, 'g'))].map(({ index }) => {
      let depth = 0;
      let quote = '';
      for (let end = index; end < text.length; end++) {
        const char = text[end];
        if (quote) quote = char === quote && text[end - 1] !== '\\' ? '' : quote;
        // An apostrophe of the prose between two nested elements opens no string: only one that follows code does.
        else if (char === '"' || ((char === "'" || char === '`') && /[=({[,:?&|+\s]/.test(text[end - 1]))) quote = char;
        else if (char === '{') depth++;
        else if (char === '}') depth--;
        else if (char === '>' && depth === 0) return text.slice(index, end + 1);
      }
      return text.slice(index);
    });
  }

  /** The tag's own `className`, a nested element's left out: what stands at brace depth 0. */
  function ownClassName(tag: string): string {
    let depth = 0;
    for (let at = 0; at < tag.length; at++) {
      if (depth === 0 && tag.startsWith('className=', at)) {
        const value = tag.slice(at + 'className='.length);
        if (value[0] === '"') return value.slice(0, value.indexOf('"', 1) + 1);
        let open = 0;
        for (let end = 0; end < value.length; end++) {
          if (value[end] === '{') open++;
          if (value[end] === '}' && --open === 0) return value.slice(0, end + 1);
        }
      }
      if (tag[at] === '{') depth++;
      if (tag[at] === '}') depth--;
    }
    return '';
  }

  const screens = [...listFiles('components'), ...listFiles('app')].filter((file) => file.endsWith('.tsx'));

  it('is beaten by an important utility alone: no tile gives up its corner, border or shadow with a plain one', () => {
    const PLAIN = /(?:^|[\s'"`:{])(?:rounded-none|border-0|border-transparent|shadow-none)(?=[\s'"`}]|$)/;
    const read = screens.flatMap((file) => {
      const text = source(file);
      return openingTags(text, 'Tile|ErrorNotice|TileRowShell').map((tag) => {
        const own = ownClassName(tag);
        // A class handed by name is read where the file declares it; one a wrapper forwards is not read.
        const named = [...own.matchAll(/\b[A-Z][A-Z_]+\b/g)].map(([name]) => new RegExp(`const ${name} =[^;]*;`).exec(text)?.[0] ?? '');
        return { file, classes: [own, ...named].join(' ') };
      });
    });
    expect(read.filter(({ classes }) => PLAIN.test(classes))).toEqual([]);
    // What the scan reads: a class behind an arrow and a nested element, and (below) one handed by name.
    const tag = "<Tile onOpen={() => open()} aside={<span className=\"font-mono\">l'anno</span>} className=\"shadow-none\">";
    expect(ownClassName(openingTags(`${tag}x</Tile>`, 'Tile')[0])).toBe('"shadow-none"');
    expect(read.some(({ classes }) => classes.includes('border-transparent! bg-muted shadow-none!'))).toBe(true);
  });

  it('finds every card drawn with the tile’s surface: each carries the hook the frame is painted on', () => {
    const files = screens.filter((file) => source(file).includes('TILE_SURFACE_CLASS'));
    expect(files.length).toBeGreaterThan(4);
    const cards = files.flatMap((file) => {
      const text = source(file);
      const names = ['TILE_SURFACE_CLASS', ...[...text.matchAll(/const ([A-Z_]+) = cn\(TILE_SURFACE_CLASS/g)].map((match) => match[1])];
      return openingTags(text, '[a-z][\\w.]*').filter((tag) => names.some((name) => ownClassName(tag).includes(name))).map((tag) => ({ file, tag }));
    });
    expect(cards.length).toBeGreaterThan(8);
    expect(cards.filter(({ tag }) => !tag.includes('data-tile')).map(({ file, tag }) => `${file}: ${tag.slice(0, 90)}`)).toEqual([]);
    expect(source('components/assets/AndamentoTabSkeleton.tsx')).toContain('data-tile="" className="flex flex-col gap-2 rounded-2xl');
  });

  it('gives the index’s own card, which is no tile, the tile’s corner and the colour of its border', () => {
    expect(INDEX_CLASS.split(' ')).toContain('max-desktop:@[880px]:rounded-[var(--costume-tile-radius,var(--radius-2xl))]');
    expect(INDEX_CLASS.split(' ')).toContain('max-desktop:@[880px]:border-[color:var(--costume-tile-border-color,var(--border))]');
  });

  it('shapes the button that fills a closed row as the row', () => {
    expect(source('components/ui/tile.tsx')).toContain('rounded-[var(--costume-tile-radius,var(--radius-2xl))] px-5');
  });
});

describe('the charts’ dress', () => {
  const { rules, declarations } = walk(splitSection().section);
  const painted = (selector: string) =>
    Object.fromEntries(declarations.filter(({ selectors }) => selectors.length === 1 && selectors[0].split(',').some((item) => item.trim() === `${GATE} ${selector}`)).map(({ property, value }) => [property, value]));

  it('paints recharts by its own classes, so no chart file names a costume', () => {
    expect(painted('.recharts-cartesian-grid line')).toEqual({
      stroke: 'var(--costume-chart-grid)',
      'stroke-dasharray': 'var(--costume-chart-grid-dash)',
      'stroke-width': 'var(--costume-chart-grid-width)',
      'stroke-opacity': '1',
    });
    expect(painted('.recharts-bar-rectangle path:not([stroke])')).toEqual({
      stroke: 'var(--costume-chart-bar-stroke)',
      'stroke-width': 'var(--costume-chart-bar-stroke-width)',
    });
  });

  it('gives a series its caps, its joins and a filter, never a width', () => {
    const series = { 'stroke-linecap': 'var(--costume-chart-line-cap)', 'stroke-linejoin': 'var(--costume-chart-line-join)', filter: 'var(--costume-chart-line-filter)' };
    expect(painted('.recharts-line-curve')).toEqual(series);
    expect(painted('.recharts-area-curve')).toEqual(series);
    expect(rules.filter(({ selector }) => selector.includes('.recharts-'))).toHaveLength(3);
  });

  it('keeps a ring’s ornament in the band between the arcs and the figure, and off when the figure reaches it', () => {
    const ring = painted('.costume-ring::before');
    expect(ring.background).toBe('var(--costume-ring-image)');
    // The arcs start at 77 % of the radius (38,5 of 50); `RING_ORNAMENT_INNER` (62 %) is where a costume begins to draw.
    expect(ring['mask-image']).toBe('radial-gradient(closest-side, transparent 60%, #000 61%, #000 77%, transparent 77%)');
    expect(painted('.costume-ring[data-ring-ornament="off"]::before')).toEqual({ display: 'none' });
  });

  const OFF: Record<string, string> = {
    '--costume-chart-grid': 'var(--border)',
    '--costume-chart-grid-dash': '3 3',
    '--costume-chart-grid-width': '1px',
    '--costume-chart-line-cap': 'butt',
    '--costume-chart-line-join': 'miter',
    '--costume-chart-line-filter': 'none',
    '--costume-chart-bar-stroke': 'none',
    '--costume-chart-bar-stroke-width': '0',
    '--costume-chart-area-top': '0.22',
    '--costume-chart-area-bottom': '0',
    '--costume-chart-hero-width': '1.5',
    '--costume-ring-image': 'none',
    '--costume-tip-background': 'initial',
    '--costume-tip-border': 'initial',
    '--costume-tip-shadow': 'initial',
  };

  // A costume that turns one on leaves this list, with its own values in the guide.
  it.each(['egeo', 'orbita'])('%s keeps every one of the fifteen at «off», in both modes', (theme) => {
    const blocks = walk(stripComments(GLOBALS_CSS)).declarations.filter(({ selectors }) => selectors.length === 1 && SCOPE_BLOCK.test(selectors[0]) && selectors[0].includes(`"${theme}"`));
    const declared = blocks.filter(({ property }) => property in OFF);
    expect(Object.fromEntries(declared.map(({ property, value }) => [property, value]))).toEqual(OFF);
    expect(declared).toHaveLength(15);
  });

  it('prints the charts as the palette draws them', () => {
    const print = declarations.filter(({ selectors, property }) => selectors[0] === '@media print' && property in OFF);
    expect(Object.fromEntries(print.map(({ property, value }) => [property, value]))).toEqual(
      Object.fromEntries(Object.entries(OFF).map(([property, value]) => [property, `${value} !important`])),
    );
  });

  // A filter reference that does not resolve blanks the whole series: a CSS filter function, never `url(#…)`.
  it('names no svg reference in a scope block', () => {
    const scoped = walk(stripComments(GLOBALS_CSS)).declarations.filter(({ selectors }) => SCOPE_BLOCK.test(selectors[selectors.length - 1]));
    expect(scoped.length).toBeGreaterThan(100);
    expect(scoped.filter(({ value }) => /url\(\s*["']?#/.test(value))).toEqual([]);
  });

  it('reads the tooltips’ three properties only through a var() with a fallback', () => {
    const reads = [...listFiles('components'), ...listFiles('app'), ...listFiles('lib')].flatMap((file) =>
      [...source(file).matchAll(/var\((--costume-tip-[a-z]+)\s*(.)/g)].map(([, property, next]) => ({ file, property, next })),
    );
    expect(new Set(reads.map(({ property }) => property))).toEqual(new Set(['--costume-tip-background', '--costume-tip-border', '--costume-tip-shadow']));
    expect(reads.filter(({ next }) => next !== ',')).toEqual([]);
    expect(GLOBALS_CSS).not.toContain('var(--costume-tip-');
  });
});

describe('the initial', () => {
  // A `::first-letter` rule that changes nothing still moves the glyphs after it (37 captures of 62, 2026-12-31).
  it('exists only where a costume floats one', () => {
    const initial = walk(splitSection().section).rules.filter(({ selector }) => selector.includes('::first-letter'));
    expect(initial.map(({ atRule }) => atRule)).toEqual(['@container not style(--costume-heading-initial-float: none)']);
  });
});

describe('the control radii are layered', () => {
  it('reads each costume radius with today’s value as its fallback', () => {
    expect(COSTUME_PILL_RADIUS_CLASS).toBe('rounded-[var(--costume-control-pill-radius,calc(infinity*1px))]');
    expect(COSTUME_FRAME_RADIUS_CLASS).toBe('rounded-[var(--costume-control-frame-radius,calc(var(--radius)_+_4px))]');
    expect(COSTUME_BUTTON_RADIUS_CLASS).toBe('rounded-[var(--costume-control-button-radius,calc(var(--radius)_-_2px))]');
  });

  it('reads the generated fill with today’s 40 % of --muted as its fallback', () => {
    expect(COSTUME_GENERATED_FILL_CLASS).toBe('bg-[color:var(--costume-page-generated-fill,color-mix(in_oklab,var(--muted)_40%,transparent))]');
  });

  it('survives a caller’s padding through cn()', () => {
    expect(cn(COSTUME_PILL_RADIUS_CLASS, 'px-3').split(' ')).toContain(COSTUME_PILL_RADIUS_CLASS);
    expect(cn(COSTUME_FRAME_RADIUS_CLASS, 'p-4').split(' ')).toContain(COSTUME_FRAME_RADIUS_CLASS);
  });
});

describe('the sites read the costume radii, not a literal', () => {
  // The pill and chip sites (temi.md § Il costume, «Three radii»); `PageTabBar.tsx` and `ExpenseTable.tsx` are
  // read apart, because each keeps a round dot.
  const PILL_AND_CHIP_FILES = [
    'components/layout/BottomNavigation.tsx',
    'components/ui/segmented-pill.tsx',
    'components/ui/switch.tsx',
    'components/ui/composition-list.tsx',
    'components/ui/composition-bar.tsx',
    'components/ui/ranked-rows.tsx',
    'components/dashboard/overview/ObiettivoTile.tsx',
    'components/cashflow/budget/BudgetTrack.tsx',
    'components/cashflow/cost-centers/tiles/CentriTile.tsx',
    'components/cashflow/cost-centers/tiles/SottocategorieTile.tsx',
    'components/assets/AssetRow.tsx',
    'components/assets/StrumentiTile.tsx',
    'components/cashflow/budget/BudgetImpostazioni.tsx',
    'components/dashboard/overview/PatrimonioTile.tsx',
    'components/dividends/tiles/IncassoNettoTile.tsx',
    'components/assets/tiles/MovimentiTile.tsx',
    'components/dividends/CalendarDayCell.tsx',
    'components/dividends/tiles/AffidabilitaTile.tsx',
    'components/layout/ThemePicker.tsx',
    // The period picker's preset chips on Cashflow (2026-11-22: the list of that day had read the primitive as
    // having no caller, and they stayed round under Orbita).
    'components/ui/chip.tsx',
  ];
  const FRAME_FILES = [
    'components/ui/popover.tsx',
    'components/ui/choice-list.tsx',
    'components/dividends/DividendiDettaglio.tsx',
    'components/dividends/ProvisionalCouponBanner.tsx',
  ];
  // A literal pill end, or a literal radius other than a legend swatch's 2px.
  const LITERAL_RADIUS = /\brounded-(?:[lr]-)?full\b|\brounded-\[(?!2px\])\d+px\]/;
  const CHIP_ROUNDED = 'rounded-[var(--costume-control-chip-radius,0.25rem)]';

  it.each(PILL_AND_CHIP_FILES)('%s has no literal pill end nor literal chip radius', (file) => {
    const hits = source(file).split('\n').filter((line) => LITERAL_RADIUS.test(line));
    expect(hits, file).toEqual([]);
  });

  it.each(FRAME_FILES)('%s takes the frame class and no rounded-xl', (file) => {
    const text = source(file);
    expect(text).toContain('COSTUME_FRAME_RADIUS_CLASS');
    expect(text).not.toMatch(/\brounded-xl\b/);
  });

  it.each(['components/layout/ThemePicker.tsx', 'components/expenses/ExpenseTable.tsx'])('%s squares its 0.25rem chip through the chip radius', (file) => {
    expect(source(file)).toContain(CHIP_ROUNDED);
  });

  // The buttons and the sidebar's rows: the active pill and the row the pointer rests on are one shape.
  it.each(['components/ui/button.tsx', 'components/layout/Sidebar.tsx'])('%s takes the button radius and no rounded-md', (file) => {
    const text = source(file);
    expect(text).toContain('COSTUME_BUTTON_RADIUS_CLASS');
    expect(text).not.toMatch(/\brounded-md\b/);
  });

  it('gives a sidebar row the button radius in the primitive', () => {
    const variants = source('components/ui/sidebar.tsx').split('const sidebarMenuButtonVariants = cva(')[1].split('variants: {')[0];
    expect(variants).toContain('COSTUME_BUTTON_RADIUS_CLASS');
    expect(variants).not.toMatch(/\brounded-md\b/);
  });

  it('lets a caller’s own radius win on a button', () => {
    expect(cn(buttonVariants({ size: 'sm', className: 'rounded-full' })).split(' ').filter((token) => token.startsWith('rounded-'))).toEqual(['rounded-full']);
  });

  it('gives the popper sheet the frame radius on its top corners', () => {
    const rule = /\n\[data-popper-sheet\] \{([^}]*)\}/.exec(GLOBALS_CSS);
    expect(rule, 'the [data-popper-sheet] rule').not.toBeNull();
    expect(rule![1]).toContain(`border-radius: ${POPPER_SHEET_RADIUS};`);
  });

  it('has no hsl() around an oklch token under components/', () => {
    const offenders = listFiles('components').filter((file) => source(file).includes('hsl(var(--'));
    expect(offenders).toEqual([]);
  });

  it('paints the dark switch track through the costume, today’s blue as the fallback', () => {
    const text = source('components/ui/switch.tsx');
    expect(text).toContain('dark:data-[state=checked]:bg-[var(--costume-control-switch-on,oklch(54.6%_0.245_262.881))]');
    expect(text).not.toContain('blue-600');
  });
});

describe('the place of a costume’s piece', () => {
  const { section } = splitSection();

  it('is sized on a screen of 1440 and more, its margin gone with its height', () => {
    const slot = walk(section).declarations.filter(({ selectors }) => selectors[selectors.length - 1].endsWith('.costume-piece-slot'));
    expect([...new Set(slot.map(({ selectors }) => selectors.join(' › ')))]).toEqual([`@media screen and (min-width: 1440px) › ${GATE} .costume-piece-slot`]);
    expect(Object.fromEntries(slot.map(({ property, value }) => [property, value]))).toEqual({
      display: 'block',
      height: 'var(--costume-piece-height, 0px)',
      'margin-block-end': 'min(var(--costume-piece-height, 0px), 1rem)',
    });
  });
});

describe('the drawing in a wait', () => {
  const { section } = splitSection();
  const { declarations } = walk(section);

  it('moves only where motion is welcome, each step but the first on its own keyframes', () => {
    const loops = declarations.filter(({ property, value }) => property.startsWith('animation') && value.includes('costume-wait-'));
    expect(loops.map(({ value }) => value.split(' ')[0])).toEqual(['costume-wait-2', 'costume-wait-3', 'costume-wait-4', 'costume-wait-5']);
    for (const { selectors, value } of loops) expect(selectors[0], value).toBe('@media (prefers-reduced-motion: no-preference)');
    // Six beats of 300ms: step N lights at beat N − 1, so the fifth stays two beats, and no step fades.
    for (const { value } of loops) {
      const step = Number(value.split(' ')[0].slice(-1));
      const lights = String(Math.round(((step - 1) / 6) * 10000) / 100);
      expect(value).toBe(`costume-wait-${step} 1800ms step-end infinite`);
      expect(section).toContain(`@keyframes costume-wait-${step} { 0% { opacity: 0; } ${lights}%, 100% { opacity: 1; } }`);
    }
    // No other animation in the section, so none that forgets the query.
    expect(declarations.filter(({ property }) => property.startsWith('animation'))).toHaveLength(loops.length);
  });

  it('stands still with the first three steps lit', () => {
    const still = declarations.filter(({ selectors, property }) => selectors.length === 1 && selectors[0].includes('.costume-wait-step') && property === 'opacity');
    expect(still.map(({ selectors, value }) => [selectors[0].replace(`${GATE} `, ''), value])).toEqual([
      ['.costume-wait-step', '0'],
      [".costume-wait-step:is([data-step='1'], [data-step='2'], [data-step='3'])", '1'],
    ]);
  });
});

describe('paper is the palette’s', () => {
  it('resets each of the scope properties in the section’s print block, each !important', () => {
    const { section } = splitSection();
    const print = walk(section).declarations.filter(
      ({ selectors }) => selectors.length === 2 && selectors[0] === '@media print' && selectors[1] === GATE,
    );
    const declared = new Map(print.map(({ property, value }) => [property, value]));
    for (const property of COSTUME_SCOPE_PROPERTIES) {
      expect(declared.has(property), `${property} in the print block`).toBe(true);
      expect(declared.get(property), property).toMatch(/ !important$/);
    }
    expect(declared.size).toBe(COSTUME_SCOPE_PROPERTIES.length);
    // The palette block's own radius, handed back from <html>.
    expect(declared.get('--radius')).toBe('inherit !important');
  });

  it('hides the emblem on paper: it is React, the reset cannot reach it', () => {
    const svgClass = /className="([^"]*)"/.exec(source('components/ui/theme-costume.tsx').split('export function EmblemSvg')[1] ?? '');
    expect(svgClass?.[1].split(' ')).toContain('print:hidden');
  });
});

describe('the boxes inside a tile or a modal are frames', () => {
  const FRAME_BOX_FILES = [
    'components/ui/card.tsx',
    'components/ui/link-banner.tsx',
    'components/ui/question-card.tsx',
    'components/allocation/consulente/ConsulenteInterviewScene.tsx',
    'components/allocation/consulente/ConsulenteRun.tsx',
    'components/allocation/consulente/ConsulenteWizard.tsx',
    'components/assets/compravendita/CompravenditaScreens.tsx',
    'components/assets/compravendita/CompravenditaWizard.tsx',
    'components/assistant/AssistantComposer.tsx',
    'components/assistant/AssistantConversazioneTile.tsx',
    'components/assistant/AssistantQuestionBlock.tsx',
    'components/assistant/AssistantStreamingResponse.tsx',
    'components/assistant/ExpenseProposalCard.tsx',
    'components/assistant/GoalProposalCard.tsx',
    'components/assistant/AssistantPreferencesFields.tsx',
    'components/assistant/AssistantRouteChooser.tsx',
    'components/fire-simulations/FireParametri.tsx',
    'components/monte-carlo/tiles/ParametriTile.tsx',
    'components/performance/AIAnalysisDialog.tsx',
    'components/DeleteDummyDataDialog.tsx',
    'components/assets/AssetMovementsDialog.tsx',
    'components/assets/TaxCalculatorModal.tsx',
    'components/assets/TransactionDialog.tsx',
    'components/expenses/ExpenseDialog.tsx',
    'components/expenses/CategoryManagementDialog.tsx',
  ];
  // `rounded-xl` on every corner or on one side: the run's active stage rounded its ends by itself.
  const ROUNDED_XL = /\brounded-(?:[tblr]-)?xl\b/;

  it.each(FRAME_BOX_FILES)('%s takes the frame class and no rounded-xl', (file) => {
    const text = source(file);
    expect(text).toContain('COSTUME_FRAME_RADIUS_CLASS');
    expect(text.split('\n').filter((line) => ROUNDED_XL.test(line)), file).toEqual([]);
  });

  // A variant cannot be composed with a constant: the class is written whole, under its `max-desktop:` prefix.
  it('squares the model dialog’s mode options below desktop through the frame radius', () => {
    const text = source('components/allocation/IdealCompositionDialog.tsx');
    expect(text).toContain(`max-desktop:${COSTUME_FRAME_RADIUS_CLASS}`);
    expect(text).not.toMatch(ROUNDED_XL);
  });

  it.each([
    { file: 'components/assistant/AssistantQuestionBlock.tsx', tiles: 2 },
    { file: 'components/assistant/ExpenseProposalCard.tsx', tiles: 1 },
    { file: 'components/assistant/GoalProposalCard.tsx', tiles: 1 },
  ])('$file paints its $tiles generated sub-tile(s) through the generated fill', ({ file, tiles }) => {
    const lines = source(file).split('\n');
    expect(lines.filter((line) => line.includes('bg-muted/40')), file).toEqual([]);
    expect(lines.filter((line) => line.includes('className') && line.includes('COSTUME_GENERATED_FILL_CLASS'))).toHaveLength(tiles);
  });
});

describe('the bars, pills and chips of the pages read the costume radii', () => {
  // A literal pill end, or a literal radius other than a legend swatch's 2px.
  const LITERAL_RADIUS = /\brounded-(?:[lr]-)?full\b|\brounded-\[(?!2px\])\d+px\]/;
  const literals = (file: string) => source(file).split('\n').filter((line) => LITERAL_RADIUS.test(line));

  const NO_LITERAL_FILES = [
    'components/performance/tiles/AttribuzioneTile.tsx',
    'components/performance/tiles/PlusvalenzeTile.tsx',
    'components/performance/MonthlyReturnsHeatmap.tsx',
    'app/dashboard/performance/page.tsx',
    'components/history/tiles/DriverTile.tsx',
    'components/history/tiles/RaddoppiTile.tsx',
    'components/cashflow/ConfrontoAnnualeSection.tsx',
    'components/cashflow/analisi/tiles/CambiatoTile.tsx',
    'components/allocation/ActionChip.tsx',
    'components/allocation/tiles/EsposizioneTile.tsx',
    'components/allocation/OptimizerReport.tsx',
    'components/allocation/tiles/PortafoglioModelloTile.tsx',
    'components/allocation/tiles/QuestoMeseTile.tsx',
    'components/allocation/tiles/accumuloShared.tsx',
    'components/allocation/ObiettiviDialog.tsx',
    'components/allocation/tiles/ObiettiviTile.tsx',
    'components/allocation/tiles/PianoTile.tsx',
    'components/pension/tiles/AnnoFiscaleTile.tsx',
    'components/pension/tiles/FondoOggiTile.tsx',
    'components/fire-simulations/tiles/TraguardoTile.tsx',
    'components/fire-simulations/coast/tiles/CoastTraguardoTile.tsx',
    'components/monte-carlo/tiles/ScenariConfrontoTile.tsx',
    'components/monte-carlo/tiles/ProbabilitaTile.tsx',
    'components/goals/tiles/TraiettoriaTile.tsx',
    'components/hall-of-fame/RecordRows.tsx',
    'components/assistant/GoalProposalCard.tsx',
    'components/assistant/tiles/PatrimonioContestoTile.tsx',
    'components/settings/tabs/AllocazioneTab.tsx',
    'components/assets/AssetMovementsDialog.tsx',
    'components/expenses/ExpenseDialog.tsx',
  ];
  // Two dots in the Evoluzione legend: the user's note and the app's ring.
  const TWO_ROUND_THINGS = [
    { file: 'components/history/tiles/EvoluzioneTile.tsx', stays: ['inline-block h-2 w-2 rounded-full', 'inline-block h-2 w-2 rounded-full border-[1.5px] bg-card'] },
  ];
  // The one round thing each of these keeps in every theme: a dot, a knob, a spinner, a round icon button.
  const ONE_ROUND_THING = [
    { file: 'components/goals/tiles/ObiettiviTile.tsx', stays: 'h-2.5 w-2.5 shrink-0 rounded-full' },
    { file: 'app/dashboard/settings/page.tsx', stays: 'h-1.5 w-1.5 shrink-0 rounded-full' },
    { file: 'components/settings/tabs/AspettoTab.tsx', stays: 'absolute right-2 top-2 h-2 w-2 rounded-full' },
    { file: 'components/allocation/TargetTick.tsx', stays: 'size-[9px] -translate-x-1/2 -translate-y-1/2 rounded-full' },
    { file: 'components/settings/tabs/GeneraleTab.tsx', stays: 'h-3 w-3 animate-spin rounded-full' },
    { file: 'components/performance/tiles/RendimentoTile.tsx', stays: 'h-3 w-3 animate-spin rounded-full' },
    { file: 'components/performance/PerformancePeriodPicker.tsx', stays: 'h-11 w-11 shrink-0 items-center justify-center rounded-full' },
  ];

  it.each(NO_LITERAL_FILES)('%s has no literal pill end nor literal chip radius', (file) => {
    expect(literals(file), file).toEqual([]);
  });

  it.each(TWO_ROUND_THINGS)('$file keeps two round dots and no other literal', ({ file, stays }) => {
    const hits = literals(file);
    expect(hits, file).toHaveLength(2);
    expect(hits[0]).toContain(stays[0]);
    expect(hits[1]).toContain(stays[1]);
  });

  it.each(ONE_ROUND_THING)('$file keeps one round thing and no other literal', ({ file, stays }) => {
    const hits = literals(file);
    expect(hits, file).toHaveLength(1);
    expect(hits[0]).toContain(stays);
  });
});

describe('every visible modal title wears the costume face', () => {
  // A selector's sheet is a modal too: its title takes `.costume-title` and prints its string through
  // `HeadingText`, as `ResponsiveModal`'s does. `AlertDialogTitle` adds the class itself; `command.tsx`'s title
  // sits in an `sr-only` header, where no face is read.
  const PRIMITIVES = ['components/ui/dialog.tsx', 'components/ui/drawer.tsx', 'components/ui/alert-dialog.tsx'];
  const UNSEEN = ['components/ui/command.tsx'];
  const titles = [...listFiles('components'), ...listFiles('app')]
    .filter((file) => !PRIMITIVES.includes(file) && !UNSEEN.includes(file) && !file.endsWith('.stories.tsx'))
    .flatMap((file) =>
      [...source(file).matchAll(/<(DrawerTitle|DialogTitle)\b([^>]*)>([\s\S]*?)<\/\1>/g)].map((match) => ({
        file,
        tag: match[2].trim(),
        body: match[3].trim(),
      })),
    );

  it('reads the two shells of `ResponsiveModal` and the three selector sheets', () => {
    expect(titles.map(({ file }) => file).sort()).toEqual([
      'components/ui/multi-select.tsx',
      'components/ui/period-picker.tsx',
      'components/ui/responsive-modal.tsx',
      'components/ui/responsive-modal.tsx',
      'components/ui/searchable-combobox.tsx',
    ]);
  });

  it.each(titles)('$file: the title carries the class and its string goes through HeadingText', ({ tag, body }) => {
    expect(tag).toContain('costume-title');
    expect(body).toContain('<HeadingText text=');
  });

  it('the alert dialog’s title carries the class in the primitive', () => {
    expect(source('components/ui/alert-dialog.tsx')).toContain('"costume-title ');
  });
});

describe('every page header names its emblem', () => {
  // A page's guided paths wear the page's mark: Compravendita Patrimonio's, the Consulente and the plan Allocazione's,
  // the first steps the Panoramica's.
  it.each([
    { file: 'components/dashboard/overview/PanoramicaPage.tsx', id: 'panoramica' },
    { file: 'components/primi-passi/PrimiPassiClient.tsx', id: 'panoramica' },
    { file: 'app/dashboard/assets/page.tsx', id: 'patrimonio' },
    { file: 'components/assets/compravendita/CompravenditaClient.tsx', id: 'patrimonio' },
    { file: 'components/cashflow/CashflowPageClient.tsx', id: 'cashflow' },
    { file: 'components/cashflow/AnalisiTab.tsx', id: 'analisi' },
    { file: 'app/dashboard/performance/page.tsx', id: 'rendimenti' },
    { file: 'app/dashboard/history/page.tsx', id: 'storico' },
    { file: 'app/dashboard/allocation/page.tsx', id: 'allocazione' },
    { file: 'components/allocation/consulente/ConsulenteClient.tsx', id: 'allocazione' },
    { file: 'components/allocation/piano/PianoClient.tsx', id: 'allocazione' },
    { file: 'app/dashboard/pension/page.tsx', id: 'previdenza' },
    { file: 'app/dashboard/fire-simulations/page.tsx', id: 'fire' },
    { file: 'app/dashboard/hall-of-fame/page.tsx', id: 'hall-of-fame' },
    { file: 'components/assistant/AssistantHeader.tsx', id: 'assistente' },
    { file: 'app/dashboard/settings/page.tsx', id: 'impostazioni' },
  ])('$file passes $id', ({ file, id }) => {
    const text = source(file);
    const headers = text.split('<PageHeader').length - 1;
    expect(headers, `${file}: its page headers`).toBeGreaterThan(0);
    // Impostazioni spreads one props object into its headers; every other host writes the prop on each.
    const named = text.split(`emblem="${id}"`).length - 1;
    if (named === 0) expect(text).toContain(`emblem: '${id}'`);
    else expect(named).toBe(headers);
  });
});

describe('the eyebrow colour is layered', () => {
  it('reads the costume colour with today’s ink as its fallback', () => {
    expect(TILE_EYEBROW_CLASS).toContain('var(--costume-eyebrow-color,var(--muted-foreground))');
  });

  it('lets a caller’s colour win through cn()', () => {
    const merged = cn(TILE_EYEBROW_CLASS, 'text-destructive').split(' ');
    expect(merged).toContain('text-destructive');
    expect(merged.filter((token) => token.startsWith('text-[color:'))).toEqual([]);
  });
});
