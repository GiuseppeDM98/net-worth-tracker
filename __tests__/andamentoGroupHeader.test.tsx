/**
 * Andamento's group header counts a loan apart from the instruments (2026-12-28), the words of Posizioni:
 * a house beside its mortgage is «1 strumento e 1 prestito», never «2 strumenti».
 */
import { expect, it, vi } from 'vitest';
import { render } from '@testing-library/react';
import type { AndamentoRow } from '@/lib/utils/andamentoMatrix';

vi.mock('@/lib/firebase/config', () => ({ auth: { currentUser: null }, db: {} }));

import { AndamentoGroupHeaderItem, listEntries } from '@/components/assets/AndamentoGroupHeader';

const row = (id: string, isLoan: boolean) => ({ id, label: id, displayClass: 'realestate', isLoan }) as AndamentoRow;

it('counts the loans of a group apart', () => {
  const [header] = listEntries([row('casa', false), row('mutuo', true)], true, new Set());
  if (header.kind !== 'header') throw new Error('no header');
  const { container } = render(<AndamentoGroupHeaderItem entry={header} onToggle={() => {}} />);
  expect(container.textContent).toContain('1 strumento e 1 prestito');
});
