import type { Recipe } from "../types";
type MachineHandler = {
  id: string;
  label: string;
  machineType: string;
  minimumTier: string;
  kind: string;
  durationTicks: number;
  eut: number;
};
export const AUTO_WORKBENCH_HANDLER_ID = "auto-workbench";

function autoWorkbenchHandler(): MachineHandler {
  return {
    id: AUTO_WORKBENCH_HANDLER_ID,
    label: "Auto Workbench",
    machineType: "Auto Workbench",
    minimumTier: "LV",
    kind: "single",
    durationTicks: 64,
    eut: 32,
  };
}

export function workbenchPreview(recipe: Recipe): Recipe {
  const map = recipe.source?.recipeMap ?? recipe.machineType;
  if (!/^(shaped|shapeless) crafting$/i.test(map)) return recipe;
  const explicit = recipe.machineHandlers?.[0];
  if (explicit && explicit.id !== AUTO_WORKBENCH_HANDLER_ID) return recipe;
  const seed = autoWorkbenchHandler();
  return {
    ...recipe,
    durationTicks: explicit?.durationTicks ?? seed.durationTicks,
    eut: explicit?.eut ?? seed.eut,
    minimumTier: explicit?.minimumTier ?? seed.minimumTier,
  };
}
