#!/usr/bin/env node
/**
 * What weighs inside each page's first load — the companion of misura.mjs, same throwaway status.
 *
 * Reads the analyzer snapshot that `npm run perf:build -- --analyze` leaves in
 * `.next-perf/diagnostics/analyze` (Next 16.4's built-in analyzer, Turbopack only: no dependency),
 * through `next analyze export --route <route>`: one JSON line per module part, with the output
 * file it landed in and its size. The analyzer compiles its own graph (its chunk names are not
 * the build's), so «initial» is read from its GROUPS: a client output in a «bootstrap» or
 * «render_dependent» group loads at once, one that sits only in «async» groups loads on request.
 *
 *   node perf/misure/2026-12-05-a17ae44d/composizione.mjs            (from the repo root)
 *
 * The gz figure of a family is the route's REAL first-load gzip (perf:budget's figure, from the
 * prerendered HTML's chunks) shared out in proportion to the analyzer's per-module compressed
 * size: an estimate per family, exact in total.
 */
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';

const HERE = dirname(fileURLToPath(import.meta.url));
const DIST = '.next-perf';
const NEWLINE = String.fromCharCode(10);
const ROUTES = [
  '/', '/login', '/register', '/dashboard', '/dashboard/assets', '/dashboard/assets/compravendita', '/dashboard/cashflow',
  '/dashboard/analisi', '/dashboard/performance', '/dashboard/history', '/dashboard/hall-of-fame', '/dashboard/allocation',
  '/dashboard/allocation/piano', '/dashboard/allocation/consulente', '/dashboard/fire-simulations', '/dashboard/pension',
  '/dashboard/settings', '/dashboard/assistant',
];

/** The families the roadmap asks about; everything else is its own npm package or an app folder. */
const FAMILIES = [
  ['firebase (auth)', ['node_modules/@firebase/auth/', 'node_modules/firebase/auth/']],
  ['firebase (firestore)', ['node_modules/@firebase/firestore/', 'node_modules/firebase/firestore/', 'node_modules/@firebase/webchannel-wrapper/']],
  ['firebase (app, util, component, logger)', ['node_modules/@firebase/', 'node_modules/firebase/']],
  ['radix-ui', ['node_modules/@radix-ui/', 'node_modules/radix-ui/']],
  ['floating-ui (radix popper)', ['node_modules/@floating-ui/']],
  ['date-fns/locale', ['node_modules/date-fns/locale/']],
  ['date-fns', ['node_modules/date-fns/']],
  ['papaparse', ['node_modules/papaparse/']],
  ['framer-motion', ['node_modules/framer-motion/', 'node_modules/motion-dom/', 'node_modules/motion-utils/']],
  [
    'recharts (+ d3, victory-vendor, redux)',
    [
      'node_modules/recharts/', 'node_modules/d3-', 'node_modules/victory-vendor/', 'node_modules/internmap/', 'node_modules/decimal.js-light/',
      'node_modules/@reduxjs/', 'node_modules/redux/', 'node_modules/react-redux/', 'node_modules/reselect/', 'node_modules/immer/',
      'node_modules/es-toolkit/', 'node_modules/eventemitter3/', 'node_modules/tiny-invariant/', 'node_modules/use-sync-external-store/',
    ],
  ],
  [
    'react + react-dom + scheduler',
    ['node_modules/next/dist/compiled/react', 'node_modules/next/dist/compiled/scheduler', 'node_modules/react/', 'node_modules/react-dom/', 'node_modules/scheduler/'],
  ],
  ['next (client runtime)', ['node_modules/next/']],
  ['@tanstack (query, persist)', ['node_modules/@tanstack/']],
  ['zod', ['node_modules/zod/']],
  ['lucide-react', ['node_modules/lucide-react/']],
  ['react-day-picker', ['node_modules/react-day-picker/']],
  ['sonner, vaul, cmdk', ['node_modules/sonner/', 'node_modules/vaul/', 'node_modules/cmdk/']],
  ['idb-keyval, idb', ['node_modules/idb-keyval/', 'node_modules/idb/']],
];

function familyOf(sourcePath) {
  const path = sourcePath.replace('[project]/', '');
  if (path.startsWith('node_modules/')) {
    for (const [name, prefixes] of FAMILIES) if (prefixes.some((prefix) => path.startsWith(prefix))) return name;
    const parts = path.split('/');
    return `npm: ${parts[1].startsWith('@') ? `${parts[1]}/${parts[2]}` : parts[1]}`;
  }
  const [top, second] = path.split('/');
  if (top === 'components') return `app: components/${second}`;
  if (top === 'lib') return `app: lib/${second}`;
  return `app: ${top}`;
}

const kb = (bytes) => Math.round((bytes / 1024) * 10) / 10;

/** The real first-load gzip of a prerendered route: its HTML's script chunks, as perf:budget. */
function realInitialGz(route) {
  const file = join(DIST, 'server', 'app', route === '/' ? 'index.html' : `${route.slice(1)}.html`);
  if (!existsSync(file)) return null; // rendered on request: no prerendered HTML
  const html = readFileSync(file, 'utf-8');
  const chunks = new Set();
  const marker = 'src="/_next/static/chunks/';
  let at = html.indexOf(marker);
  while (at !== -1) {
    const end = html.indexOf('"', at + marker.length);
    const name = html.slice(at + marker.length, end).split('?')[0];
    if (name.endsWith('.js')) chunks.add(name);
    at = html.indexOf(marker, end);
  }
  let total = 0;
  for (const chunk of chunks) total += gzipSync(readFileSync(join(DIST, 'static', 'chunks', chunk))).length;
  return total;
}

const result = {
  meta: {
    at: new Date().toISOString(),
    dist: DIST,
    unit: 'KB = 1024 bytes. raw = the analyzer module sizes. gz = the route REAL first-load gzip (the figure of perf:budget) shared out among the families in proportion to the analyzer per-module compressed size: an estimate per family, exact in total.',
    note: 'The analyzer compiles its own graph, so the join is by GROUP: a client output in a bootstrap or render_dependent group loads at once, one that sits only in async groups loads on request.',
  },
  routes: {},
};
const lines = [];
const scales = [];

for (const route of ROUTES) {
  const exported = spawnSync(process.execPath, ['node_modules/next/dist/bin/next', 'analyze', 'export', '--route', route, '--dist-dir', DIST], {
    encoding: 'utf-8',
    maxBuffer: 1024 * 1024 * 1024,
  });
  if (exported.status !== 0) {
    console.error(`[composizione] ${route}: export failed: ${(exported.stderr || '').split(NEWLINE)[0]}`);
    continue;
  }
  const isClientJs = (filename) => filename.startsWith('[client-fs]/') && filename.endsWith('.js');
  const initialOutputs = new Set();
  const parts = [];
  for (const line of exported.stdout.split(NEWLINE)) {
    if (line.startsWith('{"type":"group"')) {
      const group = JSON.parse(line);
      if (group.kind !== 'async') for (const output of group.outputs) if (isClientJs(output)) initialOutputs.add(output);
    } else if (line.startsWith('{"type":"part"')) {
      const part = JSON.parse(line);
      if (isClientJs(part.filename)) parts.push(part);
    }
  }
  const families = new Map();
  let initialCompressed = 0;
  for (const part of parts) {
    const initial = initialOutputs.has(part.filename);
    const name = familyOf(part.source_path);
    const entry = families.get(name) ?? { family: name, initialRaw: 0, initialCompressed: 0, lazyRaw: 0, lazyCompressed: 0 };
    if (initial) {
      entry.initialRaw += part.size;
      entry.initialCompressed += part.compressed_size;
      initialCompressed += part.compressed_size;
    } else {
      entry.lazyRaw += part.size;
      entry.lazyCompressed += part.compressed_size;
    }
    families.set(name, entry);
  }
  const real = realInitialGz(route);
  const scale = real !== null && initialCompressed ? real / initialCompressed : null;
  if (scale) scales.push(scale);
  result.routes[route] = { prerendered: real !== null, realInitialGzKB: real === null ? null : kb(real), scale, families: [...families.values()] };
  console.log(`[composizione] ${route}: ${parts.length} parti client, iniziale reale ${real === null ? 'n/d' : kb(real)} KB gz, scala ${scale ? scale.toFixed(3) : 'n/d'}`);
}

// A route with no prerendered HTML takes the median scale of the others (its total is then an estimate too).
const medianScale = [...scales].sort((a, b) => a - b)[Math.floor(scales.length / 2)] ?? 1;
for (const [route, data] of Object.entries(result.routes)) {
  const scale = data.scale ?? medianScale;
  data.families = data.families
    .map((f) => ({
      family: f.family,
      initialGzKB: kb(f.initialCompressed * scale),
      initialRawKB: kb(f.initialRaw),
      lazyGzKB: kb(f.lazyCompressed * scale),
      lazyRawKB: kb(f.lazyRaw),
    }))
    .sort((a, b) => b.initialGzKB - a.initialGzKB);
  data.initialGzKB = kb(data.families.reduce((total, f) => total + f.initialGzKB * 1024, 0));
  data.lazyGzKB = kb(data.families.reduce((total, f) => total + f.lazyGzKB * 1024, 0));
  lines.push('');
  lines.push(`${route}: iniziale ${data.initialGzKB} KB gz${data.prerendered ? '' : ' (stima: pagina non prerenderizzata)'}, su richiesta ${data.lazyGzKB} KB gz`);
  lines.push('famiglia | iniziale gz KB | iniziale raw KB | su richiesta gz KB');
  for (const row of data.families.filter((r) => r.initialGzKB >= 1 || r.lazyGzKB >= 5).slice(0, 45)) {
    lines.push(`${row.family} | ${row.initialGzKB} | ${row.initialRawKB} | ${row.lazyGzKB}`);
  }
}

writeFileSync(join(HERE, 'composizione.json'), JSON.stringify(result, null, 2) + NEWLINE);
writeFileSync(join(HERE, 'composizione.txt'), lines.join(NEWLINE) + NEWLINE);
console.log(`[composizione] ${join(HERE, 'composizione.json')} e composizione.txt`);
