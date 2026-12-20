/** The shared median (lib/utils/median.ts). Seen red with the lower middle returned on an even list, and without the guard on an empty one. */
import { describe, expect, it } from 'vitest';
import { median } from '@/lib/utils/median';

describe('median', () => {
  it('takes the middle of an odd list, whatever its order, and leaves the list as it was', () => {
    const values = [30, 10, 20];
    expect(median(values)).toBe(20);
    expect(values).toEqual([30, 10, 20]);
  });

  it('halves the two middles of an even list', () => {
    expect(median([40, 10, 30, 20])).toBe(25);
  });

  it('is the value of a list of one, and 0 for an empty list', () => {
    expect(median([7])).toBe(7);
    expect(median([])).toBe(0);
  });
});
