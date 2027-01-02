/**
 * Orbita's planet, drawn by the REAL module (the sibling `costumeScope.test.tsx` stubs the registry; `vi.mock` is per
 * file, and `costumeScopeEgeo.test.tsx` is the same arrangement for the temple). The real provider reads `orbita` from
 * the storage; inside `CostumeScope` the page header holds the emblem's place twice — 18px beside the phone's title,
 * 22px before the desktop label — and draws there, once the module has arrived, a circle (r 5) in the primary and a ring
 * (an ellipse rx 10, ry 3.6, rotated −24° about its centre) in the costume's second tone; outside the scope nothing.
 *
 * The store of a costume's parts never empties, so «before the parts arrive» is the FIRST case of the file.
 *
 * Seen red (2026-11-22) with the registry's Orbita emblem deleted, (2026-12-31) with `null` returned while the parts load.
 */
import { act, render, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/firebase/config', () => ({ auth: { currentUser: null }, db: {} }));
vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ user: null }) }));
vi.mock('@/lib/services/userPreferencesService', () => ({
  getUserPreferences: vi.fn(async () => ({})),
  setUserPreferences: vi.fn(async () => undefined),
}));

import { ColorThemeProvider, loadCostume } from '@/contexts/ColorThemeContext';
import { CostumeScope } from '@/contexts/CostumeScopeContext';
import { PageHeader } from '@/components/layout/PageHeader';
import type { EmblemPage } from '@/lib/constants/themeCostume';

beforeEach(() => {
  localStorage.setItem('color-theme', 'orbita');
});

/** The page header inside the dashboard's scope, or outside any. */
function renderHeader({ emblem, inScope = true }: { emblem?: EmblemPage; inScope?: boolean } = {}) {
  const header = <PageHeader title="Novembre" label="Panoramica" emblem={emblem} />;
  return render(<ColorThemeProvider>{inScope ? <CostumeScope>{header}</CostumeScope> : header}</ColorThemeProvider>);
}

/** The two arts, phone (18px) then desktop (22px), once the costume's module has arrived. */
async function drawnEmblems(container: HTMLElement): Promise<SVGSVGElement[]> {
  // The module brings the Panoramica's bar too: its import is awaited, not timed.
  await act(() => loadCostume('orbita'));
  expect(container.querySelectorAll('svg[aria-hidden="true"]')).toHaveLength(2);
  return [...container.querySelectorAll<SVGSVGElement>('svg[aria-hidden="true"]')];
}

/** The empty boxes that hold the emblem's place while its art is on the way. */
const emptyBoxes = (container: HTMLElement) =>
  [...container.querySelectorAll<HTMLElement>('span[aria-hidden="true"]')].filter((node) => node.style.width !== '').map((node) => [node.style.width, node.style.height, node.childNodes.length]);

describe('PageHeader in Orbita', () => {
  it('holds the emblem’s place, empty, before the parts arrive', async () => {
    const { container } = renderHeader();
    expect(emptyBoxes(container)).toEqual([['18px', '18px', 0], ['22px', '22px', 0]]);
    expect(container.querySelectorAll('svg')).toHaveLength(0);
    await drawnEmblems(container);
    expect(emptyBoxes(container)).toEqual([]);
  });

  it('draws the planet at 18px beside the phone title and at 22px before the desktop label, inside the scope', async () => {
    const svgs = await drawnEmblems(renderHeader().container);
    expect(svgs.map((svg) => svg.getAttribute('width'))).toEqual(['18', '22']);
    const attributes = (node: Element, names: string[]) => names.map((name) => node.getAttribute(name));
    for (const svg of svgs) {
      const circles = svg.querySelectorAll('circle');
      const ellipses = svg.querySelectorAll('ellipse');
      expect(circles).toHaveLength(1);
      expect(attributes(circles[0], ['r', 'stroke'])).toEqual(['5', 'var(--primary)']);
      expect(ellipses).toHaveLength(1);
      expect(attributes(ellipses[0], ['rx', 'ry', 'transform', 'stroke', 'stroke-width'])).toEqual(['10', '3.6', 'rotate(-24 11 11)', 'var(--costume-accent)', '1.3']);
    }
    expect(svgs[1].nextElementSibling?.textContent).toContain('Panoramica');
  });

  it('draws neither art nor box outside the scope', async () => {
    const { container } = renderHeader({ inScope: false });
    await waitFor(() => expect(document.documentElement.hasAttribute('data-costume')).toBe(true));
    expect(container.querySelectorAll('svg')).toHaveLength(0);
    expect(emptyBoxes(container)).toEqual([]);
  });

  // 2026-11-22: Egeo draws a page's own art; Orbita keeps the planet on every page (the twelve ids, 2026-11-23).
  it.each([
    'panoramica', 'patrimonio', 'cashflow', 'analisi', 'rendimenti', 'storico', 'allocazione', 'previdenza', 'fire', 'hall-of-fame', 'assistente', 'impostazioni',
  ] as const)('draws the planet on %s', async (page) => {
    for (const svg of await drawnEmblems(renderHeader({ emblem: page }).container)) {
      expect([...svg.querySelectorAll('circle')].map((circle) => circle.getAttribute('r'))).toEqual(['5']);
      expect(svg.querySelectorAll('ellipse')).toHaveLength(1);
      expect(svg.querySelectorAll('path')).toHaveLength(0);
    }
  });
});
