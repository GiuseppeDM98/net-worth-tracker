# Patrimonio prints its verdict after two reads: the measure of 2026-12-28 (parent commit `20744f68`)

The before and the after on the same machine, the same day, cold builds on both sides. All three sets of files
say `commit: 20744f68`: the after and the discarded version were measured on the working tree, before any commit. `misura.mjs` is the copy of
`perf/misure/2026-12-27-9c03d0ff/` with one addition: after the first figure it waits for `skeletonGone` (where a
skeleton was drawn), because the tiles now land later than the figure; `ready` stays the first figure.
The wait was there from the before on; its condition (a skeleton drawn) was added between the before and the after, and
changes nothing on these two pages.

```bash
npm run perf:build && npm run perf:budget -- --dist=.next-perf
npm run emulators && npm run e2e:seed:census && npm run perf:serve
node perf/misure/2026-12-28-20744f68/misura.mjs --step=seed
node perf/misure/2026-12-28-20744f68/misura.mjs --step=times --runs=3 --profiles=4g-lento,4g-buono --scenarios=primo --surfaces=patrimonio,panoramica --label=esp-31-prima    # then esp-31-dopo
node perf/misure/2026-12-28-20744f68/misura.mjs --step=unseed
```

| Patrimonio, first visit, median of 3, ms | Before | After | Bound | Waiting for the trades too (discarded) |
| --- | --- | --- | --- | --- |
| First figure, `4g-lento` | 8684 | **7917** | at least 300 earlier | 8040 |
| Tiles (`skeletonGone`), `4g-lento` | 8684 | **8200** | at most 300 later | 9056, **missed** |
| First figure, `4g-buono` | 2932 | **2248** | | 2243 |
| Tiles, `4g-buono` | 2932 | **2569** | | 2725 |
| Panoramica (control), `4g-lento` · `4g-buono` | 4227 · 1411 | 4084 · 1369 | | 4407 · 1414 |

Layout shift of Patrimonio: 0 in the six runs before and in the six after. A first version drew the phone's strip only
with the tiles, and read 0,034–0,037 in all six (its files were not kept): the strip pushed «Il perché» down. Its room is kept since.
Initial JS of `/dashboard/assets`: 663,5 → 663,7 KB gz (ceiling 674).

**The trades are not awaited**: `tempi-*-sei-letture.json` is the version that held the tiles for them too, asked by the
owner on condition of the 300 ms bound. It passed it by 72 ms (the control read 180 ms slower in that run), and the
owner's condition took it out.

**What this does not measure**: the census account has no loan, so the instalments' read, the only one asked after the
assets have answered, is not in the times.
