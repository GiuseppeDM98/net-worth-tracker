/**
 * Which lists on screen are there because the last reread got no answer, and since when they date.
 *
 * To React Query such a reread is a success (`keepHeldList` hands back what the page held), so its result cannot say it;
 * the header has to (doc/guide/stati.md § The fourth reading). Keyed by the DATA itself: it is what a page has in hand,
 * and it leaves with the list. A list read again with nothing changed keeps its object, so an answer takes the mark off.
 */
const heldSince = new WeakMap<object, number>();

const isObject = (data: unknown): data is object => typeof data === 'object' && data !== null;

export function markUnanswered(data: unknown, readAt: number): void {
  if (isObject(data)) heldSince.set(data, readAt);
}

export function clearUnanswered(data: unknown): void {
  if (isObject(data)) heldSince.delete(data);
}

/** When the list on screen was read, if its last reread went unanswered (ms since epoch). */
export function unansweredSince(data: unknown): number | undefined {
  return isObject(data) ? heldSince.get(data) : undefined;
}
