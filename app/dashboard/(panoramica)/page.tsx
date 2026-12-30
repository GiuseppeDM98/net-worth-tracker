import { PanoramicaSeedCarrier } from '@/components/dashboard/overview/PanoramicaClient';
import { readPanoramicaSeed } from '@/lib/server/panoramicaSeed';

/** The shell and the boundary of `loading.tsx` are flushed first; the figures follow in the same response. */
export default async function DashboardPage() {
  return <PanoramicaSeedCarrier seed={await readPanoramicaSeed()} />;
}
