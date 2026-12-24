import { isSpaceDimension } from "../world/world";
import { netherFortressAt } from "../world/structures";
import { armoredDamage, hurtCharacter, playerCombat, spendEnergy, survivalOf } from "../survival/survival";
import { chunkBiome, chunkKey, randomAt, type Chunk, type Expedition } from "../world/world";
import { scaledResourceCount } from "../world/resource-multipliers";

type Loot = readonly [id: string, max: number, min?: number];
type Monster = { id: string; name: string; hp: number; armor: number; attack: number; xp: number; weight: number; infernalHp: number; loot: Loot[] };
const monsters: Monster[] = [
  { id: "Zombie", name: "僵尸", hp: 20, armor: 2, attack: 3, xp: 5, weight: 100, infernalHp: 20,
    loot: [["minecraft:rotten_flesh", 2]] },
  { id: "Skeleton", name: "骷髅", hp: 20, armor: 0, attack: 4, xp: 5, weight: 100, infernalHp: 20,
    loot: [["minecraft:bone", 2], ["minecraft:arrow", 2]] },
  { id: "Spider", name: "蜘蛛", hp: 16, armor: 0, attack: 2, xp: 5, weight: 100, infernalHp: 16,
    loot: [["minecraft:string", 2], ["minecraft:spider_eye", 1]] },
  { id: "Creeper", name: "苦力怕", hp: 20, armor: 0, attack: 12, xp: 5, weight: 100, infernalHp: 20,
    loot: [["minecraft:gunpowder", 2]] },
  { id: "Enderman", name: "末影人", hp: 40, armor: 0, attack: 7, xp: 5, weight: 10, infernalHp: 80,
    loot: [["minecraft:ender_pearl", 1]] },
  { id: "Witch", name: "女巫", hp: 26, armor: 0, attack: 6, xp: 5, weight: 5, infernalHp: 26,
    loot: [["minecraft:glass_bottle", 2], ["minecraft:redstone", 2], ["minecraft:glowstone_dust", 2]] },
  { id: "Slime", name: "史莱姆", hp: 4, armor: 0, attack: 2, xp: 2, weight: 100, infernalHp: 1,
    loot: [["minecraft:slime_ball", 2]] },
] satisfies Monster[];

const netherMonsters: Monster[] = [
  { id: "PigZombie", name: "僵尸猪人", hp: 20, armor: 2, attack: 8, xp: 5, weight: 100, infernalHp: 20, loot: [["minecraft:rotten_flesh", 1], ["minecraft:gold_nugget", 1]] },
  { id: "Ghast", name: "恶魂", hp: 10, armor: 0, attack: 6, xp: 5, weight: 50, infernalHp: 10, loot: [["minecraft:ghast_tear", 1], ["minecraft:gunpowder", 2]] },
  { id: "LavaSlime", name: "岩浆怪", hp: 16, armor: 12, attack: 6, xp: 4, weight: 1, infernalHp: 16, loot: [["minecraft:magma_cream", 1]] },
  { id: "Blaze", name: "烈焰人", hp: 20, armor: 0, attack: 6, xp: 10, weight: 10, infernalHp: 20, loot: [["minecraft:blaze_rod", 1]] },
  { id: "Skeleton", name: "凋灵骷髅", hp: 20, armor: 0, attack: 8, xp: 5, weight: 8, infernalHp: 20, loot: [["minecraft:coal", 1], ["minecraft:bone", 2]] },
  { id: "Natura.NitroCreeper", name: "硝化苦力怕", hp: 20, armor: 0, attack: 16, xp: 5, weight: 8, infernalHp: 20, loot: [["minecraft:gunpowder", 5, 2]] },
  { id: "Natura.FlameSpider", name: "烈焰蜘蛛", hp: 50, armor: 0, attack: 4, xp: 5, weight: 10, infernalHp: 50, loot: [["natura:barleyfood@7", 4, 2]] },
  { id: "Natura.FlameSpiderBaby", name: "幼年烈焰蜘蛛", hp: 16, armor: 0, attack: 2, xp: 5, weight: 7, infernalHp: 16, loot: [["natura:barleyfood@7", 4, 2]] },
] satisfies Monster[];

const twilightMonsters: Monster[] = [
  {id:"TwilightForest.Twilight Kobold",name:"地精",hp:13,armor:0,attack:4,xp:5,weight:10,infernalHp:13,loot:[["minecraft:wheat",2]]},
  {id:"TwilightForest.Mist Wolf",name:"迷雾狼",hp:30,armor:0,attack:6,xp:5,weight:10,infernalHp:30,loot:[]},
  {id:"TwilightForest.Skeleton Druid",name:"骷髅德鲁伊",hp:20,armor:0,attack:4,xp:5,weight:10,infernalHp:20,loot:[["twilightforest:item.torchberries",2],["minecraft:bone",2]]},
  {id:"TwilightForest.King Spider",name:"国王蜘蛛",hp:30,armor:0,attack:6,xp:5,weight:10,infernalHp:30,loot:[["minecraft:string",2],["minecraft:spider_eye",1]]},
  {id:"TwilightForest.Yeti",name:"雪人",hp:20,armor:0,attack:4,xp:5,weight:20,infernalHp:20,loot:[["twilightforest:item.arcticfur",2]]},
  {id:"TwilightForest.WinterWolf",name:"寒冬狼",hp:30,armor:0,attack:6,xp:5,weight:5,infernalHp:30,loot:[["twilightforest:item.arcticfur",2]]},
  {id:"TwilightForest.Mosquito Swarm",name:"成群的蚊子",hp:12,armor:0,attack:3,xp:5,weight:10,infernalHp:12,loot:[]},
  {id:"TwilightForest.Troll",name:"洞穴巨魔",hp:30,armor:0,attack:7,xp:5,weight:10,infernalHp:30,loot:[["twilightforest:item.magicbeans",1]]},
];
function twilightPool(id:string):Monster[]{
 const t=(name:string)=>twilightMonsters.find(m=>m.id==="TwilightForest."+name)!;
 const v=(name:string,weight:number)=>({...monsters.find(m=>m.id===name)!,weight});
 const base=[v("Spider",10),v("Zombie",10),v("Skeleton",10),v("Creeper",1),v("Slime",10),v("Enderman",1),t("Twilight Kobold")];
 if(id==="171"||id==="172")return [v("Enderman",1),v("Zombie",5),v("Skeleton",5),t("Mist Wolf"),t("Skeleton Druid"),t("King Spider"),t("Twilight Kobold"),v("Witch",1)];
 if(id==="196")return [t("Yeti"),t("WinterWolf")];
 if(id==="185"||id==="175")return [t("Mosquito Swarm"),v("Creeper",10),v("Zombie",10)];
 if(id==="177")return [...base,t("Troll")];
 return base;
}
const affixes = ["狂暴", "壁垒", "复仇", "重生", "再生", "饥饿", "剧毒", "燃烧", "虚弱", "凋零",
  "炼金", "雷暴", "窒息", "蛛网", "冲刺"] as const;
type Affix = typeof affixes[number];

export function chunkMonsters(world: Expedition, chunk: Chunk) {
  if (isSpaceDimension(world.dimension)) return [];
  const tags: readonly string[] = chunkBiome(world, chunk).climate.tags;
  const key = chunkKey(chunk);
  const state = world.chunks[key];
  const slimeChunk = randomAt(world.seed, chunk.x, chunk.z, 12999) < .1;
  const nether = world.dimension === "nether";
  const fortress = !!netherFortressAt(world, chunk);
  const twilight=world.dimension==="twilight";
  const pool = twilight ? twilightPool(chunkBiome(world,chunk).id) : nether ? netherMonsters.filter((mob) => fortress || !["Blaze", "Skeleton"].includes(mob.id)) : monsters.filter((monster) => monster.id !== "Slime" || tags.includes("SWAMP") || slimeChunk);
  const water = tags.includes("OCEAN") || tags.includes("RIVER");
  const chance = twilight ? (water ? .10 : .55) : nether ? .65 : water ? .10 : tags.includes("FOREST") || tags.includes("JUNGLE") ? .55 : .40;
  const roll = (salt: number) => randomAt(world.seed, chunk.x, chunk.z, salt);
  const spawned = [0, 1, 2].flatMap((index) => {
    const salt = 13000 + index * 128;
    if (roll(salt) >= chance / (index + 1)) return [];
    let weight = roll(salt + 1) * pool.reduce((total, mob) => total + mob.weight, 0);
    const mob = pool.find((entry) => (weight -= entry.weight) < 0)!;
    let rank = "";
    const traits: Affix[] = [];
    if (mob.id === "Witch" || roll(salt + 2) < .05) {
      const ultra = roll(salt + 3) < .1;
      const inferno = ultra && roll(salt + 4) < 1 / 7;
      rank = inferno ? "地狱" : ultra ? "超级" : "精英";
      const [min, max] = inferno ? [8, 15] : ultra ? [5, 10] : [2, 5];
      const count = min + Math.floor(roll(salt + 5) * (max - min + 1));
      const available = [...affixes];
      for (let i = 0; i < count; i++) {
        traits.push(...available.splice(Math.floor(roll(salt + 6 + i) * available.length), 1));
      }
    }
    const maxHealth = Math.round((rank ? mob.infernalHp * traits.length * 1.8 : mob.hp) * 100);
    return [{ ...mob, index, traits, rank, maxHealth }];
  });
  return Array.from({ length: scaledResourceCount(world, "combat", spawned.length) }, (_, position) => {
    const mob = spawned[position % spawned.length];
    const index = mob.index + 3 * Math.floor(position / spawned.length);
    return { ...mob, index, health: Math.max(1, mob.maxHealth - (state?.[`mob/${index}/damage`] ?? 0)),
      round: state?.[`mob/${index}/round`] ?? 0, revived: !!state?.[`mob/${index}/revived`] };
  }).filter(({ index }) => !state?.[`mob/${index}/dead`]);
}

export function strikeMonster(world: Expedition, target: ReturnType<typeof chunkMonsters>[number], debug = false) {
  const chunk = world.position;
  const key = chunkKey(chunk);
  const prefix = `mob/${target.index}/`;
  const data = { ...world.chunks[key] };
  const state = survivalOf(world);
  const { attack, defense } = playerCombat(world.gear);
  const has = (affix: Affix) => target.traits.includes(affix);
  const round = target.round + 1;
  const hit = armoredDamage(Math.max(0, attack - Number(has("虚弱") && round % 3 === 0)), target.armor) * (has("壁垒") ? .5 : 1);
  let health = target.health - Math.round(hit * 100);
  if (health <= 0 && has("重生") && !target.revived) {
    health = target.maxHealth;
    data[prefix + "revived"] = 1;
  }
  const killed = health <= 0;
  const creeper = target.id === "Creeper" || target.id === "Natura.NitroCreeper";
  const exploded = !killed && creeper && round % 3 === 0;
  const roll = (salt: number) => randomAt(world.seed, chunk.x, chunk.z, 13600 + target.index * 100 + salt);
  const retaliates = !killed && (!creeper || exploded);
  const normalHit = retaliates ? armoredDamage(has("狂暴") ? Math.min(12, target.attack * 2) : target.attack, defense) : 0;
  const effects = retaliates ? Number(has("燃烧")) + Number(has("凋零")) + Number(has("窒息")) +
    Number(has("剧毒") && state.hp > 1) + Number(has("炼金") && round % 3 === 0) +
    2 * Number(has("雷暴") && round % 4 === 0) + Number(has("冲刺") && round % 2 === 0) : 0;
  const damage = debug ? 0 : normalHit + effects + (has("复仇") ? hit * .5 : 0);
  const died = damage >= state.hp;
  const clear = killed || exploded;
  if (clear) {
    data[prefix + "dead"] = 1;
    delete data[prefix + "damage"];
    delete data[prefix + "round"];
    delete data[prefix + "revived"];
  } else {
    if (has("再生")) health = Math.min(target.maxHealth, health + 100);
    if (health < target.maxHealth) data[prefix + "damage"] = target.maxHealth - health;
    else delete data[prefix + "damage"];
    data[prefix + "round"] = round;
  }
  const loot = killed ? target.loot.flatMap(([id, max, min = 0], i) => {
    const count = min + Math.floor(roll(i) * (max - min + 1));
    return count ? [{ id, count }] : [];
  }) : [];
  if (killed && world.dimension === "nether" && target.id === "Skeleton" && roll(99) < .025) loot.push({ id: "minecraft:skull@1", count: 1 });
  const xp = killed ? target.xp + (target.rank ? 25 : 0) : 0;
  let next: Expedition = { ...world, chunks: { ...world.chunks, [key]: data },
    survival: { ...state, xp: Math.min(1_000_000_000, state.xp + xp) } };
  if (!debug) next = spendEnergy(next, 1 + Number(retaliates && has("饥饿")) + Number(retaliates && has("蛛网") && round % 3 === 0));
  if (damage) next = hurtCharacter(next, damage);
  return { world: next, loot, killed, exploded, died, xp, hit, damage };
}
