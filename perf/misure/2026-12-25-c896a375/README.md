# Accesso and Registrazione without `framer-motion`: the measure of 2026-12-25 (parent commit `c896a375`)

The before and the after on the same machine, with the photograph's script (`misura.mjs`, copied unchanged from
`perf/misure/2026-12-25-f684f80e/`). The «before» times are that folder's «after» (the Firestore move, measured the
same day on the code this session starts from); the weights are both this session's (`budget-prima.txt`, `develop` @
c896a375, and `budget.txt`, the branch — `meta.commit` says `c896a375` because the branch was not committed yet).

```bash
npm run perf:build && npm run perf:budget -- --dist=.next-perf --top=40      # cold (.next-perf deleted first)
npm run emulators && npm run e2e:seed:census && npm run perf:serve
node perf/misure/2026-12-25-c896a375/misura.mjs --step=seed
node perf/misure/2026-12-25-c896a375/misura.mjs --step=times --runs=3 --profiles=4g-lento,desktop --scenarios=primo --surfaces=login,register --label=esp-24
node perf/misure/2026-12-25-c896a375/misura.mjs --step=unseed
```

## Weights (KB gz, initial JS)

| Route | Before | After | |
| --- | --- | --- | --- |
| `/login` | 308,3 | 266,6 | −41,7 |
| `/register` | 309,3 | 267,1 | −42,2 |
| `/` | 358,2 | 359,0 | +0,8 |
| the other sixteen entries | — | — | unchanged |
| `/login` ceiling | 315 | 272 | |
| `/register` ceiling | 316 | 273 | |

`framer-motion` left on `/login` weighs 1,3 KB gz (the root's `MotionConfig`), read with the analyzer
(`npm run perf:build -- --analyze`, then `perf/misure/2026-12-05-a17ae44d/composizione.mjs` run from a copy; its
output is `composizione.txt`, of a build before the buttons waited for hydration, with the same weights). The planned 50 KB came from the analyzer's share-out of the
2026-12-05 photograph (57,1 KB gz), which was too high; nothing else is left to take (accepted by the owner).

## Times (ms from navigationStart, medians of 3, first access)

| Surface, `4g-lento` | Before | After |
| --- | --- | --- |
| login, largest contentful paint | 3304 | 1416 (first contentful paint 956) |
| register, largest contentful paint | 3300 | 1424 (first contentful paint 964) |
| login, hydrated | 2778 | 2589 |
| register, hydrated | 2783 | 2596 |

`desktop`, after only (no before on the same code): login and register first contentful paint 56, hydrated ≈ 100 ms.
The login spent 2589 ms to hydrate, not the ≈ 2420 the plan expected. Timings and `budget.txt` are of the committed
code. The entrance with `animation-fill-mode: both` (the plan's) was not pixel-identical to `develop` at the end
(16.284 pixels on `/login` at 390, light); with `backwards` the comparison reads 0.
