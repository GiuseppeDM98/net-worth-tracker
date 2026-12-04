'use client';

/**
 * CategoryMoveDialog Component
 *
 * Dialog for bulk-moving all expenses from a source category/subcategory to a
 * destination category/subcategory. Supports cross-type moves (e.g. fixed → variable).
 *
 * Unlike CategoryDeleteConfirmDialog, this dialog preserves the source — it only
 * moves transactions, without deleting the originating category or subcategory.
 *
 * Features:
 * - Cross-type support: destination can be any category regardless of type
 * - Searchable category dropdown with inline creation
 * - Optional subcategory selection for destination
 * - Source info card showing category, subcategory (if any), and expense count
 *
 * WARNING (Checklist Comment):
 * If you modify category move logic here, also update:
 * - lib/services/expenseRetypeService.ts (retypeExpenses)
 * - components/settings/tabs/SpeseTab.tsx (category-level move handler)
 * - CategoryManagementDialog.tsx (subcategory-level move handler)
 *
 * @param open - Controls dialog visibility
 * @param onClose - Callback when dialog closes
 * @param onConfirm - Callback with destination category/subcategory IDs
 * @param sourceCategory - Category being moved from
 * @param sourceSubCategory - Optional subcategory being moved from
 * @param expenseCount - Number of expenses that will be moved
 * @param allCategories - Full list of categories for destination selection
 */

import { useState, useEffect, useMemo, useRef } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { useActiveAccount } from '@/contexts/ActiveAccountContext';
import {
  ExpenseCategory,
  ExpenseSubCategory,
  EXPENSE_TYPE_LABELS,
} from '@/types/expenses';
import { ResponsiveModal } from '@/components/ui/responsive-modal';
import { describeCategoryMoveReading, pluralize } from '@/lib/utils/dialogNarrative';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Plus, Check } from 'lucide-react';
import { CategoryManagementDialog } from './CategoryManagementDialog';
import { useQueryClient } from '@tanstack/react-query';
import { categoriesQueryOptions } from '@/lib/hooks/useExpenses';
import { ExpensesRetypeNotice, useExpensesRetypeNotice } from './ExpensesRetypeNotice';
import { crossesTransferBoundary } from '@/lib/utils/expenseTypeTransition';
import { cn } from '@/lib/utils';

interface CategoryMoveDialogProps {
  open: boolean;
  onClose: () => void;
  onConfirm: (newCategoryId: string, newSubCategoryId?: string) => Promise<void>;
  sourceCategory: ExpenseCategory;
  sourceSubCategory?: ExpenseSubCategory;
  expenseCount: number;
  allCategories: ExpenseCategory[];
  triggerOrigin?: string;
}

export function CategoryMoveDialog({
  open,
  onClose,
  onConfirm,
  sourceCategory,
  sourceSubCategory,
  expenseCount,
  allCategories,
  triggerOrigin,
}: CategoryMoveDialogProps) {
  const { user } = useAuth();
  const { ownerId } = useActiveAccount();
  const queryClient = useQueryClient();
  const [selectedCategoryId, setSelectedCategoryId] = useState<string>('');
  const [selectedSubCategoryId, setSelectedSubCategoryId] = useState<string>('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);

  // ========== State Management ==========

  // Inline category creation dialog state
  const [createCategoryDialogOpen, setCreateCategoryDialogOpen] = useState(false);
  // Why local categories: track inline creation without forcing parent re-render. The override
  // is stored WITH the prop it replaces, so a fresh `allCategories` makes it stale and the prop
  // wins again — no effect, no extra render (AGENTS.md → React Query and Derived State).
  const [localOverride, setLocalOverride] = useState<{
    base: ExpenseCategory[];
    categories: ExpenseCategory[];
  } | null>(null);
  const localCategories = localOverride?.base === allCategories ? localOverride.categories : allCategories;

  const dropdownRef = useRef<HTMLDivElement>(null);

  // ========== Filtering Logic ==========

  /**
   * All categories except the source (when moving a whole category).
   * For subcategory moves, we keep the source category available since the user
   * might want to move to a different subcategory within the same category.
   *
   * Destinations across the transfer boundary are never offered: the moved rows
   * touch two cash accounts and cannot be re-typed in batch (the service refuses
   * with TransferBoundaryError — see crossesTransferBoundary).
   */
  const availableCategories = useMemo(() => {
    const sameSideOfBoundary = localCategories.filter(
      cat => !crossesTransferBoundary(sourceCategory.type, cat.type)
    );
    if (sourceSubCategory) {
      // Subcategory move: all same-side categories available (including parent)
      return sameSideOfBoundary;
    }
    // Category move: exclude source category
    return sameSideOfBoundary.filter(cat => cat.id !== sourceCategory.id);
  }, [localCategories, sourceCategory.id, sourceCategory.type, sourceSubCategory]);

  const filteredCategories = useMemo(() => {
    if (!searchQuery.trim()) {
      return availableCategories;
    }
    const q = searchQuery.toLowerCase();
    return availableCategories.filter(cat =>
      cat.name.toLowerCase().includes(q)
    );
  }, [availableCategories, searchQuery]);

  // Get subcategories of selected destination category
  const selectedCategory = localCategories.find(cat => cat.id === selectedCategoryId);
  const changesType = !!selectedCategory && selectedCategory.type !== sourceCategory.type;
  const retypeNotice = useExpensesRetypeNotice(
    open && changesType && ownerId
      ? { userId: ownerId, categoryId: sourceCategory.id, subCategoryId: sourceSubCategory?.id }
      : null,
    selectedCategory?.type ?? sourceCategory.type,
  );
  const availableSubCategories = useMemo(() => {
    if (!selectedCategory) return [];
    const subs = selectedCategory.subCategories || [];

    // If moving a subcategory within the same parent, exclude the source subcategory
    if (sourceSubCategory && selectedCategoryId === sourceCategory.id) {
      return subs.filter(sub => sub.id !== sourceSubCategory.id);
    }
    return subs;
  }, [selectedCategory, selectedCategoryId, sourceCategory.id, sourceSubCategory]);

  // ========== Dialog Lifecycle ==========

  // Reset selections only when the dialog opens, not when availableCategories changes
  // (otherwise inline category creation triggers a reset that wipes the auto-selection).
  // Adjusted during render on the `open` transition (React's "adjusting state when a prop
  // changes"), never from an effect (`react-hooks/set-state-in-effect`).
  const [prevOpen, setPrevOpen] = useState<boolean | null>(null);
  if (prevOpen !== open) {
    setPrevOpen(open);
    if (open) {
      setSelectedCategoryId('');
      setSelectedSubCategoryId('');
      setSearchQuery('');
      setIsDropdownOpen(false);
    }
  }

  // Auto-select when only one category is available and nothing is selected yet. On the
  // opening render the reset above has not landed in `selectedCategoryId` yet, so this fires
  // on the re-render that follows it — the same two-step the effects used to take.
  if (open && availableCategories.length === 1 && !selectedCategoryId) {
    setSelectedCategoryId(availableCategories[0].id);
  }

  // Close dropdown on click outside
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsDropdownOpen(false);
      }
    };

    if (isDropdownOpen) {
      document.addEventListener('mousedown', handleClickOutside);
      return () => document.removeEventListener('mousedown', handleClickOutside);
    }
  }, [isDropdownOpen]);

  const handleCreateCategory = () => {
    setCreateCategoryDialogOpen(true);
    setIsDropdownOpen(false);
  };

  // ========== Event Handlers ==========

  const handleSelectCategory = (categoryId: string) => {
    setSelectedCategoryId(categoryId);
    // Reset subcategory: previous selection no longer valid for new category
    setSelectedSubCategoryId('');
    setIsDropdownOpen(false);
    setSearchQuery('');
  };

  /**
   * After inline category creation, reload categories and auto-select the new one.
   */
  const handleCategoryCreated = async () => {
    if (user && ownerId) {
      // Through the key every reader shares (the create invalidated it): the new one is in the list.
      const updatedCategories = await queryClient.fetchQuery(categoriesQueryOptions(ownerId));
      setLocalOverride({ base: allCategories, categories: updatedCategories });

      // Auto-select newest category
      const newestCategory = updatedCategories
        .filter(cat => cat.id !== sourceCategory.id || sourceSubCategory)
        .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())[0];

      if (newestCategory) {
        setSelectedCategoryId(newestCategory.id);
      }
    }
  };

  const handleConfirm = async () => {
    if (!selectedCategoryId) return;

    // Read before the try, and the reset after the catch rather than in a finally: the React
    // Compiler does not compile a logical expression inside a try/catch, nor a try/finally.
    const subCategoryId = selectedSubCategoryId || undefined;
    setIsSubmitting(true);
    try {
      await onConfirm(selectedCategoryId, subCategoryId);
      onClose();
    } catch (error) {
      console.error('Error during move:', error);
    }
    setIsSubmitting(false);
  };

  const sourceLabel = sourceSubCategory
    ? `${sourceCategory.name} → ${sourceSubCategory.name}`
    : sourceCategory.name;

  // ========== Render ==========

  return (
    <>
      <ResponsiveModal
        open={open}
        onClose={onClose}
        eyebrow={`Categorie · ${EXPENSE_TYPE_LABELS[sourceCategory.type]}`}
        title={`Sposta i movimenti di ${sourceLabel}`}
        reading={{
          narrative: describeCategoryMoveReading({ name: sourceLabel, expenseCount }),
          tone: 'neutral',
        }}
        width="md"
        triggerOrigin={triggerOrigin}
        footer={
          <>
            <Button type="button" variant="outline" onClick={onClose} disabled={isSubmitting}>
              Annulla
            </Button>
            <Button
              type="button"
              onClick={handleConfirm}
              disabled={!selectedCategoryId || isSubmitting || availableCategories.length === 0 || retypeNotice.waiting}
            >
              {isSubmitting
                ? 'Spostamento...'
                : `Sposta ${pluralize(expenseCount, 'movimento', 'movimenti')}`}
            </Button>
          </>
        }
      >


        {/* ========== Destination Selection Section ========== */}
        <div className="space-y-4">
          {/* Category Selection */}
          {availableCategories.length > 1 && (
            <div className="space-y-2">
              <Label htmlFor="move-category-combobox">
                Categoria Destinazione *
              </Label>

              {/* Searchable Category Combobox */}
              <div className="relative">
                <Input
                  id="move-category-combobox"
                  placeholder="Cerca o seleziona categoria..."
                  value={searchQuery}
                  onChange={(e) => {
                    setSearchQuery(e.target.value);
                    setIsDropdownOpen(true);
                  }}
                  onFocus={() => setIsDropdownOpen(true)}
                />

                {/* Dropdown list */}
                {isDropdownOpen && (
                  <div
                    ref={dropdownRef}
                    className="absolute z-50 w-full mt-1 bg-popover border border-border rounded-md shadow-[0_4px_24px_rgba(0,0,0,0.28)] max-h-60 overflow-auto"
                  >
                    {filteredCategories.length === 0 && searchQuery.trim() ? (
                      <button
                        type="button"
                        className="w-full flex items-center gap-2 px-3 py-2 text-sm hover:bg-accent cursor-pointer text-left"
                        onClick={handleCreateCategory}
                      >
                        <Plus className="h-4 w-4 text-primary flex-shrink-0" />
                        <span className="flex-1">Crea categoria &quot;{searchQuery.trim()}&quot;</span>
                      </button>
                    ) : filteredCategories.length === 0 ? (
                      <div className="p-3 text-sm text-muted-foreground text-center">
                        Inizia a digitare per cercare o creare una categoria
                      </div>
                    ) : (
                      filteredCategories.map((category) => (
                        <button
                          key={category.id}
                          type="button"
                          className={cn(
                            "w-full flex items-center gap-2 px-3 py-2 text-sm hover:bg-accent cursor-pointer text-left",
                            selectedCategoryId === category.id && "bg-accent"
                          )}
                          onClick={() => handleSelectCategory(category.id)}
                        >
                          {category.color && (
                            <div
                              className="w-3 h-3 rounded-full flex-shrink-0"
                              style={{ backgroundColor: category.color }}
                            />
                          )}
                          <span className="flex-1">{category.name}</span>
                          <span className="text-xs text-muted-foreground">
                            {EXPENSE_TYPE_LABELS[category.type]}
                          </span>
                          {selectedCategoryId === category.id && (
                            <Check className="h-4 w-4 text-primary flex-shrink-0" />
                          )}
                        </button>
                      ))
                    )}
                  </div>
                )}
              </div>

              {/* Selected category display */}
              {selectedCategoryId && selectedCategory && (
                <div className="flex items-center gap-2 px-3 py-2 bg-muted rounded-md border border-border">
                  {selectedCategory.color && (
                    <div
                      className="w-3 h-3 rounded-full"
                      style={{ backgroundColor: selectedCategory.color }}
                    />
                  )}
                  <span className="text-sm font-medium">{selectedCategory.name}</span>
                  <span className="text-xs text-muted-foreground">
                    ({EXPENSE_TYPE_LABELS[selectedCategory.type]})
                  </span>
                </div>
              )}
            </div>
          )}

          {/* Subcategory Selection (Optional) */}
          {selectedCategoryId && availableSubCategories.length > 0 && (
            <div className="space-y-2">
              <Label htmlFor="move-subcategory">
                Sottocategoria Destinazione (opzionale)
              </Label>
              <Select
                value={selectedSubCategoryId}
                onValueChange={setSelectedSubCategoryId}
              >
                <SelectTrigger id="move-subcategory">
                  <SelectValue placeholder="Nessuna sottocategoria" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="__none__">Nessuna sottocategoria</SelectItem>
                  {availableSubCategories.map((subCategory) => (
                    <SelectItem key={subCategory.id} value={subCategory.id}>
                      {subCategory.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}

          {/* Single category case */}
          {availableCategories.length === 1 && (
            <div className="p-3 bg-muted border border-border rounded-lg text-sm text-foreground">
              Le transazioni verranno spostate nella categoria{' '}
              <strong>&quot;{availableCategories[0].name}&quot;</strong> ({EXPENSE_TYPE_LABELS[availableCategories[0].type]}).
            </div>
          )}

          {/* No categories available */}
          {availableCategories.length === 0 && (
            <div className="p-3 bg-warning border border-warning-border rounded-lg text-sm text-warning-foreground">
              Non ci sono altre categorie disponibili.
              {' '}Crea prima una nuova categoria digitando il nome nel campo sopra.
            </div>
          )}

          {/* Cross-type warning */}
          {changesType && (
            <ExpensesRetypeNotice
              notice={retypeNotice}
              lead={`Da ${EXPENSE_TYPE_LABELS[sourceCategory.type]} a ${EXPENSE_TYPE_LABELS[selectedCategory.type]}.`}
            />
          )}
        </div>
      </ResponsiveModal>

      {/* Inline Category Creation Dialog */}
      <CategoryManagementDialog
        open={createCategoryDialogOpen}
        onClose={() => setCreateCategoryDialogOpen(false)}
        onSuccess={handleCategoryCreated}
        initialName={searchQuery.trim()}
      />
    </>
  );
}
