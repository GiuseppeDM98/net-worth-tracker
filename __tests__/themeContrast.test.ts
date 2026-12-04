/**
 * The contrast floors of the theme blocks that `mutedForegroundContrast` and `actionColorContrast`
 * do not hold (owner, 2026-12-04: the fourteen values under the floor were re-pitched in LIGHTNESS
 * alone, hue and chroma untouched). Measured on `app/globals.css` itself, in every theme block:
 *
 *  - the AI accent is TEXT (an eyebrow, a sub-eyebrow) on a tile: 4,5:1 on `--card`;
 *  - the foreground is text on a pill too: 4,5:1 on `--muted` as well as on the page and the tile;
 *  - the shell's quiet labels (`text-muted-foreground`) sit on `--sidebar`: 4,5:1;
 *  - a chart slot and the focus ring are non-text signals on a tile: 3:1 on `--card`.
 */
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { contrastRatio, readOklch, THEME_MODES, themeBlockBody, themeBlockHeader } from './themeBlocks';
import { DEFAULT_COLOR_THEME } from '@/lib/constants/colorTheme';

const TEXT = 4.5;
const NON_TEXT = 3;

/** The two accents the default declares, which a theme block inherits unless it pitches its own. */
const inheritedAccent = (mode: 'light' | 'dark') => readOklch(themeBlockBody(themeBlockHeader(DEFAULT_COLOR_THEME, mode))!, 'ai-accent');

describe.each(THEME_MODES)('$label', ({ mode, header }) => {
  const body = themeBlockBody(header)!;
  const on = (ink: string, surface: string) => contrastRatio(readOklch(body, ink), readOklch(body, surface));

  it('should keep the AI accent readable as text on a tile', () => {
    const accent = body.includes('--ai-accent:') ? readOklch(body, 'ai-accent') : inheritedAccent(mode);
    expect(contrastRatio(accent, readOklch(body, 'card'))).toBeGreaterThanOrEqual(TEXT);
  });

  it('should keep the foreground readable on the page, a tile and a pill', () => {
    for (const surface of ['background', 'card', 'muted']) expect(on('foreground', surface), surface).toBeGreaterThanOrEqual(TEXT);
  });

  it('should keep the quiet labels of the shell readable on the sidebar', () => {
    expect(on('muted-foreground', 'sidebar')).toBeGreaterThanOrEqual(TEXT);
  });

  it('should keep every chart slot and the focus ring visible on a tile', () => {
    const slots = [...body.matchAll(/--(chart-\d+):/g)].map((match) => match[1]);
    expect(slots.length).toBeGreaterThanOrEqual(8);
    for (const token of [...slots, 'ring']) expect(on(token, 'card'), token).toBeGreaterThanOrEqual(NON_TEXT);
  });
});

describe('the quiet texts of the shell', () => {
  it.each(['BottomNavigation', 'SecondaryMenuDrawer', 'Sidebar'])('%s prints none of them in a faded foreground', (file) => {
    const source = readFileSync(resolve(__dirname, `../components/layout/${file}.tsx`), 'utf8');
    // At 60% six blocks of sixteen read under 4,5:1 on --sidebar; the default light reads 4,35:1 at 55%.
    expect(source.match(/text-sidebar-foreground\/[1-7]\d/g) ?? []).toEqual([]);
  });
});
