/**
 * The web manifest a browser reads to install the site: its fields, and that every icon it names
 * is a PNG of the size it declares (app/manifest.ts, public/icons/, built by `npm run icons:build`).
 */
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import manifest from '@/app/manifest';
import { DEFAULT_THEME_COLORS } from '@/lib/utils/themeColor';

const PUBLIC = path.resolve(__dirname, '..', 'public');
const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

describe('the web manifest', () => {
  it('should carry the installed app’s name, start and splash colour, and no theme colour', () => {
    const result = manifest();

    expect(result).toMatchObject({
      name: 'Net Worth Tracker',
      short_name: 'Net Worth',
      id: '/',
      start_url: '/dashboard',
      scope: '/',
      display: 'standalone',
      lang: 'it',
      background_color: DEFAULT_THEME_COLORS.light,
    });
    // One static colour would paint Android's navigation bar white under a dark app (app/manifest.ts).
    expect(result).not.toHaveProperty('theme_color');
    // An Android launcher cuts a longer label.
    expect(result.short_name!.length).toBeLessThanOrEqual(12);
    expect(result.icons?.map((icon) => icon.purpose)).toEqual(['any', 'any', 'maskable']);
  });

  it.each(manifest().icons!)('should ship $src as a PNG of the declared size', ({ src, sizes }) => {
    const file = path.join(PUBLIC, src);
    expect(existsSync(file), src).toBe(true);

    const bytes = readFileSync(file);
    expect(bytes.subarray(0, 8).equals(PNG_SIGNATURE)).toBe(true);
    // IHDR opens the file: width at bytes 16-19, height at 20-23.
    expect(`${bytes.readUInt32BE(16)}x${bytes.readUInt32BE(20)}`).toBe(sizes);
  });

  it('should ship the maskable icon without an alpha channel, the others with one', () => {
    // IHDR's colour type, byte 25: 2 is RGB (no alpha, so no transparent pixel), 6 is RGBA.
    const colourTypes = manifest().icons!.map(({ src }) => readFileSync(path.join(PUBLIC, src))[25]);
    expect(colourTypes).toEqual([6, 6, 2]);
  });
});
