'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useSyncExternalStore, type ComponentProps, type MouseEvent } from 'react';
import { useSceneNavigation } from '@/lib/hooks/useSceneNavigation';
import { isShellPrefetchReady, subscribeShellPrefetch } from '@/lib/utils/shellPrefetch';

type SceneLinkProps = ComponentProps<typeof Link> & { href: string };

/**
 * A `next/link` whose plain left click runs the navigation as a page scene
 * (`useSceneNavigation`). Its prefetch waits: it is held at `false` until the shell says the page has
 * its figures (lib/utils/shellPrefetch.ts), then it is Next's own default. A pointer entering, a
 * touch starting or the keyboard focusing the link prefetches that one route at once. Everything else
 * stays the link's: the right-click menu, a modifier click opening a new tab, a `target`, and the
 * caller's own handlers (a drawer closing itself), which run first.
 */
export function SceneLink({ href, onClick, onPointerEnter, onTouchStart, onFocus, prefetch, ...rest }: SceneLinkProps) {
  const navigate = useSceneNavigation();
  const router = useRouter();
  // `false` on the server and until the shell is ready.
  const ready = useSyncExternalStore(subscribeShellPrefetch, isShellPrefetchReady, () => false);

  // Once ready Next has asked for the route already; a caller's `prefetch={false}` asks for none.
  const prefetchOnIntent = () => {
    if (!ready && prefetch !== false) router.prefetch(href);
  };

  const handleClick = (event: MouseEvent<HTMLAnchorElement>) => {
    onClick?.(event);
    if (event.defaultPrevented) return;
    const isPlainLeftClick = event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey;
    if (!isPlainLeftClick || rest.target === '_blank') return;
    event.preventDefault();
    navigate(href);
  };

  return (
    <Link
      href={href}
      onClick={handleClick}
      prefetch={prefetch ?? (ready ? undefined : false)}
      onPointerEnter={(event) => {
        onPointerEnter?.(event);
        prefetchOnIntent();
      }}
      onTouchStart={(event) => {
        onTouchStart?.(event);
        prefetchOnIntent();
      }}
      onFocus={(event) => {
        onFocus?.(event);
        prefetchOnIntent();
      }}
      {...rest}
    />
  );
}
