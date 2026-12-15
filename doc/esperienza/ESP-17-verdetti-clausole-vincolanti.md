# ESP-17 — The binding lines: a taxed sale on Panoramica and Patrimonio, a target out of reach on Allocazione

> Series `doc/esperienza/` (index: [README.md](README.md)). Depends on ESP-16 (`composeClosedVerdict`,
> `bindingLine`, the registry). Written on 2026-12-05; every `file:line` is cited @ a17ae44d. Owner's point 5;
> decisions 17, 19, 25, 132.

## 1. The problem today (evidence on the code)

- **In a month with a taxed sale the phone prints the whole paragraph.** `lib/utils/salesNarrative.ts ›
  describeSales` marks the tax and the month without it `binding` (258–264, 272–280; the mixed case 310–315,
  325–333). On the Panoramica, when the tax is not the headline's story, `leadLength` is 0 and the sale closes
  the sentence: `splitVerdict` cancels the cut (pinned by `__tests__/overviewNarrative.test.ts`, «should keep the
  whole paragraph on a phone when a taxed sale is not the story», 695–711, and by
  `e2e/overview.mobile.spec.ts`, «a taxed month that is not the story: no «Il perché», the whole paragraph», 195).
  When the tax IS the story, `lib/utils/overviewNarrative.ts › buildOverviewVerdict` moves the cut after the
  whole sale clause (`const leadLength = taxIsTheStory ? sentence.length : 0`, 462): the first sentence, the sale,
  the tax and the month without it in three parts stay under the title (`e2e/overview.mobile.spec.ts`, 174).
- **The same on Patrimonio**: `lib/utils/patrimonioNarrative.ts › buildPatrimonioVerdict` (266) — «that month the
  whole paragraph stays under the title» (its comment, and `__tests__/patrimonioNarrative.test.ts`, 423–441).
- **On Allocazione an unreachable target cancels the cut**: `lib/utils/allocazioneNarrative.ts ›
  buildAllocazioneVerdict` marks `orphanSentence` (205–212) `binding` (252) and appends it after the rest, so the
  leverage and the next money come back under the title with it (`__tests__/allocazioneNarrative.test.ts`,
  824–832). Without leverage and next money the builder sets no cut and no `restLabel` (254).
- **Allocazione's first sentence can repeat its strip.** With one class off target the lead is «Le azioni pesano
  3,3 pp più del target.» (`driftClause`, 150–160) and the second cell of `lib/utils/allocazioneSummary.ts ›
  selectAllocazioneStrip` (132–154) prints the same «3,3 pp».

## 2. Goal and acceptance criteria

The tax on a sale and a target out of reach become one line under the strip; the clause they shorten waits behind
«Il perché» with the rest. The Panoramica is «title only» in every month. The three pages pass the composed model
to `PageVerdict`. At 1440 every sentence is byte-identical to today's.

1. `describeSalesBindingLine(sales, split)` answers a line exactly when `describeSales(sales, split)` holds a
   `binding` segment, and `null` otherwise; the line is at most 90 characters and two figures; `describeSales` is
   not edited. Proof: U1.
2. `buildOverviewVerdict` answers `leadLength: 0` in every month that has a monthly or a yearly variation — with
   neither, the first sentence («Il patrimonio vale …») stays under the title (decision 132) —, a `restLabel` that names the sale whenever a
   sale clause exists, and the sale's `bindingLine`; the plain text of `sentence` is the same as before for every
   case of `__tests__/overviewNarrative.test.ts`. Proof: U2.
3. `buildPatrimonioVerdict` keeps its cut and its `restLabel` and adds the sale's `bindingLine`. Proof: U3.
4. `describeOrphansBindingLine(orphans)` names one or two targets, counts three or more, and counts whenever the
   named form passes 90 characters. `buildAllocazioneVerdict` cuts after the first sentence whenever anything
   follows it, always names the rest, and carries the line. Proof: U4.
5. Below `desktop:` on the three pages: the title, the first sentence only where `composeClosedVerdict` keeps it,
   the strip, the binding line when a binding clause is behind the cut, «Il perché · …» closed wherever the
   composed model has a rest. Proof: X1, X2, phase C.
6. The three builders are `CONTRACT_CHECKED`; `PENDING_CEILING` is lowered by three. Proof: U5.
7. `mobile:census` + `mobile:budget` close green; no `verdictHeight` of the three surfaces grows; what improves
   is tightened (decision 25). Proof: phase A.

## 3. Decisions

**The owner's** (index § 3): 17 · 19 (the line, at most 90 characters and two figures, written by code) · 25 (the
session tightens what improves and widens only `figuresAboveFold` / `figuresOutsideVerdict`) · 132 (the
Panoramica with neither a monthly nor a yearly variation keeps its first sentence on a phone: its strip prints
no euro of the month and no percentage of the year, and may be empty; in every other month the title alone).

**Adopted, reversible** (declared in the index § 4):
- (a) The sale's line is «Tasse sulla vendita: circa 4000 € · senza, il mese +4200 €» — «sulle vendite» with
  more than one instrument, without «circa» when the whole tax was withheld, without the second half when the
  tax is not material (`isMaterialSalesTax`) or the month has no split. It never names the instrument: a name
  typed by the reader has no length limit.
- (b) A tax that prints as zero keeps its line («Tasse sulla vendita: circa 0 €»): `describeSales` binds it at
  zero too («still says what the variation does not carry», 256–257).
- (c) On the Panoramica the month whose headline blames the tax is «title only» like every other month: the
  headline names the tax, the line gives its figure, the strip the month's.
- (d) Patrimonio's first sentence always stays: its figures (the total, the month, the counts) are never the
  strip's (G/P, Liquidità) and it is under 160 characters at any amount; the lift of the month's chip keeps
  its reason and stays unconditional.
- (e) The orphans' line is «Target non raggiungibile: Immobili → Prima casa (70%)», «Target non raggiungibili:
  A (5%) e B (10%)», and the count form «3 target non raggiungibili: valore tutto in asset esclusi» from three
  targets or past 90 characters.
- (f) Allocazione's `restLabel` when the rest holds neither leverage nor next money: «il target non
  raggiungibile» / «i target non raggiungibili» with orphans; otherwise — a sentence the strip may send behind
  the tap — «gli scarti dal target», or «le soglie» when every class is in band.

**Overturned**: the tested rule of 2026-10-11 and 2026-10-14 «a binding clause keeps the whole paragraph under
the title» (the three tests of § 1), by decision 19.

## 4. Solution

### 4.1 The sale's line — `lib/utils/salesNarrative.ts` (contract C25)

After `saleCarriesMonthSplit` (338–340):

```ts
/**
 * The sale's tax in ONE line, for under a phone's strip (DESIGN.md → The Binding-Clause Rule,
 * since 2026-12): «Tasse sulla vendita: circa 4000 € · senza, il mese +4200 €». A line exactly
 * when `describeSales` binds a clause — a tax beside a gain, at zero too — so the clause can
 * wait behind «Il perché»; `null` on a loss and on a missing rate, which bind nothing. The
 * second half follows the sentence's own rule (`isMaterialSalesTax`, a split to take the tax
 * from). Never the instrument's name: the line is at most 90 characters whatever was typed.
 */
export function describeSalesBindingLine(sales: PeriodSalesSummary | null | undefined, split?: MonthSplit): Narrative | null {
  if (!sales || sales.estimatedTax === null) return null;
  if (!hasGainsAndLosses(sales) && sales.realizedGain <= 0) return null;

  const object = sales.instruments.length === 1 ? 'sulla vendita' : 'sulle vendite';
  const line: Narrative = [
    prose(`Tasse ${object}: ${sales.taxIsWithheld ? '' : 'circa '}`),
    figure(cachedFormatCurrencyEUR(sales.estimatedTax, true)),
  ];
  if (!split || !isMaterialSalesTax(sales.estimatedTax, split.delta)) return line;
  return [...line, prose(' · senza, il mese '), signedCompactEuro(split.delta + sales.estimatedTax)];
}
```

`describeSales`, `describeMixedSales` and the email that reads them (`lib/utils/emailNarrative.ts`) are not
touched.

### 4.2 Panoramica — `lib/utils/overviewNarrative.ts › buildOverviewVerdict`, `app/dashboard/page.tsx`

In the builder, from the comment «Where a phone cuts…» (459) to the return (503):

- Right after the first `sentence.push(prose('.'));` (the end of «Il patrimonio vale …»):
  `const firstSentenceLength = sentence.length;`.
- `const leadLength = taxIsTheStory ? sentence.length : 0;` becomes, with its comment rewritten,
  `const leadLength = input.monthlyVariation || input.yearlyVariation ? 0 : firstSentenceLength;` (decision 132):
  without either variation the strip prints no euro of the month and no percentage of the year
  (`selectOverviewStrip` may be `[]`), so the first sentence — the total, which no cell prints — stays under the
  title and the composer keeps it. The order of the clauses does not change:
  `if (taxIsTheStory) sentence.push(...saleClause);` stays where it is.
- The tail becomes:

```ts
  // On a phone the verdict is its title in every month that has a variation (The Binding-Clause
  // Rule): the first sentence restates the strip's euro and percentage, and a taxed sale's clause
  // waits behind «Il perché» while its line stands under the strip (`describeSalesBindingLine`).
  // With no variation at all the first sentence stays: nothing else prints the total.
  const restLabel = overviewRestLabel({
    savings: hasSavingsClause,
    market: driverClause !== null || hasMonthSplit,
    sale: saleClause.length > 0,
  });
  const bindingLine = describeSalesBindingLine(input.sales, split);
  return { headline, tone, sentence, leadLength, restLabel, ...(bindingLine ? { bindingLine } : {}) };
```

`overviewRestLabel` is unchanged (its comment's «(a sale clause past the cut)» becomes «(a sale clause)»).

On the page, after `const strip = selectOverviewStrip(overview);` (447):

```tsx
  const closedVerdict = composeClosedVerdict(verdict, strip);
```

`hasRest` (453) reads `splitVerdict(closedVerdict)` and its comment becomes «No «Il perché» only when the sentence
has nothing behind the title.»; `<OverviewVerdict verdict={closedVerdict} …>` (530–534;
`components/dashboard/overview/OverviewVerdict.tsx` forwards it to `PageVerdict`; only its comment changes, below).
The comments that described the cancelled cut are rewritten in the same commit: `OverviewVerdict.tsx`'s
`OVERVIEW_VERDICT_ID` comment («Where a strip cell lands the focus when there is no «Il perché» to open: at 1440,
where the page passes no `restCollapse`»), the `handleStripOpen` comment in `app/dashboard/page.tsx`, the
`binding` comment in `lib/utils/salesNarrative.ts` («…so each of their segments is `binding`: past the cut they
wait behind «Il perché» while `describeSalesBindingLine` stands under the strip»), and the falsification notes
heading the rewritten tests in `e2e/overview.mobile.spec.ts`, `__tests__/overviewNarrative.test.ts` and
`__tests__/allocazioneNarrative.test.ts`.
`verdictNamesMarket(verdictInput)` (460) and the Assistente's `buildOverviewVerdict(overview)`
(`lib/utils/assistantNarrative.ts`, 337) keep what they read.

### 4.3 Patrimonio — `lib/utils/patrimonioNarrative.ts › buildPatrimonioVerdict`, `app/dashboard/assets/page.tsx`

The builder's last two lines become:

```ts
  const restLabel = patrimonioRestLabel({ year: yearly !== null, market: hasDriver || hasSplit, sale: Boolean(input.sales) });
  const bindingLine = describeSalesBindingLine(input.sales, split);
  return { headline, tone, sentence, leadLength, restLabel, ...(bindingLine ? { bindingLine } : {}) };
```

and its comment's last sentence becomes «The sale's tax and counterfactual are `binding` (`describeSales`): they
wait behind «Il perché» and their line stands under the strip (`describeSalesBindingLine`).» On the page, the
`PageVerdict` at 770–771 is drawn in the else branch of the `overviewUnavailable` ternary (760), where `verdict` is
narrowed to non-null through the aliased condition at 486 — a separate constant would not be narrowed: compose
inline, `<PageVerdict verdict={composeClosedVerdict(verdict, strip)} …>`;
`heroLifted` and `patrimonioVerdictNamesMarket(verdict)` do not change (adopted (d)).

### 4.4 Allocazione — `lib/utils/allocazioneNarrative.ts`, `app/dashboard/allocation/page.tsx`

Under `orphanSentence`:

```ts
/**
 * The unreachable targets in ONE line, for under a phone's strip (The Binding-Clause Rule):
 * «Target non raggiungibile: Immobili → Prima casa (70%)», two joined by «e»; from three, or
 * when the names pass the line's length, the count — «3 target non raggiungibili: valore tutto
 * in asset esclusi». `null` with none.
 */
export function describeOrphansBindingLine(orphans: OrphanedTarget[]): Narrative | null {
  if (orphans.length === 0) return null;
  const one = orphans.length === 1;
  const counted: Narrative = [
    figure(String(orphans.length)),
    prose(one ? ' target non raggiungibile: valore tutto in asset esclusi' : ' target non raggiungibili: valore tutto in asset esclusi'),
  ];
  if (orphans.length > 2) return counted;

  const names = orphans.map((orphan) => [prose(`${orphan.label} (`), figure(`${Math.round(orphan.targetPercentage)}%`), prose(')')]);
  const named: Narrative = [prose(one ? 'Target non raggiungibile: ' : 'Target non raggiungibili: '), ...joinList(names)];
  return narrativeToText(named).length <= BINDING_LINE_MAX_CHARS ? named : counted;
}
```

(`BINDING_LINE_MAX_CHARS` from `@/lib/utils/closedVerdict`, `narrativeToText` from `@/lib/utils/narrative`.)

In `buildAllocazioneVerdict`, from `const restLabel = …` (248) to the return (254):

```ts
  // What «Il perché» holds: the leverage and the next money first; then the targets out of
  // reach; with nothing after the first sentence, the sentence itself — the strip may send it
  // behind the tap (`composeClosedVerdict`).
  const restLabel =
    leverage.length > 0 && next.length > 0
      ? 'la leva e i prossimi soldi'
      : leverage.length > 0
        ? 'la leva'
        : next.length > 0
          ? 'dove vanno i prossimi soldi'
          : input.orphans.length === 1
            ? 'il target non raggiungibile'
            : input.orphans.length > 1
              ? 'i target non raggiungibili'
              : inBand
                ? 'le soglie'
                : 'gli scarti dal target';

  // An unreachable target changes the meaning of every figure above (`binding`): its sentence
  // waits behind «Il perché» and its line stands under the strip (The Binding-Clause Rule).
  const orphans = orphanSentence(input.orphans).map((segment) => ({ ...segment, binding: true }));
  const bindingLine = describeOrphansBindingLine(input.orphans);
  const sentence: Narrative = [...lead, ...rest, ...orphans];
  const hasMore = rest.length > 0 || orphans.length > 0;
  return {
    headline,
    tone,
    sentence,
    restLabel,
    ...(hasMore ? { leadLength: lead.length } : {}),
    ...(bindingLine ? { bindingLine } : {}),
  };
```

Above the `lead` (before 239, after the `headline` at 234): `const inBand = input.isBalanced ||
input.offTarget.length === 0;`, and the `lead` at 239–243 reads `inBand` instead of repeating the condition. On the
page, after the `verdict` memo (477–491, which follows the `strip` at 470):
`const closedVerdict = composeClosedVerdict(verdict, strip);` and the composed page's `<PageVerdict
verdict={closedVerdict} …>` (627); the empty-state `PageVerdict` (589) keeps `verdict`.

## 5. Constraints and traps

- **The Binding-Clause Rule**: here it means that a line exists for EVERY bound clause — U1 holds «a line exactly
  when a segment is `binding`» on the sales, U4 on the orphans; a bound clause without its line would bring the
  whole paragraph back.
- **The Scheduled-Is-Not-Spent Rule**: untouched — the calendar's captions under the Panoramica's figures stay.
- **The Lifted-Figure Rule**: here it means the Panoramica's strip already carries the month's euro in the month
  the headline blames the tax, so nothing a phone printed is lost; no lift changes.
- **1440 is byte-identical**: no builder changes a word or the order of `sentence`; U2, U3 and U4 compare the
  plain text with today's.
- **The email shares `salesNarrative.ts`**: `describeSales` is not edited; the new function is imported by the
  two page builders only.
- **React Compiler**: the three pages compose in render, with no `useMemo`, as every caller of `composeClosedVerdict` does.
- **The census** runs only from day 5 to the second-to-last day of the month; the chain starts detached,
  `perf:serve` stopped before `perf:build` (WORKFLOW.md § 3).
- **No owner data**: the sale of the tests and of phase C is the fixtures' («Fenicottero ETF»,
  `e2e/overviewFixture.ts › sale`). **No dependency upgrade.**

## 6. Tests per level (each with the mutation that proves it)

| # | File | Asserts | Mutation that must turn it red |
| --- | --- | --- | --- |
| U1 | salesNarrative | `describeSalesBindingLine`: the September sale with a split and a material tax → «Tasse sulla vendita: circa 4160 € · senza, il mese +…» with the same figure `describeSales` prints after «il mese avrebbe fatto»; no split → the first half only; an immaterial tax → the first half only; two instruments → «sulle vendite»; `taxIsWithheld` → no «circa»; a tax of 0 beside a gain → «circa 0 €»; a loss, a missing rate, `null` → `null`; a mixed sale with a net loss and a tax → a line. For every fixture of the file, with and without a split: the line is non-null exactly when `describeSales(...).some((s) => s.binding)`; every line is ≤ 90 characters and ≤ 2 figures (`isFigureSegment`) | return `null` when `realizedGain <= 0` without looking at `hasGainsAndLosses` |
| U2 | overviewNarrative | the taxed story: `leadLength` 0, `splitVerdict` gives an empty lead, a rest holding «pagato circa», `restLabel` ending «e la vendita del mese», `bindingLine` «Tasse sulla vendita: circa … · senza, il mese …»; the taxed month that is not the story: the same, the rest non-empty; the case at 738–750 (nothing but the sale): `leadLength` 0 and `restLabel` «il patrimonio e la vendita del mese»; a month without a sale: no `bindingLine`; an input with neither `monthlyVariation` nor `yearlyVariation`: `leadLength` is the first sentence's length, `splitVerdict` gives «Il patrimonio vale … .» as the lead, and `composeClosedVerdict(v, [])` is the same object; for the file's recorded cases with a monthly variation, and a strip of one cell built inline from the case (`{ label: 'Questo mese', value: input.monthlyVariation.value, format: 'signed-currency', decimals: 2, opens: VERDICT_REST_SECTION }` — with `leadLength: 0` the contract does not depend on the cells' values): `closedVerdictViolations(composeClosedVerdict(v, strip), strip)` is `[]`; the plain text of `sentence` in the taxed story is unchanged (the existing assertion on its order stays) | put `leadLength: taxIsTheStory ? … : 0` back |
| U3 | patrimonioNarrative | the taxed September (423–441, rewritten): the lead is the first sentence, the rest holds the sale, `bindingLine` is the sale's line, `restLabel` unchanged; no sale → no `bindingLine`; the contract `[]` on the recorded cases with a strip of two cells (G/P, Liquidità), the composed model being the SAME object | drop `bindingLine` from the return |
| U4 | allocazioneNarrative | `describeOrphansBindingLine`: one → «Target non raggiungibile: Immobili → Prima casa (70%)»; two → «…: A (5%) e B (10%)»; three → «3 target non raggiungibili: valore tutto in asset esclusi»; one with a label of 80 characters → «1 target non raggiungibile: …»; none → `null`. The builder: the orphan case (824–832, rewritten) — the lead is the drift sentence, the rest holds the next money AND the orphan sentence, `bindingLine` set; orphans with no leverage and no next money → a cut, `restLabel` «il target non raggiungibile»; nothing after the first sentence (817–822, rewritten) → no `leadLength`, `restLabel` «gli scarti dal target»; in band → «le soglie»; the contract `[]` on the recorded cases with the strip of `selectAllocazioneStrip`; one class off target: the composed model has `leadLength: 0` (the lead's «3,3 pp» is the strip's) | compare `orphans.length > 3`; drop the `hasMore` cut |
| U5 | closedVerdictRegistry | the three keys in `CONTRACT_CHECKED` with their test files, out of `CONTRACT_PENDING`; `PENDING_CEILING` three lower than this session found it | — |
| X1 | `e2e/overview.mobile.spec.ts` | the test at 174 rewritten: the headline names the tax; `[data-verdict-binding]` reads «Tasse sulla vendita: circa 20.000 € · senza, il mese +10.000 €»; «pagato circa 20.000 € di tasse» is hidden; «Il perché» is closed and, tapped, shows it. The test at 195 rewritten: «Il perché» exists, the line reads «Tasse sulla vendita: circa 10.000 € · senza, il mese +40.000 €», «Il patrimonio vale» is hidden, a tap on «Questo mese» opens the rest | — |
| X2 | `e2e/allocation.mobile.spec.ts` | with the base account: the strip; when the verdict holds more than its first sentence, «Il perché · …» present and closed; no `[data-verdict-binding]` (the base account has no orphan) | — |

## 7. Guided verification (WORKFLOW.md § 2)

A. Invariance and measures: `npx tsc --noEmit`, `npm run lint`, Vitest under the three zones, `npx knip`,
`npm run build`; the build → serve → census chain (`npm run mobile:census -- --email=census@example.com`), then
`npm run mobile:budget -- --tighten` on the reference machine, `mobile:budget` and `perf:budget` green; the three surfaces' `verdictHeight`
before and after in `doc/guide/prima-schermata-misure.md`. B. `npx playwright test e2e/overview e2e/allocation
e2e/mobile-composition.patrimonio e2e/patrimonio`, headless, in the app's Terminal panel. C. A throwaway
Playwright script on the emulator, at 390 and at 1440: the Panoramica with the two taxed months of X1; Patrimonio
in a month with a taxed sale (a throwaway account with one sell in the ledger); Allocazione with a target on a
class whose only asset is excluded — screenshots before and after side by side, the 1440 paragraphs compared as
text (identical). D. `npx impeccable detect` on the three pages' verdict cells. E. Keyboard and screen reader at
390: the line is read after the strip and before «Il perché»; nothing in it takes the focus. F. The owner, in the
390 × 844 window the session opens on the emulator's fixtures (WORKFLOW.md § 2; his phone cannot reach emulators
bound to 127.0.0.1): the Panoramica in a taxed month, Patrimonio in the same month, Allocazione
with a target out of reach — the line's words (adopted (a), (e)) are his to change. G. Throwaway scripts,
accounts and screenshots deleted.

## 8. Putting it into service

No rule, no index, no migration. PR `develop` → `main` at the end of this spec.

## 9. Documentation

- `doc/guide/panoramica.md` § Composizione mobile — the line «`binding` clauses and the `scope`» (318): title
  only in every month with a variation, the first sentence kept with none (decision 132), the sale's line, `composeClosedVerdict` on the page.
- `doc/guide/patrimonio.md` § Composizione mobile (414) — the sale behind «Il perché», its line.
- `doc/guide/allocazione.md` § Composizione mobile (228) — the orphans' line, the `restLabel` of every case, the
  first sentence that goes when it repeats the strip.
- `doc/guide/prima-schermata-misure.md` — the three surfaces' heights before and after; the fixture table
  rewritten from the JSON.
- DESIGN.md — nothing (the rule is ESP-16's). CLAUDE.md — «Latest» replaced. README.md — nothing.
- `Draft Release Temp.md` — one entry prepended: on a phone the tax on a sale (Panoramica, Patrimonio) and a
  target out of reach (Allocazione) are one line under the figures, the full sentence behind «Il perché».
- `doc/esperienza/README.md` § 6 — the row of 17 to `implemented`; § 7 — C25 as built.

## 10. Declared out of scope

- Storico's binding clause (`lib/utils/storicoNarrative.ts`, 160) → ESP-20.
- The sale in the periodic email → never (its sentence is whole).
- The instrument's name in the line → not planned (adopted (a)).
- Budget's scheduled amount as a binding line → ESP-18.

## 11. The prompt that implements it

```
Ciao, in questa sessione vorrei implementare la spec doc/esperienza/ESP-17-verdetti-clausole-vincolanti.md

Contesto, prima di toccare qualsiasi file (le regole del repo cambiano il modo di lavorare):
- Leggi WORKFLOW.md (regole di sessione e di collaudo; l'ultima sezione dice come si
  applicano in questo repo)
- Leggi AGENTS.md (pattern, convenzioni, gotcha)
- CLAUDE.md (l'indice: che cos'è e dove sta ogni cosa, lo stato corrente) è già nel
  contesto: usalo per trovare la guida giusta
- Leggi la spec per intero e l'indice della serie doc/esperienza/README.md (decisioni, contratti
  condivisi, regole della serie)
- Leggi doc/guide/panoramica.md, doc/guide/patrimonio.md e doc/guide/allocazione.md (di ciascuna il
  § Composizione mobile), doc/guide/prima-schermata.md e doc/guide/prima-schermata-misure.md,
  doc/guide/e2e-playwright.md e, in DESIGN.md, The Binding-Clause Rule e The Lifted-Figure Rule PRIMA
  di scrivere codice in quei domini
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
`lib/utils/closedVerdict.ts` esporta `composeClosedVerdict` e `BINDING_LINE_MAX_CHARS`.

Implementa la spec così com'è scritta, nell'ordine: la riga della vendita (§ 4.1; U1), la Panoramica
(§ 4.2; U2, X1), Patrimonio (§ 4.3; U3), Allocazione (§ 4.4; U4, X2), il registro (U5), poi il
censimento e `npm run mobile:budget -- --tighten`, i due budget verdi, i documenti del § 9 e la riga 17 di
doc/esperienza/README.md § 6 a `implemented`. OGNI test nuovo del § 6 va visto rosso con la sua
mutazione prima di tenerlo. Il codice del § 4.1 e del § 4.4 è già scritto nella spec: copialo.
`describeSales` e `describeMixedSales` non si toccano. Le suite E2E e la catena
build → serve → censimento si lanciano headless e staccate (WORKFLOW.md § 3), nel pannello Terminale
dell'app; `perf:serve` si ferma prima di ogni `perf:build`.

Nessun modello si chiama in questa sessione.

Fermati e chiedimi se: il testo a 1440 di uno dei tre verdetti cambia anche di un carattere; una
`verdictHeight` di Panoramica, Patrimonio o Allocazione cresce sul censimento (mi mostri superficie,
viewport e i due numeri); una voce del budget peggiora su una metrica che non sia figuresAboveFold o
figuresOutsideVerdict; una riga vincolante supera 90 caratteri o due cifre su una fixture; un test
dell'email (`emailNarrative`, `emailHtml`) cambia esito; `closedVerdictViolations` non è vuota su un
caso registrato di uno dei tre costruttori per una ragione che la spec non nomina.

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

Model: **Opus 5.5**, effort **medium** — three areas and a module the email shares, the reversal of three tested
rules, and a closing on the first-screen budget; the two pure functions are written here and every criterion is
closed by a test. Estimated size: M (7 files of code, 7 tests, one census chain, 4 guides).
