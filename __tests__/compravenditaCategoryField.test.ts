/**
 * The category picker's module boundary (components/assets/compravendita/CategoryField.tsx).
 *
 * Impostazioni mounts the picker in RealEstateDefaultsTile. While it lived in compravendita/fields.tsx,
 * beside the series' date field, Impostazioni's first load carried Compravendita's plan
 * (`realEstateOperationPlan`) and narrative (`realEstateOperationNarrative`): +12 KB gz on the route,
 * measured on 2026-12-05. The two source files are read as text: a bundler re-export or a stray import
 * is what this holds, not the picker's behaviour (e2e/settings and e2e/assets.compravendita hold that).
 *
 * Seen red on 2026-12-09 with each mutation on its own: RealEstateDefaultsTile importing
 * `CategoryField` from `compravendita/fields` again; `import { firstDateOf } from
 * '@/lib/utils/realEstateOperationPlan';` added to CategoryField.tsx.
 */
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import path from 'node:path';

const source = (rel: string) => readFileSync(path.resolve(__dirname, '..', rel), 'utf8');

/** Every module specifier of a static or type import, re-export or dynamic import in `text`. */
const importSpecifiers = (text: string): string[] => {
  const specifiers: string[] = [];
  const pattern = /(?:\bfrom\s+|\bimport\s*\(\s*|\bimport\s+)['"]([^'"]+)['"]/g;
  for (const match of text.matchAll(pattern)) specifiers.push(match[1]);
  return specifiers;
};

describe('CategoryField module', () => {
  const picker = importSpecifiers(source('components/assets/compravendita/CategoryField.tsx'));

  it('imports nothing of Compravendita’s plan, narrative or date fields', () => {
    expect(picker.length).toBeGreaterThan(0);
    for (const forbidden of ['realEstateOperationPlan', 'realEstateOperationNarrative', './fields']) {
      expect(picker.filter((specifier) => specifier.includes(forbidden))).toEqual([]);
    }
  });
});

describe('RealEstateDefaultsTile', () => {
  const tile = source('components/settings/RealEstateDefaultsTile.tsx');
  const specifiers = importSpecifiers(tile);

  it('takes the picker from its own module', () => {
    expect(tile).toMatch(/import\s*\{\s*CategoryField\s*\}\s*from\s*'@\/components\/assets\/compravendita\/CategoryField'/);
  });

  it('imports nothing from Compravendita’s fields module', () => {
    expect(specifiers.filter((specifier) => specifier.includes('compravendita/fields'))).toEqual([]);
  });
});
