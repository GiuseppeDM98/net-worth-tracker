'use client';

import { useSyncExternalStore } from 'react';
import {
  INSTALL_PROMPT_EVENT,
  INSTALL_PROMPT_GLOBAL,
  INSTALLED_HERE_GLOBAL,
  isIosDevice,
  resolveInstallState,
  type InstallState,
} from '@/lib/utils/installPrompt';

interface ParkedInstallPrompt {
  prompt: () => Promise<unknown>;
  userChoice: Promise<{ outcome: string }>;
}
type InstallWindow = Window & {
  [INSTALL_PROMPT_GLOBAL]?: ParkedInstallPrompt | null;
  [INSTALLED_HERE_GLOBAL]?: boolean;
};

// Safari sets `navigator.standalone` for an app opened from the Home screen; everyone else matches
// the query. Both are read.
const STANDALONE_QUERY = '(display-mode: standalone)';

function subscribe(listener: () => void): () => void {
  const media = window.matchMedia(STANDALONE_QUERY);
  window.addEventListener(INSTALL_PROMPT_EVENT, listener);
  media.addEventListener('change', listener);
  return () => {
    window.removeEventListener(INSTALL_PROMPT_EVENT, listener);
    media.removeEventListener('change', listener);
  };
}

function readInstallState(): InstallState {
  const standalone =
    window.matchMedia(STANDALONE_QUERY).matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true;
  return resolveInstallState({
    standalone,
    installedHere: (window as InstallWindow)[INSTALLED_HERE_GLOBAL] === true,
    canPrompt: Boolean((window as InstallWindow)[INSTALL_PROMPT_GLOBAL]),
    ios: isIosDevice(navigator.userAgent, navigator.maxTouchPoints),
  });
}

/**
 * Opens the browser's install dialog. An offer answers ONE `prompt()`, so it is taken off the
 * window before the call: a second press finds nothing, whatever the answer. An accepted offer counts
 * as installed at once: `appinstalled` arrives seconds later, and the tile would meanwhile tell the
 * user to install from the menu.
 */
async function install(): Promise<void> {
  const target = window as InstallWindow;
  const parked = target[INSTALL_PROMPT_GLOBAL];
  if (!parked) return;
  target[INSTALL_PROMPT_GLOBAL] = null;
  window.dispatchEvent(new Event(INSTALL_PROMPT_EVENT));
  try {
    await parked.prompt();
    const { outcome } = await parked.userChoice;
    if (outcome !== 'accepted') return;
    target[INSTALLED_HERE_GLOBAL] = true;
    window.dispatchEvent(new Event(INSTALL_PROMPT_EVENT));
  } catch {
    // The browser refused the dialog: its next offer brings the button back.
  }
}

/** This device's relation to the installed app; `'manual'` on the server and until hydration. */
export function useInstallState(): { state: InstallState; install: () => Promise<void> } {
  const state = useSyncExternalStore(subscribe, readInstallState, () => 'manual' as const);
  return { state, install };
}
