/** In demo a user's note is read and never changed (ESP-13 D5). Seen red (2026-12-21) with `disabled` dropped. */
import { describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/firebase/config', () => ({ db: {} }));

import { render, screen } from '@testing-library/react';
import { HallOfFameNoteViewDialog } from '@/components/hall-of-fame/HallOfFameNoteViewDialog';
import type { HallOfFameNote } from '@/types/hall-of-fame';

const NOTE = { id: 'n1', text: 'Il fenicottero.', sections: ['bestMonthsByNetWorthGrowth'], year: 2024, month: 3 } as unknown as HallOfFameNote;

describe('HallOfFameNoteViewDialog', () => {
  it('offers «Modifica», and names why it cannot when disabled', () => {
    const dialog = render(<HallOfFameNoteViewDialog open onOpenChange={() => {}} note={NOTE} onEditClick={() => {}} />);
    expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Modifica' }).disabled).toBe(false);
    dialog.unmount();
    render(<HallOfFameNoteViewDialog open onOpenChange={() => {}} note={NOTE} onEditClick={() => {}} disabled />);
    expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Modifica — non disponibile in modalità demo' }).disabled).toBe(true);
  });
});
