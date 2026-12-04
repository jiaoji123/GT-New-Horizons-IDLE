import { randomAt, type Chunk, type Expedition } from "./world";
import { structureInstanceCount } from "./resource-multipliers";
import type { LootGameKind } from "../../loot-games/LootGamesButton";

const regionSize = 16;

export function lootDungeonAt(world: Expedition, chunk: Chunk) {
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
