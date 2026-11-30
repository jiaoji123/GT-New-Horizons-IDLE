import { randomAt, type Chunk } from "./world";
import type { LootGameKind } from "../../loot-games/LootGamesButton";

const regionSize = 16;

export function lootDungeonAt(seed: number, chunk: Chunk) {
  const regionX = Math.floor(chunk.x / regionSize);
  const regionZ = Math.floor(chunk.z / regionSize);
  const x = regionX * regionSize + Math.floor(randomAt(seed, regionX, regionZ, 16130) * regionSize);
  const z = regionZ * regionSize + Math.floor(randomAt(seed, regionX, regionZ, 16131) * regionSize);
  if (x !== chunk.x || z !== chunk.z) return;
  const game: LootGameKind = randomAt(seed, regionX, regionZ, 16132) < 0.5 ? "light" : "mines";
  const name = game === "light" ? "小游戏地牢（灯光游戏）" : "小游戏地牢（扫雷游戏）";
  return { id: "lootgames:dungeon/" + game, name, game };
}
