import type { Stack } from "../../../inventory/model";
import { chineseResourceName } from "../../../localization/resource-names";
import { cropProduct } from "./harvest";
import pam from "./plain-harvestcraft.json";

const dirt = ["minecraft:dirt", "minecraft:grass"];
const farmland = ["minecraft:farmland"];
const sand = ["minecraft:sand", "minecraft:sand@1"];
const nether = ["minecraft:netherrack"];
const mushrooms = ["minecraft:mycelium", "minecraft:dirt@2"];
const water = ["minecraft:water", "minecraft:water_bucket"];
type Drop = readonly [id: string, count: number | ((roll: number) => number)];
type Crop = { seconds: number; soils: readonly string[]; drops: readonly Drop[] };
const crops = new Map<string, Crop>();
const register = (id: string, soils: readonly string[], seconds: number, ...drops: Drop[]) => {
  crops.set(id, { soils, seconds, drops });
};
const variant = (id: string, number: number) => number ? id + "@" + number : id;
export const plainCropId = (id: string) => id.toLowerCase().replace(/@0$/, "");
export const plainCrop = (id: string) => crops.get(plainCropId(id));
export const plainCropSoil = (id: string) => plainSoils.has(plainCropId(id));
export const plainCropSupports = (plant: string, soil?: string) => !!soil && !!plainCrop(plant)?.soils.includes(plainCropId(soil));
export const isBoneMeal = (id: string) => plainCropId(id) === "minecraft:dye@15";
export const DARK_OAK_SAPLING = "minecraft:sapling@5";

register("minecraft:wheat_seeds", farmland, 90, ["minecraft:wheat", 1], ["minecraft:wheat_seeds", 1]);
register("minecraft:carrot", farmland, 90, ["minecraft:carrot", 2]);
register("minecraft:potato", farmland, 90, ["minecraft:potato", 2]);
register("minecraft:pumpkin_seeds", farmland, 120, ["minecraft:pumpkin", 1]);
register("minecraft:melon_seeds", farmland, 120, ["minecraft:melon", 4]);
register("minecraft:reeds", [...dirt, ...sand], 90, ["minecraft:reeds", 2]);
register("minecraft:cactus", sand, 90, ["minecraft:cactus", 2]);
register("minecraft:dye@3", ["minecraft:log@3"], 75, ["minecraft:dye@3", 3]);
register("minecraft:nether_wart", ["minecraft:soul_sand"], 120, ["minecraft:nether_wart", 2]);
for (const id of ["minecraft:brown_mushroom", "minecraft:red_mushroom"]) register(id, mushrooms, 150, [id, 2]);

["minecraft:log", "minecraft:log@1", "minecraft:log@2", "minecraft:log@3", "minecraft:log2", "minecraft:log2@1"]
  .forEach((log, index) => register(variant("minecraft:sapling", index), dirt,
    index === 3 || index === 5 ? 180 : 150, [log, [5, 7, 6, 9, 6, 12][index]],
    ...(index === 0 ? [["minecraft:apple", 1] as const] : [])));

register("etfuturum:beetroot_seeds", farmland, 90, ["etfuturum:beetroot", 1], ["etfuturum:beetroot_seeds", 1]);
register("etfuturum:sapling", dirt, 180, ["etfuturum:mangrove_log", 6]);
register("etfuturum:sapling@1", dirt, 150, ["etfuturum:cherry_log", 6]);
const rubberBonus = (roll: number) => roll < 0.15 ? 0 : roll < 0.85 ? 1 : 2;
register("ic2:blockrubsapling", dirt, 150, ["ic2:blockrubwood", 5],
  ["ic2:blockrubsapling", rubberBonus], ["ic2:itemharz", rubberBonus]);
register("thaumcraft:blockcustomplant", dirt, 210, ["thaumcraft:blockmagicallog", 12]);
register("thaumcraft:blockcustomplant@1", dirt, 210, ["thaumcraft:blockmagicallog@1", 10]);

register("natura:barley.seed", farmland, 90, ["natura:barleyfood", 2]);
register("natura:barley.seed@1", farmland, 90, ["natura:barleyfood@3", 2]);
register("natura:saguaro", sand, 150, ["natura:saguaro", 1], ["natura:saguaro.fruit", 1]);
for (let index = 0; index < 4; index++) {
  register(variant("natura:berrybush", index), dirt, 105, [variant("natura:berry", index), 2]);
  register(variant("natura:netherberrybush", index), [...nether, "minecraft:soul_sand"], 135, [variant("natura:berry.nether", index), 2]);
}
["natura:redwood@1", "natura:tree", "natura:tree@3", "natura:tree@1", "natura:tree@2", "natura:bloodwood",
  "natura:dark tree", "natura:dark tree@1"].forEach((id, index) =>
  register(variant("natura:florasapling", index), index < 4 ? dirt : nether, index < 4 ? 180 : 210,
    [id, [24, 8, 5, 6, 6, 8, 6, 6][index]]));
["natura:rare tree", "natura:rare tree@1", "natura:rare tree@2", "natura:rare tree@3", "natura:willow"]
  .forEach((id, index) => register(variant("natura:rare sapling", index), index === 2 || index === 3 ? nether : dirt,
    index === 2 || index === 3 ? 210 : 180, [id, [7, 7, 10, 9, 7][index]]));

["minecraft:apple", "minecraft:log", "biomesoplenty:bamboo", "biomesoplenty:logs2@1",
  "biomesoplenty:logs1@2", "biomesoplenty:logs3@2", "biomesoplenty:logs1@3", "biomesoplenty:logs2",
  "minecraft:log", "biomesoplenty:logs1", "biomesoplenty:logs1@1", "minecraft:log", "biomesoplenty:logs1@1",
  "biomesoplenty:logs4@1", "biomesoplenty:logs4@2", "biomesoplenty:food@8"].forEach((id, index) =>
  register(variant("biomesoplenty:saplings", index), index === 13 ? nether : dirt,
    index === 2 ? 90 : index === 13 ? 210 : 180, [id, [0, 2, 15].includes(index) ? 3 : 6]));

const witchery: Array<[string, string]> = [["belladonna", "witchery:ingredient@21"], ["mandrake", "witchery:ingredient@22"],
  ["snowbell", "minecraft:snowball"], ["wolfsbane", "witchery:ingredient@156"], ["wormwood", "witchery:ingredient@111"]];
for (const [seed, reward] of witchery) register("witchery:seeds" + seed, farmland, 120, [reward, 1]);
register("witchery:seedsartichoke", water, 120, ["witchery:ingredient@69", 1]);
for (let index = 0; index < 3; index++)
  register(variant("witchery:witchsapling", index), dirt, 180, [variant("witchery:witchlog", index), 6]);

for (const { id, seconds, output, count, tree } of pam)
  register(id, tree ? dirt : farmland, seconds, [id === "harvestcraft:pammaplesapling" ? "harvestcraft:maplesyrupitem" : output, count]);

const plainSoils = new Set([...crops.values()].flatMap((crop) => [...crop.soils]));
export function plainCropDrops(id: string, random: () => number): Stack[] {
  return (plainCrop(id)?.drops ?? []).flatMap(([id, quantity]) => {
    const count = typeof quantity === "number" ? quantity : quantity(random());
    if (count === 0) return [];
    return [{ count, resource: cropProduct(id) ?? { id, kind: "item", recipeCount: 0,
      translatedName: chineseResourceName({ id, kind: "item" }) ?? (id === "etfuturum:mangrove_log" ? "红树原木" : undefined) },
    }];
  });
}
