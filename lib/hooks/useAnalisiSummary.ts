'use client';

import { useQuery } from '@tanstack/react-query';
import { queryKeys } from '@/lib/query/queryKeys';
import { authenticatedFetch } from '@/lib/utils/authFetch';
import type { AnalisiSummaryPayload } from '@/types/analisiSummary';

async function fetchAnalisiSummary(userId: string): Promise<AnalisiSummaryPayload> {
  const response = await authenticatedFetch(`/api/analisi/summary?userId=${encodeURIComponent(userId)}`);
  if (!response.ok) {
    throw new Error('Failed to fetch analisi summary');
  }
  return response.json() as Promise<AnalisiSummaryPayload>;
}

/**
 * Analisi's first screen as the server keeps it, asked only while the page's own reads are loading
 * (`enabled`). Not persisted, and a failure is no error of the page: without it the skeleton stays until
 * the reads land — hence no retry. Forgotten with the view that asked (`gcTime` 0): a row written on another page
 * marks the server's copy stale, not this answer.
 */
export function useAnalisiSummary(userId: string | undefined, enabled: boolean) {
  return useQuery({
    queryKey: queryKeys.analisi.summary(userId ?? ''),
    queryFn: () => fetchAnalisiSummary(userId as string),
    enabled: !!userId && enabled,
    staleTime: 60_000,
    gcTime: 0,
    retry: false,
  });
}
