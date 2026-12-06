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
   with a waiver. No upgrade here.
3. The series reaches `main` spec by spec (PR `develop` → `main` after each spec's guided tour).
4. No progress bar on GitHub: no milestone, no issue, no badge, no «Closes #N»; the progress is § 6 of this file.
59. Order: Primi passi → the budget review → the AI's note → the short verdicts → the installable app → Velocità →
    the themes → the screenshots. Amended by 82: ESP-22 (the green base) runs before everything.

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

**Point 5 — the verdicts on a phone** (ESP-15…20)
17. The first sentence stays ONLY if it carries a figure the strip does not have and fits 160 characters; otherwise
    the title alone. Reverses the «never cut» of Budget, Centri, Dividendi.
18. Pages without a strip (Centri, Dividendi, Obiettivi, Previdenza with two contributors or more): ONE sentence
    with a figure, cut on a full stop; the rest behind «Il perché»; Obiettivi gets its «Il perché».
19. A binding clause becomes a short line under the strip written by code (≤ 90 characters, ≤ 2 figures); the
    clause waits behind «Il perché». Amends The Binding-Clause Rule.
20. The verdict's headline stays 24px on a phone.
21. The strip is packed in thirds and quarters (figures at 18px, 16px on narrow phones).
22. Typography: the scope line at 13px, the margin under the strip removed, the sentence's leading stays 1,6.
23. «Il perché» is remembered for the visit only.
24. At 1440 Centri and Dividendi may change their punctuation only («; » / «, e » → «. » and a capital).
25. The census: a verdict session tightens freely and widens by itself ONLY `figuresAboveFold` and
    `figuresOutsideVerdict` (`raisedBy` and a register row); any other worsening stops the session.
61. Previdenza with two contributors or more: the sentence of the fund IN THE RED comes first, at 1440 too; it is the
    one under the title.

**Point 6 — the yearly budget review** (ESP-05…09)
26. The review lives in a CONVERSATION OF THE ASSISTENTE (mode «Revisione budget», a card per budget: Conferma /
    Modifica / Ignora; the numbers by code, Sonnet 5.5 writes the words behind a filter). Without the AI and in the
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

**Point 7 — the AI's note on a month's jolt** (ESP-10…14)
37. The AI WRITES, the owner removes: the note appears written, marked «Scritta dall'AI», in a drawer apart from the
    owner's notes; editable or removable with one tap. A written exception to «the AI proposes, the user confirms».
38. The mark is a hollow ring in the AI colour (amber stays the owner's).
49. A text the checks discard leaves the code's line alone, with no AI label.
50. Demo and AI off: nothing at all (no job, no note, no ring).
51. Extraordinary spending: the month's `fixed` + `variable` against the MEDIAN of the last 12 months; it fires at
    an excess ≥ max(5.000 €, 1% of the previous net worth) AND at least double the typical month; ≥ 3 months of
    history.
52. Market: ±7% of the invested part (market-priced instruments only), floor max(1.000 €, 1%); only when the
    market is MEASURED.
53. A house: a rule of its own («Casa venduta/rivalutata X € sopra (sotto) il valore registrato»); never in the
    month of a purchase, with a dated effect pending, or on a cancelled loan.
54. Extraordinary income: symmetric to spending; a sale's transfers do not count.
55. Unexplained: a note when the unexplained part is ≥ 5% of the previous net worth; it says what does not add up
    and where to look, never a why.
56. The market sentence has a fixed form laid by code, «È il mese in cui …» (coincidence, never cause); dropped
    when no reliable source confirms.
57. A discreet line «Fonte: <dominio>» under it; a written exception to the Assistente's rule.
58. Web search: up to two searches on an allowlist of news sites; about 0,10 $ per market note.
60. A manual command for a month already closed (one month at a time): a probe that SPENDS, with the owner's yes
    each time.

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

**Point 3 — the installable app** (ESP-21, ESP-38)
39. `name` «Net Worth Tracker». (It asked the same for `short_name`: overturned by 73.)
40. `theme_color` and `background_color`: the light `#ffffff`.
41. `public/sw.js` stays an unregistered stub; no offline cache.
42. `start_url` `/dashboard`, `scope` `/`.
43. Google sign-in works in the installed app already: the spec does not touch authentication.
73. The name under the icon (`short_name`, the iPhone's title): «Net Worth».
74. `display` `standalone`: no browser bar, the phone's status bar stays.
75. The invitation to install is an entry in Impostazioni › Aspetto, with the steps for an iPhone; no banner, no
    prompt that appears by itself.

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
    122 category icons stay lucide in the costume's hand. No new dependency; Default keeps today's icons.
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
    signs the owner approves, lucide beside each. The 122 category icons stay lucide, wearing the costume's hand.
110. The icon door's cost is accepted: measured on 2026-12-05 at +0,2…+1,1 KB gz of JavaScript on every route with
    a bare wrapper (one module per icon behind a side-effect-free barrel), its engine once in the shared chunks; the
    ceilings of `perf:budget` are raised by hand by what the door's spec measures, each with its row in the register
    of raised ceilings. A costume's drawings are downloaded only by who wears it.
111. The five promoted themes take the smallest re-pitch of their palette that the costume gates ask (it amends
    90's «the colours do not change»): a sign's lightness first, token by token, each listed with its measure in
    its spec § 4.2; no chart slot moves and no other token.
112. On a phone the seasonal layer's string is two-thirds its size (2026-12-06): the page's content starts 11px
    lower in December and 17px lower in August. Chosen over the comp's full size and over no string at all.

**Point 0 — the screenshots** (the last spec of the series)
44. All eleven images are redone, the captions rewritten.
45. New pages: Previdenza, Patrimonio, Accumulo; Assistente and Consulente with fixed fake texts (no model call).
46. The main set in the default theme, plus a showcase with one Panoramica per costume.
47. Desktop at 1440, and the first screen at 390 for the composed pages.
48. Light/dark PAIRS for every image (`<picture>` with `prefers-color-scheme`).

## 4. The adopted choices (reversible before the implementation; each is listed in full in its spec § 3)

| Spec | What was adopted without asking |
| --- | --- |
| 01–04 | The browser test is a simulated payload plus a throwaway emulator user; `PathCard` unchanged; the 22 choices of the jury's list, the `localStorage` closing excepted (decision 9). |
| 05–09 | The invites only with an expense budget; «Non ora» per browser and on the tile only; `?revisione=budget` sends once; the review's system prompt is its own; `reviewedYear` is written by the SERVER; `useBudgetConfig` never seeds from the cache; the E2E clock stopped on 15 January 2026. |
| 10–14 | |Δ| ≥ 10% is not a trigger; `MONTH_NOTE_MODEL` (Sonnet 5.5), plain text; the model writes no figure (a validator); after three failed tries the note keeps the code's headline under «Rilevato dall'app»; NO per-account switch («Rimuovi» is the switch); no web tool when the main driver is a property. |
| 15 | `verdictHeight` enters `mobile:budget` as a zero-tolerance ceiling, recorded at today's values before any builder changes; the loading skeleton unchanged. The premise of decision 22 was overturned while writing: the scope line is 12–13px already. |
| 16 | The rule of decision 17 is applied by the PAGE (`composeClosedVerdict`), never by the builder; «a figure» is a `mono` segment holding a digit that is not a bare year; a lead holding a `binding` segment is never dropped while the model has no binding line; the contract is checked on recorded data only; «Il perché» is always named. |
| 17–20 | The principle of decision 24 — at 1440 the punctuation only, words and order identical — covers every cut the rule requires: Obiettivi («; » → «. », ESP-19) and Storico («: il mese migliore» → «. Il mese migliore», ESP-20). ESP-20: `titleOnlyRestLabel` (C26); «i numeri» on the four FIRE tabs; the composer acts on a measured absence too; the wiring held by a source scan. |
| 21 | `id: '/'`; 192/512 icons rasterised from `app/icon.svg` and a maskable variant on `#ffffff`; no `viewportFit`; `favicon-48x48.png` deleted; `DEFAULT_THEME_COLORS` the one source. |
| 22 | Impostazioni is cured, not raised; Piano, Patrimonio and `/login` rise by hand within the 1 KB the rule allows; nothing is tightened; Andamento's figure metrics below their ceiling stay. |
| 23 | Two Firebase modules (`lib/firebase/auth.ts`, `lib/firebase/config.ts`), the tests keep mocking the second; the Firestore half of the user's record becomes a service loaded with `import()`; only the seven importers of `formatPercentage` on the two first loads change; `useCreateSnapshot` in its own file; on Panoramica the shared accounts and the theme sync arrive after the Firestore chunk; the rule held by a walk of the static imports. |
| 24 | CSS keyframes with the reduced-motion media query (an exception written into `doc/guide/motion.md`), the variants' own numbers; `firebase/auth` stays static on the public pages; the landing keeps `framer-motion`. |
| 25–28 | «A dialog on demand»: one lazy module per page, rendered while needed, preloaded while idle once the page's data is in, `fallback={null}`; `useOpenedOnce` for a dialog mounted closed; Impostazioni: all five non-default tabs, the panel itself as fallback; `MobileFiltersDrawer` and the PDF button stay static. |
| 29 | «A plot on demand keeps the tile»; preload at mount while idle (`enabled` true: the first screen draws the chart); the notes as `ReferenceDot`s; an empty box as placeholder. |
| 30 | One rule whatever the operation: the two screens before the property is confirmed need no expense; the wait is on the button, with words. |
| 31 | Two stages for the page (the verdict, then the grid whole), the strip with the tiles; kept only if the first figure comes ≥ 300 ms earlier on `4g-lento`. |
| 32–33 | One summary document per page and owner, Admin only; the payload is what the page's own pure builders return; used only while the page's reads load, never persisted; one invalidation for every kind; the overview's freshness rule. Analisi: the default period only, a two-year window on the server, the page still reads the whole collection. |
| 34 | Seven days is also each copy's age (pruned in the persister's `deserialize`); a closed daily month is reread weekly; one `performance/data` key per owner; the hold on the model tile's four actions; Piano reads the model after mount; the Consulente's document, the dividends' statistics and the budget's configuration stay unpersisted. |
| 35 | The cookie is identity for a server page, never authority for a route; no `proxy.ts`; the server is the only source of the cookie's state; no recent-sign-in test at mint; revocation checked at mint and at the status read; a build flag (`NEXT_PUBLIC_SERVER_SESSION`) rolls it back. |
| 36 | The HTML carries the top of the page only (header, verdict, strip); a second, client-deletable cookie names the active account; the verdict whole on a phone in the seed stage; `/dashboard` dynamic with a Suspense flush; no fade on the first document render; the demo rendered, never cached. |
| 37 | React Query is the signal «the page has its figures»; Next keeps prefetching, later; 1 s of quiet, a 20 s ceiling; ready once per document. |
| 38 | The browser's install offer is caught by an inline script in the document's head; four states of the tile (installed, offered, the iPhone's steps, the browser's menu); the tile sits in the Aspetto tab. |
| 39 | One lazy module per costume, its loaders in `ColorThemeContext`; an emblem's art is JSX in the module's hand; an empty, sized box while the parts load, no message when they fail; `--costume-tile-radius`; one companion face for the eyebrows; `--costume-accent`; the initial as `::first-letter`. |
| 40 | The charts dressed by gated CSS on recharts' own classes, no chart file changed; a series keeps its width; a CSS filter function, never `url(#…)`; a bar's dress is an outline; the end mark, the point marks (up to 24) and the area's dress on the hero curve only; the ring's ornament behind a fixed mask. |
| 41 | The piece's height is a number in the registry; a piece only on an account with an asset and a total above zero; its slot reserved while the Panoramica waits; the wait's drawing has five steps on six beats of 300ms and is absent on a phone; the empty drawing is 64px, left of the words. |
| 42 | The stroke on lucide's 24-unit grid; the navigation's glyph is the emblem in `currentColor` at the shell's sizes; a costume with one emblem for every page keeps lucide there; lucide until the module arrives. |
| 43 | One client module per icon behind a side-effect-free barrel; a drawn glyph is data and ignores the caller's `strokeWidth`; the set in a module of its own, fetched after the parts; the sheet is a static HTML file in a gitignored folder. |
| 44–66, even | Each costume: the comp's values as written, a token wherever a colour equals one; where a gate was red, the smallest change of lightness, listed with its measure; the ring's ornament inside the free band; what the piece shows when a figure is missing. 44 writes `selectCostumeYear` (C44) and `inBandPlace`; 52's piece needs a goal in progress; 64's reads the daily archive, and its two ground glows are 16% and 8% (the comp's 20 and 12 fail the gates). |
| 45–67, odd | Each icon set: the comp's hand and its twelve specimens as drawn; families drawn together; a name whose lucide glyph already obeys the set's rule stays lucide in the hand; the route icons are the emblems; legibility at 16px wins over the rule. |
| 68 | The layer is on for who never touched the switch and off by default on an emulator build; the switch stored like the theme; the month on the Italian clock; no drift on a closed row; the string as thirty-two swags in an `auto-fill` grid; the fir only where the sidebar's stretch holds it; the constants in `colorTheme.ts`. |
| 69 | The string 44px high, 29px on a phone; a pennant's tilt fixed at the slope of a 137px swag; the three things in turn by the cell's place, two-thirds on a phone, standing over the gap between two tiles. |
| 70 | The context's `colorTheme` is the theme WORN, the pick a new field; a pick by hand turns the switch off; Default in no month; the months on the swatches while it is on; off on every build. |
| 71 | A fixture of its own (`vetrina@example.com`, an invented household); the census's build and server; WebP from Chromium over CDP at quality 82; one image is one viewport; a seventeenth subject, Analisi's first screen; ten phone first screens; the README's block generated from the manifest; no run before the 10th. |

## 5. Order and dependencies

The order of implementation is the numbering (decision 59), with ONE exception (decision 82): **ESP-22 runs first,
before ESP-01** — every spec closes on `perf:budget` and `mobile:budget` green, and both are red on `develop` @ a17ae44d.
Inside the numbering:

- **01 → 02 → 03 → 04** (Primi passi: the signal, the path, the tile, the empty states).
- **05 → 06 → 07 → 08 → 09** (the budget review: the rule, the data, the Assistente's mode, the card, the invites).
- **10 → 11 → 12 → 13, 14** (the AI's note: the rule, the writing, the read and the edit, then Hall of Fame and
  Storico, independent of each other). 11 also reads 06's export of `fetchExpenses`.
- **15 → 16 → 17, 18, 19 → 20** (the verdicts: the drawing, the contract, three groups in any order, the closing;
  20 needs 17, 18 and 19 implemented).
- **21** depends on nothing. **38** needs 21 (the manifest is what makes a browser offer the install) and comes
  after 27 (the same file, the Aspetto tab on demand).
- **22 → 23 → 24** (the green base, Firestore out of the root layout, the access pages without `framer-motion`).
- **23 → 25 → 26 → 28 → 29** (the dialogs on demand page by page, then the plots; 25 writes the rule and its
  walker, 26 `useOpenedOnce`). **25 → 27** and **25 → 31** (the same walker; the same file of Patrimonio).
- **22 → 30** (Compravendita).
- **29 → 32 → 33** (the page summary: Storico writes the contract, Analisi reuses it).
- **34** and **37** depend on nothing.
- **22 → 35 → 36** (the cookie, then Panoramica's HTML; 36 also needs 32's `VerdictStrip` without `onOpen`, and
  35 `implemented` with its cookie seen in production).
- **39 → 40 → 41 → 42 → 43** (the themes' mechanism: the costume on demand, the charts' dress, the piece and the
  two drawings, the icons' hand, the icon door).
- **The twelve costumes, two specs each** (44–67): the even one is the costume whole and needs 39–42; the odd one
  is its drawn icon set and needs 43 and its own even spec. Vetta (48), Vetrata (54) and Gettone (56) also need
  44, which writes `selectCostumeYear`. The costumes' order is the numbering — Egeo, Orbita, Vetta, Velluto,
  Erbario, Vetrata, Gettone, Tramonto, Mastro, Notturno, Neon, Déco. A costume whose icon set is not implemented
  yet wears lucide in its hand: an odd spec may come any time after its even one. After 66, Default is the only
  theme without a costume.
- **39 → 68 → 69** (the seasonal layer and Natale, then Estate; independent of the costumes).
- **The twelve even specs and 68 → 70** («Cambia tema ogni mese»: every month of its calendar wears a costume).
- **71 is the last** (the screenshots): after every spec that changes a page; its showcase needs the twelve even
  specs.

## 6. Status

`specified` → `implemented` (the session that implements it) → the row leaves at its retirement.

| # | Spec | Model · effort | Size | Status |
| --- | --- | --- | --- | --- |
| 01 | [Primi passi, the signal](ESP-01-primi-passi-segnale.md) | Opus 5.5 · medium | M | specified |
| 02 | [Primi passi, the path](ESP-02-primi-passi-percorso.md) | Opus 5.5 · medium | M | specified |
| 03 | [Primi passi, the tile](ESP-03-primi-passi-tile.md) | Opus 5.5 · medium | M | specified |
| 04 | [The empty states and the created category](ESP-04-stati-vuoti-categoria.md) | Sonnet 5.5 · medium | S–M | specified |
| 05 | [Budget review, the rule](ESP-05-revisione-budget-regola.md) | Opus 5.5 · medium | M | specified |
| 06 | [Budget review, the data](ESP-06-revisione-budget-dati.md) | Opus 5.5 · medium | M | specified |
| 07 | [Budget review, the Assistente's mode](ESP-07-revisione-budget-assistente.md) | Opus 5.5 · medium | L | specified |
| 08 | [Budget review, the card](ESP-08-revisione-budget-card.md) | Opus 5.5 · medium | M | specified |
| 09 | [Budget review, the invites](ESP-09-revisione-budget-inviti.md) | Opus 5.5 · medium | M | specified |
| 10 | [The AI's note, the rule](ESP-10-nota-ai-regola.md) | Opus 5.5 · medium | M | specified |
| 11 | [The AI's note, written](ESP-11-nota-ai-scrittura.md) | Opus 5.5 · medium | L | specified |
| 12 | [The AI's note, read and changed](ESP-12-nota-ai-lettura-modifica.md) | Opus 5.5 · medium | M | specified |
| 13 | [The AI's note on Hall of Fame](ESP-13-nota-ai-hall-of-fame.md) | Sonnet 5.5 · medium | M | specified |
| 14 | [The AI's note on Storico](ESP-14-nota-ai-storico.md) | Sonnet 5.5 · medium | M | specified |
| 15 | [The verdict's drawing on a phone](ESP-15-verdetti-disegno.md) | Opus 5.5 · medium | L | specified |
| 16 | [The closed verdict's contract](ESP-16-verdetti-contratto.md) | Opus 5.5 · medium | M | specified |
| 17 | [The binding lines](ESP-17-verdetti-clausole-vincolanti.md) | Opus 5.5 · medium | M | specified |
| 18 | [Budget, Dividendi, Centri di Costo](ESP-18-verdetti-budget-dividendi-centri.md) | Opus 5.5 · medium | L | specified |
| 19 | [Obiettivi and Previdenza](ESP-19-verdetti-obiettivi-previdenza.md) | Opus 5.5 · medium | M | specified |
| 20 | [The last twelve verdicts, the registry closed](ESP-20-verdetti-chiusura.md) | Opus 5.5 · medium | L | specified |
| 21 | [Installable app](ESP-21-app-installabile.md) | Sonnet 5.5 · medium | S | specified |
| 22 | [Velocità: a green base](ESP-22-velocita-base-verde.md) — **runs first** | Opus 5.5 · medium | S | specified |
| 23 | [Velocità: Firestore out of the root layout](ESP-23-velocita-firestore-fuori-dalla-radice.md) | Opus 5.5 · medium | L | specified |
| 24 | [Velocità: Accesso e Registrazione without framer-motion](ESP-24-velocita-accesso-senza-framer.md) | Sonnet 5.5 · medium | S | specified |
| 25 | [Velocità: Patrimonio's dialogs on demand](ESP-25-velocita-patrimonio-dialog-a-richiesta.md) | Sonnet 5.5 · medium | S | specified |
| 26 | [Velocità: Cashflow's expense dialogs on demand](ESP-26-velocita-cashflow-dialog-a-richiesta.md) | Sonnet 5.5 · medium | M | specified |
| 27 | [Velocità: Impostazioni loads the tab it shows](ESP-27-velocita-impostazioni-tab-a-richiesta.md) | Sonnet 5.5 · medium | S | specified |
| 28 | [Velocità: Hall of Fame, Storico, Assistente — dialogs on demand](ESP-28-velocita-dialog-a-richiesta-tre-pagine.md) | Sonnet 5.5 · medium | M | specified |
| 29 | [Velocità: the charts of Storico and FIRE on demand](ESP-29-velocita-grafici-a-richiesta.md) | Opus 5.5 · medium | L | specified |
| 30 | [Velocità: Compravendita without waiting for the cashflow](ESP-30-velocita-compravendita-senza-attendere-le-spese.md) | Sonnet 5.5 · medium | S | specified |
| 31 | [Velocità: Patrimonio's verdict after two reads](ESP-31-velocita-patrimonio-verdetto-con-due-letture.md) | Opus 5.5 · medium | M | specified |
| 32 | [Velocità: a page summary, Storico](ESP-32-velocita-riepilogo-di-pagina-storico.md) | Opus 5.5 · medium | L | specified |
| 33 | [Velocità: a page summary, Analisi](ESP-33-velocita-riepilogo-di-pagina-analisi.md) | Opus 5.5 · medium | L | specified |
| 34 | [Velocità: a return within seven days](ESP-34-velocita-secondo-accesso-sette-giorni.md) | Opus 5.5 · medium | M | specified |
| 35 | [Velocità: the session cookie](ESP-35-velocita-cookie-di-sessione.md) | Opus 5.5 · medium | M | specified |
| 36 | [Velocità: Panoramica with its figures in the HTML](ESP-36-velocita-panoramica-con-le-cifre-nell-html.md) | Opus 5.5 · medium | L | specified |
| 37 | [Velocità: the prefetch waits for the page](ESP-37-velocita-il-prefetch-aspetta-la-pagina.md) | Sonnet 5.5 · medium | S | specified |
| 38 | [Installing the app from Impostazioni](ESP-38-installa-app-da-impostazioni.md) | Sonnet 5.5 · medium | S | specified |
| 39 | [Temi: the costume on demand](ESP-39-temi-costume-a-richiesta.md) | Opus 5.5 · medium | L | specified |
| 40 | [Temi: the charts' dress](ESP-40-temi-vestito-dei-grafici.md) | Opus 5.5 · medium | M | specified |
| 41 | [Temi: the piece, the empty drawing, the wait](ESP-41-temi-pezzo-vuoto-attesa.md) | Opus 5.5 · medium | M | specified |
| 42 | [Temi: the hand of the icons](ESP-42-temi-mano-delle-icone.md) | Sonnet 5.5 · medium | M | specified |
| 43 | [Temi: the icon door](ESP-43-temi-porta-delle-icone.md) | Opus 5.5 · medium | L | specified |
| 44 | [Temi: Egeo whole](ESP-44-temi-egeo.md) | Opus 5.5 · medium | M | specified |
| 45 | [Temi: Egeo's icon set](ESP-45-temi-egeo-icone.md) | Fable 5.2 · medium | L | specified |
| 46 | [Temi: Orbita whole](ESP-46-temi-orbita.md) | Opus 5.5 · medium | M | specified |
| 47 | [Temi: Orbita's icon set](ESP-47-temi-orbita-icone.md) | Fable 5.2 · medium | L | specified |
| 48 | [Temi: Vetta, a new costume](ESP-48-temi-vetta.md) | Opus 5.5 · medium | M | specified |
| 49 | [Temi: Vetta's icon set](ESP-49-temi-vetta-icone.md) | Fable 5.2 · medium | L | specified |
| 50 | [Temi: Velluto, from Elegant Luxury](ESP-50-temi-velluto.md) | Opus 5.5 · medium | M | specified |
| 51 | [Temi: Velluto's icon set](ESP-51-temi-velluto-icone.md) | Fable 5.2 · medium | L | specified |
| 52 | [Temi: Erbario, a new costume](ESP-52-temi-erbario.md) | Opus 5.5 · medium | M | specified |
| 53 | [Temi: Erbario's icon set](ESP-53-temi-erbario-icone.md) | Fable 5.2 · medium | L | specified |
| 54 | [Temi: Vetrata, a new costume](ESP-54-temi-vetrata.md) | Opus 5.5 · medium | M | specified |
| 55 | [Temi: Vetrata's icon set](ESP-55-temi-vetrata-icone.md) | Fable 5.2 · medium | L | specified |
| 56 | [Temi: Gettone, from Retro Arcade](ESP-56-temi-gettone.md) | Opus 5.5 · medium | M | specified |
| 57 | [Temi: Gettone's icon set](ESP-57-temi-gettone-icone.md) | Fable 5.2 · medium | L | specified |
| 58 | [Temi: Tramonto, from Solar Dusk](ESP-58-temi-tramonto.md) | Opus 5.5 · medium | M | specified |
| 59 | [Temi: Tramonto's icon set](ESP-59-temi-tramonto-icone.md) | Fable 5.2 · medium | L | specified |
| 60 | [Temi: Mastro, a new costume](ESP-60-temi-mastro.md) | Opus 5.5 · medium | M | specified |
| 61 | [Temi: Mastro's icon set](ESP-61-temi-mastro-icone.md) | Fable 5.2 · medium | L | specified |
| 62 | [Temi: Notturno, from Midnight Bloom](ESP-62-temi-notturno.md) | Opus 5.5 · medium | M | specified |
| 63 | [Temi: Notturno's icon set](ESP-63-temi-notturno-icone.md) | Fable 5.2 · medium | L | specified |
| 64 | [Temi: Neon, from Cyberpunk](ESP-64-temi-neon.md) | Opus 5.5 · medium | M | specified |
| 65 | [Temi: Neon's icon set](ESP-65-temi-neon-icone.md) | Fable 5.2 · medium | L | specified |
| 66 | [Temi: Déco, a new costume](ESP-66-temi-deco.md) | Opus 5.5 · medium | M | specified |
| 67 | [Temi: Déco's icon set](ESP-67-temi-deco-icone.md) | Fable 5.2 · medium | L | specified |
| 68 | [Temi: the seasonal layer, and Natale](ESP-68-temi-strato-di-stagione-natale.md) | Opus 5.5 · medium | L | specified |
| 69 | [Temi: the seasonal layer Estate](ESP-69-temi-strato-di-stagione-estate.md) | Sonnet 5.5 · medium | M | specified |
| 70 | [Temi: «Cambia tema ogni mese»](ESP-70-temi-cambia-tema-ogni-mese.md) | Opus 5.5 · medium | M | specified |
| 71 | [The README's screenshots](ESP-71-screenshot-del-readme.md) — **runs last** | Opus 5.5 · medium | L | specified |

The costume specs carry their code as attachments in [costumi/](costumi/) (`<id>.css.txt`, `<id>.tsx.txt`,
`<id>.piece.ts.txt`, and `costumeYear.ts.txt`: the `.txt` keeps them out of `tsc`, the linter and `knip`) and
their approved comps in [comp/](comp/) (`NN-<nome>-panoramica.html`, `NN-<nome>-tavola.html`; the layers'
`13-natale-*`, `14-estate-*`). Both folders leave with the series.

## 7. Shared contracts (name, signature, file — as this section states them, in every spec that reads them)

| # | Contract | File | Created · read by |
| --- | --- | --- | --- |
| C1 | The overview payload's `flags`: `assetDocCount`, `snapshotCount`, `hasExpenses` | `types/dashboardOverview.ts`, `lib/services/dashboardOverviewService.ts` | 01 · 02, 03, 04 |
| C2 | `resolvePrimiPassi(flags: PrimiPassiFlags \| null \| undefined): PrimiPassi \| null`; `PrimoPassoId`, `PrimoPassoState`, `PRIMI_PASSI_AUTO_END_SNAPSHOTS = 3` | `lib/utils/primiPassi.ts` | 01 · 02, 03 |
| C3 | `PRIMI_PASSI_ROUTE`, `PRIMO_PASSO_LABEL`, `PRIMO_PASSO_STATE_LABEL` and the path's sentences | `lib/utils/primiPassiNarrative.ts` | 02 · 03 |
| C4 | `buildBudgetReview(input: BudgetReviewInput): BudgetReview`; `budgetReviewYear`, `budgetReviewWindow`, `isBudgetReviewInvited(todayIso, reviewedYear)`; `getItalyYearBoundsUtc(year)` | `lib/utils/budgetReview.ts`, `lib/utils/dateHelpers.ts` | 05 · 06, 07, 08, 09 |
| C5 | `applyBudgetReviewProposal(config, write: BudgetReviewWrite): BudgetReviewApplyResult`; `ceilingNeededFor(items, overallMonthlyAmount)` | `lib/utils/budgetReviewApply.ts` | 05 · 08 |
| C6 | The review's sentences: `describeBudgetReviewMove`, `…Reason`, `…NewReason`, `…Ceiling`, `…Verdict`, `…Closing`, `…TooEarly`; extended by 08 (two sentences) and 09 (`describeBudgetReviewInvite`, `describeBudgetReviewEmailLine`) | `lib/utils/budgetNarrative.ts` | 05 · 07, 08, 09 |
| C7 | `queryKeys.budgetConfig.byOwner`, `budgetConfigQueryOptions(ownerId)`, `useBudgetConfigQuery(ownerId, enabled?)`; `BudgetConfig.reviewedYear` | `lib/hooks/useBudgetConfigQuery.ts` | 06 · 08, 09 |
| C8 | `fetchBudgetReviewInput(ownerUid, year): Promise<BudgetReviewInput>`; `markBudgetReviewed(ownerUid, year)` | `lib/server/budgetReviewService.ts` | 06 · 07 |
| C9 | `AssistantMode` `'budget_review'`, `AssistantBudgetReview`, `AssistantBudgetReviewCard`; `buildBudgetReviewTable(review, comments)`, `keepBudgetReviewComment(text, proposal, year)`; extended by 08 (`AssistantProposalState.amount`, the outcome key `budget:N`) | `types/assistant.ts`, `lib/utils/budgetReviewAnswer.ts` | 07 · 08, 09 |
| C10 | `BUDGET_REVIEW_HREF`, `budgetReviewPrompt(year)`, `budgetReviewRoute(year)`, `hasExpenseBudget(items)` | `lib/utils/budgetReviewInvite.ts` | 09 |
| C11 | `detectMonthShocks(input: MonthShockInput): MonthShockResult`; the `SHOCK_*` thresholds; `median(values)`; the Driver's meter gains `marketByAsset` | `lib/utils/monthShock.ts`, `lib/utils/median.ts`, `lib/utils/growthDrivers.ts` | 10 · 11 |
| C12 | `describeShockHeadline`, `describeShockClause`, `describeShockDetail`, `describeShockAlso`, `describeShockMonth` | `lib/utils/monthNoteNarrative.ts` | 10 · 11, 12, 13, 14 |
| C13 | `MonthNote`, `MonthNoteMarketFact` | `types/monthNote.ts` | 11 · 12, 13, 14 |
| C14 | `monthNoteRef(userId, periodKey)`, `readMonthNote`, `writeMonthNote(note, periodKey)`; the store `monthNotes/{uid}/months/{period}` | `lib/server/monthNoteStore.ts` | 11 · 12 |
| C15 | `formatMonthShockForPrompt`, `readMonthNoteProse`, `readMarketFactText`, `newsDomainOf`, `describeMarketFact`, `describeMarketFactSource` | `lib/utils/monthNoteText.ts` | 11 · 12 |
| C16 | `MonthNoteView`, `toMonthNoteView`, `visibleMonthNotes`, `monthNoteViewOf(views, year, month)`, `monthNoteEditSeed(note)`, `isMonthNotesShown(isDemo, flag?)` | `lib/utils/monthNoteView.ts` | 12 · 13, 14 |
| C17 | `useMonthNotes(ownerId, shown)`, `useMonthNoteActions(ownerId, uid): MonthNoteActions` | `lib/hooks/useMonthNotes.ts` | 12 · 13, 14 |
| C18 | `MonthNoteDialog` (one `ResponsiveModal`, the reading and the edit) | `components/month-notes/MonthNoteDialog.tsx` | 12 · 13, 14 |
| C19 | `stripCellSpans(figures: readonly StripFigure[]): StripSpan[]`, `minStripSpan(figure)` | `lib/utils/verdictStrip.ts` | 15 |
| C20 | `verdictHeight` in `CEILING_METRICS`, zero tolerance, on the 63 entries | `scripts/mobileCensus.mjs`, `lib/utils/mobileBudget.ts` | 15 · 16…20 |
| C21 | «Il perché» for the visit: `nextSectionsForAll(known, open)`, `resolveOpenSections` with `restId` never remembered | `lib/utils/mobileSections.ts`, `lib/hooks/useMobileSections.ts` | 15 · 19 |
| C22 | `composeClosedVerdict(verdict: PageVerdictModel, strip: readonly StripFigure[]): PageVerdictModel`; `closedVerdictViolations(model, strip): ClosedVerdictViolation[]`; `LEAD_MAX_CHARS = 160`, `BINDING_LINE_MAX_CHARS = 90`, `BINDING_LINE_MAX_FIGURES = 2` | `lib/utils/closedVerdict.ts` | 16 · 17, 18, 19, 20 |
| C23 | `PageVerdictModel.bindingLine?: Narrative`; `SplitVerdict.bindingLine` | `lib/utils/narrative.ts` | 16 · 17, 18 |
| C24 | The registry: `CONTRACT_CHECKED`, `CONTRACT_EXEMPT`, `CONTRACT_PENDING` with `PENDING_CEILING` (22 → 19 → 15 → 12 → gone) | `__tests__/closedVerdictRegistry.test.ts` | 16 · 17, 18, 19, 20 |
| C25 | `describeSalesBindingLine(sales, split?): Narrative \| null`; `describeOrphansBindingLine(orphans): Narrative \| null` | `lib/utils/salesNarrative.ts`, `lib/utils/allocazioneNarrative.ts` | 17 |
| C26 | `PageVerdictModel.titleOnlyRestLabel?: string` (read by the composer alone); `restLabelOf(parts): string \| null` | `lib/utils/narrative.ts`, `lib/utils/closedVerdict.ts` | 20 |
| C27 | **The after is measured with the photograph's script**: `misura.mjs` copied into a new folder `perf/misure/<date>-<commit>/`, the same profiles, scenarios and three runs; a spec's bound is read on the median. 34 adds the scenario `ritorno` and `--record-age-h=`, 37 the scenario `navigazione` | `perf/misure/2026-12-05-a17ae44d/misura.mjs` | 22 · 23…37 |
| C28 | The Firebase module in two: `lib/firebase/auth.ts` (app + Auth), `lib/firebase/config.ts` (Firestore, importing the first); `staticRouteTo(target: string, entry: string): string[] \| null` | `lib/firebase/`, `__tests__/staticImportGraph.ts` | 23 · 24, 25, 27, 35 |
| C29 | «A dialog on demand»: a module `lazy…Dialogs.tsx` per page exporting each `Lazy…` and the list the page preloads; the rule's walker | `components/<area>/lazy…Dialogs.tsx`, `__tests__/lazyDialogs.test.ts`, `e2e/bundle.lazy.spec.ts` | 25 · 26, 27, 28 |
| C30 | `useOpenedOnce(open: boolean): boolean` | `components/ui/lazy-component.tsx` | 26 · 28, 29 |
| C31 | «A plot on demand keeps the tile»: the plot in a `…Plot.tsx` of its own, `PlotPlaceholder()`, `ReferenceDot` through the one door | `components/ui/charts/recharts.ts`, each page's `…Plot.tsx` | 29 · 32 |
| C32 | «A page summary»: `PageSummaryKind`, `PAGE_SUMMARY_KINDS` (constants, client and server), `StoredPageSummary<Payload>`, `isPageSummaryStale(summary, kind, now)`, `readPageSummary`, `persistPageSummaryAfterResponse`, `markPageSummariesStale(kinds, userId, reason)`; the server's reads (`getAllExpensesForUser`, `getExpensesBetween`); the first screen composed by ONE pure module the page and the server both call; `VerdictStrip` with `onOpen` optional | `lib/services/pageSummaryKinds.ts`, `lib/server/materializedSummary.ts`, `lib/server/pageSummaryReads.ts`, `components/ui/verdict-strip.tsx` | 32 · 33, 36 |
| C33 | `PERSIST_CACHE_MAX_AGE_MS` (7 days), `isWithinRetention(dataUpdatedAt, now)`, `shouldPersistQuery(candidate, family, now, demoUid?)`, `pruneExpiredQueries(client, now)`; the E2E helper `agePersistedRecord(page, ms)` | `lib/constants/persistCache.ts`, `e2e/persistedCache.ts` | 34 |
| C34 | `whenIdle` (moved out of `usePreloadWhenIdle`) | `lib/utils/whenIdle.ts` | 35 |
| C35 | The session: `SESSION_COOKIE_NAME`, `sessionLifetimeMs(isDemo)`, `isServerSessionEnabled(flag?)`, `readServerSession(cookieValue, { checkRevoked? })`, `mintServerSession(idToken)`, `syncServerSession(user, now?)`, `clearServerSession()`. **A route handler authenticates with the Bearer token, never with the cookie** | `lib/utils/serverSession.ts`, `lib/server/session.ts`, `lib/utils/serverSessionClient.ts`, `app/api/auth/session/route.ts` | 35 · 36 |
| C36 | «A page with the user's figures in its HTML»: its three guards (the session's uid equals the viewer half of `ACTIVE_ACCOUNT_COOKIE_NAME`; `canAccessAccount(uid, ownerUserId)`; the answer `private, no-store`); `isSeededRoute(pathname)`; `resolveSeedStage(input): SeedStage` | `lib/utils/panoramicaSeed.ts`, `lib/server/panoramicaSeed.ts`, `lib/server/apiAuth.ts`, `lib/utils/seededRoutes.ts` | 36 |
| C37 | The served routes of `perf:budget`: `"served": ["/dashboard"]` and `--serve-url=` | `perf/budget.json`, `scripts/perfBudget.mts` | 36 |
| C38 | `isShellPrefetchReady()`, `markShellPrefetchReady()`, `subscribeShellPrefetch(listener)`; `ShellPrefetchGate` | `lib/utils/shellPrefetch.ts`, `components/layout/ShellPrefetchGate.tsx` | 37 |
| C39 | «A costume on demand»: `CostumeParts`, the default export of `components/costumes/<id>.tsx`; `loadCostume(theme)`, `useCostumeParts()`, `COSTUME_LOADER_THEMES`; `COSTUME_PAINT`, `chartPaint(slot)`, `paintAt(paint, percent)`; `EmblemArt`, `CostumeEmblems`, `resolveEmblem(parts, page)`. **The scope's properties**: every costume declares each of them on both faces and each is `initial` outside a costume — 43 after 39, 58 after 40, 61 after 42 | `lib/constants/themeCostume.ts`, `contexts/ColorThemeContext.tsx`, `components/ui/theme-costume.tsx`, `app/globals.css` | 39 · 40…70 |
| C40 | The charts' dress: `CostumeChart` (the hero curve's parts), `CHART_TIP_DRESS`, `CHART_TIP_SHELL_DRESS`, `CHART_TIP_HOVER_DRESS`, `HERO_POINT_MARKS_MAX = 24`; no `url(#` in a scope block | `components/ui/charts/chartTip.ts`, `lib/constants/themeCostume.ts` | 40 · 44…66 |
| C41 | The piece and the two drawings: `ThemeCostume = { piece: CostumePieceMeta \| null, emptyArt, waitArt }`; `CostumePieceMeta { height }`, extended by 44 (`inBandPlace?: true`) and 52 (`needs?: 'goals'`); `CostumePieceProps { overview }`, `CostumePieceSlot` (≥ 1440 only), `hasCostumePiece(overview)`; `CostumeHand`, `EMPTY_ART_SIZE = 64`, `CostumeEmptyArt`, `WAIT_ART_BOX` (176 × 46), `CostumeWaitArt` (exactly five steps). A piece reads the overview payload; Neon's also reads the daily archive | `lib/constants/colorTheme.ts`, `lib/constants/themeCostume.ts`, `components/dashboard/overview/CostumePieceSlot.tsx` | 41 · 44…66 |
| C42 | The icons' hand: `--costume-icon-stroke`, `-cap`, `-join`; `NavItem.emblem`, `settingsNavItem`, `NavGlyph`; the gate K8 (the accent — and `--primary` where the costume's module paints with it — at 3:1 on the sidebar and on its active row) | `lib/constants/navigation.ts`, `components/ui/theme-costume.tsx`, `__tests__/themeCostumeContrast.test.ts` | 42 · 44…67 |
| C43 | The icon door: `components/icons/` (one client module per icon, a barrel, `sideEffects: false`), `costumeIcon(name, Lucide)`; `CostumeIconSet { hand, glyphs }`, `CostumeGlyph`, the set in `components/costumes/<id>.icons.ts`; `createCostumeStore(loaders)`, `useCostumeGlyph(name)`, `unknownGlyphNames(set, doorNames)`, `COSTUME_ICON_THEMES`; `npm run icons:sheet -- <theme>` | `components/icons/`, `lib/constants/themeCostume.ts`, `contexts/ColorThemeContext.tsx` | 43 · the odd specs 45…67 |
| C44 | `selectCostumeYear(overview): CostumeYear \| null`, `CostumeYearMonth`, `YEAR_MONTH_LABELS` | `lib/utils/costumeYear.ts` | 44 · 48, 54, 56 |
| C45 | The seasonal layer: `SEASONS`, `Season`, `SEASON_MONTH`, `SEASON_ATTRIBUTE` (`data-season`), `SEASON_STORAGE_KEY`, `SEASON_DEFAULT_ON` (off on an emulator build), `italyMonthOf(date)`, `seasonOfMonth`, `isSeasonEnabled`, `resolveSeason`, `buildSeasonInitScript`; `SeasonParts { Swag, Side }`, `SEASON_SWAGS`; `loadSeason`, `useSeasonParts()`, the context's `season`, `seasonEnabled`, `setSeasonEnabled`; `UserPreferences.seasonalLayer`; the section «Season layer» of the root CSS; the E2E helper `wearSeason(page, uid, instant)` | `lib/constants/colorTheme.ts`, `lib/constants/themeCostume.ts`, `contexts/ColorThemeContext.tsx`, `components/layout/SeasonLayer.tsx`, `components/seasons/<name>.tsx`, `e2e/seasonLayer.ts` | 68 · 69, 70 |
| C46 | The theme worn: the context's `colorTheme` (worn), `pickedTheme`, `themeMonth`, `setMonthlyTheme`; `MONTHLY_THEMES`, `MONTHLY_THEME_STORAGE_KEY`, `monthlyThemeOf(month)`, `resolveColorTheme(picked, month)`; `buildColorThemeInitScript(attributeThemes, costumeThemes, monthlyThemes)`; `UserPreferences.monthlyTheme` | `lib/constants/colorTheme.ts`, `contexts/ColorThemeContext.tsx` | 70 |
| C47 | The screenshots: `SHOTS`, `THEME_SHOTS`, `renderReadmeBlock()`; the fixture `vetrina@example.com` (`showcase-user`) and its story; `npm run screenshots` | `scripts/screenshotsManifest.ts`, `scripts/showcaseStory.ts`, `scripts/seedShowcase.mts`, `scripts/screenshots.mts` | 71 |

## 8. The rules that bind every spec

1. **A spec is only a development instruction.** The session that implements it follows it as written; a doubt it
   cannot settle from the spec and this index is asked to the owner at once (AskUserQuestion), never left in code,
   documents or summary.
2. **The series' labels never enter the code**: no «ESP-07», no «C22», no «decision 26» in a comment, a test name
   or a commit body's code reference. The one exception is the temporary map `CONTRACT_PENDING` of C24, which names
   the spec that empties each entry and is deleted by ESP-20.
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
   the owner's yes. A ceiling is lowered only with a measure.
9. **Tests**: Vitest green under `Europe/Rome`, the machine's zone and `TZ=UTC`; every test of a spec's § 6 is seen
   red once with its mutation; date fixtures at noon.
10. **Documents**: tracked documents in English (Italian for quoted UI text, page names, the owner's words, the
    prompt). CLAUDE.md stays an index under 20.000 characters. DESIGN.md is amended by hand, before/after, never
    regenerated.
11. **Every deferral has an heir**: a later spec by number, or the named guide's § Per-page blind spots.
12. **No GitHub issue or milestone for the series** (decision 4).
13. **The cycle**: implement a spec (one branch, one commit after the owner's OK) → the NEXT session retires it
    (the retirement prompt, created by prompt 08: its rules, files and blind spots move into the guides, its row
    leaves § 6) → only the session after that implements the following spec. The last retirement deletes the folder.
14. **`develop` → `main` after EVERY spec** (decision 3): once a spec's phase F is closed and its commit is in
    `develop`, the owner opens the PR `develop` → `main`; its retirement goes to `main` the same way. The checks on
    the owner's production account follow each merge and precede the retirement.
15. **Velocità** (the owner's rules of point 2): measure before touching; a ceiling goes down only with a measure;
    every spec carries its before (the photograph), its expected after and its bound, and measures the after
    with the same script (C27). A move whose after is under the threshold of § 11 is not committed: its row in
    § 6 reads «misurata, scartata» with the two numbers, and the owner decides whether the measure alone is kept.

## 9. The line for prompt 07 and prompt 08

`SERIE: doc/esperienza/ · INDICE: doc/esperienza/README.md · SPEC VIVE: 71`

The adversarial reading of the specs together (prompt 07) has not run: it is the next session's, on the 71 specs
as the writing session left them (2026-12-06). Prompt 08 (`08_CREA_RITIRO_SPEC`) runs after it, in a session of
its own, and writes `doc/esperienza/PROMPT-RITIRO.md`. A retirement removes its number from the line above; the
last one deletes the line with the folder.

## 10. What NOT to do (decided on 2026-12-05)

- **Do not build a tour, a draft or an executor for Primi passi**: doors on the existing dialogs (decision 5).
- **Do not make the target allocation a step** (decision 6).
- **Do not start the budget review from the server**: no cron, no thread created for the user (decision 29); do
  not let the model compute an amount (decision 26); do not delete a budget in a review (decision 31).
- **Do not let the AI's note state a cause**: «È il mese in cui …» is a coincidence, with its source or not at all
  (decisions 56, 57); do not write a note in the demo or with the AI off (decision 50); do not add a per-account
  switch.
- **Do not shrink the verdict's headline** (decision 20), and do not let a builder read the strip: the page
  composes (ESP-16).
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
- **Do not draw an icon set with agents**, nor freeze it before the owner approves its sheet (decision 109).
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
| papaparse alone | −6,1 KB gz | leaves with `SpeseTab` (ESP-27) |
| vaul on the dashboard | 8,3 KB gz | under the threshold |
| The themes' CSS | ≤ 9,6 KB gz | under the threshold |
| The costumes' fonts | 0 | `preload: false`, never downloaded in a measured run |
| Firestore on demand on the other dashboard pages | — | 30 of 53 services import it statically; every page but Panoramica reads through them |
| The Consulente's report; Piano's wizard body | −96,9; −47,4 KB gz | the page's own content, shown by state, not something opened |
| Rendimenti's `CustomDateRangeDialog`; the shell's `LogoutDialog` and `SecondaryMenuDrawer` | −13,7; −5,1 KB gz | under the threshold |
| Persisting the Consulente's document | −661 ms on its own page | a run rewritten at every stage |
| Persisting the dividends' statistics, the budget's configuration | not measured apart | the budget's read is ESP-06's and never seeds from the cache |
| Piano without its wait for a read after mount | −1271 ms | it would show a draft another tab has activated |
| A persisted record per route; a restore started before hydration | ≤ 81 ms | under the threshold |
| The gate opened before Firebase Auth's round trip | ≈ 150 ms | under the threshold |
| A `proxy.ts` that redirects a signed-out visitor | ≈ 1–2,3 s | on a path the owner never takes; a proxy in front of every navigation is its cost |
| FIRE asking for its older window after the recent one | not measurable from the files | the history tiles would wait longer |
| `expenseService` converting a document once instead of four times | CPU share not measured | no profile separates it from the page's computation |
| Analisi reading its expenses by window on the client | −3,6 s | the summary takes −11 s (ESP-33); the owner's decision of 2026-09-30 on the whole read stands |
| A server summary for FIRE, Rendimenti, Cashflow, Previdenza | −8,2; −5,2; −4,8; −4,3 s | decision 65: measured, not chosen |
| A pending state per tile on Patrimonio | — | five new states for the same first figure (ESP-31 takes two stages) |
| A lazy tab's quiet gap in the prefetch gate | — | the gate's one second of quiet covers it (ESP-37) |
