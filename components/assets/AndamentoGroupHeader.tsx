'use client';

/**
 * The class headers of Patrimonio › Andamento's instrument view, «Raggruppa per classe» (owner, 2026-11-30):
 * the instruments of one class sit under a header with the class's chip — its chart colour, as in Posizioni —
 * and the count, and the group opens and closes. One header for the table (`tr`) and one for the rows below
 * `desktop:` (`li`); `listEntries` is the ONE place that says which headers and rows are on screen.
 */
import { ChevronDown, ChevronRight } from 'lucide-react';
import { groupRowsByClass, type AndamentoRow } from '@/lib/utils/andamentoMatrix';
import { AssetClassChip } from '@/components/assets/AssetRow';
import { formatHoldingCounts } from '@/lib/utils/patrimonioNarrative';
import { cn } from '@/lib/utils';

export type ListEntry =
  | { kind: 'header'; key: string; cls: string | null; instruments: number; loans: number; collapsed: boolean }
  | { kind: 'row'; row: AndamentoRow; index: number };

/** The group key of a class, `''` for the rows whose class is not known. */
export const groupKey = (cls: string | null): string => cls ?? '';

/**
 * What is drawn, in order: the rows alone, or — grouped — each class's header and, unless the group is
 * closed, its rows. `index` counts the rows ON SCREEN, which is what the roving focus counts.
 */
export function listEntries(rows: readonly AndamentoRow[], grouped: boolean, collapsed: ReadonlySet<string>): ListEntry[] {
  let index = 0;
  if (!grouped) return rows.map((row) => ({ kind: 'row', row, index: index++ }));
  return groupRowsByClass(rows).flatMap((group) => {
    const key = groupKey(group.cls);
    const closed = collapsed.has(key);
    return [
      { kind: 'header', key, cls: group.cls, instruments: group.rows.filter((row) => !row.isLoan).length, loans: group.rows.filter((row) => row.isLoan).length, collapsed: closed } as ListEntry,
      ...(closed ? [] : group.rows.map((row): ListEntry => ({ kind: 'row', row, index: index++ }))),
    ];
  });
}

interface HeaderProps {
  entry: Extract<ListEntry, { kind: 'header' }>;
  onToggle(key: string): void;
  className?: string;
}

function HeaderButton({ entry, onToggle, className }: HeaderProps) {
  const Chevron = entry.collapsed ? ChevronRight : ChevronDown;
  return (
    <button
      type="button"
      onClick={() => onToggle(entry.key)}
      aria-expanded={!entry.collapsed}
      className={cn('flex w-full items-center gap-2 px-1.5 py-2 text-left hover:bg-muted/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring', className)}
    >
      <Chevron className="h-3.5 w-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
      {entry.cls ? <AssetClassChip assetClass={entry.cls} /> : <span className="text-[11px] font-medium text-foreground">Altro</span>}
      <span className="text-[11px] text-muted-foreground">
        {formatHoldingCounts(entry.instruments, 0, entry.loans)}
      </span>
    </button>
  );
}

/** A header row of the table: one cell across every column, the muted surface of Posizioni's groups. */
export function AndamentoGroupHeaderRow({ entry, columns, onToggle }: HeaderProps & { columns: number }) {
  return (
    <tr className="border-t border-border bg-muted/40" data-andamento-group={entry.key}>
      <td colSpan={columns} className="p-0">
        <HeaderButton entry={entry} onToggle={onToggle} />
      </td>
    </tr>
  );
}

/** A header of the phone's list: a 44px target. */
export function AndamentoGroupHeaderItem({ entry, onToggle }: HeaderProps) {
  return (
    <li className="bg-muted/40" data-andamento-group={entry.key}>
      <HeaderButton entry={entry} onToggle={onToggle} className="min-h-11" />
    </li>
  );
}
