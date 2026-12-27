# Storico and FIRE draw their charts on demand: the measure of 2026-12-26 (parent commit `fc39c279`)

The before and the after on the same machine, in the same evening, with the photograph's script (`misura.mjs`, copied unchanged
from `perf/misure/2026-12-26-2e26e33e/`). `budget-prima.txt` and `budget.txt` are the weights of the parent commit and of the
charts on demand, `tempi-*` the times, `census-render-mount-*` the components rendered when the two pages mount (a `--profile --no-mangling` build).

```bash
npm run perf:build && npm run perf:budget -- --dist=.next-perf --top=40
npm run emulators && npm run e2e:seed:census && npm run perf:serve
node perf/misure/2026-12-26-fc39c279/misura.mjs --step=seed
node perf/misure/2026-12-26-fc39c279/misura.mjs --step=times --runs=3 --profiles=4g-lento,desktop --scenarios=primo,secondo --surfaces=storico,fire,panoramica --label=prima   # then dopo
npm run perf:build -- --profile --no-mangling && npm run perf:serve
npm run perf:census -- --runs=3 --email=census@example.com --scenario=mount --route=history,fire-simulations
node perf/misure/2026-12-26-fc39c279/misura.mjs --step=unseed
npm run perf:build && npm run perf:serve && npm run mobile:census -- --email=census@example.com && npm run mobile:budget
```

| Route (initial JS, KB gz) | Before | After | Ceiling |
| --- | --- | --- | --- |
| `/dashboard/history` | 763,5 | 646,9 | 779 → 660 |
| `/dashboard/fire-simulations` | 749,4 | 635,1 | 751 → 648 |
| `/dashboard/analisi` | 665,4 | 667,1 | 667 → 668 |
| `/dashboard/primi-passi` | 574,0 | 575,2 | 574 → 576 |

The other dashboard routes gain about 1,2 KB with no code of their own (one more shared chunk, 22 → 23; Cashflow 2,3, two more), none over
its ceiling (Rendimenti exactly on it).
The spec expected ≥ 140 KB a page from the 146,8 of `composizione.txt`, a share of the page's gzip in proportion to the analyzer's
sizes; the recharts chunk weighs 92,3, and nothing of the library is left in either first load.

| Median of 3, ms | Before | After |
| --- | --- | --- |
| `4g-lento`, first access — Storico, Auth / ready | 6754 / 17824 | 6066 / 17473 |
| `4g-lento`, first access — FIRE, Auth / ready | 6702 / 12361 | 6014 / 12130 |
| the same, JavaScript transferred until ready, KB — Storico / FIRE | 1096 / 1092 | 1129 / 1121 |
| `4g-lento`, first access — Panoramica, the control | 3582 / 3993 | 3629 / 4038 |
| `4g-lento`, second access — Storico / FIRE, ready | 1324 / 1037 | 1233 / 903 |
| `desktop`, first access — Storico / FIRE, ready | 1660 / 797 | 1622 / 763 |
| Components rendered at mount — Storico / FIRE | 14457 / 3252 | 6350 / 3189 |

On `4g-lento`, first access, the chart was in the DOM in the same frame as the first figure or the one after (four runs, a
throwaway probe, not kept): its chunk had landed by about 7,5 s, the figures come at 17,4 and 12,0. The Panoramica's transferred JavaScript has
two states, before and after alike (a prefetch that falls inside the window or not). `mobile:budget` green, 63 measures, no entry moved.

The times and the counts were taken before one last change, `ifOverflow="visible"` on the note markers: the measured account has no noted
month, so that code never ran there. `budget.txt` is the build of the
charts on demand alone; `budget-finale.txt` the one merged on 2026-12-27, with «Riprova» and the sentences on an income below zero: Storico 647,0, FIRE 636,1, Analisi 668,1, Rendimenti 671,0.
