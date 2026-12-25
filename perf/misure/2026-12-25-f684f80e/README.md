# Firestore out of the root layout: the measure of 2026-12-25 (parent commit `f684f80e`)

The before and the after of the same day, on the same machine, with the photograph's script (`misura.mjs`, copied from
`perf/misure/2026-12-05-a17ae44d/` unchanged). «Before» is `develop` @ f684f80e, «after» the branch on top of it; the
`meta.commit` of both JSON families says `f684f80e` because the branch was not committed yet. Account, profiles and
marks: the photograph's README.

```bash
npm run perf:build && npm run perf:budget -- --dist=.next-perf --top=40      # cold (.next-perf deleted first)
npm run e2e:seed:census
node perf/misure/2026-12-25-f684f80e/misura.mjs --step=seed
node perf/misure/2026-12-25-f684f80e/misura.mjs --step=times --runs=3 --profiles=4g-lento,4g-buono --scenarios=primo --surfaces=landing,login,register,panoramica,patrimonio --label=esp-23
node perf/misure/2026-12-25-f684f80e/misura.mjs --step=unseed
```

## Weights (KB gz, `budget-prima.txt` → `budget.txt`)

| Route | Before | After | |
| --- | --- | --- | --- |
| `/login` | 479,9 | 308,3 | −171,6 |
| `/register` | 480,9 | 309,3 | −171,6 |
| `/` | 528,0 | 358,2 | −169,8 |
| `/dashboard` | 645,2 | 465,7 | −179,5 |
| shared by the dashboard | 539,8 | 371,1 | −168,7 |
| the other fourteen `/dashboard/*` | — | — | from −2,9 (Patrimonio) to +0,4 (Analisi) |

The other pages read Firestore and still load it, through their own services.

## Times (ms from navigationStart, medians of 3, first access)

| Surface | `4g-lento` before → after | `4g-buono` before → after |
| --- | --- | --- |
| landing, hydrated | 4171 → 3248 | 1374 → 1256 |
| login, hydrated | 3729 → 2778 | 1105 → 884 |
| register, hydrated | 3744 → 2783 | 1105 → 905 |
| Panoramica, Auth | 4858 → 3566 | 1357 → 1058 |
| Panoramica, first figure | 5172 → 3966 | 1574 → 1349 |
| Patrimonio (the control), Auth | 5653 → 6926 | 1458 → 1645 |
| Patrimonio, first figure | 8750 → 8867 | 2435 → 2604 |

## The control moved, and why

Patrimonio was the control: its Auth was not to move by more than ±10%, and it moved by +23% on `4g-lento` and +13% on
`4g-buono`. The shell hydrates earlier, so Next starts to prefetch the links of the bottom pill earlier (the first request of another
route's file at ~4,1 s; the `hydrated` mark reads the page's own heading, later), while Patrimonio's own chunks are still downloading: 156 KB of other routes arrive before Auth. With the prefetch requests
(`_rsc=`) aborted, on a build of a few hours earlier, three runs each: Patrimonio Auth 5621, first figure 7385 (7002 and 9109 with the prefetch); Allocazione Auth 4643, first figure
5639 (7397 with the prefetch).

The percentages come from the JSON of this folder. The rest of this section (4,1 s, 156 KB, the figures with and without the
prefetch) and the «after» of the next paragraph come from a throwaway probe and a run stopped half-way: they were read that day
and their raw files were not kept. The probe was `page.route(/_rsc=/, (route) => route.abort())` before the navigation.

Other pages, `4g-lento`, one run of three visits on the branch before its last correction, against the photograph of
2026-12-05 (another day, other code: an indication, not a before/after), first figure: Allocazione 6001 → 7414 · Cashflow
10770 → 10943 · Storico 19285 → 19235 · Rendimenti 10270 → 9467 · Analisi 16822 → 16066. FIRE, Previdenza and
Impostazioni have no median; Hall of Fame did not settle, because `e2e:seed:census` alone does not write its
document (`mobile:census` does).

Accepted as it is by the owner on 2026-12-25; the prefetch that waits for the page (doc/esperienza/, spec 37)
is the move meant for it, and measures Patrimonio and Allocazione too.
