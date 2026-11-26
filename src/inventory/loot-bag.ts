import type { IndexedResource } from "../items/types";
import { fortuneLevel } from "../items/fortune";
import source from "../recipes/browser/loot-data.json";

interface Drop {
  item: string;
  min: number;
  max: number;
  weight: number;
  id?: string;
  group?: string;
  limit?: number;
  nbt?: string;
}

interface BagPool {
  min: number;
  max: number;
  trash?: string;
  entries: Drop[];
}

const pools = new Map<string, BagPool>(source.pools.filter((pool) => pool.kind === "bag")
  .map((pool) => [pool.key, pool]));
const art: Record<string, Partial<IndexedResource>> = source.resources;
const bagDropIds = new Set([...pools.values()].flatMap((pool) => pool.entries.map((entry) => entry.item)));

export function bagDropResource(id: string): IndexedResource | undefined {
  if (bagDropIds.has(id)) return { ...art[id], id, kind: "item", recipeCount: 0 };
}

export function canOpenLootBag(resource: IndexedResource) {
  const meta = /^enhancedlootbags:lootbag(?:@(\d+))?$/i.exec(resource.id);
  return !!meta && pools.has(meta[1] ?? "0");
}

export function rollLootBag(resource: IndexedResource, previous: Readonly<Record<string, number>>) {
  if (!canOpenLootBag(resource)) return;
  const pool = pools.get(resource.id.split("@")[1] ?? "0");
  if (!pool) return;
  const fortune = fortuneLevel(resource);
  const inherited = fortune < 3 && pool.trash ? pools.get(pool.trash)?.entries ?? [] : [];
  const entries = [...pool.entries, ...inherited];
  const weights = entries.map((drop, index) => index < pool.entries.length ? drop.weight :
    drop.weight - Math.floor(drop.weight * (0.33 * fortune)));
  const claims = { ...previous };
  const rewards: Array<{ resource: IndexedResource; count: number }> = [];
  // The GTNH bag rolls 1..MaxItems when MaxItems exceeds MinItems.
  const rolls = pool.max > pool.min ? 1 + Math.floor(Math.random() * pool.max) : pool.min;
  const allowed = (drop: Drop) => !drop.limit || !drop.id || (claims[drop.id] ?? 0) < drop.limit;
  for (let roll = 0; roll < rolls; roll++) {
    const total = weights.reduce((sum, weight, index) => sum + (allowed(entries[index]) ? weight : 0), 0);
    if (!total) break;
    let rollWeight = Math.random() * total;
    const chosen = entries.find((drop, index) => allowed(drop) && (rollWeight -= weights[index]) < 0);
    if (!chosen) break;
    const drops = chosen.group ? entries.filter((drop) => drop.group === chosen.group) : [chosen];
    for (const drop of drops) {
      if (!allowed(drop)) continue;
      if (drop.limit && drop.id) claims[drop.id] = (claims[drop.id] ?? 0) + 1;
      const count = drop.min + Math.floor(Math.random() * (drop.max - drop.min + 1));
      if (!count) continue;
      const item = bagDropResource(drop.item);
      if (item) rewards.push({ count, resource: { ...item, ...(drop.nbt ? { nbt: drop.nbt } : {}) } });
    }
  }
  return { rewards, claims };
}
