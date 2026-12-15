'use client';

import { useEffect, useRef, useState } from 'react';
import { useQueryClient, type QueryClient } from '@tanstack/react-query';
import { useForm, useFormState, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import { useAuth } from '@/contexts/AuthContext';
import { useActiveAccount } from '@/contexts/ActiveAccountContext';
import {
  ExpenseCategory,
  ExpenseCategoryFormData,
  ExpenseType,
  EXPENSE_TYPE_LABELS,
  ExpenseSubCategory,
  SpendingRole,
  SPENDING_ROLES,
  SPENDING_ROLE_LABELS,
  UNCLASSIFIED_SPENDING_LABEL,
} from '@/types/expenses';
import { isSpendingType } from '@/lib/utils/spendingRoles';
import {
  createCategory,
  newSubCategoryId,
  updateCategory,
} from '@/lib/services/expenseCategoryService';
import { categoriesQueryOptions } from '@/lib/hooks/useExpenses';
import {
  getExpenseCountByCategoryId,
  getExpenseCountBySubCategoryId,
  reassignExpensesSubCategory,
  TransferBoundaryError,
} from '@/lib/services/expenseService';
import { ExpensesRetypeNotice, loadExpensesRetype, useExpensesRetypeNotice, type RetypeNoticeState } from './ExpensesRetypeNotice';
import { crossesTransferBoundary } from '@/lib/utils/expenseTypeTransition';
import { queryKeys } from '@/lib/query/queryKeys';
import { CategoryDeleteConfirmDialog } from './CategoryDeleteConfirmDialog';
import { ResponsiveModal } from '@/components/ui/responsive-modal';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
} from '@/components/ui/select';
import { toast } from 'sonner';
import { Plus, X, ArrowRightLeft, Check, Tag } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { CategoryMoveDialog } from './CategoryMoveDialog';
import { IconPickerPopover, CategoryIcon } from './IconPickerPopover';
import { CATEGORY_ICONS } from '@/lib/constants/categoryIcons';
import { cn } from '@/lib/utils';
import { COSTUME_FRAME_RADIUS_CLASS } from '@/lib/constants/themeCostume';


// ---------------------------------------------------------------------------
// Schema
// ---------------------------------------------------------------------------
const categorySchema = z.object({
  name: z.string().min(1, 'Il nome è obbligatorio'),
  type: z.enum(['fixed', 'variable', 'debt', 'income', 'transfer']),
  color: z.string().optional(),
  icon: z.string().optional(),
  spendingRole: z.enum(['need', 'want', 'saving']).optional(),
});

type CategoryFormValues = z.infer<typeof categorySchema>;

// ---------------------------------------------------------------------------
// Static data
// ---------------------------------------------------------------------------
const CATEGORY_COLORS: { value: string; label: string }[] = [
  { value: '#ef4444', label: 'Rosso' },
  { value: '#f97316', label: 'Arancione' },
  { value: '#f59e0b', label: 'Giallo' },
  { value: '#10b981', label: 'Verde' },
  { value: '#3b82f6', label: 'Blu' },
  { value: '#6366f1', label: 'Indaco' },
  { value: '#8b5cf6', label: 'Viola' },
  { value: '#ec4899', label: 'Rosa' },
  { value: '#64748b', label: 'Grigio' },
];

// For screen-reader labels (doc/guide/accessibilita.md § Accessibility — colour-swatch buttons)
const COLOR_LABELS: Record<string, string> = Object.fromEntries(
  CATEGORY_COLORS.map((c) => [c.value, c.label])
);

const TYPE_OPTIONS: { value: ExpenseType; label: string; description: string }[] = [
  { value: 'variable', label: EXPENSE_TYPE_LABELS.variable, description: 'Ristorante, shopping, svago, imprevisti' },
  { value: 'fixed',    label: EXPENSE_TYPE_LABELS.fixed,    description: 'Affitto, abbonamenti, bollette, utenze' },
  { value: 'debt',     label: EXPENSE_TYPE_LABELS.debt,     description: 'Mutuo, prestito, finanziamento ricorrente' },
  { value: 'income',   label: EXPENSE_TYPE_LABELS.income,   description: 'Stipendio, bonus, dividendi, rimborsi' },
  { value: 'transfer', label: EXPENSE_TYPE_LABELS.transfer, description: 'Spostamenti tra conti, investimenti' },
];

// Select values cannot be empty strings: the absence of a role travels as a sentinel.
const NO_ROLE = '__none__';
const INHERIT_ROLE = '__inherit__';

const SPENDING_ROLE_DESCRIPTIONS: Record<SpendingRole, string> = {
  need: 'Casa, spesa, salute, trasporti: ciò che non si può tagliare',
  want: 'Uscite, svago, viaggi, shopping: ciò che si sceglie',
  saving: 'Uscite che restano patrimonio, oltre a quanto avanza nel periodo',
};

/**
 * What a category write leaves stale in React Query. The taxonomy (and the 50/30/20 roles on it)
 * is read by Analisi from `expenses.categories` under the global 5-minute staleTime: without this,
 * a role set in Impostazioni reached the Flusso only minutes later (review of PR #400, F4). When the
 * write also rewrote the ROWS — a rename or a type change cascades into them
 * (`updateExpensesCategoryName` / `retypeExpenses`), a move or a reassignment re-points them —
 * every expense list goes too (`expenses.all` is the prefix of the per-month keys), and
 * the assets and the Panoramica with it: a change of type moves the accounts and the loans too (2026-12-04).
 *
 * Called where the writes happen: this dialog (create, update, a subcategory's move or
 * reassignment — it is mounted by Impostazioni, ExpenseDialog, CategoryMoveDialog and
 * CategoryDeleteConfirmDialog alike) and the Impostazioni handlers that move or delete a category.
 */
export function invalidateCategoryCaches(queryClient: QueryClient, ownerId: string, { rowsChanged }: { rowsChanged: boolean }): void {
  queryClient.invalidateQueries({ queryKey: queryKeys.expenses.categories(ownerId) });
  if (!rowsChanged) return;
  queryClient.invalidateQueries({ queryKey: queryKeys.expenses.all(ownerId) });
  queryClient.invalidateQueries({ queryKey: queryKeys.assets.all(ownerId) });
  queryClient.invalidateQueries({ queryKey: queryKeys.dashboard.overview(ownerId) });
}

// ---------------------------------------------------------------------------
// Props
// ---------------------------------------------------------------------------
export interface CategoryManagementDialogProps {
  open: boolean;
  onClose: () => void;
  category?: ExpenseCategory | null;
  /** `created` only when the dialog CREATED a category; an edit calls it with nothing. */
  onSuccess?: (created?: { id: string; type: ExpenseType }) => void;
  initialType?: ExpenseType;
  initialName?: string;
  /** Pre-fill the new-subcategory input when opening in edit mode */
  initialSubCategoryName?: string;
  /**
   * settings.spendingRolesEnabled — shows the 50/30/20 role and the per-subcategory override.
   * Off (the default), the dialog neither shows nor writes the role, so a stored one survives.
   */
  spendingRolesEnabled?: boolean;
}

// ---------------------------------------------------------------------------
// Form body — shared between Dialog and Drawer shells
// ---------------------------------------------------------------------------
interface FormBodyProps {
  category?: ExpenseCategory | null;
  /** Expenses linked to the category being edited; null = unknown (still loading). */
  linkedExpenseCount: number | null;
  /** What the change of type moves, read before the save. */
  retypeNotice: RetypeNoticeState;
  subCategories: ExpenseSubCategory[];
  newSubCategoryName: string;
  setNewSubCategoryName: (v: string) => void;
  newSubCategoryIcon?: string;
  setNewSubCategoryIcon: (icon: string | undefined) => void;
  handleAddSubCategory: () => void;
  handleRemoveSubCategory: (id: string) => void;
  handleUpdateSubCategoryName: (id: string, name: string) => void;
  handleUpdateSubCategoryIcon: (id: string, icon: string | undefined) => void;
  handleUpdateSubCategoryRole: (id: string, role: SpendingRole | undefined) => void;
  handleMoveSubCategory: ((id: string) => void) | null;
  spendingRolesEnabled: boolean;
  form: ReturnType<typeof useForm<CategoryFormValues>>;
}

function CategoryFormBody({
  category,
  linkedExpenseCount,
  retypeNotice,
  subCategories,
  newSubCategoryName,
  setNewSubCategoryName,
  newSubCategoryIcon,
  setNewSubCategoryIcon,
  handleAddSubCategory,
  handleRemoveSubCategory,
  handleUpdateSubCategoryName,
  handleUpdateSubCategoryIcon,
  handleUpdateSubCategoryRole,
  handleMoveSubCategory,
  spendingRolesEnabled,
  form,
}: Readonly<FormBodyProps>) {
  const { register, setValue, control } = form;
  // Subscribed here, not read off `form.formState`: `form` never changes identity, so under the
  // React Compiler the parent's unchanged props would never re-render this body to show an error.
  const { errors } = useFormState({ control });
  const selectedColor = useWatch({ control, name: 'color' });
  const selectedType  = useWatch({ control, name: 'type' });
  const selectedIcon  = useWatch({ control, name: 'icon' });
  const selectedName  = useWatch({ control, name: 'name' });
  const selectedRole  = useWatch({ control, name: 'spendingRole' });
  const subInputRef   = useRef<HTMLInputElement>(null);
  // A role means something only for spending: income and transfers never reach Necessità/Desideri.
  const showRoles = spendingRolesEnabled && !!selectedType && isSpendingType(selectedType);

  // The live preview shows the icon only for a name in the curated set (an unknown name keeps
  // the coloured tag); the component itself is read from the module-level map by `CategoryIcon`.
  const hasPreviewIcon = !!selectedIcon && !!CATEGORY_ICONS[selectedIcon];

  return (
    <div className="space-y-6">
      {/* ---- Live Preview ---- */}
      <div className="flex flex-col items-center gap-1.5 py-2">
        <div
          className="flex h-14 w-14 items-center justify-center rounded-2xl transition-colors duration-200"
          style={{ backgroundColor: selectedColor ? `${selectedColor}20` : 'var(--muted)' }}
          aria-label="Anteprima categoria"
        >
          {hasPreviewIcon ? (
            <CategoryIcon
              name={selectedIcon}
              fallback={<Tag className="h-6 w-6 text-muted-foreground" aria-hidden="true" />}
              className="h-6 w-6"
              style={{ color: selectedColor ?? 'var(--muted-foreground)' }}
              aria-hidden="true"
            />
          ) : (
            <Tag className="h-6 w-6" style={{ color: selectedColor ?? 'var(--muted-foreground)' }} aria-hidden="true" />
          )}
        </div>
        <span className="text-sm font-medium text-foreground">
          {selectedName?.trim() || 'Nuova Categoria'}
        </span>
        {selectedType && (
          <Badge variant="secondary" className="text-[10px] font-normal px-2 py-0 h-5">
            {EXPENSE_TYPE_LABELS[selectedType]}
          </Badge>
        )}
      </div>

      {/* ---- Nome ---- */}
      <div className="space-y-2">
        <Label htmlFor="cat-name">Nome categoria *</Label>
        <Input
          id="cat-name"
          {...register('name')}
          placeholder="es. Alimentari, Trasporti, Stipendio"
          className={errors.name ? 'border-destructive' : ''}
          autoFocus
        />
        {errors.name && (
          <p className="text-xs text-destructive">{errors.name.message}</p>
        )}
      </div>

      {/* ---- Tipo ---- */}
      <div className="space-y-2">
        <Label htmlFor="cat-type">Tipo di voce *</Label>
        <Select
          value={selectedType}
          onValueChange={(v) => setValue('type', v as ExpenseType)}
        >
          <SelectTrigger id="cat-type" aria-label="Tipo di voce">
            <span className={cn(!selectedType && 'text-muted-foreground')}>
              {selectedType ? EXPENSE_TYPE_LABELS[selectedType] : 'Seleziona tipo'}
            </span>
          </SelectTrigger>
          <SelectContent>
            {TYPE_OPTIONS.map((opt) => {
              // Crossing the transfer boundary is blocked while expenses are linked
              // (or their count is still unknown): those rows touch two cash accounts
              // and cannot be re-typed in batch — see crossesTransferBoundary.
              const blocked =
                !!category &&
                crossesTransferBoundary(category.type, opt.value) &&
                (linkedExpenseCount === null || linkedExpenseCount > 0);
              return (
                <SelectItem key={opt.value} value={opt.value} disabled={blocked}>
                  <div className="flex flex-col gap-0.5 py-0.5">
                    <span className="font-medium">{opt.label}</span>
                    <span className="text-xs text-muted-foreground font-normal">
                      {blocked
                        ? 'Non disponibile: le voci collegate toccano due conti e non sono convertibili in blocco'
                        : opt.description}
                    </span>
                  </div>
                </SelectItem>
              );
            })}
          </SelectContent>
        </Select>
        {errors.type && (
          <p className="text-xs text-destructive">{errors.type.message}</p>
        )}
        {category && selectedType !== category.type && <ExpensesRetypeNotice notice={retypeNotice} />}
      </div>

      {/* ---- Ruolo 50/30/20 (opt-in) ---- */}
      {showRoles && (
        <div className="space-y-2">
          <Label htmlFor="cat-spending-role">Ruolo 50/30/20</Label>
          <Select
            value={selectedRole ?? NO_ROLE}
            onValueChange={(v) =>
              setValue('spendingRole', v === NO_ROLE ? undefined : (v as SpendingRole), { shouldDirty: true })
            }
          >
            <SelectTrigger id="cat-spending-role" aria-label="Ruolo 50/30/20">
              <span className={cn(!selectedRole && 'text-muted-foreground')}>
                {selectedRole ? SPENDING_ROLE_LABELS[selectedRole] : UNCLASSIFIED_SPENDING_LABEL}
              </span>
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={NO_ROLE}>
                <div className="flex flex-col gap-0.5 py-0.5">
                  <span className="font-medium">{UNCLASSIFIED_SPENDING_LABEL}</span>
                  <span className="text-xs text-muted-foreground font-normal">
                    Nel flusso di Analisi resta a parte, fuori dai tre ruoli
                  </span>
                </div>
              </SelectItem>
              {SPENDING_ROLES.map((role) => (
                <SelectItem key={role} value={role}>
                  <div className="flex flex-col gap-0.5 py-0.5">
                    <span className="font-medium">{SPENDING_ROLE_LABELS[role]}</span>
                    <span className="text-xs text-muted-foreground font-normal">{SPENDING_ROLE_DESCRIPTIONS[role]}</span>
                  </div>
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <p className="text-xs text-muted-foreground">
            Vale per tutte le voci della categoria, anche passate; una sottocategoria può averne uno suo.
          </p>
        </div>
      )}

      {/* ---- Aspetto: Icona + Colore ---- */}
      <div className={cn('space-y-4 border border-border/60 bg-muted/30 p-4', COSTUME_FRAME_RADIUS_CLASS)}>
        <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground/70">Aspetto</p>

        {/* Icona */}
        <div className="flex items-center justify-between">
          <Label>Icona</Label>
          <IconPickerPopover
            value={selectedIcon}
            onChange={(icon) => setValue('icon', icon)}
            triggerAriaLabel="Scegli icona categoria"
            expenseType={selectedType}
          />
        </div>

        {/* Colore */}
        <div className="space-y-2.5">
          <div className="flex items-center justify-between">
            <Label>Colore</Label>
            {selectedColor && (
              <span className="text-xs text-muted-foreground">{COLOR_LABELS[selectedColor] ?? selectedColor}</span>
            )}
          </div>
          <div
            className="flex flex-wrap gap-2.5"
            role="radiogroup"
            aria-label="Colore categoria"
          >
            {CATEGORY_COLORS.map((c) => {
              const isSelected = selectedColor === c.value;
              return (
                <button
                  key={c.value}
                  type="button"
                  role="radio"
                  aria-checked={isSelected}
                  aria-label={`${c.label}${isSelected ? ' (selezionato)' : ''}`}
                  onClick={() => setValue('color', c.value)}
                  className={cn(
                    'w-8 h-8 rounded-full border-2 transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2',
                    isSelected
                      ? 'border-foreground scale-110 shadow-md'
                      : 'border-transparent hover:scale-105'
                  )}
                  style={{ backgroundColor: c.value }}
                >
                  {isSelected && (
                    <Check className="w-3.5 h-3.5 text-white mx-auto drop-shadow" aria-hidden="true" />
                  )}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* ---- Sottocategorie ---- */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <Label>Sottocategorie</Label>
          {subCategories.length > 0 && (
            <Badge variant="outline" className="text-[10px] font-normal px-1.5 h-5 text-muted-foreground">
              {subCategories.length}
            </Badge>
          )}
        </div>

        {/* Existing subcategories — inline editable list */}
        {subCategories.length > 0 && (
          <div className={cn('divide-y divide-border/50 border border-border/60 overflow-hidden', COSTUME_FRAME_RADIUS_CLASS)}>
            {subCategories.map((sub) => (
              <div key={sub.id} className="group flex items-center gap-2 px-3 py-1.5 hover:bg-muted/30 transition-colors">
                <IconPickerPopover
                  value={sub.icon}
                  onChange={(icon) => handleUpdateSubCategoryIcon(sub.id, icon)}
                  triggerClassName="h-8 w-8 rounded-lg"
                  triggerAriaLabel={`Icona per ${sub.name}`}
                />
                <Input
                  value={sub.name}
                  onChange={(e) => handleUpdateSubCategoryName(sub.id, e.target.value)}
                  className="h-8 flex-1 border-transparent bg-transparent shadow-none hover:bg-muted/50 focus-visible:bg-background focus-visible:border-input text-sm px-2"
                  aria-label="Nome sottocategoria"
                />
                {showRoles && (
                  <Select
                    value={sub.spendingRole ?? INHERIT_ROLE}
                    onValueChange={(v) =>
                      handleUpdateSubCategoryRole(sub.id, v === INHERIT_ROLE ? undefined : (v as SpendingRole))
                    }
                  >
                    <SelectTrigger
                      className="h-8 w-[6.5rem] shrink-0 px-2 text-xs"
                      aria-label={`Ruolo 50/30/20 di ${sub.name}`}
                    >
                      <span className={cn('truncate', !sub.spendingRole && 'text-muted-foreground')}>
                        {sub.spendingRole ? SPENDING_ROLE_LABELS[sub.spendingRole] : 'Eredita'}
                      </span>
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value={INHERIT_ROLE}>
                        Come la categoria
                        {selectedRole ? ` (${SPENDING_ROLE_LABELS[selectedRole]})` : ` (${UNCLASSIFIED_SPENDING_LABEL.toLowerCase()})`}
                      </SelectItem>
                      {SPENDING_ROLES.map((role) => (
                        <SelectItem key={role} value={role}>{SPENDING_ROLE_LABELS[role]}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
                <div className="flex items-center shrink-0">
                  {handleMoveSubCategory && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8 [@media(pointer:fine)]:opacity-0 [@media(pointer:fine)]:group-hover:opacity-100 [@media(pointer:fine)]:group-focus-within:opacity-100 transition-opacity"
                      onClick={() => handleMoveSubCategory(sub.id)}
                      aria-label={`Sposta transazioni di ${sub.name}`}
                    >
                      <ArrowRightLeft className="h-3.5 w-3.5 text-muted-foreground" />
                    </Button>
                  )}
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="h-8 w-8 text-muted-foreground hover:text-destructive hover:bg-destructive/10"
                    onClick={() => handleRemoveSubCategory(sub.id)}
                    aria-label={`Rimuovi ${sub.name}`}
                  >
                    <X className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Add new subcategory */}
        <div className="flex items-center gap-2">
          <IconPickerPopover
            value={newSubCategoryIcon}
            onChange={setNewSubCategoryIcon}
            triggerClassName="h-8 w-8 rounded-lg"
            triggerAriaLabel="Icona nuova sottocategoria"
          />
          <Input
            ref={subInputRef}
            placeholder="Nuova sottocategoria…"
            value={newSubCategoryName}
            onChange={(e) => setNewSubCategoryName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                handleAddSubCategory();
              }
            }}
            className="flex-1 text-sm h-8"
          />
          <Button
            type="button"
            variant="outline"
            size="icon"
            className="h-8 w-8 shrink-0"
            onClick={() => {
              handleAddSubCategory();
              subInputRef.current?.focus();
            }}
            aria-label="Aggiungi sottocategoria"
          >
            <Plus className="h-4 w-4" />
          </Button>
        </div>

        <p className="text-xs text-muted-foreground">
          Premi Invio o + per aggiungere. Modifica nome e icona direttamente nella lista.
        </p>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Main component
// ---------------------------------------------------------------------------
export function CategoryManagementDialog({
  open,
  onClose,
  category,
  onSuccess,
  initialType,
  initialName,
  initialSubCategoryName,
  spendingRolesEnabled = false,
}: Readonly<CategoryManagementDialogProps>) {
  const { user } = useAuth();
  const { ownerId } = useActiveAccount();
  const queryClient = useQueryClient();

  const [subCategories, setSubCategories] = useState<ExpenseSubCategory[]>([]);
  const [newSubCategoryName, setNewSubCategoryName] = useState('');
  const [newSubCategoryIcon, setNewSubCategoryIcon] = useState<string | undefined>(undefined);

  // Subcategory deletion state
  const [deleteSubCategoryDialogOpen, setDeleteSubCategoryDialogOpen] = useState(false);
  const [subCategoryToDelete, setSubCategoryToDelete] = useState<ExpenseSubCategory | null>(null);
  const [subCategoryExpenseCount, setSubCategoryExpenseCount] = useState(0);

  // Subcategory move state
  const [moveSubCategoryDialogOpen, setMoveSubCategoryDialogOpen] = useState(false);
  const [subCategoryToMove, setSubCategoryToMove] = useState<ExpenseSubCategory | null>(null);
  const [subCategoryMoveExpenseCount, setSubCategoryMoveExpenseCount] = useState(0);
  const [allCategoriesForMove, setAllCategoriesForMove] = useState<ExpenseCategory[]>([]);

  // A category with linked expenses must not cross the transfer boundary (each such
  // row touches two cash accounts — see crossesTransferBoundary). null = count not
  // known yet: the boundary options stay disabled until the fetch resolves, so a
  // slow or failed count can never let a corrupting conversion through.
  const [linkedExpenseCount, setLinkedExpenseCount] = useState<number | null>(null);
  // The count belongs to ONE (open, category, owner) triple: it goes back to "not known" the
  // moment any of them changes, during render (React's "adjusting state when a prop changes")
  // rather than in the effect, which only issues the fetch — a setter called synchronously in
  // an effect body is banned by `react-hooks/set-state-in-effect`.
  const [countSubject, setCountSubject] = useState<{
    open: boolean;
    category: ExpenseCategory | null | undefined;
    ownerId: string | null | undefined;
  } | null>(null);
  if (!countSubject || countSubject.open !== open || countSubject.category !== category || countSubject.ownerId !== ownerId) {
    setCountSubject({ open, category, ownerId });
    setLinkedExpenseCount(null);
  }
  useEffect(() => {
    if (!open || !category || !ownerId) return;
    getExpenseCountByCategoryId(category.id, ownerId)
      .then(setLinkedExpenseCount)
      .catch((error) => console.error('Error counting category expenses:', error));
  }, [open, category, ownerId]);

  const form = useForm<CategoryFormValues>({
    resolver: zodResolver(categorySchema),
    defaultValues: { type: 'variable', color: '#3b82f6' },
  });
  const { handleSubmit, reset, formState: { isSubmitting } } = form;
  const typeOnForm = useWatch({ control: form.control, name: 'type' });
  const retypeNotice = useExpensesRetypeNotice(
    open && category && ownerId && typeOnForm !== category.type ? { userId: ownerId, categoryId: category.id } : null,
    typeOnForm,
  );

  // The subcategory list and the new-subcategory draft follow the opened record: they are
  // adjusted during render when the record (or one of the initial values) changes, and the
  // form itself is reset in the effect below — `reset` is not a state setter.
  const [resetSubject, setResetSubject] = useState<{
    open: boolean;
    category: ExpenseCategory | null | undefined;
    initialType: ExpenseType | undefined;
    initialName: string | undefined;
    initialSubCategoryName: string | undefined;
  } | null>(null);
  if (
    !resetSubject ||
    resetSubject.open !== open ||
    resetSubject.category !== category ||
    resetSubject.initialType !== initialType ||
    resetSubject.initialName !== initialName ||
    resetSubject.initialSubCategoryName !== initialSubCategoryName
  ) {
    setResetSubject({ open, category, initialType, initialName, initialSubCategoryName });
    if (open) {
      setSubCategories(category ? category.subCategories || [] : []);
      setNewSubCategoryName(initialSubCategoryName || '');
      setNewSubCategoryIcon(undefined);
    }
  }

  // Reset form whenever open/category changes
  useEffect(() => {
    if (!open) return;
    if (category) {
      reset({
        name: category.name,
        type: category.type,
        color: category.color || '#3b82f6',
        icon: category.icon,
        spendingRole: category.spendingRole,
      });
    } else {
      reset({ name: initialName || '', type: initialType || 'variable', color: '#3b82f6', icon: undefined, spendingRole: undefined });
    }
  }, [open, category, reset, initialType, initialName, initialSubCategoryName]);

  // ---- Subcategory handlers ----
  const handleAddSubCategory = () => {
    const trimmed = newSubCategoryName.trim();
    if (!trimmed) { toast.error('Inserisci un nome per la sottocategoria'); return; }
    if (subCategories.some((s) => s.name.toLowerCase() === trimmed.toLowerCase())) {
      toast.error('Questa sottocategoria esiste già'); return;
    }
    setSubCategories([
      ...subCategories,
      { id: newSubCategoryId(), name: trimmed, icon: newSubCategoryIcon },
    ]);
    setNewSubCategoryName('');
    setNewSubCategoryIcon(undefined);
  };

  const handleUpdateSubCategoryName = (id: string, name: string) => {
    setSubCategories((prev) => prev.map((s) => s.id === id ? { ...s, name } : s));
  };

  const handleUpdateSubCategoryIcon = (id: string, icon: string | undefined) => {
    setSubCategories((prev) => prev.map((s) => s.id === id ? { ...s, icon } : s));
  };

  const handleUpdateSubCategoryRole = (id: string, spendingRole: SpendingRole | undefined) => {
    setSubCategories((prev) => prev.map((s) => s.id === id ? { ...s, spendingRole } : s));
  };

  const handleRemoveSubCategory = async (subCategoryId: string) => {
    if (category && user && ownerId) {
      try {
        const expenseCount = await getExpenseCountBySubCategoryId(category.id, subCategoryId, ownerId);
        if (expenseCount > 0) {
          const subCat = subCategories.find((s) => s.id === subCategoryId);
          if (subCat) {
            setSubCategoryToDelete(subCat);
            setSubCategoryExpenseCount(expenseCount);
            setDeleteSubCategoryDialogOpen(true);
          }
          return;
        }
      } catch (error) {
        console.error('Error checking subcategory expenses:', error);
        toast.error('Errore nel controllo delle spese associate');
        return;
      }
    }
    setSubCategories(subCategories.filter((s) => s.id !== subCategoryId));
    toast.success('Sottocategoria rimossa');
  };

  const handleConfirmSubCategoryDelete = async (newCategoryId?: string, newSubCategoryId?: string) => {
    if (!category || !subCategoryToDelete || !user || !ownerId) return;
    // Read before the try: the React Compiler does not compile a conditional expression inside a try/catch.
    const newSubCategoryName = newSubCategoryId ? subCategories.find((s) => s.id === newSubCategoryId)?.name : undefined;
    try {
      if (newCategoryId) {
        await reassignExpensesSubCategory(
          category.id, subCategoryToDelete.id, ownerId,
          newSubCategoryId,
          newSubCategoryName
        );
        setSubCategories(subCategories.filter((s) => s.id !== subCategoryToDelete.id));
        toast.success('Spese riassegnate e sottocategoria rimossa');
      } else {
        await reassignExpensesSubCategory(category.id, subCategoryToDelete.id, ownerId);
        setSubCategories(subCategories.filter((s) => s.id !== subCategoryToDelete.id));
        toast.success(`Sottocategoria "${subCategoryToDelete.name}" eliminata. Le spese rimarranno nella categoria senza sottocategoria.`);
      }
      // The rows moved already, whether or not the dialog is then saved.
      invalidateCategoryCaches(queryClient, ownerId, { rowsChanged: true });
      setDeleteSubCategoryDialogOpen(false);
      setSubCategoryToDelete(null);
      setSubCategoryExpenseCount(0);
    } catch (error) {
      console.error('Error reassigning subcategory expenses:', error);
      toast.error('Errore nella riassegnazione delle spese');
    }
  };

  const handleMoveSubCategory = async (subCategoryId: string) => {
    if (!category || !user || !ownerId) return;
    // Read before the try (the same snapshot either way): the React Compiler does not compile
    // optional chaining inside a try/catch.
    const subCat = subCategories.find((s) => s.id === subCategoryId);
    const subCatName = subCat?.name;
    try {
      const expenseCount = await getExpenseCountBySubCategoryId(category.id, subCategoryId, ownerId);
      if (expenseCount === 0) {
        toast.warning(`La sottocategoria "${subCatName}" non ha transazioni da spostare`);
        return;
      }
      // The list for the move, through the key every reader shares (this dialog invalidates it on every write).
      const categories = await queryClient.fetchQuery(categoriesQueryOptions(ownerId));
      if (subCat) {
        setSubCategoryToMove(subCat);
        setSubCategoryMoveExpenseCount(expenseCount);
        setAllCategoriesForMove(categories);
        setMoveSubCategoryDialogOpen(true);
      }
    } catch (error) {
      console.error('Error checking subcategory expenses:', error);
      toast.error('Errore nel controllo delle transazioni');
    }
  };

  const handleConfirmMoveSubCategory = async (newCategoryId: string, newSubCategoryId?: string) => {
    if (!category || !subCategoryToMove || !user || !ownerId) return;
    // The move is a function of its own, awaited in the try below: the React Compiler does not
    // compile conditional/logical expressions inside a try/catch.
    const move = async () => {
      const newCategory = allCategoriesForMove.find((cat) => cat.id === newCategoryId);
      if (!newCategory) { toast.error('Categoria di destinazione non trovata'); return; }
      let resolvedSubName: string | undefined;
      if (newSubCategoryId && newSubCategoryId !== '__none__') {
        resolvedSubName = newCategory.subCategories.find((s) => s.id === newSubCategoryId)?.name;
      } else {
        newSubCategoryId = undefined;
      }
      const { retypeExpenses } = await loadExpensesRetype();
      const movedCount = await retypeExpenses(
        { userId: ownerId, categoryId: category.id, subCategoryId: subCategoryToMove.id },
        newCategory.type,
        'expense_category_moved',
        { categoryId: newCategoryId, categoryName: newCategory.name, subCategoryId: newSubCategoryId, subCategoryName: resolvedSubName }
      );
      const destLabel = resolvedSubName ? `${newCategory.name} \u2192 ${resolvedSubName}` : newCategory.name;
      toast.success(`${movedCount} ${movedCount === 1 ? 'transazione spostata' : 'transazioni spostate'} da "${category.name} \u2192 ${subCategoryToMove.name}" a "${destLabel}"`);
      invalidateCategoryCaches(queryClient, ownerId, { rowsChanged: true });
      setMoveSubCategoryDialogOpen(false);
      setSubCategoryToMove(null);
      setSubCategoryMoveExpenseCount(0);
    };
    try {
      await move();
    } catch (error) {
      console.error('Error moving subcategory expenses:', error);
      toast.error(
        error instanceof TransferBoundaryError ? error.message : 'Errore nello spostamento delle transazioni'
      );
    }
  };

  const onSubmit = async (data: CategoryFormValues) => {
    if (!user || !ownerId) { toast.error('Devi essere autenticato'); return; }
    // The save is a function of its own, awaited in the try below: the React Compiler does not
    // compile conditional/logical expressions inside a try/catch.
    const save = async () => {
      const categoryData: ExpenseCategoryFormData = {
        name: data.name.trim(),
        type: data.type,
        color: data.color,
        icon: data.icon,
        subCategories,
      };
      // Only a dialog that SHOWED the role writes it (the key present with undefined clears it —
      // see updateCategory). A category moved to income or transfer sheds its roles: they would
      // be ignored by resolveSpendingRole anyway, and a stale one would resurface on a type flip back.
      if (spendingRolesEnabled) {
        const spending = isSpendingType(data.type);
        categoryData.spendingRole = spending ? data.spendingRole : undefined;
        if (!spending) {
          categoryData.subCategories = subCategories.map((sub) => ({ ...sub, spendingRole: undefined }));
        }
      }
      let created: { id: string; type: ExpenseType } | undefined;
      if (category) {
        await updateCategory(category.id, categoryData, ownerId);
        toast.success('Categoria aggiornata');
      } else {
        const id = await createCategory(ownerId, categoryData);
        created = { id, type: data.type };
        toast.success('Categoria creata');
      }
      // The same comparison updateCategory makes before cascading into the rows.
      const rowsChanged = !!category && (category.name !== categoryData.name || category.type !== categoryData.type);
      invalidateCategoryCaches(queryClient, ownerId, { rowsChanged });
      onSuccess?.(created);
      onClose();
    };
    try {
      await save();
    } catch (error) {
      console.error('Error saving category:', error);
      toast.error(
        error instanceof TransferBoundaryError ? error.message : 'Errore nel salvataggio della categoria'
      );
    }
  };

  const title = category ? 'Modifica categoria' : 'Nuova categoria';
  const eyebrow = `Categorie · ${category ? 'Modifica' : 'Nuova'}`;
  const baseLabel = category ? 'Salva Modifiche' : 'Crea Categoria';
  const submitLabel = isSubmitting ? 'Salvataggio…' : baseLabel;

  const formBodyProps: FormBodyProps = {
    category,
    linkedExpenseCount,
    retypeNotice,
    subCategories,
    newSubCategoryName,
    setNewSubCategoryName,
    newSubCategoryIcon,
    setNewSubCategoryIcon,
    handleAddSubCategory,
    handleRemoveSubCategory,
    handleUpdateSubCategoryName,
    handleUpdateSubCategoryIcon,
    handleUpdateSubCategoryRole,
    handleMoveSubCategory: category ? handleMoveSubCategory : null,
    spendingRolesEnabled,
    form,
  };

  // ---- Sub-dialogs (shared between mobile/desktop) ----
  const subDialogs = (
    <>
      {category && subCategoryToDelete && (
        <CategoryDeleteConfirmDialog
          open={deleteSubCategoryDialogOpen}
          onClose={() => {
            setDeleteSubCategoryDialogOpen(false);
            setSubCategoryToDelete(null);
            setSubCategoryExpenseCount(0);
          }}
          onConfirm={handleConfirmSubCategoryDelete}
          categoryToDelete={category}
          expenseCount={subCategoryExpenseCount}
          allCategories={[category]}
          subCategoryToDelete={subCategoryToDelete}
        />
      )}
      {category && subCategoryToMove && (
        <CategoryMoveDialog
          open={moveSubCategoryDialogOpen}
          onClose={() => {
            setMoveSubCategoryDialogOpen(false);
            setSubCategoryToMove(null);
            setSubCategoryMoveExpenseCount(0);
          }}
          onConfirm={handleConfirmMoveSubCategory}
          sourceCategory={category}
          sourceSubCategory={subCategoryToMove}
          expenseCount={subCategoryMoveExpenseCount}
          allCategories={allCategoriesForMove}
        />
      )}
    </>
  );

  // ---- Mobile: Drawer / Desktop: Dialog (via ResponsiveModal) ----
  return (
    <>
      <ResponsiveModal
        open={open}
        onClose={onClose}
        eyebrow={eyebrow}
        title={title}
        reading="Una categoria appartiene a un tipo solo: quel tipo decide in quali totali e in quali budget finiscono le sue voci."
        width="lg"
        footer={
          <>
            <Button type="button" variant="outline" onClick={onClose} disabled={isSubmitting}>
              Annulla
            </Button>
            <Button type="submit" form="category-form" disabled={isSubmitting || retypeNotice.waiting}>
              {submitLabel}
            </Button>
          </>
        }
      >
        <form id="category-form" autoComplete="off" onSubmit={handleSubmit(onSubmit)}>
          <CategoryFormBody {...formBodyProps} />
        </form>
      </ResponsiveModal>
      {subDialogs}
    </>
  );
}
