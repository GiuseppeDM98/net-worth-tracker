'use client';

/**
 * The React parts of a costume theme (DESIGN.md → The Costume Rule; doc/guide/temi.md § Il costume):
 * the emblem beside a page's name, the band under the header, the drawing in a wait, the figures of a heading
 * (`HeadingText`, re-exported from its own hook-free module). Outside a costume theme, or outside the dashboard,
 * each renders what was there before: no drawing, a band with no height, a span no rule names.
 */
import type { ReactNode } from 'react';
// From ColorThemeContext, not CostumeScopeContext: the shared bundle (see `CostumeScopeContext` there).
import { useCostumeParts, useThemeCostume } from '@/contexts/ColorThemeContext';
import { COSTUME_PAINT, WAIT_ART_BOX, resolveEmblem, type CostumeHand, type EmblemArt, type EmblemPage } from '@/lib/constants/themeCostume';

export { HeadingText } from '@/components/ui/heading-text';

/** An emblem's art, or an absence's drawing: decorative, hidden from the reader, painted with the scope's tokens. */
export function EmblemSvg({ art, hand, size }: { art: EmblemArt; hand: CostumeHand; size: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox={art.viewBox}
      aria-hidden="true"
      focusable="false"
      fill="none"
      stroke={COSTUME_PAINT.ornament}
      {...hand}
      // Never on paper: the print reset is CSS and cannot reach a React mark.
      className="shrink-0 self-center print:hidden"
    >
      {art.body}
    </svg>
  );
}

/** The emblem's box while its art is on the way: sized, empty, so the label beside it never moves. */
function EmblemBox({ size }: { size: number }) {
  return <span aria-hidden="true" className="shrink-0 self-center print:hidden" style={{ width: size, height: size }} />;
}

/** The active costume's emblem for a page; its empty box while the parts load; nothing in a palette theme or out of scope. */
export function ThemeEmblem({ page, size }: { page?: EmblemPage; size: number }) {
  const costume = useThemeCostume();
  const parts = useCostumeParts();
  if (!costume) return null;
  const art = resolveEmblem(parts, page);
  return art && parts ? <EmblemSvg art={art} hand={parts.emblems.hand} size={size} /> : <EmblemBox size={size} />;
}

/** A heading with the emblem before it; without a costume the heading alone, the DOM of a palette theme. */
export function ThemeEmblemLead({ page, size, children }: { page?: EmblemPage; size: number; children: ReactNode }) {
  const costume = useThemeCostume();
  if (!costume) return <>{children}</>;
  // A `div`: it wraps an `h1`.
  return (
    <div className="flex min-w-0 items-center gap-2">
      <ThemeEmblem page={page} size={size} />
      {children}
    </div>
  );
}

/**
 * The band under the page header, always in the DOM: only a costume's `--costume-header-band-height`
 * gives it a height (globals.css → Theme costume), so the prerendered first paint already holds it.
 */
export function ThemeHeaderBand() {
  return <div aria-hidden="true" className="costume-header-band" />;
}

/** A costume's drawing in a wait: decorative, silent — the wait is announced by the block that holds it. */
export function CostumeWait() {
  const drawn = useThemeCostume()?.waitArt ?? false;
  const wait = useCostumeParts()?.wait;
  if (!drawn) return null;
  return (
    <span
      aria-hidden="true"
      data-costume-wait=""
      className="ml-auto hidden shrink-0 items-end justify-end tablet:flex print:hidden"
      style={{ width: WAIT_ART_BOX.width, height: WAIT_ART_BOX.height }}
    >
      {wait && (
        <svg width={wait.width} height={wait.height} viewBox={wait.viewBox} focusable="false" fill="none" stroke={COSTUME_PAINT.ornament} {...wait.hand}>
          {wait.base}
          {wait.steps.map((step, index) => (
            <g key={index} className="costume-wait-step" data-step={index + 1}>
              {step}
            </g>
          ))}
        </svg>
      )}
    </span>
  );
}
