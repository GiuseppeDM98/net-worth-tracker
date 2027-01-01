/**
 * `RingChart` (components/ui/ring-chart.tsx, DESIGN.md → The Ring Rule, 2026-11-12): the text
 * alternative, one circle per part, nothing under two parts, the figure inside the hole or above the
 * ring, and the arcs that do not draw themselves on mount. The pure module is `ringChart.test.ts`.
 * Seen red on 2026-11-15: C1-C2 with a ring rendered for one part, C3-C4 with the figure always in
 * the hole, C5 with `reducedMotion` ignored.
 * C6 (2027-01-01), where a costume's ornament may sit: seen red with the class dropped and with the attribute never written.
 */

import { afterEach, describe, expect, it, vi } from 'vitest';
import { render } from '@testing-library/react';

const reducedMotion = vi.hoisted(() => ({ value: false }));
vi.mock('framer-motion', async (importOriginal) => {
  const actual = await importOriginal<typeof import('framer-motion')>();
  return { ...actual, useReducedMotion: () => reducedMotion.value };
});

import { RingChart } from '@/components/ui/ring-chart';
import type { RingSegment } from '@/lib/utils/ringChart';

const NBSP = ' ';

const INCOME: RingSegment[] = [
  { key: 'stipendio', label: 'Stipendio', value: 2880, color: 'var(--chart-2)' },
  { key: 'dividendi', label: 'Dividendi', value: 560, color: 'var(--chart-7)' },
  { key: 'affitto', label: 'Affitto', value: 360, color: 'var(--chart-6)' },
  { key: 'altro', label: 'Altro', value: 200, color: 'var(--chart-3)' },
];

afterEach(() => {
  reducedMotion.value = false;
});

describe('RingChart', () => {
  it('C1: is one named image with one circle per part', () => {
    const { container } = render(<RingChart segments={INCOME} centerValue={4000} centerLabel="entrate" ariaLabel="Entrate per categoria" />);
    const images = container.querySelectorAll('svg[role="img"]');
    expect(images).toHaveLength(1);
    expect(images[0].getAttribute('aria-label')).toBe(
      `Entrate per categoria: Stipendio 72%, Dividendi 14%, Affitto 9%, Altro 5%; entrate 4000${NBSP}€`,
    );
    expect(images[0].querySelectorAll('circle')).toHaveLength(4);
  });

  it('C2: draws nothing with a single part', () => {
    const { container } = render(
      <RingChart segments={[INCOME[0]]} centerValue={2880} centerLabel="entrate" ariaLabel="Entrate per categoria" />,
    );
    expect(container.innerHTML).toBe('');
  });

  it('C3: abbreviates the figure to what a 120px hole holds', () => {
    const { container } = render(
      <RingChart segments={INCOME} centerValue={31900} centerLabel="entrate" ariaLabel="Entrate per categoria" />,
    );
    expect(container.querySelector('[data-ring]')?.getAttribute('data-ring-max-chars')).toBe('7');
    expect(container.querySelector('[data-ring-center="hole"]')?.textContent).toBe(`31,9k${NBSP}€`);
    expect(container.querySelector('[data-ring-center="above"]')).toBeNull();
  });

  it('C4: stands the figure above a 72px ring when no form fits, and leaves the hole empty', () => {
    const { container } = render(
      <RingChart segments={INCOME} centerValue={821} centerLabel="versati" ariaLabel="Versato" size={72} />,
    );
    expect(container.querySelector('[data-ring-center="hole"]')).toBeNull();
    const above = container.querySelector('[data-ring-center="above"]');
    expect(above?.textContent).toBe(`821${NBSP}€ versati`);
  });

  it('C5: carries the final dashes on the first render, and jumps under reduced motion', () => {
    const { container, unmount } = render(
      <RingChart segments={INCOME} centerValue={4000} centerLabel="entrate" ariaLabel="Entrate per categoria" />,
    );
    const first = container.querySelector('circle') as SVGCircleElement;
    expect(first.style.strokeDasharray).toBe('71 29');
    expect(first.style.strokeDashoffset).toBe('0');
    expect(first.style.transition).toContain('stroke-dasharray 400ms');
    unmount();

    reducedMotion.value = true;
    const reduced = render(<RingChart segments={INCOME} centerValue={4000} centerLabel="entrate" ariaLabel="Entrate per categoria" />);
    expect((reduced.container.querySelector('circle') as SVGCircleElement).style.transition).toBe('none');
  });

  it('C6: offers a costume the band inside its arcs, unless the figure in the hole reaches it', () => {
    const boxOf = (centerValue: number, size?: number) => {
      const { container, unmount } = render(<RingChart segments={INCOME} centerValue={centerValue} centerLabel="entrate" ariaLabel="Entrate per categoria" size={size} />);
      const box = container.querySelector('.costume-ring')!;
      const answer = { ornament: box.getAttribute('data-ring-ornament'), figure: box.querySelector('[data-ring-center="hole"]')?.textContent, children: [...box.children].map((node) => node.tagName) };
      unmount();
      return answer;
    };
    // «9 €», three characters: the whole ornament. «31,9k €», the hole's seven: none of it.
    expect(boxOf(9)).toEqual({ ornament: null, figure: `9${NBSP}€`, children: ['svg', 'DIV'] });
    expect(boxOf(31900)).toEqual({ ornament: 'off', figure: `31,9k${NBSP}€`, children: ['svg', 'DIV'] });
    // The figure stands above a 72px ring: its hole is empty.
    expect(boxOf(821, 72)).toEqual({ ornament: null, figure: undefined, children: ['svg'] });
  });
});
