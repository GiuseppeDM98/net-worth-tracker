/**
 * A costume's drawing in a wait (DESIGN.md → The Costume Rule, §5 Tile Grid Skeleton, 2027-01-01): beside the verdict's
 * bars, inside the ONE `role="status"` and hidden from the reader; five steps in order; none without the verdict, none in
 * a theme that declares no drawing. The registry is stubbed to give Orbita one and Egeo none.
 *
 * «Before the parts arrive» is the FIRST case: the store of a costume's parts never empties.
 *
 * Seen red on 2027-01-01 with `CostumeWait` moved out of the announced block.
 */
import { act, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const gate = vi.hoisted(() => {
  let open = () => {};
  const opened = new Promise<void>((resolve) => { open = resolve; });
  return { opened, open: () => open() };
});

vi.mock('@/lib/firebase/config', () => ({ auth: { currentUser: null }, db: {} }));
vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ user: null }) }));
vi.mock('@/lib/services/userPreferencesService', () => ({
  getUserPreferences: vi.fn(async () => ({})),
  setUserPreferences: vi.fn(async () => undefined),
}));
vi.mock('@/lib/constants/colorTheme', async (importOriginal) => {
  const original = await importOriginal<typeof import('@/lib/constants/colorTheme')>();
  return {
    ...original,
    COLOR_THEME_META: {
      ...original.COLOR_THEME_META,
      orbita: { ...original.COLOR_THEME_META.orbita, costume: { piece: null, emptyArt: false, waitArt: true } },
      // A costume that draws nothing of this, whatever the real Egeo grows.
      egeo: { ...original.COLOR_THEME_META.egeo, costume: { piece: null, emptyArt: false, waitArt: false } },
    },
  };
});
vi.mock('@/components/costumes/orbita', async () => {
  await gate.opened;
  const square = <rect width={10} height={10} />;
  return {
    default: {
      emblems: { hand: {}, fallback: { viewBox: '0 0 1 1', body: null }, pages: {} },
      wait: { viewBox: '0 0 100 20', width: 100, height: 20, hand: {}, base: <path d="M0 20 H100" />, steps: [square, square, square, square, square] },
    },
  };
});

import { ColorThemeProvider, loadCostume } from '@/contexts/ColorThemeContext';
import { CostumeScope } from '@/contexts/CostumeScopeContext';
import { TileGridSkeleton } from '@/components/ui/tile-grid-skeleton';

function renderIn(theme: string, props: Parameters<typeof TileGridSkeleton>[0] = {}) {
  localStorage.setItem('color-theme', theme);
  return render(<ColorThemeProvider><CostumeScope><TileGridSkeleton {...props} /></CostumeScope></ColorThemeProvider>);
}
const SKELETON = 'motion-safe:animate-pulse rounded bg-muted';
const drawings = () => [...document.querySelectorAll<HTMLElement>('[data-costume-wait]')];

beforeEach(() => localStorage.clear());

describe('TileGridSkeleton in a costume that draws its wait', () => {
  it('should hold the drawing’s box, then draw its five steps in it, inside the one announced block', async () => {
    renderIn('orbita');
    const [box] = drawings();
    expect([box.getAttribute('aria-hidden'), box.style.width, box.style.height]).toEqual(['true', '176px', '46px']);
    expect(box.childNodes).toHaveLength(0);

    gate.open();
    await act(() => loadCostume('orbita'));
    expect(drawings()).toEqual([box]);
    expect(box.querySelectorAll('svg')).toHaveLength(1);
    expect([...box.querySelectorAll('.costume-wait-step')].map((step) => step.getAttribute('data-step'))).toEqual(['1', '2', '3', '4', '5']);
    expect(screen.getAllByRole('status')).toHaveLength(1);
    expect(screen.getByRole('status').contains(box)).toBe(true);
    // Beside the verdict's bars, which stay the block of always.
    expect((box.previousElementSibling as HTMLElement).style.viewTransitionName).toBe('page-verdict');
  });

  it('should draw none where the page keeps its own verdict', async () => {
    renderIn('orbita', { verdict: false });
    await act(() => loadCostume('orbita'));
    expect(drawings()).toHaveLength(0);
  });

  it.each(['default', 'egeo'])('should be the verdict’s three bars and the grid in %s', async (theme) => {
    renderIn(theme, { cells: [{ span: 12, lines: 1 }] });
    await act(() => loadCostume('egeo'));
    const bar = (size: string) => `<div data-slot="skeleton" aria-hidden="true" class="${SKELETON} ${size}"></div>`;
    expect(screen.getByRole('status').innerHTML).toBe(
      '<div class="flex items-end gap-6">' +
        `<div class="flex max-w-[920px] flex-col gap-2 min-w-0 flex-1 pt-1" style="view-transition-name: page-verdict;">${bar('h-8 w-72')}${bar('h-4 w-full')}${bar('h-4 w-3/4')}</div>` +
        '</div>' +
        '<div class="grid grid-cols-1 gap-3 tablet:grid-cols-2 desktop:grid-cols-12"><div class="flex min-w-0 desktop:col-span-12 tablet:col-span-2">' +
        `<div data-tile="" class="flex-1 rounded-2xl border border-border bg-card p-5">${bar('mb-3 h-2.5 w-24')}${bar('mb-4 h-[13px] w-4/5')}<div class="space-y-2">${bar('h-3.5')}</div></div>` +
        '</div></div>',
    );
  });
});
