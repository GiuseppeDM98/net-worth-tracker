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
- `lib/utils/proposalExposure.ts` — money → exposure (`computeProposalExposure`, `buildAppliedTargets`, `exposureToAssetFields`).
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
  as the instrument's own without its code, when the class has sub-categories; a recorded leg goes where the user filed it.
  Pins stay on their level, never on the leg.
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
- **The search keeps its ceiling of 20 searches**: many pinned ISINs leave fewer for the rest.
- **No lookup from an ISIN to its listings without the agent**: an ISIN the search finds no symbol for is created with
  no price.
- **A name that matches several held instruments takes one**, where Allocazione sums them.
- **The same code on two leaves buys once.**
- **A code changed in Impostazioni after the plan was written reaches the plan when it is written again.**
- **A pinned ticker with no fresh quote is created in euro with no price.**
- **A pinned instrument that is an account, a property or a pension fund is not bought, and no line says so.**
- **Under goal-driven targets a class's code is not in the effective targets**: the plan reads the stored ones.
- **The Assistente's rows show the pins only where it has rows** (doc/guide/assistente.md).
