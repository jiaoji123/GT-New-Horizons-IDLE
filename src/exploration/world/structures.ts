import { randomAt, type Chunk, type Expedition } from "./world";
import { structureInstanceCount } from "./resource-multipliers";
import type { LootGameKind } from "../../loot-games/LootGamesButton";

const regionSize = 16;

export function lootDungeonForRegion(world: Expedition, regionX: number, regionZ: number) {
  if (world.dimension && world.dimension !== "overworld") return;
  const { seed } = world;
  const x = regionX * regionSize + Math.floor(randomAt(seed, regionX, regionZ, 16130) * regionSize);
  const z = regionZ * regionSize + Math.floor(randomAt(seed, regionX, regionZ, 16131) * regionSize);
  const game: LootGameKind = randomAt(seed, regionX, regionZ, 16132) < 0.5 ? "light" : "mines";
  const name = game === "light" ? "小游戏地牢（灯光游戏）" : "小游戏地牢（扫雷游戏）";
  const instances = structureInstanceCount(world, randomAt(seed, x, z, 16133));
  if (instances) return { id: "lootgames:dungeon/" + game, name, game, instances, chunk: { x, z } };
}
export function lootDungeonAt(world: Expedition, chunk: Chunk) {
  const dungeon = lootDungeonForRegion(world, Math.floor(chunk.x / regionSize), Math.floor(chunk.z / regionSize));
  if (dungeon && dungeon.chunk.x === chunk.x && dungeon.chunk.z === chunk.z) {
    const { chunk: _center, ...info } = dungeon;
    return info;
  }
}

// A fortress candidate uses one third of the 16×16 regions; its footprint is a chunk-scale approximation.
export function netherFortressForRegion(world: Expedition, rx: number, rz: number) {
  if (world.dimension !== "nether") return;
  if (randomAt(world.seed, rx, rz, 19300) >= 1 / 3) return;
  const x = rx * 16 + 4 + Math.floor(randomAt(world.seed, rx, rz, 19301) * 8);
  const z = rz * 16 + 4 + Math.floor(randomAt(world.seed, rx, rz, 19302) * 8);
  return { id: "minecraft:nether_fortress", name: "下界要塞", remaining: 1, chunk: { x, z } };
}
export function netherFortressAt(world: Expedition, chunk: Chunk) {
  const fortress = netherFortressForRegion(world, Math.floor(chunk.x / 16), Math.floor(chunk.z / 16));
  if (fortress && Math.abs(chunk.x - fortress.chunk.x) <= 1 && Math.abs(chunk.z - fortress.chunk.z) <= 1) {
    const { chunk: _center, ...info } = fortress;
    return info;
  }
}
