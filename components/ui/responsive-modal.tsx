'use client';

import * as React from 'react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerFooter,
  DrawerHeader,
  DrawerTitle,
} from '@/components/ui/drawer';
import { ModalStatusLine } from '@/components/ui/modal-status-line';
import { HeadingText } from '@/components/ui/heading-text';
import { TILE_EYEBROW_CLASS } from '@/components/ui/tile';
import { useMediaQuery } from '@/lib/hooks/useMediaQuery';
// From ColorThemeContext, not CostumeScopeContext: the shared bundle (see `CostumeScopeContext` there).
import { useCostumeScope } from '@/contexts/ColorThemeContext';
import { hasArmedConfirm } from '@/lib/hooks/useArmedDelete';
import { cn } from '@/lib/utils';
import type { ModalReading } from '@/lib/utils/dialogNarrative';

/**
 * While a two-click confirm is armed, Escape means «disarm» — not «close».
 *
 * One key can only mean one thing at a time, and the armed button is the more recent, more
 * dangerous state. The confirm's own listener does the disarming; this only refuses the
 * dismissal, which is the one thing a button inside the layer cannot do for itself.
 */
function refuseEscapeWhileArmed(event: KeyboardEvent) {
  if (hasArmedConfirm()) event.preventDefault();
}

/**
 * The four widths a modal may take, and no others.
 *
 * The old default was `max-w-4xl` (896px), which is none of them: a six-field form at that
 * width leaves half of every row empty, and a report cramped at 512px wraps its prose to
 * ribbons. The width is a consequence of what the modal holds, so it is named after that.
 */
export type ModalWidth = 'sm' | 'md' | 'lg' | 'xl';

const WIDTH_CLASS: Record<ModalWidth, string> = {
  /** One question: a confirmation, a period, a rate. */
  sm: 'sm:max-w-[420px]',
  /** One form, one column. */
  md: 'sm:max-w-[560px]',
  /** A two-column form, or a list. */
  lg: 'sm:max-w-[720px]',
  /** A report to read. */
  xl: 'sm:max-w-[960px]',
};

export interface ResponsiveModalProps {
  open: boolean;
  onClose: () => void;
  /**
   * The context above the title, in the app's one eyebrow: «Nuova voce · Passo 1 di 2»,
   * «Registro operazioni · VWCE». A centred dot appends the scope without a second label
   * (DESIGN.md → The One-Eyebrow Rule).
   */
  eyebrow?: string;
  /** The act, at Headline 20px — «Nuova spesa non necessaria», not «Modulo spesa». */
  title: React.ReactNode;
  /**
   * The reading line under the title, and on a form the status line. A `ModalReading` carries
   * its own tone; a plain string is a static reading in the neutral tone.
   *
   * Leave it out only where the modal must show nothing there — `description` then feeds the
   * `sr-only` text the accessibility tree still requires.
   */
  reading?: ModalReading | string | null;
  /**
   * The accessible description, used when `reading` is absent (rendered `sr-only`) and as the
   * fallback for a non-string title. Never silence Radix with `aria-describedby={undefined}`.
   */
  description?: string;
  /** Scrollable body content. */
  children: React.ReactNode;
  /**
   * Footer actions, in DOM order «secondary … primary». The modal lays them out: right-aligned
   * on a dialog, and stacked `flex-col-reverse` at 44px on a drawer, so the primary action is
   * the top row on a phone without every caller branching on `useMediaQuery`.
   */
  footer?: React.ReactNode;
  /** A muted note beside the footer — «Esc annulla» — left on a dialog, above on a drawer. */
  footerNote?: React.ReactNode;
  width?: ModalWidth;
  /**
   * `transform-origin` for the open animation — the point the modal grows from, usually the
   * control that opened it. Dialog only: a drawer always rises from the bottom edge, which is
   * the only direction a bottom sheet can honestly come from.
   *
   * Resolve it AT THE CLICK with `resolveCenteredModalOrigin` (lib/utils/modalOrigin.ts) and
   * never change it while the modal lives, close included: the surface carries `duration-200`
   * with `transition-property` at its default `all`, so a changed origin is TWEENED and the
   * panel scales around a moving pivot. That is why there is no ref to measure the surface
   * with — the recipe that needed one set the origin a frame too late, by construction.
   */
  triggerOrigin?: string;
  /** Escape hatch for a width the four steps genuinely cannot express. */
  dialogClassName?: string;
  /**
   * Where the focus goes when the modal closes. Without it the focus lands on `body` —
   * measured on all four Dividendi modals on 2026-09-14 and on both Rendimenti dialogs on
   * 2026-09-20, opener still connected and focused at open. The cause is Radix's own: a MODAL
   * `Dialog.Content` answers `onCloseAutoFocus` with `preventDefault()` + `triggerRef.focus()`,
   * which cancels the focus scope's restore-to-previous and, in a controlled dialog with no
   * `Dialog.Trigger`, focuses nothing (react-dialog 1.1.15; vaul wraps the same content).
   *
   * Since 2026-10-08 the modal keeps its own fallback: the element focused when `open` turned
   * true, restored on close when this prop is absent — which is every keyboard opener and every
   * Chrome click on a button. This prop still wins, and is still the only cure where the opener
   * never held the focus: Safari does not focus a clicked button, and a row opened from a
   * window event or a non-focusable cell leaves `body` focused at open.
   */
  returnFocusTo?: React.RefObject<HTMLElement | null>;
  /**
   * `false` while a write whose failure can only speak in this modal is in flight: the X, Escape, a click
   * outside and a drag do nothing. A caller that ignored `onClose` by itself would leave a dragged
   * drawer where the finger let it go, most of it off the screen (measured 2026-12-21, vaul 1.1.2).
   */
  dismissible?: boolean;
  /**
   * Called once the closing animation has finished and the content has left the DOM — the moment
   * a caller that mounts the modal only while it is needed may unmount it (Patrimonio's
   * `AssetDialog` and `CashAccountDialog`). Unmounting at `onClose` instead would cut the
   * exit animation and skip the focus restore, which happens here, on the same event.
   *
   * The event is Radix's `onCloseAutoFocus`: the `FocusScope` dispatches it in a `setTimeout(0)`
   * after `Presence` unmounted the content, and `Presence` waits for the exit animation — the
   * dialog's `zoom-out`, and vaul's `slideToBottom` keyframes on a drawer alike. A reopen during
   * the exit keeps the content mounted, so the event does not fire: a caller still guards on its
   * own `open`, since a timer queued before a reopen can land after it.
   */
  onExitComplete?: () => void;
}

/**
 * A modal is a tile lifted off the page (DESIGN.md → §5 Modal): eyebrow · title · reading ·
 * body, plus the one thing a tile has no use for — a footer, because a modal asks for a
 * decision and a tile only reports.
 *
 * It renders a bottom-sheet Drawer at ≤768px and a centred Dialog above, so one component is
 * the whole vocabulary and a surface cannot drift between the two widths.
 */
export function ResponsiveModal({
  open,
  onClose,
  eyebrow,
  title,
  reading,
  description,
  children,
  footer,
  footerNote,
  width = 'lg',
  triggerOrigin,
  dialogClassName,
  returnFocusTo,
  dismissible = true,
  onExitComplete,
}: Readonly<ResponsiveModalProps>) {
  const isMobile = useMediaQuery('(max-width: 768px)');
  // Portalled out of the shell's DOM, the content carries the costume scope itself when opened inside it
  // (DESIGN.md → The Costume Rule). Read here, before any return: the two contents sit in two branches.
  const inCostumeScope = useCostumeScope();
  const costumeScopeProps = inCostumeScope ? { 'data-costume-scope': '' } : {};

  // The element focused when the modal opened, the fallback for `returnFocusTo`. A LAYOUT
  // effect on purpose: the parent's layout effects run before any child's passive effect, and
  // Radix's FocusScope moves the focus into the content from a passive effect — a `useEffect`
  // here would read the dialog's own first field. `body` is not an opener: leaving it null
  // keeps Radix's default, which is what happened before this fallback existed.
  const openerRef = React.useRef<HTMLElement | null>(null);
  React.useLayoutEffect(() => {
    if (!open) return;
    const active = document.activeElement;
    openerRef.current = active instanceof HTMLElement && active !== document.body ? active : null;
  }, [open]);

  // The content has just left the DOM: hand the focus back, then let the caller unmount. An
  // opener that has since unmounted (a row deleted from inside its own modal) is skipped, and
  // the focus follows Radix's default rather than a detached node.
  const handleCloseAutoFocus = (event: Event) => {
    const target = returnFocusTo?.current ?? openerRef.current;
    openerRef.current = null;
    if (target?.isConnected) {
      event.preventDefault();
      target.focus();
    }
    onExitComplete?.();
  };

  const resolvedReading: ModalReading | null =
    typeof reading === 'string' ? { narrative: [{ text: reading }], tone: 'neutral' } : (reading ?? null);

  const resolvedDescription =
    description ?? (typeof title === 'string' ? title : undefined) ?? 'Finestra modale';

  if (isMobile) {
    return (
      // noBodyStyles: prevents vaul from setting overflow:hidden on body.
      // repositionInputs={false}: disables vaul's logic that shifts the drawer
      // upward when an input receives focus; without this, the drawer moves up
      // when the keyboard opens and doesn't fully restore when it closes,
      // leaving the footer buttons stuck away from the bottom edge.
      <Drawer open={open} onOpenChange={(v) => !v && onClose()} dismissible={dismissible} noBodyStyles repositionInputs={false}>
        <DrawerContent onEscapeKeyDown={refuseEscapeWhileArmed} onCloseAutoFocus={handleCloseAutoFocus} {...costumeScopeProps}>
          <DrawerHeader className={cn('px-4 pb-3 pt-2 text-left', children && 'border-b')}>
            {eyebrow && <p className={TILE_EYEBROW_CLASS}><HeadingText text={eyebrow} /></p>}
            <DrawerTitle className="costume-title text-[20px] font-semibold leading-[1.25] tracking-[-0.01em]">
              {typeof title === 'string' ? <HeadingText text={title} /> : title}
            </DrawerTitle>
            {resolvedReading ? (
              <DrawerDescription asChild>
                <ModalStatusLine reading={resolvedReading} className="mt-1" />
              </DrawerDescription>
            ) : (
              <DrawerDescription className="sr-only">{resolvedDescription}</DrawerDescription>
            )}
          </DrawerHeader>

          {children ? <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4">{children}</div> : null}

          {(footer || footerNote) && (
            <DrawerFooter>
              {footerNote && <p className="text-xs text-muted-foreground">{footerNote}</p>}
              {/* col-reverse: the caller writes «Annulla, Salva» and the phone shows «Salva» first. */}
              <div className="flex flex-col-reverse gap-2 [&>button]:h-11 [&>button]:w-full">
                {footer}
              </div>
            </DrawerFooter>
          )}
        </DrawerContent>
      </Drawer>
    );
  }

  return (
    <Dialog open={open} onOpenChange={(v) => !v && dismissible && onClose()}>
      <DialogContent
        {...costumeScopeProps}
        onEscapeKeyDown={refuseEscapeWhileArmed}
        onCloseAutoFocus={handleCloseAutoFocus}
        className={cn(
          'flex max-h-[90vh] w-full flex-col overflow-hidden p-0',
          WIDTH_CLASS[width],
          dialogClassName,
        )}
        style={triggerOrigin ? { transformOrigin: triggerOrigin } : undefined}
      >
        {/* pr-14 clears the close button, which sits at top-4 right-4 in a 36px box. The
            hairline exists because the body scrolls under it: it is a scroll edge, not a rule. */}
        <DialogHeader className={cn('shrink-0 gap-1.5 px-6 pb-4 pr-14 pt-6 text-left', children && 'border-b')}>
          {eyebrow && <p className={TILE_EYEBROW_CLASS}><HeadingText text={eyebrow} /></p>}
          <DialogTitle className="costume-title text-[20px] font-semibold leading-[1.25] tracking-[-0.01em]">
            {typeof title === 'string' ? <HeadingText text={title} /> : title}
          </DialogTitle>
          {resolvedReading ? (
            <DialogDescription asChild>
              <ModalStatusLine reading={resolvedReading} className="mt-1" />
            </DialogDescription>
          ) : (
            <DialogDescription className="sr-only">{resolvedDescription}</DialogDescription>
          )}
        </DialogHeader>

        {children ? <div className="min-h-0 flex-1 overflow-y-auto px-6 py-5">{children}</div> : null}

        {(footer || footerNote) && (
          <div className="flex shrink-0 items-center gap-3 border-t px-6 pb-6 pt-4">
            {footerNote && <p className="text-xs text-muted-foreground">{footerNote}</p>}
            <div className="ml-auto flex gap-2">{footer}</div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
