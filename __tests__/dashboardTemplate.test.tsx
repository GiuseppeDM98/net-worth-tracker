/**
 * Which first frame the dashboard's template leaves alone (app/dashboard/template.tsx): the document of a route whose HTML
 * carries the figures. From `opacity: 0` they would wait for the hydration. Every other mount keeps its fade.
 *
 * Mutations that turn it red: the seeded route no longer asked; the hydration no longer asked (a page reached from the login
 * would lose its fade).
 */
import { act, render } from '@testing-library/react';
import { hydrateRoot } from 'react-dom/client';
import { renderToString } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

const route = vi.hoisted(() => ({ pathname: '/dashboard' }));
vi.mock('next/navigation', () => ({ usePathname: () => route.pathname }));

import DashboardTemplate from '@/app/dashboard/template';

const PAGE = <DashboardTemplate><p>cifre</p></DashboardTemplate>;
const FADES = /opacity:\s?0/;

describe('the first frame of a dashboard page', () => {
  it.each([
    ['/dashboard', false],
    ['/dashboard/history', true],
  ])('should fade in the HTML of %s: %s', (pathname, isFaded) => {
    route.pathname = pathname;
    expect(FADES.test(renderToString(PAGE))).toBe(isFaded);
  });

  it('should hydrate the seeded document as the server wrote it', async () => {
    route.pathname = '/dashboard';
    const container = document.createElement('div');
    container.innerHTML = renderToString(PAGE);
    const written = container.innerHTML;
    const onRecoverableError = vi.fn();
    const root = await act(async () => hydrateRoot(container, PAGE, { onRecoverableError }));
    expect(container.innerHTML).toBe(written);
    expect(onRecoverableError).not.toHaveBeenCalled();
    await act(async () => root.unmount());
  });

  it('should fade when a navigation mounts the Panoramica, from the login too', () => {
    route.pathname = '/dashboard';
    const { container } = render(PAGE);
    expect(container.querySelector('p')!.parentElement).not.toBe(container);
  });
});
