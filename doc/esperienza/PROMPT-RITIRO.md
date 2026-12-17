# Il prompt di ritiro di una spec della serie `doc/esperienza/`

> Generato il 2026-12-07 da `08_CREA_RITIRO_SPEC`. Chi lo usa dopo un ritiro aggiorna i precedenti e le misure e
> lascia il corpo com'è; il ritiro dell'ultima spec porta via questo file con la cartella.
>
> Ritiri fatti: ESP-22 il 2026-12-09 (la base verde: solo testo, nessun codice corretto); ESP-01 il 2026-12-15 (il
> segnale dei primi passi: solo testo — un docblock tronco, due conteggi chiusi, due rimandi delle sorelle —, nessun
> codice corretto); ESP-02 il 2026-12-15 (il percorso dei primi passi: solo testo — quattro elenchi chiusi
> dei padroni di `PathCard` e di `onRegisterTrade` riaperti, tre rimandi delle sorelle —, nessun codice corretto);
> ESP-03 il 2026-12-15 (la tile dei primi passi: due test e2e corretti su decisione del proprietario — P1 letto a
> riposo con `atRest`, P3 senza altre righe anche a 768 —, sei frasi e commenti superati, il contratto C3 e due
> rimandi delle sorelle); ESP-04 il 2026-12-15 (gli stati vuoti e la categoria creata: solo testo — tre elenchi
> chiusi sull'aggiunta di una voce riaperti, un blind spot completato, un'etichetta fuori da due `raisedBy` —, nessun codice corretto);
> ESP-05 il 2026-12-15 (la regola della revisione dei budget: solo testo — le sigle dei test tolte da undici
> `describe`, due commenti e una frase di guida riaperti sul periodo e sulle frasi semplici, una rinuncia di § 10
> portata nella guida —, nessun codice corretto); ESP-06 il 2026-12-16 (i dati della revisione dei budget: un test dom
> nuovo per l'avviso del tab dopo una lettura fallita, su decisione del proprietario; le mutazioni scritte nelle
> intestazioni di sei test, un rinvio di § 10 portato nella guida, quattro rimandi ripuntati —, nessun codice di runtime
> corretto); ESP-07 il 2026-12-16 (la modalità dell'Assistente della revisione dei budget: solo testo —
> le mutazioni rifatte e scritte nelle intestazioni di sette test, «ogni modalità» riaperto su ventotto righe di
> codice, guide, README, CLAUDE.md e AGENTS.md, due rinunce di § 10 e il perché del system portati nella guida, una
> frase di ESP-09 sul segno allineata al codice —, nessun codice di runtime corretto; 63 spec vive); ESP-08 il
> 2026-12-17 (la card della revisione dei budget: un difetto a runtime corretto su decisione del proprietario — il campo
> di «Modifica» e «Annulla» restano sotto un rifiuto causato dall'importo scritto —, quattro rami coperti da test nuovi,
> le undici mutazioni di § 6 rifatte e scritte nelle intestazioni, un commento che diceva un'invalidazione inesistente,
> le tre rinunce di § 10 portate nella guida; `vite` curato da un critico nuovo su deroga alla regola 8; 62 spec vive);
> ESP-09 il 2026-12-17 (gli inviti alla revisione dei budget: un difetto a runtime corretto su decisione del
> proprietario — il codice dell'invito pesava 9,3 KB gz su ogni visita dell'Assistente, 776,0 su un tetto di 767, il
> 766,7 del commit d'implementazione letto su una build vecchia: ora un chunk a richiesta, 767,6 su 768 —, le sigle
> dei test tolte da quattro nomi e due intestazioni E2E, due numeri di decisione e un'etichetta riscritti nelle guide,
> un conteggio chiuso riaperto, una rinuncia di § 10 portata nella guida, una riga del `Draft Release Temp.md`
> riattaccata; 61 spec vive; la prossima è la sessione che divide `doc/guide/assistente.md`, a 501 righe).
>
> Il prompt che il proprietario incolla per ritirare UNA spec di `doc/esperienza/` (`doc/esperienza/README.md` § 8
> regola 13: implementazione → ritiro → implementazione). Ogni segnaposto del corpo è sostituito con ciò che il repo
> diceva il 2026-12-07 su `docs/prompt-ritiro-esperienza-2026-12-07` (da `develop` @ 758d514c), e ogni conteggio è
> scritto come il COMANDO che lo misura accanto al valore di quel giorno: i valori invecchiano a ogni ritiro, i
> comandi no. Il file è in italiano perché è un prompt del proprietario, come il § 11 di ogni spec (WORKFLOW.md
> regola 4); le spec, l'indice e le guide restano in inglese. Il predecessore è il prompt della serie sui dati:
> `git show 995ab13e^:doc/dati/PROMPT-RITIRO.md`.

```text
SPEC DA RITIRARE: doc/esperienza/ESP-NN-nome.md      <- l'unico punto da compilare

Ritira la spec scritta qui sopra. Nel resto di questo prompt <SPEC> è quel percorso, <NN>
il suo numero e <SLUG> il resto del nome senza «.md»: ricavali tu, non chiedermeli. Se il
file non esiste, FERMATI e dimmelo prima di fare qualsiasi cosa.

PREREQUISITO, da misurare e non da assumere: la spec è IN ESERCIZIO, cioè QUATTRO segnali,
tutti (proprietario, 2026-11-24: doc/guide/collaudo.md § Where things are recorded, «A spec
is retired only once it is in service»; indice § 8 regole 13 e 14, decisione 3) — (1) la PR
della spec è MERGIATA IN `develop` e la sua riga di § 6 dell'indice dice `implemented`:
numero e data in `git log --first-parent develop --format="%h %ad %s" --date=short`; (2)
quel commit è su `main`, cioè in produzione — in questa serie `develop` va su `main` dopo
OGNI spec, con la PR che apro io (decisione 3, regola 14; WORKFLOW.md § 3 «Branches»):
`git fetch origin`, poi `git merge-base --is-ancestor <commit della spec> origin/main &&
echo su-main`; (3) la prova di chiusura che la spec nomina è rifatta sul codice mergiato,
PRIMA di qualsiasi modifica: la suite d'area (la riga «Suites to run after a change here»
del § Files della guida del dominio) e le E2E che la spec elenca in § 6 verdi sugli
emulatori, più i due budget dove il suo § 8 (o il § 7) li chiede — `perf:budget` (lo
nominano tutte tranne 10, 11 e 71: `grep -L "perf:budget" doc/esperienza/ESP-*.md`),
`mobile:census` + `mobile:budget` (li nominano 57 spec: `grep -l "mobile:census"
doc/esperienza/ESP-*.md | wc -l`; nominarlo non è doverlo — 02 § 8 scrive «not owed» —,
quindi si legge la frase), con la regola dei due budget (indice § 8 regola 8: un tetto
alzato di ≤ 1 KB gz ha `raisedBy` e la riga in doc/guide/velocita.md § Registro dei tetti
alzati; il census solo dal giorno 5 al penultimo del mese: in un giorno che il fixture
rifiuta me lo dici e decido io, come per DATI-14 e DATI-20, con l'erede scritto nei blind
spots della guida). Per le sedici di Velocità (22–37: `grep -l "misura.mjs"
doc/esperienza/ESP-*.md`) la misura dei tempi del «dopo» NON si rifà al ritiro: si legge
la sua cartella `perf/misure/<data>-<commit>/` e la sua riga in doc/guide/velocita.md
§ «Le sessioni della velocità» (contratto C27; la sezione nasce con 22: `grep -c "Le
sessioni della velocità" doc/guide/velocita.md` → 0 il 2026-12-07), e che il limite della
spec sia retto dalla mediana scritta lì; (4) IL MIO CONTROLLO IN PRODUZIONE è fatto e
detto (regola 14: «The checks on the owner's production account follow each merge and
precede the retirement»), quello che il § 8 e il § 7 della spec nominano sul mio account
vero (`awk '/^## 7\. /{p=1} /^## 9\. /{p=0} p' <SPEC> | grep -n -i "production"`), spec
per spec, letto nei § 8 il 2026-12-07: 05 e 10 — nessuno, e va detto («Nothing reaches
production behaviour», «Nothing reaches the user with this commit»); 71 — nessuno
(«Nothing to deploy»); 02 e 04 — la fase F stessa, che per queste due segue la PR `develop`
→ `main`; 11 — Vercel › Cron Jobs elenca cinque voci, e la riga di log `[cron] month-notes
<yyyy-mm>: notes { written, quiet, skipped, errors, left }`; 21 — il controllo guidato sui
miei dispositivi (Safari su un Mac, Chrome su un Pixel), in produzione, con l'app tolta e
installata di nuovo; 23 — un accesso con email e uno con Google, un cambio di tema, un
accesso Google con un indirizzo non ammesso che finisce sullo stesso rifiuto di prima; 32
— Storico aperto una volta e il `Server-Timing` della richiesta (un ricalcolo, poi una
lettura fresca); 33 — lo stesso su Analisi; 35 — l'app aperta sul telefono e sul computer:
ogni dispositivo conia il suo cookie alla prima apertura, senza chiedere l'accesso; 36 —
va su `main` solo dopo che 35 è in produzione da abbastanza perché i miei dispositivi
abbiano il cookie; 38 — l'installazione fatta dalla produzione, non da una preview; le
altre — la novità della spec vista sul conto vero dopo il merge. Sta scritto nella riga di
§ 6, nel «Latest» di CLAUDE.md o nel messaggio del commit di implementazione; se non c'è
me lo chiedi con AskUserQuestion, e a «non ancora» ti FERMI. Un flag di ritorno indietro
acceso in produzione (`NEXT_PUBLIC_SERVER_SESSION=false` per 35 e 36,
`NEXT_PUBLIC_PERSIST_QUERIES=false` per 34) vuol dire che la spec NON è in esercizio: se
non sta scritto me lo chiedi. UNA SPEC «MISURATA, SCARTATA» PER INTERO (regola 15; oggi
può capitare a 31, § 8) si ritira a SEGNALI RIDOTTI (proprietario, 2026-12-07, decisione
146): il commit con la riga «misurata, scartata» di § 6 e la cartella della misura è in
`develop` e su `main`; niente prova di chiusura né controllo in produzione; i due numeri
passano come riga nella tabella di § 11 dell'indice, poi la spec si cancella e la riga di
§ 6 esce; il passo 1 qui sotto si riduce a provare che NESSUN codice della spec è
nell'albero. NON sono segnali: `develop` da solo; la preview Vercel della PR (tiene il solo
account demo, che blocca ogni funzione AI — WORKFLOW.md § 3 —, e un'app installata da lì è
l'app della preview, 38 § 8); il giro F sugli emulatori o sul mirror della sessione di
implementazione; e ciò che aspetta il CALENDARIO, che è il caso reale — 09: la prima email
annuale con la riga parte il 1° gennaio 2027, gli inviti si vedono dal 4 gennaio a fine
febbraio; 11–14: la prima nota automatica, il 1° del mese dopo il deploy di 11; 34: la
prima settimana dopo il deploy, il primo ritorno a due giorni di distanza; 68: lo strato
«Natale», solo a dicembre; 69: «Estate», solo ad agosto; 70: il tema che cambia al cambio
del mese italiano; 21: l'app installata prima del deploy, che tiene nome e icona vecchi
finché non la reinstallo. Ciò che di questo resta da vedere al ritiro si scrive in UNA
frase nell'«Open» del «Latest» di CLAUDE.md (`grep -n -o -E "Open: [^.]{0,80}" CLAUDE.md`:
c'è già, riga 17 il 2026-12-07). Il
caso reale NON è un prerequisito: dove è a portata di giorni lo si cerca e lo si scrive,
ma non lo si aspetta mai — ciò che l'uso vero insegnerà diventa feedback e poi una spec
nuova, e quando il caso arriva si annota nella riga di stato della spec ritirata, come
storia. Il collaudo della sessione di implementazione vale come prova della spec, non
come segnale. DDL: nessun DDL SQL e nessuna migrazione di dati (Firestore; ogni § 8 lo
dice: `grep -L -i -E "migrat|backfill" doc/esperienza/ESP-*.md` → la sola 71, «Nothing to
deploy»); l'equivalente sono le REGOLE e gli INDICI Firestore, pubblicati A MANO e mai da
un merge (`grep -n "inert until deployed" AGENTS.md`; i comandi: `grep -n "deploy --only
firestore" SETUP.md`), e i CRON di `vercel.json`, che invece viaggiano con il deploy di
`main`. Chi ne porta, misurato il 2026-12-07 sui § 8 (`for f in doc/esperienza/ESP-*.md;
do awk '/^## 8\. /{p=1;next} /^## 9\. /{p=0} p' "$f" | grep -l -i -E
"firestore:rules|vercel\.json" >/dev/null && echo $f; done`): la SOLA 11 — il blocco
`monthNotes/{userId}/months/{month}` di `firestore.rules`, letto da chi può accedere
all'account e chiuso alla scrittura (ADDITIVO), e il QUINTO cron, `/api/cron/month-notes`
alle `0 21 * * *`; nessun indice, nessuna rimozione. Le altre settanta non toccano né
regole né indici né cron: dove nominano `firestore.rules` (01–03, 06, 08, 13, 32, 68, 70)
citano una regola che c'è già (32: una raccolta solo Admin, negata dal catch-all; 03, 68 e
70: `userPreferences/{uid}` accetta già ogni campo del suo proprietario). ORDINE:
l'additivo PRIMA del deploy del codice (11 § 8: «before the deploy of the code»); un
distruttivo in questa serie non c'è — se una spec ne scrive uno, va DOPO il deploy e DA
SOLO. Si prova SPESO in due passi: `git diff <base>..<merge> -- firestore.rules
firestore.indexes.json vercel.json` mostra ciò che la spec scrive (per le altre settanta
quel diff è VUOTO: se non lo è, FERMATI), E io ho visto l'esito del deploy (11 § 8 lo
chiama «rules released») di `npx firebase deploy --only firestore:rules` (sempre `npx
firebase`; il 401 su `serviceusage` di un login scaduto: AGENTS.md § Commands) — sta
scritto nella riga di § 6 o nel messaggio del commit di implementazione, altrimenti me lo
chiedi con AskUserQuestion; se non è pubblicato la sessione lo pubblica SOLO su mio OK
esplicito (il precedente: cd95dffc) e lo scrive. I cron: `node -e
"console.log(require('./vercel.json').crons.length)"` → 4 il 2026-12-07, 5 dopo 11, e le
voci che io vedo in Vercel › Cron Jobs; un cron nuovo sta scritto in QUATTRO posti
(doc/guide/server.md: `vercel.json` con il suo test, README.md § Deployment, SETUP.md
§ Step 5, DOCKER.md § Cron Jobs — gli ultimi due non li legge nessun cancello). Dove una
spec scrive CAMPI o documenti nuovi senza regole nuove (03 `UserPreferences.primiPassiHidden`;
06 `BudgetConfig.reviewedYear`; 32 e 33 il documento del riepilogo di pagina, solo Admin;
35 il cookie di sessione; 68 `UserPreferences.seasonalLayer`; 70
`UserPreferences.monthlyTheme`), il segnale è il documento letto sull'emulatore nella fase
D del collaudo, e un documento vecchio senza il campo deve leggersi come prima. Se un
criterio non regge, un segnale manca o uno script non è stato
speso, FERMATI e dillo: una spec si ritira intera, mai a metà, e non si ritira una spec
la cui implementazione ha lasciato un «da decidere».

LETTURE OLTRE AL PROMPT STANDARD (WORKFLOW.md, AGENTS.md, CLAUDE.md, COMMENTS.md,
DEVELOPMENT_GUIDELINES.md, la guida del dominio): README § Documentazione · l'indice
della serie per intero · la spec INTERA, compresa l'intestazione con lo stato scritto
dalla sessione che l'ha implementata e le divergenze dichiarate lì · `git log
--format="%h %s" -- <SPEC>` · i precedenti da imitare: `git log --no-merges -i
--grep=ritir --grep=retire --format="%h %ad %s" --date=short` li elenca tutti (quattordici
PERF, nove MOB, otto AI, ventisei NOVE, ventuno DATI); da leggere con `git show --stat
--format="%h %ad %s%n%b" <hash>`: 1561fefc (2026-12-04, DATI-20: l'ULTIMO CON LA SERIE
ANCORA VIVA, e ha corretto codice — 183 voci lette contro il codice, 23 segnalate; un
difetto a runtime corretto su mia decisione con il test visto rosso e la Playwright
intera; la spec cancellata, l'indice allineato — riga di stato, decisioni, SPEC VIVE —,
la sorella viva ripuntata dalle sezioni della spec al codice, questo prompt aggiornato in
loco, il «Latest» di CLAUDE.md sostituito, «the production check to redo after this
deploy» nel messaggio) · 995ab13e (2026-12-04, DATI-21: l'ULTIMO CHE HA CHIUSO UNA SERIE
con il suo indice E l'ultimo che ha corretto codice — la cartella `doc/dati/` cancellata
intera, 312 voci, 39 segnalate, 8 smentite; le regole della serie portate a casa
(collaudo.md, AGENTS.md, le guide), ogni decisione numerata e ogni sigla di test rimasta
in codice, test e guide riscritta in regola + data, tre fix ciascuno con il suo test visto
rosso, Playwright intera; NESSUNA storia della serie scritta) · 1c87e09b (2026-12-01,
DATI-17: l'ultimo di SOLO TESTO con la serie viva — il modello del messaggio di commit, in
tre blocchi: la verifica, i segnali, i cancelli; gli elenchi chiusi lasciati indietro dal
ramo nuovo resi aperti, le sigle dei test tolte dai nomi, le mutazioni del § 6 scritte
nelle intestazioni e tre riviste rosse) · cd95dffc (2026-11-08, il colloquio: il modello
per la REGOLA di 11 — il commit della spec toccava `firestore.rules`, la regola non era
pubblicata, pubblicata dalla sessione su mia decisione e scritto) · 0edcece6 (2026-11-17,
Accumulo: le regole pubblicate da me PRIMA del ritiro e dette in sessione, scritto fra i
prerequisiti del commit) · de8bafc9 (2026-10-17, la chiusura più grande: 753 rimandi
riscritti in 175 file con uno script di sostituzioni esatte e una revisione a campione,
l'artefatto vivo spostato con `git mv`: il modello per il giorno di ESP-71, con 146
decisioni, 47 contratti e diciassette regole da riscrivere, e con `perf/misure/` che
RESTA — è fuori dalla cartella — mentre `comp/` e `costumi/` se ne vanno con la serie,
indice § 6). Ogni riferimento
nel codice a un documento ritirato si riscrive in loco perché il perché resti in piedi
da solo, tenendo le date.

ORDINE DI LAVORO

1) VERIFICA CRITERIO PER CRITERIO, prima di cancellare qualsiasi cosa: per ogni criterio
   di accettazione, esiste nel codice? e la prova è quella che il criterio nomina (il test
   con la sua prova di portanza, la misura del collaudo)? Le decisioni sono state
   rispettate una per una, e le scelte «ribaltabili» sono rimaste com'erano o il
   ribaltamento è scritto? Le divergenze dichiarate sono ancora vere? La documentazione
   della spec è stata fatta (guide, README, CLAUDE.md, i totali rimisurati)? E ogni
   RINVIO («la spec successiva lo eredita», «fuori ambito, dichiarato») ha un erede: il
   codice, una spec viva per esteso, l'indice o CLAUDE.md § Not yet present.
   ⚠️ Nessuna attesa senza tempo massimo: ogni ciclo `until`/`while` che aspetta un log o un servizio ha un limite di tempo e un
   uscita se l'evento non arriva (un server chiuso non scrive più nulla), e a fine lavoro non resta nessuna shell in background.
   La verifica si fa CON UN WORKFLOW, in sola lettura: un agente `cercatore` per
   gruppo di criteri, uno per le decisioni e le scelte, uno per la documentazione e i
   rinvii, uno per i contratti condivisi; a ciascuno la lista e la richiesta di
   percorso:riga per ogni voce, mai una conferma; poi un agente `verificatore` per
   segnalazione. Nello script sono `agentType: 'cercatore'` e `agentType:
   'verificatore'`, senza `model`: il modello e l'effort stanno nella loro definizione
   in ~/.claude/agents/, non qui. Se una delle due non è fra gli agenti della sessione
   (per esempio in una sessione cloud), fermati e dimmelo: non sostituirla a occhio.
   Sotto i dieci agenti, nessuno scrive file. I punti che reggono li rileggi in proprio
   prima di correggere; correzione, travaso e tutto ciò che segue li fai tu.
   ⚠️ Una divergenza si CORREGGE o si SCRIVE, mai si accetta in silenzio: è l'ultima
   occasione, dopo il testo sparisce.
   ⚠️ Un difetto trovato: prima la sua CLASSE con un grep su tutto il repo; ogni fix
   vuole il test che lo fissa, provato portante rimettendo il difetto.
   ⚠️ I COMMENTI CHE CONTANO: una spec che AGGIUNGE un ramo lascia indietro i conti e gli
   elenchi chiusi scritti accanto ai nomi che tocca («le due scritture», «i quattro
   gesti», «solo i certificati»), nei commenti e nelle frasi delle guide; nessun cancello
   li legge. Si cercano lì, nei file del commit della spec, e si riscrivono nella forma
   aperta (COMMENTS.md § Keep Comments Updated; nell'Hub, 2026-10-26, quattro commenti e
   una frase di guida in un ritiro solo).
   ⚠️ I CONTRATTI CONDIVISI: ciò che questa spec doveva creare per le successive esiste
   con QUEL nome e quella firma? Se no, si aggiornano l'indice e OGNI spec viva che lo
   cita (testo e prompt in fondo).

2) MISURA I RIFERIMENTI, non stimarli: sempre con `--exclude-dir=node_modules
   --exclude-dir=.next --exclude-dir=.next-perf --exclude-dir=.next-e2e
   --exclude-dir=.next-e2e-build --exclude-dir=.git --exclude-dir=.mobile-census
   --exclude-dir=.emulator-data --exclude-dir=test-results --exclude-dir=playwright-report`,
   e ogni conteggio va nel riassunto finale, mai qui — (a) l'ETICHETTA: `grep -rn -E
   "ESP-<NN>" .`, per file `grep -rc -E "ESP-[0-9]{2}" . | grep -v ":0$"`: fuori da
   `doc/esperienza/` il 2026-12-07 il SOLO CLAUDE.md (una riga, il «Latest»: «ESP-22»,
   «ESP-01»); dentro, l'indice (107 righe con un'etichetta: `grep -c -E "ESP-[0-9]{2}"
   doc/esperienza/README.md`), le spec (da 2 a 41 ciascuna), questo prompt. L'indice § 8
   regola 2 vieta l'etichetta nel codice («no «ESP-07», no «C22», no «decision 26» in a
   comment, a test name or a commit body's code reference»): `grep -rn -E "ESP-[0-9]{2}"
   scripts lib __tests__ e2e components app types contexts perf | wc -l` → 0 il
   2026-12-07, e UNA occorrenza è un difetto della sessione di implementazione, da
   riscrivere ora in regola + data. L'UNICA eccezione è la mappa temporanea
   `CONTRACT_PENDING` di C24 (`__tests__/closedVerdictRegistry.test.ts`), che nomina la
   spec che svuota ogni voce: nasce con 16 e la cancella 20; (b) il PERCORSO: `grep -rn
   "doc/esperienza/<SPEC senza cartella>" .` e `grep -rln "doc/esperienza" . | grep -v
   "^./doc/esperienza/"` (il 2026-12-07: CLAUDE.md e i due file della fotografia,
   `perf/misure/2026-12-05-a17ae44d/misura.mjs` e il suo `README.md`, che mandano
   all'indice; ogni copia di C27 in una nuova `perf/misure/<data>-<commit>/` si porta
   dietro il rimando: `grep -rln "doc/esperienza" perf/misure`); (c) il TITOLO A PAROLE,
   in inglese e in italiano, con le parole del titolo di QUELLA spec e del suo slug (per
   01 «Primi passi», «first steps»; per 05 «budget review», «Revisione budget»; per 11
   «month note», «nota dell'AI», «Scritta dall'AI»; per 22 «green base»; per 35 «session
   cookie», «cookie di sessione»; per 44 «Egeo»; per 68 «seasonal layer», «strato di
   stagione», «Natale»): `grep -rn -i -E "<parole>" .`, letto riga per riga, perché un
   nome di funzione (`resolvePrimiPassi`, `buildBudgetReview`, `detectMonthShocks`) è
   codice e non un rimando; (d) gli ORFANI NUMERICI, cioè una decisione, una scelta, una
   regola, un contratto, una sezione o un criterio citati col numero o con la sigla senza
   il documento che li numera: `grep -rn -E "decision[s]? [0-9]+|decisione [0-9]+|README
   § ?[0-9]|ESP-[0-9]{2} § [0-9]+|criterion [0-9]+" scripts lib __tests__ e2e components
   app types contexts` (il 2026-12-07 due righe, entrambe di prima della serie —
   `lib/services/assetService.ts:950` e `components/assets/AssetDialog.tsx:2043` — da non
   toccare) e lo stesso su CLAUDE.md, AGENTS.md, WORKFLOW.md, DESIGN.md, README.md e
   doc/guide/ (una riga, `doc/guide/patrimonio-strumenti.md:47`, «owner's decision
   2026-09-27»: una data, non un numero, da non toccare); le scelte di § 4 con `grep -rn
   -E "adopted choice|choice \(?[a-z]\)|adopted \([a-z]\)|Adopted, reversible" scripts lib
   __tests__ e2e components app types contexts doc/guide` (zero il 2026-12-07); le sigle
   dei contratti C1–C47 NON si cercano su tutto il repo (`grep -rn -E
   "\bC([1-9]|[1-3][0-9]|4[0-7])\b" scripts lib __tests__ e2e components app types
   contexts | wc -l` → 42 il 2026-12-07, tutte di prima: i tracciati SVG di
   `lib/constants/themeCostume.ts` e i nomi dei casi di `fireService.test.ts`,
   `ringChart.dom.test.tsx`, `analisiSummary.test.ts` e altri cinque file) ma nei soli
   file del commit della spec (`git show --stat --format= <commit>`), e lì si cercano
   anche le sigle dei test del suo § 6 (U1, P1, X1…) rimaste in un nome o in un commento.
   Contano solo le righe nate con la serie, riconoscibili dai file del commit della spec:
   un rimando a § 3, § 4, § 7, § 8 o § 11 dell'indice resta valido finché vive l'indice e
   si riscrive in regola + data il giorno dell'ultima; uno verso un § della spec che si
   ritira si riscrive ORA — e non dovrebbe esistere: la regola 16 vieta a una spec di
   puntare dentro un'altra (`grep -rn -E "ESP-[0-9]{2} § ?[0-9]" doc/esperienza | wc -l`
   → 0 il 2026-12-07). I `file:riga` delle spec vive NON si rimappano: sono datati
   @ a17ae44d e l'àncora è il nome della funzione (regola 3). Le ETICHETTE DELLA SERIE
   che restano vive finché vive l'indice, da rileggere con `grep -rn -E
   "ESP-[0-9]{2}|doc/esperienza" CLAUDE.md AGENTS.md WORKFLOW.md README.md DESIGN.md
   doc/guide perf "Draft Release Temp.md"`: «ESP-NN» nelle intestazioni delle spec e in
   § 3–§ 11 dell'indice; «the series `doc/esperienza/`» con «ESP-NN» nel «Next» del
   «Latest» di CLAUDE.md; il rimando all'indice nei file di `perf/misure/`; «decision N»,
   le scelte di § 4, C1–C47 e «rule N» DENTRO `doc/esperienza/` (l'ultimo numero di
   decisione: `awk '/^## 3\./,/^## 4\./' doc/esperienza/README.md | grep -o -E "^[0-9]+\.
   " | sort -n | tail -1` → 146 il 2026-12-07, con la decisione presa scrivendo questo
   prompt; 145 dopo la lettura del 2026-12-06; una decisione presa in un ritiro prende il
   SUCCESSIVO, mai un numero usato); un rimando per percorso a una spec ANCORA VIVA resta
   fino al ritiro di QUELLA spec. Mai l'etichetta in `Draft Release Temp.md` né in un
   `raisedBy` dei due budget (`grep -c -i -E "esp-[0-9]|doc/esperienza" perf/*.json` → 0
   nei cinque file: senza `-i` il grep non vede il nome del branch, minuscolo). Tre
   categorie, tre trattamenti: CODICE,
   TEST e COMMENTI → riscritti in loco, veri e autosufficienti senza il documento, con
   le date; SPEC ANCORA VIVE → ripuntate al codice (percorso e nome verificati adesso),
   alla guida o alla regola dove la decisione ora vive; SPEC che la citano come
   appuntamento («dopo la NN») → lasciate.

3) TRAVASA ciò che è ancora operativo, prima di cancellare: il perché di una scelta,
   una decisione precedente RIBALTATA con la data, un limite dichiarato, una trappola
   misurata al collaudo. Un pezzo in UN posto solo: una regola che vale su tutto il repo
   → AGENTS.md, come RULE + DATE + WHERE IT IS PINNED (§ 0), nella sezione che già la
   ospita (`grep -n -E "^### " AGENTS.md`: § Firestore Writes, § Firestore Queries and
   the Rules, § Caching, § Dynamic Imports and Module Hygiene, § Shared Constants and
   Fixed Hooks, § React Compiler and the hooks rules, § Commands, § Audit habits); uno
   stub di § 3 si riscrive a lunghezza uguale o minore, la frase nuova va nella guida
   (§ 0: «a stub that grows past 3–4 points is a guide leaking back»); una regola di UNA
   pagina → la sua guida `doc/guide/<tema>.md`, e le guide di una spec sono quelle che il
   suo § 9 «Documentation» nomina: `awk '/^## 9\. /{p=1;next} /^## 10\. /{p=0} p' <SPEC>
   | grep -o -E "doc/guide/[a-z0-9-]+\.md" | sort -u` — le più scritte dalla serie, il
   2026-12-07: `velocita.md` (44 spec), `e2e-playwright.md` (27), `temi.md` (20),
   `panoramica.md` (19), `temi-costumi.md` e `temi-icone.md` (12 ciascuna), `storico.md`,
   `shell.md` e `prima-schermata-misure.md` (7 ciascuna), `stati.md`, `server.md`,
   `cashflow-budget.md` e `cache-persistita.md` (6 ciascuna); SETTE guide NASCONO nella
   serie e il 2026-12-07 non esistono: `primi-passi.md`, `revisione-budget.md`,
   `nota-ai.md`, `temi-costumi.md` e `temi-icone.md` (dalla sessione che divide `temi.md`
   dopo 43, decisione 114), `temi-stagioni.md` (con 68), `screenshot.md` (con 71) — e,
   per ciò che sembra un bug e non lo è, i suoi § Per-page blind spots (`grep -ln
   "Per-page blind spots" doc/guide/*.md | wc -l` → 49 guide su 59 il 2026-12-07); un
   RINVIO senza erede → una spec successiva per numero o i blind spots della guida
   nominata (regola 11: mai «later»), `velocita.md`, CLAUDE.md § Known Issues se
   attraversa le aree (CLAUDE.md qui NON ha un § «Not yet present» e non lo si crea:
   `grep -c "Not yet present" CLAUDE.md` → 0); le invarianti → il test che le fissa
   (`__tests__/<modulo>.test.ts`; componenti e hook in `.test.tsx` sul progetto `dom`),
   con l'intestazione che dice quale mutazione l'ha visto rosso (regola 9), e la riga
   «Suites to run after a change here» del § Files della guida (`grep -ln "Suites to run
   after a change here" doc/guide/*.md | wc -l` → 30 il 2026-12-07); gli emendamenti a
   DESIGN.md → DESIGN.md stesso, a mano, prima / dopo, come la spec li porta (regola 10;
   lo nominano nel § 9 cinquanta spec): mai rigenerarlo, e `.impeccable/design.json` si
   verifica con uno script prima di riscriverlo; il collaudo — account, fixture, trappole
   — → doc/guide/collaudo.md, doc/guide/e2e-emulatori.md, doc/guide/e2e-playwright.md,
   doc/guide/e2e-suite.md (i flake) e la tabella dei fixture di WORKFLOW.md § 3; le misure
   dei due budget → doc/guide/velocita.md § Registro dei tetti alzati e § «Le sessioni
   della velocità», e doc/guide/prima-schermata-misure.md; una regola di sessione →
   WORKFLOW.md § 3, SOSTITUENDO: la sezione locale è a 11.965 caratteri il 2026-12-07
   contro i 12.000 che 3ba67e0c si è dato (`node -e "const
   s=require('fs').readFileSync('WORKFLOW.md','utf8');console.log(s.length-s.indexOf('##
   3. What this means'))"`), il perché va in doc/guide/collaudo.md; lo stato del progetto
   → CLAUDE.md § Current Status «Latest», che si SOSTITUISCE per intero (la data, il
   ritiro in una frase, «Open», «Next: ESP-NN»; i segnali nel messaggio di commit, mai lì
   — WORKFLOW.md § 2) e, per ciò che attraversa le aree, § Known Issues; ciò che l'utente
   vede → README.md (le funzioni) e `Draft Release Temp.md` (in testa alle quattro sezioni
   esistenti, una voce per superficie riscritta al suo stato finale, mai la parola
   «ritirata», nessuno strumento di sviluppo, nessun dato vero); la storia della serie →
   DA NESSUNA PARTE (`git log -- doc/esperienza/` e le PR: l'indice lo dice in testa); gli
   allegati di `costumi/` e le comp di `comp/` NON si travasano — la casa del costume è il
   suo codice e la sua guida; il perché di UNA riga → il commento a quella riga, in
   inglese, con la data e senza l'etichetta della spec (COMMENTS.md). Sostituire, mai
   accumulare.
   In CLAUDE.md una riga di modulo resta la domanda e il rimando: la data, il tipo nuovo,
   il dettaglio vanno nella guida, mai in coda alla riga (nell'Hub, 2026-10-12 → 2026-10-17,
   così CLAUDE.md è tornato da 20k a 27k caratteri).
   Il prompt, il modello e l'effort in fondo alla spec NON si travasano.

4) CANCELLA la spec (`git rm <SPEC>`): testo, criteri, stato e divergenze restano in
   `git log`, che si cita come archivio. L'indice RESTA finché vive un'altra spec della
   serie.
   ⚠️ SE È L'ULTIMA SPEC DELLA SERIE, si ritira la CARTELLA INTERA — l'indice, il README,
   i file di riferimento, questo stesso prompt — e PRIMA di cancellarla tutto ciò che vi
   vive ancora operativo si travasa nella documentazione del repo con le regole del
   passo 3 e del prompt di fine sessione: le decisioni e le regole della serie che
   valgono ancora → AGENTS.md (regola + data + dove è fissata) o la guida del dominio;
   una regola di sessione nata nella serie → WORKFLOW.md; lo stato → CLAUDE.md; i
   contratti condivisi → le guide delle aree che li usano, per nome. NESSUNA storia
   della serie si scrive, né nel README né altrove: le date, i master e che cosa ha
   corretto ogni ritiro stanno in `git log -- doc/esperienza/`. Quel giorno le etichette della serie citate nel
   codice si riscrivono in loco con uno script di sostituzioni esatte che rispetta i
   fine riga per file, e una revisione a campione prima di fidarsi; `git log -- doc/esperienza/`
   resta l'archivio, e ogni rimando alla cartella nel repo si riscrive verso di lui.

5) AGGIORNA indici e stato — lo stato vive in PIÙ punti che possono divergere e si
   chiude con un grep, non con una riga: la cartella è `doc/esperienza/` (71 spec il
   2026-12-07, `ESP-NN-<slug>.md`, l'indice, questo prompt, `comp/` con 32 file e
   `costumi/` con 36: `ls doc/esperienza/`, `git ls-files doc/esperienza | wc -l` → 141
   con questo prompt); l'indice è `doc/esperienza/README.md` (727 righe il 2026-12-07,
   con la decisione 146; `grep -n "^## " doc/esperienza/README.md`: § 1 i punti 0–7
   del proprietario, § 2 il codice di partenza, § 3 le decisioni 1–146, § 4 le scelte
   adottate, § 5 l'ordine — il numero È l'ordine, con UNA eccezione: 22 corre per prima
   (decisione 82) — e le dipendenze, § 6 la tabella di stato, § 7 i contratti condivisi
   C1–C47, § 8 le diciassette regole, § 9 la riga SPEC VIVE, § 10 ciò che non si fa, § 11
   la fotografia di Velocità e ciò che è stato misurato e scartato). LA RIGA DI STATO è
   l'ultima colonna della tabella di § 6 (`grep -c -E "^\| [0-9]{2} \| \["
   doc/esperienza/README.md` → 71 righe il 2026-12-07, tutte «specified · riletta in modo
   adversariale il 2026-12-06: N rilievi, M decisioni»): i valori sono `specified` →
   `implemented` (in `develop`, in attesa del ritiro) oppure «misurata, scartata» con i
   due numeri (regola 15), e il ritiro TOGLIE la riga — nell'indice non si scrive nessun
   «retired on»: il ritiro sta in `git log -- doc/esperienza/` e nel «Latest» di
   CLAUDE.md. Lo stato vive in OTTO punti, ciascuno da rileggere con `grep -n` e mai per
   numero di riga: (1) l'intestazione della spec, un blockquote in prosa («Series
   `doc/esperienza/` (index: README.md). Depends on … Written on 2026-12-05; every
   `file:line` is cited @ a17ae44d …» — `grep -c "Written on" doc/esperienza/ESP-*.md`,
   una per spec), che lo stato NON lo porta: se la sessione di implementazione vi ha
   scritto qualcosa lo si allinea a § 6, e le divergenze dichiarate si cercano dove quella
   sessione le ha messe — la riga di § 6, il messaggio del suo commit, la spec; (2)
   l'indice: la riga di § 6, che esce; la riga di § 9 `SPEC VIVE: …` (il 2026-12-17, dopo 09, «10–21,
   poi 23–71»), da cui esce il numero; § 7, allineato al codice dove un
   contratto è nato diverso (e con lui ogni spec viva che lo legge); § 11, che prende la
   riga di una mossa scartata (decisione 146); la riga di § 4 e i punti di § 5 RESTANO
   finché vive l'indice (la regola 13 nomina solo § 6); (3) le sorelle: l'intestazione
   «Depends on ESP-NN (…)», i suoi «retired by then», la colonna «Created · read by» di
   § 7 e gli «extended by NN», «Amended by NN» (`grep -c -E "extended by|Amended by|added
   by" doc/esperienza/README.md` → 12 righe) restano come sono, da appuntamento; si
   ripunta al codice e alla guida ciò che in una spec viva — nel testo e nel suo § 11, il
   prompt in fondo (`grep -c "^## 11\. " doc/esperienza/ESP-*.md`, uno per spec) — manda a
   una SEZIONE della spec ritirata; (4) CLAUDE.md § Current Status «Latest» (`grep -n -E
   "ESP-|doc/esperienza" CLAUDE.md` → la riga 17 il 2026-12-07: «Next: the series
   `doc/esperienza/` … ESP-22 first, before ESP-01 (§ 5)»); dopo il ritiro di 09, di 20 e
   di 43 il «Next» NON è una spec: è la sessione che divide una guida (indice § 5;
   `assistente.md`, `prima-schermata-misure.md`, `temi.md`), e le spec dei costumi (44–67)
   si fermano se le due guide nuove non esistono; (5) README.md, che non nomina la serie e
   non la nominerà (`grep -c "doc/esperienza" README.md` → 0: nessuna storia; 71 riscrive
   § Screenshots, non una cronaca); (6) WORKFLOW.md § 3 «Branches» e la frase gemella di
   doc/guide/collaudo.md § Where things are recorded, che il 2026-12-07 NON nominano
   questa serie (`grep -n -E "esperienza|ESP-" WORKFLOW.md doc/guide/collaudo.md` →
   niente): il giorno dell'ultima spec collaudo.md prende la cartella e la data
   nell'elenco «`doc/perf/` on 2026-10-08, `doc/mobile/` on 2026-10-17, `doc/dati/` on
   2026-12-04», e nient'altro; (7) i due file della fotografia in
   `perf/misure/2026-12-05-a17ae44d/` (e ogni copia di C27), che mandano all'indice e
   restano fino all'ultima; (8) questo prompt: l'intestazione («Ritiri fatti»), i
   precedenti e le misure si aggiornano IN LOCO, il corpo resta. AGENTS.md, DESIGN.md e
   doc/guide/ non nominano la serie (`grep -rc -E "ESP-[0-9]|doc/esperienza" AGENTS.md
   DESIGN.md doc/guide | grep -v ":0$"` → niente). Se era l'ultima spec, dillo
   esplicitamente e chiudi la serie come l'ultimo precedente.
   `grep -rn -E "ESP-<NN>|<SLUG>" CLAUDE.md AGENTS.md WORKFLOW.md README.md DESIGN.md
   doc/esperienza/ doc/guide/ scripts lib __tests__ e2e components app types contexts
   perf`, poi `grep -n -E "^\| [0-9]{2} \| \[|SPEC VIVE|^.specified." doc/esperienza/README.md`,
   poi `grep -n -E "ESP-|doc/esperienza" CLAUDE.md README.md WORKFLOW.md` — prima del
   ritiro: la riga di § 6 a `implemented` (o «misurata, scartata»), il numero in `SPEC
   VIVE`, il «Latest» di CLAUDE.md con la spec implementata e «Next» sul suo ritiro; dopo:
   nessuna riga <NN> in § 6, il numero fuori da `SPEC VIVE`, «ESP-<NN>» solo nelle sorelle
   e nell'indice come appuntamento, mai un percorso al file cancellato, il «Latest» di
   CLAUDE.md con la spec ritirata, l'«Open» e la prossima —
   deve dire la stessa cosa ovunque.

CANCELLI: nell'ordine, sull'albero finale — (0) `node ~/.claude/processi-collaudo.mjs` →
zero script di collaudo e servizi vivi (emulatori Firebase, server Next), o i cancelli non
partono (WORKFLOW.md § 2; 0 il 2026-12-07); (1) `node -v` → v24 (`package.json` `engines`
«24.x»; v24.18.0 il 2026-12-07); (2) `npx tsc --noEmit` pulito, rifatto DOPO aver scritto
i test; (3) `TZ=Europe/Rome npx vitest run` E `TZ=UTC npx vitest run` verdi, i due progetti
`node` e `dom` letti entrambi (485 file / 9157 test, 2 saltati, il 2026-12-07 sotto Europe/Rome, 245 s; 469 / 8945 al
ritiro di DATI-20 del 2026-12-04), i totali nel messaggio di commit e mai in
CLAUDE.md; (4) `npm run lint` a zero; (5) `npm run build`, poi `npm run perf:budget` (17
rotte più il condiviso, 18 voci: `node -e
"console.log(Object.keys(require('./perf/budget.json').routes).length)"`) — REGOLA DEL
BUILD DI VERIFICA: lo script legge la build che la sua prima riga nomina, `.next` dopo
`npm run build`, `.next-perf` con `-- --dist=.next-perf` dopo `perf:build` (il 2026-10-05
senza l'opzione lesse una `.next` vecchia di settimane); `perf:serve` si ferma per PID
prima di `perf:build`; un rosso senza codice nuovo sulla rotta si prova misurando il
commit padre (doc/guide/velocita.md); un tetto superato fino a 1 KB gz si alza con
`raisedBy` e la riga in § Registro dei tetti alzati senza chiedere, oltre ci si ferma con
le due misure (doc/guide/velocita.md § Il ratchet e il tetto alzato; indice § 8 regola 8).
Dal 2026-12-09 (ESP-22) `perf:budget` e `mobile:budget` sono VERDI su `develop`: un rosso
è della sessione che lo trova o del giorno, e si prova misurando il commit padre. Da 36 in poi il
budget di peso legge anche una rotta servita (C37): `npm run perf:serve`, poi `npm run
perf:budget -- --dist=.next-perf --serve-url=http://localhost:3200`; (6) se il ritiro
tocca ciò che una pagina composta mostra per prima, `npm run mobile:census --
--email=census@example.com` e `npm run mobile:budget` (63 voci il 2026-12-07, 21
superfici a 390, 768 e 1024: `node -e "const
b=require('./perf/mobile-budget.json').budget;console.log(Object.values(b).reduce((n,v)=>n+Object.keys(v).length,0))"`)
sulla STESSA build `.next-perf` servita da `perf:serve` su :3200 (`localhost`, non
127.0.0.1), mai accanto alla suite Playwright (un server per volta) e solo dal giorno 5
al penultimo del mese (regola 8; il fixture rifiuta dal 1° al 4 e l'ultimo giorno:
doc/guide/prima-schermata.md); `--tighten` solo sulla macchina di riferimento e dopo il
mio sì; (7) E2E: un difetto di SOLO TESTO (una frase, un commento, una guida) si corregge
nel ritiro con `tsc`, lint e Vitest, senza Playwright (doc/guide/collaudo.md § Where
things are recorded); un difetto a RUNTIME si corregge solo su mia decisione — tutti i
trovati in UNA domanda a scelta multipla —, con la suite d'area su `next dev` (`npx
playwright test e2e/<area>`) e `npm run test:e2e` INTERO sulla sua build di produzione
(Java ≥ 21, emulatori accesi, :3100–3103 libere — quattro worker, un server e un progetto
dell'emulatore per worker, nient'altro in esecuzione sulla macchina; 131 file, 621 test
raccolti con i setup il 2026-12-07: `npx playwright test --list | tail -1`; l'intera in
6,8 minuti il 2026-11-27, WORKFLOW.md § 3; la rotta del modello sempre finta: un passo che
spende me lo chiedi prima, regola 5; emulatori e server avviati staccati su Windows,
WORKFLOW.md § 3; una corsa lunga in background si guarda ogni cinque minuti, WORKFLOW.md
§ 2; un test verde solo al suo unico nuovo tentativo è «flaky» e si legge come un rosso;
un rosso fra i flake noti di doc/guide/e2e-suite.md si ripete da solo con
`--repeat-each=3`, un secondo rosso dello stesso test ferma), e si scrive in CLAUDE.md
§ Latest che i segnali vanno rifatti dopo il deploy — qui il ritiro va su `main` come la
spec (regola 14), e il mio controllo in produzione si rifà su quel deploy. LA SUITE INTERA
PARTE PER ULTIMA, quando nessun file del repo resta da cambiare (WORKFLOW.md § 2, obbligo
4: documenti, CLAUDE.md e la cancellazione di `SESSION_NOTES.md` compresi), e se un file
cambia dopo si rifà. Mai `npm audit fix`, mai un aggiornamento di dipendenze nel ritiro
(regola 7); l'audit di inizio sessione si confronta con doc/guide/dipendenze.md (33 avvisi
il 2026-12-07, 14 alti e 19 moderati, invariati dal 2026-12-05). Nel messaggio di commit,
con i segnali, la riga «Model: … · effort …» è la STESSA coppia del commit di
implementazione (WORKFLOW.md regola 10; la colonna «Model · effort» di § 6 finché la riga
c'è).
LIMITI: tetti e comandi, con la misura del 2026-12-07 accanto — CLAUDE.md «well under
20.000 characters», contato in caratteri: `node -e
"console.log(require('fs').readFileSync('CLAUDE.md','utf8').length)"` → 19.176 il
2026-12-07 con questo prompt (19.163 prima; `wc -c` conta i byte, 19.437), 76 righe:
finché la serie corre PUÒ passare i 20.000 (decisione 113, regola 10), ogni sessione lo
conta e lo scrive nel riassunto, e l'ultimo ritiro lo riporta sotto; il «Latest» si
SOSTITUISCE e una riga d'area si riscrive a lunghezza uguale o minore; AGENTS.md ~1000
righe (§ 0): `wc -l AGENTS.md` → 922 — una regola nuova entra come RULE + DATE + WHERE
PINNED, uno stub di § 3 non cresce, una lezione di dominio va nella guida; WORKFLOW.md
(357 righe; la sezione locale a 11.965 caratteri su 12.000) solo lo standard e la sua
traduzione locale; README.md 471 righe; DESIGN.md (1480 righe) scritto a mano, senza
tetto, mai rigenerato; le guide ~500 righe ciascuna, 59 file il 2026-12-07 (`ls
doc/guide/*.md | wc -l`), le più vicine al tetto con `wc -l doc/guide/*.md | sort -n |
tail -11`: `temi.md` 491 (venti spec vi scrivono), `assistente.md` 488 (cinque),
`prima-schermata-misure.md` 478 (sette), `cashflow-dividendi.md` 476, `patrimonio.md` 462
(quattro), `e2e-playwright.md` 452 (ventisette), `consulente.md` 434, `velocita.md` 433
(quarantaquattro), `cashflow.md` 418, `panoramica.md` 381 (diciannove). In questa serie
una guida che le SPEC portano oltre 500 righe la divide una sessione a sé, nominata
nell'indice § 5 (decisioni 114 e 115: `assistente.md` dopo 09, `prima-schermata-misure.md`
dopo 20, `temi.md` dopo 43): al ritiro di 09, 20 e 43 si dice che la sessione seguente è
quella; `velocita.md` e `e2e-playwright.md` non hanno una sessione prevista, e la prima
che passa i 500 si dichiara. Una guida che il TRAVASO del ritiro porta oltre NON si taglia
in chiusura. Il giorno dell'ultima spec si misura PRIMA del travaso quanto porta l'indice
— `awk '/^## 7\./,/^## 8\./' doc/esperienza/README.md | wc -l` → 53 righe di contratti
(47 voci), lo stesso da `## 3.` a `## 5.` → 336 di decisioni e scelte (con la 146),
da `## 8.` a `## 9.` → 54 di regole, da `## 10.` a `## 11.` → 36 di «non si fa», `awk
'/^## 11\./,0' doc/esperienza/README.md | wc -l` → 43 della fotografia e degli scartati —,
lo si somma alle guide di destinazione e lo si dichiara. Se sfori, NON
tagliare in chiusura: dimmelo e proponi lo scorporo
come sessione a parte.

⚠️ NON: riassumere una spec dentro un documento che resta · lasciare un rimando a un
file che non esiste più · cancellare date · ritirare senza i segnali (e senza il DDL
speso) · ritirare l'indice finché una spec vive · cominciare la spec successiva prima di
aver ritirato questa · lasciare un dubbio: ogni domanda si fa SUBITO con AskUserQuestion.

Alla fine: riassumi il diff; le occorrenze riscritte per categoria; che cosa hai
travasato e dove; che cosa ha trovato la verifica; l'esito del grep dello stato; qual è
la prossima spec e se i suoi prerequisiti sono in piedi. Se hai corretto codice,
scrivilo anche in CLAUDE.md § Latest: i segnali passati valgono per il codice di PRIMA,
e sul nuovo sono da rifare dopo il deploy. Poi chiedimi l'OK per il commit: sul branch di sessione,
aperto da quello attivo prima della prima modifica (WORKFLOW.md), un solo commit.
```
