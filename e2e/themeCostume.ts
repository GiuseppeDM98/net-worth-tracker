/**
 * The shared probes of the costume's first pass over the shell, the portals and the controls (DESIGN.md → The
 * Costume Rule, doc/guide/temi.md § Il costume, 2026-11-22). A helper, not a spec: the FILENAME chooses the project —
 * `theme.costume.spec.ts` at 1440, `.mobile` at 390, `.tablet` at 768×1024 and 1024×768.
 */
import { expect, type Page } from '@playwright/test';
import { COSTUME_THEMES, type ColorTheme } from '../lib/constants/colorTheme';

/** Every costume theme of the registry: a theme added there runs through these specs with no edit but its rows (`rowOf`). */
export const COSTUMES = COSTUME_THEMES;
export type Costume = ColorTheme;
export const MODES = ['light', 'dark'] as const;

/** Where the page itself wears the costume's faces: the verdict's (or a scene's) headline, a tile's eyebrow. */
const HEADLINE = '#page-main .costume-heading';
export const TILE_EYEBROW = '#page-main [data-tile] .tile-eyebrow';

/**
 * The costume's own face as the page paints it: the first family of `selector` — the headline, or the eyebrow for a
 * label, which a costume may give a companion face —, a loaded face that is not Geist.
 */
export async function costumeFaceOf(page: Page, selector: string = HEADLINE): Promise<string> {
  const face = await page.evaluate(async (selector) => {
    await document.fonts.ready;
    const element = document.querySelector(selector);
    const first = element ? getComputedStyle(element).fontFamily.split(',')[0].trim() : '';
    return { first, loaded: [...document.fonts].some((font) => font.status === 'loaded' && first !== '' && first.replace(/"/g, '') === font.family.replace(/"/g, '')) };
  }, selector);
  expect(face.first).not.toMatch(/Geist/);
  expect(face.loaded, `${selector}: «${face.first}» is loaded`).toBe(true);
  return face.first;
}

/** The first family of a computed `font-family`, as `costumeFaceOf` answers it. */
export const firstFamily = (fontFamily: string | null | undefined): string => (fontFamily ?? '').split(',')[0].trim();

/** A costume's row of a hand-keyed table of measures; a costume of the registry with no row is a red test. */
export function rowOf<T>(table: Partial<Record<Costume, T>>, costume: Costume): T {
  const row = table[costume];
  if (row === undefined) throw new Error(`no row for ${costume}`);
  return row;
}

/** What each costume draws, by hand: the measures a spec that loops over `COSTUMES` reads through `rowOf`. */
const PILL: Partial<Record<Costume, 'round' | string>> = { egeo: 'round', orbita: '0px' };
/** `--costume-heading-case`, as the wordmark and a modal's title compute it. */
export const HEADING_CASE: Partial<Record<Costume, string>> = { egeo: 'none', orbita: 'uppercase' };
/** The tile's image layers — Egeo's cap, Orbita's corner marks —, on a tile, a modal and a scene. */
export const TILE_IMAGE: Partial<Record<Costume, RegExp>> = { egeo: /^linear-gradient/, orbita: /^linear-gradient/ };

/** A pill's computed radius: `calc(infinity * 1px)` serialises as a huge length (3.35544e+07px). */
export function isRoundPill(radius: string | undefined): boolean {
  return parseFloat(radius ?? '0') > 1000;
}

/** Every one of these corners is the costume's pill: round, or its own length. */
export function expectPills(costume: Costume, corners: (string | null)[]): void {
  const pill = rowOf(PILL, costume);
  if (pill === 'round') expect(corners.every((corner) => isRoundPill(corner ?? undefined)), corners.join(' · ')).toBe(true);
  else expect(corners).toEqual(corners.map(() => pill));
}

/** The radius of the first match of `selector` (top-left corner), or `null` when nothing matches. */
export async function cornerOf(page: Page, selector: string): Promise<string | null> {
  return page.evaluate((selector) => {
    const element = document.querySelector(selector);
    return element ? getComputedStyle(element).borderTopLeftRadius : null;
  }, selector);
}

/** The `d` of every path inside the page header's desktop emblem (the 22px svg before the label), once its art has arrived. */
export async function desktopEmblem(page: Page): Promise<{ paths: string[]; circles: number }> {
  await page.locator('#page-main svg[aria-hidden="true"][width="22"]').first().waitFor();
  return page.evaluate(() => {
    const svg = [...document.querySelectorAll('#page-main svg[aria-hidden="true"][width="22"]')][0];
    return svg
      ? { paths: [...svg.querySelectorAll('path')].map((path) => path.getAttribute('d') ?? ''), circles: svg.querySelectorAll('circle').length }
      : { paths: [], circles: 0 };
  });
}

/** The computed colour of a token, read through a probe span laid inside `host` (a token's served form is not its authored one). */
export async function tokenColorIn(page: Page, host: string, token: string): Promise<string> {
  return page.evaluate(
    ({ host, token }) => {
      const parent = document.querySelector(host) ?? document.body;
      const probe = document.createElement('span');
      probe.style.color = `var(${token})`;
      parent.appendChild(probe);
      const color = getComputedStyle(probe).color;
      probe.remove();
      return color;
    },
    { host, token },
  );
}

/** A figure inside a heading: the mono, whatever face the costume gives the heading. */
export const MONO_FACE = /^"?Geist Mono/;

/** One computed property of the first match of `selector`, or `null` when nothing matches. */
export async function computedOf(page: Page, selector: string, property: string): Promise<string | null> {
  return page.evaluate(
    ({ selector, property }) => {
      const element = document.querySelector(selector);
      return element ? getComputedStyle(element).getPropertyValue(property) : null;
    },
    { selector, property },
  );
}

/** No element of the page sticks out of the viewport sideways. */
export async function expectNoHorizontalOverflow(page: Page): Promise<void> {
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
}

export const TEMPLE = 'M2 8 L11 2 L20 8 M4 8 V18 M8 8 V18 M14 8 V18 M18 8 V18 M2 20 H20';
export const AMPHORA =
  'M8 2.5 H14 M9.5 2.5 V6 M12.5 2.5 V6 M9.5 6 C5.5 8.5 6 14.5 9 18 H13 C16 14.5 16.5 8.5 12.5 6 M9.5 4 C4.5 3.5 3.5 8 6.5 10.5 M12.5 4 C17.5 3.5 18.5 8 15.5 10.5 M8 20.5 H14';
export const SCROLL = 'M6 3 H18 V16.5 M6 3 C4 3 3 4 3 6.5 H6 M6 3 V17 C6 19 7 20 9 20 H17 C19 20 20 18.5 20 16.5 H9.5 M9 8 H15 M9 12 H15';
export const FLAME = 'M11 2 C12 6 17 8 17 13 C17 17 14 20 11 20 C8 20 5 17 5 13 C5 11 6 9 8 8 C8 10 9 11 10 11 C9 8 10 4 11 2 Z M11 20 C9.5 19 9.5 16 11 14 C12.5 16 12.5 19 11 20';
export const MEANDER = 'M3 19 V3 H19 V15 H7 V7 H15 V11 H11';
export const CUP =
  'M5 3 H17 C17 10 14.5 13 11 13 C7.5 13 5 10 5 3 Z M11 13 V19 M7 19 H15 M5 5 C1.5 5 2 10 6.5 10 M17 5 C20.5 5 20 10 15.5 10';
export const WAVES =
  'M2 8.5 C5 4 8 4 11 8.5 C14 13 17 13 20 8.5 M2 15.5 C5 11 8 11 11 15.5 C14 20 17 20 20 15.5';

type EmblemRoute = 'panoramica' | 'patrimonio' | 'cashflow' | 'storico' | 'fire' | 'allocazione' | 'hall-of-fame';
/** Each costume's mark on the pages these specs open: a path's `d`, or Orbita's planet (a circle and a ring). */
const EMBLEMS: Partial<Record<Costume, Record<EmblemRoute, string | 'planet'>>> = {
  egeo: { panoramica: TEMPLE, patrimonio: AMPHORA, cashflow: WAVES, storico: SCROLL, fire: FLAME, allocazione: MEANDER, 'hall-of-fame': CUP },
  orbita: { panoramica: 'planet', patrimonio: 'planet', cashflow: 'planet', storico: 'planet', fire: 'planet', allocazione: 'planet', 'hall-of-fame': 'planet' },
};

/** The page header draws the costume's own mark for the route. */
export async function expectEmblem(page: Page, costume: Costume, route: EmblemRoute): Promise<void> {
  const emblem = await desktopEmblem(page);
  const expected = rowOf(EMBLEMS, costume)[route];
  if (expected === 'planet') expect(emblem.circles, `${costume} · ${route}: the planet`).toBe(1);
  else expect(emblem.paths, `${costume} · ${route}: its art`).toEqual([expected]);
}

/** The place of a costume's piece under the Panoramica's header (`CostumePieceSlot`). */
export const PIECE_SLOT = '[data-costume-piece]';

interface PieceWatch {
  /** Every height the piece's box stood at, in px; `null` for a frame with the page's first line and no box. */
  slot: (number | null)[];
  /** Every top, in the layout, of the line under it: the verdict's headline, or the bar that stands for it. */
  line: number[];
}

/**
 * Reads the piece's box and the line under it at every frame, from the document's first: a jump before the hydration is
 * over by the time a test looks. Not the sum of `layout-shift`: the page's label moves once beside its emblem, at the
 * hydration, above the box (doc/guide/temi.md § Per-page blind spots). The line is read by its offsets, which leave a
 * transform out: the verdict enters from 16px below, transparent, and a frame caught there is no move of the page.
 */
export async function watchPiece(page: Page): Promise<() => Promise<PieceWatch>> {
  await page.addInitScript(() => {
    const watch = { slot: [] as (number | null)[], line: [] as number[] };
    (window as unknown as { __piece: typeof watch }).__piece = watch;
    const note = <T>(seen: T[], value: T) => { if (!seen.includes(value)) seen.push(value); };
    const layoutTop = (element: HTMLElement | null): number => (element ? element.offsetTop + layoutTop(element.offsetParent as HTMLElement | null) : 0);
    const sample = () => {
      const line = document.querySelector('main [style*="page-verdict"]')?.querySelector<HTMLElement>('h2, [data-slot="skeleton"]');
      if (line && line.getBoundingClientRect().height > 0) {
        note(watch.slot, document.querySelector('[data-costume-piece]')?.getBoundingClientRect().height ?? null);
        note(watch.line, layoutTop(line));
      }
      requestAnimationFrame(sample);
    };
    requestAnimationFrame(sample);
  });
  return () => page.evaluate(() => (window as unknown as { __piece: PieceWatch }).__piece);
}
