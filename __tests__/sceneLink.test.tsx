/** What the shell's link asks Next to prefetch, and when (components/layout/SceneLink.tsx). */
import { act, fireEvent, render, screen } from '@testing-library/react';
import type { ComponentProps } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { SceneLink } from '@/components/layout/SceneLink';
import { markShellPrefetchReady, resetShellPrefetchForTests } from '@/lib/utils/shellPrefetch';

const router = vi.hoisted(() => ({ prefetch: vi.fn() }));
const linkPrefetch = vi.hoisted(() => ({ last: undefined as unknown }));

vi.mock('next/navigation', () => ({ useRouter: () => router }));
vi.mock('@/lib/hooks/useSceneNavigation', () => ({ useSceneNavigation: () => vi.fn() }));
// Next's link records the prop it was given: jsdom has no prefetch to watch.
vi.mock('next/link', () => ({
  default: ({ prefetch, href, ...rest }: ComponentProps<'a'> & { prefetch?: boolean; href: string }) => {
    linkPrefetch.last = prefetch;
    return <a href={href} {...rest} />;
  },
}));

const INTENTS = [
  ['a pointer entering it', (link: HTMLElement) => fireEvent.pointerEnter(link)],
  ['a touch starting on it', (link: HTMLElement) => fireEvent.touchStart(link)],
  ['the keyboard focusing it', (link: HTMLElement) => fireEvent.focus(link)],
] as const;

describe('SceneLink', () => {
  beforeEach(() => {
    resetShellPrefetchForTests();
    router.prefetch.mockClear();
    linkPrefetch.last = 'never rendered';
  });

  it('should hold the prefetch until the shell is ready, then leave Next its default', () => {
    render(<SceneLink href="/dashboard/cashflow">Cashflow</SceneLink>);
    expect(linkPrefetch.last).toBe(false);

    act(() => markShellPrefetchReady());

    expect(linkPrefetch.last).toBeUndefined();
  });

  it('should keep a caller’s prefetch={false}, and ask for nothing on intent', () => {
    render(<SceneLink href="/dashboard/cashflow" prefetch={false}>Cashflow</SceneLink>);
    for (const [, intent] of INTENTS) intent(screen.getByRole('link'));
    act(() => markShellPrefetchReady());

    expect(linkPrefetch.last).toBe(false);
    expect(router.prefetch).not.toHaveBeenCalled();
  });

  it.each(INTENTS)('should prefetch the route at once on %s, before the shell is ready', (_, intent) => {
    render(<SceneLink href="/dashboard/cashflow">Cashflow</SceneLink>);

    intent(screen.getByRole('link'));

    expect(router.prefetch).toHaveBeenCalledExactlyOnceWith('/dashboard/cashflow');
  });

  it.each(INTENTS)('should leave %s to Next once the shell is ready', (_, intent) => {
    render(<SceneLink href="/dashboard/cashflow">Cashflow</SceneLink>);
    act(() => markShellPrefetchReady());

    intent(screen.getByRole('link'));

    expect(router.prefetch).not.toHaveBeenCalled();
  });

  it('should still run the caller’s own handlers', () => {
    const handlers = { onPointerEnter: vi.fn(), onTouchStart: vi.fn(), onFocus: vi.fn() };
    render(<SceneLink href="/dashboard/cashflow" {...handlers}>Cashflow</SceneLink>);

    for (const [, intent] of INTENTS) intent(screen.getByRole('link'));

    expect(handlers.onPointerEnter).toHaveBeenCalledOnce();
    expect(handlers.onTouchStart).toHaveBeenCalledOnce();
    expect(handlers.onFocus).toHaveBeenCalledOnce();
  });
});
