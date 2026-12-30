import {
  DASHBOARD_OVERVIEW_SOURCE_VERSION,
  DASHBOARD_OVERVIEW_SUMMARY_COLLECTION,
  DASHBOARD_OVERVIEW_SUMMARY_TTL_MS,
} from '@/lib/services/dashboardOverviewConstants';

/** A materialised summary the server keeps for one page of one owner (doc id = owner uid). */
export interface PageSummaryKind {
  /** Firestore collection, Admin only. A new one is added to scripts/mirrorCollections.ts too. */
  collection: string;
  /** Bumped whenever the stored payload's shape or the meaning of a figure changes. */
  sourceVersion: number;
  /** The safety net for an input no invalidation sees. */
  ttlMs: number;
  /** For the logs. */
  label: string;
}

export const OVERVIEW_SUMMARY_KIND: PageSummaryKind = {
  collection: DASHBOARD_OVERVIEW_SUMMARY_COLLECTION,
  sourceVersion: DASHBOARD_OVERVIEW_SOURCE_VERSION,
  ttlMs: DASHBOARD_OVERVIEW_SUMMARY_TTL_MS,
  label: 'dashboardOverviewService',
};

/**
 * 1 (2026-12): the first screen of Storico — header line, verdict, strip, Evoluzione. The payload holds
 * finished sentences: a changed word of the verdict or of a strip cell is a bump too.
 */
export const STORICO_SUMMARY_SOURCE_VERSION = 1;

export const STORICO_SUMMARY_KIND: PageSummaryKind = {
  collection: 'storicoSummaries',
  sourceVersion: STORICO_SUMMARY_SOURCE_VERSION,
  ttlMs: DASHBOARD_OVERVIEW_SUMMARY_TTL_MS,
  label: 'storicoSummaryService',
};

/**
 * 1 (2026-12): the first screen of Analisi on its default period — verdict, strip, calendar line, «Dove
 * vanno i soldi». Finished sentences here too: a changed word is a bump.
 */
export const ANALISI_SUMMARY_SOURCE_VERSION = 1;

export const ANALISI_SUMMARY_KIND: PageSummaryKind = {
  collection: 'analisiSummaries',
  sourceVersion: ANALISI_SUMMARY_SOURCE_VERSION,
  ttlMs: DASHBOARD_OVERVIEW_SUMMARY_TTL_MS,
  label: 'analisiSummaryService',
};

/** Every summary an invalidation marks stale. A new page summary joins here — nowhere else. */
export const PAGE_SUMMARY_KINDS: readonly PageSummaryKind[] = [OVERVIEW_SUMMARY_KIND, STORICO_SUMMARY_KIND, ANALISI_SUMMARY_KIND];
