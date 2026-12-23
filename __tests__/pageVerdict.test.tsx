/**
 * components/ui/page-verdict.tsx — the binding line (DESIGN.md → The Binding-Clause Rule): under the strip and
 * before the scope, outside «Il perché», open or closed; absent while the clause itself is in view.
 *
 * Seen red on 2026-12-23 with the line drawn inside the rest's span.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { PageVerdict } from '@/components/ui/page-verdict';
import { VerdictStrip } from '@/components/ui/verdict-strip';
import type { PageVerdictModel } from '@/lib/utils/narrative';

const VERDICT: PageVerdictModel = {
  headline: 'Dicembre è in calo.',
  tone: 'negative',
  sentence: [
    { text: 'Il patrimonio vale ' },
    { text: '50.000 €', mono: true },
    { text: '.' },
    { text: ' Hai pagato ' },
    { text: '300 €', mono: true, binding: true },
    { text: ' di tasse sulla vendita.' },
  ],
  leadLength: 3,
  restLabel: 'le tasse',
  bindingLine: [{ text: 'Tasse sulla vendita: ' }, { text: '300 €', mono: true }],
};

function draw(verdict: PageVerdictModel, collapse: { open: boolean } | null) {
  const { container } = render(
    <PageVerdict
      verdict={verdict}
      ariaLabel="Verdetto del mese"
      strip={<VerdictStrip figures={[{ label: 'Questo mese', value: -1200, format: 'signed-currency', opens: 'perche' }]} onOpen={vi.fn()} />}
      scope={<p data-testid="scope">in calendario</p>}
      restCollapse={collapse ? { id: 'perche', open: collapse.open, mounted: true, failed: false, onOpenChange: vi.fn() } : undefined}
    />,
  );
  return { container, line: container.querySelector('[data-verdict-binding]') };
}

/** True when `a` comes before `b` in the document and does not hold it. */
const precedes = (a: Element, b: Element) =>
  Boolean(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING) && !a.contains(b);

afterEach(cleanup);

describe('PageVerdict — the binding line', () => {
  it('should stand between the strip and the scope while the clause waits behind «Il perché»', () => {
    const { container, line } = draw(VERDICT, { open: false });
    expect(line?.textContent?.replace(/\s/g, ' ')).toMatch(/^Tasse sulla vendita: 300 ?€$/);
    expect(precedes(screen.getByRole('list', { name: 'Le cifre del verdetto' }), line!)).toBe(true);
    expect(precedes(line!, screen.getAllByTestId('scope')[0])).toBe(true);
    expect(screen.getByRole('button', { name: 'Il perché · le tasse' }).getAttribute('aria-expanded')).toBe('false');
    expect(container.querySelector('#perche-panel')?.getAttribute('data-state')).toBe('closed');
    expect(line!.classList.contains('desktop:hidden')).toBe(true);
  });

  it('should stay when «Il perché» is open, outside the panel', () => {
    const { container, line } = draw(VERDICT, { open: true });
    const panel = container.querySelector('#perche-panel')!;
    expect(panel.getAttribute('data-state')).toBe('open');
    expect(line).not.toBeNull();
    expect(panel.contains(line)).toBe(false);
  });

  it('should be absent while the clause is in the first sentence', () => {
    const { line } = draw({ ...VERDICT, sentence: [...VERDICT.sentence, { text: ' Il resto è mercato.' }], leadLength: 6 }, { open: false });
    expect(screen.getByRole('button', { name: /^Il perché/ })).toBeTruthy();
    expect(line).toBeNull();
  });

  it('should be absent without a collapse: one paragraph with the whole sentence', () => {
    const { container, line } = draw(VERDICT, null);
    expect(line).toBeNull();
    const paragraphs = [...container.querySelectorAll('p')].filter((node) => node.getAttribute('data-testid') !== 'scope');
    expect(paragraphs).toHaveLength(1);
    expect(paragraphs[0].textContent).toContain('di tasse sulla vendita.');
  });
});
