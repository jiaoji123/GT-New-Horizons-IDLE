import type { Stack } from "../../../inventory/model";
import type { ResourceAmount, Recipe } from "../../../recipes/types";
import oreIndex from "../../wires/wire-ore-index.json";
import { industrialSeed } from "./core";
import { cropIdForIndexedSeed } from "./seed-resources";
import { cropDetails } from "./mutation-data";
import catalystData from "./seed-generator-catalysts.json";

export const SEED_GENERATOR_MAP = "Seed Generator";
export const SEED_GENERATOR_IDS = Array.from({ length: 12 }, (_, index) => `gregtech:gt.blockmachines@${28013 + index}`);
const tiers = new Map(SEED_GENERATOR_IDS.map((id, index) => [id, index + 1]));
export const isSeedGenerator = (id?: string) => id !== undefined && tiers.has(id);

export const SEED_GENERATOR_FERTILIZER: ResourceAmount = {
  kind: "fluid", id: "cropsnh.enrichedfertilizer", displayName: "富集肥料", recipeCount: 0, amount: 1,
};

export function seedGeneratorFluidCapacity(id?: string) {
  const tier = tiers.get(id ?? "");
  return tier === undefined ? undefined : [0, 1600, 3200, 6400, 12800, 256000][Math.min(tier, 5)];
}

type Catalyst = readonly [key: string, count: number];
const catalysts: Readonly<Record<string, { ore: readonly Catalyst[]; items: readonly Catalyst[] }>> =
  catalystData as unknown as Readonly<Record<string, { ore: readonly Catalyst[]; items: readonly Catalyst[] }>>;
const oreNames: Readonly<Record<string, readonly string[]>> = oreIndex;
const normalizeItem = (id: string) => id.toLowerCase().replace(/@0$/, "");

function copyableSeed(template: Stack) {
  if (!/^cropsnh:genericseed(?:@\d+)?$/.test(template.resource.id)) return industrialSeed(template);
  const nbt = template.resource.nbt ?? template.resource.tooltip?.find((line) => line.startsWith("NBT:")) ?? "";
  if (!/(?:\{|,)\s*"?scan"?\s*:\s*(?:1b?|true)\s*(?=[,}])/i.test(nbt)) return;
  const crop = cropIdForIndexedSeed("cropsnh:genericseed/" + (/(?:\{|,)\s*"?crop"?\s*:\s*"([^"]+)"/.exec(nbt)?.[1] ?? ""));
  if (!crop) return;
  const stats = ["gr", "ga", "re"].map((key) =>
    Number(new RegExp(`(?:\\{|,)\\s*"?${key}"?\\s*:\\s*(\\d+)b?\\s*(?=[,}])`, "i").exec(nbt)?.[1] ?? 0));
  return stats.every((stat) => stat <= 31) ? { crop, stats } : undefined;
}

export function seedGeneratorRecipes(stacks: readonly Stack[]): Recipe[] {
  if (!stacks.some(({ resource }) => resource.kind === "fluid" && resource.id === SEED_GENERATOR_FERTILIZER.id)) return [];
  const items = stacks.filter(({ resource }) => resource.kind === "item");
  const recipes: Recipe[] = [];
  for (const template of items) {
    const seed = copyableSeed(template);
    if (!seed || (cropDetails[seed.crop]?.[3] ?? 0) < 0) continue;
    const rule = catalysts[seed.crop];
    const requirements = rule ? [...rule.ore.map(([key, count]) => ({ key, count, ore: true })),
      ...rule.items.map(([key, count]) => ({ key, count, ore: false }))] : [];
    const extras: ResourceAmount[][] = [];
    if (!requirements.length) extras.push([]);
    else for (const { key, count, ore } of requirements) {
      for (const { resource } of items) {
        const id = normalizeItem(resource.id);
        const matches = ore ? oreNames[id]?.includes(key) || oreNames[id.replace(/@\d+$/, "") + "@*"]?.includes(key)
          : id === normalizeItem(key) && resource.nbt === undefined;
        if (matches) extras.push([{ ...resource, amount: count }]);
      }
    }
    const fertilizer = Math.max(1, 36 * seed.stats.reduce((sum, stat) => sum + stat, 0));
    const name = template.resource.translatedName ?? template.resource.displayName ?? template.resource.id;
    for (const extra of extras) {
      const signature = [template.resource, ...extra].map(({ id, nbt }) => [id, nbt]);
      const id = `fzgtnh:seed-generator:${JSON.stringify([signature, extra[0]?.amount])}`;
      if (recipes.some((recipe) => recipe.id === id)) continue;
      recipes.push({
        id,
        name: `复制 ${name}`, machineType: SEED_GENERATOR_MAP, minimumTier: "LV", durationTicks: 160, eut: 30,
        inputs: [{ ...template.resource, amount: 1, consumed: false },
          ...extra, { ...SEED_GENERATOR_FERTILIZER, amount: fertilizer }],
        outputs: [{ ...template.resource, amount: 1 }],
      });
    }
  }
  return recipes;
}
