'use client';

/**
 * The three dialogs of a movement, loaded on demand (2026-12, doc/guide/velocita.md): they were most of
 * Cashflow's first load beyond what the page draws, for something nobody had opened yet. Rendered
 * behind `useOpenedOnce` and preloaded once Tracciamento's rows are in (`EXPENSE_DIALOGS`).
 */

import { lazyComponent } from '@/components/ui/lazy-component';

export const LazyExpenseDialog = lazyComponent(() => import('./expenseDialogs').then((module) => module.ExpenseDialog));
export const LazySeriesDeleteDialog = lazyComponent(() => import('./expenseDialogs').then((module) => module.SeriesDeleteDialog));
export const LazyLinkSeriesDialog = lazyComponent(() => import('./expenseDialogs').then((module) => module.LinkSeriesDialog));

/** Module-level, for `usePreloadWhenIdle`: the effect runs once. */
export const EXPENSE_DIALOGS = [LazyExpenseDialog, LazySeriesDeleteDialog, LazyLinkSeriesDialog] as const;
