import { netherFortressAt } from "../world/structures";
import { randomAt, type Chunk, type Expedition } from "../world/world";
import type { ResourceRule } from "./chunk-gathering";

const trees = [
  { id: "natura:bloodwood", name: "血树", sapling: "natura:florasapling@5", leaves: "natura:floraleavesnocolor@2", logs: 14, rarity: 14, biomes: ["8", "117"] },
  { id: "natura:tree@2", name: "幽魂树", sapling: "natura:florasapling@4", leaves: "natura:floraleavesnocolor@1", logs: 8, rarity: 10, biomes: ["8", "128"] },
  { id: "natura:dark tree", name: "黑暗树", sapling: "natura:florasapling@6", leaves: "natura:dark leaves", logs: 8, rarity: 10, biomes: ["8", "137", "138"] },
  { id: "natura:dark tree@1", name: "熔融树", sapling: "natura:florasapling@7", leaves: "natura:dark leaves@3", logs: 7, rarity: 30, biomes: ["8", "136"] },
  { id: "biomesoplenty:logs4@1", name: "地狱皮原木", sapling: "biomesoplenty:saplings@13", leaves: "biomesoplenty:leaves4", logs: 6, rarity: 10, biomes: ["138"] },
];
export const netherTrees = Object.fromEntries(trees.map(({ id, sapling, leaves, logs }) => [id, { sapling, leaves, logs }]));

export function netherGatherables(world: Expedition, chunk: Chunk, biome: string, category: "surface" | "blocks"): ResourceRule[] {
  const roll = (salt: number) => randomAt(world.seed, chunk.x, chunk.z, salt);
  if (category === "blocks") {
    const rules: ResourceRule[] = [
      { id: "minecraft:netherrack", name: "地狱岩", min: 1024, max: 4096, tool: "pickaxe" },
      { id: "minecraft:soul_sand", name: "灵魂沙", min: 16, max: biome === "136" ? 512 : 128, shovel: "faster" },
      { id: "minecraft:gravel", name: "沙砾", min: 0, max: 96, shovel: "faster" },
      { id: "minecraft:glowstone", name: "萤石", min: 0, max: 48, drop: "minecraft:glowstone_dust", count: 3 },
      { id: "minecraft:lava_bucket", name: "岩浆", min: 32, max: 512, bucket: true, action: "装岩浆", unit: "桶" },
    ];
    if (netherFortressAt(world, chunk)) rules.push({ id: "minecraft:nether_brick", name: "下界砖块", min: 128, max: 512, tool: "pickaxe" });
    if (biome === "117") rules.push({ id: "biomesoplenty:flesh", name: "肉块", min: 64, max: 256 });
    if (biome === "137") rules.push({ id: "biomesoplenty:ash", name: "灰烬块", min: 32, max: 128, shovel: "faster" });
    if (biome === "138") rules.push({ id: "biomesoplenty:overgrownnetherrack", name: "地狱苔石", min: 32, max: 160, tool: "pickaxe" });
    if (biome === "94") rules.push({ id: "minecraft:packed_ice", name: "浮冰", min: 32, max: 256, tool: "pickaxe" });
    return rules;
  }
  const rules: ResourceRule[] = [];
  trees.forEach((tree, index) => {
    if (!tree.biomes.includes(biome) || roll(19000 + index) >= 1 / tree.rarity) return;
    const count = tree.logs * (1 + Math.floor(roll(19020 + index) * 3));
    rules.push({ id: tree.id, name: tree.name, min: count, max: count });
  });
  const berryNames = ["枯萎莓", "黄昏莓", "天莓", "刺莓"];
  berryNames.forEach((name, index) => {
    if (roll(19100 + index) >= 1 / 18) return;
    const suffix = index ? "@" + index : "";
    rules.push({ id: "natura:berry.nether" + suffix, name, min: 3, max: 12,
      plant: { item: "natura:netherberrybush" + suffix, producePerPlant: 3 }, action: "摘浆果" });
  });
  if (roll(19200) < 1 / 40) rules.push({ id: "natura:thornvines", name: "荊藤", min: 1, max: 12, tool: "shears" });
  if (roll(19201) < .08) rules.push({ id: "natura:cloud@3", name: "硫云", min: 4, max: 24 });
  const mushrooms = ["绿色", "紫色", "蓝色"];
  mushrooms.forEach((name, index) => {
    if (roll(19210 + index) < (biome === "138" ? .6 : .12))
      rules.push({ id: "natura:glowshroom" + (index ? "@" + index : ""), name: name + "荧光菇", min: 1, max: 8 });
  });
  rules.push({ id: "minecraft:brown_mushroom", name: "棕色蘑菇", min: 0, max: 5 },
    { id: "minecraft:red_mushroom", name: "红色蘑菇", min: 0, max: 5 });
  if (netherFortressAt(world, chunk)) rules.push({ id: "minecraft:nether_wart", name: "地狱疣", min: 1, max: 12 });
  return rules;
}
