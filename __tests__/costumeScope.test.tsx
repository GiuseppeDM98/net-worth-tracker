/**
 * The costume is worn only in scope (DESIGN.md → The Costume Rule, 2026-11-21): `useThemeCostume`
 * answers the active theme's costume inside `CostumeScope` and `null` outside it; an emblem's box is held
 * only in scope; the provider puts `data-costume` on <html> for a costume theme and takes it off for a
 * palette one; the header band is in the header AND in its skeleton (the prerendered first paint holds
 * it); a synced theme name the registry does not know changes nothing. The registry is stubbed to give
 * a palette theme a costume, so the mechanism is tested without a real one: that theme has no parts to fetch, and its
 * emblem stays the empty box. The art itself is in `costumeScopeEgeo.test.tsx` and `costumeScopeOrbita.test.tsx`.
 *
 * The parts' store (2026-12-31), on loaders of the test's own: seen red with a rejected promise kept in `pending`.
 *
 * Seen red on 2026-11-21 with the svg rendered unconditionally, with the removal branch of
 * `applyThemeAttribute` dropped, with the band taken off the skeleton, and with the `isColorTheme`
 * guard dropped from the Firestore sync.
 */
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const preferences = vi.hoisted(() => ({ value: {} as Record<string, unknown> }));

vi.mock('@/lib/firebase/config', () => ({ auth: { currentUser: null }, db: {} }));
vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ user: { uid: 'user-1' } }) }));
vi.mock('@/lib/services/userPreferencesService', () => ({
  getUserPreferences: vi.fn(async () => preferences.value),
  setUserPreferences: vi.fn(async () => undefined),
}));
vi.mock('@/lib/constants/colorTheme', async (importOriginal) => {
  const original = await importOriginal<typeof import('@/lib/constants/colorTheme')>();
  return {
    ...original,
    COLOR_THEME_META: { ...original.COLOR_THEME_META, cyberpunk: { ...original.COLOR_THEME_META.cyberpunk, costume: { piece: null, emptyArt: false, waitArt: false } } },
  };
});

import { ColorThemeProvider, createCostumeStore, loadCostume, useColorTheme, useCostumeParts } from '@/contexts/ColorThemeContext';
import { CostumeScope, useThemeCostume } from '@/contexts/CostumeScopeContext';
import { ThemeEmblemLead } from '@/components/ui/theme-costume';
import { PageHeader, PageHeaderSkeleton } from '@/components/layout/PageHeader';

function CostumeProbe() {
  const costume = useThemeCostume();
  return <span data-testid="costume">{costume ? 'costume' : 'none'}</span>;
}

/** Two buttons that choose a theme, the way Aspetto's swatches do. */
function ThemeButtons() {
  const { setColorTheme } = useColorTheme();
  return (
    <>
      <button type="button" onClick={() => setColorTheme('cyberpunk')}>cyberpunk</button>
      <button type="button" onClick={() => setColorTheme('default')}>default</button>
    </>
  );
}

beforeEach(() => {
  localStorage.clear();
  document.documentElement.removeAttribute('data-theme');
  document.documentElement.removeAttribute('data-costume');
  preferences.value = {};
});

describe('useThemeCostume and the emblem', () => {
  it('should answer null outside the scope and the costume inside it', () => {
    localStorage.setItem('color-theme', 'cyberpunk');
    render(
      <ColorThemeProvider>
        <CostumeProbe />
        <CostumeScope>
          <CostumeProbe />
        </CostumeScope>
      </ColorThemeProvider>,
    );
    expect(screen.getAllByTestId('costume').map((node) => node.textContent)).toEqual(['none', 'costume']);
  });

  it('should render the scope as a display: contents box', () => {
    const { container } = render(<CostumeScope><p>x</p></CostumeScope>);
    const scope = container.querySelector('[data-costume-scope]');
    expect(scope?.className).toBe('contents');
  });

  it('should return only its child out of scope, and the emblem’s empty box beside it in scope', () => {
    localStorage.setItem('color-theme', 'cyberpunk');
    const { container } = render(
      <ColorThemeProvider>
        <div data-testid="out">
          <ThemeEmblemLead size={18}><h1>Fuori</h1></ThemeEmblemLead>
        </div>
        <CostumeScope>
          <div data-testid="in">
            <ThemeEmblemLead size={18}><h1>Dentro</h1></ThemeEmblemLead>
          </div>
        </CostumeScope>
      </ColorThemeProvider>,
    );
    const out = screen.getByTestId('out');
    expect(out.children).toHaveLength(1);
    expect(out.firstElementChild?.tagName).toBe('H1');
    const box = screen.getByTestId('in').querySelector<HTMLElement>('span[aria-hidden="true"]');
    expect([box?.style.width, box?.style.height]).toEqual(['18px', '18px']);
    expect(box?.nextElementSibling?.tagName).toBe('H1');
    expect(container.querySelectorAll('svg')).toHaveLength(0);
  });
});

describe('createCostumeStore', () => {
  const PARTS = { name: 'parts' };

  it('should fetch a theme’s parts once, and tell its listeners once', async () => {
    const loader = vi.fn(async () => ({ default: PARTS }));
    const store = createCostumeStore({ egeo: loader });
    const listener = vi.fn();
    store.subscribe(listener);
    expect(store.get('egeo')).toBeNull();

    await Promise.all([store.load('egeo'), store.load('egeo')]);
    await store.load('egeo');

    expect(loader).toHaveBeenCalledTimes(1);
    expect(listener).toHaveBeenCalledTimes(1);
    expect(store.get('egeo')).toBe(PARTS);
  });

  it('should forget a failed fetch, so the next call tries again', async () => {
    const loader = vi.fn<() => Promise<{ default: typeof PARTS }>>().mockRejectedValueOnce(new Error('offline')).mockResolvedValue({ default: PARTS });
    const store = createCostumeStore({ egeo: loader });

    await expect(store.load('egeo')).resolves.toBeUndefined();
    expect(store.get('egeo')).toBeNull();
    await store.load('egeo');

    expect(loader).toHaveBeenCalledTimes(2);
    expect(store.get('egeo')).toBe(PARTS);
  });

  it('should stop telling a listener that left, and answer nothing for a theme with no loader', async () => {
    const store = createCostumeStore({ egeo: async () => ({ default: PARTS }) });
    const listener = vi.fn();
    store.subscribe(listener)();
    await store.load('egeo');
    await store.load('cyberpunk');
    expect(listener).not.toHaveBeenCalled();
    expect(store.get('cyberpunk')).toBeNull();
    expect(store.themes).toEqual(['egeo']);
  });
});

describe('useCostumeParts', () => {
  function PartsProbe() {
    return <span data-testid="parts">{useCostumeParts() ? 'parts' : 'none'}</span>;
  }
  const seen = () => screen.getAllByTestId('parts').map((node) => node.textContent);

  it('should answer the parts in scope alone, and never a former costume’s after a change of theme', async () => {
    await loadCostume('egeo');
    localStorage.setItem('color-theme', 'egeo');
    render(
      <ColorThemeProvider>
        <PartsProbe />
        <CostumeScope>
          <PartsProbe />
        </CostumeScope>
        <ThemeButtons />
      </ColorThemeProvider>,
    );
    await act(async () => {});
    expect(seen()).toEqual(['none', 'parts']);

    // The stubbed costume has nothing to fetch: what stays «not loaded yet» for good.
    fireEvent.click(screen.getByRole('button', { name: 'cyberpunk' }));
    expect(document.documentElement.hasAttribute('data-costume')).toBe(true);
    expect(seen()).toEqual(['none', 'none']);
    await act(async () => {});
  });
});

describe('the costume attribute on <html>', () => {
  // The two empty `act` let each `import()` of the preferences' service settle before the next: Vitest hands
  // the REAL module to the second of two concurrent imports of a mocked one from the same file.
  it('should be set for a costume theme and removed for a palette theme', async () => {
    render(
      <ColorThemeProvider>
        <ThemeButtons />
      </ColorThemeProvider>,
    );
    await act(async () => {});
    fireEvent.click(screen.getByRole('button', { name: 'cyberpunk' }));
    expect(document.documentElement.hasAttribute('data-costume')).toBe(true);
    await act(async () => {});
    fireEvent.click(screen.getByRole('button', { name: 'default' }));
    expect(document.documentElement.hasAttribute('data-costume')).toBe(false);
  });

  it('should leave the stored theme alone when the account syncs a name the registry does not know', async () => {
    preferences.value = { colorTheme: 'sepia' };
    const { getUserPreferences } = await import('@/lib/services/userPreferencesService');
    render(<ColorThemeProvider><span /></ColorThemeProvider>);
    await waitFor(() => expect(getUserPreferences).toHaveBeenCalled());
    await act(async () => {});
    expect(document.documentElement.hasAttribute('data-theme')).toBe(false);
    expect(localStorage.getItem('color-theme')).toBeNull();
  });
});

describe('the header band', () => {
  it('should close PageHeader and its skeleton, hidden from the reader', () => {
    for (const ui of [<PageHeader key="header" title="Storico" label="Storico" />, <PageHeaderSkeleton key="skeleton" />]) {
      const { container, unmount } = render(ui);
      const wrapper = container.firstElementChild!;
      expect(wrapper.querySelectorAll('.costume-header-band')).toHaveLength(1);
      expect(wrapper.lastElementChild?.matches('.costume-header-band[aria-hidden="true"]')).toBe(true);
      unmount();
    }
  });
});
