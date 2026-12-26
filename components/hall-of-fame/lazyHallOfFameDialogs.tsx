'use client';

/**
 * Hall of Fame's three note dialogs, loaded on demand (2026-12, doc/guide/velocita.md): the page renders
 * each from its first opening on (`useOpenedOnce`) and preloads them once its data is in
 * (`HALL_OF_FAME_DIALOGS`). All three sit behind one `import()` target (hallOfFameDialogs.ts).
 */

import { lazyComponent } from '@/components/ui/lazy-component';

export const LazyHallOfFameNoteDialog = lazyComponent(() => import('./hallOfFameDialogs').then((module) => module.HallOfFameNoteDialog));
export const LazyHallOfFameNoteViewDialog = lazyComponent(() => import('./hallOfFameDialogs').then((module) => module.HallOfFameNoteViewDialog));
export const LazyMonthNoteDialog = lazyComponent(() => import('./hallOfFameDialogs').then((module) => module.MonthNoteDialog));

/** Module-level, for `usePreloadWhenIdle`: the effect runs once. */
export const HALL_OF_FAME_DIALOGS = [LazyHallOfFameNoteDialog, LazyHallOfFameNoteViewDialog, LazyMonthNoteDialog] as const;
