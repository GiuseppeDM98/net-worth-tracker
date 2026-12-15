'use client';

import { Button } from '@/components/ui/button';

/**
 * The one action of Tracciamento's empty period (The Absence-Has-Three-Names Rule: the surface that
 * owns the absence). It fires the event the header's «Nuova Spesa» and the bottom navigation's «+»
 * already fire, so the tab's handler stays the single place that opens the form — and refuses the
 * demo, whose button is drawn disabled and says why in its accessible name.
 */
export function EmptyPeriodAddButton({ isDemo }: Readonly<{ isDemo: boolean }>) {
  return (
    <Button
      type="button"
      variant="ghost"
      className="h-11 w-full justify-center desktop:h-8 desktop:w-auto desktop:px-2.5 desktop:text-xs"
      disabled={isDemo}
      aria-label={isDemo ? 'Aggiungi una voce — non disponibile in modalità demo' : undefined}
      onClick={() => window.dispatchEvent(new CustomEvent('cashflow:add-expense'))}
    >
      Aggiungi una voce
    </Button>
  );
}
