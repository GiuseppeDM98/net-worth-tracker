/**
 * Installing the app from Impostazioni › Aspetto: the state a device is in, and the script that
 * catches the browser's install offer. The app never invites by itself; the tile is the one way the app
 * offers to install (doc/guide/shell.md § L'app installata).
 */

/** Where the inline script parks the browser's install offer, and the event it fires when that changes. */
export const INSTALL_PROMPT_GLOBAL = '__nwtInstallPrompt';
/** Set on `appinstalled` by the inline script, and by the tile on an accepted offer: installed from this document. */
export const INSTALLED_HERE_GLOBAL = '__nwtInstalled';
export const INSTALL_PROMPT_EVENT = 'nwt:installprompt';

/**
 * In <head>: catch the browser's offer before any bundle runs and keep its own banner from showing
 * (`preventDefault`); the tile calls the parked event's `prompt()` on a press.
 */
export const INSTALL_PROMPT_CAPTURE_SCRIPT = `window.addEventListener('beforeinstallprompt',function(e){e.preventDefault();window.${INSTALL_PROMPT_GLOBAL}=e;window.dispatchEvent(new Event('${INSTALL_PROMPT_EVENT}'));});window.addEventListener('appinstalled',function(){window.${INSTALL_PROMPT_GLOBAL}=null;window.${INSTALLED_HERE_GLOBAL}=true;window.dispatchEvent(new Event('${INSTALL_PROMPT_EVENT}'));});`;

export type InstallState = 'installed' | 'installedHere' | 'prompt' | 'ios' | 'manual';

/** An iPad calls itself a Mac: the touch points tell them apart. */
export function isIosDevice(userAgent: string, maxTouchPoints: number): boolean {
  return /iPad|iPhone|iPod/.test(userAgent) || (/Macintosh/.test(userAgent) && maxTouchPoints > 1);
}

/**
 * `installedHere` is the browser tab an install was just made from: its window is not standalone,
 * and without the state the tile would tell a user who has just installed to install from the menu.
 */
export function resolveInstallState(input: {
  standalone: boolean;
  installedHere: boolean;
  canPrompt: boolean;
  ios: boolean;
}): InstallState {
  if (input.standalone) return 'installed';
  if (input.installedHere) return 'installedHere';
  if (input.canPrompt) return 'prompt';
  return input.ios ? 'ios' : 'manual';
}
