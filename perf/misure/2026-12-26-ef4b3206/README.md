# Impostazioni loads the tab it shows: the measure of 2026-12-26 (parent commit `ef4b3206`)

The before and the after on the same machine, with the photograph's script (`misura.mjs`, copied unchanged from
`perf/misure/2026-12-26-378bbd19/`). `budget-prima.txt` and `budget.txt` are the weights of the parent commit and of
the final code, cold builds; `tempi-4g-lento-prima.json` and `tempi-4g-lento-esp-27.json` the times of the same two
(`meta.commit` of the second says `ef4b3206` because the branch was not committed yet).

```bash
npm run perf:build && npm run perf:budget -- --dist=.next-perf
npm run emulators && npm run e2e:seed:census && npm run perf:serve
node perf/misure/2026-12-26-ef4b3206/misura.mjs --step=seed
node perf/misure/2026-12-26-ef4b3206/misura.mjs --step=times --runs=3 --profiles=4g-lento --scenarios=primo --surfaces=impostazioni,panoramica --label=esp-27
node perf/misure/2026-12-26-ef4b3206/misura.mjs --step=unseed
```

| | Before | After |
| --- | --- | --- |
| `/dashboard/settings` initial JS (KB gz) | 734,6 | 602,9 |
| Ceiling | 736 | 615 |
| Hydrated / Auth, `4g-lento` (ms, median of 3) | 6625 | 5599 |
| Ready (ms) | 7529 | 6558 |
| Panoramica, the control: hydrated (ms) | 3686 | 3624 |

- **The five tabs are five `import()` targets**, unlike a page's dialogs: with one target for all, two routes went over
  their ceiling (Assistente 771,1 against 771, Primi passi 574,4 against 574; `budget-un-import.txt`) and none of those routes was lighter. With five, Hall
  of Fame grows 1,1 KB gz and Rendimenti 0,9 with no code of their own, both under their ceiling.
- The plan expected ≈ 590 KB and ≈ 4470 ms; it was written when the route started at 741,9 and 5480 ms. The gain
  (131,7 KB, about 1 s) is the expected one, the absolute figures are not.
