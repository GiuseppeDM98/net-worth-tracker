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
    page: 'app/dashboard/hall-of-fame/page.tsx',
    dialogs: [
      'components/hall-of-fame/HallOfFameNoteDialog.tsx',
      'components/hall-of-fame/HallOfFameNoteViewDialog.tsx',
      'components/month-notes/MonthNoteDialog.tsx',
    ],
  },
  {
    page: 'app/dashboard/history/page.tsx',
    dialogs: [
      'components/pdf/PDFExportDialog.tsx',
      'components/CreateManualSnapshotModal.tsx',
      'components/history/SnapshotSearchDialog.tsx',
      'components/month-notes/MonthNoteDialog.tsx',
    ],
  },
  {
    page: 'app/dashboard/assistant/page.tsx',
    dialogs: ['components/assistant/AssistantModals.tsx', 'components/assistant/AssistantRouteChooser.tsx'],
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
    expect(readFileSync('app/dashboard/assets/page.tsx', 'utf8')).toMatch(/usePreloadWhenIdle\(ASSET_DIALOGS, !waiting && !gridPending && !andamentoPending\)/);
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
  // Hall of Fame, Storico and the Assistente: preloaded once the page's data is in, drawn from the first opening on.
  it.each([
    ['app/dashboard/hall-of-fame/page.tsx', /usePreloadWhenIdle\(HALL_OF_FAME_DIALOGS, !loading\)/, ['noteViewMounted', 'noteEditMounted', 'monthNoteMounted']],
    ['app/dashboard/history/page.tsx', /usePreloadWhenIdle\(HISTORY_DIALOGS, !loading\)/, ['manualSnapshotMounted', 'noteSearchMounted', 'monthNoteMounted']],
    ['components/assistant/AssistantPageClient.tsx', /usePreloadWhenIdle\(ASSISTANT_DIALOGS, !loadingThreads\)/, ['modalsMounted', 'chooserMounted']],
  ])('%s preloads its dialogs once its data is in and renders each once asked for', (file, preload, flags) => {
    const source = readFileSync(file, 'utf8');
    expect(source).toMatch(preload);
    for (const flag of flags) expect(source).toContain(`${flag} && (`);
  });
  // The dialog is on demand now, but it must not bring the engine with it either.
  // The walker matches a package by its bare specifier.
  it.each(['lib/utils/pdfGenerator.tsx', '@react-pdf/renderer'])('Storico and its PDF dialog reach %s only through import()', (engine) => {
    if (engine.startsWith('lib/')) expect(existsSync(engine)).toBe(true);
    expect(staticRouteTo(engine, 'components/pdf/PDFExportDialog.tsx')).toBeNull();
    expect(staticRouteTo(engine, 'app/dashboard/history/page.tsx')).toBeNull();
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
