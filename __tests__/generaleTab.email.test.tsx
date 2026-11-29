/**
 * Impostazioni › Preferenze, tile «Email periodiche»: three emails, «Mensile», «Annuale» and «Revisione
 * delle spese» (2026-11-29, off by default), each with its switch and its «Invia ora» naming the last
 * CLOSED period — on 15 November the monthly and the review are October's, the yearly 2025's.
 *
 * «Invia ora» sends to the SAVED settings (the route reads the stored document), so the button follows
 * them, not the draft (owner, 2026-11-28): it appears when the period's switch is on in the saved
 * document and waits, with «Salva prima…», while the switches or the recipients carry unsaved edits.
 * Seen red with the button on the draft's switch (it appeared on a switch never saved) and with no
 * dirty check (it stayed enabled after a recipient was added and not saved); the third switch seen red
 * defaulted to on.
 */
import { render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Tabs } from '@/components/ui/tabs';
import { FULL_PAGE_SETTINGS } from './fixtures/storedSettings';
import { sliceSettings } from '@/lib/utils/settingsDraft';

vi.mock('@/lib/firebase/config', () => ({ auth: { currentUser: null }, db: {} }));
vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ user: null }) }));
vi.mock('@/lib/utils/authFetch', () => ({ authenticatedFetch: vi.fn() }));

import { GeneraleTab } from '@/components/settings/tabs/GeneraleTab';

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-11-15T10:00:00Z'));
});

afterEach(() => {
  vi.useRealTimers();
});

type Generale = ReturnType<typeof sliceSettings>['generale'];

function renderTab(options: { draft?: Partial<Generale>; saved?: Partial<Generale>; document?: typeof FULL_PAGE_SETTINGS } = {}) {
  const document = options.document ?? FULL_PAGE_SETTINGS;
  const slices = sliceSettings(document, document.targets);
  const bothOn = { monthlyEmailEnabled: true, yearlyEmailEnabled: true, monthlyEmailRecipients: ['persona-a@example.com'] };
  render(
    <Tabs value="generale">
      <GeneraleTab
        slice={{ ...slices.generale, ...bothOn, ...options.draft }}
        saved={{ ...slices.generale, ...bothOn, ...options.saved }}
        onChange={vi.fn()}
        declarations={slices.declarations}
        ownerId="user-a"
        isDemo={false}
        expenseCategories={[]}
        categoriesState="ready"
        cashSubCategories={[]}
        onGoToAllocazione={vi.fn()}
      />
    </Tabs>,
  );
  // The tile is the one whose eyebrow reads «Email periodiche».
  const eyebrow = screen.getByText('Email periodiche');
  let tile: HTMLElement = eyebrow;
  while (tile.parentElement && !within(tile).queryByRole('switch', { name: 'Mensile' })) tile = tile.parentElement;
  return tile;
}

describe('GeneraleTab — Email periodiche', () => {
  it('has exactly three switches, «Mensile», «Annuale» and «Revisione delle spese», the third off by default', () => {
    const tile = renderTab({ document: { ...FULL_PAGE_SETTINGS, spendingReviewEmailEnabled: undefined } });
    const switches = within(tile).getAllByRole('switch');
    expect(switches.map((node) => node.getAttribute('id'))).toEqual(['monthlyEmailEnabled', 'yearlyEmailEnabled', 'spendingReviewEmailEnabled']);
    expect(within(tile).getByRole('switch', { name: 'Mensile' })).toBeTruthy();
    expect(within(tile).getByRole('switch', { name: 'Annuale' })).toBeTruthy();
    expect(within(tile).getByRole('switch', { name: 'Revisione delle spese' }).getAttribute('aria-checked')).toBe('false');
    expect(within(tile).queryByRole('button', { name: /^Invia ora la revisione/ })).toBeNull();
  });

  it("names October 2026 on the review's «Invia ora» on 15 November, its switch on in the saved settings", () => {
    const tile = renderTab({ draft: { spendingReviewEmailEnabled: true }, saved: { spendingReviewEmailEnabled: true } });
    expect(within(tile).getByRole('button', { name: 'Invia ora la revisione di ottobre 2026' })).toBeTruthy();
  });

  it('names the last closed period on each «Invia ora»: October 2026 and 2025 on 15 November', () => {
    const tile = renderTab();
    expect(within(tile).getByRole('button', { name: 'Invia ora il riepilogo di ottobre 2026' })).toBeTruthy();
    expect(within(tile).getByRole('button', { name: 'Invia ora il riepilogo del 2025' })).toBeTruthy();
    expect(within(tile).getByText("Manda adesso il riepilogo dell'ultimo periodo chiuso, anche se è già partito.")).toBeTruthy();
  });

  it('shows «Invia ora» only for a period switched on in the SAVED settings', () => {
    const tile = renderTab({ saved: { monthlyEmailEnabled: false } });
    expect(within(tile).queryByRole('button', { name: /^Invia ora il riepilogo di / })).toBeNull();
    expect(within(tile).getByRole('button', { name: 'Invia ora il riepilogo del 2025' })).toBeTruthy();
  });

  it('waits for «Salva» while a recipient or a switch is edited and not saved', () => {
    const tile = renderTab({ draft: { monthlyEmailRecipients: ['persona-a@example.com', 'persona-b@example.com'] } });
    const button = within(tile).getByRole('button', { name: 'Invia ora il riepilogo di ottobre 2026' }) as HTMLButtonElement;
    expect(button.disabled).toBe(true);
    expect(within(tile).getByText('Salva prima le impostazioni: «Invia ora» spedisce quelle salvate.')).toBeTruthy();
  });

  it('is enabled when the saved settings equal the draft', () => {
    const tile = renderTab();
    const button = within(tile).getByRole('button', { name: 'Invia ora il riepilogo di ottobre 2026' }) as HTMLButtonElement;
    expect(button.disabled).toBe(false);
  });
});
