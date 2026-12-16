# ESP-18 — The verdicts that were never cut: Budget, Dividendi, Centri di Costo

> Series `doc/esperienza/` (index: [README.md](README.md)). Depends on ESP-16 (`composeClosedVerdict`,
> `bindingLine`, the registry). Written on 2026-12-05; every `file:line` is cited @ a17ae44d. Owner's point 5;
> decisions 17, 18, 19, 24, 25.

## 1. The problem today (evidence on the code)

- **Three builders set no cut, by a tested decision of 2026-10-12**: `lib/utils/budgetNarrative.ts ›
  buildBudgetVerdict` (282; `ceilingVerdict` 102–229, `categoriesVerdict` 231–279),
  `lib/utils/dividendiNarrative.ts › buildDividendiVerdict` (239–329), `lib/utils/costCenterNarrative.ts ›
  buildCostCentersVerdict` (175–243) and `buildCostCenterVerdict` (347–379). Pinned by «is never cut on a phone»
  in `__tests__/budgetNarrative.test.ts` (140), `__tests__/costCenterNarrative.test.ts` (160) and
  `__tests__/dividendiNarrative.test.ts` (181).
- **The sentences are long.** Budget over the ceiling with rows in the calendar is 161 characters («Lo superi il
  28 con le spese già in calendario; a 9 giorni dalla fine del mese hai speso 2910 € e hai altri 1200 € in
  calendario (4110 € su 4000 €), 110 € oltre.», `__tests__/budgetNarrative.test.ts`, 132) and is 169 under
  the ceiling with a calendar and a projection (`__tests__/budgetNarrative.test.ts`, 438); Dividendi's is about 200 («Nel 2026 hai incassato 3116 € netti, +18,0% su
  gen–ago 2025, da 7 strumenti; i 7 strumenti con costo medio rendono il 4,6% lordo sul costo negli ultimi 12
  mesi. Il prossimo pagamento è ENI il 15 settembre.»); the list of the centres about 180 («3 centri attivi per
  10.300 € in totale: Automobile è il più caro (5200 €, il 50%) e ad agosto arriva a 260 € su 250 € con le spese
  già in calendario; Bici è fermo da 120 giorni.», `__tests__/costCenterNarrative.test.ts`, 152).
- **Their clauses are joined by «; », « e » and «, »**: no full stop to cut on (`dormantClause`, 130–139; the
  yield clause of Dividendi, «; l'unico strumento…» / «; i 7 strumenti…»; `lifetimeClause`, «; in tutto ti è
  costato…»).
- **Budget's «Supererai» cell only moves the focus** to the verdict (`components/cashflow/BudgetTab.tsx ›
  handleStripOpen`, 322–328), whose first words name the day: with the sentence behind a tap it would point at a
  title.
- **Budget's strip lifts the caption that qualified «Restano»** («tolte le spese in calendario») because «the
  verdict already qualifies» it (`lib/utils/budgetSummary.ts`, comment of `selectBudgetStrip`, 60–72): without
  the sentence nothing on the first screen says the calendar is counted.

## 2. Goal and acceptance criteria

On a phone Budget keeps its sentence only when the contract of ESP-16 keeps it, and says the calendar in one
line when it does not; Dividendi and the two verdicts of the centres keep ONE sentence with a figure and put the
rest behind «Il perché». At 1440 only punctuation changes, each change listed in § 4.

1. Budget with a ceiling: the builder sets no cut, always names the rest, marks the calendar's amount `binding`
   and carries its line; the tab composes with the strip. A sentence of at most 160 characters with a figure the
   strip does not print stays whole; a longer one becomes the title, the strip, the line (with rows in the
   calendar) and «Il perché · …». Proof: U1, U2, X1.
2. Budget without a ceiling, with categories at risk: the cut is after «(+73 €).» (the fixture's Ristoranti); the invitation to set a
   ceiling is behind «Il perché · il tetto complessivo». Proof: U1.
3. «Supererai» opens «Il perché» when the sentence is behind it, and moves the focus to the verdict otherwise.
   Proof: X1.
4. Dividendi: the first sentence ends at the payers; the yield and the next payment are sentences of their own
   behind «Il perché», named by what they hold; the verdict below zero cuts before the next payment. Proof: U3.
5. The list of the centres: the first sentence ends after the first fact; every other fact is a sentence of its
   own behind «Il perché»; a name the reader typed is never recapitalised. Proof: U4.
6. A centre's detail with a ceiling: the lifetime cost is a sentence of its own behind «Il perché · il costo di
   sempre». Proof: U5.
7. At 1440 each sentence differs from today's only by the substitutions of § 4.2–4.4. Proof: U3, U4, U5 (the
   pinned strings rewritten), phase C.
8. The four builders are `CONTRACT_CHECKED`; `PENDING_CEILING` is lowered by four. Proof: U6.
9. `mobile:census` + `mobile:budget` close green; no `verdictHeight` of the three surfaces (`cashflow-budget`,
   `cashflow-centri`, `cashflow-dividendi`, at 390, 768 and 1024) grows; a centre's detail is not a census surface
   and is proven by X2. Proof: phase A.

## 3. Decisions

**The owner's** (index § 3): 17 (reverses the «never cut» of Budget, Centri and Dividendi) · 18 (a page without a
strip: ONE sentence with a figure, cut on a full stop) · 19 (the binding line) · 24 (at 1440 Centri and Dividendi
may change punctuation only: «; » / «, e » → «. » and a capital) · 25.

**Adopted, reversible** (declared in the index § 4):
- (a) Budget with a ceiling is cut by the composer, never by the builder: its sentence is one, and whether it
  stays depends on the strip and on 160 characters.
- (b) Budget's line: «Contati anche 1200 € già in calendario, entro il 30»; when the calendar alone crosses the
  ceiling, «Lo superi il 28, con 1200 € già in calendario». No line without rows in the calendar.
- (c) Budget's `restLabel`: «lo sforamento» over the ceiling; under it «il ritmo del mese», and «il mese finora»
  in the first three days, when the sentence says no projection exists yet («una proiezione arriva dal quarto
  giorno»).
- (d) Dividendi's labels: «il rendimento sul costo e il prossimo pagamento», «il rendimento sul costo», «il prossimo
  pagamento».
- (e) The centres' labels: «il tetto» / «i tetti» (one / more ceilings behind the tap), with «e i centri fermi»
  when dormant centres follow; «i centri fermi» alone; «gli altri centri» when the most expensive centre is
  behind the tap. The detail's: «il costo di sempre».
- (f) «con le spese già in calendario» is not marked `binding` on the centres: the figure it qualifies («arriva
  a 260 € su 250 €») travels behind the tap with it, and the headline says «supererà».
- (g) The three stripless tabs do not call `composeClosedVerdict`: with no strip it answers the builder's model.
- (h) A verdict that is one short sentence stays one sentence: the dormant centre's detail, the centre without a
  ceiling, Budget by categories in band, a period of Dividendi with nothing received.
- (i) A centre's detail at risk whose first sentence passes 160 characters (five-digit amounts) keeps it whole on
  a phone: decision 24 forbids other words, the contract is checked on the fixtures only,
  and the case is a line of doc/guide/centri-di-costo.md § Per-page blind spots.
- (j) «Supererai» announces what it does: «, apre il perché» when the sentence waits behind «Il perché», «, apre
  il verdetto» when it only moves the focus; open or not, the focus lands on the verdict.
- (k) On a tablet in landscape the closed row «Centri» keeps answering nothing (the owner's choice of 2026-10-16)
  also when the cut sends the most expensive centre behind «Il perché · gli altri centri»: one tap away, and a
  line of doc/guide/centri-di-costo.md § Per-page blind spots.

**Overturned**: the tested decision of 2026-10-12 «a phone never cuts these verdicts» (the three tests of § 1),
by decision 17. The sentence of `doc/guide/centri-di-costo.md` (172) «a cut here would need a `binding` on «con
le spese già in calendario»» — by adopted (f).

## 4. Solution

### 4.1 Budget — `lib/utils/budgetNarrative.ts`, `components/cashflow/BudgetTab.tsx`

Above `ceilingVerdict`:

```ts
/** The calendar's amount inside a total: never behind a tap without its line (The Binding-Clause Rule). */
const bound = (segments: Narrative): Narrative => segments.map((segment) => ({ ...segment, binding: true }));

/**
 * The calendar in ONE line, for under a phone's strip when the sentence waits behind «Il perché»:
 * «Contati anche 1200 € già in calendario, entro il 30»; when only the calendar crosses the
 * ceiling, the day first — «Lo superi il 28, con 1200 € già in calendario» (the cell «Supererai»
 * says by how much). `null` with nothing in the calendar.
 */
export function describeBudgetBindingLine(c: CeilingSummary): Narrative | null {
  if (c.scheduled <= 0) return null;
  const ahead = c.exceeded && c.crossedOn !== null && c.crossedOn > c.calendar.dayOfMonth;
  if (ahead) return [prose('Lo superi '), ...dayRef('il', c.crossedOn!), prose(', con '), figure(euro(c.scheduled)), prose(' già in calendario')];
  return [prose('Contati anche '), figure(euro(c.scheduled)), prose(` già in calendario, entro il ${c.calendar.daysInMonth}`)];
}
```

In `ceilingVerdict`, the two places that print the calendar's amount wrap its three segments:
`...bound([prose(' e hai altri '), figure(euro(c.scheduled)), prose(' in calendario (')])` in `spentClause`
(over the ceiling) and `...bound([prose(' e hai altri '), figure(euro(c.scheduled)), prose(' già in calendario
(')])` in `used`. No word changes.

In `categoriesVerdict`, the last return: the final segment `prose('). Impostane uno nelle impostazioni per
leggere il mese nel suo insieme.')` becomes `prose(').')`, then

```ts
  const leadLength = sentence.length;
  sentence.push(prose(' Impostane uno nelle impostazioni per leggere il mese nel suo insieme.'));
  return { headline: …, tone: 'warning', sentence, leadLength, restLabel: 'il tetto complessivo' };
```

(the array literal becomes a `const sentence: Narrative`). `buildBudgetVerdict`'s first line becomes:

```ts
  if (input.ceiling) {
    // One sentence, never cut here: the tab's strip decides whether a phone keeps it
    // (`composeClosedVerdict`); behind «Il perché» it is named, and the calendar keeps its line.
    const bindingLine = describeBudgetBindingLine(input.ceiling);
    return {
      ...ceilingVerdict(input.ceiling, input.now),
      restLabel: input.ceiling.exceeded ? 'lo sforamento' : input.ceiling.projection === null ? 'il mese finora' : 'il ritmo del mese',
      ...(bindingLine ? { bindingLine } : {}),
    };
  }
```

The tab gains two imports — `composeClosedVerdict` from `@/lib/utils/closedVerdict` and `splitVerdict` from
`@/lib/utils/narrative` (it imports nothing from either today). After `const strip = selectBudgetStrip(ceiling);`
(309):

```tsx
  const closedVerdict = composeClosedVerdict(verdict, strip);
  const restCollapse = sections.collapse(BUDGET_REST_ID);
  const hasRest = splitVerdict(closedVerdict).rest.length > 0;
```

`handleStripOpen` (322–328):

```tsx
  const handleStripOpen = (section: string) => {
    if (section === VERDICT_REST_SECTION) {
      // «Supererai»: the day is in the sentence — behind «Il perché» when a phone holds it there.
      // Open already or not, the focus lands on the verdict: a second tap is never a tap on nothing.
      if (restCollapse && hasRest) restCollapse.onOpenChange(true);
      document.getElementById(BUDGET_VERDICT_ID)?.focus({ preventScroll: true });
      return;
    }
    sections.reveal(section);
  };
```

and `<PageVerdict verdict={closedVerdict} … restCollapse={restCollapse} />` (368–373); the comments at 306–308
and 366 say the new behaviour. `stripEyebrows[VERDICT_REST_SECTION]` is «il perché» when `hasRest`, «il verdetto»
otherwise (choice (j)). The comments of `BUDGET_REST_ID` and `selectBudgetStrip` (`lib/utils/budgetSummary.ts`) say
that «Supererai» opens «Il perché» when the sentence waits there.

### 4.2 Dividendi — `lib/utils/dividendiNarrative.ts`

`nextPaymentClause` (227–233) becomes a sentence:

```ts
/** « Il prossimo pagamento è ENI il 15 settembre.» — a sentence of its own, or nothing. */
function nextPaymentSentence(next: UpcomingPayment | null, now: Date): Narrative {
  if (!next) return [];
  return [prose(` Il prossimo pagamento è ${next.assetTicker || next.assetName} il `), figure(dayAndMonth(next.paymentDate, now)), prose('.')];
}
```

Below zero (`input.summary.net < 0`):

```ts
    const sentence: Narrative = [
      prose(`${capitalise(subject.inPeriod)} hai pagato `),
      figure(euro(input.summary.net)),
      prose(' netti di ratei più di quanto hai incassato'),
      prose('.'),
    ];
    const next = nextPaymentSentence(input.next, input.now);
    if (next.length === 0) return { headline, tone, sentence };
    return { headline, tone, sentence: [...sentence, ...next], leadLength: sentence.length, restLabel: 'il prossimo pagamento' };
```

The three «nothing received» returns do not change (adopted (h)). The main sentence, from the comment «The yield
is NOT on the period axis» to the return:

```ts
  // On a phone the verdict is this first sentence (owner, 2026-12-05): the yield — TTM on the
  // instruments still held that have a cost basis, another axis and another population, named as
  // such since 2026-09-14 — and the next payment are sentences of their own behind «Il perché»
  // («; i 7 strumenti» became «. I 7 strumenti», at 1440 too).
  sentence.push(prose('.'));
  const leadLength = sentence.length;

  const hasYield = input.yieldSummary?.yocGross != null;
  if (hasYield) {
    const coverage = input.yieldSummary!.coverage;
    if (coverage === 1) {
      sentence.push(prose(' L’unico strumento con costo medio rende '));
    } else {
      sentence.push(prose(` ${capitalise(pluralArticleFor(coverage))} `), figure(String(coverage)), prose(' strumenti con costo medio rendono '));
    }
    sentence.push(
      ...percentWithArticle(input.yieldSummary!.yocGross!, 1),
      prose(' lordo sul costo negli ultimi '),
      figure(String(TRAILING_MONTHS)),
      prose(' mesi.'),
    );
  }
  sentence.push(...nextPaymentSentence(input.next, input.now));

  if (sentence.length === leadLength) return { headline, tone, sentence };
  const restLabel = hasYield && input.next ? 'il rendimento sul costo e il prossimo pagamento' : hasYield ? 'il rendimento sul costo' : 'il prossimo pagamento';
  return { headline, tone, sentence, leadLength, restLabel };
```

At 1440: «…da 7 strumenti; i 7 strumenti con costo medio…» → «…da 7 strumenti. I 7 strumenti con costo medio…»
(«; l’unico» → «. L’unico»); nothing else. `components/dividends/DividendTrackingTab.tsx` changes in its comments only (it
already passes `restCollapse`, `DIVIDENDS_REST_ID`, 697): its header (11) and the verdict's comment (689) say «one
sentence with a figure, the rest behind «Il perché» below `desktop:`»; the comment of `DIVIDENDS_REST_ID`
(`lib/utils/dividendAnalytics.ts`) says the same.

### 4.3 The list of the centres — `lib/utils/costCenterNarrative.ts › buildCostCentersVerdict`

`dormantClause` (130–139) becomes a list of clauses with no leading «; »:

```ts
function dormantClauses(summary: CostCentersSummary): Narrative[] {
  const idle = summary.dormant.filter((center) => center.idleDays !== null);
  const never = summary.dormant.filter((center) => center.idleDays === null);
  const out: Narrative[] = [];
  if (idle.length === 1) out.push([prose(`${idle[0].center.name} è fermo da `), count(idle[0].idleDays!), prose(' giorni')]);
  else if (idle.length > 1) out.push([count(idle.length), prose(` centri sono fermi da oltre ${DORMANT_THRESHOLD_DAYS} giorni`)]);
  if (never.length === 1) out.push([prose(`${never[0].center.name} non ha ancora spese`)]);
  else if (never.length > 1) out.push([count(never.length), prose(' centri non hanno ancora spese')]);
  return out;
}
```

`riskClause` gains a fourth parameter for the one clause that opens a sentence without a name:

```ts
function riskClause(center: CenterSummary, now: Date, withSubject: boolean, opensSentence = false): Narrative {
  const budget = center.budget!;
  const window = windowIn(budget, now);
  const head = withSubject ? `${center.center.name} ${window}` : opensSentence ? window.charAt(0).toUpperCase() + window.slice(1) : window;
  return [prose(`${head} arriva a `), signed(euro(budget.spent), 'negative'), prose(' su '), figure(euro(budget.amount)), prose(` ${BY_CALENDAR}`)];
}
```

The body of `buildCostCentersVerdict` from `let body: Narrative;` to the return:

```ts
  // On a phone the verdict is its first fact (owner, 2026-12-05); every other fact is a sentence
  // of its own behind «Il perché» («; » and « e » became «. », at 1440 too). A name is printed
  // as typed: only the clause that opens on the window takes a capital.
  type RestKind = 'tetto' | 'tetti' | 'caro' | 'fermi';
  let lead: Narrative;
  const more: { kind: RestKind; clause: Narrative }[] = [];
  const willCross = `lo ${pluralize(atRisk.length, 'supererà', 'supereranno')} ${BY_CALENDAR}`;

  if (over.length >= 2) {
    headline = `${over.length} centri hanno superato il tetto.`;
    tone = 'negative';
    lead = topClause(summary, 'è il più caro');
    const clause: Narrative = [prose(`${joinNames(over.map((c) => c.center.name))} hanno superato il tetto`)];
    if (atRisk.length > 0) clause.push(prose(`, ${joinNames(atRisk.map((c) => c.center.name))} ${willCross}`));
    more.push({ kind: 'tetti', clause });
  } else if (over.length === 1) {
    const center = over[0];
    headline = `${center.center.name} ha superato il tetto ${windowOf(center.budget!, now)}.`;
    tone = 'negative';
    lead = center === top ? [...overClause(center, now), prose(', '), ...topClause(summary, 'ed è anche il più caro')] : overClause(center, now);
    if (center !== top) more.push({ kind: 'caro', clause: topClause(summary, 'è il più caro') });
    if (atRisk.length > 0) {
      more.push({ kind: atRisk.length === 1 ? 'tetto' : 'tetti', clause: [prose(`${joinNames(atRisk.map((c) => c.center.name))} ${willCross}`)] });
    }
  } else if (atRisk.length >= 2) {
    headline = `${atRisk.length} centri supereranno il tetto.`;
    tone = 'warning';
    lead = topClause(summary, 'è il più caro');
    more.push({ kind: 'tetti', clause: [prose(`${joinNames(atRisk.map((c) => c.center.name))} supereranno il tetto ${BY_CALENDAR}`)] });
  } else if (atRisk.length === 1) {
    const center = atRisk[0];
    headline = `${center.center.name} supererà il tetto ${windowOf(center.budget!, now)}.`;
    tone = 'warning';
    lead = topClause(summary, 'è il più caro');
    more.push({ kind: 'tetto', clause: riskClause(center, now, center !== top, true) });
  } else {
    headline = `${top.center.name} è il centro più caro.`;
    tone = 'neutral';
    lead = [...topClause(summary, 'pesa')];
    if (summary.withBudget > 0) lead.push(prose(' e nessun tetto è a rischio'));
  }
  for (const clause of dormantClauses(summary)) more.push({ kind: 'fermi', clause });

  const sentence: Narrative = [...opening, ...lead, prose('.')];
  if (more.length === 0) return { headline, tone, sentence };
  const leadLength = sentence.length;
  for (const { clause } of more) sentence.push(prose(' '), ...clause, prose('.'));
  return { headline, tone, sentence, leadLength, restLabel: centersRestLabel(more.map((part) => part.kind)) };
```

```ts
/** What «Il perché» holds on the list: the ceilings, the dormant centres, or other centres. */
function centersRestLabel(kinds: readonly ('tetto' | 'tetti' | 'caro' | 'fermi')[]): string {
  const has = new Set(kinds);
  if (has.has('caro')) return 'gli altri centri';
  const ceilings = has.has('tetti') ? 'i tetti' : has.has('tetto') ? 'il tetto' : null;
  if (ceilings && has.has('fermi')) return `${ceilings} e i centri fermi`;
  return ceilings ?? 'i centri fermi';
}
```

(the `RestKind` type moves to module level beside it). At 1440: every «; » between two facts → «. »; «(5200 €, il
50%) e ad agosto arriva a» → «(5200 €, il 50%). Ad agosto arriva a»; nothing else. The pinned sentence becomes
«3 centri attivi per 10.300 € in totale: Automobile è il più caro (5200 €, il 50%). Ad agosto arriva a 260 € su
250 € con le spese già in calendario. Bici è fermo da 120 giorni.» with `restLabel` «il tetto e i centri fermi».

### 4.4 A centre's detail — `lib/utils/costCenterNarrative.ts`

Beside `lifetimeClause` (which the dormant verdict keeps):

```ts
/** « In tutto ti è costato 5200 € da marzo 2023.» — the lifetime as a sentence of its own, or nothing. */
function lifetimeSentence(center: CenterSummary): Narrative {
  if (center.total === 0 || !center.firstDate) return [];
  return [prose(' In tutto ti è costato '), figure(euro(center.total)), prose(` da ${monthYear(center.firstDate)}.`)];
}

/** A budget verdict closed on its full stop, the lifetime behind «Il perché» on a phone. */
function withLifetime(headline: string, tone: PageVerdictModel['tone'], body: Narrative, center: CenterSummary): PageVerdictModel {
  const sentence: Narrative = [...body, prose('.')];
  const lifetime = lifetimeSentence(center);
  if (lifetime.length === 0) return { headline, tone, sentence };
  return { headline, tone, sentence: [...sentence, ...lifetime], leadLength: sentence.length, restLabel: 'il costo di sempre' };
}
```

`exceededVerdict`, `riskVerdict` and `holdingVerdict` return `withLifetime(headline, tone, body, center)`, `body`
being their `sentence` without `...lifetimeClause(center), prose('.')`. At 1440: «; in tutto ti è costato» →
«. In tutto ti è costato» in those three; the dormant centre and the centre without a ceiling are unchanged.
`components/cashflow/CostCentersTab.tsx` and `CostCenterDetail.tsx` change in their comments only (they pass
`restCollapse`: 325, 322): the header and the verdict's comment say «one sentence with a figure, the rest behind
«Il perché» below `desktop:`».

## 5. Constraints and traps

- **The Scheduled-Is-Not-Spent Rule**: here it means that on Budget a total that holds rows of the calendar is
  never on a phone's first screen without the calendar named — in the sentence when it stays, in the line when it
  does not (U1 holds: a line exactly when `scheduled > 0`); and that on the centres «con le spese già in
  calendario» never parts from the figure it qualifies.
- **The Risk-vs-Fact Rule**: here it means the headline («hai superato» / «supererai») and the strip's second
  cell («Oltre» / «Supererai») do not change.
- **Decision 24**: here it means no word, figure or order changes at 1440 in Dividendi and the centres — only the
  substitutions listed; Budget changes nothing at 1440.
- **Names are the reader's**: a centre's name, a ticker and a category are printed as typed.
- **The email**: `lib/utils/emailNarrative.ts` and the spending review do not read these builders.
- **The census**: the census fixture's Budget has a ceiling of 3000 €, already crossed on the 5th, with 300 €
  still in the calendar (`scripts/seedCensusE2E.mts › seedBudget`, the row `census-tm-scheduled`): its sentence runs
  past 160 characters, so on the census Budget is the title, the cells «Fine mese» and «Oltre», the line «Contati
  anche 300 € già in calendario, entro il {last day}» and «Il perché · lo sforamento» closed — `verdictHeight` of
  `cashflow-budget` is expected to fall. The categories' cut is proven by U1 and U2, «Supererai» by X1.
- **The census** runs only from day 5 to the second-to-last day of the month; the chain starts detached.
- **No owner data. No dependency upgrade.**

## 6. Tests per level (each with the mutation that proves it)

| # | File | Asserts | Mutation that must turn it red |
| --- | --- | --- | --- |
| U1 | budgetNarrative | «is never cut on a phone» (140) rewritten: with a ceiling, no `leadLength`, `restLabel` «il ritmo del mese» / «lo sforamento» / «il mese finora» (the first three days, `projection: null`); the three segments of the calendar's amount are `binding` in both branches and nowhere without rows in the calendar; `describeBudgetBindingLine`: «Contati anche 1297 € già in calendario, entro il 30» (the September fixture under the ceiling), «Lo superi il 28, con 1200 € già in calendario» (the August fixture crossed by the calendar), `null` with `scheduled: 0`; the line is non-null exactly when a segment is `binding`. Categories at risk: the lead ends «(+73 €).» (the fixture's Ristoranti), the rest is « Impostane uno…», `restLabel` «il tetto complessivo»; every pinned plain sentence of the file is unchanged | return a line when `scheduled` is 0 |
| U2 | budgetNarrative | the contract: with `selectBudgetStrip(ceiling)` — the sentence of 124 characters under the ceiling: the composed model is the SAME object; the 161 of «Lo superi il 28…»: `leadLength: 0`, the line set, `closedVerdictViolations` `[]`; under the ceiling with a calendar and a projection (over 160): `leadLength: 0`; without a ceiling (`[]`): the categories' cut, `[]` | drop `restLabel` from `buildBudgetVerdict` |
| U3 | dividendiNarrative | the pinned sentence (175) with «. I 7 strumenti»; lead «Nel 2026 hai incassato 3116 € netti, +18,0% su gen–ago 2025, da 7 strumenti.»; the three `restLabel`s; one instrument → «. L’unico strumento…»; `coverage` 8 → «. Gli 8 strumenti…»; no yield and no next → no cut; below zero with a next payment → the cut before « Il prossimo pagamento», `restLabel` «il prossimo pagamento»; the three «nothing received» sentences unchanged; `closedVerdictViolations(v, [])` `[]` on the recorded cases; «is never cut» (181) rewritten | join the yield with «; » again |
| U4 | costCenterNarrative | each of the five branches with a dormant centre: the lead (plain), the rest (plain), the `restLabel` — the pinned case (152) as in § 4.3; over-one-not-top → «gli altri centri»; two at risk → «i tetti»; only dormant → «i centri fermi»; a centre named «bici» (lowercase) opens its sentence as «bici è fermo da…»; no second fact → no cut; `closedVerdictViolations(v, [])` `[]`; «is never cut» (160) rewritten | capitalise every clause |
| U5 | costCenterNarrative | the detail: exceeded, at risk, holding → the lead ends on the budget's fact, the rest is « In tutto ti è costato 5200 € da marzo 2023.», `restLabel` «il costo di sempre»; a centre with `total` 0 → no cut; dormant and no-ceiling details unchanged; the contract `[]` | return `lifetimeClause` joined with «; » |
| U6 | closedVerdictRegistry | the four keys in `CONTRACT_CHECKED`; `PENDING_CEILING` four lower than this session found it | — |
| X1 | `e2e/mobile-composition.cashflow.mobile.spec.ts` | with the ceiling of 1000 € the file already plants (the cell «Oltre»): the sentence is in view whole and there is no «Il perché» (under 160 characters, figures the strip does not print). With an expense of 50.000 € planted on the month's last day and a ceiling of 40.000 € (skipped on the last day of a month, when no later date exists): the cell reads «Supererai», the verdict is the title, the two cells, `[data-verdict-binding]` «Lo superi il {last day}, con 50.000 € già in calendario» and «Il perché · lo sforamento» closed; a tap on «Supererai» opens it and the sentence «Lo superi il…» is visible | — |
| X2 | `e2e/cashflow.dividendi.mobile.spec.ts`, `e2e/cashflow.centri.mobile.spec.ts` | one test added to each, at 390. Dividendi: the test plants two coupons of «BTP Valore 2030» with the file's decoy note through the emulator's REST API — one paid on the 1st of the running month (received, inside the default «year» window on every day, January included) and one twenty days ahead (announced) — and removes them after; the first sentence «… hai incassato … netti … da 1 strumento.» in view, «Il perché · …il prossimo pagamento» (the test reads the label by `/^Il perché · .*il prossimo pagamento$/`: «il rendimento sul costo e il prossimo pagamento» when the seed's BTP has a cost basis) closed and the rest hidden; a tap shows « Il prossimo pagamento è BTP il …». Centri: the same on the file's account, and on the detail of Fenicottero (the fixture's ceiling); that part is skipped from 1 to 14 January, when its only booked row (15 January) is still ahead and the centre has no lifetime cost to put behind «Il perché» | — |

## 7. Guided verification (WORKFLOW.md § 2)

A. Invariance and measures: `npx tsc --noEmit`, `npm run lint`, Vitest under the three zones, `npx knip`,
`npm run build`; the census chain, then `npm run mobile:budget -- --tighten` on the reference machine, `mobile:budget` and `perf:budget`
green; the three surfaces' `verdictHeight` before and after in `doc/guide/prima-schermata-misure.md`. B.
`npx playwright test e2e/cashflow e2e/mobile-composition.cashflow`, headless, in the app's Terminal panel. C. A
throwaway Playwright script on the emulator at 390 and 1440: Budget under the ceiling, over it, over it by the
calendar; Dividendi with and without a yield; the centres in the five branches (throwaway centres with invented
names and ceilings) and a detail — screenshots side by side, the 1440 text compared with today's: the
differences are the substitutions of § 4 and nothing else. D. `npx impeccable detect` on the three tabs. E.
Keyboard and screen reader at 390 on the three tabs: «Il perché» with Tab, Enter and Space; «Supererai» announces
what it opens. F. The owner, in the 390 × 844 window the session opens on the emulator (WORKFLOW.md § 2; his
phone cannot reach emulators bound to 127.0.0.1): the three tabs — the labels of adopted (c), (d), (e)
and Budget's line (b) are his to change; the new full stops at 1440. G. Throwaway scripts, centres and
screenshots deleted.

## 8. Putting it into service

No rule, no index, no migration. PR `develop` → `main` at the end of this spec.

## 9. Documentation

- `doc/guide/cashflow-budget.md` § Composizione mobile — the bullets «The strip» (153), «`binding` clauses and the
  `scope`», «The memory» and «The specs» (165): the composer, the line, «Supererai» and what it announces, the
  categories' cut, X1.
- `doc/guide/cashflow-dividendi.md` § Composizione mobile — the bullets «The strip» (413), «`binding` clauses and
  the `scope`» (417) and «The memory»: the cut, the labels, the full stop at 1440.
- `doc/guide/centri-di-costo.md` § Composizione mobile — the bullets «The strip» (168), «`binding` clauses and the
  `scope`» (172) and «Two controllers, one memory per PAGE»: the list's and the detail's cut, the labels, why
  «con le spese già in calendario» is not `binding`; § Per-page blind spots: the detail at risk past 160
  characters stays whole (choice (i)); the landscape row «Centri» answers nothing also when the most expensive
  centre is behind the tap (choice (k)).
- `doc/guide/prima-schermata-misure.md` § L'altezza del verdetto — the three surfaces' rows (`cashflow-budget`,
  `cashflow-centri`, `cashflow-dividendi`) gain this session's «prima» and «dopo» in px at 390, 768 and 1024, with
  the date and the two commits; no new table; the fixture table from the JSON.
- DESIGN.md — nothing. CLAUDE.md — «Latest» replaced. README.md — nothing.
- `Draft Release Temp.md` — one entry prepended: on a phone Budget, Dividendi and Centri di Costo keep one
  sentence under the title and the rest behind «Il perché»; at 1440 Dividendi and Centri di Costo split their
  sentence on full stops.
- `doc/esperienza/README.md` § 6 — the row of 18 to `implemented`.

## 10. Declared out of scope

- Budget's annual budgets and alerts → not touched, not planned.
- A strip for Dividendi or the centres → never in this series (doc/guide/cashflow-dividendi.md, 413: received
  and announced are never one figure).
- Obiettivi and Previdenza → ESP-19. Every other builder → ESP-20.

## 11. The prompt that implements it

```
Ciao, in questa sessione vorrei implementare la spec doc/esperienza/ESP-18-verdetti-budget-dividendi-centri.md

Contesto, prima di toccare qualsiasi file (le regole del repo cambiano il modo di lavorare):
- Leggi WORKFLOW.md (regole di sessione e di collaudo; l'ultima sezione dice come si
  applicano in questo repo)
- Leggi AGENTS.md (pattern, convenzioni, gotcha)
- CLAUDE.md (l'indice: che cos'è e dove sta ogni cosa, lo stato corrente) è già nel
  contesto: usalo per trovare la guida giusta
- Leggi la spec per intero e l'indice della serie doc/esperienza/README.md (decisioni, contratti
  condivisi, regole della serie)
- Leggi doc/guide/cashflow-budget.md, doc/guide/cashflow-dividendi.md e doc/guide/centri-di-costo.md
  (per intero), doc/guide/cashflow.md § The tabs load their code on demand, doc/guide/prima-schermata.md,
  doc/guide/e2e-playwright.md e, in DESIGN.md, The Binding-Clause Rule, The Scheduled-Is-Not-Spent
  Rule e The Risk-vs-Fact Rule PRIMA di scrivere codice in quei domini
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

Due cose PRIMA di scrivere codice. Uno: di' che giorno del mese è oggi in Italia — il censimento gira
solo dal 5 al penultimo giorno: fuori da quella finestra la sessione non si può chiudere, dimmelo e
fermati. Due: chiedimi con AskUserQuestion se questa è la macchina di riferimento del budget
(doc/guide/prima-schermata.md): senza il mio sì non si lancia nessun `--tighten`. Controlla anche che
ESP-16 sia implementata e ritirata: la sua riga non è più nell'indice § 6, e
`lib/utils/closedVerdict.ts` esporta `composeClosedVerdict`. `PENDING_CEILING` scende di quattro rispetto al
valore che trovi: questa spec non dipende dall'ordine con ESP-17 e ESP-19.

Implementa la spec così com'è scritta, nell'ordine: Budget (§ 4.1; U1, U2, X1), Dividendi (§ 4.2;
U3), la lista dei centri (§ 4.3; U4), il dettaglio di un centro (§ 4.4; U5), il registro (U6), i due
test E2E aggiunti (X2), poi il censimento e `npm run mobile:budget -- --tighten`, i due budget verdi, i documenti del § 9 e la riga
18 di doc/esperienza/README.md § 6 a `implemented`. OGNI test nuovo del § 6 va visto rosso con la sua
mutazione prima di tenerlo. Il codice del § 4 è già scritto nella spec: copialo. A 1440 cambia SOLO la
punteggiatura elencata nel § 4 (decisione 24): nessuna parola, nessuna cifra, nessun ordine. Le suite
E2E e la catena build → serve → censimento si lanciano headless e staccate (WORKFLOW.md § 3), nel
pannello Terminale dell'app; `perf:serve` si ferma prima di ogni `perf:build`.

Nessun modello si chiama in questa sessione.

Fermati e chiedimi se: una frase a 1440 cambia in qualcosa che non sia una sostituzione del § 4 (mi
mostri prima e dopo); una `verdictHeight` di Budget, Dividendi o Centri cresce sul censimento; una
voce del budget peggiora su una metrica che non sia figuresAboveFold o figuresOutsideVerdict; il nome
di un centro, di una categoria o un ticker esce con una maiuscola che l'utente non ha scritto;
`closedVerdictViolations` non è vuota su un caso registrato per una ragione che la spec non nomina (un
nome lungo che porta la prima frase oltre 160 caratteri su una fixture: mi mostri la frase); un test
che non è tra quelli del § 6 cambia esito.

Collaudo: § 7 (A–E da te, con script usa-e-getta; F la faccio io quando mi dici «pronto»). Un
branch, un commit, solo dopo il mio OK con il riassunto del diff. SESSION_NOTES.md non si committa.
A commit in develop, ricordami la PR develop → main (regola dell'indice § 8).

Oltre ad automatizzare le fasi A–E del collaudo, automatizza anche la F, il giro guidato di
WORKFLOW.md § 3, sul mirror: all'inizio della sessione, prima di toccare il codice, cattura sulla
base di partenza le schermate di ciò che cambierà; a lavoro finito ricatturale identiche, con le
fixture ancora vive. Poi dammi l'esito del collaudo in un artifact che spieghi il collaudo fase per
fase e, per ogni schermata, mostri il prima e il dopo come una coppia: al clic si aprono insieme a
schermo intero, alla stessa scala, con un cursore da trascinare per confrontarle e la barra
spaziatrice per alternarle sullo stesso punto.
```

Model: **Opus 5.5**, effort **medium** — an L spec over three areas that reverses a tested decision, rewrites
sentences whose 1440 text may change by punctuation only, and closes on the first-screen budget; the builders'
code is written here and every criterion is closed by a test. Estimated size: L (4 files of code, 8 tests, one
census chain, 4 guides).
