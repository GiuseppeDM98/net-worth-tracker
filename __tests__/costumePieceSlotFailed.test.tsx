/**
 * The place of a costume's piece when the costume's module never arrives (components/dashboard/overview/CostumePieceSlot.tsx):
 * the silhouette is a wait, so it ends, and the place stays empty. A file of its own: the store of a costume's parts
 * never empties, and `costumePieceSlot.test.tsx` needs the module to arrive.
 *
 * Seen red on 2027-01-02 with the silhouette drawn while `!Piece` alone.
 */
import { render, waitFor } from '@testing-library/react';
import { expect, it, vi } from 'vitest';

vi.mock('@/lib/firebase/config', () => ({ auth: { currentUser: null }, db: {} }));
vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ user: null }) }));
vi.mock('@/lib/services/userPreferencesService', () => ({ getUserPreferences: vi.fn(async () => ({})), setUserPreferences: vi.fn(async () => undefined) }));
vi.mock('@/components/costumes/orbita', () => { throw new Error('the chunk did not load'); });
vi.mock('@/lib/hooks/useCompactLayout', () => ({ useCompactLayout: () => false }));

import { ColorThemeProvider } from '@/contexts/ColorThemeContext';
import { CostumeScope } from '@/contexts/CostumeScopeContext';
import { CostumePieceSlot } from '@/components/dashboard/overview/CostumePieceSlot';
import { overviewPayload } from './overviewFixtures';

const WORDS = { isThisMonth: true, inMonth: 'questo mese', ofMonth: 'questo mese', inYear: 'da inizio anno' };

it('should end the silhouette and leave the place empty when the costume’s module fails', async () => {
  localStorage.setItem('color-theme', 'orbita');
  const { container } = render(<ColorThemeProvider><CostumeScope><CostumePieceSlot overview={overviewPayload()} words={WORDS} /></CostumeScope></ColorThemeProvider>);
  const slot = container.querySelector('[data-costume-piece]')!;
  expect(slot.querySelector('[data-slot="skeleton"]')).not.toBeNull();
  await waitFor(() => expect(slot.childNodes).toHaveLength(0));
  expect(container.querySelector('[data-costume-piece]')).toBe(slot);
});
