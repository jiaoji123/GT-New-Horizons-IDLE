import { putInto } from "../../factory/containers/chests/chest-transfer";
import type { Inventory, Stack } from "../../inventory/model";
import { chunkKey, randomAt, type Chunk } from "./world";
import lootTables from "./meteorite-loot.json";

const regionBlocks = 707;
const margin = Math.floor(regionBlocks / 10);
const candidateWidth = regionBlocks - 2 * margin;
export const meteoriteChestKey = "appliedenergistics2:meteorite-chest";

export function meteoriteAt(seed: number, chunk: Chunk) {
  const regionX = Math.floor(chunk.x * 16 / regionBlocks);
  const regionZ = Math.floor(chunk.z * 16 / regionBlocks);
  if (randomAt(seed, regionX, regionZ, 16200) >= 0.3) return;
  const x = regionX * regionBlocks + margin + Math.floor(randomAt(seed, regionX, regionZ, 16201) * candidateWidth);
  const z = regionZ * regionBlocks + margin + Math.floor(randomAt(seed, regionX, regionZ, 16202) * candidateWidth);
  if (Math.floor(x / 16) !== chunk.x || Math.floor(z / 16) !== chunk.z) return;
  return { id: "appliedenergistics2:meteorite", name: "AE2 陨石", x, z };
}

function weighted<T>(entries: readonly T[], weight: (entry: T) => number, random: () => number): T {
  const roll = Math.floor(random() * entries.reduce((sum, entry) => sum + weight(entry), 0));
  let cumulative = 0;
  // The installed AE2 build includes the cumulative boundary in the preceding entry.
  return entries.find((entry) => roll <= (cumulative += weight(entry)))!;
}

export function meteoriteLoot(seed: number, chunk: Chunk): Stack[] {
  let salt = 16210;
  const random = () => randomAt(seed, chunk.x, chunk.z, salt++);
  const table = weighted(lootTables, (entries) => entries.reduce((sum, entry) => sum + entry.weight, 0), random);
  const groups = new Map<number, typeof table>();
  for (const entry of table) {
    const group = groups.get(entry.group) ?? [];
    group.push(entry);
    groups.set(entry.group, group);
  }
  const drops: Stack[] = [];
  for (const entries of groups.values()) {
    const { resource, min, max } = entries.length === 1 ? entries[0] : weighted(entries, (entry) => entry.weight, random);
    const count = min + Math.floor(random() * (max - min + 1));
    if (count > 0) drops.push({ resource, count });
  }
  return drops;
}

export function claimMeteoriteChest(bag: Inventory, chunk: Chunk) {
  const world = bag.expedition;
  const key = chunkKey(chunk);
  const chunkState = world?.chunks[key];
  if (!world || !chunkState || chunkKey(world.position) !== key || !meteoriteAt(world.seed, chunk)) return;
  if (chunkState[meteoriteChestKey]) return;
  let slots = bag.slots;
  for (const drop of meteoriteLoot(world.seed, chunk)) {
    const added = putInto(slots, drop);
    if (added.rest) return;
    slots = added.slots;
  }
  return {
    ...bag, slots, expedition: {
      ...world, chunks: { ...world.chunks, [key]: { ...chunkState, [meteoriteChestKey]: 1 } },
    },
  };
}
