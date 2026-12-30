import { NextRequest, NextResponse } from 'next/server';
import { getAnalisiSummary } from '@/lib/services/analisiSummaryService';
import {
  assertCanAccessAccount,
  getApiAuthErrorResponse,
  requireFirebaseAuth,
} from '@/lib/server/apiAuth';
import { startTiming } from '@/lib/server/serverTiming';

// The Server-Timing `source`: short words for the DevTools column, one per freshness source.
const TIMING_SOURCE = {
  materialized_summary: 'materialized',
  live_recompute: 'recompute',
} as const;

/**
 * GET /api/analisi/summary
 * Query params: userId (required — the data-owner account)
 *
 * Analisi's first screen on its default period, for the page to show while its own reads are on their way. Delegation-aware
 * like the overview: the caller may ask for their own account or for one shared with them.
 *
 * Answers with `Server-Timing: auth, db, compute, total, source` and is never kept by a cache.
 */
export async function GET(request: NextRequest) {
  const timing = startTiming();
  try {
    const decodedToken = await requireFirebaseAuth(request);
    const userId = request.nextUrl.searchParams.get('userId');

    await assertCanAccessAccount(decodedToken, userId);
    timing.mark('auth');
    const payload = await getAnalisiSummary(userId as string, { timing });

    return NextResponse.json(payload, {
      headers: {
        'Server-Timing': timing.toHeader({ source: TIMING_SOURCE[payload.freshness.source] }),
        'Cache-Control': 'private, no-store',
      },
    });
  } catch (error) {
    const authErrorResponse = getApiAuthErrorResponse(error);
    if (authErrorResponse) {
      return authErrorResponse;
    }

    console.error('Error getting analisi summary:', error);
    return NextResponse.json({ error: 'Failed to fetch analisi summary' }, { status: 500 });
  }
}
