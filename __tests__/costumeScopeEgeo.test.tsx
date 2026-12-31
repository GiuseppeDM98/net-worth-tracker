/**
 * Egeo's emblems, drawn by the REAL module (the sibling `costumeScope.test.tsx` stubs the registry to give a
 * palette theme a costume, so this half lives in its own file: `vi.mock` is per file). The real provider reads
 * `egeo` from the storage (`useThemeCostume` calls its own module's `useColorTheme`, which a mock of the module
 * would not reach); inside `CostumeScope` the page header holds the emblem's place twice — 18px beside the phone's
 * title, 22px before the desktop label — and draws the art there once the costume's module has arrived; outside it
 * nothing (the landing and the access pages wear the palette only).
 *
 * The store of a costume's parts never empties, so «before the parts arrive» is the FIRST case of the file: no later
 * one can see it.
 *
 * Seen red with the registry's Egeo emblems deleted; the page cases (2026-11-22) with `pages: {}` for Egeo; the nine
 * pages of 2026-11-23 with the flame given the lamp's path; the first case (2026-12-31) with `null` returned while the
 * parts load.
 */
import { render, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/firebase/config', () => ({ auth: { currentUser: null }, db: {} }));
vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ user: null }) }));
vi.mock('@/lib/services/userPreferencesService', () => ({
  getUserPreferences: vi.fn(async () => ({})),
  setUserPreferences: vi.fn(async () => undefined),
}));

import { ColorThemeProvider } from '@/contexts/ColorThemeContext';
import { CostumeScope } from '@/contexts/CostumeScopeContext';
import { PageHeader } from '@/components/layout/PageHeader';
import type { EmblemPage } from '@/lib/constants/themeCostume';

beforeEach(() => {
  localStorage.setItem('color-theme', 'egeo');
});

const TEMPLE = 'M2 8 L11 2 L20 8 M4 8 V18 M8 8 V18 M14 8 V18 M18 8 V18 M2 20 H20';
const AMPHORA =
  'M8 2 H14 M9 2 V5 M13 2 V5 M9 5 C4 7 4 14 8 18 H14 C18 14 18 7 13 5 M9 20 H13 M10 18 V20 M12 18 V20 M9 3.5 C6 4 5.5 7 7 9 M13 3.5 C16 4 16.5 7 15 9';
const WAVES =
  'M2 9 C4 6 6 6 7 9 C8 12 10 12 11 9 C12 6 14 6 15 9 C16 12 18 12 20 9 M2 15 C4 12 6 12 7 15 C8 18 10 18 11 15 C12 12 14 12 15 15 C16 18 18 18 20 15';

// 2026-11-23: one mark per page. Each a single path at 22 × 22, but Previdenza's shield: two circles.
const PAGE_PATHS: Partial<Record<EmblemPage, string>> = {
  analisi: 'M11 3 V19 M7 19 H15 M4 6 H18 M4 6 L2 12 H6 Z M18 6 L16 12 H20 Z',
  rendimenti: 'M6 19 C9 15 11 10 12 3 M9 15 C7 15 5 13 5 11 C7 11 9 13 9 15 M11 10 C9 9 8 7 9 5 C11 6 11 8 11 10',
  storico: 'M5 4 H15 C17 4 17 7 15 7 H5 M5 4 C3 4 3 7 5 7 M7 7 V18 M13 7 V18 M5 18 H15 C17 18 17 21 15 21 H5 C3 21 3 18 5 18',
  allocazione: 'M3 19 V3 H19 V15 H7 V7 H15 V11 H11',
  fire: 'M11 3 C14 7 16 10 14 13 C16 12 17 14 16 16 C15 19 7 19 6 16 C5 13 8 9 11 3 M9 20 H13',
  'hall-of-fame': 'M7 19 C2 15 2 7 7 3 M15 19 C20 15 20 7 15 3 M5 15 L3 14 M4 11 L2 10 M5 7 L3 6 M17 15 L19 14 M18 11 L20 10 M17 7 L19 6',
  assistente: 'M3 12 H14 C16 12 18 11 20 9 C19 13 17 17 11 17 C7 17 4 15 3 12 Z M11 12 C11 10 12 9 11 7',
  impostazioni: 'M6 4 H16 M6 4 C4 4 4 7 6 7 M16 4 C18 4 18 7 16 7 M6 7 H16 M8 7 V18 M11 7 V18 M14 7 V18 M6 18 H16 M5 20 H17',
};

/** The page header inside the dashboard's scope, or outside any. */
function renderHeader({ emblem, inScope = true }: { emblem?: EmblemPage; inScope?: boolean } = {}) {
  const header = <PageHeader title="Novembre" label="Panoramica" emblem={emblem} />;
  return render(<ColorThemeProvider>{inScope ? <CostumeScope>{header}</CostumeScope> : header}</ColorThemeProvider>);
}

/** The two arts, phone (18px) then desktop (22px), once the costume's module has arrived. */
async function drawnEmblems(container: HTMLElement): Promise<SVGSVGElement[]> {
  await waitFor(() => expect(container.querySelectorAll('svg[aria-hidden="true"]')).toHaveLength(2));
  return [...container.querySelectorAll<SVGSVGElement>('svg[aria-hidden="true"]')];
}

/** The empty boxes that hold the emblem's place while its art is on the way. */
const emptyBoxes = (container: HTMLElement) =>
  [...container.querySelectorAll<HTMLElement>('span[aria-hidden="true"]')].filter((node) => node.style.width !== '').map((node) => [node.style.width, node.style.height, node.childNodes.length]);

describe('PageHeader in Egeo', () => {
  it('holds the emblem’s place, empty, before the parts arrive, and draws the temple in the same place after', async () => {
    const { container } = renderHeader();
    expect(emptyBoxes(container)).toEqual([['18px', '18px', 0], ['22px', '22px', 0]]);
    expect(container.querySelectorAll('svg')).toHaveLength(0);
    const label = container.querySelector('p.tile-eyebrow')!;
    expect((label.previousElementSibling as HTMLElement).style.width).toBe('22px');

    const svgs = await drawnEmblems(container);
    expect(emptyBoxes(container)).toEqual([]);
    expect(label.previousElementSibling).toBe(svgs[1]);
  });

  it('draws the temple at 18px beside the phone title and at 22px before the desktop label, inside the scope', async () => {
    const svgs = await drawnEmblems(renderHeader().container);
    expect(svgs.map((svg) => svg.getAttribute('width'))).toEqual(['18', '22']);
    for (const svg of svgs) {
      const paths = svg.querySelectorAll('path');
      expect(paths).toHaveLength(1);
      expect(paths[0].getAttribute('d')).toBe(TEMPLE);
    }
    // The 22px one sits right before the label's eyebrow, on the desktop row.
    expect(svgs[1].nextElementSibling?.textContent).toContain('Panoramica');
  });

  it('draws neither art nor box outside the scope', async () => {
    const { container } = renderHeader({ inScope: false });
    await waitFor(() => expect(document.documentElement.hasAttribute('data-costume')).toBe(true));
    expect(container.querySelectorAll('svg')).toHaveLength(0);
    expect(emptyBoxes(container)).toEqual([]);
  });

  it('leaves the default theme its title alone', () => {
    localStorage.setItem('color-theme', 'default');
    const { container } = renderHeader();
    expect(container.querySelectorAll('svg')).toHaveLength(0);
    expect(emptyBoxes(container)).toEqual([]);
    expect(container.querySelector('h1')?.previousElementSibling).toBeNull();
  });

  // 2026-11-22: Patrimonio an amphora, Cashflow two waves; the Panoramica names its page and keeps the temple.
  it.each([
    ['patrimonio', AMPHORA],
    ['cashflow', WAVES],
    ['panoramica', TEMPLE],
    ...(Object.entries(PAGE_PATHS) as Array<[EmblemPage, string]>),
  ] as Array<[EmblemPage, string]>)('draws the %s mark at both sizes', async (page, d) => {
    const svgs = await drawnEmblems(renderHeader({ emblem: page }).container);
    expect(svgs.map((svg) => [...svg.querySelectorAll('path')].map((path) => path.getAttribute('d')))).toEqual([[d], [d]]);
  });

  it('draws Previdenza’s shield as two circles on one centre, at both sizes', async () => {
    for (const svg of await drawnEmblems(renderHeader({ emblem: 'previdenza' }).container)) {
      expect(svg.querySelectorAll('path')).toHaveLength(0);
      expect([...svg.querySelectorAll('circle')].map((circle) => ['cx', 'cy', 'r'].map((name) => circle.getAttribute(name)).join(' '))).toEqual([
        '11 11 8',
        '11 11 3',
      ]);
    }
  });

  it('draws twelve arts, no two alike, each an ornament stroked at 1,6 on a 22 × 22 box', async () => {
    const pages: EmblemPage[] = ['panoramica', 'patrimonio', 'cashflow', 'previdenza', ...(Object.keys(PAGE_PATHS) as EmblemPage[])];
    const arts = new Set<string>();
    for (const page of pages) {
      const { container, unmount } = renderHeader({ emblem: page });
      const [svg] = await drawnEmblems(container);
      expect(svg.getAttribute('viewBox'), page).toBe('0 0 22 22');
      expect(svg.getAttribute('stroke'), page).toBe('var(--costume-ornament)');
      expect(svg.getAttribute('stroke-width'), page).toBe('1.6');
      expect(svg.querySelectorAll('[stroke]'), `${page}: one tone`).toHaveLength(0);
      arts.add(svg.innerHTML);
      unmount();
    }
    expect(arts.size).toBe(12);
  });
});
