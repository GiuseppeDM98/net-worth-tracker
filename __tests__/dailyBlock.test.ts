/**
 * The 30-day block (lib/utils/dailyBlock.ts): the span, the low and the high with their days, one line
 * per class; too few days and a failed read say so and nothing else. Seen red on 2026-11-30 with the
 * min read as the max, the threshold off by one and `null` read as zero days. Figures invented.
 */

import { describe, expect, it, vi } from 'vitest';
// allocationUtils (the class labels) pulls the client SDK: mocked, as advicePlan.test.ts does.
vi.mock('@/lib/firebase/config', () => ({ db: {} }));
vi.mock('@/lib/utils/authFetch', () => ({ authenticatedFetch: vi.fn() }));
vi.mock('@/lib/services/dashboardOverviewInvalidation', () => ({ invalidateDashboardOverviewSummary: vi.fn() }));
vi.mock('firebase/firestore', () => ({ doc: vi.fn(), getDoc: vi.fn(), setDoc: vi.fn(), deleteField: vi.fn() }));

import type { DailyPoint } from '@/lib/utils/dailySnapshot';
import { formatDailyBlockForPrompt } from '@/lib/utils/dailyBlock';

function points(count: number): DailyPoint[] {
  return Array.from({ length: count }, (_, index) => {
    const iso = `2026-11-${String(index + 1).padStart(2, '0')}`;
    // The low on the 5th, the high on the 20th.
    const netWorth = index === 4 ? 90000 : index === 19 ? 120000 : 100000 + index * 100;
    return { iso, netWorth, liquid: 50000, byClass: { equity: 60000 + index * 100, cash: 40000, crypto: 0 }, assets: {}, at: `${iso}T20:00:00Z` };
  });
}

describe('formatDailyBlockForPrompt', () => {
  it('reads 30 days: the span, the low and the high, a line per class with its percent', () => {
    // formatCurrency puts a no-break space before the euro sign.
    const lines = formatDailyBlockForPrompt(points(30)).map((line) => line.replace(/ /g, ' '));

    expect(lines[0]).toContain('ULTIMI 30 GIORNI');
    expect(lines[1]).toContain('Dal 2026-11-01 al 2026-11-30 (30 giorni registrati)');
    expect(lines[2]).toMatch(/^Minimo 90\.000,00 € il 2026-11-05; massimo 120\.000,00 € il 2026-11-20\.$/);
    expect(lines.filter((line) => line.startsWith('- '))).toEqual([
      '- Azioni: da 60.000,00 € a 62.900,00 € (+4,8%)',
      '- Liquidità: da 40.000,00 € a 40.000,00 € (+0,0%)',
    ]);
  });

  it('says four days are too few, and nothing else', () => {
    const lines = formatDailyBlockForPrompt(points(4));

    expect(lines).toHaveLength(2);
    expect(lines[1]).toBe("L'archivio giornaliero ha 4 giorni: troppo pochi per una lettura. Usa la storia mensile.");
    expect(formatDailyBlockForPrompt(points(1))[1]).toContain('ha 1 giorno: troppo pochi');
    expect(formatDailyBlockForPrompt(points(5))[1]).toContain('Dal 2026-11-01');
  });

  it('says a failed read was not read, and nothing else', () => {
    const lines = formatDailyBlockForPrompt(null);

    expect(lines).toHaveLength(2);
    expect(lines[1]).toBe("L'archivio giornaliero non è stato letto: usa la storia mensile.");
  });
});
