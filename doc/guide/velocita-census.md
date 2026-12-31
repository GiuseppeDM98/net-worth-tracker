# Velocità — il census dei render

> **When to open this guide** — whoever runs `npm run perf:census` or has to say how much of a page ONE keystroke,
> tab change, load or navigation re-renders. Moved here from `doc/guide/velocita.md` on 2026-12-01 (that guide was
> 511 lines, past what a guide holds); the budget, the benchmark, the baseline in force and the register of raised
> ceilings stay there. It runs on the same `.next-perf` build and the same :3200 port as the benchmark. The body is in
> Italian, as the manual was written.

## Il census — «quanta pagina ri-renderizza UN tasto?» (2026-10-05)

`scripts/perfRenderCensus.mjs`, sulla stessa build e la stessa porta del benchmark, ma con il profiling di React:

```bash
npm run perf:build -- --profile                     # next build --profile: React di profiling, i tempi nei fiber
npm run perf:serve                                  # :3200
npm run perf:census -- --runs=5 --label=prima       # ~2 minuti; --scenario=settings,expense,tabs,asset · --mobile
npm run perf:census -- --scenario=mount,nav --route=history,fire-simulations,dashboard   # un caricamento, un cambio di pagina
npm run perf:census -- --mobile --scenario=hall-of-fame                                 # un tap su una riga chiusa (dal 2026-10-10)
```

Dal 2026-12-31 i link della shell si ridisegnano quando `ShellPrefetchGate` apre (un secondo dopo l'ultima lettura): un
`mount:*` che chiude a cavallo di quel momento può contare qualche commit in più, e oscillare tra due corse.

Nove scenari (i cinque di default qui, poi i quattro aggiunti), ognuno in un contesto nuovo con il login vero, nulla salvato: **settings** (10 tasti in «Anno inizio
storico cashflow» di Impostazioni › Preferenze, un input controllato della pagina), **allocation** (dal 2026-10-08,
PR #439: 10 tasti in «Target Criptovalute» di Impostazioni › Allocazione, la tab più grande — Crypto perché la formula
non la possiede mai, quindi il campo è abilitato su ogni account), **expense** (10 tasti in «Importo» di
«Nuova Spesa» › Spesa non necessaria, letto da `useWatch` alla radice del dialog), **tabs** (Cashflow Tracciamento ⇄ Budget,
quattro cambi con entrambe le tab già montate), **asset** (dal 2026-10-07, PR #434: 10 tasti in «Quantità» di
«Aggiungi asset» › Fondo Pensione dal 2026-11-25 — fino ad allora › ETF, la posizione iniziale, che dal 2026-11-23 non
c'è più: un tipo del registro nasce a 0 quote e il primo acquisto è di «Registra operazione»; non «Modifica»: in
modifica un tipo del registro mostra quantità e PMC in sola lettura). Dal 2026-10-08 (PR #441) due scenari che non digitano: **mount** (un caricamento pieno della
route di `--route=`, una o più separate da virgole, default `history`: la registrazione si accende con un init script
PRIMA della navigazione e si ferma a «dati a schermo» — `main h1`, una cifra in euro, nessuno skeleton — più 1 s; il
login è già atterrato sulla Panoramica e le sue letture hanno 2 s per entrare nella cache persistita, quindi ogni run
parte dallo stesso record) e **nav** (Hall of Fame ⇄ Previdenza dai link della sidebar, quattro cambi, ognuno atteso
fino alla pagina nuova senza skeleton + 800 ms). **I contatori CDP sono del DOCUMENTO**: ripartono da zero a una
navigazione piena (LayoutCount 5 → 2 su un reload, misurato), quindi `mount` legge il documento nuovo da zero. Dal
2026-10-10 **hall-of-fame**: un tap su una riga chiusa della composizione mobile, sul modello di `tabs` — Hall of
Fame a 390 (`--mobile` obbligatorio: a 1440 non c'è riga e lo scenario esce nominandolo), la riga Anni aperta e chiusa
una volta prima di misurare (il contenuto monta alla prima apertura e resta), poi quattro tap; un tap deve ri-renderizzare
quella riga, `PageRest` e la pagina che tiene il controller, nessun'altra tessera né `PageVerdict` né `VerdictStrip` —
si legge in `byName` su una build `--no-mangling`. **Misurato il 2026-10-10** (fixture `census@example.com`, mediane
di 3, build `--profile --no-mangling`): **35 → 20 componenti per tap**, 1 commit, render 1,7 → 1,1 ms. I 35 erano la
pagina intera — `PageVerdict`, `VerdictStrip` e i tre `RecordBoardTile` a ogni tap — per due cause lette nell'output
compilato: `handleStripOpen` chiudeva su `sections` (nuovo a ogni render → `onOpen` nuovo → striscia e verdetto
ri-renderizzati: ora la pagina passa `reveal` stesso, che il hook tiene stabile), e il compiler lasciava
`describeIncomeRecords` e `describeSavingsRecords` fuori dalla cache accanto a chiamate identiche che cachava (un
`useMemo` a mano, AGENTS.md § React Compiler and the hooks rules). I 20 di allora: la pagina, `PageContainer`, `PageHeader`, `PageRest`, la riga toccata
(`RecordBoardTile` → `Tile` → `TileRowShell` → i primitivi Radix del `Collapsible`). Dal 2026-12-23
**hall-of-fame-perche** (`--mobile` obbligatorio): quattro tap su «Il perché» del verdetto, sullo stesso modello; un tap
ri-renderizza la pagina, `PageVerdict` con ciò che stampa e `PageRest`, mai una tessera né `VerdictStrip`, al massimo 20
componenti. **Misurato il 2026-12-23** (stesso fixture, mediane di 3, `--profile --no-mangling`): **12 componenti per tap**,
1 commit, 0,55 ms; `hall-of-fame` lo stesso giorno **22** (i 2 in più di ottobre sono i due `RowActionsHold` del 2026-11-26).
La prima corsa ne leggeva 16 e 25, con Anni e Note a ogni tap: `describeWorstYear` fuori dalla cache del compiler (un
`useMemo` a mano, come le altre due letture) e «Riprova» di Note che chiudeva sull'oggetto della query, nuovo a ogni
render — si passa `refetch`, che è stabile. **Con il verdetto chiuso composto dalla pagina** (2026-12-23, `composeClosedVerdict`):
gli stessi 22 e 12; su un account in cui la prima frase cade — il compositore crea un modello nuovo, il compiler lo tiene in
cache — 21 e 11, `PageVerdict` mai fra i componenti di un tap su una riga: nessun `useMemo` a mano. Il JSON
porta anche `byName` intero per run: un host che deve renderizzare una volta invece di due si legge per nome (build
`--no-mangling`). Le colonne sono PER TASTO (per cambio, in `tabs` e `nav`; per caricamento, in `mount`):

| Colonna | Significato |
|---|---|
| commitsPerUnit | commit di React |
| renderedPerUnit | componenti la cui funzione è stata ESEGUITA in quei commit: un finto hook delle DevTools (`__REACT_DEVTOOLS_GLOBAL_HOOK__`, iniettato prima del bundle) percorre l'albero a ogni commit come le DevTools — un sottoalbero condiviso col commit prima non è stato visitato, un fiber visitato ha girato solo se porta il flag `PerformedWork`. Funziona anche su una build senza `--profile` |
| renderMsPerUnit | `actualDuration` della radice: solo sulla build `--profile`, altrimenti «-» |
| layoutPerUnit · recalcStylePerUnit | `LayoutCount` e `RecalcStyleCount` di CDP (`Performance.getMetrics`) |
| scriptMs · layoutMs · recalcStyleMs · taskMs | le durate CDP sull'intera finestra (10 tasti + 600 ms) |
| longTasks · longTaskMs | dal `PerformanceObserver` |

Sotto la tabella, i nomi dei componenti più renderizzati (minificati: `?`, lettere — i primitivi di Radix tengono il
`displayName`). I conteggi sono deterministici: cinque run danno lo stesso numero, quindi un cambio di UNO è un
cambio vero.

**Prima/dopo del React Compiler** (PR #432, 2026-10-05, Mac, mirror, mediane di 5, build `--profile` senza / con
`reactCompiler`, con ogni componente compilato — `__tests__/reactCompilerCoverage.test.ts`): **Impostazioni 423 → 318**
componenti per tasto (render 6,12 → 4,09 ms); **Nuova spesa 242 → 1** (2,87 → 0,40 ms; commit 2 → 1); **cambio tab
1785,5 → 121,5** (18,42 → 2,55 ms; commit 5,5 → 3,5). A metà strada, col compiler acceso ma 48 componenti ancora saltati
(fra cui `SettingsPage`, `CashflowPage` ed `ExpenseDialog`), i numeri erano 401 · 76 · 1013,5: un componente saltato
rende di nuovo tutto il suo sottoalbero. Layout e style recalc quasi invariati, long task 0: il compiler toglie lavoro
di React, non del DOM. Il benchmark completo prima/dopo di quella sessione (`perf:bench -- --runs=3`) NON fu trascritto:
restano gli A/B ravvicinati di Cashflow (593 / 593 ms) e di Analisi (920 / 951) in § Registro, e la baseline in vigore
resta quella sopra.

**Prima/dopo delle righe leggere di Patrimonio** (PR #434, 2026-10-07, macchina Windows, mirror, mediane di 5, build `--profile`): **asset 562 → 0**
componenti per tasto, commit 2 → 0 (render 1,8 ms → nessuno; script sulla finestra 93 → 7 ms); expense 1 → 1. Il
compiler compilava `AssetDialog` ma lasciava il form del passo 2 fuori da ogni scope di memo, quindi un `useWatch` alla
radice ri-renderizzava tutto: i campi digitati sono letti da foglie che li osservano (doc/guide/patrimonio.md § Two-Step).
Per leggere i NOMI dei componenti al posto di `?`: `npm run perf:build -- --profile --no-mangling` (stessi conteggi).

**Prima/dopo dei colori letti una volta e del motion senza misure** (PR #441, 2026-10-08, macchina Windows, mirror
riseminato quel giorno, mediane di 5, build `--profile --no-mangling`): **mount Storico** commit 67 → 62, componenti
11357 → 10859, render 416,9 → 352,0 ms, script 1024 → 854 ms, Layout 173 → 168; **mount FIRE** 3344 → 3203 componenti,
render 123,4 → 96,8 ms, script 635 → 477 ms; **mount Panoramica** 1088 → 1046 (−13 `motion.div`, −6 `MeasureLayout`: il
wrapper `layout="position"`); per host 2 → 1 (Storico `ComposizioneTile`, FIRE `FIREProjectionChart` e `ScenariTile`, la
`CompositionBar` della Panoramica), `ChartColorsProvider` 3 render per sessione. **nav**: −1 `MeasureLayout` per cambio
(la pill nascosta), ma LayoutCount 31 → 34,3 — dentro il rumore (due giri «prima» davano 34 e 31): una misura su un
sottoalbero `display:none` non forza layout, il guadagno è lavoro di React e Framer. Il benchmark cold di quella sessione
(quattro giri alternati prima/dopo) NON separa i due: anche `auth`, che il cambio non tocca, oscillava 136–201 ms; CLS 0
ovunque, long task dentro il rumore.

**Prima/dopo di Impostazioni per tab** (PR #439, 2026-10-08, macchina Windows, mirror riseminato quel giorno, mediane di 5,
build `--profile`): **settings 286,1 → 32,1** componenti per tasto (commit 2 → 1, render 2,88 → 0,64 ms, script sulla
finestra 85 → 31 ms — −64%, sotto il −70% che la spec chiedeva: lo script della finestra porta anche Radix e il DOM, non solo
React —, task 185 → 97); **allocation 405,1 → 112,1** (render 2,43 → 1,33 ms, script 74 → 45 ms). Il 318 di
PERF-12 era il Mac con il mirror del 2026-10-05: il «prima» si rimisura sulla stessa macchina e lo stesso mirror del
«dopo». Dove sono andati: la pagina era un componente solo con 70 stati e ogni tasto lo rieseguiva intero (il compiler
non spezza un componente); ora è un orchestratore sotto 500 righe con UNA bozza (`useReducer`) e sei viste controllate
(`components/settings/tabs/*Tab.tsx`), quindi un tasto in Preferenze rende la vista Preferenze e l'orchestratore, mai le
altre; in Allocazione un gruppo di sottocategorie chiuso non è nel DOM (`CollapsibleContent` senza `forceMount`). A
metà strada il census leggeva 78 e 158: le due barre dei tab (12 `motion.button` e le icone) si ri-renderizzavano a ogni
tasto perché l'array dei tab era ricostruito a ogni render — memoizzato sulla STRINGA delle tab sporche, l'unico `useMemo`
a mano che il census ha giustificato. Il resto del `settings` sono i `TabsContent`/`Presence` di Radix e la vista stessa.
