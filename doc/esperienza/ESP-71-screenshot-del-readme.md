# ESP-71 — The README's screenshots, redone by a script

> Series `doc/esperienza/` (index: [README.md](README.md)). The LAST spec of the series: it photographs the pages
> as the series leaves them. Depends on the twelve costume specs (ESP-44, 46, 48, 50, 52, 54, 56, 58, 60, 62, 64,
> 66) for the themes' showcase, and on ESP-70 for the captions' months (`MONTHLY_THEMES`); the main set needs
> none. Written on 2026-12-06; every `file:line` is cited @
> a17ae44d. Decisions **44** (all eleven redone, captions rewritten), **45** (new: Previdenza, Patrimonio,
> Accumulo; Assistente and Consulente with fixed fake texts, no model call), **46** (the main set in Default, plus
> one Panoramica per costume), **47** (1440, and the first screen at 390 for the composed pages), **48**
> (light/dark pairs, `<picture>` with `prefers-color-scheme`).

## 1. The problem today (evidence on the code)

- **Eleven PNGs taken by hand on 2026-10-05**, 3.7 MB together (`doc/screenshots/`), shown by `README.md:422-466`
  as plain Markdown images in one mode. No tracked script made them: nobody can redo one.
- **They are behind the app.** Since that day the Analisi, the Allocazione with Accumulo and the Consulente, the
  Assistente as a chat, the Previdenza, the Patrimonio's tabs and every phone composition changed or were born
  (CLAUDE.md → Key Features); two captions still describe a page in the words of an older one
  (`README.md:451`, `:456`).
- **The repo has the pieces of a script**: a fixture account with every surface filled and dates relative to the
  run (`scripts/seedCensusE2E.mts`), a script that signs in on the emulator build of :3200, rebuilds the Hall of
  Fame and visits every page (`scripts/mobileCensus.mjs:271-296`, `:371-420`), a report planted without a run
  (`e2e/consulenteReport.ts:125`), an exchange planted without a stream (`e2e/assistantRegister.ts:323`), a theme
  written on the emulator's account (`e2e/themeEgeo.ts:16-33`).
- **The Assistente's page needs a key to draw its composer** (`app/dashboard/assistant/page.tsx:17`:
  `assistantConfigured={Boolean(process.env.ANTHROPIC_API_KEY)}`) and asks the model only when a message is sent.
  The page is prerendered: the key is read when the app is BUILT, and a key given to the server alone changes
  nothing.

## 2. Goal and acceptance criteria

1. `npm run screenshots` redoes every image of the README from an invented account, in one run, on any machine
   with the emulators: 17 pictures of pages at 1440 × 900, the first screen of 10 composed pages at 390 × 844, one Panoramica
   per costume at 1440 × 900 — each in light and in dark: 78 WebP files. Proof: U2, the run.
2. Nothing of a real account can enter a picture: the script signs in as the showcase fixture only, on localhost
   only, and has no option to name another account. Proof: U1, § 5.
3. No model is called: every request that is not a GET to `/api/ai/` or to `/api/allocation-advice/` (the
   Consulente's run asks the model there: `app/api/allocation-advice/run/route.ts:47`) is refused and fails the run; the
   Assistente's exchange and the Consulente's report are fixed texts stored by the seed. Proof: the run's gate.
4. The README shows each image as a light/dark pair that follows the reader's scheme, with a caption that says
   what the page answers; its block is generated from the manifest and cannot drift from the files. Proof: U3.
5. The folder weighs at most 8 MB and no file more than 200 KB. Proof: U2.
6. The fixed texts' figures are the fixture's. Proof: U4.

## 3. Decisions

**Owner's.** 44, 45, 46, 47, 48.

**Adopted, reversible.**
- **A fixture of its own**, `vetrina@example.com` (uid `showcase-user`), seeded by `scripts/seedShowcase.mts`
  (`npm run e2e:seed:showcase`): the census account cannot change (its budget has zero tolerance) and its nouns
  are decoys. The household is invented — «Anna e Marco» — and every figure is round (§ 4.2).
- **The build and the server are the census's**: `npm run perf:build`, served on :3200 against the emulators. A
  production build has no development badge; an emulator build keeps the seasonal layers off (`SEASON_DEFAULT_ON`).
- **WebP through Chromium's own encoder** (`Page.captureScreenshot` over a CDP session, `format: 'webp'`,
  `quality: 82`): no new dependency. Device scale 1 at 1440, 2 at 390.
- **One image is one viewport**: the page scrolled to a named tile where the subject is a tile, never a full-page
  strip.
- **A seventeenth subject, Analisi's first screen**: the tile «Dove vanno i soldi» is the page since 2026-11-12,
  and neither the Sankey nor the Scheda shows it.
- **The phone set is one first screen per composed PAGE** of the subjects: Panoramica, Patrimonio,
  Allocazione, Analisi, Dividendi, Rendimenti, Storico, FIRE, Previdenza, Hall of Fame.
- **File names**, kebab-case: `<nome>-light.webp`, `<nome>-dark.webp`, `<nome>-390-light.webp`, with `<nome>` the
  product's label; a theme's picture is `temi/<id>-light.webp`, `<id>` its stored id in `COSTUME_THEMES`
  (`solar-dusk` for Tramonto). The eleven PNGs are deleted.
- **The README's block is generated** (`npm run screenshots -- --readme`) between two marker comments; captions
  live in the manifest, in English like the README.
- **The script refuses to run before the 10th of the month, and in January**: the month's rows sit between the
  2nd and the 9th, and a picture of an empty month shows nothing; in January the calendar year is nine days of
  rows, and Analisi, its Sankey and the year's return would be all but empty.
- **Optional features are off** in the fixture (Centri di Costo, Divisione, the 50/30/20 roles, the goal-driven
  targets); Obiettivi is on, with its one goal: the pictures show what a new account sees once it has set a goal.
- **FIRE has its three settings**, invented and round as the census's are: age 40, a withdrawal rate of 4%,
  planned yearly expenses of 40 000 € — without them the calculator's verdict has no scenario to show.
- **The pension fund's payments are `pensionContributions` documents alone**, as the census writes them: no
  transfer row in Cashflow for the voluntary share.
- **The fixture's password is the census's** (`test1234`): an account that exists on the emulators only.
- **Every date of the story is relative to the run** — the coupons and the goal's deadline too — so the
  calendar's month is never empty and the goal's state does not change from a run to the next.
- **The Assistente's question is one whose answer does not depend on the day**: «Quanto pesa la casa sul
  patrimonio?».
- **The showcase's captions name the theme and its month** («Vetta — January», decision 108), as «Cambia tema
  ogni mese» wears them: the month is read from `MONTHLY_THEMES`.
- **A daily archive of ninety days**, ending yesterday: Neon's piece reads it (twenty days at least, or it says
  how many it has) and its comp draws the lit line; the Panoramica's «3M» is daily with it.

**Overturned.** Nothing.

## 4. Solution

### 4.1 The files

| File | What it is |
| --- | --- |
| `scripts/showcaseStory.ts` (new) | The household as pure data and its derived totals (§ 4.2), and the two fixed texts (§ 4.3). No Firebase import. |
| `scripts/seedShowcase.mts` (new) | Writes the story on the emulators for `showcase-user`. Built on `scripts/seedCensusE2E.mts`: the same guard on `FIRESTORE_EMULATOR_HOST`, the same collections, every document of the account removed first and written whole, dates relative to the run. |
| `scripts/screenshotsManifest.ts` (new) | The list of shots and `renderReadmeBlock()` (§ 4.4, § 4.6). Pure. |
| `scripts/screenshots.mts` (new) | The run (§ 4.5). |
| `package.json` | `"e2e:seed:showcase"` (the line of `e2e:seed:census` with the new file) and `"screenshots": "tsx scripts/screenshots.mts"`. |
| `doc/screenshots/` | 78 `.webp`; the eleven `.png` removed. |
| `README.md` | The block between `<!-- screenshots:start -->` and `<!-- screenshots:end -->` replaces lines 422–466. |

### 4.2 The story (`scripts/showcaseStory.ts`)

Two household members, **Anna** and **Marco**; every asset names one.

| Asset | Class | Holds | Value today | Member |
| --- | --- | --- | --- | --- |
| Conto corrente | cash | — | 14 000 € | Anna |
| Conto deposito | cash | 3% a year | 25 000 € | Marco |
| ETF azionario globale (`VWCE.DE`) | equity | 700 units at 120 € | 84 000 € | Anna |
| BTP 2035 | bonds | 30 000 € nominal at 100, coupon 3.5%, paid every six months (the last on the 5th of the running month) | 30 000 € | Marco |
| Oro fisico (ETC) | commodities | type `commodity`, no ticker, `autoUpdatePrice: false` (a ticker would send the Esposizione's profile route to Yahoo: only `VWCE.DE` and `FONDOPENSIONE` are profiled by `e2e:seed:profiles`) | 5 500 € | Anna |
| Fondo pensione (`FONDOPENSIONE`) | pension fund | — | 32 000 € | Anna |
| Casa | real estate | — | 260 000 € | Anna |
| Mutuo | loan on Casa | instalment 650 € a month | −120 000 € | Anna |

Derived, exported and tested: investable **190 500 €** (ETF + BTP + cash + oro + pension fund), the house net of
its mortgage **140 000 €**, net worth **330 500 €**, the house's share **42%**.

- **Quote time**: each quoted asset (`VWCE.DE`, the BTP when it carries a market price) is written with an
  `Asset.lastQuoteAt` fresh relative to the run (the run's day), or with none; the hand-priced ones (Oro,
  `autoUpdatePrice: false`, and those with no market price) are exempt — so no row shows Patrimonio's stale-price
  sub-line («prezzo fermo dal …», `lib/utils/quoteFreshness.ts › resolveQuoteWarning`, 5 days, since 2026-12-07).

- **History**: 36 monthly snapshots ending last month. Snapshot `k` (0 the oldest) has a net worth of
  `250 000 + 2 300 × k + 6 000 × sin(0.9 × k)`, rounded to the hundred; the last is set to 329 300 — today's
  330 500 less one month's saving, 1 200, so the running month is not a measured zero. The house stays 260 000,
  the mortgage falls by 500 a month to 120 000, and the rest is split among the other assets in today's
  proportions.
- **Daily archive**: ninety days ending yesterday (`dailySnapshots/showcase-user/months/{YYYY-MM}`, the rows as
  `lib/utils/dailySnapshot.ts` shapes them), each day's total on the straight line from the monthly snapshot
  that precedes the window to today's 330 500, by class in today's proportions.
- **Ledger**: the ETF's last 12 months are 12 purchases of 3 units on the 5th, at prices rising from 109 to 120
  (about 350 € each, the plan's ETF share); the other 664 units and the BTP were bought whole 30 months ago. The
  plan of accumulation is active since the first of those twelve months.
- **Cashflow**, 24 whole months and the running one. Income, on the 2nd: «Stipendio Anna» 2 400 €, «Stipendio
  Marco» 2 100 €. «Spese Necessarie», 2 400 € a month: Mutuo 650 (the instalment that repays the loan), Spesa
  600, Asilo 500, Bollette 300, Trasporti 350. «Spese Non Necessarie», 900 €: Ristoranti 250, Tempo libero 200,
  Abbonamenti 50, Viaggi 400 — and 1 900 in the two Augusts in place of 400. In the running month every row sits
  between the 2nd and the 9th. A month keeps 1 200 € of 4 500: 26.7%, under the 30% that would raise
  `SavingsRateBadge` over the phone's first screen.
- **Budget**: ceilings on Spesa (650), Ristoranti (250), Viaggi (5 000 a year), Trasporti (350).
- **Dividendi**: the BTP's coupons, 525 € each, dated relative to the run like every other row: one received on
  the 5th of the running month (net 459.38 € after 12.5%), the earlier ones every six months back from it, the
  next one announced six months ahead; the calendar opens on the running month and shows the received coupon.
- **Previdenza**: Anna pays 200 € a month, the employer 100 €, the TFR 150 €, for the same 36 months.
- **Allocazione**: targets equity 60, bonds 20, cash 15, commodities 5, each naming its instrument; one active
  plan of accumulation of 500 € a month (ETF 350, BTP in lots 150) with its lock.
- **FIRE › Obiettivi**: one goal, «Anticipo seconda casa», 60 000 € due on 31 December five years after the
  run's year, as the census dates its goal; `goalBasedInvestingEnabled: true` in
  `assetAllocationTargets/showcase-user` (as the census fixture has it), the goal-driven targets off.
- **FIRE**: `userAge` 40, `withdrawalRate` 4, `plannedAnnualExpenses` 40 000, in the same document.
- **The account**: `vetrina@example.com`, uid `showcase-user`, password `test1234`, display name «Anna».
- **Hall of Fame**: not written by the seed; the run calls `POST /api/hall-of-fame/recalculate`, as the census
  does.
- **Impostazioni**: every other option in its default; `userPreferences/showcase-user` holds no field until the
  run writes the theme.

### 4.3 The two fixed texts (in `scripts/showcaseStory.ts`, stored by the seed)

**Assistente** — one thread in `assistantThreads` whose `title` is the question, «Quanto pesa la casa sul
patrimonio?», and whose `mode` is `'chat'`, with one exchange in its `messages`, shaped as `plantExchange` writes
it (`e2e/assistantRegister.ts:323`) with the reading `{ route: { intent: 'chat', period: { kind: 'none' },
webSearch: false, confidence: 0.9 }, source: 'router' }` (the `FREE_READING` of `e2e/assistant.chat.spec.ts`) —
the helper's default thread is a Registra one, whose follow-ups are dropped — and the two follow-ups stored on
the assistant's message. The answer:

```text
**La casa pesa il 42% del patrimonio netto: 140.000 € su 330.500 €.**

Vale 260.000 € e porta un mutuo residuo di 120.000 €. Senza la casa, il patrimonio investibile è di 190.500 €: 84.000 € in azioni, 30.000 € in obbligazioni, 39.000 € di liquidità, 32.000 € nel fondo pensione e 5500 € in oro.

Il peso scende da solo: ogni rata riduce il mutuo e il piano di accumulo aggiunge 500 € al mese alla parte investita.
```

Follow-ups: «E se i tassi salgono?», «Quanto manca all'obiettivo?».

**Consulente** — one document `allocationAdvice/showcase-user` in the status `applied`, with the fields
`plant('applied', 'headings')` writes (`e2e/consulenteReport.ts:125`) and every text of theirs replaced by the
story's — the helper's own are decoys («Fondo fenicottero», «ETF ornitorinco», a crypto share the story does not
have): `proposal.classes` equal to the story's targets, `proposal.summary` the report's § 1 sentence,
`proposal.goals` the one goal «Anticipo seconda casa» assigned half to Conto deposito and half to BTP 2035,
`proposal.risks` the report's § 7 first sentence, `reviewByIso` twelve months after the run, `strategy.markdown`
and `instruments.markdown` one sentence each taken from the report's §§ 2 and 3, `instruments.candidates` the
story's three instruments, `interview` and `revisionInterview` `{ rounds: [], skipped: true }`, `revisions: []`;
since 2026-12-08 the document also holds `diagnosis.markdown` (one sentence, the report's § 1) and the supervisor's
reading `supervisor` — `status: 'ready'`, `reportFinishedAt` the report's `finishedAt`, `canCorrect: false` (the
report is applied), `remedies`, `correction` and `recheck` null, `summary` «Il piano regge: resta una cifra da scrivere.» and
ONE finding, invented (owner, 2026-12-08), `severity: 'lieve'`: `what` «Il report dice di lasciare sul conto sei
mesi di spese senza scrivere la cifra: con 3.300 € al mese sono 19.800 €.», `why` «Senza la cifra non si vede che il
15% di liquidità, 23.775 €, la copre.», `verify` «Confrontare 19.800 € con il 15% dei 158.500 € che i target
governano.» — so the book has its page «Il supervisore» (doc/guide/consulente-supervisore.md), accented, with no
button of its own. U4 checks every figure of these texts against the story. And this report:

```text
## 1. In una frase
Più azioni e meno liquidità ferma: il piano porta le azioni al 60% in tre anni, senza vendere nulla.
## 2. L'allocazione proposta
Azioni 60%, obbligazioni 20%, liquidità 15%, oro 5%. Oggi le azioni sono al 53% e la liquidità al 25%: la distanza si chiude con le rate, non con una vendita.
## 3. Gli strumenti
Un solo ETF azionario globale ad accumulazione copre le azioni; il BTP 2035 resta fino a scadenza; l'oro sta in un ETC fisico.
## 4. Gli obiettivi
«Anticipo seconda casa», 60.000 € in cinque anni: metà sul conto deposito, metà sul BTP.
## 5. Casa, fondi pensione e illiquidi
La casa e il fondo pensione restano fuori dai pesi: contano nel patrimonio, non nel piano.
## 6. Cosa fare adesso
Versare 500 € al mese — 350 € sull'ETF azionario, 150 € in lotti di BTP — e lasciare sul conto sei mesi di spese.
## 7. Rischi e revisione
Un calo del 30% delle azioni toglie circa 25.000 €: è il prezzo dell'orizzonte lungo. Il piano si rivede tra dodici mesi.
```

(The weights of § 2 are on the 158 500 € the targets govern: ETF, BTP, cash and oro.)

### 4.4 The manifest (`scripts/screenshotsManifest.ts`)

```ts
/** The README's sections, in order. */
export type ShotGroup = 'Dashboard & Portfolio' | 'Cashflow' | 'Performance & History' | 'FIRE & Previdenza' | 'Hall of Fame & Assistente';

export interface Shot {
  /** The file's stem and the product's label, kebab-case. */
  name: string;
  /** The route, with its query. */
  route: string;
  /** The tab to open by its visible name, when the subject is not the route's first tab. */
  tab?: string;
  /** The tile to bring to the top of the viewport, by its eyebrow, after the step; absent = the page's first screen. */
  tile?: string;
  /** What else the run does before the picture — one of the named steps of scripts/screenshots.mts. */
  step?: 'open-dettaglio' | 'open-scheda' | 'calendar-view' | 'open-thread' | 'open-report';
  /** Also taken at 390 × 844: the first screen of the route and its `tab`, with no `tile` and no `step`. */
  phone: boolean;
  /** The README's section. */
  group: ShotGroup;
  /** The README's caption, in English: what the page answers. No figure. */
  caption: string;
}
```

`SHOTS`, in the README's order (the sections are the manifest's `group`):

| `name` | Route · tab · tile · step | 390 | Caption |
| --- | --- | --- | --- |
| `panoramica` | `/dashboard` | yes | Panoramica — how the month is going: the verdict over net worth, liquidity, cashflow, composition and goals |
| `patrimonio` | `/dashboard/assets` | yes | Patrimonio — what I own and what moved: the verdict, the tiles, and each household member's share |
| `allocazione` | `/dashboard/allocation` | yes | Allocazione — am I aligned with the plan, and what do I do with the next money |
| `accumulo` | `/dashboard/allocation?tab=accumulo` | no | Accumulo — is the accumulation plan working, and what to buy this month |
| `consulente` | `/dashboard/allocation/consulente` · step `open-report` | no | Consulente — the proposal read as a book (the text is a fixed sample, written by hand) |
| `analisi` | `/dashboard/analisi` | yes | Analisi — where the money goes and what changed: the spending ring beside its ranking |
| `analisi-sankey` | `/dashboard/analisi` · step `open-dettaglio` · tile «Flusso» | no | Analisi — the year's flow as a Sankey, by spending type |
| `analisi-scheda` | `/dashboard/analisi` · step `open-scheda` (the category «Spesa») | no | Analisi — a category's Scheda: the period's total, year by year, the trend and its rows |
| `dividendi-calendario` | `/dashboard/cashflow` · tab «Dividendi» · step `calendar-view` | yes | Dividendi — coupons received and announced, kept apart, day by day |
| `rendimenti` | `/dashboard/performance` | yes | Rendimenti — how much the portfolio returns, and against what |
| `rendimenti-consistenza` | `/dashboard/performance` · tile «Consistenza» | no | Rendimenti — every month's return as a heatmap |
| `storico` | `/dashboard/history` | yes | Storico — how I got here: net worth month by month and what drove it |
| `fire-calcolatore` | `/dashboard/fire-simulations` | yes | FIRE — the calculator's verdict over its three scenarios |
| `fire-monte-carlo` | `/dashboard/fire-simulations` · tab «Monte Carlo» | no | FIRE › Monte Carlo — the probability, the distribution and the scenarios compared |
| `previdenza` | `/dashboard/pension` | yes | Previdenza — is the pension fund working, contributor by contributor |
| `hall-of-fame` | `/dashboard/hall-of-fame` | yes | Hall of Fame — the best months and years, the record named first |
| `assistente` | `/dashboard/assistant` · step `open-thread` | no | Assistente — a question answered on the whole portfolio (the text is a fixed sample, written by hand) |

The eleven subjects of today, the five new ones and Analisi itself; `dividendi-calendario` stands for Dividendi at 390 (its first
screen, no step). `THEME_SHOTS` is derived: one per entry of `COSTUME_THEMES`, `name` `temi/<id>`, the route
`/dashboard`, the caption `<COLOR_THEME_META[id].name> — <its month in English>`, the month read from
`MONTHLY_THEMES` (`lib/constants/colorTheme.ts`, the calendar of decision 108) and named by a literal table of
the twelve English month names.

### 4.5 The run (`scripts/screenshots.mts`)

`npm run screenshots [-- --only=<name>] [-- --readme]`. With `--readme` it only rewrites the README's block. A
run, in order:

1. **Refuses** unless `FIRESTORE_EMULATOR_HOST` is set, the base is `http://localhost:3200`, the Italian day of
   the month is 10 or later, the Italian month is not January, and the server answers. It takes no `--email` and no `--base`.
2. **Seeds**: `e2e:seed:showcase`, `e2e:seed:profiles` (the census's two lines, `scripts/mobileCensus.mjs:396-399`),
   then signs in as the fixture (`login`, `:287`) and calls `POST /api/hall-of-fame/recalculate` (`:271-285`).
3. **A warm-up lap** opens every route once, so the first visit's writes (the ledger's baselines) are done.
4. **For each mode** (`light`, `dark`) and **each viewport** (1440 × 900 at scale 1; 390 × 844 at scale 2, with
   `isMobile` and `hasTouch` as the census has them, `:334-342`): a new context with `reducedMotion: 'reduce'`, `colorScheme` the mode, and an
   init script that stores next-themes' key `theme` as the mode; the account's `colorTheme` is removed (Default).
   Every shot: `goto`, the tab, the step, the tile scrolled to the top under the header, then **rest** — the
   fonts in, no skeleton, no running animation, six quiet frames over at least 150 ms (the conditions of `e2e/atRest.ts`, copied as a
   function of the script) — then the capture.
5. **The showcase**: for each costume theme, `userPreferences/showcase-user.colorTheme` written with the Admin
   SDK and the `color-theme` key stored by the init script (the account's value wins once signed in:
   `e2e/themeEgeo.ts:5-8`); the costume's module and faces awaited (`document.fonts.ready`, the costume's piece
   visible); both modes; then the field removed.
6. **The capture**: `const cdp = await context.newCDPSession(page)`, `Page.captureScreenshot` with
   `{ format: 'webp', quality: 82, captureBeyondViewport: false }`, the base64 written to
   `doc/screenshots/<name>[-390]-<mode>.webp`.
7. **Gates, each fails the run and names its shot**: a request to `/api/ai/` or to `/api/allocation-advice/` whose method is not GET
   (aborted by `page.route`); the instrument-profile route answered by Yahoo and not by the cache (the census's check:
   `profilesSourceOf`, `:354-357`, its listener, `:412-417`, the red exit, `:452-457`); a console error; a tab, tile or step not found; a file over 200 KB; the folder over 8 MB.
8. **Ends** by rewriting the README's block and printing the files, their sizes and the total.

The named steps: `open-dettaglio` opens Analisi's disclosure, closed by default
(`components/cashflow/analisi/DettaglioDisclosure.tsx:50`), by its trigger — the button named «Dettaglio»
(`:67-68`) — and waits for the tile «Flusso», which holds the Sankey
(`components/cashflow/analisi/tiles/FlussoTile.tsx:237`); `open-scheda` clicks the category «Spesa» in «Dove vanno i soldi» and waits for its Scheda;
`calendar-view` switches the payments tile to its calendar; `open-thread` opens the stored thread
(`?thread=<id>`); `open-report` opens the stored report at its first page.

The server for a run (SETUP.md gains the three lines): `npm run emulators`,
`npx cross-env ANTHROPIC_API_KEY=vetrina-nessuna-chiamata npm run perf:build`, and `npm run perf:serve` with no
`--env-local`. The key that is no key goes on the BUILD: the Assistente's page is prerendered and reads it there
(the process's value wins over a `.env.local`), so the composer is drawn; the server is started without one, so
no call could succeed even if one left.

### 4.6 The README's block (`renderReadmeBlock`)

```html
<!-- screenshots:start -->
> Recorded by `npm run screenshots` on an invented household: no figure belongs to a real account. Each image
> follows your light or dark scheme.

### Dashboard & Portfolio

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="doc/screenshots/panoramica-dark.webp">
  <img src="doc/screenshots/panoramica-light.webp" alt="Panoramica" width="1440" height="900">
</picture>

*Panoramica — how the month is going: the verdict over net worth, liquidity, cashflow, composition and goals*
…
<!-- screenshots:end -->
```

The groups, in order: **Dashboard & Portfolio** (`panoramica`, `patrimonio`, `allocazione`, `accumulo`,
`consulente`), **Cashflow** (`analisi`, `analisi-sankey`, `analisi-scheda`, `dividendi-calendario`),
**Performance & History** (`rendimenti`, `rendimenti-consistenza`, `storico`), **FIRE & Previdenza**
(`fire-calcolatore`, `fire-monte-carlo`, `previdenza`), **Hall of Fame & Assistente** (`hall-of-fame`,
`assistente`), **On a phone** (the ten first screens, each `<picture>` with `width="195" height="422"`, inline in
one paragraph so they wrap), **Themes** (the twelve Panoramiche, each `width="460"`, two per row in a table, the
caption under each). `alt` is the page's name; `width` and `height` are always written, so the README does not
jump while the images load.

## 5. Constraints and traps

- **The labels of this series never enter the code** (index rule 2).
- **WORKFLOW.md rule 6: no real data in a tracked file.** The script signs in as `vetrina@example.com` and nothing
  else; never run it on a server that holds the mirror for a tour without `mirror:remove` first — the mirror's
  account is not the one signed in, but a picture is checked by eye before it is committed (§ 7.C).
- **No dependency is added** (WORKFLOW.md rule 8): WebP comes from Chromium; `sharp` is in the tree only under
  `next` and is not imported.
- **A script cannot fake the SERVER's clock**: the Panoramica's summary is computed by the server for the Italian
  day. The fixture's dates are relative to the run, like the census's, and `page.clock` is never used here: the
  pictures name the month they were taken in.
- **The account's theme overrides `localStorage` once signed in** (`e2e/themeEgeo.ts:5-8`): the showcase writes
  both, and removes the field at its end — also when it fails (`try`/`finally`).
- **`reducedMotion: 'reduce'`** stops the app's motion, not the fonts' arrival nor a chart's first layout: the
  capture waits for rest, never for a fixed time.
- **Scale 2 at 390 gives a 780 × 1688 file**: the README prints it at 195 × 422.
- **Every rerun adds about the folder's weight to the repository's history**: redo the images when pages change,
  with `--only=<name>` where one page did; the PR states the folder's weight before and after.
- **The emulator build keeps the seasonal layers off** (`SEASON_DEFAULT_ON`): a picture taken in December wears
  no lights. **The month's theme is off on every build while the preference is absent** (`monthlyTheme`): the
  showcase account never sets it, so a page wears Default, or the theme the showcase writes.
- **The gold has no ticker**: an instrument with a market price and a ticker is asked to Yahoo by the
  Esposizione's profile route, and the run's gate is red on `source=yahoo`.
- **`plantExchange` and `plant` are models, not calls**: their defaults write a Registra thread and decoy nouns
  (§ 4.3); the seed writes its own documents in their shape.
- **The fixed texts are words of the product's voice shown as samples**: both captions say «a fixed sample,
  written by hand». They are never passed off as a model's answer.
- **`scripts/showcaseStory.ts` imports nothing from Firebase**: the manifest's test and the story's test run in
  the `node` project without the emulators.

## 6. Tests per level (each with the mutation that proves it)

| # | File | Asserts | Mutation that must turn it red |
| --- | --- | --- | --- |
| U1 | `__tests__/screenshotsManifest.test.ts` (new) | `SHOTS`: seventeen rows — names unique and kebab-case, every route starts with `/dashboard`, every `group` is one of the five; the `phone` rows are exactly `panoramica`, `patrimonio`, `allocazione`, `analisi`, `dividendi-calendario`, `rendimenti`, `storico`, `fire-calcolatore`, `previdenza`, `hall-of-fame` (the phone shot takes the route and the `tab`, never `tile` nor `step`); every caption is 30–160 characters with no «€»; `THEME_SHOTS` has one row per `COSTUME_THEMES` entry, each caption ending with the English name of the month `MONTHLY_THEMES` gives its id, no month twice; the source of `scripts/screenshots.mts` holds no `--email`, no `--base` and the literal `vetrina@example.com` once | add `--email` to the script's arguments |
| U2 | `__tests__/screenshotsManifest.test.ts` | `doc/screenshots/` holds exactly the files the manifest names — `<name>-light.webp` and `-dark.webp` for every shot, `<name>-390-…` for the ten, `temi/<id>-…` for the themes — and no other file; each starts with `RIFF` and holds `WEBP` at byte 8; none is over 200 KB; the total is at most 8 MB | leave one `.png` in the folder |
| U3 | `__tests__/screenshotsManifest.test.ts` | the README's text between the two markers equals `renderReadmeBlock()`; every `src` and `srcset` of the block is a file of the folder; every `<img>` has `alt`, `width` and `height`; every `<picture>` has one dark `<source>` | edit a caption in README.md by hand |
| U4 | `__tests__/showcaseStory.test.ts` (new) | the story's totals: investable 190 500, the house net 140 000, net worth 330 500, the share 42; a month's income 4 500 and spending 3 300, its savings rate under 0.30; the targets sum to 100; the last snapshot is 329 300 and no snapshot is negative; the twelve purchases of the plan's year are 3 units each and their sum with the earlier 664 is 700; every euro figure of the Assistente's answer, of the report's sections and of the Consulente document's other texts is one of the story's (`260.000`, `120.000`, `140.000`, `330.500`, `190.500`, `84.000`, `30.000`, `39.000`, `32.000`, `5500`, `500`, `350`, `150`, `60.000`, `25.000`) and the report's two percentages of today (53, 25) are the story's weights rounded | set the ETF to 800 units |

The run is the browser's proof: its gates (§ 4.5, step 7) are red on a model call, a network quote, a console
error or a missing subject. No Playwright spec is added to the suite: the suite does not write tracked files.

## 7. Guided verification (WORKFLOW.md § 2)

A. `npx tsc --noEmit`, `npm run lint`, Vitest under the three zones, `npx knip` (the two scripts are entries of
`package.json`), `npm run build`. B. The whole run, detached, from the 10th of the month on: emulators,
`perf:build` with the key that is no key, `perf:serve` without `--env-local`, `npm run screenshots`; its last lines — 78 files, the
total — in the session's notes. A second run on the same day: the same 78 names, no gate red. C. **Every picture,
by eye, before it is tracked**: the session opens a contact sheet (a throwaway HTML page of the 78 files, light
beside dark) and reads each for — a figure that is not the story's, a name that is not Anna, Marco or an asset of
§ 4.2, an email other than `vetrina@example.com`, a skeleton, a spinner, a clipped tile, a development badge, a
seasonal ornament, an empty chart, a stale-price mark («prezzo fermo dal …») on a Patrimonio row; the showcase, each costume beside its comp
(`doc/esperienza/comp/NN-<nome>-panoramica.html`). D. The README rendered (GitHub's preview of the branch, light
and dark scheme of the browser): each pair follows the scheme, the phone row wraps, the themes' table holds two
per row. E. `git status`: the eleven PNGs deleted, 78 WebP added, nothing else under `doc/screenshots/`. F. **The
owner**: reads the contact sheet and the README's preview, and says which picture he wants retaken or which page
shows a state he does not like; the session retakes with `--only`. G. The contact sheet deleted; processes
stopped by PID.

## 8. Putting it into service

Nothing to deploy: scripts, images and a README. The fixture exists on the emulators only.

## 9. Documentation

- `doc/guide/screenshot.md` (new, with its stub in AGENTS.md § 3) — the run, the fixture's story and why it is
  not the census's, the manifest as the one source, the gates, how to add a page (a row, a run with `--only`),
  how to add a theme (the showcase's test turns red until its picture exists), the weight's ceiling; blind
  spots: the month named in a picture is the run's, a rerun rewrites every file even when a page did not change
  (WebP's encoder is deterministic for equal pixels, a count-up's last frame is not).
- SETUP.md — a step «Redo the README's screenshots»: the three lines of the server and the run.
- `doc/guide/e2e-emulatori.md` — line 7, the seeds' list, gains `e2e:seed:showcase` and its fixture in one line.
- README.md — the block; § Documentation names the guide.
- CLAUDE.md — Testing: one line (`npm run screenshots`); «Latest» replaced.
- `doc/esperienza/README.md` § 6 — the row of 71 to `implemented`.

## 10. Declared out of scope

- A video or an animated image; a screenshot of a dialog, of an email or of the PDF.
- The landing's sample tiles (they are components on a sample profile, not pictures).
- The seasonal layers and the month's theme in a picture.
- A picture per costume of pages other than the Panoramica; the icon sets' sheets.
- Running the script in CI, or comparing pictures as a test (the neutrality baseline is the suite's own tool).
- A full-page strip, a 768 picture, a picture of Impostazioni.

## 11. The prompt that implements it

```
Ciao, in questa sessione vorrei implementare la spec doc/esperienza/ESP-71-screenshot-del-readme.md

Contesto, prima di toccare qualsiasi file (le regole del repo cambiano il modo di lavorare):
- Leggi WORKFLOW.md (regole di sessione e di collaudo; l'ultima sezione dice come si
  applicano in questo repo)
- Leggi AGENTS.md (pattern, convenzioni, gotcha)
- CLAUDE.md (l'indice: che cos'è e dove sta ogni cosa, lo stato corrente) è già nel
  contesto: usalo per trovare la guida giusta
- Leggi la spec per intero e l'indice della serie doc/esperienza/README.md (decisioni, contratti
  condivisi, regole della serie)
- Leggi doc/guide/e2e-emulatori.md (i fixture e i loro seed), doc/guide/prima-schermata.md (il
  censimento: lo script di questa spec ne copia l'ossatura), doc/guide/e2e-playwright.md,
  doc/guide/temi.md (§ Il costume: l'account vince su localStorage), doc/guide/assistente.md (§
  Streaming, threads, memory) e doc/guide/consulente.md (il documento `allocationAdvice`); apri
  `scripts/seedCensusE2E.mts`, `scripts/mobileCensus.mjs`, `e2e/consulenteReport.ts`,
  `e2e/assistantRegister.ts` e `e2e/atRest.ts`: sono i modelli da cui copiare
- Leggi COMMENTS.md e DEVELOPMENT_GUIDELINES.md: il codice che scrivi li segue

Prima di tutto: lancia `node ~/.claude/processi-collaudo.mjs` (conta gli script di collaudo e i servizi
che questo repo usa — emulatori Firebase, server Next — ancora accesi; la seconda riga dell'output
dice quali servizi ha cercato). Se trova qualcosa non è di
questa sessione, che è appena iniziata: quelli «di un'altra sessione aperta» non si toccano; quelli
«di nessuna sessione nota» me li nomini (cosa, da quanto) e li chiudi con `--chiudi --anche-ignote`
solo dopo il mio sì. Dimmelo in una riga: «processi: nessuno» oppure l'elenco.

Se il repo ha un lockfile: lancia l'audit del gestore di pacchetti e confrontalo con
doc/guide/dipendenze.md (regola 8 di WORKFLOW.md). Rispondimi in una riga: invariate dal
<data>, oppure gli avvisi nuovi; quelli nuovi li registriamo nella guida con una decisione,
non si aggiorna nulla in questa sessione. Se la guida manca, creala.

Prima della prima modifica: controlla il branch attivo (git branch --show-current) e crea
il branch di sessione da lì. Mai modificare un file sul branch di integrazione.

Crea SESSION_NOTES.md per tracciare il lavoro (non tracciato: a fine sessione si riversa
nei documenti e si cancella).

Ogni dubbio o scelta che spetta a me me la chiedi SUBITO con AskUserQuestion, una scelta
per domanda, a gruppi di quattro: mai un «da decidere» lasciato nel codice, nei documenti o
nel riassunto. Se serve un comando che solo io posso lanciare (produzione, un login
interattivo), dammelo una riga alla volta con l'esito atteso.

Tre cose PRIMA di scrivere codice. Uno: controlla che la spec che precede questa nell'ordine sia
implementata e ritirata (la sua riga non è più nell'indice § 6 e il ritiro è nel git log di develop), che
nell'indice § 6 non resti nessun'altra spec e che `COSTUME_THEMES` e `MONTHLY_THEMES` abbiano dodici nomi:
questa è l'ULTIMA, fotografa le pagine come la serie le lascia. Se manca qualcosa, dimmelo: decido io se
fare intanto il solo insieme principale. Due: controlla che sull'emulatore non ci sia il mirror del mio account (`npm run
mirror:remove` se c'è, dopo il mio sì). Tre: guarda il giorno del mese: prima del 10, e per tutto
gennaio, lo script si rifiuta, e la corsa del § 7.B si fa dal 10 in poi.

Implementa la spec così com'è scritta, nell'ordine: la storia e i due testi fissi (§ 4.2, § 4.3) con
U4; il seed (§ 4.1) e una visita a mano delle tredici rotte del manifesto (diciassette soggetti) sull'account `vetrina@example.com` —
ogni pagina deve avere qualcosa da mostrare: se una è vuota, la storia va completata e me lo dici;
il manifesto e `renderReadmeBlock` (§ 4.4, § 4.6) con U1 e U3; lo script (§ 4.5) coi suoi cancelli;
la corsa intera (§ 7.B), poi U2; il foglio di contatto del § 7.C letto immagine per immagine; il
README (§ 7.D); i documenti del § 9 e la riga 71 di doc/esperienza/README.md § 6 a `implemented`.
OGNI test del § 6 va visto rosso con la sua mutazione prima di tenerlo. I due testi fissi e le
didascalie sono scritti nella spec: copiali, non riscriverli.

Nessun modello si chiama in questa sessione, e lo script lo garantisce: ogni richiesta a `/api/ai/` o
a `/api/allocation-advice/` che non sia una GET viene rifiutata e fa fallire la corsa. La chiave
`ANTHROPIC_API_KEY=vetrina-nessuna-chiamata` non è una chiave e va messa sul BUILD (`perf:build`), non sul
server: la pagina dell'Assistente è prerenderizzata e la legge lì; serve solo a far disegnare il campo. Il
server parte senza `--env-local`, quindi senza alcuna chiave.

Fermati e chiedimi se: in un'immagine compare una cifra, un nome o un'email che non è della storia
inventata; lo script avrebbe bisogno di un'opzione per scegliere l'account o il server; serve una
dipendenza nuova (per il WebP o altro); una pagina chiama il modello o Yahoo da sola, senza un
gesto; una pagina del manifesto non ha la scheda, la tessera o il passo nominato (il nome è
cambiato: dimmi quello nuovo, non indovinare); la cartella supera 8 MB o un file 200 KB alla qualità
scritta; un costume nella vetrina non somiglia al suo comp; il README su GitHub non segue lo schema
chiaro/scuro.

Collaudo: § 7 (A–E da te, con script usa-e-getta; F la faccio io quando mi dici «pronto»). Un
branch, un commit, solo dopo il mio OK con il riassunto del diff. SESSION_NOTES.md non si committa.
A commit in develop, ricordami la PR develop → main (regola dell'indice § 8).

Oltre ad automatizzare le fasi B–E del collaudo, automatizza anche la F, il giro guidato di
WORKFLOW.md § 3, sul mirror: all'inizio della sessione, prima di toccare il codice, cattura sulla
base di partenza le schermate di ciò che cambierà; a lavoro finito ricatturale identiche, con le
fixture ancora vive. Poi dammi l'esito del collaudo in un artifact che spieghi il collaudo fase per
fase e, per ogni schermata, mostri il prima e il dopo come una coppia: al clic si aprono insieme a
schermo intero, alla stessa scala, con un cursore da trascinare per confrontarle e la barra
spaziatrice per alternarle sullo stesso punto.
```

Model: **Opus 5.5**, effort **medium** — a fixture, a script with safety gates and seventy-eight
tracked images in a public repository, each read by eye before it is committed.
Estimated size: L (4 new scripts, `package.json`, 2 new Vitest files, 78 images replacing 11,
README's block, 6 documents).
