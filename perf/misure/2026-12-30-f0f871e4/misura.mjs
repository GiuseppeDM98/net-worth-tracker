#!/usr/bin/env node
/**
 * The speed photograph of 2026-12-05 (commit a17ae44d) — a throwaway script kept beside its raw
 * results so a spec of the ESP series can quote them as its «before» and its implementation can
 * take the «after» the same way (doc/esperienza/README.md).
 *
 * What it adds to `npm run perf:bench` (scripts/perfBenchmark.mjs), which stays the tool of record:
 *  - NETWORK throttling beside the CPU's (CDP `Network.emulateNetworkConditions`);
 *  - a TRUE first access: the HTTP cache emptied and every IndexedDB store but the Firebase session
 *    deleted before the measured navigation (perf:bench logs in in the same context, so its «cold»
 *    finds the shared chunks in the HTTP cache);
 *  - a second access after a tour of EVERY surface in one context (perf:bench --revisit restores
 *    the record of one route only);
 *  - the marks `verdict` (the page's verdict on screen) and `hydrated` (React attached to the h1);
 *  - the weight of the routes Next renders on request (no prerendered HTML: perf:budget skips them)
 *    and, per chunk, which library sits inside (a signature search, as perf:budget does for recharts).
 *
 * Steps (from the repo root, Git Bash; the emulators and `npm run perf:serve` on :3200 are up):
 *   node perf/misure/2026-12-05-a17ae44d/misura.mjs --step=seed      add the invented volume
 *   node perf/misure/2026-12-05-a17ae44d/misura.mjs --step=weights   bytes on disk, no browser
 *   node perf/misure/2026-12-05-a17ae44d/misura.mjs --step=times     the browser runs
 *   node perf/misure/2026-12-05-a17ae44d/misura.mjs --step=unseed    remove the invented volume
 * Options: --profiles=desktop,4g-lento,4g-buono  --scenarios=primo,secondo  --runs=3
 *          --surfaces=panoramica,cashflow  --out=<folder>  --label=<name>
 *          --summary=stale|fresh  what a first access to Storico or Analisi finds on the server (2026-12-29): `stale` (default)
 *            deletes the page summary before each run, so the request recomputes it; `fresh` asks for it once
 *            before the timed run and waits until it is stored
 *          --scenarios=ritorno --record-age-h=48  a return after that many hours (2026-12-30): the tour of
 *            `secondo`, its persisted record kept as text and put back aged before EACH measured page
 *
 *          --scenarios=navigazione  signed in on Panoramica, its figures settled, five seconds, then a tap on
 *            the bottom pill's Cashflow link: `ready` is the time from the tap to Cashflow's first figure (starts
 *            cold as `primo`; a touch profile only, 4g-lento or 4g-buono)
 *
 * The account is the census fixture (census@example.com, `npm run e2e:seed:census`): invented,
 * the same on every machine. `seed` adds 1 518 invented expense rows over 46 past months so the
 * pages that read the whole collection weigh as on a lived-in account; `unseed` removes them.
 * Never opens the Assistente and never needs `.env.local`: no model can be called.
 */
import { chromium } from 'playwright';
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';
import { execSync } from 'node:child_process';

const HERE = dirname(fileURLToPath(import.meta.url));
const args = Object.fromEntries(
  process.argv.slice(2).map((arg) => {
    const [key, value] = arg.replace(/^--/, '').split('=');
    return [key, value ?? 'true'];
  }),
);
const STEP = args.step ?? 'times';
const RUNS = Number(args.runs ?? 3);
const OUT = args.out ?? HERE;
const LABEL = args.label ?? '';
const SUMMARY = args.summary ?? 'stale';
if (!['stale', 'fresh'].includes(SUMMARY)) throw new Error(`--summary must be stale or fresh, not ${SUMMARY}`);
/** The page summaries the server keeps, by surface: collection and route. */
const PAGE_SUMMARIES = {
  storico: { collection: 'storicoSummaries', route: '/api/history/summary' },
  analisi: { collection: 'analisiSummaries', route: '/api/analisi/summary' },
};
/** Every server-owned document computed from the rows `seed` and `unseed` move. */
const COMPUTED_DOCS = ['dashboardOverviewSummaries', 'performance-cache', ...Object.values(PAGE_SUMMARIES).map((s) => s.collection)];
const BASE = 'http://localhost:3200';
const DIST = args.dist ?? '.next-perf';
const EMAIL = 'census@example.com';
const PASSWORD = 'test1234';
const UID = 'census-user';
/** The active-account cookie is written by the page since 2026-12-30: an earlier build never has it. */
const WAIT_ACTIVE_COOKIE = args['wait-active-cookie'] === 'true';
const RECORD_AGE_H = Number(args['record-age-h'] ?? 48);
const SETTLE_TIMEOUT_MS = 90_000;
const PERSISTED_CACHE = { db: 'nwt-query-cache', store: 'queries', key: 'react-query' };
/** PERSIST_CACHE_THROTTLE_MS (lib/constants/persistCache.ts) is 1000: twice that, and a margin. */
const PERSIST_SETTLE_MS = 2_500;

/** The throttling values, declared: a mid-range phone is Lighthouse's mobile profile. */
const PROFILES = {
  desktop: { viewport: { width: 1440, height: 900 }, mobile: false, cpu: 1, network: null },
  '4g-lento': {
    viewport: { width: 390, height: 844 },
    mobile: true,
    cpu: 4,
    network: { latencyMs: 150, downKbps: 1600, upKbps: 750 },
  },
  '4g-buono': {
    viewport: { width: 390, height: 844 },
    mobile: true,
    cpu: 4,
    network: { latencyMs: 60, downKbps: 9000, upKbps: 1500 },
  },
};

/**
 * `ready` names the marks a run waits for. A page with figures is ready at its first euro figure;
 * a guided path has none on its first screen and is ready when it is `calm` (h1 on screen, React
 * attached, Auth resolved, no skeleton); a public page is ready when React has attached to its
 * form or heading (`hydrated`: it answers a tap).
 */
const SURFACES = [
  { key: 'landing', href: '/', auth: false, ready: ['hydrated'] },
  { key: 'login', href: '/login', auth: false, ready: ['hydrated'] },
  { key: 'register', href: '/register', auth: false, ready: ['hydrated'] },
  { key: 'panoramica', href: '/dashboard', ready: ['h1', 'data'] },
  { key: 'patrimonio', href: '/dashboard/assets', ready: ['h1', 'data'] },
  { key: 'cashflow', href: '/dashboard/cashflow', ready: ['h1', 'data'] },
  { key: 'analisi', href: '/dashboard/analisi', ready: ['h1', 'data'] },
  { key: 'rendimenti', href: '/dashboard/performance', ready: ['h1', 'data'] },
  { key: 'storico', href: '/dashboard/history', ready: ['h1', 'data'] },
  { key: 'hall-of-fame', href: '/dashboard/hall-of-fame', ready: ['h1', 'data'] },
  { key: 'allocazione', href: '/dashboard/allocation', ready: ['h1', 'data'] },
  { key: 'accumulo', href: '/dashboard/allocation?tab=accumulo', ready: ['h1', 'data'] },
  { key: 'fire', href: '/dashboard/fire-simulations', ready: ['h1', 'data'] },
  { key: 'previdenza', href: '/dashboard/pension', ready: ['h1', 'data'] },
  { key: 'impostazioni', href: '/dashboard/settings', ready: ['calm'] },
  { key: 'piano', href: '/dashboard/allocation/piano', ready: ['calm'] },
  { key: 'consulente', href: '/dashboard/allocation/consulente', ready: ['calm'] },
  { key: 'compravendita', href: '/dashboard/assets/compravendita', ready: ['calm'] },
  // Budgeted, never opened in a browser: a probe never opens a surface that can spend.
  { key: 'assistente', href: '/dashboard/assistant', weightsOnly: true },
];

const selected = (list, requested, keyOf) => (requested ? list.filter((item) => requested.split(',').includes(keyOf(item))) : list);
const surfaces = selected(SURFACES, args.surfaces, (s) => s.key);
const profileNames = selected(Object.keys(PROFILES), args.profiles, (name) => name);
const scenarios = selected(['primo', 'secondo', 'ritorno', ...(args.scenarios?.includes('navigazione') ? ['navigazione'] : [])], args.scenarios, (name) => name);

const commit = () => execSync('git rev-parse --short HEAD').toString().trim();
const kb = (bytes) => Math.round((bytes / 1024) * 10) / 10;
const median = (values) => {
  const sorted = values.filter((v) => typeof v === 'number' && !Number.isNaN(v)).sort((a, b) => a - b);
  if (!sorted.length) return null;
  const mid = sorted.length / 2;
  return sorted.length % 2 ? sorted[Math.floor(mid)] : Math.round((sorted[mid - 1] + sorted[mid]) / 2);
};
const write = (name, data) => {
  mkdirSync(OUT, { recursive: true });
  const file = join(OUT, name);
  writeFileSync(file, `${JSON.stringify(data, null, 2)}\n`);
  console.log(`[misura] ${file}`);
};

// ── The invented volume ─────────────────────────────────────────────────────────────────────────

const VOLUME_PREFIX = 'velocita-';
const VOLUME_MONTHS = 46;
const VOLUME_ROWS_PER_MONTH = 33;
/** The census fixture's own categories (scripts/seedCensusE2E.mts): id, name, type. */
const VOLUME_CATEGORIES = [
  ['census-cat-alimentari', 'Alimentari', 'variable'],
  ['census-cat-bollette', 'Bollette Okapi', 'fixed'],
  ['census-cat-auto', 'Auto Narvalo', 'variable'],
  ['census-cat-svago', 'Svago Axolotl', 'variable'],
  ['census-cat-spese', 'Spese del mese', 'variable'],
];

async function adminDb() {
  process.env.FIRESTORE_EMULATOR_HOST ??= '127.0.0.1:8080';
  process.env.GCLOUD_PROJECT ??= 'demo-net-worth';
  if (!/^(127\.0\.0\.1|localhost):/.test(process.env.FIRESTORE_EMULATOR_HOST)) {
    throw new Error(`Refusing to write: FIRESTORE_EMULATOR_HOST is ${process.env.FIRESTORE_EMULATOR_HOST}, not a local emulator.`);
  }
  const { initializeApp, getApps } = await import('firebase-admin/app');
  const { getFirestore, FieldPath } = await import('firebase-admin/firestore');
  if (getApps().length === 0) initializeApp({ projectId: process.env.GCLOUD_PROJECT });
  return { db: getFirestore(), FieldPath };
}

/**
 * 33 rows a month on the months from −47 to −2: the fixture's own last month and current month
 * stay as the seed wrote them (its verdicts on the month do not move). Round amounts, 10–90 €.
 */
async function seedVolume() {
  const { db } = await adminDb();
  const now = new Date();
  const rows = [];
  for (let m = 0; m < VOLUME_MONTHS; m++) {
    const first = new Date(now.getFullYear(), now.getMonth() - 2 - m, 1);
    const key = `${first.getFullYear()}-${String(first.getMonth() + 1).padStart(2, '0')}`;
    for (let i = 0; i < VOLUME_ROWS_PER_MONTH; i++) {
      const [categoryId, categoryName, type] = VOLUME_CATEGORIES[(m + i) % VOLUME_CATEGORIES.length];
      rows.push({
        id: `${VOLUME_PREFIX}${key}-${String(i + 1).padStart(2, '0')}`,
        userId: UID,
        type,
        categoryId,
        categoryName,
        currency: 'EUR',
        // Noon UTC on days 1–27: the same Italian day in every timezone.
        date: new Date(Date.UTC(first.getFullYear(), first.getMonth(), 1 + (i % 27), 11)),
        amount: -(10 + ((m * 7 + i * 3) % 9) * 10),
        createdAt: now,
        updatedAt: now,
      });
    }
  }
  for (let i = 0; i < rows.length; i += 400) {
    const batch = db.batch();
    for (const { id, ...row } of rows.slice(i, i + 400)) batch.set(db.collection('expenses').doc(id), row);
    await batch.commit();
  }
  // The server-owned summaries were computed without these rows: drop them, the first visit rebuilds.
  await Promise.all(COMPUTED_DOCS.map((name) => db.collection(name).doc(UID).delete()));
  console.log(`[misura] ${rows.length} invented expense rows added to ${EMAIL} (${VOLUME_MONTHS} months × ${VOLUME_ROWS_PER_MONTH}).`);
}

async function removeVolume() {
  const { db, FieldPath } = await adminDb();
  const snap = await db
    .collection('expenses')
    .where(FieldPath.documentId(), '>=', VOLUME_PREFIX)
    .where(FieldPath.documentId(), '<', `${VOLUME_PREFIX}`)
    .get();
  const docs = snap.docs.filter((doc) => doc.get('userId') === UID);
  for (let i = 0; i < docs.length; i += 400) {
    const batch = db.batch();
    docs.slice(i, i + 400).forEach((doc) => batch.delete(doc.ref));
    await batch.commit();
  }
  await Promise.all(COMPUTED_DOCS.map((name) => db.collection(name).doc(UID).delete()));
  console.log(`[misura] ${docs.length} invented expense rows removed from ${EMAIL}.`);
}

// ── Weights: what the HTML asks for at once, and what sits inside each chunk ─────────────────────

/** One string per library that survives minification; a chunk that holds it holds (part of) the library. */
const LIBRARY_SIGNATURES = {
  'firebase/auth': 'auth/network-request-failed',
  'firebase/firestore': 'firestore.googleapis.com',
  'firebase/app': 'app/duplicate-app',
  'radix-ui': 'data-radix-',
  'date-fns/locale it': 'meno di un secondo',
  papaparse: 'UndetectableDelimiter',
  'framer-motion': 'data-framer-',
  recharts: 'recharts-wrapper',
  '@tanstack/react-query': 'No QueryClient set',
  'react-dom': 'react-dom',
  zod: 'invalid_union',
  'lucide-react': 'lucide',
};

async function measureWeights() {
  const chunkDir = join(DIST, 'static', 'chunks');
  if (!existsSync(chunkDir)) throw new Error(`${chunkDir} does not exist: run npm run perf:build first.`);
  const sizeCache = new Map();
  const sizeOf = (relative) => {
    if (!sizeCache.has(relative)) {
      const file = join(DIST, relative.replace(/^\/_next\//, ''));
      if (!existsSync(file)) return { raw: 0, gz: 0, missing: true };
      const buffer = readFileSync(file);
      sizeCache.set(relative, { raw: buffer.length, gz: gzipSync(buffer).length });
    }
    return sizeCache.get(relative);
  };

  const perSurface = [];
  for (const surface of surfaces) {
    const response = await fetch(`${BASE}${surface.href}`);
    const html = await response.text();
    const unique = (regex) => [...new Set([...html.matchAll(regex)].map((match) => match[1]))];
    const scripts = unique(/<script[^>]*\ssrc="(\/_next\/static\/chunks\/[^"?]+\.js)[^"]*"/g);
    const styles = unique(/<link[^>]*\shref="(\/_next\/static\/[^"?]+\.css)[^"]*"/g);
    const fonts = unique(/<link[^>]*\shref="(\/_next\/static\/media\/[^"?]+\.woff2)[^"]*"/g);
    const sum = (list, field) => list.reduce((total, item) => total + sizeOf(item)[field], 0);
    perSurface.push({
      surface: surface.key,
      href: surface.href,
      status: response.status,
      htmlKB: kb(Buffer.byteLength(html)),
      htmlGzKB: kb(gzipSync(Buffer.from(html)).length),
      visibleTextChars: html.replace(/<script[\s\S]*?<\/script>/g, '').replace(/<style[\s\S]*?<\/style>/g, '').replace(/<[^>]+>/g, '').trim().length,
      js: { chunks: scripts.length, rawKB: kb(sum(scripts, 'raw')), gzKB: kb(sum(scripts, 'gz')) },
      css: { files: styles.length, rawKB: kb(sum(styles, 'raw')), gzKB: kb(sum(styles, 'gz')) },
      fontsPreloaded: { files: fonts.length, rawKB: kb(sum(fonts, 'raw')) },
      scripts,
    });
  }

  const dashboard = perSurface.filter((s) => s.href.startsWith('/dashboard'));
  const shared = dashboard.length ? dashboard[0].scripts.filter((chunk) => dashboard.every((s) => s.scripts.includes(chunk))) : [];
  const sharedEverywhere = perSurface.length ? perSurface[0].scripts.filter((chunk) => perSurface.every((s) => s.scripts.includes(chunk))) : [];

  // Every chunk on disk, initial or lazy: which library signatures it holds.
  const allChunks = readdirSync(chunkDir).filter((name) => name.endsWith('.js'));
  const libraries = Object.fromEntries(Object.keys(LIBRARY_SIGNATURES).map((name) => [name, []]));
  for (const name of allChunks) {
    const text = readFileSync(join(chunkDir, name), 'utf-8');
    const relative = `/_next/static/chunks/${name}`;
    for (const [library, signature] of Object.entries(LIBRARY_SIGNATURES)) {
      if (!text.includes(signature)) continue;
      const size = sizeOf(relative);
      libraries[library].push({
        chunk: name,
        rawKB: kb(size.raw),
        gzKB: kb(size.gz),
        initialOn: perSurface.filter((s) => s.scripts.includes(relative)).map((s) => s.surface),
      });
    }
  }

  const chunkTable = [...new Set(perSurface.flatMap((s) => s.scripts))]
    .map((relative) => ({
      chunk: relative.replace('/_next/static/chunks/', ''),
      rawKB: kb(sizeOf(relative).raw),
      gzKB: kb(sizeOf(relative).gz),
      loadedBy: perSurface.filter((s) => s.scripts.includes(relative)).length,
      libraries: Object.entries(libraries).filter(([, hits]) => hits.some((hit) => `/_next/static/chunks/${hit.chunk}` === relative)).map(([name]) => name),
    }))
    .sort((a, b) => b.gzKB - a.gzKB);

  write(`pesi${LABEL ? `-${LABEL}` : ''}.json`, {
    meta: { at: new Date().toISOString(), commit: commit(), dist: DIST, unit: 'KB = 1024 bytes; gz = Node zlib gzipSync, as perf:budget' },
    shared: { dashboardChunks: shared.length, dashboardGzKB: kb(shared.reduce((t, c) => t + sizeOf(c).gz, 0)), everywhereChunks: sharedEverywhere.length, everywhereGzKB: kb(sharedEverywhere.reduce((t, c) => t + sizeOf(c).gz, 0)) },
    surfaces: perSurface.map(({ scripts, ...rest }) => rest),
    libraries,
    initialChunks: chunkTable,
    chunksOnDisk: allChunks.length,
  });
  console.log('superficie | chunk | JS gz KB | CSS gz KB | font KB | testo');
  for (const s of perSurface) console.log(`${s.surface} | ${s.js.chunks} | ${s.js.gzKB} | ${s.css.gzKB} | ${s.fontsPreloaded.rawKB} | ${s.visibleTextChars}`);
}

// ── Times ───────────────────────────────────────────────────────────────────────────────────────

/** Injected before any page script, on every document; self-contained (serialised by Playwright). */
function installProbe() {
  window.__m = { lcp: 0, cls: 0, long: 0, longCount: 0, fcp: 0, marks: {} };
  try {
    new PerformanceObserver((list) => { for (const e of list.getEntries()) window.__m.lcp = e.startTime; })
      .observe({ type: 'largest-contentful-paint', buffered: true });
    new PerformanceObserver((list) => { for (const e of list.getEntries()) if (!e.hadRecentInput) window.__m.cls += e.value; })
      .observe({ type: 'layout-shift', buffered: true });
    new PerformanceObserver((list) => {
      for (const e of list.getEntries()) { window.__m.long += e.duration; window.__m.longCount++; }
    }).observe({ type: 'longtask', buffered: true });
    new PerformanceObserver((list) => { for (const e of list.getEntries()) if (e.name === 'first-contentful-paint') window.__m.fcp = e.startTime; })
      .observe({ type: 'paint', buffered: true });
  } catch {
    // A browser without one of the entry types: the marks below still work.
  }
  // The same auth marker as scripts/perfBenchmark.mjs: ProtectedRoute's skeleton inside `main`.
  const AUTH_WAIT = `main [role="status"][aria-label="Verifica dell'accesso"]`;
  let scheduled = false;
  const check = () => {
    scheduled = false;
    const marks = window.__m.marks;
    const now = performance.now();
    const main = document.querySelector('main') || document.body;
    if (!main) return;
    const authPending = !!document.querySelector(AUTH_WAIT);
    if (!marks.authWait && authPending) marks.authWait = now;
    if (marks.authWait && !marks.auth && !authPending) marks.auth = now;
    const h1 = document.querySelector('main h1') || document.querySelector('h1');
    const hasHeading = !!(h1 && h1.textContent);
    if (!marks.h1 && hasHeading) marks.h1 = now;
    // React writes `__reactFiber$…` on a node when it hydrates it: the page answers a tap from here.
    const anchor = document.querySelector('#email') || h1;
    if (!marks.hydrated && anchor && Object.keys(anchor).some((key) => key.startsWith('__reactFiber') || key.startsWith('__reactProps'))) marks.hydrated = now;
    if (!marks.data && /\d\s?€/.test(main.textContent || '')) marks.data = now;
    // PageVerdict's section carries `view-transition-name: page-verdict` (components/ui/page-verdict.tsx).
    const verdict = document.querySelector('section[style*="page-verdict"]');
    if (!marks.verdict && verdict && (verdict.textContent || '').trim()) marks.verdict = now;
    const skeleton = !!document.querySelector('[data-slot="skeleton"]');
    if (!marks.skeleton && skeleton) marks.skeleton = now;
    if (marks.skeleton && !marks.skeletonGone && !skeleton) marks.skeletonGone = now;
    if (!marks.calm && hasHeading && marks.hydrated && !authPending && !skeleton) marks.calm = now;
  };
  const schedule = () => {
    if (scheduled) return;
    scheduled = true;
    setTimeout(check, 0);
  };
  new MutationObserver(schedule).observe(document, { subtree: true, childList: true, characterData: true, attributes: true });
  // Hydration mutates nothing: a slow tick catches it.
  setInterval(schedule, 50);
  check();
}

function classify(url) {
  if (url.includes(':8080') || url.includes('firestore')) return 'firestore';
  if (url.includes(':9099') || url.includes('identitytoolkit') || url.includes('securetoken')) return 'auth';
  // The session cookie's own route: not a read of the page's, or the API count grows by one or two a document.
  if (url.includes('/api/auth/session')) return 'session';
  if (url.includes('/api/')) return 'api';
  const path = url.split('?')[0];
  if (path.endsWith('.js')) return 'js';
  if (path.endsWith('.css')) return 'css';
  if (path.endsWith('.woff2')) return 'font';
  if (url.includes('_rsc=')) return 'rsc';
  return 'other';
}

function attachNetwork(page) {
  const state = { entries: [] };
  page.on('requestfinished', async (request) => {
    const url = request.url();
    const timing = request.timing();
    const entry = { kind: classify(url), path: url.replace(BASE, '').split('?')[0], bytes: 0, status: null, ms: Math.round(timing.responseEnd), endEpoch: timing.startTime + timing.responseEnd, serverTiming: null };
    state.entries.push(entry);
    const response = await request.response().catch(() => null);
    const sizes = await request.sizes().catch(() => null);
    entry.bytes = sizes ? sizes.responseBodySize + sizes.responseHeadersSize : 0;
    entry.status = response?.status() ?? null;
    entry.serverTiming = response?.headers()['server-timing'] ?? null;
  });
  return state;
}

/** Bytes and counts by kind, whole and up to the instant `untilEpoch` (the first figure on screen). */
function summariseNetwork(entries, untilEpoch) {
  const byKind = {};
  for (const entry of entries) {
    byKind[entry.kind] ??= { count: 0, kb: 0, countUntilReady: 0, kbUntilReady: 0 };
    byKind[entry.kind].count++;
    byKind[entry.kind].kb += entry.bytes / 1024;
    if (untilEpoch && entry.endEpoch <= untilEpoch) {
      byKind[entry.kind].countUntilReady++;
      byKind[entry.kind].kbUntilReady += entry.bytes / 1024;
    }
  }
  for (const kind of Object.values(byKind)) {
    kind.kb = Math.round(kind.kb * 10) / 10;
    kind.kbUntilReady = Math.round(kind.kbUntilReady * 10) / 10;
  }
  const api = entries.filter((e) => e.kind === 'api').map(({ path, ms, status, serverTiming }) => ({ path, ms, status, serverTiming }));
  return { byKind, api };
}

async function newContext(browser, profile) {
  const context = await browser.newContext({ viewport: profile.viewport, isMobile: profile.mobile, hasTouch: profile.mobile });
  const page = await context.newPage();
  const cdp = await context.newCDPSession(page);
  await cdp.send('Network.enable');
  await page.addInitScript(installProbe);
  return { context, page, cdp };
}

async function throttle(cdp, profile) {
  if (profile.cpu > 1) await cdp.send('Emulation.setCPUThrottlingRate', { rate: profile.cpu });
  if (profile.network) {
    await cdp.send('Network.emulateNetworkConditions', {
      offline: false,
      latency: profile.network.latencyMs,
      downloadThroughput: (profile.network.downKbps * 1000) / 8,
      uploadThroughput: (profile.network.upKbps * 1000) / 8,
    });
  }
}

async function unthrottle(cdp) {
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
  await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });
}

async function login(page) {
  await page.goto(`${BASE}/login`, { waitUntil: 'load' });
  await page.locator('#email').fill(EMAIL);
  await page.locator('#password').fill(PASSWORD);
  await page.getByRole('button', { name: 'Accedi', exact: true }).click();
  await page.waitForURL(/\/dashboard/, { timeout: 60_000 });
  await waitForMarks(page, ['h1', 'data'], 60_000);
}

/** What a signed-in browser holds before a first access: the server's session and, since 2026-12-30, the active account. */
async function waitForCookies(context) {
  const wanted = ['__Host-nwt-session', ...(WAIT_ACTIVE_COOKIE ? ['nwt-active-account'] : [])];
  for (let i = 0; i < 300; i++) {
    const names = (await context.cookies(BASE)).map((cookie) => cookie.name);
    if (wanted.every((name) => names.includes(name))) return;
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  throw new Error(`The cookies ${wanted.join(', ')} were not there after 30 s.`);
}

async function waitForMarks(page, keys, timeout = SETTLE_TIMEOUT_MS) {
  try {
    await page.waitForFunction((names) => names.every((name) => !!window.__m?.marks?.[name]), keys, { timeout, polling: 50 });
    return true;
  } catch {
    return false;
  }
}

async function readPerf(page) {
  return page.evaluate(() => {
    const nav = performance.getEntriesByType('navigation')[0];
    return {
      timeOrigin: performance.timeOrigin,
      ttfb: nav ? Math.round(nav.responseStart) : null,
      domContentLoaded: nav ? Math.round(nav.domContentLoadedEventEnd) : null,
      load: nav ? Math.round(nav.loadEventEnd) : null,
      fcp: Math.round(window.__m.fcp),
      lcp: Math.round(window.__m.lcp),
      cls: Number(window.__m.cls.toFixed(3)),
      longTasksMs: Math.round(window.__m.long),
      longTaskCount: window.__m.longCount,
      marks: Object.fromEntries(Object.entries(window.__m.marks).map(([key, value]) => [key, Math.round(value)])),
    };
  });
}

/** The persisted React Query record: how many queries, how many KB of JSON. */
async function readPersistedRecord(page) {
  return page.evaluate(
    ({ db: dbName, store, key }) =>
      new Promise((resolve) => {
        const request = indexedDB.open(dbName);
        request.onerror = () => resolve(null);
        request.onsuccess = () => {
          const db = request.result;
          if (!db.objectStoreNames.contains(store)) { db.close(); resolve(null); return; }
          const get = db.transaction(store, 'readonly').objectStore(store).get(key);
          get.onerror = () => resolve(null);
          get.onsuccess = () => {
            db.close();
            try {
              const text = typeof get.result === 'string' ? get.result : null;
              const parsed = text ? JSON.parse(text) : null;
              resolve(parsed ? { timestamp: parsed.timestamp ?? null, queries: parsed.clientState?.queries?.length ?? 0, kb: Math.round(text.length / 1024) } : null);
            } catch { resolve(null); }
          };
        };
      }),
    PERSISTED_CACHE,
  );
}

/** The record's text as the app wrote it: what `ritorno` puts back before each page. */
async function readPersistedText(page) {
  return page.evaluate(
    ({ db: dbName, store, key }) =>
      new Promise((resolve, reject) => {
        const request = indexedDB.open(dbName);
        request.onerror = () => reject(request.error);
        request.onsuccess = () => {
          const db = request.result;
          const get = db.transaction(store, 'readonly').objectStore(store).get(key);
          get.onerror = () => reject(get.error);
          get.onsuccess = () => { db.close(); resolve(get.result ?? null); };
        };
      }),
    PERSISTED_CACHE,
  );
}

/**
 * Put `text` back as the persisted record, every date of it `ageMs` older. From a same-origin document
 * that runs no app code (public/sw.js), so the persister cannot write over it before the measured page opens.
 */
async function restoreAgedRecord(page, text, ageMs) {
  await page.goto(`${BASE}/sw.js`, { waitUntil: 'load' });
  const aged = await page.evaluate(
    ({ db: dbName, store, key, text: json, ageMs: age }) =>
      new Promise((resolve, reject) => {
        const record = JSON.parse(json);
        record.timestamp -= age;
        for (const query of record.clientState.queries) query.state.dataUpdatedAt -= age;
        const request = indexedDB.open(dbName);
        request.onerror = () => reject(request.error);
        request.onsuccess = () => {
          const db = request.result;
          const tx = db.transaction(store, 'readwrite');
          tx.objectStore(store).put(JSON.stringify(record), key);
          tx.onerror = () => reject(tx.error);
          tx.oncomplete = () => { db.close(); resolve(record.clientState.queries.length); };
        };
      }),
    { ...PERSISTED_CACHE, text, ageMs },
  );
  if (!aged) throw new Error('The record to age holds no query: the tour persisted nothing.');
}

/**
 * Empty everything a first access does not have, keeping the session: on a same-origin document
 * that runs no app code (public/sw.js, shown as text) no IndexedDB connection is open, so the
 * stores can be deleted — every one but Firebase Auth's — and the HTTP cache is cleared over CDP.
 */
async function forgetEverythingButTheSession(page, cdp) {
  await page.goto(`${BASE}/sw.js`, { waitUntil: 'load' });
  const deleted = await page.evaluate(async () => {
    const names = (await indexedDB.databases()).map((db) => db.name).filter((name) => name && !name.startsWith('firebaseLocalStorageDb'));
    await Promise.all(
      names.map(
        (name) =>
          new Promise((resolve) => {
            const request = indexedDB.deleteDatabase(name);
            request.onsuccess = request.onerror = request.onblocked = () => resolve(null);
          }),
      ),
    );
    return names;
  });
  await cdp.send('Network.clearBrowserCache');
  return deleted;
}

async function measureNavigation(page, surface, scenario, extra = {}) {
  const net = attachNetwork(page);
  try {
    await page.goto(`${BASE}${surface.href}`, { waitUntil: 'commit', timeout: SETTLE_TIMEOUT_MS });
    const settled = await waitForMarks(page, surface.ready);
    // The tiles may land after the first figure (2026-12-28): `ready` stays the figure, this only keeps
    // the window open until no skeleton is left, or `skeletonGone` would be missing from the run.
    // Only where one was drawn: a public page has none, and would wait the whole timeout out.
    if (settled && (await page.evaluate(() => !!window.__m.marks.skeleton))) await waitForMarks(page, ['skeletonGone']);
    await page.waitForTimeout(1500); // let LCP and CLS settle, as perf:bench does
    const perf = await readPerf(page);
    const readyAt = Math.max(...surface.ready.map((name) => perf.marks[name] ?? 0));
    const { timeOrigin, ...rest } = perf;
    return { surface: surface.key, scenario, settled, ready: settled ? readyAt : null, ...rest, ...summariseNetwork(net.entries, settled ? timeOrigin + readyAt : null), ...extra };
  } catch (error) {
    return { surface: surface.key, scenario, settled: false, ready: null, error: String(error?.message ?? error), marks: {}, byKind: {}, api: [] };
  } finally {
    page.removeAllListeners('requestfinished');
  }
}

/** An ID token of the measured account, from the Auth emulator: the summary's route is asked outside the browser. */
async function idToken() {
  const response = await fetch('http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=demo-key', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: EMAIL, password: PASSWORD, returnSecureToken: true }),
  });
  if (!response.ok) throw new Error(`The Auth emulator refused ${EMAIL}: ${response.status}`);
  return (await response.json()).idToken;
}

/**
 * Puts the page summary in the state the run declares. The write lands after the response (`after()`),
 * so `fresh` waits for the document. A build older than the summaries has no route: 404, nothing to prepare.
 */
async function prepareSummary(surface) {
  const summary = PAGE_SUMMARIES[surface.key];
  if (!summary) return;
  const { db } = await adminDb();
  const ref = db.collection(summary.collection).doc(UID);
  await ref.delete();
  if (SUMMARY === 'stale') return;
  const response = await fetch(`${BASE}${summary.route}?userId=${UID}`, { headers: { Authorization: `Bearer ${await idToken()}` } });
  if (response.status === 404) return;
  if (!response.ok) throw new Error(`${summary.route} answered ${response.status}`);
  for (let i = 0; i < 50; i++) {
    if ((await ref.get()).get('payload')) return;
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  throw new Error(`${summary.collection}/${UID} was never written`);
}

/** First access: nothing in the HTTP cache, nothing persisted; signed in (or not, on a public page). */
async function measureFirst(browser, profile, surface) {
  const { context, page, cdp } = await newContext(browser, profile);
  try {
    let deleted = null;
    if (surface.auth !== false) {
      await login(page);
      await waitForCookies(context);
      deleted = await forgetEverythingButTheSession(page, cdp);
    }
    await prepareSummary(surface);
    await throttle(cdp, profile);
    return await measureNavigation(page, surface, 'primo', deleted ? { idbDeleted: deleted.length } : {});
  } finally {
    await context.close();
  }
}

/** The wait between Panoramica's figures and the tap of `navigazione`. */
const TAP_AFTER_MS = 5_000;

/** A tap inside the app: from the touch to the next page's first figure. Same cold start as `primo`. */
async function measureTap(browser, profile) {
  const { context, page, cdp } = await newContext(browser, profile);
  try {
    await login(page);
    await waitForCookies(context);
    await forgetEverythingButTheSession(page, cdp);
    await throttle(cdp, profile);
    await page.goto(`${BASE}/dashboard`, { waitUntil: 'commit', timeout: SETTLE_TIMEOUT_MS });
    if (!(await waitForMarks(page, ['h1', 'data']))) throw new Error('Panoramica never showed a figure.');
    await page.waitForTimeout(TAP_AFTER_MS);
    await page.evaluate(() => {
      window.addEventListener('touchstart', () => { window.__tap ??= performance.now(); }, { capture: true, once: true });
    });
    const link = page.locator('a[href="/dashboard/cashflow"]').filter({ visible: true }).first();
    await link.tap();
    const handle = await page.waitForFunction(
      () => {
        const main = document.querySelector('main');
        const heading = [...(main?.querySelectorAll('h1') ?? [])].map((h) => h.textContent ?? '').join(' ');
        if (location.pathname !== '/dashboard/cashflow' || !heading.includes('Cashflow') || !/\d\s?€/.test(main.textContent ?? '')) return false;
        return Math.round(performance.now() - window.__tap);
      },
      null,
      { timeout: SETTLE_TIMEOUT_MS, polling: 'raf' },
    );
    return { surface: 'tocco-cashflow', scenario: 'navigazione', settled: true, ready: await handle.jsonValue(), marks: {}, byKind: {}, api: [] };
  } catch (error) {
    return { surface: 'tocco-cashflow', scenario: 'navigazione', settled: false, ready: null, error: String(error?.message ?? error), marks: {}, byKind: {}, api: [] };
  } finally {
    await context.close();
  }
}

/**
 * Second access: one context, a tour of every signed-in surface, then each one reloaded — the same day
 * (`secondo`) or, with the record aged before each page, `RECORD_AGE_H` hours later (`ritorno`).
 */
async function measureLap(browser, profile, list, scenario) {
  const { context, page, cdp } = await newContext(browser, profile);
  const results = [];
  try {
    await login(page);
    await waitForCookies(context);
    for (const surface of list) {
      await page.goto(`${BASE}${surface.href}`, { waitUntil: 'load' });
      await waitForMarks(page, surface.ready, 60_000);
      // Every `goto` is a new document: what this page read reaches the disk only with the
      // persister's next write, at most a second after the last cache event. Leaving sooner
      // would tour fifteen pages and persist one.
      await page.waitForTimeout(PERSIST_SETTLE_MS);
    }
    const record = await readPersistedRecord(page);
    const text = scenario === 'ritorno' ? await readPersistedText(page) : null;
    if (scenario === 'ritorno' && !text) throw new Error('No persisted record after the tour.');
    for (const surface of list) {
      if (text) {
        await unthrottle(cdp);
        await restoreAgedRecord(page, text, RECORD_AGE_H * 60 * 60 * 1000);
      }
      await throttle(cdp, profile);
      results.push(await measureNavigation(page, surface, scenario, { persisted: record }));
    }
    await unthrottle(cdp);
  } finally {
    await context.close();
  }
  return results;
}

async function measureTimes() {
  for (const url of [`${BASE}/login`, 'http://127.0.0.1:9099']) {
    try { await fetch(url, { signal: AbortSignal.timeout(5_000) }); } catch { throw new Error(`${url} does not answer: start the emulators and npm run perf:serve.`); }
  }
  const browser = await chromium.launch();
  const browserVersion = browser.version();
  const measured = surfaces.filter((s) => !s.weightsOnly);
  const signedIn = measured.filter((s) => s.auth !== false);

  // One lap nobody measures: the first visit writes migrations and rebuilds the server summaries.
  {
    const { context, page } = await newContext(browser, PROFILES.desktop);
    await login(page);
    for (const surface of signedIn) {
      await page.goto(`${BASE}${surface.href}`, { waitUntil: 'load' });
      const ok = await waitForMarks(page, surface.ready, 60_000);
      console.log(`[giro a vuoto] ${surface.key} ${ok ? 'ok' : 'NON a regime'}`);
    }
    await context.close();
  }

  for (const name of profileNames) {
    const profile = PROFILES[name];
    const startedAt = new Date();
    const runs = [];
    if (scenarios.includes('primo')) {
      for (const surface of measured) {
        for (let i = 0; i < RUNS; i++) {
          const r = await measureFirst(browser, profile, surface);
          runs.push(r);
          console.log(`[${name} primo ${i + 1}/${RUNS}] ${surface.key} ttfb=${r.ttfb} fcp=${r.fcp} lcp=${r.lcp} auth=${r.marks.auth ?? '-'} hydrated=${r.marks.hydrated ?? '-'} data=${r.marks.data ?? '-'} verdict=${r.marks.verdict ?? '-'} skeletonGone=${r.marks.skeletonGone ?? '-'} ready=${r.ready} js=${r.byKind.js?.kb ?? 0}KB settled=${r.settled}${r.error ? ` error=${r.error}` : ''}`);
        }
      }
    }
    if (scenarios.includes('navigazione')) {
      for (let i = 0; i < RUNS; i++) {
        const r = await measureTap(browser, profile);
        runs.push(r);
        console.log(`[${name} navigazione ${i + 1}/${RUNS}] tocco→prima cifra=${r.ready} settled=${r.settled}${r.error ? ` error=${r.error}` : ''}`);
      }
    }
    for (const scenario of scenarios.filter((name) => name !== 'primo' && name !== 'navigazione')) {
      for (let i = 0; i < RUNS; i++) {
        const lap = await measureLap(browser, profile, signedIn, scenario);
        runs.push(...lap);
        for (const r of lap) {
          console.log(`[${name} ${scenario} ${i + 1}/${RUNS}] ${r.surface} fcp=${r.fcp} auth=${r.marks.auth ?? '-'} data=${r.marks.data ?? '-'} verdict=${r.marks.verdict ?? '-'} skeleton=${r.marks.skeleton ?? '-'}→${r.marks.skeletonGone ?? '-'} ready=${r.ready} settled=${r.settled}${r.error ? ` error=${r.error}` : ''}`);
        }
      }
    }

    const table = [];
    for (const scenario of scenarios) {
      for (const surface of scenario === 'navigazione' ? [{ key: 'tocco-cashflow' }] : measured) {
        const group = runs.filter((r) => r.surface === surface.key && r.scenario === scenario);
        if (!group.length) continue;
        const med = (pick) => median(group.map(pick));
        table.push({
          surface: surface.key,
          scenario,
          ttfb: med((r) => r.ttfb),
          fcp: med((r) => r.fcp),
          lcp: med((r) => r.lcp),
          hydrated: med((r) => r.marks.hydrated),
          auth: med((r) => r.marks.auth),
          h1: med((r) => r.marks.h1),
          data: med((r) => r.marks.data),
          verdict: med((r) => r.marks.verdict),
          skeletonGone: med((r) => r.marks.skeletonGone),
          skeletonGoneRuns: group.filter((r) => typeof r.marks.skeletonGone === 'number').length,
          ready: med((r) => r.ready),
          longTasksMs: med((r) => r.longTasksMs),
          cls: med((r) => r.cls),
          jsKB: med((r) => r.byKind.js?.kb ?? 0),
          jsKBUntilReady: med((r) => r.byKind.js?.kbUntilReady ?? 0),
          cssKB: med((r) => r.byKind.css?.kb ?? 0),
          fontKB: med((r) => r.byKind.font?.kb ?? 0),
          firestoreReqs: med((r) => r.byKind.firestore?.count ?? 0),
          firestoreReqsUntilReady: med((r) => r.byKind.firestore?.countUntilReady ?? 0),
          authReqs: med((r) => r.byKind.auth?.count ?? 0),
          apiCalls: med((r) => r.api?.length ?? 0),
          settled: `${group.filter((r) => r.settled).length}/${group.length}`,
        });
      }
    }
    write(`tempi-${name}${LABEL ? `-${LABEL}` : ''}.json`, {
      meta: {
        startedAt: startedAt.toISOString(),
        minutes: Number(((Date.now() - startedAt.getTime()) / 60_000).toFixed(1)),
        commit: commit(),
        account: EMAIL,
        volume: `${VOLUME_MONTHS * VOLUME_ROWS_PER_MONTH} invented expense rows added by --step=seed`,
        profile: { name, ...profile },
        runs: RUNS,
        summary: SUMMARY,
        recordAgeH: scenarios.includes('ritorno') ? RECORD_AGE_H : null,
        base: BASE,
        chromium: browserVersion,
        platform: process.platform,
        unit: 'ms from navigationStart; KB transferred (headers + body as sent)',
      },
      table,
      runs,
    });
    console.log(`\n${name} — mediane di ${RUNS}, ms da navigationStart`);
    console.log('superficie | scenario | TTFB | FCP | LCP | idratata | auth | primo numero | verdetto | pronta | long task | JS KB | Firestore | API | a regime');
    for (const t of table) {
      const f = (v) => (v === null || v === undefined ? '-' : v);
      console.log(`${t.surface} | ${t.scenario} | ${f(t.ttfb)} | ${f(t.fcp)} | ${f(t.lcp)} | ${f(t.hydrated)} | ${f(t.auth)} | ${f(t.data)} | ${f(t.verdict)} | ${f(t.ready)} | ${f(t.longTasksMs)} | ${f(t.jsKB)} | ${f(t.firestoreReqs)} | ${f(t.apiCalls)} | ${t.settled}`);
    }
  }
  await browser.close();
}

const steps = { seed: seedVolume, unseed: removeVolume, weights: measureWeights, times: measureTimes };
if (!steps[STEP]) {
  console.error(`--step must be one of ${Object.keys(steps).join(', ')}`);
  process.exit(1);
}
await steps[STEP]();
