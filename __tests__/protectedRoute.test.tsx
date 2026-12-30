/**
 * The dashboard's gate (components/ProtectedRoute.tsx): the page waits for Auth, except on a route that gates
 * itself (`passThrough`), which still sends whoever is signed out to the login.
 *
 * Mutation that turns it red: the redirect skipped on a route that gates itself.
 */
import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const who = vi.hoisted(() => ({ user: null as { uid: string } | null, loading: true }));
const push = vi.hoisted(() => vi.fn());

vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => who }));
vi.mock('next/navigation', () => ({ useRouter: () => ({ push }) }));

import { ProtectedRoute } from '@/components/ProtectedRoute';

const tree = (passThrough: boolean) => <ProtectedRoute passThrough={passThrough} fallback={<p>attesa</p>}><p>pagina</p></ProtectedRoute>;

beforeEach(() => {
  Object.assign(who, { user: null, loading: true });
  push.mockClear();
});

describe('ProtectedRoute', () => {
  it('should hold the page behind the wait until Auth has a user', () => {
    const { rerender } = render(tree(false));
    expect(screen.queryByText('pagina')).toBeNull();
    expect(screen.getByText('attesa')).toBeTruthy();

    Object.assign(who, { user: { uid: 'a' }, loading: false });
    rerender(tree(false));
    expect(screen.getByText('pagina')).toBeTruthy();
  });

  it('should render a page that gates itself while Auth resolves, without sending anyone away', () => {
    render(tree(true));
    expect(screen.getByText('pagina')).toBeTruthy();
    expect(push).not.toHaveBeenCalled();
  });

  it.each([true, false])('should send whoever is signed out to the login (passThrough %s)', (passThrough) => {
    Object.assign(who, { loading: false });
    render(tree(passThrough));
    expect(push).toHaveBeenCalledExactlyOnceWith('/login');
  });
});
