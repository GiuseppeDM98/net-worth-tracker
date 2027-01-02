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
  'M8 2.5 H14 M9.5 2.5 V6 M12.5 2.5 V6 M9.5 6 C5.5 8.5 6 14.5 9 18 H13 C16 14.5 16.5 8.5 12.5 6 M9.5 4 C4.5 3.5 3.5 8 6.5 10.5 M12.5 4 C17.5 3.5 18.5 8 15.5 10.5 M8 20.5 H14';
const WAVES =
  'M2 8.5 C5 4 8 4 11 8.5 C14 13 17 13 20 8.5 M2 15.5 C5 11 8 11 11 15.5 C14 20 17 20 20 15.5';

// One mark per page. Each a single path at 22 × 22, but the owl and the wheel: a path and two circles (2027-01-02).
const PAGE_PATHS: Partial<Record<EmblemPage, string>> = {
  analisi: 'M11 3 V19 M7 19 H15 M4 6 H18 M4 6 L2 12 H6 Z M18 6 L16 12 H20 Z',
  rendimenti: 'M11 20 V9 M11 14 C6.5 14 3.5 11.5 3.5 7 C8 7 11 9.5 11 14 Z M11 10 C15.5 10 18.5 7.5 18.5 3 C14 3 11 5.5 11 10 Z',
  storico: 'M6 3 H18 V16.5 M6 3 C4 3 3 4 3 6.5 H6 M6 3 V17 C6 19 7 20 9 20 H17 C19 20 20 18.5 20 16.5 H9.5 M9 8 H15 M9 12 H15',
  allocazione: 'M3 19 V3 H19 V15 H7 V7 H15 V11 H11',
  fire: 'M11 2 C12 6 17 8 17 13 C17 17 14 20 11 20 C8 20 5 17 5 13 C5 11 6 9 8 8 C8 10 9 11 10 11 C9 8 10 4 11 2 Z M11 20 C9.5 19 9.5 16 11 14 C12.5 16 12.5 19 11 20',
  'hall-of-fame': 'M5 3 H17 C17 10 14.5 13 11 13 C7.5 13 5 10 5 3 Z M11 13 V19 M7 19 H15 M5 5 C1.5 5 2 10 6.5 10 M17 5 C20.5 5 20 10 15.5 10',
  previdenza: 'M11 2.5 L19 5 V11 C19 15.5 15.5 18.5 11 20.5 C6.5 18.5 3 15.5 3 11 V5 Z M11 7 V15 M7.5 10.5 H14.5',
};

/** The two marks drawn with circles too: the owl’s eyes, the wheel’s rim and hub. */
const ROUND_ARTS = [
  ['assistente', 'M4 3.5 L7.5 5.5 H14.5 L18 3.5 V12 C18 17 14.5 20 11 20 C7.5 20 4 17 4 12 Z M11 13 V15', ['8 10.5 2.2', '14 10.5 2.2']],
  ['impostazioni', 'M11 2.5 V8.5 M11 13.5 V19.5 M2.5 11 H8.5 M13.5 11 H19.5 M5 5 L9.2 9.2 M12.8 12.8 L17 17 M17 5 L12.8 9.2 M9.2 12.8 L5 17', ['11 11 8.5', '11 11 2.5']],
] as const;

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

  it.each(ROUND_ARTS)('draws the %s mark, its path and its two circles, at both sizes', async (page, d, rounds) => {
    for (const svg of await drawnEmblems(renderHeader({ emblem: page }).container)) {
      expect([...svg.querySelectorAll('path')].map((path) => path.getAttribute('d'))).toEqual([d]);
      expect([...svg.querySelectorAll('circle')].map((circle) => ['cx', 'cy', 'r'].map((name) => circle.getAttribute(name)).join(' '))).toEqual(rounds);
    }
  });

  it('draws twelve arts, no two alike, each an ornament stroked at 1,6 on a 22 × 22 box', async () => {
    const pages: EmblemPage[] = ['panoramica', 'patrimonio', 'cashflow', 'assistente', 'impostazioni', ...(Object.keys(PAGE_PATHS) as EmblemPage[])];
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
