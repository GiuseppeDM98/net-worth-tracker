/**
 * `ErrorNotice`'s one action: «Riprova» where the surface can re-run its query, «Ricarica»
 * everywhere else — the installed app's window has no reload button of its own, and the notice's
 * second sentence asks for one. Invented sentences.
 */

import { afterEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { ErrorNotice } from '@/components/ui/error-notice';
import { describeReadFailure, RELOAD_LABEL, RETRY_LABEL } from '@/lib/utils/statesNarrative';

const consequence = 'Le voci non sono state lette.';

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('the action of a failed read', () => {
  it('should reload the page when the surface has nothing to retry', () => {
    const reload = vi.fn();
    vi.stubGlobal('location', { reload });
    render(<ErrorNotice notice={describeReadFailure({ consequence })} />);

    fireEvent.click(screen.getByRole('button', { name: RELOAD_LABEL }));

    expect(reload).toHaveBeenCalledOnce();
  });

  it('should offer «Riprova» alone when the surface can re-run its query', () => {
    const onRetry = vi.fn();
    render(<ErrorNotice notice={describeReadFailure({ consequence, canRetry: true })} onRetry={onRetry} />);

    fireEvent.click(screen.getByRole('button', { name: RETRY_LABEL }));

    expect(onRetry).toHaveBeenCalledOnce();
    expect(screen.queryByRole('button', { name: RELOAD_LABEL })).toBeNull();
  });

  it('should carry the action in the phone row’s panel too', () => {
    render(<ErrorNotice collapse={{ id: 'voce', open: true, mounted: true, failed: true, onOpenChange: () => {} }} notice={describeReadFailure({ consequence })} />);

    expect(screen.getByRole('button', { name: RELOAD_LABEL })).toBeDefined();
  });

  it('should still offer the reload when a label has no handler behind it', () => {
    render(<ErrorNotice notice={describeReadFailure({ consequence, canRetry: true })} />);

    expect(screen.getAllByRole('button').map((button) => button.textContent)).toEqual([RELOAD_LABEL]);
  });
});
