/**
 * The browser's word on who is looking at which account (contexts/ActiveAccountContext.tsx): written when both are
 * known, rewritten at a switch, removed as soon as nobody is signed in — by the page itself, so offline too.
 *
 * Mutations that turn it red: the removal while Auth is still resolving; the account on screen written, not the remembered one.
 */
import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const who = vi.hoisted(() => ({ user: null as { uid: string } | null, loading: true }));
const shared = vi.hoisted(() => ({ isRefused: false }));

vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => who }));
vi.mock('@/lib/services/accountAccessService', () => ({
  getSharedAccounts: async () => {
    if (shared.isRefused) throw new Error('unanswered');
    return [{ ownerId: 'owner:2', email: null, displayName: null, isOwn: false }];
  },
}));

import { ActiveAccountProvider, useActiveAccount } from '@/contexts/ActiveAccountContext';
import { ACTIVE_ACCOUNT_COOKIE_NAME, parseActiveAccount } from '@/lib/utils/panoramicaSeed';

function Probe() {
  const { switchAccount, ownerId } = useActiveAccount();
  return <button onClick={() => switchAccount('owner:2')} data-owner={ownerId}>altro conto</button>;
}
const tree = () => <ActiveAccountProvider><Probe /></ActiveAccountProvider>;

const PLANTED = 'viewer%3Aviewer';
const raw = () => document.cookie.split('; ').find((entry) => entry.startsWith(`${ACTIVE_ACCOUNT_COOKIE_NAME}=`))?.split('=')[1];
/** What the server receives: Next removes the transport's escape once. */
const onTheServer = () => parseActiveAccount(raw() && decodeURIComponent(raw()!));

async function mount() {
  const view = render(tree());
  await act(async () => { await vi.dynamicImportSettled(); });
  return { settle: () => act(async () => { view.rerender(tree()); await vi.dynamicImportSettled(); }) };
}

beforeEach(() => {
  Object.assign(who, { user: null, loading: true });
  shared.isRefused = false;
  window.localStorage.clear();
  document.cookie = `${ACTIVE_ACCOUNT_COOKIE_NAME}=${PLANTED}; Path=/`;
});

afterEach(() => {
  vi.unstubAllEnvs();
  document.cookie = `${ACTIVE_ACCOUNT_COOKIE_NAME}=; Path=/; Max-Age=0`;
});

describe('the active account in the browser', () => {
  it('should stay as it is while Auth resolves, and go when nobody is signed in', async () => {
    const { settle } = await mount();
    expect(raw()).toBe(PLANTED);

    Object.assign(who, { loading: false });
    await settle();
    expect(raw()).toBeUndefined();
  });

  it('should name viewer and owner, and follow a switch, with a uid that holds the separator', async () => {
    Object.assign(who, { user: { uid: 'sso:mario' }, loading: false });
    await mount();
    expect(onTheServer()).toEqual({ viewerUid: 'sso:mario', ownerUid: 'sso:mario' });

    fireEvent.click(screen.getByText('altro conto'));
    expect(onTheServer()).toEqual({ viewerUid: 'sso:mario', ownerUid: 'owner:2' });
  });

  it('should keep naming the remembered account when the list of the shared ones cannot be read', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    window.localStorage.setItem('activeAccount:mario', 'owner:2');
    shared.isRefused = true;
    Object.assign(who, { user: { uid: 'mario' }, loading: false });
    await mount();
    // This document falls back on the viewer's own account; the next one opens on the remembered one.
    expect(screen.getByText('altro conto').dataset.owner).toBe('mario');
    expect(onTheServer()).toEqual({ viewerUid: 'mario', ownerUid: 'owner:2' });
  });

  it('should not be written with the server session switched off', async () => {
    vi.stubEnv('NEXT_PUBLIC_SERVER_SESSION', 'false');
    Object.assign(who, { user: { uid: 'mario' }, loading: false });
    await mount();
    expect(raw()).toBe(PLANTED);
  });
});
