// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { wholeProgressPct } from '@/lib/utils/goalProgress';

describe('wholeProgressPct', () => {
  // Seen red on 2026-12-24 with `Math.round` alone: 19.985 € of 20.000 € read «100%».
  it('never says 100 while something is missing', () => {
    expect([99.925, 99.5, 99.4, 60, 0].map((pct) => wholeProgressPct(pct))).toEqual([99, 99, 99, 60, 0]);
  });

  it('says 100 on a goal reached, and more past it', () => {
    expect([100, 120.4].map((pct) => wholeProgressPct(pct))).toEqual([100, 120]);
  });

  it('is what the Obiettivi tile prints, and what its bar says to a screen reader', () => {
    const source = readFileSync('components/goals/tiles/ObiettiviTile.tsx', 'utf8');
    expect(source).toContain('wholeProgressPct(line.progressPct)');
    expect(source).toContain('aria-valuenow={wholeProgressPct(progress)}');
  });
});
