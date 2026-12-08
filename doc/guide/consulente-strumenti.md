# Allocazione › Consulente, gli strumenti: quelli scelti dall'utente, quelli a leva

> **When to open this guide** — whoever touches what the user pins on the allocation targets and what the Consulente
> does with it: `lib/utils/{targetInstruments,instrumentCodes}.ts`, `components/settings/allocation/InstrumentCodeField.tsx`,
> `planConsulenteHandoff` (`lib/utils/allocationAdviceHandoff.ts`), `restorePinnedSubTargets` and
> `buildTargetsFromProposal` (`lib/utils/allocationAdviceApply.ts`), `readUserPins` in
> `lib/server/allocationAdvice/run.ts`; and, since 2026-12-03, how a named instrument is recognised (`instrumentMatch.ts`) and what a
> fund with leverage does to the proposal (`proposalExposure.ts`). Born on 2026-12-02 beside `doc/guide/consulente.md` (the run) and
> `doc/guide/consulente-piano.md` (the operating plan and «Applica»).

## Files

- `lib/utils/instrumentCodes.ts` — the «Ticker o ISIN» as text (`parseInstrumentCode`, `normalizeInstrumentCode`,
  `INSTRUMENT_CODE_INVALID`, `hasInstrumentField`) and the Allocazione page's match (`matchesSpecificAsset`). Apart
  because `assetAllocationService` loads it on EVERY page: importing it from `targetInstruments.ts` cost every route
  1,1 KB gz (perf:budget, 2026-12-02).
- `lib/utils/targetInstruments.ts` — the leaves (`listTargetLeaves`), the asset a leaf names (`findLeafAsset`), the type
  (`typeOfLeaf`, `instrumentTypeFromQuote`), what «Applica» carries over (`preserveUserInstruments`), the tick's
  sentence (`describeDroppedInstruments`), the prompts' block (`formatUserPinsForPrompt`).
- `lib/utils/instrumentMatch.ts` — the instrument a report names against the candidates and the assets
  (`splitNamed`, `splitInstrumentList`, `matchNamedInstrument`): ONE rule for the hand-off and the exposure.
- `lib/utils/proposalExposure.ts` — money → exposure (`computeProposalExposure`, `planAppliedTargets` with its
  `LegRename`s, `buildAppliedTargets`, `planLegNames`, `fundLegName`, `exposureToAssetFields`).
- The field in Impostazioni: doc/guide/impostazioni.md § The «Ticker o ISIN» of a leaf.
- **Suites to run after a change here**: `__tests__/targetInstruments.test.ts`, `subTargetEditor.test.tsx`, `assistantTargetsBlock.test.ts`, `instrumentMatch.test.ts`,
  `proposalExposure.test.ts`, and the
  pins' cases in `allocationAdvice{Apply,Handoff,Prompts,Run}`, `operatingPlan{,Facts}`, `advicePlan`,
  `consulenteBook{,Plan}`, `useAdviceQuotes`, `yahooFinanceService`, `modelPortfolio`, `settingsDraft`,
  `allocationTargetValidation`, `leverageAwareAllocationUtils`; browser: `e2e/settings{,.mobile}.spec.ts` (the field) and
  `e2e/allocation.consulente.plan.spec.ts` (the click keeps them, creates and buys the coded one).

## Rules

- **A leaf carries the choice** (owner, 2026-11-23): a class without sub-categories, a sub-category without specific
  assets, each specific asset. `instrument` is ONE optional field, upper-cased: twelve characters shaped as an ISIN are
  an ISIN, anything else a Yahoo ticker. **A ticker fixes listing and currency** (a Nasdaq symbol is in dollars); an
  ISIN leaves the listing to the exchange given to the Consulente. A specific asset is a choice also without a code.
- **An ISIN in a sub-category's name** («Globale (IE…)») is read as its code while the field is empty, in the USER's
  stored targets only (`isinInNames`): a name a proposal wrote is never the user's choice.
- **The block «SCELTE DELL'UTENTE SUI TARGET»** goes to the strategy and the interview (last in the context), the
  search, the review and the revision, in the USER content, only when something is pinned: the systems stay identical
  for every user. It is read from the targets document, not from the context's rows (an account with nothing invested
  has no rows and still has pins). What each may not do: the strategy keeps the exact names, proposes and re-weighs no
  specific asset; the search proposes no other candidate, looks a held-by-nobody ISIN up first and never a ticker; the
  review and the revision neither rename nor remove a pinned level nor change its instrument.
- **The round before a revision knows the rule too** (2026-12-03, seen on the mirror tour): asked to drop a pinned sub-category, it answered that
  «Applica» would remove it, while the revision keeps it. It now says in the `note` what to do in Impostazioni, and asks nothing about the weight.
- **The guard after the review and a revision** (`reportFromReview` in `run.ts`, one function for both): a pinned
  sub-target gone from the answer comes back (`restorePinnedSubTargets`) with the report's note «Nota: «X» resta nei
  target com'era…»; the reference is the strategy's proposal for the review, the previous REPORT's for a revision. An
  answer whose proposal cannot be put right — it lost the whole class — is refused and logged: the text stays and the
  reference proposal stands (2026-12-02).
- **«Applica» keeps what the user chose**: `buildTargetsFromProposal(proposal, current)` carries the third level with
  its weights and the codes wherever the level survives BY NAME (case and spaces aside), never by position; the
  percentage is the proposal's. What leaves with a dropped level is said under «I target», one line per level («Azioni ›
  Tematici: Alfa, Beta escono dai target con la sottocategoria.»). The click re-reads the settings before it
  writes (2026-12-02): a code typed in another tab is not lost.
- **The hand-off's first branch** (`planConsulenteHandoff(…, userTargets)`): a level with pins takes the user's leaves,
  never the report's instrument nor the candidates. Held → matched, with `wantedPct` on a specific asset; not held with
  a code → created, named as the user wrote it, else the candidate's name, else the code with `nameFromQuote` (a candidate named by the
  code itself has no name, 2026-12-03: the first real run created «IE…» as the name); not held
  with no code → `outOfPlan`. A level without pins takes the report's instrument, matched as § Money and exposure says.
- **The plan's facts**: `wanted { pct, group }` on an instrument («peso voluto nella sotto-categoria …» on its row), the
  section «Fuori dal piano» only when it has rows. A `pinnedTicker` has ONE symbol, the user's: never a candidate's.
- **The reconcile's two rules** (12 and 17 of the seventeen): the specific assets of one sub-category that the plan
  BUYS split what it gives them together in proportion to the user's weights, before the limits of «Criteri del
  modello», which win; each `outOfPlan` name adds «X non ha un ticker né un ISIN: il piano non lo compra.», last —
  but before the blocking reason of an unusable plan, because «Applica» shows `corrections.at(-1)`. At the click
  `refreshOperatingPlanFacts` drops `wanted` from the held keys: the stored quotas already follow the weights, and a
  second pass would undo a limit the first applied (2026-12-02).
- **What the click creates**: the quote's `quoteType` gives the type when its class is the leaf's
  (`LEDGER_TYPE_CLASS`; a fund sits in any class), the quote's name replaces a placeholder one, a pinned ticker is kept
  also without a fresh quote. `findAdviceInstrument` matches by ISIN, then by ticker, then by name: an instrument
  renamed in Patrimonio is not created twice. `fetchQuote` (`useAdviceQuotes.ts`) copies the route's answer field by
  field: a field added to the service and not there never reaches the click, and the tests on a faked quote stay green.

## Money and exposure — a fund with leverage (owner, 2026-12-03)

- **The owner types the same thing the Consulente writes** (2026-12-07): the instrument form takes a composite ETF's legs
  as exposure per 100 € (90 + 60) and stores `composition` 60/40 × `leverageRatio` 1,5 — the document «Applica» creates
  (`lib/utils/compositionExposure.ts`, doc/guide/patrimonio.md § Two-Step Create Dialogs). And a plan typed by hand as
  money is converted by Impostazioni's «Converti in esposizione» through this section's own functions
  (`computeProposalExposure`, `buildAppliedTargets`; doc/guide/impostazioni.md).
- **Two measures, never compared as one.** The proposal splits MONEY (its classes sum to 100); Allocazione and its targets read
  EXPOSURE (`expandAssetExposure`: composition × `leverageRatio` over the market base). 100 € of a fund that invests 90 in
  equities and 60 in bond futures are 90 and 60: composition 60/40, leverage 1,5. The invariant, held by
  `__tests__/proposalExposure.test.ts`: **a portfolio bought as the proposal says reads no gap against the targets
  «Applica» writes**.
- **Where the mix comes from**: the asset as Patrimonio records it, else the candidate's `exposure` (per 100 € of money, by class;
  a malformed one loses the key, never the candidate). An asset held but recorded plain counts in its own class, because the page
  will count it so, and the report says it (`unrecorded`).
- **`buildAppliedTargets` is `buildTargetsFromProposal` read as exposure**; with plain instruments it returns the SAME document. Above
  100 the sum is a target leverage (`deriveTargetLeverageRatio`). A leg in another class is a sub-category of that class, named
  by `fundLegName` (below) when the class has sub-categories; a recorded leg goes where the user filed it.
  Pins stay on their level, never on the leg.
- **A fund's leg in another class is named by the fund's TICKER** (`fundLegName`, owner, 2026-12-07: «NTSG», not a
  description): the stem of `displayTicker`, else of `ticker`, before the first dot, space or hyphen
  («NTSG-ETFP.MI» is «NTSG»), upper case; the name without its code when there is no ticker or the stem is an ISIN. One rule for a fund the Consulente CREATES
  (`exposureToAssetFields` gives the new leg that name) and for one already HELD.
- **«Applica» names a HELD fund's leg in Patrimonio, then writes the targets** (owner, 2026-12-07, in place of the
  block of the same morning). A held fund whose leg in another, divided class carries NO sub-category would get a row
  nothing carries (0 € held, «compra» for ever, money sent to it by «Versa»). `planAppliedTargets` returns the targets
  AND the `LegRename`s (`assetId`, `legIndex` — null for a leveraged asset with no composition, which takes
  `subCategory` on the asset itself —, the class, the name); the page says each one under the tick «I target»
  (`describeAppliedLegNames`, `data-leg-name`: «In Patrimonio la parte in Obbligazioni di «X» prende la sottocategoria
  «ORNI», la stessa riga dei target.»). The click re-plans on the settings it has just read and writes the LEGS FIRST
  (`applyAssetSubCategoryPatches` of `subCategoryRenameService`, on the server's copy of the assets, reason
  `advice_leg_named`), then the targets: a failure in between leaves a named leg with no row, which the next «Applica»
  reads as already named. `planLegNames` on the fresh assets: a leg already named as wanted is no patch; a leg named
  otherwise meanwhile, moved to another class or gone means `changed` — nothing is written (`PatrimonioChanged`,
  `APPLY_PATRIMONIO_CHANGED`), assets and settings are re-read. A rename is planned only for what the targets WRITE: not
  for a leg in a class the proposal does not divide, one with a name of its own, a sleeve at 0% (the fund is being sold)
  or a leg in a fixed reserve. Two funds on one sleeve take two rows, one per ticker. **Every copy of the instrument
  is named** (`copiesOf`: the same ISIN, else the same ticker — one row per holder or per broker): the report finds
  one of them, the row counts them all; a copy already named gives the others its name as it is spelled, whichever
  copy the report found (`legsOfHeld`). The invariant above holds after
  the naming, and a second «Applica» plans no rename (`__tests__/proposalExposure.test.ts`,
  `e2e/allocation.consulente.plan.spec.ts`). Impostazioni's «Converti in esposizione» writes no asset and keeps
  refusing (`findAppliedTargetsObstacle` = the first rename; `unnamed-leg` of `lib/utils/targetsExposure.ts`).
  **A fund the plan CREATES takes the name at the click, not from the stored plan** (`foreignLegNameOf` in
  `buildAdvicePlan`, on `document.instruments.candidates`; the candidate by `findPrefillCandidate`, the fund's own
  sleeve first — one ISIN may sit under two sleeves with two listings' tickers): an operating plan written before this rule carries the
  old name on the leg, and the row would be written under today's. **Blind spot, older than this rule**: a held
  instrument the proposal files under a sub-category of its OWN class that Patrimonio does not record there (a plain
  ETF with no sub-category, a fund's own-class leg with none) is not moved by «Applica» — its row reads 0 € until the
  user files it.
- **What carries a mix is created as a fund** (`carriesMix`, owner, 2026-12-03): type `etf` with its `composition` and
  `leverageRatio`, whatever its level (a specific asset of Azioni or Obbligazioni, an Italian ISIN) and its quote say, because
  the targets already count that exposure; never priced as a bond, also from a plan stored before (`isIsinPricedBond`).
- **The prompts**: the strategy proposes money and argues on exposure (what the added leg earns, minus its financing; a fall of
  equities and bonds together; a user's wrong expectation is corrected); the review and the revision read the block «ESPOSIZIONE
  REALE», computed by the app on THEIR base proposal, in the user content and only when there is one.
- **The context** shows a leveraged holding's exposure per 100 €, and compares the targets with exposures when there is leverage
  (doc/guide/assistente.md).
- **A named instrument is recognised in every form seen** — «Nome», «Nome (TICKER)», «Nome (TICKER, ISIN)», «(TICKER) — ISIN non
  verificato», an ISIN used as the ticker («GB00….SG»). Capitals that describe it are no ticker (`NOT_A_TICKER`: a share class,
  «ETC», «UCITS», «MOT», a year): read as one, they priced a fund as another security and made a BTP an ETF (2026-12-03).
- **Two known ISINs that differ are two instruments** (`withoutOtherIsins`, owner, 2026-12-03), whatever the name or the ticker
  says, in the report's match and in `findAdviceInstrument`. One exception: a candidate the search read as already held, because a
  BTP Valore has an ISIN for who subscribed it and another on the market.
- **A note in brackets is not the name** (2026-12-08): «Titolo (posseduto, scad. 2035)» carried no code, so the whole string
  was the name and a held bond matched neither its asset nor the candidate with its ISIN — it came back as one to create.
  `splitNamed` now ends the name before brackets of words; brackets of descriptors only («(Acc)», «(UCITS ETF, HEDGED)», a
  year — `NOT_A_TICKER`) stay in it. The search's sleeve of a sub-target is found the same way (`findSleeve`: by name, else
  by the name without its closing brackets when exactly ONE sleeve answers), in the hand-off, the exposure and the plan's
  facts. The contract says it too: a sub-target's name and `instrument` carry no note.
- **Words the search found nothing for are no instrument** (2026-12-08): «… da scegliere» with no candidate, ISIN nor ticker
  goes among the hand-off's `unnamed` (once per sub-target), never an ETF created from a sentence.
- **The inner weights «Applica» rewrites are said in money** (`lib/utils/adviceInnerWeights.ts`, pure, 2026-12-08): the report
  compared the classes and was silent on the sub-categories the click replaces. `innerWeightChanges` lists every
  sub-category whose weight INSIDE its class moves against today's targets (0,05 points and above; new, or leaving), in
  percent of the class and in euro on Allocazione's base; `describeInnerWeightChange` writes the sentence, shown on the
  proposal's page and under the tick «I target», and handed to the review, the revision, the correction and the
  supervisor as the block PESI INTERNI CHE CAMBIANO.
- **The search reads each row's «perché»** (2026-12-08): the list of sub-targets it is given (`sleeveLines`) closes every row on
  ` | perché: …` — the sub-target's rationale, the class's where it has none — and the contract points THERE for the horizon a
  bond covers, the inflation protection and the year it must end in: the search never reads the proposal's text, and before
  this it was sent to a text it did not have.
- **The saved listing is the user's** (2026-12-08): the block QUOTAZIONI SALVATE (`formatSavedListings`: ticker, trading
  currency, last saved price of every quoted instrument held or created for a plan; a bond's price, a percentage of par, is
  not printed) goes to the instruments search, the review, the revision, the correction and the supervisor.
  `SAVED_LISTINGS_RULE`: never another trading currency, exchange or price for an instrument of the block; a source that
  reports another listing is said as such; the trading currency is not the currency of what the fund invests in.
- **A bond's saved ISIN opens its line** in the OBBLIGAZIONI block («ISIN salvato IT…», 2026-12-08: no model could
  see which code was saved, to check a tranche or a listing against it). **Never a premium** (owner, the same day): a
  retail government bond is placed under one code, which carries the right to the final premium, and quoted under
  another, which the units take when they are sold — the code a user saves is the quoted one, the only one a price is
  read on. A real report read that code beside the premium and wrote that the bond does not give it, against the
  app's own count on the units bought at issue. So when a single prints its premium the block closes the singles with
  `BOND_PREMIUM_NOTE` (once: the premium is the app's, the saved code is the quoted one and no reason to doubt it),
  and the supervisor's system holds the same fact among what is not a point.

## The reserve's place and the bonds' two jobs (owner, 2026-12-03)

- **The reserve**: the strategy says what stays on the account (the expenses near, a cushion) and what goes in a money-market fund,
  from when and why, or why not today; the review may not lose it. The operating plan never buys a money-market fund.
- **The bonds do two jobs, kept apart**: a sum at a date (the goals) and the portfolio's stability. The second is ALWAYS said, zero
  included, and counts the bond leg of a fund with leverage — which gives no sum at a date and serves no goal.

## Per-page blind spots

- **A leg's row may come back as a sub-target**: the next path reads «Efficiente» under Obbligazioni among the targets, and only a
  sentence of the prompt says it is not one to propose.
- **The book's «oggi» is money by composition, without leverage**: the exposure is the block under the classes.
- **A report written before 2026-12-03 has no `exposure` on its candidates**: its instruments read as plain, and a revision does not
  search again. A new path does.
- **Specific assets inside a sub-category whose legs mix classes keep the user's weights, which the page reads on exposure.**
- **The search's mix is the model's reading of the fund's page**: it is the owner's to check on the created asset. A market-neutral
  or long/short fund's leverage (2026-12-03) multiplies a spread, not an exposure to the class: its «Leva» stays empty.

- **The Consulente neither proposes nor re-weighs specific assets** (owner, 2026-11-23): they are the user's.
- **A sub-category the STRATEGY renames is a dropped one**: the guard compares the review with the strategy, and
  «Applica» says what leaves.
- **«Chiedi una modifica» cannot remove a level that carries the user's instruments**: the note says to take them out
  in Impostazioni first.
- **A word in capitals the list does not know is still read as a ticker** («(XYZ)»): the list is `NOT_A_TICKER`.
- **A specific asset with a code is still matched by its name when no ISIN answers** (`findLeafAsset`), also on an asset with
  another ISIN: it is the Allocazione page's own rule for that row (`matchesSpecificAsset`).
- **A bare ticker may match another listing of the same symbol already held** («ALFA» and «ALFA.MI»): the exact one
  wins when both are there.
- **The search has thirty searches a request, two requests** (2026-12-08; twenty in one before): many pinned ISINs
  still leave fewer for the rest of their half.
- **No lookup from an ISIN to its listings without the agent**: an ISIN the search finds no symbol for is created with
  no price.
- **A name that matches several held instruments takes one**, where Allocazione sums them.
- **The same code on two leaves buys once.**
- **A code changed in Impostazioni after the plan was written reaches the plan when it is written again.**
- **A pinned ticker with no fresh quote is created in euro with no price.**
- **A pinned instrument that is an account, a property or a pension fund is not bought, and no line says so.**
- **Under goal-driven targets a class's code is not in the effective targets**: the plan reads the stored ones.
- **The Assistente's rows show the pins only where it has rows** (doc/guide/assistente.md).
