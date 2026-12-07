import { NextRequest, NextResponse } from 'next/server';
import { getApiAuthErrorResponse, requireFirebaseAuth } from '@/lib/server/apiAuth';
import { readBtpYield } from '@/lib/server/btpYieldService';
import type { BtpYieldResponse } from '@/types/benchmarks';

/**
 * GET /api/benchmarks/btp-yield
 *
 * The monthly yield of the ten-year BTP as the snapshot cron stored it — the default risk-free rate
 * of Rendimenti. Reads the stored document and never the ECB: before the cron's first run the
 * answer is an empty series (200), and the reader falls back to the account's fixed rate.
 *
 * Auth: any signed-in user — public data, no account read.
 */
export async function GET(request: NextRequest) {
  try {
    await requireFirebaseAuth(request);
    const stored = await readBtpYield();
    const body: BtpYieldResponse = {
      monthlyRates: stored?.months ?? [],
      cachedAt: stored ? stored.cachedAt.toISOString() : null,
    };
    return NextResponse.json(body);
  } catch (error) {
    const authError = getApiAuthErrorResponse(error);
    if (authError) return authError;
    console.error('[btp-yield] Unexpected error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
