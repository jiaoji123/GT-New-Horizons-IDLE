import type { MachineNode } from "./MachineCard";
import type { Recipe, ResourceAmount } from "../../recipes/types";
import { steamMachine, STEAM_FUEL_ID, STEAM_WATER_PUMP_MAP } from "./steam-machines";
import { constructionHatchParts, machineHatchPartCounts } from "./construction/construction";
import { isSteamFuelSlot, machineSlotKey, type MachineRecipeState } from "./machine-recipes";

type Data = MachineNode["data"];
export const STEAM_INPUT = "special:machine-steam";
export const STEAM_HATCH = "gregtech:gt.blockmachines@31040";
export const STEAM_RESOURCE: ResourceAmount = { kind: "fluid", id: STEAM_FUEL_ID, amount: 1, recipeCount: 0,
  displayName: "蒸汽", translatedName: "蒸汽", dominantColor: "#b1b1b1" };
export const isSteamConsumer = (itemId?: string) => !!steamMachine(itemId);
export const isSteamBufferSlot = (recipe: Recipe, slot: ResourceAmount) =>
  isSteamFuelSlot(recipe, slot) || ((recipe.source?.recipeMap ?? recipe.machineType) === STEAM_WATER_PUMP_MAP && slot.kind === "fluid" && slot.id === STEAM_FUEL_ID);
export function steamBufferCapacity(data: Data) {
  if (!isSteamConsumer(data.machineItemId)) return 0;
  if (["bronze", "steel"].includes(steamMachine(data.machineItemId!)!.pressure)) return 16_000 * (data.aePatterns?.copies ?? 1);
  return constructionHatchParts(data.machineItemId!, data.installedStructure, machineHatchPartCounts(data),data.constructionQuantities)
    .reduce((sum, { hatch, count }) => hatch.id === STEAM_HATCH ? sum + hatch.capacity * hatch.slots * count : sum, 0);
}
export const steamStored = (data: Data) => data.steamBuffer ?? 0;
export const steamPortRecipe = (id: string) => "steam-buffer:" + id;
export function steamFuelKey(runtime?: MachineRecipeState) {
  if (!runtime) return;
  const fuel = runtime.recipe.inputs.find((slot) => isSteamBufferSlot(runtime.recipe, slot));
  return fuel && machineSlotKey(fuel);
}
export function steamRuntime(runtime: MachineRecipeState, stored: number): MachineRecipeState;
export function steamRuntime(runtime: MachineRecipeState | undefined, stored: number): MachineRecipeState | undefined;
export function steamRuntime(runtime: MachineRecipeState | undefined, stored: number) {
  const key = steamFuelKey(runtime);
  return runtime && key && (runtime.inputs[key] ?? 0) !== stored ? { ...runtime, inputs: { ...runtime.inputs, [key]: stored } } : runtime;
}
/** Move every legacy steam input into the dedicated reservoir once. Excess old
 * stock is preserved and cannot be topped up before it falls below capacity. */
export function normalizeSteamBuffer(data: Data): Data {
  if (!isSteamConsumer(data.machineItemId)) return data;
  let stored = steamStored(data), changed = false;
  const clear = (runtime?: MachineRecipeState) => {
    const key = steamFuelKey(runtime);
    if (!runtime || !key || !runtime.inputs[key]) return runtime;
    stored += runtime.inputs[key];
    changed = true;
    return steamRuntime(runtime, 0);
  };
  // AUTO's recipe runtime used to be only a temporary loan of the AUTO buffer.
  // An in-progress AUTO state normally persists with zero temporary inputs.
  const recipe = data.machineRecipe;
  const machineRecipe = clear(recipe);
  const shared = data.sharedRecipes;
  const extra = shared?.extra.map((runtime) => clear(runtime)!);
  let automatic = data.automatic;
  if (automatic) {
    let inputsChanged = false;
    const inputs = automatic.inputs.filter((slot) => {
      const steam = slot.stack?.resource.kind === "fluid" && slot.stack.resource.id === STEAM_FUEL_ID;
      const locked = slot.lock?.kind === "fluid" && slot.lock.id === STEAM_FUEL_ID;
      if (!steam && !locked) return true;
      if (steam) stored += slot.stack!.count;
      inputsChanged = true;
      return false;
    });
    if (inputsChanged) { automatic = { ...automatic, inputs }; changed = true; }
  }
  if (!changed) return data;
  return { ...data, steamBuffer: Math.min(Number.MAX_SAFE_INTEGER, Math.floor(stored)), machineRecipe, automatic,
    sharedRecipes: shared && extra ? { ...shared, extra } : shared };
}
