'use client';

import { useEffect } from 'react';
import { useIsFetching, useIsRestoring } from '@tanstack/react-query';
import { useAuth } from '@/contexts/AuthContext';
import {
  isShellPrefetchReady,
  markShellPrefetchReady,
  SHELL_PREFETCH_MAX_WAIT_MS,
  SHELL_PREFETCH_QUIET_MS,
} from '@/lib/utils/shellPrefetch';

/**
 * Tells the shell's links when the page's reads are over (lib/utils/shellPrefetch.ts). It reads React
 * Query, so no page declares anything: signed in, the cache restored and no query fetching for one
 * second, or twenty seconds after the page was let through. A read made outside React Query is not seen,
 * and a query paused for want of a network counts as quiet.
 */
export function ShellPrefetchGate() {
  const { user, loading } = useAuth();
  const isRestoring = useIsRestoring();
  const fetching = useIsFetching();
  const open = !loading && !!user && !isRestoring;
  const quiet = open && fetching === 0;

  // The quiet second: any query that starts fetching begins it again.
  useEffect(() => {
    if (!quiet || isShellPrefetchReady()) return;
    const id = window.setTimeout(markShellPrefetchReady, SHELL_PREFETCH_QUIET_MS);
    return () => window.clearTimeout(id);
  }, [quiet]);

  // The ceiling, from the moment the page is let through.
  useEffect(() => {
    if (!open || isShellPrefetchReady()) return;
    const id = window.setTimeout(markShellPrefetchReady, SHELL_PREFETCH_MAX_WAIT_MS);
    return () => window.clearTimeout(id);
  }, [open]);

  return null;
}
