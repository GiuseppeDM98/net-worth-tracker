'use client';

/**
 * Patrimonio's five dialogs, loaded on demand (2026-12, doc/guide/velocita.md): they were the only zod,
 * react-hook-form and vaul on the route, loaded for something nobody had opened yet. The page renders
 * each only while it is needed and preloads them once its data is in (`ASSET_DIALOGS`), so the code is
 * there by the time a button is pressed, save in the first instants of a visit. All five sit behind one `import()` target (assetDialogs.ts).
 */

import { lazyComponent } from '@/components/ui/lazy-component';

export const LazyAssetDialog = lazyComponent(() => import('./assetDialogs').then((module) => module.AssetDialog));
export const LazyTransactionDialog = lazyComponent(() => import('./assetDialogs').then((module) => module.TransactionDialog));
export const LazyAssetMovementsDialog = lazyComponent(() => import('./assetDialogs').then((module) => module.AssetMovementsDialog));
export const LazyTaxCalculatorModal = lazyComponent(() => import('./assetDialogs').then((module) => module.TaxCalculatorModal));
export const LazyCashAccountDialog = lazyComponent(() => import('./assetDialogs').then((module) => module.CashAccountDialog));

/** Module-level, for `usePreloadWhenIdle`: the effect runs once. */
export const ASSET_DIALOGS = [LazyAssetDialog, LazyTransactionDialog, LazyAssetMovementsDialog, LazyTaxCalculatorModal, LazyCashAccountDialog] as const;
