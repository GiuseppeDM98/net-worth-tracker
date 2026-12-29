# Il registro della prima schermata (le voci allargate)

> **When to open this guide** — anyone widening an entry of the first-screen budget (`perf/mobile-budget.json`), or asking why a cell carries a `raisedBy`. Split from `doc/guide/prima-schermata-misure.md` on 2026-12-24, when that guide passed 500 lines: the baselines, the fixture table and the verdict's height stay there; the tool (commands, columns, ratchet, fixture) is `doc/guide/prima-schermata.md`. The body is in Italian, as the manual it came from.

## Files

| File | Cosa | Tracciato |
|---|---|---|
| `perf/mobile-budget.json` | Il budget per superficie × viewport; ogni voce allargata porta il suo `raisedBy`, qui raccontato | sì |

Suites to run after a change here: `npm run mobile:budget` on the census that widened the entry (`doc/guide/prima-schermata.md` § Files lists the suites of the tool).

## Registro delle voci allargate (`raisedBy`)

Una voce di `perf/mobile-budget.json` si allarga solo a mano, con l'OK del proprietario, e porta la ragione nel suo
`raisedBy` («<data>: perché», concatenata alle ragioni che la voce aveva, mai sovrascritta); nello stesso commit una riga
qui, la più recente in cima. Le eccezioni ammesse sono queste e nessun'altra: LA tessera senza una curva da cedere, la cui
prima riga chiusa resta sotto la pill (DESIGN.md → The First-Screen Rule), la pill di `PageTabBar` portata a 44 px
(2026-10-10), la deriva del giorno o della macchina provata sul codice di develop dello stesso giorno (una `verdictHeight` provata così si allarga senza chiedere, doc/guide/prima-schermata.md), la causa nominata dal lavoro.

- **`2026-12-28: la quota accanto alla barra conta come cifra`** (proprietario, 2026-12-28), dieci valori su due superfici: Analisi 390 `figuresAboveFold` 8 → 9, 768 14 → 21 e `figuresOutsideVerdict` 11 → 18, 1024 14 → 18 e 10 → 14; Divisione 390 17 → 18, 768 19 → 23 e 11 → 15, 1024 20 → 23 e 12 → 15. A schermo niente si muove: dal 2026-12-27 `components/ui/ranked-rows.tsx` scrive «81%» in un nodo di testo solo dove prima erano due («81», «%»), e il censimento conta una cifra per nodo. Il codice di partenza (@20744f68) misurato lo stesso giorno, sulla stessa macchina, dà gli stessi valori.
- **`2026-12-24: figuresOutsideVerdict`** (la causa nominata dal lavoro; decisione del proprietario per le sole cifre): sette voci — Storico 390 7 → 8, Coast 390 12 → 13, 768 14 → 18 e 1024 14 → 15, What If 390 6 → 9 e 1024 10 → 13, Monte Carlo 390 2 → 3. La prima frase va dietro «Il perché» (su Storico finisce alla crescita), il verdetto si accorcia — Coast 221 → 132 px a 390, What If 244 → 132, Monte Carlo 221 → 132, Storico 249 → 226 — e LA tessera sale: le sue cifre entrano nella prima schermata, mentre quelle sopra la piega in tutto scendono (Coast 17 → 13, What If 17 → 13, Monte Carlo 6 → 4, Storico 12 → 11). Stretti nello stesso commit solo i valori che il lavoro muove, sulle dodici voci delle quattro superfici; le altre 51 leggono uguale sulle due corse. `perf:build` su :3200, `census@example.com`, il codice di partenza @8bc1c27f contro il ramo, stessa macchina (Windows, Node 24), stesso giorno.
- **`2026-12-23: verdictHeight 155 → 162`** (proprietario, 2026-12-23, con le due misure davanti), Cashflow › Budget a 390: la frase oltre i 160 caratteri va dietro «Il perché», e al suo posto stanno la riga del calendario e il pulsante; le cifre sopra la piega scendono 15 → 10. Stretti nello stesso commit solo i valori che il lavoro muove (Budget 768 e 1024 `verdictHeight` 143 → 142, Centri 390 153 → 152 e cifre 10 → 8); il resto della stretta rimesso al valore di prima. `perf:build` su :3200, `census@example.com`, stessa macchina (Windows, Node 24), stesso giorno.
- **`2026-12-23: la striscia del verdetto impacchettata per il telefono`** (la causa nominata dal lavoro; ammessa dal proprietario per le sole cifre sopra la piega), le due corse di doc/guide/prima-schermata-misure.md § L'altezza del verdetto. Il verdetto a 390 è più basso su 17 superfici su 20, LA tessera sale e porta sopra la piega una o due cifre in più: `figuresAboveFold` a 390 Divisione 16 → 17, Previdenza 9 → 11, What If 15 → 17 (e `figuresOutsideVerdict` 5 → 6), Monte Carlo 5 → 6. Strette al misurato: Andamento 390 cifre 8 → 4 e fuori 4 → 3, `tilesAboveFold` 1 → 2 su Panoramica e Allocazione a 390. Non sono stretti, perché il lavoro non li muove o perché oscillano: gli `screens` scesi (0,01–0,12) e una tessera sopra la piega in più del budget su Panoramica e Patrimonio a 768 e 1024.
- **`2026-12-09: Patrimonio › Andamento e Cashflow › Budget a 390`** (proprietario, 2026-12-05), `perf:build` su :3200, `census@example.com`, stessa macchina (Windows, Node 24), lo stesso giorno: il codice di `develop` @be5023b0 (due corse identiche, prima e dopo il taglio di `CategoryField`, che non muove una prima schermata) e b54788f6^ (11ece3c4, prima dell'ultimo commit che ha toccato la tab Budget). **Andamento**: la pill «Strumenti | Classi» (42d9f2cc, 2026-11-30) fra il verdetto e LA tessera, misurata il primo giorno che il fixture accetta, uguale sulle due build — 390 `screens` 1,26 → 1,4; 768 `screens` 1 → 1,05, `figuresAboveFold` 8 → 9, `figuresOutsideVerdict` 8 → 9; 1024 `screens` 1,09 → 1,17; le cifre a 390 (4 / 2 contro i tetti 8 / 4) restano. **Budget a 390** `screens` 1,83 → 1,86: 1,82 su `develop` e 1,82 su b54788f6^ lo stesso giorno, quindi il codice che ha toccato per ultimo la tab non la muove; la voce ha letto 1,81, 1,83, 1,86 (2026-11-11) e 1,84 a codice fermo, e il tetto prende la più alta (proprietario, 2026-12-05). **Impostazioni leggeva un centesimo sopra a 390 e 768** (2,39 su 2,38 e 1,62 su 1,61, con 2 e 4 cifre invece di 3 e 5) su `develop`, sul branch e su 02cff13f: non il codice ma lo stato degli emulatori — la riga «Risk-free della formula» stampa l'ultimo mese di `ecb-rate-cache/italy-10y`, che il fixture non seminava e che quel giorno mancava, e la frase «non è leggibile ora» è più lunga e senza cifra; il seed del censimento ora scrive la serie inventata (`scripts/btpYieldFixture.ts`) e Impostazioni torna a 2,38 / 1,61, nessuna voce allargata. Patrimonio 1024 `figuresAboveFold` 11 o 12 fra due corse della stessa build (l'oscillazione del 2026-11-14), verde. `mobile:budget` verde su 63 misure; in `perf/mobile-budget.json` quattro voci cambiano, tutte con `raisedBy`.
- **`2026-12-07: «Risk-free di riferimento»`** (la causa nominata dal lavoro, riregistrata senza chiedere: la regola del confronto con `develop`, doc/guide/prima-schermata.md), `perf:build` su :3200, `census@example.com`, la fotografia di `develop` @a17ae44d (`perf/misure/2026-12-05-a17ae44d/mobile-budget.txt`; da allora `develop` ha solo documenti) contro il branch, stessa macchina (Windows, Node 24). **Si muove la sola `impostazioni`**, che apre sulla scheda Allocazione: la tessera dell'Auto-calcolo guadagna la scelta «Risk-free di riferimento» con la sua frase e la riga «Risk-free della formula», che stampa l'ultimo rendimento del BTP («BTP ora 4,40%») — una cifra in più sopra la piega. 390 `screens` 2,25 → 2,38 e `figuresAboveFold` 2 → 3 (la cifra è dietro la pill: contata sopra la piega, non fuori dal verdetto, che resta 2); 768 `screens` 1,5 → 1,61, cifre 4 / 4 → 5 / 5; 1024 `screens` 1,75 → 1,86, cifre 4 / 4 → 5 / 5; tessere 2/1 · 3/2 · 3/2 e `riga` `null` invariate, `overflowX` `false`. Ogni altra voce legge la fotografia (Rendimenti 1,79 · 1,16 · 1,08: la sua prima schermata non cambia, il tasso del periodo sta nell'aside di «Rischio» e in «Come si calcola»), salvo `cashflow-budget` 390 1,84 → 1,82, la deriva del giorno; le cinque voci rosse di `patrimonio-andamento` sono quelle di `develop`, non toccate. `mobile:budget`: nessuna voce di Impostazioni rossa.
- **`2026-11-29: Patrimonio › Andamento`** (proprietario, 2026-11-23: la voce «patrimonio» allargata per la barra dei tab, le due cifre della riga chiusa dichiarate), `perf:build` su :3200, `census@example.com`, develop @9b8898a9 e il branch dell'implementazione (d66bbe61) sulla stessa macchina (Windows, Node 24) lo stesso giorno. Tre cose:
  - **La nuova superficie** `patrimonio-andamento` (`/dashboard/assets?tab=andamento`), prima misura: 390 1,26 · 1/0 · 8 / 4; 768 1 · 1/1 · 8 / 8; 1024 1,09 · 1/0 · 5 / 5; `riga` `null` ovunque (le righe degli strumenti non sono righe chiuse della PAGINA), `overflowX` `false`.
  - **L'eccezione dichiarata** sulle sue tre voci, `raisedBy` «proprietario, 2026-11-23: il mese e lo YTD sulla riga chiusa»: ogni riga chiusa di uno strumento stampa le sue due cifre, che il censimento conta.
  - **«patrimonio» allargata** a 390, 768 e 1024 di quanto aggiunge la barra dei tab Posizioni · Andamento sopra il verdetto (proprietario, 2026-11-23): fra develop e il branch il verdetto e ogni tessera scendono di 68 px a 390 e 768, di 61 a 1024, e nient'altro si muove. `screens` 1,78 → 1,86 · 1,15 → 1,21 · 1 → 1,08; a 768 `tilesFullyAboveFold` 6 → 5 (le due righe chiuse dell'ultima fila, a 1022, passano sotto la pill a 947); a 1024 `tilesFullyAboveFold` resta sul pavimento 6 (develop legge 7). Cifre e prima riga chiusa invariate.
  `mobile:budget` verde; in `perf/mobile-budget.json` la superficie nuova con tre voci e tre voci di «patrimonio», tutte con `raisedBy`.
- **`2026-11-22: le due voci rosse allargate`** (proprietario, 2026-11-22: «Allargare i due tetti»; direttamente su develop @7cfca25f), `perf:build` su :3200, `census@example.com`, develop @2ff9395a e il branch del tema Orbita sulla stessa macchina (Windows, Node 24) lo stesso giorno: 60 voci su 60 identiche, 0 differenze. **Centri 1024** `screens` 1,04 → 1,06 (la deriva del Geist del 2026-11-21, 1,07 → 1,06) e **Bilanciamento 1024** `screens` 1,16 → 1,21 (la nuova Esposizione, #407, e il Geist): rosse su develop da allora, con la loro decisione presa oggi. `mobile:budget` verde, 60 misure dentro il budget; in `perf/mobile-budget.json` due voci cambiano, entrambe con `raisedBy`.
- **`2026-11-21: Geist Sans applicato …`** (le variabili di next/font su `<html>`: fino ad allora la UI leggeva in
  `system-ui`; la causa nominata dalla spec dei temi, riregistrata senza chiedere: la regola del confronto con `develop`, doc/guide/prima-schermata.md), `perf:build` su :3200,
  `census@example.com`, develop (fb164f56, lo stesso albero) e branch col solo font sulla stessa macchina lo stesso
  giorno; una seconda corsa sulla build col font identica 60/60, quindi ogni voce mossa è del font. **27 voci su 60 si
  muovono.** Allargate, con `raisedBy`: Patrimonio 390 `screens` 1,75 → 1,78 (e `figuresOutsideVerdict` 4 → 3);
  Divisione 390 `screens` 1,63 → 1,66 (`figuresAboveFold` 17 → 16), 1024 `figuresOutsideVerdict` 11 → 12 (`screens`
  1,13 → 1,12); Rendimenti 390 `screens` 1,76 → 1,79 e `tilesAboveFold` 2 → 1; Previdenza 768 `screens` 1,22 → 1,24 e
  `tilesFullyAboveFold` 5 → 3; Tracciamento 1024 `figuresAboveFold` 15 → 16 (`screens` 1,15 → 1,14); Accumulo 1024
  `figuresOutsideVerdict` 7 → 8; What If 1024 `figuresOutsideVerdict` 8 → 10. Strette al misurato: Panoramica 390
  `screens` 1,83 → 1,82; Bilanciamento 390 1,71 → 1,70 e 768 1,18 → 1,17;
  Accumulo 390 1,72 → 1,71; Obiettivi 390 1,32 → 1,31 e `tilesFullyAboveFold` 3 → 4; Impostazioni 390 2,27 → 2,25;
  Coast 768 1,21 → 1,20 e 1024
  1,25 → 1,24; Monte Carlo 768 1,18 → 1,17 e 1024 1,10 → 1,09; Hall of Fame 768 1,24 → 1,23 e 1024 1,22 → 1,21;
  Patrimonio 1024 1,01 → 1,00; Storico 1024 1,24 → 1,23; Previdenza 1024 1,21 → 1,20. Restano rosse come su develop, con
  la loro decisione: Centri 1024 (1,07 → 1,06, tetto 1,04) e Bilanciamento 1024 (1,21, tetto 1,16). Mosse sotto il
  tetto, il JSON invariato (riletto al ritiro, 2026-11-21): Storico 390 1,86 → 1,88; Analisi 768 1,28 → 1,27 e 1024
  1,44 → 1,43 (le due voci rosse su develop tornano verdi). In `perf/mobile-budget.json` 23 voci cambiano, otto con
  `raisedBy` «Geist Sans applicato».
- **`2026-11-19: …`** (le vendite nel calendario del piano di accumulo, PR #557; proprietario,
  2026-11-19: alzare), `perf:build` su :3200, `census@example.com`, develop (b57ada16, worktree) e branch sulla stessa macchina lo stesso
  giorno: 59 voci su 60 identiche. **Patrimonio 1024** `figuresAboveFold` 11 → 12, `figuresOutsideVerdict` 8 → 9 — il flip noto del
  2026-11-17, ora provato sulla build di develop: tre corse a 11/8, poi 12/9 con le stesse dodici cifre del branch (il branch non tocca
  Patrimonio). La voce si registra al valore alto, che entrambe le build leggono.
- **`2026-11-17: …`** (il portafoglio modello, branch `feat/portafoglio-modello`; proprietario, 2026-11-17: Impostazioni registrata come misurata), Next 16.4.6, due corse (Patrimonio 1024 12/9 nella prima, 11/8 nella seconda: il flip noto), stessa
  macchina, `perf:build` su :3200, `census@example.com`. **Accumulo** (`allocazione-accumulo`, riregistrata come la spec chiede): le righe chiuse
  «Portafoglio modello» e «Criteri del modello» entrano in «Il resto della pagina» — 390 `screens` 1,56 → 1,72, 768 1,21 → 1,27 e tessere 2/1 → 3/1,
  1024 1,27 invariato e tessere 2/1 → 4/3 (le due righe nell'indice); cifre e prima riga chiusa invariate. **Impostazioni** (la voce che la spec non
  nominava): la tessera in sola lettura «Criteri del modello» in fondo alla scheda Allocazione — 390 2,10 → 2,27, 768 1,38 → 1,50, 1024 1,56 → 1,75,
  la prima schermata identica. Restano rosse come su develop Centri 1024, Analisi 768 e 1024, Bilanciamento 1024; develop non rimisurato sulla
  stessa build (le altre voci uguali al registro).
- **`2026-11-17: …`** (Allocazione › Accumulo, branch `feat/accumulo`; proprietario, 2026-11-17: riregistrate come misurate), contro la build di
  develop @36ac3325 dello stesso giorno, stessa macchina, `census@example.com`. **Bilanciamento** (`allocazione`, la voce che la spec non nominava):
  la barra delle tab Bilanciamento · Accumulo aggiunge 68 px sopra il verdetto — a 390 `screens` 1,64 → 1,71 e la seconda tessera sotto la pill
  (tessere 2 → 1), a 768 `screens` 1,12 → 1,18; a 1024 1,23 → 1,21, ancora sopra il tetto di 1,16 come su develop (non allargata). **Accumulo**
  (`allocazione-accumulo`, riregistrata come la spec chiede): 390 1,56 · 1/0 · 11/7, 768 1,21 · 2/1 · 13/10, 1024 1,27 · 2/1 · 11/7 (la riga chiusa
  sopra la pill solo a 1024, come nella prima misura). Patrimonio 1024 legge 12/9 o 11/8 secondo la corsa (tre corse: 12, 11, 12; la dissolvenza
  della riga «Strumenti»), non una voce mossa. Le altre voci identiche alla corsa di develop; restano rosse come su develop Centri 1024, Analisi
  768 e 1024, Bilanciamento 1024.
  **2026-11-20, il percorso guidato del piano** (branch `feat/piano-percorso-guidato`): «Crea piano» della tessera vuota diventa un link della
  stessa misura; `allocazione-accumulo` legge come develop @a3d7a0ef dello stesso giorno (stessa macchina, `census@example.com`), e così le
  60 voci, una per una; rosse come su develop Centri 1024, Analisi 768 e 1024, Bilanciamento 1024.
- **`2026-11-12: Analisi «Classifica» …`** (#540; proprietario, 2026-11-15: registrate come misurate), le tre voci di Analisi contro la build di develop dello stesso giorno, stessa macchina,
  `census@example.com`: a 390 `screens` 1,86 → 2,11 e `figuresOutsideVerdict` 5 → 4 (LA tessera «Dove vanno i soldi», alta 654 px con l'anello e la
  classifica intera, contro i 392 del Periodo; una cifra in meno fuori dal verdetto perché il centro dell'anello non è una cifra sollevata), la prima riga
  chiusa sotto la pill com'era; a 768 `screens` 1,22 → 1,27, tessere 6/6 → 5/3, cifre 9/5 → 14/11 e la prima riga chiusa SOTTO la pill (era sopra:
  LA tessera senza una curva da cedere, l'eccezione ammessa sopra); a 1024 `screens` 1,14 → 1,43, tessere 6/6 → 5/4, cifre 11/8 → 14/10 (le risposte
  delle righe chiuse dell'indice e la classifica). Ogni altra voce identica alla corsa di develop (la prima corsa del «dopo» aveva What If 768/1024
  non assestata e Patrimonio 1024 12/9 → 11/8: ri-censite, uguali al «prima»).
- **`2026-10-20: allocazione-accumulo`** (prima misura di Allocazione › Accumulo sul fixture, con un piano attivo di 12 rate e nessun portafoglio modello; LA tessera «Questo mese» senza una curva da cedere), due voci: 390 e 768 registrano `firstClosedRowAbovePill: false`, perché l'unica riga chiusa (Classi del piano) sta sotto la pill; 1024 `true`. Misura: 390 1,64 · 1/0 · 10 / 6; 768 1,2 · 2/1 · 13 / 10; 1024 1,27 · 2/1 · 11 / 8.
- **`2026-10-17: …`** (la tessera «Intestatari»; proprietario: la tessera su Panoramica e Patrimonio, a riga intera in coda), due voci a 390
  contro HEAD: `screens` sale su Panoramica 1,75 → 1,83 e su Patrimonio 1,67 → 1,75 — una riga chiusa in più (52 px) in coda alle righe,
  perché il fixture nomina un membro della famiglia tramite il fondo pensione (il suo intestatario È il membro di Previdenza,
  doc/guide/patrimonio.md); il primo schermo non si muove (cifre, tessere e prima riga chiusa come prima), e a 768 e 1024 nessuna voce
  cambia. Corsa: `yahooCalled` false, 2,1 min, le altre 55 voci verdi.
- **`2026-10-16: …`** (lo stage in orizzontale; proprietario: «Allargo con raisedBy»), diciotto voci a 1024 contro HEAD: `figuresAboveFold`
  e `figuresOutsideVerdict` crescono su tutte le superfici con righe — ogni riga chiusa dell'indice stampa la sua risposta (DESIGN.md →
  The Closed-Row Rule) e il censimento la conta come cifra sopra la piega (Panoramica 5 → 10 e 5 → 10, Hall of Fame 17 → 22 e 15 → 20, Previdenza
  9 → 14 e 9 → 14, Rendimenti 5 → 10 e 5 → 10); `screens` sale su Allocazione 1,07 → 1,16 e Obiettivi 1 → 1,08 — LA tessera arriva
  alla piega sotto il verdetto (lo stage in orizzontale) e ciò che segue lo stage parte sotto. La prima riga chiusa sta sopra la piega su
  tutte e diciotto le superfici con righe (Impostazioni non ne ha). Nella stessa riscrittura ogni altra cella a 1024 è stata portata al misurato dove è migliore: `screens` scende
  ovunque tranne Allocazione, Obiettivi e Dividendi (Panoramica 1,13 → 1, Rendimenti 1,23 → 1,08, Impostazioni 1,71 → 1,56 senza la
  barra), e le tessere intere crescono su sette superfici. 390 e 768 non si muovono: le 38 misure identiche al budget di HEAD.

- **`2026-10-16: …`** (il tablet composto; proprietario, interattive), diciotto voci contro HEAD: `figuresOutsideVerdict`
  al misurato dove superava il tetto informativo (a 768/1024 il misurato è il tetto: Coast 768 12 → 14, Obiettivi 768 e 1024 0 → 9, Tracciamento 1024 5 →
  7, Calcolatore 1024 9 → 11, Coast 1024 11 → 13, Monte Carlo 1024 2 → 3); a 768 la prima riga chiusa sotto la pill su cinque
  superfici — Tracciamento +47 px, Budget +8 (il budget aveva `true`), Divisione +50, Previdenza +9, What If +113 (Evento non ha una
  curva) — com'era prima del tablet composto (registrata `false` con `raisedBy`; Patrimonio e Monte Carlo, che lo erano, ora sono sopra); la testata più alta di
  8 px su Panoramica e Cashflow per i bersagli a 44 px: `screens` +0,01 su Panoramica, Tracciamento, Centri e
  Divisione a 390, Divisione e Dividendi a 768, e Dividendi 390 con una tessera intera in meno. Dopo, `--tighten` ha stretto ogni
  cella del tablet migliorata e registrato `true` a 1024 sulle diciotto superfici con righe (Impostazioni non ne ha); cinque celle a 390 che il tablet non tocca (Budget,
  Storico, Allocazione, Calcolatore, Coast) e Impostazioni 768/1024, strette di 0,01–0,04 per la deriva del giorno (le stesse misure
  sulla build di develop della mattina), sono tornate al valore di HEAD (la deriva del giorno non si stringe).

- **`2026-10-16: …`** (la deriva fra due macchine; proprietario: «Allarga le quattro con raisedBy»): quattro celle rosse sulla build
  mergiata delle pagine composte il 2026-10-15 senza una modifica — Patrimonio 1024 `screens` 1,57 → 1,58, Budget 768 1,35 → 1,36, Previdenza 1024 1,74 → 1,75,
  Allocazione 1024 `tilesFullyAboveFold` 2 → 1 — tre corse identiche sulla macchina di riferimento (census in 2,0 min), un giorno dopo
  il `--tighten`; Patrimonio 1024 e Budget 768 erano 1,58 e 1,36 fino al mattino del 2026-10-15 e il `--tighten` del giorno stesso le aveva strette
  senza dichiararle qui. Nello stesso giro Budget 390 1,81, Storico 390 1,86, Impostazioni 768 1,36 e 1024 1,69 leggono 0,02 SOTTO il
  budget stretto il giorno prima (verdi, non strette): la differenza fra le due macchine del 2026-10-15 è una deriva di ±0,01–0,02
  per cella, in entrambi i versi, anche sulla stessa macchina da un giorno all'altro (doc/guide/prima-schermata.md § Per-page blind
  spots). Nel ritiro ogni `raisedBy` che il `--tighten` del 2026-10-15 aveva SOVRASCRITTO torna concatenato alla ragione precedente — dodici
  voci: Panoramica, Budget e Storico 390 riprendono la riga chiusa sotto la pill del 2026-10-11, del 2026-10-12 e del 2026-10-14; Allocazione 390 e
  Previdenza 768 la deriva del 2026-10-11; Calcolatore, Coast e What If 390, Divisione 1024 e Impostazioni 768/1024 la pill del 2026-10-10; Monte
  Carlo 390 l'oscillazione del 2026-10-12 — come si fece il 2026-10-15 su Tracciamento 390: un `raisedBy` tiene ogni ragione che la voce ha portato.
- **`2026-10-16: …`** («Fuori posizione» dice «nulla» solo quando la lettura lo stampa; proprietario: «Allarga con raisedBy»): Allocazione 768 e 1024 `figuresAboveFold`
  17 → 18 e `figuresOutsideVerdict` 16 → 17 — la cella «Fuori posizione» stampa lo 0,0% che la lettura stampa (sul fixture la casa e il
  conto stanno in classi senza target) e dal tablet il KPI resta intero accanto alla striscia; a 390 il KPI è sollevato e nulla si
  muove. Rimisurata sul codice del ritiro: le altre 55 misure identiche alla corsa sulla build mergiata; Monte Carlo 390 `screens` 1,83
  in tre corse sulla stessa build (la metrica che oscillava fra 4,87 e 4,89 prima della composizione non oscilla più).
- **`2026-10-15: …`** (2026-10-15, proprietario in sessione: «Allarga tutte e sei», «registra il misurato»): la
  prima riga chiusa sotto la pill a 390 su Allocazione (Per classe; Bilanciamento non ha una curva da cedere),
  What If (Prima e dopo; Evento è un modulo) e, con la curva già a 120 px, Previdenza (Rendimento), Calcolatore (Base),
  Coast (Afflussi) e Monte Carlo (Distribuzione) — LA tessera senza curva da cedere estesa alle sei, come su Panoramica, Cashflow, Rendimenti, Patrimonio, Analisi e Storico. Le cifre
  fuori dal verdetto a 390: Allocazione 16 (le due celle, i KPI e le dieci della legenda corrente → target, intera: DESIGN.md →
  The Lifted-Figure Rule), Previdenza 9 (le tre celle, l'eroe e le chip), Calcolatore 10 (le due celle, il numero FIRE, il chip e la didascalia),
  Coast 12 (lo stesso più le etichette del grafico; `figuresAboveFold` 16 → 17 a 390, 20 → 22 a 768, 16 → 17 a 1024), Monte
  Carlo 2 (le celle), Obiettivi 9 (le righe della tessera aperta, senza striscia; `screens` 1 → 1,32 e
  `figuresAboveFold` 0 → 9 a ogni larghezza: il fixture ha ora un obiettivo inventato); «≤ 5» non raggiunto su
  Allocazione, Previdenza, Calcolatore, Coast e Obiettivi, dichiarato come Hall of Fame, Budget e Storico. A 768 Previdenza
  passa da 3 a 1 tessere sopra la piega: la striscia di tre celle. `screens` a 390: 1,59 · 1,96 · 1,81 · 1,8 · 1,73 · 1,83
  contro gli obiettivi PER SUPERFICIE della spec del giorno (in `git log -- doc/mobile/`: Allocazione ≤ 1,8, Previdenza ≤ 1,9, Calcolatore ≤ 1,9, Coast ≤ 1,8, What If ≤ 2,2,
  Monte Carlo ≤ 1,8, Obiettivi ≤ 1,8): Previdenza 1,96 e Monte Carlo 1,83 superano il loro e restano registrate come misurate — la spec
  chiedeva che il commit le nominasse e non lo fece; dichiarate nel ritiro del 2026-10-16 (il «≤ 2,5» scritto qui il 2026-10-15 era
  l'obiettivo delle pagine composte il 2026-10-14).
- **`2026-10-15: la macchina di riferimento è cambiata…`** (2026-10-15, proprietario: il budget ha una sola macchina di riferimento): cinque celle `screens` di superfici
  che la composizione del giorno non tocca — Panoramica 390 1,66 → 1,74, Budget 390 1,81 → 1,83, Storico 390 1,86 → 1,88, Divisione 1024 1,47
  → 1,5, Impostazioni 768 1,36 → 1,38 e 1024 1,69 → 1,71 — rosse sulla build di develop PRIMA di ogni modifica della sessione:
  il budget era stato stretto il mattino stesso sull'altra macchina (alla chiusura delle pagine composte il 2026-10-14), e quella di riferimento misura qualche
  centesimo in più.
- **Strette nello stesso commit, senza un `raisedBy` nuovo** (2026-10-15, `--tighten` della sessione): le schermate delle sette
  superfici (Allocazione 3,57 → 1,59, Previdenza 3,85 → 1,96, Calcolatore 3,13 → 1,81, Coast 2,25 → 1,8, What If 4,06 → 1,73,
  Monte Carlo 4,89 → 1,83 a 390) e le cifre dove sono scese (What If 20 → 15 a 390, Monte Carlo 6 → 5); a 768 Allocazione,
  Calcolatore, Coast e Obiettivi registrano la riga chiusa sopra la pill (`true`), Allocazione e Obiettivi anche a 1024;
  Panoramica 768 `tilesAboveFold` 6 → 7 e Budget 768 `riga` `true` sono il misurato della macchina di riferimento.
- **`2026-10-15: deriva del giorno del mese, non del codice…`** (2026-10-15, proprietario): Tracciamento a
  390 (`screens` 1,67 → 1,69, `figuresAboveFold` 12 → 13, `figuresOutsideVerdict` 5 → 7), 768 e 1024 (`figuresAboveFold` 16 → 18 e
  14 → 16). La misura di chiusura del ritiro, il 15 del mese, era rossa lì sola, con valori identici sulla build di develop prima
  delle pagine composte il 2026-10-14 (4dc553c2, due corse): il confronto «sui primi N giorni» del mese scorso prendeva le righe del seed ai giorni 5, 10,
  15 e 20 una alla volta, e dal 15 lo stipendio porta sulla prima schermata le due frecce del trio (la seconda ristampa il ritmo
  del primo enunciato). Il seed mette ora ogni mese passato al 5 (`PAST_DAY`, `scripts/seedCensusE2E.mts`): rimisurato sul codice
  del ritiro, solo queste cinque metriche si muovono, e sono i valori di ogni giorno dal 5 al penultimo. A 390 la voce tiene nello
  stesso `raisedBy` la riga chiusa sotto la pill del 2026-10-12 e la pill del 2026-10-10. L'obiettivo «≤ 5» di Tracciamento non è più
  raggiunto (7: le due frecce si aggiungono a cinque cifre), dichiarato come Budget e Divisione.
- **`2026-10-14: …`** (2026-10-14, proprietario in sessione: «Allarga tutte e cinque»): la prima riga chiusa sotto la pill a 390 su
  Patrimonio (Movimenti finisce a 976 contro 767: verdetto 243 con la cella G/P su una riga sua — «+9183,42 €» supera i 9
  caratteri —, LA tessera 494 con la curva già a 120 px), Analisi (Fuori scala a 1031: verdetto 392 con l'asse 2×2, lo scope e
  «Il perché», il Periodo 392 con le barre a 120 px) e Storico (Composizione a 994: verdetto 260, Evoluzione 495 con la curva a
  120 px e la lettura intera) — LA tessera senza curva da cedere estesa alle tre pagine, come su Panoramica, Cashflow e Rendimenti; e a 1024 `tilesFullyAboveFold`
  1 → 0 su Patrimonio e Analisi (la composizione vale fino a 1439: striscia e «Il perché» spingono LA tessera oltre la piega;
  1024 si compone il 2026-10-16). Le cifre fuori dal verdetto a 390: Patrimonio 4 (le due celle, l'eroe, l'etichetta sinistra della curva:
  Liquidità resta nella striscia, che la cede solo oltre cinque), Analisi 5 con la freccia delle spese sollevata (era 6: la freccia delle spese ristampava il primo
  enunciato), Storico 7 (le due celle, l'eroe, la percentuale dei dodici mesi e le tre cifre della lettura di Evoluzione,
  che resta intera, DESIGN.md → The Lifted-Figure Rule; «≤ 5» non raggiunto, dichiarato). `screens` a 390: 1,67 · 1,86 · 1,86 contro l'obiettivo
  di ≤ 2,5 della spec (il suo testo è in `git log -- doc/mobile/`). Hall of Fame rimisurata, invariata.
- **Strette nello stesso commit, senza un `raisedBy` nuovo** (2026-10-14, `--tighten` della composizione di Patrimonio, Analisi e Storico): ogni altra metrica delle tre
  pagine (le schermate soprattutto: Patrimonio 3,25 → 1,67, Analisi 3,68 → 1,86, Storico 4,71 → 1,86 a 390); a 768 Analisi e
  Storico registrano la riga chiusa sopra la pill (`true`); nient'altro si muove fuori dalle tre pagine.
- **`2026-10-14: la prima riga chiusa (Benchmark) finisce a 891 contro la pill a 767…`** (2026-10-14, proprietario in
  sessione): Rendimenti a 390, `firstClosedRowAbovePill` `false` — il verdetto è alto 267 (titolo, l'asse a 44 px con l'icona del
  calendario, la striscia di due celle, la riga «Base: …» su due righe, «Il perché»), LA tessera 377 con la curva già a 120 px
  e la lettura intera, «Il resto» 44; neanche senza curva la riga starebbe sopra. A 768 la riga sta sopra la pill
  (`true`); a 1024 misura `false` e 7 cifre fuori dal verdetto, informative fino al tablet composto del 2026-10-16 (il budget tiene 6 e `null`, come la
  Panoramica). Le 5 cifre fuori dal verdetto a 390 sono la cella in «%» (quella in punti non conta: una cifra è solo € o %), le tre della
  lettura di «Crescita di 100» e il chip sull'altra base («annualizzato», che il fixture ha: la finestra YTD supera i 6 mesi;
  corretto nel ritiro del 2026-10-14, prima diceva «le due celle»): l'obiettivo
  «≤ 5» è raggiunto; `screens` 1,76 contro il ≤ 2,0 della spec.
- **`2026-10-14: deriva del giorno del mese, non del codice…`** (2026-10-14, proprietario): cinque metriche di Patrimonio
  (390 `screens` 3,23 → 3,25; 768 `figuresAboveFold` 25 → 26; 1024 `screens` 2,64 → 2,67, `figuresAboveFold` 18 → 19,
  `tilesAboveFold` 3 → 1) — la build di develop (83de3f68) misurata lo stesso giorno, PRIMA del codice di Rendimenti composta, dava esattamente
  questi valori, e la corsa dopo li ha ripetuti: le sole righe cambiate fra le due corse sono le tre di Rendimenti.
- **Strette nello stesso commit, senza un `raisedBy` nuovo** (2026-10-14, `--tighten` della composizione di Rendimenti): Patrimonio 390
  `figuresAboveFold` 18 → 16 (la deriva del giorno nell'altro verso, registrata com'è misurata); nient'altro si muove fuori
  da Rendimenti e dalle cinque voci di Patrimonio sopra.
- **`2026-10-12: …`** (2026-10-12, proprietario in sessione: «Allarga tutte e quattro con raisedBy»; le righe chiuse sotto la pill come LA tessera senza curva;
  ogni voce porta anche «la pill a 44 px del 2026-10-10», perché `raisedBy` sta sulla voce superficie × viewport). Le cinque tab di
  Cashflow a 390 registrano `firstClosedRowAbovePill: false`: LA tessera è alta 378–495 px e parte a 340–478, quindi la
  prima riga chiusa inizia a 787 (Dividendi), 940 (Centri), 967 (Budget), 990 (Tracciamento) e 1015 (Divisione) contro la
  pill a 767 — Tracciamento con il grafico già a 120 px e il trio sollevato, Budget con i KPI sollevati e lo storico a barre
  che non ha una curva da accorciare. Quattro allargamenti nuovi: **Budget 390** `tilesFullyAboveFold` 1 → 0 (il Tetto parte a
  404, alto 495, finisce a 899); **Budget 1024** `figuresAboveFold` 15 → 17 (la striscia di due celle si disegna fino a 1439 e
  da 768 i KPI tornano interi); **Divisione 390** `figuresOutsideVerdict` 5 → 7 (le due celle, una per persona, più le cinque
  cifre di In comune: eroe, le due righe del pool, le due categorie — l'obiettivo «≤ 5» non è raggiunto e dichiarato, come
  Hall of Fame e Panoramica); **Dividendi 1024** `tilesAboveFold` 3 → 1 (sotto Incasso netto, 295 → 673, le righe chiuse partono
  a 742 su 768). Il resto delle cinque tab è una stretta: `screens` a 390 da 3,16/2,67/2,03/2,01/3,03 a 1,67/1,81/1,55/1,62/1,61,
  a 768 e 1024 in proporzione; Centri e Dividendi a 768 registrano la riga chiusa sopra la pill (`true`); le cifre sopra la
  piega scendono ovunque salvo Budget 1024 (sopra) — la tabella è riscritta intera dal `budget.json` del 2026-10-12.
- **Strette nello stesso commit, senza un `raisedBy` nuovo** (2026-10-12, `--tighten` della sessione): Monte Carlo 390 `screens`
  4,89 → 4,87 (letta come deriva del giorno); nient'altro si muove fuori da Cashflow.
- **`2026-10-12: screens oscilla fra 4,87 e 4,89 a parità di codice…`** (2026-10-12, nel ritiro, proprietario): Monte Carlo 390
  `screens` riportato a 4,89 — la misura di chiusura del ritiro leggeva 4,89 tre volte sul codice corretto, e sulla build di
  develop (e450d00e, uno `stash`) due corse consecutive hanno letto 4,87 e poi 4,89: non il giorno né il codice, la metrica
  oscilla fra due valori (~17 px, una riga che va a capo o no) sulla stessa pagina; la composizione di Monte Carlo l'ha rimisurata
  il 2026-10-15 (1,83) e il 2026-10-16 l'ha letta 1,83 in tre corse sulla stessa build: composta, non oscilla più
  (doc/guide/prima-schermata.md § Per-page blind spots tiene la lezione del 2026-10-12).

- **`2026-10-10: pill a 44 px`** (2026-10-10, la pill di `PageTabBar` è un bersaglio di 44×44): `screens` di ogni superficie a tab, alle tre viewport — le cinque di
  Cashflow, Calcolatore, Coast, What If e Monte Carlo di FIRE, Impostazioni (30 voci; Obiettivi, una schermata, non si
  muove): +0,01/0,02 schermate ciascuna — salvo Divisione 1024, che la stessa corsa ha stretto (1,62 → 1,61) e che porta
  comunque l'etichetta, perché `raisedBy` sta sulla voce superficie × viewport e non sulla metrica (scelto alla chiusura del 2026-10-10) —,
  la pill da ~40 a 52 px. I valori sono il misurato esatto.
- **`2026-10-10: la striscia (3 cifre) e il podio a cinque righe sopra la pill, la prima riga chiusa sotto la pill con il grafico
  già a 120 px`** (2026-10-10): Hall of Fame a 390 (`figuresAboveFold` 17 → 19,
  `figuresOutsideVerdict` 12 → 15, `firstClosedRowAbovePill` `false`) e a 1024 (`figuresOutsideVerdict` 12 → 15,
  `firstClosedRowAbovePill` `false`). Il perché, misurato sul fixture a 390: la pill inizia a 767 px; il verdetto (titolo,
  prima frase, 3 celle, «Il perché») è alto 214 e LA tessera, aperta con il grafico a 120 px e il podio a cinque righe
  (doc/guide/hall-of-fame.md § Composizione mobile), 553 — la prima riga chiusa inizia a 943, e anche senza grafico (−170 px) resterebbe sotto; le 15 cifre
  fuori dal verdetto sono le 3 celle, le 2 della lettura e le 10 del podio, che restano intere (DESIGN.md → The Lifted-Figure Rule). A 768 la riga
  chiusa sta sopra la pill (`true`, registrato da `--tighten`). L'obiettivo «≤ 5 a 390» resta non raggiunto per questa
  pagina, e dichiarato: il 2026-10-14 la rimisura (invariata), il 2026-10-17 scrive la regola (DESIGN.md → The First-Screen Rule).
- **`2026-10-11: la prima riga chiusa (Sintesi) finisce a 879 contro la pill a 767…`** (2026-10-11, la Panoramica composta): Panoramica a 390,
  `firstClosedRowAbovePill` `false` — la striscia prende due righe (103 px: «+3000,00 €» è una cella larga, oltre i 9 caratteri una riga sua, come
  ogni variazione a quattro cifre) e LA tessera (442 px: eroe 66, la riga «Andamento» con la pill a 44 px 74, la curva già a
  120, le etichette 15, il conteggio 48) chiude a 757; «Il resto» 44, Sintesi 825 → 879. A 768 la riga sta sopra la pill
  (`true`). Le 5 cifre fuori dal verdetto a 390 sono le 3 celle, l'eroe e l'etichetta sinistra della curva: l'obiettivo «≤ 5»
  è raggiunto; `screens` 1,66 contro l'1,6 stimato dalla spec del giorno (in `git log -- doc/mobile/`; la striscia su due righe, non stimata).
- **`2026-10-11: la curva di PatrimonioTile a 120 px sotto desktop…`** (2026-10-11): Patrimonio `figuresAboveFold` 12 → 18 a 390 e
  22 → 25 a 768 — la curva più corta porta sopra la piega le etichette, il digest e il conteggio; `screens` scende (3,34 →
  3,23 · 2,1 → 2,04 · 2,73 → 2,64). È il cambio che la composizione di Patrimonio (2026-10-14) usa con gli stessi nomi.
- **`2026-10-11: deriva del giorno del mese, non del codice…`** (2026-10-11): sei voci (sette metriche) di Storico (390 `figuresAboveFold` 15 → 16,
  768 28 → 29), Allocazione (390 25 → 26 e cifre fuori 17 → 18, 1024 27 → 28) e Previdenza (768 24 → 26, 1024 `screens` 3,36
  → 3,37) — il codice di develop (1629613) misurato lo stesso giorno (uno `stash`, una build, il census sulle quattro
  superfici) dà esattamente questi valori, e anche Patrimonio a 390 dava 14 prima della curva: il fixture non è invariante al
  giorno come assume con le sue date relative al giorno della corsa (doc/guide/prima-schermata.md § Per-page blind spots; la prova N / N+1 chiesta il 2026-10-11, non fatta nemmeno il 2026-10-16, resta aperta).
- **Strette nello stesso commit, senza un `raisedBy` nuovo** (2026-10-11, `--tighten` della sessione): `screens` di una ventina di
  celle di altre superfici scende di 0,01–0,11 (Budget 390 2,73 → 2,67, Storico 390 4,82 → 4,71, Allocazione 390 3,63 →
  3,57, …) — la deriva del giorno nell'altro verso, registrata com'è misurata; nessuna cifra fuori dal verdetto si muove
  salvo quelle con `raisedBy` sopra.
- **Strette nello stesso commit, senza un `raisedBy` nuovo** (2026-10-10, `--tighten`; Divisione 1024 è una voce a tab e tiene quello della pill): dieci celle di altre superfici scendono
  di uno o due punti (Allocazione 390 `screens` 3,65 → 3,63, Divisione 390 cifre fuori 6 → 5, Coast 390 11 → 10,
  Tracciamento 768 cifre 24 → 23, Calcolatore 768 25 → 23, Divisione 1024 1,62 → 1,61 e 23 → 22, Dividendi 1024 5 → 4,
  What If 1024 10 → 8) perché l'unità di una cifra è ora uno span proprio in `NarrativeSegments` (una cella di
  monospazio in meno per cifra: qualche frase in una riga in meno). Il contatore del census riconosce la coppia
  cifra+unità solo in quello span (`[data-figure-unit]`): senza quel vincolo contava anche i KPI che stampano valore e
  unità divisi, che la baseline non ha mai contato — 25 cifre invece di 20 su Analisi a 768 con le tessere ferme
  (doc/guide/prima-schermata.md).

## Per-page blind spots

- **Patrimonio at 1024 flips between 12 and 11 figures above the fold on the same build** (2026-11-15, the minor tiles' rings, #538: 11, 11, 12 in
  three runs of `--viewports=1024 --surfaces=patrimonio`; `figuresOutsideVerdict` 9 / 8 with it): the «Strumenti» row of the
  landscape index is caught still loading (dimmed) or not. A run that reads 11 turns that develop-red entry green; neither
  reading is a change of the code.
