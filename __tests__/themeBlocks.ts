/**
 * The theme blocks of `app/globals.css`, derived from the registry (`COLOR_THEMES`) — a helper the
 * four gate tests share (chartPaletteDistinctness, actionColorContrast, chartColorsContext,
 * mutedForegroundContrast), not a test. A theme added to the list is measured by all four, and a
 * name with no CSS turns all four red (doc/guide/temi.md § Adding a theme) — seen red on 2026-11-21
 * with `'sepia'` added to `COLOR_THEMES` and to `COLOR_THEME_META`, no CSS: all four files failed.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { COLOR_THEMES, DEFAULT_COLOR_THEME, type ColorTheme } from '@/lib/constants/colorTheme';

export const GLOBALS_CSS = readFileSync(resolve(__dirname, '../app/globals.css'), 'utf8');

/** The default theme's light block also answers `[data-theme="default"]`, so a swatch can apply it to a `div`. */
export const DEFAULT_LIGHT_HEADER = ':root, [data-theme="default"]';

export function themeBlockHeader(theme: ColorTheme, mode: 'light' | 'dark'): string {
  if (theme === DEFAULT_COLOR_THEME) return mode === 'light' ? DEFAULT_LIGHT_HEADER : '.dark';
  return mode === 'light' ? `[data-theme="${theme}"]` : `.dark[data-theme="${theme}"]`;
}

/** The body of one block, `null` when the stylesheet has none. */
export function themeBlockBody(header: string): string | null {
  const start = GLOBALS_CSS.indexOf(`\n${header} {`);
  return start === -1 ? null : GLOBALS_CSS.slice(start, GLOBALS_CSS.indexOf('\n}', start));
}

export const THEME_MODES = COLOR_THEMES.flatMap((theme) =>
  (['light', 'dark'] as const).map((mode) => ({
    theme,
    mode,
    label: `${theme} · ${mode}`,
    header: themeBlockHeader(theme, mode),
  })),
);

export type Oklch = [L: number, C: number, H: number];
type Rgb = [r: number, g: number, b: number];

/** A token of a block, as authored; an `oklch()` with an alpha is read without it. */
export function readOklch(body: string, name: string): Oklch {
  const declaration = new RegExp(`--${name}:\\s*oklch\\(\\s*([\\d.]+)\\s+([\\d.]+)\\s+([\\d.]+)`).exec(body);
  if (!declaration) throw new Error(`--${name} is not an oklch() token in this block`);
  return [Number(declaration[1]), Number(declaration[2]), Number(declaration[3])];
}

/** oklch → linear-light sRGB, clipped to gamut (Björn Ottosson's matrices). */
function oklchToLinearSrgb([L, C, H]: Oklch): Rgb {
  const h = (H * Math.PI) / 180;
  const a = C * Math.cos(h);
  const b = C * Math.sin(h);
  const l_ = L + 0.3963377774 * a + 0.2158037573 * b;
  const m_ = L - 0.1055613458 * a - 0.0638541728 * b;
  const s_ = L - 0.0894841775 * a - 1.291485548 * b;
  const l = l_ ** 3;
  const m = m_ ** 3;
  const s = s_ ** 3;
  const clip = (v: number) => Math.min(1, Math.max(0, v));
  return [
    clip(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s),
    clip(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s),
    clip(-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s),
  ];
}

/** WCAG 2.x relative luminance, from LINEAR-light sRGB (the transfer function is already undone). */
function relativeLuminance([r, g, b]: Rgb): number {
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrastRatio(fg: Oklch, bg: Oklch): number {
  const a = relativeLuminance(oklchToLinearSrgb(fg));
  const b = relativeLuminance(oklchToLinearSrgb(bg));
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}
