'use client';

/**
 * PAGE TRANSITION WRAPPER
 *
 * template.tsx re-mounts on every navigation (unlike layout.tsx which persists).
 * This guarantees Framer Motion treats the mount as truly new — so initial="hidden"
 * is always applied before the first browser paint, preventing the 1-frame flash
 * of visible content that occurs when React Query returns cached data immediately.
 *
 * Why not layout.tsx + AnimatePresence: Next.js App Router wraps navigations in
 * startTransition (React 18 concurrent), which can cause AnimatePresence to inherit
 * the previous variant context ("visible") and skip initial="hidden" on the new child.
 *
 * Since 2026-09-12 a click on the shell's links runs the navigation as a page SCENE — a
 * native view transition (`useSceneNavigation`, globals.css → Page scene). While one is in
 * flight `<html data-vt="page">` is set and this fade stands down: two fades on one page
 * would compound (t²). It stands down too on the first render of a document of the Panoramica, whose HTML already
 * carries the figures (lib/utils/seededRoutes.ts): from `opacity: 0` they would wait for hydration. It stays the transition for everything else — a browser without the
 * API, a `router.push` from a page, the back button.
 */

import { useState } from 'react';
import { usePathname } from 'next/navigation';
import { motion, useReducedMotion } from 'framer-motion';
import { useHydrated } from '@/lib/hooks/useHydrated';
import { pageVariants } from '@/lib/utils/motionVariants';
import { isSeededRoute } from '@/lib/utils/seededRoutes';
import { VIEW_TRANSITION_ATTRIBUTE } from '@/lib/utils/viewTransition';

/** True when this mount is the landing of a page scene: the view transition is the entrance. */
function isInsidePageScene(): boolean {
  return typeof document !== 'undefined' && document.documentElement.getAttribute(VIEW_TRANSITION_ATTRIBUTE) === 'page';
}

export default function DashboardTemplate({
  children,
}: {
  children: React.ReactNode;
}) {
  const prefersReducedMotion = useReducedMotion();
  const pathname = usePathname();
  // `false` on the server and in the render that hydrates: the document's own page, never one a navigation mounts.
  const isHydrated = useHydrated();
  // Read once, on the render that mounts the page: the attribute is gone by the time it lands.
  const [standsStill] = useState(() => isInsidePageScene() || (!isHydrated && isSeededRoute(pathname)));

  if (standsStill) return <>{children}</>;

  return (
    <motion.div
      initial="hidden"
      animate="visible"
      variants={pageVariants}
      // Belt-and-suspenders: CSS opacity:0 + translateY covers the single frame
      // before Framer Motion's useLayoutEffect runs on very slow JS threads.
      // Omitted when reduced motion is preferred — the root MotionProvider's
      // `MotionConfig reducedMotion="user"` (the ONE in the app since 2026-09-29) already
      // skips durations, so this inline style would cause a one-frame invisible flash
      // without any animation payoff for reduced-motion users.
      // Values must match pageVariants.hidden exactly when applied.
      style={!prefersReducedMotion ? { opacity: 0, transform: 'translateY(4px)' } : undefined}
    >
      {children}
    </motion.div>
  );
}
