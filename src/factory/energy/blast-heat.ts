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

export function blastHeatRequired(recipe?: Recipe, itemId?: string) {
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
