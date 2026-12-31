/**
 * Installing the app (Impostazioni › Aspetto): which of the five states a device is in, and the
 * script in <head> that catches the browser's offer before any bundle runs.
 */
import { runInNewContext } from 'node:vm';
import { describe, expect, it, vi } from 'vitest';
import {
  INSTALL_PROMPT_CAPTURE_SCRIPT,
  INSTALL_PROMPT_EVENT,
  INSTALL_PROMPT_GLOBAL,
  INSTALLED_HERE_GLOBAL,
  isIosDevice,
  resolveInstallState,
} from '@/lib/utils/installPrompt';

const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15';
const IPAD = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Version/18.0 Safari/605.1.15';
const FIREFOX_ANDROID = 'Mozilla/5.0 (Android 15; Mobile; rv:140.0) Gecko/140.0 Firefox/140.0';

const base = { standalone: false, installedHere: false, canPrompt: false, ios: false };

describe('resolveInstallState', () => {
  it('should say installed when the window runs standalone, whatever else is true', () => {
    expect(resolveInstallState({ standalone: true, installedHere: true, canPrompt: true, ios: true })).toBe('installed');
  });

  it('should say installed here over a parked offer and over an iPhone', () => {
    expect(resolveInstallState({ ...base, installedHere: true, canPrompt: true, ios: true })).toBe('installedHere');
  });

  it('should offer the button where the browser has offered the install, on an iPhone too', () => {
    expect(resolveInstallState({ ...base, canPrompt: true })).toBe('prompt');
    expect(resolveInstallState({ ...base, canPrompt: true, ios: true })).toBe('prompt');
  });

  it('should give the steps to an iPhone and to an iPad that calls itself a Mac', () => {
    expect(resolveInstallState({ ...base, ios: isIosDevice(IPHONE, 5) })).toBe('ios');
    expect(resolveInstallState({ ...base, ios: isIosDevice(IPAD, 5) })).toBe('ios');
  });

  it('should name the browser menu on a desktop Mac and on Firefox for Android', () => {
    expect(resolveInstallState({ ...base, ios: isIosDevice(IPAD, 0) })).toBe('manual');
    expect(resolveInstallState({ ...base, ios: isIosDevice(FIREFOX_ANDROID, 5) })).toBe('manual');
  });
});

/** The script run against a window that only knows how to listen and dispatch. */
function runCaptureScript() {
  const listeners: Record<string, ((event: unknown) => void)[]> = {};
  const fakeWindow: Record<string, unknown> & { dispatched: string[] } = {
    dispatched: [],
    addEventListener: (name: string, listener: (event: unknown) => void) => {
      (listeners[name] ??= []).push(listener);
    },
    dispatchEvent: (event: { type: string }) => {
      fakeWindow.dispatched.push(event.type);
    },
  };
  class FakeEvent {
    constructor(public type: string) {}
  }
  runInNewContext(INSTALL_PROMPT_CAPTURE_SCRIPT, { window: fakeWindow, Event: FakeEvent });
  const fire = (name: string, event: unknown) => listeners[name]?.forEach((listener) => listener(event));
  return { fakeWindow, fire };
}

describe('INSTALL_PROMPT_CAPTURE_SCRIPT', () => {
  it('should hold the browser banner, park the offer and say it changed', () => {
    const { fakeWindow, fire } = runCaptureScript();
    const offer = { preventDefault: vi.fn() };

    fire('beforeinstallprompt', offer);

    expect(offer.preventDefault).toHaveBeenCalledOnce();
    expect(fakeWindow[INSTALL_PROMPT_GLOBAL]).toBe(offer);
    expect(fakeWindow.dispatched).toEqual([INSTALL_PROMPT_EVENT]);
  });

  it('should drop the offer and remember the install on appinstalled', () => {
    const { fakeWindow, fire } = runCaptureScript();
    fire('beforeinstallprompt', { preventDefault: vi.fn() });

    fire('appinstalled', {});

    expect(fakeWindow[INSTALL_PROMPT_GLOBAL]).toBeNull();
    expect(fakeWindow[INSTALLED_HERE_GLOBAL]).toBe(true);
    expect(fakeWindow.dispatched).toEqual([INSTALL_PROMPT_EVENT, INSTALL_PROMPT_EVENT]);
  });
});
