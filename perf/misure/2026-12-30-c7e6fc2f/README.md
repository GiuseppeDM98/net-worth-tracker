# The Panoramica with its figures in the HTML: the measure of 2026-12-30 (parent commit `c7e6fc2f`)

The before is the build of the parent commit, the after the code on the working tree before any commit: every `tempi-*.json` says
`commit: c7e6fc2f`. Same machine, same day three hours apart, nothing else running. `misura.mjs` is the copy of `perf/misure/2026-12-30-09c6ec61/` with
three additions: after the login it waits for the session cookie, with `--wait-active-cookie` for the active account's too (a build before
this one never writes it), and `/api/auth/session` is a class of its own, or it would count as a read of the page.

```bash
npm run perf:build && npm run perf:serve        # in the background
npm run perf:budget -- --dist=.next-perf --serve-url=http://localhost:3200
npm run e2e:seed:census
npm run perf:bench -- --email=census@example.com --runs=5 --warm-only   # bench-esp-36-*.json
node perf/misure/2026-12-30-c7e6fc2f/misura.mjs --step=seed
node perf/misure/2026-12-30-c7e6fc2f/misura.mjs --step=times --runs=3 --profiles=desktop,4g-lento,4g-buono --scenarios=primo,secondo --surfaces=panoramica,patrimonio --label=esp-36-prima   # then esp-36-dopo --wait-active-cookie
node perf/misure/2026-12-30-c7e6fc2f/misura.mjs --step=unseed
```

Medians of 3, ms from navigationStart, before → after.

| Panoramica | Before → after | Bound |
| --- | --- | --- |
| First figure, first access, `4g-lento` | 4055 → **1193** | 1500 |
| First figure, second access, `4g-lento` | 931 → **522** | 800 |
| First figure, first access, `4g-buono` | 1352 → **614** | 700 |
| First figure, second access, `4g-buono` | 550 → 214 | |
| First figure, desktop, first / second access | 203 / 103 → **54 / 50** | 183 |
| First paint (the shell), `4g-lento`, first access | 916 → 928 | 1000 |
| First paint, desktop, first / second access | 48 / 56 → 68 / 60 | |
| First paint, `4g-buono`, second access | 212 → 196 | |
| The whole page (`skeletonGone`), `4g-lento`, first access | 4055 → 3875 | 5262 |
| The whole page, second access, `4g-lento` / `4g-buono` / desktop | 931 / 550 / 103 → 750 / 551 / 116 | |
| Calls to `/api` by the page | 1 → 0 | 0 |
| An arrival inside the app (`perf:bench` warm, 5 runs) | 63 → 66 | + 10% |

A first figure read before the first paint (desktop) is in the document already: the eye has it at the paint.

The control, Patrimonio, first access: 7602 → 7638 on `4g-lento`, 2173 → 2255 on `4g-buono`. Its second access moved on `4g-lento` alone, 1097 → 755, on three scattered
readings of the before (1097, 784, 1806); the Panoramica's do not overlap there (816 to 991 before, 325 to 523 after). On this page the mark `auth` is no longer Auth's: the wait
leaves when the stage arrives.

**Weight** (`budget-prima.txt`, `budget-dopo.txt`; `budget-dopo-senza-use-offline.txt` is the same branch with the option off): `/dashboard` 468,6 → 471,4 KB gz, 0,7 of them the router's wait for the network (`experimental.useOffline`), which raised two other
ceilings (doc/guide/velocita.md § Registro). `mobile:census` then `mobile:budget` green, 63
measures (`mobile-budget.txt`).

**What this does not measure**: the emulators answer the server's read in a millisecond and never start cold. Read in
production on 2026-12-30, on the demo account, from the same machine: the first byte (the shell) at 21 to 24 ms always; the document whole,
figures included, in 145 ms warm (median of 6: 96 to 200) and in 2241 ms at the first request after sixteen idle minutes (one reading; 147,
231 and 133 right after).
