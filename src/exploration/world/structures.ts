import { randomAt, type Chunk, type Expedition } from "./world";
import { structureInstanceCount } from "./resource-multipliers";
import type { LootGameKind } from "../../loot-games/LootGamesButton";

const regionSize = 16;

export function lootDungeonAt(world: Expedition, chunk: Chunk) {
  if (world.dimension && world.dimension !== "overworld") return;
  const { seed } = world;
  const regionX = Math.floor(chunk.x / regionSize);
  const regionZ = Math.floor(chunk.z / regionSize);
  const x = regionX * regionSize + Math.floor(randomAt(seed, regionX, regionZ, 16130) * regionSize);
  const z = regionZ * regionSize + Math.floor(randomAt(seed, regionX, regionZ, 16131) * regionSize);
  if (x !== chunk.x || z !== chunk.z) return;
  const game: LootGameKind = randomAt(seed, regionX, regionZ, 16132) < 0.5 ? "light" : "mines";
  const name = game === "light" ? "小游戏地牢（灯光游戏）" : "小游戏地牢（扫雷游戏）";
  const instances = structureInstanceCount(world, randomAt(seed, chunk.x, chunk.z, 16133));
  if (instances) return { id: "lootgames:dungeon/" + game, name, game, instances };
}

// A fortress candidate uses one third of the 16×16 regions; its footprint is a chunk-scale approximation.
export function netherFortressAt(world: Expedition, chunk: Chunk) {
  if (world.dimension !== "nether") return;
  const rx = Math.floor(chunk.x / 16), rz = Math.floor(chunk.z / 16);
  if (randomAt(world.seed, rx, rz, 19300) >= 1 / 3) return;
  const x = rx * 16 + 4 + Math.floor(randomAt(world.seed, rx, rz, 19301) * 8);
  const z = rz * 16 + 4 + Math.floor(randomAt(world.seed, rx, rz, 19302) * 8);
  if (Math.abs(chunk.x - x) <= 1 && Math.abs(chunk.z - z) <= 1)
    return { id: "minecraft:nether_fortress", name: "下界要塞", remaining: 1 };
}
