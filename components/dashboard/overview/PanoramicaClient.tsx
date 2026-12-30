'use client';

import { createContext, useContext, useEffect, useState, useSyncExternalStore, type ReactNode } from 'react';
import { useIsRestoring, useQueryClient } from '@tanstack/react-query';
import { AuthWaitFallback } from '@/components/layout/AuthWaitFallback';
import { PanoramicaPage, PanoramicaSeedStage } from '@/components/dashboard/overview/PanoramicaPage';
import { useActiveAccount } from '@/contexts/ActiveAccountContext';
import { useAuth } from '@/contexts/AuthContext';
import { queryKeys } from '@/lib/query/queryKeys';
import { resolveSeedStage, shouldWriteSeed, type PanoramicaSeed } from '@/lib/utils/panoramicaSeed';
import type { DashboardOverviewPayload } from '@/types/dashboardOverview';

/**
 * The Panoramica's own gate, in place of `ProtectedRoute`'s (doc/guide/panoramica.md § The figures in the HTML), in two parts:
 *
 * - `PanoramicaGate`, in the route group's layout, owns THE page. The layout outlives the exchange between `loading.tsx` and
 *   the server's answer, so the page is mounted once: a count that has run does not run again, a dialog stays open.
 * - `PanoramicaSeedCarrier`, in the page and in `loading.tsx`, brings what the server read. Before the page is there it draws
 *   the server's figures, or the wait; after, it draws an empty box and hands the payload to the query cache.
 */

/** The seed on screen that has not been through the query cache yet, and the last server render that has. */
interface Handover {
  waiting: PanoramicaSeed | null;
  renderedAt: number;
}

/** On the server, and through the hydration, nothing has been handed over. */
const NOTHING: Handover = { waiting: null, renderedAt: 0 };

/**
 * Of the document and not of a component: the carrier is below the gate that reads it, and «back» mounts the router's kept
 * copy of the page, seed and all, which must not be written a second time (`shouldWriteSeed`).
 */
const handover = {
  current: NOTHING,
  listeners: new Set<() => void>(),
  read: () => handover.current,
  readOnServer: () => NOTHING,
  subscribe(listener: () => void) {
    handover.listeners.add(listener);
    return () => {
      handover.listeners.delete(listener);
    };
  },
  update(next: Partial<Handover>) {
    handover.current = { ...handover.current, ...next };
    handover.listeners.forEach((listener) => listener());
  },
};

const PageIsShownContext = createContext(false);

const loadServerSession = () => import('@/lib/utils/serverSessionClient');

/** Who the SDK says is here, and whether a page may mount for them: what `ProtectedRoute` waits for. */
function useReader() {
  const { user, loading } = useAuth();
  const { ownerId } = useActiveAccount();
  const isRestoring = useIsRestoring();
  return {
    authSettled: !loading,
    viewerUid: user?.uid ?? null,
    ownerId: ownerId ?? null,
    gateOpen: !loading && !isRestoring && !!user,
  };
}

export function PanoramicaGate({ children }: { children: ReactNode }) {
  const reader = useReader();
  const { waiting, renderedAt } = useSyncExternalStore(handover.subscribe, handover.read, handover.readOnServer);
  const [hasShownPage, setHasShownPage] = useState(false);
  const seeded = !!waiting && renderedAt >= waiting.renderedAt;
  const isPageShown = resolveSeedStage({ ...reader, seed: waiting, seeded, hasShownPage }) === 'page';
  if (isPageShown && !hasShownPage) setHasShownPage(true);

  return (
    <PageIsShownContext value={isPageShown}>
      {/* First, though beside the page it is an empty box: the router scrolls to the top of what the ROUTE draws. */}
      {children}
      {/* Read as the page mounts: a seed that lands on a page already there changes neither. */}
      {isPageShown && <PanoramicaPage fromStage={seeded} openedAt={seeded ? waiting.renderedAt : undefined} />}
    </PageIsShownContext>
  );
}

/** @param seed - what the server read for this browser, `null` from `loading.tsx` and for anyone it does not recognise */
export function PanoramicaSeedCarrier({ seed }: { seed: PanoramicaSeed | null }) {
  const isPageShown = useContext(PageIsShownContext);
  const { authSettled, viewerUid, ownerId, gateOpen } = useReader();
  const queryClient = useQueryClient();

  // The gate must know there is a seed on screen before it opens, or the page would mount before the payload is in the cache.
  useEffect(() => {
    if (!seed) return;
    handover.update({ waiting: seed });
    return () => handover.update({ waiting: null });
  }, [seed]);

  // On a document the payload enters the cache BEFORE the page mounts: the page finds it fresh and asks for nothing.
  // No `updatedAt` for the write: the browser's clock dates it, so a server clock ahead cannot keep it fresh for longer.
  useEffect(() => {
    if (!seed || !gateOpen) return;
    if (viewerUid === seed.viewerUid && ownerId === seed.ownerId) {
      const key = queryKeys.dashboard.overview(seed.ownerId);
      const cached = queryClient.getQueryData<DashboardOverviewPayload>(key);
      if (shouldWriteSeed(seed, cached?.freshness.updatedAt, handover.current.renderedAt)) queryClient.setQueryData(key, seed.overview);
    }
    // Of another account it is spent all the same: a switch to that one, later, would write its old figures as fresh.
    handover.update({ renderedAt: Math.max(handover.current.renderedAt, seed.renderedAt) });
  }, [seed, gateOpen, viewerUid, ownerId, queryClient]);

  // The server rendered for a browser the SDK has no user in: its session goes at once. With ANOTHER user the
  // session's own sync replaces the cookie; a removal from here could land after that mint and undo it.
  useEffect(() => {
    if (!seed || !authSettled || viewerUid !== null) return;
    loadServerSession()
      .then((session) => session.clearServerSession())
      .catch((error) => console.warn('[panoramica] The server session was not cleared:', error));
  }, [seed, authSettled, viewerUid]);

  // An empty box, not nothing: without one the router has nowhere to scroll, and a click from a page scrolled down would
  // open this one half way.
  if (isPageShown) return <div aria-hidden="true" />;
  const stage = resolveSeedStage({ seed, authSettled, viewerUid, ownerId, gateOpen, seeded: false, hasShownPage: false });
  return stage === 'seed' && seed ? <PanoramicaSeedStage seed={seed} /> : <AuthWaitFallback />;
}
