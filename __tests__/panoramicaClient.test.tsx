/**
 * The Panoramica's own gate (components/dashboard/overview/PanoramicaClient.tsx): the server's figures while Auth resolves,
 * the page in their place on the same payload, the wait for whoever the SDK does not recognise — and ONE page, whatever the
 * server's answer brings afterwards.
 *
 * Mutations that turn it red: the page mounted before the seed is in the cache; the page below the boundary, in the carrier (the
 * answer mounts another); the seed written again when «back» mounts the kept copy; a seed of another account not spent; the seed
 * on screen still announced after its page has gone; the carrier drawing nothing at all beside the page, or after it;
 * a kept copy nobody looked at written on the way back; the answer to
 * a later visit taken for a kept copy; no boundary around the answer.
 */
import { act, render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { PanoramicaSeed } from '@/lib/utils/panoramicaSeed';
import { queryKeys } from '@/lib/query/queryKeys';
import { overviewPayload } from './overviewFixtures';

const who = vi.hoisted(() => ({ user: null as { uid: string } | null, loading: true, ownerId: undefined as string | undefined }));
const clearServerSession = vi.hoisted(() => vi.fn(async () => undefined));
const page = vi.hoisted(() => ({ mounts: [] as unknown[] }));

vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ user: who.user, loading: who.loading }) }));
vi.mock('@/contexts/ActiveAccountContext', () => ({ useActiveAccount: () => ({ ownerId: who.ownerId }) }));
vi.mock('@/lib/utils/serverSessionClient', () => ({ clearServerSession }));
vi.mock('@/components/dashboard/overview/PanoramicaPage', async () => {
  const { useQueryClient } = await import('@tanstack/react-query');
  const { useState } = await import('react');
  function PanoramicaPage(props: { fromStage?: boolean; openedAt?: number }) {
    const client = useQueryClient();
    // What the page would find on its first render: that, or a request of its own.
    useState(() => page.mounts.push({ ...props, cached: client.getQueryData(['dashboard', 'overview', 'owner']) !== undefined }));
    return <div data-testid="page" />;
  }
  return { PanoramicaPage, PanoramicaSeedStage: ({ seed }: { seed: PanoramicaSeed }) => <div data-testid="stage">{seed.overview.metrics.totalValue}</div> };
});

/** Module state (the last render written) starts anew in every test. */
async function loadClient() {
  vi.resetModules();
  return import('@/components/dashboard/overview/PanoramicaClient');
}

const KEY = queryKeys.dashboard.overview('owner');
const seedOf = (renderedAt = 5_000, totalValue = 190000): PanoramicaSeed => ({ viewerUid: 'viewer', ownerId: 'owner', viewerName: 'Mario', renderedAt, overview: overviewPayload({ totalValue }) });
const signedIn = (uid = 'viewer', ownerId = 'owner') => Object.assign(who, { user: { uid }, loading: false, ownerId });
const wait = () => screen.queryByRole('status', { name: 'Verifica dell\'accesso' });

let client: QueryClient;
let write: ReturnType<typeof vi.spyOn>;

beforeEach(() => {
  Object.assign(who, { user: null, loading: true, ownerId: undefined });
  page.mounts.length = 0;
  clearServerSession.mockClear();
  client = new QueryClient();
  write = vi.spyOn(client, 'setQueryData');
});

/** The route as the router draws it: the layout, and in it the boundary (`null`) or the server's answer. */
async function mount(first: PanoramicaSeed | null) {
  const { PanoramicaGate, PanoramicaSeedCarrier } = await loadClient();
  let seed = first;
  // A key, because `loading.tsx` and the page are two places in the tree: one goes, the other mounts.
  const tree = () => (
    <QueryClientProvider client={client}>
      <PanoramicaGate><PanoramicaSeedCarrier key={seed ? 'page' : 'loading'} seed={seed} /></PanoramicaGate>
    </QueryClientProvider>
  );
  const view = render(tree());
  const settle = () => act(async () => view.rerender(tree()));
  return { settle, answer: (next: PanoramicaSeed) => { seed = next; return settle(); }, leaveWith: (next: PanoramicaSeed | null) => { seed = next; }, unmount: view.unmount, again: async () => {
    let second!: ReturnType<typeof render>;
    await act(async () => { second = render(tree()); });
    return { answer: (next: PanoramicaSeed) => { seed = next; return act(async () => second.rerender(tree())); } };
  } };
}

describe('an answer that breaks off half way', () => {
  it('should leave the page standing on its own copy, and take the figures of the next visit', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    signedIn();
    client.setQueryData(KEY, overviewPayload({ totalValue: 150000 }));
    write.mockClear();
    const { PanoramicaGate, PanoramicaSeedCarrier } = await loadClient();
    const Broken = (): never => { throw new Error('Connection closed.'); };
    const tree = (answer: ReactNode) => <QueryClientProvider client={client}><PanoramicaGate>{answer}</PanoramicaGate></QueryClientProvider>;

    const first = render(tree(<PanoramicaSeedCarrier key="loading" seed={null} />));
    await act(async () => first.rerender(tree(<Broken key="page" />)));
    expect(screen.getByTestId('page')).toBeTruthy();
    expect(page.mounts).toHaveLength(1);
    expect(write).not.toHaveBeenCalled();
    first.unmount();

    const second = render(tree(<PanoramicaSeedCarrier key="loading" seed={null} />));
    await act(async () => second.rerender(tree(<PanoramicaSeedCarrier key="page" seed={seedOf()} />)));
    expect(client.getQueryData(KEY)).toMatchObject({ metrics: { totalValue: 190000 } });
  });
});

describe('on a document', () => {
  it('should show the server’s figures while Auth resolves, then the page on the same payload', async () => {
    const { settle } = await mount(seedOf());
    expect(screen.getByTestId('stage').textContent).toBe('190000');
    expect(wait()).toBeNull();

    signedIn();
    await settle();

    expect(screen.queryByTestId('stage')).toBeNull();
    expect(page.mounts).toEqual([{ fromStage: true, openedAt: 5_000, cached: true }]);
    expect(write).toHaveBeenCalledOnce();
    expect(clearServerSession).not.toHaveBeenCalled();
  });

  it('should keep the page it has, fed with the answer, when Auth was quicker than the server', async () => {
    const { settle, answer } = await mount(null);
    expect(wait()).not.toBeNull();
    signedIn();
    await settle();
    expect(page.mounts).toEqual([{ fromStage: false, cached: false }]);

    await answer(seedOf());

    expect(screen.queryByTestId('stage')).toBeNull();
    expect(page.mounts).toHaveLength(1);
    expect(client.getQueryData(KEY)).toMatchObject({ metrics: { totalValue: 190000 } });
  });

  it('should keep the page, never the stage again, when the router brings a newer render to it', async () => {
    const { settle, answer } = await mount(seedOf());
    signedIn();
    await settle();

    await answer(seedOf(6_000, 200000));

    expect(screen.queryByTestId('stage')).toBeNull();
    expect(page.mounts).toHaveLength(1);
    expect(client.getQueryData(KEY)).toMatchObject({ metrics: { totalValue: 200000 } });
  });

  it('should write nothing when the reader switches, later, to the account the server had read', async () => {
    const { settle } = await mount(seedOf());
    signedIn('viewer', 'other');
    await settle();
    signedIn();
    await settle();

    expect(screen.queryByTestId('stage')).toBeNull();
    expect(page.mounts).toHaveLength(1);
    expect(write).not.toHaveBeenCalled();
  });

  it('should give way to the wait and drop the session when nobody is signed in', async () => {
    const { settle } = await mount(seedOf());
    Object.assign(who, { loading: false });
    await settle();
    await vi.dynamicImportSettled();

    expect(screen.queryByTestId('stage')).toBeNull();
    expect(wait()).not.toBeNull();
    expect(clearServerSession).toHaveBeenCalledOnce();
  });

  it('should show another viewer their page, with nothing of the seed, and leave the session to its sync', async () => {
    const { settle } = await mount(seedOf());
    signedIn('other', 'other');
    await settle();
    await vi.dynamicImportSettled();

    expect(screen.queryByTestId('stage')).toBeNull();
    expect(page.mounts).toEqual([{ fromStage: false, cached: false }]);
    expect(write).not.toHaveBeenCalled();
    expect(clearServerSession).not.toHaveBeenCalled();
  });

  it('should take the page away at the sign-out', async () => {
    const { settle } = await mount(seedOf());
    signedIn();
    await settle();
    Object.assign(who, { user: null, ownerId: undefined });
    await settle();

    expect(screen.queryByTestId('page')).toBeNull();
    expect(screen.queryByTestId('stage')).toBeNull();
    expect(wait()).not.toBeNull();
  });
});

describe('on an arrival inside the app', () => {
  it('should show the page at once, and the same page when the server’s answer lands', async () => {
    signedIn();
    const { answer } = await mount(null);
    expect(page.mounts).toEqual([{ fromStage: false, cached: false }]);
    expect(wait()).toBeNull();
    // The box the router scrolls to: the route's own, above the page.
    const shown = screen.getByTestId('page');
    expect(shown.previousElementSibling?.tagName).toBe('DIV');

    await answer(seedOf());
    expect(shown.previousElementSibling?.tagName).toBe('DIV');

    expect(screen.queryByTestId('stage')).toBeNull();
    expect(page.mounts).toHaveLength(1);
    expect(write).toHaveBeenCalledOnce();
    expect(client.getQueryData(KEY)).toMatchObject({ metrics: { totalValue: 190000 } });
  });

  it('should not write the seed again when «back» mounts the router’s kept copy', async () => {
    signedIn();
    const { unmount, again } = await mount(seedOf());
    unmount();
    // A write made meanwhile: the copy in the cache is due for a reread.
    await client.invalidateQueries({ queryKey: KEY });

    await again();

    expect(write).toHaveBeenCalledOnce();
    expect(client.getQueryState(KEY)?.isInvalidated).toBe(true);
    // An arrival like the others, not the end of a stage: on the clock of now.
    expect(page.mounts[1]).toEqual({ fromStage: false, cached: true });
  });

  it('should write the answer to a later visit, once the page is there', async () => {
    signedIn();
    const { unmount, again, leaveWith } = await mount(seedOf());
    unmount();
    leaveWith(null);

    const { answer } = await again();
    await answer(seedOf(6_000, 200000));

    expect(client.getQueryData(KEY)).toMatchObject({ metrics: { totalValue: 200000 } });
  });

  it('should not write, on the way back, a render that landed after the reader had left', async () => {
    signedIn();
    client.setQueryData(KEY, overviewPayload({ totalValue: 150000 }));
    write.mockClear();
    const { unmount, again, leaveWith } = await mount(null);
    unmount();
    leaveWith(seedOf());
    await client.invalidateQueries({ queryKey: KEY });

    await again();

    expect(write).not.toHaveBeenCalled();
    expect(client.getQueryState(KEY)?.isInvalidated).toBe(true);
    expect(page.mounts[1]).toEqual({ fromStage: false, cached: true });
  });
});
