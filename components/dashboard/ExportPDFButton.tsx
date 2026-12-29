/**
 * PDF export trigger button for portfolio snapshots
 *
 * Simple wrapper that opens PDFExportDialog modal.
 * Dialog handles the actual PDF generation logic; the press also starts downloading the PDF
 * engine, which is not in the page's initial JavaScript (`loadPDFGenerator`), and asks for the
 * dialog's own code, which is not there either.
 */
'use client';

import { useRef, useState } from 'react';
import { Button, type buttonVariants } from '@/components/ui/button';
import type { VariantProps } from 'class-variance-authority';
import { FileText } from 'lucide-react';
import { loadPDFGenerator } from '@/components/pdf/pdfGeneratorLoader';
import { LazyPDFExportDialog } from '@/components/history/lazyHistoryDialogs';
import { requestChunk, useOpenedOnce } from '@/components/ui/lazy-component';
import type { MonthlySnapshot, Asset, AssetAllocationTarget } from '@/types/assets';

interface ExportPDFButtonProps {
  snapshots: MonthlySnapshot[];
  assets: Asset[];
  allocationTargets: AssetAllocationTarget;
  /** The compact page header wants an `outline` at `h-8 text-xs`; the default stays the primary button. */
  variant?: VariantProps<typeof buttonVariants>['variant'];
  className?: string;
  /** Icon size follows the button; the compact header uses 3.5. */
  iconClassName?: string;
  /** Called at the press: the host drops whatever dialog of its own is still on its way. */
  onPress?: () => void;
  /** The rows the report prints are not here (still being read, or not read): a report on nothing would look like one. */
  disabled?: boolean;
  /** Why it is off, said in its accessible name. */
  disabledReason?: string;
  /** A value the host changes when a later press asks for another dialog: this one is dropped. */
  supersededBy?: number;
}

export function ExportPDFButton({
  snapshots,
  assets,
  allocationTargets,
  variant = 'default',
  className,
  iconClassName = 'h-4 w-4',
  onPress,
  disabled = false,
  disabledReason,
  supersededBy,
}: ExportPDFButtonProps) {
  const [dialogOpen, setDialogOpen] = useState(false);
  const dialogMounted = useOpenedOnce(dialogOpen);
  const openerRef = useRef<HTMLElement | null>(null);
  const [seenPress, setSeenPress] = useState(supersededBy);
  if (supersededBy !== seenPress) {
    setSeenPress(supersededBy);
    setDialogOpen(false);
  }

  return (
    <>
      <Button
        onClick={(event) => {
          openerRef.current = event.currentTarget;
          onPress?.();
          // A failed engine download surfaces at «Genera PDF», which awaits the same promise and retries.
          loadPDFGenerator().catch(() => {});
          requestChunk(LazyPDFExportDialog);
          setDialogOpen(true);
        }}
        disabled={disabled}
        aria-label={disabled && disabledReason ? `Esporta PDF — ${disabledReason}` : undefined}
        variant={variant}
        className={className}
      >
        <FileText className={iconClassName} aria-hidden="true" />
        Esporta PDF
      </Button>

      {dialogMounted && (
        <LazyPDFExportDialog
          fallback={null}
          open={dialogOpen}
          onOpenChange={setDialogOpen}
          snapshots={snapshots}
          assets={assets}
          allocationTargets={allocationTargets}
          returnFocusTo={openerRef}
        />
      )}
    </>
  );
}
