/**
 * The routes whose page brings the user's figures in its own HTML: it gates itself, so the dashboard's gate lets
 * it render before Auth resolves and the template does not fade its first frame. The Panoramica alone (owner,
 * 2026-12-05).
 */
export function isSeededRoute(pathname: string | null): boolean {
  return pathname === '/dashboard';
}
