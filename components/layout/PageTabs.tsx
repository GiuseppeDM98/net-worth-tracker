'use client';

import { Tabs } from '@/components/ui/tabs';
import { Skeleton } from '@/components/ui/skeleton';
import { PageTabBar, type TabDef } from './PageTabBar';

interface PageTabsProps {
  tabs: TabDef[];
  value: string;
  onValueChange: (v: string) => void;
  layoutId: string;
  /** Accessible name of the tablist, forwarded to `PageTabBar`. */
  ariaLabel?: string;
  /** Which panels are mounted, forwarded to `PageTabBar` — see its `renderedPanels`. */
  renderedPanels?: ReadonlySet<string>;
  /** Show a loading skeleton instead of the tab bar */
  loading?: boolean;
  /** The tabs and their panels take no input: a save in flight on the form they hold. */
  inert?: boolean;
  children: React.ReactNode;
}

export function PageTabs({ tabs, value, onValueChange, layoutId, ariaLabel, renderedPanels, loading, inert, children }: PageTabsProps) {
  return (
    <Tabs value={value} onValueChange={onValueChange} inert={inert} className="w-full">
      {loading ? (
        // The size of the two bars `PageTabBar` draws, margins included, so nothing under them moves when
        // they land: the pill on a phone and a portrait tablet (44px tabs, p-1, my-2), the underline bar elsewhere.
        <>
          <Skeleton className="desktop:hidden tablet-landscape:hidden mx-auto my-2 h-[52px] w-1/2 rounded-lg" />
          <Skeleton className="hidden desktop:block tablet-landscape:block h-[40.5px] tablet-landscape:h-[45px] w-full rounded-none border-b border-border/50 bg-muted/30" />
        </>
      ) : (
        <PageTabBar
          tabs={tabs}
          value={value}
          onValueChange={onValueChange}
          layoutId={layoutId}
          ariaLabel={ariaLabel}
          renderedPanels={renderedPanels}
        />
      )}
      {children}
    </Tabs>
  );
}

export type { TabDef };
