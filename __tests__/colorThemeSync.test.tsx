/**
 * The theme synced from the account (contexts/ColorThemeContext.tsx): the read starts when Auth resolves and
 * lands later, since 2026-12 after the Firestore chunk too, so a reader can pick a theme in between.
 *
 * Mutations that turn it red: the `pickedDuringSync` guard removed from the sync (first case); the uid's
 * (third case); the demo's (last case, seen red on 2026-12-31).
 */
import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const account = vi.hoisted(() => ({
  read: Promise.withResolvers<Record<string, unknown>>(),
  write: vi.fn(async () => undefined),
  uid: 'user-1',
}));

vi.mock('@/lib/firebase/config', () => ({ auth: { currentUser: null }, db: {} }));
vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ user: { uid: account.uid } }) }));
vi.mock('@/lib/services/userPreferencesService', () => ({
  getUserPreferences: () => account.read.promise,
  setUserPreferences: account.write,
}));

import { ColorThemeProvider, useColorTheme } from '@/contexts/ColorThemeContext';
import { COLOR_THEME_STORAGE_KEY } from '@/lib/constants/colorTheme';

function PickEgeo() {
  const { colorTheme, setColorTheme } = useColorTheme();
  return <button type="button" onClick={() => setColorTheme('egeo')}>{colorTheme}</button>;
}

beforeEach(() => {
  localStorage.clear();
  document.documentElement.removeAttribute('data-theme');
  account.read = Promise.withResolvers();
  account.write.mockClear();
  account.uid = 'user-1';
});

afterEach(() => vi.unstubAllEnvs());

describe('the theme synced from the account', () => {
  it('should keep the theme picked while the account’s was still on its way', async () => {
    render(<ColorThemeProvider><PickEgeo /></ColorThemeProvider>);
    await act(async () => {});
    fireEvent.click(screen.getByRole('button'));
    await act(async () => account.read.resolve({ colorTheme: 'cyberpunk' }));

    expect(screen.getByRole('button').textContent).toBe('egeo');
    expect(document.documentElement.getAttribute('data-theme')).toBe('egeo');
    expect(account.write).toHaveBeenCalledExactlyOnceWith('user-1', { colorTheme: 'egeo' });
  });

  it('should wear the account’s theme when nothing was picked meanwhile', async () => {
    render(<ColorThemeProvider><PickEgeo /></ColorThemeProvider>);
    await act(async () => account.read.resolve({ colorTheme: 'cyberpunk' }));

    expect(screen.getByRole('button').textContent).toBe('cyberpunk');
    expect(account.write).not.toHaveBeenCalled();
  });

  it('should drop the answer of a user who is no longer the one signed in', async () => {
    const tree = () => <ColorThemeProvider><PickEgeo /></ColorThemeProvider>;
    const { rerender } = render(tree());
    await act(async () => {});
    const firstRead = account.read;
    account.read = Promise.withResolvers();
    account.uid = 'user-2';
    rerender(tree());
    await act(async () => firstRead.resolve({ colorTheme: 'cyberpunk' }));

    expect(screen.getByRole('button').textContent).toBe('default');
  });

  it('should keep the visitor’s theme over the demo account’s after a reload', async () => {
    vi.stubEnv('NEXT_PUBLIC_DEMO_USER_ID', 'demo');
    account.uid = 'demo';
    localStorage.setItem(COLOR_THEME_STORAGE_KEY, 'egeo');
    render(<ColorThemeProvider><PickEgeo /></ColorThemeProvider>);
    await act(async () => account.read.resolve({ colorTheme: 'default' }));

    expect(screen.getByRole('button').textContent).toBe('egeo');
    expect(account.write).not.toHaveBeenCalled();
  });
});
