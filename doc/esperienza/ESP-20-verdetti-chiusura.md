# ESP-20 — The last twelve verdicts pass the contract; the registry stops waiting

> Series `doc/esperienza/` (index: [README.md](README.md)). Depends on ESP-16 (`composeClosedVerdict`,
> `closedVerdictViolations`, the registry) and on ESP-17, ESP-18, ESP-19 merged (the pending list at 12).
> Written on 2026-12-05; every `file:line` is cited @ a17ae44d. Owner's point 5; decisions 17, 24, 25.

> **Measure 768 and 1024 before widening anything** (2026-12-23, decision 159 of the index): on Budget, Dividendi and Centri di Costo the
> cut made most verdicts 21–44px TALLER on a tablet, where the whole sentence is two or three lines, and the owner kept it whole there
> (`restOnPhoneOnly`, `useMobileSections`). If a page of this spec grows there, criterion 7 stops the session: propose the same option.

## 1. The problem today (evidence on the code)

After ESP-19 twelve builders are still in `CONTRACT_PENDING` (`__tests__/closedVerdictRegistry.test.ts`),
and their pages still draw the builder's own cut. Read against decision 17 (the first sentence stays only
if it carries a figure the strip does not print and fits 160 characters):

- **A strip can send the sentence behind a tap nobody named.** `composeClosedVerdict` answers `leadLength: 0`
  and keeps the builder's `restLabel`; where the builder set none the button reads «Il perché» alone
  (`missing-rest-label`): `lib/utils/andamentoNarrative.ts` › `buildAndamentoVerdict` (64–70, `leadLength: 0`
  with no label; 47–51, «Guarda il Valore €.» with no figure) and › `buildClassVerdict` (120–125);
  `lib/utils/expenseSplitNarrative.ts` › `buildSplitVerdict` (280–281, nothing to split, a strip of residuals);
  `lib/utils/analisiNarrative.ts` › `buildAnalisiVerdict` (305–308, «nessuna spesa: entrate 39.400 €» is the
  «Entrate» cell); `lib/utils/performanceNarrative.ts` › `buildPerformanceVerdict` (430, no measurable return,
  two cells of reasons); every FIRE tab whose sentence is one sentence — `lib/utils/fireNarrative.ts` ›
  `cutAtFirstSentence` (143–148) returns `{}` with `restLabel === null`.
- **Where the builder named its sequel, the name is wrong once the first sentence joins it.** Coast FIRE reached,
  with the lock: the lead is 188–197 characters (`lib/utils/coastFireView.ts`, 702–715), the composer drops it,
  and «Il perché · il fondo pensione» opens the whole account. The same on the Calcolatore beyond the horizon
  (174 characters, `fireNarrative.ts` 247–262), Monte Carlo at 10.000 simulations (174–175,
  `lib/utils/monteCarloNarrative.ts` 152–157), What If (209–239, `lib/utils/whatIfNarrative.ts` 277–282),
  Divisione with three or four people (`expenseSplitNarrative.ts` 298–314), Tracciamento with a long comparison
  (`lib/utils/cashflowNarrative.ts` 489).
- **Storico's first sentence is 205 characters and cannot be dropped**: it holds the binding segment
  « l'anno, versamenti inclusi» (`lib/utils/storicoNarrative.ts` › `growthParenthesis`, 153–163) and the model has
  no binding line, so the composer keeps it (`composeClosedVerdict` never drops a lead that holds a `binding` segment) and `closedVerdictViolations` answers
  `lead-too-long` (`buildStoricoVerdict`, 195–210: the cut sits after the best month and the last doubling).
- **Readers of «the first sentence» read the builder's model**: `components/cashflow/AnalisiTab.tsx` (840,
  `collectPrintedFigures(splitVerdict(verdict).lead, strip)`), `app/dashboard/history/page.tsx` (416, the
  `'growth'` and `'cagr'` lifts «the first sentence restates»; 418, `hasRest`).
- **Two guards read the builder's model**: the `hasRest` of `components/allocation/AccumuloTab.tsx` and of
  `components/assets/AndamentoTab.tsx` (the guard of the strip's label, since 2026-12) reads `splitVerdict(verdict)`.
- **The registry only counts down**: `CONTRACT_PENDING` and `PENDING_CEILING` let a builder wait; nothing holds
  a page that draws a strip and forgets the composer.

## 2. Goal and acceptance criteria

Every verdict of a composed page passes the contract of ESP-16, every «Il perché» says what it opens whatever the
strip decided, and the registry has two lists.

1. `PageVerdictModel.titleOnlyRestLabel` (contract C26): when `composeClosedVerdict` sends the whole sentence
   behind the tap, the composed `restLabel` is that label; without it the builder's `restLabel` stays. Proof: U1.
2. For each of the twelve builders, on every recorded case of its test file and with the cells of the page's own
   strip selector, `closedVerdictViolations(composeClosedVerdict(v, strip), strip)` is `[]`. Proof: U2–U12.
3. Storico's lead ends at the growth's parenthesis, is never longer than 160 characters and keeps the binding
   segment in view; the best month and the last doubling open the rest. At 1440 the text differs from today's
   only by «: il mese migliore» → «. Il mese migliore» (or «: l'ultimo raddoppio» → «. L'ultimo raddoppio»).
   Proof: U12, X2.
4. At 1440 every other sentence of the twelve builders is byte-identical to today's. Proof: the pinned plain
   sentences of the ten test files of U2–U11 stay as they are; § 7 C.
5. Each of the eleven pages draws `composeClosedVerdict(verdict, strip)` below `desktop:`, and every reader of the
   first sentence reads the composed model (Analisi's `printedFigures`, Storico's `hasRest` and lifts, Accumulo's
   and Andamento's `hasRest`). Proof: U13 (the wiring scan), X1, X2, X3, X4.
6. The registry has two lists, `CONTRACT_CHECKED` and `CONTRACT_EXEMPT`: `CONTRACT_PENDING` and `PENDING_CEILING`
   are gone, and a source that draws `<VerdictStrip figures=` without `composeClosedVerdict(`, or passes another model to the
   element that draws it, is red. Proof: U13.
7. On the reference machine, every `verdictHeight` of the 63 entries is ≤ the «prima» of 2026-12-23
   (`doc/guide/prima-schermata-misure.md`, «L'altezza del verdetto»); `mobile:budget` and `perf:budget` are green; the before/after table of the 21 surfaces closes the
   series' verdicts in `doc/guide/prima-schermata-misure.md`. Proof: § 7 A.

## 3. Decisions

**The owner's** (index § 3): 17 (the first sentence stays only with a new figure and within 160 characters) ·
24 (at 1440 a cut the rule requires changes the punctuation only) · 25 (a session tightens the census freely
and widens only `figuresAboveFold` and `figuresOutsideVerdict`).

**Adopted, reversible** (declared in the index § 4):
- (a) C26: one optional label for the title-only outcome, read by the composer alone. ESP-18 and 19 chose labels
  that hold in both outcomes and need none; Allocazione, built with one label for both, takes it here (§ 4.12,
  added on 2026-12-23).
- (b) On the four FIRE tabs the first sentence is named «i numeri»: «Il perché · i numeri», «… · i numeri e il
  fondo pensione», «… · i numeri, orso, toro e il fondo pensione».
- (c) The other new labels: Accumulo «quanto hai investito» (+ «e il rientro nella banda»); Analisi «le spese
  del periodo», «le entrate del periodo»; Andamento «il migliore e il peggiore» / «il migliore», «dove
  guardare», «il peso di oggi» / «il peso a fine {anno}»; Tracciamento «le cifre e dove chiude il periodo»;
  Divisione «il conto e quanto resta a ciascuno», «il conto», «il periodo»; Rendimenti «rendimento, calo peggiore e
  mesi positivi», «quando si misura»; Storico «la crescita», «le tappe», «l'ultimo anno»; Hall of Fame «il record
  e l'anno in corso», «il record e il mese in corso», «il record, l'anno e il mese in corso» (§ 4.1).
- (d) Storico's cut moves to the parenthesis; the principle of decision 24 covers its full stop (the index § 4
  lists it beside Obiettivi's).
- (e) The composer acts on a measured absence too (the page has its data, one figure cannot be measured); a verdict that
  is the instruction of an empty state (nothing to rank or compare yet, though rows may exist: how to begin) is never
  composed, strip or not (Hall of Fame's `hasMovedMonth`) — Rendimenti without a measurable return, Divisione with
  nothing to split, Andamento with no price: the title alone, the sentence behind a named «Il perché». Only a
  page that passes no strip, or an empty state's instruction, keeps its sentence whole (`composeClosedVerdict` with no cell answers the SAME
  object).
- (f) The closed rows' answers of the landscape index are unchanged: Divisione's Quota and What If's «Prima e
  dopo» keep their scope (`null`), the Calcolatore's Base keeps its window.
- (g) Analisi's `trio` lift is unchanged: when the first sentence is dropped, the spending it printed is the
  text of a strip cell and no pacing was printed (§ 5).
- (h) Storico lifts `'growth'` and `'cagr'` only while the first sentence is in view.
- (i) The wiring is held by a source scan in the registry (the form of `__tests__/reactCompilerCoverage.test.ts`).

**Overturned**: «the lead is the whole first sentence, best month included» (`__tests__/storicoNarrative.test.ts`
670–678); `cutAtFirstSentence` answering `{}` (`__tests__/fireNarrative.test.ts` 673–681); «a verdict without the last year
is never cut» (`__tests__/storicoNarrative.test.ts` 688–691); the comment «The
sentence reprints the strip's two cells» (`andamentoNarrative.ts`, 68).

## 4. Solution

### 4.1 The contract — `lib/utils/narrative.ts`, `lib/utils/closedVerdict.ts` (contract C26)

`PageVerdictModel` gains, after `restLabel`:

```ts
  /**
   * The label of «Il perché» when the page's strip sends the WHOLE sentence behind it
   * (`composeClosedVerdict`); absent, `restLabel` names it. Read by the composer only.
   */
  titleOnlyRestLabel?: string;
```

`composeClosedVerdict`'s last line becomes:

```ts
  return verdict.titleOnlyRestLabel
    ? { ...verdict, leadLength: 0, restLabel: verdict.titleOnlyRestLabel }
    : { ...verdict, leadLength: 0 };
```

and the module exports the list every label of this spec is written with:

```ts
/** «a», «a e b», «a, b e c» — the label of «Il perché» from what stands behind it; `null` with nothing. */
export function restLabelOf(parts: readonly (string | null | false | undefined)[]): string | null {
  const named = parts.filter((part): part is string => typeof part === 'string' && part.length > 0);
  if (named.length === 0) return null;
  if (named.length === 1) return named[0];
  return `${named.slice(0, -1).join(', ')} e ${named[named.length - 1]}`;
}
```

`splitVerdict`, `PageVerdict`, the email and the PDF never read `titleOnlyRestLabel`.

Hall of Fame, wired since the contract was written, gains the label on its cut return
(`lib/utils/hallOfFameNarrative.ts`, 210–211): `titleOnlyRestLabel: hasYear && hasMonth ? "il record, l'anno e il
mese in corso" : hasYear ? "il record e l'anno in corso" : 'il record e il mese in corso'`. It is read on an
account whose running year's growth prints the same text as the record month's and whose record has no
percentage: the strip's «Quest'anno» cell sends the whole sentence behind the tap, and the button names both
halves instead of the running year alone. The return without a second sentence keeps `restLabel: 'il mese del
record'` and gains nothing.

### 4.2 The four FIRE tabs — `lib/utils/fireNarrative.ts`

`cutAtFirstSentence` (143–148) and two exports before it:

```ts
/** What the first sentence of a FIRE tab holds, named when the strip sends it behind «Il perché» too. */
export const FIRE_FIRST_SENTENCE_LABEL = 'i numeri';

/** «i numeri», «i numeri e il fondo pensione», «i numeri, orso, toro e il fondo pensione». */
export function fireTitleOnlyRestLabel(restLabel: string | null): string {
  if (restLabel === null) return FIRE_FIRST_SENTENCE_LABEL;
  return `${FIRE_FIRST_SENTENCE_LABEL}${restLabel.includes(' e ') ? ', ' : ' e '}${restLabel}`;
}

export function cutAtFirstSentence(
  sentence: Narrative,
  restLabel: string | null,
): Pick<PageVerdictModel, 'leadLength' | 'restLabel' | 'titleOnlyRestLabel'> {
  const titleOnlyRestLabel = fireTitleOnlyRestLabel(restLabel);
  if (restLabel === null) return { titleOnlyRestLabel };
  const leadLength = sentence.findIndex((segment) => segment.text.endsWith('.')) + 1;
  if (leadLength <= 0 || leadLength >= sentence.length) return { titleOnlyRestLabel };
  return { leadLength, restLabel, titleOnlyRestLabel };
}
```

No other line of `buildFireVerdict` (236, 244, 262, 281–286), `buildCoastVerdict` (`coastFireView.ts` 715,
730–735), `buildMonteCarloVerdict` (`monteCarloNarrative.ts` 152–157) or `buildWhatIfVerdict`
(`whatIfNarrative.ts` 232, 277–282) changes: each spreads the helper's return. Their empty states (no net worth,
no target, no run, «What If non calcolabile») do not call it and stay as they are. What the composer then does:

| Tab · branch | Lead | Below `desktop:` |
| --- | --- | --- |
| Calcolatore · reached, no projection, a year | 96–147 characters, the FIRE number is no cell | kept; the builder's label |
| Calcolatore · beyond the horizon | 174 with «(modello ponte)» | title only; «i numeri» / «i numeri e il fondo pensione» |
| Coast · reached | 188–197 | title only; «i numeri» / «i numeri e il fondo pensione» |
| Coast · not reached | 167 on the fixture | title only above 160; «i numeri e il ritmo», «i numeri, il ritmo e il fondo pensione» |
| Coast · at the target age | 98–129 | kept |
| Monte Carlo · a run | 174–175 at 10.000 simulations, 155–158 at 1.000 | title only above 160; «i numeri, orso e toro» (+ the lock) |
| What If · an event | 156–239 | title only above 160; «i numeri e il Coast FIRE» (+ the lock), «i numeri» |

### 4.3 Accumulo — `lib/utils/accumulationNarrative.ts`

After `ACCUMULO_REST_LABEL` (716):

```ts
/** What the first sentence holds, named when the strip sends it behind «Il perché» too. */
export const ACCUMULO_FIRST_SENTENCE_LABEL = 'quanto hai investito';
```

and the active return (839):

```ts
  return {
    headline,
    tone,
    sentence,
    ...cutAtFirstSentence(sentence, input.reentry ? ACCUMULO_REST_LABEL : null),
    titleOnlyRestLabel: restLabelOf([ACCUMULO_FIRST_SENTENCE_LABEL, input.reentry ? ACCUMULO_REST_LABEL : null]) ?? undefined,
  };
```

(`restLabelOf` from `@/lib/utils/closedVerdict`). The other states pass no strip (`selectAccumuloStrip` answers
`[]` outside `'active'`, `accumuloSummary.ts` 214) and do not change. The lead says two figures, the
invested amount and the plan's total, and a cell stands for ONE of them (decision 157): it is dropped when each has
a cell of its own that prints it — «Investito» (a non-empty trajectory) and the instalment.

### 4.4 Analisi — `lib/utils/analisiNarrative.ts`

```ts
const ANALISI_SPENDING_LABEL = 'le spese del periodo';
const ANALISI_INCOME_LABEL = 'le entrate del periodo';
```

- 307: `return { headline, tone, sentence: noSpending, titleOnlyRestLabel: ANALISI_INCOME_LABEL };`
- 347: `if (sentence.length === leadLength) return { headline, tone, sentence, titleOnlyRestLabel: ANALISI_SPENDING_LABEL };`
- 350: `return { headline, tone, sentence, leadLength, restLabel, titleOnlyRestLabel: ANALISI_SPENDING_LABEL };`

The not-started and the nothing-flowed returns (295, 303) have no strip (`analisiSummary.ts` 658) and do not
change.

### 4.5 Andamento — `lib/utils/andamentoNarrative.ts`

- 47–51: the return gains `titleOnlyRestLabel: 'dove guardare'`.
- 64–70: `leadLength: 0, restLabel: summary.worst ? 'il migliore e il peggiore' : 'il migliore',` and the comment
  at 68 becomes «Title only on a phone: the best is the strip's cell, the worst waits behind «Il perché»».
- 120–125: `leadLength: 0, restLabel: ongoing ? 'il peso di oggi' : \`il peso a fine ${period}\`,`.
- 103–105 (`sentence: []`) does not change: nothing stands behind the title.

### 4.6 Tracciamento — `lib/utils/cashflowNarrative.ts`

After 299: `export const TRACKING_REST_LABEL_WHOLE = 'le cifre e dove chiude il periodo';` and the return at 489
gains `titleOnlyRestLabel: TRACKING_REST_LABEL_WHOLE`. The three other returns (459, 461–467, 477–483) pass the
contract as they are.

### 4.7 Divisione — `lib/utils/expenseSplitNarrative.ts`

After `SPLIT_REST_LABEL` (151):

```ts
const SPLIT_ACCOUNT_LABEL = 'il conto';
const SPLIT_PERIOD_LABEL = 'il periodo';
```

- 281: the return gains `titleOnlyRestLabel: SPLIT_PERIOD_LABEL`.
- 313: `if (rest.length === 0) return { headline, tone, sentence, titleOnlyRestLabel: SPLIT_ACCOUNT_LABEL };`
- 314: the return gains `titleOnlyRestLabel: restLabelOf([SPLIT_ACCOUNT_LABEL, SPLIT_REST_LABEL]) ?? undefined`
  (`restLabelOf` imported from `@/lib/utils/closedVerdict`).
- 290–292 (the basis unavailable) has no strip (`expenseSplitSummary.ts` 92) and does not change.

### 4.8 Rendimenti — `lib/utils/performanceNarrative.ts`

- `cutSentence` (409–423): its return type gains `'titleOnlyRestLabel'`, and the return without a model (418–422)
  gains `titleOnlyRestLabel: 'rendimento, calo peggiore e mesi positivi'` — the lead «Rende +7,3% all'anno.» without a
  Sharpe ratio is the strip's cell and goes.
- 430: `if (input.heroReturn.value === null) return { headline, tone, sentence, titleOnlyRestLabel: 'quando si misura' };`

The branch with a model (410) is already title only and named.

### 4.9 Storico — `lib/utils/storicoNarrative.ts`

`buildStoricoVerdict` from the growth sentence on (194–211) becomes:

```ts
  const sentence: Narrative = [
    prose(`Dal primo snapshot (${formatPeriodMonth(growth.first)}) il patrimonio ${verb}`),
    growth.delta === 0 ? amount(growth.latest.value) : currencyWithSign(growth.delta),
    ...growthParenthesis(growth),
    prose('.'),
  ];
  // Where a phone cuts (2026-12; The Binding-Clause Rule): after the growth and its yearly rate, whose
  // base «versamenti inclusi» stays in view. The best month, the last doubling and the last year's
  // pace go behind «Il perché».
  const leadLength = sentence.length;

  const milestones: Narrative[] = [];
  if (moves.best) milestones.push([prose(`Il mese migliore è stato ${formatPeriodMonth(moves.best)} (`), signedCurrency(moves.best.delta), prose(')')]);
  if (lastDoubling) milestones.push([prose(`${moves.best ? "l'ultimo" : "L'ultimo"} raddoppio ${atPeriodMonth(lastDoubling)}`)]);
  const pacePart = paceSentence(pace);
  const rest: Narrative = [...(milestones.length > 0 ? [prose(' '), ...joinClauses(milestones, ', '), prose('.')] : []), ...pacePart];

  // restLabelOf: imported from '@/lib/utils/closedVerdict'.
  const titleOnlyRestLabel =
    restLabelOf([STORICO_GROWTH_LABEL, milestones.length > 0 && STORICO_MILESTONES_LABEL, pacePart.length > 0 && STORICO_REST_LABEL]) ?? undefined;
  if (rest.length === 0) return { headline, tone, sentence, titleOnlyRestLabel };
  return {
    headline,
    tone,
    sentence: [...sentence, ...rest],
    leadLength,
    restLabel: restLabelOf([milestones.length > 0 && STORICO_MILESTONES_LABEL, pacePart.length > 0 && STORICO_REST_LABEL]) ?? undefined,
    titleOnlyRestLabel,
  };
}

/** What «Il perché» opens on Storico: the last year's pace… */
export const STORICO_REST_LABEL = "l'ultimo anno";
/** …the best month and the last doubling… */
export const STORICO_MILESTONES_LABEL = 'le tappe';
/** …and, when the strip prints the growth too, the first sentence. */
export const STORICO_GROWTH_LABEL = 'la crescita';
```

The plain text is today's with one change: the colon before the first milestone is a full stop and the milestone
opens with a capital. The lead is at most the growth and its parenthesis (122 characters on the test's full
case); with a yearly rate it holds the binding segment and the composer never drops it; without a percentage the
growth amount may be the «Ultimi 12 mesi» cell, and then the title stands alone over «Il perché · la crescita…».
The one-snapshot and the no-snapshot returns (181–190) pass no strip and do not change.

### 4.10 The eleven pages

Each composes ONCE in render, with no `useMemo` (the React Compiler; the same object comes back when nothing
changes), right after its `strip`, and passes the composed model to the `PageVerdict` that draws the strip. A
`PageVerdict` without a strip (the empty-state returns) and every reader out of the DOM keep the builder's model.

| Page | The line, after | `verdict={closedVerdict}` at | Also |
| --- | --- | --- | --- |
| `components/allocation/AccumuloTab.tsx` | the `strip` (204) | 270–275 | `hasRest` (2026-12-23) reads `splitVerdict(closedVerdict)` and sits under it |
| `components/cashflow/AnalisiTab.tsx` | the `strip` (836) | 861–868 | 840 reads `splitVerdict(closedVerdict).lead` |
| `components/assets/AndamentoTab.tsx` | the `strip` (342) | 368–374 | `hasRest` (2026-12-23) reads `splitVerdict(closedVerdict)` and sits under it |
| `components/cashflow/ExpenseTrackingTab.tsx` | the `strip` (929) | 990–998 | — |
| `components/fire-simulations/CoastFireTab.tsx` | the `strip` (299) | 453–459 | 413 keeps `verdict` |
| `components/cashflow/ExpenseSplitTab.tsx` | the `strip` (163) | 205–213 | — |
| `components/fire-simulations/FireCalculatorTab.tsx` | the `strip` (705) | 967–973 | 884 keeps `verdict` |
| `components/fire-simulations/MonteCarloTab.tsx` | the `strip` (388) | 418–424 | — |
| `app/dashboard/performance/page.tsx` | the `verdict` (648–669) | 896 | `verdict` is `PageVerdictModel \| null` here (the memo returns `null` without `metrics`, 649): the line is `const closedVerdict = verdict && composeClosedVerdict(verdict, strip);`, the guard at 893 becomes `{closedVerdict && (` and 896 passes `closedVerdict`; `AIAnalysisDialog` (1125) and the inline model (818) keep theirs |
| `app/dashboard/history/page.tsx` | the `strip` (405–413) | 541–546 | `hasRest` (418) reads `closedVerdict`; 416 becomes `[...liftedBlocks(strip, STORICO_EVOLUZIONE_ID).filter(isEvoluzioneLiftedBlock), ...(splitVerdict(closedVerdict).lead.length > 0 ? (['growth', 'cagr'] as const) : [])]`, the line moved under `closedVerdict`; 522 keeps `verdict` |
| `components/fire-simulations/WhatIfAnalysisTab.tsx` | the `strip` (404) | 449–455 | 431 keeps `verdict` |

The line is `const closedVerdict = composeClosedVerdict(verdict, strip);`, in its guarded form on Rendimenti (import: `composeClosedVerdict` from
`@/lib/utils/closedVerdict`; `splitVerdict` from `@/lib/utils/narrative` in the Storico page is there already).

### 4.11 The registry — `__tests__/closedVerdictRegistry.test.ts`

- The twelve keys move from `CONTRACT_PENDING` to `CONTRACT_CHECKED`, each beside its test file:
  `accumuloSummary#buildAccumuloVerdict` → `accumuloSummary.test.ts`; `analisiNarrative#buildAnalisiVerdict` →
  `analisiNarrative.test.ts`; `andamentoNarrative#buildAndamentoVerdict` and `#buildClassVerdict` →
  `andamentoNarrative.test.ts`; `cashflowNarrative#buildCashflowVerdict` → `cashflowNarrative.test.ts`;
  `coastFireView#buildCoastVerdict` → `coastFireView.test.ts`; `expenseSplitNarrative#buildSplitVerdict` →
  `expenseSplitNarrative.test.ts`; `fireNarrative#buildFireVerdict` → `fireNarrative.test.ts`;
  `monteCarloNarrative#buildMonteCarloVerdict` → `monteCarloNarrative.test.ts`;
  `performanceNarrative#buildPerformanceVerdict` → `performanceNarrative.test.ts`;
  `storicoNarrative#buildStoricoVerdict` → `storicoNarrative.test.ts`; `whatIfNarrative#buildWhatIfVerdict` →
  `whatIfNarrative.test.ts` (every key written with its `lib/utils/` path, as the file writes them).
- `CONTRACT_PENDING`, `PENDING_CEILING` and the test «should only ever shrink the pending list» are deleted;
  `listed` is the keys of the two lists; the file's opening comment says a new builder enters one of the two.
- One test is added:

```ts
  it('should compose the closed verdict wherever a strip is drawn', () => {
    const drawers = ['app', 'components']
      .flatMap((dir) => listSources(path.join(ROOT, dir)))
      .filter((file) => readFileSync(file, 'utf8').includes('<VerdictStrip figures='));
    expect(drawers.length).toBeGreaterThan(0);
    for (const file of drawers) {
      const source = readFileSync(file, 'utf8');
      expect(source, path.relative(ROOT, file)).toContain('composeClosedVerdict(');
      // The model handed to the element that draws the strip, not only the call: `verdict={verdict}` is red.
      let checked = 0;
      for (const [element] of source.matchAll(/<(?:Page|Overview)Verdict\b[\s\S]*?\/>/g)) {
        if (!element.includes('<VerdictStrip')) continue;
        checked += 1;
        expect(element, path.relative(ROOT, file)).toMatch(/verdict=\{(?:closedVerdict\}|composeClosedVerdict\()/);
      }
      // A self-closing prop written before `strip` would cut the match short and skip the element.
      expect(checked, path.relative(ROOT, file)).toBeGreaterThan(0);
    }
  });
```

  (the second half added on 2026-12-23: with the first alone, a page that composes and then passes the builder's
  model stayed green)

### 4.12 Allocazione — `lib/utils/allocazioneNarrative.ts` (added on 2026-12-23)

When the page's strip sends the first sentence behind «Il perché» (one class off target, every class in band, a
sentence past 160 characters) the button still reads «dove vanno i prossimi soldi». `buildAllocazioneVerdict`'s
data return gains `titleOnlyRestLabel`: `restLabelOf([inBand ? 'le soglie' : 'gli scarti dal target',
leverage.length > 0 && 'la leva', next.length > 0 && 'i prossimi soldi', input.orphans.length === 1 && 'il target non
raggiungibile', input.orphans.length > 1 && 'i target non raggiungibili']) ?? undefined`; `restLabel` does not change.
The builder is in `CONTRACT_CHECKED` already and its page composes: the counts of this spec stay twelve and eleven. The blind spot of
`doc/guide/allocazione.md` that names this spec leaves with it.

## 5. Constraints and traps

- **The Binding-Clause Rule**: here it means Storico alone. Its binding segment stays inside the lead, so no
  binding line is written; a lead with it is never dropped. No other of the twelve builders marks a segment
  `binding`: on the FIRE tabs the lock is the `scope` line, on Rendimenti the measured base is.
- **The First-Screen Rule**: an empty state keeps its sentence whole — it passes no strip, or the page does not
  compose it (Hall of Fame with one snapshot, `hasMovedMonth`); the tests pass the
  contract the recorded cases only (the contract is checked on a page WITH data).
- **The Lifted-Figure Rule**: here it means two readers. Analisi's `trio` lift hides «Spese» and its delta
  because the first sentence prints them: the composer drops that sentence only when it has no printed pacing
  AND the spending's text is the text of «Entrate» or of «Risparmio» without its sign — the figure is still on
  the first screen. Storico's two chips are lifted only while the lead is in view (§ 4.10).
- **`titleOnlyRestLabel` is not drawn by anyone but the composer**: a page that reads `verdict.restLabel`
  directly reads the composed model.
- **The labels' list**: `fireTitleOnlyRestLabel` joins with a comma when the builder's label already holds
  « e » («orso e toro», «il ritmo e il fondo pensione»), with « e » otherwise.
- **`toEqual` on a whole model**: every test that compares a builder's return with a literal gains the new key;
  `grep -rn "cutAtFirstSentence\|toEqual({ headline" __tests__` finds them.
- **React Compiler**: no `useMemo` around the composer; `AccumuloTab`'s existing `useMemo` on the strip stays.
- **The census** runs only from day 5 to the second-to-last day of the month; the chain is a long run (WORKFLOW.md § 2).
- **No owner data. No dependency upgrade.**

## 6. Tests per level (each with the mutation that proves it)

«The contract» below is `closedVerdictViolations(composeClosedVerdict(v, strip), strip)` equal to `[]`, with
`strip` from the page's selector imported in the test file and fed the case's own fixture.

| # | File | Asserts | Mutation that must turn it red |
| --- | --- | --- | --- |
| U1 | closedVerdict | a dropped lead with `titleOnlyRestLabel` «a» and `restLabel` «b» → composed `restLabel` «a», `leadLength` 0; without it → «b»; a kept lead → the SAME object, `restLabel` «b»; `restLabelOf`: `[]` and `[null, false]` → `null`, one → itself, two → «a e b», three → «a, b e c» | return `{ ...verdict, leadLength: 0 }` always |
| U2 | fireNarrative | `fireTitleOnlyRestLabel`: `null` → «i numeri», «il fondo pensione» → «i numeri e il fondo pensione», «orso, toro e il fondo pensione» → «i numeri, orso, toro e il fondo pensione»; `cutAtFirstSentence` (673–681 rewritten): one sentence → `{ titleOnlyRestLabel }` only; the four data branches with `selectFireStrip`: the contract; beyond the horizon with the lock off (191–198, 174 characters): composed `leadLength` 0 and `restLabel` «i numeri»; the year branch (627–634): the SAME object | drop `titleOnlyRestLabel` from the `restLabel === null` return |
| U3 | coastFireView | reached with the lock and `selectCoastStrip`: composed `leadLength` 0, `restLabel` «i numeri e il fondo pensione»; not reached with pace and lock (690–700): «i numeri, il ritmo e il fondo pensione»; at the target age: the SAME object; the contract on the five data cases; the pinned plain sentences (251–301) unchanged | spread `fireRestLabel(…)` in place of `cutAtFirstSentence(…)` |
| U4 | monteCarloNarrative | the run with scenarios and lock (314–324) and `selectMonteCarloStrip`: composed `restLabel` «i numeri, orso, toro e il fondo pensione»; a run of 1.000 simulations: the SAME object; the contract on both | — (U2's) |
| U5 | whatIfNarrative | the job-loss case (483–495) and `selectWhatIfStrip`: composed `leadLength` 0, «i numeri e il Coast FIRE»; without Coast and bridge: «i numeri»; the cashflow-change case (156 characters): the SAME object; the contract on the three | — (U2's) |
| U6 | accumuloSummary | active with a re-entry (246–252): `titleOnlyRestLabel` «quanto hai investito e il rientro nella banda»; without: «quanto hai investito»; a plan of ONE instalment in all (`plan({ months: 1, … })`: its total equals the instalment), with `selectAccumuloStrip` fed a non-empty trajectory (the «Investito» cell drawn): composed `leadLength` 0; a plan whose total equals the invested amount, and the first plan with an empty trajectory: the SAME object; the contract on the active cases; `leadLength` of 254–263 and 343–348 unchanged | write the label only when `input.reentry` |
| U7 | analisiNarrative | no spending with `selectAnalisiStrip`: composed `leadLength` 0, «le entrate del periodo»; the main case (752–758): the SAME object; no income and no pacing (the spending is «Risparmio» without its sign): composed `leadLength` 0, «le spese del periodo»; the contract on the recorded cases; 766–769 unchanged | drop the label from the return at 307 |
| U8 | andamentoNarrative | priced with a worst: `restLabel` «il migliore e il peggiore»; one priced instrument: «il migliore»; no price with rows: composed `leadLength` 0, «dove guardare»; classes: «il peso di oggi», «il peso a fine 2025»; two months missing: `sentence` `[]`; the contract on the priced, the no-price and the measured-class cases | drop `restLabel` from the return at 64–70 |
| U9 | cashflowNarrative | calendar and a lived part (382–390) with `selectTracciamentoStrip`: the SAME object; the same case with a comparison that takes the lead over 160 characters: composed `leadLength` 0, «le cifre e dove chiude il periodo»; the contract on the three data returns; 362–380 unchanged | drop the label at 489 |
| U10 | expenseSplitNarrative | two people (370–377) with `selectSplitStrip`: the SAME object; four people with long names (a lead over 160): composed `leadLength` 0, «il conto e quanto resta a ciascuno»; nothing to split with a computed basis: composed `leadLength` 0, «il periodo»; the contract on the three; 379–391 unchanged | drop the label at 281 |
| U11 | performanceNarrative | without a model and without a Sharpe ratio, with `selectPerformanceStrip`: composed `leadLength` 0, «rendimento, calo peggiore e mesi positivi»; with a Sharpe ratio (299–311): the SAME object; no measurable return: composed `leadLength` 0, «quando si misura»; with a model (290–297): the SAME object; the contract on the four | drop the label at 430 |
| U12 | storicoNarrative | the full case (670–678 rewritten): the lead is «Dal primo snapshot (settembre 2019) il patrimonio è cresciuto di 174.900 € (+236,4%, il 19,4% l'anno, versamenti inclusi).», the rest opens « Il mese migliore è stato marzo 2024 (+9840 €), l'ultimo raddoppio ad ottobre 2022.», `restLabel` «le tappe e l'ultimo anno»; only a doubling: the rest opens « L'ultimo raddoppio»; no milestone and a pace: «l'ultimo anno»; no milestone and no pace: no `leadLength`, `titleOnlyRestLabel` «la crescita»; the binding segment is inside the lead (680–686 unchanged); the test at 688–691 rewritten: FULL without a pace has `leadLength` equal to the growth sentence's length and `restLabel` «le tappe», and only without a milestone and without a pace is `leadLength` undefined; with `selectStoricoStrip`: the SAME object on the full case and the contract on every case with two snapshots or more; the plain sentences of 111–164 rewritten with «. Il mese migliore» / «. L'ultimo raddoppio» and nothing else | push the milestones before `leadLength` again |
| U13 | closedVerdictRegistry | the twelve keys in `CONTRACT_CHECKED`; no `CONTRACT_PENDING`; the wiring scan (§ 4.11) | remove `composeClosedVerdict(` from `MonteCarloTab.tsx`; pass `verdict={verdict}` on Allocazione; add `export function buildFooVerdict` to a file of `lib/utils` |
| U15 | allocazioneNarrative | one class off target with next money, composed with `selectAllocazioneStrip`: `leadLength` 0, «gli scarti dal target e i prossimi soldi»; in band with nothing else: «le soglie»; two classes off by the same points: the SAME object | drop the label from the return |
| X4 | `e2e/mobile-composition.patrimonio.mobile.spec.ts` | one test added at 390, the overview patched with a taxed month (`sale`, `e2e/overviewFixture.ts`): `[data-verdict-binding]` reads the sale's line, «pagato circa» is hidden until «Il perché» is tapped (added on 2026-12-23: the line is proved on the Panoramica's page only) | drop `bindingLine` from `buildPatrimonioVerdict` |
| U14 | hallOfFameNarrative | the three cut cases: `titleOnlyRestLabel` «il record, l'anno e il mese in corso», «il record e l'anno in corso», «il record e il mese in corso», `restLabel` unchanged; the return without a second sentence has no `titleOnlyRestLabel`; a record without a percentage whose value prints as the running year's, composed with `selectHallOfFameStrip`'s cells: `leadLength` 0, `restLabel` «il record e l'anno in corso» | return `restLabel` as the title-only label |
| X1 | `e2e/coast.mobile.spec.ts` | one test added, on the file's account at 390: «al numero Coast FIRE di oggi» is hidden, a button whose name starts «Il perché · i numeri» is closed, a tap shows the sentence | — |
| X2 | `e2e/mobile-composition.history.mobile.spec.ts` | one test added at 390: «versamenti inclusi» in view, «Il mese migliore» hidden until the button whose name starts «Il perché · le tappe» is tapped; the test at 66–72 unchanged. No E2E file asserts the sentence at 1440 today: U12 holds its text, § 7 C its drawing | — |
| X3 | `e2e/assets.andamento.mobile.spec.ts` | one test added at 390: the button «Il perché · il migliore e il peggiore» is closed; the «Migliore» cell opens it | — |

## 7. Verification (WORKFLOW.md § 2)

A. Invariance and measures: `npx tsc --noEmit`, `npm run lint`, Vitest twice, under `TZ=Europe/Rome` and under `TZ=UTC`, `npx knip`,
`npm run build`; the census chain, then `npm run mobile:budget -- --tighten` on the reference machine, `mobile:budget` and `perf:budget`
green; in `doc/guide/prima-schermata-misure.md` the closing table of the series — the 21 surfaces at 390, 768
and 1024, `verdictHeight` before the drawing of 2026-12 (its recorded first measure) and today, every row ≤. It
REPLACES the section «L'altezza del verdetto» and its rows written by the sessions in between: one table, not
two (the file is past 500 lines since 2026-12-23: the session that splits it follows this one, index § 5). B.
`npx playwright test e2e/coast e2e/fire e2e/history e2e/mobile-composition e2e/assets e2e/accumulo e2e/analisi
e2e/cashflow e2e/performance e2e/allocation`, headless, in the app's Terminal panel; then the full run, green. C. A throwaway
Playwright script on the emulator at 390 and 1440 over the eleven pages: screenshots side by side; at 1440 the
verdict's text of each page compared with `develop`'s — identical on ten, Storico's by its full stop only. D.
`npx impeccable detect` on the eleven pages. E. Keyboard and screen reader at 390: each new or renamed «Il
perché» with Tab, Enter and Space. F. **Before and after** (obligation 5), at 390 × 844 on the emulator, every
control used by the session: Coast, Monte Carlo and What If (title only), Storico (the new cut), Andamento in both
views; every label of adopted (b) and (c) is the owner's to change, on the page. G. Throwaway scripts, users and
screenshots deleted.

## 8. Putting it into service

No rule, no index, no migration. PR `develop` → `main` at the end of this spec; it closes the verdicts of the
series (ESP-15…20).

## 9. Documentation

- In each guide's § Composizione mobile, the entry that describes the verdict's cut: the bullet «The cut» of
  `cashflow-tracciamento.md` (257), `fire.md` (291), `fire-coast.md` (104), `fire-monte-carlo.md` (72),
  `fire-what-if.md` (56) and `rendimenti.md` (275); the bullet «The verdict» of `cashflow-analisi.md` (271) and
  `storico.md` (153); the bullet «`binding` clauses and the `scope`» of `cashflow-divisione.md` (162); the
  section's paragraph in `doc/guide/accumulo.md` (256); in `patrimonio-andamento.md` the bullet «The verdict» (26)
  and one sentence in § Composizione mobile (40). For each: the composer on the page, the two labels, when the
  title stands alone.
- `doc/guide/storico.md` — the per-page blind spot «the best month and the last doubling open with a full stop
  and wait behind «Il perché» on a phone; the two chips come back when the strip sends the growth there too».
- `doc/guide/prima-schermata.md` — a page that draws a strip composes (`composeClosedVerdict`), held by the
  registry; `doc/guide/prima-schermata-misure.md` — the closing table of § 7 A in the place of the section
  «L'altezza del verdetto»; the fixture table from the JSON.
- `doc/guide/hall-of-fame.md` — § Composizione mobile: the three title-only labels of § 4.1 and when they are read; the
  blind spot «When the title stands alone…» leaves its § Per-page blind spots.
- `doc/guide/allocazione.md` — § Composizione mobile, «The cut»: the title-only labels of § 4.12; the blind spot
  ««Il perché» does not always name all it opens» leaves its § Per-page blind spots.
- AGENTS.md — the registry's rule in its final form: a new `build*Verdict` enters `CONTRACT_CHECKED` with its
  test or `CONTRACT_EXEMPT` with its reason; `titleOnlyRestLabel` beside `restLabel` in the verdict's contract.
- DESIGN.md — nothing. CLAUDE.md — «Latest» replaced; Key Files unchanged (`lib/utils/closedVerdict.ts` is
  already under Tile primitives). README.md — nothing.
- `doc/esperienza/README.md` § 6 — the row of 20 to `merged`; § 7 — C26 as built.

## 10. Declared out of scope

- A binding line for Storico → not needed while the binding segment stays in the lead; a cut that moves it is a
  new decision of the owner.
- An answer for Divisione's Quota and What If's «Prima e dopo» in the landscape index → not planned (adopted (f)).
- A sentence written shorter for Coast, Monte Carlo and What If so that it stays under the title → not planned:
  decision 17 sends it behind «Il perché».
- The verdicts of the Consulente, the Assistente, the access pages, the landing, the emails and the PDF →
  `CONTRACT_EXEMPT`, never in this series.

## 11. How it is implemented

`/implementa doc/esperienza/ESP-20-verdetti-chiusura.md`

Model: **Opus 5.5**, effort **medium** — eleven areas, an extension of a shared contract, the registry made
enforcing, one reversal of a tested cut and the closing measure of the series on the first-screen budget; the
builders' code is written here. Estimated size: L (23 files of code, 15 tests, 4 E2E files, one census chain, 18
documents).

Oltre ai passi del comando, questa spec chiede:

Leggi, § Composizione mobile, doc/guide/accumulo.md, cashflow-analisi.md, patrimonio-andamento.md,
cashflow-tracciamento.md, cashflow-divisione.md, fire.md, fire-coast.md, fire-monte-carlo.md,
fire-what-if.md, rendimenti.md, storico.md e allocazione.md; doc/guide/prima-schermata.md,
doc/guide/e2e-emulatori.md e doc/guide/e2e-playwright.md; in DESIGN.md The First-Screen Rule, The
Binding-Clause Rule e The Lifted-Figure Rule PRIMA di scrivere codice in quei domini.

Due cose PRIMA di scrivere codice. Uno: di' che giorno del mese è oggi in Italia — il censimento
gira solo dal 5 al penultimo giorno: fuori da quella finestra la sessione non si può chiudere,
dimmelo e fermati. Due: chiedimi con AskUserQuestion se questa è la macchina di riferimento del
budget (doc/guide/prima-schermata.md): senza il mio sì non si lancia nessun `--tighten`. Controlla
anche che ESP-16, ESP-17, ESP-18 e ESP-19 siano unite (i loro file non sono più in doc/esperienza/)
e che `CONTRACT_PENDING` in __tests__/closedVerdictRegistry.test.ts abbia dodici chiavi, tutte di
questa spec.

Implementa la spec così com'è scritta, nell'ordine: il contratto (§ 4.1; U1), i quattro tab di FIRE
(§ 4.2; U2–U5), Accumulo, Analisi, Andamento, Tracciamento, Divisione, Rendimenti (§ 4.3–4.8;
U6–U11), Storico (§ 4.9; U12), le undici pagine (§ 4.10), il registro (§ 4.11; U13), Allocazione (§ 4.12; U15), i quattro E2E, poi
il censimento e `npm run mobile:budget -- --tighten`, i due budget verdi, la tabella di chiusura, i
documenti del § 9 e la riga 20 di doc/esperienza/README.md § 6 a `merged`. OGNI test nuovo del § 6
va visto rosso con la sua mutazione prima di tenerlo. Il codice del § 4 è già scritto nella spec:
copialo. I dati degli E2E sono quelli dei file che tocchi, mai dal mirror. Le suite E2E e la catena
build → serve → censimento si lanciano headless, con `corsa.mjs` (WORKFLOW.md § 2); `perf:serve` si
ferma prima di ogni `perf:build`.

Nessun modello si chiama in questa sessione.

Fermati e chiedimi se: a 1440 la frase di una delle undici pagine cambia in qualcosa che non sia il
punto di Storico prima di «Il mese migliore» o «L'ultimo raddoppio»; `closedVerdictViolations` dà un
codice su un caso registrato che la spec non nomina; un test E2E esistente si aspetta sotto il titolo
una frase che ora finisce dietro «Il perché» (mi mostri il file, la riga e la frase); una
`verdictHeight` cresce sul censimento o supera il «prima» del 2026-12-23 in doc/guide/prima-schermata-misure.md; una voce del budget
peggiora su una metrica che non sia figuresAboveFold o figuresOutsideVerdict; il test di cablaggio
del registro trova un file che disegna la striscia e che la spec non elenca.
