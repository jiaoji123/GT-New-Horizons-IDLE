import type { Stack } from "../../inventory/model";
import type { IndexedResource } from "../../items/types";
import { chineseResourceName } from "../../localization/resource-names";
import loot from "../../recipes/browser/loot-data.json";
import { randomAt, type Chunk } from "./world";

export const dungeonResultKey = "lootgames:completed";
export const dungeonRewardsKey = "lootgames:rewards-taken";
const limits = [[2, 4], [3, 6], [4, 8], [5, 10]] as const;
const tables = limits.map((_, index) => loot.pools.find((pool) => pool.kind === "world" && pool.key === "chest" + (index + 1))!);
const resources: Readonly<Record<string, Partial<IndexedResource> | undefined>> = loot.resources;

export function dungeonReward(seed: number, chunk: Chunk, stage: number, instance = 0): Stack[] {
  seed ^= Math.imul(instance, 0x9e3779b9);
  const table = tables[stage - 1];
  if (!table) return [];
  const [min, max] = limits[stage - 1];
  let salt = 24600 + stage * 100;
  const random = () => randomAt(seed, chunk.x, chunk.z, salt++);
  // LootGames passes the configured max directly to nextInt, then adds min.
  const rolls = min + Math.floor(random() * max);
  const totalWeight = table.entries.reduce((sum, entry) => sum + entry.weight, 0);
  const drops: Stack[] = [];
  for (let index = 0; index < rolls; index++) {
    let weight = random() * totalWeight;
    const entry = table.entries.find((item) => (weight -= item.weight) < 0);
    if (!entry) continue;
    const id = entry.item.toLowerCase().replace(/@0$/, "");
    const art = resources[entry.item] ?? resources[id];
    const resource: IndexedResource = {
      ...art, id, kind: "item", recipeCount: 0,
      translatedName: art?.translatedName ?? chineseResourceName({ id, kind: "item" }),
      ...(entry.nbt ? { nbt: entry.nbt } : {}),
    };
    const count = entry.min + Math.floor(random() * (entry.max - entry.min + 1));
    if (count > 0) drops.push({ resource, count });
  }
  return drops;
}
