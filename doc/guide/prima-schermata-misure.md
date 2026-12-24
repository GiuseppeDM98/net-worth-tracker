# Le misure della prima schermata (baseline, fixture, altezza del verdetto)

> **When to open this guide** — anyone reading the first-screen budget (`perf/mobile-budget.json`) or comparing a census run with what came before. Split from `doc/guide/prima-schermata.md` on 2026-10-17, the day the mobile-composition series closed and its index (`doc/mobile/README.md`, now in `git log -- doc/mobile/`) was retired: that guide is the TOOL (commands, columns, ratchet, fixture), this one is the RECORD (the 2026-09-26 baseline on the mirror, the mirror after the series, the fixture table, the verdict's height). Why an entry is wider than it was — its `raisedBy` — is `doc/guide/prima-schermata-registro.md` since 2026-12-24, when this guide passed 500 lines. The body is in Italian, as the manual it came from.

## Files

| File | Cosa | Tracciato |
|---|---|---|
| `perf/mobile-budget.json` | Il budget per superficie × viewport che `npm run mobile:budget` tiene (fino al 2026-10-17 `doc/mobile/budget.json`: la storia in `git log --follow perf/mobile-budget.json`); ogni voce allargata porta il suo `raisedBy` | sì |
| `.mobile-census/last-run.json` | L'ultima corsa del censimento, da cui si rileggono le celle | no |

Suites to run after a change here: none — a table changes only after a census (`doc/guide/prima-schermata.md` § Files lists the suites of the tool).

## Baseline storica (2026-09-26, mirror, dev server)

### Come è stata misurata

- **Uno script Playwright usa-e-getta** (`doc/mobile/reference/mobile-census.mjs`, oggi in `git log -- doc/mobile/reference/`; Chromium headless, `isMobile` + `hasTouch`,
  locale it-IT) sul dev server degli emulatori (`npm run dev:emulator`, :3000) con il **mirror del proprietario**
  (`npm run mirror:seed -- <email>`: 25 asset, 1533 spese, 45 snapshot; rimosso a fine sessione). Per 19 superfici
  (11 route, con Cashflow e FIRE contate per tab: 9 + 5 + 5) a **390×844**, **768×1024** e **1024×768**: login vero,
  attesa di `h1` + prima cifra in euro + nessuno skeleton, poi 3 s per i count-up.
- **Le misure** (tutto relativo a `main`, che è lo scroller dell'app): `screens` = `scrollHeight / clientHeight`;
  le tessere visibili (`section.rounded-2xl`, `checkVisibility()`: le tab `forceMount` nascoste non contano) con
  `top`, altezza, cifre e parole; le cifre (`\d[\d.,]*\s?(€|%)`) e le parole totali e «sopra la piega» (il nodo
  inizia nella prima schermata); i controlli; i grafici; le tablist; `scrollWidth > clientWidth`. Due screenshot per
  superficie (prima schermata e pagina intera con `main` sbloccato).
- **Cosa NON misura**: i tempi (dev server, non build di produzione: la baseline dei tempi è doc/guide/velocita.md § Baseline in vigore, quella storica del 2026-09-26 in § Baseline storica);
  la differenza fra cifre «nel verdetto» e «fuori» (le ha contate lo script a mano nelle tre pagine dei mock; il censimento
  del 2026-10-10 la rende una misura). I dati grezzi (JSON e screenshot) restano fuori dal repo: portano le cifre reali.

> Presa PRIMA dei contributi del 2026-09-27. Da #401 la riga **Analisi a 390** cambia: sotto i 640 px il Flusso non è più
> un Sankey, `charts` scende da 2 a 1, cifre e controlli salgono, le schermate sono da rimisurare; a 768 e 1024 no. Dal
> 2026-09-28 (la nuova Esposizione, #407) cambiano le righe **Allocazione** (la base dell'Esposizione e la riga di copertura). #400 a interruttore spento
> e #403 non muovono righe. Rimisurate il 2026-10-10 (sotto): il budget nasce con i contributi dentro.

`screens` = schermate di scroll. `tiles` = tessere visibili (sopra la piega = che INIZIANO nella prima schermata;
«fully» = interamente dentro). `figures` = cifre € o % (totali / sopra la piega). `words` = parole (totali / sopra la
piega). `controls` = bottoni, link, tab, input (totali / sopra la piega).

### 390 × 844 (telefono)

| Superficie | screens | tiles (above / fully) | figures | words | controls | charts |
|---|---|---|---|---|---|---|
| Panoramica | 4,41 | 8 (1 / 0) | 107 / 20 | 535 / 156 | 21 / 7 | 0 |
| Patrimonio | 5,52 | 7 (1 / 0) | 221 / 17 | 1398 / 141 | 124 / 8 | 13 |
| Cashflow › Tracciamento | 4,34 | 5 (1 / 0) | 60 / 16 | 559 / 153 | 33 / 7 | 2 |
| Cashflow › Budget | 3,27 | 5 (1 / 0) | 64 / 15 | 480 / 151 | 26 / 8 | 1 |
| Cashflow › Centri | 1,92 | 3 (2 / 1) | 20 / 10 | 249 / 133 | 10 / 7 | 1 |
| Cashflow › Divisione | 1,90 | 4 (1 / 0) | 43 / 19 | 269 / 150 | 7 / 7 | 0 |
| Cashflow › Dividendi | 3,77 | 6 (1 / 0) | 36 / 8 | 473 / 112 | 24 / 11 | 2 |
| Analisi | 4,23 | 6 (1 / 0) | 56 / 12 | 571 / 142 | 32 / 6 | 2 |
| Rendimenti | 4,71 | 8 (1 / 0) | 53 / 7 | 640 / 155 | 27 / 9 | 2 |
| Storico | 5,05 | 5 (1 / 0) | 103 / 15 | 754 / 138 | 27 / 1 | 3 |
| Allocazione | 5,25 | 5 (2 / 1) | 194 / 27 | 1032 / 168 | 27 / 7 | 1 |
| Previdenza | 3,84 | 5 (1 / 0) | 59 / 16 | 623 / 139 | 9 / 2 | 0 |
| FIRE › Calcolatore | 3,37 | 4 (1 / 0) | 49 / 15 | 579 / 193 | 11 / 8 | 1 |
| FIRE › Coast | 2,75 | 3 (1 / 0) | 49 / 17 | 506 / 176 | 9 / 5 | 1 |
| FIRE › What If | 4,57 | 4 (1 / 0) | 82 / 18 | 710 / 167 | 25 / 16 | 1 |
| FIRE › Monte Carlo | 5,05 | 4 (1 / 0) | 34 / 7 | 617 / 151 | 48 / 5 | 2 |
| FIRE › Obiettivi (vuoto sul mirror) | 1,00 | 1 (1 / 1) | 0 / 0 | 51 / 51 | 6 / 6 | 0 |
| Hall of Fame | 3,43 | 5 (1 / 0) | 49 / 17 | 555 / 185 | 11 / 2 | 1 |
| Impostazioni | 2,11 | 3 (2 / 1) | 9 / 5 | 211 / 153 | 31 / 13 | 0 |

Lettura: su OGNI pagina con dati la prima schermata contiene il verdetto e l'inizio di UNA tessera; le cifre sopra la
piega (7–27) sono quasi tutte DENTRO il verdetto (Panoramica: 20 sopra la piega, il verdetto è alto 315 px e la tessera
hero 709 px; Tracciamento: la tessera Movimenti è alta 1587 px). Le pagine più lunghe: Patrimonio 5,5 · Allocazione
5,3 · Storico 5,1 · Monte Carlo 5,1 · Rendimenti 4,7.

### 768 × 1024 (tablet portrait) e 1024 × 768 (tablet landscape)

| Superficie | 768: screens | 768: tiles (above / fully) | 768: figures | 1024: screens | 1024: tiles (above / fully) | 1024: figures |
|---|---|---|---|---|---|---|
| Panoramica | 2,39 | 8 (3 / 1) | 107 / 43 | 3,11 | 8 (1 / 0) | 107 / 22 |
| Patrimonio | 3,46 | 7 (3 / 1) | 221 / 33 | 4,60 | 7 (1 / 0) | 221 / 23 |
| Cashflow › Tracciamento | 3,14 | 5 (3 / 1) | 60 / 30 | 4,21 | 5 (1 / 0) | 60 / 16 |
| Cashflow › Budget | 2,35 | 5 (3 / 1) | 64 / 21 | 2,98 | 5 (1 / 0) | 64 / 15 |
| Cashflow › Centri | 1,46 | 3 (2 / 1) | 20 / 19 | 1,74 | 3 (1 / 0) | 20 / 10 |
| Cashflow › Divisione | 1,25 | 4 (4 / 2) | 43 / 39 | 1,55 | 4 (1 / 0) | 43 / 19 |
| Cashflow › Dividendi | 2,39 | 6 (3 / 1) | 36 / 18 | 3,16 | 6 (1 / 0) | 36 / 7 |
| Analisi | 2,89 | 6 (3 / 1) | 56 / 29 | 3,87 | 6 (1 / 1) | 56 / 12 |
| Rendimenti | 2,75 | 8 (3 / 1) | 53 / 12 | 3,62 | 8 (1 / 0) | 53 / 7 |
| Storico | 3,20 | 5 (3 / 1) | 103 / 28 | 4,20 | 5 (1 / 0) | 103 / 16 |
| Allocazione | 3,34 | 5 (2 / 1) | 194 / 50 | 4,27 | 5 (2 / 1) | 194 / 36 |
| Previdenza | 2,34 | 5 (3 / 1) | 59 / 32 | 2,97 | 5 (1 / 0) | 59 / 16 |
| FIRE › Calcolatore | 2,01 | 4 (3 / 1) | 49 / 19 | 2,58 | 4 (1 / 0) | 49 / 15 |
| FIRE › Coast | 1,72 | 3 (2 / 1) | 49 / 24 | 2,14 | 3 (1 / 0) | 49 / 17 |
| FIRE › What If | 3,45 | 4 (1 / 0) | 82 / 25 | 4,64 | 4 (1 / 0) | 82 / 18 |
| FIRE › Monte Carlo | 2,75 | 4 (2 / 1) | 34 / 9 | 3,58 | 4 (1 / 0) | 34 / 8 |
| FIRE › Obiettivi | 1,00 | 1 (1 / 1) | 0 / 0 | 1,00 | 1 (1 / 1) | 0 / 0 |
| Hall of Fame | 2,17 | 5 (3 / 1) | 49 / 34 | 2,85 | 5 (1 / 0) | 49 / 17 |
| Impostazioni | 1,35 | 3 (3 / 2) | 9 / 7 | 1,68 | 3 (3 / 2) | 9 / 7 |

Lettura: a 768 la griglia a due colonne dimezza lo scroll (mediana ~2,4 schermate) e porta tre tessere sopra la piega,
una intera; a 1024 landscape (768 px di altezza) si torna a UNA tessera sopra la piega e ~3,1 schermate (mediana 3,11). La composizione
attuale premia il portrait e penalizza il landscape.

**Rimisurate il 2026-10-10 (il primo `mobile:census`, il giorno in cui nasce il budget)**, mirror riseminato quel giorno, build di produzione su :3200, `npm run
mobile:census` — le righe che i contributi del 2026-09-27/28 dovevano muovere (`screens` · tessere sopra la piega /
intere · cifre sopra la piega): **Analisi 390** 4,88 · 1/0 · 13 (#401: il Flusso sotto 640 px è barra e righe);
**Allocazione** 390 5,04 · 2/1 · 26 · 768 3,02 · 2/1 · 48 · 1024 3,86 · 2/1 · 36 (la nuova Esposizione, #407). La
definizione di cifra del censimento, più stretta (ritagli, `[inert]`, opacità 0 e sovrapposizioni `fixed` esclusi), sulla
stessa corsa differisce da quella della baseline di UNA cifra su 57 misure: gli altri scarti dal 26/9 sono dati del mese
(Divisione nello stato «quote non calcolabili», un verdetto con una riga in più); il dettaglio riga per riga stava nelle
note di quella sessione, che non sopravvivono al commit (WORKFLOW.md § Where things are recorded).

### Le tessere a 390 delle tre pagine dei mock (top e altezza in px da inizio `main`)

| Panoramica (navbar 66, verdetto 315) | top | h | cifre |
|---|---|---|---|
| Patrimonio totale lordo | 432 | 709 | 14 |
| Cashflow · mese | 1153 | 286 | 10 |
| Sintesi patrimoniale | 1451 | 294 | 11 |
| Composizione | 1757 | 403 | 16 |
| Costi | 2172 | 322 | 12 |
| Spese per categoria | 2506 | 387 | 15 |
| Entrate per categoria | 2905 | 348 | 12 |
| Asset principali | 3265 | 288 | 13 |

| Cashflow › Tracciamento (navbar 66, verdetto 148) | top | h | cifre |
|---|---|---|---|
| Cashflow · periodo | 373 | 521 | 9 |
| Spese per categoria | 906 | 354 | 15 |
| Entrate per categoria | 1273 | 316 | 12 |
| Risparmio nel tempo | 1600 | 293 | 3 |
| Movimenti | 1906 | 1587 | 24 |

| Rendimenti (navbar 74, verdetto 153) | top | h | cifre |
|---|---|---|---|
| Rendimento (TWR) | 478 | 585 | 5 |
| Rischio | 1075 | 337 | 3 |
| Consistenza | 1425 | 281 | 15 |
| Benchmark | 1718 | 408 | 9 |
| Contributi | 2137 | 469 | 11 |
| Da dove viene il rendimento | 2619 | 598 | 13 |
| Plusvalenze realizzate | 3228 | 135 | 1 |
| Capitale e mercato | 3375 | 331 | 3 |

## Dopo la serie (2026-10-16, mirror, build di produzione)

Lo stesso mirror riseminato il giorno della misura, `npm run mobile:census -- --email=mirror@example.com` sulla build di
`perf:build` servita su :3200 (19 superfici × 3 viewport in 2,7 minuti), con il codice della serie tutto in `develop` (fino al tablet in orizzontale del 2026-10-16). Cella =
`screens` · tessere che iniziano / stanno intere entro `main.clientHeight` · cifre sopra la piega / fuori dal verdetto sopra
la pill — le colonne del fixture (§ Il fixture), non quelle della tabella sopra: la definizione di cifra è quella del censimento (2026-10-10), la misura è sulla
build e non sul dev server, i dati sono quelli di un mese dopo. Solo conteggi, nessun importo.

| Superficie | 390 | 768 | 1024 |
|---|---|---|---|
| Panoramica | 1,77 · 1/1 · 5 / 5 | 1,17 · 8/7 · 5 / 5 | 1 · 8/8 · 12 / 12 |
| Patrimonio | 1,77 · 1/0 · 7 / 4 | 1,15 · 7/7 · 7 / 4 | 1,01 · 7/7 · 10 / 7 |
| Cashflow › Tracciamento | 1,7 · 1/0 · 13 / 7 | 1,2 · 5/3 · 15 / 9 | 1,15 · 5/4 · 16 / 10 |
| Cashflow › Budget | 1,82 · 1/0 · 13 / 8 | 1,3 · 5/5 · 13 / 8 | 1,17 · 5/4 · 15 / 10 |
| Cashflow › Centri | 1,52 · 1/0 · 10 / 7 | 1,11 · 3/3 · 10 / 7 | 1,01 · 3/3 · 10 / 7 |
| Cashflow › Divisione | 1,68 · 1/0 · 17 / 6 | 1,26 · 3/1 · 20 / 12 | 1,2 · 4/3 · 19 / 11 |
| Cashflow › Dividendi | 1,84 · 1/0 · 8 / 5 | 1,32 · 5/3 · 9 / 7 | 1,23 · 6/5 · 9 / 7 |
| Analisi | 1,86 · 1/0 · 8 / 5 | 1,23 · 6/6 · 9 / 5 | 1,14 · 6/6 · 13 / 10 |
| Rendimenti | 1,88 · 1/1 · 5 / 5 | 1,24 · 8/7 · 5 / 5 | 1,08 · 8/8 · 10 / 10 |
| Storico | 1,86 · 1/0 · 10 / 5 | 1,24 · 5/5 · 10 / 6 | 1,23 · 5/5 · 14 / 10 |
| Allocazione | 1,69 · 1/1 · 23 / 20 | 1,09 · 5/5 · 24 / 23 | 1,16 · 5/5 · 25 / 24 |
| Previdenza | 1,8 · 1/0 · 16 / 6 | 1,14 · 5/5 · 16 / 8 | 1,1 · 5/5 · 17 / 9 |
| FIRE › Calcolatore | 1,92 · 1/0 · 12 / 9 | 1,34 · 4/3 · 13 / 10 | 1,3 · 4/3 · 14 / 11 |
| FIRE › Coast | 1,88 · 1/0 · 16 / 12 | 1,22 · 3/3 · 22 / 14 | 1,3 · 3/2 · 19 / 15 |
| FIRE › What If | 2,25 · 1/0 · 15 / 5 | 1,69 · 1/0 · 22 / 11 | 1,82 · 4/3 · 17 / 8 |
| FIRE › Monte Carlo | 1,85 · 1/0 · 5 / 2 | 1,2 · 4/4 · 6 / 3 | 1,12 · 4/3 · 8 / 5 |
| FIRE › Obiettivi (spento sul mirror) | 1 · 1/1 · 0 / 0 | 1 · 1/1 · 0 / 0 | 1 · 1/1 · 0 / 0 |
| Hall of Fame | 1,8 · 1/0 · 19 / 15 | 1,24 · 5/5 · 19 / 17 | 1,22 · 5/4 · 22 / 20 |
| Impostazioni | 2,13 · 2/1 · 5 / 5 | 1,36 · 3/2 · 7 / 7 | 1,56 · 3/2 · 7 / 7 |

Lettura: la mediana delle schermate di scroll passa da 3,8 a **1,82** a 390, da ~2,4 a **1,23** a 768 e da 3,11 a **1,16** a
1024 — il landscape, che la composizione di prima penalizzava, è ora la vista più corta. Le pagine più lunghe di prima
(Patrimonio 5,5 · Allocazione 5,3 · Storico 5,1 · Monte Carlo 5,1 · Rendimenti 4,7) stanno fra 1,69 e 1,88. A 390 nove superfici restano sopra le cinque cifre fuori dal verdetto — letture, classifiche e LA tessera senza curva da
cedere, che il fixture dichiara (§ Il fixture e doc/guide/prima-schermata-registro.md): letture e classifiche restano intere (DESIGN.md → The Lifted-Figure Rule), il «≤ 5» conta ogni cifra, LA tessera compresa, la prima riga chiusa sotto la pill si registra `false` con un `raisedBy` (DESIGN.md → The First-Screen Rule) e dal 2026-10-15 le cifre mosse dalla composizione si registrano come misurate; sul mirror le cifre seguono i dati. Sopra le due
schermate a 390 solo What If (l'Evento è un modulo, LA tessera senza una curva da cedere) e Impostazioni (nessuna composizione).

## Il fixture (`census@example.com`, build di produzione)

**2026-10-10, `census@example.com`, build di produzione su :3200, 19 superfici × 3 viewport in 2,0 minuti; due
corse consecutive identiche.** È il budget (oggi `perf/mobile-budget.json`) com'è nato (`mobile:budget -- --tighten` sulla prima corsa) e
la tabella che ogni rimisura della serie, dal 2026-10-10 al 2026-10-16, ha aggiornato. Cella = `screens` · tessere che iniziano / stanno intere
entro `main.clientHeight` · cifre sopra la piega / cifre fuori dal verdetto sopra la pill · `riga` = `firstClosedRowAbovePill`
dove una riga chiusa esiste (`null` altrove, non stampato); `overflowX` `false` ovunque. **Le colonne 768 e 1024 riscritte dal
`budget.json` del 2026-10-16: il tablet composto — a 1024 LA tessera e la colonna delle righe —, vincolante
da allora: `informational` è vuota, a 768/1024 il misurato è il tetto (DESIGN.md → The First-Screen Rule); il valore di prima sta nella prima cella di
ogni riga.** **La colonna 1024 riscritta di nuovo dal `budget.json` dello stesso giorno (2026-10-16): lo stage in
orizzontale — la risposta a sinistra, l'indice a destra (DESIGN.md → The First-Screen Rule) — e le righe chiuse che rispondono (DESIGN.md → The Closed-Row Rule); il valore
di prima nella prima cella di ogni riga.** **Righe riscritte intere dal
`budget.json` del 2026-10-16 (il `--tighten` del 2026-10-15 aveva stretto Patrimonio 1024 e Budget 768
senza riportarlo qui, e il 2026-10-16 le ha riallargate con `raisedBy`: la deriva fra due macchine)** — la prima riscrittura intera fu dal file del 2026-10-11: il
`--tighten` di quella sessione aveva stretto una ventina di celle senza riportarle qui (le strette sono elencate in doc/guide/prima-schermata-registro.md), e
d'ora in poi ogni rimisura riscrive la tabella intera dal file, non la sola riga toccata. La tabella § Baseline storica (mirror, dev
server, 2026-09-26) non si tocca più. **Riscritta intera dal file il 2026-12-23**, dopo quasi dieci settimane di voci mosse e registrate
solo nel registro (Geist, le tab di Patrimonio, le macchine): il valore di ogni passaggio e il suo perché sono nel registro (doc/guide/prima-schermata-registro.md).

| Superficie | 390 | 768 | 1024 |
|---|---|---|---|
| Panoramica (2026-10-11, la pagina composta per il telefono: era 3,56 · 1/0 · 15 / 5 · 2,1 · 3/1 · 39 / 23 · 2,75 · 1/0 · 22 / 7; 2026-10-15: 390 `screens` 1,66 → 1,74 sulla macchina di riferimento; 2026-10-16, il tablet composto: 768 era 1,26 · 7/5 · 15 / 15 · riga `true` · 1024 era 1,6 · 1/0 · 10 / 7; 2026-10-16: 390 `screens` 1,74 → 1,75, la testata con i bersagli a 44 px, non riportato qui allora; 2026-10-16, lo stage in orizzontale: 1024 era 1,13 · 7/7 · 5 / 5 · riga `true`) | 1,82 · 2/1 · 5 / 5 · riga `false` | 1,17 · 8/7 · 5 / 5 · riga `true` | 1 · 8/8 · 10 / 10 · riga `true` |
| Patrimonio (2026-10-14, la pagina composta per il telefono: era 3,25 · 1/0 · 16 / 5 · 2,04 · 5/3 · 26 / 15 · 2,67 · 1/1 · 19 / 11; 2026-10-16, il tablet composto: 768 era 1,25 · 5/3 · 16 / 13 · 1024 era 1,58 · 1/0 · 10 / 7; 2026-10-16, lo stage in orizzontale: 1024 era 1,09 · 6/5 · 7 / 4 · riga `true`) | 1,86 · 1/0 · 7 / 3 · riga `false` | 1,21 · 6/5 · 7 / 4 · riga `true` | 1,08 · 6/6 · 12 / 9 · riga `true` |
| Patrimonio › Andamento (2026-11-29, prima misura: 1,26 · 1/0 · 8 / 4 · 1 · 1/1 · 8 / 8 · 1,09 · 1/0 · 5 / 5, doc/guide/prima-schermata-registro.md; 2026-12-09, la pill «Strumenti | Classi»: 390 `screens` era 1,26, 768 era 1 · 8 / 8, 1024 era 1,09) | 1,4 · 1/0 · 4 / 3 | 1,05 · 1/1 · 9 / 9 | 1,17 · 1/0 · 5 / 5 |
| Cashflow › Tracciamento (2026-10-12, la pagina composta per il telefono: era 3,16 · 1/0 · 15 / 5 · 2,34 · 3/1 · 23 / 13 · 3,07 · 1/0 · 14 / 5; 2026-10-15: era 1,67 · 12 / 5 · 16 · 14, la deriva del giorno del mese, ogni mese passato del seed ora al giorno 5; 2026-10-16, il tablet composto: 768 era 1,28 · 3/3 · 18 / 10 · 1024 era 1,6 · 1/0 · 16 / 5; 2026-10-16: 390 `screens` 1,69 → 1,7, la testata con i bersagli a 44 px, non riportato qui allora; 2026-10-16, lo stage in orizzontale: 1024 era 1,25 · 5/3 · 13 / 7 · riga `true`) | 1,7 · 1/0 · 13 / 7 · riga `false` | 1,2 · 5/3 · 15 / 9 · riga `false` | 1,14 · 5/4 · 16 / 9 · riga `true` |
| Cashflow › Budget (2026-10-12, la pagina composta per il telefono: era 2,67 · 1/1 · 15 / 9 · 1,9 · 3/1 · 21 / 11 · 2,37 · 1/0 · 15 / 9; 2026-10-16, il tablet composto: 768 era 1,36 · 4/4 · 17 / 11 · riga `true` · 1024 era 1,62 · 1/0 · 17 / 9; 2026-10-16, lo stage in orizzontale: 1024 era 1,29 · 5/4 · 15 / 9 · riga `true`; 2026-12-09: 390 `screens` era 1,83; 2026-12-23, il verdetto lungo dietro «Il perché»: 390 cifre era 15 / 9) | 1,86 · 1/0 · 10 / 9 · riga `false` | 1,3 · 5/5 · 15 / 9 · riga `false` | 1,17 · 5/4 · 17 / 11 · riga `true` |
| Cashflow › Centri (2026-10-12, la pagina composta per il telefono: era 2,03 · 1/0 · 10 / 5 · 1,47 · 2/1 · 18 / 11 · 1,78 · 1/0 · 10 / 5; 2026-10-16, il tablet composto: 768 era 1,19 · 3/3 · 10 / 5 · riga `true` · 1024 era 1,38 · 1/0 · 10 / 5; 2026-10-16: 390 `screens` 1,55 → 1,56, la testata con i bersagli a 44 px, non riportato qui allora; 2026-10-16, lo stage in orizzontale: 1024 era 1,14 · 3/2 · 10 / 5 · riga `true`; 2026-12-23, il verdetto lungo dietro «Il perché»: 390 cifre era 10 / 5) | 1,56 · 1/0 · 8 / 5 · riga `false` | 1,13 · 3/3 · 10 / 5 · riga `true` | 1,06 · 3/2 · 11 / 6 · riga `true` |
| Cashflow › Divisione (2026-10-12, la pagina composta per il telefono: era 2,01 · 1/0 · 22 / 5 · 1,31 · 4/2 · 38 / 18 · 1,61 · 1/0 · 22 / 8; 2026-10-16, il tablet composto: 768 era 1,19 · 4/2 · 19 / 11 · 1024 era 1,5 · 1/0 · 16 / 7; 2026-10-16: 390 `screens` 1,62 → 1,63, la testata con i bersagli a 44 px, non riportato qui allora; 2026-10-16, lo stage in orizzontale: 1024 era 1,26 · 4/3 · 16 / 7 · riga `true`) | 1,66 · 1/0 · 17 / 7 · riga `false` | 1,2 · 4/3 · 19 / 11 · riga `false` | 1,12 · 4/3 · 20 / 12 · riga `true` |
| Cashflow › Dividendi (2026-10-12, la pagina composta per il telefono: era 3,03 · 2/1 · 8 / 4 · 1,92 · 3/1 · 16 / 12 · 2,45 · 3/1 · 7 / 4; 2026-10-16, il tablet composto: 768 era 1,15 · 6/6 · 6 / 4 · riga `true` · 1024 era 1,41 · 1/1 · 6 / 4; 2026-10-16: 390 `tilesFullyAboveFold` 2 → 1, la testata con i bersagli a 44 px, non riportato qui allora; 2026-10-16, lo stage in orizzontale: 1024 era 1,08 · 6/6 · 6 / 4 · riga `true`) | 1,61 · 2/1 · 6 / 4 · riga `false` | 1,16 · 6/6 · 6 / 4 · riga `true` | 1,08 · 6/6 · 8 / 6 · riga `true` |
| Analisi (2026-10-14, la pagina composta per il telefono: era 3,68 · 1/0 · 12 / 7 · 2,43 · 3/1 · 20 / 13 · 3,25 · 1/1 · 12 / 7; 2026-10-16, il tablet composto: 768 era 1,27 · 6/5 · 12 / 9 · riga `true` · 1024 era 1,61 · 1/0 · 12 / 7; 2026-10-16, lo stage in orizzontale: 1024 era 1,24 · 6/4 · 8 / 5 · riga `true`) | 2,11 · 1/0 · 8 / 4 · riga `false` | 1,27 · 5/3 · 14 / 11 · riga `false` | 1,43 · 5/4 · 14 / 10 · riga `true` |
| Rendimenti (2026-10-14, la pagina composta per il telefono: era 4,09 · 1/0 · 8 / 6 · 2,47 · 3/1 · 16 / 11 · 3,25 · 1/0 · 8 / 6; 2026-10-16, il tablet composto: 768 era 1,28 · 5/5 · 7 / 7 · riga `true` · 1024 era 1,62 · 1/0 · 7 / 6; 2026-10-16, lo stage in orizzontale: 1024 era 1,23 · 6/5 · 5 / 5 · riga `true`) | 1,79 · 1/1 · 5 / 5 · riga `false` | 1,16 · 7/7 · 5 / 5 · riga `true` | 1,08 · 7/7 · 10 / 10 · riga `true` |
| Storico (2026-10-14, la pagina composta per il telefono: era 4,71 · 1/0 · 16 / 9 · 3,03 · 3/1 · 29 / 19 · 3,96 · 1/0 · 16 / 10; 2026-10-16, il tablet composto: 768 era 1,31 · 5/5 · 16 / 12 · riga `true` · 1024 era 1,66 · 1/0 · 16 / 10; 2026-10-16, lo stage in orizzontale: 1024 era 1,37 · 5/4 · 12 / 8 · riga `true`) | 1,84 · 1/0 · 11 / 8 · riga `false` | 1,24 · 5/5 · 11 / 8 · riga `true` | 1,23 · 5/5 · 15 / 12 · riga `true` |
| Allocazione (2026-10-15, la pagina composta per il telefono: era 3,57 · 2/1 · 26 / 18 · 2,33 · 4/2 · 33 / 28 · 2,96 · 2/1 · 28 / 23; 2026-10-16, il tablet composto: 768 era 1,2 · 5/5 · 18 / 17 · riga `true` · 1024 era 1,48 · 2/1 · 18 / 17 · riga `true`; 2026-10-16, lo stage in orizzontale: 1024 era 1,07 · 5/5 · 18 / 16 · riga `true`) | 1,7 · 2/1 · 17 / 16 · riga `false` | 1,17 · 5/5 · 18 / 16 · riga `true` | 1,21 · 5/5 · 19 / 18 · riga `true` |
| Allocazione › Accumulo (nel budget dal 2026-11-17; in questa tabella dal 2026-12-23) | 1,71 · 1/0 · 11 / 7 · riga `false` | 1,27 · 3/1 · 13 / 10 · riga `false` | 1,27 · 4/3 · 11 / 8 · riga `true` |
| Previdenza (2026-10-15, la pagina composta per il telefono: era 3,85 · 1/0 · 12 / 7 · 2,59 · 3/1 · 26 / 12 · 3,37 · 1/0 · 12 / 9; 2026-10-16, il tablet composto: 768 era 1,41 · 1/1 · 11 / 11 · 1024 era 1,75 · 1/0 · 9 / 9; 2026-10-16, lo stage in orizzontale: 1024 era 1,34 · 5/4 · 9 / 9 · riga `true`) | 1,96 · 1/0 · 11 / 9 · riga `false` | 1,24 · 5/3 · 11 / 11 · riga `false` | 1,2 · 5/4 · 14 / 14 · riga `true` |
| FIRE › Calcolatore (2026-10-15, la pagina composta per il telefono: era 3,13 · 1/0 · 16 / 8 · 1,91 · 3/1 · 23 / 12 · 2,45 · 1/0 · 16 / 9; 2026-10-16, il tablet composto: 768 era 1,24 · 4/4 · 18 / 11 · riga `true` · 1024 era 1,54 · 1/0 · 14 / 9; 2026-10-16, lo stage in orizzontale: 1024 era 1,31 · 4/3 · 14 / 11 · riga `true`) | 1,81 · 1/0 · 13 / 10 · riga `false` | 1,22 · 4/4 · 18 / 11 · riga `true` | 1,2 · 4/3 · 15 / 12 · riga `true` |
| FIRE › Coast (2026-10-15, la pagina composta per il telefono: era 2,25 · 1/0 · 16 / 10 · 1,55 · 3/2 · 20 / 12 · 1,95 · 1/0 · 16 / 11; 2026-10-16, il tablet composto: 768 era 1,27 · 3/3 · 22 / 12 · riga `true` · 1024 era 1,59 · 1/0 · 17 / 11; 2026-10-16, lo stage in orizzontale: 1024 era 1,39 · 3/2 · 17 / 13 · riga `true`) | 1,65 · 1/1 · 13 / 13 · riga `false` | 1,16 · 3/3 · 18 / 18 · riga `true` | 1,21 · 3/3 · 15 / 15 · riga `true` |
| FIRE › What If (2026-10-15, la pagina composta per il telefono: era 4,06 · 1/0 · 20 / 5 · 3,03 · 2/1 · 27 / 17 · 4,02 · 1/0 · 20 / 8; 2026-10-16, il tablet composto: 768 era 1,33 · 2/1 · 21 / 13 · 1024 era 1,66 · 1/0 · 14 / 6; 2026-10-16, lo stage in orizzontale: 1024 era 1,34 · 4/3 · 14 / 6 · riga `true`) | 1,58 · 1/0 · 13 / 9 · riga `false` | 1,2 · 4/3 · 13 / 13 · riga `false` | 1,16 · 4/3 · 13 / 13 · riga `true` |
| FIRE › Monte Carlo (2026-10-15, la pagina composta per il telefono: era 4,89 · 1/0 · 6 / 1 · 2,67 · 2/1 · 8 / 3 · 3,47 · 1/0 · 7 / 2; il 4,89 era l'oscillazione del 2026-10-12; 2026-10-16, il tablet composto: 768 era 1,29 · 3/2 · 6 / 3 · 1024 era 1,59 · 1/0 · 6 / 2; 2026-10-16, lo stage in orizzontale: 1024 era 1,22 · 4/3 · 6 / 3 · riga `true`) | 1,65 · 1/0 · 4 / 3 · riga `false` | 1,13 · 4/4 · 4 / 3 · riga `true` | 1,08 · 4/4 · 6 / 5 · riga `true` |
| FIRE › Obiettivi (2026-10-15: acceso nel seed con un obiettivo inventato; era spento, 1 · 1/1 · 0 / 0 ovunque; 2026-10-16, il tablet composto: 768 era 1 · 4/4 · 9 / 0 · riga `true` · 1024 era 1,19 · 4/3 · 9 / 0 · riga `true`; 2026-10-16, lo stage in orizzontale: 1024 era 1 · 4/4 · 9 / 9 · riga `true`) | 1,31 · 4/4 · 9 / 9 · riga `true` | 1 · 4/4 · 9 / 9 · riga `true` | 1,08 · 4/4 · 11 / 11 · riga `true` |
| Hall of Fame (2026-10-10, la pagina composta per il telefono: era 2,88 · 1/0 · 17 / 12 · 1,84 · 3/1 · 34 / 25 · 2,37 · 1/0 · 17 / 12; 2026-10-16, il tablet composto: 768 era 1,3 · 5/4 · 19 / 17 · riga `true` · 1024 era 1,65 · 1/0 · 17 / 15 · riga `false`; 2026-10-16, lo stage in orizzontale: 1024 era 1,31 · 5/4 · 17 / 15 · riga `true`) | 1,8 · 1/0 · 19 / 15 · riga `false` | 1,23 · 5/5 · 19 / 17 · riga `true` | 1,21 · 5/4 · 22 / 20 · riga `true` |
| Impostazioni (2026-10-15: 768 1,36 → 1,38 e 1024 1,69 → 1,71 sulla macchina di riferimento; 2026-10-16, lo stage in orizzontale: 1024 era 1,71 · 3/2 · 4 / 4) | 2,38 · 2/1 · 3 / 2 | 1,61 · 3/2 · 5 / 5 | 1,86 · 3/2 · 5 / 5 |

**Rimisurata il 2026-10-16 nella sessione che ha scritto la composizione in DESIGN.md** (nessun codice toccato; build di produzione su :3200, 2,1 minuti): 335 delle 342
misure identiche a `budget.json`, sette più basse per la deriva del giorno — `screens` di Budget, Storico, Allocazione, Calcolatore e
Coast a 390 e di Impostazioni a 768, e a 390 una tessera intera in più su Allocazione —, non strette (la deriva del giorno non si stringe);
`mobile:budget` verde su 57, rosso con il tetto di Panoramica 390 a 1,74 (misurato 1,75). La tabella sopra resta quella del file.

**Rimisurata il 2026-10-17 alla chiusura della serie** (il codice mergiato di #468, nessun codice dell'app toccato; build di
produzione su :3200, 2,5 minuti, `yahooCalled` falso): `mobile:budget` verde su 57, le stesse sette misure più basse del giorno
prima, non strette.

**Rimisurata il 2026-11-11 al ritiro dei dettagli di Registra** (il codice mergiato di #514, il ponte «Chiedi
all'Assistente» nell'asse di Tracciamento; build di produzione su :3200, 1,8 minuti): Tracciamento nel budget a 390, 768 e
1024; **12 voci rosse, quante la sessione di #514 ne contava su develop prima del ponte** (senza nominarle) e nessuna
di Tracciamento — Patrimonio 1024
(`figuresAboveFold` 12 su 11, `figuresOutsideVerdict` 9 su 8), Budget 390 (`screens` 1,86 su 1,83), Centri 1024 (1,07 su
1,04), Allocazione 390 · 768 · 1024 (1,66 su 1,59 · 1,12 su 1,07 · 1,23 su 1,16), Previdenza 768 (`screens` 1,24 su 1,22,
`tilesFullyAboveFold` 3 sotto 5), Calcolatore 768 (1,24 su 1,22), Coast 1024 (1,3 su 1,25), What If 1024
(`figuresOutsideVerdict` 10 su 8). Non allargate: restano l'aperto di CLAUDE.md («`mobile:budget` non rimisurato dopo le
etichette più lunghe»), da decidere voce per voce in una sessione sua.

**Rimisurata il 2026-11-14 al ritiro delle scritture del registro in transazione** (il codice mergiato di #526 contro
`develop` prima del merge, 3fdf11a1; due build `perf:build` sulla stessa macchina, :3200): 57 voci identiche, le stesse
12 rosse. **Patrimonio 1024 legge 11 o 12 sulla STESSA build**: i primi tre census di HEAD (il primo sull'account
`census` appena migrato) hanno dato `figuresAboveFold` 11, i nove successivi 12 come la base; nello screenshot del
run a 11 la riga «Strumenti» era ancora sbiadita. Una voce che si muove di una cifra su Patrimonio 1024 si ripete prima
di fermarsi.

**La tessera «Primi passi» della Panoramica non è misurata** (2026-12-15, doc/guide/primi-passi.md § La tile): il
fixture è un account completo — strumenti comprati, voci del Cashflow, snapshot oltre il terzo —, quindi la tessera
non c'è e la Panoramica del censimento resta quella di prima; `perf/mobile-budget.json` non cambia. La schermata del
primo avvio (verdetto senza striscia, LA tessera, «Primi passi» aperta) la tengono `e2e/overview.mobile.spec.ts` e
`e2e/overview.tablet.spec.ts`, non il budget.

## L'altezza del verdetto

`verdictHeight` in px, «Il perché» chiuso: il 2026-12-23, prima che la striscia fosse impacchettata per il telefono, e il 2026-12-24, con
ogni pagina composta (doc/guide/prima-schermata.md § Il verdetto chiuso). Nessuna delle 63 misure è cresciuta.

| Superficie | 390 prima / oggi | 768 prima / oggi | 1024 prima / oggi |
|---|---|---|---|
| Panoramica | 196 / 144 | 142 / 142 | 142 / 142 |
| Patrimonio | 269 / 204 | 164 / 164 | 187 / 187 |
| Patrimonio › Andamento | 222 / 211 | 194 / 194 | 194 / 194 |
| Cashflow › Tracciamento | 299 / 288 | 258 / 258 | 258 / 258 |
| Cashflow › Budget | 165 / 162 | 143 / 142 | 143 / 142 |
| Cashflow › Centri | 153 / 152 | 80 / 80 | 103 / 103 |
| Cashflow › Divisione | 326 / 316 | 258 / 258 | 258 / 258 |
| Cashflow › Dividendi | 163 / 163 | 140 / 140 | 140 / 140 |
| Analisi | 390 / 379 | 243 / 243 | 243 / 243 |
| Rendimenti | 293 / 283 | 220 / 220 | 266 / 266 |
| Storico | 259 / 226 | 187 / 187 | 187 / 187 |
| Allocazione | 187 / 176 | 164 / 164 | 164 / 164 |
| Allocazione › Accumulo | 192 / 182 | 164 / 164 | 164 / 164 |
| Previdenza | 308 / 206 | 202 / 202 | 202 / 202 |
| FIRE › Calcolatore | 187 / 176 | 164 / 164 | 187 / 187 |
| FIRE › Coast | 232 / 132 | 187 / 142 | 187 / 142 |
| FIRE › What If | 254 / 132 | 209 / 142 | 209 / 142 |
| FIRE › Monte Carlo | 284 / 132 | 187 / 142 | 187 / 142 |
| FIRE › Obiettivi | 80 / 80 | 58 / 58 | 58 / 58 |
| Hall of Fame | 214 / 204 | 164 / 164 | 164 / 164 |
| Impostazioni (senza verdetto) | 0 / 0 | 0 / 0 | 0 / 0 |

`perf:build` su :3200, `census@example.com`, stessa macchina (Windows, Node 24). **Dove il taglio è stato provato e scartato**
(proprietario, 2026-12-23): Budget, Centri di Costo e Dividendi a 768 e 1024, dove la frase intera sta su due o tre righe e il pulsante ne
occupa due (quasi sempre +21…+44 px); Obiettivi e Previdenza, tre o quattro righe, seguono la stessa regola e si tagliano solo sotto 768. **Storico sotto l'anno**
(proprietario, 2026-12-24): un paragrafo entro 160 caratteri resta intero, perché tagliato cresceva di 22 px a 390 e di 21 a 768. Il fixture non
vede né una vendita tassata, né un target irraggiungibile, né cinque obiettivi, né due contribuenti, né uno storico corto: quelle altezze si
misurano sulle fotografie.

## Per-page blind spots

- **La tabella del fixture è il budget, non la misura di un giorno**: le celle sono i valori di `perf/mobile-budget.json`, e una corsa che legge qualche centesimo più in basso resta verde senza stringere (la deriva del giorno e della macchina, `doc/guide/prima-schermata.md` § Per-page blind spots).
