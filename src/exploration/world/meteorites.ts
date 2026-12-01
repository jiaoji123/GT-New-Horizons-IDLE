import { putInto } from "../../factory/containers/chests/chest-transfer";
import type { Inventory, Stack } from "../../inventory/model";
import { chineseResourceName } from "../../localization/resource-names";
import { resourceLabel, type IndexedResource } from "../../items/types";
import { chunkKey, equippedGatheringTool, miningTool, randomAt, structureChestKey, type Chunk } from "./world";
import lootTables from "./meteorite-loot.json";

const regionBlocks = 707;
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

export function meteoriteSupplies(stoneCount: number, state: Record<string, number> = {}) {
  return {
    stone: Math.max(0, stoneCount - (state[meteoriteStone.id] ?? 0)),
    claimed: !!state[meteoriteChestKey],
    destroyed: !!state[destroyedKey],
  };
}

export function meteoriteAt(seed: number, chunk: Chunk) {
  const regionX = Math.floor(chunk.x * 16 / regionBlocks);
  const regionZ = Math.floor(chunk.z * 16 / regionBlocks);
  if (randomAt(seed, regionX, regionZ, 16200) >= 0.3) return;
  const x = regionX * regionBlocks + margin + Math.floor(randomAt(seed, regionX, regionZ, 16201) * candidateWidth);
  const z = regionZ * regionBlocks + margin + Math.floor(randomAt(seed, regionX, regionZ, 16202) * candidateWidth);
  if (Math.floor(x / 16) !== chunk.x || Math.floor(z / 16) !== chunk.z) return;
  const diameter = 8 + Math.floor(randomAt(seed, regionX, regionZ, 16203) * 9);
  const stoneCount = Math.round(Math.PI * diameter ** 3 / 6) - 1;
  return { id: "appliedenergistics2:meteorite", name: "AE2 陨石", x, z, stoneCount };
}

function weighted<T>(entries: readonly T[], weight: (entry: T) => number, random: () => number): T {
  const roll = Math.floor(random() * entries.reduce((sum, entry) => sum + weight(entry), 0));
  let cumulative = 0;
  // The installed AE2 build includes the cumulative boundary in the preceding entry.
  return entries.find((entry) => roll <= (cumulative += weight(entry)))!;
}

export function markMeteoriteChestMoved(state: Record<string, number>) {
  return { ...state, [destroyedKey]: 1, [meteoriteChestKey]: 1 };
}

export function meteoriteLoot(seed: number, chunk: Chunk): Stack[] {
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

export function collectMeteorite(bag: Inventory, chunk: Chunk, action: "break" | "mine") {
  const world = bag.expedition;
  const key = chunkKey(chunk);
  const chunkState = world?.chunks[key];
  const meteorite = world && meteoriteAt(world.seed, chunk);
  if (!world || !chunkState || !meteorite || chunkKey(world.position) !== key) return "请先前往陨石所在区块。";
  const { stone, claimed, destroyed } = meteoriteSupplies(meteorite.stoneCount, chunkState);
  const nextState = { ...chunkState };
  let structureChests = world.structureChests;
  let drops: Stack[];

  if (action === "mine") {
    if (!stone) return "这里的陨石已采完。";
    if (!meteoriteMiningPeriod(miningTool(equippedGatheringTool(world.gear, "pickaxe")))) return "需要采掘等级 3 或更高的镐。";
    drops = [{ resource: meteoriteStone, count: 1 }];
  } else {
    if (destroyed) return "此陨石箱已移走。";
    const chestKey = structureChestKey(chunk, "meteorite");
    const contents = structureChests?.[chestKey];
    drops = contents ? contents.filter((stack): stack is Stack => stack !== null) : claimed ? [] : meteoriteLoot(world.seed, chunk);
    drops.push({ resource: meteoriteChest, count: 1 });
    Object.assign(nextState, markMeteoriteChestMoved(chunkState));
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
  if (action === "mine") nextState[meteoriteStone.id] = (chunkState[meteoriteStone.id] ?? 0) + received[0].count;
  return {
    inventory: { ...bag, slots, expedition: { ...world, structureChests, chunks: { ...world.chunks, [key]: nextState } } },
    message: "已获得 " + received.map((drop) => resourceLabel(drop.resource) + " ×" + drop.count).join("、") + "。",
  };
}
