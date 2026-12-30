# Storico answers from a page summary: the measure of 2026-12-29 (parent commit `a8f999e9`)

The before and the after on the same machine, the same day, cold builds on both sides. Every file says `commit: a8f999e9`:
the after was measured on the working tree, before any commit. `misura.mjs` is the copy of
`perf/misure/2026-12-28-20744f68/` with one addition, `--summary=stale|fresh`: the stored summary is deleted before every run
(the server recomputes it) or written by a first request before the runs. It also waits up to 90 s for `skeletonGone`.

```bash
npm run perf:build && npm run perf:budget -- --dist=.next-perf
npm run emulators && npm run e2e:seed:census && npm run perf:serve
node perf/misure/2026-12-29-a8f999e9/misura.mjs --step=seed
node perf/misure/2026-12-29-a8f999e9/misura.mjs --step=times --runs=3 --profiles=4g-lento,4g-buono --scenarios=primo --surfaces=storico,panoramica --summary=stale --label=esp-32-stale    # then fresh
node perf/misure/2026-12-29-a8f999e9/misura.mjs --step=unseed
```

| Storico, first visit, median of 3, ms | Before | Summary recomputed (`stale`) | Summary ready (`fresh`) | Bound |
| --- | --- | --- | --- | --- |
| First figure, `4g-lento` | 17610 | **6583** (Auth + 338) | **6656** (Auth + 306) | Auth + 4000 · Auth + 1500 |
| First figure, `4g-buono` | 7301 | **1644** (Auth + 268) | **1695** (Auth + 300) | none · Auth + 900 |
| The page's own figures (`skeletonGone`), `4g-lento` | 17610 | 17330 | 17405 | 19285 + 300 (the photograph of 2026-12-05) |
| The page's own figures, `4g-buono` | 7301 | 7455 | 7177 | 8330 + 300 |
| Panoramica (control), first figure, `4g-lento` · `4g-buono` | 4048 · 1327 | 4142 · 1382 | 4021 · 1364 | |

Layout shift of Storico: 0 in every run. Initial JS of `/dashboard/history`: 647,5 → 648,8 KB gz (ceiling 660). `mobile:budget` green on
the 63 entries, none widened. A recompute's `Server-Timing` on the emulators, `4g-lento`:
`auth;dur=1.8, db;dur=71.1, compute;dur=21.6, total;dur=94.6, source;desc=recompute`.

**The files**: `*-prima` is the build of the parent commit; `*-stale` and `*-fresh` the final code; `*-primo-giro` the first version of the
same day, before the corrections of the independent reading, with the second visit too (`secondo`: no request of the summary). In that
round `4g-buono`, `fresh`, read `skeletonGone` 7799 (7046, 7799, 8154), 498 over the before of the day, and the second visit, which never
asks for the summary, slowed in the same run (1004 → 1574): measured again with 7 runs it read 7148
(`*-fresh-primo-giro-7.json`). The final files, at rest, read 7177.

**A run thrown away**: the first measure of the final code read twice the browser's work on Storico (long tasks 6,6–12 s against 3,9; its files were not kept) because
a dozen tabs of the owner's browsers were at full CPU after the network had dropped. Panoramica, which asks little of the CPU, did not
show it: a control that is light does not prove the machine at rest.

**What this does not measure**: the first figure in production, network included (only the server's own time was read there, the same day on the
demo account, by `Server-Timing`: 242 ms to recompute, 23 and 46 once ready), and an account with
many years of pension contributions, for which the month of each is now computed once (180 contributions over 60 months were
42.000 conversions, 150 ms on this machine).
