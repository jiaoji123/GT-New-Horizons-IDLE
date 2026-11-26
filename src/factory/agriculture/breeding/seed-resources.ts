import type { IndexedResource } from "../../../items/types";
import seedData from "./cropsnh-seeds.json";

const data: Record<string, Omit<IndexedResource, "id" | "kind" | "recipeCount">> = seedData;
const seedPrefix = "cropsnh:genericseed/";
const byCrop = new Map<string, IndexedResource>(Object.entries(data).map(([crop, resource]) => [
  crop, { ...resource, id: seedPrefix + crop, kind: "item", recipeCount: 0 },
]));
const oracleSeedIds = new Map([...byCrop].map(([crop, seed]) => [
  "factoryflow:cropsnh_seed:" + crop.toLowerCase().replace(":", "-"), seed.id,
]));

export const cropsNhSeedResources = [...byCrop.values()];
export const cropsNhSeedForCrop = (crop: string) => byCrop.get(crop);
export const cropIdForIndexedSeed = (id: string) => {
  const crop = id.slice(seedPrefix.length);
  return id.startsWith(seedPrefix) && byCrop.has(crop) ? crop : undefined;
};

export function indexedCropSeedId(resource: IndexedResource) {
  if (resource.kind !== "item") return;
  const oracleId = oracleSeedIds.get(resource.id);
  if (oracleId) return oracleId;
  if (!/^cropsnh:genericseed(?:@\d+)?$/.test(resource.id)) return;
  for (const line of Array.isArray(resource.tooltip) ? resource.tooltip : []) {
    if (typeof line !== "string" || !line.startsWith("NBT:")) continue;
    const crop = /(?:\{|,)\s*"?crop"?\s*:\s*"([^"]+)"/.exec(line)?.[1];
    if (crop) return cropsNhSeedForCrop(crop)?.id;
  }
}
