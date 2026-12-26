/**
 * Patrimonio's five dialogs behind one `import()` target (lazyAssetDialogs.tsx): the files it pulls
 * arrive together. One `import()` per dialog cut the shared modules into more files and added
 * 0,8–2,8 KB gz to four other routes (measured 2026-12-25, same modules, none added or duplicated).
 */
export { AssetDialog } from './AssetDialog';
export { AssetMovementsDialog } from './AssetMovementsDialog';
export { CashAccountDialog } from './CashAccountDialog';
export { TaxCalculatorModal } from './TaxCalculatorModal';
export { TransactionDialog } from './TransactionDialog';
