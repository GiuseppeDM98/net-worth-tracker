# Hall of Fame, Storico and Assistente load their dialogs on demand: the measure of 2026-12-26 (parent commit `2e26e33e`)

The before and the after on the same machine, with the photograph's script (`misura.mjs`, copied unchanged from
`perf/misure/2026-12-26-ef4b3206/`). `budget-prima.txt` and `budget.txt` are the weights of the parent commit and of the
final code; `budget-un-import.txt` is the same final code with one `import()` target for Storico's four dialogs, which puts
`/dashboard/primi-passi` over its ceiling (574,4 against 574; with two targets it reads 574,0, on the ceiling). The `tempi-*` files are the times of the same two states (the `-hof` pair is a
second run of Hall of Fame alone: in the first the census account had no rankings, so the page never read as ready;
`mobile:census` builds them). `pesi.json` is the output of `--step=weights` on the final build.

```bash
npm run perf:build && npm run perf:budget -- --dist=.next-perf
npm run emulators && npm run e2e:seed:census && npm run perf:serve
node perf/misure/2026-12-26-2e26e33e/misura.mjs --step=seed
node perf/misure/2026-12-26-2e26e33e/misura.mjs --step=times --runs=3 --profiles=4g-lento --scenarios=primo --surfaces=hall-of-fame,storico,panoramica --label=esp-28
npm run mobile:census -- --email=census@example.com   # builds the census rankings Hall of Fame needs
node perf/misure/2026-12-26-2e26e33e/misura.mjs --step=times --runs=3 --profiles=4g-lento --scenarios=primo --surfaces=hall-of-fame --label=esp-28-hof
node perf/misure/2026-12-26-2e26e33e/misura.mjs --step=weights --surfaces=hall-of-fame,storico,assistente
node perf/misure/2026-12-26-2e26e33e/misura.mjs --step=unseed
```

| Route (initial JS, KB gz) | Before | After | Ceiling |
| --- | --- | --- | --- |
| `/dashboard/hall-of-fame` | 639,1 | 601,0 | 640 → 614 |
| `/dashboard/assistant` | 769,1 | 742,8 | 771 → 758 |
| `/dashboard/history` | 791,1 | 763,5 | 794 → 779 |

| `4g-lento`, first access (ms, median of 3) | Before | After |
| --- | --- | --- |
| Storico, hydrated / ready | 7118 / 18093 | 6768 / 17719 |
| Hall of Fame, hydrated / ready | 6117 / 7066 | 5553 / 6545 |
| Panoramica, the control: hydrated / ready | 3629 / 4022 | 3648 / 4063 |

Assistente has no timed surface.
