import { putInto } from "../factory/containers/chests/chest-transfer";
import { ORE_FINDER_WAND } from "../items/ore-finder";
import type { Inventory, Stack } from "../inventory/model";
import { chineseResourceName } from "../localization/resource-names";
import data from "./world/overworld-ores.json";
import { chunkVeinOres } from "./world/overworld-ores";
import { chunkKey, MAP_MARKER_RADIUS, toolSlots, validChunk, type Expedition } from "./world/world";

const rawPrefix = "gregtech:gt.metaitem.03@";
const ores = [...data.veins.flatMap(({ ores }) => ores), ...data.smallOres.map(({ ore }) => ore)];
const rawOres = new Set(ores.map(({ id }) => id));
const oreNames = new Map(ores.map(({ id, name }) => [name.replace(/^粗/, ""), id]));
const vanillaOres: Record<string, number> = {
  "minecraft:iron_ore": 32, "minecraft:gold_ore": 86, "minecraft:diamond_ore": 500,
  "minecraft:emerald_ore": 501, "minecraft:coal_ore": 535, "minecraft:redstone_ore": 810,
  "minecraft:lapis_ore": 526, "minecraft:quartz_ore": 522,
};

export function oreSampleTarget(id: string): string | undefined {
  id = id.replace(/@0$/, "");
  if (rawOres.has(id)) return id;
  const meta = /^gregtech:gt\.blockores\d*@([0-9]+)$/.exec(id)?.[1];
  const material = meta === undefined ? vanillaOres[id] : Number(meta) % 1000;
  if (material !== undefined) {
    const target = rawPrefix + (5000 + material);
    if (rawOres.has(target)) return target;
  }
  const name = chineseResourceName({ kind: "item", id });
  if (name) return oreNames.get(name.replace(/^粗/, ""));
}

function wandTag(wand: Stack) {
  try {
    const tag: unknown = JSON.parse(wand.resource.nbt ?? "{}");
    if (tag && typeof tag === "object" && !Array.isArray(tag)) return tag as Record<string, unknown>;
  } catch { /* Unrecognized tags are left intact. */ }
}

export function oreFinderSample(wand: Stack | null | undefined): Stack | undefined {
  if (wand?.resource.id !== ORE_FINDER_WAND) return;
  const sample = wandTag(wand)?.fzgtnhOreSample;
  if (!sample || typeof sample !== "object") return;
  const { id, nbt } = sample as { id?: unknown; nbt?: unknown };
  if (typeof id !== "string" || !oreSampleTarget(id) || (nbt !== undefined && typeof nbt !== "string")) return;
  return { resource: { id, kind: "item", recipeCount: 0, nbt }, count: 1 };
}

export function configureOreFinder(bag: Inventory, slot: number | null): Inventory | undefined {
  const wand = bag.held;
  if (wand?.resource.kind !== "item" || wand.resource.id !== ORE_FINDER_WAND) return;
  const tag = wandTag(wand);
  if (!tag) return;
  const old = oreFinderSample(wand);
  const source = slot === null ? null : bag.slots[slot];
  if (slot === null ? !old : !source || source.resource.kind !== "item" || !oreSampleTarget(source.resource.id)) return;

  let slots = bag.slots.slice();
  if (slot !== null && source) slots[slot] = source.count === 1 ? null : { ...source, count: source.count - 1 };
  const refunds = [old, wand.count > 1 ? { ...wand, count: wand.count - 1 } : undefined];
  for (const refund of refunds) {
    if (!refund) continue;
    const result = putInto(slots, refund);
    if (result.rest) return;
    slots = result.slots;
  }
  if (source) tag.fzgtnhOreSample = { id: source.resource.id, nbt: source.resource.nbt };
  else delete tag.fzgtnhOreSample;
  const nbt = Object.keys(tag).length ? JSON.stringify(tag) : undefined;
  if (nbt && nbt.length > 65536) return;
  return { ...bag, slots, held: { ...wand, count: 1, resource: { ...wand.resource, nbt } } };
}

export function oreFinderMarkers(world: Expedition) {
  const targets = new Set(toolSlots.flatMap((slot) => {
    const sample = oreFinderSample(world.gear[slot]);
    const target = sample && oreSampleTarget(sample.resource.id);
    return target ? [target] : [];
  }));
  const markers: { chunk: Expedition["position"]; all: boolean }[] = [];
  if (!targets.size) return markers;
  const { x, z } = world.position;
  const radius = MAP_MARKER_RADIUS;
  for (let dz = -radius; dz <= radius; dz++) for (let dx = -radius; dx <= radius; dx++) {
    const chunk = { x: x + dx, z: z + dz };
    if (!validChunk(chunk)) continue;
    const matches = new Set(chunkVeinOres(world, chunk).filter((ore) => ore.remaining > 0 && targets.has(ore.id)).map((ore) => ore.id));
    if (matches.size) markers.push({ chunk, all: matches.size > 1 && matches.size === targets.size });
  }
  return markers;
}
