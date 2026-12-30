/**
 * Every exported `build*Verdict` under app/, components/ and lib/ is named once: checked (its test asserts the
 * phone's closed contract) or exempt (no composed page draws it). A new builder enters one of the two lists. The scan
 * reads the sources: a builder exported with `export const`, or re-exported under another name, is not found — the
 * convention is `export function build<Page>Verdict`. The pages are scanned too: whoever draws a strip composes the
 * verdict with it. Seen red on 2026-12-24: `composeClosedVerdict(` taken out of a page; `verdict={verdict}` on the
 * element that draws the strip; a new builder in no list. A page whose first screen is composed by a pure module names it
 * in `COMPOSED_BY` (2026-12-29; seen red with the call taken out of the module).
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
  'lib/utils/overviewNarrative.ts#buildOverviewVerdict': 'overviewNarrative.test.ts',
  'lib/utils/patrimonioNarrative.ts#buildPatrimonioVerdict': 'patrimonioNarrative.test.ts',
  'lib/utils/allocazioneNarrative.ts#buildAllocazioneVerdict': 'allocazioneNarrative.test.ts',
  'lib/utils/budgetNarrative.ts#buildBudgetVerdict': 'budgetNarrative.test.ts',
  'lib/utils/dividendiNarrative.ts#buildDividendiVerdict': 'dividendiNarrative.test.ts',
  'lib/utils/costCenterNarrative.ts#buildCostCentersVerdict': 'costCenterNarrative.test.ts',
  'lib/utils/costCenterNarrative.ts#buildCostCenterVerdict': 'costCenterNarrative.test.ts',
  'lib/utils/goalsNarrative.ts#buildGoalsVerdict': 'goalsNarrative.test.ts',
  'lib/utils/pensionNarrative.ts#buildPensionVerdict': 'pensionNarrative.test.ts',
  'lib/utils/accumuloSummary.ts#buildAccumuloVerdict': 'accumuloSummary.test.ts',
  'lib/utils/analisiNarrative.ts#buildAnalisiVerdict': 'analisiNarrative.test.ts',
  'lib/utils/andamentoNarrative.ts#buildAndamentoVerdict': 'andamentoNarrative.test.ts',
  'lib/utils/andamentoNarrative.ts#buildClassVerdict': 'andamentoNarrative.test.ts',
  'lib/utils/cashflowNarrative.ts#buildCashflowVerdict': 'cashflowNarrative.test.ts',
  'lib/utils/coastFireView.ts#buildCoastVerdict': 'coastFireView.test.ts',
  'lib/utils/expenseSplitNarrative.ts#buildSplitVerdict': 'expenseSplitNarrative.test.ts',
  'lib/utils/fireNarrative.ts#buildFireVerdict': 'fireNarrative.test.ts',
  'lib/utils/monteCarloNarrative.ts#buildMonteCarloVerdict': 'monteCarloNarrative.test.ts',
  'lib/utils/performanceNarrative.ts#buildPerformanceVerdict': 'performanceNarrative.test.ts',
  'lib/utils/storicoNarrative.ts#buildStoricoVerdict': 'storicoNarrative.test.ts',
  'lib/utils/whatIfNarrative.ts#buildWhatIfVerdict': 'whatIfNarrative.test.ts',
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
  'lib/utils/pensionNarrative.ts#buildPensionLoadErrorVerdict': 'a failed read: its sentence whole',
};

/** A file that draws a strip on a verdict composed elsewhere: the function it calls, its module and the test that asserts the contract. */
const COMPOSED_BY: Record<string, { call: string; module: string; test: string }> = {
  'components/dashboard/overview/PanoramicaPage.tsx': { call: 'composeOverviewFirstScreen(', module: 'lib/utils/overviewFirstScreen.ts', test: 'overviewFirstScreen.test.ts' },
  'components/cashflow/AnalisiTab.tsx': { call: 'composeAnalisiFirstScreen(', module: 'lib/utils/analisiFirstScreen.ts', test: 'analisiFirstScreen.test.ts' },
};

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
  const listed = [...Object.keys(CONTRACT_CHECKED), ...Object.keys(CONTRACT_EXEMPT)];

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

  it('should compose the closed verdict wherever a strip is drawn', () => {
    const drawers = ['app', 'components']
      .flatMap((dir) => listSources(path.join(ROOT, dir)))
      .filter((file) => readFileSync(file, 'utf8').includes('<VerdictStrip figures='));
    expect(drawers.length).toBeGreaterThan(0);
    for (const file of drawers) {
      const source = readFileSync(file, 'utf8');
      const composer = COMPOSED_BY[path.relative(ROOT, file).split(path.sep).join('/')];
      expect(source, path.relative(ROOT, file)).toContain(composer?.call ?? 'composeClosedVerdict(');
      if (composer) {
        expect(readFileSync(path.join(ROOT, composer.module), 'utf8'), composer.module).toContain('composeClosedVerdict(');
        expect(readFileSync(path.join(ROOT, '__tests__', composer.test), 'utf8'), composer.test).toContain('closedVerdictViolations(');
      }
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
});
