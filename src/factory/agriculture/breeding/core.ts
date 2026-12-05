import type { Inventory, Stack } from "../../../inventory/model";
import { putInto } from "../../containers/chests/chest-transfer";
import { cropForAlternateSeed } from "./alternate-seeds";
import { cropIdForIndexedSeed, cropsNhSeedForCrop, indexedCropSeedId } from "./seed-resources";
import { resourceLabel } from "../../../items/types";
import { rollCropHarvest } from "./harvest";
import { DARK_OAK_SAPLING, isBoneMeal, plainCrop, plainCropDrops, plainCropId, plainCropSoil, plainCropSupports } from "./plain-crops";
import { breedingRows, cropDetails, cropGround, matchingBlock, mutationPools, possibleCrosses } from "./mutation-data";

const crops = {
  wheat: "cropsnh:wheat",
  bluet: "cropsnh:azureBluet",
  barley: "cropsnh:barley",
  flax: "cropsnh:flax",
} as const;
const legacySpecies = new Map<string, string>(Object.entries(crops));
const speciesForCrop = new Map(Object.entries(crops).map(([species, crop]): [string, string] => [crop, species]));
type Species = string;
type Stats = [number, number, number];
type Seed = { species: Species; stats: Stats; age: number; plain?: Stack["resource"] };
type Plot = { soil: boolean; soilBlock?: Stack["resource"]; tilled?: boolean; subsoil?: Stack["resource"]; sticks: 0 | 1 | 2; fertilizer: number; seed?: Seed };
export const BREEDING_LAYERS = ["crop", "soil", "subsoil"] as const;
export type BreedingLayer = typeof BREEDING_LAYERS[number];
export type BreedingField = { plots: Plot[]; elapsed: number; rng: number; width?: number; height?: number; collapsed?: boolean };
export const breedingDimensions = (field: BreedingField) => ({ width: field.width ?? 3, height: field.height ?? 3 });
export const MAX_BREEDING_SIZE = 11;
export const validBreedingSize = (value: number) => Number.isInteger(value) && value >= 1 && value <= MAX_BREEDING_SIZE;
const soilIcons = new Map([
  ["minecraft:dirt", "dirt-c4c80f0847ee.png"],
  ["minecraft:dirt@1", "dirt-4d40f5890be0.png"],
  ["minecraft:dirt@2", "podzol-a55f020a61c4.png"],
  ["minecraft:farmland", "farmland-2fb0dde3b447.png"],
  ["minecraft:cobblestone", "cobblestone-1712976ff384.png"],
  ["minecraft:sand", "sand-4c6fee7fee56.png"],
  ["minecraft:sand@1", "red_sand-c9e0330ec6d4.png"],
  ["minecraft:soul_sand", "soul_sand-8e41de0a6f39.png"],
]);
const itemArt = (file: string) => `/datasets/gtnh/local-2.9.0-rc-2/textures/rendered/${file}`;
const soilId = (id: string) => id.replace(/@(?:0|32767)$/, "");
const breedingSoils = [...new Set(breedingRows.flatMap(([, , soils]) => soils))];
const supportedSoil = (id: string) => soilIcons.has(soilId(id)) || matchingBlock(breedingSoils, id) || plainCropSoil(id);
const legacySoil: Stack["resource"] = { kind: "item", id: "minecraft:dirt", displayName: "泥土", recipeCount: 0 };
const farmland: Stack["resource"] = { kind: "item", id: "minecraft:farmland", displayName: "耕地", recipeCount: 0 };
const cropSticks: Stack["resource"] = {
  kind: "item", id: "cropsnh:cropsticks", displayName: "作物架", recipeCount: 0,
  iconPath: itemArt("crop_sticks-9bd748b35919.png"),
};
const isItem = (resource: Stack["resource"]) => resource?.kind === "item" && typeof resource.id === "string" && !!resource.id;
const placedSoil = (plot: Plot) => plot.soilBlock ?? (plot.soil ? legacySoil : undefined);
const tillableDirt = ["minecraft:dirt", "minecraft:dirt@1", "chisel:dirt@32767"];
const isTillableDirt = (id: string) => id === "minecraft:dirt@32767" ||
  matchingBlock(tillableDirt, id);
function canTill(plot: Plot) {
  if (plot.tilled || !plot.soil || !isTillableDirt(placedSoil(plot)!.id)) return false;
  if (plot.seed?.plain) return plainCropSupports(plot.seed.plain.id, farmland.id);
  const ground = plot.seed && cropGround.get(cropOf(plot.seed));
  return !ground || matchingBlock(ground.soils, farmland.id);
}
export function tillBreedingField(field: BreedingField) {
  if (!field.plots.some(canTill)) return;
  return { ...field, plots: field.plots.map((plot) => canTill(plot) ? { ...plot, tilled: true } : plot) };
}

export function plotSoil(plot: Plot, forRemoval = false) {
  const visible = plot.tilled ? farmland : placedSoil(plot);
  const soil = forRemoval && visible && soilId(visible.id) === farmland.id
    ? (plot.tilled ? placedSoil(plot) : legacySoil) : visible;
  if (!soil || soil.iconPath) return soil;
  const file = soilIcons.get(soilId(soil.id));
  return file ? { ...soil, iconPath: itemArt(file) } : soil;
}

export function harvestBreedingField(field: BreedingField, inventory: Inventory) {
  if (!field.plots.some((plot) => plot.seed?.age === 1)) return;
  let rng = field.rng;
  let slots = inventory.slots;
  let overflow: Inventory["slots"] = [];
  const random = () => {
    rng = nextBreedingRandom(rng);
    return rng / 0x100000000;
  };
  const harvested = new Set<number>();
  const plots = field.plots.map((plot, index): Plot => {
    const seed = plot.seed;
    if (!seed) return plot;
    const group = matureGroup(field, index);
    if (!group) return plot;
    const rewards = harvested.has(index) ? [] : seedDrops(seed, random);
    for (const cell of group) harvested.add(cell);
    for (const reward of rewards) {
      const result = putInto(slots, reward);
      slots = result.slots;
      if (result.rest) {
        const needed = Math.ceil(result.rest.count / 64);
        const reserved = [...overflow, ...Array<null>(needed).fill(null)];
        overflow = putInto(reserved, result.rest).slots.filter(Boolean);
      }
    }
    return { ...plot, seed: { ...seed, age: 0 } };
  });
  if (!harvested.size) return;
  return { field: { ...field, plots, rng }, inventory: { ...inventory, slots },
    overflow: overflow.filter((stack): stack is Stack => stack !== null) };
}
const newPlot = (): Plot => ({ soil: false, sticks: 0, fertilizer: 0 });
const nextBreedingRandom = (rng: number) => (Math.imul(rng, 1664525) + 1013904223) >>> 0;

function seedDrops(seed: Seed, random: () => number) {
  return seed.plain ? plainCropDrops(seed.plain.id, random) : rollCropHarvest(cropSpeciesId(seed), seed.stats[1], random);
}

/** Dark oak uses non-overlapping 2×2 footprints, found in row order. */
function plantingGroup(field: BreedingField, index: number): number[] | undefined {
  const isDarkOak = (cell: number) => {
    const plot = field.plots[cell];
    const plant = plot?.seed?.plain;
    return plant && plainCropId(plant.id) === DARK_OAK_SAPLING && plainCropSupports(plant.id, plotSoil(plot)?.id);
  };
  const plant = field.plots[index].seed?.plain;
  if (!plant || plainCropId(plant.id) !== DARK_OAK_SAPLING) return [index];
  const { width, height } = breedingDimensions(field);
  const used = new Set<number>();
  for (let y = 0; y < height - 1; y++) for (let x = 0; x < width - 1; x++) {
    const cell = y * width + x;
    const group = [cell, cell + 1, cell + width, cell + width + 1];
    if (!group.every((member) => !used.has(member) && isDarkOak(member))) continue;
    if (group.includes(index)) return group;
    for (const member of group) used.add(member);
  }
}

function matureGroup(field: BreedingField, index: number) {
  if (field.plots[index].seed?.age !== 1) return;
  const group = plantingGroup(field, index);
  return group?.every((cell) => field.plots[cell].seed?.age === 1) ? group : undefined;
}
export function createBreedingField(): BreedingField {
  const random = crypto.getRandomValues(new Uint32Array(1))[0];
  return { plots: Array.from({ length: 9 }, newPlot), elapsed: 0, rng: random, width: 3, height: 3 };
}
const speciesExists = (value: unknown): value is Species => typeof value === "string" &&
  (legacySpecies.has(value) || !!cropsNhSeedForCrop(value));
const validStats = (value: unknown): value is Stats => Array.isArray(value) && value.length === 3 &&
  value.every((n) => Number.isInteger(n) && n >= 1 && n <= 31);
export function validBreedingField(value: unknown): value is BreedingField {
  if (!value || typeof value !== "object") return false;
  const field = value as BreedingField;
  const { width, height } = breedingDimensions(field);
  return validBreedingSize(width) && validBreedingSize(height) &&
    (field.collapsed === undefined || typeof field.collapsed === "boolean") &&
    Number.isInteger(field.rng) && field.rng >= 0 && field.rng <= 0xffffffff &&
    Number.isFinite(field.elapsed) && field.elapsed >= 0 && field.elapsed < 12.8 &&
    Array.isArray(field.plots) && field.plots.length === width * height && field.plots.every((p) =>
      p && typeof p.soil === "boolean" && [0, 1, 2].includes(p.sticks) &&
      (!p.sticks || p.soil) &&
      (p.soilBlock === undefined || (p.soil && isItem(p.soilBlock) && supportedSoil(p.soilBlock.id))) &&
      (p.tilled === undefined || (p.tilled === true && p.soil && isTillableDirt(placedSoil(p)!.id))) &&
      (p.subsoil === undefined || isItem(p.subsoil)) &&
      Number.isInteger(p.fertilizer) && p.fertilizer >= 0 && p.fertilizer <= 100 &&
      (p.seed === undefined || (!!p.seed && p.soil &&
        (p.seed.plain === undefined ? p.sticks > 0 && speciesExists(p.seed.species)
          : p.sticks === 0 && isItem(p.seed.plain) && !!plainCrop(p.seed.plain.id) && p.seed.species === plainCropId(p.seed.plain.id)) &&
        validStats(p.seed.stats) && Number.isFinite(p.seed.age) && p.seed.age >= 0 && p.seed.age <= 1)));
}

export function resizeBreedingField(field: BreedingField, width: number, height: number) {
  if (!validBreedingSize(width) || !validBreedingSize(height)) return;
  const before = breedingDimensions(field);
  if (field.plots.some((plot, i) => (i % before.width >= width || Math.floor(i / before.width) >= height) &&
    (plot.soil || plot.subsoil || plot.sticks || plot.seed || plot.fertilizer))) return;
  const plots = Array.from({ length: width * height }, (_, i) => {
    const x = i % width;
    const y = Math.floor(i / width);
    return x < before.width && y < before.height ? field.plots[y * before.width + x] : newPlot();
  });
  return { ...field, width, height, plots };
}

export const cropSpeciesId = (seed: Seed) => legacySpecies.get(seed.species) ?? seed.species;
export const cropSeedArt = (seed: Seed) => seed.plain ?? cropsNhSeedForCrop(cropSpeciesId(seed));
export function cropName(seed: Seed) {
  const resource = cropSeedArt(seed);
  return resource ? resourceLabel(resource).replace(/(?:种子| Seeds?)$/i, "") : seed.species;
}
export const CROP_SEED_PREFIX = "fzgtnh:crop-seed/";

function seedFromId(id: string): Seed | undefined {
  const genetics = /^fzgtnh:crop-seed\/([a-zA-Z0-9:_]+)\/(\d+)-(\d+)-(\d+)$/.exec(id);
  if (genetics && speciesExists(genetics[1])) {
    const stats = genetics.slice(2).map(Number);
    if (validStats(stats)) return { species: genetics[1], stats, age: 0 };
  }
}

export function cropSeedResource(id: string) {
  const seed = seedFromId(id);
  return seed ? toStack(seed).resource : undefined;
}

export function geneticCropSeedIndexId(id: string) {
  const seed = seedFromId(id);
  return seed && cropSeedArt(seed)?.id;
}

export function debugCropSeed(resource: Stack["resource"]) {
  if (resource.kind !== "item") return resource;
  const existing = seedFromId(resource.id);
  const crop = cropIdForIndexedSeed(indexedCropSeedId(resource) ?? resource.id);
  const species = existing?.species ?? (crop && (speciesForCrop.get(crop) ?? crop));
  return species ? toStack({ species, stats: [31, 31, 31], age: 0 }).resource : resource;
}

function fromHand(held: Stack): Seed | undefined {
  if (held.resource.kind !== "item") return;
  const id = held.resource.id.replace(/@0$/, "");
  const geneticSeed = seedFromId(id);
  if (geneticSeed) return geneticSeed;
  const crop = cropIdForIndexedSeed(indexedCropSeedId(held.resource) ?? id) ?? cropForAlternateSeed(id);
  if (crop) return { species: speciesForCrop.get(crop) ?? crop, stats: [1, 1, 1], age: 0 };
}
export function industrialSeed(stack: Stack) {
  if (stack.resource.kind !== "item") return;
  const id = stack.resource.id;
  const indexed = cropIdForIndexedSeed(indexedCropSeedId(stack.resource) ?? id);
  const seed = seedFromId(id) ?? (indexed ? fromHand(stack) : undefined);
  return seed && { crop: cropSpeciesId(seed), stats: seed.stats, stack: { ...toStack(seed), count: stack.count } };
}
function toStack(seed: Seed): Stack {
  if (seed.plain) return { resource: seed.plain, count: 1 };
  const indexed = cropSeedArt(seed);
  const label = `${cropName(seed)}种子 [${seed.stats.join("/")}]`;
  return { count: 1, resource: {
    ...indexed,
    kind: "item", id: `${CROP_SEED_PREFIX}${seed.species}/${seed.stats.join("-")}`,
    displayName: label, translatedName: label, recipeCount: 0,
  } };
}

export function clickBreedingPlot(field: BreedingField, index: number, bag: Inventory, remove = false,
  layer: BreedingLayer = "crop", allowSwap = true) {
  if (!BREEDING_LAYERS.includes(layer) || !Number.isInteger(index) || index < 0 || index >= field.plots.length) return;
  const plot = field.plots[index];
  const held = bag.held;
  if (layer === "crop" && !remove && !plot.soil && held && isItem(held.resource) && supportedSoil(held.resource.id))
    layer = "soil";
  let slots = bag.slots;
  let rng = field.rng;
  let next: Plot;
  let nextHeld: Stack | null;
  let displaced: Stack | undefined;
  let harvested: Seed | undefined;
  let linked: Plot[] | undefined;
  if (layer !== "crop") {
    const block = layer === "soil" ? plotSoil(plot, true) : plot.subsoil;
    if (layer === "soil" && plot.seed) return;
    if (held) {
      if (remove || (block && (!allowSwap || (layer === "soil" ? plotSoil(plot)?.id : block.id) === held.resource.id)) || !isItem(held.resource) ||
        (layer === "soil" && !supportedSoil(held.resource.id))) return;
      next = layer === "soil" ? { ...plot, soil: true, soilBlock: held.resource, tilled: undefined } : { ...plot, subsoil: held.resource };
      nextHeld = held.count > 1 ? { ...held, count: held.count - 1 } : null;
      if (block) displaced = { count: 1, resource: block };
    } else {
      if (!block) return;
      if (layer === "soil" && plot.sticks) {
        // Return the whole rack before removing its supporting block.
        const returned = putInto(slots, { count: plot.sticks, resource: cropSticks });
        if (returned.rest) return;
        slots = returned.slots;
      }
      next = layer === "soil" ? { ...plot, soil: false, soilBlock: undefined, tilled: undefined, sticks: 0, fertilizer: 0 } : { ...plot, subsoil: undefined };
      nextHeld = { count: 1, resource: block };
    }
  } else if (plot.seed && (remove || !held) && matureGroup(field, index)) {
    const seed = plot.seed;
    harvested = seed;
    next = { ...plot, seed: remove ? { ...seed, age: 0 } : undefined };
    nextHeld = remove ? held : toStack(seed);
  } else if (remove) {
    if (held || plot.seed || !plot.sticks) return;
    nextHeld = { count: plot.sticks, resource: cropSticks };
    next = { ...plot, sticks: 0, fertilizer: 0 };
  } else if (held) {
    if (held.resource.kind !== "item") return;
    const id = held.resource.id.replace(/@0$/, "");
    const seed = plot.sticks ? fromHand(held) : plainCropSupports(id, plotSoil(plot)?.id)
      ? { species: plainCropId(id), stats: [1, 1, 1] as Stats, age: 0, plain: held.resource } : undefined;
    if (plot.soil && !plot.seed && plot.sticks < 2 && id === "cropsnh:cropsticks")
      next = { ...plot, sticks: plot.sticks === 0 ? 1 : 2 };
    else if (plot.soil && !plot.seed && seed)
      next = { ...plot, sticks: seed.plain ? 0 : 1, seed };
    else if (plot.seed?.plain && isBoneMeal(id) && plot.seed.age < 1 && plainCropSupports(plot.seed.plain.id, plotSoil(plot)?.id)) {
      const group = plantingGroup(field, index);
      if (!group) return;
      rng = nextBreedingRandom(rng);
      const roll = rng / 0x100000000;
      const base = Math.min(...group.map((cell) => field.plots[cell].seed!.age));
      const age = Math.min(1, base + (roll < 0.6 ? 0.33 : roll < 0.9 ? 0.66 : 1));
      linked = field.plots.slice();
      for (const cell of group) linked[cell] = { ...linked[cell], seed: { ...linked[cell].seed!, age } };
      next = linked[index];
    }
    else if (allowSwap && plot.seed && seed) {
      displaced = toStack(plot.seed);
      if (displaced.resource.id === toStack(seed).resource.id) return;
      if (matureGroup(field, index)) harvested = plot.seed;
      next = { ...plot, seed };
    }
    else if (plot.seed && !plot.seed.plain && plot.fertilizer < 100 && id === "cropsnh:fertilizer")
      next = { ...plot, fertilizer: Math.min(100, plot.fertilizer + 50) };
    else return;
    nextHeld = held.count > 1 ? { ...held, count: held.count - 1 } : null;
  } else {
    if (!plot.seed) return;
    nextHeld = toStack(plot.seed);
    next = { ...plot, seed: undefined };
  }
  if (harvested) {
    const group = plantingGroup(field, index);
    if (!group || !group.every((cell) => field.plots[cell].seed?.age === 1)) return;
    if (group.length > 1) {
      linked = field.plots.slice();
      for (const cell of group) linked[cell] = { ...linked[cell], seed: { ...linked[cell].seed!, age: 0 } };
    }
    const rewards = seedDrops(harvested, () => {
      rng = nextBreedingRandom(rng);
      return rng / 0x100000000;
    });
    // Commit the plot and random state only after the complete harvest fits.
    for (const reward of rewards) {
      const result = putInto(slots, reward);
      if (result.rest) return;
      slots = result.slots;
    }
  }
  if (displaced) {
    if (nextHeld) {
      // Put away the unused part of the stack before returning the old item to the cursor.
      const stored = putInto(slots, nextHeld);
      if (stored.rest) return;
      slots = stored.slots;
    }
    nextHeld = displaced;
  }
  const plots = linked ?? field.plots.slice();
  plots[index] = next;
  return { field: { ...field, plots, rng }, inventory: { ...bag, slots, held: nextHeld } };
}

export function discardBreedingSeeds(field: BreedingField, indexes: readonly number[]) {
  if (indexes.length > field.plots.length || indexes.some((index) =>
    !Number.isInteger(index) || index < 0 || index >= field.plots.length)) return;
  const selected = new Set(indexes);
  if (!indexes.some((index) => field.plots[index].seed)) return;
  return { ...field, plots: field.plots.map((plot, index) =>
    selected.has(index) && plot.seed ? { ...plot, seed: undefined } : plot) };
}

export function fillBreedingPlots(field: BreedingField, indexes: readonly number[], inventory: Inventory, layer: BreedingLayer, itemId: string) {
  if (inventory.held?.resource.id !== itemId || indexes.length > field.plots.length ||
    !indexes.every((index) => Number.isInteger(index) && index >= 0 && index < field.plots.length)) return;
  let result = { field, inventory };
  for (const index of new Set(indexes)) {
    // The last placement can empty the hand; the next cell must never become a harvest.
    if (result.inventory.held?.resource.id !== itemId) break;
    result = clickBreedingPlot(result.field, index, result.inventory, false, layer, indexes.length === 1) ?? result;
  }
  if (result.field !== field) return result;
}

function reclaimablePlot(plot: Plot | undefined, layer: BreedingLayer) {
  if (!plot) return;
  if (layer === "crop") return plot.seed ? toStack(plot.seed) : plot.sticks ? { resource: cropSticks, count: plot.sticks } : undefined;
  const resource = layer === "soil" ? (!plot.seed ? plotSoil(plot, true) : undefined) :
    layer === "subsoil" ? plot.subsoil : undefined;
  return resource ? { resource, count: 1 } : undefined;
}

export const breedingReclaimId = (field: BreedingField, index: number, layer: BreedingLayer) =>
  reclaimablePlot(field.plots[index], layer)?.resource.id;

export function reclaimBreedingPlots(field: BreedingField, indexes: readonly number[], inventory: Inventory, layer: BreedingLayer, itemId: string) {
  if (inventory.held || indexes.length < 2 || indexes.length > field.plots.length ||
    indexes.some((index) => !Number.isInteger(index) || index < 0 || index >= field.plots.length) ||
    breedingReclaimId(field, indexes[0], layer) !== itemId) return;
  let result = { field, inventory };
  for (const index of new Set(indexes)) {
    const plot = result.field.plots[index];
    const piece = reclaimablePlot(plot, layer);
    const held = result.inventory.held;
    if (!piece || piece.resource.id !== itemId || (held?.count ?? 0) + piece.count > 64) continue;
    const next = clickBreedingPlot(result.field, index, { ...result.inventory, held: null }, layer === "crop" && !plot.seed, layer);
    if (!next?.inventory.held || next.inventory.held.resource.id !== itemId) continue;
    result = { field: next.field, inventory: { ...next.inventory,
      held: { ...next.inventory.held, count: (held?.count ?? 0) + next.inventory.held.count } } };
    if (result.inventory.held?.count === 64) break;
  }
  if (result.field !== field) return result;
}

function neighbours(plots: Plot[], index: number, width: number) {
  const x = index % width;
  return [x ? index - 1 : -1, x < width - 1 ? index + 1 : -1, index - width, index + width]
    .map((i) => plots[i]).filter((p) => p?.seed && !p.seed.plain);
}

const cropOf = (seed: Seed) => legacySpecies.get(seed.species) ?? seed.species;
const CROP_GROWTH_CHECK_SECONDS = 256 / 20;
function supportsCrop(plot: Plot, crop: string) {
  const ground = cropGround.get(crop);
  return !ground || (matchingBlock(ground.soils, plotSoil(plot)?.id) &&
    (!ground.subsoils.length || matchingBlock(ground.subsoils, plot.subsoil?.id)));
}

export function stepBreedingField(field: BreedingField, seconds: number): BreedingField {
  if (!(seconds > 0) || !field.plots.some((plot) => plot.seed)) return field;
  let rng = field.rng;
  const roll = (n: number) => {
    rng = nextBreedingRandom(rng);
    return Math.floor((rng / 4294967296) * n);
  };
  const elapsed = field.elapsed + seconds;
  const advanced = field.plots.map((p, index) => {
    const seed = p.seed;
    if (!seed) return p;
    if (seed.plain) {
      const crop = plainCrop(seed.plain.id);
      if (!crop || !plainCropSupports(seed.plain.id, plotSoil(p)?.id)) return p;
      const group = plantingGroup(field, index);
      if (!group) return p;
      const age = Math.min(1, Math.min(...group.map((cell) => field.plots[cell].seed!.age)) + seconds / crop.seconds);
      return age === seed.age ? p : { ...p, seed: { ...seed, age } };
    }
    return seed.age < 1 && supportsCrop(p, cropOf(seed))
      ? { ...p, seed: { ...seed, age: Math.min(1, seed.age + seconds * (1 + (seed.stats[0] - 1) / 30) / 32) } } : p;
  });
  let plots = advanced;
  const { width } = breedingDimensions(field);
  for (let scan = 0; scan < Math.min(20, Math.floor(elapsed / CROP_GROWTH_CHECK_SECONDS)); scan++) {
    const previous = plots;
    plots = previous.map((p, index) => {
      if (p.seed || p.sticks !== 2 || !p.soil || roll(3)) return p;
      let parents = neighbours(previous, index, width);
      if (!parents.length) return p;
      let crop: string | undefined;
      // CropsNH tries propagating a parent before looking up crosses and shared pools.
      if (roll(2) === 0) {
        const eligible = parents.filter(({ seed }) => {
          const threshold = cropDetails[cropOf(seed!)]?.[4] ?? 0.8;
          return threshold >= 0 && seed!.age >= threshold;
        });
        if (eligible.length) {
          crop = cropOf(eligible[roll(eligible.length)].seed!);
          parents = eligible.filter(({ seed }) => cropOf(seed!) === crop);
        }
      }
      if (!crop) {
        parents = parents.filter(({ seed }) => {
          const threshold = cropDetails[cropOf(seed!)]?.[3] ?? 0.8;
          return threshold >= 0 && seed!.age >= threshold;
        });
        if (parents.length < 2) return p;
        const crops = parents.map(({ seed }) => cropOf(seed!));
        const distinct = new Set(crops);
        const crosses = distinct.size >= 2 ? possibleCrosses(distinct) : [];
        const cross = crosses.length ? crosses[roll(crosses.length)] : undefined;
        if (cross) {
          crop = cross[0];
          parents = parents.filter(({ seed }) => cross[1].includes(cropOf(seed!)));
        } else {
          const pools = mutationPools.filter(({ members }) => crops.filter((id) => members.has(id)).length >= 2);
          if (!pools.length) return p;
          const { members } = pools[roll(pools.length)];
          crop = [...members][roll(members.size)];
          parents = parents.filter(({ seed }) => members.has(cropOf(seed!)));
        }
      }
      if (!supportsCrop(p, crop)) return p;
      const species = speciesForCrop.get(crop) ?? crop;
      const fertilized = parents.every((parent) => parent.fertilizer > 0);
      const stat = (i: number) => {
        const inheritance = Math.floor(parents.reduce((sum, parent) => sum + parent.seed!.stats[i], 0) / parents.length);
        const variation = roll(7) - 2;
        return Math.max(1, Math.min(31, inheritance + (fertilized ? Math.max(0, variation) : variation)));
      };
      return { ...p, sticks: 1, seed: { species, stats: [stat(0), stat(1), stat(2)], age: 0 } };
    });
  }
  return { ...field, plots, elapsed: elapsed % CROP_GROWTH_CHECK_SECONDS, rng };
}
