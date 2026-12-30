import { PanoramicaSeedCarrier } from '@/components/dashboard/overview/PanoramicaClient';

/**
 * Before the server answers: the wait on a document, an empty box on an arrival inside the app, where the page is already
 * there (`layout.tsx`). In a route group of its own, or its boundary would wrap every dashboard route.
 */
export default function PanoramicaLoading() {
  return <PanoramicaSeedCarrier seed={null} />;
}
