/**
 * Accesso and Registrazione are on screen before their JavaScript runs. What the reader (or a password
 * manager) types in that second has to reach the form's state, and the submit waits for the handler that
 * will receive it: a native submit would reload the page and lose the fields.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup } from '@testing-library/react';
import { hydrateRoot } from 'react-dom/client';
import { renderToString } from 'react-dom/server';
import { AuthField } from '@/components/auth/AuthField';
import LoginPage from '@/app/login/page';
import RegisterPage from '@/app/register/page';

// The demo button exists only when both variables are set, read when the page module loads.
vi.hoisted(() => {
  process.env.NEXT_PUBLIC_DEMO_EMAIL = 'demo@example.com';
  process.env.NEXT_PUBLIC_DEMO_PASSWORD = 'demo-password';
});
const { signIn, signUp } = vi.hoisted(() => ({ signIn: vi.fn(async () => {}), signUp: vi.fn(async () => {}) }));

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ user: null, loading: false, signIn, signUp }) }));
vi.mock('@/components/layout/ThemePicker', () => ({ ThemePicker: () => null }));

afterEach(() => {
  cleanup();
  document.body.innerHTML = '';
});

function serverHtml(node: React.ReactElement): HTMLDivElement {
  const container = document.createElement('div');
  container.innerHTML = renderToString(node);
  document.body.appendChild(container);
  return container;
}

async function hydrate(container: HTMLDivElement, node: React.ReactElement) {
  await act(async () => {
    hydrateRoot(container, node);
  });
}

describe('a field typed before hydration', () => {
  it('hands the typed value to the form once React takes over', async () => {
    const onChange = vi.fn();
    const field = <AuthField id="email" label="Email" value="" onChange={onChange} />;
    const container = serverHtml(field);
    container.querySelector('input')!.value = 'prova@example.com';

    await hydrate(container, field);

    expect(onChange).toHaveBeenCalledWith('prova@example.com');
  });

  it('stays silent when nothing was typed', async () => {
    const onChange = vi.fn();
    const field = <AuthField id="email" label="Email" value="" onChange={onChange} />;
    const container = serverHtml(field);

    await hydrate(container, field);

    expect(onChange).not.toHaveBeenCalled();
  });
});

describe.each([
  ['login', <LoginPage key="l" />, 4],
  ['register', <RegisterPage key="r" />, 4],
])('the buttons of /%s', (_name, page, expected) => {
  // Submit, Google, «Mostra» and (login) the demo: a press before React is attached would be lost.
  it('are off in the server HTML and on once the page is hydrated', async () => {
    const container = serverHtml(page);
    const buttons = () => [...container.querySelectorAll('button')];

    expect(buttons()).toHaveLength(expected);
    expect(buttons().every((button) => button.disabled)).toBe(true);
    // The fields stay open: typing in that second is what the form keeps.
    expect([...container.querySelectorAll('input')].some((input) => input.disabled)).toBe(false);

    await hydrate(container, page);

    expect(buttons().some((button) => button.disabled)).toBe(false);
  });
});

describe('what was typed before hydration', () => {
  const type = (container: HTMLDivElement, values: Record<string, string>) => {
    for (const [id, value] of Object.entries(values)) container.querySelector<HTMLInputElement>(`#${id}`)!.value = value;
  };
  const submit = async (container: HTMLDivElement) => {
    await act(async () => {
      container.querySelector<HTMLButtonElement>('button[type="submit"]')!.click();
    });
  };

  it('is what /login sends', async () => {
    const page = <LoginPage />;
    const container = serverHtml(page);
    type(container, { email: 'prova@example.com', password: 'parolaprova1' });

    await hydrate(container, page);
    await submit(container);

    expect(signIn).toHaveBeenCalledWith('prova@example.com', 'parolaprova1');
  });

  it('is what /register sends, the two passwords and the name included', async () => {
    const page = <RegisterPage />;
    const container = serverHtml(page);
    type(container, {
      displayName: 'Anna',
      email: 'prova@example.com',
      password: 'parolaprova1',
      confirmPassword: 'parolaprova1',
    });

    await hydrate(container, page);
    await submit(container);

    expect(signUp).toHaveBeenCalledWith('prova@example.com', 'parolaprova1', 'Anna');
  });
});
