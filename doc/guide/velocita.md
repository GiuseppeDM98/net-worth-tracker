# Velocità e dimensione (budget, benchmark, census)

> **When to open this guide** — anyone touching `perf/budget.json`, `perf/routes.json`, the four scripts `scripts/perf{Budget.mts,Benchmark.mjs,Serve.mjs,RenderCensus.mjs}` or `lib/utils/perfBudget.ts`, a PR that makes a route grow past its ceiling, or anyone who has to say whether a change made the app faster or heavier. The tooling is in repo since 2026-09-28 (PR #409); this manual lived in `perf/README.md` until 2026-10-08, when the last of the fourteen PERF specs of 2026-09-26 was retired and their dossier (`doc/perf/`) with it — the measure they all started from is in `doc/guide/velocita-storico.md` (moved 2026-11-19). `AGENTS.md` keeps the stub (`AGENTS.md § Performance tooling`, `AGENTS.md § Commands`); here is the full rule: how each tool is run, what every column means, the baseline in force, the before/after of every speed session and the register of raised ceilings (the body is in Italian, as the manual was written). The environment — the production build on :3200, the emulators, the mirror — is SETUP.md → Step 6-7 and WORKFLOW.md § 3. The first-screen census, which runs on the same build and port but measures composition rather than time, has its own guide since 2026-10-10: `doc/guide/prima-schermata.md`.

## Files

| File | Cosa | Tracciato |
|---|---|---|
| `scripts/perfBudget.mts` · `lib/utils/perfBudget.ts` (la metà pura, tenuta da `__tests__/perfBudget.test.ts`) | `npm run perf:budget` | sì |
| `scripts/perfBenchmark.mjs` · `scripts/perfServe.mjs` | `npm run perf:bench` · `npm run perf:serve` (la build di `npm run perf:build`, in `.next-perf`) | sì |
| `scripts/perfRenderCensus.mjs` | `npm run perf:census` | sì |
| `budget.json` | Il tetto di JS iniziale (gzip, KB) per route e per i chunk condivisi | sì |
| `routes.json` | Le route che il benchmark visita, uguali a `lib/constants/navigation.ts` (`__tests__/perfRoutes.test.ts`) | sì |
| `last-run.json` | Tutte le run e le mediane dell'ultimo `perf:bench` | no |
| `last-census.json` | Tutte le run e le mediane dell'ultimo `perf:census` | no |

## Il budget — «quanto JS spedisce ogni route?»

```bash
npm run build && npm run perf:budget                          # legge .next
npm run perf:build && npm run perf:budget -- --dist=.next-perf # la build del benchmark
npm run perf:budget -- --write   # abbassa i tetti alla misura di oggi (+2%); non ne alza mai uno
```

Le due build non leggono uguale (2026-11-30): `.next` di `npm run build` sta fino a ~0,1 KB gz sopra `.next-perf` sulla
stessa route (Patrimonio 760,1 contro 760,0, nessun codice nuovo); un rosso di quel decimo solo su `.next` si rilegge su
`.next-perf` prima di alzare un tetto.

Due secondi, nessun server. Per ogni `server/app/<route>.html` della build somma il gzip dei `<script
src="/_next/static/chunks/…">` e lo confronta con il tetto (`lib/utils/perfBudget.ts`, `compareRoutesToBudget`).
**Esce 1** se una route supera il suo tetto, se una pagina nuova non ha un tetto, se un tetto guarda una pagina che la
build non ha più, o se un tetto è più alto di quello in `HEAD` senza un `raisedBy` nuovo.

| Colonna | Significato |
|---|---|
| chunk | quanti `<script>` iniziali la pagina carica prima di poter disegnare |
| raw KB / gz KB | la loro somma su disco, prima e dopo gzip (1 KB = 1024 byte) |
| testo | caratteri di testo nel `body` dell'HTML prerenderizzato. Fino al 2026-09-28 era 0 su ogni route dashboard (solo lo spinner); da allora ogni route porta la shell — skip link, le voci della sidebar, la bottom nav, l'attesa dell'auth — e conta qualche centinaio. Una route tornata a 0 ha rimesso la shell dietro il cancello (`e2e/shell.boot.spec.ts` legge lo stesso HTML) |
| tetto | `initialJsGzKB` di `budget.json`; `(condivisi)` = i chunk che OGNI route dashboard carica, `sharedGzKB` |

Sotto la tabella, i chunk iniziali più grandi con le route che li usano: è così che si sono viste le copie di recharts
(quattro chunk da 350 KB raw, uno per pagina) e il PDF nel grafo di Storico, fino al 2026-09-30.

**Le copie di una libreria** (`libraryCopies` in `budget.json`, dal 2026-09-30): quante chunk di TUTTA la build — iniziali
e pigri — possono contenere una libreria, riconosciuta da una firma che solo il suo codice scrive
(`LIBRARY_SIGNATURES` in `lib/utils/perfBudget.ts`: per recharts `recharts-wrapper`, il div che ogni suo grafico rende).
`{ "recharts": 1 }`: una seconda copia è ROSSO, e lo è anche una firma che non trova nulla (il controllo non guarderebbe
più niente). È una regola, non una misura: `--write` la ricopia com'è. Visto rosso il 2026-09-30 con una sparkline che
importava `'recharts'` direttamente — e con la firma `recharts-cartesian-grid` di allora rimasto VERDE, perché la
sparkline non usa quel modulo: la firma va presa dal cuore che OGNI uso della libreria si porta dietro.

**Lasciati stare, senza una spec che li prenda** (2026-09-30): il modulo di Firestore resta nel grafo del root
layout, anche su `/login` (con `firebase/auth` 136 KB gz, misura del 2026-09-26) — la LETTURA bloccante davanti alla
shell è già andata (`contexts/AuthContext.tsx`, 2026-09-28), il modulo no, e toglierlo dal login è un lavoro a parte;
`radix-ui` (il pacchetto ombrello), `date-fns/locale` e papaparse (solo Impostazioni › spese, in una tab) non sono
stati verificati nell'analizzatore: il dubbio sul tree-shaking di `radix-ui` resta aperto.

- **`perf:build` fa il type-check di tutto il `tsconfig`, test compresi** (2026-11-21): un test scritto prima del codice,
  che importa un export che ancora non esiste, fa fallire la build («Failed to type check» su `__tests__/…`) e la misura
  non parte. Durante una misura a metà lavoro il test si mette da parte con `git stash push -- <file>` e si riprende dopo.
- **Una route dinamica (ƒ) non ha HTML prerenderizzato e `perf:budget` non la elenca** (2026-11-19, il Consulente):
  si misura servendo la build (`perf:serve`, :3200 su `localhost`, non 127.0.0.1) e passando l'HTML della route a
  `extractInitialChunks` + gzip dei chunk, prima e dopo sulla stessa macchina; il numero va nel Registro.

### Il ratchet e il tetto alzato

- Un tetto nasce dalla misura +2%, arrotondato per eccesso (535 → 546), e **si abbassa solo con una misura**
  (`--write`), mai a mano. Una spec che riduce una route abbassa il suo tetto nello stesso commit.
- **Una funzione nuova può alzare un tetto** (proprietario, 2026-09-27): la PR che fa crescere una route oltre il tetto lo
  ALZA a mano nello stesso commit, con `"raisedBy": "#NNN: perché"` sulla route (`sharedRaisedBy` per i condivisi), la
  misura prima/dopo di `perf:budget` e una riga nel registro qui sotto. Un `raisedBy` uguale a quello del rialzo
  precedente non basta: una motivazione vecchia non copre una crescita nuova. Il tetto alzato torna a scendere con la
  prossima spec che riduce, e `--write` allora toglie il `raisedBy`.
- **Fino a 1 KB gz il tetto si alza senza chiedere, oltre ci si ferma** (proprietario, 2026-11-12 per una serie di
  spec; regola del repo dal 2026-11-23): `perf:budget` si misura prima e dopo sulla stessa macchina; una route che
  passa il tetto di ≤ 1 KB gz per un lavoro prende il tetto nuovo con `raisedBy` e la riga nel registro, senza OK;
  sopra 1 KB la sessione si ferma con le due misure. Il «≤ N KB» che una spec scrive è la sua stima, non una seconda regola.
- Il tetto precedente è quello di `git show HEAD:perf/budget.json`: il controllo guarda il commit, non l'indice.
- **Un rosso senza codice nuovo sulla route si prova misurando il commit genitore** (2026-11-12, le dieci route del
  registro qui sotto): le due macchine del proprietario leggono gli stessi sorgenti con qualche decimo di KB gz di
  scarto (Windows sopra il Mac, anche a parità di Node), quindi un tetto passato sull'una può essere rosso sull'altra.
  Se il genitore è rosso con lo stesso scarto, la crescita è della macchina, non della modifica: il tetto sale alla
  misura arrotondata per eccesso, con l'OK del proprietario e la sua riga nel registro. **Una primitiva condivisa
  cambiata (`components/ui/*`) muove anche le route che la spec non nomina** (2026-11-16, il ritiro di #540:
  `ranked-rows.tsx` ha portato +1,3 KB gz a Previdenza, misurata solo Analisi): si misurano TUTTE le route prima e
  dopo. Il genitore si misura sullo stesso checkout — `git stash`, `git checkout <genitore>`, `npm run build` +
  `perf:budget`, poi di nuovo il branch e `git stash pop` —, senza copiare `node_modules` in un worktree. **Un
  `next dev` rimasto acceso durante lo stash serve ancora il CSS del genitore dopo il `pop`** (2026-11-22, #574:
  `e2e/theme.costume.spec.ts` rosso sulle etichette della sidebar, gli screenshot del collaudo presi sul CSS vecchio):
  dopo il `pop` si ferma il server, si cancella la sua cartella `dev` (`.next-e2e/dev`) e lo si riavvia, prima di
  qualsiasi prova nel browser.
- **Una funzione che serve a una tessera leggera non vive nel modulo di riepilogo di una pagina** (2026-11-15,
  l'anello): `compositionRing` dentro `overviewSummary.ts` portava nella landing e nella Panoramica anche
  `patrimonioNarrative` e `savingsRate` (/ 522,4 invece di 521,1); vive in `lib/utils/compositionRing.ts`, e per lo
  stesso motivo `incomeRingSegments` in `lib/utils/categoryRing.ts`, non in `tracciamentoSummary.ts`. Prima di alzare un
  tetto si guarda che cosa importa il modulo nuovo.
- **Un servizio che ogni pagina carica non importa un modulo di una sola route** (2026-11-20, the one-click «Applica», #561): la
  regola sui target da obiettivi (`resolveEffectiveTargets`, con `goalMath`) in `assetAllocationService.ts` portava
  i condivisi da 535,2 a 536,1 KB gz e la landing da 521,7 a 523,8; le frasi della spunta del piano dentro
  `allocationAdviceNarrative.ts`, che Allocazione carica intero, la pagina a 613,2. Vivono in
  `lib/services/effectiveTargets.ts` e `lib/utils/advicePlanNarrative.ts` (534,7 / 522,4 / 611,7). Il genitore si è
  misurato con `git stash -u` + `perf:build` sullo stesso checkout, come sopra.

### Registro dei tetti alzati

| Data | Route | Da → a (KB gz) | PR | Perché |
|---|---|---|---|---|
| 2026-11-30 | /dashboard/assistant | 761 → 763 (759,7 → 762,5) | DATI-16 | **Registra legge un'operazione sui titoli** (doc/guide/assistente-registra.md § Operazioni sui titoli): la prima versione leggeva 765,7 — `tradeProposal` intero (schema, resolver, `tradeFx`) per due costanti, e il servizio del registro per il solo meta. Le costanti sono ora `lib/utils/tradeProposalBlock.ts`, il meta `lib/services/assetLedgerMetaService.ts` + `lib/hooks/useAssetLedgerMeta.ts` (riesportati dove erano). Nel JS iniziale restano i riferimenti agli strumenti di `RegisterRefsContext`, la lettura del meta, il blocco STRUMENTI e l'aggancio lazy della card (~4 KB non compressi), più tre chunk iniziali (36 → 39). La card, lo schema, il cambio e i due moduli sono chunk a richiesta. Stessa macchina (Windows, Node 24), stesso giorno, `perf:build` + `perf:budget` sul branch e su develop @8b9bd526 in un worktree con `npm ci`. Oltre 1 KB: OK del proprietario 2026-12-01 (l'alternativa, leggere i riferimenti degli strumenti a richiesta, scartata). |
| 2026-11-30 | /dashboard/assets · Allocazione · Analisi · Previdenza · Impostazioni · /register | Patrimonio 760 → 761 (760,1 → 760,3) · Allocazione 616 → 617 (615,3 → 616,6) · Analisi 663 → 664 (662,6 → 663,3) · Previdenza 687 → 688 (686,3 → 687,4) · Impostazioni 728 → 729 (727,9 → 728,1) · /register 480 → 481 (479,2 → 480,1) | DATI-16 | Su Patrimonio i props nuovi dei due moduli (`prefill`, `returnFocusTo`, `createPrefill`) e `invalidateTradeCaches` esportata; develop era già 0,1 sopra il tetto. Sulle altre cinque nessun codice nuovo: gli stessi KB non compressi di develop, ridivisi in chunk diversi dai moduli nuovi di Registra. Stessa macchina (Windows, Node 24), stesso giorno, `perf:build` + `perf:budget` sul branch e su develop @8b9bd526 in un worktree con `npm ci`. Entro 1 KB: senza OK. |
| 2026-11-30 | Panoramica · Patrimonio · Rendimenti | Panoramica 639 → 640 (637,7 → 639,3) · Patrimonio 759 → 760 (759,0 → 760,0) · Rendimenti 664 → 666 (663,4 → 665,1); landing 526,0 → 526,5, sotto il tetto | il commit del rischio sui giorni e del «3M» giornaliero | **L'archivio giornaliero letto da Rendimenti e dall'eroe** (doc/guide/rendimenti.md § risk on the days, doc/guide/panoramica.md): la prima versione, con `useDailySnapshots` chiamato dalle pagine, leggeva +2,4 · +2,4 · +4,3 — `useQueries` di React Query, prima su nessuna di queste route, e il servizio dell'archivio. La lettura è ora un componente senza UI caricato a richiesta (`components/dashboard/DailySnapshotsReader.tsx`, `lazyComponent`) che pubblica in `lib/hooks/useDeferredDailySnapshots.ts`; nel JS iniziale restano il calcolo (`dailyRisk`, `describeDailyRisk`), `SparklinePoint` con l'etichetta del giorno, il piccolo store e il caricatore. Stessa macchina (Windows, Node 24), stesso giorno, `perf:build` + `perf:budget` sul branch e su develop @c522bc99 con le modifiche in stash. Oltre 1 KB su Panoramica e Rendimenti: OK del proprietario 2026-11-30 (l'alternativa, spostare anche il calcolo nel chunk, scartata). |
| 2026-11-30 | /dashboard/analisi · /dashboard/assets · /dashboard/history | 662 → 663 (662,5) · 758 → 759 (759,0) · 787 → 788 (787,5) | ritiro di Andamento (classi e linea giornaliera) | nessun codice nuovo sulle route: solo commenti, test e guide; `npm run build` e `perf:build` + `perf:budget` leggono gli stessi valori su develop con le modifiche in stash, stessa macchina (Windows, Node 24), stesso giorno — deriva della macchina. Entro 1 KB: senza OK. |
| 2026-11-30 | (condivisi) · / · Cashflow · FIRE · Hall of Fame | condivisi 538 → 539 (≤538,0 → 538,1) · / 526 → 527 (≤526,0 → 526,2) · Cashflow 800 → 801 (≤800,0 → 800,2) · FIRE 747 → 748 (≤747,0 → 747,2) · Hall of Fame 628 → 629 (≤628,0 → 628,1) | #636 (42d9f2cc) | **Patrimonio › Andamento, le classi e la linea giornaliera**: nessun codice nuovo su queste route; il raggruppamento dei chunk condivisi si sposta di 0,1–0,2 KB gz (develop in stash: tutte verdi, sotto i tetti). Stessa macchina (Windows, Node 24), stesso giorno. Entro 1 KB: senza OK. |
| 2026-11-30 | /dashboard/assets/compravendita | 601 → 602 (600,9 → 601,5) | #636 (42d9f2cc) | **Patrimonio › Andamento, le classi e la linea giornaliera**: nessun codice nuovo sulla route; /dashboard/assets 757,3 → 757,5 (tetto 758 non toccato). Stessa macchina (Windows, Node 24), stesso giorno, `perf:build` + `perf:budget` su develop (le modifiche in stash) e sul branch. Entro 1 KB: senza OK. |
| 2026-11-29 | Patrimonio · Panoramica | Patrimonio 756 → 758 (755,0 → 757,3) · Panoramica 637 → 639 (636,8 → 638,4); Rendimenti 663,9 → 662,6, sotto il tetto | d66bbe61 (Patrimonio › Andamento) | **Patrimonio › Andamento** (doc/guide/patrimonio-andamento.md): su Patrimonio la barra dei tab (`PageTabs`, `PageTabBar`, i Tabs di Radix, ~1,7 + ~1,6 KB gz di modulo) e `AndamentoTabSkeleton` (~0,5) entrano nel JS iniziale; `AndamentoTab`, la matrice, le parole e la linea sono un `lazyComponent`; la tabella Strumenti senza le Δ ne compensa una parte. **Panoramica: nessun codice nuovo** — gli stessi 336 moduli di develop (confrontati per id di modulo di Turbopack), in un chunk iniziale in più. Stessa macchina (Windows, Node 24), stesso giorno, `perf:build` + `perf:budget` sul branch e su develop @9b8898a9 con le modifiche in stash. Oltre 1 KB: OK del proprietario 2026-11-29. |
| 2026-11-26 | Patrimonio · Impostazioni · Assistente | Patrimonio 755 → 756 (754,8 → 755,1) · Impostazioni 727 → 728 (726,8 → 727,1) · Assistente 760 → 761 (760,2, invariato) | il commit dell'attesa delle azioni di riga | **L'attesa delle azioni di riga durante la rilettura** (doc/guide/cache-persistita.md § Every load rereads what it restored): `components/ui/row-actions-hold.tsx` e `useRowActionsHeld` nei controlli di Patrimonio e di Impostazioni › Spese, +0,3 KB gz ciascuna; le altre route toccate restano sotto il tetto (Cashflow 799,8 → 799,9, Previdenza 686,3 → 686,5, Hall of Fame 627,4 → 627,6, Allocazione 615,7 invariata, FIRE 746,4 invariata, Storico 786,9 → 786,0). **Assistente: nessun codice nuovo in questo commit** — 760,2 anche su develop @cfc67304, il tetto di 760 già superato di 0,2. Stessa macchina (Windows, Node 24), `perf:build`, stesso giorno, develop in un worktree con `npm ci`; entro 1 KB senza chiedere (§ Il ratchet e il tetto alzato). |
| 2026-11-25 | Patrimonio · Previdenza | Patrimonio 753 → 755 (752,1 → 754,8) · Previdenza 686 → 687 (685,8 → 686,2); Allocazione 615,3 → 615,6, sotto il tetto | il commit delle operazioni in valuta | **Le operazioni in valuta e il modulo unico di acquisto** (doc/guide/registro-operazioni.md § A trade in a foreign currency): in `TransactionDialog` la commissione in valuta, il «Totale addebitato in euro», l'anteprima del cambio (`useFxRate`, `tradeFx`) e il conto tenuto da un'operazione vecchia; in `AssetDialog` la lista delle valute, il blocco e il passaggio a «Registra operazione», meno la «Posizione iniziale» tolta; la riga del cambio in Movimenti, l'avviso del conto in valuta; la frase delle vendite con plusvalenze e minusvalenze (`salesNarrative`, +0,3 su Patrimonio e Allocazione). Previdenza: nessun componente nuovo, la chiave `queryKeys.fx` e i tipi delle operazioni nel codice condiviso. Stessa macchina (Windows, Node 24), stesso giorno, `perf:build` + `perf:budget` sul branch e su develop @54f9cb6e con le modifiche in stash. Patrimonio oltre 1 KB: OK del proprietario 2026-11-25 (l'alternativa, «Registra operazione» caricata on demand, scartata). |
| 2026-11-25 | Assistente · Hall of Fame | Assistente 759 → 760 (759,1) · Hall of Fame 627 → 628 (627,1) | il ritiro degli strumenti azzerati | **Nessun codice nuovo sulle route**: `npm run build` + `perf:budget` legge 759,1 e 627,1 KB gz anche su develop @49233795 con le modifiche del ritiro in stash, stessa macchina (Windows, Node 24) e stesso giorno; i tetti precedenti erano 759 e 627, entro 1 KB senza chiedere (§ Il ratchet e il tetto alzato). |
| 2026-11-24 | Patrimonio | 751 → 753 (750,6 → 752,1) | il commit degli strumenti azzerati | **Il gruppo chiuso degli strumenti azzerati e il rifiuto dell'eliminazione** (doc/guide/patrimonio-strumenti.md): il cestino che non si arma con operazioni nel registro (DeleteButton, AssetRow, `AssetDeleteRefusedError`, il toast), lo split dell'elenco, la frase «tutti azzerati» e il modulo puro `instrumentArchive.ts`; `ArchivedInstruments` è un `lazyComponent` (chiuso di default, sotto la tabella: fuori dal JS iniziale). Stessa macchina (Windows, Node 24), stesso giorno, `perf:build` + `perf:budget` su develop @0087d873 (le modifiche in stash) e sul branch: la prima versione col gruppo nel JS iniziale e la costante dentro `instrumentArchive` leggeva 752,9 (+2,3, e +1,0 su Panoramica e Analisi: il modulo entrava in un chunk condiviso via `periodSales`); con il gruppo su richiesta e la costante in `deletedInstrumentName.ts` 752,1. `mobile:budget` verde, 60 misure. Tetto 751 → 753, OK del proprietario 2026-11-24 (oltre 1 KB). |
| 2026-11-24 | Analisi · FIRE · Piano di accumulo | Analisi 661 → 662 (660,8 → 661,1) · FIRE 746 → 747 (745,8 → 746,1) · Piano 683 → 684 (682,8 → 683,1); le altre route +0,2–0,3 sotto il tetto | il commit degli strumenti azzerati | **`AssetDeleteRefusedError` in `assetService`** e la costante «Strumento eliminato» (`deletedInstrumentName.ts`, importata da `periodSales`), nel condiviso: +0,3 KB gz su ogni route. Stessa macchina, stesso giorno, develop @0087d873 contro il branch. Tetti +1, entro 1 KB. |
| 2026-11-24 | Allocazione | 615 → 616 (615,0 → 615,1) | il ritiro dei dividendi allo stacco | **Nessun codice nuovo sulla route**: la correzione del ritiro (Movimenti tiene modifica ed elimina mentre rilegge una copia restaurata) vive in `AssetMovementsDialog`, che Allocazione non carica. Stessa macchina (Windows, Node 24), stesso giorno, `npm run build` + `perf:budget` sul branch e con il dialogo riportato a develop @d3b7ab7f: 615,1 entrambe. OK del proprietario 2026-11-24. |
| 2026-11-24 | Patrimonio | 750 → 751 (749,8 → 750,5) | il commit dei dividendi allo stacco | **Un dividendo annunciato segue il registro** (doc/guide/cashflow-dividendi.md): il toast di `announcedDividends` in TransactionDialog, AssetMovementsDialog e AssetDialog, due chiavi in più in `invalidateTradeCaches`, `scheduleCouponsForOpenedPosition`. Stessa macchina (Windows, Node 24), stesso giorno, `perf:build` + `perf:budget` su develop @d7ab10f4 (modifiche in stash) e sul branch: prima 750,8 e Piano 683,1 (oltre 683); la frase del toast in `announcedDividendsOutcome.ts` (fuori da `dividendEntitlement.ts`) e `dividendStatsQueryKey` in `queryKeys.ts` (fuori dal modulo dell'hook) riportano Piano a 682,8 e Patrimonio a 750,5; il caricamento su richiesta dello scheduler delle cedole non sposta Patrimonio (lo carica già AssetDialog). Entro 1 KB: senza OK. |
| 2026-11-23 | Cashflow · Storico | Cashflow 799 → 800 (799,0 → 799,1) · Storico 786 → 787 (786,1 → 786,2) | il commit che chiude la serie dei temi | **Il titolo del foglio di un selettore nel costume** (doc/guide/temi.md § Il costume): `costume-title` e `HeadingText` sul `DrawerTitle` del selettore di periodo, che le due route montano. Stessa macchina (Windows, Node 24), stesso giorno, `npm run build` con e senza le tre righe: +0,1 KB gz sulle due route, le altre sedici identiche. Storico leggeva 786,1 con `npm run build` già senza la modifica (786,0 con `perf:build` sullo stesso codice: le due build differiscono di 0,1 KB su quasi ogni route, e una route sul tetto va misurata con quella del cancello). Entro 1 KB: senza OK. |
| 2026-11-23 | / | 525 → 526 (523,8 → 525,2) | #576 | **Il costume sui dialoghi e sulle altre nove pagine** (doc/guide/temi.md § Il costume): nel condiviso i nove emblemi di Egeo (`THEME_EMBLEMS`), gli slot del Sankey in `THEME_HEX_TOKENS`, `HeadingText` nel guscio di `ResponsiveModal`. Stessa macchina (Windows, Node 24), stesso giorno, `perf:build` + `perf:budget` su develop @bfc00f79 (il codice intatto) e sul branch: raw +1,5…+2,2 KB su ogni route; su `/` i chunk iniziali passano da 19 a 20 e il gz sale di 1,4, sulle route della dashboard scendono di uno e il gz resta a ±0,2 (condivisi 537,7 → 537,5; Allocazione 615,0 → 614,9; Storico 785,9 → 786,0, sul tetto). `/` passa il tetto di 0,2 KB: entro 1 KB, senza OK. |
| 2026-11-22 | (condivisi) e quindici route | condivisi 537 → 538 (536,3 → 537,6) · Panoramica 635 → 636 (634,5 → 636,0) · Allocazione 614 → 615 (613,5 → 614,9) · Analisi 659 → 661 (658,8 → 660,3) · Patrimonio 748 → 750 (748,0 → 749,6) · Assistente 757 → 759 (756,9 → 758,4) · Cashflow 797 → 799 (796,7 → 798,2) · FIRE 745 → 746 (744,1 → 745,6) · Hall of Fame 626 → 627 (625,1 → 626,5) · Storico 785 → 786 (784,5 → 785,9) · Previdenza 684 → 686 (683,8 → 685,2) · Rendimenti 662 → 663 (661,6 → 663,0) · Impostazioni 725 → 727 (724,6 → 726,1) · Compravendita 600 → 601 (599,1 → 600,4) · Piano di accumulo 682 → 683 (681,4 → 682,7); la landing, /login e /register sotto il tetto | #574 | **Il costume sulla shell, i portali e i controlli** (doc/guide/temi.md § Il costume): `useCostumeScopeProps` in otto primitive portalizzate, che ora importano `ColorThemeContext`, le due classi del raggio e gli emblemi di Patrimonio e Cashflow — +1,3 KB gz nel condiviso, +1,3…+1,6 su ogni route della dashboard. Stessa macchina (Windows, Node 24, `perf:build`), stesso giorno, develop @7384fa0c con le modifiche in stash. Sette route oltre il tetto di più di 1 KB: OK del proprietario 2026-11-22. `mobile:budget` identico a develop sulla stessa build, 60 voci su 60. Poi la lettura di `oklab()` in `colorParse.ts` (il confronto della neutralità, rosso sulla corsa intera): Panoramica 636 → 637 (636,1) e Rendimenti 663 → 664 (663,1) con `npm run build`, entro 1 KB. |
| 2026-11-22 | / · FIRE · /login | / 524 → 525 (524,0 → 524,1) · FIRE 744 → 745 (744,0 → 744,1) · /login 478 → 479 (478,0 → 478,1); le altre route +0,1–0,3 sotto il tetto | #569 | **Il tema Egeo** (doc/guide/temi.md § Per-theme measures): una voce in `COLOR_THEME_META`, l'emblema (il tempio) in `THEME_EMBLEMS` e gli `@font-face` di Marcellus (`preload: false`) nel CSS radice. Stessa macchina (Windows, Node 24), stesso giorno, `perf:build` + `perf:budget` su develop @b84e6015 (le modifiche in stash) e sul branch; `mobile:budget` identico a develop (60 voci, 0 differenze; rosse le due note, Centri 1024 e Allocazione 1024). Entro 1 KB: senza OK. |
| 2026-11-22 | /dashboard · /dashboard/hall-of-fame | /dashboard 634 → 635 (634,1) · hall-of-fame 625 → 626 (625,1) | #571 | **Il ritiro dell'Egeo**: nessun codice nuovo sulla route; le due route erano a 0,1 KB dal tetto prima dell'Egeo e il suo CSS radice le ha spinte oltre. Stessa macchina (Windows, Node 24), stesso giorno: `npm run build` + `perf:budget -- --dist=.next` leggono 634,1 e 625,1 anche su develop @905c76c4 (le modifiche in stash). Entro 1 KB: senza OK. |
| 2026-11-22 | /dashboard/assets/compravendita | 599 → 600 (599,0 → 599,1) | #572 | **Il tema Orbita** (doc/guide/temi.md § Per-theme measures): una voce in `COLOR_THEME_META`, l'emblema (il pianeta) in `THEME_EMBLEMS`, la barra delle risorse (`ResourceBar`, `selectResourceBar`) e gli `@font-face` di Chakra Petch (`preload: false`) nel CSS radice. Stessa macchina (Windows, Node 24), stesso giorno, `perf:build` + `perf:budget` su develop @2ff9395a (le modifiche in stash) e sul branch: /dashboard 634,0 → 634,5 (+0,5, tetto 635 non toccato), condiviso +0,1, le altre route +0,0–0,1. Entro 1 KB: senza OK. |
| 2026-11-21 | (condivisi) e undici route | condivisi 536 → 537 (534,7 → 536,1) · / 523 → 524 (521,8 → 524,0) · Allocazione 612 → 614 (611,8 → 613,2) · Patrimonio 747 → 748 (746,2 → 747,8) · Assistente 756 → 757 (755,1 → 756,6) · Hall of Fame 624 → 625 (623,3 → 624,9) · Storico 783 → 785 (782,7 → 784,2) · Previdenza 683 → 684 (682,0 → 683,6) · Rendimenti 660 → 662 (659,8 → 661,4) · register 479 → 480 (478,7 → 479,3) · Compravendita 598 → 599 (597,4 → 598,8) · Piano 680 → 682 (679,7 → 681,1) | #567 | **Il contratto del costume** (DESIGN.md → The Costume Rule; doc/guide/temi.md § Il costume): `COLOR_THEME_META` e `buildColorThemeInitScript`, il contesto dello scope, `theme-costume.tsx` (gli emblemi, vuoti finché nessun tema veste un costume) in `PageHeader`, `HeadingText` e `splitHeadingFigures` in `Tile` e `PageVerdict`. Geist da solo aveva lasciato `perf:budget` identico route per route. La prima misura leggeva +2,2 KB gz nel condiviso con un chunk in più (22 → 23): il contesto in un modulo suo (`CostumeScopeContext.tsx`), importato da `PageHeader`, dal layout e da `ResponsiveModal`, faceva ritagliare a Turbopack un chunk condiviso nuovo, con skeleton e hook Radix spostati e compressi peggio. Il contesto e i due hook vivono ora in `ColorThemeContext.tsx`, che ogni pagina carica già (`CostumeScopeContext.tsx` tiene `CostumeScope` e li riesporta): 22 chunk, +1,4 KB gz, codice vero del contratto. Misura `perf:build` + `perf:budget` su questa macchina (Windows, Node 24), develop @fb164f56 contro il branch, lo stesso giorno. Quattro route oltre 1 KB: OK del proprietario in sessione; `mobile:budget` identico al solo Geist (60 voci, 0 differenze). |
| 2026-11-20 | Consulente (senza tetto) · Allocazione | Consulente 696,1 → 700,9 (raw 2244,5 → 2259,2; 31 → 32 chunk iniziali) · Allocazione 611,8 → 611,8, tetto 612 invariato | — | **Un solo «Applica»** (doc/guide/consulente-piano.md § The book and «Applica»): sul primo carico della route arrivano il flusso di `ConsulenteReport.tsx` (`apply()` e `createPlan()`, che importano l'esecutore solo con `import()`), le frasi di `ADVICE_PLAN_TICK_COPY` e `describeAdvicePlanSummary` in `allocationAdviceNarrative.ts`, il blocco «Crea il piano di accumulo» di `ConsulenteBookPages.tsx`, la chiave `adviceQuotes` e `useSettings`. Restano fuori, pigri: la spunta `ConsulentePlanTick` (chunk `0tpehow1lapjh.js`, 6,5 KB gz — `buildAdvicePlan`, `refreshOperatingPlanFacts`, `useAdviceQuotes`) e l'esecutore `advicePlanService.ts` (chunk `42s9608fmlt7e.js`, 10,3 KB gz — `executeAdvicePlan`, `createAndActivatePlan`, `revisePlan`); il primo chunk ne legge solo il nome (`n.executeAdvicePlan`, `n.AdvicePlanError`), e `__tests__/allocationAdviceDocument.test.ts` tiene il confine sui sorgenti. Misurata sull'HTML servito da `perf:serve` con `extractInitialChunks` e gzip dei chunk iniziali, prima develop @3cb34dfc (il branch in uno stash) e dopo il branch, stessa macchina (Windows, Node 24, `perf:build`), stesso giorno. Allocazione invariata: «Dal Consulente» e la sua finestra vivevano nella tab pigra. Nessun tetto alzato; `mobile:budget` identico a develop (60 voci, 0 differenze). |
| 2026-11-19 | Consulente (senza tetto) · Allocazione | Consulente 693,9 → 696,1 (raw 2237,7 → 2244,5) · Allocazione 611,3 → 611,8, tetto 612 invariato | #559 | **Il piano operativo del Consulente** (doc/guide/consulente-piano.md): la pagina «Il piano operativo» (`planPieces`), la riga su «Applica» e `useConsulentePlan`, `operatingPlanOf` e le frasi in `operatingPlan.ts` (zod-free: lo schema e i fatti restano sul server). `/dashboard/allocation/consulente` è dinamica (ƒ), quindi `perf:budget` non la elenca: misurata sull'HTML servito da `perf:serve` con `extractInitialChunks` e gzip dei 31 chunk iniziali, prima develop @55b210f9 (il branch in uno stash) e dopo il branch, stessa macchina (Windows, Node 24, `perf:build`), stesso giorno. Nessun tetto alzato. |
| 2026-11-19 | Impostazioni, Cashflow | Impostazioni 724 → 725 (724,0 → 724,3), Cashflow 796 → 797 (796,0 → 796,1) | #557 | **Le vendite nel calendario e «Conto per gli investimenti»** (doc/guide/accumulo.md, impostazioni.md): la terza riga di «Conti di default» in Impostazioni › Spese e il campo `investmentCashAssetId` nelle cinque sedi, la lettura delle impostazioni importata anche da Cashflow. L'implementazione aveva misurato sulla build `.next-perf` (+0,0…+0,2, sotto ogni tetto); la sessione di ritiro (2026-11-19) con `npm run build` sulla stessa macchina (Windows, Node 24) e lo stesso giorno legge develop @b57ada16 contro @875f4882, e il ritiro stesso non cambia codice eseguibile (gli stessi valori con le sue modifiche in uno stash). Entro 1 KB: alzati senza chiedere. |
| 2026-11-21 | Piano di accumulo | 679 → 680 (678,2 → 679,4) | #565 | **Rivedere nel percorso** (doc/guide/accumulo.md § Rivedere): il percorso impara la revisione — `planPath.ts` (`initialRevisionDraft`, `planPathToRevision`, `previewPlanPathRevision`, `restorePlanRow`) e `planPathNarrative.ts` (il riepilogo della revisione, le righe delle vendite che cambiano); `revisePlan` e `buildRevisedPlan` erano già nei moduli della route. Stessa macchina (Windows, Node 24), stesso giorno, develop @07d0c680 in un worktree con `npm ci` contro il branch; le altre route ±0,1, Allocazione 611,7 → 611,8 (tetto 612). La finestra cancellata viveva nel chunk pigro della tab: il chunk della finestra (62,7 KB gz) non c'è più, quello della tab 18,0 → 16,2, tutti i chunk su disco 3214,6 → 3199,3 KB gz. Entro 1 KB: senza OK. Misurata la prima volta con `searchParams` nella pagina: la route diventava dinamica e perf:budget non la leggeva — `?da=modello` ora letto nel client |
| 2026-11-20 | Patrimonio · Piano di accumulo (nuova) | Patrimonio 746 → 747 (745,0 → 746,2) · /dashboard/allocation/piano 679 (678,0) | #563 | **Il percorso guidato del piano di accumulo** (doc/guide/accumulo.md § Il percorso: creare e rivedere): nessun codice nuovo su Patrimonio — la route nuova condivide AssetDialog, lazyComponent e i moduli del piano, e Next ridivide i chunk iniziali di Patrimonio (15 → 16, uno nuovo da 3,4 KB). Stessa macchina (Windows, Node 24), stesso giorno, develop @a3d7a0ef in un worktree con `npm ci` contro il branch; le altre route ±0,1. Sopra 1 KB: OK del proprietario 2026-11-20 |
| 2026-11-18 | Allocazione | 611 → 612 (610,7 → 611,1) | #553 | **Il Consulente e il piano di accumulo** (doc/guide/accumulo.md § Dal Consulente): la finestra «Dal Consulente», l'ottimizzatore e il suo seme restano nella tab pigra (Accumulo li portava già con `ObiettiviTile`); sul primo chunk arrivano la prop `advice` della tab, `handoffProposalOf` / `applyHandoffOf` in `allocationAdviceDocument.ts` e le tre frasi di «Applica» in `allocationAdviceNarrative.ts`, moduli che la pagina importa già. Prima: develop @0099f9e0 (lo stash del branch); dopo: il branch, stessa macchina (Windows, Node 24, `perf:build`), stesso giorno. Entro 1 KB. |
| 2026-11-18 | Analisi | Analisi 658 → 659 (658,0 → 658,1) | #551 | **«Con vendite mirate»** (doc/guide/ottimizzatore.md): nessun codice nuovo sulla route — l'ottimizzatore e il dialogo restano nella tab Accumulo, caricata su richiesta. Stessa macchina (Windows, Node 24), stesso giorno, `perf:build` + `perf:budget`: develop @301ecffd in un worktree con `npm ci` dentro (la junction di `node_modules` non passa a Turbopack) contro il branch. Ogni route si muove di ±0,1–0,2 KB gz (condivisi −0,1, landing +0,2, Allocazione 610,7 → 610,7): i chunk si ridividono; Analisi, che era AL tetto, lo passa di 0,1. Tetto alzato entro 1 KB. |
| 2026-11-17 | Impostazioni | 723 → 724 (722,6 → 723,7) | branch `feat/portafoglio-modello` | **Il portafoglio modello** (doc/guide/ottimizzatore.md): la scheda Allocazione mostra «Criteri del modello» in sola lettura (`IdealAllocationSummary`, le frasi in `settingsNarrative.ts`, il default in `lib/constants/idealAllocation.ts`: Impostazioni non importa né l'ottimizzatore né la sua narrativa, U7) e `assetAllocationService` serializza il campo. Allocazione era salita a 612,8 (tetto 611) perché la pagina importava `buildModelBasis`, e con lui tutto `modelPortfolio.ts`: la base del modello ora si costruisce dentro la tab pigra e la pagina torna a 610,6, tetto invariato. Il «prima» è la misura del 2026-11-16 (develop @d2e8a1a4), non rimisurata su @8a9d2840. Stessa macchina (Windows, Node 24, Next 16.4.6, `perf:build`). Entro 1 KB. |
| 2026-11-17 | Allocazione · Patrimonio · Compravendita | Allocazione 606 → 611 (605,9 → 610,5) · Patrimonio 744 → 746 (743,4 → 745,1) · Compravendita 597 → 598 (596,8 → 597,1) | branch `feat/accumulo` | **Allocazione › Accumulo** (doc/guide/accumulo.md): la tab Accumulo è un `lazyComponent` precaricato all'idle, ma la pagina porta ora la barra delle tab (`PageTabs`, con il Tabs di Radix: ~2,7 KB gz misurati con le source map), `lazy-component` e `AccumuloTabSkeleton`, e la nota del Piano (`describePacOverlap`, `findPacSubstitutions`). La lettura dei piani e il calcolo del mese erano nel primo chunk (611,6): ora arrivano su richiesta (`useAccumulationPlans` importa il servizio nella query, `usePacMonth` importa `accumuloMonth` quando un piano è attivo), −1,2. Togliere Radix dalla sola Allocazione darebbe ~608,7, fuori dal primitivo comune: scartato. Patrimonio: «Mai comprato» (`tradedAssetIds`, `createdEmpty`). L'Assistente era salito a 757,3 (tetto 756): con `buildCashflowBlock` importato anche da un hook del client (`useMonthlySavingsMedian`), Turbopack portava `cashflowBlock.ts` intero (8,8 KB raw) dove prima stava il solo frammento di `buildCashAccountLines` (338 B); `buildCashAccountLines` ora vive in `lib/utils/cashAccountLines.ts` e l'Assistente torna a 754,2, tetto invariato. Stessa macchina (Windows, Node 24, `perf:build`), develop @36ac3325 nello stesso giorno. OK del proprietario 2026-11-17 per Allocazione e Patrimonio; Compravendita entro 1 KB. |
| 2026-11-16 | Condivisi · Panoramica · Patrimonio · Cashflow · FIRE · Hall of Fame · Storico · Rendimenti · Impostazioni | condivisi 535 → 536 (534,4 → 535,2) · Panoramica 633 → 634 (632,3 → 633,2) · Patrimonio 743 → 744 (742,4 → 743,4) · Cashflow 795 → 796 (794,9 → 795,9) · FIRE 743 → 744 (742,6 → 743,5) · Hall of Fame 622 → 624 (621,8 → 623,5) · Storico 781 → 783 (779,5 → 782,1) · Rendimenti 659 → 660 (658,9 → 659,2) · Impostazioni 722 → 723 (721,4 → 722,6) | #544 | **L’Assistente solo chat** (doc/guide/assistente.md § The page as a chat): il «⋯» dell'header è un `DropdownMenu`; importato anche dall'Assistente, il menu Radix (modulo da 6,8 KB gz) e l'icona `MoreHorizontal` escono dal modulo della shell (22,3 → 16,1 KB gz) in un modulo condiviso loro, un chunk in più su ogni route (21 → 22 condivisi). Gli stessi byte di modulo, la perdita è la compressione del chunk diviso (provato confrontando i moduli delle due build, non solo i totali); nessun codice nuovo sulle otto route. L'Assistente scende 755,3 → 753,5 (il popover delle Preferenze e il selettore del periodo escono), tetto invariato a 756. Develop @d2e8a1a4 misurato due volte con `perf:build` (identico) e il branch con `perf:build`, stessa macchina (Windows, Node 24), `git stash -u` sullo stesso checkout. Due voci oltre 1 KB (Hall of Fame +1,5, Storico +1,1): OK del proprietario 2026-11-16. |
| 2026-11-16 | Analisi, Previdenza, Rendimenti, Cashflow, Allocazione | Analisi 656 → 658 (654,7 → 657,1), Previdenza 682 → 683 (680,8 → 682,1), Rendimenti 658 → 659 (658,1 → 659), Cashflow 794 → 795 (794,2 → 795), Allocazione 605 → 606 (605 → 605,2) | #540 | **Il ritiro di Analisi «Classifica»**: nessun codice nuovo nel ritiro (commenti e test). Su questa macchina (Windows, Node 24, `npm run build`) le cinque rotte leggevano rosso; misurato il develop di prima di #540 (564b887f) contro quello di dopo (fbe01ae3) sulla stessa macchina, le differenze sono di #540: Analisi +2,4 (come sul Mac, 653,3 → 655,7), Previdenza +1,3, Rendimenti +0,9, Cashflow +0,8, Allocazione +0,2 — `components/ui/ranked-rows.tsx`, che #540 allarga con `layout="stacked"`, è nel JS iniziale di Previdenza (`VersatoTile`) e di Allocazione (`EsposizioneTile`) e non solo, e la sessione di #540 aveva misurato sul Mac la sola Analisi. Cashflow e Rendimenti erano già rossi qui prima di #540 (tetti posati sul Mac). Tetti alzati ai valori di questa macchina, OK del proprietario 2026-11-16 |
| 2026-11-15 | Analisi | Analisi 655 → 656 (653,3 → 655,7) | #540 | **Analisi «Classifica»** (doc/guide/cashflow-analisi.md): `FlussoTile` esce dal JS iniziale (un `lazyComponent` di «Dettaglio», precaricato all'idle) e il chunk proprio di Analisi scende 47,5 → 38,1 KB gz, ma entrano l'anello (`RingChart`, 7,7 KB gz) e le tessere nuove: 654,9, sotto il tetto, accettato dal proprietario contro la stima della spec, ≤ 654. Poi i tre ritocchi del collaudo sul mirror (Spese maggiori su due righe, `lib/utils/smoothScroll.ts` per l'andata e il ritorno dalla Scheda, l'asse del Trend) +0,8: tetto alzato di 1 entro la regola di 1 KB. Misure prima/dopo sulla stessa macchina, `.next-perf` |
| 2026-11-15 | Patrimonio | Patrimonio 742 → 743 | #538 | **L'anello nelle tessere minori** (2026-11-15, DESIGN.md → The Ring Rule, doc/guide/grafici.md § The ring): su Patrimonio «Mutuo» (`mortgageRingSegments`, `mortgageYearPaid`) e «Intestatari» (`lib/utils/ownershipRing.ts`) diventano anelli, con le chiavi colore delle righe. Stessa macchina (Windows, Node 24), stesso giorno, `perf:build` + `perf:budget` su `develop` (le modifiche in stash) e sul branch: Patrimonio 741,3 → 742,7 (742,6 prima di «Carico» ad anello, aggiunto al collaudo) · Cashflow 793,5 → 794,0 (su 794) · Panoramica 632,7 → 632,1 · Previdenza 681,2 → 680,6. **La landing / 522,1 → 522,3** (su 523) senza codice nuovo nei suoi chunk: stesse stringhe, +58 byte raw su tre chunk che Turbopack raggruppa in altro modo; un builder spostato in un modulo suo non la muove (provato e annullato). Accettata dal proprietario 2026-11-15, nessun tetto alzato. Patrimonio entro 1 KB gz sopra il tetto: alzato senza l'OK. |
| 2026-11-15 | Landing · Panoramica · Analisi · Patrimonio · Assistente · Cashflow · Storico · Previdenza · Impostazioni · Compravendita | / 522 → 523 · Panoramica 632 → 633 · Analisi 654 → 655 · Patrimonio 740 → 742 · Assistente 754 → 756 · Cashflow 792 → 794 · Storico 780 → 781 · Previdenza 680 → 682 · Impostazioni 721 → 722 · Compravendita 596 → 597 | — | **Nessun codice nuovo: la macchina** (il ritiro dell'anello delle parti). Su Windows, Node 24, `npm run build` + `perf:budget` leggono / 522,2 · Panoramica 632,8 · Analisi 654,6 · Patrimonio 741,4 · Assistente 755,3 · Cashflow 793,6 · Storico 780,7 · Previdenza 681,3 · Impostazioni 721,6 · Compravendita 596,1 KB gz, e le STESSE cifre sull'albero d'app di `develop` @25734a00 (il ritiro cambiava un solo commento, tolto per la misura): i tetti di #536 e dei ritiri prima erano misurati sul Mac. La regola del commit genitore qui sopra; OK del proprietario 2026-11-15. I tetti sono la misura arrotondata su. |
| 2026-11-15 | Landing · Panoramica · Patrimonio · Cashflow · Previdenza | / 521 → 522 · Panoramica 628 → 632 · Patrimonio 738 → 740 · Cashflow 790 → 792 · Previdenza 678 → 680 | #536 | **L'anello delle parti** (DESIGN.md → The Ring Rule): `components/ui/ring-chart.tsx` e `lib/utils/ringChart.ts` sulle cinque case (Previdenza «Versato», «Entrate per categoria» su Tracciamento e sulla Panoramica, Panoramica «Composizione», Patrimonio «Classi», e la landing che rende la Composizione), la modalità legenda di `RankedRows`. Stessa macchina (macOS), stesso giorno, `perf:build` + `perf:budget` su `develop` @d2188555 in un worktree (`cp -Rc node_modules`) e sul branch: / 518,7 → 521,1 · Panoramica 627,4 → 631,4 (31 → 32 chunk iniziali; 631,2 prima delle Entrate della Panoramica ad anello) · Patrimonio 737,8 → 739,7 · Cashflow 789,0 → 791,7 · Previdenza 676,8 → 679,8; Assistente 753,7 → 753,7. **Un import tolto nello stesso branch**: `compositionRing` stava in `overviewSummary.ts` e `ComposizioneTile` portava nella landing e nella Panoramica anche `patrimonioNarrative` e `savingsRate` (/ 522,4, Patrimonio 741,4, Assistente 754,4 sopra il tetto); in `lib/utils/compositionRing.ts` / scende di 1,3, Patrimonio di 1,7, l'Assistente torna al valore di `develop`, la Panoramica sale di 1,0 perché i chunk si ridividono. Oltre 1 KB: OK del proprietario 2026-11-15. I tetti sono la misura arrotondata su. |
| 2026-11-15 | Patrimonio · Cashflow | Patrimonio 737 → 738 · Cashflow 789 → 790 | #534 | **La commissione di un'operazione come riga di spesa** (2026-11-15, doc/guide/registro-operazioni.md § The fee as a spending row): `TransactionDialog` e `AssetDialog` leggono la categoria delle commissioni (`useExpenseCategories` + `useSettings`) e dicono dove va la commissione, `TaxCalculatorModal` il costo fiscale, la riga di una commissione è bloccata in `ExpenseDialog`, `ExpenseTable` e `TransactionFeed`, le frasi nuove stanno in `dialogNarrative.ts`. develop → branch, stessa build `.next-perf` e stesso giorno su questa macchina (macOS): Patrimonio 735,4 → 737,8 KB gz, Cashflow 788,1 → 789,0 (789,1 con `npm run build`); le altre route +0,0…+1,5, sotto il tetto; entro 1 KB gz, la soglia sotto cui un tetto si alza senza l'OK del proprietario (2026-11-12). |
| 2026-11-12 | 10 route | Panoramica 627 → 628 · Allocazione 604 → 605 · Patrimonio 735 → 737 · Assistente 753 → 754 · Cashflow 787 → 789 · FIRE 742 → 743 · Hall of Fame 621 → 622 · Storico 779 → 780 · Previdenza 677 → 678 · Compravendita 595 → 596 | branch `docs/ritiro-ai-07` | **La macchina, non il codice** (OK del proprietario 2026-11-12): lo stesso develop @55cc4dcf, che sul Mac della sessione del libro passava, qui (Windows, Node 24.18) è rosso su dieci route, da +0,2 a +1,1 KB gz; due build danno gli stessi numeri, e anche con Node 24.22.2 (quello del Mac) — lo zlib non c'entra. Misurato anche PRIMA del libro (2219411c): già sopra il tetto con gli stessi scarti (Allocazione 604,6, Patrimonio 736,1, Cashflow 787,9, Storico 779,9, Previdenza 677,1…), quindi il libro aggiunge i suoi +0,2 su Allocazione come sul Mac e il resto è la macchina. Il fix del focus del ritiro (`useSceneTurn`) non sposta un byte misurabile. I tetti salgono alla misura arrotondata in su, non a +2%. |
| 2026-11-11 | Cashflow | Cashflow 786 → 787 | #517 | **Il report del Consulente come libro** (2026-11-11, doc/guide/consulente-libro.md): nessun codice nuovo su Cashflow — i KB raw della route sono gli stessi (2507,7 prima e dopo) — ma i moduli nuovi del libro (`allocationAdviceBook.ts`, `ConsulenteBook.tsx`, `ConsulenteBookPages.tsx`, `useSceneTurn.ts`) rinumerano gli id dei moduli e il gzip di ogni route si sposta di ±0,1–0,3 (Panoramica −0,2, Analisi −0,3, Allocazione +0,2 a 603,6 su 604): Cashflow, che era esattamente sul tetto, passa a 786,2. `npm run build` di develop (2219411c) e del branch sulla stessa macchina. La route del Consulente, senza tetto, 672,2 → 690,1 KB gz: «Indice» porta `ResponsiveModal` (Drawer e Dialog). OK del proprietario, 2026-11-11. |
| 2026-11-11 | Assistente · Patrimonio · Storico | Assistente 740 → 753 · Patrimonio 733 → 735 · Storico 778 → 779 | #514 | **Registra chiede i dettagli e scrive ogni tipo di riga** (2026-11-11, doc/guide/assistente-registra.md § Registra): la card domanda (`AssistantQuestionBlock` su `QuestionCard`: `ChoiceList`, radio-group), il resolver dei trasferimenti (anche su un immobile), delle rate, delle serie, delle commissioni e delle categorie nuove, con i moduli che legge (`mortgageRepayment`, `propertyTransfer`, `recurrenceDates`, `expenseFee`): Assistente 738,1 → 751,4 KB gz, `perf:build` del branch e di develop (c9f1682b, in un worktree con `node_modules` copiato, non collegato) sulla stessa macchina. **Tolto nello stesso branch**: `categoryMatchKey` stava in `lib/utils/expenseImport.ts`, che importa papaparse, e lo portava sulla pagina (759,6 → 751,4, −8,2): ora vive in `lib/utils/expenseCategoryMatching.ts`. Patrimonio 732,8 → 734,4 e Storico 777,5 → 778,3 per il codice condiviso (`ExpenseDialog` con i valori iniziali nuovi, `dialogNarrative`, `newSubCategoryId`); Cashflow 785,3 → 786,0, nel tetto. Tetti alla misura arrotondata su più un margine minimo. OK del proprietario, 2026-11-11. |
| 2026-11-11 | Assistente | Assistente 738 → 740 | #513 | **I quattro fix a runtime del ritiro della spec di Registra** (2026-11-11, doc/guide/assistente-registra.md § Registra): `listNestedFencedBlocks` (un blocco obiettivo dentro una citazione o un elenco resta una card), il mese della riga salvata sull'esito, il giorno riletto all'ingresso in Registra, l'avviso della card obiettivo quando l'esito non si salva: 737,6 → 738,1 KB gz (`npm run build`), un decimo sopra il tetto di 738. Tetto a 740 e non alla misura: i dettagli di Registra (riga sopra, #514) aggiungono altro alla stessa pagina e il prossimo rialzo resta una decisione. Cashflow fermo a 785,4 su 786. OK del proprietario, 2026-11-11. |
| 2026-11-10 | Assistente | Assistente 713 → 738 | #512 | **Assistente › Registra** (2026-11-10, doc/guide/assistente-registra.md § Registra): la pagina porta la card che scrive la riga a «Conferma» (`ExpenseProposalCard` con `createExpenseSettledOnDate`, `applyDebtRepayments`, `applyBalanceEffects`), il protocollo `expense-proposal` (`lib/utils/expenseProposal.ts`, zod), il contesto puro (`assistantRegisterContext.ts`) e le quattro letture di `RegisterRefsContext` (categorie, conti, impostazioni, centri): 712,9 → 737,5 KB gz (33 → 34 chunk, `perf:build` sulla stessa macchina), 737,6 sul codice finale. `ExpenseDialog` resta fuori dal primo caricamento (`lazyComponent`, precaricato su hover e focus di «Modifica»). Provato e scartato: i tre servizi di scrittura caricati a «Conferma» tolgono 0,9 KB (736,6), perché `useExpenseCategories` porta già `expenseService`. Cashflow 784,4 → 785,3 su 786 con l'atterraggio sulla riga (`?row=`), sotto il tetto. OK del proprietario, 2026-11-10. |
| 2026-11-08 | Assistente · Cashflow | Assistente 712 → 713 · Cashflow 785 → 786 | #509 | **Il colloquio del Consulente** (2026-11-08): lo schema di una risposta (`lib/utils/questionSet.ts`, `z.union` sul valore) e quello della tornata salvata (`interviewRoundStoredSchema`, `z.coerce.date()`) usano due API di zod che nessun modulo del client usava, e Turbopack le aggiunge al chunk di zod che cinque route hanno nel primo carico (Patrimonio, Assistente, Cashflow, Previdenza, Impostazioni): 113,9 → 120,5 KB raw, +1,5 KB gz su ciascuna. Stessa macchina, stessa sessione, `npm run build` + `perf:budget` prima (stash del lavoro) e dopo: Assistente 711,2 → 712,9, Cashflow 784,2 → 785,7; Patrimonio 732,3 su 733, Previdenza 676,2 su 677 e Impostazioni 719,1 su 721 restano sotto. **Allocazione** 603,4 → 603,8 su 604, ma solo dopo una correzione: nella prima build `describeRoundCount` stava in `allocationAdviceInterview.ts`, che arriva a zod via `questionSet`, e la pagina Allocazione — che carica la narrativa del Consulente per `describeReviewBy` — saliva a 637,9 con zod intero nel primo carico; la funzione è nella narrativa, e il commento di `allocationAdviceInterview.ts` dice perché nessun modulo che la pagina Allocazione carica può importarlo. La pagina del Consulente, dinamica e senza tetto, 671,0 KB gz sugli script del suo HTML (build servita con `next start`, somma gzip degli `<script src>`: il metodo di `perf:budget`, che legge solo le route prerenderizzate). |
| 2026-11-07 | Panoramica · Storico · Compravendita | Panoramica 626 → 627 · Storico 777 → 778 · Compravendita 594 → 595 | #507 | **Il percorso del Consulente come scena** (2026-11-07; la spec, ritirata, è in `git log -- doc/ai/`): `Tile` legge `lib/constants/aiAccent.ts` per la superficie generata — poche centinaia di byte su ogni route che ha una tessera, Storico 776,6 → 777,9 (33 → 34 chunk iniziali) e Panoramica 625,7 → 626,0, che era a 0,3 dal tetto (626,1 sulla build di `npm run build`, la stessa misura +0,1: le due build differiscono di un decimo su ogni route); la Compravendita prende `ChoiceList` al posto del suo `ChoiceRows`, e la modalità multipla porta `Checkbox` e `useRovingFocus` nel chunk, 593,1 → 594,3. Le altre route restano sotto il tetto (Allocazione 603,3 su 604; la pagina del Consulente, senza tetto, 455,9 → 462,0 sui chunk del suo `entryJSFiles`, + 6,1 KB: `PathRail`, `ChoiceList`, le varianti della scena, `StageRows`). Stessa macchina, stessa sessione, `perf:build` prima/dopo: il «prima» da un worktree staccato su HEAD con `node_modules` in junction e `turbopack: { root }` puntato SOPRA repo e worktree in `next.config.ts` del worktree (Turbopack compila solo sotto la sua root: così la junction passa senza `npm ci`). I tetti sono la misura arrotondata su. |
| 2026-11-06 | Cashflow · Impostazioni | Cashflow 783 → 785 · Impostazioni 720 → 721 | branch `fix/rata-dettaglio-select-mobile-autocomplete` | **Le tendine come foglio dal basso sotto i 769px** (doc/guide/dialog.md): `Select`, `DropdownMenu` e `Popover` leggono `usePopperSheet` e marcano il contenuto, `SearchableCombobox` prende il ramo col `Drawer` di vaul (già nel chunk per `ResponsiveModal`), `Input`/`Textarea` i quattro attributi anti-autofill. Stessa macchina, stessa sessione, `npm run build` + `perf:budget` prima (stash del lavoro) e dopo: Cashflow 782,9 → 784,0 (+1,1), Impostazioni 719,3 → 720,3 (+1,0); le altre route restano sotto il loro tetto. |
| 2026-11-03 | 14 route · Compravendita (nuovo) · i condivisi | Panoramica 623 → 626 · Allocazione 595 → 604 · Analisi 651 → 654 · Patrimonio 707 → 733 · Assistente 700 → 712 · Cashflow 766 → 783 · FIRE 738 → 742 · Hall of Fame 617 → 621 · Storico 773 → 777 · Previdenza 663 → 677 · Rendimenti 653 → 658 · Impostazioni 702 → 720 · /login 474 → 478 · /register 475 → 479 · Compravendita → 594 · condivisi 534 → 535 | #497 | **Tre crescite distinte, misurate commit per commit sulla stessa macchina.** (1) Le funzioni dopo il 2026-10-17 non avevano alzato nessun tetto: `perf:budget` era rosso su `develop` con ogni altro controllo verde. de8bafc9 stava in tutti i tetti anche su questa macchina, quindi la crescita è del codice; i passi maggiori: 952fe509 Patrimonio +8, b08dff8a Patrimonio +2,8, 406049b7 Allocazione +3,8 e Assistente +5,2, d6464235 Impostazioni +13,2 e la route nuova. (2) Due import accidentali tolti nello stesso commit: `patrimonioNarrative` → `assetOwnership` (1c7fea18, da −3 a −6 KB su otto route, landing compresa; +1 su Panoramica e Previdenza, i chunk si ridividono) e la tessera di Impostazioni → la narrativa di Compravendita (d6464235, −8,3). (3) L'aggiornamento: zod 4.4.3 → 4.6.7 +9,6 KB sulle cinque route che lo hanno nel primo carico (Patrimonio, Assistente, Cashflow, Previdenza, Impostazioni), re2js 2.8.6 → 2.9.1 +2,1 KB ovunque (condivisi). **Attribuire una crescita**: un worktree, `npm ci` DENTRO il worktree (Turbopack rifiuta una junction di `node_modules` fuori dalla sua root: «Could not find the Next.js package»), `git checkout --detach <commit>`, `npm run build`, `perf:budget`; il modulo da guardare è un import di VALORE che era di soli tipi (doc/guide/patrimonio.md § Files, voce Intestatari; il commento di `types/realEstateOperation.ts`). |
| 2026-10-16 | Allocazione · Analisi · Patrimonio · Cashflow · FIRE · Hall of Fame · Storico · Previdenza · Rendimenti · Impostazioni | 593 → 595 · 648 → 651 · 704 → 707 · 764 → 766 · 736 → 738 · 615 → 617 · 772 → 773 · 661 → 663 · 651 → 653 · 701 → 702 | #467 (ritiro) | **Lo stage del tablet in orizzontale** (DESIGN.md → The First-Screen Rule e The Closed-Row Rule): la rail di icone `components/layout/TabletRail.tsx` nel layout di ogni pagina della dashboard, e le risposte delle righe chiuse — `components/ui/row-answers.tsx` e una funzione `describe*ClosedAnswers` per pagina. Stessa macchina, stessa sessione: la build del codice mergiato (conservata per la prova N / N+1) e quella del ritiro, `perf:budget` sulle due: Allocazione 592,6 → 595, Analisi 647,6 → 650,5, Patrimonio 703,7 → 706,8, Cashflow 763,3 → 765,9, FIRE 735,4 → 737,7, Hall of Fame 613,8 → 616,2, Storico 770,1 → 772,6, Previdenza 660,6 → 663, Rendimenti 649,7 → 652,5 (32 → 33 chunk iniziali), Impostazioni 699,7 → 701,6 (condivisi fermi a 265); sotto i loro tetti Panoramica 613,4 → 616,2, Assistente 689,9 → 692, la landing 513,5 → 515,3, login e register +1,1. I tetti sono la misura arrotondata su, OK del proprietario in sessione |
| 2026-10-16 | Patrimonio | 703 → 704 | #466 | **La composizione tablet** (DESIGN.md → The First-Screen Rule; AGENTS.md § Tailwind Breakpoints and Responsive Layout): le diciannove griglie composte prendono `lib/utils/tabletComposition.ts` e `lib/hooks/useTabletComposition.ts` (il layout puro e tre funzioni di classe e stile) e ogni cella una classe e uno stile in più. Stessa macchina, stessa sessione, `perf:build` prima/dopo: Patrimonio 702,8 → 703,7 (condivisi fermi a 265); sotto i loro tetti Panoramica 612,5 → 613,4, Allocazione 590,9 → 592,6, Analisi 646,6 → 647,5, Cashflow 762,3 → 763,3, FIRE 734,1 → 735,4, Hall of Fame 612,9 → 613,8, Storico 769,2 → 770,1, Previdenza 659,6 → 660,6, Rendimenti 648,7 → 649,7. La prima versione (il `collapse` avvolto con `flushSync`) pesava ~0,7 KB in più per route e ne mandava cinque oltre il tetto; con la colonna di righe che si aprono sul posto resta Patrimonio. Il tetto è la misura arrotondata su, scelta del proprietario in sessione |
| 2026-10-15 | Patrimonio | 702 → 703 | #464 | **La composizione mobile di Allocazione, Previdenza e FIRE** (le guide § Composizione mobile): Patrimonio non importa nulla della spec, ma con le primitive della composizione mobile (2026-10-10) su nove route Turbopack riequilibra i chunk comuni — stessa macchina, stessa sessione, `perf:build` prima/dopo: Patrimonio 701,4 → 702,8 (35 chunk iniziali, condivisi fermi a 265), Analisi 645,2 → 646,6 e Storico 768,6 → 769,2 sotto i loro tetti; le tre route della spec Allocazione 586,3 → 590,7, Previdenza 654,9 → 659,5, FIRE 728,4 → 734,1 (le primitive, i selettori, `FireLockScope`) sotto i loro. Il tetto è 703 per scelta del proprietario in sessione |
| 2026-10-14 | Patrimonio · Cashflow | Patrimonio 699 → 702 · Cashflow 763 → 764 | #462 | **La composizione mobile di Patrimonio** (doc/guide/patrimonio.md § Composizione mobile): la route carica ora le primitive della composizione mobile (2026-10-10) — `VerdictStrip`, `PageRest`, `useMobileSections`, `TileRowShell` su Radix `Collapsible` — come la Panoramica il 2026-10-11. Misura sulla stessa macchina, stessa sessione, `perf:build` prima/dopo: Patrimonio 696,1 → 701,4 (33 → 34 chunk iniziali, condivisi fermi a 265); Analisi 640,5 → 645,2 e Storico 764,7 → 768,6, composte nella stessa spec, restano sotto i loro tetti (648, 772); Hall of Fame 612,8 → 612,9. **Cashflow** sfora senza codice suo: con sei route che caricano le primitive Turbopack le sposta in un chunk comune, che anche Cashflow carica — 761,6 → 763,1, 37 → 38 chunk iniziali (0,1 KB è la prop nuova di `CashflowKpiTrio`). I tetti sono 702 e 764, non la misura +2%: scelte del proprietario in sessione |
| 2026-10-11 | Panoramica · / | Panoramica 608 → 623 · / 511 → 521 | #452 | **La composizione mobile della Panoramica** (doc/guide/panoramica.md § Composizione mobile): la pagina carica ora le primitive della composizione mobile (2026-10-10) — `VerdictStrip`, `PageRest`, `useMobileSections`, `TileRowShell` su Radix `Collapsible` — e il nuovo `lib/utils/overviewSummary.ts`. Misura sulla stessa macchina, stessa sessione, `perf:build` prima/dopo: Panoramica 603,3 → 610,7 (29 → 30 chunk iniziali, condivisi fermi a 265); la landing, che rende le stesse tessere (`CashflowTile` con la didascalia del calendario e `NarrativeText`, `PatrimonioTile` con i blocchi sollevabili), 509,5 → 511,2; Patrimonio 693,8 → 695,1 e Hall of Fame 611,7 → 612 restano sotto i loro tetti. I due tetti sono la misura +2% come per #432 e #436; OK del proprietario in sessione |
| 2026-10-08 | (condivisi) e quattordici route (tutte tranne Assistente) | condivisi 483 → 534 · / 469 → 511 · Panoramica 569 → 608 · Allocazione 553 → 593 · Analisi 611 → 648 · Patrimonio 669 → 699 · Cashflow 732 → 763 · FIRE 698 → 736 · Hall of Fame 574 → 615 · Storico 735 → 772 · Previdenza 631 → 661 · Rendimenti 612 → 651 · Impostazioni 670 → 701 · login 424 → 474 · register 424 → 475 | #436 | **Una dipendenza, non una funzione**: `firebase` 12.13 → 12.19 (`@firebase/firestore` 4.14.1 → 4.17.2, +5% unpacked; auth e app invariati) porta +57 KB gz nel chunk vendor che ogni pagina carica (135,6 → 192,2), e `next` 16.2.12 → 16.4.0 ne toglie 16 (→ 190,7). Misurato a parità dell'altra: condivisi 482,8 → 539,5 con Next 16.2 + firebase 12.19, → 523,5 con Next 16.4. **Non si può restare a 12.13**: `firebase-admin` 14 vuole `@firebase/app` 0.16.2, che solo firebase ≥ 12.19 porta — con ogni versione inferiore `npm ls @firebase/app` ne mostra due e la build muore su «Component auth has not been registered yet» (provato su 12.13, 12.16, 12.18). Il tetto è la misura +2%; l'Assistente resta sotto il suo (680,8 su 700) |
| 2026-10-05 | dodici route (tutte tranne Cashflow, login e register) | / 458 → 469 · Panoramica 546 → 569 · Allocazione 527 → 553 · Analisi 576 → 611 · Patrimonio 733 → 780 · Assistente 670 → 700 · FIRE 667 → 698 · Hall of Fame 545 → 574 · Storico 698 → 735 · Previdenza 601 → 631 · Rendimenti 578 → 612 · Impostazioni 625 → 670 | #432 | Il React Compiler acceso: ogni componente porta la sua memo cache, +20–26% gz sul codice dei componenti (stimato file per file e confermato dalla build). Misura senza / con il compiler, stessa sessione, Mac: condivisi 475,5 → 482,8 (dentro il tetto) · / 452,4 → 459,4 · Panoramica 538,3 → 557,0 · Allocazione 520,5 → 542,0 · Analisi 565,6 → 598,2 · Patrimonio 731,7 → 764,7 · Assistente 660,7 → 686,1 · FIRE 655,3 → 683,7 · Hall of Fame 541,3 → 562,5 · Storico 684,9 → 720,0 · Previdenza 593,5 → 618,0 · Rendimenti 569,4 → 599,5 · Impostazioni 624,3 → 656,7. **Cashflow SCENDE** 736,2 → 717,3 (tetto 744 → 732): con il compiler cresceva a 832,5 e il primo numero a freddo da 616 a 730 ms, quindi le quattro tab non di default sono diventate `lazyComponent` nella stessa spec. I tempi non regrediscono: A/B ravvicinato, 7 run, Cashflow 593 / 593 ms, long task 0 / 0; Analisi (controllo) 920 / 951 |
| 2026-09-30 | (condivisi) | 470 → 483 | #418 | Il condiviso non sale perché una route è cresciuta: `date-fns`, `date-fns-tz`, `lib/utils/dateHelpers.ts` e `lib/utils/formatters.ts` (54 moduli, ~14 KB) che ogni pagina carica stavano in chunk PER PAGINA, una copia a pagina, e ora stanno nei chunk condivisi (analizzatore Turbopack, prima/dopo: l'insieme dei moduli che ogni pagina carica è lo stesso). Misura 464,6 → 473,5. Patrimonio cresce a parte (+7,4, dentro il suo tetto): recharts è ora UN chunk con i moduli di tutti i grafici |

## Il benchmark — «quanto ci mette l'app a mostrare un numero?»

In tre terminali, con gli emulatori e l'account mirror (dati veri, nessuna scrittura in produzione):

```bash
npm run emulators                              # terminale 1
npm run mirror:seed -- <email di produzione>   # una volta; a fine sessione: npm run mirror:remove
npm run perf:build                             # build di produzione in .next-perf, puntata agli emulatori
npm run perf:serve                             # terminale 2: lo standalone su http://localhost:3200
npm run perf:bench -- --runs=3                 # terminale 3: ~3 minuti su 11 route
```

**Le opzioni vanno SEMPRE dopo `--`**: senza, npm le tiene come `npm_config_*` e lo script non le vede. **E da
PowerShell 5.1 il `--` viene mangiato** (2026-09-28): `npm run perf:budget -- --dist=.next-perf` ha letto in silenzio la
`.next` di due settimane prima — la riga `[perf:budget] build <dir> (BUILD_ID of <data>)` in testa dice quale build sta
leggendo, e da Git Bash i due comandi ricevono le opzioni. `--email=`
(default `mirror@example.com`), `--runs=`, `--routes=assets,history` (nomi di `routes.json`, con o senza
`/dashboard/`, o il nome della pagina), `--warm-only`, `--cold-only`, `--mobile` (390×844 e CPU 4×), `--cpu=N`,
`--revisit` (il secondo caricamento della route dopo una prima visita: la cache persistita, § Revisit). La porta è :3200 perché :3000 è
il server del giro e :3100 quello di Playwright (che dal 2026-11-16 usa lo stesso script sulla sua build, `--port=3100
--dist=.next-e2e-build`: doc/guide/e2e-suite.md § The suite's speed; senza opzioni `perf:serve` resta :3200 e
`.next-perf`). `perf:serve` cerca `server.js` sotto `.next-perf/standalone/`, perché
Next ci ricopia il percorso del progetto: su un checkout Windows sta in `Documents/GitHub/net-worth-tracker/`. Un `perf:serve`
rimasto vivo tiene quella cartella e fa fallire il `perf:build` successivo con `EBUSY: rmdir …/standalone` (2026-10-12):
prima della build si ferma per PID (`Get-CimInstance Win32_Process … -match 'perfServe'`), e un `curl 127.0.0.1:3200`
che risponde 000 non prova che sia morto — ascolta su `localhost` (IPv6). Sul Mac `pkill -f perfServe.mjs` ferma il
padre e lascia vivo il figlio `next-server` su :3200 (2026-11-11): si ferma per PID quello che `lsof -i :3200` nomina.

**Cold** — contesto nuovo, login vero sul form, caricamento completo della route; ms dal `navigationStart`:

| Colonna | Significato |
|---|---|
| auth | Firebase Auth risolto: l'attesa dell'auth — lo skeleton generico che `ProtectedRoute` mostra dentro `main`, etichettato «Verifica dell'accesso» — se ne va, nello stesso commit in cui il nome del profilo compare nel piè della sidebar (dal 2026-09-28; prima era lo spinner). Il marcatore vive in UNA funzione dello script, `isAuthPending`; legge `main` e non la sidebar perché con `--mobile` la sidebar è uno Sheet chiuso, fuori dal DOM |
| h1 | il titolo della pagina è nel DOM |
| primo numero (run 1) | la prima cifra in euro dentro `main`: la mediana, e fra parentesi la prima run — una run 1 molto più lenta è una cache fredda, non una regressione (sotto) |
| LCP · long task · CLS | dal `PerformanceObserver` |
| Firestore · API | richieste del browser a Firestore emulato e alle route `/api/*` (in `last-run.json` con durata e `Server-Timing`) |
| a regime | run che hanno visto titolo e cifra entro 20 s |

**Warm** — un contesto, un login, poi le route una dopo l'altra cliccando i link della shell (la scena di pagina,
aprendo il menu del profilo per Impostazioni); ms dal click: `url` (il pathname è cambiato), `skeleton mostrato` (in
quante run la pagina nuova ha mostrato un'attesa — una cache di React Query non ne mostra), `primo numero` (una cifra in
euro, nessuno skeleton, sulla pagina NUOVA: nulla conta finché il titolo della vecchia è a schermo), long task nel frattempo.

**Letture che sembrano difetti e non lo sono**:
- Firestore emulato risponde in ~1 ms: in produzione ogni round trip vale 50–150 ms, quindi le pagine con più richieste
  in serie sono più lente di quanto la tabella mostri.
- Subito dopo `mirror:seed` la prima run cold di Rendimenti e di FIRE sta intorno ai 10 s: il mirror non copia le cache
  (`performance-cache`, riepiloghi) e l'app le ricalcola alla prima apertura. Una seconda corsa non lo mostra più.
- Allocazione chiama Yahoo solo per un ticker assente o scaduto in `instrument-profile-cache`; il benchmark lo vede come
  tempo della route `/api/portfolio/instrument-profiles`, non come chiamata esterna.
- I TEMPI si confrontano solo sulla stessa macchina, nella stessa sessione (rumore ±10%); i CONTEGGI ovunque.

## Baseline in vigore (cold 2026-09-28 · warm 2026-09-29, macchina Windows, mirror, nessun throttling)

Build di `develop` con #400, #401, #403 e la nuova Esposizione (#407). Mirror: 1539 spese, 45 snapshot, 31 operazioni.

**Cold** (mediane di 3):

| Pagina | primo numero (ms) | LCP | long task | Firestore | API |
|---|---|---|---|---|---|
| Panoramica | 146 | 624 | 89 | 3 | 1 |
| Patrimonio | 680 | 1132 | 193 | 8 | 1 |
| Cashflow | 2191 | 2256 | 372 | 3 | 0 |
| Analisi | 1715 | 1756 | 538 | 3 | 0 |
| Rendimenti | 1093 | 1124 | 158 | 12 | 17 |
| Storico | 2363 | 2380 | 600 | 3 | 0 |
| Hall of Fame | 464 | 476 | 79 | 3 | 0 |
| Allocazione | 548 | 564 | 152 | 3 | 1 |
| FIRE e Simulazioni | 1940 | 1952 | 250 | 8 | 0 |
| Previdenza | 526 | 540 | 79 | 4 | 0 |
| Impostazioni | 470 | 480 | 80 | 3 | 0 |

Auth risolto fra 92 e 227 ms su ogni pagina.

**2026-09-28, la shell prima dell'auth (PR #411), due route rimisurate prima/dopo nella stessa sessione, macchina Windows,
mirror.** Cold, mediane di 3 — Panoramica: auth 102 → 135, primo numero 149 → 178 (run 1: 792 → 570), LCP 580 → 628;
Cashflow: auth 159 → 171, primo numero 1895 → 1775, LCP 1956 → 1820, long task 234 → 176; CLS 0 in entrambe, Firestore e
API invariati. Quello che il marcatore non dice: lo skeleton della shell è nel DOM a 23–31 ms (dall'HTML, prima di ogni
JS) e l'FCP a 80–112 ms — prima, fino ad `auth`, c'era solo lo spinner. `auth` è ora il montaggio della pagina dopo
l'idratazione di un albero più grande: +12/+33 ms, dentro il rumore. «testo» 0 → 265 su ogni route dashboard; nessun
tetto alzato (`/dashboard` 535,0 → 535,7 gz KB, condivisi 459,9 → 461,4).

**Warm** (2026-09-29, build con PERF-05 — PR #413; mediane di 3, ms dal click):

| Pagina | skeleton | primo numero | long task | Firestore | API |
|---|---|---|---|---|---|
| Panoramica | 0/3 | 77 | 0 | 0 | 0 |
| Patrimonio | 0/3 | 100 | 0 | 0 | 0 |
| Cashflow | 3/3 | 1429 | 320 | 4 | 0 |
| Analisi | 0/3 | 188 | 135 | 0 | 0 |
| Rendimenti | 3/3 | 458 | 0 | 12 | 17 |
| Storico | 0/3 | 261 | 190 | 0 | 0 |
| Hall of Fame | 3/3 | 103 | 0 | 2 | 0 |
| Allocazione | 3/3 | 157 | 0 | 2 | 1 |
| FIRE e Simulazioni | 0/3 | 114 | 0 | 0 | 0 |
| Previdenza | 0/3 | 76 | 0 | 0 | 0 |
| Impostazioni | 3/3 | 307 | 0 | 0 | 0 |

**2026-09-29, un solo binario per i dati (PR #413), warm rimisurato prima/dopo nella stessa sessione, macchina Windows,
mirror.** Prima (la stessa build del 2026-09-28 rimisurata quel giorno): Patrimonio 108 · Cashflow 1478 · Analisi 177 ·
Rendimenti 588 (13 Firestore) · Storico 1165 (6) · Hall of Fame 108 · Allocazione 209 (4) · FIRE 1556 (6) · Previdenza 112
· Impostazioni 337 (6). Dopo, la tabella sopra: Storico e FIRE aprono dalla cache senza skeleton (0 letture), Patrimonio,
Analisi, Previdenza e Impostazioni a 0 letture; Cashflow invariato (tutta E, PERF-06); Rendimenti 13 → 12 (gli stadi 2-5
sono PERF-09). Il **cold** NON è stato rimisurato: la tabella cold sopra è quella del 2026-09-28, e FIRE a freddo legge
ora l'intera collezione delle spese (una volta per sessione) invece di due range — doc/guide/fire.md.

**2026-09-30, le spese per finestra (PERF-06, branch `feat/perf-06-spese-per-finestra`), prima/dopo nella stessa
sessione, macchina Windows, mirror (1547 spese: 838 nei 13 mesi di Tracciamento, 675 nel 2026 di Budget, 1299 + 48 nelle
due finestre di FIRE; Analisi resta sull'intera collezione per decisione del proprietario).** Cold, mediane di 5, primo
numero · LCP · long task · Firestore: Cashflow 1898 → **1072** · 1936 → 1132 · 210 → 217 · 3 → 4 (la finestra più i due
documenti dei bordi); FIRE 1737 → **1291** · 1748 → 1304 · 283 → 153 · 3 → 6 (la finestra recente, poi la vecchia
dietro gli snapshot); Analisi 1398 → 1480 (codice invariato: rumore). Revisit, mediane di 3: Cashflow 192 → 164,
Analisi 237 → 206, FIRE 213 → 161, Panoramica 103 → 109. **Warm** (mediane di 3, ms dal click): Cashflow 1429 → 937,
Analisi 188 → **1403**, Storico 261 → 270, FIRE 114 → **1137**, il resto ±: la prima apertura in sessione di Analisi e
FIRE non parte più dalla lista che Cashflow leggeva (Analisi la legge intera da sé, poi Storico e Centri la trovano in
cache; FIRE legge la sua). **Il record persistito dopo un giro** di Tracciamento, Budget, Divisione, FIRE e Storico:
6 chiavi `expenses.*`, 4407 righe, 2,2 MB — una chiave, 1547 righe e 0,8 MB con la sola lista intera — e l'auth
della Panoramica con quel record 165 ms contro ~109 con il record di una route sola (5 caricamenti, mediana). Il
guadagno è a freddo e sulle pagine a finestra; il costo sta nella prima apertura warm delle altre e nel ripristino di
chi gira molte pagine. Nessuna route cresce oltre il tetto (Cashflow 735,4 → 736,8, FIRE 653,7 → 654,7, Analisi 564,6
→ 565,1).

**2026-10-04, Rendimenti legge ogni collezione una volta (PERF-09, branch `perf/09-rendimenti-una-lettura`),
prima/dopo nella stessa sessione, sulla seconda macchina (i tempi non si confrontano con le tabelle sopra, della macchina
Windows; i conteggi sì), mirror (46 snapshot, 25 asset, 7 dividendi).** Solo `--routes=performance`. Cold, mediane di
5: primo numero 511 → 311 ms, LCP 524 → 328, Firestore 10 → 5, API 17 → 8. Warm, mediane di 5: 424 → 241 ms, Firestore
15 → 8, API 17 → 8, lo skeleton resta (5/5: una prima apertura in sessione legge comunque la cache delle metriche).
Rivisita, mediane di 3: 442 → 90 ms, e la cifra è a schermo allo stesso istante di `auth` — i due payload di Rendimenti
sono nella cache persistita dal 2026-10-04; `skeletonGone − auth` resta 56 ms, non della pagina (il suo skeleton non
compare più, `e2e/performance.degraded.spec.ts`): quale tessera lo tenga non è stato verificato. La route
`POST /api/performance/yields`: 30 ms di mediana (11 chiamate) contro 60 e 67 delle due vecchie (55 ciascuna). Bundle:
Rendimenti 566,3 → 569,2 gz KB (tetto 578), condivisi 473,5 → 475,4 (tetto 483): nessun tetto toccato.

**2026-10-05, le route server leggono una volta (PERF-10, branch `perf/10-route-server-una-lettura`), prima/dopo
nella stessa sessione, sul Mac, mirror (7 dividendi, 25 asset, 6 conversazioni).** `--routes=allocation,cashflow`,
mediane di 5: Allocazione cold 222 → 194 ms, warm 218 → 216; Cashflow cold 620 → 598, warm 519 → 531 — nessun file
client di queste due pagine toccato: rumore. Il benchmark di Cashflow NON chiama `/api/dividends/stats`: la tab
Dividendi non è quella di default e `routes.json` non porta query, quindi la misura di Dividendi è la route, 20
chiamate dirette due volte: **25/22 → 12/11 ms** di mediana, `Server-Timing` `db` ~8–10 · `compute` ~1 · `total`
~10–13 (dividendi letti 4 → 1 volta, sette letture in serie → un `Promise.all` di quattro). La route dei profili ora
porta `Server-Timing` (`auth, db, yahoo, total, hits, fetched, source`): nel benchmark `source=cache`, `hits=12`,
`fetched=0`, `total` 14–24 ms, zero chiamate a Yahoo a regime. Bundle: Assistente 660,6 gz KB (tetto 670), le altre
invariate; nessun tetto toccato. **`npm run perf:budget` senza `--dist=.next-perf` legge `.next`**: sul Mac era una
build del 15/08, ROSSA su cinque route e su recharts — la riga `[perf:budget] build …` in testa lo dice.
**Lo stesso giorno, ritirando la spec**: la tab Dividendi apre con UNA richiesta invece di due (la lista viaggia nella
risposta di `/api/dividends/stats`; `/api/dividends` non è più chiamata all'apertura) e la collezione dei dividendi è
letta una volta per apertura invece di due — contato in richieste da `e2e/cashflow.dividendi.spec.ts` (visto rosso a
due) e in letture da `__tests__/dividendStatsRoute.test.ts`; nessun tempo misurato. La route del contesto
dell'assistente non rilegge memoria e impostazioni quando la pagina le manda la preferenza (due documenti in meno, in
serie prima del builder; tenuto da `__tests__/assistantRoutes.test.ts`).

**2026-10-07, Patrimonio a righe leggere (PR #434, branch `perf/11-patrimonio-righe-leggere`), prima/dopo nella
stessa sessione, macchina Windows, mirror (25 asset, 18 strumenti), mediane di 5.** Solo Patrimonio. Cold a 1440: primo
numero 521 → 443 ms, LCP 956 → 852, long task 73 → 54. Cold a 390 con CPU 4× (`--mobile`): primo numero 2001 → 1466 ms,
LCP 2508 → 1712, long task 1327 → 754. Grafici montati a 390: 15 → 0 (1 dopo l'apertura di una riga); righe di
Strumenti nel DOM 36 → 18 a ogni larghezza. Bundle: Patrimonio 764,7 → 655,8 gz KB, recharts fuori dal suo grafo
iniziale (tetto 780 → 669, `raisedBy` tolto). Il census per tasto è in § Il census. Trascritto il giorno stesso,
ritirando la spec: la chiusura l'aveva scritto solo nell'indice del dossier e in CLAUDE.md.

**Bundle dal 2026-10-08 (PR #436, Next 16.4 + firebase 12.19 + firebase-admin 14)**: condivisi 523,5 (22 chunk) ·
landing 500,8 · login 464,7 · register 465,1 · Panoramica 595,4 · Patrimonio 685,1 · Cashflow 747,2 · Analisi 634,8 ·
Rendimenti 637,3 · Storico 756,7 · Hall of Fame 602,2 · Allocazione 580,6 · FIRE 720,6 · Previdenza 647,4 · Assistente
680,8 · Impostazioni 686,9 — +38…43 per route, tutto nel chunk vendor (il registro sopra dice di chi). Prima, il 2026-10-07
(PR #434): condivisi 482,8 · landing 459,4 · login 422,1 · Panoramica 557,1 · Patrimonio 655,8 · Cashflow 717,6 · Analisi
598,3 · Rendimenti 599,5 · Storico 720,0 · Hall of Fame 562,5 · Allocazione 542,0 · FIRE 683,7 · Previdenza 618,0 ·
Assistente 686,1 · Impostazioni 656,7.

**Bundle** (gz KB, chunk iniziali; il tetto in `budget.json` è +2%) — **dal 2026-09-30, PR #418**: condivisi 473,5
(22 chunk) · landing 452,0 · login 418,2 · Panoramica 538,0 · Patrimonio 731,1 · Cashflow 735,4 · **Analisi 564,6** ·
**Rendimenti 566,3** · **Storico 684,0** · Hall of Fame 541,2 · Allocazione 520,6 · **FIRE 653,7** · Previdenza 592,6 ·
Assistente 659,4 · Impostazioni 623,9; recharts in UN chunk (93,2 gz), iniziale solo su Patrimonio, Storico e FIRE — su Patrimonio non più dal 2026-10-07
(PR #434, sopra).
Prima (2026-09-28): condivisi 459,9 · Patrimonio 718,2 · Cashflow 729,2 · Analisi 741,4 · Rendimenti 680,2 · Storico
1189,2 (il PDF: un chunk da 513 KB gz) · FIRE 743,5 · le altre ±1.

**Il prefetch dei link della shell** (osservato il 2026-09-30): Next prefetcha la route di ogni link visibile e con il
payload arrivano i chunk client di quella route — a freddo, la finestra di una pagina qualsiasi scaricava ~2057 KB di JS
(tutte le route, le quattro copie di recharts e il PDF compresi), dal 2026-09-30 ~1030. Un chunk raggiunto SOLO da un
`import()` (il PDF, il Sankey sul telefono, le icone, le tab di FIRE) non viene prefetchato; uno nel grafo iniziale di
un'altra route sì. La colonna JS del benchmark lo include: è una traccia, non il budget.

## Baseline storica → `doc/guide/velocita-storico.md`

La misura del 2026-09-26 da cui partirono le quattordici spec PERF (macchina Windows, mirror, nessun throttling CPU) vive in `doc/guide/velocita-storico.md` dal 2026-11-19.

## Il census — «quanta pagina ri-renderizza UN tasto?» (2026-10-05)

`scripts/perfRenderCensus.mjs`, sulla stessa build e la stessa porta del benchmark, ma con il profiling di React:

```bash
npm run perf:build -- --profile                     # next build --profile: React di profiling, i tempi nei fiber
npm run perf:serve                                  # :3200
npm run perf:census -- --runs=5 --label=prima       # ~2 minuti; --scenario=settings,expense,tabs,asset · --mobile
npm run perf:census -- --scenario=mount,nav --route=history,fire-simulations,dashboard   # un caricamento, un cambio di pagina
npm run perf:census -- --mobile --scenario=hall-of-fame                                 # un tap su una riga chiusa (dal 2026-10-10)
```

Otto scenari (i cinque di default qui, poi i tre aggiunti), ognuno in un contesto nuovo con il login vero, nulla salvato: **settings** (10 tasti in «Anno inizio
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
`useMemo` a mano, AGENTS.md § React Compiler and the hooks rules). I 20 di oggi: la pagina, `PageContainer`, `PageHeader`, `PageRest`, la riga toccata
(`RecordBoardTile` → `Tile` → `TileRowShell` → i primitivi Radix del `Collapsible`). Il JSON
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

## Revisit — «il secondo caricamento della route» (2026-09-29)

`--revisit` misura il RELOAD di una route già visitata nello stesso contesto: login, prima visita fino a `data`, poi
la seconda `goto`. Dal 2026-09-29 fra le due aspetta che la cache persistita di React Query sia su disco (un record NON
vuoto scritto dopo la prima visita: il persister scrive ~1 s dopo l'ULTIMO evento di cache, e il primo salvataggio, a
mount, è vuoto — una rivisita presa a `data` non ripristinava nulla e misurava l'app di prima); con il persister spento
(`NEXT_PUBLIC_PERSIST_QUERIES=false`) il record non arriva mai e ogni rivisita paga il timeout di 8 s, per questo quella
run dura di più. Lo «skeleton della pagina» non è una colonna della tabella: si legge in `last-run.json` da
`marks.skeletonGone − marks.auth` (0 = dopo l'attesa dell'auth nessun altro skeleton, la pagina è nata con le cifre).

**Prima/dopo nella stessa sessione** (macchina Windows, mirror, 3 run, mediane, ms dal `navigationStart` al primo numero;
«prima» = la stessa build con il persister spento, «dopo» = con il persister; fra parentesi le richieste Firestore):

| Pagina | prima | dopo | skeleton della pagina prima → dopo |
|---|---|---|---|
| Panoramica | 148 (3) | 115 (3) | sì → no |
| Patrimonio | 437 (8) | 144 (4) | sì → no |
| Cashflow | 1208 (4) | 179 (4) | sì → no |
| Analisi | 1150 (3) | 259 (3) | sì → no |
| Rendimenti | 686 (13) | 685 (14) | sì → sì (lo stadio 1 legge con `fetchQuery`: PERF-09 — dal 2026-10-04 nessuno skeleton, sopra) |
| Storico | 1455 (5) | 385 (1) | sì → no |
| Hall of Fame | 235 (3) | 113 (3) | sì → no |
| Allocazione | 344 (4) | 106 (3) | sì → 53 ms (lo skeleton di UNA tessera, l'Esposizione) |
| FIRE e Simulazioni | 1199 (5) | 181 (3) | sì → no |
| Previdenza | 355 (4) | 122 (3) | sì → no |
| Impostazioni | 398 (3) | 348 (3) | sì → sì (il documento delle impostazioni era letto con `staleTime: 0` — dal 2026-10-08 la pagina osserva `useSettings` e si semina dalla cache persistita: nessuno skeleton al reload, visto nel giro sul mirror, non rimisurato con `--revisit`) |

Quello che la tabella non dice: con il persister l'attesa dell'auth INCLUDE il ripristino (JSON di 0,3–1,5 MB dal
mirror: `auth` 115 → 179 su Cashflow, 161 → 385 su Storico, dove il record ha sei chiavi) — un costo che PERF-06 ha
spostato, non abbassato: la finestra di una route sola è più leggera della lista intera, ma un giro di pagine lascia
nel record una finestra per pagina più la lista intera di Storico (misurato il 2026-09-30, sopra); le richieste Firestore scendono perché le riletture partono in un colpo solo sul
canale già aperto, non perché si legga di meno (ogni ripristino rilegge tutto). La misura precedente della stessa sera,
con la rivisita presa a `data` e senza attesa, dava «dopo» = «prima» su ogni route: è il motivo dell'attesa.

**Due letture scritte il 2026-09-30, rileggendo la misura contro il suo obiettivo** (primo numero sotto 300 ms alla
rivisita). Raggiunto su otto route e **mancato su Storico (385)**, dove quasi tutto il tempo è il ripristino dentro
`auth`; Rendimenti e Impostazioni non erano nell'obiettivo. E la tabella SOTTOSTIMA il ripristino di una sessione vera:
ogni run apre un contesto nuovo per route (`measureCold`), quindi il record che ripristina contiene solo le chiavi di
quella route più l'overview del login, mentre il persister scrive UN record con tutte le chiavi lette nelle ultime 24
ore — chi ha aperto Storico paga poi il suo JSON a ogni caricamento di QUALSIASI route, Panoramica compresa. Le
finestre delle spese (dal 2026-09-30, `lib/utils/expenseWindows.ts`) alleggeriscono il record di chi apre solo Cashflow o
FIRE, non quello di chi apre anche Storico, Analisi o Centri, che leggono tutte le spese per scelta: finché
`expenses.all` è nel record, quel costo resta — e un giro di pagine vi aggiunge una finestra per pagina (sopra, 2026-09-30).
Per misurarlo serve una rivisita presa dopo aver aperto tutte le route nello stesso contesto, che lo script oggi non fa.

## Il censimento della prima schermata → `doc/guide/prima-schermata.md`

`npm run mobile:census` e `npm run mobile:budget` girano sulla STESSA build `.next-perf` servita da `perf:serve` su
:3200, mai accanto a `perf:bench` né alla suite Playwright: misurano la composizione della prima schermata, non il tempo.
Comandi, metriche, fixture e ratchet stanno nella loro guida (scorporata da qui il 2026-10-10, quando questa superò le
500 righe).

## In brief

The core's summary of this guide, moved here whole from AGENTS.md (§ 5 → Performance tooling) on 2026-11-17; AGENTS.md keeps a stub.

- **Three tools, one port**: `npm run perf:budget` (JS per route against `perf/budget.json`, two seconds, no server),
  `perf:bench` (cold / warm / revisit on the `.next-perf` build that `perf:serve` serves on :3200, mirror data) and
  `perf:census` (React commits and components per keystroke, per tab change, per load, per navigation). Options ALWAYS
  after `--`, and PowerShell 5.1 eats the `--`: use Git Bash.
- **A ceiling only a measure may lower, and only a new feature may raise** — `raisedBy` on the route, the before/after
  and a row in § Registro dei tetti alzati, in the same commit; `libraryCopies: { recharts: 1 }` is a rule, not a
  measure. TIMES compare only on the same machine in the same session (±10%); COUNTS compare anywhere.
- **`perf:census` has a scenario for the phone composition** (2026-10-10): `npm run perf:census -- --mobile
  --scenario=hall-of-fame` taps a closed row four times; a tap re-renders that row, `PageRest` and the page, never
  another tile nor the verdict — a new `collapse(id)` identity on every render is what it would catch.
- Il resto — every column, the baseline in force and the historical one of 2026-09-26, the before/after of every speed
  session, the census scenarios, `--revisit` and what the tables do not say — in `doc/guide/velocita.md`.
