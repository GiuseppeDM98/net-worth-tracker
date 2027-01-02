/**
 * The hero's variation chip (DESIGN.md → The Grouped Chip Rule) without a percentage (2027-01-02): after a snapshot at
 * or below zero the euro stands and «—» takes the percentage's place, never «0,00%».
 */
import { render } from '@testing-library/react';
import { expect, it, vi } from 'vitest';

vi.mock('@/lib/firebase/config', () => ({ auth: { currentUser: null }, db: {} }));

import { VariationChip } from '@/components/dashboard/overview/PatrimonioTile';

it.each([
  [5000, null, '+5000,00 € (—)questo mese'],
  [5000, 25, '+5000,00 € (+25,00%)questo mese'],
  [0, 0, '+0,00 € (0,00%)questo mese'],
])('should print %s € at %s%%', (value, percentage, expected) => {
  const { container } = render(<VariationChip value={value} percentage={percentage} caption="questo mese" />);
  expect((container.textContent ?? '').replace(/\s/g, ' ')).toBe(expected);
});
