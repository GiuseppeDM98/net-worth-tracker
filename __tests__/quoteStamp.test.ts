/**
 * Tests for lib/utils/quoteStamp.ts — the quote a save in the instrument's form fetched, as the two
 * fields of the Asset document (2026-12-07). Invented figures.
 */
import { describe, expect, it } from 'vitest';

import { quoteStampFields } from '@/lib/utils/quoteStamp';

describe('quoteStampFields — the two fields of the document', () => {
  const REMOVE = Symbol('deleteField');

  it('a taken quote clears the mismatch and stores its time, or removes a time it does not have', () => {
    const quotedAt = new Date('2026-12-04T16:35:00.000Z');
    expect(quoteStampFields({ kind: 'taken', quotedAt }, REMOVE)).toEqual({ lastQuoteAt: quotedAt, quoteCurrencyMismatch: REMOVE });
    expect(quoteStampFields({ kind: 'taken', quotedAt: null }, REMOVE)).toEqual({ lastQuoteAt: REMOVE, quoteCurrencyMismatch: REMOVE });
  });

  it('a refused quote writes its currency and leaves the time of the price that stands', () => {
    expect(quoteStampFields({ kind: 'refused', quoted: 'USD' }, REMOVE)).toEqual({ quoteCurrencyMismatch: 'USD' });
  });

  it('a code changed with no quote fetched drops both: they were the old code’s', () => {
    expect(quoteStampFields({ kind: 'retargeted' }, REMOVE)).toEqual({ lastQuoteAt: REMOVE, quoteCurrencyMismatch: REMOVE });
  });

  it('on a create there is nothing to remove: the writer passes undefined and strips it', () => {
    expect(quoteStampFields({ kind: 'refused', quoted: 'USD' }, undefined)).toEqual({ quoteCurrencyMismatch: 'USD' });
    const quotedAt = new Date('2026-12-04T16:35:00.000Z');
    expect(quoteStampFields({ kind: 'taken', quotedAt }, undefined)).toEqual({ lastQuoteAt: quotedAt, quoteCurrencyMismatch: undefined });
  });

  it('nothing known, nothing written', () => {
    expect(quoteStampFields(null, REMOVE)).toEqual({});
    expect(quoteStampFields(undefined, REMOVE)).toEqual({});
  });
});
