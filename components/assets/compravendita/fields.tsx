'use client';

/**
 * The date fields only the Compravendita screens use: an event's date and a series' first date. The
 * category picker is a module of its own, CategoryField.tsx, because Impostazioni mounts it too and must
 * not load what these import. Module-level, controlled, no state of their own — the draft is the
 * reducer's (lib/utils/realEstateOperationDraft.ts). The number input and the account picker every guided
 * path shares live in components/ui/path-fields.tsx (2026-11-20).
 * A choice as rows is the shared `ChoiceList` (components/ui/choice-list.tsx, since 2026-11-07).
 */

import { firstDateOf } from '@/lib/utils/realEstateOperationPlan';
import { END_OF_MONTH_HINT, END_OF_MONTH_LABEL } from '@/lib/utils/realEstateOperationNarrative';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { PATH_FIELD_HEIGHT_CLASS } from '@/components/ui/path-fields';

/** A labelled date input. No ceiling: an event may be dated ahead (owner, 2026-12-04). */
export function DateField({ id, label, value, onChange }: { id: string; label: string; value: string; onChange: (iso: string) => void }) {
  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={id}>{label}</Label>
      <Input id={id} type="date" className={PATH_FIELD_HEIGHT_CLASS} value={value} onChange={(event) => onChange(event.target.value)} />
    </div>
  );
}

/**
 * A series' first date with its «L'ultimo giorno di ogni mese» tick (owner, 2026-12-04). With the tick
 * on the date shown IS the one written: a day picked inside a month snaps to that month's end.
 */
export function SeriesStartField({
  id,
  label,
  value,
  endOfMonth,
  onChange,
}: {
  id: string;
  label: string;
  value: string;
  endOfMonth: boolean;
  onChange: (next: { firstIso: string; endOfMonth: boolean }) => void;
}) {
  return (
    <div className="flex flex-col gap-2">
      <DateField id={id} label={label} value={value} onChange={(iso) => onChange({ firstIso: firstDateOf(iso, endOfMonth), endOfMonth })} />
      <div className="flex items-start gap-3">
        <Checkbox id={`${id}-eom`} checked={endOfMonth} onCheckedChange={(checked) => onChange({ firstIso: firstDateOf(value, checked === true), endOfMonth: checked === true })} className="mt-0.5" />
        <Label htmlFor={`${id}-eom`} className="flex min-h-11 flex-1 cursor-pointer flex-col items-start gap-0.5 desktop:min-h-0">
          <span className="text-[14px] font-medium text-foreground">{END_OF_MONTH_LABEL}</span>
          <span className="text-[13px] font-normal text-muted-foreground">{END_OF_MONTH_HINT}</span>
        </Label>
      </div>
    </div>
  );
}
