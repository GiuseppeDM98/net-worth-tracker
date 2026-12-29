/**
 * «Esporta PDF»: the engine's download and the dialog's own code both start at the press, and neither
 * before it.
 */
import { describe, expect, it, vi, beforeEach } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';

const { loadPDFGenerator, preload } = vi.hoisted(() => ({
  loadPDFGenerator: vi.fn(() => Promise.resolve()),
  preload: vi.fn(() => Promise.resolve()),
}));

vi.mock('@/components/pdf/pdfGeneratorLoader', () => ({ loadPDFGenerator }));
vi.mock('@/components/history/lazyHistoryDialogs', () => ({
  LazyPDFExportDialog: Object.assign(
    ({ open }: { open: boolean }) => <div data-testid="pdf-dialog" data-open={String(open)} />,
    { preload },
  ),
}));

import { ExportPDFButton } from '@/components/dashboard/ExportPDFButton';

const props = { snapshots: [], assets: [], allocationTargets: {} };

beforeEach(() => {
  loadPDFGenerator.mockClear();
  preload.mockClear();
});

describe('ExportPDFButton', () => {
  it('asks for nothing and draws no dialog before the press', () => {
    render(<ExportPDFButton {...props} />);
    expect(screen.queryByTestId('pdf-dialog')).toBeNull();
    expect(loadPDFGenerator).not.toHaveBeenCalled();
    expect(preload).not.toHaveBeenCalled();
  });

  it('starts the engine and the dialog\'s code once at the press, and opens the dialog', () => {
    render(<ExportPDFButton {...props} />);
    fireEvent.click(screen.getByRole('button', { name: 'Esporta PDF' }));
    expect(loadPDFGenerator).toHaveBeenCalledTimes(1);
    expect(preload).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('pdf-dialog').dataset.open).toBe('true');
  });

  it('is off without the rows it prints, and its name says why', () => {
    render(<ExportPDFButton {...props} disabled disabledReason="disponibile a dati caricati" />);
    const button = screen.getByRole('button', { name: 'Esporta PDF — disponibile a dati caricati' });
    expect((button as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(button);
    expect(loadPDFGenerator).not.toHaveBeenCalled();
    expect(screen.queryByTestId('pdf-dialog')).toBeNull();
  });

  it('drops a dialog still on its way when the host says a later press asked for another', () => {
    const { rerender } = render(<ExportPDFButton {...props} supersededBy={0} />);
    fireEvent.click(screen.getByRole('button', { name: 'Esporta PDF' }));
    rerender(<ExportPDFButton {...props} supersededBy={1} />);
    expect(screen.getByTestId('pdf-dialog').dataset.open).toBe('false');
  });
});
