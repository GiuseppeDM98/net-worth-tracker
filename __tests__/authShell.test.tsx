/**
 * The entrance of Accesso and Registrazione is the stylesheet's (`auth-rise`, app/globals.css), so that
 * the form is on screen before the page hydrates: an inline `opacity: 0` from a motion component would
 * hide it again.
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { render } from '@testing-library/react';
import { AuthShell } from '@/components/auth/AuthShell';

vi.mock('@/components/layout/ThemePicker', () => ({ ThemePicker: () => null }));

function renderShell() {
  return render(
    <AuthShell
      verdict={{ headline: 'Titolo di prova', tone: 'neutral', sentence: [{ text: 'Frase di prova.' }] }}
      verdictAriaLabel="Verdetto di prova"
      footer={{ question: 'Domanda?', linkLabel: 'Vai', href: '/register' }}
    >
      <form aria-label="Modulo di prova" />
    </AuthShell>,
  );
}

describe('AuthShell entrance', () => {
  it('rises its three blocks with the stylesheet, 80ms apart from 50ms', () => {
    const { getByText, getByRole, container } = renderShell();
    const blocks = [...container.querySelectorAll('.auth-rise')] as HTMLElement[];

    expect(blocks).toHaveLength(3);
    expect(blocks[0].contains(getByText('Net Worth Tracker'))).toBe(true);
    expect(blocks[1].contains(getByRole('form'))).toBe(true);
    expect(blocks[2].contains(getByText('Vai'))).toBe(true);
    expect(blocks.map((block) => block.style.getPropertyValue('--auth-rise-delay'))).toEqual(['50ms', '130ms', '210ms']);
  });

  it('hides nothing with an inline style', () => {
    const { container } = renderShell();
    const hidden = [...container.querySelectorAll<HTMLElement>('*')].filter(
      (element) => element.style.opacity !== '' || element.style.transform !== '',
    );

    expect(hidden).toEqual([]);
  });

  // A filling animation keeps the block on its own layer, and its text is antialiased unlike the rest.
  it('lets go of the block once the rise is over, holding it only during the delay', () => {
    const css = readFileSync(path.resolve(__dirname, '../app/globals.css'), 'utf8');

    expect(css).toMatch(/animation: auth-rise [^;]*\) backwards;/);
  });

  // With less motion asked for, nothing may be left hidden: the class only exists inside the query.
  it('rises only when motion is welcome, and hides nothing outside the keyframes', () => {
    const css = readFileSync(path.resolve(__dirname, '../app/globals.css'), 'utf8').replace(/\r\n/g, '\n');
    const guarded = css.match(/@media \(prefers-reduced-motion: no-preference\) \{\n {2}\.auth-rise \{[^}]*\}\n\}/)?.[0];

    expect(guarded).toContain('animation-delay: var(--auth-rise-delay');
    expect(guarded).not.toContain('opacity');
    expect(css.split('.auth-rise').length - 1).toBe(1);
  });
});
