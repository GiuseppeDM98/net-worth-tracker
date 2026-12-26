'use client';

/**
 * Storico's four dialogs, loaded on demand (2026-12, doc/guide/velocita.md): each is rendered from its
 * first opening on (`useOpenedOnce`) and they are preloaded once the page's data is in
 * (`HISTORY_DIALOGS`). The three page dialogs sit behind one `import()` target (historyDialogs.ts); the PDF
 * dialog has its own: with all four behind one, /dashboard/primi-passi went over its weight ceiling.
 */

import { lazyComponent } from '@/components/ui/lazy-component';

export const LazyPDFExportDialog = lazyComponent(() => import('@/components/pdf/PDFExportDialog').then((module) => module.PDFExportDialog));
export const LazyCreateManualSnapshotModal = lazyComponent(() => import('./historyDialogs').then((module) => module.CreateManualSnapshotModal));
export const LazySnapshotSearchDialog = lazyComponent(() => import('./historyDialogs').then((module) => module.SnapshotSearchDialog));
export const LazyMonthNoteDialog = lazyComponent(() => import('./historyDialogs').then((module) => module.MonthNoteDialog));

/** Module-level, for `usePreloadWhenIdle`: the effect runs once. */
export const HISTORY_DIALOGS = [LazyPDFExportDialog, LazyCreateManualSnapshotModal, LazySnapshotSearchDialog, LazyMonthNoteDialog] as const;
