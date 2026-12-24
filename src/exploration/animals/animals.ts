import { isSpaceDimension } from "../world/world";
import { chunkBiome, chunkKey, randomAt, type Chunk, type Expedition } from "../world/world";
import { scaledResourceCount } from "../world/resource-multipliers";

const species = {
  sheep: { name: "羊", weight: 12, min: 4, max: 4 },
  pig: { name: "猪", weight: 10, min: 4, max: 4 },
  chicken: { name: "鸡", weight: 10, min: 4, max: 4 },
  cow: { name: "牛", weight: 8, min: 4, max: 4 },
  horse: { name: "马", weight: 3, min: 2, max: 3 },
  wolf: { name: "狼", weight: 8, min: 1, max: 2 },
  ocelot: { name: "豹猫", weight: 2, min: 1, max: 1 },
  squid: { name: "鱿鱼", weight: 10, min: 4, max: 4 },
  imp: { name: "小恶魔", weight: 10, min: 8, max: 12 },
  bighorn: {name:"大角山羊",weight:12,min:4,max:4},
  boar: {name:"野猪",weight:10,min:4,max:4},
  deer: {name:"野鹿",weight:15,min:4,max:5},
  bird: {name:"小鸟",weight:15,min:4,max:8},
  squirrel: {name:"松鼠",weight:10,min:2,max:4},
  bunny: {name:"兔子",weight:10,min:4,max:5},
  raven: {name:"乌鸦",weight:10,min:1,max:2},
  penguin: {name:"企鹅",weight:10,min:4,max:4},
};
export type AnimalId = keyof typeof species;
export const animalQuestIds: Readonly<Record<AnimalId, string>> = {
  sheep: "Sheep", pig: "Pig", chicken: "Chicken", cow: "Cow",
  horse: "EntityHorse", wolf: "Wolf", ocelot: "Ozelot", squid: "Squid", imp: "Natura.Imp",
  bighorn:"TwilightForest.Bighorn Sheep", boar:"TwilightForest.Wild Boar", deer:"TwilightForest.Wild Deer",
  bird:"TwilightForest.Tiny Bird", squirrel:"TwilightForest.Forest Squirrel", bunny:"TwilightForest.Forest Bunny",
  raven:"TwilightForest.Forest Raven", penguin:"TwilightForest.Glacier Penguin",
};
type Animal = typeof species[AnimalId] & { id: AnimalId };
const base: Animal[] = (["sheep", "pig", "chicken", "cow"] as const).map((id) => ({ ...species[id], id }));
const horse: Animal = { ...species.horse, id: "horse" };
const wolf: Animal = { ...species.wolf, id: "wolf" };
const cat: Animal = { ...species.ocelot, id: "ocelot" };
const coldWolf = { ...wolf, min: 4, max: 4 };

const terrestrial: Record<string, { chance: number; extra?: Animal[] }> = {
  "16": { chance: .12 }, "26": { chance: .12 },
  "300": { chance: .18, extra: [coldWolf] },
  "301": { chance: .22, extra: [wolf] },
  "302": { chance: .22 }, "303": { chance: .22 },
  "304": { chance: .22, extra: [cat] },
  "313": { chance: .24, extra: [coldWolf] },
  "314": { chance: .32, extra: [{ ...wolf, weight: 5, min: 2, max: 3 }, { ...horse, weight: 5 }] },
  "315": { chance: .35, extra: [wolf] },
  "317": { chance: .30 },
  "319": { chance: .45, extra: [horse] },
  "320": { chance: .25 },
  "322": { chance: .30, extra: [cat] },
  "324": { chance: .35, extra: [wolf] },
  "326": { chance: .30, extra: [cat] },
};
const aquatic: Record<string, number> = {
  "300": .10, "301": .20, "302": .25, "303": .25, "304": .25,
  "306": .15, "307": .15, "308": .30, "309": .30, "310": .30,
};

export const animalKey = (id: AnimalId) => `animal/${id}`;
export const collectKey = (id: AnimalId, individual: number) => `animal/${id}/${individual}/ready`;

const animalHealth: Record<AnimalId, number> = {
  sheep: 8, pig: 10, chicken: 4, cow: 10, horse: 15, wolf: 8, ocelot: 10, squid: 10, imp: 40,
  bighorn:8, boar:10, deer:10, bird:4, squirrel:5, bunny:3, raven:10, penguin:10,
};

export const animalDamageKey = (id: AnimalId, individual: number) => `animal/${id}/${individual}/damage`;

export function animalCombat(world: Expedition, chunk: Chunk, id: AnimalId, individual: number) {
  const horseBonus = id === "horse"
    ? Math.floor(randomAt(world.seed, chunk.x, chunk.z, 12800 + individual * 2) * 8) +
      Math.floor(randomAt(world.seed, chunk.x, chunk.z, 12801 + individual * 2) * 9)
    : 0;
  const maxHealth = animalHealth[id] + horseBonus;
  const damage = world.chunks[chunkKey(chunk)]?.[animalDamageKey(id, individual)] ?? 0;
  return { maxHealth, health: Math.max(.01, maxHealth - damage / 100), armor: 0, attack: id === "wolf" ? 2 : 0 };
}

export function chunkAnimals(world: Expedition, chunk: Chunk) {
  if (isSpaceDimension(world.dimension)) return [];
  const nether = world.dimension === "nether";
  const biome = chunkBiome(world, chunk).id;
  const region = terrestrial[biome];
  const groups: { id: AnimalId; name: string; amount: number }[] = [];
  const roll = (salt: number) => randomAt(world.seed, chunk.x, chunk.z, salt);
  if (nether && roll(12100) < .15) groups.push({ id: "imp", name: species.imp.name, amount: 8 + Math.floor(roll(12102) * 5) });
  if(world.dimension==="twilight"){
    const ids:AnimalId[]=biome==="178"?["raven"]:biome==="186"||biome==="184"?[]:biome==="179"?["squid"]:biome==="176"?["penguin"]:
      ["bighorn","boar","chicken","deer","wolf","bird","squirrel","bunny","raven"];
    if(ids.length&&roll(12100)<.35){
      const pool=ids.map(id=>({...species[id],id,...(id==="wolf"?{weight:5,min:4,max:4}:{}),...(id==="raven"&&biome==="178"?{min:4,max:4}:{})}));
      let weight=roll(12101)*pool.reduce((sum,a)=>sum+a.weight,0);
      const animal=pool.find(a=>(weight-=a.weight)<0)!;
      groups.push({id:animal.id,name:animal.name,amount:animal.min+Math.floor(roll(12102)*(animal.max-animal.min+1))});
    }
  }
  if (!nether && world.dimension!=="twilight" && region && roll(12100) < region.chance) {
    const pool = [...base, ...(region.extra ?? [])];
    let weight = roll(12101) * pool.reduce((total, animal) => total + animal.weight, 0);
    const animal = pool.find((entry) => (weight -= entry.weight) < 0)!;
    const amount = animal.min + Math.floor(roll(12102) * (animal.max - animal.min + 1));
    groups.push({ id: animal.id, name: animal.name, amount });
  }
  if (!nether && roll(12103) < (aquatic[biome] ?? 0)) groups.push({ id: "squid", name: species.squid.name, amount: 4 });
  const used = world.chunks[chunkKey(chunk)];
  return groups.map((group) => {
    const killed = used?.[animalKey(group.id)] ?? 0;
    const amount = scaledResourceCount(world, "animals", group.amount);
    return { ...group, amount, killed, remaining: Math.max(0, amount - killed) };
  }).filter((group) => group.amount > 0);
}

export const animalCollection = {
  cow: { label: "挤奶", item: "minecraft:milk_bucket", cooldown: 60_000 },
  chicken: { label: "收蛋", item: "minecraft:egg", cooldown: 300_000 },
  sheep: { label: "剪毛", item: "minecraft:wool", cooldown: 90_000 },
  bighorn: { label: "剪毛", item: "minecraft:wool", cooldown: 90_000 },
} as const;

type Drop = readonly [id: string, min: number, max: number];
const drops: Record<AnimalId, readonly Drop[]> = {
  pig: [["minecraft:porkchop", 1, 3]],
  cow: [["minecraft:beef", 1, 3], ["minecraft:leather", 0, 2]],
  chicken: [["minecraft:chicken", 1, 1], ["minecraft:feather", 0, 2]],
  sheep: [["minecraft:wool", 1, 1], ["harvestcraft:muttonrawitem", 1, 3]],
  horse: [["minecraft:leather", 0, 2]],
  squid: [["minecraft:dye", 1, 3], ["harvestcraft:calamarirawitem", 1, 3]],
  bighorn:[["minecraft:wool",1,1],["harvestcraft:muttonrawitem",1,3]], boar:[["minecraft:porkchop",1,3]], deer:[["twilightforest:item.venisonraw",1,3],["minecraft:leather",0,2]],
  bird:[["minecraft:feather",0,2]], squirrel:[], bunny:[], raven:[["twilightforest:item.tffeather",0,2]], penguin:[["minecraft:feather",0,2]],
  wolf: [], ocelot: [], imp: [["natura:impmeat", 1, 3], ["natura:barleyfood@6", 2, 6]],
};

export function animalDrops(world: Expedition, chunk: Chunk, id: AnimalId, individual: number, now: number) {
  const ready = world.chunks[chunkKey(chunk)]?.[collectKey(id, individual)] ?? 0;
  return drops[id].flatMap(([item, min, max], index) => {
    if ((id === "sheep" || id === "bighorn") && item === "minecraft:wool" && ready > now) return [];
    const count = min + Math.floor(randomAt(world.seed, chunk.x, chunk.z, 12200 + individual * 8 + index) * (max - min + 1));
    return count ? [{ id: item, count }] : [];
  });
}
