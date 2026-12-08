/**
 * The quote a save in the instrument's form fetched, as fields of the Asset document (2026-12-07).
 *
 * A module of its own, apart from `quoteFreshness.ts`, because `assetService` writes these fields and
 * `assetService` is in the chunk every page loads: the reading of the warning (`resolveQuoteWarning`,
 * `resolveQuoteStamp`) is Patrimonio's alone and stays out of it (doc/guide/velocita.md § Registro).
 */

/**
 * What a save in the instrument's form knows of the quote it fetched (review of 2026-12-07). The row's
 * warning reads two fields that only the daily job wrote: a ticker corrected in the form went on saying
 * «quota in USD», and a price fetched there kept the time of the price before it, until the night's run.
 */
export type QuoteStamp =
  /** The price was taken: the mark goes, the time is the market's — or none, and the old one goes too. */
  | { kind: 'taken'; quotedAt: Date | null }
  /** The quote came in another currency than the instrument's: no price was taken. */
  | { kind: 'refused'; quoted: string }
  /**
   * The ticker or the ISIN changed and no quote was fetched (an edit keeps the price in its field): the
   * mark and the time were the OLD code's, and say nothing of the new one. Both go; the next quote speaks.
   */
  | { kind: 'retargeted' };

/** The stamp as fields of the Asset document; `remove` is the writer's own sentinel (`deleteField()`). */
export function quoteStampFields<T>(stamp: QuoteStamp | null | undefined, remove: T): Record<string, Date | string | T> {
  if (!stamp) return {};
  if (stamp.kind === 'refused') return { quoteCurrencyMismatch: stamp.quoted };
  if (stamp.kind === 'retargeted') return { lastQuoteAt: remove, quoteCurrencyMismatch: remove };
  return { lastQuoteAt: stamp.quotedAt ?? remove, quoteCurrencyMismatch: remove };
}
