/**
 * A route's icon in the shell (`components/layout/NavGlyph.tsx`, DESIGN.md → The Costume Rule): the costume's
 * emblem of that page once its parts are here, else the lucide icon in the same box. Drawn by the REAL costume
 * modules through the real provider, which reads the theme from the storage.
 *
 * Seen red (2027-01-02) with the fallback drawn for a page without art, with the emblem's hand dropped and with
 * `fill="none"` dropped.
 *
 * On paper the lucide icon stands in: seen red (2027-01-02) with the emblem's `print:hidden` dropped.
 *
 * The store of a costume's parts never empties, so «before the parts arrive» is Egeo's FIRST case in the file.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { act, render } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/firebase/config', () => ({ auth: { currentUser: null }, db: {} }));
vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ user: null }) }));
vi.mock('@/lib/services/userPreferencesService', () => ({
  getUserPreferences: vi.fn(async () => ({})),
  setUserPreferences: vi.fn(async () => undefined),
}));

import { ColorThemeProvider, loadCostume } from '@/contexts/ColorThemeContext';
import { CostumeScope } from '@/contexts/CostumeScopeContext';
import { NavGlyph } from '@/components/layout/NavGlyph';
import { primaryNav } from '@/lib/constants/navigation';

const [panoramica, patrimonio] = primaryNav;
const TEMPLE = 'M2 8 L11 2 L20 8 M4 8 V18 M8 8 V18 M14 8 V18 M18 8 V18 M2 20 H20';
const AMPHORA =
  'M8 2.5 H14 M9.5 2.5 V6 M12.5 2.5 V6 M9.5 6 C5.5 8.5 6 14.5 9 18 H13 C16 14.5 16.5 8.5 12.5 6 M9.5 4 C4.5 3.5 3.5 8 6.5 10.5 M12.5 4 C17.5 3.5 18.5 8 15.5 10.5 M8 20.5 H14';

beforeEach(() => {
  localStorage.clear();
});

function renderGlyph(item: typeof panoramica) {
  const { container } = render(
    <ColorThemeProvider>
      <CostumeScope>
        <NavGlyph item={item} className="size-5" />
      </CostumeScope>
    </ColorThemeProvider>,
  );
  return () => container.querySelector('svg')!;
}

const wear = (theme: string) => localStorage.setItem('color-theme', theme);

const expectLucide = (svg: SVGSVGElement) => {
  expect(svg.classList.contains('lucide')).toBe(true);
  expect(svg.classList.contains('size-5')).toBe(true);
};

describe('NavGlyph', () => {
  it('draws the lucide icon in the default theme', () => {
    expectLucide(renderGlyph(patrimonio)());
  });

  it('draws the lucide icon until Egeo’s parts arrive, then the page’s emblem in the same box', async () => {
    wear('egeo');
    const glyph = renderGlyph(patrimonio);
    expectLucide(glyph());

    await act(() => loadCostume('egeo'));
    const svg = glyph();
    expect(svg.classList.contains('lucide')).toBe(false);
    expect(svg.getAttribute('class')).toBe('size-5 print:hidden');
    expect(svg.getAttribute('stroke')).toBe('currentColor');
    // The emblem's own hand, not the icons': Egeo's 1.6 with round ends, and no fill on its closed shapes.
    expect(svg.getAttribute('fill')).toBe('none');
    expect(svg.getAttribute('stroke-width')).toBe('1.6');
    expect(svg.getAttribute('stroke-linecap')).toBe('round');
    expect(svg.getAttribute('stroke-linejoin')).toBe('round');
    expect(svg.getAttribute('aria-hidden')).toBe('true');
    expect(svg.getAttribute('viewBox')).toBe('0 0 22 22');
    expect(svg.querySelector('path')!.getAttribute('d')).toBe(AMPHORA);
    // On paper the lucide icon, off the screen until then, takes the emblem's place.
    const printed = svg.nextElementSibling!;
    expect(printed.classList.contains('lucide')).toBe(true);
    expect(printed.getAttribute('class')).toContain('size-5 hidden print:block');
  });

  it('draws the temple for the Panoramica in Egeo', async () => {
    wear('egeo');
    await act(() => loadCostume('egeo'));
    expect(renderGlyph(panoramica)().querySelector('path')!.getAttribute('d')).toBe(TEMPLE);
  });

  it('keeps the lucide icon in a costume with one emblem for every page', async () => {
    wear('orbita');
    await act(() => loadCostume('orbita'));
    expectLucide(renderGlyph(patrimonio)());
  });

  it('brings none of the headings’ code into the shell', () => {
    const source = readFileSync(resolve(__dirname, '../components/layout/NavGlyph.tsx'), 'utf8');
    expect(source).not.toContain('components/ui/theme-costume');
  });
});
