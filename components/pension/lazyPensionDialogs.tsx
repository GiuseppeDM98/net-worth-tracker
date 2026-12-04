'use client';

/**
 * Previdenza's two forms, each a chunk of its own (2026-12-04, the page's budget: doc/guide/velocita.md).
 * They are mounted closed with the page, so the code is there before a button is pressed. The header
 * and the page share these two, or the code would be split twice.
 */

import { lazyComponent } from '@/components/ui/lazy-component';

export const LazyContributionDialog = lazyComponent(() => import('./PensionContributionDialog').then((module) => module.PensionContributionDialog));
export const LazyValueDialog = lazyComponent(() => import('./PensionValueDialog').then((module) => module.PensionValueDialog));
