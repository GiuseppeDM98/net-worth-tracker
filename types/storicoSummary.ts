import type { StoricoFirstScreen } from '@/lib/utils/storicoFirstScreen';

/** What `GET /api/history/summary` answers: Storico's first screen and how old it is. */
export type StoricoSummaryPayload = StoricoFirstScreen & {
  freshness: {
    source: 'materialized_summary' | 'live_recompute';
    computedAt: string;
    sourceVersion: number;
  };
};
