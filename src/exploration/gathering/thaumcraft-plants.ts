import type { Chunk, Expedition } from "../world/world";
import { randomAt } from "../world/world";
import type { ResourceRule } from "./chunk-gathering";

export const thaumcraftTrees = {
  "thaumcraft:blockmagicallog": { sapling: "thaumcraft:blockcustomplant", leaves: "thaumcraft:blockmagicalleaves", logs: 12 },
  "thaumcraft:blockmagicallog@1": { sapling: "thaumcraft:blockcustomplant@1", leaves: "thaumcraft:blockmagicalleaves@1", logs: 10 },
};
export const TAINTED_LAND = "193";
const MAGICAL_FOREST = "192";

export function thaumcraftPlants(world: Expedition, chunk: Chunk, biome: {
  id: string;
  climate: { tags: readonly string[] };
}): ResourceRule[] {
  if ((world.worldgenVersion ?? 1) < 2) return [];
  const { id, climate } = biome;
  const magical = id === MAGICAL_FOREST;
  const rolls = (salt: number) => randomAt(world.seed, chunk.x, chunk.z, salt);
  const hit = (salt: number, weight: number) => Math.floor(rolls(salt) * 10_000) < weight;
  const quantity = (salt: number, max: number) => 1 + Math.floor(rolls(salt) * max);
  const result: ResourceRule[] = [];
  const add = (item: string, name: string, count: number) => result.push({ id: item, name, min: count, max: count });
  const tags = climate.tags;
  const forestedLand = (tags.includes("FOREST") || tags.includes("JUNGLE") || tags.includes("SWAMP")) &&
    !tags.includes("SANDY") && !tags.includes("OCEAN") && !tags.includes("RIVER");
  if (hit(15101, magical ? 4000 : forestedLand ? 250 : 0))
    add("thaumcraft:blockmagicallog", "宏伟之木", thaumcraftTrees["thaumcraft:blockmagicallog"].logs *
      quantity(15102, magical ? 2 : 1));
  const silverwood = hit(15103, magical ? 3000 : id !== TAINTED_LAND && tags.includes("MAGICAL") ? 150 : 0);
  if (silverwood) {
    add("thaumcraft:blockmagicallog@1", "银树", thaumcraftTrees["thaumcraft:blockmagicallog@1"].logs *
      quantity(15104, magical ? 2 : 1));
    if (hit(15105, 7000)) add("thaumcraft:blockcustomplant@2", "水银花", quantity(15106, 4));
  }
  // RWG Hot Desert exports temperature 1.0, so its biome ID identifies the hot sandy habitat.
  if ((id === "318" || id === "2") && hit(15107, 330))
    add("thaumcraft:blockcustomplant@3", "火焰草", quantity(15108, 4));
  if (magical && hit(15109, 4500)) add("thaumcraft:blockcustomplant@5", "纤毛菇", quantity(15110, 5));
  return result;
}

export function taintFeatures(world: Expedition, chunk: Chunk): string[] {
  if ((world.worldgenVersion ?? 1) < 2) return [];
  const { seed } = world;
  const features: string[] = [];
  if (randomAt(seed, chunk.x, chunk.z, 15111) < 0.8) features.push("腐化植被");
  if (randomAt(seed, chunk.x, chunk.z, 15112) < 0.12) features.push("孢子梗");
  return features;
}
