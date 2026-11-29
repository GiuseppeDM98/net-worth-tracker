import { NextRequest, NextResponse } from 'next/server';
import { adminDb } from '@/lib/firebase/admin';
import { getSettingsAdmin } from '@/lib/server/monthlyEmailService';
import { buildAndSendSpendingReview } from '@/lib/server/spendingReviewEmailService';
import { claimEmailDelivery, confirmEmailDelivery, releaseEmailDelivery } from '@/lib/server/emailDeliveries';
import { verifyCronSecret } from '@/lib/server/apiAuth';
import { SPENDING_REVIEW_KIND, spendingReviewDueOn } from '@/lib/utils/emailSchedule';
import { getItalyDateIso } from '@/lib/utils/dateHelpers';

/**
 * GET /api/cron/spending-review
 *
 * The monthly «Revisione delle spese», daily at 20:00 UTC (vercel.json): an hour after the periodic
 * emails, the same Italian day. It is about the month just closed and leaves on the 1st, with the 2nd
 * and the 3rd as catch-up days (`spendingReviewDueOn`); on any other day it reads nothing. The ledger
 * (`lib/server/emailDeliveries.ts`, kind `SPENDING_REVIEW_KIND`) makes each (account, month) leave
 * once: claimed, sent, confirmed; a failed send or a month with no spending row releases the claim.
 *
 * Accounts are walked one after the other inside `maxDuration` — each review is one model request at
 * effort high; one account's failure never stops the others. Requires CRON_SECRET via the
 * Authorization header.
 */
export const maxDuration = 300;

type Outcome = 'sent' | 'skipped' | 'errors';
type DueReview = NonNullable<ReturnType<typeof spendingReviewDueOn>>;

export async function GET(request: NextRequest) {
  const authHeader = request.headers.get('authorization');
  const token = authHeader?.startsWith('Bearer ') ? authHeader.slice(7) : null;
  if (!verifyCronSecret(token)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const now = new Date();
  const due = spendingReviewDueOn(getItalyDateIso(now));
  const emails: Record<Outcome, number> = { sent: 0, skipped: 0, errors: 0 };
  // Twenty-seven days a month there is nothing to send: no read at all.
  if (!due) return NextResponse.json({ success: true, emails });

  const usersSnapshot = await adminDb.collection('users').get();
  for (const userDoc of usersSnapshot.docs) {
    const userId = userDoc.id;
    if (userId === process.env.NEXT_PUBLIC_DEMO_USER_ID) {
      emails.skipped += 1;
      continue;
    }
    emails[await sendDueReview(userId, due, now)] += 1;
  }
  return NextResponse.json({ success: true, emails });
}

/** One (account, month): the switch read, then claimed, sent, confirmed. Never throws. */
async function sendDueReview(userId: string, due: DueReview, now: Date): Promise<Outcome> {
  let settings: Awaited<ReturnType<typeof getSettingsAdmin>>;
  try {
    settings = await getSettingsAdmin(userId);
  } catch (settingsError) {
    console.error(`[cron] spending-review settings unreadable for user ${userId}:`, settingsError);
    return 'errors';
  }
  const recipients = settings?.monthlyEmailRecipients ?? [];
  // The switch before the claim: an account with the review off leaves no trace in the ledger.
  if (!settings?.spendingReviewEmailEnabled || recipients.length === 0) return 'skipped';
  try {
    if (!(await claimEmailDelivery(userId, SPENDING_REVIEW_KIND, due.periodKey, now))) return 'skipped';
  } catch (claimError) {
    console.error(`[cron] spending-review claim failed for user ${userId}:`, claimError);
    return 'errors';
  }
  let sent: boolean;
  try {
    sent = await buildAndSendSpendingReview(userId, recipients, due.year, due.month, now);
  } catch (sendError) {
    console.error(`[cron] spending-review failed for user ${userId}:`, sendError);
    await releaseEmailDelivery(userId, SPENDING_REVIEW_KIND, due.periodKey).catch(() => undefined);
    return 'errors';
  }
  if (!sent) {
    // No spending row in the month: free for tomorrow's run.
    await releaseEmailDelivery(userId, SPENDING_REVIEW_KIND, due.periodKey).catch(() => undefined);
    return 'skipped';
  }
  // The email is out: a confirm that fails must NOT free the month — it would leave twice today.
  try {
    await confirmEmailDelivery(userId, SPENDING_REVIEW_KIND, due.periodKey, new Date());
  } catch (confirmError) {
    console.error(`[cron] spending-review confirm failed for user ${userId} (${due.periodKey}):`, confirmError);
  }
  return 'sent';
}
