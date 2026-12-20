'use client';

/**
 * ALLOCAZIONE › CONSULENTE (2026-10-20) — «come imposto la mia allocazione?»
 *
 * Three views on one page, by what the account holds: the PATH (one question per screen,
 * «Indietro» always available, the draft kept on this browser, then the interview's rounds in the
 * same card, 2026-11-08), the RUN (the stages of
 * the two agents and, since 2026-11-19, the operating plan, persisted after each so a reload shows where it is), the REPORT read as a book
 * (the verdict on the cover, one page per section of the text and tile of figures, «Applica» last
 * with one checkbox per thing it writes; a page is an address, `?pagina=`, 2026-11-08). Not a tile grid: like the Assistente, the content is
 * a conversation — here a form — so the page is one column at 720px (900px at 1440, the path's rail beside the card) and nothing is composed,
 * lifted or remembered below `desktop:` (DESIGN.md → The Conversation-Is-Content Rule).
 *
 * No component computes a figure or writes a sentence: the reducer and the plans are
 * `lib/utils/allocationAdvice{Draft,Apply}.ts`, the words `allocationAdviceNarrative.ts`.
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useAuth } from '@/contexts/AuthContext';
import { useActiveAccount } from '@/contexts/ActiveAccountContext';
import { useDemoMode } from '@/lib/hooks/useDemoMode';
import { useAssets } from '@/lib/hooks/useAssets';
import { useSettings } from '@/lib/hooks/useSettings';
import { useGoalData } from '@/lib/hooks/useGoalData';
import { useAllocationAdvice } from '@/lib/hooks/useAllocationAdvice';
import { composeReadState } from '@/lib/utils/readState';
import { describeReadFailure } from '@/lib/utils/statesNarrative';
import { PageContainer } from '@/components/layout/PageContainer';
import { PageHeader } from '@/components/layout/PageHeader';
import { ErrorNotice } from '@/components/ui/error-notice';
import { EmptyState } from '@/components/ui/empty-state';
import { TileGridSkeleton } from '@/components/ui/tile-grid-skeleton';
import { Button } from '@/components/ui/button';
import type { TileSkeletonCell } from '@/lib/utils/tileGridSkeleton';
import { pageShowsReport, redoAtOfReviewLink } from '@/lib/utils/allocationAdviceDocument';
import { clearStoredDraft } from '@/lib/utils/allocationAdviceDraft';
import { bookPageUrl } from '@/lib/utils/allocationAdviceBook';
import { ConsulenteWizard } from './ConsulenteWizard';
import { useConsulenteRun } from './useConsulenteRun';
import { ConsulenteReport } from './ConsulenteReport';

interface ConsulenteClientProps {
  /** Whether the server holds an Anthropic key: without it the path can be read but not run. */
  configured: boolean;
  /** Open on the screens over the last document, as «Rifai il percorso» would (`?rivedi=1`). */
  startFresh?: boolean;
}

/** One tall cell: the path's card. */
const SKELETON_CELLS: TileSkeletonCell[] = [{ span: 12, rows: 2 }];

/**
 * One life per ACCOUNT (2026-12-19): kept across a switch, the path wrote the first account's answers into the
 * second one's draft, and «Riprova» ran on the second with them (doc/guide/account-condiviso-demo.md).
 */
export function ConsulenteClient(props: ConsulenteClientProps) {
  const { ownerId } = useActiveAccount();
  // The clock is read once, when the page opens: a render must not read it (react-hooks/purity). Here, above the
  // key: a run started before a switch is still newer than the opening when its account comes back.
  const [openedAt] = useState(() => Date.now());
  // The address asks for the account it was opened on: another one opens on its own report, at its cover.
  const [openedFor, setOpenedFor] = useState(ownerId);
  if (openedFor === undefined && ownerId !== undefined) setOpenedFor(ownerId);
  const isOpenedFor = ownerId === openedFor;
  // «Back» renders this page with the parameters it was first opened by; the address has lost `rivedi` by then, and `pagina` has moved on.
  const searchParams = useSearchParams();
  const [isReview] = useState(() => props.startFresh === true && searchParams.has('rivedi'));
  // The book's page asked by the address.
  const [askedPage] = useState(() => searchParams.get('pagina'));
  const [replaced, setReplaced] = useState<{ updatedAt: number | null } | null>(null);
  // The first run from the review link alone: a retry finds the run's own document.
  const onReviewRun = useCallback((updatedAt: number | null) => setReplaced((current) => current ?? { updatedAt }), []);
  // Off the address at the switch: a reload opens on the account last chosen, and would read them as asked for it.
  const lastOwnerId = useRef(ownerId);
  useEffect(() => {
    const isSwitch = lastOwnerId.current !== undefined && lastOwnerId.current !== ownerId;
    lastOwnerId.current = ownerId;
    if (!isSwitch) return;
    const url = new URL(window.location.href);
    if (!url.searchParams.has('rivedi') && !url.searchParams.has('pagina')) return;
    url.searchParams.delete('rivedi');
    url.searchParams.delete('pagina');
    window.history.replaceState(null, '', url);
  }, [ownerId]);
  return (
    <ConsulenteForAccount
      key={ownerId}
      {...props}
      startFresh={isOpenedFor && isReview}
      initialPage={isOpenedFor ? askedPage : null}
      openedAt={openedAt}
      replaced={replaced}
      onReviewRun={onReviewRun}
    />
  );
}

interface ConsulenteForAccountProps extends ConsulenteClientProps {
  initialPage: string | null;
  openedAt: number;
  /** The document the first run from the review link took the place of; null while none has started. */
  replaced: { updatedAt: number | null } | null;
  onReviewRun: (updatedAt: number | null) => void;
}

function ConsulenteForAccount({ configured, startFresh = false, initialPage, openedAt, replaced, onReviewRun }: ConsulenteForAccountProps) {
  const { user } = useAuth();
  const { ownerId } = useActiveAccount();
  const isDemo = useDemoMode();
  const settingsQuery = useSettings(ownerId);
  const assetsQuery = useAssets(ownerId);
  const goalsQuery = useGoalData(ownerId);
  const adviceQuery = useAllocationAdvice(ownerId, { enabled: !!ownerId && !isDemo, refetchOnMount: 'always' });

  // «Rifai il percorso» from a finished report: the wizard opens over the stored document,
  // which stays until a new run replaces it.
  const [redo, setRedo] = useState<{ documentUpdatedAt: number } | null>(null);
  // The book's page, by id and for ONE document (2026-11-08): it survives the running view and a
  // revision (same `createdAt`); a document newer than the page's opening opens on its cover.
  const [bookPage, setBookPage] = useState<{ id: string; createdAt: number } | null>(null);
  // The run's state lives HERE, not in the wizard: while a run started on this page is going
  // (or failed), the page keeps the run's screen even though the document is already `running`
  // and the query rereads it after every stage (pageShowsReport). A finished run clears the draft.
  const onFinished = useCallback(() => clearStoredDraft(typeof window !== 'undefined' ? window.localStorage : null, ownerId ?? ''), [ownerId]);
  const run = useConsulenteRun(ownerId ?? '', onFinished);
  // Once a run starts here, the review link has done its work: a reload must show the run, not hide it again.
  const runStarted = run.state.kind === 'running';
  const updatedAtNow = adviceQuery.data?.updatedAt.getTime() ?? null;
  useEffect(() => {
    if (!runStarted) return;
    if (startFresh) onReviewRun(updatedAtNow);
    const url = new URL(window.location.href);
    if (!url.searchParams.has('rivedi')) return;
    url.searchParams.delete('rivedi');
    window.history.replaceState(null, '', url);
  }, [runStarted, startFresh, updatedAtNow, onReviewRun]);

  const { loading, loadFailed } = composeReadState([settingsQuery, assetsQuery, goalsQuery, adviceQuery]);

  const header = (
    <PageHeader
      emblem="allocazione"
      label="Pianificazione"
      title="Consulente"
      description="Imposta la tua allocazione con due agenti: uno propone, l'altro cerca gli strumenti."
      actions={
        <Button asChild variant="outline" className="hidden h-8 px-2.5 text-xs desktop:inline-flex">
          <Link href="/dashboard/allocation">Torna all&apos;Allocazione</Link>
        </Button>
      }
    />
  );

  if (!user || !ownerId) {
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
        <EmptyState message="Il Consulente non è disponibile nell'account demo: scrive le impostazioni, e quelle del demo sono di tutti." />
      </PageContainer>
    );
  }

  if (loading) {
    return (
      <PageContainer>
        {header}
        <TileGridSkeleton cells={SKELETON_CELLS} />
      </PageContainer>
    );
  }

  if (loadFailed) {
    return (
      <PageContainer>
        {header}
        <ErrorNotice
          className="max-w-[920px]"
          onRetry={() => {
            void settingsQuery.refetch();
            void assetsQuery.refetch();
            void goalsQuery.refetch();
            void adviceQuery.refetch();
          }}
          notice={describeReadFailure({
            consequence: 'Strumenti, impostazioni, obiettivi o l\'ultimo percorso non sono stati letti: senza di essi il percorso non può partire.',
            untouched: 'Nulla è stato scritto.',
            canRetry: true,
          })}
        />
      </PageContainer>
    );
  }

  const assets = assetsQuery.data ?? [];
  const settings = settingsQuery.data ?? null;
  const goalData = goalsQuery.data ?? null;
  const advice = adviceQuery.data ?? null;
  const showReport = pageShowsReport({
    document: advice,
    // «Rifai» pressed here, or asked by the link: the document on screen at open is hidden; a newer one shows.
    redoAt: redo?.documentUpdatedAt ?? (startFresh ? redoAtOfReviewLink(advice, openedAt, replaced) : null),
    openedAt,
    runActive: run.state.kind === 'running' || run.state.kind === 'failed',
  });
  const created = advice?.createdAt.getTime() ?? 0;

  return (
    <PageContainer>
      {header}
      {showReport && advice !== null ? (
        <ConsulenteReport
          ownerId={ownerId}
          document={advice}
          assets={assets}
          goalData={goalData}
          pageId={bookPage?.createdAt === created ? bookPage.id : created <= openedAt && !startFresh ? initialPage : null}
          onPageChange={(id) => setBookPage({ id, createdAt: created })}
          onRedo={() => {
            setRedo({ documentUpdatedAt: advice.updatedAt.getTime() });
            setBookPage(null);
            window.history.replaceState(null, '', bookPageUrl(window.location.pathname, window.location.search, null));
          }}
          // A path cut or failed before its report (2026-12-08): the run's screen takes the page again, from that stage.
          onResume={(from) => run.start(advice.answers, from, advice.interview ?? null)}
        />
      ) : (
        <ConsulenteWizard ownerId={ownerId} configured={configured} settings={settings} goalData={goalData} assets={assets} lastDocument={advice} run={run} />
      )}
    </PageContainer>
  );
}
