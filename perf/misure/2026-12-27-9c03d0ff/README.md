# Compravendita opens without waiting for the whole cashflow: the measure of 2026-12-27 (parent commit `9c03d0ff`)

The before and the after on the same machine, the same day, with the photograph's script (`misura.mjs`, copied unchanged
from `perf/misure/2026-12-26-fc39c279/`). `budget-prima.txt` and `budget.txt` are the weights of the parent commit and of
the change (before its ceiling was raised: the after reads red on Compravendita by 0,2 KB), `tempi-*` the times.

```bash
npm run perf:build && npm run perf:budget -- --dist=.next-perf --top=40
npm run emulators && npm run e2e:seed:census && npm run perf:serve
node perf/misure/2026-12-27-9c03d0ff/misura.mjs --step=seed
node perf/misure/2026-12-27-9c03d0ff/misura.mjs --step=times --runs=3 --profiles=4g-lento,4g-buono --scenarios=primo --surfaces=compravendita,patrimonio --label=dopo    # then prima, on the parent commit
node perf/misure/2026-12-27-9c03d0ff/misura.mjs --step=unseed
```

`senza-prefetch` is a probe, not a change: the after with `prefetch={false}` on `components/layout/SceneLink.tsx`,
built in a copy of the repo.

| Median of 3, ms (ready) | Photograph (2026-12-05) | Before | After | Bound of the spec |
| --- | --- | --- | --- | --- |
| Compravendita, `4g-lento` | 15527 | 14248 | **12017** (probe without link prefetch: 10748) | ≤ 9500, **missed** |
| Compravendita, `4g-buono` | 4773 | 4834 | **3099** | ≤ 3300 |
| Patrimonio (control), `4g-lento` | 8594 | 8160 | 8057 | |
| Patrimonio (control), `4g-buono` | 2376 | 2434 | 2424 | |

Initial JS of `/dashboard/assets/compravendita`: 606,9 → 607,2 KB gz (ceiling 607 → 608).

**Why `4g-lento` misses the bound** (likely, not measured read by read): the five reads travel on one Firestore
channel, so the four that gate the page do not arrive well before the expenses. In a separate throttled walk the expenses were already in by the time the second
screen was answered, so «Leggo i movimenti…» was not seen on this volume; it was seen with the expense read delayed on
purpose. The links' prefetch accounts for about 1,3 s. The owner kept the change on 2026-12-27.
