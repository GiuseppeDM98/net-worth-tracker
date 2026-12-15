'use client';

import { useEffect, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { queryKeys } from '@/lib/query/queryKeys';
import { useAssetLedgerMeta } from '@/lib/hooks/useAssetLedgerMeta';
import { migrateAssetLedger } from '@/lib/services/assetTransactionService';

/**
 * The trade ledger's meta document, created the first time a host that records instruments meets an
 * owner without one (the idempotent one-shot migration). Until 2026-12 the effect lived in Patrimonio
 * alone, so an instrument created from another page before the first visit there took the classic
 * create and never had an opening trade.
 *
 * `canMigrate` false reads the meta and never migrates: the demo, whose ledger is the seed's and whose
 * writes the server refuses (owner, 2026-12-15 — Patrimonio has skipped the demo since 2026-12-07).
 *
 * `settling` is true from the first read until the meta exists or the migration has failed: a host
 * that must not create a ledger instrument without a meta waits on it. On a failure the host degrades
 * as Patrimonio always has — no ledger, the classic create.
 */
export function useEnsureAssetLedger(ownerId: string | undefined, canMigrate = true) {
  const queryClient = useQueryClient();
  const metaQuery = useAssetLedgerMeta(ownerId);
  const { data: ledgerMeta, isLoading, isError } = metaQuery;
  // Keyed by owner, so switching account re-arms it.
  const attemptedRef = useRef<string | null>(null);
  const [failedFor, setFailedFor] = useState<string | null>(null);

  useEffect(() => {
    if (!ownerId || !canMigrate || isLoading) return;
    if (ledgerMeta !== null) return;
    if (attemptedRef.current === ownerId) return;
    attemptedRef.current = ownerId;

    migrateAssetLedger(ownerId)
      .then(() => {
        queryClient.invalidateQueries({ queryKey: queryKeys.assetTransactions.meta(ownerId) });
        queryClient.invalidateQueries({ queryKey: queryKeys.assets.all(ownerId) });
      })
      .catch((error) => {
        console.error('[useEnsureAssetLedger] Ledger migration failed:', error);
        setFailedFor(ownerId);
      });
  }, [ownerId, canMigrate, isLoading, ledgerMeta, queryClient]);

  const migrationFailed = failedFor !== null && failedFor === ownerId;
  const settling = !!ownerId && canMigrate && !isError && !migrationFailed && !ledgerMeta;
  return { ledgerMeta, isLoading, isError, settling };
}
