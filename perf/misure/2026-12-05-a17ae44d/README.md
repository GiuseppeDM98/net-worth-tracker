# The speed photograph of 2026-12-05 (commit `a17ae44d`)

The «before» of the Velocità specs of `doc/esperienza/` (README § 2 and § 6 there). Taken in one
session on one machine, nothing else running: page by page the weight of the first load and the
time to the first screen, what weighs inside each page, the second access with the persisted
cache, and everything again with the network and the CPU slowed down.

**Read the times as ratios, not as absolutes**: they are comparable only on the same machine in the
same session (doc/guide/velocita.md § on baselines, ±10%). A spec that quotes a time from here
re-measures its own «before» on the parent commit, then its «after», with the same commands. The
weights (KB gz) are deterministic within a few tenths across machines.

## What was measured, and how to take it again

Account: the census fixture `census@example.com` (invented, `npm run e2e:seed:census`) **plus 1 518
invented expense rows** over 46 past months, added by `misura.mjs --step=seed` and removed by
`--step=unseed`, so the pages that read the whole collection weigh as on a lived-in account. Never
the mirror: nothing here is anybody's data. The server runs without `.env.local` and the Assistente
is never opened: no model can be called.

From the repo root, Git Bash, ports 3200/8080/9099 free (`node ~/.claude/processi-collaudo.mjs`
counts zero), every service started detached as WORKFLOW.md § 3 says:

```bash
npm run perf:build -- --analyze                                 # 1 min 25 s here; the analyzer snapshot lands in .next-perf/diagnostics/analyze
npm run perf:budget -- --dist=.next-perf --top=40               # → budget.txt
node perf/misure/2026-12-05-a17ae44d/composizione.mjs           # → composizione.json, composizione.txt
npm run emulators                                               # detached
npm run perf:serve                                              # detached, :3200 (poll localhost, not 127.0.0.1)
node perf/misure/2026-12-05-a17ae44d/misura.mjs --step=weights  # → pesi.json
npm run mobile:census -- --email=census@example.com             # seeds the fixture and its Hall of Fame (day 5 … second-to-last of the month)
npm run mobile:budget                                           # → mobile-budget.txt
node perf/misure/2026-12-05-a17ae44d/misura.mjs --step=seed     # the invented volume
npm run perf:bench -- --runs=3 --email=census@example.com                        # → bench-cold-warm.json (copy of perf/last-run.json)
npm run perf:bench -- --runs=3 --email=census@example.com --revisit --cold-only  # → bench-revisit.json
npm run perf:bench -- --runs=3 --email=census@example.com --mobile               # → bench-mobile.json
node perf/misure/2026-12-05-a17ae44d/misura.mjs --step=times --runs=3            # → tempi-desktop.json, tempi-4g-lento.json, tempi-4g-buono.json (28 min)
# stop perf:serve by PID, then:
npm run perf:build -- --profile --no-mangling
npm run perf:serve
npm run perf:census -- --runs=5 --email=census@example.com                       # → census-render-interazioni.json
npm run perf:census -- --runs=3 --email=census@example.com --scenario=mount,nav --route=dashboard,assets,cashflow,analisi,performance,history,hall-of-fame,allocation,fire-simulations,pension,settings   # → census-render-mount.json
node perf/misure/2026-12-05-a17ae44d/misura.mjs --step=unseed
# export the emulators (POST :4400/_admin/export), stop everything by PID, npm run perf:build again (a --profile build must not stay behind)
```

`misura.mjs` takes `--surfaces=`, `--profiles=`, `--scenarios=`, `--runs=`, `--label=` and `--out=`:
a spec re-measures only its own surfaces, into its own folder.

### The throttling, declared

| Profile | Viewport | CPU | Network |
|---|---|---|---|
| `desktop` | 1440×900 | 1× | unthrottled |
| `4g-lento` — a mid-range phone, Lighthouse's mobile profile | 390×844, touch | 4× slower | 1.6 Mbps down · 750 kbps up · 150 ms per request |
| `4g-buono` — the same phone on a good connection | 390×844, touch | 4× slower | 9 Mbps down · 1.5 Mbps up · 60 ms per request |

CDP `Emulation.setCPUThrottlingRate` and `Network.emulateNetworkConditions`, applied after the
sign-in and before the measured navigation. The throttle also slows the calls to the Firestore and
Auth emulators, which stand in for production's round trips.

### The two scenarios

- **`primo` — first access.** A new browser context signs in (unthrottled), then every IndexedDB
  store but Firebase Auth's is deleted and the HTTP cache is emptied; the measured navigation
  downloads everything and reads everything. This is the first visit on a device, and every visit
  after a deploy for the JavaScript. The public pages (`/`, `/login`, `/register`) are measured
  signed out, in a context that has never seen the site. `npm run perf:bench`'s «cold» is NOT this:
  it signs in in the same context, so the shared chunks are already in the HTTP cache.
- **`secondo` — second access.** One context signs in, opens every signed-in surface once (waiting
  2.5 s on each so the persister writes), then reloads each one under the throttle: HTTP cache
  warm, the persisted React Query record whole (20–32 queries, ~1 470 KB of JSON), Firestore's
  local cache present. The ID token is minutes old: a return hours later adds a token refresh that
  this does not measure.

### The marks (ms from navigationStart, medians of 3)

`fcp` first contentful paint (the prerendered shell) · `hydrated` React attached to the page's
heading or form (it answers a tap) · `auth` Firebase Auth resolved: `ProtectedRoute`'s skeleton
«Verifica dell'accesso» left `main` · `data` the first euro figure inside `main` · `verdict` the
page's verdict section has text · `skeletonGone` no skeleton left · `ready` what the surface waits
for (`data` on a page with figures, `calm` on a guided path and on Impostazioni, `hydrated` on a
public page).

## The weights

Initial JavaScript per surface, KB gz (zlib, as `perf:budget`), from the HTML the server sends —
the routes rendered on request included (Consulente has no prerendered HTML and no ceiling). Every
page also loads 38.5 KB gz of CSS and preloads 51.2 KB of fonts. The chunks every dashboard page
shares are 538.5 KB gz (23 chunks); the ones EVERY page shares, public ones included, 464.1 KB gz
(15 chunks).

| Surface | JS gz KB | chunks |
|---|---|---|
| landing | 526.9 | 21 |
| login | 479.1 | 17 |
| register | 480.4 | 17 |
| panoramica | 639.7 | 33 |
| patrimonio | 765.4 | 41 |
| cashflow | 800.9 | 41 |
| analisi | 661.7 | 33 |
| rendimenti | 661.7 | 33 |
| storico | 784.3 | 36 |
| hall-of-fame | 628.1 | 32 |
| allocazione | 617.6 | 29 |
| accumulo | 617.6 | 29 |
| fire | 747.2 | 34 |
| previdenza | 609.1 | 30 |
| impostazioni | 741.9 | 35 |
| piano | 687 | 36 |
| consulente | 714.6 | 33 |
| compravendita | 604.3 | 30 |
| assistente | 764.8 | 38 |

**`perf:budget` is red at this commit** on five routes (budget.txt): `/dashboard/settings` 741.9
over 730, `/dashboard/allocation/piano` 687 over 686, `/dashboard/assets` 765.4 over 765,
`/dashboard/assets/compravendita` 604.3 over 602, `/login` 479.1 over 479. Same table with and
without `--analyze`. **`mobile:budget` is red** on `patrimonio-andamento` at the three viewports
and on `cashflow-budget` at 390 by one hundredth (mobile-budget.txt).

### What sits inside the first load

Families of packages and app folders, KB gz at once, from Next's own analyzer (`composizione.mjs`;
per family an estimate, exact in total — `composizione.txt` has every route).

| Family | /login | /dashboard | /dashboard/assets | /dashboard/cashflow | /dashboard/history | /dashboard/settings | /dashboard/pension |
|---|---|---|---|---|---|---|---|
| firebase (firestore) | 103.5 | 100.6 | 100.5 | 99.8 | 94.5 | 100.4 | 100.2 |
| firebase (auth) | 22.2 | 21.5 | 21.5 | 21.4 | 20.2 | 21.5 | 21.5 |
| firebase (app, util, component, logger) | 8.4 | 8.2 | 8.2 | 8.1 | 7.7 | 8.2 | 8.1 |
| framer-motion | 57.1 | 57.5 | 57.5 | 57.1 | 54.1 | 57.5 | 57.3 |
| npm: re2js | 41.2 | 40 | 40 | 39.8 | 37.6 | 40 | 39.9 |
| react + react-dom + scheduler | 71.6 | 69.5 | 69.5 | 69 | 65.3 | 69.4 | 69.3 |
| next (client runtime) | 90.9 | 88.3 | 88.3 | 87.7 | 83 | 88.2 | 88 |
| @tanstack (query, persist) | 11.6 | 15.3 | 15.3 | 15.2 | 14.4 | 15.3 | 15.3 |
| radix-ui | 5.2 | 24.6 | 35 | 34.7 | 34.6 | 36.2 | 24.5 |
| floating-ui (radix popper) | 0 | 8 | 8 | 8 | 7.6 | 8 | 8 |
| date-fns | 0 | 5.1 | 5.1 | 6.8 | 4.8 | 4.4 | 5.1 |
| date-fns/locale | 0 | 4.4 | 4.4 | 4.3 | 4.1 | 4.4 | 4.4 |
| papaparse | 0 | 0 | 0 | 0 | 0 | 6.1 | 0 |
| recharts (+ d3, victory-vendor, redux) | 0 | 0 | 0 | 0 | 146.8 | 0 | 0 |
| zod | 0 | 0 | 32.9 | 32.7 | 0 | 32.8 | 0 |
| lucide-react | 2.1 | 6.3 | 8.9 | 10.7 | 6.8 | 8.4 | 6.5 |
| npm: tailwind-merge | 7.6 | 7.4 | 7.4 | 7.4 | 7 | 7.4 | 7.4 |
| sonner, vaul, cmdk | 8.4 | 15.7 | 15.7 | 19.5 | 14.7 | 15.7 | 8.1 |
| app code (all folders) | 45.7 | 155.6 | 224.7 | 237.3 | 169.3 | 195.3 | 133.8 |
| TOTAL initial | 479.2 | 639.6 | 765.3 | 800.9 | 784 | 741.6 | 609 |

## The times

Each cell: `fcp / auth / ready` in ms (`hydrated` in place of `auth` on a public page).

| Surface | desktop first | desktop second | 4g-buono first | 4g-buono second | 4g-lento first | 4g-lento second |
|---|---|---|---|---|---|---|
| landing | 32 / 167 / 167 | — | 308 / 1531 / 1531 | — | 884 / 4294 / 4294 | — |
| login | 52 / 130 / 130 | — | 364 / 1111 / 1111 | — | 948 / 3762 / 3762 | — |
| register | 52 / 124 / 124 | — | 364 / 1127 / 1127 | — | 960 / 3756 / 3756 | — |
| panoramica | 52 / 123 / 183 | 68 / 182 / 182 | 328 / 1327 / 1547 | 204 / 630 / 630 | 924 / 4879 / 5262 | 360 / 1005 / 1005 |
| patrimonio | 48 / 158 / 405 | 72 / 204 / 204 | 340 / 1457 / 2376 | 204 / 642 / 642 | 908 / 5702 / 8594 | 328 / 929 / 929 |
| cashflow | 48 / 167 / 591 | 76 / 237 / 237 | 336 / 1615 / 3632 | 216 / 770 / 770 | 924 / 6012 / 10770 | 384 / 1174 / 1174 |
| analisi | 52 / 128 / 1019 | 80 / 260 / 260 | 340 / 1434 / 6545 | 188 / 918 / 918 | 916 / 5016 / 16822 | 356 / 1247 / 1247 |
| rendimenti | 48 / 127 / 482 | 60 / 208 / 208 | 336 / 1420 / 3172 | 204 / 686 / 686 | 908 / 5081 / 10270 | 388 / 1074 / 1074 |
| storico | 52 / 144 / 1524 | 68 / 376 / 376 | 340 / 1448 / 8330 | 220 / 1176 / 1176 | 912 / 5824 / 19285 | 344 / 1583 / 1583 |
| hall-of-fame | 48 / 116 / 318 | 60 / 156 / 156 | 332 / 1327 / 1902 | 204 / 638 / 638 | 916 / 4787 / 6269 | 384 / 967 / 967 |
| allocazione | 52 / 114 / 390 | 76 / 220 / 220 | 332 / 1325 / 1929 | 208 / 648 / 648 | 912 / 4741 / 6001 | 356 / 914 / 914 |
| accumulo | 48 / 115 / 335 | 76 / 190 / 190 | 336 / 1321 / 1779 | 216 / 659 / 659 | 908 / 4707 / 5683 | 324 / 945 / 945 |
| fire | 52 / 134 / 703 | 68 / 235 / 235 | 340 / 1421 / 4704 | 212 / 813 / 813 | 920 / 5538 / 13717 | 368 / 1204 / 1204 |
| previdenza | 48 / 115 / 389 | 60 / 186 / 186 | 344 / 1262 / 2551 | 220 / 703 / 703 | 916 / 4653 / 8918 | 324 / 1011 / 1011 |
| impostazioni | 56 / 134 / 335 | 68 / 171 / 171 | 340 / 1501 / 2130 | 228 / 644 / 644 | 912 / 5480 / 6603 | 328 / 922 / 922 |
| piano | 52 / 132 / 338 | 76 / 170 / 335 | 324 / 1340 / 1958 | 216 / 616 / 1093 | 900 / 5204 / 6404 | 368 / 881 / 2152 |
| consulente | 60 / 142 / 327 | 80 / 175 / 302 | 332 / 1408 / 1857 | 196 / 602 / 981 | 912 / 5318 / 6301 | 368 / 910 / 1571 |
| compravendita | 48 / 106 / 950 | 60 / 156 / 156 | 332 / 1247 / 4773 | 228 / 607 / 607 | 920 / 4597 / 15527 | 364 / 855 / 855 |

| Surface | long tasks ms (4g-lento first / second) | JS KB transferred until ready / in all (4g-lento first) | Firestore requests (first) | API calls |
|---|---|---|---|---|
| landing | 682 / — | 225.3 / 544.5 | 0 | 0 |
| login | 346 / — | 207.3 / 475.5 | 0 | 0 |
| register | 363 / — | 210.9 / 475.5 | 0 | 0 |
| panoramica | 380 / 454 | 300.9 / 852 | 3 | 1 |
| patrimonio | 571 / 455 | 911.5 / 1213.7 | 4 | 1 |
| cashflow | 1248 / 1015 | 1114 / 1277.6 | 3 | 0 |
| analisi | 3556 / 996 | 1110.2 / 1245 | 3 | 0 |
| rendimenti | 687 / 498 | 978.9 / 1394.1 | 4 | 8 |
| storico | 4230 / 1171 | 1224 / 1224 | 3 | 0 |
| hall-of-fame | 528 / 430 | 614.1 / 1028.7 | 3 | 0 |
| allocazione | 634 / 464 | 593.3 / 954.7 | 3 | 0 |
| accumulo | 436 / 440 | 584.4 / 930.1 | 4 | 0 |
| fire | 2007 / 601 | 1199.4 / 1322.5 | 4 | 0 |
| previdenza | 444 / 446 | 931.7 / 1107.9 | 3 | 0 |
| impostazioni | 573 / 435 | 638.6 / 1114 | 3 | 0 |
| piano | 389 / 439 | 619.1 / 1057.4 | 4 | 0 |
| consulente | 327 / 381 | 615.6 / 996.7 | 3 | 0 |
| compravendita | 2133 / 534 | 1069.7 / 1069.7 | 3 | 0 |

`npm run perf:bench` on the same account, for continuity with the baselines of doc/guide/velocita.md
(its «cold» keeps the HTTP cache of the sign-in; no network throttle): bench-cold-warm.json,
bench-revisit.json, bench-mobile.json (CPU 4×).

## The render census

`census-render-interazioni.json` (per keystroke / tab switch) and `census-render-mount.json` (per
page mount and per navigation), on a `--profile --no-mangling` build. The mount of Storico renders
10 268 components (373 ms of render: `DotItem` ×1 880, `NoteDot` ×1 880); FIRE 3 119, Cashflow
2 357, Patrimonio 2 212, Analisi 2 064; a tab switch 190; a keystroke in Impostazioni 32, in
Allocazione 116. Two scenarios did not run on the fixture and have no figure: `expense` (0 runs)
and `mount:/dashboard/settings` (0 runs).

## The A/B on the links' prefetch

`ab-prefetch/tempi-4g-lento-A.json` (the build as it stands) and `ab-prefetch/tempi-4g-lento-B.json`
(the same commit with ONE token changed: `prefetch={false}` on the `<Link>` of
`components/layout/SceneLink.tsx`, rebuilt with `perf:build`), same machine, same hour, same seed,
profile `4g-lento` at 390, scenario `primo`, medians of 3. At 390 the links in view are the three
of the bottom pill. Taken with `misura.mjs --step=times --profiles=4g-lento --scenarios=primo
--surfaces=fire,cashflow,rendimenti,previdenza,storico,compravendita --out=…/ab-prefetch --label=A|B`.

| surface | Auth A → B | figure in view A → B | gain | JS transferred A → B (KB) |
| --- | --- | --- | --- | --- |
| cashflow | 5899 → 5901 | 10304 → 9258 | −1046 | 1277.6 → 1067.0 |
| rendimenti | 4968 → 4977 | 9863 → 7256 | −2607 | 1394.1 → 815.0 |
| storico | 5698 → 5704 | 18142 → 15926 | −2216 | 1224.0 → 782.3 |
| fire | 5412 → 5451 | 13223 → 10938 | −2285 | 1322.5 → 898.7 |
| previdenza | 4618 → 4620 | 8713 → 6232 | −2481 | 1107.9 → 691.4 |
| compravendita | 4577 → 4569 | 14798 → 12419 | −2379 | 1069.7 → 596.0 |

Auth does not move (the prefetch starts after hydration); the figure arrives 1.0–2.6 s earlier
because 210–580 KB of other routes' code no longer share a 1.6 Mbps link with the page's own reads.
The spread between runs is under 150 ms in every cell but one (rendimenti A, first run 16856).
Arm B is a probe, not a design: it never prefetches, so the NEXT page pays its code at the tap.

## What this does not measure

- The emulators answer in about a millisecond and skip the token's signature check: the throttle
  puts a latency back on every request, but a production round trip to Firestore (`eur3`) and a
  cold function (`fra1`) are not here.
- A return after hours (a token refresh before the first server call).
- A visit after a deploy with the persisted cache still valid (chunks new, record present): it sits
  between the two scenarios.
- The tabs behind a route's default one, except Allocazione › Accumulo.
- The Assistente (never opened: weight only).
