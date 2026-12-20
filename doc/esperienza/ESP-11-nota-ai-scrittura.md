# ESP-11 — The AI's note, written: the month's reader, the two model calls, the store, the fifth cron, the manual command

> Series `doc/esperienza/` (index: [README.md](README.md)). Depends on: ESP-10 (C11 `detectMonthShocks`, C12 the
> sentences, the meter's `marketByAsset`) and ESP-06 (the export of `fetchExpenses`). Feeds ESP-12 (edit, remove,
> restore), ESP-13 and ESP-14 (the surfaces). Adds contracts C13 (`types/monthNote.ts`), C14
> (`lib/server/monthNoteStore.ts`), C15 (`lib/utils/monthNoteText.ts`). Written on 2026-12-05; every `file:line`
> is cited @ a17ae44d (the function's name is the anchor). Owner's point 7; decisions 37, 49, 50, 56, 57, 58, 60, 125,
> 154 (the house bought, added on 2026-12-20).

## 1. The problem today (evidence on the code)

- **Nothing writes a note unasked.** A Storico note is the user's (`lib/services/snapshotService.ts ›
  updateSnapshotNote`, 147), a Hall of Fame note is the user's (`lib/services/hallOfFameService.ts ›
  addHallOfFameNote`, 149–209); the written principle is «THE PROPOSAL PROTOCOL: the AI never writes»
  (AGENTS.md:544; doc/guide/assistente.md:324–325).
- **The server can build the Driver, but not for this purpose.** `lib/services/assistantMonthContextService.ts ›
  buildAssistantMonthContext` (831–920) reads snapshots, the month's expenses, settings, assets and the three
  registers and returns a bundle of aggregates and capped lists — the cashflow as totals with the top 5 expenses
  only (`topIndividualExpenses`), the two snapshots, today's holdings — never the month's full rows nor each
  instrument's market move over the month; its readers
  `fetchSnapshots` (140), `fetchExpenses` (157), `fetchAssets` (418), `fetchPortfolioDocuments` (300) are
  module-private (`fetchExpenses` is exported by ESP-06).
- **The server's Driver ignores a setting Storico reads.** `buildDriverFields` (323–343) passes
  `settings?.pensionReturnStartMonth` to `resolvePensionReturnStart` (`lib/utils/pensionReturn.ts`, 328), and
  `fetchSettings` (182–217) never returns that field (`types/assets.ts`, 560): on the server it is always
  undefined, on Storico it is the stored one (`app/dashboard/history/page.tsx`, 301–310).
- **A cron that does one thing per account per closed month exists twice**: `app/api/cron/spending-review/route.ts`
  (the gate `spendingReviewDueOn`, 37; the demo skip, 44; `sendDueReview`, 54–81) on the ledger
  `lib/server/emailDeliveries.ts` (`claimEmailDelivery` 30–40, `confirmEmailDelivery` 46–71,
  `releaseEmailDelivery` 74–80; the document id `` `${userId}_${kind}_${periodKey}` ``,
  `lib/utils/emailSchedule.ts › emailDeliveryId`, 68–70). No cron stops on elapsed time; three of the four
  crons of `vercel.json` (monthly-snapshot, periodic-emails, spending-review) declare `maxDuration = 300`, read from
  the source by `__tests__/vercelConfig.test.ts` (73, an `it.each` over those three); `daily-dividend-processing`
  declares none.
- **No server code reads `NEXT_PUBLIC_ASSISTANT_AI_ENABLED`** (no hit under `app/api/**`, `lib/server/**`); the
  rule elsewhere is «only the string `'false'` turns it off» (`app/dashboard/assistant/page.tsx`, 13).
- **A model call from a cron has one form**: lazy client, `anthropic.beta.messages.stream({...}).finalMessage()`,
  `betas: [SERVER_SIDE_FALLBACK_BETA]`, `fallbacks: 'default'`, `thinking: { type: 'adaptive' }`,
  `output_config: { effort: 'high' }` (`lib/server/monthlyEmailService.ts › generateEmailAiComment`, 587–627),
  read by `lib/server/emailAiComment.ts › readCompleteEmailComment` (15–33: only `end_turn` is a text).
- **Web search is used with `type`, `name`, `max_uses` only** (four sites, all `web_search_20260209`); no code
  sets `allowed_domains` and none reads a citation, though the SDK types carry both (`BetaWebSearchTool20260209`,
  `BetaCitationsWebSearchResultLocation.url`, `node_modules/@anthropic-ai/sdk/resources/beta/messages/messages.d.ts`).
- **A server-written, client-read store nested under the uid exists twice** (`firestore.rules`:
  `budgetHistory/{userId}/months/{month}`, 224–227; `dailySnapshots/{userId}/months/{month}`, 237–240), The
  mirror copies `dailySnapshots` from production through `PER_USER_MONTH_DOCS` (`scripts/mirrorCollections.ts`, 13);
  `budgetHistory` sits in `TOUR_ONLY_DOCS` (19), written during a tour and only removed by `mirror:remove`. Both
  lists are held by `__tests__/mirrorCollections.test.ts` (13–19: every `match /X/{userId}` must be listed).
- **Nothing says that a house was BOUGHT.** `lib/utils/monthShock.ts › measureProperties` leaves out a property born
  or financed in the month (it is no revaluation) and the result keeps no trace of it: the note of a month of deed
  would tell the notary's costs and never the house, and the model could only guess it from the categories' names.
- **«A new cron is written in four places»** (doc/guide/server.md:21–23): `vercel.json` with its test,
  README.md § Deployment, SETUP.md § Step 5, DOCKER.md § Cron Jobs.
- **A script that touches production asks nothing interactively**: a dry run by default, `--yes` to act
  (`scripts/consulenteReset.mts`, 30, 99–102); it loads `.env.local` through `@next/env` (44–65). No script
  imports a `server-only` module.

## 2. Goal and acceptance criteria

On the first three Italian days of a month, once per account, the app reads the month just closed, and when
ESP-10's rule finds a jolt it writes ONE note into a store of its own: the headline and the details by code, one
to three sentences by the model, and — for a market month only — a sentence «È il mese in cui …» placed by code
around a fact found on the web, with its source. A command writes the note of one closed month on request.

1. `GET /api/cron/month-notes` answers 401 without the secret; reads nothing after the third Italian day, with
   the AI flag off or without the API key; skips the demo account. Proof: R1.
2. A month with no jolt writes nothing and is not read again the next day. Proof: R2, S1.
3. A month with a jolt writes `monthNotes/{uid}/months/{yyyy-mm}` once: `origin: 'ai'`, the facts of ESP-10, the
   model's text; a second run the same or the next day writes nothing. Proof: R2, S2.
4. The model's text is stored only when it is one to three sentences, at most 400 characters, with no digit, no
   Markdown, no link and no world event; otherwise the attempt failed. Proof: U2.
5. A failed attempt on days 1 and 2 frees the month for tomorrow; on day 3 the note is written with
   `origin: 'app'`, no model text and no market sentence. Proof: S3, R3.
6. The web is searched only when the month's largest jolt is the market: at most two searches on the news
   allowlist; the fact is kept only with a citation from an allowlisted domain, 15–110 characters, no digit, no
   word about the reader, no word against the month's direction; otherwise the note has no market sentence.
   Proof: U3, M1, S4.
7. A missing snapshot of either month writes nothing and frees the month. Proof: S5, R3.
8. One account's failure never stops the others; the run stops claiming after 200 seconds and says how many
   accounts it left. Proof: R4.
9. `POST /api/cron/month-notes` exists on a development server only (decision 125: with `NODE_ENV` other than
   `development` it answers 404 before the secret is read — online the route has its cron's GET and nothing
   else). There, with the secret, it writes the note of one closed month of one account: a dry run by
   default (the jolts and the headline, no model, no write), refuses a month that is not closed, the demo account
   and — without `replace` — a month that already has a note. Proof: R5.
10. A client reads its own account's notes and writes none. Proof: the rules block and `__tests__/mirrorCollections.test.ts` green; phase B.
11. The server's Driver reads `pensionReturnStartMonth` as Storico does. Proof: U5.
12. In a month with a jolt, a house bought with a mortgage in that month is named by code, first in the line «Nello
    stesso mese: acquisto di Casa nuova; …», and is among the facts the model receives; a deposit alone, a second
    loan on a house already owned and a house typed in by hand are no purchase; a purchase with no jolt writes no
    note. Proof: U4, U6, S1.

## 3. Decisions

**The owner's** (index § 3): 37 (the AI writes the note itself, into a store of its own, marked «Scritta
dall'AI», editable and removable: a written exception to «the AI proposes, the user confirms») · 49 (a text the
checks reject leaves only the code's line, with no AI label) · 50 (demo, AI off: nothing at all) · 56 (the market
sentence is placed by code — «È il mese in cui …» —, a coincidence and never a cause; dropped without a reliable
source) · 57 (a line «Fonte: <dominio>» under it) · 58 (up to two searches, a news allowlist, about 0,10 $ a
market note) · 60 (a manual `npm run` command for one closed month: a probe that spends, on his yes each time) · 154
(a house bought in the month is said by code, in the line «Nello stesso mese»).

**Adopted, reversible** (declared in the index § 4):
- (a) Fifth cron `/api/cron/month-notes` at `0 21 * * *` UTC (the same Italian day, an hour after the review).
- (b) The store is `monthNotes/{ownerUid}/months/{yyyy-mm}`, nested as `budgetHistory` and `dailySnapshots` — it
  overturns the jury's flat `{ownerUid}_{yyyy-mm}`: the rule reads no `resource.data`, a missing month answers
  null, the mirror walks it as a month store.
- (c) «Once per month» is the existing ledger `emailDeliveries` with the kind `month-note` — claimed, confirmed,
  released as an email — not a status inside the note: a quiet month leaves a ledger row and no note document.
- (d) Model: Sonnet 5.5 (`MONTH_NOTE_MODEL`), adaptive thinking, `effort: 'high'` as the other Sonnet surfaces,
  `max_tokens` 16.000 (thinking and text together, the monthly email's budget), plain text, `.finalMessage()`,
  the server-side fallback beta.
- (e) Two calls: the prose (no tools), then — market months only — the fact (web search). The fact is searched
  once per run and month and direction, shared by every account of the run.
- (f) One attempt a day, three days; the third day's failure writes the `'app'` note.
- (g) No per-account switch: «Rimuovi» on a note is the switch (ESP-12).
- (h) `page_age` is not read: the prompt names the month; the allowlist and the citation are the guard.
- (i) The allowlist: `reuters.com`, `apnews.com`, `ansa.it`, `ilsole24ore.com`, `milanofinanza.it`,
  `borsaitaliana.it`, `cnbc.com`.
- (j) The world-event ban on the model's prose is a word list (`MONTH_NOTE_WORLD_WORDS`), the second guard after
  the prompt.
- (k) The manual command calls the app's route over HTTP (the same code as the cron); it imports no server module.
- (l) `fetchSettings` returns `pensionReturnStartMonth`: the Assistente's Driver changes with it, to Storico's.
- (m) The cron stops claiming after 200 s; an account left out on the third day has no note for that month.
- (n) A purchase is told only on a certain sign: a loan financing the house born in the month, its value at least
  doubled, a transfer onto it in the month or the twelve before. A house paid with no mortgage reads like a deposit in
  the rows, so it is not told: silence, never a wrong «acquisto». No amount in the line, and no note for a purchase
  alone (it is a fact beside the jolts, not a sixth jolt).

**Overturned while writing** (my own earlier plan): the facts are not read through `buildAssistantMonthContext`
(its bundle carries the top 5 expenses and today's holdings, not the month's full rows nor each instrument's
market move over the month) but by a reader of its own on the same fetchers.

## 4. Solution

### 4.1 Pure — the schedule, the type, the texts

```ts
// lib/utils/monthNoteSchedule.ts (new)
import { EMAIL_CATCH_UP_DAYS, lastClosedMonth, monthPeriodKey } from '@/lib/utils/emailSchedule';

/** The ledger's kind for the month note (`emailDeliveries`, beside the emails' kinds). */
export const MONTH_NOTE_KIND = 'month-note';

export interface DueMonthNote {
  year: number;
  month: number;
  periodKey: string;
  /** The third day: a failed attempt writes the code-only note instead of waiting for tomorrow. */
  isLastAttempt: boolean;
}

/** The month just closed, on the first three Italian days of the next; null afterwards. */
export function monthNoteDueOn(todayIso: string): DueMonthNote | null {
  const day = Number(todayIso.slice(8, 10));
  if (day > EMAIL_CATCH_UP_DAYS) return null;
  const closed = lastClosedMonth(todayIso);
  return { ...closed, periodKey: monthPeriodKey(closed.year, closed.month), isLastAttempt: day === EMAIL_CATCH_UP_DAYS };
}

/** True when `period` («2026-11») is a month that ended before the Italian day `todayIso`. */
export function isClosedMonth(period: string, todayIso: string): boolean {
  return /^\d{4}-(0[1-9]|1[0-2])$/.test(period) && period < todayIso.slice(0, 7);
}
```

```ts
// types/monthNote.ts (new)
import type { MonthShockResult } from '@/lib/utils/monthShock';

/** `'ai'`: the model wrote the text. `'app'`: the code's lines alone (the model's text failed its checks). */
export type MonthNoteOrigin = 'ai' | 'app';

export interface MonthNoteMarketFact {
  /** The clause that completes «È il mese in cui …», with no final full stop. */
  text: string;
  sourceUrl: string;
  /** The host without `www.`: what «Fonte: …» prints. */
  sourceDomain: string;
}

export type MonthNoteFacts = Pick<MonthShockResult, 'year' | 'month' | 'netWorth' | 'shocks' | 'purchases' | 'parts'>;

/** `monthNotes/{ownerUid}/months/{yyyy-mm}` — written by the server only (the job; the edit route). */
export interface MonthNote {
  userId: string;
  year: number;
  month: number;
  origin: MonthNoteOrigin;
  /** What the code measured: the headline and the details are rendered from it at read time. */
  facts: MonthNoteFacts;
  /** The model's sentences; null for `'app'`. */
  text: string | null;
  marketFact: MonthNoteMarketFact | null;
  /** The model that answered (the fallback's id when it did); null for `'app'`. */
  model: string | null;
  writtenAt: Date;
  /** The user's text in place of the model's, who and when. */
  editedText?: string;
  editedAt?: Date;
  editedBy?: string;
  /** A removed note stays stored and is shown nowhere. */
  removedAt?: Date;
  removedBy?: string;
}
```

```ts
// lib/utils/monthNoteText.ts (new)
/**
 * The month note's texts: what the model is asked and what is kept of its answer. Pure — the calls are
 * in lib/server/monthNoteModel.ts. A model's output is untrusted: nothing here trusts a shape, a length or a word.
 */
import { MONTH_NAMES } from '@/lib/constants/months';
import { cachedFormatCurrencyEUR, formatSignedEuro } from '@/lib/utils/formatters';
import type { MonthShockResult } from '@/lib/utils/monthShock';
import { describeShockAlso, describeShockDetail, describeShockHeadline } from '@/lib/utils/monthNoteNarrative';

export const MONTH_NOTE_MAX_CHARS = 400;
/** Thinking and text together, as the monthly email and the spending review. */
export const MONTH_NOTE_MAX_TOKENS = 16000;
export const MARKET_FACT_MIN_CHARS = 15;
export const MARKET_FACT_MAX_CHARS = 110;
export const MARKET_FACT_MAX_SEARCHES = 2;
export const MARKET_FACT_NONE = 'NESSUNO';

/** The only hosts a market fact may be cited from (a subdomain counts). */
export const MONTH_NOTE_NEWS_DOMAINS = ['reuters.com', 'apnews.com', 'ansa.it', 'ilsole24ore.com', 'milanofinanza.it', 'borsaitaliana.it', 'cnbc.com'] as const;

/** World events the app does not measure: the prose never names one (the market sentence is the code's). */
export const MONTH_NOTE_WORLD_WORDS = /\b(dazi|guerr\w*|inflazion\w*|recession\w*|elezion\w*|geopolitic\w*|pandemi\w*|bce|fed|banc\w+ central\w+|tass\w+ d['’ ]interesse)\b/i;

const MARKUP = /[*_#`\[\]<>]|https?:|www\./i;
const ABOUT_THE_READER = /\b(tu|tuo|tua|tuoi|tue|portafoglio|patrimonio|investiment\w*|risparmi\w*)\b/i;
// «salienti» and «persone» are no direction: the two verbs are matched by their forms, not by their stem.
const RISING_WORDS = /\b(sal(?:e|it|ir|gon|end)\w*|rialz\w*|record|guadagn\w*|rimbalz\w*|cresc\w*)\b/i;
const FALLING_WORDS = /\b(sces\w*|scend\w*|croll\w*|cal[oia]\w*|ribass\w*|pers[aoie]|perd\w*|cadut\w*)\b/i;

export const MONTH_NOTE_SYSTEM = `Scrivi una nota breve su un mese del patrimonio di una famiglia italiana, per chi la rileggerà tra anni. Ricevi i fatti del mese, già misurati dall'app.

Regole:
- Da una a tre frasi in italiano, in tutto al massimo ${MONTH_NOTE_MAX_CHARS} caratteri. Dai del tu.
- Nessuna cifra: né importi, né percentuali, né date o anni in cifre. Le cifre le stampa l'app sopra la tua nota.
- Se tra i fatti c'è l'acquisto di un immobile, nominalo: è ciò che si ricorderà di quel mese.
- Non ripetere la prima riga: aggiungi ciò che lega i fatti tra loro — che cosa ha pesato di più, che cosa ha compensato, che cosa è rimasto fermo.
- Non dire PERCHÉ i mercati si sono mossi e non nominare eventi del mondo (politica, banche centrali, guerre, dazi, inflazione): l'app non li misura.
- Nessun consiglio, nessun giudizio su chi legge.
- Solo testo: niente elenchi, niente Markdown, niente link.`;

export const MARKET_FACT_SYSTEM = `Cerca sul web che cosa hanno scritto agenzie e giornali finanziari sui mercati azionari mondiali in un mese dato.

Rispondi con UNA sola proposizione in italiano che completi la frase «È il mese in cui …»: senza punto finale, tra ${MARKET_FACT_MIN_CHARS} e ${MARKET_FACT_MAX_CHARS} caratteri, senza cifre. Dice come sono andate le borse e l'evento a cui la stampa le ha accostate, per esempio: «le borse sono scese dopo l'annuncio di nuovi dazi americani». Non parlare di chi legge né del suo portafoglio. Scrivi la proposizione appoggiandoti a una fonte che hai trovato.

Se le fonti non indicano un evento chiaro per quel mese, rispondi solo: ${MARKET_FACT_NONE}`;

const euro = (value: number) => cachedFormatCurrencyEUR(value, true);

/** The user turn of the prose call: the month's facts, every figure by code. */
export function formatMonthShockForPrompt(result: MonthShockResult): string {
  const [primary] = result.shocks;
  const { parts, netWorth } = result;
  const lines = [
    `Mese: ${MONTH_NAMES[result.month - 1].toLowerCase()} ${result.year}`,
    `Patrimonio: da ${euro(netWorth.start)} a ${euro(netWorth.end)} (${formatSignedEuro(netWorth.delta)})`,
    `Prima riga della nota (già scritta dall'app): ${describeShockHeadline(result) ?? ''}`,
  ];
  const detail = primary ? describeShockDetail(primary) : null;
  if (detail) lines.push(`Dettaglio: ${detail}`);
  const also = describeShockAlso(result.shocks, result.purchases);
  if (also) lines.push(also);
  lines.push(
    `Le parti del mese: risparmio ${formatSignedEuro(parts.savings)}; mercati ${formatSignedEuro(parts.market)}; imposte ${formatSignedEuro(-parts.taxes)}; previdenza ${formatSignedEuro(parts.pension)}; capitale delle rate ${formatSignedEuro(parts.debtPrincipal)}; immobili ${formatSignedEuro(parts.properties)}; non spiegato ${formatSignedEuro(parts.unexplained)}`,
  );
  // ESP-10 (2026-12-19): spending and income are told by the row's date, `savings` by what the photo holds; a row
  // typed after its photo is in the first and not in the second. Say so in the prompt when the two disagree.
  return lines.join('\n');
}

/** The user turn of the fact call. */
export function formatMarketFactRequest(year: number, month: number, direction: 'down' | 'up'): string {
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const name = MONTH_NAMES[month - 1].toLowerCase();
  return `Mese: ${name} ${year} (dal 1 al ${lastDay} ${name} ${year}). In quel mese i mercati azionari sono ${direction === 'down' ? 'scesi' : 'saliti'}. Cerca notizie di quel mese.`;
}

/** The model's prose as it may be stored, or null when it breaks a rule. */
export function readMonthNoteProse(raw: string | null): string | null {
  const text = (raw ?? '').replace(/\s+/g, ' ').trim();
  if (text.length === 0 || text.length > MONTH_NOTE_MAX_CHARS) return null;
  if (/\d/.test(text) || MARKUP.test(text) || MONTH_NOTE_WORLD_WORDS.test(text)) return null;
  return text;
}

/** The clause of a market fact as it may be stored, or null. */
export function readMarketFactText(raw: string | null, direction: 'down' | 'up'): string | null {
  const text = (raw ?? '').replace(/\s+/g, ' ').trim().replace(/[.…]+$/, '');
  if (text === MARKET_FACT_NONE) return null;
  if (text.length < MARKET_FACT_MIN_CHARS || text.length > MARKET_FACT_MAX_CHARS) return null;
  if (/\d/.test(text) || MARKUP.test(text) || ABOUT_THE_READER.test(text)) return null;
  if ((direction === 'down' ? RISING_WORDS : FALLING_WORDS).test(text)) return null;
  return text;
}

/** The allowlisted domain a URL belongs to (`www.` and subdomains folded), or null. */
export function newsDomainOf(url: string): string | null {
  let host: string;
  try {
    host = new URL(url).hostname.toLowerCase();
  } catch {
    return null;
  }
  return MONTH_NOTE_NEWS_DOMAINS.find((domain) => host === domain || host.endsWith(`.${domain}`)) ?? null;
}
```

`lib/utils/monthShock.ts` (C11, from ESP-10) gains the month's purchases — a fact beside the jolts, which changes
none of them:

```ts
/** A house bought in the month is worth at least this many times what it was: a deposit before, the price after. */
export const SHOCK_PURCHASE_MIN_RISE = 2;

export interface MonthPurchase {
  assetId: string;
  name: string;
}

// MonthShockResult gains, after `shocks`:
  /** The houses bought in the month with a mortgage; empty when the month was not read. No jolt of their own. */
  purchases: MonthPurchase[];

/**
 * The houses bought in the month, on a certain sign only: a loan financing the house born between the two photos,
 * its value at least doubled (a loan for works on a house already owned is no purchase), and a transfer onto it in
 * the month or the twelve before (a house typed in by hand with its mortgage has none). One paid with no loan
 * reads like a deposit, and is not told.
 */
function purchasesOf(input: MonthShockInput, index: number, heldRows: readonly Expense[]): MonthPurchase[] {
  const [before, after] = [rowsById(input.previous.byAsset), rowsById(input.current.byAsset)];
  const rows = [...heldRows, ...input.expenses.filter((row) => indexOfRow(row) < index)];
  const isPaidInto = (assetId: string) =>
    rows.some((row) => row.type === 'transfer' && appliedBalanceEffectsOf(row).some((effect) => effect.assetId === assetId && effect.delta > 0));
  // A loan's row is negative in a snapshot: born = nothing owed before, something after.
  const isLoanBorn = (assetId: string) =>
    input.assets.some((asset) => isLoanAsset(asset) && asset.financedAssetId === assetId && (before.get(asset.id)?.totalValue ?? 0) >= 0 && (after.get(asset.id)?.totalValue ?? 0) < 0);
  return input.assets
    .filter((asset) => asset.type === 'realestate')
    .filter(({ id }) => {
      const value = grossOf(after.get(id));
      return value > 0 && value >= SHOCK_PURCHASE_MIN_RISE * grossOf(before.get(id)) && isLoanBorn(id) && isPaidInto(id);
    })
    .map(({ id, name }) => ({ assetId: id, name }));
}
```

In `detectMonthShocks`, `base` carries `purchases: []` (what the three `skipped` returns give) and the last return
adds `purchases: purchasesOf(input, index, heldRows)`. `heldRows` follows the photos: a deed typed after its month's
photo is told in the month whose photo first holds it, as a sale is.

`lib/utils/monthNoteNarrative.ts` (C12, from ESP-10): `describeShockAlso` takes the purchases, told first (no gender,
decision 150):

```ts
/** What else the month held — the houses bought, then the other jolts — in one sentence; null when there is nothing. */
export function describeShockAlso(shocks: readonly MonthShock[], purchases: readonly MonthPurchase[] = []): string | null {
  const clauses = [...purchases.map((purchase) => `acquisto di ${purchase.name}`), ...shocks.slice(1).map(describeShockClause)];
  return clauses.length > 0 ? `Nello stesso mese: ${clauses.join('; ')}.` : null;
}
```

and it gains two sentences:

```ts
/** The market sentence, placed by code around the fact the press reported: a coincidence, never a cause. */
export function describeMarketFact(fact: string): string {
  return `È il mese in cui ${fact}.`;
}

/** «Fonte: reuters.com». */
export function describeMarketFactSource(domain: string): string {
  return `Fonte: ${domain}`;
}
```

`lib/constants/aiModels.ts` gains, after `EMAIL_ANALYSIS_MODEL` (59):

```ts
/** The month note: one to three sentences on a closed month, and the market fact with web search. Sonnet 5.5 at `high`, as the emails. */
export const MONTH_NOTE_MODEL = 'claude-sonnet-5-5';
```

### 4.2 Server — the reader

`lib/services/assistantMonthContextService.ts`: `export` on `fetchSnapshots`, `fetchAssets`,
`fetchPortfolioDocuments` (`fetchExpenses` is exported by ESP-06, `fetchSettings` already is); `fetchSettings` returns one more
field, `pensionReturnStartMonth: data.pensionReturnStartMonth` (its comment: the Driver's pension start, Storico's).

```ts
// lib/server/monthNoteReader.ts (new)
import 'server-only';
import { fetchAssets, fetchExpenses, fetchPortfolioDocuments, fetchSettings, fetchSnapshots } from '@/lib/services/assistantMonthContextService';
import { createGrowthDriverMeter } from '@/lib/utils/growthDrivers';
import { resolvePensionReturnStart } from '@/lib/utils/pensionReturn';
import { getItalyMonthBoundsUtc } from '@/lib/utils/dateHelpers';
import { SHOCK_HISTORY_MONTHS, type MonthShockInput } from '@/lib/utils/monthShock';

/** Everything `detectMonthShocks` needs for one month, or null when a snapshot of the pair is missing. */
export async function readMonthShockInput(userId: string, year: number, month: number, now: Date): Promise<MonthShockInput | null> {
  const first = year * 12 + (month - 1) - SHOCK_HISTORY_MONTHS;
  const start = getItalyMonthBoundsUtc(Math.floor(first / 12), (first % 12) + 1).start;
  const end = getItalyMonthBoundsUtc(year, month).end;
  const [snapshots, expenses, settings, assets, documents] = await Promise.all([
    fetchSnapshots(userId),
    fetchExpenses(userId, start, end),
    fetchSettings(userId),
    fetchAssets(userId),
    fetchPortfolioDocuments(userId),
  ]);
  const before = month === 1 ? { year: year - 1, month: 12 } : { year, month: month - 1 };
  const current = snapshots.find((snapshot) => snapshot.year === year && snapshot.month === month);
  const previous = snapshots.find((snapshot) => snapshot.year === before.year && snapshot.month === before.month);
  if (!current || !previous) return null;
  const contributions = documents.pensionContributions;
  const meter = createGrowthDriverMeter({
    expenses,
    transactions: documents.transactions,
    assets,
    pension: { contributions, startMonth: resolvePensionReturnStart(contributions, settings?.pensionReturnStartMonth) },
    today: now,
  });
  return {
    year, month, previous, current,
    drivers: meter.measure(previous, current),
    marketByAsset: meter.marketByAsset(previous, current),
    assets, expenses, transactions: documents.transactions,
    cashflowHistoryStartYear: settings?.cashflowHistoryStartYear,
  };
}
```

### 4.3 Server — the model

```ts
// lib/server/monthNoteModel.ts (new)
import 'server-only';
import type Anthropic from '@anthropic-ai/sdk';
import { MONTH_NOTE_MODEL, SERVER_SIDE_FALLBACK_BETA } from '@/lib/constants/aiModels';
import { readCompleteEmailComment } from '@/lib/server/emailAiComment';
import type { MonthShockResult } from '@/lib/utils/monthShock';
import type { MonthNoteMarketFact } from '@/types/monthNote';
import {
  MARKET_FACT_MAX_SEARCHES, MARKET_FACT_SYSTEM, MONTH_NOTE_MAX_TOKENS, MONTH_NOTE_NEWS_DOMAINS, MONTH_NOTE_SYSTEM,
  formatMarketFactRequest, formatMonthShockForPrompt, newsDomainOf, readMarketFactText, readMonthNoteProse,
} from '@/lib/utils/monthNoteText';

type BetaMessage = Anthropic.Beta.Messages.BetaMessage;

/** Lazy, as the emails': a missing ANTHROPIC_API_KEY is a caught failure of the call, never of the import. */
async function createClient(): Promise<Anthropic> {
  const AnthropicClient = (await import('@anthropic-ai/sdk')).default;
  return new AnthropicClient({ apiKey: process.env.ANTHROPIC_API_KEY! });
}

const REQUEST_BASE = {
  model: MONTH_NOTE_MODEL,
  // A policy decline is re-run on the fallback model inside the call (aiModels.ts).
  betas: [SERVER_SIDE_FALLBACK_BETA],
  fallbacks: 'default' as const,
  max_tokens: MONTH_NOTE_MAX_TOKENS,
  thinking: { type: 'adaptive' as const },
  output_config: { effort: 'high' as const },
};

/** The model's sentences on the month and the model that wrote them, or null (a throw, a refusal, a cut, a broken rule). */
export async function requestMonthNoteProse(result: MonthShockResult): Promise<{ text: string; model: string } | null> {
  try {
    const anthropic = await createClient();
    const message = await anthropic.beta.messages
      .stream({ ...REQUEST_BASE, system: MONTH_NOTE_SYSTEM, messages: [{ role: 'user', content: formatMonthShockForPrompt(result) }] })
      .finalMessage();
    console.info(`[month-note] usage: ${message.usage.input_tokens} in, ${message.usage.output_tokens} out, ${message.usage.server_tool_use?.web_search_requests ?? 0} searches`);
    const text = readMonthNoteProse(readCompleteEmailComment(message, MONTH_NOTE_MODEL, 'month-note'));
    if (text === null) console.warn('[month-note] prose rejected by the checks');
    return text === null ? null : { text, model: message.model };
  } catch (error) {
    console.error('[month-note] prose request failed:', error);
    return null;
  }
}

/** The first citation of the answer's blocks that comes from an allowlisted domain. */
function firstNewsCitation(blocks: BetaMessage['content']): { url: string; domain: string } | null {
  for (const block of blocks) {
    if (block.type !== 'text') continue;
    for (const citation of block.citations ?? []) {
      if (citation.type !== 'web_search_result_location') continue;
      const domain = newsDomainOf(citation.url);
      if (domain) return { url: citation.url, domain };
    }
  }
  return null;
}

/** The answer of the fact call as a stored fact, or null: only `end_turn`, a valid clause AND an allowlisted citation. */
export function readMarketFact(message: BetaMessage, direction: 'down' | 'up'): MonthNoteMarketFact | null {
  if (message.stop_reason !== 'end_turn') return null;
  // The model may write before it searches («Cerco notizie…»): the answer is what follows the last search result.
  const lastResult = message.content.map((block) => block.type).lastIndexOf('web_search_tool_result');
  const answer = message.content.slice(lastResult + 1);
  const raw = answer.map((block) => (block.type === 'text' ? block.text : '')).join('');
  const text = readMarketFactText(raw, direction);
  const source = firstNewsCitation(answer);
  return text !== null && source ? { text, sourceUrl: source.url, sourceDomain: source.domain } : null;
}

/** What the press tied a month's markets to, searched on the allowlist; null when nothing reliable comes back. */
export async function requestMarketFact(year: number, month: number, direction: 'down' | 'up'): Promise<MonthNoteMarketFact | null> {
  try {
    const anthropic = await createClient();
    const message = await anthropic.beta.messages
      .stream({
        ...REQUEST_BASE,
        system: MARKET_FACT_SYSTEM,
        tools: [
          { type: 'web_search_20260209', name: 'web_search', max_uses: MARKET_FACT_MAX_SEARCHES, allowed_domains: [...MONTH_NOTE_NEWS_DOMAINS] } satisfies Anthropic.Beta.BetaWebSearchTool20260209,
        ],
        messages: [{ role: 'user', content: formatMarketFactRequest(year, month, direction) }],
      })
      .finalMessage();
    console.info(`[month-note] usage: ${message.usage.input_tokens} in, ${message.usage.output_tokens} out, ${message.usage.server_tool_use?.web_search_requests ?? 0} searches`);
    const fact = readMarketFact(message, direction);
    console.info(`[month-note] market fact ${year}-${month}: ${fact ? `kept (${fact.sourceDomain})` : `dropped (stop_reason ${message.stop_reason})`}`);
    return fact;
  } catch (error) {
    console.error('[month-note] market fact request failed:', error);
    return null;
  }
}
```

### 4.4 Server — the store and the service

```ts
// lib/server/monthNoteStore.ts (new)
import 'server-only';
import { Timestamp } from 'firebase-admin/firestore';
import { adminDb } from '@/lib/firebase/admin';
import { removeUndefinedDeep } from '@/lib/utils/firestoreData';
import type { MonthNote } from '@/types/monthNote';

export const MONTH_NOTES_COLLECTION = 'monthNotes';
export const MONTH_NOTES_MONTHS = 'months';

export function monthNoteRef(userId: string, periodKey: string) {
  return adminDb.collection(MONTH_NOTES_COLLECTION).doc(userId).collection(MONTH_NOTES_MONTHS).doc(periodKey);
}

const toDate = (value: unknown): Date | undefined => (value instanceof Timestamp ? value.toDate() : undefined);

/** A stored document as a `MonthNote` (Timestamps to Dates). */
export function toMonthNote(data: FirebaseFirestore.DocumentData): MonthNote {
  return {
    ...(data as MonthNote),
    writtenAt: toDate(data.writtenAt) ?? new Date(0),
    editedAt: toDate(data.editedAt),
    removedAt: toDate(data.removedAt),
  };
}

export async function readMonthNote(userId: string, periodKey: string): Promise<MonthNote | null> {
  const snapshot = await monthNoteRef(userId, periodKey).get();
  const data = snapshot.data();
  return snapshot.exists && data ? toMonthNote(data) : null;
}

/** The whole document, replaced: the job writes a note once; a `replace` of the manual command starts it afresh. */
export async function writeMonthNote(note: MonthNote, periodKey: string): Promise<void> {
  await monthNoteRef(note.userId, periodKey).set(removeUndefinedDeep({ ...note, writtenAt: Timestamp.fromDate(note.writtenAt) }));
}
```

```ts
// lib/server/monthNoteService.ts (new)
import 'server-only';
import { detectMonthShocks, type MonthShockResult } from '@/lib/utils/monthShock';
import { monthPeriodKey } from '@/lib/utils/emailSchedule';
import { readMonthShockInput } from '@/lib/server/monthNoteReader';
import { requestMarketFact, requestMonthNoteProse } from '@/lib/server/monthNoteModel';
import { writeMonthNote } from '@/lib/server/monthNoteStore';
import type { MonthNote, MonthNoteMarketFact } from '@/types/monthNote';

/** `written`: an `'ai'` note. `written-app`: the code-only note. `quiet`: no jolt. `no-snapshot` and `retry`: nothing written, try again. `dry`: detected only. */
export type MonthNoteOutcome = 'written' | 'written-app' | 'quiet' | 'no-snapshot' | 'retry' | 'dry';

/** One search per (month, direction) for a whole run: every account of a market month reads the same fact. */
export type MarketFactLookup = (year: number, month: number, direction: 'down' | 'up') => Promise<MonthNoteMarketFact | null>;

export function createMarketFactLookup(): MarketFactLookup {
  const found = new Map<string, Promise<MonthNoteMarketFact | null>>();
  return (year, month, direction) => {
    const key = `${year}-${month}-${direction}`;
    const existing = found.get(key);
    if (existing) return existing;
    const request = requestMarketFact(year, month, direction);
    found.set(key, request);
    return request;
  };
}

export interface MonthNoteRun {
  outcome: MonthNoteOutcome;
  result: MonthShockResult | null;
  note: MonthNote | null;
}

/** Reads one closed month of one account and writes its note when there is one to write. Throws only on a failed read or write. */
export async function writeMonthNoteFor(
  userId: string,
  period: { year: number; month: number },
  now: Date,
  options: { isLastAttempt: boolean; marketFact: MarketFactLookup; dryRun?: boolean },
): Promise<MonthNoteRun> {
  const input = await readMonthShockInput(userId, period.year, period.month, now);
  if (!input) return { outcome: 'no-snapshot', result: null, note: null };
  const result = detectMonthShocks(input);
  const [primary] = result.shocks;
  if (!primary) return { outcome: 'quiet', result, note: null };
  if (options.dryRun) return { outcome: 'dry', result, note: null };

  const prose = await requestMonthNoteProse(result);
  if (!prose && !options.isLastAttempt) return { outcome: 'retry', result, note: null };
  const marketFact = prose && primary.kind === 'market' ? await options.marketFact(period.year, period.month, primary.amount < 0 ? 'down' : 'up') : null;
  const note: MonthNote = {
    userId, year: period.year, month: period.month,
    origin: prose ? 'ai' : 'app',
    facts: { year: result.year, month: result.month, netWorth: result.netWorth, shocks: result.shocks, purchases: result.purchases, parts: result.parts },
    text: prose?.text ?? null,
    marketFact,
    model: prose?.model ?? null,
    writtenAt: now,
  };
  await writeMonthNote(note, monthPeriodKey(period.year, period.month));
  return { outcome: prose ? 'written' : 'written-app', result, note };
}
```

### 4.5 The route — `app/api/cron/month-notes/route.ts` (new)

```ts
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { adminAuth, adminDb } from '@/lib/firebase/admin';
import { DEMO_REFUSAL_MESSAGE, verifyCronSecret } from '@/lib/server/apiAuth';
import { parseOr400 } from '@/lib/server/validation';
import { isDemoUid } from '@/lib/utils/demoAccount';
import { claimEmailDelivery, confirmEmailDelivery, releaseEmailDelivery } from '@/lib/server/emailDeliveries';
import { createMarketFactLookup, writeMonthNoteFor, type MarketFactLookup } from '@/lib/server/monthNoteService';
import { readMonthNote } from '@/lib/server/monthNoteStore';
import { MONTH_NOTE_KIND, isClosedMonth, monthNoteDueOn, type DueMonthNote } from '@/lib/utils/monthNoteSchedule';
import { describeShockHeadline } from '@/lib/utils/monthNoteNarrative';
import { getItalyDateIso } from '@/lib/utils/dateHelpers';

/**
 * GET /api/cron/month-notes — daily at 21:00 UTC. On the first three Italian days of a month it reads the month
 * just closed for every account and writes the AI's note when the month had a jolt (the rule of `lib/utils/monthShock.ts`), once: the
 * ledger is `emailDeliveries`, kind `month-note`. Nothing with the AI off, nothing for the demo account.
 * POST — the manual command (`npm run month-note`): one closed month of one account, a dry run by default. It
 * exists on a development server only (decision 125): a deployment answers 404 before the secret is read.
 * Both require CRON_SECRET via the Authorization header.
 */
export const maxDuration = 300;

/** A run stops CLAIMING here: a note in flight may take two model requests, and the function dies at 300 s. */
const RUN_BUDGET_MS = 200_000;

type Tally = 'written' | 'quiet' | 'skipped' | 'errors' | 'left';

function isAuthorized(request: NextRequest): boolean {
  const header = request.headers.get('authorization');
  return verifyCronSecret(header?.startsWith('Bearer ') ? header.slice(7) : null);
}

/** Decision 50: with the AI off (the flag, or no key) the job does nothing at all. */
function isAiOff(): boolean {
  return process.env.NEXT_PUBLIC_ASSISTANT_AI_ENABLED === 'false' || !process.env.ANTHROPIC_API_KEY;
}

export async function GET(request: NextRequest) {
  if (!isAuthorized(request)) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const now = new Date();
  const due = monthNoteDueOn(getItalyDateIso(now));
  const notes: Record<Tally, number> = { written: 0, quiet: 0, skipped: 0, errors: 0, left: 0 };
  if (!due || isAiOff()) return NextResponse.json({ success: true, notes });

  const startedAt = Date.now();
  const marketFact = createMarketFactLookup();
  const users = await adminDb.collection('users').get();
  for (const userDoc of users.docs) {
    // Decision 50: an explicit skip, not left to the server guard — the cron has no token, so neither
    // `isDemoToken` nor `assertNotDemo` (lib/server/apiAuth.ts) applies; the uid is read by `isDemoUid`.
    if (isDemoUid(userDoc.id)) {
      notes.skipped += 1;
      continue;
    }
    if (Date.now() - startedAt > RUN_BUDGET_MS) {
      notes.left += 1;
      continue;
    }
    notes[await writeDueNote(userDoc.id, due, now, marketFact)] += 1;
  }
  if (notes.left > 0) console.warn(`[cron] month-notes: ${notes.left} accounts left for the next run (${due.periodKey})`);
  console.info(`[cron] month-notes ${due.periodKey}: notes`, notes);
  return NextResponse.json({ success: true, notes });
}

/** One (account, month): claimed, read, written, confirmed. Never throws. */
async function writeDueNote(userId: string, due: DueMonthNote, now: Date, marketFact: MarketFactLookup): Promise<Tally> {
  try {
    if (!(await claimEmailDelivery(userId, MONTH_NOTE_KIND, due.periodKey, now))) return 'skipped';
  } catch (claimError) {
    console.error(`[cron] month-notes claim failed for user ${userId}:`, claimError);
    return 'errors';
  }
  let outcome: Awaited<ReturnType<typeof writeMonthNoteFor>>['outcome'];
  try {
    outcome = (await writeMonthNoteFor(userId, due, now, { isLastAttempt: due.isLastAttempt, marketFact })).outcome;
  } catch (runError) {
    console.error(`[cron] month-notes failed for user ${userId}:`, runError);
    await releaseEmailDelivery(userId, MONTH_NOTE_KIND, due.periodKey).catch(() => undefined);
    return 'errors';
  }
  if (outcome === 'no-snapshot' || outcome === 'retry') {
    // Nothing written: free for tomorrow's run.
    await releaseEmailDelivery(userId, MONTH_NOTE_KIND, due.periodKey).catch(() => undefined);
    return 'skipped';
  }
  // Written, or a quiet month: a confirm that fails must NOT free the month — the note would be written twice.
  try {
    await confirmEmailDelivery(userId, MONTH_NOTE_KIND, due.periodKey, new Date());
  } catch (confirmError) {
    console.error(`[cron] month-notes confirm failed for user ${userId} (${due.periodKey}):`, confirmError);
  }
  return outcome === 'quiet' ? 'quiet' : 'written';
}

const manualSchema = z.object({
  email: z.string().email(),
  period: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/),
  dryRun: z.boolean().default(true),
  replace: z.boolean().default(false),
});

export async function POST(request: NextRequest) {
  // Decision 125: no deployment answers the manual command — one surface less for anyone holding a URL.
  if (process.env.NODE_ENV !== 'development') return NextResponse.json({ error: 'Not found' }, { status: 404 });
  if (!isAuthorized(request)) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const parsed = parseOr400(manualSchema, await request.json().catch(() => null));
  if (!parsed.ok) return parsed.response;
  const { email, period, dryRun, replace } = parsed.data;
  const now = new Date();
  if (!isClosedMonth(period, getItalyDateIso(now))) return NextResponse.json({ error: 'The month is not closed yet.' }, { status: 400 });
  if (!dryRun && isAiOff()) return NextResponse.json({ error: 'The AI is off on this deployment.' }, { status: 409 });

  let userId: string;
  try {
    userId = (await adminAuth.getUserByEmail(email)).uid;
  } catch {
    return NextResponse.json({ error: 'No account with this email.' }, { status: 404 });
  }
  // A uid read from an email, not a token: `isDemoUid` (lib/utils/demoAccount.ts), the uid half of
  // `assertNotDemo`; the body is `DEMO_REFUSAL_MESSAGE`, the one every demo refusal of app/api answers.
  // No token, so no `assertNotDemo` call: `__tests__/demoGuard.test.ts` leaves every `cron/` route out of its map
  // (a cron answers a secret, never a visitor's token), so nothing is added to its `DEMO_OPEN`.
  if (isDemoUid(userId)) return NextResponse.json({ error: DEMO_REFUSAL_MESSAGE }, { status: 403 });
  if (!dryRun && !replace && (await readMonthNote(userId, period))) {
    return NextResponse.json({ error: 'The month already has a note: pass replace to write it again.' }, { status: 409 });
  }

  const [year, month] = period.split('-').map(Number);
  // The manual command has one attempt: a failed text writes the code-only note, as the third day.
  const run = await writeMonthNoteFor(userId, { year, month }, now, { isLastAttempt: true, marketFact: createMarketFactLookup(), dryRun });
  // As «Invia ora»: the ledger is not consulted, the write is recorded.
  if (run.note) await confirmEmailDelivery(userId, MONTH_NOTE_KIND, period, new Date(), true);
  return NextResponse.json({
    outcome: run.outcome,
    skipped: run.result?.skipped ?? null,
    headline: run.result ? describeShockHeadline(run.result) : null,
    shocks: run.result?.shocks ?? [],
    parts: run.result?.parts ?? null,
    text: run.note?.text ?? null,
    marketFact: run.note?.marketFact ?? null,
  });
}
```

`parseOr400` (`lib/server/validation.ts`, 338–352) returns `{ ok: true, data } | { ok: false, response }`.

### 4.6 The command — `scripts/monthNote.mts` (new) and `package.json`

`"month-note": "tsx scripts/monthNote.mts"`. Usage (its header):

```
npm run month-note -- <email> <yyyy-mm>                       # dry run against the local server: the jolts and the headline
npm run month-note -- <email> <yyyy-mm> --yes                 # SPENDS: calls the model (and the web for a market month), writes the note
npm run month-note -- <email> <yyyy-mm> --yes --replace       # writes it again over an existing note
npm run month-note -- <email> <yyyy-mm> --port=3100           # the local server's port, 3000 when absent
```

It loads `.env.local` through `@next/env` (as `scripts/consulenteReset.mts › admin`, 44–65), reads `CRON_SECRET`
(missing → an error naming it), prints `target: http://localhost:<port>` and `month: <yyyy-mm>` before the
request, sends `POST http://localhost:<port>/api/cron/month-notes` with `Authorization: Bearer <CRON_SECRET>` and the JSON body
`{ email, period, dryRun: !yes, replace }`, prints the answer's `outcome`, `headline`, each jolt on a line as `<kind> <amount>` followed by its JSON
(`JSON.stringify(shock)`), `text`
and `marketFact`, and after a dry run the line «dry run: no model called, nothing written. Re-run with --yes (a
probe that spends).». Exit 0 on a 200, 1 otherwise with the answer's `error`. It imports no module of `lib/`. The command has no
`--url` and no other host than `localhost` (decision 125): the route's POST answers only a development server
(`npm run dev`, `npm run dev:emulator`), so a 404 means the target is a build.

### 4.7 Rules, mirror, the four places

- `firestore.rules`, after the `dailySnapshots` block (240):
  ```
      // Note dell'AI sui mesi movimentati - una per mese, scritte SOLO dal server (il cron month-notes
      // e la route di modifica, Admin SDK). Percorso annidato sotto lo uid, come budgetHistory.
      match /monthNotes/{userId}/months/{month} {
        allow read: if canAccess(userId);
        allow write: if false;
      }
  ```
- `scripts/mirrorCollections.ts`: `PER_USER_MONTH_DOCS = ['dailySnapshots', 'monthNotes']`.
- `vercel.json`: a fifth entry `{ "path": "/api/cron/month-notes", "schedule": "0 21 * * *" }`;
  `__tests__/vercelConfig.test.ts`: the list of five (its title: «the five crons … the month notes an hour after
  the review»), `'month-notes'` in the `maxDuration` `it.each` (73), the header's «four» → «five».
- README.md § Deployment (335 and 337: «four» → «five», and «the month notes» in 335's list; the new line after
  341), SETUP.md § Step 5 (the JSON at 591 and the list at 602), DOCKER.md § Cron Jobs (151 «four» → «five», the
  description 157, the table 172, the crontab 189, the crond 208): the fifth cron, «the AI's note on the
  month just closed, when it had a jolt; needs `ANTHROPIC_API_KEY`».

## 5. Constraints and traps

- **The written exception to «the AI never writes»** (decision 37). Here it means: the model's words reach ONE
  place, `monthNotes`, never `monthly-snapshots.note` nor `hall-of-fame.notes`; AGENTS.md's «THE PROPOSAL
  PROTOCOL» line and doc/guide/assistente.md:324 gain the sentence «the one exception: the month note, written
  unasked into its own labelled store (doc/guide/nota-ai.md)».
- **A model's output is untrusted** (doc/guide/server.md:35–39). Here it means: the text is stored only through
  `readMonthNoteProse` / `readMarketFact`; a citation's URL is stored only when its host is on the allowlist; the
  account is never an input of the model.
- **The numbers are the code's**: the model receives figures and may print none (`/\d/` rejects the text).
- **The Narrative Honesty Rule**: the prose prompt forbids a cause for the market, the word list rejects a world
  event, and the only sentence about the world is the code's «È il mese in cui …» with its source.
- **`aiModels.ts`'s checklist** (18–32): Sonnet 5.5 with adaptive thinking takes no forced `tool_choice`; a
  decline is `stop_reason: 'refusal'`; this surface owes the `end_turn` branch — both readers have it.
- **No `cache_control`** (two different system prompts, a handful of calls a month).
- **`server-only`** on every `lib/server/monthNote*.ts`; the route never imports the SDK at module level.
- **A cron route's test never imports its module graph for `maxDuration`** (the test reads the source).
- **No owner data**: fixtures invented and round; the manual command prints to the owner's terminal only and
  nothing of its output is pasted into a tracked file.
- **No dependency upgrade**: `web_search_20260209` with `allowed_domains` is in the installed SDK 0.115.0.

## 6. Tests per level (each with the mutation that proves it)

| # | File | Asserts | Mutation that must turn it red |
| --- | --- | --- | --- |
| U1 | monthNoteSchedule (new) | days 1–3 → the closed month, `isLastAttempt` on day 3 only; day 4 → null; 2 January → December of the year before; `isClosedMonth`: last month true, the running month false, «2026-13» false | `isLastAttempt` on day 2 |
| U2 | monthNoteText (new) | `readMonthNoteProse`: a clean text kept with its whitespace folded; rejected: empty, 401 characters, «il 3% in più», «**forte**», «vedi https://…», «colpa dei dazi», «la BCE» | drop the digit test |
| U3 | monthNoteText | `readMarketFactText`: «le borse sono scese dopo l'annuncio di nuovi dazi americani.» kept without its full stop for `down`, rejected for `up`; rejected: `NESSUNO`, 14 and 111 characters, a digit, «il tuo portafoglio»; a clause holding «persone» kept for `up` and one holding «salienti» kept for `down`, «le borse hanno perso terreno per i timori sui dazi» rejected for `up`; `newsDomainOf`: `https://www.reuters.com/x` → `reuters.com`, `https://it.reuters.com/x` → `reuters.com`, `https://notreuters.com/x` → null, `reuters.com.evil.io` → null, a non-URL → null | match the domain with `includes` |
| U4 | monthNoteText | `formatMonthShockForPrompt` of the `deed` and `two-jolts` stories (`__tests__/fixtures/monthShockStories.ts`): the month, the headline, the detail, «Nello stesso mese», the seven parts; of `purchase-with-costs`: «acquisto di Casa nuova»; `formatMarketFactRequest(2027, 2, 'down')` names «dal 1 al 28 febbraio 2027» and «scesi». In `__tests__/monthNoteNarrative.test.ts`: `describeMarketFact`, `describeMarketFactSource` | print `parts.taxes` unsigned-positive |
| U6 | monthShock, monthNoteNarrative | `purchases`: the `purchase` story with the deed's costs among its rows (a new story `purchase-with-costs`) → «Casa nuova» beside a `spending` jolt; the `purchase` story alone → «Casa nuova», `shocks: []`; empty for: a deposit alone (a transfer onto a new house, no loan), a loan born on a house already owned (value up by less than double), a house and its mortgage typed in with no transfer, the `sale`, a `gap` month. `describeShockAlso`: a purchase alone, a purchase before a second jolt, none → as today | drop, one at a time: the loan, the doubling, the transfer; tell the jolts first |
| U5 | assistantMonthContextService | `fetchSettings` returns the stored `pensionReturnStartMonth` | drop the field |
| M1 | monthNoteModel (new; SDK mocked as `__tests__/spendingReviewEmailService.test.ts`, 22–37) | prose: the request carries `MONTH_NOTE_MODEL`, the beta, `fallbacks`, no tools, the system and the user turn; a clean `end_turn` → `{ text, model }`; `refusal`, `max_tokens`, a text with a digit, a throw → null. Fact: the request carries ONE tool with `allowed_domains` equal to the allowlist and `max_uses` 2; text blocks with a `web_search_result_location` citation on `reuters.com` → the fact; the same with a citation on another host → null; no citation → null; `pause_turn` → null; a throw → null; a text block BEFORE the last `web_search_tool_result` («Cerco notizie…») is not read, nor is its citation; each answer logs one `[month-note] usage:` line | read the citation of any host |
| S1 | monthNoteService (new; the reader and the model mocked) | `quiet` for a month with no jolt: no model call, no write; the same for the `purchase` story (a purchase and no jolt) | call the model before the jolt test |
| S2 | monthNoteService | a `deed` month → `written`, the stored note has `origin: 'ai'`, the facts, the text, `marketFact: null`, `model`; the market lookup is never called | search the web for a spending month |
| S3 | monthNoteService | the prose null: `isLastAttempt: false` → `retry`, nothing written; `true` → `written-app`, `origin: 'app'`, `text: null`, `model: null`, no market lookup even for a market month | write the `'app'` note on the first day |
| S4 | monthNoteService | a `market-fall` month → the lookup called once with (`year`, `month`, `'down'`) and its fact stored; `createMarketFactLookup` asks the model once for two accounts of the same month and direction, twice for two directions | key the cache by month alone |
| S5 | monthNoteService, monthNoteReader (new; `server-only`, `@/lib/firebase/config` and `@/lib/services/assistantMonthContextService` mocked — the five fetchers answer invented fixtures and record their arguments; `fakeAdminDb` has no `where`, `orderBy` nor subcollection, so it is not used here) | the reader returns null without the previous snapshot; reads the expenses from the first day of the month twelve before to the month's end; passes the stored pension start to the meter and the whole ledger to the rule (`transactions`); `no-snapshot` from the service; `dryRun` → `dry`, no model, no write | read the month's expenses alone |
| R1 | cronMonthNotes (new; as `__tests__/cronSpendingReview.test.ts`) | 401 without the secret; day 4 → zero reads; `NEXT_PUBLIC_ASSISTANT_AI_ENABLED=false` → zero reads; no key → zero reads; the demo uid counted `skipped`, never claimed | read the users before the gate |
| R2 | cronMonthNotes | `written` → claimed with `month-note` and confirmed; `quiet` → confirmed; a second run → `skipped` (the claim refuses) | release a quiet month |
| R3 | cronMonthNotes | `retry` and `no-snapshot` → released, counted `skipped`; `isLastAttempt` passed true on day 3 only | confirm a `retry` |
| R4 | cronMonthNotes | one account's throw → released, `errors`, the next account still served; past 200 s (a faked clock) the remaining accounts are `left` and never claimed | stop the loop on a throw |
| R5 | cronMonthNotes | POST with `NODE_ENV` as Vitest leaves it (`test`) and again stubbed to `production`: 404 with the right secret, nothing read. With `vi.stubEnv('NODE_ENV', 'development')`: 401; a bad body 400; the running month 400; an unknown email 404; the demo 403; an existing note without `replace` 409; a dry run answers the headline and writes nothing; `dryRun: false` writes and records the ledger with `manual`; with a `sent` ledger row already on the period (the cron confirmed a quiet month), `dryRun: false` still writes the note and the row gains `manual: true`; `dryRun: false` with `NEXT_PUBLIC_ASSISTANT_AI_ENABLED=false`, and again with no `ANTHROPIC_API_KEY` → 409, no user resolved, nothing written; a dry run with the AI off still answers the headline | consult the ledger in POST; drop the AI gate of POST; drop the development gate |

Every test that imports a `lib/server/monthNote*.ts` module mocks `server-only` and `@/lib/firebase/config` as
`__tests__/cronSpendingReview.test.ts` does (16–17); R1–R5 mock `@/lib/server/monthNoteService` and
`@/lib/server/monthNoteStore` (`readMonthNote`) and keep the REAL ledger on `fakeAdminDb`.

| # | File | Asserts | Mutation that must turn it red |
| --- | --- | --- | --- |
| V1 | vercelConfig, mirrorCollections | five crons, `month-notes` at `0 21 * * *` with 300 s; `monthNotes` walked by the mirror | — (the existing tests turn red until the lists are updated) |

## 7. Verification (WORKFLOW.md § 2)

A. Invariance: `npx tsc --noEmit`, `npm run lint`, Vitest under the three zones, `npx knip`, `npm run build`.
B. On the emulators (`dev:emulator` on :3000, a throwaway seed with the `deed` household of `__tests__/fixtures/monthShockStories.ts` written through the
Admin SDK — invented figures, every date of the story (snapshots, rows, history) moved back by the same number of
months, `createdAt` and `updatedAt` of rows, trades and snapshots included (the rule reads what each photo held by
them), so that its month is the last closed one: the command refuses a month not closed yet): `npm run month-note -- <fixture email> <yyyy-mm>` prints the dry run with the
headline of the deed; a client read of `monthNotes/{uid}/months/{yyyy-mm}` as another account is denied, as the
owner allowed, a client write denied (a throwaway script on the rules emulator). C. The writing by hand on the
emulators with NO model: a throwaway `scripts/<x>.tmp.mts` run with `npx tsx --conditions=react-server`, the
emulator env of `dev:emulator` (Admin and client, doc/guide/e2e-emulatori.md) and `ANTHROPIC_API_KEY` unset, calls
`writeMonthNoteFor(uid, period, now, { isLastAttempt: true, marketFact: async () => null })` on the `deed`
household: the prose call fails, the `'app'` note is written, and the document is read back (`origin: 'app'`,
`facts`, `text: null`, `writtenAt` a Timestamp). The `'ai'` shape is S2's. D. `GET /api/cron/month-notes` with the secret on a
day after the third → `{ success: true, notes: { written: 0, … } }` and no read in the emulator's log. E. Nothing on screen (no surface yet).
F. **Before and after** (obligation 5): no surface yet; the page prints two notes, with the jolt and the figures
each was written from. They come from **probes that SPEND, the owner's one step here (obligation 4): each only on
his yes, asked with the month and the estimate, on the local server alone (decision 125)**: (1) on the mirror
(WORKFLOW.md § 3), `npm run month-note -- mirror@example.com <yyyy-mm> --yes`, on a month a dry run (free) shows with
a jolt, named in the question that asks his yes: one prose call, an estimate of 0,02–0,04 $; (2) the same on a month whose largest jolt is the market, if his history has one: the prose call
plus the fact call with two searches, about 0,10 $ in all (decision 58). The `usage` of each answer is logged
(`[month-note] usage: <input> in, <output> out, <searches> searches`) and the real cost per note is written in
doc/guide/nota-ai.md with its date. The words are his to judge, on the page. G. The throwaway seed and scripts
deleted, `npm run mirror:remove`.

The `usage` log line is part of this spec (§ 4.3, the `console.info` after each `.finalMessage()`; M1).

## 8. Putting it into service

- `firebase deploy --only firestore:rules` — the owner's command, one line, expected «rules released»; before
  the deploy of the code (a client read of the new path is denied until then, and nothing reads it yet).
- The fifth cron starts with the deploy of `vercel.json`; the first automatic note is the next 1st of a month.
  Self-hosters add the fifth line by hand (DOCKER.md).
- No migration, no index (the documents are read by path).
- PR `develop` → `main` at the end of this spec (index § 8): from then the production cron runs; the first
  result is the line `[cron] month-notes <yyyy-mm>: notes { written, quiet, skipped, errors, left }` of the
  function's log. No command reaches production (decision 125): there a note is written by the cron alone.

## 9. Documentation

- `doc/guide/nota-ai.md` — § La regola: the purchases (the three signs, no jolt of their own, the line they open);
  § Per-page blind spots: a house paid with no mortgage, one whose deposits passed half of the price and one paid
  whole by the mortgage with no transfer are not told as bought. § Il lavoro: the cron, the gates (days, AI off, demo), the ledger kind, the three
  attempts and the `'app'` note, the two calls with their prompts' rules and their checks, the allowlist, the
  shared market fact, the 200 s budget, the store and its type, the manual command, the cost per note (estimate
  until F writes the measured one); § Per-page blind spots: a quiet month leaves a ledger row and no document; an
  account left out for three days has no note; a month whose snapshot is written after the third has no note
  (the command writes it, from a development server alone — decision 125); the fact is the same for every
  account of a run; a market month with no allowlisted source has no market sentence; a later correction of the
  month's snapshot or rows leaves the note as written (ESP-12's «Modifica» and «Rimuovi» change it;
  `npm run month-note -- … --yes --replace` writes it again, on a local server).
- `doc/guide/server.md` — «Five crons», the month notes' line, `month-notes` in the cron routes' list of § Files
  (7), the POST that answers a development server only; «A new cron is written in four places» unchanged;
  the ledger serves a non-email kind; the server reads `NEXT_PUBLIC_ASSISTANT_AI_ENABLED` in ONE place, this cron.
- `doc/guide/email-pdf.md` — the ledger's kinds list gains `month-note`.
- `doc/guide/assistente.md` (324) and AGENTS.md (544) — the exception sentence of § 5; AGENTS.md § 3 — the
  nota-ai stub written by ESP-10 gains one clause: the `month-notes` cron, the store
  `monthNotes/{uid}/months/{yyyy-mm}`, `npm run month-note`.
- `doc/guide/storico.md` — `fetchSettings` returns the pension start: the server's Driver equals Storico's.
- `doc/guide/impostazioni.md` § Settings — the eighth place gains the field.
- `lib/constants/aiModels.ts` header — the fourth prose surface and its `end_turn` branch.
- README.md § Key Features › Historical Analysis (a bullet beside the «AI Assistant» one of Performance Analytics:
  the note in one sentence — what it is, when it is written, that it can be removed), CLAUDE.md
  («Latest» replaced; Data & Integrations: Sonnet 5.5 also for the month note), SETUP.md, DOCKER.md (§ 4.7).
- `doc/esperienza/README.md` § 6 — the row of 11 to `merged`.

## 10. Declared out of scope

- Editing, removing, restoring a note; the client's read hook and query key → ESP-12.
- Showing the note → ESP-13 (Hall of Fame), ESP-14 (Storico). Until then a written note is visible only in the
  Firestore console and in the command's output.
- A note in the emails or the PDF → not planned (the jury's refusal, kept).
- A per-account switch, a «Rigenera» button → not planned (decision (g); the command with `--replace` is the
  owner's regeneration).
- Notes for the months already closed → not planned as a batch (the command, one month at a time, on his yes).
- A DESIGN.md amendment → ESP-12 (the dialog that first carries the accent outside the AI Surfaces).

## 11. How it is implemented

`/implementa doc/esperienza/ESP-11-nota-ai-scrittura.md`

Model: **Opus 5.5**, effort **medium** — an L spec: a new cron, a new store with its rules, three shared
contracts (C13–C15), a model surface with web search and untrusted output, and a written exception to a repo
rule. Estimated size: L (9 new source files and 6 new test files, 9 touched, 5 documents of deployment, 18 tests).

Oltre ai passi del comando, questa spec chiede:

Leggi doc/guide/nota-ai.md (la regola, scritta da ESP-10), doc/guide/server.md (cron, validazione,
output del modello come input non fidato), doc/guide/email-pdf.md (il registro emailDeliveries, il
cron della revisione delle spese) e l'intestazione di lib/constants/aiModels.ts PRIMA di scrivere
codice in quei domini; leggi app/api/cron/spending-review/route.ts e
lib/server/spendingReviewEmailService.ts come modelli.

Implementa la spec così com'è scritta, nell'ordine: il puro (§ 4.1; U1–U4, U6), fetchSettings e gli
export (§ 4.2; U5), il lettore (S5), il modello (§ 4.3; M1), l'archivio e il servizio (§ 4.4;
S1–S4), la route (§ 4.5; R1–R5), il comando (§ 4.6), regole, mirror e i quattro posti del cron (§
4.7; V1), i documenti del § 9 e la riga 11 di doc/esperienza/README.md § 6 a `merged`. OGNI test del
§ 6 va visto rosso con la sua mutazione prima di tenerlo.

Modello: Sonnet 5.5 (MONTH_NOTE_MODEL). In tutta la sessione il modello è FINTO (l'SDK mockato nei
test, lo stub nel collaudo C): nessuna chiamata vera prima della fase F. Le sonde della fase F
SPENDONO (circa 0,03 $ una nota, circa 0,10 $ una nota di mercato con la ricerca web): ognuna parte
solo col mio sì, e mi dici prima quale mese e quanto costa.

Fermati e chiedimi se: la sonda F risponde 400 su un dominio della lista (mi mostri l'errore: la lista
è una scelta reversibile, la cambio io); una frase dei due prompt o di «È il mese in cui …» ti sembra
sbagliata (le parole sono mie). (I tipi dell'SDK 0.115.0 accettano `allowed_domains`; il `kind` del
registro è una stringa libera.) Il comando `npm run month-note` parla solo con il server locale
(decisione 125): non aggiungere `--url` né un altro host.
