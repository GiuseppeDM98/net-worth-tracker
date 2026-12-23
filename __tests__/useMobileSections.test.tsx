/**
 * lib/hooks/useMobileSections.ts (2026-12-23): «Il perché» is the visit's state — never written, never read back —
 * beside rows that are remembered. The pure half is `__tests__/mobileSections.test.ts`.
 *
 * Seen red with the rest put back among the rows of the memory (`restId` in `rowIds`, `collapse(restId)` from the
 * rows' cache): the tap wrote `["perche"]`, the remount found it open; with `chosen.delete(restId)` removed the
 * old memory of it survived a row's write.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook } from '@testing-library/react';

vi.mock('@/lib/hooks/useCompactLayout', () => ({ useCompactLayout: () => true }));

import { useMobileSections } from '@/lib/hooks/useMobileSections';
import { VERDICT_REST_SECTION } from '@/lib/utils/mobileSections';

const ROWS = [
  { id: 'row-a', eyebrow: 'A' },
  { id: 'row-b', eyebrow: 'B' },
];
const KEY = 'mobile-sections:prova';
const mount = () => renderHook(() => useMobileSections({ route: 'prova', sections: ROWS }));
const stored = () => localStorage.getItem(KEY);

beforeEach(() => localStorage.clear());

describe('useMobileSections — «Il perché» for the visit', () => {
  it('opens and closes it without writing, and without a new object for the rows', () => {
    const { result } = mount();
    const row = result.current.collapse('row-a');
    const closed = result.current.collapse(VERDICT_REST_SECTION);
    expect(closed?.open).toBe(false);

    act(() => closed!.onOpenChange(true));
    expect(result.current.collapse(VERDICT_REST_SECTION)?.open).toBe(true);
    expect(stored()).toBeNull();
    expect(result.current.collapse('row-a')).toBe(row);

    act(() => result.current.collapse(VERDICT_REST_SECTION)!.onOpenChange(false));
    expect(result.current.collapse(VERDICT_REST_SECTION)?.open).toBe(false);
    expect(stored()).toBeNull();
  });

  it('answers the same object for the rest while a row is tapped', () => {
    const { result } = mount();
    act(() => result.current.collapse(VERDICT_REST_SECTION)!.onOpenChange(true));
    const rest = result.current.collapse(VERDICT_REST_SECTION);
    act(() => result.current.collapse('row-a')!.onOpenChange(true));
    expect(result.current.collapse('row-a')?.open).toBe(true);
    expect(result.current.collapse(VERDICT_REST_SECTION)).toBe(rest);
  });

  it('finds it closed at the next visit', () => {
    const first = mount();
    act(() => first.result.current.collapse(VERDICT_REST_SECTION)!.onOpenChange(true));
    first.unmount();
    expect(mount().result.current.collapse(VERDICT_REST_SECTION)?.open).toBe(false);
  });

  it('ignores one remembered before 2026-12, and forgets it at the first write of a row', () => {
    localStorage.setItem(KEY, '["perche","row-a"]');
    const { result } = mount();
    expect(result.current.collapse(VERDICT_REST_SECTION)?.open).toBe(false);
    expect(result.current.collapse('row-a')?.open).toBe(true);

    act(() => result.current.collapse('row-b')!.onOpenChange(true));
    expect(stored()).toBe('["row-a","row-b"]');
  });

  // Budget, Dividendi, Centri di Costo (owner, 2026-12-23). Seen red with `restOnPhoneOnly` ignored.
  it('gives a rest only a phone cuts no disclosure from 768, the rows unchanged', () => {
    const at = (width: number) => {
      vi.stubGlobal('matchMedia', (query: string) => ({ matches: query === '(width < 768px)' && width < 768, addEventListener: () => {}, removeEventListener: () => {} }));
      const { result } = renderHook(() => useMobileSections({ route: 'prova', sections: ROWS, restOnPhoneOnly: true }));
      return result.current;
    };
    try {
      expect(at(390).collapse(VERDICT_REST_SECTION)?.open).toBe(false);
      expect(at(768).collapse(VERDICT_REST_SECTION)).toBeUndefined();
      expect(at(768).collapse('row-a')?.open).toBe(false);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('leaves it as it is under «Apri tutte» and «Chiudi tutte», which write the rows only', () => {
    localStorage.setItem(KEY, '["perche"]');
    const { result } = mount();
    act(() => result.current.collapse(VERDICT_REST_SECTION)!.onOpenChange(true));

    act(() => result.current.setAll(true));
    expect(stored()).toBe('["row-a","row-b"]');
    expect(result.current.allOpen).toBe(true);
    expect(result.current.collapse(VERDICT_REST_SECTION)?.open).toBe(true);

    act(() => result.current.setAll(false));
    expect(stored()).toBe('[]');
    expect(result.current.collapse(VERDICT_REST_SECTION)?.open).toBe(true);
  });
});
