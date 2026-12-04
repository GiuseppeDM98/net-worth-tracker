/**
 * Effects on assets that wait for a day (owner, 2026-12-04) — the part of a Compravendita dated
 * ahead that is no row: a loan's debt, the principal on the house, a mortgage's excess on the
 * account, a sale's revaluation, a loan closed with the price.
 *
 * Rows wait in calendar by `balancePending`; these wait on the PROPERTY's own document
 * (`Asset.scheduledEffects`), each a set of signed deltas on `quantity` that land together on
 * their Italian day (`lib/server/scheduledAssetEffects.ts`, called beside the rows' settlement).
 * On the property and not in a collection of its own: it is read, mirrored, shared and deleted
 * with the house — deleting the house cancels what was waiting on it.
 *
 * An effect lands WHOLE or not at all: if one of the assets it moves or `requires` is gone (the
 * loan deleted before the day), nothing of it is applied — a house must not rise by a mortgage
 * that no longer exists.
 */

import { roundToCents } from '@/lib/utils/cents';
import type { ScheduledAssetEffect } from '@/types/assets';

export type { ScheduledAssetDelta, ScheduledAssetEffect } from '@/types/assets';

/** An effect read from a document: anything else stored under the field is dropped. */
export function readScheduledEffects(value: unknown): ScheduledAssetEffect[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((entry): ScheduledAssetEffect[] => {
    if (!entry || typeof entry !== 'object') return [];
    const { dateIso, deltas, requires } = entry as Partial<ScheduledAssetEffect>;
    if (typeof dateIso !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(dateIso) || !Array.isArray(deltas)) return [];
    const clean = deltas.filter((delta) => delta && typeof delta.assetId === 'string' && delta.assetId !== '' && Number.isFinite(delta.signedDelta));
    return [{ dateIso, deltas: clean.map((delta) => ({ assetId: delta.assetId, signedDelta: delta.signedDelta })), ...(Array.isArray(requires) ? { requires: requires.filter((id) => typeof id === 'string') } : {}) }];
  });
}

/** The effects whose day has come, and the ones still waiting. */
export function splitDueEffects(effects: readonly ScheduledAssetEffect[], todayIso: string): { due: ScheduledAssetEffect[]; later: ScheduledAssetEffect[] } {
  return { due: effects.filter((effect) => effect.dateIso <= todayIso), later: effects.filter((effect) => effect.dateIso > todayIso) };
}

/** Every asset an effect needs alive: the ones it moves and the ones it requires. */
export function assetsOfEffect(effect: ScheduledAssetEffect): string[] {
  return [...new Set([...effect.deltas.map((delta) => delta.assetId), ...(effect.requires ?? [])])];
}

/**
 * What the due effects add to each asset, given the assets that still exist: an effect missing one
 * of its assets contributes nothing (`dropped` counts them). Deltas are netted per asset, in cents.
 */
export function planDueEffects(due: readonly ScheduledAssetEffect[], existing: ReadonlySet<string>): { deltas: Map<string, number>; applied: number; dropped: number } {
  const deltas = new Map<string, number>();
  let applied = 0;
  let dropped = 0;
  for (const effect of due) {
    if (!assetsOfEffect(effect).every((id) => existing.has(id))) {
      dropped += 1;
      continue;
    }
    applied += 1;
    for (const delta of effect.deltas) deltas.set(delta.assetId, roundToCents((deltas.get(delta.assetId) ?? 0) + delta.signedDelta));
  }
  return { deltas, applied, dropped };
}
