'use client';

/**
 * «Ticker o ISIN» of one LEAF of the targets (2026-11-23): a class without subcategories, a
 * subcategory without specific assets, a specific asset. Optional; what it holds is upper-cased on
 * blur and checked by «Salva» (`findTargetProblem`). The caller decides the row's layout through
 * `className`: below `desktop:` the field takes the row's second line.
 */

import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';
import { INSTRUMENT_CODE_MAX } from '@/lib/utils/instrumentCodes';
import { INTERACTIVE_CONTROL_CLASS } from '@/components/settings/tabs/shared';

export const INSTRUMENT_CODE_LABEL = 'Ticker o ISIN';

/** Below `desktop:` the last, full-width line of its wrapping row; beside the percentage from it. */
export const INSTRUMENT_CODE_ROW_CLASS = 'order-last basis-full desktop:order-none desktop:basis-44';

export interface InstrumentCodeFieldProps {
  id: string;
  /** Whose code it is; absent when a visible label names the field. */
  of?: string;
  value: string;
  onChange: (value: string) => void;
  className?: string;
}

export function InstrumentCodeField({ id, of, value, onChange, className }: InstrumentCodeFieldProps) {
  return (
    <Input
      id={id}
      placeholder="es. ALFA.MI o IE00…"
      aria-label={of ? `${INSTRUMENT_CODE_LABEL} di ${of}` : undefined}
      maxLength={INSTRUMENT_CODE_MAX}
      autoComplete="off"
      spellCheck={false}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      onBlur={() => {
        const upper = value.trim().toUpperCase();
        if (upper !== value) onChange(upper);
      }}
      className={cn('h-11 font-mono text-sm desktop:h-9', INTERACTIVE_CONTROL_CLASS, className)}
    />
  );
}

/** What the field is for, once per open class, under the first field it shows. */
export function InstrumentCodeHelp() {
  return (
    <p className="basis-full text-[11px] leading-[1.4] text-muted-foreground">
      Facoltativo: lo strumento che vuoi qui. Un ticker fissa listino e valuta (un simbolo del Nasdaq è in dollari); un
      ISIN lascia il listino alla borsa che indichi al Consulente.
    </p>
  );
}
