import data from "./mod-plants.json";
import { chunkBiome, randomAt, type Chunk } from "../world/world";
import type { ResourceRule } from "./chunk-gathering";

export const naturaTrees = data.trees;

export function modPlants(seed: number, chunk: Chunk, biome: ReturnType<typeof chunkBiome>): ResourceRule[] {
  const tags = new Set<string>(biome.climate.tags);
  const forest = tags.has("FOREST") || biome.id === "324";
  const cold = tags.has("COLD");
  const wet = tags.has("WET");
  const plains = tags.has("PLAINS");
  const hills = tags.has("HILLS") || tags.has("MOUNTAIN");
  const roll = (salt: number) => randomAt(seed, chunk.x, chunk.z, salt);
  const coastal = tags.has("OCEAN") || tags.has("RIVER");
  const rules: ResourceRule[] = [];

  if (!tags.has("DEAD")) {
    const gardenHabitat: Record<string, boolean> = {
      berry: forest || hills || cold || wet,
      desert: tags.has("SANDY"),
      grass: plains && !cold,
      gourd: plains || forest,
      ground: hills || tags.has("MESA") || tags.has("SAVANNA"),
      herb: (forest && !cold) || wet,
      leafy: (forest && !cold) || wet,
      mushroom: (forest && !cold) || (tags.has("MOUNTAIN") && wet),
      stalk: ((plains || forest) && cold) || wet,
      textile: cold || hills || wet,
      tropical: wet || tags.has("HOT"),
      water: coastal && !cold,
    };
    data.gardens.forEach(({ type, id, name, pool }, index) => {
      if (!gardenHabitat[type] || (tags.has("OCEAN") && type !== "water")) return;
      const patches = Number(roll(11000 + index * 2) < 0.28) + Number(roll(11001 + index * 2) < 0.28);
      if (patches) rules.push({ id, name, min: patches, max: patches, pool, count: 3, action: "收获菜园", unit: "丛" });
    });

    const temperate = forest && !cold && !tags.has("SPOOKY") && !tags.has("MOUNTAIN") && !coastal;
    const tropical = (wet || tags.has("HOT")) && !plains && !tags.has("DRY") && !coastal;
    const fruitGroups = [
      { enabled: temperate, members: data.fruit.temperate, attempts: 15 },
      { enabled: tropical, members: data.fruit.tropical, attempts: 10 },
      { enabled: tags.has("OCEAN") && !cold, members: data.fruit.ocean, attempts: 10 },
      { enabled: tags.has("CONIFEROUS") && !coastal, members: data.fruit.coniferous, attempts: 15 },
    ];
    fruitGroups.forEach(({ enabled, members, attempts }, group) => {
      if (!enabled) return;
      const yieldById = new Map<string, number>();
      for (let attempt = 0; attempt < attempts; attempt++) {
        const salt = 11200 + group * 64 + 2 * attempt;
        if (roll(salt) >= 0.045) continue;
        const fruit = members[Math.floor(roll(salt + 1) * members.length)];
        yieldById.set(fruit.id, (yieldById.get(fruit.id) ?? 0) + 3);
      }
      for (const fruit of members) {
        const amount = yieldById.get(fruit.id);
        if (!amount) continue;
        const log = fruit.id === "harvestcraft:pampaperbark" || fruit.id === "harvestcraft:pamcinnamon";
        rules.push({
          id: fruit.id, name: fruit.name, min: amount, max: amount, action: log ? "采集原木" : "采收",
          plant: { item: fruit.wood, producePerPlant: 3, wood: { sapling: fruit.sapling, leaves: fruit.leaves, logs: 5 } },
        });
      }
    });
  }

  if (tags.has("OCEAN")) return rules;

  const { temperature: t, rainfall: r } = biome.climate;
  const inClimate = (minT: number, maxT: number, minR: number, maxR: number) =>
    t >= minT && t <= maxT && r >= minR && r <= maxR;
  const berries = [
    { name: "树莓", matches: inClimate(0.6, 2, 0.2, 0.93), rarity: 30 },
    { name: "蓝莓", matches: inClimate(0.3, 0.81, 0.3, 0.8), rarity: 34 },
    { name: "黑莓", matches: inClimate(0.5, 5, 0.6, 3), rarity: 48 },
    { name: "桑葚", matches: inClimate(0, 0.3, 0, 5), rarity: 40 },
  ];
  berries.forEach(({ name, matches, rarity }, index) => {
    if (!(matches && roll(11500 + index) < 1 / rarity) &&
      !(index === 2 && biome.climate.name === "Swampland" && roll(11509) < 1 / 16)) return;
    const id = index ? `natura:berry@${index}` : "natura:berry";
    const bush = index ? `natura:berrybush@${index}` : "natura:berrybush";
    rules.push({
      id, name: `${name}灌木`, min: 2, max: 5, action: "摘浆果",
      plant: { item: bush, producePerPlant: 1 },
    });
  });

  if (inClimate(0.11, 1, 0.11, 2)) {
    if (roll(11510) < 1 / 5) rules.push({ id: "natura:barleyfood", name: "野生大麦", min: 2, max: 6, extra: "natura:barley.seed" });
    if (roll(11511) < 1 / 12) rules.push({ id: "natura:barleyfood@3", name: "野生棉花", min: 2, max: 6, extra: "natura:barley.seed@1" });
  }
  if (roll(11512) < 1 / 12) rules.push({ id: "natura:bluebells", name: "蓝铃草", min: 1, max: 4 });
  if ((biome.id === "318" || biome.id === "323") && roll(11513) < 1 / 5) {
    rules.push({ id: "natura:saguaro", name: "巨型仙人掌", min: 1, max: 3, extra: "natura:saguaro.fruit" });
  }

  const habitats = new Set<string>();
  if (forest && !coastal) habitats.add("forest");
  if (plains && !forest) habitats.add("plains");
  if (hills) habitats.add("hills");
  if (tags.has("RIVER")) habitats.add("river");
  if (tags.has("SWAMP")) habitats.add("swamp");
  if (tags.has("JUNGLE") && !coastal) habitats.add("jungle");
  naturaTrees.forEach((tree, index) => {
    if (tree.habitats.some((habitat) => habitats.has(habitat)) && roll(11600 + index) < 1 / tree.rarity) {
      rules.push({ id: tree.id, name: tree.name, min: tree.logs, max: tree.logs * 2 });
    }
  });
  return rules;
}
