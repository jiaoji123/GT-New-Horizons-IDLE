import { putInto } from "../../factory/containers/chests/chest-transfer";
import type { Inventory, Stack } from "../../inventory/model";
import { chineseResourceName } from "../../localization/resource-names";
import { resourceLabel, type IndexedResource } from "../../items/types";
import { chunkKey, equippedGatheringTool, miningTool, randomAt, structureChestKey, type Chunk, type Expedition } from "./world";
import { structureInstanceCount, structureInstanceKey } from "./resource-multipliers";
import lootTables from "./meteorite-loot.json";

export const meteoriteRegionBlocks = 707;
const regionBlocks = meteoriteRegionBlocks;
export const meteoriteMiningTier = 3;

export function meteoriteMiningPeriod(tool: ReturnType<typeof miningTool>) {
  if (!tool || tool.tier < meteoriteMiningTier || !Number.isFinite(tool.speed) || tool.speed <= 0) return;
  const tierBonus = 1 + (tool.tier - meteoriteMiningTier) * 0.25;
  return Math.max(100, 12_000 / (tool.speed * tierBonus));
}
const margin = Math.floor(regionBlocks / 10);
const candidateWidth = regionBlocks - 2 * margin;
const meteoriteChestKey = "appliedenergistics2:meteorite-chest";
const destroyedKey = "appliedenergistics2:meteorite-chest-destroyed";

function withChineseName(resource: IndexedResource): IndexedResource {
  return { ...resource, translatedName: chineseResourceName(resource) };
}

export const meteoriteStone = withChineseName(lootTables[0].find((entry) => entry.resource.id === "appliedenergistics2:tile.blockskystone")!.resource);
export const meteoriteChest = withChineseName({
  id: "appliedenergistics2:tile.blockskychest",
  kind: "item",
  displayName: "Sky Stone Chest",
  iconPath: "/datasets/gtnh/local-2.9.0-rc-2/textures/rendered/sky_stone_chest-79bf0cb22ec2.png",
  recipeCount: 2,
});

export function meteoriteSupplies(stoneCount: number, state: Record<string, number> = {}, instance = 0) {
  return {
    stone: Math.max(0, stoneCount - (state[structureInstanceKey(meteoriteStone.id, instance)] ?? 0)),
    claimed: !!state[structureInstanceKey(meteoriteChestKey, instance)],
    destroyed: !!state[structureInstanceKey(destroyedKey, instance)],
  };
}

export function meteoriteForRegion(world: Expedition, regionX: number, regionZ: number) {
  if (world.dimension && world.dimension !== "overworld") return;
  const { seed } = world;
  if (randomAt(seed, regionX, regionZ, 16200) >= 0.3) return;
  const x = regionX * regionBlocks + margin + Math.floor(randomAt(seed, regionX, regionZ, 16201) * candidateWidth);
  const z = regionZ * regionBlocks + margin + Math.floor(randomAt(seed, regionX, regionZ, 16202) * candidateWidth);
  const chunk = { x: Math.floor(x / 16), z: Math.floor(z / 16) };
  const diameter = 8 + Math.floor(randomAt(seed, regionX, regionZ, 16203) * 9);
  const stoneCount = Math.round(Math.PI * diameter ** 3 / 6) - 1;
  const instances = structureInstanceCount(world, randomAt(seed, chunk.x, chunk.z, 16204));
  if (instances) return { id: "appliedenergistics2:meteorite", name: "AE2 陨石", x, z, stoneCount, instances, chunk };
}

export function meteoriteAt(world: Expedition, chunk: Chunk) {
  const meteorite = meteoriteForRegion(world, Math.floor(chunk.x * 16 / regionBlocks), Math.floor(chunk.z * 16 / regionBlocks));
  if (meteorite && meteorite.chunk.x === chunk.x && meteorite.chunk.z === chunk.z) {
    const { chunk: _center, ...info } = meteorite;
    return info;
  }
}

function weighted<T>(entries: readonly T[], weight: (entry: T) => number, random: () => number): T {
  const roll = Math.floor(random() * entries.reduce((sum, entry) => sum + weight(entry), 0));
  let cumulative = 0;
  // The installed AE2 build includes the cumulative boundary in the preceding entry.
  return entries.find((entry) => roll <= (cumulative += weight(entry)))!;
}

export function markMeteoriteChestMoved(state: Record<string, number>, instance = 0) {
  return { ...state, [structureInstanceKey(destroyedKey, instance)]: 1, [structureInstanceKey(meteoriteChestKey, instance)]: 1 };
}

export function meteoriteLoot(seed: number, chunk: Chunk, instance = 0): Stack[] {
  seed ^= Math.imul(instance, 0x9e3779b9);
  let salt = 16210;
  const random = () => randomAt(seed, chunk.x, chunk.z, salt++);
  const table = weighted(lootTables, (entries) => entries.reduce((sum, entry) => sum + entry.weight, 0), random);
  const groups = new Map<number, typeof table>();
  for (const entry of table) {
    if (entry.group === 1) continue;
    const group = groups.get(entry.group) ?? [];
    group.push(entry);
    groups.set(entry.group, group);
  }
  const templateRoll = randomAt(seed, chunk.x, chunk.z, 16230);
  const templateCount = templateRoll < 0.1 ? 4 : templateRoll < 0.6 ? 3 : 2;
  const templates = lootTables.flatMap((entries) => entries.filter((entry) => entry.group === 1));
  const drops: Stack[] = [];
  for (let index = 0; index < templateCount; index++) {
    const choice = Math.floor(randomAt(seed, chunk.x, chunk.z, 16231 + index) * templates.length);
    const [template] = templates.splice(choice, 1);
    drops.push({ resource: withChineseName(template.resource), count: 1 });
  }
  for (const entries of groups.values()) {
    const { resource, min, max } = entries.length === 1 ? entries[0] : weighted(entries, (entry) => entry.weight, random);
    const count = min + Math.floor(random() * (max - min + 1));
    if (count > 0) drops.push({ resource: withChineseName(resource), count });
  }
  return drops;
}

export function collectMeteorite(bag: Inventory, chunk: Chunk, action: "break" | "mine", instance = 0) {
  const world = bag.expedition;
  const key = chunkKey(chunk);
  const chunkState = world?.chunks[key];
  const meteorite = world && meteoriteAt(world, chunk);
  if (!world || !chunkState || !meteorite || instance >= meteorite.instances || chunkKey(world.position) !== key) return "请先前往陨石所在区块。";
  const { stone, claimed, destroyed } = meteoriteSupplies(meteorite.stoneCount, chunkState, instance);
  const nextState = { ...chunkState };
  let structureChests = world.structureChests;
  let drops: Stack[];

  if (action === "mine") {
    if (!stone) return "这里的陨石已采完。";
    if (!meteoriteMiningPeriod(miningTool(equippedGatheringTool(world.gear, "pickaxe")))) return "需要采掘等级 3 或更高的镐。";
    drops = [{ resource: meteoriteStone, count: 1 }];
  } else {
    if (destroyed) return "此陨石箱已移走。";
    const chestKey = structureChestKey(chunk, "meteorite", instance);
    const contents = structureChests?.[chestKey];
    drops = contents ? contents.filter((stack): stack is Stack => stack !== null) : claimed ? [] : meteoriteLoot(world.seed, chunk, instance);
    drops.push({ resource: meteoriteChest, count: 1 });
    Object.assign(nextState, markMeteoriteChestMoved(chunkState, instance));
    if (contents) {
      structureChests = { ...structureChests };
      delete structureChests[chestKey];
    }
  }

  let slots = bag.slots;
  const received: Stack[] = [];
  for (const drop of drops) {
    const added = putInto(slots, drop);
    const moved = drop.count - (added.rest?.count ?? 0);
    if (added.rest && (action !== "mine" || moved === 0)) return "背包空间不足。";
    slots = added.slots;
    received.push({ ...drop, count: moved });
  }
  const stoneKey = structureInstanceKey(meteoriteStone.id, instance);
  if (action === "mine") nextState[stoneKey] = (chunkState[stoneKey] ?? 0) + received[0].count;
  return {
    inventory: { ...bag, slots, expedition: { ...world, structureChests, chunks: { ...world.chunks, [key]: nextState } } },
    message: "已获得 " + received.map((drop) => resourceLabel(drop.resource) + " ×" + drop.count).join("、") + "。",
  };
}
