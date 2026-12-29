import type { PrimiPassi, PrimoPassoId } from '@/lib/utils/primiPassi';

/**
 * The words of the Panoramica's «Primi passi» that the page's static code reads: the row's eyebrow, the
 * failed write's toast and the closed row's aside. A module of their own because `primiPassiNarrative.ts`,
 * which re-exports the eyebrow and the aside, carries every sentence of the path: imported by `overviewSummary.ts` it entered the
 * initial JS of the Panoramica and of the Assistente whole (2026-12-15, doc/guide/velocita.md).
 */

export const PRIMI_PASSI_EYEBROW = 'Primi passi';
export const PRIMI_PASSI_HIDE_FAILED = 'Errore nel nascondere i primi passi';

const NEXT_OBJECT: Record<PrimoPassoId, string> = {
  strumento: 'il primo strumento',
  voce: 'la prima voce',
  snapshot: 'il primo snapshot',
};

/**
 * The closed row's aside (The Closed-Row Rule: words, no count). Empty when nothing is left. With
 * instruments created and none bought the next thing is the purchase, not the instrument.
 */
export function describePrimiPassiAside(passi: PrimiPassi): string {
  if (!passi.next) return '';
  const createdNotBought = passi.next === 'strumento' && passi.steps[0].state === 'created-not-bought';
  return `Prossimo: ${createdNotBought ? 'il primo acquisto' : NEXT_OBJECT[passi.next]}`;
}
