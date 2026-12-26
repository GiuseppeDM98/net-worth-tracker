# Patrimonio's dialogs on demand: the measure of 2026-12-25 (parent commit `d2bb00fe`)

The before and the after on the same machine, with the photograph's script (`misura.mjs`, copied unchanged from
`perf/misure/2026-12-25-c896a375/`). The «before» weights are this session's `perf:budget` on the parent
commit (its output was not kept); `budget.txt` is the after (the branch, `meta.commit` of the JSON says `d2bb00fe` because the branch was not
committed yet).

```bash
npm run perf:build && npm run perf:budget -- --dist=.next-perf --top=40
npm run emulators && npm run e2e:seed:census && npm run perf:serve
node perf/misure/2026-12-25-d2bb00fe/misura.mjs --step=seed
node perf/misure/2026-12-25-d2bb00fe/misura.mjs --step=times --runs=3 --profiles=4g-lento --scenarios=primo --surfaces=patrimonio,panoramica --label=esp-25
node perf/misure/2026-12-25-d2bb00fe/misura.mjs --step=unseed
```

| | Before | After |
| --- | --- | --- |
| `/dashboard/assets` initial JS (KB gz) | 769,4 | 660,5 |
| Ceiling | 773 | 674 |
| Hydrated / Auth, `4g-lento` (ms, median of 3) | 6964 | 6011 |
| First figure (ms) | 8915 | 8016 |
| Panoramica, the control: first figure (ms) | 4021 | 4097 |

- The spec expected ≈ 5000 ms hydrated from 5702; since the Firestore move the same code started at 6964.
- One `import()` per dialog grew four other routes by 0,8–2,8 KB gz (the same modules, none added or duplicated,
  only cut into more files); one `import()` target for all five left Cashflow at 804,7 → 806,6 (ceiling 807) and
  Hall of Fame alone above its ceiling (637,9 → 639,1).
- A dialog asked before its code landed, on the same throttled profile, took about 1 s at 390 and 3 s at 1440
  (the session's own browser script, one run each).
- Panoramica's total transferred JavaScript differs after it is ready (582 → 806 KB): the shell's link prefetch
  lands inside the measuring window at a different moment; the JavaScript until ready is the same (247,5 → 247,6).

`budget.txt` was saved before the last `--write`: it prints a ceiling of 675 for `/dashboard/assets`, the one in force is 674.
