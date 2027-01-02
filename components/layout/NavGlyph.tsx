'use client';

import { useCostumeParts } from '@/contexts/ColorThemeContext';
import type { NavItem } from '@/lib/constants/navigation';
import { cn } from '@/lib/utils';

/**
 * A route's icon: the costume's emblem of that page where a costume is worn, its parts are here and it draws
 * that page; else the lucide icon. Decorative both ways — the link's name is its text or its `aria-label`.
 * Paper is the palette's (doc/guide/temi.md § Il costume): the emblem is not printed, and the lucide icon,
 * kept beside it off the screen, takes its place — hiding the emblem alone would leave the link bare.
 */
export function NavGlyph({ item, className }: { item: Pick<NavItem, 'icon' | 'emblem'>; className?: string }) {
  const parts = useCostumeParts();
  const art = parts?.emblems.pages[item.emblem];
  if (!parts || !art) return <item.icon className={className} />;
  return (
    <>
      <svg viewBox={art.viewBox} aria-hidden="true" focusable="false" fill="none" stroke="currentColor" {...parts.emblems.hand} className={cn(className, 'print:hidden')}>
        {art.body}
      </svg>
      <item.icon className={cn(className, 'hidden print:block')} />
    </>
  );
}
