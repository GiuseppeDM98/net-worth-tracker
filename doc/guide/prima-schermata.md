# La prima schermata (censimento e budget)

> **When to open this guide** — anyone touching the first-screen census (`scripts/mobileCensus.mjs`), its budget (`scripts/mobileBudget.mts`, `lib/utils/mobileBudget.ts`, `perf/mobile-budget.json`), the fixture `census@example.com` (`scripts/seedCensusE2E.mts`), or anyone who changes what a composed page shows on its first screen: such a change closes on `mobile:census` + `mobile:budget` green on the fixture. The record is `doc/guide/prima-schermata-misure.md` (the baselines, the fixture table) and `doc/guide/prima-schermata-registro.md` (the widened entries). In repo since 2026-10-10 (PR #448, the first spec of the mobile-composition series, retired the same day — its text is `git log -- doc/mobile/`); it lived in `doc/guide/velocita.md` until that guide passed 500 lines the same day. The build, the port and the `--` rule are the speed tooling's (`doc/guide/velocita.md` § Il benchmark); `AGENTS.md § Performance tooling` keeps the stub. The body is in Italian, as the speed manual it came from.

## Files

| File | Cosa | Tracciato |
|---|---|---|
| `scripts/mobileCensus.mjs` | `npm run mobile:census`: la prima schermata di 19 superfici × 390/768/1024; esporta `FIGURE_PATTERN` (`__tests__/mobileCensusFigures.test.ts`) e `validateSelection` (`__tests__/mobileCensusOptions.test.ts`) | sì |
| `scripts/mobileBudget.mts` · `lib/utils/mobileBudget.ts` (la metà pura, tenuta da `__tests__/mobileBudget.test.ts`) | `npm run mobile:budget` | sì |
| `scripts/seedCensusE2E.mts` | `npm run e2e:seed:census`: l'account `census@example.com`, il fixture del budget | sì |
| `perf/mobile-budget.json` | Le superfici del censimento e il budget per superficie × viewport (`__tests__/mobileSurfaces.test.ts`: superfici = `lib/constants/navigation.ts` meno l'Assistente) | sì |
| `.mobile-census/` | `last-run.json` e gli screenshot dell'ultimo `mobile:census` | no |

Suites to run after a change here: `mobileBudget`, `mobileSurfaces`, `mobileCensusFigures`, `mobileCensusOptions`, and `npm run mobile:census -- --selftest`; a change to `scripts/mobileCensus.mjs` also re-runs the census on the fixture and `mobile:budget` (the closing measure, unchanged).

## Il censimento — «cosa sta nella prima schermata di un telefono?» (2026-10-10)

Dal 2026-10-10 (PR #448) `npm run mobile:census` e `npm run mobile:budget`, sulla STESSA build e la stessa porta del
benchmark (`perf:build`, `perf:serve`, :3200): misurano la composizione, non il tempo. Le loro misure stanno in
`doc/guide/prima-schermata-misure.md` (§ Baseline storica, quella del mirror del 2026-09-26; § Il fixture, la tabella del
fixture), le voci allargate in `doc/guide/prima-schermata-registro.md`; le regole che misurano in DESIGN.md → Small-Screen Composition.

```bash
npm run emulators                                         # terminale 1
npm run perf:build && npm run perf:serve                  # terminale 2: :3200
npm run mobile:census -- --email=census@example.com       # terminale 3: risemina il fixture; 19 × 3 in ~2 minuti
npm run mobile:budget                                     # due secondi: last-run.json contro perf/mobile-budget.json
npm run mobile:census -- --selftest                       # la misura su un frammento noto, nessun server
```

**Una catena che aspetta `perf:serve` lo interroga su `localhost`, mai su `127.0.0.1`** (2026-11-23): su Windows :3200
ascolta solo su IPv6, e `curl http://127.0.0.1:3200/` risponde 000 a server vivo — un ciclo d'attesa scritto così è
scaduto dopo dieci minuti con il server pronto; gli emulatori invece rispondono su `127.0.0.1`
(doc/guide/velocita.md § Il benchmark, per fermarlo).

**Le opzioni dopo `--`, da Git Bash su Windows** (PowerShell 5.1 mangia il `--`): `--email=` (default
`census@example.com`), `--password=` (default `test1234`, la password di ogni account degli emulatori), `--base=`
(default :3200), `--viewports=390,768,1024`, `--surfaces=panoramica,cashflow-budget` (le chiavi di `surfaces` in
`budget.json`), `--texts` (aggiunge al JSON h1, titolo del verdetto ed eyebrow: mai da committare). La prima riga ripete
le opzioni lette. **Una chiave di `--surfaces` o un valore di `--viewports` sconosciuti escono 1 con l'elenco dei validi**
(2026-10-10: `--surfaces=cashflow`, il nome della pagina e non una chiave, misurava zero superfici in silenzio e
sovrascriveva `last-run.json`; `validateSelection`, `__tests__/mobileCensusOptions.test.ts`). L'uscita è `.mobile-census/` (gitignored): `last-run.json` con la durata in coda e due screenshot per
superficie × viewport (`<viewport>/<superficie>-fold.png` e `-full.png`).

**Il confronto con `develop` dello stesso giorno** (2026-11-14; proprietario, 2026-11-12 per una serie di spec, regola del repo dal 2026-11-23: un lavoro che tocca ciò che una pagina composta mostra per prima chiude su questo confronto — ogni voce che il lavoro NON nomina legge uguale sulle due corse, le voci che nomina si ri-registrano con `raisedBy` senza chiedere, e la sessione si ferma solo su una voce non nominata che si muove): si costruisce `develop` in un worktree (`git worktree add <cartella> develop`) con `cp -Rc node_modules <cartella>/node_modules` — un symlink fuori dalla root rompe Turbopack — più `.env.local`, si fa `perf:build` + `perf:serve` lì, si copia `.mobile-census/last-run.json`, poi lo stesso sul branch; le due corse si confrontano voce per voce (`results`), e il worktree si rimuove con `git worktree remove --force`. Non tocca il working tree della sessione.
**Su Windows** (2026-11-16): `node_modules` si copia con `robocopy <repo>\node_modules <cartella>\node_modules /E /MT:16`;
`git worktree remove --force` si ferma su «Filename too long» dentro `node_modules`, quindi la cartella si cancella con
`Remove-Item -LiteralPath '\\?\<cartella>' -Recurse -Force` e poi `git worktree prune`. In uno script PowerShell della
catena, nessuna funzione si chiama `Measure`: l'alias di `Measure-Object` la scavalca e la catena finisce in un minuto senza
misurare niente.

**Il fixture** `census@example.com` (`scripts/seedCensusE2E.mts`, `npm run e2e:seed:census`): con `--email` uguale al
suo, il censimento lo risemina, ristampa i profili strumento (`e2e:seed:profiles`), ricostruisce i record di Hall of Fame
chiamando `POST /api/hall-of-fame/recalculate` (solo il server li costruisce; proprietario, 2026-10-10) e **si rifiuta dal
1 al 4 del mese e l'ultimo giorno** (ora italiana): le righe del mese stanno al 5 e una sola è in calendario l'ultimo
giorno, quindi solo dal 5 al penultimo giorno ogni superficie conta le stesse cose. **Ogni opzione è nel suo stato di
default** (proprietario, 2026-10-10): Centri e Divisione accesi perché hanno una tab propria, i ruoli 50/30/20 spenti,
e FIRE › Obiettivi ACCESO con UN obiettivo inventato dal 2026-10-15 (con la composizione di FIRE — fino ad allora
spento, l'unica superficie misurata senza dati: una tessera, `screens` 1).
Divisione si misura nello stato «quote calcolabili, resta qualcosa a tutti» (verdetto letto con `--texts` il
2026-10-10). **La serie del BTP è del fixture** (2026-12-09): Impostazioni apre su Allocazione, la cui riga «Risk-free
della formula» stampa l'ultimo mese di `ecb-rate-cache/italy-10y`, un documento comune a ogni account che solo il cron
scrive; lasciato a quello che gli emulatori tenevano, un giorno leggeva «BTP ora 4,40%» e un altro la frase più lunga
«non è leggibile ora», +0,01 schermate a 390 e 768 senza codice nuovo. Il seed scrive la serie inventata di
`scripts/btpYieldFixture.ts`. **Gli emulatori di una catena si avviano da soli** (2026-12-09): lanciati in fondo allo
script `bash` staccato che fa le build, sono morti con lui, e la corsa dopo è uscita 1 sul seed
(`ECONNREFUSED` su :9099) — `Start-Process` loro, fermati per PID a fine sessione (dal 2026-12-17 un comando loro
con `run_in_background`). Il mirror non
si risemina e non tocca i profili: serve alle fotografie del prima e del dopo e al confronto con la baseline
(`doc/guide/prima-schermata-misure.md` § Baseline storica), mai al budget.

**La corsa**: un contesto per viewport (`isMobile`, `hasTouch`, `reducedMotion: 'reduce'`, locale it-IT, nessuna chiave
`mobile-sections:*`), login vero; prima della prima viewport un giro di riscaldamento apre ogni route senza misurare (le
migrazioni della prima visita di Patrimonio sono scritte prima che si conti). Una superficie è assestata con `h1`,
nessuno `[data-slot="skeleton"]` visibile, una cifra (o 8 s senza), nessun `[data-freshness]` con testo, poi 500 ms;
oltre 60 s è `unsettled`. Una tab assente, o che non risulta selezionata, è `missing`. Entrambe rosse.

| Metrica | Significato | Verso |
|---|---|---|
| `screens` | `main.scrollHeight / main.clientHeight` | tetto |
| `tilesAboveFold` · `tilesFullyAboveFold` | `section.rounded-2xl` visibili che iniziano / stanno entro `main.clientHeight` (la piega della baseline) | pavimento |
| `figuresAboveFold` | cifre (€ o %) SULLO SCHERMO che iniziano entro `main.clientHeight`, verdetto compreso | tetto |
| `figuresOutsideVerdict` | cifre sullo schermo che FINISCONO sopra il bordo alto della pill, fuori dalla `section` visibile `page-verdict` (lo `scope` e la riga vincolante `[data-verdict-binding]` contano dentro, la striscia `ul[aria-label="Le cifre del verdetto"]` fuori); senza verdetto, tutte | tetto; obiettivo ≤ 5 a 390 |
| `firstClosedRowAbovePill` | la prima riga chiusa della composizione (`TileRowShell`, dal 2026-10-10: `section.rounded-2xl[id]` → `h3 > button[aria-expanded="false"]` con `aria-controls` = `<id>-panel`) finisce sopra la pill; `null` finché non ce n'è | `null` accetta solo `null`; `true` resta `true`; `false` solo con `raisedBy` |
| `verdictHeight` | l'altezza in px della `section` `page-verdict` con «Il perché» chiuso (dal 2026-12-23); `0` dove la superficie non ha un verdetto | tetto; una voce senza il valore è rossa (`metric-not-recorded`, si registra con `--tighten` su una corsa completa), una corsa senza il valore pure (`metric-not-measured`, è di uno script precedente) |
| `overflowX` | `main.scrollWidth > main.clientWidth` | sempre `false` |

Il telefono più stretto per cui l'app è composta è largo 360 px: sotto non è promesso nulla (DESIGN.md → Small-Screen
Composition). Il censimento misura a 390; a 360 la striscia la tiene `e2e/verdict-strip.mobile.spec.ts` su quattro superfici.

**Una `verdictHeight` rossa su una superficie che il diff non tocca** (2026-12-23): un verdetto nomina mesi e anni, e in un
altro giorno può prendere una riga in più a codice fermo. Si prova sul codice di partenza lo stesso giorno (lo `stash`, una
build, la sola superficie); uguale lì, la voce si allarga con un `raisedBy` che nomina il giorno e la sua riga di registro, e
si va avanti. Senza quella prova un verdetto più alto ferma la sessione.

**Una cifra divisa in due nodi di testo è UNA cifra, solo se l'unità è lo span di `NarrativeSegments`** (2026-10-10):
`NarrativeSegments` disegna l'unità in uno span `[data-figure-unit]` («+11.967» e «€» sono due nodi), e il census — che
conta per nodo di testo — la riconosce quando un nodo di solo «€»/«%» DENTRO quello span segue un nodo che finisce in
cifre, misurandola dove stanno le cifre; prima della correzione una corsa contava 8 cifre sopra la piega sulla Panoramica
invece di 15. Senza l'attributo (un KPI o un eroe che stampano valore e unità in due span propri) la coppia resta non
contata, come la baseline l'ha sempre lasciata (una cifra è € o %, 2026-09-27): la stessa regola senza attributo contava 25 cifre su Analisi
a 768 invece di 20 con le tessere ferme allo stesso pixel — il budget si sarebbe mosso per una definizione, non per
l'app. Il `--selftest` ha una cifra divisa con l'attributo nel verdetto e nella tessera e una senza: visto rosso a 2 e 2
ignorando il nodo dell'unità, e a 4 ignorando l'attributo.

«Sullo schermo»: `checkVisibility` con visibilità e opacità, nessun antenato `[inert]` o `.sr-only`, nessun antenato
`fixed` diverso dalla pill (il `SavingsRateBadge`), area non nulla dentro ogni antenato con `overflow` non `visible` fra
il nodo e `main`. `aria-hidden` non esclude: è una cifra che l'occhio vede. La pill è `nav[data-nav="pill"]` (dal 2026-10-16: la rail di icone di un tablet
in orizzontale porta lo stesso landmark «Navigazione principale» e viene prima nel DOM); in orizzontale la pill è nascosta e la prima schermata finisce col fondo di `main` (768 a 1024×768: nessuna barra, `mainTop` 0). Diagnostica nel JSON,
non vincolante: `mainTop`, `pillTop`, `headerHeight`, il verdetto (top e cifre; la sua altezza è la metrica `verdictHeight`), `charts`, le tessere per indice,
il `SavingsRateBadge`, `spendingRoles` (lo stato dell'interruttore 50/30/20 letto dal gruppo «Raggruppa il flusso» di
Analisi, `null` a interruttore spento: sul mirror il Flusso a 390 cambia forma con lui), il `source` del `Server-Timing`
di `/api/portfolio/instrument-profiles` per superficie e, a livello di corsa, **`yahooCalled`**: vero se UNA risposta
della corsa è venuta da Yahoo, giro di riscaldamento compreso — è lì che un ticker senza profilo viene chiesto a Yahoo
e scritto in cache, e la visita misurata legge poi `cache` (2026-10-10; prima il census azzerava il `source` dopo il
giro e la guardia era cieca). Sul fixture `yahooCalled` fa uscire 1 il census e `--tighten` rifiuta la corsa: si
corregge nel seed, il budget non si prende.

**Il ratchet**: tolleranza zero (`tolerance: {}`), perché il fixture è deterministico. Dopo un `--tighten` si rimette a mano al valore di HEAD ogni metrica che il lavoro non ha mosso: una che oscilla sarebbe rossa alla corsa dopo (2026-12-23). `npm run mobile:budget -- --tighten`
scrive il misurato ESATTO dove è migliore e non allarga mai; si rifiuta (esce 1, `tightenRefusal`) se `last-run.json`
non è di `census@example.com`, se una superficie è `missing` o `unsettled`, se Yahoo ha risposto a un profilo
(`yahooCalled` o un `source=yahoo` di riga), se a una riga manca una metrica (corsa di uno script precedente) o se la corsa è parziale — ogni voce di `budget.json` deve essere stata
misurata (2026-10-10: prima un `--tighten` su `--surfaces` scriveva il file e POI andava rosso su «non misurata»).
Dopo una stretta il `raisedBy` resta sulla voce (può scusare una metrica che la misura non ha stretto; `perfBudget` lo
toglie quando abbassa un tetto: scelta diversa, voluta). **Allargare** si fa a mano, con l'OK del proprietario (senza chiederlo solo per le voci che il lavoro nomina, dopo «Il confronto con `develop` dello stesso giorno», qui sopra, e per una `verdictHeight` provata uguale sul codice di partenza):
`"raisedBy": "<data>: perché"` sulla voce (superficie × viewport), concatenato ai motivi che la voce già portava e mai
sovrascritto, e una riga in `doc/guide/prima-schermata-registro.md` § Registro delle voci allargate, nello stesso commit;
`mobile:budget` confronta con `git show HEAD:perf/mobile-budget.json` e un valore allargato senza un `raisedBy`
NUOVO è rosso. Le metriche in `informational` si stampano e non fanno uscire 1 — anche un allargamento senza `raisedBy` su
quelle metriche a quelle viewport è solo stampato; **la lista è vuota dal 2026-10-16** (la composizione tablet: 768 e 1024 vincolanti, ogni
metrica; fino ad allora `figuresOutsideVerdict` e `firstClosedRowAbovePill` a 768 e 1024). Un budget misurato e non registrato, o registrato e non misurato,
è rosso: una corsa parziale (`--surfaces`, `--viewports`) non è mai verde.

**La colonna «obiettivo»** (DESIGN.md → The First-Screen Rule, dal 2026-10-17): a 390 «sì» con ≤ 5 cifre fuori dal verdetto E
la prima riga chiusa sopra la pill; a 768/1024 l'obiettivo è il misurato (2026-10-10; a 1024 lo stage in orizzontale dal 2026-10-16), quindi «sì» quando la
corsa sta dentro la sua voce di budget, metrica per metrica, la riga chiusa compresa — un `false` con il suo `raisedBy` È
l'obiettivo misurato — e «non ancora» con le metriche oltre (`firstScreenTarget`, `__tests__/mobileBudget.test.ts`, dal
2026-10-16); «—» per Impostazioni (nessun verdetto). Dal 2026-10-10 Hall of Fame è la prima superficie con righe chiuse; dal 2026-10-15 le ha ogni superficie tranne
Impostazioni. A 390 tutte e diciotto leggono «non ancora»: diciassette tengono la prima riga chiusa sotto la pill
(`raisedBy`, `doc/guide/prima-schermata-registro.md` § Registro delle voci allargate), Obiettivi la tiene sopra ma con 9
cifre fuori dal verdetto.

**Il fixture tiene STATI che non dipendono dal giorno** (2026-10-10, `scripts/seedCensusE2E.mts`): un tetto di Budget
sopra lo speso è giudicato dal ritmo (`speso / giorno × giorni`), che lo sfora a inizio mese e non a fine mese — con
4000 € su 3540 spesi il verdetto del 10 diceva «rischia di sforare» e quello del 28 non l'avrebbe detto; il fixture lo
tiene già superato (3000 €) dal 5. **Ogni riga di un mese passato sta al 5** (`PAST_DAY`, 2026-10-15): Tracciamento e la
Panoramica confrontano il mese in corso con gli STESSI GIORNI del mese scorso, e con le righe ai giorni 5, 10, 15 e 20 ognuno
di quei giorni ne faceva entrare una — dal 15 lo stipendio portava sulla prima schermata le due frecce del trio, e la
corsa a tolleranza zero era rossa su Tracciamento senza codice nuovo (provato sulla build di develop lo stesso giorno). Un
dato nuovo nel seed si sceglie così: uno stato che vale dal 5 al penultimo giorno,
o la corsa a tolleranza zero diventa rossa a metà mese. E una serie lineare dà valori uguali (dodici record di Hall of
Fame identici, la prima versione): le differenze mese su mese vengono da un residuo quadratico. Fra un mese e l'altro
si spostano solo i NOMI dei mesi e le finestre sull'anno solare (Analisi, Storico): la prima corsa di un mese nuovo
si legge prima di stringere o allargare.

## Il verdetto chiuso: chi disegna la striscia lo compone

Dal 2026-12-24 ogni pagina che disegna `<VerdictStrip>` passa a `PageVerdict` (la Panoramica a `OverviewVerdict`) il modello composto,
`composeClosedVerdict(verdict, strip)` (`lib/utils/closedVerdict.ts`; DESIGN.md → The Binding-Clause Rule): sotto il titolo resta la prima frase solo se
dice una cifra che la striscia non stampa e sta in 160 caratteri. Lo tiene `__tests__/closedVerdictRegistry.test.ts`, che legge
i sorgenti: un costruttore `build*Verdict` sta in `CONTRACT_CHECKED` con il suo test o in `CONTRACT_EXEMPT` con il perché, e
l'elemento che disegna la striscia riceve `closedVerdict` o la chiamata stessa; una pagina la cui prima schermata è composta da un modulo puro (Analisi, dal 2026-12-29) sta in `COMPOSED_BY` con il modulo e il suo test. **La scansione guarda i nomi**: una striscia vuota
passata al compositore, o quella di un'altra vista, resterebbe verde. Chi legge «la prima frase» (le cifre sollevate, `hasRest`)
legge il modello composto. Uno stato vuoto non si compone (The First-Screen Rule).

**Dove la frase è una riga sola resta intera** (`staysWhole`; proprietario, 2026-12-24), senza pulsante, anche se ripete una cifra della
striscia: il pulsante è più alto della riga che nasconde (44 px contro 22; a 390 quella di Divisione sta su due righe, alta quanto lui). Sono Andamento senza prezzi, Analisi senza spese,
Divisione senza niente da dividere; il fixture non ha quegli stati e il budget non li vede.

## Per-page blind spots

- **A share printed in ONE text node is a figure, in two it is not** (2026-12-28): the census counts per node, so a refactor that joins «81» and «%»
  widens `figuresAboveFold` with nothing moved on screen (Analisi and Divisione, doc/guide/prima-schermata-registro.md).
- **The last row of Patrimonio's landscape index may be counted or not** (2026-12-28): 11 or 12 figures at 1024 on the same build, the row still fading in when
  the census reads. The ceiling is 12.
- **The work of 4 December 2026 was not censused** (owner, 2026-12-04): a matured bond's «rimborso da registrare», the pension
  contribution's «Modifica», the shell's quiet texts and the themes' contrast floors landed on a day the fixture refuses, and
  the owner closed the work without the run. A census of a later session that finds a figure moved on Patrimonio, Previdenza or
  Impostazioni starts from that day's commit.
- **The daily archive's reads were censused on 2026-12-09 on `develop`** (no first screen moved by the archive: the register entry of doc/guide/prima-schermata-registro.md): the hero's «3M» and Rendimenti's «Sui giorni» landed on the last day of November, when the fixture refuses; no first screen reads the archive by construction — the hero opens on «1A», the «Rischio» row is closed on a first visit, the read lives in a chunk loaded only when asked (`useDeferredDailySnapshots`) — and `__tests__/useHeroSparkline.test.tsx` («on «1A» the archive is never read») holds it. That census read red only Andamento's five entries (re-registered the same day) and Impostazioni by one hundredth, the BTP series the fixture did not seed (§ Il censimento, «La serie del BTP»).

- **A 1024 una riga chiusa che risponde è una cifra sopra la piega** (2026-10-16): nello stage in orizzontale ogni riga
  dell'indice stampa la sua risposta («liquidabile 13,2%», DESIGN.md → The Closed-Row Rule), e il censimento la conta in
  `figuresAboveFold` e `figuresOutsideVerdict` come ogni altra cifra visibile — Panoramica e Rendimenti 5 → 10 il giorno dello
  stage. Non è una regressione della composizione: una risposta in più o in meno sposta le due metriche di uno a 1024 e mai a
  390/768, dove la risposta è nascosta (`CLOSED_ANSWER_CLASS`).

- **Un iPad vero in orizzontale perde anche la barra di Safari** (2026-10-16): la piega reale è più bassa di quella del
  censimento, che misura la viewport di Playwright (1024×768 tutta a `main`). Un `true` della prima riga chiusa a 1024 è
  quindi il caso migliore, non una garanzia; lo stage in orizzontale misura `main` dal vivo (`--fold`,
  `lib/hooks/useTabletComposition.ts`), e sul dispositivo LA tessera e l'indice si accorciano da soli fino alla piega vera.

- **Il fixture deriva di una o due cifre col GIORNO del mese** (2026-10-11, PR #452, la Panoramica composta): il codice di develop misurato l'11
  ha dato Storico 390 `figuresAboveFold` 16 (budget del 10: 15) e 768 29 (28), Allocazione 390 26 e `figuresOutsideVerdict`
  18 (25 e 17) e 1024 28 (27), Previdenza 768 26 (24) e 1024 `screens` 3,37 (3,36), Patrimonio 390 14 (12) — identici al
  codice nuovo dello stesso giorno, quindi non una regressione. Le date del seed sono relative alla corsa, ma qualcosa sulla
  prima schermata segue il giorno (una proiezione che cambia di cifre, una riga che va a capo): non isolato. Finché non lo è,
  una voce che si allarga di 1–2 col giorno porta `raisedBy: "<data>: deriva del giorno…"` dopo la prova sul codice di develop
  nello stesso giorno (uno `stash`, una build, il census sulle superfici mosse), mai una tolleranza (il ratchet è a tolleranza zero, 2026-10-10). La prova che la isola (chiesta nel ritiro della composizione della Panoramica, 2026-10-11, prima di rendere vincolanti 768 e 1024: la stessa build misurata il giorno N e il giorno N+1) — **non fatto
  nella sessione della composizione tablet** (2026-10-16): la prova giorno N / giorno N+1 vuole due giorni e una sessione ne ha uno; quel giorno
  il census «prima» (build di develop) e «dopo» davano le stesse misure su ogni cella che la spec non tocca, `--tighten` ne
  aveva strette sette di 0,01–0,04 rispetto al budget del 2026-10-16 e sono tornate al valore di HEAD (la deriva di ±0,01–0,02 per cella, sotto), e la prova è passata al ritiro, che l'ha misurata solo il giorno N (2026-10-16, verde su 57) e si è chiuso in giornata per scelta del proprietario: **la prova resta da fare** — la stessa build `perf:build`, conservata, misurata un giorno N e un giorno N+1 fra il 5 e il penultimo, e confrontata cella per cella. Rivista il
  2026-10-14 (la composizione di Rendimenti): Patrimonio di nuovo, cinque metriche sulle tre viewport (390 `screens` 3,25, 768 `figuresAboveFold` 26,
  1024 `screens` 2,67, `figuresAboveFold` 19, `tilesAboveFold` 1) identiche sulla build di develop misurata lo stesso giorno
  PRIMA del codice nuovo e sulla build dopo — allargate con `raisedBy` su decisione del proprietario. **Le
  informative a 768/1024 oscillano anche nello STESSO giorno** (2026-10-12, il ritiro della composizione di Cashflow, stessa
  macchina e stesso codice della misura di sessione): `figuresOutsideVerdict` Tracciamento 1024 8 contro il tetto 5, Budget
  1024 11 contro 9, Previdenza 768 17 contro 12, What If 1024 10 contro 8 — stampate, non rosse; non è il giorno del
  mese, e non è isolato (stesso erede). **Una causa isolata** (2026-10-15, ritiro della composizione di Patrimonio, Analisi e Storico): il confronto «sugli stessi giorni»
  del mese scorso prendeva le righe del seed ai giorni 5/10/15/20 una alla volta — Tracciamento 390 da 5 a 7 cifre fuori dal
  verdetto il 15, identico sulla build di develop prima del codice nuovo; il seed le mette ora tutte al 5 e le cinque metriche
  mosse portano `raisedBy` «2026-10-15: deriva del giorno…» (`PAST_DAY`, sopra). **E una vincolante può oscillare fra due valori a parità di codice**: Monte Carlo
  390 `screens` 4,87 o 4,89 (~17 px) da una corsa all'altra sulla STESSA build — provato con uno `stash` su develop il
  2026-10-12, due corse consecutive — e allargato a 4,89 con `raisedBy` (proprietario); una stretta del `--tighten` su una
  voce che oscilla è rossa alla corsa dopo, e la si riconosce rimisurando la sola superficie (`--surfaces=`) due volte. Composta Monte Carlo (2026-10-15), 390 legge `screens` 1,83
  in tre corse sulla stessa build: l'oscillazione era della pagina lunga non ancora composta.
- **Il budget ha UNA macchina di riferimento, quella dell'ultimo `--tighten`, che il repo non nomina** (nulla del
  proprietario in un file tracciato, WORKFLOW.md § Where things are recorded): prima di un `--tighten` l'agente chiede al
  proprietario se è su quella (2026-10-15). Il budget, stretto il
  mattino stesso sull'altra macchina del proprietario (ritiro della composizione di Patrimonio, Analisi e Storico), era rosso su quella di riferimento su cinque celle
  `screens` di pagine che la spec non toccava (+0,02…+0,08), sulla build di develop senza una modifica. La macchina di
  riferimento misura qualche centesimo in più e `--tighten` si lancia da lì; l'altra vede le stesse celle più basse (verdi,
  mai strette). Una cella rossa di pochi centesimi su una superficie che la
  sessione non ha toccato si confronta prima con la macchina dell'ultimo `--tighten`. **Riletta il 2026-10-16 (ritiro della composizione di Allocazione, Previdenza e FIRE)**: sulla stessa macchina di riferimento, un giorno dopo e senza una modifica, quattro celle leggono UN centesimo (o una tessera intera a 1024) sopra il budget stretto il 15 e quattro altre 0,02 sotto — la differenza fra le macchine è una deriva di ±0,01–0,02 per cella, in entrambi i versi, anche da un giorno all'altro. Una cella rossa di un centesimo su una superficie non toccata si rimisura due volte (`--surfaces=`) e, uguale, si allarga con `raisedBy` (proprietario); il resto non si stringe, perché domani leggerebbe di nuovo sopra.
- **Il settle legge `main.textContent`, pannelli nascosti compresi**: su una tab di Cashflow la condizione «una cifra»
  è vera già con le cifre di Tracciamento (`forceMount`), quindi è lo skeleton assente, la riga di freschezza vuota e
  la coda di 500 ms a dire che la tab misurata è pronta — non la cifra. Una tab che resta senza cifre non si vede da qui.
- **Un grafico a richiesta non ancora arrivato non trattiene il settle** (2026-12-26): il suo riquadro vuoto (`PlotPlaceholder`) non è uno skeleton. Il codice è chiesto al montaggio e arriva prima dei dati; `diagnostics.charts` dice se c'era (1 su Storico e sul Calcolatore, alle tre viewport, quel giorno).
- **`savingsRateBadge` è una diagnostica debole**: il badge si chiude da solo dopo 3 s
  (`components/ui/SavingsRateBadge.tsx`), e il fixture tiene la quota del mese scorso sotto il 30% apposta perché non
  compaia mai; un `true` sul mirror dice solo che era ancora a schermo al momento della misura.
- **`last-run.json` nasce solo a fine corsa**: un `goto` o un clic di tab che scade (120 s) interrompe la corsa senza
  file; le superfici già misurate sono nei log e negli screenshot, non nel JSON.
- **Il giro di riscaldamento attende l'assestamento, non le scritture**: le migrazioni della prima visita di Patrimonio
  (registro, prestiti, `backfillAverageCostEur`) partono in quel giro e non sono attese; due corse consecutive
  identiche (2026-10-10) dicono che atterrano prima della misura, non che non possano mai arrivare dopo.

## In brief

The core's summary of this guide, moved here whole from AGENTS.md (§ 5 → Performance tooling) on 2026-11-17; AGENTS.md keeps a stub.

- **The first-screen census shares the port** (2026-10-10; its manual is `doc/guide/prima-schermata.md`, its record —
  baselines, the fixture table — `doc/guide/prima-schermata-misure.md`, every widened entry `doc/guide/prima-schermata-registro.md`): `npm
  run mobile:census` measures the composition of 19 surfaces × 390/768/1024 on the same :3200 build, re-seeding its own
  fixture `census@example.com`; `npm run mobile:budget` holds the run against `perf/mobile-budget.json` (zero tolerance,
  it only tightens, a widening carries `raisedBy: "<date>: …"` and KEEPS every reason the entry carried before — concatenated,
  never overwritten (2026-10-16: a `--tighten` had replaced twelve); `--tighten` refuses a partial run and a run in which
  Yahoo answered a profile, 2026-10-10). The fixture refuses to be measured from the 1st to the 4th and on the month's
  last day; an unknown `--surfaces` key or `--viewports` value exits 1 with the valid ones; a figure whose unit is a
  `[data-figure-unit]` span counts once (2026-10-10). **A change that moves what a composed page shows on its first
  screen closes on `mobile:census` + `mobile:budget` green on the fixture** (2026-10-17: the series that measured each page
  is closed, the budget stays; DESIGN.md → The First-Screen Rule).
