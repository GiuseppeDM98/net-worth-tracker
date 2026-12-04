# Draft release notes

> Accumulates until the next tag (WORKFLOW.md § Where things are recorded). Grouped by area; one entry per surface, rewritten to its final state.

## ✨ New Features

- **Obbligazioni — il premio finale** — The final premium of a bond bought at issue is owed only on the units entitled to it: a later purchase does not raise it, a sale lowers it, the trade form says what a sale gives up, and the Consulente and the Assistente know it.
- **Obbligazioni — il rimborso a scadenza** — Added to a matured bond you still hold «rimborso da registrare» and the button «Registra rimborso», which opens the sale already filled in with every unit, the redemption price and the maturity day; nothing is recorded until you save.
- **Obbligazioni — il taglio minimo** — The plan of accumulation and the Consulente buy and sell a single bond in lots: «Taglio minimo» and «Multipli di» on the bond (1.000 by default), a month that does not reach a lot waits, and the trade form warns on a quantity the lot does not allow. The plan's «Calendario» shows with an arrow that a month opens on its purchases.
- **Obbligazioni — il rateo di cedola** — Added the accrued interest paid at a purchase and received at a sale: proposed by the app, correctable with your statement's figure and settled with the trade, also when you type it on an old purchase (the account moves today, the row goes in that purchase's month). It is a row of its own in Dividendi and in Cashflow, where one paid lowers your income in every total, chart, budget and email («I ratei pagati superano gli incassi.»), and it stays out of the yields.
- **Assistente — racconta un acquisto, una vendita, o qualcosa da aggiungere al patrimonio** — Registra now reads a trade told in words: one card creates the instrument when it is new and records the operation; a fee not said is asked once, a bond opens the purchase form already filled, and an instrument with no quote is sent to Patrimonio. It also adds an account, a property, a pension fund or a loan told in words («aggiungi il mutuo della casa, restano 120.000 euro»), asking what each type needs: a property told with its mortgage creates both, linked.
- **Rendimenti — il rischio misurato anche sui giorni** — Added a daily reading to the Rischio tile: annualised volatility and deepest fall on the daily archive, over the chosen period.
- **Panoramica e Patrimonio — la linea a 3 mesi è giornaliera** — The hero's 3M sparkline draws the daily net worth once the archive holds twenty days.
- **Patrimonio › Andamento — strumenti e classi, mese per mese e giorno per giorno** — Added a second tab to Patrimonio: each instrument or each asset class month by month and year to date (the unit price's change or the value's change net of purchases and sales for instruments, the weight in points for classes), a year at a time or the whole «Storico», with instruments groupable by class and a pension fund read net of its contributions. Months with operations show them on hover, a month's cell can show a square per day, and the line is daily once the archive holds twenty days, with a switch between days and months.
- **Email «Revisione delle spese»** — Added a monthly email, on its own switch: the day after the month closes the AI reads the spending row by row and proposes three to five cuts, each with its figure a month and a year. A purchase refunded to you, or marked «Fuori dal budget», is never proposed as a cut.
- **Assistente — i conti esatti sui tuoi dati** — Added tools the Assistente calls to total, compare and list the recorded cashflow, read the budget and the cost centres, and compute on the trade ledger, on dividends and coupons (received and announced always apart) and on the net-worth history, month by month and day by day: the figures are computed by code. The Assistente and the Consulente also read the last 30 days of net worth.
- **Cashflow › Dividendi — dividendi esteri** — Added to the dividend form: the instrument's currency, «Ritenuta estera» and «Ritenuta italiana» for a foreign issuer, the ECB rate of the payment day or «Netto accreditato in euro» from the statement; a downloaded dividend is taxed at the instrument's own rate. A payment left on today's date now counts as received at once, where it showed «Attesa» until a reload.

- **Patrimonio — operazioni in valuta** — Added to «Registra operazione» on a foreign instrument: the fee in the instrument's currency, «Totale addebitato in euro» from the broker's statement, and the rate each operation used, shown in «Movimenti».
- **Patrimonio — un solo modulo per gli acquisti** — Changed «Nuovo asset»: a new instrument is created empty and «Registra operazione» opens for its first purchase; the currency is a list, and cash accounts are in euro only.

- **Impostazioni › Allocazione — lo strumento che vuoi** — Added «Ticker o ISIN» to every class, subcategory and specific asset of the targets, so a target can name the instrument you want before you own it.
- **Consulente — gli strumenti che scegli tu** — Added: the Consulente reads the instruments and the specific assets on your targets, keeps them through the review and «Applica», creates at zero the ones you do not hold and buys them by the weights you gave. One with neither a ticker nor an ISIN is named as left out of the plan.
- **Consulente — i fondi a leva** — Added to the report what a leveraged or mixed fund really invests in each class, per 100 € and for the whole portfolio; «Applica» writes the targets on that exposure and creates the instrument with its composition and leverage.
- **Consulente — riserva e obbligazioni** — Added to the report how much of the reserve belongs on the account and how much in a money-market fund, and the bonds that serve a goal apart from the ones that steady the portfolio.
- **Consulente — «Chiedi una modifica» risponde** — Added the progress of the revision, stage by stage, and the Consulente's answer to your request. It no longer promises to remove a level where you chose the instruments yourself.
- **Previdenza — correggere un versamento** — Added «Modifica versamento…» to each contribution, with the balances that will move said before you save, and the box «Il valore del fondo lo comprende già» for past contributions your statement's value already contains, so the month you enter them no longer shows a false loss.

## 🐛 Bug Fixes

- **Patrimonio — un'obbligazione che cambia tipo** — Fixed coupons and the final premium, which went on being announced after you changed a bond's type to another one (an ETF, for example).
- **Patrimonio — un ISIN già posseduto** — Fixed «Nuovo asset» on an instrument you already have with payments recorded: it replaced the held one's quantity and price; now it is refused and names the instrument to record the operation on.
- **Cashflow › Dividendi — eliminare un pagamento dal telefono** — Fixed the payment's detail, which on a phone could edit but not delete.
- **Export PDF — l'anno intero** — Fixed the annual report, whose returns started from January's snapshot and missed the first month; they now start from December, as Rendimenti does.
- **Impostazioni › Allocazione — «Liquidità» sul telefono** — Fixed the «fisso €» switch, which covered the class's name.
- **Allocazione — il Piano con la leva** — Fixed Ribilancia and Versa when the targets ask for leverage: they never buy for more than they sell or pay in, follow your subcategory weights, and buy a leveraged fund you created and have not bought yet. A class your targets do not name is no longer sold to pay for it.
- **Allocazione › Accumulo — «Ricalibra» nell'ultimo mese** — Fixed the last month of a plan: with the prices unchanged «Ricalibra» could propose fewer units than the calendar, or none of a bond. It now spends what is left over as the calendar does.
- **Consulente — niente strumenti doppi** — Fixed an instrument you already hold being proposed as one to create when the report wrote its name differently, and one with another ISIN being taken for yours because the name matched. A single bond is always created as a bond, priced by Borsa Italiana.
- **Previdenza — un valore inserito dopo il versamento** — Fixed deleting a contribution recorded before your latest statement: it lowered the value you had typed; now it moves the account alone.
- **Impostazioni › Categorie — cambiare il tipo di una categoria** — Fixed changing a category's type, or moving its entries to a category of another type: the accounts and the loans linked to those entries kept the old sign. Now they follow, and before you save the dialog says how many entries change and by how much each balance moves.
- **Impostazioni — «Invia ora» sulle impostazioni salvate** — Fixed: «Invia ora il riepilogo…» appears for an email switched on and saved, and waits with «Salva prima le impostazioni» while a switch or a recipient has an unsaved change. Before, it appeared as soon as a switch was turned on, and sent to the recipients saved before.

- **Tutte le liste — modificare una riga appena riaperta la pagina** — Fixed: for the instant a reloaded page shows the saved copy of a list while it reads it again («Aggiornato alle…, sto rileggendo…»), «Modifica», «Elimina» and the other actions of a row now wait, on Patrimonio, Cashflow, Centri di Costo, Previdenza, FIRE › Obiettivi, Allocazione › Accumulo, Hall of Fame, Storico and the categories in Impostazioni. Before, a change made from that copy could overwrite a newer one saved from another device.

- **Patrimonio › Movimenti — eliminare un'operazione appena modificata** — Fixed: right after editing an operation and reloading the page, deleting it could be refused as «cambiata nel frattempo» and the operation stayed. Movimenti now waits the instant it takes to reread the list before its edit and delete buttons answer.

- **Cashflow — la commissione di una voce modificata più volte** — Fixed: after changing a row's «Commissione» and reloading the page, reopening the row could say «La commissione di questa voce non è stata letta» and leave the field disabled at every reopening. The form now finds the fee the row has — or none — and the field takes a new amount.
- **Cashflow › Budget — una sola cifra «speso» per budget** — Fixed «Budget annuali» and «Per categoria» printing a different spent figure from «Avvisi» for the same budget: all three now show what is spent up to today, and the expenses already in the calendar appear beside it as «+ N € in calendario».

- **Analisi — la Scheda non sparisce più aprendo una sottocategoria** — Fixed the page going empty for a moment when a subcategory was opened inside a category's Scheda.

## 🔧 Improvements

- **Email — a periodo chiuso, una volta sola** — Changed the monthly and yearly emails to leave the day after the period ends, with the whole period in them, once, and with a button back to the app; the AI comment is written by Sonnet 5.5, and its tables and lists read as tables and lists.
- **Email rimosse** — Removed the quarterly, half-yearly and Sunday budget emails.
- **Assistente — la forma delle risposte** — Changed every answer: the figure first, the sums that hold it, at most two cautions; «Continua con» is written for your question; a doubt only you can settle is one card with options; a rule of law comes with its source and year, and the Assistente now runs on Opus 5.5. An answer is formatted while it arrives and the page follows it only while you stay at the bottom, «Nuova conversazione» starts at the top, and a Registra card waits for your categories and accounts before «Conferma» and «Modifica» answer.
- **Panoramica, Patrimonio, email mensile — vendite in guadagno e in perdita** — Changed the sales sentence: when a month sells at a gain and at a loss, it names the capital gains with the tax paid on them and the losses apart, instead of a net figure beside a tax that looked larger than the gain.

- **Patrimonio — gli strumenti azzerati** — Changed Strumenti: an instrument sold in full leaves the list for a closed group at the bottom, «N strumenti azzerati», with «venduto il», «Movimenti» and «Compra»; an instrument with operations in the Registro can no longer be deleted (the trash says why), and the sales of an instrument deleted before read «Strumento eliminato».

- **Cashflow › Budget — molti budget annuali** — Improved the wide layout: «Budget annuali» spans the page with its budgets two by two, and «Tetto del mese» no longer stretches beside it, so its six-month bars keep a readable height.
- **Temi — colori più leggibili** — Improved the contrast of fourteen colours across the themes (the AI accent, two chart colours, the keyboard focus ring, Retro Arcade's dark text) and of the quiet labels in the menus; the hues are unchanged.

## 📚 Documentation

- **Self-hosting — i lavori pianificati** — Fixed the setup and Docker guides, which listed two or three scheduled jobs: they now list all four, the two email jobs included, with their hours and the GET calls they take.
