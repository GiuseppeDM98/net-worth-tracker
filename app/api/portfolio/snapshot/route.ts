import { NextRequest, NextResponse } from 'next/server';
import { Timestamp } from 'firebase-admin/firestore';
import { adminDb } from '@/lib/firebase/admin';
import { Asset, MonthlySnapshot } from '@/types/assets';
import {
  calculateAssetValue,
  calculateTotalValue,
  calculateLiquidNetWorth,
  calculateIlliquidNetWorth,
  calculateFIRENetWorth,
} from '@/lib/services/assetService';
import { calculateCurrentAllocation } from '@/lib/services/assetAllocationService';
import { updateUserAssetPrices } from '@/lib/helpers/priceUpdater';
import {
  assertCanAccessAccount,
  assertNotDemo,
  getApiAuthErrorResponse,
  requireFirebaseAuth,
  verifyCronSecret,
} from '@/lib/server/apiAuth';
import { snapshotRequestSchema, parseOr400 } from '@/lib/server/validation';
import { invalidateDashboardOverviewSummaryServer } from '@/lib/services/dashboardOverviewInvalidation.server';
import { settleDueBalances } from '@/lib/server/cashSettlement';
import { applyDueAssetEffects } from '@/lib/server/scheduledAssetEffects';
import { preserveUserAuthoredSnapshotFields } from '@/lib/utils/snapshotUserFields';
import { buildDailySnapshotDay } from '@/lib/utils/dailySnapshot';
import { writeDailySnapshotDay } from '@/lib/server/dailySnapshotStore';

const SNAPSHOTS_COLLECTION = 'monthly-snapshots';

function buildAllocationPercentages(
  byAssetClass: Record<string, number>,
  totalNetWorth: number
): Record<string, number> {
  const result: Record<string, number> = {};
  for (const assetClass of Object.keys(byAssetClass)) {
    result[assetClass] = totalNetWorth > 0 ? (byAssetClass[assetClass] / totalNetWorth) * 100 : 0;
  }
  return result;
}

function buildByAssetBreakdown(assets: Asset[]) {
  return assets.map((asset) => ({
    assetId: asset.id,
    ticker: asset.ticker,
    name: asset.name,
    quantity: asset.quantity,
    price: asset.currentPrice,
    totalValue: calculateAssetValue(asset),
  }));
}

/**
 * POST /api/portfolio/snapshot
 *
 * Create or update monthly snapshot of portfolio state
 *
 * Orchestrates multiple services:
 *   1. Price updates (Yahoo Finance)
 *   2. Asset value calculations
 *   3. Allocation calculations
 *   4. Snapshot persistence
 *
 * Request Body:
 *   {
 *     userId: string,
 *     year?: number,      // Optional: defaults to current Italy year
 *     month?: number,     // Optional: defaults to current Italy month (1-12)
 *     cronSecret?: string // Optional: for cron job authorization
 *   }
 *
 * Snapshot Structure:
 *   - One document per user per month
 *   - Document ID: "{userId}-{year}-{M}"
 *   - Contains: net worth, allocations, per-asset breakdown
 *   - A run with no year/month also files today's row in the daily archive
 *     (`dailySnapshots/{userId}/months/{YYYY-MM}`); the answer says so in `data.dailyWritten`
 *
 * Idempotency:
 *   - If snapshot exists for year/month: Updates (overwrites)
 *   - If new: Creates
 *   - Uses Firestore .set() (not .add()) for upsert behavior
 *
 * Hall of Fame Integration:
 *   - NOT called here (see lines 120-121)
 *   - Client-side triggers update after success
 *   - Rationale: Client controls timing for UI feedback
 *
 * Related:
 *   - portfolio/snapshot/manual/route.ts: Manual snapshot with validation
 *   - cron/monthly-snapshot/route.ts: Scheduled monthly snapshots
 *   - hallOfFameService.server.ts: Ranking updates
 */
export async function POST(request: NextRequest) {
  try {
    // Get user ID and optional year/month from request
    const requestBody = await request.json();
    const bodyResult = parseOr400(snapshotRequestSchema, requestBody);
    if (!bodyResult.ok) return bodyResult.response;
    const { userId, year, month, cronSecret } = bodyResult.data;

    // Verify cron secret if provided (for scheduled jobs)
    if (cronSecret && !verifyCronSecret(cronSecret)) {
      return NextResponse.json(
        { error: 'Invalid cron secret' },
        { status: 401 }
      );
    }

    // Scheduled snapshots are authenticated with a shared secret because there is
    // no end-user Firebase session involved. All interactive callers must present
    // a Firebase ID token that matches the requested userId.
    if (!cronSecret) {
      const decodedToken = await requireFirebaseAuth(request);
      await assertCanAccessAccount(decodedToken, userId);
      assertNotDemo(decodedToken, userId);
    } else if (!userId) {
      return NextResponse.json(
        { error: 'User ID is required' },
        { status: 400 }
      );
    }

    // Settle the rows whose date has come (lib/server/cashSettlement.ts) BEFORE the assets are
    // read: the photo of the month must see today's instalments already out of the account,
    // whichever of the two daily crons runs first. A failure is logged and the snapshot goes on
    // — the rows stay pending and the next run settles them.
    // What a Compravendita dated ahead left waiting on a property (lib/server/scheduledAssetEffects.ts)
    // lands first, the same way: logged, never blocking.
    try {
      const { applied, dropped } = await applyDueAssetEffects(userId, new Date());
      if (applied > 0 || dropped > 0) console.log(`Applied ${applied} scheduled asset effects (${dropped} dropped) for user ${userId}`);
    } catch (error) {
      console.error('Error applying scheduled asset effects:', error);
    }
    try {
      const { settled } = await settleDueBalances(userId, new Date());
      if (settled > 0) console.log(`Settled ${settled} scheduled cashflow rows for user ${userId}`);
    } catch (error) {
      console.error('Error settling scheduled cashflow rows:', error);
    }

    // Attempt fresh price updates before snapshot
    //
    // Error handling strategy: Non-blocking, use stale prices if update fails
    //
    // Why continue on failure?
    //   - Yahoo Finance API occasionally times out or rate-limits
    //   - Assets already have lastPriceUpdate from previous successful fetches
    //   - Better to have snapshot with slightly stale prices than no snapshot
    //   - Monthly snapshots are meant for historical trends, not real-time tracking
    //
    // Alternative considered: Fail snapshot if prices fail
    //   Rejected: Creates brittleness in automated monthly snapshots
    //   Single API failure would break entire snapshot creation
    console.log(`Updating prices for user ${userId}...`);
    try {
      const priceUpdateResult = await updateUserAssetPrices(userId);
      console.log(`Price update result: ${priceUpdateResult.message}`);
    } catch (error) {
      console.error('Error updating prices:', error);
      // Continue with existing prices (potentially stale)
    }

    // Get all assets for the user using Firebase Admin SDK
    const assetsRef = adminDb.collection('assets');
    const assetsSnapshot = await assetsRef.where('userId', '==', userId).get();

    if (assetsSnapshot.empty) {
      return NextResponse.json({
        success: false,
        message: 'No assets found for user',
        snapshotId: null,
      });
    }

    const assets: Asset[] = assetsSnapshot.docs.map((doc) => ({
      id: doc.id,
      ...doc.data(),
    })) as Asset[];

    // Use Italy timezone for month/year calculation
    //
    // Critical for consistent snapshot timing:
    //   - Server runs in UTC (Vercel default)
    //   - Cron triggers at 18:00 UTC = 19:00 CET / 20:00 CEST (vercel.json); a snapshot made by hand
    //     can land at any hour, and around midnight UTC and Italy disagree on the day
    //   - Without timezone adjustment: Snapshot created for the wrong month in Italy
    //
    // Example without adjustment (a snapshot made by hand):
    //   Request at: 2024-03-01 00:30 UTC
    //   UTC month: March (3)
    //   Italy time: 2024-02-29 01:30 CET (still February!)
    //   Result: Would create March snapshot before February ends in Italy
    //
    // getItalyMonthYear() ensures snapshots align with Italian investor's
    // local calendar month boundaries
    const now = new Date();
    const { getItalyMonthYear, getItalyDateIso } = await import('@/lib/utils/dateHelpers');
    const { month: currentMonth, year: currentYear } = getItalyMonthYear(now);
    const snapshotYear = year ?? currentYear;
    const snapshotMonth = month ?? currentMonth;

    const totalNetWorth = calculateTotalValue(assets);
    const liquidNetWorth = calculateLiquidNetWorth(assets);
    const illiquidNetWorth = calculateIlliquidNetWorth(assets);
    const fireNetWorth = calculateFIRENetWorth(assets, false);
    const allocation = calculateCurrentAllocation(assets);

    // Convert absolute allocation values to percentages for historical charts.
    // Why store both absolute and percentage:
    //   - byAssetClass: absolute values for net worth calculations
    //   - assetAllocation: percentages for allocation drift charts over time
    // Kept percentages for backward compatibility (early versions stored only percentages).
    const assetAllocation = buildAllocationPercentages(allocation.byAssetClass, totalNetWorth);
    const byAsset = buildByAssetBreakdown(assets);

    // Freeze what the pension funds contributed to `byAssetClass` above.
    //
    // Re-running the SAME function over just the funds is what makes the two agree by
    // construction: `allocation` folded each fund in through its `composition`, and this folds the
    // identical funds through the identical composition, so `pension.byAssetClass[c]` is always a
    // subset of `allocation.byAssetClass[c]` and Storico can subtract it exactly instead of
    // estimating with today's composition. Written unconditionally — with no funds it stores a
    // measured zero, which a reader must be able to tell apart from an old snapshot's silence.
    const pensionAllocation = calculateCurrentAllocation(
      assets.filter((asset) => asset.type === 'pensionFund')
    );

    const snapshotId = `${userId}-${snapshotYear}-${snapshotMonth}`;

    // Check if snapshot already exists
    const existingSnapshotDocumentRef = adminDb
      .collection(SNAPSHOTS_COLLECTION)
      .doc(snapshotId);
    const existingSnapshotDocument = await existingSnapshotDocumentRef.get();

    const monthlySnapshotDocument: Omit<MonthlySnapshot, 'createdAt'> & {
      createdAt: FirebaseFirestore.Timestamp;
    } = {
      userId,
      year: snapshotYear,
      month: snapshotMonth,
      totalNetWorth,
      liquidNetWorth,
      illiquidNetWorth,
      fireNetWorth,
      byAssetClass: allocation.byAssetClass,
      byAsset,
      pension: {
        totalValue: pensionAllocation.totalValue,
        byAssetClass: pensionAllocation.byAssetClass,
      },
      assetAllocation,
      createdAt: Timestamp.now(),
    };

    // Save snapshot
    //
    // `.set()` without merge REPLACES the document, which is what the recomputed fields
    // want (a merge would keep the `byAssetClass` key of a class that left the portfolio).
    // The user's note is not recomputed by anything, so it has to ride across the replace:
    // this cron runs DAILY on the CURRENT month, so a bare replace erased the note the
    // evening it was written (Storico, 2026-09-07). See `snapshotUserFields.ts`.
    await existingSnapshotDocumentRef.set(
      preserveUserAuthoredSnapshotFields(
        monthlySnapshotDocument,
        existingSnapshotDocument.data()
      )
    );
    await invalidateDashboardOverviewSummaryServer(
      userId,
      existingSnapshotDocument.exists ? 'snapshot_overwritten' : 'snapshot_created'
    );

    // The daily archive (lib/server/dailySnapshotStore.ts, 2026-11-23): a run of TODAY — the
    // evening cron or «Crea snapshot», neither sends year/month — also files today's row. A past
    // month rewritten is not today's portfolio, so it files none. `now` is the instant the monthly
    // document was keyed on: a click at midnight of a month's last day files the same month in
    // both. A failure here is logged and never fails the snapshot, which is already written.
    let dailyWritten = false;
    if (year === undefined && month === undefined) {
      try {
        const day = buildDailySnapshotDay({
          totalNetWorth,
          liquidNetWorth,
          byAssetClass: allocation.byAssetClass,
          byAsset,
          at: now,
        });
        await writeDailySnapshotDay(adminDb, userId, getItalyDateIso(now), day);
        dailyWritten = true;
      } catch (error) {
        console.error('Error writing daily snapshot:', error);
      }
    }

    // Hall of Fame Integration: Client-side trigger pattern
    //
    // Design Decision: Client calls updateHallOfFame after snapshot success
    // See: components/dashboard/overview/PanoramicaPage.tsx createSnapshot function
    //
    // Why not update here?
    //   - Client wants to show loading state during Hall of Fame calculation
    //   - Allows UI to display success message before expensive ranking recalc
    //   - Separates snapshot creation (fast) from ranking (slow, O(n²))
    //
    // Other update locations:
    //   ✓ portfolio/snapshot/manual/route.ts: Server-side trigger
    //   ✓ cron/monthly-snapshot/route.ts: Server-side trigger
    //
    // If adding new snapshot endpoints:
    //   Consider whether client or server should trigger Hall of Fame update
    //   based on whether UI needs to show progress feedback

    return NextResponse.json({
      success: true,
      message: existingSnapshotDocument.exists
        ? 'Snapshot aggiornato con successo'
        : 'Snapshot creato con successo',
      snapshotId,
      data: {
        year: snapshotYear,
        month: snapshotMonth,
        totalNetWorth,
        liquidNetWorth,
        assetsCount: assets.length,
        dailyWritten,
      },
    });
  } catch (error) {
    const authErrorResponse = getApiAuthErrorResponse(error);
    if (authErrorResponse) {
      return authErrorResponse;
    }

    console.error('Error creating snapshot:', error);
    return NextResponse.json(
      {
        success: false,
        error: 'Failed to create snapshot',
        details: (error as Error).message
      },
      { status: 500 }
    );
  }
}
