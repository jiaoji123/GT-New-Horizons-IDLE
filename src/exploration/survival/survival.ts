import { assembledTool } from "../../recipes/tinkers/assembly";
import plants from "../gathering/mod-plants.json";
import type { Expedition } from "../world/world";
import { origin } from "../world/world";

export type Survival = { hp: number; hunger: number; saturation: number; xp: number; foods?: string[] };
const initial: Survival = { hp: 20, hunger: 100, saturation: 25, xp: 0 };
export const survivalOf = (world?: Expedition): Survival => world?.survival ?? initial;
export const maxHp = (state: Survival) => 20 + Math.floor((state.foods?.length ?? 0) / 50) * 2;

export function validSurvival(value: Survival | undefined) {
  return value === undefined || !!value &&
    Number.isSafeInteger(value.xp) && value.xp >= 0 && value.xp <= 1_000_000_000 &&
    Number.isFinite(value.hunger) && value.hunger >= 0 && value.hunger <= 100 &&
    Number.isFinite(value.saturation) && value.saturation >= 0 && value.saturation <= 100 &&
    Number.isFinite(value.hp) && value.hp > 0 &&
    (value.foods === undefined || (Array.isArray(value.foods) && value.foods.length <= 2048 &&
      value.foods.every((id) => typeof id === "string" && id.length <= 128))) &&
    value.hp <= maxHp(value);
}

export function spendEnergy(world: Expedition, amount = 1): Expedition {
  const state = survivalOf(world);
  return { ...world, survival: { ...state, saturation: Math.max(0, state.saturation - amount),
    hunger: Math.max(0, state.hunger - Math.max(0, amount - state.saturation)) } };
}

export function hurtCharacter(world: Expedition, damage: number): Expedition {
  const state = survivalOf(world);
  if (damage < state.hp) return { ...world, survival: { ...state, hp: state.hp - damage } };
  const hunger = Math.floor(state.hunger * .8);
  return { ...world, position: origin, survival: { ...state, hp: maxHp(state), hunger } };
}

export function recoveryTick(world: Expedition) {
  const state = survivalOf(world);
  if (state.hunger >= 40 && state.hp < maxHp(state)) {
    return { ...world, survival: { ...state, hp: Math.min(maxHp(state), state.hp + 1) } };
  }
  if (state.hunger === 0 && state.hp > 1) {
    return { ...world, survival: { ...state, hp: Math.max(1, state.hp - 2) } };
  }
  return world;
}

export function experienceBar(total: number) {
  const cumulative = (level: number) => level <= 15 ? level * 17 :
    level <= 30 ? 255 + (level - 15) * (34 + 3 * (level - 16)) / 2 :
    825 + (level - 30) * (124 + 7 * (level - 31)) / 2;
  let low = 0, high = 1;
  while (cumulative(high) <= total) high *= 2;
  while (high - low > 1) {
    const mid = Math.floor((high + low) / 2);
    if (cumulative(mid) <= total) low = mid;
    else high = mid;
  }
  return { level: low, progress: total - cumulative(low), needed: cumulative(low + 1) - cumulative(low) };
}

const swordDamage: Record<string, number> = { wooden: 4, golden: 4, stone: 5, iron: 6, diamond: 7 };
const armor: Record<string, readonly number[]> = {
  leather: [1, 3, 2, 1], golden: [2, 5, 3, 1], chainmail: [2, 5, 4, 1], iron: [2, 6, 5, 2], diamond: [3, 8, 6, 3],
};

export function playerCombat(gear: Expedition["gear"]) {
  const weapon = /^minecraft:(\w+)_sword$/.exec(gear.weapon?.resource.id ?? "");
  const defense = (["helm", "body", "legs", "boots"] as const).reduce((total, slot, index) => {
    const material = /^minecraft:([^_]+)_/.exec(gear[slot]?.resource.id ?? "")?.[1];
    return total + (material ? armor[material]?.[index] ?? 0 : 0);
  }, 0);
  const tool = gear.weapon && assembledTool(gear.weapon.resource);
  return { attack: 1 + (tool?.stats.Attack ?? (weapon ? swordDamage[weapon[1]] ?? 0 : 0)), defense };
}

export function armoredDamage(amount: number, armor: number) {
  return amount * (25 - Math.min(20, armor)) / 25;
}

// Values are food points and the original 1.7.10 saturation modifier.
const pantryCrops = new Set(["blackberry", "blueberry", "raspberry", "strawberry", "grape",
  "asparagus", "cantaloupe", "cucumber", "zucchini", "beet", "onion", "parsnip", "peanut", "radish",
  "sweetpotato", "turnip", "rhubarb", "celery", "garlic", "ginger", "broccoli", "cauliflower", "lettuce",
  "artichoke", "cabbage", "spinach", "bellpepper", "eggplant", "peas", "tomato", "pineapple", "kiwi", "cranberry"]);
const pamFood = [
  ...Object.values(plants.fruit).flat().map(({ id }) => id).filter((id) =>
    /^harvestcraft:[a-z]+item$/.test(id) && id !== "harvestcraft:maplesyrupitem"),
  ...plants.gardens.flatMap(({ pool }) => pool.filter((id) => pantryCrops.has(id.replace(/^harvestcraft:|item$/g, "")))),
];
export const foodValues: Readonly<Record<string, readonly [number, number]>> = {
  ...Object.fromEntries(pamFood.map((id) => [id, [2, .3] as const])),
  "minecraft:apple": [4, .3], "minecraft:bread": [5, .6], "minecraft:carrot": [4, .6],
  "minecraft:potato": [1, .3], "minecraft:baked_potato": [6, .6], "minecraft:melon": [2, .3],
  "minecraft:cookie": [2, .1], "minecraft:pumpkin_pie": [8, .3],
  "minecraft:porkchop": [3, .3], "minecraft:cooked_porkchop": [8, .8],
  "minecraft:beef": [3, .3], "minecraft:cooked_beef": [8, .8],
  "minecraft:chicken": [2, .3], "minecraft:cooked_chicken": [6, .6],
  "minecraft:fish": [2, .1], "minecraft:cooked_fished": [5, .6],
  "harvestcraft:muttonrawitem": [2, .3], "harvestcraft:muttoncookeditem": [6, .6],
  "harvestcraft:calamarirawitem": [2, .3], "harvestcraft:calamaricookeditem": [6, .6],
  "natura:berry": [1, .1], "natura:berry@1": [1, .1], "natura:berry@2": [1, .1], "natura:berry@3": [1, .1],
};

export function eatFood(state: Survival, id: string) {
  const food = foodValues[id];
  if (!food || state.hunger >= 100) return;
  const [points, saturation] = food;
  const hunger = Math.min(100, state.hunger + points * 5);
  const foods = state.foods?.includes(id) ? state.foods : [...(state.foods ?? []), id];
  return { ...state, foods, hunger, saturation: Math.min(100, state.saturation + points * saturation * 10) };
}
