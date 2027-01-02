/**
 * A costume's React parts, on demand (DESIGN.md → The Costume Rule, doc/guide/temi.md § Il costume, 2026-12-31): one
 * module per costume under `components/costumes/`, a loader for each costume of the registry and for no other theme,
 * drawings painted with scope tokens and never with a literal, and one door to the modules — a second importer would
 * put a costume's drawings back in the chunks every reader downloads.
 *
 * Seen red on 2026-12-31: the loaders' case with `cyberpunk` given a costume in the registry and no loader; the literal
 * scan with a path stroked `#c8a24a`; the paint case with the arguments of `color-mix` swapped; the one-door case with
 * `theme-costume.tsx` importing Egeo's module.
 *
 * What the registry says of a costume before its module arrives — a piece and its height, a drawing beside an absence, one in
 * a wait — is what the module brings, and what the stylesheet sizes. Seen red on 2027-01-01: Orbita's `piece` set to `null`
 * in the registry; `--costume-piece-height: 40px` in its scope block.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/firebase/config', () => ({ auth: { currentUser: null }, db: {} }));
vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ user: null }) }));
vi.mock('@/lib/services/userPreferencesService', () => ({ getUserPreferences: vi.fn(), setUserPreferences: vi.fn() }));

import { COSTUME_LOADER_THEMES } from '@/contexts/ColorThemeContext';
import { COLOR_THEME_META, COSTUME_THEMES } from '@/lib/constants/colorTheme';
import { COSTUME_PAINT, WAIT_ART_BOX, chartPaint, paintAt, resolveEmblem, type CostumeParts, type EmblemArt } from '@/lib/constants/themeCostume';
import { themeBlockBody } from './themeBlocks';

const ROOT = resolve(__dirname, '..');
const COSTUMES_FOLDER = 'components/costumes';
const listFiles = (folder: string) =>
  readdirSync(resolve(ROOT, folder), { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile() && /\.tsx?$/.test(entry.name))
    .map((entry) => relative(ROOT, join(entry.parentPath, entry.name)).replace(/\\/g, '/'));
const source = (file: string) => readFileSync(resolve(ROOT, file), 'utf8');
/** A colour written by hand: a colour function, a hexadecimal, or a string that holds one of CSS's common colour names. */
const COLOUR_LITERAL =
  /\b(?:oklch|oklab|lch|lab|hwb|hsla?|rgba?|color)\(|(?<!url\(|href=")#[0-9a-f]{3,8}\b|(["'`])(?:(?!\1).)*\b(?:white|black|gr[ae]y|silver|gold|goldenrod|red|crimson|tomato|coral|orange|yellow|khaki|ivory|beige|brown|maroon|green|lime|olive|teal|cyan|aqua|turquoise|blue|navy|indigo|violet|purple|plum|magenta|fuchsia|pink|lavender)\b/i;
/** The code alone: a comment may name a colour, an address (`http://`) opens none. */
const withoutComments = (text: string) => text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(?<!:)\/\/.*$/gm, '');

describe('the costumes’ modules', () => {
  it('should have one loader per costume theme, and none for a palette theme', () => {
    expect([...COSTUME_LOADER_THEMES].sort()).toEqual([...COSTUME_THEMES].sort());
  });

  it.each([...COSTUME_LOADER_THEMES])('%s: the module draws a fallback emblem in a hand of its own', async (theme) => {
    const parts = ((await import(`../components/costumes/${theme}.tsx`)) as { default: CostumeParts }).default;
    expect(parts.emblems.fallback.viewBox).toMatch(/^0 0 \d+ \d+$/);
    expect(parts.emblems.fallback.body).toBeTruthy();
    expect(parts.emblems.hand.strokeWidth).toBeGreaterThan(0);
  });

  it.each([...COSTUME_THEMES])('%s: the registry announces what the module brings', async (theme) => {
    const meta = COLOR_THEME_META[theme].costume!;
    const parts = ((await import(`../components/costumes/${theme}.tsx`)) as { default: CostumeParts }).default;
    expect({ piece: meta.piece !== null, empty: meta.emptyArt, wait: meta.waitArt }).toEqual({
      piece: Boolean(parts.piece),
      empty: Boolean(parts.empty),
      wait: Boolean(parts.wait),
    });
    if (!parts.wait) return;
    expect(parts.wait.steps).toHaveLength(5);
    expect(parts.wait.width).toBeLessThanOrEqual(WAIT_ART_BOX.width);
    expect(parts.wait.height).toBeLessThanOrEqual(WAIT_ART_BOX.height);
  });

  it.each([...COSTUME_THEMES])('%s: the stylesheet gives the piece’s slot the registry’s height', (theme) => {
    const declared = /--costume-piece-height:\s*([^;]+);/.exec(themeBlockBody(`[data-theme="${theme}"] [data-costume-scope]`) ?? '')?.[1];
    const piece = COLOR_THEME_META[theme].costume!.piece;
    expect(declared).toBe(piece ? `${piece.height}px` : 'initial');
    // One height for both modes: the box is in the HTML before anything knows which is on.
    expect(themeBlockBody(`.dark[data-theme="${theme}"] [data-costume-scope]`) ?? '').not.toContain('--costume-piece-height');
  });

  it('should paint with no colour literal', () => {
    const files = listFiles(COSTUMES_FOLDER);
    expect(files.length).toBeGreaterThan(0);
    for (const file of files) expect(withoutComments(source(file)), file).not.toMatch(COLOUR_LITERAL);
  });

  it.each(['fill="white"', '<svg xmlns="http://www.w3.org/2000/svg" fill="#c8a24a">', "stroke: 'gold'", "stopColor={'navy'}", "paintAt('gold', 40)", "boxShadow: '0 0 6px gold'", "stroke={on ? 'gold' : COSTUME_PAINT.ornament}", 'hsl(40 50% 50%)', 'lab(50% 1 1)', 'color(display-p3 1 0 0)', 'oklch(0.5 0 0)', 'rgba(1, 2, 3, 0.4)', '#fff', '#c8a24a', '#c8a24aff'])(
    'should read %s as a literal',
    (text) => expect(withoutComments(text)).toMatch(COLOUR_LITERAL),
  );

  it.each(['fill="none"', 'fill="transparent"', 'href="#bead"', 'fill="color-mix(in oklab, var(--chart-1) 40%, transparent)"', 'stroke="currentColor"', 'fill={COSTUME_PAINT.ornament}', 'fill="var(--chart-1)"', 'fill="url(#fade)"'])(
    'should let %s through',
    (text) => expect(text).not.toMatch(COLOUR_LITERAL),
  );

  it('should be imported by the colour theme’s context alone, and there on demand', () => {
    const importers = ['app', 'components', 'contexts', 'lib']
      .flatMap(listFiles)
      .filter((file) => /(?:from|import)\s*\(?\s*['"][^'"]*(?:components|\.)\/costumes\//.test(source(file)));
    expect(importers).toEqual(['contexts/ColorThemeContext.tsx']);
    expect(source('contexts/ColorThemeContext.tsx')).not.toMatch(/from\s+['"][^'"]*\/costumes\//);
  });
});

describe('the paint of a drawing', () => {
  it('should name a chart slot by its token', () => {
    expect(chartPaint(3)).toBe('var(--chart-3)');
  });

  it('should fade a token toward nothing, not toward a colour', () => {
    expect(paintAt(COSTUME_PAINT.accent, 40)).toBe('color-mix(in oklch, var(--costume-accent) 40%, transparent)');
  });
});

describe('resolveEmblem', () => {
  const art = (viewBox: string): EmblemArt => ({ viewBox, body: 'x' });
  const parts: CostumeParts = { emblems: { hand: {}, fallback: art('0 0 1 1'), pages: { storico: art('0 0 2 2') } } };

  it('should answer nothing while the parts load', () => {
    expect(resolveEmblem(null, 'storico')).toBeNull();
  });

  it('should prefer the page’s own art, then the costume’s', () => {
    expect(resolveEmblem(parts, 'storico')).toBe(parts.emblems.pages.storico);
    expect(resolveEmblem(parts, 'analisi')).toBe(parts.emblems.fallback);
    expect(resolveEmblem(parts, undefined)).toBe(parts.emblems.fallback);
  });
});
