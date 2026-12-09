'use client';

/**
 * A category or one of its subcategories, among the categories of the allowed types. A module of its
 * own because Impostazioni mounts it too (components/settings/RealEstateDefaultsTile.tsx): it must
 * import nothing of Compravendita's plan or narrative, or Impostazioni's first load carries them
 * (+12 KB gz, measured on 2026-12-05 — __tests__/compravenditaCategoryField.test.ts).
 */

import type { ExpenseCategory, ExpenseType } from '@/types/expenses';
import { EXPENSE_TYPE_LABELS } from '@/types/expenses';
import type { CategoryChoice } from '@/types/realEstateOperation';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectTrigger, SelectValue } from '@/components/ui/select';
import { PATH_FIELD_HEIGHT_CLASS } from '@/components/ui/path-fields';

const SUB_SEPARATOR = '::';
const encodeChoice = (choice: CategoryChoice | null): string | undefined => (choice ? (choice.subCategoryId ? `${choice.categoryId}${SUB_SEPARATOR}${choice.subCategoryId}` : choice.categoryId) : undefined);
const decodeChoice = (value: string): CategoryChoice => {
  const [categoryId, subCategoryId] = value.split(SUB_SEPARATOR);
  return subCategoryId ? { categoryId, subCategoryId } : { categoryId };
};

/**
 * A category or one of its subcategories, among the categories of the allowed types — one Select, the
 * categories as groups (their type in the group's label when more than one type is allowed).
 */
export function CategoryField({
  id,
  label,
  categories,
  allowed,
  value,
  onChange,
}: {
  id: string;
  label: string;
  categories: readonly ExpenseCategory[];
  allowed: readonly ExpenseType[];
  value: CategoryChoice | null;
  onChange: (choice: CategoryChoice | null) => void;
}) {
  const options = categories.filter((category) => allowed.includes(category.type)).sort((a, b) => a.name.localeCompare(b.name, 'it'));
  const typed = allowed.length > 1;
  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={id}>{label}</Label>
      <Select value={encodeChoice(value)} onValueChange={(next) => onChange(decodeChoice(next))}>
        <SelectTrigger id={id} className={PATH_FIELD_HEIGHT_CLASS}>
          <SelectValue placeholder={options.length === 0 ? 'Nessuna categoria di questo tipo' : 'Scegli la categoria'} />
        </SelectTrigger>
        <SelectContent>
          {options.map((category) => (
            <SelectGroup key={category.id}>
              <SelectLabel>
                {category.name}
                {typed ? ` · ${EXPENSE_TYPE_LABELS[category.type]}` : ''}
              </SelectLabel>
              <SelectItem value={category.id}>{category.name}</SelectItem>
              {[...category.subCategories]
                .sort((a, b) => a.name.localeCompare(b.name, 'it'))
                .map((sub) => (
                  <SelectItem key={sub.id} value={`${category.id}${SUB_SEPARATOR}${sub.id}`}>
                    {category.name} › {sub.name}
                  </SelectItem>
                ))}
            </SelectGroup>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}
