import type { alternateSeedRecipes } from "../../factory/agriculture/breeding/alternate-seeds";
import { ResourceArt } from "../../items/ResourceArt";
import { CROP_RECIPE_ICON_SIZE, CropRecipeSlot, cropBreedingTab } from "./CropBreedingPreview";
import type { LookupHandlers } from "./LookupRow";

export const ALTERNATE_SEED_MAP = "替代种子";
export function alternateSeedPageCapacity(width: number, height: number, referenceWidth: number) {
  // The grid keeps the normal recipe grid's left edge and uses 142 × 48 px cards with 8 px gaps.
  const leadingSpace = Math.max(0, (width - 12 - referenceWidth) / 2);
  const columns = Math.max(1, Math.floor((width - 12 - leadingSpace + 8) / 150));
  const rows = Math.max(1, Math.floor((height - 16 + 8) / 56));
  return columns * rows;
}

export function AlternateSeedResults({ recipes, handlers }: {
  recipes: typeof alternateSeedRecipes; handlers: LookupHandlers;
}) {
  return <div className="nrw-grid alternate-seed-results" aria-label={ALTERNATE_SEED_MAP}>
    {recipes.map(({ input, output }) => <article className="cc-card nrw-card alternate-seed-row" data-recipe="" key={input.id}>
      <CropRecipeSlot area="input" label="替代种子" resources={[input]} handlers={handlers} />
      <span className="alternate-seed-sticks" title="放在作物架上">
        <ResourceArt resource={cropBreedingTab.icon} iconPixelSize={CROP_RECIPE_ICON_SIZE} />
      </span>
      <CropRecipeSlot area="output" label="CropsNH 种子" resources={[output]} handlers={handlers} />
    </article>)}
  </div>;
}
