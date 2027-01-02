import type { NextConfig } from "next";

const securityHeaders = [
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
  { key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains' },
  {
    // Report-Only on purpose: observe violations in the browser console
    // before enforcing. Promote to Content-Security-Policy in a follow-up.
    key: 'Content-Security-Policy-Report-Only',
    value: [
      "default-src 'self'",
      // Next.js inline runtime + styled JSX need unsafe-inline until nonces are wired
      "script-src 'self' 'unsafe-inline' https://apis.google.com",
      "style-src 'self' 'unsafe-inline'",
      "img-src 'self' data: https:",
      "font-src 'self' data:",
      // Firebase Auth + Firestore + Identity Toolkit + FCM
      "connect-src 'self' https://*.googleapis.com https://*.firebaseapp.com https://*.firebaseio.com wss://*.firebaseio.com",
      "frame-src 'self' https://*.firebaseapp.com",
      "frame-ancestors 'none'",
      "base-uri 'self'",
      "form-action 'self'",
    ].join('; '),
  },
];

const nextConfig: NextConfig = {
  // Standalone mode copies only the files needed to run in production,
  // skipping the full node_modules — cuts Docker image size significantly.
  output: "standalone",
  // Next refuses to start a second `next dev` for the same project directory, whatever the port,
  // because the lock lives inside the build dir. The Playwright suite (`npm run dev:e2e`) sets this
  // to `.next-e2e` so it can run against the emulators while a normal dev server is still up.
  // Unset everywhere else → the default `.next`.
  ...(process.env.NEXT_DIST_DIR ? { distDir: process.env.NEXT_DIST_DIR } : {}),
  allowedDevOrigins: ['192.168.1.114'],
  // The React Compiler memoizes every component and hook (babel-plugin-react-compiler, applied by
  // Next only to files with JSX or hooks). On since 2026-10-05; the before/after census is in
  // doc/guide/velocita-census.md. Rollback is this line. A component it cannot compile is skipped whole
  // and in silence, and `npm run lint` does not see most of the causes:
  // __tests__/reactCompilerCoverage.test.ts is the map (AGENTS.md § React Compiler and the hooks rules).
  reactCompiler: true,
  experimental: {
    // Without a network a page prefetched in the last five minutes opens at once, the Panoramica on the browser's copy; the click on
    // any other waits for the network instead of leaving the app for the browser's error page. Rollback is this line; what it
    // costs: doc/guide/panoramica.md § Per-page blind spots.
    useOffline: true,
    // Every build starts cold: on 2027-01-02 Vercel restored the build cache of the day before, and production served the new
    // JavaScript with the old stylesheet (doc/guide/server.md § Server Layer and API Authorization).
    turbopackFileSystemCacheForBuild: false,
  },
  async headers() {
    return [{ source: '/:path*', headers: securityHeaders }];
  },
};

export default nextConfig;
