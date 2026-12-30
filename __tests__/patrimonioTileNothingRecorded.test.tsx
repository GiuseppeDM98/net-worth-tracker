/**
 * The Panoramica's Patrimonio tile on an account that recorded nothing (2026-12-14, DESIGN.md → The
 * Absence-Has-Three-Names Rule): «Nessuno strumento registrato.» under the same eyebrow and `id`, and no
 * figure, chip, curve or count line — not even when the other props would draw them. Without the prop a
 * total of 0 keeps today's hero and «Aggiungi asset per iniziare» (the landing and Patrimonio never pass it).
 *
 * Seen red (2026-12-14) with the hero rendered under the sentence.
 */
import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/firebase/config', () => ({ auth: { currentUser: null }, db: {} }));

import { PatrimonioTile } from '@/components/dashboard/overview/PatrimonioTile';

const BASE = {
  totalValue: 0,
  heroValueClass: 'text-[40px]',
  variations: { monthly: null, yearly: null },
  monthCaption: 'questo mese',
  yearCaption: 'da inizio anno',
  sparklinePeriod: '1A' as const,
  onSparklinePeriodChange: () => {},
  // Two points and a count: the tile would draw the curve and the count line if it ignored the prop.
  sparklineDisplay: [
    { label: '2026-01', totalNetWorth: 1000 },
    { label: '2026-02', totalNetWorth: 2000 },
  ],
  assetCount: 3,
  id: 'panoramica-patrimonio',
};

const plain = (text: string | null) => (text ?? '').replace(/\s+/g, ' ');

describe('PatrimonioTile — nothing recorded', () => {
  it('says so under the same eyebrow and id, with no figure, curve or count line', () => {
    const { container } = render(<PatrimonioTile {...BASE} nothingRecorded />);
    const text = plain(container.textContent);

    expect(screen.getByText('Nessuno strumento registrato.')).toBeTruthy();
    expect(text).toContain('Patrimonio totale lordo');
    expect(container.querySelector('#panoramica-patrimonio')).not.toBeNull();
    expect(text).not.toMatch(/€/);
    expect(text).not.toContain('asset in portafoglio');
    expect(text).not.toContain('Andamento');
  });

  it("keeps today's hero and sentence at a total of 0 without the prop", () => {
    const { container } = render(<PatrimonioTile {...BASE} sparklineDisplay={[]} assetCount={0} />);

    expect(plain(container.textContent)).toContain('Aggiungi asset per iniziare');
    expect(plain(container.textContent)).not.toContain('Nessuno strumento registrato.');
  });
});
