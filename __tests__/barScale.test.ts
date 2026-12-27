/** The scale of the in-tile bars: zero on the bottom edge, or above it as soon as one value is below zero. */
import { describe, expect, it } from 'vitest';
import { buildBarScale } from '@/lib/utils/barScale';

describe('buildBarScale', () => {
  it('should keep zero on the bottom edge and give the tallest bar the height less the head-room', () => {
    const { zeroY, barOf } = buildBarScale([50, 100, 0], 180, 6);
    expect(zeroY).toBe(180);
    expect(barOf(100)).toEqual({ y: 6, height: 174 });
    expect(barOf(50)).toEqual({ y: 93, height: 87 });
    expect(barOf(0)).toEqual({ y: 180, height: 0 });
  });

  it('should raise zero for a value below it, one unit for both sides', () => {
    const { zeroY, yOf, barOf } = buildBarScale([300, -100], 120, 10);
    expect(zeroY).toBe(85);
    expect(barOf(300)).toEqual({ y: 10, height: 75 });
    expect(barOf(-100)).toEqual({ y: 85, height: 25 });
    expect(yOf(-100)).toBe(110);
  });

  it('should hang every bar from the top when nothing is above zero', () => {
    const { zeroY, barOf } = buildBarScale([-50, -100], 120, 10);
    expect(zeroY).toBe(10);
    expect(barOf(-100)).toEqual({ y: 10, height: 100 });
  });

  it('should not divide by zero without values, or with zeros alone', () => {
    expect(buildBarScale([], 180, 6).barOf(0)).toEqual({ y: 180, height: 0 });
    expect(buildBarScale([0, 0], 180, 6).zeroY).toBe(180);
  });
});
