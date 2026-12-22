'use client';

/**
 * Storico's dialog of the app's month note, a chunk of its own (the page's budget: doc/guide/velocita.md).
 * Mounted closed with the page, so the code is there before a row is pressed.
 */

import { lazyComponent } from '@/components/ui/lazy-component';

export const LazyMonthNoteDialog = lazyComponent(() => import('@/components/month-notes/MonthNoteDialog').then((module) => module.MonthNoteDialog));
