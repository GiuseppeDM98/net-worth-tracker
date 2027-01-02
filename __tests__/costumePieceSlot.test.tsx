/**
 * The place of a costume's piece under the Panoramica's header (DESIGN.md → The Costume Rule, 2027-01-01): one box, its
 * height the stylesheet's, a silhouette until the piece's module AND the payload are there; absent for an account a piece has
 * nothing to draw for. The same box and silhouette in the session's wait of `/dashboard` and of no other route.
 *
 * The store of a costume's parts never empties, so «before the parts arrive» is the FIRST case of the file: Orbita's own
 * module, held behind a gate.
 *
 * Seen red on 2027-01-01 with `!compact` dropped, with `null` returned while `Piece` is undefined, with the pathname's
 * condition dropped from `AuthWaitFallback`; on 2027-01-02 with the silhouette drawn while `!Piece` alone (a module that
 * fails leaves it up for good), with it left under the piece, and with it drawn in a theme that has no piece.
 */
import { act, render, screen } from '@testing-library/react';
import { renderToString } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const gate = vi.hoisted(() => {
  let open = () => {};
  const opened = new Promise<void>((resolve) => { open = resolve; });
  return { opened, open: () => open() };
});
const screenOf = vi.hoisted(() => ({ compact: false, pathname: '/dashboard' }));

vi.mock('@/lib/firebase/config', () => ({ auth: { currentUser: null }, db: {} }));
vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ user: null }) }));
vi.mock('@/lib/services/userPreferencesService', () => ({
  getUserPreferences: vi.fn(async () => ({})),
  setUserPreferences: vi.fn(async () => undefined),
}));
vi.mock('@/components/costumes/orbita', async (importOriginal) => {
  const original = await importOriginal<typeof import('@/components/costumes/orbita')>();
  await gate.opened;
  return original;
});
// Egeo as a costume that draws nothing of this, whatever the real one grows.
vi.mock('@/components/costumes/egeo', () => ({ default: { emblems: { hand: {}, fallback: { viewBox: '0 0 1 1', body: null }, pages: {} } } }));
vi.mock('@/lib/hooks/useCompactLayout', () => ({ useCompactLayout: () => screenOf.compact }));
vi.mock('next/navigation', () => ({ usePathname: () => screenOf.pathname }));

import { ColorThemeProvider, loadCostume } from '@/contexts/ColorThemeContext';
import { CostumeScope } from '@/contexts/CostumeScopeContext';
import { CostumePieceSlot } from '@/components/dashboard/overview/CostumePieceSlot';
import { AuthWaitFallback } from '@/components/layout/AuthWaitFallback';
import { COSTUME_PIECE_SLOT_CLASS } from '@/lib/constants/colorTheme';
import type { DashboardOverviewPayload } from '@/types/dashboardOverview';
import { overviewPayload } from './overviewFixtures';

const WORDS = { isThisMonth: false, inMonth: 'a ottobre', ofMonth: 'ottobre', inYear: 'nel 2026' };
const PAYLOAD = overviewPayload();
const NO_ASSET: DashboardOverviewPayload = { ...PAYLOAD, flags: { ...PAYLOAD.flags, assetCount: 0 } };

function renderSlot(theme: string, overview: DashboardOverviewPayload | null, inScope = true) {
  localStorage.setItem('color-theme', theme);
  const slot = overview ? <CostumePieceSlot overview={overview} words={WORDS} /> : <CostumePieceSlot overview={null} />;
  return render(<ColorThemeProvider>{inScope ? <CostumeScope>{slot}</CostumeScope> : slot}</ColorThemeProvider>);
}

const slots = () => [...document.querySelectorAll<HTMLElement>('[data-costume-piece]')];
/** What stands in the slots: a silhouette, or whatever else. */
const inside = () => slots().map((slot) => [...slot.children].map((child) => child.getAttribute('data-slot') ?? child.tagName));
const bar = () => document.querySelector('dl[aria-label="Quadro rapido"]');

beforeEach(() => {
  localStorage.clear();
  Object.assign(screenOf, { compact: false, pathname: '/dashboard' });
});

describe('CostumePieceSlot', () => {
  it('should hold the place, in silhouette and unsized by the script, until the piece arrives in it', async () => {
    renderSlot('orbita', PAYLOAD);
    expect(slots()).toHaveLength(1);
    expect(slots()[0].className).toBe(COSTUME_PIECE_SLOT_CLASS);
    expect(slots()[0].hasAttribute('style')).toBe(false);
    expect(inside()).toEqual([['skeleton']]);

    gate.open();
    await act(() => loadCostume('orbita'));
    expect(slots()).toHaveLength(1);
    expect(inside()).toEqual([['DL']]);
    // The page's words, handed through.
    expect(bar()?.textContent).toContain('Nel 2026');
  });

  it('should stay a silhouette while the page waits for its data, the piece’s module already there', async () => {
    renderSlot('orbita', null);
    await act(() => loadCostume('orbita'));
    expect(inside()).toEqual([['skeleton']]);
  });

  it.each([['no asset', NO_ASSET], ['a total of zero', overviewPayload({ totalValue: 0 })]])('should be absent for an account with %s', async (_case, overview) => {
    renderSlot('orbita', overview);
    await act(() => loadCostume('orbita'));
    expect(slots()).toHaveLength(0);
  });

  it.each([['default', true], ['egeo', true], ['orbita', false]])('should draw nothing in %s (in scope: %s), the box left to the stylesheet', async (theme, inScope) => {
    renderSlot(theme, PAYLOAD, inScope);
    await act(() => loadCostume('egeo'));
    expect(inside()).toEqual([[]]);
  });

  it.each(['default', 'egeo'])('should draw no silhouette in %s, which has no piece, at the first render and while the page waits', (theme) => {
    renderSlot(theme, null);
    expect(inside()).toEqual([[]]);
  });

  it('should draw the silhouette in the server’s HTML, which does not know the theme', () => {
    expect(renderToString(<ColorThemeProvider><CostumeScope><CostumePieceSlot overview={null} /></CostumeScope></ColorThemeProvider>)).toContain('data-slot="skeleton"');
  });

  it('should not render the piece on a screen under 1440', async () => {
    screenOf.compact = true;
    renderSlot('orbita', PAYLOAD);
    await act(() => loadCostume('orbita'));
    expect(inside()).toEqual([[]]);
  });
});

describe('the session’s wait', () => {
  it('should hold the piece’s place on the Panoramica, in silhouette, between the header and the announced wait', () => {
    render(<AuthWaitFallback />);
    expect(slots().map((slot) => slot.className)).toEqual([COSTUME_PIECE_SLOT_CLASS]);
    expect(inside()).toEqual([['skeleton']]);
    expect(slots()[0].nextElementSibling).toBe(screen.getByRole('status', { name: "Verifica dell'accesso" }));
  });

  it('should hold none on any other route', () => {
    screenOf.pathname = '/dashboard/assets';
    render(<AuthWaitFallback />);
    expect(slots()).toHaveLength(0);
  });
});
