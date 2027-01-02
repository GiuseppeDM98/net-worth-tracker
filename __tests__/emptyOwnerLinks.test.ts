/**
 * The pages that only READ a missing thing point at the page that owns it (DESIGN.md → The
 * Absence-Has-Three-Names Rule, doc/guide/stati.md): Rendimenti and Hall of Fame carry ONE link «Apri lo
 * Storico», Allocazione ONE link «Apri Patrimonio», each sized by the shared `EMPTY_OWNER_LINK_CLASS`.
 * Read statically, as `themeCostume.test.ts` does: the branches need an account with no data, which the
 * browser spec of the first steps provides.
 *
 * Seen red by pointing Hall of Fame's link to `/dashboard`, by dropping the class from Rendimenti's link, and
 * by adding a second «Apri Patrimonio» to Allocazione.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it, vi } from 'vitest';

// The empty state reads the active costume, and with it the signed-in user.
vi.mock('@/lib/firebase/config', () => ({ auth: { currentUser: null }, db: {} }));
vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ user: null }) }));

import { EMPTY_OWNER_LINK_CLASS } from '@/components/ui/empty-state';

const read = (file: string) => readFileSync(resolve(__dirname, '..', file), 'utf8');

const LINKS = [
  { page: 'app/dashboard/performance/page.tsx', label: 'Apri lo Storico', href: '/dashboard/history' },
  { page: 'app/dashboard/hall-of-fame/page.tsx', label: 'Apri lo Storico', href: '/dashboard/history' },
  { page: 'app/dashboard/allocation/page.tsx', label: 'Apri Patrimonio', href: '/dashboard/assets' },
] as const;

describe('the link of a page that does not own the missing thing', () => {
  for (const { page, label, href } of LINKS) {
    it(`${page} holds exactly one «${label}» to ${href}, on the shared class`, () => {
      const source = read(page);
      expect(source.split(`>${label}</Link>`)).toHaveLength(2);
      const link = new RegExp(
        `<Button asChild variant="outline" className=\\{EMPTY_OWNER_LINK_CLASS\\}>\\s*<Link href="${href}">${label}</Link>\\s*</Button>`,
      );
      expect(source).toMatch(link);
      expect(source).toContain("import { EMPTY_OWNER_LINK_CLASS } from '@/components/ui/empty-state';");
    });
  }

  it('the class is 44px below desktop and 32px from it', () => {
    expect(EMPTY_OWNER_LINK_CLASS).toContain('h-11');
    expect(EMPTY_OWNER_LINK_CLASS).toContain('desktop:h-8');
  });
});
