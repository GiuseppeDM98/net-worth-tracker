import Link from 'next/link';
import { Button } from '@/components/ui/button';

/**
 * The guided paths' way out, in the page header, at EVERY width (owner, 2026-12-27): below `desktop:` it was hidden,
 * and on a phone «Indietro» is off on the first screen, so only the bottom bar and the swipe led out. 36px, with a
 * hit area of 44px on touch (5px a side: `::after` is measured inside the 1px border). Never on a printed sheet.
 */
export function PathBackLink({ href, label }: { href: string; label: string }) {
  return (
    <Button asChild variant="outline" className="relative h-9 px-2.5 text-xs print:hidden after:absolute after:inset-x-0 after:-inset-y-[5px] desktop:h-8 desktop:after:hidden">
      <Link href={href}>{label}</Link>
    </Button>
  );
}
