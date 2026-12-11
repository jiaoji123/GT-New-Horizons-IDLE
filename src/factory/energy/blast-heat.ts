import { getMachineBehaviour } from "./original-machine-math";
import { machineRuleName } from "./machine-rules";
import type { Recipe } from "../../recipes/types";
import { EBF_ITEM } from "./model";

// Coil metadata is not ordered by heat. Use the order from GTNH's HeatingCoilLevel.
const coilMetas = [0, 1, 2, 3, 4, 9, 5, 6, 10, 7, 8, 11, 12, 13];
const coilHeat = new Map(
  coilMetas.map((meta, rank) => [
    `gregtech:gt.blockcasings5${meta ? `@${meta}` : ""}`,
    1801 + rank * 900,
  ]),
);

export const isBlastCoil = (id: string) => coilHeat.has(id);

// Verified GT5-Unofficial recipe maps where mSpecialValue is a kelvin requirement.
// Do not treat the same overloaded field in other maps as temperature.
const heatRecipeMapIds = new Set([
  "gt.recipe.blastfurnace",
  "gt.recipe.plasmaforge",
  "gt.recipe.vacfurnace",
  "gtnhlanth.recipe.digester",
  "gt.recipe.multidehydrator",
  "gt.recipe.fog_molten",
]);
const heatRecipeMaps = new Set([
  "Blast Furnace", "DTPF", "Vacuum Furnace", "Digester", "Multiblock Dehydrator",
  "Godforge Molten",
]);
export function recipeHeatRequirement(recipe?: Recipe) {
  if (!recipe) return;
  const sourceId = recipe.metadata?.recipeMapId;
  const map = recipe.source?.recipeMap ?? recipe.machineType;
  if (!(typeof sourceId === "string" && heatRecipeMapIds.has(sourceId)) && !heatRecipeMaps.has(map)) return;
  const heat = recipe.specialValue ?? recipe.metadata?.specialValue;
  // Zero means no recipe-specific minimum: e.g. chemical dehydration and
  // alloy smelting may still benefit from coils without a heat gate.
  if (typeof heat === "number" && Number.isSafeInteger(heat) && heat > 0) return heat;
}

export function blastHeatRequired(recipe?: Recipe, itemId?: string) {
  if (!itemId) return recipeHeatRequirement(recipe);
  if (!recipe || (!getMachineBehaviour(machineRuleName(itemId))?.heat && (recipe.source?.recipeMap ?? recipe.machineType) !== "Blast Furnace")) return;
  const heat = recipe.specialValue ?? recipe.metadata?.specialValue;
  if (typeof heat === "number" && Number.isSafeInteger(heat) && heat >= 0) return heat;
}

export function blastHeatAvailable(
  itemId: string | undefined,
  coilId: string | undefined,
  voltageTier: number,
) {
  const rule = getMachineBehaviour(machineRuleName(itemId));
  if ((!rule?.heat && itemId !== EBF_ITEM) || !coilId) return;
  const base = coilHeat.get(coilId);
  if (base !== undefined) return base * (rule?.heat?.coilHeatMultiplier ?? 1) + (rule?.heat?.voltageBonus || itemId === EBF_ITEM ? Math.max(0, voltageTier - 2) * 100 : 0);
}

export function blastHeatShortage(required: number | undefined, available: number | undefined) {
  return required !== undefined && available !== undefined && available < required;
}
