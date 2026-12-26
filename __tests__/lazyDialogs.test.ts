/**
 * A dialog on demand (AGENTS.md § Dynamic Imports and Module Hygiene): a page's static imports must
 * not reach the dialogs it opens. A value imported from a dialog's own file keeps the whole module,
 * with its libraries, in the page's first load.
 */
import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { staticRouteTo } from './staticImportGraph';

const PAGES: ReadonlyArray<{ page: string; dialogs: string[] }> = [
  {
    page: 'app/dashboard/assets/page.tsx',
    dialogs: [
      'components/assets/AssetDialog.tsx',
      'components/assets/TransactionDialog.tsx',
      'components/assets/AssetMovementsDialog.tsx',
      'components/assets/TaxCalculatorModal.tsx',
      'components/assets/CashAccountDialog.tsx',
    ],
  },
];

describe('dialogs on demand', () => {
  // A preload started while the data is on its way competes with the first figures.
  it('Patrimonio preloads its dialogs only once its data is in', () => {
    expect(readFileSync('app/dashboard/assets/page.tsx', 'utf8')).toMatch(/usePreloadWhenIdle\(ASSET_DIALOGS, !waiting\)/);
  });
  for (const { page, dialogs } of PAGES) {
    for (const dialog of dialogs) {
      it(`${page} reaches ${dialog} only through import()`, () => {
        // The walker answers null for a file that is not there too: a renamed dialog must fail here.
        expect(existsSync(dialog)).toBe(true);
        expect(staticRouteTo(dialog, page)).toBeNull();
      });
    }
  }
});
