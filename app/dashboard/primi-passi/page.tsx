import { PrimiPassiClient } from '@/components/primi-passi/PrimiPassiClient';

/**
 * Primi passi (2026-12-15): «cosa mi manca per cominciare?» — the path that walks a new account through its
 * first instrument, its first Cashflow entry and its first snapshot, each screen opening the dialog that
 * already writes the answer (doc/guide/primi-passi.md). Static, like the other paths: no `searchParams`.
 */
export default function PrimiPassiPage() {
  return <PrimiPassiClient />;
}
