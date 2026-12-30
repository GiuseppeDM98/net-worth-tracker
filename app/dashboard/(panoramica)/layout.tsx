import type { ReactNode } from 'react';
import { PanoramicaGate } from '@/components/dashboard/overview/PanoramicaClient';

/**
 * THE page lives here, above the boundary: `loading.tsx` and the server's answer only bring it the figures, so nothing on
 * screen is thrown away when the second takes the first one's place. It also brings the page's code once: the bundler cuts
 * the chunks of the two apart, and imported by both alone it was asked for twice (36 KB gz more, 2026-12-30).
 */
export default function PanoramicaLayout({ children }: { children: ReactNode }) {
  return <PanoramicaGate>{children}</PanoramicaGate>;
}
