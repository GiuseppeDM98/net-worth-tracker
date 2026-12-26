# Cashflow's expense dialogs on demand: the measure of 2026-12-26 (parent commit `378bbd19`)

The before and the after on the same machine, with the photograph's script (`misura.mjs`, copied unchanged from
`perf/misure/2026-12-25-d2bb00fe/`). `budget.txt` is the after (`meta.commit` of the JSON says `378bbd19` because
the branch was not committed yet). The «before» weight is in `perf/misure/2026-12-25-d2bb00fe/budget.txt`. `budget.txt` and
`tempi-4g-lento-esp-26.json` are of the final code, on a cold build. The first after-build of the session read 705,7 KB
gz and Auth 6206 ms: it still had a getter that made the React Compiler skip Tracciamento, so it was lighter than what
ships; the probe `tempi-4g-lento-senza-prefetch.json` was taken on that build.

```bash
npm run perf:build && npm run perf:budget -- --dist=.next-perf
npm run emulators && npm run e2e:seed:census && npm run perf:serve
node perf/misure/2026-12-26-378bbd19/misura.mjs --step=seed
node perf/misure/2026-12-26-378bbd19/misura.mjs --step=times --runs=3 --profiles=4g-lento --scenarios=primo --surfaces=cashflow,panoramica --label=esp-26
node perf/misure/2026-12-26-378bbd19/misura.mjs --step=unseed
```

| | Before | After |
| --- | --- | --- |
| `/dashboard/cashflow` initial JS (KB gz) | 806,6 | 715,9 |
| Ceiling | 807 | 731 |
| Hydrated / Auth, `4g-lento` (ms, median of 3) | 6707 | 6285 |
| Ready (ms) | 10293 | 10199 |
| JS KB transferred until ready | 1080 | 1061 |
| Panoramica, the control: auth / ready (ms) | 3656 / 4130 | 3693 / 4110 |

- **Auth is above the 5700 ms the plan asked for**: the bound was computed on the 6012 ms of 2026-12-05, and today's starting code, 134 commits later, starts at 6707. The gain (−422 ms) is what 91 KB gz less on this link should give.
- **The cause, measured** (`tempi-4g-lento-senza-prefetch.json`): the first after-build with `prefetch={false}` on
  `SceneLink`'s `<Link>` (a probe, then undone) read auth 5229 ms and ready 9198, against 6206 with it on: the shell's link prefetch shares
  the slow link with the page's own chunks (doc/guide/velocita.md, «Il prefetch dei link della shell»). The owner
  accepted the bound as missed on 2026-12-26.
- The JavaScript transferred until ready falls less than the weight because the prefetch fills the link before the
  first figure: 182 KB of other routes' code were in the first after-build's 1051 KB (869 with the prefetch off). The idle preload
  of the dialogs comes later and is not in that column.
