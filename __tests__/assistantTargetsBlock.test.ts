/**
 * The targets block the Assistente reads (`formatPortfolioForPrompt`, lib/server/assistant/prompts.ts)
 * with what the user pinned on the targets (2026-11-23): «strumento voluto» on a class or a
 * sub-category, the «·» rows of the specific assets with their weight and state, the legend line only
 * when one of the two is there. Invented names.
 *
 * Mutation seen red (2026-12-02): the «·» rows not printed.
 */
import { describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));

import { formatPortfolioForPrompt } from '@/lib/server/assistant/prompts';
import { emptyAssistantPortfolioContext, type AssistantTargetRow } from '@/lib/utils/assistantPortfolioContext';

const LEGEND = "(«strumento voluto» e le righe «·» sono scelte dell'utente: il ticker o l'ISIN che ha segnato in Impostazioni e gli asset specifici di una sottocategoria, con il loro peso.)";

const row = (overrides: Partial<AssistantTargetRow> = {}): AssistantTargetRow => ({
  assetClass: 'equity', label: 'Azioni', currentPct: 60, currentValue: 60000, targetPct: 70, gapPp: -10, subRows: [], ...overrides,
});

function block(targets: AssistantTargetRow[], extra: { targetsAreExposure?: true } = {}): string[] {
  const empty = emptyAssistantPortfolioContext();
  const lines = formatPortfolioForPrompt({ ...empty, allocation: { ...empty.allocation, baseTotal: 100000, targets, ...extra } });
  const start = lines.findIndex((line) => line.startsWith('--- ALLOCAZIONE TARGET'));
  return lines.slice(start, lines.indexOf('', start));
}

describe('the targets block with the user’s instruments', () => {
  // 2026-12-03. Red with the line always printed, and never.
  it('says that current and target are exposure only when they are', () => {
    expect(block([row()], { targetsAreExposure: true })[1]).toContain('Attuale e target sono ESPOSIZIONE');
    expect(block([row()]).some((line) => line.includes('ESPOSIZIONE'))).toBe(false);
  });

  it('prints the wanted instrument, the specific assets in their three states and the legend', () => {
    const lines = block([
      row({
        subRows: [
          {
            subCategory: 'Tematici', currentPctOfClass: 40, targetPctOfClass: 30, gapPp: 10,
            specific: [
              { name: 'Alfa', targetPctOfSub: 50, instrument: 'ALFA.MI', held: true },
              { name: 'Beta', targetPctOfSub: 30, instrument: 'BETA', held: false },
              { name: 'Gamma', targetPctOfSub: 20, held: false },
            ],
          },
          { subCategory: 'Mondo', currentPctOfClass: 60, targetPctOfClass: 70, gapPp: -10, instrument: 'IE00TEST0017' },
        ],
      }),
      row({ assetClass: 'bonds', label: 'Obbligazioni', instrument: 'OBBL.MI' }),
    ]);

    expect(lines[1]).toBe(LEGEND);
    const at = (text: string) => lines.findIndex((line) => line.startsWith(text));
    expect(lines[at('Azioni:')]).not.toContain('strumento voluto');
    expect(lines.slice(at('  › Tematici') + 1, at('  › Mondo'))).toEqual([
      '    · Alfa [ALFA.MI]: 50,0% della sottocategoria — posseduto',
      '    · Beta [BETA]: 30,0% della sottocategoria — non posseduto',
      '    · Gamma: 20,0% della sottocategoria — non posseduto, senza ticker né ISIN',
    ]);
    expect(lines[at('  › Mondo')]).toMatch(/ \| strumento voluto: IE00TEST0017$/);
    expect(lines[at('Obbligazioni:')]).toMatch(/ \| strumento voluto: OBBL\.MI$/);
  });

  it('prints neither legend nor mark when nothing is pinned', () => {
    const lines = block([row({ subRows: [{ subCategory: 'Mondo', currentPctOfClass: 100, targetPctOfClass: 100, gapPp: 0 }] })]);
    expect(lines).toHaveLength(3);
    expect(lines.join('\n')).not.toMatch(/strumento voluto|·/);
  });
});
