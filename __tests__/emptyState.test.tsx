/**
 * «Nothing is recorded», with and without a costume's drawing (DESIGN.md → The Absence-Has-Three-Names Rule, The Costume
 * Rule, 2027-01-01): the drawing stands BESIDE the words, which are the same to the character; without one the DOM is the
 * column of always. The registry is stubbed to give Orbita a drawing and Egeo none.
 *
 * «Before the parts arrive» is the FIRST case: the store of a costume's parts never empties.
 *
 * Seen red on 2027-01-01 with the box rendered only once the art is there.
 */
import { act, render } from '@testing-library/react';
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
      orbita: { ...original.COLOR_THEME_META.orbita, costume: { piece: null, emptyArt: true, waitArt: false } },
      // A costume that draws nothing of this, whatever the real Egeo grows.
      egeo: { ...original.COLOR_THEME_META.egeo, costume: { piece: null, emptyArt: false, waitArt: false } },
    },
  };
});
vi.mock('@/components/costumes/orbita', async () => {
  await gate.opened;
  const art = { viewBox: '0 0 64 64', body: <rect width={64} height={64} /> };
  return { default: { emblems: { hand: {}, fallback: art, pages: {} }, empty: { hand: { strokeWidth: 2 }, art } } };
});

import { ColorThemeProvider, loadCostume } from '@/contexts/ColorThemeContext';
import { CostumeScope } from '@/contexts/CostumeScopeContext';
import { EmptyState } from '@/components/ui/empty-state';

const MESSAGE = 'Nessun fenicottero registrato: aggiungine uno.';

function renderIn(theme: string) {
  localStorage.setItem('color-theme', theme);
  const { container } = render(
    <ColorThemeProvider>
      <CostumeScope><EmptyState className="mt-2" message={MESSAGE} action={<button type="button">Aggiungi</button>} /></CostumeScope>
    </ColorThemeProvider>,
  );
  return container.querySelector('[data-costume-scope]')!.firstElementChild as HTMLElement;
}

/** The words as a reader meets them: the sentence, then the action. */
const wordsOf = (root: HTMLElement) => [root.querySelector('p')?.textContent, root.querySelector('p')?.nextElementSibling?.textContent];

beforeEach(() => localStorage.clear());

describe('EmptyState', () => {
  it('should hold the drawing’s box beside the words before it arrives, and draw in that same box', async () => {
    const root = renderIn('orbita');
    const box = root.firstElementChild as HTMLElement;
    expect([box.tagName, box.getAttribute('aria-hidden'), box.style.width, box.style.height]).toEqual(['SPAN', 'true', '64px', '64px']);
    expect(box.childNodes).toHaveLength(0);
    expect(root.className).toContain('mt-2');
    expect(wordsOf(root)).toEqual([MESSAGE, 'Aggiungi']);

    gate.open();
    await act(() => loadCostume('orbita'));
    expect(root.firstElementChild).toBe(box);
    expect([...box.children].map((node) => [node.tagName, node.getAttribute('width'), node.getAttribute('stroke-width')])).toEqual([['svg', '64', '2']]);
    expect(wordsOf(root)).toEqual([MESSAGE, 'Aggiungi']);
  });

  it.each(['default', 'egeo'])('should be the column of words alone in %s', async (theme) => {
    const root = renderIn(theme);
    await act(() => loadCostume('egeo'));
    expect(root.outerHTML).toBe(
      `<div class="flex min-w-0 flex-col mt-2"><p class="text-[13px] leading-[1.45] text-muted-foreground">${MESSAGE}</p><div class="mt-3.5"><button type="button">Aggiungi</button></div></div>`,
    );
  });
});
