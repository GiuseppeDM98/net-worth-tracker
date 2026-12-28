'use client';

/**
 * ExpenseDialog / ExpenseDrawer Component
 *
 * Two-step form for creating cashflow entries, single-step for editing them.
 *
 * Step 1 — type picker (create mode only), the same shape as `AssetDialog`'s: the type decides
 * which categories exist, which accounts are asked for and whether the row moves one balance or
 * two, so asking for it first turns a form with five conditional shapes into five plain forms.
 * Edit mode skips it: the type of a saved row is changed from inside the form, where the notice
 * explaining what the change does to the balances lives.
 *
 * Step 2 — the form itself:
 *   - Type: a "Cambia tipo" back link in create mode; the Select in edit mode (all five types are
 *     selectable there — onSubmit reconciles balances from BOTH the old and the new type's shape)
 *   - Primary fields: Importo + Data, Categoria, Sottocategoria, Note, Conto Collegato — and, on a
 *     transfer, «Commissione»: a fee typed there becomes a spending row of its own, linked to the
 *     transfer (lib/utils/transferFee.ts); on a debt, «Riduce il debito di»: the property whose
 *     mortgage the instalment repays, by its principal, on its date (lib/utils/mortgageRepayment.ts)
 *   - "Impostazioni avanzate" Collapsible: Centro di Costo, Legata all'immobile, Link, Acquisto Rateale, Ricorrenza Mensile
 *
 * Advanced section auto-expands when editing a record with advanced data set.
 * On mobile (<=768 px): vaul Drawer bottom sheet with drag-to-dismiss.
 * On desktop: Dialog modal.
 */

import React, { Suspense, useCallback, useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import { NO_AUTOFILL_ATTRIBUTES } from '@/components/ui/autofill';
import { useForm, useFormState, Controller, useWatch, type FieldErrors, type UseFormReturn } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import { useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/contexts/AuthContext';
import { useActiveAccount } from '@/contexts/ActiveAccountContext';
import {
  Expense,
  ExpenseFormData,
  ExpenseType,
  EXPENSE_TYPE_LABELS,
  ExpenseCategory,
  RecurrenceFrequency,
} from '@/types/expenses';
import { CostCenter } from '@/types/costCenters';
import { resolveCostCenterColor } from '@/lib/utils/costCenterColors';
import { useChartColors } from '@/lib/hooks/useChartColors';
import { useCostCenters } from '@/lib/hooks/useCostCenters';
import { useAssets } from '@/lib/hooks/useAssets';
import { useSettings } from '@/lib/hooks/useSettings';
import { useExpenseCategories } from '@/lib/hooks/useExpenses';
import { Skeleton } from '@/components/ui/skeleton';
import { Asset, FamilyMember } from '@/types/assets';
import { createExpenseSettledOnDate, getFeeOf, saveExpenseFee, updateExpense, type ExpenseFee } from '@/lib/services/expenseService';
import { applyDebtRepaymentEdit, applyDebtRepayments } from '@/lib/services/debtRepaymentService';
import { debtBalanceOf, isRepayableDebt, planDebtEdit, splitInstalment } from '@/lib/utils/mortgageRepayment';
import { applyBalanceEffects } from '@/lib/services/cashBalanceReconciliation';
import { editBalanceEffects, settlesLater } from '@/lib/utils/cashSettlement';
import { GONE_ACCOUNT_MESSAGE, GONE_LOAN_MESSAGE, goneAccountIds } from '@/lib/services/accountPresence';
import { exceedsPropertyValue, isTransferableProperty, propertyValueAvailable } from '@/lib/utils/propertyTransfer';
import {
  describeExpenseFeeNote,
  expenseFeeCategoryLabel,
  isFeeRow,
  normalizeExpenseFee,
  planExpenseFee,
  resolveExpenseFeeCategory,
  type ExpenseFeeSettings,
} from '@/lib/utils/expenseFee';
import Link from 'next/link';
import { ensureTransferCategory } from '@/lib/services/expenseCategoryService';
import { resolveEquivalentCategory } from '@/lib/utils/expenseCategoryMatching';
import { queryKeys } from '@/lib/query/queryKeys';
import { deleteField } from 'firebase/firestore';
import { CategoryManagementDialog } from '@/components/expenses/CategoryManagementDialog';
import { ResponsiveModal } from '@/components/ui/responsive-modal';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { SearchableCombobox, type ComboboxOption } from '@/components/ui/searchable-combobox';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from '@/components/ui/collapsible';
import { Switch } from '@/components/ui/switch';
import { SegmentedPill } from '@/components/ui/segmented-pill';
import { toast } from 'sonner';
import { format } from 'date-fns';
import { it } from 'date-fns/locale';
import {
  ChevronDown,
  ChevronLeft,
  ArrowLeftRight,
  CreditCard,
  Receipt,
  ShoppingCart,
  Tag,
  TrendingUp,
  type LucideIcon,
} from 'lucide-react';
import { getLazyIcon } from '@/components/expenses/IconPickerPopover';
import { formatCurrency } from '@/lib/utils/formatters';
import {
  buildRecurrenceDates,
  canTypeRecur,
  DEFAULT_RECURRENCE_COUNT,
  DEFAULT_RECURRENCE_FREQUENCY,
  isLastDayOfMonth,
  LAST_DAY_OF_MONTH,
  MAX_RECURRENCE_OCCURRENCES,
  RECURRENCE_FREQUENCY_LABELS,
  resolveRecurrenceFrequency,
} from '@/lib/utils/recurrenceDates';
import {
  describeExpenseIntent,
  describeFormRefusal,
  describeDebtRepaymentField,
  describeModalStatus,
  describeExpenseFeeField,
  describeWriteError,
  describePropertyTransferRefusal,
  PROPERTY_TRANSFER_IN_HINT,
  PROPERTY_TRANSFER_OUT_HINT,
  EXPENSE_TYPE_PICKER_READING,
  EXPENSE_FEE_NEEDS_CATEGORY,
  EXPENSE_FEE_READING,
  EXPENSE_FEE_UNREAD,
  EXPENSE_BUDGET_EXCLUSION_LABEL,
  EXPENSE_PROPERTY_LINK_HINT,
  EXPENSE_PROPERTY_LINK_SERIES_HINT,
  EXPENSE_BUDGET_EXCLUSION_HINT,
  EXPENSE_BUDGET_EXCLUSION_SERIES_HINT,
  TRADE_FEE_ROW_NOTE,
  type ModalStatus,
  userFacingError,
} from '@/lib/utils/dialogNarrative';
import { isTradeFeeRow } from '@/lib/utils/tradeFeeExpense';
import { cn } from '@/lib/utils';
import { COSTUME_FRAME_RADIUS_CLASS, COSTUME_PILL_RADIUS_CLASS } from '@/lib/constants/themeCostume';


// ---------------------------------------------------------------------------
// Schema (unchanged)
// ---------------------------------------------------------------------------

const expenseSchema = z
  .object({
    type: z.enum(['fixed', 'variable', 'debt', 'income', 'transfer']),
    categoryId: z.string().min(1, "Categoria è obbligatoria"),
    subCategoryId: z.string().optional(),
    // Optional here, required by the superRefine below — an instalment plan states its cost in
    // its own fields («Importo totale»), and this one is neither read nor saved for it.
    amount: z.number({ error: "L'importo è obbligatorio" }).positive("L'importo deve essere positivo").optional(),
    currency: z.string().min(1, "Valuta è obbligatoria"),
    date: z.date(),
    notes: z.string().optional(),
    link: z.string().url({ message: 'Inserisci un URL valido' }).optional().or(z.literal('')),
    isRecurring: z.boolean().optional(),
    recurringFrequency: z.enum(['monthly', 'yearly']).optional(),
    recurringDay: z.number({ error: 'Inserisci il giorno del mese' }).min(1, 'Un giorno tra 1 e 31').max(31, 'Un giorno tra 1 e 31').optional(),
    recurringCount: z.number({ error: 'Inserisci quante volte si ripete' }).min(1, 'Inserisci almeno 1').optional(),
    isInstallment: z.boolean().optional(),
    installmentMode: z.enum(['auto', 'manual']).optional(),
    installmentCount: z.number({ error: 'Inserisci il numero di rate' }).min(2, 'Almeno 2 rate').max(60, 'Al massimo 60 rate').optional(),
    installmentTotalAmount: z.number({ error: "L'importo totale è obbligatorio" }).positive("L'importo totale deve essere positivo").optional(),
    installmentAmounts: z.array(z.number({ error: 'Inserisci ogni rata' })).optional(),
    installmentStartDate: z.date().optional(),
    linkedCashAssetId: z.string().optional(),
    transferCashAssetId: z.string().optional(),
    // The row's fee (lib/utils/expenseFee.ts). Empty reads as NaN through `valueAsNumber`,
    // which means «no fee», like zero — `normalizeExpenseFee` decides.
    fee: z.number().nonnegative('La commissione non può essere negativa').optional().or(z.nan()),
    // A debt row's loan (lib/utils/mortgageRepayment.ts); '__none__' = none, like the accounts.
    debtAssetId: z.string().optional(),
    // «Estinzione anticipata»: the whole amount is principal (lib/utils/mortgageRepayment.ts).
    isDebtPayoff: z.boolean().optional(),
    // «Fuori dal budget»: Budget skips the row, every other total keeps it (types/expenses.ts).
    excludeFromBudget: z.boolean().optional(),
  })
  .refine(
    (data) => {
      if (data.isInstallment) {
        if (!data.installmentCount || data.installmentCount < 2) return false;
        if (!data.installmentTotalAmount) return false;
        if (
          data.installmentMode === 'manual' &&
          data.installmentAmounts?.length !== data.installmentCount
        )
          return false;
      }
      return true;
    },
    { message: 'Campi rate incompleti o non validi' }
  )
  .superRefine((data, ctx) => {
    // The cost of the thing is declared ONCE. Without an instalment plan that place is this
    // field; with one it is «Importo totale», and this field is hidden rather than asked for
    // and ignored (it used to be required and then overwritten by the plan).
    if (!data.isInstallment && (data.amount === undefined || Number.isNaN(data.amount))) {
      ctx.addIssue({ code: 'custom', path: ['amount'], message: "L'importo è obbligatorio" });
    }
  })
  .superRefine((data, ctx) => {
    // A transfer IS the pair of accounts: the two labels carried an asterisk the schema did
    // not honour (doc/guide/dialog.md § Two-Step Create Dialogs, «a marker on a label is a claim the validation has to honour»),
    // so a transfer saved without them moved no money and nothing said so (2026-09-13). The
    // Select stores the `__none__` sentinel, which counts as empty here.
    if (data.type !== 'transfer') return;
    const origin = data.linkedCashAssetId && data.linkedCashAssetId !== '__none__' ? data.linkedCashAssetId : null;
    const destination = data.transferCashAssetId && data.transferCashAssetId !== '__none__' ? data.transferCashAssetId : null;
    if (!origin) ctx.addIssue({ code: 'custom', path: ['linkedCashAssetId'], message: 'Scegli il conto o l’immobile di origine' });
    if (!destination) ctx.addIssue({ code: 'custom', path: ['transferCashAssetId'], message: 'Scegli il conto o l’immobile di destinazione' });
    if (origin && destination && origin === destination) {
      ctx.addIssue({ code: 'custom', path: ['transferCashAssetId'], message: 'Origine e destinazione devono essere due conti diversi' });
    }
  })
  .superRefine((data, ctx) => {
    // The ceiling depends on the cadence, so it cannot live on the field's own schema, and
    // the message has to name the cadence's own unit — which is why this is a superRefine
    // and not a second .refine (whose params must be a literal in zod 4).
    // 360 monthly occurrences and 40 yearly ones both stay under the 500-operation limit of
    // the writeBatch that creates the series, and of the one that deletes it.
    if (!data.isRecurring || !data.recurringCount) return;
    const frequency = data.recurringFrequency ?? DEFAULT_RECURRENCE_FREQUENCY;
    const max = MAX_RECURRENCE_OCCURRENCES[frequency];
    if (data.recurringCount > max) {
      ctx.addIssue({
        code: 'custom',
        path: ['recurringCount'],
        message: `Massimo ${max} ${frequency === 'yearly' ? 'anni' : 'mesi'}`,
      });
    }
  });

type ExpenseFormValues = z.infer<typeof expenseSchema>;

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

// Sentence case, like every other title in the app: a modal title is a sentence about an act,
// not a headline in a newspaper.
const CREATE_TITLES: Record<ExpenseType, string> = {
  variable: 'Nuova spesa non necessaria',
  fixed: 'Nuova spesa necessaria',
  debt: 'Nuovo debito',
  income: 'Nuova entrata',
  transfer: 'Nuovo trasferimento',
};

const EDIT_TITLES: Record<ExpenseType, string> = {
  variable: 'Modifica spesa',
  fixed: 'Modifica spesa',
  debt: 'Modifica debito',
  income: 'Modifica entrata',
  transfer: 'Modifica trasferimento',
};

/**
 * One entry per `ExpenseType`, shared by the step-1 picker cards and the edit-mode Select.
 * `Icon` is the component, not a rendered node: the two surfaces need different sizes.
 */
interface TypeOption {
  value: ExpenseType;
  label: string;
  description: string;
  Icon: LucideIcon;
}

const TYPE_OPTIONS: TypeOption[] = [
  { value: 'variable', label: 'Spesa non necessaria', description: 'Ristorante, abbonamenti, svago, regali', Icon: ShoppingCart },
  { value: 'fixed', label: 'Spesa necessaria', description: 'Affitto, bollette, spesa alimentare, auto', Icon: Receipt },
  { value: 'debt', label: 'Debito / rata', description: 'Mutuo, prestito, finanziamento ricorrente', Icon: CreditCard },
  { value: 'income', label: 'Entrata', description: 'Stipendio, bonus, dividendi, rimborsi', Icon: TrendingUp },
  { value: 'transfer', label: 'Trasferimento', description: 'Sposta denaro tra conti', Icon: ArrowLeftRight },
];

/**
 * Options of the cadence pill. Module-level: SegmentedPill animates its indicator with a
 * Framer `layoutId`, and a new array identity on every render is exactly what makes such an
 * indicator flicker on unrelated state changes.
 */
const RECURRENCE_FREQUENCY_OPTIONS = [
  { value: 'monthly' as const, label: RECURRENCE_FREQUENCY_LABELS.monthly },
  { value: 'yearly' as const, label: RECURRENCE_FREQUENCY_LABELS.yearly },
];

function isAdvancedPrePopulated(expense: Pick<Expense, 'costCenterId' | 'propertyAssetId' | 'link' | 'isInstallment' | 'isRecurring'> | null | undefined): boolean {
  if (!expense) return false;
  return !!(expense.costCenterId || expense.propertyAssetId || expense.link || expense.isInstallment || expense.isRecurring);
}

// ---------------------------------------------------------------------------
// InstallmentPreview — module-level component (never defined inside render)
// ---------------------------------------------------------------------------

interface InstallmentPreviewProps {
  total: number;
  count: number;
}

function InstallmentPreview({ total, count }: Readonly<InstallmentPreviewProps>) {
  const base = Math.floor((total / count) * 100) / 100;
  const remainder = total - base * count;
  const last = base + remainder;
  if (Math.abs(remainder) < 0.01) {
    return (
      <p className="text-sm text-foreground/80">
        {count} rate da {formatCurrency(base)}
      </p>
    );
  }
  return (
    <p className="text-sm text-foreground/80">
      {count - 1} rate da {formatCurrency(base)} + 1 rata da {formatCurrency(last)}
    </p>
  );
}

function calculateInstallmentDate(startDate: Date, monthOffset: number): Date {
  const date = new Date(startDate);
  date.setMonth(date.getMonth() + monthOffset);
  return date;
}

// ---------------------------------------------------------------------------
// ExpenseTypePicker — step 1 of the create flow
// ---------------------------------------------------------------------------

interface ExpenseTypePickerProps {
  /** The form's current type, so the picker can be re-opened on the choice already made. */
  selectedType: ExpenseType;
  onSelect: (type: ExpenseType) => void;
}

/**
 * Card picker over the five expense types.
 *
 * `role="radiogroup"` / `role="radio"` exposes the mutually exclusive choice to screen readers;
 * `aria-checked` reflects the form default (variable) until the user picks, exactly as
 * `AssetDialog`'s picker does. One column on a phone, two from `sm:` up — five cards means the
 * last one spans both columns rather than leaving a hole in the grid.
 */
function ExpenseTypePicker({ selectedType, onSelect }: Readonly<ExpenseTypePickerProps>) {
  return (
    // No introductory paragraph: the modal's reading line already says what the type decides,
    // and a second copy of it a row below is the same job done twice.
    <div>
      <div
        role="radiogroup"
        aria-label="Tipo di voce"
        className="grid grid-cols-1 sm:grid-cols-2 gap-3"
      >
        {TYPE_OPTIONS.map(({ value, label, description, Icon }, index) => (
          <button
            key={value}
            type="button"
            role="radio"
            aria-checked={selectedType === value}
            onClick={() => onSelect(value)}
            className={cn(
              'flex items-start gap-3 rounded-lg border border-border bg-card p-4 text-left',
              'transition-colors duration-150 ease-out hover:bg-muted/50 hover:border-primary/30',
              'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
              index === TYPE_OPTIONS.length - 1 &&
                TYPE_OPTIONS.length % 2 !== 0 &&
                'sm:col-span-2'
            )}
          >
            <Icon className="h-5 w-5 mt-0.5 text-muted-foreground shrink-0" aria-hidden="true" />
            <div className="min-w-0">
              <p className="text-sm font-medium text-foreground">{label}</p>
              <p className="text-xs text-muted-foreground leading-snug mt-0.5">{description}</p>
            </div>
          </button>
        ))}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Props
// ---------------------------------------------------------------------------

/**
 * The row a save produced, as the readers will hand it out once the refetch lands: on a creation
 * the first parent written (a series hands its first occurrence), on an edit the row as
 * `updateExpense` wrote it. A host that wants to show the row at once (Tracciamento's «+» on a
 * phone, 2026-10-12) needs the row and not the id alone: its list in the closure precedes the
 * refetch, and whether the row is in the period or passes the filters is read off the row.
 */
export interface SavedExpense {
  id: string;
  row: Expense;
}

/**
 * A NEW row opened already filled (2026-11): the row the Assistente proposed, handed over by
 * «Modifica» on its card. Part of the opening subject, like `expense` — the host passes a value
 * frozen at the click, or a refetch that rebuilt the object would reset what the user typed.
 */
export type ExpenseDialogInitialValues = Partial<ExpenseFormData> & { fee?: number };

interface ExpenseDialogProps {
  open: boolean;
  onClose: () => void;
  expense?: Expense | null;
  /** Create mode only: the values the form opens on (step 2 when they name a category). Ignored with `expense`. */
  initialValues?: ExpenseDialogInitialValues | null;
  /** After the write and its balances, before the close; `saved` is the row (never `null` today — the type leaves room for a save that writes none). */
  onSuccess?: (saved: SavedExpense | null) => void;
  /**
   * The control the focus goes back to when the modal closes, where the opener never held it
   * (doc/guide/dialog.md): the row just saved on a phone, which the host's feed mounts.
   */
  returnFocusTo?: RefObject<HTMLElement | null>;
}

// ---------------------------------------------------------------------------
// FormBodyProps — shared between Dialog and Drawer renders
// ---------------------------------------------------------------------------

interface FormBodyProps {
  form: UseFormReturn<ExpenseFormValues>;
  onSubmit: (data: ExpenseFormValues) => Promise<void>;
  /** The refusal: names the fields in the reading line and brings the first into view. */
  onInvalid: (errors: FieldErrors<ExpenseFormValues>) => void;
  selectedType: ExpenseType;
  selectedCategoryId: string | undefined;
  watchedSubCategoryId: string | undefined;
  watchedLinkedCashAssetId: string | undefined;
  watchedTransferCashAssetId: string | undefined;
  watchedIsInstallment: boolean | undefined;
  watchedInstallmentCount: number | undefined;
  watchedInstallmentTotalAmount: number | undefined;
  watchedInstallmentStartDate: Date | undefined;
  watchedInstallmentAmounts: number[] | undefined;
  selectedIsRecurring: boolean | undefined;
  selectedRecurringFrequency: RecurrenceFrequency | undefined;
  /** One sentence naming how many rows the series will create and over which span, or null. */
  recurrencePreview: string | null;
  expense: Expense | null | undefined;
  loadingCategories: boolean;
  cashAssets: Asset[];
  costCenters: CostCenter[];
  costCentersEnabled: boolean;
  selectedCostCenterId: string;
  setSelectedCostCenterId: (id: string) => void;
  /** «Legata all'immobile»: '__none__' or a property id (`Expense.propertyAssetId`). */
  selectedPropertyId: string;
  setSelectedPropertyId: (id: string) => void;
  /** Cashflow › Divisione is on AND the household has someone to attribute a row to. */
  splitEnabled: boolean;
  familyMembers: FamilyMember[];
  /** '' means «in comune» — the default, and what every row written before this feature is. */
  personalMemberId: string;
  setPersonalMemberId: (id: string) => void;
  availableCategories: ComboboxOption[];
  availableSubCategories: ComboboxOption[];
  onCreateCategory: (name: string) => void;
  onCreateSubCategory: (name: string) => void;
  /** Re-points the category selection when the type changes. */
  onTypeChange: (type: ExpenseType) => void;
  /**
   * Returns to the step-1 type picker. Present in create mode ONLY — its absence is what tells
   * the body to render the type `Select` instead, so the two are never on screen together.
   */
  onBackToTypePicker?: () => void;
  /** What changing the type will do to this row, or null when it has not changed. */
  typeChangeNotice: string | null;
  /** «Commissione» can be typed: a category to land in, and the saved fee was read. */
  feeEnabled: boolean;
  /** The line under «Commissione»; null when no category is chosen (the link to Impostazioni shows). */
  feeHint: string | null;
  /** The row being edited IS a fee (it names the row it was charged for): it takes no fee of its own. */
  isFeeRowEdit: boolean;
  /**
   * The row is a trade's fee (2026-11-12): its trade owns type, amount, date and account, so those
   * fields are not rendered (they keep their loaded values) and `TRADE_FEE_ROW_NOTE` says why.
   */
  isTradeFeeRowEdit: boolean;
  /**
   * Where a transfer can start and land: the cash accounts, then the properties whose value lives
   * in `quantity` (lib/utils/propertyTransfer.ts) — a deposit on a house, or a sale. Never a
   * property on both ends.
   */
  transferEndpoints: { accounts: Asset[]; properties: Asset[] };
  /** The transfer starts from a property (a sale): «Commissione» is hidden, the costs are rows of their own. */
  originIsProperty: boolean;
  /** Loans a debt row can repay (`isRepayableDebt`, plus the one the row already names). */
  loans: Asset[];
  watchedDebtAssetId: string | undefined;
  watchedIsDebtPayoff: boolean | undefined;
  /** «Fuori dal budget» (types/expenses.ts): offered on spending types only. */
  watchedExcludeFromBudget: boolean | undefined;
  /** The line under «Riduce il debito di»: principal vs interest of this instalment, on today's debt. */
  debtRepaymentHint: string;
  advancedOpen: boolean;
  setAdvancedOpen: (v: boolean) => void;
}

// ---------------------------------------------------------------------------
// ExpenseFormBody — shared form body, module-level to prevent remounts
// ---------------------------------------------------------------------------

function ExpenseFormBody({
  form,
  onSubmit,
  onInvalid,
  selectedType,
  selectedCategoryId,
  watchedSubCategoryId,
  watchedLinkedCashAssetId,
  watchedTransferCashAssetId,
  watchedIsInstallment,
  watchedInstallmentCount,
  watchedInstallmentTotalAmount,
  watchedInstallmentStartDate,
  watchedInstallmentAmounts,
  selectedIsRecurring,
  selectedRecurringFrequency,
  recurrencePreview,
  expense,
  loadingCategories,
  cashAssets,
  costCenters,
  costCentersEnabled,
  selectedCostCenterId,
  setSelectedCostCenterId,
  selectedPropertyId,
  setSelectedPropertyId,
  splitEnabled,
  familyMembers,
  personalMemberId,
  setPersonalMemberId,
  availableCategories,
  availableSubCategories,
  onCreateCategory,
  onCreateSubCategory,
  onTypeChange,
  onBackToTypePicker,
  typeChangeNotice,
  feeEnabled,
  feeHint,
  isFeeRowEdit,
  isTradeFeeRowEdit,
  transferEndpoints,
  originIsProperty,
  loans,
  watchedDebtAssetId,
  watchedIsDebtPayoff,
  watchedExcludeFromBudget,
  debtRepaymentHint,
  advancedOpen,
  setAdvancedOpen,
}: Readonly<FormBodyProps>) {
  const { register, control, handleSubmit, setValue, getValues } = form;
  // Subscribed HERE, not read off `form.formState`: `form` is the same object on every render, so
  // under the React Compiler the parent hands down unchanged props and this body would never
  // re-render to show a field's error (seen in e2e/cashflow.tracciamento.spec.ts, 2026-10-05).
  const { errors } = useFormState({ control });
  const chartColors = useChartColors();
  // An archived center is closed: it takes no new expense. The one this expense is ALREADY
  // linked to stays listed, or opening an old row would show «Nessun centro» and unlink it on save.
  const linkableCostCenters = costCenters.filter((center) => !center.archivedAt || center.id === selectedCostCenterId);
  const recurringFrequency = selectedRecurringFrequency ?? DEFAULT_RECURRENCE_FREQUENCY;
  // «L'ultimo giorno del mese» is the day itself (LAST_DAY_OF_MONTH), so the switch only mirrors the field.
  const recurringOnLastDay = isLastDayOfMonth(useWatch({ control, name: 'recurringDay' }));
  return (
    <form id="expense-form" autoComplete="off" onSubmit={handleSubmit(onSubmit, onInvalid)} className="space-y-5">

      {/* ---- Tipo di voce ----
           Create mode reached this form through the step-1 picker, so the type is already
           settled and the control here would be a second way to do the same thing: a back
           link to the picker instead. Edit mode keeps the Select — it is the only place a
           saved row can change type, and `typeChangeNotice` below explains the consequences. */}
      {isTradeFeeRowEdit ? null : onBackToTypePicker ? (
        <button
          type="button"
          onClick={onBackToTypePicker}
          className="flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground transition-colors duration-150"
        >
          <ChevronLeft className="h-4 w-4" aria-hidden="true" />
          Cambia tipo
        </button>
      ) : (
        <div className="space-y-2">
          <Label htmlFor="type">Tipo di voce</Label>
          <Controller
            control={control}
            name="type"
            render={({ field }) => (
              <Select
                value={field.value}
                onValueChange={(value: ExpenseType) => {
                  field.onChange(value);
                  onTypeChange(value);
                  if (!canTypeRecur(value)) {
                    setValue('isRecurring', false);
                  }
                }}
              >
                <SelectTrigger id="type" aria-label="Tipo di voce da registrare">
                  <span className={cn(!field.value && 'text-muted-foreground')}>
                    {field.value
                      ? EXPENSE_TYPE_LABELS[field.value as ExpenseType]
                      : 'Seleziona tipo'}
                  </span>
                </SelectTrigger>
                <SelectContent>
                  {TYPE_OPTIONS.map((option) => (
                    <SelectItem key={option.value} value={option.value}>
                      <div className="flex flex-col gap-0.5 py-0.5">
                        <span className="font-medium flex items-center gap-1.5">
                          <option.Icon className="h-3.5 w-3.5" aria-hidden="true" />
                          {option.label}
                        </span>
                        <span className="text-xs text-muted-foreground font-normal">{option.description}</span>
                      </div>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          />
          {typeChangeNotice && (
            <p className="text-xs text-warning-foreground">{typeChangeNotice}</p>
          )}
        </div>
      )}

      {/* ---- Importo + Data ----
           With «Acquisto rateale» on, the plan declares the cost («Importo totale») and this
           field is HIDDEN: it used to be required and then silently overwritten by the plan,
           so typing 100 here and 600 there saved 600 without a word. The date then takes the
           whole row. The toggle is creation-only, so an existing instalment row still edits
           its own amount here. */}
      {isTradeFeeRowEdit ? (
        <p className="text-sm text-muted-foreground">{TRADE_FEE_ROW_NOTE}</p>
      ) : (
      <div className={cn('grid grid-cols-1 gap-4', !watchedIsInstallment && 'sm:grid-cols-2')}>
        {!watchedIsInstallment && (
          <div className="space-y-2 min-w-0">
            <Label htmlFor="amount">Importo (euro) *</Label>
            <Input
              id="amount"
              type="number"
              step="0.01"
              min="0"
              placeholder="0,00"
              {...register('amount', { valueAsNumber: true })}
              aria-invalid={errors.amount ? true : undefined}
              className={errors.amount ? 'border-destructive' : ''}
            />
            {selectedType !== 'income' && selectedType !== 'transfer' && (
              <p className="text-xs text-muted-foreground">Salvato come negativo</p>
            )}
            {errors.amount && (
              <p className="text-sm text-destructive">{errors.amount.message}</p>
            )}
          </div>
        )}

        <div className="space-y-2 min-w-0">
          <Label htmlFor="date">Data *</Label>
          <Controller
            control={control}
            name="date"
            render={({ field }) => (
              <Input
                id="date"
                type="date"
                value={field.value ? format(field.value, 'yyyy-MM-dd') : ''}
                onChange={(e) => {
                  const dateString = e.target.value;
                  if (dateString) {
                    const date = new Date(dateString + 'T00:00:00');
                    if (!Number.isNaN(date.getTime())) field.onChange(date);
                  }
                }}
                className={errors.date ? 'border-destructive' : ''}
              />
            )}
          />
        </div>
      </div>
      )}

      {/* ---- Categoria + Sottocategoria ---- */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="space-y-2">
          <Label htmlFor="categoryId">Categoria *</Label>
          {loadingCategories ? (
            <Skeleton className="h-9 rounded-md" />
          ) : (
            <>
              <SearchableCombobox
                id="categoryId"
                label="Categoria"
                options={availableCategories}
                value={selectedCategoryId || ''}
                onValueChange={(value) => {
                  setValue('categoryId', value);
                  setValue('subCategoryId', '');
                }}
                placeholder="Seleziona"
                searchPlaceholder="Cerca..."
                emptyMessage="Nessuna categoria disponibile"
                showBadge={false}
                onCreateOption={onCreateCategory}
                createOptionLabel="Aggiungi categoria"
              />
              {errors.categoryId && (
                <p className="text-sm text-destructive">{errors.categoryId.message}</p>
              )}
            </>
          )}
        </div>

        <div className="space-y-2">
          <Label htmlFor="subCategoryId">
            Sottocategoria <span className="text-muted-foreground font-normal">(opzionale)</span>
          </Label>
          <SearchableCombobox
            id="subCategoryId"
            label="Sottocategoria"
            options={availableSubCategories}
            value={watchedSubCategoryId || ''}
            onValueChange={(value) => setValue('subCategoryId', value || undefined)}
            placeholder={selectedCategoryId ? 'Seleziona' : 'Prima seleziona categoria'}
            searchPlaceholder="Cerca..."
            emptyMessage="Nessuna sottocategoria disponibile"
            showBadge={false}
            disabled={!selectedCategoryId}
            onCreateOption={selectedCategoryId ? onCreateSubCategory : undefined}
            createOptionLabel="Aggiungi sottocategoria"
          />
        </div>
      </div>

      {/* ---- Note ---- */}
      <div className="space-y-2">
        <Label htmlFor="notes">Note / Descrizione</Label>
        <textarea
          id="notes"
          {...NO_AUTOFILL_ATTRIBUTES}
          {...register('notes')}
          placeholder="es. Spesa supermercato Conad"
          className="w-full min-h-[72px] rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 resize-none"
        />
      </div>

      {/* ---- Conto collegato ---- */}
      {cashAssets.length > 0 && selectedType === 'transfer' ? (
        /* Transfer: dual-account selector (origin + destination) */
        <div className="space-y-3">
          <div className="space-y-2">
            <Label htmlFor="linkedCashAssetId">
              Origine *
            </Label>
            <Select
              value={watchedLinkedCashAssetId || '__none__'}
              onValueChange={(value) => setValue('linkedCashAssetId', value)}
            >
              <SelectTrigger
                id="linkedCashAssetId"
                aria-invalid={!!errors.linkedCashAssetId}
                aria-describedby={errors.linkedCashAssetId ? 'linkedCashAssetId-error' : undefined}
              >
                <SelectValue placeholder="Seleziona conto o immobile" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="__none__">Seleziona conto o immobile</SelectItem>
                <SelectGroup>
                  <SelectLabel>Conti</SelectLabel>
                  {transferEndpoints.accounts.map((asset) => (
                    <SelectItem key={asset.id} value={asset.id}>
                      {asset.name} ({asset.currency})
                    </SelectItem>
                  ))}
                </SelectGroup>
                {/* A sale, or a deposit received (2026-10-21): the property's value becomes money on
                    an account. Not offered while the destination is itself a property. */}
                {transferEndpoints.properties.length > 0 && !transferEndpoints.properties.some((a) => a.id === watchedTransferCashAssetId) && (
                  <SelectGroup>
                    <SelectLabel>Immobili</SelectLabel>
                    {transferEndpoints.properties.map((asset) => (
                      <SelectItem key={asset.id} value={asset.id}>
                        {asset.name}
                      </SelectItem>
                    ))}
                  </SelectGroup>
                )}
              </SelectContent>
            </Select>
            {errors.linkedCashAssetId && (
              <p id="linkedCashAssetId-error" role="alert" className="text-sm text-destructive">
                {errors.linkedCashAssetId.message}
              </p>
            )}
          </div>
          <div className="space-y-2">
            <Label htmlFor="transferCashAssetId">
              Destinazione *
            </Label>
            <Select
              value={watchedTransferCashAssetId || '__none__'}
              onValueChange={(value) => setValue('transferCashAssetId', value)}
            >
              <SelectTrigger
                id="transferCashAssetId"
                aria-invalid={!!errors.transferCashAssetId}
                aria-describedby={errors.transferCashAssetId ? 'transferCashAssetId-error' : 'transferCashAssetId-hint'}
              >
                <SelectValue placeholder="Seleziona conto o immobile" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="__none__">Seleziona conto o immobile</SelectItem>
                <SelectGroup>
                  <SelectLabel>Conti</SelectLabel>
                  {transferEndpoints.accounts
                    .filter((a) => a.id !== watchedLinkedCashAssetId || watchedLinkedCashAssetId === '__none__')
                    .map((asset) => (
                      <SelectItem key={asset.id} value={asset.id}>
                        {asset.name} ({asset.currency})
                      </SelectItem>
                    ))}
                </SelectGroup>
                {/* A deposit on a house (2026-10-10): the money leaves the account and becomes value of the
                    property — net-zero, like any transfer. Only a property whose value lives in `quantity`
                    (price 1, as the form writes it) can take it; the pension fund has its own flow. Not
                    offered while the origin is itself a property. */}
                {transferEndpoints.properties.length > 0 && !originIsProperty && (
                  <SelectGroup>
                    <SelectLabel>Immobili</SelectLabel>
                    {transferEndpoints.properties.map((asset) => (
                      <SelectItem key={asset.id} value={asset.id}>
                        {asset.name}
                      </SelectItem>
                    ))}
                  </SelectGroup>
                )}
              </SelectContent>
            </Select>
            {errors.transferCashAssetId && (
              <p id="transferCashAssetId-error" role="alert" className="text-sm text-destructive">
                {errors.transferCashAssetId.message}
              </p>
            )}
          </div>
          <p id="transferCashAssetId-hint" className="text-xs text-muted-foreground">
            {originIsProperty
              ? PROPERTY_TRANSFER_OUT_HINT
              : transferEndpoints.properties.some((a) => a.id === watchedTransferCashAssetId)
                ? PROPERTY_TRANSFER_IN_HINT
                : 'I due saldi si muovono alla data del trasferimento: subito se è oggi o passata, quel giorno se è futura.'}
          </p>
        </div>
      ) : selectedType === 'transfer' ? (
        /* No cash account at all: the schema refuses the transfer, so say why before the click. */
        <p role="alert" className="text-sm text-destructive">
          Un trasferimento sposta soldi tra due conti correnti: crea prima i conti in Patrimonio.
        </p>
      ) : cashAssets.length > 0 && !isTradeFeeRowEdit ? (
        <div className="space-y-2">
          <Label htmlFor="linkedCashAssetId">
            {selectedType === 'income' ? 'Conto di Accredito' : 'Conto di Prelievo'}
            <span className="text-muted-foreground font-normal ml-1">(opzionale)</span>
          </Label>
          <Select
            value={watchedLinkedCashAssetId || '__none__'}
            onValueChange={(value) => setValue('linkedCashAssetId', value)}
          >
            <SelectTrigger id="linkedCashAssetId">
              <SelectValue placeholder="Nessun conto" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="__none__">Nessun conto</SelectItem>
              {cashAssets.map((asset) => (
                <SelectItem key={asset.id} value={asset.id}>
                  {asset.name} ({asset.currency})
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <p className="text-xs text-muted-foreground">
            Il saldo si muove alla data della voce: subito se è oggi o passata, quel giorno se è futura; in una serie, ogni voce alla sua data.
          </p>
        </div>
      ) : null}

      {/* ---- Commissione: the bank's charge for this row, a spending row of its own
          (lib/utils/expenseFee.ts) in the category chosen in Impostazioni, on the row's account and
          date; on a series, one per occurrence. A fee row never takes a fee of its own. */}
      {/* A transfer out of a property takes no fee (owner, 2026-10-21): it would be debited to the
          house, and the costs of a sale — agency, notary — are spending rows of their own. */}
      {cashAssets.length > 0 && !isFeeRowEdit && !originIsProperty && (
        <div className="space-y-2">
          <Label htmlFor="fee">
            Commissione <span className="text-muted-foreground font-normal">(opzionale)</span>
          </Label>
          <Input
            id="fee"
            type="number"
            step="0.01"
            min="0"
            placeholder="0,00"
            disabled={!feeEnabled}
            aria-describedby="fee-hint"
            {...register('fee', { valueAsNumber: true })}
            aria-invalid={errors.fee ? true : undefined}
            className={errors.fee ? 'border-destructive' : ''}
          />
          {errors.fee && (
            <p role="alert" className="text-sm text-destructive">{errors.fee.message}</p>
          )}
          <p id="fee-hint" className="text-xs text-muted-foreground">
            {feeHint ?? (
              <>
                {EXPENSE_FEE_NEEDS_CATEGORY}{' '}
                <Link href="/dashboard/settings?tab=spese" className="underline underline-offset-2 hover:text-foreground">
                  Impostazioni › Spese
                </Link>
                .
              </>
            )}
          </p>
        </div>
      )}

      {/* ---- Prestito: the loan whose debt this instalment repays ----
          Only on a debt row, and only when a loan carries a debt: the principal of each
          occurrence lowers it on the row's own date (lib/utils/mortgageRepayment.ts). */}
      {selectedType === 'debt' && loans.length > 0 && (
        <div className="space-y-3">
          <div className="space-y-2">
            <Label htmlFor="debtAssetId">
              Riduce il debito di <span className="text-muted-foreground font-normal">(opzionale)</span>
            </Label>
            <Select value={watchedDebtAssetId || '__none__'} onValueChange={(value) => setValue('debtAssetId', value)}>
              <SelectTrigger id="debtAssetId" aria-describedby="debtAssetId-hint">
                <SelectValue placeholder="Nessun prestito" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="__none__">Nessun prestito</SelectItem>
                {loans.map((asset) => (
                  <SelectItem key={asset.id} value={asset.id}>
                    {asset.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <p id="debtAssetId-hint" className="text-xs text-muted-foreground">
              {debtRepaymentHint}
            </p>
          </div>
          {/* An early repayment is one row, never a series: all principal, the costs on its fee. */}
          {watchedDebtAssetId && watchedDebtAssetId !== '__none__' && !selectedIsRecurring && !watchedIsInstallment && (
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                id="isDebtPayoff"
                className="h-4 w-4 rounded"
                checked={!!watchedIsDebtPayoff}
                onChange={(event) => setValue('isDebtPayoff', event.target.checked)}
              />
              <span>Estinzione anticipata (parziale o totale): tutto l&apos;importo riduce il debito</span>
            </label>
          )}
        </div>
      )}

      {/* ---- Fuori dal budget (owner, 2026-10-17) ----
          A spending row Budget must not count: a purchase made for someone else, refunded later.
          Spending types only — an income or a transfer is never in a budget's spending — and in
          the main body, since it is decided row by row; the hint says what stays (the cashflow)
          and what goes (the ceiling, the per-category budgets). On a series or an instalment plan
          every occurrence takes the same flag (lib/services/expenseService.ts). */}
      {selectedType !== 'income' && selectedType !== 'transfer' && (
        <div className="space-y-1">
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              id="excludeFromBudget"
              className="h-4 w-4 rounded"
              checked={!!watchedExcludeFromBudget}
              onChange={(event) => setValue('excludeFromBudget', event.target.checked)}
            />
            <span>{EXPENSE_BUDGET_EXCLUSION_LABEL}</span>
          </label>
          <p id="excludeFromBudget-hint" className="text-xs text-muted-foreground">
            {EXPENSE_BUDGET_EXCLUSION_HINT}
            {(selectedIsRecurring || watchedIsInstallment) && ` ${EXPENSE_BUDGET_EXCLUSION_SERIES_HINT}`}
          </p>
        </div>
      )}

      {/* ---- Divisione: di chi è questa voce (feature-gated) ----
          In the MAIN body and not behind «Impostazioni avanzate», unlike the cost centre: in a
          household that splits its spending this is touched on most rows, and the default
          («In comune») is the one that costs no interaction at all.
          Native radios rather than the SegmentedPill primitive — this picks a VALUE, not a
          panel, so `role=radio` is what a screen reader should meet, and the browser gives the
          arrow-key behaviour for free. */}
      {splitEnabled && familyMembers.length > 0 && selectedType !== 'transfer' && (
        <fieldset className="space-y-2">
          <legend className="text-sm font-medium leading-none">
            {selectedType === 'income' ? 'Entrata di' : 'Spesa di'}
          </legend>
          <div className="flex flex-wrap gap-2">
            {[{ id: '', name: 'In comune' }, ...familyMembers].map((option) => {
              const checked = personalMemberId === option.id;
              return (
                <label
                  key={option.id || '__common__'}
                  className={cn(
                    'inline-flex h-11 cursor-pointer items-center border px-4 text-sm transition-colors', COSTUME_PILL_RADIUS_CLASS,
                    'focus-within:outline-none focus-within:ring-2 focus-within:ring-ring focus-within:ring-offset-2',
                    checked
                      ? 'border-primary bg-primary text-primary-foreground'
                      : 'border-border bg-background text-foreground hover:bg-muted'
                  )}
                >
                  <input
                    type="radio"
                    name="personalMemberId"
                    className="sr-only"
                    value={option.id}
                    checked={checked}
                    onChange={() => setPersonalMemberId(option.id)}
                  />
                  {option.name}
                </label>
              );
            })}
          </div>
          <p className="text-xs text-muted-foreground">
            {selectedType === 'income'
              ? 'Gli stipendi intestati a una persona danno le quote della Divisione.'
              : 'Le voci in comune si dividono in proporzione agli stipendi; le personali restano a chi le ha fatte.'}
          </p>
        </fieldset>
      )}

      {/* ================================================================
          IMPOSTAZIONI AVANZATE
      ================================================================ */}
      <Collapsible open={advancedOpen} onOpenChange={setAdvancedOpen}>
        <CollapsibleTrigger asChild>
          <button
            type="button"
            className={cn(
              'group w-full flex items-center justify-between px-4 py-3',
              'border border-border/60 bg-muted/20', COSTUME_FRAME_RADIUS_CLASS,
              'text-sm font-medium hover:bg-muted/40 transition-colors duration-150',
              'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2',
            )}
          >
            <span>Impostazioni avanzate</span>
            <ChevronDown
              className={cn(
                'h-4 w-4 text-muted-foreground transition-transform duration-200 motion-reduce:transition-none',
                'group-data-[state=open]:rotate-180',
              )}
            />
          </button>
        </CollapsibleTrigger>

        <CollapsibleContent className="space-y-5 pt-4">

          {/* ---- Centro di costo (feature-gated) ---- */}
          {costCentersEnabled && linkableCostCenters.length > 0 && (
            <div className="space-y-2">
              <Label htmlFor="costCenter">Centro di Costo</Label>
              <Select value={selectedCostCenterId} onValueChange={setSelectedCostCenterId}>
                <SelectTrigger id="costCenter">
                  <SelectValue placeholder="Nessun centro di costo" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="__none__">Nessun centro di costo</SelectItem>
                  {linkableCostCenters.map((center) => (
                    <SelectItem key={center.id} value={center.id}>
                      <span className="flex items-center gap-2">
                        {/* The stored colour is a SLOT («chart-1»), not a CSS colour: painted as it
                            is, the dot was invisible. Same resolver, same swatch as the Centri tile. */}
                        <span
                          className="inline-block h-2 w-2 shrink-0 rounded-[2px]"
                          style={{ background: resolveCostCenterColor(center.color, center.id, chartColors) }}
                          aria-hidden="true"
                        />
                        {center.name}
                        {center.archivedAt && <span className="text-muted-foreground">· archiviato</span>}
                      </span>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}

          {/* ---- Legata all'immobile (owner, 2026-10-21) ----
              The house a row belongs to — a mortgage instalment, a home or CPI policy — so a sale in
              Patrimonio › Compravendita proposes to stop its series. Moves no balance; never on a
              transfer, which already names its property as an endpoint. Offered only when a
              property exists, and an edited row keeps the one it names. */}
          {selectedType !== 'transfer' && (transferEndpoints.properties.length > 0 || selectedPropertyId !== '__none__') && (
            <div className="space-y-2">
              <Label htmlFor="propertyAssetId">Legata all&apos;immobile</Label>
              <Select value={selectedPropertyId} onValueChange={setSelectedPropertyId}>
                <SelectTrigger id="propertyAssetId" aria-describedby="propertyAssetId-hint">
                  <SelectValue placeholder="Nessun immobile" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="__none__">Nessun immobile</SelectItem>
                  {transferEndpoints.properties.map((asset) => (
                    <SelectItem key={asset.id} value={asset.id}>
                      {asset.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <p id="propertyAssetId-hint" className="text-xs text-muted-foreground">
                {EXPENSE_PROPERTY_LINK_HINT}
                {selectedIsRecurring && ` ${EXPENSE_PROPERTY_LINK_SERIES_HINT}`}
              </p>
            </div>
          )}

          {/* ---- Link ---- */}
          <div className="space-y-2">
            <Label htmlFor="link">
              Link
              <span className="text-muted-foreground font-normal ml-1">(opzionale)</span>
            </Label>
            <Input
              id="link"
              type="url"
              {...register('link')}
              aria-invalid={errors.link ? true : undefined}
              placeholder="https://www.amazon.it/ordini/..."
              className={errors.link ? 'border-destructive' : ''}
            />
            {errors.link && (
              <p className="text-sm text-destructive">{errors.link.message}</p>
            )}
          </div>

          {/* ---- Acquisto rateale (solo spese non necessarie/necessarie, solo creazione) ---- */}
          {!expense && (selectedType === 'variable' || selectedType === 'fixed') && (
            <div className={cn('space-y-4 border border-border/60 bg-muted/30 p-4', COSTUME_FRAME_RADIUS_CLASS)}>
              <div className="flex items-center justify-between">
                <div className="space-y-0.5">
                  <Label htmlFor="isInstallment" className="text-sm font-medium cursor-pointer">
                    Acquisto rateale
                  </Label>
                  <p className="text-xs text-muted-foreground">
                    Crea rate mensili con importi personalizzabili
                  </p>
                </div>
                <Switch
                  id="isInstallment"
                  checked={watchedIsInstallment || false}
                  onCheckedChange={(checked) => {
                    setValue('isInstallment', checked);
                    if (checked) {
                      setValue('isRecurring', false);
                      setValue('installmentMode', 'auto');
                      setValue('installmentStartDate', getValues('date'));
                      // Carry over an amount already typed before the toggle was flipped —
                      // the field is hidden from here on, so this is its last chance to
                      // become the plan's total instead of being silently dropped.
                      const currentAmount = getValues('amount');
                      if (currentAmount && currentAmount > 0) {
                        setValue('installmentTotalAmount', currentAmount);
                      }
                    }
                  }}
                />
              </div>

              {watchedIsInstallment && (
                <Tabs
                  defaultValue="auto"
                  onValueChange={(mode) =>
                    setValue('installmentMode', mode as 'auto' | 'manual')
                  }
                >
                  <TabsList className="grid w-full grid-cols-2">
                    <TabsTrigger value="auto">Calcolo automatico</TabsTrigger>
                    <TabsTrigger value="manual">Importi personalizzati</TabsTrigger>
                  </TabsList>

                  <TabsContent value="auto" className="space-y-4 mt-4">
                    <div className="grid grid-cols-2 gap-4">
                      <div className="space-y-2">
                        <Label htmlFor="installmentTotalAmount">Importo totale *</Label>
                        <Input
                          id="installmentTotalAmount"
                          type="number"
                          step="0.01"
                          min="0.01"
                          placeholder="333.41"
                          {...register('installmentTotalAmount', { valueAsNumber: true })}
                          aria-invalid={errors.installmentTotalAmount ? true : undefined}
                        />
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor="installmentCount">Numero di rate *</Label>
                        <Input
                          id="installmentCount"
                          type="number"
                          min="2"
                          max="60"
                          placeholder="5"
                          {...register('installmentCount', { valueAsNumber: true })}
                          aria-invalid={errors.installmentCount ? true : undefined}
                        />
                      </div>
                    </div>

                    <div className="space-y-2">
                      <Label htmlFor="installmentStartDate">Prima rata il *</Label>
                      <Controller
                        control={control}
                        name="installmentStartDate"
                        render={({ field }) => (
                          <Input
                            id="installmentStartDate"
                            type="date"
                            value={field.value ? format(field.value, 'yyyy-MM-dd') : ''}
                            onChange={(e) => {
                              const dateString = e.target.value;
                              if (dateString) {
                                const date = new Date(dateString + 'T00:00:00');
                                if (!Number.isNaN(date.getTime())) field.onChange(date);
                              }
                            }}
                          />
                        )}
                      />
                    </div>

                    {watchedInstallmentTotalAmount && (watchedInstallmentCount ?? 0) > 1 && (
                      <div className="p-3 rounded-lg bg-primary/5 border border-primary/10">
                        <p className="text-xs font-medium text-muted-foreground mb-1.5 uppercase tracking-wide">
                          Divisione
                        </p>
                        <InstallmentPreview
                          total={watchedInstallmentTotalAmount}
                          count={watchedInstallmentCount ?? 2}
                        />
                      </div>
                    )}
                  </TabsContent>

                  <TabsContent value="manual" className="space-y-4 mt-4">
                    {/* The total lives here too, not only in «auto»: it is the ONE place that
                        declares what the purchase costs, and the seed «Genera campi rate»
                        divides. The per-instalment fields below still win on save. */}
                    <div className="space-y-2">
                      <Label htmlFor="installmentTotalAmountManual">Importo totale *</Label>
                      <Input
                        id="installmentTotalAmountManual"
                        type="number"
                        step="0.01"
                        min="0.01"
                        placeholder="333.41"
                        {...register('installmentTotalAmount', { valueAsNumber: true })}
                        aria-invalid={errors.installmentTotalAmount ? true : undefined}
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-4">
                      <div className="space-y-2">
                        <Label htmlFor="installmentCountManual">Numero di rate *</Label>
                        <Input
                          id="installmentCountManual"
                          type="number"
                          min="2"
                          max="60"
                          placeholder="5"
                          {...register('installmentCount', { valueAsNumber: true })}
                          aria-invalid={errors.installmentCount ? true : undefined}
                        />
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor="installmentStartDateManual">Prima rata il *</Label>
                        <Controller
                          control={control}
                          name="installmentStartDate"
                          render={({ field }) => (
                            <Input
                              id="installmentStartDateManual"
                              type="date"
                              value={field.value ? format(field.value, 'yyyy-MM-dd') : ''}
                              onChange={(e) => {
                                const dateString = e.target.value;
                                if (dateString) {
                                  const date = new Date(dateString + 'T00:00:00');
                                  if (!Number.isNaN(date.getTime())) field.onChange(date);
                                }
                              }}
                            />
                          )}
                        />
                      </div>
                    </div>

                    {(watchedInstallmentCount ?? 0) > 1 && (
                      <>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => {
                            const count = getValues('installmentCount') || 2;
                            const baseAmount = getValues('installmentTotalAmount') || 0;
                            const perInstallment = Number((baseAmount / count).toFixed(2));
                            setValue(
                              'installmentAmounts',
                              new Array(count).fill(perInstallment)
                            );
                          }}
                        >
                          Genera campi rate
                        </Button>

                        {watchedInstallmentAmounts &&
                          watchedInstallmentAmounts.length > 0 && (
                            <div className="space-y-2 max-h-[240px] overflow-y-auto">
                              {Array.from({ length: watchedInstallmentCount || 0 }).map(
                                (_, index) => {
                                  const installmentDate = calculateInstallmentDate(
                                    watchedInstallmentStartDate || new Date(),
                                    index
                                  );
                                  return (
                                    <div key={`installment-${index}`} className="flex items-center gap-2">
                                      <Label className="w-36 text-sm shrink-0 text-muted-foreground">
                                        Rata {index + 1} (
                                        {format(installmentDate, 'MMM yyyy', {
                                          locale: it,
                                        })}
                                        ):
                                      </Label>
                                      <Input
                                        type="number"
                                        step="0.01"
                                        placeholder="0.00"
                                        {...register(`installmentAmounts.${index}`, {
                                          valueAsNumber: true,
                                        })}
                                      />
                                    </div>
                                  );
                                }
                              )}
                            </div>
                          )}

                        {watchedInstallmentAmounts &&
                          watchedInstallmentAmounts.length > 0 && (
                            <div className="flex justify-end px-1">
                              <span className="text-sm font-medium font-mono">
                                Totale:{' '}
                                {formatCurrency(
                                  (watchedInstallmentAmounts || []).reduce(
                                    (sum: number, amt: number) => sum + (amt || 0),
                                    0
                                  )
                                )}
                              </span>
                            </div>
                          )}
                      </>
                    )}
                  </TabsContent>
                </Tabs>
              )}
            </div>
          )}

          {/* ---- Ricorrenza (spese necessarie/non necessarie/debiti, solo creazione) ----
               One toggle, not one per cadence: the two are mutually exclusive, and two
               switches kept out of sync by hand are a state machine the user has to run.
               `canTypeRecur` is the single source on which types may recur. */}
          {canTypeRecur(selectedType) && !expense && (
            <div className={cn('space-y-4 border border-border/60 bg-muted/30 p-4', COSTUME_FRAME_RADIUS_CLASS)}>
              <div className="flex items-center justify-between gap-3">
                <div className="space-y-0.5 min-w-0">
                  <Label htmlFor="isRecurring" className="text-sm font-medium cursor-pointer">
                    Ricorrenza
                  </Label>
                  <p className="text-xs text-muted-foreground">
                    Crea questa voce in anticipo per più mesi o più anni
                  </p>
                </div>
                <Switch
                  id="isRecurring"
                  checked={selectedIsRecurring || false}
                  onCheckedChange={(checked) => {
                    setValue('isRecurring', checked);
                    if (checked) setValue('isInstallment', false);
                  }}
                  disabled={watchedIsInstallment}
                />
              </div>

              {selectedIsRecurring && (
                <div className="space-y-4">
                  <Controller
                    control={control}
                    name="recurringFrequency"
                    render={({ field }) => (
                      <SegmentedPill
                        options={RECURRENCE_FREQUENCY_OPTIONS}
                        value={field.value ?? DEFAULT_RECURRENCE_FREQUENCY}
                        onChange={(next) => {
                          field.onChange(next);
                          // The count means months on one cadence and years on the other, so
                          // carrying "12" across the switch would silently turn a year of
                          // payments into twelve. Re-propose the new cadence's default, but
                          // only while the user is still sitting on the old one's.
                          if (getValues('recurringCount') === DEFAULT_RECURRENCE_COUNT[recurringFrequency]) {
                            setValue('recurringCount', DEFAULT_RECURRENCE_COUNT[next]);
                          }
                        }}
                        layoutId="expense-recurrence-frequency"
                        ariaLabel="Cadenza della ricorrenza"
                      />
                    )}
                  />

                  <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <Label htmlFor="recurringCount">
                        {recurringFrequency === 'yearly' ? 'Numero di anni *' : 'Numero di mesi *'}
                      </Label>
                      <Input
                        id="recurringCount"
                        type="number"
                        min="1"
                        max={MAX_RECURRENCE_OCCURRENCES[recurringFrequency]}
                        {...register('recurringCount', { valueAsNumber: true })}
                        aria-invalid={errors.recurringCount ? true : undefined}
                        className={errors.recurringCount ? 'border-destructive' : ''}
                      />
                      {errors.recurringCount && (
                        <p className="text-sm text-destructive">
                          {errors.recurringCount.message}
                        </p>
                      )}
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="recurringDay">Giorno del mese *</Label>
                      <Input
                        id="recurringDay"
                        type="number"
                        min="1"
                        max="31"
                        {...register('recurringDay', { valueAsNumber: true })}
                        aria-invalid={errors.recurringDay ? true : undefined}
                        className={errors.recurringDay ? 'border-destructive' : ''}
                      />
                      {errors.recurringDay && (
                        <p className="text-sm text-destructive">
                          {errors.recurringDay.message}
                        </p>
                      )}
                      <p className="text-xs text-muted-foreground">
                        {recurringFrequency === 'yearly'
                          ? 'Es: il 10 dello stesso mese, ogni anno'
                          : recurringOnLastDay
                            ? 'Fine mese: 31 gennaio, 28 febbraio, 30 aprile'
                            : 'Es: il 10 di ogni mese'}
                      </p>
                    </div>
                  </div>

                  {/* A monthly series that follows the month's end (a mortgage, a rent): the day
                      becomes 31 and the series' own clamp lands it on the 28th, 29th or 30th. */}
                  {recurringFrequency === 'monthly' && (
                    <div className="flex items-center justify-between gap-3">
                      <Label htmlFor="recurringLastDay" className="cursor-pointer">
                        L’ultimo giorno del mese
                      </Label>
                      <Switch
                        id="recurringLastDay"
                        checked={recurringOnLastDay}
                        onCheckedChange={(checked) =>
                          setValue(
                            'recurringDay',
                            // Off: back to the date's own day — but never 31, which IS the last day.
                            checked ? LAST_DAY_OF_MONTH : Math.min(getValues('date')?.getDate() ?? 1, LAST_DAY_OF_MONTH - 1),
                            { shouldValidate: true, shouldDirty: true }
                          )
                        }
                      />
                    </div>
                  )}

                  {/* The series is materialised as real future-dated rows, so it shows up in
                      Cashflow and Analisi straight away. Stating it costs one line; letting
                      the user discover it from an unexpected projection costs their trust. */}
                  {recurrencePreview && (
                    <p className="text-xs text-muted-foreground">{recurrencePreview}</p>
                  )}
                </div>
              )}
            </div>
          )}

        </CollapsibleContent>
      </Collapsible>

    </form>
  );
}

// ---------------------------------------------------------------------------
// Main component
// ---------------------------------------------------------------------------
const EMPTY_CATEGORIES: ExpenseCategory[] = [];
const EMPTY_ASSETS: Asset[] = [];
const EMPTY_COST_CENTERS: CostCenter[] = [];
const EMPTY_FAMILY_MEMBERS: FamilyMember[] = [];

export function ExpenseDialog({ open, onClose, expense, initialValues, onSuccess, returnFocusTo }: Readonly<ExpenseDialogProps>) {
  const { user } = useAuth();
  const { ownerId } = useActiveAccount();
  const queryClient = useQueryClient();

  // The modal's reading IS the status line: what the form wants, what it is doing, how it went.
  const [status, setStatus] = useState<ModalStatus>({ phase: 'idle' });

  // The four reads — categories, assets, settings, cost centres — from the keys every page shares
  // (2026-09-29), only while the dialog is open: on Cashflow they are already in the cache, so
  // «Nuova spesa» opens with nothing to wait for. Until 2026-09-29 each opening read them again.
  const readsEnabled = open && !!user;
  const { data: categories = EMPTY_CATEGORIES, isLoading: loadingCategories } = useExpenseCategories(ownerId, { enabled: readsEnabled });
  const { data: allAssets = EMPTY_ASSETS } = useAssets(ownerId, { enabled: readsEnabled });
  const { data: settings } = useSettings(ownerId, { enabled: readsEnabled });
  const { data: costCenters = EMPTY_COST_CENTERS } = useCostCenters(ownerId, { enabled: readsEnabled });
  const cashAssets = useMemo(() => allAssets.filter((a) => a.type === 'cash' && a.assetClass === 'cash'), [allAssets]);
  // Where a transfer can start and land: the accounts, and the properties whose value lives in
  // `quantity` at price 1 (lib/utils/propertyTransfer.ts) — a deposit on a house moves the
  // account's money into the property's value (2026-10-10), a sale the other way (2026-10-21).
  const transferEndpoints = useMemo(
    () => ({ accounts: cashAssets, properties: allAssets.filter(isTransferableProperty) }),
    [allAssets, cashAssets]
  );
  // Loans a debt row can repay. A loan already named by the row stays listed even once its debt
  // is repaid (and so does a property the migration has not reached).
  const loans = useMemo(() => allAssets.filter((a) => isRepayableDebt(a) || a.id === expense?.debtAssetId), [allAssets, expense?.debtAssetId]);
  // A fee row names the row it was charged for and takes no fee of its own.
  const isFeeRowEdit = !!expense && isFeeRow(expense);
  // A trade's fee row: its trade, in Patrimonio, keeps type, amount, date and account (2026-11-12).
  const isTradeFeeRowEdit = !!expense && isTradeFeeRow(expense);
  // Every account this opening has listed: one the reader saw is never dropped for them (the save rule below).
  const listedAccountIds = useRef(new Set<string>());
  useEffect(() => {
    if (!open) listedAccountIds.current.clear();
    else for (const asset of cashAssets) listedAccountIds.current.add(asset.id);
  }, [open, cashAssets]);
  const defaultDebitCashAssetId = settings?.defaultDebitCashAssetId || '__none__';
  const defaultCreditCashAssetId = settings?.defaultCreditCashAssetId || '__none__';
  const costCentersEnabled = settings?.costCentersEnabled ?? false;
  const [selectedCostCenterId, setSelectedCostCenterId] = useState<string>('__none__');
  // «Legata all'immobile», same shape as the cost centre: a plain state, no validation.
  const [selectedPropertyId, setSelectedPropertyId] = useState<string>('__none__');
  // Divisione: '' is «in comune», the default. Stored as its own state rather than a form field
  // because it is not validated and has no error state — same shape as the cost centre above.
  const splitEnabled = settings?.expenseSplitEnabled ?? false;
  const spendingRolesEnabled = settings?.spendingRolesEnabled ?? false;
  const familyMembers = useMemo(() => settings?.familyMembers ?? EMPTY_FAMILY_MEMBERS, [settings]);
  const [personalMemberId, setPersonalMemberId] = useState<string>('');
  // Where a new fee lands (Impostazioni › Spese), read with the other settings; null until the
  // settings document has answered (the field waits, it does not guess).
  const feeSettings = useMemo<ExpenseFeeSettings | null>(
    () => (settings === undefined ? null : { transferFeeCategoryId: settings?.transferFeeCategoryId, transferFeeSubCategoryId: settings?.transferFeeSubCategoryId }),
    [settings],
  );
  // The fee row the edited row already carries, stored WITH the row it was read for
  // (AGENTS.md § React Query and Derived State → state belonging to a subject): a stale read falls back to «loading».
  const [savedFeeRead, setSavedFeeRead] = useState<{ expenseId: string; failed: boolean; fee: Expense | null } | null>(null);
  const [categoryDialogOpen, setCategoryDialogOpen] = useState(false);
  const [categoryInitialName, setCategoryInitialName] = useState('');
  const [categoryEditTarget, setCategoryEditTarget] = useState<ExpenseCategory | null>(null);
  const [subCategoryInitialName, setSubCategoryInitialName] = useState('');
  const [advancedOpen, setAdvancedOpen] = useState(() => isAdvancedPrePopulated(expense));
  // 1 = type picker, 2 = form. Edit mode never leaves step 2 (see the file header).
  const [step, setStep] = useState<1 | 2>(() => (expense ? 2 : 1));

  const form = useForm<ExpenseFormValues>({
    resolver: zodResolver(expenseSchema),
    defaultValues: {
      type: 'variable',
      currency: 'EUR',
      date: new Date(),
      isRecurring: false,
      recurringFrequency: DEFAULT_RECURRENCE_FREQUENCY,
      recurringCount: DEFAULT_RECURRENCE_COUNT[DEFAULT_RECURRENCE_FREQUENCY],
      isInstallment: false,
      installmentMode: 'auto',
      installmentCount: 2,
      installmentAmounts: [],
      linkedCashAssetId: '__none__',
      transferCashAssetId: '__none__',
      fee: Number.NaN,
      debtAssetId: '__none__',
      isDebtPayoff: false,
    },
  });
  const { reset, setValue, getValues, control, formState: { isSubmitting } } = form;

  const selectedType = useWatch({ control, name: 'type' }) as ExpenseType;
  const selectedCategoryId = useWatch({ control, name: 'categoryId' });
  const selectedIsRecurring = useWatch({ control, name: 'isRecurring' });
  const selectedRecurringFrequency = useWatch({ control, name: 'recurringFrequency' });
  const selectedRecurringCount = useWatch({ control, name: 'recurringCount' });
  const selectedRecurringDay = useWatch({ control, name: 'recurringDay' });
  const selectedDate = useWatch({ control, name: 'date' });
  const watchedIsInstallment = useWatch({ control, name: 'isInstallment' });
  const watchedInstallmentCount = useWatch({ control, name: 'installmentCount' });
  const watchedInstallmentTotalAmount = useWatch({ control, name: 'installmentTotalAmount' });
  const watchedInstallmentStartDate = useWatch({ control, name: 'installmentStartDate' });
  const watchedInstallmentAmounts = useWatch({ control, name: 'installmentAmounts' });
  const watchedLinkedCashAssetId = useWatch({ control, name: 'linkedCashAssetId' });
  const watchedTransferCashAssetId = useWatch({ control, name: 'transferCashAssetId' });
  const watchedSubCategoryId = useWatch({ control, name: 'subCategoryId' });
  const watchedFee = useWatch({ control, name: 'fee' });
  const watchedDebtAssetId = useWatch({ control, name: 'debtAssetId' });
  const watchedIsDebtPayoff = useWatch({ control, name: 'isDebtPayoff' });
  const watchedExcludeFromBudget = useWatch({ control, name: 'excludeFromBudget' });
  const watchedAmount = useWatch({ control, name: 'amount' });

  const isEdit = !!expense;

  /**
   * What the series will actually write, in one sentence.
   *
   * The occurrences are real documents, not a rule: the user is about to add up to 360 rows to
   * their Cashflow, and the span they cover is the only thing that makes that number legible.
   * Built from the SAME `buildRecurrenceDates` the service uses, so the preview cannot promise
   * a last payment the write then places somewhere else.
   */
  const recurrencePreview = useMemo(() => {
    if (!selectedIsRecurring || !selectedDate || !selectedRecurringCount) return null;
    const frequency = selectedRecurringFrequency ?? DEFAULT_RECURRENCE_FREQUENCY;
    if (
      !Number.isFinite(selectedRecurringCount) ||
      selectedRecurringCount < 1 ||
      selectedRecurringCount > MAX_RECURRENCE_OCCURRENCES[frequency]
    ) {
      return null;
    }
    const dates = buildRecurrenceDates({
      start: selectedDate,
      frequency,
      count: selectedRecurringCount,
      dayOfMonth: selectedRecurringDay,
    });
    if (dates.length === 0) return null;
    const first = format(dates[0], 'dd/MM/yyyy');
    const last = format(dates[dates.length - 1], 'dd/MM/yyyy');
    if (dates.length === 1) return `Verrà creata 1 voce, il ${first}.`;
    return `Verranno create ${dates.length} voci, dal ${first} al ${last}.`;
  }, [
    selectedIsRecurring,
    selectedDate,
    selectedRecurringFrequency,
    selectedRecurringCount,
    selectedRecurringDay,
  ]);

  // A category written from here (a new one, the transfer stub) reaches the key every reader
  // shares: an invalidation, never a private copy of the list.
  const loadCategories = useCallback(
    () => queryClient.invalidateQueries({ queryKey: queryKeys.expenses.categories(ownerId || '') }),
    [queryClient, ownerId],
  );

  // The transfer category id fetched during THIS opening (see the auto-set effect below).
  const transferCategoryIdRef = useRef<string | null>(null);
  /** The day of the date the recurring-day effect last saw: tells a mirrored 31 from a chosen one. */
  const previousDateDayRef = useRef<number | null>(null);

  // The step, the status line, the advanced disclosure and the two non-form fields belong to
  // one opening over one row: they are adjusted during render when `open` or `expense` changes
  // (React's "adjusting state when a prop changes"), never from an effect
  // (`react-hooks/set-state-in-effect`). Re-running on every open is what makes a second
  // "nuova voce" start from the picker again — `expense` stays null between opens. The form
  // itself is reset in the effect further down: `reset` is not a state setter.
  // `initialValues` (a new row opened already filled) is part of the subject: the same dialog
  // opened on another proposal starts from that proposal.
  const [openSubject, setOpenSubject] = useState<{
    open: boolean;
    expense: Expense | null | undefined;
    initialValues: ExpenseDialogInitialValues | null | undefined;
  } | null>(null);
  if (!openSubject || openSubject.open !== open || openSubject.expense !== expense || openSubject.initialValues !== initialValues) {
    setOpenSubject({ open, expense, initialValues });
    if (open) {
      // What fills the non-form fields: the edited row, else the values a new row opens on.
      const source = expense ?? initialValues;
      setStatus({ phase: 'idle' });
      // A prefilled row has its type and category already: it opens on the form, not on the picker.
      setStep(expense || initialValues?.categoryId ? 2 : 1);
      setAdvancedOpen(isAdvancedPrePopulated(source));
      setSelectedCostCenterId(source?.costCenterId || '__none__');
      setSelectedPropertyId(source?.propertyAssetId || '__none__');
      setPersonalMemberId(source?.personalMemberId || '');
    }
  }

  useEffect(() => {
    if (!open) return;
    transferCategoryIdRef.current = null; // Reset transfer category cache on dialog open
  }, [open, expense]);

  useEffect(() => {
    // A prefilled row keeps its subcategory while its category is the one it opened on.
    if (initialValues?.categoryId && selectedCategoryId === initialValues.categoryId) return;
    if (!expense) {
      setValue('subCategoryId', '');
    }
  }, [selectedCategoryId, expense, initialValues, setValue]);

  // Auto-set transfer category when type changes to 'transfer'.
  // Guard with a ref to avoid re-fetching if the user toggles type back and forth.
  // Runs in edit mode too (a row re-typed INTO a transfer needs a transfer category),
  // but never overrides a transfer category already in place — whether the row's own
  // (transfer → transfer edits) or one the user picked by hand.
  useEffect(() => {
    if (selectedType === 'transfer' && user && ownerId && open) {
      const currentCategoryId = getValues('categoryId');
      if (categories.some((c) => c.id === currentCategoryId && c.type === 'transfer')) {
        return;
      }
      if (transferCategoryIdRef.current) {
        // Already fetched in this dialog session — reuse cached ID
        setValue('categoryId', transferCategoryIdRef.current);
        return;
      }
      // Use the already-loaded category list first to avoid an unnecessary Firestore
      // write (ensureTransferCategory creates the stub even on dialog cancel).
      const existingTransferCat = categories.find(c => c.type === 'transfer');
      if (existingTransferCat) {
        transferCategoryIdRef.current = existingTransferCat.id;
        setValue('categoryId', existingTransferCat.id);
        return;
      }
      ensureTransferCategory(ownerId).then((catId) => {
        transferCategoryIdRef.current = catId;
        setValue('categoryId', catId);
        loadCategories();
      }).catch(console.error);
    }
  }, [selectedType, user, ownerId, open, getValues, setValue, categories, loadCategories]);

  useEffect(() => {
    if (!open) return;
    if (expense) {
      reset({
        type: expense.type,
        categoryId: expense.categoryId,
        subCategoryId: expense.subCategoryId || '',
        amount: Math.abs(expense.amount),
        currency: expense.currency,
        date: expense.date,
        notes: expense.notes || '',
        link: expense.link || '',
        isRecurring: expense.isRecurring || false,
        recurringFrequency: resolveRecurrenceFrequency(expense.recurringFrequency),
        recurringDay: expense.recurringDay,
        // The length of a saved series is not editable from a single row: the toggle and its
        // fields are creation-only. 1 keeps the value valid without implying anything.
        recurringCount: 1,
        linkedCashAssetId: expense.linkedCashAssetId || '__none__',
        transferCashAssetId: expense.transferCashAssetId || '__none__',
        // Filled in when the fee row has been read (the effect below).
        fee: Number.NaN,
        debtAssetId: expense.debtAssetId || '__none__',
        isDebtPayoff: expense.isDebtPayoff === true,
        excludeFromBudget: expense.excludeFromBudget === true,
      });
    } else {
      reset({
        type: 'variable',
        categoryId: '',
        subCategoryId: '',
        amount: undefined as unknown as number,
        currency: 'EUR',
        date: new Date(),
        notes: '',
        link: '',
        isRecurring: false,
        recurringFrequency: DEFAULT_RECURRENCE_FREQUENCY,
        recurringDay: new Date().getDate(),
        recurringCount: DEFAULT_RECURRENCE_COUNT[DEFAULT_RECURRENCE_FREQUENCY],
        linkedCashAssetId: '__none__',
        transferCashAssetId: '__none__',
        fee: Number.NaN,
        debtAssetId: '__none__',
        isDebtPayoff: false,
        excludeFromBudget: false,
        // A new row opened already filled: its values over the blank ones, field by field (the
        // cost centre, the property and the member are not form fields — the opening subject
        // above takes them).
        ...(initialValues?.type !== undefined ? { type: initialValues.type } : {}),
        ...(initialValues?.categoryId !== undefined ? { categoryId: initialValues.categoryId } : {}),
        ...(initialValues?.subCategoryId !== undefined ? { subCategoryId: initialValues.subCategoryId } : {}),
        ...(initialValues?.amount !== undefined ? { amount: initialValues.amount } : {}),
        ...(initialValues?.currency !== undefined ? { currency: initialValues.currency } : {}),
        ...(initialValues?.date !== undefined ? { date: initialValues.date, recurringDay: initialValues.date.getDate() } : {}),
        ...(initialValues?.notes !== undefined ? { notes: initialValues.notes } : {}),
        ...(initialValues?.link !== undefined ? { link: initialValues.link } : {}),
        ...(initialValues?.linkedCashAssetId !== undefined ? { linkedCashAssetId: initialValues.linkedCashAssetId } : {}),
        ...(initialValues?.excludeFromBudget !== undefined ? { excludeFromBudget: initialValues.excludeFromBudget } : {}),
        // The kinds the card writes since 2026-11: a transfer's other end, an instalment's loan,
        // a series (its day AFTER the date's, which sets it), the fee.
        ...(initialValues?.transferCashAssetId !== undefined ? { transferCashAssetId: initialValues.transferCashAssetId } : {}),
        ...(initialValues?.debtAssetId !== undefined ? { debtAssetId: initialValues.debtAssetId } : {}),
        ...(initialValues?.isDebtPayoff !== undefined ? { isDebtPayoff: initialValues.isDebtPayoff } : {}),
        ...(initialValues?.isRecurring !== undefined ? { isRecurring: initialValues.isRecurring } : {}),
        ...(initialValues?.recurringFrequency !== undefined ? { recurringFrequency: initialValues.recurringFrequency } : {}),
        ...(initialValues?.recurringCount !== undefined ? { recurringCount: initialValues.recurringCount } : {}),
        ...(initialValues?.recurringDay !== undefined ? { recurringDay: initialValues.recurringDay } : {}),
        ...(initialValues?.fee !== undefined ? { fee: initialValues.fee } : {}),
      });
    }
  }, [expense, initialValues, reset, open]);

  // A NEW row opens on the default account of its type (Impostazioni › Spese) once the settings
  // have answered. Declared AFTER the reset effect above, so in the commit that opens the dialog
  // the reset clears the field first and this fills it — the order the old async loader had.
  useEffect(() => {
    // A prefilled row names its account: the default must not replace it.
    if (!open || expense || !settings || initialValues?.linkedCashAssetId) return;
    const currentType = getValues('type');
    const defaultId = currentType === 'income' ? defaultCreditCashAssetId : defaultDebitCashAssetId;
    if (defaultId !== '__none__') setValue('linkedCashAssetId', defaultId);
  }, [open, expense, initialValues, settings, defaultCreditCashAssetId, defaultDebitCashAssetId, getValues, setValue]);

  // The fee row of an edited row is read at each opening and its amount put in the field:
  // the fee is edited FROM its parent (lib/utils/expenseFee.ts). Promise-style, so the setters
  // run inside `.then` (see `loadCashAssets`), and after the reset above has cleared the field.
  useEffect(() => {
    if (!open || !expense || !expense.transferFeeExpenseId) return;
    let cancelled = false;
    getFeeOf(expense)
      .then((fee) => {
        if (cancelled) return;
        setSavedFeeRead({ expenseId: expense.id, failed: false, fee });
        if (fee) setValue('fee', Math.abs(fee.amount));
      })
      .catch((error) => {
        console.error('Error loading the fee row:', error);
        if (!cancelled) setSavedFeeRead({ expenseId: expense.id, failed: true, fee: null });
      });
    return () => {
      cancelled = true;
    };
  }, [open, expense, setValue]);

  useEffect(() => {
    if (!expense && open && !initialValues?.linkedCashAssetId) {
      const defaultId =
        selectedType === 'income' ? defaultCreditCashAssetId : defaultDebitCashAssetId;
      if (defaultId !== '__none__') {
        setValue('linkedCashAssetId', defaultId);
      }
    }
  }, [defaultDebitCashAssetId, defaultCreditCashAssetId, selectedType, expense, initialValues, open, setValue]);

  useEffect(() => {
    if (!selectedDate || !selectedIsRecurring || expense) return;
    // A series opened prefilled (the Assistente's «Modifica», 2026-11) keeps the day it names —
    // «il 5 di ogni mese» from a date of the 20th — until the user moves the date.
    const keepsPrefilledDay = initialValues?.recurringDay !== undefined && initialValues.date?.getTime() === selectedDate.getTime();
    // «L'ultimo giorno del mese» switched on by hand survives a moved date (2026-12-04); a 31 that
    // only mirrored a date of the 31st follows the date like any other day.
    const previousDateDay = previousDateDayRef.current;
    previousDateDayRef.current = selectedDate.getDate();
    const keepsLastDay = isLastDayOfMonth(getValues('recurringDay')) && previousDateDay !== null && previousDateDay !== LAST_DAY_OF_MONTH;
    if (!keepsPrefilledDay && !keepsLastDay) setValue('recurringDay', selectedDate.getDate());
  }, [selectedDate, selectedIsRecurring, expense, initialValues, setValue, getValues]);

  const availableCategories = useMemo(
    () =>
      categories
        .filter((cat) => cat.type === selectedType)
        .sort((a, b) => a.name.localeCompare(b.name, 'it'))
        .map((cat) => {
          const LazyIcon = cat.icon ? getLazyIcon(cat.icon) : null;
          return {
            value: cat.id,
            label: cat.name,
            color: cat.color || 'var(--primary)',
            icon: LazyIcon ? (
              <Suspense fallback={<Tag className="h-3.5 w-3.5" aria-hidden="true" />}>
                <LazyIcon className="h-3.5 w-3.5" aria-hidden="true" />
              </Suspense>
            ) : undefined,
          };
        }),
    [categories, selectedType]
  );

  const selectedCategory = useMemo(
    () => categories.find((cat) => cat.id === selectedCategoryId),
    [categories, selectedCategoryId]
  );

  const availableSubCategories = useMemo(
    () =>
      (selectedCategory?.subCategories || [])
        .sort((a, b) => a.name.localeCompare(b.name, 'it'))
        .map((sub) => {
          const LazyIcon = sub.icon ? getLazyIcon(sub.icon) : null;
          return {
            value: sub.id,
            label: sub.name,
            icon: LazyIcon ? (
              <Suspense fallback={<Tag className="h-3.5 w-3.5" aria-hidden="true" />}>
                <LazyIcon className="h-3.5 w-3.5" aria-hidden="true" />
              </Suspense>
            ) : undefined,
          };
        }),
    [selectedCategory]
  );

  // The saved fee of an edited row: `ready` (read, or nothing to read), `loading` or `failed`.
  const savedFee = useMemo((): { state: 'ready' | 'loading' | 'failed'; fee: Expense | null } => {
    if (!expense || !expense.transferFeeExpenseId) return { state: 'ready', fee: null };
    if (savedFeeRead?.expenseId !== expense.id) return { state: 'loading', fee: null };
    return savedFeeRead.failed ? { state: 'failed', fee: null } : { state: 'ready', fee: savedFeeRead.fee };
  }, [expense, savedFeeRead]);

  const feeCategory = useMemo(
    () => resolveExpenseFeeCategory(categories, feeSettings),
    [categories, feeSettings]
  );

  // A saved fee keeps its own category, so it stays editable (and clearable) even after the
  // setting is removed; a new one needs the setting.
  const feeEnabled = savedFee.state === 'ready' && (savedFee.fee !== null || feeCategory !== null);
  const feeHint =
    savedFee.state === 'loading'
      ? EXPENSE_FEE_READING
      : savedFee.state === 'failed'
        ? EXPENSE_FEE_UNREAD
        : describeExpenseFeeField({
            amount: normalizeExpenseFee(watchedFee),
            categoryLabel: savedFee.fee
              ? expenseFeeCategoryLabel(savedFee.fee)
              : feeCategory
                ? expenseFeeCategoryLabel(feeCategory)
                : null,
            savedAmount: savedFee.fee ? Math.abs(savedFee.fee.amount) : null,
            type: selectedType,
            isSeries: !isEdit && (!!selectedIsRecurring || !!watchedIsInstallment),
          });

  const debtRepaymentHint = useMemo(() => {
    const loan = loans.find((asset) => asset.id === watchedDebtAssetId);
    if (!loan) return describeDebtRepaymentField({ loanName: null, debt: 0, instalment: null, split: null });
    const debt = debtBalanceOf(loan);
    const instalment = typeof watchedAmount === 'number' && Number.isFinite(watchedAmount) && watchedAmount > 0 ? watchedAmount : null;
    const isPayoff = watchedIsDebtPayoff === true;
    const now = new Date();
    const date = selectedDate instanceof Date && !Number.isNaN(selectedDate.getTime()) ? selectedDate : now;
    // The line follows the save's own decision (planDebtEdit): a settled row the form has not
    // changed keeps the figures stamped the day it settled; anything else is split again on
    // today's debt, as the save will do — and declared an estimate while the date is to come.
    const unchanged =
      isEdit && expense && instalment !== null && typeof expense.debtPrincipalRepaid === 'number'
        ? planDebtEdit(expense, { type: selectedType, amount: -instalment, debtAssetId: loan.id, isDebtPayoff: isPayoff, date }, now).unchanged
        : false;
    return describeDebtRepaymentField({
      loanName: loan.name,
      debt,
      annualRatePct: loan.debtInterestRate,
      instalment,
      split: instalment === null ? null : splitInstalment(instalment, debt, loan.debtInterestRate, isPayoff),
      isPayoff,
      isScheduled: settlesLater(date, now),
      settled: unchanged && expense ? { date: expense.date, principal: expense.debtPrincipalRepaid ?? 0, interest: expense.debtInterestPaid ?? 0 } : null,
    });
  }, [loans, watchedDebtAssetId, watchedAmount, watchedIsDebtPayoff, selectedDate, selectedType, isEdit, expense]);

  const handleCategoryCreated = async (created?: { id: string; type: ExpenseType }) => {
    await loadCategories();
    // The category just created from this form is the one being asked for (2026-12): select it, as the
    // combobox would, when it is of the form's type — a category created under another type is not offered
    // here. The selection follows the reload, so the combobox finds the option it shows.
    if (created && created.type === selectedType) {
      setValue('categoryId', created.id, { shouldValidate: true, shouldDirty: true });
      setValue('subCategoryId', '');
    }
    setCategoryEditTarget(null);
    setSubCategoryInitialName('');
    setCategoryInitialName('');
  };

  const handleCreateCategory = (name: string) => {
    setCategoryEditTarget(null);
    setCategoryInitialName(name);
    setCategoryDialogOpen(true);
  };

  const handleCreateSubCategory = (name: string) => {
    if (!selectedCategory) return;
    setCategoryEditTarget(selectedCategory);
    setCategoryInitialName('');
    setSubCategoryInitialName(name);
    setCategoryDialogOpen(true);
  };

  /**
   * Field labels for the refusal sentence, in the words the form shows; a zod key that has no
   * control of its own (the instalment refine lands on the root) names the block.
   */
  const FIELD_LABELS: Partial<Record<string, string>> = {
    amount: 'Importo',
    date: 'Data',
    categoryId: 'Categoria',
    subCategoryId: 'Sottocategoria',
    notes: 'Note',
    link: 'Link',
    linkedCashAssetId: selectedType === 'transfer' ? 'Origine' : 'Conto',
    transferCashAssetId: 'Destinazione',
    fee: 'Commissione',
    debtAssetId: 'Prestito',
    installmentTotalAmount: 'Importo totale',
    installmentCount: 'Numero di rate',
    installmentStartDate: 'Prima rata',
    installmentAmounts: 'Importi delle rate',
    recurringCount: 'Occorrenze',
    recurringDay: 'Giorno del mese',
    '': 'Rate',
  };

  /**
   * A refused submit is a status of the form, so it lands in the reading line («Mancano 2 campi:
   * Importo e Categoria.», the Status-Is-The-Reading Rule) and the first refused field comes into
   * view — until 2026-09-14 the reading kept its idle sentence, zod said «Invalid input» in
   * English under the amount, and nothing scrolled.
   */
  const onInvalid = (fieldErrors: FieldErrors<ExpenseFormValues>) => {
    const values = getValues();
    const formEl = document.getElementById('expense-form');
    const fieldOf = (key: string) => (key ? formEl?.querySelector<HTMLElement>(`[name="${key}"], #${key}`) ?? null : null);
    // Named in the order the reader meets the fields, not in zod's.
    const keys = Object.keys(fieldErrors).sort((a, b) => {
      const ea = fieldOf(a);
      const eb = fieldOf(b);
      if (!ea || !eb) return ea ? -1 : eb ? 1 : 0;
      return ea.compareDocumentPosition(eb) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1;
    });
    const missing: string[] = [];
    const invalid: string[] = [];
    for (const key of keys) {
      const label = FIELD_LABELS[key] ?? key;
      const value = (values as Record<string, unknown>)[key];
      const isEmpty = value === undefined || value === '' || value === '__none__' || (typeof value === 'number' && Number.isNaN(value));
      (isEmpty ? missing : invalid).push(label);
    }
    setStatus({ phase: 'error', message: describeFormRefusal(missing, invalid) });

    const target = keys.length > 0 ? fieldOf(keys[0]) : null;
    if (target) {
      target.scrollIntoView({ block: 'center', behavior: 'smooth' });
      target.focus({ preventScroll: true });
    }
  };

  const onSubmit = async (data: ExpenseFormValues) => {
    // Every refusal lands on the modal's reading line, where the reader is already looking —
    // a toast in the corner asks them to look away from the form that caused it.
    if (!user || !ownerId) {
      setStatus({ phase: 'error', message: 'La sessione è scaduta: rientra e riprova.' });
      return;
    }

    const category = categories.find((cat) => cat.id === data.categoryId);
    if (!category) {
      setStatus({ phase: 'error', message: 'La categoria scelta non esiste più: scegline un’altra.' });
      return;
    }

    // Saving over a fee that was never read could only guess: a second fee, or an orphan.
    if (savedFee.state !== 'ready') {
      setStatus({ phase: 'error', message: EXPENSE_FEE_UNREAD });
      return;
    }

    // A property never gives more than it is worth (lib/utils/propertyTransfer.ts): a sale above the
    // recorded value is a revaluation first, made in Patrimonio — refused here, under the amount.
    const originProperty = data.type === 'transfer' ? transferEndpoints.properties.find((asset) => asset.id === data.linkedCashAssetId) : undefined;
    if (originProperty) {
      const available = propertyValueAvailable(originProperty, expense ?? null);
      if (exceedsPropertyValue(Math.abs(data.amount ?? 0), available)) {
        const message = describePropertyTransferRefusal(originProperty.name, available);
        form.setError('amount', { type: 'custom', message }, { shouldFocus: true });
        setStatus({ phase: 'error', message });
        return;
      }
    }

    setStatus({ phase: 'submitting' });

    let subCategoryName: string | undefined;
    if (data.subCategoryId) {
      subCategoryName = category.subCategories.find(
        (sub) => sub.id === data.subCategoryId
      )?.name;
    }

    const linkedCashAssetId =
      data.linkedCashAssetId === '__none__' ? undefined : data.linkedCashAssetId;
    const transferCashAssetId =
      data.transferCashAssetId === '__none__' ? undefined : data.transferCashAssetId;
    const resolvedCostCenterId =
      selectedCostCenterId === '__none__' ? undefined : selectedCostCenterId;
    // A transfer names its property as an endpoint: the link is for every other row.
    const resolvedPropertyAssetId = data.type !== 'transfer' && selectedPropertyId !== '__none__' ? selectedPropertyId : undefined;
    // A transfer is net-zero and belongs to no one: it moves money between the household's own
    // accounts, which is exactly what feeding a joint account looks like. Marking it personal
    // would put plumbing into somebody's column.
    const resolvedPersonalMemberId =
      splitEnabled && data.type !== 'transfer' && personalMemberId ? personalMemberId : undefined;
    const resolvedCostCenterName = resolvedCostCenterId
      ? costCenters.find((c) => c.id === resolvedCostCenterId)?.name
      : undefined;
    // The loan only exists on a debt row: re-typed away from one, the link goes, and the payoff flag with it.
    const resolvedDebtAssetId = data.type === 'debt' && data.debtAssetId && data.debtAssetId !== '__none__' ? data.debtAssetId : undefined;
    const resolvedIsDebtPayoff = !!resolvedDebtAssetId && data.isDebtPayoff === true;
    // «Fuori dal budget» is a spending row's flag: re-typed to income or transfer, it goes.
    const resolvedExcludeFromBudget = data.type !== 'income' && data.type !== 'transfer' && data.excludeFromBudget === true;
    // A fee row takes no fee of its own, nor a transfer out of a property (its field is hidden);
    // any other row may carry one (lib/utils/expenseFee.ts).
    const requestedFee = isFeeRowEdit || originProperty ? null : normalizeExpenseFee(data.fee);
    const feeNote = describeExpenseFeeNote({
      type: data.type,
      destinationName: allAssets.find((asset) => asset.id === transferCashAssetId)?.name,
      label: data.notes?.trim() || category.name,
    });
    const newFee: ExpenseFee | undefined = requestedFee !== null && feeCategory ? { amount: requestedFee, category: feeCategory, notes: feeNote } : undefined;

    // The save is a function of its own, awaited in the try below: the React Compiler does not
    // compile conditional or logical expressions written inside a try/catch, and this body is full of them.
    const save = async () => {
      const expenseData: ExpenseFormData = {
        type: data.type,
        categoryId: data.categoryId,
        subCategoryId: data.subCategoryId,
        // An instalment plan overwrites this per row (createInstallmentExpenses), and its
        // own field is hidden — 0 is the honest placeholder, never a saved figure.
        amount: data.amount ?? 0,
        currency: data.currency,
        date: data.date,
        notes: data.notes,
        link: data.link,
        isRecurring: canTypeRecur(data.type) ? data.isRecurring : false,
        recurringFrequency: data.isRecurring
          ? (data.recurringFrequency ?? DEFAULT_RECURRENCE_FREQUENCY)
          : undefined,
        recurringDay: data.isRecurring ? data.recurringDay : undefined,
        recurringCount: data.isRecurring ? data.recurringCount : undefined,
        isInstallment: data.isInstallment,
        installmentMode: data.isInstallment ? data.installmentMode : undefined,
        installmentCount: data.isInstallment ? data.installmentCount : undefined,
        installmentTotalAmount:
          data.isInstallment && data.installmentMode === 'auto'
            ? data.installmentTotalAmount
            : undefined,
        installmentAmounts:
          data.isInstallment && data.installmentMode === 'manual'
            ? data.installmentAmounts
            : undefined,
        installmentStartDate: data.isInstallment ? data.installmentStartDate : undefined,
        linkedCashAssetId,
        transferCashAssetId,
        debtAssetId: resolvedDebtAssetId,
        isDebtPayoff: resolvedIsDebtPayoff || undefined,
        costCenterId: resolvedCostCenterId,
        costCenterName: resolvedCostCenterName,
        personalMemberId: resolvedPersonalMemberId,
        excludeFromBudget: resolvedExcludeFromBudget || undefined,
        propertyAssetId: resolvedPropertyAssetId,
      };

      // One «now» for the whole save: whether a row moves its account today or on its date
      // (lib/utils/cashSettlement.ts) must not change between the write and the balances.
      const now = new Date();
      // A default account deleted since keeps its id in the settings, and the form fills it where nobody can see it
      // (this opening never listed it): a new row leaves it out. One that was listed stays and is refused by the
      // write, at every attempt.
      const isHiddenDefault =
        !expense &&
        data.type !== 'transfer' &&
        !!linkedCashAssetId &&
        (linkedCashAssetId === settings?.defaultDebitCashAssetId || linkedCashAssetId === settings?.defaultCreditCashAssetId) &&
        !listedAccountIds.current.has(linkedCashAssetId);
      if (isHiddenDefault && (await goneAccountIds(ownerId, [linkedCashAssetId])).size > 0) expenseData.linkedCashAssetId = undefined;

      // What the host is handed after the write (`onSuccess`), set by the branch that wrote it.
      let saved: SavedExpense | null = null;

      if (expense) {
        // Editing always has an amount: the instalment toggle is creation-only, so the field is
        // never hidden here. A transfer is stored positive, every other row by the sign of its type.
        const editedAmount = Math.abs(data.amount ?? 0);
        const settlement = editBalanceEffects(
          expense,
          {
            type: data.type,
            amount: data.type === 'income' || data.type === 'transfer' ? editedAmount : -editedAmount,
            date: data.date,
            linkedCashAssetId,
            transferCashAssetId: data.type === 'transfer' ? transferCashAssetId : undefined,
            debtAssetId: resolvedDebtAssetId,
          },
          now,
        );
        // Before anything is written: an account or a loan the row NEWLY names has to exist. A deleted one the row
        // already named keeps its name and moves nothing, or the row could never be corrected (accountPresence.ts).
        const namedNow = [linkedCashAssetId, data.type === 'transfer' ? transferCashAssetId : undefined];
        const gone = await goneAccountIds(ownerId, [
          ...namedNow,
          ...settlement.effects.map((effect) => effect.assetId),
          savedFee.fee?.linkedCashAssetId,
          expense.debtAssetId,
          resolvedDebtAssetId,
        ]);
        const isNewGone = (id: string | undefined, before: Array<string | undefined>) => !!id && gone.has(id) && !before.includes(id);
        if (namedNow.some((id) => isNewGone(id, [expense.linkedCashAssetId, expense.transferCashAssetId]))) throw userFacingError(GONE_ACCOUNT_MESSAGE);
        if (isNewGone(resolvedDebtAssetId, [expense.debtAssetId])) throw userFacingError(GONE_LOAN_MESSAGE);
        // The fee row follows its parent (created, updated or deleted), BEFORE the parent is
        // written: the parent's pointer is the fee's id, or nothing.
        const fee = await saveExpenseFee(
          ownerId,
          { id: expense.id, date: data.date, currency: data.currency, linkedCashAssetId },
          savedFee.fee,
          planExpenseFee(savedFee.fee, requestedFee),
          feeCategory,
          feeNote,
          now,
        );
        const updatesWithLink = {
          ...expenseData,
          linkedCashAssetId: linkedCashAssetId ?? null,
          transferCashAssetId: data.type === 'transfer' ? (transferCashAssetId ?? null) : null,
          costCenterId: resolvedCostCenterId ?? null,
          costCenterName: resolvedCostCenterName ?? null,
          // updateDoc only touches the fields it is handed and removeUndefinedDeep strips
          // undefined, so moving a row back to «in comune» has to be written explicitly.
          personalMemberId: resolvedPersonalMemberId ?? null,
          // `isRecurring: false` above is authoritative, but `recurringDay: undefined` is
          // stripped by removeUndefinedDeep before the write, leaving the old day behind
          // in Firestore. Reachable now that a debt can be turned into a plain expense
          // from this form — see AGENTS.md § Firestore Writes.
          recurringDay: expenseData.isRecurring ? expenseData.recurringDay : deleteField(),
          recurringFrequency: expenseData.isRecurring
            ? expenseData.recurringFrequency
            : deleteField(),
          // Form-only, and `updateExpense` spreads whatever it is handed: the number of
          // occurrences describes a creation, not a row, and must never reach the document.
          recurringCount: undefined,
          // The row's new date decides: still to come → it waits (the server settles it on the
          // day), today or past → it has moved its account(s) with the effects below.
          balancePending: settlement.pending,
          transferFeeExpenseId: fee.feeExpenseId ?? deleteField(),
          debtAssetId: resolvedDebtAssetId ?? deleteField(),
          isDebtPayoff: resolvedIsDebtPayoff ? true : deleteField(),
          // Absent means counted (types/expenses.ts), so unticking has to DELETE the field.
          excludeFromBudget: resolvedExcludeFromBudget ? true : deleteField(),
          propertyAssetId: resolvedPropertyAssetId ?? deleteField(),
        };
        await updateExpense(
          expense.id,
          updatesWithLink as ExpenseFormData,
          category.name,
          subCategoryName
        );

        // Reconcile cash balances BEFORE confirming success — a failed transaction must not show
        // a success toast while balances are left inconsistent. One set of effects covers every
        // edit: the old row's APPLIED effect given back, the new one applied unless it waits for
        // its date — amount, account, type across the transfer boundary and date alike.
        const balancesMoved = await applyBalanceEffects([...settlement.effects, ...fee.effects].filter((effect) => !gone.has(effect.assetId)));
        // The property's debt: what the row had repaid given back, the edited row split again on
        // today's debt if it has happened (lib/utils/mortgageRepayment.ts → planDebtEdit).
        // A deleted loan is left alone: the same one keeps the row's split, another one starts without giving back.
        const keepsGoneLoan = !!resolvedDebtAssetId && gone.has(resolvedDebtAssetId);
        const hadGoneLoan = !!expense.debtAssetId && gone.has(expense.debtAssetId);
        const debtMoved = keepsGoneLoan
          ? false
          : await applyDebtRepaymentEdit(
              expense.id,
              hadGoneLoan ? { ...expense, debtAssetId: undefined } : expense,
              { type: data.type, amount: -editedAmount, debtAssetId: resolvedDebtAssetId, isDebtPayoff: resolvedIsDebtPayoff, date: data.date },
              now,
            );
        const assetUpdated = balancesMoved || debtMoved;

        if (assetUpdated) {
          queryClient.invalidateQueries({ queryKey: queryKeys.assets.all(ownerId) });
          queryClient.invalidateQueries({ queryKey: queryKeys.dashboard.overview(ownerId) });
        }

        // The row as `updateExpense` wrote it: the plain values (never a `deleteField()` sentinel),
        // the amount signed as the service signs it, the names denormalised.
        saved = {
          id: expense.id,
          row: {
            ...expense,
            ...expenseData,
            id: expense.id,
            userId: expense.userId,
            amount: data.type === 'income' || data.type === 'transfer' ? editedAmount : -editedAmount,
            categoryName: category.name,
            subCategoryName,
            linkedCashAssetId,
            transferCashAssetId: data.type === 'transfer' ? transferCashAssetId : undefined,
            costCenterId: resolvedCostCenterId,
            costCenterName: resolvedCostCenterName,
            personalMemberId: resolvedPersonalMemberId,
            balancePending: settlement.pending ? true : undefined,
            transferFeeExpenseId: fee.feeExpenseId ?? undefined,
            debtAssetId: resolvedDebtAssetId,
            isDebtPayoff: resolvedIsDebtPayoff ? true : undefined,
            excludeFromBudget: resolvedExcludeFromBudget ? true : undefined,
            propertyAssetId: resolvedPropertyAssetId,
            updatedAt: now,
          },
        };

        toast.success(data.type === 'transfer' ? 'Trasferimento aggiornato con successo' : 'Spesa aggiornata con successo');
      } else {
        // Every row of the shape carries its account; the rows already happened move it now
        // (in one transaction, BEFORE the success toast), the ones to come on their own date.
        // A row with a fee writes the pair in one batch, a series one pair per occurrence
        // (lib/utils/expenseFee.ts).
        const { ids: result, parents, appliedEffects, appliedDebtRows } = await createExpenseSettledOnDate(
          ownerId,
          expenseData,
          category.name,
          subCategoryName,
          now,
          newFee
        );
        // The first parent written — a series hands its first occurrence, the fees are not parents.
        saved = parents.length > 0 ? { id: result[0], row: parents[0] } : null;
        // The instalments already happened repay their loan now, in date order.
        const debtMoved = await applyDebtRepayments(appliedDebtRows);
        if ((await applyBalanceEffects(appliedEffects)) || debtMoved) {
          queryClient.invalidateQueries({ queryKey: queryKeys.assets.all(ownerId) });
          queryClient.invalidateQueries({ queryKey: queryKeys.dashboard.overview(ownerId) });
        }

        // The ids list the parents first, then the fees: the counts name the parents.
        const parentCount = newFee ? result.length / 2 : result.length;
        const withFee = newFee ? ' con commissione' : '';
        if (data.type === 'transfer') {
          toast.success(newFee ? 'Trasferimento e commissione creati con successo' : 'Trasferimento creato con successo');
        } else {
          if (expenseData.isInstallment || expenseData.isRecurring) {
            if (expenseData.isInstallment) {
              const total =
                expenseData.installmentMode === 'auto'
                  ? expenseData.installmentTotalAmount
                  : expenseData.installmentAmounts?.reduce((sum, amt) => sum + amt, 0);
              toast.success(
                `${parentCount} rate${withFee} create con successo (Totale: ${formatCurrency(total || 0)})`
              );
            } else {
              toast.success(`${parentCount} voci ricorrenti${withFee} create con successo`);
            }
          } else {
            toast.success(newFee ? 'Spesa e commissione create con successo' : 'Spesa creata con successo');
          }
        }
      }

      // Refresh the Cost Centers tab: its spend stats are derived from expenses,
      // so any create/edit (including adding, changing, or clearing a cost center)
      // must invalidate the shared ['cost-centers', userId] cache. Always fired —
      // an edit may move a transaction out of a center just as easily as into one.
      queryClient.invalidateQueries({ queryKey: queryKeys.costCenters.all(ownerId) });

      onSuccess?.(saved);
      onClose();
    };

    try {
      await save();
    } catch (error) {
      console.error('Error saving expense:', error);
      // A refusal for a deleted account leaves it in the list otherwise: read the accounts again.
      queryClient.invalidateQueries({ queryKey: queryKeys.assets.all(ownerId) });
      setStatus({ phase: 'error', message: describeWriteError(error) });
    }
  };

  const isTypePicker = !isEdit && step === 1;

  // Both titles follow the SELECTED type, not the stored one: in edit mode the type is
  // now changeable, and a header still saying "Modifica entrata" while the form has
  // been switched to a spesa would contradict the control right below it. On step 1 no
  // type has been chosen yet, so the header names the flow instead.
  const dialogTitle = isTypePicker
    ? 'Che cosa vuoi registrare?'
    : isEdit
      ? EDIT_TITLES[selectedType]
      : CREATE_TITLES[selectedType];

  // The eyebrow carries the context and, after a centred dot, the scope — which is where the
  // type badge went: a Badge beside the title was a second label register for the same fact.
  // The scope names ONE row's type, so it takes the picker's singular label («Spesa non necessaria»)
  // and not `EXPENSE_TYPE_LABELS`, which is the plural of a category group («Spese Non Necessarie»).
  const dialogEyebrow = isTypePicker
    ? 'Nuova voce · Passo 1 di 2'
    // Step 2 keeps the counter: the eyebrow used to drop from «Passo 1 di 2» to the type alone.
    : `${isEdit ? 'Modifica voce' : 'Nuova voce · Passo 2 di 2'} · ${TYPE_OPTIONS.find((o) => o.value === selectedType)?.label ?? ''}`;

  const reading = describeModalStatus(isSubmitting ? { phase: 'submitting' } : status, {
    idle: isTypePicker ? EXPENSE_TYPE_PICKER_READING : describeExpenseIntent(selectedType),
    submitting: isEdit ? 'Sto salvando le modifiche.' : 'Sto registrando la voce.',
  });

  const submitLabel = isSubmitting ? 'Salvataggio...' : isEdit ? 'Salva modifiche' : 'Crea voce';

  /**
   * Re-point the category when the type changes.
   *
   * Categories belong to exactly one type, so the current selection is always invalid
   * afterwards. Rather than clearing it outright, look for the same-named category under
   * the new type — the common reason to change the type at all is that the row was filed
   * under the wrong one of two same-named categories.
   */
  const handleTypeChange = useCallback(
    (nextType: ExpenseType) => {
      const match = resolveEquivalentCategory(
        categories,
        getValues('categoryId'),
        getValues('subCategoryId'),
        nextType
      );
      setValue('categoryId', match?.categoryId ?? '');
      setValue('subCategoryId', match?.subCategoryId ?? '');
      // Only a transfer starts from a property: leaving the type, the house is no row's account.
      if (nextType !== 'transfer' && transferEndpoints.properties.some((asset) => asset.id === getValues('linkedCashAssetId'))) {
        setValue('linkedCashAssetId', '__none__');
      }
    },
    [categories, getValues, setValue, transferEndpoints]
  );

  /**
   * Picks the type in step 1 and advances to the form.
   *
   * Goes through `handleTypeChange` rather than setting the type alone: the picker can be
   * re-opened from "Cambia tipo" with a category already selected, and that category belongs to
   * the type the user is leaving. The `isRecurring` reset mirrors the edit-mode Select —
   * recurrence exists only for the spending types (`canTypeRecur`).
   */
  const handleTypeSelect = useCallback(
    (nextType: ExpenseType) => {
      handleTypeChange(nextType);
      setValue('type', nextType);
      if (!canTypeRecur(nextType)) {
        setValue('isRecurring', false);
      }
      setStep(2);
    },
    [handleTypeChange, setValue]
  );

  /**
   * What the reader needs to know before saving a type change, and nothing more.
   *
   * Crossing a balance boundary is the loud part: leaving or entering the transfer
   * type re-shapes which accounts move, while crossing the income line flips the
   * sign and corrects the linked account by twice the figure. The budget note tells
   * the user which totals silently gain or lose this row. The series note only
   * appears when the row actually belongs to one.
   */
  const typeChangeNotice = useMemo(() => {
    if (!expense || selectedType === expense.type) return null;

    const wasTransfer = expense.type === 'transfer';
    const isTransfer = selectedType === 'transfer';

    const notices: string[] = [];
    if (wasTransfer && !isTransfer) {
      notices.push(
        'Era un trasferimento: il movimento verrà stornato da entrambi i conti e il nuovo importo applicato al conto selezionato.'
      );
      notices.push('La voce entrerà nei totali di spesa/entrata e nei budget per tipo, se configurati.');
      if (savedFee.fee) {
        notices.push('La sua commissione verrà eliminata e il conto di origine riaccreditato di quanto aveva pagato.');
      }
    } else if (!wasTransfer && isTransfer) {
      notices.push(
        "Diventerà un trasferimento: l'effetto sul conto attuale verrà stornato e verranno aggiornati i saldi di origine e destinazione."
      );
      notices.push('I trasferimenti non rientrano nei totali di spesa/entrata né nei budget.');
    } else {
      if ((expense.type === 'income') !== (selectedType === 'income')) {
        notices.push(
          `L'importo cambierà segno (da ${EXPENSE_TYPE_LABELS[expense.type]} a ${EXPENSE_TYPE_LABELS[selectedType]}) e il saldo del conto collegato verrà corretto.`
        );
      }
      notices.push('La voce passerà sotto un altro budget per tipo, se ne hai configurati.');
    }
    if (expense.type === 'debt' && expense.debtAssetId) {
      notices.push('Non sarà più una rata del mutuo: la quota capitale che aveva ridotto il debito dell’immobile torna sul debito.');
    }
    if (expense.recurringParentId || expense.installmentParentId) {
      notices.push('Fa parte di una serie: il cambio riguarda solo questa voce.');
    }
    return notices.join(' ');
  }, [expense, selectedType, savedFee.fee]);

  const formBodyProps: FormBodyProps = {
    form,
    onSubmit,
    onInvalid,
    selectedType,
    selectedCategoryId,
    watchedSubCategoryId,
    watchedLinkedCashAssetId,
    watchedTransferCashAssetId,
    watchedIsInstallment,
    watchedInstallmentCount,
    watchedInstallmentTotalAmount,
    watchedInstallmentStartDate,
    watchedInstallmentAmounts,
    selectedIsRecurring,
    selectedRecurringFrequency,
    recurrencePreview,
    expense,
    loadingCategories,
    cashAssets,
    costCenters,
    costCentersEnabled,
    selectedCostCenterId,
    setSelectedCostCenterId,
    selectedPropertyId,
    setSelectedPropertyId,
    splitEnabled,
    familyMembers,
    personalMemberId,
    setPersonalMemberId,
    availableCategories,
    availableSubCategories,
    onCreateCategory: handleCreateCategory,
    onCreateSubCategory: handleCreateSubCategory,
    onTypeChange: handleTypeChange,
    onBackToTypePicker: isEdit ? undefined : () => setStep(1),
    typeChangeNotice,
    feeEnabled,
    feeHint,
    isFeeRowEdit,
    isTradeFeeRowEdit,
    transferEndpoints,
    originIsProperty: selectedType === 'transfer' && transferEndpoints.properties.some((asset) => asset.id === watchedLinkedCashAssetId),
    loans,
    watchedIsDebtPayoff,
    watchedDebtAssetId,
    watchedExcludeFromBudget,
    debtRepaymentHint,
    advancedOpen,
    setAdvancedOpen,
  };

  return (
    <>
      <ResponsiveModal
        open={open}
        onClose={onClose}
        eyebrow={dialogEyebrow}
        title={dialogTitle}
        reading={reading}
        width="lg"
        returnFocusTo={returnFocusTo}
        footer={
          /* Step 1 has nothing to submit: picking a card IS the action, so the only footer
             control is the way out. The modal lays the buttons out — «Annulla» then the
             primary in DOM order — so no caller branches on the viewport any more. */
          isTypePicker ? (
            <Button type="button" variant="outline" onClick={onClose}>
              Annulla
            </Button>
          ) : (
            <>
              <Button type="button" variant="outline" onClick={onClose} disabled={isSubmitting}>
                Annulla
              </Button>
              <Button type="submit" form="expense-form" disabled={isSubmitting}>
                {submitLabel}
              </Button>
            </>
          )
        }
      >
        {isTypePicker ? (
          <ExpenseTypePicker selectedType={selectedType} onSelect={handleTypeSelect} />
        ) : (
          <ExpenseFormBody {...formBodyProps} />
        )}
      </ResponsiveModal>

      <CategoryManagementDialog
        open={categoryDialogOpen}
        onClose={() => { setCategoryDialogOpen(false); setCategoryInitialName(''); setCategoryEditTarget(null); setSubCategoryInitialName(''); }}
        onSuccess={handleCategoryCreated}
        category={categoryEditTarget ?? undefined}
        initialType={selectedType}
        initialName={categoryInitialName}
        initialSubCategoryName={subCategoryInitialName}
        spendingRolesEnabled={spendingRolesEnabled}
      />
    </>
  );
}
