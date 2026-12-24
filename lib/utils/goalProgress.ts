/**
 * A goal's progress as the whole percentage the app prints: never 100 while something is missing, or
 * «100%» stands beside «In ritardo · mancano 15 €» (2026-12-24). As Storico's milestones, capped at 99.
 */
export function wholeProgressPct(progressPct: number): number {
  const whole = Math.round(progressPct);
  return progressPct < 100 ? Math.min(99, whole) : whole;
}
