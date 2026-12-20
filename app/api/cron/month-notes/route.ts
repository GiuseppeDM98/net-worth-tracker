import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { adminAuth, adminDb } from '@/lib/firebase/admin';
import { DEMO_REFUSAL_MESSAGE, verifyCronSecret } from '@/lib/server/apiAuth';
import { parseOr400 } from '@/lib/server/validation';
import { isDemoUid } from '@/lib/utils/demoAccount';
import { claimEmailDelivery, confirmEmailDelivery, releaseEmailDelivery } from '@/lib/server/emailDeliveries';
import { completeMarketFact, createMarketFactLookup, writeMonthNoteFor, type MarketFactLookup, type MonthNoteOutcome } from '@/lib/server/monthNoteService';
import { readMonthNote, withdrawMonthNote } from '@/lib/server/monthNoteStore';
import { MONTH_NOTE_KIND, isClosedMonth, monthNoteDueOn, type DueMonthNote } from '@/lib/utils/monthNoteSchedule';
import { describeShockAlso, describeShockHeadline } from '@/lib/utils/monthNoteNarrative';
import { getItalyDateIso } from '@/lib/utils/dateHelpers';

/**
 * GET /api/cron/month-notes — daily at 21:00 UTC. On the first three Italian days of a month it reads the month
 * just closed for every account and writes the AI's note when the month had a jolt (the rule of
 * `lib/utils/monthShock.ts`), once: the ledger is `emailDeliveries`, kind `month-note`. Nothing with the AI off,
 * nothing for the demo account.
 * POST — the manual command (`npm run month-note`): one closed month of one account, a dry run by default. It
 * exists on a development server only: a deployment answers 404 before the secret is read.
 * Both require CRON_SECRET via the Authorization header.
 */
export const maxDuration = 300;

/** A run stops CLAIMING here: a note in flight may take two model requests, and the function dies at 300 s. */
const RUN_BUDGET_MS = 200_000;

type Tally = 'written' | 'quiet' | 'skipped' | 'errors' | 'left';

function isAuthorized(request: NextRequest): boolean {
  const header = request.headers.get('authorization');
  return verifyCronSecret(header?.startsWith('Bearer ') ? header.slice(7) : null);
}

/** With the AI off (the flag, or no key) there is no note at all, not even the code's lines (owner's decision). */
function isAiOff(): boolean {
  return process.env.NEXT_PUBLIC_ASSISTANT_AI_ENABLED === 'false' || !process.env.ANTHROPIC_API_KEY;
}

export async function GET(request: NextRequest) {
  if (!isAuthorized(request)) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const now = new Date();
  const due = monthNoteDueOn(getItalyDateIso(now));
  const notes: Record<Tally, number> = { written: 0, quiet: 0, skipped: 0, errors: 0, left: 0 };
  if (!due || isAiOff()) return NextResponse.json({ success: true, notes });

  const startedAt = Date.now();
  const marketFact = createMarketFactLookup();
  const users = await adminDb.collection('users').get();
  for (const userDoc of users.docs) {
    // The demo is skipped by its uid: a cron has no visitor's token for `assertNotDemo` to read.
    if (isDemoUid(userDoc.id)) {
      notes.skipped += 1;
      continue;
    }
    if (Date.now() - startedAt > RUN_BUDGET_MS) {
      notes.left += 1;
      continue;
    }
    notes[await writeDueNote(userDoc.id, due, now, marketFact)] += 1;
  }
  if (notes.left > 0) console.warn(`[cron] month-notes: ${notes.left} accounts left for the next run (${due.periodKey})`);
  console.info(`[cron] month-notes ${due.periodKey}: notes`, notes);
  return NextResponse.json({ success: true, notes });
}

/** One (account, month): claimed, read, written, confirmed. Never throws. */
async function writeDueNote(userId: string, due: DueMonthNote, now: Date, marketFact: MarketFactLookup): Promise<Tally> {
  try {
    if (!(await claimEmailDelivery(userId, MONTH_NOTE_KIND, due.periodKey, now))) return 'skipped';
  } catch (claimError) {
    console.error(`[cron] month-notes claim failed for user ${userId}:`, claimError);
    return 'errors';
  }
  let outcome: MonthNoteOutcome | 'settled' | 'pending';
  try {
    // A run whose confirm failed left a claim that goes stale by tomorrow: the note it wrote, which the
    // user may have edited since, is never written over. Only a search still pending is asked again.
    const stored = await readMonthNote(userId, due.periodKey);
    const options = { isLastAttempt: due.isLastAttempt, marketFact };
    outcome = stored ? await completeMarketFact(stored, options) : (await writeMonthNoteFor(userId, due, now, { ...options, comesBack: true })).outcome;
  } catch (runError) {
    console.error(`[cron] month-notes failed for user ${userId}:`, runError);
    await releaseEmailDelivery(userId, MONTH_NOTE_KIND, due.periodKey).catch(() => undefined);
    return 'errors';
  }
  if (outcome === 'no-snapshot' || outcome === 'retry' || outcome === 'pending' || outcome === 'written-pending') {
    // Something is left to do: free for tomorrow's run.
    await releaseEmailDelivery(userId, MONTH_NOTE_KIND, due.periodKey).catch(() => undefined);
    return outcome === 'written-pending' ? 'written' : 'skipped';
  }
  // Written, or a quiet month: a confirm that fails must NOT free the month, which is closed.
  try {
    await confirmEmailDelivery(userId, MONTH_NOTE_KIND, due.periodKey, new Date());
  } catch (confirmError) {
    console.error(`[cron] month-notes confirm failed for user ${userId} (${due.periodKey}):`, confirmError);
  }
  if (outcome === 'settled') return 'skipped';
  return outcome === 'quiet' ? 'quiet' : 'written';
}

/** The project the Admin SDK writes on, read in the order `lib/firebase/admin.ts` takes its credentials. */
function realProjectId(): string {
  try {
    const { project_id: ofKey } = JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT_KEY || '{}') as { project_id?: string };
    if (ofKey) return ofKey;
  } catch {
    // Not JSON: the Admin SDK would not have started on it.
  }
  return process.env.FIREBASE_ADMIN_PROJECT_ID || 'unknown';
}

const manualSchema = z.object({
  email: z.string().email(),
  period: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/),
  dryRun: z.boolean().default(true),
  replace: z.boolean().default(false),
  remove: z.boolean().default(false),
  real: z.boolean().default(false),
});

export async function POST(request: NextRequest) {
  // No deployment answers the manual command: one surface less for anyone holding a URL.
  if (process.env.NODE_ENV !== 'development') return NextResponse.json({ error: 'Not found' }, { status: 404 });
  if (!isAuthorized(request)) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const parsed = parseOr400(manualSchema, await request.json().catch(() => null));
  if (!parsed.ok) return parsed.response;
  const { email, period, dryRun, replace, remove, real } = parsed.data;
  const now = new Date();
  if (!isClosedMonth(period, getItalyDateIso(now))) return NextResponse.json({ error: 'The month is not closed yet.' }, { status: 400 });
  if (!dryRun && isAiOff()) return NextResponse.json({ error: 'The AI is off on this server.' }, { status: 409 });

  // `npm run dev` points at the database of `.env.local`, which may be production: a write there is said out loud.
  const database = process.env.FIRESTORE_EMULATOR_HOST ? 'emulators' : realProjectId();
  if (!dryRun && database !== 'emulators' && !real) {
    return NextResponse.json({ error: `This server writes on the real database (${database}), not on the emulators: pass --real to go on.` }, { status: 409 });
  }

  let userId: string;
  try {
    userId = (await adminAuth.getUserByEmail(email)).uid;
  } catch {
    return NextResponse.json({ error: 'No account with this email.' }, { status: 404 });
  }
  // A uid read from an email, not from a token: the uid half of `assertNotDemo`, with the demo's one refusal.
  if (isDemoUid(userId)) return NextResponse.json({ error: DEMO_REFUSAL_MESSAGE }, { status: 403 });
  const hasNote = !dryRun && (await readMonthNote(userId, period)) !== null;
  if (hasNote && !replace) {
    return NextResponse.json({ error: 'The month already has a note: pass --replace to write it again.' }, { status: 409 });
  }

  const [year, month] = period.split('-').map(Number);
  // The manual command has one attempt: a failed text writes the code-only note, as the third day. Over a note that
  // exists it writes nothing instead: the one there is better than the code's lines alone.
  const run = await writeMonthNoteFor(userId, { year, month }, now, { isLastAttempt: !hasNote, marketFact: createMarketFactLookup(), dryRun });
  // No jolt where there is a note: a row corrected since, or a month that can no longer be read whole (an instrument
  // deleted, say). The code cannot tell the two apart, so the note goes only when asked by name.
  const isStale = hasNote && run.outcome === 'quiet';
  if (isStale && remove) await withdrawMonthNote(userId, period, now);
  // As «Invia ora»: the ledger is not consulted, the write is recorded.
  if (run.note) await confirmEmailDelivery(userId, MONTH_NOTE_KIND, period, new Date(), true);
  return NextResponse.json({
    outcome: !isStale ? run.outcome : remove ? 'removed' : 'stale',
    database,
    skipped: run.result?.skipped ?? null,
    headline: run.result ? describeShockHeadline(run.result) : null,
    also: run.result ? describeShockAlso(run.result.shocks, run.result.purchases) : null,
    shocks: run.result?.shocks ?? [],
    parts: run.result?.parts ?? null,
    text: run.note?.text ?? null,
    marketFact: run.note?.marketFact ?? null,
  });
}
