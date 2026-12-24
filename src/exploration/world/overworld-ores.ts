import spaceOres from "./space-ores.json";
import twilightData from "./twilight-ores.json";
import netherData from "./nether-ores.json";
import data from "./overworld-ores.json";
import { scaledResourceCount } from "./resource-multipliers";
import { chunkBiome, chunkKey, randomAt, isSpaceDimension, SPACE_DIMENSIONS, type Chunk, type Expedition } from "./world";

const datasets = [data, netherData, twilightData, ...SPACE_DIMENSIONS.map((id) => ({
  veins: spaceOres.veins.filter((vein) => vein.dimensions.includes(id)),
  smallOres: spaceOres.smallOres.filter((ore) => ore.dimensions.includes(id)),
}))];
const weightTotals = datasets.map((source) => source.veins.reduce((sum, vein) => sum + vein.weight, 0));
const veinRadius = datasets.map((source) => 3 * Math.max(1, Math.ceil(Math.max(...source.veins.map(({ size }) => size)) / 48)));
const layerRoles = [[1], [1], [1], [2, 1], [2], [0, 2], [0, 2], [0], [0]];
type Vein = typeof data.veins[number];
type Ore = Vein["ores"][number];

const oreBlockName = (name: string) => name.replace(/^粗(?=.+矿石$)/, "").replace(/矿矿石$/, "矿石");

const oreSearchNames = [...new Set([
  ...datasets.flatMap((source) => source.veins.flatMap((vein) => vein.ores)),
  ...datasets.flatMap((source) => source.smallOres.map(({ ore }) => ore)),
].flatMap(({ id, name }) => {
  const label = oreBlockName(name).toLowerCase();
  return [id.toLowerCase(), label, "贫瘠 · " + label];
}))];

const miningTiers = new Map<string, number>();
for (const { id, tier } of [...datasets.flatMap((source) => source.veins.flatMap((vein) => vein.ores)), ...datasets.flatMap((source) => source.smallOres.map(({ ore }) => ore))])
  miningTiers.set(id, Math.min(tier, miningTiers.get(id) ?? tier));
export const overworldOreTier = (id: string) => miningTiers.get(id);

export const canMatchOverworldOre = (query: string) => oreSearchNames.some((name) => name.includes(query));

function rockCeiling(seed: number, chunk: Chunk) {
  const biome = chunkBiome({ seed }, chunk);
  const tags = biome.climate.tags as readonly string[];
  const relief = randomAt(seed, Math.floor(chunk.x / 6), Math.floor(chunk.z / 6), 327);
  if (tags.includes("OCEAN")) return 43 + Math.floor(relief * 14);
  if (tags.includes("RIVER")) return 55 + Math.floor(relief * 11);
  const hills = tags.includes("HILLS") || tags.includes("MOUNTAIN");
  return (hills ? 94 : 66) + Math.floor(relief ** 3 * (hills ? 142 : 120));
}

function oreCeiling(world: Expedition, chunk: Chunk) {
  if (isSpaceDimension(world.dimension)) return 256;
  if (world.dimension === "nether") return 127;
  if (world.dimension !== "twilight") return rockCeiling(world.seed, chunk);
  const biome = chunkBiome(world, chunk).id;
  const base = biome === "178" ? 190 : biome === "177" || biome === "186" ? 100 : biome === "179" ? 28 : 35;
  return base + Math.floor(randomAt(world.seed, Math.floor(chunk.x / 4), Math.floor(chunk.z / 4), 53201) * 9);
}
function pickVein(world: Expedition, x: number, z: number, dataset: number) {
  const seed = world.seed;
  const source = datasets[dataset];
  const weightTotal = weightTotals[dataset];
  if (!weightTotal) return;
  const ceiling = oreCeiling(world, { x, z });
  for (let attempt = 0; attempt < 64; attempt++) {
    let weight = randomAt(seed, x, z, 1001 + attempt) * weightTotal;
    const vein = source.veins.find((entry) => (weight -= entry.weight) < 0)!;
    for (let placement = 0; placement < 8; placement++) {
      const salt = 2001 + 8 * attempt + placement;
      const y = vein.minY + Math.floor(randomAt(seed, x, z, salt) * (vein.maxY - vein.minY - 5));
      if (y < ceiling) return { vein, y };
    }
  }
}

export function chunkOres(world: Expedition, chunk: Chunk, includePoor = true) {
  const { seed } = world;
  const key = chunkKey(chunk);
  const mined = world.chunks[key], machineMined = world.machineMined?.[key];
  const dataset = isSpaceDimension(world.dimension) ? 3 + SPACE_DIMENSIONS.indexOf(world.dimension) :
    world.dimension === "nether" ? 1 : world.dimension === "twilight" ? 2 : 0;
  const ceiling = oreCeiling(world, chunk);
  const deposits = new Map<string, { key: string; id: string; name: string; tier: number; amount: number; small: boolean }>();
  function add(ore: Ore, amount: number, small = false) {
    if (amount <= 0) return;
    const { id, name, tier } = ore;
    const key = small ? `small/${id}` : id;
    const entry = deposits.get(key);
    if (entry) entry.amount += amount;
    else deposits.set(key, { key, id, name: (small ? "贫瘠 · " : "") + oreBlockName(name), tier: Math.max(0, tier - Number(small)), amount, small });
  }

  // Consider nearby seed positions within the configured vein extent.
  const centerX = Math.floor(chunk.x / 3) * 3 + 1;
  const centerZ = Math.floor(chunk.z / 3) * 3 + 1;
  const radius = veinRadius[dataset];
  for (let z = centerZ - radius; z <= centerZ + radius; z += 3) {
    for (let x = centerX - radius; x <= centerX + radius; x += 3) {
      const placement = pickVein(world, x, z, dataset);
      if (!placement || placement.y - 1 >= ceiling) continue;
      const { vein, y } = placement;
      const west = x * 16 - Math.floor(randomAt(seed, x, z, 501) * vein.size);
      const east = x * 16 + 16 + Math.floor(randomAt(seed, x, z, 502) * vein.size);
      const north = z * 16 - Math.floor(randomAt(seed, x, z, 503) * vein.size);
      const south = z * 16 + 16 + Math.floor(randomAt(seed, x, z, 504) * vein.size);
      const dx = chunk.x - x, dz = chunk.z - z;
      const density = Math.max(1, Math.floor(vein.density / Math.floor(Math.sqrt(2 + dx * dx + dz * dz))));
      const counts = [0, 0, 0, 0];
      const minX = Math.max(west, chunk.x * 16 + 2), maxX = Math.min(east, chunk.x * 16 + 18);
      const minZ = Math.max(north, chunk.z * 16 + 2), maxZ = Math.min(south, chunk.z * 16 + 18);
      for (let bx = minX; bx < maxX; bx++) {
        const missX = 1 - 1 / Math.max(1, Math.floor(Math.max(bx - west, east - bx) / density));
        for (let bz = minZ; bz < maxZ; bz++) {
          const missZ = 1 - 1 / Math.max(1, Math.floor(Math.max(bz - north, south - bz) / density));
          const miss = missX * missZ;
          for (let layer = 0; layer < layerRoles.length && y + layer - 1 < ceiling; layer++) {
            let remainder = 1;
            for (const role of layerRoles[layer]) {
              counts[role] += remainder * (1 - miss);
              remainder *= miss;
            }
            counts[3] += remainder * (1 - miss) / 7;
          }
        }
      }
      const area = Math.max(0, maxX - minX) * Math.max(0, maxZ - minZ);
      const placerAttempts = Math.floor(area * vein.density / 10) * 2;
      vein.ores.forEach((ore, role) => {
        add(ore, Math.round(counts[role]));
        if (!includePoor) return;
        const rockFraction = Math.max(0, Math.min(1, (ceiling - 10) / (role === 3 ? 190 : 160)));
        add(ore, Math.round(placerAttempts * rockFraction), true);
      });
    }
  }

  if (includePoor) datasets[dataset].smallOres.forEach(({ minY, maxY, amount, ore }, index) => {
    const attempts = Math.max(1, Math.floor(amount / 2) +
      Math.floor(Math.floor(randomAt(seed, chunk.x, chunk.z, 801 + index) * amount) / 2));
    let placed = 0;
    for (let attempt = 0; attempt < attempts; attempt++) {
      const y = minY + Math.floor(randomAt(seed, chunk.x, chunk.z, 9000 + index * 64 + attempt) * (maxY - minY));
      if (y < ceiling) placed++;
    }
    add(ore, placed, true);
  });
  return Array.from(deposits.values(), (ore) => {
    const amount = scaledResourceCount(world, "ore", ore.amount);
    return { ...ore, amount, remaining: Math.max(0, amount - (mined?.[ore.key] ?? 0) - (machineMined?.[ore.key] ?? 0)) };
  }).filter((ore) => ore.amount > 0);
}

export const chunkVeinOres = (world: Expedition, chunk: Chunk) => chunkOres(world, chunk, false);

export const compareOreStock = (a: { small: boolean; remaining: number; name: string }, b: typeof a) =>
  Number(a.small) - Number(b.small) || b.remaining - a.remaining || a.name.localeCompare(b.name, "zh-CN");
