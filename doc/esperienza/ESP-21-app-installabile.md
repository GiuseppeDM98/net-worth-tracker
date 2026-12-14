# ESP-21 — Installable app: a web manifest, its icons, the name under the icon

> Series `doc/esperienza/` (index: [README.md](README.md)). Depends on: nothing. No shared contract. Written on
> 2026-12-05; every `file:line` is cited @ a17ae44d (the function's name is the anchor). Owner's point 3 and
> their words of the same day on a phone («in alto c'è l'URL con una descrizione: non si può togliere?»);
> decisions 39, 40, 41, 42, 43, 73, 74. ESP-38 adds the entry in Impostazioni that offers the install.

## 1. The problem today (evidence on the code)

- **There is no web manifest.** `app/` holds `layout.tsx`, `page.tsx`, `icon.svg`, `apple-icon.png`,
  `favicon.ico` and the routes; `public/` holds `sw.js` and `favicon/`. `app/layout.tsx › metadata` (74–85)
  declares `title`, `description` and `icons` (the SVG and the 180 px apple icon) and nothing else. A browser
  that installs the site takes the tab's title — «Net Worth Tracker - Gestisci il tuo Patrimonio» — and has no
  192/512 px icon to draw.
- **PRODUCT.md says so**: «Responsive web only. There is no PWA and no native shell: `public/sw.js` is an
  explicit no-op stub, and there is no manifest.» (line 9), and «App icons only: `app/apple-icon.png` and
  `public/favicon/`» (line 85).
- **The colour of the browser's chrome already exists.** `app/layout.tsx › viewport` (91–96) ships
  `DEFAULT_THEME_COLORS` (`lib/utils/themeColor.ts`, 29: `#ffffff` / `#0a0a0a`) as a light/dark pair, and
  `components/providers/ThemeColorSync.tsx` rewrites the metas from the resolved `--background`
  (doc/guide/temi.md, 427). A manifest adds only the static colour of the splash and of the title bar before the
  page loads.
- **The icon is a vector with a transparent ground.** `app/icon.svg` (viewBox 512): the pot, the stem, five
  leaves and the coin span x 138–374 and y 138–480 — the pot's corners (160, 480) and (352, 480) sit 244 px
  from the centre, outside the 205 px safe circle of a maskable icon.
- **Dead and stale**: `public/favicon/favicon-48x48.png` is referenced by nothing (`grep -rn "favicon-48\|favicon/"
  app components lib` is empty); the header of `app/layout.tsx` (20–24) still lists «Safari mask icon with brand
  color (#10B981 emerald-500)»; `ThemeColorSync.tsx` (11) says «the twelve colour themes» and
  `lib/utils/themeColor.ts` (13) «the eleven other colour themes».
- **`public/sw.js` is one comment line** and nothing registers it; `knip.json` (3) ignores it.
- **What holds the shell today**: `e2e/shell.boot.spec.ts` with the helpers of `e2e/shellBoot.ts`
  (`expectCleanHydration`, 61–76; the theme-colour probe, 130–170); `__tests__/themeColor.test.ts`;
  `__tests__/productName.test.ts › NEW_NAME_SITES` (15–25), the list of the places that print the product's name.
- **Next emits the tags by itself**: a file `app/manifest.ts` is served as `/manifest.webmanifest` and linked from
  every page (`node_modules/next/dist/lib/metadata/is-metadata-route.js`, 116–117); `metadata.appleWebApp` becomes
  `mobile-web-app-capable`, `apple-mobile-web-app-title` and `apple-mobile-web-app-status-bar-style`
  (`node_modules/next/dist/lib/metadata/metadata-elements.js`, 447–478). There is no middleware in the repo.

## 2. Goal and acceptance criteria

The site installs with its own icon on a phone's launcher and in a desktop Dock — «Net Worth» under the icon,
«Net Worth Tracker» as its full name — opens on `/dashboard` in a window of its own, without the browser's bar,
and nothing else about the app changes: no service worker, no offline cache, no change to sign-in.

1. `/manifest.webmanifest` answers 200 with `name` «Net Worth Tracker», `short_name` «Net Worth», `id` `/`,
   `start_url` `/dashboard`, `scope` `/`, `display` `standalone`, `lang` `it`, `theme_color` and `background_color` equal to
   `DEFAULT_THEME_COLORS.light`, and three icons. Proof: U1, X1.
2. Each icon the manifest names exists under `public/`, is a PNG and has the size the manifest declares. Proof: U2.
3. Every page links the manifest and carries `application-name`, `mobile-web-app-capable`,
   `apple-mobile-web-app-title` «Net Worth» and `apple-mobile-web-app-status-bar-style` `default`. Proof: X1.
4. No service worker is registered. Proof: X2.
5. The maskable icon keeps the whole glyph inside the safe circle (radius 40% of the side) on an opaque ground.
   Proof: § 7 B.
6. `npm run perf:budget` is green with no raised ceiling: no JavaScript is added to the shell. Proof: § 7 A.
7. `public/favicon/` is gone and the three stale comments say what the code does. Proof: § 7 A (`npx knip`,
   `grep`).
8. PRODUCT.md no longer says there is no manifest, in the same commit. Proof: § 9.

## 3. Decisions

**The owner's** (index § 3): 39 (`name` «Net Worth Tracker») · 73 (the name under the icon, `short_name` and the
iPhone's title: «Net Worth») · 74 (`display` `standalone`: no browser bar, the phone's status bar stays) · 40 (`theme_color` and
`background_color` the light `#ffffff`, from `DEFAULT_THEME_COLORS`) · 41 (`public/sw.js` stays an unregistered
stub; no offline cache) · 42 (`start_url` `/dashboard`, `scope` `/`) · 43 (Google sign-in already works in the
installed app on Safari for Mac and Chrome on a Pixel: authentication is not touched).

**Adopted, reversible** (declared in the index § 4):
- (a) `id: '/'`: the installed app keeps its identity if `start_url` ever changes.
- (b) Three PNGs under `public/icons/`: `icon-192.png` and `icon-512.png` (purpose `any`, transparent ground, the
  SVG as it is) and `icon-maskable-512.png` (purpose `maskable`, the glyph re-centred and scaled to 0,88 on
  `DEFAULT_THEME_COLORS.light`).
- (c) The PNGs are produced by a tracked script, `npm run icons:build`, with Playwright's Chromium — a declared
  dev dependency; `sharp` is only a transitive one — and committed: the build never runs it.
- (d) No `viewportFit`: the safe-area insets stay 0, as today.
- (e) `appleWebApp: { capable: true, title: 'Net Worth', statusBarStyle: 'default' }` (the status bar keeps the
  system's style: its text is readable on every theme) and `applicationName` «Net Worth Tracker».
- (f) `public/favicon/` deleted; the three stale comments corrected.
- (g) The return URL after login, `AssistantLockedState`'s `router.back()` and the `target="_blank"` links are
  unchanged: declared blind spots (§ 9).
- (h) `DEFAULT_THEME_COLORS` is the one source of the manifest's colours, and DESIGN.md's DOM-side hex inventory
  gains `lib/utils/themeColor.ts`, which it omits today.
- (i) The guided check's devices are the owner's: Safari on a Mac and Chrome on a Pixel.

**Overturned**: decision 39 asked «Net Worth Tracker» as `short_name` too; decision 73, taken later the same day
on the owner's phone, makes it «Net Worth» (a launcher cuts a label past about twelve characters). `standalone`
was adopted here and is now the owner's (decision 74).

## 4. Solution

### 4.1 `app/manifest.ts` (new)

```ts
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
```

### 4.2 `app/layout.tsx`

`metadata` gains, after `description`:

```ts
  applicationName: 'Net Worth Tracker',
  appleWebApp: { capable: true, title: 'Net Worth', statusBarStyle: 'default' },
```

The header's «Favicon Configuration» block (20–24) becomes:

```
 * Icons:
 * - favicon.ico (16x16, 32x32) and icon.svg for browser tabs and bookmarks
 * - apple-icon.png (180x180) for the iOS home screen
 * - the installed app's icons (192, 512, maskable 512) are named by app/manifest.ts and live in public/icons/
```

### 4.3 `scripts/buildAppIcons.mts` (new) and `npm run icons:build`

`package.json › scripts` gains `"icons:build": "tsx scripts/buildAppIcons.mts"`.

```ts
/**
 * icons:build — rasterises app/icon.svg into the three PNGs app/manifest.ts names.
 *
 * Run by hand when the icon changes; the PNGs are committed and no build runs this. Chromium draws the SVG in
 * light mode (the file carries a dark variant behind prefers-color-scheme), at device scale 1.
 *
 *   npm run icons:build
 *
 * `any` icons keep the SVG's transparent ground. The maskable icon needs an opaque ground and the whole glyph
 * inside a circle of radius 40% of the side: the glyph's box in the 512 viewBox is x 138–374, y 138–480 (centre
 * 256, 309; farthest point 196 px from it), so it is moved to the centre and scaled to 0,88 (173 px < 205 px).
 */
import { mkdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { chromium, type Page } from '@playwright/test';
import { DEFAULT_THEME_COLORS } from '../lib/utils/themeColor';

const ROOT = path.resolve(import.meta.dirname, '..');
const OUT = path.join(ROOT, 'public', 'icons');
const MASKABLE_TRANSFORM = 'translate(256 256) scale(0.88) translate(-256 -309)';

const source = readFileSync(path.join(ROOT, 'app', 'icon.svg'), 'utf8');
const maskable = source
  .replace('</style>', `</style><rect width="512" height="512" fill="${DEFAULT_THEME_COLORS.light}"/><g transform="${MASKABLE_TRANSFORM}">`)
  .replace('</svg>', '</g></svg>');

async function render(page: Page, svg: string, size: number, file: string, transparent: boolean): Promise<void> {
  await page.setViewportSize({ width: size, height: size });
  const sized = svg.replace('<svg ', `<svg width="${size}" height="${size}" style="display:block" `);
  await page.setContent(`<!doctype html><html><body style="margin:0;background:transparent">${sized}</body></html>`);
  await page.screenshot({ path: path.join(OUT, file), omitBackground: transparent, clip: { x: 0, y: 0, width: size, height: size } });
  console.log(`icons:build · ${file}`);
}

mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch();
const context = await browser.newContext({ colorScheme: 'light', deviceScaleFactor: 1 });
const page = await context.newPage();
await render(page, source, 192, 'icon-192.png', true);
await render(page, source, 512, 'icon-512.png', true);
await render(page, maskable, 512, 'icon-maskable-512.png', false);
await browser.close();
```

The session runs it once and commits the three files of `public/icons/`.

### 4.4 Deleted and corrected

- `public/favicon/` (its one file, `favicon-48x48.png`) is deleted with `git rm`.
- `components/providers/ThemeColorSync.tsx` (11): «whichever of the twelve colour themes is» → «whichever colour
  theme is». `lib/utils/themeColor.ts` (13): «and the eleven other colour themes included» → «and every other
  colour theme included». The header of `lib/utils/themeColor.ts` gains one sentence: «`app/manifest.ts` ships the
  light default too, as the installed app's splash and title-bar colour.»
- `public/sw.js`, `knip.json` and the line of AGENTS.md about them are untouched (decision 41).

### 4.5 `e2e/shellBoot.ts` and `e2e/shell.boot.spec.ts`

A helper in `e2e/shellBoot.ts`:

```ts
/**
 * (g) The site is installable and nothing more: the page links the manifest, the manifest and its
 * icons answer, the head carries the app's name for the launchers — and no service worker is registered.
 */
export async function expectInstallable(page: Page): Promise<void> {
  await page.goto('/dashboard', { waitUntil: 'load' });
  await expect(pageHeading(page)).toBeVisible();

  const href = await page.locator('link[rel="manifest"]').getAttribute('href');
  expect(href).toBe('/manifest.webmanifest');
  const manifest = await page.request.get('/manifest.webmanifest');
  expect(manifest.status()).toBe(200);
  const body = (await manifest.json()) as { name: string; short_name: string; start_url: string; display: string; icons: { src: string }[] };
  expect(body).toMatchObject({ name: 'Net Worth Tracker', short_name: 'Net Worth', start_url: '/dashboard', display: 'standalone' });
  for (const icon of body.icons) {
    const response = await page.request.get(icon.src);
    expect(response.status(), icon.src).toBe(200);
    expect(response.headers()['content-type'], icon.src).toContain('image/png');
  }

  await expect(page.locator('meta[name="application-name"]')).toHaveAttribute('content', 'Net Worth Tracker');
  await expect(page.locator('meta[name="mobile-web-app-capable"]')).toHaveAttribute('content', 'yes');
  await expect(page.locator('meta[name="apple-mobile-web-app-title"]')).toHaveAttribute('content', 'Net Worth');
  await expect(page.locator('meta[name="apple-mobile-web-app-status-bar-style"]')).toHaveAttribute('content', 'default');

  const registrations = await page.evaluate(async () => (await navigator.serviceWorker.getRegistrations()).length);
  expect(registrations).toBe(0);
}
```

The letter of the helper's comment follows the file's own sequence (the helpers are lettered; this one takes the
next free letter). `e2e/shell.boot.spec.ts` gains one test, «il sito è installabile: manifest, icone e nome, nessun
service worker», that calls it; the mobile spec is untouched (the manifest does not depend on the width).

## 5. Constraints and traps

- **The browser's chrome follows the page** (doc/guide/temi.md, 427): the metas `theme-color` win over the
  manifest while a page runs. Here it means: the manifest's `theme_color` is never changed to «fix» a theme —
  `ThemeColorSync` already does it; `expectBrowserChromeFollowsTheme` stays green untouched.
- **The Zero-Chroma Rule** (DESIGN.md, the Don'ts: no brand colour on the default theme's chrome): the manifest's
  colours are the default background, never a hue.
- **The DOM-side hex inventory** (DESIGN.md): `app/manifest.ts` holds NO literal hex — it imports
  `DEFAULT_THEME_COLORS`; the script too.
- **No JavaScript in the shell**: nothing registers `sw.js` — a registration would be a second cache that
  sign-out does not clear (doc/guide/cache-persistita.md). The entry that offers the install, with its
  `beforeinstallprompt` handler, is ESP-38's: nothing of it here.
- **Chrome's own install bar, until ESP-38** (decision 134): between this deploy and ESP-38, Chrome on Android
  may show its install bar by itself — nothing calls `preventDefault` on `beforeinstallprompt` yet. It is a
  temporary exception to decision 75 the owner accepted, declared in `doc/guide/shell.md` § Per-page blind spots
  as lasting until ESP-38; this spec adds no handler to silence it.
- **`short_name` stays within twelve characters**: past that an Android launcher cuts the label (decision 73).
- **`app/manifest.ts` exports its default only**: a metadata route file is not a module other code imports; the
  test imports the default.
- **No dependency upgrade** (WORKFLOW.md rule 8): Playwright's Chromium is the one already installed for the E2E.
- **`__tests__/productName.test.ts`** scans `app/` for the old name: the manifest prints the new one.
- **No owner data**: the icons are the product's; nothing in this spec reads an account.

## 6. Tests per level (each with the mutation that proves it)

| # | File | Asserts | Mutation that must turn it red |
| --- | --- | --- | --- |
| U1 | appManifest (new) | `manifest()` returns `name` «Net Worth Tracker», `short_name` «Net Worth» (≤ 12 characters), `id` `/`, `start_url` `/dashboard`, `scope` `/`, `display` `standalone`, `lang` `it`, both colours equal to `DEFAULT_THEME_COLORS.light`, exactly three icons with purposes `any`, `any`, `maskable` | `start_url: '/'` |
| U2 | appManifest | for each icon: the file `public${src}` exists, begins with the PNG signature, and its IHDR width and height (bytes 16–23) equal the declared `sizes` | declare `512x512` on the 192 file |
| U3 | productName | `NEW_NAME_SITES` gains `['app/manifest.ts', "name: 'Net Worth Tracker'"]`, `['app/manifest.ts', "short_name: 'Net Worth'"]`, `['app/layout.tsx', "applicationName: 'Net Worth Tracker'"]` and `['app/layout.tsx', "title: 'Net Worth'"]` | a `short_name` «NWT» |
| X1 | `e2e/shell.boot.spec.ts` | the new test: the manifest link, the manifest's answer, the three icons' answers, the four metas | remove `appleWebApp` from `metadata` |
| X2 | same test | `navigator.serviceWorker.getRegistrations()` is empty | register `/sw.js` in an effect |

## 7. Guided verification (WORKFLOW.md § 2)

A. Invariance: `npx tsc --noEmit`, `npm run lint`, the whole Vitest suite under the three zones, `npx knip`,
`npx playwright test e2e/shell.boot`, `npm run build` (the route `/manifest.webmanifest` is listed), then
`npm run perf:budget` on that build (no raised ceiling), `grep -rn "favicon/" app components lib public` empty. B. The icons, with a
throwaway Playwright script (deleted in G) that draws `icon-maskable-512.png` under a circular mask of radius 40%
and under a rounded square, and `icon-512.png` on a white and on a dark ground, into scratch screenshots —
expected: the whole plant and pot inside the circle, nothing clipped; the `any` icon readable on both grounds.
C. On the production build (`npm run perf:build` + `perf:serve`, :3200) in Chrome's DevTools › Application ›
Manifest: no error, no warning, «Installability» without issues; the three icons previewed. D. Under the UI:
`curl -s localhost:3200/manifest.webmanifest` prints the JSON of § 4.1; `curl -sI` on each icon answers 200 with
`image/png`. E. What the installed window launches, without installing: with the emulators up, the seed run and
`npm run dev:emulator`, a throwaway Playwright script opens `/dashboard` signed out and lands on `/login`, signs in
with the seed's user and lands on `/dashboard` (the `start_url`). The install itself and the standalone window
are the owner's, in F. F. The owner, on the Vercel preview of the branch (the manifest does not depend
on the account): the install button in Chrome's address bar on the desktop, «Aggiungi al Dock» from Safari on the
Mac and «Installa app» from Chrome on the Pixel — the icon, the name under it («Net Worth»), the window without
the address bar (a title bar, where the system draws one, reads the document's title, «Net Worth Tracker -
Gestisci il tuo Patrimonio», which this spec does not change), the launcher's maskable crop; then the same in
production after the PR to `main`, with his account and Google sign-in. If the preview's protection refuses the
icons and the installed app shows a generic one, the install is still judged there and the icons in production.
An iPhone is not among F's devices: its steps are ESP-38's. G. The scratch screenshots and the scripts of B and
E are removed.

## 8. Putting it into service

No rule, no index, no migration, no environment variable. With the commit in `develop`, the owner opens the PR
`develop` → `main`. An app installed BEFORE this deploy keeps the name and the icon the browser gave it then: it
is removed and installed again to take the new ones.

## 9. Documentation

- PRODUCT.md — line 9: «Responsive web, installable: a web manifest (`app/manifest.ts`) lets a browser install it
  as an app with its own window and icon. There is no service worker and no offline mode: `public/sw.js` is an
  explicit no-op stub nothing registers; there is no native shell.» — the rest of the line unchanged; line 85:
  «App icons: `app/icon.svg`, `app/apple-icon.png`, `app/favicon.ico` and the installed app's PNGs in
  `public/icons/` (built by `npm run icons:build`). `public/` otherwise contains just the `sw.js` stub.»
- `doc/guide/shell.md` — new § L'app installata: the manifest and its fields, why the colours are static, the
  icons and the script, what is NOT there (service worker, offline), and § Per-page blind spots:
  a signed-out launch opens the shell and then `/login`; after login the app always goes to `/dashboard`, whatever
  page was asked; `AssistantLockedState` goes `router.back()`, which in a window just opened has nowhere to go; a
  `target="_blank"` link leaves the window for the system browser; an app installed before a change of name or
  icon keeps the old ones; until ESP-38, Chrome on Android may show its own install bar by itself (decision 134:
  a temporary exception to «no banner that appears by itself»). § Files gains `app/manifest.ts`,
  `scripts/buildAppIcons.mts` (`npm run icons:build`), `public/icons/` and `__tests__/appManifest.test.ts`; the
  header's «When to open this guide» names the manifest and the icons.
- AGENTS.md § Commands — `npm run icons:build` (run once, the PNGs are committed).
- `doc/guide/temi.md` — beside line 427: the manifest's two colours are the default light background and do not
  follow the theme; the metas do.
- DESIGN.md → The DOM-side hex inventory, amended BY HAND (never regenerated): one entry more —
  «`lib/utils/themeColor.ts` — `DEFAULT_THEME_COLORS`, the default theme's two backgrounds as `#rrggbb`: what the
  HTML's `theme-color` metas and the web manifest ship before any script runs, held equal to the tokens by
  `__tests__/themeColor.test.ts`.» The same entry goes, verbatim, into the inventory's body in
  `.impeccable/design.json` › `narrative` (the sidecar's narrative is a verbatim mirror of DESIGN.md), checked
  with a `node -e` that DESIGN.md's text includes the sidecar's entry.
- README.md — «Installabile» among the features, in the user's words (how to add it to the Dock or the home
  screen); SETUP.md — nothing.
- CLAUDE.md — «Latest» REPLACED whole; the Shell line names the manifest; its length in characters, counted with
  `node`, goes in the session's summary (index § 8, rule 10).
  `Draft Release Temp.md` — the installable app.
- `doc/esperienza/README.md` § 6 — the row of 21 to `implemented`.

## 10. Declared out of scope

- A service worker, an offline cache → not planned (decision 41).
- The entry that offers the install from inside the app → ESP-38 (decision 75).
- `signInWithRedirect` or any change to authentication → not planned (decision 43).
- Carrying the requested page through login; a fixed destination for `AssistantLockedState`; rewording the
  `_blank` links → not planned: declared blind spots in `doc/guide/shell.md` (adopted (g)), reversible on the
  owner's word after his device check.
- Safe-area insets (`viewportFit: 'cover'`) → not planned (adopted (d)).
- Screenshots in the manifest (`screenshots`) → not planned; the README's screenshots are the last spec of the
  series.

## 11. The prompt that implements it

```
Ciao, in questa sessione vorrei implementare la spec doc/esperienza/ESP-21-app-installabile.md

Contesto, prima di toccare qualsiasi file (le regole del repo cambiano il modo di lavorare):
- Leggi WORKFLOW.md (regole di sessione e di collaudo; l'ultima sezione dice come si
  applicano in questo repo)
- Leggi AGENTS.md (pattern, convenzioni, gotcha)
- CLAUDE.md (l'indice: che cos'è e dove sta ogni cosa, lo stato corrente) è già nel
  contesto: usalo per trovare la guida giusta
- Leggi la spec per intero e l'indice della serie doc/esperienza/README.md (decisioni, contratti
  condivisi, regole della serie)
- Leggi doc/guide/shell.md, doc/guide/temi.md (da «`<html>` carries the background»),
  doc/guide/velocita.md (il budget) e doc/guide/e2e-playwright.md PRIMA di scrivere codice in quei domini
- Tocca la UI (le icone e il colore del chrome): leggi DESIGN.md (The DOM-side hex inventory, i Don't sul
  colore di marca) e PRODUCT.md
- Leggi COMMENTS.md e DEVELOPMENT_GUIDELINES.md: il codice che scrivi li segue

Prima di tutto: lancia `node ~/.claude/processi-collaudo.mjs` (conta gli script di collaudo e i servizi
che questo repo usa — emulatori Firebase, server Next — ancora accesi; la seconda riga dell'output
dice quali servizi ha cercato). Se trova qualcosa non è di
questa sessione, che è appena iniziata: quelli «di un'altra sessione aperta» non si toccano; quelli
«di nessuna sessione nota» me li nomini (cosa, da quanto) e li chiudi con `--chiudi --anche-ignote`
solo dopo il mio sì. Dimmelo in una riga: «processi: nessuno» oppure l'elenco.

Se il repo ha un lockfile: lancia l'audit del gestore di pacchetti e confrontalo con
doc/guide/dipendenze.md (regola 8 di WORKFLOW.md). Rispondimi in una riga: invariate dal
<data>, oppure gli avvisi nuovi; quelli nuovi li registriamo nella guida con una decisione,
non si aggiorna nulla in questa sessione. Se la guida manca, creala.

Prima della prima modifica: controlla il branch attivo (git branch --show-current) e crea
il branch di sessione da lì. Mai modificare un file sul branch di integrazione.

Crea SESSION_NOTES.md per tracciare il lavoro (non tracciato: a fine sessione si riversa
nei documenti e si cancella).

Ogni dubbio o scelta che spetta a me me la chiedi SUBITO con AskUserQuestion, una scelta
per domanda, a gruppi di quattro: mai un «da decidere» lasciato nel codice, nei documenti o
nel riassunto. Se serve un comando che solo io posso lanciare (produzione, un login
interattivo), dammelo una riga alla volta con l'esito atteso.

Implementa la spec così com'è scritta, nell'ordine: lo script e le tre icone (§ 4.3: lo lanci una
volta e committi i PNG), app/manifest.ts (§ 4.1; U1, U2), i metadati del layout (§ 4.2; U3), le
cancellazioni e i commenti (§ 4.4), il test della shell (§ 4.5; X1, X2), i documenti del § 9 —
PRODUCT.md nello stesso commit, la voce di DESIGN.md aggiunta A MANO — e la riga 21 di
doc/esperienza/README.md § 6 a `implemented`. OGNI test del § 6 va visto rosso con la sua mutazione
prima di tenerlo; l'intera suite gira sotto TZ=Europe/Rome, nel fuso della macchina e sotto TZ=UTC.

Nessun modello si chiama in questa sessione.

Fermati e chiedimi se: perf:budget alza un tetto; DevTools › Application › Manifest segnala un
errore o un avviso (me lo mostri con il testo); l'icona maskable taglia il vaso o le foglie nel
cerchio (me la mostri: la scala 0,88 è una scelta adottata); la console della shell stampa un avviso
nuovo dopo i metadati.

Collaudo: § 7 (A–E e G; F la faccio io su Chrome del computer, sul Mac e sul Pixel quando mi dici «pronto», prima
sull'anteprima poi in produzione). Un branch, un commit, solo dopo il mio OK con il riassunto del
diff. SESSION_NOTES.md non si committa. Dopo il commit in develop e la mia prova sull'anteprima, ricordami la PR develop → main (regola
dell'indice § 8).

Oltre ad automatizzare le fasi B–E del collaudo, automatizza anche la F, il giro guidato di
WORKFLOW.md § 3, sul mirror: all'inizio della sessione, prima di toccare il codice, cattura sulla
base di partenza le schermate di ciò che cambierà; a lavoro finito ricatturale identiche, con le
fixture ancora vive. Poi dammi l'esito del collaudo in un artifact che spieghi il collaudo fase per
fase e, per ogni schermata, mostri il prima e il dopo come una coppia: al clic si aprono insieme a
schermo intero, alla stessa scala, con un cursore da trascinare per confrontarle e la barra
spaziatrice per alternarle sullo stesso punto.
```

Model: **Sonnet 5.5**, effort **medium** — an S spec in one area (the shell), no shared contract, every criterion
closed by a test or a named check. Estimated size: S (three new source files, three PNGs, seven files touched, one
folder deleted, 5 tests).
