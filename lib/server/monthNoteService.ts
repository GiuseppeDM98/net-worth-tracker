import 'server-only';
import { detectMonthShocks, type MonthShockResult } from '@/lib/utils/monthShock';
import { monthPeriodKey } from '@/lib/utils/emailSchedule';
import { readMonthShockInput } from '@/lib/server/monthNoteReader';
import { requestMarketFact, requestMonthNoteProse } from '@/lib/server/monthNoteModel';
import { writeMonthNote } from '@/lib/server/monthNoteStore';
import { marketFactDirection } from '@/lib/utils/monthNoteText';
import type { MonthNote } from '@/types/monthNote';

/**
 * `written`: an `'ai'` note. `written-app`: the code-only note. `quiet`: no jolt. `no-snapshot` and `retry`:
 * nothing written, try again. `dry`: detected only.
 */
export type MonthNoteOutcome = 'written' | 'written-app' | 'quiet' | 'no-snapshot' | 'retry' | 'dry';

/** One search per (month, direction) for a whole run: every account of a market month reads the same fact. */
export type MarketFactLookup = (year: number, month: number, direction: 'down' | 'up') => ReturnType<typeof requestMarketFact>;

export function createMarketFactLookup(): MarketFactLookup {
  const found = new Map<string, ReturnType<typeof requestMarketFact>>();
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

/**
 * Reads one closed month of one account and writes its note when there is one to write. Throws only on a failed read or
 * write. Unless `isLastAttempt`, a request that failed — the text's or the press's — writes nothing: `retry`.
 */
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
  const direction = prose && primary.kind === 'market' ? marketFactDirection(primary, input) : null;
  const marketFact = direction ? await options.marketFact(period.year, period.month, direction) : null;
  if (marketFact === 'failed' && !options.isLastAttempt) return { outcome: 'retry', result, note: null };
  const note: MonthNote = {
    userId, year: period.year, month: period.month,
    origin: prose ? 'ai' : 'app',
    facts: { year: result.year, month: result.month, netWorth: result.netWorth, shocks: result.shocks, purchases: result.purchases, parts: result.parts },
    text: prose?.text ?? null,
    marketFact: marketFact === 'failed' ? null : marketFact,
    model: prose?.model ?? null,
    writtenAt: now,
  };
  await writeMonthNote(note, monthPeriodKey(period.year, period.month));
  return { outcome: prose ? 'written' : 'written-app', result, note };
}
