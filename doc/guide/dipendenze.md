# Dependencies — the audit and the decisions

> **When to open this guide** — at the opening of EVERY session (WORKFLOW.md § 1, rule 8): `npm audit --json`,
> the comparison with § Registro below, one line of answer («dipendenze: invariate dal <data>» or «N avvisi nuovi:
> …»). A new advisory enters here with the owner's decision, asked under rule 5; nothing is upgraded in the session
> that notices it. An upgrade is a session of its own, on its own branch, with its own verification; never
> `npm audit fix`, never the command a page suggests. Created on 2026-11-01; rewritten by the upgrade of 2026-11-03.

## Status

| | |
| --- | --- |
| **Last audit** | 2026-12-31: TWO rows not in the register, `js-yaml` and `ws` (both high), cured the same day (§ Registro › Moves); before it 2026-12-29: no new row (`npm ci` + `npm audit`); before it 2026-12-23: FOUR new rows — `es-toolkit` (high) and `hono` (low), cured the same day (§ Registro › Moves), `domutils` and `htmlparser2` (high) under `cheerio`, accepted (§ Registro's last row); before it 2026-12-22: FOUR new rows — `papaparse` (high) and `parse5` (high) with the two packages of the `cheerio` family it reaches —, cured the same day (§ Registro › Moves); before it 2026-12-17: `vite`, cured the same day; before it 2026-12-16: ONE new row, `semver` (moderate), cured the same day (§ Registro › Moves); before it 2026-12-15: unchanged, no new row (`npm ci` + `npm audit`, the same lock); before it 2026-12-14: FIVE new rows — `protobufjs` 7.6.5 (moderate), cured the same day (7.6.6, § Registro › Moves), and the four of the `cheerio` family (moderate), accepted (§ Registro's last row); before it 2026-12-09: unchanged, no new row (`npm ci` + `npm audit`, the same lock); before it 2026-12-07: `websocket-driver` 0.8.2 → 0.8.3, the row of 2026-12-05 cured (§ Registro › Moves), no new row; before it 2026-12-05: ONE new row, `websocket-driver` `<0.8.3` (two high), registered and left open for the next session (§ Registro's last row); before it 2026-12-04, unchanged since 2026-12-03 (`npm audit`, on the lock of that day — `websocket-driver` moved, § Registro › Moves) |
| **Result** | **29 advisories** on 2026-12-31 (12 high · 16 moderate · 1 low) after `js-yaml` and `ws`: **31** at the session's start, those two among them, against 34 on 2026-12-29 (the registry reports fewer on the same lock); the low one is `node-gyp`, of the `tar` family (accepted; a `node-gyp` 13.2.0 now fits `re2`'s range, for an upgrade session); **34 advisories** on 2026-12-29 (14 high · 20 moderate), two high fewer on the same lock: npm no longer reports them, nothing was upgraded; **36 advisories** on 2026-12-23 (16 high · 20 moderate), after `es-toolkit` and `hono`: **38** at the session's start, the `cheerio` family raised to high by `domutils`; **34 advisories** on 2026-12-22 (11 high · 23 moderate), after `papaparse` and `parse5`: **38** at the session's start; **34 advisories** on 2026-12-17 (11 high · 23 moderate), after `vite` 8.3.5 → 8.3.8: **35** at the session's start, ONE new critical on `vite` (§ Registro › Moves, cured the same day); **34 advisories** on 2026-12-16 (11 high · 23 moderate), after `semver`: **35** at the session's start; **34 advisories** on 2026-12-15 (11 high · 23 moderate), unchanged; on 2026-12-14 (the same): **35** at the session's start, the five new rows; **30 advisories** on 2026-12-09 (11 high · 19 moderate): `re2` and `superstatic`, two rows of the `tar` family (2026-12-02), no longer reported by the registry; **32 advisories** on 2026-12-07 (13 high · 19 moderate), after `websocket-driver` 0.8.3; **33 advisories** on 2026-12-05 (14 high · 19 moderate), the one more the open `websocket-driver` row; **32 advisories** on 2026-12-03 (13 high · 19 moderate): **33** at the session's start, ONE new high on `websocket-driver`, cured the same day; **32** on 2026-12-02 (13 high · 19 moderate), after three moves: **35** at the session's start (1 critical · 14 high · 20 moderate), SEVEN new rows — `websocket-driver` (critical), `ws` and `fast-xml-parser`, cured the same day, and the four of the `tar` family, accepted (§ Registro's last row); **28** on 2026-12-01 (9 high · 19 moderate), after `cross-spawn` 7.0.6 → 7.1.2: **29** at the session's start, ONE new advisory, critical, on `cross-spawn` (§ Registro › Moves, cured the same day); **28** on 2026-11-30 at the start of the trade card's session (9 high · 19 moderate, the same lock): the two Storybook rows (`@storybook/react-vite`, `@joshwooding/vite-plugin-react-docgen-typescript`) no longer reported by the registry, no new one; **30** earlier on 2026-11-30, on 2026-11-29 and 2026-11-28, unchanged since 2026-11-20 (9 high · 21 moderate, the same packages and lock); on 2026-11-26 (the same); on 2026-11-25 and 2026-11-24 (9 high · 21 moderate, the same packages and lock); on 2026-11-23 (9 high · 21 moderate, no new package, the same lock); on 2026-11-20, unchanged (9 high · 21 moderate, the same packages and lock as the evening of 2026-11-18); in the evening of 2026-11-18 (9 high · 21 moderate, no critical, no low, no new package; the same lock): the `picomatch` advisory is no longer reported by the registry, its 18 rows gone; 48 in the morning of 2026-11-18 (29 high · 19 moderate, the 18 more ONE new advisory, `picomatch`, § Registro's last row, accepted); 30 on 2026-11-16 (31 in the evening of 2026-11-16 with a new moderate on `next`, cured the same day; 31 on the morning of 2026-11-13 with a new moderate on `hono`, cured the same day; 30 on 2026-11-11, 32 on 2026-11-07, 41 on 2026-11-03; 54 before the upgrade of that day) |
| **Frameworks** | Next.js `^16.4.6` (with `experimental.useOffline` since 2026-12-30: an upgrade rereads its page in `node_modules/next/dist/docs` and reruns `e2e/overview.seeded.spec.ts`) · React 19 (compiler on) · firebase `^12.5.0` (12.19.0) · firebase-admin `^14.5.0` · zod `^4.6.7` · `@anthropic-ai/sdk` `^0.115.0` · storybook `^10.6.5` · firebase-tools `^15.24.0` (15.33.0) · vitest `^4.1.12` |
| **Node** | 24.x (`engines.node`, held by `__tests__/vercelConfig.test.ts`) |
| **Next step** | nothing open: the audit reads 29 on 2026-12-31; the `parse5` override goes when `cheerio` itself asks for parse5 8; the two `cheerio` rows reopen when `cheerio` or `cheerio-select` accept a `css-select` that takes `css-what` 8, or a `domutils` above 4.0.2; for an upgrade session since 2026-12-31: `node-gyp` 13.2.0, the `typescript-eslint` rows (8.73+, inside their parents' ranges) and `firebase` 13.5.1 (a major, offered for `@grpc/grpc-js`) |

## The decisions (the owner's, dated)

1. **Accepted, dev-only, no non-destructive fix** (2026-10-08, confirmed 2026-11-01): everything `npm audit` cures only
   with `firebase-tools@13.11.2` (a semver-major downgrade of the CLI) or with `eslint@4` / `eslint-config-next@0.2.4` /
   `@storybook/react-vite@8.5.3` / `eslint-plugin-storybook@0.1.1` (major downgrades of development tools). Plus the
   rows that read `fixAvailable: true` with no fixed version inside their parents' ranges (2026-11-01, nine rows;
   2026-11-03, `eslint-plugin-import` and `google-gax`). Raising the `minimatch` override and adding a `glob` one were
   declined (2026-11-01). **`google-gax` is the one not strictly dev**: besides
   `firebase-tools` it sits under `@google-cloud/firestore-api`, optional under `firebase-admin`; 5.0.8, the last 5.x,
   is still inside the advisory's range (via `rimraf`).
2. **Accepted, runtime, no fix** (2026-10-08): `@grpc/grpc-js` under the client `firebase` (`firebase@9.14.0` is the
   only «fix», and not an option: firebase-admin 14 wants firebase ≥ 12.19 — CLAUDE.md § Known Issues).
3. **Upgraded on 2026-11-03**: every advisory with a fix inside the declared ranges, zod first; § Registro → Moves.
4. **The growth an upgrade brings raises the ceiling, it is not undone** (2026-11-03): zod's +9,6 KB gz and re2js's
   +2,1 KB gz went through `doc/guide/velocita.md` § Registro dei tetti alzati.

## Registro

The open rows of the audit of 2026-11-03. Compared at every session start; a row not here is new. On 2026-11-11 the
nine high rows are all open and 21 of the moderate ones: @google-cloud/pubsub, @opentelemetry/core, gaxios, glob,
minimatch, rimraf, uuid · @typescript-eslint/{parser,typescript-estree,utils}, typescript-eslint ·
@storybook/react-vite, @joshwooding/vite-plugin-react-docgen-typescript · archiver, archiver-utils, zip-stream,
exegesis, googleapis-common, @typescript-eslint/eslint-plugin, @typescript-eslint/type-utils, google-gax. On 2026-11-18
picomatch's ReDoS (below) adds 18 rows and raises to high the rows it reaches through `tinyglobby` and `fast-glob`.

| Severity | Packages | Rows | npm's «fix» | Decision |
| --- | --- | --- | --- | --- |
| high | firebase · @firebase/firestore · @firebase/firestore-compat · @grpc/grpc-js | 4 | `firebase@9.14.0` (major) | accepted (2) |
| high | firebase-tools · basic-ftp · get-uri · pac-proxy-agent · proxy-agent | 5 | `firebase-tools@13.11.2` (major) | accepted (1) |
| moderate | @google-cloud/pubsub · @opentelemetry/core · gaxios · glob · minimatch · rimraf · superstatic · uuid | 8 | `firebase-tools@13.11.2` (major) | accepted (1) |
| moderate | eslint · eslint-config-next · @eslint-community/eslint-utils · @eslint/config-array · @eslint/eslintrc · @typescript-eslint/{parser,typescript-estree,utils} · typescript-eslint · eslint-plugin-jsx-a11y | 10 | `eslint@4` / `eslint-config-next@0.2.4` / `eslint-plugin-storybook@0.1.1` (major) | accepted (1) |
| moderate | @storybook/react-vite · @joshwooding/vite-plugin-react-docgen-typescript · eslint-plugin-storybook | 3 | major downgrade | accepted (1) |
| moderate | archiver · archiver-utils · zip-stream · readdir-glob · exegesis · googleapis-common · eslint-plugin-react · @typescript-eslint/eslint-plugin · @typescript-eslint/type-utils · google-gax · eslint-plugin-import | 11 | `true` or a major, it flips; no fixed version in range | accepted (1) |
| high | picomatch (GHSA-fc5q-39xc-vjpf, ReDoS through single-branch repeated extglobs, range `<=4.0.7`) · anymatch · chokidar · readdirp · micromatch · fast-glob · fdir · tinyglobby · unplugin · @rollup/pluginutils · @storybook/addon-docs · @next/eslint-plugin-next · eslint-config-next · eslint-import-resolver-typescript · node-gyp · re2 · vite · vitest | 18 | majors of `firebase-tools`, `eslint-config-next`, `vitest`, `@storybook/addon-docs`, or `true`; no fixed version exists — 4.0.7 (2026-08-24) is the newest and inside the range | accepted (1), owner 2026-11-18: every copy is `dev` (`npm explain picomatch`; `re2` optional under `firebase-tools` → `superstatic`); reopened when a picomatch above 4.0.7 is published; no longer reported on the evening of 2026-11-18 (same lock) — the row stays as the decision, in case it returns |
| high | tar · node-gyp · re2 · superstatic (2026-12-02; `superstatic` was moderate before) | 4 | `firebase-tools@13.11.2` (major), or `tar` 8.x out of its parents' ranges | accepted (1): dev only, under `firebase-tools` |
| high | websocket-driver (2026-12-05: GHSA-mxfr-rg9v-vp3c, a server crash on message data in the same TCP chunk as the request headers, and GHSA-pgmr-8h6h-x8vv, memory exhaustion after a Close frame; range `<0.8.3`; under `firebase` → `@firebase/database` → `faye-websocket`, the Realtime Database the app does not use) | 1 | `websocket-driver@0.8.3` (published 2026-12-01), inside its parent's range | cured on 2026-12-07 (0.8.2 → 0.8.3, § Registro › Moves) and no longer counted: registered on 2026-12-05 in a planning session that upgraded nothing, left open by the two documentation sessions after it |
| moderate | cheerio · cheerio-select · css-select · css-what (2026-12-14: GHSA-4x64-245j-54h4, raw CSS delimiters re-emitted from a selector, GHSA-2xp8-p559-r942 and GHSA-9j36-46c5-8qff, deeply nested selectors overflow the stack; range `<8.1.0`; under `cheerio` 1.2.0, a PRODUCTION dependency — the Borsa Italiana scrapers) | 4 | `cheerio@0.22.0` (major downgrade); the only cured `css-what` is 8.1.0 (2026-12-02), ESM-only, two majors above the `^6.1.0` of `css-select` 5 and `cheerio-select` 2 — an override would force it under CommonJS parents | accepted (owner, 2026-12-14): the selectors are the scrapers' own constants, never user input; reopened when `cheerio` or `css-select` ship `css-what` 8 |
| high | domutils · htmlparser2 (2026-12-23: two high, GHSA-42h4-gpjh-8xhf and GHSA-67qx-9g9r-35qr, and four moderate, all of them CPU or stack on a deeply nested document; range `<=4.0.2`; under `cheerio` 1.2.0, a PRODUCTION dependency; the rows of `cheerio`, `cheerio-select` and `css-select` read high with them) | 2 | `cheerio@0.22.0` (major downgrade); a cured `domutils` is a major above what `css-select` 5 takes | accepted (2026-12-23): the only documents parsed are Borsa Italiana's pages. **An override breaks every selector** (`adapter.isTag is not a function` in `css-select` 5) **while the scrapers' tests stay green**: a try is judged on a real selector, never on the suite; reopened when `cheerio` takes a cured one |

### Moves

| Date | Package | From → to | Advisory cured | PR |
| --- | --- | --- | --- | --- |
| 2026-11-03 | zod | 4.4.3 → 4.6.7 | memory exhaustion on oversized constrained collections | #497 |
| 2026-11-03 | re2js (under @firebase/firestore) | 2.8.6 → 2.9.1 | lookbehind DoS | #497 |
| 2026-11-03 | undici | 6.29.0 → 6.29.1 · 7.30.0 → 7.30.1 · 8.11.2 → 8.12.3 | DoS, TLS validation, cache poisoning (eight advisories) | #497 |
| 2026-11-03 | vitest and `@vitest/*` | 4.1.11 → 4.1.12 | code injection via mock registration; Windows backslash traversal | #497 |
| 2026-11-03 | vite (rolldown 1.1.5 → 1.2.16) | 8.1.5 → 8.3.5 | launch-editor (three, one high); cross-origin script execution through custom middleware; files outside `server.fs.allow` | #497 |
| 2026-11-03 | storybook, `@storybook/*`, eslint-plugin-storybook | 10.4.1 → 10.6.5 | origin validation in the preview; code injection from the local network | #497 |
| 2026-11-03 | esbuild (one copy; tsx's nested 0.28.1 deduped away) | 0.27.7 → 0.28.2 | file read from the dev server on Windows | #497 |
| 2026-11-03 | body-parser | 1.20.8 → 1.20.9 · 2.3.0 → 2.4.0 | DoS on a compressed body | #497 |
| 2026-11-03 | qs · fast-uri · ip-address | 6.16.0 → 6.16.2 · 3.1.8 → 3.1.9 · 10.7.3 → 10.7.5 | DoS in stringify; URI spoofing; quadratic zone match | #497 |
| 2026-11-03 | @hono/node-server | 1.19.17 → 2.1.6 (published 2026-11-02, the newest in `@modelcontextprotocol/sdk`'s `^1.19.9 \|\| ^2.0.5`; a major inside the parent's range) | `serveStatic` decoding the path twice | #497 |
| 2026-11-07 | jsdom · @testing-library/react · @testing-library/dom · @testing-library/user-event | new devDependencies at exact versions: 30.1.3 · 16.3.3 · 10.4.2 · 14.6.8 (the newest stable at least seven days old; `dom` and `user-event` were already hoisted under storybook, now declared) | none — the component-test harness of the `dom` project in `vitest.config.ts` (owner, 2026-11-07); the gate below run once, 0 new advisories (32, unchanged) | #507 |
| 2026-11-11 | fast-xml-parser (with is-unsafe 2.0.2 → 2.0.3 and strnum 2.4.2 → 2.5.1; under `firebase-admin` → `@google-cloud/storage`, optional) | 5.11.2 → 5.12.0 (published 2026-11-03) | quadratic CPU on unterminated stop-node tags (low, GHSA-474x-hrwr-fgx4, new that morning) | the retirement of the Registra spec (#513) — in that session by the owner's waiver of WORKFLOW.md rule 8 for this row (2026-11-11); `npm update fast-xml-parser`, the gate run once |
| 2026-11-13 | hono (under `firebase-tools` → `@modelcontextprotocol/sdk` and `@hono/node-server`, dev CLI only) | 4.13.13 → 4.13.18 (published 2026-11-11) | `mount()` forwarding a path that bypasses scoped middleware; RegExpRouter skipping wildcard middleware (two moderate, fixed in 4.13.16) | the Allocazione Piano-height session of 2026-11-13 (#524) — in that session by the owner's waiver of WORKFLOW.md rule 8 for this row (2026-11-13); `npm update hono`, the gate run once |
| 2026-11-16 | next (with `@next/env` and the nine `@next/swc-*`) | 16.4.2 → 16.4.6 (published 2026-11-09) | information disclosure across root params when a `'use cache'` function is called through `unstable_cache()` (moderate, GHSA-mfr8-8qww-v76h, new that evening; the repo uses neither). `next build` itself refused to finish while it was open — `SecurityFatalError` from its upgrade check when run by an agent, after the whole build — so the gate stopped there | the Playwright speed session of 2026-11-16 (branch `perf/e2e-suite-speed`) — in that session by the owner's waiver of WORKFLOW.md rule 8 for this row (2026-11-16); `npm install -S next@16.4.6`, the lock moved on the `next` family alone, the gate run once |
| 2026-12-01 | cross-spawn (under `cross-env`, `eslint` and `firebase-tools`, every copy dev) | 7.0.6 → 7.1.2 (published 2026-11-29) | command injection on Windows when spawning batch files (critical, GHSA-ghv9-86vm-4v8m, new that morning; range `>=7.0.0 <7.1.0`) | the retirement of the trade card's spec, 2026-12-01 — by the owner's waiver of WORKFLOW.md rule 8 for this row («aggiorniamolo in questa sessione se riesci»); `npm update cross-spawn`, the lock moved on that package alone (three lines), the gates run on it |
| 2026-12-02 | websocket-driver (with websocket-extensions 0.1.4 → 0.3.0; under `faye-websocket` → `@firebase/database`, the Realtime Database the app does not use) | 0.7.5 → 0.8.1 (published 2026-11-26, held at that version rather than the one-day-old 0.8.3) | one critical (GHSA-v36f-rjg3-3v46) and four high, new that day | the retirement of the accrued-interest spec, 2026-12-02 — by the owner's waiver of WORKFLOW.md rule 8 for these three rows («Aggiorno ora i tre curabili») |
| 2026-12-02 | ws (under `firebase-tools` and `storybook`, dev) | 8.21.3 → 8.23.1 (published 2026-11-27) | one high (GHSA-37g9-w4hg-h9qr) | the same session and waiver |
| 2026-12-02 | fast-xml-parser (with fast-xml-builder 1.3.1 → 1.3.2 and xml-naming 0.3.0 → 0.3.1; under `firebase-admin` → `@google-cloud/storage`, optional) | 5.12.0 → 5.12.1 (published 2026-11-13) | one moderate (GHSA-7cfw-w2rf-f3jc) | the same session and waiver |
| 2026-12-03 | websocket-driver (under `faye-websocket` → `@firebase/database`, the Realtime Database the app does not use) | 0.8.1 → 0.8.2 (published 2026-11-28, rather than the two-day-old 0.8.3) | memory exhaustion by small fragment frames (high, GHSA-j7r2-xppq-m353, new that day; range `<0.8.2`) | the retirement of the chosen instruments' spec, 2026-12-03 — by the owner's waiver of WORKFLOW.md rule 8 for this row; three lines of the lock, `npm ci`, the gates run on it |
| 2026-12-07 | websocket-driver (the same place) | 0.8.2 → 0.8.3 (published 2026-12-01) | a server crash on message data in the request's TCP chunk and memory exhaustion after a Close frame (two high, GHSA-mxfr-rg9v-vp3c and GHSA-pgmr-8h6h-x8vv, found on 2026-12-05; range `<0.8.3`) | the session of the period's risk-free rate, 2026-12-07 — by the owner's waiver of WORKFLOW.md rule 8 for this row; `npm update websocket-driver`, three lines of the lock, the gates run on it |
| 2026-12-14 | protobufjs (under `google-gax`, beneath `firebase-admin` → `@google-cloud/firestore` and `firebase-tools` → `@google-cloud/pubsub`) | 7.6.5 → 7.6.6 (published 2026-08-27) | unbounded recursion in `Any.fromObject` (moderate, GHSA-vr58-973w-rrxh) and a low (GHSA-85hq-9rm8-3w8q), new that day; range `<=7.6.5` | the implementation of the first steps' signal, 2026-12-14 — by the owner's waiver of WORKFLOW.md rule 8 for this row («se possibile fixiamolo ora»); `npm update protobufjs`, three lines of the lock (its postinstall held by npm's install-scripts gate, as before), the gates run on it |
| 2026-12-16 | semver (every copy in the tree: under `eslint-config-next`, `firebase-tools`, `jsonwebtoken` beneath `firebase-admin`, `sharp`) | 7.8.0 · 7.8.1 · 7.8.5 → 7.8.6 · 6.3.1 → 6.3.2 (both published 2026-11-02) | ReDoS in range parsing (moderate, GHSA-rfgr-cjwv-66j6, new that day; ranges `6.0.0 - 6.3.1` and `7.0.0 - 7.8.5`) | the session of the verdict's residual, 2026-12-16 — by the owner's waiver of WORKFLOW.md rule 8 for this row («Curalo ora, in deroga»); `npm update semver`, the lock moved on that package alone, the gates run on it |
| 2026-12-17 | vite (with rolldown 1.2.16 → 1.2.19 and its bindings, `@rolldown/pluginutils` 1.0.1 → 1.1.2; under `vitest` and Storybook, every copy dev) and postcss (8.5.26 → 8.5.35, published 2026-12-11, the newest inside `^8.5.14` (`npm update`), which meets vite's `^8.5.32`; also under Tailwind and Next, so the build reads it) | 8.3.5 → 8.3.8 (published 2026-11-11, the newest 8.3; 8.4 left to an upgrade session) | remote code execution through a network-exposed dev server (critical, GHSA-p4f5-76q4-ffq7, new that day; range `>=8.3.0 <8.3.7`) | the retirement of the yearly review card's spec, 2026-12-17 — by the owner's waiver of WORKFLOW.md rule 8 for this row («curiamolo adesso se riusciamo»); the lock moved with `--package-lock-only` (`package.json` unchanged; against § How an upgrade is done, which the move then followed: the six new `inBundle` rows dropped, `npm ci`, `npm ls --all` clean, Storybook built), the gates run on it |
| 2026-12-22 | papaparse (direct: the CSV of the expenses' import and of the exports) | 5.5.4 → 5.7.2 (published 2026-12-14; `package.json` `^5.7.2`) | high, GHSA-2m3w-6mh6-8j3w, new that day; range `<5.7.1` | the session of the 5.6 models, 2026-12-22 — by the owner's waiver of WORKFLOW.md rule 8 («risolviamoli in questa sessione»); the import's and the export's tests and the build run on it |
| 2026-12-22 | parse5 (under `cheerio`, which asks for `^7`: an override `cheerio → parse5 ^8.1.1` in `package.json`; jsdom's nested copy dropped, it reads the same one) | 7.3.0 → 8.1.1 (published 2026-11-07) | high, GHSA-wp8c-jm64-5g84, new that day; range `>=7.0.0 <8.1.1`; it carried the rows of `parse5-htmlparser2-tree-adapter` and `parse5-parser-stream` | the same session and waiver. parse5 8 is ESM-only and a Vercel Function never `require()`s one: checked on the build, where `cheerio` and `parse5` are bundled in the server's chunks and required by none (no entry in the routes' traces); the scrapers' tests run on it |
| 2026-12-23 | es-toolkit (under `recharts`, a PRODUCTION dependency) | 1.46.1 → 1.54.0 | code compiled from the options of `compat`'s `template` (high, GHSA-mc5p-3gj7-h877, new that day; range `>=1.26.0 <1.53.1`) | the session of the verdict's strip, 2026-12-23 — by the owner's waiver of WORKFLOW.md rule 8 («trattiamole in questa sessione per favore»); only the lock moved, the gates run on it |
| 2026-12-23 | hono (under `firebase-tools` → `@modelcontextprotocol/sdk` and `@hono/node-server`, dev CLI only) | 4.13.18 → 4.13.27 | an unchecked `Host` header in the AWS Lambda adapters (low, GHSA-fchq-xxfc-3c5m; range `<4.13.26`) | the same session and waiver; only the lock moved |
| 2026-12-31 | js-yaml (under `eslint` and `firebase-tools`, dev only) | 4.3.2 → 4.3.3 (published 2026-12-06) | high, GHSA-2xrw-5p2q-h55j, new that day | the session of the install tile, 2026-12-31 — by the owner's waiver of WORKFLOW.md rule 8 («Curalo ora»); `npm update js-yaml`, only the lock moved |
| 2026-12-31 | ws (under `firebase-tools` and `storybook`, dev only) | 8.23.1 → 8.23.4 (published 2026-12-18) | high, GHSA-rx28-c24h-x234, -w7p6-25gg-jppr, -8862-65x6-997w, -25qv-j4h4-x525 (range `<8.23.4`) | the same session, by the owner's waiver («Curalo ora»); `npm update ws`, only the lock moved |

## How an upgrade is done

- **Node 24 first** (`node -v`); then `npm ci`, and every server (emulators, `dev:e2e`, `dev:emulator`) stopped before
  each later `npm ci`.
- **One group at a time, one copy per green group** in the scratchpad (`after-group-N/package.json`, `package-lock.json`).
  A group is undone by copying the previous one back and `npm ci`, **never `git checkout`**: the lock holds the earlier
  groups' uncommitted work.
- **A direct dependency moves with `npm install -D|-S <pkg>@<exact>`** (`--save-exact` where the pin is exact, in its own
  command), a transitive one with `npm update <pkg>`, inside its parents' ranges. Never `--package-lock-only` (2026-12-17:
  a lock-only move of `vite` left `postcss` below vite's own range, with no error — `npm ls --all` is what says it), never
  `npm update` without an argument, never `firebase`, `firebase-admin`, `firebase-tools`, `eslint`, `eslint-config-next`,
  `storybook` past their major. `npm audit fix` never; its `--dry-run --json` is read once.
- **After each group, in order**: (1) the lock comparison: every moved version against the previous green group's lock
  (`.packages[k].version`), and each line one `npm explain` ties to the group, or the group stops; (2) the put-back: an
  entry whose version did not move gets its previous form, except the root entry `""`, which carries the new ranges; a
  new `inBundle` entry is dropped; (3) `npm ci` and
  `npm ls --all`; (4) the gate.
- **The gate**: `node -v`; `npx tsc --noEmit`; `npm run lint`; `TZ=Europe/Rome npx vitest run` and `TZ=UTC npx vitest run`;
  `npm run build`; `npm run perf:build`, `npm run perf:serve` in the background and `npm run perf:budget -- --dist=.next-perf --serve-url=http://localhost:3200`; `npm run build-storybook -- --quiet -o <scratchpad>/storybook-static`; the
  emulators restarted and seeded, :3100 free, `npx playwright test --project=desktop`. After the last group, the whole
  `npm run test:e2e`, and on the PR's Vercel preview an Admin route with no token answers 401, never 500. A red
  test among the known flakes of `doc/guide/e2e-suite.md` (§ The server and the full run) is re-run alone with
  `--repeat-each=3` and must be green there; a second red of the same test stops the session.
- **The acceptance filter**: walk `npm audit --json`'s `.vulnerabilities`; a row passes only when its `fixAvailable` is
  a major of `firebase`, `firebase-tools`, `eslint`, `eslint-config-next`, `@storybook/react-vite`,
  `eslint-plugin-storybook`, or the row is one of § Registro's last line. It must print nothing.
- **`jq` is not on the Windows machine**: there the comparison, the put-back and the filter are small node scripts; the
  `jq` lines are in `git show 7514812a:doc/ai/AI-00-dipendenze.md` (:192, :194, :206).

## Per-page blind spots

- **`next build` can fail on an advisory published an hour ago** (2026-11-16): Next 16.4 asks the registry at the end of
  every build and, when the build runs from an agent (no TTY), turns an open advisory on its own version into
  `SecurityFatalError` and exit 1 — after compiling everything (`node_modules/next/dist/lib/upgrade/nudge.js`). A
  second build within 5 minutes passes, a door meant for the owner's decision, not the agent's: the gate is red, the
  advisory goes to the owner through rule 8, and the cure is the upgrade.
- **The count rises while the lock does not change**: `npm audit` asks the registry, not the lock. An audit higher than
  the recorded one means advisories published in the meantime, not an undocumented `npm update`.
- **`fixAvailable: true` is not a fix inside the range**: read the versions. Rows also flip between `true` and a major
  from one audit to the next: `@typescript-eslint/{eslint-plugin,type-utils}` within one day (2026-11-01),
  `eslint-plugin-import` and `google-gax` read `true` on the morning of 2026-11-03 with the old lock, and on
  the final lock `eslint-plugin-import` changes from one run to the next (`true`, then a major of `eslint-config-next`,
  four runs in a row). The filter accepts them by name, not by flag.
- **An open-ended override is a door**: `minimatch >=10.2.1` goes to 11.0.4 under `npm audit fix`, with
  `firebase-tools` 15.33.0 → 15.34.2 (dry run of 2026-11-03: 85 package changes). Its output is not pure JSON: text lines
  come first.
- **`npm audit fix --dry-run` crashes on npm 10.9.2** («Cannot read properties of null (reading 'edgesOut')»); npm 11 runs it.
- **`node_modules` can lag the lock without a word** (2026-11-17): `npm audit` reads the lock, so the morning audit of
  the model portfolio's implementation session read «invariate» while this machine still ran Next 16.4.2 under a lock at 16.4.6 (the move of 2026-11-16 was
  made on another branch, and nothing reinstalled): every build stopped on `SecurityFatalError`. Since that day a
  session opens with `npm ci`, servers stopped, before the audit (WORKFLOW.md rule 8).
- **npm 11 prints `allow-scripts` warnings on `npm ci`** (2026-11-03): the install scripts of `esbuild`, `re2`,
  `protobufjs`, `@firebase/util`, `unrs-resolver` stay pending and are not run; every gate was green that way. Not
  approved: nothing asked for it.
- **A green suite says nothing about bundle growth**: `perf:budget` was red on `develop` from 2026-10-17 to 2026-11-03
  with every other gate green (doc/guide/velocita.md § Registro dei tetti alzati).
