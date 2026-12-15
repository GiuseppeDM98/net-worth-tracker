'use client';

/**
 * PRIMI PASSI (2026-12-15) — «cosa mi manca per cominciare?»
 *
 * A path, not a tile grid (DESIGN.md → The Path-Scene Rule): one column at 720px, one card per screen.
 * The steps come from the overview payload's flags (`resolvePrimiPassi`), never tracked here; the page
 * reads what the doors need — the assets (the instrument created and never bought), the settings (the
 * 60/40 start) — and makes sure the trade ledger exists before an instrument can be created.
 *
 * A failed read, or flags the payload does not carry, is an error and never three steps «Da fare»
 * (DESIGN.md → The Absence-Has-Three-Names Rule): nothing would distinguish it from an empty account.
 */

import { useState } from 'react';
import Link from 'next/link';
import { useAuth } from '@/contexts/AuthContext';
import { useActiveAccount } from '@/contexts/ActiveAccountContext';
import { useDemoMode } from '@/lib/hooks/useDemoMode';
import { useDashboardOverview } from '@/lib/hooks/useDashboardOverview';
import { useAssets } from '@/lib/hooks/useAssets';
import { useSettings } from '@/lib/hooks/useSettings';
import { useEnsureAssetLedger } from '@/lib/hooks/useEnsureAssetLedger';
import { composeReadState } from '@/lib/utils/readState';
import { describeReadFailure } from '@/lib/utils/statesNarrative';
import { resolvePrimiPassi } from '@/lib/utils/primiPassi';
import { PRIMI_PASSI_DEMO, PRIMI_PASSI_DESCRIPTION, PRIMI_PASSI_TITLE } from '@/lib/utils/primiPassiNarrative';
import type { TileSkeletonCell } from '@/lib/utils/tileGridSkeleton';
import { PageContainer } from '@/components/layout/PageContainer';
import { PageHeader } from '@/components/layout/PageHeader';
import { ErrorNotice } from '@/components/ui/error-notice';
import { EmptyState } from '@/components/ui/empty-state';
import { TileGridSkeleton } from '@/components/ui/tile-grid-skeleton';
import { Button } from '@/components/ui/button';
import { PrimiPassiWizard } from './PrimiPassiWizard';

/** One tall cell: the path's card. */
const SKELETON_CELLS: TileSkeletonCell[] = [{ span: 12, rows: 2 }];

export function PrimiPassiClient() {
  const { user } = useAuth();
  const { ownerId } = useActiveAccount();
  const isDemo = useDemoMode();
  const overviewQuery = useDashboardOverview(ownerId);
  const assetsQuery = useAssets(ownerId);
  const settingsQuery = useSettings(ownerId);
  // The demo never migrates: its EmptyState renders before any door, and `undefined` keeps the hook idle.
  const { settling: ledgerSettling } = useEnsureAssetLedger(isDemo ? undefined : ownerId);
  // Read once, when the page opens: a render must not read the clock (react-hooks/purity).
  const [now] = useState(() => new Date());

  const { loading, loadFailed } = composeReadState([overviewQuery, assetsQuery, settingsQuery]);
  const passi = resolvePrimiPassi(overviewQuery.data?.flags);

  const header = (
    <PageHeader
      emblem="panoramica"
      label="Panoramica"
      title={PRIMI_PASSI_TITLE}
      description={PRIMI_PASSI_DESCRIPTION}
      actions={
        <Button asChild variant="outline" className="hidden h-8 px-2.5 text-xs desktop:inline-flex">
          <Link href="/dashboard">Torna alla Panoramica</Link>
        </Button>
      }
    />
  );

  if (!user || !ownerId || loading) {
    return (
      <PageContainer>
        {header}
        <TileGridSkeleton cells={SKELETON_CELLS} />
      </PageContainer>
    );
  }

  if (isDemo) {
    return (
      <PageContainer>
        {header}
        <EmptyState message={PRIMI_PASSI_DEMO} />
      </PageContainer>
    );
  }

  if (loadFailed || passi === null) {
    return (
      <PageContainer>
        {header}
        <ErrorNotice
          className="max-w-[920px]"
          onRetry={() => {
            void overviewQuery.refetch();
            void assetsQuery.refetch();
            void settingsQuery.refetch();
          }}
          notice={describeReadFailure({
            consequence: 'I dati dell\'account non sono stati letti: senza di essi non so quali passi mancano.',
            untouched: 'Nulla è stato scritto.',
            canRetry: true,
          })}
        />
      </PageContainer>
    );
  }

  return (
    <PageContainer>
      {header}
      <PrimiPassiWizard
        ownerId={ownerId}
        passi={passi}
        assets={assetsQuery.data ?? []}
        targets={settingsQuery.data?.targets ?? null}
        now={now}
        ledgerSettling={ledgerSettling}
      />
    </PageContainer>
  );
}
