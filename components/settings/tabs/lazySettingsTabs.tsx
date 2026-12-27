'use client';

/**
 * Impostazioni's five tabs that are not the default, each a chunk of its own (2026-12,
 * doc/guide/velocita.md): the page's first load carried them for panels nobody had opened, Spese's
 * the largest by far. The page still mounts a tab only once it is opened; until its code lands the
 * panel shows the page's own skeleton, so the tab bar's `aria-controls` always names a panel that exists.
 */

import { SectionFailure } from '@/components/ui/chunk-failure';
import { lazyComponent, type ChunkFailureProps } from '@/components/ui/lazy-component';
import { TileGridSkeleton } from '@/components/ui/tile-grid-skeleton';
import type { SettingsTabId } from '@/lib/utils/settingsDraft';
import { SettingsTabPanel } from './shared';

/** The notice inside the tab's own panel: outside it, it would stay on screen under every other tab. */
function failureOf(tab: LazySettingsTabId) {
  return function SettingsTabFailure(props: ChunkFailureProps) {
    return (
      <SettingsTabPanel tab={tab} label={PANEL_LABELS[tab]}>
        <div className="col-span-full">
          <SectionFailure {...props} />
        </div>
      </SettingsTabPanel>
    );
  };
}

export const LazyGeneraleTab = lazyComponent(() => import('./GeneraleTab').then((module) => module.GeneraleTab), failureOf('generale'));
export const LazySpeseTab = lazyComponent(() => import('./SpeseTab').then((module) => module.SpeseTab), failureOf('spese'));
export const LazyDividendiTab = lazyComponent(() => import('./DividendiTab').then((module) => module.DividendiTab), failureOf('dividendi'));
export const LazyCondivisioneTab = lazyComponent(() => import('./CondivisioneTab').then((module) => module.CondivisioneTab), failureOf('condivisione'));
export const LazyAspettoTab = lazyComponent(() => import('./AspettoTab').then((module) => module.AspettoTab), failureOf('aspetto'));

type LazySettingsTabId = Exclude<SettingsTabId, 'allocazione'>;

const LAZY_BY_TAB: Record<LazySettingsTabId, { preload: () => Promise<void> }> = {
  generale: LazyGeneraleTab,
  spese: LazySpeseTab,
  dividendi: LazyDividendiTab,
  condivisione: LazyCondivisioneTab,
  aspetto: LazyAspettoTab,
};

/** Module-level, for `usePreloadWhenIdle`. */
export const SETTINGS_LAZY_TABS = Object.values(LAZY_BY_TAB);

/**
 * Asked at every press of a tab, the one already open included: a mounted tab never asks for its
 * code again by itself, so a failed download would leave its notice there.
 */
export function preloadSettingsTab(tab: SettingsTabId): void {
  if (tab === 'allocazione') return;
  LAZY_BY_TAB[tab].preload().catch((error: unknown) => console.error('[lazyComponent] chunk failed to load', error));
}

/** The panel's accessible name is its tab's label — the same each tab gives its own panel. */
const PANEL_LABELS: Record<LazySettingsTabId, string> = {
  generale: 'Preferenze',
  spese: 'Spese',
  dividendi: 'Dividendi',
  condivisione: 'Condivisione',
  aspetto: 'Aspetto',
};

export function SettingsTabFallback({ tab }: { tab: LazySettingsTabId }) {
  return (
    // Not focusable: the panel holds nothing yet, and the one that replaces it is another node,
    // so a focus left in it would fall to the page when the code lands.
    <SettingsTabPanel tab={tab} label={PANEL_LABELS[tab]} focusable={false}>
      <div className="col-span-full" aria-busy="true">
        <TileGridSkeleton verdict={false} cells={[{ span: 5 }, { span: 7 }, { span: 12, lines: 8 }]} />
      </div>
    </SettingsTabPanel>
  );
}
