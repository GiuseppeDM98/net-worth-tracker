# Analisi answers from a page summary: the measure of 2026-12-29 (parent commit `93eebc0d`)

The before is the build of the parent commit, the after the final code on the working tree, before any commit: every file says
`commit: 93eebc0d`. Same machine, same evening (the after at 23:32, once nothing changed any more; a run of 20:21 on an earlier state read the same within 280 ms). `misura.mjs` is the copy of `perf/misure/2026-12-29-a8f999e9/` with one addition:
`--summary=stale|fresh` prepares Analisi's summary too.

```bash
npm run perf:build && npm run perf:budget -- --dist=.next-perf
npm run emulators && npm run e2e:seed:census && npm run perf:serve
node perf/misure/2026-12-29-93eebc0d/misura.mjs --step=seed
node perf/misure/2026-12-29-93eebc0d/misura.mjs --step=times --runs=3 --profiles=4g-lento,4g-buono --scenarios=primo,secondo --surfaces=analisi,panoramica --summary=stale --label=esp-33-stale    # then fresh
node perf/misure/2026-12-29-93eebc0d/misura.mjs --step=unseed
```

| Analisi, first visit, median of 3, ms | Photograph of 2026-12-05 | Before, this evening | Summary recomputed (`stale`) | Summary ready (`fresh`) | Bound |
| --- | --- | --- | --- | --- | --- |
| First figure, `4g-lento` | 16822 (Auth + 11806) | 18880 (Auth + 12402) | **6790** (Auth + 364) | **6777** (Auth + 411) | Auth + 2500 · Auth + 1500 |
| First figure, `4g-buono` | 6545 (Auth + 5111) | 6953 (Auth + 5442) | **1793** (Auth + 304) | **1770** (Auth + 289) | none · Auth + 900 |
| The page's own figures (`skeletonGone`), `4g-lento` | 16822 | 18880 | 15358 | 15112 | |
| The page's own figures, `4g-buono` | 6545 | 6953 | 5949 | 5952 | |
| Panoramica (control), first figure, `4g-lento` · `4g-buono` | 5262 on `4g-lento` | 4738 · 1408 | 4036 · 1363 | 4039 · 1361 | |

The gap from Auth to the first figure, run by run, and the request of the summary alone (`api[].ms`), ms:

| | Gap | Request |
| --- | --- | --- |
| `4g-lento`, stale | 463 · 410 · 354 | 192 · 203 · 182 |
| `4g-lento`, fresh | 425 · 411 · 446 | 211 · 214 · 198 |
| `4g-buono`, stale | 316 · 259 · 242 | 133 · 92 · 88 |
| `4g-buono`, fresh | 289 · 285 · 252 | 89 · 81 · 81 |

A recompute's `Server-Timing` on the emulators: `auth;dur=2.9, db;dur=62.5, compute;dur=32.6, total;dur=98.2, source;desc=recompute`. Layout
shift 0 in every run. The second visit never asks for the summary: 1073–1101 and 907–914.

**The before of this evening is slower than the machine is**: the control, which this change does not touch, read 4738 in it and
4036–4039 in the after, with four times the long tasks (815 against 193–206). So the page's own figures did NOT get three seconds
faster: nothing here makes them arrive sooner. The bounds are gaps inside one run, and hold against the photograph as well.

**Weight** (`budget-prima.txt`, `budget.txt`): Analisi 668,9 → 668,0 KB gz; from −1,0 to +1,3 on the pages, for the reads that went
unanswered (`readList`, `keepHeldList`, the header's line). One ceiling raised, Allocazione by 2 KB, asked of the owner (doc/guide/velocita.md § Registro dei tetti alzati). `mobile:budget` green, no entry moved.

**What this does not measure**: production's network and its real distance from Firestore; an account with many years of rows, whose summary still reads two.
