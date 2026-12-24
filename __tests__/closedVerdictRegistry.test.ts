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
  'lib/utils/overviewNarrative.ts#buildOverviewVerdict': 'overviewNarrative.test.ts',
  'lib/utils/patrimonioNarrative.ts#buildPatrimonioVerdict': 'patrimonioNarrative.test.ts',
  'lib/utils/allocazioneNarrative.ts#buildAllocazioneVerdict': 'allocazioneNarrative.test.ts',
  'lib/utils/budgetNarrative.ts#buildBudgetVerdict': 'budgetNarrative.test.ts',
  'lib/utils/dividendiNarrative.ts#buildDividendiVerdict': 'dividendiNarrative.test.ts',
  'lib/utils/costCenterNarrative.ts#buildCostCentersVerdict': 'costCenterNarrative.test.ts',
  'lib/utils/costCenterNarrative.ts#buildCostCenterVerdict': 'costCenterNarrative.test.ts',
  'lib/utils/goalsNarrative.ts#buildGoalsVerdict': 'goalsNarrative.test.ts',
  'lib/utils/pensionNarrative.ts#buildPensionVerdict': 'pensionNarrative.test.ts',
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

/** Not yet decided: key → the spec of this series that checks or exempts it. Emptied, then deleted, by the last spec of the verdicts. */
const CONTRACT_PENDING: Record<string, string> = {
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
const PENDING_CEILING = 12;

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
