/**
 * icons:build — rasterises app/icon.svg into the three PNGs app/manifest.ts names.
 *
 * Run by hand when the icon changes; the PNGs are committed and no build runs this. Chromium draws the SVG in
 * light mode (the file carries a dark variant behind prefers-color-scheme), at device scale 1.
 *
 *   npm run icons:build
 *
 * `any` icons keep the SVG's transparent ground. The maskable icon needs an opaque ground and the whole glyph
 * inside a circle of radius 40% of the side: the glyph's box in the 512 viewBox is x 138–374, y 138–480 (centre
 * 256, 309; farthest point 196 px from it), so it is moved to the centre and scaled to 0,88 (173 px < 205 px).
 */
import { mkdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { chromium, type Page } from '@playwright/test';
import { DEFAULT_THEME_COLORS } from '../lib/utils/themeColor';

const ROOT = path.resolve(import.meta.dirname, '..');
const OUT = path.join(ROOT, 'public', 'icons');
const MASKABLE_TRANSFORM = 'translate(256 256) scale(0.88) translate(-256 -309)';

const source = readFileSync(path.join(ROOT, 'app', 'icon.svg'), 'utf8');
/** Replaces a marker the SVG must have: without it the output would be a wrong icon that looks built. */
function replaceMarker(svg: string, marker: string, replacement: string): string {
  if (!svg.includes(marker)) throw new Error(`icons:build · app/icon.svg has no «${marker}»`);
  return svg.replace(marker, replacement);
}

const grounded = replaceMarker(
  source,
  '</style>',
  `</style><rect width="512" height="512" fill="${DEFAULT_THEME_COLORS.light}"/><g transform="${MASKABLE_TRANSFORM}">`,
);
const maskable = replaceMarker(grounded, '</svg>', '</g></svg>');

async function render(page: Page, svg: string, size: number, file: string, transparent: boolean): Promise<void> {
  await page.setViewportSize({ width: size, height: size });
  const sized = replaceMarker(svg, '<svg ', `<svg width="${size}" height="${size}" style="display:block" `);
  await page.setContent(`<!doctype html><html><body style="margin:0;background:transparent">${sized}</body></html>`);
  await page.screenshot({ path: path.join(OUT, file), omitBackground: transparent, clip: { x: 0, y: 0, width: size, height: size } });
  console.log(`icons:build · ${file}`);
}

mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch();
const context = await browser.newContext({ colorScheme: 'light', deviceScaleFactor: 1 });
const page = await context.newPage();
await render(page, source, 192, 'icon-192.png', true);
await render(page, source, 512, 'icon-512.png', true);
await render(page, maskable, 512, 'icon-maskable-512.png', false);
await browser.close();
