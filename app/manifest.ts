import type { MetadataRoute } from 'next';
import { DEFAULT_THEME_COLORS } from '@/lib/utils/themeColor';

/**
 * The web manifest: what a browser needs to install the site as an app — the name under the icon, the
 * icons, where it opens. Next serves it as /manifest.webmanifest and links it from every page.
 *
 * The two colours are static: they paint the splash and the title bar BEFORE the page loads, so they are the
 * default theme's light background; once the page runs, `ThemeColorSync` owns the chrome's colour
 * (doc/guide/temi.md). There is no service worker: `public/sw.js` is a stub nothing registers.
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
    theme_color: DEFAULT_THEME_COLORS.light,
    icons: [
      { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: '/icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  };
}
