/**
 * The server half of «what is no row waits for its day too» (lib/utils/scheduledAssetEffects.ts):
 * every effect a Compravendita dated ahead left on a property lands when its Italian day has come —
 * the loan takes its debt, the house its value, the account the mortgage's excess — and leaves the
 * property's list.
 *
 * Called at the top of the snapshot route beside `settleDueBalances`, BEFORE it: the daily cron and
 * «Crea snapshot» both reach it, so the day's photo sees the loan and the house together.
 *
 * One transaction per property: the property is re-read inside it and only the effects still listed
 * and due are applied, so a second run moves nothing twice. An effect lands whole or not at all
 * (`planDueEffects`): with one of its assets gone — or someone else's — it is dropped from the list
 * without moving anything, or it would wait forever.
 */

import { FieldValue, type DocumentReference } from 'firebase-admin/firestore';
import { adminDb } from '@/lib/firebase/admin';
import { roundToCents } from '@/lib/utils/cents';
import { getItalyDateIso } from '@/lib/utils/dateHelpers';
import { assetsOfEffect, planDueEffects, readScheduledEffects, splitDueEffects } from '@/lib/utils/scheduledAssetEffects';
import { invalidateDashboardOverviewSummaryServer } from '@/lib/services/dashboardOverviewInvalidation.server';

export interface ScheduledEffectsResult {
  /** Effects that landed in this run. */
  applied: number;
  /** Effects dropped because one of their assets was gone. */
  dropped: number;
}

/** Apply the user's scheduled effects dated on or before `now` (Italian calendar day). Throws; the route logs and goes on. */
export async function applyDueAssetEffects(userId: string, now: Date): Promise<ScheduledEffectsResult> {
  const todayIso = getItalyDateIso(now);
  const assets = await adminDb.collection('assets').where('userId', '==', userId).get();
  const anchors = assets.docs.filter((doc) => splitDueEffects(readScheduledEffects(doc.data().scheduledEffects), todayIso).due.length > 0).map((doc) => doc.ref);

  const result: ScheduledEffectsResult = { applied: 0, dropped: 0 };
  for (const anchor of anchors) {
    const one = await applyAnchor(userId, anchor, todayIso);
    result.applied += one.applied;
    result.dropped += one.dropped;
  }
  if (result.applied > 0) await invalidateDashboardOverviewSummaryServer(userId, 'scheduled_asset_effects_applied');
  return result;
}

async function applyAnchor(userId: string, anchor: DocumentReference, todayIso: string): Promise<ScheduledEffectsResult> {
  return adminDb.runTransaction(async (tx) => {
    // ALL reads before ANY write: the property, then every other asset its due effects need.
    const anchorSnap = await tx.get(anchor);
    const anchorData = anchorSnap.data();
    if (!anchorSnap.exists || anchorData?.userId !== userId) return { applied: 0, dropped: 0 };
    const { due, later } = splitDueEffects(readScheduledEffects(anchorData.scheduledEffects), todayIso);
    if (due.length === 0) return { applied: 0, dropped: 0 };

    const otherIds = [...new Set(due.flatMap(assetsOfEffect))].filter((id) => id !== anchor.id);
    const otherRefs = otherIds.map((id) => adminDb.collection('assets').doc(id));
    const otherSnaps = await Promise.all(otherRefs.map((ref) => tx.get(ref)));
    const quantities = new Map<string, number>([[anchor.id, Number(anchorData.quantity) || 0]]);
    otherSnaps.forEach((snap, index) => {
      const data = snap.data();
      if (snap.exists && data?.userId === userId) quantities.set(otherIds[index], Number(data.quantity) || 0);
    });

    const plan = planDueEffects(due, new Set(quantities.keys()));
    if (plan.dropped > 0) console.warn('[scheduledAssetEffects] Dropping effects whose assets are gone', { userId, anchor: anchor.id, dropped: plan.dropped });

    const updatedAt = new Date();
    otherRefs.forEach((ref, index) => {
      const delta = plan.deltas.get(otherIds[index]);
      if (delta === undefined) return;
      // A loan opened ahead is live from now: `startsOnIso` goes with its first debt.
      tx.update(ref, { quantity: roundToCents(quantities.get(otherIds[index])! + delta), startsOnIso: FieldValue.delete(), updatedAt });
    });
    tx.update(anchor, {
      quantity: roundToCents(quantities.get(anchor.id)! + (plan.deltas.get(anchor.id) ?? 0)),
      scheduledEffects: later.length > 0 ? later : FieldValue.delete(),
      updatedAt,
    });
    return { applied: plan.applied, dropped: plan.dropped };
  });
}
