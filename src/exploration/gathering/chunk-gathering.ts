import { isSpaceDimension } from "../world/world";
import { twilightGatherables, twilightTrees } from "./twilight-gathering";
import { netherGatherables, netherTrees } from "./nether-gathering";
import { chunkBiome, chunkKey, randomAt, type Chunk, type Expedition } from "../world/world";
import { scaledResourceCount } from "../world/resource-multipliers";

import { thaumcraftPlants, thaumcraftTrees } from "./thaumcraft-plants";
import { modPlants, naturaTrees } from "./mod-plant-gathering";
import { RUBBER_LOG, RUBBER_LOGS_PER_TREE, RUBBER_SAPLING, RUBBER_TAPS_KEY } from "./rubber";

type GatherTool = "pickaxe" | "shears";
export type GatherablePlant = {
  item: string;
  producePerPlant: number;
  wood?: { sapling: string; leaves: string; logs: number };
};

export type ResourceRule = {
  id: string;
  name: string;
  min: number;
  max: number;
  tool?: GatherTool;
  shovel?: "faster" | "for-drop";
  bucket?: boolean;
  tier?: number;
  drop?: string;
  count?: number;
  pool?: readonly string[];
  extra?: string;
  action?: string;
  unit?: string;
  plant?: GatherablePlant;
  stalks?: readonly number[];
};

const oak = { id: "minecraft:log", name: "橡木", min: 0, max: 72 };
const spruce = { ...oak, id: "minecraft:log@1", name: "云杉木" };
const birch = { ...oak, id: "minecraft:log@2", name: "白桦木" };
const jungle = { ...oak, id: "minecraft:log@3", name: "丛林木", max: 144 };
const acacia = { ...oak, id: "minecraft:log2", name: "金合欢木", max: 30 };
const palm = { ...oak, id: "biomesoplenty:logs2@3", name: "棕榈木", max: 54 };
const redwood = { ...oak, id: "biomesoplenty:logs3", name: "红杉木", max: 210 };
const trees: Readonly<Record<string, { sapling: string; leaves: string; logs: number; apples?: boolean }>> = {
  ...thaumcraftTrees,
  ...netherTrees,
  ...twilightTrees,
  [RUBBER_LOG]: { sapling: RUBBER_SAPLING, leaves: "ic2:blockrubleaves", logs: RUBBER_LOGS_PER_TREE },
  ...Object.fromEntries(naturaTrees.map((tree) => [tree.id, tree])),
  [oak.id]: { sapling: "minecraft:sapling", leaves: "minecraft:leaves", logs: 5, apples: true },
  [spruce.id]: { sapling: "minecraft:sapling@1", leaves: "minecraft:leaves@1", logs: 7 },
  [birch.id]: { sapling: "minecraft:sapling@2", leaves: "minecraft:leaves@2", logs: 6 },
  [jungle.id]: { sapling: "minecraft:sapling@3", leaves: "minecraft:leaves@3", logs: 9 },
  [acacia.id]: { sapling: "minecraft:sapling@4", leaves: "minecraft:leaves2", logs: 6 },
  [palm.id]: { sapling: "biomesoplenty:colorizedsaplings@2", leaves: "biomesoplenty:colorizedleaves1@2", logs: 6 },
  [redwood.id]: { sapling: "biomesoplenty:colorizedsaplings@3", leaves: "biomesoplenty:colorizedleaves1@3", logs: 12 },
};

export function treeHarvest(id: string, toolId?: string) {
  const tree = trees[id];
  if (!tree) return undefined;
  return { ...tree, leaves: toolId === "minecraft:shears" ? tree.leaves : undefined };
}

const grass = { id: "minecraft:tallgrass@1", name: "草", min: 0, max: 32, tool: "shears" } as const;
const fern = { ...grass, id: "minecraft:tallgrass@2", name: "蕨" };
const vine = { ...grass, id: "minecraft:vine", name: "藤蔓" };
const poppy = { id: "minecraft:red_flower", name: "虞美人", min: 0, max: 12 };
const dandelion = { ...poppy, id: "minecraft:yellow_flower", name: "蒲公英" };
const orchid = { ...poppy, id: "minecraft:red_flower@1", name: "兰花" };
const daisy = { ...poppy, id: "minecraft:red_flower@8", name: "滨菊" };
const reeds = { ...poppy, id: "minecraft:reeds", name: "甘蔗" };
const cactus = { ...poppy, id: "minecraft:cactus", name: "仙人掌" };
const shrub = { ...grass, id: "minecraft:deadbush", name: "枯死的灌木" };
const terrainGrass = { id: "minecraft:grass", name: "草方块", shovel: "faster", min: 96, max: 256, drop: "minecraft:dirt" };
const dirt = { id: "minecraft:dirt", name: "泥土", shovel: "faster", min: 160, max: 640 };
const stone = { id: "minecraft:stone", name: "石头", min: 512, max: 1536, tool: "pickaxe", drop: "minecraft:cobblestone" } as const;
const sand = { id: "minecraft:sand", name: "沙子", shovel: "faster", min: 64, max: 512 };
const gravel = { id: "minecraft:gravel", name: "砂砾", shovel: "faster", min: 16, max: 180 };
const clay = { id: "minecraft:clay", name: "黏土块", shovel: "faster", min: 0, max: 48, drop: "minecraft:clay_ball", count: 4 };
const snow = { id: "minecraft:snow_layer", name: "雪层", shovel: "for-drop", min: 40, max: 220, drop: "minecraft:snowball" } as const;
const sandstone = { ...stone, id: "minecraft:sandstone", name: "砂岩", min: 32, max: 220, drop: undefined };

const water: ResourceRule = { id: "minecraft:water_bucket", name: "水源", min: 48, max: 128, bucket: true, action: "盛水", unit: "桶" };
const lava: ResourceRule = { id: "minecraft:lava_bucket", name: "岩浆", min: 4, max: 12, bucket: true, action: "装岩浆", unit: "桶" };
const obsidian: ResourceRule = { id: "minecraft:obsidian", name: "黑曜石", min: 3, max: 10, tool: "pickaxe", tier: 3 };

const tropical = [jungle, fern, vine, orchid];
const plants: Readonly<Record<string, readonly ResourceRule[]>> = {
  "301": [reeds], "302": [reeds], "303": [reeds], "304": [reeds], "305": [palm, reeds, grass],
  "311": [palm, reeds], "313": [spruce, fern], "314": [grass], "315": [spruce, fern],
  "316": [acacia, grass], "317": [acacia, grass, shrub], "318": [cactus, shrub],
  "319": [{ ...oak, max: 8 }, grass, poppy, dandelion, daisy], "320": [palm, jungle, vine, reeds],
  "321": [redwood, fern], "322": tropical, "323": [palm, reeds, grass],
  "324": [oak, birch, grass, poppy, dandelion], "325": tropical,
  "326": tropical, "327": tropical, "328": tropical, "329": [redwood, ...tropical],
  "16": [reeds],
  "2": [cactus, shrub], "43": [fern, grass], "48": [acacia, grass, shrub],
  "88": [palm, reeds, grass], "113": tropical,
};

function terrain(id: string, tags: readonly string[]): readonly ResourceRule[] {
  if (tags.includes("OCEAN") || tags.includes("RIVER")) return [sand, gravel, clay, stone];
  if (id === "318" || id === "2") return [sand, sandstone, stone];
  if (id === "16" || id === "26") return id === "26" ? [snow, sand, gravel, stone] : [sand, gravel, stone];
  if (id === "320" || id === "323" || id === "88") return [terrainGrass, dirt, sand, stone];
  if (tags.includes("SNOWY")) return [snow, terrainGrass, dirt, stone];
  return [terrainGrass, dirt, stone];
}

export function chunkGatherables(world: Expedition, chunk: Chunk, category: "surface" | "blocks") {
  if (isSpaceDimension(world.dimension)) return [];
  const biome = chunkBiome(world, chunk);
  const tags: readonly string[] = biome.climate.tags;
  const nether = world.dimension === "nether";
  const twilight = world.dimension === "twilight";
  const rules = twilight ? twilightGatherables(world,chunk,biome.id,category) : nether ? netherGatherables(world, chunk, biome.id, category) : category === "surface"
    ? [...(plants[biome.id] ?? []), ...modPlants(world.seed, chunk, biome), ...thaumcraftPlants(world, chunk, biome)]
    : [...terrain(biome.id, tags)];
  if (!nether && !twilight && category === "blocks") {
    const waterway = tags.includes("OCEAN") || tags.includes("RIVER");
    if (waterway) rules.push(water);
    const lavaChance = waterway ? 0.02 : 0.08;
    if (randomAt(world.seed, chunk.x, chunk.z, 12501) < lavaChance) rules.push(lava, obsidian);
  }
  if (!nether && !twilight && world.worldgenVersion === 3) {
    const roll = (salt: number) => randomAt(world.seed, chunk.x, chunk.z, salt);
    if (category === "surface" && biome.id === "43") {
      const stalks: number[] = [];
      for (let attempt = 0; attempt < 30; attempt++) {
        const salt = 15300 + attempt * 3;
        if (roll(salt) < 2 / 3 && roll(salt + 1) < .55) stalks.push(3 + Math.floor(roll(salt + 2) * 5));
      }
      const bamboo = stalks.reduce((sum, count) => sum + count, 0);
      if (bamboo) rules.push({ id: "biomesoplenty:bamboo", name: "竹子", min: bamboo, max: bamboo, stalks });
    }
    if (category === "blocks" && ["2", "48", "88", "113"].includes(biome.id)) {
      let quicksand = 0;
      for (let attempt = 0; attempt < 5; attempt++) {
        const salt = 15400 + attempt * 2;
        if (roll(salt) < .15) quicksand += 6 + Math.floor(roll(salt + 1) * 19);
      }
      if (quicksand) rules.push({ id: "biomesoplenty:mud@1", name: "流沙",
        min: quicksand, max: quicksand, shovel: "faster" });
    }
  }
  if (!nether && !twilight && category === "surface") {
    const chance = tags.includes("SWAMP") ? 0.45 : tags.includes("JUNGLE") ? 0.25
      : tags.includes("FOREST") && !tags.includes("SNOWY") ? 0.18 : 0;
    if (chance && randomAt(world.seed, chunk.x, chunk.z, 15501) < chance) {
      const count = 1 + Math.floor(randomAt(world.seed, chunk.x, chunk.z, 15502) * 3);
      const logs = count * RUBBER_LOGS_PER_TREE;
      rules.push({ id: RUBBER_LOG, name: "橡胶树", min: logs, max: logs });
    }
  }
  if (twilight && category === "surface") rules.push(...modPlants(world.seed,chunk,biome).filter(rule=>rule.id.includes("garden")));
  const used = world.chunks[chunkKey(chunk)];
  return rules.map((rule, index) => {
    const key = `gather/${rule.id}`;
    const roll = randomAt(world.seed, chunk.x, chunk.z, (category === "surface" ? 3400 : 3500) + index);
    const amount = scaledResourceCount(world, category, rule.min + Math.floor(roll * (rule.max - rule.min + 1)));
    const pumped = rule.bucket ? world.machineMined?.[chunkKey(chunk)]?.[key] ?? 0 : 0;
    const remaining = Math.max(0, amount - (used?.[key] ?? 0) - pumped);
    const plantKey = `plant/${key}`;
    const perPlant = rule.plant?.producePerPlant ?? 1;
    const plantsRemaining = rule.plant ? Math.max(0, Math.ceil(amount / perPlant) - (used?.[plantKey] ?? 0)) : 0;
    const nextPlantProduce = Math.min(remaining, perPlant - ((used?.[key] ?? 0) % perPlant));
    let consumed = used?.[key] ?? 0;
    let stalksRemaining = 0;
    let nextStalk = 0;
    // Previously harvested individual segments still count against the same seeded stalks.
    const stalks = rule.stalks ?? [];
    for (let index = 0, left = amount; left > 0 && stalks.length; index++) {
      const size = Math.min(left, stalks[index % stalks.length]);
      if (consumed < size) {
        stalksRemaining++;
        if (!nextStalk) nextStalk = size - consumed;
      }
      consumed = Math.max(0, consumed - size);
      left -= size;
    }
    const treeIndex = Math.floor((amount - remaining) / RUBBER_LOGS_PER_TREE);
    const resinUsed = used?.[RUBBER_TAPS_KEY] ?? 0;
    const resinRemaining = rule.id === RUBBER_LOG && remaining > 0
      ? Math.max(0, 1 + Math.floor(randomAt(world.seed, chunk.x, chunk.z, 15510 + treeIndex) * 3) - resinUsed) : 0;
    return { ...rule, key, amount, remaining, plantKey, plantsRemaining, nextPlantProduce, stalksRemaining, nextStalk, resinRemaining };
  }).filter((rule) => rule.amount > 0);
}
