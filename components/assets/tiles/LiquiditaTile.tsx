'use client';

import type { Asset } from '@/types/assets';
import { cachedFormatCurrencyEUR } from '@/lib/utils/formatters';
import { describeCashAccounts, formatHoldingCounts } from '@/lib/utils/patrimonioNarrative';
import type { CashAccountsSummary } from '@/lib/utils/patrimonioSummary';
import { cn } from '@/lib/utils';
import { Tile, TILE_FOOTER_ACTION_CLASS, TILE_SUB_EYEBROW_CLASS, type TileCollapse } from '@/components/ui/tile';

interface LiquiditaTileProps {
  summary: CashAccountsSummary;
  /** The account rows' assets, by id — a row opens the account's detail dialog. */
  accountsById: Map<string, Asset>;
  /** `opener` is the control pressed: the page hands the focus back to it when the dialog closes. */
  onSelect: (asset: Asset, opener: HTMLElement) => void;
  onAdd: (opener: HTMLElement) => void;
  /** Mutations are gated in demo mode, like everywhere else. */
  isDemo: boolean;
  /** The row below `desktop:` (`useMobileSections().collapse(id)`); `undefined` at 1440. */
  collapse?: TileCollapse;
  /** What the closed row says beside its eyebrow, in words (The Closed-Row Rule). */
  asideWhenClosed?: string;
  className?: string;
}

/**
 * "Quanto è sui conti?" — the cash accounts one per row with their balance, the total as the
 * tile's KPI (net of any account in the red and of a personal loan) and the share of the total (net of the loans) in the reading. A
 * row's share is of the money HELD, and an account in the red — a credit card — reads «debito».
 * Each row is a button: the account's detail dialog (edit, delete) opens from here.
 */
export function LiquiditaTile({ summary, accountsById, onSelect, onAdd, isDemo, collapse, asideWhenClosed, className }: LiquiditaTileProps) {
  const { accounts } = summary;
  const accountCount = accounts.filter((row) => !row.isLoan).length;
  // A repaid loan keeps its row at zero but is no longer one: the verdict's own count.
  const loanCount = accounts.filter((row) => row.isLoan && row.balance < 0).length;

  return (
    <Tile
      eyebrow="Liquidità"
      collapse={collapse}
      asideWhenClosed={asideWhenClosed}
      aside={formatHoldingCounts(0, accountCount, loanCount) || undefined}
      // The reading's share is net of the loans: one account beside a loan is not «su Conto X» alone.
      reading={describeCashAccounts(summary.shareOfTotal, summary.largest, accountCount === 0 ? 0 : accountCount + loanCount)}
      className={className}
    >
      {accounts.length === 0 ? (
        <p className="mt-3 text-[13px] text-muted-foreground">Nessun conto corrente registrato.</p>
      ) : (
        <>
          <div className="mt-3.5 flex flex-col gap-1.5">
            <p className={TILE_SUB_EYEBROW_CLASS}>{accountCount > 0 ? 'Sui conti' : 'Prestiti'}</p>
            <p className="font-mono text-[22px] font-bold leading-none tracking-[-0.03em] tabular-nums text-foreground">
              {cachedFormatCurrencyEUR(summary.total)}
            </p>
          </div>
          <div className="mt-2.5 flex flex-col divide-y divide-border">
            {accounts.map((account) => {
              const asset = accountsById.get(account.id);
              return (
                <button
                  key={account.id}
                  type="button"
                  onClick={(event) => asset && onSelect(asset, event.currentTarget)}
                  className="-mx-2 flex items-center gap-3 rounded-md px-2 py-[9px] text-left transition-colors hover:bg-muted/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  aria-label={`${account.name}, ${cachedFormatCurrencyEUR(account.balance)}${account.shareOfCash === null ? ', debito' : ''}`}
                >
                  <span className="min-w-0 flex-1 truncate text-[13px] text-foreground">{account.name}</span>
                  <span className="shrink-0 font-mono text-[13px] tabular-nums text-foreground">
                    {cachedFormatCurrencyEUR(account.balance)}
                  </span>
                  <span className="w-[42px] shrink-0 text-right font-mono text-[11px] tabular-nums text-muted-foreground">
                    {account.shareOfCash === null ? 'debito' : `${Math.round(account.shareOfCash)}%`}
                  </span>
                </button>
              );
            })}
          </div>
        </>
      )}
      <p className="mt-auto border-t border-border pt-3.5 text-[11px] text-muted-foreground">
        {accountCount > 0 && 'Un conto si apre sul suo dettaglio · '}
        <button
          type="button"
          onClick={(event) => onAdd(event.currentTarget)}
          disabled={isDemo}
          title={isDemo ? 'Non disponibile in modalità demo' : undefined}
          className={cn(TILE_FOOTER_ACTION_CLASS, 'disabled:opacity-50')}
        >
          Aggiungi conto
        </button>
      </p>
    </Tile>
  );
}
