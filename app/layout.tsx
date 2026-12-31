/**
 * Root Layout for Net Worth Tracker
 *
 * Wraps all pages with essential providers and global configuration.
 *
 * Provider Nesting Order (CRITICAL):
 * - AuthProvider (outermost) - Must wrap QueryClientProvider because React Query
 *   hooks may need user.uid for query keys. Auth state must be initialized before
 *   any API calls that depend on authentication.
 * - QueryClientProvider - Enables React Query data fetching and caching
 * - Toaster - UI notification system (placed inside providers to access context)
 *
 * Font Loading Strategy:
 * - Geist Sans and Geist Mono loaded via next/font/google (optimized); Marcellus and Chakra Petch (the Egeo and
 *   Orbita costumes' headings) registered with `preload: false`, fetched only when a heading paints with them
 * - CSS variables (--font-geist-sans, --font-geist-mono) for Tailwind integration
 * - Applied to <html>: Tailwind resolves --font-sans there (the preflight's `html` rule); on
 *   <body> the sans fell back to system-ui until 2026-11-21
 *
 * Icons:
 * - favicon.ico (16x16, 32x32, 48x48) and icon.svg for browser tabs and bookmarks
 * - apple-icon.png (180x180) for the iOS home screen
 * - the installed app's icons (192, 512, maskable 512) are named by app/manifest.ts and live in public/icons/
 */
import type { Metadata, Viewport } from "next";
import { Chakra_Petch, Geist, Geist_Mono, Marcellus } from "next/font/google";
import "./globals.css";
import { AuthProvider } from "@/contexts/AuthContext";
import { ActiveAccountProvider } from "@/contexts/ActiveAccountContext";
import { QueryClientProvider } from "@/lib/providers/QueryClientProvider";
import { Toaster } from "@/components/ui/sonner";
import { MotionProvider } from "@/components/providers/MotionProvider";
import { ThemeProvider } from "@/components/providers/ThemeProvider";
import { ColorThemeProvider } from "@/contexts/ColorThemeContext";
import { COLOR_THEME_INIT_SCRIPT } from "@/lib/constants/colorTheme";
import { INSTALL_PROMPT_CAPTURE_SCRIPT } from "@/lib/utils/installPrompt";
import { ThemeColorSync } from "@/components/providers/ThemeColorSync";
import { DEFAULT_THEME_COLORS } from "@/lib/utils/themeColor";

// Load Geist fonts with CSS variables for Tailwind integration
const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

// Geist Mono IS preloaded: the Mono Mandate (DESIGN.md §3) puts it on every number of every page,
// starting with the 44/54px page hero, so it belongs on the critical path.
//
// It used to carry `preload: false`, justified by "Geist Mono is only used on FIRE and Hall of Fame"
// — a premise the Mono Mandate has since made false, which left the font to be discovered only after
// the CSS was parsed: measured on Previdenza, `document.fonts.check('54px "Geist Mono"')` was still
// false on the first frame that painted the hero. No layout shift results (next/font's
// metric-adjusted fallback holds the width), but every number in the app is drawn in the system
// monospace and then redrawn — losing, for that window, precisely the precision signal the mono font
// is there to give.
//
// The cost this reinstates is the original objection: a "preloaded but not used" console warning on
// the pages that render no number at all, i.e. /login and /register (the landing page does use it).
// A warning on two auth pages against late numbers everywhere else.
const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

// The Egeo costume's heading face (OFL, Astigmatic): only `--costume-heading-font` names it, so the file is fetched
// only when a heading paints with it — never for the other themes, never outside the dashboard (doc/guide/temi.md
// § Il costume).
const marcellus = Marcellus({ weight: '400', subsets: ['latin'], variable: '--font-marcellus', preload: false });

// The Orbita costume's console face (OFL, Cadson Demak): named only by `--costume-heading-font`, so its files are
// fetched only when a heading paints with them (doc/guide/temi.md § Il costume).
const chakraPetch = Chakra_Petch({ weight: ['500', '600'], subsets: ['latin'], variable: '--font-chakra-petch',
  preload: false });

export const metadata: Metadata = {
  title: "Net Worth Tracker - Gestisci il tuo Patrimonio",
  description: "Traccia e monitora il tuo portafoglio di investimenti",
  applicationName: 'Net Worth Tracker',
  appleWebApp: { capable: true, title: 'Net Worth', statusBarStyle: 'default' },
  icons: {
    icon: [
      { url: '/icon.svg', type: 'image/svg+xml' },
    ],
    apple: [
      { url: '/apple-icon.png', sizes: '180x180', type: 'image/png' },
    ],
  },
};

// The colour the browser paints around the page before any script runs: the default theme's two
// backgrounds, keyed on the system mode. `ThemeColorSync` below rewrites both metas from the
// RESOLVED `--background` once the stored theme and mode are known (lib/utils/themeColor.ts).
export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: DEFAULT_THEME_COLORS.light },
    { media: "(prefers-color-scheme: dark)", color: DEFAULT_THEME_COLORS.dark },
  ],
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="it" suppressHydrationWarning className={`${geistSans.variable} ${geistMono.variable} ${marcellus.variable} ${chakraPetch.variable}`}>
      <head>
        {/* The stored colour theme onto <html> BEFORE the first paint, the way next-themes puts
            `.dark` there: the dashboard shell is in the prerendered HTML (since 2026-09-28), so without this
            a reader on a non-default theme would see the default palette until hydration. In
            <head>, not in <body>: a script in the body runs after the parser may already have had
            a rendering opportunity. `suppressHydrationWarning` on <html> covers the attribute the
            server did not render. The script and the key: lib/constants/colorTheme.ts. */}
        <script dangerouslySetInnerHTML={{ __html: COLOR_THEME_INIT_SCRIPT }} />
        {/* The browser can offer the install before hydration: a late listener would miss it. */}
        <script dangerouslySetInnerHTML={{ __html: INSTALL_PROMPT_CAPTURE_SCRIPT }} />
      </head>
      <body className="antialiased">
        {/* Provider hierarchy: AuthProvider → QueryClientProvider → Children
            AuthProvider MUST be outermost to ensure auth state is available
            before React Query hooks run (they may need user.uid for keys) */}
        <ThemeProvider>
          <MotionProvider>
            <AuthProvider>
              <ActiveAccountProvider>
                <ColorThemeProvider>
                  <ThemeColorSync />
                  <QueryClientProvider>
                    {children}
                    <Toaster />
                  </QueryClientProvider>
                </ColorThemeProvider>
              </ActiveAccountProvider>
            </AuthProvider>
          </MotionProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
