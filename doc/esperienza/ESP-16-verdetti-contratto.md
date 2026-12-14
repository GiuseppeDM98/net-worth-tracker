# ESP-16 — The closed verdict's contract: what stays under the title, the binding line, the registry of builders

> Series `doc/esperienza/` (index: [README.md](README.md)). Depends on ESP-15 (the strip's packing, «Il perché»
> for the visit, `verdictHeight` in the budget); ESP-17…20 depend on it. Written on 2026-12-05; every `file:line`
> is cited @ a17ae44d. Owner's point 5; decisions 17, 18, 19.

## 1. The problem today (evidence on the code)

- **Nothing computes what a phone keeps under the title.** `lib/utils/narrative.ts › splitVerdict` (62–72) cuts
  where the builder's `leadLength` says and knows nothing of the strip. The rule that the first sentence goes when it would
  reprint two or more of the strip's cells (DESIGN.md, The Binding-Clause Rule, 580; The First-Screen Rule, 574)
  is applied by hand, builder by builder (`leadLength: 0` in `lib/utils/overviewNarrative.ts ›
  buildOverviewVerdict`, 405; `lib/utils/andamentoNarrative.ts › buildAndamentoVerdict`, 39), and no length is
  measured anywhere: Storico's first sentence is about 205 characters, Analisi's verdict is 390px tall at 390.
- **A binding clause cancels the cut.** `splitVerdict`: `if (rest.some((segment) => segment.binding)) return
  whole` (69). In a month with a taxed sale (`lib/utils/salesNarrative.ts`, 39), with a target no instrument
  reaches (`lib/utils/allocazioneNarrative.ts`, 252) and on Storico (`lib/utils/storicoNarrative.ts`, 160) the
  phone prints the whole paragraph: the rule protects the clause by giving up the composition.
- **The pages without a strip are never cut**, by a tested decision of 2026-10-12:
  `__tests__/budgetNarrative.test.ts` (140), `__tests__/costCenterNarrative.test.ts` (160),
  `__tests__/dividendiNarrative.test.ts` (181).
- **The model has two shapes.** `lib/utils/overviewNarrative.ts › OverviewVerdict` (120–133) repeats
  `PageVerdictModel`'s five fields as an interface of its own; `lib/utils/patrimonioNarrative.ts ›
  PatrimonioVerdict` (74) is an alias.
- **No list of builders exists.** 32 functions named `build*Verdict` are exported from `lib/utils`; a new one is
  bound by no test to any rule of the phone.
- **Four readers take the model outside the page** and read `headline`, `tone` and, all but one, `sentence`:
  `lib/server/emailHtml.ts › emailVerdict` (146–162), `components/pdf/primitives/PDFTile.tsx › PDFVerdict`
  (166–178), `components/performance/AIAnalysisDialog.tsx` (51; `headline` and `tone` only, 285–295), the Assistente (`PageVerdict` without `restCollapse`: `components/ui/page-verdict.tsx`, 88).

## 2. Goal and acceptance criteria

One pure contract says what a phone's closed verdict is, one function of the PAGE applies it to the builder's
model and the page's strip, one line written by code carries a binding clause under the strip, and one registry
names every builder as checked, exempt or pending. Hall of Fame, the sample page, is wired; every other page is
wired by ESP-17…20. At 1440 nothing changes.

1. `composeClosedVerdict(verdict, strip)` keeps the builder's first sentence only when it is at most 160
   characters long AND carries a figure the strip does not print; otherwise it answers the same model with
   `leadLength: 0`. With an empty strip, with an empty lead, and with a binding segment in the lead and no binding
   line, it answers the SAME object. It never lengthens a lead. Proof: U1.
2. `closedVerdictViolations(model, strip)` names what a composed model breaks, by code (§ 4.1); an empty list is
   the contract respected. Proof: U2.
3. `PageVerdictModel.bindingLine` exists; with it, a binding segment past the cut no longer cancels the cut and
   `splitVerdict` hands the line back; without it the cut is cancelled as today. Proof: U3.
4. Below `desktop:` `PageVerdict` draws the binding line after the strip and before the scope, outside «Il perché»,
   open or closed; never when the binding clause is in the lead, never without `restCollapse`. Proof: D1.
5. `emailVerdict` answers the same string with and without `leadLength`, `restLabel` and `bindingLine`;
   `components/pdf/primitives/PDFTile.tsx` is not in the diff. Proof: R1, `git diff --stat`.
6. Every exported `build*Verdict` under `lib/`, `components/` and `app/` is in exactly one of `CONTRACT_CHECKED`,
   `CONTRACT_EXEMPT`, `CONTRACT_PENDING`; a checked builder's test calls `closedVerdictViolations(`; the pending
   list holds 22 names and can only shrink. Proof: U4.
7. Hall of Fame passes the composed model to `PageVerdict`; on the fixtures its first screen is unchanged
   (`mobile:census` + `mobile:budget` green with `perf/mobile-budget.json` untouched) and a tap on «Il perché» or
   on a row re-renders what it re-rendered after ESP-15. Proof: U5, the existing
   `e2e/mobile-composition.hof.mobile.spec.ts`, phase A.
8. `OverviewVerdict` is `PageVerdictModel`. Proof: `npx tsc --noEmit`.
9. DESIGN.md states the new rule in The Binding-Clause Rule, The First-Screen Rule and the Page Verdict bullet;
   the sidecar's copies are identical. Proof: the node check of § 4.6.

## 3. Decisions

**The owner's** (index § 3): 17 (the first sentence stays ONLY if it carries a figure the strip does not have and
fits 160 characters; otherwise the title alone; reverses the «never cut» of Budget, Centri and Dividendi) · 18 (a
page without a strip keeps ONE sentence with a figure, cut on a full stop; the rest behind «Il perché») · 19 (a
binding clause becomes a short line under the strip written by code, at most 90 characters and two figures; the
clause itself waits behind «Il perché»; amends The Binding-Clause Rule).

**Adopted, reversible** (declared in the index § 4):
- (a) The rule of decision 17 is applied by the PAGE (`composeClosedVerdict(verdict, strip)`), never by the
  builder: a builder does not know the strip. The builder's own cut stays the cut of a page without a strip.
- (b) «A figure» is a `mono` segment holding a digit that is not a bare year («2026»). Two figures are the same
  when their texts match without sign, «~», spaces and a zero-only decimal tail («3000,00 €» is «3000 €»).
- (c) 160 and 90 are counted on the plain text, trimmed, spaces included.
- (d) A lead that holds a `binding` segment is never dropped while the model has no binding line: the composer
  never makes a page print more than its builder asked.
- (e) The binding line stays drawn when «Il perché» is open: the clause it shortens is then on the screen twice,
  once in thirteen pixels and once in its sentence, and nothing moves.
- (f) A binding line is drawn only when the binding clause is behind the cut: in view, the clause says it.
- (g) The contract is checked on a page WITH data. An empty state, a failed read and a wait keep their sentence
  whole (The First-Screen Rule: «a page with nothing recorded keeps its empty state as on the desktop»): each
  builder's test passes the contract its recorded cases only.
- (h) «Il perché» is always named: a rest without `restLabel` is a violation (`missing-rest-label`), so a builder
  that sets no cut still names its sentence when a strip may send it behind the tap.
- (i) The registry is a Vitest file that reads the sources, as `__tests__/reactCompilerCoverage.test.ts` does;
  the three lists live in the test.
- (j) Hall of Fame is the page wired here, as it was the sample page of the composition (doc/guide/hall-of-fame.md).
- (k) On a page with no strip the check holds the 160 characters and nothing else: decision 18's «one sentence»
  is written by the builders (ESP-18, ESP-19), not counted here — no code for a lead of several sentences.
- (l) The binding line keeps its `mt-1.5` under the strip, whose own bottom margin ESP-15 removed: the height it
  adds is measured by `verdictHeight` in the session that first writes a line (ESP-17).

**Overturned**: none.

## 4. Solution

### 4.1 Pure — `lib/utils/closedVerdict.ts` (new; contracts C22, and the checker of C24)

```ts
/**
 * What a phone's CLOSED verdict is (DESIGN.md → The Binding-Clause Rule, amended 2026-12): the
 * headline, and its first sentence only when that sentence carries a figure the strip does not
 * print and fits `LEAD_MAX_CHARS`. `composeClosedVerdict` applies it on the PAGE — the one place
 * that holds both the builder's model and the strip; `closedVerdictViolations` is what each
 * builder's test asserts empty. Pure and SDK-free.
 */
import { narrativeToText, splitVerdict, type Narrative, type NarrativeSegment, type PageVerdictModel } from '@/lib/utils/narrative';
import { formatStripFigure, type StripFigure } from '@/lib/utils/verdictStrip';

/** The longest first sentence a phone keeps under the title (owner, 2026-12-05). */
export const LEAD_MAX_CHARS = 160;
/** The binding line under the strip: its length and how many figures it may hold (owner, 2026-12-05). */
export const BINDING_LINE_MAX_CHARS = 90;
export const BINDING_LINE_MAX_FIGURES = 2;

/** A figure's identity: no sign, no «~», no spaces, no zero-only decimals («3000,00 €» = «3000 €»). */
export function figureKey(text: string): string {
  return text
    .replace(/^[~+−-]+/, '')
    .replace(/\s+/g, '')
    .replace(/,0+(?=\D|$)/, '');
}

/** A `mono` segment that holds a number — a bare year is a date, not a figure. */
export function isFigureSegment(segment: NarrativeSegment): boolean {
  return segment.mono === true && /\d/.test(segment.text) && !/^(19|20)\d{2}$/.test(segment.text.trim());
}

function stripKeys(strip: readonly StripFigure[]): ReadonlySet<string> {
  const keys = new Set<string>();
  for (const figure of strip) {
    const segment = formatStripFigure(figure);
    if (segment) keys.add(figureKey(segment.text));
  }
  return keys;
}

function carriesNewFigure(lead: Narrative, strip: readonly StripFigure[]): boolean {
  const printed = stripKeys(strip);
  return lead.some((segment) => isFigureSegment(segment) && !printed.has(figureKey(segment.text)));
}

function plainLength(narrative: Narrative): number {
  return narrativeToText(narrative).trim().length;
}

/**
 * The model a phone draws, from the builder's and the page's strip. Never lengthens a lead and
 * never undoes a builder's cut: it only turns a lead into «title only». The SAME object comes
 * back when nothing changes, so a page that composes in render re-renders nothing.
 */
export function composeClosedVerdict(verdict: PageVerdictModel, strip: readonly StripFigure[]): PageVerdictModel {
  if (strip.length === 0) return verdict;

  const lead = verdict.leadLength === undefined ? verdict.sentence : verdict.sentence.slice(0, verdict.leadLength);
  if (lead.length === 0) return verdict;
  // A binding clause in view is never sent behind the tap without its line.
  if (lead.some((segment) => segment.binding) && !verdict.bindingLine?.length) return verdict;
  if (plainLength(lead) <= LEAD_MAX_CHARS && carriesNewFigure(lead, strip)) return verdict;

  return { ...verdict, leadLength: 0 };
}

export type ClosedVerdictViolation =
  | 'cut-cancelled'
  | 'cut-off-boundary'
  | 'lead-too-long'
  | 'lead-repeats-strip'
  | 'lead-without-figure'
  | 'title-only-without-strip'
  | 'missing-rest-label'
  | 'binding-line-too-long'
  | 'binding-line-figures'
  | 'binding-line-orphan';

/**
 * What a COMPOSED model breaks (pass `composeClosedVerdict(verdict, strip)`), for a page with
 * data; an empty state is not passed (The First-Screen Rule keeps it whole).
 */
export function closedVerdictViolations(model: PageVerdictModel, strip: readonly StripFigure[]): ClosedVerdictViolation[] {
  const found: ClosedVerdictViolation[] = [];
  const line = model.bindingLine?.length ? model.bindingLine : null;

  const behindTheCut = model.leadLength === undefined ? [] : model.sentence.slice(model.leadLength);
  if (behindTheCut.some((segment) => segment.binding) && !line) found.push('cut-cancelled');

  const split = splitVerdict(model);
  const hasLead = split.lead.length > 0;
  const hasRest = split.rest.length > 0;
  const leadText = narrativeToText(split.lead).trim();

  if (hasLead && hasRest && !/[.!?…]$/.test(leadText)) found.push('cut-off-boundary');
  if (leadText.length > LEAD_MAX_CHARS) found.push('lead-too-long');
  if (strip.length > 0 && hasLead && !carriesNewFigure(split.lead, strip)) found.push('lead-repeats-strip');
  if (strip.length === 0 && hasLead && hasRest && !split.lead.some(isFigureSegment)) found.push('lead-without-figure');
  if (strip.length === 0 && !hasLead && hasRest) found.push('title-only-without-strip');
  if (hasRest && !split.restLabel) found.push('missing-rest-label');

  if (line) {
    if (plainLength(line) > BINDING_LINE_MAX_CHARS) found.push('binding-line-too-long');
    if (line.filter(isFigureSegment).length > BINDING_LINE_MAX_FIGURES) found.push('binding-line-figures');
    if (!model.sentence.some((segment) => segment.binding)) found.push('binding-line-orphan');
  }
  return found;
}
```

What each code means for the session that meets it (ESP-17…20): `cut-cancelled` — the builder writes the binding
line; `cut-off-boundary` — the cut moves to a full stop, the punctuation changing at 1440 too (decision 24);
`lead-too-long` and `lead-without-figure` — on a page without a strip the builder cuts earlier or elsewhere;
`lead-repeats-strip` — reachable only through adopted (d), cured by the binding line; `title-only-without-strip`
— the builder keeps a sentence; `missing-rest-label` — the builder names the rest; the three `binding-line-*` —
the line's writer shortens it or drops it.

### 4.2 The model — `lib/utils/narrative.ts` (contract C23)

`NarrativeSegment.binding`'s comment ends «…so a `binding` segment past the verdict's cut cancels the cut unless
the model carries its `bindingLine` (DESIGN.md → The Binding-Clause Rule).»

`PageVerdictModel` gains the field, and `leadLength`'s and `restLabel`'s comments say who else sets them:

```ts
  /**
   * How many segments of `sentence` make its FIRST sentence — what a phone shows under the title,
   * the rest going behind «Il perché». `0` = title only; absent = no cut. A builder sets it only
   * on a sentence boundary («; il» becomes «. Il», at 1440 too). On a page with a strip the page
   * may lower it to `0` (`composeClosedVerdict`, lib/utils/closedVerdict.ts): the first sentence
   * stays only when it carries a figure the strip does not print and fits 160 characters.
   */
  leadLength?: number;
  /**
   * What the rest is about, for the button that opens it: «Il perché · l'anno e il mese in corso».
   * Set it whenever a rest can exist — also with no `leadLength`, when the page has a strip.
   */
  restLabel?: string;
  /**
   * The binding clause in one line — at most 90 characters and two figures, written by the
   * builder, never by a model: drawn under the strip below `desktop:` while the `binding`
   * segments it stands for wait behind «Il perché» (The Binding-Clause Rule). The email, the PDF
   * and the Assistente never read it: their sentence is whole.
   */
  bindingLine?: Narrative;
```

```ts
export interface SplitVerdict {
  lead: Narrative;
  rest: Narrative;
  restLabel: string | null;
  /** The model's binding line, when a `binding` segment is in `rest`; `null` otherwise. */
  bindingLine: Narrative | null;
}

export function splitVerdict(model: PageVerdictModel): SplitVerdict {
  const whole: SplitVerdict = { lead: model.sentence, rest: [], restLabel: null, bindingLine: null };
  if (model.leadLength === undefined) return whole;

  const lead = model.sentence.slice(0, model.leadLength);
  const rest = model.sentence.slice(model.leadLength);
  if (rest.length === 0) return whole;

  const line = model.bindingLine?.length ? model.bindingLine : null;
  const bindingBehind = rest.some((segment) => segment.binding);
  // A clause that changes a printed figure is never behind a tap ALONE: its line stands for it
  // under the strip, or the cut is cancelled.
  if (bindingBehind && !line) return whole;

  return { lead, rest, restLabel: model.restLabel ?? null, bindingLine: bindingBehind ? line : null };
}
```

The function's comment is rewritten to say the same. `lib/utils/overviewNarrative.ts`: the interface at 120–133
becomes `export type OverviewVerdict = PageVerdictModel;` under its first comment line, and the type import at 34
gains `PageVerdictModel`; `VerdictTone` stays in it (`ResolvedHeadline`, 234, reads it; the re-export at 41 is
unchanged).

### 4.3 The drawing — `components/ui/page-verdict.tsx`

In the split branch, between `{strip}` and the first `scope`:

```tsx
          {strip}
          {split.bindingLine && (
            // The binding clause in one line (The Binding-Clause Rule): outside «Il perché», open or
            // closed; never at 1440, where the paragraph is whole.
            <div data-verdict-binding="" className="mt-1.5 desktop:hidden">
              <NarrativeText segments={split.bindingLine} className="text-[13px] leading-[1.45] text-muted-foreground" figureClassName="font-medium" />
            </div>
          )}
          {scope && <div className="desktop:hidden">{scope}</div>}
```

The component's comment lists the sequence as «title → axis → first sentence → strip → binding line → scope →
«Il perché» → the rest». Nothing else in the file changes: the line is the scope's type (13px, 1,45, muted,
figures at 500 — `components/cashflow/AnalisiTab.tsx`, 866) and holds no control.

### 4.4 The sample page — `app/dashboard/hall-of-fame/page.tsx`

After `const strip = selectHallOfFameStrip(summary);` (206) and the `verdict` memo (234–246):

```tsx
  // What a phone draws (The Binding-Clause Rule): the first sentence stays only while it says a
  // figure the strip does not. The same object when nothing changes — no row re-renders.
  const closedVerdict = composeClosedVerdict(verdict, strip);
```

and the composed page's `<PageVerdict verdict={closedVerdict} … />` (483). The `!summary.hasRecords` branch (447)
keeps `verdict`: no strip, no cut. `buildHallOfFameVerdict` changes in one return only (§ 4.7) — its lead is «In quel mese il
patrimonio è salito di +8240 €, il +4,1% in un mese.» (`__tests__/hallOfFameNarrative.test.ts`, 116) and the three cells (`selectHallOfFameStrip`,
`lib/utils/hallOfFameSummary.ts`, 439–471) print the running year, the income record and the saving record, so
the lead stays on the fixtures; it goes on an account whose running year's growth equals the record month's and
that has no percentage (the month before held no net worth). The builder then takes its cut branch (the
«Quest'anno» cell and `hasYear` read the same `growthYears.current`): the title stands alone and the button reads
«Il perché · l'anno in corso», though the rest also holds the record's sentence — the label that names both is
ESP-20's `titleOnlyRestLabel`, which this page gains there.

**The pattern ESP-17…20 repeat on every page**: the page composes once, in render, and every reader of the
verdict BELOW `desktop:` reads the composed model — `PageVerdict`, a `hasRest` computed with `splitVerdict`, a
lead handed to `collectPrintedFigures`, a lift that exists because the first sentence prints the figure. The
readers outside the page (`AIAnalysisDialog`, the email, the PDF) keep the builder's model.

### 4.5 The registry — `__tests__/closedVerdictRegistry.test.ts` (new; contract C24)

```ts
/**
 * Every exported `build*Verdict` under app/, components/ and lib/ is named once: checked (its test asserts the
 * phone's closed contract), exempt (no composed page draws it) or pending. The scan reads the sources: a builder
 * exported with `export const`, or re-exported under another name, is not found — the convention is
 * `export function build<Page>Verdict`.
 */
// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(__dirname, '..');
const SOURCE_DIRS = ['app', 'components', 'lib'];
const BUILDER = /^export function (build\w*Verdict)\b/gm;

/** A builder whose test asserts the closed contract: key → its test file in `__tests__/`. */
const CONTRACT_CHECKED: Record<string, string> = {
  'lib/utils/hallOfFameNarrative.ts#buildHallOfFameVerdict': 'hallOfFameNarrative.test.ts',
};

/** A verdict no composed page draws: key → why the phone's contract does not bind it. */
const CONTRACT_EXEMPT: Record<string, string> = {
  'lib/utils/allocationAdviceNarrative.ts#buildConsulenteVerdict': 'the Consulente path: no strip, no «Il perché»',
  'lib/utils/assistantNarrative.ts#buildAssistantPeriodVerdict': 'the Assistente: the sentence whole at every width',
  'lib/utils/assistantNarrative.ts#buildNoContextVerdict': 'the Assistente: the sentence whole at every width',
  'lib/utils/assistantNarrative.ts#buildRegisterVerdict': 'the Assistente: the sentence whole at every width',
  'lib/utils/authNarrative.ts#buildLoginVerdict': 'the access page: one tile, not a composed page',
  'lib/utils/authNarrative.ts#buildRegisterVerdict': 'the access page: one tile, not a composed page',
  'lib/utils/emailNarrative.ts#buildPeriodEmailVerdict': 'the email: no strip, no disclosure',
  'lib/utils/landingNarrative.ts#buildLandingVerdict': 'the landing: not a composed page',
  'lib/utils/pdfNarrative.ts#buildReportVerdict': 'the PDF: no strip, no disclosure',
};

/** Not yet decided: key → the spec of this series that checks or exempts it. Emptied, then deleted, by the last spec of the verdicts. */
const CONTRACT_PENDING: Record<string, string> = {
  'lib/utils/overviewNarrative.ts#buildOverviewVerdict': 'ESP-17',
  'lib/utils/patrimonioNarrative.ts#buildPatrimonioVerdict': 'ESP-17',
  'lib/utils/allocazioneNarrative.ts#buildAllocazioneVerdict': 'ESP-17',
  'lib/utils/budgetNarrative.ts#buildBudgetVerdict': 'ESP-18',
  'lib/utils/dividendiNarrative.ts#buildDividendiVerdict': 'ESP-18',
  'lib/utils/costCenterNarrative.ts#buildCostCentersVerdict': 'ESP-18',
  'lib/utils/costCenterNarrative.ts#buildCostCenterVerdict': 'ESP-18',
  'lib/utils/goalsNarrative.ts#buildGoalsVerdict': 'ESP-19',
  'lib/utils/pensionNarrative.ts#buildPensionVerdict': 'ESP-19',
  'lib/utils/pensionNarrative.ts#buildPensionLoadErrorVerdict': 'ESP-19',
  'lib/utils/accumuloSummary.ts#buildAccumuloVerdict': 'ESP-20',
  'lib/utils/analisiNarrative.ts#buildAnalisiVerdict': 'ESP-20',
  'lib/utils/andamentoNarrative.ts#buildAndamentoVerdict': 'ESP-20',
  'lib/utils/andamentoNarrative.ts#buildClassVerdict': 'ESP-20',
  'lib/utils/cashflowNarrative.ts#buildCashflowVerdict': 'ESP-20',
  'lib/utils/coastFireView.ts#buildCoastVerdict': 'ESP-20',
  'lib/utils/expenseSplitNarrative.ts#buildSplitVerdict': 'ESP-20',
  'lib/utils/fireNarrative.ts#buildFireVerdict': 'ESP-20',
  'lib/utils/monteCarloNarrative.ts#buildMonteCarloVerdict': 'ESP-20',
  'lib/utils/performanceNarrative.ts#buildPerformanceVerdict': 'ESP-20',
  'lib/utils/storicoNarrative.ts#buildStoricoVerdict': 'ESP-20',
  'lib/utils/whatIfNarrative.ts#buildWhatIfVerdict': 'ESP-20',
};

/** How many builders may still be pending: each spec that checks or exempts builders lowers it by their number; it goes with the list. */
const PENDING_CEILING = 22;

function listSources(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = path.join(dir, name);
    if (statSync(full).isDirectory()) return listSources(full);
    return /\.tsx?$/.test(name) && !name.endsWith('.d.ts') ? [full] : [];
  });
}

function scanBuilders(): string[] {
  return SOURCE_DIRS.flatMap((dir) => listSources(path.join(ROOT, dir)))
    .flatMap((file) => {
      const relative = path.relative(ROOT, file).split(path.sep).join('/');
      return [...readFileSync(file, 'utf8').matchAll(BUILDER)].map((match) => `${relative}#${match[1]}`);
    })
    .sort();
}

describe('the closed verdict registry', () => {
  const found = scanBuilders();
  const listed = [...Object.keys(CONTRACT_CHECKED), ...Object.keys(CONTRACT_EXEMPT), ...Object.keys(CONTRACT_PENDING)];

  it('should name every exported build*Verdict exactly once', () => {
    expect([...listed].sort()).toEqual(found);
  });

  it('should find the contract asserted in the test of every checked builder', () => {
    for (const [key, testFile] of Object.entries(CONTRACT_CHECKED)) {
      const file = path.join(ROOT, '__tests__', testFile);
      expect(existsSync(file), `${testFile} for ${key}`).toBe(true);
      const source = readFileSync(file, 'utf8');
      expect(source, key).toContain('closedVerdictViolations(');
      expect(source, key).toContain(key.split('#')[1]);
    }
  });

  it('should only ever shrink the pending list', () => {
    expect(Object.keys(CONTRACT_PENDING).length).toBeLessThanOrEqual(PENDING_CEILING);
  });
});
```

`toEqual(found)` on the sorted lists is the «exactly once»: a key in two lists appears twice and fails, a builder
in none is missing, a name the sources no longer hold is extra.

### 4.6 DESIGN.md, by hand (never regenerated)

Each change in the form «(amended <date of the session> — before: …; after: …)» (DESIGN.md, 451).

- **The Binding-Clause Rule** (580) becomes: «**The Binding-Clause Rule** (Composizione mobile, 2026-10-17;
  amended <date> — before: the first sentence stayed unless it reprinted two or more of the strip's cells, and a
  binding segment past the cut cancelled the cut; after). On a phone the verdict is its headline — and its first
  sentence only when that sentence carries a figure the strip does not print and is at most 160 characters long:
  the page decides, from the builder's model and its own strip (`composeClosedVerdict`); on a page with no strip
  the builder keeps ONE sentence with a figure, cut on a full stop —; the rest waits behind «Il perché», named by
  what it holds. A clause that changes the meaning of a printed figure — the tax behind a falling month,
  Rendimenti's measured base, the scheduled amount inside a total (The Scheduled-Is-Not-Spent Rule), the pension
  lock behind a FIRE number — is never behind a tap alone: the builder marks it `binding` and writes its binding
  line (`bindingLine`: one line of at most 90 characters and two figures, by code), which stands under the strip
  while the clause waits behind «Il perché»; a binding segment past the cut with no binding line cancels the cut
  (`splitVerdict`); or the clause becomes the scope line under the strip (`scope`, which `PageVerdict` renders at
  every width the page passes it; FIRE passes it below `desktop:` only, where the paragraph is whole at 1440) or
  the caption of the figure («di cui 180 € già in calendario, entro il 30»), at every width. The headline is
  never truncated; the binding line and the scope line sit outside every disclosure.» The same text in the
  sidecar's `narrative.rules[31].body`.
- **The First-Screen Rule** (574): «— its first sentence too, unless that sentence would reprint two or more of
  the strip's cells (The Binding-Clause Rule) —» → «— its first sentence too, only when it carries a figure the
  strip does not print and fits 160 characters (The Binding-Clause Rule; amended <date> — before: unless that
  sentence would reprint two or more of the strip's cells) —»; and «the scope line counts as verdict» → «the
  scope line and the binding line count as verdict». The same in `narrative.rules[28].body`.
- **Page Verdict bullet** (514), as ESP-15 left it: «· `strip` (…) · `scope` ·» → «· `strip` (…) · binding line
  (`bindingLine`) · `scope` ·». The same in `components[0].description`.
- The check (texts patched with the Edit tool, never inside a shell string):
  `node -e "const md=require('fs').readFileSync('DESIGN.md','utf8');const j=require('./.impeccable/design.json');console.log(md.includes(j.narrative.rules[31].body), md.includes(j.narrative.rules[28].body), md.includes(j.components[0].description.slice(-200)), md.includes('composeClosedVerdict'))"`
  prints `true true true true`.

### 4.7 Hall of Fame's uncut verdict names its sentence

`buildHallOfFameVerdict`'s return without a second sentence (`lib/utils/hallOfFameNarrative.ts`, «Without a
running year nor month…») becomes `return { headline, tone: 'positive', sentence, restLabel: 'il mese del record' };`
— no `leadLength`: nothing is cut unless the page's strip sends the sentence behind the tap, and then the button
reads «Il perché · il mese del record». On today's page that composition never happens — when the strip prints
the lead's only figure the builder has already taken its cut branch (§ 4.4) — so the label is the guard of
adopted (h), not a case of § 7 C. `__tests__/hallOfFameNarrative.test.ts` (149–151): `leadLength` stays
undefined, `restLabel` is «il mese del record», `splitVerdict(verdict).restLabel` stays `null`. U5 holds it.

## 5. Constraints and traps

- **The Binding-Clause Rule**: here it means that no path of `splitVerdict` or of the composer can put a
  `binding` segment behind «Il perché» while the model has no binding line — U1 and U3 hold both doors.
- **The First-Screen Rule**: here it means that the composer only ever removes a lead; a `verdictHeight` cannot
  grow by this spec, and Hall of Fame's does not move on the fixtures.
- **React Compiler**: `composeClosedVerdict` is called in render with two values the compiler already caches
  (`verdict`, `strip`); it answers the same object when nothing changes. No `useMemo` is added, no ref is read.
- **`leadLength: 0` is a value**: every check is on `undefined`, never on falsiness (`narrative.ts`, 59–60).
- **The typographic minus**: `figureKey` strips «−» (U+2212) and the hyphen-minus; the tests write U+2212.
- **Out-of-DOM readers**: `emailVerdict`, `PDFVerdict` and `AIAnalysisDialog` are not edited; a binding line is
  never printed in an email or a PDF, whose sentence is whole (DESIGN → The Out-Of-DOM Token Rule: nothing to
  token here).
- **The census**: the binding line is inside the verdict's `section`, so its figures count as verdict; the
  selectors of `scripts/mobileCensus.mjs` are untouched. The census runs only from day 5 to the second-to-last
  day of the month.
- **The registry reads sources**: a builder exported with `export const` or re-exported under another name is
  not found; the comment at the top of the test says so, and the convention stays `export function
  build<Page>Verdict`.
- **Windows**: `perf:serve` is stopped before `perf:build`; the chain starts detached (WORKFLOW.md § 3).
- **No owner data**: every figure in a test is invented and round.
- **No dependency upgrade.**

## 6. Tests per level (each with the mutation that proves it)

| # | File | Asserts | Mutation that must turn it red |
| --- | --- | --- | --- |
| U1 | closedVerdict (new) | `composeClosedVerdict`: a lead of 70 characters with «+4,2%» and a strip printing «+9840 €» only → the SAME object; the same lead with a strip printing both figures → `leadLength: 0`, the rest of the model equal; a lead of 161 characters with a new figure → `leadLength: 0`; 160 → kept; a lead whose only mono segment is «2026» → dropped; «3000 €» against a cell printing «3000,00 €» → dropped; «−120 €» against «+120 €»'s cell → dropped; an empty strip → the same object; `leadLength: 0` in → the same object; no `leadLength` and a long sentence → `leadLength: 0`; a binding segment in the lead and no line → the same object; the same lead, whose only figure the strip prints, with a line → `leadLength: 0`; with a line and a new figure → the same object; a strip of `null` cells only → a lead with a figure is kept | make the comparison `<` instead of `<=` on 160; drop the year exclusion |
| U2 | closedVerdict | `closedVerdictViolations`, one case per code: a binding segment past the cut and no line → `cut-cancelled`; a lead ending on «;» with a rest → `cut-off-boundary`; an uncut sentence of 200 characters and no strip → `lead-too-long`; a kept lead with no new figure (the binding case) → `lead-repeats-strip`; no strip, a lead in words only and a rest → `lead-without-figure`; no strip and `leadLength: 0` → `title-only-without-strip`; a rest and no label → `missing-rest-label`; a line of 91 characters, a line of three figures, a line with no binding segment in the sentence → the three `binding-line-*`; a model that respects everything → `[]`; a short uncut sentence with no figure and no strip → `[]` | remove the `hasRest` guard of `lead-without-figure` |
| U3 | narrative | with a `bindingLine`, a binding segment past the cut keeps the cut and `splitVerdict(...).bindingLine` is the model's line; a binding segment before the cut → `bindingLine: null`; `bindingLine: []` reads as absent (the cut is cancelled); the existing «should cancel the cut when a binding clause sits past it» stays green; every whole answer carries `bindingLine: null` | return `whole` whenever a binding segment is behind |
| D1 | pageVerdict (new, `.test.tsx`) | with a `restCollapse` and a model whose rest is binding and has a line: `[data-verdict-binding]` holds the line's text, sits after the strip's `ul` and before the scope, «Il perché» is a button and the rest is `data-state="closed"`; with `restCollapse.open` the line is still there; the binding segment in the lead → no `[data-verdict-binding]`; no `restCollapse` → none, one `<p>` with the whole sentence | render the line inside the rest's span |
| R1 | emailHtml | `emailVerdict({ eyebrow, scope, verdict })` is the same string for a model and for the same model with `leadLength: 0`, `restLabel` and a `bindingLine` | interpolate `bindingLine` in the template |
| U4 | closedVerdictRegistry (new) | § 4.5 | add `export function buildFooVerdict` to a file of `lib/utils`; move Hall of Fame's key to two lists; remove `closedVerdictViolations(` from its test |
| U5 | hallOfFameNarrative | for every recorded case of the file — year and month, month only, year only, no second sentence, no percentage, the running month as the record, the worst month alone — and a strip of three cells with other amounts: `composeClosedVerdict(verdict, strip)` is the SAME object and `closedVerdictViolations` is `[]`; the input of the year-only case with no percentage and `currentYear.value` equal to the record month's, and the strip of `selectHallOfFameStrip` built on the same values: `leadLength: 0`, `restLabel` «l'anno in corso», `closedVerdictViolations` `[]`; the builder's return without a second sentence carries `restLabel` «il mese del record» (§ 4.7) | drop `restLabel` from the builder's return |

## 7. Guided verification (WORKFLOW.md § 2)

A. Invariance: `npx tsc --noEmit`, `npm run lint`, Vitest under the three zones, `npx knip`, `npm run build`;
the build → serve → `npm run mobile:census -- --email=census@example.com` chain, then `npm run mobile:budget`
green and `git diff --stat perf/mobile-budget.json` empty; `npm run perf:budget` green (`perf:serve` stopped
before `perf:build`) with `perf/budget.json` untouched; the profile build and `npm run perf:census -- --mobile
--scenario=hall-of-fame` and `--scenario=hall-of-fame-perche`: the components per tap equal to the values ESP-15
wrote in `doc/guide/velocita-census.md`. B. `npx playwright test e2e/mobile-composition.hof.mobile.spec.ts` (the `hof-mobile` project at 390;
the tablet projects do not match the file), headless, in the app's Terminal panel. C. A throwaway Playwright script on the emulator: Hall of Fame
at 390 with a throwaway account whose running year's growth equals the record month's and that has no percentage
(two snapshots in the running year, the first with a net worth of zero) — the title alone, «Il perché · l'anno in
corso», the sentences behind it; and with the base account — the first sentence
in view. D. The node check of § 4.6 prints `true true true true`. E. Keyboard and screen reader at 390: «Il
perché» with Tab, Enter and Space; the button's name is «Il perché · …». F. The owner: nothing to judge on a
screen in this spec (no page of his changes); he reads the amended rule in DESIGN.md and the registry's three
lists, and says «ok». G. Throwaway scripts, accounts and screenshots deleted.

## 8. Putting it into service

No rule, no index, no migration, no stored value. PR `develop` → `main` at the end of this spec.

## 9. Documentation

- DESIGN.md and `.impeccable/design.json` — § 4.6.
- `doc/guide/hall-of-fame.md` § Composizione mobile — the line «`binding` clauses and the `scope`» (42): the page
  composes the verdict (`composeClosedVerdict`); when the first sentence goes the button reads «Il perché · l'anno
  in corso» (the builder's cut branch), «il mese del record» only where a strip sends the uncut sentence behind
  the tap; the sample
  page of the contract.
- `doc/guide/prima-schermata.md` — where it lists what counts as verdict: the binding line.
- AGENTS.md § Shared Constants and Fixed Hooks — one entry: the closed verdict (`lib/utils/closedVerdict.ts`:
  `composeClosedVerdict` on the page, `closedVerdictViolations` in the builder's test, the registry
  `__tests__/closedVerdictRegistry.test.ts`; a new `build*Verdict` joins a list or the suite is red).
- CLAUDE.md — Key Files › Tile primitives gains `lib/utils/closedVerdict.ts`; «Latest» replaced. README.md —
  nothing.
- `doc/esperienza/README.md` § 6 — the row of 16 to `implemented`; § 7 — C22, C23, C24 as built.

## 10. Declared out of scope

- The binding lines of the taxed sale and of the orphan target; Panoramica, Patrimonio, Allocazione → ESP-17.
- The cuts of Budget, Dividendi, Centri → ESP-18. Obiettivi's «Il perché» and Previdenza with two contributors
  → ESP-19. Every other builder, Storico's binding clause, the registry without a pending list → ESP-20.
- `lib/utils/analisiNarrative.ts › collectPrintedFigures` keeps its own comparison (a Flusso caption against the
  first screen's texts, one formatter on both sides) → not planned.
- A binding line in the email or the PDF → never (their sentence is whole).
- The verdict at 1440 → never in this spec.

## 11. The prompt that implements it

```
Ciao, in questa sessione vorrei implementare la spec doc/esperienza/ESP-16-verdetti-contratto.md

Contesto, prima di toccare qualsiasi file (le regole del repo cambiano il modo di lavorare):
- Leggi WORKFLOW.md (regole di sessione e di collaudo; l'ultima sezione dice come si
  applicano in questo repo)
- Leggi AGENTS.md (pattern, convenzioni, gotcha)
- CLAUDE.md (l'indice: che cos'è e dove sta ogni cosa, lo stato corrente) è già nel
  contesto: usalo per trovare la guida giusta
- Leggi la spec per intero e l'indice della serie doc/esperienza/README.md (decisioni, contratti
  condivisi, regole della serie)
- Leggi doc/guide/hall-of-fame.md § Composizione mobile, doc/guide/prima-schermata.md,
  doc/guide/velocita-census.md, doc/guide/e2e-playwright.md e, in DESIGN.md, «Page Verdict» e
  «Small-Screen Composition» (The First-Screen, Lifted-Figure, Closed-Row e Binding-Clause Rule) PRIMA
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

Una cosa PRIMA di scrivere codice: di' che giorno del mese è oggi in Italia — il censimento gira solo
dal 5 al penultimo giorno: fuori da quella finestra la sessione non si può chiudere, dimmelo e fermati.
Controlla anche che ESP-15 sia stata implementata e ritirata: la sua riga non è più nell'indice § 6 e
`stripCellSpans` esiste in lib/utils/verdictStrip.ts — questa spec parte dal suo codice.

Implementa la spec così com'è scritta, nell'ordine: il modello (§ 4.2: `bindingLine`, `splitVerdict`,
`OverviewVerdict`; U3), il puro (§ 4.1; U1, U2), il disegno (§ 4.3; D1), il test dell'email (R1), il
registro (§ 4.5; U4), Hall of Fame (§ 4.4 e § 4.7; U5), poi DESIGN.md a mano con il suo sidecar
(§ 4.6), i documenti del § 9 e la riga 16 di doc/esperienza/README.md § 6 a `implemented`. OGNI test
nuovo del § 6 va visto rosso con la sua mutazione prima di tenerlo. Il codice del § 4.1, del § 4.2 e
del § 4.5 è già scritto nella spec: copialo, non riscriverlo. Le liste del registro si copiano come
sono: se la scansione trova un `build*Verdict` che la spec non nomina, fermati. Le catene
build → serve → censimento e la build di profilo si lanciano headless e staccate (WORKFLOW.md § 3),
nel pannello Terminale dell'app; `perf:serve` si ferma prima di ogni `perf:build`. DESIGN.md non si
rigenera: si modifica a mano nei punti del § 4.6.

Nessun modello si chiama in questa sessione.

Fermati e chiedimi se: la scansione del registro trova un costruttore che non è in nessuna delle tre
liste della spec, o ne manca uno; `perf/mobile-budget.json` cambia dopo il censimento (mi mostri la
voce: in questa spec nessuna superficie deve muoversi); uno dei due scenari di Hall of Fame conta più
componenti per tap di quanto ESP-15 ha scritto in doc/guide/velocita-census.md; un test esistente di
`splitVerdict` o di un costruttore cambia esito per una ragione che non sia il campo `bindingLine`
aggiunto alla risposta; `components/pdf/` o `lib/server/emailHtml.ts` compaiono nel diff.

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

Model: **Opus 5.5**, effort **medium** — a shared contract (the model every page's verdict returns, the function
twenty pages will call, a registry that fails the suite) and an amendment to two named rules of DESIGN.md; the
code of the pure module, of the model and of the registry is written here, and every criterion is closed by a
test. Estimated size: M (6 files of code, 7 tests, one census chain and one profile build, 7 documents).
