'use client';

import { createContext, useContext, useEffect, useRef, useSyncExternalStore, ReactNode } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { isDemoUid } from '@/lib/utils/demoAccount';
import {
  COLOR_THEME_ATTRIBUTE,
  COLOR_THEME_META,
  COLOR_THEME_STORAGE_KEY,
  COSTUME_ATTRIBUTE,
  DEFAULT_COLOR_THEME,
  isColorTheme,
  type ColorTheme,
  type ThemeCostume,
} from '@/lib/constants/colorTheme';
import type { CostumeParts } from '@/lib/constants/themeCostume';

export type { ColorTheme };

/**
 * The synced theme lives in Firestore, and this file is on the root layout's static graph, which never
 * loads its SDK (__tests__/firestoreOffTheRoot.test.ts): the service is loaded when it is needed.
 */
const loadUserPreferences = () => import('@/lib/services/userPreferencesService');

// The key and the attribute live in `lib/constants/colorTheme.ts` (no 'use client'), because the
// root layout's pre-hydration script reads the same two strings from a Server Component.
const STORAGE_KEY = COLOR_THEME_STORAGE_KEY;

interface ColorThemeContextType {
  colorTheme: ColorTheme;
  setColorTheme: (theme: ColorTheme) => void;
}

const ColorThemeContext = createContext<ColorThemeContextType>({
  colorTheme: 'default',
  setColorTheme: () => {},
});

function applyThemeAttribute(theme: ColorTheme) {
  const root = document.documentElement;
  if (theme === DEFAULT_COLOR_THEME) {
    root.removeAttribute(COLOR_THEME_ATTRIBUTE);
  } else {
    root.setAttribute(COLOR_THEME_ATTRIBUTE, theme);
  }
  // The costume's gate, the same the <head> script sets (DESIGN.md → The Costume Rule).
  if (COLOR_THEME_META[theme].costume) {
    root.setAttribute(COSTUME_ATTRIBUTE, '');
  } else {
    root.removeAttribute(COSTUME_ATTRIBUTE);
  }
}

// ─── A costume's React parts, on demand ──────────────────────────────────────
//
// One module per costume (components/costumes/<id>.tsx), fetched only by who wears it. The loaders and the
// store live HERE for the reason `CostumeScopeContext` does: a module of their own in the shared graph cuts a
// new shared chunk on every route.

/** A store of lazily fetched parts over a set of loaders: each fetched once; a failed fetch is forgotten, so
 *  the next call tries again. A factory, so a test builds one on loaders of its own. */
export function createCostumeStore<T>(loaders: Partial<Record<ColorTheme, () => Promise<{ default: T }>>>) {
  const loaded = new Map<ColorTheme, T>();
  const pending = new Map<ColorTheme, Promise<void>>();
  const listeners = new Set<() => void>();
  return {
    themes: Object.keys(loaders) as ColorTheme[],
    get: (theme: ColorTheme): T | null => loaded.get(theme) ?? null,
    subscribe(listener: () => void): () => void {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    load(theme: ColorTheme): Promise<void> {
      const loader = loaders[theme];
      if (!loader || loaded.has(theme)) return Promise.resolve();
      let fetching = pending.get(theme);
      if (!fetching) {
        fetching = loader().then(
          (module) => {
            loaded.set(theme, module.default);
            listeners.forEach((listener) => listener());
          },
          () => {
            pending.delete(theme);
          },
        );
        pending.set(theme, fetching);
      }
      return fetching;
    },
  };
}

const COSTUME_LOADERS: Partial<Record<ColorTheme, () => Promise<{ default: CostumeParts }>>> = {
  egeo: () => import('@/components/costumes/egeo'),
  orbita: () => import('@/components/costumes/orbita'),
};

const costumeStore = createCostumeStore(COSTUME_LOADERS);

/** Fetches a costume's parts once: the CSS dress does not depend on it, and an ornament that is missing is not
 *  an error to show. */
export const loadCostume = (theme: ColorTheme): Promise<void> => costumeStore.load(theme);

/** The themes that have parts to fetch — the registry's costume themes, held equal by a test. */
export const COSTUME_LOADER_THEMES = costumeStore.themes;

// ─── The theme as an external store ──────────────────────────────────────────
//
// localStorage is the source of truth on the client and does not exist on the server, so the
// theme is read through `useSyncExternalStore`: the server snapshot is 'default', the client
// snapshot the stored value, and the hydration split is declared in the signature instead of
// being restored by an effect that sets state (react-hooks/set-state-in-effect).

const listeners = new Set<() => void>();

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function readStoredTheme(): ColorTheme {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    // The same acceptance as the pre-hydration script: a stale or hand-edited value is the default.
    return isColorTheme(stored) ? stored : DEFAULT_COLOR_THEME;
  } catch {
    return DEFAULT_COLOR_THEME;
  }
}

function readServerTheme(): ColorTheme {
  return DEFAULT_COLOR_THEME;
}

/** Persists the theme and applies it to the document at once — before React re-renders. */
function writeStoredTheme(theme: ColorTheme) {
  localStorage.setItem(STORAGE_KEY, theme);
  applyThemeAttribute(theme);
  void loadCostume(theme);
  listeners.forEach((listener) => listener());
}

export function ColorThemeProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const uid = user?.uid;
  const colorTheme = useSyncExternalStore(subscribe, readStoredTheme, readServerTheme);
  // Tracks the uid whose prefs have already been loaded — avoids re-fetching on rerender
  const syncedUid = useRef<string | null>(null);
  // Raised by a pick: a sync still on its way must not put the account's older theme back over it — nor
  // may one that belongs to the user before. The window is the chunk's download plus the read, seconds on
  // a slow phone line.
  const pickedDuringSync = useRef(false);

  // Keep the document attribute in step with the store — this is what restores the stored
  // theme on the first client render, when no write has happened yet.
  useEffect(() => {
    applyThemeAttribute(colorTheme);
    void loadCostume(colorTheme);
  }, [colorTheme]);

  // Sync from Firestore when user authenticates (once per uid)
  useEffect(() => {
    if (!uid || syncedUid.current === uid) return;
    syncedUid.current = uid;
    pickedDuringSync.current = false;
    // The demo's account theme is not read: a visitor's pick is saved in this browser alone, and it would undo it at every reload.
    if (isDemoUid(uid)) return;

    void loadUserPreferences()
      .then(({ getUserPreferences }) => getUserPreferences(uid))
      .then((prefs) => {
        // Writing the same value again is a no-op in every sink (storage, attribute, snapshot). A synced
        // name the registry does not know (chosen on a newer client, a theme rolled back) leaves the
        // stored theme alone — the acceptance `readStoredTheme` already has; without the guard
        // `COLOR_THEME_META[theme]` is undefined and the sync throws.
        const isStale = pickedDuringSync.current || syncedUid.current !== uid;
        if (!isStale && isColorTheme(prefs.colorTheme)) writeStoredTheme(prefs.colorTheme);
      })
      .catch((error) => console.warn('[ColorTheme] The synced theme could not be read:', error));
  }, [uid]);

  function setColorTheme(theme: ColorTheme) {
    pickedDuringSync.current = true;
    writeStoredTheme(theme);
    // The demo's choice stays in this browser: its account is written by nobody (the rules refuse it),
    // and one visitor's theme must not become the next visitor's.
    if (user && !isDemoUid(user.uid)) {
      void loadUserPreferences()
        .then(({ setUserPreferences }) => setUserPreferences(user.uid, { colorTheme: theme }))
        .catch((error) => console.warn('[ColorTheme] The theme could not be saved to the account:', error));
    }
  }

  return (
    <ColorThemeContext.Provider value={{ colorTheme, setColorTheme }}>
      {children}
    </ColorThemeContext.Provider>
  );
}

export function useColorTheme() {
  return useContext(ColorThemeContext);
}

/**
 * Where a costume may be worn: `true` inside `CostumeScope` (contexts/CostumeScopeContext.tsx, the dashboard shell)
 * and inside a `ResponsiveModal` opened there. The context lives HERE, in the module every page already loads, so
 * `PageHeader` and `ResponsiveModal` read it without a module of their own in the shared graph: through
 * `CostumeScopeContext.tsx` Turbopack split a new shared chunk, +0,8 KB gz on every route (2026-11-21, perf:budget).
 */
export const CostumeScopeContext = createContext(false);

export const useCostumeScope = (): boolean => useContext(CostumeScopeContext);

/** What a portalled surface spreads on its content: the costume follows it out of the scope's DOM. */
export const COSTUME_SCOPE_PROPS = Object.freeze({ 'data-costume-scope': '' } as const);
const NO_SCOPE_PROPS = Object.freeze({});

/** The scope attribute inside the dashboard, nothing elsewhere (React context crosses the portal). */
export function useCostumeScopeProps(): Readonly<{ 'data-costume-scope'?: '' }> {
  return useCostumeScope() ? COSTUME_SCOPE_PROPS : NO_SCOPE_PROPS;
}

/** The active theme's costume where one may be worn, else `null`. */
export function useThemeCostume(): ThemeCostume | null {
  const inScope = useCostumeScope();
  const { colorTheme } = useColorTheme();
  return inScope ? COLOR_THEME_META[colorTheme].costume : null;
}

/** The active costume's parts where one may be worn; `null` out of scope, in a palette theme and while they load. */
export function useCostumeParts(): CostumeParts | null {
  const inScope = useCostumeScope();
  const { colorTheme } = useColorTheme();
  const parts = useSyncExternalStore(
    costumeStore.subscribe,
    () => costumeStore.get(colorTheme),
    () => null,
  );
  return inScope ? parts : null;
}
