# The shell's links prefetch once the page is quiet: the measure of 2026-12-30/31 (parent commit `f0f871e4`)

Before (the parent commit), probe (the same commit with `prefetch={false}` on `SceneLink`'s `<Link>`, never committed)
and after (the branch), same machine, `4g-lento` at 390, medians of 3, census fixture plus the invented volume.
`misura.mjs` is the copy of `perf/misure/2026-12-30-c7e6fc2f/` with one scenario added, `navigazione`: signed in on
Panoramica, its figures on screen, five seconds, a tap on the pill's Cashflow link, time to Cashflow's first figure.

```bash
npm run e2e:seed:census && npm run perf:build && npm run perf:serve
node perf/misure/2026-12-30-f0f871e4/misura.mjs --step=seed
node perf/misure/2026-12-30-f0f871e4/misura.mjs --step=times --runs=3 --profiles=4g-lento --scenarios=primo,navigazione --surfaces=fire,cashflow,rendimenti,previdenza,storico,compravendita,patrimonio,allocazione,accumulo --label=esp-37-prima   # -sonda, -dopo
node perf/misure/2026-12-30-f0f871e4/misura.mjs --step=unseed
```

ms from navigationStart. The bound of each surface is the day's probe + 300 ms.

| First figure (Compravendita: `calm`), first access | Before | Probe | After |
| --- | --- | --- | --- |
| Cashflow | 9761 | 8677 | **8676** |
| Rendimenti | 8732 | 7450 | **7482** |
| Storico | 6356 | 5055 | **5046** |
| FIRE | 12120 | 10567 | **10554** |
| Previdenza | 7682 | 6369 | **6317** |
| Compravendita | 12076 | 11374 | **11418** |
| Patrimonio, first figure / Auth | 7679 / 5928 | 6605 / 4845 | **6637 / 4874** |
| Allocazione | 6826 | 5496 | **5553** |
| Accumulo, the verdict (bound: before + 300) | 8416 | 7369 | **7391** |
| Tap on the pill's Cashflow link (bound: before + 10%) | 3557 | 4754 | **3968** (+11,6%) |

The tap is over its bound and the owner accepted it on 2026-12-31: Panoramica shows its figures from the HTML at 1,2 s,
Auth answers at about 3,7 s and the gate opens at about 4,7 s (an estimate: Auth plus the quiet second), so five seconds after the figures the other routes are
still downloading. Runs: before 3404, 3557, 3784; after 3922, 3968, 4019.

**Weight** (`budget-prima.txt`, `budget-dopo.txt`): +0,7 KB gz on every dashboard route (the gate, its store and the
link's listeners); Compravendita's ceiling 610 → 611 (doc/guide/velocita.md § Registro).

**What this does not measure**: a tap inside the app from any page but Panoramica (on Storico the gate opens about 13 s
after the first figure, when the whole history has been read: a throwaway check, one run per width, 5,1 → 18,4 s at
390 and 5,0 → 17,5 at 1440); `mobile:census` and `mobile:budget` were not run (the
census runs from day 5 to the second-to-last day of the month, and this was the last).
