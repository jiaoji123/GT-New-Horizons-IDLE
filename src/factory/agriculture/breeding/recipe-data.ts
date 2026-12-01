import { matchesPinyinSearch } from "../../../localization/pinyin-search";
import type { BrowserQuery, SideOp } from "../../../recipes/types";
import type { IndexedResource } from "../../../items/types";
import { geneticCropSeedIndexId } from "./core";
import { cropsNhSeedForCrop, indexedCropSeedId } from "./seed-resources";
import raw from "./cropsnh-breeding.json";
import { alternateSeedId, alternateSeedRecipes } from "./alternate-seeds";
import { breedingRows, cropDetails, cropGround, mutationPools } from "./mutation-data";
import { cropHarvestEntries, cropProduct } from "./harvest";
import { farmSeedTier, farmSubsoil } from "./industrial-farm";

type BlockData = [name: string, translatedName: string | null, iconPath: string];
// CropsNH 2.0.140 MutationLoader supplies the combinations. The runtime crop
// export and the local ore dictionary supply the displayable soil/block faces.
const data = raw as unknown as {
  blocks: Record<string, BlockData>;
  harvestSoilGroups: Record<string, string[]>;
  harvestSoilByCrop: Record<string, string>;
};
const blocks = new Map(Object.entries(data.blocks).map(([id, [displayName, translatedName, iconPath]]) => [
  id, { id, kind: "item", displayName, translatedName: translatedName ?? undefined, iconPath, recipeCount: 0 },
]));
export const cropBreedingRecipes = breedingRows.map(([target, parents, soils, subsoils, requirements], id) => ({
  id,
  target: cropsNhSeedForCrop(target)!,
  parents: parents.map((crop) => cropsNhSeedForCrop(crop)!),
  soils: soils.map((block) => blocks.get(block)!),
  subsoils: subsoils.map((block) => blocks.get(block)!),
  requirements,
}));
export type CropBreedingRecipe = (typeof cropBreedingRecipes)[number];

export const CROP_POOL_MAP = "作物突变池";
export const CROP_BREEDING_MAP = "作物杂交";
export const CROP_HARVEST_MAP = "作物";
const poolRows = mutationPools.map(({ id, name, members }) => ({
  id, name, seeds: [...members].flatMap((crop) => cropsNhSeedForCrop(crop) ?? []),
}));
const harvestRows = cropHarvestEntries.flatMap(([id, [rounds, drops]]) => {
  const seed = cropsNhSeedForCrop(id);
  if (!seed) return [];
  const ground = cropGround.get(id);
  // Crops with no field mutation can still have soil requirements for growing.
  const soils = ground?.soils.length ? ground.soils : data.harvestSoilGroups[data.harvestSoilByCrop[id]];
  return [{
    id, seed, rounds, details: cropDetails[id],
    soils: (soils ?? []).flatMap((block) => blocks.get(block) ?? []),
    subsoils: (ground?.subsoils ?? []).flatMap((block) => blocks.get(block) ?? []),
    farmTier: farmSeedTier(id),
    farmSubsoils: farmSubsoil(id).map((block): IndexedResource =>
      blocks.get(block) ?? cropProduct(block) ?? { id: block, kind: "item", displayName: block, recipeCount: 0 }),
    drops: drops.flatMap(([item, count, weight]) => {
      const resource = cropProduct(item);
      return resource ? [{ resource, count, weight }] : [];
    }),
  }];
});
export type CropPoolRow = (typeof poolRows)[number];
export type CropHarvestRow = (typeof harvestRows)[number];

function cropQueryMatches(query: BrowserQuery, map: string, takes: IndexedResource[], makes: IndexedResource[], name = "") {
  if (!query.clauses.length && query.map !== map) return false;
  const inputs = new Set(query.clauses.filter((clause) => clause.role === "takes").map(lookupId));
  const outputs = new Set(query.clauses.filter((clause) => clause.role === "makes").map(lookupId));
  const search = query.query.trim().toLowerCase();
  return matches(inputs, query.takesOp, takes, new Set(takes.map(({ id }) => id)).size) &&
    matches(outputs, query.makesOp, makes, new Set(makes.map(({ id }) => id)).size) &&
    (!search || [name, ...[...takes, ...makes].flatMap(({ displayName, translatedName, id }) =>
      [displayName, translatedName, id])].some((value) => value && matchesPinyinSearch(value, search)));
}
export const findCropPools = (query: BrowserQuery) =>
  poolRows.filter(({ seeds, name }) => cropQueryMatches(query, CROP_POOL_MAP, seeds, seeds, name));
export const findCropHarvests = (query: BrowserQuery) =>
  harvestRows.filter(({ seed, soils, subsoils, drops }) =>
    cropQueryMatches(query, CROP_HARVEST_MAP, [seed, ...soils, ...subsoils], drops.map(({ resource }) => resource)));

function lookupId(resource: IndexedResource) {
  if (resource.kind !== "item") return "";
  return geneticCropSeedIndexId(resource.id) ?? indexedCropSeedId(resource) ?? resource.id;
}

function matches(ids: Set<string>, op: SideOp, resources: IndexedResource[], exactSize: number) {
  if (!ids.size) return true;
  const found = (id: string) => resources.some((resource) => resource.id === id);
  if (op === "any") return [...ids].some(found);
  return [...ids].every(found) && (op !== "only" || ids.size === exactSize);
}

export function findCropBreedingRecipes(query: BrowserQuery) {
  const inputs = new Set(query.clauses.filter((clause) => clause.role === "takes").map(lookupId));
  const outputs = new Set(query.clauses.filter((clause) => clause.role === "makes").map(lookupId));
  if (!inputs.size && !outputs.size && query.map !== CROP_BREEDING_MAP) return [];
  const search = query.query.trim().toLowerCase();
  return cropBreedingRecipes.filter((recipe) => {
    if (!matches(outputs, query.makesOp, [recipe.target], 1)) return false;
    const relevant = query.takesOp === "only" ? recipe.parents : [...recipe.parents, ...recipe.soils, ...recipe.subsoils];
    if (!matches(inputs, query.takesOp, relevant, new Set(recipe.parents.map((parent) => parent.id)).size)) return false;
    return !search || [recipe.target, ...recipe.parents].some((seed) =>
      [seed.displayName, seed.translatedName, seed.id].some((value) => value && matchesPinyinSearch(value, search)));
  });
}

export function findAlternateSeedRecipes(query: BrowserQuery, includeUnfiltered = false) {
  const inputIds = new Set(query.clauses.filter((clause) => clause.role === "takes").map((clause) =>
    clause.kind === "item" ? alternateSeedId(clause.id) : ""));
  const outputIds = new Set(query.clauses.filter((clause) => clause.role === "makes").map(lookupId));
  if (!includeUnfiltered && !inputIds.size && !outputIds.size) return [];
  const search = query.query.trim().toLowerCase();
  return alternateSeedRecipes.filter(({ input, output }) => {
    if (!matches(outputIds, query.makesOp, [output], 1)) return false;
    const takesMatch = (id: string) => id === input.id ||
      (input.id.endsWith("@32767") && id.split("@")[0] === input.id.split("@")[0]);
    if (inputIds.size && (query.takesOp === "any" ? ![...inputIds].some(takesMatch) :
      ![...inputIds].every(takesMatch) || (query.takesOp === "only" && inputIds.size !== 1))) return false;
    return !search || [input, output].some((item) =>
      [item.displayName, item.translatedName, item.id].some((name) => name && matchesPinyinSearch(name, search)));
  });
}
