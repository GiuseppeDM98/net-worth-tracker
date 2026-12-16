# ESP-09 — Yearly budget review, the invites: the Budget tab's tile, the Assistente's one-tap start, the yearly email's line

> Series `doc/esperienza/` (index: [README.md](README.md)). Depends on: ESP-05 (C4, C6), ESP-06 (C7), ESP-07 (C9),
> ESP-08 (the card its E2E confirms). Closes the budget review (owner's point 6). Extends contract C6 (two sentences
> in `lib/utils/budgetNarrative.ts`); adds contract C10 (`lib/utils/budgetReviewInvite.ts`). Written on 2026-12-05;
> every `file:line` is cited @ a17ae44d (the function's name is the anchor). Decisions 28, 29, 124.

## 1. The problem today (evidence on the code)

- **After ESP-08 a review exists only for who knows to write it.** The Assistente reads «rivediamo i budget» as the
  mode `budget_review` (ESP-07) and draws its cards (ESP-08); no surface says that the year is closed and the
  review is due. `components/cashflow/BudgetTab.tsx › BudgetTab` (171) ends on the grid's wrapper and the
  `SETTINGS_ID` block (511–512) with nothing about a review; its root is `space-y-4` (356).
- **The Assistente's empty chat offers four suggestions that send nothing.**
  `components/assistant/AssistantPageClient.tsx › handleSuggestionSelect` (424–435) writes the composer;
  `components/assistant/AssistantConversazioneTile.tsx` (121–131) renders `AssistantPromptRows` alone. DESIGN.md's
  paragraph «The Assistente page» says it: «An empty chat offers four written suggestions built from what the
  account holds; pressing one writes it in the composer and sends nothing.»
- **A link can prepare the page, never send.** `?mode=registra` is read once (`registerFirst`, 164–165) and leaves
  the URL in an effect (526–540) that only focuses the composer. A message with a fixed reading is sent by
  `streaming.submit(prompt, { route })` (`handleReread`, 447–452; `lib/hooks/useAssistantStreaming.ts › submit`,
  206; `AssistantSubmitOptions`, 76–80).
- **Nobody reads `reviewedYear` on the client.** ESP-06 put it on `useBudgetConfig`'s result and on
  `useBudgetConfigQuery(ownerId)`; ESP-07's server writes it. `lib/hooks/useAssistantStreaming.ts`'s `done` branch
  (332–356) only updates the streamed message; once the SSE loop ends, `submit` invalidates the threads alone
  (364–366, `invalidateAssistantThread`, 116–127): a review marked by the server leaves a mounted reader of
  `['budget-config', ownerId]` on the old value.
- **The yearly email has no budget content.** `lib/server/monthlyEmailService.ts › buildPeriodEmailData` (956)
  attaches `budgetAlerts` to a monthly email only (1042–1046); `generateEmailHtml` (1454) pushes
  `buildBudgetTile(data)` (1649), which is empty without alerts (`buildBudgetTile`, 1373–1375). The yearly email
  of year Y leaves on 1–3 January Y+1 (`lib/utils/emailSchedule.ts › emailsDueOn`, 39–45, `EMAIL_CATCH_UP_DAYS`
  = 3).
- **The gate to show a door to the Assistente exists**: `lib/utils/navUtils.ts › isAssistantBridgeShown` (31),
  computed by `components/cashflow/CashflowPageClient.tsx` (188) from `assistantConfigured`, the demo and the
  flag; `BudgetTab` is mounted at 472 without it.
- **The precedent for a per-browser «not now»**: `lib/utils/celebrationUtils.ts` (`STORAGE_PREFIX`, 14;
  `hasCelebrated`, 22; `markCelebrated`, 36) — `localStorage` inside `try`/`catch`.

## 2. Goal and acceptance criteria

From 4 January to the end of February, an account with at least one expense budget whose closed year is not
reviewed is invited in three places — a tile on Cashflow › Budget, a card in the Assistente's empty chat, one line
in the yearly email — and ONE tap starts the review. Once the server has marked the year the invites are gone.

1. `resolveBudgetReviewInvite` returns the year only when: the Italian day is in the window `due`, the
   configuration holds an expense budget, `reviewedYear` is not the closed year, the Assistente is shown. Proof: U1.
2. Cashflow › Budget shows the tile «Revisione dei budget» after the grid and before the settings, never as a row
   of the phone composition; «Inizia la revisione» is a link to `/dashboard/assistant?revisione=budget`. Proof:
   D1, X1.
3. «Non ora» hides the tile for that owner and that year in that browser, a reload included; it hides nothing
   else. A browser without storage shows the tile at every visit and never throws. Proof: U2, D1, X2.
4. The Assistente opened with `?revisione=budget` — outside the demo, configured, the thread list answered — sends
   ONE message «Rivediamo i budget del <anno>.» with the route `{ intent: 'budget_review', period: { kind: 'year',
   year }, webSearch: false }`, and the parameter leaves the URL: a reload sends nothing. Proof: X1.
5. The Assistente's empty chat shows the invite card above the suggestions when criterion 1 holds; its button
   sends the same message once; the four suggestions still only write the composer. Proof: D2, X2.
6. A `done` event that carries a review's table invalidates `['budget-config', ownerId]`: «Nuova conversazione»
   after a review shows no invite card. Proof: H1, X1.
7. The yearly email — never the monthly — carries the tile «Revisione dei budget» with one sentence when the
   account holds an expense budget, the year is not reviewed, `NEXT_PUBLIC_ASSISTANT_AI_ENABLED` is not `'false'`
   and `ANTHROPIC_API_KEY` is set; a failed read of the budgets sends the email without it. Proof: E1, E2.
8. Outside the window, in demo, with the flag off or the key missing, nothing of the above is on screen and the
   Assistente does not read `budgets/{ownerId}` (`isBudgetReviewReadDue` is the query's `enabled`). Proof: U1, X3.
9. The first screen of Cashflow › Budget at 390 is unchanged: `npm run mobile:census` and `npm run mobile:budget`
   green. Proof: § 7 A.

## 3. Decisions

**The owner's** (index § 3): 28 (the invites are a tile on the Budget tab, a card in the Assistente and a line in
the yearly email; from 4 January to the end of February) · 29 (no cron, no thread created by the server: the review
starts from a tap) · 124 («at the bottom» of 28 is the bottom of the tiles: the invite sits after the grid and
BEFORE the Impostazioni block, which is configuration, not content).

**Adopted, reversible** (declared in the index § 4):
- (a) The invites need at least one expense budget: without one a review has nothing to propose against, and
  ESP-05's `new` proposals alone do not justify an invite. A review written by hand still answers.
- (b) «Non ora» is stored per browser (`localStorage`, key `budget_review_snoozed_<ownerId>_<year>`), not on the
  account, and hides the Budget tab's tile only: the Assistente's card and the email's line stay.
- (c) The link's parameter is `?revisione=budget` and it sends at any date, the window apart: on 1–3 January the
  answer is ESP-07's «too early» sentence.
- (d) The Assistente's invite is a card above the suggestions with a button, not a fifth suggestion: a suggestion
  writes the composer, a button named «Inizia la revisione» sends. DESIGN.md's sentence is amended by hand (§ 9).
- (e) The email's line is a tile of its own («Revisione dei budget», scope the year) after the budget tile's slot,
  its sentence in `budgetNarrative.ts`; the email carries no link beyond its existing button to the app.
- (f) Neither invite is a generated surface (an invitation written by code: no `AI_GENERATED_SURFACE_CLASS`), but
  «Inizia la revisione» asks a model in both places — the card's button sends the message, the tile's link opens
  the Assistente and sends it at once — so both take `AI_CONTROL_ACCENT_CLASS` on hover and focus only, as
  «Rileggi» does (DESIGN.md → The AI-Accent Rule).
- (h) An expense budget of 0 € is no budget to review: the invites ask for one above zero, as the review and
  every summary do.
- (i) Every fixture that plants an expense budget and is not a test of the invites writes `reviewedYear` of the
  closed year (the census seed, the two Budget suites): between 4 January and the end of February a real clock
  would otherwise grow the tile under them.
- (g) The E2E freezes the browser on 15 January 2026 — a past window, as
  `e2e/mobile-composition.hof.mobile.spec.ts` freezes a past day — so the reviewed year there is 2025.

**Overturned while writing** (my own earlier plan, never the owner's): `reviewedYear` is written by the server
(ESP-07), so this spec writes nothing to `budgets/{ownerId}`; it only makes the client read it again.

## 4. Solution

### 4.1 `lib/utils/budgetReviewInvite.ts` (new — contract C10)

```ts
import type { AssistantRouteOverride } from '@/types/assistant';
import type { BudgetItem } from '@/types/budget';
import { budgetReviewWindow, budgetReviewYear, isBudgetReviewInvited } from '@/lib/utils/budgetReview';
import { normalizeBudgetItem } from '@/lib/utils/budgetUtils';

/** The link that starts a review: the Assistente reads the parameter once and sends. */
export const BUDGET_REVIEW_PARAM = 'revisione';
export const BUDGET_REVIEW_PARAM_VALUE = 'budget';
export const BUDGET_REVIEW_HREF = `/dashboard/assistant?${BUDGET_REVIEW_PARAM}=${BUDGET_REVIEW_PARAM_VALUE}`;

const SNOOZE_PREFIX = 'budget_review_snoozed_';

/** The message an invite sends. The reading travels beside it: the router is not asked. */
export function budgetReviewPrompt(year: number): string {
  return `Rivediamo i budget del ${year}.`;
}

export function budgetReviewRoute(year: number): AssistantRouteOverride {
  return { intent: 'budget_review', period: { kind: 'year', year }, webSearch: false };
}

/** A spending limit among the items: an income target alone is nothing to review. */
export function hasExpenseBudget(items: readonly Pick<BudgetItem, 'kind' | 'amount'>[] | null | undefined): boolean {
  return (items ?? []).some((item) => item.kind === 'expense' && item.amount > 0);
}

export interface BudgetReviewInviteInput {
  /** The Italian day, `YYYY-MM-DD`. */
  todayIso: string;
  /** The configuration's items; null or undefined while it is not read. */
  items: readonly Pick<BudgetItem, 'kind' | 'amount'>[] | null | undefined;
  reviewedYear: number | undefined;
  /** The Assistente is reachable: configured, outside the demo, its flag not off. */
  assistantShown: boolean;
}

/** Whether the Assistente reads the configuration at all: only inside the window, only where it is shown. */
export function isBudgetReviewReadDue(todayIso: string, assistantShown: boolean): boolean {
  return assistantShown && budgetReviewWindow(todayIso) === 'due';
}

/** The year to invite a review of, or null: window, an expense budget, not reviewed, the Assistente shown. */
export function resolveBudgetReviewInvite(input: BudgetReviewInviteInput): { year: number } | null {
  if (!input.assistantShown) return null;
  if (!hasExpenseBudget(input.items)) return null;
  if (!isBudgetReviewInvited(input.todayIso, input.reviewedYear)) return null;
  return { year: budgetReviewYear(input.todayIso) };
}

/**
 * The yearly email's invite, from the raw `budgets/{uid}` document: `year` (the email's, the closed one) when an
 * expense budget exists and the year is not reviewed, else undefined. The cron sends it on 1–3 January,
 * «Invia ora» on any day: `readBudgetReviewInviteYear` drops the line outside 1 January – end of February.
 * The items are raw: `normalizeBudgetItem` gives a historical item without `kind` its `'expense'`.
 */
export function budgetReviewEmailYear(data: Record<string, unknown> | undefined, year: number): number | undefined {
  if (!data) return undefined;
  const items = Array.isArray(data.items) ? (data.items as Array<BudgetItem & { monthlyAmount?: number }>).map(normalizeBudgetItem) : [];
  if (!hasExpenseBudget(items)) return undefined;
  return data.reviewedYear === year ? undefined : year;
}

function snoozeKey(ownerId: string, year: number): string {
  return `${SNOOZE_PREFIX}${ownerId}_${year}`;
}

/** «Non ora» on the Budget tab, per browser. Storage can be missing (private browsing): then never snoozed. */
export function isBudgetReviewSnoozed(ownerId: string, year: number): boolean {
  try {
    return localStorage.getItem(snoozeKey(ownerId, year)) === 'true';
  } catch {
    return false;
  }
}

export function snoozeBudgetReview(ownerId: string, year: number): void {
  try {
    localStorage.setItem(snoozeKey(ownerId, year), 'true');
  } catch {
    // Nothing to keep: the tile hides for this visit through its own state.
  }
}
```

### 4.2 The sentences — `lib/utils/budgetNarrative.ts` (contract C6, extended)

Beside ESP-05's and ESP-08's sentences:

```ts
/** The invite's sentence — the Budget tab's tile and the Assistente's card. */
export function describeBudgetReviewInvite(year: number): string {
  return `Il ${year} è chiuso: l'Assistente rilegge le spese dell'anno e propone, budget per budget, che cosa alzare e che cosa abbassare. Ogni proposta la confermi tu.`;
}

/** The yearly email's line: it leaves before the window opens, so it names the day. */
export function describeBudgetReviewEmailLine(year: number): string {
  return `Dal 4 gennaio puoi rivedere i budget sul ${year} con l'Assistente: l'invito ti aspetta in Cashflow › Budget.`;
}
```

### 4.3 The Budget tab — `components/cashflow/budget/BudgetReviewInvite.tsx` (new) and its mount

```tsx
'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { Tile } from '@/components/ui/tile';
import { AI_CONTROL_ACCENT_CLASS } from '@/lib/constants/aiAccent';
import { cn } from '@/lib/utils';
import { describeBudgetReviewInvite } from '@/lib/utils/budgetNarrative';
import { BUDGET_REVIEW_HREF, isBudgetReviewSnoozed, snoozeBudgetReview } from '@/lib/utils/budgetReviewInvite';

/**
 * The yearly review's invite on Cashflow › Budget: off the tab's axis — the tab reads a month, this
 * tile the closed year, named in its aside (DESIGN.md → The Off-Axis Tile Rule). Mounted only once the
 * configuration is read and `resolveBudgetReviewInvite` gives a year, keyed by owner and year: the lazy
 * initializer reads the browser's «Non ora» once, on the client.
 */
export function BudgetReviewInvite({ ownerId, year }: { ownerId: string; year: number }) {
  const [snoozed, setSnoozed] = useState(() => isBudgetReviewSnoozed(ownerId, year));
  if (snoozed) return null;

  const handleSnooze = () => {
    snoozeBudgetReview(ownerId, year);
    setSnoozed(true);
  };

  return (
    <Tile
      eyebrow="Revisione dei budget"
      aside={`anno ${year}`}
      reading={[{ text: describeBudgetReviewInvite(year) }]}
      ariaLabel="Revisione dei budget"
    >
      <div className="mt-4 flex flex-wrap gap-2">
        <Button asChild className={cn('h-11 border border-transparent desktop:h-9', AI_CONTROL_ACCENT_CLASS)}>
          <Link href={BUDGET_REVIEW_HREF}>Inizia la revisione</Link>
        </Button>
        <Button variant="ghost" className="h-11 desktop:h-9" onClick={handleSnooze}>
          Non ora
        </Button>
      </div>
    </Tile>
  );
}
```

`components/cashflow/BudgetTab.tsx`:
- `BudgetTabProps` gains `assistantShown: boolean`; `components/cashflow/CashflowPageClient.tsx` passes
  `assistantShown={showAssistantBridge}` where it mounts `BudgetTab` (472).
- In the body, after `budget` and `now` exist:

```ts
// The yearly review's invite: only on a configuration that was read, never on the demo's.
const reviewInvite = budget.loading || budget.loadFailed
  ? null
  : resolveBudgetReviewInvite({ todayIso: getItalyDateIso(now), items: budget.items, reviewedYear: budget.reviewedYear, assistantShown });
```

- In the returned tree, a direct child of the root `space-y-4`, AFTER the stage wrapper's closing `</div>` (509)
  and BEFORE `<div id={SETTINGS_ID}>` (512):

```tsx
{reviewInvite && ownerId && (
  <BudgetReviewInvite key={`${ownerId}:${reviewInvite.year}`} ownerId={ownerId} year={reviewInvite.year} />
)}
```

It is not a `SectionSpec`: `resolveBudgetSections`, `useMobileSections` and `useTabletComposition` are untouched,
so on a phone it sits below «Il resto della pagina», where the settings already are.

### 4.4 The Assistente — the card, the one-tap start, the parameter

**`components/assistant/BudgetReviewInviteCard.tsx`** (new):

```tsx
'use client';

import { Button } from '@/components/ui/button';
import { AI_CONTROL_ACCENT_CLASS } from '@/lib/constants/aiAccent';
import { cn } from '@/lib/utils';
import { COSTUME_FRAME_RADIUS_CLASS } from '@/lib/constants/themeCostume';
import { describeBudgetReviewInvite } from '@/lib/utils/budgetNarrative';

/** The yearly review's invite in an empty chat: its button SENDS — the suggestions below only write. */
export function BudgetReviewInviteCard({ year, onStart, disabled }: { year: number; onStart: () => void; disabled?: boolean }) {
  return (
    <div
      role="group"
      aria-label="Revisione dei budget"
      className={cn('mb-3 flex flex-wrap items-center justify-between gap-3 border border-border bg-muted/40 p-3', COSTUME_FRAME_RADIUS_CLASS)}
    >
      <p className="min-w-0 flex-1 basis-56 text-[13px] text-foreground">{describeBudgetReviewInvite(year)}</p>
      <Button className={cn('h-11 border border-transparent desktop:h-9', AI_CONTROL_ACCENT_CLASS)} onClick={onStart} disabled={disabled}>
        Inizia la revisione
      </Button>
    </div>
  );
}
```

**`components/assistant/AssistantConversazioneTile.tsx`**: `AssistantConversazioneTileProps` gains
`reviewInvite?: { year: number; onStart: () => void }`; in the empty branch (121–131), inside `<div className="mt-3">`
and before the rows or their skeleton:

```tsx
{reviewInvite && <BudgetReviewInviteCard year={reviewInvite.year} onStart={reviewInvite.onStart} disabled={isStreaming} />}
```

**`components/assistant/AssistantPageClient.tsx`** — the first block goes right after `today` (159): `todayIso`,
`reviewRequested`, `reviewWindowOpen` and `useBudgetConfigQuery` are hooks and sit above the early return at
`if (loadingThreads)` (541); `startBudgetReview` after `handleReread` (447), the parameter's effect after the
`?mode=registra` effect, both above that return:

```ts
// The yearly budget review. The Italian day, stable for the session like `today`.
const todayIso = useMemo(() => getItalyDateIso(new Date()), []);
// `?revisione=budget` (the Budget tab's link), read once.
const [reviewRequested] = useState(() => searchParams.get(BUDGET_REVIEW_PARAM) === BUDGET_REVIEW_PARAM_VALUE);
// The configuration is read only inside the window: the rest of the year the page never asks for it.
const reviewWindowOpen = isBudgetReviewReadDue(todayIso, assistantConfigured && !isDemo);
const { data: budgetConfig } = useBudgetConfigQuery(ownerId, reviewWindowOpen);
const reviewInviteYear = resolveBudgetReviewInvite({
  todayIso,
  items: budgetConfig ? budgetConfig.items : null,
  reviewedYear: budgetConfig ? budgetConfig.reviewedYear : undefined,
  assistantShown: reviewWindowOpen,
});

// One tap: the message leaves with its reading, the router is not asked; the focus goes to «Interrompi risposta».
const startBudgetReview = (year: number) => {
  void streaming.submit(budgetReviewPrompt(year), { route: budgetReviewRoute(year) });
  requestAnimationFrame(() => stopRef.current?.focus());
};
```

The tile receives `reviewInvite={isEmptyState && reviewInviteYear ? { year: reviewInviteYear.year, onStart: () =>
startBudgetReview(reviewInviteYear.year) } : undefined}`.

The parameter, beside the `?mode=registra` effect (526–540) and in its form — `useEffectEvent` is already used by
this file (`adoptFetchedBundle`, 284):

```ts
// `?revisione=budget`, ONCE, under the conditions of `?mode=registra`: the param leaves the URL and the review
// is sent. The send is an effect event: `streaming.submit` changes at every render and is never a trigger.
const reviewParamHandledRef = useRef(false);
const sendRequestedReview = useEffectEvent(() => {
  startBudgetReview(budgetReviewYear(todayIso));
});
useEffect(() => {
  if (!reviewRequested || reviewParamHandledRef.current || loadingThreads || isDemo || !assistantConfigured) return;
  const timer = setTimeout(() => {
    reviewParamHandledRef.current = true;
    const url = new URL(window.location.href);
    url.searchParams.delete(BUDGET_REVIEW_PARAM);
    window.history.replaceState(null, '', url);
    sendRequestedReview();
  }, 0);
  return () => clearTimeout(timer);
}, [reviewRequested, loadingThreads, isDemo, assistantConfigured]);
```

In demo or unconfigured the parameter is ignored and stays in the URL, as `?mode=registra` does.

### 4.5 `lib/hooks/useAssistantStreaming.ts` — the review's readers read again

A module-level helper (the file's rule: no conditional inside `submit`'s `try`), called in the `done` branch
(332–356) after the message's update; `ownerId` is a `string` there (`submit` returns at 210 without one):

```ts
/** A review marked the year on `budgets/{ownerId}`: the invites read it again. */
function refreshBudgetConfigAfterReview(queryClient: QueryClient, ownerId: string, table: AssistantBudgetReview | undefined): void {
  if (!table) return;
  void queryClient.invalidateQueries({ queryKey: queryKeys.budgetConfig.byOwner(ownerId) });
}
```

Call: `refreshBudgetConfigAfterReview(queryClient, ownerId, event.budgetReview);` — a table is present whenever
the server tried to mark the year (the Assistente's review mode: no table on 1–3 January, a table with no card when nothing is
proposed), and the mark is awaited before `done` is sent; a failed mark is only logged (`stream/route.ts ›
budgetReviewResponse`), so the configuration read again still invites, and the next review marks it.

### 4.6 The yearly email — `lib/server/monthlyEmailService.ts`

- `MonthlyEmailData` (133) gains `/** The closed year a budget review is invited for — yearly email only. */
  budgetReviewYear?: number;`
- A reader beside `buildBudgetAlertsForMonth` (871):

```ts
/** The yearly email's invite to the budget review: a year or nothing. Never blocks the email. */
async function readBudgetReviewInviteYear(userId: string, year: number): Promise<number | undefined> {
  if (process.env.NEXT_PUBLIC_ASSISTANT_AI_ENABLED === 'false' || !process.env.ANTHROPIC_API_KEY) return undefined;
  // «Invia ora» sends the closed year on any day: the line only while its invite can still show.
  const todayIso = getItalyDateIso(new Date());
  if (budgetReviewWindow(todayIso) === 'open' || closedBudgetYear(todayIso) !== year) return undefined;
  try {
    const snap = await adminDb.collection('budgets').doc(userId).get();
    return budgetReviewEmailYear(snap.data(), year);
  } catch (error) {
    console.error(`[email] budget review invite unreadable for user ${userId}:`, error);
    return undefined;
  }
}
```

  with `import { budgetReviewWindow, budgetReviewYear as closedBudgetYear } from '@/lib/utils/budgetReview';` (the
  alias: `buildPeriodEmailData` holds a local `budgetReviewYear`).
- In `buildPeriodEmailData`, after `budgetAlerts` (1043–1046):
  `const budgetReviewYear = periodType === 'yearly' ? await readBudgetReviewInviteYear(userId, year) : undefined;`
  and `budgetReviewYear,` in the returned object beside `budgetAlerts` (1078). `year` is the email's year — the
  closed one (`emailsDueOn`).
- A tile builder beside `buildBudgetTile` (1373), pushed right after it in `generateEmailHtml` (1649):

```ts
function buildBudgetReviewTile(data: MonthlyEmailData): string {
  if (data.periodType !== 'yearly' || data.budgetReviewYear === undefined) return '';
  return emailTile({
    eyebrow: 'Revisione dei budget',
    scope: String(data.budgetReviewYear),
    reading: [{ text: describeBudgetReviewEmailLine(data.budgetReviewYear) }],
  });
}
```

`emailTile` draws it with `PRINT_COLORS` (The Out-Of-DOM Token Rule): no new colour, no new markup. The AI
comment's prompt (`buildEmailAiPrompt`) does not receive the field; the PDF export is untouched.

### 4.7 The E2E harness — `e2e/assistantRegister.ts`

- `FakeAnswer` gains `budgetReview?: unknown` (the table) and `beforeAnswer?: () => Promise<void>` (what the real
  server does before `done`: here, marking the year).
- `plantExchange` gains a fifth parameter `extra: Record<string, unknown> = {}` spread on the assistant message's
  document; `installFakeStream` passes `{ budgetReview }` when the answer has one, awaits `beforeAnswer`, and adds
  `...(budgetReview ? { budgetReview } : {})` to its `done` event.
- `modeOf(reading)` already returns the reading's intent: a `FakeReading` with `intent: 'budget_review'` is stored
  as that mode.

### 4.8 The fixtures that plant a budget

`scripts/seedCensusE2E.mts › seedBudget` writes `reviewedYear: Number(getItalyDateIso(now).slice(0, 4)) - 1` beside
the items: the census measures the first screen, and the yearly invite, never on it, stays out of every run (§ 2
criterion 9 by construction). The plants of `budgets/test-user-1` in `e2e/cashflow.budget.spec.ts`,
`e2e/cashflow.budget.mobile.spec.ts` and `e2e/mobile-composition.cashflow.mobile.spec.ts` gain the same field,
computed the same way: with the real clock those suites would grow the tile between 4 January and the end of
February. X1–X3 plant without it.

## 5. Constraints and traps

- **The First-Screen Rule / Small-Screen Composition** (DESIGN.md): what a composed page shows first does not
  change. Here it means: the invite is not a section, it sits after the rest; `npm run mobile:census` and
  `npm run mobile:budget` close green on `cashflow` › `budget`. The census account is seeded as reviewed (§ 4.8):
  no run, in any month, measures the tile.
- **The Off-Axis Tile Rule**: the tab's axis is the month, the tile's window the closed year — its aside says
  «anno 2026».
- **The AI-Accent Rule**: neither invite is a generated surface (no `AI_GENERATED_SURFACE_CLASS`); «Inizia la
  revisione» asks a model in both places and takes `AI_CONTROL_ACCENT_CLASS` on hover and focus only, as
  «Rileggi» does (`import { AI_CONTROL_ACCENT_CLASS } from '@/lib/constants/aiAccent';`).
- **The Conversation-Is-Content Rule**: the Assistente's card is a muted block inside the «Conversazione» tile
  (`bg-muted/40`, the frame's radius), never `bg-card`.
- **A component never calls a read service** (AGENTS.md § React Query): the Assistente reads
  `useBudgetConfigQuery(ownerId, enabled)`; the Budget tab reads `useBudgetConfig`'s result.
- **`budgetConfigQueryOptions` has `staleTime: 0`** (`lib/hooks/useBudgetConfigQuery.ts`): every mount of the Assistente inside the window
  reads `budgets/{ownerId}` once; outside the window `enabled` is false and nothing is read.
- **React Compiler**: no ref is written during render (`reviewParamHandledRef` is written in the timer); the send
  from the effect goes through `useEffectEvent`; `refreshBudgetConfigAfterReview` is module-level.
- **Strict Mode**: the effect's timer is cleared by its cleanup and the ref is set inside the timer — one send.
- **`localStorage` only in a lazy initializer and in a handler**, inside `try`/`catch`; never during a render that
  can run on the server: `BudgetReviewInvite` mounts after the configuration is read.
- **The email never waits on this**: the read is one `get()`, its failure is logged and the email leaves.
- **Demo**: `isAssistantBridgeShown` is false, the Assistente is locked — no invite, no read, the parameter ignored.
  **Shared account**: the co-owner sees the owner's invites (`ownerId`) and starts the owner's review; the snooze
  key is per owner and per browser.
- **Tailwind v4**: every class is a literal.
- **No owner data**: invented names and round figures in fixtures, tests and the E2E.

## 6. Tests per level (each with the mutation that proves it)

| # | File | Asserts | Mutation that must turn it red |
| --- | --- | --- | --- |
| U1 | budgetReviewInvite (new) | `resolveBudgetReviewInvite`: on `2027-01-04` and `2027-02-28` with an expense budget, no `reviewedYear`, the Assistente shown → `{ year: 2026 }`; null on `2027-01-03`, on `2027-03-01`, with `reviewedYear: 2026`, with income targets only, with an expense item of 0 € alone, with `items` null, with `assistantShown: false`; `isBudgetReviewReadDue`: true on `2027-01-04` with the Assistente shown, false on `2027-03-01`, on `2027-01-03`, and with `assistantShown: false`; `budgetReviewEmailYear`: 2026 for a document with an expense item, undefined when `reviewedYear` is 2026, when the items are income only, when the document is undefined | drop the `hasExpenseBudget` test |
| U2 | budgetReviewInvite | `budgetReviewPrompt(2026)` and `budgetReviewRoute(2026)` exact; with a stubbed `localStorage`: not snoozed → `snoozeBudgetReview` → snoozed for that owner and year, not for another year nor another owner; with `localStorage` throwing: `isBudgetReviewSnoozed` false, `snoozeBudgetReview` does not throw | key without the year |
| U3 | budgetNarrative | the two sentences with the year | swap the two |
| D1 | budgetReviewInvite.dom (new, `.test.tsx`) | the tile: the eyebrow, «anno 2026», the sentence, a link named «Inizia la revisione» with `href` `/dashboard/assistant?revisione=budget`; «Non ora» removes the tile and writes the key; mounted with the key already set → nothing rendered | initialise `snoozed` to false whatever the storage |
| D2 | budgetReviewInviteCard.dom (new) | the card: the sentence, the button; a click calls `onStart` once; `disabled` disables the button | call `onStart` on mount |
| H1 | useAssistantStreaming | a `done` with `budgetReview` invalidates `['budget-config', ownerId]`; a `done` without leaves it | invalidate whatever the event |
| E1 | monthlyEmailService | `buildPeriodEmailData` yearly: `budgetReviewYear` is the year when `budgets/{uid}` holds an expense item; undefined with `reviewedYear` equal to the year, with the flag `'false'`, without the key, when the read throws (and the data still returns); a document whose expense item has no `kind` → the year; a yearly email built on 15 March (clock mocked) → undefined; monthly: `budgetReviewYear` is undefined and `budgets/{uid}` is read once (the alerts' read) and the field is undefined | read it for a monthly email |
| E2 | monthlyEmailService (`generateEmailHtml`) | a yearly email with `budgetReviewYear: 2026` holds «Revisione dei budget» and the sentence once; without the field, and a monthly email with it, do not | drop the `periodType` test in the tile builder |
| X1 | `e2e/assistant.budget-review.spec.ts` (new) | clock at `2026-01-15T12:00:00+01:00`; `budgets/test-user-1` planted with two expense items and a ceiling; Cashflow › Budget shows the tile; «Inizia la revisione» → the Assistente, the URL without `revisione`, ONE request with prompt «Rivediamo i budget del 2025.» and `route.intent` `budget_review`, `route.period` `{ kind: 'year', year: 2025 }`; the fake marks `reviewedYear: 2025` and answers with a table of two cards; the cards are on screen; «Conferma» on the first → `budgets/test-user-1` holds the new amount and `reviewedYear: 2025`; a reload sends no second request; «Nuova conversazione» shows no invite card; Cashflow › Budget shows no tile | send from the effect without removing the parameter |
| X2 | same file | same plant; «Non ora» hides the tile, a reload keeps it hidden; the Assistente's empty chat shows the invite card; a suggestion pressed sends no request; the card's button sends one request with the same prompt and route | make the snooze hide the Assistente's card |
| X3 | same file | clock at `2026-03-15T12:00:00+01:00`, same plant: no tile on Cashflow › Budget, no card in the Assistente's empty chat | in `resolveBudgetReviewInvite` replace `isBudgetReviewInvited(input.todayIso, input.reviewedYear)` with `input.reviewedYear !== budgetReviewYear(input.todayIso)` |
| X4 | `e2e/assistant.budget-review.mobile.spec.ts` (new) | 390, clock and plant of X1: the first screen of Cashflow › Budget holds no «Revisione dei budget»; scrolled to, the tile has no horizontal overflow and its buttons are 44 px tall; a tap on «Inizia la revisione» sends the one request; the cards do not overflow | make the tile a section row |

The E2E specs call `plantFixture()` in `beforeAll` and `removeFixture()` in `afterAll`, and plant and delete
`budgets/test-user-1` and the thread `e2e-reg-thread` in `beforeEach`/`afterEach` through `admin()`
(`e2e/assistantRegister.ts`); the two expense items are category budgets on `FOOD_ID` and `HEALTH_ID` (monthly,
400 and 100 €) — `useBudgetConfig` drops an item whose category does not exist — so the Budget tab keeps them and
ESP-08's cards accept the table that names them by id.

## 7. Guided verification (WORKFLOW.md § 2)

A. Invariance: `npx tsc --noEmit`, `npm run lint`, the whole Vitest suite under the three zones, `npx playwright
test e2e/assistant e2e/cashflow.budget`, `npm run perf:budget`, `npm run mobile:census -- --email=census@example.com`
and `npm run mobile:budget` on the :3200 build. B. Desktop, emulators, a throwaway Playwright script (deleted in G)
with the clock at 15 January 2026 and a planted year of rows and budgets (`__tests__/fixtures/budgetReviewYear.ts`,
ESP-05) — expected: the tile on Cashflow › Budget; «Inizia la revisione» → the one request; the stream is faked as in X1
(no model before F); the cards; a confirmation; back on Cashflow › Budget the tile is gone and the amount is the
confirmed one. C. 390 and
768×1024: the tile below the rest, the buttons 44 px, the Assistente's card wraps its button under the sentence.
D. Under the UI: `localStorage` holds `budget_review_snoozed_<uid>_2025` after «Non ora»; `budgets/{uid}` is
written by the card alone. E. Demo: no tile, no card, `?revisione=budget` sends nothing. Flag off
(`NEXT_PUBLIC_ASSISTANT_AI_ENABLED=false`): no tile. The yearly email rendered by `generateEmailHtml` on the
fixture data into a scratch file: the tile after the comparison, read in a browser at 390 and at 600. F. The owner, on the mirror (`npm run mirror:seed`), with the machine's date inside the
window or — outside it — by writing «rivediamo i budget» in the Assistente: this step CALLS THE MODEL (one Sonnet
5.5 request, 0,06–0,09 $) and starts only on the owner's yes. G. The planted documents, the scratch
email and the scripts are removed; `npm run mirror:remove`.

## 8. Putting it into service

No rule, no index, no migration, no environment variable. `npm run perf:budget` green: the two invite components
are small and static (no new chunk: `BudgetReviewInvite` travels with the lazy Budget tab,
`BudgetReviewInviteCard` with the Assistente). With the commit in `develop`, the owner opens the PR `develop` →
`main`. The first yearly email that can carry the line leaves on 1 January 2027; the invites show from 4 January
2027.

## 9. Documentation

- `doc/guide/revisione-budget.md` — new § Gli inviti: the gate (`resolveBudgetReviewInvite`), the three places,
  «Non ora» and its key, the parameter and its one send, the invalidation after `done`, the email's test and why
  its sentence names the day; § Per-page blind spots: «Non ora» is per browser; the email's line can reach an
  account that reviews by hand on 4 January before reading it.
- `doc/guide/cashflow-budget.md` — the tile after the grid, why it is not a section.
- `doc/guide/assistente.md` — one line beside `?mode=registra`: «`?revisione=budget` sends the yearly review once;
  the empty chat's invite card above the suggestions (doc/guide/revisione-budget.md § Gli inviti)»; the detail
  lives in `revisione-budget.md` (the guide is at 488 lines: its split is the session after this spec, index § 5).
- DESIGN.md → The AI-Accent Rule, by hand: «Inizia la revisione» joins the list of controls that ask a model, and
  «The Assistente page» reads «… beyond the hover of «Invia messaggio», of «Rileggi», of «Rigenera», of «Inizia
  la revisione» and of the suggestion rows».
- `doc/guide/email-pdf.md` — the yearly email's tile and its three conditions.
- `doc/guide/e2e-playwright.md` — `FakeAnswer.budgetReview` / `beforeAnswer`, the frozen clock in a past window,
  the fixtures seeded as reviewed (§ 4.8).
- DESIGN.md, the paragraph «The Assistente page», amended BY HAND (never regenerated): «An empty chat offers four
  written suggestions built from what the account holds; pressing one writes it in the composer and sends nothing.
  From 4 January to the end of February, an account whose budgets are not yet reviewed on the closed year also
  finds one invite above them, and its button — «Inizia la revisione» — sends.»
- CLAUDE.md — «Latest» REPLACED whole; the Cashflow › Budget and Assistente lines name the review; its length in characters, counted with `node`, goes in the session's summary (index § 8 rule 10). README.md — the yearly review in the user's words. `Draft Release Temp.md` — the invites.
- `doc/esperienza/README.md` § 6 — the row of 09 to `implemented`.

## 10. Declared out of scope

- A push or an email of its own for the review → not planned (decision 29: no cron).
- «Non ora» kept on the account across browsers → not planned (adopted (b); reversible on the owner's word).
- An invite outside 4 January – end of February → not planned (decision 28); the review by hand stays.
- A link from the email straight into the review → not planned (adopted (e)).

## 11. The prompt that implements it

```
Ciao, in questa sessione vorrei implementare la spec doc/esperienza/ESP-09-revisione-budget-inviti.md

Contesto, prima di toccare qualsiasi file (le regole del repo cambiano il modo di lavorare):
- Leggi WORKFLOW.md (regole di sessione e di collaudo; l'ultima sezione dice come si
  applicano in questo repo)
- Leggi AGENTS.md (pattern, convenzioni, gotcha)
- CLAUDE.md (l'indice: che cos'è e dove sta ogni cosa, lo stato corrente) è già nel
  contesto: usalo per trovare la guida giusta
- Leggi la spec per intero e l'indice della serie doc/esperienza/README.md (decisioni, contratti
  condivisi, regole della serie)
- Leggi doc/guide/revisione-budget.md, doc/guide/cashflow-budget.md, doc/guide/assistente.md,
  doc/guide/email-pdf.md, doc/guide/prima-schermata.md e doc/guide/e2e-playwright.md PRIMA di scrivere
  codice in quei domini
- Tocca la UI: leggi DESIGN.md (The Off-Axis Tile Rule, The First-Screen Rule, The AI-Accent Rule,
  The Conversation-Is-Content Rule, il paragrafo «The Assistente page») e doc/guide/temi.md § Il costume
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

Implementa la spec così com'è scritta, nell'ordine: il modulo puro e le due frasi (§ 4.1, § 4.2, già
scritti; U1–U3), la tile della scheda Budget e il suo montaggio (§ 4.3; D1), la card, l'avvio a un
tocco e il parametro nell'Assistente (§ 4.4; D2), l'invalidazione dopo `done` (§ 4.5; H1), la riga
dell'email annuale (§ 4.6; E1, E2), l'estensione dell'harness e i due file E2E (§ 4.7; X1–X4), i
documenti del § 9 — la frase di DESIGN.md corretta A MANO, il file non si rigenera — e la riga 09 di
doc/esperienza/README.md § 6 a `implemented`. OGNI test del § 6 va visto rosso con la sua mutazione
prima di tenerlo; l'intera suite gira sotto TZ=Europe/Rome, nel fuso della macchina e sotto TZ=UTC.

Nessun modello si chiama in questa sessione prima della fase F: gli E2E e il collaudo B–E usano lo
stream finto. La fase F chiama Sonnet 5.5 una volta (0,06–0,09 $): parte solo col mio sì.

Fermati e chiedimi se: ESP-05, ESP-06, ESP-07 o ESP-08 non sono in develop; mobile:census o
mobile:budget cambiano una voce di Cashflow › Budget (me la mostri con il numero: la tile resta fuori
dalle sezioni e il seed del censimento è già «rivisto», § 4.8); l'orologio fermo dell'E2E fa perdere la sessione di Firebase Auth (me lo mostri con
l'errore); perf:budget alza un tetto; una frase italiana degli inviti ti sembra sbagliata in un caso
(le parole sono mie).

Collaudo: § 7 (A–E e G; F la faccio io quando mi dici «pronto»). Un branch, un commit, solo dopo il
mio OK con il riassunto del diff. SESSION_NOTES.md non si committa. A commit in develop, ricordami la
PR develop → main (regola dell'indice § 8).

Oltre ad automatizzare le fasi A–E del collaudo, automatizza anche la F, il giro guidato di
WORKFLOW.md § 3, sul mirror: all'inizio della sessione, prima di toccare il codice, cattura sulla
base di partenza le schermate di ciò che cambierà; a lavoro finito ricatturale identiche, con le
fixture ancora vive. Poi dammi l'esito del collaudo in un artifact che spieghi il collaudo fase per
fase e, per ogni schermata, mostri il prima e il dopo come una coppia: al clic si aprono insieme a
schermo intero, alla stessa scala, con un cursore da trascinare per confrontarle e la barra
spaziatrice per alternarle sullo stesso punto.
```

Model: **Opus 5.5**, effort **medium** — an M spec, but across three areas (Cashflow › Budget, the Assistente, the
yearly email), with a composed page's first screen at stake (`mobile:budget`), a send fired from an effect and an
extension of the shared E2E harness. Estimated size: M (five new files, eight touched, 12 tests).
