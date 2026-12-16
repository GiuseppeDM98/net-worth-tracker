import { NextRequest, NextResponse } from 'next/server';
import {
  assertCanAccessAccount,
  getApiAuthErrorResponse,
  requireFirebaseAuth,
} from '@/lib/server/apiAuth';
import {
  buildAssistantMonthContext,
  buildAssistantYearContext,
  buildAssistantYtdContext,
  buildAssistantHistoryContext,
} from '@/lib/services/assistantMonthContextService';
import { getDefaultAssistantPreferences } from '@/lib/server/assistant/webSearchPolicy';
import { getAssistantMemoryDocument } from '@/lib/server/assistant/store';
import { assistantIncludeDummySchema, parseOr400 } from '@/lib/server/validation';

/**
 * GET /api/ai/assistant/context
 *
 * Reconstructs the numeric context bundle for a given period synchronously,
 * without streaming. Used to repopulate the context panel when opening an
 * existing analysis thread that has a pinned period but no active SSE stream.
 *
 * The server always rebuilds the bundle from source data rather than caching it
 * on the thread document — keeps the streaming and storage layers independent.
 *
 * Query params by mode:
 *   month_analysis: ?userId=&year=&month=
 *   year_analysis:  ?userId=&mode=year_analysis&year=
 *   ytd_analysis:   ?userId=&mode=ytd_analysis
 *   history_analysis: ?userId=&mode=history_analysis (reads startYear from settings)
 *
 * Every mode also takes `includeDummy=true|false`, the test-snapshot preference. The page holds
 * it already (it reads the memory at mount) and sends it, so this route does not read the memory
 * document a second time per opening; without the parameter — the page asked before its memory
 * had answered — the route reads the stored preference itself, as it always did.
 */
export async function GET(request: NextRequest) {
  try {
    const decodedToken = await requireFirebaseAuth(request);

    const { searchParams } = new URL(request.url);
    const userId = searchParams.get('userId');
    const mode = searchParams.get('mode') ?? 'month_analysis';

    if (!userId) {
      return NextResponse.json({ error: 'userId is required' }, { status: 400 });
    }

    // Canonical pattern: a plain call that throws ApiAuthError on failure, caught by
    // the outer catch below — the previous getApiAuthErrorResponse(await ...) wrapper
    // always evaluated on undefined (assertCanAccessAccount returns Promise<void>), so
    // enforcement only ever worked via the throw propagating past this dead wrapper.
    await assertCanAccessAccount(decodedToken, userId);

    // Registra and the budget review have no period, so no bundle: an explicit 400, never the month fallback below.
    if (mode === 'register' || mode === 'budget_review') {
      const error = mode === 'register' ? 'La modalità Registra non ha un contesto di periodo' : 'La revisione dei budget non ha un contesto di periodo';
      return NextResponse.json({ error }, { status: 400 });
    }

    // includeDummySnapshots (test accounts): from the request when the page sent it, else from
    // the stored preferences. That read is non-fatal — it falls back to the safe defaults.
    const includeDummyParam = searchParams.get('includeDummy');
    let includeDummy: boolean;
    if (includeDummyParam !== null) {
      const parsed = parseOr400(assistantIncludeDummySchema, includeDummyParam);
      if (!parsed.ok) return parsed.response;
      includeDummy = parsed.data === 'true';
    } else {
      const memoryDoc = await getAssistantMemoryDocument(userId).catch(() => null);
      const preferences = {
        ...getDefaultAssistantPreferences(),
        ...(memoryDoc?.preferences ?? {}),
      };
      includeDummy = preferences.includeDummySnapshots ?? false;
    }

    let bundle;

    if (mode === 'ytd_analysis') {
      bundle = await buildAssistantYtdContext(userId, includeDummy);
    } else if (mode === 'history_analysis') {
      // Read cashflowHistoryStartYear from settings; fall back to 5 years ago
      const { adminDb } = await import('@/lib/firebase/admin');
      const settingsSnap = await adminDb.collection('assetAllocationTargets').doc(userId).get();
      const startYear = settingsSnap.data()?.cashflowHistoryStartYear ?? new Date().getFullYear() - 5;
      bundle = await buildAssistantHistoryContext(userId, startYear, includeDummy);
    } else if (mode === 'year_analysis') {
      const yearParam = searchParams.get('year');
      if (!yearParam) {
        return NextResponse.json({ error: 'year is required for year_analysis' }, { status: 400 });
      }
      const year = parseInt(yearParam, 10);
      if (isNaN(year)) {
        return NextResponse.json({ error: 'year must be a valid integer' }, { status: 400 });
      }
      bundle = await buildAssistantYearContext(userId, year, includeDummy);
    } else {
      // Default: month_analysis
      const yearParam = searchParams.get('year');
      const monthParam = searchParams.get('month');
      if (!yearParam || !monthParam) {
        return NextResponse.json(
          { error: 'year and month are required for month_analysis' },
          { status: 400 }
        );
      }
      const year = parseInt(yearParam, 10);
      const month = parseInt(monthParam, 10);
      if (isNaN(year) || isNaN(month) || month < 1 || month > 12) {
        return NextResponse.json(
          { error: 'year and month must be valid integers (month 1–12)' },
          { status: 400 }
        );
      }
      bundle = await buildAssistantMonthContext(userId, { year, month }, includeDummy);
    }

    return NextResponse.json({ bundle });
  } catch (error) {
    const authError = getApiAuthErrorResponse(error);
    if (authError) return authError;

    console.error('[assistant/context] GET failed:', error);
    return NextResponse.json({ error: 'Errore interno del server' }, { status: 500 });
  }
}
