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
  {
    page: 'app/dashboard/cashflow/page.tsx',
    dialogs: [
      'components/expenses/ExpenseDialog.tsx',
      'components/expenses/SeriesDeleteDialog.tsx',
      'components/expenses/LinkSeriesDialog.tsx',
      'components/expenses/CategoryManagementDialog.tsx',
    ],
  },
  {
    // Not dialogs but the same rule: the five tabs that are not the page's default.
    page: 'app/dashboard/settings/page.tsx',
    dialogs: [
      'components/settings/tabs/GeneraleTab.tsx',
      'components/settings/tabs/SpeseTab.tsx',
      'components/settings/tabs/DividendiTab.tsx',
      'components/settings/tabs/CondivisioneTab.tsx',
      'components/settings/tabs/AspettoTab.tsx',
    ],
  },
];

describe('dialogs on demand', () => {
  // A preload started while the data is on its way competes with the first figures.
  it('Patrimonio preloads its dialogs only once its data is in', () => {
    expect(readFileSync('app/dashboard/assets/page.tsx', 'utf8')).toMatch(/usePreloadWhenIdle\(ASSET_DIALOGS, !waiting\)/);
  });
  it('Tracciamento preloads its dialogs only once its rows are in', () => {
    expect(readFileSync('components/cashflow/ExpenseTrackingTab.tsx', 'utf8')).toMatch(/usePreloadWhenIdle\(EXPENSE_DIALOGS, !loading && !loadFailed\)/);
  });
  // A lazy dialog mounted closed downloads its chunk at once: each is rendered from its first opening on.
  it('Cashflow renders each movement dialog only once it has been asked for', () => {
    const tab = readFileSync('components/cashflow/ExpenseTrackingTab.tsx', 'utf8');
    for (const flag of ['expenseDialogMounted', 'seriesDialogMounted', 'linkDialogMounted']) expect(tab).toContain(`${flag} && (`);
    expect(readFileSync('components/expenses/ExpenseTable.tsx', 'utf8')).toContain('seriesDialogMounted && (');
  });
  // A preload started while the settings are being read competes with them.
  it('Impostazioni preloads its tabs only once its settings are in', () => {
    expect(readFileSync('app/dashboard/settings/page.tsx', 'utf8')).toMatch(/usePreloadWhenIdle\(SETTINGS_LAZY_TABS, !loading && !loadFailed\)/);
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
