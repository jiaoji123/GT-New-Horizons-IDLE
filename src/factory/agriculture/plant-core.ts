import type { IndexedResource } from "../../items/types";
import {
  DEFAULT_PLANT,
  hasPlantDefinition,
  plantDefinition,
  type PlantDefinition,
  type PlantDrop,
} from "./definitions";
import { harvestDevice } from "./harvest-devices";

/** Each drop holds this many items before the card stops harvesting that item. */
export const PLANT_SLOT_CAPACITY = 64;

export interface PlantState {
  plantId: string;
  /** `null` harvests every drop of the plant; an id harvests only that one. */
  outputId: string | null;
  buffer: Record<string, number>;
  harvester?: { resource: IndexedResource; progress: number; enabled?: boolean };
}

export function createPlant(plantId = DEFAULT_PLANT.id): PlantState {
  const definition = plantDefinition(plantId);
  return {
    plantId: definition.id,
    outputId: null,
    buffer: Object.fromEntries(definition.drops.map((drop) => [drop.id, 0])),
  };
}

/** A plant's drops in output order: guaranteed first, then the heavier ones. */
export function orderedDrops(definition: PlantDefinition): readonly PlantDrop[] {
  return [...definition.drops].sort(
    (a, b) => Number(!!b.guaranteed) - Number(!!a.guaranteed) || b.weight - a.weight,
  );
}

/** The drops the card harvests and shows, top of the output rail first. */
export function plantDrops(plant: PlantState): readonly PlantDrop[] {
  const definition = plantDefinition(plant.plantId);
  return plant.outputId
    ? orderedDrops(definition).filter((drop) => drop.id === plant.outputId)
    : orderedDrops(definition);
}

/** Share of harvests that yield this drop, with the guaranteed drops counted as always. */
export function dropChance(definition: PlantDefinition, drop: PlantDrop): number {
  if (drop.guaranteed) return 1;
  const total = definition.drops.reduce(
    (sum, item) => (item.guaranteed ? sum : sum + item.weight),
    0,
  );
  return total ? drop.weight / total : 0;
}

export const canHarvest = (plant: PlantState) =>
  plantDrops(plant).some((drop) => plant.buffer[drop.id] < PLANT_SLOT_CAPACITY);

export const plantBufferEmpty = (plant: PlantState) =>
  Object.values(plant.buffer).every((count) => count === 0);

/** Switching plants drops the old outputs, so it is only allowed once they are taken out; the harvester stays in place. */
export function switchPlant(plant: PlantState, plantId: string): PlantState {
  if (!hasPlantDefinition(plantId) || plantId === plant.plantId || !plantBufferEmpty(plant) ||
      plantDefinition(plantId).dimension !== plantDefinition(plant.plantId).dimension) return plant;
  const next = createPlant(plantId);
  return plant.harvester ? { ...next, harvester: plant.harvester } : next;
}

const addOne = (plant: PlantState, id: string): PlantState => ({
  ...plant,
  buffer: { ...plant.buffer, [id]: plant.buffer[id] + 1 },
});

/**
 * One harvest yields every guaranteed drop in the plant (its log, or the cane) and, when the plant has others, one
 * more drop drawn by weight. Slots that are full are skipped, so a tree never overfills its own output.
 */
export function harvestPlant(
  plant: PlantState,
  roll: number,
): { plant: PlantState; drops: { id: string; amount: number }[] } {
  if (!Number.isFinite(roll) || roll < 0 || roll >= 1) throw new Error("随机数需要在0到1之间");
  const open = plantDrops(plant).filter((drop) => plant.buffer[drop.id] < PLANT_SLOT_CAPACITY);
  if (!open.length) return { plant, drops: [] };
  let next = plant;
  const drops: { id: string; amount: number }[] = [];
  for (const drop of open) {
    if (!drop.guaranteed) continue;
    next = addOne(next, drop.id);
    drops.push({ id: drop.id, amount: 1 });
  }
  const extras = open.filter((drop) => !drop.guaranteed);
  if (extras.length) {
    const total = extras.reduce((sum, drop) => sum + drop.weight, 0);
    let point = roll * total;
    let chosen = extras[extras.length - 1];
    for (const drop of extras) {
      if (point < drop.weight) {
        chosen = drop;
        break;
      }
      point -= drop.weight;
    }
    next = addOne(next, chosen.id);
    drops.push({ id: chosen.id, amount: 1 });
  }
  return { plant: next, drops };
}

// Transport drains this buffer; taking output must never harvest in its place.
export function takePlantOutput(plant: PlantState, id: string, count: number) {
  if (!Number.isSafeInteger(count) || count < 1) return { plant, amount: 0 };
  if (!Object.hasOwn(plant.buffer, id)) return { plant, amount: 0 };
  const amount = Math.min(count, plant.buffer[id]);
  return {
    plant: amount ? { ...plant, buffer: { ...plant.buffer, [id]: plant.buffer[id] - amount } } : plant,
    amount,
  };
}

export function advancePlantHarvest(
  plant: PlantState,
  seconds: number,
  random: () => number,
): PlantState {
  const device = harvestDevice(plant.harvester?.resource);
  if (
    !device ||
    !plant.harvester ||
    plant.harvester.enabled === false ||
    !Number.isFinite(seconds) ||
    seconds <= 0
  )
    return plant;
  if (!canHarvest(plant))
    return plant.harvester.progress ? { ...plant, harvester: { ...plant.harvester, progress: 0 } } : plant;
  const budget = plant.harvester.progress + Math.min(1, seconds) * device.speed;
  let next = plant;
  const count = Math.floor(budget + 1e-9);
  for (let i = 0; i < count; i++) {
    const result = harvestPlant(next, random());
    if (!result.drops.length) break;
    next = result.plant;
  }
  const progress = canHarvest(next) ? Math.max(0, budget - count) : 0;
  return { ...next, harvester: { ...plant.harvester, progress } };
}

/**
 * Rebuilds a stored plant against its current drop table, so a save written before a drop changed still loads: known
 * items keep their counts, new ones start empty and removed ones are dropped.
 */
export function repairPlantState(value: unknown): unknown {
  if (!value || typeof value !== "object") return value;
  const plant = value as Partial<PlantState>;
  if (typeof plant.plantId !== "string" || !hasPlantDefinition(plant.plantId)) return value;
  const definition = plantDefinition(plant.plantId);
  const stored =
    plant.buffer && typeof plant.buffer === "object" && !Array.isArray(plant.buffer)
      ? (plant.buffer as Record<string, unknown>)
      : {};
  const buffer = Object.fromEntries(
    definition.drops.map((drop) => {
      const count = stored[drop.id];
      return [
        drop.id,
        Number.isSafeInteger(count)
          ? Math.min(PLANT_SLOT_CAPACITY, Math.max(0, count as number))
          : 0,
      ];
    }),
  );
  const outputId =
    plant.outputId == null || definition.drops.some((drop) => drop.id === plant.outputId)
      ? (plant.outputId ?? null)
      : null;
  return { ...plant, plantId: definition.id, outputId, buffer };
}

export function isPlantState(value: unknown): value is PlantState {
  if (!value || typeof value !== "object") return false;
  const plant = value as PlantState;
  if (typeof plant.plantId !== "string" || !hasPlantDefinition(plant.plantId)) return false;
  const definition = plantDefinition(plant.plantId);
  const ids = definition.drops.map((drop) => drop.id);
  if (plant.outputId !== null && !ids.includes(plant.outputId)) return false;
  if (
    plant.harvester !== undefined &&
    (!plant.harvester ||
      !harvestDevice(plant.harvester.resource) ||
      (plant.harvester.enabled !== undefined && typeof plant.harvester.enabled !== "boolean") ||
      !Number.isFinite(plant.harvester.progress) ||
      plant.harvester.progress < 0 ||
      plant.harvester.progress >= 1)
  )
    return false;
  if (!plant.buffer || typeof plant.buffer !== "object" || Array.isArray(plant.buffer))
    return false;
  if (Object.keys(plant.buffer).some((id) => !ids.includes(id))) return false;
  return ids.every(
    (id) =>
      Number.isSafeInteger(plant.buffer[id]) &&
      plant.buffer[id] >= 0 &&
      plant.buffer[id] <= PLANT_SLOT_CAPACITY,
  );
}
