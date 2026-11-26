import data from "./cropsnh-alternate-seeds.json";
import { cropsNhSeedForCrop } from "./seed-resources";

// CropsNH 2.0.140 crop registrations, expanded against the local item catalog.
type AlternateSeedData = [crop: string, name: string, translatedName: string | null, iconPath: string];
const entries = data as unknown as Record<string, AlternateSeedData>;
export const alternateSeedRecipes = Object.entries(entries).flatMap(([id, [crop, displayName, translatedName, iconPath]]) => {
  const output = cropsNhSeedForCrop(crop);
  return output ? [{ crop, output, input: {
    id, kind: "item", displayName, translatedName: translatedName ?? undefined, iconPath, recipeCount: 0,
  } }] : [];
});
export const alternateSeedId = (id: string) => id.replace(/@0$/, "");
const cropByItem = new Map(alternateSeedRecipes.map(({ input, crop }) => [input.id, crop]));
export function cropForAlternateSeed(id: string) {
  return cropByItem.get(alternateSeedId(id)) ?? cropByItem.get(id.split("@")[0] + "@32767");
}
