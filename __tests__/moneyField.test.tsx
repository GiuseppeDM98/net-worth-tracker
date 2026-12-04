/**
 * `MoneyField` (components/ui/path-fields.tsx) — the guided paths' amount of euro: typed the Italian
 * way, echoed as it was read, replaced when the value changes from outside (owner, 2026-12-04).
 */

import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';

vi.mock('@/lib/firebase/config', () => ({ auth: { currentUser: null }, db: {} }));

import { MoneyField } from '@/components/ui/path-fields';

function Host({ initial = null }: { initial?: number | null }) {
  const [value, setValue] = useState<number | null>(initial);
  return (
    <>
      <MoneyField id="amount" label="Premio, in euro" value={value} onChange={setValue} hint="Una volta sola." />
      <output data-testid="value">{value === null ? 'null' : String(value)}</output>
      <button type="button" onClick={() => setValue(750.5)}>
        fuori
      </button>
    </>
  );
}

const field = () => document.getElementById('amount') as HTMLInputElement;
const flat = (text: string | null | undefined) => (text ?? '').replace(/ /g, ' ');

describe('MoneyField', () => {
  it('should read the thousands dot as one, keep what was typed and say what it read', () => {
    render(<Host />);
    fireEvent.change(field(), { target: { value: '12.345,67' } });
    expect(screen.getByTestId('value').textContent).toBe('12345.67');
    expect(field().value).toBe('12.345,67');
    expect(flat(document.getElementById('amount-hint')?.textContent)).toBe('Letto: 12.345,67 €. Una volta sola.');
    expect(field().getAttribute('type')).toBe('text');
    expect(field().getAttribute('inputmode')).toBe('decimal');
  });

  it('should hold a half-typed amount without rewriting it, and give null for what is no amount', () => {
    render(<Host />);
    fireEvent.change(field(), { target: { value: '12.345,' } });
    expect(field().value).toBe('12.345,');
    fireEvent.change(field(), { target: { value: 'abc' } });
    expect(field().value).toBe('abc');
    expect(screen.getByTestId('value').textContent).toBe('null');
    expect(document.getElementById('amount-hint')?.textContent).toBe('Una volta sola.');
  });

  it('should show a restored value, and follow one changed from outside', () => {
    render(<Host initial={1200} />);
    expect(field().value).toBe('1200');
    fireEvent.change(field(), { target: { value: '1.300' } });
    expect(screen.getByTestId('value').textContent).toBe('1300');
    fireEvent.click(screen.getByText('fuori'));
    expect(field().value).toBe('750,5');
  });
});
