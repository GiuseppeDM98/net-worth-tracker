import type { AnalisiFirstScreen } from '@/lib/utils/analisiFirstScreen';

/** What `GET /api/analisi/summary` answers: Analisi's first screen on its default period, and how old it is. */
export type AnalisiSummaryPayload = AnalisiFirstScreen & {
  freshness: {
    source: 'materialized_summary' | 'live_recompute';
    computedAt: string;
    sourceVersion: number;
  };
};
