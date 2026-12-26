'use client';

/**
 * The Assistente's modals, loaded on demand (2026-12, doc/guide/velocita.md): the page renders them from
 * their first opening on (`useOpenedOnce`) and preloads them once the conversations are read
 * (`ASSISTANT_DIALOGS`). Both sit behind one `import()` target (assistantDialogs.ts).
 */

import { lazyComponent } from '@/components/ui/lazy-component';

export const LazyAssistantModals = lazyComponent(() => import('./assistantDialogs').then((module) => module.AssistantModals));
export const LazyAssistantRouteChooser = lazyComponent(() => import('./assistantDialogs').then((module) => module.AssistantRouteChooser));

/** Module-level, for `usePreloadWhenIdle`: the effect runs once. */
export const ASSISTANT_DIALOGS = [LazyAssistantModals, LazyAssistantRouteChooser] as const;
