/**
 * `useOpenedOnce` (components/ui/lazy-component.tsx): a dialog mounted closed today is rendered
 * behind it, so its chunk is not asked for before the first opening, and it stays mounted after.
 */
import { describe, expect, it } from 'vitest';
import { renderHook } from '@testing-library/react';
import { useOpenedOnce } from '@/components/ui/lazy-component';

describe('useOpenedOnce', () => {
  const renderOpen = (initial: boolean) => {
    const seen: boolean[] = [];
    const hook = renderHook(
      ({ open }) => {
        const value = useOpenedOnce(open);
        seen.push(value);
        return value;
      },
      { initialProps: { open: initial } },
    );
    return { ...hook, seen };
  };

  it('is false before the first opening', () => {
    expect(renderOpen(false).result.current).toBe(false);
  });

  it('is true in the very render that opens', () => {
    const { rerender, seen } = renderOpen(false);
    seen.length = 0;
    rerender({ open: true });
    expect(seen[0]).toBe(true);
  });

  it('stays true after it closes', () => {
    const { rerender, result } = renderOpen(false);
    rerender({ open: true });
    rerender({ open: false });
    expect(result.current).toBe(true);
  });

  it('is true for a host born open', () => {
    expect(renderOpen(true).result.current).toBe(true);
  });
});
