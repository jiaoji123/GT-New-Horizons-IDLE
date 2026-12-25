import spaceOres from "./space-ores.json";
import { twilightBiomeId } from "./twilight-biomes";
import { assembledTool } from "../../recipes/tinkers/assembly";
import type { Survival } from "../survival/survival";
import type { Stack } from "../../inventory/model";
import biomeRegistry from "./gtnh-biomes.json";
import { TREETAP, treetapRemaining } from "../gathering/rubber";
import type { ResourceMultipliers } from "./resource-multipliers";
import { ORE_FINDER_WAND } from "../../items/ore-finder";

export type Chunk = { x: number; z: number };
export const MAP_MARKER_RADIUS = 4;
export const toolSlots = ["pickaxe", "axe", "shovel", "shears", "spare1", "spare2"] as const;
export type ToolSlot = typeof toolSlots[number];
export type GearSlot = ToolSlot | "offhand" | "tool" | "weapon" | "helm" | "body" | "legs" | "boots";
export type AccessorySlot = "amulet" | "ringLeft" | "ringRight" | "belt";
export type EquipmentSlot = GearSlot | AccessorySlot;

export type SpaceDimension = keyof typeof spaceOres.dimensions;
export const SPACE_DIMENSIONS = Object.keys(spaceOres.dimensions) as SpaceDimension[];
export const DIMENSIONS = ["overworld", "nether", "twilight", ...SPACE_DIMENSIONS] as const;
export type Dimension = typeof DIMENSIONS[number];
export const isSpaceDimension = (dimension?: Dimension): dimension is SpaceDimension =>
  dimension !== undefined && Object.hasOwn(spaceOres.dimensions, dimension);
export const dimensionNames = Object.assign(
  Object.fromEntries(SPACE_DIMENSIONS.map((id) => [id, spaceOres.dimensions[id].name])),
  { overworld: "主世界", nether: "下界", twilight: "暮色森林" },
) as Record<Dimension, string>;
export type DimensionTerrain = Pick<Expedition, "seed" | "miningId" | "machineMined" | "structureChests" |
  "worldgenVersion" | "resourceMultipliers" | "mapLit" | "position" | "chunks">;
export type Expedition = {
  dimension?: Dimension;
  netherUnlocked?: true;
  twilightUnlocked?: true;
  spaceUnlocked?: SpaceDimension[];
  inactiveDimensions?: Partial<Record<Dimension, DimensionTerrain>>;
  seed: number;
  miningId?: string;
  machineMined?: Record<string, Record<string, number>>;
  structureChests?: Record<string, Array<Stack | null>>;
  worldgenVersion?: 1 | 2 | 3;
  resourceMultipliers?: ResourceMultipliers;
  mapLit?: boolean;
  survival?: Survival;
  position: Chunk;
  chunks: Record<string, Record<string, number>>;
  gear: Partial<Record<EquipmentSlot, Stack>>;
};
export const origin: Chunk = { x: 0, z: 0 };
export const chunkKey = ({ x, z }: Chunk) => `${x},${z}`;
export const structureChestKey = (chunk: Chunk, kind: "meteorite" | number, instance = 0) =>
  chunkKey(chunk) + ":" + kind + (instance ? "/" + instance : "");
export const chunkDistance = (a: Chunk, b: Chunk) => Math.abs(a.x - b.x) + Math.abs(a.z - b.z);
const revealRadius = 8;
const revealOffsets: Chunk[] = [];
for (let z = -revealRadius; z <= revealRadius; z++) {
  for (let x = -revealRadius; x <= revealRadius; x++) {
    if (x * x + z * z <= revealRadius * revealRadius) revealOffsets.push({ x, z });
  }
}

// Visited centers already persist in the save, so revealed terrain can be reconstructed on load.
export const isChunkRevealed = (world: Expedition, chunk: Chunk) =>
  revealOffsets.some(({ x, z }) => Object.hasOwn(world.chunks, chunkKey({ x: chunk.x + x, z: chunk.z + z })));

// Store 32 rows of revealed bits per region. Each travel center is applied once.
export class RevealIndex {
  private regions = new Map<string, Uint32Array>();
  private centers = new Set<string>();
  private chunks?: Expedition["chunks"];

  sync(chunks: Expedition["chunks"]) {
    if (chunks === this.chunks) return;
    this.chunks = chunks;
    for (const key of Object.keys(chunks)) {
      if (this.centers.has(key)) continue;
      this.centers.add(key);
      const [x, z] = key.split(",").map(Number);
      for (const offset of revealOffsets) {
        const cx = x + offset.x, cz = z + offset.z;
        const regionKey = chunkKey({ x: cx >> 5, z: cz >> 5 });
        let rows = this.regions.get(regionKey);
        if (!rows) {
          rows = new Uint32Array(32);
          this.regions.set(regionKey, rows);
        }
        rows[cz & 31] |= 1 << (cx & 31);
      }
    }
  }

  row(regionX: number, z: number) {
    return this.regions.get(chunkKey({ x: regionX, z: z >> 5 }))?.[z & 31] ?? 0;
  }
}
export const validChunk = (chunk: Chunk) => !!chunk &&
  [chunk.x, chunk.z].every((v) => Number.isInteger(v) && Math.abs(v) <= 1_875_000);
export const MAX_VISITED_CHUNKS = 10_000;

export function newExpedition(seed: number, resourceMultipliers?: ResourceMultipliers): Expedition {
  return { seed, resourceMultipliers, miningId: crypto.randomUUID(), worldgenVersion: 3, position: origin, chunks: { [chunkKey(origin)]: {} }, gear: {} };
}

export const dimensionOf = (world: Expedition): Dimension => world.dimension ?? "overworld";
export function terrainSnapshot(world: Expedition): DimensionTerrain {
  const { seed, miningId, machineMined, structureChests, worldgenVersion, resourceMultipliers, mapLit, position, chunks } = world;
  return { seed, miningId, machineMined, structureChests, worldgenVersion, resourceMultipliers, mapLit, position, chunks };
}
export const dimensionUnlocked = (world: Expedition, dimension: Dimension) => dimension === "overworld" ||
  (dimension === "nether" && !!world.netherUnlocked) || (dimension === "twilight" && !!world.twilightUnlocked) ||
  (isSpaceDimension(dimension) && !!world.spaceUnlocked?.includes(dimension));
export const canEnterDimension = (world: Expedition, dimension: Dimension, debug: boolean) =>
  dimensionUnlocked(world, dimension) || (debug && isSpaceDimension(dimension));

function dimensionSalt(target: Dimension) {
  if (target === "nether") return 0x6e657468;
  if (target === "twilight") return 0x7477696c;
  return Array.from(target).reduce((salt, char) => Math.imul(salt, 31) + char.charCodeAt(0), 0x53504143);
}

export function switchDimension(world: Expedition, target: Dimension, debug = false): Expedition {
  const current = dimensionOf(world);
  if (current === target || !canEnterDimension(world, target, debug)) return world;
  const rootSeed = current === "overworld" ? world.seed : world.inactiveDimensions?.overworld?.seed ?? world.seed;
  const terrain = world.inactiveDimensions?.[target] ??
    terrainSnapshot(newExpedition((rootSeed ^ dimensionSalt(target)) >>> 0, world.resourceMultipliers));
  return { ...world, ...terrain, dimension: target, inactiveDimensions: {
    ...world.inactiveDimensions, [current]: terrainSnapshot(world), [target]: undefined,
  } };
}
export function terrainForMining(world: Expedition, id: string): Expedition | undefined {
  if (world.miningId === id) return world;
  const target = DIMENSIONS.find((dimension) => world.inactiveDimensions?.[dimension]?.miningId === id);
  return target ? { ...world, ...world.inactiveDimensions![target]!, dimension: target } : undefined;
}

export function randomAt(seed: number, x: number, z: number, salt: number) {
  let hash = seed ^ Math.imul(x, 374761393) ^ Math.imul(z, 668265263) ^ salt;
  hash = Math.imul(hash ^ (hash >>> 16), 2246822519);
  hash = Math.imul(hash ^ (hash >>> 13), 3266489917);
  return ((hash ^ (hash >>> 16)) >>> 0) / 0x100000000;
}

const biomeStyles = [
  { id: "1", name: "平原", color: "#485c31", animals: ["猪", "牛", "鸡", "羊"] },
  { id: "4", name: "森林", color: "#324d32", animals: ["猪", "牛", "鸡", "羊"] },
  { id: "2", name: "沙漠", color: "#756443", animals: [] },
  { id: "6", name: "沼泽", color: "#3b5045", animals: ["猪", "鸡"] },
  { id: "5", name: "针叶林", color: "#3b5057", animals: ["鸡", "羊"] },
  { id: "72", name: "峭壁", color: "#585752", animals: ["羊"] },
] as const;
const biomes = biomeStyles.map((biome) => ({ ...biome, climate: biomeRegistry[biome.id] }));

export const biomeTemperature = (value: number) => Math.round((value - 0.15) * 30);
export const biomeHumidity = (value: number) => Math.round(Math.max(0, Math.min(1, value)) * 100);

type BiomeStyle = { name: string; color: string; animals: readonly string[] };

function style(id: keyof typeof biomeRegistry, name: string, color: string, template?: BiomeStyle) {
  return { id, name, color, climate: biomeRegistry[id],
    animals: template?.animals ?? [] };
}

const climates = [
  { land: [style("312", "雪原", "#b4c9d2"), style("313", "雪林", "#91a9a2", biomes[4])],
    ocean: style("306", "冰洋", "#496d91"), river: style("300", "冰河", "#7696b0") },
  { land: [style("314", "寒冷平原", "#788b6b", biomes[0]), style("315", "寒冷森林", "#426452", biomes[4])],
    ocean: style("307", "冷水海洋", "#385e83"), river: style("301", "冷水河", "#547fa4") },
  { land: [style("319", "平原", "#718944", biomes[0]), style("324", "温带森林", "#476738", biomes[1])],
    ocean: style("308", "温带海洋", "#315e89"), river: style("302", "温带河", "#4e80aa") },
  { land: [style("318", "炎热沙漠", "#b6a16b", biomes[2]), style("317", "炎热森林", "#798047")],
    ocean: style("309", "暖水海洋", "#346f9e"), river: style("303", "暖水河", "#5691b4") },
  { land: [style("322", "丛林", "#467333"), style("326", "高地雨林", "#2c5d37")],
    ocean: style("310", "热带海洋", "#287591"), river: style("304", "热带河", "#4095a4") },
];
const tropicalIsland = style("320", "热带岛屿", "#628235");
const shore = style("16", "沙滩", "#b9ab7c");
const snowyShore = style("26", "寒冷沙滩", "#b6bdad");

function noise(seed: number, { x, z }: Chunk, scale: number, salt: number) {
  const i = Math.floor(x / scale), j = Math.floor(z / scale);
  const fx = x / scale - i, fz = z / scale - j;
  const u = fx * fx * (3 - 2 * fx), v = fz * fz * (3 - 2 * fz);
  const a = randomAt(seed, i, j, salt), b = randomAt(seed, i + 1, j, salt);
  const c = randomAt(seed, i, j + 1, salt), d = randomAt(seed, i + 1, j + 1, salt);
  return (a + (b - a) * u) * (1 - v) + (c + (d - c) * u) * v;
}

function continentDistance(seed: number, { x, z }: Chunk) {
  const spacing = 360;
  const col = Math.round(x / spacing), row = Math.round(z / spacing);
  let nearest = Infinity;
  for (let j = row - 1; j <= row + 1; j++) {
    for (let i = col - 1; i <= col + 1; i++) {
      const dx = x - i * spacing - (randomAt(seed, i, j, 101) - 0.5) * 100;
      const dz = z - j * spacing - (randomAt(seed, i, j, 103) - 0.5) * 100;
      nearest = Math.min(nearest, dx * dx + dz * dz);
    }
  }
  return Math.sqrt(nearest);
}

function baseBiome(seed: number, chunk: Chunk) {
  const temperature = noise(seed, chunk, 144, 109);
  const humidity = noise(seed, chunk, 91, 113);
  const climate = climates[temperature < 0.2251875 ? 0 : temperature < 0.545 ? 1 :
    temperature < 0.78 ? 2 : humidity < 0.5 ? 3 : 4];
  const coast = 169 - continentDistance(seed, chunk) + (noise(seed, chunk, 46, 127) - 0.5) * 58;
  const island = coast < -3 && noise(seed, chunk, 37, 131) > 0.86;
  if (coast < 0 && !island) return { biome: climate.ocean };
  if (island && climate === climates[4]) return { biome: tropicalIsland, land: true, coast };
  if (coast >= 0 && coast < 2) return { biome: temperature < 0.2251875 ? snowyShore : shore };
  if (Math.abs(noise(seed, chunk, 43, 137) - 0.5) < 0.012) return { biome: climate.river };
  return { biome: climate.land[noise(seed, chunk, 20, 139) < 0.5 ? 0 : 1], land: true, coast,
    coldIsland: island && coast >= -48 && temperature < 0.545 };
}

const magicalForest = style("192", "魔法森林", "#427b60", biomes[4]);
const taintedLand = style("193", "腐化之地", "#765084");
const regionSize = 32;
type BiomePatch = { center: Chunk; radius: number; biome: ReturnType<typeof style> };
const patches = new Map<string, BiomePatch | null>();

function magicalPatch(seed: number, x: number, z: number) {
  const key = seed + ":" + x + "," + z;
  if (patches.has(key)) return patches.get(key);
  const center = { x: x * regionSize + Math.floor(randomAt(seed, x, z, 15001) * regionSize),
    z: z * regionSize + Math.floor(randomAt(seed, x, z, 15002) * regionSize) };
  const roll = Math.floor(randomAt(seed, x, z, 15003) * 10_000);
  let patch: BiomePatch | null = null;
  if (roll < 700 && validChunk(center)) {
    const terrain = baseBiome(seed, center);
    const magicWeight = terrain.coldIsland ? 500 : 0;
    const taintWeight = terrain.land ? 200 : 0;
    const sizeRoll = randomAt(seed, x, z, 15004);
    if (roll < magicWeight) patch = { center, radius: (12 + Math.floor(sizeRoll * 13)) / 2, biome: magicalForest };
    else if (roll < magicWeight + taintWeight)
      patch = { center, radius: (5 + Math.floor(sizeRoll * 7)) / 2, biome: taintedLand };
  }
  if (patches.size >= 2048) patches.delete(patches.keys().next().value!);
  patches.set(key, patch);
  return patch;
}

const bambooForest = style("43", "竹林", "#638a3d", biomes[1]);
const bopRainforest = style("113", "BOP 热带雨林", "#285f48", biomes[1]);
const bopDesert = style("2", "沙漠", "#c7ae71");
const brushland = style("48", "灌木地", "#8e834d", biomes[0]);
const bopOasis = style("88", "BOP 绿洲", "#749b51", biomes[0]);
const bopPatches = new Map<string, BiomePatch | null>();

function bopHabitat(id: string) {
  if (id === "322" || id === "326") return "wet";
  if (id === "318") return "desert";
  if (id === "317") return "dry-forest";
}

function bopPatch(seed: number, x: number, z: number) {
  const key = seed + ":" + x + "," + z;
  if (bopPatches.has(key)) return bopPatches.get(key);
  const center = { x: x * regionSize + Math.floor(randomAt(seed, x, z, 15201) * regionSize),
    z: z * regionSize + Math.floor(randomAt(seed, x, z, 15202) * regionSize) };
  const roll = randomAt(seed, x, z, 15203);
  let patch: BiomePatch | null = null;
  if (roll < .25 && validChunk(center)) {
    const habitat = bopHabitat(baseBiome(seed, center).biome.id);
    const size = randomAt(seed, x, z, 15204);
    if (habitat === "wet")
      patch = roll < .12 ? { center, biome: bambooForest, radius: 5 + Math.floor(size * 8) }
        : roll < .20 ? { center, biome: bopRainforest, radius: 6 + Math.floor(size * 7) } : null;
    else if (habitat === "desert") {
      const nearRiver = Math.abs(noise(seed, center, 43, 137) - .5) < .05;
      patch = nearRiver && roll < .08 ? { center, biome: bopOasis, radius: 3 + Math.floor(size * 4) }
        : { center, biome: bopDesert, radius: 6 + Math.floor(size * 7) };
    } else if (habitat === "dry-forest" && roll < .20)
      patch = { center, biome: brushland, radius: 5 + Math.floor(size * 8) };
  }
  if (bopPatches.size >= 2048) bopPatches.delete(bopPatches.keys().next().value!);
  bopPatches.set(key, patch);
  return patch;
}

// BOP's BiomeLayerHellBiomes adds Hell (weight 10) before the configured entries.
const netherBiomes = [
  { weight: 10, biome: style("8", "地狱", "#793b35") },
  { weight: 10, biome: style("136", "腐化沙地", "#6e5140") },
  { weight: 10, biome: style("137", "幻影炼狱", "#8c4140") },
  { weight: 10, biome: style("128", "白骨荒原", "#a49b80") },
  { weight: 10, biome: style("117", "血肉堆", "#a24b4a") },
  { weight: 10, biome: style("138", "地下花园", "#604b5f") },
  { weight: 3, biome: style("94", "极地裂谷", "#a9bfce") },
];
const netherWeight = netherBiomes.reduce((sum, entry) => sum + entry.weight, 0);
function netherBiome(seed: number, chunk: Chunk) {
  const size = 4;
  let best = Infinity;
  let selected = netherBiomes[0].biome;
  const cx = Math.floor(chunk.x / size), cz = Math.floor(chunk.z / size);
  for (let z = cz - 1; z <= cz + 1; z++) for (let x = cx - 1; x <= cx + 1; x++) {
    const dx = chunk.x - (x + randomAt(seed, x, z, 18001)) * size;
    const dz = chunk.z - (z + randomAt(seed, x, z, 18002)) * size;
    const distance = dx * dx + dz * dz;
    if (distance >= best) continue;
    best = distance;
    let weight = Math.floor(randomAt(seed, x, z, 18003) * Math.floor(netherWeight / 10)) * 10;
    selected = netherBiomes.find((entry) => (weight -= entry.weight) < 0)!.biome;
  }
  return selected;
}

const twilightStyles = {
 "170":style("170","暮色空地","#759751"), "171":style("171","黑暗森林","#253e2b"),
 "172":style("172","黑暗森林中心","#182d20"), "173":style("173","深蘑菇森林","#805647"),
 "175":style("175","火焰沼泽","#a34b36"), "176":style("176","暮色冰川","#a3d4e9"),
 "177":style("177","暮色高地","#58674e"), "178":style("178","高地中心","#a19b91"),
 "179":style("179","暮色湖泊","#3b6b9e"), "180":style("180","萤火虫森林","#71934b"),
 "181":style("181","蘑菇森林","#796744"), "182":style("182","橡树草原","#9eaa59"),
 "184":style("184","暮色溪流","#5996ba"), "185":style("185","暮色沼泽","#4c7044"),
 "186":style("186","荆棘之地","#76634e"), "187":style("187","暮色森林","#476b38"),
 "188":style("188","茂密暮色森林","#355d38"), "189":style("189","魔法森林","#6f8d8b"),
 "196":style("196","雪林","#b2cad0"),
} as const;

export function chunkBiome(world: Pick<Expedition, "seed" | "worldgenVersion" | "dimension">, chunk: Chunk) {
  const { seed, worldgenVersion } = world;
  if (isSpaceDimension(world.dimension)) {
    const { name, color } = spaceOres.dimensions[world.dimension];
    return { ...style("16", name, color), id: "space:" + world.dimension,
      climate: { ...biomeRegistry["16"], tags: [], temperature: 0.15, rainfall: 0 } };
  }
  if (world.dimension === "nether") return netherBiome(seed, chunk);
  if (world.dimension === "twilight") return twilightStyles[twilightBiomeId(seed, chunk) as keyof typeof twilightStyles];
  const terrain = baseBiome(seed, chunk);
  if (!worldgenVersion || worldgenVersion === 1 || !terrain.land) return terrain.biome;
  const minX = Math.floor((chunk.x - 12) / regionSize), maxX = Math.floor((chunk.x + 12) / regionSize);
  const minZ = Math.floor((chunk.z - 12) / regionSize), maxZ = Math.floor((chunk.z + 12) / regionSize);
  let winner: BiomePatch | undefined;
  let bopWinner: BiomePatch | undefined;
  let bopClosest = Infinity;
  const habitat = worldgenVersion === 3 ? bopHabitat(terrain.biome.id) : undefined;
  let closest = Infinity;
  for (let z = minZ; z <= maxZ; z++) for (let x = minX; x <= maxX; x++) {
    const patch = magicalPatch(seed, x, z);
    if (patch && (patch.biome !== magicalForest || terrain.coldIsland)) {
      const distance = ((chunk.x - patch.center.x) ** 2 + (chunk.z - patch.center.z) ** 2) / patch.radius ** 2;
      if (distance <= 1 && distance < closest) { winner = patch; closest = distance; }
    }
    if (!habitat) continue;
    const bop = bopPatch(seed, x, z);
    if (!bop) continue;
    const patchHabitat = bop.biome === bambooForest || bop.biome === bopRainforest ? "wet"
      : bop.biome === brushland ? "dry-forest" : "desert";
    if (patchHabitat !== habitat) continue;
    const distance = ((chunk.x - bop.center.x) ** 2 + (chunk.z - bop.center.z) ** 2) / bop.radius ** 2;
    if (distance <= 1 && distance < bopClosest) { bopWinner = bop; bopClosest = distance; }
  }
  return winner?.biome ?? bopWinner?.biome ?? terrain.biome;
}

export function biomeHostileMobs(tags: readonly string[]) {
  const mobs = ["僵尸", "骷髅", "蜘蛛", "苦力怕"];
  if (tags.includes("SWAMP")) mobs.push("史莱姆");
  return mobs;
}

const picks = {
  wooden: { tier: 0, speed: 2 }, stone: { tier: 1, speed: 4 }, iron: { tier: 2, speed: 6 },
  diamond: { tier: 3, speed: 8 }, golden: { tier: 0, speed: 12 },
};
export function miningTool(stack?: Stack) {
  const assembled = stack && assembledTool(stack.resource);
  if (assembled?.tool.id === "tconstruct:pickaxe" || assembled?.tool.id === "tconstruct:hammer")
    return { tier: assembled.stats.HarvestLevel, speed: assembled.stats.MiningSpeed / 100 };
  const material = /^minecraft:(wooden|stone|iron|diamond|golden)_pickaxe$/.exec(stack?.resource.id ?? "")?.[1];
  return material ? picks[material as keyof typeof picks] : undefined;
}

export function gatheringToolType(id: string) {
  if (id === TREETAP) return "treetap";
  if (id === "minecraft:shears") return "shears";
  if (id === "tconstruct:pickaxe" || id === "tconstruct:hammer") return "pickaxe";
  if (id === "tconstruct:hatchet" || id === "tconstruct:lumberaxe") return "axe";
  if (id === "tconstruct:shovel" || id === "tconstruct:excavator") return "shovel";
  return /^minecraft:(?:wooden|stone|iron|diamond|golden)_(pickaxe|axe|shovel|hoe)$/.exec(id)?.[1];
}

export function equippedGatheringSlot(gear: Expedition["gear"] | undefined, type: string) {
  return toolSlots.find((slot) => {
    const stack = gear?.[slot];
    return stack && gatheringToolType(stack.resource.id) === type &&
      (type !== "treetap" || treetapRemaining(stack) > 0);
  });
}

export function equippedGatheringTool(gear: Expedition["gear"] | undefined, type: string) {
  const slot = equippedGatheringSlot(gear, type);
  return slot ? gear?.[slot] : undefined;
}

export function fitsEquipmentSlot(slot: string, stack: Stack) {
  if (stack.resource.kind !== "item") return false;
  const item = stack.resource.id;
  const tool = gatheringToolType(item);
  if (slot === "pickaxe" || slot === "axe" || slot === "shovel" || slot === "shears") return tool === slot;
  if (slot === "tool") return !!tool;
  if (slot === "spare1" || slot === "spare2" || slot === "spare3") {
    return item === ORE_FINDER_WAND || !!tool || /^minecraft:(?:fishing_rod|flint_and_steel)$/.test(item);
  }
  if (slot === "weapon" || slot === "offhand") {
    return !!assembledTool(stack.resource) || !!tool || /(?:^|[:_.])sword(?:@|$|[_.])/i.test(item) ||
      /^(?:battlegear2:shield\.|minecraft:shield(?:@|$))/.test(item) ||
      /^minecraft:(?:bow|fishing_rod)$/.test(item);
  }
  const armor = /^minecraft:(?:wooden|stone|iron|golden|diamond|leather|chainmail)_(helmet|chestplate|leggings|boots)$/
    .exec(item)?.[1];
  const armorSlots: Record<string, string> = { helmet: "helm", chestplate: "body", leggings: "legs", boots: "boots" };
  if (armor && armorSlots[armor] === slot) return true;
  const [id, metadata] = stack.resource.id.split("@");
  const blank = id === "thaumcraft:itembaubleblanks";
  const variant = Number(metadata ?? 0);
  switch (slot) {
    case "amulet":
      return id === "thaumcraft:itemamuletrunic" || id === "thaumcraft:itemamuletvis" ||
        (blank && variant === 0);
    case "ringLeft":
    case "ringRight":
      return id === "thaumcraft:itemringrunic" || (blank && (variant === 1 || (variant >= 3 && variant <= 8)));
    case "belt":
      return id === "thaumcraft:itemgirdlerunic" || id === "thaumcraft:itemgirdlehover" ||
        (blank && variant === 2);
    default:
      return false;
  }
}
