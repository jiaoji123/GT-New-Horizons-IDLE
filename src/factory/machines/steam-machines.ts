import type { Recipe } from "../../recipes/types";
import { fluidRecipeAmount } from "../../items/fluid-amount";
import { BLAST_FURNACE_MAP } from "./furnace/furnace-fuels";

export const STEAM_WATER_PUMP_ITEM = "gregtech:gt.blockmachines@31085";
export const STEAM_WATER_PUMP_MAP = "Steam Water Pump";
export const STEAM_SMOKER_MAP = "Et Futurum Smoker";
export const STEAM_FUEL_ID = "steam";

const steamMachines = new Map<number, { maps: string[]; pressure: "bronze" | "steel" | "multi" | "pump" }>();
const singleMaps = [
  [103, "Furnace"], [106, "Macerator"], [109, "Extractor"],
  [112, "Forge Hammer"], [115, "Compressor"], [118, "Alloy Smelter"],
] as const;
for (const [id, map] of singleMaps) {
  steamMachines.set(id, { maps: [map], pressure: "bronze" });
  steamMachines.set(id + 1, { maps: [map], pressure: "steel" });
}
for (const [id, ...maps] of [
  [31041, "Macerator"], [31078, "Compressor"], [31080, "Centrifuge"],
  [31082, "Ore Washer", "Simple Dust Washer"], [31083, "Forge Hammer"],
  [31084, "Multiblock Mixer"], [31086, "Alloy Smelter"],
  [31087, "Furnace", BLAST_FURNACE_MAP, STEAM_SMOKER_MAP],
] as const) steamMachines.set(id, { maps, pressure: "multi" });
steamMachines.set(31085, { maps: [STEAM_WATER_PUMP_MAP], pressure: "pump" });

export function steamMachine(itemId?: string) {
  const match = itemId?.match(/^gregtech:gt\.blockmachines@(\d+)$/);
  return match ? steamMachines.get(Number(match[1])) : undefined;
}

export function steamRecipeFits(recipe: Recipe, itemId: string) {
  const machine = steamMachine(itemId);
  if (!machine) return true;
  return machine.maps.includes(recipe.source?.recipeMap ?? recipe.machineType) &&
    recipe.eut >= 0 && recipe.eut <= 32 &&
    (machine.pressure === "multi" || machine.pressure === "pump" ||
      ![...recipe.inputs, ...recipe.outputs].some((slot) => slot.kind === "fluid"));
}

export function prepareSteamRecipe(recipe: Recipe, itemId?: string): Recipe {
  const machine = steamMachine(itemId);
  if (!machine || machine.pressure === "pump" || recipe.metadata?.steamFuelPerTick ||
      !itemId || !steamRecipeFits(recipe, itemId) || recipe.inputs.some((slot) => slot.kind === "fluid" && slot.id === STEAM_FUEL_ID)) return recipe;
  const map = recipe.source?.recipeMap ?? recipe.machineType;
  const furnace = map === "Furnace";
  const multi = machine.pressure === "multi";
  const steel = machine.pressure === "steel";
  const baseTicks = furnace ? 128 : map === BLAST_FURNACE_MAP || map === STEAM_SMOKER_MAP ? 64 : recipe.durationTicks;
  const durationTicks = Math.max(1, Math.floor(baseTicks * (multi ? 1 / 0.625 : steel ? 1 : 2)));
  const baseDraw = furnace || map === BLAST_FURNACE_MAP ? 4 : Math.max(1, recipe.eut);
  // Single blocks store one steam-energy unit per 2 L. The bronze multiblock
  // uses a 1.25 draw modifier and the steam controller's 1000 efficiency floor.
  const cookingMode = map === BLAST_FURNACE_MAP || map === STEAM_SMOKER_MAP;
  const steamFuelPerTick = multi
    ? baseDraw * 1.25 * (cookingMode ? 2 : 1) * 10
    : baseDraw * (steel ? 4 : 2);
  return {
    ...recipe,
    durationTicks,
    eut: 0,
    metadata: { ...recipe.metadata, steamMachineItem: itemId, steamFuelPerTick, steamParallel: multi ? 8 : 1 },
    inputs: [...recipe.inputs, {
      kind: "fluid", id: STEAM_FUEL_ID, displayName: "蒸汽", translatedName: "蒸汽",
      amount: fluidRecipeAmount(steamFuelPerTick * durationTicks), recipeCount: 0,
    }],
  };
}
