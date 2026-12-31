/**
 * Impostazioni › Aspetto's colour swatches (2026-11-21): one per theme of the registry, and each
 * preview row is the theme's own block applied to a `div` (`[data-theme]`, `.dark[data-theme]`)
 * painted with `bg-background` / `bg-primary` / `bg-accent` — so a preview cannot drift from
 * `app/globals.css`, the way the hand-copied oklch literals had (three dark grounds, two «accents»
 * that were `--secondary`). Seen red with a `style={{ background }}` put back on one row.
 * The count reads the registry (2026-12-31): seen red with the last theme left out of the map.
 * And the tile «App», which installs the app on this device.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Tabs } from '@/components/ui/tabs';
import { COLOR_THEME_META, COLOR_THEMES } from '@/lib/constants/colorTheme';
import { INSTALL_PROMPT_CAPTURE_SCRIPT, INSTALL_PROMPT_EVENT, INSTALL_PROMPT_GLOBAL, INSTALLED_HERE_GLOBAL } from '@/lib/utils/installPrompt';

vi.mock('@/lib/firebase/config', () => ({ auth: { currentUser: null }, db: {} }));
vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ user: null }) }));
vi.mock('@/lib/services/userPreferencesService', () => ({
  getUserPreferences: vi.fn(async () => ({})),
  setUserPreferences: vi.fn(async () => undefined),
}));
vi.mock('next-themes', () => ({ useTheme: () => ({ theme: 'light', setTheme: vi.fn() }) }));

import { AspettoTab } from '@/components/settings/tabs/AspettoTab';

function renderTab() {
  return render(
    <Tabs value="aspetto">
      <AspettoTab />
    </Tabs>,
  );
}

describe('AspettoTab — the colour swatches', () => {
  it('should offer one button per theme, named by its position', () => {
    renderTab();
    COLOR_THEMES.forEach((theme, index) => {
      const name = `Colore ${index + 1} di ${COLOR_THEMES.length}: ${COLOR_THEME_META[theme].name}`;
      expect(screen.getByRole('button', { name })).toBeTruthy();
    });
  });

  it('should offer every theme of the registry and no other, the last one described in its own words', () => {
    renderTab();
    expect(screen.getAllByRole('button', { name: /^Colore \d+ di \d+: / })).toHaveLength(COLOR_THEMES.length);
    const { name, description } = COLOR_THEME_META[COLOR_THEMES.at(-1)!];
    const last = screen.getByRole('button', { name: `Colore ${COLOR_THEMES.length} di ${COLOR_THEMES.length}: ${name}` });
    expect(last.textContent).toContain(description);
  });

  it('should preview each theme with its own blocks, light row then dark row, and no inline colour', () => {
    renderTab();
    COLOR_THEMES.forEach((theme, index) => {
      const button = screen.getByRole('button', { name: new RegExp(`^Colore ${index + 1} di `) });
      const rows = button.querySelectorAll(`[data-theme="${theme}"]`);
      expect(rows, theme).toHaveLength(2);
      expect(rows[0].classList.contains('dark'), `${theme} light row`).toBe(false);
      expect(rows[1].classList.contains('dark'), `${theme} dark row`).toBe(true);
      expect(button.querySelectorAll('[style]'), `${theme}: an inline style`).toHaveLength(0);
    });
  });

  it('should carry no colour literal in its source', () => {
    const source = readFileSync(resolve(__dirname, '../components/settings/tabs/AspettoTab.tsx'), 'utf8');
    expect(source).not.toContain('oklch(');
  });
});

describe('AspettoTab — the «App» tile', () => {
  const PROMISE = "Se il browser lo permette, puoi installare l'app: si apre in una finestra sua, senza la barra del browser.";
  const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15';
  const MENU_LINE = 'Dal menu del browser scegli «Installa app», «Aggiungi al Dock» o «Aggiungi a schermata Home».';
  const installWindow = window as unknown as Record<string, unknown>;

  afterEach(() => {
    delete installWindow[INSTALL_PROMPT_GLOBAL];
    delete installWindow[INSTALLED_HERE_GLOBAL];
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  /** What the script in <head> does when the browser offers the install. */
  function parkOffer(prompt = vi.fn(async () => undefined), outcome = 'dismissed') {
    installWindow[INSTALL_PROMPT_GLOBAL] = { prompt, userChoice: Promise.resolve({ outcome }) };
    return prompt;
  }

  const installButton = () => screen.queryByRole('button', { name: "Installa l'app" });
  /** The whole tile: eyebrow, aside, reading and what the state shows under it. */
  const tile = () => screen.getByRole('heading', { name: 'App' }).closest('section') as HTMLElement;

  it('should name the browser menu while no offer was made', () => {
    renderTab();
    expect(tile().textContent).toContain(PROMISE);
    expect(tile().textContent).toContain(MENU_LINE);
    expect(installButton()).toBeNull();
  });

  it('should open the dialog once, at the press, and take the button away', async () => {
    const prompt = parkOffer();
    renderTab();
    const button = installButton() as HTMLElement;
    expect(prompt).not.toHaveBeenCalled();

    await act(async () => {
      fireEvent.click(button);
      fireEvent.click(button);
    });

    expect(prompt).toHaveBeenCalledTimes(1);
    expect(installButton()).toBeNull();
    // Refused: the browser's menu is what is left, and the focus stays on the tile.
    expect(tile().textContent).toContain(MENU_LINE);
    expect(document.activeElement?.contains(tile())).toBe(true);
    expect(document.activeElement).not.toBe(document.body);
  });

  it('should say it is installed as soon as the offer is accepted', async () => {
    parkOffer(undefined, 'accepted');
    renderTab();

    await act(async () => {
      fireEvent.click(installButton() as HTMLElement);
    });

    expect(tile().textContent).toContain("L'app è installata su questo dispositivo");
  });

  it('should swallow a dialog the browser refuses', async () => {
    const prompt = parkOffer(vi.fn(async () => Promise.reject(new Error('refused'))));
    renderTab();

    await act(async () => {
      fireEvent.click(installButton() as HTMLElement);
    });

    expect(prompt).toHaveBeenCalledTimes(1);
    expect(installButton()).toBeNull();
  });

  it('should turn the browser line into the button when the offer arrives late', () => {
    renderTab();
    act(() => {
      parkOffer();
      window.dispatchEvent(new Event(INSTALL_PROMPT_EVENT));
    });
    expect(installButton()).toBeTruthy();
    expect(tile().textContent).not.toContain('Dal menu del browser');
  });

  it('should say where to open it after appinstalled, with nothing under the sentence', () => {
    renderTab();
    act(() => {
      // The script in <head>, then the browser's own event.
      new Function(INSTALL_PROMPT_CAPTURE_SCRIPT)();
      window.dispatchEvent(new Event('appinstalled'));
    });
    expect(tile().textContent).toBe(
      "Appquesto dispositivoL'app è installata su questo dispositivo: aprila dalla schermata Home, dal Dock o dal menu Start.",
    );
  });

  it('should give an iPhone the three steps and no button', () => {
    vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue(IPHONE);
    renderTab();
    expect(Array.from(tile().querySelectorAll('ol > li'), (step) => step.textContent)).toEqual([
      'Apri questa pagina in Safari.',
      'Tocca Condividi.',
      'Scegli «Aggiungi alla schermata Home».',
    ]);
    expect(installButton()).toBeNull();
  });

  it('should say the app is in use when Safari opened it from the Home screen', () => {
    vi.stubGlobal('navigator', { userAgent: IPHONE, maxTouchPoints: 5, standalone: true });
    renderTab();
    expect(tile().textContent).toContain("Stai usando l'app installata");
  });

  it('should follow the window into standalone while the tile is mounted', () => {
    const listeners: (() => void)[] = [];
    let standalone = false;
    vi.stubGlobal('matchMedia', (query: string) => ({
      get matches() {
        return standalone && query === '(display-mode: standalone)';
      },
      media: query,
      addEventListener: (_: string, listener: () => void) => listeners.push(listener),
      removeEventListener: () => {},
    }));
    renderTab();

    act(() => {
      standalone = true;
      listeners.forEach((listener) => listener());
    });

    expect(tile().textContent).toContain("Stai usando l'app installata");
  });

  it('should announce what the press led to, from the cell that takes the focus', async () => {
    parkOffer(undefined, 'accepted');
    renderTab();

    await act(async () => {
      fireEvent.click(installButton() as HTMLElement);
    });

    expect(document.activeElement?.getAttribute('aria-live')).toBe('polite');
  });

  it('should say the app is in use in a standalone window, with nothing under the sentence', () => {
    vi.stubGlobal('matchMedia', (query: string) => ({
      matches: query === '(display-mode: standalone)',
      media: query,
      addEventListener: () => {},
      removeEventListener: () => {},
    }));
    renderTab();
    expect(tile().textContent).toBe("Appquesto dispositivoStai usando l'app installata su questo dispositivo.");
  });
});
