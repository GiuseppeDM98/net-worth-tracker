'use client';

import type { CSSProperties, ReactNode } from 'react';
import Link from 'next/link';
import { PageVerdict } from '@/components/ui/page-verdict';
import { TILE_EYEBROW_CLASS } from '@/components/ui/tile';
import { ThemePicker } from '@/components/layout/ThemePicker';
import type { PageVerdictModel } from '@/lib/utils/narrative';

interface AuthShellProps {
  verdict: PageVerdictModel;
  /** What the verdict is about, for the section's accessible name. */
  verdictAriaLabel: string;
  /** The one secondary path off this page ("Non hai un account? Registrati"). */
  footer: { question: string; linkLabel: string; href: string };
  /** The page's single tile: the form. */
  children: ReactNode;
}

/** The delay of each block of the entrance: 50ms, then 80ms apart (the stagger of the old variants). */
const riseDelay = (index: number): CSSProperties => ({ '--auth-rise-delay': `${50 + index * 80}ms` }) as CSSProperties;

/**
 * The frame both authentication pages share: the cadence of a redesigned page compressed
 * into one 420px column — eyebrow, verdict, ONE tile, the secondary link.
 *
 * There is no 12-column grid here because there is nothing to lay out on it: a form is one
 * tile, and a grid of one cell is a grid pretending. Everything is left-aligned like the
 * rest of the app, so the column reads as a page and not as a modal.
 *
 * The entrance is the stylesheet's (`auth-rise`, app/globals.css) and its reduced-motion guard is the
 * media query there: it has to run before hydration, so the root `MotionProvider` has nothing to
 * govern on these two pages.
 */
export function AuthShell({ verdict, verdictAriaLabel, footer, children }: AuthShellProps) {
  return (
    <div className="flex min-h-screen flex-col bg-background">
      {/* The hairline the app's page headers use as their separator — the only chrome above
          the verdict, so nothing competes with the first sentence. */}
      <div className="h-px w-full bg-border" />

      <div className="flex justify-end px-4 pt-2 desktop:px-6 desktop:pt-2.5">
        <ThemePicker />
      </div>

      <div className="flex flex-1 items-center justify-center px-4 pb-10 desktop:px-6 desktop:pb-14">
        <div className="flex w-full max-w-[420px] flex-col">
          <div className="auth-rise flex flex-col gap-3" style={riseDelay(0)}>
            <p className={TILE_EYEBROW_CLASS}>Net Worth Tracker</p>
            <PageVerdict verdict={verdict} ariaLabel={verdictAriaLabel} />
          </div>

          <div className="auth-rise mt-6 flex flex-col" style={riseDelay(1)}>
            {children}
          </div>

          <p className="auth-rise mt-4 text-sm text-muted-foreground" style={riseDelay(2)}>
            {footer.question}{' '}
            <Link
              href={footer.href}
              className="font-medium text-foreground underline underline-offset-4 transition-colors hover:text-foreground/70 motion-reduce:transition-none"
            >
              {footer.linkLabel}
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}

/**
 * The rule between the form's own submit and the third-party ways in. The word takes the
 * app's one eyebrow so the divider reads as a label of the group below it, not as a third
 * type size inside the tile (DESIGN.md → The One-Eyebrow Rule).
 */
export function AuthDivider() {
  return (
    <div className="mt-5 flex items-center gap-3" aria-hidden="true">
      <span className="h-px flex-1 bg-border" />
      <span className={TILE_EYEBROW_CLASS}>oppure</span>
      <span className="h-px flex-1 bg-border" />
    </div>
  );
}
