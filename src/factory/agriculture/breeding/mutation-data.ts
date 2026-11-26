import raw from "./cropsnh-breeding.json";
import mutationData from "./cropsnh-mutation-data.json";

type CropDetails = [tier: number | null, growth: number | null, biomes: string[],
  crossing: number | null, breeding: number | null];
export const cropDetails = mutationData.crops as Record<string, CropDetails>;
// Pools come from the local GTNH 2.9.0-RC-2 CropsNH MutationLoader.
export const mutationPools = Object.entries(mutationData.pools).map(([id, members]) => ({
  id, name: (mutationData.poolNames as Record<string, string>)[id] ?? id,
  members: new Set<string>(members),
}));

type CropRecipeData = [target: string, parents: string[], soils: string[], subsoils: string[], requirements: string[]];
export const breedingRows = raw.recipes as CropRecipeData[];
export const cropGround = new Map(breedingRows.map(([crop, , soils, subsoils]) => [crop, { soils, subsoils }]));
const farmland = cropGround.get("cropsnh:corium")!.soils;
for (const crop of ["cropsnh:wheat", "cropsnh:carrot", "cropsnh:potato"]) {
  if (!cropGround.has(crop)) cropGround.set(crop, { soils: farmland, subsoils: [] });
}
const baseId = (id: string) => id.replace(/@\d+$/, "");
const normalized = (id: string) => id.replace(/@0$/, "").toLowerCase();
export const matchingBlock = (choices: readonly string[], id: string | undefined) =>
  !!id && choices.some((choice) => choice.endsWith("@32767")
    ? baseId(choice).toLowerCase() === baseId(id).toLowerCase()
    : normalized(choice) === normalized(id));

const recipesByParent = new Map<string, CropRecipeData[]>();
for (const row of breedingRows) {
  for (const parent of new Set(row[1])) {
    const recipes = recipesByParent.get(parent) ?? [];
    recipes.push(row);
    recipesByParent.set(parent, recipes);
  }
}
export const possibleCrosses = (parents: Set<string>) => [...new Set(
  [...parents].flatMap((parent) => recipesByParent.get(parent) ?? []),
)].filter(([, required]) => required.every((parent) => parents.has(parent)));
