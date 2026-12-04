/**
 * A dividend's details, opened from a table row or a mobile card, with its edit and its delete.
 *
 * «Elimina» is here too (2026-12-04): below `desktop:` this is the only place a payment is acted on. It
 * arms in the footer and the reading says what the second press does, as Tracciamento's detail.
 *
 * It grows from the row that opened it: the caller resolves `triggerOrigin` at the click
 * (`resolveCenteredModalOrigin`), so the origin is on the window from its first frame.
 *
 * A record with a foreign part shows the two withholdings apart; a converted one says its rate
 * and where it came from (the statement's credit, the ECB of the payment day, the latest ECB).
 */
'use client';

import { useRef, useState, type RefObject } from 'react';
import { Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ResponsiveModal } from '@/components/ui/responsive-modal';
import { formatCurrency, formatDate } from '@/lib/utils/formatters';
import { getItalyDateIso, toDate } from '@/lib/utils/dateHelpers';
import { describeTradeFx } from '@/lib/utils/tradeFx';
import { Dividend } from '@/types/dividend';
import { accruedEditBlock, dividendRowTypeLabel, isTradeOwnedDividend } from '@/lib/utils/accruedRows';
import { useArmedDelete } from '@/lib/hooks/useArmedDelete';
import { TILE_SUB_EYEBROW_CLASS } from '@/components/ui/tile';
import { cn } from '@/lib/utils';
import { dividendDeleteConsequence, dividendRowName } from './dividendDelete';

const FIGURE_CLASS = 'font-mono text-[13px] font-medium tabular-nums';

interface DividendRecordDetailsDialogProps {
  open: boolean;
  dividend: Dividend | null;
  onOpenChange: (open: boolean) => void;
  onEdit: (dividend: Dividend) => void;
  /** Runs after the second press, with the detail already closing. */
  onDelete: (dividend: Dividend) => void;
  isDemo?: boolean;
  /** Provisional inflation-linked coupons: opens the FOI-rate dialog from here. */
  onSetInflationRate?: (dividend: Dividend) => void;
  triggerOrigin?: string;
  /** The row's button that opened the record, so the focus goes back to it on close. */
  returnFocusTo?: RefObject<HTMLElement | null>;
}

export function DividendRecordDetailsDialog({
  open,
  dividend,
  onOpenChange,
  onEdit,
  onDelete,
  isDemo = false,
  onSetInflationRate,
  triggerOrigin,
  returnFocusTo,
}: DividendRecordDetailsDialogProps) {
  const deleteRef = useRef<HTMLButtonElement | null>(null);
  const { armed, onClick: onArmedClick, onBlur } = useArmedDelete(deleteRef, () => {
    if (!dividend) return;
    onOpenChange(false);
    onDelete(dividend);
  });
  // «Disarmed» is a phase of one opening: settled during render, forgotten on close.
  const [wasArmed, setWasArmed] = useState(false);
  if (armed && !wasArmed) setWasArmed(true);
  if (!open && wasArmed) setWasArmed(false);

  if (!dividend) return null;

  const grossAmount = dividend.grossAmountEur ?? dividend.grossAmount;
  const taxAmount = dividend.taxAmountEur ?? dividend.taxAmount;
  const netAmount = dividend.netAmountEur ?? dividend.netAmount;
  const foreignTax =
    dividend.foreignTaxAmount !== undefined ? (dividend.foreignTaxAmountEur ?? dividend.foreignTaxAmount) : undefined;
  const fxLine = describeDividendRate(dividend);
  // A bond's rateo (2026-12-01) is edited through its trade, or only deleted once unlinked.
  const editBlock = accruedEditBlock(dividend);
  const rowName = dividendRowName(dividend);
  const idleReading = dividend.isProvisional
    ? 'La cedola è provvisoria: manca il dato d’inflazione del periodo, quindi il netto qui sotto è una stima, non l’incasso finale.'
    : `${dividend.assetName}. Il netto è già al netto della ritenuta e, per una valuta estera, convertito al cambio del pagamento.`;

  return (
    <ResponsiveModal
      open={open}
      onClose={() => onOpenChange(false)}
      eyebrow={`Dividendi · ${dividendRowTypeLabel(dividend)}${dividend.isProvisional ? ' · Provvisoria' : ''}`}
      title={dividend.assetTicker}
      // The modal's one live region: armed it says the consequence, let go it says nothing was deleted.
      reading={
        armed
          ? { narrative: [{ text: dividendDeleteConsequence(dividend) }], tone: 'negative' }
          : wasArmed
            ? `Eliminazione annullata. ${idleReading}`
            : idleReading
      }
      width="md"
      triggerOrigin={triggerOrigin}
      returnFocusTo={returnFocusTo}
      footer={
        <>
          {editBlock && <p className="text-[12px] leading-[1.4] text-muted-foreground">{editBlock}</p>}
          {!isTradeOwnedDividend(dividend) && (
            <Button
              ref={deleteRef}
              type="button"
              variant={armed ? 'destructive' : 'outline'}
              className={cn(!armed && 'text-destructive hover:text-destructive')}
              onClick={onArmedClick}
              onBlur={onBlur}
              disabled={isDemo}
              aria-pressed={armed}
              aria-label={isDemo ? 'Elimina — non disponibile in modalità demo' : armed ? `Premi di nuovo per eliminare ${rowName}` : `Elimina ${rowName}`}
            >
              {!armed && <Trash2 className="mr-2 h-4 w-4" aria-hidden="true" />}
              {armed ? 'Premi di nuovo per eliminare' : 'Elimina'}
            </Button>
          )}
          {!editBlock && (
            <Button
              variant="outline"
              disabled={isDemo}
              onClick={() => {
                onOpenChange(false);
                onEdit(dividend);
              }}
            >
              Modifica
            </Button>
          )}
          {dividend.isProvisional && onSetInflationRate && (
            <Button
              onClick={() => {
                onOpenChange(false);
                onSetInflationRate(dividend);
              }}
            >
              Imposta inflazione
            </Button>
          )}
        </>
      }
    >
        {/* Two `bg-muted` blocks, never bordered cards inside a modal (doc/guide/dialog.md); the
            labels inside are the tile's sub-eyebrow, the figures the mono face. The withholding
            is muted like the table's: a tax is not a loss. */}
        <div className="grid gap-4 desktop:grid-cols-[minmax(0,1.2fr)_minmax(0,0.8fr)]">
          <div className="space-y-4 rounded-lg bg-muted p-4">
            <div className="space-y-1.5">
              <p className={TILE_SUB_EYEBROW_CLASS}>Date</p>
              <dl className="grid gap-3 sm:grid-cols-2">
                <div>
                  <dt className="text-[12px] text-muted-foreground">Ex-date</dt>
                  <dd className={FIGURE_CLASS}>{formatDate(toDate(dividend.exDate))}</dd>
                </div>
                <div>
                  <dt className="text-[12px] text-muted-foreground">Pagamento</dt>
                  <dd className={FIGURE_CLASS}>{formatDate(toDate(dividend.paymentDate))}</dd>
                </div>
              </dl>
            </div>

            <div className="space-y-1.5 border-t border-border pt-4">
              <p className={TILE_SUB_EYEBROW_CLASS}>Quantità e base</p>
              <dl className="grid gap-3 sm:grid-cols-2">
                <div>
                  <dt className="text-[12px] text-muted-foreground">Unità al pagamento</dt>
                  <dd className={FIGURE_CLASS}>{dividend.quantity}</dd>
                </div>
                <div>
                  <dt className="text-[12px] text-muted-foreground">Costo storico per unità</dt>
                  <dd className={cn(FIGURE_CLASS, dividend.costPerShare === undefined && 'text-muted-foreground')}>
                    {dividend.costPerShare !== undefined ? formatCurrency(dividend.costPerShare) : '—'}
                  </dd>
                </div>
              </dl>
            </div>
          </div>

          <div className="space-y-4 rounded-lg bg-muted p-4">
            <div>
              <p className={TILE_SUB_EYEBROW_CLASS}>Netto</p>
              <p className={cn('mt-1.5 font-mono text-[22px] font-bold leading-none tracking-[-0.03em] tabular-nums', netAmount < 0 ? 'text-foreground' : 'text-positive')}>
                {formatCurrency(netAmount)}
              </p>
              {dividend.currency.toUpperCase() !== 'EUR' && dividend.netAmountEur !== undefined && (
                <p className="mt-1.5 text-[12px] text-muted-foreground">
                  Originale <span className="font-mono tabular-nums">{formatCurrency(dividend.netAmount, dividend.currency)}</span>
                </p>
              )}
              {fxLine && (
                <p className="mt-1 font-mono text-[12px] tabular-nums text-muted-foreground" data-testid="dividend-record-fx">
                  {fxLine}
                </p>
              )}
            </div>

            <dl className="space-y-2 border-t border-border pt-4">
              <div className="flex items-center justify-between gap-4">
                <dt className="text-[13px] text-muted-foreground">Lordo per unità</dt>
                <dd className={FIGURE_CLASS}>{formatCurrency(dividend.dividendPerShare, dividend.currency, 4)}</dd>
              </div>
              <div className="flex items-center justify-between gap-4">
                <dt className="text-[13px] text-muted-foreground">Lordo totale</dt>
                <dd className={FIGURE_CLASS}>{formatCurrency(grossAmount)}</dd>
              </div>
              {foreignTax !== undefined ? (
                <>
                  <div className="flex items-center justify-between gap-4">
                    <dt className="text-[13px] text-muted-foreground">Ritenuta estera</dt>
                    <dd className={cn(FIGURE_CLASS, 'text-muted-foreground')}>{formatCurrency(foreignTax)}</dd>
                  </div>
                  <div className="flex items-center justify-between gap-4">
                    <dt className="text-[13px] text-muted-foreground">Ritenuta italiana</dt>
                    <dd className={cn(FIGURE_CLASS, 'text-muted-foreground')}>{formatCurrency(taxAmount - foreignTax)}</dd>
                  </div>
                </>
              ) : (
                <div className="flex items-center justify-between gap-4">
                  <dt className="text-[13px] text-muted-foreground">Ritenute</dt>
                  <dd className={cn(FIGURE_CLASS, 'text-muted-foreground')}>{formatCurrency(taxAmount)}</dd>
                </div>
              )}
            </dl>
          </div>
        </div>

        {dividend.notes && (
          <div className="mt-4 rounded-lg bg-muted p-4">
            <p className={TILE_SUB_EYEBROW_CLASS}>Note</p>
            <p className="mt-1.5 text-[13px] leading-[1.45]">{dividend.notes}</p>
          </div>
        )}

    </ResponsiveModal>
  );
}

/**
 * The record's rate and its source. A latest-ECB rate on a payment still to come is a placeholder
 * the payment day replaces, and says so; a record with no source (EUR, or announced before the
 * sources existed) has no line.
 */
function describeDividendRate(dividend: Dividend): string | null {
  if (!dividend.fxSource || dividend.exchangeRate === undefined) return null;
  const paymentDay = toDate(dividend.paymentDate);
  if (dividend.fxSource === 'ecb-latest' && getItalyDateIso(paymentDay) > getItalyDateIso()) {
    return 'Cambio di oggi: quello del giorno di pagamento lo applico quando arriva.';
  }
  return describeTradeFx(dividend.currency, dividend.exchangeRate, dividend.fxSource, paymentDay);
}
