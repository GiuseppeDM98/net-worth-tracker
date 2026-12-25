import type { MetadataRoute } from 'next';
import { DEFAULT_THEME_COLORS } from '@/lib/utils/themeColor';

/**
 * The web manifest: what a browser needs to install the site as an app — the name under the icon, the
 * icons, where it opens. Next serves it as /manifest.webmanifest and links it from every page.
 *
 * `background_color` is static: it paints the splash BEFORE the page loads, so it is the default theme's light
 * background; once the page runs, `ThemeColorSync` owns the chrome's colour (doc/guide/temi.md), except Android's
 * navigation bar. NO `theme_color`, on purpose (owner, 2026-12-25): recent Chrome on Android is reported to paint
 * that bar with it, one white bar under a dark app, and without it to leave the bar to the system. No service worker: `public/sw.js` is a stub nothing registers.
 */
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: '/',
    name: 'Net Worth Tracker',
    short_name: 'Net Worth',
    description: 'Traccia e monitora il tuo portafoglio di investimenti',
    lang: 'it',
    start_url: '/dashboard',
    scope: '/',
    display: 'standalone',
    background_color: DEFAULT_THEME_COLORS.light,
    icons: [
      { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: '/icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  };
}
