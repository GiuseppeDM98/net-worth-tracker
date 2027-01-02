# ESP — the roadmap after the DATI series: index

> One series, one spec per implementation session (`ESP-NN-<slug>.md`), written on 2026-12-05 and 2026-12-06 on `develop`
> @ a17ae44d. This file is the order, the status, the owner's decisions and the shared contracts. A spec is only a
> development instruction: whatever it does not say is here, and whatever is neither here nor there is asked to the
> owner. The series' history is `git log -- doc/esperienza/`.

## 1. The owner's points (their words, 2026-12-05)

0. «Sono da aggiornare gli screenshot presenti nel readme per caso? magari aggiungendone qualcuno in uno dei temi
   dell'app?»
1. «Onboarding «Primi passi» (PRIMA SESSIONE) — Non un tour a fumetti: un percorso a una domanda per schermata (come
   Compravendita/Consulente) — Tile «Primi passi» sulla Panoramica finché i passi non sono completi — Ogni stato
   vuoto porta il pulsante del passo che lo riempie — Da decidere: cosa è «basilare»».
2. «Sessione «Velocità» (React 19 + Next.js 16 restano). La sessione misura e produce le spec. Ogni mossa porta il
   suo prima/dopo. […] Regole del gioco: misurare prima di toccare; un tetto scende solo con una misura; niente
   upgrade di dipendenze dentro queste spec.»
3. «App installabile (rifinitura) — Già installabile da Safari (Mac) e Chrome (Pixel) — Manca: manifest (nome,
   icone, colore tema, finestra propria) e verifica che sw.js sia registrato».
4. «Rivedere tutti i temi dell'app, alla community sono tanto piaciuti Egeo e Orbita, mi piacerebbe dare più
   carattere anche al resto dei temi e magari aggiungerne un altro sullo stile di Orbita ed Egeo. Pensavo anche alla
   versione natalizia dei temi […] Così come anche la versione "estiva". Diamo anche altro carattere ad Egeo e
   Orbita […] Vorrei che ogni tema fosse veramente diverso ed unico!»
5. «I verdict delle pagine su mobile sono un po' troppo verbosi, è vero che danno tante info ma prendono molto
   spazio, come potremmo ripensarli?»
6. «Sarebbe carino magari una volta all'anno, a fine anno, razionalizzare e rivedere i budget annuali impostati
   nell'app? […] in un'istanza dell'assistente dell'app, dove si parla dei budget e si vede se aggiornarli […] con
   una ragione, con un qualcosa che abbia senso.»
7. «Sarebbe carino ad ogni creazione di snapshot mensile […] se ci sono stati grossi "scossoni" di patrimonio, che
   l'AI proponesse in autonomia una nota da mostrare in Hall of Fame e sul grafico dello Storico.»

The progress bar on GitHub the owner asked about was dropped by decision 4. On the same day the owner sent a
screenshot of the app on a phone (their own figures: it enters no file) with «nella parte in alto c'è tipo l'URL
con una descrizione. Non si può togliere per fare in modo che l'app abbia tipo lo schermo intero»: answered by
ESP-21 (the manifest) and ESP-38 (the entry that offers the install).

## 2. What the code did when the series was written (2026-12-05; the detail in each spec § 1)

- **Point 0**: the eleven PNGs of `doc/screenshots/` hold pixels of August 2026, before the phone compositions, the
  costumes and the redesigns of Analisi and Panoramica; no tracked script produces them.
- **Point 1**: a signup writes `users/{uid}` and a 60/40 `assetAllocationTargets/{uid}` only; the Panoramica reads
  one payload whose `flags` knew `assetCount` and `currentMonthSnapshotExists`; the evening cron writes a 0 €
  snapshot for an account with only `createdEmpty` assets; no empty Playwright account existed.
- **Point 2**: the photograph `perf/misure/2026-12-05-a17ae44d/` (§ 11). On a slow phone link (`4g-lento`) the
  first figure of a first access arrived after 5,3 s on Panoramica and 16,8 s on Analisi; every page, the public
  ones included, loaded the Firestore SDK from the root layout; no page was rendered with a user's figures and the
  server did not know who was signed in before the browser's SDK said so; the persisted cache expired after 24
  hours; `perf:budget` and `mobile:budget` were red on `develop` (five weight ceilings, two first-screen surfaces).
- **Point 3**: the theme colour was already synced to the browser chrome (`ThemeColorSync`); the manifest, the
  192/512 PNG icons and `appleWebApp` were missing; `public/sw.js` is a comment, registered nowhere.
- **Point 4**: eight themes, two of them costumes (Egeo, Orbita) and five palettes; a costume's emblems and its
  piece are compiled into the graph every route loads; the charts, the empty states, the waits and the icons do
  not know a costume; the theme is one stored name, and nothing in the app follows the calendar.
- **Point 5**: the short verdict is one composition at 390, 768 and 1024 (`splitVerdict`, `leadLength`); Budget,
  Centri and Dividendi never cut by a tested decision, Obiettivi had no «Il perché», a binding clause kept the
  whole paragraph; measured heights at 390 ran from 80 to 390 px and no budget held them.
- **Point 6**: every budget lives in one document `budgets/{ownerUid}`, written whole by the Budget tab with no
  React Query; `budgetHistory` exists since 2026-08-23 and only its ceiling was read; the Assistente had no budget
  card.
- **Point 7**: two stores of notes, both the user's (`hall-of-fame/{uid}.notes[]`, `MonthlySnapshot.note`), no
  origin field; the Driver already splits a closed month's change server-side; no threshold of a «jolt» existed.

## 3. The owner's decisions (2026-12-05 and 2026-12-06, numbered; cited as «decision N»)

**The series**
1. The series is `doc/esperienza/`, `ESP-NN`, in the form of `doc/dati/`.
2. `websocket-driver` `<0.8.3` (two high) is registered in `doc/guide/dipendenze.md`; its cure is a later session's,
   with a waiver. No upgrade here. (Cured on 2026-12-07, 0.8.3: the audit reads 32 again.)
3. The series reaches `main` spec by spec (a PR `develop` → `main` after each spec's merge, opened and merged by the session on the owner's yes that names `main` since 2026-12-22).
4. No progress bar on GitHub: no milestone, no issue, no badge, no «Closes #N»; the progress is § 6 of this file.
59. Order: Primi passi → the budget review → the AI's note → the short verdicts → the installable app → Velocità →
    the themes → the screenshots. Amended by 82: ESP-22 (the green base) runs before everything.
113. (2026-12-06) CLAUDE.md may pass 20.000 characters while the series runs; the last spec brings it back
    under. Its length is counted in characters with `node`, never in bytes, and every session writes it in its
    summary. It amends rule 10 of § 8 for the length of the series.
115. (2026-12-06) A guide that the series takes past 500 lines is split by a session of its own, named in § 5:
    `doc/guide/assistente.md` after ESP-09, `doc/guide/prima-schermata-misure.md` after ESP-20 (and `temi.md`
    after ESP-43: decision 114).
146. (2026-12-07, amended on 2026-12-17) A spec measured and discarded WHOLE (rule 15 of § 8) is closed by the session
    that measured it: no code of its own in the tree, the measure's folder committed, its two numbers a row of § 11's
    table; then the spec is deleted and its row leaves § 6. Nothing to check in production.
149. (2026-12-17) The session that implements a spec verifies it whole, phase F included, shows the owner one page with
    the before and the after, and deletes the spec in the same commit: no session retires it later (rules 13, 14
    and 17 of § 8).

**Point 1 — Primi passi** (ESP-01…04)
5. The path is made of DOORS on the existing dialogs: one question per screen, a button that opens the owning
   page's dialog. No draft, no executor.
6. Three basic steps, in order: the first instrument · the first Cashflow row (categories included) · the first
   snapshot. The target allocation is not a step.
7. An empty account gets an honest verdict («Non hai ancora registrato nessuno strumento.»); below `desktop:`, while
   ALL the steps are to do, «Primi passi» takes the place of the strip, of «Il resto della pagina» and of the closed
   rows; on the desktop the grid stays.
8. Empty states: Tracciamento's empty feed opens its dialog; Rendimenti and Hall of Fame link to Storico; «Nessun
   asset da allocare.» links to Patrimonio; Analisi gets no link.
9. Closed by hand with ONE tap («Nascondi»), saved in the VIEWER's `userPreferences` (every device).
10. The tile ends by itself at three monthly snapshots, even with a step undone.
11. «Il primo strumento» is done with a position of quantity > 0; with every instrument at zero the row reads
    «Creato, non ancora comprato».
12. «Il primo snapshot» is done when a snapshot exists AND the instrument step is done.
13. The Cashflow tile of an account with no rows: «Nessun movimento registrato.»; with the datum unknown, today's
    behaviour.
14. The starting 60/40 is said ONLY in the path's last card, with «Apri Allocazione».
15. `ExpenseDialog` selects the category just created with «Aggiungi categoria» (when the type matches).
16. The closed row on a phone: «Prossimo: il primo strumento / la prima voce / il primo snapshot».
117. (2026-12-06, amends 11) What counts as «il primo strumento»: a `loan` never does; a cash account whose
    quantity is not zero — in the red too — counts as done.
118. (2026-12-06) «Nascondi» belongs to the PERSON: it holds on every account that person sees (a blind spot of
    `doc/guide/primi-passi.md`).
119. (2026-12-06) In the state «Creato, non ancora comprato» the closed row reads «Prossimo: il primo acquisto»
    (a fourth wording beside the three of 16).
120. (2026-12-06) The first-run composition below `desktop:` holds while NO step is «Fatto» (decision 7 to the
    letter), not only on an untouched account.

**Point 5 — the verdicts on a phone** (ESP-15…20)
17. The first sentence stays ONLY if it carries a figure the strip does not have and fits 160 characters; otherwise
    the title alone. Reverses the «never cut» of Budget, Centri, Dividendi.
18. Pages without a strip (Centri, Dividendi, Obiettivi, Previdenza with two contributors or more): ONE sentence
    with a figure, cut on a full stop; the rest behind «Il perché»; Obiettivi gets its «Il perché».
19. A binding clause becomes a short line under the strip written by code (≤ 90 characters, ≤ 2 figures); the
    clause waits behind «Il perché». Amends The Binding-Clause Rule.
20. The verdict's headline stays 24px on a phone.
21. The strip is packed in thirds and quarters (figures at 18px, 16px on narrow phones; built on 2026-12-23 as halves,
    thirds and quarters, 16px in a cell under 100px).
22. Typography: the scope line at 13px, the margin under the strip removed, the sentence's leading stays 1,6.
23. «Il perché» is remembered for the visit only.
24. At 1440 Centri and Dividendi may change their punctuation only («; » / «, e » → «. » and a capital).
25. The census: a verdict session tightens freely and widens by itself ONLY `figuresAboveFold` and
    `figuresOutsideVerdict` (`raisedBy` and a register row); any other worsening stops the session.
61. Previdenza with two contributors or more: the sentence of the fund IN THE RED comes first, at 1440 too; it is the
    one under the title. (2026-12-24) With none in the red, a fund whose return is measured
    before one whose return is not; the button says «l'altro fondo» («gli altri fondi» with more than
    one behind it), never a name.
131. (2026-12-06) 360px is the narrowest width the app declares (DESIGN.md and the guide).
132. (2026-12-06) Panoramica with neither a monthly nor a yearly change keeps its first sentence («Il patrimonio
    vale …»); in every other month the title alone.
169. (2026-12-28) Patrimonio's strip keeps its room, empty and not pressable, while the tiles are on their way: «Il perché» does not move under a finger.
170. (2026-12-28) Patrimonio's tiles would wait for the trades too, unless they landed more than 300 ms later than before: measured 372, taken out.
171. (2026-12-28) A weight in a list by asset is a share of what is owned, debts left out, in Strumenti, the PDF, Storico and «Asset principali» (there the house at its equity); by class and by Intestatario it stays on the net total.
172. (2026-12-29) The PDF's Cashflow counts the movements up to the day of the report, in its three windows, and says how many are in the calendar.
173. (2026-12-29) «Sui conti» in Liquidità stays net of a personal loan; Rendimenti counts the spending in the calendar up to the end of the last snapshot's month, unlike the PDF's Cashflow.
174. (2027-01-01) Analisi's Sankey and all that belongs to it follow the active theme, in every theme, Default included: the
     theme's slots, the charts' tooltip, the theme's text on the labels, in the tile's face. Nivo stays. It reverses, for the Sankey
     alone, «the Sankey stays out» of ESP-40 and «Default does not change by a pixel». «Budget» takes slot 7 — `--positive` read
     as a second «Risparmi», the text's colour as «Da classificare» — (so the sources of income skip that slot: the session's consequence, not asked), and on a dark ground the flows are drawn visible. No
     new `--costume-*` property.
175. (2027-01-01) Patrimonio › Andamento reads the daily archive on «Storico» and on a past year too, in the line, the switch
     «Giornaliero | Mensile» and the squares: one line, a point a month until the row's days begin and a point a day from
     there. It reverses «a past year and «Storico» are monthly», for Andamento alone; the current year keeps its window. Where the
     archive begins is asked to the archive, never a date in the code. Not asked, the session's: the 20 days are not
     required on that line (the months before the days stay), a whole sale is marked on the last day held, and a year, whose twelve columns are always there,
     shows the squares of a month without a snapshot under its empty cell («Storico» has no such column).
176. (2027-01-02) The toasts wear the costume too: surface, corner, heading face and icons, the three severities
     still told apart. It reverses, for the toasts alone, «never the toasts» of the Costume Rule (2026-11-12); the
     emails, the PDF, the landing and the access pages stay out. ESP-44 builds the mechanism and dresses Egeo; each
     later costume dresses its own.
157. (2026-12-23) Decision 17, two equal figures: a cell of the strip stands for ONE figure of the first sentence. With
    two classes off target by the same points Allocazione keeps its sentence, which names the second.
158. (2026-12-23, narrows 18) Dividendi and Centri di Costo: a paragraph of at most 160 characters in all stays whole on a phone
    (measured: «Il perché» takes 44px to hide a line or two). It holds for Obiettivi and Previdenza too, «a meno che la spec non
    dica cose diverse»: Previdenza with one contributor keeps the title alone beside its strip.
159. (2026-12-23) Budget, Dividendi and Centri di Costo are cut below 768 only; on a tablet the sentence is whole, as before
    (measured: cut, most were 21–44px taller, doc/guide/prima-schermata-misure.md § L'altezza del verdetto). Obiettivi and Previdenza
    too, as 158; the other pages keep cutting there.
160. (2026-12-23, an exception to 25) Budget at 390 with a long sentence: `verdictHeight` 155 → 162.
161. (2026-12-23, an exception to 24) Centri di Costo, one centre over and another at risk: «Orto supererà il suo tetto …», at 1440 too,
    and the label «gli altri centri e un tetto a rischio» («un tetto a rischio» when the one over is the most expensive too).
162. (2026-12-24, narrows 17 and 24) Storico with a history shorter than a year: a paragraph of at most 160 characters stays
     whole below 1440, without «Il perché» (cut, it was 22px taller at 390 and 21 at 768); with the last year it is always cut.
163. (2026-12-24) Storico's button names what it holds, not «le tappe»: «il mese migliore», «l'ultimo raddoppio», «l'ultimo anno»,
     each only when present.
164. (2026-12-24, an exception to 17 and 24) A sentence that is one line (two at most on a phone) stays whole beside a strip, even when it repeats a
     cell's figure (`staysWhole`): Andamento with no price, Analisi with no spending, Divisione with nothing to split.
165. (2026-12-24) Monte Carlo starts from the FIRE capital of the other tabs: the home follows `includePrimaryResidenceInFIRE`,
     its mortgage with it. Until then it was the whole net worth.
166. (2026-12-24) The mix of returns follows the same assets, in Monte Carlo and in the Calcolatore's Ventaglio and
     Distribuzione (`resolveFireMarketMix`); a locked pension fund weighed in it until 167.
167. (2026-12-24) A locked pension fund is out of the mix of returns, as it is out of the capital; the mix is one for the whole run.
168. (2026-12-24) The withdrawal tax reads the instruments' own gain share, the same with a debt as without: with a loan the FIRE
     and the Coast number rise (`resolveWithdrawalTax`).
133. (2026-12-06) Obiettivi, a first group longer than 160 characters: in view the count and the FIRST goal of the
    group, the rest behind «Il perché».

**Point 6 — the yearly budget review** (ESP-05…09)
26. The review lives in a CONVERSATION OF THE ASSISTENTE (mode «Revisione budget», a card per budget: Conferma /
    Modifica / Ignora; the numbers by code, Sonnet 5.6 writes the words behind a filter). Without the AI and in the
    demo there is no review.
27. The monthly amount: the lowest multiple of 10 € respected in ≥ 75% of the months, the median quoted as «mese
    tipico»; a proposal only if it moves ≥ 20 € and ≥ 15%; none with fewer than six recorded months.
28. The invite: a tile at the bottom of Cashflow › Budget with «Non ora», a proposal in the Assistente's empty chat,
    from 4 January to the end of February, and ONE line of code in the yearly email.
29. One tap on «Inizia la revisione» sends «Rivediamo i budget del {anno}.» and opens the conversation. No cron,
    no thread created by the server.
30. A cut never goes under the previous year's spending; under 20 € of change the budget is «In linea».
31. A budget with no spending in the year: one line of code, no card; the review deletes nothing.
32. The review also proposes NEW budgets: expense categories with no budget at all, at most three, the first by
    yearly spending, above 100 € a year.
33. A new budget is MONTHLY with spending in ≥ 9 months of 12, YEARLY when scattered (the year's total rounded up to
    50 €).
34. «Tetto del mese» moves only as a CONSEQUENCE of the confirmed raises; no card of its own.
35. The clause «il budget di oggi» when `budgetHistory` shows the amount changed in the year.
36. A seasonal sentence, without changing the period.
121. (2026-12-06) A budget «per tipo» does not stop the proposal of a new budget for one of its categories.
122. (2026-12-06) A `debt` category gets no proposal of a new budget.
123. (2026-12-06) Above «Tetto del mese» the review refuses only a monthly raise and a new monthly budget; a cut
    and a yearly budget pass.
124. (2026-12-06) The invite's tile sits after the grid and BEFORE the Impostazioni block: the «bottom» of 28 is
    the bottom of the tiles.

**Point 7 — the AI's note on a month's jolt** (ESP-10…14)
37. The AI WRITES, the owner removes: the note appears written, marked «Scritta dall'AI», in a drawer apart from the
    owner's notes; editable or removable with one tap. A written exception to «the AI proposes, the user confirms».
38. The mark is a hollow ring in the AI colour (amber stays the owner's).
49. A text the checks discard leaves the code's line alone, with no AI label.
50. Demo and AI off: nothing at all (no job, no note, no ring).
51. Extraordinary spending: the month's `fixed` + `variable` against the MEDIAN of the last 12 months; it fires at
    an excess ≥ max(5.000 €, 1% of the previous net worth) AND at least double the typical month; ≥ 3 months of
    history.
52. Market: ±7% of the invested part (market-priced instruments only; the base in decision 152), floor max(1.000 €, 1%); only when the
    market is MEASURED.
53. A house: a rule of its own, in words with no gender (decision 150); never in the month of a purchase, with a dated
    effect pending, or on a cancelled loan.
54. Extraordinary income: symmetric to spending; a sale's transfers do not count.
55. Unexplained: a note when the unexplained part is ≥ 5% of the previous net worth; it says what does not add up
    and where to look, never a why.
150. (2026-12-19) A property's sentence takes no gender: «vendita di X a P, D sopra (sotto) il valore registrato»,
    «il nuovo valore di X è D sopra (sotto) quello registrato» — its name is the user's word, «Casa» or «Garage».
151. (2026-12-19) A loan's debt corrected by hand is not a revaluation: a property not sold counts for its gross value
    alone, the correction stays in the unexplained part.
152. (2026-12-20) The market's base is last month's value plus the month's new money for the days it was invested,
    and never less than that money itself.
153. (2026-12-20) A house typed to zero months after a deposit, with no transfer in the month, is not told as sold: its
    price is recorded nowhere, and it stays in the unexplained part.
154. (2026-12-20) A house bought in the month is said by code in the note, first in the line «Nello stesso mese: acquisto
    di X; …», and given to the model as a fact (ESP-11).
56. The market sentence has a fixed form laid by code, «È il mese in cui …» (coincidence, never cause); dropped
    when no reliable source confirms.
57. A discreet line «Fonte: <dominio>» under it; a written exception to the Assistente's rule.
58. Web search: up to two searches on an allowlist of news sites; about 0,10 $ per market note (measured: 0,06 $).
155. (2026-12-20, narrows 58) `reuters.com` and `apnews.com` refuse the crawler and fail the whole search: off the list,
    `euronews.com` on it.
156. (2026-12-20, narrows 57) The source is the address the model writes under its sentence, kept only when the search
    returned that very address and its site is on the list: the API's citations never came.
60. A manual command for a month already closed (one month at a time): a probe that SPENDS, with the owner's yes
    each time.
125. (2026-12-06, narrows 60) The manual command is local only: `npm run month-note` takes no `--url`, and the
    POST of `/api/cron/month-notes` answers 404 outside a development server. Online only the cron's GET stays:
    no new surface open to everyone.
126. (2026-12-06) The labels of a note that changed hands are neutral: «Scritta dall'AI, testo cambiato» («rivista» until 2026-12-21, the owner's change) · «Rilevato
    dall'app, con una nota».
127. (2026-12-06) The hollow ring of 38 marks Hall of Fame's rows too: in the AI colour while the text is the
    model's, untouched; grey once it was rewritten, and on a note the app detected.
128. (2026-12-06) The «drawer apart» of 37 is the block «Mesi movimentati» inside the Note tile.
129. (2026-12-06) Without rankings Hall of Fame shows no note of the app (a blind spot of
    `doc/guide/hall-of-fame.md`).
130. (2026-12-06) The Note tile's reading COUNTS the app's notes too, on Hall of Fame and on Storico; the block
    stays apart (128).

**Point 2 — Velocità** (ESP-22…37)
62. The measured account is the fixture plus an invented volume; never the mirror.
63. A measure starts as soon as it is ready; the owner is told before, and no workflow runs meanwhile.
64. Identity: «A, poi B additivo». First the moves that do not touch it (the SDK stays, Auth resolves in the
    browser); then a session cookie ADDED beside the Bearer token, which stays the identity of every API route.
65. A page summary kept by the server for Storico and Analisi only; FIRE, Rendimenti, Cashflow and Previdenza were
    measured and not chosen (§ 11).
66. The persisted cache lives 7 days instead of 24 hours.
67. The first-screen charts of Storico and FIRE load on demand (extends the rule of AGENTS.md on closed sections).
68. Compravendita's weight ceiling goes 602 → 605 KB gz (its own code, above the 1 KB the rule allows unasked).
69. Andamento's first-screen entries widen to what the census reads.
70. Figures in the HTML: Panoramica only.
71. The A/B of the shell's prefetch was taken in the planning session (`ab-prefetch/` in the photograph).
72. `cashflow-budget` @ 390 `screens` widens 1.83 → 1.86, the highest value read on unchanged code (overturns the
    second half of 69).
148. (2026-12-07, with a second session outside the series, run before ESP-22: the allocation as exposure and the
    demo) Three ceilings of routes ALREADY red on `develop` go up by that session's own growth, and the routes
    stay red: Impostazioni 732 → 736 (743.2 → 746.5, the owner's OK), Patrimonio 765 → 767 (765.5 → 767.1, the
    owner's OK), Piano 686 → 687 (687.0 → 687.6, within 1 KB). Compravendita reads 604.8 (decision 68's 605
    still holds) and `/login` 479.3. ESP-22 cures the import and closes on Impostazioni ≤ 736 with the ceiling
    untouched; its «first integer that passes» is 688 for Piano and 768 for Patrimonio; ESP-27 starts from 746.5.
    The measures are cold builds of both sides (`doc/guide/velocita.md` § Registro, the row of 2026-12-07).
147. (2026-12-07, with a session outside the series, run before ESP-22) Impostazioni's weight ceiling goes 730 →
    732: the risk-free reference of Rendimenti («Risk-free di riferimento», Allocazione) is 1.3 KB gz of the
    route's own code, the method note that scrolls inside itself 0.1 in the shared chunk (741.9 → 743.3). ESP-22 still cures the import and closes on ≤ 732 with the ceiling untouched;
    ESP-27 starts from 743.3. No other spec changes: the spending review's closing line and the ECB series ride
    the snapshot cron (no cron of its own).
145. (2026-12-06) A click on «Panoramica» inside the app stays immediate, as today: the page from the browser's
    copy, the server's answer bringing the figures up to date in silence. Only a document load waits for the HTML.

**Point 3 — the installable app** (ESP-21, ESP-38)
39. `name` «Net Worth Tracker». (It asked the same for `short_name`: overturned by 73.)
40. `theme_color` and `background_color`: the light `#ffffff`. (2026-12-25, owner: `theme_color` removed: the installed app's
    Android navigation bar was white in dark mode, and it is the reported cause.)
41. `public/sw.js` stays an unregistered stub; no offline cache.
42. `start_url` `/dashboard`, `scope` `/`.
43. Google sign-in works in the installed app already: the spec does not touch authentication.
73. The name under the icon (`short_name`, the iPhone's title): «Net Worth».
74. `display` `standalone`: no browser bar, the phone's status bar stays.
75. The invitation to install is an entry in Impostazioni › Aspetto, with the steps for an iPhone; no banner, no
    prompt that appears by itself.
134. (2026-12-06) Between ESP-21 and ESP-38 Chrome's own install bar may appear: a temporary exception to 75, a
    blind spot of `doc/guide/shell.md`, removed on 2026-12-31 with the tile «App».

**Point 4 — the themes** (ESP-39 onwards)
76. FOUR new costumes: «Libro mastro» (the Renaissance merchant's ledger: ivory paper, sepia ink, lacquer red,
    ruled lines, drop capitals), «Erbario» (the greenhouse and the botanical plate; it takes up the app's icon),
    «Alta quota» (the topographic map and the mountain hut: contour lines, fir green, snow, trail-marker orange),
    «Déco» (the stock exchange of the Twenties: black, brass, ivory, sunbursts).
77. Christmas and summer are a LAYER over every theme: colours and charts do not change.
78. A season is switched on by the date, with a switch in Impostazioni › Aspetto to turn it off, per person.
79. The five palette themes (Solar Dusk, Elegant Luxury, Midnight Bloom, Cyberpunk, Retro Arcade) become whole
    costumes: a heading face, a ground and a frame, page emblems, a piece of their own on the Panoramica.
80. Default stays neutral: no costume, the reference of the tests, of the emails, the PDF and the access pages.
81. Egeo and Orbita gain: an emblem per page for Orbita; a piece of its own on the Panoramica for Egeo; the charts
    in the costume (grids, tooltips, strokes); drawn empty states and waits.
82. ESP-22 runs before Primi passi (amends 59).
83. The charts in the costume and the drawn empty states and waits are for ALL eleven costumes. It amends
    DESIGN.md's «An empty state is never an illustration» for a costume theme; Default keeps the rule.
84. Every costume changes ALL the app's icons: «ogni costume ha il suo set intero».
85. The Christmas layer switches itself on from 8 December to 6 January.
86. The summer layer switches itself on from 1 July to 31 August.
87. How the icons are made (it settles 84): every costume redraws ALL the icons with its own hand (stroke weight,
    caps, joins) at once, and its twelve navigation icons are its page emblems; then, costume by costume, a drawn
    set of the interface icons, approved by the owner on a sheet with the lucide glyph beside each drawing. The
    121 category icons stay lucide in the costume's hand. No new dependency; Default keeps today's icons.
88. A costume's empty state and wait carry a small decorative drawing of its world BESIDE the words, which stay
    word for word and keep the meaning; Default does not change. DESIGN.md's rule becomes «never an illustration in
    place of the words».
89. The four new costumes are named «Mastro», «Erbario», «Vetta», «Déco».
90. The five promoted themes take an Italian one-word name each, proposed with the theme's comp and approved there;
    the stored id does not change, so nobody loses the theme they picked.
91. Egeo's comp is approved whole (`comp/01-egeo-panoramica.html`, `comp/01-egeo-tavola.html`): the frieze of the
    year as its piece on the Panoramica, the «inciso» icon set, the charts' dress, the empty state and the wait.
92. A TWELFTH costume, «Vetrata» (the stained glass of a cathedral: dark lead, panes of full colour, rose windows):
    twelve costumes beside Default, one for each month.
93. A switch «Cambia tema ogni mese» in Impostazioni › Aspetto, per person, OFF until the person turns it on: the
    theme then follows the Italian month.
94. The seasons follow the month (amends 85 and 86): the Christmas layer for December only, the summer layer for
    August only. They stay a layer over the theme (77 holds).
95. Orbita's comp is approved whole (`comp/02-orbita-panoramica.html`, `comp/02-orbita-tavola.html`): twelve
    two-tone emblems in place of the one planet, the resource bar kept as its piece, the «da console» icon set.
96. Mastro's comp is approved whole (`comp/03-mastro-panoramica.html`, `comp/03-mastro-tavola.html`): the ruled
    ledger paper, «il conto del mese» (a T-account of the month) as its piece, the «a penna» icon set.
97. Erbario's comp is approved whole (`comp/04-erbario-panoramica.html`, `comp/04-erbario-tavola.html`): the
    herbarium paper, «la serra degli obiettivi» (one potted plant per goal) as its piece, the «botanico» icon set.
98. Vetta's comp is approved whole (`comp/05-vetta-panoramica.html`, `comp/05-vetta-tavola.html`): the contour-line
    ground and the trail-marker tab, «il profilo dell'anno» (the year as an elevation profile) as its piece, the
    «da segnavia» icon set.
99. Déco's comp is approved whole (`comp/06-deco-panoramica.html`, `comp/06-deco-tavola.html`): black lacquer and
    brass with the dark face as the one the comp shows first, the stepped frame, «il nastro del mese» (the month's
    ticker tape, still) as its piece, the double-wire icon set.
100. Vetrata's comp is approved whole (`comp/07-vetrata-panoramica.html`, `comp/07-vetrata-tavola.html`): the light
    face first, dark lead around every tile and a cap of full-colour glass, «il rosone dell'anno» (twelve panes,
    the data of Egeo's frieze) as its piece, emblems with a filled pane, the «a piombo» icon set.
101. Solar Dusk becomes the costume «Tramonto» (stored id `solar-dusk`, today's colours) and its comp is approved
    whole (`comp/08-tramonto-panoramica.html`, `comp/08-tramonto-tavola.html`): the striped sun on the ground, the
    dusk cap on the tiles, «l'arco dell'anno» (the sun at today's date along the year, beside the year-to-date
    gain) as its piece, the all-curves icon set.
102. Elegant Luxury becomes the costume «Velluto» (stored id `elegant-luxury`, today's colours) and its comp is
    approved whole (`comp/09-velluto-panoramica.html`, `comp/09-velluto-tavola.html`): the striped wall, the gold
    festoon and the gilt cap on the tiles, «la platea» (a hundred seats coloured by class) as its piece, the
    «a gioiello» icon set.
103. Midnight Bloom becomes the costume «Notturno» (stored id `midnight-bloom`, today's colours) and its comp is
    approved whole (`comp/10-notturno-panoramica.html`, `comp/10-notturno-tavola.html`): the dark face first, the
    leaf-shaped tiles, eyebrows in lower-case italic, «la luna del mese» (a moon lit by the month's savings rate)
    as its piece, the icon set with a crescent inside the rounds.
104. Cyberpunk becomes the costume «Neon» (stored id `cyberpunk`, today's colours) and its comp is approved whole
    (`comp/11-neon-panoramica.html`, `comp/11-neon-tavola.html`): the dark face first, the brick wall and the lit
    border on every tile, «il tracciato» (the last ninety days as a lit tube, no figure) as its piece, charts drawn
    as tubes, the icon set whose tube breaks once.
105. Retro Arcade becomes the costume «Gettone» (stored id `retro-arcade`, today's colours) and its comp is approved
    whole (`comp/12-gettone-panoramica.html`, `comp/12-gettone-tavola.html`): the light face first, the stepped
    solid shadow and square corners on every tile, «il tabellone» (three boxes: the score, the year's record, the
    run of rising months) as its piece, emblems and interface icons drawn on a pixel grid, no existing game copied.
106. The layer «Natale» is approved whole (`comp/13-natale-default.html`, `-notturno.html`, `-vetrata.html`,
    `-tavola.html`): a string of lights at the top of the page whose bulbs take the theme's chart colours, a drift of
    snow on the top edge of every page tile, a fir in the sidebar's empty stretch; on a phone the lights and the
    snow only; no dialog wears it. The lights breathe (opacity only, still under reduced motion); the snow never falls.
107. The layer «Estate» is approved whole (`comp/14-estate-default.html`, `-notturno.html`, `-vetrata.html`,
    `-tavola.html`): a string of pennants at the top of the page in the theme's chart colours, one small thing left
    on the top edge of every page tile (a shell, a paper boat, a starfish, in turn), a parasol in the sidebar's empty
    stretch; on a phone the pennants and the tiles only; no dialog wears it. The pennants sway (still under reduced
    motion); nothing else moves.
108. The calendar of «Cambia tema ogni mese»: January Vetta · February Velluto · March Erbario · April Vetrata ·
    May Gettone · June Egeo · July Tramonto · August Orbita · September Mastro · October Notturno · November Neon ·
    December Déco. In August and December the seasonal layer lies over Orbita and Déco.
109. Every costume redraws ALL the interface icons (the ~105 names the app imports beyond the category icons), not
    only the twelve signs its comp shows: one drawing spec more per costume, each closing on a sheet of the new
    signs the owner approves, lucide beside each. The 121 category icons stay lucide, wearing the costume's hand.
110. The icon door's cost is accepted: measured on 2026-12-05 at +0,2…+1,1 KB gz of JavaScript on every route with
    a bare wrapper (one module per icon behind a side-effect-free barrel), its engine once in the shared chunks; the
    ceilings of `perf:budget` are raised by hand by what the door's spec measures, each with its row in the register
    of raised ceilings. A costume's drawings are downloaded only by who wears it. Amended by 116.
111. The five promoted themes take the smallest re-pitch of their palette that the costume gates ask (it amends
    90's «the colours do not change»): a sign's lightness first, token by token, each listed with its measure in
    its spec § 4.2; no chart slot moves and no other token.
112. On a phone the seasonal layer's string is two-thirds its size (2026-12-06): the page's content starts 11px
    lower in December and 17px lower in August. Chosen over the comp's full size and over no string at all.
114. (2026-12-06) `doc/guide/temi.md` is split by a session of its own after ESP-43 and before ESP-44 (§ 5):
    `temi.md` keeps the mechanism, `temi-costumi.md` takes the costumes (the even specs 44–66 write there),
    `temi-icone.md` the icon sets (the odd specs 45–67); ESP-68…70 write in a guide born with ESP-68,
    `temi-stagioni.md`. ESP-39…43 still write in `temi.md`.
116. (2026-12-06, amends 110) The icon door takes the lighter shape: the glyph store outside the theme's context
    and outside the wrapper (no `AuthContext`), inside the +0,2…+1,1 KB gz per route that 110 accepted. ESP-43
    measures right after the codemod; above +1,1 it stops and comes back to the owner. The shape with a hook in
    `ColorThemeContext` measured +1,1…+2,0 and is set aside.
135. (2026-12-06) Egeo's frieze: a month to come dims its empty box alone, at 55%; its name stays at full opacity
    (the comp dims the whole metope: a declared difference).
136. (2026-12-06) The Costume Rule widens: a piece may print the year's monthly totals where its approved comp
    prints them, in whole euros; a figure that a tile prints keeps the tile's rounding in the piece.
137. (2026-12-06) Velluto: the seats and the Composizione's ring are coloured by CLASS, the app's map; the comp
    colours them by position in the list — a declared difference.
138. (2026-12-06) Erbario: a piece that depends on the goals holds NO room while the page waits — nothing moves
    for who has no goal, and the greenhouse enters once, when the goals arrive.
139. (2026-12-06) Vetrata: the buttons and the sidebar's rows take the comp's arched top. It is a scope property
    of every costume, `--costume-control-button-radius` (the others keep the default), written by ESP-39: C39
    counts one more. (Corrected on 2026-12-31: Mastro, Notturno and Neon shape theirs too, by their specs.)
140. (2026-12-06) Vetrata's rose window: «da chiudere» only on the months to come, and a fifth entry, «senza
    variazione», for a month that closed level or has no change to read; the key differs from the comp's.
141. (2026-12-06) Notturno: `--chart-3` moves to a hue of 56,3° on both faces, 30° from the red — an exception
    to 111's «no chart slot moves»; the comp keeps today's slot, a declared difference.
142. (2026-12-06) Tramonto: the sidebar's active row (`--sidebar-accent`) follows the comp in hue and chroma too,
    not in lightness alone — an exception to 111, for 101.
143. (2026-12-06) Tramonto: the dark `--primary-foreground` is the comp's ink — an exception to 111 (the white
    reads 2,80:1 on the dark primary).
144. (2026-12-06) Velluto: the dark `--sidebar-accent` changes in lightness ONLY, to the measure K8 asks; the row
    of `--sidebar-accent-foreground` leaves the spec's table.

**Point 0 — the screenshots** (the last spec of the series)
44. All eleven images are redone, the captions rewritten.
45. New pages: Previdenza, Patrimonio, Accumulo; Assistente and Consulente with fixed fake texts (no model call).
46. The main set in the default theme, plus a showcase with one Panoramica per costume.
47. Desktop at 1440, and the first screen at 390 for the composed pages.
48. Light/dark PAIRS for every image (`<picture>` with `prefers-color-scheme`).

## 4. The adopted choices (reversible before the implementation; each is listed in full in its spec § 3)

The reading of 2026-12-06 added choices to most specs, each under «Adopted, reversible» in its spec § 3; the rows
below name the ones a later spec, a contract of § 7 or a guide meets.

| Spec | What was adopted without asking |
| --- | --- |
| 01–04 | The browser test is a simulated payload plus a throwaway emulator user; `PathCard` unchanged; the 22 choices of the jury's list, the `localStorage` closing (decision 9) and the tile's full-width row (ESP-03) excepted; Rendimenti's and Hall of Fame's link to Storico only on an account with fewer than two snapshots. |
| 05–09 | The invites only with an expense budget; «Non ora» per browser and on the tile only; `?revisione=budget` sends once; the review's system prompt is its own; `reviewedYear` is written by the SERVER; `useBudgetConfig` never seeds from the cache; the E2E clock stopped on 15 January 2026. A change of a budget's period counts as «il budget di oggi» too (it extends decision 35); a new budget's period is read on the months with spending; a card whose budget cannot be read has a state of its own, with «Riprova»; the email's line is a tile of its own in the yearly email, never in the monthly. |
| 10–14 | |Δ| ≥ 10% is not a trigger; `MONTH_NOTE_MODEL` (Sonnet 5.6 since 2026-12-22), plain text; the model writes no figure (a validator); after three failed tries the note keeps the code's headline under «Rilevato dall'app»; NO per-account switch («Rimuovi» is the switch); no web tool when the main driver is a property. A property that went to zero is `sold` only when a transfer left it, and a row of the previous snapshot with no asset today blocks the property and the unexplained jolt; a note's name follows its origin; a write is a patch of the cached list plus an invalidation; with the AI off the routes answer 403; the words of decision 130. |
| 15 | `verdictHeight` enters `mobile:budget` as a zero-tolerance ceiling, recorded at today's values before any builder changes; the loading skeleton unchanged. The premise of decision 22 was overturned while writing: the scope line is 12–13px already. |
| 16 | The rule of decision 17 is applied by the PAGE (`composeClosedVerdict`), never by the builder; «a figure» is a `mono` segment holding a digit that is not a bare year; a lead holding a `binding` segment is never dropped while the model has no binding line; the contract is checked on recorded data only; «Il perché» is always named. |
| 17–20 | The principle of decision 24 — at 1440 the punctuation only, words and order identical — covers every cut the rule requires: Obiettivi («; » → «. », ESP-19; except a first group past 160 characters, whose second goal opens a sentence in its full form, decision 133; the order of Previdenza's contributors is decision 61) and Storico («: il mese migliore» → «. Il mese migliore», ESP-20). ESP-17: the sale's line never names the instrument, a tax of zero keeps its line, Patrimonio's first sentence always stays, the orphans' line names up to two, Allocazione's `restLabel`. ESP-20: `titleOnlyRestLabel` (C26), Hall of Fame's labels and Allocazione's included; «i numeri» on the four FIRE tabs; the composer acts on a measured absence too; the wiring held by a source scan, call by call. |
| 21 | `id: '/'`; 192/512 icons rasterised from `app/icon.svg` by a tracked script (`npm run icons:build`) and a maskable variant on `#ffffff`; no `viewportFit`; `public/favicon/` deleted; `DEFAULT_THEME_COLORS` the one source; the check on the owner's devices (Safari on a Mac, Chrome on a Pixel), in production where the preview's protection refuses the install; the iPhone's steps with ESP-38. |
| 22 | Impostazioni is cured, not raised; Piano, Patrimonio and `/login` rise by hand within the 1 KB the rule allows; nothing is tightened; Andamento's figure metrics below their ceiling stay. |
| 23 | Two Firebase modules (`lib/firebase/auth.ts`, `lib/firebase/config.ts`), the tests keep mocking the second; the Firestore half of the user's record becomes a service loaded with `import()`; only the seven importers of `formatPercentage` on the two first loads change; `useCreateSnapshot` in its own file; on Panoramica the shared accounts and the theme sync arrive after the Firestore chunk; the rule held by a walk of the static imports. |
| 24 | CSS keyframes with the reduced-motion media query (an exception written into `doc/guide/motion.md`), the variants' own numbers; `firebase/auth` stays static on the public pages; the landing keeps `framer-motion`. |
| 25–28 | «A dialog on demand»: one lazy module per page, rendered while needed, preloaded while idle once the page's data is in, `fallback={null}`; `useOpenedOnce` for a dialog mounted closed; Impostazioni: all five non-default tabs, the panel itself as fallback; `MobileFiltersDrawer` and the PDF button stay static. |
| 29 | «A plot on demand keeps the tile»; preload at mount while idle (`enabled` true: the first screen draws the chart); the notes as `ReferenceDot`s; an empty box as placeholder. |
| 30 | One rule whatever the operation: the two screens before the property is confirmed need no expense; the wait is on the button, with words. |
| 31 | Two stages for the page (the verdict, then the grid whole), the strip with the tiles (its room kept from the first stage: decision 169); kept only if the first figure comes ≥ 300 ms earlier on `4g-lento`. |
| 32–33 | One summary document per page and owner, Admin only; the payload is what the page's own pure builders return; used only while the page's reads load, never persisted; one invalidation for every kind; the overview's freshness rule. Analisi: the default period only, a two-year window on the server, the page still reads the whole collection. |
| 34 | Seven days is also each copy's age (pruned in the persister's `deserialize`); a closed daily month is reread at every load, as before (the spec said weekly); one `performance/data` key per owner; the hold on the model tile's four actions; Piano reads the model after mount; the Consulente's document, the dividends' statistics and the budget's configuration stay unpersisted. |
| 35 | The cookie is identity for a server page, never authority for a route; no `proxy.ts`; the server is the only source of the cookie's state; no recent-sign-in test at mint; revocation checked at mint and at the status read; a build flag (`NEXT_PUBLIC_SERVER_SESSION`) rolls it back — it switches the whole sync off, never the removal with nobody signed in; a document that opens signed out sends one `DELETE` when idle; the cookie's `name` is the one of its mint. |
| 36 | The HTML carries the top of the page only (header, verdict, strip); a second, client-deletable cookie names the active account; the verdict cut as the page cuts it on a phone in the seed stage (owner, 2026-12-30); `/dashboard` dynamic, alone in a route group with its `loading.tsx` (decision 145) and the page in its layout; no fade on the first document render; the demo rendered, never cached, its banner arriving with Auth; the stage greets with the name of the cookie's mint. |
| 37 | React Query is the signal «the page has its figures»; Next keeps prefetching, later; 1 s of quiet, a 20 s ceiling; ready once per document; the bounds re-based on the day's probe, the navigation measured cold. |
| 38 | The browser's install offer is caught by an inline script in the document's head; five states of the tile (installed, installed on this device, offered, the iPhone's steps, the browser's menu); the button leaves at the press; the tile sits in the Aspetto tab. |
| 39 | One lazy module per costume, its loaders in `ColorThemeContext`; an emblem's art is JSX in the module's hand; an empty, sized box while the parts load, no message when they fail; `--costume-tile-radius`; one companion face for the eyebrows; `--costume-accent`; the initial as `::first-letter`, its rule only where a costume floats one. |
| 40 | The charts dressed by gated CSS on recharts' own classes, in the plot files the charts live in after ESP-29; a series keeps its width; a CSS filter function, never `url(#…)`; a bar's dress is an outline; the end mark, the point marks (up to 24) and the area's dress on the hero curve only; the ring's ornament behind a fixed mask, whole or absent (`data-ring-ornament="off"` when the ring's figure reaches its band); the Sankey, out until 2027-01-01, follows every theme (decision 174). |
| 41 | The piece's height is a number in the registry, written on the slot by CSS (`--costume-piece-height`, `COSTUME_PIECE_SLOT_CLASS`); a piece only on an account with an asset and a total above zero; its slot reserved, in silhouette until the piece lands or its module fails (owner, 2027-01-02), while the Panoramica waits, in the seeded stage and in the session's wait too; the piece's selectors in a module of their own (`lib/utils/costumePiece.ts`); the boxes of the two drawings are React's, absent from the server's HTML (a blind spot of the guide); the wait's drawing has five steps on six beats of 300ms and is absent on a phone; the empty drawing is 64px, left of the words. |
| 42 | The stroke on lucide's 24-unit grid; the navigation's glyph is the emblem in `currentColor` at the shell's sizes, in a module of its own (`components/layout/NavGlyph.tsx`); a costume with one emblem for every page keeps lucide there; lucide until the module arrives; K8 binds a costume with page emblems of its own whose module names `COSTUME_PAINT.accent` or `.primary`, and the test lists the costumes it holds. |
| 43 | One client module per icon behind a side-effect-free barrel; the glyph store a module of the door (`components/icons/glyphStore.ts`); an alias of lucide is one glyph, under lucide's canonical name; the door answers every name, the route icons' included (decision 109); a drawn glyph is data and ignores the caller's `strokeWidth`; the set in a module of its own, fetched after the parts; the sheet is a static HTML file in a gitignored folder; the day's counts of files and names are the expected ones. |
| 44–66, even | Each costume: the comp's values as written, a token wherever a colour equals one; where a gate was red, the smallest change of lightness, listed with its measure; the ring's ornament inside the free band; what the piece shows when a figure is missing or unread. 44 writes `selectCostumeYear` (C44) and places its frieze in the band with one gated `:has()` rule, the first rule of a single costume; 48's slot is 104px, 60's 149px; 52's piece needs a goal in progress and takes its slot after hydration (decision 138); 64's reads the daily archive, and its two ground glows are 16% and 8% (the comp's 20 and 12 fail the gates). Each writes the count of theme blocks and of costume ids it leaves, and one line for the user in `Draft Release Temp.md`. |
| 45–67, odd | Each icon set: the comp's hand and its twelve specimens as drawn; families drawn together; a name whose lucide glyph already obeys the set's rule stays lucide in the hand; the route icons are the emblems; legibility at 16px wins over the rule. |
| 68 | The layer is on for who never touched the switch and off by default on an emulator build (the Vitest setup stores `'off'`); the switch stored like the theme, written through the preferences' service behind `import()`; the month on the Italian clock; no drift on a closed row; the string as thirty-two swags in an `auto-fill` grid, whole on a phone held sideways; the fir only where the sidebar's stretch holds it; the constants in `colorTheme.ts`; a guide of its own, `doc/guide/temi-stagioni.md`. |
| 69 | The string 44px high, 29px on a phone; a pennant's tilt fixed near the slope of the widest swag; the three things in turn over the cells that hold a tile, two-thirds on a phone, standing over the gap between two tiles; the reading names the shell alone, as the comp. |
| 70 | The context's `colorTheme` is the theme WORN, the pick a new field; a pick by hand turns the switch off; Default in no month; the months on the swatches while it is on; off on every build; a tab left open across midnight changes at its next load. |
| 71 | A fixture of its own (`vetrina@example.com`, an invented household, every date relative to the run, a daily archive of ninety days); the census's build and server; WebP from Chromium over CDP at quality 82; one image is one viewport; a seventeenth subject, Analisi's first screen; ten phone first screens; the README's block generated from the manifest, the captions' months from `MONTHLY_THEMES`; no run before the 10th, none in January. |

## 5. Order and dependencies

The order of implementation is the numbering (decision 59), with ONE exception (decision 82): **ESP-22 runs first,
before ESP-01** — every spec closes on `perf:budget` and `mobile:budget` green, and both are red on `develop` @ a17ae44d.
Inside the numbering:

- **01 → 02 → 03 → 04** (Primi passi: the signal, the path, the tile, the empty states).
- **05 → 06 → 07 → 08 → 09** (the budget review: the rule, the data, the Assistente's mode, the card, the invites).
- **10 → 11 → 12 → 13, 14** (the AI's note: the rule, the writing, the read and the edit, then Hall of Fame and
  Storico, independent of each other). 11 also reads 06's export of `fetchExpenses`.
- **15 → 16 → 17, 18, 19 → 20** (the verdicts: the drawing, the contract, three groups in any order, the closing;
  20 needs 17, 18 and 19 merged: it finds the pending list at 12).
- **21** depends on nothing. **38** needs 21 (the manifest is what makes a browser offer the install) and comes
  after 27 (the same file, the Aspetto tab on demand).
- **22 → 23 → 24** (the green base, Firestore out of the root layout, the access pages without `framer-motion`).
  02 and 03 already reach the preferences' service only through `import()` (`lib/hooks/useUserPreferences.ts ›
  loadPreferencesService`; the path does not read it); 23 moved `contexts/ColorThemeContext.tsx`, its last static
  importer (C28).
- **23 → 25 → 26 → 28 → 29** (the dialogs on demand page by page, then the plots; 25 writes the rule and its
  walker, 26 `useOpenedOnce`). **25 → 27** and **25 → 31** (the same walker; the same file of Patrimonio; 31
  also draws 17's composed verdict). 28 puts 12's `MonthNoteDialog` in the lazy modules of Hall of Fame and
  Storico; 29 carries 14's `EvolutionNoteMarker` into the plot it moves.
- **22 → 30** (Compravendita).
- **29 → 32 → 33** (the page summary: Storico writes the contract, Analisi reuses it). 32 also needs 14 and 20,
  33 needs 20, on the same pages: the summary's stage draws the verdict `composeClosedVerdict` returns, and on
  Storico the month notes stay a read of their own that arrives with the page.
- **37** depends on nothing.
- **22 → 35 → 36** (the cookie, then Panoramica's HTML; 36 also needs 32's `VerdictStrip` without `onOpen`, 01's
  `resolvePrimiPassi`, 03's first-run screen, and 35 merged with its cookie seen in production).
- **39 → 40 → 41 → 42 → 43** (the themes' mechanism: the costume on demand, the charts' dress, the piece and the
  two drawings, the icons' hand, the icon door). 40 dresses the plot files of 29; 40 and 41 work on the
  Panoramica's body where 36 left it (`components/dashboard/overview/PanoramicaPage.tsx` and its seeded stage);
  41 also reads 04's `EMPTY_OWNER_LINK_CLASS`.
- **The twelve costumes, two specs each** (44–67): the even one is the costume whole and needs 39–42; the odd one
  is its drawn icon set and needs 43 and its own even spec. Vetta (48), Vetrata (54) and Gettone (56) also need
  44, which writes `selectCostumeYear`; Gettone (56), Tramonto (58), Notturno (62) and Neon (64) also need 50,
  the first promoted palette, which writes the neutrality suite's test their U7 reads. The costumes' order is the
  numbering — Egeo, Orbita, Vetta, Velluto, Erbario, Vetrata, Gettone, Tramonto, Mastro, Notturno, Neon, Déco. A
  costume whose icon set is not implemented yet wears lucide in its hand: an odd spec may come any time after its
  even one. After 66, Default is the only theme without a costume.
- **39 → 68 → 69** (the seasonal layer and Natale, then Estate; independent of the costumes). 68 also needs 23
  (`loadUserPreferences`) and 38 (the second script in `<head>`, Aspetto's «App» tile).
- **The twelve even specs, 23 and 68 → 70** («Cambia tema ogni mese»: every month of its calendar wears a costume).
- **71 is the last** (the screenshots): after every spec that changes a page; its showcase needs the twelve even
  specs, its captions 70's `MONTHLY_THEMES`.

**Three sessions that implement no spec** split a guide the series takes past 500 lines (decisions 114, 115).
Each runs after the spec it follows and before the next implementation, on a branch and a
commit of its own (the second on `develop`, owner):

- **after 09** — `doc/guide/assistente.md` (done on 2026-12-17: the context the model reads went to
  `doc/guide/assistente-contesto.md`);
- **after 20** — `doc/guide/prima-schermata-misure.md` (done on 2026-12-24: the register of the widened entries went to
  `doc/guide/prima-schermata-registro.md`);
- **after 43** — `doc/guide/temi.md` into `temi.md`, `temi-costumi.md` and `temi-icone.md`: the costume specs
  (44–67) stop if the two new guides do not exist.

## 6. Status

`specified` → `merged on <date>`, with what the spec still owes to production (what, the command, the order); the next
session takes the debt out of the row once it is paid. The file of a spec leaves with its own commit; its row stays,
without the link, until the folder goes (a spec discarded whole: decision 146).

| # | Spec | Model · effort | Size | Status |
| --- | --- | --- | --- | --- |
| 09 | Budget review, the invites (`git log -- doc/esperienza`) | Opus 5.5 · medium | M | merged on 2026-12-17; the owner's check in production done on 2026-12-19 |
| 10 | The AI's note, the rule (`git log -- doc/esperienza`) | Opus 5.5 · medium | M | merged on 2026-12-19; the owner's check in production done on 2026-12-20 |
| 11 | The AI's note, written (`git log -- doc/esperienza`) | Opus 5.5 · medium | L | merged on 2026-12-20 · in production: the rules and the PR `develop` → `main` done (closed on 2026-12-21) · owed, the owner's: on 1 January 2027 after 23:00, the Vercel log of `/api/cron/month-notes`: one line `[cron] month-notes 2026-12: notes { written, quiet, skipped, errors, left }`, errors and left at 0 |
| 12 | The AI's note, read and changed (`git log -- doc/esperienza`) | Opus 5.5 · medium | M | merged on 2026-12-21, with the three fixes of its control reading · in production: the PR `develop` → `main` the same day (no rule, no index, no migration; nothing on a page calls the route until 13) |
| 13 | The AI's note on Hall of Fame (spec retired: `git log -- doc/esperienza/ESP-13-nota-ai-hall-of-fame.md`) | Sonnet 5.5 · medium | M | unita il 2026-12-21, **in produzione dal 2026-12-22**; la prova sul telefono vero non si fa (owner, 2026-12-22): ciò che emerge si vede in produzione; the route's ceiling raised to 637 KB gz with the owner's ok (the dialog stays a static import) |
| 14 | The AI's note on Storico (spec retired: `git log -- doc/esperienza/ESP-14-nota-ai-storico.md`) | Sonnet 5.6 · medium | M | unita il 2026-12-22 · in production since 2026-12-22 (PR 740); ceilings raised with the owner's ok to 793 KB gz (Storico) and 638 (Hall of Fame) |
| 15 | The verdict's drawing on a phone (spec retired: `git log -- doc/esperienza/ESP-15-verdetti-disegno.md`) | Opus 5.6 · medium | L | unita il 2026-12-23, **in produzione dal 2026-12-23** (no rule, no index, no migration); weight ceilings raised by 1 KB gz on Patrimonio (772) and Cashflow (806) |
| 16 | The closed verdict's contract (spec retired: `git log -- doc/esperienza/ESP-16-verdetti-contratto.md`) | Opus 5.6 · medium | M | merged on 2026-12-23, **in production since 2026-12-23** (PR 746; no rule, no index, no migration); weight ceiling raised by 1 KB gz on Hall of Fame (639) |
| 17 | The binding lines (spec retired: `git log -- doc/esperienza/ESP-17-verdetti-clausole-vincolanti.md`) | Opus 5.6 · medium | M | merged on 2026-12-23, **in production since 2026-12-23** (PR 748; no rule, no index, no migration); weight ceilings raised by 1 KB gz on Panoramica (645) and Rendimenti (670) |
| 18 | Budget, Dividendi, Centri di Costo (spec retired: `git log -- doc/esperienza/ESP-18-verdetti-budget-dividendi-centri.md`) | Opus 5.6 · medium | L | merged on 2026-12-23, amended by decisions 158–161, **in production since 2026-12-23** (PR 750; no rule, no index, no migration): Dividendi seen live at 390, 768 and 1440 on the demo account, which has no budget and no centres |
| 19 | Obiettivi and Previdenza (spec retired: `git log -- doc/esperienza/ESP-19-verdetti-obiettivi-previdenza.md`) | Opus 5.6 · medium | M | merged on 2026-12-24, **in production since 2026-12-24** (PR 760, and PR 761 for the room of the last year on FIRE's axes; no rule, no index, no migration), with every axis label saying its tick's own value and the goals past their deadline (doc/guide/grafici.md § Recharts, fire-obiettivi.md). Looked at live at 390 and at 1440 (not at 768) on the demo account, which has no goal and no pension fund: the cut itself is the owner's to see on their phone |
| 20 | The last twelve verdicts, the registry closed (spec retired: `git log -- doc/esperienza/ESP-20-verdetti-chiusura.md`) | Opus 5.6 · medium | L | merged on 2026-12-24, amended by decisions 162–166, **in production since 2026-12-24** (PR 763; no rule, no index, no migration): ten of the eleven pages seen live at 390 and 1440 on the demo account, which has Divisione off and no home, so Monte Carlo's was checked on the capital it shares with the Calcolatore; weight ceilings raised by 1 KB gz on Patrimonio (773), Storico (794), Allocazione (624), Cashflow (807) and FIRE (751) |
| 21 | Installable app (spec retired: `git log -- doc/esperienza/ESP-21-app-installabile.md`) | Sonnet 5.6 · medium | S | merged on 2026-12-25 (no rule, no index, no migration) · **in production since 2026-12-25** (PR #766, with the control reading's correction) · the owner's check in production done (said on 2026-12-25); the bottom navigation bar in dark mode on the phone was confirmed cured by the owner on 2026-12-25, after `theme_color` was removed (PR #768) |
| 23 | Velocità: Firestore out of the root layout (spec retired: `git log -- doc/esperienza/ESP-23-velocita-firestore-fuori-dalla-radice.md`) | Opus 5.6 · medium | L | merged on 2026-12-25 (**`firestore.rules` changed, and a claim on every user**; no index) · **in production since 2026-12-25** (PR #770), the five points of SETUP.md → Step 5c followed in their order, `firestore.rules` included; looked at with the demo account before and after the rules, at 1440 and 390. Initial JS: `/login` 479,9 → 308,3 KB gz, `/register` 480,9 → 309,3, `/` 528,0 → 358,2, `/dashboard` 645,2 → 465,7; on `4g-lento` login hydrated 3729 → 2778 ms, Panoramica's first figure 5172 → 3966 (`perf/misure/2026-12-25-f684f80e/`). The control moved: Patrimonio's Auth 5653 → 6926 ms, its first figure 8750 → 8867, because the links' prefetch starts earlier — accepted as it is by the owner on 2026-12-25, and 37, which measures Patrimonio and Allocazione too, keeps its place in the order. One ceiling raised with the owner's ok (Analisi 667) · to go back: the old rules first, then the app · the owner's check on the production site done (said on 2026-12-25) |
| 24 | Velocità: Accesso e Registrazione without framer-motion (spec retired: `git log -- doc/esperienza/ESP-24-velocita-accesso-senza-framer.md`) | Sonnet 5.6 · medium | S | merged on 2026-12-25 (no rule, no index, no migration): `/login` 308,3 → 266,6 KB gz and `/register` 309,3 → 267,1 (accepted by the owner against the 50 planned), largest contentful paint 3304 → 1416 ms on `4g-lento` (`perf/misure/2026-12-25-c896a375/`); the owner added that typed values are kept and every button of the form waits for hydration · **in production since 2026-12-25** (PR #772; `/login` and `/register` seen live, with and without JavaScript, and the demo sign-in reached the Panoramica) · the owner's checks done (said on 2026-12-25) |
| 25 | Velocità: Patrimonio's dialogs on demand (spec retired: `git log -- doc/esperienza/ESP-25-velocita-patrimonio-dialog-a-richiesta.md`) | Sonnet 5.6 · medium | S | merged on 2026-12-26 (no rule, no index, no migration) · **in production since 2026-12-26** (PR #774, with the delete fix), seen live on the demo account at 1440 and 390: a Patrimonio dialog opens, no console error: `/dashboard/assets` 769,4 → 660,5 KB gz, on `4g-lento` hydrated 6964 → 6011 ms and first figure 8915 → 8016 (`perf/misure/2026-12-25-d2bb00fe/`); the five dialogs sit behind one `import()`; Hall of Fame's ceiling 639 → 640 · ceiling 773 → 674 |
| 26 | Velocità: Cashflow's expense dialogs on demand (spec retired: `git log -- doc/esperienza/ESP-26-velocita-cashflow-dialog-a-richiesta.md`) | Sonnet 5.6 · medium | M | merged on 2026-12-26 (no rule, no index, no migration), with the control reading's correction (#776) · **in production since 2026-12-26** (PR #777), seen live on the demo account at 1440 and 390 (the demo cannot open the dialogs; no console error): `/dashboard/cashflow` 806,6 → 715,9 KB gz, ceiling 807 → 731; on `4g-lento` Auth 6707 → 6285 ms, ready 10293 → 10199 (`perf/misure/2026-12-26-378bbd19/`); the Auth bound of 5700 ms missed because of the links' prefetch (5229 against 6206 with it off), accepted by the owner on 2026-12-26 |
| 27 | Velocità: Impostazioni loads the tab it shows (spec retired: `git log -- doc/esperienza/ESP-27-velocita-impostazioni-tab-a-richiesta.md`) | Sonnet 5.6 · medium | S | merged on 2026-12-26 (no rule, no index, no migration): `/dashboard/settings` 734,6 → 602,9 KB gz, ceiling 736 → 615; on `4g-lento` hydrated 6625 → 5599 ms (`perf/misure/2026-12-26-ef4b3206/`), the plan's ≈ 590 KB and ≈ 4470 ms written from a heavier start; a press of a tab asks for its code again, Cashflow's too · **in production since 2026-12-26** (PR #779), all six tabs seen live on the demo account at 1440 and 390, no console error |
| 28 | Velocità: Hall of Fame, Storico, Assistente, dialogs on demand (spec retired: `git log -- doc/esperienza/ESP-28-velocita-dialog-a-richiesta-tre-pagine.md`) | Sonnet 5.6 · medium | M | merged on 2026-12-26 (no rule, no index, no migration): `/dashboard/hall-of-fame` 639,1 → 601,0 KB gz (ceiling 640 → 614), `/dashboard/assistant` 769,1 → 742,8 (771 → 758), `/dashboard/history` 791,1 → 763,5 (794 → 779); on `4g-lento` hydrated Hall of Fame 6117 → 5553 ms, Storico 7118 → 6768 (`perf/misure/2026-12-26-2e26e33e/`); Storico has two `import()` targets, one for the PDF dialog (with one, Primi passi went over its ceiling) · **in production since 2026-12-26** (PR #781), the three pages seen live on the demo account at 1440 and 390: the dialogs' code outside the first load, «Esporta PDF» opens, no console error |
| 29 | Velocità: the charts of Storico and FIRE on demand (spec retired: `git log -- doc/esperienza/ESP-29-velocita-grafici-a-richiesta.md`) | Opus 5.6 · medium | L | merged on 2026-12-27 (no rule, no index, no migration), with the control reading's correction (2b1ba0b6): `/dashboard/history` 763,5 → 647,0 KB gz (ceiling 779 → 660), `/dashboard/fire-simulations` 749,4 → 636,1 (751 → 648), under the 140 KB the spec estimated from a proportional split (recharts' chunk is 92,3: accepted by the owner on 2026-12-26); Primi passi and Analisi up 1,2 and 1,7 KB with no code of their own (ceilings 576 and 668, owner; then 669, and Rendimenti 671, for the sentences below zero and «Riprova»); on `4g-lento` Auth −688 ms on both, Storico's mount 14457 → 6350 components (`perf/misure/2026-12-26-fc39c279/`) · **in production since 2026-12-27** (PR #784), Storico, FIRE, Cashflow and the Panoramica seen live on the demo account at 1440 and 390: the charts drawn, «Riprova» brings back a refused download, no console error |
| 30 | Velocità: Compravendita without waiting for the cashflow (spec retired: `git log -- doc/esperienza/ESP-30-velocita-compravendita-senza-attendere-le-spese.md`) | Sonnet 5.6 · medium | S | merged on 2026-12-27 (no rule, no index, no migration): on `4g-lento` 14248 → 12017 ms, over the spec's 9500 and kept by the owner on 2026-12-27; on `4g-buono` 4834 → 3099, within 3300 (`perf/misure/2026-12-27-9c03d0ff/`); ceiling 607 → 608 KB gz. **In production since 2026-12-27** (PR #788): the route's code carries the new sentence, the demo account opens the page at 390 and 1440 with no console error; the demo cannot run the path |
| 31 | Velocità: Patrimonio's verdict after two reads (spec retired: `git log -- doc/esperienza/ESP-31-velocita-patrimonio-verdetto-con-due-letture.md`) | Opus 5.6 · medium | M | merged on 2026-12-29 (no rule, no index, no migration), in production since the same day, looked at live through the demo at 1440 and 390: on `4g-lento` first figure 8684 → 7917 ms (the bound was 300 earlier, the ≈ 7200 hoped for an upper bound of the gain), tiles 8684 → 8200 (`perf/misure/2026-12-28-20744f68/`); amended by decisions 169 and 170; the same commit carries decisions 171 and 172 |
| 32 | Velocità: a page summary, Storico (spec retired: `git log -- doc/esperienza/ESP-32-velocita-riepilogo-di-pagina-storico.md`) | Opus 5.6 · medium | L | merged on 2026-12-29 (no rule, no index, no migration: the first request of each owner creates its document), in production since the same day, looked at live through the demo at 1440 and 390, no page error: on `4g-lento` first figure 17610 → 6583 ms with the summary to recompute and 6656 with it ready, on `4g-buono` 7301 → 1644 and 1695; the page's own figures 17610 → 17330–17405 and 7301 → 7177–7455 (`perf/misure/2026-12-29-a8f999e9/`). As built, three departures from the spec: the stage and the page are ONE React tree (the spec expected a remount), three placeholders at the page's own places with one announced wait, `pensionSummary.ts` on the Italian month too. Production's `Server-Timing` on the demo account: a recompute 242 ms (db 202, compute 38), then `materialized` in 23 and 46. With the control reading's correction (172e4cc5), before production: «Annulla import» no longer lost at a change of tab, «Esporta CSV» says why it is off while the snapshots load |
| 33 | Velocità: a page summary, Analisi (spec retired: `git log -- doc/esperienza/ESP-33-velocita-riepilogo-di-pagina-analisi.md`) | Opus 5.6 · medium | L | merged on 2026-12-30 (no rule, no index, no migration: the first request of each owner creates its document): on `4g-lento` first figure 18880 → 6790 ms with the summary to recompute and 6777 with it ready, on `4g-buono` 6953 → 1793 and 1770, that is 364, 411, 304 and 289 after the login (`perf/misure/2026-12-29-93eebc0d/`; that evening's before is slow, the photograph read 16822 and 6545). As built, four departures from the spec: the stage waits for EVERY read, not the rows alone; a period picked meanwhile keeps the period control over the skeleton; a pick in «Vai a categoria…» waits like a press on the ranking; the placeholders carry no `key`. Outside the spec, found on the way: a list the server did not answer passed for the list (every page; figures on a part of the rows on Analisi), a series whose fee was gone gave its balances back at every attempt, the mark of the chosen period lost below 1440. Asked by the owner on the page, same commit: the edit and the deletion of a row in one transaction, and the header's «…, il server non ha risposto.». Found by the control reading after the merge, all there before the spec, corrected in a commit of its own before production (owner, 2026-12-30): a contribution's transfer touched from Cashflow moved a fund whose value was the owner's, and a balance moved twice, or never, when the connection dropped while a row was being saved (doc/guide/cashflow.md, § A creation is ONE write too; previdenza.md). In production since 2026-12-30: on the demo account, at 1440 and 390, the `Server-Timing` read a recompute in 337 ms (db 307, compute 29), then `materialized` in 370 and 445 on a cold server (db 273 and 394), in 25–33 on a warm one |
| 34 | Velocità: a return within seven days (spec retired: `git log -- doc/esperienza/ESP-34-velocita-secondo-accesso-sette-giorni.md`) | Opus 5.6 · medium | M | merged on 2026-12-30 (no rule, no index, no migration, no flag): on `4g-lento`, 48 hours later, the page whole: Storico 11401 → 1216 ms, Analisi 9257 → 1084, Cashflow 4208 → 890, Panoramica 889 → 805; Accumulo's verdict 811 → 0 ms after the login; Piano 1530 → 1516 (`perf/misure/2026-12-30-09c6ec61/`). The first figure of Storico and Analisi, the server's summary since 32 and 33, is 0,1–0,2 s later (0,3 on `4g-buono`). As built, three departures from the spec: the model goes through `keepHeldList` like the other single documents (born after the spec); the plan's path asks for a model read since it opened (`readSince`) instead of `refetchOnMount` alone; a closed daily month is reread at every load, not weekly. Found by the reading: a payload of last month read under the new month's name (`overviewDay`); by the control reading, before production, the same payload called «questo mese» and «da inizio anno», and the savings badge given to the wrong month (`overviewMonthWords`). **In production since 2026-12-30**: on the demo account, at 1440 and 390, Panoramica, Patrimonio, Cashflow, Analisi, Storico and Accumulo open with no console error, and the Panoramica names a payload dated back by the probe by its month and year. The demo is never persisted, and its Assistente is closed: the return after two days, from 1 January 2027, is the owner's to see on their own browser |
| 35 | Velocità: the session cookie (spec retired: `git log -- doc/esperienza/ESP-35-velocita-cookie-di-sessione.md`) | Opus 5.6 · medium | M | merged on 2026-12-30 (no rule, no index, no migration, no variable required; rollback `NEXT_PUBLIC_SERVER_SESSION=false` and a redeploy). Weight +0,2–0,3 KB gz a page, no ceiling raised; the timings are 36's. As built, departures from the spec: the last call wins in the browser (a removal aborts a sync on its way); without a mint somebody else's cookie is removed; the demo is recognised by its claim too. Outside the spec: the Docker build receives `NEXT_PUBLIC_PERSIST_QUERIES`, which it ignored. **In production since 2026-12-30** (PR #802, with the control reading's two corrections, a test and wording): on the demo account, at 1440 and 390, the cookie is born signed by Google (RS256) and lasts an hour, `/api/auth/session` names its uid, the cookie alone is a 401 on the overview, «Esci» removes it (seen at 1440), no console error of the app's. The step on `develop`'s preview was skipped by the owner's choice. The owner's computer holds its cookie (read on 2026-12-30: born that day, fourteen days); the phone takes its own at the next opening |
| 36 | Velocità: Panoramica with its figures in the HTML (spec retired: `git log -- doc/esperienza/ESP-36-velocita-panoramica-con-le-cifre-nell-html.md`) | Opus 5.6 · medium | L | merged on 2026-12-30 (no rule, no index, no migration; rollback `NEXT_PUBLIC_SERVER_SESSION=false` and a redeploy): first figure on `4g-lento` 4055 → 1193 ms, second access 931 → 522, on `4g-buono` 1352 → 614, on desktop 203 → 54; an arrival inside the app 63 → 66 (`perf/misure/2026-12-30-c7e6fc2f/`); weight 468,6 → 471,4 KB gz. As built, departures from the spec: the page lives in the route group's LAYOUT and `page.tsx`/`loading.tsx` only bring it the figures (mounted by them, it was thrown away at the server's answer: the hero counted again); the stage on a phone is already cut (owner, 2026-12-30, against § 3 (c)); a server render is written once and never over a later payload. Outside the spec: Costi's two figures wrap when they do not fit, the Cashflow's three keep 14px off the divider. Without a network a click stays in the app: a page just prefetched opens, any other waits (`experimental.useOffline`, tried on the owner's word on 2026-12-30: 0,7 KB gz on every page, two ceilings up by 1 KB; what it costs is in panoramica.md); a server that answers with an error still takes the reader out of it (panoramica.md § Per-page blind spots). **In production since 2026-12-30** (PR #804, with the control reading's three corrections: a kept copy written again on the way back, the cookie naming the wrong account when the shared ones cannot be read, an answer broken off half way taking the app down): on the demo account, at 1440 and 390, the document carries the figures and an anonymous one none, no request of the page's own, a click with no network stays in the app, no page error. The document whole in 0,15 s warm (median of 6) and in 2,2 after sixteen idle minutes (one reading), over the 2 seconds left to the owner's word: kept (owner, 2026-12-30). `develop`'s preview was not read: the owner's yes went straight to `main`. **Left to the owner**, with their own account: the figures on screen before the menu answers, on the computer and the phone |
| 37 | Velocità: the prefetch waits for the page (spec retired: `git log -- doc/esperienza/ESP-37-velocita-il-prefetch-aspetta-la-pagina.md`) | Sonnet 5.6 · medium | S | merged on 2026-12-31 (no rule, no index, no migration, no flag): on `4g-lento` first figure Cashflow 9761 → 8676 ms, Rendimenti 8732 → 7482, FIRE 12120 → 10554, Previdenza 7682 → 6317, each within 300 ms of the day's probe; a tap on Cashflow five seconds after Panoramica's figures 3557 → 3968 ms (+11,6%, over the 10% bound, accepted by the owner that day); weight +0,7 KB gz a route, Compravendita's ceiling 610 → 611 (`perf/misure/2026-12-30-f0f871e4/`). Departures from the spec: X1 watches the shell's routes only, with a 6 s window; the two `overview.seeded` tests wait for the prefetch. **In production since 2026-12-31** (PR #806; on the live demo the shell's routes are asked about a second after the page's last read). `mobile:census` + `mobile:budget` still to run, from 5 January 2027 (the census refuses the last day of a month and days 1–4) |
| 38 | Installing the app from Impostazioni (spec retired: `git log -- doc/esperienza/ESP-38-installa-app-da-impostazioni.md`) | Sonnet 5.6 · medium | S | merged on 2026-12-31 (no rule, no index, no migration, no flag) · **in production since 2026-12-31** (PR #808, with the control reading's three findings; on the live demo at 1440 and 390 the offer is held, the button shows, no console error). As built, departures from the spec: an accepted offer counts as installed at once (`appinstalled` comes seconds later and the tile named the menu meanwhile), the focus stays on the tile at the press, a gap under «Modalità»'s selector and the theme swatches. Two sentences rewritten on the owner's ok (2026-12-31): the promise reads «Puoi installare l'app: …», «Se il browser lo permette, …» where only the menu is left (it read as «already installed»), and the installed-here one names «il menu Start» too. Weight: `/dashboard/settings` +0,2 KB gz (604,6, ceiling 615), no other route moved. **Owed, the owner's** (a real phone, installed from production): Impostazioni › Aspetto → «Installa l'app», the browser's dialog, the icon named «Net Worth», the app opening without the browser's bar with the tile reading «Stai usando l'app installata su questo dispositivo.», no bar offered while browsing; back in the browser tab, without reloading it, «L'app è installata su questo dispositivo…». An iPhone, when at hand: the three steps |
| 39 | Temi: the costume on demand (spec retired: `git log -- doc/esperienza/ESP-39-temi-costume-a-richiesta.md`) | Opus 5.6 · medium | L | merged on 2026-12-31 (no rule, no index, no migration, no flag) · **in production since 2026-12-31** (PR #810, with the control reading's findings; on the live demo Egeo and Orbita picked in Aspetto at 1440 and 390: each module asked for only at its pick, the emblem drawn in its box, no console error). Found there and cured after: the demo's account theme undid a visitor's pick at every reload (`ColorThemeContext`); that cure is **in production since 2027-01-01** (PR #811; on the live demo, at 1440 and 390, Egeo and Orbita hold after a reload and on the Panoramica, where before the deploy both fell back to Default). As built, departures from the spec: the initial's rule only where a costume floats one (`@container not style(…)`: bare, it moved 37 captures of 62), so a browser without style queries draws none; `COSTUME_BUTTON_RADIUS_CLASS` in `lib/constants/costumeButtonRadius.ts` and read by the sidebar's primitive too; a modal's title takes the heading's style and shadow, a modal the colour of the tile's border on its own 1px; `/login` and `/register` +0,4 KB gz (the estimate was 0,3; every dashboard route −0,3 to −0,5); a tile that gives its card up needs `!` utilities, and three cards without `data-tile` gained it (temi.md § Il costume); outside the spec, `e2eBuild.mjs` drops Turbopack's cache (e2e-suite.md) and «Intestatari» with nobody named opens on the measured share |
| 40 | Temi: the charts' dress (spec retired: `git log -- doc/esperienza/ESP-40-temi-vestito-dei-grafici.md`) | Opus 5.6 · medium | M | merged on 2027-01-01 (no rule, no index, no migration, no flag): with every property at «off» nothing changes but FIRE's three grids in Egeo and Orbita (8456 computed values and 664 captures compared). Added by the owner that day: the Sankey in every theme (decision 174), the daily archive of Andamento on «Storico» and on past years (decision 175). As built, departures from the spec: the hero curve's drawings are a module fetched on demand, handed by the two pages as a drawing and not as the costume's parts, and the hover tip's dress a module of its own — written as in the spec FIRE weighed +2,7 KB gz and Patrimonio +1,5, over its 0,2; as built the most is +0,6 (Patrimonio), no ceiling raised; `heroArea` is not printed either; the ring's arcs are painted over the ornament, the mask protects the gaps. Outside the spec: Rendimenti's reason for an unmeasured period in Italian, its drawdown 23px narrower at every width because the last month's label was cut, and the suite's fixtures that stood on 2026 · **in production since 2027-01-01** (PR #813, with the control reading's findings; on the live demo Andamento on «Storico» and 2026 monthly and then daily at 1440 and 390, the Sankey in Default light and Egeo at 1440 on 2026's rows, the browser's clock on 30 December; no console error on the real clock) |
| 41 | Temi: the piece, the empty drawing, the wait (spec retired: `git log -- doc/esperienza/ESP-41-temi-pezzo-vuoto-attesa.md`) | Opus 5.6 · medium | M | merged on 2027-01-02 (no rule, no index, no migration, no flag): in Orbita at 1440 the verdict is drawn at its own place from the first frame, where it used to fall 75px at every load; outside Orbita at 1440 no capture moved but for the Cashflow tile's «come a dicembre» over an empty month, a defect of before. As built, departures from the spec: a piece is handed the page's `words` beside the payload (on a clock of its own the bar could say «Nel 2026» while the page said «da inizio anno»); `VerdictSkeleton` in `components/ui/verdict-skeleton.tsx`, or the access pages would have carried the code that hosts a costume; `TILE_EYEBROW_CLASS` in `lib/constants/tileEyebrow.ts`, and a costume's module held off the tile, the summaries and the services by a test. **Asked by the owner on 2027-01-02, over the spec**: the place is a silhouette until the piece lands or its module fails; and, outside it, a net worth's change from a base at or below zero has its euro and no percentage, from the Panoramica to the emails (`netWorthChangePct`). Weight with both: +0,1 KB gz on `/dashboard`, −0,2 to +1,1 on the other routes of the dashboard and +1,8 on FIRE, over the spec's 0,2 (+0,3 to +0,9 accepted by the owner on 2027-01-01; no ceiling raised; **Allocazione stood AT its ceiling, 627,0 of 627** — raised to 628 by the 42); landing +0,4, access −0,6, registration −1,6. **In production since 2027-01-02** (PR #815, then #816 the same morning): looked at on the live demo at 1440 in Orbita, the place at 59px and in silhouette from the first frame, the bar in it, nothing moved but for the demo's banner. The first deploy served the stylesheet of the day before and the bar was invisible until the second: Turbopack's build cache is off since (doc/guide/server.md). Left: `mobile:census` + `mobile:budget` from 5 January 2027, with 37's |
| 42 | Temi: the hand of the icons (spec retired: `git log -- doc/esperienza/ESP-42-temi-mano-delle-icone.md`) | Sonnet 5.6 · medium | M | merged on 2027-01-02 (no rule, no index, no migration, no flag); **in production since 2027-01-02** (PR #817 to `develop`, #818 to `main`; the control reading found two holes in the browser specs, closed before; on the live demo, Egeo at 1440 and 390 draws the emblems in the navigation and Default lucide, the rule is in the served stylesheet, no page error); departures from the spec: +0,2 to +0,3 KB gz on the dashboard's routes (spec: 0,2), Allocazione's ceiling 627 → 628 (owner); asked by the owner after the page, nine emblems redrawn and lucide's icons on paper; outside the spec, the collapsed sidebar's icons and account box and the Assistente's indent in «Altro» (they change Default and Orbita) |
| 43 | [Temi: the icon door](ESP-43-temi-porta-delle-icone.md) | Opus 5.5 · medium | L | specified · riletta in modo adversariale il 2026-12-06: 15 rilievi, 0 decisioni |
| 44 | [Temi: Egeo whole](ESP-44-temi-egeo.md) | Opus 5.5 · medium | M | specified · riletta in modo adversariale il 2026-12-06: 16 rilievi, 1 decisione |
| 45 | [Temi: Egeo's icon set](ESP-45-temi-egeo-icone.md) | Fable 5.2 · medium | L | specified · riletta in modo adversariale il 2026-12-06: 13 rilievi, 0 decisioni |
| 46 | [Temi: Orbita whole](ESP-46-temi-orbita.md) | Opus 5.5 · medium | M | specified · riletta in modo adversariale il 2026-12-06: 20 rilievi, 0 decisioni |
| 47 | [Temi: Orbita's icon set](ESP-47-temi-orbita-icone.md) | Fable 5.2 · medium | L | specified · riletta in modo adversariale il 2026-12-06: 8 rilievi, 0 decisioni |
| 48 | [Temi: Vetta, a new costume](ESP-48-temi-vetta.md) | Opus 5.5 · medium | M | specified · riletta in modo adversariale il 2026-12-06: 16 rilievi, 1 decisione |
| 49 | [Temi: Vetta's icon set](ESP-49-temi-vetta-icone.md) | Fable 5.2 · medium | L | specified · riletta in modo adversariale il 2026-12-06: 11 rilievi, 0 decisioni |
| 50 | [Temi: Velluto, from Elegant Luxury](ESP-50-temi-velluto.md) | Opus 5.5 · medium | M | specified · riletta in modo adversariale il 2026-12-06: 16 rilievi, 2 decisioni |
| 51 | [Temi: Velluto's icon set](ESP-51-temi-velluto-icone.md) | Fable 5.2 · medium | L | specified · riletta in modo adversariale il 2026-12-06: 13 rilievi, 0 decisioni |
| 52 | [Temi: Erbario, a new costume](ESP-52-temi-erbario.md) | Opus 5.5 · medium | M | specified · riletta in modo adversariale il 2026-12-06: 14 rilievi, 2 decisioni |
| 53 | [Temi: Erbario's icon set](ESP-53-temi-erbario-icone.md) | Fable 5.2 · medium | L | specified · riletta in modo adversariale il 2026-12-06: 8 rilievi, 0 decisioni |
| 54 | [Temi: Vetrata, a new costume](ESP-54-temi-vetrata.md) | Opus 5.5 · medium | M | specified · riletta in modo adversariale il 2026-12-06: 16 rilievi, 2 decisioni |
| 55 | [Temi: Vetrata's icon set](ESP-55-temi-vetrata-icone.md) | Fable 5.2 · medium | L | specified · riletta in modo adversariale il 2026-12-06: 9 rilievi, 0 decisioni |
| 56 | [Temi: Gettone, from Retro Arcade](ESP-56-temi-gettone.md) | Opus 5.5 · medium | M | specified · riletta in modo adversariale il 2026-12-06: 17 rilievi, 1 decisione |
| 57 | [Temi: Gettone's icon set](ESP-57-temi-gettone-icone.md) | Fable 5.2 · medium | L | specified · riletta in modo adversariale il 2026-12-06: 10 rilievi, 0 decisioni |
| 58 | [Temi: Tramonto, from Solar Dusk](ESP-58-temi-tramonto.md) | Opus 5.5 · medium | M | specified · riletta in modo adversariale il 2026-12-06: 16 rilievi, 3 decisioni |
| 59 | [Temi: Tramonto's icon set](ESP-59-temi-tramonto-icone.md) | Fable 5.2 · medium | L | specified · riletta in modo adversariale il 2026-12-06: 11 rilievi, 0 decisioni |
| 60 | [Temi: Mastro, a new costume](ESP-60-temi-mastro.md) | Opus 5.5 · medium | M | specified · riletta in modo adversariale il 2026-12-06: 15 rilievi, 1 decisione |
| 61 | [Temi: Mastro's icon set](ESP-61-temi-mastro-icone.md) | Fable 5.2 · medium | L | specified · riletta in modo adversariale il 2026-12-06: 12 rilievi, 0 decisioni |
| 62 | [Temi: Notturno, from Midnight Bloom](ESP-62-temi-notturno.md) | Opus 5.5 · medium | M | specified · riletta in modo adversariale il 2026-12-06: 15 rilievi, 1 decisione |
| 63 | [Temi: Notturno's icon set](ESP-63-temi-notturno-icone.md) | Fable 5.2 · medium | L | specified · riletta in modo adversariale il 2026-12-06: 12 rilievi, 0 decisioni |
| 64 | [Temi: Neon, from Cyberpunk](ESP-64-temi-neon.md) | Opus 5.5 · medium | M | specified · riletta in modo adversariale il 2026-12-06: 11 rilievi, 0 decisioni |
| 65 | [Temi: Neon's icon set](ESP-65-temi-neon-icone.md) | Fable 5.2 · medium | L | specified · riletta in modo adversariale il 2026-12-06: 7 rilievi, 0 decisioni |
| 66 | [Temi: Déco, a new costume](ESP-66-temi-deco.md) | Opus 5.5 · medium | M | specified · riletta in modo adversariale il 2026-12-06: 12 rilievi, 1 decisione |
| 67 | [Temi: Déco's icon set](ESP-67-temi-deco-icone.md) | Fable 5.2 · medium | L | specified · riletta in modo adversariale il 2026-12-06: 10 rilievi, 0 decisioni |
| 68 | [Temi: the seasonal layer, and Natale](ESP-68-temi-strato-di-stagione-natale.md) | Opus 5.5 · medium | L | specified · riletta in modo adversariale il 2026-12-06: 17 rilievi, 0 decisioni |
| 69 | [Temi: the seasonal layer Estate](ESP-69-temi-strato-di-stagione-estate.md) | Sonnet 5.5 · medium | M | specified · riletta in modo adversariale il 2026-12-06: 8 rilievi, 0 decisioni |
| 70 | [Temi: «Cambia tema ogni mese»](ESP-70-temi-cambia-tema-ogni-mese.md) | Opus 5.5 · medium | M | specified · riletta in modo adversariale il 2026-12-06: 10 rilievi, 0 decisioni |
| 71 | [The README's screenshots](ESP-71-screenshot-del-readme.md) — **runs last** | Opus 5.5 · medium | L | specified · riletta in modo adversariale il 2026-12-06: 13 rilievi, 0 decisioni |

01–08 and 22 are merged too, before 2026-12-17: their rows left under the rule of then.

The costume specs carry their code as attachments in [costumi/](costumi/) (`<id>.css.txt`, `<id>.tsx.txt`,
`<id>.piece.ts.txt`, and `costumeYear.ts.txt`: the `.txt` keeps them out of `tsc`, the linter and `knip`) and
their approved comps in [comp/](comp/) (`NN-<nome>-panoramica.html`, `NN-<nome>-tavola.html`; the layers'
`13-natale-*`, `14-estate-*`). Both folders leave with the series.

## 7. Shared contracts (name, signature, file — as this section states them, in every spec that reads them)

| # | Contract | File | Created · read by |
| --- | --- | --- | --- |
| C1 | The overview payload's `flags`: `assetDocCount`, `instrumentDocCount`, `instrumentHeldCount`, `snapshotCount`, `hasExpenses` | `types/dashboardOverview.ts`, `lib/services/dashboardOverviewService.ts` | 01 · 02, 03 |
| C2 | `resolvePrimiPassi(flags: PrimiPassiFlags \| null \| undefined): PrimiPassi \| null`; `shouldShowPrimiPassi(v: PrimiPassiVisibility): boolean`; `PrimiPassi`, `PrimoPasso`, `PrimiPassiFlags`, `PrimiPassiVisibility`, `PrimoPassoId`, `PrimoPassoState`, `PRIMI_PASSI_AUTO_END_SNAPSHOTS = 3` | `lib/utils/primiPassi.ts` | 01 · 02, 03, 36 |
| C3 | `PRIMI_PASSI_ROUTE`, `PRIMO_PASSO_LABEL`, `PRIMO_PASSO_STATE_LABEL` and the path's sentences; extended by 03 (`PRIMI_PASSI_EYEBROW`, `PRIMI_PASSI_HIDE`, `describePrimiPassiAside`, `describePrimiPassiReading`, `describePrimiPassiAction`; the eyebrow, the toast (`PRIMI_PASSI_HIDE_FAILED`) and the aside defined in `lib/utils/primiPassiRow.ts`, the eyebrow and the aside re-exported, so the Panoramica's static code reads them without the path's sentences). 03 also writes `UserPreferences.primiPassiHidden` and `useUserPreferences(userId: string \| undefined, enabled: boolean)`, the type 68 and 70 extend | `lib/utils/primiPassiNarrative.ts`, `lib/hooks/useUserPreferences.ts` | 02 · 03 |
| C4 | `buildBudgetReview(input: BudgetReviewInput): BudgetReview`; `budgetReviewYear`, `budgetReviewWindow`, `isBudgetReviewInvited(todayIso, reviewedYear)`; `getItalyYearBoundsUtc(year)` | `lib/utils/budgetReview.ts` (the three calendar names re-exported from `lib/utils/budgetReviewWindow.ts` since 2026-12-17), `lib/utils/dateHelpers.ts` | 05 · 06, 07, 08, 09 |
| C5 | `applyBudgetReviewProposal(config, write: BudgetReviewWrite): BudgetReviewApplyResult`; `ceilingNeededFor(items, overallMonthlyAmount)` | `lib/utils/budgetReviewApply.ts` | 05 · 08 |
| C6 | The review's sentences: `describeBudgetReviewMove`, `…Reason`, `…NewReason`, `…Ceiling`, `…Verdict`, `…Closing`, `…TooEarly`; extended by 08 (two sentences) and 09 (`describeBudgetReviewInvite`, `describeBudgetReviewEmailLine`) | `lib/utils/budgetNarrative.ts` | 05 · 07, 08, 09 |
| C7 | `queryKeys.budgetConfig.byOwner`, `budgetConfigQueryOptions(ownerId)`, `useBudgetConfigQuery(ownerId, enabled?)`; `BudgetConfig.reviewedYear` | `lib/hooks/useBudgetConfigQuery.ts`, `types/budget.ts` | 06 · 08, 09 |
| C8 | `fetchBudgetReviewInput(ownerUid, year): Promise<BudgetReviewInput>`; `markBudgetReviewed(ownerUid, year)` | `lib/server/budgetReviewService.ts` | 06 · 07 |
| C9 | `AssistantMode` `'budget_review'`, `AssistantBudgetReview`, `AssistantBudgetReviewCard`; `buildBudgetReviewTable(review, comments)`, `keepBudgetReviewComment(text, proposal, year)`; extended by 08 (`AssistantProposalState.amount`, the outcome key `budget:N`) | `types/assistant.ts`, `lib/utils/budgetReviewAnswer.ts` | 07 · 08, 09 |
| C10 | `BUDGET_REVIEW_HREF`, `budgetReviewPrompt(year)`, `budgetReviewRoute(year)`, `hasExpenseBudget(items)` | `lib/utils/budgetReviewInvite.ts` | 09 |
| C11 | `detectMonthShocks(input: MonthShockInput): MonthShockResult` (the input takes the whole ledger, `transactions`, since 2026-12-19); the `SHOCK_*` thresholds; `median(values)`; the Driver's meter gains `marketByAsset`; extended by 11 (`purchases: MonthPurchase[]`, `isMarketMeasured`, `isRestRead`, `rowsShift` in the result) | `lib/utils/monthShock.ts`, `lib/utils/median.ts`, `lib/utils/growthDrivers.ts` | 10 · 11 |
| C12 | `describeShockHeadline`, `describeShockClause`, `describeShockDetail`, `describeShockAlso`, `describeShockMonth`; extended by 11 (`describeMarketFact`, `describeMarketFactSource`, `describeShockAlso(shocks, purchases)`) | `lib/utils/monthNoteNarrative.ts` | 10 · 11, 12 |
| C13 | `MonthNote` (with `marketFactPending?`, the cron's own: never shown, and an edit or a removal stops it), `MonthNoteMarketFact` | `types/monthNote.ts` | 11 · 12, 13, 14 |
| C14 | `monthNoteRef(userId, periodKey)`, `readMonthNote`, `writeMonthNote(note, periodKey)`, `settleMarketFact`, `withdrawMonthNote`; the store `monthNotes/{uid}/months/{period}`; and, since 12, the three writes of a person (`editMonthNote`, `removeMonthNote`, `restoreMonthNote`, `MonthNoteNotFoundError`) | `lib/server/monthNoteStore.ts` | 11 · 12 |
| C15 | `formatMonthShockForPrompt`, `formatMarketFactRequest`, `readMonthNoteProse(raw, names)`, `namesIn`, `readMarketFactText`, `readMarketFactAnswer`, `marketFactDirection`, `newsDomainOf` | `lib/utils/monthNoteText.ts` | 11 |
| C16 | `MonthNoteView` (with `origin`), `toMonthNoteView`, `visibleMonthNotes`, `monthNoteViewOf(views, year, month)`, `monthNoteEditSeed(note)`, `isMonthNotesShown(isDemo, flag?)`; `describeMonthNoteName(view: Pick<MonthNoteView, 'origin' \| 'period'>)`, `describeMonthNotesEyebrow(count)`; `MONTH_NOTE_EDIT_MAX_CHARS = 600`, `applyMonthNoteEdit`, `applyMonthNoteRemoval` | `lib/utils/monthNoteView.ts` | 12 · 13, 14 |
| C17 | `useMonthNotes(ownerId, shown)`, `useMonthNoteActions(ownerId, uid): MonthNoteActions`; a write patches the cached list, then invalidates; a refused one invalidates alone | `lib/hooks/useMonthNotes.ts` | 12 · 13, 14 |
| C18 | `MonthNoteDialog` (one `ResponsiveModal`, the reading and the edit; it keeps the last view it was given, and stays open while a write is in flight: `ResponsiveModal`'s `dismissible`) | `components/month-notes/MonthNoteDialog.tsx` | 12 · 13, 14, 28 |
| C19 | `stripCellSpans(figures: readonly StripFigure[]): StripSpan[]`, `minStripSpan(figure)` | `lib/utils/verdictStrip.ts` | 15 · 16 |
| C20 | `verdictHeight` in `CEILING_METRICS`, zero tolerance, on the 63 entries | `scripts/mobileCensus.mjs`, `lib/utils/mobileBudget.ts` | 15 · 16…20 |
| C21 | «Il perché» for the visit: `nextSectionsForAll(known, open)`, `resolveOpenSections` with `restId` never remembered; as built the rest is a state of the hook, a stored `perche` of before is ignored. Since 18 the option `restOnPhoneOnly`: from 768 `collapse(restId)` is `undefined` and the sentence whole | `lib/utils/mobileSections.ts`, `lib/hooks/useMobileSections.ts` | 15 · 19 |
| C22 | `composeClosedVerdict(verdict: PageVerdictModel, strip: readonly StripFigure[]): PageVerdictModel`; `closedVerdictViolations(model, strip): ClosedVerdictViolation[]`; `LEAD_MAX_CHARS = 160`, `BINDING_LINE_MAX_CHARS = 90`, `BINDING_LINE_MAX_FIGURES = 2`; extended by 19 (`plainLength` exported). Every stage that draws a verdict before the page's own reads draws the composed one. As built: a page whose strip stands beside an EMPTY STATE's instruction (nothing to rank or compare yet, though rows may exist: how to begin) does not compose it (`hasMovedMonth` on Hall of Fame; The First-Screen Rule keeps it whole); a measured absence (the page has its data, one figure cannot be measured) is composed. The Panoramica too: not composed with `nothingRecorded`. Since 17 a cell stands for ONE figure of the first sentence: a second subject's equal figure is new. Since 18 `cutOnlyWhenLong(verdict)`, called by a builder with no strip, and by Storico without a last year (decision 162): the cut dropped while the paragraph fits 160 characters | `lib/utils/closedVerdict.ts` | 16 · 17, 18, 19, 20, 31, 32, 33, 36 |
| C23 | `PageVerdictModel.bindingLine?: Narrative`; `SplitVerdict.bindingLine` | `lib/utils/narrative.ts` | 16 · 17, 18 |
| C24 | The registry: `CONTRACT_CHECKED`, `CONTRACT_EXEMPT` (the pending list and its ceiling gone on 2026-12-24); its scan of the pages: in a file that holds `<VerdictStrip figures=` the text `composeClosedVerdict(` is present and the `PageVerdict`/`OverviewVerdict` that draws the strip takes `verdict={closedVerdict}` or `verdict={composeClosedVerdict(…)}`. A page whose first screen is composed by a pure module names it in `COMPOSED_BY` (2026-12-29: the function it calls, its module, the test that asserts the contract), as Analisi does; the model it hands over is still named `closedVerdict` | `__tests__/closedVerdictRegistry.test.ts` | 16 · 17, 18, 19, 20, 32, 33, 36 |
| C25 | `describeSalesBindingLine(sales, split?): Narrative \| null`; `describeOrphansBindingLine(orphans): Narrative \| null` | `lib/utils/salesNarrative.ts`, `lib/utils/allocazioneNarrative.ts` | 17 |
| C26 | `PageVerdictModel.titleOnlyRestLabel?: string` (read by the composer alone); `staysWhole?: boolean` (read by the composer and its checker, decision 164); `restLabelOf(parts): string \| null`. As built: Analisi names every part behind the tap («le spese, le categorie e il fuori scala»), not the spending alone | `lib/utils/narrative.ts`, `lib/utils/closedVerdict.ts` | 20 |
| C27 | **The after is measured with the photograph's script**: the MOST RECENT `misura.mjs` under `perf/misure/` copied into a new folder `perf/misure/<date>-<commit>/`, the same profiles, scenarios and three runs; a spec's bound is read on the median. A spec that needs an option adds it to its copy, which the next one copies: `--summary=stale\|fresh` (in the copy since 2026-12-29; the wait for `skeletonGone` is in the copy since 2026-12-28), the scenario `ritorno` with `--record-age-h=` (in the copy since 2026-12-30), 36 `--wait-active-cookie` and the class `session` for `/api/auth/session` in `classify` (in the copy since 2026-12-30) (as `scripts/perfBenchmark.mjs`: otherwise the API count grows by one or two a document), 37 the scenario `navigazione`. Each session adds its row to `doc/guide/velocita.md` § «Le sessioni della velocità», the section 22 creates | `perf/misure/2026-12-05-a17ae44d/misura.mjs` | the planning session · 22…37 |
| C28 | The Firebase module in two: `lib/firebase/auth.ts` (app + Auth), `lib/firebase/config.ts` (Firestore, importing the first); `staticRouteTo(target: string, entry: string): string[] \| null`. `staticFilesOf(entry: string): string[]` beside it. What the root needs of Firestore is reached only through `import()` in a module-level loader — `loadUserPreferences()` in the theme's context, `loadUserRecords()` (the name only: since the same day the server writes the record, `lib/server/registration.ts`), `loadAccountAccess()`, the Panoramica's `loadHallOfFame()` — held by `__tests__/firestoreOffTheRoot.test.ts`. **A field synced from `userPreferences` gives way to a choice made while the sync was on its way** (`pickedDuringSync`: the setter raises it, the sync reads it; one guard per field, `seasonalLayer` and `monthlyTheme` included) and to a change of user (`syncedUid.current !== uid`), and every sync and save has its `.catch` | `lib/firebase/`, `__tests__/staticImportGraph.ts`, `contexts/ColorThemeContext.tsx` | 23 · 24, 25, 27, 28, 29, 35, 68, 70 |
| C29 | «A dialog on demand»: ONE lazy module per page, `lazy<Area><What>.tsx` (`lazyAssetDialogs`, `lazyExpenseDialogs`, `lazySettingsTabs`, `lazyHallOfFameDialogs`, `lazyHistoryDialogs`, `lazyAssistantDialogs`), exporting each `Lazy…` and the list the page preloads; **the page's dialogs sit behind one `import()` target** (Storico's PDF dialog apart, since 2026-12-26) (an `export … from` module, `assetDialogs.ts`, `expenseDialogs.ts`; Impostazioni's TABS are the exception since 2026-12-26, five targets: one put two routes over their ceiling); the rule's walker, by what a page must not reach | `components/<area>/lazy<Area><What>.tsx`, `__tests__/lazyDialogs.test.ts`, `e2e/bundle.lazy.spec.ts` | 25 · 26, 27, 28, 29 |
| C30 | `useOpenedOnce(open: boolean): boolean` | `components/ui/lazy-component.tsx` | 26 · 28, 29 |
| C31 | «A plot on demand keeps the tile»: the plot in a `…Plot.tsx` of its own (FIRE's keep their names, `FIREProjectionChart`, `FireFanChart`; the two Dettaglio are `StoricoDettaglioBody`, `FireDettaglioBody`) behind the page's `lazy…Plots.tsx` and its one `import()` target (`historyPlots.ts`, `firePlots.ts`), `PlotPlaceholder()`, `ReferenceDot` through the one door; Storico's plot carries 14's `EvolutionNoteMarker` whole | `components/ui/lazy-component.tsx` (`PlotPlaceholder`), `components/ui/charts/recharts.ts` (`ReferenceDot`), each page's `…Plot.tsx` | 29 · 32, 40 |
| C32 | «A page summary»: `PageSummaryKind`, `PAGE_SUMMARY_KINDS` (constants, client and server), `StoredPageSummary<Payload>`, `isPageSummaryStale(summary, kind, now)`, `readPageSummary`, `persistPageSummaryAfterResponse`, `markPageSummariesStale(kinds, userId, reason)`; the server's reads (`getAllExpensesForUser`, `getExpensesBetween(userId, start, end)`); the first screen composed by ONE pure module the page and the server both call (`composeStoricoFirstScreen`, 33's `composeAnalisiFirstScreen`, `composeOverviewFirstScreen` of `lib/utils/overviewFirstScreen.ts` since 2026-12-30), its verdict the composed one (C22); `VerdictStrip` with `onOpen` optional; `settingsAffectPageSummaries` (was `settingsAffectDashboardOverview`); `TileGridSkeleton`'s `silent` for every placeholder of a stage but one; the stage on the page's own tree, its placeholders under a `key` where the page puts its cells in the same place (Storico; not Analisi), the page's dialogs mounted in every branch; `settleAll` + `finally` for a writer of several batches; the page's dialogs on a key that carries the account; the hook's answer forgotten with the view (`gcTime` 0); a period or an entity picked during the stage kept (`PageVerdict`'s `pending`, `pendingTarget`); the stage held until EVERY read is in. **Introduced on 2026-12-29** | `lib/services/pageSummaryKinds.ts`, `lib/server/materializedSummary.ts`, `lib/server/pageSummaryReads.ts`, `components/ui/verdict-strip.tsx` | 32 · 33, 36 |
| C33 | `PERSIST_CACHE_MAX_AGE_MS` (7 days), `isWithinRetention(dataUpdatedAt, now)`, `shouldPersistQuery(candidate, family, now, demoUid?)`, `pruneExpiredQueries(client, now)`, `deserializePersistedClient(text, now)`; `useModelPortfolio(ownerId, { readSince })`; `overviewDay(updatedAt, now)` = the day of the overview's figures, `overviewMonthWords(updatedAt, now)` = how a surface names their month and year; the E2E helper `agePersistedRecord(page, ms)`. **Introduced on 2026-12-30** | `lib/constants/persistCache.ts`, `lib/query/queryPersister.ts`, `lib/hooks/useModelPortfolio.ts`, `lib/utils/overviewDay.ts`, `e2e/persistedCache.ts` | 34 · 36 |
| C34 | `whenIdle(run: () => void): () => void` (moved out of `usePreloadWhenIdle`; the returned function cancels) | `lib/utils/whenIdle.ts` | 35 |
| C35 | The session: `SESSION_COOKIE_NAME`, `sessionLifetimeMs(isDemo)`, `isServerSessionEnabled(flag?)`, `readServerSession(cookieValue, { checkRevoked? })`, `mintServerSession(idToken)`, `syncServerSession(user, now?)`, `clearServerSession()` — the last call wins, per document: a removal aborts a sync on its way, a sync waits for a removal. **Introduced on 2026-12-30**. **A route handler authenticates with the Bearer token, never with the cookie** | `lib/utils/serverSession.ts`, `lib/server/session.ts`, `lib/utils/serverSessionClient.ts`, `app/api/auth/session/route.ts` | 35 · 36 |
| C36 | «A page with the user's figures in its HTML»: its three guards (the session's uid equals the viewer half of `ACTIVE_ACCOUNT_COOKIE_NAME`; `canAccessAccount(uid, ownerUserId)`; the answer `private, no-store`); `isSeededRoute(pathname)`; `resolveSeedStage(input): SeedStage` (with `hasShownPage`: a page on screen never goes back to the stage, decision 145); `shouldWriteSeed`; `PageVerdict`'s `restHeld`. The Panoramica's body is `PanoramicaPage({ fromStage?, openedAt? })` beside `PanoramicaSeedStage`; the route group `app/dashboard/(panoramica)/` mounts it in `layout.tsx` through `PanoramicaGate`, `page.tsx` and `loading.tsx` render `PanoramicaSeedCarrier`. **Introduced on 2026-12-30** | `lib/utils/panoramicaSeed.ts`, `lib/server/panoramicaSeed.ts`, `lib/server/apiAuth.ts`, `lib/utils/seededRoutes.ts`, `components/dashboard/overview/{PanoramicaPage,PanoramicaClient}.tsx` | 36 · 40, 41, 52 |
| C37 | The served routes of `perf:budget`: `"served": ["/dashboard"]` and `--serve-url=`. Since 2026-12-30 the budget's command is `npm run perf:serve`, then `npm run perf:budget -- --dist=.next-perf --serve-url=http://localhost:3200` (rule 8) | `perf/budget.json`, `scripts/perfBudget.mts` | 36 · 37…70 |
| C38 | `isShellPrefetchReady(): boolean`, `markShellPrefetchReady(): void`, `subscribeShellPrefetch(listener: () => void): () => void`; `ShellPrefetchGate` | `lib/utils/shellPrefetch.ts`, `components/layout/ShellPrefetchGate.tsx` | 37 |
| C39 | «A costume on demand»: `CostumeParts` (`{ emblems }`, extended by 40 with `chart?` and by 41 with `piece?`, `empty?`, `wait?`), the default export of `components/costumes/<id>.tsx`; `createCostumeStore(loaders)`, `loadCostume(theme)`, `useCostumeParts()`, `COSTUME_LOADER_THEMES`; `COSTUME_PAINT`, `chartPaint(slot)`, `paintAt(paint, percent)`; `EmblemArt`, `CostumeEmblems`, `resolveEmblem(parts, page)`; `COSTUME_BUTTON_RADIUS_CLASS`; the E2E helpers `Costume` (= `ColorTheme`), `costumeFaceOf(page, selector?)`, `firstFamily`, `rowOf(table, costume)`, `expectPills`, `expectEmblem` and the hand-keyed `PILL`, `HEADING_CASE`, `TILE_IMAGE`, `EMBLEMS` (a new costume adds its row to each, beside the specs' own tables). **The scope's properties**: every costume declares each of them on both faces and each is `initial` outside a costume — 44 after 39 (`--costume-control-button-radius` among them, decision 139), 59 after 40, 60 after 41 (`--costume-piece-height`), 63 after 42 | `lib/constants/themeCostume.ts`, `lib/constants/costumeButtonRadius.ts`, `contexts/ColorThemeContext.tsx`, `components/ui/theme-costume.tsx`, `app/globals.css`, `e2e/themeCostume.ts` | 39 · 40…70 |
| C40 | The charts' dress: `CostumeChart` (the hero curve's parts), `CHART_TIP_DRESS`, `CHART_TIP_SHELL_DRESS`, `CHART_TIP_HOVER_DRESS`, `CHART_TIP_CARD_DRESS`, `HERO_POINT_MARKS_MAX = 24`; `heroCurveDressOf(chart)` (what the two pages hand to the tile: the drawing's code is fetched only when a costume has some); `ringFigureClearsOrnament(size, chars)` and `data-ring-ornament="off"` (the ring's ornament whole or absent: «off» from seven characters: the bound is 62 % of the radius, where the costumes begin to draw, owner 2027-01-01); no `url(#` in a scope block. **Introduced on 2027-01-01** | `components/ui/charts/chartTip.ts`, `lib/constants/themeCostume.ts`, `components/dashboard/lazyHeroCurveDress.tsx`, `lib/utils/ringChart.ts`; the Sankey's `SANKEY_TOKEN` (`lib/constants/sankeyColors.ts`, was `SANKEY_COSTUME_TOKEN`) and `sankeyTypePalette(hex)` (`lib/utils/cashflowSankey.ts`, was `costumeSankeyPalette`) | 40 · 44…66 |
| C41 | The piece and the two drawings: `ThemeCostume { piece: CostumePieceMeta \| null, emptyArt, waitArt }`; `CostumePieceMeta { height }`, extended by 52 (`needs?: 'goals'`); `CostumePieceProps { overview, words }` (`words`: how the page names the month and the year of its figures; a piece that names them takes them from here or from the payload itself (`freshness`, or its monthly series), never from the clock, and a test that mounts a piece passes `words`), `CostumePieceSlot` (≥ 1440 only) with `COSTUME_PIECE_SLOT_CLASS` and `--costume-piece-height`; `hasCostumePiece(overview)` and `selectResourceBar` in a module of their own; `CostumeHand`, `EMPTY_ART_SIZE = 64`, `CostumeEmptyArt`, `WAIT_ART_BOX` (176 × 46), `CostumeWaitArt` (exactly five steps). A piece reads the overview payload; Neon's also reads the daily archive. **A costume's module imports neither `components/ui/tile.tsx` (the eyebrow's class is `lib/constants/tileEyebrow.ts`) nor `overviewSummary.ts`, a `*Narrative.ts` or a service**: its chunk is fetched on every page (`__tests__/costumePiece.test.ts`). `watchPiece` (`e2e/themeCostume.ts`) reads the piece's place at every frame from the document's first; `layoutShiftSince` holds after the chunk's release. **Introduced on 2027-01-01** | `lib/constants/colorTheme.ts`, `lib/constants/themeCostume.ts`, `lib/utils/costumePiece.ts`, `components/dashboard/overview/CostumePieceSlot.tsx` | 41 · 44…66 |
| C42 | The icons' hand: `--costume-icon-stroke`, `-cap`, `-join`; `NavItem.emblem`, `settingsNavItem`, `NavGlyph` (a module of its own); the gate K8 (the accent — and `--primary` where the costume's module paints with it — at 3:1 on `--sidebar`, `--sidebar-accent`, `--popover` and `--accent`; it binds a costume with page emblems of its own whose module names `COSTUME_PAINT.accent` or `.primary`, and its expected list of held costumes is updated by each such spec) | `lib/constants/navigation.ts`, `components/layout/NavGlyph.tsx`, `lib/constants/themeCostume.ts`, `app/globals.css`, `__tests__/themeCostumeContrast.test.ts` | 42 · 44…67 |
| C43 | The icon door: `components/icons/` (one client module per icon, a barrel, `sideEffects: false`), `costumeIcon(name, Lucide)` under lucide's canonical name; the glyph store `components/icons/glyphStore.ts` (`setActiveIconSet(set)`, `useCostumeGlyph(name)`, `CostumeScopeContext`); `CostumeIconSet { hand, glyphs }`, `CostumeGlyph`, the set in `components/costumes/<id>.icons.ts`, its store built with `createCostumeStore` (C39); `unknownGlyphNames(set, doorNames)`, `COSTUME_ICON_THEMES`; `npm run icons:sheet -- <theme>`. Amended by 57: `hand.shapeRendering?`, `still?: readonly string[]`, `useCostumeGlyph` returns `{ hand, glyph, still }` | `components/icons/`, `lib/constants/themeCostume.ts`, `contexts/ColorThemeContext.tsx` | 43 · the odd specs 45…67 |
| C44 | `selectCostumeYear(overview): CostumeYear \| null`, `CostumeYearMonth`, `YEAR_MONTH_LABELS` | `lib/utils/costumeYear.ts` | 44 · 48, 54, 56 |
| C45 | The seasonal layer: `SEASONS`, `Season`, `SEASON_MONTH`, `SEASON_ATTRIBUTE` (`data-season`), `SEASON_STORAGE_KEY`, `SEASON_DEFAULT_ON` (off on an emulator build), `italyMonthOf(date)`, `seasonOfMonth`, `isSeasonEnabled`, `resolveSeason`, `buildSeasonInitScript` (in `<head>` after the theme's script and before the install's capture); `SeasonParts { Swag, Side }`, `SEASON_SWAGS`; `loadSeason`, `useSeasonParts()`, the context's `season`, `seasonEnabled`, `setSeasonEnabled` (70 keeps the three); `UserPreferences.seasonalLayer`, written through `loadUserPreferences()` (C28); the section «Season layer» of the root CSS; the E2E helper `wearSeason(page, uid, instant)`; the guide `doc/guide/temi-stagioni.md` | `lib/constants/colorTheme.ts`, `lib/constants/themeCostume.ts`, `contexts/ColorThemeContext.tsx`, `components/layout/SeasonLayer.tsx`, `components/seasons/<name>.tsx`, `e2e/seasonLayer.ts` | 68 · 69, 70 |
| C46 | The theme worn: the context's `colorTheme` (worn), `pickedTheme`, `themeMonth`, `setMonthlyTheme`; `MONTHLY_THEMES`, `MONTHLY_THEME_STORAGE_KEY`, `monthlyThemeOf(month)`, `resolveColorTheme(picked, month)`; `buildColorThemeInitScript(attributeThemes, costumeThemes, monthlyThemes)`; `UserPreferences.monthlyTheme`, written through `loadUserPreferences()` (C28) | `lib/constants/colorTheme.ts`, `contexts/ColorThemeContext.tsx`, `lib/services/userPreferencesService.ts` | 70 · 71 |
| C47 | The screenshots: `SHOTS`, `THEME_SHOTS`, `renderReadmeBlock()`; the fixture `vetrina@example.com` (`showcase-user`) and its story; `npm run screenshots` | `scripts/screenshotsManifest.ts`, `scripts/showcaseStory.ts`, `scripts/seedShowcase.mts`, `scripts/screenshots.mts` | 71 |

## 8. The rules that bind every spec

1. **A spec is only a development instruction.** The session that implements it follows it as written; a doubt it
   cannot settle from the spec and this index is asked to the owner at once (AskUserQuestion), never left in code,
   documents or summary.
2. **The series' labels never enter the code**: no «ESP-07», no «C22», no «decision 26» in a comment, a test name
   or a commit body's code reference.
3. **Line numbers are dated**: every `file:line` is @ a17ae44d; a later spec moves them. The function's name is the
   anchor, the line a hint.
4. **Nothing of the owner's data in a tracked file nor on GitHub** (WORKFLOW.md rule 6; the repository is public):
   invented round figures, mocks and screenshots on the fixtures, never on the mirror. The owner's reference machine
   is never named.
5. **A probe that spends runs only with the owner's yes, each time**: the real model, a real email, a paid service.
   No committed test calls the real model.
6. **A spec that uses a model says which** (`lib/constants/aiModels.ts`), what a call costs, what it does in the demo
   and with `NEXT_PUBLIC_ASSISTANT_AI_ENABLED` off; the numbers are computed by code, the model writes the words.
7. **No dependency upgrade inside a spec** (WORKFLOW.md rule 8), and never `npm audit fix`.
8. **Budgets**: `npm run perf:budget`; `npm run mobile:census` then `npm run mobile:budget` on the same build — a
   change to what a composed page shows first closes on both green. The census runs only from day 5 to the
   second-to-last day of the month; `npm run mobile:budget -- --tighten` runs only on the reference machine, after
   the owner's yes. A ceiling is lowered only with a measure. Since 2026-12-30 the weight budget reads a served
   route too (C37): `npm run perf:serve`, then `npm run perf:budget -- --dist=.next-perf
   --serve-url=http://localhost:3200`. A spec's «≤ N KB» is its estimate: the ceilings follow
   `doc/guide/velocita.md` § Il ratchet e il tetto alzato (up to 1 KB gz a ceiling rises unasked, with `raisedBy` and its row in
   the register; beyond, the session stops).
9. **Tests**: Vitest green twice, under `TZ=Europe/Rome` and under `TZ=UTC`; every test of a spec's § 6 is seen
   red once with its mutation; date fixtures at noon.
10. **Documents**: tracked documents in English (Italian for quoted UI text, page names, the owner's words, the
    prompt). CLAUDE.md stays an index; while the series runs it may pass 20.000 characters (decision 113): every
    session counts its length in characters with `node` and writes it in its summary, and the last spec
    brings it back under. DESIGN.md is amended by hand, before/after, never regenerated. A change the user sees
    gets one line prepended to `Draft Release Temp.md` (WORKFLOW.md), in the user's words.
11. **Every deferral has an heir**: a later spec by number, or the named guide's § Per-page blind spots.
12. **No GitHub issue or milestone for the series** (decision 4).
13. **The cycle** (2026-12-17): one session per spec, `/implementa`. It implements the spec, verifies it, has it read by
    agents that did not write it, moves its rules, files and blind spots into the guides and deletes it, all in one
    commit on the owner's one «ok»; the session after implements the following spec. The last spec deletes the
    folder. The three sessions of § 5 that split a guide run between two implementations.
14. **`develop` → `main` after EVERY spec** (decision 3): once a spec is merged into `develop`, the session opens and merges the
    PR `develop` → `main` on the owner's yes that names `main` (2026-12-22, WORKFLOW.md § 3). The checks on the owner's production account follow that merge; until they are done they stay in
    the spec's row of § 6.
15. **Velocità** (the owner's rules of point 2): measure before touching; a ceiling goes down only with a measure;
    every spec carries its before (the photograph), its expected after and its bound, and measures the after
    with the same script (C27). A move whose after is under the threshold of § 11 is not committed: its two
    numbers go to § 11's table («misurata, scartata»), and the owner decides whether the measure alone is kept; a
    spec discarded whole follows decision 146.
16. **A spec never points into another spec**: a merged spec's file is deleted, so what an earlier spec built is
    named by its code (the function, the file), by its contract in § 7 or by the guide it wrote —
    never by «ESP-NN § x».
17. **A phone composition is captured at 390 × 844**, before and after, beside the desktop: the owner's phone cannot
    reach emulators bound to `127.0.0.1`, and sees the spec in production after the merge (rule 14).
18. **A drawing is judged before it is kept** (WORKFLOW.md § 3, owner 2027-01-02): every spec that brings art — a
    costume whole (44–66 even), its icon set (45–67), the seasons (68, 69) — shows the owner the sheet and names what
    reads badly with alternatives, even where the spec says the drawing is copied as it is.
19. **K8's held list** (`themeCostumeContrast`, 2027-01-02): a costume that shows a second tone in the navigation
    adds two entries to the case's expected list, `<id> · light` and `<id> · dark`.
20. **The toasts** (decision 176): every costume-whole spec from the 44 on says how its toasts look and proves it.

## 9. The specs still to implement, and how a spec is closed

Live specs: 43–71; a merged spec leaves this line. The adversarial reading of all of them together passed on
2026-12-06: 896 findings accepted on the 71 specs and 33 decisions of the owner (113–145), each written into its spec and
into § 3.

Beside the steps of `/implementa`, closing a spec of this series means (2026-12-17, from the retirement prompt that
served ESP-01…09 and 22; `git log -- doc/esperienza/`):

- **its state lives in** the row of § 6, the line above, § 7 where a contract was born different (and every live spec
  that reads it), § 11 for a discarded move, and CLAUDE.md «Latest»; § 4 and § 5 stay while the index lives;
- **the contracts C1–C47 are searched only in the files of the spec's commit**: in the rest of the repository those
  letters are SVG paths and test names older than the series;
- **a Firestore rule is published by hand**, the additive one before the deploy of the code (`npx firebase deploy --only
  firestore:rules`; ESP-11 carried one, with the fifth cron of `vercel.json`), the one that asks for more after it, once
  whoever is already signed in satisfies it (ESP-23, SETUP.md → Step 5c); a new cron is written in four places
  (`doc/guide/server.md`);
- **a rollback flag on in production** (`NEXT_PUBLIC_SERVER_SESSION=false` for 35 and 36,
  `NEXT_PUBLIC_PERSIST_QUERIES=false` for 34) means the spec is not in service: its row of § 6 says so;
- **the timings of a Velocità spec** (23–37) are measured once, by the session that implements it, into
  `perf/misure/<date>-<commit>/` and `doc/guide/velocita.md`;
- **after 20 and after 43** the next session is not a spec: it splits a guide (§ 5);
- **the day of the last spec**, the decisions, contracts and rules still true go to the guides, `perf/misure/` stays,
  `comp/` and `costumi/` leave with the folder, and `doc/guide/collaudo.md` adds it to the closed series.

## 10. What NOT to do (decided on 2026-12-05)

- **Do not build a tour, a draft or an executor for Primi passi**: doors on the existing dialogs (decision 5).
- **Do not make the target allocation a step** (decision 6).
- **Do not start the budget review from the server**: no cron, no thread created for the user (decision 29); do
  not let the model compute an amount (decision 26); do not delete a budget in a review (decision 31).
- **Do not let the AI's note state a cause**: «È il mese in cui …» is a coincidence, with its source or not at all
  (decisions 56, 57); do not write a note in the demo or with the AI off (decision 50); do not add a per-account
  switch; do not open the manual command to a deployment (decision 125).
- **Do not shrink the verdict's headline** (decision 20), and do not let a builder read the strip: the page
  composes (`composeClosedVerdict`).
- **Do not register a service worker or cache offline** (decision 41); do not touch the sign-in (decision 43);
  do not show an install banner or call the browser's prompt before a press (decision 75); no `viewport-fit`.
- **Do not let an API route accept the session cookie**: the Bearer token is the identity of every route
  (decision 64); no `proxy.ts`; no `cacheComponents`, no partial prerendering.
- **Do not put a user's figures in the HTML of any page but Panoramica** (decision 70), and never in a response
  a cache may keep.
- **Do not add a server summary** beyond Storico and Analisi (decision 65).
- **Do not lower or raise a ceiling without a measure**; do not `--tighten` or `--write` outside the cells a spec
  names.
- **Do not give Default a costume** (decision 80); do not copy a game's name, image, sound or look in a costume
  (decision 105); do not «improve» a promoted palette beyond its spec's table (decision 111); do not retouch a
  colour a gate turns red — say the measure and ask.
- **Do not draw an icon set with agents**, nor commit it before the owner has approved its sheet, on the page of the
  verification (decision 109).
- **Do not let a seasonal layer change a colour, a figure or a word**, fall across the page, or enter a dialog, an
  email, the PDF, a print, the landing or the access pages (decisions 77, 106, 107); do not turn «Cambia tema ogni
  mese» on for anyone (decision 93).
- **Do not take a screenshot on anything but the showcase fixture** (rule 4), and do not call a model for one
  (decision 45).
- **Do not create milestones, issues or badges for the series** (decision 4).
- **Do not hold a finished spec in `develop`** waiting for the series to end (decision 3).
- **Do not upgrade a dependency inside a spec's session** (decision 2, WORKFLOW.md rule 8).
- **Do not spend in a verification without asking first.**
- **Do not read the specs adversarially in the session that wrote them**, and do not implement before that reading.

## 11. Velocità: the photograph, and what was measured and discarded

**The photograph** is `perf/misure/2026-12-05-a17ae44d/` (tracked: the throwaway script `misura.mjs`, the raw
results, a README with the tables). Account: the fixture plus an invented volume (decision 62). Profiles
`4g-lento`, `4g-buono`, `desktop`; scenarios `primo` (first access) and `secondo` (same day, persisted cache);
three runs, the median. Files: `budget.txt`, `mobile-budget.txt`, `composizione.txt` / `.json` (with `composizione.mjs`), `pesi.json`, the three `bench-*.json`,
`tempi-4g-lento.json`, `tempi-4g-buono.json`, `tempi-desktop.json`, `census-render-mount.json`, `census-render-interazioni.json`, and
`ab-prefetch/tempi-4g-lento-A.json` / `-B.json` (decision 71). On `4g-lento` a KB gz of first load costs 6,61 ms.

**The threshold**: a move is justified when it takes ≥ 15 KB gz off a first load or ≥ 300 ms off a first figure
on `4g-lento`. Under it, or above it for a named reason, it is here and in no spec.

| Move | Measured | Why it is not a spec |
| --- | --- | --- |
| `QueryClientProvider` out of the root layout | −13,8 KB gz on `/login` | under the threshold |
| The Toaster (sonner) out of the root layout | −10,7 KB gz | under the threshold |
| Firebase Auth by REST instead of the SDK | −30,6 KB gz | decision 64: the SDK stays |
| `firebase/auth` on demand on the public pages | −30,6 KB gz, ≈ 200 ms of hydration | the SDK is what redirects a signed-in visitor; the cost moves to the press on «Accedi» |
| `LazyMotion` / `m` across the app | ≤ 31 KB gz | against `doc/guide/motion.md` (30–31) |
| The landing's `framer-motion` | — | its tiles animate with it |
| Replacing `tailwind-merge`; date-fns with its locale | 7,4; 12,1 KB gz | no realistic saving: `cn` and the formatters are everywhere |
| `ChartColorsProvider` off the pages without charts | −2,4 KB gz | under the threshold |
| The `radix-ui` barrel | 0 | already tree-shaken, primitive by primitive |
| `lucide-react` | 0 | one module per icon already |
| papaparse alone | −6,1 KB gz | left with `SpeseTab` on 2026-12-26 |
| vaul on the dashboard | 8,3 KB gz | under the threshold |
| The themes' CSS | ≤ 9,6 KB gz | under the threshold |
| The costumes' fonts | 0 | `preload: false`, never downloaded in a measured run |
| Firestore on demand on the other dashboard pages | — | 30 of 53 services import it statically; every page but Panoramica reads through them |
| The Consulente's report; Piano's wizard body | −96,9; −47,4 KB gz | the page's own content, shown by state, not something opened |
| Rendimenti's `CustomDateRangeDialog`; the shell's `LogoutDialog` and `SecondaryMenuDrawer` | −13,7; −5,1 KB gz | under the threshold |
| Persisting the Consulente's document | −661 ms on its own page | a run rewritten at every stage |
| Persisting the dividends' statistics, the budget's configuration | not measured apart | the budget's read never seeds from the cache (`useBudgetConfig`, doc/guide/cashflow-budget.md) |
| Piano without its wait for a read after mount | −1271 ms | it would show a draft another tab has activated |
| A persisted record per route; a restore started before hydration | ≤ 81 ms | under the threshold |
| The gate opened before Firebase Auth's round trip | ≈ 150 ms | under the threshold |
| A `proxy.ts` that redirects a signed-out visitor | ≈ 1–2,3 s | on a path the owner never takes; a proxy in front of every navigation is its cost |
| FIRE asking for its older window after the recent one | not measurable from the files | the history tiles would wait longer |
| `expenseService` converting a document once instead of four times | CPU share not measured | no profile separates it from the page's computation |
| Analisi reading its expenses by window on the client | −3,6 s | the summary takes −12 s (33, merged); the owner's decision of 2026-09-30 on the whole read stands |
| A server summary for FIRE, Rendimenti, Cashflow, Previdenza | −8,2; −5,2; −4,8; −4,3 s | decision 65: measured, not chosen |
| A pending state per tile on Patrimonio | — | five new states for the same first figure (the page takes two stages, doc/guide/stati.md) |
| A lazy tab's quiet gap in the prefetch gate | 22 ms, within the noise, on Accumulo's verdict (measured 2026-12-31) | not closed: written in `doc/guide/accumulo.md` § Per-page blind spots |
