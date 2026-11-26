import { cropsNhSeedForCrop } from "../../src/factory/agriculture/breeding/seed-resources";
import type { Recipe, ResourceAmount } from "../../src/recipes/types";
import { resourceLabel, type IndexedResource } from "../../src/items/types";
import extracted from "./crop-breeder-recipes.json";

type ExtractedRecipe = [parents: string[], tier: string, eut: number, ticks: number, fertilizer: number];
const map = "Crop Breeder";

// These CropsNH 2.0.134 mutations are absent from the bundled recipe export.
// The existing export keeps its IDs and recipes, including the rows with catalysts.
export function buildCropBreederRecipes(resources: readonly IndexedResource[]): Recipe[] {
  const fertilizer = resources.find((r) => r.kind === "fluid" && r.id === "cropsnh.enrichedfertilizer");
  if (!fertilizer) throw new Error("作物培育机配方缺少富集肥料");
  const seed = (crop: string): ResourceAmount => {
    const resource = cropsNhSeedForCrop(crop);
    if (!resource) throw new Error(`作物培育机配方缺少种子：${crop}`);
    return { ...resource, amount: 1 };
  };
  return Object.entries(extracted as unknown as Record<string, ExtractedRecipe>).map(
    ([crop, [parents, minimumTier, eut, durationTicks, amount]]) => {
      const product = seed(crop);
      return {
        id: `local-cropsnh:crop-breeder:${crop}`,
        name: `作物培育机：${resourceLabel(product)}`,
        machineType: map,
        minimumTier,
        eut,
        durationTicks,
        inputs: [...parents.map(seed), { ...fertilizer, amount }],
        outputs: [product],
        source: { recipeMap: map },
      };
    },
  );
}
