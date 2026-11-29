/**
 * Tests for lib/utils/assetsTabs.ts — which of Patrimonio's two tabs a `?tab=` value opens.
 */

import { describe, expect, it } from 'vitest';
import { getInitialTab } from '@/lib/utils/assetsTabs';

describe('getInitialTab (D1)', () => {
  it('should open «Andamento» for its own id', () => {
    expect(getInitialTab('andamento')).toBe('andamento');
  });

  it('should open «Posizioni» without a value and for an unknown one', () => {
    expect(getInitialTab(null)).toBe('posizioni');
    expect(getInitialTab('accumulo')).toBe('posizioni');
    expect(getInitialTab('')).toBe('posizioni');
  });
});
