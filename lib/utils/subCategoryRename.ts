/**
 * A sub-category renamed in Impostazioni › Allocazione is followed by its instruments (2026-12-07).
 *
 * The targets are keyed by the sub-category's NAME, and an instrument carries that name as text
 * (`Asset.subCategory`, and `composition[].subCategory` on a composite). Renaming the row therefore cut
 * the sleeve from everything filed under it: the target read 0% COMPRA and the euros sat on no row of
 * Allocazione. Two halves, both pure:
 *
 *  - `findSubCategoryRenames` reads the draft: a row knows the name it was READ with (`savedName`), so a
 *    row whose name differs from it was renamed — a row added, deleted or emptied was not;
 *  - `planSubCategoryRename` turns the renames into the patches of the instruments that follow them.
 *
 * The write is `lib/services/subCategoryRenameService.ts`; «Salva» (app/dashboard/settings/page.tsx)
 * runs it after the targets are written and says how many instruments moved. An instrument left under
 * a name no target carries is still stated by Allocazione as a row «senza target»
 * (`AllocationData.untargeted`): the propagation is the cure, that row the safety net.
 *
 * Kept out of `settingsDraft.ts` and `assetAllocationService.ts` on purpose: both are reached from the
 * root layout's bundle, this is read by the settings page only.
 */
import type { AllocazioneSlice } from '@/lib/utils/settingsDraft';
import type { Asset, AssetClass, AssetComposition } from '@/types/assets';

export interface SubCategoryRename {
  assetClass: AssetClass;
  /** The name the row was read with — the one the instruments still carry. */
  from: string;
  /** The name «Salva» writes, trimmed. */
  to: string;
}

/** What one instrument changes: its own sub-category, its legs', or both. */
export interface SubCategoryRenamePatch {
  assetId: string;
  subCategory?: string;
  composition?: AssetComposition[];
}

/**
 * The rows of the draft whose name is not the one they were read with.
 *
 * A change of case or of spacing inside the name IS a rename: the engine matches names exactly. A class
 * with its sub-categories switched off writes no row, so it renames nothing.
 */
export function findSubCategoryRenames(slice: AllocazioneSlice): SubCategoryRename[] {
  const renames: SubCategoryRename[] = [];
  for (const [assetClass, draft] of Object.entries(slice.classes) as Array<[AssetClass, AllocazioneSlice['classes'][AssetClass]]>) {
    if (!draft?.subCategoryEnabled) continue;
    for (const row of draft.subTargets) {
      const from = row.savedName?.trim();
      const to = row.name.trim();
      if (!from || !to || from === to) continue;
      renames.push({ assetClass, from, to });
    }
  }
  return renames;
}

/**
 * The instruments that follow the renames, each with what it changes.
 *
 * Every rename is read on the names AS THEY WERE: two rows that exchange their names exchange their
 * instruments, and «A → B» beside «B → C» moves each sleeve once. A leg of a composite follows the
 * rename of the leg's OWN class; the names are compared trimmed, as the allocation engine reads them.
 */
export function planSubCategoryRename(
  assets: ReadonlyArray<Pick<Asset, 'id' | 'assetClass' | 'subCategory' | 'composition'>>,
  renames: readonly SubCategoryRename[],
): SubCategoryRenamePatch[] {
  if (renames.length === 0) return [];
  const renamed = new Map(renames.map((rename) => [`${rename.assetClass}\u0000${rename.from}`, rename.to]));
  const nextName = (assetClass: string, subCategory: string | undefined): string | undefined => {
    const current = subCategory?.trim();
    return current ? renamed.get(`${assetClass}\u0000${current}`) : undefined;
  };

  const patches: SubCategoryRenamePatch[] = [];
  for (const asset of assets) {
    const patch: SubCategoryRenamePatch = { assetId: asset.id };
    const ownName = nextName(asset.assetClass, asset.subCategory);
    if (ownName !== undefined) patch.subCategory = ownName;

    if (asset.composition?.some((leg) => nextName(leg.assetClass, leg.subCategory) !== undefined)) {
      patch.composition = asset.composition.map((leg) => {
        const legName = nextName(leg.assetClass, leg.subCategory);
        return legName === undefined ? leg : { ...leg, subCategory: legName };
      });
    }
    if (patch.subCategory !== undefined || patch.composition !== undefined) patches.push(patch);
  }
  return patches;
}

/** The sentence «Salva» adds once the instruments have followed; null when none carried an old name. */
export function describeSubCategoryRename(renames: readonly SubCategoryRename[], instrumentCount: number): string | null {
  if (instrumentCount <= 0 || renames.length === 0) return null;
  const instruments = `${instrumentCount} ${instrumentCount === 1 ? 'strumento' : 'strumenti'}`;
  if (renames.length === 1) return `«${renames[0].from}» ora è «${renames[0].to}» anche su ${instruments}.`;
  return `${renames.length} sottocategorie rinominate anche su ${instruments}.`;
}
