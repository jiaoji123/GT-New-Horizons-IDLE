import type { Stack } from "../../../inventory/model";
import raw from "./cropsnh-harvest.json";

type HarvestData = {
  items: Record<string, [name: string, translatedName: string | null, iconPath: string | null]>;
  crops: Record<string, [dropChance: number, drops: [id: string, stackSize: number, weight: number][]]>;
};

// Base rounds, stack sizes and weights come from the exported CropsNH crop registry.
const data = raw as unknown as HarvestData;
export const cropHarvestEntries = Object.entries(data.crops);

export function cropProduct(id: string): Stack["resource"] | undefined {
  if (!Object.hasOwn(data.items, id)) return;
  const [displayName, translatedName, iconPath] = data.items[id];
  return { id, kind: "item", displayName, translatedName: translatedName ?? undefined,
    iconPath: iconPath ?? undefined, recipeCount: 0 };
}

export function expectedCropDrops(cropId: string, gain: number, multiplier: number) {
  const crop = data.crops[cropId];
  if (!crop) return [];
  const rounds = crop[0] * 1.03 ** gain * multiplier;
  return crop[1].map(([id, count, weight]) => ({
    id, amount: rounds * Math.min(10000, weight) / 10000 * (count + (gain + 1) / 100),
  }));
}

export function rollCropHarvest(cropId: string, gain: number, random: () => number): Stack[] {
  const crop = data.crops[cropId];
  if (!crop) return [];
  const [dropChance, drops] = crop;
  const expectedRounds = dropChance * 1.03 ** gain;
  const wholeRounds = Math.floor(expectedRounds);
  const rounds = wholeRounds + Number(random() < expectedRounds - wholeRounds);
  const stacks: Stack[] = [];
  for (const [id, stackSize, weight] of drops) {
    let count = 0;
    for (let round = 0; round < rounds; round++) {
      if (random() * 10000 < weight) count += stackSize + Number(random() * 100 < gain + 1);
    }
    if (!count) continue;
    stacks.push({ count, resource: cropProduct(id)! });
  }
  return stacks;
}
