# A return within seven days: the measure of 2026-12-30 (parent commit `09c6ec61`)

The before is the build of the parent commit, the after the code on the working tree (the last paragraph says what came later), before any commit: every `tempi-*.json` says `commit: 09c6ec61`,
the budgets the hour of their build. Same machine,
same morning, nothing else running. `misura.mjs` is the copy of `perf/misure/2026-12-29-93eebc0d/` with one addition, the scenario `ritorno`:
the tour of `secondo`, its persisted record kept as text and put back `--record-age-h` hours older before EACH measured page.

```bash
npm run perf:build && npm run perf:budget -- --dist=.next-perf
npm run emulators && npm run e2e:seed:census && npm run perf:serve
node perf/misure/2026-12-30-09c6ec61/misura.mjs --step=seed
node perf/misure/2026-12-30-09c6ec61/misura.mjs --step=times --runs=3 --profiles=4g-lento,4g-buono --scenarios=secondo,ritorno --record-age-h=48 --surfaces=storico,analisi,cashflow,panoramica,accumulo,piano --label=esp-34-prima   # then esp-34-dopo
node perf/misure/2026-12-30-09c6ec61/misura.mjs --step=unseed
```

Medians of 3, ms from navigationStart, before → after. «Whole» is `skeletonGone` (no skeleton left).

| 48 hours later | First figure, `4g-lento` | Whole, `4g-lento` | Bound (the day's `secondo` + 20%) | First figure, `4g-buono` | Whole, `4g-buono` |
| --- | --- | --- | --- | --- | --- |
| Storico | 1008 → 1216 | 11401 → **1216** | 1438 | 758 → 1049 | 5954 → 1049 |
| Analisi | 985 → 1084 | 9257 → **1084** | 1308 | 685 → 947 | 4444 → 947 |
| Cashflow | 4171 → **890** | 4208 → **890** | 1020 | 2550 → 667 | 2639 → 667 |
| Panoramica | 889 → 805 | 889 → 805 | 977 | 613 → 619 | 613 → 619 |

The bounds are the `secondo` of the BEFORE (1198 · 1090 · 850 · 814). The first figure of Storico and Analisi came from the server's page
summary already: it is 0,1–0,3 s later now, because the record is restored first.

| The same day (`secondo`) | `4g-lento` | Bound | `4g-buono` | Bound |
| --- | --- | --- | --- | --- |
| Accumulo, verdict − Auth | 811 → **0** | 600 | 553 → **0** | 350 |
| Accumulo, verdict | 1644 → 897 | | 1189 → 721 | |
| The path of the plan, calm | 1530 → 1516 | + 10% | 1030 → 1092 | |

The persisted record after the tour: 828 KB before and after (the measured account has a plan and no model portfolio). `performance/data`
keys after three different series of snapshots in one browser: 1, 2, 3 before; 1, 1, 1 after (a throwaway probe, not kept; the rule is held by `persistRetention.test.ts` and `queryClientProvider.test.tsx`).

**Weight** (`budget-prima.txt`, `budget-dopo.txt`): from +0,2 KB gz a page to +0,6 on Piano, +0,8 on the Panoramica and +1,4 on the Assistente (its header dates the figures); no ceiling touched. `mobile:census` then `mobile:budget` green, 63 measures (`mobile-budget.txt`).

**What this does not measure**: a few conditions written after the times and weighed only (`budget-dopo.txt`): «Crea snapshot» that waits, a model's read paused by the network, what the Assistente shows after a failed read; a login token renewed after hours (the emulators do not ask it), production's network, a record with a model portfolio in it.
