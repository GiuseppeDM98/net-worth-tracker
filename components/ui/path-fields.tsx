'use client';

/**
 * The fields the guided paths share (Compravendita, the plan of accumulation): a money or number input
 * and the account picker. Module-level, controlled, no state of their own — each path's draft is its
 * reducer's. Compravendita's date pickers stay in components/assets/compravendita/fields.tsx, its
 * category picker in components/assets/compravendita/CategoryField.tsx.
 */

import { useState } from 'react';

import type { Asset } from '@/types/assets';
import { amountFieldText, amountNeedsEcho, parseItalianAmount } from '@/lib/utils/italianAmount';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { formatCurrency } from '@/lib/utils/formatters';

/** 44 px to touch below `desktop:`, 36 px from it. */
export const PATH_FIELD_HEIGHT_CLASS = 'h-11 desktop:h-9';

/** '' → null, a number otherwise: an empty field is «not typed», never 0. */
export function numberOrNull(value: string): number | null {
  const parsed = Number(value.replace(',', '.'));
  return value.trim() === '' || !Number.isFinite(parsed) ? null : parsed;
}

/** A labelled number input; `hint` is the line under it. */
export function NumberField({
  id,
  label,
  value,
  onChange,
  hint,
  step = '0.01',
  min = 0,
  placeholder,
}: {
  id: string;
  label: string;
  value: number | null;
  onChange: (value: number | null) => void;
  hint?: string | null;
  step?: string;
  min?: number;
  placeholder?: string;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={id}>{label}</Label>
      <Input
        id={id}
        type="number"
        inputMode="decimal"
        step={step}
        min={min}
        placeholder={placeholder}
        className={PATH_FIELD_HEIGHT_CLASS}
        value={value ?? ''}
        onChange={(event) => onChange(numberOrNull(event.target.value))}
        aria-describedby={hint ? `${id}-hint` : undefined}
      />
      {hint && (
        <p id={`${id}-hint`} className="text-[12px] text-muted-foreground">
          {hint}
        </p>
      )}
    </div>
  );
}

/**
 * A labelled amount of euro, typed the Italian way (lib/utils/italianAmount.ts): a text field, so the
 * thousands dot is read as one, and under it the amount as it was read — the check before «Avanti».
 * The text typed is the field's own; a value changed from outside (a restored draft, the mortgage
 * derived from its percentage) replaces it.
 */
export function MoneyField({
  id,
  label,
  value,
  onChange,
  hint,
  placeholder,
}: {
  id: string;
  label: string;
  value: number | null;
  onChange: (value: number | null) => void;
  hint?: string | null;
  placeholder?: string;
}) {
  const [typed, setTyped] = useState(() => amountFieldText(value));
  const text = parseItalianAmount(typed) === value ? typed : amountFieldText(value);
  const echo = amountNeedsEcho(text, value) ? `Letto: ${formatCurrency(value as number)}.` : null;
  const line = [echo, hint].filter(Boolean).join(' ');
  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={id}>{label}</Label>
      <Input
        id={id}
        type="text"
        inputMode="decimal"
        autoComplete="off"
        placeholder={placeholder}
        className={PATH_FIELD_HEIGHT_CLASS}
        value={text}
        onChange={(event) => {
          setTyped(event.target.value);
          onChange(parseItalianAmount(event.target.value));
        }}
        aria-describedby={line ? `${id}-hint` : undefined}
      />
      {line && (
        <p id={`${id}-hint`} className="text-[12px] text-muted-foreground">
          {line}
        </p>
      )}
    </div>
  );
}

/** The cash accounts, with today's balance: where the money leaves or lands. */
export function AccountField({ id, label, accounts, value, onChange }: { id: string; label: string; accounts: readonly Asset[]; value: string; onChange: (id: string) => void }) {
  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={id}>{label}</Label>
      <Select value={value || undefined} onValueChange={onChange}>
        <SelectTrigger id={id} className={PATH_FIELD_HEIGHT_CLASS}>
          <SelectValue placeholder="Scegli il conto" />
        </SelectTrigger>
        <SelectContent>
          {accounts.map((account) => (
            <SelectItem key={account.id} value={account.id}>
              {account.name} · {formatCurrency(account.quantity)}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}
